import { Fragment, useEffect, useMemo, useState } from 'react';
import { SoTronDatePicker } from '../so-tron/SoTronDatePicker';
import { formatQty as formatQtyUs, formatMoney } from '../../utils';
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

function normalizePersonKey(value: unknown) {
  return normalizeUnitLabel(String(value || '')).replace(/\s+/g, ' ');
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

const STAT_IN_QTY_LABELS = ['Nhập từ sản xuất', 'Mua hàng', 'Bán trả lại KM', 'Bán trả lại khác', 'Điều chuyển', 'Điều chỉnh', 'Nhập khác'];
const STAT_IN_VALUE_LABELS = ['Nhập từ sản xuất', 'Lắp ráp/tháo dỡ', 'Nhập lại NVL', 'Mua hàng', 'Bán trả lại KM', 'Bán trả lại khác', 'Điều chuyển', 'Điều chỉnh', 'Nhập khác'];
const STAT_OUT_QTY_LABELS = ['Sản xuất', 'Mua trả lại', 'Bán hàng', 'Khuyến mại', 'Điều chuyển', 'Điều chỉnh', 'Xuất khác'];
const STAT_OUT_VALUE_LABELS = ['Sản xuất', 'Mua trả lại, giảm giá', 'Bán hàng', 'Khuyến mại', 'Điều chuyển', 'Điều chỉnh', 'Xuất khác'];
const DATA_UNIT_OPTIONS = ['Tấm', 'Cuộn', 'kg', 'm dài', 'm²'] as const;
type DataUnitOption = typeof DATA_UNIT_OPTIONS[number];
function defaultDataUnitsForWarehouse(warehouseName: string): DataUnitOption[] {
  const warehouse = normalizeUnitLabel(warehouseName);
  if (warehouse.includes('rong')) return ['Tấm', 'Cuộn', 'kg'];
  if (warehouse.includes('song')) return ['Tấm', 'Cuộn', 'kg', 'm dài'];
  return [...DATA_UNIT_OPTIONS];
}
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
      else if (reason.includes('ban tra lai') && (reason.includes('khuyen mai') || /\bkm\b/.test(reason))) { qi = 2; vi = 4; }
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
  const [selectedDataUnits, setSelectedDataUnits] = useState<DataUnitOption[]>(() => defaultDataUnitsForWarehouse(warehouseName));
  const [draftDataUnits, setDraftDataUnits] = useState<DataUnitOption[]>(() => defaultDataUnitsForWarehouse(warehouseName));
  const [selectedDataDetailColumns, setSelectedDataDetailColumns] = useState<DataDetailColumnSelection>(allDataDetailColumns);
  const [draftDataDetailColumns, setDraftDataDetailColumns] = useState<DataDetailColumnSelection>(allDataDetailColumns);
  const [fromDate, setFromDate] = useState(() => defaultCurrentMonthPeriod().from);
  const [toDate, setToDate] = useState(() => defaultCurrentMonthPeriod().to);
  const [draftFromDate, setDraftFromDate] = useState(() => defaultCurrentMonthPeriod().from);
  const [draftToDate, setDraftToDate] = useState(() => defaultCurrentMonthPeriod().to);
  const [keyword, setKeyword] = useState('');
  const [rows, setRows] = useState<ThanhPhamStockRow[]>([]);
  const [salesEmployeeRegions, setSalesEmployeeRegions] = useState<Map<string, string>>(() => new Map());
  const [loading, setLoading] = useState(false);
  const [exportProgress, setExportProgress] = useState<number | null>(null);
  const [exportMessage, setExportMessage] = useState('');
  const [exportError, setExportError] = useState('');
  const [error, setError] = useState('');
  const [hasLoaded, setHasLoaded] = useState(false);
  const [detail, setDetail] = useState<{ row: ThanhPhamStockRow; type: 'all' | 'nhap' | 'xuat' } | null>(null);
  const [expandedUnits, setExpandedUnits] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const defaults = defaultDataUnitsForWarehouse(warehouseName);
    setSelectedDataUnits(defaults);
    setDraftDataUnits(defaults);
  }, [warehouseName]);

  useEffect(() => {
    let cancelled = false;
    void fetch('/api/nhan-su?format=groups&scope=all')
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Không tải được khu vực nhân viên.');
        const regions = new Map<string, string>();
        for (const branch of Array.isArray(data.branches) ? data.branches : []) {
          for (const department of Array.isArray(branch.departments) ? branch.departments : []) {
            for (const staff of Array.isArray(department.members) ? department.members : []) {
              const name = normalizePersonKey(staff.name || staff.nhan_su);
              const region = String(staff.region || staff.khu_vuc || '').trim();
              if (name && region) regions.set(name, region);
            }
          }
        }
        if (!cancelled) setSalesEmployeeRegions(regions);
      })
      .catch(() => {
        if (!cancelled) setSalesEmployeeRegions(new Map());
      });
    return () => { cancelled = true; };
  }, []);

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
        (row.movement_details || []).some(movement => {
          const staffKey = normalizePersonKey(movement.nhan_vien_kinh_doanh);
          const region = normalizeUnitLabel(salesEmployeeRegions.get(staffKey) || '');
          return region.includes('trung') && String(movement.khach_hang || '').toLocaleLowerCase('vi').includes(q);
        }) ||
        row.nhom_vthh.toLocaleLowerCase('vi').includes(q) ||
        String(row.tinh_chat || '')
          .toLocaleLowerCase('vi')
          .includes(q)
    );
  }, [keyword, rows, salesEmployeeRegions]);
  const statisticsRows = useMemo(() => groupStatisticsRows(filtered), [filtered]);
  const exportRowCount = displayMode === 'statistics' ? statisticsRows.length : filtered.length;
  const getDataIdentity = (row: ThanhPhamStockRow) => {
    let latestInboundDate = '';
    const staffNames = new Set<string>();
    const customerNames = new Set<string>();
    for (const movement of row.movement_details || []) {
      const movementDate = String(movement.ngay_phieu || '').slice(0, 10);
      if (String(movement.loai_phieu || '').toLowerCase() !== 'xuat') {
        if (movementDate > latestInboundDate) latestInboundDate = movementDate;
        const staffName = String(movement.nhan_vien_kinh_doanh || '').trim();
        if (staffName) staffNames.add(staffName);
        const employeeKey = normalizePersonKey(movement.nhan_vien_kinh_doanh);
        const employeeRegion = normalizeUnitLabel(salesEmployeeRegions.get(employeeKey) || '');
        const customerName = employeeRegion.includes('trung') ? String(movement.khach_hang || '').trim() : '';
        if (customerName) customerNames.add(customerName);
      }
    }
    const date = latestInboundDate ? latestInboundDate.split('-').reverse().join('/') : '—';
    const staff = [...staffNames].join(' / ') || '—';
    const customer = [...customerNames].join(' / ') || '—';
    return { date, staff, customer };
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
  const openProductMovements = (row: ThanhPhamStockRow, type: 'all' | 'nhap' | 'xuat' = 'all') => {
    setDetail({ row, type });
  };
  const dataMetricCells = (metric: ThanhPhamStockMetric | undefined, row: ThanhPhamStockRow, key: string, type?: 'nhap' | 'xuat') => [
    ...selectedDataUnits.map(unit => {
      const value = dataUnitMetric(metric, row, unit);
      return <td key={`${key}-${unit}`} className="border-r border-zinc-100 px-2 py-2 text-right font-mono tabular-nums">{type ? <button type="button" onClick={() => openProductMovements(row, type)} className="rounded px-1 font-semibold text-sky-700 underline decoration-sky-300 underline-offset-2 hover:bg-sky-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600" aria-label={`Xem phiếu ${type === 'nhap' ? 'nhập' : 'xuất'} của ${row.ma_sp}`}>{formatQty(value)}</button> : formatQty(value)}</td>;
    }),
    <td key={`${key}-value`} className="border-r border-zinc-100 px-2 py-2 text-right font-mono tabular-nums">{type ? <button type="button" onClick={() => openProductMovements(row, type)} className="rounded px-1 font-semibold text-sky-700 underline decoration-sky-300 underline-offset-2 hover:bg-sky-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600" aria-label={`Xem phiếu ${type === 'nhap' ? 'nhập' : 'xuất'} của ${row.ma_sp}`}>{formatTien(metric?.tien)}</button> : formatTien(metric?.tien)}</td>
  ];
  const draftDetailColumnCount = Object.values(draftDataDetailColumns).reduce((total, indexes) => total + indexes.length, 0);
  const dataDetailColumnCount = 8 + selectedDataUnits.length * 2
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
  const exportExcel = async () => {
    if (exportProgress !== null || loading || !hasLoaded || filtered.length === 0) return;
    setExportProgress(0);
    setExportMessage('Đang chuẩn bị dữ liệu...');
    setExportError('');
    try {
      const isStatistics = displayMode === 'statistics';
      const view = isStatistics ? statisticsView : dataView;
      const exportRows = isStatistics ? statisticsRows : filtered;
      if (exportRows.length + 6 > 1_048_576) throw new Error('Excel chỉ hỗ trợ tối đa 1.048.576 dòng trong một trang tính.');
      const detailView = view === 'detail';
      const baseHeaders = ['Mã hàng', 'Tên hàng', ...(!isStatistics ? ['Ngày nhập', 'Nhân viên kinh doanh', 'Khách hàng'] : []), 'ĐVT'];
      const groupRow = Array<string>(baseHeaders.length).fill('');
      const leafRow = Array<string>(baseHeaders.length).fill('');
      const verticalHeaders = baseHeaders.map((label, column) => {
        groupRow[column] = label;
        return column;
      });
      const merges: Array<{ startRow: number; endRow: number; startCol: number; endCol: number }> = verticalHeaders.map(column => ({ startRow: 4, endRow: 5, startCol: column + 1, endCol: column + 1 }));
      const valueColumns: number[] = [];
      const addGroup = (label: string, fields: Array<{ label: string; isValue?: boolean }>) => {
        if (!fields.length) return [] as number[];
        const start = groupRow.length;
        groupRow.push(label);
        leafRow.push(fields[0].label);
        const indexes = [start];
        if (fields[0].isValue) valueColumns.push(start);
        for (let index = 1; index < fields.length; index += 1) {
          indexes.push(groupRow.length);
          groupRow.push('');
          leafRow.push(fields[index].label);
          if (fields[index].isValue) valueColumns.push(groupRow.length - 1);
        }
        if (fields.length > 1) merges.push({ startRow: 4, endRow: 4, startCol: start + 1, endCol: groupRow.length });
        return indexes;
      };
      const unitFields = selectedDataUnits.map(unit => ({ label: `Số lượng (${unit})` }));
      const addPeriodGroups = () => {
        addGroup('Đầu kỳ', [...selectedDataUnits.map(unit => ({ label: `SL ${unit}` })), { label: 'Giá trị', isValue: true }]);
        addGroup('Nhập', [...selectedDataUnits.map(unit => ({ label: `SL ${unit}` })), { label: 'Giá trị', isValue: true }]);
        addGroup('Xuất', [...selectedDataUnits.map(unit => ({ label: `SL ${unit}` })), { label: 'Giá trị', isValue: true }]);
        addGroup('Cuối kỳ', [...selectedDataUnits.map(unit => ({ label: `SL ${unit}` })), { label: 'Giá trị', isValue: true }]);
      };
      if (detailView) {
        addGroup('Đầu kỳ', [...unitFields, { label: 'Giá trị', isValue: true }]);
        const inboundQtyFields = selectedDataUnits.flatMap(unit => selectedDataDetailColumns.inboundQty.map(i => ({
          label: `${DATA_DETAIL_COLUMN_OPTIONS.inboundQty[i]} (${unit})`
        })));
        const inboundValueFields = selectedDataDetailColumns.inboundValue.map(i => ({ label: DATA_DETAIL_COLUMN_OPTIONS.inboundValue[i], isValue: true }));
        addGroup('Số lượng nhập', inboundQtyFields);
        addGroup('Giá trị nhập', inboundValueFields);
        const outboundQtyFields = selectedDataUnits.flatMap(unit => selectedDataDetailColumns.outboundQty.map(i => ({
          label: `${DATA_DETAIL_COLUMN_OPTIONS.outboundQty[i]} (${unit})`
        })));
        const outboundValueFields = selectedDataDetailColumns.outboundValue.map(i => ({ label: DATA_DETAIL_COLUMN_OPTIONS.outboundValue[i], isValue: true }));
        addGroup('Số lượng xuất', outboundQtyFields);
        addGroup('Giá trị xuất', outboundValueFields);
        addGroup('Cuối kỳ', [...unitFields, { label: 'Giá trị', isValue: true }]);
      } else {
        addPeriodGroups();
      }
      const columnCount = groupRow.length;

      const metricCells = (row: ThanhPhamStockRow, metric: ThanhPhamStockMetric | undefined) => [
        ...selectedDataUnits.map(unit => dataUnitMetric(metric, row, unit) ?? '—'),
        metric?.tien ?? '—'
      ];
      const makeRow = (row: ThanhPhamStockRow): (string | number)[] => {
        const base: (string | number)[] = [row.ma_sp || '—', row.ten_san_xuat || '—'];
        if (!isStatistics) {
          const identity = getDataIdentity(row);
          base.push(identity.date, identity.staff, identity.customer);
        }
        base.push(row.don_vi || '—');
        if (!detailView) return [...base, ...[row.ton_dau, row.nhap, row.xuat, row.ton_cuoi].flatMap(metric => metricCells(row, metric))];

        const statsByUnit = selectedDataUnits.map(unit => ({ unit, stats: stockStatistics(row, unit) }));
        const valueStats = stockStatistics(row, 'kg');
        const opening = [...selectedDataUnits.map(unit => dataUnitMetric(row.ton_dau, row, unit) ?? '—'), '—'];
        const inboundQty = selectedDataUnits.flatMap(unit => {
          const stats = statsByUnit.find(item => item.unit === unit)?.stats;
          return selectedDataDetailColumns.inboundQty.map(i => dataUnitMetric(row.nhap, row, unit) === undefined ? '—' : stats?.inboundQty[i] ?? 0);
        });
        const inboundValue = selectedDataDetailColumns.inboundValue.map(i => valueStats.inboundValue[i]);
        const outboundQty = selectedDataUnits.flatMap(unit => {
          const stats = statsByUnit.find(item => item.unit === unit)?.stats;
          return selectedDataDetailColumns.outboundQty.map(i => dataUnitMetric(row.xuat, row, unit) === undefined ? '—' : stats?.outboundQty[i] ?? 0);
        });
        const outboundValue = selectedDataDetailColumns.outboundValue.map(i => valueStats.outboundValue[i]);
        const ending = [...selectedDataUnits.map(unit => dataUnitMetric(row.ton_cuoi, row, unit) ?? '—'), '—'];
        return [...base, ...opening, ...inboundQty, ...inboundValue, ...outboundQty, ...outboundValue, ...ending];
      };

      const formatDate = (value: string) => value.split('-').reverse().join('/');
      const makeTotalsRow = (rowsToTotal: Array<(string | number)[]>) => {
        const totals: (string | number)[] = [`Tên kho: ${warehouseName}`, ...Array(baseHeaders.length - 1).fill('')];
        for (let column = baseHeaders.length; column < columnCount; column += 1) {
          const total = rowsToTotal.reduce((sum, row) => sum + (typeof row[column] === 'number' ? Number(row[column]) : 0), 0);
          totals[column] = rowsToTotal.some(row => typeof row[column] === 'number') ? total : '';
        }
        return totals;
      };
      const exportMatrix: (string | number)[][] = [
        [`${isStatistics ? 'THỐNG KÊ' : 'DỮ LIỆU'} KHO THÀNH PHẨM - ${detailView ? 'CHI TIẾT' : 'TỔNG HỢP'}`],
        [`Kho: ${warehouseName} | Nhóm VTHH: Thành phẩm | Từ ngày: ${formatDate(fromDate)} | Đến ngày: ${formatDate(toDate)}`],
        Array(columnCount).fill(''),
        groupRow,
        leafRow,
        Array(columnCount).fill('')
      ];
      const chunkSize = 250;
      for (let start = 0; start < exportRows.length; start += chunkSize) {
        const chunk = exportRows.slice(start, start + chunkSize).map(makeRow);
        exportMatrix.push(...chunk);
        const done = Math.min(start + chunk.length, exportRows.length);
        setExportProgress(Math.min(88, Math.round(done / exportRows.length * 88)));
        setExportMessage(`Đang xử lý ${done.toLocaleString('vi-VN')} / ${exportRows.length.toLocaleString('vi-VN')} dòng...`);
        await new Promise<void>(resolve => window.setTimeout(resolve, 0));
      }
      const detailDataRows = exportMatrix.slice(6);
      exportMatrix[5] = makeTotalsRow(detailDataRows);
      setExportProgress(92);
      setExportMessage('Đang tạo tệp Excel, vui lòng chờ...');
      await new Promise<void>(resolve => window.setTimeout(resolve, 0));
      const worker = new Worker(new URL('./thanhPhamStockExport.worker.ts', import.meta.url), { type: 'module' });
      let buffer: ArrayBuffer;
      try {
        buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
          worker.onmessage = (event: MessageEvent<{ buffer?: ArrayBuffer; error?: string }>) => {
            if (event.data.error) reject(new Error(event.data.error));
            else if (event.data.buffer) resolve(event.data.buffer);
            else reject(new Error('Worker không trả về dữ liệu Excel.'));
          };
          worker.onerror = event => reject(new Error(event.message || 'Không thể tạo tệp Excel.'));
          worker.postMessage({
            rows: exportMatrix,
            headers: leafRow,
            sheetName: isStatistics ? 'Thống kê' : 'Dữ liệu',
            merges,
            valueColumns,
            verticalHeaders,
            columnCount
          });
        });
      } finally {
        worker.terminate();
      }
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `Kho-${warehouseName.replace(/[\\/:*?"<>|]/g, '-').trim()}-${isStatistics ? 'thong-ke' : 'du-lieu'}-${view}-${fromDate}-${toDate}.xlsx`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setExportProgress(100);
      setExportMessage(`Đã xuất ${exportRows.length.toLocaleString('vi-VN')} dòng.`);
      await new Promise<void>(resolve => window.setTimeout(resolve, 650));
      setExportProgress(null);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Không thể xuất tệp Excel.');
      setExportMessage('Xuất dữ liệu chưa hoàn tất.');
      setExportProgress(null);
    }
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
        <button type="button" onClick={() => setDraftDataUnits(defaultDataUnitsForWarehouse(warehouseName))} className="rounded-lg border px-3 py-2 text-xs font-bold text-zinc-700">Tự chọn theo kho</button>
        <button type="button" onClick={() => setDraftDataUnits([...DATA_UNIT_OPTIONS])} className="rounded-lg border px-3 py-2 text-xs font-bold text-zinc-700">Chọn tất cả</button>
        <button type="button" onClick={() => setDraftDataUnits([])} className="rounded-lg border px-3 py-2 text-xs font-bold text-zinc-700">Bỏ chọn</button>
      </div>
      {!draftDataUnits.length ? <p className="text-xs font-semibold text-rose-600">Chọn ít nhất một đơn vị để xem bảng.</p> : null}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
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
        <button
          type="button"
          onClick={() => void exportExcel()}
          disabled={!hasLoaded || loading || exportRowCount === 0 || exportProgress !== null}
          className="rounded-lg border border-emerald-700 bg-emerald-600 px-4 py-2 text-xs font-black uppercase tracking-wide text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Xuất Excel{exportRowCount ? ` (${exportRowCount.toLocaleString('vi-VN')} dòng)` : ''}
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
      {exportError ? (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          {exportError}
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
                      <td className="sticky left-0 z-10 min-w-[180px] border-r border-zinc-200 bg-inherit px-3 py-2.5 font-bold text-zinc-900"><button type="button" onClick={() => openProductMovements(row)} aria-label={`Xem phát sinh của dòng sản phẩm ${row.ma_sp} ${row.ten_san_xuat || row.ten_sp}`} className="rounded px-1 text-left text-sky-700 hover:bg-sky-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600"><span className="underline decoration-sky-300 underline-offset-2">{row.ma_sp || '—'}</span><span className="mt-0.5 block text-[10px] font-semibold text-zinc-500">Xem phát sinh dòng này</span></button></td>
                      <td className="sticky left-[180px] z-10 min-w-[300px] border-r border-zinc-200 bg-inherit px-3 py-2.5 font-semibold text-zinc-800">{row.ten_san_xuat || '—'}</td>
                      <td className="border-r border-zinc-100 px-2 py-2 text-center font-semibold">{row.don_vi || '—'}</td>
                      {[row.ton_dau, row.nhap, row.xuat, row.ton_cuoi].flatMap((metric, metricIndex) => dataMetricCells(metric, row, `statistics-summary-${metricIndex}`, metricIndex === 1 ? 'nhap' : metricIndex === 2 ? 'xuat' : undefined))}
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
                    <td className="sticky left-0 z-10 min-w-[180px] border-r border-zinc-200 bg-inherit px-3 py-2.5 font-bold text-zinc-900"><button type="button" onClick={() => openProductMovements(row)} aria-label={`Xem phát sinh của dòng sản phẩm ${row.ma_sp} ${row.ten_san_xuat || row.ten_sp}`} className="rounded px-1 text-left text-sky-700 hover:bg-sky-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600"><span className="underline decoration-sky-300 underline-offset-2">{row.ma_sp || '—'}</span><span className="mt-0.5 block text-[10px] font-semibold text-zinc-500">Xem phát sinh dòng này</span></button></td>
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
                  <th rowSpan={2} className="min-w-[180px] border-r px-2 py-2">Khách hàng</th>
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
                  const { date, staff, customer } = getDataIdentity(row);
                  return <tr key={`data-summary-${row.ma_sp_full || row.ma_sp}-${row.ten_sp}-${row.ten_kho}`} className={`border-t border-zinc-200 ${index % 2 ? 'bg-zinc-50' : 'bg-white'}`}>
                    <td className="sticky left-0 z-10 min-w-[160px] border-r border-zinc-200 bg-inherit px-3 py-2.5 font-bold text-zinc-900"><button type="button" onClick={() => openProductMovements(row)} aria-label={`Xem phát sinh của dòng sản phẩm ${row.ma_sp} ${row.ten_san_xuat || row.ten_sp}`} className="rounded px-1 text-left text-sky-700 hover:bg-sky-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600"><span className="underline decoration-sky-300 underline-offset-2">{row.ma_sp || '—'}</span><span className="mt-0.5 block text-[10px] font-semibold text-zinc-500">Xem phát sinh dòng này</span></button></td>
                    <td className="sticky left-[160px] z-10 min-w-[260px] border-r border-zinc-200 bg-inherit px-2 py-2.5 font-semibold">{row.ten_san_xuat || '—'}</td>
                    <td className="border-r border-zinc-100 px-2 py-2.5 text-center">{date}</td>
                    <td className="border-r border-zinc-100 px-2 py-2.5">{staff}</td>
                    <td className="border-r border-zinc-100 px-2 py-2.5">{customer}</td>
                    <td className="border-r border-zinc-100 px-2 py-2.5 text-center font-semibold">{row.don_vi || '—'}</td>
                    {[row.ton_dau, row.nhap, row.xuat, row.ton_cuoi].flatMap((metric, metricIndex) => dataMetricCells(metric, row, `data-${metricIndex}`, metricIndex === 1 ? 'nhap' : metricIndex === 2 ? 'xuat' : undefined))}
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
                <th rowSpan={2} className="min-w-[180px] border-r px-2 py-2">Khách hàng</th>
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
                const { date, staff, customer } = getDataIdentity(row);
                const statsByUnit = selectedDataUnits.map(unit => ({ unit, stats: stockStatistics(row, unit) }));
                const valueStats = stockStatistics(row, 'kg');
                const qtyCell = (value: number | undefined, bold = false, key?: string) => <td key={key} className={`border-r border-zinc-100 px-2 py-2 text-right font-mono tabular-nums ${bold ? 'font-black' : ''}`}>{formatQty(value)}</td>;
                const valueCell = (value: number, key?: string) => <td key={key} className="border-r border-zinc-100 px-2 py-2 text-right font-mono tabular-nums">{formatTien(value)}</td>;
                return <tr key={`data-detail-${row.ma_sp_full || row.ma_sp}-${row.ten_sp}-${row.ten_kho}`} className={`border-t border-zinc-200 ${index % 2 ? 'bg-zinc-50' : 'bg-white'}`}>
                  <td className="sticky left-0 z-10 min-w-[170px] border-r border-zinc-200 bg-inherit px-3 py-2.5 font-bold text-zinc-900"><button type="button" onClick={() => openProductMovements(row)} aria-label={`Xem phát sinh của dòng sản phẩm ${row.ma_sp} ${row.ten_san_xuat || row.ten_sp}`} className="rounded px-1 text-left text-sky-700 hover:bg-sky-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600"><span className="underline decoration-sky-300 underline-offset-2">{row.ma_sp || '—'}</span><span className="mt-0.5 block text-[10px] font-semibold text-zinc-500">Xem phát sinh dòng này</span></button></td>
                  <td className="sticky left-[170px] z-10 min-w-[280px] border-r border-zinc-200 bg-inherit px-2 py-2.5 font-semibold">{row.ten_san_xuat || '—'}</td>
                  <td className="border-r border-zinc-100 px-2 py-2.5 text-center">{date}</td>
                  <td className="border-r border-zinc-100 px-2 py-2.5">{staff}</td>
                  <td className="border-r border-zinc-100 px-2 py-2.5">{customer}</td>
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
        const getMovementType = (item: NonNullable<ThanhPhamStockRow['movement_details']>[number]) =>
          String(item.loai_phieu || '').toLowerCase() === 'xuat' ? 'xuat' : 'nhap';
        const allDetailRows = [...(detail.row.movement_details || [])].sort((a, b) =>
          String(b.ngay_phieu || '').localeCompare(String(a.ngay_phieu || ''))
        );
        const detailRows = detail.type === 'all' ? allDetailRows : allDetailRows.filter(item => getMovementType(item) === detail.type);
        const inboundCount = allDetailRows.filter(item => getMovementType(item) === 'nhap').length;
        const outboundCount = allDetailRows.filter(item => getMovementType(item) === 'xuat').length;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/55 p-2 backdrop-blur-[2px] sm:p-4" onClick={() => setDetail(null)}>
            <section role="dialog" aria-modal="true" aria-label="Phát sinh nhập xuất theo dòng sản phẩm" className="flex max-h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl" onClick={event => event.stopPropagation()}>
              <header className="border-b border-zinc-200 bg-gradient-to-r from-white via-white to-rose-50/70 px-4 py-4 sm:px-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-100 text-sm font-black text-rose-700">N/X</span>
                      <div>
                        <h2 className="text-lg font-black tracking-tight text-zinc-900 sm:text-xl">Phát sinh nhập, xuất của dòng sản phẩm</h2>
                        <p className="mt-0.5 text-xs font-medium text-zinc-500">Kho {detail.row.ten_kho || warehouseName} · Kỳ {fromDate.split('-').reverse().join('/')} – {toDate.split('-').reverse().join('/')}</p>
                      </div>
                    </div>
                    <p className="mt-2 text-xs text-zinc-500">Các phiếu dưới đây là phát sinh của đúng dòng sản phẩm được chọn trong bảng.</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <span className="rounded-md border border-sky-200 bg-sky-50 px-2 py-1 font-mono font-black text-sky-800">{detail.row.ma_sp || '—'}</span>
                      <span className="font-semibold text-zinc-700">{detail.row.ten_san_xuat || detail.row.ten_sp || '—'}</span>
                      <span className="text-xs text-zinc-500">ĐVT: {detail.row.don_vi || '—'}</span>
                    </div>
                    {hasAmount([detail.row.trong_luong_kg_mot_sp, detail.row.so_m2_mot_sp, detail.row.so_m_dai_mot_sp]) ? (
                      <p className="mt-1 text-[11px] font-medium text-zinc-500">Quy đổi một SP: {detail.row.trong_luong_kg_mot_sp ? `${formatQty(detail.row.trong_luong_kg_mot_sp)} kg` : null}{detail.row.so_m2_mot_sp ? ` · ${formatQty(detail.row.so_m2_mot_sp)} m²` : null}{detail.row.so_m_dai_mot_sp ? ` · ${formatQty(detail.row.so_m_dai_mot_sp)} m dài` : null}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => setDetail(null)} className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-bold text-zinc-700 transition hover:bg-zinc-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-600">Đóng</button>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div role="group" aria-label="Lọc loại phiếu" className="inline-flex rounded-xl border border-zinc-200 bg-zinc-100 p-1">
                    {([
                      { id: 'all', label: `Tất cả (${allDetailRows.length})` },
                      { id: 'nhap', label: `Nhập (${inboundCount})` },
                      { id: 'xuat', label: `Xuất (${outboundCount})` }
                    ] as const).map(option => (
                      <button key={option.id} type="button" aria-pressed={detail.type === option.id} onClick={() => setDetail(current => current ? { ...current, type: option.id } : current)} className={`rounded-lg px-3 py-2 text-xs font-black transition ${detail.type === option.id ? 'bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200' : 'text-zinc-500 hover:text-zinc-800'}`}>
                        {option.label}
                      </button>
                    ))}
                  </div>
                  <span className="text-xs font-semibold text-zinc-500">Đang hiển thị {detailRows.length} dòng phiếu</span>
                </div>
              </header>
              <div className="min-h-0 flex-1 overflow-auto bg-zinc-50/60 p-3 sm:p-4">
                {detailRows.length ? (
                  <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
                    <div className="overflow-auto">
                      <table className="w-full min-w-[1220px] text-left text-xs sm:text-[13px]">
                        <thead className="sticky top-0 z-10 bg-zinc-100 text-[10px] font-black uppercase tracking-wide text-zinc-600 shadow-[0_1px_0_#e4e4e7]">
                          <tr>{['Loại', 'Ngày', 'Khách hàng', 'Mã phiếu', 'Kho đi', 'Kho tới / diễn giải', 'Số lượng', 'ĐVT', 'Thành tiền', 'Kg', 'm²', 'm dài'].map(label => <th key={label} className="whitespace-nowrap px-3 py-3">{label}</th>)}</tr>
                        </thead>
                        <tbody>
                          {detailRows.map((item, i) => {
                            const type = getMovementType(item);
                            const route = resolveSlipRoute(item);
                            const customer = String(item.khach_hang || route.khachHangPhu || '').trim();
                            const destination = route.khoToiHoacKhachHang === customer ? '—' : route.khoToiHoacKhachHang;
                            return (
                              <tr key={`${item.id || i}-${i}`} className={`border-t border-zinc-100 transition-colors hover:bg-zinc-50 ${type === 'nhap' ? 'border-l-2 border-l-emerald-500' : 'border-l-2 border-l-rose-500'}`}>
                                <td className="px-3 py-3"><span className={`inline-flex min-w-14 justify-center rounded-full px-2 py-1 text-[10px] font-black ${type === 'nhap' ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'}`}>{type === 'nhap' ? 'Nhập' : 'Xuất'}</span></td>
                                <td className="whitespace-nowrap px-3 py-3 text-zinc-600">{item.ngay_phieu?.slice(0, 10).split('-').reverse().join('/') || '—'}</td>
                                <td className="max-w-48 truncate px-3 py-3 font-semibold text-zinc-800" title={customer || undefined}>{customer || '—'}</td>
                                <td className="whitespace-nowrap px-3 py-3 font-bold text-sky-800">{item.ma_phieu || '—'}</td>
                                <td className="whitespace-nowrap px-3 py-3 text-zinc-700">{route.khoDi}</td>
                                <td className="whitespace-nowrap px-3 py-3 text-zinc-700">{destination || '—'}{route.badge ? <span className="ml-1.5 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-bold text-zinc-600">{route.badge}</span> : null}<span className="block max-w-64 truncate text-[10px] text-zinc-500" title={route.summary}>{route.summary}</span></td>
                                <td className="px-3 py-3 text-right font-mono font-bold tabular-nums">{formatQty(item.so_luong)}</td>
                                <td className="px-3 py-3 text-zinc-600">{item.don_vi || '—'}</td>
                                <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums">{formatTien(item.thanh_tien)}</td>
                                <td className="px-3 py-3 text-right font-mono tabular-nums">{formatQty(item.trong_luong_kg)}</td>
                                <td className="px-3 py-3 text-right font-mono tabular-nums">{formatQty(item.so_m2)}</td>
                                <td className="px-3 py-3 text-right font-mono tabular-nums">{formatQty(item.so_m_dai)}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="flex min-h-52 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white px-5 text-center">
                    <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-zinc-100 text-lg font-black text-zinc-500">—</span>
                    <p className="font-bold text-zinc-700">{allDetailRows.length ? 'Không có phiếu theo loại đang chọn.' : 'Chưa có phiếu nhập hoặc xuất trong kỳ này.'}</p>
                    <p className="mt-1 text-xs text-zinc-500">Thử chọn kỳ ngày khác trong tiêu chí Kho hàng.</p>
                  </div>
                )}
              </div>
            </section>
          </div>
        );
      })()}
      {exportProgress !== null ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/55 p-4" aria-live="polite">
          <section role="dialog" aria-modal="true" aria-label="Đang xuất dữ liệu Excel" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-xl font-black text-emerald-700">X</div>
              <div>
                <h2 className="text-lg font-black text-slate-900">Đang xuất dữ liệu</h2>
                <p className="mt-1 text-sm text-slate-600">{exportMessage}</p>
              </div>
            </div>
            <div className="mt-5 h-3 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-emerald-600 transition-[width] duration-200" style={{ width: `${exportProgress}%` }} />
            </div>
            <div className="mt-2 flex justify-between text-xs font-bold text-slate-500">
              <span>Vui lòng không đóng phần mềm trong lúc xuất.</span>
              <span>{exportProgress}%</span>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

export default ThanhPhamStockPanel;
