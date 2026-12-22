import { NvlGroupCode } from '../../components/NvlGroupCode';
import { useState, type ReactNode } from 'react';
import { formatMoney, formatQty } from '../../utils';
import type { ResolvedSlipRoute } from './slipRoute';

type SlipLine = {
  id?: string;
  ma_sp?: string;
  ma_npl?: string;
  ten_sp?: string;
  ten_npl?: string;
  ten_san_xuat?: string;
  ten_nvl_sx?: string;
  khach_hang?: string;
  so_luong?: number | string;
  don_vi?: string;
  trong_luong_kg?: number | string | null;
  so_m2?: number | string | null;
  so_m_dai?: number | string | null;
  don_gia?: number | string | null;
  thanh_tien?: number | string | null;
};

const num = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const show = (value: unknown) => (num(value) > 0 ? formatQty(num(value)) : '—');

/** Mã dòng trên phiếu có thể kèm QR (`MA-SP|QR`); so khớp theo mã gốc. */
function sameProduct(lineCode: string, rowCode: string) {
  const a = lineCode.trim().toLowerCase();
  const b = rowCode.trim().toLowerCase();
  return Boolean(a && b) && (a === b || a.startsWith(b) || b.startsWith(a));
}

export type SlipViewMode = 'sp' | 'phieu';

/** Chuyển chế độ xem: theo SP (từng dòng kho của SP) / theo phiếu (bấm mở các SP trong phiếu). */
export function SlipViewModeToggle({ value, onChange }: { value: SlipViewMode; onChange: (mode: SlipViewMode) => void }) {
  const options: Array<{ id: SlipViewMode; label: string }> = [
    { id: 'sp', label: 'Xem theo SP' },
    { id: 'phieu', label: 'Xem theo phiếu' }
  ];
  return (
    <div role="group" aria-label="Chế độ xem" className="inline-flex overflow-hidden rounded-lg border border-zinc-300 text-xs font-black">
      {options.map(option => (
        <button
          key={option.id}
          type="button"
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
          className={`px-3 py-1.5 ${value === option.id ? 'bg-red-700 text-white' : 'bg-white text-zinc-700 hover:bg-zinc-100'}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export const SLIP_DETAIL_HEADERS = [
  'Mã SP',
  'Ngày',
  'Mã phiếu',
  'Kho đi',
  'Kho tới / Khách hàng',
  'Số lượng',
  'Đơn vị',
  'Thành tiền'
] as const;

export function SlipRouteCells({ route }: { route: ResolvedSlipRoute }) {
  return (
    <>
      <td className="px-4 py-3 font-semibold text-zinc-800">{route.khoDi}</td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-zinc-900">{route.khoToiHoacKhachHang}</span>
          {route.badge ? (
            <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-zinc-600">
              {route.badge}
            </span>
          ) : null}
        </div>
        {route.khachHangPhu ? (
          <p className="mt-0.5 text-xs font-medium text-zinc-600">KH: {route.khachHangPhu}</p>
        ) : null}
        <p className="mt-0.5 text-[11px] font-medium text-zinc-500">{route.summary}</p>
      </td>
    </>
  );
}

const HEADERS = ['Mã SP', 'Tên sản xuất', 'Khách hàng', 'SL', 'ĐVT', 'Kg', 'm²', 'm dài', 'Giá', 'Thành tiền'];

/**
 * Một dòng phiếu trong bảng "Chi tiết nhập/xuất kho": bấm vào để mở tiếp các sản phẩm bên trong
 * phiếu đó (đọc `GET /api/phieu-xuat-nhap-kho?ma_phieu=`). Dòng của SP đang xem được tô nổi bật.
 */
export function SlipDetailRows({
  maPhieu,
  productCode,
  columnCount,
  expandable = true,
  productionNameOnly = false,
  routeSummary,
  children
}: {
  maPhieu: string;
  /** Mã SP của dòng kho đang xem — dùng tô nổi bật dòng tương ứng trong phiếu. */
  productCode: string;
  /** Số cột của bảng (không tính cột mũi tên). */
  columnCount: number;
  /** false = chế độ "Xem theo SP": dòng thường, không mở chi tiết phiếu. */
  expandable?: boolean;
  productionNameOnly?: boolean;
  /** Tóm tắt tuyến Kho đi → Kho tới / Khách hàng hiển thị ở header chi tiết phiếu. */
  routeSummary?: string;
  /** Các ô `<td>` của dòng phiếu. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<SlipLine[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const canOpen = expandable && Boolean(maPhieu.trim());

  async function toggle() {
    if (!canOpen) return;
    const next = !open;
    setOpen(next);
    if (!next || lines || loading) return;
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`/api/phieu-xuat-nhap-kho?ma_phieu=${encodeURIComponent(maPhieu.trim())}`);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Không tải được chi tiết phiếu.');
      setLines(Array.isArray(data.movements) ? (data.movements as SlipLine[]) : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được chi tiết phiếu.');
    } finally {
      setLoading(false);
    }
  }

  const total = (lines || []).reduce((sum, line) => sum + num(line.thanh_tien), 0);

  return (
    <>
      <tr
        className={`border-t ${canOpen ? 'cursor-pointer hover:bg-red-50/50' : ''} ${open ? 'bg-red-50/40' : ''}`}
        onClick={() => void toggle()}
        aria-expanded={canOpen ? open : undefined}
        title={canOpen ? 'Bấm để xem các sản phẩm trong phiếu' : undefined}
      >
        {expandable ? (
          <td className="w-8 pl-3 text-xs font-black text-zinc-500">{canOpen ? (open ? '▾' : '▸') : ''}</td>
        ) : null}
        {children}
      </tr>
      {open && canOpen ? (
        <tr className="border-t-2 border-sky-300 bg-sky-100/80">
          <td className="bg-sky-50" />
          <td colSpan={columnCount} className="bg-sky-50 px-4 py-3">
            <div className="rounded-xl border-2 border-sky-300 bg-sky-50 p-3 shadow-inner">
            {loading ? (
              <p className="text-sm font-semibold text-zinc-500">Đang tải chi tiết phiếu…</p>
            ) : error ? (
              <p role="alert" className="text-sm font-bold text-rose-700">{error}</p>
            ) : !lines || lines.length === 0 ? (
              <p className="text-sm font-semibold text-zinc-500">Phiếu chưa có dòng sản phẩm.</p>
            ) : (
              <div className="overflow-x-auto">
                <p className="mb-2 rounded-lg bg-sky-100 px-3 py-2 text-xs font-black uppercase tracking-wide text-sky-900">
                  Phiếu {maPhieu} · {lines.length} dòng{routeSummary ? ` · ${routeSummary}` : ''}
                </p>
                <table className="w-full min-w-[820px] overflow-hidden rounded-lg bg-white text-xs">
                  <thead className="bg-sky-100 text-left text-[10px] uppercase tracking-wide text-sky-900">
                    <tr>
                      {HEADERS.map((label, index) => (
                        <th key={label} className={`px-3 py-2 font-black ${index >= 3 && index !== 4 ? 'text-right' : ''}`}>{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((line, index) => {
                      const code = String(line.ma_sp || line.ma_npl || '').trim();
                      const mine = sameProduct(code, productCode);
                      const productionName = line.ten_san_xuat?.trim() || line.ten_nvl_sx?.trim();
                      return (
                        <tr key={`${line.id || index}-${index}`} className={`border-t ${mine ? 'bg-yellow-50 font-bold' : 'bg-white'}`}>
                          <td className="px-3 py-2 font-bold text-zinc-900">{line.ma_sp ? code : <NvlGroupCode code={line.ma_npl} name={productionName} />}</td>
                          <td className="px-3 py-2">{productionName || (productionNameOnly ? '—' : line.ten_sp || line.ten_npl || '—')}</td>
                          <td className="px-3 py-2">{line.khach_hang || '—'}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{formatQty(num(line.so_luong))}</td>
                          <td className="px-3 py-2">{line.don_vi || '—'}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{show(line.trong_luong_kg)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{show(line.so_m2)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{show(line.so_m_dai)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{num(line.don_gia) > 0 ? formatMoney(num(line.don_gia), 0) : '—'}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{formatMoney(num(line.thanh_tien), 0)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t bg-white font-black">
                      <td colSpan={9} className="px-3 py-2 text-right">Tổng tiền phiếu</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatMoney(total, 0)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}
