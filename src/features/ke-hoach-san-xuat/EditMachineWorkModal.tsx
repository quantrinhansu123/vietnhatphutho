import React, { useEffect, useState } from 'react';
import { Link2, X } from 'lucide-react';
import { validateWorkTasks } from './workTasks';

export type MachineJob = {
  key: string;
  lineId: string;
  taskId?: string;
  kind: 'lenh_sx' | 'cv';
  title: string;
  /** Phụ đề (vd danh sách SP của lệnh SX). */
  subtitle?: string;
  staff: string[];
  description: string;
  startTime: string;
  endTime: string;
  note?: string;
};

export type AttachableOrderOption = {
  lineId: string;
  label: string;
  detail?: string;
  currentMachine?: string;
};

export type MachineWorkEdit =
  | { kind: 'update'; lineId: string; taskId?: string; staff: string; description: string; startTime: string; endTime: string; note: string }
  | { kind: 'attach_order'; lineId: string; machineId: string };

type Props = {
  machineId: string;
  machineTitle: string;
  shift: string;
  jobs: MachineJob[];
  /** Lệnh SX cùng ca chưa gắn máy này — chọn để gắn / tự điền. */
  attachableOrders?: AttachableOrderOption[];
  staffOptions: Array<[string, string]>;
  staffLabel: (ref: string) => string;
  /** worker = sửa theo công nhân (ẩn thêm CV trên máy). */
  variant?: 'machine' | 'worker';
  onClose: () => void;
  onSave: (edits: MachineWorkEdit[]) => void;
};

const input = 'h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/10';
const textarea = 'min-h-[64px] w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/10';
const label = 'text-[11px] font-black uppercase tracking-wider text-zinc-500';

type Draft = { staff: string[]; description: string; startTime: string; endTime: string; note: string };

function StaffEditor({ staff, options, staffLabel, onChange }: {
  staff: string[];
  options: Array<[string, string]>;
  staffLabel: (ref: string) => string;
  onChange: (next: string[]) => void;
}) {
  const has = (id: string, name: string) => staff.some(ref => ref === id || ref.toLocaleLowerCase('vi') === name.toLocaleLowerCase('vi'));
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {staff.length === 0 && <span className="text-xs text-zinc-400">Chưa có người phụ trách</span>}
        {staff.map(ref => (
          <span key={ref} className="inline-flex items-center gap-1 rounded-full bg-sky-100 py-1 pl-2.5 pr-1.5 text-xs font-bold text-sky-800">
            {staffLabel(ref)}
            <button type="button" onClick={() => onChange(staff.filter(item => item !== ref))} aria-label={`Bỏ ${staffLabel(ref)}`} className="rounded-full p-0.5 hover:bg-sky-200">
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
      </div>
      <select
        value=""
        onChange={event => {
          if (event.target.value) onChange([...staff, event.target.value]);
        }}
        className={input}
      >
        <option value="">+ Thêm nhân sự…</option>
        {options.filter(([id, name]) => !has(id, name)).map(([id, name]) => (
          <option key={id} value={id}>{name}</option>
        ))}
      </select>
    </div>
  );
}

export function EditMachineWorkModal({
  machineId,
  machineTitle,
  shift,
  jobs,
  attachableOrders = [],
  staffOptions,
  staffLabel,
  variant = 'machine',
  onClose,
  onSave
}: Props) {
  const isWorker = variant === 'worker';
  const orderJobs = jobs.filter(job => job.kind === 'lenh_sx');
  const cvJobs = jobs.filter(job => job.kind === 'cv');
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => Object.fromEntries(
    jobs.map(job => [job.key, {
      staff: job.staff,
      description: job.description,
      startTime: job.startTime,
      endTime: job.endTime,
      note: job.note || ''
    }])
  ));
  const [attachIds, setAttachIds] = useState<string[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const patch = (key: string, change: Partial<Draft>) => {
    setError('');
    setDrafts(current => ({ ...current, [key]: { ...current[key], ...change } }));
  };

  const toggleAttach = (lineId: string) => {
    setError('');
    setAttachIds(current => (current.includes(lineId) ? current.filter(id => id !== lineId) : [...current, lineId]));
  };

  const timeFields = (draft: Draft, onChange: (change: Partial<Draft>) => void) => (
    <div className="grid grid-cols-2 gap-2">
      <label className="space-y-1">
        <span className={label}>Từ giờ (HH:mm)</span>
        <input value={draft.startTime} maxLength={5} onChange={event => onChange({ startTime: event.target.value })} className={input} placeholder="07:00" />
      </label>
      <label className="space-y-1">
        <span className={label}>Đến giờ (HH:mm)</span>
        <input value={draft.endTime} maxLength={5} onChange={event => onChange({ endTime: event.target.value })} className={input} placeholder="19:00" />
      </label>
    </div>
  );

  const noteField = (draft: Draft, onChange: (change: Partial<Draft>) => void) => (
    <label className="block space-y-1">
      <span className={label}>Ghi chú</span>
      <textarea
        value={draft.note}
        onChange={event => onChange({ note: event.target.value })}
        className={textarea}
        placeholder="Ghi chú cho công việc này"
        rows={2}
      />
    </label>
  );

  const renderJobCard = (job: MachineJob) => {
    const draft = drafts[job.key];
    return (
      <div key={job.key} className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/50 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-md px-2 py-0.5 text-[11px] font-black uppercase ${job.kind === 'cv' ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800'}`}>
            {job.kind === 'cv' ? 'Kế hoạch CV' : 'Lệnh SX'}
          </span>
          {job.kind === 'lenh_sx' && <span className="text-sm font-bold text-zinc-900">{job.title}</span>}
        </div>
        {job.kind === 'lenh_sx' && job.subtitle ? (
          <p className="text-xs font-semibold text-zinc-500">{job.subtitle}</p>
        ) : null}
        {job.kind === 'cv' && (
          <>
            <label className="block space-y-1">
              <span className={label}>Tên công việc <span className="text-rose-500">*</span></span>
              <input value={draft.description} onChange={event => patch(job.key, { description: event.target.value })} className={input} />
            </label>
            {timeFields(draft, change => patch(job.key, change))}
          </>
        )}
        {noteField(draft, change => patch(job.key, change))}
        <div className="space-y-1">
          <span className={label}>Nhân sự phụ trách</span>
          <StaffEditor staff={draft.staff} options={staffOptions} staffLabel={staffLabel} onChange={next => patch(job.key, { staff: next })} />
        </div>
      </div>
    );
  };

  const submit = () => {
    const edits: MachineWorkEdit[] = [];
    for (const lineId of attachIds) {
      edits.push({ kind: 'attach_order', lineId, machineId });
    }
    for (const job of jobs) {
      const draft = drafts[job.key];
      if (job.kind === 'cv') {
        const message = validateWorkTasks([{ id: 'x', staff: '', description: draft.description.trim(), startTime: draft.startTime.trim(), endTime: draft.endTime.trim(), note: draft.note.trim() }], shift);
        if (message) {
          setError(`${job.title}: ${message.replace(/^Dòng công việc 1: /, '')}`);
          return;
        }
      }
      const noteChanged = draft.note.trim() !== (job.note || '').trim();
      const staffChanged = draft.staff.map(item => item.trim()).filter(Boolean).join('|')
        !== job.staff.map(item => item.trim()).filter(Boolean).join('|');
      const changed = staffChanged
        || noteChanged
        || (job.kind === 'cv' && (draft.description.trim() !== job.description || draft.startTime.trim() !== job.startTime || draft.endTime.trim() !== job.endTime));
      if (changed) {
        edits.push({
          kind: 'update', lineId: job.lineId, taskId: job.taskId, staff: draft.staff.join(', '),
          description: draft.description.trim(), startTime: draft.startTime.trim(), endTime: draft.endTime.trim(),
          note: draft.note.trim()
        });
      }
    }
    if (edits.length) onSave(edits);
    else onClose();
  };

  const heading = isWorker ? 'Sửa công việc công nhân' : 'Sửa công việc máy';
  return (
    <div role="dialog" aria-modal="true" aria-label={`${heading}: ${machineTitle}`} className="fixed inset-0 z-[95] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs" onClick={onClose}>
      <section className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-zinc-900/10" onClick={event => event.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50 px-4 py-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-black uppercase tracking-wide text-zinc-900">{heading}</h3>
            <p className="truncate text-xs font-semibold text-zinc-500">{machineTitle} · {shift || 'Tất cả ca'}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto p-4">
          {!isWorker && orderJobs.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-black uppercase tracking-wider text-sky-800">Lệnh SX chạy trên máy này</p>
              {orderJobs.map(renderJobCard)}
            </div>
          )}

          {!isWorker && attachableOrders.length > 0 && (
            <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/70 p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-sky-900">
                <Link2 className="h-3.5 w-3.5" />
                Gắn lệnh SX vào máy này
              </p>
              <p className="text-[11px] font-semibold text-sky-800">
                Chọn lệnh cùng ca (chưa gắn máy này) — lưu sẽ điền máy và hiện trong danh sách việc.
              </p>
              <div className="max-h-40 space-y-1.5 overflow-y-auto">
                {attachableOrders.map(order => {
                  const checked = attachIds.includes(order.lineId);
                  return (
                    <label key={order.lineId} className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 text-sm ${checked ? 'border-sky-400 bg-white' : 'border-sky-100 bg-white/70'}`}>
                      <input type="checkbox" checked={checked} onChange={() => toggleAttach(order.lineId)} className="mt-1" />
                      <span className="min-w-0">
                        <span className="block font-bold text-zinc-900">{order.label}</span>
                        {order.detail ? <span className="block text-[11px] font-semibold text-zinc-500">{order.detail}</span> : null}
                        {order.currentMachine ? <span className="block text-[10px] font-semibold text-amber-700">Hiện: {order.currentMachine}</span> : null}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {cvJobs.length > 0 && (
            <div className="space-y-2">
              {!isWorker ? <p className="text-[11px] font-black uppercase tracking-wider text-amber-800">Kế hoạch CV trên máy</p> : null}
              {cvJobs.map(renderJobCard)}
            </div>
          )}

          {isWorker && jobs.map(renderJobCard)}

          {jobs.length === 0 && attachableOrders.length === 0 && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">Chưa có lệnh SX / công việc trên máy này trong ca đang chọn.</p>
          )}

          {error ? <p role="alert" className="text-xs font-bold text-rose-600">{error}</p> : null}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
          <button type="button" onClick={onClose} className="h-9 rounded-lg border border-zinc-300 bg-white px-4 text-xs font-bold text-zinc-700 hover:bg-zinc-100">Hủy</button>
          <button type="button" onClick={submit} className="h-9 rounded-lg bg-sky-600 px-4 text-xs font-extrabold text-white hover:bg-sky-700">Lưu thay đổi</button>
        </div>
      </section>
    </div>
  );
}
