import React, { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { formatMoneyExact, formatQty } from '../../utils';
import { formatTongHopDate } from './model';
import { planReturnLots, type ReturnLot, type ReturnLotPool, type ReturnPlan } from './returnLots';

/** Lựa chọn của người dùng cho một dòng nhập lại; để trống = tự cộng vào lô đã xuất. */
export type ReturnLotPick = { lotId: string; newLot: boolean; price: string };
export type ReturnLotInput = ReturnLotPick & { code: string; productionName: string; warehouse: string; qty: number };
export type ReturnLotState = { pool: ReturnLotPool; plan: ReturnPlan | null } | null;

/** Lô nhận hàng trả của từng dòng. `machineId` trống thì không tải gì. */
export function useReturnLots(machineId: string, inputs: ReturnLotInput[], slipId = '', revision = 0) {
  const [loaded, setLoaded] = useState<{ key: string; pools: ReturnLotPool[] }>({ key: '', pools: [] });
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const wanted = inputs.map(item => (item.code && item.warehouse ? { ma_hang: item.code, ten_nvl_sx: item.productionName, ten_kho: item.warehouse } : null));
  const asked = wanted.filter(Boolean);
  const request = machineId && asked.length ? JSON.stringify({ ma_may: machineId, phieu_id: slipId || undefined, lines: asked }) : '';
  const key = request && `${revision}|${attempt}|${request}`;

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch('/api/xuat-nhap-tong-hop/lo-nhap-lai', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: request, signal: controller.signal
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || !Array.isArray(data?.pools)) throw new Error(data?.error || 'Không tải được lô đã xuất cho máy.');
        setLoaded({ key, pools: data.pools });
        setFailure(null);
      } catch (error) {
        if (!controller.signal.aborted) setFailure({ key, message: (error as Error).message });
      }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [key]);

  const ready = Boolean(key) && loaded.key === key;
  const quantities = JSON.stringify(inputs.map(item => [item.qty, item.lotId, item.newLot]));
  const lines = useMemo<ReturnLotState[]>(() => {
    if (!ready) return inputs.map(() => null);
    let next = 0;
    const pools = wanted.map(item => (item ? loaded.pools[next++] : null));
    const active = inputs.flatMap((item, index) => (pools[index] && item.qty > 0
      ? [{ index, line: { pool: pools[index]!, qty: item.qty, lotId: item.lotId, newLot: item.newLot } }] : []));
    const plans = planReturnLots(active.map(item => item.line));
    return pools.map((pool, index) => {
      const at = active.findIndex(item => item.index === index);
      return pool ? { pool, plan: at >= 0 ? plans[at] : null } : null;
    });
  }, [ready, loaded, quantities]);

  const error = failure && failure.key === key ? failure.message : '';
  return { lines, loading: Boolean(key) && !ready && !error, error, reload: () => setAttempt(value => value + 1) };
}

const lotLabel = (lot: ReturnLot) =>
  [lot.ma_phieu, formatTongHopDate(lot.ngay_phieu), `giá ${formatMoneyExact(lot.don_gia)}`].filter(Boolean).join(' · ');

/** Hiện lô sẽ được cộng trả và cho đổi lô; chưa xác định được thì bắt chọn. */
export function ReturnLotField({ label, state, loading, error, onRetry, pick, onChange, disabled, showPrice }: {
  label: string;
  state: ReturnLotState | undefined;
  loading: boolean;
  error: string;
  onRetry: () => void;
  pick: ReturnLotPick;
  onChange: (pick: ReturnLotPick) => void;
  disabled?: boolean;
  /** Có ô nhập giá riêng khi tạo lô mới (màn hình không có sẵn cột giá). */
  showPrice?: boolean;
}) {
  if (error) {
    return <span role="alert" className="pt-1 text-xs font-bold text-rose-700">{error} <button type="button" onClick={onRetry} className="underline">Tải lại</button></span>;
  }
  if (loading) return <span className="flex items-center gap-1.5 pt-1 text-xs text-zinc-600"><Loader2 className="h-3.5 w-3.5 animate-spin" />Đang tìm lô đã xuất…</span>;
  if (!state) return <span className="pt-1 text-xs text-zinc-600">Chọn NVL và kho nhận để tìm lô.</span>;
  const { pool, plan } = state;
  const noLots = !pool.da_xuat.length && !pool.lo_khac.length;
  const problem = plan?.problem || '';
  const hint = pool.kho_da_xuat.length ? ` Máy này đã nhận NVL từ ${pool.kho_da_xuat.join(', ')}, kiểm tra lại kho nhận.` : '';
  return (
    <div className="min-w-0 space-y-1 text-xs">
      {noLots ? (
        <label className="flex items-start gap-2 text-zinc-800">
          <input type="checkbox" className="mt-0.5" disabled={disabled} checked={pick.newLot} onChange={event => onChange({ ...pick, lotId: '', newLot: event.target.checked })} />
          <span>Kho chưa có lô nào của NVL này.{hint} Tích để tạo lô mới.</span>
        </label>
      ) : (
        <select
          aria-label={`Lô nhận hàng trả ${label}`}
          disabled={disabled}
          value={pick.lotId}
          onChange={event => onChange({ ...pick, lotId: event.target.value, newLot: false })}
          className={`h-8 w-full min-w-[16rem] max-w-md rounded-md border bg-white px-2 text-xs font-semibold text-zinc-900 ${problem ? 'border-rose-500' : 'border-zinc-300'}`}
        >
          <option value="">{pool.da_xuat.length ? 'Tự chọn theo phiếu xuất gần nhất' : 'Chọn lô…'}</option>
          {pick.lotId && problem === 'lo_sai' ? <option value={pick.lotId}>Lô đã chọn không còn phù hợp</option> : null}
          {pool.da_xuat.length ? <optgroup label="Đã xuất cho máy này">
            {pool.da_xuat.map(lot => <option key={lot.id} value={lot.id}>{lotLabel(lot)} · chưa trả {formatQty(lot.chua_tra)}</option>)}
          </optgroup> : null}
          {pool.lo_khac.length ? <optgroup label="Lô khác trong kho">
            {pool.lo_khac.map(lot => <option key={lot.id} value={lot.id}>{lotLabel(lot)}</option>)}
          </optgroup> : null}
        </select>
      )}
      {pick.newLot && noLots && showPrice ? (
        <input inputMode="decimal" aria-label={`Đơn giá lô mới ${label}`} placeholder="Đơn giá lô mới" disabled={disabled} value={pick.price}
          onChange={event => onChange({ ...pick, price: event.target.value })} className="h-8 w-40 rounded-md border border-zinc-300 px-2 text-right font-bold tabular-nums" />
      ) : null}
      {!pick.lotId && plan?.allocs.length ? (
        <ul className="space-y-0.5 text-zinc-700">
          {plan.allocs.map(({ lot, qty }) => <li key={lot.id}><b className="tabular-nums">{formatQty(qty)}</b> vào {lotLabel(lot)} <span className="text-zinc-600">(xuất ở {lot.phieu_xuat})</span></li>)}
        </ul>
      ) : null}
      {problem === 'chon_lo' ? (
        <p className="font-bold text-rose-700">{plan!.known > 0
          ? `Phiếu xuất theo lô chỉ đủ ${formatQty(plan!.known)}. Hãy chọn lô, hoặc tách dòng.`
          : `Không tìm thấy phiếu xuất theo lô từ kho này tới máy. Hãy chọn lô.${hint}`}</p>
      ) : null}
      {problem === 'lo_sai' ? <p className="font-bold text-rose-700">Lô đã chọn không còn phù hợp. Hãy chọn lại.</p> : null}
    </div>
  );
}
