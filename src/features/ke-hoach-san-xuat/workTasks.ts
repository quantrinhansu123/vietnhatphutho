export type PlanWorkTask = {
  id: string;
  staff: string;
  description: string;
  startTime: string;
  endTime: string;
  note: string;
};

export type WorkTaskParent = {
  id?: string; nguon?: string; congViec?: string; staff?: string; note?: string;
  workTasks?: PlanWorkTask[];
};

export function normalizeWorkTasks(raw: unknown, legacy: { staff?: string; description?: string; note?: string } = {}): PlanWorkTask[] {
  if (Array.isArray(raw)) return raw.map((value, index) => {
    const row = value && typeof value === 'object' ? value as Record<string, unknown> : {};
    const text = (key: string) => String(row[key] ?? '').trim();
    return {
      id: text('id') || `task-${index + 1}`, staff: text('staff'), description: text('description'),
      startTime: text('startTime'), endTime: text('endTime'), note: text('note')
    };
  });
  return legacy.staff || legacy.description || legacy.note
    ? [{ id: 'legacy-task', staff: legacy.staff || '', description: legacy.description || '', note: legacy.note || '', startTime: '', endTime: '' }]
    : [];
}

export function workTasksForLine(line: WorkTaskParent): PlanWorkTask[] {
  return normalizeWorkTasks(line.workTasks, { staff: line.staff, description: line.congViec, note: line.note });
}

export function workTaskSummary(tasks: readonly PlanWorkTask[]) {
  return {
    staff: [...new Set(tasks.flatMap(task => task.staff.split(',').map(value => value.trim()))
      .filter(value => value && value !== '-' && value !== 'Chưa phân công'))].join(', '),
    congViec: tasks.map(task => task.description.trim()).filter(Boolean).join('; ')
  };
}

const minutes = (value: string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
  ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : null;

export function workTaskTime(task: Pick<PlanWorkTask, 'startTime' | 'endTime'>): string {
  if (!task.startTime && !task.endTime) return 'Chưa nhập giờ';
  const start = minutes(task.startTime), end = minutes(task.endTime);
  return `${task.startTime} – ${task.endTime}${start !== null && end !== null && end < start ? ' (kết thúc ngày hôm sau)' : ''}`;
}

/** Blank times remain valid for legacy data; entering either requires a valid pair. */
export function validateWorkTasks(tasks: readonly PlanWorkTask[], shiftLabel = ''): string {
  if (!tasks.length) return 'Mỗi nhóm máy / ca cần ít nhất một dòng công việc.';
  const ids = new Set<string>();
  const range = shiftLabel.match(/(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})/);
  const shiftStart = range ? minutes(range[1]) : null;
  const shiftEnd = range ? minutes(range[2]) : null;
  for (let index = 0; index < tasks.length; index++) {
    const task = tasks[index], prefix = `Dòng công việc ${index + 1}: `;
    if (!task.id || ids.has(task.id)) return `${prefix}mã dòng bị trùng hoặc trống.`;
    ids.add(task.id);
    if (!task.description.trim()) return `${prefix}vui lòng nhập tên công việc.`;
    if (!task.startTime && !task.endTime) continue;
    const start = minutes(task.startTime), end = minutes(task.endTime);
    if (start === null || end === null) return `${prefix}nhập đủ giờ bắt đầu và kết thúc dạng HH:mm (00:00–23:59).`;
    if (start === end) return `${prefix}giờ kết thúc phải khác giờ bắt đầu.`;
    if (shiftStart !== null && shiftEnd !== null && shiftStart !== shiftEnd) {
      const overnight = shiftEnd < shiftStart;
      const shiftFinish = shiftEnd + (overnight ? 1440 : 0);
      const begin = start + (overnight && start < shiftStart ? 1440 : 0);
      const finish = end + (overnight && end < shiftStart ? 1440 : 0);
      if (begin < shiftStart || finish > shiftFinish || finish <= begin) {
        return `${prefix}giờ làm việc phải nằm trong khung giờ ca ${range![1]}–${range![2]}.`;
      }
    }
  }
  return '';
}

/** Flatten only for reports/allocation; the editable parent and its children remain intact. */
export function expandWorkTaskLines<T extends WorkTaskParent>(lines: readonly T[]): T[] {
  return lines.flatMap(line => line.nguon !== 'ke_hoach_cv' ? [line] : workTasksForLine(line).map(task => ({
    ...line, id: `${line.id}:${task.id}`, staff: task.staff, congViec: task.description,
    note: task.note, workTasks: undefined, workTime: workTaskTime(task)
  })));
}
