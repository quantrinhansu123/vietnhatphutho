import React, { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { showAppToast } from '../../lib/appToast';
import { parseNvlPrice } from '../xuat-nhap-tong-hop/model';
import { ReturnLotField, useReturnLots, type ReturnLotPick } from '../xuat-nhap-tong-hop/ReturnLotField';
import { callTraKho, RequestCard } from './RequestList';
import type { TraKhoRequest } from './logic';

const emptyPick: ReturnLotPick = { lotId: '', newLot: false, price: '' };

/** Yêu cầu đang chờ kèm lô nhận hàng trả của từng dòng; mặc định là lô đã xuất cho máy. */
function PendingCard({ request, canEdit, children }: {
  key?: React.Key;
  request: TraKhoRequest;
  canEdit: boolean;
  children: (picks: ReturnLotPick[]) => React.ReactNode;
}) {
  const [edited, setEdited] = useState<Record<number, ReturnLotPick>>({});
  const picks = request.chi_tiet.map((_line, index) => edited[index] || emptyPick);
  const lots = useReturnLots(request.ma_may, request.chi_tiet.map((line, index) => ({
    code: line.ma_nvl, productionName: line.ten_nvl_sx, warehouse: line.kho, qty: line.so_luong, ...picks[index]
  })));
  return (
    <RequestCard
      request={request}
      lotCell={(line, index) => <ReturnLotField
        label={line.ten_nvl_sx} state={lots.lines[index]} loading={lots.loading} error={lots.error} onRetry={lots.reload}
        pick={picks[index]} disabled={!canEdit} showPrice
        onChange={pick => setEdited(current => ({ ...current, [index]: pick }))}
      />}
    >{children(picks)}</RequestCard>
  );
}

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
  const pending = requests.filter(item => item.trang_thai === 'cho_xac_nhan');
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

  const confirm = (request: TraKhoRequest, picks: ReturnLotPick[]) => run(request, async () => {
    const lo = picks.map(pick => ({ id: pick.lotId, lo_moi: pick.newLot, ...(pick.newLot ? { don_gia: parseNvlPrice(pick.price) } : {}) }));
    const missing = lo.findIndex(item => item.lo_moi && (!Number.isFinite(item.don_gia) || item.don_gia! < 0));
    if (missing >= 0) throw new Error(`${request.chi_tiet[missing].ten_nvl_sx}: nhập đơn giá cho lô mới trước khi xác nhận.`);
    const data = await callTraKho<{ record: { ma_phieu_chung?: string } | null }>(`/${request.id}/xac-nhan`, { nguoi: userName, lo });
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
        <PendingCard key={request.id} request={request} canEdit={canEdit}>{picks => <>
          {failure?.id === request.id ? <p role="alert" className="mr-auto text-xs font-bold text-rose-700">{failure.message}</p> : null}
          {!canEdit ? null : rejecting?.id === request.id ? <>
            <input autoFocus value={rejecting.reason} onChange={event => setRejecting({ id: request.id, reason: event.target.value })} placeholder="Lý do từ chối" aria-label="Lý do từ chối" className="h-9 min-w-0 flex-1 basis-52 rounded-lg border border-zinc-300 px-2 text-sm" />
            <button type="button" disabled={Boolean(busyId)} onClick={() => setRejecting(null)} className="h-9 rounded-lg border border-zinc-300 px-3 text-xs font-bold text-zinc-700">Quay lại</button>
            <button type="button" disabled={Boolean(busyId) || !rejecting.reason.trim()} onClick={() => void reject(request)} className="h-9 rounded-lg bg-zinc-900 px-3 text-xs font-bold text-white disabled:opacity-50">Gửi từ chối</button>
          </> : <>
            <button type="button" disabled={Boolean(busyId)} onClick={() => setRejecting({ id: request.id, reason: '' })} className="h-9 rounded-lg border border-zinc-300 px-3 text-xs font-bold text-zinc-700 hover:bg-zinc-50">Từ chối</button>
            <button type="button" disabled={Boolean(busyId)} onClick={() => void confirm(request, picks)} className="flex h-9 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-3 text-xs font-extrabold text-white disabled:opacity-50">
              {busyId === request.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}Xác nhận nhập kho
            </button>
          </>}
        </>}</PendingCard>
      ))}

      {done.length ? <section className="space-y-3">
        <h3 className="text-base font-black text-zinc-950">Đã xử lý</h3>
        {done.map(request => <RequestCard key={request.id} request={request} />)}
      </section> : null}
    </div>
  );
}
