import React, { useState, useEffect } from 'react';
import type { ProductionPlanLine } from './index';
import type { MachineRow } from '../danh-sach-may';
import { findMachineByRef } from '../danh-sach-may';
import { shiftNamesMatch } from '../../utils/shiftSettings';
import { splitWorkerAllocationRows, splitMachineAllocationRows } from './workAllocationGroups';
import { expandWorkTaskLines } from './workTasks';
import { formatNumber } from '../../utils';
import { ProductionPlanNoteCell } from './planNoteHelpers';
import { X, Clock, Layers, Wrench, Package, Cpu } from 'lucide-react';

type Props = {
  mode: 'workers' | 'machines';
  lines: ProductionPlanLine[];
  machines: MachineRow[];
  staffMap: Map<string, string>;
  shifts: string[];
};

const tokens = (value: string) => value.split(/[,;|\n]+/).map(item => item.trim()).filter(item => item && item !== '-' && item !== 'Chưa phân công');
const content = (line: ProductionPlanLine) => line.nguon === 'ke_hoach_cv' ? line.congViec || 'Chưa nhập công việc' : line.code;
const cell = 'border-b border-zinc-200 px-3 py-2 text-left align-top';

/** Trạng thái là phân công trong kế hoạch đang chọn, không phải trạng thái máy thời gian thực. */
export function WorkAllocationView({ mode, lines: parentLines, machines, staffMap, shifts }: Props) {
  const lines = expandWorkTaskLines(parentLines);
  const [machineDetail, setMachineDetail] = useState('');
  const [workerTab, setWorkerTab] = useState<'assigned' | 'unassigned'>('assigned');
  const [machineTab, setMachineTab] = useState<'active' | 'paused'>('active');
  const buckets = shifts.length ? shifts : [''];
  const staffName = (value: string) => tokens(value).map(ref => staffMap.get(ref) || ref).join(', ') || 'Chưa có người phụ trách';
  const machineKey = (value: string) => {
    const machine = findMachineByRef(machines, value);
    return machine?.id || value.trim() || 'Chưa gán máy/khu vực';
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
  const workerGroups = splitWorkerAllocationRows(allocationRows);
  const machineGroups = splitMachineAllocationRows(allocationRows);
  const renderAllocationTable = (rows: typeof allocationRows, emptyText: string) => (
    <div className="overflow-auto rounded-xl border border-zinc-200">
      <table className={`w-full text-sm ${mode === 'workers' ? 'min-w-[420px]' : 'min-w-[700px]'}`}>
        <thead className="bg-zinc-100"><tr>
          <th className={cell}>{mode === 'workers' ? 'Công nhân / nhân sự' : 'Máy / khu vực'}</th>
          <th className={cell}>Ca</th><th className={cell}>Phân công</th>
          <th className={cell}>{mode === 'workers' ? 'Làm gì · tại máy nào' : 'Đang làm gì · ai phụ trách'}</th>
        </tr></thead>
        <tbody>{rows.map(({ id, name, shift, assigned }) => (
          <tr key={`${id}-${shift}`} className={assigned.length ? 'bg-white' : 'bg-amber-50/50'}>
            <td className={`${cell} font-bold`}>{mode === 'machines' ? <button type="button" onClick={() => setMachineDetail(id)} className="text-sky-700 underline underline-offset-2">{name}</button> : name}</td>
            <td className={cell}>{shift || 'Tất cả ca'}</td>
            <td className={cell}><span className={`rounded px-2 py-1 text-xs font-bold ${assigned.length ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{assigned.length ? `${assigned.length} việc` : 'Trống'}</span></td>
            <td className={cell}>{assigned.length ? assigned.map(line => <div key={line.id} className="mb-2 last:mb-0">
              <strong>{line.nguon === 'ke_hoach_cv' ? 'CV: ' : 'Lệnh SX: '}{content(line)}</strong>
              {line.workTime && <div className="text-xs text-zinc-700">Giờ: {line.workTime}</div>}
              <div className="text-xs text-zinc-600">{mode === 'workers' ? `Máy/khu vực: ${line.position || 'Chưa gán'}` : `Phụ trách: ${staffName(line.staff)}`}{!shift && line.shift ? ` · ${line.shift}` : ''}</div>
              {line.note && <div className="mt-1 text-xs text-zinc-500"><ProductionPlanNoteCell note={line.note} /></div>}
            </div>) : 'Chưa được phân công trong ca này'}</td>
          </tr>
        ))}
        {rows.length === 0 && <tr><td colSpan={4} className="p-5 text-center text-sm text-zinc-500">{emptyText}</td></tr>}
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
                        <div className="space-y-3">
                          {assigned.map(line => {
                            const isCv = line.nguon === 'ke_hoach_cv';
                            return (
                              <div
                                key={line.id}
                                className="rounded-xl border border-zinc-200 bg-zinc-50/30 p-3.5 sm:p-4 transition hover:border-zinc-300 hover:bg-white space-y-3"
                              >
                                {/* Line Header */}
                                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-200/80 pb-2.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-black uppercase tracking-wide ${
                                        isCv
                                          ? 'border border-amber-200 bg-amber-100 text-amber-800'
                                          : 'border border-sky-200 bg-sky-100 text-sky-800'
                                      }`}
                                    >
                                      {isCv ? (
                                        <Wrench className="h-3 w-3" />
                                      ) : (
                                        <Layers className="h-3 w-3" />
                                      )}
                                      {isCv ? 'Kế hoạch CV' : 'Lệnh SX'}
                                    </span>
                                    <span className="font-bold text-zinc-900 text-sm sm:text-base">
                                      {content(line)}
                                    </span>
                                  </div>
                                  {line.workTime && (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-700">
                                      <Clock className="h-3 w-3 text-zinc-500" />
                                      {line.workTime}
                                    </span>
                                  )}
                                </div>

                                {/* Line Details */}
                                <div className="space-y-2 text-xs">
                                  {/* Staff info */}
                                  <div className="flex flex-wrap items-baseline gap-2">
                                    <span className="font-bold uppercase tracking-wider text-[11px] text-zinc-500 shrink-0">
                                      Phụ trách:
                                    </span>
                                    <span className="font-semibold text-zinc-800">
                                      {staffName(line.staff)}
                                    </span>
                                  </div>

                                  {/* Products list */}
                                  {line.products.length > 0 && (
                                    <div className="space-y-1.5 pt-1">
                                      <div className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                                        <Package className="h-3.5 w-3.5 text-zinc-400" />
                                        <span>Sản phẩm ({line.products.length}):</span>
                                      </div>
                                      <div className="flex flex-wrap gap-2">
                                        {line.products.map((product, idx) => {
                                          const qtyDisplay = typeof product.quantity === 'number'
                                            ? formatNumber(product.quantity)
                                            : (product.quantity || '0');
                                          return (
                                            <div
                                              key={idx}
                                              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs shadow-2xs"
                                            >
                                              <span className="font-semibold text-zinc-800">
                                                {product.productionName || product.productName}
                                              </span>
                                              <span className="rounded bg-sky-50 px-1.5 py-0.5 font-bold text-sky-700 tabular-nums">
                                                {qtyDisplay} {product.unit}
                                              </span>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}

                                  {/* Note */}
                                  {line.note && (
                                    <div className="rounded-lg border border-amber-200/70 bg-amber-50/80 p-2.5 text-zinc-800">
                                      <div className="mb-1 font-bold text-amber-900 text-[11px] uppercase tracking-wider">
                                        Ghi chú:
                                      </div>
                                      <ProductionPlanNoteCell note={line.note} className="bg-transparent border-0 p-0 text-amber-950" />
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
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
