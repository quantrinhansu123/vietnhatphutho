import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import QRCode from 'qrcode';
import { formatNumber, formatMoney, formatPercent, parseMoneyInput, parsePercentInput, sanitizeMoneyInput } from '../../utils';
import { truncateTo4Decimals } from '../../utils/weightTruncate';
import { useTabAccess } from '../../app/useTabAccess';
import { BackButton } from '../../components/layout/NavButtons';
import { RowActionsMenu } from '../../components/shared/table';
import { PRINT_COMPANY_NAME, vietNhatLogoUrl } from '../../components/layout/constants';
import { pickText, fileToDataUrl, uploadImage, formatCell } from '../_shared/recordHelpers';
import { filterMachinesByScope, machineInScope, useMyMachineScope } from '../_shared/machineScope';
import { SearchableSelect, SimpleSelect } from '../../components/shared/SearchableSelect';
import SearchableMultiSelect from '../../components/SearchableMultiSelect';
import { SearchableProductCodeField } from '../../components/shared/SearchableProductCodeField';
import { NvlGroupCode } from '../../components/NvlGroupCode';
import ProductionPlanNvlPrintSheet, { type ProductionPlanNvlPrintShiftGroup } from '../../components/ProductionPlanNvlPrintSheet';
import { RepeatableLineRow, RepeatableLinesBlock } from '../../components/RepeatableLinesBlock';
import {
  loadProductionPlanRelatedReports,
  ProductionPlanRelatedPrintContent,
  collectProductionPlanOrderRefs,
  resolveCustomerOrdersForPrint,
  type ProductionPlanRelatedReports
} from './relatedReportsPrint';
import {
  aggregateSoTronDoneQty,
  defaultPtdmApplyQtys,
  formatPlanPtdmAttachedAtVn,
  loadAggregatedPlanMaterialsFromPtdm,
  parsePlanPtdmList,
  parseSoTronQtyHints,
  plannedProductWeightKg,
  remainingPlanQty,
  scaleMaterialsFromPtdmChiTiet,
  type PlanPtdmRef,
  type PlanPrintMaterialRow,
  type SoTronProductQtyHint
} from './ptdmPlanHelpers';
import OrderPrintSheet from '../../components/OrderPrintSheet';
import { getProductionShiftOptions, normalizeShiftSettings, shiftNamesMatch, shiftIsoDateByDays, type ShiftOption } from '../../utils/shiftSettings';
import { isExternalStaffCode, resolveScheduleStaffName } from '../../utils/externalStaff';
import { STORAGE_WAREHOUSE_SLIP_DRAFT_KEY } from '../_shared/storageKeys';
import type { WarehouseSlipPrefillDraft } from '../phieu-xuat-nhap-kho';
import { STANDARD_SHIFTS } from '../../types';
import { ControlBoardShiftSummaryPrintBatch } from '../../components/ControlBoardShiftSummaryPrintSheet';
import { buildControlBoardShiftSummary, type ControlBoardShiftSummaryRow } from '../../utils/controlBoardShiftSummary';
import { ProductionPlanPrintPreviewModal, splitProductNameAndNote } from './PrintPreviewModal';
import { PtdmDetailModal } from './PtdmDetailModal';
import SapXepLichLamViecPanel from '../sap-xep-lich-lam-viec';
import { ScheduleAllocationView as WorkAllocationView } from './ScheduleAllocationView';
import type { WorkerAssignment } from './AssignWorkerModal';
import type { MachineWorkEdit } from './EditMachineWorkModal';
import { MaterialsView } from './MaterialsView';
import { getAvailablePlanStaffIds, loadSavedPlanStaffAssignments, type StaffAssignmentLine } from './staffOptions';
import { normalizeWorkTasks, workTasksForLine, workTaskSummary, expandWorkTaskLines, type PlanWorkTask } from './workTasks';
import { StaffAssignmentPrintSheet, type StaffAssignmentRow } from './StaffAssignmentPrintSheet';
export { StaffAssignmentPrintSheet, type StaffAssignmentRow };
import { ProductionPlanMatrixPrintSheet, type ProductionPlanMatrixLine } from './ProductionPlanMatrixPrintSheet';
export { ProductionPlanMatrixPrintSheet, type ProductionPlanMatrixLine };
import { ProductionPlanNoteCell } from './planNoteHelpers';
import { ProductionPlanNotesTab } from './ProductionPlanNotesTab';
import { VnCalendarPicker, parseDateStr } from '../so-che-do-may';
import { isPhongBanSanXuat } from '../nhan-su/phongBanSanXuat';
import { TimePickerInput } from './TimePickerInput';
import { waitForPrintImagesReady } from '../../utils/printReady';
import {
  normalizeProducts,
  findProductByCode,
  normalizeProductCodeKey,
  parseProductSpecNumber,
  resolveProductMaterialBaseKg
} from '../san-pham';
import type { ProductRow, ProductNplItem } from '../san-pham/types';
import { roundNplNumber } from '../san-pham/types';
import {
  conversionRatesForEntry,
  productionEntryConversionValue,
  scaleProductionEntryQuantity,
  setManualEntryConversionValue,
  type ProductionConversionRates
} from './entryConversion';
import { normalizeMaterialsInventory, parseInventoryNumber, type MaterialRow } from '../kho-nvl';
import {
  parseOrderProductsFromRecord,
  summarizeOrderProducts,
  getOrderProductLines,
  formatOrderProductsSummary,
  buildOrderGeneralNotesText,
  type OrderRow
} from '../_shared/orderRecordHelpers';
import {
  expandMergedProductionProducts,
  expandProductionOrderProductLines,
  formatProductionNameWithLength,
  buildOrderProductionName,
  stripTrailingDuplicateCutAfterTem,
  splitProductionProductCodes,
  splitProductionProductNames,
  splitProductionFieldValues,
  isUuidLike,
  resolveActualProductCode,
  type OrderProductLine
} from '../_shared/productionProductHelpers';
import {
  findMachineByRef,
  machineSelectValue,
  normalizeMachines,
  renderMachineSelect,
  resolveMachineDisplayValue,
  type MachineRow
} from '../danh-sach-may';
import { normalizeOrders } from '../don-hang';
import { parseProductionOrderFilterDate, splitProductionOrderStaffNames } from '../cai-dat-thoi-gian';
import {
  orderFieldClass,
  calculateOrderConversion,
  conversionSupportsUnit,
  allowedOrderUnits,
  isRetailCutOrderType,
  type OrderProductConversion
} from '../_shared/orderHelpers';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpFromLine,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  ClipboardList,
  Eye,
  GripVertical,
  Loader2,
  Plus,
  Pencil,
  Printer,
  QrCode,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Users,
  X
} from 'lucide-react';

export {
  expandMergedProductionProducts,
  expandProductionOrderProductLines,
  splitProductionProductCodes,
  splitProductionProductNames,
  splitProductionFieldValues,
  isUuidLike,
  resolveActualProductCode
} from '../_shared/productionProductHelpers';

export type AssignedPersonnel = {
  id: string;
  role: string;
  ma_nhan_su: string;
  ngay_lam_viec: string;
  thoi_gian_bat_dau: string;
  thoi_gian_ket_thuc: string;
  ca_lam_viec?: string;
  removable: boolean;
};

export interface ProductionOrderRow {
  id: string;
  code: string;
  name: string;
  ngay_bat_dau?: string;
  ngay_gio_bat_dau?: string;
  ngay_gio_ket_thuc?: string;
  productCode: string;
  productName: string;
  productionName: string;
  quyCachMDai?: number | string;
  quantity: string;
  unit: string;
  products: OrderProductLine[];
  status: string;
  requiresMixingRatio?: boolean;
  customer: string;
  orderRef: string;
  startDate: string;
  endDate: string;
  createdAt: string;
  machine: string;
  shift: string;
  staff: string;
  shiftLead: string;
  mainStaff: string;
  assistantStaff: string;
  traineeStaff: string;
  note: string;
  position: string;
  priority: number;
  personnel: AssignedPersonnel[];
}

export const DEFAULT_PERSONNEL_ROLE_LABELS = ['Trưởng ca', 'Nhân sự chính', 'Thợ phụ', 'Học việc'];

export function createDefaultPersonnelList(): AssignedPersonnel[] {
  return DEFAULT_PERSONNEL_ROLE_LABELS.map((role, index) => ({
    id: `role-${index}`,
    role,
    ma_nhan_su: '',
    ngay_lam_viec: '',
    thoi_gian_bat_dau: '',
    thoi_gian_ket_thuc: '',
    removable: false
  }));
}

export function resolveProductionOrderMachine(row: ProductionOrderRow, machines: MachineRow[] = []): string {
  const machineRef = row.machine !== '-' ? row.machine : row.position !== '-' ? row.position : '';
  return resolveMachineDisplayValue(machineRef, machines) || machineRef || '-';
}

export function compareProductionOrderPriority(a: ProductionOrderRow, b: ProductionOrderRow): number {
  const priorityA = a.priority > 0 ? a.priority : Number.MAX_SAFE_INTEGER;
  const priorityB = b.priority > 0 ? b.priority : Number.MAX_SAFE_INTEGER;
  if (priorityA !== priorityB) return priorityA - priorityB;

  const idA = Number(a.id);
  const idB = Number(b.id);
  if (Number.isFinite(idA) && Number.isFinite(idB) && idA !== idB) {
    return idB - idA;
  }

  return `${b.startDate} ${b.code}`.localeCompare(`${a.startDate} ${a.code}`, 'vi');
}

export function isActiveProductionPlanOrder(row: Pick<ProductionOrderRow, 'status'>) {
  const status = String(row.status || '').trim().toLocaleLowerCase('vi').replace(/\s+/g, ' ');
  return status === 'chờ sx' || status === 'chờ sản xuất' || status === 'cho sx' || status === 'cho san xuat';
}

export type ProductionPlanLine = {
  id: string;
  nguon?: 'lenh_sx' | 'ke_hoach_cv';
  congViec?: string;
  workTasks?: PlanWorkTask[];
  workTime?: string;
  code: string;
  name: string;
  productCode: string;
  productName: string;
  quantity: string;
  unit: string;
  products: OrderProductLine[];
  status: string;
  orderRef: string;
  position: string;
  staff: string;
  shift: string;
  priority: number;
  note: string;
  /** Lịch sử PTĐM gắn vào dòng lệnh trong ngày. */
  danhSachPtdm: PlanPtdmRef[];
};

function getPlanProductWeightKg(product: OrderProductLine, quantity: number): number {
  return plannedProductWeightKg({
    ...product,
    totalKg: product.tongKg,
    orderQuantity: product.soLuongLenh
  }, quantity);
}

function sumPlannedProduction(lines: ReadonlyArray<Pick<ProductionPlanLine, 'nguon' | 'products'>>) {
  const totals = { sheets: 0, rolls: 0, weightKg: 0, missingWeightCount: 0 };
  for (const line of lines) {
    if (line.nguon === 'ke_hoach_cv') continue;
    for (const product of line.products) {
      const quantity = parseProductionOrderQuantity(product.quantity);
      if (quantity <= 0) continue;
      if (/tấm/i.test(product.unit || '')) totals.sheets += quantity;
      if (/cuộn/i.test(product.unit || '')) totals.rolls += quantity;
      const kg = getPlanProductWeightKg(product, quantity);
      if (kg <= 0) totals.missingWeightCount += 1;
      else totals.weightKg += kg;
    }
  }
  return totals;
}

function PlannedProductionTotals({ totals }: { totals: ReturnType<typeof sumPlannedProduction> }) {
  return (
    <section aria-label="Tổng sản lượng kế hoạch" className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-zinc-900">
      <h3 className="text-xs font-black uppercase tracking-wide">Tổng theo kế hoạch ngày</h3>
      <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-3">
        <div><dt className="text-xs font-semibold">Tổng tấm</dt><dd className="font-bold tabular-nums">{formatNumber(totals.sheets, 2)} tấm</dd></div>
        <div><dt className="text-xs font-semibold">Tổng cuộn</dt><dd className="font-bold tabular-nums">{formatNumber(totals.rolls, 2)} cuộn</dd></div>
        <div>
          <dt className="text-xs font-semibold">{totals.missingWeightCount ? 'Trọng lượng đã tính' : 'Tổng trọng lượng'}</dt>
          <dd className="font-bold tabular-nums">{formatNumber(totals.weightKg, 2)} kg</dd>
        </div>
      </dl>
      {totals.missingWeightCount > 0 && (
        <p className="mt-2 text-xs font-semibold text-amber-900">Chưa tính trọng lượng của {totals.missingWeightCount} dòng sản phẩm thiếu quy đổi sang kg.</p>
      )}
    </section>
  );
}

export function getProductionOrderProductLines(row: Pick<ProductionOrderRow, 'products' | 'productCode' | 'productName' | 'quantity' | 'unit'>): OrderProductLine[] {
  if (row.products.length > 0) {
    return expandProductionOrderProductLines(row.products);
  }
  if (!row.productCode && !row.productName) return [];
  return expandMergedProductionProducts(
    row.productCode,
    row.productName,
    row.unit,
    row.quantity
  );
}

export function getProductionPlanProductCodes(
  line: Pick<ProductionPlanLine, 'products' | 'productCode' | 'productName' | 'quantity' | 'unit'>
) {
  return getProductionOrderProductLines(line)
    .map(product => product.productCode.trim())
    .filter(code => code && code !== '-');
}

export function formatProductionPlanProductCodes(
  line: Pick<ProductionPlanLine, 'products' | 'productCode' | 'productName' | 'quantity' | 'unit'>
) {
  const codes = getProductionPlanProductCodes(line);
  return codes.length > 0 ? codes.join(', ') : '-';
}

export function getProductionPlanLineMaterialKeys(line: ProductionPlanLine): string[] {
  if (line.products.length > 1) {
    return line.products.map(product => `${line.id}__${product.productCode}`);
  }
  return [line.id];
}

export function getProductionPlanLineMaterials(
  line: ProductionPlanLine,
  materialsByLine: Record<string, ProductionOrderMaterialLine[]>
): ProductionOrderMaterialLine[] {
  const merged = new Map<string, ProductionOrderMaterialLine>();

  getProductionPlanLineMaterialKeys(line).forEach(key => {
    (materialsByLine[key] ?? []).forEach(material => {
      const mergeKey = `${normalizeProductCodeKey(material.code)}__${material.unit || '-'}`;
      const existing = merged.get(mergeKey);
      if (existing) {
        existing.proposedQuantity = roundNplNumber(existing.proposedQuantity + material.proposedQuantity);
      } else {
        merged.set(mergeKey, { ...material });
      }
    });
  });

  return [...merged.values()];
}

export function formatProductionOrderProductsSummary(
  row: Pick<ProductionOrderRow, 'products' | 'productCode' | 'productName' | 'quantity' | 'unit'>,
  catalogProducts?: Array<{ id: string; code?: string; ma_sp?: string }>
) {
  const products = getProductionOrderProductLines(row);
  if (products.length === 0) return '-';
  if (products.length === 1) {
    const product = products[0];
    const code = resolveActualProductCode(product.productCode, product.productId, catalogProducts) || product.productCode || '-';
    const name = formatProductionNameWithLength(product.productionName || product.productName, product.quyCachMDai, {
      productionName: product.productionName
    });
    return `${code} · ${name} · ${product.quantity}${product.unit && product.unit !== '-' ? ` ${product.unit}` : ''}`;
  }
  return products
    .map(product => {
      const code = resolveActualProductCode(product.productCode, product.productId, catalogProducts) || product.productCode || '-';
      const name = formatProductionNameWithLength(product.productionName || product.productName, product.quyCachMDai, {
        productionName: product.productionName
      });
      return `${code} (${name}) (${product.quantity}${product.unit && product.unit !== '-' ? ` ${product.unit}` : ''})`;
    })
    .join(' | ');
}

export function productionOrderToPlanLine(
  row: ProductionOrderRow,
  priority: number,
  machines: MachineRow[] = []
): ProductionPlanLine {
  const products = getProductionOrderProductLines(row).map(product => ({
    ...product,
    quantity: String(
      parseProductionOrderQuantity(String(product.soLuongBac || '')) +
      parseProductionOrderQuantity(String(product.soLuongTrung || '')) +
      parseProductionOrderQuantity(String(product.soLuongNam || ''))
    ),
    soLuongLenh: product.soLuongLenh || product.quantity,
    soLuongDaSx: product.soLuongDaSx || '0'
  }));
  const primaryProduct = products[0];

  return {
    id: row.id,
    nguon: 'lenh_sx',
    code: row.code,
    name: row.name,
    productCode: primaryProduct?.productCode ?? row.productCode,
    productName: primaryProduct?.productName ?? row.productName,
    quantity: primaryProduct?.quantity ?? row.quantity,
    unit: primaryProduct?.unit ?? row.unit,
    products,
    status: row.status,
    orderRef: row.orderRef,
    position: resolveProductionOrderMachine(row, machines),
    staff: row.staff,
    danhSachPtdm: [],
    shift: row.shift,
    priority,
    note: row.note
  };
}

export function buildInitialProductionPlanLines(
  productionOrders: ProductionOrderRow[],
  machines: MachineRow[] = []
): ProductionPlanLine[] {
  return productionOrders
    .filter(isActiveProductionPlanOrder)
    .map((row, index) => productionOrderToPlanLine(row, index + 1, machines));
}

const planProductKey = (product: OrderProductLine) =>
  `${String(product.productCode || '').trim().toLowerCase()}|${String(product.orderRef || '').trim().toLowerCase()}`;

/**
 * Sửa kế hoạch đã lưu: giữ SP/SL đã lưu, đồng thời liệt kê lại các SP khác của lệnh gốc
 * (đã bỏ chọn lúc lưu) để người dùng có thể chọn lại.
 */
export function mergeSavedPlanProducts(
  sourceProducts: OrderProductLine[],
  savedProducts: OrderProductLine[]
): OrderProductLine[] {
  if (savedProducts.length === 0) return sourceProducts;
  const unused = savedProducts.map((product, index) => ({ product, index }));
  const take = (key: string) => {
    const at = unused.findIndex(item => planProductKey(item.product) === key);
    return at >= 0 ? unused.splice(at, 1)[0].product : null;
  };
  const merged = sourceProducts.map(source => take(planProductKey(source)) ?? source);
  return [...merged, ...unused.map(item => item.product)];
}

/** Khóa `${lineId}:${productIndex}` của các SP trong lệnh mà bản đã lưu không chọn. */
export function computeExcludedPlanProductKeys(
  savedLines: ProductionPlanLine[],
  mergedLines: ProductionPlanLine[]
): Set<string> {
  const excluded = new Set<string>();
  const savedById = new Map(savedLines.map(line => [line.id, line]));
  for (const line of mergedLines) {
    if (line.nguon === 'ke_hoach_cv') continue;
    const saved = savedById.get(line.id);
    if (!saved || saved.products.length === 0) continue;
    const savedKeys = new Map<string, number>();
    saved.products.forEach(product => {
      const key = planProductKey(product);
      savedKeys.set(key, (savedKeys.get(key) || 0) + 1);
    });
    line.products.forEach((product, index) => {
      const key = planProductKey(product);
      const left = savedKeys.get(key) || 0;
      if (left > 0) savedKeys.set(key, left - 1);
      else excluded.add(`${line.id}:${index}`);
    });
  }
  return excluded;
}

export function buildUpdateProductionPlanLines(
  savedLines: ProductionPlanLine[],
  productionOrders: ProductionOrderRow[],
  machines: MachineRow[] = []
): ProductionPlanLine[] {
  const savedById = new Map(savedLines.map(line => [line.id, line]));
  const sourceIds = new Set(productionOrders.map(row => row.id));
  const sourceLines = productionOrders.map((row, index) => {
    const line = productionOrderToPlanLine(row, index + 1, machines);
    const savedLine = savedById.get(row.id);
    if (!savedLine) return line;
    return {
      ...line,
      note: savedLine.note,
      danhSachPtdm: savedLine.danhSachPtdm || [],
      products: mergeSavedPlanProducts(line.products, savedLine.products),
      quantity: savedLine.quantity || line.quantity
    };
  });
  const missingSavedLines = savedLines
    .filter(line => !sourceIds.has(line.id))
    .map(line => ({ ...line, priority: sourceLines.length + 1, danhSachPtdm: line.danhSachPtdm || [] }));

  return [...sourceLines, ...missingSavedLines]
    .map((line, index) => ({ ...line, priority: index + 1, danhSachPtdm: line.danhSachPtdm || [] }));
}

export function enrichProductionPlanLines(
  planLines: ProductionPlanLine[],
  productionOrders: ProductionOrderRow[],
  machines: MachineRow[] = []
): ProductionPlanLine[] {
  const sourceById = new Map(productionOrders.map(row => [row.id, row]));

  return planLines.map(line => {
    // Không enrich đè dòng kế hoạch CV — giữ nguyên workTasks / giờ / ghi chú đã sửa.
    if (line.nguon === 'ke_hoach_cv') return { ...line, danhSachPtdm: line.danhSachPtdm || [] };
    const source = sourceById.get(line.id);
    if (!source) return { ...line, danhSachPtdm: line.danhSachPtdm || [] };

    const base = productionOrderToPlanLine(source, line.priority, machines);
    return {
      ...base,
      staff: line.staff,
      note: line.note,
      danhSachPtdm: line.danhSachPtdm || [],
      products: line.products.length > 0 ? line.products : base.products,
      quantity: line.quantity || base.quantity
    };
  });
}

export type ProductionPlanPrintGroup = {
  machine: string;
  lines: ProductionPlanLine[];
};

export function buildProductionPlanPrintGroups(lines: ProductionPlanLine[]): ProductionPlanPrintGroup[] {
  const map = new Map<string, ProductionPlanLine[]>();

  lines.forEach(line => {
    const machine = line.position.trim() || 'Chưa gán máy';
    if (!map.has(machine)) map.set(machine, []);
    map.get(machine)!.push(line);
  });

  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'vi'))
    .map(([machine, groupLines]) => ({
      machine,
      lines: [...groupLines].sort((a, b) => a.priority - b.priority)
    }));
}

export type ProductionPlanPrintRow = {
  stt: number;
  line: ProductionPlanLine;
  machine: string;
  machineRowSpan: number;
};

export function buildProductionPlanPrintRows(lines: ProductionPlanLine[]): ProductionPlanPrintRow[] {
  const groups = buildProductionPlanPrintGroups(lines);
  const rows: ProductionPlanPrintRow[] = [];

  groups.forEach(group => {
    group.lines.forEach((line, index) => {
      rows.push({
        stt: rows.length + 1,
        line,
        machine: group.machine,
        machineRowSpan: index === 0 ? group.lines.length : 0
      });
    });
  });

  return rows;
}

function formatProductionPlanPrintDate(value: string) {
  if (!value) {
    return new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }
  const [year, month, day] = value.split('-');
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
}

export function ProductionPlanPrintSheet({
  lines,
  materialsByLine,
  planDate = '',
  planNote = '',
  planCode = '',
  staffMap,
  machines
}: {
  lines: ProductionPlanLine[];
  materialsByLine?: Record<string, ProductionOrderMaterialLine[]>;
  planDate?: string;
  planNote?: string;
  planCode?: string;
  staffMap?: Map<string, string>;
  machines?: Array<{ id?: string; code?: string; name: string }>;
}) {
  return (
    <ProductionPlanMatrixPrintSheet
      lines={lines}
      planDate={planDate}
      planNote={planNote}
      planCode={planCode}
      staffMap={staffMap}
      machines={machines}
    />
  );
}

type StaffAssignmentRow = {
  key: string;
  staff: string;
  shift: string;
  machine: string;
  order: string;
};

type ProductionPlanFormSnapshot = {
  planLines: ProductionPlanLine[];
  selectedLineIds: string[];
  planDate: string;
  planHeaderNote: string;
  selectedRelatedShifts: string[];
};

function cloneProductionPlanLines(lines: ProductionPlanLine[]): ProductionPlanLine[] {
  return lines.map(line => ({
    ...line,
    ...(line.workTasks ? { workTasks: line.workTasks.map(task => ({ ...task })) } : {}),
    danhSachPtdm: (line.danhSachPtdm || []).map(item => ({
      ...item,
      so_luong_ap_dung_theo_sp: item.so_luong_ap_dung_theo_sp.map(q => ({ ...q }))
    })),
    products: line.products.map(product => ({ ...product }))
  }));
}

function productionPlanSnapshotSignature(snapshot: ProductionPlanFormSnapshot): string {
  return JSON.stringify({
    ...snapshot,
    selectedLineIds: [...snapshot.selectedLineIds].sort(),
    selectedRelatedShifts: [...snapshot.selectedRelatedShifts].sort()
  });
}

async function loadProductionPlanMaterials(
  lines: ProductionPlanLine[]
): Promise<Record<string, ProductionOrderMaterialLine[]>> {
  const ptdmIds = [
    ...new Set(
      lines.filter(line => line.nguon !== 'ke_hoach_cv').flatMap(line => (line.danhSachPtdm || []).map(item => item.dinh_muc_id).filter(Boolean))
    )
  ];
  const ptdmById = new Map<string, { chi_tiet?: unknown; ten_phieu?: string }>();
  if (ptdmIds.length > 0) {
    const res = await fetch(`/api/bang-tron-vat-tu-dinh-muc?ids=${encodeURIComponent(ptdmIds.join(','))}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Không thể tải phiếu PTĐM để in NVL.');
    }
    const items = Array.isArray(data?.records)
      ? data.records
      : Array.isArray(data?.items)
        ? data.items
        : Array.isArray(data)
          ? data
          : [];
    items.forEach((item: Record<string, unknown>) => {
      const id = String(item.id || '').trim();
      if (id && ptdmIds.includes(id)) {
        ptdmById.set(id, { chi_tiet: item.chi_tiet, ten_phieu: String(item.ten_phieu || '') });
      }
    });
    const missingPtdmIds = ptdmIds.filter(id => !ptdmById.has(id));
    if (missingPtdmIds.length > 0) {
      throw new Error(`Không tìm thấy ${missingPtdmIds.length} phiếu PTĐM đã gắn. Kiểm tra lại dữ liệu PTĐM.`);
    }
  }

  const entries = await Promise.all(
    lines.filter(line => line.nguon !== 'ke_hoach_cv').flatMap(line => {
      const products =
        line.products.length > 0
          ? line.products
          : [
              {
                productCode: line.productCode,
                productName: line.productName,
                unit: line.unit,
                quantity: line.quantity
              }
            ];

      return products.map(async product => {
        const materialKey = products.length > 1 ? `${line.id}__${product.productCode}` : line.id;
        const ptdmList = line.danhSachPtdm || [];
        if (ptdmList.length > 0) {
          const merged = new Map<string, ProductionOrderMaterialLine>();
          ptdmList.forEach(ptdm => {
            const applyQty =
              ptdm.so_luong_ap_dung_theo_sp.find(
                q =>
                  (product.productId && q.san_pham_id && q.san_pham_id === product.productId) ||
                  normalizeProductCodeKey(q.ma_sp) === normalizeProductCodeKey(product.productCode)
              )?.so_luong_ap_dung ??
              remainingPlanQty(
                parseProductionOrderQuantity(product.quantity),
                parseProductionOrderQuantity(product.soLuongDaSx || '0')
              );
            const applyWeightKg = plannedProductWeightKg(product, applyQty);
            const chiTiet = ptdmById.get(ptdm.dinh_muc_id)?.chi_tiet;
            scaleMaterialsFromPtdmChiTiet(chiTiet, applyWeightKg, product.productId, product.productCode).forEach(material => {
              const key = `${normalizeProductCodeKey(material.code)}__${material.unit || '-'}`;
              const existing = merged.get(key);
              if (existing) {
                existing.proposedQuantity = roundNplNumber(existing.proposedQuantity + material.proposedQuantity);
                if (existing.weightKg != null || material.weightKg != null) {
                  existing.weightKg = roundNplNumber((existing.weightKg || 0) + (material.weightKg || 0));
                }
              } else {
                merged.set(key, { ...material });
              }
            });
          });
          if (merged.size > 0) {
            return [materialKey, [...merged.values()]] as const;
          }
        }

        const { items, product: catalogProduct } = await fetchProductPrintData(product.productCode);
        const orderQuantity = parseProductionOrderQuantity(product.quantity);
        return [materialKey, buildProductionOrderMaterialProposal(orderQuantity, items, catalogProduct)] as const;
      });
    })
  );

  return Object.fromEntries(entries);
}

export type ProductionPlanMaterialAccountingDetail = {
  lineId: string;
  orderCode: string;
  productName: string;
  orderQuantity: string;
  proposedQuantity: number;
  normLabel: string;
  shift: string;
};

export type ProductionPlanMaterialAccountingLine = {
  code: string;
  name: string;
  unit: string;
  totalQuantity: number;
  details: ProductionPlanMaterialAccountingDetail[];
};

export type ProductionPlanMaterialAccountingShiftGroup = {
  shift: string;
  orderCount: number;
  lines: ProductionPlanMaterialAccountingLine[];
};

export type ProductionPlanWarehouseExportLine = {
  code: string;
  name: string;
  unit: string;
  quotaQuantity: number;
  suggestedQuantity: number;
  actualQuantity: number;
};

export function normalizeProductionPlanShift(shift: string) {
  const trimmed = String(shift || '').trim();
  return trimmed && trimmed !== '-' ? trimmed : 'Chưa phân ca';
}

export function productionPlanAccountingKey(
  shift: string,
  material: Pick<ProductionPlanMaterialAccountingLine, 'code' | 'unit'>
) {
  return `${normalizeProductionPlanShift(shift)}__${normalizeProductCodeKey(material.code)}__${material.unit || '-'}`;
}

export function buildInventoryTotalKgMap(materials: MaterialRow[]) {
  const map = new Map<string, number>();

  materials.forEach(material => {
    const totalKg = parseInventoryNumber(material.totalWeight);
    if (!material.code || totalKg === null || totalKg <= 0) return;
    map.set(normalizeProductCodeKey(material.code), totalKg);
  });

  return map;
}

export function lookupInventoryTotalKg(code: string, inventoryTotalKgByCode: Map<string, number>) {
  return inventoryTotalKgByCode.get(normalizeProductCodeKey(code)) ?? null;
}

export function suggestProductionPlanPackageQuantity(totalNorm: number, totalKg: number | null) {
  if (totalKg === null || totalKg <= 0 || !Number.isFinite(totalNorm) || totalNorm <= 0) return '';
  return String(roundNplNumber(totalNorm / totalKg));
}

export function calcProductionPlanExpectedWeight(packageQuantity: number, totalKg: number | null) {
  if (totalKg === null || totalKg <= 0 || !Number.isFinite(packageQuantity) || packageQuantity < 0) return '';
  return String(roundNplNumber(packageQuantity * totalKg));
}

export function resolveProductionPlanLineForMaterialKey(
  scopedLines: ProductionPlanLine[],
  materialKey: string
): { line: ProductionPlanLine; product: OrderProductLine } | null {
  const directLine = scopedLines.find(line => line.id === materialKey);
  if (directLine) {
    const products =
      directLine.products.length > 0
        ? directLine.products
        : [
            {
              productCode: directLine.productCode,
              productName: directLine.productName,
              unit: directLine.unit,
              quantity: directLine.quantity
            }
          ];
    return { line: directLine, product: products[0] };
  }

  const separatorIndex = materialKey.indexOf('__');
  if (separatorIndex <= 0) return null;

  const orderId = materialKey.slice(0, separatorIndex);
  const productCode = materialKey.slice(separatorIndex + 2);
  const line = scopedLines.find(item => item.id === orderId);
  if (!line) return null;

  const products =
    line.products.length > 0
      ? line.products
      : [
          {
            productCode: line.productCode,
            productName: line.productName,
            unit: line.unit,
            quantity: line.quantity
          }
        ];
  const product =
    products.find(item => item.productCode === productCode) ??
    ({
      productCode,
      productName: productCode,
      unit: line.unit,
      quantity: line.quantity
    } as OrderProductLine);

  return { line, product };
}

export function buildProductionPlanMaterialAccountingForLines(
  scopedLines: ProductionPlanLine[],
  materialsByLine: Record<string, ProductionOrderMaterialLine[]>
): ProductionPlanMaterialAccountingLine[] {
  const scopedLineIds = new Set(scopedLines.map(line => line.id));
  const map = new Map<string, ProductionPlanMaterialAccountingLine>();

  Object.entries(materialsByLine).forEach(([materialKey, materials]) => {
    const parentId = materialKey.includes('__') ? materialKey.slice(0, materialKey.indexOf('__')) : materialKey;
    if (!scopedLineIds.has(parentId)) return;

    const resolved = resolveProductionPlanLineForMaterialKey(scopedLines, materialKey);
    if (!resolved) return;

    const { line, product } = resolved;

    materials.forEach(material => {
      const code = material.code || '-';
      const unit = material.unit || '-';
      const key = `${normalizeProductCodeKey(code)}__${unit}`;
      const existing =
        map.get(key) ??
        {
          code,
          name: material.name || code,
          unit,
          totalQuantity: 0,
          details: []
        };

      existing.totalQuantity = roundNplNumber(existing.totalQuantity + material.proposedQuantity);
      existing.details.push({
        lineId: materialKey,
        orderCode: line.code || '-',
        productName: product.productName || product.productCode || '-',
        orderQuantity:
          product.quantity || product.unit
            ? `${product.quantity || '-'}${product.unit && product.unit !== '-' ? ` ${product.unit}` : ''}`
            : '-',
        proposedQuantity: material.proposedQuantity,
        normLabel: material.normLabel,
        shift: normalizeProductionPlanShift(line.shift)
      });
      map.set(key, existing);
    });
  });

  return [...map.values()].sort((a, b) => a.code.localeCompare(b.code, 'vi'));
}

export function buildProductionPlanMaterialAccountingByShift(
  lines: ProductionPlanLine[],
  materialsByLine: Record<string, ProductionOrderMaterialLine[]>
): ProductionPlanMaterialAccountingShiftGroup[] {
  const shifts = [...new Set(lines.map(line => normalizeProductionPlanShift(line.shift)))].sort((a, b) =>
    a.localeCompare(b, 'vi', { numeric: true })
  );

  return shifts.map(shift => {
    const scopedLines = lines.filter(line => normalizeProductionPlanShift(line.shift) === shift);
    return {
      shift,
      orderCount: scopedLines.length,
      lines: buildProductionPlanMaterialAccountingForLines(scopedLines, materialsByLine)
    };
  });
}

export function buildProductionPlanMaterialAccounting(
  lines: ProductionPlanLine[],
  materialsByLine: Record<string, ProductionOrderMaterialLine[]>
): ProductionPlanMaterialAccountingLine[] {
  return buildProductionPlanMaterialAccountingForLines(lines, materialsByLine);
}

export function buildProductionPlanNvlPrintGroups(
  lines: ProductionPlanLine[],
  materialsByLine: Record<string, ProductionOrderMaterialLine[]>
): ProductionPlanNvlPrintShiftGroup[] {
  const productionLines = lines.filter(line => line.nguon !== 'ke_hoach_cv');
  return buildProductionPlanMaterialAccountingByShift(productionLines, materialsByLine).map(group => ({
    shift: group.shift,
    orderCount: group.orderCount,
    orderCodes: [
      ...new Set(
        productionLines
          .filter(line => normalizeProductionPlanShift(line.shift) === group.shift)
          .map(line => line.code)
          .filter(code => code && code !== '-')
      )
    ],
    lines: group.lines.map(line => ({
      code: line.code,
      name: line.name,
      unit: line.unit,
      totalQuantity: line.totalQuantity
    }))
  }));
}

export function ProductionPlanMaterialAccountingModal({
  open,
  onClose,
  lines,
  materialsByLine,
  inventoryMaterials,
  isLoading,
  error,
  onReload,
  onExportWarehouseSlip
}: {
  open: boolean;
  onClose: () => void;
  lines: ProductionPlanLine[];
  materialsByLine: Record<string, ProductionOrderMaterialLine[]>;
  inventoryMaterials: MaterialRow[];
  isLoading: boolean;
  error: string;
  onReload: () => void;
  onExportWarehouseSlip: (lines: ProductionPlanWarehouseExportLine[], shift: string) => void;
}) {
  const accountingShiftGroups = useMemo(
    () => buildProductionPlanMaterialAccountingByShift(lines, materialsByLine),
    [lines, materialsByLine]
  );
  const inventoryTotalKgByCode = useMemo(
    () => buildInventoryTotalKgMap(inventoryMaterials),
    [inventoryMaterials]
  );
  const [packageQuantities, setPackageQuantities] = useState<Record<string, string>>({});
  const [expectedExportWeights, setExpectedExportWeights] = useState<Record<string, string>>({});
  const totalOrderCount = lines.length;
  const totalMaterialCount = useMemo(
    () =>
      new Set(
        accountingShiftGroups.flatMap(group =>
          group.lines.map(material => `${normalizeProductCodeKey(material.code)}__${material.unit}`)
        )
      ).size,
    [accountingShiftGroups]
  );

  const buildActualExportLinesForShift = (shift: string) =>
    (accountingShiftGroups.find(group => group.shift === shift)?.lines ?? [])
      .map(material => {
        const key = productionPlanAccountingKey(shift, material);
        const packageQty = parsePercentInput(packageQuantities[key] ?? '');
        const totalKg = lookupInventoryTotalKg(material.code, inventoryTotalKgByCode);
        const manualExpected = expectedExportWeights[key];
        const actualQuantity =
          manualExpected !== undefined && manualExpected.trim() !== ''
            ? parsePercentInput(manualExpected)
            : parsePercentInput(calcProductionPlanExpectedWeight(packageQty, totalKg));
        const autoSuggested = parsePercentInput(calcProductionPlanExpectedWeight(packageQty, totalKg));
        const suggestedQuantity =
          manualExpected !== undefined && manualExpected.trim() !== ''
            ? parsePercentInput(manualExpected)
            : autoSuggested;
        return {
          code: material.code,
          name: material.name,
          unit: material.unit && material.unit !== '-' ? material.unit : '',
          quotaQuantity: material.totalQuantity,
          suggestedQuantity: Number.isFinite(suggestedQuantity) ? suggestedQuantity : 0,
          actualQuantity
        };
      })
      .filter(line => Number.isFinite(line.actualQuantity) && line.actualQuantity > 0);

  const allExportLines = useMemo(() => {
    const merged = new Map<string, ProductionPlanWarehouseExportLine>();

    accountingShiftGroups.forEach(group => {
      buildActualExportLinesForShift(group.shift).forEach(line => {
        const key = `${normalizeProductCodeKey(line.code)}__${line.unit}`;
        const existing = merged.get(key);
        if (existing) {
          existing.quotaQuantity = roundNplNumber(existing.quotaQuantity + line.quotaQuantity);
          existing.suggestedQuantity = roundNplNumber(existing.suggestedQuantity + line.suggestedQuantity);
          existing.actualQuantity = roundNplNumber(existing.actualQuantity + line.actualQuantity);
        } else {
          merged.set(key, { ...line });
        }
      });
    });

    return [...merged.values()].sort((a, b) => a.code.localeCompare(b.code, 'vi'));
  }, [accountingShiftGroups, packageQuantities, expectedExportWeights, inventoryTotalKgByCode]);

  useEffect(() => {
    if (!open || accountingShiftGroups.length === 0) return;

    const suggestedPackages: Record<string, string> = {};
    const suggestedExpected: Record<string, string> = {};

    accountingShiftGroups.forEach(group => {
      group.lines.forEach(material => {
        const key = productionPlanAccountingKey(group.shift, material);
        const totalKg = lookupInventoryTotalKg(material.code, inventoryTotalKgByCode);
        const suggestedPackage = suggestProductionPlanPackageQuantity(material.totalQuantity, totalKg);

        if (suggestedPackage) {
          suggestedPackages[key] = suggestedPackage;
          const expected = calcProductionPlanExpectedWeight(parsePercentInput(suggestedPackage), totalKg);
          if (expected) suggestedExpected[key] = expected;
        }
      });
    });

    setPackageQuantities(prev => {
      const next = { ...prev };
      let changed = false;
      Object.entries(suggestedPackages).forEach(([key, value]) => {
        if (next[key] === undefined) {
          next[key] = value;
          changed = true;
        }
      });
      return changed ? next : prev;
    });

    setExpectedExportWeights(prev => {
      const next = { ...prev };
      let changed = false;
      Object.entries(suggestedExpected).forEach(([key, value]) => {
        if (next[key] === undefined) {
          next[key] = value;
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [open, accountingShiftGroups, inventoryTotalKgByCode]);

  const handlePackageQuantityChange = (
    shift: string,
    material: ProductionPlanMaterialAccountingLine,
    value: string
  ) => {
    const key = productionPlanAccountingKey(shift, material);
    const totalKg = lookupInventoryTotalKg(material.code, inventoryTotalKgByCode);
    const expected = calcProductionPlanExpectedWeight(parsePercentInput(value), totalKg);

    setPackageQuantities(prev => ({
      ...prev,
      [key]: value
    }));
    setExpectedExportWeights(prev => ({
      ...prev,
      [key]: expected
    }));
  };

  const handleExpectedExportWeightChange = (
    shift: string,
    material: ProductionPlanMaterialAccountingLine,
    value: string
  ) => {
    const key = productionPlanAccountingKey(shift, material);

    setExpectedExportWeights(prev => ({
      ...prev,
      [key]: value
    }));
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-zinc-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-3">
      <div className="flex max-h-[94vh] w-full max-w-[min(98vw,1920px)] flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-4 sm:px-5">
          <div>
            <h3 className="text-lg font-black text-zinc-950">Hạch toán định mức NVL</h3>
            <p className="mt-1 text-sm font-medium text-zinc-500">
              Tổng hợp NVL tạm tính theo từng ca từ {totalOrderCount} lệnh SX trong kế hoạch hiện tại.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50"
          >
            Đóng
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto px-4 py-4 sm:px-5">
          {error && (
            <p className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">
              {error}
            </p>
          )}

          <div className="mb-3 grid gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2">
              <p className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Lệnh SX</p>
              <p className="mt-1 text-xl font-black text-zinc-950">{totalOrderCount}</p>
            </div>
            <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2">
              <p className="text-[10px] font-black uppercase tracking-wider text-sky-700">Số ca</p>
              <p className="mt-1 text-xl font-black text-sky-800">{accountingShiftGroups.length}</p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Mã NVL</p>
              <p className="mt-1 text-xl font-black text-emerald-800">{totalMaterialCount}</p>
            </div>
          </div>

          {isLoading ? (
            <p className="py-10 text-center text-sm font-semibold text-zinc-400">
              <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
              Đang tính định mức NVL...
            </p>
          ) : accountingShiftGroups.length === 0 || accountingShiftGroups.every(group => group.lines.length === 0) ? (
            <p className="rounded-xl border border-dashed border-zinc-300 px-4 py-8 text-center text-sm font-semibold text-zinc-500">
              Chưa có NVL để hạch toán. Kiểm tra thành phần NPL trong danh mục sản phẩm.
            </p>
          ) : (
            <div className="space-y-3">
              {accountingShiftGroups.map(group => {
                const shiftExportLines = buildActualExportLinesForShift(group.shift);

                return (
                  <section key={group.shift} className="overflow-hidden rounded-xl border border-zinc-200">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-950 px-4 py-3 text-white">
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-wider text-red-300">Ca làm việc</p>
                        <h4 className="text-lg font-black">{group.shift}</h4>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                        <span className="rounded-full bg-white/10 px-2.5 py-1">{group.orderCount} lệnh SX</span>
                        <span className="rounded-full bg-white/10 px-2.5 py-1">{group.lines.length} mã NVL</span>
                        <button
                          type="button"
                          onClick={() => onExportWarehouseSlip(shiftExportLines, group.shift)}
                          disabled={isLoading || shiftExportLines.length === 0}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-3 text-[11px] font-extrabold text-white transition hover:bg-[#b30d1c] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <ArrowUpFromLine className="h-3.5 w-3.5" />
                          Xuất kho {group.shift}
                        </button>
                      </div>
                    </div>

                    {group.lines.length === 0 ? (
                      <p className="px-4 py-6 text-center text-sm font-semibold text-zinc-500">
                        Ca này chưa có NVL để hạch toán.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full table-fixed text-left text-xs">
                          <colgroup>
                            <col className="w-[5%]" />
                            <col className="w-[10%]" />
                            <col className="w-[32%]" />
                            <col className="w-[8%]" />
                            <col className="w-[15%]" />
                            <col className="w-[15%]" />
                            <col className="w-[15%]" />
                          </colgroup>
                          <thead className="bg-zinc-950 text-[10px] uppercase tracking-wider text-white">
                            <tr>
                              <th className="px-2 py-1.5 font-black">STT</th>
                              <th className="px-2 py-1.5 font-black">Mã NVL</th>
                              <th className="px-2 py-1.5 font-black">Tên NVL</th>
                              <th className="px-2 py-1.5 font-black">ĐVT</th>
                              <th className="px-2 py-1.5 text-right font-black">Tổng định mức</th>
                              <th className="px-2 py-1.5 text-center font-black leading-tight">Số lượng xuất kiện</th>
                              <th className="px-2 py-1.5 text-right font-black leading-tight">Khối lượng xuất dự kiến</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100">
                            {group.lines.map((material, index) => {
                              const totalKg = lookupInventoryTotalKg(material.code, inventoryTotalKgByCode);
                              const accountingKey = productionPlanAccountingKey(group.shift, material);
                              const packageQty = parsePercentInput(packageQuantities[accountingKey] ?? '');
                              const autoExpectedExportWeight = calcProductionPlanExpectedWeight(packageQty, totalKg);
                              const expectedExportDisplay =
                                expectedExportWeights[accountingKey] ?? autoExpectedExportWeight;

                              return (
                              <tr key={`${group.shift}-${material.code}-${material.unit}`} className="leading-tight">
                                <td className="px-2 py-1.5 text-center font-black text-emerald-700">{index + 1}</td>
                                <td className="truncate px-2 py-1.5 font-mono text-[11px] font-bold text-zinc-900">
                                  <NvlGroupCode code={material.code} name={material.name} />
                                </td>
                                <td className="truncate px-2 py-1.5 font-semibold text-zinc-800" title={material.name === material.code ? undefined : material.name}>
                                  {material.name === material.code ? <NvlGroupCode code={material.code} /> : material.name}
                                </td>
                                <td className="px-2 py-1.5 text-center text-zinc-700">{material.unit}</td>
                                <td className="px-2 py-1.5 text-right font-black text-[#ef1b2d]">
                                  {formatProductionOrderPrintQuantity(material.totalQuantity)}
                                </td>
                                <td className="px-2 py-1.5">
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    value={packageQuantities[accountingKey] ?? ''}
                                    onChange={event =>
                                      handlePackageQuantityChange(group.shift, material, event.target.value)
                                    }
                                    title={
                                      totalKg
                                        ? `Tổng định mức ÷ ${formatNumber(totalKg, 2)} kg`
                                        : 'Chưa tìm thấy Tổng kg trong Kho NVL'
                                    }
                                    className="h-7 w-full min-w-0 rounded-md border border-emerald-200 bg-emerald-50 px-2 text-center text-[11px] font-black text-emerald-900 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                                    placeholder={totalKg ? 'Kiện' : '-'}
                                  />
                                </td>
                                <td className="px-2 py-1.5">
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    value={expectedExportDisplay}
                                    onChange={event =>
                                      handleExpectedExportWeightChange(group.shift, material, event.target.value)
                                    }
                                    title={
                                      totalKg && autoExpectedExportWeight
                                        ? `Tự tính: Số kiện × ${formatNumber(totalKg, 2)} kg`
                                        : 'Có thể nhập tay khối lượng xuất dự kiến'
                                    }
                                    className="h-7 w-full min-w-0 rounded-md border border-sky-200 bg-sky-50 px-2 text-right text-[11px] font-black text-sky-900 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
                                    placeholder="kg"
                                  />
                                </td>
                              </tr>
                            );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-200 px-4 py-4 sm:px-5">
          <button
            type="button"
            onClick={() => onExportWarehouseSlip(allExportLines, 'Tất cả các ca')}
            disabled={isLoading || allExportLines.length === 0}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-4 text-sm font-extrabold text-white transition hover:bg-[#b30d1c] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <ArrowUpFromLine className="h-4 w-4" />
            Xuất kho NVL
          </button>
          <button
            type="button"
            onClick={onReload}
            disabled={isLoading}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-extrabold text-zinc-800 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardList className="h-4 w-4" />}
            Tính lại
          </button>
        </div>
      </div>
    </div>
  );
}

export type ProductionPlanQrLabel = {
  id: string;
  qrPayload: string;
  displayCode: string;
  displayName: string;
  orderCode: string;
  quantity: number;
  shift: string;
  staff: string;
  productionDate: string;
};

/** Phần ngày trong serial QR: ddmmyy (theo ngày kế hoạch / hôm nay). */
export function buildProductionPlanQrDateSerial(dateInput?: string) {
  const source = String(dateInput || '').trim();
  let date = new Date();
  if (/^\d{4}-\d{2}-\d{2}/.test(source)) {
    const [y, m, d] = source.slice(0, 10).split('-').map(Number);
    if (y && m && d) date = new Date(y, m - 1, d);
  } else if (/^\d{2}\/\d{2}\/\d{4}/.test(source)) {
    const [d, m, y] = source.slice(0, 10).split('/').map(Number);
    if (y && m && d) date = new Date(y, m - 1, d);
  }
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yy = String(date.getFullYear()).slice(-2);
  return `${dd}${mm}${yy}`;
}

function randomProductionPlanQrSerial(length = 4) {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += String(Math.floor(Math.random() * 10));
  }
  return out;
}

/** Nội dung QR: MãSP_ddmmyy + số serial random (vd MT-MN009_3107268472). */
export function buildProductionPlanQrPayload(
  productCode: string,
  dateInput?: string,
  randomSerial?: string
) {
  const maSp = productCode.trim();
  if (!maSp || maSp === '-') return '';
  const datePart = buildProductionPlanQrDateSerial(dateInput);
  const serialPart = (randomSerial || randomProductionPlanQrSerial(4)).replace(/\D/g, '') || randomProductionPlanQrSerial(4);
  return `${maSp}_${datePart}${serialPart}`;
}

/** Mẫu hiển thị preview (không dùng để in). */
export function buildProductionPlanQrPayloadPreview(productCode: string, dateInput?: string) {
  const maSp = productCode.trim();
  if (!maSp || maSp === '-') return '—';
  return `${maSp}_${buildProductionPlanQrDateSerial(dateInput)}****`;
}

export function buildProductionPlanQrLabels(
  lines: ProductionPlanLine[],
  selectedShift: string,
  products: ProductRow[],
  planDate = '',
  staffMap?: Map<string, string>
): ProductionPlanQrLabel[] {
  const labels: ProductionPlanQrLabel[] = [];
  const usedPayloads = new Set<string>();
  const productionDate = formatProductionPlanPrintDate(planDate);
  const datePart = buildProductionPlanQrDateSerial(planDate);

  lines
    .filter(line => line.shift === selectedShift)
    .forEach(line => {
      const quantity = Math.max(0, Math.floor(parseProductionOrderQuantity(line.quantity)));
      if (quantity <= 0) return;

      const product = findProductByCode(products, line.productCode);
      const displayCode = product?.code || line.productCode || '-';
      const displayName = product?.name || line.productName || line.name || '-';
      const shift = line.shift && line.shift !== '-' ? line.shift : selectedShift;
      const staff = line.staff && line.staff !== '-' ? (staffMap?.get(line.staff) || line.staff) : '—';

      for (let index = 0; index < quantity; index += 1) {
        let qrPayload = '';
        for (let attempt = 0; attempt < 20; attempt += 1) {
          const candidate = buildProductionPlanQrPayload(displayCode, planDate, randomProductionPlanQrSerial(4));
          if (candidate && !usedPayloads.has(candidate)) {
            qrPayload = candidate;
            usedPayloads.add(candidate);
            break;
          }
        }
        if (!qrPayload) {
          qrPayload = `${displayCode}_${datePart}${String(index).padStart(4, '0')}${randomProductionPlanQrSerial(2)}`;
          usedPayloads.add(qrPayload);
        }

        labels.push({
          id: `${line.id}-${index}`,
          qrPayload,
          displayCode,
          displayName,
          orderCode: line.code,
          quantity: 1,
          shift,
          staff,
          productionDate
        });
      }
    });

  return labels;
}

export function ProductionPlanQrPrintSheet({
  labels,
  qrImages
}: {
  labels: ProductionPlanQrLabel[];
  qrImages: Record<string, string>;
}) {
  return (
    <div className="production-plan-qr-print-sheet">
      <div className="production-plan-qr-print-page">
        {labels.map(label => {
          const footerRows: Array<{ label: string; value: string }> = [
            { label: 'Ca sản xuất', value: label.shift || '—' },
            { label: 'Công nhân sx', value: label.staff || '—' },
            { label: 'Ngày sản xuất', value: label.productionDate || '—' }
          ];
          return (
            <div key={label.id} className="production-plan-qr-print-card">
              <p className="production-plan-qr-print-code">{label.displayCode}</p>
              <p className="production-plan-qr-print-name">{label.displayName}</p>
              <div className="production-plan-qr-print-code-wrap">
                {qrImages[label.qrPayload] && (
                  <img src={qrImages[label.qrPayload]} alt={`QR ${label.qrPayload}`} />
                )}
              </div>
              <p className="production-plan-qr-print-payload">{label.qrPayload}</p>
              <table className="production-plan-qr-print-footer">
                <tbody>
                  {footerRows.map(row => (
                    <tr key={row.label}>
                      <th>{row.label}</th>
                      <td>
                        <span className="production-plan-qr-print-footer-field">{row.value}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ProductionPlanQrPrintModal({
  open,
  onClose,
  lines,
  planDate = '',
  staffMap
}: {
  open: boolean;
  onClose: () => void;
  lines: ProductionPlanLine[];
  planDate?: string;
  staffMap?: Map<string, string>;
}) {
  const shiftOptions = useMemo(
    () =>
      [...new Set(lines.map(line => line.shift).filter(shift => shift && shift !== '-'))].sort((a, b) =>
        a.localeCompare(b, 'vi')
      ),
    [lines]
  );
  const [selectedShift, setSelectedShift] = useState('');
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);
  const [formError, setFormError] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [printLabels, setPrintLabels] = useState<ProductionPlanQrLabel[]>([]);
  const [qrImages, setQrImages] = useState<Record<string, string>>({});
  const [pendingPrint, setPendingPrint] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSelectedShift(shiftOptions[0] ?? '');
    setFormError('');
    setPrintLabels([]);
    setQrImages({});
    setPendingPrint(false);
  }, [open, shiftOptions]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    (async () => {
      setIsLoadingProducts(true);
      try {
        const productRes = await fetch('/api/san-pham?format=table');
        const productData = await productRes.json().catch(() => ({}));
        if (!productRes.ok) throw new Error(productData.error || 'Không thể tải danh sách sản phẩm.');
        if (!cancelled) {
          setProducts(normalizeProducts(productData));
        }
      } catch (error: any) {
        if (!cancelled) setFormError(error.message || 'Không thể tải dữ liệu in QR.');
      } finally {
        if (!cancelled) {
          setIsLoadingProducts(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open]);

  const previewGroups = useMemo(() => {
    if (!selectedShift) return [];

    return lines
      .filter(line => line.shift === selectedShift)
      .map(line => {
        const product = findProductByCode(products, line.productCode);
        const displayCode = product?.code || line.productCode || '-';
        const displayName = product?.name || line.productName || line.name || '-';
        const quantity = Math.max(0, Math.floor(parseProductionOrderQuantity(line.quantity)));
        const staff = line.staff && line.staff !== '-' ? (staffMap.get(line.staff) || line.staff) : '—';

        return {
          id: line.id,
          orderCode: line.code,
          displayCode,
          displayName,
          quantity,
          staff,
          shift: selectedShift,
          productionDate: formatProductionPlanPrintDate(planDate),
          qrPayload: buildProductionPlanQrPayloadPreview(displayCode, planDate)
        };
      })
      .filter(group => group.quantity > 0);
  }, [lines, selectedShift, products, planDate, staffMap]);

  const totalQrCount = useMemo(
    () => previewGroups.reduce((sum, group) => sum + group.quantity, 0),
    [previewGroups]
  );

  useEffect(() => {
    if (!pendingPrint || printLabels.length === 0) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      waitForPrintImagesReady().then(() => {
        if (cancelled) return;
        window.print();
      });
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pendingPrint, printLabels, qrImages]);

  const handlePrint = async () => {
    if (!selectedShift) {
      setFormError('Vui lòng chọn ca.');
      return;
    }

    const labels = buildProductionPlanQrLabels(lines, selectedShift, products, planDate, staffMap);
    if (labels.length === 0) {
      setFormError('Không có sản phẩm nào trong ca đã chọn để in QR.');
      return;
    }

    setIsGenerating(true);
    setFormError('');

    try {
      const uniquePayloads = [...new Set(labels.map(label => label.qrPayload))];
      const imageEntries = await Promise.all(
        uniquePayloads.map(async payload => {
          const url = await QRCode.toDataURL(payload, {
            errorCorrectionLevel: 'M',
            margin: 1,
            width: 220,
            color: {
              dark: '#111111',
              light: '#ffffff'
            }
          });
          return [payload, url] as const;
        })
      );

      setQrImages(Object.fromEntries(imageEntries));
      setPrintLabels(labels);
      setPendingPrint(true);
    } catch (error: any) {
      setFormError(error.message || 'Không thể tạo mã QR.');
    } finally {
      setIsGenerating(false);
    }
  };

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-0 z-[60] flex items-end justify-center bg-zinc-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
        <div className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl">
          <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-4 sm:px-5">
            <div>
              <h3 className="text-lg font-black text-zinc-950">In QR sản phẩm theo ca</h3>
              <p className="mt-1 text-sm font-medium text-zinc-500">
                Số lượng tem QR = số lượng SP. Nội dung QR: mã SP_ddmmyy + số serial random (mỗi tem một mã).
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50"
            >
              Đóng
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-auto px-4 py-4 sm:px-5">
            {formError && (
              <p className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">
                {formError}
              </p>
            )}

            <label className="mb-4 block space-y-1">
              <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Chọn ca</span>
              <select
                value={selectedShift}
                onChange={event => setSelectedShift(event.target.value)}
                className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
              >
                <option value="">-- Chọn ca --</option>
                {shiftOptions.map(shift => (
                  <option key={shift} value={shift}>
                    {shift}
                  </option>
                ))}
              </select>
            </label>

            {isLoadingProducts ? (
              <p className="py-6 text-center text-sm font-semibold text-zinc-400">
                <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                Đang tải sản phẩm...
              </p>
            ) : selectedShift && previewGroups.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-300 px-4 py-8 text-center text-sm font-semibold text-zinc-500">
                Ca này chưa có lệnh SX với số lượng hợp lệ.
              </p>
            ) : selectedShift ? (
              <div className="space-y-3">
                <p className="text-sm font-black text-emerald-800">
                  Sẽ in <span className="text-[#ef1b2d]">{totalQrCount}</span> tem QR
                </p>
                <div className="overflow-x-auto rounded-xl border border-zinc-200">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-zinc-950 text-[10px] uppercase tracking-wider text-white">
                      <tr>
                        <th className="px-3 py-2 font-black">Mã SP</th>
                        <th className="px-3 py-2 font-black">Tên sản phẩm</th>
                        <th className="px-3 py-2 font-black">Lệnh SX</th>
                        <th className="px-3 py-2 font-black">Nội dung QR</th>
                        <th className="px-3 py-2 text-right font-black">Số tem</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {previewGroups.map(group => (
                        <tr key={group.id}>
                          <td className="px-3 py-2 font-mono font-bold text-zinc-800">{group.displayCode}</td>
                          <td className="px-3 py-2 text-zinc-700">{group.displayName}</td>
                          <td className="px-3 py-2 font-semibold text-zinc-800">{group.orderCode}</td>
                          <td className="px-3 py-2 font-mono text-xs text-zinc-600">{group.qrPayload}</td>
                          <td className="px-3 py-2 text-right font-black text-emerald-700">{group.quantity}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-200 px-4 py-4 sm:px-5">
            <button
              type="button"
              onClick={handlePrint}
              disabled={isGenerating || isLoadingProducts || !selectedShift || totalQrCount === 0}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-4 text-sm font-extrabold text-white transition hover:bg-[#b30d1c] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
              In {totalQrCount > 0 ? `${totalQrCount} tem QR` : 'QR'}
            </button>
          </div>
        </div>
      </div>

      {pendingPrint && printLabels.length > 0 && (
        <ProductionPlanQrPrintSheet labels={printLabels} qrImages={qrImages} />
      )}
    </>
  );
}

export function todayDateInputValue() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const get = (type: string) => parts.find(part => part.type === type)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function buildProductionPlanSaveItems(lines: ProductionPlanLine[]) {
  return lines.map((line, index) => {
    if (line.nguon === 'ke_hoach_cv') return {
      id: line.id,
      nguon: 'ke_hoach_cv' as const,
      cong_viec: workTaskSummary(workTasksForLine(line)).congViec,
      chi_tiet_cong_viec: workTasksForLine(line),
      thu_tu_uu_tien: index + 1,
      vi_tri: line.position && line.position !== '-' ? line.position : null,
      ghi_chu: line.note.trim(),
      ca: line.shift && line.shift !== '-' ? line.shift : '',
      may: line.position && line.position !== '-' ? line.position : '',
      nhan_su: workTaskSummary(workTasksForLine(line)).staff,
      san_pham: [],
      danh_sach_ptdm: []
    };
    const products =
      line.products.length > 0
        ? line.products
        : [
            {
              productCode: line.productCode,
              productName: line.productName,
              unit: line.unit,
              quantity: line.quantity,
              soLuongLenh: line.quantity,
              soLuongDaSx: '0'
            }
          ];

    return {
      id: line.id,
      nguon: 'lenh_sx' as const,
      thu_tu_uu_tien: index + 1,
      vi_tri: line.position && line.position !== '-' ? line.position : null,
      ghi_chu: line.note.trim() || null,
      ma_lenh_sx: line.code,
      ma_don_hang: line.orderRef && line.orderRef !== '-' ? line.orderRef : '',
      ca: line.shift && line.shift !== '-' ? line.shift : '',
      may: line.position && line.position !== '-' ? line.position : '',
      nhan_su: line.staff && line.staff !== '-' ? line.staff : '',
      danh_sach_ptdm: line.danhSachPtdm || [],
      san_pham: products.map(product => {
        const sanPhamId = product.productId?.trim() ? product.productId : null;
        const soLuong = parseProductionOrderQuantity(product.quantity);
        const soLuongLenh = parseProductionOrderQuantity(product.soLuongLenh || product.quantity);
        const soLuongDaSx = parseProductionOrderQuantity(product.soLuongDaSx || '0');
        return {
          san_pham_id: sanPhamId,
          ma_sp: product.productCode,
          ten_sp: product.productName,
          ten_san_xuat: product.productionName || product.productName,

          ma_don_hang: product.orderRef || line.orderRef || '',
          don_vi: product.unit && product.unit !== '-' ? product.unit : '',
          so_luong: soLuong,
          so_luong_lenh: soLuongLenh,
          so_luong_da_sx: soLuongDaSx,
          ghi_chu: product.note || '',
          so_luong_bac: product.soLuongBac ?? '',
          so_luong_trung: product.soLuongTrung ?? '',
          so_luong_nam: product.soLuongNam ?? '',
          tl_cuon: product.tlCuon || '',
          tl_tam: product.tlTam || '',
          kg_1_sp: product.kg1Sp || '',
          tong_kg: product.tongKg || '',
          ket_qua_quy_doi: product.conversionResults || []
        };
      })
    };
  });
}

export type ProductionPlanHistorySummary = {
  id: string;
  code: string;
  planDate: string;
  status: string;
  orderCount: number;
  note: string;
  createdBy: string;
  createdAt: string;
};

export type ProductionPlanHistoryLine = {
  id: string;
  nguon: 'lenh_sx' | 'ke_hoach_cv';
  congViec: string;
  workTasks?: PlanWorkTask[];
  productionOrderId: string;
  priority: number;
  position: string;
  note: string;
  orderCode: string;
  orderRef: string;
  shift: string;
  machine: string;
  staff: string;
  products: OrderProductLine[];
  danhSachPtdm: PlanPtdmRef[];
};

export function normalizeProductionPlanHistory(data: unknown): ProductionPlanHistorySummary[] {
  if (!data || typeof data !== 'object') return [];
  const plans = (data as { plans?: unknown }).plans;
  if (!Array.isArray(plans)) return [];

  return plans
    .map((item): ProductionPlanHistorySummary | null => {
      if (!item || typeof item !== 'object') return null;
      const record = item as Record<string, unknown>;
      const id = String(record.id ?? '').trim();
      if (!id) return null;

      return {
        id,
        code: pickText(record, ['ma_ke_hoach', 'code'], '-'),
        planDate: formatCell(record.ngay_ke_hoach ?? record.planDate),
        status: pickText(record, ['trang_thai', 'status'], '-'),
        orderCount: Number(record.so_lenh ?? record.orderCount ?? 0) || 0,
        note: pickText(record, ['ghi_chu', 'note'], ''),
        createdBy: pickText(record, ['nguoi_lap', 'createdBy'], ''),
        createdAt: formatCell(record.created_at ?? record.createdAt)
      };
    })
    .filter((row): row is ProductionPlanHistorySummary => Boolean(row));
}

export function normalizeProductionPlanHistoryLines(data: unknown): ProductionPlanHistoryLine[] {
  if (!data || typeof data !== 'object') return [];
  const lines = (data as { lines?: unknown }).lines;
  if (!Array.isArray(lines)) return [];

  return lines
    .map((item): ProductionPlanHistoryLine | null => {
      if (!item || typeof item !== 'object') return null;
      const record = item as Record<string, unknown>;
      const products = parseOrderProductsFromRecord({
        san_pham: record.san_pham,
        ma_hang: record.ma_lenh_sx,
        ten_hang: record.ten_hang,
        don_vi: record.don_vi,
        so_luong: record.so_luong
      });

      return {
        id: String(record.id ?? '').trim() || `${record.ma_lenh_sx}-${record.thu_tu_uu_tien}`,
        nguon: record.nguon === 'ke_hoach_cv' ? 'ke_hoach_cv' : 'lenh_sx',
        congViec: pickText(record, ['cong_viec', 'congViec'], ''),
        ...(record.nguon === 'ke_hoach_cv' ? { workTasks: normalizeWorkTasks(record.chi_tiet_cong_viec, {
          description: String(record.cong_viec || ''), staff: String(record.nhan_su || ''), note: String(record.ghi_chu || '')
        }) } : {}),
        productionOrderId: String(record.lenh_sx_id ?? '').trim(),
        priority: Number(record.thu_tu_uu_tien ?? 0) || 0,
        position: pickText(record, ['vi_tri', 'position'], '-'),
        note: pickText(record, ['ghi_chu', 'note'], ''),
        orderCode: pickText(record, ['ma_lenh_sx', 'code'], '-'),
        orderRef: pickText(record, ['ma_don_hang', 'orderRef'], '-'),
        shift: pickText(record, ['ca', 'shift'], '-'),
        machine: pickText(record, ['may', 'machine'], '-'),
        staff: pickText(record, ['nhan_su', 'staff'], '-'),
        products: products.map(product => ({
          ...product,
          soLuongLenh: product.soLuongLenh || product.quantity,
          soLuongDaSx: product.soLuongDaSx || '0'
        })),
        danhSachPtdm: parsePlanPtdmList(record.danh_sach_ptdm ?? record.danhSachPtdm)
      };
    })
    .filter((row): row is ProductionPlanHistoryLine => Boolean(row))
    .sort((a, b) => a.priority - b.priority);
}

function ProductionPlanPrintPreviewTableSheet({
  planData,
  staffMap,
  materialRows = [],
  machines,
  lines
}: {
  planData: any;
  staffMap?: Map<string, string>;
  materialRows?: Array<{ code: string; name: string; unit: string; totalQuantity: number; shift: string; orderCodes: string[] }>;
  machines?: Array<{ id?: string; code?: string; name: string }>;
  lines?: ProductionPlanLine[];
}) {
  return (
    <ProductionPlanMatrixPrintSheet
      lines={lines}
      planData={planData}
      staffMap={staffMap}
      machines={machines}
    />
  );
}

export function ProductionPlanHistoryPanel({ onBack }: { onBack: () => void }) {
  const { canCreate, canEdit, canDelete } = useTabAccess('production-plan-history');
  const initialQuery = useMemo(() => {
    if (typeof window === 'undefined') {
      return { validNgay: '', openSchedule: false, isLegacySchedulePath: false };
    }
    const params = new URLSearchParams(window.location.search);
    const pathname = window.location.pathname.replace(/\/+$/, '');
    const rawNgay = String(params.get('ngay') ?? '').trim().slice(0, 10);
    const validNgay = /^\d{4}-\d{2}-\d{2}$/.test(rawNgay) ? rawNgay : '';
    const tabParam = String(params.get('tab') ?? '').trim();
    const isLegacySchedulePath = pathname === '/sap-xep-lich-lam-viec';
    const openSchedule = isLegacySchedulePath || tabParam === 'lich-lam-viec' || tabParam === 'workers';
    return { validNgay, openSchedule, isLegacySchedulePath };
  }, []);

  const [filterDate, setFilterDate] = useState(initialQuery.validNgay);
  const [toDate, setToDate] = useState('');
  const [plans, setPlans] = useState<ProductionPlanHistorySummary[]>([]);
  const [scheduleDates, setScheduleDates] = useState<string[]>([]);
  const [selectedScheduleDate, setSelectedScheduleDate] = useState(initialQuery.openSchedule ? initialQuery.validNgay : '');
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [selectedLines, setSelectedLines] = useState<ProductionPlanHistoryLine[]>([]);
  const [historyNoteDraft, setHistoryNoteDraft] = useState('');
  const [historyNoteStatus, setHistoryNoteStatus] = useState('');
  const historyNoteDirtyRef = useRef(false);
  const historyNoteDraftRef = useRef('');
  const [historyViewTab, setHistoryViewTab] = useState<'orders' | 'products' | 'work' | 'workers' | 'machines' | 'materials' | 'notes' | 'demo'>(
    initialQuery.openSchedule ? 'work' : 'orders'
  );
  const [scheduleReloadToken, setScheduleReloadToken] = useState(0);
  const [historyMachines, setHistoryMachines] = useState<MachineRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [syncingSelectedPlan, setSyncingSelectedPlan] = useState(false);
  const [syncingMissingPlans, setSyncingMissingPlans] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [openWorkEditor, setOpenWorkEditor] = useState(false);
  const [initialWorkerAssignment, setInitialWorkerAssignment] = useState<{ id: string; name: string; shift: string; transfer?: boolean } | null>(null);
  const [isLoadingCreate, setIsLoadingCreate] = useState(false);
  const [createOrders, setCreateOrders] = useState<ProductionOrderRow[]>([]);
  const [createMachines, setCreateMachines] = useState<MachineRow[]>([]);
  const [editingPlan, setEditingPlan] = useState<ProductionPlanHistorySummary | null>(null);
  const [editLines, setEditLines] = useState<ProductionPlanLine[]>([]);
  const [deletingPlanId, setDeletingPlanId] = useState('');
  const [printingPlan, setPrintingPlan] = useState<ProductionPlanHistorySummary | null>(null);
  const [printLines, setPrintLines] = useState<ProductionPlanLine[]>([]);
  const [loadingPrintPlanId, setLoadingPrintPlanId] = useState('');
  const [printAnchorElement, setPrintAnchorElement] = useState<HTMLElement | null>(null);
  const [previewPlanId, setPreviewPlanId] = useState('');
  const [triggerPrintAfterPreviewSave, setTriggerPrintAfterPreviewSave] = useState(false);
  const [staffBranches, setStaffBranches] = useState<any[]>([]);

  const loadPlans = async (options?: { ngay?: string; tuNgay?: string; denNgay?: string }) => {
    setIsLoading(true);
    setLoadError('');

    try {
      const params = new URLSearchParams();
      params.set('limit', '200');
      params.set('include_schedule_dates', '1');
      if (options?.ngay) {
        params.set('ngay', options.ngay);
      } else {
        if (options?.tuNgay) params.set('tu_ngay', options.tuNgay);
        if (options?.denNgay) params.set('den_ngay', options.denNgay);
      }

      const res = await fetch(`/api/ke-hoach-sx?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Không thể tải kế hoạch sản xuất.');
      }

      const nextPlans = normalizeProductionPlanHistory(data);
      setPlans(nextPlans);
      const nextScheduleDates: string[] = Array.isArray(data.schedule_dates) ? data.schedule_dates : [];
      setScheduleDates(nextScheduleDates);
      setSelectedScheduleDate(current => current && nextScheduleDates.includes(current) ? current : '');
      if (data.schedule_dates_error) setLoadError(data.schedule_dates_error);
      if (selectedPlanId && !nextPlans.some(plan => plan.id === selectedPlanId)) {
        setSelectedPlanId('');
        setSelectedLines([]);
      }
    } catch (error: any) {
      setPlans([]);
      setScheduleDates([]);
      setSelectedScheduleDate('');
      setLoadError(error.message || 'Không thể tải kế hoạch sản xuất.');
    } finally {
      setIsLoading(false);
    }
  };

  const loadPlanDetail = async (planId: string) => {
    setIsLoadingDetail(true);
    setLoadError('');

    try {
      const res = await fetch(`/api/ke-hoach-sx?id=${encodeURIComponent(planId)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Không thể tải chi tiết kế hoạch.');
      }

      setSelectedPlanId(planId);
      setSelectedScheduleDate('');
      setSelectedLines(normalizeProductionPlanHistoryLines(data));
      const note = pickText(data?.plan || {}, ['ghi_chu', 'note'], '');
      setHistoryNoteDraft(note);
      historyNoteDraftRef.current = note;
      historyNoteDirtyRef.current = false;
      setHistoryNoteStatus('');
    } catch (error: any) {
      setSelectedLines([]);
      setLoadError(error.message || 'Không thể tải chi tiết kế hoạch.');
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const prepareOrderSyncPayload = (detail: any, orders: ProductionOrderRow[], machines: MachineRow[]) => {
      const currentLines = normalizeProductionPlanHistoryLines(detail).map(line => ({
        id: line.id, nguon: line.nguon, congViec: line.congViec, workTasks: line.workTasks,
        code: line.orderCode, name: line.orderCode, productCode: line.products[0]?.productCode || '',
        productName: line.products[0]?.productName || '', quantity: line.products[0]?.quantity || '',
        unit: line.products[0]?.unit || '', products: line.products, status: '', orderRef: line.orderRef,
        position: line.machine !== '-' ? line.machine : line.position, staff: line.staff, shift: line.shift,
        priority: line.priority, note: line.note, danhSachPtdm: line.danhSachPtdm
      })) as ProductionPlanLine[];
      const previousOrders = currentLines.filter(line => line.nguon !== 'ke_hoach_cv');
      const tasks = currentLines.filter(line => line.nguon === 'ke_hoach_cv');
      const nextOrders = previousOrders.length
        ? buildUpdateProductionPlanLines(previousOrders, orders, machines)
        : buildInitialProductionPlanLines(orders, machines);
      const nextLines = [...nextOrders, ...tasks.map((line, index) => ({ ...line, priority: nextOrders.length + index + 1 }))];
      const savedProductsByKey = new Map<string, OrderProductLine[]>();
      previousOrders.forEach(line => line.products.forEach(product => {
        const key = `${line.id}|${planProductKey(product)}`;
        savedProductsByKey.set(key, [...(savedProductsByKey.get(key) || []), product]);
      }));
      const payload = nextLines.filter(line => line.nguon !== 'ke_hoach_cv').map(line => ({
        nguon: 'lenh_sx', lenh_sx_id: line.id, ma_lenh_sx: line.code, ma_don_hang: line.orderRef,
        ca: line.shift, may: line.position, vi_tri: line.position, nhan_su: line.staff,
        ghi_chu: line.note, thu_tu_uu_tien: line.priority,
        san_pham: line.products.map(product => ({
          ...product,
          da_chon: (() => {
            const key = `${line.id}|${planProductKey(product)}`;
            const saved = savedProductsByKey.get(key)?.shift();
            return saved ? !saved.soLuongDaSx && saved.soLuongDaSx !== '0' ? true : saved.soLuongDaSx !== '__excluded__' : true;
          })()
        })), danh_sach_ptdm: line.danhSachPtdm || []
      }));
      return { payload, header: detail.plan || {}, previousCount: previousOrders.length };
  };

  const saveSyncedPlan = async (plan: ProductionPlanHistorySummary, detail: any, payload: unknown[]) => {
      const saveRes = await fetch('/api/ke-hoach-sx', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: plan.id, ngay_ke_hoach: plan.planDate, ghi_chu: detail.plan?.ghi_chu || '', ma_so: detail.plan?.ma_so || '', ngay_lien_lac: detail.plan?.ngay_lien_lac || '', dac_ta: detail.plan?.dac_ta || '', snapshot_only: true, items: payload })
      });
      const saveData = await saveRes.json().catch(() => ({}));
      if (!saveRes.ok) throw new Error(saveData.error || `Không lưu được kế hoạch ${plan.code}.`);
  };

  const createSyncedPlan = async (planDate: string, items: unknown[], sourceLabel: string) => {
    if (!planDate || !items.length) return null;
    const response = await fetch('/api/ke-hoach-sx', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ngay_ke_hoach: planDate, ghi_chu: `[SYNC_LENH_SX_CREATED_AT] Đồng bộ tự động từ lệnh sản xuất tạo ngày ${sourceLabel}.`, nguoi_lap: 'Đồng bộ lệnh SX', snapshot_only: true, items })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Không tạo được kế hoạch ngày ${sourceLabel}.`);
    return data.planId as string | undefined;
  };

  const orderCreationDate = (order: ProductionOrderRow) => {
    const value = String(order.createdAt || '').trim();
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(parsed);
  };

  const syncSelectedPlanFromOrders = async () => {
    if (!selectedPlan || syncingSelectedPlan || syncingMissingPlans) return;
    setSyncingSelectedPlan(true);
    setLoadError('');
    try {
      const [detailRes, ordersRes, machinesRes] = await Promise.all([
        fetch(`/api/ke-hoach-sx?id=${encodeURIComponent(selectedPlan.id)}`), fetch('/api/lenh-sx'), fetch('/api/danh-sach-may')
      ]);
      const [detail, orderData, machineData] = await Promise.all([detailRes.json(), ordersRes.json(), machinesRes.json()]);
      if (!detailRes.ok || !ordersRes.ok || !machinesRes.ok) throw new Error('Không tải được kế hoạch hoặc lệnh sản xuất.');
      const prepared = prepareOrderSyncPayload(detail, normalizeProductionOrders(orderData), normalizeMachines(machineData));
      await saveSyncedPlan(selectedPlan, detail, prepared.payload);
      await loadPlans({ ngay: selectedPlan.planDate });
      await loadPlanDetail(selectedPlan.id);
    } catch (error: any) {
      setLoadError(error?.message || 'Không đồng bộ được lệnh sản xuất.');
    } finally { setSyncingSelectedPlan(false); }
  };

  const syncPlansMissingOrders = async () => {
    if (syncingMissingPlans || syncingSelectedPlan) return;
    setSyncingMissingPlans(true);
    setLoadError('');
    try {
      const [ordersRes, machinesRes] = await Promise.all([fetch('/api/lenh-sx'), fetch('/api/danh-sach-may')]);
      const [orderData, machineData] = await Promise.all([ordersRes.json(), machinesRes.json()]);
      if (!ordersRes.ok || !machinesRes.ok) throw new Error('Không tải được lệnh sản xuất hoặc danh sách máy.');
      const orders = normalizeProductionOrders(orderData);
      const machines = normalizeMachines(machineData);
      const ordersByCreatedDate = new Map<string, ProductionOrderRow[]>();
      for (const order of orders) {
        const date = orderCreationDate(order);
        if (!date) continue;
        ordersByCreatedDate.set(date, [...(ordersByCreatedDate.get(date) || []), order]);
      }
      const plansResponse = await fetch('/api/ke-hoach-sx?limit=500');
      const plansData = await plansResponse.json().catch(() => ({}));
      if (!plansResponse.ok) throw new Error(plansData.error || 'Không tải được danh sách kế hoạch.');
      const allPlans = normalizeProductionPlanHistory(plansData);
      let updated = 0;
      let created = 0;
      for (const plan of plans) {
        const detailRes = await fetch(`/api/ke-hoach-sx?id=${encodeURIComponent(plan.id)}`);
        const detail = await detailRes.json().catch(() => ({}));
        if (!detailRes.ok) throw new Error(detail.error || `Không tải được kế hoạch ${plan.code}.`);
        const prepared = prepareOrderSyncPayload(detail, orders, machines);
        if (!prepared.payload.length) continue;
        await saveSyncedPlan(plan, detail, prepared.payload);
        updated += 1;
      }
      for (const [date, dailyOrders] of ordersByCreatedDate) {
        const existingPlan = allPlans.find(plan => plan.planDate === date && plan.note.includes('[SYNC_LENH_SX_CREATED_AT]'));
        if (existingPlan) {
          const detailRes = await fetch(`/api/ke-hoach-sx?id=${encodeURIComponent(existingPlan.id)}`);
          const detail = await detailRes.json().catch(() => ({}));
          if (!detailRes.ok) throw new Error(detail.error || `Không tải được kế hoạch ${existingPlan.code}.`);
          const prepared = prepareOrderSyncPayload(detail, dailyOrders, machines);
          await saveSyncedPlan(existingPlan, detail, prepared.payload);
          updated += 1;
          continue;
        }
        const items = buildInitialProductionPlanLines(dailyOrders, machines).map(line => ({
          nguon: 'lenh_sx', lenh_sx_id: line.id, ma_lenh_sx: line.code, ma_don_hang: line.orderRef,
          ca: line.shift, may: line.position, vi_tri: line.position, nhan_su: line.staff,
          ghi_chu: line.note, thu_tu_uu_tien: line.priority,
          san_pham: line.products.map(product => ({ ...product, da_chon: true })),
          danh_sach_ptdm: line.danhSachPtdm || []
        }));
        if (await createSyncedPlan(date, items, date.split('-').reverse().join('/'))) created += 1;
      }
      await loadPlans();
      if (selectedPlanId) await loadPlanDetail(selectedPlanId);
      setLoadError(`Đồng bộ xong: cập nhật ${updated} kế hoạch hiện có, tạo ${created} kế hoạch mới theo ngày tạo lệnh SX.`);
    } catch (error: any) {
      setLoadError(error?.message || 'Không đồng bộ được kế hoạch theo ngày tạo lệnh SX.');
    } finally { setSyncingMissingPlans(false); }
  };

  useEffect(() => {
    if (initialQuery.isLegacySchedulePath && typeof window !== 'undefined') {
      const nextUrl = `/ke-hoach-san-xuat?tab=lich-lam-viec${
        initialQuery.validNgay ? `&ngay=${encodeURIComponent(initialQuery.validNgay)}` : ''
      }`;
      window.history.replaceState({}, '', nextUrl);
    }
    void loadPlans(initialQuery.validNgay ? { ngay: initialQuery.validNgay } : undefined);
    let cancelled = false;
    fetch('/api/danh-sach-may')
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Không thể tải danh mục máy.');
        if (!cancelled) setHistoryMachines(normalizeMachines(data));
      })
      .catch(error => { if (!cancelled) setLoadError(error.message); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const loadStaff = async () => {
      try {
        const res = await fetch('/api/nhan-su?format=groups&scope=all');
        const data = await res.json().catch(() => ({}));
        if (res.ok && data) {
          setStaffBranches(data);
        }
      } catch (error) {
        console.error('Failed to load staff:', error);
      }
    };
    loadStaff();
  }, []);

  const selectedPlan = plans.find(plan => plan.id === selectedPlanId) ?? null;
  const plansByDate = useMemo(() => {
    const map = new Map<string, ProductionPlanHistorySummary[]>();
    plans.forEach(plan => {
      const key = plan.planDate && plan.planDate !== '-' ? plan.planDate : 'Chưa có ngày';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(plan);
    });
    scheduleDates.forEach(date => {
      if (!map.has(date)) map.set(date, []);
    });
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0], 'vi'));
  }, [plans, scheduleDates]);

  /** Chỉ nhân sự phòng ban Phân xưởng sản xuất — dùng cho chọn/phân công trong KHSX. */
  const staffMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!staffBranches || typeof staffBranches !== 'object') return map;
    const branches = (staffBranches as any).branches || [];
    for (const branch of branches) {
      const departments = branch.departments || [];
      for (const department of departments) {
        if (!isPhongBanSanXuat(String(department?.name || ''))) continue;
        const members = department.members || [];
        for (const member of members) {
          if (member.id && member.name) {
            map.set(member.id, member.name);
          }
        }
      }
    }
    return map;
  }, [staffBranches]);

  const historyTabLines = selectedLines.filter(line => line.nguon !== 'ke_hoach_cv');
  const historyAllocationLines: ProductionPlanLine[] = selectedLines.map(line => ({
    id: line.id, nguon: line.nguon, congViec: line.congViec, workTasks: line.workTasks,
    code: line.orderCode, name: line.orderCode,
    productCode: line.products[0]?.productCode || '',
    productName: line.products[0]?.productName || '',
    quantity: line.products[0]?.quantity || '',
    unit: line.products[0]?.unit || '',
    products: line.products, status: '', orderRef: line.orderRef,
    position: line.machine !== '-' ? line.machine : line.position,
    staff: line.staff, shift: line.shift, priority: line.priority,
    note: line.note, danhSachPtdm: line.danhSachPtdm
  }));
  const historyShifts = [...new Set(selectedLines.flatMap(line =>
    line.shift.split(',').map(shift => shift.trim()).filter(shift => shift && shift !== '-')
  ))];

  useEffect(() => {
    if (!historyNoteDirtyRef.current || !selectedPlan || historyViewTab !== 'notes') return;
    const planId = selectedPlan.id;
    const note = historyNoteDraft;
    const timer = window.setTimeout(async () => {
      if (!historyAllocationLines.length) return;
      setHistoryNoteStatus('Đang lưu…');
      try {
        const response = await fetch('/api/ke-hoach-sx', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: planId,
            ngay_ke_hoach: selectedPlan.planDate,
            ghi_chu: note,
            snapshot_only: true,
            items: buildProductionPlanSaveItems(historyAllocationLines)
          })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Không lưu được ghi chú kế hoạch.');
        if (historyNoteDraftRef.current === note) {
          historyNoteDirtyRef.current = false;
          setHistoryNoteStatus('Đã lưu');
        }
      } catch (error: any) {
        if (historyNoteDraftRef.current === note) setHistoryNoteStatus(error?.message || 'Không lưu được ghi chú.');
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [historyNoteDraft, historyViewTab, selectedPlan?.id, selectedPlan?.planDate, selectedLines]);
  const applyFilters = () => {
    if (filterDate) {
      void loadPlans({ ngay: filterDate });
      return;
    }
    void loadPlans({ denNgay: toDate });
  };

  const resetToToday = () => {
    const today = todayDateInputValue();
    setFilterDate(today);
    setToDate('');
    void loadPlans({ ngay: today });
  };

  const openCreatePlan = async () => {
    setIsLoadingCreate(true);
    setLoadError('');
    try {
      const [orderRes, machineRes] = await Promise.all([
        fetch('/api/lenh-sx'),
        fetch('/api/danh-sach-may')
      ]);
      const [orderData, machineData] = await Promise.all([
        orderRes.json().catch(() => ({})),
        machineRes.json().catch(() => ({}))
      ]);
      if (!orderRes.ok || !machineRes.ok) {
        throw new Error('Không thể tải lệnh sản xuất và danh sách máy.');
      }
      setCreateOrders(normalizeProductionOrders(orderData));
      setCreateMachines(normalizeMachines(machineData));
      setEditingPlan(null);
      setEditLines([]);
      setShowCreateModal(true);
    } catch (error: any) {
      setLoadError(error.message || 'Không thể mở form thêm kế hoạch sản xuất.');
    } finally {
      setIsLoadingCreate(false);
    }
  };

  const openEditPlan = async (plan: ProductionPlanHistorySummary, openWork = false) => {
    setIsLoadingCreate(true);
    setLoadError('');
    try {
      const [detailRes, orderRes, machineRes] = await Promise.all([
        fetch(`/api/ke-hoach-sx?id=${encodeURIComponent(plan.id)}`),
        fetch('/api/lenh-sx'),
        fetch('/api/danh-sach-may')
      ]);
      const [detailData, orderData, machineData] = await Promise.all([
        detailRes.json().catch(() => ({})), orderRes.json().catch(() => ({})), machineRes.json().catch(() => ({}))
      ]);
      if (!detailRes.ok || !orderRes.ok || !machineRes.ok) throw new Error('Không thể tải dữ liệu để sửa kế hoạch.');
      const historyLines = normalizeProductionPlanHistoryLines(detailData);
      const planRecord = detailData?.plan as Record<string, unknown> | undefined;
      const planMaSo = typeof planRecord?.ma_so === 'string' ? planRecord.ma_so : '';
      const planNgayLienLac = typeof planRecord?.ngay_lien_lac === 'string' ? planRecord.ngay_lien_lac : '';
      const planDacTa = typeof planRecord?.dac_ta === 'string' ? planRecord.dac_ta : '';
      setCreateOrders(normalizeProductionOrders(orderData));
      setCreateMachines(normalizeMachines(machineData));
      setEditLines(historyLines.map(line => ({
        id: line.nguon === 'ke_hoach_cv' ? `cv-${line.id}` : line.productionOrderId,
        nguon: line.nguon, congViec: line.congViec, workTasks: line.workTasks,
        code: line.orderCode,
        name: line.orderCode,
        productCode: line.products[0]?.productCode || '',
        productName: line.products[0]?.productName || '',
        quantity: line.products[0]?.quantity || '',
        unit: line.products[0]?.unit || '',
        products: line.products,
        status: '', orderRef: line.orderRef, position: line.machine !== '-' ? line.machine : line.position,
        staff: line.staff, shift: line.shift, priority: line.priority, note: line.note,
        danhSachPtdm: line.danhSachPtdm || []
      })));
      setEditingPlan({ ...plan, maSo: planMaSo, ngayLienLac: planNgayLienLac, dacTa: planDacTa } as any);
      setOpenWorkEditor(openWork);
      setShowCreateModal(true);
    } catch (error: any) {
      setLoadError(error.message || 'Không thể mở form sửa kế hoạch.');
    } finally { setIsLoadingCreate(false); }
  };

  const openPrintPlan = async (plan: ProductionPlanHistorySummary, anchorElement: HTMLElement) => {
    setLoadingPrintPlanId(plan.id);
    setPrintAnchorElement(anchorElement);
    setLoadError('');
    try {
      const [detailRes, orderRes, machineRes] = await Promise.all([
        fetch(`/api/ke-hoach-sx?id=${encodeURIComponent(plan.id)}`),
        fetch('/api/lenh-sx'),
        fetch('/api/danh-sach-may')
      ]);
      const [detailData, orderData, machineData] = await Promise.all([
        detailRes.json().catch(() => ({})),
        orderRes.json().catch(() => ({})),
        machineRes.json().catch(() => ({}))
      ]);
      if (!detailRes.ok || !orderRes.ok || !machineRes.ok) {
        throw new Error('Không thể tải dữ liệu in kế hoạch.');
      }
      const historyLines = normalizeProductionPlanHistoryLines(detailData);
      setCreateOrders(normalizeProductionOrders(orderData));
      setCreateMachines(normalizeMachines(machineData));
      setPrintLines(historyLines.map(line => ({
        id: line.nguon === 'ke_hoach_cv' ? `cv-${line.id}` : line.productionOrderId,
        nguon: line.nguon, congViec: line.congViec, workTasks: line.workTasks,
        code: line.orderCode,
        name: line.orderCode,
        productCode: line.products[0]?.productCode || '',
        productName: line.products[0]?.productName || '',
        quantity: line.products[0]?.quantity || '',
        unit: line.products[0]?.unit || '',
        products: line.products,
        status: '',
        orderRef: line.orderRef,
        position: line.machine !== '-' ? line.machine : line.position,
        staff: line.staff,
        shift: line.shift,
        priority: line.priority,
        note: line.note,
        danhSachPtdm: line.danhSachPtdm || []
      })));
      setPrintingPlan(plan);
    } catch (error: any) {
      setPrintAnchorElement(null);
      setLoadError(error.message || 'Không thể mở chức năng in kế hoạch.');
    } finally {
      setLoadingPrintPlanId('');
    }
  };

  const deletePlan = async (plan: ProductionPlanHistorySummary) => {
    if (!window.confirm(`Xóa kế hoạch ${plan.code}?`)) return;
    setDeletingPlanId(plan.id); setLoadError('');
    try {
      const res = await fetch(`/api/ke-hoach-sx/${encodeURIComponent(plan.id)}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể xóa kế hoạch.');
      if (selectedPlanId === plan.id) { setSelectedPlanId(''); setSelectedLines([]); }
      await loadPlans();
    } catch (error: any) { setLoadError(error.message || 'Không thể xóa kế hoạch.'); }
    finally { setDeletingPlanId(''); }
  };

  return (
    <div className="w-full min-w-0">
      <div className="space-y-4" inert={printingPlan ? true : undefined}>
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
        <div className="bg-white p-3 text-slate-700 border-b border-slate-200">
          <div className="flex items-start justify-end gap-3">
            <div className="hidden">
              <p className="text-xs font-black uppercase tracking-wider text-red-300">Báo cáo sản xuất</p>
              <h2 className="mt-1 text-2xl font-black leading-tight">Kế hoạch sản xuất theo ngày</h2>
              <p className="mt-2 text-sm font-medium leading-6 text-zinc-300">
                Tra cứu snapshot kế hoạch đã lưu từ bảng ke_hoach_san_xuat.
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2 text-xs">
            {[
              ['Bản ghi', plans.length],
              ['Ngày có KH', plansByDate.filter(([, datePlans]) => datePlans.length > 0).length],
              ['Đang xem', selectedPlan || selectedScheduleDate ? 1 : 0]
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                <span className="block font-bold text-zinc-500">{label}</span>
                <span className="mt-1 block text-xl font-black text-zinc-950">{value}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border-2 border-zinc-900/10 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-end gap-2">
          {canCreate ? (
            <button
              type="button"
              onClick={() => void openCreatePlan()}
              disabled={isLoadingCreate}
              className="mr-auto inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-4 text-sm font-extrabold text-white transition hover:bg-[#b30d1c] disabled:opacity-60"
            >
              {isLoadingCreate ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Thêm mới
            </button>
          ) : null}
          <label className="space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Theo ngày</span>
            <VnCalendarPicker
              value={filterDate}
              onChange={value => {
                setFilterDate(value);
                setToDate('');
              }}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Đến ngày</span>
            <VnCalendarPicker
              value={toDate}
              onChange={value => {
                setToDate(value);
                setFilterDate('');
              }}
            />
          </label>
          <button
            type="button"
            onClick={applyFilters}
            disabled={isLoading}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-4 text-sm font-extrabold text-white transition hover:bg-[#b30d1c] disabled:opacity-60"
          >
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Lọc
          </button>
          <button
            type="button"
            onClick={resetToToday}
            disabled={isLoading}
            className="inline-flex h-10 items-center rounded-xl border border-zinc-200 px-4 text-sm font-bold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-60"
          >
            Hôm nay
          </button>
        </div>
      </section>

      {loadError && (
        <section className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">
          {loadError}
        </section>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)] 2xl:grid-cols-[280px_minmax(0,1fr)]">
        <section className="overflow-hidden rounded-2xl border-2 border-zinc-900/10 bg-white shadow-sm">
          <div className="border-b border-zinc-200 bg-zinc-50 px-3 py-2.5">
            <h3 className="text-sm font-black text-zinc-950">Danh sách kế hoạch</h3>
            <button type="button" onClick={() => void syncPlansMissingOrders()} disabled={syncingMissingPlans || syncingSelectedPlan || isLoading} title="Đồng bộ tất cả kế hoạch đang tải với dữ liệu lệnh sản xuất mới nhất" className="mt-2 inline-flex h-8 w-full items-center justify-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 text-[11px] font-bold text-sky-700 disabled:cursor-not-allowed disabled:opacity-50">
              {syncingMissingPlans ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Đồng bộ tất cả kế hoạch
            </button>
            <button type="button" onClick={() => void syncSelectedPlanFromOrders()} disabled={!selectedPlan || syncingSelectedPlan || syncingMissingPlans} title={selectedPlan ? 'Cập nhật thông tin từ lệnh sản xuất vào kế hoạch đang chọn' : 'Chọn một kế hoạch trước'} className="mt-1 inline-flex h-8 w-full items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 text-[11px] font-bold text-zinc-700 disabled:cursor-not-allowed disabled:opacity-40">
              {syncingSelectedPlan ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Đồng bộ kế hoạch đang chọn
            </button>
          </div>
          <div className="max-h-[70vh] overflow-auto">
            {isLoading ? (
              <p className="px-3 py-8 text-center text-sm font-semibold text-zinc-400">
                <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                Đang tải...
              </p>
            ) : plansByDate.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm font-semibold text-zinc-500">
                Chưa có kế hoạch đã lưu. Lưu từ modal Kế hoạch sản xuất hoặc chạy supabase-ke-hoach-san-xuat.sql.
              </p>
            ) : (
              <div className="divide-y divide-zinc-100">
                {plansByDate.map(([date, datePlans]) => {
                  const dateOrderTotal = datePlans.reduce((sum, plan) => sum + (plan.orderCount || 0), 0);
                  return (
                  <div key={date}>
                    <div className="sticky top-0 flex items-center justify-between gap-1.5 bg-zinc-950 px-2.5 py-1.5">
                      <span className="text-[11px] font-black uppercase tracking-wider text-red-300">{formatProductionPlanPrintDate(date)}</span>
                      <span className="text-right">
                        <span className="mr-1 text-[8px] font-black uppercase tracking-wider text-emerald-300">
                          Lệnh SX
                        </span>
                        <span className="font-mono text-[11px] font-black text-emerald-200">
                          {dateOrderTotal}
                        </span>
                      </span>
                    </div>
                    {datePlans.length === 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPlanId('');
                          setSelectedLines([]);
                          setSelectedScheduleDate(date);
                          setHistoryViewTab('work');
                        }}
                        className={`flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left text-xs font-bold text-sky-700 hover:bg-sky-50 ${selectedScheduleDate === date ? 'bg-sky-50' : ''}`}
                      >
                        Xem lịch làm việc
                        <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                      </button>
                    )}
                    {datePlans.map(plan => (
                      <div
                        key={plan.id}
                        className={`px-2.5 py-2 transition hover:bg-red-50/50 ${
                          selectedPlanId === plan.id ? 'bg-emerald-50' : ''
                        }`}
                      >
                        <button type="button" onClick={() => void loadPlanDetail(plan.id)} className="flex w-full items-start justify-between gap-2 text-left">
                        <div className="min-w-0">
                          <p className="truncate font-mono text-xs font-black text-zinc-950" title={plan.code}>{plan.code}</p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] font-semibold text-zinc-600">
                             <span className="rounded bg-sky-100 px-1 py-0.5 text-sky-800">{plan.orderCount} LSX</span>
                             <span className="text-zinc-500">{plan.status}</span>
                          </p>
                          {plan.note ? (
                            <p className="mt-1 line-clamp-2 text-[10px] font-medium text-zinc-500">{plan.note}</p>
                          ) : null}
                        </div>
                        <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
                        </button>
                        <div className="mt-1.5 grid grid-cols-2 gap-1 border-t border-zinc-200/70 pt-1.5">
                          <button type="button" onClick={() => void loadPlanDetail(plan.id)} className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-1.5 text-[10px] font-bold text-sky-700"><Eye className="h-3 w-3" />Xem</button>
                          {canEdit ? <button type="button" onClick={() => void openEditPlan(plan)} disabled={isLoadingCreate} className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-1.5 text-[10px] font-bold text-amber-700 disabled:opacity-50"><Pencil className="h-3 w-3" />Sửa</button> : null}
                          <button type="button" onClick={event => void openPrintPlan(plan, event.currentTarget)} disabled={Boolean(loadingPrintPlanId)} className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 text-[10px] font-bold text-emerald-700 disabled:opacity-50">{loadingPrintPlanId === plan.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Printer className="h-3 w-3" />}In</button>
                          {canDelete ? <button type="button" onClick={() => void deletePlan(plan)} disabled={deletingPlanId === plan.id} className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-1.5 text-[10px] font-bold text-rose-700 disabled:opacity-50">{deletingPlanId === plan.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}Xóa</button> : null}
                        </div>
                      </div>
                    ))}
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className="min-w-0 overflow-hidden rounded-2xl border-2 border-zinc-900/10 bg-white shadow-sm">
          <div className="border-b border-zinc-200 bg-zinc-50 px-4 py-3">
            <h3 className="text-sm font-black text-zinc-950">Chi tiết kế hoạch</h3>
            {selectedPlan ? (
              <p className="mt-1 text-xs font-semibold text-zinc-600">
                {selectedPlan.code} · {formatProductionPlanPrintDate(selectedPlan.planDate)} · {selectedLines.filter(line => line.nguon !== 'ke_hoach_cv').length} lệnh SX
              </p>
            ) : historyViewTab === 'work' ? (
              <p className="mt-1 text-xs font-semibold text-zinc-500">
                {selectedScheduleDate
                  ? `Lịch làm việc ngày ${formatProductionPlanPrintDate(selectedScheduleDate)}`
                  : 'Sắp xếp, chỉnh sửa và in lịch làm việc nhân sự theo ngày, ca và máy.'}
              </p>
            ) : (
              <p className="mt-1 text-xs font-semibold text-zinc-500">Chọn một bản ghi bên trái để xem chi tiết.</p>
            )}
          </div>
          <div className="border-b border-zinc-200 px-4 py-2">
            <div role="tablist" aria-label="Chi tiết kế hoạch" className="flex flex-wrap gap-2">
              {([
                ['orders', '1. Lệnh SX'],
                ['work', '2. Sắp xếp lịch làm việc'],
                ['workers', '3. Luân chuyển công việc'],
                ['machines', '4. Công việc theo máy'],
                ['materials', '5. Nguyên Vật liệu'],
                ['notes', '6. Ghi chú'],
                ['demo', '7. Hiển thị demo']
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={historyViewTab === value || (value === 'orders' && historyViewTab === 'products')}
                  onClick={() => setHistoryViewTab(value)}
                  className={`rounded-lg border px-3 py-2 text-xs font-bold transition ${
                    (historyViewTab === value || (value === 'orders' && historyViewTab === 'products'))
                      ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  {label}
                  {value === 'notes' && selectedPlan?.note?.trim() ? (
                    <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-amber-400 align-middle" title="Có ghi chú" />
                  ) : null}
                </button>
              ))}
            </div>
          </div>

          {(historyViewTab === 'orders' || historyViewTab === 'products') && (
            <div role="tablist" aria-label="Xem lệnh sản xuất" className="flex gap-2 border-b border-zinc-200 px-4 py-2">
              {([['orders', 'Theo lệnh'], ['products', 'Theo sản phẩm']] as const).map(([value, label]) => (
                <button key={value} type="button" role="tab" aria-selected={historyViewTab === value} onClick={() => setHistoryViewTab(value)} className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${historyViewTab === value ? 'border-sky-600 bg-sky-50 text-sky-700' : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50'}`}>{label}</button>
              ))}
            </div>
          )}
          {historyViewTab === 'demo' ? (
            !selectedPlan ? (
              <p className="px-4 py-10 text-center text-sm font-semibold text-zinc-500">Chọn một kế hoạch để xem demo.</p>
            ) : isLoadingDetail ? (
              <p className="px-4 py-10 text-center text-sm font-semibold text-zinc-400"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Đang tải chi tiết...</p>
            ) : (
              <section className="space-y-3 bg-zinc-100 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-zinc-900">Demo lịch làm việc theo ngày các tổ</h3>
                    <p className="text-xs font-medium text-zinc-500">Bản xem trước ma trận của kế hoạch đang chọn.</p>
                  </div>
                  <span className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-bold text-zinc-600">{historyAllocationLines.length} dòng · {formatProductionPlanPrintDate(selectedPlan.planDate)}</span>
                </div>
                <div className="production-plan-matrix-demo overflow-auto rounded-lg border border-zinc-300 bg-white p-3">
                  <ProductionPlanMatrixPrintSheet
                    lines={historyAllocationLines}
                    planDate={selectedPlan.planDate}
                    planNote={selectedPlan.note}
                    planCode={selectedPlan.code}
                    staffMap={staffMap}
                    machines={historyMachines}
                  />
                </div>
              </section>
            )
          ) : historyViewTab === 'products' ? (() => {
            const groups = new Map<string, { code: string; name: string; unit: string; quantity: number; production: number; orders: Set<string> }>();
            selectedLines.filter(line => line.nguon !== 'ke_hoach_cv').forEach(line => line.products.forEach(product => {
              const code = String(product.productCode || '').trim();
              const name = String(product.productionName || product.productName || '').trim();
              const unit = String(product.unit || '').trim();
              const key = JSON.stringify([code.toLocaleLowerCase('vi'), name.toLocaleLowerCase('vi'), unit.toLocaleLowerCase('vi')]);
              const group = groups.get(key) || { code, name, unit, quantity: 0, production: 0, orders: new Set<string>() };
              group.quantity += parseProductionOrderQuantity(String(product.quantity || ''));
              group.production += parseProductionOrderQuantity(String(product.soLuongDaSx || ''));
              group.orders.add(line.orderCode || line.productionOrderId || line.id);
              groups.set(key, group);
            }));
            const products = [...groups.values()].sort((a, b) => a.code.localeCompare(b.code, 'vi', { numeric: true }) || a.name.localeCompare(b.name, 'vi'));
            return <div className="overflow-x-auto"><table className="w-full text-xs"><thead className="bg-zinc-950 text-left uppercase text-white"><tr><th className="px-3 py-2">Mã SP</th><th className="px-3 py-2">Tên sản xuất</th><th className="px-3 py-2">ĐVT</th><th className="px-3 py-2">Lệnh SX</th><th className="px-3 py-2 text-right">SL kế hoạch</th><th className="px-3 py-2 text-right">Sẽ SX</th></tr></thead><tbody>{products.map(product => <tr key={JSON.stringify([product.code, product.name, product.unit])} className="border-b border-zinc-200"><td className="px-3 py-2 font-mono font-bold">{product.code || '—'}</td><td className="px-3 py-2">{product.name || '—'}</td><td className="px-3 py-2">{product.unit || '—'}</td><td className="px-3 py-2">{[...product.orders].join(', ')}</td><td className="bg-yellow-100 px-3 py-2 text-right font-bold">{formatNumber(product.quantity, 2)}</td><td className="bg-yellow-100 px-3 py-2 text-right font-bold">{formatNumber(product.production, 2)}</td></tr>)}{products.length === 0 && <tr><td colSpan={6} className="px-3 py-8 text-center text-zinc-500">Kế hoạch này chưa có sản phẩm.</td></tr>}</tbody></table></div>;
          })() : historyViewTab === 'work' ? (
            <div className="p-3 space-y-3">
              {selectedPlan || selectedScheduleDate ? (
                <SapXepLichLamViecPanel
                  key={selectedPlan?.planDate || selectedScheduleDate}
                  embedded
                  initialDate={selectedPlan?.planDate || selectedScheduleDate || undefined}
                  reloadToken={scheduleReloadToken}
                  onScheduleSaved={async date => {
                    const response = await fetch('/api/ke-hoach-sx/tu-lich', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ ngay_ke_hoach: date })
                    });
                    const result = await response.json().catch(() => ({}));
                    if (!response.ok) throw new Error(result.error || 'Đã lưu lịch nhưng không tạo được kế hoạch ngày.');
                    await loadPlans();
                    if (result.plan?.id) await loadPlanDetail(String(result.plan.id));
                    setHistoryViewTab('work');
                  }}
                />
              ) : (
                <p className="px-4 py-10 text-center text-sm font-semibold text-zinc-500">
                  Chưa chọn kế hoạch. Chọn một kế hoạch bên trái để xem lịch làm việc.
                </p>
              )}
            </div>
          ) : historyViewTab === 'workers' ? (
            <div className="p-3">
              {!selectedPlan ? (
                <p className="px-4 py-10 text-center text-sm font-semibold text-zinc-500">
                  Chưa chọn kế hoạch. Chọn một kế hoạch bên trái để xem và luân chuyển công việc.
                </p>
              ) : isLoadingDetail ? (
                <p className="px-4 py-10 text-center text-sm font-semibold text-zinc-400">
                  <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                  Đang tải chi tiết...
                </p>
              ) : (
                <WorkAllocationView
                  key={`${selectedPlanId}-workers`}
                  date={selectedPlan.planDate}
                  onEditSchedule={() => setHistoryViewTab('work')}
                  mode="workers"
                  lines={historyAllocationLines}
                  machines={historyMachines}
                  staffMap={staffMap}
                  shifts={historyShifts}
                  onOpenAssignment={canEdit ? worker => { setInitialWorkerAssignment(worker); void openEditPlan(selectedPlan); } : undefined}
                />
              )}
            </div>
          ) : !selectedPlan ? (
            <p className="px-4 py-10 text-center text-sm font-semibold text-zinc-500">Chưa chọn kế hoạch.</p>
          ) : isLoadingDetail ? (
            <p className="px-4 py-10 text-center text-sm font-semibold text-zinc-400">
              <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
              Đang tải chi tiết...
            </p>
          ) : historyViewTab === 'notes' ? (
            <div className="p-4 space-y-4">
              <div className="rounded-xl border-2 border-amber-500 bg-amber-50 p-4 text-amber-950 shadow-sm">
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-950">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-600 shrink-0" />
                  <span>GHI CHÚ CHUNG &amp; YÊU CẦU SẢN XUẤT (LƯU TRONG KẾ HOẠCH)</span>
                  <span className="ml-auto text-[11px] font-semibold text-amber-800">
                    Khung vàng bản in ma trận
                  </span>
                </div>
                <textarea
                  value={historyNoteDraft}
                  onChange={event => {
                    const value = event.target.value;
                    historyNoteDraftRef.current = value;
                    historyNoteDirtyRef.current = true;
                    setHistoryNoteDraft(value);
                    setHistoryNoteStatus('');
                    setPlans(current => current.map(plan => plan.id === selectedPlan.id ? { ...plan, note: value } : plan));
                  }}
                  disabled={!canEdit}
                  rows={4}
                  placeholder="Nhập ghi chú chung và yêu cầu sản xuất..."
                  className="mt-3 w-full resize-y rounded-lg border border-amber-300 bg-white/90 p-3 text-sm font-semibold leading-relaxed text-amber-950 outline-none placeholder:text-amber-700/50 focus:border-amber-600 focus:ring-2 focus:ring-amber-200 disabled:bg-amber-50"
                  aria-label="Ghi chú chung và yêu cầu sản xuất"
                />
                <div className="mt-2 min-h-4 text-right text-[11px] font-semibold text-amber-800" aria-live="polite">
                  {historyNoteStatus || (canEdit ? 'Tự động lưu khi ngừng nhập' : '')}
                </div>
              </div>
            </div>
          ) : historyViewTab === 'materials' ? (
            <div className="p-3">
              <MaterialsView key={selectedPlanId} date={selectedPlan.planDate} lines={historyAllocationLines} shifts={[]} />
            </div>
          ) : historyViewTab === 'machines' ? (
            <div className="p-3">
              <WorkAllocationView
                key={`${selectedPlanId}-machines`}
                date={selectedPlan.planDate}
                onEditSchedule={() => setHistoryViewTab('work')}
                mode="machines"
                lines={historyAllocationLines}
                machines={historyMachines}
                staffMap={staffMap}
                shifts={historyShifts}
                onRequestEdit={canEdit ? () => { void openEditPlan(selectedPlan); } : undefined}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[920px] w-full text-left text-sm">
                <thead className="bg-zinc-950 text-[10px] uppercase tracking-wider text-white">
                  <tr>
                    <th className="px-3 py-2 font-black">STT</th>
                    <th className="px-3 py-2 font-black">Lệnh sản xuất</th>
                    <th className="px-3 py-2 font-black">Máy</th>
                    <th className="px-3 py-2 font-black">Ca</th>
                    <th className="px-3 py-2 font-black">Nhân sự</th>
                    <th className="px-3 py-2 font-black min-w-[200px] max-w-[360px]">Ghi chú</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {historyTabLines.map(line => (
                    <React.Fragment key={line.id}>
                    <tr>
                      <td className="px-3 py-2 font-black text-emerald-700">{line.priority}</td>
                      <td className="px-3 py-2">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${line.nguon === 'ke_hoach_cv' ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800'}`}>{line.nguon === 'ke_hoach_cv' ? 'Kế hoạch CV' : 'Lệnh SX'}</span>
                        <p className="mt-1 font-mono font-bold text-zinc-900">{line.orderCode}</p>
                        {line.nguon !== 'ke_hoach_cv' && line.orderRef !== '-' ? (
                          <p className="text-xs font-semibold text-zinc-500">{line.orderRef}</p>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-zinc-700">{line.machine !== '-' ? line.machine : line.position}</td>
                      <td className="px-3 py-2 text-zinc-700">{line.shift}</td>
                      <td className="px-3 py-2 text-zinc-600">{productionOrderStaffDisplay(line, staffMap)}</td>
                      <td className="px-3 py-2 align-top text-zinc-600 min-w-[200px] max-w-[360px]">
                        <ProductionPlanNoteCell note={line.note} />
                      </td>
                    </tr>
                    {line.nguon !== 'ke_hoach_cv' && line.products.length > 0 ? (
                      <tr className="bg-zinc-50/70">
                        <td />
                        <td colSpan={5} className="px-3 pb-3 pt-1">
                          <table className="w-full text-xs">
                            <thead className="text-[10px] uppercase tracking-wide text-zinc-500">
                              <tr>
                                <th className="px-2 py-1 text-left font-black">Mã SP</th>
                                <th className="px-2 py-1 text-left font-black">Tên sản xuất</th>
                                <th className="px-2 py-1 text-left font-black">ĐVT</th>
                                <th className="bg-yellow-200 px-2 py-1 text-right font-black text-zinc-900">SL kế hoạch</th>
                                <th className="bg-yellow-200 px-2 py-1 text-right font-black text-zinc-900">Sẽ SX</th>
                              </tr>
                            </thead>
                            <tbody>
                              {line.products.map((product, productIndex) => (
                                <tr key={`${line.id}-${product.productCode}-${productIndex}`} className="border-t border-zinc-200/70">
                                  <td className="px-2 py-1 font-mono font-bold text-zinc-900">{product.productCode || '-'}</td>
                                  <td className="px-2 py-1 text-zinc-700">{product.productionName || product.productName || '-'}</td>
                                  <td className="px-2 py-1 text-zinc-600">{product.unit || '-'}</td>
                                  <td className="bg-yellow-100 px-2 py-1 text-right font-black tabular-nums text-zinc-900">{formatNumber(parseProductionOrderQuantity(String(product.quantity || '')), 2)}</td>
                                  <td className="bg-yellow-100 px-2 py-1 text-right font-bold tabular-nums text-zinc-900">{formatNumber(parseProductionOrderQuantity(String(product.soLuongDaSx || '')), 2)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    ) : null}
                    </React.Fragment>
                  ))}
                  {historyTabLines.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center font-semibold text-zinc-500">
                        Kế hoạch này chưa có lệnh SX.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      </div>
      <ProductionPlanModal
        open={showCreateModal}
        initialWorkTab={openWorkEditor}
        initialWorkerAssignment={initialWorkerAssignment}
        onClose={() => {
          setShowCreateModal(false);
          setOpenWorkEditor(false);
          setInitialWorkerAssignment(null);
          setEditingPlan(null);
          setEditLines([]);
          setScheduleReloadToken(prev => prev + 1);
        }}
        onSaved={async result => {
          setShowCreateModal(false);
          setOpenWorkEditor(false);
          setInitialWorkerAssignment(null);
          setEditingPlan(null);
          setEditLines([]);
          setScheduleReloadToken(prev => prev + 1);
          const savedDate = String(result?.planDate || '').trim();
          if (savedDate) {
            setFilterDate(savedDate);
            setToDate('');
            await loadPlans({ ngay: savedDate });
          } else if (filterDate) {
            await loadPlans({ ngay: filterDate });
          } else {
            await loadPlans({ denNgay: toDate });
          }
          if (result?.planId) await loadPlanDetail(result.planId);
        }}
        onOpenWarehouseSlip={() => setShowCreateModal(false)}
        productionOrders={createOrders}
        onProductionOrdersChange={setCreateOrders}
        machines={createMachines}
        editPlanId={editingPlan?.id}
        initialLines={editingPlan ? editLines : undefined}
        initialPlanDate={editingPlan?.planDate}
        initialNote={editingPlan?.note}
        initialMaSo={(editingPlan as any)?.maSo}
        initialNgayLienLac={(editingPlan as any)?.ngayLienLac}
        initialDacTa={(editingPlan as any)?.dacTa}
        staffMap={staffMap}
      />
      <ProductionPlanModal
        open={Boolean(printingPlan)}
        onClose={() => { setPrintingPlan(null); setPrintLines([]); setPrintAnchorElement(null); }}
        onSaved={() => undefined}
        onOpenWarehouseSlip={() => undefined}
        productionOrders={createOrders}
        onProductionOrdersChange={setCreateOrders}
        machines={createMachines}
        editPlanId={printingPlan?.id}
        initialLines={printLines}
        initialPlanDate={printingPlan?.planDate}
        initialNote={printingPlan?.note}
        printOnly
        planCode={printingPlan?.code}
        anchorElement={printAnchorElement}
        staffMap={staffMap}
        triggerPrintAfterPreviewSave={triggerPrintAfterPreviewSave}
        onPrintAfterPreviewSaveHandled={() => setTriggerPrintAfterPreviewSave(false)}
        setPreviewPlanId={setPreviewPlanId}
      />
      <ProductionPlanPrintPreviewModal
        open={Boolean(previewPlanId)}
        staffMap={staffMap}
        planId={previewPlanId}
        onClose={() => setPreviewPlanId('')}
        onAfterSaveAndPrint={() => {
          setTriggerPrintAfterPreviewSave(true);
        }}
      />
    </div>
  );
}

export function ProductionPlanModal({
  open,
  initialWorkTab = false,
  initialWorkerAssignment,
  onClose,
  onSaved,
  onOpenWarehouseSlip,
  productionOrders,
  onProductionOrdersChange,
  machines,
  editPlanId,
  initialLines,
  initialPlanDate,
  initialNote,
  initialMaSo,
  initialNgayLienLac,
  initialDacTa,
  printOnly = false,
  planCode,
  anchorElement,
  staffMap,
  triggerPrintAfterPreviewSave,
  onPrintAfterPreviewSaveHandled,
  setPreviewPlanId
}: {
  open: boolean;
  initialWorkTab?: boolean;
  initialWorkerAssignment?: { id: string; name: string; shift: string; transfer?: boolean } | null;
  onClose: () => void;
  onSaved: (result?: { planId?: string; planDate?: string; planCode?: string }) => void | Promise<void>;
  onOpenWarehouseSlip: () => void;
  productionOrders: ProductionOrderRow[];
  onProductionOrdersChange?: (orders: ProductionOrderRow[]) => void;
  machines: MachineRow[];
  editPlanId?: string;
  initialLines?: ProductionPlanLine[];
  initialPlanDate?: string;
  initialNote?: string;
  initialMaSo?: string;
  initialNgayLienLac?: string;
  initialDacTa?: string;
  printOnly?: boolean;
  planCode?: string;
  anchorElement?: HTMLElement | null;
  staffMap?: Map<string, string>;
  triggerPrintAfterPreviewSave?: boolean;
  onPrintAfterPreviewSaveHandled?: () => void;
  setPreviewPlanId?: (id: string) => void;
}) {
  const { canCreate } = useTabAccess('production-plan-history');
  const [planLines, setPlanLines] = useState<ProductionPlanLine[]>([]);
  const [selectedLineIds, setSelectedLineIds] = useState<Set<string>>(new Set());
  const [excludedProducts, setExcludedProducts] = useState<Set<string>>(new Set());
  const [initialFormSnapshot, setInitialFormSnapshot] = useState<ProductionPlanFormSnapshot | null>(null);
  const checkAllRef = useRef<HTMLInputElement>(null);
  const printPopupRef = useRef<HTMLDivElement>(null);
  const [printPopupPosition, setPrintPopupPosition] = useState({ left: -9999, top: -9999 });
  const [formError, setFormError] = useState('');
  const [isRefreshingOrders, setIsRefreshingOrders] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [pendingPrint, setPendingPrint] = useState(false);
  const [pendingNvlPrint, setPendingNvlPrint] = useState(false);
  const [showNvlPrintSheet, setShowNvlPrintSheet] = useState(false);
  const [isLoadingPlanPrint, setIsLoadingPlanPrint] = useState(false);
  const [isLoadingNvlPrint, setIsLoadingNvlPrint] = useState(false);
  const [printMaterialsByLine, setPrintMaterialsByLine] = useState<Record<string, ProductionOrderMaterialLine[]>>({});
  const [nvlPrintMaterialsByLine, setNvlPrintMaterialsByLine] = useState<
    Record<string, ProductionOrderMaterialLine[]>
  >({});
  const [showMaterialAccountingModal, setShowMaterialAccountingModal] = useState(false);
  const [isLoadingMaterialAccounting, setIsLoadingMaterialAccounting] = useState(false);
  const [materialAccountingError, setMaterialAccountingError] = useState('');
  const [accountingMaterialsByLine, setAccountingMaterialsByLine] = useState<Record<string, ProductionOrderMaterialLine[]>>({});
  const [accountingInventoryMaterials, setAccountingInventoryMaterials] = useState<MaterialRow[]>([]);
  const [showQrPrintModal, setShowQrPrintModal] = useState(false);
  const [planDate, setPlanDate] = useState(todayDateInputValue());
  const [planViewTab, setPlanViewTab] = useState<'orders' | 'work' | 'workers' | 'machines' | 'materials' | 'notes' | 'demo'>(editPlanId || printOnly ? 'orders' : 'work');
  const [savedStaffAssignments, setSavedStaffAssignments] = useState<{ date: string; lines: StaffAssignmentLine[] }>({ date: '', lines: [] });
  const [isLoadingStaffAssignments, setIsLoadingStaffAssignments] = useState(false);
  const [planHeaderNote, setPlanHeaderNote] = useState('');
  const [planMaSo, setPlanMaSo] = useState('');
  const [soTronHints, setSoTronHints] = useState<SoTronProductQtyHint[]>([]);
  const [ptdmOptions, setPtdmOptions] = useState<Array<{ id: string; ten_phieu: string; ma_lenh_sx: string }>>([]);
  const [ptdmDetailAttachments, setPtdmDetailAttachments] = useState<PlanPtdmRef[]>([]);
  const [ptdmDetailInitialId, setPtdmDetailInitialId] = useState('');
  const [expandedPlanLineIds, setExpandedPlanLineIds] = useState<Set<string>>(new Set());
  const [pendingPlanMatrixPrint, setPendingPlanMatrixPrint] = useState(false);
  const [isLoadingRelatedPrint, setIsLoadingRelatedPrint] = useState(false);
  const [relatedPrintData, setRelatedPrintData] = useState<ProductionPlanRelatedReports | null>(null);
  const [relatedPrintOrders, setRelatedPrintOrders] = useState<PrintableProductionOrder[]>([]);
  const [relatedPrintCustomerOrders, setRelatedPrintCustomerOrders] = useState<OrderRow[]>([]);
  const [relatedPrintCatalog, setRelatedPrintCatalog] = useState<ProductRow[]>([]);
  const [relatedPrintConversions, setRelatedPrintConversions] = useState<OrderProductConversion[]>([]);
  const [relatedPrintPlanPreviewData, setRelatedPrintPlanPreviewData] = useState<any>(null);
  const [relatedPrintPlanMaterials, setRelatedPrintPlanMaterials] = useState<PlanPrintMaterialRow[]>([]);
  const [pendingRelatedPrint, setPendingRelatedPrint] = useState(false);
  const [isLoadingAllPrint, setIsLoadingAllPrint] = useState(false);
  const [isPrintAll, setIsPrintAll] = useState(false);
  const [allPrintNvlMaterials, setAllPrintNvlMaterials] = useState<Record<string, ProductionOrderMaterialLine[]>>({});
  const [relatedShiftOptions, setRelatedShiftOptions] = useState<ShiftOption[]>([]);
  const [selectedRelatedShifts, setSelectedRelatedShifts] = useState<string[]>([]);
  const [relatedShiftSummaryRows, setRelatedShiftSummaryRows] = useState<ControlBoardShiftSummaryRow[]>([]);
  const [relatedShiftSummaryFilters, setRelatedShiftSummaryFilters] = useState<{
    dateFrom: string;
    dateTo: string;
    shiftLabel: string;
    staffLabel: string;
    machineLabel?: string;
  } | null>(null);

  const displayLines = useMemo(
    () => {
      const lines = printOnly ? planLines : enrichProductionPlanLines(planLines, productionOrders, machines);
      const ordersById = new Map(productionOrders.map(order => [order.id, order]));
      return lines.filter(line => {
        if (printOnly) return true;
        if (line.nguon !== 'ke_hoach_cv' && !editPlanId && !isActiveProductionPlanOrder(line)) return false;
        if (!parseDateStr(planDate)) return false;
        if (line.nguon !== 'ke_hoach_cv') {
          const order = ordersById.get(line.id);
          const orderDate = order
            ? parseProductionOrderFilterDate(order.ngay_bat_dau || order.ngay_gio_bat_dau || order.startDate)
            : initialPlanDate;
          // Snapshot cũ mất lệnh gốc chỉ thuộc ngày đã lưu, không lan sang ngày khác.
          if (!orderDate || orderDate > planDate) return false;
        }
        if (selectedRelatedShifts.length === 0) return true;
        return String(line.shift || '').split(',').some(shift => selectedRelatedShifts.some(selected => shiftNamesMatch(shift.trim(), selected)));
      });
    },
    [planLines, productionOrders, machines, printOnly, editPlanId, selectedRelatedShifts, planDate, initialPlanDate]
  );
  const planShiftOptions = useMemo(() => {
    const shifts: string[] = [];
    planLines.forEach(line => String(line.shift || '').split(',').forEach(raw => {
      const shift = raw.trim();
      if (shift && shift !== '-' && !shifts.some(existing => shiftNamesMatch(existing, shift))) shifts.push(shift);
    }));
    return shifts.sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
  }, [planLines]);
  const selectedLines = useMemo(
    () => displayLines
      .filter(line => selectedLineIds.has(line.id))
      .map((line, index) => ({ ...line, priority: index + 1, products: line.nguon === 'ke_hoach_cv' ? line.products : line.products.filter((_, productIndex) => !excludedProducts.has(`${line.id}:${productIndex}`)) })),
    [displayLines, selectedLineIds, excludedProducts]
  );
  const plannedProductionTotals = useMemo(() => sumPlannedProduction(selectedLines), [selectedLines]);
  const staffAssignments = useMemo(() => [
    ...expandWorkTaskLines(selectedLines).map(line => ({ ...line, planDate })),
    ...(savedStaffAssignments.date === planDate ? savedStaffAssignments.lines : [])
  ], [selectedLines, planDate, savedStaffAssignments]);
  const tabLines = displayLines.filter(line => planViewTab === 'work' ? line.nguon === 'ke_hoach_cv' : line.nguon !== 'ke_hoach_cv');
  const selectedVisibleLineCount = tabLines.filter(line => selectedLineIds.has(line.id)).length;
  const allLinesSelected = tabLines.length > 0 && selectedVisibleLineCount === tabLines.length;
  const someLinesSelected = selectedVisibleLineCount > 0 && !allLinesSelected;
  const currentFormSnapshot = useMemo<ProductionPlanFormSnapshot>(() => ({
    planLines,
    selectedLineIds: [...selectedLineIds],
    planDate,
    planHeaderNote,
    selectedRelatedShifts
  }), [planLines, selectedLineIds, planDate, planHeaderNote, selectedRelatedShifts]);
  const isFormDirty = useMemo(
    () => Boolean(initialFormSnapshot) &&
      productionPlanSnapshotSignature(currentFormSnapshot) !== productionPlanSnapshotSignature(initialFormSnapshot!),
    [currentFormSnapshot, initialFormSnapshot]
  );

  useEffect(() => {
    if (!open) return;
    const isUpdateFlow = Boolean(editPlanId) && !printOnly;
    const savedLines = initialLines ?? [];
    const nextLines = isUpdateFlow
      ? buildUpdateProductionPlanLines(savedLines, productionOrders, machines)
      : initialLines?.length
        ? initialLines
        : buildInitialProductionPlanLines(productionOrders, machines);
    const initialLinesSnapshot = cloneProductionPlanLines(nextLines);
    const initialIds = (isUpdateFlow ? savedLines : nextLines).map(line => line.id);
    const initialDate = initialPlanDate || todayDateInputValue();
    const initialHeaderNote = initialNote || '';
    const initialShifts = Array.from(new Set(
      (isUpdateFlow ? savedLines : nextLines)
        .map(line => (line.shift || '').trim())
        .filter(shift => shift && shift !== '-')
    ));
    setPlanLines(initialLinesSnapshot);
    setSelectedLineIds(new Set(initialIds));
    // Bản đã lưu chỉ chọn một phần SP của lệnh → các SP còn lại hiện bỏ tick, chọn lại được.
    setExcludedProducts(isUpdateFlow ? computeExcludedPlanProductKeys(savedLines, initialLinesSnapshot) : new Set());
    // Mở sẵn bảng SP của từng lệnh SX để chọn SP / nhập SL kế hoạch ngày ngay.
    setExpandedPlanLineIds(new Set(initialLinesSnapshot.filter(line => line.nguon !== 'ke_hoach_cv').map(line => line.id)));
    setFormError('');
    setDragIndex(null);
    setPendingPrint(false);
    setPendingNvlPrint(false);
    setShowNvlPrintSheet(false);
    setIsLoadingPlanPrint(false);
    setIsLoadingNvlPrint(false);
    setPrintMaterialsByLine({});
    setNvlPrintMaterialsByLine({});
    setShowMaterialAccountingModal(false);
    setIsLoadingMaterialAccounting(false);
    setMaterialAccountingError('');
    setAccountingMaterialsByLine({});
    setAccountingInventoryMaterials([]);
    setShowQrPrintModal(false);
    setPlanDate(initialDate);
    setPlanViewTab(initialWorkerAssignment ? 'workers' : initialWorkTab || (!editPlanId && !printOnly) ? 'work' : 'orders');
    setPlanHeaderNote(initialHeaderNote);
    setPlanMaSo(initialMaSo || '');
    setPendingPlanMatrixPrint(false);
    setIsLoadingRelatedPrint(false);
    setIsLoadingAllPrint(false);
    setIsPrintAll(false);
    setAllPrintNvlMaterials({});
    setRelatedPrintData(null);
    setRelatedPrintOrders([]);
    setRelatedPrintCustomerOrders([]);
    setRelatedPrintCatalog([]);
    setRelatedPrintConversions([]);
    setPendingRelatedPrint(false);
    setSelectedRelatedShifts(initialShifts);
    setInitialFormSnapshot({
      planLines: cloneProductionPlanLines(initialLinesSnapshot),
      selectedLineIds: [...initialIds],
      planDate: initialDate,
      planHeaderNote: initialHeaderNote,
      selectedRelatedShifts: [...initialShifts]
    });
    setRelatedShiftSummaryRows([]);
    setRelatedShiftSummaryFilters(null);

    fetch('/api/cai-dat')
      .then(res => (res.ok ? res.json() : null))
      .then(data => setRelatedShiftOptions(data ? getProductionShiftOptions(normalizeShiftSettings(data)) : []))
      .catch(() => setRelatedShiftOptions([]));
  }, [open, productionOrders, machines, editPlanId, initialLines, initialPlanDate, initialNote, initialMaSo, printOnly]);

  useEffect(() => {
    if (!open || printOnly || !parseDateStr(planDate)) return;
    let cancelled = false;
    setSavedStaffAssignments({ date: planDate, lines: [] });
    setIsLoadingStaffAssignments(true);
    loadSavedPlanStaffAssignments(planDate, editPlanId || '')
      .then(lines => { if (!cancelled) setSavedStaffAssignments({ date: planDate, lines }); })
      .catch(error => { if (!cancelled) console.warn('Không tải được phân công đã lưu.', error); })
      .finally(() => { if (!cancelled) setIsLoadingStaffAssignments(false); });
    return () => { cancelled = true; };
  }, [open, printOnly, planDate, editPlanId]);

  useEffect(() => {
    if (!open || editPlanId || printOnly || initialMaSo) return;
    let cancelled = false;
    fetch('/api/ke-hoach-sx/next-ma-so')
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Không thể lấy mã số tiếp theo.');
        if (!cancelled) setPlanMaSo(String(data.ma_so || '1'));
      })
      .catch(error => {
        if (!cancelled) setFormError(error.message || 'Không thể lấy mã số tiếp theo.');
      });
    return () => { cancelled = true; };
  }, [open, editPlanId, printOnly, initialMaSo, productionOrders, machines]);

  useEffect(() => {
    if (checkAllRef.current) checkAllRef.current.indeterminate = someLinesSelected;
  }, [someLinesSelected]);

  useEffect(() => {
    if (!open || !printOnly || !anchorElement) return;

    const updatePosition = () => {
      if (!anchorElement.isConnected) return;
      const anchorRect = anchorElement.getBoundingClientRect();
      const popupWidth = printPopupRef.current?.offsetWidth || 360;
      const popupHeight = printPopupRef.current?.offsetHeight || 320;
      const gap = 8;
      const viewportMargin = 8;
      const rightPosition = anchorRect.right + gap;
      const left = rightPosition + popupWidth <= window.innerWidth - viewportMargin
        ? rightPosition
        : Math.max(viewportMargin, anchorRect.left - gap - popupWidth);
      const top = Math.min(
        Math.max(viewportMargin, anchorRect.top),
        Math.max(viewportMargin, window.innerHeight - popupHeight - viewportMargin)
      );
      setPrintPopupPosition({ left, top });
    };

    const frame = window.requestAnimationFrame(updatePosition);
    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updatePosition);
    if (printPopupRef.current) resizeObserver?.observe(printPopupRef.current);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, printOnly, anchorElement]);

  const staffAssignmentRows = useMemo(() => {
    const rows: Array<{
      key: string;
      staff: string;
      shift: string;
      machine: string;
      order: string;
    }> = [];

    expandWorkTaskLines(displayLines).forEach((line, lineIndex) => {
      const shiftLabel = line.shift && line.shift !== '-' ? line.shift : 'Chưa phân ca';
      const machineLabel = line.position && line.position !== '-' ? line.position : '-';
      const orderLabel = line.nguon === 'ke_hoach_cv' ? `${line.congViec || 'Công việc'} · ${line.workTime || ''}` : line.code || '-';
      const names = String(line.staff || '')
        .split(/[,;/]/)
        .map(name => name.trim())
        .filter(name => name && name !== '-');

      if (names.length === 0) {
        rows.push({
          key: `${line.id}-${lineIndex}-none`,
          staff: 'Chưa phân công',
          shift: shiftLabel,
          machine: machineLabel,
          order: orderLabel
        });
        return;
      }

      names.forEach((name, index) => {
        rows.push({
          key: `${line.id}-${lineIndex}-${index}`,
          staff: name,
          shift: shiftLabel,
          machine: machineLabel,
          order: orderLabel
        });
      });
    });

    return rows.sort((a, b) => {
      const staffCompare = a.staff.localeCompare(b.staff, 'vi');
      if (staffCompare !== 0) return staffCompare;
      return a.shift.localeCompare(b.shift, 'vi', { numeric: true });
    });
  }, [displayLines]);

  const allPrintNvlGroups = useMemo(() => {
    if (!isPrintAll || displayLines.length === 0) return [];
    return buildProductionPlanNvlPrintGroups(displayLines, allPrintNvlMaterials);
  }, [isPrintAll, displayLines, allPrintNvlMaterials]);

  useEffect(() => {
    if (!triggerPrintAfterPreviewSave) return;
    (async () => {
      await handlePrintAfterPreviewSaved();
      onPrintAfterPreviewSaveHandled?.();
    })();
  }, [triggerPrintAfterPreviewSave]);

  useEffect(() => {
    if (!pendingPrint || displayLines.length === 0) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      waitForPrintImagesReady().then(() => {
        if (cancelled) return;
        window.print();
      });
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pendingPrint, displayLines]);

  useEffect(() => {
    if (!pendingNvlPrint || displayLines.length === 0) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      waitForPrintImagesReady().then(() => {
        if (cancelled) return;
        window.print();
      });
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pendingNvlPrint, displayLines]);

  useEffect(() => {
    if (!pendingPlanMatrixPrint || displayLines.length === 0) return;
    document.body.classList.add('production-plan-matrix-print-active');
    let cancelled = false;
    const timer = window.setTimeout(() => {
      waitForPrintImagesReady().then(() => {
        if (cancelled) return;
        window.print();
      });
    }, 150);
    return () => {
      cancelled = true;
      document.body.classList.remove('production-plan-matrix-print-active');
      window.clearTimeout(timer);
    };
  }, [pendingPlanMatrixPrint, displayLines]);

  useEffect(() => {
    if (!pendingRelatedPrint && relatedPrintOrders.length === 0 && relatedPrintCustomerOrders.length === 0 && !relatedPrintData && (!isPrintAll || (staffAssignmentRows.length === 0 && displayLines.length === 0))) return;
    document.body.classList.add('production-plan-related-print-active');
    return () => {
      document.body.classList.remove('production-plan-related-print-active');
    };
  }, [pendingRelatedPrint, relatedPrintOrders, relatedPrintCustomerOrders, relatedPrintData, isPrintAll, staffAssignmentRows, displayLines]);

  useEffect(() => {
    if (!pendingRelatedPrint) return;
    if (!relatedPrintData && relatedPrintOrders.length === 0 && relatedPrintCustomerOrders.length === 0 && (!isPrintAll || (staffAssignmentRows.length === 0 && displayLines.length === 0))) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      waitForPrintImagesReady().then(() => {
        if (cancelled) return;
        window.print();
      });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pendingRelatedPrint, relatedPrintData, relatedPrintOrders, relatedPrintCustomerOrders, isPrintAll, staffAssignmentRows, displayLines]);

  useEffect(() => {
    let beforePrintTriggered = false;
    let printCancelTimeout: NodeJS.Timeout | null = null;

    const resetAllPrintState = () => {
      setIsPrintAll(false);
      setAllPrintNvlMaterials({});
      setIsLoadingAllPrint(false);
      setPendingPrint(false);
      setPendingNvlPrint(false);
      setPendingPlanMatrixPrint(false);
      setShowNvlPrintSheet(false);
      setPrintMaterialsByLine({});
      setNvlPrintMaterialsByLine({});
      setPendingRelatedPrint(false);
      setRelatedPrintData(null);
      setRelatedPrintOrders([]);
      setRelatedPrintCustomerOrders([]);
      setRelatedPrintCatalog([]);
    setRelatedPrintConversions([]);
      setRelatedPrintPlanPreviewData(null);
      setRelatedPrintPlanMaterials([]);
      setRelatedShiftSummaryRows([]);
      setRelatedShiftSummaryFilters(null);
    };

    const handleBeforePrint = () => {
      beforePrintTriggered = true;
      printCancelTimeout = window.setTimeout(() => {
        if (beforePrintTriggered) {
          resetAllPrintState();
        }
      }, 1000);
    };

    const handleAfterPrint = () => {
      beforePrintTriggered = false;
      if (printCancelTimeout) clearTimeout(printCancelTimeout);
      resetAllPrintState();
    };

    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      if (printCancelTimeout) clearTimeout(printCancelTimeout);
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, []);

  const reorderLine = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    const fromId = tabLines[fromIndex]?.id;
    const toId = tabLines[toIndex]?.id;
    if (!fromId || !toId) return;
    setPlanLines(prev => {
      const next = [...prev];
      const actualFrom = next.findIndex(line => line.id === fromId);
      const actualTo = next.findIndex(line => line.id === toId);
      if (actualFrom < 0 || actualTo < 0) return prev;
      const [moved] = next.splice(actualFrom, 1);
      next.splice(actualTo, 0, moved);
      return next.map((line, index) => ({ ...line, priority: index + 1 }));
    });
  };

  const moveLine = (index: number, direction: -1 | 1) => {
    reorderLine(index, index + direction);
  };

  const handleSave = async () => {
    if (selectedLines.length === 0) {
      setFormError('Vui lòng chọn ít nhất một lệnh SX hoặc kế hoạch CV.');
      return;
    }
    if (selectedLines.some(line => line.nguon !== 'ke_hoach_cv' && line.products.length === 0)) {
      setFormError('Mỗi lệnh SX được chọn cần có ít nhất một sản phẩm.');
      return;
    }
    if (!parseDateStr(planDate)) {
      setFormError('Ngày kế hoạch không hợp lệ.');
      return;
    }

    setIsSaving(true);
    setFormError('');

    try {
      const res = await fetch('/api/ke-hoach-sx', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editPlanId,
          ngay_ke_hoach: planDate,
          ghi_chu: planHeaderNote.trim(),
          ma_so: planMaSo.trim(),
          ngay_lien_lac: initialNgayLienLac ?? '',
          dac_ta: initialDacTa ?? '',
          items: buildProductionPlanSaveItems(selectedLines)
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Không thể lưu kế hoạch sản xuất.');
      }

      const planId = String(data.planId ?? data.plan?.id ?? editPlanId ?? '').trim();
      const savedPlanDate = String(data.planDate ?? planDate).trim();
      const savedPlanCode = String(data.planCode ?? data.plan?.ma_ke_hoach ?? '').trim();
      await onSaved({ planId, planDate: savedPlanDate, planCode: savedPlanCode });
      onClose();
    } catch (error: any) {
      setFormError(error.message || 'Không thể lưu kế hoạch sản xuất.');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePrint = async () => {
    if (displayLines.length === 0) return;
    if (!editPlanId) {
      setFormError('Vui lòng chọn kế hoạch cần in.');
      return;
    }
    setPreviewPlanId?.(editPlanId);
  };

  const handlePrintAfterPreviewSaved = async () => {
    try {
      setPrintMaterialsByLine(await loadProductionPlanMaterials(displayLines));
      setPendingPrint(true);
    } catch (error: any) {
      setFormError(error.message || 'Không thể tải thành phần sản phẩm để in kế hoạch.');
    }
  };

  const handlePrintNvl = async () => {
    if (displayLines.length === 0) return;
    if (!displayLines.some(line => line.nguon !== 'ke_hoach_cv')) {
      setFormError('Kế hoạch chỉ có công việc CV, không có NVL để in.');
      return;
    }
    const missingPtdm = displayLines.filter(line => line.nguon !== 'ke_hoach_cv' && !(line.danhSachPtdm || []).length);
    if (missingPtdm.length > 0) {
      setFormError(
        `Cần gắn ít nhất 1 phiếu PTĐM trước khi in NVL (thiếu: ${missingPtdm.map(l => l.code).join(', ')}).`
      );
      return;
    }
    setIsLoadingNvlPrint(true);
    setFormError('');

    try {
      setNvlPrintMaterialsByLine(await loadProductionPlanMaterials(displayLines));
      setShowNvlPrintSheet(true);
      setPendingNvlPrint(true);
    } catch (error: any) {
      setFormError(error.message || 'Không thể tải thành phần NVL để in phiếu.');
    } finally {
      setIsLoadingNvlPrint(false);
    }
  };

  const executeRelatedPrint = async (options: { isAll?: boolean } = {}) => {
    const isAll = Boolean(options.isAll);
    if (!planDate) {
      setFormError(`Vui lòng chọn ngày kế hoạch trước khi ${isAll ? 'in tất cả' : 'in các phiếu liên quan'}.`);
      return;
    }
    if (isAll) {
      setIsLoadingAllPrint(true);
      setIsPrintAll(true);
    } else {
      setIsLoadingRelatedPrint(true);
      setIsPrintAll(false);
    }
    setFormError('');

    try {
      if (isAll) {
        try {
          if (displayLines.some(line => line.nguon !== 'ke_hoach_cv')) {
            setAllPrintNvlMaterials(await loadProductionPlanMaterials(displayLines));
          }
        } catch {
          setAllPrintNvlMaterials({});
        }
      }

      // Tải dữ liệu preview (chứa dữ liệu đã sửa từ ke_hoach_san_xuat_chi_tiet) để render phiếu kế hoạch sản xuất
      if (editPlanId) {
        try {
          const previewRes = await fetch(`/api/ke-hoach-sx/${editPlanId}/print-preview`);
          const previewData = await previewRes.json().catch(() => ({}));
          if (previewRes.ok) {
            setRelatedPrintPlanPreviewData(previewData);
          }
        } catch (e) {
          // Nếu lỗi, tiếp tục mà không cập nhật relatedPrintPlanPreviewData
        }
        try {
          setRelatedPrintPlanMaterials(
            await loadAggregatedPlanMaterialsFromPtdm(
              displayLines.map(line => ({
                orderCode: line.code,
                shift: line.shift || '—',
                products: (line.products.length
                  ? line.products
                  : [{ productCode: line.productCode, quantity: line.quantity, soLuongDaSx: '0' }]
                ).map(product => ({
                  productId: product.productId,
                  productCode: product.productCode,
                  quantity: product.quantity,
                  soLuongDaSx: product.soLuongDaSx,
                  unit: product.unit,
                  tlCuon: product.tlCuon,
                  tlTam: product.tlTam,
                  kg1Sp: product.kg1Sp,
                  totalKg: product.tongKg,
                  orderQuantity: product.soLuongLenh,
                  conversionResults: product.conversionResults
                })),
                danhSachPtdm: line.danhSachPtdm || []
              }))
            )
          );
        } catch {
          setRelatedPrintPlanMaterials([]);
        }
      }

      const machineSet = new Set<string>();
      displayLines.forEach(line => {
        const position = (line.position || '').trim();
        if (position && position !== '-') machineSet.add(position);
        const order = productionOrders.find(item => item.id === line.id);
        const orderMachine = (order?.machine || '').trim();
        if (orderMachine && orderMachine !== '-') machineSet.add(orderMachine);
      });
      const shifts = selectedRelatedShifts.length > 0 ? selectedRelatedShifts : [];
      const planMachines = Array.from(machineSet);

      const ordersToPrint = displayLines
        .map(line => productionOrders.find(order => order.id === line.id))
        .filter((order): order is ProductionOrderRow => Boolean(order));

      const [productCatalog, productConversions] = await Promise.all([
        loadProductionOrderProductCatalog(),
        loadProductionOrderProductConversions()
      ]);
      const orderRefs = collectProductionPlanOrderRefs([
        ...displayLines.map(line => line.orderRef),
        ...ordersToPrint.map(order => order.orderRef)
      ]);
      const [data, orderRes] = await Promise.all([
        loadProductionPlanRelatedReports(planDate, shifts, productCatalog),
        fetch('/api/don-hang')
      ]);

      let customerOrders: OrderRow[] = [];
      const orderData = await orderRes.json().catch(() => ({}));
      const allOrders = orderRes.ok ? normalizeOrders(orderData) : [];
      if (allOrders.length > 0) {
        customerOrders = resolveCustomerOrdersForPrint(allOrders, orderRefs);
        if (customerOrders.length === 0) {
          const linkedCodes = new Set(
            ordersToPrint.flatMap(order => splitProductionOrderRefs(order.orderRef))
          );
          if (linkedCodes.size > 0) {
            customerOrders = allOrders.filter(order => {
              const code = (order.orderCode || '').trim();
              return linkedCodes.has(code) || linkedCodes.has(code.toUpperCase());
            });
          }
        }
        if (customerOrders.length === 0) {
          // Không khớp được mã đơn hàng cụ thể — vẫn in kèm đơn hàng cùng ngày kế hoạch thay vì bỏ trống.
          customerOrders = filterOrdersForProductionDate(allOrders, ordersToPrint, planDate);
        }
      }

      const printableOrders = (
        await Promise.allSettled(
          ordersToPrint.map(async order => {
            const [{ materials, product }, machineLabel] = await Promise.all([
              loadProductionOrderPrintMaterials(order),
              resolveProductionOrderMachineLabel(order.machine)
            ]);
            return { order, materials, machineLabel, product } as PrintableProductionOrder;
          })
        )
      )
        .filter((result): result is PromiseFulfilledResult<PrintableProductionOrder> => result.status === 'fulfilled')
        .map(result => result.value);

      if (data.isEmpty && printableOrders.length === 0 && customerOrders.length === 0 && (!isAll || (staffAssignmentRows.length === 0 && displayLines.length === 0))) {
        setFormError('Không tìm thấy lệnh sản xuất hay phiếu nào liên quan tới ngày/ca của kế hoạch để in.');
        return;
      }

      setRelatedPrintCatalog(productCatalog);
      setRelatedPrintConversions(productConversions);
      setRelatedPrintCustomerOrders(customerOrders);
      setRelatedPrintOrders(applyWarehouseActualQuantities(printableOrders, data.warehouseSlips));
      setRelatedPrintData(data);

      // BẢNG TỔNG HỢP THEO CA (đặt trang đầu tiên)
      try {
        const [settingRes, materialRes] = await Promise.all([fetch('/api/cai-dat'), fetch('/api/kho-nvl')]);
        const settingData = await settingRes.json().catch(() => ({}));
        const shiftSettings = normalizeShiftSettings(settingData);
        const materialData = await materialRes.json().catch(() => ({}));
        const materials = materialRes.ok ? normalizeMaterialsInventory(materialData) : [];

        const productionOrderRefs = ordersToPrint.map(order => ({
          startDate: order.startDate,
          shift: order.shift,
          productCode: order.productCode,
          productName: order.productName,
          quantity: order.quantity,
          unit: order.unit,
          products: getProductionOrderProductLines(order).map(line => ({
            productCode: line.productCode,
            productName: line.productName,
            quantity: line.quantity,
            unit: line.unit
          }))
        }));

        const warehouseMovements = data.warehouseSlips.flatMap(slip =>
          slip.lines.map(line => ({
            id: `${slip.slipCode || slip.slipDate}-${line.code}`,
            slipCode: slip.slipCode || '',
            slipDate: slip.slipDate || planDate,
            shift: slip.shift || '',
            slipType: slip.slipType,
            warehouseKind: slip.warehouseKind,
            itemCode: line.code,
            itemName: line.name,
            unit: line.unit,
            quantity: line.quantity,
            createdBy: slip.createdBy || ''
          }))
        );

        const summaryRows = buildControlBoardShiftSummary({
          shiftSettings,
          productionOrders: productionOrderRefs,
          products: productCatalog.map(product => ({ code: product.code, totalWeight: product.totalWeight })),
          materials: materials.map(material => ({ code: material.code, totalWeight: material.totalWeight })),
          acceptanceReports: data.acceptance,
          warehouseMovements,
          weighingRecords: data.weighing,
          damagedRecords: [...data.damaged, ...data.damagedDefective],
          machineNvlReports: data.machineNvl,
          dateFrom: planDate,
          dateTo: planDate
        }).filter(row => selectedRelatedShifts.length === 0 || selectedRelatedShifts.some(shift => shiftNamesMatch(shift, row.ca)));

        setRelatedShiftSummaryRows(summaryRows);
        setRelatedShiftSummaryFilters({
          dateFrom: planDate,
          dateTo: planDate,
          shiftLabel: selectedRelatedShifts.length > 0 ? selectedRelatedShifts.join(', ') : 'Tất cả ca',
          staffLabel: 'Tất cả nhân viên'
        });
      } catch {
        setRelatedShiftSummaryRows([]);
        setRelatedShiftSummaryFilters(null);
      }

      setPendingRelatedPrint(true);

      const messages: string[] = [];
      if (data.errors.length > 0) {
        messages.push(`Một số loại lỗi khi tải: ${data.errors.join(', ')}.`);
      }
      const droppedByShift = data.diagnostics.filter(d => d.matched === 0 && d.dayTotal > 0);
      if (droppedByShift.length > 0) {
        messages.push(
          `Một số loại phiếu có dữ liệu trong ngày nhưng chưa khớp ca/máy: ${droppedByShift
            .map(d => `${d.label} (${d.dayTotal})`)
            .join(', ')}.`
        );
      }
      const foundSummary = data.diagnostics
        .filter(d => d.matched > 0)
        .map(d => `${d.label}: ${d.matched}`)
        .join(', ');
      if (foundSummary) {
        messages.push(`Đã tải: ${foundSummary}.`);
      }
      messages.push(`Đơn hàng: ${customerOrders.length}.`);
      if (messages.length > 0) {
        setFormError(messages.join(' '));
      }
    } catch (error: any) {
      setFormError(error.message || `Không thể tải dữ liệu để ${isAll ? 'in tất cả' : 'in các phiếu liên quan'}.`);
    } finally {
      if (isAll) {
        setIsLoadingAllPrint(false);
      } else {
        setIsLoadingRelatedPrint(false);
      }
    }
  };

  const handlePrintRelated = () => executeRelatedPrint({ isAll: false });
  const handlePrintAll = () => executeRelatedPrint({ isAll: true });

  const loadMaterialAccounting = async () => {
    if (displayLines.length === 0) return;
    setIsLoadingMaterialAccounting(true);
    setMaterialAccountingError('');

    try {
      const [materialsByLine, inventoryRes] = await Promise.all([
        loadProductionPlanMaterials(displayLines),
        fetch('/api/kho-nvl')
      ]);
      const inventoryData = await inventoryRes.json().catch(() => ({}));
      if (!inventoryRes.ok) {
        throw new Error(inventoryData.error || 'Không thể tải Kho NVL để tra Tổng kg.');
      }

      setAccountingMaterialsByLine(materialsByLine);
      setAccountingInventoryMaterials(normalizeMaterialsInventory(inventoryData));
    } catch (error: any) {
      setMaterialAccountingError(error.message || 'Không thể tải thành phần sản phẩm để hạch toán NVL.');
    } finally {
      setIsLoadingMaterialAccounting(false);
    }
  };

  const handleOpenMaterialAccounting = () => {
    if (displayLines.length === 0) return;
    setShowMaterialAccountingModal(true);
    void loadMaterialAccounting();
  };

  const handleExportWarehouseSlip = (materialLines: ProductionPlanWarehouseExportLine[], shift: string) => {
    if (materialLines.length === 0) {
      setMaterialAccountingError('Vui lòng nhập khối lượng xuất dự kiến lớn hơn 0 cho ít nhất một NVL trong ca này.');
      return;
    }

    const shiftOrderCount =
      normalizeProductionPlanShift(shift) === 'Tất cả các ca'
        ? displayLines.length
        : displayLines.filter(
            line => normalizeProductionPlanShift(line.shift) === normalizeProductionPlanShift(shift)
          ).length;

    const shiftLines =
      normalizeProductionPlanShift(shift) === 'Tất cả các ca'
        ? displayLines
        : displayLines.filter(
            line => normalizeProductionPlanShift(line.shift) === normalizeProductionPlanShift(shift)
          );

    const resolvedShift =
      normalizeProductionPlanShift(shift) === 'Tất cả các ca'
        ? [...new Set(shiftLines.map(line => normalizeProductionPlanShift(line.shift)).filter(Boolean))].join(', ')
        : normalizeProductionPlanShift(shift);

    const draft: WarehouseSlipPrefillDraft = {
      slipType: 'xuat',
      warehouseKind: 'nvl',
      slipDate: planDate,
      createdAt: Date.now(),
      reason: resolvedShift ? `Xuất NVL theo kế hoạch sản xuất - ${resolvedShift}` : 'Xuất NVL theo kế hoạch sản xuất',
      note: resolvedShift
        ? `Tạo từ hạch toán định mức NVL (${resolvedShift}, ${shiftOrderCount} lệnh SX).`
        : `Tạo từ hạch toán định mức NVL (${shiftOrderCount} lệnh SX).`,
      createdBy: '',
      productionOrderRef: [...new Set(shiftLines.map(line => line.code).filter(code => code && code !== '-'))].join(
        ', '
      ),
      machine: [...new Set(shiftLines.map(line => line.position).filter(value => value && value !== '-'))].join(', '),
      shift: resolvedShift,
      recipient: [...new Set(shiftLines.map(line => line.staff).filter(value => value && value !== '-'))].join(', '),
      lines: materialLines.map(line => ({
        code: line.code,
        name: line.name,
        unit: line.unit,
        quantity: String(roundNplNumber(line.actualQuantity)),
        quotaQuantity: String(roundNplNumber(line.quotaQuantity)),
        suggestedQuantity: String(roundNplNumber(line.suggestedQuantity)),
        unitPrice: '',
        lineNote: ''
      }))
    };

    localStorage.setItem(STORAGE_WAREHOUSE_SLIP_DRAFT_KEY, JSON.stringify(draft));
    setShowMaterialAccountingModal(false);
    onClose();
    onOpenWarehouseSlip();
  };

  /** Phân công công nhân ngay tại tab "Công nhân": thêm vào việc có sẵn hoặc tạo kế hoạch CV mới. */
  const assignWorkerToPlan = async (assignment: WorkerAssignment) => {
    const aliases = assignment.aliases?.length ? assignment.aliases : [assignment.workerRef];
    const same = (item: string) => aliases.some(alias => alias.toLocaleLowerCase('vi') === item.toLocaleLowerCase('vi'));
    const split = (staff: string) => staff.split(/[,;|\n]+/).map(item => item.trim()).filter(item => item && item !== '-' && item !== 'Chưa phân công');
    const addRef = (staff: string) => {
      const parts = split(staff);
      return (parts.some(same) ? parts : [...parts, assignment.workerRef]).join(', ');
    };
    const removeRef = (staff: string) => split(staff).filter(item => !same(item)).join(', ');
    const applyStaff = (line: ProductionPlanLine, ref: { lineId: string; taskId?: string }, change: (staff: string) => string): ProductionPlanLine => {
      if (line.id !== ref.lineId) return line;
      if (line.nguon !== 'ke_hoach_cv') return { ...line, staff: change(line.staff) };
      const tasks = workTasksForLine(line).map(task => (task.id === ref.taskId ? { ...task, staff: change(task.staff) } : task));
      return { ...line, workTasks: tasks, staff: workTaskSummary(tasks).staff };
    };
    const { target, from } = assignment;
    const currentLines = planLines;
    const baseLines = from ? currentLines.map(line => applyStaff(line, from, removeRef)) : currentLines;
    const nextLines = baseLines.map(line => applyStaff(line, target, addRef));
    setPlanLines(nextLines);
    // Đồng bộ lịch làm việc với công việc đã chọn.
    const targetLine = nextLines.find(line => line.id === target.lineId);
    const machine = targetLine?.position || '';
    const shift = targetLine?.shift || assignment.shift;
    if (!planDate || !shift || !machine.trim()) return;
    try {
      const machineRow = machines.find(item => [item.id, item.code, item.name].some(value => String(value || '').trim().toLocaleLowerCase('vi') === machine.trim().toLocaleLowerCase('vi')));
      const machineCode = machineRow?.code || machineRow?.id || machine;
      const scheduleResponse = await fetch('/api/phan-cong-nhan-su');
      if (!scheduleResponse.ok) throw new Error('Không đọc được lịch làm việc để đồng bộ phân công.');
      const scheduleData = await scheduleResponse.json();
      const scheduleItems = Array.isArray(scheduleData.items) ? scheduleData.items : [];
      const groupRows = (code: string, date: string, groupShift: string) => scheduleItems.filter((row: any) =>
        String(row.ma_may || '') === code && String(row.ngay_lam_viec || '').slice(0, 10) === date && shiftNamesMatch(String(row.ca_lam_viec || row.ca || ''), groupShift)
      );
      const existingRows = groupRows(machineCode, planDate, shift);
      const byStaff = new Map<string, any>(existingRows.map((row: any) => [String(row.ma_nhan_su || ''), row]));
      const workerCode = assignment.workerRef;
      const sourceLine = assignment.from ? currentLines.find(line => line.id === assignment.from!.lineId) : undefined;
      const sourceMachineText = sourceLine?.position || '';
      const sourceMachine = machines.find(item => [item.id, item.code, item.name].some(value => String(value || '').trim().toLocaleLowerCase('vi') === sourceMachineText.trim().toLocaleLowerCase('vi')));
      const sourceCode = sourceMachine?.code || sourceMachine?.id || sourceMachineText;
      const sourceShift = sourceLine?.shift || shift;
      if (assignment.from && sourceCode && (sourceCode !== machineCode || !shiftNamesMatch(sourceShift, shift))) {
        const sourceRows = groupRows(sourceCode, planDate, sourceShift).filter((row: any) => String(row.ma_nhan_su || '') !== workerCode);
        const sourceResponse = await fetch('/api/phan-cong-nhan-su/nhom', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ma_may: sourceCode, may: sourceMachine?.name || sourceMachineText, ngay_lam_viec: planDate, ca_lam_viec: sourceShift,
            nhan_su: sourceRows.map((row: any) => ({ vai_tro: row.vai_tro || '', ma_nhan_su: row.ma_nhan_su, thoi_gian_bat_dau: row.thoi_gian_bat_dau || '', thoi_gian_ket_thuc: row.thoi_gian_ket_thuc || '', ghi_chu: row.ghi_chu || '', removable: Boolean(row.removable) })) })
        });
        if (!sourceResponse.ok) throw new Error('Không gỡ được nhân sự khỏi lịch cũ khi điều chuyển.');
      }
      const existing = byStaff.get(workerCode);
      byStaff.set(workerCode, {
        vai_tro: existing?.vai_tro || '', ma_nhan_su: workerCode,
        thoi_gian_bat_dau: existing?.thoi_gian_bat_dau || '',
        thoi_gian_ket_thuc: existing?.thoi_gian_ket_thuc || '',
        ghi_chu: existing?.ghi_chu || '', removable: Boolean(existing?.removable)
      });
      const saveResponse = await fetch('/api/phan-cong-nhan-su/nhom', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ma_may: machineCode, may: machineRow?.name || machine, ngay_lam_viec: planDate, ca_lam_viec: shift,
          nhan_su: [...byStaff.values()] })
      });
      const saveData = await saveResponse.json().catch(() => ({}));
      if (!saveResponse.ok) throw new Error(saveData.error || 'Không lưu được lịch làm việc đồng bộ.');
      setSavedStaffAssignments(current => ({ date: planDate, lines: [...current.lines.filter(line => !(line.planDate === planDate && shiftNamesMatch(line.shift, shift) && String(line.position).toLocaleLowerCase('vi') === String(machineRow?.name || machine).toLocaleLowerCase('vi'))), ...[...byStaff.values()].map((row, index) => ({ id: `schedule:${machineCode}:${planDate}:${shift}:${index}`, staff: row.ma_nhan_su, planDate, shift, position: machineRow?.name || machine }))] }));
    } catch (error) {
      console.warn('Không đồng bộ được lịch làm việc.', error);
    }
  };

  /** Xóa phân công của một công nhân trong ca: gỡ khỏi lệnh SX; CV chỉ còn mình thì xóa dòng/task. */
  const removeWorkerAssignments = (worker: { id: string; name: string; shift: string }) => {
    const aliases = [worker.id, worker.name];
    const same = (item: string) => aliases.some(alias => alias.toLocaleLowerCase('vi') === item.toLocaleLowerCase('vi'));
    const split = (staff: string) => staff.split(/[,;|\n]+/).map(item => item.trim()).filter(item => item && item !== '-' && item !== 'Chưa phân công');
    const removeRef = (staff: string) => split(staff).filter(item => !same(item)).join(', ');
    setPlanLines(current => {
      const next: ProductionPlanLine[] = [];
      for (const line of current) {
        const inShift = !worker.shift || String(line.shift || '').split(/[,;|\n]+/).some(value => shiftNamesMatch(value.trim(), worker.shift));
        if (!inShift) {
          next.push(line);
          continue;
        }
        if (line.nguon !== 'ke_hoach_cv') {
          next.push({ ...line, staff: removeRef(line.staff) });
          continue;
        }
        const tasks = workTasksForLine(line)
          .map(task => ({ ...task, staff: removeRef(task.staff) }))
          .filter(task => split(task.staff).length > 0);
        if (!tasks.length) continue;
        const summary = workTaskSummary(tasks);
        next.push({ ...line, workTasks: tasks, staff: summary.staff, congViec: summary.congViec });
      }
      return next.map((line, index) => ({ ...line, priority: index + 1 }));
    });
  };

  /** Sửa ngay tại tab công nhân / máy: đổi nhân sự, sửa CV, gắn lệnh SX vào máy, hoặc thêm CV mới. */
  const editMachineWork = (edits: MachineWorkEdit[]) => {
    const resolveMachinePosition = (machineRef: string) => {
      const machine = findMachineByRef(machines, machineRef) || machines.find(item => item.id === machineRef);
      return machine ? resolveMachineDisplayValue(machineSelectValue(machine), machines) || machine.name || machine.code || machineRef : machineRef;
    };
    setPlanLines(current => {
      let next = current;
      for (const edit of edits) {
        if (edit.kind === 'attach_order') {
          const position = resolveMachinePosition(edit.machineId);
          next = next.map(line => (line.id === edit.lineId && line.nguon !== 'ke_hoach_cv'
            ? { ...line, position }
            : line));
          continue;
        }
        if (edit.kind === 'update') {
          next = next.map(line => {
            if (line.id !== edit.lineId) return line;
            if (line.nguon !== 'ke_hoach_cv') return { ...line, staff: edit.staff, note: edit.note };
            const tasks = workTasksForLine(line).map(task => (task.id === edit.taskId
              ? { ...task, staff: edit.staff, description: edit.description, startTime: edit.startTime, endTime: edit.endTime, note: edit.note }
              : task));
            const summary = workTaskSummary(tasks);
            return { ...line, workTasks: tasks, staff: summary.staff, congViec: summary.congViec };
          });
        }
      }
      return next;
    });
  };

  const updateLineNote = (lineId: string, note: string) => {
    setPlanLines(prev => prev.map(line => (line.id === lineId ? { ...line, note } : line)));
  };

  const updateLineProductQty = (
    lineId: string,
    productIndex: number,
    patch: Partial<Pick<OrderProductLine, 'quantity' | 'soLuongDaSx' | 'note' | 'soLuongBac' | 'soLuongTrung' | 'soLuongNam'>>
  ) => {
    setPlanLines(prev =>
      prev.map(line => {
        if (line.id !== lineId) return line;
        const products = line.products.map((product, index) => {
          if (index !== productIndex) return product;
          const updated = { ...product, ...patch };
          if (['soLuongBac', 'soLuongTrung', 'soLuongNam'].some(key => key in patch)) {
            updated.quantity = String(
              parseProductionOrderQuantity(String(updated.soLuongBac || '')) +
              parseProductionOrderQuantity(String(updated.soLuongTrung || '')) +
              parseProductionOrderQuantity(String(updated.soLuongNam || ''))
            );
          }
          return updated;
        });
        return {
          ...line,
          products,
          quantity: products[0]?.quantity ?? line.quantity
        };
      })
    );
  };

  const applySoTronDoneHintsToLine = (lineId: string) => {
    setPlanLines(prev =>
      prev.map(line => {
        if (line.id !== lineId) return line;
        const machine = line.position && line.position !== '-' ? line.position : '';
        const shift = line.shift && line.shift !== '-' ? line.shift : '';
        const products = line.products.map(product => {
          const done = aggregateSoTronDoneQty(soTronHints, {
            ma_lenh_sx: line.code,
            san_pham_id: product.productId,
            ma_sp: product.productCode,
            ma_may: machine,
            ca: shift
          });
          return { ...product, soLuongDaSx: String(done) };
        });
        return { ...line, products };
      })
    );
  };

  /** Tải lại lệnh SX mới nhất và đồng bộ vào các dòng kế hoạch (giữ ghi chú / PTĐM / SL đã nhập). */
  const refreshFromProductionOrders = async () => {
    if (printOnly || isRefreshingOrders) return;
    setIsRefreshingOrders(true);
    setFormError('');
    try {
      const res = await fetch('/api/lenh-sx');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof (data as { error?: string })?.error === 'string'
            ? (data as { error: string }).error
            : 'Không tải được lệnh sản xuất.'
        );
      }
      const orders = normalizeProductionOrders(data);
      onProductionOrdersChange?.(orders);

      const prevOrderLines = planLines.filter(line => line.nguon !== 'ke_hoach_cv');
      const cvLines = planLines.filter(line => line.nguon === 'ke_hoach_cv');
      const nextOrderLines =
        prevOrderLines.length > 0
          ? buildUpdateProductionPlanLines(prevOrderLines, orders, machines)
          : buildInitialProductionPlanLines(orders, machines);
      const nextLines = [
        ...nextOrderLines,
        ...cvLines.map((line, index) => ({
          ...line,
          priority: nextOrderLines.length + index + 1,
          danhSachPtdm: line.danhSachPtdm || []
        }))
      ];

      const excludedByKey = new Set<string>();
      prevOrderLines.forEach(line => {
        line.products.forEach((product, index) => {
          if (excludedProducts.has(`${line.id}:${index}`)) {
            excludedByKey.add(`${line.id}|${planProductKey(product)}`);
          }
        });
      });
      const nextExcluded = new Set<string>();
      nextOrderLines.forEach(line => {
        line.products.forEach((product, index) => {
          if (excludedByKey.has(`${line.id}|${planProductKey(product)}`)) {
            nextExcluded.add(`${line.id}:${index}`);
          }
        });
      });

      setPlanLines(nextLines);
      setExcludedProducts(nextExcluded);
      setSelectedLineIds(current => {
        const next = new Set([...current].filter(id => nextLines.some(line => line.id === id)));
        nextOrderLines.forEach(line => {
          if (!prevOrderLines.some(prev => prev.id === line.id)) next.add(line.id);
        });
        if (next.size === 0) nextOrderLines.forEach(line => next.add(line.id));
        return next;
      });
      setExpandedPlanLineIds(current => {
        const next = new Set([...current].filter(id => nextOrderLines.some(line => line.id === id)));
        nextOrderLines.forEach(line => next.add(line.id));
        return next;
      });
    } catch (error: any) {
      setFormError(error?.message || 'Không lấy được thông tin từ lệnh SX.');
    } finally {
      setIsRefreshingOrders(false);
    }
  };

  const updateLinePtdmIds = (lineId: string, selectedIds: string[]) => {
    setPlanLines(prev =>
      prev.map(line => {
        if (line.id !== lineId) return line;
        const prevById = new Map((line.danhSachPtdm || []).map(item => [item.dinh_muc_id, item]));
        const danhSachPtdm: PlanPtdmRef[] = selectedIds.map(id => {
          const existing = prevById.get(id);
          if (existing) return existing;
          const option = ptdmOptions.find(item => item.id === id);
          return {
            dinh_muc_id: id,
            ten_phieu: option?.ten_phieu || id,
            thoi_gian_gan: '',
            so_luong_ap_dung_theo_sp: defaultPtdmApplyQtys(line.products)
          };
        });
        return { ...line, danhSachPtdm };
      })
    );
  };

  useEffect(() => {
    if (!open || !planDate) {
      setSoTronHints([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/so-tron?ngay=${encodeURIComponent(planDate)}&limit=300`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok || cancelled) return;
        setSoTronHints(parseSoTronQtyHints(data));
      } catch {
        if (!cancelled) setSoTronHints([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, planDate]);

  useEffect(() => {
    if (!open) {
      setPtdmOptions([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/bang-tron-vat-tu-dinh-muc?limit=500');
        const data = await res.json().catch(() => ({}));
        if (!res.ok || cancelled) return;
        const items = Array.isArray(data?.records)
          ? data.records
          : Array.isArray(data?.items)
            ? data.items
            : Array.isArray(data)
              ? data
              : [];
        setPtdmOptions(
          items
            .map((item: Record<string, unknown>) => ({
              id: String(item.id || '').trim(),
              ten_phieu: String(item.ten_phieu || item.id || '').trim(),
              ma_lenh_sx: String(item.ma_lenh_sx || '').trim()
            }))
            .filter((item: { id: string }) => item.id)
        );
      } catch {
        if (!cancelled) setPtdmOptions([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open]);

  const handleReset = () => {
    if (!initialFormSnapshot || !isFormDirty) return;
    setPlanLines(cloneProductionPlanLines(initialFormSnapshot.planLines));
    setSelectedLineIds(new Set(initialFormSnapshot.selectedLineIds));
    setPlanDate(initialFormSnapshot.planDate);
    setPlanHeaderNote(initialFormSnapshot.planHeaderNote);
    setSelectedRelatedShifts([...initialFormSnapshot.selectedRelatedShifts]);
    setDragIndex(null);
    setFormError('');
  };

  if (!open) return null;

  return (
    <>
      <div
        ref={printOnly ? printPopupRef : undefined}
        style={printOnly ? { left: printPopupPosition.left, top: printPopupPosition.top } : undefined}
        role={printOnly ? 'dialog' : undefined}
        aria-modal={printOnly ? false : undefined}
        aria-label={printOnly ? `Chức năng in ${planCode || 'kế hoạch sản xuất'}` : undefined}
        className={printOnly
          ? `fixed z-[80] w-[min(360px,calc(100vw-16px))] ${showMaterialAccountingModal || showQrPrintModal ? 'invisible' : ''}`
          : 'fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/45 p-0 backdrop-blur-sm sm:items-center sm:p-3'}
      >
        <div className={printOnly
          ? 'flex max-h-[calc(100vh-16px)] w-full flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl'
          : 'flex max-h-[97dvh] w-full max-w-[1920px] flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:h-[96dvh] sm:w-[97vw] sm:rounded-2xl'}
        >
          <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-4 sm:px-5">
            <div>
              <h3 className="text-lg font-black text-zinc-950">{printOnly ? 'In kế hoạch sản xuất' : 'Kế hoạch sản xuất'}</h3>
              <p className="mt-1 text-sm font-medium text-zinc-500">
                {printOnly
                  ? `${planCode || 'Kế hoạch'} · ${formatProductionPlanPrintDate(planDate)} · ${displayLines.length} dòng`
                  : 'Lập lệnh SX và công việc ngoài lệnh; xem phân công công nhân/máy, định mức NVL và ghi chú kế hoạch.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50"
            >
              Đóng
            </button>
          </div>

          {printOnly ? (
            <div className="flex flex-col gap-2 p-3 overflow-y-auto max-h-[calc(100vh-100px)]">
              {formError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                  {formError}
                </p>
              )}

              {/* Nút In tất cả nổi bật ở trên cùng */}
              <button
                type="button"
                onClick={handlePrintAll}
                disabled={displayLines.length === 0 || isLoadingAllPrint || isLoadingRelatedPrint}
                title="In tất cả các bộ phiếu của kế hoạch (Kế hoạch SX, Phiếu NVL, Đơn hàng, Lệnh SX và các phiếu liên quan); mỗi bộ nằm gọn trên đúng một trang"
                className="group flex w-full flex-col gap-1 rounded-xl border-2 border-indigo-600 bg-indigo-600 p-3 text-left text-white shadow-md transition hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-sm font-black">
                    {isLoadingAllPrint ? <Loader2 className="h-4 w-4 animate-spin text-white" /> : <Printer className="h-4 w-4 text-white" />}
                    In tất cả
                  </span>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                    Mỗi bộ 1 trang
                  </span>
                </div>
                <p className="text-[11px] font-medium text-indigo-100">
                  Kế hoạch SX · Phiếu NVL · Đơn hàng · Lệnh SX &amp; các phiếu liên quan
                </p>
              </button>

              <div className="my-1 flex items-center gap-2">
                <div className="h-px flex-1 bg-zinc-200" />
                <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                  Hoặc in riêng từng bộ / phiếu
                </span>
                <div className="h-px flex-1 bg-zinc-200" />
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  onClick={handlePrintRelated}
                  disabled={displayLines.length === 0 || isLoadingRelatedPrint || isLoadingAllPrint}
                  title="In gộp tất cả phiếu liên quan (đơn hàng, lệnh SX, tồn NVL, trộn, cân, dừng máy, hàng hỏng, sản lượng, phiếu xuất vật tư) theo ngày + ca của kế hoạch"
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3.5 text-xs font-extrabold text-teal-800 transition hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isLoadingRelatedPrint ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
                  In tất cả phiếu liên quan
                </button>
                <button
                  type="button"
                  onClick={handlePrintNvl}
                  disabled={displayLines.length === 0 || isLoadingNvlPrint}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3.5 text-xs font-extrabold text-sky-800 transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isLoadingNvlPrint ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
                  In phiếu NVL
                </button>
                <button
                  type="button"
                  onClick={() => setPendingPlanMatrixPrint(true)}
                  disabled={displayLines.length === 0}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 text-xs font-extrabold text-indigo-800 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
                  title="In riêng Kế hoạch sản xuất theo mẫu ma trận Lịch làm việc theo ngày các tổ (khổ ngang)"
                >
                  <Printer className="h-4 w-4" />
                  In Kế hoạch SX
                </button>
                <button
                  type="button"
                  onClick={handleOpenMaterialAccounting}
                  disabled={displayLines.length === 0 || isLoadingMaterialAccounting}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 text-xs font-extrabold text-amber-800 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isLoadingMaterialAccounting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardList className="h-4 w-4" />}
                  Định mức NVL
                </button>
                <button
                  type="button"
                  onClick={() => setShowQrPrintModal(true)}
                  disabled={displayLines.length === 0}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3.5 text-xs font-extrabold text-zinc-800 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <QrCode className="h-4 w-4" />
                  In QR
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="min-h-0 flex-1 overflow-auto px-4 py-4 sm:px-5">
            {formError && (
              <p className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">
                {formError}
              </p>
            )}

            {!printOnly && <div className="mb-4 space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
              <div className="grid items-end gap-3 sm:grid-cols-2">
                <label className="space-y-1.5">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Ngày kế hoạch</span>
                  <VnCalendarPicker value={planDate} onChange={setPlanDate} />
                </label>
                <label className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Ghi chú kế hoạch</span>
                    <button
                      type="button"
                      onClick={() => setPlanViewTab('notes')}
                      className="text-[11px] font-bold text-amber-600 transition hover:text-amber-700 hover:underline"
                    >
                      Mở tab Ghi chú →
                    </button>
                  </div>
                  <input
                    type="text"
                    value={planHeaderNote}
                    onChange={event => setPlanHeaderNote(event.target.value)}
                    placeholder="Ghi chú chung khi lưu snapshot (hoặc xem tại tab 5. Ghi chú)"
                    className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                  />
                </label>
              </div>
            </div>}

            {!printOnly && <section className="mb-4 rounded-xl border border-zinc-200 bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-black uppercase tracking-wider text-zinc-500">Lọc theo ca — áp dụng cho các tab Lệnh SX, Lịch làm việc, Luân chuyển công việc, Công việc theo máy và NVL</p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedRelatedShifts([])}
                    className="h-8 rounded-lg border border-zinc-200 bg-white px-3 text-[11px] font-black text-zinc-700 transition hover:bg-zinc-50"
                  >
                    Tất cả ca
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedRelatedShifts([])}
                    className="h-8 rounded-lg border border-zinc-200 bg-white px-3 text-[11px] font-black text-zinc-700 transition hover:bg-zinc-50"
                  >
                    Xóa bộ lọc
                  </button>
                </div>
              </div>

              <div className="mt-2 flex flex-wrap gap-2">
                {(relatedShiftOptions.length > 0 ? relatedShiftOptions : [...new Set([...STANDARD_SHIFTS, ...planShiftOptions])].map(shift => ({ value: shift, label: shift }))).map(opt => {
                  const checked = selectedRelatedShifts.some(item => shiftNamesMatch(item, opt.value));
                  return (
                    <label
                      key={opt.value}
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-extrabold transition ${
                        checked ? 'border-teal-200 bg-teal-50 text-teal-800' : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={event => {
                          const nextChecked = event.target.checked;
                          setSelectedRelatedShifts(current => {
                            const without = current.filter(item => !shiftNamesMatch(item, opt.value));
                            return nextChecked ? [...without, opt.value] : without;
                          });
                        }}
                      />
                      <span>{opt.label || opt.value}</span>
                    </label>
                  );
                })}
              </div>
            </section>}

            {!printOnly && <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-white p-3">
              <div role="tablist" aria-label="Nội dung kế hoạch" className="flex flex-wrap gap-2">
                {([
                  ['orders', '1. Lệnh SX'],
                  ['work', '2. Sắp xếp lịch làm việc'],
                  ['workers', '3. Luân chuyển công việc'],
                  ['machines', '4. Công việc theo máy'],
                  ['materials', '5. Nguyên Vật liệu'],
                  ['notes', '6. Ghi chú'],
                  ['demo', '7. Hiển thị demo']
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    role="tab"
                    aria-selected={planViewTab === value}
                    type="button"
                    onClick={() => setPlanViewTab(value)}
                    className={`rounded-lg border px-3 py-2 text-xs font-bold transition ${
                      planViewTab === value
                        ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                    }`}
                  >
                    {label}
                    {value === 'notes' && planHeaderNote.trim() ? (
                      <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-amber-400 align-middle" title="Có nội dung ghi chú" />
                    ) : null}
                  </button>
                ))}
              </div>
              {planViewTab === 'orders' ? (
                <button
                  type="button"
                  onClick={() => void refreshFromProductionOrders()}
                  disabled={isRefreshingOrders}
                  className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 text-xs font-extrabold text-sky-800 transition hover:bg-sky-100 disabled:opacity-60"
                  title="Tải lại danh sách lệnh SX và cập nhật sản phẩm / máy / ca vào kế hoạch"
                >
                  {isRefreshingOrders ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  Lấy thông tin từ lệnh SX
                </button>
              ) : null}
            </div>}

            {!printOnly && (planViewTab === 'orders' || planViewTab === 'work') && (
              <PlannedProductionTotals totals={plannedProductionTotals} />
            )}
            {!printOnly && isLoadingStaffAssignments && <p className="mb-3 text-xs text-zinc-500">Đang đối chiếu nhân sự trong kế hoạch đã lưu theo ngày, ca và máy…</p>}

            {!printOnly && planViewTab === 'work' && (
              <div className="space-y-3">
                <SapXepLichLamViecPanel embedded initialDate={planDate} onScheduleChanged={(date, machine, shift, rows) => {
                    const machineRow = machines.find(item => [item.id, item.code, item.name].some(value => String(value || '').trim().toLocaleLowerCase('vi') === machine.trim().toLocaleLowerCase('vi')));
                    const machineRefs = new Set([machine, machineRow?.id || '', machineRow?.code || '', machineRow?.name || ''].filter(Boolean).map(value => value.toLocaleLowerCase('vi')));
                    setPlanLines(current => current.map(line => {
                      if (date !== planDate || !shiftNamesMatch(line.shift, shift) || !machineRefs.has(line.position.trim().toLocaleLowerCase('vi'))) return line;
                      return { ...line, staff: rows.map(row => row.ma_nhan_su).join(', ') };
                    }));
                    setSavedStaffAssignments(current => ({ date, lines: [...current.lines.filter(line => !(line.planDate === date && shiftNamesMatch(line.shift, shift) && machineRefs.has(line.position.trim().toLocaleLowerCase('vi')))), ...rows.map((row, index) => ({ id: `schedule:${machine}:${date}:${shift}:${index}`, staff: row.ma_nhan_su, planDate: date, shift, position: machineRow?.name || machine }))] }));
                  }} />
              </div>
            )}

            {!printOnly && planViewTab === 'workers' && (
              <WorkAllocationView
                key="workers"
                date={planDate}
                visibleShifts={selectedRelatedShifts}
                onEditSchedule={() => setPlanViewTab('work')}
                mode="workers"
                lines={displayLines.filter(line => selectedLineIds.has(line.id))}
                machines={machines}
                staffMap={staffMap || new Map()}
                shifts={selectedRelatedShifts.length ? selectedRelatedShifts : [...new Set([...STANDARD_SHIFTS, ...planShiftOptions])]}
                onAssignWorker={assignWorkerToPlan}
                onRemoveWorkerAssignments={removeWorkerAssignments}
                onEditMachineWork={editMachineWork}
                initialAssignment={initialWorkerAssignment}
              />
            )}

            {!printOnly && planViewTab === 'machines' && (
              <WorkAllocationView
                key="machines"
                date={planDate}
                visibleShifts={selectedRelatedShifts}
                onEditSchedule={() => setPlanViewTab('work')}
                mode="machines"
                lines={displayLines.filter(line => selectedLineIds.has(line.id))}
                machines={machines}
                staffMap={staffMap || new Map()}
                shifts={selectedRelatedShifts.length ? selectedRelatedShifts : [...new Set([...STANDARD_SHIFTS, ...planShiftOptions])]}
                onEditMachineWork={editMachineWork}
              />
            )}

            {!printOnly && planViewTab === 'materials' && (
              <MaterialsView date={planDate} lines={displayLines.filter(line => selectedLineIds.has(line.id))} shifts={selectedRelatedShifts} />
            )}

            {!printOnly && planViewTab === 'notes' && (
              <ProductionPlanNotesTab
                note={planHeaderNote}
                onChange={setPlanHeaderNote}
              />
            )}

            {!printOnly && planViewTab === 'demo' && (
              <section className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-100 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-zinc-900">Demo lịch làm việc theo ngày các tổ</h3>
                    <p className="text-xs font-medium text-zinc-500">Xem trước ma trận kế hoạch với các dòng đang chọn.</p>
                  </div>
                  <span className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-bold text-zinc-600">{selectedLines.length} dòng · {planDate ? planDate.split('-').reverse().join('/') : 'Chưa chọn ngày'}</span>
                </div>
                <div className="production-plan-matrix-demo overflow-auto rounded-lg border border-zinc-300 bg-white p-3">
                  <ProductionPlanMatrixPrintSheet
                    lines={selectedLines}
                    planDate={planDate}
                    planNote={planHeaderNote}
                    planCode={planCode}
                    staffMap={staffMap}
                    machines={machines}
                  />
                </div>
              </section>
            )}

            {!printOnly && ['orders'].includes(planViewTab) && (tabLines.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-300 px-4 py-8 text-center text-sm font-semibold text-zinc-500">
                Không có lệnh SX / kế hoạch CV phù hợp ngày kế hoạch và ca đã chọn.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-zinc-200">
                <table className="min-w-[980px] w-full text-left text-sm">
                  <thead className="bg-zinc-950 text-[11px] uppercase tracking-wider text-white">
                    <tr>
                      <th className="w-10 px-2 py-2 text-center font-black">
                        <input
                          ref={checkAllRef}
                          type="checkbox"
                          checked={allLinesSelected}
                          onChange={event => setSelectedLineIds(
                            current => {
                              const next = new Set(current);
                              tabLines.forEach(line => event.target.checked ? next.add(line.id) : next.delete(line.id));
                              return next;
                            }
                          )}
                          className="h-4 w-4 cursor-pointer rounded border-zinc-400 accent-emerald-500 focus:ring-2 focus:ring-emerald-300"
                          aria-label="Chọn tất cả lệnh sản xuất"
                        />
                      </th>
                      <th className="w-8 px-1 py-2 font-black" />
                      <th className="px-2 py-2 font-black">STT</th>
                      <th className="px-2 py-2 font-black">Tên máy</th>
                      <th className="px-2 py-2 font-black">Ca làm việc</th>
                      <th className="px-2 py-2 font-black">Nhân sự</th>
                      <th className="px-2 py-2 font-black">{planViewTab === 'work' ? 'Tên công việc' : 'Lệnh sản xuất'}</th>
                      {planViewTab !== 'work' && <th className="px-2 py-2 font-black">PTĐM</th>}
                      <th className="px-2 py-2 font-black min-w-[200px] max-w-[320px]">Ghi chú</th>
                      <th className="px-2 py-2 font-black">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {tabLines.map((line, index) => {
                      const expanded = expandedPlanLineIds.has(line.id);
                      const ptdmCount = (line.danhSachPtdm || []).length;
                      const linePtdmOptions = ptdmOptions.filter(option => {
                        const tokens = option.ma_lenh_sx.split(',').map(t => t.trim().toUpperCase()).filter(Boolean);
                        return tokens.length === 0 || tokens.includes(line.code.trim().toUpperCase());
                      });
                      return (
                      <React.Fragment key={line.id}>
                      <tr
                        draggable
                        onDragStart={event => {
                          event.dataTransfer.effectAllowed = 'move';
                          event.dataTransfer.setData('text/plain', String(index));
                          setDragIndex(index);
                        }}
                        onDragEnd={() => setDragIndex(null)}
                        onDragOver={event => {
                          event.preventDefault();
                          event.dataTransfer.dropEffect = 'move';
                        }}
                        onDrop={() => {
                          if (dragIndex === null) return;
                          reorderLine(dragIndex, index);
                          setDragIndex(null);
                        }}
                        className={dragIndex === index || selectedLineIds.has(line.id) ? 'bg-emerald-50' : 'hover:bg-zinc-50'}
                      >
                        <td className="w-10 px-2 py-2 text-center">
                          <input
                            type="checkbox"
                            checked={selectedLineIds.has(line.id)}
                            onPointerDown={event => event.stopPropagation()}
                            onChange={event => {
                              const checked = event.target.checked;
                              setSelectedLineIds(current => {
                                const next = new Set(current);
                                if (checked) next.add(line.id);
                                else next.delete(line.id);
                                return next;
                              });
                            }}
                            className="h-4 w-4 cursor-pointer rounded border-zinc-300 accent-emerald-600 focus:ring-2 focus:ring-emerald-200"
                            aria-label={`Chọn dòng kế hoạch ${index + 1}`}
                          />
                        </td>
                        <td className="w-8 px-1 py-2 text-center">
                          {line.nguon !== 'ke_hoach_cv' && <button
                            type="button"
                            onPointerDown={event => event.stopPropagation()}
                            onClick={() => {
                              setExpandedPlanLineIds(current => {
                                const next = new Set(current);
                                if (next.has(line.id)) next.delete(line.id);
                                else next.add(line.id);
                                return next;
                              });
                            }}
                            className="inline-flex h-7 w-7 items-center justify-center rounded border border-zinc-200 text-zinc-600"
                            title={expanded ? 'Thu gọn SL / PTĐM' : 'SL ngày & PTĐM'}
                          >
                            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                          </button>}
                        </td>
                        <td className="px-2 py-2 font-black text-emerald-700">{index + 1}</td>
                        <td className="min-w-44 px-2 py-2 font-semibold text-zinc-800">{line.position || '-'}</td>
                        <td className="min-w-36 px-2 py-2 text-zinc-700">{line.shift && line.shift !== '-' ? line.shift : '-'}</td>
                        <td className="w-72 min-w-60 px-2 py-2 text-zinc-600"><div className="w-64 max-w-full whitespace-normal"><SearchableMultiSelect
                          values={line.staff.split(',').map(value => value.trim()).filter(value => value && value !== '-' && value !== 'Chưa phân công')}
                          onChange={values => setPlanLines(current => current.map(item => item.id === line.id ? { ...item, staff: values.join(', ') } : item))}
                          options={getAvailablePlanStaffIds([...(staffMap?.keys() || [])], { ...line, planDate }, staffAssignments, machines)} allowCustomValues={false}
                          getLabel={id => staffMap?.get(id) || id} getSearchText={id => `${staffMap?.get(id) || ''} ${id}`}
                          placeholder="Chọn nhân sự" maxResults={200}
                        /></div></td>
                        <td className="px-2 py-2 font-mono text-xs font-bold text-zinc-900">
                          <span className="mb-1 inline-block rounded bg-sky-100 px-1.5 py-0.5 text-[10px] text-sky-800">Lệnh SX</span>
                          <span className="block">{line.code}</span>
                        </td>
                        {planViewTab !== 'work' && <td className="px-2 py-2 text-xs font-semibold text-zinc-700">
                          {ptdmCount > 0 ? (
                            <button
                              type="button"
                              onPointerDown={event => event.stopPropagation()}
                              onClick={event => {
                                event.stopPropagation();
                                setPtdmDetailAttachments(line.danhSachPtdm || []);
                                setPtdmDetailInitialId((line.danhSachPtdm || [])[0]?.dinh_muc_id || '');
                              }}
                              className="rounded px-1 py-0.5 font-bold text-emerald-700 underline-offset-2 hover:bg-emerald-50 hover:underline"
                              title="Xem chi tiết phiếu trộn định mức đã gắn"
                            >
                              {ptdmCount} phiếu
                            </button>
                          ) : (
                            <span className="text-zinc-400">Chưa gắn</span>
                          )}
                        </td>}
                        <td className="px-2 py-2 align-top min-w-[200px] max-w-[320px]">
                          <textarea
                            value={line.note}
                            onChange={event => updateLineNote(line.id, event.target.value)}
                            rows={3}
                            className="w-full min-w-[190px] max-w-[320px] rounded-lg border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-700 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                            placeholder="Nhập ghi chú cho lệnh này"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <RowActionsMenu label={`Thao tác dòng ${index + 1}`}>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveLine(index, -1)}
                              disabled={index === 0}
                              className="flex h-7 w-7 items-center justify-center rounded border border-zinc-200 text-zinc-600 disabled:opacity-40"
                              title="Lên"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveLine(index, 1)}
                              disabled={index === tabLines.length - 1}
                              className="flex h-7 w-7 items-center justify-center rounded border border-zinc-200 text-zinc-600 disabled:opacity-40"
                              title="Xuống"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <span className="flex h-7 w-7 items-center justify-center text-zinc-400">
                              <GripVertical className="h-4 w-4" />
                            </span>
                          </div>
                          </RowActionsMenu>
                        </td>
                      </tr>
                      {expanded && line.nguon !== 'ke_hoach_cv' ? (
                        <tr className="bg-zinc-50/80">
                          <td colSpan={10} className="px-3 py-3">
                            <div className="space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-extrabold uppercase tracking-wide text-zinc-600">
                                  SL kế hoạch ngày · Đã SX (sổ trộn) · PTĐM
                                </p>
                                <button
                                  type="button"
                                  onClick={() => applySoTronDoneHintsToLine(line.id)}
                                  className="inline-flex h-8 items-center rounded-lg border border-sky-200 bg-sky-50 px-3 text-xs font-bold text-sky-800 hover:bg-sky-100"
                                >
                                  Lấy đã SX từ sổ trộn
                                </button>
                              </div>
                              <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
                                <table className="min-w-[1680px] w-full text-left text-xs">
                                  <thead className="bg-zinc-100 text-[10px] uppercase text-zinc-600">
                                    <tr>
                                      <th className="px-2 py-1.5">Chọn</th>
                                      <th className="px-2 py-1.5">STT</th>
                                      <th className="px-2 py-1.5">Mã đơn hàng</th>
                                      <th className="px-2 py-1.5">Tên sản xuất</th>
                                      <th className="px-2 py-1.5">Ghi chú</th>
                                      <th className="px-2 py-1.5">ĐVT</th>
                                      <th className="px-2 py-1.5">Tồn kho</th>
                                      <th className="px-2 py-1.5">TL/cuộn</th>
                                      <th className="bg-yellow-200 px-2 py-1.5 text-zinc-900">SL kế hoạch</th>
                                      <th className="px-2 py-1.5">SLSX Bắc</th>
                                      <th className="px-2 py-1.5">SLSX Trung</th>
                                      <th className="px-2 py-1.5">SLSX Nam</th>
                                      <th className="px-2 py-1.5">TL/tấm</th>
                                      <th className="px-2 py-1.5">Tổng TL</th>
                                      <th className="bg-yellow-200 px-2 py-1.5 text-zinc-900">Thực tế SX</th>
                                      <th className="px-2 py-1.5">Còn lại</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {(line.products.length > 0
                                      ? line.products
                                      : [{
                                          productCode: line.productCode,
                                          productName: line.productName,
                                          quantity: line.quantity,
                                          unit: line.unit,
                                          soLuongBac: '0',
                                          soLuongTrung: '0',
                                          soLuongNam: '0',
                                          soLuongDaSx: '0'
                                        }]
                                    ).map((product, productIndex) => {
                                      const planQty = parseProductionOrderQuantity(product.quantity);
                                      const doneQty = parseProductionOrderQuantity(product.soLuongDaSx || '0');
                                      const remain = remainingPlanQty(planQty, doneQty);
                                      const isCuon = /cuộn/i.test(product.unit || '');
                                      const isTam = /tấm/i.test(product.unit || '');
                                      const tlCuon = parseProductionOrderQuantity(String(product.tlCuon || ''));
                                      const tlTam = parseProductionOrderQuantity(String(product.tlTam || ''));
                                      const plannedWeightKg = getPlanProductWeightKg(product, planQty);
                                      return (
                                        <tr key={`${line.id}-${product.productCode}-${productIndex}`} className="border-t border-zinc-100">
                                          <td className="px-2 py-1.5 text-center"><input type="checkbox" checked={!excludedProducts.has(`${line.id}:${productIndex}`)} aria-label={`Chọn sản phẩm ${product.productCode}`} onChange={event => setExcludedProducts(previous => { const next = new Set(previous); const key = `${line.id}:${productIndex}`; if (event.target.checked) next.delete(key); else next.add(key); return next; })} /></td>
                                          <td className="px-2 py-1.5 text-center">{productIndex + 1}</td>
                                          <td className="px-2 py-1.5 font-mono font-semibold">{product.orderRef || line.orderRef || '-'}</td>
                                          <td className="px-2 py-1.5">{product.productionName || product.productName || '-'}</td>
                                          <td className="px-2 py-1.5">
                                            <input
                                              type="text"
                                              value={product.note || ''}
                                              onChange={event => updateLineProductQty(line.id, productIndex, { note: event.target.value })}
                                              className="w-48 rounded border border-zinc-200 px-2 py-1 outline-none focus:border-emerald-400"
                                              placeholder="Ghi chú sản phẩm"
                                            />
                                          </td>
                                          <td className="px-2 py-1.5 text-center">{product.unit || '-'}</td>
                                          <td className="px-2 py-1.5 text-center">—</td>
                                          <td className="px-2 py-1.5 text-right">{isCuon && tlCuon > 0 ? formatNumber(tlCuon, 2) : '—'}</td>
                                          <td className="bg-yellow-100 px-2 py-1.5"><input type="text" inputMode="decimal" value={product.quantity} onChange={event => updateLineProductQty(line.id, productIndex, { quantity: event.target.value })} aria-label={`SL kế hoạch ${product.productCode}`} className="w-24 rounded border border-yellow-400 bg-yellow-50 px-2 py-1 text-right font-bold text-zinc-900" /></td>
                                          {(['soLuongBac', 'soLuongTrung', 'soLuongNam'] as const).map((field, regionIndex) => (
                                            <td key={field} className="px-2 py-1.5">
                                              <input
                                                type="text"
                                                inputMode="decimal"
                                                value={product[field] || ''}
                                                onChange={event => updateLineProductQty(line.id, productIndex, { [field]: event.target.value })}
                                                className="w-20 rounded border border-zinc-200 px-2 py-1 text-right font-semibold outline-none focus:border-emerald-400"
                                                aria-label={`SL ${['Bắc', 'Trung', 'Nam'][regionIndex]} của ${product.productCode}`}
                                              />
                                            </td>
                                          ))}
                                          <td className="px-2 py-1.5 text-right">{isTam && tlTam > 0 ? formatNumber(tlTam, 2) : '—'}</td>
                                          <td className="px-2 py-1.5 text-right font-semibold">{plannedWeightKg > 0 ? formatNumber(plannedWeightKg, 2) : '—'}</td>
                                          <td className="bg-yellow-100 px-2 py-1.5">
                                            <input
                                              type="text"
                                              inputMode="decimal"
                                              value={product.soLuongDaSx || '0'}
                                              onChange={event => updateLineProductQty(line.id, productIndex, { soLuongDaSx: event.target.value })}
                                              aria-label={`Thực tế SX ${product.productCode}`}
                                              className="w-24 rounded border border-yellow-400 bg-yellow-50 px-2 py-1 font-semibold text-zinc-900 focus:border-sky-400"
                                            />
                                          </td>
                                          <td className="px-2 py-1.5 font-bold text-emerald-700">{formatNumber(remain, 2)}</td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                              <div className="space-y-2">
                                <label className="block text-xs font-bold text-zinc-600">PTĐM theo lệnh {line.code} (có thể chọn nhiều phiếu)</label>
                                <SearchableMultiSelect
                                  values={(line.danhSachPtdm || [])
                                    .map(item => linePtdmOptions.find(opt => opt.id === item.dinh_muc_id) || {
                                      id: item.dinh_muc_id,
                                      ten_phieu: item.ten_phieu,
                                      ma_lenh_sx: line.code
                                    })}
                                  onChange={values => updateLinePtdmIds(line.id, values.map(v => v.id))}
                                  options={linePtdmOptions}
                                  getValue={item => item.id}
                                  getLabel={item => item.ten_phieu || item.id}
                                  getSearchText={item => `${item.ten_phieu} ${item.ma_lenh_sx} ${item.id}`}
                                  allowCustomValues={false}
                                  hideSelectedFromList
                                  keepOptionsOrder
                                  maxResults={200}
                                  placeholder="Chọn phiếu trộn định mức theo lệnh..."
                                />
                                {(line.danhSachPtdm || []).length > 0 ? (
                                  <ul className="space-y-1 text-xs text-zinc-600">
                                    {(line.danhSachPtdm || []).map(ptdm => (
                                      <li key={ptdm.dinh_muc_id}>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setPtdmDetailAttachments(line.danhSachPtdm || []);
                                            setPtdmDetailInitialId(ptdm.dinh_muc_id);
                                          }}
                                          className="w-full rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-left transition hover:border-emerald-300 hover:bg-emerald-50"
                                          title="Xem chi tiết phiếu trộn định mức"
                                        >
                                          <span className="font-semibold text-emerald-800 underline-offset-2 hover:underline">{ptdm.ten_phieu}</span>
                                          <span className="mx-2 text-zinc-400">·</span>
                                          <span>Gắn: {formatPlanPtdmAttachedAtVn(ptdm.thoi_gian_gan)}</span>
                                          <span className="mx-2 text-zinc-400">·</span>
                                          <span>
                                            SL áp dụng:{' '}
                                            {ptdm.so_luong_ap_dung_theo_sp.map(q => `${q.ma_sp}:${q.so_luong_ap_dung}`).join(', ') || '-'}
                                          </span>
                                        </button>
                                      </li>
                                    ))}
                                  </ul>
                                ) : null}
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                      </React.Fragment>
                    );})}
                  </tbody>
                </table>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-200 px-4 py-4 sm:px-5">
            <div className="mr-auto min-w-0 max-w-xl space-y-1">
              <p className="text-xs font-bold text-zinc-500">
                Chỉ lưu <span className="text-emerald-700">{selectedLines.length}</span> dòng đã chọn khớp ngày / ca phía trên
                {selectedLines.some(line => line.nguon === 'ke_hoach_cv')
                  ? ` · gồm ${selectedLines.filter(line => line.nguon === 'ke_hoach_cv').length} nhóm CV`
                  : planViewTab === 'work'
                    ? ' · tab CV chưa có nhóm được chọn để lưu'
                    : ''}
              </p>
              {formError ? (
                <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-bold text-rose-700">
                  {formError}
                </p>
              ) : null}
            </div>
            {editPlanId ? (
              <button
                id="btn-reset"
                type="button"
                onClick={handleReset}
                disabled={!isFormDirty || isSaving}
                className="inline-flex h-10 items-center rounded-xl border border-zinc-200 bg-white px-4 text-sm font-extrabold text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Khôi phục
              </button>
            ) : null}
            {canCreate ? (
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving || selectedLines.length === 0}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-4 text-sm font-extrabold text-white transition hover:bg-[#b30d1c] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Lưu kế hoạch SX
              </button>
            ) : null}
          </div>
        </>
      )}
        </div>
      </div>

      {pendingPlanMatrixPrint && displayLines.length > 0 &&
        createPortal(
          <div className="production-plan-standalone-print-portal">
            <ProductionPlanMatrixPrintSheet
              lines={displayLines}
              planDate={planDate}
              planNote={planHeaderNote}
              planCode={planCode}
              staffMap={staffMap}
              machines={machines}
            />
          </div>,
          document.body
        )}

      {(relatedPrintOrders.length > 0 || relatedPrintCustomerOrders.length > 0 || relatedPrintData || (isPrintAll && displayLines.length > 0)) &&
        createPortal(
          <div className="production-order-print-batch">
            {/* 1. Phiếu đơn hàng */}
            {relatedPrintCustomerOrders.map(order => (
              <div key={`customer-order-${order.id}`} className="production-order-print-page">
                <OrderPrintSheet order={order} />
              </div>
            ))}

            {/* 2. Kế hoạch sản xuất */}
            {relatedPrintPlanPreviewData?.rows && relatedPrintPlanPreviewData.rows.length > 0 ? (
              <div className="production-order-print-page">
                <ProductionPlanPrintPreviewTableSheet
                  planData={relatedPrintPlanPreviewData}
                  staffMap={staffMap}
                  materialRows={relatedPrintPlanMaterials}
                  machines={machines}
                  lines={displayLines}
                />
              </div>
            ) : displayLines.length > 0 ? (
              <div className="production-order-print-page">
                <ProductionPlanPrintSheet
                  lines={displayLines}
                  materialsByLine={printMaterialsByLine}
                  planDate={planDate}
                  planNote={planHeaderNote}
                  staffMap={staffMap}
                  machines={machines}
                />
              </div>
            ) : null}

            {/* 2b. Phiếu NVL theo định mức (khi In tất cả) */}
            {isPrintAll && allPrintNvlGroups.length > 0 && (
              <div className="production-order-print-page">
                <ProductionPlanNvlPrintSheet
                  planDate={planDate}
                  planNote={planHeaderNote}
                  shiftGroups={allPrintNvlGroups}
                />
              </div>
            )}

            {/* 3. Lệnh sản xuất */}
            {relatedPrintOrders.map(item => (
              <div key={`po-${item.order.id}`} className="production-order-print-page">
                <ProductionOrderPrintSheet
                  order={item.order}
                  materials={item.materials}
                  machineLabel={item.machineLabel}
                  product={item.product}
                  productCatalog={relatedPrintCatalog}
                  productConversions={relatedPrintConversions}
                  showActualQuantity
                  staffMap={staffMap}
                  orders={relatedPrintCustomerOrders}
                />
              </div>
            ))}

            {/* 4..13. Các phiếu liên quan */}
            {relatedPrintData && <ProductionPlanRelatedPrintContent data={relatedPrintData} />}

            {/* (Ngoài danh sách thứ tự) Bảng tổng hợp ca */}
            {relatedShiftSummaryRows.length > 0 && relatedShiftSummaryFilters ? (
              <div className="production-order-print-page">
                <ControlBoardShiftSummaryPrintBatch rows={relatedShiftSummaryRows} filters={relatedShiftSummaryFilters} />
              </div>
            ) : null}
          </div>,
          document.body
        )}

      {pendingPrint && displayLines.length > 0 && (
        <ProductionPlanPrintSheet
          lines={displayLines}
          materialsByLine={printMaterialsByLine}
          planDate={planDate}
          planNote={planHeaderNote}
          staffMap={staffMap}
          machines={machines}
        />
      )}

      {showNvlPrintSheet && displayLines.length > 0 && (
        <ProductionPlanNvlPrintSheet
          planDate={planDate}
          planNote={planHeaderNote}
          shiftGroups={buildProductionPlanNvlPrintGroups(displayLines, nvlPrintMaterialsByLine)}
        />
      )}

      <ProductionPlanMaterialAccountingModal
        open={showMaterialAccountingModal}
        onClose={() => setShowMaterialAccountingModal(false)}
        lines={displayLines}
        materialsByLine={accountingMaterialsByLine}
        inventoryMaterials={accountingInventoryMaterials}
        isLoading={isLoadingMaterialAccounting}
        error={materialAccountingError}
        onReload={loadMaterialAccounting}
        onExportWarehouseSlip={handleExportWarehouseSlip}
      />

      <ProductionPlanQrPrintModal
        open={showQrPrintModal}
        onClose={() => setShowQrPrintModal(false)}
        lines={displayLines}
        planDate={planDate}
        staffMap={staffMap}
      />

      <PtdmDetailModal
        open={ptdmDetailAttachments.length > 0}
        attachments={ptdmDetailAttachments}
        initialId={ptdmDetailInitialId}
        onClose={() => {
          setPtdmDetailAttachments([]);
          setPtdmDetailInitialId('');
        }}
      />
    </>
  );
}

export function normalizeProductionOrders(data: unknown): ProductionOrderRow[] {
  if (!data || typeof data !== 'object') return [];
  const rows = (data as { productionOrders?: unknown }).productionOrders;
  if (!Array.isArray(rows)) return [];

  return rows
    .map((item): ProductionOrderRow | null => {
      if (!item || typeof item !== 'object') return null;
      const record = item as Record<string, unknown>;
      const code = pickText(record, ['ma_lenh_sx', 'ma', 'code', 'so_lenh'], '');
      const name = pickText(record, ['ten_lenh_sx', 'ten', 'name', 'tieu_de'], '');
      const productCode = pickText(record, ['ma_hang', 'ma_sp', 'product_code'], '');
      const productName = pickText(record, ['ten_hang', 'ten_sp', 'product_name'], '');
      if (!code && !name && !productCode && !productName) return null;

      const products = parseOrderProductsFromRecord(record);
      const summary = summarizeOrderProducts(products);
      const personnel = parseProductionPersonnelData(record);

      return {
        id: String(record.id ?? '').trim() || code || name || summary.productCode,
        code,
        name,
        productCode: summary.productCode,
        productName: summary.productName,
        productionName: products[0]?.productionName || '',
        quyCachMDai: products[0]?.quyCachMDai || pickText(record, ['quy_cach_m_dai', 'quyCachMDai'], '') || undefined,
        quantity: summary.quantity,
        unit: summary.unit,
        products,
        status: pickText(record, ['trang_thai', 'status', 'tinh_trang'], '-'),
        requiresMixingRatio: record.can_ty_le_tron === true || ['true', '1', 'yes'].includes(String(record.can_ty_le_tron ?? '').trim().toLowerCase()),
        customer: pickText(record, ['khach_hang', 'customer', 'ten_khach_hang'], '-'),
        orderRef: pickText(record, ['ma_don_hang', 'don_hang', 'order_code'], '-'),
        startDate: formatProductionOrderDate(
          record.ngay_gio_bat_dau ?? record.ngay_bat_dau ?? record.ngay_san_xuat ?? record.ngay_sx ?? record.start_date
        ),
        ngay_bat_dau: pickText(record, ['ngay_bat_dau', 'start_date', 'startDate'], ''),
        ngay_gio_bat_dau: pickText(record, ['ngay_gio_bat_dau', 'startDateTime'], ''),
        ngay_gio_ket_thuc: pickText(record, ['ngay_gio_ket_thuc', 'endDateTime'], ''),
        endDate: formatProductionOrderDate(record.ngay_gio_ket_thuc ?? record.ngay_ket_thuc ?? record.end_date),
        createdAt: String(record.created_at ?? record.createdAt ?? '').trim(),
        machine: pickText(record, ['may', 'ten_may', 'ma_may', 'machine'], '-'),
        shift: pickText(record, ['ca', 'shift'], '-'),
        staff: pickText(record, ['nhan_su', 'staff', 'nhan_vien'], '-'),
        shiftLead: personnel[0]?.ma_nhan_su || '-',
        mainStaff: personnel[1]?.ma_nhan_su || '-',
        assistantStaff: personnel[2]?.ma_nhan_su || '-',
        traineeStaff: personnel[3]?.ma_nhan_su || '-',
        note: pickText(record, ['ghi_chu', 'note', 'mo_ta'], ''),
        position: pickText(record, ['vi_tri', 'position'], '-'),
        priority: Number(record.thu_tu_uu_tien ?? record.priority ?? 0) || 0,
        personnel
      };
    })
    .filter((row): row is ProductionOrderRow => Boolean(row));
}

function parseProductionPersonnelData(record: Record<string, unknown>): AssignedPersonnel[] {
  const phanCongText = pickText(record, ['phan_cong_nhan_su'], '');
  if (phanCongText && phanCongText.trim()) {
    try {
      const parsed = JSON.parse(phanCongText);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Fall through to legacy parsing
    }
  }

  const defaultList = createDefaultPersonnelList();
  const shiftLead = pickText(record, ['truong_ca', 'shiftLead'], '').trim();
  const mainStaff = pickText(record, ['nhan_su_chinh', 'mainStaff'], '').trim();
  const assistantStaff = pickText(record, ['tho_phu', 'assistantStaff'], '').trim();
  const traineeStaff = pickText(record, ['hoc_viec', 'traineeStaff'], '').trim();

  if (shiftLead || mainStaff || assistantStaff || traineeStaff) {
    return [
      { ...defaultList[0], ma_nhan_su: shiftLead },
      { ...defaultList[1], ma_nhan_su: mainStaff },
      { ...defaultList[2], ma_nhan_su: assistantStaff },
      { ...defaultList[3], ma_nhan_su: traineeStaff }
    ];
  }

  return defaultList;
}

/** Hiển thị ngày của lệnh SX theo định dạng Việt Nam, không kèm giờ. */
export function formatProductionOrderDate(value: unknown): string {
  const text = formatCell(value);
  if (text === '-') return text;

  // Dữ liệu PostgreSQL ISO bắt đầu bằng YYYY-MM-DD; lấy trực tiếp phần ngày để không bị lệch múi giờ.
  const isoDate = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoDate) return `${isoDate[3]}/${isoDate[2]}/${isoDate[1]}`;

  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return text;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh'
  }).format(parsed);
}

export interface ProductionOrderMaterialLine {
  code: string;
  name: string;
  normLabel: string;
  percent: number | null;
  weightKg: number | null;
  proposedQuantity: number;
  unit: string;
  /** KL xuất thực tế từ Lệnh xuất vật tư (phiếu xuất kho NVL) cùng ngày + ca của lệnh SX. */
  actualQuantity?: number | null;
}

export function formatProductionOrderNormLabel(item: ProductNplItem): string {
  if (item.amountType === 'quantity') {
    const unitSuffix = item.unit && item.unit !== '-' ? ` ${item.unit}` : '';
    return `${formatNumber(item.quantity ?? 0, 2)}${unitSuffix}/TP`;
  }
  return `${formatPercent(item.percent ?? 0)}%`;
}

export function formatProductionOrderFinishedWeight(
  orderQuantity: number,
  product?: Pick<ProductRow, 'totalWeight'> | null
) {
  const unitWeight = parseProductSpecNumber(product?.totalWeight ?? '');
  if (unitWeight === null || unitWeight <= 0 || orderQuantity <= 0) return '-';
  return formatProductionOrderPrintQuantity(roundNplNumber(unitWeight * orderQuantity));
}

export function resolveProductUnitNormKg(product?: Pick<ProductRow, 'totalWeight'> | null): number | null {
  const unitWeight = parseProductSpecNumber(product?.totalWeight ?? '');
  return unitWeight !== null && unitWeight > 0 ? unitWeight : null;
}

/**
 * Tổng trọng lượng (kg) để in lệnh SX — quy đổi đúng theo ĐVT (Tấm/Cuộn/m/m2...) bằng cùng công thức
 * đang dùng ở màn hình Đơn hàng (calculateOrderConversion), vì Cuộn và Tấm dùng hệ số quy đổi khác nhau.
 * Nếu sản phẩm chưa có dữ liệu quy đổi, fallback về cách tính cũ (Tổng TL SP × số lượng).
 */
export function resolveFinishedProductWeightKg(
  quantity: string,
  unit: string,
  productCode: string,
  productCatalog: ProductRow[],
  productConversions: OrderProductConversion[],
  fallbackProduct?: ProductRow | null
): string {
  const catalogProduct =
    findProductByCode(productCatalog, productCode) ??
    (fallbackProduct && normalizeProductCodeKey(fallbackProduct.code) === normalizeProductCodeKey(productCode)
      ? fallbackProduct
      : null);

  if (catalogProduct) {
    const conversionOptions = productConversions.filter(item => item.sanPhamId === catalogProduct.id);
    const matchedConversion =
      conversionOptions.find(item => conversionSupportsUnit(item, unit)) || conversionOptions[0];
    if (matchedConversion) {
      const allowedUnits = allowedOrderUnits(catalogProduct);
      const effectiveUnit = allowedUnits.includes(unit.trim()) ? unit.trim() : allowedUnits[0] || unit;
      const calculatedConversion = calculateOrderConversion(quantity, effectiveUnit, matchedConversion, catalogProduct.group);
      const kgValue = calculatedConversion.find(([, , targetUnit]) => targetUnit === 'kg')?.[1];
      if (kgValue !== undefined && Number.isFinite(kgValue) && kgValue > 0) {
        return formatProductionOrderPrintQuantity(roundNplNumber(kgValue));
      }
    }
  }

  const orderQuantity = parseProductionOrderQuantity(quantity);
  return formatProductionOrderFinishedWeight(orderQuantity, catalogProduct);
}

export function parseProductionOrderQuantity(value: string | number | null | undefined) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const str = String(value ?? '');
  const normalized = str.replace(/[^\d.,-]/g, '').replace(',', '.');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatProductionOrderPrintQuantity(value: string | number, fractionDigits = 2) {
  const numeric = typeof value === 'number' ? value : parseProductionOrderQuantity(String(value));
  return formatNumber(numeric, fractionDigits);
}

export function buildProductionOrderMaterialProposal(
  orderQuantity: number,
  items: ProductNplItem[],
  product?: Pick<ProductRow, 'plasticWeight' | 'totalWeight' | 'coreWeight' | 'bagWeight'> | null
): ProductionOrderMaterialLine[] {
  const totalWeightKg = resolveProductUnitNormKg(product);
  const finishedWeightKg = totalWeightKg !== null && totalWeightKg > 0 ? totalWeightKg * orderQuantity : orderQuantity;

  return items.map(item => {
    const isPercent = item.amountType !== 'quantity';
    const percent = isPercent ? item.percent ?? 0 : null;
    const weightKg = isPercent ? roundNplNumber((finishedWeightKg * (item.percent ?? 0)) / 100) : null;
    const proposedQuantity = isPercent ? weightKg ?? 0 : roundNplNumber((item.quantity ?? 0) * orderQuantity);

    return {
      code: item.code,
      name: item.name || item.code,
      normLabel: formatProductionOrderNormLabel(item),
      percent,
      weightKg,
      proposedQuantity,
      unit:
        isPercent
          ? 'kg'
          : item.unit && item.unit !== '-'
            ? item.unit
            : ''
    };
  });
}

/** Điền NVL theo BOM, ưu tiên kg nhựa lấy từ phiếu cân thực tế. */
export function buildProductionOrderMaterialProposalFromActualWeighing(
  actualProductQty: number,
  actualPlasticKg: number,
  items: ProductNplItem[],
  product?: Pick<ProductRow, 'plasticWeight' | 'totalWeight' | 'coreWeight' | 'bagWeight'> | null
): ProductionOrderMaterialLine[] {
  const qty = Number.isFinite(actualProductQty) && actualProductQty > 0 ? actualProductQty : 0;
  const fallbackKg = resolveProductMaterialBaseKg(product) * qty;
  const plasticKg = Number.isFinite(actualPlasticKg) && actualPlasticKg > 0 ? actualPlasticKg : fallbackKg;
  return items.map(item => {
    if (item.amountType !== 'quantity') {
      const weightKg = roundNplNumber((plasticKg * (item.percent ?? 0)) / 100);
      return { code: item.code, name: item.name || item.code, normLabel: formatProductionOrderNormLabel(item), percent: item.percent ?? 0, weightKg, proposedQuantity: weightKg, unit: 'kg' };
    }
    const qtyPerSp = item.quantity != null && item.quantity > 0 ? item.quantity : null;
    const weightPerSp = item.weightKg != null && item.weightKg > 0 ? item.weightKg : null;
    const weightKg = weightPerSp != null ? roundNplNumber(weightPerSp * qty) : null;
    return { code: item.code, name: item.name || item.code, normLabel: formatProductionOrderNormLabel(item), percent: null, weightKg, proposedQuantity: qtyPerSp != null ? roundNplNumber(qtyPerSp * qty) : weightKg ?? 0, unit: qtyPerSp != null && item.unit !== '-' ? item.unit : 'kg' };
  });
}

let productNplCache: ProductRow[] | null = null;
let productNplCachePromise: Promise<ProductRow[]> | null = null;

async function loadProductsForPrint(): Promise<ProductRow[]> {
  if (productNplCache) return productNplCache;
  if (productNplCachePromise) return productNplCachePromise;

  productNplCachePromise = fetch('/api/san-pham?format=table')
    .then(async res => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Không thể tải danh sách sản phẩm.');
      }
      return normalizeProducts(data);
    })
    .then(products => {
      productNplCache = products;
      return products;
    })
    .finally(() => {
      productNplCachePromise = null;
    });

  return productNplCachePromise;
}

export async function loadProductionOrderProductCatalog(): Promise<ProductRow[]> {
  return loadProductsForPrint();
}

let productConversionCache: OrderProductConversion[] | null = null;
let productConversionCachePromise: Promise<OrderProductConversion[]> | null = null;

async function fetchAllProductConversions(): Promise<OrderProductConversion[]> {
  const conversions: OrderProductConversion[] = [];
  let page = 1;
  let total = Infinity;
  while (conversions.length < total) {
    const res = await fetch(`/api/bang-quy-doi-san-pham?page=${page}&pageSize=1000`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Không thể tải bảng quy đổi sản phẩm.');
    const items = Array.isArray(data.items) ? (data.items as OrderProductConversion[]) : [];
    if (items.length === 0) break;
    conversions.push(...items);
    total = Number(data.total) || conversions.length;
    page += 1;
  }
  return conversions;
}

/** Bảng quy đổi ĐVT sản phẩm (Tấm/Cuộn/m/m2 → kg) — dùng để tính đúng Tổng trọng lượng khi in lệnh SX. */
export async function loadProductionOrderProductConversions(): Promise<OrderProductConversion[]> {
  if (productConversionCache) return productConversionCache;
  if (productConversionCachePromise) return productConversionCachePromise;

  productConversionCachePromise = fetchAllProductConversions()
    .then(conversions => {
      productConversionCache = conversions;
      return conversions;
    })
    .finally(() => {
      productConversionCachePromise = null;
    });

  return productConversionCachePromise;
}

export async function fetchProductPrintData(
  productCode: string
): Promise<{ items: ProductNplItem[]; product: ProductRow | null }> {
  const codes = productCode
    .split(',')
    .map(code => code.trim())
    .filter(Boolean);
  if (codes.length === 0) return { items: [], product: null };

  const products = await loadProductsForPrint();
  const primaryProduct = findProductByCode(products, codes[0]) ?? null;
  const merged = new Map<string, ProductNplItem>();

  codes.forEach(code => {
    const product = findProductByCode(products, code);
    (product?.nplItems ?? []).forEach(item => {
      const key = `${item.code}__${item.amountType}__${item.unit}`;
      const existing = merged.get(key);
      if (!existing) {
        merged.set(key, { ...item });
        return;
      }

      if (item.amountType === 'quantity') {
        existing.quantity = roundNplNumber((existing.quantity ?? 0) + (item.quantity ?? 0));
      } else {
        existing.percent = roundNplNumber((existing.percent ?? 0) + (item.percent ?? 0));
      }
    });
  });

  return { items: [...merged.values()], product: primaryProduct };
}

async function fetchProductNplItems(productCode: string): Promise<ProductNplItem[]> {
  const { items } = await fetchProductPrintData(productCode);
  return items;
}

export async function loadProductionOrderPrintMaterials(
  order: Pick<ProductionOrderRow, 'products' | 'productCode' | 'productName' | 'quantity' | 'unit'>
): Promise<{ materials: ProductionOrderMaterialLine[]; product: ProductRow | null }> {
  const productLines = getProductionOrderProductLines(order);
  if (productLines.length === 0) return { materials: [], product: null };

  let primaryProduct: ProductRow | null = null;
  const merged = new Map<string, ProductionOrderMaterialLine>();

  for (const line of productLines) {
    const { items, product } = await fetchProductPrintData(line.productCode);
    if (!primaryProduct && product) primaryProduct = product;

    const lineQuantity = parseProductionOrderQuantity(line.quantity);
    buildProductionOrderMaterialProposal(lineQuantity, items, product).forEach(material => {
      const key = `${normalizeProductCodeKey(material.code)}__${material.unit || '-'}`;
      const existing = merged.get(key);
      if (existing) {
        existing.proposedQuantity = roundNplNumber(existing.proposedQuantity + material.proposedQuantity);
      } else {
        merged.set(key, { ...material });
      }
    });
  }

  return { materials: [...merged.values()], product: primaryProduct };
}

function warehouseSlipShiftMatchesOrder(slipShift: string | undefined, orderShift: string): boolean {
  const slipShifts = String(slipShift || '')
    .split(/[,;+]/)
    .map(part => part.trim())
    .filter(Boolean);
  if (slipShifts.length === 0) return true;
  const orderShifts = String(orderShift || '')
    .split(/[,;+]/)
    .map(part => part.trim())
    .filter(Boolean);
  if (orderShifts.length === 0 || orderShifts.every(item => item === '-')) return true;
  return slipShifts.some(slip => orderShifts.some(order => shiftNamesMatch(slip, order)));
}

/**
 * Gán KL xuất thực tế từ các Lệnh xuất vật tư (phiếu xuất kho NVL cùng ngày kế hoạch)
 * vào bảng định mức NVL của từng lệnh SX, khớp theo ca của lệnh + mã NVL.
 */
export function applyWarehouseActualQuantities(
  items: PrintableProductionOrder[],
  warehouseSlips: Array<{ shift?: string; lines: Array<{ code: string; quantity: number }> }>
): PrintableProductionOrder[] {
  return items.map(item => {
    const totalsByMaterial = new Map<string, number>();
    warehouseSlips.forEach(slip => {
      if (!warehouseSlipShiftMatchesOrder(slip.shift, item.order.shift)) return;
      slip.lines.forEach(line => {
        const key = normalizeProductCodeKey(line.code);
        if (!key) return;
        const quantity = Number(line.quantity);
        if (!Number.isFinite(quantity) || quantity <= 0) return;
        totalsByMaterial.set(key, roundNplNumber((totalsByMaterial.get(key) ?? 0) + quantity));
      });
    });

    return {
      ...item,
      materials: item.materials.map(material => ({
        ...material,
        actualQuantity: totalsByMaterial.get(normalizeProductCodeKey(material.code)) ?? null
      }))
    };
  });
}

let machinePrintCache: MachineRow[] | null = null;

export async function resolveProductionOrderMachineLabel(machineValue: string): Promise<string> {
  const value = machineValue.trim();
  if (!value || value === '-') return '-';

  if (!machinePrintCache) {
    const res = await fetch('/api/danh-sach-may');
    const data = await res.json().catch(() => ({}));
    machinePrintCache = res.ok ? normalizeMachines(data) : [];
  }

  const match = machinePrintCache.find(
    machine => machine.code === value || machine.name === value || machine.id === value
  );
  return match?.name || value;
}

export function formatProductionOrderPrintDate(value?: string): string {
  if (!value || value === '-') {
    const now = new Date();
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = String(now.getFullYear());
    return `${day}/${month}/${year}`;
  }

  const trimmed = String(value).trim();

  // Đã có định dạng dd/mm/yyyy hoặc dd-mm-yyyy (tránh new Date() bị parse nhầm thành mm/dd/yyyy)
  const dmyMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3];
    return `${day}/${month}/${year}`;
  }

  // Định dạng ISO yyyy-mm-dd hoặc yyyy/mm/dd
  const ymdMatch = trimmed.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (ymdMatch) {
    const year = ymdMatch[1];
    const month = ymdMatch[2].padStart(2, '0');
    const day = ymdMatch[3].padStart(2, '0');
    return `${day}/${month}/${year}`;
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'Asia/Ho_Chi_Minh'
    }).format(parsed);
  }

  return trimmed;
}

export function ProductionOrderPrintSheet({
  order,
  materials,
  machineLabel,
  product,
  productCatalog = [],
  productConversions = [],
  shiftSettings = [],
  showActualQuantity = false,
  staffMap,
  orders = []
}: {
  order: ProductionOrderRow;
  materials: ProductionOrderMaterialLine[];
  machineLabel?: string;
  product?: ProductRow | null;
  productCatalog?: ProductRow[];
  /** Bảng quy đổi ĐVT sản phẩm — dùng để tính đúng Tổng trọng lượng (kg) theo Tấm/Cuộn/m/m2. */
  productConversions?: OrderProductConversion[];
  shiftSettings?: ProductionOrderLookupSetting[];
  /** Hiện cột KL thực tế lấy từ Lệnh xuất vật tư cùng ngày + ca. */
  showActualQuantity?: boolean;
  staffMap?: Map<string, string>;
  /** Đơn hàng để tra cứu ghi chú chung (hiển thị phía trên danh sách sản phẩm). */
  orders?: OrderRow[];
}) {
  const printDate = formatProductionOrderPrintDate(order.startDate);
  const orderQuantity = parseProductionOrderQuantity(order.quantity);
  const shiftLabel = formatProductionOrderShiftLabel(order.shift, shiftSettings);
  const productLines = getProductionOrderProductLines(order);
  /** Ghi chú chung của các đơn hàng trong lệnh — mỗi ghi chú một dòng `Mã ĐH - ghi chú`. */
  const orderNotesText = buildOrderGeneralNotesText(orders, order.orderRef);

  const resolveStaffName = (personnelId: string): string => {
    if (!personnelId || personnelId === '-') return '-';
    if (staffMap?.has(personnelId)) {
      return staffMap.get(personnelId) || personnelId;
    }
    return personnelId;
  };

  const getStaffLabel = (): string => {
    if (order.staff && order.staff !== '-') {
      // Try to resolve each staff ID
      const staffIds = order.staff.split(',').map(s => s.trim());
      const resolved = staffIds.map(id => resolveStaffName(id));
      return resolved.join(' + ');
    }
    const names = order.personnel
      .slice(0, 4)
      .map(p => resolveStaffName(p.ma_nhan_su))
      .filter(Boolean);
    return names.length > 0 ? names.join(' + ') : '-';
  };

  const staffLabel = getStaffLabel();
  const machineName =
    machineLabel && machineLabel !== '-'
      ? machineLabel
      : order.machine && order.machine !== '-'
        ? order.machine
        : '-';
  const costObject = machineName;

  return (
    <div className="production-order-print-sheet">
      <div className="production-order-print-doc">
        <header className="production-order-print-letterhead">
          <img
            src={vietNhatLogoUrl}
            alt={PRINT_COMPANY_NAME}
            className="production-order-print-logo"
          />
          <div className="production-order-print-company">
            <p className="production-order-print-company-name">{PRINT_COMPANY_NAME}</p>
          </div>
        </header>

        <h1 className="production-order-print-title">LỆNH SẢN XUẤT</h1>

        <div className="production-order-print-meta">
          <span>Số: {order.code || '-'}</span>
          <span>Ngày: {printDate}</span>
        </div>

        <table className="production-order-print-grid-table production-order-print-params-table">
          <thead>
            <tr>
              <th>Ca sản xuất</th>
              <th>Máy sản xuất</th>
              <th>Nhân sự phụ trách</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="production-order-print-center production-order-print-shift-cell">{shiftLabel}</td>
              <td>{machineName}</td>
              <td>{staffLabel}</td>
            </tr>
          </tbody>
        </table>

        <h2 className="production-order-print-section-title">1. Thành phẩm:</h2>
        {orderNotesText ? (
          <p className="production-order-print-notes">
            <span className="production-order-print-notes-label">Ghi chú đơn hàng:</span>
            {orderNotesText.split('\n').map((noteLine, noteIdx) => (
              <span key={`${noteIdx}-${noteLine}`} className="production-order-print-notes-line">
                {noteLine}
              </span>
            ))}
          </p>
        ) : null}
        <table className="production-order-print-grid-table production-order-print-product-table">
          <thead>
            <tr>
              <th>Mã TP</th>
              <th>Tên sản xuất</th>
              <th>ĐVT</th>
              <th>Số lượng</th>
              <th>Tổng trọng lượng (kg)</th>
              <th>Đối tượng THCP</th>
            </tr>
          </thead>
          <tbody>
            {productLines.length > 0 ? (
              productLines.map((line, index) => {
                const weight = resolveFinishedProductWeightKg(
                  line.quantity,
                  line.unit,
                  line.productCode,
                  productCatalog,
                  productConversions,
                  product
                );
                return (
                <tr key={`${line.productCode}-${index}`}>
                  <td>{resolveActualProductCode(line.productCode, line.productId, productCatalog) || line.productCode || '-'}</td>
                  <td className="production-order-print-product-name-cell">{formatProductionNameWithLength(line.productionName || line.productName, line.quyCachMDai, { productionName: line.productionName })}</td>
                  <td className="production-order-print-center">{line.unit && line.unit !== '-' ? line.unit : '-'}</td>
                  <td className="production-order-print-right">{formatProductionOrderPrintQuantity(line.quantity)}</td>
                  <td className="production-order-print-right">{weight}</td>
                  <td>{costObject}</td>
                </tr>
                );
              })
            ) : (
              (() => {
                const weight = resolveFinishedProductWeightKg(
                  order.quantity,
                  order.unit,
                  order.productCode,
                  productCatalog,
                  productConversions,
                  product
                );
                return (
              <tr>
                <td>{resolveActualProductCode(order.productCode, (order as any).products?.[0]?.productId, productCatalog) || order.productCode || '-'}</td>
                <td className="production-order-print-product-name-cell">{formatProductionNameWithLength(order.productionName || order.productName, (order as any).quyCachMDai || (order as any).products?.[0]?.quyCachMDai, { productionName: (order as any).productionName || (order as any).products?.[0]?.productionName })}</td>
                <td className="production-order-print-center">{order.unit && order.unit !== '-' ? order.unit : '-'}</td>
                <td className="production-order-print-right">{formatProductionOrderPrintQuantity(order.quantity)}</td>
                <td className="production-order-print-right">{weight}</td>
                <td>{costObject}</td>
              </tr>
                );
              })()
            )}
          </tbody>
        </table>

        <h2 className="production-order-print-section-title">2. Định mức nguyên vật liệu</h2>
        {materials.length === 0 ? (
          <p className="production-order-print-materials-empty">
            Sản phẩm chưa khai báo thành phần NPL. Vào Sản phẩm → tab Thành phần để nhập định mức.
          </p>
        ) : (
          <table
            className={`production-order-print-grid-table production-order-print-materials-table${
              showActualQuantity ? ' production-order-print-materials-table--actual' : ''
            }`}
          >
            <thead>
              <tr>
                <th>Mã nguyên vật liệu</th>
                <th>Tên nguyên vật liệu</th>
                <th>ĐVT</th>
                <th>Định mức (%)</th>
                <th>Số lượng</th>
                {showActualQuantity && <th>KL thực tế (kg)</th>}
              </tr>
            </thead>
            <tbody>
              {materials.map((line, index) => (
                <tr key={`${line.code}-${index}`}>
                  <td><NvlGroupCode code={line.code} name={line.name} /></td>
                  <td>{line.name === line.code ? <NvlGroupCode code={line.code} /> : line.name}</td>
                  <td className="production-order-print-center">{line.unit || '-'}</td>
                  <td className="production-order-print-right">{line.percent !== null ? `${formatPercent(line.percent)}%` : '-'}</td>
                  <td className="production-order-print-right">{formatProductionOrderPrintQuantity(line.proposedQuantity)}</td>
                  {showActualQuantity && (
                    <td className="production-order-print-right">
                      {line.actualQuantity != null ? formatProductionOrderPrintQuantity(line.actualQuantity) : '-'}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="production-order-print-signatures">
          <div>
            <p>Người lập</p>
            <span>(Ký, họ tên)</span>
          </div>
          <div>
            <p>Trưởng ca</p>
            <span>(Ký, họ tên)</span>
          </div>
          <div>
            <p>Thủ kho</p>
            <span>(Ký, họ tên)</span>
          </div>
          <div>
            <p>Kế toán</p>
            <span>(Ký, họ tên)</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export type PrintableProductionOrder = {
  order: ProductionOrderRow;
  materials: ProductionOrderMaterialLine[];
  machineLabel: string;
  product: ProductRow | null;
};

export function ProductionOrderBatchPrintSheets({
  items,
  shiftSettings = [],
  productCatalog = [],
  productConversions = [],
  staffMap,
  orders = []
}: {
  items: PrintableProductionOrder[];
  shiftSettings?: ProductionOrderLookupSetting[];
  productCatalog?: ProductRow[];
  productConversions?: OrderProductConversion[];
  staffMap?: Map<string, string>;
  /** Đơn hàng để tra cứu ghi chú chung trên từng lệnh in. */
  orders?: OrderRow[];
}) {
  if (items.length === 0) return null;

  return (
    <div className="production-order-print-batch">
      {items.map(item => (
        <div key={item.order.id} className="production-order-print-page">
          <ProductionOrderPrintSheet
            order={item.order}
            materials={item.materials}
            machineLabel={item.machineLabel}
            product={item.product}
            productCatalog={productCatalog}
            productConversions={productConversions}
            shiftSettings={shiftSettings}
            staffMap={staffMap}
            orders={orders}
          />
        </div>
      ))}
    </div>
  );
}

export function useProductionOrderPrint() {
  const [printingOrder, setPrintingOrder] = useState<ProductionOrderRow | null>(null);
  const [printingMaterials, setPrintingMaterials] = useState<ProductionOrderMaterialLine[]>([]);
  const [printingProduct, setPrintingProduct] = useState<ProductRow | null>(null);
  const [printingProductCatalog, setPrintingProductCatalog] = useState<ProductRow[]>([]);
  const [printingProductConversions, setPrintingProductConversions] = useState<OrderProductConversion[]>([]);
  const [printingMachineLabel, setPrintingMachineLabel] = useState('');
  const [shiftSettings, setShiftSettings] = useState<ProductionOrderLookupSetting[]>([]);
  const [pendingPrint, setPendingPrint] = useState(false);
  const [isLoadingPrint, setIsLoadingPrint] = useState(false);

  useEffect(() => {
    fetch('/api/cai-dat')
      .then(res => (res.ok ? res.json() : null))
      .then(data => setShiftSettings(data ? mapProductionOrderSettings(data) : []))
      .catch(() => setShiftSettings([]));
  }, []);

  const printProductionOrder = async (order: ProductionOrderRow) => {
    setIsLoadingPrint(true);
    try {
      const [productCatalog, productConversions, { materials, product }, machineLabel] = await Promise.all([
        loadProductionOrderProductCatalog(),
        loadProductionOrderProductConversions(),
        loadProductionOrderPrintMaterials(order),
        resolveProductionOrderMachineLabel(order.machine)
      ]);
      setPrintingMaterials(materials);
      setPrintingProduct(product);
      setPrintingProductCatalog(productCatalog);
      setPrintingProductConversions(productConversions);
      setPrintingMachineLabel(machineLabel);
      setPrintingOrder(order);
      setPendingPrint(true);
    } catch (error) {
      console.error('Không thể in lệnh SX:', error);
      window.alert('Không thể tải thành phần sản phẩm để in lệnh SX.');
    } finally {
      setIsLoadingPrint(false);
    }
  };

  useEffect(() => {
    if (!pendingPrint || !printingOrder) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      waitForPrintImagesReady().then(() => {
        if (cancelled) return;
        window.print();
      });
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pendingPrint, printingOrder, printingMaterials, printingProduct, printingMachineLabel]);

  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintingOrder(null);
      setPrintingMaterials([]);
      setPrintingProduct(null);
      setPrintingProductCatalog([]);
      setPrintingProductConversions([]);
      setPrintingMachineLabel('');
      setPendingPrint(false);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  return {
    printingOrder,
    printingMaterials,
    printingProduct,
    printingProductCatalog,
    printingProductConversions,
    printingMachineLabel,
    shiftSettings,
    isLoadingPrint,
    printProductionOrder
  };
}

export const PRODUCTION_ORDER_STATUS_OPTIONS = ['Chờ sx', 'Đang sx', 'Tạm dừng', 'Hoàn thành', 'Hủy'];

export type ProductionOrderLookupSetting = {
  id: string;
  code: string;
  name: string;
  loaiCaiDat: string;
  group: string;
  timeFrame: string;
  startTime?: string;
  endTime?: string;
  note: string;
};

function formatShiftTimeCell(value: unknown) {
  if (value === null || value === undefined || value === '') return '-';
  const raw = String(value).trim();
  if (!raw || raw === '-') return '-';
  const match = raw.match(/(\d{1,2}):(\d{2})/);
  if (!match) return raw;
  return `${String(match[1]).padStart(2, '0')}:${match[2]}`;
}

export function mapProductionOrderSettings(data: unknown): ProductionOrderLookupSetting[] {
  if (!data || typeof data !== 'object') return [];
  const settings = (data as { settings?: unknown }).settings;
  if (!Array.isArray(settings)) return [];

  return settings.map(item => {
    const record = item as Record<string, unknown>;
    const startTime = formatShiftTimeCell(
      record.gio_bat_dau ?? record.thoi_gian_bat_dau ?? record.start_time ?? record.gio_bd
    );
    const endTime = formatShiftTimeCell(
      record.gio_ket_thuc ?? record.thoi_gian_ket_thuc ?? record.end_time ?? record.gio_kt
    );
    const rawKhungGio = formatCell(record.khung_gio);
    const timeFrame =
      rawKhungGio && rawKhungGio !== '-'
        ? rawKhungGio
        : startTime !== '-' && endTime !== '-'
          ? `${startTime} - ${endTime}`
          : '-';

    return {
      id: String(record.id ?? ''),
      code: pickText(record, ['ma_cai_dat', 'ma', 'code'], ''),
      name: pickText(record, ['ten_cai_dat', 'hang_muc', 'name'], ''),
      loaiCaiDat: pickText(record, ['loai_cai_dat', 'loai'], '-'),
      group: pickText(record, ['nhom', 'group'], '-'),
      timeFrame,
      startTime: startTime === '-' ? '' : startTime,
      endTime: endTime === '-' ? '' : endTime,
      note: pickText(record, ['ghi_chu', 'note'], '')
    };
  });
}

export function toDatetimeLocalValue(date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function toDatetimeLocalInputValue(value: string) {
  const raw = value.trim();
  if (!raw || raw === '-') return '';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) return raw;

  // Trích xuất trực tiếp YYYY-MM-DD và HH:mm từ chuỗi ISO/timestamptz từ database (ví dụ 2026-09-08 18:00:00+00 hoặc 2026-09-08T18:00:00+00:00)
  // để hiển thị đúng giờ đã lưu trong DB, không bị trình duyệt tự cộng múi giờ địa phương khi qua new Date().
  const isoMatch = raw.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}T${isoMatch[2]}`;
  }

  // Hỗ trợ dữ liệu cũ chỉ còn ngày hiển thị theo định dạng dd/mm/yyyy.
  const displayDate = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (displayDate) {
    return `${displayDate[3]}-${displayDate[2]}-${displayDate[1]}T00:00`;
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return '';
  return toDatetimeLocalValue(parsed);
}

export function todayIsoDate(date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function extractProductionOrderDate(datetimeLocal: string) {
  if (!datetimeLocal) return todayIsoDate();
  const datePart = datetimeLocal.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(datePart) ? datePart : todayIsoDate();
}

export function mergeProductionOrderDateTime(date: string, datetimeLocal: string) {
  const cleanInput = datetimeLocal ? datetimeLocal.replace(' ', 'T') : '';
  const timePart =
    cleanInput && cleanInput.includes('T')
      ? cleanInput.split('T')[1]?.slice(0, 5) || '08:00'
      : '08:00';
  return date ? `${date}T${timePart}` : cleanInput;
}

/** Chuẩn hoá giá trị datetime-local trước khi gửi timestamptz lên API/Supabase (giữ nguyên giờ địa phương, không trừ UTC). */
export function productionOrderApiDateTimeValue(value: string) {
  const raw = value.trim();
  if (!raw) return '';
  const isoMatch = raw.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}T${isoMatch[2]}`;
  }
  return raw;
}

export function settingMatchesShift(setting: ProductionOrderLookupSetting, shift: string) {
  if (!shift) return false;
  const needle = shift.toLowerCase();
  return [setting.group, setting.name, setting.timeFrame, setting.note, setting.code]
    .some(value => value && value !== '-' && value.toLowerCase().includes(needle));
}

export function formatProductionOrderShiftLabel(shift: string, settings: ProductionOrderLookupSetting[] = []) {
  const trimmed = shift.trim();
  if (!trimmed || trimmed === '-') return '-';

  const combinedShifts = trimmed.split(/[,;+]/).map(item => item.trim()).filter(Boolean);
  if (combinedShifts.length > 1) {
    return combinedShifts.map(item => formatProductionOrderShiftLabel(item, settings)).join(', ');
  }

  if (/\(\s*\d{1,2}:\d{2}/.test(trimmed)) {
    return trimmed;
  }

  const normalized = trimmed.toLowerCase();

  const matchedSetting = settings.find(setting => {
    const candidates = [setting.name, setting.code].filter(value => value && value !== '-');
    return candidates.some(value => value.trim().toLowerCase() === normalized);
  });
  const timeFrame = matchedSetting?.timeFrame && matchedSetting.timeFrame !== '-' ? matchedSetting.timeFrame : '';
  if (timeFrame) return `${trimmed} (${timeFrame})`;

  const standardMatch = STANDARD_SHIFTS.find(option => {
    const base = option.replace(/\s*\([^)]*\).*$/, '').trim().toLowerCase();
    return option.toLowerCase() === normalized || base === normalized;
  });
  if (standardMatch) return standardMatch;

  return trimmed;
}

export function parseShiftTimeRange(
  shift: string,
  settings: ProductionOrderLookupSetting[] = []
): { startTime: string; endTime: string; isOvernight: boolean } {
  const trimmed = String(shift || '').trim();
  if (!trimmed || trimmed === '-') {
    return { startTime: '06:00', endTime: '18:00', isOvernight: false };
  }

  const normalized = trimmed.toLowerCase();

  const matchedSetting = settings.find(setting => {
    const candidates = [setting.name, setting.code].filter(value => value && value !== '-');
    return candidates.some(value => value.trim().toLowerCase() === normalized);
  });

  const rawTimeFrame =
    matchedSetting?.timeFrame && matchedSetting.timeFrame !== '-'
      ? matchedSetting.timeFrame
      : matchedSetting?.startTime && matchedSetting?.endTime
        ? `${matchedSetting.startTime} - ${matchedSetting.endTime}`
        : '';

  const formattedLabel = formatProductionOrderShiftLabel(trimmed, settings);
  const textToSearch = `${rawTimeFrame} ${formattedLabel} ${trimmed}`;

  const match = textToSearch.match(/(\d{1,2}:\d{2})\s*[-–—]\s*(\d{1,2}:\d{2})/);
  if (match) {
    const padTime = (t: string) => {
      const parts = t.split(':');
      return `${parts[0].padStart(2, '0')}:${parts[1]}`;
    };
    const startTime = padTime(match[1]);
    const endTime = padTime(match[2]);
    const [startH, startM] = startTime.split(':').map(Number);
    const [endH, endM] = endTime.split(':').map(Number);
    const startMin = (startH || 0) * 60 + (startM || 0);
    const endMin = (endH || 0) * 60 + (endM || 0);
    // Nếu giờ kết thúc <= giờ bắt đầu (ví dụ 18:00 - 06:00), tức là ca xuyên đêm sang ngày hôm sau
    const isOvernight = endMin <= startMin;
    return { startTime, endTime, isOvernight };
  }

  if (/đêm|dem|tối|toi|ca\s*3\b/i.test(normalized)) {
    return { startTime: '18:00', endTime: '06:00', isOvernight: true };
  }
  if (/12c2/i.test(normalized)) {
    return { startTime: '20:00', endTime: '08:00', isOvernight: true };
  }
  if (/12c1/i.test(normalized)) {
    return { startTime: '08:00', endTime: '20:00', isOvernight: false };
  }
  if (/8b|ca\s*2\b|chiều|chieu/i.test(normalized)) {
    return { startTime: '14:00', endTime: '22:00', isOvernight: false };
  }
  if (/8a|ca\s*1\b|sáng|sang/i.test(normalized)) {
    return { startTime: '06:00', endTime: '14:00', isOvernight: false };
  }

  return { startTime: '06:00', endTime: '18:00', isOvernight: false };
}

export function computeLatestShiftEndDateTime(
  startDate: string,
  shifts: string[],
  settings: ProductionOrderLookupSetting[] = []
): string {
  const baseDate = startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : todayIsoDate();
  if (!shifts || shifts.length === 0) {
    return `${baseDate}T18:00`;
  }

  let maxEndOffsetMinutes = -1;
  let latestEndTime = '18:00';
  let latestIsOvernight = false;

  for (const shift of shifts) {
    const range = parseShiftTimeRange(shift, settings);
    const [endH, endM] = range.endTime.split(':').map(Number);
    const endMin = (endH || 0) * 60 + (endM || 0);
    const offset = range.isOvernight ? 1440 + endMin : endMin;

    if (offset > maxEndOffsetMinutes) {
      maxEndOffsetMinutes = offset;
      latestEndTime = range.endTime;
      latestIsOvernight = range.isOvernight;
    }
  }

  const targetDate = latestIsOvernight ? (shiftIsoDateByDays(baseDate, 1) || baseDate) : baseDate;
  return `${targetDate}T${latestEndTime}`;
}

export function computeEarliestShiftStartDateTime(
  startDate: string,
  shifts: string[],
  settings: ProductionOrderLookupSetting[] = []
): string {
  const baseDate = startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : todayIsoDate();
  if (!shifts || shifts.length === 0) {
    return `${baseDate}T06:00`;
  }

  let minStartOffsetMinutes = Infinity;
  let earliestStartTime = '06:00';

  for (const shift of shifts) {
    const range = parseShiftTimeRange(shift, settings);
    const [startH, startM] = range.startTime.split(':').map(Number);
    const startMin = (startH || 0) * 60 + (startM || 0);

    if (startMin < minStartOffsetMinutes) {
      minStartOffsetMinutes = startMin;
      earliestStartTime = range.startTime;
    }
  }

  return `${baseDate}T${earliestStartTime}`;
}

export function parseRowQuantity(raw: string): number {
  const num = parsePercentInput(raw);
  return Number.isFinite(num) ? num : 0;
}

function productLineMatches(
  line: Pick<OrderProductLine, 'productCode' | 'productId' | 'productionName'>,
  productCode: string,
  productId = '',
  productionName = ''
) {
  const targetId = productId.trim();
  const lineId = line.productId?.trim() || '';

  // 1. Ưu tiên tuyệt đối san_pham_id: nếu cả 2 bên có san_pham_id, chỉ so sánh theo ID
  if (targetId && lineId) {
    return lineId === targetId;
  }

  // 2. Nếu một bên có san_pham_id còn bên kia thiếu san_pham_id -> không khớp (tránh gộp nhầm)
  if (targetId && !lineId) return false;
  if (!targetId && lineId) return false;

  // 3. Dự phòng cho dữ liệu cũ thiếu san_pham_id: kiểm tra kết hợp mã hàng + tên sản xuất
  const targetProdName = productionName.trim().toLowerCase();
  const lineProdName = (line.productionName || '').trim().toLowerCase();
  if (targetProdName && lineProdName && targetProdName !== lineProdName) {
    return false;
  }
  return line.productCode === productCode;
}

export function getOrderProductQuantity(
  orders: OrderRow[],
  orderRef: string,
  productCode: string,
  productId = '',
  productionName = ''
): number {
  return orders
    .filter(order => order.orderCode === orderRef)
    .reduce((sum, order) => {
      const lines = getOrderProductLines(order);
      return (
        sum +
        lines
          .filter(line => productLineMatches(line, productCode, productId, productionName))
          .reduce((lineSum, line) => lineSum + parseRowQuantity(line.quantity), 0)
      );
    }, 0);
}

type AllocatedProductionLine = {
  productCode: string;
  productId: string;
  productionName: string;
  quantity: number;
  soLuongBac: number;
  soLuongTrung: number;
  soLuongNam: number;
};

type AllocatedRegionQuantities = {
  quantity: number;
  soLuongBac: number;
  soLuongTrung: number;
  soLuongNam: number;
};

/** Gom SL đã lập lệnh theo mã đơn, một lần duyệt — tránh quét lại toàn bộ lệnh theo từng sản phẩm. */
function buildAllocatedLinesByOrder(productionOrders: ProductionOrderRow[]) {
  const map = new Map<string, AllocatedProductionLine[]>();
  for (const po of productionOrders) {
    const fallbackRef = String(po.orderRef || '').trim();
    for (const line of getProductionOrderProductLines(po)) {
      const orderRef = String(line.orderRef || fallbackRef).trim();
      if (!orderRef) continue;
      const entry: AllocatedProductionLine = {
        productCode: line.productCode,
        productId: line.productId || '',
        productionName: line.productionName || '',
        quantity: parseRowQuantity(line.quantity),
        soLuongBac: parseRowQuantity(String(line.soLuongBac ?? '')),
        soLuongTrung: parseRowQuantity(String(line.soLuongTrung ?? '')),
        soLuongNam: parseRowQuantity(String(line.soLuongNam ?? ''))
      };
      const bucket = map.get(orderRef);
      if (bucket) bucket.push(entry);
      else map.set(orderRef, [entry]);
    }
  }
  return map;
}

function sumAllocatedLines(
  lines: AllocatedProductionLine[] | undefined,
  productCode: string,
  productId = '',
  productionName = ''
) {
  if (!lines || lines.length === 0) return 0;
  let sum = 0;
  for (const line of lines) {
    if (productLineMatches(line, productCode, productId, productionName)) sum += line.quantity;
  }
  return sum;
}

function sumAllocatedRegionQuantities(
  lines: AllocatedProductionLine[] | undefined,
  productCode: string,
  productId = '',
  productionName = ''
): AllocatedRegionQuantities {
  const empty: AllocatedRegionQuantities = {
    quantity: 0,
    soLuongBac: 0,
    soLuongTrung: 0,
    soLuongNam: 0
  };
  if (!lines || lines.length === 0) return empty;
  const out = { ...empty };
  for (const line of lines) {
    if (!productLineMatches(line, productCode, productId, productionName)) continue;
    out.quantity += line.quantity;
    out.soLuongBac += line.soLuongBac;
    out.soLuongTrung += line.soLuongTrung;
    out.soLuongNam += line.soLuongNam;
  }
  return out;
}

export function getAllocatedProductionQuantity(
  productionOrders: ProductionOrderRow[],
  orderRef: string,
  productCode: string,
  productId = '',
  productionName = ''
): number {
  return sumAllocatedLines(
    buildAllocatedLinesByOrder(productionOrders).get(orderRef.trim()),
    productCode,
    productId,
    productionName
  );
}

export function getRemainingProductionQuantity(
  orders: OrderRow[],
  productionOrders: ProductionOrderRow[],
  orderRef: string,
  productCode: string,
  productId = '',
  productionName = ''
): number {
  const ordered = getOrderProductQuantity(orders, orderRef, productCode, productId, productionName);
  const allocated = getAllocatedProductionQuantity(productionOrders, orderRef, productCode, productId, productionName);
  return Math.max(0, ordered - allocated);
}

/**
 * Đơn hàng còn xuất hiện trong luồng lập Lệnh SX nếu còn ít nhất một sản phẩm
 * có số lượng đặt hàng hợp lệ và chưa được lập đủ Lệnh SX.
 */
export function orderHasRemainingProductionQuantity(
  order: OrderRow,
  orders: OrderRow[],
  productionOrders: ProductionOrderRow[]
): boolean {
  return getOrderProductLines(order).some(line => {
    const productCode = line.productCode?.trim();
    if (!productCode || productCode === '-') return false;

    return (
      getOrderProductQuantity(orders, order.orderCode, productCode, line.productId, line.productionName) > 0 &&
      getRemainingProductionQuantity(orders, productionOrders, order.orderCode, productCode, line.productId, line.productionName) > 0
    );
  });
}

export function getOrderProductUnit(
  orders: OrderRow[],
  orderRef: string,
  productCode: string,
  productId = '',
  productionName = ''
): string {
  const line = orders
    .filter(order => order.orderCode === orderRef)
    .flatMap(order => getOrderProductLines(order))
    .find(item => productLineMatches(item, productCode, productId, productionName));
  return line?.unit && line.unit !== '-' ? line.unit : '';
}

const SALES_ORDER_TYPE = 'Đơn bán';

function normalizeRegionKey(value: string): 'bac' | 'trung' | 'nam' | '' {
  const text = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
  if (text.includes('bac')) return 'bac';
  if (text.includes('trung')) return 'trung';
  if (text.includes('nam')) return 'nam';
  return '';
}

function isSalesOrder(order?: OrderRow): boolean {
  if (!order) return false;
  return normalizeRegionKey(order.orderType) === '' &&
    order.orderType.trim().toLocaleLowerCase('vi') === SALES_ORDER_TYPE.toLocaleLowerCase('vi');
}

function orderLineHasRegionQuantity(line?: OrderProductLine): boolean {
  if (!line) return false;
  return [line.soLuongBac, line.soLuongTrung, line.soLuongNam].some(value => String(value ?? '').trim() !== '');
}

function buildSalesOrderRegionFields(
  order: OrderRow | undefined,
  sourceLine: OrderProductLine | undefined,
  quantity: number
): Pick<ProductionOrderEntryLine, 'slBac' | 'slTrung' | 'slNam'> {
  if (!isSalesOrder(order) || orderLineHasRegionQuantity(sourceLine) || !Number.isFinite(quantity) || quantity <= 0) {
    return {};
  }

  const region = normalizeRegionKey(order.khu_vuc || '');
  if (!region) return {};

  const value = String(quantity);
  return {
    slBac: region === 'bac' ? value : '0',
    slTrung: region === 'trung' ? value : '0',
    slNam: region === 'nam' ? value : '0'
  };
}

/** Chia `target` theo tỷ lệ `parts`, tổng 3 miền = target (largest remainder). */
function distributeQuantityAcrossParts(parts: [number, number, number], target: number): [number, number, number] {
  const total = parts[0] + parts[1] + parts[2];
  if (!(target > 0) || !(total > 0)) return [0, 0, 0];
  if (Math.abs(total - target) < 1e-9) {
    return parts.map(value => Math.max(0, Math.round(value))) as [number, number, number];
  }

  const raw = parts.map(value => (value / total) * target);
  const floors = raw.map(value => Math.floor(value + 1e-9));
  let leftover = Math.round(target - floors.reduce((sum, value) => sum + value, 0));
  const byFrac = raw
    .map((value, index) => ({ index, frac: value - floors[index] }))
    .sort((a, b) => b.frac - a.frac);
  const out = [...floors] as [number, number, number];
  const step = leftover >= 0 ? 1 : -1;
  leftover = Math.abs(leftover);
  for (let i = 0; i < byFrac.length && leftover > 0; i += 1) {
    out[byFrac[i].index] += step;
    leftover -= 1;
  }
  return out.map(value => Math.max(0, value)) as [number, number, number];
}

/**
 * Bắc/Trung/Nam còn thiếu = SL miền trên đơn − SL miền đã lập LSX.
 * Nếu LSX cũ không ghi miền thì scale tỷ lệ 3 miền theo SL còn thiếu.
 */
function scaleOrderLineRegionFieldsToRemaining(
  sourceLine: OrderProductLine | undefined,
  remaining: number,
  allocatedRegions?: AllocatedRegionQuantities
): Pick<ProductionOrderEntryLine, 'slBac' | 'slTrung' | 'slNam'> | null {
  if (!sourceLine || !orderLineHasRegionQuantity(sourceLine) || !Number.isFinite(remaining) || remaining <= 0) {
    return null;
  }

  const orderBac = Math.max(0, parseProductionOrderQuantity(String(sourceLine.soLuongBac ?? '')));
  const orderTrung = Math.max(0, parseProductionOrderQuantity(String(sourceLine.soLuongTrung ?? '')));
  const orderNam = Math.max(0, parseProductionOrderQuantity(String(sourceLine.soLuongNam ?? '')));
  const orderTotal = orderBac + orderTrung + orderNam;
  if (!(orderTotal > 0)) return null;

  const allocBac = Math.max(0, allocatedRegions?.soLuongBac ?? 0);
  const allocTrung = Math.max(0, allocatedRegions?.soLuongTrung ?? 0);
  const allocNam = Math.max(0, allocatedRegions?.soLuongNam ?? 0);
  const allocRegionTotal = allocBac + allocTrung + allocNam;

  // Có LSX đã ghi Bắc/Trung/Nam → trừ đúng từng miền; không thì scale từ SL miền gốc.
  const baseParts: [number, number, number] =
    allocRegionTotal > 0
      ? [
          Math.max(0, orderBac - allocBac),
          Math.max(0, orderTrung - allocTrung),
          Math.max(0, orderNam - allocNam)
        ]
      : [orderBac, orderTrung, orderNam];

  const baseTotal = baseParts[0] + baseParts[1] + baseParts[2];
  const parts =
    baseTotal > 0 ? baseParts : ([orderBac, orderTrung, orderNam] as [number, number, number]);
  const [slBac, slTrung, slNam] = distributeQuantityAcrossParts(parts, remaining);

  return {
    slBac: String(slBac),
    slTrung: String(slTrung),
    slNam: String(slNam)
  };
}

function resolveProductionEntryRegionFields(
  order: OrderRow | undefined,
  sourceLine: OrderProductLine | undefined,
  remaining: number,
  allocatedRegions?: AllocatedRegionQuantities
): Pick<ProductionOrderEntryLine, 'slBac' | 'slTrung' | 'slNam'> {
  return (
    scaleOrderLineRegionFieldsToRemaining(sourceLine, remaining, allocatedRegions) ||
    buildSalesOrderRegionFields(order, sourceLine, remaining)
  );
}

function productionProductMatchesCode(product: ProductRow, productCode: string) {
  const key = normalizeProductCodeKey(productCode);
  if (!key) return false;
  return [product.code, product.amisCode, product.newCode].some(
    value => Boolean(value) && normalizeProductCodeKey(value) === key
  );
}

/** Ưu tiên sản phẩm theo ID; dữ liệu cũ không có ID thì dò theo mã/tên. */
export function resolveProductionCatalogProduct(
  catalogProducts: ProductRow[],
  productCode: string,
  productId = '',
  productName = '',
  productionName = ''
) {
  const codeKey = normalizeProductCodeKey(productCode);
  const idProduct = productId.trim()
    ? catalogProducts.find(product => product.id === productId.trim())
    : undefined;
  if (idProduct) return idProduct;
  const codeMatches = catalogProducts.filter(product => productionProductMatchesCode(product, productCode));
  const nameKey = productName.trim().toLocaleLowerCase('vi');
  const productionNameKey = productionName.trim().toLocaleLowerCase('vi');
  const byProductionName = productionNameKey
    ? codeMatches.find(product => product.productionName.trim().toLocaleLowerCase('vi') === productionNameKey)
    : undefined;
  const byProductName = nameKey
    ? codeMatches.find(product => product.name.trim().toLocaleLowerCase('vi') === nameKey)
    : undefined;
  const namedMatch = byProductionName || byProductName;

  if (namedMatch) return namedMatch;
  return (
    catalogProducts.find(product => normalizeProductCodeKey(product.code) === codeKey) ||
    catalogProducts.find(product => normalizeProductCodeKey(product.newCode) === codeKey) ||
    codeMatches[0]
  );
}

export function buildProductionEntryLine(
  orders: OrderRow[],
  productionOrders: ProductionOrderRow[],
  orderRef: string,
  productCode: string,
  productName = '',
  unit = '',
  productionName = '',
  productId = '',
  sourceLine?: OrderProductLine,
  sourceRemaining?: number
): Omit<ProductionOrderEntryLine, 'key' | 'orderRef'> {
  const line = sourceLine ?? orders
    .filter(order => order.orderCode === orderRef)
    .flatMap(order => getOrderProductLines(order))
    .find(item => productLineMatches(item, productCode, productId, productionName));
  const sourceOrder = orders.find(order => order.orderCode === orderRef);
  const remaining = sourceRemaining ?? getRemainingProductionQuantity(
    orders,
    productionOrders,
    orderRef,
    productCode,
    productId,
    productionName
  );
  const sourceProductId = line?.productId?.trim() || '';
  const matchProductId = sourceProductId || productId;
  const matchProductionName = productionName || line?.productionName || '';
  const allocatedRegions = sumAllocatedRegionQuantities(
    buildAllocatedLinesByOrder(productionOrders).get(orderRef.trim()),
    productCode,
    matchProductId,
    matchProductionName
  );
  const metadata = productionEntryMetadataFromOrderLine(line);
  const { slBac: _slBac, slTrung: _slTrung, slNam: _slNam, ...metadataWithoutRegion } = metadata;
  const sourceQty = parseProductionOrderQuantity(String(line?.quantity ?? ''));
  const shownQty = remaining > 0 ? String(remaining) : '';
  const draft: ProductionOrderEntryLine = {
    key: '',
    orderRef,
    productCode,
    productName,
    productionName: productionName || line?.productionName || '',
    quantity: sourceQty > 0 ? String(sourceQty) : shownQty,
    unit: unit || getOrderProductUnit(orders, orderRef, productCode, productId, productionName),
    productId: sourceProductId || undefined,
    ...metadataWithoutRegion
  };
  const rates = conversionRatesForEntry(draft, sourceQty);
  const scaled = scaleProductionEntryQuantity({ ...draft, quyDoiMotDonVi: rates }, shownQty);
  return {
    productCode,
    productName,
    productionName: draft.productionName,
    unit: draft.unit,
    // Chỉ lấy ID thật trên dòng don_hang.san_pham; không fallback từ catalog/ô chọn.
    productId: sourceProductId || undefined,
    ...metadataWithoutRegion,
    ...scaled,
    // Bắc/Trung/Nam = còn thiếu từng miền (đã trừ LSX), không lấy nguyên SL trên đơn.
    ...resolveProductionEntryRegionFields(sourceOrder, line, remaining, allocatedRegions)
  };
}

export function autofillProductKey(
  orderRef: string,
  productCode: string,
  productId = '',
  productionName = '',
  sourceLineKey = ''
) {
  const normalizedProductId = productId.trim();
  const base = normalizedProductId ? `${orderRef}::${normalizedProductId}` : `${orderRef}::code:${productCode}`;
  const withName = productionName.trim() ? `${base}::${productionName.trim()}` : base;
  return sourceLineKey ? `${withName}::line:${sourceLineKey}` : withName;
}

function getOrderCreatedAtTimestamp(value: string) {
  const raw = String(value || '').trim();
  if (!raw) return 0;

  const numeric = Number(raw);
  if (Number.isFinite(numeric)) return numeric;

  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function compareOrderCodesNewestFirst(left: string, right: string) {
  const numberFromCode = (value: string) => {
    const match = String(value || '').match(/(\d+)\s*$/);
    return match ? Number(match[1]) : null;
  };
  const leftNumber = numberFromCode(left);
  const rightNumber = numberFromCode(right);

  if (leftNumber !== null && rightNumber !== null && leftNumber !== rightNumber) {
    return rightNumber - leftNumber;
  }
  return right.localeCompare(left, 'vi');
}

function getOrderEffectiveTimestamp(order: OrderRow | undefined): number {
  if (!order) return 0;
  const created = getOrderCreatedAtTimestamp(order.createdAt);
  if (created > 0) return created;
  const orderDateParsed = Date.parse(order.orderDate || '');
  if (Number.isFinite(orderDateParsed)) return orderDateParsed;
  return 0;
}

export function sortOrderCodesNewestFirst(orderCodes: string[], orders: OrderRow[]): string[] {
  const orderMap = new Map<string, OrderRow>();
  for (const order of orders) {
    if (order.orderCode && !orderMap.has(order.orderCode)) {
      orderMap.set(order.orderCode, order);
    }
  }

  return [...orderCodes].sort((codeA, codeB) => {
    const orderA = orderMap.get(codeA);
    const orderB = orderMap.get(codeB);
    const timeA = getOrderEffectiveTimestamp(orderA);
    const timeB = getOrderEffectiveTimestamp(orderB);
    if (timeB !== timeA) return timeB - timeA;
    return compareOrderCodesNewestFirst(codeA, codeB);
  });
}

export function splitProductionOrderRefs(orderRef: string): string[] {
  return String(orderRef || '')
    .split(/[,;+]/)
    .map(part => part.trim())
    .filter(part => part && part !== '-');
}

export function filterOrdersForProductionDate(
  orders: OrderRow[],
  productionOrders: ProductionOrderRow[],
  selectedDate: string
): OrderRow[] {
  const date = selectedDate.trim();
  if (!date || orders.length === 0) return orders;

  const orderCodesOnDate = new Set<string>();
  for (const row of productionOrders) {
    if (parseProductionOrderFilterDate(row.startDate) !== date) continue;
    splitProductionOrderRefs(row.orderRef).forEach(code => orderCodesOnDate.add(code));
  }

  const filtered = orders.filter(order => {
    if (!order.orderCode || order.orderCode === '-') return false;

    const orderDate = parseProductionOrderFilterDate(order.orderDate || '');
    const matchesOrderDate = Boolean(orderDate && orderDate === date);
    const linkedOnDate = orderCodesOnDate.has(order.orderCode);
    const hasRemaining = getOrderProductLines(order).some(line => {
      const code = line.productCode?.trim();
      if (!code || code === '-') return false;
      return getRemainingProductionQuantity(orders, productionOrders, order.orderCode, code, line.productId, line.productionName) > 0;
    });

    return matchesOrderDate || linkedOnDate || (!orderDate && hasRemaining);
  });

  return filtered.length > 0
    ? filtered.sort((a, b) => a.orderCode.localeCompare(b.orderCode, 'vi'))
    : orders;
}

export function listProductOptionsForOrder(
  orders: OrderRow[],
  productionOrders: ProductionOrderRow[],
  catalogProducts: ProductRow[],
  orderRef: string
) {
  if (!orderRef) return [];

  const fromOrders = orders
    .filter(order => order.orderCode === orderRef)
    .flatMap(order =>
      getOrderProductLines(order).map((line, lineIndex) => ({
        code: line.productCode,
        name: line.productName,
        productionName: line.productionName || '',
        unit: line.unit && line.unit !== '-' ? line.unit : '',
        productId: line.productId || undefined,
        group: '',
        line,
        lineIndex
      }))
    )
    .filter(item => (item.code && item.code !== '-') || Boolean(item.productId?.trim()));

  if (fromOrders.length === 0 && catalogProducts.length > 0) {
    return catalogProducts.map((catalogProduct, index) => {
      const code = catalogProduct.code || '';
      const sourceProductId = catalogProduct.id || '';
      const productIdentity = `id:${sourceProductId}`;
      return {
        id: sourceProductId,
        optionKey: `${productIdentity}::line:${index}:1`,
        code,
        name: catalogProduct.name || code,
        productionName: catalogProduct.productionName || '',
        unit: catalogProduct.unit && catalogProduct.unit !== '-' ? catalogProduct.unit : '',
        productId: sourceProductId,
        group: catalogProduct.group || '',
        newCode: catalogProduct.newCode || '',
        orderQty: 0,
        remainingQty: 0,
        orderProductStt: index + 1,
        lineIndex: index,
        sourceLine: {
          productId: sourceProductId,
          productCode: code,
          productName: catalogProduct.name || code,
          productionName: catalogProduct.productionName || '',
          unit: catalogProduct.unit || '',
          quantity: '0',
          stt: index + 1
        } as OrderProductLine
      };
    });
  }

  const catalogById = new Map<string, ProductRow>();
  for (const product of catalogProducts) {
    if (product.id) catalogById.set(product.id, product);
  }
  const allocatedLines = buildAllocatedLinesByOrder(productionOrders).get(orderRef.trim()) ?? [];
  const orderedBeforeByProduct = new Map<string, number>();
  return fromOrders.map(meta => {
      const sourceProductId = meta.productId?.trim() || '';
      const catalogProduct = sourceProductId
        ? catalogById.get(sourceProductId)
        : (isUuidLike(meta.code) ? catalogById.get(meta.code) : undefined);
      const code = resolveActualProductCode(meta.code, sourceProductId, catalogProducts) || meta.code;
      const productIdentity = sourceProductId
        ? `id:${sourceProductId}`
        : `code:${normalizeProductCodeKey(code)}::${meta.productionName.trim().toLowerCase()}`;
      const orderQty = parseRowQuantity(meta.line.quantity);
      const orderedBefore = orderedBeforeByProduct.get(productIdentity) ?? 0;
      const allocatedQty = sumAllocatedLines(
        allocatedLines,
        code,
        sourceProductId,
        meta.productionName
      );
      const allocatedToThisLine = Math.max(0, Math.min(orderQty, allocatedQty - orderedBefore));
      orderedBeforeByProduct.set(productIdentity, orderedBefore + orderQty);

      return {
        id: sourceProductId || catalogProduct?.id || '',
        // Mỗi dòng JSON đơn hàng là một lựa chọn riêng, kể cả khi trùng sản phẩm.
        optionKey: `${productIdentity}::line:${meta.lineIndex}:${meta.line.stt ?? meta.lineIndex + 1}`,
        code,
        name: meta.name || catalogProduct?.name || code,
        productionName: meta.productionName || catalogProduct?.productionName || '',
        // ĐVT trong đơn hàng là nguồn chính; danh mục sản phẩm chỉ fallback
        // cho dữ liệu đơn hàng cũ bị thiếu ĐVT.
        unit: meta.unit || (catalogProduct?.unit && catalogProduct.unit !== '-' ? catalogProduct.unit : ''),
        productId: sourceProductId || catalogProduct?.id || '',
        group: catalogProduct?.group || meta.group,
        newCode: catalogProduct?.newCode || '',
        orderQty,
        remainingQty: Math.max(0, orderQty - allocatedToThisLine),
        orderProductStt: meta.line.stt ?? meta.lineIndex + 1,
        lineIndex: meta.lineIndex,
        sourceLine: {
          ...meta.line,
          productCode: code
        }
      };
    });
}

function productOptionsForOrderRefs(
  orderRefs: string[],
  orders: OrderRow[],
  productionOrders: ProductionOrderRow[],
  catalogProducts: ProductRow[]
) {
  const map = new Map<string, ReturnType<typeof listProductOptionsForOrder>>();
  for (const raw of orderRefs) {
    const ref = raw.trim();
    if (!ref || map.has(ref)) continue;
    map.set(ref, listProductOptionsForOrder(orders, productionOrders, catalogProducts, ref));
  }
  return map;
}

export type ProductionOrderEntryLine = {
  key: string;
  orderRef: string;
  productId?: string;
  productCode: string;
  productName: string;
  productionName: string;
  quantity: string;
  unit: string;
  orderProductStt?: number;
  conversionResults?: Array<{ unit: string; value: number }>;
  doLi?: string;
  kho?: string;
  daiM?: string;
  kg1Sp?: string;
  tongKg?: string;
  conversionSource?: string;
  note?: string;
  quyCachMDai?: number | string;

  tlCuon?: string;
  tlTam?: string;
  m2?: string;
  mDai?: string;
  /** SL theo miền, tự điền từ đơn hàng (so_luong_bac/trung/nam), lưu vào JSON san_pham lệnh SX. */
  slBac?: string;
  slTrung?: string;
  slNam?: string;
  /** Quy đổi cho 1 đơn vị SL. Giữ cố định để mỗi lần đổi SL tính lại KG / M2 / M dài. */
  quyDoiMotDonVi?: ProductionConversionRates;
  /** Người dùng đã sửa tay các ô KG / M2 / M dài (hiển thị nguyên văn, chỉ cục bộ trên form). */
  manualKg?: boolean;
  manualM2?: boolean;
  manualMDai?: boolean;
};

function productionEntryMetadataFromOrderLine(line?: OrderProductLine): Partial<ProductionOrderEntryLine> {
  if (!line) return {};
  const productionDisplayName =
    String(line.productionName || '').trim() ||
    buildOrderProductionName(line.productionName || line.productName || '', {
      cutLengthM: line.quyCachMDai ?? line.daiM
    }) ||
    undefined;
  return {
    orderProductStt: line.stt,
    conversionResults: line.conversionResults?.map(item => ({ ...item })),
    doLi: line.doLi,
    kho: line.kho,
    daiM: line.daiM,
    kg1Sp: line.kg1Sp,
    tongKg: line.tongKg,
    conversionSource: line.conversionSource,
    note: line.note,
    quyCachMDai: line.quyCachMDai,
    productionName: productionDisplayName,
    tlCuon: line.tlCuon,
    tlTam: line.tlTam,
    m2: line.m2,
    mDai: line.mDai,
    slBac: line.soLuongBac,
    slTrung: line.soLuongTrung,
    slNam: line.soLuongNam
  };
}

function emptyProductionEntryMetadata(): Partial<ProductionOrderEntryLine> {
  return {
    orderProductStt: undefined,
    conversionResults: undefined,
    doLi: undefined,
    kho: undefined,
    daiM: undefined,
    kg1Sp: undefined,
    tongKg: undefined,
    conversionSource: undefined,
    note: undefined,
    quyCachMDai: undefined,
    productionName: undefined,
    tlCuon: undefined,
    tlTam: undefined,
    m2: undefined,
    mDai: undefined,
    slBac: undefined,
    slTrung: undefined,
    slNam: undefined
  };
}

export { formatProductionNameWithLength };

export type ProductionOrderFormState = {
  code: string;
  name: string;
  entryLines: ProductionOrderEntryLine[];
  status: string;
  requiresMixingRatio: boolean;
  shift: string;
  startDate: string;
  startDateTime: string;
  endDateTime: string;
  machine: string;
  note: string;
};

function reorderList<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export function newProductionOrderEntryLine(): ProductionOrderEntryLine {
  return {
    key: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    orderRef: '',
    productCode: '',
    productName: '',
    productionName: '',
    quantity: '',
    unit: ''
  };
}

export const productionOrderLineGridClass =
  'grid-cols-[2.75rem_8.5rem_22rem_minmax(10rem,1fr)_5rem_4rem_4rem_4rem_4.5rem_4.5rem_4.5rem_4.5rem_2.5rem]';

const productionOrderLinesWidthClass = 'min-w-[96rem]';
const productionOrderModalClass =
  'flex h-[calc(100dvh-1rem)] w-full flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl sm:h-[calc(100dvh-2rem)]';

export function emptyProductionOrderForm(): ProductionOrderFormState {
  return {
    code: '',
    name: '',
    entryLines: [newProductionOrderEntryLine()],
    status: 'Chờ sx',
    requiresMixingRatio: false,
    shift: '',
    startDate: '',
    startDateTime: '',
    endDateTime: '',
    machine: '',
    note: ''
  };
}

export function productionOrderFormToCreatePayload(
  form: ProductionOrderFormState,
  lines: ProductionOrderEntryLine[]
) {
  const optionalNumber = (value: string | number | undefined) => {
    const numeric = Number(String(value ?? '').replace(',', '.'));
    return Number.isFinite(numeric) && numeric > 0 ? numeric : undefined;
  };
  const products = lines.map((line, index) => {
    const quyCachMDai = optionalNumber(line.quyCachMDai ?? line.daiM);
    const tenSanXuat = (line.productionName || '').trim();
    // Lệnh SX lấy nguyên ten_san_xuat của đơn. Không thay mét — hậu tố tem làm hàm nối thêm một mét nữa.
    const storedProductionName = stripTrailingDuplicateCutAfterTem(String(line.productionName || '').trim());
    const productionDisplayName =
      storedProductionName
        || (buildOrderProductionName(tenSanXuat || line.productName.trim(), { cutLengthM: quyCachMDai }) || '');
    const conversionResults = line.conversionResults
      ?.filter(item => item.unit.trim() && Number.isFinite(item.value))
      .map(item => ({ don_vi: item.unit.trim(), gia_tri: item.value }));
    return {
      san_pham_id: line.productId || null,
      ma_don_hang: line.orderRef.trim(),
      ma_sp: line.productCode.trim(),
      ten_sp: line.productName.trim(),
      ten_san_xuat: tenSanXuat,
      ...(productionDisplayName ? { ten_san_xuat: productionDisplayName } : {}),
      don_vi: line.unit.trim(),
      so_luong: Number(line.quantity),
      stt: index + 1,
      ...(line.doLi?.trim() ? { do_li: line.doLi.trim() } : {}),
      ...(optionalNumber(line.kho) ? { kho: optionalNumber(line.kho) } : {}),
      ...(optionalNumber(line.daiM) ? { dai_m: optionalNumber(line.daiM) } : {}),
      ...(line.note?.trim() ? { ghi_chu: line.note.trim() } : {}),
      ...(quyCachMDai ? { quy_cach_m_dai: quyCachMDai } : {}),
      ...(optionalNumber(line.kg1Sp) ? { kg_1_sp: optionalNumber(line.kg1Sp) } : {}),
      ...(optionalNumber(line.tongKg) ? { tong_kg: optionalNumber(line.tongKg) } : {}),
      ...(line.conversionSource?.trim() ? { nguon_quy_doi: line.conversionSource.trim() } : {}),
      ...(optionalNumber(line.tlCuon) ? { tl_cuon: optionalNumber(line.tlCuon) } : {}),
      ...(optionalNumber(line.tlTam) ? { tl_tam: optionalNumber(line.tlTam) } : {}),
      ...(optionalNumber(line.slBac) ? { so_luong_bac: optionalNumber(line.slBac) } : {}),
      ...(optionalNumber(line.slTrung) ? { so_luong_trung: optionalNumber(line.slTrung) } : {}),
      ...(optionalNumber(line.slNam) ? { so_luong_nam: optionalNumber(line.slNam) } : {}),
      ...(optionalNumber(line.m2) ? { m2: optionalNumber(line.m2) } : {}),
      ...(optionalNumber(line.mDai) ? { m_dai: optionalNumber(line.mDai) } : {}),
      ...(conversionResults?.length ? { ket_qua_quy_doi: conversionResults } : {})
    };
  });
  const summary = summarizeOrderProducts(
    products.map(product => ({
      productCode: product.ma_sp,
      productName: product.ten_sp,
      unit: product.don_vi,
      quantity: String(product.so_luong)
    }))
  );
  const primaryLine = lines[0];
  const orderRefs = [...new Set(lines.map(line => line.orderRef.trim()).filter(Boolean))];
  const defaultName =
    lines.length === 1
      ? primaryLine.productName || primaryLine.productCode
      : lines
          .map(line => line.productName || line.productCode)
          .filter(Boolean)
          .join(' + ');

  const payload: Record<string, unknown> = {
    ma_lenh_sx: form.code.trim(),
    ten_lenh_sx: form.name.trim() || (defaultName ? `SX ${defaultName}` : ''),
    san_pham: products,
    ma_hang: summary.productCode,
    ten_hang: summary.productName,
    so_luong: Number(summary.quantity),
    don_vi: summary.unit === '-' ? '' : summary.unit,
    trang_thai: form.status,
    can_ty_le_tron: form.requiresMixingRatio,
    ma_don_hang: orderRefs.join(', ') || primaryLine.orderRef.trim(),
    ca: form.shift.trim(),
    ngay_gio_bat_dau: mergeProductionOrderDateTime(form.startDate, form.startDateTime) || null,
    ngay_gio_ket_thuc: productionOrderApiDateTimeValue(form.endDateTime) || null,
    may: form.machine.trim(),
    ghi_chu: form.note.trim()
  };

  return payload;
}

export function productionOrderFormToPayload(
  form: ProductionOrderFormState,
  line: ProductionOrderEntryLine
) {
  return productionOrderFormToCreatePayload(form, [line]);
}

/** Chép ghi chú đơn hàng vào ô Ghi chú 1 dòng: chỉ thêm phần chưa có, nối bằng `; `. */
export function mergeProductionOrderNotes(currentNote: string, addition: string): string {
  const parts = (value: string) =>
    String(value || '')
      .split(/\n|;/)
      .map(line => line.trim())
      .filter(Boolean);
  const existingList = parts(currentNote);
  const existing = new Set(existingList);
  const missing = parts(addition).filter(line => !existing.has(line));
  return [...existingList, ...missing].join('; ');
}

const productionOrderDateTriggerClass =
  'h-12 !border-zinc-200 !bg-white px-2.5 !text-zinc-800 hover:!border-zinc-300 focus:outline-none focus:!border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10';
const productionOrderTimeInputClass =
  'h-12 w-full rounded-lg border border-zinc-200 bg-white pl-2.5 pr-8 text-sm leading-6 font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10';
/** Ô Ghi chú lệnh SX: đúng 2 dòng nhìn thấy (2×leading-5, py-0), không resize / không tự nở. */
const productionOrderNoteClass =
  'box-border h-10 w-full resize-none overflow-y-auto rounded-lg border border-zinc-200 bg-white px-3 py-0 text-sm leading-5 font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10';

/** Kiểm tra chuỗi ngày giờ ISO local `YYYY-MM-DDTHH:mm` có ngày và giờ hợp lệ. */
function isValidProductionOrderDateTime(value: string): boolean {
  const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/);
  if (!match) return false;
  return Boolean(parseDateStr(match[1]));
}

/** Bộ chọn ngày giờ tiếng Việt (`DD/MM/YYYY` + `HH:mm`), lưu chuỗi ISO `YYYY-MM-DDTHH:mm`. */
function VnDateTimePicker({
  value,
  onChange,
  fallbackDate,
  defaultTime = '08:00',
  timeLabel,
  alignRight
}: {
  value: string;
  onChange: (nextValue: string) => void;
  fallbackDate?: string;
  defaultTime?: string;
  timeLabel: string;
  alignRight?: boolean;
}) {
  const datePart = /^(\d{4}-\d{2}-\d{2})/.exec(value)?.[1] ?? '';
  const timePart = value.includes('T') ? value.split('T')[1]?.slice(0, 5) ?? '' : '';

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_98px] gap-1.5">
      <VnCalendarPicker
        value={datePart}
        onChange={nextDate => onChange(nextDate ? `${nextDate}T${timePart || defaultTime}` : '')}
        portal
        alignRight={alignRight}
        triggerClassName={productionOrderDateTriggerClass}
      />
      <TimePickerInput
        value={timePart}
        onChange={nextTime => {
          if (!nextTime) {
            onChange(datePart ? `${datePart}T` : '');
            return;
          }
          const baseDate = datePart || fallbackDate || todayIsoDate();
          onChange(`${baseDate}T${nextTime}`);
        }}
        ariaLabel={timeLabel}
        className={productionOrderTimeInputClass}
      />
    </div>
  );
}

export function AddProductionOrderModal({
  open,
  onClose,
  onCreated
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void | Promise<void>;
}) {
  const [form, setForm] = useState<ProductionOrderFormState>(emptyProductionOrderForm);
  const [selectedShifts, setSelectedShifts] = useState<string[]>([]);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingLookups, setIsLoadingLookups] = useState(false);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [productionOrders, setProductionOrders] = useState<ProductionOrderRow[]>([]);
  const [machines, setMachines] = useState<MachineRow[]>([]);
  const [settings, setSettings] = useState<ProductionOrderLookupSetting[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<ProductRow[]>([]);
  const [showAutofillOrders, setShowAutofillOrders] = useState(false);
  const [autofillSearch, setAutofillSearch] = useState('');
  const [selectedAutofillOrderCodes, setSelectedAutofillOrderCodes] = useState<string[]>([]);
  const [selectedAutofillProductKeys, setSelectedAutofillProductKeys] = useState<string[]>([]);
  const [autofillProductOrderFilter, setAutofillProductOrderFilter] = useState('all');
  const [autofillProductSearch, setAutofillProductSearch] = useState('');
  const [autofillAppendMode, setAutofillAppendMode] = useState(false);
  const [showAddLine, setShowAddLine] = useState(false);
  const [lineDraftOrderRef, setLineDraftOrderRef] = useState('');
  const [lineDraftProductCode, setLineDraftProductCode] = useState('');
  const [lineDraftQuantity, setLineDraftQuantity] = useState('');
  const [lineDraftError, setLineDraftError] = useState('');
  const [dragProductIndex, setDragProductIndex] = useState<number | null>(null);
  const [dragOverProductIndex, setDragOverProductIndex] = useState<number | null>(null);
  const dragProductIndexRef = useRef<number | null>(null);
  /** Phạm vi máy của người đăng nhập (null = không giới hạn). */
  const { scope: machineScope } = useMyMachineScope();

  useEffect(() => {
    if (!open) return;

    setForm(emptyProductionOrderForm());
    setSelectedShifts([]);
    setFormError('');
    setShowAutofillOrders(false);
    setAutofillSearch('');
    setDragProductIndex(null);
    setDragOverProductIndex(null);
    setSelectedAutofillOrderCodes([]);
    setSelectedAutofillProductKeys([]);
    setAutofillProductOrderFilter('all');
    setAutofillProductSearch('');
    setAutofillAppendMode(false);
    setShowAddLine(false);
    setLineDraftOrderRef('');
    setLineDraftProductCode('');
    setLineDraftQuantity('');
    setLineDraftError('');
    setDragProductIndex(null);
    setIsLoadingLookups(true);

  const loadLookups = async () => {
      try {
        const [orderRes, productionRes, machineRes, settingRes, productRes] = await Promise.all([
          fetch('/api/don-hang'),
          fetch('/api/lenh-sx'),
          fetch('/api/danh-sach-may'),
          fetch('/api/cai-dat'),
          fetch('/api/san-pham?format=table&mien=T%E1%BA%A5t%20c%E1%BA%A3')
        ]);

        const orderData = await orderRes.json().catch(() => ({}));
        const productionData = await productionRes.json().catch(() => ({}));
        const machineData = await machineRes.json().catch(() => ({}));
        const settingData = await settingRes.json().catch(() => ({}));
        const productData = await productRes.json().catch(() => ({}));

        if (orderRes.ok) setOrders(normalizeOrders(orderData).filter(order => !isRetailCutOrderType(order.orderType)));
        if (productionRes.ok) setProductionOrders(normalizeProductionOrders(productionData));
        if (machineRes.ok) setMachines(normalizeMachines(machineData));
        if (settingRes.ok) setSettings(mapProductionOrderSettings(settingData));
        if (productRes.ok) setCatalogProducts(normalizeProducts(productData));

      } catch (error: any) {
        setFormError(error?.message || 'Không thể tải dữ liệu đơn hàng, máy và ca.');
      } finally {
        setIsLoadingLookups(false);
      }
    };

    loadLookups();
  }, [open]);

  useEffect(() => {
    const handleGlobalDragEnd = () => {
      setDragProductIndex(null);
      setDragOverProductIndex(null);
    };
    window.addEventListener('dragend', handleGlobalDragEnd);
    return () => window.removeEventListener('dragend', handleGlobalDragEnd);
  }, []);

  /** Đơn còn SL chưa lập lệnh — không lọc theo Ngày bắt đầu: hiện mọi đơn chưa đủ SX / chưa có lệnh. */
  const selectOrdersWithRemainingQty = (list: typeof orders) => {
    const allocatedByOrder = buildAllocatedLinesByOrder(productionOrders);
    const linesByCode = new Map<string, ReturnType<typeof getOrderProductLines>>();
    for (const order of orders) {
      if (!order.orderCode) continue;
      const lines = getOrderProductLines(order);
      const existing = linesByCode.get(order.orderCode);
      if (existing) existing.push(...lines);
      else linesByCode.set(order.orderCode, [...lines]);
    }
    return list.filter(order => {
      const lines = linesByCode.get(order.orderCode) ?? [];
      const allocated = allocatedByOrder.get(order.orderCode);
      return lines.some(line => {
        const productCode = line.productCode?.trim();
        if (!productCode || productCode === '-') return false;
        let ordered = 0;
        for (const item of lines) {
          if (productLineMatches(item, productCode, line.productId || '')) {
            ordered += parseRowQuantity(item.quantity);
          }
        }
        if (ordered <= 0) return false;
        return ordered - sumAllocatedLines(allocated, productCode, line.productId || '') > 0;
      });
    });
  };

  const ordersWithProductionProducts = useMemo(
    () => selectOrdersWithRemainingQty(orders),
    [orders, productionOrders]
  );

  /** Modal Tự điền không lọc theo ngày: toàn bộ đơn, chỉ giữ đơn chưa đủ SX / chưa có lệnh. */
  const ordersForAutofillDate = useMemo(() => orders, [orders]);

  const modalOrdersWithRemaining = useMemo(
    () => selectOrdersWithRemainingQty(ordersForAutofillDate),
    [ordersForAutofillDate, orders, productionOrders]
  );

  const orderCodeOptions = useMemo(() => {
    return [...new Set(ordersWithProductionProducts.map(order => order.orderCode).filter(code => code && code !== '-'))].sort(
      (a, b) => String(a).localeCompare(String(b), 'vi')
    );
  }, [ordersWithProductionProducts]);

  /** Ghi chú chung của các đơn hàng đang có trong lệnh (Mã đơn - ghi chú, mỗi dòng một ghi chú). */
  const formOrderNotesText = useMemo(
    () =>
      buildOrderGeneralNotesText(
        orders,
        form.entryLines.map(line => line.orderRef)
      ),
    [orders, form.entryLines]
  );

  const entryOrderRefKey = form.entryLines.map(line => line.orderRef.trim()).join('\n');
  const productOptionsByOrderRef = useMemo(
    () => productOptionsForOrderRefs(
      [...entryOrderRefKey.split('\n'), lineDraftOrderRef],
      orders,
      productionOrders,
      catalogProducts
    ),
    [entryOrderRefKey, lineDraftOrderRef, orders, productionOrders, catalogProducts]
  );

  const shiftOptions = useMemo(() => {
    const fromSettings = settings
      .filter(
        setting =>
          setting.loaiCaiDat === 'Thời gian' ||
          setting.loaiCaiDat === 'Sản xuất' ||
          /ca/i.test(setting.name) ||
          /ca/i.test(setting.code)
      )
      .map(setting => setting.name || setting.code)
      .filter((name, index, arr) => name && arr.indexOf(name) === index);

    return fromSettings.length > 0 ? fromSettings : [...STANDARD_SHIFTS];
  }, [settings]);

  const assignedMachineKeys = useMemo(() => {
    if (selectedShifts.length === 0) return new Set<string>();

    const keys = settings
      .filter(
        setting =>
          setting.loaiCaiDat === 'Ca máy' &&
          selectedShifts.some(shift => settingMatchesShift(setting, shift))
      )
      .flatMap(setting =>
        [setting.code, setting.name].filter(value => value && value !== '-').map(value => value.toLowerCase())
      );

    return new Set(keys);
  }, [selectedShifts, settings]);

  const availableMachines = useMemo(() => {
    return machines
      .filter(machine => {
        const candidates = [machine.code, machine.name]
          .filter(value => value && value !== '-')
          .map(value => value.toLowerCase());

        return !candidates.some(
          key =>
            assignedMachineKeys.has(key) ||
            [...assignedMachineKeys].some(assigned => key.includes(assigned) || assigned.includes(key))
        );
      })
      // Phạm vi máy của người đăng nhập: chỉ hiện máy được phân công (rỗng = tất cả).
      .filter(machine => !machineScope || machineScope.length === 0 || machineInScope(machine, machineScope));
  }, [assignedMachineKeys, machines, machineScope]);

  // Người chỉ được phân công đúng 1 máy và máy đó còn trống ca → tự chọn sẵn.
  useEffect(() => {
    if (!open || form.machine) return;
    if (availableMachines.length !== 1) return;
    const only = availableMachines[0];
    const label = String(only.name || only.code || '').trim();
    if (label) setForm(prev => (prev.machine ? prev : { ...prev, machine: label }));
  }, [open, availableMachines, form.machine]);

  const productionCodesByOrder = useMemo(() => {
    const byOrder = new Map<string, Set<string>>();
    for (const production of productionOrders) {
      const refs = new Set([
        ...splitProductionOrderRefs(production.orderRef),
        ...getProductionOrderProductLines(production).flatMap(line => splitProductionOrderRefs(line.orderRef ?? ''))
      ]);
      for (const ref of refs) {
        const codes = byOrder.get(ref) ?? new Set<string>();
        if (production.code && production.code !== '-') codes.add(production.code);
        byOrder.set(ref, codes);
      }
    }
    return byOrder;
  }, [productionOrders]);

  const remainingAutofillOrderCodes = useMemo(
    () => new Set(modalOrdersWithRemaining.map(order => order.orderCode)),
    [modalOrdersWithRemaining]
  );

  const { unplannedAutofillOrders, plannedAutofillOrders } = useMemo(() => {
    const normalized = autofillSearch.trim().toLowerCase();
    const matching = ordersForAutofillDate
      .filter(order => {
        if (!normalized) return true;
        const productionCodes = [...(productionCodesByOrder.get(order.orderCode) ?? [])].join(' ');
        return `${order.orderCode} ${order.customer} ${formatOrderProductsSummary(getOrderProductLines(order))} ${productionCodes}`
          .toLowerCase()
          .includes(normalized);
      })
      .sort((a, b) => {
        const createdAtDiff =
          getOrderCreatedAtTimestamp(b.createdAt) - getOrderCreatedAtTimestamp(a.createdAt);
        return createdAtDiff || compareOrderCodesNewestFirst(a.orderCode, b.orderCode);
      });
    return {
      unplannedAutofillOrders: matching.filter(order => remainingAutofillOrderCodes.has(order.orderCode)),
      plannedAutofillOrders: matching.filter(order =>
        productionCodesByOrder.has(order.orderCode) && !remainingAutofillOrderCodes.has(order.orderCode)
      )
    };
  }, [autofillSearch, ordersForAutofillDate, productionCodesByOrder, remainingAutofillOrderCodes]);

  const sortedSelectedOrderCodes = useMemo(
    () => sortOrderCodesNewestFirst(selectedAutofillOrderCodes, orders),
    [selectedAutofillOrderCodes, orders]
  );

  const autofillProductCandidates = useMemo(() => {
    return sortedSelectedOrderCodes.flatMap(orderRef => {
      return listProductOptionsForOrder(ordersForAutofillDate, productionOrders, catalogProducts, orderRef)
        .filter(product => product.orderQty > 0 && product.remainingQty > 0)
        .map(product => ({
            key: autofillProductKey(
              orderRef,
              product.code,
              product.productId,
              product.productionName,
              `${product.lineIndex}:${product.orderProductStt}`
            ),
            orderRef,
            productId: product.productId,
            productCode: product.code,
            productName: product.name,
            productionName: product.productionName,
            unit: product.unit,
            remainingQty: product.remainingQty,
            lineIndex: product.lineIndex,
            sourceLine: product.sourceLine
          }))
        .sort((a, b) => a.lineIndex - b.lineIndex);
    });
  }, [sortedSelectedOrderCodes, orders, ordersForAutofillDate, productionOrders, catalogProducts]);

  const autofillOrderFilterOptions = useMemo(
    () => [
      { value: 'all', label: `Tất cả đơn đã chọn (${sortedSelectedOrderCodes.length})` },
      ...sortedSelectedOrderCodes.map(orderCode => ({ value: orderCode, label: orderCode }))
    ],
    [sortedSelectedOrderCodes]
  );

  const filteredAutofillProducts = useMemo(() => {
    const byOrder =
      autofillProductOrderFilter === 'all'
        ? autofillProductCandidates
        : autofillProductCandidates.filter(item => item.orderRef === autofillProductOrderFilter);

    const normalized = autofillProductSearch.trim().toLowerCase();
    if (!normalized) return byOrder;

    return byOrder.filter(item =>
      `${item.productCode} ${item.productName} ${item.productionName} ${item.sourceLine.quyCachMDai ?? ''} ${item.orderRef} ${item.unit}`
        .toLowerCase()
        .includes(normalized)
    );
  }, [autofillProductCandidates, autofillProductOrderFilter, autofillProductSearch]);

  const allFilteredProductsSelected =
    filteredAutofillProducts.length > 0 &&
    filteredAutofillProducts.every(item => selectedAutofillProductKeys.includes(item.key));

  const toggleAutofillOrderCode = (orderCode: string) => {
    setSelectedAutofillOrderCodes(prev => {
      const isSelected = prev.includes(orderCode);
      if (isSelected) {
        setSelectedAutofillProductKeys(keys =>
          keys.filter(key => !key.startsWith(`${orderCode}::`))
        );
        setAutofillProductOrderFilter(current => (current === orderCode ? 'all' : current));
        return prev.filter(code => code !== orderCode);
      }
      return [...prev, orderCode];
    });
  };

  const toggleAutofillProductKey = (key: string) => {
    setSelectedAutofillProductKeys(prev =>
      prev.includes(key) ? prev.filter(item => item !== key) : [...prev, key]
    );
  };

  const toggleAutofillSelectAllFiltered = () => {
    const keys = filteredAutofillProducts.map(item => item.key);
    if (allFilteredProductsSelected) {
      setSelectedAutofillProductKeys(prev => prev.filter(key => !keys.includes(key)));
      return;
    }
    setSelectedAutofillProductKeys(prev => [...new Set([...prev, ...keys])]);
  };

  /** Mở modal Tự điền: hiện mọi đơn chưa đủ SX / chưa có lệnh, không lọc theo ngày. */
  const openAutofillModal = () => {
    setAutofillSearch('');
    setSelectedAutofillOrderCodes([]);
    setSelectedAutofillProductKeys([]);
    setAutofillProductOrderFilter('all');
    setAutofillProductSearch('');
    setShowAutofillOrders(true);
  };

  const applyAutofillOrders = () => {
    const selectedCodes = [...new Set(sortedSelectedOrderCodes.map(code => code.trim()).filter(Boolean))];
    if (selectedCodes.length === 0) {
      setFormError('Vui lòng tick ít nhất một đơn hàng để tự điền.');
      return;
    }

    const selectedProducts = autofillProductCandidates.filter(item =>
      selectedAutofillProductKeys.includes(item.key)
    );

    if (selectedProducts.length === 0) {
      setFormError('Vui lòng chọn ít nhất một sản phẩm trong đơn hàng.');
      return;
    }

    const nextLines = selectedProducts.map(product => ({
      key: `entry-${product.orderRef}-${product.productCode}-${Math.random().toString(36).slice(2, 7)}`,
      orderRef: product.orderRef,
      ...buildProductionEntryLine(
        orders,
        productionOrders,
        product.orderRef,
        product.productCode,
        product.productName,
        product.unit,
        product.productionName,
        product.productId,
        product.sourceLine,
        product.remainingQty
      )
    }));

    setForm(prev => {
      const hasExistingData = prev.entryLines.some(
        line => line.orderRef.trim() || line.productCode.trim() || Number(line.quantity) > 0
      );

      // Ghi chú chung của đơn hàng chưa chuyển sang lệnh SX trước đây → tự điền
      // dạng "Mã đơn hàng - ghi chú" (mỗi ghi chú một dòng) khi ô ghi chú còn trống.
      const autoNotes = buildOrderGeneralNotesText(
        orders,
        nextLines.map(line => line.orderRef)
      );
      const nextNote = prev.note.trim() ? prev.note : autoNotes;

      if (!hasExistingData || !autofillAppendMode) {
        return {
          ...prev,
          entryLines: nextLines,
          note: nextNote
        };
      }

      const validExisting = prev.entryLines.filter(
        line => line.orderRef.trim() && line.productCode.trim()
      );
      const mergedNotes = prev.note.trim()
        ? prev.note
        : buildOrderGeneralNotesText(orders, [
            ...validExisting.map(line => line.orderRef),
            ...nextLines.map(line => line.orderRef)
          ]);
      return {
        ...prev,
        entryLines: [...validExisting, ...nextLines],
        note: mergedNotes
      };
    });

    setFormError('');
    setShowAutofillOrders(false);
  };

  const openAddLine = () => {
    setLineDraftOrderRef('');
    setLineDraftProductCode('');
    setLineDraftQuantity('');
    setLineDraftError('');
    setShowAddLine(true);
  };

  const closeAddLine = () => {
    setShowAddLine(false);
    setLineDraftError('');
  };

  const confirmAddLine = () => {
    const orderRef = lineDraftOrderRef.trim();
    const productCode = lineDraftProductCode.trim();
    const quantityRaw = lineDraftQuantity.trim();
    const quantity = Number(quantityRaw);

    if (!orderRef) {
      setLineDraftError('Vui lòng chọn mã đơn hàng.');
      return;
    }
    if (!productCode) {
      setLineDraftError('Vui lòng chọn mã hàng.');
      return;
    }
    if (!quantityRaw || !Number.isFinite(quantity) || quantity <= 0) {
      setLineDraftError('Số lượng phải lớn hơn 0.');
      return;
    }

    const selectedProduct = listProductOptionsForOrder(
      orders,
      productionOrders,
      catalogProducts,
      orderRef
    ).find(item => item.optionKey === productCode || item.code === productCode);
    const resolvedProductCode = selectedProduct?.code || resolveActualProductCode(productCode, selectedProduct?.id, catalogProducts);
    const built = buildProductionEntryLine(
      orders,
      productionOrders,
      orderRef,
      resolvedProductCode || productCode,
      selectedProduct?.name || '',
      selectedProduct?.unit || '',
      selectedProduct?.productionName || '',
      selectedProduct?.id || '',
      selectedProduct?.sourceLine,
      selectedProduct?.remainingQty
    );

    const drafted: ProductionOrderEntryLine = {
      key: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      orderRef,
      ...built,
      productCode: resolvedProductCode || productCode,
      productName: built.productName || built.productCode,
      productionName: built.productionName || '',
      unit: built.unit
    };
    const newLine: ProductionOrderEntryLine = {
      ...drafted,
      ...scaleProductionEntryQuantity(drafted, String(quantity))
    };

    setForm(prev => ({
      ...prev,
      entryLines: [...prev.entryLines, newLine]
    }));
    setShowAddLine(false);
    setLineDraftError('');
  };

  const updateEntryLine = (key: string, patch: Partial<ProductionOrderEntryLine>) => {
    setForm(prev => ({
      ...prev,
      entryLines: prev.entryLines.map(line => (line.key === key ? { ...line, ...patch } : line))
    }));
  };

  const handleEntryOrderChange = (key: string, orderRef: string) => {
    const currentLine = form.entryLines.find(l => l.key === key);
    if (currentLine && currentLine.orderRef.trim() === orderRef.trim()) {
      return;
    }
    const options = listProductOptionsForOrder(orders, productionOrders, catalogProducts, orderRef);
    let patch: Partial<ProductionOrderEntryLine> = {
      orderRef,
      productCode: '',
      productName: '',
      productionName: '',
      quantity: '',
      unit: '',
      ...emptyProductionEntryMetadata()
    };
    if (options.length === 1) {
      const product = options[0];
      patch = {
        orderRef,
        ...buildProductionEntryLine(
          orders,
          productionOrders,
          orderRef,
          product.code,
          product.name,
          product.unit,
          product.productionName,
          product.id,
          product.sourceLine,
          product.remainingQty
        )
      };
    }
    updateEntryLine(key, patch);
  };

  const handleEntryProductChange = (
    key: string,
    orderRef: string,
    productIdentifier: string | ReturnType<typeof listProductOptionsForOrder>[number]
  ) => {
    const currentLine = form.entryLines.find(l => l.key === key);

    if (!productIdentifier) {
      updateEntryLine(key, {
        productCode: '',
        productName: '',
        productionName: '',
        quantity: '',
        unit: '',
        productId: '',
        ...emptyProductionEntryMetadata()
      });
      return;
    }

    const options = listProductOptionsForOrder(orders, productionOrders, catalogProducts, orderRef);
    const product = typeof productIdentifier === 'object'
      ? productIdentifier
      : options.find(item => item.optionKey === productIdentifier) ||
        options.find(item => (productIdentifier && item.productId === productIdentifier) || item.code === productIdentifier) ||
        (() => {
          const cat = catalogProducts.find(p => p.id === productIdentifier || p.code === productIdentifier);
          if (!cat) return undefined;
          return {
            id: cat.id,
            optionKey: `cat:${cat.id}`,
            code: cat.code,
            name: cat.name,
            productionName: cat.productionName || '',
            unit: cat.unit || '',
            productId: cat.id,
            orderQty: 0,
            remainingQty: 0,
            orderProductStt: 1,
            lineIndex: 0,
            sourceLine: {
              productId: cat.id,
              productCode: cat.code,
              productName: cat.name,
              productionName: cat.productionName || '',
              unit: cat.unit || '',
              quantity: '0'
            } as OrderProductLine
          } as (typeof options)[number];
        })();

    if (!product) return;

    const resolvedProductCode = resolveActualProductCode(product.code, product.productId, catalogProducts);

    const isSameProduct = Boolean(
      currentLine &&
      currentLine.orderProductStt === product.orderProductStt &&
      (
        (product.productId && currentLine.productId && product.productId === currentLine.productId) ||
        (resolvedProductCode && currentLine.productCode && resolvedProductCode.trim() === currentLine.productCode.trim())
      ) &&
      (
        !product.productionName || !currentLine.productionName || product.productionName.trim() === currentLine.productionName.trim()
      )
    );

    if (isSameProduct) {
      if (!currentLine?.quantity.trim() && product.remainingQty > 0) {
        updateEntryLine(key, scaleProductionEntryQuantity(currentLine, String(product.remainingQty)));
      }
      return;
    }

    const built = buildProductionEntryLine(
      orders,
      productionOrders,
      orderRef,
      resolvedProductCode || product.code,
      product.name,
      product.unit,
      product.productionName,
      product.productId,
      product.sourceLine,
      product.remainingQty
    );
    updateEntryLine(key, {
      ...built,
      productCode: resolvedProductCode || product.code
    });
  };

  const applyShifts = (nextShifts: string[]) => {
    setSelectedShifts(nextShifts);
    setForm(prev => {
      const baseDate = prev.startDate || todayIsoDate();
      let endDateTime = prev.endDateTime;
      let startDateTime = prev.startDateTime;

      if (nextShifts.length > 0) {
        endDateTime = computeLatestShiftEndDateTime(baseDate, nextShifts, settings);
        startDateTime = computeEarliestShiftStartDateTime(baseDate, nextShifts, settings);
      }

      return {
        ...prev,
        machine: '',
        endDateTime,
        startDateTime
      };
    });
  };

  const moveProductLine = (from: number, to: number) => {
    setForm(prev => ({
      ...prev,
      entryLines: reorderList(prev.entryLines, from, to)
    }));
  };

  const handleProductDragStart = (event: React.DragEvent<HTMLElement>, index: number) => {
    dragProductIndexRef.current = index;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(index));
    setTimeout(() => {
      setDragProductIndex(index);
    }, 0);
  };

  const handleProductDragOver = (event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  };

  const handleProductDragEnter = (event: React.DragEvent<HTMLElement>, index: number) => {
    event.preventDefault();
    if (dragProductIndexRef.current !== null && dragProductIndexRef.current !== index) {
      setDragOverProductIndex(index);
    }
  };

  const handleProductDragLeave = (event: React.DragEvent<HTMLElement>, index: number) => {
    const related = event.relatedTarget as Node | null;
    if (!event.currentTarget.contains(related)) {
      setDragOverProductIndex(current => (current === index ? null : current));
    }
  };

  const handleProductDrop = (event: React.DragEvent<HTMLElement>, index: number) => {
    event.preventDefault();
    event.stopPropagation();
    let sourceIndex = dragProductIndexRef.current;
    if (sourceIndex === null) {
      const data = event.dataTransfer.getData('text/plain');
      if (data !== '' && !isNaN(Number(data))) {
        sourceIndex = Number(data);
      }
    }
    if (sourceIndex !== null && sourceIndex !== index) {
      moveProductLine(sourceIndex, index);
    }
    dragProductIndexRef.current = null;
    setDragProductIndex(null);
    setDragOverProductIndex(null);
  };

  const handleProductDragEnd = () => {
    dragProductIndexRef.current = null;
    setDragProductIndex(null);
    setDragOverProductIndex(null);
  };

  if (!open) return null;

  const handleSubmit = async () => {
    const filledLines = form.entryLines.filter(line => line.orderRef.trim() && line.productCode.trim());

    if (filledLines.length === 0) {
      setFormError('Vui lòng thêm ít nhất một dòng đơn hàng và mã hàng.');
      return;
    }

    for (const line of filledLines) {
      const quantity = Number(line.quantity);
      const productName = line.productName || line.productCode;
      if (!Number.isFinite(quantity) || quantity <= 0) {
        setFormError(`Số lượng phải lớn hơn 0 cho ${productName}.`);
        return;
      }
      const ordered = getOrderProductQuantity(orders, line.orderRef.trim(), line.productCode, line.productId);
      if (ordered <= 0) {
        setFormError(`${productName} không có trong đơn ${line.orderRef} hoặc chưa có số lượng đặt hàng.`);
        return;
      }
      // Số lượng sản xuất có thể vượt số lượng đặt hàng. “Còn lại” chỉ là
      // thông tin tham khảo, không được dùng để chặn việc lập lệnh SX.
    }
    if (selectedShifts.length === 0) {
      setFormError('Vui lòng chọn ít nhất một ca.');
      return;
    }
    if (!form.machine.trim()) {
      setFormError('Vui lòng chọn máy.');
      return;
    }
    if (!form.startDate.trim()) {
      setFormError('Vui lòng chọn ngày.');
      return;
    }
    if (!parseDateStr(form.startDate.trim())) {
      setFormError('Ngày bắt đầu không hợp lệ.');
      return;
    }
    if (!form.endDateTime.trim()) {
      setFormError('Vui lòng chọn ngày giờ kết thúc.');
      return;
    }
    if (!isValidProductionOrderDateTime(form.endDateTime)) {
      setFormError('Ngày giờ kết thúc không hợp lệ (định dạng DD/MM/YYYY và HH:mm).');
      return;
    }
    if (form.startDateTime.trim() && !isValidProductionOrderDateTime(form.startDateTime)) {
      setFormError('Giờ bắt đầu không hợp lệ (định dạng HH:mm).');
      return;
    }
    if (form.startDateTime.trim() && form.endDateTime.trim()) {
      const startMs = new Date(form.startDateTime).getTime();
      const endMs = new Date(form.endDateTime).getTime();
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs < startMs) {
        setFormError('Ngày giờ kết thúc phải bằng hoặc sau ngày bắt đầu.');
        return;
      }
    }

    setIsSaving(true);
    setFormError('');

    try {
      const fallbackNotes = buildOrderGeneralNotesText(
        orders,
        filledLines.map(line => line.orderRef)
      );
      const shiftForm: ProductionOrderFormState = {
        ...form,
        // Một lệnh SX có thể phụ trách nhiều ca; lưu danh sách ca trên cùng bản ghi.
        shift: selectedShifts.join(', '),
        // Đơn hàng có đơn nào thì ghi chú chung đơn đó chuyển sang lệnh SX.
        note: form.note.trim() ? form.note : fallbackNotes
      };
      const res = await fetch('/api/lenh-sx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          productionOrderFormToCreatePayload(shiftForm, filledLines)
        )
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Không thể tạo lệnh sản xuất.');
      }

      await onCreated();
      onClose();
    } catch (error: any) {
      setFormError(error.message || 'Không thể tạo lệnh sản xuất.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-2 sm:p-4 backdrop-blur-sm">
      <div className={productionOrderModalClass}>
        <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 py-3">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">Thêm lệnh sản xuất mới</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="h-9 rounded-lg border border-zinc-200 px-3 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50 disabled:opacity-60"
          >
            Đóng
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {formError && (
            <div className="mx-4 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold leading-5 text-rose-700">
              {formError}
            </div>
          )}

          {isLoadingLookups && (
            <div className="mx-4 mt-3 flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-600">
              <Loader2 className="h-4 w-4 animate-spin" />
              Đang tải đơn hàng, máy và ca...
            </div>
          )}

          <div className="space-y-3 p-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-black uppercase tracking-wider text-amber-800">
                  Ghi chú chung từ đơn hàng (tự động)
                </p>
                {formOrderNotesText ? (
                  <button
                    type="button"
                    onClick={() =>
                      setForm(prev => ({
                        ...prev,
                        note: mergeProductionOrderNotes(prev.note, formOrderNotesText)
                      }))
                    }
                    className="h-7 rounded-lg border border-amber-300 bg-white px-2.5 text-[11px] font-extrabold text-amber-800 transition hover:bg-amber-100"
                  >
                    Chép vào ghi chú chung
                  </button>
                ) : null}
              </div>
              {formOrderNotesText ? (
                <pre className="mt-1.5 whitespace-pre-wrap break-words text-xs font-semibold leading-5 text-amber-900">
                  {formOrderNotesText}
                </pre>
              ) : (
                <p className="mt-1 text-xs font-semibold text-amber-700">
                  Đơn hàng trong lệnh chưa có ghi chú chung.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="block text-xs font-black uppercase tracking-wider text-zinc-500">Mã lệnh</span>
                <input
                  value={form.code}
                  onChange={e => setForm(prev => ({ ...prev, code: e.target.value }))}
                  className={orderFieldClass}
                  placeholder="Để trống = tự sinh"
                />
              </label>
              <div className="space-y-1.5">
                <span className="block text-xs font-black uppercase tracking-wider text-zinc-500">Ngày bắt đầu *</span>
                <VnCalendarPicker
                  value={form.startDate}
                  onChange={startDate => {
                    setForm(prev => {
                      const startDateTime = startDate
                        ? (selectedShifts.length > 0
                            ? computeEarliestShiftStartDateTime(startDate, selectedShifts, settings)
                            : mergeProductionOrderDateTime(startDate, prev.startDateTime))
                        : '';
                      const endDateTime = startDate
                        ? (selectedShifts.length > 0
                            ? computeLatestShiftEndDateTime(startDate, selectedShifts, settings)
                            : mergeProductionOrderDateTime(startDate, prev.endDateTime || `${startDate}T18:00`))
                        : '';
                      return {
                        ...prev,
                        startDate,
                        startDateTime,
                        endDateTime
                      };
                    });
                  }}
                  portal
                  triggerClassName={productionOrderDateTriggerClass}
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <div className={productionOrderLinesWidthClass}>
                <RepeatableLinesBlock
                  className="w-full"
                  linesClassName="space-y-3 pt-1"
                  title="Đơn hàng & mã hàng"
                  required
                  showColumnHeaders
                  alwaysShowColumnHeaders
                  gridTemplateClass={productionOrderLineGridClass}
                  headerClassName="px-[12px]"
                  onAdd={() =>
                    setForm(prev => ({
                      ...prev,
                      entryLines: [...prev.entryLines, newProductionOrderEntryLine()]
                    }))
                  }
                  extraHeaderButtons={
                    <div className="flex items-center gap-2">
                      {dragProductIndex !== null && (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700">
                          <span>Kéo #{dragProductIndex + 1}</span>
                          <ChevronRight className="h-3.5 w-3.5 text-red-500" />
                          {dragOverProductIndex !== null && dragOverProductIndex !== dragProductIndex ? (
                            <span className="font-black text-[#ef1b2d]">Thả tại vị trí #{dragOverProductIndex + 1}</span>
                          ) : (
                            <span className="text-zinc-500 font-medium italic">Chọn ô đích</span>
                          )}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={openAutofillModal}
                        disabled={isLoadingLookups || ordersWithProductionProducts.length === 0}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#ef1b2d]/25 bg-red-50 px-3 text-[11px] font-extrabold text-[#ef1b2d] transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        Tự điền từ đơn hàng
                      </button>
                    </div>
                  }
                  columns={[
                    { key: 'stt', label: 'STT', className: 'text-center' },
                    { key: 'order', label: 'Mã đơn', required: true },
                    { key: 'code', label: 'Mã hàng', required: true },
                    { key: 'name', label: 'Tên sản xuất' },
                    { key: 'unit', label: 'ĐVT', className: 'text-center' },
                    { key: 'bac', label: 'Bắc', className: 'text-center' },
                    { key: 'trung', label: 'Trung', className: 'text-center' },
                    { key: 'nam', label: 'Nam', className: 'text-center' },
                    { key: 'qty', label: 'SL', className: 'text-center', required: true },
                    { key: 'kg', label: 'KG', className: 'text-center' },
                    { key: 'm2', label: 'M2', className: 'text-center' },
                    { key: 'mdai', label: 'M dài', className: 'text-center' },
                    { key: 'actions', label: '', className: 'text-center' }
                  ]}
                >
                  {form.entryLines.map((line, index) => {
                    const isDragged = dragProductIndex === index;
                    const isTarget = dragProductIndex !== null && dragOverProductIndex === index && dragProductIndex !== index;
                    const productOptions = productOptionsByOrderRef.get(line.orderRef.trim()) ?? [];
                    const resolvedLineProductCode = resolveActualProductCode(
                      line.productCode,
                      line.productId,
                      catalogProducts
                    );
                    const selectedProduct =
                      productOptions.find(item =>
                        line.orderProductStt !== undefined &&
                        item.orderProductStt === line.orderProductStt &&
                        (line.productId ? item.productId === line.productId : item.code === resolvedLineProductCode)
                      ) ||
                      productOptions.find(item =>
                        (line.productId ? item.productId === line.productId : item.code === resolvedLineProductCode) &&
                        (line.productionName ? item.productionName === line.productionName : true)
                      ) ||
                      productOptions.find(item =>
                        line.productId ? item.productId === line.productId : item.code === resolvedLineProductCode
                      ) ||
                      productOptions.find(item => item.code === resolvedLineProductCode);
                    const allowedUnits = allowedOrderUnits(selectedProduct);
                    const effectiveUnit = selectedProduct
                      ? (allowedUnits.includes(line.unit.trim()) ? line.unit.trim() : allowedUnits[0] || 'kg')
                      : line.unit;
                    const kgValue = productionEntryConversionValue(line, 'kg');
                    const m2Value = productionEntryConversionValue(line, 'm2');
                    const mdaiValue = productionEntryConversionValue(line, 'm dài');

                    return (
                      <div
                        key={line.key}
                        onDragOver={handleProductDragOver}
                        onDragEnter={event => handleProductDragEnter(event, index)}
                        onDragLeave={event => handleProductDragLeave(event, index)}
                        onDrop={event => handleProductDrop(event, index)}
                        className={`group relative rounded-xl border-2 p-2.5 mb-3 transition-colors ${
                          isDragged
                            ? 'opacity-40 border-dashed border-zinc-300 bg-zinc-50'
                            : isTarget
                              ? 'border-[#ef1b2d] bg-red-50/80 shadow-lg ring-2 ring-red-300'
                              : 'border-zinc-200/90 bg-white shadow-xs hover:border-zinc-300'
                        }`}
                      >
                        {isTarget && (
                          <div className="absolute -top-2.5 right-4 z-20 flex items-center gap-1.5 rounded-full border border-[#ef1b2d] bg-[#ef1b2d] px-3 py-0.5 text-[11px] font-black text-white shadow-md pointer-events-none animate-in fade-in zoom-in-95 duration-100">
                            <span>Thả vào đây ➔ Vị trí #{index + 1}</span>
                            <span className="text-red-200 font-semibold">(từ #{dragProductIndex !== null ? dragProductIndex + 1 : '?'})</span>
                          </div>
                        )}
                        <RepeatableLineRow gridTemplateClass={productionOrderLineGridClass} className="items-center !py-0">
                          <div
                            className={`group/handle relative flex h-11 w-full shrink-0 items-center justify-between rounded-lg border font-black transition-colors select-none p-0.5 ${
                              isTarget
                                ? 'border-[#ef1b2d] bg-[#ef1b2d] text-white shadow-md ring-2 ring-red-300'
                                : isDragged
                                  ? 'border-dashed border-zinc-400 bg-zinc-200 text-zinc-400'
                                  : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 hover:bg-zinc-100 hover:text-zinc-900'
                            }`}
                          >
                            <div
                              data-drag-handle="true"
                              draggable={form.entryLines.length > 1}
                              onDragStart={event => handleProductDragStart(event, index)}
                              onDragEnd={handleProductDragEnd}
                              title="Kéo để đổi thứ tự"
                              className={`flex h-full flex-1 items-center justify-center gap-0.5 ${
                                form.entryLines.length > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
                              }`}
                            >
                              <GripVertical className={`h-3.5 w-3.5 shrink-0 ${isTarget ? 'text-white' : 'text-zinc-400'}`} />
                              <span className="text-xs font-black tabular-nums">{index + 1}</span>
                            </div>
                            {form.entryLines.length > 1 && (
                              <div className="flex flex-col justify-center gap-0.5 pl-0.5 pr-0.5">
                                <button
                                  type="button"
                                  title="Chuyển lên"
                                  disabled={index === 0}
                                  onClick={e => {
                                    e.stopPropagation();
                                    moveProductLine(index, index - 1);
                                  }}
                                  className={`flex h-4 w-3.5 items-center justify-center rounded transition disabled:pointer-events-none disabled:opacity-20 ${
                                    isTarget ? 'text-white hover:bg-white/20' : 'text-zinc-400 hover:bg-zinc-200 hover:text-zinc-800'
                                  }`}
                                >
                                  <ChevronUp className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  title="Chuyển xuống"
                                  disabled={index === form.entryLines.length - 1}
                                  onClick={e => {
                                    e.stopPropagation();
                                    moveProductLine(index, index + 1);
                                  }}
                                  className={`flex h-4 w-3.5 items-center justify-center rounded transition disabled:pointer-events-none disabled:opacity-20 ${
                                    isTarget ? 'text-white hover:bg-white/20' : 'text-zinc-400 hover:bg-zinc-200 hover:text-zinc-800'
                                  }`}
                                >
                                  <ChevronDown className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="w-full min-w-0">
                            <SearchableSelect
                              value={line.orderRef}
                              onChange={orderRef => handleEntryOrderChange(line.key, orderRef)}
                              options={orderCodeOptions}
                              placeholder="Gõ để tìm mã đơn"
                              isLoading={isLoadingLookups}
                              inputClassName={orderFieldClass}
                              getLabel={item => String(item)}
                              getValue={item => String(item)}
                            />
                          </div>
                          <div className="w-full min-w-0">
                            <SearchableSelect
                              value={selectedProduct?.optionKey || resolvedLineProductCode}
                              title={selectedProduct?.code || resolvedLineProductCode}
                              onSelectOption={item => item && handleEntryProductChange(line.key, line.orderRef, item as (typeof productOptions)[number])}
                              onChange={optionKey => handleEntryProductChange(line.key, line.orderRef, optionKey)}
                              options={productOptions}
                              placeholder={line.orderRef ? 'Gõ để tìm mã hàng' : 'Chọn đơn trước'}
                              disabled={!line.orderRef}
                              isLoading={isLoadingLookups}
                              inputClassName={orderFieldClass}
                              getLabel={item => {
                                const product = item as (typeof productOptions)[number];
                                return product.code || '';
                              }}
                              getOptionLabel={item => {
                                const product = item as (typeof productOptions)[number];
                                const remaining =
                                  product.remainingQty <= 0 && product.orderQty > 0
                                    ? ' · hết'
                                    : product.orderQty > 0
                                      ? ` · còn ${formatNumber(product.remainingQty, 0)} · SL Tồn 0`
                                      : '';
                                const productName = formatProductionNameWithLength(
                                  product.productionName || product.name,
                                  product.sourceLine.quyCachMDai,
                                  { productionName: product.sourceLine.productionName }
                                );
                                return product.code ? `${product.code} - ${productName}${remaining}` : productName;
                              }}
                              getSearchText={item => {
                                const product = item as (typeof productOptions)[number];
                                return `${product.code} ${product.productionName || product.name}`;
                              }}
                              getValue={item => (item as (typeof productOptions)[number]).optionKey}
                              resolveSelectedItem={(options, val) => {
                                const opts = options as (typeof productOptions);
                                return opts.find(item => item.optionKey === val || item.code === val || (item.productId && item.productId === val)) ?? null;
                              }}
                            />
                          </div>
                          <div className="w-full min-w-0">
                            <input
                              value={formatProductionNameWithLength(
                                line.productionName || selectedProduct?.productionName || line.productName,
                                line.quyCachMDai,
                                { productionName: line.productionName }
                              )}
                              readOnly
                              className={`${orderFieldClass} bg-white text-[#18181b]`}
                              placeholder="Tự điền theo mã hàng"
                            />
                          </div>
                          <div className="w-full min-w-0">
                            {selectedProduct ? (
                              <select
                                value={effectiveUnit}
                                onChange={e => updateEntryLine(line.key, { unit: e.target.value })}
                                className={`${orderFieldClass} px-1.5 text-center font-bold text-zinc-900 bg-white`}
                              >
                                {allowedUnits.map(unit => (
                                  <option key={unit} value={unit}>
                                    {unit}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                value={line.unit}
                                onChange={e => updateEntryLine(line.key, { unit: e.target.value })}
                                className={`${orderFieldClass} px-1.5 text-center font-bold text-zinc-900 bg-white`}
                                placeholder="ĐVT"
                              />
                            )}
                          </div>
                          <div className="w-full min-w-0">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={line.slBac ?? ''}
                              onChange={e => updateEntryLine(line.key, { slBac: e.target.value })}
                              title="SL Bắc (tự điền từ đơn hàng)"
                              placeholder="Bắc"
                              className="h-11 w-full rounded-lg border border-zinc-200 px-1 text-center text-sm font-bold tabular-nums text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                          </div>
                          <div className="w-full min-w-0">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={line.slTrung ?? ''}
                              onChange={e => updateEntryLine(line.key, { slTrung: e.target.value })}
                              title="SL Trung (tự điền từ đơn hàng)"
                              placeholder="Trung"
                              className="h-11 w-full rounded-lg border border-zinc-200 px-1 text-center text-sm font-bold tabular-nums text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                          </div>
                          <div className="w-full min-w-0">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={line.slNam ?? ''}
                              onChange={e => updateEntryLine(line.key, { slNam: e.target.value })}
                              title="SL Nam (tự điền từ đơn hàng)"
                              placeholder="Nam"
                              className="h-11 w-full rounded-lg border border-zinc-200 px-1 text-center text-sm font-bold tabular-nums text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                          </div>
                          <div className="w-full min-w-0">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={line.quantity}
                              onChange={e => updateEntryLine(line.key, scaleProductionEntryQuantity(line, e.target.value))}
                              className="h-11 w-full rounded-lg border border-zinc-200 px-1 text-center text-sm font-bold tabular-nums text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                              placeholder="0"
                            />
                          </div>
                          <div className="w-full min-w-0">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={line.manualKg ? (line.tongKg ?? '') : (kgValue !== null ? formatNumber(kgValue, 4) : '')}
                              onChange={e => updateEntryLine(line.key, setManualEntryConversionValue(line, 'kg', e.target.value))}
                              title="KG — tự tính theo SL, có thể sửa tay (xóa trắng để về tự động)"
                              placeholder="KG"
                              className="h-11 w-full rounded-lg border border-zinc-200 px-1 text-center text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 bg-white"
                            />
                          </div>
                          <div className="w-full min-w-0">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={line.manualM2 ? (line.m2 ?? '') : (m2Value !== null ? formatNumber(m2Value, 3) : '')}
                              onChange={e => updateEntryLine(line.key, setManualEntryConversionValue(line, 'm2', e.target.value))}
                              title="M2 — tự tính theo SL, có thể sửa tay (xóa trắng để về tự động)"
                              placeholder="M2"
                              className="h-11 w-full rounded-lg border border-zinc-200 px-1 text-center text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 bg-white"
                            />
                          </div>
                          <div className="w-full min-w-0">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={line.manualMDai ? (line.mDai ?? '') : (mdaiValue !== null ? formatNumber(mdaiValue, 3) : '')}
                              onChange={e => updateEntryLine(line.key, setManualEntryConversionValue(line, 'm dài', e.target.value))}
                              title="M dài — tự tính theo SL, có thể sửa tay (xóa trắng để về tự động)"
                              placeholder="M dài"
                              className="h-11 w-full rounded-lg border border-zinc-200 px-1 text-center text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 bg-white"
                            />
                          </div>
                          <div className="flex h-11 w-full items-center justify-center">
                            <button
                              type="button"
                              title="Xóa dòng"
                              disabled={form.entryLines.length <= 1}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 disabled:pointer-events-none disabled:opacity-35"
                              onClick={() =>
                                setForm(prev => ({
                                  ...prev,
                                  entryLines: prev.entryLines.filter(item => item.key !== line.key)
                                }))
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span className="sr-only">Xóa</span>
                            </button>
                          </div>
                        </RepeatableLineRow>
                      </div>
                    );
                  })}
                </RepeatableLinesBlock>
              </div>
            </div>

            <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <span className="block text-xs font-black uppercase tracking-wider text-zinc-500">
                  Ca * <span className="text-zinc-400">(chọn nhiều ca)</span>
                </span>
                {shiftOptions.length === 0 ? (
                  <p className="flex h-12 items-center rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs font-semibold text-zinc-400">
                    {isLoadingLookups ? 'Đang tải ca...' : 'Chưa có ca nào được khai báo.'}
                  </p>
                ) : (
                  <SearchableMultiSelect
                    values={selectedShifts}
                    onChange={applyShifts}
                    options={shiftOptions}
                    getValue={shift => String(shift)}
                    getLabel={shift => formatProductionOrderShiftLabel(String(shift), settings)}
                    getSearchText={shift => formatProductionOrderShiftLabel(String(shift), settings)}
                    allowCustomValues={false}
                    hideSelectedFromList
                    chipsBelowInput
                    placeholder="Gõ để tìm ca..."
                    inputClassName={orderFieldClass}
                  />
                )}
                {selectedShifts.length > 1 && (
                  <p className="text-[11px] font-semibold text-emerald-700">
                    Sẽ tạo 1 lệnh SX áp dụng cho {selectedShifts.length} ca đã chọn.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-black uppercase tracking-wider text-zinc-500">Máy *</span>
                {renderMachineSelect(
                  form.machine,
                  machine => setForm(prev => ({ ...prev, machine })),
                  availableMachines,
                  {
                    disabled: selectedShifts.length === 0,
                    placeholder: selectedShifts.length > 0 ? 'Gõ để tìm máy' : 'Chọn ca trước',
                    inputClassName: orderFieldClass
                  }
                )}
                {selectedShifts.length > 0 && availableMachines.length === 0 && (
                  <p className="text-[11px] font-semibold leading-4 text-amber-700">
                    Không còn máy trống cho ca đã chọn (các máy đã khai báo trong Ca máy).
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-black uppercase tracking-wider text-zinc-500">Giờ bắt đầu</span>
                <TimePickerInput
                  value={form.startDateTime.includes('T') ? form.startDateTime.split('T')[1]?.slice(0, 5) || '' : ''}
                  onChange={time =>
                    setForm(prev => ({
                      ...prev,
                      startDateTime: time ? `${prev.startDate || todayIsoDate()}T${time}` : ''
                    }))
                  }
                  ariaLabel="Giờ bắt đầu"
                  className={productionOrderTimeInputClass}
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-black uppercase tracking-wider text-zinc-500">Ngày giờ kết thúc</span>
                <VnDateTimePicker
                  value={form.endDateTime}
                  onChange={endDateTime => setForm(prev => ({ ...prev, endDateTime }))}
                  fallbackDate={form.startDate}
                  defaultTime="18:00"
                  alignRight
                  timeLabel="Giờ kết thúc"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-black uppercase tracking-wider text-zinc-500">Trạng thái</span>
                <SearchableSelect
                  value={form.status}
                  onChange={status => setForm(prev => ({ ...prev, status }))}
                  options={[...PRODUCTION_ORDER_STATUS_OPTIONS]}
                  placeholder="Gõ để tìm trạng thái"
                  inputClassName={orderFieldClass}
                  getLabel={item => String(item)}
                  getValue={item => String(item)}
                  allowEmpty={false}
                />
              </div>

              <label className="flex min-h-[2.75rem] cursor-pointer items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 lg:mt-6">
                <input
                  type="checkbox"
                  checked={form.requiresMixingRatio}
                  onChange={event => setForm(prev => ({ ...prev, requiresMixingRatio: event.target.checked }))}
                  className="mt-0.5 h-4 w-4 accent-amber-600"
                />
                <span>
                  <span className="block text-xs font-black text-amber-900">Cần tỷ lệ trộn</span>
                  <span className="mt-0.5 block text-[11px] font-medium text-amber-800">Đánh dấu lệnh cần lập tỷ lệ trộn.</span>
                </span>
              </label>

              <label className="block space-y-1.5 lg:col-span-3">
                <span className="block text-xs font-black uppercase tracking-wider text-zinc-500">Ghi chú</span>
                <textarea
                  value={form.note}
                  onChange={e => setForm(prev => ({ ...prev, note: e.target.value }))}
                  rows={2}
                  placeholder="Nhập ghi chú cho lệnh sản xuất..."
                  className={productionOrderNoteClass}
                />
              </label>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="h-10 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50 disabled:opacity-60"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSaving || isLoadingLookups}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-4 text-xs font-extrabold text-white transition hover:bg-[#b30d1c] disabled:opacity-60"
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {isSaving ? 'Đang lưu...' : 'Tạo lệnh SX'}
          </button>
        </div>
      </div>

      {showAutofillOrders && (
        <div className="fixed inset-0 z-[60] bg-white">
          <div role="dialog" aria-modal="true" aria-labelledby="autofill-orders-title" className="flex h-full w-full flex-col overflow-hidden bg-white">
            <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 py-3">
              <div>
                <h4 id="autofill-orders-title" className="text-sm font-black uppercase tracking-wider text-zinc-950">Tự điền từ đơn hàng</h4>
                <p className="mt-0.5 text-xs font-semibold text-zinc-500">
                  Tick đơn chưa sản xuất / còn số lượng chưa lập lệnh, sau đó tick sản phẩm cần lập lệnh SX.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAutofillOrders(false)}
                className="h-9 rounded-lg border border-zinc-200 px-3 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50"
              >
                Đóng
              </button>
            </div>

            <div className="shrink-0 border-b border-zinc-100 p-4">
              <label className="flex h-11 flex-1 items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 focus-within:border-[#ef1b2d] focus-within:ring-2 focus-within:ring-[#ef1b2d]/10">
                <Search className="h-4 w-4 text-zinc-400" />
                <input
                  value={autofillSearch}
                  onChange={event => setAutofillSearch(event.target.value)}
                  placeholder="Tìm mã đơn, khách hàng, mã hàng..."
                  className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
                />
              </label>
            </div>

            <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,2fr)_minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_minmax(240px,25%)] md:grid-rows-1">
            <section aria-labelledby="autofill-unplanned-title" className="min-h-0 overflow-y-auto overscroll-contain">
              <h5 id="autofill-unplanned-title" className="sticky top-0 z-10 border-b border-zinc-200 bg-white px-4 py-3 text-sm font-extrabold text-zinc-900">
                Đơn cần lập lệnh ({unplannedAutofillOrders.length})
              </h5>
              <div className="p-4">
                {unplannedAutofillOrders.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-200 px-4 py-8 text-center text-sm font-bold text-zinc-400">
                    Không có đơn còn số lượng cần lập lệnh phù hợp.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {unplannedAutofillOrders.map(order => {
                      const checked = selectedAutofillOrderCodes.includes(order.orderCode);
                      const productLines = getOrderProductLines(order);
                      const productionCodes = [...(productionCodesByOrder.get(order.orderCode) ?? [])];
                      return (
                        <label
                          key={order.id}
                          className={`block cursor-pointer rounded-xl border p-3 transition ${
                            checked ? 'border-[#ef1b2d]/35 bg-red-50' : 'border-zinc-200 bg-white hover:bg-zinc-50'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleAutofillOrderCode(order.orderCode)}
                              className="mt-1 h-4 w-4 rounded border-zinc-300 text-[#ef1b2d] focus:ring-[#ef1b2d]/20"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-black text-zinc-950">{order.orderCode || '-'}</span>
                                {order.maHt ? <span className="rounded bg-amber-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-700">{order.maHt}</span> : null}
                                <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-black text-zinc-600">
                                  {productLines.length} sản phẩm
                                </span>
                                <span className="text-xs font-semibold text-zinc-500">{order.customer}</span>
                              </div>
                              <p className="mt-1 text-xs font-semibold leading-5 text-zinc-600">
                                {formatOrderProductsSummary(productLines)}
                              </p>
                              {productionCodes.length > 0 && (
                                <p className="mt-1 text-xs font-semibold text-zinc-600">
                                  Còn số lượng chưa lập lệnh · Lệnh SX {productionCodes.join(', ')}
                                </p>
                              )}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {selectedAutofillOrderCodes.length > 0 && (
                <div className="border-t border-zinc-100 bg-zinc-50/80 p-4 pb-6">
                  <p className="mb-2 text-xs font-black uppercase tracking-wider text-zinc-500">Chọn sản phẩm trong đơn</p>
                  <div className="flex flex-col gap-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="min-w-0 space-y-1.5">
                        <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Lọc theo đơn hàng</span>
                        <SearchableSelect
                          value={autofillProductOrderFilter}
                          onChange={setAutofillProductOrderFilter}
                          options={autofillOrderFilterOptions}
                          placeholder="Gõ để tìm đơn hàng"
                          getValue={item => String((item as { value: string }).value)}
                          getLabel={item => String((item as { label: string }).label)}
                          allowEmpty={false}
                          inputClassName={`${orderFieldClass} bg-white`}
                        />
                      </label>
                      <label className="min-w-0 space-y-1.5">
                        <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Tìm sản phẩm</span>
                        <div className="flex h-11 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 focus-within:border-[#ef1b2d] focus-within:ring-2 focus-within:ring-[#ef1b2d]/10">
                          <Search className="h-4 w-4 shrink-0 text-zinc-400" />
                          <input
                            value={autofillProductSearch}
                            onChange={event => setAutofillProductSearch(event.target.value)}
                            placeholder="Gõ mã SP, tên hàng, mã đơn..."
                            className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
                          />
                        </div>
                      </label>
                    </div>
                    <label className="flex h-11 w-fit cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3">
                      <input
                        type="checkbox"
                        checked={allFilteredProductsSelected}
                        onChange={toggleAutofillSelectAllFiltered}
                        disabled={filteredAutofillProducts.length === 0}
                        className="h-4 w-4 rounded border-zinc-300 text-[#ef1b2d] focus:ring-[#ef1b2d]/20 disabled:opacity-50"
                      />
                      <span className="text-xs font-extrabold text-zinc-700">Chọn tất cả (đang lọc)</span>
                    </label>
                  </div>

                  <div className="mt-3 rounded-xl border border-zinc-200 bg-white">
                    {filteredAutofillProducts.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs font-bold text-zinc-400">
                        {autofillProductSearch.trim()
                          ? 'Không có sản phẩm phù hợp từ khóa tìm kiếm.'
                          : 'Đơn đã chọn không còn sản phẩm cần lập lệnh SX.'}
                      </div>
                    ) : (
                      <div className="divide-y divide-zinc-100">
                        {filteredAutofillProducts.map(product => {
                          const checked = selectedAutofillProductKeys.includes(product.key);
                          return (
                            <label
                              key={product.key}
                              className={`flex cursor-pointer items-start gap-3 px-3 py-2.5 transition ${
                                checked ? 'bg-red-50/70' : 'hover:bg-zinc-50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleAutofillProductKey(product.key)}
                                className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-[#ef1b2d] focus:ring-[#ef1b2d]/20"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-black text-zinc-950">{product.productCode}</span>
                                  <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-black text-zinc-600">
                                    {product.orderRef}
                                  </span>
                                  <span className="text-[11px] font-bold text-emerald-700">
                                    Còn {formatNumber(product.remainingQty, 0)} {product.unit || ''} · SL Tồn 0
                                  </span>
                                </div>
                                <p className="mt-0.5 text-xs font-semibold text-zinc-600">
                                  {formatProductionNameWithLength(
                                    product.productionName || product.productName,
                                    product.sourceLine.quyCachMDai,
                                    { productionName: product.sourceLine.productionName }
                                  )}
                                </p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
            <aside aria-labelledby="autofill-planned-title" className="min-h-0 overflow-y-auto overscroll-contain border-t border-zinc-200 bg-zinc-50 md:border-l md:border-t-0">
              <h5 id="autofill-planned-title" className="sticky top-0 z-10 border-b border-zinc-200 bg-zinc-50 px-4 py-3 text-sm font-extrabold text-zinc-900">
                Đơn đã đủ lệnh ({plannedAutofillOrders.length})
              </h5>
              <div className="space-y-2 p-3">
                {plannedAutofillOrders.length === 0 && (
                  <p className="px-2 py-4 text-sm text-zinc-500">Không có đơn đã đủ lệnh phù hợp.</p>
                )}
                {plannedAutofillOrders.map(order => {
                  const productionCodes = [...(productionCodesByOrder.get(order.orderCode) ?? [])];
                  return (
                    <div key={order.id} className="rounded-xl border border-zinc-200 bg-white p-3">
                      <p className="text-sm font-black text-zinc-950">{order.orderCode}</p>
                      {order.customer && <p className="mt-1 break-words text-xs text-zinc-600">{order.customer}</p>}
                      {productionCodes.length > 0 && (
                        <p className="mt-1 break-words text-xs font-semibold text-zinc-700">Lệnh SX {productionCodes.join(', ')}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </aside>
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-zinc-100 bg-zinc-50 px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.04)]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-bold text-zinc-500">
                  Đã chọn {selectedAutofillOrderCodes.length} đơn · {selectedAutofillProductKeys.length} sản phẩm
                </span>
                {form.entryLines.some(l => l.orderRef.trim() || l.productCode.trim()) && (
                  <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-bold text-zinc-700 hover:bg-zinc-50">
                    <input
                      type="checkbox"
                      checked={autofillAppendMode}
                      onChange={e => setAutofillAppendMode(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-zinc-300 text-[#ef1b2d] focus:ring-[#ef1b2d]/20"
                    />
                    <span>Nối thêm vào dòng hiện có (không xóa dòng cũ)</span>
                  </label>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAutofillOrderCodes([]);
                    setSelectedAutofillProductKeys([]);
                    setAutofillProductOrderFilter('all');
                    setAutofillProductSearch('');
                  }}
                  className="h-10 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50"
                >
                  Bỏ chọn
                </button>
                <button
                  type="button"
                  onClick={applyAutofillOrders}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-4 text-xs font-extrabold text-white transition hover:bg-[#b30d1c]"
                >
                  <ClipboardCheck className="h-4 w-4" />
                  Tự điền
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showAddLine && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-zinc-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="flex max-h-[96vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 py-3">
              <div>
                <h4 className="text-sm font-black uppercase tracking-wider text-zinc-950">Thêm dòng</h4>
                <p className="mt-0.5 text-xs font-semibold text-zinc-500">
                  Nhập nhanh một dòng đơn hàng + mã hàng.
                </p>
              </div>
              <button
                type="button"
                onClick={closeAddLine}
                aria-label="Đóng"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 transition hover:bg-zinc-50 hover:text-zinc-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Mã đơn *</span>
                <SearchableSelect
                  value={lineDraftOrderRef}
                  onChange={orderRef => {
                    setLineDraftOrderRef(orderRef);
                    setLineDraftProductCode('');
                    setLineDraftQuantity('');
                  }}
                  options={orderCodeOptions}
                  placeholder="Gõ để tìm mã đơn2"
                  isLoading={isLoadingLookups}
                  inputClassName="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-900 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-[#ef1b2d]/10"
                  getLabel={item => String(item)}
                  getValue={item => String(item)}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Mã hàng *</span>
                <SearchableSelect
                  value={lineDraftProductCode}
                  onChange={optionKey => {
                    setLineDraftProductCode(optionKey);
                    const product = (productOptionsByOrderRef.get(lineDraftOrderRef.trim()) ?? [])
                      .find(item => item.optionKey === optionKey);
                    setLineDraftQuantity(product?.remainingQty > 0 ? String(product.remainingQty) : '');
                  }}
                  options={productOptionsByOrderRef.get(lineDraftOrderRef.trim()) ?? []}
                  placeholder={lineDraftOrderRef ? 'Gõ để tìm mã hàng' : 'Chọn đơn trước'}
                  disabled={!lineDraftOrderRef}
                  isLoading={isLoadingLookups}
                  inputClassName="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-900 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-[#ef1b2d]/10"
                  getLabel={item => {
                    const product = item as ReturnType<typeof listProductOptionsForOrder>[number];
                    return product.code || '';
                  }}
                  getOptionLabel={item => {
                    const product = item as ReturnType<typeof listProductOptionsForOrder>[number];
                    const productName = formatProductionNameWithLength(
                      product.productionName || product.name,
                      product.sourceLine.quyCachMDai,
                      { productionName: product.sourceLine.productionName }
                    );
                    return product.code
                      ? `${product.code} - ${productName}${product.orderQty > 0 ? ` · còn ${formatNumber(product.remainingQty, 0)} · SL Tồn 0` : ''}`
                      : productName;
                  }}
                  getSearchText={item => {
                    const product = item as ReturnType<typeof listProductOptionsForOrder>[number];
                    return `${product.code} ${product.productionName || product.name}`;
                  }}
                  getValue={item => (item as ReturnType<typeof listProductOptionsForOrder>[number]).optionKey}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Số lượng *</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={lineDraftQuantity}
                  onChange={event => setLineDraftQuantity(event.target.value)}
                  placeholder="Nhập số lượng"
                  className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-900 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-[#ef1b2d]/10"
                />
              </label>

              {lineDraftError && (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                  {lineDraftError}
                </p>
              )}
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
              <button
                type="button"
                onClick={closeAddLine}
                className="h-9 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-bold text-zinc-700 transition hover:bg-zinc-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={confirmAddLine}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white transition hover:bg-[#b30d1c]"
              >
                <Plus className="h-4 w-4" />
                Thêm dòng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
function resolvePersonnelName(personnelId: string, staffMap: Map<string, string>): string {
  if (!personnelId) return '';
  // Thử match với id thật trước
  if (staffMap.has(personnelId)) {
    return staffMap.get(personnelId) || '';
  }
  // Nếu không khớp, coi như đã là tên (dữ liệu cũ)
  return personnelId;
}

function productionOrderStaffDisplay(row: Pick<ProductionOrderRow, 'staff'>, staffMap: Map<string, string>) {
  if (row.staff === 'Chưa phân công') {
    return row.staff;
  }

  if (row.staff && row.staff !== '') {
    const personnelIds = row.staff
      .split(',')
      .map(id => id.trim())
      .slice(0, 4);

    const names = personnelIds
      .map(id => resolvePersonnelName(id, staffMap))
      .filter(Boolean);

    return names.length > 0 ? names.join(', ') : '-';
  }

  return '-';
}

type ProductionOrderScheduleRow = {
  id: string;
  ngay_lam_viec: string;
  ca_lam_viec: string;
  ma_may: string;
  may: string;
  vai_tro: string;
  ma_nhan_su: string;
  thoi_gian_bat_dau?: string;
  thoi_gian_ket_thuc?: string;
};

type ProductionOrderScheduleGroup = {
  key: string;
  shift: string;
  machine: string;
  machineCode: string;
  rows: ProductionOrderScheduleRow[];
};

type ProductionOrderScheduleDayGroup = {
  day: string;
  groups: ProductionOrderScheduleGroup[];
};

function formatProductionOrderScheduleDate(value: string) {
  if (!value) return '-';
  const iso = value.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [year, month, day] = iso.split('-');
    return `${day}/${month}/${year}`;
  }
  return value;
}

function parseProductionOrderDisplayDate(value: string) {
  const text = String(value || '').trim();
  if (!text || text === '-') return '';
  const iso = text.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const match = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (match) {
    return `${match[3]}-${match[2]}-${match[1]}`;
  }
  return '';
}

function addProductionOrderDays(date: string, days: number) {
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return '';
  parsed.setDate(parsed.getDate() + days);
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildProductionOrderDateRange(startDate: string, endDate: string) {
  const start = parseProductionOrderDisplayDate(startDate);
  const end = parseProductionOrderDisplayDate(endDate) || start;
  if (!start) return [];
  if (!end) return [start];
  const dates: string[] = [];
  let cursor = start;
  let guard = 0;
  while (cursor && guard < 1000) {
    dates.push(cursor);
    if (cursor === end) break;
    cursor = addProductionOrderDays(cursor, 1);
    guard += 1;
    if (!cursor) break;
  }
  return dates;
}

function normalizeKey(str: unknown): string {
  return String(str || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, '');
}

function matchesMachine(targetMachine: string, schedMaMay: string, schedMay: string): boolean {
  const normTarget = normalizeKey(targetMachine);
  if (!normTarget || normTarget === '-') return true;
  const normCode = normalizeKey(schedMaMay);
  const normName = normalizeKey(schedMay);
  return normCode === normTarget || normName === normTarget;
}

function normalizeShift(str: unknown): string {
  let text = String(str || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
  text = text.replace(/\(.*\)/g, '').replace(/\d{1,2}:\d{2}.*/g, '').replace(/\s+/g, '');
  if (!text || text === '-' || text === 'tatca' || text === 'all') {
    return '';
  }
  const cleaned = text.replace(/^ca[-_:]*/, '');
  const cPattern = cleaned.match(/^(\d+)[-_:]*c[-_:]*0*(\d+)$/);
  if (cPattern) return `${cPattern[1]}c${cPattern[2]}`;
  const singlePattern = cleaned.match(/^c?[-_:]*0*(\d+)$/);
  if (singlePattern) return `c${singlePattern[1]}`;
  return cleaned;
}

function matchesShift(targetShift: string, schedCa: string): boolean {
  const normTarget = normalizeShift(targetShift);
  if (!normTarget) return true; // Lệnh không chỉ định ca hoặc tất cả ca -> khớp mọi ca

  const targetTokens = String(targetShift || '')
    .split(/[,;/+]+/)
    .map(s => normalizeShift(s))
    .filter(Boolean);
  if (targetTokens.length === 0) return true;

  const normSched = normalizeShift(schedCa);
  if (!normSched) return false;

  return targetTokens.includes(normSched);
}

function resolveProductionOrderDateBounds(row: ProductionOrderRow) {
  const startRaw = row.startDate || row.ngay_bat_dau || row.ngay_gio_bat_dau || '';
  const endRaw = row.endDate || row.ngay_gio_ket_thuc || row.ngay_bat_dau || startRaw;

  const dates = buildProductionOrderDateRange(startRaw, endRaw);
  const fromDate = dates[0] || parseProductionOrderDisplayDate(startRaw);
  const toDate = dates[dates.length - 1] || fromDate;

  return { dates, fromDate, toDate };
}

function resolveProductionOrderScheduleStaffName(
  personnelId: string,
  staffMap?: Map<string, string>
) {
  const normalized = String(personnelId || '').trim();
  if (!normalized) return '-';
  if (isExternalStaffCode(normalized)) return resolveScheduleStaffName(normalized);
  if (staffMap?.has(normalized)) {
    return staffMap.get(normalized) || normalized;
  }
  return normalized;
}

function groupProductionOrderScheduleRows(rows: ProductionOrderScheduleRow[]) {
  const dayMap = new Map<string, Map<string, ProductionOrderScheduleRow[]>>();

  for (const row of rows) {
    const day = String(row.ngay_lam_viec || '').trim();
    const shift = String(row.ca_lam_viec || '').trim() || '-';
    const machineCode = String(row.ma_may || '').trim();
    const machine = String(row.may || '').trim() || machineCode || '-';
    const groupKey = `${shift}__${machineCode || machine}`;
    if (!dayMap.has(day)) {
      dayMap.set(day, new Map<string, ProductionOrderScheduleRow[]>());
    }
    const shiftMap = dayMap.get(day)!;
    if (!shiftMap.has(groupKey)) {
      shiftMap.set(groupKey, []);
    }
    shiftMap.get(groupKey)!.push(row);
  }

  return [...dayMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, shiftMap]) => ({
      day,
      groups: [...shiftMap.entries()]
        .map(([key, groupRows]) => {
          const first = groupRows[0];
          return {
            key,
            shift: String(first?.ca_lam_viec || '').trim() || '-',
            machine: String(first?.may || '').trim() || String(first?.ma_may || '').trim() || '-',
            machineCode: String(first?.ma_may || '').trim(),
            rows: groupRows.sort((a, b) => {
              const startA = String(a.thoi_gian_bat_dau || '').trim();
              const startB = String(b.thoi_gian_bat_dau || '').trim();
              if (startA !== startB) return startA.localeCompare(startB);
              return String(a.vai_tro || '').localeCompare(String(b.vai_tro || ''), 'vi');
            })
          };
        })
        .sort((a, b) => {
          const shiftCompare = a.shift.localeCompare(b.shift, 'vi');
          if (shiftCompare !== 0) return shiftCompare;
          return a.machine.localeCompare(b.machine, 'vi');
        })
    }));
}

export function ProductionOrderViewModal({
  row,
  onClose,
  staffMap,
  catalogProducts,
  orders = []
}: {
  row: ProductionOrderRow | null;
  onClose: () => void;
  staffMap?: Map<string, string>;
  catalogProducts?: ProductRow[];
  orders?: OrderRow[];
}) {
  const [scheduleRows, setScheduleRows] = useState<ProductionOrderScheduleRow[]>([]);
  const [isLoadingSchedule, setIsLoadingSchedule] = useState(false);
  const [scheduleError, setScheduleError] = useState('');
  /** Fallback: modal mở ở nơi không truyền orders thì tự tải để vẫn hiện ghi chú đơn hàng. */
  const [fetchedOrders, setFetchedOrders] = useState<OrderRow[]>([]);

  useEffect(() => {
    if (!row) return;

    let cancelled = false;
    const loadSchedule = async () => {
      setIsLoadingSchedule(true);
      setScheduleError('');
      setScheduleRows([]);

      try {
        const { dates, fromDate, toDate } = resolveProductionOrderDateBounds(row);
        const machine = String(row.machine || '').trim();
        const shift = String(row.shift || '').trim();
        const code = String(row.code || '').trim();

        const params = new URLSearchParams();
        if (fromDate) params.set('from_date', fromDate);
        if (toDate) params.set('to_date', toDate);
        if (machine && machine !== '-') params.set('machine', machine);
        if (shift && shift !== '-') params.set('ca_lam_viec', shift);

        const res = await fetch(`/api/phan-cong-nhan-su?${params.toString()}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Không thể tải lịch làm việc của lệnh SX.');
        }

        let items = Array.isArray(data.items) ? (data.items as ProductionOrderScheduleRow[]) : [];

        // Fallback: nếu query theo ngày/máy/ca không có kết quả mà lệnh có mã lệnh SX, thử truy vấn theo ma_lenh_sx
        if (items.length === 0 && code) {
          const fallbackRes = await fetch(`/api/phan-cong-nhan-su?ma_lenh_sx=${encodeURIComponent(code)}`);
          const fallbackData = await fallbackRes.json().catch(() => ({}));
          if (fallbackRes.ok && Array.isArray(fallbackData.items) && fallbackData.items.length > 0) {
            items = fallbackData.items as ProductionOrderScheduleRow[];
          }
        }

        // Lọc chính xác ở client theo ngày, máy và ca của lệnh
        const filtered = items.filter(item => {
          const itemDate = String(item.ngay_lam_viec || '').slice(0, 10);
          if (dates.length > 0 && itemDate && !dates.includes(itemDate)) {
            return false;
          }
          if (machine && machine !== '-' && !matchesMachine(machine, item.ma_may, item.may)) {
            return false;
          }
          if (shift && shift !== '-' && !matchesShift(shift, item.ca_lam_viec)) {
            return false;
          }
          return true;
        });

        if (!cancelled) {
          setScheduleRows(filtered);
        }
      } catch (error: any) {
        if (!cancelled) {
          setScheduleError(error?.message || 'Không thể tải lịch làm việc của lệnh SX.');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingSchedule(false);
        }
      }
    };

    loadSchedule();
    return () => {
      cancelled = true;
    };
  }, [
    row?.id,
    row?.code,
    row?.startDate,
    row?.endDate,
    row?.ngay_bat_dau,
    row?.ngay_gio_bat_dau,
    row?.ngay_gio_ket_thuc,
    row?.machine,
    row?.shift
  ]);

  useEffect(() => {
    if (!row || orders.length > 0) return;
    let cancelled = false;
    fetch('/api/don-hang')
      .then(res => res.json().then(data => ({ ok: res.ok, data })).catch(() => ({ ok: false, data: {} })))
      .then(({ ok, data }) => {
        if (cancelled || !ok) return;
        try {
          const list = normalizeOrders(data).filter(order => order.orderCode && order.orderCode !== '-');
          if (!cancelled) setFetchedOrders(list);
        } catch {
          if (!cancelled) setFetchedOrders([]);
        }
      })
      .catch(() => {
        if (!cancelled) setFetchedOrders([]);
      });
    return () => {
      cancelled = true;
    };
  }, [row, orders.length]);

  if (!row) return null;

  const productLines = getProductionOrderProductLines(row);
  /** Ghi chú chung của các đơn hàng trong lệnh — mỗi ghi chú một dòng `Mã ĐH - ghi chú`. */
  const orderNotes = buildOrderGeneralNotesText(orders.length > 0 ? orders : fetchedOrders, row.orderRef);
  const { dates: scheduleDateRange } = resolveProductionOrderDateBounds(row);
  const scheduleGroupsByDay = new Map(groupProductionOrderScheduleRows(scheduleRows).map(group => [group.day, group.groups] as const));
  const scheduleDays = scheduleDateRange.length > 0 ? scheduleDateRange : [...scheduleGroupsByDay.keys()].sort((a, b) => a.localeCompare(b));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-2 sm:p-4 backdrop-blur-sm">
      <div className="flex h-[90dvh] max-h-[90dvh] w-[90vw] max-w-[90vw] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 py-3">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">Chi tiết lệnh SX</h3>
            <p className="mt-0.5 text-xs font-semibold text-zinc-500">{row.code || row.name}</p>
          </div>
          <button type="button" onClick={onClose} className="h-9 rounded-lg border border-zinc-200 px-3 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50">
            Đóng
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="grid grid-cols-1 gap-3 p-4 text-sm sm:grid-cols-2">
          {[
            ['Mã lệnh', row.code],
            ['Tên lệnh', row.name],
            ['Trạng thái', row.status],
            ['Khách hàng', row.customer],
            ['Đơn hàng', row.orderRef],
            ['Ca', row.shift],
            ['Bắt đầu', row.startDate],
            ['Kết thúc', row.endDate],
            ['Máy', row.machine],
            ['Ghi chú', row.note || '-']
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">{label}</p>
              <p className="mt-1 font-bold text-zinc-900">{value || '-'}</p>
            </div>
          ))}
        </div>
        <div className="px-4 pb-4">
          <div className="mb-4 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs font-semibold text-zinc-600">
            Dữ liệu nhân sự được lấy từ lịch làm việc theo ngày, ca và máy.
          </div>
          <p className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-zinc-400">
            Lịch làm việc nhân sự
          </p>
          {isLoadingSchedule ? (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-4 text-center text-xs font-semibold text-zinc-500">
              Đang tải lịch làm việc...
            </div>
          ) : scheduleError ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-3 text-xs font-semibold text-rose-700">
              {scheduleError}
            </div>
          ) : scheduleDays.length === 0 ? (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-4 text-center text-xs font-semibold text-zinc-500">
              Chưa có dữ liệu lịch làm việc cho lệnh này.
            </div>
          ) : (
            <div className="space-y-3">
              {scheduleDays.map(day => {
                const groups = scheduleGroupsByDay.get(day) || [];
                return (
                  <div key={day} className="rounded-2xl border border-zinc-200 bg-white">
                    <div className="border-b border-zinc-100 bg-zinc-50 px-3 py-2.5">
                      <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Ngày</p>
                      <p className="mt-0.5 text-sm font-bold text-zinc-900">{formatProductionOrderScheduleDate(day)}</p>
                    </div>
                    <div className="space-y-2 p-3">
                      {groups.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50 px-3 py-3 text-xs font-semibold text-zinc-500">
                          Chưa có lịch làm việc cho ngày này.
                        </div>
                      ) : (
                        groups.map(group => (
                          <div key={group.key} className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                                {group.rows.length} nhân sự
                              </p>
                            </div>
                            <div className="mt-2 text-sm font-bold text-zinc-900">
                              <span>Ngày: {formatProductionOrderScheduleDate(day)}</span>
                              <span className="mx-2 text-zinc-300">-</span>
                              <span>Ca: {group.shift}</span>
                              <span className="mx-2 text-zinc-300">-</span>
                              <span>Máy: {group.machine}</span>
                            </div>
                            <div className="mt-2 flex flex-wrap gap-2">
                              {group.rows.map(item => (
                                <span
                                  key={item.id}
                                  className="rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700"
                                >
                                  <span className="font-black text-zinc-900">{item.vai_tro || '-'}</span>
                                  <span className="mx-1 text-zinc-400">·</span>
                                  {resolveProductionOrderScheduleStaffName(item.ma_nhan_su, staffMap)}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div className="px-4 pb-4">
          {orderNotes ? (
            <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-amber-800">
                Ghi chú chung từ đơn hàng
              </p>
              <pre className="mt-1 whitespace-pre-wrap break-words text-xs font-bold leading-5 text-amber-900">
                {orderNotes}
              </pre>
            </div>
          ) : null}
          <p className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-zinc-400">
            Sản phẩm ({productLines.length})
          </p>
          <div className="overflow-hidden rounded-xl border border-zinc-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-950 text-[10px] uppercase tracking-wider text-white">
                <tr>
                  <th className="w-12 px-3 py-2 text-center font-black">STT</th>
                  <th className="px-3 py-2 font-black">Mã hàng</th>
                  <th className="px-3 py-2 font-black">Tên sản xuất</th>
                  <th className="px-3 py-2 text-right font-black">Số lượng</th>
                  <th className="px-3 py-2 font-black">ĐVT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 bg-white">
                {productLines.map((product, index) => (
                  <tr key={`${product.productCode}-${index}`}>
                    <td className="px-3 py-2 text-center font-bold text-zinc-500">{product.stt || (index + 1)}</td>
                    <td className="px-3 py-2 font-black text-zinc-950">{resolveActualProductCode(product.productCode, product.productId, catalogProducts) || product.productCode || '-'}</td>
                    <td className="px-3 py-2 font-semibold text-zinc-700">{formatProductionNameWithLength(product.productionName || product.productName, product.quyCachMDai, { productionName: product.productionName })}</td>
                    <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700">{product.quantity || '-'}</td>
                    <td className="px-3 py-2 text-zinc-600">{product.unit && product.unit !== '-' ? product.unit : '-'}</td>
                  </tr>
                ))}
                {productLines.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-3 py-4 text-center font-bold text-zinc-400">
                      Chưa có sản phẩm.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </div>
);
}

export function EditProductionOrderModal({
  open,
  row,
  orders,
  productionOrders,
  catalogProducts,
  machines,
  onClose,
  onSaved
}: {
  open: boolean;
  row: ProductionOrderRow | null;
  orders: OrderRow[];
  productionOrders: ProductionOrderRow[];
  catalogProducts: ProductRow[];
  machines: MachineRow[];
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const [form, setForm] = useState<ProductionOrderFormState>(emptyProductionOrderForm);
  const [selectedShift, setSelectedShift] = useState('');
  const [settings, setSettings] = useState<ProductionOrderLookupSetting[]>([]);
  const [isLoadingSettings, setIsLoadingSettings] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  /** Phạm vi máy của người đăng nhập (null = không giới hạn). */
  const { scope: machineScope } = useMyMachineScope();
  const scopedEditMachines = useMemo(
    () => filterMachinesByScope(machines, machineScope),
    [machines, machineScope]
  );
  const [dragProductIndex, setDragProductIndex] = useState<number | null>(null);
  const [dragOverProductIndex, setDragOverProductIndex] = useState<number | null>(null);
  const dragProductIndexRef = useRef<number | null>(null);

  useEffect(() => {
    const handleGlobalDragEnd = () => {
      setDragProductIndex(null);
      setDragOverProductIndex(null);
    };
    window.addEventListener('dragend', handleGlobalDragEnd);
    return () => window.removeEventListener('dragend', handleGlobalDragEnd);
  }, []);

  useEffect(() => {
    if (!open || !row) return;
    setDragProductIndex(null);
    setDragOverProductIndex(null);
    const productLines = getProductionOrderProductLines(row);
    const startDateTime = toDatetimeLocalInputValue(row.ngay_gio_bat_dau || row.startDate);
    setForm({
      code: row.code === '-' ? '' : row.code,
      name: row.name === '-' ? '' : row.name,
      entryLines:
        productLines.length > 0
          ? productLines.map((product, index) => {
              const sourceProductId = product.productId?.trim() || '';
              const resolvedProductCode = resolveActualProductCode(
                product.productCode,
                sourceProductId,
                catalogProducts
              );
              const catalogProduct = sourceProductId
                ? catalogProducts.find(item => item.id === sourceProductId)
                : (isUuidLike(product.productCode) ? catalogProducts.find(item => item.id === product.productCode) : undefined);
              const productionName =
                (product.productionName && product.productionName !== '-' ? product.productionName : '') ||
                catalogProduct?.productionName ||
                '';
              const entry: ProductionOrderEntryLine = {
                key: `edit-${row.id}-${index}`,
                orderRef: product.orderRef || (row.orderRef === '-' ? '' : row.orderRef),
                productCode: resolvedProductCode === '-' ? '' : resolvedProductCode,
                productName: product.productName === '-' ? '' : (product.productName || catalogProduct?.name || ''),
                productionName,
                quantity: product.quantity === '-' ? '' : product.quantity,
                unit: product.unit === '-' ? '' : (product.unit || catalogProduct?.unit || ''),
                productId: sourceProductId || catalogProduct?.id || undefined,
                ...productionEntryMetadataFromOrderLine(product)
              };
              return {
                ...entry,
                quyDoiMotDonVi: conversionRatesForEntry(entry, parseProductionOrderQuantity(entry.quantity))
              };
            })
          : [newProductionOrderEntryLine()],
      status: row.status === '-' ? 'Chờ sx' : row.status,
      requiresMixingRatio: Boolean(row.requiresMixingRatio),
      shift: row.shift === '-' ? '' : row.shift,
      startDate: row.ngay_bat_dau || extractProductionOrderDate(startDateTime),
      startDateTime,
      // Dùng giá trị timestamptz gốc để giữ cả ngày và giờ; endDate chỉ là
      // chuỗi hiển thị dd/mm/yyyy nên không thể khôi phục lại giờ kết thúc.
      endDateTime: toDatetimeLocalInputValue(row.ngay_gio_ket_thuc || row.endDate),
      machine: row.machine === '-' ? '' : row.machine,
      note: row.note === '-' ? '' : row.note || ''
    });
    setSelectedShift(row.shift === '-' ? '' : row.shift);
    setFormError('');
    setDragProductIndex(null);
  }, [open, row, catalogProducts]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const loadData = async () => {
      setIsLoadingSettings(true);
      try {
        const settingRes = await fetch('/api/cai-dat');
        const settingData = await settingRes.json().catch(() => ({}));
        if (!cancelled) {
          if (settingRes.ok) setSettings(mapProductionOrderSettings(settingData));
        }
      } catch (error: any) {
        if (!cancelled) {
          setFormError(error?.message || 'Không thể tải dữ liệu cần thiết để sửa lệnh sản xuất.');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingSettings(false);
        }
      }
    };
    loadData();
    return () => {
      cancelled = true;
    };
  }, [open]);

  const shiftOptions = useMemo(() => {
    const fromSettings = settings
      .filter(
        setting =>
          setting.loaiCaiDat === 'Thời gian' ||
          setting.loaiCaiDat === 'Sản xuất' ||
          /ca/i.test(setting.name) ||
          /ca/i.test(setting.code)
      )
      .map(setting => setting.name || setting.code)
      .filter((name, index, arr) => name && arr.indexOf(name) === index);

    return fromSettings.length > 0 ? fromSettings : [...STANDARD_SHIFTS];
  }, [settings]);

  const orderCodeOptions = useMemo(() => {
    return [...new Set(orders.map(order => order.orderCode).filter(code => code && code !== '-'))].sort((a, b) =>
      a.localeCompare(b, 'vi')
    );
  }, [orders]);

  /** Ghi chú chung của các đơn hàng đang có trong lệnh (Mã đơn - ghi chú, mỗi dòng một ghi chú). */
  const editOrderNotesText = useMemo(
    () =>
      buildOrderGeneralNotesText(
        orders,
        form.entryLines.map(line => line.orderRef)
      ),
    [orders, form.entryLines]
  );

  const statusOptions = useMemo(() => {
    const options = [...PRODUCTION_ORDER_STATUS_OPTIONS];
    if (form.status && !options.includes(form.status)) {
      options.push(form.status);
    }
    return options;
  }, [form.status]);

  const updateEntryLine = (key: string, patch: Partial<ProductionOrderEntryLine>) => {
    setForm(prev => ({
      ...prev,
      entryLines: prev.entryLines.map(line => (line.key === key ? { ...line, ...patch } : line))
    }));
  };

  const handleEntryOrderChange = (key: string, orderRef: string) => {
    const currentLine = form.entryLines.find(l => l.key === key);
    if (currentLine && currentLine.orderRef.trim() === orderRef.trim()) {
      return;
    }
    const options = listProductOptionsForOrder(orders, productionOrders, catalogProducts, orderRef);
    let patch: Partial<ProductionOrderEntryLine> = {
      orderRef,
      productCode: '',
      productName: '',
      productionName: '',
      quantity: '',
      unit: '',
      ...emptyProductionEntryMetadata()
    };
    if (options.length === 1) {
      const product = options[0];
      patch = {
        orderRef,
        ...buildProductionEntryLine(
          orders,
          productionOrders,
          orderRef,
          product.code,
          product.name,
          product.unit,
          product.productionName,
          product.id,
          product.sourceLine,
          product.remainingQty
        )
      };
    }
    updateEntryLine(key, patch);
  };

  const handleEntryProductChange = (
    key: string,
    orderRef: string,
    productIdentifier: string | ReturnType<typeof listProductOptionsForOrder>[number]
  ) => {
    const currentLine = form.entryLines.find(l => l.key === key);

    if (!productIdentifier) {
      updateEntryLine(key, {
        productCode: '',
        productName: '',
        productionName: '',
        quantity: '',
        unit: '',
        productId: '',
        ...emptyProductionEntryMetadata()
      });
      return;
    }

    const options = listProductOptionsForOrder(orders, productionOrders, catalogProducts, orderRef);
    const product = typeof productIdentifier === 'object'
      ? productIdentifier
      : options.find(item => item.optionKey === productIdentifier) ||
        options.find(item => (productIdentifier && item.productId === productIdentifier) || item.code === productIdentifier) ||
        (() => {
          const cat = catalogProducts.find(p => p.id === productIdentifier || p.code === productIdentifier);
          if (!cat) return undefined;
          return {
            id: cat.id,
            optionKey: `cat:${cat.id}`,
            code: cat.code,
            name: cat.name,
            productionName: cat.productionName || '',
            unit: cat.unit || '',
            productId: cat.id,
            orderQty: 0,
            remainingQty: 0,
            orderProductStt: 1,
            lineIndex: 0,
            sourceLine: {
              productId: cat.id,
              productCode: cat.code,
              productName: cat.name,
              productionName: cat.productionName || '',
              unit: cat.unit || '',
              quantity: '0'
            } as OrderProductLine
          } as (typeof options)[number];
        })();

    if (!product) return;

    const resolvedProductCode = resolveActualProductCode(product.code, product.productId, catalogProducts);

    // So sánh xem sản phẩm được chọn có thực sự thay đổi so với dòng hiện tại không
    const isSameProduct = Boolean(
      currentLine &&
      currentLine.orderProductStt === product.orderProductStt &&
      (
        (product.productId && currentLine.productId && product.productId === currentLine.productId) ||
        (resolvedProductCode && currentLine.productCode && resolvedProductCode.trim() === currentLine.productCode.trim())
      ) &&
      (
        !product.productionName || !currentLine.productionName || product.productionName.trim() === currentLine.productionName.trim()
      )
    );

    if (isSameProduct) {
      // Chọn lại đúng SP: giữ SL đã nhập tay; nếu đang trống thì điền SL còn thiếu.
      if (!currentLine?.quantity.trim() && product.remainingQty > 0) {
        updateEntryLine(key, scaleProductionEntryQuantity(currentLine, String(product.remainingQty)));
      }
      return;
    }

    // Khi đổi sản phẩm, tự điền SL còn thiếu (đã trừ phần đã lập LSX).
    const built = buildProductionEntryLine(
      orders,
      productionOrders,
      orderRef,
      resolvedProductCode || product.code,
      product.name,
      product.unit,
      product.productionName,
      product.productId,
      product.sourceLine,
      product.remainingQty
    );
    updateEntryLine(key, {
      ...built,
      productCode: resolvedProductCode || product.code
    });
  };

  const moveProductLine = (from: number, to: number) => {
    setForm(prev => ({
      ...prev,
      entryLines: reorderList(prev.entryLines, from, to)
    }));
  };

  const handleProductDragStart = (event: React.DragEvent<HTMLElement>, index: number) => {
    dragProductIndexRef.current = index;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(index));
    setTimeout(() => {
      setDragProductIndex(index);
    }, 0);
  };

  const handleProductDragOver = (event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  };

  const handleProductDragEnter = (event: React.DragEvent<HTMLElement>, index: number) => {
    event.preventDefault();
    if (dragProductIndexRef.current !== null && dragProductIndexRef.current !== index) {
      setDragOverProductIndex(index);
    }
  };

  const handleProductDragLeave = (event: React.DragEvent<HTMLElement>, index: number) => {
    const related = event.relatedTarget as Node | null;
    if (!event.currentTarget.contains(related)) {
      setDragOverProductIndex(current => (current === index ? null : current));
    }
  };

  const handleProductDrop = (event: React.DragEvent<HTMLElement>, index: number) => {
    event.preventDefault();
    event.stopPropagation();
    let sourceIndex = dragProductIndexRef.current;
    if (sourceIndex === null) {
      const data = event.dataTransfer.getData('text/plain');
      if (data !== '' && !isNaN(Number(data))) {
        sourceIndex = Number(data);
      }
    }
    if (sourceIndex !== null && sourceIndex !== index) {
      moveProductLine(sourceIndex, index);
    }
    dragProductIndexRef.current = null;
    setDragProductIndex(null);
    setDragOverProductIndex(null);
  };

  const handleProductDragEnd = () => {
    dragProductIndexRef.current = null;
    setDragProductIndex(null);
    setDragOverProductIndex(null);
  };

  const editEntryOrderRefKey = form.entryLines.map(line => line.orderRef.trim()).join('\n');
  const productOptionsByOrderRef = useMemo(
    () => productOptionsForOrderRefs(
      editEntryOrderRefKey.split('\n'),
      orders,
      productionOrders,
      catalogProducts
    ),
    [editEntryOrderRefKey, orders, productionOrders, catalogProducts]
  );

  if (!open || !row) return null;

  const handleSubmit = async () => {
    const filledLines = form.entryLines.filter(line => line.orderRef.trim() && line.productCode.trim());

    if (filledLines.length === 0) {
      setFormError('Vui lòng thêm ít nhất một dòng đơn hàng và mã hàng.');
      return;
    }

    for (const line of filledLines) {
      const quantity = Number(line.quantity);
      const productName = line.productName || line.productCode;
      if (!Number.isFinite(quantity) || quantity <= 0) {
        setFormError(`Số lượng phải lớn hơn 0 cho ${productName}.`);
        return;
      }
    }

    if (!selectedShift.trim()) {
      setFormError('Vui lòng chọn ca.');
      return;
    }
    if (form.startDate.trim() && !parseDateStr(form.startDate.trim())) {
      setFormError('Ngày bắt đầu không hợp lệ.');
      return;
    }
    if (form.startDateTime.trim() && !isValidProductionOrderDateTime(form.startDateTime)) {
      setFormError('Ngày giờ bắt đầu không hợp lệ (định dạng DD/MM/YYYY và HH:mm).');
      return;
    }
    if (!form.endDateTime.trim()) {
      setFormError('Vui lòng chọn ngày giờ kết thúc.');
      return;
    }
    if (!isValidProductionOrderDateTime(form.endDateTime)) {
      setFormError('Ngày giờ kết thúc không hợp lệ (định dạng DD/MM/YYYY và HH:mm).');
      return;
    }
    if (form.startDateTime.trim() && form.endDateTime.trim()) {
      const startMs = new Date(form.startDateTime).getTime();
      const endMs = new Date(form.endDateTime).getTime();
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs < startMs) {
        setFormError('Ngày giờ kết thúc phải bằng hoặc sau ngày bắt đầu.');
        return;
      }
    }

    setIsSaving(true);
    setFormError('');

    try {
      const fallbackNotes = buildOrderGeneralNotesText(
        orders,
        filledLines.map(line => line.orderRef)
      );
      const payload = productionOrderFormToCreatePayload(
        { ...form, shift: selectedShift, note: form.note.trim() ? form.note : fallbackNotes },
        filledLines
      );
      const res = await fetch(`/api/lenh-sx/${row.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Không thể cập nhật lệnh sản xuất.');
      }

      await onSaved();
      onClose();
    } catch (error: any) {
      setFormError(error.message || 'Không thể cập nhật lệnh sản xuất.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-2 sm:p-4 backdrop-blur-sm">
      <div className={productionOrderModalClass}>
        <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 py-3">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">Sửa lệnh sản xuất</h3>
            <p className="mt-0.5 text-xs font-semibold text-zinc-500">{row.code || row.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="h-9 rounded-lg border border-zinc-200 px-3 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50 disabled:opacity-60"
          >
            Đóng
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {formError && (
            <div className="mx-4 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold leading-5 text-rose-700">
              {formError}
            </div>
          )}

          <div className="space-y-3 p-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-black uppercase tracking-wider text-amber-800">
                  Ghi chú chung từ đơn hàng (tự động)
                </p>
                {editOrderNotesText ? (
                  <button
                    type="button"
                    onClick={() =>
                      setForm(prev => ({
                        ...prev,
                        note: mergeProductionOrderNotes(prev.note, editOrderNotesText)
                      }))
                    }
                    className="h-7 rounded-lg border border-amber-300 bg-white px-2.5 text-[11px] font-extrabold text-amber-800 transition hover:bg-amber-100"
                  >
                    Chép vào ghi chú chung
                  </button>
                ) : null}
              </div>
              {editOrderNotesText ? (
                <pre className="mt-1.5 whitespace-pre-wrap break-words text-xs font-semibold leading-5 text-amber-900">
                  {editOrderNotesText}
                </pre>
              ) : (
                <p className="mt-1 text-xs font-semibold text-amber-700">
                  Đơn hàng trong lệnh chưa có ghi chú chung.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="block text-xs font-black uppercase tracking-wider text-zinc-500">Mã lệnh</span>
                <input value={form.code} onChange={e => setForm(prev => ({ ...prev, code: e.target.value }))} className={orderFieldClass} />
              </label>
              <div className="space-y-1.5">
                <span className="block text-xs font-black uppercase tracking-wider text-zinc-500">Ngày bắt đầu *</span>
                <VnCalendarPicker
                  value={form.startDate}
                  onChange={startDate => {
                    setForm(prev => {
                      const shifts = prev.shift.split(',').map(item => item.trim()).filter(Boolean);
                      const startDateTime = startDate
                        ? (shifts.length > 0
                            ? computeEarliestShiftStartDateTime(startDate, shifts, settings)
                            : mergeProductionOrderDateTime(startDate, prev.startDateTime))
                        : '';
                      const endDateTime = startDate
                        ? (shifts.length > 0
                            ? computeLatestShiftEndDateTime(startDate, shifts, settings)
                            : mergeProductionOrderDateTime(startDate, prev.endDateTime || `${startDate}T18:00`))
                        : '';
                      return {
                        ...prev,
                        startDate,
                        startDateTime,
                        endDateTime
                      };
                    });
                  }}
                  portal
                  triggerClassName={productionOrderDateTriggerClass}
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <div className={productionOrderLinesWidthClass}>
                <RepeatableLinesBlock
                  className="w-full"
                  linesClassName="space-y-3 pt-1"
                  title="Đơn hàng & mã hàng"
                  required
                  showColumnHeaders
                  alwaysShowColumnHeaders
                  gridTemplateClass={productionOrderLineGridClass}
                  headerClassName="px-[12px]"
                  onAdd={() =>
                    setForm(prev => ({
                      ...prev,
                      entryLines: [...prev.entryLines, newProductionOrderEntryLine()]
                    }))
                  }
                  extraHeaderButtons={
                    dragProductIndex !== null ? (
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700">
                        <span>Kéo #{dragProductIndex + 1}</span>
                        <ChevronRight className="h-3.5 w-3.5 text-red-500" />
                        {dragOverProductIndex !== null && dragOverProductIndex !== dragProductIndex ? (
                          <span className="font-black text-[#ef1b2d]">Thả tại vị trí #{dragOverProductIndex + 1}</span>
                        ) : (
                          <span className="text-zinc-500 font-medium italic">Chọn ô đích</span>
                        )}
                      </span>
                    ) : undefined
                  }
                  columns={[
                    { key: 'stt', label: 'STT', className: 'text-center' },
                    { key: 'order', label: 'Mã đơn', required: true },
                    { key: 'code', label: 'Mã hàng', required: true },
                    { key: 'name', label: 'Tên sản xuất' },
                    { key: 'unit', label: 'ĐVT', className: 'text-center' },
                    { key: 'bac', label: 'Bắc', className: 'text-center' },
                    { key: 'trung', label: 'Trung', className: 'text-center' },
                    { key: 'nam', label: 'Nam', className: 'text-center' },
                    { key: 'qty', label: 'SL', className: 'text-center', required: true },
                    { key: 'kg', label: 'KG', className: 'text-center' },
                    { key: 'm2', label: 'M2', className: 'text-center' },
                    { key: 'mdai', label: 'M dài', className: 'text-center' },
                    { key: 'actions', label: '', className: 'text-center' }
                  ]}
                >
                  {form.entryLines.map((line, index) => {
                    const isDragged = dragProductIndex === index;
                    const isTarget = dragProductIndex !== null && dragOverProductIndex === index && dragProductIndex !== index;
                    const productOptions = productOptionsByOrderRef.get(line.orderRef.trim()) ?? [];
                    const resolvedLineProductCode = resolveActualProductCode(
                      line.productCode,
                      line.productId,
                      catalogProducts
                    );
                    const selectedProduct =
                      productOptions.find(item =>
                        line.orderProductStt !== undefined &&
                        item.orderProductStt === line.orderProductStt &&
                        (line.productId ? item.productId === line.productId : item.code === resolvedLineProductCode)
                      ) ||
                      productOptions.find(item =>
                        (line.productId ? item.productId === line.productId : item.code === resolvedLineProductCode) &&
                        (line.productionName ? item.productionName === line.productionName : true)
                      ) ||
                      productOptions.find(item =>
                        line.productId ? item.productId === line.productId : item.code === resolvedLineProductCode
                      ) ||
                      productOptions.find(item => item.code === resolvedLineProductCode);
                    const allowedUnits = allowedOrderUnits(selectedProduct);
                    const effectiveUnit = selectedProduct
                      ? (allowedUnits.includes(line.unit.trim()) ? line.unit.trim() : allowedUnits[0] || 'kg')
                      : line.unit;
                    const kgValue = productionEntryConversionValue(line, 'kg');
                    const m2Value = productionEntryConversionValue(line, 'm2');
                    const mdaiValue = productionEntryConversionValue(line, 'm dài');

                    return (
                      <div
                        key={line.key}
                        onDragOver={handleProductDragOver}
                        onDragEnter={event => handleProductDragEnter(event, index)}
                        onDragLeave={event => handleProductDragLeave(event, index)}
                        onDrop={event => handleProductDrop(event, index)}
                        className={`group relative rounded-xl border-2 p-2.5 mb-3 transition-colors ${
                          isDragged
                            ? 'opacity-40 border-dashed border-zinc-300 bg-zinc-50'
                            : isTarget
                              ? 'border-[#ef1b2d] bg-red-50/80 shadow-lg ring-2 ring-red-300'
                              : 'border-zinc-200/90 bg-white shadow-xs hover:border-zinc-300'
                        }`}
                      >
                        {isTarget && (
                          <div className="absolute -top-2.5 right-4 z-20 flex items-center gap-1.5 rounded-full border border-[#ef1b2d] bg-[#ef1b2d] px-3 py-0.5 text-[11px] font-black text-white shadow-md pointer-events-none animate-in fade-in zoom-in-95 duration-100">
                            <span>Thả vào đây ➔ Vị trí #{index + 1}</span>
                            <span className="text-red-200 font-semibold">(từ #{dragProductIndex !== null ? dragProductIndex + 1 : '?'})</span>
                          </div>
                        )}
                        <RepeatableLineRow gridTemplateClass={productionOrderLineGridClass} className="items-center !py-0">
                          <div
                            className={`group/handle relative flex h-11 w-full shrink-0 items-center justify-between rounded-lg border font-black transition-colors select-none p-0.5 ${
                              isTarget
                                ? 'border-[#ef1b2d] bg-[#ef1b2d] text-white shadow-md ring-2 ring-red-300'
                                : isDragged
                                  ? 'border-dashed border-zinc-400 bg-zinc-200 text-zinc-400'
                                  : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 hover:bg-zinc-100 hover:text-zinc-900'
                            }`}
                          >
                            <div
                              data-drag-handle="true"
                              draggable={form.entryLines.length > 1}
                              onDragStart={event => handleProductDragStart(event, index)}
                              onDragEnd={handleProductDragEnd}
                              title="Kéo để đổi thứ tự"
                              className={`flex h-full flex-1 items-center justify-center gap-0.5 ${
                                form.entryLines.length > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
                              }`}
                            >
                              <GripVertical className={`h-3.5 w-3.5 shrink-0 ${isTarget ? 'text-white' : 'text-zinc-400'}`} />
                              <span className="text-xs font-black tabular-nums">{index + 1}</span>
                            </div>
                            {form.entryLines.length > 1 && (
                              <div className="flex flex-col justify-center gap-0.5 pl-0.5 pr-0.5">
                                <button
                                  type="button"
                                  title="Chuyển lên"
                                  disabled={index === 0}
                                  onClick={e => {
                                    e.stopPropagation();
                                    moveProductLine(index, index - 1);
                                  }}
                                  className={`flex h-4 w-3.5 items-center justify-center rounded transition disabled:pointer-events-none disabled:opacity-20 ${
                                    isTarget ? 'text-white hover:bg-white/20' : 'text-zinc-400 hover:bg-zinc-200 hover:text-zinc-800'
                                  }`}
                                >
                                  <ChevronUp className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  title="Chuyển xuống"
                                  disabled={index === form.entryLines.length - 1}
                                  onClick={e => {
                                    e.stopPropagation();
                                    moveProductLine(index, index + 1);
                                  }}
                                  className={`flex h-4 w-3.5 items-center justify-center rounded transition disabled:pointer-events-none disabled:opacity-20 ${
                                    isTarget ? 'text-white hover:bg-white/20' : 'text-zinc-400 hover:bg-zinc-200 hover:text-zinc-800'
                                  }`}
                                >
                                  <ChevronDown className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="w-full min-w-0">
                            <SearchableSelect
                              value={line.orderRef}
                              onChange={orderRef => handleEntryOrderChange(line.key, orderRef)}
                              options={orderCodeOptions}
                              placeholder="Gõ để tìm mã đơn"
                              inputClassName={orderFieldClass}
                              getLabel={item => String(item)}
                              getValue={item => String(item)}
                            />
                          </div>
                          <div className="w-full min-w-0">
                            <SearchableSelect
                              value={selectedProduct?.optionKey || resolvedLineProductCode}
                              onSelectOption={item => item && handleEntryProductChange(line.key, line.orderRef, item as (typeof productOptions)[number])}
                              onChange={optionKey => handleEntryProductChange(line.key, line.orderRef, optionKey)}
                              options={productOptions}
                              placeholder={line.orderRef ? 'Gõ để tìm mã hàng' : 'Chọn đơn trước'}
                              disabled={!line.orderRef}
                              title={selectedProduct?.code || resolvedLineProductCode}
                              inputClassName={orderFieldClass}
                              getLabel={item => {
                                const product = item as (typeof productOptions)[number];
                                return product.code || '';
                              }}
                              getOptionLabel={item => {
                                const product = item as (typeof productOptions)[number];
                                const productName = formatProductionNameWithLength(
                                  product.productionName || product.name,
                                  product.sourceLine.quyCachMDai,
                                  { productionName: product.sourceLine.productionName }
                                );
                                return product.code ? `${product.code} - ${productName}` : productName;
                              }}
                              getSearchText={item => {
                                const product = item as (typeof productOptions)[number];
                                return `${product.code} ${product.productionName || product.name}`;
                              }}
                              getValue={item => (item as (typeof productOptions)[number]).optionKey}
                              resolveSelectedItem={(options, val) => {
                                const opts = options as (typeof productOptions);
                                return opts.find(item => item.optionKey === val || item.code === val || (item.productId && item.productId === val)) ?? null;
                              }}
                            />
                          </div>
                          <div className="w-full min-w-0">
                            <input
                              value={formatProductionNameWithLength(
                                line.productionName || selectedProduct?.productionName || line.productName,
                                line.quyCachMDai,
                                { productionName: line.productionName }
                              )}
                              readOnly
                              className={`${orderFieldClass} bg-white text-[#18181b]`}
                              placeholder="Tự điền theo mã hàng"
                            />
                          </div>
                          <div className="w-full min-w-0">
                            {selectedProduct ? (
                              <select
                                value={effectiveUnit}
                                onChange={e => updateEntryLine(line.key, { unit: e.target.value })}
                                className={`${orderFieldClass} px-1.5 text-center font-bold text-zinc-900 bg-white`}
                              >
                                {allowedUnits.map(unit => (
                                  <option key={unit} value={unit}>
                                    {unit}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                value={line.unit}
                                onChange={e => updateEntryLine(line.key, { unit: e.target.value })}
                                className={`${orderFieldClass} px-1.5 text-center font-bold text-zinc-900 bg-white`}
                                placeholder="ĐVT"
                              />
                            )}
                          </div>
                          <div className="w-full min-w-0">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={line.slBac ?? ''}
                              onChange={e => updateEntryLine(line.key, { slBac: e.target.value })}
                              title="SL Bắc (tự điền từ đơn hàng)"
                              placeholder="Bắc"
                              className="h-11 w-full rounded-lg border border-zinc-200 px-1 text-center text-sm font-bold tabular-nums text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                          </div>
                          <div className="w-full min-w-0">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={line.slTrung ?? ''}
                              onChange={e => updateEntryLine(line.key, { slTrung: e.target.value })}
                              title="SL Trung (tự điền từ đơn hàng)"
                              placeholder="Trung"
                              className="h-11 w-full rounded-lg border border-zinc-200 px-1 text-center text-sm font-bold tabular-nums text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                          </div>
                          <div className="w-full min-w-0">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={line.slNam ?? ''}
                              onChange={e => updateEntryLine(line.key, { slNam: e.target.value })}
                              title="SL Nam (tự điền từ đơn hàng)"
                              placeholder="Nam"
                              className="h-11 w-full rounded-lg border border-zinc-200 px-1 text-center text-sm font-bold tabular-nums text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                          </div>
                          <div className="w-full min-w-0">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={line.quantity}
                              onChange={e => updateEntryLine(line.key, scaleProductionEntryQuantity(line, e.target.value))}
                              className="h-11 w-full rounded-lg border border-zinc-200 px-1 text-center text-sm font-bold tabular-nums text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                              placeholder="0"
                            />
                          </div>
                          <div className="w-full min-w-0">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={line.manualKg ? (line.tongKg ?? '') : (kgValue !== null ? formatNumber(kgValue, 4) : '')}
                              onChange={e => updateEntryLine(line.key, setManualEntryConversionValue(line, 'kg', e.target.value))}
                              title="KG — tự tính theo SL, có thể sửa tay (xóa trắng để về tự động)"
                              placeholder="KG"
                              className="h-11 w-full rounded-lg border border-zinc-200 px-1 text-center text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 bg-white"
                            />
                          </div>
                          <div className="w-full min-w-0">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={line.manualM2 ? (line.m2 ?? '') : (m2Value !== null ? formatNumber(m2Value, 3) : '')}
                              onChange={e => updateEntryLine(line.key, setManualEntryConversionValue(line, 'm2', e.target.value))}
                              title="M2 — tự tính theo SL, có thể sửa tay (xóa trắng để về tự động)"
                              placeholder="M2"
                              className="h-11 w-full rounded-lg border border-zinc-200 px-1 text-center text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 bg-white"
                            />
                          </div>
                          <div className="w-full min-w-0">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={line.manualMDai ? (line.mDai ?? '') : (mdaiValue !== null ? formatNumber(mdaiValue, 3) : '')}
                              onChange={e => updateEntryLine(line.key, setManualEntryConversionValue(line, 'm dài', e.target.value))}
                              title="M dài — tự tính theo SL, có thể sửa tay (xóa trắng để về tự động)"
                              placeholder="M dài"
                              className="h-11 w-full rounded-lg border border-zinc-200 px-1 text-center text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 bg-white"
                            />
                          </div>
                          <div className="flex h-11 w-full items-center justify-center">
                            <button
                              type="button"
                              title="Xóa dòng"
                              disabled={form.entryLines.length <= 1}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 disabled:pointer-events-none disabled:opacity-35"
                              onClick={() =>
                                setForm(prev => ({
                                  ...prev,
                                  entryLines: prev.entryLines.filter(item => item.key !== line.key)
                                }))
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span className="sr-only">Xóa</span>
                            </button>
                          </div>
                        </RepeatableLineRow>
                      </div>
                    );
                  })}
                </RepeatableLinesBlock>
              </div>
            </div>

            <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <span className="block text-xs font-black uppercase tracking-wider text-zinc-500">
                  Ca * <span className="text-zinc-400">(chọn nhiều ca)</span>
                </span>
                <SearchableMultiSelect
                  values={selectedShift.split(',').map(item => item.trim()).filter(Boolean)}
                  onChange={shifts => {
                    const shift = shifts.join(', ');
                    setSelectedShift(shift);
                    setForm(prev => {
                      const baseDate = prev.startDate || todayIsoDate();
                      const endDateTime = shifts.length > 0 ? computeLatestShiftEndDateTime(baseDate, shifts, settings) : prev.endDateTime;
                      const startDateTime = shifts.length > 0 ? computeEarliestShiftStartDateTime(baseDate, shifts, settings) : prev.startDateTime;
                      return { ...prev, shift, endDateTime, startDateTime };
                    });
                  }}
                  options={shiftOptions}
                  getValue={item => String(item)}
                  getLabel={item => formatProductionOrderShiftLabel(String(item), settings)}
                  getSearchText={item => formatProductionOrderShiftLabel(String(item), settings)}
                  allowCustomValues={false}
                  hideSelectedFromList
                  chipsBelowInput
                  placeholder="Gõ để tìm ca..."
                  inputClassName={orderFieldClass}
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-black uppercase tracking-wider text-zinc-500">Máy</span>
                {renderMachineSelect(
                  form.machine,
                  machine => setForm(prev => ({ ...prev, machine })),
                  scopedEditMachines,
                  { placeholder: 'Gõ để tìm máy', inputClassName: orderFieldClass }
                )}
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-black uppercase tracking-wider text-zinc-500">Ngày giờ bắt đầu</span>
                <VnDateTimePicker
                  value={form.startDateTime}
                  onChange={startDateTime =>
                    setForm(prev => ({
                      ...prev,
                      startDateTime,
                      startDate: extractProductionOrderDate(startDateTime) || prev.startDate
                    }))
                  }
                  fallbackDate={form.startDate}
                  defaultTime="06:00"
                  timeLabel="Giờ bắt đầu"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-black uppercase tracking-wider text-zinc-500">Ngày giờ kết thúc</span>
                <VnDateTimePicker
                  value={form.endDateTime}
                  onChange={endDateTime => setForm(prev => ({ ...prev, endDateTime }))}
                  fallbackDate={form.startDate}
                  defaultTime="18:00"
                  alignRight
                  timeLabel="Giờ kết thúc"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-black uppercase tracking-wider text-zinc-500">Trạng thái</span>
                <SearchableSelect
                  value={form.status}
                  onChange={status => setForm(prev => ({ ...prev, status }))}
                  options={statusOptions}
                  placeholder="Gõ để tìm trạng thái"
                  inputClassName={orderFieldClass}
                  getLabel={item => String(item)}
                  getValue={item => String(item)}
                  allowEmpty={false}
                />
              </div>

              <label className="flex min-h-[2.75rem] cursor-pointer items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 lg:mt-6">
                <input
                  type="checkbox"
                  checked={form.requiresMixingRatio}
                  onChange={event => setForm(prev => ({ ...prev, requiresMixingRatio: event.target.checked }))}
                  className="mt-0.5 h-4 w-4 accent-amber-600"
                />
                <span>
                  <span className="block text-xs font-black text-amber-900">Cần tỷ lệ trộn</span>
                  <span className="mt-0.5 block text-[11px] font-medium text-amber-800">Đánh dấu lệnh cần lập tỷ lệ trộn.</span>
                </span>
              </label>

              <label className="block space-y-1.5 lg:col-span-3">
                <span className="block text-xs font-black uppercase tracking-wider text-zinc-500">Ghi chú</span>
                <textarea
                  value={form.note}
                  onChange={e => setForm(prev => ({ ...prev, note: e.target.value }))}
                  rows={2}
                  placeholder="Nhập ghi chú cho lệnh sản xuất..."
                  className={productionOrderNoteClass}
                />
              </label>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="h-10 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50 disabled:opacity-60"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSaving}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-4 text-xs font-extrabold text-white transition hover:bg-[#b30d1c] disabled:opacity-60"
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {isSaving ? 'Đang lưu...' : 'Cập nhật'}
          </button>
        </div>
      </div>
    </div>
  );
}

