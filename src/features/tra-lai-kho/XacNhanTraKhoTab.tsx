import React, { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { showAppToast } from '../../lib/appToast';
import { callTraKho, RequestCard } from './RequestList';
import { defaultReturnReason, type TraKhoRequest } from './logic';
import { parseNvlPrice, slipHasPrice } from '../xuat-nhap-tong-hop/model';

/** Phía kho: xác nhận yêu cầu trả NVL (sinh phiếu nhập lại đúng kho đã xuất) hoặc từ chối. */
export function XacNhanTraKhoTab({ requests, loading, error, canEdit, userName, onReload, onConfirmed }: {
  requests: TraKhoRequest[];
  loading: boolean;
  error: string;
  canEdit: boolean;
  userName: string;
  onReload: () => Promise<void>;
  onConfirmed: () => void;
}) {
  const [busyId, setBusyId] = useState('');
  const [rejecting, setRejecting] = useState<{ id: string; reason: string } | null>(null);
  const [failure, setFailure] = useState<{ id: string; message: string } | null>(null);
  const [picked, setPicked] = useState<Record<string, boolean[]>>({});
  const [quantities, setQuantities] = useState<Record<string, string[]>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [prices, setPrices] = useState<Record<string, string[]>>({});
  const pending = requests.filter(item => item.trang_thai === 'cho_xac_nhan');
  const reasonOf = (request: TraKhoRequest) => reasons[request.id] ?? defaultReturnReason(request);
  const isPicked = (request: TraKhoRequest, index: number) => Boolean(picked[request.id]?.[index]);
  const pickedCount = (request: TraKhoRequest) => request.chi_tiet.filter((_, index) => isPicked(request, index)).length;
  /** Lý do chưa bấm xác nhận được; rỗng là đủ điều kiện. */
  const missing = (request: TraKhoRequest) => !pickedCount(request) ? 'Tích NVL cần nhập lại kho'
    : request.chi_tiet.some((_, index) => isPicked(request, index) && !(parseNvlPrice(quantities[request.id]?.[index]) > 0))
      ? 'Điền SL thực tế lớn hơn 0 cho các NVL đã tích' : '';
  const done = requests.filter(item => item.trang_thai !== 'cho_xac_nhan');

  async function run(request: TraKhoRequest, action: () => Promise<void>) {
    if (busyId) return;
    setBusyId(request.id);
    setFailure(null);
    try {
      await action();
    } catch (err) {
      setFailure({ id: request.id, message: (err as Error).message });
    } finally {
      await onReload();
      setBusyId('');
    }
  }

  const confirm = (request: TraKhoRequest) => run(request, async () => {
    const data = await callTraKho<{ record: { ma_phieu_chung?: string } | null }>(`/${request.id}/xac-nhan`, {
      nguoi: userName,
      ly_do: reasonOf(request).trim(),
      // Dòng không tích gửi 0: không vào phiếu nhập, hàng vẫn tính còn tại máy.
      so_luong_thuc: request.chi_tiet.map((_, index) => isPicked(request, index) ? quantities[request.id]?.[index] || '' : '0'),
      don_gia: request.chi_tiet.map((_, index) => isPicked(request, index) ? prices[request.id]?.[index] || '' : '')
    });
    showAppToast(`Đã tạo phiếu nhập lại kho ${data.record?.ma_phieu_chung || ''}.`);
    onConfirmed();
  });

  const reject = (request: TraKhoRequest) => run(request, async () => {
    await callTraKho(`/${request.id}/tu-choi`, { nguoi: userName, ly_do: rejecting?.reason || '' });
    setRejecting(null);
  });

  return (
    <div className="space-y-4">
      {error ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">{error}</p> : null}
      {loading && !requests.length ? <p className="flex items-center gap-2 text-sm text-zinc-600"><Loader2 className="h-4 w-4 animate-spin" />Đang tải yêu cầu…</p> : null}
      {!loading && !error && !pending.length ? <p className="rounded-lg border border-dashed border-zinc-300 bg-white px-4 py-8 text-center text-sm text-zinc-600">Không có yêu cầu trả kho nào đang chờ.</p> : null}

      {pending.map(request => (
        <RequestCard
          key={request.id}
          request={request}
          picked={picked[request.id]}
          onPick={canEdit ? (index, checked) => setPicked(current => ({
            ...current,
            [request.id]: request.chi_tiet.map((_, i) => index === null || i === index ? checked : Boolean(current[request.id]?.[i]))
          })) : undefined}
          quantities={quantities[request.id]}
          onQuantityChange={canEdit ? (index, value) => setQuantities(current => {
            const next = request.chi_tiet.map((_, i) => current[request.id]?.[i] || '');
            next[index] = value;
            return { ...current, [request.id]: next };
          }) : undefined}
          prices={prices[request.id]}
          onPriceChange={canEdit && slipHasPrice('nhap', request.loai_nhap, 'may') ? (index, value) => setPrices(current => {
            const next = request.chi_tiet.map((_, i) => current[request.id]?.[i] || '');
            next[index] = value;
            return { ...current, [request.id]: next };
          }) : undefined}
        >
          {failure?.id === request.id ? <p role="alert" className="mr-auto text-xs font-bold text-rose-700">{failure.message}</p> : null}
          {!canEdit ? null : rejecting?.id === request.id ? <>
            <input autoFocus value={rejecting.reason} onChange={event => setRejecting({ id: request.id, reason: event.target.value })} placeholder="Lý do từ chối" aria-label="Lý do từ chối" className="h-9 min-w-0 flex-1 basis-52 rounded-lg border border-zinc-300 px-2 text-sm" />
            <button type="button" disabled={Boolean(busyId)} onClick={() => setRejecting(null)} className="h-9 rounded-lg border border-zinc-300 px-3 text-xs font-bold text-zinc-700">Quay lại</button>
            <button type="button" disabled={Boolean(busyId) || !rejecting.reason.trim()} onClick={() => void reject(request)} className="h-9 rounded-lg bg-zinc-900 px-3 text-xs font-bold text-white disabled:opacity-50">Gửi từ chối</button>
          </> : <>
            {pickedCount(request) && pickedCount(request) < request.chi_tiet.length ? <p className="basis-full text-xs font-semibold text-amber-800">
              {request.chi_tiet.length - pickedCount(request)} NVL không tích sẽ không nhập kho và vẫn tính là còn tại máy. Muốn trả sau thì sản xuất gửi yêu cầu mới.
            </p> : null}
            <label className="flex min-w-0 flex-1 basis-72 items-center gap-2 text-xs font-bold text-zinc-700">
              <span className="shrink-0">Lý do</span>
              <input value={reasonOf(request)} maxLength={500} onChange={event => setReasons(current => ({ ...current, [request.id]: event.target.value }))} className="h-9 min-w-0 flex-1 rounded-lg border border-zinc-300 px-2 text-sm font-normal text-zinc-900" />
            </label>
            <button type="button" disabled={Boolean(busyId)} onClick={() => setRejecting({ id: request.id, reason: '' })} className="h-9 rounded-lg border border-zinc-300 px-3 text-xs font-bold text-zinc-700 hover:bg-zinc-50">Từ chối</button>
            <button type="button" disabled={Boolean(busyId) || Boolean(missing(request))} title={missing(request) || undefined} onClick={() => void confirm(request)} className="flex h-9 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-3 text-xs font-extrabold text-white disabled:opacity-50">
              {busyId === request.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}Xác nhận nhập kho{pickedCount(request) ? ` (${pickedCount(request)}/${request.chi_tiet.length})` : ''}
            </button>
          </>}
        </RequestCard>
      ))}

      {done.length ? <section className="space-y-3">
        <h3 className="text-base font-black text-zinc-950">Đã xử lý</h3>
        {done.map(request => <RequestCard key={request.id} request={request} />)}
      </section> : null}
    </div>
  );
}
