import React from 'react';
import SearchableMultiSelect from '../../components/SearchableMultiSelect';
import { SearchableSelect, SimpleSelect } from '../../components/shared/SearchableSelect';
import { machineSelectValue, resolveMachineDisplayValue, type MachineRow } from '../danh-sach-may';
import type { ShiftOption } from '../../utils/shiftSettings';
import type { ProductionPlanLine } from './index';
import { workTasksForLine, workTaskSummary, type PlanWorkTask } from './workTasks';
import { TimePickerInput } from './TimePickerInput';

type Props = {
  lines: ProductionPlanLine[];
  machines: MachineRow[];
  shifts: ShiftOption[];
  staffMap?: Map<string, string>;
  workNames: string[];
  selectedIds: Set<string>;
  onSelect: (id: string, checked: boolean) => void;
  onUpdate: (id: string, patch: Partial<ProductionPlanLine>) => void;
  onRemove: (id: string) => void;
  staffOptions: (line: ProductionPlanLine, task: PlanWorkTask) => string[];
};
const field = 'h-10 w-full rounded-lg border border-zinc-200 px-2 text-sm';

export function WorkPlanEditor({ lines, machines, shifts, staffMap, workNames, selectedIds, onSelect, onUpdate, onRemove, staffOptions }: Props) {
  if (!lines.length) return <p className="rounded-xl border border-dashed p-6 text-center text-sm text-zinc-500">Chưa có nhóm máy / ca phù hợp. Bấm + Kế hoạch CV để tạo nhóm.</p>;
  return <div className="space-y-4">{lines.map((line, index) => {
    const tasks = workTasksForLine(line);
    const updateTasks = (next: PlanWorkTask[]) => onUpdate(line.id, { workTasks: next, ...workTaskSummary(next) });
    const updateTask = (id: string, patch: Partial<PlanWorkTask>) => updateTasks(tasks.map(task => task.id === id ? { ...task, ...patch } : task));
    return <section key={line.id} aria-label={`Nhóm công việc ${index + 1}`} className="overflow-hidden rounded-xl border border-zinc-200">
      <div className="grid items-end gap-3 bg-emerald-50 p-3 md:grid-cols-[auto_1fr_1fr_auto]">
        <label className="flex h-10 items-center gap-2 text-sm font-bold">
          <input type="checkbox" checked={selectedIds.has(line.id)} onChange={event => onSelect(line.id, event.target.checked)} aria-label={`Chọn nhóm công việc ${index + 1}`} />
          {index + 1}
        </label>
        <div><p className="mb-1 text-xs font-bold">Tên máy</p><SearchableSelect
          value={line.position} onChange={value => onUpdate(line.id, { position: value })} options={machines} placeholder="Chọn máy"
          getLabel={item => { const machine = item as MachineRow; return `${machine.name} (${machine.code})`; }}
          getValue={item => resolveMachineDisplayValue(machineSelectValue(item as MachineRow), machines)}
        /></div>
        <div><p className="mb-1 text-xs font-bold">Ca làm việc</p><SimpleSelect
          value={line.shift} onChange={value => onUpdate(line.id, { shift: value })} options={shifts} placeholder="Chọn 1 ca"
          getLabel={item => (item as ShiftOption).label} getValue={item => (item as ShiftOption).value}
        /></div>
        <div className="flex gap-2">
          <button type="button" onClick={() => updateTasks([...tasks, {
            id: crypto.randomUUID(), staff: '', description: '', startTime: '', endTime: '', note: ''
          }])} className="h-10 rounded-lg bg-sky-600 px-3 text-xs font-bold text-white">+ Dòng công việc</button>
          <button type="button" onClick={() => onRemove(line.id)} className="h-10 rounded-lg border border-rose-200 bg-white px-3 text-xs font-bold text-rose-700">Xóa nhóm</button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1050px] text-left text-sm">
          <thead className="bg-zinc-100 text-xs"><tr>{['STT', 'Ai làm / Nhân sự', 'Làm việc gì', 'Giờ bắt đầu', 'Giờ kết thúc', 'Ghi chú', 'Thao tác'].map(label => <th key={label} className="px-3 py-2">{label}</th>)}</tr></thead>
          <tbody>{tasks.map((task, taskIndex) => <tr key={task.id} className="border-t border-zinc-100">
            <td className="px-3 py-2 align-top">{taskIndex + 1}</td>
            <td className="min-w-64 px-3 py-2 align-top"><SearchableMultiSelect
              values={task.staff.split(',').map(value => value.trim()).filter(value => value && value !== '-' && value !== 'Chưa phân công')}
              options={staffOptions(line, task)} allowCustomValues={false} maxResults={200}
              onChange={values => updateTask(task.id, { staff: values.join(', ') })}
              getLabel={id => staffMap?.get(id) || id} getSearchText={id => `${staffMap?.get(id) || ''} ${id}`} placeholder="Chọn nhân sự"
            /></td>
            <td className="min-w-60 px-3 py-2 align-top"><SearchableSelect
              value={task.description} options={workNames} allowCustomValue placeholder="Chọn hoặc nhập tên công việc"
              onChange={value => updateTask(task.id, { description: value })} getLabel={String} getValue={String}
            /></td>
            <td className="w-40 min-w-36 px-3 py-2 align-top"><TimePickerInput
              ariaLabel={`Giờ bắt đầu nhóm ${index + 1} dòng ${taskIndex + 1}`} value={task.startTime}
              onChange={value => updateTask(task.id, { startTime: value })} className={field} /></td>
            <td className="w-40 min-w-36 px-3 py-2 align-top"><TimePickerInput
              ariaLabel={`Giờ kết thúc nhóm ${index + 1} dòng ${taskIndex + 1}`} value={task.endTime}
              onChange={value => updateTask(task.id, { endTime: value })} className={field} /></td>
            <td className="min-w-52 px-3 py-2 align-top"><textarea rows={2} value={task.note} aria-label={`Ghi chú nhóm ${index + 1} dòng ${taskIndex + 1}`}
              onChange={event => updateTask(task.id, { note: event.target.value })} className="w-full rounded-lg border border-zinc-200 px-2 py-2" /></td>
            <td className="px-3 py-2 align-top"><button type="button" onClick={() => updateTasks(tasks.filter(item => item.id !== task.id))}
              className="rounded-lg border border-rose-200 px-2 py-2 text-xs font-bold text-rose-700" aria-label={`Xóa dòng công việc ${taskIndex + 1} nhóm ${index + 1}`}>Xóa dòng</button></td>
          </tr>)}</tbody>
        </table>
        {!tasks.length && <p className="p-4 text-sm text-zinc-500">Chưa có dòng con. Bấm + Dòng công việc.</p>}
      </div>
      <p className="bg-zinc-50 px-3 py-2 text-xs text-zinc-500">Giờ dạng 24 giờ HH:mm. Ca qua đêm: giờ kết thúc nhỏ hơn giờ bắt đầu thuộc ngày hôm sau. Có thể để trống cả hai giờ cho dữ liệu chưa xác định.</p>
      {line.note && <p className="whitespace-pre-wrap px-3 py-2 text-xs text-zinc-500">Ghi chú nhóm (dữ liệu cũ): {line.note}</p>}
    </section>;
  })}</div>;
}
