import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { MachineRow } from '../danh-sach-may';
import { validateWorkTasks } from './workTasks';

export type WorkerAssignment = {
  workerRef: string;
  /** Tên / mã khác của cùng người (để gỡ đúng khi điều chuyển). */
  aliases?: string[];
  shift: string;
  /** Có khi là điều chuyển: gỡ công nhân khỏi việc này rồi giao sang target. */
  from?: { lineId: string; taskId?: string };
  target:
    | { kind: 'existing'; lineId: string; taskId?: string }
    | { kind: 'new'; description: string; position: string; startTime: string; endTime: string };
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
  machines: MachineRow[];
  /** true = điều chuyển từ việc hiện tại sang việc khác. */
  transfer?: boolean;
  onClose: () => void;
  onSubmit: (assignment: WorkerAssignment) => void;
};

const NEW_VALUE = '__new__';
const input = 'h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/10';

export function AssignWorkerModal({ worker, shift, options, machines, transfer = false, onClose, onSubmit }: Props) {
  const sources = transfer ? options.filter(option => option.hasWorker) : [];
  const targets = transfer ? options.filter(option => !option.hasWorker) : options;
  const firstFree = targets.find(option => !option.owner && !option.hasWorker);
  const [source, setSource] = useState(sources[0]?.value || '');
  const [keepOld, setKeepOld] = useState(false);
  const [target, setTarget] = useState(firstFree?.value || NEW_VALUE);
  const [description, setDescription] = useState('');
  const [position, setPosition] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = () => {
    const sourceOption = transfer ? sources.find(item => item.value === source) : undefined;
    if (transfer && !sourceOption) {
      setError('Chọn việc cần điều chuyển đi.');
      return;
    }
    const from = sourceOption && !keepOld ? { lineId: sourceOption.lineId, taskId: sourceOption.taskId } : undefined;
    const aliases = [worker.id, worker.name];
    if (target === NEW_VALUE) {
      const task = { id: 'new', staff: worker.id, description: description.trim(), startTime: startTime.trim(), endTime: endTime.trim(), note: '' };
      const message = validateWorkTasks([task], shift);
      if (message) {
        setError(message.replace(/^Dòng công việc 1: /, ''));
        return;
      }
      onSubmit({ workerRef: worker.id, aliases, from, shift, target: { kind: 'new', description: task.description, position, startTime: task.startTime, endTime: task.endTime } });
      return;
    }
    const option = targets.find(item => item.value === target);
    if (!option) {
      setError('Chọn công việc cần giao.');
      return;
    }
    if (option.hasWorker) {
      setError('Công nhân này đã được phân công vào việc đó.');
      return;
    }
    onSubmit({ workerRef: worker.id, aliases, from, shift, target: { kind: 'existing', lineId: option.lineId, taskId: option.taskId } });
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
              <option value={NEW_VALUE}>+ Công việc mới (kế hoạch CV)</option>
            </select>
          </label>

          {target === NEW_VALUE ? (
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
              <label className="block space-y-1.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
                  Tên công việc <span className="text-rose-500">*</span>
                </span>
                <input
                  autoFocus
                  value={description}
                  onChange={event => {
                    setDescription(event.target.value);
                    setError('');
                  }}
                  onKeyDown={event => {
                    if (event.key === 'Enter') submit();
                  }}
                  className={input}
                  placeholder="VD: Vệ sinh máy, hỗ trợ đóng gói…"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Máy / khu vực</span>
                <select value={position} onChange={event => setPosition(event.target.value)} className={input}>
                  <option value="">Chưa gán máy</option>
                  {machines.map(machine => (
                    <option key={machine.id} value={machine.id}>
                      {machine.name} ({machine.code})
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Từ giờ (HH:mm)</span>
                  <input value={startTime} onChange={event => { setStartTime(event.target.value); setError(''); }} maxLength={5} className={input} placeholder="07:00" />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Đến giờ (HH:mm)</span>
                  <input value={endTime} onChange={event => { setEndTime(event.target.value); setError(''); }} maxLength={5} className={input} placeholder="19:00" />
                </label>
              </div>
            </div>
          ) : (
            <p className="rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-800">
              {transfer && !keepOld ? 'Công nhân được gỡ khỏi việc cũ rồi thêm vào' : 'Công nhân sẽ được thêm vào'} phần “Phụ trách” của việc đã chọn (áp dụng cho các ca của việc đó).
            </p>
          )}

          {error ? <p role="alert" className="text-xs font-bold text-rose-600">{error}</p> : null}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
          <button type="button" onClick={onClose} className="h-9 rounded-lg border border-zinc-300 bg-white px-4 text-xs font-bold text-zinc-700 hover:bg-zinc-100">
            Hủy
          </button>
          <button type="button" onClick={submit} className="h-9 rounded-lg bg-sky-600 px-4 text-xs font-extrabold text-white hover:bg-sky-700">
            {transfer ? 'Luân chuyển' : 'Phân công'}
          </button>
        </div>
      </section>
    </div>
  );
}
