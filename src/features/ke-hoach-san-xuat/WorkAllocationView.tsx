import React, { useState, useEffect } from 'react';
import type { ProductionPlanLine } from './index';
import type { MachineRow } from '../danh-sach-may';
import { findMachineByRef } from '../danh-sach-may';
import { shiftNamesMatch } from '../../utils/shiftSettings';
import { splitWorkerAllocationRows, splitMachineAllocationRows } from './workAllocationGroups';
import { expandWorkTaskLines, workTasksForLine } from './workTasks';
import { AssignWorkerModal, type AssignTargetOption, type WorkerAssignment } from './AssignWorkerModal';
import { EditMachineWorkModal, type MachineJob, type MachineWorkEdit } from './EditMachineWorkModal';
import { formatNumber } from '../../utils';
import { ProductionPlanNoteCell } from './planNoteHelpers';
import { X, Clock, Layers, Wrench, Package, Cpu } from 'lucide-react';

type Props = {
  mode: 'workers' | 'machines';
  lines: ProductionPlanLine[];
  machines: MachineRow[];
  staffMap: Map<string, string>;
  shifts: string[];
  /** Có truyền thì bảng công nhân hiện nút "Phân công" ngay trên từng dòng. */
  onAssignWorker?: (assignment: WorkerAssignment) => void;
  onOpenAssignment?: (worker: { id: string; name: string; shift: string; transfer?: boolean }) => void;
  initialAssignment?: { id: string; name: string; shift: string; transfer?: boolean } | null;
  /** Có truyền thì bảng máy hiện nút "Sửa" (đổi nhân sự / công việc CV / thêm CV) trên từng dòng. */
  onEditMachineWork?: (edits: MachineWorkEdit[]) => void;
};

const tokens = (value: string) => value.split(/[,;|\n]+/).map(item => item.trim()).filter(item => item && item !== '-' && item !== 'Chưa phân công');
const content = (line: ProductionPlanLine) => line.nguon === 'ke_hoach_cv' ? line.congViec || 'Chưa nhập công việc' : line.code;
const cell = 'border-b border-zinc-200 px-3 py-2 text-left align-top';

/** Trạng thái là phân công trong kế hoạch đang chọn, không phải trạng thái máy thời gian thực. */
export function WorkAllocationView({ mode, lines: parentLines, machines, staffMap, shifts, onAssignWorker, onOpenAssignment, initialAssignment, onEditMachineWork }: Props) {
  const lines = expandWorkTaskLines(parentLines);
  const [machineDetail, setMachineDetail] = useState('');
  const [editingMachine, setEditingMachine] = useState<{ id: string; name: string; shift: string } | null>(null);
  const [assigning, setAssigning] = useState<{ id: string; name: string; shift: string; transfer?: boolean } | null>(initialAssignment || null);
  const [workerTab, setWorkerTab] = useState<'assigned' | 'unassigned'>('assigned');
  const [machineTab, setMachineTab] = useState<'active' | 'paused'>('active');
  const buckets = shifts.length ? shifts : [''];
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
  const withoutOwner = lines.filter(line => tokens(line.staff).length === 0);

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
  const buildMachineJobs = (machineId: string, shift: string): MachineJob[] =>
    parentLines.filter(line => matchesShift(line, shift) && machineKey(line.position) === machineId).flatMap((line): MachineJob[] => {
      if (line.nguon !== 'ke_hoach_cv') {
        return [{ key: line.id, lineId: line.id, kind: 'lenh_sx' as const, title: line.code, staff: tokens(line.staff), description: '', startTime: '', endTime: '' }];
      }
      return workTasksForLine(line).map(task => ({
        key: `${line.id}::${task.id}`, lineId: line.id, taskId: task.id, kind: 'cv' as const,
        title: task.description.trim() || 'Chưa nhập công việc', staff: tokens(task.staff),
        description: task.description.trim(), startTime: task.startTime, endTime: task.endTime
      }));
    });
  const workerGroups = splitWorkerAllocationRows(allocationRows);
  const machineGroups = splitMachineAllocationRows(allocationRows);
  const canAssign = mode === 'workers' && Boolean(onAssignWorker || onOpenAssignment);
  const canEditMachine = mode === 'machines' && Boolean(onEditMachineWork);
  const hasActions = canAssign || canEditMachine;
  const renderWorkDetailsCell = (line: ProductionPlanLine, shift: string) => (
    <td className={cell}>
      <strong>{line.nguon === 'ke_hoach_cv' ? 'CV: ' : 'Lệnh SX: '}{content(line)}</strong>
      {line.workTime && <div className="text-xs text-zinc-700">Giờ: {line.workTime}</div>}
      {!shift && line.shift ? <div className="text-xs text-zinc-500">Ca: {line.shift}</div> : null}
      {line.note && <div className="mt-1 text-xs text-zinc-500"><ProductionPlanNoteCell note={line.note} /></div>}
    </td>
  );

  const renderAllocationTable = (rows: typeof allocationRows, emptyText: string) => (
    <div className="overflow-auto rounded-xl border border-zinc-200">
      <table className={`w-full text-sm ${mode === 'workers' ? 'min-w-[680px]' : 'min-w-[700px]'}`}>
        <thead className="bg-zinc-100"><tr>
          <th className={cell}>{mode === 'workers' ? 'Công nhân / nhân sự' : 'Máy / khu vực'}</th>
          <th className={cell}>Ca</th><th className={cell}>Phân công</th>
          <th className={cell}>{mode === 'workers' ? 'Máy / khu vực' : 'Công nhân phụ trách'}</th>
          <th className={cell}>Công việc</th>
          {hasActions && <th className={`${cell} w-px whitespace-nowrap`}>Thao tác</th>}
        </tr></thead>
        <tbody>{rows.map(({ id, name, shift, assigned }) => {
          if (mode === 'workers') {
            const actionCell = canAssign ? (
              <td rowSpan={Math.max(1, assigned.length)} className={`${cell} whitespace-nowrap`}>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => onOpenAssignment ? onOpenAssignment({ id, name, shift }) : setAssigning({ id, name, shift })}
                    className={`rounded-lg px-3 py-1.5 text-xs font-extrabold ${assigned.length ? 'border border-sky-300 bg-white text-sky-700 hover:bg-sky-50' : 'bg-sky-600 text-white hover:bg-sky-700'}`}>
                    {assigned.length ? '+ Thêm việc' : 'Phân công'}
                  </button>
                  {assigned.length > 0 && <button type="button" onClick={() => onOpenAssignment ? onOpenAssignment({ id, name, shift, transfer: true }) : setAssigning({ id, name, shift, transfer: true })}
                    className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-amber-600">
                    Luân chuyển
                  </button>}
                </div>
              </td>
            ) : null;

            if (assigned.length === 0) {
              return (
                <tr key={`${id}-${shift}`} className="bg-amber-50/50">
                  <td className={`${cell} font-bold`}>{name}</td>
                  <td className={cell}>{shift || 'Tất cả ca'}</td>
                  <td className={cell}><span className="rounded px-2 py-1 text-xs font-bold bg-amber-100 text-amber-800">Trống</span></td>
                  <td className={cell}><span className="text-xs text-zinc-400">—</span></td>
                  <td className={cell}>Chưa được phân công trong ca này</td>
                  {actionCell}
                </tr>
              );
            }

            return assigned.map((line, lineIndex) => (
              <tr key={`${id}-${shift}-${line.id}-${lineIndex}`} className="bg-white">
                {lineIndex === 0 && (
                  <>
                    <td rowSpan={assigned.length} className={`${cell} font-bold`}>{name}</td>
                    <td rowSpan={assigned.length} className={cell}>{shift || 'Tất cả ca'}</td>
                    <td rowSpan={assigned.length} className={cell}><span className="rounded px-2 py-1 text-xs font-bold bg-emerald-100 text-emerald-800">{assigned.length} việc</span></td>
                  </>
                )}
                <td className={`${cell} whitespace-nowrap font-semibold text-zinc-800`}>
                  {resolveMachineLabel(line.position) || <span className="text-xs font-normal text-zinc-400">Chưa gán</span>}
                </td>
                {renderWorkDetailsCell(line, shift)}
                {lineIndex === 0 ? actionCell : null}
              </tr>
            ));
          }

          const machineActionCell = canEditMachine ? (
            <td rowSpan={Math.max(1, assigned.length)} className={`${cell} whitespace-nowrap`}>
              <button type="button" onClick={() => setEditingMachine({ id, name, shift })}
                className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-extrabold text-amber-800 hover:bg-amber-100">
                Sửa
              </button>
            </td>
          ) : null;

          if (assigned.length === 0) {
            return (
              <tr key={`${id}-${shift}`} className="bg-amber-50/50">
                <td className={`${cell} font-bold`}><button type="button" onClick={() => setMachineDetail(id)} className="text-sky-700 underline underline-offset-2">{name}</button></td>
                <td className={cell}>{shift || 'Tất cả ca'}</td>
                <td className={cell}><span className="rounded px-2 py-1 text-xs font-bold bg-amber-100 text-amber-800">Trống</span></td>
                <td className={cell}><span className="text-xs text-zinc-400">—</span></td>
                <td className={cell}>Chưa được phân công trong ca này</td>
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
                    <td rowSpan={assigned.length} className={cell}>{shift || 'Tất cả ca'}</td>
                    <td rowSpan={assigned.length} className={cell}><span className="rounded px-2 py-1 text-xs font-bold bg-emerald-100 text-emerald-800">{assigned.length} việc</span></td>
                  </>
                )}
                <td className={cell}>
                  {names.length
                    ? <div className="flex flex-col gap-1">{names.map(person => <span key={person} className="font-semibold text-zinc-800">{person}</span>)}</div>
                    : <span className="text-xs text-zinc-400">Chưa có người phụ trách</span>}
                </td>
                {renderWorkDetailsCell(line, shift)}
                {lineIndex === 0 ? machineActionCell : null}
              </tr>
            );
          });
        })}
        {rows.length === 0 && <tr><td colSpan={5 + (hasActions ? 1 : 0)} className="p-5 text-center text-sm text-zinc-500">{emptyText}</td></tr>}
        </tbody>
      </table>
    </div>
  );
  return (
    <section className="space-y-3">
      <p className="rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-800">
        Theo các dòng đã chọn trong kế hoạch và bộ lọc ca phía trên. “Trống” = chưa có phân công trong kế hoạch này, không khẳng định tình trạng thực tế hoặc nghỉ phép.
      </p>
      {withoutOwner.length > 0 && <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        <strong>{withoutOwner.length} công việc / lệnh SX chưa có người phụ trách:</strong> {withoutOwner.map(line => content(line)).join('; ')}
      </div>}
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
            ? renderAllocationTable(workerGroups.assigned, 'Chưa có công nhân được phân công trong các ca đang lọc.')
            : renderAllocationTable(workerGroups.unassigned, people.size ? 'Tất cả công nhân đã có việc trong các ca đang lọc.' : 'Chưa có danh mục nhân sự để tổng hợp.')}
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
            ? renderAllocationTable(machineGroups.active, 'Chưa có máy/ca nào có công việc thuộc lệnh sản xuất trong các ca đang lọc.')
            : renderAllocationTable(machineGroups.paused, machineNames.size ? 'Tất cả máy/ca đều có công việc thuộc lệnh sản xuất trong các ca đang lọc.' : 'Chưa có danh mục máy để tổng hợp.')}
        </div>
      )}
      {canEditMachine && editingMachine && (
        <EditMachineWorkModal
          machineId={editingMachine.id}
          machineTitle={editingMachine.name}
          shift={editingMachine.shift}
          jobs={buildMachineJobs(editingMachine.id, editingMachine.shift)}
          staffOptions={[...people.entries()].sort((a, b) => a[1].localeCompare(b[1], 'vi'))}
          staffLabel={ref => staffMap.get(ref) || ref}
          onClose={() => setEditingMachine(null)}
          onSave={edits => {
            onEditMachineWork?.(edits);
            setEditingMachine(null);
          }}
        />
      )}
      {canAssign && assigning && (
        <AssignWorkerModal
          worker={{ id: assigning.id, name: assigning.name }}
          shift={assigning.shift}
          options={buildAssignOptions(assigning.shift, assigning.id, assigning.name)}
          machines={machines}
          transfer={assigning.transfer}
          onClose={() => setAssigning(null)}
          onSubmit={assignment => {
            onAssignWorker?.(assignment);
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
