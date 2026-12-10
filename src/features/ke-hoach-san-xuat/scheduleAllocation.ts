import type { ProductionPlanLine } from './index';
import type { WorkerAssignment } from './AssignWorkerModal';
import { isPhongBanSanXuat } from '../nhan-su/phongBanSanXuat';
import { resolveScheduleStaffName } from '../../utils/externalStaff';

export function scheduleStaffMap(data: { branches?: Array<{ departments?: Array<{ name?: string; members?: Array<{ code?: string; ma_nhan_su?: string; id?: string; name?: string }> }> }> }, rows: AllocationScheduleRow[]) {
  const assigned = new Set(rows.map(row => row.ma_nhan_su));
  const names = new Map<string, string>();
  for (const branch of data.branches || []) for (const department of branch.departments || []) for (const member of department.members || []) {
    const code = String(member.code ?? member.ma_nhan_su ?? member.id ?? '').trim();
    if (code && member.name && (isPhongBanSanXuat(department.name || '') || assigned.has(code))) names.set(code, member.name);
  }
  for (const code of assigned) if (!names.has(code)) names.set(code, resolveScheduleStaffName(code) || code);
  return names;
}

export type AllocationScheduleRow = {
  id?: string; ngay_lam_viec: string; ca_lam_viec: string; ma_may: string; may?: string;
  ma_nhan_su: string; vai_tro?: string; ghi_chu?: string; ma_lenh_sx?: string;
  thoi_gian_bat_dau?: string; thoi_gian_ket_thuc?: string; removable?: boolean;
};

export const scheduleGroupId = (machine: string, shift: string) => JSON.stringify([machine, shift]);

/** Lịch là nguồn phân công, kể cả khi chưa gắn lệnh SX hoặc chưa nhập công việc. */
export function scheduleAllocationLines(rows: AllocationScheduleRow[], date: string): ProductionPlanLine[] {
  const groups = new Map<string, ProductionPlanLine>();
  rows.filter(row => row.ngay_lam_viec?.slice(0, 10) === date && row.ma_nhan_su).forEach((row, index) => {
    const id = scheduleGroupId(row.ma_may, row.ca_lam_viec);
    let line = groups.get(id);
    if (!line) {
      line = { id, nguon: 'ke_hoach_cv', code: '', name: '', productCode: '', productName: '',
        quantity: '', unit: '', products: [], status: '', orderRef: '', position: row.ma_may || row.may || '',
        staff: '', shift: row.ca_lam_viec, priority: 0, note: '', danhSachPtdm: [], workTasks: [] };
      groups.set(id, line);
    }
    line.workTasks!.push({ id: row.id || String(index), staff: row.ma_nhan_su,
      description: row.ghi_chu || 'Chưa nhập công việc',
      startTime: (row.thoi_gian_bat_dau || '').slice(0, 5), endTime: (row.thoi_gian_ket_thuc || '').slice(0, 5),
      note: [row.vai_tro ? `Vị trí / Vai trò: ${row.vai_tro}` : 'Chưa phân vị trí',
        row.ma_lenh_sx ? `Lệnh SX: ${row.ma_lenh_sx}` : ''].filter(Boolean).join('\n') });
    line.staff = line.workTasks!.map(task => task.staff).join(', ');
  });
  return [...groups.values()];
}

/** Giữ nguyên thông tin người được chuyển và khôi phục nguồn nếu ghi đích thất bại. */
export async function assignScheduleWorker(
  fresh: AllocationScheduleRow[], date: string, assignment: WorkerAssignment,
  save: (machine: string, shift: string, rows: AllocationScheduleRow[]) => Promise<void>
) {
  const [machine, shift] = JSON.parse(assignment.target.lineId) as [string, string];
  const targetRows = fresh.filter(row => row.ma_may === machine && row.ca_lam_viec === shift);
  if (targetRows.some(row => row.ma_nhan_su === assignment.workerRef)) throw new Error('Nhân sự đã có trong lịch máy này.');
  const source = assignment.from ? JSON.parse(assignment.from.lineId) as [string, string] : null;
  const sourceRows = source ? fresh.filter(row => row.ma_may === source[0] && row.ca_lam_viec === source[1]) : [];
  const person = sourceRows.find(row => row.ma_nhan_su === assignment.workerRef);
  if (source && !person) throw new Error('Lịch nguồn đã thay đổi. Hãy mở lại tab để cập nhật.');
  if (source) await save(source[0], source[1], sourceRows.map(row => row.ma_nhan_su !== assignment.workerRef ? row : {
    ...row,
    ...(assignment.sourceStartTime !== undefined ? { thoi_gian_bat_dau: assignment.sourceStartTime } : {}),
    ...(assignment.sourceEndTime !== undefined ? { thoi_gian_ket_thuc: assignment.sourceEndTime } : {})
  }).filter(row => row.ma_nhan_su !== assignment.workerRef));
  try {
    await save(machine, shift, [...targetRows, {
      ...person, ngay_lam_viec: date, ma_may: machine, ca_lam_viec: shift, ma_nhan_su: assignment.workerRef,
      ...(assignment.startTime !== undefined ? { thoi_gian_bat_dau: assignment.startTime } : {}),
      ...(assignment.endTime !== undefined ? { thoi_gian_ket_thuc: assignment.endTime } : {})
    }]);
  } catch (err) {
    if (source) {
      try { await save(source[0], source[1], sourceRows); }
      catch { throw new Error('Không lưu được lịch đích và không khôi phục được lịch nguồn. Vui lòng kiểm tra Sắp xếp lịch làm việc.'); }
    }
    throw err;
  }
}
