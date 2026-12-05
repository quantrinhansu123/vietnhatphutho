import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatMoney, formatQty } from '../../utils';
import {
  SLIP_DETAIL_HEADERS,
  SlipDetailRows,
  SlipRouteCells,
  SlipViewModeToggle,
  type SlipViewMode
} from './SlipDetailRows';
import {
  buildCutOrderRouteMap,
  buildTransferRouteMap,
  extractCutOrderIdFromSlipCode,
  resolveSlipRoute,
  type CutOrderRouteRecord,
  type TransferSlipRecord
} from './slipRoute';
import {
  KHO_HANG_MIEN_TABS,
  buildMienCatalogIndex,
  matchMienMovement,
  computeMienStock,
  type KhoHangRegion,
  type MienCatalogProduct,
  type MienMovement,
  type MienStockRow
} from './mienStock';

const PAGE_SIZE = 200;

function isoToday() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function currentStockPeriod() {
  const to = isoToday();
  return { from: `${to.slice(0, 8)}01`, to };
}

type CatalogState = Record<KhoHangRegion, MienCatalogProduct[]>;

async function fetchRegionCatalog(region: KhoHangRegion, table: string): Promise<MienCatalogProduct[]> {
  const response = await fetch(`/api/san-pham?format=table&mien=${encodeURIComponent(region)}`);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Không thể tải danh mục ${region}.`);
  // Xác nhận API đọc đúng một bảng của miền, không lẫn nguồn khác.
  const sources: string[] = Array.isArray(data.sourceTables) ? data.sourceTables : [];
  if (sources.length !== 1 || sources[0] !== table) {
    throw new Error(`Danh mục ${region} phải đọc từ ${table}, nhưng API trả về: ${sources.join(', ') || 'không rõ'}.`);
  }
  return (Array.isArray(data.products) ? data.products : []).map((row: Record<string, unknown>) => ({
    id: String(row.id ?? ''),
    ma_sp: String(row.ma_sp ?? ''),
    ma_amis: row.ma_amis == null ? null : String(row.ma_amis),
    ten_sp: String(row.ten_sp ?? ''),
    ten_san_xuat: row.ten_san_xuat == null ? null : String(row.ten_san_xuat),
    don_vi: row.don_vi == null ? null : String(row.don_vi),
    nhom_vthh: row.nhom_vthh == null ? null : String(row.nhom_vthh)
  }));
}

/**
 * /kho-hang (tạm thời): chỉ hai tab Miền Bắc / Miền Nam.
 * Danh mục từ san_pham_mb / san_pham_mn; tồn từ phiếu kho, ghép theo định danh ổn định (mienStock.ts).
 */
export function MienKhoHangPanel({
  region: controlledRegion,
  onRegionChange,
  hideRegionTabs = false
}: {
  region?: KhoHangRegion;
  onRegionChange?: (region: KhoHangRegion) => void;
  hideRegionTabs?: boolean;
} = {}) {
  const [internalRegion, setInternalRegion] = useState<KhoHangRegion>('Miền Bắc');
  const region = controlledRegion ?? internalRegion;
  const setRegion = (next: KhoHangRegion) => {
    if (onRegionChange) onRegionChange(next);
    else setInternalRegion(next);
  };
  const [period, setPeriod] = useState(currentStockPeriod);
  const [keyword, setKeyword] = useState('');
  const [onlyActive, setOnlyActive] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [catalogs, setCatalogs] = useState<CatalogState>({ 'Miền Bắc': [], 'Miền Nam': [] });
  const [movements, setMovements] = useState<MienMovement[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [detail, setDetail] = useState<{ row: MienStockRow; type: 'nhap' | 'xuat' } | null>(null);
  const [viewMode, setViewMode] = useState<SlipViewMode>('sp');
  const [transferRoutes, setTransferRoutes] = useState<TransferSlipRecord[] | null>(null);
  const [cutOrderRoutes, setCutOrderRoutes] = useState<CutOrderRouteRecord[] | null>(null);

  const load = useCallback(async () => {
    const nextPeriod = currentStockPeriod();
    setLoading(true);
    setError('');
    try {
      const [north, south, slipResponse] = await Promise.all([
        fetchRegionCatalog('Miền Bắc', 'san_pham_mb'),
        fetchRegionCatalog('Miền Nam', 'san_pham_mn'),
        fetch(`/api/kho-hang/phieu-san-pham?to=${encodeURIComponent(nextPeriod.to)}`)
      ]);
      const slipData = await slipResponse.json().catch(() => ({}));
      if (!slipResponse.ok) throw new Error(slipData.error || 'Không thể tải phiếu kho thành phẩm.');
      setCatalogs({ 'Miền Bắc': north, 'Miền Nam': south });
      setMovements(Array.isArray(slipData.movements) ? slipData.movements : []);
      setPeriod(nextPeriod);
      setLoaded(true);
    } catch (err) {
      setLoaded(false);
      setError(err instanceof Error ? err.message : 'Không thể tải kho hàng theo miền.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => setVisible(PAGE_SIZE), [region, keyword, onlyActive, period.from, period.to]);

  const stock = useMemo(
    () => computeMienStock(catalogs, movements, period),
    [catalogs, movements, period]
  );

  const regionRows = stock.rows[region];
  const detailRows = useMemo(() => {
    if (!detail) return [];
    const index = buildMienCatalogIndex(catalogs);
    return movements.filter(movement => {
      const day = String(movement.ngay_phieu || '').slice(0, 10);
      const type = String(movement.loai_phieu || '').trim().toLowerCase() === 'xuat' ? 'xuat' : 'nhap';
      if (!day || day < period.from || day > period.to || type !== detail.type) return false;
      const match = matchMienMovement(index, movement);
      return match.kind === 'ok' && match.entry.region === detail.row.region && String(match.entry.product.id) === detail.row.id;
    });
  }, [detail, catalogs, movements, period]);

  useEffect(() => {
    if (!detail) return;
    let cancelled = false;
    if (transferRoutes === null) {
      void fetch('/api/chuyen-kho')
        .then(res => (res.ok ? res.json() : { records: [] }))
        .then(data => {
          if (!cancelled) {
            setTransferRoutes(Array.isArray(data?.records) ? (data.records as TransferSlipRecord[]) : []);
          }
        })
        .catch(() => {
          if (!cancelled) setTransferRoutes([]);
        });
    }
    const needsCutOrderLookup = detailRows.some(row => Boolean(extractCutOrderIdFromSlipCode(row.ma_phieu || '')));
    if (needsCutOrderLookup && cutOrderRoutes === null) {
      void fetch('/api/lenh-cat-le')
        .then(res => (res.ok ? res.json() : { records: [] }))
        .then(data => {
          if (!cancelled) {
            setCutOrderRoutes(Array.isArray(data?.records) ? (data.records as CutOrderRouteRecord[]) : []);
          }
        })
        .catch(() => {
          if (!cancelled) setCutOrderRoutes([]);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [detail, detailRows, transferRoutes, cutOrderRoutes]);

  const routeByMaPhieu = useMemo(() => {
    const map = buildCutOrderRouteMap(cutOrderRoutes || []);
    const transferMap = buildTransferRouteMap(transferRoutes || []);
    for (const [key, value] of transferMap) map.set(key, value);
    return map;
  }, [transferRoutes, cutOrderRoutes]);
  const filtered = useMemo(() => {
    const q = keyword.trim().toLocaleLowerCase('vi');
    return regionRows.filter(row => {
      if (onlyActive && !(row.ton_dau.sl || row.nhap.sl || row.xuat.sl || row.ton_cuoi.sl)) return false;
      if (!q) return true;
      return [row.ma_sp, row.ten_sp, row.ten_san_xuat, row.nhom_vthh].some(v => v.toLocaleLowerCase('vi').includes(q));
    });
  }, [keyword, onlyActive, regionRows]);

  const tab = KHO_HANG_MIEN_TABS.find(item => item.region === region)!;
  const shown = filtered.slice(0, visible);
  const num = (value: number) => formatQty(value);

  return (
    <div className="space-y-4">
      {!hideRegionTabs ? (
        <div className="flex flex-wrap items-center gap-2">
          {KHO_HANG_MIEN_TABS.map(item => (
            <button
              key={item.region}
              type="button"
              onClick={() => setRegion(item.region)}
              className={`rounded-lg border px-4 py-2 text-xs font-black uppercase tracking-wide ${
                region === item.region
                  ? 'border-[#ef1b2d] bg-[#ef1b2d] text-white'
                  : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}

      <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <label className="min-w-[200px] flex-1 space-y-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Tìm SP</span>
            <input
              value={keyword}
              onChange={e => setKeyword(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d]"
              placeholder="Mã / tên / tên sản xuất / nhóm"
            />
          </label>
          <label className="flex items-center gap-2 pb-2 text-xs font-bold text-zinc-600">
            <input type="checkbox" checked={onlyActive} onChange={e => setOnlyActive(e.target.checked)} />
            Chỉ SP có số liệu
          </label>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="rounded-lg bg-[#ef1b2d] px-4 py-2 text-xs font-black uppercase tracking-wide text-white hover:bg-[#d41424] disabled:cursor-not-allowed disabled:bg-zinc-300"
          >
            Tải lại
          </button>
        </div>
        <p className="text-xs font-semibold text-zinc-500">
          Nguồn danh mục: <span className="font-mono text-zinc-800">{tab.table}</span> ({regionRows.length} sản phẩm).
          Số liệu tính từ đầu tháng đến ngày tải.
          Tồn đầu / Nhập / Xuất lấy từ phiếu kho thành phẩm, ghép theo <strong>id danh mục</strong> hoặc{' '}
          <strong>mã + tên + tên sản xuất</strong> (không dùng riêng mã SP). Tồn = Tồn đầu + Nhập − Xuất.
        </p>
        {loaded && (stock.unmatched > 0 || stock.ambiguous > 0) ? (
          <p className="mt-2 text-xs font-semibold text-amber-700">
            {stock.unmatched} dòng phiếu không khớp sản phẩm miền nào và {stock.ambiguous} dòng khớp nhiều sản phẩm
            nên không được tính vào tồn.
          </p>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</div>
      ) : null}

      <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <table className="w-full min-w-[1280px] text-left text-[12.5px]">
          <thead>
            <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] uppercase tracking-wider text-zinc-500">
              <th className="px-3 py-2">Mã SP</th>
              <th className="px-3 py-2">Tên sản phẩm</th>
              <th className="px-3 py-2">Tên sản xuất</th>
              <th className="px-3 py-2">Nhóm</th>
              <th className="px-3 py-2">Kho phát sinh</th>
              <th className="px-3 py-2 text-center">Đơn vị</th>
              <th className="px-3 py-2 text-center">Tồn đầu</th>
              <th className="px-3 py-2 text-center">Nhập</th>
              <th className="px-3 py-2 text-center">Xuất</th>
              <th className="px-3 py-2 text-center">Tồn</th>
              <th className="px-3 py-2 text-center">Tồn (kg)</th>
              <th className="px-3 py-2 text-right">Giá trị tồn</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={12} className="px-3 py-8 text-center font-semibold text-zinc-400">Đang tải kho {region}…</td></tr>
            ) : !loaded ? (
              <tr><td colSpan={12} className="px-3 py-8 text-center font-semibold text-zinc-400">Chưa tải được dữ liệu.</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={12} className="px-3 py-8 text-center font-semibold text-zinc-400">Không có sản phẩm phù hợp.</td></tr>
            ) : (
              shown.map(row => (
                <tr key={`${row.region}:${row.id}`} className="border-t border-zinc-100">
                  <td className="px-3 py-2 font-bold text-zinc-900">{row.ma_sp || '—'}</td>
                  <td className="px-3 py-2 font-semibold text-zinc-800">{row.ten_sp || '—'}</td>
                  <td className="px-3 py-2 text-zinc-700">{row.ten_san_xuat || '—'}</td>
                  <td className="px-3 py-2 text-zinc-700">{row.nhom_vthh || '—'}</td>
                  <td className="px-3 py-2 text-zinc-700">{row.kho.join(', ') || '—'}</td>
                  <td className="px-3 py-2 text-center font-bold text-zinc-800">{row.don_vi || '—'}</td>
                  <td className="px-3 py-2 text-center font-mono font-bold tabular-nums">{num(row.ton_dau.sl)}</td>
                  <td className="px-3 py-2 text-center font-mono font-bold tabular-nums text-emerald-700"><button type="button" className="underline hover:text-emerald-900" onClick={() => setDetail({ row, type: 'nhap' })} aria-label={`Xem chi tiết nhập ${row.ma_sp}`}>{num(row.nhap.sl)}</button></td>
                  <td className="px-3 py-2 text-center font-mono font-bold tabular-nums text-rose-700"><button type="button" className="underline hover:text-rose-900" onClick={() => setDetail({ row, type: 'xuat' })} aria-label={`Xem chi tiết xuất ${row.ma_sp}`}>{num(row.xuat.sl)}</button></td>
                  <td className="px-3 py-2 text-center font-mono font-bold tabular-nums text-zinc-950">{num(row.ton_cuoi.sl)}</td>
                  <td className="px-3 py-2 text-center font-mono font-bold tabular-nums text-emerald-800">{num(row.ton_cuoi.kg)}</td>
                  <td className="px-3 py-2 text-right font-mono font-bold tabular-nums text-zinc-950">{formatMoney(row.ton_cuoi.tien, 0)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {loaded && filtered.length > shown.length ? (
          <div className="flex items-center justify-between border-t border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-500">
            <span>Hiển thị {shown.length}/{filtered.length} sản phẩm</span>
            <button
              type="button"
              onClick={() => setVisible(count => count + PAGE_SIZE)}
              className="rounded-lg border border-zinc-200 px-3 py-1.5 font-bold text-zinc-700 hover:bg-zinc-50"
            >
              Xem thêm
            </button>
          </div>
        ) : null}
      </div>
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setDetail(null)}>
          <section role="dialog" aria-modal="true" aria-label="Chi tiết phiếu kho" className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={event => event.stopPropagation()}>
            <header className="flex items-start justify-between gap-4 border-b p-5"><div><h2 className="text-lg font-black">Chi tiết {detail.type === 'nhap' ? 'nhập kho' : 'xuất kho'}</h2><p className="text-sm text-zinc-600">{detail.row.ma_sp} · {detail.row.ten_san_xuat || detail.row.ten_sp} · {period.from.split('-').reverse().join('/')} – {period.to.split('-').reverse().join('/')}</p></div><div className="flex items-center gap-2"><SlipViewModeToggle value={viewMode} onChange={setViewMode} /><button type="button" onClick={() => setDetail(null)} className="rounded-lg border px-3 py-2 font-bold" aria-label="Đóng">Đóng</button></div></header>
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
                  {detailRows.length ? detailRows.map((item, index) => {
                    const route = resolveSlipRoute(item, routeByMaPhieu);
                    return (
                      <SlipDetailRows
                        key={`${item.id || index}-${index}`}
                        maPhieu={item.ma_phieu || ''}
                        productCode={detail.row.ma_sp}
                        columnCount={8}
                        expandable={viewMode === 'phieu'}
                        routeSummary={route.summary}
                      >
                        <td className="px-4 py-3 font-bold whitespace-nowrap">{detail.row.ma_sp || '—'}</td>
                        <td className="px-4 py-3 whitespace-nowrap">{item.ngay_phieu.slice(0, 10).split('-').reverse().join('/')}</td>
                        <td className="px-4 py-3 font-bold whitespace-nowrap">{item.ma_phieu || '—'}</td>
                        <SlipRouteCells route={route} />
                        <td className="px-4 py-3 font-mono font-semibold tabular-nums">{num(Number(item.so_luong) || 0)}</td>
                        <td className="px-4 py-3">{item.don_vi || detail.row.don_vi || '—'}</td>
                        <td className="px-4 py-3 font-mono font-semibold tabular-nums">{formatMoney(Number(item.thanh_tien) || 0, 0)}</td>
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
      )}
    </div>
  );
}

export default MienKhoHangPanel;
