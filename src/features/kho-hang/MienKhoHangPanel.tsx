import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatMoney, formatQty } from '../../utils';
import {
  KHO_HANG_MIEN_TABS,
  computeMienStock,
  type KhoHangRegion,
  type MienCatalogProduct,
  type MienMovement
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
                  <td className="px-3 py-2 text-center font-mono font-bold tabular-nums text-emerald-700">{num(row.nhap.sl)}</td>
                  <td className="px-3 py-2 text-center font-mono font-bold tabular-nums text-rose-700">{num(row.xuat.sl)}</td>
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
    </div>
  );
}

export default MienKhoHangPanel;
