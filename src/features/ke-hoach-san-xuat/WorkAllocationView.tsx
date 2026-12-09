import React, { useState, useEffect } from 'react';
import type { ProductionPlanLine } from './index';
import type { MachineRow } from '../danh-sach-may';
import { findMachineByRef } from '../danh-sach-may';
import { shiftNamesMatch } from '../../utils/shiftSettings';
import { splitWorkerAllocationRows, splitMachineAllocationRows } from './workAllocationGroups';
import { expandWorkTaskLines, workTasksForLine } from './workTasks';
import { AssignWorkerModal, type AssignTargetOption, type WorkerAssignment } from './AssignWorkerModal';
import { EditMachineWorkModal, type AttachableOrderOption, type MachineJob, type MachineWorkEdit } from './EditMachineWorkModal';
import { formatNumber } from '../../utils';
import { ProductionPlanNoteCell } from './planNoteHelpers';
import { X, Clock, Layers, Wrench, Package, Cpu } from 'lucide-react';

type Props = {
  assignmentOptions?: (shift: string, workerId: string, workerName: string) => AssignTargetOption[];
  getWorkerTimes?: (workerId: string, shift: string) => { startTime: string; endTime: string };
  mode: 'workers' | 'machines';
  lines: ProductionPlanLine[];
  machines: MachineRow[];
  staffMap: Map<string, string>;
  shifts: string[];
  /** Có truyền thì bảng công nhân hiện nút "Phân công" ngay trên từng dòng. */
  onAssignWorker?: (assignment: WorkerAssignment) => void;
  onScheduleChanged?: (date: string, machine: string, shift: string, rows: Array<{ ma_nhan_su: string; vai_tro: string; thoi_gian_bat_dau: string; thoi_gian_ket_thuc: string; ghi_chu: string }>) => void;
  onOpenAssignment?: (worker: { id: string; name: string; shift: string; transfer?: boolean }) => void;
  initialAssignment?: { id: string; name: string; shift: string; transfer?: boolean } | null;
  /** Có truyền thì bảng máy / công nhân hiện nút "Sửa" (đổi nhân sự / công việc CV / ghi chú). */
  onEditMachineWork?: (edits: MachineWorkEdit[]) => void;
  /**
   * Lịch sử / chỗ chưa sửa inline: hiện nút "Sửa" và gọi callback
   * (vd mở form sửa kế hoạch) thay vì EditMachineWorkModal.
   */
  onRequestEdit?: (target: { id: string; name: string; shift: string; mode: 'workers' | 'machines' }) => void;
  /** Xóa toàn bộ phân công của công nhân trong ca (gỡ khỏi lệnh / xóa CV chỉ còn mình). */
  onRemoveWorkerAssignments?: (worker: { id: string; name: string; shift: string }) => void;
};

const tokens = (value: string) => value.split(/[,;|\n]+/).map(item => item.trim()).filter(item => item && item !== '-' && item !== 'Chưa phân công');
const content = (line: ProductionPlanLine) => line.nguon === 'ke_hoach_cv' ? line.congViec || 'Chưa nhập công việc' : line.code;
const cell = 'border-b border-zinc-200 px-3 py-2 text-left align-top';

/** Trạng thái là phân công trong kế hoạch đang chọn, không phải trạng thái máy thời gian thực. */
export function WorkAllocationView({ mode, lines: parentLines, machines, staffMap, shifts, onAssignWorker, onScheduleChanged, onOpenAssignment, initialAssignment, onEditMachineWork, onRequestEdit, onRemoveWorkerAssignments, assignmentOptions, getWorkerTimes }: Props) {
  const lines = expandWorkTaskLines(parentLines);
  const [machineDetail, setMachineDetail] = useState('');
  const [editingMachine, setEditingMachine] = useState<{ id: string; name: string; shift: string } | null>(null);
  const [editingWorker, setEditingWorker] = useState<{ id: string; name: string; shift: string } | null>(null);
  const [assigning, setAssigning] = useState<{ id: string; name: string; shift: string; transfer?: boolean } | null>(initialAssignment);
  const [workerTab, setWorkerTab] = useState<'assigned' | 'unassigned'>('assigned');
  const [machineTab, setMachineTab] = useState<'active' | 'paused'>('active');
  const [shiftFilter, setShiftFilter] = useState<string>('__all__');
  const buckets = shifts.length ? shifts : [''];
  const activeBuckets = shiftFilter !== '__all__' && buckets.includes(shiftFilter) ? [shiftFilter] : buckets;
  const staffName = (value: string) => tokens(value).map(ref => staffMap.get(ref) || ref).join(', ') || 'Chưa có người phụ trách';
  const findMachine = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return null;
    return machines.find(item => item.id === trimmed) ?? findMachineByRef(machines, trimmed);
  };
  const machineKey = (value: string) => findMachine(value)?.id || value.trim() || 'Chưa gán máy/khu vực';
  const resolveMachineLabel = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed || trimmed === '-') return '';
    const machine = findMachine(trimmed);
    return machine ? (machine.name || machine.code || trimmed) : trimmed;
  };
  const machineNames = new Map(machines.map(machine => [machine.id, `${machine.name} (${machine.code})`]));
  lines.forEach(line => {
    const key = machineKey(line.position);
    if (!machineNames.has(key)) machineNames.set(key, key);
  });
  const people = new Map(staffMap);
  lines.forEach(line => tokens(line.staff).forEach(ref => {
    const known = [...staffMap.entries()].find(([id, name]) => id === ref || name.toLocaleLowerCase('vi') === ref.toLocaleLowerCase('vi'));
    if (!known) people.set(ref, ref);
  }));
  const matchesShift = (line: ProductionPlanLine, shift: string) => !shift || tokens(line.shift).some(value => shiftNamesMatch(value, shift));
  const machineLines = lines.filter(line => machineKey(line.position) === machineDetail);

  useEffect(() => {
    if (!machineDetail) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMachineDetail('');
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [machineDetail]);

  const selectedMachine = machineDetail ? findMachineByRef(machines, machineDetail) : undefined;
  const selectedMachineTitle = selectedMachine ? selectedMachine.name : (machineNames.get(machineDetail) || machineDetail);
  const selectedMachineCode = selectedMachine?.code;
  const activeShiftsWithWork = buckets.filter(shift => machineLines.some(line => matchesShift(line, shift))).length;
  const allocationRows = [...(mode === 'workers' ? people : machineNames).entries()]
    .sort((a, b) => a[1].localeCompare(b[1], 'vi', { numeric: true }))
    .flatMap(([id, name]) => buckets.map(shift => ({
      id, name, shift,
      assigned: lines.filter(line => matchesShift(line, shift) && (mode === 'machines'
        ? machineKey(line.position) === id
        : tokens(line.staff).some(ref => ref === id || ref.toLocaleLowerCase('vi') === name.toLocaleLowerCase('vi'))))
    })));
  const buildAssignOptions = (shift: string, workerId: string, workerName: string): AssignTargetOption[] => {
    const isWorker = (ref: string) => ref === workerId || ref.toLocaleLowerCase('vi') === workerName.toLocaleLowerCase('vi');
    const owners = (staff: string) => tokens(staff).map(ref => staffMap.get(ref) || ref).join(', ');
    return parentLines.filter(line => matchesShift(line, shift)).flatMap(line => {
      const machine = line.position ? ` · ${machineNames.get(machineKey(line.position)) || line.position}` : '';
      if (line.nguon !== 'ke_hoach_cv') {
        return [{ value: line.id, lineId: line.id, label: `Lệnh SX: ${line.code}${machine}`, owner: owners(line.staff), hasWorker: tokens(line.staff).some(isWorker) }];
      }
      return workTasksForLine(line).map(task => ({
        value: `${line.id}::${task.id}`, lineId: line.id, taskId: task.id,
        label: `CV: ${task.description.trim() || 'Chưa nhập công việc'}${machine}`,
        owner: owners(task.staff), hasWorker: tokens(task.staff).some(isWorker)
      }));
    });
  };
  const sameMachine = (position: string, machineId: string) => {
    const key = machineKey(position);
    if (key === machineId) return true;
    const machine = findMachine(machineId);
    if (!machine) return false;
    const ref = position.trim().toLocaleLowerCase('vi');
    return [machine.id, machine.code, machine.name, `${machine.name} (${machine.code})`]
      .some(value => String(value || '').trim().toLocaleLowerCase('vi') === ref);
  };
  const orderProductSummary = (line: ProductionPlanLine) =>
    (line.products || [])
      .map(product => [product.productCode, product.productName].filter(Boolean).join(' · '))
      .filter(Boolean)
      .slice(0, 3)
      .join('; ');
  const buildMachineJobs = (machineId: string, shift: string): MachineJob[] =>
    parentLines.filter(line => matchesShift(line, shift) && sameMachine(line.position, machineId)).flatMap((line): MachineJob[] => {
      if (line.nguon !== 'ke_hoach_cv') {
        return [{
          key: line.id, lineId: line.id, kind: 'lenh_sx' as const, title: line.code,
          subtitle: orderProductSummary(line) || undefined,
          staff: tokens(line.staff), description: '', startTime: '', endTime: '', note: line.note || ''
        }];
      }
      return workTasksForLine(line).map(task => ({
        key: `${line.id}::${task.id}`, lineId: line.id, taskId: task.id, kind: 'cv' as const,
        title: task.description.trim() || 'Chưa nhập công việc', staff: tokens(task.staff),
        description: task.description.trim(), startTime: task.startTime, endTime: task.endTime, note: task.note || ''
      }));
    });
  const buildAttachableOrders = (machineId: string, shift: string): AttachableOrderOption[] =>
    parentLines
      .filter(line => line.nguon !== 'ke_hoach_cv' && matchesShift(line, shift) && !sameMachine(line.position, machineId))
      .map(line => ({
        lineId: line.id,
        label: line.code,
        detail: orderProductSummary(line) || undefined,
        currentMachine: resolveMachineLabel(line.position) || (line.position && line.position !== '-' ? line.position : 'Chưa gán máy')
      }));
  const buildWorkerJobs = (workerId: string, workerName: string, shift: string): MachineJob[] => {
    const isWorker = (ref: string) => ref === workerId || ref.toLocaleLowerCase('vi') === workerName.toLocaleLowerCase('vi');
    return parentLines.filter(line => matchesShift(line, shift)).flatMap((line): MachineJob[] => {
      if (line.nguon !== 'ke_hoach_cv') {
        if (!tokens(line.staff).some(isWorker)) return [];
        return [{ key: line.id, lineId: line.id, kind: 'lenh_sx' as const, title: line.code, staff: tokens(line.staff), description: '', startTime: '', endTime: '', note: line.note || '' }];
      }
      return workTasksForLine(line).filter(task => tokens(task.staff).some(isWorker)).map(task => ({
        key: `${line.id}::${task.id}`, lineId: line.id, taskId: task.id, kind: 'cv' as const,
        title: task.description.trim() || 'Chưa nhập công việc', staff: tokens(task.staff),
        description: task.description.trim(), startTime: task.startTime, endTime: task.endTime, note: task.note || ''
      }));
    });
  };
  const rowsForShift = allocationRows.filter(row => activeBuckets.includes(row.shift));
  const workerGroups = splitWorkerAllocationRows(rowsForShift);
  const machineGroups = splitMachineAllocationRows(rowsForShift);
  const canAssign = mode === 'workers' && Boolean(onAssignWorker || onOpenAssignment);
  const canEditWorker = mode === 'workers' && Boolean(onEditMachineWork);
  const canEditMachine = mode === 'machines' && Boolean(onEditMachineWork);
  const canRequestEdit = Boolean(onRequestEdit);
  const canRemoveWorker = mode === 'workers' && Boolean(onRemoveWorkerAssignments);
  const hasActions = canAssign || canEditWorker || canEditMachine || canRequestEdit || canRemoveWorker;
  const renderWorkDetailsCell = (line: ProductionPlanLine, shift: string) => (
    <td className={cell}>
      <strong>{line.nguon === 'ke_hoach_cv' ? 'CV: ' : 'Lệnh SX: '}{content(line)}</strong>
      {!shift && line.shift ? <div className="text-xs text-zinc-500">Ca: {line.shift}</div> : null}
    </td>
  );
  const renderTimeCell = (line?: ProductionPlanLine) => (
    <td className={`${cell} whitespace-nowrap font-semibold text-zinc-800`}>
      {line?.workTime?.trim() || <span className="text-xs font-normal text-zinc-400">—</span>}
    </td>
  );
  const renderNoteCell = (line?: ProductionPlanLine) => (
    <td className={`${cell} min-w-[160px] max-w-[280px] text-zinc-600`}>
      {line?.note?.trim()
        ? <ProductionPlanNoteCell note={line.note} className="bg-transparent border-0 p-0" />
        : <span className="text-xs text-zinc-400">—</span>}
    </td>
  );

  const renderAllocationTable = (rows: typeof allocationRows, emptyText: string, hideShift = false) => (
    <div className="overflow-auto rounded-xl border border-zinc-200">
      <table className={`w-full text-sm ${mode === 'workers' ? 'min-w-[920px]' : 'min-w-[940px]'}`}>
        <thead className="bg-zinc-100"><tr>
          <th className={cell}>{mode === 'workers' ? 'Công nhân / nhân sự' : 'Máy / khu vực'}</th>
          {!hideShift && <th className={cell}>Ca</th>}<th className={cell}>Phân công</th>
          <th className={cell}>{mode === 'workers' ? 'Máy / khu vực' : 'Công nhân phụ trách'}</th>
          <th className={cell}>Công việc</th>
          <th className={`${cell} whitespace-nowrap`}>Khung giờ</th>
          <th className={`${cell} min-w-[160px] max-w-[280px]`}>Ghi chú</th>
          {hasActions && <th className={`${cell} w-px whitespace-nowrap`}>Thao tác</th>}
        </tr></thead>
        <tbody>{rows.map(({ id, name, shift, assigned }) => {
          if (mode === 'workers') {
            const showWorkerEdit = assigned.length > 0 && (canEditWorker || canRequestEdit);
            const showWorkerRemove = assigned.length > 0 && canRemoveWorker;
            const actionCell = (canAssign || showWorkerEdit || showWorkerRemove) ? (
              <td rowSpan={Math.max(1, assigned.length)} className={`${cell} whitespace-nowrap`}>
                <div className="flex flex-wrap gap-1.5">
                  {canAssign && (
                    <button
                      type="button"
                      onClick={() => onOpenAssignment
                        ? onOpenAssignment({ id, name, shift })
                        : setAssigning({ id, name, shift })}
                      className={`rounded-lg px-3 py-1.5 text-xs font-extrabold ${assigned.length ? 'border border-sky-300 bg-white text-sky-700 hover:bg-sky-50' : 'bg-sky-600 text-white hover:bg-sky-700'}`}>
                      Phân công
                    </button>
                  )}
                  {showWorkerEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        if (canEditWorker) setEditingWorker({ id, name, shift });
                        else onRequestEdit?.({ id, name, shift, mode: 'workers' });
                      }}
                      className="rounded-lg border border-violet-300 bg-violet-50 px-3 py-1.5 text-xs font-extrabold text-violet-800 hover:bg-violet-100"
                    >
                      Sửa
                    </button>
                  )}
                  {canAssign && assigned.length > 0 && (
                    <button type="button" onClick={() => onOpenAssignment ? onOpenAssignment({ id, name, shift, transfer: true }) : setAssigning({ id, name, shift, transfer: true })}
                      className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-amber-600">
                      Luân chuyển
                    </button>
                  )}
                  {showWorkerRemove && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!window.confirm(`Xóa toàn bộ phân công của ${name} trong ca ${shift || 'này'}?`)) return;
                        onRemoveWorkerAssignments?.({ id, name, shift });
                      }}
                      className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-extrabold text-rose-700 hover:bg-rose-100"
                    >
                      Xóa
                    </button>
                  )}
                </div>
              </td>
            ) : null;

            if (assigned.length === 0) {
              return (
                <tr key={`${id}-${shift}`} className="bg-amber-50/50">
                  <td className={`${cell} font-bold`}>{name}</td>
                  {!hideShift && <td className={cell}>{shift || 'Tất cả ca'}</td>}
                  <td className={cell}><span className="rounded px-2 py-1 text-xs font-bold bg-amber-100 text-amber-800">Trống</span></td>
                  <td className={cell}><span className="text-xs text-zinc-400">—</span></td>
                  <td className={cell}>Chưa được phân công trong ca này</td>
                  {renderTimeCell()}
                  {renderNoteCell()}
                  {actionCell}
                </tr>
              );
            }

            return assigned.map((line, lineIndex) => (
              <tr key={`${id}-${shift}-${line.id}-${lineIndex}`} className="bg-white">
                {lineIndex === 0 && (
                  <>
                    <td rowSpan={assigned.length} className={`${cell} font-bold`}>{name}</td>
                    {!hideShift && <td rowSpan={assigned.length} className={cell}>{shift || 'Tất cả ca'}</td>}
                    <td rowSpan={assigned.length} className={cell}><span className="rounded px-2 py-1 text-xs font-bold bg-emerald-100 text-emerald-800">{assigned.length} việc</span></td>
                  </>
                )}
                <td className={`${cell} whitespace-nowrap font-semibold text-zinc-800`}>
                  {resolveMachineLabel(line.position) || <span className="text-xs font-normal text-zinc-400">Chưa gán</span>}
                </td>
                {renderWorkDetailsCell(line, shift)}
                {renderTimeCell(line)}
                {renderNoteCell(line)}
                {lineIndex === 0 ? actionCell : null}
              </tr>
            ));
          }

          const showMachineEdit = canEditMachine || (canRequestEdit && assigned.length > 0);
          const machineActionCell = showMachineEdit ? (
            <td rowSpan={Math.max(1, assigned.length)} className={`${cell} whitespace-nowrap`}>
              <button
                type="button"
                onClick={() => {
                  if (canEditMachine) setEditingMachine({ id, name, shift });
                  else onRequestEdit?.({ id, name, shift, mode: 'machines' });
                }}
                className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-extrabold text-amber-800 hover:bg-amber-100"
              >
                Sửa
              </button>
            </td>
          ) : null;

          if (assigned.length === 0) {
            return (
              <tr key={`${id}-${shift}`} className="bg-amber-50/50">
                <td className={`${cell} font-bold`}><button type="button" onClick={() => setMachineDetail(id)} className="text-sky-700 underline underline-offset-2">{name}</button></td>
                {!hideShift && <td className={cell}>{shift || 'Tất cả ca'}</td>}
                <td className={cell}><span className="rounded px-2 py-1 text-xs font-bold bg-amber-100 text-amber-800">Trống</span></td>
                <td className={cell}><span className="text-xs text-zinc-400">—</span></td>
                <td className={cell}>Chưa được phân công trong ca này</td>
                {renderTimeCell()}
                {renderNoteCell()}
                {machineActionCell}
              </tr>
            );
          }

          return assigned.map((line, lineIndex) => {
            const names = [...new Set(tokens(line.staff).map(ref => staffMap.get(ref) || ref))];
            return (
              <tr key={`${id}-${shift}-${line.id}-${lineIndex}`} className="bg-white">
                {lineIndex === 0 && (
                  <>
                    <td rowSpan={assigned.length} className={`${cell} font-bold`}><button type="button" onClick={() => setMachineDetail(id)} className="text-sky-700 underline underline-offset-2">{name}</button></td>
                    {!hideShift && <td rowSpan={assigned.length} className={cell}>{shift || 'Tất cả ca'}</td>}
                    <td rowSpan={assigned.length} className={cell}><span className="rounded px-2 py-1 text-xs font-bold bg-emerald-100 text-emerald-800">{assigned.length} việc</span></td>
                  </>
                )}
                <td className={cell}>
                  {names.length
                    ? <div className="flex flex-col gap-1">{names.map(person => <span key={person} className="font-semibold text-zinc-800">{person}</span>)}</div>
                    : <span className="text-xs text-zinc-400">Chưa có người phụ trách</span>}
                </td>
                {renderWorkDetailsCell(line, shift)}
                {renderTimeCell(line)}
                {renderNoteCell(line)}
                {lineIndex === 0 ? machineActionCell : null}
              </tr>
            );
          });
        })}
        {rows.length === 0 && <tr><td colSpan={(hideShift ? 6 : 7) + (hasActions ? 1 : 0)} className="p-5 text-center text-sm text-zinc-500">{emptyText}</td></tr>}
        </tbody>
      </table>
    </div>
  );
  /** Mỗi ca một khối xếp dọc; lọc ca ở thanh trên. */
  const renderShiftTables = (rows: typeof allocationRows, emptyText: string) => {
    if (rows.length === 0) return renderAllocationTable(rows, emptyText);
    const order = [...activeBuckets, ...rows.map(row => row.shift).filter(shift => !activeBuckets.includes(shift))];
    return (
      <div role="region" aria-label="Bảng phân công theo ca" tabIndex={0} className="space-y-4">
        {[...new Set(order)].map(shift => {
          const shiftRows = rows.filter(row => row.shift === shift);
          if (!shiftRows.length) return null;
          return (
            <div key={shift || 'all'} className="min-w-0 space-y-1.5">
              <div className="flex items-center gap-2 rounded-lg bg-zinc-900 px-3 py-1.5 text-white">
                <Clock className="h-3.5 w-3.5" />
                <span className="text-xs font-black uppercase tracking-wide">{shift ? `Ca ${shift}` : 'Tất cả ca'}</span>
                <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-black">{shiftRows.length} {mode === 'workers' ? 'người' : 'máy'}</span>
              </div>
              {renderAllocationTable(shiftRows, emptyText, true)}
            </div>
          );
        })}
      </div>
    );
  };
  const renderShiftFilter = () => {
    if (buckets.length <= 1) return null;
    return (
      <div role="tablist" aria-label="Lọc theo ca" className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Theo ca</span>
        <button
          type="button"
          role="tab"
          aria-selected={shiftFilter === '__all__'}
          onClick={() => setShiftFilter('__all__')}
          className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
            shiftFilter === '__all__'
              ? 'border-zinc-900 bg-zinc-900 text-white'
              : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
          }`}
        >
          Tất cả ca
        </button>
        {buckets.filter(Boolean).map(shift => (
          <button
            key={shift}
            type="button"
            role="tab"
            aria-selected={shiftFilter === shift}
            onClick={() => setShiftFilter(shift)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
              shiftFilter === shift
                ? 'border-zinc-900 bg-zinc-900 text-white'
                : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
            }`}
          >
            {shift}
          </button>
        ))}
      </div>
    );
  };
  return (
    <section className="space-y-3">
      {renderShiftFilter()}
      {mode === 'workers' ? (
        <div className="space-y-3">
          <div role="tablist" aria-label="Trạng thái phân công" className="flex flex-wrap items-center gap-2 border-b border-zinc-200 pb-2">
            <button
              type="button"
              role="tab"
              aria-selected={workerTab === 'assigned'}
              onClick={() => setWorkerTab('assigned')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                workerTab === 'assigned'
                  ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50'
              }`}
            >
              <span>Đã phân công</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                  workerTab === 'assigned' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {workerGroups.assigned.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workerTab === 'unassigned'}
              onClick={() => setWorkerTab('unassigned')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                workerTab === 'unassigned'
                  ? 'border-amber-600 bg-amber-600 text-white shadow-xs'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50'
              }`}
            >
              <span>Chưa phân công</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                  workerTab === 'unassigned' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {workerGroups.unassigned.length}
              </span>
            </button>
          </div>
          {workerTab === 'assigned'
            ? renderShiftTables(workerGroups.assigned, 'Chưa có công nhân được phân công trong các ca đang lọc.')
            : renderShiftTables(workerGroups.unassigned, people.size ? 'Tất cả công nhân đã có việc trong các ca đang lọc.' : 'Chưa có danh mục nhân sự để tổng hợp.')}
        </div>
      ) : (
        <div className="space-y-3">
          <div role="tablist" aria-label="Trạng thái máy" className="flex flex-wrap items-center gap-2 border-b border-zinc-200 pb-2">
            <button
              type="button"
              role="tab"
              aria-selected={machineTab === 'active'}
              onClick={() => setMachineTab('active')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                machineTab === 'active'
                  ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50'
              }`}
            >
              <span>Đang hoạt động</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                  machineTab === 'active' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {machineGroups.active.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={machineTab === 'paused'}
              onClick={() => setMachineTab('paused')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                machineTab === 'paused'
                  ? 'border-amber-600 bg-amber-600 text-white shadow-xs'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50'
              }`}
            >
              <span>Tạm dừng</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                  machineTab === 'paused' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {machineGroups.paused.length}
              </span>
            </button>
          </div>
          {machineTab === 'active'
            ? renderShiftTables(machineGroups.active, 'Chưa có máy/ca nào có công việc thuộc lệnh sản xuất trong các ca đang lọc.')
            : renderShiftTables(machineGroups.paused, machineNames.size ? 'Tất cả máy/ca đều có công việc thuộc lệnh sản xuất trong các ca đang lọc.' : 'Chưa có danh mục máy để tổng hợp.')}
        </div>
      )}
      {canEditMachine && editingMachine && (
        <EditMachineWorkModal
          machineId={editingMachine.id}
          machineTitle={editingMachine.name}
          shift={editingMachine.shift}
          jobs={buildMachineJobs(editingMachine.id, editingMachine.shift)}
          attachableOrders={buildAttachableOrders(editingMachine.id, editingMachine.shift)}
          staffOptions={[...people.entries()].sort((a, b) => a[1].localeCompare(b[1], 'vi'))}
          staffLabel={ref => staffMap.get(ref) || ref}
          onClose={() => setEditingMachine(null)}
          onSave={edits => {
            onEditMachineWork?.(edits);
            setEditingMachine(null);
          }}
        />
      )}
      {canEditWorker && editingWorker && (
        <EditMachineWorkModal
          variant="worker"
          machineId={editingWorker.id}
          machineTitle={editingWorker.name}
          shift={editingWorker.shift}
          jobs={buildWorkerJobs(editingWorker.id, editingWorker.name, editingWorker.shift)}
          staffOptions={[...people.entries()].sort((a, b) => a[1].localeCompare(b[1], 'vi'))}
          staffLabel={ref => staffMap.get(ref) || ref}
          onClose={() => setEditingWorker(null)}
          onSave={edits => {
            onEditMachineWork?.(edits);
            setEditingWorker(null);
          }}
        />
      )}
      {canAssign && assigning && (
        <AssignWorkerModal
          worker={{ id: assigning.id, name: assigning.name }}
          shift={assigning.shift}
          initialStartTime={getWorkerTimes?.(assigning.id, assigning.shift)?.startTime}
          initialEndTime={getWorkerTimes?.(assigning.id, assigning.shift)?.endTime}
          initialSourceStartTime={getWorkerTimes?.(assigning.id, assigning.shift)?.startTime}
          initialSourceEndTime={getWorkerTimes?.(assigning.id, assigning.shift)?.endTime}
          options={(assignmentOptions || buildAssignOptions)(assigning.shift, assigning.id, assigning.name)}
          transfer={assigning.transfer}
          onClose={() => setAssigning(null)}
          onSubmit={async assignment => {
            await onAssignWorker?.(assignment);
            setAssigning(null);
          }}
        />
      )}
      {mode === 'machines' && machineDetail && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Kế hoạch máy: ${selectedMachineTitle}`}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-3 sm:p-4 md:p-6 backdrop-blur-xs"
          onClick={() => setMachineDetail('')}
        >
          <section
            className="relative flex max-h-[90vh] w-full max-w-4xl lg:max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-zinc-900/10"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50/90 px-4 py-3.5 sm:px-6 sm:py-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 shadow-2xs">
                  <Cpu className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-base font-black text-zinc-900 sm:text-lg">
                      Kế hoạch máy: {selectedMachineTitle}
                    </h3>
                    {selectedMachineCode && (
                      <span className="rounded-md border border-zinc-200 bg-white px-2 py-0.5 font-mono text-xs font-bold text-zinc-700 shadow-2xs">
                        {selectedMachineCode}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-zinc-500">
                    <span className="font-semibold text-zinc-700">
                      {machineLines.length} công việc / lệnh SX
                    </span>
                    <span>•</span>
                    <span>
                      {activeShiftsWithWork}/{buckets.length} ca có lịch
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMachineDetail('')}
                aria-label="Đóng cửa sổ"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-bold text-zinc-600 shadow-2xs transition hover:bg-zinc-100 hover:text-zinc-900 focus:outline-hidden"
              >
                <X className="h-4 w-4" />
                <span className="hidden sm:inline">Đóng</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="overflow-y-auto p-4 sm:p-5 md:p-6 space-y-4 bg-zinc-50/40">
              {buckets.map(shift => {
                const assigned = machineLines.filter(line => matchesShift(line, shift));
                const shiftLabel = shift || 'Tất cả ca';
                const lsxItems = assigned.filter(line => line.nguon !== 'ke_hoach_cv');
                const cvItems = assigned.filter(line => line.nguon === 'ke_hoach_cv');

                return (
                  <div
                    key={shift}
                    className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xs"
                  >
                    {/* Shift Header Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-100/75 px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-white text-zinc-700 shadow-2xs">
                          <Clock className="h-3.5 w-3.5" />
                        </span>
                        <h4 className="font-bold text-zinc-900 text-sm md:text-base">
                          {shiftLabel}
                        </h4>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        {assigned.length > 0 ? (
                          <>
                            {lsxItems.length > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 font-bold text-sky-800">
                                <Layers className="h-3 w-3" />
                                {lsxItems.length} lệnh SX
                              </span>
                            )}
                            {cvItems.length > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 font-bold text-amber-800">
                                <Wrench className="h-3 w-3" />
                                {cvItems.length} kế hoạch CV
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 font-medium text-zinc-500">
                            Trống ca
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Shift Content */}
                    <div className="p-3.5 sm:p-4">
                      {assigned.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-zinc-200 bg-zinc-50/60 py-4 text-center text-xs text-zinc-500">
                          Trống — chưa có lệnh sản xuất hoặc công việc phân công trong ca này.
                        </div>
                      ) : (
                        <div className="overflow-x-auto rounded-lg border border-zinc-200">
                          <table className="w-full min-w-[900px] text-left text-xs">
                            <thead className="bg-zinc-100 text-[10px] font-black uppercase tracking-wide text-zinc-600">
                              <tr><th className="px-3 py-2">Loại</th><th className="px-3 py-2">Lệnh / Công việc</th><th className="px-3 py-2">Thời gian</th><th className="px-3 py-2">Phụ trách</th><th className="px-3 py-2">Sản phẩm</th><th className="px-3 py-2 text-right">Số lượng</th><th className="px-3 py-2">ĐVT</th><th className="px-3 py-2">Ghi chú</th></tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100">
                              {assigned.flatMap(line => {
                                const products = line.products.length ? line.products : [null];
                                return products.map((product, index) => (
                                  <tr key={`${line.id}-${index}`} className="align-top hover:bg-zinc-50">
                                    {index === 0 && <><td rowSpan={products.length} className="px-3 py-2 font-bold whitespace-nowrap">{line.nguon === 'ke_hoach_cv' ? 'Kế hoạch CV' : 'Lệnh SX'}</td><td rowSpan={products.length} className="px-3 py-2 font-bold text-zinc-900">{content(line)}</td><td rowSpan={products.length} className="px-3 py-2 whitespace-nowrap">{line.workTime || '—'}</td><td rowSpan={products.length} className="px-3 py-2">{staffName(line.staff)}</td></>}
                                    <td className="min-w-[240px] px-3 py-2 font-semibold">{product ? product.productionName || product.productName || '—' : '—'}</td>
                                    <td className="px-3 py-2 text-right tabular-nums">{product ? typeof product.quantity === 'number' ? formatNumber(product.quantity) : product.quantity || '0' : '—'}</td><td className="px-3 py-2 whitespace-nowrap">{product?.unit || '—'}</td>
                                    {index === 0 && <td rowSpan={products.length} className="min-w-[180px] px-3 py-2">{line.note ? <ProductionPlanNoteCell note={line.note} className="bg-transparent border-0 p-0" /> : '—'}</td>}
                                  </tr>
                                ));
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between border-t border-zinc-200 bg-zinc-50 px-4 py-3 sm:px-6">
              <span className="text-xs text-zinc-500">
                Nhấn <kbd className="rounded border border-zinc-300 bg-white px-1.5 py-0.5 text-[10px] font-mono shadow-2xs">Esc</kbd> hoặc bấm ra ngoài để đóng
              </span>
              <button
                type="button"
                onClick={() => setMachineDetail('')}
                className="rounded-lg border border-zinc-300 bg-white px-4 py-1.5 text-xs font-bold text-zinc-700 shadow-2xs transition hover:bg-zinc-100"
              >
                Đóng
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
