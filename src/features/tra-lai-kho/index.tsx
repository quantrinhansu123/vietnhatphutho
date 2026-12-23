import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Undo2 } from 'lucide-react';
import type { AuthUser } from '../../app/authUser';
import { useTabAccess } from '../../app/useTabAccess';
import { NvlGroupCode } from '../../components/NvlGroupCode';
import { showAppToast } from '../../lib/appToast';
import { filterMachinesByScope, useMyMachineScope } from '../_shared/machineScope';
import { parseSlipNumber } from '../so-tron/parseSlipNumber';
import { callTraKho, formatDateVN, formatKg, RequestCard } from './RequestList';
import { LOAI_NHAP_LAI, type TraKhoRequest, type TraKhoSourceLine } from './logic';

type Source = { so_tron: { id: string; ngay: string; ca: string } | null; lines: TraKhoSourceLine[]; phan_xuong: string };
type Draft = Record<string, { checked: boolean; qty: string; kho: string }>;

const field = 'h-10 w-full rounded-lg border border-zinc-300 bg-white px-2 text-sm font-semibold text-zinc-800';

/** Phía sản xuất: chọn NVL còn tại máy và gửi yêu cầu trả lại kho. */
export function TraLaiKhoPanel({ onBack, currentUser }: { onBack: () => void; currentUser: AuthUser }) {
  const { canEdit } = useTabAccess('tra-lai-kho');
  const { scope } = useMyMachineScope();
  const [machines, setMachines] = useState<Array<{ code: string; name: string }>>([]);
  const [machine, setMachine] = useState('');
  const [source, setSource] = useState<Source | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [loaiNhap, setLoaiNhap] = useState('');
  const [phanXuong, setPhanXuong] = useState('');
  const [note, setNote] = useState('');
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
    setDraft({});
    setHistory([]);
    if (!machine) return;
    let alive = true;
    setLoading(true);
    setError('');
    const query = `ma_may=${encodeURIComponent(machine)}`;
    Promise.all([
      callTraKho<Source>(`/nguon?${query}`),
      callTraKho<{ records: TraKhoRequest[] }>(`?${query}`)
    ]).then(([nextSource, list]) => {
      if (!alive) return;
      setSource(nextSource);
      setPhanXuong(nextSource.phan_xuong);
      setHistory(list.records);
    }).catch(err => { if (alive) setError(err.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [machine, version]);

  const rowOf = (line: TraKhoSourceLine) => draft[line.ma_nvl] || { checked: false, qty: '', kho: line.kho[0]?.kho || '' };
  const setRow = (line: TraKhoSourceLine, patch: Partial<Draft[string]>) =>
    setDraft(current => ({ ...current, [line.ma_nvl]: { ...rowOf(line), ...current[line.ma_nvl], ...patch } }));
  const picked = (source?.lines || []).filter(line => rowOf(line).checked);
  const overLimit = (line: TraKhoSourceLine) => parseSlipNumber(rowOf(line).qty) > line.con_lai + 1e-9;

  async function submit() {
    if (!source?.so_tron || busy) return;
    if (!loaiNhap) return setError('Chọn trả lại giữa đợt hoặc cuối đợt.');
    if (!phanXuong) return setError('Chọn loại sản xuất.');
    const invalid = picked.find(line => parseSlipNumber(rowOf(line).qty) <= 0 || overLimit(line));
    if (invalid) return setError(`${invalid.ten_nvl_sx}: số lượng trả phải lớn hơn 0 và không quá ${formatKg(invalid.con_lai)} ${invalid.don_vi}.`);
    setBusy(true);
    setError('');
    try {
      await callTraKho('', {
        ma_may: machine,
        so_tron_id: source.so_tron.id,
        loai_nhap: loaiNhap,
        phan_xuong: phanXuong,
        ghi_chu: note,
        nguoi_yeu_cau: currentUser.name || currentUser.username,
        lines: picked.map(line => ({ ma_nvl: line.ma_nvl, kho: rowOf(line).kho, so_luong: parseSlipNumber(rowOf(line).qty) }))
      });
      showAppToast('Đã gửi yêu cầu trả lại kho. Tồn máy sẽ trừ khi kho xác nhận.');
      setNote('');
      setVersion(value => value + 1);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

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

      <section className="grid gap-3 rounded-lg border border-zinc-200 bg-white p-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs font-medium text-zinc-700">Máy
          <select className={field} value={machine} onChange={event => setMachine(event.target.value)}>
            <option value="">Chọn máy</option>
            {options.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-xs font-medium text-zinc-700">Thời điểm trả
          <select className={field} value={loaiNhap} onChange={event => setLoaiNhap(event.target.value)}>
            <option value="">Chọn giữa đợt / cuối đợt</option>
            {LOAI_NHAP_LAI.map(value => <option key={value} value={value}>{value.endsWith('giữa đợt') ? 'Giữa đợt' : 'Cuối đợt'}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-xs font-medium text-zinc-700">Loại sản xuất
          <select className={field} value={phanXuong} onChange={event => setPhanXuong(event.target.value)}>
            <option value="">Chọn loại sản xuất</option>
            {['Đặc', 'Sóng', 'Rỗng', 'Nẹp'].map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
      </section>

      {error ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">{error}</p> : null}
      {loading ? <p className="flex items-center gap-2 text-sm text-zinc-600"><Loader2 className="h-4 w-4 animate-spin" />Đang tải tồn tại máy…</p> : null}
      {source && !source.so_tron ? <p className="text-sm text-zinc-600">Máy này chưa có Sổ trộn nên chưa xác định được tồn tại máy.</p> : null}

      {source?.so_tron ? (
        <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
          <p className="border-b border-zinc-200 px-3 py-2 text-xs text-zinc-700">
            Tồn tại máy theo Sổ trộn mới nhất: <b>{formatDateVN(source.so_tron.ngay)} · {source.so_tron.ca}</b>
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead><tr className="bg-zinc-50 text-left text-xs text-zinc-700">
                <th className="w-10 px-3 py-2"><span className="sr-only">Chọn</span></th>
                <th className="px-3 py-2">Mã NVL</th><th className="px-3 py-2">Tên sản xuất</th>
                <th className="px-3 py-2 text-right">Còn tại máy</th><th className="px-3 py-2">Trả về kho</th>
                <th className="px-3 py-2 text-right">Số lượng trả</th><th className="px-3 py-2">ĐVT</th>
              </tr></thead>
              <tbody>
                {source.lines.map(line => {
                  const row = rowOf(line);
                  const blocked = !line.kho.length ? 'Chưa rõ kho đã xuất' : line.con_lai <= 0 ? 'Đã trả hết' : '';
                  const invalid = row.checked && overLimit(line);
                  return (
                    <tr key={line.ma_nvl} className={`border-t border-zinc-100 ${row.checked ? 'bg-red-50/40' : ''}`}>
                      <td className="px-3 py-2"><input type="checkbox" aria-label={`Chọn ${line.ten_nvl_sx}`} className="h-5 w-5 accent-[#ef1b2d]" disabled={Boolean(blocked) || !canEdit} checked={row.checked}
                        onChange={event => setRow(line, { checked: event.target.checked })} /></td>
                      <td className="px-3 py-2 font-mono font-bold"><NvlGroupCode id={line.material_id} code={line.ma_nvl} name={line.ten_nvl_sx} /></td>
                      <td className="px-3 py-2">{line.ten_nvl_sx}</td>
                      <td className="px-3 py-2 text-right font-bold tabular-nums">{formatKg(line.con_lai)}
                        {line.dang_cho > 0 ? <span className="block text-[11px] font-semibold text-amber-700">đang chờ kho {formatKg(line.dang_cho)}</span> : null}</td>
                      <td className="px-3 py-2 font-semibold">{blocked && !line.kho.length ? <span className="text-amber-700">{blocked}</span>
                        : line.kho.length > 1 ? <select aria-label={`Kho nhận ${line.ten_nvl_sx}`} className="h-9 rounded-md border border-zinc-300 bg-white px-2" value={row.kho} onChange={event => setRow(line, { kho: event.target.value })}>
                          {line.kho.map(item => <option key={item.kho}>{item.kho}</option>)}
                        </select> : line.kho[0].kho}</td>
                      <td className="px-3 py-2 text-right">{blocked ? '—' : <input inputMode="decimal" aria-label={`Số lượng trả ${line.ten_nvl_sx}`} aria-invalid={invalid} disabled={!canEdit} value={row.qty}
                        onChange={event => setRow(line, { qty: event.target.value, checked: true })}
                        className={`h-9 w-32 rounded-md border px-2 text-right font-bold tabular-nums ${invalid ? 'border-rose-500 bg-rose-50' : 'border-zinc-300'}`} />}</td>
                      <td className="px-3 py-2">{line.don_vi}</td>
                    </tr>
                  );
                })}
                {!source.lines.length ? <tr><td colSpan={7} className="px-3 py-8 text-center text-zinc-600">Sổ trộn này không còn NVL tồn tại máy.</td></tr> : null}
              </tbody>
            </table>
          </div>
          {canEdit ? <div className="flex flex-wrap items-center gap-2 border-t border-zinc-200 p-3">
            <input value={note} onChange={event => setNote(event.target.value)} placeholder="Ghi chú cho kho" aria-label="Ghi chú cho kho" className={`${field} min-w-0 flex-1 basis-60`} />
            <button type="button" onClick={() => void submit()} disabled={busy || !picked.length} className="flex h-10 items-center gap-2 rounded-lg bg-[#ef1b2d] px-4 text-sm font-extrabold text-white disabled:opacity-50">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Undo2 className="h-4 w-4" />}Yêu cầu trả lại kho{picked.length ? ` (${picked.length})` : ''}
            </button>
          </div> : null}
        </section>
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
