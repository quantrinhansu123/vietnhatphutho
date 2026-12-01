import { shiftNamesMatch } from '../../utils/shiftSettings';
import { normalizeWorkTasks } from './workTasks';

export type StaffAssignmentLine = {
  id: string;
  staff: string;
  planDate: string;
  shift: string;
  position: string;
};
type MachineIdentity = { id: string; code: string; name: string };

function staffIds(value: string): string[] {
  return value.split(',').map(id => id.trim())
    .filter(id => id && id !== '-' && id !== 'Chưa phân công');
}

function machineKey(value: string, machines: readonly MachineIdentity[]): string {
  const key = value.trim().toLocaleLowerCase('vi');
  if (!key || key === '-') return '';
  const machine = machines.find(item =>
    [item.id, item.code, item.name, `${item.code} · ${item.name}`, `${item.name} (${item.code})`]
      .some(alias => alias.trim().toLocaleLowerCase('vi') === key));
  return machine ? (machine.code || machine.id).trim().toLocaleLowerCase('vi') : key;
}

/** Match each row's own date + shift + machine, never the union of filtered shifts. */
export function getAvailablePlanStaffIds(
  candidates: readonly string[],
  currentLine: StaffAssignmentLine,
  scopedAssignments: readonly StaffAssignmentLine[],
  machines: readonly MachineIdentity[] = []
): string[] {
  const ownStaff = new Set(staffIds(currentLine.staff));
  const currentMachine = machineKey(currentLine.position, machines);
  const currentShifts = currentLine.shift.split(',').map(value => value.trim()).filter(value => value && value !== '-');
  const assignedElsewhere = new Set(scopedAssignments
    .filter(line => line.id !== currentLine.id &&
      Boolean(currentLine.planDate) && line.planDate === currentLine.planDate &&
      Boolean(currentMachine) && machineKey(line.position, machines) === currentMachine &&
      line.shift.split(',').some(shift => currentShifts.some(current => shiftNamesMatch(current, shift.trim()))))
    .flatMap(line => staffIds(line.staff)));
  return candidates.filter(id => ownStaff.has(id) || !assignedElsewhere.has(id));
}

/** Read existing APIs only; exclude the plan being edited so its draft is authoritative. */
export async function loadSavedPlanStaffAssignments(
  planDate: string,
  editingPlanId = '',
  request: typeof fetch = fetch
): Promise<StaffAssignmentLine[]> {
  const readJson = async (url: string) => {
    const response = await request(url);
    if (!response.ok) throw new Error('Không thể đối chiếu nhân sự trong kế hoạch đã lưu.');
    return response.json();
  };
  const data = await readJson(`/api/ke-hoach-sx?ngay=${encodeURIComponent(planDate)}&limit=500`);
  if (!Array.isArray(data.plans)) throw new Error('Dữ liệu danh sách kế hoạch không hợp lệ.');
  if (data.plans.length >= 500) throw new Error('Có quá nhiều kế hoạch trong ngày để đối chiếu đầy đủ nhân sự.');
  const plans = data.plans.filter((plan: { id?: string; ngay_ke_hoach?: string }) =>
    plan.id && plan.id !== editingPlanId && plan.ngay_ke_hoach === planDate);
  const assignments: StaffAssignmentLine[] = [];
  for (let start = 0; start < plans.length; start += 10) {
    const batches = await Promise.all(plans.slice(start, start + 10).map(async (plan: { id: string }) => {
      const detail = await readJson(`/api/ke-hoach-sx?id=${encodeURIComponent(plan.id)}`);
      if (detail.plan?.ngay_ke_hoach !== planDate || !Array.isArray(detail.lines)) {
        throw new Error('Chi tiết kế hoạch đã lưu không khớp ngày đối chiếu.');
      }
      return detail.lines.flatMap((line: Record<string, unknown>, index: number): StaffAssignmentLine[] => {
        const parent = {
        id: `saved:${plan.id}:${String(line.id ?? index)}`,
        staff: String(line.nhan_su ?? ''),
        planDate,
        shift: String(line.ca ?? ''),
        position: String(line.may || line.vi_tri || '')
        };
        return line.nguon === 'ke_hoach_cv' && Array.isArray(line.chi_tiet_cong_viec)
          ? normalizeWorkTasks(line.chi_tiet_cong_viec).map(task => ({ ...parent, id: `${parent.id}:${task.id}`, staff: task.staff }))
          : [parent];
      });
    }));
    assignments.push(...batches.flat());
  }
  return assignments;
}
