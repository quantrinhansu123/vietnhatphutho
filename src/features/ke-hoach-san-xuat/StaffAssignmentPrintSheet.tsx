'use client';

import React, { useMemo } from 'react';
import { PRINT_COMPANY_NAME, vietNhatLogoUrl } from '../../components/layout/constants';
import { expandWorkTaskLines, type PlanWorkTask } from './workTasks';
import {
  type StaffAssignmentRow,
  formatPlanDateWithDayOfWeek,
  resolveShiftTimeFrame,
  getShiftSortWeight,
  formatShiftLabel
} from './staffAssignmentMatrixHelpers';

export {
  type StaffAssignmentRow,
  formatPlanDateWithDayOfWeek,
  resolveShiftTimeFrame,
  getShiftSortWeight,
  formatShiftLabel
};

export type StaffAssignmentPlanLine = {
  id?: string;
  nguon?: 'lenh_sx' | 'ke_hoach_cv' | string;
  congViec?: string;
  workTasks?: PlanWorkTask[];
  workTime?: string;
  code?: string;
  name?: string;
  productCode?: string;
  productName?: string;
  products?: Array<{ productCode?: string; productName?: string; quantity?: string | number; unit?: string }>;
  position?: string;
  may?: string;
  staff?: string;
  shift?: string;
  priority?: string | number;
  note?: string;
};

export type StaffAssignmentPrintSheetProps = {
  lines?: StaffAssignmentPlanLine[];
  rows?: StaffAssignmentRow[];
  planDate?: string;
  planNote?: string;
  staffMap?: Map<string, string>;
  machines?: Array<{ id?: string; code?: string; name: string }>;
};

type AssignmentMatrixItem = {
  id: string;
  staffNames: string[];
  orderCode: string;
  taskTitle: string;
  workTime: string;
  isWorkPlan: boolean;
};

export function StaffAssignmentPrintSheet({
  lines = [],
  rows = [],
  planDate = '',
  planNote = '',
  staffMap,
  machines = []
}: StaffAssignmentPrintSheetProps) {
  const formattedDate = formatPlanDateWithDayOfWeek(planDate);
  const fallbackDate = planDate
    ? new Date(planDate).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });

  // 1. Chuẩn bị danh sách dòng đã khai triển (flatten workTasks nếu là kế hoạch CV)
  const flattenedLines = useMemo(() => {
    if (lines && lines.length > 0) {
      return expandWorkTaskLines(lines);
    }
    return [];
  }, [lines]);

  // 2. Trích xuất danh sách ca (hàng) và máy/khu vực (cột)
  const { shiftRows, machineColumns, matrixMap, totalStaffCount } = useMemo(() => {
    const shiftSet = new Set<string>();
    const machineSet = new Set<string>();
    const staffSet = new Set<string>();
    const matrix = new Map<string, AssignmentMatrixItem[]>();

    const makeKey = (shift: string, machine: string) => `${shift}::__::${machine}`;

    if (flattenedLines.length > 0) {
      flattenedLines.forEach((line, index) => {
        const shift = line.shift && line.shift !== '-' ? line.shift.trim() : 'Chưa phân ca';
        const rawMachine = (line.position && line.position !== '-' ? line.position : (line.may && line.may !== '-' ? line.may : '')).trim();
        const machine = rawMachine || 'Khu vực khác';

        shiftSet.add(shift);
        machineSet.add(machine);

        const names = String(line.staff || '')
          .split(/[,;/]/)
          .map(n => n.trim())
          .filter(n => n && n !== '-');

        names.forEach(n => staffSet.add(n));

        const resolvedStaffNames = names.map(n => staffMap?.get(n) || n);
        const isWorkPlan = line.nguon === 'ke_hoach_cv';
        const orderCode = !isWorkPlan ? (line.code || '') : '';
        const taskTitle = isWorkPlan
          ? (line.congViec || 'Công việc ngoài lệnh')
          : (line.products?.[0]?.productName || line.productName || line.name || line.code || 'Sản xuất');

        const item: AssignmentMatrixItem = {
          id: line.id || `line-${index}`,
          staffNames: resolvedStaffNames,
          orderCode,
          taskTitle,
          workTime: line.workTime || '',
          isWorkPlan
        };

        const key = makeKey(shift, machine);
        const existing = matrix.get(key) || [];
        existing.push(item);
        matrix.set(key, existing);
      });
    } else if (rows && rows.length > 0) {
      rows.forEach((row, index) => {
        const shift = row.shift && row.shift !== '-' ? row.shift.trim() : 'Chưa phân ca';
        const machine = row.machine && row.machine !== '-' ? row.machine.trim() : 'Khu vực khác';

        shiftSet.add(shift);
        machineSet.add(machine);

        if (row.staff && row.staff !== '-' && row.staff !== 'Chưa phân công') {
          staffSet.add(row.staff);
        }

        const resolvedStaff = row.staff && row.staff !== '-' && row.staff !== 'Chưa phân công'
          ? (staffMap?.get(row.staff) || row.staff)
          : '';

        const orderStr = String(row.order || '');
        const item: AssignmentMatrixItem = {
          id: row.key || `row-${index}`,
          staffNames: resolvedStaff ? [resolvedStaff] : [],
          orderCode: orderStr.startsWith('LSX') ? orderStr : '',
          taskTitle: orderStr,
          workTime: '',
          isWorkPlan: orderStr.includes('·')
        };

        const key = makeKey(shift, machine);
        const existing = matrix.get(key) || [];
        existing.push(item);
        matrix.set(key, existing);
      });
    }

    // Sắp xếp các ca (hàng)
    const sortedShifts = Array.from(shiftSet).sort((a, b) => {
      const wa = getShiftSortWeight(a);
      const wb = getShiftSortWeight(b);
      if (wa !== wb) return wa - wb;
      return a.localeCompare(b, 'vi', { numeric: true });
    });

    // Sắp xếp các máy / khu vực (cột)
    const catalogMachineCodes = new Map<string, number>();
    machines.forEach((m, idx) => {
      if (m.name) catalogMachineCodes.set(m.name.trim().toUpperCase(), idx);
      if (m.code) catalogMachineCodes.set(m.code.trim().toUpperCase(), idx);
    });

    const sortedMachines = Array.from(machineSet).sort((a, b) => {
      // Đẩy "Khu vực khác" xuống cuối cùng
      if (a === 'Khu vực khác') return 1;
      if (b === 'Khu vực khác') return -1;

      const idxA = catalogMachineCodes.get(a.toUpperCase());
      const idxB = catalogMachineCodes.get(b.toUpperCase());
      if (idxA !== undefined && idxB !== undefined) return idxA - idxB;
      if (idxA !== undefined) return -1;
      if (idxB !== undefined) return 1;

      return a.localeCompare(b, 'vi', { numeric: true });
    });

    return {
      shiftRows: sortedShifts,
      machineColumns: sortedMachines,
      matrixMap: matrix,
      totalStaffCount: staffSet.size
    };
  }, [flattenedLines, rows, machines, staffMap]);

  return (
    <div className="production-plan-print-sheet">
      <div className="production-plan-print-doc">
        {/* Header phiếu in */}
        <header className="border-b border-zinc-900 pb-2 mb-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <img src={vietNhatLogoUrl} alt={PRINT_COMPANY_NAME} className="h-10 w-auto object-contain" />
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-zinc-900">{PRINT_COMPANY_NAME}</p>
                <p className="text-[9.5px] font-semibold text-zinc-600">NHÀ MÁY SẢN XUẤT BAO BÌ &amp; TẤM NHỰA PHÚ THỌ</p>
              </div>
            </div>
            <div className="text-right text-[10px] leading-tight text-zinc-700">
              <p><strong>Biểu mẫu:</strong> BM-SX-02</p>
              <p><strong>Số máy/khu vực:</strong> {machineColumns.length}</p>
              <p><strong>Tổng nhân sự:</strong> {totalStaffCount} người</p>
            </div>
          </div>
          <div className="text-center mt-1.5">
            <h1 className="text-base font-black uppercase tracking-wider text-zinc-950">
              LỊCH LÀM VIỆC THEO NGÀY CÁC TỔ
            </h1>
            <p className="text-xs font-bold text-zinc-800 mt-0.5">
              {formattedDate ? formattedDate : `Ngày: ${fallbackDate}`}
            </p>
          </div>
        </header>

        {/* Bảng ma trận phân công công việc */}
        {machineColumns.length === 0 ? (
          <div className="border border-zinc-300 p-6 text-center text-xs text-zinc-500">
            Chưa có thông tin phân công máy hoặc ca làm việc cho kế hoạch này.
          </div>
        ) : (
          <table className="w-full border-collapse border border-zinc-800 text-[10.5px]">
            <thead>
              <tr className="bg-zinc-100 text-zinc-900">
                <th className="border border-zinc-800 px-2 py-1.5 text-center font-bold uppercase w-[85px]">
                  Khung giờ
                </th>
                <th className="border border-zinc-800 px-2 py-1.5 text-center font-bold uppercase w-[65px]">
                  Ca SX
                </th>
                {machineColumns.map(machine => (
                  <th
                    key={machine}
                    className="border border-zinc-800 px-2 py-1.5 text-center font-extrabold uppercase text-zinc-900"
                  >
                    {machine}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shiftRows.map(shift => {
                const timeFrame = resolveShiftTimeFrame(shift);
                const shiftLabel = formatShiftLabel(shift);

                return (
                  <tr key={shift} className="hover:bg-zinc-50/50">
                    {/* Cột 1: Khung giờ */}
                    <td className="border border-zinc-700 px-1.5 py-2 text-center font-mono font-semibold text-[10px] whitespace-nowrap bg-zinc-50/60 align-middle">
                      {timeFrame}
                    </td>

                    {/* Cột 2: Ca SX */}
                    <td className="border border-zinc-700 px-1.5 py-2 text-center font-bold text-[10.5px] bg-zinc-50/60 align-middle">
                      {shiftLabel}
                    </td>

                    {/* Cột 3..N: Từng máy / khu vực */}
                    {machineColumns.map(machine => {
                      const items = matrixMap.get(`${shift}::__::${machine}`) || [];

                      return (
                        <td
                          key={machine}
                          className="border border-zinc-700 px-1.5 py-1.5 align-top text-left"
                        >
                          {items.length === 0 ? (
                            <div className="text-center text-zinc-300 font-light">—</div>
                          ) : (
                            <div className="space-y-1.5">
                              {items.map((item, idx) => (
                                <div
                                  key={item.id || idx}
                                  className={idx > 0 ? 'border-t border-dashed border-zinc-300 pt-1' : ''}
                                >
                                  {/* Tên người phân công */}
                                  <div className="font-bold text-zinc-950 text-[10.5px] leading-tight">
                                    {item.staffNames.length > 0 ? (
                                      item.staffNames.join(', ')
                                    ) : (
                                      <span className="text-zinc-400 font-normal italic">Chưa phân công</span>
                                    )}
                                  </div>

                                  {/* Công việc / Lệnh SX */}
                                  <div className="text-[10px] text-zinc-700 leading-tight mt-0.5">
                                    {item.isWorkPlan ? (
                                      <span className="inline-block rounded bg-amber-50 px-1 py-0.5 text-amber-900 font-medium border border-amber-200">
                                        CV: {item.taskTitle}
                                      </span>
                                    ) : (
                                      <div>
                                        {item.orderCode ? (
                                          <span className="font-mono font-extrabold text-indigo-900 mr-1">
                                            {item.orderCode}
                                          </span>
                                        ) : null}
                                        {item.taskTitle && item.taskTitle !== item.orderCode ? (
                                          <span className="text-zinc-700 block text-[9.5px] break-words">
                                            {item.taskTitle}
                                          </span>
                                        ) : null}
                                      </div>
                                    )}
                                    {item.workTime ? (
                                      <div className="text-[9px] text-zinc-500 font-mono mt-0.5">
                                        Giờ: {item.workTime}
                                      </div>
                                    ) : null}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {/* Ghi chú chung nổi bật ở cuối trang */}
        <div className="staff-assignment-print-note-box mt-2.5 rounded-lg border border-zinc-400 bg-zinc-50 p-2 text-left">
          <div className="text-[10px] font-black uppercase tracking-wider text-zinc-900 flex items-center gap-1.5">
            <span className="inline-block w-2 h-2 rounded-full bg-zinc-800" />
            <span>GHI CHÚ CHUNG &amp; LƯU Ý SẢN XUẤT</span>
          </div>
          <p className="mt-0.5 text-[10px] font-semibold text-zinc-800 leading-snug whitespace-pre-wrap">
            {planNote?.trim()
              ? planNote.trim()
              : 'Các tổ nhận ca kiểm tra hiện trạng an toàn máy móc, trang bị bảo hộ lao động và vệ sinh công nghiệp trước/sau ca. Bàn giao ca đúng giờ, ghi chép nhật ký sản xuất đầy đủ. Mọi sự cố kỹ thuật hoặc chất lượng phát sinh phải báo cáo ngay cho Quản đốc phân xưởng.'}
          </p>
        </div>

        {/* Khối chữ ký */}
        <div className="staff-assignment-print-signatures flex justify-between items-start mt-3.5 px-12 text-center text-xs">
          <div>
            <p className="font-bold">Người lập bảng</p>
            <span className="text-[10px] italic block mt-0.5">(Ký, ghi rõ họ tên)</span>
          </div>
          <div>
            <p className="font-bold">Quản đốc / Phê duyệt</p>
            <span className="text-[10px] italic block mt-0.5">(Ký, ghi rõ họ tên)</span>
          </div>
        </div>
      </div>
    </div>
  );
}
