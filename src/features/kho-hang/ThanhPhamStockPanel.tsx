import { Fragment, useEffect, useMemo, useState } from 'react';
import { SoTronDatePicker } from '../so-tron/SoTronDatePicker';
import { formatQty as formatQtyUs, formatMoney } from '../../utils';
import {
  SLIP_DETAIL_HEADERS,
  SlipDetailRows,
  SlipRouteCells,
  SlipViewModeToggle,
  type SlipViewMode
} from './SlipDetailRows';
import { resolveSlipRoute } from './slipRoute';

export type ThanhPhamStockMetric = {
  sl: number;
  kg: number;
  m_dai: number;
  m2: number;
  /** Giá trị (thành tiền) từ phiếu nhập/xuất. */
  tien?: number;
};

export type ThanhPhamStockRow = {
  ma_sp: string;
  ma_qr?: string;
  ma_sp_full?: string;
  ten_sp: string;
  ten_san_xuat?: string;
  tinh_chat?: string;
  don_vi: string;
  trong_luong_kg_mot_sp?: number;
  so_m2_mot_sp?: number;
  so_m_dai_mot_sp?: number;
  nhom_vthh: string;
  loai_kho: string;
  ten_kho: string;
  tong_tl_kg?: number;
  ton_dau: ThanhPhamStockMetric;
  nhap: ThanhPhamStockMetric;
  xuat: ThanhPhamStockMetric;
  ton_cuoi: ThanhPhamStockMetric;
  movement_details?: Array<{
    id?: string;
    ma_phieu?: string;
    ngay_phieu?: string;
    ten_kho?: string;
    kho_di?: string;
    kho_toi?: string;
    ma_phieu_chuyen?: string;
    khach_hang?: string;
    may?: string;
    ly_do?: string;
    nhan_vien_kinh_doanh?: string;
    loai_nhap_kho?: string;
    loai_phieu?: string;
    so_luong?: number;
    don_vi?: string;
    trong_luong_kg?: number;
    so_m2?: number;
    so_m_dai?: number;
    don_gia?: number;
    thanh_tien?: number;
  }>;
};

function formatQty(value: number | undefined) {
  if (!Number.isFinite(value)) return '—';
  return formatQtyUs(value as number);
}

function formatKg(value: number | undefined) {
  if (!Number.isFinite(value)) return '—';
  return formatQtyUs(value as number);
}

function formatTien(value: number | undefined) {
  if (!Number.isFinite(value)) return '—';
  return formatMoney(value as number, 0);
}

type StockUnitKind = 'base' | 'm_dai' | 'm2' | 'kg';

type StockUnitLine = {
  unit: string;
  kind: StockUnitKind;
};

function normalizeUnitLabel(unit: string) {
  return String(unit || '')
    .trim()
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function isM2Unit(unit: string) {
  const n = normalizeUnitLabel(unit);
  return n === 'm2' || n.includes('met vuong');
}

function isLengthUnit(unit: string) {
  const n = normalizeUnitLabel(unit);
  return n === 'm' || n === 'm dai' || n === 'met' || n === 'met dai';
}

function isKgUnit(unit: string) {
  const n = normalizeUnitLabel(unit);
  return n === 'kg' || n === 'kilogram';
}

function hasAmount(values: Array<number | undefined>) {
  return values.some(value => Number.isFinite(value) && Number(value) > 0);
}

/** Dòng gốc theo ĐVT, rồi m dài / m² / kg khi sổ có hệ số hoặc phiếu có số. */
function stockUnitLines(row: ThanhPhamStockRow): StockUnitLine[] {
  const lines: StockUnitLine[] = [{ unit: row.don_vi || '—', kind: 'base' }];
  const metrics = [row.ton_dau, row.nhap, row.xuat, row.ton_cuoi];
  if (
    !isLengthUnit(row.don_vi) &&
    hasAmount([row.so_m_dai_mot_sp, ...metrics.map(metric => metric?.m_dai)])
  ) {
    lines.push({ unit: 'm dài', kind: 'm_dai' });
  }
  if (!isM2Unit(row.don_vi) && hasAmount([row.so_m2_mot_sp, ...metrics.map(metric => metric?.m2)])) {
    lines.push({ unit: 'm²', kind: 'm2' });
  }
  if (
    !isKgUnit(row.don_vi) &&
    hasAmount([row.trong_luong_kg_mot_sp, row.tong_tl_kg, ...metrics.map(metric => metric?.kg)])
  ) {
    lines.push({ unit: 'kg', kind: 'kg' });
  }
  return lines;
}

function metricAmount(metric: ThanhPhamStockMetric | undefined, kind: StockUnitKind) {
  if (!metric) return undefined;
  if (kind === 'm2') return metric.m2;
  if (kind === 'm_dai') return metric.m_dai;
  if (kind === 'kg') return metric.kg;
  return metric.sl;
}

type Props = {
  warehouseName: string;
  topControls?: React.ReactNode;
  onBack?: () => void;
};

/** Mặc định kỳ xem tồn kho thành phẩm: từ ngày 01 đầu tháng hiện tại đến hôm nay. */
function defaultCurrentMonthPeriod(): { from: string; to: string } {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const to = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return { from: `${to.slice(0, 8)}01`, to };
}

const STAT_IN_QTY_LABELS = ['TP sản xuất', 'Mua hàng', 'Bán trả lại KM', 'Bán trả lại khác', 'Điều chuyển', 'Điều chỉnh', 'Nhập khác'];
const STAT_IN_VALUE_LABELS = ['TP sản xuất', 'Lắp ráp/tháo dỡ', 'Nhập lại NVL', 'Mua hàng', 'Bán trả lại KM', 'Bán trả lại khác', 'Điều chuyển', 'Điều chỉnh', 'Nhập khác'];
const STAT_OUT_QTY_LABELS = ['Sản xuất', 'Mua trả lại', 'Bán hàng', 'Khuyến mại', 'Điều chuyển', 'Điều chỉnh', 'Xuất khác'];
const STAT_OUT_VALUE_LABELS = ['Sản xuất', 'Mua trả lại, giảm giá', 'Bán hàng', 'Khuyến mại', 'Điều chuyển', 'Điều chỉnh', 'Xuất khác'];
const DATA_UNIT_OPTIONS = ['Tấm', 'Cuộn', 'kg', 'm dài', 'm²'] as const;
type DataUnitOption = typeof DATA_UNIT_OPTIONS[number];
const DATA_DETAIL_COLUMN_OPTIONS = {
  inboundQty: [...STAT_IN_QTY_LABELS, 'Tổng SL nhập'],
  inboundValue: [...STAT_IN_VALUE_LABELS, 'Tổng GT nhập'],
  outboundQty: [...STAT_OUT_QTY_LABELS, 'Tổng SL xuất'],
  outboundValue: [...STAT_OUT_VALUE_LABELS, 'Tổng GT xuất']
} as const;
type DataDetailColumnGroup = keyof typeof DATA_DETAIL_COLUMN_OPTIONS;
type DataDetailColumnSelection = Record<DataDetailColumnGroup, number[]>;
const DATA_DETAIL_COLUMN_GROUPS: Array<{ key: DataDetailColumnGroup; title: string; options: readonly string[] }> = [
  { key: 'inboundQty', title: 'Số lượng nhập', options: DATA_DETAIL_COLUMN_OPTIONS.inboundQty },
  { key: 'inboundValue', title: 'Giá trị nhập', options: DATA_DETAIL_COLUMN_OPTIONS.inboundValue },
  { key: 'outboundQty', title: 'Số lượng xuất', options: DATA_DETAIL_COLUMN_OPTIONS.outboundQty },
  { key: 'outboundValue', title: 'Giá trị xuất', options: DATA_DETAIL_COLUMN_OPTIONS.outboundValue }
];

function allDataDetailColumns(): DataDetailColumnSelection {
  return Object.fromEntries(Object.entries(DATA_DETAIL_COLUMN_OPTIONS).map(([key, labels]) => [key, labels.map((_, index) => index)])) as DataDetailColumnSelection;
}

type StockStatistics = {
  inboundQty: number[];
  inboundValue: number[];
  outboundQty: number[];
  outboundValue: number[];
};

function classifyStockMovement(value: string) {
  return normalizeUnitLabel(value).replace(/[_-]+/g, ' ');
}

function dataUnitMetric(metric: ThanhPhamStockMetric | undefined, row: ThanhPhamStockRow, unit: DataUnitOption) {
  if (!metric) return undefined;
  if (unit === 'kg') return Number(metric.kg) || 0;
  if (unit === 'm dài') return Number(metric.m_dai) || 0;
  if (unit === 'm²') return Number(metric.m2) || 0;
  return normalizeUnitLabel(row.don_vi) === normalizeUnitLabel(unit) ? Number(metric.sl) || 0 : undefined;
}

function movementQuantityForUnit(item: NonNullable<ThanhPhamStockRow['movement_details']>[number], row: ThanhPhamStockRow, unit: DataUnitOption) {
  const quantity = Number(item.so_luong) || 0;
  const movementUnit = item.don_vi || row.don_vi;
  if (unit === 'Tấm' || unit === 'Cuộn') {
    return normalizeUnitLabel(movementUnit) === normalizeUnitLabel(unit) ? quantity : 0;
  }
  if (unit === 'kg') return Number(item.trong_luong_kg) || (isKgUnit(movementUnit) ? quantity : quantity * (Number(row.trong_luong_kg_mot_sp) || 0));
  if (unit === 'm dài') return Number(item.so_m_dai) || (isLengthUnit(movementUnit) ? quantity : quantity * (Number(row.so_m_dai_mot_sp) || 0));
  return Number(item.so_m2) || (isM2Unit(movementUnit) ? quantity : quantity * (Number(row.so_m2_mot_sp) || 0));
}

function stockStatistics(row: ThanhPhamStockRow, unit: DataUnitOption = 'kg'): StockStatistics {
  const result: StockStatistics = {
    inboundQty: Array(8).fill(0),
    inboundValue: Array(10).fill(0),
    outboundQty: Array(8).fill(0),
    outboundValue: Array(8).fill(0)
  };
  for (const item of row.movement_details || []) {
    const isOut = String(item.loai_phieu || '').trim().toLowerCase() === 'xuat';
    const reason = classifyStockMovement(`${item.loai_nhap_kho || ''} ${item.ly_do || ''}`);
    const qty = Math.max(0, movementQuantityForUnit(item, row, unit));
    const amount = Math.max(0, Number(item.thanh_tien) || (Number(item.so_luong) || 0) * (Number(item.don_gia) || 0));
    if (isOut) {
      let qi = 6;
      let vi = 6;
      if (reason.includes('san xuat')) { qi = 0; vi = 0; }
      else if (reason.includes('mua tra') || reason.includes('tra nha cung cap')) { qi = 1; vi = 1; }
      else if (reason.includes('khuyen mai')) { qi = 3; vi = 3; }
      else if (reason.includes('ban')) { qi = 2; vi = 2; }
      else if (reason.includes('dieu chuyen')) { qi = 4; vi = 4; }
      else if (reason.includes('dieu chinh')) { qi = 5; vi = 5; }
      result.outboundQty[qi] += qty;
      result.outboundValue[vi] += amount;
    } else {
      let qi = 6;
      let vi = 8;
      if (reason.includes('san xuat')) { qi = 0; vi = 0; }
      else if (reason.includes('dai ly') || reason.includes('mua hang')) { qi = 1; vi = 3; }
      else if (reason.includes('ban tra lai') && reason.includes('khuyen mai')) { qi = 2; vi = 4; }
      else if (reason.includes('ban tra lai')) { qi = 3; vi = 5; }
      else if (reason.includes('dieu chuyen')) { qi = 4; vi = 6; }
      else if (reason.includes('dieu chinh')) { qi = 5; vi = 7; }
      else if (reason.includes('lap rap') || reason.includes('thao do')) { vi = 1; }
      else if (reason.includes('nhap lai nvl')) { vi = 2; }
      result.inboundQty[qi] += qty;
      result.inboundValue[vi] += amount;
    }
  }
  // Reconcile any legacy rows without detail metadata into the “other” bucket;
  // period totals remain authoritative and must tie to the summary columns.
  const inboundQtyTotal = dataUnitMetric(row.nhap, row, unit) ?? 0;
  const outboundQtyTotal = dataUnitMetric(row.xuat, row, unit) ?? 0;
  result.inboundQty[6] += Math.max(0, inboundQtyTotal - result.inboundQty.slice(0, 7).reduce((a, b) => a + b, 0));
  result.inboundQty[7] = inboundQtyTotal;
  result.inboundValue[8] += Math.max(0, (row.nhap?.tien || 0) - result.inboundValue.slice(0, 9).reduce((a, b) => a + b, 0));
  result.inboundValue[9] = row.nhap?.tien || 0;
  result.outboundQty[6] += Math.max(0, outboundQtyTotal - result.outboundQty.slice(0, 7).reduce((a, b) => a + b, 0));
  result.outboundQty[7] = outboundQtyTotal;
  result.outboundValue[6] += Math.max(0, (row.xuat?.tien || 0) - result.outboundValue.slice(0, 7).reduce((a, b) => a + b, 0));
  result.outboundValue[7] = row.xuat?.tien || 0;
  return result;
}

/** Thống kê gộp mọi dòng/kho theo đúng cặp mã sản phẩm + tên sản xuất. */
function groupStatisticsRows(rows: ThanhPhamStockRow[]): ThanhPhamStockRow[] {
  const groups = new Map<string, ThanhPhamStockRow>();
  const addMetric = (target: ThanhPhamStockMetric, source: ThanhPhamStockMetric | undefined) => {
    if (!source) return;
    target.sl += Number(source.sl) || 0;
    target.kg += Number(source.kg) || 0;
    target.m_dai += Number(source.m_dai) || 0;
    target.m2 += Number(source.m2) || 0;
    if (Number.isFinite(source.tien)) target.tien = (target.tien || 0) + Number(source.tien);
  };

  for (const row of rows) {
    const code = String(row.ma_sp || '').trim();
    const productionName = String(row.ten_san_xuat || '').trim();
    const key = `${normalizeUnitLabel(code).replace(/\s+/g, ' ')}||${normalizeUnitLabel(productionName).replace(/\s+/g, ' ')}`;
    const existing = groups.get(key);
    if (existing) {
      addMetric(existing.ton_dau, row.ton_dau);
      addMetric(existing.nhap, row.nhap);
      addMetric(existing.xuat, row.xuat);
      addMetric(existing.ton_cuoi, row.ton_cuoi);
      existing.tong_tl_kg = (Number(existing.tong_tl_kg) || 0) + (Number(row.tong_tl_kg) || 0);
      const units = new Map(
        `${existing.don_vi} / ${row.don_vi}`
          .split('/')
          .map(unit => unit.trim())
          .filter(Boolean)
          .map(unit => [normalizeUnitLabel(unit), unit] as const)
      );
      existing.don_vi = [...units.values()].join(' / ');
      existing.movement_details = [...(existing.movement_details || []), ...(row.movement_details || [])];
      continue;
    }

    const copyMetric = (metric: ThanhPhamStockMetric): ThanhPhamStockMetric => ({ ...metric });
    groups.set(key, {
      ...row,
      ton_dau: copyMetric(row.ton_dau),
      nhap: copyMetric(row.nhap),
      xuat: copyMetric(row.xuat),
      ton_cuoi: copyMetric(row.ton_cuoi),
      movement_details: [...(row.movement_details || [])]
    });
  }
  return [...groups.values()];
}

/**
 * /kho-hang → Kho thành phẩm (một màn).
 * Từ ngày → Đến ngày → danh sách SP từ nhap_kho.
 * Mỗi SP một nhóm dòng giống /san-pham: ĐVT gốc, thêm m dài / m² / kg khi có quy đổi.
 */
export function ThanhPhamStockPanel({ warehouseName, topControls, onBack }: Props) {
  const [displayMode, setDisplayMode] = useState<'data' | 'statistics'>('data');
  const [statisticsView, setStatisticsView] = useState<'summary' | 'detail'>('summary');
  const [draftStatisticsView, setDraftStatisticsView] = useState<'summary' | 'detail'>('summary');
  const [dataView, setDataView] = useState<'summary' | 'detail'>('summary');
  const [draftDataView, setDraftDataView] = useState<'summary' | 'detail'>('summary');
  const [showDataCriteria, setShowDataCriteria] = useState(false);
  const [selectedDataUnits, setSelectedDataUnits] = useState<DataUnitOption[]>([...DATA_UNIT_OPTIONS]);
  const [draftDataUnits, setDraftDataUnits] = useState<DataUnitOption[]>([...DATA_UNIT_OPTIONS]);
  const [selectedDataDetailColumns, setSelectedDataDetailColumns] = useState<DataDetailColumnSelection>(allDataDetailColumns);
  const [draftDataDetailColumns, setDraftDataDetailColumns] = useState<DataDetailColumnSelection>(allDataDetailColumns);
  const [fromDate, setFromDate] = useState(() => defaultCurrentMonthPeriod().from);
  const [toDate, setToDate] = useState(() => defaultCurrentMonthPeriod().to);
  const [draftFromDate, setDraftFromDate] = useState(() => defaultCurrentMonthPeriod().from);
  const [draftToDate, setDraftToDate] = useState(() => defaultCurrentMonthPeriod().to);
  const [keyword, setKeyword] = useState('');
  const [rows, setRows] = useState<ThanhPhamStockRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasLoaded, setHasLoaded] = useState(false);
  const [detail, setDetail] = useState<{ row: ThanhPhamStockRow; type: 'nhap' | 'xuat' } | null>(null);
  const [viewMode, setViewMode] = useState<SlipViewMode>('sp');
  const [expandedUnits, setExpandedUnits] = useState<Set<string>>(() => new Set());

  const canLoad = Boolean(fromDate && toDate);

  const load = async () => {
    if (!fromDate || !toDate) {
      setRows([]);
      setHasLoaded(false);
      setError('');
      return;
    }
    if (fromDate > toDate) {
      setRows([]);
      setHasLoaded(false);
      setError('Từ ngày không được lớn hơn Đến ngày.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (warehouseName.trim()) params.set('ten_kho', warehouseName.trim());
      params.set('strict_kho', '1');
      params.set('from', fromDate);
      params.set('to', toDate);
      if (keyword.trim()) params.set('q', keyword.trim());
      const response = await fetch(`/api/nhap-kho?${params.toString()}`);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || 'Không thể tải danh sách nhập kho thành phẩm.');
      }
      setRows(Array.isArray(data.rows) ? data.rows : []);
      setHasLoaded(true);
    } catch (err) {
      setRows([]);
      setHasLoaded(true);
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách nhập kho thành phẩm.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!canLoad) {
      setRows([]);
      setHasLoaded(false);
      setError('');
      return;
    }
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseName, fromDate, toDate]);

  const filtered = useMemo(() => {
    const q = keyword.trim().toLocaleLowerCase('vi');
    if (!q) return rows;
    return rows.filter(
      row =>
        row.ma_sp.toLocaleLowerCase('vi').includes(q) ||
        String(row.ma_qr || '')
          .toLocaleLowerCase('vi')
          .includes(q) ||
        row.ten_sp.toLocaleLowerCase('vi').includes(q) ||
        String(row.ten_san_xuat || '').toLocaleLowerCase('vi').includes(q) ||
        row.nhom_vthh.toLocaleLowerCase('vi').includes(q) ||
        String(row.tinh_chat || '')
          .toLocaleLowerCase('vi')
          .includes(q)
    );
  }, [keyword, rows]);
  const statisticsRows = useMemo(() => groupStatisticsRows(filtered), [filtered]);
  const getDataIdentity = (row: ThanhPhamStockRow) => {
    const latestInbound = (row.movement_details || [])
      .filter(item => String(item.loai_phieu || '').toLowerCase() !== 'xuat' && item.ngay_phieu)
      .sort((a, b) => String(a.ngay_phieu).localeCompare(String(b.ngay_phieu)))
      .slice(-1)[0];
    const date = latestInbound?.ngay_phieu
      ? String(latestInbound.ngay_phieu).slice(0, 10).split('-').reverse().join('/')
      : '—';
    const staff = [...new Set((row.movement_details || [])
      .map(item => String(item.nhan_vien_kinh_doanh || '').trim())
      .filter(Boolean))].join(' / ') || '—';
    return { date, staff };
  };
  const openDataCriteria = () => {
    setDraftDataView(dataView);
    setDraftStatisticsView(statisticsView);
    setDraftDataUnits([...selectedDataUnits]);
    setDraftDataDetailColumns(Object.fromEntries(Object.entries(selectedDataDetailColumns).map(([key, indexes]) => [key, [...indexes]])) as DataDetailColumnSelection);
    setDraftFromDate(fromDate);
    setDraftToDate(toDate);
    setShowDataCriteria(true);
  };
  const validDraftDateRange = Boolean(draftFromDate && draftToDate && draftFromDate <= draftToDate);
  const dataMetricCells = (metric: ThanhPhamStockMetric | undefined, row: ThanhPhamStockRow, key: string) => [
    ...selectedDataUnits.map(unit => <td key={`${key}-${unit}`} className="border-r border-zinc-100 px-2 py-2 text-right font-mono tabular-nums">{formatQty(dataUnitMetric(metric, row, unit))}</td>),
    <td key={`${key}-value`} className="border-r border-zinc-100 px-2 py-2 text-right font-mono tabular-nums">{formatTien(metric?.tien)}</td>
  ];
  const draftDetailColumnCount = Object.values(draftDataDetailColumns).reduce((total, indexes) => total + indexes.length, 0);
  const dataDetailColumnCount = 7 + selectedDataUnits.length * 2
    + selectedDataUnits.length * (selectedDataDetailColumns.inboundQty.length + selectedDataDetailColumns.outboundQty.length)
    + selectedDataDetailColumns.inboundValue.length + selectedDataDetailColumns.outboundValue.length;
  const statisticsDetailColumnCount = 5 + selectedDataUnits.length * 2
    + selectedDataUnits.length * (selectedDataDetailColumns.inboundQty.length + selectedDataDetailColumns.outboundQty.length)
    + selectedDataDetailColumns.inboundValue.length + selectedDataDetailColumns.outboundValue.length;
  const canApplyCriteria = Boolean(draftDataUnits.length && validDraftDateRange && ((displayMode === 'data' ? draftDataView : draftStatisticsView) !== 'detail' || draftDetailColumnCount));
  const applyCriteria = () => {
    if (!canApplyCriteria) return;
    setDataView(draftDataView);
    setStatisticsView(draftStatisticsView);
    setSelectedDataUnits([...draftDataUnits]);
    setSelectedDataDetailColumns(Object.fromEntries(Object.entries(draftDataDetailColumns).map(([key, indexes]) => [key, [...indexes]])) as DataDetailColumnSelection);
    setFromDate(draftFromDate);
    setToDate(draftToDate);
    setShowDataCriteria(false);
  };
  const renderCriteriaFields = () => (
    <div className="space-y-4">
      <div className="space-y-2">
        <h3 className="text-sm font-black text-zinc-800">Khoảng ngày</h3>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">Từ ngày</span>
            <SoTronDatePicker value={draftFromDate} onChange={setDraftFromDate} />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">Đến ngày</span>
            <SoTronDatePicker value={draftToDate} onChange={setDraftToDate} />
          </label>
        </div>
        {!validDraftDateRange ? <p className="text-xs font-semibold text-rose-600">Từ ngày không được lớn hơn Đến ngày.</p> : null}
      </div>
      <div className="border-t border-zinc-100" />
      <div className="space-y-2">
        <h3 className="text-sm font-black text-zinc-800">{displayMode === 'data' ? 'Chế độ dữ liệu' : 'Chế độ thống kê'}</h3>
        <div className="grid grid-cols-2 gap-2">
          {(['summary', 'detail'] as const).map(mode => {
            const checked = displayMode === 'data' ? draftDataView === mode : draftStatisticsView === mode;
            return <label key={mode} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-3 text-sm font-bold ${checked ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-zinc-200 text-zinc-700'}`}>
              <input type="radio" name={`warehouse-${displayMode}-view`} checked={checked} onChange={() => displayMode === 'data' ? setDraftDataView(mode) : setDraftStatisticsView(mode)} />
              {mode === 'summary' ? 'Tổng hợp' : 'Chi tiết'}
            </label>;
          })}
        </div>
      </div>
      {(displayMode === 'data' ? draftDataView === 'detail' : draftStatisticsView === 'detail') ? <div className="space-y-3 border-t border-zinc-100 pt-4">
        <div>
          <h3 className="text-sm font-black text-zinc-800">Cột chi tiết muốn xem</h3>
          <p className="mt-1 text-xs text-zinc-500">Ban đầu đã chọn tất cả cột; bỏ chọn những cột không cần.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setDraftDataDetailColumns(allDataDetailColumns())} className="rounded-lg border px-3 py-2 text-xs font-bold text-zinc-700">Chọn tất cả cột</button>
          <button type="button" onClick={() => setDraftDataDetailColumns({ inboundQty: [], inboundValue: [], outboundQty: [], outboundValue: [] })} className="rounded-lg border px-3 py-2 text-xs font-bold text-zinc-700">Bỏ chọn cột</button>
        </div>
        {DATA_DETAIL_COLUMN_GROUPS.map(group => <fieldset key={group.key} className="rounded-xl border border-zinc-200 p-3">
          <legend className="px-1 text-xs font-black text-zinc-700">{group.title}</legend>
          <div className="mb-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => setDraftDataDetailColumns(current => ({ ...current, [group.key]: group.options.map((_, index) => index) }))} className="rounded-md border px-2 py-1 text-[11px] font-bold text-zinc-600">Chọn tất cả</button>
            <button type="button" onClick={() => setDraftDataDetailColumns(current => ({ ...current, [group.key]: [] }))} className="rounded-md border px-2 py-1 text-[11px] font-bold text-zinc-600">Bỏ chọn tất cả</button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {group.options.map((label, index) => {
              const checked = draftDataDetailColumns[group.key].includes(index);
              return <label key={`${group.key}-${index}`} className="flex cursor-pointer items-center gap-2 text-xs text-zinc-700">
                <input type="checkbox" checked={checked} onChange={() => setDraftDataDetailColumns(current => ({ ...current, [group.key]: checked ? current[group.key].filter(value => value !== index) : [...current[group.key], index].sort((a, b) => a - b) }))} />
                {label}
              </label>;
            })}
          </div>
        </fieldset>)}
        {!draftDetailColumnCount ? <p className="text-xs font-semibold text-rose-600">Chọn ít nhất một cột chi tiết.</p> : null}
      </div> : null}
      <div>
        <h3 className="text-sm font-black text-zinc-800">Đơn vị muốn xem</h3>
        <p className="mt-1 text-xs text-zinc-500">Có thể chọn nhiều đơn vị cùng lúc. Đơn vị không áp dụng cho sản phẩm sẽ hiện “—”.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {DATA_UNIT_OPTIONS.map(unit => {
          const checked = draftDataUnits.includes(unit);
          return <label key={unit} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-3 text-sm font-bold ${checked ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-zinc-200 text-zinc-700'}`}>
            <input type="checkbox" checked={checked} onChange={() => setDraftDataUnits(current => checked ? current.filter(value => value !== unit) : [...current, unit])} />
            {unit}
          </label>;
        })}
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={() => setDraftDataUnits([...DATA_UNIT_OPTIONS])} className="rounded-lg border px-3 py-2 text-xs font-bold text-zinc-700">Chọn tất cả</button>
        <button type="button" onClick={() => setDraftDataUnits([])} className="rounded-lg border px-3 py-2 text-xs font-bold text-zinc-700">Bỏ chọn</button>
      </div>
      {!draftDataUnits.length ? <p className="text-xs font-semibold text-rose-600">Chọn ít nhất một đơn vị để xem bảng.</p> : null}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setDisplayMode('data')}
          aria-pressed={displayMode === 'data'}
          className={`rounded-lg border px-4 py-2 text-xs font-black uppercase tracking-wide transition ${displayMode === 'data' ? 'border-[#ef1b2d] bg-[#ef1b2d] text-white' : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'}`}
        >
          Dữ liệu
        </button>
        <button
          type="button"
          onClick={() => setDisplayMode('statistics')}
          aria-pressed={displayMode === 'statistics'}
          className={`rounded-lg border px-4 py-2 text-xs font-black uppercase tracking-wide transition ${displayMode === 'statistics' ? 'border-[#ef1b2d] bg-[#ef1b2d] text-white' : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'}`}
        >
          Thống kê
        </button>
      </div>
      {topControls || onBack ? (
        <div className="flex flex-wrap items-end gap-3">
          {topControls}
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-bold text-zinc-600 hover:bg-zinc-50"
            >
              Quay lại
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="flex items-end gap-3">
          <label className="min-w-[200px] flex-1 space-y-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Tìm SP</span>
            <input
              value={keyword}
              onChange={e => setKeyword(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d]"
              placeholder="Mã / QR / tên / tính chất / nhóm"
            />
          </label>
        </div>
      </div>
      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          {error}
        </div>
      ) : null}

      {displayMode === 'statistics' ? (
        <div key="warehouse-statistics-view" className="space-y-3">
          {statisticsView === 'summary' ? (
            <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
              <table className="w-full min-w-[1600px] text-left text-[12px]">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-100 text-center text-[11px] font-black uppercase tracking-wide text-zinc-600">
                    <th rowSpan={2} className="sticky left-0 z-20 min-w-[180px] border-r bg-zinc-100 px-3 py-2 text-left">Mã sản phẩm</th>
                    <th rowSpan={2} className="sticky left-[180px] z-20 min-w-[300px] border-r bg-zinc-100 px-3 py-2 text-left">Tên sản xuất</th>
                    <th rowSpan={2} className="min-w-[90px] border-r px-2 py-2">ĐVT</th>
                    <th colSpan={selectedDataUnits.length + 1} className="border-r px-2 py-2">Đầu kỳ</th>
                    <th colSpan={selectedDataUnits.length + 1} className="border-r px-2 py-2">Nhập</th>
                    <th colSpan={selectedDataUnits.length + 1} className="border-r px-2 py-2">Xuất</th>
                    <th colSpan={selectedDataUnits.length + 1} className="px-2 py-2">Tồn</th>
                  </tr>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-center text-[10px] font-bold text-zinc-500">
                    {Array.from({ length: 4 }, (_, period) => [...selectedDataUnits.map(unit => `SL ${unit}`), 'Giá trị']).flat().map((label, index) => (
                      <th key={`summary-${index}`} className="min-w-[110px] border-r border-zinc-100 px-2 py-2">{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                    {!canLoad ? (
                    <tr><td colSpan={3 + 4 * (selectedDataUnits.length + 1)} className="px-3 py-8 text-center font-semibold text-zinc-400">Chọn Từ ngày và Đến ngày để hiển thị thống kê.</td></tr>
                  ) : loading ? (
                    <tr><td colSpan={3 + 4 * (selectedDataUnits.length + 1)} className="px-3 py-8 text-center font-semibold text-zinc-400">Đang tải thống kê kho thành phẩm…</td></tr>
                  ) : !hasLoaded ? (
                    <tr><td colSpan={3 + 4 * (selectedDataUnits.length + 1)} className="px-3 py-8 text-center font-semibold text-zinc-400">Chọn khoảng ngày để tải dữ liệu.</td></tr>
                  ) : statisticsRows.length === 0 ? (
                    <tr><td colSpan={3 + 4 * (selectedDataUnits.length + 1)} className="px-3 py-8 text-center font-semibold text-zinc-400">Không có sản phẩm trong kỳ (hoặc không khớp tìm kiếm).</td></tr>
                  ) : statisticsRows.map((row, index) => (
                    <tr key={`summary-${row.ma_sp_full || row.ma_sp}||${row.ten_san_xuat || row.ten_sp}||${row.ten_kho}`} className={`border-t border-zinc-200 ${index % 2 ? 'bg-zinc-50' : 'bg-white'}`}>
                      <td className="sticky left-0 z-10 min-w-[180px] border-r border-zinc-200 bg-inherit px-3 py-2.5 font-bold text-zinc-900">{row.ma_sp || '—'}</td>
                      <td className="sticky left-[180px] z-10 min-w-[300px] border-r border-zinc-200 bg-inherit px-3 py-2.5 font-semibold text-zinc-800">{row.ten_san_xuat || '—'}</td>
                      <td className="border-r border-zinc-100 px-2 py-2 text-center font-semibold">{row.don_vi || '—'}</td>
                      {[row.ton_dau, row.nhap, row.xuat, row.ton_cuoi].flatMap((metric, metricIndex) => dataMetricCells(metric, row, `statistics-summary-${metricIndex}`))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="border-t border-zinc-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                Giá trị đầu kỳ và tồn cuối chưa có trong dữ liệu nên hiển thị “—”.
              </p>
            </div>
          ) : (
          <div key="warehouse-statistics-detail" className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <table className="w-full min-w-[3000px] text-left text-[12px]">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-100 text-center text-[11px] font-black uppercase tracking-wide text-zinc-600">
                <th rowSpan={2} className="sticky left-0 z-20 min-w-[180px] border-r bg-zinc-100 px-3 py-2 text-left">Mã sản phẩm</th>
                <th rowSpan={2} className="sticky left-[180px] z-20 min-w-[300px] border-r bg-zinc-100 px-3 py-2 text-left">Tên sản xuất</th>
                <th rowSpan={2} className="min-w-[70px] border-r px-2 py-2">ĐVT</th>
                <th colSpan={selectedDataUnits.length + 1} className="border-r px-2 py-2">Đầu kỳ</th>
                {selectedDataUnits.map(unit => selectedDataDetailColumns.inboundQty.length ? <th key={`in-${unit}`} colSpan={selectedDataDetailColumns.inboundQty.length} className="border-r px-2 py-2">Số lượng nhập ({unit})</th> : null)}
                {selectedDataDetailColumns.inboundValue.length ? <th colSpan={selectedDataDetailColumns.inboundValue.length} className="border-r px-2 py-2">Giá trị nhập</th> : null}
                {selectedDataUnits.map(unit => selectedDataDetailColumns.outboundQty.length ? <th key={`out-${unit}`} colSpan={selectedDataDetailColumns.outboundQty.length} className="border-r px-2 py-2">Số lượng xuất ({unit})</th> : null)}
                {selectedDataDetailColumns.outboundValue.length ? <th colSpan={selectedDataDetailColumns.outboundValue.length} className="border-r px-2 py-2">Giá trị xuất</th> : null}
                <th colSpan={selectedDataUnits.length + 1} className="px-2 py-2">Cuối kỳ</th>
              </tr>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-center text-[10px] font-bold text-zinc-500">
                {[
                  ...selectedDataUnits.map(unit => `SL ${unit}`), 'Giá trị',
                  ...selectedDataUnits.flatMap(unit => selectedDataDetailColumns.inboundQty.map(index => `${DATA_DETAIL_COLUMN_OPTIONS.inboundQty[index]} · ${unit}`)),
                  ...selectedDataDetailColumns.inboundValue.map(index => DATA_DETAIL_COLUMN_OPTIONS.inboundValue[index]),
                  ...selectedDataUnits.flatMap(unit => selectedDataDetailColumns.outboundQty.map(index => `${DATA_DETAIL_COLUMN_OPTIONS.outboundQty[index]} · ${unit}`)),
                  ...selectedDataDetailColumns.outboundValue.map(index => DATA_DETAIL_COLUMN_OPTIONS.outboundValue[index]),
                  ...selectedDataUnits.map(unit => `SL ${unit}`), 'Giá trị'
                ].map((label, index) => (
                  <th key={`${label}-${index}`} className="min-w-[105px] border-r border-zinc-100 px-2 py-2">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!canLoad ? (
                <tr><td colSpan={statisticsDetailColumnCount} className="px-3 py-8 text-center font-semibold text-zinc-400">Chọn Từ ngày và Đến ngày để hiển thị thống kê.</td></tr>
              ) : loading ? (
                <tr><td colSpan={statisticsDetailColumnCount} className="px-3 py-8 text-center font-semibold text-zinc-400">Đang tải thống kê kho thành phẩm…</td></tr>
              ) : !hasLoaded ? (
                <tr><td colSpan={statisticsDetailColumnCount} className="px-3 py-8 text-center font-semibold text-zinc-400">Chọn khoảng ngày để tải dữ liệu.</td></tr>
              ) : statisticsRows.length === 0 ? (
                <tr><td colSpan={statisticsDetailColumnCount} className="px-3 py-8 text-center font-semibold text-zinc-400">Không có sản phẩm trong kỳ (hoặc không khớp tìm kiếm).</td></tr>
              ) : statisticsRows.map((row, index) => {
                const statsByUnit = selectedDataUnits.map(unit => ({ unit, stats: stockStatistics(row, unit) }));
                const valueStats = stockStatistics(row, 'kg');
                const qtyCell = (value: number | undefined, bold = false, key?: string) => <td key={key} className={`border-r border-zinc-100 px-2 py-2 text-right font-mono tabular-nums ${bold ? 'font-black' : ''}`}>{formatQty(value)}</td>;
                const valueCell = (value: number, key?: string) => <td key={key} className="border-r border-zinc-100 px-2 py-2 text-right font-mono tabular-nums">{formatTien(value)}</td>;
                return (
                  <tr key={`${row.ma_sp_full || row.ma_sp}||${row.ten_san_xuat || row.ten_sp}||${row.ten_kho}`} className={`border-t border-zinc-200 ${index % 2 ? 'bg-zinc-50' : 'bg-white'}`}>
                    <td className="sticky left-0 z-10 min-w-[180px] border-r border-zinc-200 bg-inherit px-3 py-2.5 font-bold text-zinc-900">{row.ma_sp || '—'}</td>
                    <td className="sticky left-[180px] z-10 min-w-[300px] border-r border-zinc-200 bg-inherit px-3 py-2.5 font-semibold text-zinc-800">{row.ten_san_xuat || '—'}</td>
                    <td className="border-r border-zinc-100 px-2 py-2 text-center font-bold">kg</td>
                    {selectedDataUnits.map(unit => qtyCell(dataUnitMetric(row.ton_dau, row, unit), false, `stats-opening-${unit}`))}
                    <td className="border-r border-zinc-100 px-2 py-2 text-right font-mono tabular-nums text-zinc-400">—</td>
                    {statsByUnit.flatMap(({ unit, stats }) => selectedDataDetailColumns.inboundQty.map(i => qtyCell(dataUnitMetric(row.nhap, row, unit) === undefined ? undefined : stats.inboundQty[i], i === 7, `inbound-${unit}-${i}`)))}
                    {selectedDataDetailColumns.inboundValue.map(i => valueCell(valueStats.inboundValue[i], `inbound-value-${i}`))}
                    {statsByUnit.flatMap(({ unit, stats }) => selectedDataDetailColumns.outboundQty.map(i => qtyCell(dataUnitMetric(row.xuat, row, unit) === undefined ? undefined : stats.outboundQty[i], i === 7, `outbound-${unit}-${i}`)))}
                    {selectedDataDetailColumns.outboundValue.map(i => valueCell(valueStats.outboundValue[i], `outbound-value-${i}`))}
                    {selectedDataUnits.map(unit => qtyCell(dataUnitMetric(row.ton_cuoi, row, unit), true, `stats-ending-${unit}`))}
                    <td className="border-r border-zinc-100 px-2 py-2 text-right font-mono tabular-nums text-zinc-400">—</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="border-t border-zinc-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
            Các dòng cũ thiếu nguồn nhập/lý do được xếp vào nhóm “khác”. Hệ thống chưa lưu giá trị tồn đầu và cuối kỳ nên hai ô giá trị này để “—”.
          </p>
          </div>
          )}
        </div>
      ) : <div className="space-y-3">
        {dataView === 'summary' ? (
          <div key="warehouse-data-summary" className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
            <table className="w-full min-w-[1600px] text-left text-[12px]">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-100 text-center text-[11px] font-black uppercase tracking-wide text-zinc-600">
                  <th rowSpan={2} className="sticky left-0 z-20 min-w-[160px] border-r bg-zinc-100 px-3 py-2 text-left">Mã sản phẩm</th>
                  <th rowSpan={2} className="sticky left-[160px] z-20 min-w-[260px] border-r bg-zinc-100 px-2 py-2 text-left">Tên sản xuất</th>
                  <th rowSpan={2} className="min-w-[110px] border-r px-2 py-2">Ngày nhập</th>
                  <th rowSpan={2} className="min-w-[170px] border-r px-2 py-2">Nhân viên kinh doanh</th>
                  <th rowSpan={2} className="min-w-[80px] border-r px-2 py-2">ĐVT</th>
                  <th colSpan={selectedDataUnits.length + 1} className="border-r px-2 py-2">Đầu kỳ</th>
                  <th colSpan={selectedDataUnits.length + 1} className="border-r px-2 py-2">Nhập</th>
                  <th colSpan={selectedDataUnits.length + 1} className="border-r px-2 py-2">Xuất</th>
                  <th colSpan={selectedDataUnits.length + 1} className="px-2 py-2">Tồn</th>
                </tr>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-center text-[10px] font-bold text-zinc-500">
                  {Array.from({ length: 4 }, (_, period) => [...selectedDataUnits, 'Giá trị'].map((unit, unitIndex) => <th key={`data-summary-${period}-${unitIndex}`} className="min-w-[105px] border-r border-zinc-100 px-2 py-2">{unit === 'Giá trị' ? unit : `SL ${unit}`}</th>))}
                </tr>
              </thead>
              <tbody>
                {!canLoad || loading || !hasLoaded || filtered.length === 0 ? (
                  <tr><td colSpan={6 + 4 * (selectedDataUnits.length + 1)} className="px-3 py-8 text-center font-semibold text-zinc-400">{!canLoad ? 'Chọn Từ ngày và Đến ngày để hiển thị dữ liệu.' : loading ? 'Đang tải sổ nhập kho thành phẩm…' : !hasLoaded ? 'Chọn khoảng ngày để tải dữ liệu.' : 'Không có sản phẩm trong sổ nhập kho thành phẩm (hoặc không khớp tìm kiếm).'}</td></tr>
                ) : filtered.map((row, index) => {
                  const { date, staff } = getDataIdentity(row);
                  return <tr key={`data-summary-${row.ma_sp_full || row.ma_sp}-${row.ten_sp}-${row.ten_kho}`} className={`border-t border-zinc-200 ${index % 2 ? 'bg-zinc-50' : 'bg-white'}`}>
                    <td className="sticky left-0 z-10 min-w-[160px] border-r border-zinc-200 bg-inherit px-3 py-2.5 font-bold text-zinc-900">{row.ma_sp || '—'}</td>
                    <td className="sticky left-[160px] z-10 min-w-[260px] border-r border-zinc-200 bg-inherit px-2 py-2.5 font-semibold">{row.ten_san_xuat || '—'}</td>
                    <td className="border-r border-zinc-100 px-2 py-2.5 text-center">{date}</td>
                    <td className="border-r border-zinc-100 px-2 py-2.5">{staff}</td>
                    <td className="border-r border-zinc-100 px-2 py-2.5 text-center font-semibold">{row.don_vi || '—'}</td>
                    {[row.ton_dau, row.nhap, row.xuat, row.ton_cuoi].flatMap((metric, metricIndex) => dataMetricCells(metric, row, `data-${metricIndex}`))}
                  </tr>;
                })}
              </tbody>
            </table>
            <p className="border-t border-zinc-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">Mỗi dòng vẫn giữ riêng theo tấm; bảng không gộp sản phẩm.</p>
          </div>
        ) : <div key="warehouse-data-detail" className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <table className="w-full min-w-[3200px] text-left text-[12px]">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-100 text-center text-[11px] font-black uppercase tracking-wide text-zinc-600">
                <th rowSpan={2} className="sticky left-0 z-20 min-w-[170px] border-r bg-zinc-100 px-3 py-2 text-left">Mã sản phẩm</th>
                <th rowSpan={2} className="sticky left-[170px] z-20 min-w-[280px] border-r bg-zinc-100 px-2 py-2 text-left">Tên sản xuất</th>
                <th rowSpan={2} className="min-w-[110px] border-r px-2 py-2">Ngày nhập</th>
                <th rowSpan={2} className="min-w-[170px] border-r px-2 py-2">Nhân viên kinh doanh</th>
                <th rowSpan={2} className="min-w-[70px] border-r px-2 py-2">ĐVT</th>
                <th colSpan={selectedDataUnits.length + 1} className="border-r px-2 py-2">Đầu kỳ</th>
                {selectedDataUnits.map(unit => selectedDataDetailColumns.inboundQty.length ? <th key={`in-${unit}`} colSpan={selectedDataDetailColumns.inboundQty.length} className="border-r px-2 py-2">Số lượng nhập ({unit})</th> : null)}
                {selectedDataDetailColumns.inboundValue.length ? <th colSpan={selectedDataDetailColumns.inboundValue.length} className="border-r px-2 py-2">Giá trị nhập</th> : null}
                {selectedDataUnits.map(unit => selectedDataDetailColumns.outboundQty.length ? <th key={`out-${unit}`} colSpan={selectedDataDetailColumns.outboundQty.length} className="border-r px-2 py-2">Số lượng xuất ({unit})</th> : null)}
                {selectedDataDetailColumns.outboundValue.length ? <th colSpan={selectedDataDetailColumns.outboundValue.length} className="border-r px-2 py-2">Giá trị xuất</th> : null}
                <th colSpan={selectedDataUnits.length + 1} className="px-2 py-2">Cuối kỳ</th>
              </tr>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-center text-[10px] font-bold text-zinc-500">
                {[
                  ...selectedDataUnits.map(unit => `SL ${unit}`), 'Giá trị',
                  ...selectedDataUnits.flatMap(unit => selectedDataDetailColumns.inboundQty.map(index => `${DATA_DETAIL_COLUMN_OPTIONS.inboundQty[index]} · ${unit}`)),
                  ...selectedDataDetailColumns.inboundValue.map(index => DATA_DETAIL_COLUMN_OPTIONS.inboundValue[index]),
                  ...selectedDataUnits.flatMap(unit => selectedDataDetailColumns.outboundQty.map(index => `${DATA_DETAIL_COLUMN_OPTIONS.outboundQty[index]} · ${unit}`)),
                  ...selectedDataDetailColumns.outboundValue.map(index => DATA_DETAIL_COLUMN_OPTIONS.outboundValue[index]),
                  ...selectedDataUnits.map(unit => `SL ${unit}`), 'Giá trị'
                ].map((label, index) => <th key={`data-detail-${index}`} className="min-w-[105px] border-r border-zinc-100 px-2 py-2">{label}</th>)}
              </tr>
            </thead>
            <tbody>
              {!canLoad || loading || !hasLoaded || filtered.length === 0 ? (
                <tr><td colSpan={dataDetailColumnCount} className="px-3 py-8 text-center font-semibold text-zinc-400">{!canLoad ? 'Chọn Từ ngày và Đến ngày để hiển thị dữ liệu.' : loading ? 'Đang tải sổ nhập kho thành phẩm…' : !hasLoaded ? 'Chọn khoảng ngày để tải dữ liệu.' : 'Không có sản phẩm trong sổ nhập kho thành phẩm (hoặc không khớp tìm kiếm).'}</td></tr>
              ) : filtered.map((row, index) => {
                const { date, staff } = getDataIdentity(row);
                const statsByUnit = selectedDataUnits.map(unit => ({ unit, stats: stockStatistics(row, unit) }));
                const valueStats = stockStatistics(row, 'kg');
                const qtyCell = (value: number | undefined, bold = false, key?: string) => <td key={key} className={`border-r border-zinc-100 px-2 py-2 text-right font-mono tabular-nums ${bold ? 'font-black' : ''}`}>{formatQty(value)}</td>;
                const valueCell = (value: number, key?: string) => <td key={key} className="border-r border-zinc-100 px-2 py-2 text-right font-mono tabular-nums">{formatTien(value)}</td>;
                return <tr key={`data-detail-${row.ma_sp_full || row.ma_sp}-${row.ten_sp}-${row.ten_kho}`} className={`border-t border-zinc-200 ${index % 2 ? 'bg-zinc-50' : 'bg-white'}`}>
                  <td className="sticky left-0 z-10 min-w-[170px] border-r border-zinc-200 bg-inherit px-3 py-2.5 font-bold text-zinc-900">{row.ma_sp || '—'}</td>
                  <td className="sticky left-[170px] z-10 min-w-[280px] border-r border-zinc-200 bg-inherit px-2 py-2.5 font-semibold">{row.ten_san_xuat || '—'}</td>
                  <td className="border-r border-zinc-100 px-2 py-2.5 text-center">{date}</td>
                  <td className="border-r border-zinc-100 px-2 py-2.5">{staff}</td>
                  <td className="border-r border-zinc-100 px-2 py-2 text-center font-bold">{row.don_vi || '—'}</td>
                  {selectedDataUnits.map(unit => qtyCell(dataUnitMetric(row.ton_dau, row, unit), false, `opening-${unit}`))}
                  <td className="border-r border-zinc-100 px-2 py-2 text-right font-mono tabular-nums text-zinc-400">—</td>
                  {statsByUnit.flatMap(({ unit, stats }) => selectedDataDetailColumns.inboundQty.map(i => qtyCell(dataUnitMetric(row.nhap, row, unit) === undefined ? undefined : stats.inboundQty[i], i === 7, `data-in-${unit}-${i}`)))}
                  {selectedDataDetailColumns.inboundValue.map(i => valueCell(valueStats.inboundValue[i], `data-in-value-${i}`))}
                  {statsByUnit.flatMap(({ unit, stats }) => selectedDataDetailColumns.outboundQty.map(i => qtyCell(dataUnitMetric(row.xuat, row, unit) === undefined ? undefined : stats.outboundQty[i], i === 7, `data-out-${unit}-${i}`)))}
                  {selectedDataDetailColumns.outboundValue.map(i => valueCell(valueStats.outboundValue[i], `data-out-value-${i}`))}
                  {selectedDataUnits.map(unit => qtyCell(dataUnitMetric(row.ton_cuoi, row, unit), true, `ending-${unit}`))}
                  <td className="border-r border-zinc-100 px-2 py-2 text-right font-mono tabular-nums text-zinc-400">—</td>
                </tr>;
              })}
            </tbody>
          </table>
          <p className="border-t border-zinc-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">Chi tiết phân loại theo phiếu; từng dòng tấm được giữ riêng, không gộp.</p>
        </div>}
      </div>}
      <button type="button" onClick={openDataCriteria} className="fixed right-0 top-1/2 z-30 -translate-y-1/2 rounded-l-xl border border-zinc-200 bg-white px-3 py-4 text-xs font-black text-zinc-700 shadow-lg hover:bg-rose-50" aria-label="Mở tiêu chí lọc">☷ Tiêu chí</button>
      {showDataCriteria ? (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/40" onClick={() => setShowDataCriteria(false)}>
          <section role="dialog" aria-modal="true" aria-label="Chọn tiêu chí hiển thị kho" className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl" onClick={event => event.stopPropagation()}>
            <header className="flex items-center justify-between border-b px-5 py-4">
              <div>
                <h2 className="text-lg font-black text-zinc-900">Chọn tiêu chí</h2>
                <p className="mt-1 text-xs text-zinc-500">Chọn khoảng ngày và đơn vị cần xem.</p>
              </div>
              <button type="button" onClick={() => setShowDataCriteria(false)} className="rounded-lg border px-3 py-2 text-sm font-bold text-zinc-700">Đóng</button>
            </header>
            <div className="flex-1 overflow-y-auto p-5">{renderCriteriaFields()}</div>
            <footer className="flex justify-end gap-2 border-t p-4">
              <button type="button" onClick={() => setShowDataCriteria(false)} className="rounded-lg border px-4 py-2 text-sm font-bold text-zinc-700">Hủy</button>
              <button type="button" disabled={!canApplyCriteria} onClick={applyCriteria} className="rounded-lg bg-[#ef1b2d] px-5 py-2 text-sm font-black text-white disabled:cursor-not-allowed disabled:bg-zinc-300">Xem</button>
            </footer>
          </section>
        </div>
      ) : null}
      {detail && (() => {
        const detailRows = (detail.row.movement_details || []).filter(
          item => (String(item.loai_phieu || '').toLowerCase() === 'xuat' ? 'xuat' : 'nhap') === detail.type
        );
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setDetail(null)}>
            <section role="dialog" aria-modal="true" aria-label="Chi tiết phiếu kho" className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={event => event.stopPropagation()}>
              <header className="flex justify-between gap-4 border-b p-5">
                <div>
                  <h2 className="text-lg font-black">Chi tiết {detail.type === 'nhap' ? 'nhập kho' : 'xuất kho'}</h2>
                  <p className="text-sm text-zinc-600">{detail.row.ma_sp || '—'} · {detail.row.ten_san_xuat || '—'}</p>
                </div>
                <div className="flex items-center gap-2">
                  <SlipViewModeToggle value={viewMode} onChange={setViewMode} />
                  <button type="button" onClick={() => setDetail(null)} className="rounded-lg border px-3 py-2 font-bold">Đóng</button>
                </div>
              </header>
              <div className="overflow-auto">
                <table className="w-full min-w-[860px] text-sm">
                  <thead className="bg-zinc-100 text-left">
                    <tr>
                      {viewMode === 'phieu' ? <th className="w-8" /> : null}
                      {SLIP_DETAIL_HEADERS.map(label => (
                        <th key={label} className="px-4 py-3">{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {detailRows.length ? detailRows.map((item, i) => {
                      const route = resolveSlipRoute(item);
                      return (
                        <SlipDetailRows
                          key={`${item.id || i}-${i}`}
                          maPhieu={item.ma_phieu || ''}
                          productCode={detail.row.ma_sp}
                          columnCount={8}
                          expandable={viewMode === 'phieu'}
                          productionNameOnly
                          routeSummary={route.summary}
                        >
                          <td className="px-4 py-3 font-bold whitespace-nowrap">{detail.row.ma_sp || '—'}</td>
                          <td className="px-4 py-3 whitespace-nowrap">{item.ngay_phieu?.slice(0, 10).split('-').reverse().join('/') || '—'}</td>
                          <td className="px-4 py-3 font-bold whitespace-nowrap">{item.ma_phieu || '—'}</td>
                          <SlipRouteCells route={route} />
                          <td className="px-4 py-3 font-mono font-semibold tabular-nums">{formatQty(item.so_luong)}</td>
                          <td className="px-4 py-3">{item.don_vi || '—'}</td>
                          <td className="px-4 py-3 font-mono font-semibold tabular-nums">{formatTien(item.thanh_tien)}</td>
                        </SlipDetailRows>
                      );
                    }) : (
                      <tr>
                        <td colSpan={viewMode === 'phieu' ? 9 : 8} className="p-8 text-center text-zinc-500">
                          Không có dòng phiếu trong kỳ.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        );
      })()}
    </div>
  );
}

export default ThanhPhamStockPanel;
