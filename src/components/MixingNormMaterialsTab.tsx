import { NVL_NO_GROUP_LABEL } from '../utils/nvlGroupCode';
import { useNvlGroupCodeOf } from './NvlGroupCode';
import { nvlIdentityKey } from '../utils/nvlDocument';
import { serializeNvlDocument } from '../utils/nvlDocument';
import { isIsoDate } from '../utils/isoDate';
import { VnCalendarPicker } from '../features/so-che-do-may';
import { compareNormCoverage, orderQuantity } from '../utils/mixingNormCoverage';
import { findReplacedNormProducts, type ReplacedNormProduct } from '../utils/mixingNormReplacedProducts';
import { orderProductLookupUrl } from '../utils/orderScope';
import { compareNormProductSize, resolveNormProductSize } from '../utils/mixingNormProductSize';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Layers3, Loader2, Pencil, Plus, Printer, Save, Search, Trash2, X } from 'lucide-react';
import { useTabAccess } from '../app/useTabAccess';
import { RowActionsMenu } from './shared/table';
import { SearchableSelect } from './shared/SearchableSelect';
import SearchableMultiSelect from './SearchableMultiSelect';
import MixingNormProductGroupModal, {
  type MixingNormGroupAddPayload,
  type MixingNormGroupProduct
} from './MixingNormProductGroupModal';
import {
  normalizeMixingProductionOrders,
  isMixingDoneOrderStatus,
  parseMixingProductBom,
  type MixingBomItem,
  type MixingProductionOrder
} from '../utils/mixingOrderAutofill';
import { buildOrderProductionName, parseDoDaiMLength } from '../utils/productProductionName';
import { isCuonProduct, isTamProduct } from '../features/_shared/orderHelpers';
import { filterMachinesByScope, machineInScope, useMyMachineScope } from '../features/_shared/machineScope';
import { waitForPrintImagesReady } from '../utils/printReady';
import {
  MixingNormRatioPrintBatch,
  toPrintDoc,
  type MixingNormRatioPrintDoc
} from './MixingNormRatioPrintSheet';
import { getProductionShiftOptions, normalizeShiftSettings } from '../utils/shiftSettings';
import { parseLocalizedNumber } from '../utils';
import { truncateTo4Decimals } from '../utils/weightTruncate';
import { convertProductQuantity, type ProductConversionFactors } from '../utils/productUnitConversion';
import {
  type WorkshopType,
  normalizeNhomVatTuPhuKey,
  isTapeOrStampMaterial,
  resolveWorkshopType,
  canonicalVthhFromWorkshop,
  canonicalVthhFromAmisCode,
  getProductCanonicalVthh,
  roundWeight4,
  calcAuxiliaryWeight,
  getAllowedSecondaryGroups,
  filterSecondaryMaterialOptions,
  pickPreferredMainMaterials,
  pickPreferredSecondaryMaterials,
  formatMixingNormSlipName,
  normalizeMixingSlipOrderCodes,
  hasMixingNormMaterialWeightChanges,
  collectWorkshopPxLabels
} from '../utils/mixingNormAuxiliary';

function buildMixingNormLsxDhRef(orderCode?: string | null, salesOrderCode?: string | null) {
  const lsx = String(orderCode ?? '').trim();
  const dh = String(salesOrderCode ?? '').trim();
  if (lsx && dh && lsx !== dh) return `${lsx}/${dh}`;
  return lsx || dh || '';
}

/** Tên lệnh SX hiển thị trong tên PTĐM: ưu tiên ten_lenh_sx, fallback mã lệnh. */
export function resolveMixingOrderDisplayName(order: { orderCode?: string | null; orderName?: string | null }): string {
  const name = String(order.orderName ?? '').trim();
  if (name) return name;
  return String(order.orderCode ?? '').trim();
}

function buildMixingNormSlipNameFromContext(params: {
  machineName?: string | null;
  machine?: string | null;
  orderNames?: string | null;
  maLenhSx?: string | null;
  salesOrderCode?: string | null;
  ngay?: string | null;
  ca?: string | null;
}) {
  const tenMay = String(params.machineName ?? params.machine ?? '').trim();
  const tenLenh = String(params.orderNames ?? '').trim()
    || buildMixingNormLsxDhRef(params.maLenhSx, params.salesOrderCode);
  return formatMixingNormSlipName(tenMay, tenLenh);
}

export {
  type WorkshopType,
  normalizeNhomVatTuPhuKey,
  isTapeOrStampMaterial,
  resolveWorkshopType,
  canonicalVthhFromWorkshop,
  getProductCanonicalVthh,
  calcAuxiliaryWeight,
  getAllowedSecondaryGroups
};

export type MixingNormLine = {
  material_id?: string;
  ma_nvl: string;
  ten_nvl: string;
  ten_nvl_san_xuat?: string;
  phan_loai?: string;
  /** Legacy snapshot key retained for historical mixing norms. */
  kho_ngam_dinh?: string;
  gia_tri: number | null;
  don_vi: string;
  /** kg — %: tong_tl × giá trị / 100; đơn vị kg: = giá trị */
  khoi_luong: number | null;
  /** % so với Định lượng 1 cối trộn tiêu chuẩn = giá trị (kg) / dinh_luong_coi × 100 */
  ty_le_coi?: number | null;
  /** % so với Tổng SL cả phiếu — bằng ty_le_coi vì tỷ lệ phối trộn không đổi theo mẻ */
  ty_le_tong?: number | null;
  /** Tổng trọng lượng NVL này cần cho cả SP (kg) = ty_le_tong × tong_trong_luong / 100 */
  tong_khoi_luong?: number | null;
  nhom_vthh?: string;
};

export type MixingNormProduct = {
  ma_sp: string;
  /** Stable catalog identity; ma_sp/ma_amis are display/search values only. */
  san_pham_id?: string;
  san_pham_ids?: string[];
  /** Biến thể (tên ghép + ghi chú) song song với san_pham_ids — rỗng = SP không phân biệt biến thể. */
  san_pham_variants?: string[];
  ten_sp: string;
  /** Tên ghép hiển thị trên phiếu in (ưu tiên hơn ten_san_xuat). */
  ten_san_xuat?: string;
  tong_trong_luong: number | null;
  ghi_chu: string;
  ty_le_hao_hut?: number | null;
  so_luong_goc?: number | null;
  dinh_luong_coi?: number | null;
  so_lan_tron?: number;
  lan_tron?: Array<{ lan: number; tong_trong_luong: number | null; nvl: MixingNormLine[] }>;
  chi_tiet: MixingNormLine[];
  /** NVL phụ được khai báo riêng theo từng sản phẩm, không tham gia cối trộn chuẩn. */
  nvl_phu?: MixingNormLine[];
  /** Đánh dấu dòng chỉ chứa NVL phụ (không phải công thức cối trộn). */
  loai?: string;
};

export type MixingNormRow = {
  id: string;
  id_phieu_tron_dm_ban_dau?: string;
  ten_phieu?: string;
  ngay: string;
  ca: string;
  ma_lenh_sx: string;
  /** Máy của phiếu (chọn tay, mặc định theo máy chung của các lệnh SX). */
  may: string;
  ghi_chu: string;
  products: MixingNormProduct[];
  created_at?: string;
};

type MaterialOption = {
  id: string;
  code: string;
  mainCode: string;
  name: string;
  productionName: string;
  unit: string;
  donViGoc?: string;
  phanLoai: string;
  /** Tên kho vật lý trên kho_nvl.ten_kho. */
  warehouse: string;
  nhomVatTuPhu?: string;
  rollWidth?: number | null;
};

type ProductOption = {
  id: string;
  code: string;
  amisCode?: string;
  newCode?: string;
  name: string;
  tenSanXuat?: string;
  productionName?: string;
  totalWeight?: number | null;
  wastePercent?: number;
  nhomVthh?: string;
  mang?: string;
  hangPhe?: string;
  doLi?: string;
  width?: number | null;
  zem?: string;
  dinhMucKg?: string;
  doDaiM?: string;
  /** Khổ rộng (m) — do_day_m / kho_rong. */
  doDayM?: string;
  mau?: string;
  tcmb?: boolean | string;
  tcmn?: string;
  giaRe?: string;
  np?: string;
  off?: string;
  nplItems?: MixingBomItem[];
  /** Khóa chọn: `san_pham_id` hoặc `san_pham_id§biến thể` khi cùng SP có nhiều tên ghép/ghi chú. */
  selectionKey?: string;
  /** Ghi chú dòng lệnh SX — hiện kèm nhãn khi SP có nhiều biến thể. */
  variantNote?: string;
  /** Số thứ tự dòng trong lệnh SX, vd `#3` (nhiều lệnh: `LSX-001 #3`) — hiện ở đầu nhãn mọi sản phẩm của lệnh. */
  linePrefix?: string;
  /** Quy cách m dài trên dòng lệnh SX. */
  cutLengthM?: number | null;
};

type MixingProductConversion = ProductConversionFactors & {
  maSp: string;
  maAmis: string;
  donViTinh: string;
};

type LineForm = {
  key: string;
  materialId: string;
  maNvl: string;
  tenNvl: string;
  tenNvlSanXuat: string;
  giaTri: string;
  donVi: string;
  phanLoai: string;
  nhomVthh?: string;
};

function secondaryMaterialCategory(line: LineForm, material?: MaterialOption): string {
  return normalizeNhomVatTuPhuKey([
    material?.nhomVatTuPhu,
    line.tenNvlSanXuat,
    line.tenNvl,
    line.maNvl
  ].filter(Boolean).join(' '));
}

type ProductForm = {
  key: string;
  /** Các mã SP được chọn trong ô "Mã sản phẩm" — có thể chọn nhiều SP dùng chung 1 công thức trộn. */
  maSpCodes: string[];
  maSpIds: string[];
  /** Chuỗi mã SP nối bằng dấu phẩy — dùng để lưu/so trùng, tương thích ma_sp dạng string. */
  maSp: string;
  tenSp: string;
  tongTrongLuong: string;
  haoHut: string;
  soLuongGoc: string;
  soLuongTuDong: boolean;
  dinhLuongCoi: string;
  ghiChu: string;
  /** Danh sách NVL của 1 cối trộn tiêu chuẩn — dùng chung cho mọi cối, không nhập riêng theo lần. */
  lines: LineForm[];
  /** Đánh dấu block đã có dữ liệu NVL được lưu để không ghi đè khi đổi mã sản phẩm. */
  nvlFilled: boolean;
};

type SecondaryProductForm = {
  key: string;
  /** Nhiều SP dùng chung một danh sách NVL phụ — giống block NVL chính. */
  maSpCodes: string[];
  maSpIds: string[];
  maSp: string;
  lines: LineForm[];
};

type NormForm = {
  /** Ngày phiếu — tự điền (ngày hôm nay khi tạo mới), không còn ô chọn. */
  ngay: string;
  /** Nhiều lệnh SX nối bằng dấu phẩy (text) — 1 phiếu cho nhiều lệnh. */
  maLenhSx: string;
  /** Máy của phiếu — mặc định theo máy chung của các lệnh đã chọn. */
  may: string;
  /** Ghi chú chung — giữ lại khi sửa, phiếu mới để trống (không còn ô nhập). */
  ghiChu: string;
  products: ProductForm[];
  secondaryProducts: SecondaryProductForm[];
};

const inputClass =
  'h-10 w-full rounded-lg border border-zinc-200 bg-white px-2 text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10';

export const CANONICAL_NHOM_VTHH = ['TP; PX Rỗng', 'TP; PX Đặc', 'TP; PX Sóng'] as const;

/** Khóa chọn SP = `san_pham_id` (SP chỉ có 1 biến thể) hoặc `san_pham_id§<biến thể>` (cùng SP khác tên ghép / ghi chú). */
const VARIANT_SEP = '§';

function splitSelectionKey(key: string): { id: string; variant: string } {
  const text = String(key ?? '').trim();
  const index = text.indexOf(VARIANT_SEP);
  return index < 0 ? { id: text, variant: '' } : { id: text.slice(0, index), variant: text.slice(index + 1) };
}

function baseProductId(key: string): string {
  return splitSelectionKey(key).id;
}

function getCatalogProductCanonicalVthh(
  product?: Pick<ProductOption, 'nhomVthh' | 'productionName' | 'tenSanXuat' | 'name' | 'amisCode' | 'code' | 'newCode'>
): string | null {
  if (!product) return null;
  // Some catalog rows have no VTHH group; the production/product name still
  // identifies Đặc, Sóng, or Rỗng and should drive the auxiliary VTHH default.
  for (const value of [product.nhomVthh, product.productionName, product.tenSanXuat, product.name]) {
    const canonical = getProductCanonicalVthh(String(value || '').trim());
    if (canonical) return canonical;
  }
  for (const code of [product.amisCode, product.code, product.newCode]) {
    const fromAmis = canonicalVthhFromAmisCode(code);
    if (fromAmis) return fromAmis;
  }
  return null;
}

export function getSecondaryProductVthhGroups(
  product: Pick<SecondaryProductForm, 'maSpCodes' | 'maSpIds'>,
  catalogProductsById: Map<string, ProductOption>,
  catalogProducts: ProductOption[]
): string[] {
  const set = new Set<string>();
  for (const id of product.maSpIds) {
    const cat = catalogProductsById.get(id) || catalogProductsById.get(baseProductId(id));
    const v = getCatalogProductCanonicalVthh(cat);
    if (v) set.add(v);
  }
  for (const code of product.maSpCodes) {
    const cat = findCatalogProductByAnyCode(catalogProducts, code);
    const v = getCatalogProductCanonicalVthh(cat) || canonicalVthhFromAmisCode(code);
    if (v) set.add(v);
  }
  return [...set];
}

/** VTHH mặc định cho Băng dính/Tem: 1 nhóm duy nhất từ SP phụ, không thì suy từ PX SP phụ/chính. */
export function resolveDefaultSecondaryVthh(
  secondaryProduct: Pick<SecondaryProductForm, 'maSpCodes' | 'maSpIds'>,
  formProducts: Array<Pick<ProductForm, 'maSpCodes' | 'maSpIds'>>,
  catalogProductsById: Map<string, ProductOption>,
  catalogProducts: ProductOption[]
): string {
  const groups = getSecondaryProductVthhGroups(secondaryProduct, catalogProductsById, catalogProducts);
  if (groups.length === 1) return groups[0];
  if (groups.length > 1) return '';
  const workshop = resolveSecondaryWorkshopType(
    secondaryProduct as SecondaryProductForm,
    formProducts as ProductForm[],
    catalogProductsById,
    catalogProducts
  );
  return canonicalVthhFromWorkshop(workshop);
}

function hashVariantText(text: string): string {
  let hash = 5381;
  for (const ch of text) hash = ((hash * 33) ^ ch.charCodeAt(0)) >>> 0;
  return hash.toString(36);
}

/**
 * Khóa riêng của một dòng lệnh SX = mã lệnh + STT (duy nhất; không đổi khi sửa tên ghép/ghi chú).
 * Dòng cũ thiếu STT dùng vị trí trong danh sách; thiếu cả hai thì quay về tên ghép + ghi chú.
 */
function orderLineVariant(
  line: { productionName?: string; ghiChu?: string; stt?: number; orderCode?: string },
  index?: number
): string {
  const norm = (value?: string) => String(value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');
  const stt = Number(line.stt) > 0 ? Number(line.stt) : null;
  const seed = stt !== null ? `s${stt}` : index !== undefined ? `i${index + 1}` : null;
  if (seed !== null) return hashVariantText(`${norm(line.orderCode)}|${seed}`);
  return hashVariantText(`${norm(line.productionName)}|${norm(line.ghiChu)}`);
}

const emptyLine = (defaultNhomVthh = ''): LineForm => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  materialId: '',
  maNvl: '',
  tenNvl: '',
  tenNvlSanXuat: '',
  giaTri: '',
  donVi: 'kg',
  phanLoai: '',
  nhomVthh: defaultNhomVthh
});

const emptyProduct = (): ProductForm => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  maSpCodes: [],
  maSpIds: [],
  maSp: '',
  tenSp: '',
  tongTrongLuong: '',
  haoHut: '0',
  soLuongGoc: '',
  soLuongTuDong: false,
  dinhLuongCoi: '',
  ghiChu: '',
  lines: [emptyLine()],
  nvlFilled: false
});

const emptySecondaryProduct = (): SecondaryProductForm => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  maSpCodes: [],
  maSpIds: [],
  maSp: '',
  lines: [emptyLine()]
});

function computeMixingRoundCount(tongTrongLuong: number, dinhLuongCoi: number) {
  return tongTrongLuong > 0 && dinhLuongCoi > 0 ? Math.ceil(tongTrongLuong / dinhLuongCoi) : 1;
}

function roundPercent(value: number) {
  return Math.round(value * 100) / 100;
}

/** % Cối trộn = giá trị / Định lượng 1 cối trộn mẫu tiêu chuẩn; % Tổng SL giữ nguyên vì tỷ lệ không đổi theo mẻ. */
function computeNplPercents(
  giaTri: number | null,
  donVi: 'kg' | '%',
  dinhLuongCoi: number,
  tongTrongLuong: number | null
): { ty_le_coi: number | null; ty_le_tong: number | null; tong_khoi_luong: number | null } {
  if (giaTri === null || !Number.isFinite(giaTri)) {
    return { ty_le_coi: null, ty_le_tong: null, tong_khoi_luong: null };
  }
  const ty_le_coi = donVi === '%'
    ? roundPercent(giaTri)
    : dinhLuongCoi > 0
      ? roundPercent((giaTri / dinhLuongCoi) * 100)
      : null;
  const ty_le_tong = ty_le_coi;
  // Không làm tròn 2 số ở đây — tổng ngoài danh sách lấy tongTrongLuong; dòng chỉ cắt 4 số lẻ.
  const tong_khoi_luong = ty_le_tong !== null && tongTrongLuong
    ? truncateTo4Decimals((ty_le_tong / 100) * tongTrongLuong)
    : null;
  return { ty_le_coi, ty_le_tong, tong_khoi_luong };
}

/**
 * ĐV của NVL trong cối trộn tiêu chuẩn luôn là kg — dòng cũ lưu dạng % (định lượng cối lúc đó)
 * được quy đổi sang kg; nếu chưa biết định lượng cối thì để trống cho người dùng tự nhập.
 */
function toKgLineForm(line: LineForm, dinhLuongCoi: number): LineForm {
  if (line.donVi !== '%') return line.donVi === 'kg' ? line : { ...line, donVi: 'kg' };
  const percent = parseNumberOrNull(line.giaTri);
  const kg = percent !== null && dinhLuongCoi > 0 ? roundMixing((percent / 100) * dinhLuongCoi) : null;
  return { ...line, donVi: 'kg', giaTri: kg !== null ? String(kg) : '' };
}

function matchMaterialInPool(
  pool: MaterialOption[],
  ref: { id?: string; code: string; name?: string; productionName?: string }
): MaterialOption | undefined {
  const id = String(ref.id || '').trim();
  if (id) {
    const byId = pool.find(item => item.id === id);
    if (byId) return byId;
  }
  const code = normalizeProductLookupKey(ref.code);
  if (!code) return undefined;
  const productionName = String(ref.productionName || '').trim();
  const sameCode = pool.filter(item => normalizeProductLookupKey(item.code) === code);
  const candidates = sameCode.filter(item => !productionName || item.productionName.trim() === productionName);
  return candidates.length === 1 ? candidates[0] : undefined;
}

function normToday() {
  const date = new Date();
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part, index) =>
    String(part).padStart(index === 0 ? 4 : 2, '0')).join('-');
}

const emptyForm = (): NormForm => ({
  ngay: normToday(),
  maLenhSx: '',
  may: '',
  ghiChu: '',
  products: [emptyProduct()],
  secondaryProducts: []
});

function productToForm(
  product: MixingNormProduct,
  idHint = '',
  mainPool: MaterialOption[] = []
): ProductForm {
  const baseLines = product.chi_tiet.length > 0
    ? product.chi_tiet.map(line => {
        const mat = matchMaterialInPool(mainPool, {
          id: line.material_id,
          code: line.ma_nvl,
          name: line.ten_nvl,
          productionName: line.ten_nvl_san_xuat || ''
        });
        return toKgLineForm(
          {
            key: `${idHint}-${line.ma_nvl}-${Math.random().toString(36).slice(2, 6)}`,
            materialId: mat?.id || '',
            maNvl: line.ma_nvl,
            tenNvl: line.ten_nvl,
            tenNvlSanXuat: line.ten_nvl_san_xuat || '',
            phanLoai: mat?.phanLoai || 'Nguyên vật liệu chính',
            giaTri: line.gia_tri === null || line.gia_tri === undefined ? '' : String(line.gia_tri),
            donVi: line.don_vi === '%' ? '%' as const : 'kg' as const
          },
          product.dinh_luong_coi ?? 0
        );
      })
    : [emptyLine()];
  return {
    key: `${idHint}-${product.ma_sp}-${Math.random().toString(36).slice(2, 6)}`,
    maSpCodes: product.ma_sp
      .split(',')
      .map(code => code.trim())
      .filter(Boolean),
    maSpIds: (Array.isArray(product.san_pham_ids)
      ? product.san_pham_ids.map(id => String(id).trim()).filter(Boolean)
      : product.san_pham_id
        ? [String(product.san_pham_id).trim()]
        : []
    ).map((id, index) => {
      const variant = String(product.san_pham_variants?.[index] ?? '').trim();
      return variant ? `${id}${VARIANT_SEP}${variant}` : id;
    }),
    maSp: product.ma_sp,
    tenSp: product.ten_sp,
    tongTrongLuong:
      product.tong_trong_luong === null || product.tong_trong_luong === undefined
        ? ''
        : String(product.tong_trong_luong),
    haoHut: product.ty_le_hao_hut == null ? '0' : String(product.ty_le_hao_hut),
    soLuongGoc: product.so_luong_goc == null ? '0' : String(product.so_luong_goc),
    soLuongTuDong: product.so_luong_goc != null,
    dinhLuongCoi: product.dinh_luong_coi == null ? '' : String(product.dinh_luong_coi),
    ghiChu: product.ghi_chu || '',
    lines: baseLines,
    nvlFilled: true
  };
}

function normalizeMaterials(data: unknown): MaterialOption[] {
  const rows = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { materials?: unknown }).materials)
      ? (data as { materials: unknown[] }).materials
      : [];

  const mapped = rows
    .map((item): MaterialOption | null => {
      if (!item || typeof item !== 'object') return null;
      const row = item as Record<string, unknown>;
      const code = String(row.ma_npl ?? row.ma_nvl ?? row.code ?? '').trim();
      const name = String(row.ten_npl ?? row.ten_nvl ?? row.name ?? '').trim();
      const productionName = String(row.ten_nvl_sx ?? row.productionName ?? '').trim();
      if (!code && !name) return null;
      const unitRaw = String(row.don_vi ?? 'kg').trim();
      return {
        id: String(row.id ?? '').trim() || `${code}|${name}|${productionName}`,
        code,
        mainCode: String(row.ma_nhom ?? '').trim() || NVL_NO_GROUP_LABEL,
        name,
        productionName,
        unit: unitRaw === '%' ? '%' : 'kg',
        donViGoc: unitRaw || 'kg',
        phanLoai: String(row.phan_loai ?? row.kho_ngam_dinh ?? '').trim(),
        warehouse: String(row.ten_kho ?? row.warehouse ?? '').trim(),
        nhomVatTuPhu: String(row.nhom_vat_tu_phu ?? '').trim(),
        rollWidth: parseNumberOrNull(row.kho_cuon)
      };
    })
    .filter((item): item is MaterialOption => Boolean(item));

  const byIdentity = new Map<string, MaterialOption>();
  for (const item of mapped) {
    const identity = item.id || `${item.code}|${item.name}|${item.productionName}`;
    if (!byIdentity.has(identity)) byIdentity.set(identity, item);
  }
  return [...byIdentity.values()].sort((a, b) =>
    `${a.code} ${a.name} ${a.productionName}`.localeCompare(`${b.code} ${b.name} ${b.productionName}`, 'vi')
  );
}

function normalizeCatalogProducts(data: unknown): ProductOption[] {
  const rows = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { products?: unknown }).products)
      ? (data as { products: unknown[] }).products
      : [];

  const byIdentity = new Map<string, ProductOption>();
  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const code = String(
      row.ma_sp ?? row.productCode ?? row.code ?? row.ma_hang ?? ''
    ).trim();
    const name = String(
      row.ten_sp ?? row.productName ?? row.name ?? row.ten_hang ?? ''
    ).trim();
    const id = String(row.id ?? '').trim();
    if (!id || (!code && !name)) continue;
    const key = id;
    if (!byIdentity.has(key)) byIdentity.set(key, {
      id,
      code: code || name,
      amisCode: String(row.ma_amis ?? row.amisCode ?? '').trim(),
      newCode: String(row.ma_sp_moi ?? row.newCode ?? '').trim(),
      name: name || code,
      tenSanXuat: String(row.ten_san_xuat ?? row.tenSanXuat ?? '').trim(),
      productionName:
        String(row.ten_san_xuat ?? row.productionName ?? '').trim() ||
        buildOrderProductionName(String(row.ten_san_xuat ?? row.tenSanXuat ?? '').trim(), {
          nhomVthh: String(row.nhom_vthh ?? row.group ?? '').trim(),
          maAmis: String(row.ma_amis ?? row.amisCode ?? '').trim()
        }) ||
        undefined,
      totalWeight: parseNumberOrNull(row.tong_trong_luong ?? row.totalWeight),
      wastePercent: parseNumberOrNull(row.ty_le_hao_hut ?? row.wastePercent) ?? 0,
      nhomVthh: String(row.nhom_vthh ?? row.group ?? '').trim(),
      mang: String(row.mang ?? '').trim(),
      hangPhe: String(row.hang_phe ?? row.hangPhe ?? '').trim(),
      width: parseNumberOrNull(row.kho_rong ?? row.kho ?? row.width),
      doLi: String(row.do_li ?? row.doLi ?? '').trim(),
      doDayM: String(row.kho_rong ?? row.do_day_m ?? row.doDayM ?? row.khoRong ?? '').trim(),
      zem: String(row.zem ?? '').trim(),
      dinhMucKg: String(row.dinh_muc_kg ?? row.dinhMucKg ?? '').trim(),
      doDaiM: String(row.do_dai_m ?? row.doDaiM ?? '').trim(),
      mau: String(row.mau ?? '').trim(),
      tcmb: row.tcmb === true || row.tcmb === 'TCMB' || row.tcmb === 'true' ? true : String(row.tcmb ?? '').trim(),
      tcmn: String(row.tcmn ?? '').trim(),
      giaRe: String(row.gia_re ?? row.giaRe ?? '').trim(),
      np: String(row.np ?? '').trim(),
      off: String(row.off ?? '').trim(),
      // This screen does not autofill BOMs. Avoid parsing a potentially large
      // JSON payload for every catalog row just to render the picker.
      nplItems: []
    });
  }
  return [...byIdentity.values()].sort((a, b) =>
    `${a.code} ${a.tenSanXuat || a.name}`.localeCompare(`${b.code} ${b.tenSanXuat || b.name}`, 'vi')
  );
}

function parseNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const n = parseLocalizedNumber(value);
  return Number.isFinite(n) ? n : null;
}

/** Giới hạn số chữ số sau dấu thập phân theo quy ước dấu chấm. */
function limitDecimalPlaces(value: string, maxPlaces = 4): string {
  const dotIndex = value.indexOf('.');
  if (dotIndex < 0) return value;
  const integerPart = value.slice(0, dotIndex);
  const fractionPart = value.slice(dotIndex + 1).replace(/\./g, '');
  return `${integerPart}.${fractionPart.slice(0, maxPlaces)}`;
}

function hasTooManyDecimalPlaces(value: string, maxPlaces = 4): boolean {
  const dotIndex = value.indexOf('.');
  return dotIndex >= 0 && value.slice(dotIndex + 1).replace(/\./g, '').length > maxPlaces;
}

/** Khối lượng (kg): % → tổng TL × % / 100; kg → = giá trị. */
export function calcNvlKhoiLuong(
  tongTrongLuong: number | null,
  giaTri: number | null,
  donVi: string
): number | null {
  if (giaTri === null || !Number.isFinite(giaTri)) return null;
  if (String(donVi || '').trim() === '%') {
    if (tongTrongLuong === null || !Number.isFinite(tongTrongLuong)) return null;
    return (tongTrongLuong * giaTri) / 100;
  }
  return giaTri;
}

function formatKhoiLuongDisplay(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 4,
    minimumFractionDigits: 0
  }).format(truncateTo4Decimals(value))} kg`;
}

function formatGiaTriDisplay(value: number | null | undefined, unit: string): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 }).format(value)} ${unit || 'kg'}`;
}

function normalizeProductLookupKey(value: string) {
  return value.trim().toLocaleLowerCase('vi').replace(/\s+/g, '');
}

/** Ô đã chọn giữ rõ kho để phân biệt các NVL có cùng mã. */
function materialSelectedLabel(item: Pick<MaterialOption, 'mainCode' | 'warehouse'>) {
  const code = item.mainCode.trim();
  const warehouse = item.warehouse.trim();
  return warehouse ? `${code} · ${warehouse}` : code;
}

/** Dropdown: mã và tên sản xuất. Không có tên sản xuất thì dùng tên NVL. */
function materialDropdownLabel(item: Pick<MaterialOption, 'mainCode' | 'name' | 'productionName' | 'warehouse'> & { nhomVatTuPhu?: string }) {
  const detail = item.productionName.trim() || item.name.trim();
  const base = [item.mainCode.trim(), detail].filter(Boolean).join(' - ');
  const tags = [item.nhomVatTuPhu, item.warehouse].map(value => String(value || '').trim()).filter(Boolean);
  return tags.length > 0 ? `${base} (${tags.join(' · ')})` : base;
}


/**
 * Trùng NVL: cùng mã (hoặc cùng tên) chỉ bị chặn khi tên NVL sản xuất cũng giống nhau.
 * Cùng mã + một dòng có tên SX, dòng kia để trống → không trùng.
 */
function isDuplicateMixingMaterialLine(
  a: Pick<LineForm, 'materialId' | 'maNvl' | 'tenNvl' | 'tenNvlSanXuat'> & { nhomVthh?: string },
  b: Pick<LineForm, 'materialId' | 'maNvl' | 'tenNvl' | 'tenNvlSanXuat'> & { nhomVthh?: string },
  isSecondary = false
) {
  const aId = String(a.materialId || '').trim();
  const bId = String(b.materialId || '').trim();
  if (aId && bId && aId !== bId) return false;
  const aCode = normalizeProductLookupKey(a.maNvl);
  const bCode = normalizeProductLookupKey(b.maNvl);
  const sameCode = Boolean(aCode && aCode === bCode);
  if (!sameCode) return false;
  if (normalizeProductLookupKey(a.tenNvlSanXuat) !== normalizeProductLookupKey(b.tenNvlSanXuat)) return false;
  if (isSecondary) {
    if (normalizeProductLookupKey(a.nhomVthh || '') !== normalizeProductLookupKey(b.nhomVthh || '')) {
      return false;
    }
  }
  return true;
}

function findDuplicateMixingMaterialLine(lines: LineForm[], isSecondary = false) {
  const filled = lines.filter(line => line.maNvl.trim() || line.tenNvl.trim());
  for (let index = 1; index < filled.length; index += 1) {
    const line = filled[index];
    const duplicated = filled.slice(0, index).some(previous => isDuplicateMixingMaterialLine(previous, line, isSecondary));
    if (duplicated) return line;
  }
  return null;
}

function productOptionLookupKeys(option: Pick<ProductOption, 'code' | 'amisCode' | 'newCode'>) {
  return [option.code, option.amisCode ?? '', option.newCode ?? '']
    .map(normalizeProductLookupKey)
    .filter(Boolean);
}

function expandProductCodeLookupKeys(
  codes: string[],
  optionsByCode: Map<string, ProductOption>
) {
  const keys = new Set<string>();
  for (const code of codes) {
    const key = normalizeProductLookupKey(code);
    if (!key) continue;
    keys.add(key);
    const option = optionsByCode.get(key);
    if (option) productOptionLookupKeys(option).forEach(item => keys.add(item));
  }
  return keys;
}

const PX_MARK_CLASS: Record<string, string> = {
  Sóng: 'border-sky-200 bg-sky-50 text-sky-900',
  Đặc: 'border-amber-200 bg-amber-50 text-amber-900',
  Rỗng: 'border-emerald-200 bg-emerald-50 text-emerald-900'
};

function PxTypeMarks({ labels }: { labels: string[] }) {
  if (labels.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1 align-middle">
      {labels.map(label => (
        <span
          key={label}
          className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-black normal-case leading-none tracking-normal ${PX_MARK_CLASS[label] || 'border-zinc-200 bg-zinc-50 text-zinc-700'}`}
        >
          {label}
        </span>
      ))}
    </span>
  );
}

function pxLabelsForCatalogHit(hit: { nhomVthh?: string; productionName?: string; tenSanXuat?: string; name?: string } | undefined): string[] {
  if (!hit) return [];
  const fromGroup = collectWorkshopPxLabels([hit.nhomVthh]);
  if (fromGroup.length > 0) return fromGroup;
  return collectWorkshopPxLabels([hit.productionName, hit.tenSanXuat, hit.name]);
}

function pxLabelsForNormProduct(
  product: Pick<MixingNormProduct, 'san_pham_id' | 'san_pham_ids' | 'ma_sp' | 'ten_sp' | "ten_san_xuat">,
  catalogById: Map<string, ProductOption>,
  catalogProducts: ProductOption[]
): string[] {
  const ids = [product.san_pham_id, ...(product.san_pham_ids || [])]
    .map(id => baseProductId(String(id || '')))
    .filter(Boolean);
  const fromIds = collectWorkshopPxLabels(ids.flatMap(id => pxLabelsForCatalogHit(catalogById.get(id))));
  if (fromIds.length > 0) return fromIds;
  const fromCodes = collectWorkshopPxLabels(
    String(product.ma_sp || '')
      .split(/[,;/]+/)
      .flatMap(code => pxLabelsForCatalogHit(findCatalogProductByAnyCode(catalogProducts, code.trim())))
  );
  if (fromCodes.length > 0) return fromCodes;
  return collectWorkshopPxLabels([product.ten_san_xuat, product.ten_sp]);
}

function pxLabelsForProductOption(option: Pick<ProductOption, 'nhomVthh' | "productionName" | 'tenSanXuat' | 'name'>): string[] {
  return pxLabelsForCatalogHit(option);
}

type CatalogProductCodeIndex = {
  byCode: Map<string, ProductOption>;
  byNewCode: Map<string, ProductOption>;
  byAmisCode: Map<string, ProductOption[]>;
};

const catalogProductCodeIndexes = new WeakMap<ProductOption[], CatalogProductCodeIndex>();

function getCatalogProductCodeIndex(products: ProductOption[]): CatalogProductCodeIndex {
  const cached = catalogProductCodeIndexes.get(products);
  if (cached) return cached;

  const index: CatalogProductCodeIndex = {
    byCode: new Map(),
    byNewCode: new Map(),
    byAmisCode: new Map()
  };
  for (const product of products) {
    const code = normalizeProductLookupKey(product.code || '');
    const newCode = normalizeProductLookupKey(product.newCode || '');
    const amisCode = normalizeProductLookupKey(product.amisCode || '');
    if (code && !index.byCode.has(code)) index.byCode.set(code, product);
    if (newCode && !index.byNewCode.has(newCode)) index.byNewCode.set(newCode, product);
    if (amisCode) {
      const matches = index.byAmisCode.get(amisCode);
      if (matches) matches.push(product);
      else index.byAmisCode.set(amisCode, [product]);
    }
  }
  catalogProductCodeIndexes.set(products, index);
  return index;
}

function findCatalogProductByAnyCode(products: ProductOption[], value: string) {
  const key = normalizeProductLookupKey(value);
  if (!key) return undefined;
  const index = getCatalogProductCodeIndex(products);
  const byMaSp = index.byCode.get(key);
  if (byMaSp) return byMaSp;
  const byNewCode = index.byNewCode.get(key);
  if (byNewCode) return byNewCode;
  const amisMatches = index.byAmisCode.get(key) || [];
  if (amisMatches.length === 1) return amisMatches[0];
  return amisMatches[0];
}

function findCatalogProductForProductionLine(
  products: ProductOption[],
  line: Pick<MixingProductionOrder['productLines'][number], 'productId' | 'productCode' | 'productName' | 'productionName'>
) {
  const productId = line.productId?.trim();
  if (productId) {
    const byId = products.find(product => product.id === productId);
    if (byId) return byId;
  }
  const codeKey = normalizeProductLookupKey(line.productCode);
  const matches = products.filter(product =>
    [product.code, product.amisCode ?? '', product.newCode ?? '']
      .some(code => normalizeProductLookupKey(code) === codeKey)
  );
  const productName = line.productName.trim().toLocaleLowerCase('vi');
  const productionName = line.productionName.trim().toLocaleLowerCase('vi');
  const byProductionName = productionName
    ? matches.find(product =>
      (product.tenSanXuat || '').trim().toLocaleLowerCase('vi') === productionName)
    : undefined;
  const byProductName = productName
    ? matches.find(product => product.name.trim().toLocaleLowerCase('vi') === productName)
    : undefined;
  const byStoredNames = byProductionName || byProductName;
  // The id is the stable identity when several catalog rows share an
  // AMIS/new code. Resolve it first so the picker and waste breakdown use
  // the same product row.
  if (byStoredNames) return byStoredNames;
  return products.find(product => normalizeProductLookupKey(product.code) === codeKey)
    || products.find(product => normalizeProductLookupKey(product.newCode || '') === codeKey)
    || matches[0];
}

/** Trọng lượng / SL kg trên form PTĐM: cắt 4 số lẻ, không làm tròn. */
function roundMixing(value: number) {
  return truncateTo4Decimals(value);
}

function parseLiSortValue(raw: string): number {
  const text = String(raw || '')
    .trim()
    .replace(/\s*li\s*$/iu, '')
    .replace(',', '.');
  const n = Number(text);
  return Number.isFinite(n) && n > 0 ? n : Number.POSITIVE_INFINITY;
}

/** Sort SP theo độ khổ (m) → độ li → mã. */
function compareByKhoThenLi(
  a: { doDayM?: string; doLi?: string; code?: string; name?: string },
  b: { doDayM?: string; doLi?: string; code?: string; name?: string }
) {
  const khoA = parseDoDaiMLength(String(a.doDayM || '')) ?? Number.POSITIVE_INFINITY;
  const khoB = parseDoDaiMLength(String(b.doDayM || '')) ?? Number.POSITIVE_INFINITY;
  if (khoA !== khoB) return khoA - khoB;
  const liA = parseLiSortValue(String(a.doLi || ''));
  const liB = parseLiSortValue(String(b.doLi || ''));
  if (liA !== liB) return liA - liB;
  const byCode = String(a.code || '').localeCompare(String(b.code || ''), 'vi');
  if (byCode !== 0) return byCode;
  return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
}

function resolveSecondaryWorkshopType(
  secondaryProduct: SecondaryProductForm,
  formProducts: ProductForm[],
  catalogProductsById: Map<string, ProductOption>,
  catalogProducts: ProductOption[]
): WorkshopType {
  // 1. Kiểm tra các mã SP được chọn trong khối NVL phụ
  for (const id of secondaryProduct.maSpIds) {
    const catalog = catalogProductsById.get(id) || catalogProductsById.get(baseProductId(id));
    const canonicalVthh = getCatalogProductCanonicalVthh(catalog);
    if (canonicalVthh) {
      const type = resolveWorkshopType(canonicalVthh);
      if (type !== 'unknown') return type;
    }
  }
  for (const code of secondaryProduct.maSpCodes) {
    const catalog = findCatalogProductByAnyCode(catalogProducts, code);
    const canonicalVthh = getCatalogProductCanonicalVthh(catalog) || canonicalVthhFromAmisCode(code);
    if (canonicalVthh) {
      const type = resolveWorkshopType(canonicalVthh);
      if (type !== 'unknown') return type;
    }
  }

  // 2. Dự phòng: Lấy theo sản phẩm chính của phiếu trộn
  for (const p of formProducts) {
    for (const id of p.maSpIds) {
      const catalog = catalogProductsById.get(id) || catalogProductsById.get(baseProductId(id));
      const canonicalVthh = getCatalogProductCanonicalVthh(catalog);
      if (canonicalVthh) {
        const type = resolveWorkshopType(canonicalVthh);
        if (type !== 'unknown') return type;
      }
    }
    for (const code of p.maSpCodes) {
      const catalog = findCatalogProductByAnyCode(catalogProducts, code);
      const canonicalVthh = getCatalogProductCanonicalVthh(catalog) || canonicalVthhFromAmisCode(code);
      if (canonicalVthh) {
        const type = resolveWorkshopType(canonicalVthh);
        if (type !== 'unknown') return type;
      }
    }
  }

  return 'unknown';
}

function findMixingOrderByCode(orders: MixingProductionOrder[], code: string) {
  const needle = code.trim().toLowerCase();
  if (!needle) return null;
  return (
    orders.find(order => order.orderCode.trim().toLowerCase() === needle) ||
    orders.find(order => order.orderCode.trim().toLowerCase().includes(needle)) ||
    null
  );
}

/**
 * Trạng thái PTĐM theo trạng thái các lệnh SX liên quan:
 * tất cả đã xong → "Hoàn thành"; có lệnh đang sx → "Đang sx"; còn lại "Chờ sx".
 * Không tra được lệnh nào → ''.
 */
function resolveNormOrderStatus(maLenhSx: string, orders: MixingProductionOrder[]): string {
  const codes = splitLsxCodes(maLenhSx);
  if (codes.length === 0) return '';
  const byCode = new Map(orders.map(order => [normalizeProductLookupKey(order.orderCode), order]));
  const matched = codes
    .map(code => byCode.get(normalizeProductLookupKey(code)))
    .filter((order): order is MixingProductionOrder => Boolean(order));
  if (matched.length === 0) return '';
  const statuses = matched.map(order => String(order.status ?? '').trim());
  if (statuses.every(status => isMixingDoneOrderStatus(status))) return 'Hoàn thành';
  if (statuses.some(status => status === 'Đang sx')) return 'Đang sx';
  return 'Chờ sx';
}

function isFormulaNormProduct(product: MixingNormProduct) {
  return product.loai !== 'nvl_phu';
}

/** Tổng KL các SP công thức trên phiếu (không cộng block NVL phụ). */
function normFormulaTotalKg(row: Pick<MixingNormRow, 'products'>): number | null {
  const weights = row.products
    .filter(isFormulaNormProduct)
    .map(product => product.tong_trong_luong)
    .filter((value): value is number => value !== null && value !== undefined && Number.isFinite(value));
  if (weights.length === 0) return null;
  return weights.reduce((sum, value) => sum + value, 0);
}

function visibleNormProducts(products: MixingNormProduct[]) {
  return products.filter(product =>
    isFormulaNormProduct(product) || (product.nvl_phu?.length ?? 0) > 0
  );
}

function nvlPhuSignature(lines: MixingNormLine[]) {
  return [...lines]
    .map(line =>
      [
        normalizeProductLookupKey(line.ma_nvl),
        normalizeProductLookupKey(line.ten_nvl),
        normalizeProductLookupKey(line.ten_nvl_san_xuat || ''),
        normalizeProductLookupKey(line.nhom_vthh || ''),
        String(line.gia_tri ?? ''),
        String(line.don_vi ?? '')
      ].join('\0')
    )
    .sort((a, b) => a.localeCompare(b, 'vi'))
    .join('\n');
}

function nvlPhuToLineForms(
  lines: MixingNormLine[],
  idHint: string,
  secondaryPool: MaterialOption[],
  inferredNhomVthh?: string
): LineForm[] {
  return lines.map(line => {
    const mat = matchMaterialInPool(secondaryPool, {
      id: line.material_id,
      code: line.ma_nvl,
      name: line.ten_nvl,
      productionName: line.ten_nvl_san_xuat || ''
    });
    return {
      key: `${idHint}-secondary-${line.ma_nvl}-${Math.random().toString(36).slice(2, 6)}`,
      materialId: mat?.id || '',
      maNvl: line.ma_nvl,
      tenNvl: line.ten_nvl,
      tenNvlSanXuat: line.ten_nvl_san_xuat || '',
      phanLoai: mat?.phanLoai || 'Nguyên vật liệu phụ',
      giaTri: line.gia_tri === null || line.gia_tri === undefined ? '' : String(line.gia_tri),
      donVi: mat?.donViGoc || line.don_vi || mat?.unit || 'kg',
      nhomVthh: line.nhom_vthh || inferredNhomVthh || ''
    };
  });
}

function collectSavedSecondaryProducts(
  products: MixingNormProduct[],
  secondaryPool: MaterialOption[],
  catalogProducts: ProductOption[] = []
): SecondaryProductForm[] {
  const catalogById = new Map<string, ProductOption>();
  catalogProducts.forEach(p => { if (p.id) catalogById.set(p.id, p); });

  const groups = new Map<string, { codes: string[]; ids: string[]; lines: MixingNormLine[] }>();
  for (const product of products) {
    const nvlPhu = product.nvl_phu ?? [];
    if (nvlPhu.length === 0) continue;
    const codes = product.ma_sp.split(',').map(code => code.trim()).filter(Boolean);
    if (codes.length === 0) continue;
    const savedIds = (Array.isArray(product.san_pham_ids)
      ? product.san_pham_ids.map(id => String(id).trim())
      : [String(product.san_pham_id ?? '').trim()]
    ).map((id, index) => {
      const variant = String(product.san_pham_variants?.[index] ?? '').trim();
      return id && variant ? `${id}${VARIANT_SEP}${variant}` : id;
    });
    const signature = nvlPhuSignature(nvlPhu);
    const existing = groups.get(signature);
    if (existing) {
      for (const [codeIndex, code] of codes.entries()) {
        const key = normalizeProductLookupKey(code);
        if (!key || existing.codes.some(item => normalizeProductLookupKey(item) === key)) continue;
        existing.codes.push(code);
        existing.ids.push(savedIds[codeIndex] || '');
      }
      continue;
    }
    groups.set(signature, {
      codes: [...codes],
      ids: codes.map((_, index) => savedIds[index] || ''),
      lines: nvlPhu
    });
  }
  return [...groups.values()].map((group, index) => {
    const maSpIds = group.codes.map((code, idx) =>
      group.ids[idx] || findCatalogProductByAnyCode(catalogProducts, code)?.id || ''
    );
    // Tự suy luận VTHH (SP phụ → fallback họ mã AMIS / PX).
    const inferredVthh = resolveDefaultSecondaryVthh(
      { maSpCodes: group.codes, maSpIds },
      [],
      catalogById,
      catalogProducts
    );
    return {
      key: `secondary-${index}-${group.codes[0] || 'block'}`,
      maSpCodes: group.codes,
      maSpIds,
      maSp: group.codes.join(', '),
      lines: nvlPhuToLineForms(group.lines, `${index}-${group.codes[0] || 'block'}`, secondaryPool, inferredVthh)
    };
  });
}

function normalizeLines(
  raw: unknown,
  tongTrongLuong: number | null = null,
  options?: { preserveUnit?: boolean }
): MixingNormLine[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item): MixingNormLine | null => {
      if (!item || typeof item !== 'object') return null;
      const line = item as Record<string, unknown>;
      const ma_nvl = String(line.ma_nvl ?? '').trim();
      const ten_nvl = String(line.ten_nvl ?? '').trim();
      const ten_nvl_san_xuat = String(line.ten_nvl_san_xuat ?? line.tenNvlSanXuat ?? '').trim();
      if (!ma_nvl && !ten_nvl) return null;
      const gia_tri = parseNumberOrNull(line.gia_tri ?? line.dinh_muc);
      const rawUnit = String(line.don_vi ?? 'kg').trim() || 'kg';
      const don_vi = options?.preserveUnit ? rawUnit : rawUnit === '%' ? '%' : 'kg';
      const saved = parseNumberOrNull(line.khoi_luong ?? line.khoiLuong);
      const rawVthh = String(line.nhom_vthh ?? line.nhomVthh ?? '').trim();
      return {
        material_id: String(line.material_id ?? line.materialId ?? '').trim() || undefined,
        ma_nvl,
        ten_nvl,
        ten_nvl_san_xuat,
        gia_tri,
        don_vi,
        khoi_luong: saved ?? calcNvlKhoiLuong(tongTrongLuong, gia_tri, don_vi),
        ty_le_coi: parseNumberOrNull(line.ty_le_coi ?? line.tyLeCoi),
        ty_le_tong: parseNumberOrNull(line.ty_le_tong ?? line.tyLeTong),
        tong_khoi_luong: parseNumberOrNull(line.tong_khoi_luong ?? line.tongKhoiLuong),
        nhom_vthh: rawVthh || undefined
      };
    })
    .filter((line): line is MixingNormLine => Boolean(line));
}

/** NEW product block in chi_tiet: { ma_sp, nvl|chi_tiet } — not a flat NVL line. */
function looksLikeProductBlock(item: Record<string, unknown>): boolean {
  if (Array.isArray(item.nvl)) return true;
  if (Array.isArray(item.chi_tiet) && (item.ma_sp || item.ten_sp)) return true;
  const maSp = String(item.ma_sp ?? '').trim();
  const maNvl = String(item.ma_nvl ?? '').trim();
  return Boolean(maSp) && !maNvl;
}

function normalizeProductBlock(item: Record<string, unknown>): MixingNormProduct | null {
  const ma_sp = String(item.ma_sp ?? '').trim();
  const ten_sp = String(item.ten_sp ?? '').trim();
  const tong_trong_luong = parseNumberOrNull(item.tong_trong_luong);
  const nvlRaw = item.nvl ?? item.chi_tiet;
  const chi_tiet = normalizeLines(nvlRaw, tong_trong_luong);
  const lan_tron = Array.isArray(item.lan_tron)
    ? item.lan_tron.map((round, index) => {
        const source = round && typeof round === 'object' ? round as Record<string, unknown> : {};
        return {
          lan: Math.max(1, Math.trunc(parseNumberOrNull(source.lan) ?? index + 1)),
          tong_trong_luong: parseNumberOrNull(source.tong_trong_luong),
          nvl: normalizeLines(source.nvl, parseNumberOrNull(source.tong_trong_luong))
        };
      })
    : [];
  if (!ma_sp && !ten_sp && chi_tiet.length === 0) return null;
  return {
    ma_sp,
    san_pham_id: String(item.san_pham_id ?? '').trim() || undefined,
    san_pham_ids: Array.isArray(item.san_pham_ids)
      ? item.san_pham_ids.map(id => String(id).trim()).filter(Boolean)
      : undefined,
    san_pham_variants: Array.isArray(item.san_pham_variants)
      ? item.san_pham_variants.map(value => String(value ?? '').trim())
      : undefined,
    ten_sp,
    tong_trong_luong,
    ghi_chu: String(item.ghi_chu ?? '').trim(),
    ty_le_hao_hut: parseNumberOrNull(item.ty_le_hao_hut),
    so_luong_goc: parseNumberOrNull(item.so_luong_goc),
    dinh_luong_coi: parseNumberOrNull(item.dinh_luong_coi),
    so_lan_tron: Math.max(0, Math.trunc(parseNumberOrNull(item.so_lan_tron) ?? 0)),
    lan_tron,
    chi_tiet,
    nvl_phu: normalizeLines(item.nvl_phu ?? item.nvlPhu, tong_trong_luong, { preserveUnit: true }),
    loai: String(item.loai ?? '').trim() || undefined
  };
}

/** Tách chuỗi lệnh SX (text, nhiều lệnh nối bằng , ; | /) thành từng mã. */
function splitLsxCodes(value: string): string[] {
  return String(value ?? '')
    .split(/[,;|/]+/)
    .map(part => part.trim())
    .filter(Boolean);
}

/** Chuẩn hóa máy so sánh "cùng máy" (bỏ hoa thường/khoảng trắng). */
function normalizeMachineKey(value: string): string {
  return String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeMachineOptions(data: unknown): Array<{ code: string; name: string; type: string }> {
  const list =
    data && typeof data === 'object' && Array.isArray((data as { machines?: unknown }).machines)
      ? (data as { machines: unknown[] }).machines
      : [];
  const byCode = new Map<string, { code: string; name: string; type: string }>();
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const record = raw as Record<string, unknown>;
    const code = String(record.ma_may ?? record.code ?? '').trim();
    const name = String(record.ten_may ?? record.name ?? code).trim();
    const type = String(record.loai_may ?? record.type ?? '').trim();
    if (!code && !name) continue;
    const key = code || name;
    if (!byCode.has(key)) byCode.set(key, { code: code || name, name: name || code, type });
  }
  return [...byCode.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

function formatUnitTotal(value: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 }).format(value);
}

/** Parse API `/api/bang-tron-vat-tu-dinh-muc` payload → rows for print/detail views. */
export function normalizeMixingNormApiRows(data: unknown): MixingNormRow[] {
  return normalizeRows(data);
}

function normalizeRows(data: unknown): MixingNormRow[] {
  const rows = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { records?: unknown }).records)
      ? (data as { records: unknown[] }).records
      : [];

  return rows
    .map((item): MixingNormRow | null => {
      if (!item || typeof item !== 'object') return null;
      const row = item as Record<string, unknown>;
      const id = String(row.id ?? '').trim();
      if (!id) return null;

      const rawChiTiet = row.chi_tiet;
      let products: MixingNormProduct[] = [];

      if (Array.isArray(rawChiTiet) && rawChiTiet.length > 0) {
        const first = rawChiTiet[0];
        const isNewFormat =
          first && typeof first === 'object' && looksLikeProductBlock(first as Record<string, unknown>);

        if (isNewFormat) {
          products = rawChiTiet
            .map(entry =>
              entry && typeof entry === 'object'
                ? normalizeProductBlock(entry as Record<string, unknown>)
                : null
            )
            .filter((p): p is MixingNormProduct => Boolean(p));
        } else {
          // LEGACY: chi_tiet = flat NVL lines + row-level SP fields
          const tong_trong_luong = parseNumberOrNull(row.tong_trong_luong);
          let chi_tiet = normalizeLines(rawChiTiet, tong_trong_luong);
          if (chi_tiet.length === 0) {
            const ma = String(row.ma_nvl ?? '').trim();
            const ten = String(row.ten_nvl ?? '').trim();
            if (ma || ten) {
              const gia_tri = parseNumberOrNull(row.dinh_muc);
              const don_vi =
                String(row.don_vi_dinh_muc ?? 'kg').trim() === '%' ? '%' : 'kg';
              chi_tiet = [
                {
                  ma_nvl: ma,
                  ten_nvl: ten,
                  gia_tri,
                  don_vi,
                  khoi_luong: calcNvlKhoiLuong(tong_trong_luong, gia_tri, don_vi)
                }
              ];
            }
          }
          products = [
            {
              ma_sp: String(row.ma_sp ?? '').trim(),
              ten_sp: String(row.ten_sp ?? '').trim(),
              tong_trong_luong,
              ghi_chu: String(row.ghi_chu ?? '').trim(),
              ty_le_hao_hut: null,
              so_luong_goc: tong_trong_luong,
              dinh_luong_coi: null,
              so_lan_tron: 0,
              chi_tiet
            }
          ];
        }
      } else {
        // Empty chi_tiet — still wrap legacy SP columns if present
        const ma_sp = String(row.ma_sp ?? '').trim();
        const ten_sp = String(row.ten_sp ?? '').trim();
        const tong_trong_luong = parseNumberOrNull(row.tong_trong_luong);
        const ma = String(row.ma_nvl ?? '').trim();
        const ten = String(row.ten_nvl ?? '').trim();
        const chi_tiet: MixingNormLine[] =
          ma || ten
            ? (() => {
                const gia_tri = parseNumberOrNull(row.dinh_muc);
                const don_vi =
                  String(row.don_vi_dinh_muc ?? 'kg').trim() === '%' ? '%' : 'kg';
                return [
                  {
                    ma_nvl: ma,
                    ten_nvl: ten,
                    gia_tri,
                    don_vi,
                    khoi_luong: calcNvlKhoiLuong(tong_trong_luong, gia_tri, don_vi)
                  }
                ];
              })()
            : [];
        if (ma_sp || ten_sp || chi_tiet.length > 0) {
          products = [
            {
              ma_sp,
              ten_sp,
              tong_trong_luong,
              ghi_chu: String(row.ghi_chu ?? '').trim(),
              ty_le_hao_hut: null,
              so_luong_goc: tong_trong_luong,
              dinh_luong_coi: null,
              so_lan_tron: 0,
              chi_tiet
            }
          ];
        }
      }

      return {
        id,
        id_phieu_tron_dm_ban_dau: String(row.id_phieu_tron_dm_ban_dau ?? '').trim() || undefined,
        ten_phieu: String(row.ten_phieu ?? '').trim() ||
          formatMixingNormSlipName(String(row.may ?? row.ma_may ?? row.ten_may ?? ''), String(row.ma_lenh_sx ?? '')),
        ngay: String(row.ngay ?? '').trim(),
        ca: String(row.ca ?? '').trim(),
        ma_lenh_sx: String(row.ma_lenh_sx ?? '').trim(),
        may: String(row.may ?? row.ma_may ?? row.ten_may ?? '').trim(),
        ghi_chu: String(row.ghi_chu ?? '').trim(),
        products,
        created_at: row.created_at ? String(row.created_at) : undefined
      };
    })
    .filter((row): row is MixingNormRow => Boolean(row));
}

function mixingMaterialDisplayName(
  line: Pick<MixingNormLine, 'ten_nvl_san_xuat'>
) {
  return line.ten_nvl_san_xuat?.trim() || 'NVL';
}

function summarizeLines(lines: MixingNormLine[]) {
  if (lines.length === 0) return 'Chưa có NVL';
  return lines
    .map(line => {
      const name = mixingMaterialDisplayName(line);
      const value =
        line.gia_tri === null || line.gia_tri === undefined ? '—' : `${line.gia_tri}${line.don_vi || ''}`;
      return `${name}: ${value}`;
    })
    .join(' · ');
}

type SummarizedMaterial = {
  ma_nvl: string;
  ten_nvl: string;
  ten_nvl_san_xuat?: string;
  khoi_luong: number | null;
  gia_tri: number | null;
  don_vi: string;
  isSecondary: boolean;
};

function secondaryMaterialTotalWeight(line: MixingNormLine) {
  if (line.tong_khoi_luong !== null && line.tong_khoi_luong !== undefined && Number.isFinite(line.tong_khoi_luong)) {
    return line.tong_khoi_luong;
  }
  if (line.khoi_luong !== null && line.khoi_luong !== undefined && Number.isFinite(line.khoi_luong)) {
    return line.khoi_luong;
  }
  if (line.gia_tri !== null && line.gia_tri !== undefined && Number.isFinite(line.gia_tri)) return line.gia_tri;
  return null;
}

/** Cộng khối lượng cùng NVL qua toàn bộ cối trộn; phiếu cũ dùng chi_tiet. */
function summarizeProductMaterials(product: MixingNormProduct): SummarizedMaterial[] {
  const hasMixingRounds = Boolean(product.lan_tron?.length);
  const sourceLines = [
    ...(product.loai === 'nvl_phu'
      ? []
      : (hasMixingRounds ? product.lan_tron!.flatMap(round => round.nvl) : product.chi_tiet)
        .map(line => ({ line, isSecondary: false }))),
    ...(product.nvl_phu ?? []).map(line => ({ line, isSecondary: true }))
  ];
  const byMaterial = new Map<string, SummarizedMaterial>();

  sourceLines.forEach(({ line, isSecondary }, index) => {
    const key = `${isSecondary ? 'phu' : 'chinh'}|${nvlIdentityKey(line.material_id, line.ma_nvl, line.ten_nvl_san_xuat)}`
      || `line-${index}`;
    const current = byMaterial.get(key);
    const weight = isSecondary ? secondaryMaterialTotalWeight(line) : line.khoi_luong;
    if (!current) {
      byMaterial.set(key, {
        ma_nvl: line.ma_nvl,
        ten_nvl: line.ten_nvl,
        ten_nvl_san_xuat: line.ten_nvl_san_xuat,
        khoi_luong: weight,
        gia_tri: line.gia_tri,
        don_vi: line.don_vi,
        isSecondary
      });
      return;
    }
    current.khoi_luong = current.khoi_luong === null || current.khoi_luong === undefined
      ? weight
      : weight === null || weight === undefined
        ? current.khoi_luong
        : current.khoi_luong + weight;
  });

  return [...byMaterial.values()];
}

function summarizeProductsNvl(products: MixingNormProduct[]) {
  if (products.length === 0) return '—';
  return products
    .map(product => {
      const label = String(product.ten_sp || '').trim() || product.ten_san_xuat || product.ma_sp || 'SP';
      const materials = summarizeProductMaterials(product);
      const details = materials.length === 0
        ? 'Chưa có NVL'
        : materials.map(line => {
            const name = mixingMaterialDisplayName(line);
            return `${name}: ${line.khoi_luong == null
              ? formatGiaTriDisplay(line.gia_tri, line.don_vi)
              : formatKhoiLuongDisplay(line.khoi_luong)}`;
          }).join(' · ');
      return `${label}: ${details}`;
    })
    .join(' | ');
}

const MIXING_CONVERSION_PAGE_SIZE = 1000;

export default function MixingNormMaterialsTab() {
  const { canCreate, canEdit, canDelete } = useTabAccess('mixing-report-list');
  const initialLoadStartedRef = useRef(false);
  /** Phạm vi máy của người đăng nhập (null = không giới hạn). */
  const { scope: machineScope } = useMyMachineScope();
  const [rows, setRows] = useState<MixingNormRow[]>([]);
  const [normOrderCodes, setNormOrderCodes] = useState<string[]>([]);
  const [hasLoadedNormOrderCodes, setHasLoadedNormOrderCodes] = useState(false);
  const nvlGroupCodeOf = useNvlGroupCodeOf();
  const [materials, setMaterials] = useState<MaterialOption[]>([]);
  const [productionOrders, setProductionOrders] = useState<MixingProductionOrder[]>([]);
  const [machines, setMachines] = useState<Array<{ code: string; name: string; type: string }>>([]);
  const [catalogProducts, setCatalogProducts] = useState<ProductOption[]>([]);
  const [productConversions, setProductConversions] = useState<MixingProductConversion[]>([]);
  const [shiftOptions, setShiftOptions] = useState<Array<{ value: string; label: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState('');
  const [error, setError] = useState('');
  const [errorProductKey, setErrorProductKey] = useState('');
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [currentStock, setCurrentStock] = useState<Array<{
    ma_npl: string; ten_npl: string; ten_nvl_sx: string; ten_kho: string;
    ton_dau: number; nhap: number; xuat: number; don_vi: string;
  }>>([]);
  const [stockStatus, setStockStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => {
    if (!showForm) return;
    const controller = new AbortController();
    let busy = false;
    const refreshStock = async () => {
      if (busy) return;
      busy = true;
      try {
        const today = normToday();
        const response = await fetch(`/api/ton-kho-nvl?from=${today}&to=${today}`, {
          signal: controller.signal, cache: 'no-store'
        });
        const data = await response.json();
        if (!response.ok || data.source === 'local' || !Array.isArray(data.rows)) {
          throw new Error('Không tải được tồn kho hiện tại');
        }
        setCurrentStock(data.rows);
        setStockStatus('ready');
      } catch {
        if (!controller.signal.aborted) setStockStatus('error');
      } finally { busy = false; }
    };
    setStockStatus('loading');
    void refreshStock();
    const timer = window.setInterval(() => void refreshStock(), 30000);
    const onFocus = () => { void refreshStock(); };
    window.addEventListener('focus', onFocus);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [showForm]);

  const renderCurrentStock = (line: LineForm) => {
    const material = findMaterialForLine(line, materials);
    let text = '—';
    if (material) {
      if (stockStatus === 'loading') text = 'Đang tải…';
      else if (stockStatus === 'error') text = 'Lỗi tải tồn';
      else {
        const normalize = (value: string) => value.trim().toLocaleLowerCase('vi').replace(/\s+/g, ' ');
        const matches = currentStock.filter(row => normalize(row.ma_npl) === normalize(material.code)
          && normalize(row.ten_kho) === normalize(material.warehouse));
        const exact = matches.filter(row => normalize(row.ten_npl) === normalize(material.name)
          && normalize(row.ten_nvl_sx) === normalize(material.productionName));
        const stock = exact.length === 1 ? exact[0] : matches.length === 1 ? matches[0] : undefined;
        if (stock || matches.length === 0) {
          const balance = stock ? Number(stock.ton_dau) + Number(stock.nhap) - Number(stock.xuat) : 0;
          text = `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(balance)} ${stock?.don_vi || material.donViGoc || line.donVi || ''}`.trim();
        }
      }
    }
    return <output title="Tồn hiện tại của vật tư tại kho đang chọn; tự cập nhật mỗi 30 giây"
      className="block min-h-10 whitespace-nowrap rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-2.5 text-right text-xs font-bold tabular-nums text-zinc-800">{text}</output>;
  };
  const [editingId, setEditingId] = useState('');
  const [copySourceTitle, setCopySourceTitle] = useState('');
  const [form, setForm] = useState<NormForm>(emptyForm);
  const [printDocs, setPrintDocs] = useState<MixingNormRatioPrintDoc[]>([]);
  const [pendingPrint, setPendingPrint] = useState(false);
  /** Key block SP đang mở modal chọn nhanh theo nhóm (rỗng = đóng). */
  const [productGroupTargetKey, setProductGroupTargetKey] = useState('');

  const mainMaterialOptions = useMemo(
    () => pickPreferredMainMaterials(materials),
    [materials]
  );
  const secondaryMaterialOptions = useMemo(
    () => pickPreferredSecondaryMaterials(materials).sort((a, b) =>
      (a.rollWidth ?? Infinity) - (b.rollWidth ?? Infinity) || a.code.localeCompare(b.code, 'vi')),
    [materials]
  );
  const catalogProductsById = useMemo(() => {
    const map = new Map(catalogProducts.map(product => [product.id, product]));
    const baseGet = map.get.bind(map);
    // Khóa chọn có thể là `id§biến thể` — luôn tra danh mục theo id gốc.
    map.get = (key: string) => baseGet(baseProductId(key));
    return map;
  }, [catalogProducts]);

  const findMaterialForLine = (line: LineForm, pool?: MaterialOption[]) => {
    const source = pool ?? (
      line.phanLoai === 'Nguyên vật liệu phụ' ? secondaryMaterialOptions : mainMaterialOptions
    );
    return matchMaterialInPool(source, {
      id: line.materialId,
      code: line.maNvl,
      name: line.tenNvl,
      productionName: line.tenNvlSanXuat
    });
  };

  // Khi mở/sửa phiếu, dữ liệu NVL phụ có thể được dựng trước khi danh mục SP tải xong.
  // Sau khi đã có danh mục, tự điền VTHH Băng dính/Tem theo SP phụ hoặc SP chính.
  useEffect(() => {
    if (!catalogProducts.length || !form.secondaryProducts.length) return;
    setForm(prev => {
      let changed = false;
      const secondaryProducts = prev.secondaryProducts.map(product => {
        const defaultVthh = resolveDefaultSecondaryVthh(
          product,
          prev.products,
          catalogProductsById,
          catalogProducts
        );
        if (!defaultVthh) return product;
        let linesChanged = false;
        const lines = product.lines.map(line => {
          if (line.nhomVthh) return line;
          const material = findMaterialForLine(line, secondaryMaterialOptions);
          if (!isTapeOrStampMaterial(secondaryMaterialCategory(line, material))) return line;
          changed = true;
          linesChanged = true;
          return { ...line, nhomVthh: defaultVthh };
        });
        return linesChanged ? { ...product, lines } : product;
      });
      return changed ? { ...prev, secondaryProducts } : prev;
    });
  }, [catalogProducts, catalogProductsById, form.secondaryProducts, secondaryMaterialOptions]);

  const materialSelectValue = (line: LineForm, pool?: MaterialOption[]) =>
    findMaterialForLine(line, pool)?.id || line.maNvl;

  /** Tên NVL sản xuất được lọc theo đúng mã + tên NVL đang chọn, giống form đơn hàng. */
  const getMaterialProductionNameOptions = (line: LineForm, options: MaterialOption[]) => {
    const code = normalizeProductLookupKey(line.maNvl);
    const source = code
      ? options.filter(item => normalizeProductLookupKey(item.code) === code)
      : options;
    return [...new Set(
      source
        .map(item => item.productionName.trim())
        .filter((value): value is string => Boolean(value))
    )].sort((a, b) => a.localeCompare(b, 'vi'));
  };

  /**
   * Các lệnh SX đã chọn (lưu text nối mã) — tra theo mã, giữ đúng thứ tự đã chọn.
   * Fallback: cả chuỗi có thể là 1 mã lệnh chứa dấu phẩy (vd "LSX-DH162,-DH161"
   * chỉ lệch dấu nối) — so sánh bỏ hết ký tự phân cách để vẫn nhận ra lệnh.
   */
  const orderSelection = useMemo(() => {
    const codes = splitLsxCodes(form.maLenhSx);
    const byCode = new Map(
      productionOrders.map(order => [normalizeProductLookupKey(order.orderCode), order])
    );
    const selected: MixingProductionOrder[] = [];
    const push = (order: MixingProductionOrder) => {
      if (!selected.some(item => item.id === order.id)) selected.push(order);
    };
    const unresolved: string[] = [];
    for (const code of codes) {
      const order = byCode.get(normalizeProductLookupKey(code));
      if (order) push(order);
      else unresolved.push(code);
    }
    if (unresolved.length > 0) {
      const strip = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      const whole = strip(form.maLenhSx);
      if (whole) {
        const single = productionOrders.find(order => strip(order.orderCode) === whole);
        if (single) {
          push(single);
          return { selected, unresolved: [] };
        }
      }
    }
    return { selected, unresolved };
  }, [form.maLenhSx, productionOrders]);
  const selectedOrders = orderSelection.selected;

  /** Loại/Nhóm máy (loai_may) tra theo mã hoặc tên máy — so sánh "cùng máy" theo nhóm. */
  const machineTypeByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const machine of machines) {
      const type = normalizeMachineKey(machine.type);
      if (!type) continue;
      for (const key of [normalizeMachineKey(machine.code), normalizeMachineKey(machine.name)]) {
        if (key && !map.has(key)) map.set(key, type);
      }
    }
    return map;
  }, [machines]);

  /**
   * Hai máy coi là "cùng máy" khi trùng tên chuẩn hóa, hoặc cùng Loại/Nhóm máy
   * trong danh mục (vd Máy Tạo Hạt 1 và Máy Tạo Hạt 2).
   */
  const isSameMachineGroup = (a: string, b: string): boolean => {
    const ka = normalizeMachineKey(a);
    const kb = normalizeMachineKey(b);
    if (!ka || !kb) return false;
    if (ka === kb) return true;
    const ta = machineTypeByKey.get(ka);
    const tb = machineTypeByKey.get(kb);
    return Boolean(ta && tb && ta === tb);
  };

  /** Nhóm máy hiển thị trong thông báo (để phân biệt khi báo không cùng máy). */
  const machineGroupLabel = (value: string): string => {
    const needle = normalizeMachineKey(value);
    const found = machines.find(
      machine => normalizeMachineKey(machine.code) === needle || normalizeMachineKey(machine.name) === needle
    );
    return found?.type.trim() || '—';
  };

  const machineDisplayNameByKey = useMemo(() => {
    const map = new Map<string, string>();
    const register = (key: string, display: string) => {
      if (key && display && !map.has(key)) map.set(key, display);
    };
    for (const machine of machines) {
      const display = String(machine.name || machine.code || '').trim();
      if (!display) continue;
      register(normalizeMachineKey(machine.code), display);
      register(normalizeMachineKey(machine.name), display);
    }
    return map;
  }, [machines]);

  const getMachineDisplayName = (value: string): string => {
    const raw = String(value ?? '').trim();
    if (!raw) return '';
    return machineDisplayNameByKey.get(normalizeMachineKey(raw)) || raw;
  };

  /** Mã lệnh trong form nhưng không khớp danh sách tải về — hiện chip cảnh báo
   * để không "mất" lựa chọn, cho phép bỏ mã lẻ. */
  const unresolvedOrderCodes = orderSelection.unresolved;

  const removeUnresolvedOrderCode = (code: string) => {
    const needle = normalizeProductLookupKey(code);
    const kept = splitLsxCodes(form.maLenhSx).filter(item => normalizeProductLookupKey(item) !== needle);
    setForm(prev => ({ ...prev, maLenhSx: kept.join(', ') }));
  };

  /** Máy chung của các lệnh đã chọn (so sánh chuẩn hóa). */
  const selectedOrdersCommonMachine = useMemo(() => {
    const keys = new Set(
      selectedOrders.map(order => normalizeMachineKey(order.machine)).filter(Boolean)
    );
    if (keys.size !== 1) return '';
    return selectedOrders.find(order => normalizeMachineKey(order.machine))?.machine.trim() || '';
  }, [selectedOrders]);

  const orderCodesWithMixingNorm = useMemo(() => {
    const codes = new Set<string>();
    normOrderCodes.forEach(code => {
      const key = normalizeProductLookupKey(code);
      if (key) codes.add(key);
    });
    rows.forEach(row => {
      splitLsxCodes(row.ma_lenh_sx).forEach(code => {
        const key = normalizeProductLookupKey(code);
        if (key) codes.add(key);
      });
    });
    return codes;
  }, [rows, normOrderCodes]);

  const editingOrderCodes = useMemo(() => {
    const current = rows.find(row => row.id === editingId);
    return new Set(splitLsxCodes(current?.ma_lenh_sx || '').map(normalizeProductLookupKey));
  }, [rows, editingId]);

  /** Lệnh SX hiện trong ô select2: ẩn lệnh đã xong, lọc theo máy phiếu (nếu đã chọn), mới → cũ. */
  const eligibleOrderOptions = useMemo(() => {
    if (!hasLoadedNormOrderCodes) return [];
    return productionOrders
      .filter(order => {
        if (!order.requiresMixingRatio) return false;
        if (isMixingDoneOrderStatus(order.status)) return false;
        const orderKey = normalizeProductLookupKey(order.orderCode);
        if (orderCodesWithMixingNorm.has(orderKey) && !editingOrderCodes.has(orderKey)) return false;
        if (!normalizeMachineKey(form.may)) return true;
        const orderMachine = normalizeMachineKey(order.machine);
        return !orderMachine || isSameMachineGroup(order.machine, form.may);
      })
      .sort((a, b) => {
        const ta = Date.parse(a.createdAt || '');
        const tb = Date.parse(b.createdAt || '');
        return (Number.isFinite(tb) ? tb : -1) - (Number.isFinite(ta) ? ta : -1);
      });
  }, [productionOrders, form.may, orderCodesWithMixingNorm, editingOrderCodes, hasLoadedNormOrderCodes]);

  /**
   * Gộp các lệnh đã chọn thành 1 context để toàn bộ logic SP/cân/trọng lượng
   * bên dưới dùng chung — nhiều lệnh cũng chỉ tạo 1 phiếu trộn.
   */
  const selectedOrder = useMemo<MixingProductionOrder | null>(() => {
    if (selectedOrders.length === 0) return null;
    if (selectedOrders.length === 1) return selectedOrders[0];
    const dated = selectedOrders.map(order => order.startDate.trim()).filter(Boolean).sort();
    return {
      id: selectedOrders.map(order => order.id).join(','),
      orderCode: selectedOrders.map(order => order.orderCode).join(', '),
      orderName: selectedOrders.map(order => resolveMixingOrderDisplayName(order)).filter(Boolean).join(', '),
      salesOrderCode: [...new Set(selectedOrders.map(order => (order.salesOrderCode || '').trim()).filter(Boolean))].join(', '),
      shift: [...new Set(selectedOrders.map(order => order.shift.trim()).filter(Boolean))].join(', '),
      machine: selectedOrdersCommonMachine,
      status: '',
      startDate: dated[0] || '',
      staff: '',
      productLines: selectedOrders.flatMap(order => order.productLines)
    };
  }, [selectedOrders, selectedOrdersCommonMachine]);

  /** Tên máy dùng ghép tên PTĐM: luôn là tên máy (không phải mã máy). */
  const currentSlipMachineName = useMemo(
    () => getMachineDisplayName(form.may.trim() || selectedOrdersCommonMachine),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form.may, selectedOrdersCommonMachine, machineDisplayNameByKey]
  );

  /** Mã các lệnh SX dùng ghép tên PTĐM: các mã cách nhau bằng ` - `. */
  const currentSlipOrderNames = useMemo(
    () => selectedOrders.map(order => String(order.orderCode ?? '').trim()).filter(Boolean).join(' - ')
      || normalizeMixingSlipOrderCodes(form.maLenhSx),
    [selectedOrders, form.maLenhSx]
  );

  const currentSlipName = useMemo(
    () =>
      buildMixingNormSlipNameFromContext({
        machineName: currentSlipMachineName,
        orderNames: currentSlipOrderNames
      }),
    [currentSlipMachineName, currentSlipOrderNames]
  );

  const productOptions = useMemo((): ProductOption[] => {
    const byIdentity = new Map<string, ProductOption>();
    // Số biến thể (tên ghép + ghi chú) khác nhau của từng SP trong lệnh SX đã chọn.
    const variantsByProductId = new Map<string, Set<string>>();
    if (selectedOrder) {
      selectedOrder.productLines.forEach((line, lineIndex) => {
        const pid = line.productId?.trim() || findCatalogProductByAnyCode(catalogProducts, line.productCode)?.id?.trim() || '';
        if (!pid) return;
        if (!variantsByProductId.has(pid)) variantsByProductId.set(pid, new Set());
        variantsByProductId.get(pid)!.add(orderLineVariant(line, lineIndex));
      });
    }
    const add = (code: string, name: string, productId = '', productionName = '', productionDisplayName = '', quyCachMDai?: number | null, ghiChu = '', lineVariant = '', lineStt = 0, lineOrderCode = '') => {
      const trimmedCode = code.trim();
      if (!trimmedCode) return;
      const catalog = productId
        ? catalogProductsById.get(productId) || findCatalogProductForProductionLine(catalogProducts, {
            productId,
            productCode: trimmedCode,
            productName: name,
            productionName
          })
        : findCatalogProductByAnyCode(catalogProducts, trimmedCode);
      // ID là identity. Không gộp các dòng chỉ vì trùng ma_sp/ma_amis.
      const identityKey = productId || catalog?.id || '';
      if (!identityKey) return;
      // Cùng SP nhưng khác tên ghép/ghi chú → mỗi biến thể một lựa chọn; dòng giống hệt nhau gộp 1.
      const hasVariants = (variantsByProductId.get(identityKey)?.size ?? 0) > 1;
      const selectionKey = hasVariants
        ? `${identityKey}${VARIANT_SEP}${lineVariant || orderLineVariant({ productionName: productionDisplayName, ghiChu })}`
        : identityKey;
      if (byIdentity.has(selectionKey)) return;
      // Ghi chú chỉ hiện kèm nhãn khi SP có nhiều dòng; STT hiện ở đầu nhãn của MỌI sản phẩm trong lệnh.
      const variantNote = hasVariants ? ghiChu.trim() : '';
      const linePrefix = lineStt > 0
        ? (selectedOrders.length > 1 && lineOrderCode ? `${lineOrderCode} #${lineStt}` : `#${lineStt}`)
        : '';
      const resolvedTenSanXuat = productionName.trim() || catalog?.tenSanXuat || '';
      const resolvedProductionName =
        productionDisplayName.trim() ||
        catalog?.productionName ||
        buildOrderProductionName(resolvedTenSanXuat, {
          nhomVthh: catalog?.nhomVthh,
          maAmis: catalog?.amisCode || catalog?.newCode,
          cutLengthM: quyCachMDai
        }) ||
        undefined;
      byIdentity.set(selectionKey, catalog
        ? {
            ...catalog,
            name: name.trim() || catalog.name,
            tenSanXuat: resolvedTenSanXuat || catalog.tenSanXuat,
            productionName: resolvedProductionName,
            selectionKey,
            cutLengthM: quyCachMDai,
            ...(variantNote ? { variantNote } : {}),
            ...(linePrefix ? { linePrefix } : {})
          }
        : {
            id: productId || '',
            code: trimmedCode,
            name: name.trim(),
            tenSanXuat: resolvedTenSanXuat,
            productionName: resolvedProductionName,
            selectionKey,
            cutLengthM: quyCachMDai,
            ...(variantNote ? { variantNote } : {}),
            ...(linePrefix ? { linePrefix } : {})
          });
    };

    if (selectedOrder) {
      // Đã chọn lệnh SX → chỉ cho chọn SP THUỘC lệnh đó (NVL vẫn được enrich từ catalog trong add()).
      selectedOrder.productLines.forEach((line, lineIndex) => {
        add(
          line.productCode,
          line.productName,
          line.productId,
          line.productionName,
          line.productionName || '',
          line.quyCachMDai,
          line.ghiChu || '',
          orderLineVariant(line, lineIndex),
          line.stt || 0,
          line.orderCode || ''
        );
      });
      // Giữ lại sản phẩm đã chọn sẵn trong phiếu khi sửa, chỉ theo ID.
      for (const product of [...form.products, ...form.secondaryProducts]) {
        product.maSpIds.forEach((productId, index) => {
          // Khóa biến thể (id§...) không còn trong lệnh SX thì để chip tự tra theo mã.
          if (!productId || byIdentity.has(productId) || productId.includes(VARIANT_SEP)) return;
          const code = product.maSpCodes[index] || '';
          const catalog = catalogProductsById.get(productId);
          add(
            catalog?.code || code,
            catalog?.name || code,
            productId,
            catalog?.tenSanXuat || '',
            catalog?.productionName || ''
          );
        });
      }
      return [...byIdentity.values()].sort((a, b) => `${a.code} ${a.productionName || a.tenSanXuat || a.name}`.localeCompare(`${b.code} ${b.productionName || b.tenSanXuat || b.name}`, 'vi'));
    }

    // Chưa chọn lệnh SX → nạp toàn bộ catalog + SP của mọi lệnh SX.
    for (const product of catalogProducts) {
      add(product.code, product.name, product.id || '', product.tenSanXuat || '', product.productionName || '');
    }
    for (const order of productionOrders) {
      for (const line of order.productLines) {
        add(
          line.productCode,
          line.productName,
          line.productId,
          line.productionName,
          line.productionName || '',
          line.quyCachMDai
        );
      }
    }

    return [...byIdentity.values()].sort((a, b) => `${a.code} ${a.productionName || a.tenSanXuat || a.name}`.localeCompare(`${b.code} ${b.productionName || b.tenSanXuat || b.name}`, 'vi'));
  }, [catalogProducts, catalogProductsById, productionOrders, selectedOrder, selectedOrders, form.products, form.secondaryProducts]);

  const productLabel = (option: ProductOption) =>
    `${option.linePrefix ? `${option.linePrefix} · ` : ''}${option.amisCode || option.code} — ${option.productionName || option.tenSanXuat || option.name}${option.variantNote ? ` (${option.variantNote})` : ''}`;

  const productSearchText = (option: ProductOption) =>
    `${option.code} ${option.amisCode ?? ''} ${option.newCode ?? ''} ${option.name} ${option.tenSanXuat ?? ''} ${option.productionName ?? ''}`;

  const productOptionsByCode = useMemo(() => {
    const map = new Map<string, ProductOption>();
    productOptions.forEach(option => {
      [option.code, option.amisCode ?? '', option.newCode ?? '']
        .map(normalizeProductLookupKey)
        .filter(Boolean)
        .forEach(key => {
          if (!map.has(key)) map.set(key, option);
        });
    });
    return map;
  }, [productOptions]);
  const productOptionsById = useMemo(
    () => new Map(productOptions.map(option => [option.selectionKey || option.id, option])),
    [productOptions]
  );

  const productIdentityKeys = (product: Pick<ProductForm, 'maSpCodes' | 'maSpIds'>) =>
    product.maSpIds.filter(Boolean);

  const selectedLookupKeysByProduct = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const product of form.products) {
      map.set(product.key, new Set(productIdentityKeys(product)));
    }
    return map;
  }, [form.products, productOptionsByCode]);

  const selectedLookupKeysBySecondaryProduct = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const product of form.secondaryProducts) {
      map.set(product.key, new Set(product.maSpIds.filter(Boolean)));
    }
    return map;
  }, [form.secondaryProducts, productOptionsByCode]);

  /** Trả về ProductOption cho từng mã đã chọn — dùng luôn để hiển thị chip trong multi-select. */
  const resolveProductOptionsForCodes = (codes: string[], ids: string[] = []): ProductOption[] =>
    codes.map((code, index) => {
      const byId = ids[index] ? productOptionsById.get(ids[index]) : undefined;
      if (byId) return byId;
      const orderLine = selectedOrder?.productLines.find(
        item => normalizeProductLookupKey(item.productCode) === normalizeProductLookupKey(code)
      );
      const orderCatalog = orderLine
        ? findCatalogProductForProductionLine(catalogProducts, orderLine)
        : findCatalogProductByAnyCode(catalogProducts, code);
      const fromOrder = (orderCatalog?.id ? productOptionsById.get(orderCatalog.id) : undefined) ||
        productOptions.find(option =>
        normalizeProductLookupKey(option.code) === normalizeProductLookupKey(orderCatalog?.code || '')
        );
      if (fromOrder) return fromOrder;
      const fromOptions = productOptionsByCode.get(normalizeProductLookupKey(code));
      if (fromOptions) return fromOptions;
      const catalog = findCatalogProductByAnyCode(catalogProducts, code);
      return catalog ? { ...catalog, code } : { code, name: code };
    });

  const hasAnyProduct = form.products.some(product => product.maSpCodes.length > 0);

  const loadRows = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [res, codesRes] = await Promise.all([
        fetch('/api/bang-tron-vat-tu-dinh-muc'),
        fetch('/api/bang-tron-vat-tu-dinh-muc?order_codes=1')
      ]);
      const [data, codesData] = await Promise.all([
        res.json().catch(() => ({})),
        codesRes.json().catch(() => ({}))
      ]);
      if (!res.ok) throw new Error(data.error || 'Không tải được phiếu trộn định mức.');
      if (!codesRes.ok) throw new Error(codesData.error || 'Không tải được danh sách lệnh đã có phiếu trộn.');
      setRows(normalizeRows(data));
      setNormOrderCodes(Array.isArray(codesData.orderCodes) ? codesData.orderCodes.map(String) : []);
      setHasLoadedNormOrderCodes(true);
    } catch (err: any) {
      setRows([]);
      setNormOrderCodes([]);
      setHasLoadedNormOrderCodes(false);
      setError(err?.message || 'Không tải được phiếu trộn định mức.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadReferenceData = useCallback(async () => {
    try {
      const [materialRes, orderRes, productRes, settingRes, conversionRes, machineRes] = await Promise.all([
        fetch('/api/kho-nvl'),
        fetch('/api/lenh-sx'),
        // Danh mục thật nằm ở san_pham_mb + san_pham_mn; thiếu `mien` sẽ đọc bảng san_pham (rỗng) → hao hụt 0%.
        fetch(orderProductLookupUrl('Tất cả')),
        fetch('/api/cai-dat'),
        fetch(`/api/bang-quy-doi-san-pham?page=1&pageSize=${MIXING_CONVERSION_PAGE_SIZE}`),
        fetch('/api/danh-sach-may')
      ]);
      const materialData = await materialRes.json().catch(() => ({}));
      const orderData = await orderRes.json().catch(() => ({}));
      const productData = await productRes.json().catch(() => ({}));
      const settingData = await settingRes.json().catch(() => ({}));
      const conversionData = await conversionRes.json().catch(() => ({}));
      const machineData = await machineRes.json().catch(() => ({}));
      if (materialRes.ok) setMaterials(normalizeMaterials(materialData));
      if (orderRes.ok) setProductionOrders(normalizeMixingProductionOrders(orderData));
      if (machineRes.ok) setMachines(normalizeMachineOptions(machineData));
      if (materialRes.ok) setMaterials(normalizeMaterials(materialData));
      if (orderRes.ok) setProductionOrders(normalizeMixingProductionOrders(orderData));
      if (productRes.ok) setCatalogProducts(normalizeCatalogProducts(productData));
      if (settingRes.ok) setShiftOptions(getProductionShiftOptions(normalizeShiftSettings(settingData)));
      if (conversionRes.ok) {
        const conversions = Array.isArray(conversionData.items) ? conversionData.items as MixingProductConversion[] : [];
        const total = Number(conversionData.total) || conversions.length;
        for (let page = 2; conversions.length < total; page += 1) {
          const res = await fetch(`/api/bang-quy-doi-san-pham?page=${page}&pageSize=${MIXING_CONVERSION_PAGE_SIZE}`);
          const data = await res.json().catch(() => ({}));
          if (!res.ok) break;
          const items = Array.isArray(data.items) ? data.items as MixingProductConversion[] : [];
          if (!items.length) break;
          conversions.push(...items);
        }
        setProductConversions(conversions);
      }
    } catch {
      // giữ partial data nếu một nguồn lỗi
    }
  }, []);

  useEffect(() => {
    // React StrictMode replays mount effects in development. Keep one initial request batch per real mount.
    if (initialLoadStartedRef.current) return;
    initialLoadStartedRef.current = true;
    void loadRows();
    void loadReferenceData();
  }, [loadRows, loadReferenceData]);

  useEffect(() => {
    if (printDocs.length === 0) return;
    document.body.classList.add('mixing-norm-ratio-print-active');
    const styleId = 'mixing-norm-ratio-print-page-style';
    document.getElementById(styleId)?.remove();
    const style = document.createElement('style');
    style.id = styleId;
    style.media = 'print';
    style.textContent = '@page { size: A4 portrait; margin: 5mm 6mm; }';
    document.head.appendChild(style);
    return () => {
      document.body.classList.remove('mixing-norm-ratio-print-active');
      document.getElementById(styleId)?.remove();
    };
  }, [printDocs]);

  useEffect(() => {
    if (!pendingPrint || printDocs.length === 0) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      waitForPrintImagesReady().then(() => {
        if (cancelled) return;
        window.print();
        setPendingPrint(false);
      });
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pendingPrint, printDocs]);

  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintDocs([]);
      setPendingPrint(false);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(row => {
      const spText = row.products
        .map(p => `${p.ma_sp} ${p.ten_sp} ${p.tong_trong_luong ?? ''} ${p.ghi_chu} ${summarizeLines(p.chi_tiet)}`)
        .join(' ');
      const machineName = machineDisplayNameByKey.get(normalizeMachineKey(row.may)) || row.may;
      return `${row.ten_phieu ?? ''} ${row.ngay} ${row.may} ${machineName} ${row.ma_lenh_sx} ${row.ghi_chu} ${spText}`.toLowerCase().includes(q);
    });
  }, [query, rows, machineDisplayNameByKey]);

  const openCreate = () => {
    if (!canCreate) return;
    setEditingId('');
    setCopySourceTitle('');
    setForm(emptyForm());
    setShowForm(true);
    setError('');
    setErrorProductKey('');
    setMessage('');
  };

  const openEdit = (row: MixingNormRow) => {
    if (!canEdit) return;
    setEditingId(row.id);
    setCopySourceTitle('');
    const formulaProducts = row.products.filter(isFormulaNormProduct);
    const savedSecondary = collectSavedSecondaryProducts(row.products, secondaryMaterialOptions, catalogProducts);
    setForm({
      ngay: row.ngay || normToday(),
      maLenhSx: row.ma_lenh_sx,
      may: row.may,
      ghiChu: row.ghi_chu,
      products:
        formulaProducts.length > 0
          ? formulaProducts.map(product => productToForm(product, row.id, mainMaterialOptions))
          : [emptyProduct()],
      secondaryProducts: savedSecondary
    });
    setShowForm(true);
    setError('');
    setErrorProductKey('');
    setMessage('');
  };

  const openCopy = (row: MixingNormRow) => {
    if (!canCreate) return;
    setEditingId('');
    setCopySourceTitle(
      `Nhân bản phiếu trộn định mức · Máy ${getMachineDisplayName(row.may) || '—'} · Lệnh SX ${row.ma_lenh_sx || '—'}`
    );
    const formulaProducts = row.products.filter(isFormulaNormProduct);
    setForm({
      ngay: normToday(),
      maLenhSx: row.ma_lenh_sx,
      may: row.may,
      ghiChu: row.ghi_chu,
      products: formulaProducts.length > 0
        ? formulaProducts.map(product => productToForm(product, `${row.id}-copy`, mainMaterialOptions))
        : [emptyProduct()],
      secondaryProducts: collectSavedSecondaryProducts(row.products, secondaryMaterialOptions, catalogProducts)
    });
    setShowForm(true);
    setError('');
    setErrorProductKey('');
    setMessage('');
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId('');
    setCopySourceTitle('');
    setForm(emptyForm());
  };

  const resolveOrderLineKg = (
    line: MixingProductionOrder['productLines'][number],
    catalog?: ProductOption
  ): number | null => {
    const quantity = line.quantity;
    if (quantity === null || !Number.isFinite(quantity) || quantity < 0) return null;
    if (/^kg$/i.test(line.unit.trim())) return quantity;
    // Ưu tiên tổng kg đã chốt trên từng dòng lệnh SX nếu có.
    if (line.convertedWeightKg !== null && line.convertedWeightKg > 0) {
      return roundMixing(line.convertedWeightKg);
    }
    const codeKey = normalizeProductLookupKey(line.productCode);
    // The production-order JSON carries the authoritative san_pham_id. Use
    // it directly when matching san_pham_quy_doi; catalog resolution can be
    // ambiguous when codes/AMIS codes are shared by multiple rows.
    const productId = line.productId?.trim() || catalog?.id?.trim() || '';
    const sameProductId = (item: MixingProductConversion) =>
      Boolean(productId && item.sanPhamId === productId);
    const sameProductCode = (item: MixingProductConversion) =>
      normalizeProductLookupKey(item.maSp) === codeKey ||
      normalizeProductLookupKey(item.maAmis) === codeKey;
    const unitKey = line.unit.trim().toLocaleLowerCase('vi').replace('m²', 'm2');
    const sameUnit = (item: MixingProductConversion) =>
      item.donViTinh.trim().toLocaleLowerCase('vi').replace('m²', 'm2') === unitKey;
    const conversion =
      productConversions.find(item => sameProductId(item) && sameUnit(item)) ??
      productConversions.find(sameProductId) ??
      productConversions.find(item => sameProductCode(item) && sameUnit(item)) ??
      productConversions.find(sameProductCode);
    if (conversion) {
      const converted = convertProductQuantity(quantity, line.unit, 'kg', conversion);
      if (converted !== null && Number.isFinite(converted)) return roundMixing(converted);
    }
    return catalog?.totalWeight ? roundMixing(quantity * catalog.totalWeight) : null;
  };

  const resolveOrderLineProductId = (
    line: MixingProductionOrder['productLines'][number]
  ) => line.productId?.trim() || findCatalogProductForProductionLine(catalogProducts, line)?.id?.trim() || '';

  const findOrderProductLines = (
    order: MixingProductionOrder | null,
    code: string,
    productId = ''
  ) => {
    if (!order) return [];
    const { id, variant } = splitSelectionKey(productId);
    const codeKey = normalizeProductLookupKey(code);
    // ID là identity; khi dòng lệnh chưa gắn ID thì khớp theo mọi biến thể mã
    // (ma_sp/AMIS/mã mới) của SP đã chọn để không mất số liệu.
    const catalog = id ? catalogProductsById.get(id) : undefined;
    const accepted = new Set<string>([codeKey]);
    if (catalog) {
      [catalog.code, catalog.amisCode ?? '', catalog.newCode ?? ''].forEach(item => {
        const key = normalizeProductLookupKey(item || '');
        if (key) accepted.add(key);
      });
    }
    return order.productLines.filter((line, lineIndex) => {
      // Khóa biến thể: chỉ lấy đúng dòng (lệnh + STT) đã chọn.
      if (variant && orderLineVariant(line, lineIndex) !== variant) return false;
      const lineId = line.productId?.trim() || '';
      if (id) {
        // Dòng đã gắn ID khác thì loại (kể cả trùng mã/AMIS — khác SP).
        if (lineId) return lineId === id;
        return accepted.has(normalizeProductLookupKey(line.productCode));
      }
      return normalizeProductLookupKey(line.productCode) === codeKey;
    });
  };

  const sumOrderProductWeight = (
    lines: MixingProductionOrder['productLines'],
    catalog?: ProductOption
  ) => {
    let sourceKg = 0;
    let allConverted = lines.length > 0;
    for (const line of lines) {
      const kg = resolveOrderLineKg(line, catalog);
      if (kg === null) {
        allConverted = false;
        continue;
      }
      sourceKg += kg;
    }
    return { sourceKg: roundMixing(sourceKg), allConverted };
  };

  /** Đối soát phiếu với lệnh SX: SP đã chọn vs SP trên lệnh, TL trước hao hụt. */
  const orderReconcile = useMemo(() => {
    if (selectedOrders.length === 0) return null;
    const orderLines = selectedOrders.flatMap(order => order.productLines);
    const orderKeys = new Set<string>();
    let orderKg = 0;
    orderLines.forEach(line => {
      const id = String(line.productId || '').trim();
      const code = normalizeProductLookupKey(line.productCode);
      if (id) orderKeys.add(id);
      if (code) orderKeys.add(code);
      const catalog =
        (id ? catalogProductsById.get(id) : undefined) ||
        findCatalogProductByAnyCode(catalogProducts, line.productCode);
      const kg = resolveOrderLineKg(line, catalog);
      if (kg !== null) orderKg += kg;
    });
    const selectedKeys = new Set<string>();
    let slipSourceKg = 0;
    let slipAfterWasteKg = 0;
    let matched = 0;
    let missingOnOrder = 0;
    form.products.forEach(product => {
      const ids = product.maSpIds.map(id => baseProductId(id)).filter(Boolean);
      const codes = product.maSpCodes.map(code => normalizeProductLookupKey(code)).filter(Boolean);
      const keys = [...ids, ...codes];
      if (keys.length === 0) return;
      const onOrder = keys.some(key => orderKeys.has(key));
      keys.forEach(key => selectedKeys.add(key));
      if (onOrder) matched += 1;
      else missingOnOrder += 1;
      const source = parseNumberOrNull(product.soLuongGoc);
      const after = parseNumberOrNull(product.tongTrongLuong);
      if (source !== null) slipSourceKg += source;
      if (after !== null) slipAfterWasteKg += after;
    });
    const orderOnlyCount = [...orderKeys].filter(key => {
      // Chỉ đếm mã (không đếm id trùng) — xấp xỉ: bỏ qua nếu đã chọn.
      return !selectedKeys.has(key);
    }).length;
    const weightDiff = Math.abs(truncateTo4Decimals(orderKg) - truncateTo4Decimals(slipSourceKg));
    const ok =
      missingOnOrder === 0 &&
      matched > 0 &&
      (slipSourceKg <= 0 || weightDiff < 0.05);
    return {
      ok,
      matched,
      missingOnOrder,
      orderLineCount: orderLines.length,
      orderKg: truncateTo4Decimals(orderKg),
      slipSourceKg: truncateTo4Decimals(slipSourceKg),
      slipAfterWasteKg: truncateTo4Decimals(slipAfterWasteKg),
      weightDiff,
      orderOnlyHint: orderOnlyCount > 0
    };
  }, [selectedOrders, form.products, catalogProducts, catalogProductsById]);

  /** Mét cắt chuẩn hóa để gộp dòng (null khi không có). */
  const normalizeGroupLength = (value: unknown): number | null => {
    const num = parseLocalizedNumber(value ?? '');
    return Number.isFinite(num) && num > 0 ? num : null;
  };

  /** Hao hụt (%) của SP: ưu tiên tỷ lệ đã lưu trên lệnh SX, lệnh cũ chưa lưu thì tra danh mục. */
  const resolveWastePercent = (
    lines: MixingProductionOrder['productLines'],
    catalog?: ProductOption
  ): number | undefined => lines.find(line => line.wastePercent !== undefined)?.wastePercent ?? catalog?.wastePercent;

  type OrderLineGroup = {
    key: string;
    /** Khóa chọn (id hoặc id§biến thể) — dùng tra lựa chọn/chip. */
    selKey?: string;
    spId: string;
    length: number | null;
    code: string;
    catalog?: ProductOption;
    lines: MixingProductionOrder['productLines'];
  };

  /**
   * Gom các dòng lệnh SX theo (san_pham_id, quy_cach_m_dai) — cùng SP nhưng khác
   * mét cắt tách nhóm riêng; mỗi dòng lệnh chỉ tính 1 lần trong cả block.
   */
  const collectGroupedOrderLines = (codes: string[], ids: string[] = []): OrderLineGroup[] => {
    const groups = new Map<string, OrderLineGroup>();
    const consumed = new Set<MixingProductionOrder['productLines'][number]>();
    codes
      .map(code => code.trim())
      .filter(Boolean)
      .forEach((code, codeIndex) => {
        const id = (ids[codeIndex] || '').trim();
        const catalog =
          (id ? catalogProductsById.get(baseProductId(id)) : undefined) || findCatalogProductByAnyCode(catalogProducts, code);
        const lines = findOrderProductLines(selectedOrder, code, id).filter(line => {
          if (consumed.has(line)) return false;
          consumed.add(line);
          return true;
        });
        for (const line of lines) {
          const spId = line.productId?.trim() || catalog?.id?.trim() || baseProductId(id);
          const length = normalizeGroupLength(line.quyCachMDai);
          // Biến thể đã chọn (id§...) tách nhóm riêng để mỗi tên ghép/ghi chú một dòng hao hụt.
          const selKey = id.includes(VARIANT_SEP) ? id : spId;
          const key = `${selKey}__m:${length !== null ? length.toFixed(3) : 'none'}`;
          let group = groups.get(key);
          if (!group) {
            group = { key, selKey, spId, length, code: code || line.productCode, catalog, lines: [] };
            groups.set(key, group);
          }
          if (!group.catalog && catalog) group.catalog = catalog;
          group.lines.push(line);
        }
        // Mã đã chọn nhưng không khớp dòng lệnh nào vẫn giữ 1 nhóm rỗng để hiển
        // thị hao hụt theo danh mục (SL quy đổi = 0).
        if (lines.length === 0) {
          const emptyKey = `${id || normalizeProductLookupKey(code)}__empty:${codeIndex}`;
          if (!groups.has(emptyKey)) {
            groups.set(emptyKey, { key: emptyKey, spId: id, length: null, code, catalog, lines: [] });
          }
        }
      });
    return [...groups.values()];
  };

  /**
   * Hao hụt + SL quy đổi trước hao hụt của TỪNG nhóm (san_pham_id, quy_cach_m_dai)
   * đã chọn (lấy theo lệnh SX + danh mục SP). Dùng để hiển thị mỗi nhóm 1 dòng
   * và để tính lại "Tổng SL sau hao hụt".
   */
  const resolveWasteBreakdown = (codes: string[], ids: string[] = []) =>
    collectGroupedOrderLines(codes, ids).map(group => {
      const selectedOption = ((group.selKey || group.spId) ? productOptionsById.get(group.selKey || group.spId) : undefined)
        || productOptionsByCode.get(normalizeProductLookupKey(group.code));
      const orderLine = group.lines[0];
      // Không quy đổi được ra kg → coi như 0 (null làm sai công thức tổng).
      const kg = sumOrderProductWeight(group.lines, group.catalog).sourceKg;
      const tenSanXuat =
        selectedOption?.tenSanXuat?.trim() ||
        orderLine?.productionName?.trim() ||
        orderLine?.productName?.trim() ||
        group.catalog?.tenSanXuat?.trim() ||
        group.catalog?.name ||
        group.code;
      const productionDisplayName =
        selectedOption?.productionName?.trim() ||
        orderLine?.productionName?.trim() ||
        group.catalog?.productionName?.trim() ||
        buildOrderProductionName(tenSanXuat, {
          nhomVthh: group.catalog?.nhomVthh,
          maAmis: group.catalog?.amisCode || group.catalog?.newCode,
          cutLengthM: orderLine?.quyCachMDai
        }) ||
        tenSanXuat;
      return {
        code: group.code,
        name: selectedOption?.name?.trim() || orderLine?.productName?.trim() || group.catalog?.name || group.code,
        // Keep this identical to the selected chip label (ten_san_xuat first).
        tenSanXuat: productionDisplayName,
        linePrefix: selectedOption?.linePrefix || '',
        waste: resolveWastePercent(group.lines, group.catalog) ?? 0,
        hasWaste: resolveWastePercent(group.lines, group.catalog) !== undefined,
        kg
      };
    });

  /** Tổng SL theo ĐVT Cuộn / Tấm của các SP đã chọn trên lệnh SX (gộp theo nhóm, không trùng). */
  const resolveSelectedUnitTotals = (codes: string[], ids: string[] = []) => {
    let cuon = 0;
    let tam = 0;
    for (const group of collectGroupedOrderLines(codes, ids)) {
      for (const line of group.lines) {
        const qty = Number(line.quantity);
        if (!Number.isFinite(qty) || qty <= 0) continue;
        if (isCuonProduct(line.unit)) cuon += qty;
        else if (isTamProduct(line.unit)) tam += qty;
      }
    }
    return { cuon: roundMixing(cuon), tam: roundMixing(tam) };
  };

  /** Tổng Cuộn/Tấm (theo lệnh SX) của toàn bộ SP trong danh sách NVL phụ — gộp theo ID để không trùng. */
  const secondaryUnitTotalsText = (() => {
    const seen = new Set<string>();
    const codes: string[] = [];
    const ids: string[] = [];
    for (const product of form.secondaryProducts) {
      product.maSpCodes.forEach((code, index) => {
        const trimmed = code.trim();
        if (!trimmed) return;
        const id = product.maSpIds[index]?.trim() || '';
        const key = id || normalizeProductLookupKey(trimmed);
        if (!key || seen.has(key)) return;
        seen.add(key);
        codes.push(trimmed);
        ids.push(id);
      });
    }
    if (codes.length === 0) return '';
    const totals = resolveSelectedUnitTotals(codes, ids);
    return `Tổng: ${formatUnitTotal(totals.cuon)} Cuộn, ${formatUnitTotal(totals.tam)} Tấm`;
  })();

  const updateProduct = (productKey: string, patch: Partial<ProductForm>) => {
    setForm(prev => ({
      ...prev,
      products: prev.products.map(product =>
        product.key === productKey ? { ...product, ...patch } : product
      )
    }));
  };

  const updateManualSourceQuantity = (productKey: string, value: string) => {
    setForm(prev => ({
      ...prev,
      products: prev.products.map(product => {
        if (product.key !== productKey) return product;
        const source = parseNumberOrNull(value);
        const waste = parseNumberOrNull(product.haoHut) ?? 0;
        return {
          ...product,
          soLuongGoc: value,
          tongTrongLuong: source === null ? '' : String(roundMixing(source * (1 + waste / 100)))
        };
      })
    }));
  };

  // Giữ đúng vị trí từng mã (kể cả ô trống '') để maSpIds[index] luôn ứng với maSpCodes[index].
  const resolveValidProductIds = (codes: string[], currentIds: string[] = []): string[] =>
    codes.map((code, index) => {
      const id = currentIds[index]?.trim();
      if (id) return id;
      const catalog = findCatalogProductByAnyCode(catalogProducts, code);
      if (catalog?.id?.trim()) return catalog.id.trim();
      const orderLine = selectedOrder?.productLines.find(
        item => normalizeProductLookupKey(item.productCode) === normalizeProductLookupKey(code)
      );
      if (orderLine?.productId?.trim()) return orderLine.productId.trim();
      return '';
    });

  const buildSingleProductFromCode = (
    code: string,
    productId = '',
    order: MixingProductionOrder | null = selectedOrder,
    sourceLines?: MixingProductionOrder['productLines']
  ): ProductForm => {
    const catalog = productId
      ? catalogProductsById.get(baseProductId(productId)) || findCatalogProductByAnyCode(catalogProducts, code)
      : findCatalogProductByAnyCode(catalogProducts, code);
    const orderLines = sourceLines ?? findOrderProductLines(order, code, productId);
    const orderLine = orderLines[0];
    const resolvedId = productId.trim() || catalog?.id?.trim() || (orderLine ? resolveOrderLineProductId(orderLine) : '');
    const { sourceKg, allConverted } = sumOrderProductWeight(orderLines, catalog);
    // Không quy đổi được ra kg → mặc định 0 (null làm sai công thức); vẫn cho nhập tay để chỉnh.
    const waste = resolveWastePercent(orderLines, catalog) ?? 0;
    return {
      ...emptyProduct(),
      maSpCodes: [code],
      maSpIds: resolvedId ? [resolvedId] : [],
      maSp: code,
      tenSp: '',
      soLuongGoc: String(roundMixing(sourceKg)),
      soLuongTuDong: allConverted,
      haoHut: String(waste),
      tongTrongLuong: String(roundMixing(sourceKg * (1 + waste / 100))),
      lines: [emptyLine()]
    };
  };

  /**
   * Ô "Mã sản phẩm" cho phép chọn nhiều SP dùng chung 1 công thức trộn.
   * NVL chính không tự fill từ danh mục SP — người dùng tự thêm từng dòng.
   */
  const buildMergedProductFromCodes = (
    codes: string[],
    productIds: string[] = [],
    order: MixingProductionOrder | null = selectedOrder
  ): ProductForm => {
    if (codes.length === 0) return emptyProduct();
    if (codes.length === 1) return buildSingleProductFromCode(codes[0], productIds[0] || '', order);

    const resolvedIds = resolveValidProductIds(codes, productIds);

    // Cộng SL quy đổi trước hao hụt theo TỪNG nhóm (san_pham_id, quy_cach_m_dai);
    // Tổng SL sau hao hụt = Σ (kg_i × (1 + tỷ lệ hao hụt_i / 100)) — mỗi nhóm một tỷ lệ riêng.
    let sumKg = 0;
    let sumAfterWaste = 0;
    let allConverted = true;
    const groups = collectGroupedOrderLines(codes, resolvedIds);
    for (const group of groups) {
      const productWeight = sumOrderProductWeight(group.lines, group.catalog);
      if (!productWeight.allConverted) allConverted = false;
      const kg = productWeight.sourceKg;
      const wastePercent = resolveWastePercent(group.lines, group.catalog) ?? 0;
      sumKg += kg;
      sumAfterWaste += kg * (1 + wastePercent / 100);
    }

    const waste = sumKg > 0
      ? roundMixing((sumAfterWaste / sumKg - 1) * 100)
      : (groups[0] && resolveWastePercent(groups[0].lines, groups[0].catalog)) ?? 0;

    return {
      ...emptyProduct(),
      maSpCodes: codes,
      maSpIds: resolvedIds,
      maSp: codes.join(', '),
      tenSp: '',
      soLuongGoc: String(roundMixing(sumKg)),
      soLuongTuDong: allConverted,
      haoHut: String(waste),
      tongTrongLuong: String(roundMixing(sumAfterWaste)),
      lines: [emptyLine()]
    };
  };

  /** Chip lệnh SX chỉ hiện mã lệnh; danh sách tìm kiếm vẫn tra được tên lệnh/máy. */
  const orderOptionLabel = (order: MixingProductionOrder) => order.orderCode.trim();

  const orderOptionSearchText = (order: MixingProductionOrder) =>
    `${order.orderCode} ${order.orderName || ''} ${order.machine} ${getMachineDisplayName(order.machine)}`;

  /**
   * Chọn nhiều lệnh SX (select2) — các lệnh phải cùng máy, bỏ qua lệnh đã xong.
   * Giữ nguyên SP/NVL đã nhập; máy phiếu tự điền theo máy chung khi còn trống.
   */
  const updateSelectedOrders = (next: MixingProductionOrder[]) => {
    const currentKeys = new Set(selectedOrders.map(order => order.id));
    const added = next.filter(order => !currentKeys.has(order.id));
    for (const order of added) {
      if (!editingId && !order.requiresMixingRatio) {
        setError(`Lệnh SX ${order.orderCode} chưa được đánh dấu “Cần tỷ lệ trộn”.`);
        return;
      }
      if (!editingId && orderCodesWithMixingNorm.has(normalizeProductLookupKey(order.orderCode))) {
        setError(`Lệnh SX ${order.orderCode} đã có tỷ lệ phiếu trộn định mức. Vui lòng chọn lệnh khác trong danh sách.`);
        return;
      }
      if (isMixingDoneOrderStatus(order.status)) {
        setError(`Lệnh SX ${order.orderCode} đã ${String(order.status).trim()}, không thể tạo phiếu trộn định mức.`);
        return;
      }
    }
    const machineKeys = new Set(
      next.map(order => normalizeMachineKey(order.machine)).filter(Boolean)
    );
    const reference = next.find(order => normalizeMachineKey(order.machine));
    const offender = next.find(
      order => normalizeMachineKey(order.machine) && reference && !isSameMachineGroup(order.machine, reference.machine)
    );
    if (machineKeys.size > 1 && reference && offender) {
      setError(
        `Các lệnh SX phải cùng máy/nhóm máy.` +
        ` ${offender.orderCode} (máy ${offender.machine.trim() || '—'} · nhóm ${machineGroupLabel(offender.machine)}) không cùng nhóm với ${reference.orderCode} (máy ${reference.machine.trim() || '—'} · nhóm ${machineGroupLabel(reference.machine)}).`
      );
      return;
    }
    const codes = next.map(order => order.orderCode);
    setForm(prev => {
      const commonMachine = next.find(order => normalizeMachineKey(order.machine))?.machine.trim() || '';
      return {
        ...prev,
        maLenhSx: codes.join(', '),
        may: prev.may.trim() || commonMachine
      };
    });
    setError('');
  };

  /** Đổi máy phiếu — bỏ các lệnh đã chọn không cùng máy mới. */
  const updateNormMachine = (machine: string) => {
    const nextMachine = machine.trim();
    const codes = splitLsxCodes(form.maLenhSx);
    const byCode = new Map(
      productionOrders.map(order => [normalizeProductLookupKey(order.orderCode), order])
    );
    const kept: string[] = [];
    const dropped: string[] = [];
    for (const code of codes) {
      const order = byCode.get(normalizeProductLookupKey(code));
      const orderMachine = normalizeMachineKey(order?.machine || '');
      if (!order || !orderMachine || !nextMachine || isSameMachineGroup(order.machine, nextMachine)) {
        kept.push(code);
      } else {
        dropped.push(code);
      }
    }
    if (dropped.length > 0) {
      setError(`Đã bỏ lệnh không cùng máy ${nextMachine || '—'}: ${dropped.join(', ')}.`);
    } else {
      setError('');
    }
    setForm(prev => ({ ...prev, may: nextMachine, maLenhSx: kept.join(', ') }));
  };

  /** Máy trong phạm vi của người đăng nhập (rỗng phạm vi = tất cả máy). */
  const scopedMachines = useMemo(() => {
    if (!machineScope || machineScope.length === 0) return machines;
    return machines.filter(machine => machineInScope(machine, machineScope));
  }, [machines, machineScope]);

  // Người chỉ được phân công đúng 1 máy: phiếu mới tự chọn sẵn máy đó.
  useEffect(() => {
    if (!showForm || editingId || form.may.trim()) return;
    if (scopedMachines.length !== 1) return;
    const only = scopedMachines[0];
    if (only.code) updateNormMachine(only.code);
  }, [showForm, editingId, form.may, scopedMachines]);

  /** Chọn nhiều mã SP trong ô "Mã sản phẩm" của 1 dòng SP — dùng chung 1 công thức trộn. */
  const updateProductCodes = (productKey: string, selected: ProductOption[]) => {
    const codes = selected.map(option => option.code.trim()).filter(Boolean);
    const rawIds = selected.map(option => (option.selectionKey || option.id)?.trim() || '');
    const ids = resolveValidProductIds(codes, rawIds);
    setForm(prev => ({
      ...prev,
      products: prev.products.map(product => {
        if (product.key !== productKey) return product;
        const unchanged =
          codes.length === product.maSpCodes.length &&
          codes.every((code, index) => code === product.maSpCodes[index]) &&
          ids.every((id, index) => id === (product.maSpIds[index] || ''));
        if (unchanged) return product;

        const rebuilt = buildMergedProductFromCodes(codes, ids);
        const currentHasNvl = product.lines.some(line => line.maNvl.trim() || line.tenNvl.trim());
        const keepLines = product.nvlFilled || currentHasNvl;
        const nextLines = keepLines ? product.lines : [emptyLine()];
        return {
          ...rebuilt,
          key: product.key,
          maSpIds: ids,
          tenSp: product.tenSp,
          dinhLuongCoi: product.dinhLuongCoi,
          ghiChu: product.ghiChu,
          lines: nextLines,
          nvlFilled: nextLines.some(line => line.maNvl.trim() || line.tenNvl.trim())
        };
      })
    }));
  };

  /** SP trên phiếu mà lệnh SX đã đổi sang SP khác cùng mã. */
  const replacedProductsOf = (
    block: Pick<ProductForm, 'maSpCodes' | 'maSpIds'>,
    section: Pick<ProductForm, 'maSpIds'>[]
  ): ReplacedNormProduct[] =>
    findReplacedNormProducts(
      block.maSpCodes,
      block.maSpIds.map(baseProductId),
      selectedOrder?.productLines ?? [],
      section.flatMap(item => item.maSpIds.map(baseProductId))
    );

  /** Mọi dòng của SP mới trên lệnh (SP có nhiều dòng thì mỗi dòng một lựa chọn). */
  const orderOptionsOfProduct = (productId: string) =>
    productOptions.filter(option => option.linePrefix && option.id === productId);

  /** Thay SP cũ bằng SP mới trên lệnh ở cả SP chính và NVL phụ; giữ nguyên NVL đã nhập. */
  const replaceNormProduct = (oldId: string, newId: string) => {
    const replacements = orderOptionsOfProduct(newId);
    if (replacements.length === 0) return;
    const swap = (block: Pick<ProductForm, 'maSpCodes' | 'maSpIds'>) =>
      resolveProductOptionsForCodes(block.maSpCodes, block.maSpIds).flatMap((option, index) =>
        baseProductId(block.maSpIds[index] || '') === oldId ? replacements : [option]
      );
    const needsSwap = (block: Pick<ProductForm, 'maSpIds'>, section: Pick<ProductForm, 'maSpIds'>[]) =>
      block.maSpIds.some(id => baseProductId(id) === oldId) &&
      !section.some(item => item.maSpIds.some(id => baseProductId(id) === newId));
    form.products
      .filter(block => needsSwap(block, form.products))
      .forEach(block => updateProductCodes(block.key, swap(block)));
    form.secondaryProducts
      .filter(block => needsSwap(block, form.secondaryProducts))
      .forEach(block => updateSecondaryProductCodes(block.key, swap(block)));
  };

  /** SP đã chọn: mỗi SP một dòng, xếp theo khổ rồi m dài (thứ tự lưu trên phiếu không đổi). */
  const renderSelectedProducts = (selected: ProductOption[], onChange: (next: ProductOption[]) => void) => {
    const rows = selected
      .map((option, position) => {
        const name = option.productionName || option.tenSanXuat || option.name;
        return {
          option,
          position,
          name,
          size: resolveNormProductSize({
            code: option.code,
            productionName: name,
            catalogWidth: option.width,
            orderLength: option.cutLengthM
          })
        };
      })
      .sort((a, b) => compareNormProductSize(a.size, b.size) || a.name.localeCompare(b.name, 'vi', { numeric: true }));
    return (
      <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
        <table className="w-full min-w-[480px] text-left text-xs font-semibold text-zinc-800">
          <thead className="bg-zinc-100 text-[11px] font-bold text-zinc-600">
            <tr>
              <th className="whitespace-nowrap px-2 py-1.5">#STT</th>
              <th className="whitespace-nowrap px-2 py-1.5">Mã sản phẩm</th>
              <th className="w-full px-2 py-1.5">Tên sản xuất</th>
              <th className="px-2 py-1.5"><span className="sr-only">Bỏ sản phẩm</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ option, position, name, size }, index) => (
              <tr
                key={`${option.selectionKey || option.id || option.code}-${position}`}
                className={index === 0 ? '' : `border-t ${rows[index - 1].size.width === size.width ? 'border-zinc-100' : 'border-zinc-400'}`}
              >
                <td className="whitespace-nowrap px-2 py-1 text-zinc-500">{option.linePrefix || '—'}</td>
                <td className="whitespace-nowrap px-2 py-1">{option.amisCode || option.code}</td>
                <td className="px-2 py-1">{name}</td>
                <td className="px-2 py-1 text-right">
                  <button
                    type="button"
                    onClick={() => onChange(selected.filter((_, itemPosition) => itemPosition !== position))}
                    className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Bỏ sản phẩm này"
                    aria-label={`Bỏ ${name}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const renderReplacedProducts = (
    block: Pick<ProductForm, 'maSpCodes' | 'maSpIds'>,
    section: Pick<ProductForm, 'maSpIds'>[]
  ) =>
    replacedProductsOf(block, section).map(item => {
      const oldName = catalogProductsById.get(item.productId)?.productionName || item.code;
      return (
        <div
          key={`${item.index}-${item.productId}`}
          role="alert"
          className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900"
        >
          <span>
            Lệnh SX không còn <strong>{oldName}</strong>.
            {item.candidateIds.length === 0 ? ' Hãy bỏ sản phẩm này khỏi phiếu.' : ' Lệnh đang dùng sản phẩm khác cùng mã:'}
          </span>
          {item.candidateIds.map(id => (
            <button
              key={id}
              type="button"
              onClick={() => replaceNormProduct(item.productId, id)}
              className="inline-flex min-h-8 items-center rounded-lg border border-amber-400 bg-white px-2.5 py-1 text-left font-extrabold text-amber-900 hover:bg-amber-100"
            >
              Thay bằng {[...new Set(orderOptionsOfProduct(id).map(productLabel))].join(', ')}
            </button>
          ))}
        </div>
      );
    });

  /**
   * Block đã lưu có tổng sau hao hụt khác mức tính theo lệnh SX hiện tại.
   * Chỉ xét block khớp đủ dòng lệnh và mọi SP có hao hụt, để không ghi đè bằng số thiếu.
   */
  const outdatedWasteBlocks = !selectedOrder
    ? []
    : form.products.flatMap(product => {
        if (product.maSpCodes.length === 0 || replacedProductsOf(product, form.products).length > 0) return [];
        if (!resolveWasteBreakdown(product.maSpCodes, product.maSpIds).every(row => row.hasWaste)) return [];
        const next = buildMergedProductFromCodes(product.maSpCodes, product.maSpIds);
        const nextTotal = parseNumberOrNull(next.tongTrongLuong);
        if (!next.soLuongTuDong || nextTotal === null) return [];
        const currentTotal = parseNumberOrNull(product.tongTrongLuong) ?? 0;
        // Tổng đã lưu làm tròn 3 số lẻ nên bỏ qua chênh lệch rất nhỏ.
        return Math.abs(nextTotal - currentTotal) < 0.01 ? [] : [{ key: product.key, currentTotal, nextTotal, next }];
      });

  const recalculateWaste = () => {
    const byKey = new Map(outdatedWasteBlocks.map(item => [item.key, item.next]));
    setForm(prev => ({
      ...prev,
      products: prev.products.map(product => {
        const next = byKey.get(product.key);
        return next
          ? {
              ...product,
              soLuongGoc: next.soLuongGoc,
              soLuongTuDong: next.soLuongTuDong,
              haoHut: next.haoHut,
              tongTrongLuong: next.tongTrongLuong
            }
          : product;
      })
    }));
  };

  const addProduct = () => {
    setForm(prev => ({ ...prev, products: [...prev.products, emptyProduct()] }));
  };

  /** SP đã có trên phiếu (đã Add / chọn tay) — vẫn hiện trong modal, đánh dấu. */
  const usedProductKeysOnForm = useMemo(() => {
    const keys = new Set<string>();
    for (const product of form.products) {
      product.maSpIds.forEach(id => {
        const trimmed = String(id || '').trim();
        if (trimmed) {
          keys.add(trimmed);
          keys.add(baseProductId(trimmed));
        }
      });
      product.maSpCodes.forEach(code => {
        const trimmed = code.trim();
        if (trimmed) keys.add(normalizeProductLookupKey(trimmed));
      });
    }
    return keys;
  }, [form.products]);

  /** SP đang gắn trên block mở modal — tick sẵn giống lúc chọn. */
  const preselectedProductKeysForModal = useMemo(() => {
    const keys = new Set<string>();
    const target = form.products.find(item => item.key === productGroupTargetKey);
    if (!target) return keys;
    target.maSpIds.forEach(id => {
      const trimmed = String(id || '').trim();
      if (trimmed) {
        keys.add(trimmed);
        keys.add(baseProductId(trimmed));
      }
    });
    target.maSpCodes.forEach(code => {
      const trimmed = code.trim();
      if (trimmed) keys.add(normalizeProductLookupKey(trimmed));
    });
    return keys;
  }, [form.products, productGroupTargetKey]);

  const optionMatchesKeySet = (option: ProductOption, keys: Set<string>) => {
    if (!keys.size) return false;
    const candidates = [
      option.selectionKey,
      option.id,
      option.id ? baseProductId(option.id) : '',
      normalizeProductLookupKey(option.code)
    ]
      .map(value => String(value || '').trim())
      .filter(Boolean);
    return candidates.some(key => keys.has(key));
  };

  const groupModalProducts = useMemo((): MixingNormGroupProduct[] => {
    // Chỉ hiện SP của block đang mở + SP chưa gắn block nào.
    // SP đã chọn ở block khác → ẩn. Sort khổ → độ li trong từng nhóm (modal).
    return productOptions
      .filter(option => {
        const onThisBlock = optionMatchesKeySet(option, preselectedProductKeysForModal);
        const usedElsewhere =
          optionMatchesKeySet(option, usedProductKeysOnForm) && !onThisBlock;
        return Boolean(option.linePrefix) && !usedElsewhere;
      })
      .map(option => {
        const catalog = option.id ? catalogProductsById.get(option.id) : undefined;
        return {
          key: option.selectionKey || option.id || option.code,
          id: option.id,
          code: option.code,
          amisCode: option.amisCode || catalog?.amisCode,
          name: option.name,
          tenSanXuat: option.tenSanXuat || catalog?.tenSanXuat,
          productionName: option.productionName || catalog?.productionName,
          nhomVthh: option.nhomVthh || catalog?.nhomVthh,
          mang: option.mang || catalog?.mang,
          hangPhe: option.hangPhe || catalog?.hangPhe,
          doLi: option.doLi || catalog?.doLi,
          width: option.width ?? catalog?.width,
          zem: option.zem || catalog?.zem,
          dinhMucKg: option.dinhMucKg || catalog?.dinhMucKg,
          doDaiM: option.doDaiM || catalog?.doDaiM,
          mau: option.mau || catalog?.mau,
          tcmb: option.tcmb ?? catalog?.tcmb,
          tcmn: option.tcmn || catalog?.tcmn,
          giaRe: option.giaRe || catalog?.giaRe,
          np: option.np || catalog?.np,
          off: option.off || catalog?.off,
          linePrefix: option.linePrefix,
          selectionKey: option.selectionKey
        };
      })
      .sort(compareByKhoThenLi);
  }, [productOptions, catalogProductsById, usedProductKeysOnForm, preselectedProductKeysForModal]);

  const openProductGroupModal = (productKey: string) => {
    if (selectedOrders.length === 0) {
      setError('Chọn lệnh SX trước khi chọn nhanh sản phẩm theo nhóm.');
      setErrorProductKey(productKey);
      return;
    }
    if (productOptions.length === 0) {
      setError('Lệnh SX chưa có sản phẩm để gom nhóm.');
      setErrorProductKey(productKey);
      return;
    }
    setError('');
    setErrorProductKey('');
    setProductGroupTargetKey(productKey);
  };

  const resolveGroupProductsToOptions = (items: MixingNormGroupProduct[]): ProductOption[] =>
    items
      .map(item => productOptionsById.get(item.selectionKey || item.id || item.key) || productOptionsById.get(item.id))
      .filter((item): item is ProductOption => Boolean(item));

  /** Gỡ SP khỏi các block khác khi gắn vào block đích (tránh trùng mã trên phiếu). */
  const stripProductIdsFromOtherBlocks = (
    products: ProductForm[],
    targetKey: string,
    takenIds: Set<string>
  ): ProductForm[] => {
    if (takenIds.size === 0) return products;
    return products.map(product => {
      if (product.key === targetKey) return product;
      const keepIndexes = product.maSpIds
        .map((id, index) => {
          const key = (id || '').trim();
          const base = key ? baseProductId(key) : '';
          const codeKey = normalizeProductLookupKey(product.maSpCodes[index] || '');
          if ((key && takenIds.has(key)) || (base && takenIds.has(base)) || (codeKey && takenIds.has(codeKey))) {
            return -1;
          }
          return index;
        })
        .filter(index => index >= 0);
      if (keepIndexes.length === product.maSpIds.length) return product;
      const codes = keepIndexes.map(index => product.maSpCodes[index]).filter(Boolean);
      const ids = keepIndexes.map(index => product.maSpIds[index]);
      if (codes.length === 0) {
        return {
          ...product,
          maSpCodes: [],
          maSpIds: [],
          maSp: '',
          soLuongGoc: '',
          tongTrongLuong: '',
          soLuongTuDong: true
        };
      }
      const rebuilt = buildMergedProductFromCodes(codes, ids);
      return {
        ...rebuilt,
        key: product.key,
        tenSp: product.tenSp,
        dinhLuongCoi: product.dinhLuongCoi,
        ghiChu: product.ghiChu,
        lines: product.lines,
        nvlFilled: product.nvlFilled
      };
    });
  };

  /** Tick nhóm / tick từng SP trong modal → gắn vào block SP đang mở. */
  const applyGroupedProductsToForm = (payload: MixingNormGroupAddPayload) => {
    const targetKey = productGroupTargetKey;

    if (payload.mode === 'products') {
      const selected = resolveGroupProductsToOptions(payload.products);
      if (selected.length === 0) {
        setError('Sản phẩm đã chọn không còn hợp lệ.');
        setErrorProductKey(targetKey);
        return;
      }
      const codes = selected.map(item => item.code.trim()).filter(Boolean);
      const ids = resolveValidProductIds(
        codes,
        selected.map(item => (item.selectionKey || item.id || '').trim())
      );
      const rebuilt = buildMergedProductFromCodes(codes, ids);
      const takenIds = new Set<string>();
      ids.forEach(id => {
        const trimmed = id.trim();
        if (!trimmed) return;
        takenIds.add(trimmed);
        takenIds.add(baseProductId(trimmed));
      });
      codes.forEach(code => {
        const key = normalizeProductLookupKey(code);
        if (key) takenIds.add(key);
      });

      setForm(prev => {
        const index = prev.products.findIndex(item => item.key === targetKey);
        if (index < 0) {
          return { ...prev, products: [...prev.products, { ...rebuilt, tenSp: '' }] };
        }
        const current = prev.products[index];
        const currentHasNvl = current.lines.some(line => line.maNvl.trim() || line.tenNvl.trim());
        const keepLines = current.nvlFilled || currentHasNvl;
        const mergedCodes = [...current.maSpCodes];
        const mergedIds = [...current.maSpIds];
        codes.forEach((code, codeIndex) => {
          const id = ids[codeIndex] || '';
          const already = mergedIds.some(
            (existing, existingIndex) =>
              (id && (existing === id || baseProductId(existing) === baseProductId(id))) ||
              normalizeProductLookupKey(mergedCodes[existingIndex] || '') === normalizeProductLookupKey(code)
          );
          if (already) return;
          mergedCodes.push(code);
          mergedIds.push(id);
        });
        const merged = buildMergedProductFromCodes(mergedCodes, mergedIds);
        const filled: ProductForm = {
          ...merged,
          key: current.key,
          tenSp: current.tenSp,
          dinhLuongCoi: current.dinhLuongCoi,
          ghiChu: current.ghiChu,
          lines: keepLines ? current.lines : merged.lines,
          nvlFilled: keepLines
            ? current.nvlFilled || currentHasNvl
            : merged.lines.some(line => line.maNvl.trim() || line.tenNvl.trim())
        };
        const nextProducts = [...prev.products];
        nextProducts[index] = filled;
        return {
          ...prev,
          products: stripProductIdsFromOtherBlocks(nextProducts, current.key, takenIds)
        };
      });
      setProductGroupTargetKey('');
      setError('');
      setErrorProductKey('');
      setMessage(`Đã thêm ${selected.length} sản phẩm vào SP đang chọn.`);
      return;
    }

    const blocks = payload.groups
      .map(group => {
        const selected = resolveGroupProductsToOptions(group.products);
        if (selected.length === 0) return null;
        const codes = selected.map(item => item.code.trim()).filter(Boolean);
        const ids = resolveValidProductIds(
          codes,
          selected.map(item => (item.selectionKey || item.id || '').trim())
        );
        const rebuilt = buildMergedProductFromCodes(codes, ids);
        return {
          ...rebuilt,
          tenSp: group.category.label
        };
      })
      .filter((item): item is ProductForm => Boolean(item));

    if (blocks.length === 0) {
      setError('Nhóm đã chọn không còn sản phẩm hợp lệ.');
      setErrorProductKey(targetKey);
      return;
    }

    const takenIds = new Set<string>();
    blocks.forEach(block => {
      block.maSpIds.forEach(id => {
        const trimmed = id.trim();
        if (!trimmed) return;
        takenIds.add(trimmed);
        takenIds.add(baseProductId(trimmed));
      });
      block.maSpCodes.forEach(code => {
        const key = normalizeProductLookupKey(code);
        if (key) takenIds.add(key);
      });
    });

    setForm(prev => {
      const index = prev.products.findIndex(item => item.key === targetKey);
      if (index < 0) {
        return { ...prev, products: stripProductIdsFromOtherBlocks([...prev.products, ...blocks], '', takenIds) };
      }
      const current = prev.products[index];
      const currentHasNvl = current.lines.some(line => line.maNvl.trim() || line.tenNvl.trim());
      const keepLines = current.nvlFilled || currentHasNvl;
      const [first, ...rest] = blocks;
      const filledFirst: ProductForm = {
        ...first,
        key: current.key,
        dinhLuongCoi: current.dinhLuongCoi,
        ghiChu: current.ghiChu,
        lines: keepLines ? current.lines : first.lines,
        nvlFilled: keepLines
          ? current.nvlFilled || currentHasNvl
          : first.lines.some(line => line.maNvl.trim() || line.tenNvl.trim())
      };
      const nextProducts = [...prev.products];
      nextProducts.splice(index, 1, filledFirst, ...rest);
      return {
        ...prev,
        products: stripProductIdsFromOtherBlocks(nextProducts, current.key, takenIds)
      };
    });
    setProductGroupTargetKey('');
    setError('');
    setErrorProductKey('');
    setMessage(
      blocks.length === 1
        ? `Đã gắn nhóm “${blocks[0].tenSp}” vào SP đang chọn.`
        : `Đã gắn ${blocks.length} nhóm vào phiếu (SP hiện tại + ${blocks.length - 1} block mới).`
    );
  };

  /**
   * Bấm "Thêm sản phẩm" ở NVL phụ: tự điền + chọn các sản phẩm đã chọn ở
   * block sản phẩm chính cùng vị trí (block phụ #N lấy SP của block chính #N).
   * Bỏ qua mã SP đã dùng ở block phụ khác (trùng sẽ bị chặn khi lưu) và giữ
   * nguyên VTHH mặc định như khi chọn tay. Không có SP tương ứng ở vị trí đó
   * thì để trống cho người dùng chọn.
   */
  const addSecondaryProduct = () => {
    setForm(prev => {
      const block = emptySecondaryProduct();
      const source = prev.products[prev.secondaryProducts.length];
      const codes = source ? [...source.maSpCodes] : [];
      if (codes.length > 0) {
        const ids = resolveValidProductIds(codes, source ? [...source.maSpIds] : []);
        const takenIds = new Set<string>();
        for (const other of prev.secondaryProducts) {
          for (const id of other.maSpIds) {
            if (id) takenIds.add(id);
          }
        }
        const keptCodes: string[] = [];
        const keptIds: string[] = [];
        codes.forEach((code, i) => {
          const id = ids[i] || '';
          if (id && takenIds.has(id)) return;
          keptCodes.push(code);
          keptIds.push(id);
        });
        if (keptCodes.length > 0) {
          const defaultVthh = resolveDefaultSecondaryVthh(
            { maSpCodes: keptCodes, maSpIds: keptIds },
            prev.products,
            catalogProductsById,
            catalogProducts
          );
          block.maSpCodes = keptCodes;
          block.maSpIds = keptIds;
          block.maSp = keptCodes.join(', ');
          if (defaultVthh) {
            block.lines = block.lines.map(line =>
              !line.nhomVthh ? { ...line, nhomVthh: defaultVthh } : line
            );
          }
        }
      }
      return {
        ...prev,
        secondaryProducts: [...prev.secondaryProducts, block]
      };
    });
  };

  const removeProduct = (productKey: string) => {
    setForm(prev => {
      const next = prev.products.filter(item => item.key !== productKey);
      return { ...prev, products: next.length > 0 ? next : [emptyProduct()] };
    });
  };

  const removeSecondaryProduct = (productKey: string) => {
    setForm(prev => ({
      ...prev,
      secondaryProducts: prev.secondaryProducts.filter(item => item.key !== productKey)
    }));
  };

  const updateSecondaryProductCodes = (productKey: string, selected: ProductOption[]) => {
    const codes = selected.map(option => option.code.trim()).filter(Boolean);
    const rawIds = selected.map(option => (option.selectionKey || option.id)?.trim() || '');
    const ids = resolveValidProductIds(codes, rawIds);
    setForm(prev => ({
      ...prev,
      secondaryProducts: prev.secondaryProducts.map(product => {
        if (product.key !== productKey) return product;
        const unchanged =
          codes.length === product.maSpCodes.length &&
          codes.every((code, index) => code === product.maSpCodes[index]) &&
          ids.every((id, index) => id === (product.maSpIds[index] || ''));
        if (unchanged) return product;
        const defaultVthh = resolveDefaultSecondaryVthh(
          { maSpCodes: codes, maSpIds: ids },
          prev.products,
          catalogProductsById,
          catalogProducts
        );
        const nextLines = defaultVthh
          ? product.lines.map(line => (!line.nhomVthh ? { ...line, nhomVthh: defaultVthh } : line))
          : product.lines;
        return {
          ...product,
          maSpCodes: codes,
          maSpIds: ids,
          maSp: codes.join(', '),
          lines: nextLines
        };
      })
    }));
  };

  const updateLine = (productKey: string, lineKey: string, patch: Partial<LineForm>) => {
    setForm(prev => ({
      ...prev,
      products: prev.products.map(product => {
        if (product.key !== productKey) return product;
        const lines = product.lines.map(line => line.key === lineKey ? { ...line, ...patch } : line);
        const batchTotal = lines.reduce((sum, line) => sum + (parseNumberOrNull(line.giaTri) ?? 0), 0);
        return { ...product, lines, dinhLuongCoi: batchTotal > 0 ? String(roundMixing(batchTotal)) : '' };
      })
    }));
  };

  const patchLineFromMaterial = (line: LineForm, materialId: string): LineForm => {
    const selectedId = materialId.trim();
    const material = matchMaterialInPool(materials, {
      id: selectedId, code: selectedId, productionName: line.tenNvlSanXuat
    });
    if (!material) {
      return {
        ...line,
        materialId: '',
        maNvl: '',
        tenNvl: '',
        tenNvlSanXuat: '',
        phanLoai: ''
      };
    }
    if (material.id && material.id === line.materialId) {
      return {
        ...line,
        maNvl: material.code,
        tenNvl: material.name,
        phanLoai: material.phanLoai || line.phanLoai,
        donVi: material.phanLoai === 'Nguyên vật liệu phụ' ? (material.donViGoc || material.unit || 'kg') : line.donVi
      };
    }
    const sameCode = normalizeProductLookupKey(material.code) === normalizeProductLookupKey(line.maNvl);
    const nextProduction = material.productionName.trim() || (sameCode ? line.tenNvlSanXuat : '');
    return {
      ...line,
      materialId: material.id,
      maNvl: material.code,
      tenNvl: material.name,
      tenNvlSanXuat: nextProduction,
      phanLoai: material.phanLoai,
      donVi: material.phanLoai === 'Nguyên vật liệu phụ' ? (material.donViGoc || material.unit || 'kg') : (material.unit || line.donVi || 'kg')
    };
  };

  const selectMaterialCode = (productKey: string, lineKey: string, materialId: string) => {
    setForm(prev => ({
      ...prev,
      products: prev.products.map(product =>
        product.key !== productKey
          ? product
          : {
              ...product,
              lines: product.lines.map(line =>
                line.key === lineKey ? patchLineFromMaterial(line, materialId) : line
              )
            }
      )
    }));
  };

  const selectSecondaryMaterialCode = (productKey: string, lineKey: string, materialId: string) => {
    setForm(prev => ({
      ...prev,
      secondaryProducts: prev.secondaryProducts.map(product => {
        if (product.key !== productKey) return product;
        const defaultVthh = resolveDefaultSecondaryVthh(
          product,
          prev.products,
          catalogProductsById,
          catalogProducts
        );
        return {
          ...product,
          lines: product.lines.map(line => {
            if (line.key !== lineKey) return line;
            const patched = patchLineFromMaterial(line, materialId);
            const lineMat = findMaterialForLine(patched, secondaryMaterialOptions);
            const isTapeOrStamp = isTapeOrStampMaterial(secondaryMaterialCategory(patched, lineMat));
            return {
              ...patched,
              nhomVthh: isTapeOrStamp ? (patched.nhomVthh || defaultVthh) : ''
            };
          })
        };
      })
    }));
  };

  const addLine = (productKey: string) => {
    setForm(prev => ({
      ...prev,
      products: prev.products.map(product =>
        product.key !== productKey ? product : { ...product, lines: [...product.lines, emptyLine()] }
      )
    }));
  };

  const addSecondaryLine = (productKey: string) => {
    setForm(prev => {
      const target = prev.secondaryProducts.find(p => p.key === productKey);
      const defaultVthh = target
        ? resolveDefaultSecondaryVthh(target, prev.products, catalogProductsById, catalogProducts)
        : '';
      return {
        ...prev,
        secondaryProducts: prev.secondaryProducts.map(product =>
          product.key !== productKey
            ? product
            : { ...product, lines: [...product.lines, emptyLine(defaultVthh)] }
        )
      };
    });
  };

  const removeLine = (productKey: string, lineKey: string) => {
    setForm(prev => ({
      ...prev,
      products: prev.products.map(product => {
        if (product.key !== productKey) return product;
        if (product.lines.length <= 1) return product;
        const lines = product.lines.filter(line => line.key !== lineKey);
        const batchTotal = lines.reduce((sum, line) => sum + (parseNumberOrNull(line.giaTri) ?? 0), 0);
        return { ...product, lines, dinhLuongCoi: batchTotal > 0 ? String(roundMixing(batchTotal)) : '' };
      })
    }));
  };

  const updateSecondaryLine = (productKey: string, lineKey: string, patch: Partial<LineForm>) => {
    setForm(prev => ({
      ...prev,
      secondaryProducts: prev.secondaryProducts.map(product =>
        product.key !== productKey
          ? product
          : {
              ...product,
              lines: product.lines.map(line =>
                line.key === lineKey ? { ...line, ...patch } : line
              )
            }
      )
    }));
  };

  const removeSecondaryLine = (productKey: string, lineKey: string) => {
    setForm(prev => ({
      ...prev,
      secondaryProducts: prev.secondaryProducts.map(product => {
        if (product.key !== productKey) return product;
        if (product.lines.length <= 1) return product;
        return { ...product, lines: product.lines.filter(line => line.key !== lineKey) };
      })
    }));
  };

  const quantitiesFor = (codes: string[], ids: string[]) =>
    collectGroupedOrderLines(codes, ids).flatMap(group => group.lines.flatMap(line => {
      const row = orderQuantity(line);
      return row ? [row] : [];
    }));
  const coverage = compareNormCoverage(
    selectedOrders.flatMap(order => order.productLines.flatMap(line => {
      const row = orderQuantity(line);
      return row ? [row] : [];
    })),
    form.products.flatMap(product => quantitiesFor(product.maSpCodes, product.maSpIds))
  );
  const coverageIssues = coverage.filter(item => item.ambiguous || Math.abs(item.delta) > 1e-6);

  const handleSave = async () => {
    setErrorProductKey('');
    const slipNgay = form.ngay.trim();
    if (!isIsoDate(slipNgay)) {
      setError('Ngày phiếu không hợp lệ.');
      return;
    }
    const orderCodes = splitLsxCodes(form.maLenhSx);
    if (orderCodes.length === 0) {
      setError('Vui lòng chọn ít nhất 1 lệnh SX.');
      return;
    }
    if (!editingId) {
      const existingCode = orderCodes.find(code => orderCodesWithMixingNorm.has(normalizeProductLookupKey(code)));
      if (existingCode) {
        setError(`Lệnh SX ${existingCode} đã có tỷ lệ phiếu trộn định mức. Vui lòng chọn lệnh khác trong danh sách.`);
        return;
      }
    }
    // Lệnh SX lưu dạng text (nhiều lệnh nối nhau) — 1 phiếu cho nhiều lệnh.
    const orderByCode = new Map(
      productionOrders.map(order => [normalizeProductLookupKey(order.orderCode), order])
    );
    const matchedOrders = orderCodes
      .map(code => orderByCode.get(normalizeProductLookupKey(code)))
      .filter((order): order is MixingProductionOrder => Boolean(order));
    if (!editingId) {
      const notRequired = matchedOrders.find(order => !order.requiresMixingRatio);
      if (notRequired) {
        setError(`Lệnh SX ${notRequired.orderCode} chưa được đánh dấu “Cần tỷ lệ trộn”.`);
        return;
      }
    }
    const effectiveMay =
      form.may.trim() ||
      matchedOrders.find(order => normalizeMachineKey(order.machine))?.machine.trim() ||
      '';
    if (!effectiveMay) {
      setError('Vui lòng chọn máy cho phiếu trộn định mức.');
      return;
    }
    const foreignOrder = matchedOrders.find(
      order => {
        const key = normalizeMachineKey(order.machine);
        return key && !isSameMachineGroup(order.machine, effectiveMay);
      }
    );
    if (foreignOrder) {
      setError(
        `Các lệnh SX phải cùng máy/nhóm máy với ${effectiveMay}. ${foreignOrder.orderCode} (máy ${foreignOrder.machine.trim() || '—'} · nhóm ${machineGroupLabel(foreignOrder.machine)}) không cùng nhóm.`
      );
      return;
    }
    const products = form.products.filter(product => product.maSp.trim());
    if (products.length === 0) {
      setErrorProductKey(form.products[0]?.key || '');
      setError('Vui lòng thêm ít nhất 1 sản phẩm.');
      return;
    }

    const seenCodes = new Set<string>();
    const duplicateProduct = products.find(product =>
      product.maSpCodes.some((code, index) => {
        const key = product.maSpIds[index];
        if (!key) return false;
        if (seenCodes.has(key)) return true;
        seenCodes.add(key);
        return false;
      })
    );
    if (duplicateProduct) {
      setErrorProductKey(duplicateProduct.key);
      setError('Các sản phẩm trong cùng phiếu không được trùng mã SP.');
      return;
    }

    for (const [pIndex, product] of products.entries()) {
      const validIds = resolveValidProductIds(product.maSpCodes, product.maSpIds);
      if (!validIds.some(Boolean)) {
        setErrorProductKey(product.key);
        setError(`Sản phẩm #${pIndex + 1} (${product.maSp || '—'}) thiếu san_pham_id hợp lệ. Vui lòng kiểm tra mã sản phẩm.`);
        return;
      }
      const hasMaterial = product.lines.some(line => line.maNvl.trim() || line.tenNvl.trim());
      if (!hasMaterial) {
        setErrorProductKey(product.key);
        setError(`Sản phẩm #${pIndex + 1} (${product.maSp}) cần ít nhất 1 dòng NVL chính.`);
        return;
      }
      if (parseNumberOrNull(product.soLuongGoc) === null) {
        setErrorProductKey(product.key);
        setError(`Không tính được Tổng TL của SP ${product.maSp}. Kiểm tra kết quả quy đổi trong Lệnh SX hoặc Tổng trọng lượng trong danh mục SP.`);
        return;
      }
      const batch = parseNumberOrNull(product.dinhLuongCoi);
      if (batch === null || batch <= 0) {
        setErrorProductKey(product.key);
        setError(`Định lượng 1 cối trộn mẫu của SP ${product.maSp} phải lớn hơn 0.`);
        return;
      }
      const duplicateMain = findDuplicateMixingMaterialLine(product.lines);
      if (duplicateMain) {
        setErrorProductKey(product.key);
        setError(
          duplicateMain.tenNvlSanXuat.trim()
            ? `Sản phẩm ${product.maSp}: NVL chính không được trùng mã và tên sản xuất.`
            : `Sản phẩm ${product.maSp}: NVL chính không được trùng mã hoặc tên.`
        );
        return;
      }
      for (const [lineIndex, line] of product.lines.entries()) {
        if (!line.maNvl.trim() && !line.tenNvl.trim()) continue;
        if (hasTooManyDecimalPlaces(line.giaTri)) {
          setErrorProductKey(product.key);
          setError(`Giá trị NVL #${lineIndex + 1} của SP ${product.maSp} chỉ được có tối đa 4 chữ số sau dấu chấm.`);
          return;
        }
        const value = parseNumberOrNull(line.giaTri);
        if (value === null || value < 0) {
          setErrorProductKey(product.key);
          setError(`Giá trị NVL #${lineIndex + 1} của SP ${product.maSp} phải là số không âm.`);
          return;
        }
      }
      const materialTotal = product.lines.reduce((sum, line) => sum + (parseNumberOrNull(line.giaTri) ?? 0), 0);
      if (materialTotal > batch + 0.0005) {
        setErrorProductKey(product.key);
        setError(
          `SP ${product.maSp}: tổng giá trị NVL (${formatKhoiLuongDisplay(materialTotal)}) ` +
          `không được lớn hơn Định lượng 1 cối trộn mẫu tiêu chuẩn (${formatKhoiLuongDisplay(batch)}).`
        );
        return;
      }
    }

    const seenSecondaryCodes = new Set<string>();
    for (const product of form.secondaryProducts) {
      const duplicateCode = product.maSpCodes.find((code, index) => {
        const key = product.maSpIds[index];
        if (!key) return false;
        if (seenSecondaryCodes.has(key)) return true;
        seenSecondaryCodes.add(key);
        return false;
      });
      if (duplicateCode) {
        setError('Các nhóm NVL phụ không được trùng mã SP.');
        return;
      }
    }

    for (const product of form.secondaryProducts) {
      const hasCodes = product.maSpCodes.length > 0;
      const hasNvl = product.lines.some(line => line.maNvl.trim() || line.tenNvl.trim());
      if (!hasCodes && !hasNvl) continue;
      if (!hasCodes) {
        setError('NVL phụ: vui lòng chọn mã SP.');
        return;
      }
      if (!hasNvl) {
        setError(`NVL phụ của SP ${product.maSp}: cần ít nhất 1 dòng NVL.`);
        return;
      }
      const duplicateSecondary = findDuplicateMixingMaterialLine(product.lines, true);
      if (duplicateSecondary) {
        setError(
          duplicateSecondary.tenNvlSanXuat.trim()
            ? `NVL phụ của SP ${product.maSp}: không được trùng mã, tên sản xuất và Nhóm VTHH.`
            : `NVL phụ của SP ${product.maSp}: không được trùng mã/tên và Nhóm VTHH.`
        );
        return;
      }
      for (const [lineIndex, line] of product.lines.entries()) {
        if (!line.maNvl.trim() && !line.tenNvl.trim()) continue;
        if (hasTooManyDecimalPlaces(line.giaTri)) {
          setError(`Giá trị NVL phụ #${lineIndex + 1} của SP ${product.maSp} chỉ được có tối đa 4 chữ số sau dấu chấm.`);
          return;
        }
        const lineMat = findMaterialForLine(line, secondaryMaterialOptions);
        const nhomVatTuPhuKey = secondaryMaterialCategory(line, lineMat);
        if (nhomVatTuPhuKey === 'Băng Dính' || nhomVatTuPhuKey === 'Tem') {
          if (!line.nhomVthh || !CANONICAL_NHOM_VTHH.includes(line.nhomVthh as any)) {
            setError(
              `NVL phụ #${lineIndex + 1} (${line.tenNvlSanXuat || line.tenNvl || 'chưa có tên'}) của SP ${product.maSp} thuộc ${nhomVatTuPhuKey} bắt buộc phải chọn Nhóm VTHH (TP; PX Rỗng, TP; PX Đặc, TP; PX Sóng).`
            );
            return;
          }
        }
        const value = parseNumberOrNull(line.giaTri);
        if (value === null || value < 0) {
          setError(`Giá trị NVL phụ #${lineIndex + 1} của SP ${product.maSp} phải là số không âm.`);
          return;
        }
      }
    }

    setSaving(true);
    setError('');
    setMessage('');
    try {
      const serializeLines = (
        lines: LineForm[],
        roundWeight: number,
        batch: number,
        tong: number | null,
        productLabel: string
      ) => lines
        .filter(line => line.maNvl.trim() || line.tenNvl.trim())
        .map((line, index) => {
          const gia_tri =
            line.giaTri.trim() === '' ? null : parseLocalizedNumber(line.giaTri);
          if (gia_tri !== null && !Number.isFinite(gia_tri)) {
            throw new Error(`Giá trị NVL #${index + 1} của SP ${productLabel} không hợp lệ.`);
          }
          const percents = computeNplPercents(gia_tri, line.donVi, batch, tong);
          // Đã có materialId thì không quét pool lại.
          const material_id = line.materialId.trim()
            ? line.materialId.trim()
            : findMaterialForLine(line)?.id || undefined;
          return {
            material_id,
            ma_nvl: line.maNvl.trim(),
            ten_nvl: line.tenNvl.trim(),
            ten_nvl_san_xuat: line.tenNvlSanXuat.trim(),
            phan_loai: line.phanLoai.trim() || null,
            gia_tri,
            don_vi: line.donVi,
            khoi_luong: calcNvlKhoiLuong(roundWeight, gia_tri, line.donVi),
            ty_le_coi: percents.ty_le_coi,
            ty_le_tong: percents.ty_le_tong,
            tong_khoi_luong: percents.tong_khoi_luong
          };
        });

      const payloadProducts = products.map((product, pIndex) => {
        const validIds = resolveValidProductIds(product.maSpCodes, product.maSpIds);
        const nonEmptyIds = validIds.filter(Boolean).map(baseProductId);
        const variantKeys = validIds.filter(Boolean).map(key => splitSelectionKey(key).variant);
        // Mét cắt của block = mét chung của các nhóm (san_pham_id, quy_cach_m_dai);
        // nhiều mét khác nhau thì lưu danh sách để không mất thông tin.
        // Gọi collectGroupedOrderLines 1 lần / SP (dùng chung mét cắt + tên SX).
        const groupedOrderLines = collectGroupedOrderLines(product.maSpCodes, validIds);
        const distinctLengths = [
          ...new Set(
            groupedOrderLines
              .map(group => group.length)
              .filter((length): length is number => length !== null)
          )
        ];
        const uniformLength = distinctLengths.length === 1 ? distinctLengths[0] : null;
        const order_quantities = quantitiesFor(product.maSpCodes, validIds);
        const tong =
          product.tongTrongLuong.trim() === ''
            ? null
            : parseLocalizedNumber(product.tongTrongLuong);
        if (tong !== null && !Number.isFinite(tong)) {
          throw new Error(`Tổng trọng lượng SP #${pIndex + 1} phải là số.`);
        }
        const batch = parseNumberOrNull(product.dinhLuongCoi) ?? 0;
        const so_lan_tron = tong && batch ? Math.ceil(tong / batch) : 0;
        const roundCount = Math.max(1, so_lan_tron);
        // Serialize NVL 1 lần (cối mẫu). lan_tron chỉ gửi {lan, tong} — server gắn nvl từ product.nvl.
        // Tránh nhân bản O(số cối × dòng NVL) trên payload + CPU.
        const nvl = serializeLines(
          product.lines,
          batch > 0 ? batch : (tong ?? 0),
          batch,
          tong,
          product.maSp
        );
        const lan_tron = Array.from({ length: roundCount }, (_, roundIndex) => {
          const roundWeight = tong === null || batch <= 0
            ? tong ?? 0
            : Math.min(batch, Math.max(0, tong - batch * roundIndex));
          return { lan: roundIndex + 1, tong_trong_luong: roundWeight };
        });
        const productionDisplayNameList = groupedOrderLines
          .map(group => {
            const selectedOption =
              ((group.selKey || group.spId)
                ? productOptionsById.get(group.selKey || group.spId)
                : undefined) ||
              productOptionsByCode.get(normalizeProductLookupKey(group.code));
            return (
              selectedOption?.tenSanXuat?.trim() ||
              group.lines[0]?.productionName?.trim() ||
              group.catalog?.tenSanXuat?.trim() ||
              ''
            );
          })
          .filter(Boolean);
        const production_display_name = [...new Set(productionDisplayNameList)].join(' / ');
        return {
          loai: undefined as string | undefined,
          ma_sp: product.maSp.trim(),
          order_quantities,
          san_pham_id: nonEmptyIds[0] || undefined,
          ...(nonEmptyIds.length > 1 ? { san_pham_ids: nonEmptyIds } : {}),
          ...(variantKeys.some(Boolean) ? { san_pham_variants: variantKeys } : {}),
          ...(uniformLength !== null ? { quy_cach_m_dai: uniformLength } : {}),
          ...(uniformLength === null && distinctLengths.length > 1 ? { quy_cach_m_dai_list: distinctLengths } : {}),
          ten_sp: product.tenSp.trim(),
          ...(production_display_name ? { ten_san_xuat: production_display_name } : {}),
          tong_trong_luong: tong,
          ty_le_hao_hut: parseNumberOrNull(product.haoHut),
          so_luong_goc: parseNumberOrNull(product.soLuongGoc),
          dinh_luong_coi: parseNumberOrNull(product.dinhLuongCoi),
          so_lan_tron,
          ghi_chu: product.ghiChu.trim(),
          lan_tron,
          nvl,
          nvl_phu: [] as ReturnType<typeof serializeLines>
        };
      });

      for (const item of form.secondaryProducts) {
        const codes = item.maSpCodes.map(code => code.trim()).filter(Boolean);
        if (codes.length === 0) continue;
        const validIds = resolveValidProductIds(codes, item.maSpIds);
        const nonEmptyIds = validIds.filter(Boolean).map(baseProductId);
        const variantKeys = validIds.filter(Boolean).map(key => splitSelectionKey(key).variant);
        const secondaryGrouped = collectGroupedOrderLines(codes, validIds);
        const distinctLengths = [
          ...new Set(
            secondaryGrouped
              .map(group => group.length)
              .filter((length): length is number => length !== null)
          )
        ];
        const uniformLength = distinctLengths.length === 1 ? distinctLengths[0] : null;
        const workshopType = resolveSecondaryWorkshopType(item, form.products, catalogProductsById, catalogProducts);

        const nvl_phu = item.lines
          .filter(line => line.maNvl.trim() || line.tenNvl.trim())
          .map((line, index) => {
            const gia_tri =
              line.giaTri.trim() === '' ? null : parseLocalizedNumber(line.giaTri);
            if (gia_tri !== null && !Number.isFinite(gia_tri)) {
              throw new Error(`Giá trị NVL phụ #${index + 1} của SP ${codes.join(', ')} không hợp lệ.`);
            }
            const mat = line.materialId.trim()
              ? (secondaryMaterialOptions.find(option => option.id === line.materialId.trim()) ||
                findMaterialForLine(line, secondaryMaterialOptions))
              : findMaterialForLine(line, secondaryMaterialOptions);
            const nhomVatTuPhu = secondaryMaterialCategory(line, mat);
            const donVi = mat?.donViGoc || mat?.unit || line.donVi || 'kg';
            const isTapeOrStamp = isTapeOrStampMaterial(nhomVatTuPhu);
            const lineWorkshop = isTapeOrStamp && line.nhomVthh ? resolveWorkshopType(line.nhomVthh) : workshopType;
            const weight = calcAuxiliaryWeight(lineWorkshop, nhomVatTuPhu, donVi, gia_tri);
            return {
              material_id: line.materialId || mat?.id || undefined,
              ma_nvl: line.maNvl.trim(),
              ten_nvl: line.tenNvl.trim(),
              ten_nvl_san_xuat: line.tenNvlSanXuat.trim(),
              phan_loai: line.phanLoai.trim() || 'Nguyên vật liệu phụ',
              nhom_vthh: isTapeOrStamp ? (line.nhomVthh?.trim() || undefined) : undefined,
              gia_tri,
              don_vi: donVi,
              khoi_luong: weight,
              ty_le_coi: null,
              ty_le_tong: null,
              tong_khoi_luong: weight
            };
          });
        if (nvl_phu.length === 0) continue;
        payloadProducts.push({
          loai: 'nvl_phu',
          ma_sp: codes.join(', '),
          san_pham_id: nonEmptyIds[0] || undefined,
          ...(nonEmptyIds.length > 1 ? { san_pham_ids: nonEmptyIds } : {}),
          ...(variantKeys.some(Boolean) ? { san_pham_variants: variantKeys } : {}),
          ...(uniformLength !== null ? { quy_cach_m_dai: uniformLength } : {}),
          ...(uniformLength === null && distinctLengths.length > 1 ? { quy_cach_m_dai_list: distinctLengths } : {}),
          ten_sp: '',
          tong_trong_luong: null,
          ty_le_hao_hut: null,
          so_luong_goc: null,
          dinh_luong_coi: null,
          so_lan_tron: 0,
          ghi_chu: '',
          lan_tron: [],
          nvl: [],
          nvl_phu
        });
      }

      const editingRow = editingId ? rows.find(row => row.id === editingId) : undefined;
      const taoLichSu = Boolean(
        editingRow && hasMixingNormMaterialWeightChanges(editingRow.products, payloadProducts)
      );
      // Lệnh đã xong thì không tạo PTĐM mới (kể cả nhân bản / tạo phiên bản mới).
      // Sửa metadata phiếu cũ vẫn cho phép.
      if (!editingId || taoLichSu) {
        const doneOrder = matchedOrders.find(order => isMixingDoneOrderStatus(order.status));
        if (doneOrder) {
          setError(`Lệnh SX ${doneOrder.orderCode} đã ${String(doneOrder.status).trim()}, không thể tạo phiếu trộn định mức.`);
          setSaving(false);
          return;
        }
      }
      const payload = {
        ten_phieu: editingRow?.id_phieu_tron_dm_ban_dau
          ? editingRow.ten_phieu || currentSlipName
          : currentSlipName,
        ngay: slipNgay,
        ca: null,
        ma_lenh_sx: orderCodes.join(', '),
        may: effectiveMay,
        ghi_chu: form.ghiChu.trim(),
        products: payloadProducts,
        tao_lich_su: taoLichSu
      };

      const res = await fetch(
        editingId
          ? `/api/bang-tron-vat-tu-dinh-muc/${encodeURIComponent(editingId)}`
          : '/api/bang-tron-vat-tu-dinh-muc',
        {
          method: editingId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: serializeNvlDocument(payload)
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không lưu được phiếu trộn định mức.');

      setMessage(
        editingId
          ? taoLichSu
            ? `Đã lưu phiên bản định mức mới (${products.length} SP).`
            : `Đã cập nhật phiếu định mức (${products.length} SP).`
          : `Đã thêm phiếu định mức (${products.length} SP).`
      );
      closeForm();
      // Ghép record trả về vào list — không tải lại toàn bộ danh sách sau mỗi lần lưu.
      const savedRecord = data && typeof data === 'object' ? (data as { record?: unknown }).record : null;
      const savedRows = savedRecord ? normalizeRows([savedRecord]) : [];
      if (!editingId) {
        setNormOrderCodes(prev => [...new Set([
          ...prev,
          ...splitLsxCodes(payload.ma_lenh_sx)
        ])]);
      }
      if (savedRows.length > 0) {
        const saved = savedRows[0];
        setRows(prev => {
          if (taoLichSu || !editingId) {
            const withoutDup = prev.filter(row => row.id !== saved.id);
            return [saved, ...withoutDup];
          }
          return prev.map(row => (row.id === saved.id ? saved : row));
        });
      } else {
        await loadRows();
      }
    } catch (err: any) {
      const errorMessage = err?.message || 'Không lưu được phiếu trộn định mức.';
      const errorProduct = products.find(product => errorMessage.includes(product.maSp.trim()));
      setErrorProductKey(errorProduct?.key || products[0]?.key || '');
      setError(errorMessage);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Xóa phiếu trộn định mức này?')) return;
    setDeletingId(id);
    setError('');
    setMessage('');
    try {
      const res = await fetch(`/api/bang-tron-vat-tu-dinh-muc/${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không xóa được phiếu.');
      setMessage('Đã xóa phiếu trộn định mức.');
      await loadRows();
    } catch (err: any) {
      setError(err?.message || 'Không xóa được phiếu.');
    } finally {
      setDeletingId('');
    }
  };

  const resolvePrintProductName = (code: string) => {
    const product = findCatalogProductByAnyCode(catalogProducts, code);
    const orderLine = selectedOrder?.productLines.find(
      line => normalizeProductLookupKey(line.productCode) === normalizeProductLookupKey(code)
    ) || productionOrders
      .flatMap(order => order.productLines)
      .find(line => normalizeProductLookupKey(line.productCode) === normalizeProductLookupKey(code));
    return (
      orderLine?.productionName?.trim() ||
      product?.productionName?.trim() ||
      buildOrderProductionName(orderLine?.productionName || product?.tenSanXuat || '', {
        nhomVthh: product?.nhomVthh,
        maAmis: product?.amisCode || product?.newCode,
        cutLengthM: orderLine?.quyCachMDai
      }) ||
      product?.tenSanXuat?.trim() ||
      product?.name.trim() ||
      ''
    );
  };

  const resolvePrintMaterialCode = (line: MixingNormLine) => {
    const material = matchMaterialInPool(materials, {
      id: line.material_id,
      code: line.ma_nvl,
      productionName: line.ten_nvl_san_xuat
    });
    return material?.mainCode || '';
  };

  const handlePrintRow = (row: MixingNormRow) => {
    setError('');
    setMessage('');
    setPrintDocs([toPrintDoc(row, resolvePrintProductName, product => pxLabelsForNormProduct(product, catalogProductsById, catalogProducts).join(' · '), resolvePrintMaterialCode)]);
    setPendingPrint(true);
  };

  const handlePrintFiltered = () => {
    if (filtered.length === 0) {
      setError('Không có phiếu nào để in.');
      setMessage('');
      return;
    }
    setError('');
    setMessage('');
    setPrintDocs(filtered.map(row => toPrintDoc(row, resolvePrintProductName, product => pxLabelsForNormProduct(product, catalogProductsById, catalogProducts).join(' · '), resolvePrintMaterialCode)));
    setPendingPrint(true);
  };

  return (
    <div className="space-y-4">
      <section className="flex flex-nowrap items-center gap-2 overflow-x-auto rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm">
        <label className="flex h-10 min-w-[180px] flex-1 items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 focus-within:border-[#ef1b2d] focus-within:ring-2 focus-within:ring-[#ef1b2d]/10">
          <Search className="h-4 w-4 text-zinc-400" />
          <input
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Tìm ngày, lệnh SX, SP, NVL..."
            className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
          />
        </label>
        <button
          type="button"
          onClick={handlePrintFiltered}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-300 bg-white px-3 text-xs font-extrabold text-zinc-800 transition hover:border-zinc-950"
        >
          <Printer className="h-4 w-4" />
          In danh sách
        </button>
        {canCreate ? (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#ef1b2d] px-3 text-xs font-extrabold text-white transition hover:bg-[#b30d1c]"
          >
            <Plus className="h-4 w-4" />
            Thêm phiếu định mức
          </button>
        ) : null}
      </section>

      {error && !showForm && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">{error}</p>
      )}
      {message && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
          {message}
        </p>
      )}

      <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-[1100px] w-full text-left text-sm">
            <thead className="bg-zinc-950 text-xs uppercase tracking-wider text-white">
              <tr>
                <th className="whitespace-nowrap px-3 py-3 font-black">Tên phiếu</th>
                <th className="whitespace-nowrap px-3 py-3 font-black">Ngày</th>
                <th className="whitespace-nowrap px-3 py-3 font-black">Máy</th>
                <th className="whitespace-nowrap px-3 py-3 font-black">Lệnh SX</th>
                <th className="whitespace-nowrap px-3 py-3 font-black">Trạng thái</th>
                <th className="whitespace-nowrap px-3 py-3 font-black">Sản phẩm</th>
                <th className="whitespace-nowrap px-3 py-3 text-right font-black">Tổng</th>
                <th className="px-3 py-3 font-black">NVL / giá trị theo SP</th>
                <th className="whitespace-nowrap px-3 py-3 text-center font-black">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filtered.map(row => (
                <tr key={row.id} className="hover:bg-red-50/40">
                  <td className="max-w-[180px] break-words px-3 py-2.5 font-mono text-xs font-bold text-zinc-900">
                    <div>{row.ten_phieu || formatMixingNormSlipName(getMachineDisplayName(row.may || row.ca), row.ma_lenh_sx)}</div>
                    {(() => {
                      const labels = collectWorkshopPxLabels(
                        row.products
                          .filter(isFormulaNormProduct)
                          .flatMap(product => pxLabelsForNormProduct(product, catalogProductsById, catalogProducts))
                      );
                      return labels.length > 0 ? (
                        <div className="mt-1 font-sans">
                          <PxTypeMarks labels={labels} />
                        </div>
                      ) : null;
                    })()}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-zinc-800">
                    {row.ngay ? row.ngay.slice(0, 10).split('-').reverse().join('/') : '—'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-black text-zinc-800">{getMachineDisplayName(row.may) || '—'}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs font-bold text-zinc-700">
                    {row.ma_lenh_sx || '—'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    {(() => {
                      const status = resolveNormOrderStatus(row.ma_lenh_sx, productionOrders);
                      if (!status) return <span className="text-xs font-bold text-zinc-400">—</span>;
                      const chip =
                        status === 'Hoàn thành'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : status === 'Đang sx'
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : 'border-zinc-200 bg-zinc-50 text-zinc-600';
                      return (
                        <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-black ${chip}`}>
                          {status}
                        </span>
                      );
                    })()}
                  </td>
                  <td className="px-3 py-2.5 text-xs font-semibold text-zinc-700">
                    {visibleNormProducts(row.products).filter(isFormulaNormProduct).length === 0 ? (
                      <span className="text-zinc-400">—</span>
                    ) : (
                      <div className="space-y-1">
                      {row.products.filter(isFormulaNormProduct).map((product, index) => (
                        <div key={`${row.id}-sp-${index}`} className="flex flex-wrap items-center gap-1">
                          <PxTypeMarks labels={pxLabelsForNormProduct(product, catalogProductsById, catalogProducts)} />
                          <span>{String(product.ten_sp || '').trim() || product.ten_san_xuat || product.ma_sp || '—'}</span>
                          {product.tong_trong_luong !== null &&
                          product.tong_trong_luong !== undefined ? (
                            <span className="ml-1 font-black text-[#ef1b2d]">
                              ({formatKhoiLuongDisplay(product.tong_trong_luong)})
                            </span>
                          ) : null}
                        </div>
                      ))}
                      </div>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-black text-[#ef1b2d]">
                    {formatKhoiLuongDisplay(normFormulaTotalKg(row))}
                  </td>
                  <td
                    className="px-3 py-2.5 text-xs font-semibold text-zinc-700"
                    title={summarizeProductsNvl(visibleNormProducts(row.products))}
                  >
                    {visibleNormProducts(row.products).length === 0 ? (
                      <span className="text-zinc-400">—</span>
                    ) : (
                      <div className="space-y-2">
                        {visibleNormProducts(row.products).map((product, pIndex) => {
                          const materials = summarizeProductMaterials(product);
                          const primaryMaterials = materials.filter(line => !line.isSecondary);
                          const secondaryMaterials = materials.filter(line => line.isSecondary);
                          const showGroupLabels = primaryMaterials.length > 0 && secondaryMaterials.length > 0;
                          const renderMaterialLine = (line: SummarizedMaterial, index: number, secondary: boolean) => (
                            <div
                              key={`${row.id}-${pIndex}-${secondary ? 'phu' : 'chinh'}-${index}`}
                              className="flex flex-wrap items-center gap-x-2 gap-y-0.5"
                            >
                              <span className={secondary ? 'text-amber-800' : undefined}>{mixingMaterialDisplayName(line)}</span>
                              <span className="font-black text-[#ef1b2d]">
                                {line.khoi_luong !== null && line.khoi_luong !== undefined
                                  ? formatKhoiLuongDisplay(line.khoi_luong)
                                  : line.gia_tri === null || line.gia_tri === undefined
                                    ? '—'
                                    : formatGiaTriDisplay(line.gia_tri, line.don_vi)}
                              </span>
                            </div>
                          );
                          return (
                          <div key={`${row.id}-nvl-${pIndex}`}>
                            <p className="mb-0.5 flex flex-wrap items-center gap-1 font-black text-zinc-800">
                              <PxTypeMarks labels={pxLabelsForNormProduct(product, catalogProductsById, catalogProducts)} />
                              <span>{String(product.ten_sp || '').trim() || product.ten_san_xuat || product.ma_sp || `SP #${pIndex + 1}`}</span>
                            </p>
                            {materials.length === 0 ? (
                              <span className="text-zinc-400">Chưa có NVL</span>
                            ) : (
                              <div className="space-y-1">
                                {primaryMaterials.length > 0 ? (
                                  <div>
                                    {showGroupLabels ? (
                                      <p className="text-[11px] font-black uppercase tracking-wide text-zinc-500">NVL chính</p>
                                    ) : null}
                                    <div className="space-y-0.5">
                                      {primaryMaterials.map((line, index) => renderMaterialLine(line, index, false))}
                                    </div>
                                  </div>
                                ) : null}
                                {secondaryMaterials.length > 0 ? (
                                  <div>
                                    <p className="text-[11px] font-black uppercase tracking-wide text-amber-700">NVL phụ</p>
                                    <div className="space-y-0.5">
                                      {secondaryMaterials.map((line, index) => renderMaterialLine(line, index, true))}
                                    </div>
                                  </div>
                                ) : null}
                              </div>
                            )}
                          </div>
                          );
                        })}
                      </div>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <RowActionsMenu label={`Thao tác định mức ${row.ngay || row.id}`}>
                    <div className="flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => handlePrintRow(row)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                        title="In phiếu này"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        In
                      </button>
                      {canCreate ? (
                        <button
                          type="button"
                          onClick={() => openCopy(row)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 text-[11px] font-bold text-sky-700 hover:bg-sky-100"
                          title="Nhân bản"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Nhân bản
                        </button>
                      ) : null}
                      {canEdit ? (
                        <button
                          type="button"
                          onClick={() => openEdit(row)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 text-[11px] font-bold text-amber-700 hover:bg-amber-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Sửa
                        </button>
                      ) : null}
                      {canDelete ? (
                        <button
                          type="button"
                          onClick={() => void handleDelete(row.id)}
                          disabled={deletingId === row.id}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                        >
                          {deletingId === row.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          Xóa
                        </button>
                      ) : null}
                    </div>
                    </RowActionsMenu>
                  </td>
                </tr>
              ))}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center font-bold text-zinc-500">
                    Chưa có phiếu trộn định mức. Bấm “Thêm phiếu định mức”.
                  </td>
                </tr>
              )}
              {loading && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center font-bold text-zinc-500">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Đang tải...
                    </span>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {showForm && (canCreate || (canEdit && editingId)) ? (
        <div className="fixed inset-0 z-50 flex bg-zinc-950/40 p-0 backdrop-blur-sm">
          <div className="flex h-full max-h-none w-full max-w-none flex-col overflow-hidden rounded-none border-0 bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 py-3 sm:px-5">
              <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">
                {copySourceTitle || (editingId ? 'Sửa phiếu trộn định mức' : 'Thêm phiếu trộn định mức')}
              </h3>
              <button
                type="button"
                onClick={closeForm}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              {error && !errorProductKey ? (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                  {error}
                </p>
              ) : null}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <label className="space-y-1.5 sm:col-span-2">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-500">
                    Tên phiếu
                  </span>
                  <input
                    value={currentSlipName}
                    readOnly
                    disabled
                    className={`${inputClass} bg-zinc-100 font-mono text-xs text-zinc-700 select-all cursor-default`}
                    title="Tên phiếu tự động: PTĐM - Tên máy - Mã lệnh SX (nhiều mã nối bằng -)"
                  />
                </label>
                <label className="space-y-1.5 sm:col-span-2">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-500">
                    Máy <span className="text-[#ef1b2d]">*</span>
                  </span>
                  <SearchableSelect
                    value={form.may}
                    onChange={updateNormMachine}
                    options={scopedMachines}
                    placeholder="Chọn máy..."
                    getValue={item => (item as { code: string }).code}
                    getLabel={item => (item as { code: string; name: string }).name}
                    getSearchText={item => `${(item as { code: string; name: string }).code} ${(item as { code: string; name: string }).name}`}
                    inputClassName={inputClass}
                    maxResults={60}
                    showAllWhenQueryMatchesSelection
                    selectedOptionClassName="bg-yellow-50 font-black text-yellow-800 ring-2 ring-inset ring-yellow-400"
                  />
                </label>
                <div className="space-y-1.5 sm:col-span-4">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-500">
                    Lệnh SX <span className="text-[#ef1b2d]">*</span>
                    <span className="ml-1 font-semibold normal-case text-zinc-400">(chọn nhiều lệnh cùng máy)</span>
                  </span>
                  <SearchableMultiSelect<MixingProductionOrder>
                    values={selectedOrders}
                    onChange={updateSelectedOrders}
                    options={eligibleOrderOptions}
                    placeholder="Gõ để tìm lệnh SX..."
                    getValue={item => item.orderCode}
                    getLabel={orderOptionLabel}
                    getSearchText={orderOptionSearchText}
                    allowCustomValues={false}
                    hideSelectedFromList
                    keepOptionsOrder
                    maxResults={200}
                    openUpward
                    inputClassName={inputClass}
                  />
                  {unresolvedOrderCodes.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {unresolvedOrderCodes.map(code => (
                        <span
                          key={code}
                          title="Không tìm thấy trong danh sách lệnh SX (có thể đã xóa/đổi mã)"
                          className="inline-flex max-w-full items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800"
                        >
                          <span className="truncate">{code}</span>
                          <button
                            type="button"
                            onClick={() => removeUnresolvedOrderCode(code)}
                            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-amber-800 transition hover:bg-amber-100"
                            title="Bỏ mã này"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                      <span className="text-[11px] font-semibold text-amber-700">
                        Không tìm thấy trong danh sách lệnh — kiểm tra lại mã lệnh.
                      </span>
                    </div>
                  ) : null}
                  {orderReconcile ? (
                    <div
                      className={`mt-2 rounded-xl border px-3 py-2 text-[11px] font-semibold ${
                        orderReconcile.ok
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-amber-300 bg-amber-50 text-amber-900'
                      }`}
                      title="Đối chiếu SP và trọng lượng phiếu với lệnh SX đã chọn"
                    >
                      <span className="font-black uppercase tracking-wide">Đối soát lệnh SX · </span>
                      {orderReconcile.matched} block SP khớp lệnh
                      {orderReconcile.missingOnOrder > 0
                        ? ` · ${orderReconcile.missingOnOrder} block không có trên lệnh`
                        : ''}
                      {' · '}
                      TL lệnh {formatKhoiLuongDisplay(orderReconcile.orderKg)}
                      {' · '}
                      TL phiếu trước HH {formatKhoiLuongDisplay(orderReconcile.slipSourceKg)}
                      {orderReconcile.slipAfterWasteKg > 0
                        ? ` · sau HH ${formatKhoiLuongDisplay(orderReconcile.slipAfterWasteKg)}`
                        : ''}
                      {!orderReconcile.ok && orderReconcile.weightDiff >= 0.05
                        ? ` · lệch ${formatKhoiLuongDisplay(orderReconcile.weightDiff)}`
                        : ''}
                      {orderReconcile.orderOnlyHint && orderReconcile.ok
                        ? ' · lệnh còn SP chưa gắn phiếu'
                        : ''}
                    </div>
                  ) : null}
                </div>
              </div>

              <label className="block max-w-48 text-xs font-bold">Ngày phiếu
                <VnCalendarPicker value={form.ngay} onChange={ngay => setForm(current => ({ ...current, ngay }))} />
              </label>
              {coverage.length > 0 && <p className={coverageIssues.length ? 'text-xs font-semibold text-amber-800' : 'text-xs text-emerald-800'}>
                {coverageIssues.length ? coverageIssues.map(item => item.label + (item.ambiguous ? ' chưa gán rõ hoặc trùng' :
                  item.delta > 0 ? ' thiếu ' + item.delta : ' thừa ' + Math.abs(item.delta))).join(' · ') : 'Đủ số lượng theo lệnh sản xuất.'}
              </p>}
              {outdatedWasteBlocks.length > 0 ? (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900"
                >
                  <span>
                    {outdatedWasteBlocks.length} sản phẩm có tổng sau hao hụt chưa khớp lệnh SX: đang là{' '}
                    {formatKhoiLuongDisplay(roundMixing(outdatedWasteBlocks.reduce((sum, item) => sum + item.currentTotal, 0)))}, tính lại là{' '}
                    <strong>{formatKhoiLuongDisplay(roundMixing(outdatedWasteBlocks.reduce((sum, item) => sum + item.nextTotal, 0)))}</strong>.
                  </span>
                  <button
                    type="button"
                    onClick={recalculateWaste}
                    className="inline-flex h-8 shrink-0 items-center rounded-lg border border-amber-400 bg-white px-2.5 text-[11px] font-extrabold text-amber-900 hover:bg-amber-100"
                  >
                    Tính lại hao hụt
                  </button>
                </div>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-black uppercase tracking-wider text-zinc-500">
                  Sản phẩm ({form.products.length})
                  {selectedOrders.length > 0 ? ` · theo ${selectedOrders.map(order => order.orderCode).join(', ')}` : ''}
                </p>
                <button
                  type="button"
                  onClick={addProduct}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#ef1b2d]/20 bg-red-50 px-2.5 text-[11px] font-extrabold text-[#ef1b2d] hover:bg-red-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm sản phẩm
                </button>
              </div>

              {!hasAnyProduct ? (
                <p className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-4 text-center text-xs font-bold text-zinc-500">
                  Thêm sản phẩm → Chọn nhanh theo nhóm để gắn SP vào từng block.
                </p>
              ) : null}

              <div className="space-y-3">
                {form.products.map((product, productIndex) => {
                  const productSelected = product.maSpCodes.length > 0;
                  // NVL đã lưu vẫn hiện bảng NVL kể cả khi mã SP bị bỏ chọn.
                  const showNvlEditor = productSelected || product.nvlFilled;
                  const wasteRows = resolveWasteBreakdown(product.maSpCodes, product.maSpIds);
                  const unitTotals = resolveSelectedUnitTotals(product.maSpCodes, product.maSpIds);
                  const productTotal = parseNumberOrNull(product.tongTrongLuong) ?? 0;
                  const standardBatch = parseNumberOrNull(product.dinhLuongCoi) ?? 0;
                  const mixingRoundCount = computeMixingRoundCount(productTotal, standardBatch);
                  const lineTotals = product.lines.reduce(
                    (sum, line) => {
                      const gia = parseNumberOrNull(line.giaTri);
                      const stats = computeNplPercents(gia, line.donVi, standardBatch, productTotal || null);
                      if (gia !== null) sum.gia += gia;
                      if (stats.ty_le_coi !== null) sum.percent += stats.ty_le_coi;
                      if (stats.tong_khoi_luong !== null) sum.kg += stats.tong_khoi_luong;
                      return sum;
                    },
                    { gia: 0, percent: 0, kg: 0, hasGia: product.lines.some(line => parseNumberOrNull(line.giaTri) !== null) }
                  );
                  const selectedProductOptions = resolveProductOptionsForCodes(product.maSpCodes, product.maSpIds);
                  // Share one template across header, lines and totals. Numeric columns grow
                  // with their displayed values instead of clipping inside fixed-width inputs.
                  const numericValues = product.lines.map(line => {
                    const stats = computeNplPercents(parseNumberOrNull(line.giaTri), line.donVi, standardBatch, productTotal || null);
                    return {
                      quantity: line.giaTri,
                      percent: stats.ty_le_coi === null ? '' : `${stats.ty_le_coi}%`,
                      weight: stats.tong_khoi_luong === null ? '' : formatKhoiLuongDisplay(stats.tong_khoi_luong)
                    };
                  });
                  const quantityChars = Math.max(12, ...numericValues.map(value => value.quantity.length + 4),
                    new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(lineTotals.gia).length + 4);
                  const percentChars = Math.max(10, ...numericValues.map(value => value.percent.length + 4), `${roundPercent(lineTotals.percent)}%`.length + 4);
                  const weightChars = Math.max(18, ...numericValues.map(value => value.weight.length + 4),
                    formatKhoiLuongDisplay(productTotal > 0 ? productTotal : lineTotals.kg).length + 4);
                  // Pixel tracks stay identical across header/body fonts (ch depends on each element's font).
                  const quantityWidth = quantityChars * 8;
                  const percentWidth = percentChars * 8;
                  const weightWidth = weightChars * 8;
                  const normGridTemplate = `160px minmax(320px, 1fr) 150px ${quantityWidth}px ${percentWidth}px ${percentWidth}px ${weightWidth}px 36px`;
                  const normGridMinWidth = `${772 + quantityWidth + percentWidth * 2 + weightWidth}px`;
                  return (
                    <div
                      key={product.key}
                      className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 shadow-sm"
                    >
                      <div className="mb-2 flex flex-nowrap items-center justify-between gap-2 overflow-x-auto pb-1">
                        <p className="min-w-0 flex-1 break-words text-xs font-black uppercase tracking-wider text-zinc-600">
                          <span>
                            SP #{productIndex + 1}
                            {product.maSp ? ` · ${product.maSp}` : ''}
                          </span>
                        </p>
                        <div className="flex shrink-0 flex-nowrap items-center gap-2 [&>button]:shrink-0 [&>button]:whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openProductGroupModal(product.key)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 text-[11px] font-extrabold text-amber-800 hover:bg-amber-100"
                            title="Chọn nhanh theo nhóm cho SP này"
                          >
                            <Layers3 className="h-3.5 w-3.5" />
                            Chọn nhanh theo nhóm
                          </button>
                          <button
                            type="button"
                            onClick={() => removeProduct(product.key)}
                            disabled={form.products.length <= 1}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 text-[11px] font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Xóa SP
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="space-y-1 sm:col-span-2">
                          {error && errorProductKey === product.key ? (
                            <span className="block rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold normal-case tracking-normal text-rose-700">
                              {error}
                            </span>
                          ) : null}
                          <span className="text-[11px] font-bold text-zinc-500">
                            Sản phẩm đã chọn ({selectedProductOptions.length})
                          </span>
                          {selectedProductOptions.length === 0 ? (
                            <p className="rounded-lg border border-dashed border-amber-300 bg-amber-50/60 px-3 py-2.5 text-[11px] font-semibold text-amber-800">
                              Chưa có SP — bấm <strong>Chọn nhanh theo nhóm</strong> để thêm.
                            </p>
                          ) : (
                            renderSelectedProducts(selectedProductOptions, selected => updateProductCodes(product.key, selected))
                          )}
                          {renderReplacedProducts(product, form.products)}
                        </div>
                        <label className="space-y-1 sm:col-span-2">
                          <span className="text-[11px] font-bold text-zinc-500">
                            Tên sản phẩm / tên hiển thị cho công nhân trộn
                          </span>
                          <input
                            value={product.tenSp}
                            onChange={event => updateProduct(product.key, { tenSp: event.target.value })}
                            className={inputClass}
                            placeholder="Nhập tên hiển thị cho công nhân (không tự động điền)"
                          />
                          {productSelected ? (
                            <div className="space-y-0.5 rounded-lg border border-rose-100 bg-rose-50/60 px-2 py-1.5 text-[11px] font-semibold text-zinc-600">
                              <span className="block text-[10px] font-black uppercase tracking-wider text-zinc-500">
                                Hao hụt theo sản phẩm
                              </span>
                              {wasteRows.length > 0 ? (
                                wasteRows.map((row, rowIndex) => (
                                  <p key={`${row.code}-${rowIndex}`} className="flex flex-wrap items-center gap-1">
                                    <span>{row.linePrefix ? `${row.linePrefix} · ` : ''}{row.tenSanXuat}:</span>
                                    {row.hasWaste ? (
                                      <strong className="text-rose-600">{row.waste}%</strong>
                                    ) : (
                                      <strong className="text-amber-700">chưa có hao hụt trên lệnh và danh mục, đang tính 0%</strong>
                                    )}
                                    {row.kg !== null ? (
                                      <span className="text-zinc-400">· SL quy đổi {formatKhoiLuongDisplay(row.kg)}</span>
                                    ) : null}
                                  </p>
                                ))
                              ) : (
                                <p>
                                  Hao hụt: <strong className="text-rose-600">{product.haoHut || '0'}%</strong>
                                </p>
                              )}
                              <p className="pt-0.5 font-bold text-zinc-800">
                                Tổng sản phẩm:{' '}
                                <strong className="text-[#ef1b2d]">
                                  {new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 }).format(unitTotals.cuon)} Cuộn
                                </strong>
                                {', '}
                                <strong className="text-[#ef1b2d]">
                                  {new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 }).format(unitTotals.tam)} Tấm
                                </strong>
                              </p>
                            </div>
                          ) : null}
                        </label>
                        <label className="space-y-1 sm:col-span-2">
                          <span className="text-[11px] font-bold text-zinc-500">
                            Ghi chú sản phẩm
                          </span>
                          <textarea
                            value={product.ghiChu}
                            onChange={event => updateProduct(product.key, { ghiChu: event.target.value })}
                            rows={Math.min(12, Math.max(3, product.ghiChu.split('\n').length + 1))}
                            className={`${inputClass.replace('h-10 ', '')} resize-y py-2 leading-snug`}
                            placeholder="Nhập ghi chú sản phẩm cho công nhân trộn (tuỳ chọn). Nhấn Enter để xuống dòng, bản in giữ nguyên."
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] font-bold text-zinc-500">SL quy đổi trước hao hụt (kg)</span>
                          <input
                            value={product.soLuongTuDong && product.soLuongGoc
                              ? formatKhoiLuongDisplay(parseNumberOrNull(product.soLuongGoc))
                              : product.soLuongGoc}
                            onChange={event => updateManualSourceQuantity(product.key, event.target.value)}
                            readOnly={product.soLuongTuDong}
                            inputMode="decimal"
                            className={`${inputClass} ${product.soLuongTuDong ? 'bg-zinc-100' : 'bg-amber-50'}`}
                            placeholder="Chưa quy đổi được — nhập SL kg"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] font-bold text-zinc-500">Tổng SL sau hao hụt (kg)</span>
                          <input
                            value={product.tongTrongLuong ? formatKhoiLuongDisplay(parseNumberOrNull(product.tongTrongLuong)) : ''}
                            readOnly
                            className={`${inputClass} bg-zinc-100 font-black text-[#ef1b2d]`}
                            placeholder="Tự tính, không nhập tay"
                          />
                        </label>
                        <label className="space-y-1 sm:col-span-2">
                          <span className="text-[11px] font-bold text-zinc-500">Định lượng 1 cối trộn mẫu tiêu chuẩn (kg)</span>
                          <input
                            value={product.dinhLuongCoi}
                            readOnly
                            className={`${inputClass} bg-zinc-100 font-black`}
                            inputMode="decimal"
                            placeholder="Tự tính từ tổng NVL chính"
                            title="Tự động bằng tổng Giá trị các dòng NVL chính"
                          />
                        </label>
                      </div>

                      {showNvlEditor ? (
                        <div className="mt-3 overflow-x-auto pb-2">
                          <div className="w-full rounded-lg border border-[#ef1b2d]/20 bg-red-50/50 p-2.5" style={{ minWidth: normGridMinWidth }}>
                            <div className="mb-2 flex items-center justify-between gap-2">
                              <p className="text-xs font-black uppercase tracking-wider text-zinc-600 sm:text-sm">
                                Cối trộn mẫu tiêu chuẩn · {formatKhoiLuongDisplay(standardBatch)}
                                {mixingRoundCount > 0 ? ` · Cần trộn ~${mixingRoundCount} cối` : ''}
                              </p>
                              <button
                                type="button"
                                onClick={() => addLine(product.key)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#ef1b2d]/20 bg-white px-2.5 text-xs font-extrabold text-[#ef1b2d] hover:bg-red-100"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                 Thêm NVL chính
                              </button>
                            </div>
                            <p className="mb-1.5 grid gap-1.5 px-[9px] text-[11px] font-bold uppercase tracking-wide text-zinc-500 [&>span:nth-child(n+3)]:text-right" style={{ gridTemplateColumns: normGridTemplate }}>
                              <span>Mã NVL</span>
                              <span>Tên NVL sản xuất</span>
                              <span className="text-right">Tồn trong kho</span>
                              <span>Giá trị (kg/cối)</span>
                              <span>% Cối trộn</span>
                              <span>% Tổng SL</span>
                              <span>Tổng trọng lượng</span>
                              <span />
                            </p>
                            <div className="space-y-2">
                              {product.lines.map((line, index) => {
                                const gia = parseNumberOrNull(line.giaTri);
                                const { ty_le_coi, ty_le_tong, tong_khoi_luong } = computeNplPercents(
                                  gia,
                                  line.donVi,
                                  standardBatch,
                                  productTotal || null
                                );
                                return (
                                  <div
                                    key={line.key}
                                    className="grid items-center gap-1.5 rounded-lg border border-zinc-200 bg-white p-2"
                                    style={{ gridTemplateColumns: normGridTemplate }}
                                  >
                                    <SearchableSelect
                                      value={materialSelectValue(line)}
                                      onChange={value => selectMaterialCode(product.key, line.key, value)}
                                      options={mainMaterialOptions}
                                      placeholder="Tìm NVL"
                                      getValue={item => (item as MaterialOption).id}
                                      getLabel={item => materialSelectedLabel(item as MaterialOption)}
                                      getMissingLabel={() => nvlGroupCodeOf(line.materialId, line.maNvl, line.tenNvlSanXuat)}
                                      getOptionLabel={item => materialDropdownLabel(item as MaterialOption)}
                                      getSearchText={item => {
                                        const m = item as MaterialOption;
                                        return `${m.mainCode} ${m.name} ${m.productionName} ${m.warehouse}`;
                                      }}
                                      maxResults={mainMaterialOptions.length}
                                      inputClassName={`${inputClass} text-[13px]`}
                                      openUpward
                                      showAllWhenQueryMatchesSelection
                                      selectedOptionClassName="bg-yellow-50 font-black text-yellow-800 ring-2 ring-inset ring-yellow-400"
                                    />
                                    <SearchableSelect
                                      value={line.tenNvlSanXuat}
                                      onChange={value => updateLine(product.key, line.key, { tenNvlSanXuat: value })}
                                      options={getMaterialProductionNameOptions(line, mainMaterialOptions)}
                                      placeholder="Tên NVL SX"
                                      allowCustomValue
                                      getValue={item => String(item)}
                                      getLabel={item => String(item)}
                                      getSearchText={item => String(item)}
                                      allowEmpty
                                      inputClassName={`${inputClass} text-[13px]`}
                                      openUpward
                                      showAllWhenQueryMatchesSelection
                                      selectedOptionClassName="bg-yellow-50 font-black text-yellow-800 ring-2 ring-inset ring-yellow-400"
                                    />
                                    {renderCurrentStock(line)}
                                    <input
                                      value={line.giaTri}
                                      onChange={event =>
                                        updateLine(product.key, line.key, {
                                          giaTri: limitDecimalPlaces(event.target.value)
                                        })
                                      }
                                      className={`${inputClass} min-w-0 px-2 text-right font-mono text-[13px] font-bold tabular-nums`}
                                      placeholder={line.donVi === '%' ? '%' : 'kg'}
                                      inputMode="decimal"
                                      title="Giá trị NVL cho 1 cối trộn mẫu tiêu chuẩn"
                                    />
                                    <output
                                      className="block min-h-10 whitespace-nowrap rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-2.5 text-right font-mono text-[13px] font-black tabular-nums text-zinc-700"
                                      title="% Cối trộn = giá trị (kg) / Định lượng 1 cối trộn mẫu tiêu chuẩn"
                                    >{ty_le_coi === null ? '' : `${ty_le_coi}%`}</output>
                                    <output
                                      className="block min-h-10 whitespace-nowrap rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-2.5 text-right font-mono text-[13px] font-black tabular-nums text-zinc-700"
                                      title="% Tổng SL — bằng % Cối trộn vì tỷ lệ không đổi theo mẻ"
                                    >{ty_le_tong === null ? '' : `${ty_le_tong}%`}</output>
                                    <output
                                      className="block min-h-10 whitespace-nowrap rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-2.5 text-right font-mono text-[13px] font-black tabular-nums text-[#ef1b2d]"
                                      title="Tổng trọng lượng = % Tổng SL × Tổng SL sau hao hụt"
                                    >{tong_khoi_luong === null ? '' : formatKhoiLuongDisplay(tong_khoi_luong)}</output>
                                    <button
                                      type="button"
                                      onClick={() => removeLine(product.key, line.key)}
                                      disabled={product.lines.length <= 1}
                                      className="inline-flex h-10 items-center justify-center rounded-md border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                                      title="Xóa dòng NVL"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                );
                              })}
                              {lineTotals.hasGia ? (
                                <div className="grid items-center gap-1.5 rounded-lg border border-[#ef1b2d]/30 bg-red-50 px-2 py-1.5" style={{ gridTemplateColumns: normGridTemplate }}>
                                  <span className="flex items-center text-xs font-black uppercase tracking-wide text-zinc-700">Tổng</span>
                                  <span />
                                  <span />
                                  <span className="whitespace-nowrap text-right font-mono text-[13px] font-black tabular-nums text-zinc-800">
                                    {new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(lineTotals.gia)}
                                  </span>
                                  <span className="whitespace-nowrap text-right font-mono text-[13px] font-black tabular-nums text-zinc-700">{roundPercent(lineTotals.percent)}%</span>
                                  <span className="whitespace-nowrap text-right font-mono text-[13px] font-black tabular-nums text-zinc-700">{roundPercent(lineTotals.percent)}%</span>
                                  <span
                                    className="whitespace-nowrap text-right font-mono text-[13px] font-black tabular-nums text-[#ef1b2d]"
                                    title="Tổng ngoài danh sách = Tổng SL sau hao hụt (không cộng các dòng đã format)"
                                  >
                                    {formatKhoiLuongDisplay(productTotal > 0 ? productTotal : lineTotals.kg)}
                                  </span>
                                  <span />
                                </div>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-3 rounded-lg border border-dashed border-zinc-300 bg-white px-3 py-3 text-center text-[11px] font-bold text-zinc-500">
                          Chọn mã SP ở trên rồi bấm “Thêm NVL chính”.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <section className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-black uppercase tracking-wider text-amber-800">
                      Danh sách NVL phụ ({form.secondaryProducts.length})
                      {secondaryUnitTotalsText ? (
                        <span className="ml-2 normal-case text-amber-700">· {secondaryUnitTotalsText}</span>
                      ) : null}
                    </p>
                    <p className="mt-1 text-[11px] font-semibold text-amber-700">
                      Chọn nhiều SP dùng chung một danh sách NVL phụ. Bấm Thêm sản phẩm để tự điền SP theo SP chính cùng vị trí.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addSecondaryProduct}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 text-[11px] font-extrabold text-amber-800 hover:bg-amber-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Thêm sản phẩm
                  </button>
                </div>
                {form.secondaryProducts.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-amber-200 bg-white px-3 py-3 text-center text-[11px] font-bold text-amber-700">
                    Bấm “Thêm sản phẩm” — SP tự điền theo SP chính cùng vị trí (có thể sửa lại).
                  </p>
                ) : (
                  <div className="space-y-3">
                    {form.secondaryProducts.map((product, productIndex) => {
                      const productSelected = product.maSpCodes.length > 0;
                      const hasNvl = product.lines.some(line => line.maNvl.trim() || line.tenNvl.trim());
                      const showNvlEditor = productSelected || hasNvl;
                      const takenByOthers = new Set<string>();
                      selectedLookupKeysBySecondaryProduct.forEach((keys, key) => {
                        if (key === product.key) return;
                        keys.forEach(item => takenByOthers.add(item));
                      });
                      const takenHere = selectedLookupKeysBySecondaryProduct.get(product.key) ?? new Set<string>();
                      const selectedCodes = new Set(product.maSpIds.filter(Boolean));
                      const pickerOptions = productOptions.filter(option => {
                        const identity = option.selectionKey || option.id;
                        if (takenByOthers.has(identity)) return false;
                        const selectedOnThisRow = selectedCodes.has(identity);
                        if (!selectedOnThisRow && takenHere.has(identity)) return false;
                        return true;
                      });
                      const workshopType = resolveSecondaryWorkshopType(product, form.products, catalogProductsById, catalogProducts);
                      const allowedGroups = getAllowedSecondaryGroups(workshopType);
                      const workshopLabel =
                        workshopType === 'rong'
                          ? 'PX Rỗng'
                          : workshopType === 'dac'
                            ? 'PX Đặc'
                            : workshopType === 'song'
                              ? 'PX Sóng'
                              : '';
                      return (
                        <div key={product.key} className="rounded-xl border border-amber-200 bg-white p-3 shadow-sm">
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <p className="text-xs font-black uppercase tracking-wider text-zinc-600">
                              SP phụ #{productIndex + 1}
                              {product.maSp ? ` · ${product.maSp}` : ''}
                              {workshopLabel ? ` (${workshopLabel})` : ''}
                            </p>
                            <button
                              type="button"
                              onClick={() => removeSecondaryProduct(product.key)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 text-[11px] font-bold text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Xóa SP
                            </button>
                          </div>
                          <div className="space-y-1">
                            <span className="text-[11px] font-bold text-zinc-500">
                              Mã sản phẩm (có thể chọn nhiều SP dùng chung NVL phụ)
                            </span>
                            {product.maSpCodes.length > 0
                              ? renderSelectedProducts(
                                  resolveProductOptionsForCodes(product.maSpCodes, product.maSpIds),
                                  selected => updateSecondaryProductCodes(product.key, selected)
                                )
                              : null}
                            <SearchableMultiSelect<ProductOption>
                              hideSelectedChips
                              values={resolveProductOptionsForCodes(product.maSpCodes, product.maSpIds)}
                              onChange={selected => updateSecondaryProductCodes(product.key, selected)}
                              options={pickerOptions}
                              getValue={option => option.selectionKey || option.id || option.code}
                              getLabel={productLabel}
                              getSearchText={productSearchText}
                              allowCustomValues={false}
                              hideSelectedFromList
                              openUpward
                              placeholder={
                                pickerOptions.length || product.maSpCodes.length
                                  ? 'Tìm mã SP...'
                                  : productOptions.length
                                    ? 'Đã chọn hết SP của lệnh SX'
                                    : 'Chưa có sản phẩm — kiểm tra lệnh SX'
                              }
                              inputClassName={inputClass}
                            />
                            {renderReplacedProducts(product, form.secondaryProducts)}
                            {productSelected ? (
                              <p className="pt-0.5 text-[11px] font-bold text-zinc-600">
                                Tổng:{' '}
                                <strong className="text-[#ef1b2d]">
                                  {formatUnitTotal(resolveSelectedUnitTotals(product.maSpCodes, product.maSpIds).cuon)} Cuộn
                                </strong>
                                {', '}
                                <strong className="text-[#ef1b2d]">
                                  {formatUnitTotal(resolveSelectedUnitTotals(product.maSpCodes, product.maSpIds).tam)} Tấm
                                </strong>
                              </p>
                            ) : null}
                          </div>
                          {showNvlEditor ? (
                            <div className="mt-3 overflow-x-auto">
                              <div className="mb-2 flex items-center justify-between gap-2">
                                <p className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
                                  NVL phụ {workshopLabel ? `(${workshopLabel})` : ''}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => addSecondaryLine(product.key)}
                                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 text-[10px] font-extrabold text-amber-800 hover:bg-amber-100"
                                >
                                  <Plus className="h-3 w-3" />
                                  Thêm NVL phụ
                                </button>
                              </div>
                              <div className="hidden min-w-[850px] grid-cols-[minmax(180px,1.2fr)_minmax(220px,1.2fr)_65px_130px_80px_100px_30px] gap-1 px-[7px] text-[9px] font-black uppercase tracking-wider text-zinc-400 sm:grid">
                                <span>Mã NVL</span>
                                <span>Tên NVL sản xuất</span>
                                <span className="text-center">ĐVT</span>
                                <span className="text-right">Tồn trong kho</span>
                                <span className="text-right">Giá trị</span>
                                <span className="text-right">Trọng lượng (kg)</span>
                                <span />
                              </div>
                              <div className="space-y-2">
                                {product.lines.map((line, index) => {
                                  const lineMat = findMaterialForLine(line, secondaryMaterialOptions);
                                  const nhomVatTuPhu = secondaryMaterialCategory(line, lineMat);
                                  const isTapeOrStamp = isTapeOrStampMaterial(nhomVatTuPhu);
                                  const lineVal = parseNumberOrNull(line.giaTri);
                                  const donVi = lineMat?.donViGoc || line.donVi || 'kg';
                                  const lineWorkshop = isTapeOrStamp && line.nhomVthh ? resolveWorkshopType(line.nhomVthh) : workshopType;
                                  const calcWeight = calcAuxiliaryWeight(lineWorkshop, nhomVatTuPhu, donVi, lineVal);
                                  const filteredOptions = filterSecondaryMaterialOptions(secondaryMaterialOptions, allowedGroups, line);
                                  const calcWeightDisplay = calcWeight !== null ? `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(calcWeight)} kg` : '—';
                                  return (
                                    <div
                                      key={line.key}
                                      className="grid grid-cols-1 gap-1 rounded-lg border border-amber-100 bg-amber-50/30 p-1.5 sm:min-w-[850px] sm:grid-cols-[minmax(180px,1.2fr)_minmax(220px,1.2fr)_65px_130px_80px_100px_30px]"
                                    >
                                      <SearchableSelect
                                        value={materialSelectValue(line, secondaryMaterialOptions)}
                                        onChange={value => selectSecondaryMaterialCode(product.key, line.key, value)}
                                        options={filteredOptions}
                                        placeholder={'Tìm NVL phụ #' + (index + 1) + ' (vd: Hưng Yên, Phế)'}
                                        getValue={item => (item as MaterialOption).id}
                                        getLabel={item => materialSelectedLabel(item as MaterialOption)}
                                      getMissingLabel={() => nvlGroupCodeOf(line.materialId, line.maNvl, line.tenNvlSanXuat)}
                                        getOptionLabel={item => materialDropdownLabel(item as MaterialOption)}
                                        getSearchText={item => {
                                          const m = item as MaterialOption;
                                          return `${m.mainCode} ${m.name} ${m.productionName} ${m.nhomVatTuPhu || ''} ${m.warehouse}`;
                                        }}
                                        maxResults={filteredOptions.length}
                                        inputClassName={inputClass}
                                        openUpward
                                        showAllWhenQueryMatchesSelection
                                        selectedOptionClassName="bg-yellow-50 font-black text-yellow-800 ring-2 ring-inset ring-yellow-400"
                                      />
                                      {isTapeOrStamp ? (
                                        <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] gap-1">
                                          <SearchableSelect
                                            value={line.tenNvlSanXuat}
                                            onChange={value => updateSecondaryLine(product.key, line.key, { tenNvlSanXuat: value })}
                                            options={getMaterialProductionNameOptions(line, secondaryMaterialOptions)}
                                            placeholder="Tên NVL SX"
                                            allowCustomValue
                                            getValue={item => String(item)}
                                            getLabel={item => String(item)}
                                            getSearchText={item => String(item)}
                                            allowEmpty
                                            inputClassName={inputClass + ' bg-zinc-50'}
                                            openUpward
                                            showAllWhenQueryMatchesSelection
                                            selectedOptionClassName="bg-yellow-50 font-black text-yellow-800 ring-2 ring-inset ring-yellow-400"
                                          />
                                          <SearchableSelect
                                            value={line.nhomVthh || ''}
                                            onChange={value => updateSecondaryLine(product.key, line.key, { nhomVthh: value })}
                                            options={[...CANONICAL_NHOM_VTHH]}
                                            placeholder="Chọn VTHH *"
                                            getValue={item => String(item)}
                                            getLabel={item => String(item)}
                                            allowEmpty
                                            inputClassName={inputClass + ' border-amber-300 bg-amber-50 text-xs font-bold text-amber-900'}
                                            openUpward
                                            showAllWhenQueryMatchesSelection
                                            selectedOptionClassName="bg-yellow-50 font-black text-yellow-800 ring-2 ring-inset ring-yellow-400"
                                          />
                                        </div>
                                      ) : (
                                        <SearchableSelect
                                          value={line.tenNvlSanXuat}
                                          onChange={value => updateSecondaryLine(product.key, line.key, { tenNvlSanXuat: value })}
                                          options={getMaterialProductionNameOptions(line, secondaryMaterialOptions)}
                                          placeholder="Chọn hoặc nhập tên NVL sản xuất"
                                          allowCustomValue
                                          getValue={item => String(item)}
                                          getLabel={item => String(item)}
                                          getSearchText={item => String(item)}
                                          allowEmpty
                                          inputClassName={inputClass + ' bg-zinc-50'}
                                          openUpward
                                          showAllWhenQueryMatchesSelection
                                          selectedOptionClassName="bg-yellow-50 font-black text-yellow-800 ring-2 ring-inset ring-yellow-400"
                                        />
                                      )}
                                      <input
                                        value={donVi}
                                        readOnly
                                        className={inputClass + ' bg-zinc-50 text-center text-xs font-bold text-zinc-600'}
                                        title="Đơn vị tính"
                                      />
                                      {renderCurrentStock(line)}
                                      <input
                                        value={line.giaTri}
                                        onChange={event => updateSecondaryLine(product.key, line.key, {
                                          giaTri: limitDecimalPlaces(event.target.value)
                                        })}
                                        className={inputClass + ' text-right'}
                                        inputMode="decimal"
                                        title="Giá trị NVL phụ"
                                      />
                                      <input
                                        value={calcWeightDisplay}
                                        readOnly
                                        className={inputClass + ' bg-zinc-50 text-right font-bold text-amber-900'}
                                        title="Trọng lượng (kg) tự động tính"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => removeSecondaryLine(product.key, line.key)}
                                        disabled={product.lines.length <= 1}
                                        className="inline-flex h-8 items-center justify-center rounded-md border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                                        title="Xóa dòng NVL phụ"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ) : (
                            <p className="mt-3 rounded-lg border border-dashed border-amber-200 bg-amber-50/40 px-3 py-3 text-center text-[11px] font-bold text-amber-700">
                              Chọn mã SP ở trên để nhập NVL phụ.
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            <div className="flex shrink-0 flex-nowrap items-center justify-end gap-2 overflow-x-auto border-t border-zinc-200 bg-zinc-50 px-4 py-3 sm:px-5 [&>button]:shrink-0 [&>button]:whitespace-nowrap">
              <button
                type="button"
                onClick={closeForm}
                className="h-10 rounded-lg border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-600 hover:bg-zinc-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white hover:bg-[#b30d1c] disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {saving
                  ? 'Đang lưu...'
                  : editingId
                    ? 'Cập nhật phiếu'
                    : `Lưu phiếu (${form.products.filter(p => p.maSp.trim()).length || 0} SP)`}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <MixingNormProductGroupModal
        open={Boolean(productGroupTargetKey)}
        products={groupModalProducts}
        usedProductKeys={usedProductKeysOnForm}
        preselectedProductKeys={preselectedProductKeysForModal}
        onClose={() => setProductGroupTargetKey('')}
        onAdd={applyGroupedProductsToForm}
      />

      {printDocs.length > 0 ? <MixingNormRatioPrintBatch docs={printDocs} /> : null}
    </div>
  );
}
