import React, { useEffect, useState } from 'react';
import { WorkAllocationView } from './WorkAllocationView';
import { scheduleAllocationLines, scheduleGroupId, scheduleStaffMap, assignScheduleWorker, type AllocationScheduleRow } from './scheduleAllocation';
import { shiftNamesMatch } from '../../utils/shiftSettings';
import type { WorkerAssignment } from './AssignWorkerModal';

type Props = React.ComponentProps<typeof WorkAllocationView> & {
  date: string;
  visibleShifts?: string[];
  onEditSchedule: () => void;
};

async function readSchedule(date: string): Promise<AllocationScheduleRow[]> {
  const response = await fetch(`/api/phan-cong-nhan-su?ngay_lam_viec=${encodeURIComponent(date)}`);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không tải được lịch làm việc.');
  return (Array.isArray(data.items) ? data.items : []).filter((row: AllocationScheduleRow) => row.ngay_lam_viec?.slice(0, 10) === date);
}

async function saveGroup(date: string, machine: string, name: string, shift: string, rows: AllocationScheduleRow[]) {
  const response = await fetch('/api/phan-cong-nhan-su/nhom', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ngay_lam_viec: date, ma_may: machine, may: name, ca_lam_viec: shift,
      nhan_su: rows.map(row => ({ ...row, thoi_gian_bat_dau: (row.thoi_gian_bat_dau || '').slice(0, 5), thoi_gian_ket_thuc: (row.thoi_gian_ket_thuc || '').slice(0, 5) })) })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không lưu được lịch làm việc.');
}

/** Cả lịch sử và form kế hoạch đọc cùng nguồn với tab Sắp xếp lịch làm việc. */
export function ScheduleAllocationView(props: Props) {
  const { date, mode, machines, shifts, onEditSchedule } = props;
  const [staffData, setStaffData] = useState<Parameters<typeof scheduleStaffMap>[0]>({});
  const [snapshot, setSnapshot] = useState<{ date: string; rows: AllocationScheduleRow[] } | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const canEdit = Boolean(props.onAssignWorker || props.onOpenAssignment || props.onEditMachineWork || props.onRequestEdit);
  useEffect(() => {
    let active = true;
    setSnapshot(null);
    setError('');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Chưa có ngày kế hoạch hợp lệ để xem lịch làm việc.');
      return () => { active = false; };
    }
    Promise.all([readSchedule(date), fetch('/api/nhan-su?format=groups&scope=all').then(async response => {
      if (!response.ok) throw new Error('Không tải được danh sách nhân sự.');
      return response.json();
    })]).then(([rows, personnel]) => {
      if (active) { setStaffData(personnel); setSnapshot({ date, rows }); }
    }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [date, reload]);
  const rows = (snapshot?.date === date ? snapshot.rows : []).filter(row => !props.visibleShifts?.length || props.visibleShifts.some(shift => shiftNamesMatch(shift, row.ca_lam_viec)));
  const lines = scheduleAllocationLines(rows, date);
  const staffMap = scheduleStaffMap(staffData, rows);
  // Ca có lịch vẫn phải hiện khi kế hoạch chưa có lệnh SX trong ca đó.
  const scheduleShifts = shifts.filter(shift => shift && shift !== '-').filter((shift, index, all) => all.findIndex(other => shiftNamesMatch(other, shift)) === index);
  for (const line of lines) {
    if (!scheduleShifts.some(shift => shiftNamesMatch(shift, line.shift))) scheduleShifts.push(line.shift);
  }
  const machineOptions = new Map(machines.map(machine => [machine.code || machine.id, machine.name]));
  rows.forEach(row => { if (!machineOptions.has(row.ma_may)) machineOptions.set(row.ma_may, row.may || row.ma_may); });
  const options = (shift: string, workerId: string) => [...machineOptions].map(([machine, name]) => {
    const group = rows.filter(row => row.ma_may === machine && shiftNamesMatch(row.ca_lam_viec, shift));
    const groupShift = group[0]?.ca_lam_viec || shift;
    const id = scheduleGroupId(machine, groupShift);
    return { value: id, lineId: id, label: `Lịch máy: ${name}`, owner: group.map(row => staffMap.get(row.ma_nhan_su) || row.ma_nhan_su).join(', '),
      hasWorker: group.some(row => row.ma_nhan_su === workerId) };
  });
  const assign = async (assignment: WorkerAssignment) => {
    // Đọc lại trước khi ghi để không dùng danh sách nhân sự cũ từ lúc mở tab.
    const fresh = await readSchedule(date);
    try {
      await assignScheduleWorker(fresh, date, assignment, (machine, shift, people) =>
        saveGroup(date, machine, fresh.find(row => row.ma_may === machine)?.may || machineOptions.get(machine) || machine, shift, people));
    } finally {
      try { setSnapshot({ date, rows: await readSchedule(date) }); }
      catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    }
  };
  const getWorkerTimes = (workerId: string, shift: string) => {
    const row = rows.find(item => item.ma_nhan_su === workerId && shiftNamesMatch(item.ca_lam_viec, shift));
    return { startTime: (row?.thoi_gian_bat_dau || '').slice(0, 5), endTime: (row?.thoi_gian_ket_thuc || '').slice(0, 5) };
  };
  if (error) return <div role="alert" className="p-3 text-sm text-rose-700">{error} <button type="button" onClick={() => setReload(value => value + 1)}>Thử lại</button></div>;
  if (!snapshot || snapshot.date !== date) return <p className="p-3 text-sm text-zinc-500">Đang tải lịch làm việc…</p>;
  return <WorkAllocationView mode={mode} lines={lines} machines={machines} staffMap={staffMap} shifts={scheduleShifts}
    assignmentOptions={options} getWorkerTimes={getWorkerTimes} onAssignWorker={canEdit ? assign : undefined}
    onRequestEdit={canEdit ? onEditSchedule : undefined} />;
}
