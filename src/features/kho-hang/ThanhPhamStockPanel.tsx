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
    loai_nhap_kho?: string;
    loai_phieu?: string;
    so_luong?: number;
    don_vi?: string;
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

/**
 * /kho-hang → Kho thành phẩm (một màn).
 * Từ ngày → Đến ngày → danh sách SP từ nhap_kho.
 * Mỗi SP một nhóm dòng giống /san-pham: ĐVT gốc, thêm m dài / m² / kg khi có quy đổi.
 */
export function ThanhPhamStockPanel({ warehouseName, topControls, onBack }: Props) {
  const [fromDate, setFromDate] = useState(() => defaultCurrentMonthPeriod().from);
  const [toDate, setToDate] = useState(() => defaultCurrentMonthPeriod().to);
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

  const valueTotals = useMemo(() => {
    const total = { ton_dau: 0, nhap: 0, xuat: 0, ton_cuoi: 0 };
    for (const row of filtered) {
      total.ton_dau += row.ton_dau?.tien ?? 0;
      total.nhap += row.nhap?.tien ?? 0;
      total.xuat += row.xuat?.tien ?? 0;
      total.ton_cuoi += row.ton_cuoi?.tien ?? 0;
    }
    return total;
  }, [filtered]);

  return (
    <div className="space-y-4">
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
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Từ ngày</span>
            <SoTronDatePicker value={fromDate} onChange={setFromDate} />
          </div>
          <div className="space-y-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Đến ngày</span>
            <SoTronDatePicker value={toDate} onChange={setToDate} />
          </div>
          <label className="min-w-[200px] flex-1 space-y-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Tìm SP</span>
            <input
              value={keyword}
              onChange={e => setKeyword(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d]"
              placeholder="Mã / QR / tên / tính chất / nhóm"
            />
          </label>
          <button
            type="button"
            onClick={() => void load()}
            disabled={!canLoad || loading}
            className="rounded-lg bg-[#ef1b2d] px-4 py-2 text-xs font-black uppercase tracking-wide text-white hover:bg-[#d41424] disabled:cursor-not-allowed disabled:bg-zinc-300"
          >
            Tải lại
          </button>
        </div>
        <p className="text-xs font-semibold text-zinc-500">
          Kho: <span className="text-zinc-800">{warehouseName || '—'}</span>
          {' · '}
          Danh sách SP lấy từ sổ nhập kho thành phẩm (không theo ngày). Chọn Từ ngày → Đến ngày để
          tính Tồn đầu / Nhập / Xuất từ phiếu nhập xuất kho. Nhấn vào đơn vị kg để xem các đơn vị khác.
          Cột <strong>Giá trị</strong> = thành tiền trên phiếu (SL × đơn giá), Tồn = Tồn đầu + Nhập − Xuất.
        </p>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          {error}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <table className="w-full min-w-[1560px] text-left text-[12.5px]">
          <thead>
            <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] uppercase tracking-wider text-zinc-500">
              <th className="px-3 py-2">Mã SP</th>
              <th className="px-3 py-2">Mã QR</th>
              <th className="px-3 py-2">Tên sản xuất</th>
              <th className="px-3 py-2">Tính chất</th>
              <th className="px-3 py-2">Nhóm</th>
              <th className="px-3 py-2">Kho</th>
              <th className="px-3 py-2 text-center">Đơn vị</th>
              <th className="px-3 py-2 text-center">Tổng TL (kg)</th>
              <th className="px-3 py-2 text-center">Tồn đầu</th>
              <th className="px-3 py-2 text-center">Nhập</th>
              <th className="px-3 py-2 text-center">Xuất</th>
              <th className="px-3 py-2 text-center">Tồn</th>
              <th className="px-3 py-2 text-center">Giá trị tồn đầu</th>
              <th className="px-3 py-2 text-center">Giá trị nhập</th>
              <th className="px-3 py-2 text-center">Giá trị xuất</th>
              <th className="px-3 py-2 text-center">Giá trị tồn</th>
            </tr>
          </thead>
          <tbody>
            {!canLoad ? (
              <tr>
                <td colSpan={16} className="px-3 py-8 text-center font-semibold text-zinc-400">
                  Chọn Từ ngày và Đến ngày để hiển thị danh sách sản phẩm nhập kho thành phẩm.
                </td>
              </tr>
            ) : loading ? (
              <tr>
                <td colSpan={16} className="px-3 py-8 text-center font-semibold text-zinc-400">
                  Đang tải sổ nhập kho thành phẩm…
                </td>
              </tr>
            ) : !hasLoaded ? (
              <tr>
                <td colSpan={16} className="px-3 py-8 text-center font-semibold text-zinc-400">
                  Chọn khoảng ngày để tải dữ liệu.
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={16} className="px-3 py-8 text-center font-semibold text-zinc-400">
                  Không có sản phẩm trong sổ nhập kho thành phẩm (hoặc không khớp tìm kiếm).
                </td>
              </tr>
            ) : (
              filtered.map(row => {
                const groupKey = `${row.ma_sp_full || row.ma_sp}||${row.ten_sp}||${row.trong_luong_kg_mot_sp || 0}|${row.so_m2_mot_sp || 0}|${row.so_m_dai_mot_sp || 0}||${row.ten_kho}`;
                const otherLines = stockUnitLines(row).filter(line => line.kind !== 'kg' && !(line.kind === 'base' && isKgUnit(line.unit)));
                const lines: StockUnitLine[] = [{ unit: 'kg', kind: isKgUnit(row.don_vi) ? 'base' : 'kg' }, ...(expandedUnits.has(groupKey) ? otherLines : [])];
                const rowSpan = lines.length;
                const quantityClass = (id: string, muted: boolean) => {
                  if (muted) return 'font-bold text-zinc-700';
                  if (id === 'nhap') return 'font-bold text-emerald-700';
                  if (id === 'xuat') return 'font-bold text-rose-700';
                  if (id === 'ton_cuoi') return 'font-bold text-zinc-950';
                  return 'font-bold text-zinc-800';
                };
                const quantityCells = (line: StockUnitLine, muted: boolean) =>
                  (
                    [
                      ['ton_dau', row.ton_dau],
                      ['nhap', row.nhap],
                      ['xuat', row.xuat],
                      ['ton_cuoi', row.ton_cuoi]
                    ] as const
                  ).map(([id, metric]) => (
                    <td
                      key={id}
                      className={`px-3 py-2.5 text-center font-mono tabular-nums ${quantityClass(id, muted)}`}
                    >
                      {id === 'nhap' || id === 'xuat' ? <button type="button" className="underline" onClick={() => setDetail({ row, type: id })} aria-label={`Xem chi tiết ${id === 'nhap' ? 'nhập' : 'xuất'} ${row.ma_sp}`}>{formatQty(metricAmount(metric, line.kind))}</button> : formatQty(metricAmount(metric, line.kind))}
                    </td>
                  ));
                return (
                  <Fragment key={groupKey}>
                    <tr className="border-t-2 border-zinc-300 bg-white">
                      <td rowSpan={rowSpan} className="px-3 py-2.5 align-middle font-bold text-zinc-900">
                        {row.ma_sp || '—'}
                      </td>
                      <td rowSpan={rowSpan} className="px-3 py-2.5 align-middle font-mono text-[11px] font-semibold text-zinc-700">
                        {row.ma_qr || '—'}
                      </td>
                      <td rowSpan={rowSpan} className="px-3 py-2.5 align-middle font-semibold text-zinc-800">
                        {row.ten_san_xuat || '—'}
                      </td>
                      <td rowSpan={rowSpan} className="px-3 py-2.5 align-middle text-zinc-700">
                        {row.tinh_chat || '—'}
                      </td>
                      <td rowSpan={rowSpan} className="px-3 py-2.5 align-middle text-zinc-700">
                        {row.nhom_vthh || '—'}
                      </td>
                      <td rowSpan={rowSpan} className="px-3 py-2.5 align-middle text-zinc-700">
                        {row.ten_kho || warehouseName || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-center font-bold text-zinc-800">{otherLines.length ? <button type="button" className="underline" aria-expanded={expandedUnits.has(groupKey)} aria-label={`${expandedUnits.has(groupKey) ? 'Ẩn' : 'Xem'} chi tiết đơn vị ${row.ma_sp}`} onClick={() => setExpandedUnits(previous => { const next = new Set(previous); if (next.has(groupKey)) next.delete(groupKey); else next.add(groupKey); return next; })}>kg {expandedUnits.has(groupKey) ? '▴' : '▾'}</button> : 'kg'}</td>
                      <td className="px-3 py-2.5 text-center font-mono font-bold tabular-nums text-emerald-800">
                        {formatKg(row.tong_tl_kg ?? row.ton_cuoi?.kg)}
                      </td>
                      {quantityCells(lines[0], false)}
                      <td rowSpan={rowSpan} className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-zinc-800">
                        {formatTien(row.ton_dau?.tien ?? 0)}
                      </td>
                      <td rowSpan={rowSpan} className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-emerald-700">
                        {formatTien(row.nhap?.tien ?? 0)}
                      </td>
                      <td rowSpan={rowSpan} className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-rose-700">
                        {formatTien(row.xuat?.tien ?? 0)}
                      </td>
                      <td rowSpan={rowSpan} className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-zinc-950">
                        {formatTien(row.ton_cuoi?.tien ?? 0)}
                      </td>
                    </tr>
                    {lines.slice(1).map(line => (
                      <tr key={`${groupKey}||${line.kind}`} className="border-t border-zinc-100 bg-zinc-50/70">
                        <td className="px-3 py-2 text-center font-bold text-zinc-700">{line.unit}</td>
                        <td className="px-3 py-2 text-center font-mono font-bold text-zinc-400">—</td>
                        {quantityCells(line, true)}
                      </tr>
                    ))}
                  </Fragment>
                );
              })
            )}
          </tbody>
          <tfoot>
            {canLoad && hasLoaded && filtered.length > 0 ? (
              <tr className="border-t-2 border-zinc-300 bg-zinc-50">
                <td colSpan={12} className="px-3 py-2.5 text-right font-black uppercase tracking-wide text-zinc-700">
                  Tổng giá trị
                </td>
                <td className="px-3 py-2.5 text-right font-mono font-black tabular-nums text-zinc-800">
                  {formatTien(valueTotals.ton_dau)}
                </td>
                <td className="px-3 py-2.5 text-right font-mono font-black tabular-nums text-emerald-700">
                  {formatTien(valueTotals.nhap)}
                </td>
                <td className="px-3 py-2.5 text-right font-mono font-black tabular-nums text-rose-700">
                  {formatTien(valueTotals.xuat)}
                </td>
                <td className="px-3 py-2.5 text-right font-mono font-black tabular-nums text-zinc-950">
                  {formatTien(valueTotals.ton_cuoi)}
                </td>
              </tr>
            ) : null}
          </tfoot>
        </table>
      </div>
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
                          columnCount={7}
                          expandable={viewMode === 'phieu'}
                          productionNameOnly
                          routeSummary={route.summary}
                        >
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
                        <td colSpan={viewMode === 'phieu' ? 8 : 7} className="p-8 text-center text-zinc-500">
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
