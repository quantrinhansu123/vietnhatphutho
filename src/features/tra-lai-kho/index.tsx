import React, { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { AuthUser } from '../../app/authUser';
import { useTabAccess } from '../../app/useTabAccess';
import { filterMachinesByScope, useMyMachineScope } from '../_shared/machineScope';
import { callTraKho, RequestCard } from './RequestList';
import { field, TraKhoForm, type TraKhoSource } from './TraKhoForm';
import type { TraKhoRequest } from './logic';

/** Phía sản xuất: chọn NVL còn tại máy và gửi yêu cầu trả lại kho. */
export function TraLaiKhoPanel({ onBack, currentUser }: { onBack: () => void; currentUser: AuthUser }) {
  const { canEdit } = useTabAccess('tra-lai-kho');
  const { scope } = useMyMachineScope();
  const [machines, setMachines] = useState<Array<{ code: string; name: string }>>([]);
  const [machine, setMachine] = useState('');
  const [source, setSource] = useState<TraKhoSource | null>(null);
  const [history, setHistory] = useState<TraKhoRequest[]>([]);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/danh-sach-may').then(async response => {
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.machines)) throw new Error();
      setMachines(data.machines.map((row: Record<string, unknown>) => ({ code: String(row.ma_may || ''), name: String(row.ten_may || row.ma_may || '') }))
        .filter((row: { code: string }) => row.code));
    }).catch(() => setError('Không tải được danh sách máy. Hãy tải lại trang.'));
  }, []);

  const options = useMemo(() => filterMachinesByScope(machines, scope), [machines, scope]);
  useEffect(() => {
    if (options.length === 1) setMachine(options[0].code);
    else if (machine && !options.some(item => item.code === machine)) setMachine('');
  }, [options, machine]);

  useEffect(() => {
    setSource(null);
    setHistory([]);
    if (!machine) return;
    let alive = true;
    setLoading(true);
    setError('');
    const query = `ma_may=${encodeURIComponent(machine)}`;
    Promise.all([
      callTraKho<TraKhoSource>(`/nguon?${query}`),
      callTraKho<{ records: TraKhoRequest[] }>(`?${query}`)
    ]).then(([nextSource, list]) => {
      if (!alive) return;
      setSource(nextSource);
      setHistory(list.records);
    }).catch(err => { if (alive) setError(err.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [machine, version]);

  async function withdraw(request: TraKhoRequest) {
    if (busy || !window.confirm('Rút lại yêu cầu trả kho này?')) return;
    setBusy(true);
    try {
      await callTraKho(`/${request.id}/huy`, { nguoi: currentUser.name || currentUser.username });
      setVersion(value => value + 1);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 pb-8">
      <div>
        <button type="button" onClick={onBack} className="text-xs font-bold text-[#ef1b2d] hover:underline">← Sản xuất</button>
        <h2 className="mt-2 text-xl font-black tracking-tight text-zinc-950 sm:text-2xl">Trả lại kho</h2>
      </div>

      <section className="grid gap-3 rounded-lg border border-zinc-200 bg-white p-3">
        <label className="space-y-1 text-xs font-medium text-zinc-700">Máy
          <select className={field} value={machine} onChange={event => setMachine(event.target.value)}>
            <option value="">Chọn máy</option>
            {options.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
          </select>
        </label>
      </section>

      {error ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">{error}</p> : null}
      {loading ? <p className="flex items-center gap-2 text-sm text-zinc-600"><Loader2 className="h-4 w-4 animate-spin" />Đang tải tồn tại máy…</p> : null}
      {source && !source.so_tron ? <p className="text-sm text-zinc-600">Máy này chưa có Sổ trộn nên chưa xác định được tồn tại máy.</p> : null}

      {source?.so_tron ? (
        <TraKhoForm key={`${source.so_tron.id}|${version}`} machine={machine} source={source} userName={currentUser.name || currentUser.username}
          canEdit={canEdit} onSent={() => setVersion(value => value + 1)} />
      ) : null}

      {history.length ? <section className="space-y-3">
        <h3 className="text-base font-black text-zinc-950">Yêu cầu đã gửi</h3>
        {history.map(request => <RequestCard key={request.id} request={request}>
          {canEdit && request.trang_thai === 'cho_xac_nhan'
            ? <button type="button" disabled={busy} onClick={() => void withdraw(request)} className="h-9 rounded-lg border border-zinc-300 px-3 text-xs font-bold text-zinc-700 hover:bg-zinc-50">Rút yêu cầu</button> : null}
        </RequestCard>)}
      </section> : null}
    </div>
  );
}
