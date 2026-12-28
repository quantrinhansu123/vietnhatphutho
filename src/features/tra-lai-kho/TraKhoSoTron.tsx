/** Trả lại kho ngay trong form Sổ trộn: ô tích từng NVL và nút dưới bảng Nhựa bàn giao ca sau. */
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Save, Undo2, X } from 'lucide-react';
import { callTraKho, formatDateVN, RequestCard } from './RequestList';
import { TraKhoForm, type TraKhoSource } from './TraKhoForm';
import type { TraKhoRequest } from './logic';

type SetChon = React.Dispatch<React.SetStateAction<string[]>>;

export function OTichTraKho({ ma, ten, chon, setChon }: { ma: string; ten: string; chon: string[]; setChon: SetChon }) {
  const code = ma.trim();
  return (
    <input
      type="checkbox"
      aria-label={`Chọn trả kho ${ten}`}
      title="Tích để trả NVL này lại kho"
      className="h-5 w-5 shrink-0 accent-[#ef1b2d]"
      checked={chon.includes(code)}
      disabled={!code}
      onChange={event => {
        const checked = event.target.checked;
        setChon(list => (checked ? [...list.filter(item => item !== code), code] : list.filter(item => item !== code)));
      }}
    />
  );
}

export function TraKhoSoTron({ soTronId, maMay, chon, setChon, tonCuoi, userName, canEdit, onSave, saveError, onRequests, traKho }: {
  soTronId: string;
  maMay: string;
  chon: string[];
  setChon: SetChon;
  /** Tồn cuối trên form theo mã NVL, chưa trừ phần đã trả kho (cùng nghĩa với số lưu trong sổ). */
  tonCuoi: Record<string, number>;
  userName: string;
  canEdit: boolean;
  onSave: () => Promise<void>;
  saveError: string;
  /** Báo danh sách yêu cầu của phiếu này để bảng bàn giao ghi chú số đang chờ. */
  onRequests: (requests: TraKhoRequest[]) => void;
  /** Số đã trả của phiếu; tải lại sau mỗi lần lưu thì danh sách yêu cầu cũng tải lại theo. */
  traKho: Record<string, number>;
}) {
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState<TraKhoSource | null>(null);
  const [requests, setRequests] = useState<TraKhoRequest[]>([]);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const picked = chon.filter(code => code in tonCuoi);

  // Mở phiếu khác thì bỏ các ô đã tích; phiếu mới vừa được lưu (từ chưa có id) thì giữ lại.
  const [lastId, setLastId] = useState(soTronId);
  useEffect(() => {
    if (soTronId === lastId) return;
    if (lastId) { setChon([]); setOpen(false); }
    setLastId(soTronId);
  }, [soTronId, lastId, setChon]);

  useEffect(() => {
    setRequests([]);
    if (!soTronId || !maMay) return;
    let alive = true;
    callTraKho<{ records: TraKhoRequest[] }>(`?ma_may=${encodeURIComponent(maMay)}`)
      .then(data => { if (alive) setRequests(data.records.filter(item => item.so_tron_id === soTronId)); })
      .catch(err => console.error('Không tải được yêu cầu trả kho:', err));
    return () => { alive = false; };
  }, [soTronId, maMay, version, traKho]);

  useEffect(() => { onRequests(requests); }, [requests, onRequests]);

  useEffect(() => {
    if (!open) return;
    setSource(null);
    setError('');
    if (!soTronId || !maMay) return;
    let alive = true;
    callTraKho<TraKhoSource>(`/nguon?ma_may=${encodeURIComponent(maMay)}`)
      .then(data => { if (alive) setSource(data); })
      .catch(err => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, [open, soTronId, maMay, version]);

  const newer = source?.so_tron && source.so_tron.id !== soTronId ? source.so_tron : null;
  const saved = (code: string) => source?.lines.find(line => line.ma_nvl === code)?.ton_so_tron || 0;
  // Máy chủ tính theo số đã lưu, nên số trên form phải được lưu trước.
  const unsaved = !soTronId || Boolean(source && !newer && picked.some(code => Math.abs(Math.max(0, tonCuoi[code]) - saved(code)) > 1e-6));
  const empty = picked.every(code => tonCuoi[code] <= 0);

  async function save() {
    setSaving(true);
    try {
      await onSave();
    } finally {
      setSaving(false);
      setVersion(value => value + 1);
    }
  }

  async function withdraw(request: TraKhoRequest) {
    if (!window.confirm('Rút lại yêu cầu trả kho này?')) return;
    try {
      await callTraKho(`/${request.id}/huy`, { nguoi: userName });
    } catch (err) {
      window.alert((err as Error).message);
    }
    setVersion(value => value + 1);
  }

  return (
    <>
      {canEdit ? (
        <div className="flex justify-end border-t border-slate-300 px-2 py-2">
          <button
            type="button"
            disabled={!picked.length}
            onClick={() => setOpen(true)}
            title={picked.length ? undefined : 'Tích NVL cần trả ở đầu dòng'}
            className="flex h-10 items-center gap-2 rounded-lg bg-[#ef1b2d] px-4 text-sm font-extrabold text-white disabled:opacity-50"
          >
            <Undo2 className="h-4 w-4" /> Trả lại kho{picked.length ? ` (${picked.length})` : ''}
          </button>
        </div>
      ) : null}
      {requests.length ? (
        <div className="space-y-2 border-t border-slate-300 p-2 text-left">
          <p className="text-sm font-bold text-slate-900">Yêu cầu trả kho của phiếu này</p>
          {requests.map(request => (
            <RequestCard key={request.id} request={request}>
              {canEdit && request.trang_thai === 'cho_xac_nhan' ? (
                <button type="button" onClick={() => void withdraw(request)} className="h-9 rounded-lg border border-zinc-300 px-3 text-xs font-bold text-zinc-700 hover:bg-zinc-50">Rút yêu cầu</button>
              ) : null}
            </RequestCard>
          ))}
        </div>
      ) : null}
      {open ? createPortal(
        <div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/50 p-3 sm:p-8">
          <div role="dialog" aria-modal="true" aria-label="Trả lại kho" className="w-full max-w-5xl space-y-3 rounded-xl bg-zinc-50 p-4"
            onKeyDown={event => { if (event.key === 'Escape' && !saving) setOpen(false); }}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-zinc-950">Trả lại kho</h2>
              <button type="button" autoFocus aria-label="Đóng" disabled={saving} onClick={() => setOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-200"><X className="h-5 w-5" /></button>
            </div>
            {error ? <p role="alert" className="text-sm font-bold text-rose-700">{error}</p>
              : empty ? <p className="text-sm text-zinc-700">Các NVL đã tích không còn tồn cuối để trả.</p>
              : newer ? <p className="text-sm text-zinc-700">Máy này đã có Sổ trộn mới hơn ({formatDateVN(newer.ngay)} · {newer.ca}). Hãy mở phiếu đó để trả kho, vì tồn tại máy nằm ở phiếu mới nhất.</p>
              : unsaved ? (
                <div className="space-y-3">
                  <p className="text-sm text-zinc-700">Số trên phiếu chưa được lưu. Lưu sổ trộn trước để kho nhận đúng tồn cuối.</p>
                  {saveError && !saving ? <p role="alert" className="text-sm font-bold text-rose-700">{saveError}</p> : null}
                  <button type="button" disabled={saving} onClick={() => void save()} className="flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-50">
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Lưu sổ trộn và tiếp tục
                  </button>
                </div>
              ) : !source ? <p className="flex items-center gap-2 text-sm text-zinc-600"><Loader2 className="h-4 w-4 animate-spin" />Đang tải tồn tại máy…</p>
              : <TraKhoForm key={version} machine={maMay} source={source} userName={userName} canEdit={canEdit} chiMa={picked}
                  onSent={() => { setOpen(false); setChon([]); setVersion(value => value + 1); }} />}
          </div>
        </div>, document.body) : null}
    </>
  );
}
