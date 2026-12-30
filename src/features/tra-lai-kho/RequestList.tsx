import React from 'react';
import { NvlGroupCode } from '../../components/NvlGroupCode';
import { formatNvlPriceTyped } from '../xuat-nhap-tong-hop/NvlPriceSelect';
import { parseNvlPrice } from '../xuat-nhap-tong-hop/model';
import type { TraKhoLine, TraKhoRequest, TraKhoStatus } from './logic';

const STATUS: Record<TraKhoStatus, { label: string; tone: string }> = {
  cho_xac_nhan: { label: 'Chờ kho xác nhận', tone: 'bg-amber-50 text-amber-800' },
  da_xac_nhan: { label: 'Đã nhập lại kho', tone: 'bg-emerald-50 text-emerald-800' },
  tu_choi: { label: 'Kho từ chối', tone: 'bg-rose-50 text-rose-800' },
  da_huy: { label: 'Đã rút yêu cầu', tone: 'bg-zinc-100 text-zinc-700' }
};

/** Đủ 3 số lẻ: người dùng phải nhập được đúng số đang hiện. */
export const formatKg = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 3 });

export function formatDateVN(iso: string) {
  const [y, m, d] = String(iso || '').slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : '';
}

function formatTimeVN(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() + 7 * 3600_000).toISOString();
  return `${local.slice(11, 16)} ${formatDateVN(local)}`;
}

export async function callTraKho<T = Record<string, unknown>>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api/yeu-cau-tra-kho${path}`, body === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'Máy chủ không phản hồi đúng. Hãy tải lại trước khi làm lại.');
  return data as T;
}

/** Chênh giữa SL thực tế và SL yêu cầu; rỗng khi khớp hoặc chưa điền. */
function gapText(requested: number, actual: number) {
  const gap = Math.round((actual - requested) * 1000) / 1000;
  return Number.isFinite(gap) && gap !== 0 ? `${gap > 0 ? 'Thừa' : 'Thiếu'} ${formatKg(Math.abs(gap))}` : '';
}

/** Một yêu cầu trả kho: thông tin chung, bảng NVL và phần thao tác của từng bên. */
export function RequestCard({ request, picked, onPick, quantities, onQuantityChange, prices, onPriceChange, children }: {
  key?: React.Key;
  request: TraKhoRequest;
  /** Có `onPick` thì thêm ô tích từng dòng; `index` null là tích / bỏ tích tất cả. */
  picked?: boolean[];
  onPick?: (index: number | null, checked: boolean) => void;
  /** Có `onQuantityChange` thì cột SL thực tế là ô để kho điền (theo thứ tự dòng). */
  quantities?: string[];
  onQuantityChange?: (index: number, value: string) => void;
  /** Có `onPriceChange` thì thêm cột giá để kho gõ (theo thứ tự dòng, không bắt buộc). */
  prices?: string[];
  onPriceChange?: (index: number, value: string) => void;
  children?: React.ReactNode;
}) {
  const status = STATUS[request.trang_thai];
  const showActual = Boolean(onQuantityChange) || request.chi_tiet.some(line => line.so_luong_thuc != null);
  return (
    <article className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-zinc-200 px-3 py-2 text-xs text-zinc-700">
        <span className="text-sm font-black text-zinc-950">{request.ten_may || request.ma_may}</span>
        <span className={`rounded-md px-2 py-0.5 font-bold ${status.tone}`}>{status.label}</span>
        <span>{request.loai_nhap.replace('Nhập lại từ máy ', 'Trả ')}{request.phan_xuong ? ` · ${request.phan_xuong}` : ''}</span>
        <span>Sổ trộn {formatDateVN(request.ngay)} · {request.ca}</span>
        <span>{request.nguoi_yeu_cau} gửi lúc {formatTimeVN(request.created_at)}</span>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-xs">
          <thead><tr className="bg-zinc-50 text-left text-zinc-700">
            {onPick ? <th className="w-10 px-3 py-2"><input
              type="checkbox"
              checked={request.chi_tiet.every((_, index) => picked?.[index])}
              onChange={event => onPick(null, event.target.checked)}
              aria-label="Chọn tất cả NVL"
              className="h-4 w-4 align-middle accent-[#ef1b2d]"
            /></th> : null}
            <th className="px-3 py-2">Mã NVL</th><th className="px-3 py-2">Tên sản xuất</th><th className="px-3 py-2">Trả về kho</th>
            <th className="px-3 py-2 text-right">Số lượng</th>
            {showActual ? <th className="w-40 px-3 py-2 text-right">SL thực tế</th> : null}
            <th className="px-3 py-2">ĐVT</th>
            {onPriceChange ? <th className="w-40 px-3 py-2">Giá</th> : null}
          </tr></thead>
          <tbody>{request.chi_tiet.map((line, index) => {
            const actual = onQuantityChange ? parseNvlPrice(quantities?.[index]) : line.so_luong_thuc ?? NaN;
            const off = Boolean(onPick) && !picked?.[index];
            const refused = !onQuantityChange && actual === 0;
            const gap = off || refused ? '' : gapText(line.so_luong, actual);
            return <tr key={index} className="border-t border-zinc-100">
              {onPick ? <td className="px-3 py-2"><input
                type="checkbox"
                checked={!off}
                onChange={event => onPick(index, event.target.checked)}
                aria-label={`Trả lại kho ${line.ten_nvl_sx}`}
                className="h-4 w-4 align-middle accent-[#ef1b2d]"
              /></td> : null}
              <td className="px-3 py-2 font-mono font-bold"><NvlGroupCode id={line.material_id} code={line.ma_nvl} name={line.ten_nvl_sx} /></td>
              <td className="px-3 py-2">{line.ten_nvl_sx}</td>
              <td className="px-3 py-2 font-semibold">{line.kho}</td>
              <td className="px-3 py-2 text-right font-bold tabular-nums">{formatKg(line.so_luong)}</td>
              {showActual ? <td className="px-3 py-1 text-right font-bold tabular-nums">
                {onQuantityChange ? <input
                  value={off ? '' : quantities?.[index] || ''}
                  disabled={off}
                  onChange={event => onQuantityChange(index, formatNvlPriceTyped(event.target.value))}
                  inputMode="decimal"
                  placeholder={off ? '' : 'Kho điền'}
                  aria-label={`SL thực tế ${line.ten_nvl_sx}`}
                  className="h-9 w-32 rounded-lg border border-zinc-300 px-2 text-right text-sm tabular-nums disabled:bg-zinc-100"
                /> : refused ? <span className="font-semibold text-zinc-600">Không nhận</span> : Number.isFinite(actual) ? formatKg(actual) : ''}
                {gap ? <span className="block text-[11px] font-semibold text-amber-800">{gap}</span> : null}
              </td> : null}
              <td className="px-3 py-2">{line.don_vi}</td>
              {onPriceChange ? <td className="px-3 py-1">
                <input
                  value={prices?.[index] || ''}
                  onChange={event => onPriceChange(index, formatNvlPriceTyped(event.target.value))}
                  inputMode="decimal"
                  placeholder="Không bắt buộc"
                  aria-label={`Giá ${line.ten_nvl_sx}`}
                  className="h-9 w-36 rounded-lg border border-zinc-300 px-2 text-right text-sm tabular-nums"
                />
              </td> : null}
            </tr>;
          })}</tbody>
        </table>
      </div>
      {request.ghi_chu || request.ma_phieu_nhap || request.ly_do_tu_choi || request.nguoi_xu_ly ? (
        <div className="space-y-0.5 border-t border-zinc-100 px-3 py-2 text-xs text-zinc-700">
          {request.ghi_chu ? <p>Ghi chú: {request.ghi_chu}</p> : null}
          {request.ma_phieu_nhap ? <p>Phiếu nhập: <b>{request.ma_phieu_nhap}</b>{request.phieu_da_bo ? <span className="font-bold text-rose-700"> (phiếu này đã bị hủy hoặc xóa, hàng tính lại là còn tại máy)</span> : null}</p> : null}
          {request.ly_do_tu_choi ? <p>Lý do từ chối: {request.ly_do_tu_choi}</p> : null}
          {request.nguoi_xu_ly ? <p>{request.nguoi_xu_ly} xử lý lúc {formatTimeVN(request.xu_ly_luc)}</p> : null}
        </div>
      ) : null}
      {children ? <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-200 px-3 py-2">{children}</footer> : null}
    </article>
  );
}
