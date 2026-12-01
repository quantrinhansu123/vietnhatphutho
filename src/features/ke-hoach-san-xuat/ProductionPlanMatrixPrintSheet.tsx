'use client';

import React, { useMemo } from 'react';
import { PRINT_COMPANY_NAME, vietNhatLogoUrl } from '../../components/layout/constants';
import { formatNumber } from '../../utils';
import { expandWorkTaskLines, type PlanWorkTask } from './workTasks';
import {
  formatPlanDateWithDayOfWeek,
  resolveShiftTimeFrame,
  getShiftSortWeight,
  formatShiftLabel
} from './staffAssignmentMatrixHelpers';

export type ProductionPlanMatrixProductItem = {
  productCode: string;
  productName: string;
  quantity: number;
  unit: string;
  totalKg: number;
  bac: number;
  trung: number;
  nam: number;
  note?: string;
};

export type ProductionPlanMatrixOrderItem = {
  id: string;
  isWorkPlan: boolean;
  orderCode: string;
  workName: string;
  workTime: string;
  staffNames: string[];
  products: ProductionPlanMatrixProductItem[];
  ptdmList: Array<{ ten_phieu: string }>;
  note: string;
};

export type ProductionPlanMatrixLine = {
  id?: string;
  nguon?: 'lenh_sx' | 'ke_hoach_cv' | string;
  congViec?: string;
  workTasks?: PlanWorkTask[];
  workTime?: string;
  code?: string;
  name?: string;
  productCode?: string;
  productName?: string;
  products?: Array<{
    productCode?: string;
    productName?: string;
    quantity?: string | number;
    unit?: string;
    tongKg?: string | number;
    tlCuon?: string | number;
    tlTam?: string | number;
    bac?: string | number;
    trung?: string | number;
    nam?: string | number;
    note?: string;
  }>;
  position?: string;
  may?: string;
  staff?: string;
  shift?: string;
  priority?: string | number;
  note?: string;
  danhSachPtdm?: Array<{ ten_phieu: string }>;
};

export type ProductionPlanMatrixPrintSheetProps = {
  lines?: ProductionPlanMatrixLine[];
  planData?: any;
  planDate?: string;
  planNote?: string;
  planCode?: string;
  staffMap?: Map<string, string>;
  machines?: Array<{ id?: string; code?: string; name: string }>;
};

function parseNum(val: unknown): number {
  if (val === null || val === undefined || val === '') return 0;
  const num = typeof val === 'number' ? val : Number(String(val).replace(',', '.').trim());
  return Number.isFinite(num) ? num : 0;
}

export function ProductionPlanMatrixPrintSheet({
  lines = [],
  planData,
  planDate = '',
  planNote = '',
  planCode = '',
  staffMap,
  machines = []
}: ProductionPlanMatrixPrintSheetProps) {
  const header = planData?.plan || {};
  const effectivePlanDate = planDate || header?.ngay_ke_hoach || '';
  const formattedDate = formatPlanDateWithDayOfWeek(effectivePlanDate);
  const fallbackDate = effectivePlanDate
    ? new Date(effectivePlanDate).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });

  const effectiveCode = planCode || header?.ma_ke_hoach || '';
  const effectiveMaSo = header?.ma_so || '—';
  const effectiveLanBanHanh = header?.lan_ban_hanh || '01';
  const effectiveNgayLienLac = header?.ngay_lien_lac
    ? formatPlanDateWithDayOfWeek(header.ngay_lien_lac) || header.ngay_lien_lac
    : '';
  const effectiveDacTa = header?.dac_ta || '';
  const effectiveNote =
    planNote ||
    header?.ghi_chu ||
    header?.note ||
    header?.don_hang_ghi_chu ||
    header?.lenh_ghi_chu ||
    '';

  // 1. Chuẩn bị danh sách dòng
  const flattenedLines = useMemo(() => {
    const rawLines =
      lines && lines.length > 0 ? lines : planData?.lines && planData.lines.length > 0 ? planData.lines : [];
    if (rawLines.length > 0) {
      return expandWorkTaskLines(rawLines);
    }
    return [];
  }, [lines, planData]);

  // 2. Trích xuất danh sách ca (hàng), máy (cột), và các mục theo từng ô
  const { shiftRows, machineColumns, matrixMap, totalOrderCount, totalProductCount } = useMemo(() => {
    const shiftSet = new Set<string>();
    const machineSet = new Set<string>();
    const matrix = new Map<string, ProductionPlanMatrixOrderItem[]>();

    const makeKey = (shift: string, machine: string) => `${shift}::__::${machine}`;

    let orderCount = 0;
    let productCount = 0;

    // Map để đối chiếu các giá trị phân bổ Bắc / Trung / Nam / Ghi chú từ planData.rows (nếu có)
    const previewRowMap = new Map<string, any>();
    if (planData?.rows && Array.isArray(planData.rows)) {
      planData.rows.forEach((r: any) => {
        const orderKey = String(r.ma_don_hang || '').trim().toUpperCase();
        const prodKey = String(r.ma_sp || '').trim().toUpperCase();
        if (orderKey && prodKey) {
          previewRowMap.set(`${orderKey}__${prodKey}`, r);
        }
        if (r.san_pham_id) {
          previewRowMap.set(`ID__${r.san_pham_id}`, r);
        }
      });
    }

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
        const resolvedStaffNames = names.map(n => staffMap?.get(n) || n);

        const isWorkPlan = line.nguon === 'ke_hoach_cv';
        if (!isWorkPlan) orderCount++;

        const lineCode = String(line.code || '').trim().toUpperCase();

        // Danh sách sản phẩm của dòng
        const prods: ProductionPlanMatrixProductItem[] = (line.products || []).map(p => {
          productCount++;
          const pCode = (p.productCode || '').trim().toUpperCase();
          const matchedPreview =
            previewRowMap.get(`${lineCode}__${pCode}`) ||
            previewRowMap.get(`ID__${(p as any).productId || (p as any).san_pham_id}`);

          const qty = matchedPreview ? parseNum(matchedPreview.tong_sx) : parseNum(p.quantity);
          const totalKg = parseNum(p.tongKg);
          const bac = matchedPreview ? parseNum(matchedPreview.slsx_bac) : parseNum(p.bac);
          const trung = matchedPreview ? parseNum(matchedPreview.slsx_trung) : parseNum(p.trung);
          const nam = matchedPreview ? parseNum(matchedPreview.slsx_nam) : parseNum(p.nam);

          return {
            productCode: p.productCode || '',
            productName: p.productName || p.productCode || 'Sản phẩm',
            quantity: qty,
            unit: p.unit || matchedPreview?.don_vi || '',
            totalKg: totalKg > 0 ? totalKg : 0,
            bac,
            trung,
            nam,
            note: matchedPreview?.ghi_chu || p.note || ''
          };
        });

        // Nếu lệnh không có products array nhưng có thông tin sản phẩm cấp dòng
        if (prods.length === 0 && (line.productCode || line.productName)) {
          productCount++;
          const pCode = (line.productCode || '').trim().toUpperCase();
          const matchedPreview = previewRowMap.get(`${lineCode}__${pCode}`);

          prods.push({
            productCode: line.productCode || '',
            productName: line.productName || line.productCode || 'Sản phẩm',
            quantity: matchedPreview ? parseNum(matchedPreview.tong_sx) : parseNum((line as any).quantity),
            unit: (line as any).unit || matchedPreview?.don_vi || '',
            totalKg: 0,
            bac: matchedPreview ? parseNum(matchedPreview.slsx_bac) : 0,
            trung: matchedPreview ? parseNum(matchedPreview.slsx_trung) : 0,
            nam: matchedPreview ? parseNum(matchedPreview.slsx_nam) : 0,
            note: matchedPreview?.ghi_chu || ''
          });
        }

        const item: ProductionPlanMatrixOrderItem = {
          id: line.id || `line-${index}`,
          isWorkPlan,
          orderCode: !isWorkPlan ? (line.code || '') : '',
          workName: isWorkPlan ? (line.congViec || 'Công việc ngoài lệnh') : '',
          workTime: line.workTime || '',
          staffNames: resolvedStaffNames,
          products: prods,
          ptdmList: (line.danhSachPtdm || []).map(p => ({ ten_phieu: p.ten_phieu })),
          note: line.note || ''
        };

        const key = makeKey(shift, machine);
        const existing = matrix.get(key) || [];
        existing.push(item);
        matrix.set(key, existing);
      });
    } else if (planData && (planData.rows || planData.workLines)) {
      // Dữ liệu từ preview rows nếu không có lines
      const pRows = planData.rows || [];
      const wLines = planData.workLines || [];

      pRows.forEach((r: any, idx: number) => {
        orderCount++;
        productCount++;
        const shift = r.ca && r.ca !== '-' ? String(r.ca).trim() : '12C1';
        const rawMachine =
          r.may && r.may !== '-'
            ? String(r.may).trim()
            : r.khu_vuc && r.khu_vuc !== '-'
            ? String(r.khu_vuc).trim()
            : 'Máy Đặc 1';
        const machine = rawMachine || 'Máy Đặc 1';

        shiftSet.add(shift);
        machineSet.add(machine);

        const item: ProductionPlanMatrixOrderItem = {
          id: `preview-row-${idx}`,
          isWorkPlan: false,
          orderCode: r.ma_don_hang || '',
          workName: '',
          workTime: '',
          staffNames: [],
          products: [
            {
              productCode: r.ma_sp || '',
              productName: r.productName || r.ten_san_xuat || r.ten_sp || 'Sản phẩm',
              quantity: parseNum(r.tong_sx),
              unit: r.don_vi || '',
              totalKg: parseNum(r.tongTl),
              bac: parseNum(r.bac ?? r.slsx_bac),
              trung: parseNum(r.trung ?? r.slsx_trung),
              nam: parseNum(r.nam ?? r.slsx_nam),
              note: r.ghi_chu || ''
            }
          ],
          ptdmList: [],
          note: r.ghi_chu || ''
        };

        const key = makeKey(shift, machine);
        const existing = matrix.get(key) || [];
        existing.push(item);
        matrix.set(key, existing);
      });

      wLines.forEach((wl: any, idx: number) => {
        const shift = wl.ca && wl.ca !== '-' ? String(wl.ca).trim() : 'Chưa phân ca';
        const machine = wl.may && wl.may !== '-' ? String(wl.may).trim() : 'Khu vực khác';

        shiftSet.add(shift);
        machineSet.add(machine);

        const names = String(wl.nhan_su || '')
          .split(/[,;/]/)
          .map(n => n.trim())
          .filter(Boolean);
        const resolvedStaff = names.map(n => staffMap?.get(n) || n);

        const item: ProductionPlanMatrixOrderItem = {
          id: `preview-wl-${idx}`,
          isWorkPlan: true,
          orderCode: '',
          workName: wl.cong_viec || 'Công việc ngoài lệnh',
          workTime: wl.gio || '',
          staffNames: resolvedStaff,
          products: [],
          ptdmList: [],
          note: wl.ghi_chu || ''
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
      totalOrderCount: orderCount,
      totalProductCount: productCount
    };
  }, [flattenedLines, planData, machines, staffMap]);

  return (
    <div className="production-plan-print-sheet production-plan-matrix-sheet">
      <div className="production-plan-print-doc">
        {/* Header phiếu in */}
        <header className="border-b-2 border-zinc-900 pb-2 mb-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <img src={vietNhatLogoUrl} alt={PRINT_COMPANY_NAME} className="h-10 w-auto object-contain" />
              <div>
                <p className="text-[11px] font-black uppercase tracking-wide text-zinc-950">{PRINT_COMPANY_NAME}</p>
                <p className="text-[9.5px] font-semibold text-zinc-600">NHÀ MÁY SẢN XUẤT BAO BÌ &amp; TẤM NHỰA PHÚ THỌ</p>
              </div>
            </div>
            <div className="text-right text-[10px] leading-tight text-zinc-700">
              <div><strong>Biểu mẫu:</strong> BM-SX-01</div>
              <div><strong>Mã số:</strong> {effectiveMaSo} &nbsp;·&nbsp; <strong>Lần ban hành:</strong> {effectiveLanBanHanh}</div>
              {effectiveCode ? <div><strong>Số Kế hoạch:</strong> {effectiveCode}</div> : null}
              {effectiveNgayLienLac ? <div><strong>Ngày liên lạc:</strong> {effectiveNgayLienLac}</div> : null}
            </div>
          </div>
          <div className="text-center mt-1.5">
            <h1 className="text-base font-black uppercase tracking-wider text-zinc-950">
              LỊCH LÀM VIỆC THEO NGÀY CÁC TỔ
            </h1>
            <p className="text-xs font-bold text-zinc-800 mt-0.5">
              KẾ HOẠCH SẢN XUẤT · {formattedDate ? formattedDate : `Ngày: ${fallbackDate}`}
              <span className="text-zinc-500 font-medium ml-2">
                (Tổng {machineColumns.length} máy · {totalOrderCount} lệnh SX · {totalProductCount} sản phẩm)
              </span>
            </p>
          </div>
        </header>

        {/* Đặc tả kế hoạch nếu có */}
        {effectiveDacTa ? (
          <div className="mb-2 rounded border border-zinc-300 bg-zinc-50 px-2.5 py-1 text-[10.5px] text-zinc-800">
            <strong>Đặc tả:</strong> {effectiveDacTa}
          </div>
        ) : null}

        {/* Bảng ma trận kế hoạch sản xuất */}
        {machineColumns.length === 0 ? (
          <div className="border border-zinc-300 p-8 text-center text-xs text-zinc-500">
            Chưa có thông tin phân bổ máy hoặc ca làm việc trong kế hoạch này.
          </div>
        ) : (
          <table className="w-full border-collapse border border-zinc-800 text-[10px]">
            <thead>
              <tr className="bg-zinc-100 text-zinc-900">
                <th className="border border-zinc-800 px-2 py-1.5 text-center font-bold uppercase w-[80px]">
                  Khung giờ
                </th>
                <th className="border border-zinc-800 px-2 py-1.5 text-center font-bold uppercase w-[60px]">
                  Ca SX
                </th>
                {machineColumns.map(machine => (
                  <th
                    key={machine}
                    className="border border-zinc-800 px-2 py-1.5 text-center font-black uppercase text-zinc-950 min-w-[100px]"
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
                    <td className="border border-zinc-700 px-1.5 py-2 text-center font-mono font-bold text-[9.5px] whitespace-nowrap bg-zinc-50/60 align-middle">
                      {timeFrame}
                    </td>

                    {/* Cột 2: Ca SX */}
                    <td className="border border-zinc-700 px-1.5 py-2 text-center font-black text-[10.5px] bg-zinc-50/60 align-middle">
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
                            <div className="text-center text-zinc-300 font-light py-2">—</div>
                          ) : (
                            <div className="space-y-2">
                              {items.map((item, idx) => (
                                <div
                                  key={item.id || idx}
                                  className={idx > 0 ? 'border-t border-dashed border-zinc-300 pt-1.5' : ''}
                                >
                                  {/* Tiêu đề lệnh / công việc */}
                                  <div className="flex flex-wrap items-center gap-1">
                                    {item.isWorkPlan ? (
                                      <span className="inline-block rounded bg-amber-50 px-1.5 py-0.5 text-amber-950 font-bold border border-amber-300 text-[10px]">
                                        CV: {item.workName}
                                      </span>
                                    ) : (
                                      <span className="font-mono font-black text-indigo-950 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200 text-[10.5px]">
                                        {item.orderCode ? `LSX: ${item.orderCode}` : 'Lệnh SX'}
                                      </span>
                                    )}
                                    {item.workTime ? (
                                      <span className="text-[9px] text-zinc-500 font-mono">
                                        ({item.workTime})
                                      </span>
                                    ) : null}
                                  </div>

                                  {/* Nhân sự phụ trách */}
                                  {item.staffNames.length > 0 && (
                                    <div className="text-[9.5px] text-zinc-800 mt-0.5">
                                      <span className="text-zinc-500">Phụ trách:</span>{' '}
                                      <strong className="text-zinc-900">{item.staffNames.join(', ')}</strong>
                                    </div>
                                  )}

                                  {/* Danh sách sản phẩm của lệnh */}
                                  {item.products.length > 0 && (
                                    <div className="mt-1 space-y-1">
                                      {item.products.map((prod, pIdx) => {
                                        const hasRegional = prod.bac > 0 || prod.trung > 0 || prod.nam > 0;
                                        return (
                                          <div
                                            key={pIdx}
                                            className="bg-white rounded border border-zinc-200 p-1 text-left"
                                          >
                                            {/* Tên sản phẩm rõ ràng, không bị co hẹp */}
                                            <div className="font-bold text-zinc-950 text-[10.5px] leading-snug break-words">
                                              {prod.productName}
                                            </div>

                                            {/* Số lượng và trọng lượng */}
                                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[9.5px]">
                                              <span className="font-extrabold text-emerald-800">
                                                Tổng SX: {formatNumber(prod.quantity, 2)} {prod.unit || ''}
                                              </span>
                                              {hasRegional && (
                                                <span className="text-zinc-500">
                                                  (B:{formatNumber(prod.bac, 0)} T:{formatNumber(prod.trung, 0)} N:{formatNumber(prod.nam, 0)})
                                                </span>
                                              )}
                                              {prod.totalKg > 0 && (
                                                <span className="font-bold text-zinc-700">
                                                  · TL: {formatNumber(prod.totalKg, 2)} kg
                                                </span>
                                              )}
                                            </div>

                                            {prod.note ? (
                                              <div className="text-[9px] text-zinc-500 italic mt-0.5">
                                                {prod.note}
                                              </div>
                                            ) : null}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}

                                  {/* Phiếu PTĐM gắn kèm */}
                                  {item.ptdmList.length > 0 && (
                                    <div className="mt-1 text-[9px] font-bold text-emerald-800 flex items-center gap-1">
                                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
                                      <span className="truncate">
                                        PTĐM: {item.ptdmList.map(p => p.ten_phieu).join(', ')}
                                      </span>
                                    </div>
                                  )}

                                  {/* Ghi chú lệnh */}
                                  {item.note && (
                                    <div className="mt-0.5 text-[9px] text-zinc-600 italic leading-tight">
                                      Ghi chú: {item.note}
                                    </div>
                                  )}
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

        {/* Khung ghi chú chung & yêu cầu sản xuất nổi bật ở cuối (khung vàng) */}
        <div className="production-plan-matrix-note-box mt-2.5 rounded-lg border-2 border-amber-500 bg-amber-50 p-2.5 text-left text-amber-950 shadow-sm print:bg-amber-100 print:border-amber-500">
          <div className="text-[10px] font-black uppercase tracking-wider text-amber-950 flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-600 print:bg-amber-700 shrink-0" />
            <span>GHI CHÚ CHUNG &amp; YÊU CẦU SẢN XUẤT</span>
          </div>
          <p className="mt-1 text-[10px] font-semibold text-amber-950 leading-snug whitespace-pre-wrap">
            {effectiveNote?.trim()
              ? effectiveNote.trim()
              : 'Các tổ sản xuất thực hiện nghiêm ngặt theo kế hoạch phân bổ ca và máy. Đảm bảo an toàn lao động; kiểm tra vật tư, thông số kỹ thuật và vệ sinh máy trước khi vận hành. Bàn giao ca đúng giờ, ghi nhật ký đầy đủ. Mọi sự cố kỹ thuật hoặc chất lượng phải báo cáo ngay cho Quản đốc phân xưởng.'}
          </p>
        </div>

        {/* Khối chữ ký */}
        <div className="production-plan-matrix-signatures flex justify-between items-start mt-3 px-16 text-center text-xs">
          <div>
            <p className="font-bold">Người lập kế hoạch</p>
            <span className="text-[10px] italic block mt-0.5">(Ký, ghi rõ họ tên)</span>
          </div>
          <div>
            <p className="font-bold">Quản đốc phân xưởng / Phê duyệt</p>
            <span className="text-[10px] italic block mt-0.5">(Ký, ghi rõ họ tên)</span>
          </div>
        </div>
      </div>
    </div>
  );
}
