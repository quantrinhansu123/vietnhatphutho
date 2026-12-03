import React from 'react';
import { workTasksForLine, workTaskTime, type WorkTaskParent } from './workTasks';

export function WorkTaskDetails({ line, staffMap, showTime = true }: { line: WorkTaskParent; staffMap?: Map<string, string>; showTime?: boolean }) {
  return <div className="space-y-2 whitespace-pre-wrap">{workTasksForLine(line).map((task, index) => <div key={task.id} className="border-b border-zinc-200 pb-2 last:border-0">
    <strong>{index + 1}. {task.description || 'Chưa nhập công việc'}</strong>
    <div>Nhân sự: {task.staff.split(',').map(value => value.trim()).filter(Boolean).map(value => staffMap?.get(value) || value).join(', ') || 'Chưa phân công'}</div>
    {showTime && <div>Giờ: {workTaskTime(task)}</div>}
    {task.note && <div>Ghi chú: {task.note}</div>}
  </div>)}</div>;
}
