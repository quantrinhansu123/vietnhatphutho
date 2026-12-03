import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { validateWorkTasks } from './workTasks';

export type MachineJob = {
  key: string;
  lineId: string;
  taskId?: string;
  kind: 'lenh_sx' | 'cv';
  title: string;
  staff: string[];
  description: string;
  startTime: string;
  endTime: string;
};

export type MachineWorkEdit =
  | { kind: 'update'; lineId: string; taskId?: string; staff: string; description: string; startTime: string; endTime: string }
  | { kind: 'add'; machineId: string; shift: string; staff: string; description: string; startTime: string; endTime: string };

type Props = {
  machineId: string;
  machineTitle: string;
  shift: string;
  jobs: MachineJob[];
  staffOptions: Array<[string, string]>;
  staffLabel: (ref: string) => string;
  onClose: () => void;
  onSave: (edits: MachineWorkEdit[]) => void;
};

const input = 'h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/10';
const label = 'text-[11px] font-black uppercase tracking-wider text-zinc-500';

type Draft = { staff: string[]; description: string; startTime: string; endTime: string };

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

export function EditMachineWorkModal({ machineId, machineTitle, shift, jobs, staffOptions, staffLabel, onClose, onSave }: Props) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => Object.fromEntries(
    jobs.map(job => [job.key, { staff: job.staff, description: job.description, startTime: job.startTime, endTime: job.endTime }])
  ));
  const [adding, setAdding] = useState(jobs.length === 0);
  const [added, setAdded] = useState<Draft>({ staff: [], description: '', startTime: '', endTime: '' });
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

  const submit = () => {
    const edits: MachineWorkEdit[] = [];
    for (const job of jobs) {
      const draft = drafts[job.key];
      if (job.kind === 'cv') {
        const message = validateWorkTasks([{ id: 'x', staff: '', description: draft.description.trim(), startTime: draft.startTime.trim(), endTime: draft.endTime.trim(), note: '' }], shift);
        if (message) {
          setError(`${job.title}: ${message.replace(/^Dòng công việc 1: /, '')}`);
          return;
        }
      }
      const changed = draft.staff.join(',') !== job.staff.join(',')
        || (job.kind === 'cv' && (draft.description.trim() !== job.description || draft.startTime.trim() !== job.startTime || draft.endTime.trim() !== job.endTime));
      if (changed) {
        edits.push({
          kind: 'update', lineId: job.lineId, taskId: job.taskId, staff: draft.staff.join(', '),
          description: draft.description.trim(), startTime: draft.startTime.trim(), endTime: draft.endTime.trim()
        });
      }
    }
    if (adding && (added.description.trim() || added.staff.length || added.startTime || added.endTime)) {
      const message = validateWorkTasks([{ id: 'x', staff: '', description: added.description.trim(), startTime: added.startTime.trim(), endTime: added.endTime.trim(), note: '' }], shift);
      if (message) {
        setError(`Công việc mới: ${message.replace(/^Dòng công việc 1: /, '')}`);
        return;
      }
      edits.push({
        kind: 'add', machineId, shift, staff: added.staff.join(', '),
        description: added.description.trim(), startTime: added.startTime.trim(), endTime: added.endTime.trim()
      });
    }
    if (edits.length) onSave(edits);
    else onClose();
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={`Sửa công việc máy: ${machineTitle}`} className="fixed inset-0 z-[95] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs" onClick={onClose}>
      <section className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-zinc-900/10" onClick={event => event.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50 px-4 py-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-black uppercase tracking-wide text-zinc-900">Sửa công việc máy</h3>
            <p className="truncate text-xs font-semibold text-zinc-500">{machineTitle} · {shift || 'Tất cả ca'}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto p-4">
          {jobs.map(job => {
            const draft = drafts[job.key];
            return (
              <div key={job.key} className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/50 p-3">
                <div className="flex items-center gap-2">
                  <span className={`rounded-md px-2 py-0.5 text-[11px] font-black uppercase ${job.kind === 'cv' ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800'}`}>
                    {job.kind === 'cv' ? 'Kế hoạch CV' : 'Lệnh SX'}
                  </span>
                  {job.kind === 'lenh_sx' && <span className="text-sm font-bold text-zinc-900">{job.title}</span>}
                </div>
                {job.kind === 'cv' && (
                  <>
                    <label className="block space-y-1">
                      <span className={label}>Tên công việc <span className="text-rose-500">*</span></span>
                      <input value={draft.description} onChange={event => patch(job.key, { description: event.target.value })} className={input} />
                    </label>
                    {timeFields(draft, change => patch(job.key, change))}
                  </>
                )}
                <div className="space-y-1">
                  <span className={label}>Nhân sự phụ trách</span>
                  <StaffEditor staff={draft.staff} options={staffOptions} staffLabel={staffLabel} onChange={next => patch(job.key, { staff: next })} />
                </div>
              </div>
            );
          })}

          {adding ? (
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
              <p className="text-[11px] font-black uppercase tracking-wider text-amber-800">Công việc mới (kế hoạch CV) trên máy này</p>
              <label className="block space-y-1">
                <span className={label}>Tên công việc <span className="text-rose-500">*</span></span>
                <input value={added.description} onChange={event => { setError(''); setAdded(current => ({ ...current, description: event.target.value })); }} className={input} placeholder="VD: Bảo trì, vệ sinh máy…" />
              </label>
              {timeFields(added, change => { setError(''); setAdded(current => ({ ...current, ...change })); })}
              <div className="space-y-1">
                <span className={label}>Nhân sự phụ trách</span>
                <StaffEditor staff={added.staff} options={staffOptions} staffLabel={staffLabel} onChange={next => setAdded(current => ({ ...current, staff: next }))} />
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setAdding(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-amber-400 bg-amber-50 px-3 text-xs font-extrabold text-amber-800 hover:bg-amber-100">
              <Plus className="h-4 w-4" />
              Thêm công việc CV
            </button>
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
