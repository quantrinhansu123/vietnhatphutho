import React, { startTransition, useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, ArrowDown, ArrowUp, Archive, CheckCircle, Eye, GripVertical, Loader2, PackagePlus, Pencil, Plus, Printer, RotateCcw, Save, Trash2 } from 'lucide-react';
import { useTabAccess } from '../../app/useTabAccess';
import { formatNumber, formatMoney, formatPercent, parseMoneyInput, parsePercentInput, sanitizeMoneyInput } from '../../utils';
import { convertProductQuantity } from '../../utils/productUnitConversion';
import { retailCutDestinationLead } from '../../utils/cutTarget';
import { waitForPrintImagesReady } from '../../utils/printReady';
import { BackButton } from '../../components/layout/NavButtons';
import { RepeatableLineRow, RepeatableLinesBlock } from '../../components/RepeatableLinesBlock';
import { pickText, fileToDataUrl, uploadImage, formatCell } from '../_shared/recordHelpers';
import { SearchableSelect, SimpleSelect } from '../../components/shared/SearchableSelect';
import { SouthOrderTemCells } from './SouthOrderTemCells';
import { SOUTH_BULK_WIDTH_OPTIONS } from './bulkSouthProductsConfig';
import type { SouthBulkProduct, SouthBulkProductPreview, SouthBulkUnit } from './BulkSouthProductsModal';
import { Select2 } from '../../components/shared/Select2';

const BulkSouthProductsModal = React.lazy(() => import('./BulkSouthProductsModal').then(module => ({ default: module.BulkSouthProductsModal })));
const ORDER_SAVE_BATCH_SIZE = 100;

function yieldToBrowser(): Promise<void> {
  return new Promise(resolve => window.setTimeout(resolve, 0));
}
import {
  ORDER_TYPE_OPTIONS,
  normalizeOrderType,
  isSouthOrderType,
  isCustomSpecOrderType,
  orderScopeValidationError,
  orderProductLookupUrl,
  ORDER_STATUS_OPTIONS,
  ORDER_STATUS_DEFAULT,
  ORDER_REGION_OPTIONS,
  PRODUCTION_ORDER_TYPE,
  SALE_ORDER_TYPE,
  isCutOrderType,
  isRetailCutOrderType,
  appendSouthTemToProductionName,
  stripSouthTemSuffix,
  buildSouthTemSuffix,
  parseSouthTemFromProductionName,
  orderFieldClass,
  normalizeOrderProducts,
  findOrderProductById,
  readUnitSuggestions,
  saveUnitSuggestion,
  calculateOrderConversion,
  calculateCutOrderWeight,
  extractProductWidth,
  conversionSupportsUnit,
  allowedOrderUnits,
  orderUnitProductFromCatalog,
  resolveCutOrderLineUnit,
  isCuonProduct,
  isTamProduct,
  listProductionNamesByCode,
  matchOrderProductByCodeAndProductionName,
  catalogMatchesProductionName,
  buildAllocatedQtyMap,
  getAllocatedQtyFromMap,
  duplicateLineStt,
  orderDacDoLiRealNumber,
  resolveOrderRegion,
  orderTypeOptionsForRegion,
  resolveOrderTypeFromRegion,
  orderProductMatchesRegion,
  filterOrderProductsByRegion,
  type OrderRegion,
  type OrderProductOption,
  type OrderProductConversion,
  type StaffOption,
  type CustomerOption
} from '../_shared/orderHelpers';
import { soTronAuthHeaders } from '../so-tron/soTronSession';
import { useAccessControl } from '../../app/accessControl';
import { catalogWeightLi, orderDoLiFieldToken, resolveOrderDoLiDmField } from './dacDoLiDm';
import { detectOrderLineWidthMismatch, doLiDmWeightScale, extractMang, extractProductColor, canonicalProductColor, buildCutAmisCodeFull, buildMaAmisMoi, updateMasterOrderProductionName, buildSouthOrderProductAmis, classifyProductPxGroup, normalizeDoLiToken, replaceMangInName, replaceDoLiTokenInProductionName, seedProductionSpecs, hasZemInName, stripDoLiDmLiSegment } from '../../utils/productProductionName';
import {
  orderDuplicateDecimalText,
  parseSouthDinhMucKg,
  truncateTotalKg4,
  southDinhMucKgTotal,
  southOrderKgPerMeter,
  southOrderTlAndTotal,
  southFallbackTlAndTotal,
  southKhoScale,
  inferSpecsFromProductionName,
  orderDoLiDmLiNumber,
  temMayReplaceDoLi,
  temLiLockedForGroup,
  alignSouthStandardKgToStoredDoLi
} from './southWeight';
export {
  orderDuplicateDecimalText,
  parseSouthDinhMucKg,
  truncateTotalKg4,
  southDinhMucKgTotal,
  southKgPerStandardMeter,
  southLengthScaledTotalKg,
  southOrderKgPerMeter,
  southScaledTlAndTotal
} from './southWeight';
import { truncateTo4Decimals } from '../../utils/weightTruncate';
import { resolveSheetKgPerUnit } from '../../utils/productConversionCalculation';
import { northCutConversion } from '../../utils/northCutConversion';
import { parseDoDaiMLength } from '../../utils/productProductionName';
import { CUT_ORDER_TYPE_NEW } from '../../utils/orderScope';

function northCutOrderConversions(data: { products?: Record<string, unknown>[]; sourceTables?: string[] }): OrderProductConversion[] {
  if (data.sourceTables?.length !== 1 || data.sourceTables[0] !== 'san_pham_mb') {
    throw new Error('Không thể tải quy đổi từ danh mục sản phẩm miền Bắc.');
  }
  return regionalOrderConversions(data);
}

/** Quy đổi của danh mục miền được lưu trực tiếp trên san_pham_mb / san_pham_mn. */
function regionalOrderConversions(data: { products?: Record<string, unknown>[]; sourceTables?: string[] }): OrderProductConversion[] {
  const sourceTables = new Set(data.sourceTables || []);
  return (data.products || []).flatMap(product => {
    const region = String(product.mien || '').trim();
    const table = region === 'Miền Bắc' ? 'san_pham_mb' : region === 'Miền Nam' ? 'san_pham_mn' : '';
    if (!table || !sourceTables.has(table)) return [];
    const values = northCutConversion(product);
    const southWidth = region === 'Miền Nam' ? parseDoDaiMLength(String(product.kho_rong ?? '')) : null;
    return [{
      id: 0,
      sanPhamId: String(product.id),
      maSp: String(product.ma_sp || ''),
      maAmis: String(product.ma_amis || ''),
      donViTinh: String(product.don_vi || ''),
      khoTamRongM: values.kho_tam_rong_m ?? southWidth ?? values.kho_cuon_rong_m,
      khoTamDaiM: values.kho_tam_dai_m,
      khoCuonRongM: values.kho_cuon_rong_m,
      khoCuonDaiM: values.kho_cuon_dai_m,
      dienTichM2: values.dien_tich_m2,
      trongLuongKgMDai: values.trong_luong_kg_m_dai,
      trongLuongKgM2: values.trong_luong_kg_m2,
      trongLuongKgTam: values.trong_luong_kg_tam,
      trongLuongKgCuon: values.trong_luong_kg_cuon
    }];
  });
}

/** Tấm thiếu TL/tấm trong bảng quy đổi: suy ra từ kg/m² × khổ × dài (cùng quy tắc với server). */
const withResolvedSheetKg = (item: OrderProductConversion): OrderProductConversion => {
  const kg = resolveSheetKgPerUnit(item as unknown as Record<string, unknown>);
  return kg !== null && kg !== Number(item.trongLuongKgTam) ? { ...item, trongLuongKgTam: kg } : item;
};
import { productionNameAmisGrade } from '../../utils/productProductionName';
import { formatOrderWaveProductionName } from '../../utils/productProductionName';
import {
  parseOrderProductsFromRecord,
  summarizeOrderProducts,
  getOrderProductLines,
  orderUsesMultipleCustomers,
  formatOrderProductsSummary,
  withNormalizedProductStt,
  type OrderRow,
  type OrderProductLine
} from '../_shared/orderRecordHelpers';
import { normalizeDaNangBusinessStaffOptions, normalizeCustomerOptions } from '../khach-hang';
import { GuideButton } from '../huong-dan-man-hinh';
import OrderPrintSheet from '../../components/OrderPrintSheet';
import {
  FilterCombobox,
  TableToolbar,
  TableSearchInput,
  TableShell,
  TableHead,
  TableHeadCell,
  TableBody,
  TableRow,
  TableEmptyRow,
  StatusBadge,
  RowActionsMenu
} from '../../components/shared/table';
import { showAppToast } from '../../lib/appToast';
import { VnCalendarPicker } from '../so-che-do-may';
import { isIsoDate } from '../../utils/isoDate';
import { OrderProductCreateModal, fetchProductSnapshot, type ProductSnapshot } from './OrderProductCreateModal';
import type { ProductFormState } from '../san-pham';

/** Ngày local dạng YYYY-MM-DD; offsetDays = ± so với hôm nay. */
function localIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function defaultOrderListDateRange() {
  return { from: localIsoDate(-2), to: localIsoDate(2) };
}

/** Ngày dùng để lọc danh sách đơn (ưu tiên ngày đơn, rồi ngày tạo). */
function orderListDateIso(order: OrderRow): string {
  const candidates = [order.orderDate, order.createdAt];
  for (const raw of candidates) {
    const value = String(raw || '').trim();
    if (!value) continue;
    const direct = value.match(/^(\d{4}-\d{2}-\d{2})/);
    if (direct && isIsoDate(direct[1])) return direct[1];
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, '0');
      const day = String(parsed.getDate()).padStart(2, '0');
      const iso = `${y}-${m}-${day}`;
      if (isIsoDate(iso)) return iso;
    }
  }
  return '';
}

export type { OrderProductLine, OrderRow };

interface OrderRowExt extends OrderRow {
  khu_vuc?: string;
}

const ORDER_PRODUCT_TABLE_MIN_WIDTH = 'min-w-[980px]';
const ORDER_PRODUCTION_TABLE_MIN_WIDTH = 'min-w-[1100px]';
const ORDER_SOUTH_TABLE_MIN_WIDTH = 'min-w-[1250px]';
const ORDER_MIEN_NAM_TABLE_MIN_WIDTH = 'min-w-[1350px]';
export { PRODUCTION_ORDER_TYPE };
/** Dòng 1 đơn thường/SX: STT | Mã AMIS | Tên SP | Màng | Ghi chú | actions — Tên SX nằm riêng ngay trên hàng ĐVT/SL/KG. */
const orderProductRow1GridClass =
  'grid-cols-[9.5rem_minmax(10rem,1.1fr)_minmax(14rem,1.6fr)_6.5rem_minmax(10rem,1.2fr)_5.5rem]';
/** Form sửa: ẩn Màng với dòng nhựa sóng. */
const orderProductRow1GridClassNoMang =
  'grid-cols-[9.5rem_minmax(10rem,1.1fr)_minmax(14rem,1.6fr)_minmax(10rem,1.2fr)_5.5rem]';
/** Form tạo mới ẩn tên bán hàng, dữ liệu productName vẫn được lấy và lưu theo sản phẩm. */
const createOrderProductRow1GridClass =
  'grid-cols-[9.5rem_minmax(16rem,2fr)_6.5rem_minmax(14rem,1.6fr)_5.5rem]';
/** Form tạo: ẩn Màng với dòng nhựa sóng (đã ẩn Tên SP). */
const createOrderProductRow1GridClassNoMang =
  'grid-cols-[9.5rem_minmax(16rem,2fr)_minmax(14rem,1.6fr)_5.5rem]';
/** Dòng qty đơn thường: indent | SL lệnh SX | ĐVT | SL | TL 1 SP | KG | M2 | M dài */
const orderProductRow2GridClass =
  'grid-cols-[9.5rem_7.5rem_5.5rem_6.5rem_minmax(8rem,1fr)_7rem_5.5rem_5.5rem]';
/** Dòng 1 đơn SX — cùng hàng 1; dòng qty thêm Bắc/Trung/Nam. */
const orderProductionRow1GridClass = orderProductRow1GridClass;

function orderLineRow1GridClass(hideProductName: boolean, hideMang: boolean) {
  if (hideProductName) {
    return hideMang ? createOrderProductRow1GridClassNoMang : createOrderProductRow1GridClass;
  }
  return hideMang ? orderProductRow1GridClassNoMang : orderProductRow1GridClass;
}
const orderProductionRow2GridClass =
  'grid-cols-[9.5rem_7.5rem_5.5rem_4.5rem_4.5rem_4.5rem_6rem_minmax(8rem,1fr)_7rem_5.5rem_5.5rem]';
/** Hàng Tên sản xuất full-width ngay trên ĐVT/SL/KG. */
const orderProductNameRowGridClass = 'grid-cols-[9.5rem_minmax(0,1fr)]';
const orderLineFieldLabelClass = 'block text-[10px] font-black uppercase tracking-wider text-zinc-500';

function OrderLineField({
  label,
  required,
  className = '',
  children
}: {
  label: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`col-span-1 min-w-0 space-y-1 ${className}`}>
      <span className={orderLineFieldLabelClass}>
        {label}
        {required ? ' *' : ''}
      </span>
      {children}
    </div>
  );
}
const orderProductGridClass = orderProductRow1GridClass;
const orderProductionProductGridClass = orderProductionRow1GridClass;
const orderSouthProductGridClass =
  'grid-cols-[9.5rem_minmax(9rem,1fr)_minmax(22rem,2.5fr)_7rem_5rem_6rem_8.5rem_6rem_4.5rem_4.5rem_4.5rem_5rem_6rem_6rem_6rem_6.5rem_6.5rem_5rem_minmax(8rem,1fr)_5rem_6.5rem]';
const orderMienNamProductGridClass =
  'grid-cols-[9.5rem_minmax(9rem,1fr)_minmax(22rem,2.5fr)_7rem_5rem_6rem_8.5rem_6.5rem_7rem_5.5rem_4.5rem_5rem_6rem_6rem_6rem_6.5rem_6.5rem_5rem_minmax(8rem,1fr)_5rem_6.5rem]';
const CUSTOMER_ENTERED_KG_SOURCE = 'khach_hang_nhap_kg';
/** Tổng KG tự tính từ Định mức (cắt lẻ / miền nam) — server giữ số nhưng FE không coi là nhập tay. */
const DINH_MUC_KG_SOURCE = 'dinh_muc';
/** Ô Tìm Mã AMIS: giới hạn kết quả để menu phản hồi nhanh; gõ thêm để thu hẹp. */
const ORDER_AMIS_SEARCH_MAX_RESULTS = 100;

/** Danh sách tìm Mã AMIS: mã + tên sản xuất; ô đã chọn chỉ hiện mã. */
function orderAmisOptionLabel(product: OrderProductOption) {
  const productionName = product.productionName.trim();
  return productionName ? `${product.code} - ${productionName}` : product.code;
}

/** Chuỗi tìm trên ô Mã AMIS: mã, tên SP, tên SX, tên ghép (dấu phẩy = AND). */
function orderAmisSearchText(product: OrderProductOption) {
  return [product.code, product.name, product.productionName, product.productionName]
    .map(part => String(part || '').trim())
    .filter(Boolean)
    .join(' ');
}

/** Getter ổn định — tránh rebuild search index mỗi render trên từng dòng SP. */
function getOrderAmisValue(item: unknown) {
  return (item as OrderProductOption).id;
}
function getOrderAmisLabel(item: unknown) {
  return (item as OrderProductOption).code;
}
function getOrderAmisOptionLabel(item: unknown) {
  return orderAmisOptionLabel(item as OrderProductOption);
}
function getOrderAmisSearchText(item: unknown) {
  return orderAmisSearchText(item as OrderProductOption);
}
function resolveOrderAmisSelectedItem(options: unknown[], value: string) {
  return getOrderProductLookupIndex(options as OrderProductOption[]).byId.get(value.trim()) || null;
}
export {
  parseOrderProductsFromRecord,
  summarizeOrderProducts,
  getOrderProductLines,
  formatOrderProductsSummary
};

export function generateNextOrderCode(existingCodes: Iterable<string>, prefix = 'DH') {
  let max = 0;
  const normalizedPrefix = String(prefix || 'DH').trim().toUpperCase();
  const codePattern = new RegExp(`^${normalizedPrefix}(\\d+)$`);
  for (const raw of existingCodes) {
    const code = String(raw || '').trim().toUpperCase();
    const match = code.match(codePattern);
    if (!match) continue;
    const num = Number(match[1]);
    if (Number.isFinite(num) && num > max) max = num;
  }
  const next = max + 1;
  const width = Math.max(3, String(next).length);
  return `${normalizedPrefix}${String(next).padStart(width, '0')}`;
}

function formatOrderCreatedAt(value: string): string {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '—';
  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const year = parsed.getFullYear();
  return `${day}/${month}/${year}`;
}

type ProductionCodeOrder = Pick<OrderRow, 'id' | 'orderCode' | 'orderType' | 'createdAt' | 'orderDate' | 'isDeleted' | 'maSx'>;

/** Loại đơn được cấp mã sản xuất MDHSX_…; đơn cắt lẻ, miền Nam… không có. */
function hasProductionCode(orderType: string): boolean {
  return orderType === SALE_ORDER_TYPE || orderType === PRODUCTION_ORDER_TYPE || isCustomSpecOrderType(orderType);
}

/** Thứ tự cấp mã sản xuất: ngày tạo, rồi mã đơn, rồi ID. */
function compareProductionOrder(
  left: Omit<ProductionCodeOrder, 'maSx'>,
  right: Omit<ProductionCodeOrder, 'maSx'>
): number {
  const createdTime = (order: Omit<ProductionCodeOrder, 'maSx'>) =>
    Date.parse(order.createdAt || order.orderDate || '') || 0;
  return createdTime(left) - createdTime(right) ||
    left.orderCode.localeCompare(right.orderCode, 'vi', { numeric: true }) ||
    left.id.localeCompare(right.id);
}

/** Đánh số `maSx` theo ngày tạo rồi mã đơn (ghi thẳng vào từng đơn). Mã không lưu DB. */
function assignProductionCodes(orders: ProductionCodeOrder[]): void {
  orders
    .filter(order => !order.isDeleted && hasProductionCode(order.orderType))
    .sort(compareProductionOrder)
    .forEach((order, index) => {
      order.maSx = `MDHSX_${String(index + 1).padStart(3, '0')}`;
    });
}

/** Mã sản xuất đơn trên form sẽ nhận nếu lưu ngay lúc này; rỗng nếu loại đơn không có mã. */
export function previewProductionCode(
  orders: OrderRow[],
  draft: { id: string; orderCode: string; orderType: string; createdAt: string }
): string {
  if (!hasProductionCode(draft.orderType)) return '';
  const target: ProductionCodeOrder = { ...draft, orderDate: draft.createdAt, isDeleted: false };
  assignProductionCodes([...orders.filter(order => order.id !== draft.id).map(order => ({ ...order })), target]);
  return target.maSx || '';
}

export function normalizeOrders(data: unknown): OrderRow[] {
  if (!data || typeof data !== 'object') return [];
  const orders = (data as { orders?: unknown }).orders;
  if (!Array.isArray(orders)) return [];

  const normalizedOrders = orders
    .map((item): OrderRow | null => {
      if (!item || typeof item !== 'object') return null;
      const record = item as Record<string, unknown>;
      const orderCode = pickText(record, ['ma_don_hang', 'order_code', 'code'], '');
      const updatedRaw = record.updated_at ?? record.updatedAt;
      const deletedRaw = record.deleted_at ?? record.deletedAt;
      const deletedAt = deletedRaw ? formatCell(deletedRaw) : null;
      const products = parseOrderProductsFromRecord(record, { includeSourceProduct: true });
      const summary = summarizeOrderProducts(products);
      if (!orderCode && products.length === 0) return null;
      const rawOrderType = pickText(record, ['loai_don_hang', 'order_type', 'type'], '-');
      const orderType = normalizeOrderType(rawOrderType) || rawOrderType;

      return {
        id: String(record.id ?? '').trim() || orderCode || summary.productCode || summary.productName,
        orderCode,
        orderType,
        status: record.production_locked === true
          ? 'Đã chốt lệnh SX'
          : pickText(record, ['trang_thai', 'status', 'trang_thai_don'], ORDER_STATUS_DEFAULT),
        productionLocked: record.production_locked === true,
        hasProductionDraft: record.has_production_draft === true,
        staffName: pickText(record, ['nhan_vien', 'staff', 'nv'], '-'),
        customer: pickText(record, ['khach_hang', 'customer'], '-'),
        products,
        productCode: summary.productCode,
        productName: summary.productName,
        unit: summary.unit,
        quantity: summary.quantity,
        note: pickText(record, ['ghi_chu', 'note'], ''),
        deliveryDate: pickText(record, ['ngay_giao_hang', 'deliveryDate', 'delivery_date'], ''),
        productionOrder: pickText(record, ['lenh_sx', 'production_order', 'productionOrder'], '-'),
        maHt: pickText(record, ['ma_ht'], ''),
        khu_vuc: resolveOrderRegion(orderType, pickText(record, ['khu_vuc', 'khu_vuc_xuat'], '')),
        orderDate: (() => {
          const raw =
            pickText(record, ['ngay_don_hang', 'ngay_dat_hang', 'order_date', 'ngay'], '') ||
            formatCell(record.created_at);
          const direct = raw.match(/^(\d{4}-\d{2}-\d{2})/);
          if (direct) return direct[1];
          const parsed = new Date(raw);
          if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
          return '';
        })(),
        createdAt: formatCell(record.created_at),
        updatedAt: updatedRaw ? formatCell(updatedRaw) : '',
        deletedAt,
        isDeleted: Boolean(deletedAt)
      };
    })
    .filter((order): order is OrderRow => Boolean(order))
    .sort((a, b) => {
      const timeOf = (order: OrderRow) => {
        const value = order.updatedAt || order.createdAt || order.orderDate;
        const time = new Date(value).getTime();
        return Number.isFinite(time) ? time : 0;
      };
      return timeOf(b) - timeOf(a);
    });
  assignProductionCodes(normalizedOrders);
  return normalizedOrders;
}

export type OrderProductFormLine = {
  customer?: string;
  customerId?: string;
  key: string;
  /** JSON sản phẩm gốc của đơn hàng khi mở form sửa. */
  sourceProduct?: Record<string, unknown>;
  mien?: string;
  /** Chỉ bật sau khi người dùng thay đổi dữ liệu có ảnh hưởng tới quy đổi. */
  shouldRecalculateConversion?: boolean;
  productId: string;
  productCode: string;
  productName: string;
  productionName: string;
  /** Tên ghép đã lưu trên dòng đơn — SL lệnh SX khớp theo id + tên ghép. */

  unit: string;
  quantity: string;
  /** SL theo miền — dùng cho "Đơn sản xuất", "Đơn đặt sản xuất theo quy cách của khách" và "Đơn miền nam". SL tổng = Bắc + Trung + Nam. */
  slBac?: string;
  slTrung?: string;
  slNam?: string;
  /** Chỉ dùng cho đơn "Đơn đặt sản xuất theo quy cách của khách" và "Đơn miền nam" (đơn cắt lẻ). */
  doLi?: string;
  /** Đơn cắt lẻ + miền nam: định mức thực tế `do_li_dm`, dạng `(đm n li)` / `(đm n kg)`. */
  doLiDm?: string;
  kho?: string;
  daiM: string;
  /** Màng (vd SUN PC / ECO): chỉ điền khi sản phẩm có màng (danh mục hoặc trong tên); không có thì để trống, không tự thêm vào tên. Sửa ô này tự đổi màng trong tên sản xuất. */
  mang?: string;
  /** Đơn cắt lẻ + miền nam: loại tem + màu tem + 2 Đầu. */
  tem?: string;
  mauTem?: string;
  danTem2Dau?: boolean;
  kg1Sp?: string;
  tongKg?: string;
  /** Đơn cắt lẻ + miền nam: định mức KG/tấm nhập tay — có giá trị thì Tổng KG = Định mức × SL. */
  dinhMucKg?: string;
  /** Đơn miền nam: độ dài tấm tiêu chuẩn (m). */
  doDaiTamTieuChuan?: string;
  /** Đơn miền nam: định mức tiêu chuẩn (kg). */
  dinhMucTieuChuanKg?: string;
  /** Tổng KG do khách hàng/người lập đơn nhập trực tiếp, được ưu tiên hơn định mức quy đổi. */
  manualTongKg?: boolean;
  /** Cờ nhập tay đọc từ dữ liệu đã lưu (không phải gõ trong phiên này) — đổi SL/Dài/ĐM thì tính lại thay vì giữ số cũ. */
  manualFromSaved?: boolean;
  /** STT dòng khi đơn được lưu (1-based). Dòng thêm/nhân bản trong form không có → chưa có SL lệnh SX. */
  savedStt?: number;
  conversionSource?: string;
  note: string;
  quyCach?: string;
  quyCachMDai?: number | string;
  tlCuon?: string;
  tlTam?: string;
  m2?: string;
  mDai?: string;
  conversionResults?: Array<{ unit: string; value: number }>;
};


function resolveOrderLineProduct(products: OrderProductOption[], line: Pick<OrderProductFormLine, 'productId' | 'productCode' | 'productName' | 'productionName' | 'unit'>) {
  const index = getOrderProductLookupIndex(products);
  const normalizedCode = line.productCode.trim().toLocaleLowerCase('vi');
  const normalizedName = line.productName.trim();
  const normalizedProductionName = line.productionName.trim();
  const isCompatible = (product: OrderProductOption) =>
    (!normalizedCode || product.code.trim().toLocaleLowerCase('vi') === normalizedCode || product.newCode.trim().toLocaleLowerCase('vi') === normalizedCode) &&
    (!normalizedName || product.name.trim() === normalizedName) &&
    (!normalizedProductionName || catalogMatchesProductionName(product, normalizedProductionName));

  const byId = index.byId.get(line.productId.trim());
  if (byId && isCompatible(byId)) return byId;

  const candidates = normalizedCode
    ? (index.byCode.get(normalizedCode) || []).filter(isCompatible)
    : [];

  if (candidates.length === 1) return candidates[0];

  // Only use the stored ID when it is still compatible with the selected identity.
  if (byId && (!normalizedCode || byId.code.toLocaleLowerCase('vi') === normalizedCode || byId.newCode.toLocaleLowerCase('vi') === normalizedCode) &&
      (!normalizedName || byId.name.trim() === normalizedName) &&
      (!normalizedProductionName || catalogMatchesProductionName(byId, normalizedProductionName))) {
    return byId;
  }
  return null;
}

type OrderProductLookupIndex = {
  byId: Map<string, OrderProductOption>;
  byCode: Map<string, OrderProductOption[]>;
};
type OrderLookupSnapshot = {
  staff: StaffOption[];
  customers: CustomerOption[];
  products: OrderProductOption[];
  conversions: OrderProductConversion[];
  loadedAt: number;
};
const ORDER_LOOKUP_CACHE_TTL_MS = 60_000;

const orderProductLookupIndexes = new WeakMap<OrderProductOption[], OrderProductLookupIndex>();
const orderConversionLookupIndexes = new WeakMap<OrderProductConversion[], Map<string, OrderProductConversion>>();

function getOrderProductLookupIndex(products: OrderProductOption[]): OrderProductLookupIndex {
  const cached = orderProductLookupIndexes.get(products);
  if (cached) return cached;
  const byId = new Map<string, OrderProductOption>();
  const byCode = new Map<string, OrderProductOption[]>();
  for (const product of products) {
    if (!byId.has(product.id)) byId.set(product.id, product);
    const codes = new Set([product.code, product.newCode]
      .map(code => code.trim().toLocaleLowerCase('vi'))
      .filter(Boolean));
    for (const code of codes) {
      const matches = byCode.get(code);
      if (matches) matches.push(product);
      else byCode.set(code, [product]);
    }
  }
  const index = { byId, byCode };
  orderProductLookupIndexes.set(products, index);
  return index;
}

function getOrderConversionLookupIndex(conversions: OrderProductConversion[]): Map<string, OrderProductConversion> {
  const cached = orderConversionLookupIndexes.get(conversions);
  if (cached) return cached;
  const index = new Map<string, OrderProductConversion>();
  for (const item of conversions) {
    if (!index.has(item.sanPhamId)) index.set(item.sanPhamId, item);
  }
  orderConversionLookupIndexes.set(conversions, index);
  return index;
}

function isOrderLineOutsideRegion(
  line: OrderProductFormLine,
  product: OrderProductOption | null,
  region: OrderRegion
) {
  if (!line.productId && !line.productCode) return false;
  if (product) return !orderProductMatchesRegion(product, region);

  const sourceProduct = line.sourceProduct;
  if (!sourceProduct || !Object.prototype.hasOwnProperty.call(sourceProduct, 'mien')) return false;
  return !orderProductMatchesRegion({ mien: String(sourceProduct.mien ?? '') }, region);
}

export function newOrderProductFormLine(): OrderProductFormLine {
  return {
    key: `order-product-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    productId: '',
    productCode: '',
    productName: '',
    productionName: '',
    customer: '',
    customerId: '',
    unit: '',
    quantity: '',
    slBac: '',
    slTrung: '',
    slNam: '',
    daiM: '',
    mang: '',
    manualTongKg: false,
    shouldRecalculateConversion: false,
    note: ''
  };
}

export type OrderFormState = {
  orderCode: string;
  orderType: string;
  staffName: string;
  customer: string;
  multipleCustomers: boolean;
  productLines: OrderProductFormLine[];
  note: string;
  status: string;
  createdAt: string;
  deliveryDate: string;
  khu_vuc: string;
};

const emptyOrderForm = (): OrderFormState => ({
  orderCode: '',
  orderType: SALE_ORDER_TYPE,
  staffName: '',
  customer: '',
  multipleCustomers: false,
  productLines: [newOrderProductFormLine()],
  note: '',
  status: ORDER_STATUS_DEFAULT,
  createdAt: new Date().toISOString().slice(0, 10),
  deliveryDate: '',
  khu_vuc: 'Miền Bắc'
});

function reorderList<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/** Ô số trên đơn hàng: phần nghìn `,`, thập phân `.`. Rời ô thì số cũ kiểu `5,7` về `5.7`. */
function OrderNumberInput({ className, onWheel, onChange, onBlur, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      onChange={onChange}
      onBlur={event => {
        const next = orderDuplicateDecimalText(event.currentTarget.value);
        if (next !== event.currentTarget.value) {
          event.currentTarget.value = next;
          onChange?.(event as unknown as React.ChangeEvent<HTMLInputElement>);
        }
        onBlur?.(event);
      }}
      onWheel={event => {
        event.currentTarget.blur();
        onWheel?.(event);
      }}
      className={className}
    />
  );
}

const orderProductActionBtnClass =
  'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-white transition disabled:pointer-events-none disabled:opacity-35';

function OrderProductActions({
  index,
  total,
  onDelete,
  onMoveUp,
  onMoveDown,
  onDuplicate,
  moveButtonsInStt = false
}: {
  index: number;
  total: number;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDuplicate?: () => void;
  moveButtonsInStt?: boolean;
}) {
  const canDelete = total > 1;
  const canMoveUp = index > 0;
  const canMoveDown = index < total - 1;
  return (
    <div className="flex h-11 w-[6.5rem] shrink-0 items-center justify-end gap-1">
      <button
        type="button"
        title="Xóa"
        disabled={!canDelete}
        className={`${orderProductActionBtnClass} border-rose-200 text-rose-600 hover:bg-rose-50`}
        onClick={event => {
          event.stopPropagation();
          if (canDelete) onDelete();
        }}
      >
        <Trash2 className="h-3.5 w-3.5" />
        <span className="sr-only">Xóa</span>
      </button>
      {moveButtonsInStt ? null : (
        <>
          <button
            type="button"
            title="Lên"
            disabled={!canMoveUp}
            className={`${orderProductActionBtnClass} border-zinc-200 text-zinc-700 hover:bg-zinc-100`}
            onClick={event => {
              event.stopPropagation();
              if (canMoveUp) onMoveUp();
            }}
          >
            <ArrowUp className="h-3.5 w-3.5" />
            <span className="sr-only">Lên</span>
          </button>
          <button
            type="button"
            title="Xuống"
            disabled={!canMoveDown}
            className={`${orderProductActionBtnClass} border-zinc-200 text-zinc-700 hover:bg-zinc-100`}
            onClick={event => {
              event.stopPropagation();
              if (canMoveDown) onMoveDown();
            }}
          >
            <ArrowDown className="h-3.5 w-3.5" />
            <span className="sr-only">Xuống</span>
          </button>
        </>
      )}
    </div>
  );
}

function OrderProductLineShell({
  index,
  total,
  selected,
  mismatched,
  dragging,
  gridTemplateClass,
  nameRow,
  secondRowGridClass,
  secondRow,
  onSelect,
  onDelete,
  onMoveUp,
  onMoveDown,
  onDuplicate,
  onCreateProduct,
  createProductDisabled,
  moveButtonsInStt = false,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  lead,
  belowRow,
  children
}: {
  index: number;
  total: number;
  selected: boolean;
  mismatched: boolean;
  dragging: boolean;
  gridTemplateClass: string;
  /** Tên sản xuất full-width, nằm ngay phía trên hàng ĐVT/SL/KG. */
  nameRow?: React.ReactNode;
  /** Khi có: mỗi SP = nhiều dòng (identity → tên → ĐVT/SL/KG). */
  secondRowGridClass?: string;
  secondRow?: React.ReactNode;
  onSelect: () => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDuplicate?: () => void;
  onCreateProduct?: () => void;
  createProductDisabled?: boolean;
  moveButtonsInStt?: boolean;
  onDragStart: (event: React.DragEvent<HTMLDivElement>) => void;
  onDragOver: (event: React.DragEvent<HTMLDivElement>) => void;
  onDrop: () => void;
  onDragEnd: () => void;
  lead?: React.ReactNode;
  belowRow?: React.ReactNode;
  children: React.ReactNode;
}) {
  const sttCell = (
    <div
      draggable={total > 1}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={event => event.stopPropagation()}
      title="Kéo để đổi thứ tự"
      className="flex h-11 cursor-grab items-center gap-1 active:cursor-grabbing"
    >
      <GripVertical className="h-4 w-4 shrink-0 text-zinc-400" />
      <span className="text-xs font-black tabular-nums text-zinc-500">{index + 1}</span>
      {moveButtonsInStt ? (
        <span className="ml-auto flex flex-col gap-0.5">
          <button
            type="button"
            title="Chuyển lên"
            disabled={index === 0}
            className="inline-flex h-5 w-5 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 disabled:pointer-events-none disabled:opacity-30"
            onClick={event => {
              event.stopPropagation();
              onMoveUp();
            }}
          >
            <ArrowUp className="h-3 w-3" />
          </button>
          <button
            type="button"
            title="Chuyển xuống"
            disabled={index === total - 1}
            className="inline-flex h-5 w-5 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 disabled:pointer-events-none disabled:opacity-30"
            onClick={event => {
              event.stopPropagation();
              onMoveDown();
            }}
          >
            <ArrowDown className="h-3 w-3" />
          </button>
        </span>
      ) : null}
      {onCreateProduct ? (
        <button
          type="button"
          title="Thêm sản phẩm mới từ thông số của dòng này"
          disabled={createProductDisabled}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-300 bg-sky-50 text-sky-700 transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-40"
          onClick={event => {
            event.stopPropagation();
            onCreateProduct();
          }}
        >
          <PackagePlus className="h-4 w-4" />
          <span className="sr-only">Thêm sản phẩm</span>
        </button>
      ) : null}
      {moveButtonsInStt && onDuplicate ? (
        <button
          type="button"
          title="Thêm dòng giống sản phẩm này ở bên dưới"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 transition hover:bg-emerald-100"
          onClick={event => {
            event.stopPropagation();
            onDuplicate();
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          <span className="sr-only">Nhân bản dòng bên dưới</span>
        </button>
      ) : null}
    </div>
  );

  const actionsCell = (
    <div className="flex justify-end self-center">
      <OrderProductActions
        index={index}
        total={total}
        onDelete={onDelete}
        onMoveUp={onMoveUp}
        onMoveDown={onMoveDown}
        onDuplicate={onDuplicate}
        moveButtonsInStt={moveButtonsInStt}
      />
    </div>
  );

  return (
    <div
      onDragOver={onDragOver}
      onDrop={event => {
        event.preventDefault();
        onDrop();
      }}
      onClick={() => {
        startTransition(() => onSelect());
      }}
      className={`group rounded-lg transition-colors ${mismatched
        ? 'bg-amber-100 ring-2 ring-inset ring-amber-400 [&_input:not([type=checkbox])]:!bg-amber-50 [&_select]:!bg-amber-50 [&_textarea]:!bg-amber-50'
        : selected ? 'bg-red-50/70' : ''} ${dragging ? 'opacity-70' : ''}`}
    >
      {lead ? <div className="px-2 pt-1.5 text-xs font-black text-emerald-800">{lead}</div> : null}
      {mismatched ? <div className="px-2 pt-1 text-[10px] font-black uppercase tracking-wider text-amber-800">Sản phẩm không thuộc miền đang chọn</div> : null}
      {secondRow || nameRow ? (
        <div className="space-y-1.5 py-2">
          <div className={`grid items-start gap-2 ${gridTemplateClass}`}>
            {sttCell}
            {children}
            {actionsCell}
          </div>
          {nameRow ? (
            <div className={`grid items-start gap-2 ${orderProductNameRowGridClass}`}>
              <div aria-hidden className="min-w-0" />
              <div className="min-w-0">{nameRow}</div>
            </div>
          ) : null}
          {secondRow ? (
            <div className={`grid min-w-0 items-start gap-2 ${secondRowGridClass || ''}`}>
              <div aria-hidden className="min-w-0" />
              {secondRow}
            </div>
          ) : null}
          {belowRow ? (
            <div className={`grid w-full min-w-0 gap-2 px-2 ${orderProductNameRowGridClass}`}>
              <div aria-hidden className="min-w-0" />
              <div className="min-w-0">{belowRow}</div>
            </div>
          ) : null}
        </div>
      ) : (
        <RepeatableLineRow gridTemplateClass={gridTemplateClass} className="!py-2 first:!pt-2 last:!pb-2">
          {sttCell}
          {children}
          {actionsCell}
        </RepeatableLineRow>
      )}
    </div>
  );
}

function orderCreatedAtToInput(value: string): string {
  const trimmed = String(value || '').trim();
  if (!trimmed) return new Date().toISOString().slice(0, 10);
  const iso = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

/** Trọng lượng 1 sản phẩm (kg): theo ĐVT — Tấm → TL/tấm, Cuộn → TL/cuộn, còn lại → kg_1_sp / tổng trọng lượng danh mục. */
function resolveOrderLineWeightPerProduct(
  line: Pick<OrderProductFormLine, 'kg1Sp' | 'tlTam' | 'tlCuon' | 'tongKg' | 'quantity' | 'unit'>,
  effectiveUnit: string,
  conversion?: { trongLuongKgTam?: number | null; trongLuongKgCuon?: number | null } | null,
  productTotalWeight?: string | number | null
): number | null {
  const positive = (value: unknown): number | null => {
    const n = typeof value === 'number' ? value : parsePercentInput(String(value ?? ''));
    return Number.isFinite(n) && n > 0 ? truncateTo4Decimals(n) : null;
  };
  // Tổng KG đang hiển thị (đã quy đổi hoặc nhập tay) là trọng lượng của đúng
  // ĐVT và số lượng hiện tại; không để TL/tấm cũ trên snapshot ghi đè nó.
  const qty = parsePercentInput(String(line.quantity ?? ''));
  const total = parsePercentInput(String(line.tongKg ?? ''));
  if (Number.isFinite(qty) && qty > 0 && Number.isFinite(total) && total > 0) {
    return truncateTo4Decimals(total / qty);
  }
  if (isCuonProduct(effectiveUnit)) {
    return (
      positive(line.tlCuon) ||
      positive(conversion?.trongLuongKgCuon) ||
      positive(line.kg1Sp) ||
      positive(productTotalWeight)
    );
  }
  if (isTamProduct(effectiveUnit)) {
    return (
      positive(line.tlTam) ||
      positive(conversion?.trongLuongKgTam) ||
      positive(line.kg1Sp) ||
      positive(productTotalWeight)
    );
  }
  const fromKg1 = positive(line.kg1Sp) || positive(productTotalWeight) || positive(conversion?.trongLuongKgTam);
  if (fromKg1) return fromKg1;
  return null;
}

function readStoredOrderConversion(
  line: Pick<OrderProductFormLine, 'tongKg' | 'm2' | 'mDai' | 'conversionResults'>,
  targetUnit: 'kg' | 'm2' | 'm dài'
): number | null {
  const directValue = targetUnit === 'kg' ? line.tongKg : targetUnit === 'm2' ? line.m2 : line.mDai;
  if (String(directValue || '').trim()) {
    const parsed = parsePercentInput(String(directValue));
    if (Number.isFinite(parsed)) return parsed;
  }

  const normalizeUnit = (value: string) => value
    .trim()
    .toLocaleLowerCase('vi')
    .replace(/mét/g, 'm')
    .replace(/²/g, '2')
    .replace(/\s+/g, ' ');
  const normalizedTarget = normalizeUnit(targetUnit);
  const result = line.conversionResults?.find(item => {
    const unit = normalizeUnit(item.unit);
    if (normalizedTarget === 'm dài') return unit === 'm dài' || unit === 'm';
    return unit === normalizedTarget;
  });
  return result && Number.isFinite(result.value) ? result.value : null;
}

/** Các số trên danh sách và chi tiết ưu tiên tổng KG đã lưu của dòng. */
function getOrderConversionBadges(line: OrderProductLine): Array<{ unit: string; value: number }> {
  const totalKg = readStoredOrderConversion(line, 'kg');
  const otherConversions = (line.conversionResults || []).filter(result =>
    !['kg', 'kg/1 sp'].includes(result.unit.trim().toLowerCase())
  );
  return totalKg === null ? otherConversions : [{ unit: 'kg', value: totalKg }, ...otherConversions];
}

/** Số miền đã nhập. Ô trống không tính. `0` vẫn là giá trị đã gõ. */
function readOptionalRegionQty(raw: unknown): number | null {
  const text = String(raw ?? '').trim();
  if (!text) return null;
  const parsed = parsePercentInput(text);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : null;
}

/**
 * SL tổng = Bắc + Trung + Nam chỉ khi có ít nhất một miền > 0.
 * Ba ô trống hoặc toàn 0 (dữ liệu cũ lưu nhầm) không được ghi đè SL tổng.
 */
function positiveRegionTotal(bac: unknown, trung: unknown, nam: unknown): number | null {
  const parts = [readOptionalRegionQty(bac), readOptionalRegionQty(trung), readOptionalRegionQty(nam)];
  if (!parts.some(value => value !== null && value > 0)) return null;
  return parts.reduce((sum, value) => sum + (value ?? 0), 0);
}

export function orderProductLinesToPayload(
  lines: OrderProductFormLine[],
  productOptions: OrderProductOption[],
  orderType?: string,
  productConversions: OrderProductConversion[] = [],
  ngayCat?: string
) {
  const isCutLikeOrder = isCutOrderType(orderType) || isSouthOrderType(orderType);
  const isProductionOrder = orderType === PRODUCTION_ORDER_TYPE;
  const isSaleOrder = orderType === SALE_ORDER_TYPE;
  const productIndex = getOrderProductLookupIndex(productOptions);
  const conversionByProductId = getOrderConversionLookupIndex(productConversions);
  return lines
    .filter(line => line.productCode.trim() || line.productName.trim())
    .map((line, index) => {
      const { ten_ghep: _legacyName, tenGhep: _legacyCamelName, ...canonicalSourceProduct } = line.sourceProduct || {};
      const selectedProduct = resolveOrderLineProduct(productOptions, line);
      // Tên sản xuất đã gắn tem không còn khớp danh mục. Hệ số kg vẫn lấy độ li chuẩn theo id dòng.
      const productById = productIndex.byId.get(line.productId.trim());
      const weightCatalogProduct = selectedProduct ?? productById;
      // Tên sản xuất trên dòng sửa thường không còn khớp danh mục. ĐVT vẫn lấy nhóm theo id/mã
      // để lựa chọn Cuộn không bị ghi lại thành Tấm.
      const unitProduct = selectedProduct ?? (isCutLikeOrder ? orderUnitProductFromCatalog(productOptions, line) : null);
      const productCode = line.productCode.trim();
      const resolvedProduct = productIndex.byCode.get(productCode.toLocaleLowerCase('vi'))?.[0];
      const resolved = resolvedProduct
        ? { productName: resolvedProduct.name, productionName: resolvedProduct.productionName, unit: resolvedProduct.unit || line.unit }
        : { productName: productCode ? '' : line.productName, productionName: '', unit: line.unit };
      const productName = selectedProduct?.name || resolved.productName || line.productName.trim();
      const allowedUnits = unitProduct ? allowedOrderUnits(unitProduct) : [];
      // Đơn cắt/miền nam: mặc định Tấm; SP Đặc/Sóng giữ lựa chọn Tấm/Cuộn trên form.
      const unit = isCutLikeOrder
        ? resolveCutOrderLineUnit(unitProduct, line.unit)
        : unitProduct
          ? (allowedUnits.includes(line.unit.trim()) ? line.unit.trim() : allowedUnits[0] || 'kg')
          : line.unit.trim() || resolved.unit;
      const bacVal = readOptionalRegionQty(line.slBac);
      const trungVal = readOptionalRegionQty(line.slTrung);
      const namVal = readOptionalRegionQty(line.slNam);
      const isSouthOrder = isSouthOrderType(orderType);
      const productRegion = String(selectedProduct?.mien || productById?.mien || line.sourceProduct?.mien || line.mien ||
        (isSouthOrder ? 'Miền Nam' : orderType === PRODUCTION_ORDER_TYPE ? '' : 'Miền Bắc'));
      const isSouthProductionProduct = isProductionOrder && productRegion === 'Miền Nam';
      const hasSouthTemOptions = isSouthOrder || isSouthProductionProduct;
      const productGroup = selectedProduct?.group || productById?.group || String(line.sourceProduct?.nhom_vthh || '');
      const isRegionOrder = isProductionOrder || isSaleOrder || isCutLikeOrder;
      const regionTotal = isSouthOrder
        ? (namVal !== null && namVal > 0 ? namVal : null)
        : isRegionOrder
          ? positiveRegionTotal(line.slBac, line.slTrung, line.slNam)
          : null;
      const typedQuantity = parsePercentInput(line.quantity);
      // Đơn có Bắc/Trung/Nam: SL tổng chỉ lấy từ ba ô miền, không nhận số gõ tay.
      const quantity = isRegionOrder ? (regionTotal ?? Number.NaN) : typedQuantity;
      const daiM = parsePercentInput(line.daiM);
      const note = line.note.trim();
      const nameHasZem = hasZemInName(line.productionName, line.productName, line.productCode, selectedProduct?.productionName, selectedProduct?.code);
      const productPxGroup = classifyProductPxGroup(productGroup);
      const blockAllTemOptions = temLiLockedForGroup(productGroup)
        || (hasSouthTemOptions && nameHasZem && productPxGroup !== 'dac');
      const blockTemSelection = blockAllTemOptions || (hasSouthTemOptions && nameHasZem && productPxGroup === 'dac');
      const temValue = blockTemSelection ? '' : String(line.tem || '').trim();
      const mauTemValue = blockAllTemOptions ? '' : String(line.mauTem || '').trim();
      const danTem2DauValue = !blockAllTemOptions && Boolean(line.danTem2Dau);
      // Ô "Độ li ĐM" là độ li định mức `(đm n li)` với mọi nhóm, kể cả Đặc. Không lấy độ li thực.
      // Tên đã có ZEM (hàng sóng) thì không dùng định mức li.
      const doLiFields = resolveOrderDoLiDmField({
        isCutLikeOrder,
        group: selectedProduct?.group || String(line.sourceProduct?.nhom_vthh ?? ''),
        nameHasZem,
        fieldText: line.doLiDm,
        savedDoLi: String(line.sourceProduct?.do_li ?? '') || line.doLi || selectedProduct?.doLi || '',
        productionName: line.productionName,

        maAmis: selectedProduct?.code || productCode,
        savedDoLiDm: String(line.sourceProduct?.do_li_dm ?? '')
      });
      const { isDacField: isDacLiField, fieldToken: dacDoLiFieldToken } = doLiFields;
      // Dán tem miền Nam đổi độ li thực của nhóm Đặc; giữ nguyên độ li ĐM và mọi trọng lượng.
      // Độ li thực đã lấy từ tem nên không lặp nhãn `(Dán Tem …)` trong tên, chỉ giữ màu và 2 Đầu.
      const temLiNumber = temValue.match(/[\d.,]+/)?.[0] || '';
      const currentDoLiDm = doLiFields.doLiDmValue;
      const temChangesDoLi = temMayReplaceDoLi(productGroup);
      const temReplacesDoLi = Boolean((isCutLikeOrder || isSouthProductionProduct) && temChangesDoLi && !nameHasZem && temLiNumber);
      // Dán tem ở đơn miền Nam đổi độ li thực; không thay độ li ĐM và không tính lại trọng lượng.
      const doLiDmValue = currentDoLiDm;
      const lineProductId = selectedProduct?.id || line.productId.trim() || '';
      const lineConversion = lineProductId
        ? conversionByProductId.get(lineProductId)
        : undefined;
      const alignedStandardKg = isSouthOrder
        ? alignSouthStandardKgToStoredDoLi({
            catalogSheetKg: lineConversion?.trongLuongKgTam ?? selectedProduct?.totalWeight,
            catalogDoLiDm: catalogWeightLi(weightCatalogProduct),
            khoScale: southKhoScale(
              line.kho,
              String(selectedProduct?.doDayM || lineConversion?.khoTamRongM || lineConversion?.khoCuonRongM || '')
            ),
            fieldDoLiDm: line.doLiDm,
            storedDoLiDm: doLiDmValue,
            enteredStandardKg: line.dinhMucTieuChuanKg,
            zem: nameHasZem
          })
        : null;
      const effectiveDinhMucTieuChuanKg = alignedStandardKg !== null
        ? String(alignedStandardKg)
        : String(line.dinhMucTieuChuanKg ?? '');
      // Sóng định mức là kg, không ghi `(Dán Tem …)` vào tên. Chỉ giữ màu và 2 Đầu.
      const isSongGroup = classifyProductPxGroup(productGroup) === 'song';
      const temSuffixOptions = { omitTemLabel: temReplacesDoLi || isSongGroup };
      // Ghi đè stale trong sourceProduct khi user xóa tem/màu/bỏ tick 2 Đầu (undefined bị JSON.stringify loại bỏ).
      const moTaTem = (isCutLikeOrder || isSouthProductionProduct)
        ? buildSouthTemSuffix(temValue, mauTemValue, danTem2DauValue, temSuffixOptions).trim()
        : '';
      // Màng: chỉ lưu khi sản phẩm có màng hoặc người dùng nhập (không còn mặc định SUN PC).
      const trimmedMang = String(line.mang ?? '').trim();
      const specExtraFields = isCutLikeOrder
        ? {
            tem: temValue || undefined,
            mau_tem: mauTemValue || undefined,
            dan_tem_2_dau: danTem2DauValue ? 1 : undefined,
            do_li_dm: doLiDmValue || undefined,
            // Nhóm VTHH dòng (Đặc/Sóng/Rỗng) — BE mirror dùng để ghép tên đúng luật nhóm.
            nhom_vthh: productGroup || undefined,
            mo_ta_tem: moTaTem || undefined,
            ...(isSouthOrder
              ? {
                  mang: line.mang !== undefined ? line.mang.trim() : '',
                  do_dai_tam_tieu_chuan: parsePercentInput(String(line.doDaiTamTieuChuan ?? '')) || undefined,
                  dinh_muc_tieu_chuan_kg: parsePercentInput(effectiveDinhMucTieuChuanKg) || undefined
                }
              : trimmedMang ? { mang: trimmedMang } : {})
          }
        : isSouthProductionProduct
          ? {
              tem: temValue || undefined,
              mau_tem: mauTemValue || undefined,
              dan_tem_2_dau: danTem2DauValue ? 1 : undefined,
              nhom_vthh: productGroup || undefined,
              mien: productRegion,
              mo_ta_tem: moTaTem || undefined
            }
          : trimmedMang ? { mang: trimmedMang } : {};
      const standardKgChanged = alignedStandardKg !== null
        && parseSouthDinhMucKg(line.dinhMucTieuChuanKg) !== alignedStandardKg;
      const shouldRecalculateConversion = line.shouldRecalculateConversion !== false || standardKgChanged;
      const regionFields = isSouthOrder
        ? { so_luong_nam: namVal === null ? undefined : namVal }
        : isRegionOrder
          ? {
              so_luong_bac: bacVal === null ? undefined : bacVal,
              so_luong_trung: trungVal === null ? undefined : trungVal,
              so_luong_nam: namVal === null ? undefined : namVal
            }
          : {};

      // Canonical: ten_san_xuat (= productionName) là nguồn; ten_san_xuat legacy chỉ fallback.
      const catalogProductionName = String(
        selectedProduct?.productionName || ''
      ).trim();
      const northCutDimensions = normalizeOrderType(orderType) === CUT_ORDER_TYPE_NEW
        ? conversionByProductId.get(selectedProduct?.id || line.productId)
        : undefined;
      const preferRoll = isCuonProduct(unit);
      const catalogMainLength = (preferRoll ? northCutDimensions?.khoCuonDaiM : northCutDimensions?.khoTamDaiM)
        ?? Number(String(selectedProduct?.doDaiM ?? '').replace(/m\s*$/iu, '').replace(',', '.'));
      const catalogWidth = (preferRoll
        ? northCutDimensions?.khoCuonRongM ?? northCutDimensions?.khoTamRongM
        : northCutDimensions?.khoTamRongM ?? northCutDimensions?.khoCuonRongM)
        ?? Number(String(selectedProduct?.doDayM ?? '').replace(/m\s*$/iu, '').replace(',', '.'));
      // Nhóm VTHH: Đặc / Sóng / Rỗng / khác.
      const pxGroup = classifyProductPxGroup(productGroup);
      // Nhựa sóng: không cho sửa khổ trên đơn — luôn dùng khổ chuẩn danh mục,
      // **vẫn lưu `kho` vào JSON thông tin** nhưng tên ghép / Mã AMIS mới không chứa khổ
      // (compose tên ghép nhóm Sóng vốn không đưa khổ rộng vào tên).
      const isSongLine = pxGroup === 'song';
      const enteredLineWidth = parsePercentInput(line.kho || '');
      const inferredLineWidth = parsePercentInput(
        inferSpecsFromProductionName(line.productionName || catalogProductionName, productGroup).kho
      );
      // Đổi chiều dài không được làm rơi khổ: sóng dùng khổ danh mục cố định;
      // rỗng ưu tiên khổ người dùng đã nhập, rồi khôi phục từ tên/danh mục nếu dòng cũ để trống.
      const enteredWidth = isSongLine
        ? (Number.isFinite(catalogWidth) && catalogWidth > 0
            ? catalogWidth
            : enteredLineWidth > 0 ? enteredLineWidth : inferredLineWidth > 0 ? inferredLineWidth : Number.NaN)
        : (enteredLineWidth > 0
            ? enteredLineWidth
            : inferredLineWidth > 0
              ? inferredLineWidth
              : Number.isFinite(catalogWidth) && catalogWidth > 0 ? catalogWidth : Number.NaN);
      const widthDiffersForCode =
        Number.isFinite(enteredWidth) &&
        enteredWidth > 0 &&
        (!Number.isFinite(catalogWidth) || catalogWidth <= 0 || Math.abs(enteredWidth - catalogWidth) > 1e-9);
      // Mã AMIS mới: miền nam và cắt lẻ kho dùng mã đủ thông tin (họ mã gốc + khổ/dài/màng/tem/ngày).
      // Không đổi STD08/STS06 thành DAC/SONG/RONG. Đơn theo quy cách chỉ sửa token trên mã gốc.
      const cutLengthForCode = Number.isFinite(daiM) && daiM > 0 ? daiM : undefined;
      const cutDiffersForCode =
        cutLengthForCode != null &&
        (!Number.isFinite(catalogMainLength) ||
          catalogMainLength <= 0 ||
          Math.abs(cutLengthForCode - catalogMainLength) > 1e-9);
      const variantSpecs =
        isCutLikeOrder && (productCode || selectedProduct)
          ? seedProductionSpecs({
              tenSanXuat: line.productionName.trim() || catalogProductionName,
              maAmis: selectedProduct?.code || productCode,
              mien: productRegion,
              nhomVthh: productGroup
            })
          : null;
      const doLiLine = orderDoLiFieldToken(line.doLi);
      const doLiDiffersForCode =
        Boolean(doLiLine) &&
        normalizeDoLiToken(doLiLine) !== normalizeDoLiToken(selectedProduct?.doLi || variantSpecs?.doLi || '');
      // Đặc: lưu độ li thực vào `do_li` (cả đơn cắt lẻ) để lần sau load/mirror trọng lượng đọc đúng.
      const doLiStored = isDacLiField
        ? (doLiFields.doLiStored || doLiLine || selectedProduct?.doLi || variantSpecs?.doLi || '')
        : isSouthProductionProduct && temChangesDoLi
          ? (doLiLine || temValue || selectedProduct?.doLi || String(line.sourceProduct?.do_li || ''))
        : isCutLikeOrder ? (doLiLine || selectedProduct?.doLi || variantSpecs?.doLi || '') : '';
      const lineMang = isSouthOrder
        ? (line.mang !== undefined ? line.mang.trim() : (variantSpecs?.mang || undefined))
        : (line.mang?.trim() || variantSpecs?.mang || undefined);
      const expectedGrade = productionNameAmisGrade(line.productionName || catalogProductionName);
      const needsGradeCorrection = Boolean(expectedGrade && !new RegExp(`(^|[\\s-])${expectedGrade === 'NP' ? 'NP2?' : expectedGrade}(?=[\\s-]|$)`, 'iu').test(selectedProduct?.code || productCode));
      const maAmisMoiValue =
        isCutLikeOrder &&
        !(selectedProduct?.savedVariant && !needsGradeCorrection && !cutDiffersForCode && !widthDiffersForCode && !doLiDiffersForCode
          && (isDacLiField
            ? dacDoLiFieldToken === normalizeDoLiToken(selectedProduct.doLi || '')
            : orderDoLiDmLiNumber(line.doLiDm) === orderDoLiDmLiNumber(selectedProduct.doLiDm))
          && (lineMang || '') === (selectedProduct.mang || '')
          && temValue === (parseSouthTemFromProductionName(catalogProductionName)?.tem || '')
          && mauTemValue === (parseSouthTemFromProductionName(catalogProductionName)?.mauTem || '')
          && danTem2DauValue === Boolean(parseSouthTemFromProductionName(catalogProductionName)?.danTem2Dau)) &&
        (selectedProduct?.code || productCode) &&
        (needsGradeCorrection || cutDiffersForCode ||
          widthDiffersForCode ||
          doLiDiffersForCode ||
          doLiDmValue ||
          variantSpecs?.hangPhe ||
          temValue ||
          mauTemValue ||
          danTem2DauValue ||
          lineMang ||
          variantSpecs?.mang)
          ? ((isSouthOrder || isRetailCutOrderType(orderType)) ? buildCutAmisCodeFull : buildMaAmisMoi)({
              baseMaAmis: selectedProduct?.savedVariant ? selectedProduct.baseAmisCode || selectedProduct.code : selectedProduct?.code || productCode,
              nhomVthh: selectedProduct?.group,
              cutLengthM: isSouthOrder
                ? cutLengthForCode
                : (cutDiffersForCode || selectedProduct?.savedVariant ? cutLengthForCode : undefined),
              cutWidthM: isSongLine
                ? undefined
                : isSouthOrder
                  ? (Number.isFinite(enteredWidth) && enteredWidth > 0 ? enteredWidth : undefined)
                  : (widthDiffersForCode || selectedProduct?.savedVariant ? enteredWidth : undefined),
              ...(isSouthOrder && !isSongLine && Number.isFinite(enteredWidth) && enteredWidth > 0
                ? { ensureWidthM: enteredWidth }
                : {}),
              doLi: isDacLiField ? (dacDoLiFieldToken || undefined) : (doLiDiffersForCode ? doLiLine : undefined),
              // Nhóm Đặc: mã AMIS dùng độ li thực (ô), không dùng số đm `(đm …)`.
              doLiDm: isDacLiField ? undefined : (doLiDmValue || undefined),
              hangPhe: variantSpecs?.hangPhe || undefined,
              mang: lineMang || variantSpecs?.mang || undefined,
              tem: temValue || undefined,
              mauTem: mauTemValue || undefined,
              danTem2Dau: danTem2DauValue || undefined,
              tenSanXuat: line.productionName.trim() || catalogProductionName,
              ngayCat: ngayCat || undefined
            })
          : '';
      const variantExtraFields = maAmisMoiValue
        ? {
            ma_amis: maAmisMoiValue,
            ...(selectedProduct?.code || productCode ? { ma_amis_cu: selectedProduct?.baseAmisCode || selectedProduct?.code || productCode } : {})
          }
        : {};
      const resolveProductionName = (tenSanXuat: string, cutLength?: number) => {
        // Lưu đúng tên trên form. Không tự bổ sung tên thiếu từ ID/danh mục,
        // không ghép lại đơn thường bằng các thông số không hiển thị.
        if (!tenSanXuat.trim() || !isCutLikeOrder) return tenSanXuat.trim();
        const orderDoLi = isDacLiField ? dacDoLiFieldToken : doLiLine;
        return updateMasterOrderProductionName(stripSouthTemSuffix(tenSanXuat), {
          nhomVthh: productGroup,
          maAmis: selectedProduct?.code || productCode,
          mien: productRegion,
          cutLengthM: cutLength,
          doLiDm: doLiDmValue || undefined,
          mang: isSouthOrder || lineMang !== undefined ? lineMang : undefined,
          doLi: orderDoLi || undefined,
          // Đơn thường không có ô sửa khổ: kho ẩn có thể còn từ SP/biến thể trước.
          // Giữ khổ trong tên đã chọn; chỉ đơn cắt/hạ khổ mới được thay khổ.
          doDayM: !isCutLikeOrder || isSongLine || !Number.isFinite(enteredWidth) ? undefined : enteredWidth,
          addMissingWidth: isCutLikeOrder && widthDiffersForCode
        });
      };
      const withOrderTem = (name: string) =>
        !name || !(isCutLikeOrder || isSouthProductionProduct) ? name : formatOrderWaveProductionName(
          appendSouthTemToProductionName(
            isSouthProductionProduct && temReplacesDoLi
              ? replaceDoLiTokenInProductionName(stripSouthTemSuffix(name), doLiLine || temValue)
              : name,
            temValue,
            mauTemValue,
            danTem2DauValue,
            temSuffixOptions
          ),
          productGroup
        );

      if (!shouldRecalculateConversion) {
        const storedConversionResults = line.conversionResults
          ?.filter(result => result.unit && Number.isFinite(result.value))
          .map(result => ({ don_vi: result.unit, gia_tri: result.value }));
        const rawTenSanXuat = line.productionName.trim();
        // Đơn sản xuất không có ô Dài: không áp mét lẻ từ ô Dài (có thể còn sót từ sản phẩm trước).
        const quyCachMDaiStored = isProductionOrder ? undefined : Number.isFinite(daiM) && daiM > 0
          ? daiM
          : Number.isFinite(Number(line.quyCachMDai)) && Number(line.quyCachMDai) > 0
            ? Number(line.quyCachMDai)
            : undefined;
        const tenSanXuat = resolveProductionName(rawTenSanXuat, quyCachMDaiStored) || rawTenSanXuat;
        const productionDisplayName = withOrderTem(tenSanXuat);

        return {
          ...canonicalSourceProduct,
          san_pham_id: line.productId.trim() || selectedProduct?.id || undefined,
          ma_sp: productCode,
          ten_sp: line.productName.trim(),
          ten_san_xuat: productionDisplayName || tenSanXuat,
          don_vi: unit,
          so_luong: Number.isFinite(quantity) && quantity > 0 ? quantity : null,
          ghi_chu: note || undefined,
          stt: index + 1,
          recalculate_conversion: false,
          ...regionFields,
          ...specExtraFields,
          khach_hang: line.customer?.trim() || undefined,
          khach_hang_id: line.customer?.trim() ? line.customerId || undefined : undefined,
          ...variantExtraFields,
          ...(doLiStored ? { do_li: doLiStored } : {}),
          ...(!line.sourceProduct && line.kg1Sp ? { kg_1_sp: parsePercentInput(line.kg1Sp) } : {}),
          ...(!line.sourceProduct && line.tongKg ? { tong_kg: parsePercentInput(line.tongKg) } : {}),
          ...(!line.sourceProduct && line.m2 ? { m2: parsePercentInput(line.m2) } : {}),
          ...(!line.sourceProduct && line.mDai ? { m_dai: parsePercentInput(line.mDai) } : {}),
          ...(!line.sourceProduct && line.tlCuon ? { tl_cuon: parsePercentInput(line.tlCuon) } : {}),
          ...(!line.sourceProduct && line.tlTam ? { tl_tam: parsePercentInput(line.tlTam) } : {}),
          ...(!line.sourceProduct && line.conversionSource ? { nguon_quy_doi: line.conversionSource } : {}),
          ...(!line.sourceProduct && storedConversionResults?.length
            ? { ket_qua_quy_doi: storedConversionResults }
            : {}),
          ...(isCutLikeOrder && Number.isFinite(daiM) && daiM > 0 ? { dai_m: daiM } : {}),
          ...(isCutLikeOrder && Number.isFinite(enteredWidth) && enteredWidth > 0 ? { kho: enteredWidth } : {}),
          ...(isCutLikeOrder && line.quyCachMDai ? { quy_cach_m_dai: parsePercentInput(String(line.quyCachMDai)) } : {})
        };
      }

      const sanPhamId = selectedProduct?.id || (line.productId?.trim() ? line.productId.trim() : undefined);
      const conversion = sanPhamId ? productConversions.find(item => item.sanPhamId === sanPhamId) : undefined;
      const roundConversionValue = (value: number) => Math.round(value * 100) / 100;
      // Trọng lượng (kg): giữ 4 chữ số sau dấu phẩy bằng cách cắt số (không làm tròn).
      const kg4 = (value: number) => truncateTo4Decimals(value);
      const parsedManualKg = line.manualTongKg ? parsePercentInput(String(line.tongKg ?? '')) : Number.NaN;
      // Tổng KG lưu tối đa 4 số sau dấu phẩy (cắt số, không làm tròn).
      const manualTotalKg = Number.isFinite(parsedManualKg) && parsedManualKg > 0
        ? kg4(parsedManualKg)
        : null;
      // Đơn cắt lẻ: số nhập tay ưu tiên — Tổng KG = số đã nhập.
      // Đơn miền nam: lấy KG/1m danh mục; chỉ chia khi thiếu hoặc người dùng sửa chuẩn.
      const dinhMucKgPerUnit = isCutLikeOrder && !isSouthOrder ? parseSouthDinhMucKg(line.dinhMucKg) : null;
      const southKgPerMeter = isSouthOrder
        ? southOrderKgPerMeter(
            effectiveDinhMucTieuChuanKg,
            conversion?.trongLuongKgTam ?? weightCatalogProduct?.totalWeight,
            conversion?.trongLuongKgMDai,
            line.doDaiTamTieuChuan,
            conversion?.khoTamDaiM
          )
        : null;
      // Có độ dài tấm tiêu chuẩn: Tổng = kg/1m × Dài × SL. Thiếu thì Tổng = Định mức tiêu chuẩn (kg) × SL (tổng).
      // TL/tấm (2 số lẻ) là nguồn duy nhất; Tổng KG = TL/tấm × SL (2 số lẻ) → hai số luôn khớp.
      // Đổi Khổ rộng / Độ li ĐM so với chuẩn danh mục → tính lại theo hệ số (đã có Định mức tiêu chuẩn).
      const southStandardKho = selectedProduct?.doDayM || conversion?.khoTamRongM || conversion?.khoCuonRongM || '';
      // Có Định mức tiêu chuẩn thì hệ số độ li đã nằm trong số đó (recompute / align).
      // Chưa có thì KG/1m danh mục còn theo độ li chuẩn, phải nhân theo độ li sẽ lưu.
      const southSpecScale = parseSouthDinhMucKg(effectiveDinhMucTieuChuanKg) === null && !nameHasZem
        ? (doLiDmWeightScale(line.doLiDm, catalogWeightLi(weightCatalogProduct)) ?? 1)
        : 1;
      const southHasLength = southKgPerMeter !== null && Number.isFinite(daiM) && daiM > 0;
      const southFallback = isSouthOrder && !southHasLength
        ? southFallbackTlAndTotal(effectiveDinhMucTieuChuanKg, quantity, southSpecScale)
        : null;
      const southLengthWeight = isSouthOrder && southHasLength
        ? southOrderTlAndTotal({
            kgPerMeter: southKgPerMeter as number,
            daiM,
            quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 0,
            scale: southSpecScale,
            standardKg: effectiveDinhMucTieuChuanKg,
            doDaiTamTieuChuan: line.doDaiTamTieuChuan
          })
        : null;
      const southUnitTl = isSouthOrder
        ? (southLengthWeight
            ? southLengthWeight.tl
            : (southFallback?.tl ?? (parseSouthDinhMucKg(effectiveDinhMucTieuChuanKg) !== null
                ? kg4((parseSouthDinhMucKg(effectiveDinhMucTieuChuanKg) as number) * southSpecScale)
                : null)))
        : null;
      const southScaledTotalKg = isSouthOrder && Number.isFinite(quantity) && quantity > 0
        ? (southLengthWeight
            ? southLengthWeight.total
            : (southFallback?.total ?? null))
        : null;
      const dinhMucTotalKg = southScaledTotalKg ?? (
        dinhMucKgPerUnit !== null && Number.isFinite(quantity) && quantity > 0
          ? kg4(dinhMucKgPerUnit * quantity)
          : null
      );
      // Số nhập tay luôn ưu tiên hơn số tự tính (kể cả đơn miền nam đã cho sửa Tổng KG).
      const effectiveManualTotalKg = manualTotalKg ?? dinhMucTotalKg;
      const cutWeight = isCutLikeOrder
        ? calculateCutOrderWeight(line.daiM, String(quantity), conversion, unit, productCode, productName, isSongLine ? '' : (line.kho || ''), doLiDmWeightScale(line.doLiDm, catalogWeightLi(weightCatalogProduct)))
        : null;

      let cutQuyCach: string | undefined;
      let cutM2: number | undefined;
      let cutMDai: number | undefined;
      let cutTlCuon: number | undefined;
      let cutTlTam: number | undefined;

      if (isCutLikeOrder) {
        if (Number.isFinite(daiM) && daiM > 0 && Number.isFinite(quantity) && quantity > 0) {
          cutMDai = roundConversionValue(daiM * quantity);
          const width = Number.isFinite(enteredWidth) && enteredWidth > 0
            ? enteredWidth
            : extractProductWidth(productCode, productName, conversion);
          if (width && width > 0) {
            cutM2 = roundConversionValue(daiM * width * quantity);
          }
        }

        // Làm tròn 2 số lẻ chỉ áp cho M2 / M dài (không phải trọng lượng); KG dùng kg4 (cắt 4 số lẻ).
        const manualKgPerUnit = effectiveManualTotalKg !== null && Number.isFinite(quantity) && quantity > 0
          ? kg4(effectiveManualTotalKg / quantity)
          : null;
        if (manualKgPerUnit !== null && isCuonProduct(unit)) {
          cutTlCuon = manualKgPerUnit;
        } else if (isCuonProduct(unit) && cutWeight?.kg1Sp) {
          // ĐVT Cuộn: TL/cuộn = TL tính theo Dài (m) đặt, không dùng số cố định của danh mục.
          cutTlCuon = kg4(cutWeight.kg1Sp);
        } else if (conversion?.trongLuongKgCuon) {
          cutTlCuon = kg4(conversion.trongLuongKgCuon);
        }
        if (manualKgPerUnit !== null && isTamProduct(unit)) {
          cutTlTam = manualKgPerUnit;
        } else if (cutWeight?.kg1Sp && !isCuonProduct(unit)) {
          cutTlTam = kg4(cutWeight.kg1Sp);
        } else if (conversion?.trongLuongKgTam) {
          cutTlTam = kg4(conversion.trongLuongKgTam);
        }
        // Định mức KG chính là TL/tấm, ghi đúng giá trị đã nhập.
        // Miền nam có độ dài tiêu chuẩn: TL/tấm = kg/1m × m dài đặt.
        // Số nhập tay đã ưu tiên ở trên (manualKgPerUnit) nên chỉ suy từ định mức khi không nhập tay.
        if (manualTotalKg === null && southUnitTl !== null) {
          // Miền nam: TL/tấm (hoặc TL/cuộn) = đúng số dùng để nhân SL ra Tổng KG.
          if (isCuonProduct(unit)) cutTlCuon = southUnitTl;
          else cutTlTam = southUnitTl;
        } else if (effectiveManualTotalKg === null && southScaledTotalKg !== null && isTamProduct(unit) && Number.isFinite(quantity) && quantity > 0) {
          cutTlTam = kg4(southScaledTotalKg / quantity);
        } else if (effectiveManualTotalKg === null && dinhMucKgPerUnit !== null && isTamProduct(unit)) {
          cutTlTam = dinhMucKgPerUnit;
        }
      }

      // Đơn sản xuất không có ô Dài: không áp mét lẻ từ ô Dài (có thể còn sót từ sản phẩm trước).
      const quyCachMDai = isProductionOrder ? undefined : Number.isFinite(daiM) && daiM > 0
        ? Number(daiM)
        : Number.isFinite(Number(line.quyCachMDai)) && Number(line.quyCachMDai) > 0
          ? Number(line.quyCachMDai)
          : undefined;

      const cutResults: Array<{ don_vi: string; gia_tri: number }> = [];
      // Tổng KG lưu tối đa 4 số sau dấu phẩy (cắt số, không làm tròn).
      // Số nhập tay giữ nguyên phần lẻ tới 3 chữ số; số tự tính = TL (cắt 4 số lẻ) × SL đã cắt 4 số lẻ để tích luôn khớp.
      const finalCutTotalKg = manualTotalKg !== null
        ? truncateTotalKg4(manualTotalKg)
        : (dinhMucTotalKg !== null && dinhMucTotalKg > 0 ? dinhMucTotalKg : (cutWeight?.tongKg && cutWeight.tongKg > 0 ? cutWeight.tongKg : null));
      const calculatedKgPerUnit = southUnitTl ?? dinhMucKgPerUnit ?? cutWeight?.kg1Sp ?? null;
      if (finalCutTotalKg !== null && finalCutTotalKg > 0) {
        cutResults.push({ don_vi: 'kg', gia_tri: finalCutTotalKg });
      }
      if (cutM2 !== undefined && cutM2 > 0) {
        cutResults.push({ don_vi: 'm2', gia_tri: cutM2 });
      }
      if (cutMDai !== undefined && cutMDai > 0) {
        cutResults.push({ don_vi: 'm dài', gia_tri: cutMDai });
      }

      const rawTenSanXuat = line.productionName.trim();
      const tenSanXuat = resolveProductionName(rawTenSanXuat, quyCachMDai) || rawTenSanXuat;
      const productionDisplayName = withOrderTem(tenSanXuat);

      return {
        san_pham_id: selectedProduct?.id || line.productId.trim() || undefined,
        ma_sp: productCode,
        ten_sp: productName,
        ten_san_xuat: productionDisplayName || tenSanXuat,
        don_vi: unit,
        so_luong: Number.isFinite(quantity) && quantity > 0 ? quantity : null,
        ghi_chu: note || undefined,
        stt: index + 1,
        recalculate_conversion: true,
        ...regionFields,
        ...specExtraFields,
        khach_hang: line.customer?.trim() || undefined,
        khach_hang_id: line.customer?.trim() ? line.customerId || undefined : undefined,
        ...variantExtraFields,
        ...(doLiStored ? { do_li: doLiStored } : {}),
        ...(isCutLikeOrder
          ? {
              ...(quyCachMDai !== undefined ? { quy_cach_m_dai: quyCachMDai } : {}),
              dai_m: Number.isFinite(daiM) && daiM > 0 ? daiM : undefined,
              ...(Number.isFinite(enteredWidth) && enteredWidth > 0 ? { kho: enteredWidth } : {}),
              ...(cutM2 !== undefined && cutM2 > 0 ? { m2: cutM2 } : {}),
              ...(cutMDai !== undefined && cutMDai > 0 ? { m_dai: cutMDai } : {}),
              ...(cutTlCuon !== undefined && cutTlCuon > 0 ? { tl_cuon: cutTlCuon } : {}),
              ...(cutTlTam !== undefined && cutTlTam > 0 ? { tl_tam: cutTlTam } : {})
            }
          : {}),
        ...(finalCutTotalKg !== null
          ? {
              ...(effectiveManualTotalKg === null && cutWeight?.kg1Sp && cutWeight.kg1Sp > 0 && cutWeight.kg1Sp !== cutTlTam && cutWeight.kg1Sp !== cutTlCuon
                ? { kg_1_sp: kg4(cutWeight.kg1Sp) }
                : {}),
              tong_kg: finalCutTotalKg,
              // Lưu luôn Định mức KG tự tính (TL/Tấm hoặc TL/Cuộn theo ĐVT) để DB có sẵn giá trị.
              ...((): { dinh_muc_kg?: number } => {
                const perUnit = dinhMucKgPerUnit ?? (isCuonProduct(unit) ? cutTlCuon : cutTlTam);
                return perUnit !== undefined && perUnit !== null && perUnit > 0 ? { dinh_muc_kg: perUnit } : {};
              })(),
              // Số tự tính trên form đã gồm kích thước và độ li ĐM của dòng.
              nguon_quy_doi: manualTotalKg !== null
                ? CUSTOMER_ENTERED_KG_SOURCE
                : calculatedKgPerUnit !== null && calculatedKgPerUnit > 0
                  ? DINH_MUC_KG_SOURCE
                  : cutWeight?.source,
              ket_qua_quy_doi: cutResults
            }
          : cutResults.length > 0
            ? { ket_qua_quy_doi: cutResults }
            : {})
      };
    })
    .filter(item => item.ma_sp || item.ten_sp);
}

export function orderCellToInput(value: string) {
  return value === '-' ? '' : value;
}

export function orderHasProductionOrder(order: OrderRow) {
  return Boolean(order.productionOrder && order.productionOrder !== '-');
}

export function orderToForm(order: OrderRow): OrderFormState {
  const orderType = normalizeOrderType(order.orderType) || ORDER_TYPE_OPTIONS[0];
  const multipleCustomers = orderUsesMultipleCustomers(order);

  const productLines = getOrderProductLines(order, { inheritCustomer: false }).map((line, lineIndex) => {
    const fallbackTem = parseSouthTemFromProductionName(line.productionName);
    const keepRegionQty = positiveRegionTotal(line.soLuongBac, line.soLuongTrung, line.soLuongNam) !== null;
    return {
    key: `order-product-${line.productCode}-${Math.random().toString(36).slice(2, 7)}`,
    sourceProduct: line.sourceProduct ? { ...line.sourceProduct } : undefined,
    mien: line.mien || String(line.sourceProduct?.mien || ''),
    savedStt: lineIndex + 1,
    // Đơn miền nam: Tổng KG đã lưu lệch công thức (ĐM tiêu chuẩn × SL / KG/1m × Dài × SL) thì tính lại khi mở để không hiện số cũ.
    shouldRecalculateConversion: (() => {
      if (!isSouthOrderType(orderType)) return false;
      const qty = parsePercentInput(String(line.soLuongNam || line.quantity || ''));
      const stored = parsePercentInput(String(line.tongKg || ''));
      if (!(qty > 0) || parseSouthDinhMucKg(line.dinhMucTieuChuanKg) === null) return false;
      const perMeter = southOrderKgPerMeter(line.dinhMucTieuChuanKg, null, null, line.doDaiTamTieuChuan);
      const daiM = parsePercentInput(String(line.daiM || ''));
      const expected = perMeter !== null && daiM > 0
        ? southOrderTlAndTotal({
            kgPerMeter: perMeter,
            daiM,
            quantity: qty,
            standardKg: line.dinhMucTieuChuanKg,
            doDaiTamTieuChuan: line.doDaiTamTieuChuan
          }).total
        : southDinhMucKgTotal(line.dinhMucTieuChuanKg, qty);
      return expected !== null && !(Math.abs(stored - expected) <= 0.5);
    })(),
    productId: line.productId || '',
    productCode: orderCellToInput(line.productCode),
    productName: orderCellToInput(line.productName),
    customer: line.customer || '',
    customerId: line.customerId || '',
    productionName: orderCellToInput(line.productionName || ''),

    unit: orderCellToInput(line.unit),
    quantity: orderDuplicateDecimalText(orderCellToInput(line.quantity)),
    slBac: keepRegionQty ? orderDuplicateDecimalText(line.soLuongBac || '') : '',
    slTrung: keepRegionQty ? orderDuplicateDecimalText(line.soLuongTrung || '') : '',
    slNam: keepRegionQty ? orderDuplicateDecimalText(line.soLuongNam || '') : '',
    daiM: orderDuplicateDecimalText(line.daiM || ''),
    kho: orderDuplicateDecimalText(line.kho || ''),
    // Dòng cũ chưa lưu màng: lấy màng có sẵn trong tên (ECO/STD/SUN PC...) để lưu lại không làm mất màng khỏi tên.
    mang: line.mang !== undefined ? orderCellToInput(line.mang) : (extractMang(line.productionName || '') || ''),
    doDaiTamTieuChuan: orderDuplicateDecimalText(line.doDaiTamTieuChuan || ''),
    dinhMucTieuChuanKg: orderDuplicateDecimalText(line.dinhMucTieuChuanKg || ''),
    doLi: orderDuplicateDecimalText(line.doLi || ''),
    doLiDm: orderDuplicateDecimalText(orderDoLiDmLiNumber(line.doLiDm)),
    tem: orderCellToInput(line.tem || fallbackTem?.tem || ''),
    mauTem: orderCellToInput(line.mauTem || fallbackTem?.mauTem || ''),
    danTem2Dau: Boolean(line.danTem2Dau ?? fallbackTem?.danTem2Dau ?? false),
    kg1Sp: orderDuplicateDecimalText(line.kg1Sp || ''),
    tongKg: orderDuplicateDecimalText(line.tongKg || ''),
    dinhMucKg: orderDuplicateDecimalText(line.dinhMucKg || ''),
    // Đơn miền nam có Định mức tiêu chuẩn: Tổng KG = ĐM × SL tự tính, không đóng băng số cũ.
    manualTongKg:
      line.conversionSource === CUSTOMER_ENTERED_KG_SOURCE &&
      !(isSouthOrderType(orderType) && parseSouthDinhMucKg(line.dinhMucTieuChuanKg) !== null),
    manualFromSaved: line.conversionSource === CUSTOMER_ENTERED_KG_SOURCE,
    conversionSource: line.conversionSource || '',
    note: line.note || '',
    quyCach: line.quyCach || (line.quyCachMDai ? `Dài ${line.quyCachMDai}m` : ''),
    quyCachMDai: line.quyCachMDai || (line.daiM ? line.daiM : ''),
    tlCuon: line.tlCuon || '',
    tlTam: line.tlTam || '',
    m2: line.m2 || '',
    mDai: line.mDai || '',
    conversionResults: line.conversionResults?.map(result => ({ ...result }))
    };
  });

  return {
    orderCode: orderCellToInput(order.orderCode),
    orderType,
    staffName: orderCellToInput(order.staffName),
    customer: multipleCustomers ? '' : orderCellToInput(order.customer),
    multipleCustomers,
    productLines: productLines.length > 0 ? productLines : [newOrderProductFormLine()],
    note: orderCellToInput(order.note),
    status: (ORDER_STATUS_OPTIONS as readonly string[]).includes(order.status)
      ? order.status
      : order.status && order.status !== '-'
        ? order.status
        : ORDER_STATUS_DEFAULT,
    createdAt: orderCreatedAtToInput(order.createdAt || order.orderDate),
    deliveryDate: order.deliveryDate || '',
    khu_vuc: resolveOrderRegion(orderType, order.khu_vuc)
  };
}

export function OrdersPanel({
  onBack,
  cutOrdersOnly = false
}: {
  onBack: () => void;
  cutOrdersOnly?: boolean;
}) {
  const { canCreate, canEdit, canDelete } = useTabAccess('orders');
  const { canCreate: canCreateProduct } = useTabAccess('products');
  const { canView, isAdmin, isProductionManager } = useAccessControl();
  /** Quản Đốc (hoặc admin) thấy Đơn sản xuất ở cả miền Bắc và Nam. */
  const canSeeProductionOrder = isAdmin || canView('factory-quan-doc');
  const [isPreparingProduct, setIsPreparingProduct] = useState(false);
  const productPreparation = useRef(0);
  const [productCreation, setProductCreation] = useState<{
    source: ProductSnapshot;
    line: OrderProductFormLine;
    projection: React.ComponentProps<typeof OrderProductCreateModal>['projection'];
    specs: React.ComponentProps<typeof OrderProductCreateModal>['specs'];
  } | null>(null);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [searchText, setSearchText] = useState('');
  const [selectedType, setSelectedType] = useState('all');
  const [dateFrom, setDateFrom] = useState(() => cutOrdersOnly ? '' : defaultOrderListDateRange().from);
  const [dateTo, setDateTo] = useState(() => cutOrdersOnly ? '' : defaultOrderListDateRange().to);
  const [isLoadingOrders, setIsLoadingOrders] = useState(true);
  const [ordersError, setOrdersError] = useState('');
  const [formMode, setFormMode] = useState<'add' | 'edit' | null>(null);
  const [productionDraft, setProductionDraft] = useState<{ revision: string | null; baseUpdatedAt: string | null } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewingOrder, setViewingOrder] = useState<OrderRow | null>(null);
  const [printOrder, setPrintOrder] = useState<OrderRow | null>(null);
  const [pendingPrint, setPendingPrint] = useState(false);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);
  const [restoringOrderId, setRestoringOrderId] = useState<string | null>(null);
  const [showDeleted, setShowDeleted] = useState(false);
  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const [showBulkSouthProducts, setShowBulkSouthProducts] = useState(false);
  const [formError, setFormError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  /** Thông báo sau khi tạo đơn: giữ trên màn hình tới khi người dùng đóng để kịp ghi lại mã. */
  const [createdOrderNotice, setCreatedOrderNotice] = useState<{
    orderCode: string;
    maSx: string;
    takenOrderCode: string;
    listLoaded: boolean;
  } | null>(null);
  const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);
  const [customerOptions, setCustomerOptions] = useState<CustomerOption[]>([]);
  const [productOptions, setProductOptions] = useState<OrderProductOption[]>([]);
  const [productConversions, setProductConversions] = useState<OrderProductConversion[]>([]);
  const orderLookupCache = useRef(new Map<string, OrderLookupSnapshot>());
  const [isLoadingLookups, setIsLoadingLookups] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [isSyncingProducts, setIsSyncingProducts] = useState(false);
  const [productSyncMessage, setProductSyncMessage] = useState('');
  const [orderForm, setOrderForm] = useState<OrderFormState>(emptyOrderForm);
  const southBulkPreviewCache = useRef(new Map<string, SouthBulkProductPreview>());
  useEffect(() => {
    southBulkPreviewCache.current.clear();
  }, [productOptions, productConversions, orderForm.orderType, orderForm.createdAt]);
  const lookupRegion = resolveOrderRegion(orderForm.orderType, orderForm.khu_vuc);
  const bulkSouthProducts = useMemo<SouthBulkProduct[]>(() => productOptions.flatMap(product => {
    if (!orderProductMatchesRegion(product, 'Miền Nam')) return [];
    const inferredWidth = inferSpecsFromProductionName(product.productionName, product.group).kho;
    const widthRaw = String(product.doDayM || inferredWidth || '').replace(/m\s*$/iu, '').trim().replace(',', '.');
    const widthNumber = Number(widthRaw);
    if (!Number.isFinite(widthNumber)) return [];
    const width = widthNumber.toFixed(2).replace(/0+$/u, '').replace(/\.$/u, '');
    if (!SOUTH_BULK_WIDTH_OPTIONS.includes(width as (typeof SOUTH_BULK_WIDTH_OPTIONS)[number])) return [];
    const color = canonicalProductColor(
      extractProductColor(product.productionName) || extractProductColor(product.name) || extractProductColor(product.code)
    );
    return color ? [{ product, width, color }] : [];
  }), [productOptions]);
  const useNorthCutCatalog = normalizeOrderType(orderForm.orderType) === CUT_ORDER_TYPE_NEW;
  const lookupKey = `${lookupRegion}:${useNorthCutCatalog}`;
  const lookupKeyRef = useRef(lookupKey);
  lookupKeyRef.current = lookupKey;
  const [pendingOrderScopeChange, setPendingOrderScopeChange] = useState<{
    orderType: string;
    region: OrderRegion;
    label: string;
  } | null>(null);
  const [orderFormOverlayEl, setOrderFormOverlayEl] = useState<HTMLDivElement | null>(null);
  const [selectedProductLineKey, setSelectedProductLineKey] = useState<string | null>(null);
  const [dragProductIndex, setDragProductIndex] = useState<number | null>(null);
  /** Danh sách lệnh SX thô (API) — nguồn tính cột "SL lệnh SX" theo từng dòng đơn. */
  const [lenhSxRows, setLenhSxRows] = useState<unknown[]>([]);

  const loadLenhSxRows = async () => {
    try {
      const res = await fetch('/api/lenh-sx');
      const data = await res.json().catch(() => ({}));
      const rows = (data as { productionOrders?: unknown }).productionOrders;
      setLenhSxRows(Array.isArray(rows) ? rows : []);
    } catch {
      setLenhSxRows([]);
    }
  };

  /** Map tổng SL đã lập lệnh theo (mã đơn, SP) — tra O(1)/dòng, memo theo danh sách lệnh. */
  const allocatedQtyMap = useMemo(() => buildAllocatedQtyMap(lenhSxRows), [lenhSxRows]);

  /** Trả về danh sách vừa tải, hoặc null nếu tải lỗi. */
  const loadOrders = async (): Promise<OrderRow[] | null> => {
    setIsLoadingOrders(true);
    setOrdersError('');

    try {
      const params = new URLSearchParams();
      params.set('includeDeleted', '1');
      params.set('all', '1');
      params.set('productionLock', '1');
      const res = await fetch(`/api/don-hang${params.size ? `?${params}` : ''}`);
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Không thể tải đơn hàng từ Supabase.');
      }

      const nextOrders = normalizeOrders(data);
      setOrders(nextOrders);
      return nextOrders;
    } catch (error: any) {
      setOrders([]);
      setOrdersError(error.message || 'Không thể tải đơn hàng từ Supabase.');
      return null;
    } finally {
      setIsLoadingOrders(false);
    }
  };

  const toggleShowDeleted = () => {
    const next = !showDeleted;
    setShowDeleted(next);
    setSearchText('');
    setSelectedType('all');
    void loadOrders();
  };

  /**
   * Danh sách `/don-hang` hiện cả đơn đã xóa mềm (bôi xám); thùng rác chỉ hiện đơn đã xóa.
   * Danh sách đơn cắt lẻ vẫn ẩn đơn đã xóa.
   */
  const visibleOrders = useMemo(
    () => orders.filter(order =>
      (showDeleted ? order.isDeleted : !cutOrdersOnly || !order.isDeleted) &&
      (!cutOrdersOnly || isRetailCutOrderType(order.orderType)) &&
      !(isProductionManager && isRetailCutOrderType(order.orderType) && !canView('retail-cut-orders'))
    ),
    [orders, showDeleted, cutOrdersOnly, isProductionManager, canView]
  );

  useEffect(() => {
    loadOrders();
    void loadLenhSxRows();
  }, []);

  useEffect(() => {
    if (formMode) void loadLenhSxRows();
  }, [formMode]);

  useEffect(() => {
    if (!formMode) return;

    let cancelled = false;
    const cached = orderLookupCache.current.get(lookupKey);
    setLookupError('');
    if (cached) {
      setStaffOptions(cached.staff);
      setCustomerOptions(cached.customers);
      setProductOptions(cached.products);
      setProductConversions(cached.conversions);
      setIsLoadingLookups(false);
      if (Date.now() - cached.loadedAt < ORDER_LOOKUP_CACHE_TTL_MS) {
        return () => { cancelled = true; };
      }
    } else {
      setIsLoadingLookups(true);
    }

    const loadLookups = async () => {
      setLookupError('');

      try {
        const [staffRes, customerRes, productRes] = await Promise.all([
          fetch('/api/nhan-su?format=groups&scope=all'),
          fetch('/api/khach-hang'),
          fetch(orderProductLookupUrl(lookupRegion))
        ]);

        const staffData = await staffRes.json().catch(() => ({}));
        const customerData = await customerRes.json().catch(() => ({}));
        const productData = await productRes.json().catch(() => ({}));

        if (!staffRes.ok) {
          throw new Error(staffData.error || 'Không thể tải nhân sự.');
        }
        if (!customerRes.ok) {
          throw new Error(customerData.error || 'Không thể tải khách hàng.');
        }
        if (!productRes.ok) {
          throw new Error(productData.error || 'Không thể tải hàng hóa.');
        }
        const conversions = useNorthCutCatalog
          ? northCutOrderConversions(productData)
          : regionalOrderConversions(productData).map(withResolvedSheetKg);
        const nextStaff = normalizeDaNangBusinessStaffOptions(staffData);
        const nextCustomers = normalizeCustomerOptions(customerData);
        const nextProducts = normalizeOrderProducts(productData);

        if (!cancelled) {
          setStaffOptions(nextStaff);
          setCustomerOptions(nextCustomers);
          setProductOptions(nextProducts);
          setProductConversions(conversions);
          orderLookupCache.current.set(lookupKey, {
            staff: nextStaff,
            customers: nextCustomers,
            products: nextProducts,
            conversions,
            loadedAt: Date.now()
          });
          while (orderLookupCache.current.size > 3) {
            const oldestKey = orderLookupCache.current.keys().next().value;
            if (oldestKey === undefined) break;
            orderLookupCache.current.delete(oldestKey);
          }
        }
      } catch (error: any) {
        if (!cancelled) {
          if (!cached) {
            setStaffOptions([]);
            setCustomerOptions([]);
            setProductOptions([]);
            setProductConversions([]);
          }
          setLookupError(error.message || 'Không thể tải dữ liệu tham chiếu.');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingLookups(false);
        }
      }
    };

    loadLookups();

    return () => {
      cancelled = true;
    };
  }, [formMode, lookupKey, lookupRegion, useNorthCutCatalog]);

  /** Đồng bộ lại danh mục SP + bảng quy đổi ngay trong form thêm/sửa.
   * Chỉ setProductOptions/setProductConversions — KHÔNG đụng orderForm nên
   * các dòng đã chọn giữ nguyên định mức (shouldRecalculateConversion=false
   * vẫn hiện số đã lưu). Chọn lại SP ở dòng đó sẽ tính theo quy đổi mới. */
  const reloadProductLookups = async () => {
    if (isSyncingProducts) return;
    const requestedKey = lookupKey;
    setIsSyncingProducts(true);
    setProductSyncMessage('');
    try {
      const productRes = await fetch(orderProductLookupUrl(lookupRegion));
      const productData = await productRes.json().catch(() => ({}));
      if (!productRes.ok) {
        throw new Error((productData as any).error || 'Không thể tải hàng hóa.');
      }
      const conversions = useNorthCutCatalog
        ? northCutOrderConversions(productData)
        : regionalOrderConversions(productData).map(withResolvedSheetKg);
      const nextOptions = normalizeOrderProducts(productData);
      if (lookupKeyRef.current !== requestedKey) return;
      orderLookupCache.current.set(requestedKey, {
        staff: staffOptions,
        customers: customerOptions,
        products: nextOptions,
        conversions,
        loadedAt: Date.now()
      });
      setProductOptions(nextOptions);
      setProductConversions(conversions);
      setProductSyncMessage(`Đã đồng bộ ${nextOptions.length} sản phẩm.`);
    } catch (error: any) {
      setLookupError(error.message || 'Không thể đồng bộ sản phẩm.');
    } finally {
      setIsSyncingProducts(false);
    }
  };

  useEffect(() => {
    if (!formMode) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [formMode]);

  const openAddForm = () => {
    if (!canCreate) return;
    setFormError('');
    setActionMessage('');
    setProductSyncMessage('');
    setEditingId(null);
    setOrderForm({
      ...emptyOrderForm(),
      orderCode: generateNextOrderCode(orders.map(order => order.orderCode))
    });
    setFormMode('add');
    setSelectedProductLineKey(null);
    setDragProductIndex(null);
  };

  /** Giữ chữ ký cũ của các ô form; bàn giao ĐH dùng mock riêng, không khoanh form thật. */
  const wrapGuide = (_target: string, children: React.ReactNode, _className = '') => children;

  /**
   * Đơn miền nam lưu trước đây tự gắn màng mặc định SUN PC. Mở để sửa: sản phẩm không có màng trong danh mục
   * thì bỏ màng này khỏi ô Màng và tên sản xuất (không đổi nếu sản phẩm thật sự có màng).
   */
  const stripLegacyDefaultMang = (form: OrderFormState): OrderFormState => {
    if (!isSouthOrderType(form.orderType)) return form;
    return {
      ...form,
      productLines: form.productLines.map(line => {
        if (String(line.mang || '').replace(/\s+/g, '').toUpperCase() !== 'SUNPC') return line;
        const product = resolveOrderLineProduct(productOptions, line);
        if (!product || product.mang || extractMang(product.productionName)) return line;
        return {
          ...line,
          mang: '',
          productionName: line.productionName ? replaceMangInName(line.productionName, '', line.mang) : line.productionName
        };
      }).map(line => {
        // Màng đã quản lý ở ô riêng: ô Tên sản xuất giữ tên gốc (không kèm màng ghép lúc lưu).
        const mang = String(line.mang || '').trim();
        if (!mang || !line.productionName) return line;
        const product = resolveOrderLineProduct(productOptions, line);
        if (!product || extractMang(product.productionName)) return line;
        return { ...line, productionName: replaceMangInName(line.productionName, '', mang) };
      })
    };
  };

  const openEditForm = (order: OrderRow) => {
    if (!canEdit || order.productionLocked) return;
    setFormError('');
    setActionMessage('');
    setProductSyncMessage('');
    setViewingOrder(null);
    setEditingId(order.id);
    setOrderForm(stripLegacyDefaultMang(orderToForm(order)));
    setFormMode('edit');
    setSelectedProductLineKey(null);
    setDragProductIndex(null);
  };

  const openProductionDraft = async (order: OrderRow) => {
    if (!canEdit && !isAdmin) return;
    try {
      const response = await fetch(`/api/don-hang/${order.id}/production-draft`, { headers: soTronAuthHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      const [draftOrder] = normalizeOrders(data);
      if (!draftOrder) throw new Error('Không đọc được bản nháp đơn hàng.');
      setFormError('');
      setActionMessage('');
      setProductSyncMessage('');
      setViewingOrder(null);
      setEditingId(order.id);
      setOrderForm(stripLegacyDefaultMang(orderToForm(draftOrder)));
      setProductionDraft({ revision: data.revision ?? null, baseUpdatedAt: data.baseUpdatedAt ?? null });
      setFormMode('edit');
      setSelectedProductLineKey(null);
      setDragProductIndex(null);
    } catch (error) {
      showAppToast(error instanceof Error ? error.message : 'Không mở được bản nháp.');
    }
  };

  const approveProductionDraft = async () => {
    if (!isAdmin || !editingId || !productionDraft?.revision) return;
    if (!window.confirm('Duyệt bản nháp đã lưu và cập nhật đơn hàng cùng các lệnh SX liên kết?')) return;
    setIsSavingOrder(true);
    setFormError('');
    try {
      const response = await fetch(`/api/don-hang/${editingId}/production-draft/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...soTronAuthHeaders() },
        body: JSON.stringify({ revision: productionDraft.revision })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      closeForm();
      showAppToast('Đã duyệt bản nháp và cập nhật lệnh SX.');
      await loadOrders();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Không duyệt được bản nháp.');
    } finally {
      setIsSavingOrder(false);
    }
  };

  /** Mã sản xuất hiện trên form: đơn mới (hoặc đơn đổi loại/ngày) là số dự kiến theo danh sách đang tải. */
  const formProductionCode = useMemo(
    () => (formMode
      ? previewProductionCode(orders, {
        id: editingId || '',
        orderCode: orderForm.orderCode.trim(),
        orderType: orderForm.orderType,
        createdAt: orderForm.createdAt
      })
      : ''),
    [formMode, orders, editingId, orderForm.orderCode, orderForm.orderType, orderForm.createdAt]
  );
  const isFormProductionCodeExpected = Boolean(formProductionCode) &&
    (formMode === 'add' || orders.find(order => order.id === editingId)?.maSx !== formProductionCode);
  const formProductionCodeText = isLoadingOrders
    ? 'Đang tải…'
    : ordersError
      ? 'Chưa tải được'
      : formProductionCode || 'Không có';

  const closeForm = () => {
    productPreparation.current += 1;
    setProductCreation(null);
    setFormMode(null);
    setProductionDraft(null);
    setEditingId(null);
    setFormError('');
    setProductSyncMessage('');
    setSelectedProductLineKey(null);
    setDragProductIndex(null);
  };

  const unitSuggestions = useMemo(() => {
    const fromProducts = productOptions.map(product => product.unit).filter(Boolean);
    const fromOrders = orders
      .flatMap(order => getOrderProductLines(order).map(line => line.unit))
      .filter(unit => unit && unit !== '-');
    return [...new Set([...fromProducts, ...fromOrders, ...readUnitSuggestions()])].sort((a, b) =>
      a.localeCompare(b, 'vi')
    );
  }, [orders, productOptions]);

  /** Mọi tên sản xuất của đúng mã AMIS (không lọc thêm theo Tên SP để không sót variant). */
  const getProductionNameOptions = (productCode: string, productionName = '') => {
    const scopedOptions = filterOrderProductsByRegion(
      productOptions,
      resolveOrderRegion(orderForm.orderType, orderForm.khu_vuc)
    );
    const list = listProductionNamesByCode(scopedOptions, productCode, productionName);
    const trimmed = productionName.trim();
    if (trimmed && !list.includes(trimmed)) {
      return [trimmed, ...list];
    }
    return list;
  };

  const pickProductionName = (key: string, productionName: string) => {
    const scopedOptions = filterOrderProductsByRegion(
      productOptions,
      resolveOrderRegion(orderForm.orderType, orderForm.khu_vuc)
    );
    setOrderForm(prev => {
      const isSouthOrder = isSouthOrderType(prev.orderType);
      return {
        ...prev,
        productLines: prev.productLines.map(line => {
          if (line.key !== key) return line;
          const nextLine = { ...line, productionName, shouldRecalculateConversion: true };
          const picked = productionName.trim();
          if (!picked) {
            // Re-resolve from the visible identity. Do not fall back to the old ID:
            // clearing/changing the production name must also clear stale conversion data.
            const match = resolveOrderLineProduct(scopedOptions, { ...nextLine, productId: '' });
            return match
              ? {
                  ...nextLine,
                  productId: match.id,
                  // Production name is optional. Clearing it must not replace the
                  // AMIS code/name already visible on the order line.
                  productCode: nextLine.productCode,
                  productName: nextLine.productName || match.name,
                  productionName: ''
                }
              : { ...nextLine, productId: '' };
          }
          // Tìm đúng dòng danh mục theo (mã + tên sản xuất) để lưu đúng sản phẩm,
          // kể cả khi tên SX thuộc variant Tên SP khác với dòng đang hiển thị.
          const match: OrderProductOption | null = matchOrderProductByCodeAndProductionName(
            scopedOptions,
            line.productCode,
            productionName,
            line.productId,
            line.productName
          );
          if (!match) {
            return { ...nextLine, productId: '' };
          }

          const baseUpdated: OrderProductFormLine = {
            ...nextLine,
            productId: match.id,
            mien: match.mien || '',
            // Lấy mã chuẩn của đúng dòng danh mục (chữa luôn mã cũ đã đổi trên dòng đơn).
            productCode: match.code || nextLine.productCode,
            productName: match.name || nextLine.productName,
            productionName: match.productionName
          };

          if (!isSouthOrder) {
            // SP có màng thì tự fill; không có thì để trống để tự nhập.
            // Dài m chuẩn của SP (danh mục, fallback bảng quy đổi); không có thì giữ số đang nhập.
            const conversion = productConversions.find(item => item.sanPhamId === match.id);
            const rawDaiM = match.doDaiM ? String(match.doDaiM).replace(/m\s*$/iu, '').trim() : '';
            const autoDaiM = rawDaiM || (conversion?.khoTamDaiM ? String(conversion.khoTamDaiM) : '') || line.daiM;
            const rawKho = match.doDayM ? String(match.doDayM).replace(/m\s*$/iu, '').trim() : '';
            const autoKho = rawKho || (conversion?.khoTamRongM ? String(conversion.khoTamRongM) : '') || line.kho;
            const rawDoLiDm = hasZemInName(match?.productionName, match?.name, match?.code) ? '' : orderDoLiDmLiNumber(match.doLiDm, match.productionName);
            return {
              ...baseUpdated,
              mang: match.mang || extractMang(match.productionName) || '',
              daiM: orderDuplicateDecimalText(autoDaiM || ''),
              kho: orderDuplicateDecimalText(autoKho || ''),
              doLiDm: orderDuplicateDecimalText(rawDoLiDm || line.doLiDm || ''),
              // Đổi SP/Dài tự fill → tính lại Tổng KG, không giữ số cũ.
              tongKg: '',
              dinhMucKg: '',
              manualTongKg: false
            };
          }

          // Đối với đơn hàng miền nam, tự động fill các cột phía sau nếu có:
          const conversion = productConversions.find(item => item.sanPhamId === match.id);
          // Ưu tiên field tem/mauTem riêng trên danh mục SP; fallback parse từ ten_san_xuat (dữ liệu cũ)
          const catalogTemVal = match.tem || '';
          const catalogMauTemVal = match.mauTem || '';
          const parsedTem = !catalogTemVal
            ? parseSouthTemFromProductionName(match.productionName)
            : { tem: '', mauTem: '', danTem2Dau: false };
          const autoTemVal = catalogTemVal || parsedTem.tem || line.tem || '';
          const autoMauTemVal = catalogMauTemVal || parsedTem.mauTem || line.mauTem || '';
          const extractedMang = match.mang || extractMang(match.productionName);

          const autoMang = extractedMang || line.mang || '';
          const autoUnit = match.unit || line.unit || 'Tấm';

          // SP chưa có quy đổi/thông số danh mục: suy Dài, Khổ, Độ li ĐM từ tên sản xuất.
          const inferred = inferSpecsFromProductionName(match.productionName, match.group);
          const rawDaiM = match.doDaiM ? String(match.doDaiM).replace(/m\s*$/iu, '').trim() : '';
          const autoDaiM = rawDaiM || (conversion?.khoTamDaiM ? String(conversion.khoTamDaiM) : '') || inferred.daiM || line.daiM;

          const rawKho = match.doDayM ? String(match.doDayM).replace(/m\s*$/iu, '').trim() : '';
          const autoKho = rawKho || (conversion?.khoTamRongM ? String(conversion.khoTamRongM) : '') || inferred.kho || line.kho;

          const rawDoLiDm = hasZemInName(match?.productionName, match?.name, match?.code) ? '' : orderDoLiDmLiNumber(match.doLiDm, match.productionName) || inferred.doLiDm;
          const autoDoLiDm = rawDoLiDm || line.doLiDm;

          // Độ dài tấm tiêu chuẩn theo sản phẩm chọn (không theo Dài m đang nhập).
          const autoDoDaiTamTieuChuan = (conversion?.khoTamDaiM ? String(conversion.khoTamDaiM) : '')
            || rawDaiM
            || inferred.daiM
            || line.doDaiTamTieuChuan;

          const autoDinhMucTieuChuanKg = (conversion?.trongLuongKgTam ? String(conversion.trongLuongKgTam) : '')
            || (match.totalWeight ? String(match.totalWeight) : '')
            || line.dinhMucTieuChuanKg;

          return {
            ...baseUpdated,
            mang: autoMang,
            unit: autoUnit,
            daiM: orderDuplicateDecimalText(autoDaiM || ''),
            kho: orderDuplicateDecimalText(autoKho || ''),
            doLiDm: orderDuplicateDecimalText(autoDoLiDm || ''),
            doDaiTamTieuChuan: orderDuplicateDecimalText(autoDoDaiTamTieuChuan || ''),
            dinhMucTieuChuanKg: orderDuplicateDecimalText(autoDinhMucTieuChuanKg || ''),
            tongKg: '',
            dinhMucKg: '',
            manualTongKg: false,
            tem: autoTemVal,
            mauTem: autoMauTemVal,
            danTem2Dau: (catalogTemVal || parsedTem.tem) ? parsedTem.danTem2Dau : (line.danTem2Dau ?? false)
          };
        })
      };
    });
  };

  /** Ô Tên sản xuất: hiện 2 dòng chữ, dropdown mở lên, mục đang chọn viền vàng. */
  const renderProductionNameSelect = (line: OrderProductFormLine) => {
    const catalogProduct = resolveOrderLineProduct(productOptions, line);
    const selectedRegion = catalogProduct?.mien || line.mien || line.sourceProduct?.mien || '';
    const showRegionTag = (orderForm.orderType === PRODUCTION_ORDER_TYPE || isCustomSpecOrderType(orderForm.orderType))
      && (selectedRegion === 'Miền Nam' || selectedRegion === 'Miền Bắc');
    const regionTag = selectedRegion === 'Miền Nam' ? 'MN' : selectedRegion === 'Miền Bắc' ? 'MB' : '';
    return (
    <div className="relative min-w-0">
    <SearchableSelect
      value={line.productionName}
      title={formatOrderWaveProductionName(line.productionName) || undefined}
      onChange={productionName => pickProductionName(line.key, productionName)}
      options={getProductionNameOptions(line.productCode, line.productionName)}
      placeholder={line.productCode.trim() ? 'Chọn tên sản xuất' : 'Chọn mã AMIS trước'}
      isLoading={isLoadingLookups}
      disabled={!line.productCode.trim()}
      skipUnchangedBlurCommit
      openUpward
      multiline
      showAllWhenQueryMatchesSelection
      maxResults={ORDER_AMIS_SEARCH_MAX_RESULTS}
      selectedOptionClassName="bg-yellow-50 font-black text-yellow-800 ring-2 ring-inset ring-yellow-400"
      renderOptionLabel={item => {
        const optionName = String(item);
        const optionProducts = productOptions.filter(product =>
          product.code.trim().toLocaleLowerCase('vi') === line.productCode.trim().toLocaleLowerCase('vi')
          && catalogMatchesProductionName(product, optionName)
        );
        const selectedProduct = findOrderProductById(productOptions, line.productId);
        const optionProduct = optionProducts.find(product => product.id === selectedProduct?.id)
          || optionProducts.find(product => product.mien === line.mien)
          || optionProducts[0];
        const optionRegion = optionProduct?.mien || selectedRegion;
        const optionTag = (orderForm.orderType === PRODUCTION_ORDER_TYPE || isCustomSpecOrderType(orderForm.orderType))
          ? optionRegion === 'Miền Nam' ? 'MN' : optionRegion === 'Miền Bắc' ? 'MB' : ''
          : '';
        return (
        <span>
          {formatOrderWaveProductionName(optionName)}
          {optionTag ? <strong className="ml-1 font-black text-red-600">{optionTag}</strong> : null}
        </span>
        );
      }}
      inputClassName={`${orderFieldClass} h-auto min-h-[3.25rem] items-start py-1.5 ${showRegionTag ? 'pr-14' : ''}`}
      selectedTextClassName="line-clamp-2 whitespace-normal break-words text-left leading-snug"
      getLabel={item => formatOrderWaveProductionName(String(item))}
      getSearchText={item => String(item)}
      getValue={item => String(item)}
      allowEmpty
    />
      {showRegionTag && line.productionName.trim() ? (
        <strong className="pointer-events-none absolute right-3 top-2 font-black text-red-600" aria-label={`Sản phẩm ${regionTag === 'MN' ? 'miền Nam' : 'miền Bắc'}`}>{regionTag}</strong>
      ) : null}
    </div>
    );
  };

  const handlePrintOrder = async (order: OrderRow) => {
    setPendingPrint(false);
    setPrintOrder(order);
    setPendingPrint(true);
  };

  useEffect(() => {
    if (!pendingPrint || !printOrder) return;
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
  }, [pendingPrint, printOrder]);

  useEffect(() => {
    const handleAfterPrint = () => {
      setPendingPrint(false);
      setPrintOrder(null);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const updateProductLine = (key: string, patch: Partial<OrderProductFormLine>) => {
    setOrderForm(prev => ({
      ...prev,
      productLines: prev.productLines.map(line => (line.key === key ? { ...line, ...patch } : line))
    }));
  };

  /**
   * Đơn miền nam: khi đổi Dài / Khổ rộng / Độ li ĐM thì tính lại Định mức tiêu chuẩn (kg) từ chuẩn danh mục:
   *   ĐM tiêu chuẩn = kg tấm chuẩn × (Khổ nhập ÷ Khổ chuẩn) × (Độ li ĐM nhập ÷ Độ li ĐM chuẩn)
   * Độ dài tấm tiêu chuẩn = độ dài chuẩn của sản phẩm (không theo Dài nhập) → KG/1m = ĐM tiêu chuẩn ÷ độ dài chuẩn;
   * Tổng KG = KG/1m × Dài × SL.
   * Tên có ZEM không dùng hệ số độ li. Thiếu chuẩn danh mục thì không đổi gì.
   */
  const recomputeSouthStandard = (line: OrderProductFormLine): Partial<OrderProductFormLine> | null => {
    const product = resolveOrderLineProduct(productOptions, line)
      ?? findOrderProductById(productOptions, line.productId);
    if (!product) return null;
    const conversion = productConversions.find(item => item.sanPhamId === product.id);
    const stripM = (value: unknown) => String(value ?? '').replace(/m\s*$/iu, '').trim();
    const stdKg = Number(conversion?.trongLuongKgTam || product.totalWeight || 0);
    const stdLen = Number(conversion?.khoTamDaiM || parsePercentInput(stripM(product.doDaiM)) || 0);
    if (!(stdKg > 0) || !(stdLen > 0)) return null;
    const stdKho = stripM(product.doDayM) || String(conversion?.khoTamRongM || conversion?.khoCuonRongM || '');
    const khoScale = southKhoScale(line.kho, stdKho) ?? 1;
    const liScale = hasZemInName(line.productionName, line.productName, line.productCode)
      ? 1
      : (doLiDmWeightScale(line.doLiDm, catalogWeightLi(product)) ?? 1);
    // Độ dài tấm tiêu chuẩn giữ theo sản phẩm; ĐM tiêu chuẩn = kg tấm chuẩn × hệ số khổ × hệ số độ li (cắt 4 số lẻ).
    // Tổng KG tự nhân thêm Dài m qua KG/1m = ĐM tiêu chuẩn ÷ độ dài tấm tiêu chuẩn.
    const nextDm = truncateTo4Decimals(stdKg * khoScale * liScale);
    if (!(nextDm > 0)) return null;
    return {
      dinhMucTieuChuanKg: orderDuplicateDecimalText(String(nextDm)),
      doDaiTamTieuChuan: orderDuplicateDecimalText(String(stdLen))
    };
  };

  const updateConversionProductLine = (key: string, patch: Partial<OrderProductFormLine>) => {
    const weightKeys: Array<keyof OrderProductFormLine> = [
      'slBac', 'slTrung', 'slNam', 'quantity', 'daiM', 'kho', 'doLiDm', 'unit',
      'dinhMucKg', 'doDaiTamTieuChuan', 'dinhMucTieuChuanKg'
    ];
    setOrderForm(prev => ({
      ...prev,
      productLines: prev.productLines.map(line => {
        if (line.key !== key) return line;
        // Số "nhập tay" chỉ đọc từ dữ liệu đã lưu (chưa gõ trong phiên này) thì tính lại khi đổi SL/Dài/ĐM...
        const resetSavedManual = Boolean(line.manualFromSaved) &&
          patch.manualTongKg === undefined &&
          weightKeys.some(weightKey => weightKey in patch);
        // Đơn miền nam đã có Định mức tiêu chuẩn: đổi Dài / Khổ / Độ li ĐM → tính lại Định mức tiêu chuẩn.
        const recomputeStandard =
          isSouthOrderType(prev.orderType) &&
          ('daiM' in patch || 'kho' in patch || 'doLiDm' in patch) &&
          !('dinhMucTieuChuanKg' in patch) &&
          parseSouthDinhMucKg(line.dinhMucTieuChuanKg) !== null
            ? recomputeSouthStandard({ ...line, ...patch })
            : null;
        return {
          ...line,
          ...patch,
          ...(recomputeStandard || {}),
          ...(resetSavedManual ? { manualTongKg: false, tongKg: '', manualFromSaved: false } : {}),
          shouldRecalculateConversion: true
        };
      })
    }));
  };

  const applyOrderScopeChange = (orderType: string, region: OrderRegion) => {
    setOrderForm(prev => {
      const changed = prev.orderType !== orderType || resolveOrderRegion(prev.orderType, prev.khu_vuc) !== region;
      return {
        ...prev,
        ...(formMode === 'add' && prev.orderType !== orderType
          ? { orderCode: generateNextOrderCode(orders.map(order => order.orderCode), isRetailCutOrderType(orderType) ? 'DHCL' : 'DH') }
          : {}),
        khu_vuc: region,
        orderType,
        productLines: changed
          ? prev.productLines.map(line => ({ ...line, shouldRecalculateConversion: true }))
          : prev.productLines
      };
    });
  };

  const requestOrderScopeChange = (orderType: string, region: OrderRegion, label: string) => {
    if (orderForm.orderType === orderType && resolveOrderRegion(orderForm.orderType, orderForm.khu_vuc) === region) return;
    const hasSelectedProducts = orderForm.productLines.some(line =>
      Boolean(line.productId || line.productCode || line.productName || line.productionName)
    );
    if (!hasSelectedProducts) {
      applyOrderScopeChange(orderType, region);
      return;
    }
    setPendingOrderScopeChange({ orderType, region, label });
  };

  const changeOrderRegion = (regionValue: string) => {
    const region = resolveOrderRegion('', regionValue);
    const nextType = resolveOrderTypeFromRegion(region, orderForm.orderType, canSeeProductionOrder);
    if (!nextType) {
      setFormError('Bạn chưa có quyền tạo Đơn sản xuất cho Miền: Tất cả.');
      return;
    }
    setFormError('');
    requestOrderScopeChange(nextType, region, 'Miền');
  };

  const changeOrderType = (orderType: string) => {
    const selectedType = normalizeOrderType(orderType);
    if (!selectedType) return;
    const region = resolveOrderRegion(selectedType, orderForm.khu_vuc);
    const nextType = resolveOrderTypeFromRegion(region, selectedType, canSeeProductionOrder);
    if (!nextType) return;
    setFormError('');
    requestOrderScopeChange(nextType, region, 'loại đơn');
  };

  const moveProductLine = (from: number, to: number) => {
    setOrderForm(prev => ({
      ...prev,
      productLines: reorderList(prev.productLines, from, to)
    }));
  };

  const duplicateProductLineBelow = (index: number) => {
    const source = orderForm.productLines[index];
    if (!source) return;
    const comma = (value: string | number | undefined) => orderDuplicateDecimalText(String(value ?? ''));
    const duplicated: OrderProductFormLine = {
      ...source,
      key: `order-product-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      // Sản phẩm mới: không copy ghi chú và SL lệnh SX (chưa sản xuất, ghi chú khác).
      sourceProduct: source.sourceProduct
        ? { ...source.sourceProduct, ghi_chu: undefined, note: undefined, sl_sx: undefined }
        : undefined,
      savedStt: undefined,
      note: '',
      conversionResults: source.conversionResults?.map(result => ({ ...result })),
      quantity: comma(source.quantity),
      slBac: comma(source.slBac),
      slTrung: comma(source.slTrung),
      slNam: comma(source.slNam),
      daiM: comma(source.daiM),
      mang: source.mang !== undefined ? String(source.mang) : '',
      doLi: comma(source.doLi),
      doLiDm: comma(source.doLiDm),
      dinhMucKg: comma(source.dinhMucKg),
      doDaiTamTieuChuan: comma(source.doDaiTamTieuChuan),
      dinhMucTieuChuanKg: comma(source.dinhMucTieuChuanKg),
      tongKg: comma(source.tongKg),
      kg1Sp: comma(source.kg1Sp),
      m2: comma(source.m2),
      mDai: comma(source.mDai),
      tlCuon: comma(source.tlCuon),
      tlTam: comma(source.tlTam),
      quyCachMDai: comma(source.quyCachMDai)
    };
    setOrderForm(prev => {
      const next = [...prev.productLines];
      next.splice(index + 1, 0, duplicated);
      return { ...prev, productLines: next };
    });
    setSelectedProductLineKey(duplicated.key);
  };

  const removeProductLine = (key: string) => {
    setOrderForm(prev => ({
      ...prev,
      productLines: prev.productLines.filter(item => item.key !== key)
    }));
    setSelectedProductLineKey(current => (current === key ? null : current));
  };

  const handleProductDragStart = (event: React.DragEvent<HTMLDivElement>, index: number) => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(index));
    setDragProductIndex(index);
  };

  const handleProductDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  };

  const handleProductDrop = (index: number) => {
    if (dragProductIndex === null) return;
    moveProductLine(dragProductIndex, index);
    setDragProductIndex(null);
  };

  const pickOrderProduct = (key: string, productId: string) => {
    const match = findOrderProductById(productOptions, productId);
    const parsedTem = match && !match.tem ? parseSouthTemFromProductionName(match.productionName) : null;
    const isSouthProductionProduct = orderForm.orderType === PRODUCTION_ORDER_TYPE && match?.mien === 'Miền Nam';
    const productCode = match?.code || '';
    updateConversionProductLine(key, {
      productId,
      productCode,
      mien: match?.mien || '',
      productName: match?.name || '',
      productionName: match?.productionName || '',
      ...(isSouthProductionProduct ? {
        tem: match?.tem || parsedTem?.tem || '',
        mauTem: match?.mauTem || parsedTem?.mauTem || '',
        danTem2Dau: Boolean(parsedTem?.danTem2Dau)
      } : {}),
      // Không giữ quy cách của sản phẩm trước khi chọn mã mới trên đơn thường.
      kho: '',
      daiM: '',
      note: match?.productNote || '',
      // SP có màng (field riêng hoặc trong tên) thì tự fill; không có thì để trống để tự nhập.
      mang: match ? (match.mang || extractMang(match.productionName) || '') : '',
      unit: allowedOrderUnits(match)[0] || match?.unit || '',
      kg1Sp: '',
      tlTam: '',
      tlCuon: '',
      tongKg: '',
      manualTongKg: false
    });
  };

  const pickCutOrderProduct = (key: string, productId: string) => {
    const match = findOrderProductById(productOptions, productId);
    const isSouthOrder = isSouthOrderType(orderForm.orderType);
    const conversion = productId ? productConversions.find(item => item.sanPhamId === productId) : undefined;
    // Ưu tiên field tem/mauTem riêng trên danh mục SP; fallback parse từ ten_san_xuat (dữ liệu cũ)
    const catalogTem = match?.tem || '';
    const catalogMauTem = match?.mauTem || '';
    const parsedTem = match && !catalogTem
      ? parseSouthTemFromProductionName(match.productionName)
      : null;
    const autoTem = catalogTem || parsedTem?.tem || '';
    const autoMauTem = catalogMauTem || parsedTem?.mauTem || '';
    // SP có màng (field riêng hoặc trong tên) thì tự fill; không có thì để trống (không mặc định SUN PC),
    // các loại đơn khác để trống để tự nhập.
    const extractedMang = match ? (match.mang || extractMang(match.productionName)) : '';

    const inferred = isSouthOrder && match
      ? inferSpecsFromProductionName(match.productionName, match.group)
      : { daiM: '', kho: '', doLiDm: '' };
    const rawDaiM = match?.doDaiM ? String(match.doDaiM).replace(/m\s*$/iu, '').trim() : '';
    const autoDaiM = rawDaiM || (conversion?.khoTamDaiM ? String(conversion.khoTamDaiM) : '') || inferred.daiM;

    const rawKho = String(match?.doDayM || '').replace(/m\s*$/iu, '').trim();
    const autoKho = rawKho || (conversion?.khoTamRongM ? String(conversion.khoTamRongM) : '') || inferred.kho;

    const autoDoLiDm = hasZemInName(match?.productionName, match?.name, match?.code) ? '' : orderDoLiDmLiNumber(match?.doLiDm, match?.productionName) || inferred.doLiDm;

    const autoDoDaiTamTieuChuan = (conversion?.khoTamDaiM ? String(conversion.khoTamDaiM) : '') || rawDaiM || inferred.daiM;
    const autoDinhMucTieuChuanKg = (conversion?.trongLuongKgTam ? String(conversion.trongLuongKgTam) : '') || (match?.totalWeight ? String(match.totalWeight) : '');

    updateConversionProductLine(key, {
      productId,
      productCode: match?.code || '',
      productName: match?.name || '',
      productionName: match?.productionName || '',
      note: match?.productNote || '',
      unit: 'Tấm',
      kg1Sp: '',
      tlTam: '',
      tlCuon: '',
      doLi: match?.doLi || '',
      mang: extractedMang,
      // Dài m chuẩn của SP (danh mục, fallback bảng quy đổi) — tự fill cho cả
      // đơn theo quy cách / cắt lẻ / miền nam, người dùng sửa lại mét cắt khi cần.
      daiM: orderDuplicateDecimalText(autoDaiM || ''),
      kho: orderDuplicateDecimalText(autoKho || ''),
      doLiDm: orderDuplicateDecimalText(autoDoLiDm || ''),
      tongKg: '',
      dinhMucKg: '',
      manualTongKg: false,
      tem: autoTem,
      mauTem: autoMauTem,
      danTem2Dau: Boolean(parsedTem?.danTem2Dau),
      ...(isSouthOrder ? {
        mang: extractedMang,
        doDaiTamTieuChuan: orderDuplicateDecimalText(autoDoDaiTamTieuChuan || ''),
        dinhMucTieuChuanKg: orderDuplicateDecimalText(autoDinhMucTieuChuanKg || ''),
        tem: autoTem,
        mauTem: autoMauTem,
        danTem2Dau: Boolean(parsedTem?.danTem2Dau)
      } : {})
    });
  };

  const buildSouthBulkLine = (
    product: OrderProductOption,
    quantity: number,
    temColor: string,
    twoEnds: boolean,
    unit: SouthBulkUnit
  ): OrderProductFormLine => {
    const conversion = getOrderConversionLookupIndex(productConversions).get(product.id);
    const parsedTem = parseSouthTemFromProductionName(product.productionName);
    const inferred = inferSpecsFromProductionName(product.productionName, product.group);
    const rawLength = String(product.doDaiM || '').replace(/m\s*$/iu, '').trim();
    const rawWidth = String(product.doDayM || '').replace(/m\s*$/iu, '').trim();
    const length = rawLength || (conversion?.khoTamDaiM ? String(conversion.khoTamDaiM) : '') || inferred.daiM;
    const width = rawWidth || (conversion?.khoTamRongM ? String(conversion.khoTamRongM) : '') || inferred.kho;
    const tem = product.tem || parsedTem.tem || '';
    const catalogTemColor = product.mauTem || parsedTem.mauTem || '';
    const line = newOrderProductFormLine();
    return {
      ...line,
      productId: product.id,
      productCode: product.code,
      productName: product.name,
      productionName: product.productionName,
      note: product.productNote || '',
      unit,
      quantity: String(quantity),
      slBac: '',
      slTrung: '',
      slNam: String(quantity),
      doLi: product.doLi || '',
      doLiDm: hasZemInName(product.productionName, product.name, product.code)
        ? ''
        : orderDoLiDmLiNumber(product.doLiDm, product.productionName) || inferred.doLiDm,
      daiM: orderDuplicateDecimalText(length),
      kho: orderDuplicateDecimalText(width),
      mang: product.mang || extractMang(product.productionName) || '',
      tem,
      mauTem: temColor || catalogTemColor,
      danTem2Dau: twoEnds,
      doDaiTamTieuChuan: orderDuplicateDecimalText(String(conversion?.khoTamDaiM || length)),
      dinhMucTieuChuanKg: orderDuplicateDecimalText(String(conversion?.trongLuongKgTam || product.totalWeight || '')),
      tongKg: '',
      dinhMucKg: '',
      manualTongKg: false,
      shouldRecalculateConversion: true
    };
  };

  const getSouthBulkPreview = (
    product: OrderProductOption,
    quantity: number,
    temColor: string,
    twoEnds: boolean,
    unit: SouthBulkUnit
  ): SouthBulkProductPreview => {
    const cacheKey = JSON.stringify([product.id, quantity, temColor, twoEnds, unit, orderForm.orderType, orderForm.createdAt]);
    const cachedPreview = southBulkPreviewCache.current.get(cacheKey);
    if (cachedPreview) return cachedPreview;
    const line = buildSouthBulkLine(product, quantity, temColor, twoEnds, unit);
    const payload = orderProductLinesToPayload(
      [line], productOptions, orderForm.orderType, productConversions, orderForm.createdAt
    )[0] as Record<string, unknown> | undefined;
    const rawTotalWeight = payload?.tong_kg;
    const totalWeight = rawTotalWeight === null || rawTotalWeight === undefined || rawTotalWeight === ''
      ? Number.NaN
      : Number(rawTotalWeight);
    const preview = {
      productionName: String(payload?.ten_san_xuat || product.productionName),
      unitWeight: quantity > 0 && Number.isFinite(totalWeight) ? totalWeight / quantity : null,
      totalWeight: Number.isFinite(totalWeight) ? totalWeight : null
    };
    if (southBulkPreviewCache.current.size >= 1500) {
      const oldestKey = southBulkPreviewCache.current.keys().next().value;
      if (oldestKey !== undefined) southBulkPreviewCache.current.delete(oldestKey);
    }
    southBulkPreviewCache.current.set(cacheKey, preview);
    return preview;
  };

  const addSouthBulkProducts = (
    items: Array<{ product: OrderProductOption; quantity: number; temColor: string; twoEnds: boolean; unit: SouthBulkUnit }>
  ) => {
    const newLines = items.map(item => buildSouthBulkLine(item.product, item.quantity, item.temColor, item.twoEnds, item.unit));
    setOrderForm(previous => {
      const existingLines = previous.productLines.filter(line =>
        line.productId || line.productCode.trim() || line.productName.trim() || line.productionName.trim()
      );
      return { ...previous, productLines: [...existingLines, ...newLines] };
    });
    setSelectedProductLineKey(newLines[0]?.key || null);
    setShowBulkSouthProducts(false);
  };

  const openCreateProduct = async (lineKey: string, selectedSource?: OrderProductOption) => {
    if (!canCreateProduct || isPreparingProduct) return;
    const originalLine = orderForm.productLines.find(item => item.key === lineKey);
    const match = selectedSource || (originalLine && (findOrderProductById(productOptions, originalLine.productId) || resolveOrderLineProduct(productOptions, originalLine)));
    if (!originalLine || !match) { setFormError('Vui lòng chọn dòng có sản phẩm trước khi thêm sản phẩm biến thể.'); return; }
    setSelectedProductLineKey(lineKey);
    setIsPreparingProduct(true); setFormError('');
    const preparation = ++productPreparation.current;
    try {
      const source = await fetchProductSnapshot(match.id);
      if (preparation !== productPreparation.current) return;
      if (source.conversions.length > 1) throw new Error('Sản phẩm gốc có nhiều bộ quy đổi ngoài cấu trúc hiện tại. Vui lòng kiểm tra danh mục trước khi tạo biến thể.');
      const line = selectedSource ? {
        ...originalLine,
        productId: match.id, productCode: match.code, productName: match.name, productionName: match.productionName,
        unit: match.unit, kho: match.doDayM, daiM: match.doDaiM, doLi: match.doLi || '',
        doLiDm: orderDoLiDmLiNumber(match.doLiDm), mang: match.mang || '',
        tem: '', mauTem: '', danTem2Dau: false, dinhMucKg: '',
        sourceProduct: undefined, shouldRecalculateConversion: true
      } : originalLine;
      const options = normalizeOrderProducts([{
        id: source.product.id, ma_sp: source.product.code, ma_amis: source.product.amisCode, ma_amis_cu: source.product.amisOldCode,
        mien: match.mien,
        ten_sp: source.product.name, ten_san_xuat: source.product.productionName,
         nhom_vthh: source.product.group, don_vi: source.product.unit,
        do_dai_m: source.product.doDaiM, kho_rong: source.product.doDayM, do_li_dm: source.product.doLiDm,
        do_li: source.product.doLi, mang: source.product.mang
      }]);
      const projected = orderProductLinesToPayload([line], [...options, ...productOptions.filter(item => item.id !== match.id)], orderForm.orderType, useNorthCutCatalog ? productConversions : source.conversions, orderForm.createdAt)[0] as Record<string, unknown> | undefined;
      const fromVariantSource = source.product.code.startsWith('VAR-');
      const southProductAmis = isSouthOrderType(orderForm.orderType)
        ? buildSouthOrderProductAmis({
            baseMaAmis: fromVariantSource ? source.product.amisOldCode || source.product.amisCode : source.product.amisCode,
            nhomVthh: source.product.group,
            tenSanXuat: line.productionName || source.product.productionName,
            tem: line.tem,
            cutWidthM: line.kho || source.product.doDayM,
            cutLengthM: line.daiM || source.product.doDaiM
          })
        : '';
      const projectedName = String(projected?.ten_san_xuat || projected?.ten_san_xuat || source.product.productionName || '');
      // Modal thêm SP: tên SX/tên ghép không mang Dán Tem / Màu tem / 2 Đầu của dòng đơn.
      const createProductName = appendSouthTemToProductionName(projectedName, '', '', false);
      setProductCreation({ source, line: { ...line },
        projection: { code: southProductAmis || String(projected?.ma_amis || source.product.amisCode), name: source.product.name, productionName: createProductName },
        specs: { width: line.kho || source.product.doDayM || '', length: line.daiM || source.product.doDaiM || '',
          doLi: line.doLi || source.product.doLi || '',
          doLiDm: line.doLiDm || source.product.doLiDm || '',
          mang: line.mang ?? source.product.mang ?? '',
          tem: line.tem || '', mauTem: line.mauTem || '', danTem2Dau: Boolean(line.danTem2Dau), kgPerSheet: line.dinhMucKg || '' }
      });
    } catch (error: any) {
      if (selectedSource) throw error;
      setFormError(error.message || 'Không thể tải sản phẩm gốc.');
    }
    finally { setIsPreparingProduct(false); }
  };

  const projectNewProductCode = (form: ProductFormState) => {
    if (!productCreation) return form.amisCode;
    const base = productCreation.source.product;
    const length = Number(String(form.doDaiM).replace(/m$/iu, '').replace(',', '.'));
    const width = Number(String(form.doDayM).replace(/m$/iu, '').replace(',', '.'));
    const isSouthOrder = isSouthOrderType(orderForm.orderType);
    const isSongForm = classifyProductPxGroup(form.group) === 'song';
    const fromVariant = base.code.startsWith('VAR-');
    const baseAmis = fromVariant ? base.amisOldCode || base.amisCode : base.amisCode;
    if (isSouthOrder) {
      // Đơn miền nam, tạo SP: Đặc đổi độ li theo tem. Sóng và Rỗng không đổi độ li theo tem.
      return buildSouthOrderProductAmis({
        baseMaAmis: baseAmis,
        nhomVthh: form.group,
        tenSanXuat: form.productionName || base.productionName,
        tem: productCreation.specs.tem ? form.doLi : '',
        cutWidthM: form.doDayM,
        cutLengthM: form.doDaiM
      });
    }
    const builder = isRetailCutOrderType(orderForm.orderType) ? buildCutAmisCodeFull : buildMaAmisMoi;
    const baseLength = Number(String(base.doDaiM).replace(/m$/iu, '').replace(',', '.'));
    const baseWidth = Number(String(base.doDayM).replace(/m$/iu, '').replace(',', '.'));
    const lengthChanged = length > 0 && (fromVariant || length !== baseLength);
    const widthChanged = width > 0 && !isSongForm && (fromVariant || width !== baseWidth);
    const isDacProductForm = classifyProductPxGroup(form.group) === 'dac';
    return builder({ baseMaAmis: baseAmis, nhomVthh: form.group,
      cutLengthM: lengthChanged ? length : undefined,
      cutWidthM: isSongForm ? undefined : (widthChanged ? width : undefined),
      doLi: form.doLi !== base.doLi || isDacProductForm ? form.doLi : undefined,
      doLiDm: form.doLiDm,
      mang: form.mang, hangPhe: form.hangPhe,
      tem: productCreation.specs.tem ? form.doLi : undefined, mauTem: productCreation.specs.mauTem,
      danTem2Dau: productCreation.specs.danTem2Dau,
      tenSanXuat: form.productionName || base.productionName,
      ngayCat: orderForm.createdAt
    });
  };

  const useCreatedProduct = (saved: ProductSnapshot) => {
    if (!productCreation) return;
    const product = saved.product;
    const option = normalizeOrderProducts([{
      id: product.id, ma_sp: product.code, ma_amis: product.amisCode, ma_amis_cu: product.amisOldCode, ten_sp: product.name,
      ten_san_xuat: product.productionName,  nhom_vthh: product.group,
      don_vi: product.unit, do_dai_m: product.doDaiM, kho_rong: product.doDayM,
      do_li_dm: product.doLiDm, do_li: product.doLi, mang: product.mang, tong_trong_luong: product.totalWeight
    }])[0];
    if (!option) { setFormError('Không thể chọn sản phẩm đã lưu do thiếu mã AMIS.'); return; }
    const tem = parseSouthTemFromProductionName(product.productionName || '');
    const conversion = saved.conversions[0];
    setProductOptions(prev => [option, ...prev.filter(item => item.id !== product.id)]);
    setProductConversions(prev => [...saved.conversions, ...prev.filter(item => item.sanPhamId !== product.id)]);
    setOrderForm(prev => ({ ...prev, productLines: prev.productLines.map(line => line.key !== productCreation.line.key ? line : {
      ...line, productId: product.id, productCode: product.amisCode, productName: product.name,
      productionName: product.productionName || '',
      unit: allowedOrderUnits(option).includes(line.unit) ? line.unit : product.unit,
      daiM: String(conversion?.khoTamDaiM || product.doDaiM || ''), kho: String(conversion?.khoTamRongM || product.doDayM || ''),
      doLi: product.doLi || '', doLiDm: orderDoLiDmLiNumber(product.doLiDm), mang: product.mang || '',
      tem: tem?.tem || '', mauTem: tem?.mauTem || '', danTem2Dau: Boolean(tem?.danTem2Dau),
      dinhMucKg: '', doDaiTamTieuChuan: String(conversion?.khoTamDaiM || ''), dinhMucTieuChuanKg: String(conversion?.trongLuongKgTam || ''),
      sourceProduct: undefined, manualFromSaved: false, shouldRecalculateConversion: true,
      manualTongKg: Boolean(line.manualTongKg && !line.manualFromSaved),
      tongKg: line.manualTongKg && !line.manualFromSaved ? line.tongKg : '',
      kg1Sp: '', tlTam: '', tlCuon: '', m2: '', mDai: '', conversionResults: undefined, conversionSource: ''
    }) }));
    setProductCreation(null);
    showAppToast('Đã chọn sản phẩm và quy đổi đã lưu vào dòng đơn hàng.');
  };

  const handleSaveOrder = async () => {
    if (!orderForm.staffName.trim()) {
      setFormError('Vui lòng chọn nhân viên.');
      return;
    }
    const scopeError = orderScopeValidationError(
      orderForm.orderType,
      resolveOrderRegion(orderForm.orderType, orderForm.khu_vuc)
    );
    if (scopeError) { setFormError(scopeError); return; }
    if (!orderForm.orderCode.trim()) {
      setFormError('Vui lòng nhập mã đơn hàng.');
      return;
    }
    if (formMode === 'add' && isRetailCutOrderType(orderForm.orderType) && !/^DHCL\d+$/i.test(orderForm.orderCode.trim())) {
      setFormError('Đơn cắt lẻ mới cần mã bắt đầu bằng DHCL, ví dụ DHCL001.');
      return;
    }
    if (!orderForm.createdAt.trim()) {
      setFormError('Vui lòng chọn ngày tạo.');
      return;
    }
    const isSouthOrder = isSouthOrderType(orderForm.orderType);
    const isCutLikeOrder = isCutOrderType(orderForm.orderType) || isSouthOrder;
    const isRegionOrder = isCutLikeOrder || orderForm.orderType === PRODUCTION_ORDER_TYPE || orderForm.orderType === SALE_ORDER_TYPE;
    const activeProductLines = orderForm.productLines.filter(line => line.productCode.trim() || line.productName.trim());
    if (isSouthOrder) {
      for (const line of activeProductLines) {
        const nam = readOptionalRegionQty(line.slNam);
        if (nam === null || nam <= 0) {
          setFormError(`Nhập số lượng Nam cho sản phẩm ${line.productCode || line.productName}.`);
          return;
        }
      }
    } else if (isRegionOrder) {
      for (const line of activeProductLines) {
        if (positiveRegionTotal(line.slBac, line.slTrung, line.slNam) === null) {
          setFormError(`Nhập số lượng Bắc, Trung hoặc Nam cho sản phẩm ${line.productCode || line.productName}. Ít nhất một ô phải có số lượng.`);
          return;
        }
      }
    }
    for (const line of activeProductLines) {
      if (!line.manualTongKg || isSouthOrder) continue;
      const enteredKg = parsePercentInput(String(line.tongKg ?? ''));
      if (!Number.isFinite(enteredKg) || enteredKg <= 0) {
        setFormError(`KG khách hàng nhập phải lớn hơn 0 cho sản phẩm ${line.productCode || line.productName}.`);
        return;
      }
    }
    if (isCutLikeOrder && !isSouthOrder) {
      for (const line of activeProductLines) {
        if (String(line.dinhMucKg ?? '').trim() === '') continue;
        if (parseSouthDinhMucKg(line.dinhMucKg) === null) {
          setFormError(`Định mức KG phải lớn hơn 0 cho sản phẩm ${line.productCode || line.productName}.`);
          return;
        }
      }
    }
    // Chặn dòng lai mã-vs-tên (vụ DH015: mã 2.1m đi với tên SX sót khổ 1.22m).
    // Mã có khổ *Wm nhưng Tên SX không chứa khổ đó → tên sót của variant cũ, lưu sẽ ra ten_san_xuat sai.
    // Đơn cắt lẻ được hạ khổ / đổi dài nên tên SX khác khổ mã là hợp lệ → bỏ qua kiểm tra.
    for (const [lineIndex, line] of activeProductLines.entries()) {
      const productionName = line.productionName.trim();
      if (!productionName) {
        setFormError(`Dòng ${lineIndex + 1}: Vui lòng chọn Tên sản xuất trước khi lưu.`);
        return;
      }
      if (isCutLikeOrder) continue;
      const mismatch = detectOrderLineWidthMismatch(line.productCode.trim(), productionName);
      if (mismatch) {
        const nameWidths = mismatch.nameWidthsM.map(value => `${value}m`).join(', ');
        setFormError(
          `Dòng ${lineIndex + 1} (${line.productCode.trim() || line.productName.trim()}): ` +
          `Tên sản xuất đang ghi khổ ${nameWidths} nhưng mã hàng khổ ${mismatch.codeWidthM}m. ` +
          `Hãy chọn lại Tên sản xuất đúng với mã rồi lưu.`
        );
        return;
      }
    }
    const products = orderProductLinesToPayload(activeProductLines, productOptions, orderForm.orderType, productConversions, orderForm.createdAt);
    if (products.length === 0) {
      setFormError('Vui lòng thêm ít nhất một sản phẩm.');
      return;
    }
    for (const product of products) {
      if (!product.ma_sp && !product.ten_sp) {
        setFormError('Mỗi dòng sản phẩm cần có mã SP hoặc tên SP.');
        return;
      }
      if (isCutLikeOrder && (!product.dai_m || product.dai_m <= 0)) {
        setFormError(`Dài (m) phải lớn hơn 0 cho sản phẩm ${product.ma_sp || product.ten_sp}.`);
        return;
      }
      if (!product.so_luong || product.so_luong <= 0) {
        setFormError(`Số lượng phải lớn hơn 0 cho sản phẩm ${product.ma_sp || product.ten_sp}.`);
        return;
      }
    }

    const productsWithConversion: any[] = [];
    if (isCutLikeOrder) {
      productsWithConversion.push(...products);
    } else {
      for (let batchStart = 0; batchStart < products.length; batchStart += ORDER_SAVE_BATCH_SIZE) {
       const batchEnd = Math.min(batchStart + ORDER_SAVE_BATCH_SIZE, products.length);
       for (let productIndex = batchStart; productIndex < batchEnd; productIndex += 1) {
        const product = products[productIndex];
        if (activeProductLines[productIndex]?.shouldRecalculateConversion === false) {
          productsWithConversion.push(product);
          continue;
        }

        const option = findOrderProductById(productOptions, product.san_pham_id || '');
        const targetSpId = String(product.san_pham_id || option?.id || '').trim();
        const conversion = targetSpId ? productConversions.find(item => item.sanPhamId === targetSpId) : undefined;
        const qty = product.so_luong ?? 0;
        const sourceLine = activeProductLines[productIndex];
        const parsedManualKg = sourceLine?.manualTongKg
          ? parsePercentInput(String(sourceLine.tongKg ?? ''))
          : Number.NaN;
        // Tổng KG lưu tối đa 4 số sau dấu phẩy (cắt số, không làm tròn).
        const manualTotalKg = Number.isFinite(parsedManualKg) && parsedManualKg > 0 ? truncateTo4Decimals(parsedManualKg) : null;

        let kgVal: number | null = null;
        let m2Val: number | null = null;
        let mDaiVal: number | null = null;

        if (conversion && qty > 0) {
          if (manualTotalKg !== null) {
            kgVal = manualTotalKg;
            m2Val = convertProductQuantity(manualTotalKg, 'kg', 'm2', conversion);
            mDaiVal = convertProductQuantity(manualTotalKg, 'kg', 'm', conversion);
          } else {
            kgVal = convertProductQuantity(qty, product.don_vi, 'kg', conversion);
            m2Val = convertProductQuantity(qty, product.don_vi, 'm2', conversion);
            mDaiVal = convertProductQuantity(qty, product.don_vi, 'm', conversion);
          }
        }

        if (manualTotalKg !== null) kgVal = manualTotalKg;

        // Trọng lượng: giữ 4 chữ số sau dấu phẩy bằng cách cắt số (không làm tròn).
        if (kgVal !== null && Number.isFinite(kgVal)) kgVal = truncateTo4Decimals(kgVal);

        const normUnit = product.don_vi.trim().toLowerCase();
        if (kgVal === null && (normUnit === 'kg' || normUnit === 'kilogram')) kgVal = truncateTo4Decimals(qty);
        if (m2Val === null && (normUnit === 'm2' || normUnit === 'm 2' || normUnit === 'mét vuông')) m2Val = qty;
        if (mDaiVal === null && (normUnit === 'm' || normUnit === 'm dài' || normUnit === 'mét')) mDaiVal = qty;

        // Trọng lượng (kg): giữ 4 chữ số sau dấu phẩy bằng cách cắt số (không làm tròn).
        if (kgVal !== null && Number.isFinite(kgVal)) kgVal = truncateTo4Decimals(kgVal);
        // roundVal (2 số lẻ) áp cho M2 / M dài (không phải trọng lượng).
        const roundVal = (v: number | null) => (v !== null && Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null);
        const rKg = kgVal !== null && Number.isFinite(kgVal) && kgVal > 0 ? kgVal : null;
        const rM2 = roundVal(m2Val);
        const rMDai = roundVal(mDaiVal);
        const manualKgPerUnit = manualTotalKg !== null && qty > 0 ? truncateTo4Decimals(manualTotalKg / qty) : null;
        // TL cuộn chỉ áp cho ĐVT Cuộn. Dòng Tấm không dùng TL cuộn (tránh nhân nhầm kg/cuộn × số tấm).
        const rTlCuon = manualKgPerUnit !== null && isCuonProduct(product.don_vi)
          ? manualKgPerUnit
          : isCuonProduct(product.don_vi) && conversion?.trongLuongKgCuon
            ? truncateTo4Decimals(conversion.trongLuongKgCuon)
            : null;
        const rTlTam = manualKgPerUnit !== null && isTamProduct(product.don_vi)
          ? manualKgPerUnit
          : conversion?.trongLuongKgTam
            ? truncateTo4Decimals(conversion.trongLuongKgTam)
            : null;

        const results: Array<{ don_vi: string; gia_tri: number }> = [];
        if (rKg !== null && rKg > 0) results.push({ don_vi: 'kg', gia_tri: rKg });
        if (rM2 !== null && rM2 > 0) results.push({ don_vi: 'm2', gia_tri: rM2 });
        if (rMDai !== null && rMDai > 0) results.push({ don_vi: 'm dài', gia_tri: rMDai });

        const {
          dien_tich_m2,
          chieu_dai_m,
          trong_luong,
          trong_luong_kg,
          trong_luong_kg_tam,
          trong_luong_kg_cuon,
          kg_cuon,
          quy_cach,
          ...cleanProduct
        } = product as any;

        let quyCachMDai = cleanProduct.quy_cach_m_dai;
        if (quyCachMDai === undefined) {
          const d = Number(cleanProduct.dai_m);
          if (Number.isFinite(d) && d > 0) {
            quyCachMDai = d;
          } else if (typeof quy_cach === 'string') {
            const m = quy_cach.match(/(\d+(?:[.,]\d+)?)/);
            if (m) quyCachMDai = Number(m[1].replace(',', '.'));
          }
        }
        if (quyCachMDai !== undefined && Number.isFinite(quyCachMDai) && quyCachMDai > 0) {
          cleanProduct.quy_cach_m_dai = quyCachMDai;
        }

        // Dòng Tấm: không giữ TL cuộn (kể cả giá trị cũ trong dữ liệu dòng).
        const isTamLine = isTamProduct(String(cleanProduct.don_vi || ''));
        if (isTamLine) delete cleanProduct.tl_cuon;
        let finalTlCuon: number | null = isTamLine ? null : (rTlCuon ?? cleanProduct.tl_cuon);
        const spId = String(cleanProduct.san_pham_id || '').trim();
        if (!finalTlCuon && spId && !isTamLine) {
          const matchedConv = productConversions.find(item => item.sanPhamId === spId);
          if (matchedConv?.trongLuongKgCuon) {
            finalTlCuon = truncateTo4Decimals(matchedConv.trongLuongKgCuon);
          }
        }

        const finalTlTam = rTlTam ?? cleanProduct.tl_tam;
        if (cleanProduct.kg_1_sp && (cleanProduct.kg_1_sp === finalTlTam || cleanProduct.kg_1_sp === finalTlCuon)) {
          delete cleanProduct.kg_1_sp;
        }

        productsWithConversion.push({
          ...cleanProduct,
          ...(rM2 !== null && rM2 > 0 ? { m2: rM2 } : {}),
          ...(rMDai !== null && rMDai > 0 ? { m_dai: rMDai } : {}),
          ...(rKg !== null && rKg > 0 ? { tong_kg: rKg } : {}),
          ...(finalTlCuon !== null && finalTlCuon > 0 ? { tl_cuon: finalTlCuon } : {}),
          ...(finalTlTam !== null && finalTlTam > 0 ? { tl_tam: finalTlTam } : {}),
          ...(manualTotalKg !== null ? { nguon_quy_doi: CUSTOMER_ENTERED_KG_SOURCE } : {}),
          ...(results.length > 0 ? { ket_qua_quy_doi: results } : {})
        });
       }
       if (batchEnd < products.length) await yieldToBrowser();
      }
    }

    // Tổng KG bắt buộc cho mọi dòng, mọi loại đơn: không cho tạo/cập nhật đơn khi để trống Tổng KG.
    // (Tổng KG nhập tay / Định mức / TL danh mục tự tính ra Tổng KG đều được.)
    // Kiểm tra trên dữ liệu cuối (bao cả dòng cũ mở sửa mà không chạm tới).
    // Đơn miền nam: SP chưa có quy đổi vẫn được lưu với Tổng KG = 0 (bổ sung sau).
    const missingTotalKg = isSouthOrder ? undefined : productsWithConversion.find((item: any) => {
      if (Number(item?.tong_kg) > 0) return false;
      const results = Array.isArray(item?.ket_qua_quy_doi) ? item.ket_qua_quy_doi : [];
      return !results.some((result: any) => result && String(result.don_vi || '') === 'kg' && Number(result.gia_tri) > 0);
    });
    if (missingTotalKg) {
      setFormError(`Nhập Tổng KG cho sản phẩm ${missingTotalKg.ma_sp || missingTotalKg.ten_sp} (hoặc bổ sung TL/tấm – TL/cuộn trong danh mục).`);
      return;
    }

    const payload = {
      orderCode: orderForm.orderCode.trim(),
      orderType: orderForm.orderType,
      khu_vuc: resolveOrderRegion(orderForm.orderType, orderForm.khu_vuc),
      staffName: orderForm.staffName,
      customer: orderForm.multipleCustomers ? '' : orderForm.customer.trim(),
      products: withNormalizedProductStt(productsWithConversion.map(product => ({
        ...product,
        nhieu_khach_hang: orderForm.multipleCustomers || undefined,
        khach_hang: orderForm.multipleCustomers ? product.khach_hang : undefined,
        khach_hang_id: orderForm.multipleCustomers ? product.khach_hang_id : undefined,
        customer: undefined,
        customerId: undefined
      }))),
      note: orderForm.note,
      status: orderForm.status,
      createdAt: orderForm.createdAt,
      deliveryDate: orderForm.deliveryDate
    };

    setIsSavingOrder(true);
    setFormError('');

    try {
      const isEdit = formMode === 'edit' && editingId;
      if (isEdit && productionDraft) {
        const response = await fetch(`/api/don-hang/${editingId}/production-draft`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', ...soTronAuthHeaders() },
          body: JSON.stringify({ order: payload, ...productionDraft })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        closeForm();
        showAppToast('Đã lưu bản nháp chờ Admin duyệt.');
        await loadOrders();
        return;
      }
      const res = await fetch(isEdit ? `/api/don-hang/${editingId}` : '/api/don-hang', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || (isEdit ? 'Không thể cập nhật đơn hàng.' : 'Không thể thêm đơn hàng mới.'));
      }

      const requestedOrderCode = String(data.requestedOrderCode || payload.orderCode || '').trim();
      const savedOrderCode = String(data.savedOrderCode || data.order?.ma_don_hang || '').trim();
      if (isEdit) showAppToast('Đã cập nhật đơn hàng.');

      orderForm.productLines.forEach(line => {
        if (line.unit.trim()) saveUnitSuggestion(line.unit.trim());
      });

      if (!isEdit) closeForm();
      setActionMessage(isEdit ? 'Đã cập nhật đơn hàng.' : 'Đã thêm đơn hàng mới.');
      const nextOrders = await loadOrders();
      if (!isEdit) {
        const orderCode = savedOrderCode || requestedOrderCode;
        const createdId = String(data.order?.id ?? '');
        setCreatedOrderNotice({
          orderCode,
          maSx: nextOrders?.find(order => (createdId ? order.id === createdId : order.orderCode === orderCode))?.maSx || '',
          takenOrderCode: requestedOrderCode && requestedOrderCode !== orderCode ? requestedOrderCode : '',
          listLoaded: nextOrders !== null
        });
      }
    } catch (error: any) {
      setFormError(error.message || 'Không thể lưu đơn hàng.');
    } finally {
      setIsSavingOrder(false);
    }
  };

  const handleDeleteOrder = async (order: OrderRow, hard = false) => {
    if (order.productionLocked) return;
    if (!order.id) {
      setOrdersError('Không tìm thấy ID để xóa.');
      return;
    }

    if (hard) {
      if (!window.confirm(`Xóa VĨNH VIỄN đơn "${order.orderCode || order.productCode}"? Dữ liệu sẽ mất hoàn toàn, không thể khôi phục.`)) return;
    } else if (!window.confirm(`Bạn có chắc muốn xóa đơn "${order.orderCode || order.productCode}"?\n\nDữ liệu được giữ lại (xóa mềm) và có thể khôi phục từ mục "Đơn đã xóa".`)) return;

    setDeletingOrderId(order.id);
    setActionMessage('');

    try {
      const res = await fetch(`/api/don-hang/${order.id}${hard ? '?hard=1' : ''}`, { method: 'DELETE', headers: soTronAuthHeaders() });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || (hard ? 'Không thể xóa vĩnh viễn đơn hàng.' : 'Không thể xóa đơn hàng.'));
      }

      if (viewingOrder?.id === order.id) setViewingOrder(null);
      setActionMessage(hard ? 'Đã xóa vĩnh viễn đơn hàng.' : 'Đã xóa đơn hàng (có thể khôi phục).');
      showAppToast(hard ? 'Đã xóa vĩnh viễn đơn hàng.' : 'Đã xóa đơn hàng (có thể khôi phục).');
      await loadOrders();
    } catch (error: any) {
      setOrdersError(error.message || 'Không thể xóa đơn hàng.');
    } finally {
      setDeletingOrderId(null);
    }
  };

  const handleRestoreOrder = async (order: OrderRow) => {
    if (!order.id) {
      setOrdersError('Không tìm thấy ID để khôi phục.');
      return;
    }

    setRestoringOrderId(order.id);
    setActionMessage('');

    try {
      const res = await fetch(`/api/don-hang/${order.id}/restore`, { method: 'POST', headers: soTronAuthHeaders() });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Không thể khôi phục đơn hàng.');
      }

      setActionMessage(`Đã khôi phục đơn ${order.orderCode || order.productCode}.`);
      showAppToast(`Đã khôi phục đơn ${order.orderCode || order.productCode}.`);
      await loadOrders();
    } catch (error: any) {
      setOrdersError(error.message || 'Không thể khôi phục đơn hàng.');
    } finally {
      setRestoringOrderId(null);
    }
  };

  const orderTypeOptions = useMemo(() => {
    const types = visibleOrders
      .map(order => order.orderType)
      .filter((type): type is string => type !== '-' && type.length > 0);
    return [...new Set(types)].sort((a, b) => String(a).localeCompare(String(b), 'vi'));
  }, [visibleOrders]);
  const normalizedSearch = searchText.trim().toLowerCase();
  const filteredOrders = useMemo(() => {
    return visibleOrders.filter(order => {
      const matchesType = selectedType === 'all' || order.orderType === selectedType;
      const matchesSearch =
        !normalizedSearch ||
        `${order.orderCode} ${order.maSx || ''} ${order.orderType} ${order.status} ${order.staffName} ${order.customer} ${formatOrderProductsSummary(getOrderProductLines(order))} ${order.note} ${getOrderProductLines(order).map(line => `${line.note || ''} ${line.customer || ''}`).join(' ')}`
          .toLowerCase()
          .includes(normalizedSearch);
      const orderIso = orderListDateIso(order);
      const matchesDate =
        (!dateFrom || (orderIso && orderIso >= dateFrom)) &&
        (!dateTo || (orderIso && orderIso <= dateTo));
      return matchesType && matchesSearch && matchesDate;
    }).sort((left, right) => {
      // Đơn đã xóa không có maSx nên so theo thứ tự cấp mã để vẫn nằm đúng chỗ cũ trong danh sách.
      if (!cutOrdersOnly && !showDeleted) {
        const leftHasCode = hasProductionCode(left.orderType);
        const rightHasCode = hasProductionCode(right.orderType);
        if (leftHasCode !== rightHasCode) return leftHasCode ? -1 : 1;
        if (leftHasCode) return compareProductionOrder(right, left);
      }
      const byCode = String(left.orderCode || '').localeCompare(String(right.orderCode || ''), 'vi', {
        numeric: true,
        sensitivity: 'base'
      });
      return -byCode || right.id.localeCompare(left.id, 'vi');
    });
  }, [visibleOrders, normalizedSearch, selectedType, dateFrom, dateTo, cutOrdersOnly, showDeleted]);

  const defaultDates = cutOrdersOnly ? { from: '', to: '' } : defaultOrderListDateRange();
  const hasActiveFilters =
    selectedType !== 'all' ||
    Boolean(searchText) ||
    dateFrom !== defaultDates.from ||
    dateTo !== defaultDates.to;

  const resetFilters = () => {
    const next = cutOrdersOnly ? { from: '', to: '' } : defaultOrderListDateRange();
    setSelectedType('all');
    setSearchText('');
    setDateFrom(next.from);
    setDateTo(next.to);
  };

  /** Đơn đã xóa hiện trong danh sách nhưng không cộng vào số đơn, số khách và tổng SL. */
  const countedOrders = showDeleted ? filteredOrders : filteredOrders.filter(order => !order.isDeleted);
  const deletedInListCount = filteredOrders.length - countedOrders.length;
  const customerCount = new Set(countedOrders.flatMap(order => {
    const lines = getOrderProductLines(order);
    return lines.length ? lines.map(line => line.customer) : [order.customer];
  }).filter(customer => customer && customer !== '-')).size;
  const totalQuantity = countedOrders.reduce((sum, order) => {
    const value = Number(order.quantity);
    return Number.isFinite(value) ? sum + value : sum;
  }, 0);

  const isFormSouthOrder = isSouthOrderType(orderForm.orderType);
  const isFormCutLikeOrder = isCutOrderType(orderForm.orderType) || isFormSouthOrder;
  const isFormProductionOrder = orderForm.orderType === PRODUCTION_ORDER_TYPE;
  // Đơn sản xuất và Đơn bán đều nhập SL theo Bắc / Trung / Nam (lưới cùng layout).
  const isFormRegionQtyOrder = isFormProductionOrder || orderForm.orderType === SALE_ORDER_TYPE;
  const formRegion = resolveOrderRegion(orderForm.orderType, orderForm.khu_vuc);
  const regionProductOptions = useMemo(
    () => filterOrderProductsByRegion(productOptions, formRegion),
    [productOptions, formRegion]
  );
  const productGridClass = formMode === 'add' ? createOrderProductRow1GridClass : isFormSouthOrder
    ? orderMienNamProductGridClass
    : isFormCutLikeOrder
    ? orderSouthProductGridClass
    : isFormRegionQtyOrder
      ? orderProductionProductGridClass
      : orderProductGridClass;
  const customerSelect2Options = useMemo(
    () => ({
      allowClear: true,
      minimumResultsForSearch: 0,
      placeholder: isLoadingLookups ? 'Đang tải khách hàng...' : 'Gõ để tìm khách hàng',
      language: {
        noResults: () => 'Không tìm thấy khách hàng phù hợp.',
        searching: () => 'Đang tìm...'
      }
    }),
    [isLoadingLookups]
  );
  const customerSelect2RefreshKey = `${formMode || ''}::${customerOptions
    .map(customer => customer.id || customer.code || customer.name)
    .join('|')}`;

  /** Ô readonly "SL lệnh SX": tổng SL đã lập lệnh SX cho dòng đơn (tra map memo). */
  const renderAllocatedQtyCell = (value: number, withLabel = false) => {
    const input = (
      <input
        value={formatNumber(value, 3)}
        readOnly
        title="Tổng số lượng đã lập lệnh sản xuất cho dòng này"
        className={`${orderFieldClass} bg-yellow-50 text-right font-black text-yellow-800 ring-2 ring-inset ring-yellow-400`}
        placeholder="0"
      />
    );
    const cell = withLabel ? (
      <OrderLineField label="SL lệnh SX">{input}</OrderLineField>
    ) : (
      <div className="col-span-1 min-w-0">{input}</div>
    );
    return wrapGuide('sl-lenh-sx', cell);
  };

  const renderLineCustomer = (line: OrderProductFormLine) => {
    const customerKey = (option: CustomerOption) => String(option.dbId || option.id || option.code || option.name);
    const selected = customerOptions.find(option => line.customerId
      ? customerKey(option) === line.customerId
      : option.name === line.customer);
    const legacyValue = line.customer && !selected ? `legacy:${line.customer}` : '';
    const options = legacyValue
      ? [{ id: legacyValue, name: line.customer || '', code: '' }, ...customerOptions]
      : customerOptions;
    const customerLabel = (option: CustomerOption) => option.code ? `${option.code} · ${option.name}` : option.name;
    return (
      <OrderLineField label="Khách hàng sản phẩm">
        <SearchableSelect
          value={selected ? customerKey(selected) : legacyValue}
          options={options}
          isLoading={isLoadingLookups}
          onChange={key => {
            if (key && key === legacyValue) return;
            const customer = customerOptions.find(option => customerKey(option) === key);
            updateProductLine(line.key, { customer: customer?.name || '', customerId: customer ? customerKey(customer) : '' });
          }}
          placeholder="Chọn khách hàng (không bắt buộc)"
          searchPlaceholder="Tìm theo tên hoặc mã khách hàng"
          getLabel={option => customerLabel(option as CustomerOption)}
          getValue={option => customerKey(option as CustomerOption)}
          allowCustomValue={false}
          allowEmpty
          comboboxMode
          inputClassName={orderFieldClass}
        />
      </OrderLineField>
    );
  };

  const renderProductLineShell = (
    line: OrderProductFormLine,
    index: number,
    gridTemplateClass: string,
    children: React.ReactNode,
    secondRow?: React.ReactNode,
    secondRowGridClass?: string,
    nameRow?: React.ReactNode,
    mismatched = false,
    lead?: React.ReactNode,
    belowRow?: React.ReactNode
  ) => (
    <OrderProductLineShell
      key={line.key}
      index={index}
      total={orderForm.productLines.length}
      selected={selectedProductLineKey === line.key}
      dragging={dragProductIndex === index}
      mismatched={mismatched}
      gridTemplateClass={gridTemplateClass}
      nameRow={orderForm.multipleCustomers ? <div className="grid min-w-0 gap-2 md:grid-cols-[minmax(0,2fr)_minmax(13rem,1fr)]">
        {nameRow}
        {renderLineCustomer(line)}
      </div> : nameRow}
      secondRow={secondRow}
      secondRowGridClass={secondRowGridClass}
      onSelect={() => setSelectedProductLineKey(current => (current === line.key ? current : line.key))}
      onDelete={() => removeProductLine(line.key)}
      onMoveUp={() => moveProductLine(index, index - 1)}
      onMoveDown={() => moveProductLine(index, index + 1)}
      onDuplicate={() => duplicateProductLineBelow(index)}
      onCreateProduct={canCreateProduct && (formMode === 'add' ? canCreate : canEdit)
        ? () => { void openCreateProduct(line.key); } : undefined}
      createProductDisabled={isPreparingProduct || isSavingOrder || isLoadingLookups || !(line.productId || line.productCode)}
      moveButtonsInStt
      onDragStart={event => handleProductDragStart(event, index)}
      onDragOver={handleProductDragOver}
      onDrop={() => handleProductDrop(index)}
      onDragEnd={() => setDragProductIndex(null)}
      lead={lead}
      belowRow={belowRow}
    >
      {children}
    </OrderProductLineShell>
  );

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white">
      {productCreation && <OrderProductCreateModal source={productCreation.source} projection={productCreation.projection}
        key={productCreation.source.product.id}
        region={formRegion}
        sourceOptions={regionProductOptions}
        onSelectSource={option => openCreateProduct(productCreation.line.key, option)}
        specs={productCreation.specs} projectCode={projectNewProductCode} onClose={() => setProductCreation(null)} onSaved={useCreatedProduct} />}
      {formMode && createPortal(
        <div
          ref={setOrderFormOverlayEl}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-zinc-950/50 p-3 backdrop-blur-sm"
        >
          <div className="flex h-[90dvh] max-h-[90dvh] w-[90vw] max-w-[90vw] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 shrink-0">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">
                  {productionDraft ? 'Sửa nháp đơn hàng' : formMode === 'edit' ? 'Sửa đơn hàng' : 'Thêm đơn hàng mới'}
                </h3>
                <p className="mt-0.5 text-[11px] font-semibold text-rose-600">
                  Lưu ý: bấm Đồng bộ sản phẩm chỉ thêm sản phẩm mới để chọn, không tính lại định mức các sản phẩm đã chọn. Muốn áp dụng định mức mới, chọn lại sản phẩm ở dòng đó.
                </p>
                {productSyncMessage ? (
                  <p className="mt-0.5 text-[11px] font-semibold text-emerald-700">{productSyncMessage}</p>
                ) : null}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => void reloadProductLookups()}
                  disabled={isSyncingProducts || isLoadingLookups}
                  title="Tải lại danh mục sản phẩm vừa thêm ở /san-pham mà không mất dòng đang nhập"
                  className="h-9 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-black text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSyncingProducts ? 'Đang đồng bộ…' : `↻ Đồng bộ SP (${productOptions.length})`}
                </button>
                <button
                  type="button"
                  onClick={closeForm}
                  className="h-9 rounded-lg border border-zinc-200 px-3 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50"
                >
                  Đóng
                </button>
              </div>
            </div>
            {(formError || lookupError) && (
              <div className="mx-4 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold leading-5 text-rose-700">
                {formError || lookupError}
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 px-3 py-2 sm:grid-cols-4 xl:grid-cols-8">
              {/* Header đơn: nhãn nhỏ + ô thấp */}
              {wrapGuide(
                'ma-don',
                <label className="min-w-0">
                  <span className="mb-0.5 block text-[10px] font-black uppercase tracking-wide text-zinc-500">Mã đơn *</span>
                  <input
                    value={orderForm.orderCode}
                    onChange={e => setOrderForm(prev => ({ ...prev, orderCode: e.target.value }))}
                    readOnly={formMode === 'add' || Boolean(productionDraft)}
                    className={`${orderFieldClass} h-9 px-2.5`}
                    placeholder={isRetailCutOrderType(orderForm.orderType) ? 'DHCL001' : 'DH001'}
                    title={formMode === 'add'
                      ? isRetailCutOrderType(orderForm.orderType)
                        ? 'Mã đơn cắt lẻ tự tăng theo thứ tự DHCL001, DHCL002…'
                        : 'Mã đơn hàng tự tăng theo thứ tự DH001, DH002…'
                      : undefined}
                  />
                </label>
              )}
              {wrapGuide(
                'ma-don',
                <label className="min-w-0">
                  <span className="mb-0.5 block text-[10px] font-black uppercase tracking-wide text-zinc-500">
                    Mã sản xuất{isFormProductionCodeExpected ? ' (dự kiến)' : ''}
                  </span>
                  <input
                    value={formProductionCodeText}
                    readOnly
                    tabIndex={-1}
                    className={`${orderFieldClass} h-9 bg-zinc-50 px-2.5`}
                    title={isFormProductionCodeExpected
                      ? 'Số dự kiến, có thể khác khi lưu nếu có người tạo đơn trước hoặc bạn đổi ngày tạo'
                      : formProductionCode
                        ? undefined
                        : 'Chỉ đơn bán, đơn sản xuất và đơn đặt sản xuất theo quy cách của khách có mã sản xuất'}
                  />
                </label>
              )}
              {wrapGuide(
                'ngay',
                <label className="min-w-0">
                  <span className="mb-0.5 block text-[10px] font-black uppercase tracking-wide text-zinc-500">Ngày tạo *</span>
                  <VnCalendarPicker
                    value={orderForm.createdAt}
                    disabled={Boolean(productionDraft)}
                    onChange={createdAt => setOrderForm(prev => ({ ...prev, createdAt }))}
                    compact
                    triggerClassName={`${orderFieldClass} h-9 px-2.5`}
                  />
                </label>
              )}
              {wrapGuide(
                'ngay',
                <label className="min-w-0">
                  <span className="mb-0.5 block text-[10px] font-black uppercase tracking-wide text-zinc-500">Ngày giao</span>
                  <VnCalendarPicker
                    value={orderForm.deliveryDate}
                    onChange={deliveryDate => setOrderForm(prev => ({ ...prev, deliveryDate }))}
                    compact
                    triggerClassName={`${orderFieldClass} h-9 px-2.5`}
                  />
                </label>
              )}
              {wrapGuide(
                'mien-loai',
                <label className="min-w-0">
                  <span className="mb-0.5 block text-[10px] font-black uppercase tracking-wide text-zinc-500">Loại đơn</span>
                  <SearchableSelect
                    value={orderForm.orderType}
                    disabled={Boolean(productionDraft)}
                    onChange={changeOrderType}
                    options={orderTypeOptionsForRegion('', canSeeProductionOrder)}
                    placeholder="Chọn loại đơn"
                    getLabel={item => String(item)}
                    getValue={item => String(item)}
                    allowEmpty={false}
                    comboboxMode
                    inputClassName={`${orderFieldClass} h-9 px-2.5`}
                  />
                </label>
              )}
              {wrapGuide(
                'mien-loai',
                <label className="min-w-0">
                  <span className="mb-0.5 block text-[10px] font-black uppercase tracking-wide text-zinc-500">Miền *</span>
                  <SearchableSelect
                    value={formRegion}
                    disabled={Boolean(productionDraft)}
                    onChange={changeOrderRegion}
                    options={[...ORDER_REGION_OPTIONS]}
                    placeholder="Chọn miền"
                    getLabel={item => String(item)}
                    getValue={item => String(item)}
                    allowEmpty={false}
                    comboboxMode
                    inputClassName={`${orderFieldClass} h-9 px-2.5`}
                  />
                </label>
              )}
              {wrapGuide(
                'trang-thai-nv',
                <label className="min-w-0">
                  <span className="mb-0.5 block text-[10px] font-black uppercase tracking-wide text-zinc-500">Trạng thái</span>
                  <SearchableSelect
                    value={orderForm.status}
                    disabled={Boolean(productionDraft)}
                    onChange={status => setOrderForm(prev => ({ ...prev, status }))}
                    options={[...ORDER_STATUS_OPTIONS]}
                    placeholder="Trạng thái"
                    getLabel={item => String(item)}
                    getValue={item => String(item)}
                    allowEmpty={false}
                    inputClassName={`${orderFieldClass} h-9 px-2.5`}
                  />
                </label>
              )}
              {wrapGuide(
                'trang-thai-nv',
                <label className="min-w-0">
                  <span className="mb-0.5 block text-[10px] font-black uppercase tracking-wide text-zinc-500">Nhân viên *</span>
                  <SearchableSelect
                    value={orderForm.staffName}
                    onChange={staffName => {
                      setOrderForm(prev => ({ ...prev, staffName }));
                      setFormError(current => current === 'Vui lòng chọn nhân viên.' ? '' : current);
                    }}
                    options={staffOptions}
                    placeholder="NV Kinh doanh"
                    isLoading={isLoadingLookups}
                    getValue={item => (item as StaffOption).name}
                    getLabel={item => (item as StaffOption).name}
                    getSearchText={item => {
                      const staff = item as StaffOption;
                      return `${staff.name}`;
                    }}
                    inputClassName={`${orderFieldClass} h-9 px-2.5 font-bold ${formError === 'Vui lòng chọn nhân viên.' ? 'border-red-400 bg-red-50' : ''}`}
                    allowCustomValue={false}
                  />
                </label>
              )}
              {wrapGuide(
                'khach-hang',
                <div className="col-span-2 min-w-0 space-y-1.5 sm:col-span-2 xl:col-span-3">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wide text-zinc-600">Khách hàng</span>
                    <label className={`inline-flex min-h-7 cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-0.5 text-xs font-semibold transition-colors focus-within:ring-2 focus-within:ring-red-500/30 ${
                      orderForm.multipleCustomers
                        ? 'border-red-200 bg-red-50 text-red-800'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                    }`}>
                      <input
                        type="checkbox"
                        checked={orderForm.multipleCustomers}
                        onChange={event => {
                          const multipleCustomers = event.target.checked;
                          setOrderForm(prev => ({ ...prev, multipleCustomers }));
                        }}
                        className="h-3.5 w-3.5 shrink-0 accent-red-600"
                      />
                      Nhiều khách hàng
                    </label>
                  </div>
                  {orderForm.multipleCustomers ? (
                    <p role="status" className="flex min-h-9 items-center rounded-lg border border-red-100 bg-red-50/60 px-2.5 py-1.5 text-xs font-medium text-red-900">
                      Chọn khách hàng ở từng dòng sản phẩm. Có thể để trống.
                    </p>
                  ) : <Select2
                    aria-label="Khách hàng chung của đơn"
                    value={orderForm.customer}
                    disabled={isLoadingLookups}
                    onValueChange={customer => setOrderForm(prev => ({ ...prev, customer }))}
                    select2Options={customerSelect2Options}
                    refreshKey={customerSelect2RefreshKey}
                    dropdownParent={orderFormOverlayEl}
                    className={`${orderFieldClass} h-9 px-2.5`}
                  >
                    <option value="">
                      {isLoadingLookups ? 'Đang tải…' : 'Gõ tìm khách hàng'}
                    </option>
                    {orderForm.customer &&
                    !customerOptions.some(customer => customer.name === orderForm.customer) ? (
                      <option value={orderForm.customer}>{orderForm.customer}</option>
                    ) : null}
                    {customerOptions.map(customer => (
                      <option key={customer.id || customer.code || customer.name} value={customer.name}>
                        {customer.code ? `${customer.code} · ${customer.name}` : customer.name}
                      </option>
                    ))}
                  </Select2>}
                </div>
              )}

              {wrapGuide(
                'ghi-chu',
                <label className="min-w-0 col-span-2 sm:col-span-2 xl:col-span-5">
                  <span className="mb-0.5 block text-[10px] font-black uppercase tracking-wide text-zinc-500">Ghi chú</span>
                  <textarea
                    rows={1}
                    value={orderForm.note}
                    onChange={e => setOrderForm(prev => ({ ...prev, note: e.target.value }))}
                    className={`${orderFieldClass} h-9 min-h-9 resize-y px-2.5 py-1.5 leading-5`}
                    placeholder="Ghi chú đơn hàng"
                  />
                </label>
              )}

              <div className="col-span-2 min-w-0 sm:col-span-4 xl:col-span-8">
              {isFormSouthOrder && <div className="mb-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowBulkSouthProducts(true)}
                  disabled={isLoadingLookups || !bulkSouthProducts.length}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-extrabold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" /> Thêm nhiều sản phẩm
                </button>
              </div>}
              {wrapGuide(
                'dong-sp',
              <div className="max-h-[65vh] overflow-auto">
              <div className={isFormRegionQtyOrder ? ORDER_PRODUCTION_TABLE_MIN_WIDTH : isFormSouthOrder ? ORDER_MIEN_NAM_TABLE_MIN_WIDTH : isFormCutLikeOrder ? ORDER_SOUTH_TABLE_MIN_WIDTH : ORDER_PRODUCT_TABLE_MIN_WIDTH}>
              <RepeatableLinesBlock
                title="Sản phẩm"
                required
                showColumnHeaders={false}
                alwaysShowColumnHeaders={false}
                stickyColumnHeaders={false}
                linesClassName="flex flex-col gap-2"
                gridTemplateClass={productGridClass}
                onAdd={() =>
                  setOrderForm(prev => ({
                    ...prev,
                    productLines: [...prev.productLines, newOrderProductFormLine()]
                  }))
                }
                addButtonClassName="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100"
                columns={[]}
              >
                {isFormCutLikeOrder
                  ? orderForm.productLines.map((line, index) => {
                      const matchedLineProduct = resolveOrderLineProduct(productOptions, line);
                      const mismatched = isOrderLineOutsideRegion(line, matchedLineProduct, formRegion);
                      const lineSanPhamId = String(matchedLineProduct?.id || line.productId || '').trim();
                      const matchedConversion = lineSanPhamId ? productConversions.find(item => item.sanPhamId === lineSanPhamId) : undefined;
                      // Cắt lẻ: SL tổng = Bắc + Trung + Nam. Miền nam chỉ còn Nam.
                      const namQty = readOptionalRegionQty(line.slNam);
                      const cutRegionTotal = isFormSouthOrder
                        ? (namQty !== null && namQty > 0 ? namQty : null)
                        : positiveRegionTotal(line.slBac, line.slTrung, line.slNam);
                      const cutEffectiveQty = cutRegionTotal !== null ? String(cutRegionTotal) : '0';
                      const unitProduct = matchedLineProduct ?? orderUnitProductFromCatalog(productOptions, line);
                      const cutAllowedUnits = allowedOrderUnits(unitProduct);
                      const cutEffectiveUnit = resolveCutOrderLineUnit(unitProduct, line.unit);
                      // Nhựa sóng: khổ cố định theo danh mục — khóa ô Khổ rộng (vẫn lưu `kho` =
                      // khổ chuẩn danh mục vào thông tin; không hiện trong tên ghép / Mã AMIS).
                      const orderLineGroup = matchedLineProduct?.group || String(line.sourceProduct?.nhom_vthh || '');
                      const isSongOrderLine = classifyProductPxGroup(orderLineGroup) === 'song';
                      const inferredOrderLineWidth = inferSpecsFromProductionName(
                        line.productionName || matchedLineProduct?.productionName || '',
                        orderLineGroup
                      ).kho;
                      const catalogOrderLineWidth = matchedLineProduct?.doDayM
                        || (matchedConversion?.khoTamRongM ? String(matchedConversion.khoTamRongM) : '')
                        || inferredOrderLineWidth;
                      const displayedOrderLineWidth = isSongOrderLine
                        ? (catalogOrderLineWidth || line.kho || '')
                        : (line.kho || catalogOrderLineWidth);
                      const temProduct = matchedLineProduct ?? findOrderProductById(productOptions, line.productId);
                      const temProductGroup = temProduct?.group || String(line.sourceProduct?.nhom_vthh || '');
                      const lineHasZem = hasZemInName(line.productionName, line.productName, line.productCode, temProduct?.productionName, temProduct?.code);
                      const temGroup = classifyProductPxGroup(temProductGroup);
                      const hideTemControls = temLiLockedForGroup(temProductGroup)
                        || (isFormSouthOrder && lineHasZem && temGroup !== 'dac');
                      const disableTemSelection = isFormSouthOrder && lineHasZem && temGroup === 'dac';
                      const weightCatalogProduct = matchedLineProduct ?? findOrderProductById(productOptions, line.productId);
                      const cutWeight = line.shouldRecalculateConversion
                        ? calculateCutOrderWeight(line.daiM, cutEffectiveQty, matchedConversion, cutEffectiveUnit, line.productCode, matchedLineProduct?.name || line.productName, isSongOrderLine ? '' : (line.kho || ''), doLiDmWeightScale(line.doLiDm, catalogWeightLi(weightCatalogProduct)))
                        : null;
                      const kgPerStandardMeter = isFormSouthOrder
                        ? southOrderKgPerMeter(
                            line.dinhMucTieuChuanKg,
                            matchedConversion?.trongLuongKgTam ?? weightCatalogProduct?.totalWeight,
                            matchedConversion?.trongLuongKgMDai,
                            line.doDaiTamTieuChuan,
                            matchedConversion?.khoTamDaiM
                          )
                        : null;
                      const southLengthM = parsePercentInput(line.daiM);
                      const southQty = parsePercentInput(cutEffectiveQty);
                      // Có Định mức tiêu chuẩn thì hệ số độ li đã nằm trong số đó. Chưa có thì nhân theo ô Độ li ĐM.
                      const southFormScale = parseSouthDinhMucKg(line.dinhMucTieuChuanKg) === null
                        && !hasZemInName(line.productionName, line.productName, line.productCode)
                        ? (doLiDmWeightScale(line.doLiDm, catalogWeightLi(weightCatalogProduct)) ?? 1)
                        : 1;
                      // Tính TL mỗi sản phẩm ngay cả khi chưa nhập số lượng.
                      const southWeight = isFormSouthOrder
                        ? (kgPerStandardMeter !== null && southLengthM > 0
                            ? southOrderTlAndTotal({
                                kgPerMeter: kgPerStandardMeter,
                                daiM: southLengthM,
                                quantity: southQty > 0 ? southQty : 1,
                                scale: southFormScale,
                                standardKg: line.dinhMucTieuChuanKg,
                                doDaiTamTieuChuan: line.doDaiTamTieuChuan
                              })
                            : southFallbackTlAndTotal(line.dinhMucTieuChuanKg, southQty > 0 ? southQty : 1, southFormScale))
                        : null;
                      const southScaledTotal = southQty > 0 ? southWeight?.total ?? null : null;
                      const southDinhMucTotal = isFormSouthOrder
                        ? southScaledTotal
                        : southDinhMucKgTotal(line.dinhMucKg, cutEffectiveQty);
                      // Số nhập tay luôn ưu tiên hiển thị (kể cả đơn miền nam đã cho sửa Tổng KG).
                      // Dòng cũ chưa chạm (shouldRecalculateConversion=false) vẫn hiện số đã lưu.
                      const displayedCutWeight = !line.shouldRecalculateConversion
                        ? readStoredOrderConversion(line, 'kg')
                        : (line.manualTongKg
                            ? parsePercentInput(String(line.tongKg ?? ''))
                            : (southDinhMucTotal
                                ?? cutWeight?.tongKg ?? null));
                      // Định mức KG/đơn vị tự tính (TL/tấm hoặc TL/cuộn) — tính lại khi đổi Dài/Khổ/Độ li ĐM/ĐVT/SL.
                      const autoDinhMucKg = (() => {
                        const qtyNum = parsePercentInput(cutEffectiveQty);
                        const positive = (n: number) => (Number.isFinite(n) && n > 0 ? n : null);
                        if (line.manualTongKg) {
                          const manualTotal = positive(parsePercentInput(String(line.tongKg ?? '')));
                          return manualTotal !== null && qtyNum > 0 ? truncateTo4Decimals(manualTotal / qtyNum) : null;
                        }
                        if (line.shouldRecalculateConversion) {
                          // TL/đơn vị không phụ thuộc SL → tính với SL = 1 để dòng mới (chưa nhập SL) vẫn tự fill.
                          const perUnit = calculateCutOrderWeight(line.daiM, '1', matchedConversion, cutEffectiveUnit, line.productCode, matchedLineProduct?.name || line.productName, isSongOrderLine ? '' : line.kho || '', doLiDmWeightScale(line.doLiDm, catalogWeightLi(weightCatalogProduct)));
                          return positive(perUnit?.kg1Sp ?? Number.NaN);
                        }
                        return positive(parsePercentInput(String(cutEffectiveUnit === 'Cuộn' ? line.tlCuon || '' : line.tlTam || '')));
                      })();
                      let cutWeightPerSp = autoDinhMucKg;
                      if (!line.shouldRecalculateConversion && displayedCutWeight !== null && cutRegionTotal !== null && cutRegionTotal > 0) {
                        cutWeightPerSp = displayedCutWeight / cutRegionTotal;
                      } else if (line.shouldRecalculateConversion && !line.manualTongKg) {
                        const normPerSp = isFormSouthOrder ? southWeight?.tl : parseSouthDinhMucKg(line.dinhMucKg);
                        cutWeightPerSp = normPerSp ?? autoDinhMucKg;
                      }
                      const destinationLead = isRetailCutOrderType(orderForm.orderType)
                        ? retailCutDestinationLead({
                          daiM: line.daiM,
                          kho: line.kho,
                          doLiDm: line.doLiDm,
                          doLi: line.doLi,
                          quantity: cutRegionTotal !== null ? cutEffectiveQty : '',
                          unit: cutEffectiveUnit
                        })
                        : '';
                      return renderProductLineShell(
                        line,
                        index,
                        orderLineRow1GridClass(formMode === 'add', isSongOrderLine),
                        <>
                          <OrderLineField label="Mã AMIS" required>
                            <SearchableSelect
                              value={line.shouldRecalculateConversion ? (line.productId || line.productCode) : line.productCode}
                              onChange={productId => pickCutOrderProduct(line.key, productId)}
                              options={regionProductOptions}
                              placeholder="Tìm mã AMIS hoặc tên SX (STD08, sóng trắng…)"
                              title="Gõ mã AMIS hoặc một phần tên sản xuất. Nhiều từ khóa cách bởi dấu phẩy = phải khớp tất cả. Chỉ hiện SP đúng miền đơn."
                              isLoading={isLoadingLookups}
                              skipUnchangedBlurCommit
                              maxResults={ORDER_AMIS_SEARCH_MAX_RESULTS}
                              commaSearchMode="and"
                              inputClassName={orderFieldClass}
                              getValue={getOrderAmisValue}
                              getSearchText={getOrderAmisSearchText}
                              getLabel={getOrderAmisLabel}
                              getOptionLabel={getOrderAmisOptionLabel}
                              resolveSelectedItem={resolveOrderAmisSelectedItem}
                            />
                          </OrderLineField>
                          {formMode !== 'add' && <OrderLineField label="Tên sản phẩm">
                            <input
                              value={line.productName}
                              onChange={event => updateProductLine(line.key, { productName: event.target.value })}
                              readOnly={Boolean(matchedLineProduct)}
                              className={`${orderFieldClass} ${matchedLineProduct ? 'bg-zinc-50 text-zinc-800' : 'bg-white'}`}
                            />
                          </OrderLineField>}
                          {!isSongOrderLine && <OrderLineField label="Màng">
                            <input
                              type="text"
                              value={line.mang ?? ''}
                              onChange={event => updateConversionProductLine(line.key, { mang: event.target.value })}
                              className={orderFieldClass}
                              placeholder="SUN PC"
                              title="Màng (tự điền khi sản phẩm có màng; để trống nếu không có, tự đổi trong tên sản xuất)"
                            />
                          </OrderLineField>}
                          <OrderLineField label="Ghi chú">
                            <input
                              value={line.note}
                              onChange={event => updateProductLine(line.key, { note: event.target.value })}
                              className={orderFieldClass}
                              placeholder="Ghi chú"
                            />
                          </OrderLineField>
                        </>,
                        <div className="space-y-2">
                          <div className={`grid items-start gap-2 ${isFormSouthOrder ? 'grid-cols-7' : 'grid-cols-5'}`}>
                            <OrderLineField label="ĐVT">
                          {unitProduct && cutAllowedUnits.length > 1 ? (
                            <select
                              value={cutEffectiveUnit}
                              onChange={e => updateConversionProductLine(line.key, { unit: e.target.value, manualTongKg: false, tongKg: '', dinhMucKg: '' })}
                              className={orderFieldClass}
                              title="ĐVT — SP Đặc/Sóng chọn được Tấm hoặc Cuộn"
                            >
                              {cutAllowedUnits.map(unit => <option key={unit} value={unit}>{unit}</option>)}
                            </select>
                          ) : (
                            <input
                              value={cutEffectiveUnit || 'Tấm'}
                              readOnly
                              className={`${orderFieldClass} bg-zinc-100 text-center font-bold text-zinc-600`}
                            />
                          )}
                            </OrderLineField>
                            <OrderLineField label="Dài (m)" required>
                          <OrderNumberInput
                            value={line.daiM}
                            onChange={e => updateConversionProductLine(line.key, { daiM: e.target.value, manualTongKg: false, tongKg: '', dinhMucKg: '' })}
                            className={orderFieldClass}
                            placeholder="2.8"
                          />
                            </OrderLineField>
                            <OrderLineField label={isFormSouthOrder ? 'Khổ rộng (m)' : 'Hạ khổ rộng (m)'}>
                          <OrderNumberInput
                            value={String(displayedOrderLineWidth || '').replace(/m\s*$/iu, '').trim()}
                            disabled={isSongOrderLine}
                            onChange={e => updateConversionProductLine(line.key, { kho: e.target.value, manualTongKg: false, tongKg: '', dinhMucKg: '' })}
                            className={isSongOrderLine ? `${orderFieldClass} bg-zinc-100 text-zinc-500` : orderFieldClass}
                            placeholder=""
                            title={isSongOrderLine
                              ? 'Nhựa sóng: khổ cố định theo danh mục — lưu vào thông tin đơn nhưng không hiện trong tên ghép / Mã AMIS'
                              : isFormSouthOrder
                                ? 'Khổ rộng (m) — ghi vào mã AMIS mới khi khác khổ danh mục'
                                : 'Hạ khổ rộng (m) — ghi vào mã AMIS mới khi khác khổ tấm chính'}
                          />
                            </OrderLineField>
                            <div className="min-w-0 space-y-2">
                            <OrderLineField label="Độ li ĐM">
                          <OrderNumberInput
                            value={line.doLiDm || ''}
                            onChange={e => updateConversionProductLine(line.key, {
                              doLiDm: e.target.value,
                              manualTongKg: false,
                              tongKg: '',
                              dinhMucKg: ''
                            })}
                            className={orderFieldClass}
                            placeholder="0.75"
                            title="Độ li định mức — chỉ nhập số, tự hiểu là (đm n li). Không phải độ li thực của tấm"
                          />
                            </OrderLineField>
                            </div>
                            {!isFormSouthOrder ? (
                              <OrderLineField label="Định mức KG">
                            <OrderNumberInput
                              // Tự fill TL/Tấm hoặc TL/Cuộn theo ĐVT đã chọn; nhập số để ghi đè (Tổng KG = số nhập × SL).
                              // " " (1 dấu cách) = người dùng vừa xóa trống để gõ số mới; lưu đơn vẫn tính như tự tính.
                              value={String(line.dinhMucKg ?? '') === '' && autoDinhMucKg !== null
                                ? formatNumber(truncateTo4Decimals(autoDinhMucKg), 4)
                                : String(line.dinhMucKg ?? '').trim()}
                              onChange={e => updateConversionProductLine(line.key, { dinhMucKg: e.target.value === '' ? ' ' : e.target.value })}
                              title={`Định mức KG/${cutEffectiveUnit === 'Cuộn' ? 'cuộn' : 'tấm'} (= ${cutEffectiveUnit === 'Cuộn' ? 'TL/Cuộn' : 'TL/Tấm'} theo ĐVT đã chọn)${autoDinhMucKg !== null ? ` — tự tính ${formatNumber(truncateTo4Decimals(autoDinhMucKg), 4)}, đổi theo Dài, Khổ, Độ li ĐM` : ''}. Nhập số để ghi đè: Tổng KG = số này × SL tổng`}
                              className={`${orderFieldClass} bg-white text-right ${String(line.dinhMucKg ?? '').trim() === '' ? 'font-bold text-zinc-600' : ''}`}
                              placeholder="ĐM KG"
                            />
                              </OrderLineField>
                            ) : (
                              <>
                              <OrderLineField label="Độ dài tấm tiêu chuẩn">
                              <OrderNumberInput
                                value={line.doDaiTamTieuChuan ?? ''}
                                onChange={e => updateConversionProductLine(line.key, { doDaiTamTieuChuan: e.target.value })}
                                title="Độ dài tấm tiêu chuẩn (m). Nhập tay."
                                className={`${orderFieldClass} bg-white text-right`}
                                placeholder="m"
                              />
                              </OrderLineField>
                              <OrderLineField label="Định mức tiêu chuẩn (kg)">
                              <OrderNumberInput
                                value={line.dinhMucTieuChuanKg ?? ''}
                                onChange={e => updateConversionProductLine(line.key, { dinhMucTieuChuanKg: e.target.value })}
                                title="Định mức tiêu chuẩn (kg). KG/1m = số kg này / độ dài tấm tiêu chuẩn."
                                className={`${orderFieldClass} bg-white text-right`}
                                placeholder="kg"
                              />
                              </OrderLineField>
                              <OrderLineField label="KG/1m">
                              <input
                                value={kgPerStandardMeter !== null ? orderDuplicateDecimalText(formatNumber(truncateTo4Decimals(kgPerStandardMeter), 4)) : ''}
                                readOnly
                                title="Ưu tiên KG/1m đã lưu trong bảng quy đổi. Khi thiếu hoặc sửa định mức/chiều dài tiêu chuẩn, tính từ ĐM kg ÷ chiều dài tiêu chuẩn."
                                className={`${orderFieldClass} bg-zinc-50 text-right font-black`}
                                placeholder="—"
                              />
                              </OrderLineField>
                              </>
                            )}
                          </div>
                          <div className={`grid items-start gap-2 ${isFormSouthOrder ? 'grid-cols-5' : 'grid-cols-7'}`}>
                            {!isFormSouthOrder ? (
                              <>
                                <OrderLineField label="Bắc">
                              <OrderNumberInput
                                value={line.slBac ?? ''}
                                onChange={e => updateConversionProductLine(line.key, { slBac: e.target.value })}
                                className={`${orderFieldClass} bg-white text-right`}
                                placeholder="0"
                                title="SL Bắc"
                              />
                                </OrderLineField>
                                <OrderLineField label="Trung">
                              <OrderNumberInput
                                value={line.slTrung ?? ''}
                                onChange={e => updateConversionProductLine(line.key, { slTrung: e.target.value })}
                                className={`${orderFieldClass} bg-white text-right`}
                                placeholder="0"
                                title="SL Trung"
                              />
                                </OrderLineField>
                              </>
                            ) : null}
                            <OrderLineField label="Nam">
                          <OrderNumberInput
                            value={line.slNam ?? ''}
                            onChange={e => updateConversionProductLine(line.key, { slNam: e.target.value })}
                            className={`${orderFieldClass} bg-white text-right`}
                            placeholder="0"
                            title="SL Nam"
                          />
                            </OrderLineField>
                            <OrderLineField label="SL (tổng)" required>
                          <input
                            type="text"
                            value={cutRegionTotal !== null ? formatNumber(cutRegionTotal, 3) : ''}
                            readOnly
                            title={isFormSouthOrder
                              ? 'SL tổng = Nam. Tổng KG = SL (tổng) × KG/1m × Dài (m).'
                              : 'SL tổng = Bắc + Trung + Nam. Nhập ít nhất một ô Bắc, Trung hoặc Nam.'}
                            className={`${orderFieldClass} bg-zinc-50 text-right font-black`}
                            placeholder="Tự tính"
                          />
                            </OrderLineField>
                            <OrderLineField label="Trọng lượng 1 SP">
                          <input
                            type="text"
                            value={cutWeightPerSp !== null && Number.isFinite(cutWeightPerSp) ? formatNumber(truncateTo4Decimals(cutWeightPerSp), 4) : ''}
                            readOnly
                            title="Trọng lượng 1 SP (kg) theo ĐVT và định mức/ quy đổi"
                            className={`${orderFieldClass} bg-zinc-50 text-right font-black tabular-nums`}
                            placeholder="—"
                          />
                            </OrderLineField>
                            <OrderLineField label={isFormSouthOrder ? 'Tổng KG' : 'Tổng KG (nhập)'}>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={line.manualTongKg
                              ? String(line.tongKg ?? '')
                              : displayedCutWeight !== null && Number.isFinite(displayedCutWeight)
                                ? formatNumber(truncateTo4Decimals(displayedCutWeight), 4)
                                : ''}
                            onChange={e => {
                              updateProductLine(line.key, {
                              tongKg: e.target.value,
                              manualTongKg: e.target.value.trim() !== '',
                              manualFromSaved: false,
                              shouldRecalculateConversion: true
                            });
                            }}
                            onBlur={e => {
                              const next = orderDuplicateDecimalText(e.target.value);
                              if (next === e.target.value) return;
                              updateProductLine(line.key, {
                                tongKg: next,
                                manualTongKg: next.trim() !== '',
                                manualFromSaved: false,
                                shouldRecalculateConversion: true
                              });
                            }}
                            title={line.manualTongKg
                              ? 'Tổng KG nhập tay (giữ tối đa 4 số sau dấu phẩy, cắt số); TL/tấm = Tổng KG / SL'
                              : southScaledTotal !== null
                              ? 'Tổng KG = SL (tổng) × KG/1m × Dài (m) — có thể sửa trực tiếp'
                              : southDinhMucTotal !== null
                              ? 'Tổng KG = Định mức KG × SL tổng — có thể sửa trực tiếp'
                              : displayedCutWeight !== null
                              ? 'Tổng KG = Trọng lượng 1 SP theo danh mục × SL tổng — có thể sửa trực tiếp'
                              : 'Có thể nhập Tổng KG của khách hàng để tính lại TL/tấm'}
                            className={`${orderFieldClass} bg-white text-right`}
                            placeholder="Nhập KG"
                          />
                            </OrderLineField>
                            <div className="min-w-0">
                              {renderAllocatedQtyCell(line.savedStt ? getAllocatedQtyFromMap(allocatedQtyMap, orderForm.orderCode, {
                          productId: line.productId || matchedLineProduct?.id,
                          productCode: line.productCode,
                          productionName: line.productionName,

                          stt: duplicateLineStt(orderForm.productLines, index) ? line.savedStt : undefined
                              }) : 0, true)}
                            </div>
                          </div>
                          {!hideTemControls && <div className="grid items-start gap-2 grid-cols-3">
                            <SouthOrderTemCells
                              tem={line.tem || ''}
                              mauTem={line.mauTem || ''}
                              danTem2Dau={Boolean(line.danTem2Dau)}
                              temDisabled={disableTemSelection}
                              onPatch={patch => {
                                if (!Object.prototype.hasOwnProperty.call(patch, 'tem')) {
                                  updateProductLine(line.key, patch);
                                  return;
                                }
                                const catalogForTem = matchedLineProduct ?? findOrderProductById(productOptions, line.productId);
                                const nextTemLi = String(patch.tem || '').match(/[\d.,]+/)?.[0]?.replace(',', '.') || '';
                                const restoredProductLi = String(catalogForTem?.doLi || line.sourceProduct?.do_li || '').match(/[\d.,]+/)?.[0]?.replace(',', '.') || '';
                                updateProductLine(line.key, {
                                  ...patch,
                                  ...(isFormSouthOrder && temMayReplaceDoLi(temProductGroup) && !lineHasZem
                                    ? { doLi: nextTemLi || restoredProductLi }
                                    : {})
                                });
                              }}
                              showLabels
                            />
                          </div>}
                        </div>,
                        'grid-cols-[9.5rem_minmax(0,1fr)]',
                        <div className="min-w-0 space-y-1">
                          <span className={orderLineFieldLabelClass}>Tên sản xuất</span>
                          {renderProductionNameSelect(line)}
                        </div>,
                        mismatched,
                        destinationLead ? `Thông số đích: ${destinationLead}` : undefined
                      );
                    })
                  : orderForm.productLines.map((line, index) => {
                  const matchedLineProduct = resolveOrderLineProduct(productOptions, line);
                  const mismatched = isOrderLineOutsideRegion(line, matchedLineProduct, formRegion);
                  const orderLineGroup = matchedLineProduct?.group || String(line.sourceProduct?.nhom_vthh || '');
                  const isSongOrderLine = classifyProductPxGroup(orderLineGroup) === 'song';
                  const lineSanPhamId = String(matchedLineProduct?.id || line.productId || '').trim();
                  const productConversionOptions = lineSanPhamId ? productConversions.filter(item => item.sanPhamId === lineSanPhamId) : [];
                  const matchedConversion = productConversionOptions.find(item => conversionSupportsUnit(item, line.unit)) || productConversionOptions[0];
                  const catalogAllowedUnits = allowedOrderUnits(matchedLineProduct);
                  const allowedUnits = !line.shouldRecalculateConversion && line.unit.trim() && !catalogAllowedUnits.includes(line.unit.trim())
                    ? [line.unit.trim(), ...catalogAllowedUnits]
                    : catalogAllowedUnits;
                  const effectiveUnit = matchedLineProduct && line.shouldRecalculateConversion
                    ? (allowedUnits.includes(line.unit.trim()) ? line.unit.trim() : allowedUnits[0] || 'kg')
                    : line.unit;
                  // Có miền > 0 thì SL tổng = Bắc + Trung + Nam. Không nhập miền thì giữ SL tổng và quy đổi theo số đó.
                  const regionQtyTotal = isFormRegionQtyOrder
                    ? positiveRegionTotal(line.slBac, line.slTrung, line.slNam)
                    : null;
                  const effectiveQtyText = isFormRegionQtyOrder
                    ? (regionQtyTotal !== null ? String(regionQtyTotal) : '0')
                    : line.quantity;
                  const calculatedConversion = line.shouldRecalculateConversion && matchedConversion
                    ? calculateOrderConversion(
                        line.manualTongKg ? String(line.tongKg ?? '') : effectiveQtyText,
                        line.manualTongKg ? 'kg' : effectiveUnit,
                        matchedConversion,
                        matchedLineProduct?.group
                      )
                    : [];

                  const kgValue = line.shouldRecalculateConversion
                    ? (line.manualTongKg
                        ? parsePercentInput(String(line.tongKg ?? ''))
                        : calculatedConversion.find(([, , unit]) => unit === 'kg')?.[1] ?? null)
                    : readStoredOrderConversion(line, 'kg');
                  const m2Value = line.shouldRecalculateConversion
                    ? calculatedConversion.find(([, , unit]) => unit === 'm2')?.[1] ?? null
                    : readStoredOrderConversion(line, 'm2');
                  const mdaiValue = line.shouldRecalculateConversion
                    ? calculatedConversion.find(([, , unit]) => unit === 'm dài')?.[1] ?? null
                    : readStoredOrderConversion(line, 'm dài');
                  const weightPerSp = resolveOrderLineWeightPerProduct(
                    {
                      ...line,
                      // Khi tính lại, chỉ dùng trọng lượng của danh mục hiện tại.
                      ...(line.shouldRecalculateConversion ? { tlTam: '', tlCuon: '', kg1Sp: '' } : {}),
                      quantity: effectiveQtyText,
                      tongKg: kgValue !== null && Number.isFinite(kgValue)
                        ? String(kgValue)
                        : line.shouldRecalculateConversion ? '' : line.tongKg
                    },
                    effectiveUnit,
                    matchedConversion,
                    matchedLineProduct?.totalWeight
                  );

                  return renderProductLineShell(
                    line,
                    index,
                    orderLineRow1GridClass(formMode === 'add', isSongOrderLine),
                    <>
                      <OrderLineField label="Mã AMIS" required>
                        <SearchableSelect
                          value={line.shouldRecalculateConversion
                            ? (matchedLineProduct?.id || line.productId || line.productCode)
                            : line.productCode}
                          onChange={productId => pickOrderProduct(line.key, productId)}
                          options={regionProductOptions}
                          placeholder="Tìm mã AMIS hoặc tên SX (STD08, sóng trắng…)"
                          title="Gõ mã AMIS hoặc một phần tên sản xuất. Nhiều từ khóa cách bởi dấu phẩy = phải khớp tất cả. Chỉ hiện SP đúng miền đơn."
                          isLoading={isLoadingLookups}
                          skipUnchangedBlurCommit
                          maxResults={ORDER_AMIS_SEARCH_MAX_RESULTS}
                          commaSearchMode="and"
                          inputClassName={orderFieldClass}
                          getValue={getOrderAmisValue}
                          getSearchText={getOrderAmisSearchText}
                          getLabel={getOrderAmisLabel}
                          getOptionLabel={getOrderAmisOptionLabel}
                          renderOptionLabel={item => {
                            const product = item as OrderProductOption;
                            const regionTag = (isFormProductionOrder || isCustomSpecOrderType(orderForm.orderType))
                              ? product.mien === 'Miền Nam' ? 'MN' : product.mien === 'Miền Bắc' ? 'MB' : ''
                              : '';
                            return <span>{getOrderAmisOptionLabel(item)}{regionTag ? <strong className="ml-1 font-black text-red-600">{regionTag}</strong> : null}</span>;
                          }}
                          resolveSelectedItem={resolveOrderAmisSelectedItem}
                        />
                      </OrderLineField>
                      {formMode !== 'add' && <OrderLineField label="Tên sản phẩm">
                        <input
                          value={line.productName}
                          readOnly={Boolean(matchedLineProduct)}
                          onChange={e => updateConversionProductLine(line.key, { productName: e.target.value })}
                          className={`${orderFieldClass} ${matchedLineProduct ? 'bg-zinc-50 text-zinc-800' : 'bg-white'}`}
                          placeholder={matchedLineProduct ? '' : 'Tự động theo mã SP'}
                        />
                      </OrderLineField>}
                      {!isSongOrderLine && <OrderLineField label="Màng">
                        <input
                          type="text"
                          value={line.mang ?? ''}
                          onChange={e => {
                            const nextMang = e.target.value;
                            const currentMang = line.mang ?? '';
                            const nextProductionName = line.productionName
                              ? replaceMangInName(line.productionName, nextMang, currentMang)
                              : line.productionName;
                            updateConversionProductLine(line.key, {
                              mang: nextMang,
                              productionName: nextProductionName
                            });
                          }}
                          className={orderFieldClass}
                          placeholder="Màng"
                          title="Màng (để trống nếu không có, tự đổi trong tên sản xuất)"
                        />
                      </OrderLineField>}
                      <OrderLineField label="Ghi chú">
                        <input
                          value={line.note}
                          onChange={e => updateProductLine(line.key, { note: e.target.value })}
                          className={orderFieldClass}
                          placeholder="Ghi chú"
                        />
                      </OrderLineField>
                    </>,
                    <>
                      {renderAllocatedQtyCell(line.savedStt ? getAllocatedQtyFromMap(allocatedQtyMap, orderForm.orderCode, {
                        productId: line.productId || matchedLineProduct?.id,
                        productCode: line.productCode,
                        productionName: line.productionName,

                        stt: duplicateLineStt(orderForm.productLines, index) ? line.savedStt : undefined
                      }) : 0, true)}
                      <OrderLineField label="ĐVT">
                        {matchedLineProduct ? <select value={effectiveUnit} onChange={e => updateConversionProductLine(line.key, { unit: e.target.value })} className={orderFieldClass}>{allowedUnits.map(unit => <option key={unit} value={unit}>{unit}</option>)}</select> : <input value={line.unit} onChange={e => updateConversionProductLine(line.key, { unit: e.target.value })} className={orderFieldClass} placeholder="ĐVT" />}
                      </OrderLineField>
                      {isFormRegionQtyOrder ? (
                        <>
                          {wrapGuide(
                            'sl-vung',
                            <OrderLineField label="Bắc">
                              <OrderNumberInput
                                value={line.slBac ?? ''}
                                onChange={e => updateConversionProductLine(line.key, { slBac: e.target.value })}
                                className={`${orderFieldClass} bg-white text-right`}
                                placeholder="0"
                                title="SL Bắc"
                              />
                            </OrderLineField>
                          )}
                          {wrapGuide(
                            'sl-vung',
                            <OrderLineField label="Trung">
                              <OrderNumberInput
                                value={line.slTrung ?? ''}
                                onChange={e => updateConversionProductLine(line.key, { slTrung: e.target.value })}
                                className={`${orderFieldClass} bg-white text-right`}
                                placeholder="0"
                                title="SL Trung"
                              />
                            </OrderLineField>
                          )}
                          {wrapGuide(
                            'sl-vung',
                            <OrderLineField label="Nam">
                              <OrderNumberInput
                                value={line.slNam ?? ''}
                                onChange={e => updateConversionProductLine(line.key, { slNam: e.target.value })}
                                className={`${orderFieldClass} bg-white text-right`}
                                placeholder="0"
                                title="SL Nam"
                              />
                            </OrderLineField>
                          )}
                          {wrapGuide(
                            'sl-vung',
                            <OrderLineField label="SL (tổng)" required>
                              <input
                                type="text"
                                value={regionQtyTotal !== null ? formatNumber(regionQtyTotal, 3) : ''}
                                readOnly
                                title="SL tổng = Bắc + Trung + Nam. Nhập ít nhất một ô Bắc, Trung hoặc Nam."
                                className={`${orderFieldClass} bg-zinc-50 text-right font-black`}
                                placeholder="Tự tính"
                              />
                            </OrderLineField>
                          )}
                        </>
                      ) : (
                        wrapGuide(
                          'sl-vung',
                          <OrderLineField label="SL" required>
                            <OrderNumberInput
                              value={line.quantity}
                              onChange={e => updateConversionProductLine(line.key, { quantity: e.target.value })}
                              className={`${orderFieldClass} bg-white`}
                              placeholder="0"
                            />
                          </OrderLineField>
                        )
                      )}
                      <OrderLineField label="Trọng lượng 1 SP">
                        <input
                          type="text"
                          value={weightPerSp !== null ? formatNumber(truncateTo4Decimals(weightPerSp), 4) : ''}
                          readOnly
                          title={
                            isCuonProduct(effectiveUnit)
                              ? 'Trọng lượng 1 sản phẩm = TL/cuộn (kg)'
                              : isTamProduct(effectiveUnit)
                                ? 'Trọng lượng 1 sản phẩm = TL/tấm (kg)'
                                : 'Trọng lượng 1 sản phẩm (kg) theo danh mục / quy đổi'
                          }
                          className={`${orderFieldClass} bg-zinc-50 text-right font-black tabular-nums`}
                          placeholder="—"
                        />
                      </OrderLineField>
                      {wrapGuide(
                        'kg',
                        <OrderLineField label="KG (nhập)">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={line.manualTongKg
                              ? String(line.tongKg ?? '')
                              : kgValue !== null && Number.isFinite(kgValue)
                                ? formatNumber(truncateTo4Decimals(kgValue), 4)
                                : ''}
                            onChange={e => updateProductLine(line.key, {
                              tongKg: e.target.value,
                              manualTongKg: e.target.value.trim() !== '',
                              manualFromSaved: false,
                              shouldRecalculateConversion: true
                            })}
                            onBlur={e => {
                              const next = orderDuplicateDecimalText(e.target.value);
                              if (next === e.target.value) return;
                              updateProductLine(line.key, {
                                tongKg: next,
                                manualTongKg: next.trim() !== '',
                                manualFromSaved: false,
                                shouldRecalculateConversion: true
                              });
                            }}
                            title={line.manualTongKg
                              ? `KG do khách hàng nhập${isCuonProduct(effectiveUnit) ? '; dùng để tính TL/cuộn' : isTamProduct(effectiveUnit) ? '; dùng để tính TL/tấm' : ''}`
                              : 'Có thể nhập KG của khách hàng để ưu tiên giá trị thực tế'}
                            placeholder="Nhập KG"
                            className="h-12 w-full rounded-lg border border-zinc-200 px-3 text-sm leading-6 font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 bg-white"
                          />
                        </OrderLineField>
                      )}
                      {wrapGuide(
                        'kg',
                        <OrderLineField label="M2">
                          <input
                            type="text"
                            value={m2Value !== null ? formatNumber(m2Value, 3) : ''}
                            readOnly
                            className="h-12 w-full rounded-lg border border-zinc-200 px-3 text-sm leading-6 font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 bg-white"
                          />
                        </OrderLineField>
                      )}
                      {wrapGuide(
                        'kg',
                        <OrderLineField label="M dài">
                          <input
                            type="text"
                            value={mdaiValue !== null ? formatNumber(mdaiValue, 3) : ''}
                            readOnly
                            className="h-12 w-full rounded-lg border border-zinc-200 px-3 text-sm leading-6 font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 bg-white"
                          />
                        </OrderLineField>
                      )}

                    </>,
                    isFormRegionQtyOrder ? orderProductionRow2GridClass : orderProductRow2GridClass,
                    wrapGuide(
                      'ten-sx',
                      <div className="min-w-0 space-y-1">
                        <span className={orderLineFieldLabelClass}>
                          Tên sản xuất
                          {(isFormProductionOrder || isCustomSpecOrderType(orderForm.orderType)) && (() => {
                            const region = matchedLineProduct?.mien || line.mien || line.sourceProduct?.mien || '';
                            const tag = region === 'Miền Nam' ? 'MN' : region === 'Miền Bắc' ? 'MB' : '';
                            return tag ? <strong className="ml-1 font-black text-red-600">{tag}</strong> : null;
                          })()}
                        </span>
                        {renderProductionNameSelect(line)}

                      </div>
                    ),
                    mismatched,
                    undefined,
                    isFormProductionOrder && (matchedLineProduct?.mien === 'Miền Nam' || line.mien === 'Miền Nam' || line.sourceProduct?.mien === 'Miền Nam') ? (() => {
                          const hasZem = hasZemInName(line.productionName, line.productName, line.productCode, matchedLineProduct?.productionName, matchedLineProduct?.code);
                          const pxGroup = classifyProductPxGroup(orderLineGroup);
                          const hideTem = temLiLockedForGroup(orderLineGroup) || (hasZem && pxGroup !== 'dac');
                          const disableTem = hideTem || (hasZem && pxGroup === 'dac');
                          return hideTem ? null : <div className="grid w-full min-w-0 grid-cols-1 gap-2 sm:grid-cols-3">
                            <SouthOrderTemCells
                              tem={line.tem || ''}
                              mauTem={line.mauTem || ''}
                              danTem2Dau={Boolean(line.danTem2Dau)}
                              temDisabled={disableTem}
                              onPatch={patch => {
                                const temLi = String(patch.tem || '').match(/[\d.,]+/)?.[0]?.replace(',', '.') || '';
                                const productLi = String(matchedLineProduct?.doLi || line.sourceProduct?.do_li || '').match(/[\d.,]+/)?.[0]?.replace(',', '.') || '';
                                const nextTem = Object.prototype.hasOwnProperty.call(patch, 'tem') ? String(patch.tem || '') : String(line.tem || '');
                                const nextColor = Object.prototype.hasOwnProperty.call(patch, 'mauTem') ? String(patch.mauTem || '') : String(line.mauTem || '');
                                const nextTwoEnds = Object.prototype.hasOwnProperty.call(patch, 'danTem2Dau') ? Boolean(patch.danTem2Dau) : Boolean(line.danTem2Dau);
                                const changesDoLi = temMayReplaceDoLi(orderLineGroup) && !hasZem;
                                const nextDoLi = Object.prototype.hasOwnProperty.call(patch, 'tem') ? (temLi || productLi) : (line.doLi || productLi);
                                const cleanName = stripSouthTemSuffix(line.productionName);
                                const nextProductionName = appendSouthTemToProductionName(
                                  changesDoLi ? replaceDoLiTokenInProductionName(cleanName, nextDoLi) : cleanName,
                                  nextTem,
                                  nextColor,
                                  nextTwoEnds,
                                  { omitTemLabel: changesDoLi || pxGroup === 'song' }
                                );
                                updateConversionProductLine(line.key, {
                                  ...patch,
                                  ...(changesDoLi ? { doLi: nextDoLi } : {}),
                                  productionName: nextProductionName
                                });
                              }}
                              showLabels
                            />
                    </div>;
                    })() : null
                  );
                })}
              </RepeatableLinesBlock>
              </div>
              </div>
              )}
              </div>

              <datalist id="order-unit-suggestions">
                {unitSuggestions.map(unit => (
                  <option key={unit} value={unit} />
                ))}
              </datalist>
              </div>
            </div>
            {wrapGuide(
              'luu',
              <div className="flex shrink-0 items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
                <button
                  type="button"
                  onClick={closeForm}
                  className="h-10 rounded-lg border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleSaveOrder}
                  disabled={isSavingOrder || isLoadingLookups || isSyncingProducts}
                  className="flex h-10 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white transition hover:bg-[#b30d1c] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSavingOrder ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  {isSavingOrder ? 'Đang lưu...' : productionDraft ? 'Lưu nháp' : formMode === 'edit' ? 'Cập nhật' : 'Lưu đơn'}
                </button>
                {isAdmin && productionDraft?.revision && (
                  <button type="button" onClick={() => void approveProductionDraft()} disabled={isSavingOrder}
                    className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
                    Duyệt bản nháp
                  </button>
                )}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      {showBulkSouthProducts && createPortal(
        <React.Suspense fallback={<div className="fixed inset-0 z-[130] flex items-center justify-center bg-zinc-950/60 text-sm font-bold text-white">Đang mở danh sách sản phẩm…</div>}>
          <BulkSouthProductsModal
            products={bulkSouthProducts}
            getPreview={getSouthBulkPreview}
            formatWeight={value => value === null || !Number.isFinite(value) ? '—' : formatNumber(value, 4)}
            onClose={() => setShowBulkSouthProducts(false)}
            onAdd={addSouthBulkProducts}
          />
        </React.Suspense>,
        document.body
      )}

      {createdOrderNotice ? createPortal(
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-zinc-950/55 p-4 backdrop-blur-sm">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="created-order-title"
            className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl"
            onKeyDown={event => {
              if (event.key === 'Escape') setCreatedOrderNotice(null);
            }}
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle className="h-5 w-5" />
              </span>
              <h3 id="created-order-title" className="text-base font-black text-zinc-950">Đã tạo xong đơn hàng</h3>
            </div>
            <dl className="mt-4 space-y-2 rounded-xl bg-zinc-50 p-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="font-semibold text-zinc-500">Mã đơn hàng</dt>
                <dd className="text-lg font-black text-zinc-950">{createdOrderNotice.orderCode || '-'}</dd>
              </div>
              {createdOrderNotice.maSx ? (
                <div className="flex items-center justify-between gap-3">
                  <dt className="font-semibold text-zinc-500">Mã sản xuất</dt>
                  <dd className="text-lg font-black text-zinc-950">{createdOrderNotice.maSx}</dd>
                </div>
              ) : null}
            </dl>
            {createdOrderNotice.takenOrderCode ? (
              <p className="mt-3 text-xs font-semibold leading-5 text-amber-700">
                Mã {createdOrderNotice.takenOrderCode} đã có đơn khác dùng, nên đơn này được lưu với mã {createdOrderNotice.orderCode}.
              </p>
            ) : null}
            {!createdOrderNotice.listLoaded ? (
              <p className="mt-3 text-xs font-semibold leading-5 text-amber-700">
                Đơn đã lưu nhưng chưa tải lại được danh sách, nên chưa xem được mã sản xuất. Hãy tải lại trang.
              </p>
            ) : null}
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                autoFocus
                onClick={() => setCreatedOrderNotice(null)}
                className="h-10 rounded-lg bg-zinc-950 px-5 text-xs font-bold text-white transition hover:bg-zinc-800"
              >
                Đóng
              </button>
            </div>
          </section>
        </div>,
        document.body
      ) : null}
      {pendingOrderScopeChange ? createPortal(
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-zinc-950/55 p-4 backdrop-blur-sm"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setPendingOrderScopeChange(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-scope-change-title"
            aria-describedby="order-scope-change-description"
            className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div>
                <h3 id="order-scope-change-title" className="text-sm font-black text-zinc-950">
                  Xác nhận đổi {pendingOrderScopeChange.label}
                </h3>
                <p className="mt-1 text-xs font-bold text-zinc-500">
                  {pendingOrderScopeChange.region} · {pendingOrderScopeChange.orderType}
                </p>
                <p id="order-scope-change-description" className="mt-2 text-sm leading-6 text-zinc-600">
                  Thông tin quy đổi của các sản phẩm đang chọn sẽ được tính lại. Sản phẩm có thể không còn phù hợp với Miền hoặc loại đơn mới. Bạn muốn tiếp tục?
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setPendingOrderScopeChange(null)}
                className="h-10 rounded-lg border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-700 transition hover:bg-zinc-50"
              >
                Giữ nguyên
              </button>
              <button
                type="button"
                onClick={() => {
                  const pending = pendingOrderScopeChange;
                  setPendingOrderScopeChange(null);
                  applyOrderScopeChange(pending.orderType, pending.region);
                }}
                className="h-10 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white transition hover:bg-[#b30d1c]"
              >
                Tiếp tục
              </button>
            </div>
          </section>
        </div>,
        document.body
      ) : null}

      {viewingOrder && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">Chi tiết đơn hàng</h3>
                <p className="mt-0.5 text-xs font-semibold text-zinc-500">{viewingOrder.orderCode}</p>
              </div>
              <button type="button" onClick={() => setViewingOrder(null)} className="h-9 rounded-lg border border-zinc-200 px-3 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50">
                Đóng
              </button>
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-2 gap-3 overflow-y-auto p-5 text-sm sm:grid-cols-3">
              {(() => {
                const fields: Array<[string, string | undefined | null]> = [
                  ['Mã đơn', viewingOrder.orderCode],
                  ...(viewingOrder.maSx ? [['Mã sản xuất', viewingOrder.maSx] as [string, string]] : []),
                  ...(viewingOrder.maHt ? [['Mã HT', viewingOrder.maHt] as [string, string]] : []),
                  ['Ngày tạo', formatOrderCreatedAt(viewingOrder.createdAt)],
                  ['Ngày giao hàng', viewingOrder.deliveryDate ? formatOrderCreatedAt(viewingOrder.deliveryDate) : '-'],
                  ['Miền', resolveOrderRegion(viewingOrder.orderType, viewingOrder.khu_vuc)],
                  ['Loại đơn', viewingOrder.orderType],
                  ['Trạng thái', viewingOrder.status],
                  ['Nhân viên', viewingOrder.staffName],
                  ['Khách hàng', viewingOrder.customer],
                  ['Ghi chú', viewingOrder.note || '-']
                ];
                const rows: Array<Array<[string, string | undefined | null]>> = [];
                for (let i = 0; i < fields.length; i += 3) rows.push(fields.slice(i, i + 3));
                return (
                  <div className="col-span-2 overflow-x-auto rounded-lg border border-zinc-200 sm:col-span-3">
                    <table className="w-full text-left text-sm">
                      <tbody className="divide-y divide-zinc-100">
                        {rows.map((row, rowIndex) => (
                          <tr key={rowIndex}>
                            {row.flatMap(([label, value]) => [
                              <th key={`${label}-h`} className="w-[11%] bg-zinc-50 px-3 py-2 align-top text-[10px] font-black uppercase tracking-wider text-zinc-400">{label}</th>,
                              <td key={`${label}-v`} className="px-3 py-2 align-top font-bold text-zinc-900">{value || '-'}</td>
                            ])}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
              <div className="col-span-2 rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5 sm:col-span-3">
                <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Sản phẩm</p>
                <div className="mt-2 overflow-x-auto rounded-lg border border-zinc-200 bg-white">
                  <table className="w-full min-w-[980px] text-left text-xs">
                    <thead className="bg-zinc-100 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                      <tr>
                        <th className="px-2 py-2">STT</th>
                        <th className="px-2 py-2">Thông số đích</th>
                        <th className="px-2 py-2">Mã SP</th>
        <th className="px-2 py-2">Tên SP</th>
                        <th className="px-2 py-2">Tên sản xuất</th>
                        <th className="px-2 py-2">Khách hàng</th>
                        <th className="px-2 py-2">Màng · Ghi chú</th>
                        <th className="px-2 py-2 text-right">SL</th>
                        <th className="px-2 py-2 text-right">SL lệnh SX</th>
                        <th className="px-2 py-2">Quy cách</th>
                        <th className="px-2 py-2">Quy đổi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {getOrderProductLines(viewingOrder).map((line, index) => {
                        const isCuon = isCuonProduct(line.unit);
                        const isTam = isTamProduct(line.unit);
                        const showTlCuon = isCuon && Boolean(line.tlCuon);
                        const showTlTam = isTam && Boolean(line.tlTam);
                        const isRetail = isRetailCutOrderType(viewingOrder.orderType);
                        const destinationLead = isRetail ? retailCutDestinationLead(line) : '';
                        const viewLineProduct = findOrderProductById(productOptions, line.productId);
                        const viewLineGroup = viewLineProduct?.group || String(line.sourceProduct?.nhom_vthh || '');
                        const hideViewMang = classifyProductPxGroup(viewLineGroup) === 'song';
                        const slLenhSx = formatNumber(getAllocatedQtyFromMap(allocatedQtyMap, viewingOrder.orderCode, {
                          productId: line.productId,
                          productCode: line.productCode,
                          productionName: line.productionName,
                          stt: duplicateLineStt(getOrderProductLines(viewingOrder), index)
                        }), 3);
                        const regionTotal = positiveRegionTotal(line.soLuongBac, line.soLuongTrung, line.soLuongNam);
                        return (
                          <tr key={`${line.productCode}-${line.quantity}-${index}`} className="align-top text-zinc-800">
                            <td className="px-2 py-2 font-black tabular-nums text-zinc-400">{line.stt || index + 1}</td>
                            <td className="px-2 py-2 font-black text-emerald-800">{destinationLead || '-'}</td>
                            <td className="whitespace-nowrap px-2 py-2 font-bold text-zinc-900">{line.productCode || '-'}</td>
                            <td className="px-2 py-2 font-bold text-zinc-900">{line.productName || '-'}</td>
                            <td className="px-2 py-2 text-zinc-600">{formatOrderWaveProductionName(line.productionName || '') || line.productName || '-'}</td>
                            <td className="px-2 py-2 font-bold text-zinc-700">{line.customer || '-'}</td>
                            <td className="px-2 py-2 text-zinc-600">
                              {line.mang && !hideViewMang ? <p>Màng: {line.mang}</p> : null}
                              <p>Ghi chú: {line.note || '-'}</p>
                            </td>
                            <td className="px-2 py-2 text-right font-bold tabular-nums text-zinc-700">
                              {line.quantity || '-'}
                              {line.unit && line.unit !== '-' ? ` ${line.unit}` : ''}
                              {regionTotal !== null ? (
                                <p className="text-[10px] font-bold text-sky-700">
                                  Bắc {line.soLuongBac || 0} · Trung {line.soLuongTrung || 0} · Nam {line.soLuongNam || 0}
                                </p>
                              ) : null}
                            </td>
                            <td className="px-2 py-2 text-right font-bold tabular-nums text-amber-700">{slLenhSx}</td>
                            <td className="px-2 py-2 text-zinc-600">
                              {line.quyCach || (line.daiM ? `Dài ${line.daiM}m` : [line.doLi, line.kho ? `Khổ ${line.kho}` : ''].filter(Boolean).join(' · ')) || '-'}
                            </td>
                            <td className="px-2 py-2">
                              <div className="flex flex-wrap gap-1">
                                {getOrderConversionBadges(line).map(result => (
                                  <span key={result.unit} className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-bold text-emerald-800">
                                    {formatNumber(result.value, result.unit.toLowerCase() === 'kg' ? 4 : 3)} {result.unit}
                                  </span>
                                ))}
                                {showTlCuon ? (
                                  <span className="rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-bold text-blue-800">
                                    TL/cuộn: {line.tlCuon} kg
                                  </span>
                                ) : null}
                                {showTlTam ? (
                                  <span className="rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-bold text-blue-800">
                                    TL/tấm: {line.tlTam} kg
                                  </span>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-5 py-3">
              {!viewingOrder.isDeleted || isAdmin ? (
                <button
                  type="button"
                  onClick={() => handlePrintOrder(viewingOrder)}
                  className="flex h-10 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100"
                >
                  <Printer className="h-4 w-4" />
                  In phiếu
                </button>
              ) : null}
              {canEdit && !viewingOrder.isDeleted && !viewingOrder.productionLocked ? (
                <button type="button" onClick={() => openEditForm(viewingOrder)} className="flex h-10 items-center gap-1.5 rounded-lg border border-[#ef1b2d]/20 bg-red-50 px-4 text-xs font-extrabold text-[#ef1b2d] transition hover:bg-red-100">
                  <Pencil className="h-4 w-4" />
                  Sửa
                </button>
              ) : null}
              {(canEdit || isAdmin) && !viewingOrder.isDeleted && viewingOrder.productionLocked && (
                <button type="button" onClick={() => void openProductionDraft(viewingOrder)}
                  className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-800">
                  {isAdmin && viewingOrder.hasProductionDraft ? 'Xem nháp chờ duyệt' : 'Sửa nháp'}
                </button>
              )}
              {isAdmin && viewingOrder.isDeleted ? (
                <button
                  type="button"
                  onClick={() => handleRestoreOrder(viewingOrder)}
                  disabled={restoringOrderId === viewingOrder.id}
                  className="flex h-10 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {restoringOrderId === viewingOrder.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                  Khôi phục
                </button>
              ) : null}
              {canDelete && !viewingOrder.isDeleted && !viewingOrder.productionLocked ? (
                <button
                  type="button"
                  onClick={() => handleDeleteOrder(viewingOrder)}
                  disabled={deletingOrderId === viewingOrder.id}
                  className="flex h-10 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-4 text-xs font-extrabold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {deletingOrderId === viewingOrder.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  Xóa
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {printOrder
        ? createPortal(<OrderPrintSheet order={printOrder} allocatedQtyMap={allocatedQtyMap} />, document.body)
        : null}

      <div className="min-h-0 flex-1 space-y-3 overflow-auto p-3">
        {cutOrdersOnly && <h2 className="text-base font-black text-zinc-900">Danh sách đơn cắt lẻ</h2>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-[11px] font-bold text-zinc-500">
            <span>{countedOrders.length} đơn{showDeleted ? ' đã xóa' : ''}</span>
            <span>{customerCount} KH</span>
            <span>SL {formatNumber(totalQuantity)}</span>
            {deletedInListCount > 0 ? <span className="text-zinc-400">{deletedInListCount} đơn đã xóa (không tính)</span> : null}
          </div>

          <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={toggleShowDeleted}
            className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-extrabold transition ${showDeleted ? 'border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-700' : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'}`}
            title={showDeleted ? 'Về danh sách đơn hàng' : 'Xem đơn đã xóa (thùng rác)'}
          >
            <Archive className="h-4 w-4" />
            {showDeleted ? 'Về danh sách' : 'Đơn đã xóa'}
          </button>
          {canCreate && !showDeleted && !cutOrdersOnly ? (
            <button
              type="button"
              onClick={openAddForm}
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-3 text-xs font-extrabold text-white transition hover:bg-[#b30d1c]"
            >
              <Plus className="h-4 w-4" />
              Thêm mới
            </button>
          ) : null}
          </div>
        </div>

        <TableToolbar
          isLoading={isLoadingOrders}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={resetFilters}
          loadError={ordersError}
          actionMessage={actionMessage}
          trailing={cutOrdersOnly ? null : (
            <GuideButton
              screen="don-hang"
              title="Hướng dẫn đơn hàng"
              rows={orderTypeOptionsForRegion('', canSeeProductionOrder)}
              canEdit={canEdit}
            />
          )}
        >
          <div className="min-w-[220px] max-w-md flex-[1_1_16rem]">
            <TableSearchInput
              value={searchText}
              onChange={setSearchText}
              placeholder="Tìm mã đơn, khách hàng, mã hàng..."
              disabled={isLoadingOrders}
            />
          </div>

          <label className="flex h-11 shrink-0 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3">
            <span className="shrink-0 text-[10px] font-black uppercase tracking-wider text-zinc-400">Từ ngày</span>
            <VnCalendarPicker
              value={dateFrom}
              onChange={setDateFrom}
              compact
              triggerClassName="min-h-0 border-0 bg-transparent px-0 shadow-none ring-0 hover:bg-transparent"
            />
          </label>
          <label className="flex h-11 shrink-0 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3">
            <span className="shrink-0 text-[10px] font-black uppercase tracking-wider text-zinc-400">Đến ngày</span>
            <VnCalendarPicker
              value={dateTo}
              onChange={setDateTo}
              compact
              alignRight
              triggerClassName="min-h-0 border-0 bg-transparent px-0 shadow-none ring-0 hover:bg-transparent"
            />
          </label>

          <FilterCombobox
            label="Loại đơn"
            options={orderTypeOptions}
            value={selectedType}
            onChange={setSelectedType}
            compact
            searchable={false}
            dropdownWidth="w-max min-w-[14rem]"
            buttonClassName="shrink-0 min-w-[11rem]"
          />
        </TableToolbar>

        <TableShell minWidthClassName={cutOrdersOnly ? 'min-w-[1560px] table-fixed' : 'min-w-[1680px] table-fixed'}>
          <colgroup>
            <col className={cutOrdersOnly ? 'w-[4.5%]' : 'w-[8%]'} />
            {!cutOrdersOnly && <col className="w-[7%]" />}
            <col className="w-[7%]" />
            <col className="w-[9.5%]" />
            <col className="w-[6%]" />
            <col className="w-[7%]" />
            <col className="w-[8.5%]" />
            <col className="w-[8%]" />
            <col className={cutOrdersOnly ? 'w-[36%]' : 'w-[25.5%]'} />
            <col className="w-[7.5%]" />
            <col className="w-[6%]" />
          </colgroup>
          <TableHead>
            <TableHeadCell>Mã đơn</TableHeadCell>
            {!cutOrdersOnly && <TableHeadCell>Mã sản xuất</TableHeadCell>}
            <TableHeadCell className="whitespace-nowrap">Ngày tạo</TableHeadCell>
            <TableHeadCell className="whitespace-nowrap">Loại đơn</TableHeadCell>
            <TableHeadCell>Trạng thái</TableHeadCell>
            <TableHeadCell>Ghi chú chung</TableHeadCell>
            <TableHeadCell>Nhân viên</TableHeadCell>
            <TableHeadCell>Khách hàng</TableHeadCell>
            <TableHeadCell>
              <div className="grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-2">
                <span>STT</span>
                <div className="grid min-w-0 grid-cols-[minmax(5.5rem,0.55fr)_minmax(0,1fr)] gap-2">
                  <span>Mã SP</span>
                  <span>Tên sản xuất</span>
                </div>
                <div className="grid grid-cols-[2.75rem_2.25rem_3rem] gap-1.5">
                  <span className="text-right">SL</span>
                  <span>ĐVT</span>
                  <span className="text-right">SL LSX</span>
                </div>
              </div>
            </TableHeadCell>
            <TableHeadCell>Ghi chú</TableHeadCell>
            <TableHeadCell align="center">Thao tác</TableHeadCell>
          </TableHead>
          <TableBody>
            {filteredOrders.map(order => {
              const productLines = getOrderProductLines(order);
              const isDeletedInList = Boolean(order.isDeleted) && !showDeleted;
              // Đơn đã xóa gọn còn một dòng, không hiện chi tiết sản phẩm.
              const lineRows = productLines.length > 0 && !isDeletedInList ? productLines : [null];
              const rowSpan = lineRows.length;
              const deletedCustomers = isDeletedInList
                ? [...new Set(productLines.map(line => line.customer).filter(customer => customer && customer !== '-'))].join(', ') || order.customer
                : '';
              const orderBandClass = isDeletedInList
                ? 'bg-zinc-200 hover:bg-zinc-300! [&>td:not([data-keep-color])]:opacity-50 [&>td:not([data-keep-color])]:grayscale'
                : `${filteredOrders.indexOf(order) % 2 === 0 ? 'bg-white' : 'bg-zinc-100'} hover:bg-red-50/40`;
              return (
              <React.Fragment key={order.id}>
                {lineRows.map((line, index) => {
                  const displayProductionName = line
                    ? formatOrderWaveProductionName(line.productionName || '') || line.productName
                    : '';
                  const sizeText = line?.kho && line.daiM
                    ? `${line.kho} × ${line.daiM}m`
                    : line?.kho || line?.daiM
                      ? `${line.kho || line.daiM}m`
                      : '';
                  const specText = line?.quyCach
                    ? line.quyCach
                    : line?.daiM
                      ? `Dài ${line.daiM}m`
                      : [line?.doLi, sizeText].filter(Boolean).join(' · ');
                  const lineNote = line?.note?.trim() || '';
                  const conversionBadges = line ? getOrderConversionBadges(line) : [];
                  const destinationLead = line && isRetailCutOrderType(order.orderType)
                    ? retailCutDestinationLead(line)
                    : '';
                  return (
                <TableRow key={`${order.id}-line-${index}`} className={orderBandClass}>
                  {index === 0 ? (
                    <>
                  <td
                    rowSpan={rowSpan}
                    data-keep-color
                    className={`whitespace-nowrap px-3 py-2.5 align-top font-black ${isDeletedInList ? 'text-zinc-500' : 'text-zinc-950'}`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>{order.orderCode || "-"}</span>
                      {isDeletedInList ? (
                        <span className="rounded bg-zinc-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">Đã xóa</span>
                      ) : null}
                    </div>
                    {order.maHt ? <div className="mt-0.5 font-mono text-[11px] font-semibold text-zinc-500">{order.maHt}</div> : null}
                  </td>
                  {!cutOrdersOnly && (
                    <td rowSpan={rowSpan} className="whitespace-nowrap px-3 py-2.5 align-top font-mono text-xs font-semibold text-zinc-600">
                      {order.maSx}
                    </td>
                  )}
                  <td rowSpan={rowSpan} className="whitespace-nowrap px-3 py-2.5 align-top font-mono text-xs font-semibold text-zinc-600">
                    {formatOrderCreatedAt(order.createdAt)}
                  </td>
                  <td rowSpan={rowSpan} className="overflow-hidden whitespace-nowrap px-3 py-2.5 align-top">
                    <StatusBadge label={order.orderType} color="rose" truncate />
                  </td>
                  <td rowSpan={rowSpan} className="overflow-hidden whitespace-nowrap px-3 py-2.5 align-top">
                    <StatusBadge label={order.isDeleted ? 'Đã xóa' : order.status} color={order.isDeleted ? 'zinc' : order.productionLocked ? 'emerald' : 'amber'} truncate />
                  </td>
                  <td
                    rowSpan={rowSpan}
                    className="truncate whitespace-nowrap px-3 py-2.5 align-top text-xs font-semibold text-zinc-600"
                    title={order.note || undefined}
                  >
                    {order.note || '-'}
                  </td>
                  <td
                    rowSpan={rowSpan}
                    className="truncate whitespace-nowrap px-3 py-2.5 align-top font-semibold text-zinc-700"
                    title={order.staffName || undefined}
                  >
                    {order.staffName}
                  </td>
                    </>
                  ) : null}
                  <td className="px-3 py-2.5 align-top font-bold text-zinc-800">
                    {line?.customer || deletedCustomers || '-'}
                  </td>
                  <td className="px-3 py-2.5 align-middle">
                    {line ? (
                      <div className="min-w-0 space-y-0.5">
                        {destinationLead ? (
                          <div className="truncate text-[11px] font-black text-emerald-800" title={destinationLead}>
                            {destinationLead}
                          </div>
                        ) : null}
                        <div className="grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-start gap-2 text-xs font-semibold text-zinc-700">
                          <span className="pt-0.5 font-black tabular-nums leading-snug text-zinc-500">{line.stt || index + 1}</span>
                          <div className="grid min-w-0 grid-cols-[minmax(5.5rem,0.55fr)_minmax(0,1fr)] items-start gap-2">
                            <span
                              className="line-clamp-2 break-words font-black leading-snug text-zinc-950"
                              title={line.productCode || undefined}
                            >
                              {line.productCode || '-'}
                            </span>
                            <span
                              className="line-clamp-2 break-words leading-snug text-zinc-800"
                              title={displayProductionName || undefined}
                            >
                              {displayProductionName || '-'}
                            </span>
                          </div>
                          <div className="grid grid-cols-[2.75rem_2.25rem_3rem] items-center gap-1.5">
                            <span className="whitespace-nowrap text-right font-mono font-bold text-zinc-900">{line.quantity || '-'}</span>
                            <span className="whitespace-nowrap font-bold text-zinc-600">{line.unit || '-'}</span>
                            <span
                              className="whitespace-nowrap text-right font-mono font-bold text-amber-700"
                              title="Tổng SL đã lập lệnh sản xuất cho dòng này"
                            >
                              {formatNumber(getAllocatedQtyFromMap(allocatedQtyMap, order.orderCode, {
                                productId: line.productId,
                                productCode: line.productCode,
                                productionName: line.productionName,
                                stt: duplicateLineStt(productLines, index)
                              }), 3)}
                            </span>
                          </div>
                        </div>
                        {specText ? (
                          <div className="truncate whitespace-nowrap text-[11px] font-semibold text-zinc-400" title={specText}>
                            {specText}
                          </div>
                        ) : null}
                        {positiveRegionTotal(line.soLuongBac, line.soLuongTrung, line.soLuongNam) !== null ? (
                          <div className="truncate whitespace-nowrap text-[11px] font-bold text-sky-700">
                            Bắc {line.soLuongBac || 0} · Trung {line.soLuongTrung || 0} · Nam {line.soLuongNam || 0}
                          </div>
                        ) : null}
                        {conversionBadges.length > 0 ? (
                          <div className="flex flex-nowrap gap-1 overflow-hidden">
                            {conversionBadges.map(r => (
                              <span key={r.unit} className="shrink-0 whitespace-nowrap rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                                {formatNumber(r.value, r.unit.toLowerCase() === 'kg' ? 4 : 3)} {r.unit}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ) : isDeletedInList ? null : '-'}
                  </td>
                  <td
                    className="truncate whitespace-nowrap px-3 py-2.5 align-middle text-xs font-semibold text-zinc-600"
                    title={lineNote || undefined}
                  >
                    {lineNote || '-'}
                  </td>
                  {index === 0 ? (
                  <td rowSpan={rowSpan} data-keep-color className="px-3 py-2.5 align-top">
                    {/* Đơn đã xóa: chỉ Quản trị viên được thao tác (API khôi phục / xóa vĩnh viễn cũng chặn). */}
                    {!order.isDeleted || isAdmin ? (
                    <RowActionsMenu label={`Thao tác ${order.orderCode || 'đơn hàng'}`}>
                    <div className="flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => handlePrintOrder(order)}
                        title="In phiếu"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-emerald-700 transition hover:bg-emerald-50"
                      >
                        <Printer className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewingOrder(order)}
                        title="Xem"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition hover:bg-zinc-50"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      {canEdit && !order.isDeleted && !order.productionLocked ? (
                        <button
                          type="button"
                          onClick={() => openEditForm(order)}
                          title="Sửa"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-[#ef1b2d] transition hover:bg-red-50"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      ) : null}
                      {(canEdit || isAdmin) && !order.isDeleted && order.productionLocked && (
                        <button type="button" onClick={() => void openProductionDraft(order)}
                          className="whitespace-nowrap rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-bold text-amber-800">
                          {isAdmin && order.hasProductionDraft ? 'Xem nháp chờ duyệt' : 'Sửa nháp'}
                        </button>
                      )}
                      {canDelete && !order.isDeleted && !order.productionLocked ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteOrder(order)}
                          disabled={deletingOrderId === order.id}
                          title="Xóa (giữ lại, có thể khôi phục)"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {deletingOrderId === order.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      ) : null}
                      {order.isDeleted ? (
                        <button
                          type="button"
                          onClick={() => handleRestoreOrder(order)}
                          disabled={restoringOrderId === order.id}
                          title="Khôi phục đơn hàng"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 text-emerald-700 transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {restoringOrderId === order.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <RotateCcw className="h-4 w-4" />
                          )}
                        </button>
                      ) : null}
                      {order.isDeleted && !order.productionLocked ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteOrder(order, true)}
                          disabled={deletingOrderId === order.id}
                          title="Xóa vĩnh viễn (không thể khôi phục)"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-300 bg-rose-50 text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {deletingOrderId === order.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      ) : null}
                    </div>
                    </RowActionsMenu>
                    ) : null}
                  </td>
                  ) : null}
                </TableRow>
                  );
                })}
              </React.Fragment>
              );
            })}

            {!isLoadingOrders && filteredOrders.length === 0 && (
              <TableEmptyRow colSpan={cutOrdersOnly ? 10 : 11}>
                {showDeleted
                  ? 'Không có đơn hàng đã xóa.'
                  : 'Bảng don_hang chưa có dữ liệu hoặc không có đơn phù hợp bộ lọc.'}
              </TableEmptyRow>
            )}
          </TableBody>
        </TableShell>
      </div>
    </div>
  );
}

export { formatTimeCell } from '../_shared/recordHelpers';
