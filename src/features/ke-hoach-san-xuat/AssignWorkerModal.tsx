import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export type WorkerAssignment = {
  workerRef: string;
  /** Tên / mã khác của cùng người (để gỡ đúng khi điều chuyển). */
  aliases?: string[];
  shift: string;
  /** Có khi là điều chuyển: gỡ công nhân khỏi việc này rồi giao sang target. */
  from?: { lineId: string; taskId?: string };
  target: { kind: 'existing'; lineId: string; taskId?: string };
  startTime?: string;
  endTime?: string;
  sourceStartTime?: string;
  sourceEndTime?: string;
};

export type AssignTargetOption = {
  value: string;
  lineId: string;
  taskId?: string;
  label: string;
  /** Người đang phụ trách (hiển thị để dễ phân biệt). */
  owner: string;
  /** Công nhân đã nằm trong việc này. */
  hasWorker: boolean;
};

type Props = {
  worker: { id: string; name: string };
  shift: string;
  options: AssignTargetOption[];
  /** true = điều chuyển từ việc hiện tại sang việc khác. */
  transfer?: boolean;
  initialStartTime?: string;
  initialEndTime?: string;
  initialSourceStartTime?: string;
  initialSourceEndTime?: string;
  onClose: () => void;
  onSubmit: (assignment: WorkerAssignment) => void | Promise<void>;
};

const input = 'h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/10';

export function AssignWorkerModal({ worker, shift, options, transfer = false, initialStartTime = '', initialEndTime = '', initialSourceStartTime = '', initialSourceEndTime = '', onClose, onSubmit }: Props) {
  const sources = transfer ? options.filter(option => option.hasWorker) : [];
  const targets = transfer ? options.filter(option => !option.hasWorker) : options;
  const firstFree = targets.find(option => !option.owner && !option.hasWorker);
  const [source, setSource] = useState(sources[0]?.value || '');
  const [keepOld, setKeepOld] = useState(false);
  const [target, setTarget] = useState(firstFree?.value || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [startTime, setStartTime] = useState(initialStartTime);
  const [endTime, setEndTime] = useState(initialEndTime);
  const [sourceStartTime, setSourceStartTime] = useState(initialSourceStartTime);
  const [sourceEndTime, setSourceEndTime] = useState(initialSourceEndTime);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = async () => {
    const sourceOption = transfer ? sources.find(item => item.value === source) : undefined;
    if (transfer && !sourceOption) {
      setError('Chọn việc cần điều chuyển đi.');
      return;
    }
    const from = sourceOption && !keepOld ? { lineId: sourceOption.lineId, taskId: sourceOption.taskId } : undefined;
    const aliases = [worker.id, worker.name];
    const option = targets.find(item => item.value === target);
    if (!option) {
      setError('Chưa có công việc hoặc lệnh sản xuất để phân công.');
      return;
    }
    if (option.hasWorker) {
      setError('Công nhân này đã được phân công vào việc đó.');
      return;
    }
    const assignment: WorkerAssignment = { workerRef: worker.id, aliases, from, shift, startTime, endTime, sourceStartTime, sourceEndTime, target: { kind: 'existing', lineId: option.lineId, taskId: option.taskId } };
    setSaving(true);
    setError('');
    try {
      await onSubmit(assignment);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không phân công được. Thử lại.');
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${transfer ? 'Điều chuyển' : 'Phân công'} công việc: ${worker.name}`}
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <section
        className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-zinc-900/10"
        onClick={event => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50 px-4 py-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-black uppercase tracking-wide text-zinc-900">{transfer ? 'Luân chuyển công việc' : 'Phân công công việc'}</h3>
            <p className="text-xs font-semibold text-zinc-500">
              {worker.name} · {shift || 'Tất cả ca'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4">
          {transfer && <fieldset className="space-y-2 rounded-lg border border-zinc-200 p-3"><legend className="px-1 text-xs font-bold text-zinc-700">Cách luân chuyển</legend><label className="flex items-center gap-2 text-sm"><input type="radio" name="transfer-mode" checked={!keepOld} onChange={() => setKeepOld(false)} /> Chuyển công việc: bỏ phân công cũ</label><label className="flex items-center gap-2 text-sm"><input type="radio" name="transfer-mode" checked={keepOld} onChange={() => setKeepOld(true)} /> Giữ nguyên công việc cũ và thêm việc mới</label></fieldset>}
          {transfer && (
            <label className="block space-y-1.5">
              <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Chuyển từ việc</span>
              <select value={source} onChange={event => { setSource(event.target.value); setError(''); }} className={input}>
                {sources.map(option => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
          )}
          {transfer && <div className="space-y-1.5 rounded-lg border border-amber-100 bg-amber-50/60 p-3">
            <p className="text-[11px] font-black uppercase tracking-wider text-amber-800">Thời gian tại việc đi</p>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1"><span className="text-[11px] font-bold text-zinc-500">Giờ bắt đầu</span><input type="time" value={sourceStartTime} onChange={event => setSourceStartTime(event.target.value)} className={input} /></label>
              <label className="block space-y-1"><span className="text-[11px] font-bold text-zinc-500">Giờ kết thúc</span><input type="time" value={sourceEndTime} onChange={event => setSourceEndTime(event.target.value)} className={input} /></label>
            </div>
          </div>}
          <label className="block space-y-1.5">
            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">{transfer ? 'Chuyển sang việc' : 'Giao vào việc'}</span>
            <select
              value={target}
              onChange={event => {
                setTarget(event.target.value);
                setError('');
              }}
              className={input}
            >
              {targets.map(option => (
                <option key={option.value} value={option.value}>
                  {option.label}{option.owner ? ` — đang: ${option.owner}` : ' — chưa có người'}
                </option>
              ))}
            </select>
          </label>
          {transfer && <div className="space-y-1.5 rounded-lg border border-sky-100 bg-sky-50/60 p-3">
            <p className="text-[11px] font-black uppercase tracking-wider text-sky-800">Thời gian tại việc đến</p>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1"><span className="text-[11px] font-bold text-zinc-500">Giờ bắt đầu</span><input type="time" value={startTime} onChange={event => setStartTime(event.target.value)} className={input} /></label>
              <label className="block space-y-1"><span className="text-[11px] font-bold text-zinc-500">Giờ kết thúc</span><input type="time" value={endTime} onChange={event => setEndTime(event.target.value)} className={input} /></label>
            </div>
          </div>}

          <p className="rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-800">
            {transfer && !keepOld ? 'Công nhân được gỡ khỏi việc cũ rồi thêm vào' : 'Công nhân sẽ được thêm vào'} phần “Phụ trách” của việc đã chọn (áp dụng cho các ca của việc đó).
          </p>

          {error ? <p role="alert" className="text-xs font-bold text-rose-600">{error}</p> : null}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
          <button type="button" onClick={onClose} disabled={saving} className="h-9 rounded-lg border border-zinc-300 bg-white px-4 text-xs font-bold text-zinc-700 hover:bg-zinc-100 disabled:opacity-50">
            Hủy
          </button>
          <button type="button" onClick={() => void submit()} disabled={saving} className="h-9 rounded-lg bg-sky-600 px-4 text-xs font-extrabold text-white hover:bg-sky-700 disabled:opacity-50">
            {saving ? 'Đang lưu…' : transfer ? 'Luân chuyển' : 'Phân công'}
          </button>
        </div>
      </section>
    </div>
  );
}
