import { NvlGroupCode, useNvlGroupCodeOf } from '../../components/NvlGroupCode';
import React, { useState, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import QRCode from 'qrcode';
import { useTabAccess } from '../../app/useTabAccess';
import { formatNumber, formatMoney, parseMoneyInput, parsePercentInput, sanitizeMoneyInput } from '../../utils';
import { BackButton } from '../../components/layout/NavButtons';
import { pickText, fileToDataUrl, uploadImage, formatCell } from '../_shared/recordHelpers';
import { SearchableSelect } from '../../components/shared/SearchableSelect';
import { normalizeMaterialsInventory } from '../kho-nvl';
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
  RowActionsMenu,
  TablePagination,
  usePagination
} from '../../components/shared/table';
import { Loader2, Save, FlaskConical, Download, Upload, Plus, Eye, Pencil, Trash2, QrCode, X, Warehouse, ClipboardList, RefreshCw } from 'lucide-react';
import { productFieldClass } from './productFieldClass';
import type { ProductRow, ProductNplItem, MaterialOption, ProductNplAmountType } from './types';
export type { ProductRow };
import { downloadBulkProductNplComponentsTemplate, downloadProductNplComponentsTemplate, parseThanhPhanLongFormatExcel, parseBulkProductNplComponentsExcel, parseImportSpExcelRows } from '../../utils/productNplComponentsExcel';
import type { ImportSpExcelRow } from '../../utils/productNplComponentsExcel';
import { parseProductNplItems, productNplItemsToJson, formatProductNplSummary, findMaterialOptionByCode, formatProductNplAmount, roundNplNumber, formatNplDecimal, formatNplWeightKg, bulkExcelRowsToProductMap, buildProductIdentityKey } from './types';
import {
  buildProductCatalogImportPlan,
  downloadProductCatalogExcelTemplate,
  parseProductCatalogExcel,
  type ProductCatalogImportPlan
} from '../../utils/productCatalogExcel';
import {
  downloadProductConversionExcelTemplate,
  parseProductConversionExcel
} from '../../utils/productConversionExcel';
import { barWeightKg, convertProductQuantity, isBarUnit, normalizeProductUnit, type ProductConversionFactors } from '../../utils/productUnitConversion';
import { buildMienCatalogIndex, matchMienMovement, type MienCatalogProduct, type MienMovement } from '../kho-hang/mienStock';
import { calculateProductConversionFormulas, resolveProductConversionArea } from '../../utils/productConversionCalculation';
import { productApiHeaders } from '../../utils/productActorHeaders';
import {
  FILM_OPTIONS,
  WASTE_GRADE_OPTIONS,
  calculateDoLiDm,
  classifyProductPxGroup,
  composeProductionDisplayName,
  normalizeProductionNormSeparators,
  doLiDmWeightScale,
  extractDoLiDm,
  extractDoLiDmLi,
  extractDoLiDmNumber,
  getProductionNameStructureWarnings,
  hasZemInName,
  isDiscontinuedWhiteSuProduct,
  normalizeDinhMucKg,
  normalizeDoLiDm,
  parseDoDaiMLength,
  resolveDacHangPhe,
  resolveSongDoDaiTamTieuChuan,
  seedProductionSpecs,
  sortProductsByKgThenMeters,
  splitProductionIdentity,
  stripParsedSegmentsFromTenGoc
} from '../../utils/productProductionName';
import { variantConversion } from '../don-hang/variantConversions';
import { showAppToast } from '../../lib/appToast';
import { matchesWarehouseFilter, normalizeWarehouseName, type InventoryBalanceRow } from '../kho-hang';
import { waitForPrintImagesReady } from '../../utils/printReady';
import { buildSearchIndex, matchSearchIndex, parseSearchQuery, type SearchMatchMode } from '../../utils/searchNormalize';
import ProductQrPrintModal, {
  type ProductQrPrintLabel as WarehouseProductQrPrintLabel
} from '../../components/ProductQrPrintModal';
import { ProductDetailLedger } from './ProductDetailLedger';

type ProductQrPrintLabel = {
  key: string;
  product: ProductRow;
  qrPayload: string;
};

type ProductDetailCode = {
  id: string;
  ma_sp_day_du: string;
  ma_sp_goc: string;
  ten_kho: string;
  trang_thai: string;
  so_lan_in: number;
  ma_phieu_nhap: string;
  ma_phieu_xuat: string;
  created_at: string;
};

type ProductIssuedQrCode = {
  id: string;
  ma_qr: string;
  ma_sp_goc: string;
  ten_kho: string;
  so_lan_in: number;
  ngay_in_gan_nhat: string;
  nguoi_tao: string;
  trang_thai: string;
  created_at: string;
};

function parsePrintCopyCount(raw: string) {
  const value = Math.floor(Number(String(raw ?? '').trim().replace(',', '.')));
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.min(value, 999);
}

async function createQrDataUrl(payload: string) {
  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: 'H',
    margin: 1,
    width: 340,
    color: {
      dark: '#111111',
      light: '#ffffff'
    }
  });
}

export type ProductViewTab = 'info' | 'so-chi-tiet' | 'codes' | 'issued-qr' | 'components' | 'kiem-kho' | 'nhap-kho' | 'xuat-kho';

type ProductWarehouseSlipRow = {
  id: string;
  ma_phieu: string;
  ngay_phieu: string;
  ca: string;
  may: string;
  ma_sp: string;
  ten_sp: string;
  don_vi: string;
  so_luong: number;
  so_luong_chung_tu: number | null;
  ten_kho: string;
  ly_do: string;
  ghi_chu: string;
  nguoi_lap: string;
};

type ProductKiemKhoRow = {
  id: string;
  ten_kho: string;
  dot_kiem_kho: string;
  ma_nvl: string;
  ma_sp: string;
  ten_sp: string;
  loai_sp: string;
  ngay_gio_kiem_kho: string;
  nguoi_kiem_kho: string;
  thoi_gian_xac_nhan: string;
};

/** Tiền tố mã kiểm kho trước `_` hoặc trước hậu tố serial `-000001XX`. */
function extractKiemKhoPrefix(raw: string) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  const us = trimmed.indexOf('_');
  if (us > 0) return trimmed.slice(0, us).trim();
  const serialMatch = trimmed.match(/^(.+)[_-](\d{6})([0-9A-Za-z]{2,})$/);
  if (serialMatch?.[1]) return serialMatch[1].trim();
  return trimmed;
}

function productCodeCandidates(product: { code?: string; amisCode?: string; newCode?: string; amisOldCode?: string }) {
  return [
    ...new Set(
      [product.code, product.amisCode, product.newCode, product.amisOldCode]
        .map(code => String(code ?? '').trim())
        .filter(Boolean)
    )
  ];
}

/** Giá trị nhật ký có thể là chuỗi, số hoặc object (vd quy đổi) — luôn trả về chuỗi để render an toàn. */
function formatAuditValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function StockMetricLink({
  value,
  onClick,
  disabled,
  className,
  title
}: {
  value: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  title: string;
}) {
  if (disabled || value === '—' || value === '…') {
    return <span className={className}>{value}</span>;
  }
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`cursor-pointer underline decoration-dotted underline-offset-2 transition hover:opacity-80 ${className ?? ''}`}
    >
      {value}
    </button>
  );
}

export function ProductNplItemFormModal({
  mode,
  initialItem,
  materialOptions,
  isLoadingMaterials,
  isSaving,
  existingItems,
  onClose,
  onSave
}: {
  mode: 'add' | 'edit';
  initialItem?: ProductNplItem;
  materialOptions: MaterialOption[];
  isLoadingMaterials: boolean;
  isSaving: boolean;
  /** Thành phần hiện có (trừ dòng đang sửa) — cho phép trùng mã nếu khác loại ĐVT. */
  existingItems: ProductNplItem[];
  onClose: () => void;
  onSave: (item: ProductNplItem) => Promise<void>;
}) {
  const nvlGroupCodeOf = useNvlGroupCodeOf();
  const [code, setCode] = useState(initialItem?.code ?? '');
  const [name, setName] = useState(initialItem?.name ?? '');
  const [amountType, setAmountType] = useState<ProductNplAmountType>(initialItem?.amountType ?? 'percent');
  const [amountValue, setAmountValue] = useState(() => {
    if (!initialItem) return '';
    if (initialItem.amountType === 'quantity') {
      return formatNplDecimal(initialItem.quantity ?? 0);
    }
    return formatNplDecimal(initialItem.percent ?? 0);
  });
  const [unit, setUnit] = useState(initialItem?.unit && initialItem.unit !== '-' ? initialItem.unit : '');
  const [formError, setFormError] = useState('');

  const pickMaterial = (nextCode: string) => {
    setCode(nextCode);
    const material = findMaterialOptionByCode(materialOptions, nextCode);
    if (material) {
      setName(material.name);
      if (material.unit && material.unit !== '-') {
        setUnit(material.unit);
      }
    }
  };

  useEffect(() => {
    const trimmedCode = code.trim();
    if (!trimmedCode) return;
    const material = findMaterialOptionByCode(materialOptions, trimmedCode);
    if (!material) return;
    if (material.unit && material.unit !== '-') {
      setUnit(current => (current && current !== '-' ? current : material.unit));
    }
    setName(current => current.trim() || material.name);
  }, [code, materialOptions]);

  const handleSave = async () => {
    const trimmedCode = code.trim();
    const numericValue = parsePercentInput(amountValue);

    if (!trimmedCode) {
      setFormError('Vui lòng chọn mã NPL.');
      return;
    }

    const material = materialOptions.find(option => option.code === trimmedCode);
    const resolvedUnit =
      amountType === 'percent' ? '%' : unit.trim() || material?.unit || '-';

    if (amountType === 'percent') {
      if (!Number.isFinite(numericValue) || numericValue < 0 || numericValue > 100) {
        setFormError('Phần trăm phải từ 0 đến 100.');
        return;
      }
    } else if (!Number.isFinite(numericValue) || numericValue < 0) {
      setFormError('Số lượng phải lớn hơn hoặc bằng 0.');
      return;
    }

    const draft: ProductNplItem = {
      code: trimmedCode,
      name: name.trim() || material?.name || '',
      amountType,
      percent: amountType === 'percent' ? numericValue : null,
      quantity: amountType === 'quantity' ? numericValue : null,
      unit: resolvedUnit,
      weightKg:
        amountType === 'quantity' && isProductNplKgUnit(resolvedUnit)
          ? numericValue
          : initialItem?.weightKg ?? null
    };
    const draftKind = resolveProductNplUnitKind(draft);
    const sameCode = existingItems.filter(
      item => normalizeProductCodeKey(item.code) === normalizeProductCodeKey(trimmedCode)
    );
    const sameKind = sameCode.find(item => resolveProductNplUnitKind(item) === draftKind);
    if (sameKind) {
      setFormError(
        `Mã NPL ${trimmedCode} đã có loại ${productNplUnitKindLabel(draftKind)}. ` +
          `Có thể thêm cùng mã với loại đơn vị khác (vd Cái + kg).`
      );
      return;
    }

    setFormError('');
    try {
      await onSave(draft);
    } catch (error: any) {
      setFormError(error.message || 'Không thể lưu thành phần.');
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-zinc-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">
              {mode === 'add' ? 'Thêm thành phần' : 'Sửa thành phần'}
            </h3>
          </div>
          <BackButton onClick={onClose} />
        </div>
        {formError && (
          <div className="mx-4 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700">
            {formError}
          </div>
        )}
        <div className="space-y-3 p-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Mã NPL *</span>
            <SearchableSelect
              value={code}
              onChange={pickMaterial}
              options={materialOptions}
              placeholder="Gõ để tìm mã NPL"
              isLoading={isLoadingMaterials}
              disabled={isLoadingMaterials}
              inputClassName={productFieldClass}
              getLabel={item => {
                const material = item as MaterialOption;
                return [nvlGroupCodeOf(material.id, material.code, material.name), material.name].filter(Boolean).join(' · ');
              }}
              getValue={item => (item as MaterialOption).code}
              getMissingLabel={value => nvlGroupCodeOf('', value, name)}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Tên NVL</span>
            <input value={name} onChange={e => setName(e.target.value)} className={productFieldClass} placeholder="Tên nguyên vật liệu" />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Loại định lượng *</span>
            <div className="grid grid-cols-2 gap-2">
              {([
                ['percent', 'Phần trăm'],
                ['quantity', 'Số lượng']
              ] as const).map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => {
                    setAmountType(type);
                    setAmountValue('');
                  }}
                  className={`h-11 rounded-lg border px-3 text-xs font-extrabold transition ${
                    amountType === type
                      ? 'border-[#ef1b2d] bg-red-50 text-[#ef1b2d]'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </label>
          {amountType === 'percent' ? (
            <label className="block space-y-1.5">
              <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Phần trăm *</span>
              <input
                type="text"
                inputMode="decimal"
                value={amountValue}
                onChange={e => setAmountValue(e.target.value)}
                className={productFieldClass}
                placeholder="VD: 40,5432"
              />
            </label>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Số lượng *</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={amountValue}
                  onChange={e => setAmountValue(e.target.value)}
                  className={productFieldClass}
                  placeholder="VD: 0,5432"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Đơn vị</span>
                <input
                  value={unit}
                  onChange={e => setUnit(e.target.value)}
                  className={productFieldClass}
                  placeholder="VD: Kg, Cuộn"
                />
              </label>
            </div>
          )}
          <p className="text-[11px] font-medium leading-relaxed text-zinc-500">
            Cùng mã NPL nhưng khác đơn vị (vd Cái rồi kg) sẽ gộp thành một thành phần có cả hai loại.
          </p>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
          <BackButton onClick={onClose} className="h-10 rounded-lg bg-white" />
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="flex h-10 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white transition hover:bg-[#b30d1c] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {isSaving ? 'Đang lưu...' : mode === 'add' ? 'Thêm' : 'Cập nhật'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function parseProductSpecNumber(value: string) {
  if (!value || value === '-') return null;
  const num = Number(String(value).trim().replace(',', '.'));
  return Number.isFinite(num) ? num : null;
}

function formatProductScreenNumber(value: unknown, maximumFractionDigits = 4) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue)
    ? numericValue.toLocaleString('en-US', { useGrouping: true, maximumFractionDigits })
    : String(value ?? '');
}

export function formatProductSpecDisplay(value: string) {
  const num = parseProductSpecNumber(value);
  if (num === null) return '-';
  return formatNumber(num, 2);
}

export function resolveProductPlasticWeight(
  product: Pick<ProductRow, 'plasticWeight' | 'totalWeight' | 'coreWeight' | 'bagWeight'>
) {
  const stored = parseProductSpecNumber(product.plasticWeight);
  if (stored !== null) return formatNumber(stored, 2);
  const total = parseProductSpecNumber(product.totalWeight);
  if (total === null) return '-';
  const core = parseProductSpecNumber(product.coreWeight) ?? 0;
  const bag = parseProductSpecNumber(product.bagWeight) ?? 0;
  return formatNumber(total - core - bag, 2);
}

export function resolveProductMaterialBaseKg(
  product?: Pick<ProductRow, 'plasticWeight' | 'totalWeight' | 'coreWeight' | 'bagWeight'> | null
) {
  if (!product) return 0;
  const stored = parseProductSpecNumber(product.plasticWeight);
  if (stored !== null && stored > 0) return stored;
  const total = parseProductSpecNumber(product.totalWeight);
  if (total === null || total <= 0) return 0;
  const core = parseProductSpecNumber(product.coreWeight) ?? 0;
  const bag = parseProductSpecNumber(product.bagWeight) ?? 0;
  return roundNplNumber(total - core - bag);
}

/**
 * Cột Trọng lượng (kg) — tối đa 4 chữ số thập phân.
 * Thứ tự:
 * 1) Excel: weightKg (dòng Loại=Số lượng, ĐVT=Kg)
 * 2) Định lượng chính đang là Kg
 * 3) Có % → % × KL nhựa+phụ gia của SP
 * 4) Có số lượng Cái/… → × TL/ĐVT kho NVL hoặc kg ghi trong tên
 */
export function resolveProductNplItemWeightKg(
  product: Pick<ProductRow, 'plasticWeight' | 'totalWeight' | 'coreWeight' | 'bagWeight'>,
  item: ProductNplItem,
  materialOptions: MaterialOption[]
): number | null {
  if (item.weightKg !== null && item.weightKg !== undefined && Number.isFinite(item.weightKg) && item.weightKg >= 0) {
    return roundNplNumber(item.weightKg);
  }

  if (
    item.quantity !== null &&
    item.quantity !== undefined &&
    Number.isFinite(item.quantity) &&
    item.quantity >= 0 &&
    isProductNplKgUnit(item.unit)
  ) {
    return roundNplNumber(item.quantity);
  }

  if (item.percent !== null && item.percent !== undefined && Number.isFinite(item.percent) && item.percent >= 0) {
    const materialBaseKg = resolveProductMaterialBaseKg(product);
    if (materialBaseKg > 0) {
      return roundNplNumber((item.percent / 100) * materialBaseKg);
    }
  }

  if (item.quantity === null || item.quantity === undefined || !Number.isFinite(item.quantity)) {
    return null;
  }

  const key = normalizeProductCodeKey(item.code);
  const material = materialOptions.find(option => normalizeProductCodeKey(option.code) === key);
  const totalWeightPerUnit = parseProductSpecNumber(material?.totalWeight ?? '');
  if (totalWeightPerUnit !== null && totalWeightPerUnit > 0) {
    return roundNplNumber(item.quantity * totalWeightPerUnit);
  }

  const fromName = parseWeightKgFromLabel(material?.name || item.name || '');
  if (fromName !== null && fromName > 0) {
    return roundNplNumber(item.quantity * fromName);
  }

  return null;
}

function isProductNplKgUnit(unit: string) {
  const normalized = String(unit ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\./g, '')
    .replace(/\s+/g, '');
  return (
    normalized === 'kg' ||
    normalized === 'kgs' ||
    normalized === 'kilogram' ||
    normalized === 'kilograms' ||
    normalized.startsWith('kg')
  );
}

/** Phân loại đơn vị thành phần: % / kg / số lượng (Cái, Cuộn…). */
export type ProductNplUnitKind = 'percent' | 'kg' | 'qty';

export function resolveProductNplUnitKind(
  item: Pick<ProductNplItem, 'amountType' | 'unit'>
): ProductNplUnitKind {
  if (item.amountType === 'percent') return 'percent';
  if (isProductNplKgUnit(item.unit || '')) return 'kg';
  return 'qty';
}

function productNplUnitKindLabel(kind: ProductNplUnitKind) {
  if (kind === 'percent') return 'phần trăm (%)';
  if (kind === 'kg') return 'kg';
  return 'số lượng (Cái/Cuộn…)';
}

/**
 * Gộp hai dòng cùng mã NVL khác loại đơn vị → 1 thành phần
 * (vd Cái + kg, hoặc % + Cái) — khớp 2 loại đơn vị trên cùng mã.
 */
export function mergeProductNplItemsByUnitKinds(
  existing: ProductNplItem,
  incoming: ProductNplItem
): ProductNplItem {
  const exKind = resolveProductNplUnitKind(existing);
  const inKind = resolveProductNplUnitKind(incoming);

  let percent = existing.percent;
  let quantity = existing.quantity;
  let unit = existing.unit;
  let weightKg = existing.weightKg ?? null;
  let amountType: ProductNplAmountType = existing.amountType;

  const apply = (item: ProductNplItem, kind: ProductNplUnitKind) => {
    if (kind === 'percent') {
      if (item.percent != null && Number.isFinite(item.percent)) percent = item.percent;
      return;
    }
    if (kind === 'kg') {
      const kg =
        item.weightKg != null && Number.isFinite(item.weightKg)
          ? item.weightKg
          : item.quantity != null && Number.isFinite(item.quantity)
            ? item.quantity
            : null;
      if (kg != null) weightKg = kg;
      return;
    }
    if (item.quantity != null && Number.isFinite(item.quantity)) {
      quantity = item.quantity;
      unit = item.unit && item.unit !== '-' ? item.unit : unit;
    }
  };

  apply(existing, exKind);
  apply(incoming, inKind);

  if (quantity != null && Number.isFinite(quantity)) amountType = 'quantity';
  else if (percent != null && Number.isFinite(percent)) amountType = 'percent';
  else if (weightKg != null && Number.isFinite(weightKg)) {
    amountType = 'quantity';
    if (!unit || unit === '-' || unit === '%') unit = 'kg';
  }

  return {
    code: incoming.code || existing.code,
    name: incoming.name || existing.name,
    amountType,
    percent: percent ?? null,
    quantity: quantity ?? null,
    unit: unit || (amountType === 'percent' ? '%' : '-'),
    weightKg: weightKg ?? null
  };
}

function parseWeightKgFromLabel(label: string): number | null {
  const match = String(label)
    .trim()
    .match(/(\d+(?:[.,]\d+)?)\s*kg\b/i);
  if (!match) return null;
  const value = Number(String(match[1]).replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** Khớp mã: `MT- MN001` ≡ `MT-MN001` (bỏ mọi khoảng trắng, kể cả NBSP). */
export function normalizeProductCodeKey(code: string) {
  return String(code ?? '')
    .trim()
    .replace(/[\s\u00A0\u1680\u2000-\u200B\u202F\u205F\u3000\uFEFF]+/g, '')
    .toUpperCase();
}

export function findProductByCode(products: ProductRow[], code: string) {
  const trimmed = code.trim();
  if (!trimmed) return undefined;
  const byId = products.find(product => product.id === trimmed);
  if (byId) return byId;

  const key = normalizeProductCodeKey(code);
  if (!key) return undefined;
  return products.find(
    product =>
      normalizeProductCodeKey(product.code) === key ||
      (product.amisCode && normalizeProductCodeKey(product.amisCode) === key) ||
      (product.newCode && normalizeProductCodeKey(product.newCode) === key) ||
      (product.amisOldCode && normalizeProductCodeKey(product.amisOldCode) === key)
  );
}

export function productAmisDisplayCode(product: Pick<ProductRow, 'amisCode' | 'code'>) {
  return product.amisCode && product.amisCode !== '-' ? product.amisCode : product.code || '-';
}


function normalizeProductIdentity(value: string) {
  return value
    .trim()
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ');
}

function findDuplicateProductIdentity(
  products: ProductRow[],
  form: ProductFormState,
  currentProductId?: string
) {
  const amisCode = normalizeProductIdentity(form.amisCode);
  const name = normalizeProductIdentity(form.name);
  const productionName = normalizeProductIdentity(form.productionName || '');
  if (!amisCode || !name || !productionName) return '';

  const duplicate = products.find(product => {
    if (product.id === currentProductId) return false;
    if (normalizeProductIdentity(product.amisCode) !== amisCode) return false;
    if (normalizeProductIdentity(product.name) !== name) return false;
    return normalizeProductIdentity(product.productionName || '') === productionName;
  });
  return duplicate
    ? 'Trùng bộ Mã AMIS + Tên sản phẩm + Tên sản xuất. Vui lòng nhập giá trị khác.'
    : '';
}


export function ProductViewModal({
  product,
  regionScope,
  initialTab = 'so-chi-tiet',
  materialOptions,
  isLoadingMaterials,
  isSaving,
  onClose,
  onSaveItems,
  onEdit,
  onDelete,
  isDeleting,
  onPrintCodes,
  onPrintIssuedQrCodes,
  canEditComponents: canEditComponentsProp,
  canEditQrCodes = false,
  conversion = null
}: {
  product: ProductRow;
  regionScope?: 'mb' | 'mn';
  initialTab?: ProductViewTab;
  materialOptions: MaterialOption[];
  isLoadingMaterials: boolean;
  isSaving: boolean;
  onClose: () => void;
  onSaveItems: (items: ProductNplItem[]) => Promise<void>;
  onEdit?: () => void;
  onDelete?: () => void;
  isDeleting?: boolean;
  onPrintCodes?: (codes: ProductDetailCode[]) => Promise<void>;
  onPrintIssuedQrCodes?: (codes: ProductIssuedQrCode[]) => Promise<void>;
  canEditComponents?: boolean;
  canEditQrCodes?: boolean;
  conversion?: ProductConversionFactors | null;
}) {
  const canEditComponents = canEditComponentsProp ?? Boolean(onEdit);
  const nvlGroupCodeOf = useNvlGroupCodeOf();
  const { canDelete: canDeleteWarehouseSlip } = useTabAccess('warehouse-slip-thanh-pham');
  const [tab, setTab] = useState<ProductViewTab>(initialTab);
  const [items, setItems] = useState<ProductNplItem[]>(product.nplItems);
  const [detailItem, setDetailItem] = useState<ProductNplItem | null>(null);
  const [formMode, setFormMode] = useState<'add' | 'edit' | null>(null);
  const [formIndex, setFormIndex] = useState<number | null>(null);
  const componentsFileInputRef = useRef<HTMLInputElement>(null);
  const [isReadingComponentsExcel, setIsReadingComponentsExcel] = useState(false);
  const [componentsExcelMessage, setComponentsExcelMessage] = useState('');
  const [componentsExcelError, setComponentsExcelError] = useState('');
  const [detailCodes, setDetailCodes] = useState<ProductDetailCode[]>([]);
  const [isLoadingDetailCodes, setIsLoadingDetailCodes] = useState(false);
  const [detailCodesError, setDetailCodesError] = useState('');
  const [selectedDetailCodeIds, setSelectedDetailCodeIds] = useState<Set<string>>(() => new Set());
  const [isPrintingDetailCodes, setIsPrintingDetailCodes] = useState(false);
  const [issuedQrCodes, setIssuedQrCodes] = useState<ProductIssuedQrCode[]>([]);
  const [isLoadingIssuedQrCodes, setIsLoadingIssuedQrCodes] = useState(false);
  const [issuedQrCodesError, setIssuedQrCodesError] = useState('');
  const [selectedIssuedQrIds, setSelectedIssuedQrIds] = useState<Set<string>>(() => new Set());
  const [isPrintingIssuedQrCodes, setIsPrintingIssuedQrCodes] = useState(false);
  const [issuedQrStatusFilter, setIssuedQrStatusFilter] = useState<'all' | 'dang_dung' | 'da_huy'>('all');
  const [updatingIssuedQrId, setUpdatingIssuedQrId] = useState('');
  const [kiemKhoRows, setKiemKhoRows] = useState<ProductKiemKhoRow[]>([]);
  const [isLoadingKiemKho, setIsLoadingKiemKho] = useState(false);
  const [kiemKhoError, setKiemKhoError] = useState('');
  const [warehouseSlipRows, setWarehouseSlipRows] = useState<ProductWarehouseSlipRow[]>([]);
  const [isLoadingWarehouseSlips, setIsLoadingWarehouseSlips] = useState(false);
  const [warehouseSlipError, setWarehouseSlipError] = useState('');
  const [deletingWarehouseSlipId, setDeletingWarehouseSlipId] = useState('');
  const [stockFromKiem, setStockFromKiem] = useState<{
    opening: number | null;
    inbound: number | null;
    outbound: number | null;
    closing: number | null;
    chotAt: string;
    dot: string;
    confirmed: boolean;
  }>({
    opening: null,
    inbound: null,
    outbound: null,
    closing: null,
    chotAt: '',
    dot: '',
    confirmed: false
  });
  const [isLoadingStockFromKiem, setIsLoadingStockFromKiem] = useState(false);
  const [stockFromKiemError, setStockFromKiemError] = useState('');

  useEffect(() => {
    setItems(product.nplItems);
  }, [product.id]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, product.id]);

  useEffect(() => {
    if (tab !== 'codes' || regionScope) return;
    const controller = new AbortController();
    setIsLoadingDetailCodes(true);
    setDetailCodesError('');

    void fetch(`/api/san-pham/${encodeURIComponent(product.id)}/ma-chi-tiet`, { signal: controller.signal })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Không thể tải danh sách mã chi tiết.');
        const records = Array.isArray(data.records) ? data.records : [];
        const normalizedRecords = records.map((record: Record<string, unknown>) => ({
          id: String(record.id ?? ''),
          ma_sp_day_du: String(record.ma_sp_day_du ?? ''),
          ma_sp_goc: String(record.ma_sp_goc ?? ''),
          ten_kho: String(record.ten_kho ?? ''),
          trang_thai: String(record.trang_thai ?? ''),
          so_lan_in: Number(record.so_lan_in) || 0,
          ma_phieu_nhap: String(record.ma_phieu_nhap ?? ''),
          ma_phieu_xuat: String(record.ma_phieu_xuat ?? ''),
          created_at: String(record.created_at ?? '')
        }));
        setDetailCodes(normalizedRecords);
        const availableIds = new Set(normalizedRecords.map((record: ProductDetailCode) => record.id));
        setSelectedDetailCodeIds(previous => new Set([...previous].filter(id => availableIds.has(id))));
      })
      .catch(error => {
        if (error?.name !== 'AbortError') {
          setDetailCodes([]);
          setDetailCodesError(error?.message || 'Không thể tải danh sách mã chi tiết.');
        }
      })
      .finally(() => setIsLoadingDetailCodes(false));

    return () => controller.abort();
  }, [product.id, tab]);

  useEffect(() => {
    if (tab !== 'issued-qr' || regionScope) return;
    const controller = new AbortController();
    setIsLoadingIssuedQrCodes(true);
    setIssuedQrCodesError('');

    void fetch(`/api/san-pham/${encodeURIComponent(product.id)}/ma-qr-hang-hoa`, { signal: controller.signal })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Không thể tải danh sách QR đã cấp.');
        const records = Array.isArray(data.records) ? data.records : [];
        const normalizedRecords: ProductIssuedQrCode[] = records.map((record: Record<string, unknown>) => ({
          id: String(record.id ?? ''),
          ma_qr: String(record.ma_qr ?? ''),
          ma_sp_goc: String(record.ma_sp_goc ?? ''),
          ten_kho: String(record.ten_kho ?? ''),
          so_lan_in: Number(record.so_lan_in) || 0,
          ngay_in_gan_nhat: String(record.ngay_in_gan_nhat ?? ''),
          nguoi_tao: String(record.nguoi_tao ?? ''),
          trang_thai: String(record.trang_thai ?? ''),
          created_at: String(record.created_at ?? '')
        }));
        setIssuedQrCodes(normalizedRecords);
        const availableIds = new Set(normalizedRecords.map(record => record.id));
        setSelectedIssuedQrIds(previous => new Set([...previous].filter(id => availableIds.has(id))));
      })
      .catch(error => {
        if (error?.name !== 'AbortError') {
          setIssuedQrCodes([]);
          setIssuedQrCodesError(error?.message || 'Không thể tải danh sách QR đã cấp.');
        }
      })
      .finally(() => setIsLoadingIssuedQrCodes(false));

    return () => controller.abort();
  }, [product.id, tab]);

  useEffect(() => {
    if (tab !== 'kiem-kho') return;
    const controller = new AbortController();
    setIsLoadingKiemKho(true);
    setKiemKhoError('');

    const candidateCodes = [
      product.code,
      product.amisCode,
      product.newCode
    ]
      .map(code => String(code ?? '').trim())
      .filter(Boolean);

    const uniqueCodes = [...new Set(candidateCodes)];
    if (uniqueCodes.length === 0) {
      setKiemKhoRows([]);
      setIsLoadingKiemKho(false);
      return;
    }

    void (async () => {
      try {
        const batches = await Promise.all(
          uniqueCodes.map(async code => {
            const params = new URLSearchParams({
              maGoc: code,
              limit: '500'
            });
            const response = await fetch(`/api/kiem-kho?${params.toString()}`, {
              signal: controller.signal
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
              throw new Error(data.error || 'Không thể tải dữ liệu kiểm kho.');
            }
            return Array.isArray(data.records) ? data.records : [];
          })
        );

        const seen = new Set<string>();
        const normalized: ProductKiemKhoRow[] = [];
        for (const record of batches.flat()) {
          if (!record || typeof record !== 'object') continue;
          const row = record as Record<string, unknown>;
          const id = String(row.id ?? '').trim();
          const key = id || `${row.ma_sp}-${row.ngay_gio_kiem_kho}-${row.dot_kiem_kho}`;
          if (seen.has(key)) continue;
          seen.add(key);

          const maSp = String(row.ma_sp ?? '').trim();
          const maNvl = String(row.ma_nvl ?? '').trim();
          // Chỉ giữ dòng khớp mã SP: ma_nvl = mã gốc, hoặc tiền tố ma_sp trước _ / - serial.
          const matchesProduct = uniqueCodes.some(code => {
            const normCode = normalizeProductCodeKey(code);
            if (!normCode) return false;
            if (normalizeProductCodeKey(maNvl) === normCode) return true;
            if (normalizeProductCodeKey(maSp) === normCode) return true;
            const prefix = extractKiemKhoPrefix(maSp);
            return normalizeProductCodeKey(prefix) === normCode;
          });
          if (!matchesProduct) continue;

          normalized.push({
            id: id || key,
            ten_kho: String(row.ten_kho ?? '').trim(),
            dot_kiem_kho: String(row.dot_kiem_kho ?? '').trim(),
            ma_nvl: maNvl,
            ma_sp: maSp,
            ten_sp: String(row.ten_sp ?? '').trim(),
            loai_sp: String(row.loai_sp ?? '').trim(),
            ngay_gio_kiem_kho: String(row.ngay_gio_kiem_kho ?? '').trim(),
            nguoi_kiem_kho: String(row.nguoi_kiem_kho ?? '').trim(),
            thoi_gian_xac_nhan: String(row.thoi_gian_xac_nhan ?? '').trim()
          });
        }

        normalized.sort((a, b) => {
          const ta = Date.parse(a.ngay_gio_kiem_kho) || 0;
          const tb = Date.parse(b.ngay_gio_kiem_kho) || 0;
          return tb - ta;
        });
        setKiemKhoRows(normalized);
      } catch (error: any) {
        if (error?.name !== 'AbortError') {
          setKiemKhoRows([]);
          setKiemKhoError(error?.message || 'Không thể tải dữ liệu kiểm kho.');
        }
      } finally {
        setIsLoadingKiemKho(false);
      }
    })();

    return () => controller.abort();
  }, [product.amisCode, product.code, product.id, product.newCode, tab]);

  useEffect(() => {
    if (tab !== 'nhap-kho' && tab !== 'xuat-kho') return;
    const loai = tab === 'xuat-kho' ? 'xuat' : 'nhap';
    const controller = new AbortController();
    setIsLoadingWarehouseSlips(true);
    setWarehouseSlipError('');
    setWarehouseSlipRows([]);

    void fetch(`/api/san-pham/${encodeURIComponent(product.id)}/phieu-kho?loai=${loai}${regionScope ? `&scope=${regionScope}` : ''}`, {
      signal: controller.signal
    })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Không thể tải nhật ký xuất nhập kho.');
        const list = Array.isArray(data.movements) ? data.movements : [];
        const normalized: ProductWarehouseSlipRow[] = list.map((entry: Record<string, unknown>) => {
          const quantity = Number(entry.so_luong ?? entry.quantity);
          const docQty = Number(entry.so_luong_chung_tu ?? entry.documentQuantity);
          return {
            id: String(entry.id ?? ''),
            ma_phieu: String(entry.ma_phieu ?? '').trim(),
            ngay_phieu: String(entry.ngay_phieu ?? '').trim(),
            ca: String(entry.ca ?? '').trim(),
            may: String(entry.may ?? '').trim(),
            ma_sp: String(entry.ma_sp ?? '').trim(),
            ten_sp: String(entry.ten_sp ?? '').trim(),
            don_vi: String(entry.don_vi ?? '').trim() || '-',
            so_luong: Number.isFinite(quantity) ? quantity : 0,
            so_luong_chung_tu: Number.isFinite(docQty) ? docQty : null,
            ten_kho: String(entry.ten_kho ?? '').trim(),
            ly_do: String(entry.ly_do ?? '').trim(),
            ghi_chu: String(entry.ghi_chu ?? '').trim(),
            nguoi_lap: String(entry.nguoi_lap ?? entry.nhan_su ?? '').trim()
          };
        });
        setWarehouseSlipRows(normalized);
      })
      .catch(error => {
        if (error?.name !== 'AbortError') {
          setWarehouseSlipRows([]);
          setWarehouseSlipError(error?.message || 'Không thể tải nhật ký xuất nhập kho.');
        }
      })
      .finally(() => setIsLoadingWarehouseSlips(false));

    return () => controller.abort();
  }, [product.id, tab]);

  useEffect(() => {
    if (tab !== 'info') return;
    if (regionScope) {
      const numberOrNull = (value: string) => {
        const text = String(value ?? '').trim();
        if (!text || text === '-' || text === '—') return null;
        const parsed = Number(text);
        return Number.isFinite(parsed) ? parsed : null;
      };
      setStockFromKiem({
        opening: numberOrNull(product.openingStock), inbound: numberOrNull(product.inbound),
        outbound: numberOrNull(product.outbound), closing: numberOrNull(product.stock),
        chotAt: '', dot: '', confirmed: false
      });
      setStockFromKiemError('');
      setIsLoadingStockFromKiem(false);
      return;
    }
    const controller = new AbortController();
    setIsLoadingStockFromKiem(true);
    setStockFromKiemError('');

    const uniqueCodes = productCodeCandidates(product);

    void (async () => {
      let opening: number | null = null;
      let chotAt = '';
      let dot = '';
      let confirmed = false;
      let openingError = '';

      try {
        if (uniqueCodes.length > 0) {
          const warehouse =
            product.warehouse && product.warehouse !== '-' ? String(product.warehouse).trim() : '';

          // Tồn đầu = tong_so_luong trên Bảng tổng hợp kiểm kho (không đếm dòng chi tiết).
          let best: {
            ton_dau_ky: number;
            chot_luc: string;
            dot_kiem_kho: string;
            confirmed: boolean;
          } | null = null;

          for (const code of uniqueCodes) {
            const params = new URLSearchParams({ maGoc: code });
            if (warehouse) params.set('tenKho', warehouse);
            const response = await fetch(`/api/kiem-kho/ton-dau-ky?${params.toString()}`, {
              signal: controller.signal
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
              throw new Error(data.error || 'Không thể tải tồn đầu từ kiểm kho.');
            }
            if (data.found === false) continue;
            const rawQty = data.ton_dau_ky ?? data.tong_so_luong;
            if (rawQty === null || rawQty === undefined || rawQty === '') continue;
            const qty = Number(rawQty);
            if (!Number.isFinite(qty)) continue;
            best = {
              ton_dau_ky: qty,
              chot_luc: String(data.chot_luc ?? '').trim(),
              dot_kiem_kho: String(data.dot_kiem_kho ?? '').trim(),
              confirmed: Boolean(data.confirmed)
            };
            break;
          }

          if (best) {
            opening = best.ton_dau_ky;
            chotAt = best.chot_luc;
            dot = best.dot_kiem_kho;
            confirmed = best.confirmed;
          }
        }
      } catch (error: any) {
        if (error?.name === 'AbortError') return;
        openingError = error?.message || 'Không thể tải tồn đầu từ kiểm kho.';
      }

      let inbound = 0;
      let outbound = 0;
      try {
        const [nhapRes, xuatRes] = await Promise.all([
          fetch(`/api/san-pham/${encodeURIComponent(product.id)}/phieu-kho?loai=nhap${regionScope ? `&scope=${regionScope}` : ''}`, {
            signal: controller.signal
          }),
          fetch(`/api/san-pham/${encodeURIComponent(product.id)}/phieu-kho?loai=xuat${regionScope ? `&scope=${regionScope}` : ''}`, {
            signal: controller.signal
          })
        ]);
        const [nhapData, xuatData] = await Promise.all([
          nhapRes.json().catch(() => ({})),
          xuatRes.json().catch(() => ({}))
        ]);
        if (!nhapRes.ok) throw new Error(nhapData.error || 'Không thể tải phiếu nhập kho.');
        if (!xuatRes.ok) throw new Error(xuatData.error || 'Không thể tải phiếu xuất kho.');

        const sumMovements = (movements: unknown[]) =>
          movements.reduce((sum, entry) => {
            if (!entry || typeof entry !== 'object') return sum;
            const qty = Number((entry as Record<string, unknown>).so_luong ?? 0);
            return sum + (Number.isFinite(qty) ? qty : 0);
          }, 0);

        // Tổng hợp đúng như tab Nhập kho / Xuất kho (cộng toàn bộ SL phiếu).
        inbound = sumMovements(Array.isArray(nhapData.movements) ? nhapData.movements : []);
        outbound = sumMovements(Array.isArray(xuatData.movements) ? xuatData.movements : []);
      } catch (error: any) {
        if (error?.name === 'AbortError') return;
        setStockFromKiemError(
          [openingError, error?.message || 'Không thể tải tổng hợp nhập/xuất kho.']
            .filter(Boolean)
            .join(' · ')
        );
        setStockFromKiem({
          opening,
          inbound: null,
          outbound: null,
          closing: null,
          chotAt,
          dot,
          confirmed
        });
        setIsLoadingStockFromKiem(false);
        return;
      }

      const closing = opening !== null ? opening + inbound - outbound : null;
      setStockFromKiem({
        opening,
        inbound,
        outbound,
        closing,
        chotAt,
        dot,
        confirmed
      });
      setStockFromKiemError(openingError);
      setIsLoadingStockFromKiem(false);
    })();

    return () => controller.abort();
  }, [product.amisCode, product.code, product.id, product.newCode, product.warehouse, product.openingStock, product.inbound, product.outbound, product.stock, regionScope, tab]);

  useEffect(() => {
    setSelectedDetailCodeIds(new Set());
    setSelectedIssuedQrIds(new Set());
  }, [product.id]);

  const printableDetailCodes = detailCodes.filter(code => code.trang_thai !== 'da_huy');
  const selectedDetailCodes = detailCodes.filter(
    code => code.trang_thai !== 'da_huy' && selectedDetailCodeIds.has(code.id)
  );
  const allDetailCodesSelected = printableDetailCodes.length > 0
    && printableDetailCodes.every(code => selectedDetailCodeIds.has(code.id));

  const toggleAllDetailCodes = () => {
    setSelectedDetailCodeIds(previous => {
      const next = new Set(previous);
      if (allDetailCodesSelected) {
        printableDetailCodes.forEach(code => next.delete(code.id));
      } else {
        printableDetailCodes.forEach(code => next.add(code.id));
      }
      return next;
    });
  };

  const handlePrintSelectedDetailCodes = async () => {
    if (!onPrintCodes || selectedDetailCodes.length === 0) return;
    setIsPrintingDetailCodes(true);
    setDetailCodesError('');
    try {
      await onPrintCodes(selectedDetailCodes);
      const selectedIds = new Set(selectedDetailCodes.map(code => code.id));
      setDetailCodes(previous => previous.map(code =>
        selectedIds.has(code.id) ? { ...code, so_lan_in: code.so_lan_in + 1 } : code
      ));
    } catch (error: any) {
      setDetailCodesError(error?.message || 'Không thể in các mã QR đã chọn.');
    } finally {
      setIsPrintingDetailCodes(false);
    }
  };

  const filteredIssuedQrCodes = issuedQrCodes.filter(code =>
    issuedQrStatusFilter === 'all' || code.trang_thai === issuedQrStatusFilter
  );
  const printableIssuedQrCodes = filteredIssuedQrCodes.filter(code => code.trang_thai !== 'da_huy');
  const selectedIssuedQrCodes = filteredIssuedQrCodes.filter(
    code => code.trang_thai !== 'da_huy' && selectedIssuedQrIds.has(code.id)
  );
  const allIssuedQrCodesSelected = printableIssuedQrCodes.length > 0
    && printableIssuedQrCodes.every(code => selectedIssuedQrIds.has(code.id));

  const toggleAllIssuedQrCodes = () => {
    setSelectedIssuedQrIds(previous => {
      const next = new Set(previous);
      if (allIssuedQrCodesSelected) printableIssuedQrCodes.forEach(code => next.delete(code.id));
      else printableIssuedQrCodes.forEach(code => next.add(code.id));
      return next;
    });
  };

  const handlePrintSelectedIssuedQrCodes = async () => {
    if (!onPrintIssuedQrCodes || selectedIssuedQrCodes.length === 0) return;
    setIsPrintingIssuedQrCodes(true);
    setIssuedQrCodesError('');
    try {
      await onPrintIssuedQrCodes(selectedIssuedQrCodes);
    } catch (error: any) {
      setIssuedQrCodesError(error?.message || 'Không thể in lại các mã QR đã chọn.');
    } finally {
      setIsPrintingIssuedQrCodes(false);
    }
  };

  const handleUpdateIssuedQrStatus = async (code: ProductIssuedQrCode, trangThai: 'dang_dung' | 'da_huy') => {
    if (code.trang_thai === trangThai) return;
    setUpdatingIssuedQrId(code.id);
    setIssuedQrCodesError('');
    try {
      const response = await fetch(`/api/ma-qr-hang-hoa/${encodeURIComponent(code.id)}/trang-thai`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trang_thai: trangThai })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Không thể cập nhật trạng thái QR.');
      setIssuedQrCodes(previous => previous.map(item => item.id === code.id ? { ...item, trang_thai: trangThai } : item));
      if (trangThai === 'da_huy') {
        setSelectedIssuedQrIds(previous => {
          const next = new Set(previous);
          next.delete(code.id);
          return next;
        });
      }
    } catch (error: any) {
      setIssuedQrCodesError(error?.message || 'Không thể cập nhật trạng thái QR.');
    } finally {
      setUpdatingIssuedQrId('');
    }
  };

  const formatDinhLuong = (item: ProductNplItem) => {
    const parts: string[] = [];
    if (item.percent !== null && item.percent !== undefined && Number.isFinite(item.percent)) {
      parts.push(`${formatNplDecimal(item.percent)}%`);
    }
    // Không đưa Kg vào Định lượng — Kg chỉ hiện ở cột Trọng lượng.
    if (
      item.quantity !== null &&
      item.quantity !== undefined &&
      Number.isFinite(item.quantity) &&
      !isProductNplKgUnit(item.unit)
    ) {
      const unit = String(item.unit ?? '').trim();
      const unitSuffix = unit && unit !== '-' && unit !== '%' ? ` ${unit}` : '';
      parts.push(`${formatNplDecimal(item.quantity)}${unitSuffix}`);
    }
    if (parts.length > 0) return parts.join(' · ');
    if (isProductNplKgUnit(item.unit) && item.quantity !== null && Number.isFinite(item.quantity)) {
      return '—';
    }
    return formatProductNplAmount(item, { resolvedWeightKg: null });
  };

  /** Cột Trọng lượng: CHỈ số từ Excel (weightKg hoặc dòng Định lượng ĐVT=Kg). Không nhân %. */
  const formatTrongLuong = (item: ProductNplItem) => {
    let weight: number | null = null;
    if (item.weightKg !== null && item.weightKg !== undefined && Number.isFinite(item.weightKg) && item.weightKg >= 0) {
      weight = item.weightKg;
    } else if (
      item.quantity !== null &&
      item.quantity !== undefined &&
      Number.isFinite(item.quantity) &&
      item.quantity >= 0 &&
      isProductNplKgUnit(item.unit)
    ) {
      weight = item.quantity;
    }
    if (weight === null) return '—';
    return `${formatNplWeightKg(weight)} kg`;
  };

  const openAddForm = () => {
    if (!canEditComponents) return;
    setFormIndex(null);
    setFormMode('add');
  };

  const openEditForm = (index: number) => {
    if (!canEditComponents) return;
    setFormIndex(index);
    setFormMode('edit');
  };

  const handleDeleteItem = async (index: number) => {
    if (!canEditComponents) return;
    const item = items[index];
    if (!item) return;
    if (!window.confirm(`Xóa thành phần "${item.name || nvlGroupCodeOf('', item.code)}" khỏi sản phẩm?`)) return;

    const nextItems = items.filter((_, itemIndex) => itemIndex !== index);
    try {
      await onSaveItems(nextItems);
      setItems(nextItems);
      if (detailItem?.code === item.code) setDetailItem(null);
    } catch {
      // Lỗi đã hiển thị ở ProductsPanel
    }
  };

  const handleSaveItem = async (item: ProductNplItem) => {
    let nextItems: ProductNplItem[];

    if (formMode === 'edit' && formIndex !== null) {
      // Gộp với dòng cũ để giữ loại ĐVT còn lại khi chỉ sửa một loại.
      nextItems = items.map((existing, index) =>
        index === formIndex ? mergeProductNplItemsByUnitKinds(existing, item) : existing
      );
    } else {
      const codeKey = normalizeProductCodeKey(item.code);
      const existingIndex = items.findIndex(
        row => normalizeProductCodeKey(row.code) === codeKey
      );
      if (existingIndex >= 0) {
        // Trùng mã + khác loại ĐVT → gộp 2 loại đơn vị trên cùng dòng thành phần.
        nextItems = items.map((row, index) =>
          index === existingIndex ? mergeProductNplItemsByUnitKinds(row, item) : row
        );
      } else {
        nextItems = [...items, item];
      }
    }

    try {
      await onSaveItems(nextItems);
      setItems(nextItems);
      setFormMode(null);
      setFormIndex(null);
    } catch {
      // Lỗi đã hiển thị ở ProductsPanel
    }
  };

  const handleDownloadComponentsTemplate = () => {
    downloadProductNplComponentsTemplate(
      items.map(item => ({
        code: item.code,
        name: item.name,
        amountType: item.amountType,
        percent: item.percent,
        quantity: item.quantity,
        unit: item.unit,
        weightKg: item.weightKg
      })),
      product.code
    );
  };

  const handleComponentsExcelChange = async (file?: File | null) => {
    if (!file) return;

    setIsReadingComponentsExcel(true);
    setComponentsExcelError('');
    setComponentsExcelMessage('');

    try {
      const candidateKeys = [
        normalizeProductCodeKey(product.code),
        normalizeProductCodeKey(product.newCode),
        normalizeProductCodeKey(product.amisCode),
        normalizeProductCodeKey(product.amisOldCode)
      ].filter(Boolean);

      const bulkRows = await parseBulkProductNplComponentsExcel(file);
      const bulkMap = bulkExcelRowsToProductMap(bulkRows, materialOptions);
      const longMap = await parseThanhPhanLongFormatExcel(file);

      const pickList = (map: Map<string, ProductNplItem[]>): ProductNplItem[] => {
        for (const key of candidateKeys) {
          const list = map.get(key);
          if (list && list.length > 0) return list;
        }
        if (map.size === 1) return [...map.values()][0];
        return [];
      };

      const pickLongRows = () => {
        for (const key of candidateKeys) {
          const list = longMap.get(key);
          if (list && list.length > 0) return list;
        }
        if (longMap.size === 1) return [...longMap.values()][0];
        return [];
      };

      const fromLong: ProductNplItem[] = pickLongRows().map(row => {
        const material = findMaterialOptionByCode(materialOptions, row.code);
        return {
          code: (material?.code || row.code).trim(),
          name: material?.name || row.code,
          amountType: row.amountType,
          percent: row.percent,
          quantity: row.quantity,
          unit: row.unit || (row.amountType === 'percent' ? '%' : '-'),
          weightKg: row.weightKg
        };
      });

      const mergeByCode = (primary: ProductNplItem[], secondary: ProductNplItem[]): ProductNplItem[] => {
        const map = new Map<string, ProductNplItem>();
        const upsert = (item: ProductNplItem) => {
          const key = normalizeProductCodeKey(item.code);
          const prev = map.get(key);
          const weightFromItem =
            item.weightKg !== null && item.weightKg !== undefined && Number.isFinite(item.weightKg)
              ? item.weightKg
              : item.quantity !== null &&
                  Number.isFinite(item.quantity) &&
                  isProductNplKgUnit(item.unit)
                ? item.quantity
                : null;
          if (!prev) {
            map.set(key, {
              ...item,
              weightKg: weightFromItem,
              quantity:
                item.quantity !== null && !isProductNplKgUnit(item.unit) ? item.quantity : null,
              unit: isProductNplKgUnit(item.unit)
                ? item.percent !== null && item.percent !== undefined
                  ? '%'
                  : item.unit
                : item.unit
            });
            return;
          }
          const nextPercent = item.percent ?? prev.percent;
          const nextQty =
            item.quantity !== null && !isProductNplKgUnit(item.unit)
              ? item.quantity
              : prev.quantity !== null && !isProductNplKgUnit(prev.unit)
                ? prev.quantity
                : null;
          const nextUnit =
            nextQty !== null ? item.unit || prev.unit : nextPercent !== null ? '%' : item.unit || prev.unit;
          map.set(key, {
            code: item.code || prev.code,
            name: item.name || prev.name,
            amountType:
              nextQty !== null && nextPercent === null
                ? 'quantity'
                : nextPercent !== null
                  ? 'percent'
                  : item.amountType,
            percent: nextPercent,
            quantity: nextQty,
            unit: nextUnit,
            weightKg: weightFromItem ?? prev.weightKg ?? null
          });
        };

        primary.forEach(upsert);
        secondary.forEach(upsert);
        return [...map.values()];
      };

      const parsed = mergeByCode(pickList(bulkMap), fromLong);

      if (parsed.length === 0 && (bulkMap.size > 0 || longMap.size > 0)) {
        const sampleSp = [...new Set([...bulkMap.keys(), ...longMap.keys()])].slice(0, 5).join(', ');
        throw new Error(
          `File không có thành phần cho mã SP "${product.code}". Các mã trong file: ${sampleSp}.`
        );
      }

      if (parsed.length === 0) {
        throw new Error(
          'File Excel không đọc được. Cần đúng cột: Mã SP, Mã NVL, Loại, Giá trị, ĐVT.'
        );
      }

      const importedItems = parsed.map(item => {
        const weightKg =
          item.weightKg !== null && item.weightKg !== undefined && Number.isFinite(item.weightKg)
            ? item.weightKg
            : item.quantity !== null &&
                Number.isFinite(item.quantity) &&
                isProductNplKgUnit(item.unit)
              ? item.quantity
              : null;
        const hasPercent = item.percent !== null && item.percent !== undefined;
        const hasQty = item.quantity !== null && !isProductNplKgUnit(item.unit);
        return {
          code: item.code,
          name: item.name,
          amountType: (hasQty && !hasPercent ? 'quantity' : hasPercent ? 'percent' : item.amountType) as ProductNplAmountType,
          percent: hasPercent ? item.percent : null,
          quantity: hasQty ? item.quantity : null,
          unit: hasQty ? item.unit : hasPercent ? '%' : item.unit,
          weightKg
        };
      });

      const withWeight = importedItems.filter(
        item => item.weightKg !== null && item.weightKg !== undefined
      ).length;
      const weightSamples = importedItems
        .filter(item => item.weightKg !== null && item.weightKg !== undefined)
        .slice(0, 4)
        .map(item => `${item.name || nvlGroupCodeOf('', item.code)}=${formatNplWeightKg(item.weightKg!)}`)
        .join(', ');

      const summary = [
        `ghi ${importedItems.length} NVL`,
        `Trọng lượng Kg: ${withWeight}/${importedItems.length}`,
        weightSamples ? `vd ${weightSamples}` : ''
      ]
        .filter(Boolean)
        .join(' · ');

      if (withWeight === 0) {
        throw new Error(
          `Không đọc được dòng Trọng lượng (Loại=Số lượng, ĐVT=Kg).\n` +
            `Mã SP đang mở: "${product.code}" (khớp Excel bỏ khoảng trắng → ${normalizeProductCodeKey(product.code) || '—'}).\n` +
            `Mã trong file: ${[...new Set([...bulkMap.keys(), ...longMap.keys()])].slice(0, 8).join(', ') || '(không có)'}.`
        );
      }

      if (!window.confirm(`Excel: ${summary}.\nLưu vào sản phẩm (ghi đè thành phần)?`)) {
        return;
      }

      setItems(importedItems);
      await onSaveItems(importedItems);
      setItems(importedItems);
      setComponentsExcelMessage(`Đã lưu (${summary}).`);
    } catch (error: any) {
      setComponentsExcelError(error.message || 'Không thể đọc file Excel.');
    } finally {
      setIsReadingComponentsExcel(false);
      if (componentsFileInputRef.current) {
        componentsFileInputRef.current.value = '';
      }
    }
  };

  const compactInfoRows = ([
    ['Mã SP', product.code || '-'],
    ['Mã AMIS', productAmisDisplayCode(product)],
    ...(product.amisOldCode
      ? [['Mã AMIS cũ', product.amisOldCode] as [string, string]]
      : []),
    ...(product.newCode && product.newCode !== '-' && product.newCode !== product.code
      ? [['Mã mới', product.newCode] as [string, string]]
      : []),
    ['Nhóm', product.group],
    ['Tính chất', product.nature],
    ['Kho', product.warehouse],
    ['Tồn TT', product.minStock],
    ['Khổ rộng (m)', product.doDayM],
    ['Nguồn gốc', product.origin]
  ] as [string, string][]).filter(([, value]) => value && value !== '-');

  // Tồn đầu kỳ ← Kiểm kho; Nhập/Xuất ← tổng SL tab Nhập kho / Xuất kho.
  const openingStockNum = stockFromKiem.opening;
  const inboundNum = stockFromKiem.inbound;
  const outboundNum = stockFromKiem.outbound;
  const closingStockNum =
    stockFromKiem.closing !== null
      ? stockFromKiem.closing
      : openingStockNum !== null && inboundNum !== null && outboundNum !== null
        ? openingStockNum + inboundNum - outboundNum
        : null;

  const formatStockCell = (value: number | null) => {
    if (value !== null && Number.isFinite(value)) return formatNplDecimal(value);
    return '—';
  };

  const warehouseSlipTableColSpan = (tab === 'xuat-kho' ? 12 : 11) + (canDeleteWarehouseSlip ? 1 : 0);

  const handleDeleteWarehouseSlipRow = async (row: ProductWarehouseSlipRow) => {
    if (!canDeleteWarehouseSlip) {
      setWarehouseSlipError('Bạn không có quyền xóa dòng phiếu xuất nhập kho.');
      return;
    }
    if (!row.id) {
      setWarehouseSlipError('Không xác định được ID dòng phiếu.');
      return;
    }
    const slipLabel = row.ma_phieu || row.id;
    const qtyLabel = formatNplDecimal(row.so_luong);
    if (!window.confirm(`Xóa dòng phiếu ${slipLabel} (SL ${qtyLabel})?`)) return;

    setDeletingWarehouseSlipId(row.id);
    setWarehouseSlipError('');
    try {
      const res = await fetch(`/api/phieu-xuat-nhap-kho/${encodeURIComponent(row.id)}`, {
        method: 'DELETE'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể xóa dòng phiếu.');

      setWarehouseSlipRows(prev => prev.filter(item => item.id !== row.id));
      setStockFromKiem(prev => {
        const delta = Number.isFinite(row.so_luong) ? row.so_luong : 0;
        const inbound =
          tab === 'nhap-kho' && prev.inbound !== null ? Math.max(0, prev.inbound - delta) : prev.inbound;
        const outbound =
          tab === 'xuat-kho' && prev.outbound !== null ? Math.max(0, prev.outbound - delta) : prev.outbound;
        const closing =
          prev.opening !== null && inbound !== null && outbound !== null
            ? prev.opening + inbound - outbound
            : prev.closing;
        return { ...prev, inbound, outbound, closing };
      });
      showAppToast('Đã xóa dòng phiếu.', 'success');
    } catch (error: any) {
      setWarehouseSlipError(error?.message || 'Không thể xóa dòng phiếu.');
    } finally {
      setDeletingWarehouseSlipId('');
    }
  };

  const stockPeriodNote = (() => {
    if (isLoadingStockFromKiem) return 'Đang tải tồn kho…';
    if (stockFromKiemError) return stockFromKiemError;
    if (regionScope) return 'Số liệu tồn lấy từ danh mục của miền đang chọn. Bấm Nhập hoặc Xuất để xem phiếu đã ghép.';
    const parts: string[] = [];
    if (stockFromKiem.opening === null) {
      parts.push('Chưa có dữ liệu kiểm kho');
    } else {
      const chotLabel = stockFromKiem.chotAt
        ? new Date(stockFromKiem.chotAt).toLocaleString('vi-VN')
        : '';
      parts.push(
        [
          'Tồn đầu = Tổng SL Bảng tổng hợp Kiểm kho',
          stockFromKiem.confirmed ? 'đã chốt' : 'chưa chốt',
          stockFromKiem.dot ? `đợt ${stockFromKiem.dot}` : '',
          chotLabel ? `· ${chotLabel}` : ''
        ]
          .filter(Boolean)
          .join(' ')
      );
    }
    parts.push('Nhập/Xuất = tổng SL tab Nhập kho / Xuất kho');
    parts.push('Bấm số Tồn đầu / Nhập / Xuất để xem chi tiết');
    return parts.join(' · ');
  })();

  const productDescription =
    product.description && product.description !== '-' ? product.description.trim() : '';

  const normSpecCells = [
    { label: 'Đơn vị tính', value: product.unit && product.unit !== '-' ? product.unit : '-' },
    { label: 'Tổng trọng lượng TP (kg)', value: formatProductSpecDisplay(product.totalWeight), highlight: true },
    { label: 'Khổ cuộn (m)', value: formatProductSpecDisplay(product.rollWidth) },
    { label: 'Chiều dài mét/cuộn (m)', value: formatProductSpecDisplay(product.rollLength) },
    { label: 'Trọng lượng lõi (kg)', value: formatProductSpecDisplay(product.coreWeight) },
    { label: 'Trọng lượng túi (kg)', value: formatProductSpecDisplay(product.bagWeight) },
    { label: 'Trọng lượng nhựa + phụ gia (kg)', value: resolveProductPlasticWeight(product), highlight: true }
  ];

  const hasNormSpecs = normSpecCells.some(
    cell => cell.label !== 'Đơn vị tính' && cell.value !== '-'
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-3">
      <div className="flex h-full max-h-[98vh] min-h-[85vh] w-full max-w-[98vw] flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl xl:max-w-[96vw]">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3">
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-red-500">Xem sản phẩm</p>
            <h3 className="mt-1 text-lg font-black text-zinc-950">{product.name || product.code}</h3>
            {product.productionName ? (
              <p className="mt-0.5 text-sm font-semibold text-zinc-800">
                {product.productionName}
              </p>
            ) : null}
            <p className="mt-0.5 text-xs font-semibold text-zinc-500">{product.code}{product.newCode ? ` · ${product.newCode}` : ''}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {onEdit && (
              <button
                type="button"
                onClick={onEdit}
                title="Sửa"
                className="flex h-9 items-center gap-1 rounded-lg border border-zinc-200 px-3 text-xs font-bold text-[#ef1b2d] transition hover:bg-red-50"
              >
                <Pencil className="h-4 w-4" />
                Sửa
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={onDelete}
                disabled={isDeleting}
                title="Xóa"
                className="flex h-9 items-center gap-1 rounded-lg border border-zinc-200 px-3 text-xs font-bold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                Xóa
              </button>
            )}
            <BackButton onClick={onClose} />
          </div>
        </div>

        <div className="flex flex-wrap gap-1 border-b border-zinc-200 px-4">
          <button
            type="button"
            onClick={() => setTab('so-chi-tiet')}
            className={`flex items-center gap-1.5 border-b-2 px-4 py-3 text-xs font-black uppercase tracking-wider transition ${
              tab === 'so-chi-tiet' ? 'border-[#ef1b2d] text-[#ef1b2d]' : 'border-transparent text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            Sổ chi tiết
          </button>
          <button
            type="button"
            onClick={() => setTab('info')}
            className={`border-b-2 px-4 py-3 text-xs font-black uppercase tracking-wider transition ${
              tab === 'info' ? 'border-[#ef1b2d] text-[#ef1b2d]' : 'border-transparent text-zinc-500 hover:text-zinc-900'
            }`}
          >
            Thông tin
          </button>
          <button
            type="button"
            onClick={() => setTab('components')}
            className={`flex items-center gap-1.5 border-b-2 px-4 py-3 text-xs font-black uppercase tracking-wider transition ${
              tab === 'components' ? 'border-[#ef1b2d] text-[#ef1b2d]' : 'border-transparent text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <FlaskConical className="h-4 w-4" />
            Thành phần
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] text-amber-800">{items.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('nhap-kho')}
            className={`flex items-center gap-1.5 border-b-2 px-4 py-3 text-xs font-black uppercase tracking-wider transition ${
              tab === 'nhap-kho' ? 'border-[#ef1b2d] text-[#ef1b2d]' : 'border-transparent text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <Download className="h-4 w-4" />
            Nhập kho
          </button>
          <button
            type="button"
            onClick={() => setTab('xuat-kho')}
            className={`flex items-center gap-1.5 border-b-2 px-4 py-3 text-xs font-black uppercase tracking-wider transition ${
              tab === 'xuat-kho' ? 'border-[#ef1b2d] text-[#ef1b2d]' : 'border-transparent text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <Upload className="h-4 w-4" />
            Xuất kho
          </button>
          <button
            type="button"
            onClick={() => setTab('issued-qr')}
            className={`flex items-center gap-1.5 border-b-2 px-4 py-3 text-xs font-black uppercase tracking-wider transition ${
              tab === 'issued-qr' ? 'border-[#ef1b2d] text-[#ef1b2d]' : 'border-transparent text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <QrCode className="h-4 w-4" />
            Mã QR đã cấp
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {tab === 'so-chi-tiet' ? (
            <ProductDetailLedger
              product={product}
              regionScope={regionScope}
              conversion={conversion}
              openingStockOverride={
                regionScope
                  ? (() => {
                      const raw = String(product.openingStock ?? '').trim();
                      if (!raw || raw === '-' || raw === '—') return 0;
                      const parsed = Number(raw);
                      return Number.isFinite(parsed) ? parsed : 0;
                    })()
                  : openingStockNum
              }
            />
          ) : tab === 'info' ? (
            <div className="space-y-3">
              <section className="rounded-lg border border-zinc-200 bg-zinc-50/80">
                <p className="border-b border-zinc-200 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                  Thông tin chung
                </p>
                <div className="overflow-x-auto px-2 py-2">
                  <table className="min-w-full text-xs">
                    <tbody>
                      <tr className="divide-x divide-zinc-200">
                        {compactInfoRows.map(([label, value]) => (
                          <td key={label} className="px-2 py-1 align-top whitespace-nowrap">
                            <span className="text-[9px] font-black uppercase tracking-wide text-zinc-400">{label}</span>
                            <p className="mt-0.5 font-bold text-zinc-900">{value}</p>
                          </td>
                        ))}
                      </tr>
                      {productDescription ? (
                        <tr>
                          <td colSpan={Math.max(compactInfoRows.length, 1)} className="border-t border-zinc-200 px-2 py-1.5">
                            <span className="text-[9px] font-black uppercase tracking-wide text-zinc-400">Mô tả</span>
                            <p className="mt-0.5 text-xs font-semibold text-zinc-700">{productDescription}</p>
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="overflow-hidden rounded-xl border-2 border-sky-200 bg-sky-50/30">
                <div className="border-b border-sky-200 bg-sky-50 px-3 py-2">
                  <p className="text-[10px] font-black uppercase tracking-wider text-sky-800">Tồn kho</p>
                  <p className="text-[10px] font-semibold text-sky-700/80">
                    Mã SP · {product.code || '—'}
                    {product.unit && product.unit !== '-' ? ` · ${product.unit}` : ''}
                  </p>
                  <p className="mt-0.5 text-[10px] font-semibold text-sky-600/90">{stockPeriodNote}</p>
                </div>
                <div className="overflow-x-auto p-2">
                  <table className="min-w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-[#ef1b2d] text-[9px] uppercase tracking-wider text-white">
                        <th className="whitespace-nowrap px-2 py-2 font-black">Mã SP</th>
                        <th className="whitespace-nowrap px-2 py-2 font-black text-right">Tồn đầu kỳ</th>
                        <th className="whitespace-nowrap px-2 py-2 font-black text-right">Nhập trong kỳ</th>
                        <th className="whitespace-nowrap px-2 py-2 font-black text-right">Xuất trong kỳ</th>
                        <th className="whitespace-nowrap px-2 py-2 font-black text-right">Tồn cuối kỳ</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="bg-white">
                        <td className="whitespace-pre border border-zinc-200 px-2 py-2 font-black text-zinc-950">
                          {product.code || '—'}
                        </td>
                        <td className="whitespace-nowrap border border-zinc-200 px-2 py-2 text-right font-bold text-zinc-900">
                          <StockMetricLink
                            value={isLoadingStockFromKiem ? '…' : formatStockCell(openingStockNum)}
                            disabled={isLoadingStockFromKiem || Boolean(regionScope)}
                            onClick={() => setTab('kiem-kho')}
                            title="Xem chi tiết kiểm kho (tồn đầu kỳ)"
                            className="font-bold text-zinc-900"
                          />
                        </td>
                        <td className="whitespace-nowrap border border-zinc-200 px-2 py-2 text-right font-bold text-emerald-700">
                          <StockMetricLink
                            value={isLoadingStockFromKiem ? '…' : formatStockCell(inboundNum)}
                            disabled={isLoadingStockFromKiem}
                            onClick={() => setTab('nhap-kho')}
                            title="Xem chi tiết phiếu nhập kho"
                            className="font-bold text-emerald-700"
                          />
                        </td>
                        <td className="whitespace-nowrap border border-zinc-200 px-2 py-2 text-right font-bold text-rose-700">
                          <StockMetricLink
                            value={isLoadingStockFromKiem ? '…' : formatStockCell(outboundNum)}
                            disabled={isLoadingStockFromKiem}
                            onClick={() => setTab('xuat-kho')}
                            title="Xem chi tiết phiếu xuất kho"
                            className="font-bold text-rose-700"
                          />
                        </td>
                        <td className="whitespace-nowrap border border-zinc-200 bg-sky-50 px-2 py-2 text-right font-black text-sky-900">
                          {isLoadingStockFromKiem ? '…' : formatStockCell(closingStockNum)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="overflow-hidden rounded-xl border-2 border-emerald-200 bg-emerald-50/30">
                <div className="border-b border-emerald-200 bg-emerald-50 px-3 py-2">
                  <p className="text-[10px] font-black uppercase tracking-wider text-emerald-800">Định mức sản phẩm</p>
                  <p className="text-[10px] font-semibold text-emerald-700/80">
                    Mã AMIS · {productAmisDisplayCode(product)}
                    {product.unit && product.unit !== '-' ? ` · ${product.unit}` : ''}
                  </p>
                </div>
                {!hasNormSpecs ? (
                  <p className="px-4 py-6 text-center text-sm font-semibold text-zinc-500">
                    Chưa khai báo định mức. Bấm Sửa để nhập hoặc chạy file seed SQL trên Supabase.
                  </p>
                ) : (
                  <div className="overflow-x-auto p-2">
                    <table className="min-w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="bg-[#ef1b2d] text-[9px] uppercase tracking-wider text-white">
                          {normSpecCells.map(cell => (
                            <th key={cell.label} className="px-2 py-2 font-black whitespace-nowrap">
                              {cell.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="bg-white">
                          {normSpecCells.map(cell => (
                            <td
                              key={cell.label}
                              className={`border border-zinc-200 px-2 py-2 font-bold whitespace-nowrap ${
                                cell.highlight ? 'bg-emerald-50 text-emerald-800' : 'text-zinc-900'
                              }`}
                            >
                              {cell.value}
                            </td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          ) : tab === 'issued-qr' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-zinc-950">Danh sách QR đã cấp</p>
                  <p className="mt-0.5 text-xs font-semibold text-zinc-500">
                    Mỗi mã đã được lưu duy nhất trong CSDL; chọn mã để in lại mà không sinh mã mới.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <FilterCombobox
                    label="Trạng thái"
                    options={['dang_dung', 'da_huy']}
                    value={issuedQrStatusFilter}
                    onChange={value => {
                      setIssuedQrStatusFilter(value as 'all' | 'dang_dung' | 'da_huy');
                      setSelectedIssuedQrIds(new Set());
                    }}
                    formatOption={value => value === 'dang_dung' ? 'Đang dùng' : 'Đã hủy'}
                    searchPlaceholder="Tìm trạng thái..."
                    searchable={false}
                    compact
                    buttonClassName="h-9 text-xs font-bold"
                  />
                  <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-black text-[#ef1b2d]">
                    {selectedIssuedQrCodes.length > 0
                      ? `Đã chọn ${selectedIssuedQrCodes.length}/${printableIssuedQrCodes.length}`
                      : `${filteredIssuedQrCodes.length} mã`}
                  </span>
                  {onPrintIssuedQrCodes ? (
                    <button
                      type="button"
                      onClick={() => void handlePrintSelectedIssuedQrCodes()}
                      disabled={selectedIssuedQrCodes.length === 0 || isPrintingIssuedQrCodes}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#ef1b2d] px-3 text-xs font-black text-white transition hover:bg-[#b30d1c] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isPrintingIssuedQrCodes ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
                      {isPrintingIssuedQrCodes ? 'Đang chuẩn bị...' : 'In lại mã đã chọn'}
                    </button>
                  ) : null}
                </div>
              </div>

              {issuedQrCodesError ? (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">
                  {issuedQrCodesError}
                </p>
              ) : null}

              <TableShell minWidthClassName="min-w-[980px]" maxHeightClassName="max-h-[58vh]">
                <TableHead>
                  <TableHeadCell align="center" className="w-12">
                    <input
                      type="checkbox"
                      checked={allIssuedQrCodesSelected}
                      onChange={toggleAllIssuedQrCodes}
                      disabled={printableIssuedQrCodes.length === 0}
                      aria-label="Chọn tất cả QR đã cấp"
                      className="h-4 w-4 cursor-pointer accent-[#ef1b2d] disabled:cursor-not-allowed"
                    />
                  </TableHeadCell>
                  <TableHeadCell>STT</TableHeadCell>
                  <TableHeadCell>Mã QR đầy đủ</TableHeadCell>
                  <TableHeadCell>Trạng thái</TableHeadCell>
                  <TableHeadCell>Kho</TableHeadCell>
                  <TableHeadCell align="center">Số lần in</TableHeadCell>
                  <TableHeadCell>Ngày in gần nhất</TableHeadCell>
                  <TableHeadCell>Ngày cấp</TableHeadCell>
                </TableHead>
                <TableBody>
                  {filteredIssuedQrCodes.map((code, index) => (
                    <TableRow key={code.id || code.ma_qr}>
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIssuedQrIds.has(code.id)}
                          disabled={code.trang_thai === 'da_huy'}
                          onChange={() => setSelectedIssuedQrIds(previous => {
                            const next = new Set(previous);
                            if (next.has(code.id)) next.delete(code.id);
                            else next.add(code.id);
                            return next;
                          })}
                          aria-label={`Chọn in ${code.ma_qr}`}
                          className="h-4 w-4 cursor-pointer accent-[#ef1b2d] disabled:cursor-not-allowed disabled:opacity-40"
                        />
                      </td>
                      <td className="px-4 py-3 font-bold text-zinc-500">{index + 1}</td>
                      <td className="px-4 py-3 font-mono font-black text-zinc-950">{code.ma_qr}</td>
                      <td className="px-4 py-3">
                        {canEditQrCodes ? (
                          <select
                            value={code.trang_thai}
                            disabled={updatingIssuedQrId === code.id}
                            onChange={event => void handleUpdateIssuedQrStatus(code, event.target.value as 'dang_dung' | 'da_huy')}
                            className="h-8 cursor-pointer rounded-lg border border-zinc-200 bg-white px-2 text-xs font-bold text-zinc-700 outline-none transition focus:border-[#ef1b2d] disabled:cursor-not-allowed disabled:opacity-50"
                            aria-label={`Đổi trạng thái ${code.ma_qr}`}
                          >
                            <option value="dang_dung">Đang dùng</option>
                            <option value="da_huy">Đã hủy</option>
                          </select>
                        ) : (
                          <StatusBadge label={code.trang_thai === 'dang_dung' ? 'Đang dùng' : code.trang_thai === 'da_huy' ? 'Đã hủy' : code.trang_thai || '-'} color={code.trang_thai === 'dang_dung' ? 'emerald' : 'rose'} />
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold text-zinc-700">{code.ten_kho || '-'}</td>
                      <td className="px-4 py-3 text-center font-bold text-zinc-700">{code.so_lan_in}</td>
                      <td className="px-4 py-3 text-xs font-semibold text-zinc-600">{code.ngay_in_gan_nhat ? new Date(code.ngay_in_gan_nhat).toLocaleString('vi-VN') : '-'}</td>
                      <td className="px-4 py-3 text-xs font-semibold text-zinc-600">{code.created_at ? new Date(code.created_at).toLocaleString('vi-VN') : '-'}</td>
                    </TableRow>
                  ))}
                  {!isLoadingIssuedQrCodes && filteredIssuedQrCodes.length === 0 ? <TableEmptyRow colSpan={8}>{issuedQrCodes.length === 0 ? 'Sản phẩm này chưa có mã QR đã cấp.' : 'Không có mã QR theo trạng thái đã chọn.'}</TableEmptyRow> : null}
                  {isLoadingIssuedQrCodes ? <TableEmptyRow colSpan={8}>Đang tải danh sách QR đã cấp...</TableEmptyRow> : null}
                </TableBody>
              </TableShell>
            </div>
          ) : tab === 'codes' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-zinc-950">Danh sách mã sản phẩm chi tiết</p>
                  <p className="mt-0.5 text-xs font-semibold text-zinc-500">
                    Mỗi mã QR là một đơn vị tồn kho; danh sách chính vẫn dùng mã gốc {product.code}.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-black text-[#ef1b2d]">
                    {selectedDetailCodes.length > 0
                      ? `Đã chọn ${selectedDetailCodes.length}/${printableDetailCodes.length}`
                      : `${detailCodes.length} mã`}
                  </span>
                  {onPrintCodes ? (
                    <button
                      type="button"
                      onClick={() => void handlePrintSelectedDetailCodes()}
                      disabled={selectedDetailCodes.length === 0 || isPrintingDetailCodes}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#ef1b2d] px-3 text-xs font-black text-white transition hover:bg-[#b30d1c] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isPrintingDetailCodes ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <QrCode className="h-4 w-4" />
                      )}
                      {isPrintingDetailCodes ? 'Đang tạo QR...' : 'In mã QR đã chọn'}
                    </button>
                  ) : null}
                </div>
              </div>

              {detailCodesError ? (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">
                  {detailCodesError}
                </p>
              ) : null}

              <TableShell minWidthClassName="min-w-[900px]" maxHeightClassName="max-h-[58vh]">
                <TableHead>
                  <TableHeadCell align="center" className="w-12">
                    <input
                      type="checkbox"
                      checked={allDetailCodesSelected}
                      onChange={toggleAllDetailCodes}
                      disabled={printableDetailCodes.length === 0}
                      aria-label="Chọn tất cả mã QR"
                      className="h-4 w-4 cursor-pointer accent-[#ef1b2d] disabled:cursor-not-allowed"
                    />
                  </TableHeadCell>
                  <TableHeadCell>STT</TableHeadCell>
                  <TableHeadCell>Mã sản phẩm đầy đủ</TableHeadCell>
                  <TableHeadCell>Trạng thái</TableHeadCell>
                  <TableHeadCell>Kho</TableHeadCell>
                  <TableHeadCell>Phiếu nhập</TableHeadCell>
                  <TableHeadCell align="center">Số lần in</TableHeadCell>
                  <TableHeadCell>Ngày tạo</TableHeadCell>
                </TableHead>
                <TableBody>
                  {detailCodes.map((code, index) => (
                    <TableRow key={code.id || code.ma_sp_day_du}>
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={selectedDetailCodeIds.has(code.id)}
                          disabled={code.trang_thai === 'da_huy'}
                          onChange={() => setSelectedDetailCodeIds(previous => {
                            const next = new Set(previous);
                            if (next.has(code.id)) next.delete(code.id);
                            else next.add(code.id);
                            return next;
                          })}
                          aria-label={`Chọn in ${code.ma_sp_day_du}`}
                          className="h-4 w-4 cursor-pointer accent-[#ef1b2d] disabled:cursor-not-allowed disabled:opacity-40"
                        />
                      </td>
                      <td className="px-4 py-3 font-bold text-zinc-500">{index + 1}</td>
                      <td className="px-4 py-3 font-mono font-black text-zinc-950">{code.ma_sp_day_du}</td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          label={
                            code.trang_thai === 'trong_kho' ? 'Trong kho'
                              : code.trang_thai === 'da_xuat' ? 'Đã xuất'
                                : code.trang_thai === 'that_lac' ? 'Thất lạc'
                                  : code.trang_thai === 'da_huy' ? 'Đã hủy'
                                    : code.trang_thai || '-'
                          }
                          color={code.trang_thai === 'trong_kho' ? 'emerald' : code.trang_thai === 'da_xuat' ? 'zinc' : 'rose'}
                        />
                      </td>
                      <td className="px-4 py-3 font-semibold text-zinc-700">{code.ten_kho || '-'}</td>
                      <td className="px-4 py-3 font-mono text-xs font-bold text-zinc-700">{code.ma_phieu_nhap || '-'}</td>
                      <td className="px-4 py-3 text-center font-bold text-zinc-700">{code.so_lan_in}</td>
                      <td className="px-4 py-3 text-xs font-semibold text-zinc-600">
                        {code.created_at ? new Date(code.created_at).toLocaleString('vi-VN') : '-'}
                      </td>
                    </TableRow>
                  ))}
                  {!isLoadingDetailCodes && detailCodes.length === 0 ? (
                    <TableEmptyRow colSpan={8}>Sản phẩm này chưa có mã QR chi tiết được lưu.</TableEmptyRow>
                  ) : null}
                  {isLoadingDetailCodes ? (
                    <TableEmptyRow colSpan={8}>Đang tải danh sách mã chi tiết...</TableEmptyRow>
                  ) : null}
                </TableBody>
              </TableShell>
            </div>
          ) : tab === 'components' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-zinc-950">Bảng thành phần NVL</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canEditComponents ? (
                    <>
                      <button
                        type="button"
                        onClick={handleDownloadComponentsTemplate}
                        className="flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-extrabold text-zinc-700 transition hover:bg-zinc-50"
                      >
                        <Download className="h-4 w-4" />
                        Tải mẫu Excel
                      </button>
                      <button
                        type="button"
                        onClick={() => componentsFileInputRef.current?.click()}
                        disabled={isSaving || isReadingComponentsExcel}
                        className="flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-extrabold text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isReadingComponentsExcel ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Upload className="h-4 w-4" />
                        )}
                        {isReadingComponentsExcel ? 'Đang đọc...' : 'Tải Excel lên'}
                      </button>
                      <input
                        ref={componentsFileInputRef}
                        type="file"
                        accept=".xlsx,.xls"
                        className="hidden"
                        onChange={event => handleComponentsExcelChange(event.target.files?.[0])}
                      />
                      <button
                        type="button"
                        onClick={openAddForm}
                        className="flex h-9 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-3 text-xs font-extrabold text-white transition hover:bg-[#b30d1c]"
                      >
                        <Plus className="h-4 w-4" />
                        Thêm
                      </button>
                    </>
                  ) : null}
                </div>
              </div>

              {(componentsExcelError || componentsExcelMessage) && (
                <p
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                    componentsExcelError
                      ? 'border-rose-200 bg-rose-50 text-rose-700'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {componentsExcelError || componentsExcelMessage}
                </p>
              )}

              <TableShell minWidthClassName="min-w-[900px]" maxHeightClassName="">
                <TableHead>
                  <TableHeadCell>STT</TableHeadCell>
                  <TableHeadCell>Mã NPL</TableHeadCell>
                  <TableHeadCell>Tên NVL</TableHeadCell>
                  <TableHeadCell>Định lượng</TableHeadCell>
                  <TableHeadCell>Trọng lượng</TableHeadCell>
                  <TableHeadCell align="center">Hành động</TableHeadCell>
                </TableHead>
                <TableBody>
                  {items.map((item, index) => (
                    <React.Fragment key={`${item.code}-${index}`}>
                      <TableRow>
                        <td className="px-4 py-3 font-bold text-zinc-600">{index + 1}</td>
                        <td className="px-4 py-3 font-black text-zinc-950"><NvlGroupCode code={item.code} name={item.name} /></td>
                        <td className="px-4 py-3 font-semibold text-zinc-800">{item.name || '-'}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex max-w-full rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-black text-amber-800">
                            {formatDinhLuong(item)}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-bold text-emerald-700">
                          {formatTrongLuong(item)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => setDetailItem(item)}
                              title="Xem"
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition hover:bg-zinc-50"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            {canEditComponents ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditForm(index)}
                                  title="Sửa"
                                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-[#ef1b2d] transition hover:bg-red-50"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteItem(index)}
                                  disabled={isSaving}
                                  title="Xóa"
                                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </TableRow>
                    </React.Fragment>
                  ))}
                  {items.length === 0 && (
                    <TableEmptyRow colSpan={6}>Chưa khai báo thành phần NVL.</TableEmptyRow>
                  )}
                </TableBody>
              </TableShell>
            </div>
          ) : tab === 'kiem-kho' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-zinc-950">Chi tiết kiểm kho — tồn đầu kỳ</p>
                  <p className="mt-0.5 text-xs font-semibold text-zinc-500">
                    Mã SP {product.code}
                    {stockFromKiem.dot ? ` · đợt ${stockFromKiem.dot}` : ''}
                    {stockFromKiem.confirmed ? ' · đã chốt' : stockFromKiem.opening !== null ? ' · chưa chốt' : ''}
                    {stockFromKiem.chotAt
                      ? ` · ${new Date(stockFromKiem.chotAt).toLocaleString('vi-VN')}`
                      : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-black text-sky-900">
                    Tồn đầu: {formatStockCell(openingStockNum)}
                    {product.unit && product.unit !== '-' ? ` ${product.unit}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTab('info')}
                    className="text-xs font-bold text-sky-700 underline decoration-dotted underline-offset-2 hover:text-sky-900"
                  >
                    ← Tồn kho
                  </button>
                </div>
              </div>

              {kiemKhoError ? (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">
                  {kiemKhoError}
                </p>
              ) : null}

              <TableShell minWidthClassName="min-w-[980px]" maxHeightClassName="max-h-[58vh]">
                <TableHead>
                  <TableHeadCell className="whitespace-nowrap">STT</TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">Đợt KK</TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">Kho</TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">Mã SP quét</TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">Mã gốc</TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">Tên SP</TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">Loại</TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">Ngày giờ kiểm</TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">Người kiểm</TableHeadCell>
                </TableHead>
                <TableBody>
                  {kiemKhoRows.map((row, index) => (
                    <TableRow key={row.id || `${row.ma_sp}-${index}`}>
                      <td className="whitespace-nowrap px-4 py-3 font-bold text-zinc-600">{index + 1}</td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-zinc-800">
                        {row.dot_kiem_kho || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-zinc-700">
                        {row.ten_kho || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-zinc-900">
                        {row.ma_sp || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-zinc-800">
                        {row.ma_nvl || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-zinc-700">{row.ten_sp || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-zinc-600">{row.loai_sp || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-zinc-600">
                        {row.ngay_gio_kiem_kho
                          ? new Date(row.ngay_gio_kiem_kho).toLocaleString('vi-VN')
                          : '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-zinc-700">{row.nguoi_kiem_kho || '—'}</td>
                    </TableRow>
                  ))}
                  {isLoadingKiemKho ? (
                    <TableEmptyRow colSpan={9}>Đang tải dữ liệu kiểm kho…</TableEmptyRow>
                  ) : null}
                  {!isLoadingKiemKho && kiemKhoRows.length === 0 ? (
                    <TableEmptyRow colSpan={9}>
                      Chưa có dòng kiểm kho cho mã SP này. Tồn đầu lấy từ Bảng tổng hợp kiểm kho khi có đợt chốt.
                    </TableEmptyRow>
                  ) : null}
                </TableBody>
              </TableShell>
            </div>
          ) : tab === 'nhap-kho' || tab === 'xuat-kho' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-zinc-950">
                    {tab === 'xuat-kho' ? 'Nhật ký xuất kho' : 'Nhật ký nhập kho'}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-zinc-500">
                    Theo mã SP {product.code} · bảng phieu_xuat_nhap_kho
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-black text-sky-800">
                    {warehouseSlipRows.length} dòng · Tổng SL{' '}
                    {formatStockCell(tab === 'nhap-kho' ? inboundNum : outboundNum)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTab('info')}
                    className="text-xs font-bold text-sky-700 underline decoration-dotted underline-offset-2 hover:text-sky-900"
                  >
                    ← Tồn kho
                  </button>
                </div>
              </div>

              {warehouseSlipError ? (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">
                  {warehouseSlipError}
                </p>
              ) : null}

              <TableShell minWidthClassName="min-w-[1100px]" maxHeightClassName="max-h-[58vh]">
                <TableHead>
                  <TableHeadCell className="whitespace-nowrap">STT</TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">Ngày</TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">Mã phiếu</TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">Kho</TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">Ca</TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">Máy</TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">Mã SP dòng</TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap text-right">SL</TableHeadCell>
                  {tab === 'xuat-kho' ? (
                    <TableHeadCell className="whitespace-nowrap text-right">SL CT</TableHeadCell>
                  ) : null}
                  <TableHeadCell className="whitespace-nowrap">ĐVT</TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">Người lập</TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">Lý do / Ghi chú</TableHeadCell>
                  {canDeleteWarehouseSlip ? (
                    <TableHeadCell className="whitespace-nowrap text-center">Thao tác</TableHeadCell>
                  ) : null}
                </TableHead>
                <TableBody>
                  {warehouseSlipRows.map((row, index) => (
                    <TableRow key={row.id || `${row.ma_phieu}-${index}`}>
                      <td className="whitespace-nowrap px-4 py-3 font-bold text-zinc-600">{index + 1}</td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-zinc-800">
                        {row.ngay_phieu || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono font-black text-zinc-950">
                        {row.ma_phieu || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-zinc-700">
                        {row.ten_kho || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-zinc-700">{row.ca || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-zinc-700">{row.may || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-zinc-800">
                        {row.ma_sp || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-black text-zinc-950">
                        {formatNplDecimal(row.so_luong)}
                      </td>
                      {tab === 'xuat-kho' ? (
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-bold text-zinc-700">
                          {row.so_luong_chung_tu === null ? '—' : formatNplDecimal(row.so_luong_chung_tu)}
                        </td>
                      ) : null}
                      <td className="whitespace-nowrap px-4 py-3 text-zinc-700">{row.don_vi}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-zinc-700">{row.nguoi_lap || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-zinc-600">
                        {[row.ly_do, row.ghi_chu].filter(Boolean).join(' · ') || '—'}
                      </td>
                      {canDeleteWarehouseSlip ? (
                        <td className="whitespace-nowrap px-2 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => void handleDeleteWarehouseSlipRow(row)}
                            disabled={Boolean(deletingWarehouseSlipId)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
                            title="Xóa dòng phiếu"
                          >
                            {deletingWarehouseSlipId === row.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </td>
                      ) : null}
                    </TableRow>
                  ))}
                  {isLoadingWarehouseSlips ? (
                    <TableEmptyRow colSpan={warehouseSlipTableColSpan}>Đang tải nhật ký…</TableEmptyRow>
                  ) : null}
                  {!isLoadingWarehouseSlips && warehouseSlipRows.length === 0 ? (
                    <TableEmptyRow colSpan={warehouseSlipTableColSpan}>
                      {tab === 'xuat-kho'
                        ? 'Chưa có phiếu xuất kho cho sản phẩm này.'
                        : 'Chưa có phiếu nhập kho cho sản phẩm này.'}
                    </TableEmptyRow>
                  ) : null}
                </TableBody>
              </TableShell>
            </div>
          ) : null}
        </div>
      </div>

      {detailItem && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-zinc-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="w-full max-w-md overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">Chi tiết thành phần</h3>
                <p className="mt-0.5 text-xs font-semibold text-zinc-500"><NvlGroupCode code={detailItem.code} name={detailItem.name} /></p>
              </div>
              <BackButton onClick={() => setDetailItem(null)} />
            </div>
            <div className="grid grid-cols-2 gap-3 p-4">
              {[
                ['Mã NPL', nvlGroupCodeOf('', detailItem.code, detailItem.name) || '—'],
                ['Tên NVL', detailItem.name || '-'],
                ['Định lượng', formatDinhLuong(detailItem)],
                ['Trọng lượng', formatTrongLuong(detailItem)],
                ['Sản phẩm', product.code]
              ].map(([label, value]) => (
                <div
                  key={label}
                  className={`rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5 ${label === 'Định lượng' ? 'col-span-2' : ''}`}
                >
                  <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">{label}</p>
                  <p className="mt-1 font-bold text-zinc-900">{value}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {formMode && (
        <ProductNplItemFormModal
          mode={formMode}
          initialItem={formMode === 'edit' && formIndex !== null ? items[formIndex] : undefined}
          materialOptions={materialOptions}
          isLoadingMaterials={isLoadingMaterials}
          isSaving={isSaving}
          existingItems={items.filter((_, index) => formMode !== 'edit' || index !== formIndex)}
          onClose={() => {
            setFormMode(null);
            setFormIndex(null);
          }}
          onSave={handleSaveItem}
        />
      )}
    </div>
  );
}

const GOODS_WAREHOUSE_NAME = 'Kho hàng hóa';

function resolveGoodsWarehouseName(warehouseOptions: string[]) {
  const target = normalizeWarehouseName(GOODS_WAREHOUSE_NAME);
  return warehouseOptions.find(name => normalizeWarehouseName(name) === target) || GOODS_WAREHOUSE_NAME;
}

export function normalizeProducts(data: unknown): ProductRow[] {
  const products = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { products?: unknown }).products)
      ? (data as { products: unknown[] }).products
      : [];
  if (!Array.isArray(products)) return [];

  return products
    .map((item): ProductRow | null => {
      if (!item || typeof item !== 'object') return null;
      const record = item as Record<string, unknown>;
      const code = String(record.ma_sp ?? record.ma_san_pham ?? record.productCode ?? record.code ?? '').trim();
      const name = String(record.ten_sp ?? record.ten_san_pham ?? record.productName ?? record.name ?? '').trim();
      if (!code && !name) return null;
      const productionName = normalizeProductionNormSeparators(String(record.ten_san_xuat ?? record.productionName ?? '').trim());
      const storedHangPhe = String(record.hang_phe ?? '').trim();
      const hangPhe = resolveDacHangPhe(productionName, storedHangPhe) || storedHangPhe;

      return {
        id: String(record.id ?? '').trim() || code || name,
        code,
        newCode: String(record.ma_sp_moi ?? '').trim(),
        amisCode: String(record.ma_amis ?? '').trim(),
        amisOldCode: String(record.ma_amis_cu ?? '').trim(),
        name,
        productNote: String(record.ghi_chu_san_pham ?? '').trim(),
        productionName,
        tenGoc: String(record.ten_goc ?? '').trim(),
        mau: String(record.mau ?? '').trim(),
        np: String(record.np ?? '').trim(),
        tcmn: String(record.tcmn ?? '').trim(),
        giaRe: String(record.gia_re ?? '').trim(),
        off: String(record.off ?? '').trim(),
        doLi: String(record.do_li ?? '').trim(),
        doLiDm: String(record.do_li_dm ?? '').trim(),
        dinhMucKg: String(record.dinh_muc_kg ?? '').trim(),
        doDaiTamTieuChuan: String(record.do_dai_tam_tieu_chuan ?? '').trim(),
        zem: String(record.zem ?? '').trim(),
        soSong: String(record.so_song ?? '').trim(),
        tcmb: record.tcmb === true || record.tcmb === 'true' || record.tcmb === 'TCMB' || record.tcmb === 1,
        // `do_day_m` is accepted only for legacy API payloads; the DB column is `kho_rong`.
        doDayM: String(record.kho_rong ?? record.do_day_m ?? '').trim(),
        doDaiM: String(record.do_dai_m ?? '').trim(),
        mang: String(record.mang ?? '').trim(),
        hangPhe,

        tem: String(record.tem ?? '').trim() || undefined,
        mauTem: String(record.mau_tem ?? '').trim() || undefined,
        nature: String(record.tinh_chat ?? '').trim() || 'Chưa phân loại',
        group: String(record.nhom_vthh ?? '').trim() || 'Chưa nhóm',
        unit: String(record.don_vi ?? '').trim() || '-',
        warehouse: String(record.ten_kho ?? '').trim(),
        totalWeight: formatCell(record.tong_trong_luong),
        wastePercent: formatCell(record.ty_le_hao_hut),
        rollWidth: formatCell(record.kho_cuon),
        rollLength: formatCell(record.chieu_dai_cuon),
        coreWeight: formatCell(record.trong_luong_loi),
        bagWeight: formatCell(record.trong_luong_tui),
        plasticWeight: formatCell(record.trong_luong_nhua),
        openingStock:
          record.ton_dau_ky === null || record.ton_dau_ky === undefined ? '-' : String(record.ton_dau_ky),
        inbound: formatCell(record.nhap_trong_ky),
        outbound: formatCell(record.xuat_trong_ky),
        stock: record.ton_cuoi_ky != null ? String(record.ton_cuoi_ky) : record.sl_ton == null ? '-' : String(record.sl_ton),
        minStock:
          record.so_luong_ton_toi_thieu === null || record.so_luong_ton_toi_thieu === undefined
            ? '-'
            : String(record.so_luong_ton_toi_thieu),
        origin: String(record.nguon_goc ?? '').trim() || '-',
        description: String(record.mo_ta ?? '').trim(),
        nplItems: parseProductNplItems(
          record.npl_phan_tram ??
          record.nplPhanTram ??
          record.nplItems ??
          record.thanh_phan ??
          record.dinh_muc
        )
      };
    })
    .filter((product): product is ProductRow => Boolean(product));
}

export type ProductFormState = {
  code: string;
  newCode: string;
  amisCode: string;
  amisOldCode: string;
  name: string;
  productionName: string;
  productionNameOverride?: string;
  tenGoc: string;
  mau: string;
  np: boolean;
  tcmn: boolean;
  giaRe: boolean;
  off: boolean;
  doLi: string;
  doLiDm: string;
  /** `(đm n kg)` — định mức kg (tách khỏi `doLiDm`). */
  dinhMucKg: string;
  /** Mét dài tấm tiêu chuẩn của ĐM kg (Sóng), vd `6m`. */
  doDaiTamTieuChuan: string;
  /** `6ZEM`, `8ZEM` — nối sau sóng (Sóng) / sau màu (Đặc). */
  zem: string;
  /** Số sóng (`11` của `11 SÓNG`). */
  soSong: string;
  /** Tiêu chuẩn miền bắc — checkbox, ghép chữ `TCMB` sau màng. */
  tcmb: boolean;
  doDayM: string;
  doDaiM: string;
  mang: string;
  hangPhe: string;
  /** Tên ghép sửa tay (trống = tự động ghép từ thông số). Sửa ô này đổi luôn Tên sản xuất. */
  nature: string;
  group: string;
  unit: string;
  warehouse: string;
  totalWeight: string;
  wastePercent: string;
  rollWidth: string;
  rollLength: string;
  coreWeight: string;
  bagWeight: string;
  plasticWeight: string;
  openingStock: string;
  inbound: string;
  outbound: string;
  stock: string;
  minStock: string;
  origin: string;
  description: string;
  conversions: ProductConversionForm[];
};

export type ProductConversionForm = {
  khoTamRongM: string;
  khoTamDaiM: string;
  khoCuonRongM: string;
  khoCuonDaiM: string;
  dienTichM2: string;
  trongLuongKgMDai: string;
  trongLuongKgM2: string;
  trongLuongKgTam: string;
  trongLuongKgCuon: string;
  /** kg/Cây — chỉ dùng khi ĐVT là Cây. */
  trongLuongKgCay?: string;
};

export const PRODUCT_GROUP_RULES = {
  'TP; PX Rỗng': { units: ['Tấm'], primaryUnit: 'Tấm', wastePercent: '13' },
  'TP; PX Đặc': { units: ['Tấm', 'Cuộn'], primaryUnit: 'Tấm', wastePercent: '13' },
  'TP; PX Sóng': { units: ['Tấm', 'Cuộn'], primaryUnit: 'Tấm', wastePercent: '2' },
  'TP; PX Nẹp': { units: ['Cây'], primaryUnit: 'Cây', wastePercent: '' },
  'HH': { units: [], primaryUnit: '', wastePercent: '' },
  'TP; NVL': { units: [], primaryUnit: '', wastePercent: '' },
  'NVL': { units: [], primaryUnit: '', wastePercent: '' },
  'Khác': { units: [], primaryUnit: '', wastePercent: '' }
} as const;

type ProductGroup = keyof typeof PRODUCT_GROUP_RULES;
const PRODUCT_GROUPS = Object.keys(PRODUCT_GROUP_RULES) as ProductGroup[];

/** Tỷ lệ hàng hỏng (%) mặc định theo nhóm VTHH. */
export function defaultProductWastePercent(group: string): string {
  return PRODUCT_GROUP_RULES[group as ProductGroup]?.wastePercent || '';
}
export function autoCalculateProductConversion(
  rawForm: ProductConversionForm,
  changedKey?: keyof ProductConversionForm,
  unit?: string
): ProductConversionForm {
  const parseNum = (val: unknown) => {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(String(val).trim().replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const updated = { ...rawForm };

  const formulaInput = () => ({
    sheetWidthM: parseNum(updated.khoTamRongM),
    sheetLengthM: parseNum(updated.khoTamDaiM),
    rollWidthM: parseNum(updated.khoCuonRongM),
    rollLengthM: parseNum(updated.khoCuonDaiM),
    areaM2: parseNum(updated.dienTichM2),
    kgPerLinearM: parseNum(updated.trongLuongKgMDai),
    kgPerM2: parseNum(updated.trongLuongKgM2)
  });

  const areaDependencyChanged = changedKey === 'khoTamRongM' || changedKey === 'khoTamDaiM'
    || changedKey === 'khoCuonRongM' || changedKey === 'khoCuonDaiM';
  if (changedKey !== 'dienTichM2' && (areaDependencyChanged || !updated.dienTichM2.trim())) {
    const area = resolveProductConversionArea(formulaInput(), unit);
    updated.dienTichM2 = area === null ? '' : String(area);
  }

  const input = formulaInput();
  const rollArea = input.rollLengthM && (input.rollWidthM || input.sheetWidthM)
    ? input.rollLengthM * (input.rollWidthM || input.sheetWidthM)!
    : null;
  const formulas = calculateProductConversionFormulas({
    ...input,
    areaM2: changedKey === 'dienTichM2' || unit?.toLocaleLowerCase('vi') === 'cuộn'
      ? input.areaM2
      : rollArea ?? (unit ? null : input.areaM2)
  });
  const kgPerLinearDependencyChanged = changedKey === 'khoTamRongM' || changedKey === 'trongLuongKgM2';
  if (
    changedKey !== 'trongLuongKgMDai'
    && formulas.kgPerLinearM !== null
    && (kgPerLinearDependencyChanged || !updated.trongLuongKgMDai.trim())
  ) {
    updated.trongLuongKgMDai = String(formulas.kgPerLinearM);
  }

  // Trọng lượng (kg/Tấm) và (kg/Cuộn) tự động tính lại khi đổi khổ/trọng lượng
  // nguồn. Nhập tay vẫn được khi chưa đủ dữ liệu; khi đủ dữ liệu thì công
  // thức ghi đè để không còn số cũ (vd Khổ tấm dài=1 + kg/1m dài=1 → kg/Tấm=1).
  const TAM_DEPS: Array<keyof ProductConversionForm> = [
    'khoTamRongM', 'khoTamDaiM', 'khoCuonRongM', 'trongLuongKgMDai', 'trongLuongKgM2'
  ];
  const CUON_DEPS: Array<keyof ProductConversionForm> = [
    'khoTamRongM', 'khoCuonRongM', 'khoCuonDaiM', 'dienTichM2', 'trongLuongKgMDai', 'trongLuongKgM2'
  ];
  const applyCalculatedWeight = (
    key: 'trongLuongKgTam' | 'trongLuongKgCay' | 'trongLuongKgCuon',
    value: number | null
  ) => {
    if (changedKey === key) return;
    if (value !== null) {
      updated[key] = String(value);
      return;
    }
    const deps = key === 'trongLuongKgCuon' ? CUON_DEPS : TAM_DEPS;
    if (changedKey && deps.includes(changedKey)) updated[key] = '';
  };

  applyCalculatedWeight(isBarUnit(unit) ? 'trongLuongKgCay' : 'trongLuongKgTam', formulas.kgPerSheet);
  applyCalculatedWeight('trongLuongKgCuon', formulas.kgPerRoll);

  return updated;
}

const emptyConversion = (): ProductConversionForm => ({ khoTamRongM: '', khoTamDaiM: '', khoCuonRongM: '', khoCuonDaiM: '', dienTichM2: '', trongLuongKgMDai: '', trongLuongKgM2: '', trongLuongKgTam: '', trongLuongKgCuon: '', trongLuongKgCay: '' });
const conversionToForm = (item: ProductConversionFactors, unit = ''): ProductConversionForm => {
  const isBar = isBarUnit(unit);
  // Giữ nguyên số đã lưu khi mở form — chỉ tự tính lại khi người dùng sửa ô nguồn.
  return {
    khoTamRongM: String(item.khoTamRongM ?? ''), khoTamDaiM: String(item.khoTamDaiM ?? ''),
    khoCuonRongM: String(item.khoCuonRongM ?? ''), khoCuonDaiM: String(item.khoCuonDaiM ?? ''), dienTichM2: String(item.dienTichM2 ?? ''),
    trongLuongKgMDai: String(item.trongLuongKgMDai ?? ''), trongLuongKgM2: String(item.trongLuongKgM2 ?? ''), trongLuongKgTam: isBar ? '' : String(item.trongLuongKgTam ?? ''),
    trongLuongKgCuon: String(item.trongLuongKgCuon ?? ''),
    trongLuongKgCay: String((isBar ? barWeightKg(item) : item.trongLuongKgCay) ?? '')
  };
};

export function productCellToInput(value: string) {
  return value === '-' ? '' : value;
}

export function normalizeUnitForForm(unit: string): string {
  if (!unit) return '';
  const normalized = unit.trim().toLowerCase();
  if (normalized === 'm' || normalized === 'm dài' || normalized === 'm dai' || normalized === 'mét' || normalized === 'met') {
    return 'm';
  }
  if (normalized === 'm2' || normalized === 'm²' || normalized === 'mét vuông' || normalized === 'met vuong') {
    return 'm2';
  }
  if (normalized === 'tấm' || normalized === 'tam') {
    return 'Tấm';
  }
  if (normalized === 'cuộn' || normalized === 'cuon') {
    return 'Cuộn';
  }
  return unit; // Trả về giá trị gốc nếu không khớp
}

export function productToForm(product: ProductRow, conversions: ProductConversionFactors[] = []): ProductFormState {
  const identity = splitProductionIdentity(product.tenGoc || product.productionName || '');
  const nameIdentity = splitProductionIdentity(product.productionName || '');
  const storedMau = productCellToInput(product.mau || '');
  let hangPhe = productCellToInput(product.hangPhe);
  const hangPheIsGiaRe = /giá\s*rẻ/iu.test(hangPhe);
  if (hangPheIsGiaRe) hangPhe = '';
  if (!hangPhe) {
    if (/^OFF$/iu.test(product.off || '') || identity.off === 'OFF' || nameIdentity.off === 'OFF') hangPhe = 'hàng chạy 100% NS Off';
    else if (/^NP$/iu.test(product.np || '') || identity.np === 'NP' || nameIdentity.np === 'NP') hangPhe = 'hàng nguyên phế';
  }
  const grade = deriveNpOffFromHangPhe(hangPhe);
  return {
    code: productCellToInput(product.code),
    newCode: productCellToInput(product.newCode),
    amisCode: productCellToInput(product.amisCode),
    amisOldCode: productCellToInput(product.amisOldCode || ''),
    name: productCellToInput(product.name),
    productionName: productCellToInput(product.productionName),
    tenGoc: storedMau ? productCellToInput(product.tenGoc) : (identity.tenGoc || productCellToInput(product.tenGoc)),
    mau: storedMau || identity.mau,
    np: grade.np,
    tcmn: /tcmn/iu.test(product.tcmn || '') || (!product.tcmn && identity.tcmn === 'TCMN'),
    giaRe:
      hangPheIsGiaRe ||
      /giá\s*rẻ/iu.test(product.giaRe || '') ||
      (!product.giaRe && identity.giaRe === 'Giá rẻ'),
    off: grade.off,
    doLi: productCellToInput(product.doLi),
    doLiDm: productCellToInput(product.doLiDm),
    dinhMucKg: productCellToInput(product.dinhMucKg),
    doDaiTamTieuChuan: productCellToInput(product.doDaiTamTieuChuan),
    zem: productCellToInput(product.zem),
    soSong: productCellToInput(product.soSong),
    tcmb: Boolean(product.tcmb),
    doDayM: productCellToInput(product.doDayM),
    doDaiM: productCellToInput(product.doDaiM),
    mang: productCellToInput(product.mang),
    hangPhe,
    nature: productCellToInput(product.nature),
    group: productCellToInput(product.group),
    unit: normalizeUnitForForm(product.unit),
    warehouse: productCellToInput(product.warehouse),
    totalWeight: productCellToInput(product.totalWeight),
    wastePercent: productCellToInput(product.wastePercent),
    rollWidth: productCellToInput(product.rollWidth),
    rollLength: productCellToInput(product.rollLength),
    coreWeight: productCellToInput(product.coreWeight),
    bagWeight: productCellToInput(product.bagWeight),
    plasticWeight: productCellToInput(product.plasticWeight),
    openingStock: productCellToInput(product.openingStock),
    inbound: productCellToInput(product.inbound),
    outbound: productCellToInput(product.outbound),
    stock: productCellToInput(product.stock),
    minStock: productCellToInput(product.minStock),
    origin: productCellToInput(product.origin),
    description: productCellToInput(product.description),
    conversions: conversions.length > 0 ? conversions.map(item => conversionToForm(item, product.unit)) : [emptyConversion()]
  };
}

export function emptyProductForm(): ProductFormState {
  return {
    code: '',
    newCode: '',
    amisCode: '',
    amisOldCode: '',
    name: '',
    productionName: '',
    tenGoc: '',
    mau: '',
    np: false,
    tcmn: false,
    giaRe: false,
    off: false,
    doLi: '',
    doLiDm: '',
    dinhMucKg: '',
    doDaiTamTieuChuan: '',
    zem: '',
    soSong: '',
    tcmb: false,
    doDayM: '',
    doDaiM: '',
    mang: '',
    hangPhe: '',
    nature: '',
    group: '',
    unit: '',
    warehouse: '',
    totalWeight: '',
    wastePercent: '',
    rollWidth: '',
    rollLength: '',
    coreWeight: '',
    bagWeight: '',
    plasticWeight: '',
    openingStock: '',
    inbound: '',
    outbound: '',
    stock: '',
    minStock: '',
    origin: '',
    description: '',
    conversions: [emptyConversion()]
  };
}

/** NP / OFF suy từ Hàng phế — không còn checkbox riêng trên form. */
export function deriveNpOffFromHangPhe(hangPhe: string): { np: boolean; off: boolean } {
  const phe = String(hangPhe || '').trim();
  const off = /NS\s*Off|^OFF$/iu.test(phe);
  const np = !off && /nguyên\s*phế|100%\s*phế|chạy\s+100%\s*phế/iu.test(phe);
  return { np, off };
}

/**
 * Chuỗi `ten_san_xuat` ghép từ từng cột: màu, hàng phế (NP/OFF), giá rẻ, TCMN, độ li, khổ, mét dài.
 * `Trắng` và `trắng sữa` giữ đúng chữ đã nhập.
 */
export function composeProductFormProductionName(form: ProductFormState): string {
  // Ô "ĐM (đm li)" gõ nhầm `(đm n kg)` → tự route sang đm kg, không ghép trùng.
  // Số trần `2.7` (từ đơn) chuẩn hóa thành `(đm 2.7 li)` — tránh mất ngoặc khi tick TCMB.
  const rawDoLiDm = form.doLiDm.trim();
  const doLiDmFromBox = /\bkg\b/iu.test(rawDoLiDm) ? '' : normalizeDoLiDm(rawDoLiDm, 'li');
  const pxGroup = classifyProductPxGroup(form.group);
  const dinhMucKg = pxGroup === 'dac' || pxGroup === 'rong'
    ? ''
    : (
      form.dinhMucKg.trim() ||
      (/\bkg\b/iu.test(rawDoLiDm) ? normalizeDinhMucKg(rawDoLiDm) : '')
    );
  const doLiDm =
    doLiDmFromBox ||
    calculateDoLiDm(form.doLi, form.group) ||
    '';
  const hangPhe = form.hangPhe.trim();
  const { np, off } = deriveNpOffFromHangPhe(hangPhe);
  const parts = {
    tenGoc: form.tenGoc.trim(),
    doLi: form.doLi.trim(),
    doLiDm,
    dinhMucKg,
    doDaiTamTieuChuan: form.doDaiTamTieuChuan.trim(),
    songPhang: /sóng\s+phẳng/iu.test([form.tenGoc, form.productionName, form.name, form.amisCode].join(' ')),
    zem: form.zem.trim(),
    soSong: form.soSong.trim(),
    tcmb: form.tcmb ? 'TCMB' : '',
    doDayM: form.doDayM.trim(),
    doDaiM: form.doDaiM.trim(),
    mang: form.mang.trim(),
    hangPhe
  };
  // ten_goc chỉ giữ phần gốc — bỏ segment thuộc field (kể cả mét/li cũ còn dính) rồi ghép lại.
  const tenGoc = splitProductionIdentity(stripParsedSegmentsFromTenGoc(parts.tenGoc, parts)).tenGoc;
  return composeProductionDisplayName({
    ...parts,
    tenGoc,
    mau: form.mau.trim(),
    np: np ? 'NP' : '',
    tcmn: form.tcmn ? 'TCMN' : '',
    giaRe: form.giaRe ? 'Giá rẻ' : '',
    off: off ? 'OFF' : ''
  }, form.group.trim());
}

export function productFormToPayload(
  form: ProductFormState,
  options?: { includeProduction?: boolean }
) {
  const includeProduction = options?.includeProduction !== false;
  const base = {
    code: includeProduction ? form.amisCode.trim() || form.code.trim() : form.code.trim(),
    newCode: form.newCode.trim(),
    amisCode: form.amisCode.trim(),
    amisOldCode: form.amisOldCode.trim(),
    name: form.name.trim(),
    nature: form.nature.trim(),
    group: form.group.trim(),
    unit: form.unit.trim(),
    // Không lưu cột đã DROP: nguon_goc / tinh_chat / ten_kho / nhap-xuat / sl_ton / trọng lượng cuộn…
    openingStock: form.openingStock.trim(),
    minStock: form.minStock.trim(),
    description: form.description.trim()
  };
  if (!includeProduction) return base;

  // Ô "ĐM (đm li)" gõ nhầm `(đm n kg)` → tự route sang `dinh_muc_kg`.
  const rawDoLiDm = form.doLiDm.trim();
  const doLiDm =
    (/\bkg\b/iu.test(rawDoLiDm) ? '' : normalizeDoLiDm(rawDoLiDm, 'li')) ||
    calculateDoLiDm(form.doLi, form.group) ||
    '';
  const pxGroup = classifyProductPxGroup(form.group);
  const dinhMucKg = pxGroup === 'dac' || pxGroup === 'rong'
    ? ''
    : (
      form.dinhMucKg.trim() ||
      (/\bkg\b/iu.test(rawDoLiDm) ? normalizeDinhMucKg(rawDoLiDm) : '')
    );
  const doDaiTamTieuChuan = pxGroup === 'dac' || pxGroup === 'rong'
    ? ''
    : form.doDaiTamTieuChuan.trim();
  // Canonical: ten_san_xuat = chuỗi đã ghép từ thông số (NP/OFF suy từ hang_phe).
  const composed = composeProductFormProductionName(form);
  const { np, off } = deriveNpOffFromHangPhe(form.hangPhe);
  return {
    ...base,
    code: form.amisCode.trim() || form.code.trim(),
    productionName: form.productionNameOverride?.trim() || composed || form.productionName.trim(),
    tenGoc: form.tenGoc.trim(),
    mau: form.mau.trim(),
    np: np ? 'NP' : '',
    tcmn: form.tcmn ? 'TCMN' : '',
    giaRe: form.giaRe ? 'Giá rẻ' : '',
    off: off ? 'OFF' : '',
    doLi: form.doLi.trim(),
    doLiDm,
    dinhMucKg,
    doDaiTamTieuChuan,
    zem: form.zem.trim(),
    soSong: form.soSong.trim(),
    tcmb: form.tcmb,
    doDayM: form.doDayM.trim(),
    doDaiM: form.doDaiM.trim(),
    mang: form.mang.trim(),
    hangPhe: form.hangPhe.trim(),
    wastePercent: form.wastePercent.trim().replace(',', '.'),
    conversions: form.conversions.map(item => ({
      sheetWidthM: item.khoTamRongM.trim(),
      sheetLengthM: item.khoTamDaiM.trim(),
      rollWidthM: item.khoCuonRongM.trim(),
      rollLengthM: item.khoCuonDaiM.trim(),
      areaM2: item.dienTichM2.trim(),
      kgPerLinearM: item.trongLuongKgMDai.trim(),
      kgPerM2: item.trongLuongKgM2.trim(),
      kgPerSheet: item.trongLuongKgTam.trim(),
      kgPerRoll: item.trongLuongKgCuon.trim(),
      // Chỉ SP ĐVT Cây mới ghi cột kg/Cây.
      ...(isBarUnit(form.unit) ? { kgPerBar: (item.trongLuongKgCay ?? '').trim() } : {})
    }))
  };
}

export function ProductEditModal({
  mode,
  product,
  regionScope,
  products = [],
  warehouseOptions,
  defaultWarehouse,
  enableProductionFields = false,
  productConversions = [],
  initialForm,
  sourcePicker,
  overlayClassName,
  transformProductionForm,
  calculateConversion = autoCalculateProductConversion,
  hideAmisOldCode = false,
  isReadOnly = false,
  saveLabel,
  isSaving,
  formError,
  onClose,
  onSave
}: {
  mode: 'add' | 'edit';
  product: ProductRow | null;
  regionScope?: 'mb' | 'mn';
  products?: ProductRow[];
  warehouseOptions: string[];
  defaultWarehouse?: string;
  /** Chỉ bật trên `/san-pham` (giống main). Kho hàng giữ form đơn giản. */
  enableProductionFields?: boolean;
  productConversions?: ProductConversionFactors[];
  initialForm?: ProductFormState;
  sourcePicker?: React.ReactNode;
  overlayClassName?: string;
  transformProductionForm?: (next: ProductFormState, previous: ProductFormState) => ProductFormState;
  calculateConversion?: (row: ProductConversionForm, key?: keyof ProductConversionForm, unit?: string) => ProductConversionForm;
  /** Modal thêm SP từ đơn hàng: không hiện / không bắt Mã AMIS cũ. */
  hideAmisOldCode?: boolean;
  isReadOnly?: boolean;
  saveLabel?: string;
  isSaving: boolean;
  formError: string;
  onClose: () => void;
  onSave: (form: ProductFormState) => Promise<void>;
}) {
  const productConversionForEdit =
    mode === 'edit' && product
      ? productConversions.filter(item => item.sanPhamId === product.id)
      : [];

  const [form, setForm] = useState<ProductFormState>(() =>
    initialForm ? structuredClone(initialForm) : mode === 'edit' && product
      ? productToForm(product, productConversionForEdit)
      : { ...emptyProductForm(), warehouse: defaultWarehouse || '' }
  );
  const [amisOpen, setAmisOpen] = useState(false);
  const prevDoDaiMRef = useRef('');
  const prevDoDayMRef = useRef('');
  const prevDoLiRef = useRef('');
  const prevDoLiDmRef = useRef('');
  const originalEditNameRef = useRef<{ saved: string; composed: string } | null>(null);
  const [auditLogs, setAuditLogs] = useState<
    Array<{
      id: number;
      action: string;
      actor_username?: string | null;
      actor_name?: string | null;
      changes?: Record<string, { old?: unknown; new?: unknown; label?: string }>;
      created_at?: string;
    }>
  >([]);
  const [auditWarning, setAuditWarning] = useState('');
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);

  useEffect(() => {
    const next =
      initialForm ? structuredClone(initialForm) : mode === 'edit' && product
        ? productToForm(
            product,
            productConversions.filter(item => item.sanPhamId === product.id)
          )
        : { ...emptyProductForm(), warehouse: defaultWarehouse || '' };
    originalEditNameRef.current = mode === 'edit' && next.productionName.trim()
      ? { saved: next.productionName.trim(), composed: composeProductFormProductionName(next) }
      : null;
    setForm(next);
    prevDoDaiMRef.current = next.doDaiM;
    prevDoDayMRef.current = next.doDayM;
    prevDoLiRef.current = next.doLi;
    prevDoLiDmRef.current = next.doLiDm;
    // Thêm mới: không phụ thuộc productConversions — tránh reset form khi bảng quy đổi reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- conversions chỉ seed lại khi sửa SP.
  }, [defaultWarehouse, mode, product?.id, initialForm, mode === 'edit' ? productConversions : null]);

  useEffect(() => {
    if (mode !== 'edit' || !product?.id) {
      setAuditLogs([]);
      setAuditWarning('');
      return;
    }
    const controller = new AbortController();
    setIsLoadingAudit(true);
    setAuditWarning('');
    void fetch(`/api/san-pham/${encodeURIComponent(product.id)}/audit-log?limit=30${regionScope ? `&scope=${regionScope}` : ''}`, {
      signal: controller.signal
    })
      .then(async res => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Không tải nhật ký.');
        setAuditLogs(Array.isArray(data.items) ? data.items : []);
        setAuditWarning(typeof data.warning === 'string' ? data.warning : '');
      })
      .catch(err => {
        if (err?.name === 'AbortError') return;
        setAuditLogs([]);
        setAuditWarning(err?.message || 'Không tải nhật ký.');
      })
      .finally(() => setIsLoadingAudit(false));
    return () => controller.abort();
  }, [mode, product?.id]);

  useEffect(() => {
    if (!enableProductionFields || transformProductionForm) return;
    if (prevDoDaiMRef.current === form.doDaiM) return;
    prevDoDaiMRef.current = form.doDaiM;
    const meters = parseDoDaiMLength(form.doDaiM);
    if (meters === null) return;
    const nextValue = String(meters);
    setForm(prev => {
      const conv = prev.conversions[0] || emptyConversion();
      if (conv.khoTamDaiM.trim() === nextValue) return prev;
      return {
        ...prev,
        conversions: [
          autoCalculateProductConversion({ ...conv, khoTamDaiM: nextValue }, 'khoTamDaiM', prev.unit),
          ...prev.conversions.slice(1)
        ]
      };
    });
  }, [enableProductionFields, form.doDaiM, transformProductionForm]);

  // Đổi Khổ rộng (doDayM) → đồng bộ khổ tấm/cuộn rộng và tính lại kg/Tấm, kg/Cuộn.
  useEffect(() => {
    if (!enableProductionFields || transformProductionForm) return;
    if (prevDoDayMRef.current === form.doDayM) return;
    prevDoDayMRef.current = form.doDayM;
    const meters = parseDoDaiMLength(form.doDayM);
    if (meters === null) return;
    const nextValue = String(meters);
    setForm(prev => {
      const conv = prev.conversions[0] || emptyConversion();
      const widthSame = conv.khoTamRongM.trim() === nextValue;
      const rollSame = !conv.khoCuonRongM.trim() || conv.khoCuonRongM.trim() === nextValue;
      if (widthSame && rollSame) return prev;
      return {
        ...prev,
        conversions: [
          autoCalculateProductConversion({
            ...conv,
            khoTamRongM: nextValue,
            ...(conv.khoCuonRongM.trim() ? { khoCuonRongM: nextValue } : {})
          }, 'khoTamRongM', prev.unit),
          ...prev.conversions.slice(1)
        ]
      };
    });
  }, [enableProductionFields, form.doDayM, transformProductionForm]);

  // Đổi Độ li / ĐM (đm li) → nhân hệ số TL (kg/m², kg/1m, kg/Tấm, kg/Cuộn). Hàng ZEM bỏ qua.
  useEffect(() => {
    if (!enableProductionFields || transformProductionForm) return;
    const liChanged = prevDoLiRef.current !== form.doLi;
    const dmChanged = prevDoLiDmRef.current !== form.doLiDm;
    if (!liChanged && !dmChanged) return;
    const prevLi = prevDoLiRef.current;
    const prevDm = prevDoLiDmRef.current;
    prevDoLiRef.current = form.doLi;
    prevDoLiDmRef.current = form.doLiDm;
    if (hasZemInName(form.productionName, form.name, form.amisCode)) return;
    const scale = dmChanged
      ? doLiDmWeightScale(form.doLiDm, prevDm)
      : doLiDmWeightScale(form.doLi, prevLi);
    if (scale === null || Math.abs(scale - 1) < 1e-9) return;
    setForm(prev => {
      if (!prev.conversions.length) return prev;
      const conversions = prev.conversions.map(row =>
        variantConversion(row, {
          width: prev.doDayM || undefined,
          length: prev.doDaiM || undefined,
          weightScale: scale,
          unit: prev.unit
        })
      );
      const first = conversions[0];
      const unit = prev.unit.toLocaleLowerCase('vi');
      const totalWeight = unit === 'cuộn'
        ? (first?.trongLuongKgCuon || prev.totalWeight)
        : ((isBarUnit(unit) ? first?.trongLuongKgCay : first?.trongLuongKgTam) || first?.trongLuongKgCuon || prev.totalWeight);
      return { ...prev, conversions, totalWeight };
    });
  }, [enableProductionFields, form.doLi, form.doLiDm, form.productionName, form.name, form.amisCode, transformProductionForm]);

  const seedSpecsFromName = (next: Partial<ProductFormState>, base: ProductFormState = form) => {
    const productionName = next.productionName ?? base.productionName;
    const amisCode = next.amisCode ?? base.amisCode;
    const group = next.group ?? base.group;
    const seeded = seedProductionSpecs({
      tenSanXuat: productionName,
      maAmis: amisCode,
      nhomVthh: group
    });
    let hangPhe = seeded.hangPhe || base.hangPhe;
    if (!hangPhe && seeded.off === 'OFF') hangPhe = 'hàng chạy 100% NS Off';
    else if (!hangPhe && seeded.np === 'NP') hangPhe = 'hàng nguyên phế';
    const grade = deriveNpOffFromHangPhe(hangPhe);
    return {
      ...next,
      tenGoc: seeded.tenGoc,
      mau: seeded.mau || '',
      np: grade.np,
      tcmn: seeded.tcmn === 'TCMN',
      giaRe: seeded.giaRe === 'Giá rẻ',
      off: grade.off,
      doLi: seeded.doLi,
      doLiDm: seeded.doLiDm || extractDoLiDmLi(productionName) || '',
      dinhMucKg: classifyProductPxGroup(group) === 'dac' || classifyProductPxGroup(group) === 'rong'
        ? ''
        : (seeded.dinhMucKg || normalizeDinhMucKg(extractDoLiDm(productionName) || '')),
      doDaiTamTieuChuan: classifyProductPxGroup(group) === 'dac' || classifyProductPxGroup(group) === 'rong'
        ? ''
        : resolveSongDoDaiTamTieuChuan(
          productionName,
          seeded.dinhMucKg || normalizeDinhMucKg(extractDoLiDm(productionName) || ''),
          next.doDaiTamTieuChuan ?? base.doDaiTamTieuChuan
        ),
      zem: seeded.zem,
      soSong: seeded.soSong,
      tcmb: Boolean(seeded.tcmb),
      doDayM: seeded.doDayM,
      doDaiM: seeded.doDaiM,
      mang: seeded.mang,
      hangPhe
    };
  };

  /** Đổi thông số → ten_san_xuat (= productionName) theo chuỗi canonical đã ghép. */
  const patchProductionSpecs = (patch: Partial<ProductFormState>) => {
    setForm(prev => {
      const next = { ...prev, ...patch };
      if ('hangPhe' in patch) {
        const grade = deriveNpOffFromHangPhe(next.hangPhe);
        next.np = grade.np;
        next.off = grade.off;
      }
      // Chuẩn hóa ô ĐM (đm li) khi còn số trần — giữ `(đm n li)` sau khi tick TCMB / đổi thông số.
      if ('doLiDm' in patch || next.doLiDm.trim()) {
        const raw = next.doLiDm.trim();
        if (raw && !/\bkg\b/iu.test(raw)) next.doLiDm = normalizeDoLiDm(raw, 'li') || raw;
      }
      // Giữ ten_goc sạch (không còn mét/li/đm cũ) trước khi ghép tên.
      next.tenGoc = stripParsedSegmentsFromTenGoc(next.tenGoc, {
        hangPhe: next.hangPhe,
        mang: next.mang,
        doLi: next.doLi,
        doLiDm: next.doLiDm,
        dinhMucKg: next.dinhMucKg,
        doDayM: next.doDayM,
        doDaiM: next.doDaiM
      });
      const composed = composeProductFormProductionName(next);
      if (transformProductionForm) return transformProductionForm({ ...next, productionName: composed || next.productionName }, prev);
      return {
        ...next,
        productionName: composed || next.productionName
      };
    });
  };

  const updateConversion = (index: number, key: keyof ProductConversionForm, value: string) => {
    setForm(prev => {
      const next = {
      ...prev,
      conversions: prev.conversions.map((item, itemIndex) => {
        if (itemIndex !== index) return item;
        return calculateConversion({ ...item, [key]: value }, key, prev.unit);
      })
      };
      if (transformProductionForm && (key === 'khoTamRongM' || key === 'khoTamDaiM')) {
        return transformProductionForm({ ...next, [key === 'khoTamRongM' ? 'doDayM' : 'doDaiM']: value }, prev);
      }
      return next;
    });
  };

  const applyGroup = (group: string) => {
    const rule = PRODUCT_GROUP_RULES[group as ProductGroup];
    setForm(prev => {
      const withGroup = rule
        ? {
            ...prev,
            group,
            unit: rule.primaryUnit || prev.unit,
            wastePercent: rule.wastePercent,
            conversions: [prev.conversions[0] || emptyConversion()]
          }
        : { ...prev, group };
      const seeded = seedSpecsFromName({ group }, withGroup);
      const merged = { ...withGroup, ...seeded };
      const composed = composeProductFormProductionName(merged);
      if (transformProductionForm) return transformProductionForm({ ...merged, productionName: composed || merged.productionName }, prev);
      return {
        ...merged,
        productionName: composed || merged.productionName
      };
    });
  };

  const updateCustomUnit = (unit: string) => setForm(prev => ({
    ...prev,
    unit,
    conversions: prev.conversions.map(row => calculateConversion({ ...row, dienTichM2: '' }, 'khoTamDaiM', unit))
  }));

  const composedName = composeProductFormProductionName(form);
  const originalEditName = originalEditNameRef.current;
  const displayedProductionName = transformProductionForm
    ? form.productionName
    : originalEditName && composedName === originalEditName.composed
      ? originalEditName.saved
      : composedName || form.productionName;
  const productionNameBeingCreated = form.productionNameOverride !== undefined
    ? form.productionNameOverride
    : composedName || form.productionName;
  const productionNameStructureWarnings = mode === 'add'
    ? getProductionNameStructureWarnings(productionNameBeingCreated, form.group)
    : [];

  const amisOptions = products.filter(item => item.amisCode.trim());
  const amisQuery = parseSearchQuery(form.amisCode);
  const filteredAmisOptions = amisOptions
    .filter(item => !amisQuery.tokens.length || matchSearchIndex(
      buildSearchIndex(`${item.amisCode} ${item.amisOldCode || ''} ${item.name} ${item.productionName || ''}`),
      amisQuery,
      'strict'
    ))
    .slice(0, 20);
  const selectedGroupRule = PRODUCT_GROUP_RULES[form.group as ProductGroup];
  const displayedUnit = selectedGroupRule?.units.length
    ? selectedGroupRule.units.join(', ')
    : form.unit;

  const warehouseFields: Array<{
    key: Exclude<
      { [K in keyof ProductFormState]: ProductFormState[K] extends string ? K : never }[keyof ProductFormState],
      'conversions'
    >;
    label: string;
    required?: boolean;
    span?: boolean;
  }> = [
    { key: 'code', label: 'Mã SP', required: true },
    { key: 'amisCode', label: 'Mã AMIS' },
    { key: 'amisOldCode', label: 'Mã AMIS cũ (truy vết)' },
    { key: 'newCode', label: 'Mã mới' },
    { key: 'name', label: 'Tên sản phẩm', required: true },
    { key: 'nature', label: 'Tính chất' },
    { key: 'group', label: 'Nhóm VTHH' },
    { key: 'unit', label: 'Đơn vị tính' },
    { key: 'warehouse', label: 'Kho lưu trữ', required: true },
    { key: 'description', label: 'Mô tả', span: true }
  ];

  const handleSave = async () => {
    const productionName = form.productionNameOverride?.trim() || displayedProductionName;
    await onSave({ ...form, productionName, productionNameOverride: productionName });
  };

  return (
    <div className={overlayClassName || 'fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-4'}>
      <div
        className={`max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl ${
          enableProductionFields ? 'max-w-3xl' : 'max-w-2xl'
        }`}
      >
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">
              {mode === 'add' ? 'Thêm sản phẩm mới' : 'Sửa sản phẩm'}
            </h3>
            {mode !== 'add' && (
              <p className="mt-0.5 text-xs font-semibold text-zinc-500">
                {product ? productAmisDisplayCode(product) : '-'}
              </p>
            )}
          </div>
          <BackButton onClick={onClose} />
        </div>
        {formError && (
          <div className="mx-4 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700">
            {formError}
          </div>
        )}
        <fieldset disabled={isSaving || isReadOnly} className="grid min-w-0 grid-cols-1 gap-3 p-4 sm:grid-cols-2">
          {enableProductionFields ? (
            <>
              {sourcePicker}
              <label className="relative block space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Mã AMIS</span>
                <input
                  value={form.amisCode}
                  onChange={event => {
                    const amisCode = event.target.value;
                    setForm(prev => ({ ...prev, amisCode }));
                    setAmisOpen(true);
                  }}
                  onFocus={() => setAmisOpen(true)}
                  onBlur={() => window.setTimeout(() => setAmisOpen(false), 150)}
                  placeholder="Tìm theo Mã AMIS hoặc tên sản xuất"
                  className={productFieldClass}
                />
                {amisOpen && filteredAmisOptions.length > 0 ? (
                  <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-52 overflow-auto rounded-lg border border-zinc-200 bg-white shadow-xl">
                    {filteredAmisOptions.map(item => (
                      <button
                        key={item.id}
                        type="button"
                        onMouseDown={event => event.preventDefault()}
                        onClick={() => {
                          let seededBaseConversion: ProductConversionForm | null = null;
                          if (mode === 'add') {
                            const baseConv = productConversions.find(conv => conv.sanPhamId === item.id);
                            const currentConv = form.conversions[0];
                            const convEmpty =
                              !currentConv ||
                              Object.values(currentConv).every(value => String(value ?? '').trim() === '');
                            if (baseConv && convEmpty) {
                              seededBaseConversion = conversionToForm(baseConv);
                            }
                          }
                          setForm(prev => {
                            const nextGroup = item.group || prev.group;
                            const rule = PRODUCT_GROUP_RULES[nextGroup as ProductGroup];
                            const storedUnit = item.unit && item.unit !== '-' ? item.unit : '';
                            const unit =
                              rule && rule.units.length > 0
                                ? (rule.units as readonly string[]).includes(storedUnit)
                                  ? storedUnit
                                  : rule.primaryUnit || prev.unit
                                : storedUnit || prev.unit;
                            const storedWaste =
                              item.wastePercent && item.wastePercent !== '-' ? item.wastePercent : '';
                            const wastePercent = storedWaste || rule?.wastePercent || prev.wastePercent;
                            const seeded = seedProductionSpecs({
                              tenSanXuat: item.productionName || '',
                              maAmis: item.amisCode,
                              nhomVthh: item.group || prev.group
                            });
                            let hangPhe = seeded.hangPhe || item.hangPhe || '';
                            if (!hangPhe && (seeded.off === 'OFF' || /^OFF$/iu.test(item.off || ''))) {
                              hangPhe = 'hàng chạy 100% NS Off';
                            } else if (!hangPhe && (seeded.np === 'NP' || /^NP$/iu.test(item.np || ''))) {
                              hangPhe = 'hàng nguyên phế';
                            }
                            const grade = deriveNpOffFromHangPhe(hangPhe);
                            const seededForm = {
                              ...prev,
                              productionNameOverride: undefined,
                              amisCode: item.amisCode,
                              name: item.name,
                              group: nextGroup,
                              unit,
                              wastePercent,
                              ...(seededBaseConversion ? { conversions: [seededBaseConversion] } : {}),
                              tenGoc: seeded.tenGoc,
                              mau: seeded.mau || item.mau || '',
                              np: grade.np,
                              tcmn: seeded.tcmn === 'TCMN' || /tcmn/iu.test(item.tcmn || ''),
                              giaRe: seeded.giaRe === 'Giá rẻ' || /giá\s*rẻ/iu.test(item.giaRe || ''),
                              off: grade.off,
                              doLi: seeded.doLi,
                              doLiDm: seeded.doLiDm,
                              dinhMucKg: seeded.dinhMucKg,
                              doDaiTamTieuChuan: classifyProductPxGroup(nextGroup) === 'dac'
                                || classifyProductPxGroup(nextGroup) === 'rong'
                                ? ''
                                : resolveSongDoDaiTamTieuChuan(
                                  item.productionName || '',
                                  seeded.dinhMucKg || '',
                                  item.doDaiTamTieuChuan || ''
                                ),
                              zem: seeded.zem,
                              soSong: seeded.soSong,
                              tcmb: Boolean(seeded.tcmb) || Boolean(item.tcmb),
                              doDayM: seeded.doDayM,
                              doDaiM: seeded.doDaiM,
                              mang: seeded.mang,
                              hangPhe,
                            };
                            const composed = composeProductFormProductionName(seededForm);
                            return {
                              ...seededForm,
                              productionName: composed || item.productionName || ''
                            };
                          });
                          setAmisOpen(false);
                        }}
                        className="block w-full px-3 py-2 text-left hover:bg-red-50"
                      >
                        <span className="block text-xs font-black text-zinc-900">{item.amisCode}</span>
                        <span className="block text-[11px] font-semibold text-zinc-500">
                          {item.name || '—'} · {item.productionName || '—'}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Nhóm VTHH *</span>
                <select
                  value={form.group}
                  onChange={event => applyGroup(event.target.value)}
                  className={productFieldClass}
                >
                  <option value="">Chọn Nhóm VTHH</option>
                  {PRODUCT_GROUPS.map(group => (
                    <option key={group} value={group}>
                      {group}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Đơn vị tính *</span>
                {selectedGroupRule && selectedGroupRule.units.length > 1 ? (
                  <select
                    value={form.unit}
                    onChange={event => updateCustomUnit(event.target.value)}
                    className={productFieldClass}
                  >
                    {selectedGroupRule.units.map(unit => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={displayedUnit}
                    onChange={event => updateCustomUnit(event.target.value)}
                    readOnly={Boolean(selectedGroupRule?.primaryUnit)}
                    className={`${productFieldClass} read-only:bg-zinc-100`}
                    placeholder={form.group ? 'Nhập ĐVT' : 'Chọn Nhóm VTHH trước'}
                  />
                )}
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Tỷ lệ hàng hỏng (%)</span>
                <input
                  value={form.wastePercent}
                  onChange={event => setForm(prev => ({ ...prev, wastePercent: event.target.value }))}
                  readOnly={
                    PRODUCT_GROUP_RULES[form.group as ProductGroup]?.wastePercent !== '' &&
                    Boolean(PRODUCT_GROUP_RULES[form.group as ProductGroup])
                  }
                  className={`${productFieldClass} read-only:bg-zinc-100`}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Tên sản phẩm *</span>
                <input
                  value={form.name}
                  onChange={event => setForm(prev => ({ ...prev, name: event.target.value }))}
                  className={productFieldClass}
                />
              </label>
              <label className="block space-y-1.5 sm:col-span-2">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Mô tả</span>
                <input
                  value={form.description}
                  onChange={event => setForm(prev => ({ ...prev, description: event.target.value }))}
                  className={productFieldClass}
                />
              </label>
              {!hideAmisOldCode ? (
                <label className="block space-y-1.5">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Mã AMIS cũ (truy vết)</span>
                  <input
                    value={form.amisOldCode}
                    onChange={event => setForm(prev => ({ ...prev, amisOldCode: event.target.value }))}
                    placeholder="Mã gốc của biến thể"
                    className={productFieldClass}
                  />
                </label>
              ) : null}
              <section className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/40 p-3 sm:col-span-2">
                <h4 className="text-xs font-black uppercase text-amber-900">Thông số sản xuất</h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Tên gốc</span>
                    <input
                      value={form.tenGoc}
                      onChange={event => patchProductionSpecs({ tenGoc: event.target.value })}
                      className={`${productFieldClass} bg-white`}
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Màu</span>
                    <input
                      value={form.mau}
                      onChange={event => patchProductionSpecs({ mau: event.target.value })}
                      className={`${productFieldClass} bg-white`}
                      placeholder="Trắng khác trắng sữa"
                      title="Trắng và trắng sữa là hai màu khác nhau. trắng xứ được hiểu là trắng sữa."
                    />
                  </label>
                  <div className="grid grid-cols-1 gap-2 sm:col-span-2 sm:grid-cols-3 lg:col-span-3">
                    <label className="flex items-center gap-2 rounded-lg border border-amber-200 bg-white px-3 py-2">
                      <input type="checkbox" checked={form.giaRe} onChange={event => patchProductionSpecs({ giaRe: event.target.checked })} className="h-4 w-4 accent-[#ef1b2d]" />
                      <span className="text-[10px] font-black uppercase tracking-wide text-zinc-600">Giá rẻ</span>
                    </label>
                    <label className="flex items-center gap-2 rounded-lg border border-amber-200 bg-white px-3 py-2">
                      <input type="checkbox" checked={form.tcmn} onChange={event => patchProductionSpecs({ tcmn: event.target.checked })} className="h-4 w-4 accent-[#ef1b2d]" />
                      <span className="text-[10px] font-black uppercase tracking-wide text-zinc-600">TCMN</span>
                    </label>
                    <label className="flex items-center gap-2 rounded-lg border border-amber-200 bg-white px-3 py-2">
                      <input
                        type="checkbox"
                        checked={form.tcmb}
                        onChange={event => patchProductionSpecs({ tcmb: event.target.checked })}
                        className="h-4 w-4 accent-[#ef1b2d]"
                      />
                      <span className="text-[10px] font-black uppercase tracking-wide text-zinc-600">TCMB</span>
                    </label>
                  </div>
                  <label className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Độ li</span>
                    <input
                      value={form.doLi}
                      onChange={event => patchProductionSpecs({ doLi: event.target.value })}
                      className={`${productFieldClass} bg-white`}
                      placeholder="5li"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">ZEM</span>
                    <input
                      value={form.zem}
                      onChange={event => patchProductionSpecs({ zem: event.target.value })}
                      className={`${productFieldClass} bg-white`}
                      placeholder="6ZEM"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Số sóng</span>
                    <input
                      value={form.soSong}
                      onChange={event => patchProductionSpecs({ soSong: event.target.value })}
                      inputMode="numeric"
                      className={`${productFieldClass} bg-white`}
                      placeholder="11"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">ĐM (đm li)</span>
                    <input
                      value={form.doLiDm}
                      onChange={event => patchProductionSpecs({ doLiDm: event.target.value })}
                      className={`${productFieldClass} bg-white`}
                      placeholder="(đm 5.7 li)"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">ĐM (đm kg)</span>
                    <input
                      value={form.dinhMucKg}
                      onChange={event => patchProductionSpecs({ dinhMucKg: event.target.value })}
                      className={`${productFieldClass} bg-white`}
                      placeholder="(đm 4.8 kg)"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Mét dài ĐM (m)</span>
                    <input
                      value={form.doDaiTamTieuChuan}
                      onChange={event => patchProductionSpecs({ doDaiTamTieuChuan: event.target.value })}
                      className={`${productFieldClass} bg-white`}
                      placeholder="Sóng: 6m"
                      title="Mét dài tấm tiêu chuẩn của ĐM kg (vd /6M trong ĐM 9.5KG/6M). Khác Mét dài SP."
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Khổ rộng (m)</span>
                    <input
                      value={form.doDayM}
                      onChange={event => patchProductionSpecs({ doDayM: event.target.value })}
                      className={`${productFieldClass} bg-white`}
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Mét dài</span>
                    <input
                      value={form.doDaiM}
                      onChange={event => patchProductionSpecs({ doDaiM: event.target.value })}
                      className={`${productFieldClass} bg-white`}
                      placeholder="Đặc: 8/9/20/30m; Sóng: theo tên SX"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Màng</span>
                    <select
                      value={
                        FILM_OPTIONS.includes(form.mang as (typeof FILM_OPTIONS)[number]) ? form.mang : ''
                      }
                      onChange={event => patchProductionSpecs({ mang: event.target.value })}
                      className={`${productFieldClass} bg-white`}
                    >
                      <option value="">—</option>
                      {FILM_OPTIONS.map(opt => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                    <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">
                      Hàng Phế
                    </span>
                    <select
                      value={/giá\s*rẻ/iu.test(form.hangPhe) ? '' : form.hangPhe}
                      onChange={event => patchProductionSpecs({ hangPhe: event.target.value })}
                      className={`${productFieldClass} bg-white`}
                      title="NP = hàng nguyên phế / 100% phế · OFF = hàng chạy 100% NS Off"
                    >
                      <option value="">—</option>
                      {WASTE_GRADE_OPTIONS.filter(opt => !/giá\s*rẻ/iu.test(opt)).map(opt => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                    <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">
                      Tên sản xuất *{' '}
                      <span className="font-semibold normal-case tracking-normal text-zinc-400">
                        {mode === 'add' ? '(tự ghép, có thể sửa)' : '(tự ghép theo thông số)'}
                      </span>
                    </span>
                    <input
                      value={mode === 'add' && form.productionNameOverride !== undefined
                        ? form.productionNameOverride
                        : displayedProductionName}
                      readOnly={mode !== 'add'}
                      onChange={event => setForm(prev => ({ ...prev, productionNameOverride: event.target.value }))}
                      className={`${productFieldClass} bg-white font-semibold text-zinc-800`}
                      placeholder="Tự ghép khi đủ thông số"
                      title={mode === 'add' ? 'Có thể sửa tên sẽ lưu hoặc dùng lại tên tự ghép' : 'Tự động ghép từ thông số sản xuất'}
                    />
                    {mode === 'add' && form.productionNameOverride !== undefined && (
                      <button type="button" onClick={() => setForm(prev => ({ ...prev, productionNameOverride: undefined }))}
                        className="text-xs font-semibold text-blue-700">
                        Dùng tên tự ghép
                      </button>
                    )}
                    {productionNameStructureWarnings.length > 0 && (
                      <div role="status" className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                        {productionNameStructureWarnings.map(warning => <p key={warning}>Kiểm tra cấu trúc tên: {warning}</p>)}
                        <p className="text-amber-800">Thông số chưa nhập được bỏ qua; bạn vẫn có thể lưu sản phẩm.</p>
                      </div>
                    )}
                  </label>
                </div>
              </section>
              <section className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3 sm:col-span-2">
                <div>
                  <h4 className="text-xs font-black uppercase text-zinc-700">Thông tin quy đổi sản phẩm</h4>
                  <p className="text-[10px] font-semibold text-zinc-500">
                    Có thể nhập ngay. Mét dài trong Thông số sản xuất chính là Khổ tấm dài — đổi Mét dài sẽ đồng bộ và tính lại Trọng lượng (kg/Tấm) tự động. Trọng lượng (kg/Tấm) và (kg/Cuộn) tự tính khi đủ khổ/trọng lượng nguồn; vẫn nhập tay được khi chưa đủ dữ liệu. Chọn SP chính theo AMIS để lấy sẵn quy đổi gốc.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {(
                    [
                      ['khoTamRongM', 'Khổ tấm rộng (m rộng)'],
                      ['khoTamDaiM', 'Khổ tấm dài (m dài / tấm)'],
                      ['khoCuonRongM', 'Khổ cuộn rộng (m rộng)'],
                      ['khoCuonDaiM', 'Khổ cuộn dài (m dài)'],
                      ['dienTichM2', 'Khổ diện tích mét vuông (m2)'],
                      ['trongLuongKgMDai', 'Trọng lượng (kg/1 m dài)'],
                      ['trongLuongKgM2', 'Trọng lượng (kg/m2)'],
                      isBarUnit(form.unit) ? ['trongLuongKgCay', 'Trọng lượng (kg/Cây)'] : ['trongLuongKgTam', 'Trọng lượng (kg/Tấm)'],
                      ['trongLuongKgCuon', 'Trọng lượng (kg/Cuộn)']
                    ] as Array<[keyof ProductConversionForm, string]>
                  ).map(([key, label]) => {
                    return (
                      <label key={key} className="space-y-1.5">
                        <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">{label}</span>
                        <input
                          inputMode="decimal"
                          value={(form.conversions[0] || emptyConversion())[key] ?? ''}
                          onChange={event => updateConversion(0, key, event.target.value)}
                          title={
                            key === 'trongLuongKgTam' || key === 'trongLuongKgCuon' || key === 'trongLuongKgCay'
                              ? 'Tự tính theo khổ/trọng lượng nguồn — nhập tay được khi chưa đủ dữ liệu'
                              : undefined
                          }
                          className={`${productFieldClass} bg-white`}
                        />
                      </label>
                    );
                  })}
                </div>
              </section>
            </>
          ) : (
            warehouseFields.map(field => (
              <label key={field.key} className={`block space-y-1.5 ${field.span ? 'sm:col-span-2' : ''}`}>
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">
                  {field.label}
                  {field.required ? ' *' : ''}
                </span>
                {field.key === 'warehouse' ? (
                  <SearchableSelect
                    value={form.warehouse}
                    onChange={value => setForm(prev => ({ ...prev, warehouse: value }))}
                    options={warehouseOptions}
                    placeholder="Chọn kho lưu trữ"
                    searchPlaceholder="Tìm kho..."
                    getLabel={item => String(item)}
                    getValue={item => String(item)}
                    inputClassName={productFieldClass}
                    allowEmpty={false}
                    comboboxMode
                  />
                ) : (
                  <input
                    type="text"
                    value={form[field.key]}
                    onChange={event => setForm(prev => ({ ...prev, [field.key]: event.target.value }))}
                    className={productFieldClass}
                  />
                )}
              </label>
            ))
          )}
        </fieldset>

        {mode === 'edit' && product?.id ? (
          <section className="mx-4 mb-3 space-y-2 rounded-xl border border-zinc-200 bg-zinc-50/80 p-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-zinc-600">Lịch sử thao tác</h4>
              {isLoadingAudit ? <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" /> : null}
            </div>
            {auditWarning ? (
              <p className="text-[11px] font-semibold text-amber-700">{auditWarning}</p>
            ) : null}
            {!isLoadingAudit && auditLogs.length === 0 && !auditWarning ? (
              <p className="text-[11px] font-semibold text-zinc-500">Chưa có nhật ký tạo/sửa.</p>
            ) : null}
            <div className="max-h-48 space-y-2 overflow-y-auto">
              {auditLogs.map(log => {
                const actionLabel =
                  log.action === 'create' || log.action === 'import_create'
                    ? 'Tạo mới'
                    : log.action === 'delete'
                      ? 'Xóa'
                      : log.action === 'import_update'
                        ? 'Import cập nhật'
                        : 'Sửa';
                const when = log.created_at
                  ? new Date(log.created_at).toLocaleString('vi-VN', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })
                  : '—';
                const who = log.actor_name || log.actor_username || 'Không rõ';
                const changeEntries = Object.entries(log.changes || {}).filter(
                  ([key]) => key !== 'id'
                );
                return (
                  <div key={log.id} className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <span className="text-[11px] font-black text-zinc-900">
                        {actionLabel} · {who}
                        {log.actor_username && log.actor_name && log.actor_username !== log.actor_name
                          ? ` (@${log.actor_username})`
                          : ''}
                      </span>
                      <span className="text-[10px] font-semibold text-zinc-500">{when}</span>
                    </div>
                    {changeEntries.length > 0 ? (
                      <ul className="mt-1 space-y-0.5">
                        {changeEntries.slice(0, 12).map(([key, change]) => (
                          <li key={key} className="text-[10px] font-semibold leading-snug text-zinc-600">
                            <span className="text-zinc-800">{change.label || key}</span>
                            {log.action === 'update' || log.action === 'import_update' ? (
                              <>
                                : <span className="text-rose-600">{formatAuditValue(change.old) || '∅'}</span>
                                {' → '}
                                <span className="text-emerald-700">{formatAuditValue(change.new) || '∅'}</span>
                              </>
                            ) : (
                              <>
                                : <span className="text-emerald-700">{formatAuditValue(change.new) || formatAuditValue(change.old) || '∅'}</span>
                              </>
                            )}
                          </li>
                        ))}
                        {changeEntries.length > 12 ? (
                          <li className="text-[10px] font-semibold text-zinc-400">
                            … và {changeEntries.length - 12} thay đổi khác
                          </li>
                        ) : null}
                      </ul>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
          <BackButton onClick={onClose} className="h-10 rounded-lg bg-white" />
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="flex h-10 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white transition hover:bg-[#b30d1c] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {isSaving ? 'Đang lưu...' : saveLabel || (mode === 'add' ? 'Thêm mới' : 'Cập nhật')}
          </button>
        </div>
      </div>
    </div>
  );
}

function ProductsPanelContent({
  onBack,
  warehouseFilter = '',
  includeUnassigned = false,
  asOfDate = '',
  balanceRows = [],
  topControls = null,
  regionScope
}: {
  onBack: () => void;
  warehouseFilter?: string;
  includeUnassigned?: boolean;
  asOfDate?: string;
  balanceRows?: InventoryBalanceRow[];
  topControls?: ReactNode;
  regionScope?: 'mb' | 'mn';
}) {
  const { canCreate, canEdit, canDelete } = useTabAccess('products');
  /** Trang `/san-pham` (không lọc kho) — UI/CRUD giống main: ten_san_xuat + san_pham_id. */
  const isSanPhamCatalog = !warehouseFilter;
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [productConversions, setProductConversions] = useState<ProductConversionFactors[]>([]);
  const [productPage, setProductPage] = useState(1);
  const [productPageSize, setProductPageSize] = useState(100);
  const [isImportingConversions, setIsImportingConversions] = useState(false);
  const [isSyncingOpeningStock, setIsSyncingOpeningStock] = useState(false);
  const conversionFileInputRef = useRef<HTMLInputElement>(null);
  const [searchText, setSearchText] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('all');
  const [selectedColor, setSelectedColor] = useState('all');
  const [selectedFilm, setSelectedFilm] = useState('all');
  const [selectedNorm, setSelectedNorm] = useState('all');
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const [productError, setProductError] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<Set<string>>(() => new Set());
  const [catalogQrPrintLabels, setCatalogQrPrintLabels] = useState<WarehouseProductQrPrintLabel[]>([]);
  const [catalogQrPrintOpen, setCatalogQrPrintOpen] = useState(false);
  const [qrImages, setQrImages] = useState<Record<string, string>>({});
  const [printQrLabels, setPrintQrLabels] = useState<ProductQrPrintLabel[]>([]);
  const [printQrImages, setPrintQrImages] = useState<Record<string, string>>({});
  const [isGeneratingPrintQr, setIsGeneratingPrintQr] = useState(false);
  const [showPrintQtyModal, setShowPrintQtyModal] = useState(false);
  const [printQtyById, setPrintQtyById] = useState<Record<string, string>>({});
  const [printQtyError, setPrintQtyError] = useState('');
  const [bulkPrintQty, setBulkPrintQty] = useState('1');
  const [isDeletingProducts, setIsDeletingProducts] = useState(false);
  const [isReassigningWarehouse, setIsReassigningWarehouse] = useState(false);
  const [isWarehouseReassignOpen, setIsWarehouseReassignOpen] = useState(false);
  const [reassignWarehouseName, setReassignWarehouseName] = useState('');
  const [productActionMessage, setProductActionMessage] = useState('');
  const [viewingProduct, setViewingProduct] = useState<ProductRow | null>(null);
  const [productViewTab, setProductViewTab] = useState<ProductViewTab>('so-chi-tiet');
  const [materialOptions, setMaterialOptions] = useState<MaterialOption[]>([]);
  const [isLoadingMaterialOptions, setIsLoadingMaterialOptions] = useState(false);
  const [isSavingProductNpl, setIsSavingProductNpl] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRow | null>(null);
  const [productFormMode, setProductFormMode] = useState<'add' | 'edit' | null>(null);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [productFormError, setProductFormError] = useState('');
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
  const bulkComponentsFileInputRef = useRef<HTMLInputElement>(null);
  const catalogFileInputRef = useRef<HTMLInputElement>(null);
  const [isImportingBulkProductComponents, setIsImportingBulkProductComponents] = useState(false);
  const [isImportingProductCatalog, setIsImportingProductCatalog] = useState(false);
  const [catalogImportPlan, setCatalogImportPlan] = useState<ProductCatalogImportPlan | null>(null);
  const [catalogImportFileName, setCatalogImportFileName] = useState('');
  const [isImportSpViewOpen, setIsImportSpViewOpen] = useState(false);
  const [isLoadingImportSp, setIsLoadingImportSp] = useState(false);
  const [isSyncingImportSp, setIsSyncingImportSp] = useState(false);
  const [importSpRows, setImportSpRows] = useState<
    Array<{
      id: string;
      ma_sp: string;
      ma_nvl: string;
      ten_nvl: string | null;
      loai: string | null;
      gia_tri: number | null;
      dvt: string | null;
      phan_tram: number | null;
      so_luong: number | null;
      khoi_luong_kg: number | null;
      batch_id: string;
      file_name: string | null;
      so_dong_excel: number | null;
      trang_thai: string;
      imported_at: string | null;
    }>
  >([]);
  const [importSpError, setImportSpError] = useState('');
  const [warehouseOptions, setWarehouseOptions] = useState<string[]>([]);

  useEffect(() => {
    if (printQrLabels.length === 0) return;
    document.body.classList.add('product-qr-print-active');
    return () => document.body.classList.remove('product-qr-print-active');
  }, [printQrLabels.length]);

  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintQrLabels([]);
      setPrintQrImages({});
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  useEffect(() => {
    const loadWarehouses = async () => {
      try {
        const res = await fetch('/api/quan-ly-kho');
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return;
        const records: Array<{ ten_kho?: string }> = Array.isArray(data?.records) ? data.records : [];
        setWarehouseOptions(
          Array.from(new Set(records.map(record => String(record.ten_kho ?? '').trim()).filter(Boolean)))
        );
      } catch {
        setWarehouseOptions([]);
      }
    };
    void loadWarehouses();
  }, []);


  const loadProductConversions = async () => {
    if (!isSanPhamCatalog) {
      setProductConversions([]);
      return;
    }
    try {
      const loadConversions = async (scope?: 'mb' | 'mn') => {
        const all: ProductConversionFactors[] = [];
        for (let page = 1; ; page += 1) {
          const res = await fetch(`/api/bang-quy-doi-san-pham?page=${page}&pageSize=1000${scope ? `&scope=${scope}` : ''}`);
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error('Không thể tải bảng quy đổi.');
          const items = Array.isArray(data.items) ? (data.items as ProductConversionFactors[]) : [];
          all.push(...items);
          if (items.length === 0 || all.length >= Number(data.total || 0)) break;
        }
        return all;
      };
      if (regionScope) {
        const [regional, legacy] = await Promise.all([loadConversions(regionScope), loadConversions()]);
        const regionalIds = new Set(regional.map(item => item.sanPhamId));
        setProductConversions([...regional, ...legacy.filter(item => !regionalIds.has(item.sanPhamId))]);
      } else {
        setProductConversions(await loadConversions());
      }
    } catch {
      setProductConversions([]);
      showAppToast('Không thể tải bảng quy đổi. Dữ liệu sản phẩm gốc vẫn được hiển thị.', 'error');
    }
  };

  const loadProducts = async () => {
    setIsLoadingProducts(true);
    setProductError('');

    try {
      const res = await fetch(`/api/san-pham?format=table${regionScope ? `&mien=${encodeURIComponent(regionScope === 'mb' ? 'Miền Bắc' : 'Miền Nam')}` : ''}`);
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Không thể tải sản phẩm từ Supabase.');
      }

      setProducts(normalizeProducts(data));
    } catch (error: any) {
      setProducts([]);
      setProductError(error.message || 'Không thể tải sản phẩm từ Supabase.');
    } finally {
      setIsLoadingProducts(false);
    }
  };

  useEffect(() => {
    loadProducts();
    void loadProductConversions();
  }, []);

  useEffect(() => {
    if (!viewingProduct) return;
    const fresh = products.find(product => product.id === viewingProduct.id);
    if (fresh) setViewingProduct(fresh);
  }, [products, viewingProduct?.id]);

  const loadMaterialOptions = async () => {
    setIsLoadingMaterialOptions(true);
    try {
      const res = await fetch('/api/kho-nvl');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Không thể tải danh sách NPL.');
      }
      const materials = normalizeMaterialsInventory(data);
      const options = materials.map(material => ({
        code: material.code,
        name: material.name,
        unit: material.unit && material.unit !== '-' ? material.unit : '',
        totalWeight: material.totalWeight
      }));
      setMaterialOptions(options);
      return options;
    } catch {
      setMaterialOptions([]);
      return [];
    } finally {
      setIsLoadingMaterialOptions(false);
    }
  };

  const openProductView = (product: ProductRow, tab: ProductViewTab = 'so-chi-tiet') => {
    setProductActionMessage('');
    setProductError('');
    setProductFormError('');
    setEditingProduct(null);
    setProductFormMode(null);
    setViewingProduct(product);
    setProductViewTab(tab);
    if (materialOptions.length === 0) {
      loadMaterialOptions();
    }
  };

  const openProductCreate = () => {
    if (!canCreate) return;
    setProductActionMessage('');
    setProductError('');
    setProductFormError('');
    setViewingProduct(null);
    setEditingProduct(null);
    setProductFormMode('add');
  };

  const openProductEdit = (product: ProductRow) => {
    if (!canEdit) return;
    setProductActionMessage('');
    setProductError('');
    setProductFormError('');
    setViewingProduct(null);
    setEditingProduct(product);
    setProductFormMode('edit');
  };

  const closeProductForm = () => {
    setProductFormMode(null);
    setEditingProduct(null);
    setProductFormError('');
  };

  const handleCreateProduct = async (form: ProductFormState) => {
    if (!form.code.trim() && !form.name.trim()) {
      setProductFormError('Vui lòng nhập mã SP hoặc tên sản phẩm.');
      return;
    }
    if (isSanPhamCatalog) {
      if (!PRODUCT_GROUPS.includes(form.group as ProductGroup)) {
        setProductFormError('Vui lòng chọn Nhóm VTHH.');
        return;
      }
      if (!form.unit.trim()) {
        setProductFormError('Vui lòng nhập đơn vị tính.');
        return;
      }
      if (form.wastePercent.trim() && !/^(?:\d{1,2}(?:[.,]\d{1,2})?|100(?:[.,]0{1,2})?)$/.test(form.wastePercent.trim())) {
        setProductFormError('Tỷ lệ hàng hỏng phải từ 0 đến 100 và có tối đa 2 chữ số thập phân.');
        return;
      }
      if (
        isDiscontinuedWhiteSuProduct({
          group: form.group,
          maAmis: form.amisCode,
          names: [form.name, form.productionName, form.tenGoc]
        })
      ) {
        setProductFormError('Sản phẩm nhựa đặc màu trắng sứ (STD01) đã ngừng kinh doanh, không thể thêm mới.');
        return;
      }
      const duplicateError = findDuplicateProductIdentity(products, form);
      if (duplicateError) {
        setProductFormError(duplicateError);
        return;
      }
    } else if (!form.warehouse.trim()) {
      setProductFormError('Vui lòng chọn kho lưu trữ.');
      return;
    }

    setIsSavingProduct(true);
    setProductFormError('');

    try {
      const res = await fetch(`/api/san-pham${regionScope ? `?scope=${regionScope}` : ''}`, {
        method: 'POST',
        headers: productApiHeaders(),
        body: JSON.stringify(productFormToPayload(form, { includeProduction: isSanPhamCatalog }))
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Không thể thêm sản phẩm.');
      }

      closeProductForm();
      setProductActionMessage(
        isSanPhamCatalog
          ? 'Đã thêm sản phẩm mới.'
          : 'Đã thêm sản phẩm mới. Hãy lập phiếu nhập kho thành phẩm để sinh serial và mã QR.'
      );
      await loadProducts();
      if (isSanPhamCatalog) await loadProductConversions();
    } catch (error: any) {
      setProductFormError(error.message || 'Không thể thêm sản phẩm.');
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleSaveProduct = async (form: ProductFormState) => {
    if (!editingProduct) return;
    if (isSanPhamCatalog && !editingProduct.id) {
      setProductFormError('Thiếu san_pham_id — không thể cập nhật.');
      return;
    }
    if (!form.code.trim() && !form.name.trim()) {
      setProductFormError('Vui lòng nhập mã SP hoặc tên sản phẩm.');
      return;
    }
    if (isSanPhamCatalog) {
      if (!PRODUCT_GROUPS.includes(form.group as ProductGroup) || !form.unit.trim()) {
        setProductFormError('Vui lòng chọn Nhóm VTHH và nhập đơn vị tính hợp lệ.');
        return;
      }
      if (form.wastePercent.trim() && !/^(?:\d{1,2}(?:[.,]\d{1,2})?|100(?:[.,]0{1,2})?)$/.test(form.wastePercent.trim())) {
        setProductFormError('Tỷ lệ hàng hỏng phải từ 0 đến 100 và có tối đa 2 chữ số thập phân.');
        return;
      }
      if (
        isDiscontinuedWhiteSuProduct({
          group: form.group,
          maAmis: form.amisCode,
          names: [form.name, form.productionName, form.tenGoc]
        })
      ) {
        setProductFormError('Sản phẩm nhựa đặc màu trắng sứ (STD01) đã ngừng kinh doanh, không thể cập nhật.');
        return;
      }
      const duplicateError = findDuplicateProductIdentity(products, form, editingProduct.id);
      if (duplicateError) {
        setProductFormError(duplicateError);
        return;
      }
    } else if (!form.warehouse.trim()) {
      setProductFormError('Vui lòng chọn kho lưu trữ.');
      return;
    }

    setIsSavingProduct(true);
    setProductFormError('');

    try {
      const res = await fetch(`/api/san-pham/${editingProduct.id}${regionScope ? `?scope=${regionScope}` : ''}`, {
        method: 'PATCH',
        headers: productApiHeaders(),
        body: JSON.stringify(productFormToPayload(form, { includeProduction: isSanPhamCatalog }))
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Không thể cập nhật sản phẩm.');
      }

      closeProductForm();
      setProductActionMessage('Đã cập nhật sản phẩm.');
      await loadProducts();
      if (isSanPhamCatalog) await loadProductConversions();
    } catch (error: any) {
      setProductFormError(error.message || 'Không thể cập nhật sản phẩm.');
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (product: ProductRow) => {
    if (!product.id) {
      setProductError('Không tìm thấy ID để xóa.');
      return;
    }

    if (!window.confirm(`Bạn có chắc muốn xóa sản phẩm "${product.code || product.name}"?`)) return;

    setDeletingProductId(product.id);
    setProductActionMessage('');

    try {
      const res = await fetch(`/api/san-pham${regionScope ? `?scope=${regionScope}` : ''}`, {
        method: 'DELETE',
        headers: productApiHeaders(),
        body: JSON.stringify({ ids: [product.id] })
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Không thể xóa sản phẩm.');
      }

      if (viewingProduct?.id === product.id) setViewingProduct(null);
      if (editingProduct?.id === product.id) closeProductForm();
      setSelectedProductIds(prev => {
        const next = new Set(prev);
        next.delete(product.id);
        return next;
      });
      setProductActionMessage('Đã xóa sản phẩm.');
      await loadProducts();
      if (isSanPhamCatalog) await loadProductConversions();
    } catch (error: any) {
      setProductError(error.message || 'Không thể xóa sản phẩm.');
    } finally {
      setDeletingProductId(null);
    }
  };

  const saveProductNplItems = async (productId: string, items: ProductNplItem[]) => {
    setIsSavingProductNpl(true);
    setProductError('');

    try {
      const res = await fetch(`/api/san-pham/${productId}${regionScope ? `?scope=${regionScope}` : ''}`, {
        method: 'PATCH',
        headers: productApiHeaders(),
        body: JSON.stringify({ npl_phan_tram: productNplItemsToJson(items) })
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Không thể lưu thành phần sản phẩm.');
      }

      const savedFromApi = parseProductNplItems(
        data?.product?.npl_phan_tram ?? data?.product?.nplPhanTram
      );
      // Ưu tiên bản vừa gửi (có weightKg); nếu API trả về đủ khoi_luong_kg thì dùng bản API.
      const savedItems =
        savedFromApi.length > 0 &&
        savedFromApi.some(item => item.weightKg !== null && item.weightKg !== undefined)
          ? savedFromApi
          : items;

      setViewingProduct(prev =>
        prev && prev.id === productId ? { ...prev, nplItems: savedItems } : prev
      );
      setProducts(prev =>
        prev.map(product => (product.id === productId ? { ...product, nplItems: savedItems } : product))
      );
      setProductActionMessage('Đã cập nhật thành phần sản phẩm.');
      await loadProducts();
      // Giữ weightKg sau reload (tránh mất khoi_luong_kg nếu API/list lệch).
      setViewingProduct(prev =>
        prev && prev.id === productId ? { ...prev, nplItems: savedItems } : prev
      );
      setProducts(prev =>
        prev.map(product => (product.id === productId ? { ...product, nplItems: savedItems } : product))
      );
    } catch (error: any) {
      setProductError(error.message || 'Không thể lưu thành phần sản phẩm.');
      throw error;
    } finally {
      setIsSavingProductNpl(false);
    }
  };

  const handleDownloadProductCatalogTemplate = () => {
    downloadProductCatalogExcelTemplate();
  };

  const handleImportProductCatalog = async (file?: File | null) => {
    if ((!canCreate && !canEdit) || !file) return;

    setIsImportingProductCatalog(true);
    setProductError('');
    setProductActionMessage('');
    setCatalogImportPlan(null);

    try {
      const rows = await parseProductCatalogExcel(file);
      if (rows.length === 0) {
        throw new Error('File Excel không có dòng sản phẩm hợp lệ.');
      }

      const plan = buildProductCatalogImportPlan(
        rows,
        products.map(product => ({
          id: product.id,
          code: product.code,
          amisCode: product.amisCode,
          name: product.name,
          productionName: product.productionName
        }))
      );
      if (plan.createCount + plan.updateCount === 0) {
        throw new Error(
          plan.items.find(item => item.warnings.length)?.warnings[0] ||
            'File Excel không có dòng sản phẩm hợp lệ.'
        );
      }
      setCatalogImportFileName(file.name);
      setCatalogImportPlan(plan);
      setProductActionMessage(
        `Đã đọc ${file.name}: thêm ${plan.createCount}, cập nhật ${plan.updateCount}` +
          (plan.warningCount ? `, ${plan.warningCount} cảnh báo` : '') +
          '. Xem trước rồi bấm Xác nhận nhập.'
      );
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Không thể đọc hoặc nhập Excel danh mục sản phẩm.';
      setProductError(message);
      showAppToast(message, 'error');
    } finally {
      setIsImportingProductCatalog(false);
      if (catalogFileInputRef.current) catalogFileInputRef.current.value = '';
    }
  };

  const handleConfirmProductCatalogImport = async () => {
    if ((!canCreate && !canEdit) || !catalogImportPlan) return;

    setIsImportingProductCatalog(true);
    setProductError('');
    setProductActionMessage('');

    try {
      const creates = catalogImportPlan.items
        .filter(item => item.action === 'create')
        .map(item => item.payload);
      const updates = catalogImportPlan.items
        .filter(item => item.action === 'update')
        .map(item => item.payload);

      const IMPORT_BATCH_SIZE = 150;
      const chunkArray = <T,>(items: T[], size: number): T[][] => {
        const chunks: T[][] = [];
        for (let index = 0; index < items.length; index += size) {
          chunks.push(items.slice(index, index + size));
        }
        return chunks;
      };

      let created = 0;
      let updated = 0;
      const failures: string[] = [];

      const postBatch = async (
        createsChunk: Record<string, unknown>[],
        updatesChunk: Record<string, unknown>[],
        label: string
      ) => {
        if (createsChunk.length === 0 && updatesChunk.length === 0) return;
        const res = await fetch(`/api/san-pham/import-batch${regionScope ? `?scope=${regionScope}` : ''}`, {
          method: 'POST',
          headers: productApiHeaders(),
          body: JSON.stringify({ creates: createsChunk, updates: updatesChunk })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          failures.push(`${label}: ${data.error || 'Không lưu được'}`);
          return;
        }
        created += Number(data.createdCount || createsChunk.length || 0);
        updated += Number(data.updatedCount || updatesChunk.length || 0);
      };

      for (const [index, chunk] of chunkArray(creates, IMPORT_BATCH_SIZE).entries()) {
        await postBatch(chunk, [], `Thêm batch ${index + 1}`);
      }
      for (const [index, chunk] of chunkArray(updates, IMPORT_BATCH_SIZE).entries()) {
        await postBatch([], chunk, `Cập nhật batch ${index + 1}`);
      }

      if (created > 0 || updated > 0) {
        await loadProducts();
      }

      const summary = [
        created || updated ? `Đã nhập Excel SP: thêm ${created}, cập nhật ${updated}.` : 'Không nhập được dòng nào.',
        failures.length ? `${failures.length} lỗi (${failures.slice(0, 3).join('; ')}).` : ''
      ]
        .filter(Boolean)
        .join(' ');
      setProductActionMessage(summary);
      if (created > 0 || updated > 0) showAppToast(summary);
      else if (failures.length > 0) {
        setProductError(summary);
        showAppToast(failures[0], 'error');
      }
      setCatalogImportPlan(null);
      setCatalogImportFileName('');
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Không thể nhập Excel danh mục sản phẩm.';
      setProductError(message);
      showAppToast(message, 'error');
    } finally {
      setIsImportingProductCatalog(false);
    }
  };

  const handleImportConversions = async (file?: File | null) => {
    if ((!canCreate && !canEdit) || !file) return;

    setIsImportingConversions(true);
    setProductError('');
    setProductActionMessage('');

    try {
      const rows = await parseProductConversionExcel(file);
      if (rows.length === 0) {
        throw new Error('File Excel không có dòng quy đổi hợp lệ.');
      }

      const productsByIdentity = new Map<string, ProductRow>();
      const productsByAmisName = new Map<string, ProductRow>();
      const productsByAmis = new Map<string, ProductRow>();

      products.forEach(product => {
        const identityKey = buildProductIdentityKey(product.code, product.name, product.productionName || '');
        if (identityKey) productsByIdentity.set(identityKey, product);
        const amisNameKey = `${product.code.trim().toLowerCase()}|${product.name.trim().toLowerCase()}`;
        if (amisNameKey) productsByAmisName.set(amisNameKey, product);
        if (product.code) productsByAmis.set(product.code.trim().toLowerCase(), product);
      });

      let created = 0;
      let updated = 0;
      const failures: string[] = [];
      const jobs: Array<Record<string, unknown>> = [];

      for (const row of rows) {
        const amis = row.amisCode.trim();
        const name = row.productName.trim();
        const production = row.productionName.trim();

        if (!amis) {
          failures.push(`dòng ${row.rowNumber}: thiếu mã amis`);
          continue;
        }

        let product: ProductRow | undefined;
        if (amis && name && production) {
          const identityKey = buildProductIdentityKey(amis, name, production);
          if (identityKey) product = productsByIdentity.get(identityKey);
        }
        if (!product && amis && name) {
          product = productsByAmisName.get(`${amis.toLowerCase()}|${name.toLowerCase()}`);
        }
        if (!product && amis) {
          product = productsByAmis.get(amis.toLowerCase());
        }
        if (!product) {
          failures.push(`dòng ${row.rowNumber}: không tìm thấy sản phẩm với mã ${amis}`);
          continue;
        }

        // Giữ chuỗi thập phân từ Excel (`,`→`.`) — không Number() sớm để tránh mất số lẻ.
        const validateNum = (val: string) => {
          const text = val.trim().replace(/\s/g, '');
          if (!text) return null;
          const normalized = text.includes(',') && text.includes('.')
            ? text.lastIndexOf(',') > text.lastIndexOf('.')
              ? text.replace(/\./g, '').replace(',', '.')
              : text.replace(/,/g, '')
            : text.replace(',', '.');
          const num = Number(normalized);
          if (!Number.isFinite(num) || num <= 0) return 'invalid';
          if (/^\d+(\.\d+)?$/.test(normalized)) return normalized;
          return num;
        };

        const fields: Record<string, unknown> = { san_pham_id: product.id };
        const fieldMaps = [
          ['sheetWidthM', 'kho_tam_rong_m'],
          ['sheetLengthM', 'kho_tam_dai_m'],
          ['rollWidthM', 'kho_cuon_rong_m'],
          ['rollLengthM', 'kho_cuon_dai_m'],
          ['areaM2', 'dien_tich_m2'],
          ['kgPerLinearM', 'trong_luong_kg_m_dai'],
          ['kgPerM2', 'trong_luong_kg_m2'],
          ['kgPerSheet', 'trong_luong_kg_tam'],
          ['kgPerRoll', 'trong_luong_kg_cuon'],
          ['kgPerBar', 'trong_luong_kg_cay']
        ] as const;

        let hasError = false;
        for (const [csvField, dbField] of fieldMaps) {
          // Ô kg/Cây trống hoặc file không có cột: giữ số đã lưu.
          if (csvField === 'kgPerBar' && !row.kgPerBar?.trim()) continue;
          const val = validateNum(row[csvField as keyof typeof row] as string);
          if (val === 'invalid') {
            failures.push(`dòng ${row.rowNumber}: ${dbField} phải là số lớn hơn 0 hoặc để trống`);
            hasError = true;
            break;
          }
          fields[dbField] = val;
        }
        if (hasError) continue;
        jobs.push({ rowNumber: row.rowNumber, ...fields });
      }

      for (let index = 0; index < jobs.length; index += 200) {
        const batch = jobs.slice(index, index + 200);
        const res = await fetch(`/api/bang-quy-doi-san-pham/import${regionScope ? `?scope=${regionScope}` : ''}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: batch })
        });
        const data = await res.json();
        if (!res.ok) {
          failures.push(
            `dòng ${batch[0]?.rowNumber ?? '?'}–${batch[batch.length - 1]?.rowNumber ?? '?'}: ${data.error || 'Không lưu được'}`
          );
          continue;
        }
        created += Number(data.created) || 0;
        updated += Number(data.updated) || 0;
        if (Array.isArray(data.errors)) {
          for (const err of data.errors as Array<{ rowNumber?: number; error?: string }>) {
            failures.push(`dòng ${err.rowNumber ?? '?'}: ${err.error || 'Không lưu được'}`);
          }
        }
      }

      const summary = [
        created > 0 || updated > 0
          ? `Đã nhập Excel quy đổi: thêm ${created}, cập nhật ${updated}.`
          : 'Không nhập được dòng nào.',
        failures.length ? `${failures.length} dòng lỗi (${failures.slice(0, 3).join('; ')}).` : ''
      ]
        .filter(Boolean)
        .join(' ');
      setProductActionMessage(summary);
      if (created > 0 || updated > 0) {
        showAppToast(summary);
        await loadProductConversions();
      } else if (failures.length > 0) {
        setProductError(summary);
        showAppToast(failures[0], 'error');
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Không thể đọc hoặc nhập Excel quy đổi.';
      setProductError(message);
      showAppToast(message, 'error');
    } finally {
      setIsImportingConversions(false);
      if (conversionFileInputRef.current) conversionFileInputRef.current.value = '';
    }
  };

  const handleSyncOpeningStock = async () => {
    if (regionScope) { setProductError('Chức năng này chưa hỗ trợ danh mục theo miền.'); return; }
    setIsSyncingOpeningStock(true);
    setProductActionMessage('');
    setProductError('');
    try {
      const res = await fetch('/api/kiem-kho/dong-bo-ton-dau', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể đồng bộ dữ liệu kiểm kho vào tồn đầu.');
      const updated = Number(data.updated) || 0;
      const unmatched = Number(data.unmatched) || 0;
      const unmatchedCodes = Array.isArray(data.unmatched_codes) ? data.unmatched_codes.join(', ') : '';
      const parts = [
        updated > 0
          ? `Đã đồng bộ ${updated} sản phẩm kiểm kho vào Tồn đầu.`
          : 'Không có sản phẩm kiểm kho mới cần đồng bộ.'
      ];
      if (unmatched > 0) {
        parts.push(`Chưa tìm thấy ${unmatched} mã trong danh mục${unmatchedCodes ? `: ${unmatchedCodes}` : ''}.`);
      }
      if (data.has_more) parts.push('Vẫn còn dữ liệu; bấm Đồng bộ thêm lần nữa để xử lý tiếp.');
      if (data.warning) parts.push(String(data.warning));
      setProductActionMessage(parts.join(' '));
      await loadProducts();
    } catch (error: any) {
      setProductError(error.message || 'Không thể đồng bộ dữ liệu kiểm kho vào tồn đầu.');
    } finally {
      setIsSyncingOpeningStock(false);
    }
  };

  const togglePaginatedProducts = () => {
    setSelectedProductIds(prev => {
      const next = new Set(prev);
      if (allPaginatedSelected) {
        paginatedProducts.forEach(product => next.delete(product.id));
      } else {
        paginatedProducts.forEach(product => next.add(product.id));
      }
      return next;
    });
  };

  const handleDownloadBulkProductComponentsTemplate = () => {
    downloadBulkProductNplComponentsTemplate(
      products.flatMap(product =>
        product.nplItems.map(item => ({
          productCode: product.code,
          componentCode: item.code,
          componentName: item.name,
          amountType: item.amountType,
          percent: item.percent,
          quantity: item.quantity,
          unit: item.unit,
          weightKg: item.weightKg
        }))
      )
    );
  };

  const handleImportBulkProductComponents = async (file?: File | null) => {
    if (regionScope) { setProductError('Chức năng này chưa hỗ trợ danh mục theo miền.'); return; }
    if (!canEdit || !file) return;

    setIsImportingBulkProductComponents(true);
    setProductError('');
    setProductActionMessage('');

    try {
      const rows = await parseImportSpExcelRows(file);
      if (rows.length === 0) {
        throw new Error(
          'File Excel không có dòng hợp lệ. Cần cột: Mã SP, Mã NVL, Loại, Giá trị, ĐVT.'
        );
      }

      const confirmMessage = [
        `Ghi ${rows.length} dòng vào bảng import_sp?`,
        `File: ${file.name}`,
        `Ví dụ: ${rows
          .slice(0, 3)
          .map(r => `${r.ma_sp}/${r.ma_nvl}=${r.gia_tri}${r.dvt ? ` ${r.dvt}` : ''}`)
          .join(' · ')}`
      ].join('\n');
      if (!window.confirm(confirmMessage)) return;

      const res = await fetch('/api/import-sp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          file_name: file.name,
          rows: rows as ImportSpExcelRow[]
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Không thể ghi Excel vào import_sp.');
      }

      setProductActionMessage(
        `Đã đổ ${data.inserted ?? rows.length} dòng vào import_sp` +
          (data.batch_id ? ` (batch ${String(data.batch_id).slice(0, 8)}…)` : '') +
          '. Bấm «Xem import_sp» để kiểm tra.'
      );
      showAppToast(`Đã ghi ${data.inserted ?? rows.length} dòng → import_sp`);
    } catch (error: any) {
      setProductError(error.message || 'Không thể tải Excel vào import_sp.');
    } finally {
      setIsImportingBulkProductComponents(false);
      if (bulkComponentsFileInputRef.current) {
        bulkComponentsFileInputRef.current.value = '';
      }
    }
  };

  const loadImportSpRows = async () => {
    setIsLoadingImportSp(true);
    setImportSpError('');
    try {
      const res = await fetch('/api/import-sp?limit=1000');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Không thể tải import_sp.');
      }
      setImportSpRows(Array.isArray(data.rows) ? data.rows : []);
    } catch (error: any) {
      setImportSpError(error.message || 'Không thể tải import_sp.');
      setImportSpRows([]);
    } finally {
      setIsLoadingImportSp(false);
    }
  };

  const openImportSpView = () => {
    setIsImportSpViewOpen(true);
    void loadImportSpRows();
  };

  const handleSyncImportSp = async () => {
    if (regionScope) { setProductError('Chức năng này chưa hỗ trợ danh mục theo miền.'); return; }
    if (!canEdit) return;
    if (
      !window.confirm(
        'Đồng bộ từ import_sp → Thành phần NVL theo mã SP?\n' +
          'Chỉ áp dòng trạng thái «moi», ghi đè thành phần của SP khớp mã.'
      )
    ) {
      return;
    }

    setIsSyncingImportSp(true);
    setProductError('');
    setProductActionMessage('');
    try {
      const res = await fetch('/api/import-sp/dong-bo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ only_moi: true })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Không thể đồng bộ import_sp.');
      }

      const parts = [
        `Đã đồng bộ ${data.updated_products ?? 0} SP (${data.updated_lines ?? 0} dòng NVL)`,
        data.applied_rows ? `· đánh dấu ${data.applied_rows} dòng import_sp` : null
      ].filter(Boolean);

      const missing = Array.isArray(data.missing_product_codes) ? data.missing_product_codes : [];
      if (missing.length > 0) {
        parts.push(`· bỏ qua ${missing.length} mã SP chưa có trong danh mục`);
      }
      const failures = Array.isArray(data.failures) ? data.failures : [];
      if (failures.length > 0) {
        setProductError(failures.slice(0, 3).join('\n'));
      }

      setProductActionMessage(parts.join(' '));
      showAppToast(parts.join(' '));
      await loadProducts();
      if (isImportSpViewOpen) await loadImportSpRows();
    } catch (error: any) {
      setProductError(error.message || 'Không thể đồng bộ import_sp.');
    } finally {
      setIsSyncingImportSp(false);
    }
  };

  // Không có ngày = danh mục từ bảng san_pham (QC /san-pham). Có ngày = tồn theo phiếu kho (Kho hàng).
  const isCatalogMode = !asOfDate;

  const displayProducts = useMemo(() => {
    if (isCatalogMode) return products;
    const balanceByCode = new Map<string, InventoryBalanceRow>();
    for (const balance of balanceRows) {
      const key = normalizeProductCodeKey(balance.ma);
      if (!key || key === '-') continue;
      balanceByCode.set(key, balance);
    }
    const seenKeys = new Set<string>();

    // Hiện hết danh mục thuộc kho (kể cả tồn 0 / chưa có phiếu).
    const fromCatalog = products.flatMap(product => {
      if (
        !matchesWarehouseFilter(product.warehouse, warehouseFilter, {
          includeUnassigned
        })
      ) {
        return [];
      }
      const key = normalizeProductCodeKey(product.code);
      if (!key || key === '-') return [];
      seenKeys.add(key);
      const balance = balanceByCode.get(key);
      return [{
        ...product,
        // Cột Kho luôn theo bộ lọc đang chọn trên /kho-hang.
        warehouse: warehouseFilter || balance?.ten_kho || product.warehouse,
        openingStock: balance
          ? String(balance.ton_dau_ky)
          : product.openingStock && product.openingStock !== '-'
            ? product.openingStock
            : '0',
        inbound: balance ? String(balance.nhap_trong_ky) : '0',
        outbound: balance ? String(balance.xuat_trong_ky) : '0',
        stock: balance ? String(balance.ton_cuoi_ky) : '0'
      }];
    });

    const fromBalancesOnly = balanceRows.flatMap(balance => {
      const key = normalizeProductCodeKey(balance.ma);
      if (!key || key === '-' || seenKeys.has(key)) return [];
      return [{
        id: `inventory-balance:${key}`,
        code: balance.ma,
        newCode: '',
        amisCode: '',
        name: balance.ten || balance.ma,
        nature: 'Chưa phân loại',
        group: 'Chưa nhóm',
        unit: balance.don_vi || '-',
        warehouse: warehouseFilter || balance.ten_kho,
        totalWeight: '-',
        rollWidth: '-',
        rollLength: '-',
        coreWeight: '-',
        bagWeight: '-',
        plasticWeight: '-',
        openingStock: String(balance.ton_dau_ky),
        inbound: String(balance.nhap_trong_ky),
        outbound: String(balance.xuat_trong_ky),
        stock: String(balance.ton_cuoi_ky),
        minStock: '-',
        origin: '-',
        description: '',
        nplItems: [],
        inventoryBalanceOnly: true
      }];
    });

    return [...fromCatalog, ...fromBalancesOnly];
  }, [balanceRows, includeUnassigned, isCatalogMode, products, warehouseFilter]);

  const productGroups = useMemo(
    () => ['all', ...Array.from(new Set(displayProducts.map(product => product.group))).sort((a, b) => String(a).localeCompare(String(b), 'vi'))],
    [displayProducts]
  );
  const distinctProductValues = (pick: (row: ProductRow) => string[]) => {
    const values = new Set<string>();
    for (const product of displayProducts) {
      for (const raw of pick(product as ProductRow)) {
        const value = String(raw || '').trim();
        if (value && value !== '-') values.add(value);
      }
    }
    return [...values].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
  };
  const productColors = useMemo(
    () => distinctProductValues(row => [row.mau]),
    [displayProducts]
  );
  const productFilms = useMemo(
    () => distinctProductValues(row => [row.mang]),
    [displayProducts]
  );
  const productNorms = useMemo(
    () => distinctProductValues(row => [row.doLiDm, row.dinhMucKg]),
    [displayProducts]
  );
  const normalizedSearch = searchText.trim();
  /** Index tìm kiếm dựng sẵn mỗi SP: bỏ dấu, 2.5 = 2,5, 2.5li = 2,5 ly = li 2.5… (utils/searchNormalize). */
  const productSearchIndexes = useMemo(() => {
    const map = new Map<string, ReturnType<typeof buildSearchIndex>>();
    for (const product of displayProducts) {
      const row = product as ProductRow;
      map.set(
        product.id,
        buildSearchIndex(
          `${row.code} ${row.newCode} ${row.amisCode} ${row.amisOldCode || ''} ${row.name} ${row.productionName || ''} ${row.nature} ${row.group} ${row.origin} ${formatProductNplSummary(row.nplItems)}`
        )
      );
    }
    return map;
  }, [displayProducts]);
  const filteredProducts = useMemo(() => {
    const query = normalizedSearch ? parseSearchQuery(normalizedSearch) : null;
    // Tên sản xuất đầy đủ có thể chứa cùng một số mét ở định mức và ở quy cách.
    // So khớp cả cụm để không lấy nhầm số mét trong phần định mức.
    const isFullProductionName = /\([^)]*\)/.test(normalizedSearch) && normalizedSearch.includes('-');
    const nameQuery = isFullProductionName ? buildSearchIndex(normalizedSearch).text.replace(/\s+/g, '') : '';
    const run = (searchMode: SearchMatchMode) =>
      displayProducts.filter(product => {
        const matchesWarehouse = matchesWarehouseFilter(product.warehouse, warehouseFilter, {
          includeUnassigned
        });
        const row = product as ProductRow;
        const matchesGroup = selectedGroup === 'all' || product.group === selectedGroup;
        const matchesColor = selectedColor === 'all' || String(row.mau || '').trim() === selectedColor;
        const matchesFilm = selectedFilm === 'all' || String(row.mang || '').trim() === selectedFilm;
        const matchesNorm =
          selectedNorm === 'all' ||
          [row.doLiDm, row.dinhMucKg].some(value => String(value || '').trim() === selectedNorm);
        if (!(matchesWarehouse && matchesGroup && matchesColor && matchesFilm && matchesNorm)) return false;
        if (!query || query.tokens.length === 0) return true;
        if (nameQuery) {
          return buildSearchIndex(row.productionName || '').text.replace(/\s+/g, '').includes(nameQuery);
        }
        const index = productSearchIndexes.get(product.id);
        return index ? matchSearchIndex(index, query, searchMode) : false;
      });
    let filtered = run('strict');
    // Chặt trước; không ra gì mới nới gần đúng (sai 1 ký tự chữ ≥ 5 ký tự) để không trả nhầm.
    if (query && query.tokens.length > 0 && filtered.length === 0) filtered = run('fuzzy');
    // Hiển thị tăng dần theo kg rồi số m (mét dài).
    return sortProductsByKgThenMeters(filtered);
  }, [displayProducts, includeUnassigned, isCatalogMode, normalizedSearch, productSearchIndexes, selectedColor, selectedFilm, selectedGroup, selectedNorm, warehouseFilter]);

  const totalProductQuantity = useMemo(
    () => displayProducts.reduce((sum, product) => sum + (parseProductSpecNumber(product.stock) ?? 0), 0),
    [displayProducts]
  );
  const productUnitCount = useMemo(
    () => new Set(displayProducts.map(product => product.unit).filter(unit => unit && unit !== '-')).size,
    [displayProducts]
  );
  const productNatureCount = useMemo(
    () => new Set(displayProducts.map(product => product.nature).filter(Boolean)).size,
    [displayProducts]
  );

  const conversionByProductId = useMemo(() => {
    const map = new Map<string, ProductConversionFactors>();
    productConversions.forEach(item => {
      if (item.sanPhamId && !map.has(item.sanPhamId)) map.set(item.sanPhamId, item);
    });
    return map;
  }, [productConversions]);

  const [areaMovements, setAreaMovements] = useState<Map<string, { inbound: number; outbound: number; incomplete: boolean }> | null>(null);
  useEffect(() => {
    if (!regionScope) return;
    let cancelled = false;
    setAreaMovements(null);
    const load = async () => {
      try {
        const urls = ['Miền Bắc', 'Miền Nam'].map(region => `/api/san-pham?format=table&mien=${encodeURIComponent(region)}`);
        const responses = await Promise.all([...urls.map(url => fetch(url)), fetch('/api/kho-hang/phieu-san-pham')]);
        const data = await Promise.all(responses.map(res => res.json()));
        if (responses.some(res => !res.ok)) throw new Error('Không tải được phiếu kho.');
        const index = buildMienCatalogIndex({ 'Miền Bắc': data[0].products as MienCatalogProduct[], 'Miền Nam': data[1].products as MienCatalogProduct[] });
        const totals = new Map<string, { inbound: number; outbound: number; incomplete: boolean }>();
        for (const row of (data[2].movements || []) as MienMovement[]) {
          const matched = matchMienMovement(index, row);
          if (matched.kind !== 'ok') continue;
          const id = matched.entry.product.id;
          const item = totals.get(id) || { inbound: 0, outbound: 0, incomplete: false };
          const area = Number(row.so_m2);
          if (!(area > 0) && Number(row.so_luong) !== 0) item.incomplete = true;
          else if (row.loai_phieu === 'xuat') item.outbound += area || 0;
          else item.inbound += area || 0;
          totals.set(id, item);
        }
        if (!cancelled) setAreaMovements(totals);
      } catch {
        if (!cancelled) { setAreaMovements(null); showAppToast('Không thể tải số liệu m² từ phiếu kho.', 'error'); }
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [regionScope, products]);

  const areaStockCells = (row: ProductRow, conversion?: ProductConversionFactors) => {
    const raw = row.openingStock === '-' || !String(row.openingStock).trim() ? null : Number(row.openingStock);
    let opening: number | null = raw !== null && Number.isFinite(raw) ? raw : null;
    if (opening !== null && opening !== 0 && normalizeProductUnit(row.unit) !== 'm2') {
      opening = conversion ? (normalizeProductUnit(row.unit) === 'Tấm' && conversion.dienTichM2
        ? opening * conversion.dienTichM2
        : convertProductQuantity(opening, row.unit, 'm2', conversion)
          ?? (normalizeProductUnit(row.unit) === 'Cuộn' && conversion.dienTichM2 ? opening * conversion.dienTichM2 : null)) : null;
    }
    const movement = areaMovements?.get(row.id);
    const format = (n: number | null) => n === null ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: 4 });
    if (!areaMovements || movement?.incomplete) return [format(opening), '—', '—', '—'];
    const inbound = movement?.inbound || 0, outbound = movement?.outbound || 0;
    return [format(opening), format(outbound), format(inbound), format(opening === null ? null : opening + inbound - outbound)];
  };

  const { paginatedItems: paginatedProducts, totalPages: productTotalPages } = usePagination(
    filteredProducts,
    productPage,
    productPageSize
  );
  const allPaginatedSelected =
    paginatedProducts.length > 0 && paginatedProducts.every(product => selectedProductIds.has(product.id));

  const selectedProducts = useMemo(
    () => products.filter(product => selectedProductIds.has(product.id)),
    [products, selectedProductIds]
  );

  useEffect(() => {
    setProductPage(1);
  }, [selectedColor, selectedFilm, selectedGroup, selectedNorm, normalizedSearch, warehouseFilter]);
  // Ở màn hình tồn theo ngày có thể có dòng chỉ phát sinh từ phiếu kho, chưa có
  // bản ghi danh mục. In QR phải dùng đúng các dòng đang hiển thị để checkbox,
  // ảnh xem trước và nút in luôn đồng nhất.
  const selectedPrintProducts = useMemo(
    () => displayProducts.filter(product => selectedProductIds.has(product.id)),
    [displayProducts, selectedProductIds]
  );
  const allFilteredSelected = filteredProducts.length > 0 && filteredProducts.every(product => selectedProductIds.has(product.id));

  const hasActiveFilters =
    selectedGroup !== 'all' ||
    selectedColor !== 'all' ||
    selectedFilm !== 'all' ||
    selectedNorm !== 'all' ||
    Boolean(searchText);

  const resetFilters = () => {
    setSelectedGroup('all');
    setSelectedColor('all');
    setSelectedFilm('all');
    setSelectedNorm('all');
    setSearchText('');
  };

  useEffect(() => {
    if (isSanPhamCatalog) return;
    let cancelled = false;

    const generateQrImages = async () => {
      const nextEntries = await Promise.all(
        displayProducts
          .filter(product => product.code)
          .map(async product => {
            try {
              const url = await QRCode.toDataURL(product.code, {
                errorCorrectionLevel: 'H',
                margin: 1,
                width: 160,
                color: {
                  dark: '#111111',
                  light: '#ffffff'
                }
              });
              return [product.id, url] as const;
            } catch {
              // Một mã dữ liệu lỗi không được chặn việc tạo QR cho các dòng còn lại.
              return null;
            }
          })
      );

      if (!cancelled) {
        setQrImages(Object.fromEntries(nextEntries.filter((entry): entry is readonly [string, string] => entry !== null)));
      }
    };

    if (displayProducts.length > 0) {
      generateQrImages();
    } else {
      setQrImages({});
    }

    return () => {
      cancelled = true;
    };
  }, [displayProducts, isSanPhamCatalog]);

  const toggleProduct = (productId: string) => {
    setSelectedProductIds(prev => {
      const next = new Set(prev);
      if (next.has(productId)) {
        next.delete(productId);
      } else {
        next.add(productId);
      }
      return next;
    });
  };

  const toggleFilteredProducts = () => {
    setSelectedProductIds(prev => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredProducts.forEach(product => next.delete(product.id));
      } else {
        filteredProducts.forEach(product => next.add(product.id));
      }
      return next;
    });
  };

  const handlePrintSelectedProductQr = () => {
    if (regionScope) { setProductError('Chức năng QR chưa hỗ trợ danh mục theo miền.'); return; }
    const printable = selectedPrintProducts.filter(product => String(product.code || '').trim());
    if (printable.length === 0) {
      setProductActionMessage('Vui lòng tích chọn ít nhất một sản phẩm có mã SP để in QR.');
      return;
    }

    const next: Record<string, string> = {};
    printable.forEach(product => {
      next[product.id] = printQtyById[product.id] || '1';
    });
    setProductActionMessage('');
    setPrintQtyById(next);
    setBulkPrintQty('1');
    setPrintQtyError('');
    setShowPrintQtyModal(true);
  };

  const handleApplyBulkPrintQty = () => {
    const qty = String(Math.max(1, parsePrintCopyCount(bulkPrintQty) || 1));
    setBulkPrintQty(qty);
    setPrintQtyById(prev => {
      const next = { ...prev };
      selectedPrintProducts.forEach(product => {
        if (!String(product.code || '').trim()) return;
        next[product.id] = qty;
      });
      return next;
    });
  };

  const executePrintQrLabels = async (labels: ProductQrPrintLabel[]) => {
    if (labels.length === 0) throw new Error('Chưa chọn mã QR để in.');

    const imageEntries = await Promise.all(
      labels.map(async label => [label.qrPayload, await createQrDataUrl(label.qrPayload)] as const)
    );
    const markPrintedResponse = await fetch('/api/ma-san-pham/danh-dau-in', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codes: labels.map(label => label.qrPayload) })
    });
    const markPrintedData = await markPrintedResponse.json().catch(() => ({}));
    if (!markPrintedResponse.ok) {
      throw new Error(markPrintedData.error || 'Không thể lưu lịch sử in QR.');
    }

    setPrintQrImages(Object.fromEntries(imageEntries));
    setPrintQrLabels(labels);
    window.setTimeout(() => {
      void waitForPrintImagesReady().then(() => window.print());
    }, 80);
  };

  const handlePrintProductDetailCodes = async (product: ProductRow, codes: ProductDetailCode[]) => {
    setIsGeneratingPrintQr(true);
    try {
      await executePrintQrLabels(codes.map((record, index) => ({
        key: `${product.id}-${index}-${record.ma_sp_day_du}`,
        product,
        qrPayload: record.ma_sp_day_du
      })));
    } finally {
      setIsGeneratingPrintQr(false);
    }
  };

  const handleConfirmPrintQrLabels = async () => {
    if (regionScope) { setProductError('Chức năng này chưa hỗ trợ danh mục theo miền.'); return; }
    setPrintQtyError('');
    const items = selectedPrintProducts
      .map(product => ({
        sanPhamId: product.id,
        soLuongTem: parsePrintCopyCount(printQtyById[product.id] ?? '0')
      }))
      .filter(item => item.sanPhamId && item.soLuongTem > 0);
    if (items.length === 0) {
      setPrintQtyError('Nhập số lượng (> 0) cho ít nhất một mã SP.');
      return;
    }
    setIsGeneratingPrintQr(true);
    try {
      const response = await fetch('/api/ma-qr-hang-hoa/cap-moi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Không thể cấp mã QR mới.');
      const records: Array<Record<string, unknown>> = Array.isArray(data.records) ? data.records : [];
      const labels: WarehouseProductQrPrintLabel[] = records.map(record => ({
        key: String(record.id ?? record.ma_qr ?? ''),
        payload: String(record.ma_qr ?? '').trim(),
        productCode: String(record.ma_sp_goc ?? '').trim(),
        productName: String(record.ten_sp ?? '').trim() || '-'
      })).filter(label => Boolean(label.key && label.payload && label.productCode));
      if (labels.length !== totalPrintCopies) {
        throw new Error('CSDL trả về thiếu mã QR. Chưa thể mở tem để in.');
      }
      setCatalogQrPrintLabels(labels);
      setShowPrintQtyModal(false);
      setCatalogQrPrintOpen(true);
    } catch (reason: unknown) {
      setPrintQtyError(reason instanceof Error ? reason.message : 'Không thể cấp mã QR mới.');
    } finally {
      setIsGeneratingPrintQr(false);
    }
  };

  const handlePrintIssuedGoodsQrCodes = async (codes: ProductIssuedQrCode[]) => {
    const labels: WarehouseProductQrPrintLabel[] = codes
      .map(code => ({
        key: code.id || code.ma_qr,
        payload: code.ma_qr,
        productCode: code.ma_sp_goc,
        productName: viewingProduct?.name || '-'
      }))
      .filter(label => Boolean(label.key && label.payload && label.productCode));
    if (labels.length !== codes.length) throw new Error('Có mã QR không hợp lệ, không thể in lại.');
    setCatalogQrPrintLabels(labels);
    setCatalogQrPrintOpen(true);
  };

  const totalPrintCopies = useMemo(
    () =>
      selectedPrintProducts.reduce((sum, product) => {
        if (!String(product.code || '').trim()) return sum;
        return sum + parsePrintCopyCount(printQtyById[product.id] ?? '0');
      }, 0),
    [printQtyById, selectedPrintProducts]
  );

  const handleBulkDeleteProducts = async () => {
    if (selectedProducts.length === 0) return;

    const label =
      selectedProducts.length === 1
        ? `"${selectedProducts[0].code || selectedProducts[0].name}"`
        : `${selectedProducts.length} sản phẩm`;

    if (!window.confirm(`Bạn có chắc muốn xóa ${label}? Hành động này không thể hoàn tác.`)) {
      return;
    }

    setIsDeletingProducts(true);
    setProductActionMessage('');
    setProductError('');

    try {
      const res = await fetch(`/api/san-pham${regionScope ? `?scope=${regionScope}` : ''}`, {
        method: 'DELETE',
        headers: productApiHeaders(),
        body: JSON.stringify({ ids: selectedProducts.map(product => product.id) })
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Không thể xóa sản phẩm đã chọn.');
      }

      setSelectedProductIds(new Set());
      setProductActionMessage(`Đã xóa ${data.deleted ?? selectedProducts.length} sản phẩm.`);
      await loadProducts();
      if (isSanPhamCatalog) await loadProductConversions();
    } catch (error: any) {
      setProductError(error.message || 'Không thể xóa sản phẩm đã chọn.');
    } finally {
      setIsDeletingProducts(false);
    }
  };

  const defaultReassignWarehouseName = useMemo(
    () => resolveGoodsWarehouseName(warehouseOptions),
    [warehouseOptions]
  );
  const filteredCatalogProducts = useMemo(
    () => filteredProducts.filter(product => !product.inventoryBalanceOnly),
    [filteredProducts]
  );

  const openWarehouseReassignModal = () => {
    if (!canEdit || filteredCatalogProducts.length === 0) return;
    setReassignWarehouseName(prev => prev || defaultReassignWarehouseName || warehouseOptions[0] || '');
    setProductError('');
    setIsWarehouseReassignOpen(true);
  };

  const handleReassignFilteredWarehouse = async () => {
    if (regionScope) { setProductError('Chức năng này chưa hỗ trợ danh mục theo miền.'); return; }
    if (!canEdit || filteredCatalogProducts.length === 0) return;

    const warehouseName = reassignWarehouseName.trim();
    if (!warehouseName) {
      setProductError('Vui lòng chọn tên kho để sửa cột Kho.');
      return;
    }

    const targetKey = normalizeWarehouseName(warehouseName);
    const productsToUpdate = filteredCatalogProducts.filter(
      product => normalizeWarehouseName(product.warehouse) !== targetKey
    );

    if (productsToUpdate.length === 0) {
      setProductActionMessage(`Tất cả ${filteredCatalogProducts.length} sản phẩm đang lọc đã ở "${warehouseName}".`);
      setIsWarehouseReassignOpen(false);
      return;
    }

    if (
      !window.confirm(
        `Đổi cột Kho của ${productsToUpdate.length} sản phẩm đang lọc thành "${warehouseName}"?`
      )
    ) {
      return;
    }

    setIsReassigningWarehouse(true);
    setProductActionMessage('');
    setProductError('');

    try {
      const res = await fetch(`/api/san-pham${regionScope ? `?scope=${regionScope}` : ''}`, {
        method: 'PATCH',
        headers: productApiHeaders(),
        body: JSON.stringify({
          ids: productsToUpdate.map(product => product.id),
          warehouse: warehouseName
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Không thể đổi kho theo bộ lọc.');
      }
      setProductActionMessage(
        data.updated
          ? `Đã đổi cột Kho của ${data.updated} sản phẩm đang lọc sang ${data.ten_kho || warehouseName}.`
          : `Không còn sản phẩm đang lọc cần đổi kho.`
      );
      setIsWarehouseReassignOpen(false);
      await loadProducts();
    } catch (error: any) {
      setProductError(error.message || 'Không thể đổi kho theo bộ lọc.');
    } finally {
      setIsReassigningWarehouse(false);
    }
  };

  const isInventoryHeader = Boolean(warehouseFilter);
  const summaryStats = isCatalogMode
    ? [
        ['Sản phẩm', displayProducts.length],
        ['Nhóm VTHH', productGroups.length > 0 ? productGroups.length - 1 : 0],
        ['Đơn vị', productUnitCount || productNatureCount]
      ]
    : [
        ['Mã SP', displayProducts.length],
        ['Tổng SL', formatNumber(totalProductQuantity, 2)],
        ['Đơn vị', productUnitCount]
      ];

  return (
    <div className="w-full space-y-4">
      {isSanPhamCatalog ? (
        <>
          {!regionScope && <section className="flex flex-wrap items-center justify-end gap-2 rounded-2xl border-2 border-zinc-900/10 bg-white p-3 shadow-sm">
            {!regionScope && <>
            <button
              type="button"
              onClick={handleDownloadProductCatalogTemplate}
              disabled={isImportingProductCatalog || isLoadingProducts}
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-extrabold text-zinc-700 transition hover:border-zinc-400 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60"
              title="Mẫu Excel danh mục SP khớp cột bảng / form / DB san_pham"
            >
              <Download className="h-4 w-4" />
              Tải mẫu Excel SP
            </button>
            {canCreate || canEdit ? (
              <button
                type="button"
                onClick={() => catalogFileInputRef.current?.click()}
                disabled={isImportingProductCatalog || isLoadingProducts}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-extrabold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isImportingProductCatalog ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                {isImportingProductCatalog ? 'Đang nhập...' : 'Tải Excel SP lên'}
              </button>
            ) : null}
            <input
              ref={catalogFileInputRef}
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={event => void handleImportProductCatalog(event.target.files?.[0])}
            />
            {canCreate || canEdit ? (
              <button
                type="button"
                onClick={downloadProductConversionExcelTemplate}
                disabled={isImportingConversions || isLoadingProducts}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 text-xs font-extrabold text-blue-700 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                Tải mẫu Quy đổi
              </button>
            ) : null}
            {canCreate || canEdit ? (
              <button
                type="button"
                onClick={() => conversionFileInputRef.current?.click()}
                disabled={isImportingConversions || isLoadingProducts}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-extrabold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isImportingConversions ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                {isImportingConversions ? 'Đang nhập...' : 'Tải Excel Quy đổi'}
              </button>
            ) : null}
            <input
              ref={conversionFileInputRef}
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={event => void handleImportConversions(event.target.files?.[0])}
            />
            </>}
            {canCreate ? (
              <button
                type="button"
                onClick={openProductCreate}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#ef1b2d] px-3 text-xs font-extrabold text-white transition hover:bg-[#b30d1c]"
              >
                <Plus className="h-4 w-4" />
                Thêm mới
              </button>
            ) : null}
          </section>}

          {!regionScope && <>
          <TableToolbar
            isLoading={isLoadingProducts}
            hasActiveFilters={hasActiveFilters}
            onResetFilters={resetFilters}
            loadError={productError}
            actionMessage={productActionMessage}
          >
            <TableSearchInput
              value={searchText}
              onChange={setSearchText}
              placeholder="Tìm mã, tên, nhóm, nguồn gốc..."
              disabled={isLoadingProducts || products.length === 0}
            />
            <FilterCombobox label="Nhóm" options={productGroups.filter(group => group !== 'all')} value={selectedGroup} onChange={setSelectedGroup} searchPlaceholder="Tìm nhóm..." compact />
            <FilterCombobox label="Màu" options={productColors} value={selectedColor} onChange={setSelectedColor} searchPlaceholder="Tìm màu..." compact />
            <FilterCombobox label="Màng" options={productFilms} value={selectedFilm} onChange={setSelectedFilm} searchPlaceholder="Tìm màng..." compact />
            <FilterCombobox label="ĐM" options={productNorms} value={selectedNorm} onChange={setSelectedNorm} searchPlaceholder="Tìm ĐM..." compact />
          </TableToolbar>

          <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white px-4 py-3 shadow-sm">
            <p className="text-xs font-semibold text-zinc-500">{selectedProducts.length > 0 ? `Đã chọn ${selectedProducts.length} sản phẩm` : `Hiển thị ${filteredProducts.length} sản phẩm`}</p>
            <div className="flex flex-wrap items-center gap-2">
              {!regionScope && canEdit ? (
                <button
                  type="button"
                  onClick={() => void handleSyncOpeningStock()}
                  disabled={isSyncingOpeningStock}
                  className="flex h-11 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-xs font-black text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSyncingOpeningStock ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  {isSyncingOpeningStock ? 'Đang đồng bộ...' : 'Đồng bộ'}
                </button>
              ) : null}
              {!regionScope && <>
              <button
                type="button"
                onClick={handleDownloadProductCatalogTemplate}
                disabled={isLoadingProducts || isImportingProductCatalog}
                className="flex h-11 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-black text-zinc-700 transition hover:border-zinc-950 disabled:cursor-not-allowed disabled:opacity-50"
                title="Mẫu cột bảng /san-pham — ô trống vẫn đẩy lên được"
              >
                <Download className="h-4 w-4" />
                Tải mẫu Excel
              </button>
              {canCreate || canEdit ? (
                <button
                  type="button"
                  onClick={() => catalogFileInputRef.current?.click()}
                  disabled={isLoadingProducts || isImportingProductCatalog}
                  className="flex h-11 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-xs font-black text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isImportingProductCatalog ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  {isImportingProductCatalog ? 'Đang nhập...' : 'Tải Excel lên'}
                </button>
              ) : null}
              <button
                type="button"
                onClick={handleDownloadBulkProductComponentsTemplate}
                disabled={isLoadingProducts}
                className="flex h-11 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-black text-zinc-700 transition hover:border-zinc-950 disabled:cursor-not-allowed disabled:opacity-50"
                title="Mẫu định mức thành phần NVL (không phải danh mục SP)"
              >
                <Download className="h-4 w-4" />
                Mẫu định mức NVL
              </button>
              {canEdit ? (
                <button
                  type="button"
                  onClick={() => bulkComponentsFileInputRef.current?.click()}
                  disabled={isLoadingProducts || isImportingBulkProductComponents}
                  className="flex h-11 items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-4 text-xs font-black text-amber-800 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isImportingBulkProductComponents ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  {isImportingBulkProductComponents ? 'Đang nhập...' : 'Nhập định mức NVL'}
                </button>
              ) : null}
              <input
                ref={bulkComponentsFileInputRef}
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                onChange={event => handleImportBulkProductComponents(event.target.files?.[0])}
              />
              </>}
              <button
                type="button"
                onClick={togglePaginatedProducts}
                disabled={paginatedProducts.length === 0}
                className="h-11 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-black text-zinc-700 transition hover:border-zinc-950 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {allPaginatedSelected ? 'Bỏ chọn trang này' : 'Chọn trang này'}
              </button>
              {canDelete ? (
                <button
                  type="button"
                  onClick={handleBulkDeleteProducts}
                  disabled={selectedProducts.length === 0 || isDeletingProducts}
                  className="flex h-11 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 text-xs font-black text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isDeletingProducts ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  {isDeletingProducts ? 'Đang xóa...' : 'Xóa đã chọn'}
                </button>
              ) : null}
              {!regionScope && <button
                type="button"
                onClick={handlePrintSelectedProductQr}
                disabled={selectedProducts.length === 0}
                className="flex h-11 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-5 text-xs font-black text-white transition hover:bg-[#b30d1c] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <QrCode className="h-4 w-4" />
                In QR đã chọn
              </button>}
            </div>
          </section>
          </>}

          {regionScope && (
            <section className="rounded-2xl border-2 border-zinc-900/10 bg-white p-3 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <TableSearchInput value={searchText} onChange={setSearchText} placeholder="Tìm mã, tên, nhóm, nguồn gốc..." disabled={isLoadingProducts || products.length === 0} />
                <FilterCombobox label="Nhóm" options={productGroups.filter(group => group !== 'all')} value={selectedGroup} onChange={setSelectedGroup} searchPlaceholder="Tìm nhóm..." compact />
                <FilterCombobox label="Màu" options={productColors} value={selectedColor} onChange={setSelectedColor} searchPlaceholder="Tìm màu..." compact />
                <FilterCombobox label="Màng" options={productFilms} value={selectedFilm} onChange={setSelectedFilm} searchPlaceholder="Tìm màng..." compact />
                <FilterCombobox label="ĐM" options={productNorms} value={selectedNorm} onChange={setSelectedNorm} searchPlaceholder="Tìm ĐM..." compact />
                {hasActiveFilters && <button type="button" onClick={resetFilters} className="h-10 shrink-0 whitespace-nowrap rounded-xl border border-zinc-200 px-3 text-xs font-bold text-zinc-600">Xóa lọc</button>}
                <span className="shrink-0 whitespace-nowrap px-2 text-xs font-semibold text-zinc-500">{selectedProducts.length > 0 ? `Đã chọn ${selectedProducts.length} sản phẩm` : `Hiển thị ${filteredProducts.length} sản phẩm`}</span>
                <button type="button" onClick={togglePaginatedProducts} disabled={paginatedProducts.length === 0} className="h-10 shrink-0 whitespace-nowrap rounded-xl border border-zinc-200 px-3 text-xs font-black text-zinc-700 disabled:opacity-50">{allPaginatedSelected ? 'Bỏ chọn trang này' : 'Chọn trang này'}</button>
                {canDelete && <button type="button" onClick={handleBulkDeleteProducts} disabled={selectedProducts.length === 0 || isDeletingProducts} className="flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-black text-rose-700 disabled:opacity-50"><Trash2 className="h-4 w-4" />{isDeletingProducts ? 'Đang xóa...' : 'Xóa đã chọn'}</button>}
                {canCreate && <button type="button" onClick={openProductCreate} className="flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#ef1b2d] px-3 text-xs font-black text-white hover:bg-[#b30d1c]"><Plus className="h-4 w-4" />Thêm mới</button>}
              </div>
              {productError && <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">{productError}</p>}
              {productActionMessage && <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">{productActionMessage}</p>}
            </section>
          )}

          <div className="relative">
            {isLoadingProducts && (
              <div className="absolute inset-0 z-40 flex items-center justify-center rounded-2xl bg-gradient-to-br from-zinc-950/10 via-zinc-950/5 to-transparent backdrop-blur-md transition-opacity duration-300">
                <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-zinc-200/50 bg-white px-8 py-6 shadow-lg">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#ef1b2d]/10 to-[#ef1b2d]/5">
                    <Loader2 className="h-7 w-7 animate-spin text-[#ef1b2d]" />
                  </div>
                  <p className="text-sm font-bold text-zinc-900">Đang tải dữ liệu...</p>
                  <p className="text-[11px] font-medium text-zinc-500">Vui lòng chờ</p>
                </div>
              </div>
            )}
            <TableShell minWidthClassName="min-w-[2940px]">
              <TableHead>
                <TableHeadCell align="center" className="w-14">
                  <input
                    type="checkbox"
                    checked={allPaginatedSelected}
                    onChange={togglePaginatedProducts}
                    className="h-4 w-4 accent-[#ef1b2d]"
                    aria-label="Chọn tất cả sản phẩm đang lọc"
                  />
                </TableHeadCell>
                <TableHeadCell className="min-w-[180px]">Mã AMIS</TableHeadCell>
                <TableHeadCell className="min-w-[260px]">Tên sản phẩm</TableHeadCell>
                <TableHeadCell align="center">Tồn đầu{regionScope ? ' (m²)' : ''}</TableHeadCell>
                <TableHeadCell align="center">Xuất{regionScope ? ' (m²)' : ''}</TableHeadCell>
                <TableHeadCell align="center">Nhập{regionScope ? ' (m²)' : ''}</TableHeadCell>
                <TableHeadCell align="center">Tồn cuối{regionScope ? ' (m²)' : ''}</TableHeadCell>
                <TableHeadCell className="min-w-[260px]">Tên sản xuất</TableHeadCell>
                <TableHeadCell className="min-w-[140px] whitespace-nowrap">ĐM</TableHeadCell>
                <TableHeadCell align="center" className="min-w-[140px] whitespace-nowrap">Nhóm</TableHeadCell>
                <TableHeadCell align="center" className="min-w-[100px] whitespace-nowrap">Đơn vị</TableHeadCell>
                <TableHeadCell align="center" className="whitespace-nowrap">Rộng tấm (m)</TableHeadCell>
                <TableHeadCell align="center" className="whitespace-nowrap">Dài tấm (m)</TableHeadCell>
                <TableHeadCell align="center" className="whitespace-nowrap">Rộng cuộn (m)</TableHeadCell>
                <TableHeadCell align="center" className="whitespace-nowrap">Dài cuộn (m)</TableHeadCell>
                <TableHeadCell align="center" className="whitespace-nowrap">Diện tích (m²)</TableHeadCell>
                <TableHeadCell align="center" className="whitespace-nowrap">Khối lượng (kg/m)</TableHeadCell>
                <TableHeadCell align="center" className="whitespace-nowrap">Khối lượng (kg/m²)</TableHeadCell>
                <TableHeadCell align="center" className="whitespace-nowrap">Khối lượng (kg/tấm)</TableHeadCell>
                <TableHeadCell align="center" className="whitespace-nowrap">Khối lượng (kg/cây)</TableHeadCell>
                <TableHeadCell align="center" className="whitespace-nowrap">Khối lượng (kg/cuộn)</TableHeadCell>
                <TableHeadCell align="center" className="sticky right-0 z-10 border-l border-zinc-800 bg-zinc-950">
                  Thao tác
                </TableHeadCell>
              </TableHead>
              <TableBody>
                {paginatedProducts.map(product => {
                  const row = product as ProductRow;
                  const conversion = conversionByProductId.get(row.id);
                  const stockCells = regionScope ? areaStockCells(row, conversion) : [row.openingStock, row.outbound, row.inbound, row.stock].map(value => formatProductScreenNumber(value));
                  const rowSpan = 1;
                  /** Cột Tên sản xuất: ten_san_xuat canonical, fallback ten_san_xuat legacy / compose. */
                  const displayProductionName =
                    row.productionName ||
                    composeProductionDisplayName(
                      {
                        tenGoc: row.tenGoc || row.productionName,
                        mau: row.mau,
                        np: row.np,
                        tcmn: row.tcmn,
                        giaRe: row.giaRe,
                        off: row.off,
                        doLi: row.doLi,
                        doLiDm: row.doLiDm,
                        dinhMucKg: row.dinhMucKg,
                        zem: row.zem,
                        soSong: row.soSong,
                        tcmb: row.tcmb ? 'TCMB' : '',
                        doDayM: row.doDayM,
                        doDaiM: row.doDaiM,
                        mang: row.mang,
                        hangPhe: row.hangPhe
                      },
                      row.group
                    ) ||
                    '-';
                  return (
                    <React.Fragment key={row.id || `${row.code}-${row.name}`}>
                      <tr className="border-t-2 border-zinc-300 bg-white transition-colors hover:bg-emerald-50/40">
                        <td rowSpan={rowSpan} className="px-3 py-3.5 text-center align-middle">
                          <input
                            type="checkbox"
                            checked={selectedProductIds.has(row.id)}
                            onChange={() => toggleProduct(row.id)}
                            className="h-4 w-4 accent-[#ef1b2d]"
                            aria-label={`Chọn in QR ${productAmisDisplayCode(row)}`}
                          />
                        </td>
                        <td rowSpan={rowSpan} className="px-4 py-3.5 align-middle font-black text-zinc-950">
                          {productAmisDisplayCode(row)}
                          {row.amisOldCode && row.amisOldCode !== productAmisDisplayCode(row) ? (
                            <div className="mt-0.5 text-[11px] font-semibold text-zinc-400">
                              Gốc: {row.amisOldCode}
                            </div>
                          ) : null}
                        </td>
                        <td rowSpan={rowSpan} className="px-4 py-3.5 align-middle">
                          <div className="font-black text-zinc-950">{row.name || '-'}</div>
                          {row.description ? (
                            <div className="mt-0.5 max-w-sm truncate text-xs font-semibold text-zinc-400">
                              {row.description}
                            </div>
                          ) : null}
                        </td>
                        {stockCells.map((value, index) => <td key={index} className="px-3 py-3.5 text-center font-mono font-bold text-zinc-700">{value}</td>)}
                        <td rowSpan={rowSpan} className="px-4 py-3.5 align-middle font-bold text-zinc-700">
                          {displayProductionName}
                        </td>
                        <td rowSpan={rowSpan} className="whitespace-nowrap px-3 py-3.5 align-middle font-mono text-xs font-bold text-amber-800">
                          {row.doLiDm || row.dinhMucKg ? (
                            <div className="space-y-0.5">
                              {row.doLiDm ? <div>{row.doLiDm}</div> : null}
                              {row.dinhMucKg ? <div className="text-emerald-700">{row.dinhMucKg}</div> : null}
                            </div>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td rowSpan={rowSpan} className="whitespace-nowrap px-4 py-3.5 text-center align-middle font-bold text-zinc-700">
                          {row.group}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-center font-bold text-zinc-700">{row.unit}</td>
                        {([
                          conversion?.khoTamRongM, conversion?.khoTamDaiM,
                          conversion?.khoCuonRongM, conversion?.khoCuonDaiM,
                          conversion?.dienTichM2, conversion?.trongLuongKgMDai,
                          conversion?.trongLuongKgM2,
                          isBarUnit(row.unit) ? null : conversion?.trongLuongKgTam,
                          isBarUnit(row.unit) ? barWeightKg(conversion) : null,
                          conversion?.trongLuongKgCuon
                        ]).map((value, index) => (
                          <td key={index} rowSpan={rowSpan} className="whitespace-nowrap px-3 py-3.5 text-center align-middle font-mono text-xs font-semibold text-zinc-700">
                            {value == null || String(value).trim() === ''
                              ? '—'
                              : Number.isFinite(Number(value))
                                ? formatProductScreenNumber(value, index <= 3 ? 2 : 4)
                                : String(value)}
                          </td>
                        ))}
                        <td
                          rowSpan={rowSpan}
                          className="sticky right-0 z-10 border-l border-zinc-100 bg-white px-3 py-3.5 align-middle"
                        >
                          <RowActionsMenu label={`Thao tác ${row.code || row.name}`}>
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => openProductView(row)}
                                title="Xem"
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition hover:bg-zinc-50"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              {canEdit ? (
                                <button
                                  type="button"
                                  onClick={() => openProductEdit(row)}
                                  title="Sửa"
                                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-[#ef1b2d] transition hover:bg-red-50"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                              ) : null}
                              {canDelete ? (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProduct(row)}
                                  disabled={deletingProductId === row.id}
                                  title="Xóa"
                                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {deletingProductId === row.id ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-4 w-4" />
                                  )}
                                </button>
                              ) : null}
                            </div>
                          </RowActionsMenu>
                        </td>
                      </tr>
                    </React.Fragment>
                  );
                })}
                {!isLoadingProducts && filteredProducts.length === 0 && (
                  <TableEmptyRow colSpan={22}>Không có sản phẩm phù hợp bộ lọc.</TableEmptyRow>
                )}
              </TableBody>
            </TableShell>
          </div>

          {filteredProducts.length > 0 && (
            <div className="mt-4 flex justify-center rounded-2xl border-2 border-zinc-900/10 bg-white shadow-sm">
              <TablePagination
                totalRecords={filteredProducts.length}
                currentPage={productPage}
                totalPages={productTotalPages}
                pageSize={productPageSize}
                onPageChange={setProductPage}
                onPageSizeChange={size => {
                  setProductPageSize(size);
                  setProductPage(1);
                }}
                noBorderTop={true}
              />
            </div>
          )}
        </>
      ) : (
        <>
          {/* Kho hàng / tồn theo ngày — giữ layout hiện tại */}
          <section className="rounded-2xl border-2 border-zinc-900/10 bg-white p-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              {topControls}
              {topControls ? <div className="hidden h-8 w-px shrink-0 bg-zinc-200 lg:block" aria-hidden /> : null}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadProductCatalogTemplate}
                  disabled={isImportingProductCatalog || isLoadingProducts}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-extrabold text-zinc-700 transition hover:border-zinc-400 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Download className="h-4 w-4" />
                  Tải mẫu Excel SP
                </button>
                {canCreate || canEdit ? (
                  <button
                    type="button"
                    onClick={() => catalogFileInputRef.current?.click()}
                    disabled={isImportingProductCatalog || isLoadingProducts}
                    className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-extrabold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isImportingProductCatalog ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    {isImportingProductCatalog ? 'Đang nhập...' : 'Tải Excel SP lên'}
                  </button>
                ) : null}
                <input
                  ref={catalogFileInputRef}
                  type="file"
                  accept=".xlsx,.xls"
                  className="hidden"
                  onChange={event => void handleImportProductCatalog(event.target.files?.[0])}
                />
                {canCreate ? (
                  <button
                    type="button"
                    onClick={openProductCreate}
                    className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#ef1b2d] px-3 text-xs font-extrabold text-white transition hover:bg-[#b30d1c]"
                  >
                    <Plus className="h-4 w-4" />
                    Thêm mới
                  </button>
                ) : null}
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <TableSearchInput
                value={searchText}
                onChange={setSearchText}
                placeholder="Tìm mã, tên, nhóm..."
                disabled={isLoadingProducts || products.length === 0}
              />
              <FilterCombobox label="Nhóm" options={productGroups.filter(group => group !== 'all')} value={selectedGroup} onChange={setSelectedGroup} searchPlaceholder="Tìm nhóm..." compact />
              <FilterCombobox label="Màu" options={productColors} value={selectedColor} onChange={setSelectedColor} searchPlaceholder="Tìm màu..." compact />
              <FilterCombobox label="Màng" options={productFilms} value={selectedFilm} onChange={setSelectedFilm} searchPlaceholder="Tìm màng..." compact />
              <FilterCombobox label="ĐM" options={productNorms} value={selectedNorm} onChange={setSelectedNorm} searchPlaceholder="Tìm ĐM..." compact />
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="flex h-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs font-black text-zinc-600 transition hover:border-[#ef1b2d] hover:text-[#ef1b2d]"
                >
                  Xóa lọc
                </button>
              ) : null}
            </div>
            {productError ? (
              <p className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">{productError}</p>
            ) : null}
            {productActionMessage ? (
              <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">
                {productActionMessage}
              </p>
            ) : null}
          </section>

          <section className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-zinc-900/10 bg-white p-3 shadow-sm">
            <button
              type="button"
              onClick={handlePrintSelectedProductQr}
              disabled={selectedPrintProducts.length === 0 || isLoadingProducts}
              className="flex h-10 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 text-xs font-black text-sky-700 transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <QrCode className="h-4 w-4" />
              In mã QR
            </button>
            {canEdit && filteredCatalogProducts.length > 0 ? (
              <button
                type="button"
                onClick={openWarehouseReassignModal}
                disabled={isReassigningWarehouse || isLoadingProducts || warehouseOptions.length === 0}
                className="flex h-10 items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3 text-xs font-black text-violet-800 transition hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isReassigningWarehouse ? <Loader2 className="h-4 w-4 animate-spin" /> : <Warehouse className="h-4 w-4" />}
                {isReassigningWarehouse ? 'Đang đổi kho...' : 'Đổi kho theo bộ lọc'}
              </button>
            ) : null}
            {canDelete ? (
              <button
                type="button"
                onClick={handleBulkDeleteProducts}
                disabled={selectedProducts.length === 0 || isDeletingProducts}
                className="flex h-10 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-black text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isDeletingProducts ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                {isDeletingProducts ? 'Đang xóa...' : 'Xóa đã chọn'}
              </button>
            ) : null}
          </section>

          <TableShell minWidthClassName={isCatalogMode ? 'min-w-[1400px]' : 'min-w-[1250px]'}>
            <TableHead>
              <TableHeadCell align="center" className="w-14">
                <input
                  type="checkbox"
                  checked={allFilteredSelected}
                  onChange={toggleFilteredProducts}
                  className="h-4 w-4 accent-[#ef1b2d]"
                  aria-label="Chọn tất cả sản phẩm đang lọc"
                />
              </TableHeadCell>
              <TableHeadCell>Mã SP</TableHeadCell>
              <TableHeadCell align="center">Mã QR</TableHeadCell>
              <TableHeadCell>Tên sản phẩm</TableHeadCell>
              <TableHeadCell>Tính chất</TableHeadCell>
              <TableHeadCell align="center">Nhóm</TableHeadCell>
              <TableHeadCell align="center">Đơn vị</TableHeadCell>
              <TableHeadCell align="center">Kho</TableHeadCell>
              <TableHeadCell align="center">Tổng TL (kg)</TableHeadCell>
              {isCatalogMode ? (
                <>
                  <TableHeadCell align="center">Tồn đầu</TableHeadCell>
                  <TableHeadCell align="center">Nhập</TableHeadCell>
                  <TableHeadCell align="center">Xuất</TableHeadCell>
                  <TableHeadCell align="center">Tồn</TableHeadCell>
                  <TableHeadCell align="center">Tồn tối thiểu</TableHeadCell>
                </>
              ) : (
                <TableHeadCell align="center">Tổng SL</TableHeadCell>
              )}
              <TableHeadCell align="center" className="sticky right-0 z-10 bg-[#ef1b2d]">
                Thao tác
              </TableHeadCell>
            </TableHead>
            <TableBody>
              {filteredProducts.map(product => (
                <React.Fragment key={`${product.code}-${product.name}`}>
                  <TableRow className="group">
                    <td className="px-3 py-3.5 text-center">
                      <input
                        type="checkbox"
                        checked={selectedProductIds.has(product.id)}
                        onChange={() => toggleProduct(product.id)}
                        className="h-4 w-4 accent-[#ef1b2d]"
                        aria-label={`Chọn in QR ${product.code}`}
                      />
                    </td>
                    <td className="px-4 py-3.5 font-black text-zinc-950">{product.code || '-'}</td>
                    <td className="px-3 py-3.5">
                      {qrImages[product.id] ? (
                        <div className="relative mx-auto h-14 w-14 rounded-lg border border-zinc-200 bg-white p-1">
                          <img src={qrImages[product.id]} alt={`QR ${product.code}`} className="h-full w-full" />
                        </div>
                      ) : (
                        <span className="text-xs font-semibold text-zinc-300">Đang tạo</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-black text-zinc-950">{product.name || '-'}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge label={product.nature} color="rose" />
                    </td>
                    <td className="px-4 py-3.5 text-center font-bold text-zinc-700">{product.group}</td>
                    <td className="px-4 py-3.5 text-center font-bold text-zinc-700">{product.unit}</td>
                    <td className="px-4 py-3.5 text-center font-bold text-zinc-700">{product.warehouse || '—'}</td>
                    <td className="px-3 py-3.5 text-center font-mono font-bold text-emerald-800">
                      {formatProductSpecDisplay(product.totalWeight)}
                    </td>
                    {isCatalogMode ? (
                      <>
                        <td className="px-3 py-3.5 text-center font-mono font-bold text-zinc-700">{product.openingStock}</td>
                        <td className="px-3 py-3.5 text-center font-mono font-bold text-zinc-700">{product.inbound}</td>
                        <td className="px-3 py-3.5 text-center font-mono font-bold text-zinc-700">{product.outbound}</td>
                        <td className="px-3 py-3.5 text-center font-mono font-bold text-zinc-700">{product.stock}</td>
                        <td className="px-3 py-3.5 text-center font-mono font-bold text-zinc-700">{product.minStock}</td>
                      </>
                    ) : (
                      <td className="px-3 py-3.5 text-center font-mono font-bold text-zinc-700">{product.stock}</td>
                    )}
                    <td className="sticky right-0 z-[1] bg-white px-3 py-3.5 transition group-hover:bg-red-50/40">
                      <RowActionsMenu label={`Thao tác ${product.code || product.name}`}>
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => openProductView(product)}
                            title="Xem"
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition hover:bg-zinc-50"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {canEdit ? (
                            <button
                              type="button"
                              onClick={() => openProductEdit(product)}
                              title="Sửa"
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-[#ef1b2d] transition hover:bg-red-50"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          ) : null}
                          {canDelete ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(product)}
                              disabled={deletingProductId === product.id}
                              title="Xóa"
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {deletingProductId === product.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Trash2 className="h-4 w-4" />
                              )}
                            </button>
                          ) : null}
                        </div>
                      </RowActionsMenu>
                    </td>
                  </TableRow>
                </React.Fragment>
              ))}
              {!isLoadingProducts && filteredProducts.length === 0 && (
                <TableEmptyRow colSpan={isCatalogMode ? 15 : 11}>
                  {isCatalogMode
                    ? 'Không có sản phẩm phù hợp bộ lọc.'
                    : asOfDate
                      ? 'Không có thành phẩm còn tồn đến ngày đã chọn.'
                      : 'Vui lòng chọn ngày để xem hàng còn trong kho.'}
                </TableEmptyRow>
              )}
            </TableBody>
          </TableShell>
        </>
      )}


      {productFormMode && (
        <ProductEditModal
          regionScope={regionScope}
          mode={productFormMode}
          product={editingProduct}
          products={products}
          warehouseOptions={warehouseOptions}
          defaultWarehouse={warehouseFilter}
          enableProductionFields={isSanPhamCatalog}
          productConversions={productConversions}
          isSaving={isSavingProduct}
          formError={productFormError}
          onClose={closeProductForm}
          onSave={productFormMode === 'add' ? handleCreateProduct : handleSaveProduct}
        />
      )}

      {isWarehouseReassignOpen
        ? createPortal(
            <div className="fixed inset-0 z-[90] flex items-end justify-center bg-zinc-950/45 p-0 sm:items-center sm:p-4">
              <button
                type="button"
                className="absolute inset-0 cursor-default"
                aria-label="Đóng"
                onClick={() => !isReassigningWarehouse && setIsWarehouseReassignOpen(false)}
              />
              <div className="relative z-10 w-full max-w-md overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl">
                <div className="flex items-start justify-between gap-3 border-b border-zinc-200 bg-gradient-to-r from-violet-50 to-white px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-[0.14em] text-violet-700">Đổi kho</p>
                    <h3 className="mt-0.5 text-base font-black text-zinc-900">Chọn tên kho</h3>
                    <p className="mt-1 text-[11px] font-semibold text-zinc-500">
                      Áp dụng cột Kho cho {filteredCatalogProducts.length} sản phẩm đang lọc
                      {hasActiveFilters ? ' (theo bộ lọc hiện tại)' : ''}.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsWarehouseReassignOpen(false)}
                    disabled={isReassigningWarehouse}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-200 text-zinc-500 transition hover:bg-zinc-50 disabled:opacity-50"
                    title="Đóng"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-3 px-4 py-4">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Tên kho *</span>
                    <SearchableSelect
                      value={reassignWarehouseName}
                      onChange={setReassignWarehouseName}
                      options={warehouseOptions}
                      placeholder="Chọn kho lưu trữ"
                      searchPlaceholder="Tìm kho..."
                      getLabel={item => String(item)}
                      getValue={item => String(item)}
                      inputClassName={productFieldClass}
                      allowEmpty={false}
                      comboboxMode
                    />
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setIsWarehouseReassignOpen(false)}
                    disabled={isReassigningWarehouse}
                    className="flex h-10 items-center justify-center rounded-lg border border-zinc-200 bg-white px-4 text-xs font-extrabold text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleReassignFilteredWarehouse()}
                    disabled={isReassigningWarehouse || !reassignWarehouseName.trim()}
                    className="flex h-10 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white transition hover:bg-[#b30d1c] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isReassigningWarehouse ? <Loader2 className="h-4 w-4 animate-spin" /> : <Warehouse className="h-4 w-4" />}
                    {isReassigningWarehouse ? 'Đang đổi...' : 'Đổi cột Kho'}
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      {viewingProduct && (
        <ProductViewModal
          product={viewingProduct}
          regionScope={regionScope}
          initialTab={productViewTab}
          materialOptions={materialOptions}
          isLoadingMaterials={isLoadingMaterialOptions}
          isSaving={isSavingProductNpl}
          onClose={() => setViewingProduct(null)}
          onSaveItems={items => saveProductNplItems(viewingProduct.id, items)}
          onEdit={canEdit ? () => openProductEdit(viewingProduct) : undefined}
          onDelete={canDelete ? () => handleDeleteProduct(viewingProduct) : undefined}
          onPrintIssuedQrCodes={regionScope ? undefined : handlePrintIssuedGoodsQrCodes}
          canEditComponents={canEdit}
          canEditQrCodes={canEdit && !regionScope}
          isDeleting={deletingProductId === viewingProduct.id}
          conversion={productConversions.find(item => item.sanPhamId === viewingProduct.id) || null}
        />
      )}

      {showPrintQtyModal
        ? createPortal(
            <div className="fixed inset-0 z-[90] flex items-end justify-center bg-zinc-950/45 p-0 sm:items-center sm:p-4">
              <button
                type="button"
                className="absolute inset-0 cursor-default"
                aria-label="Đóng"
                onClick={() => setShowPrintQtyModal(false)}
              />
              <div className="relative z-10 flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl">
                <div className="flex items-start justify-between gap-3 border-b border-zinc-200 bg-gradient-to-r from-zinc-50 to-white px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-[0.14em] text-[#ef1b2d]">In tem QR</p>
                    <h3 className="mt-0.5 text-base font-black text-zinc-900">Số bản theo mã SP</h3>
                    <p className="mt-1 text-[11px] font-semibold text-zinc-500">
                      Nhập số tem cần in cho từng sản phẩm · không lưu vào CSDL
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPrintQtyModal(false)}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-200 text-zinc-500 transition hover:bg-zinc-50"
                    title="Đóng"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-3 overflow-y-auto px-4 py-4">
                  <div className="flex flex-wrap items-end gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                    <label className="min-w-[120px] flex-1 text-[10px] font-black uppercase tracking-wider text-zinc-400">
                      Áp dụng tất cả
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={bulkPrintQty}
                        onChange={e => setBulkPrintQty(e.target.value)}
                        className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleApplyBulkPrintQty}
                      className="h-10 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-black text-zinc-700 transition hover:border-zinc-950"
                    >
                      Áp dụng
                    </button>
                  </div>

                  <TableShell minWidthClassName="min-w-full" maxHeightClassName="max-h-72">
                    <TableHead>
                      <TableHeadCell>Mã SP</TableHeadCell>
                      <TableHeadCell align="center" className="w-28">Số bản</TableHeadCell>
                    </TableHead>
                    <TableBody>
                      {selectedPrintProducts
                        .filter(product => String(product.code || '').trim())
                        .map(product => (
                          <React.Fragment key={product.id}>
                            <TableRow>
                              <td className="px-3 py-2.5">
                                <p className="font-black text-zinc-900">{product.code}</p>
                                <p className="mt-0.5 line-clamp-1 text-[11px] font-semibold text-zinc-500">
                                  {product.name || '—'}
                                </p>
                              </td>
                              <td className="px-3 py-2.5 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  max={999}
                                  value={printQtyById[product.id] ?? '1'}
                                  onChange={e =>
                                    setPrintQtyById(prev => ({
                                      ...prev,
                                      [product.id]: e.target.value
                                    }))
                                  }
                                  className="mx-auto h-10 w-20 rounded-lg border border-zinc-200 bg-white px-2 text-center text-sm font-black text-zinc-900 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10"
                                />
                              </td>
                            </TableRow>
                          </React.Fragment>
                        ))}
                    </TableBody>
                  </TableShell>

                  {printQtyError ? (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">
                      {printQtyError}
                    </div>
                  ) : null}

                  <p className="text-xs font-semibold text-zinc-500">
                    Tổng sẽ in: <span className="font-black text-[#ef1b2d]">{totalPrintCopies}</span> tem
                  </p>
                </div>

                <div className="flex gap-2 border-t border-zinc-200 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setShowPrintQtyModal(false)}
                    className="inline-flex h-10 flex-1 items-center justify-center rounded-xl border border-zinc-200 text-xs font-bold text-zinc-700 transition hover:bg-zinc-50"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleConfirmPrintQrLabels()}
                    disabled={totalPrintCopies <= 0 || isGeneratingPrintQr}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#ef1b2d] text-xs font-bold text-white transition hover:bg-[#b30d1c] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <QrCode className="h-4 w-4" />
                    {isGeneratingPrintQr ? 'Đang cấp QR...' : `Xem trước ${totalPrintCopies > 0 ? `${totalPrintCopies} tem` : 'QR'}`}
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      {isImportSpViewOpen && typeof document !== 'undefined'
        ? createPortal(
            <div className="fixed inset-0 z-[80] flex items-center justify-center bg-zinc-950/50 p-4">
              <div className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
                <div className="flex items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3">
                  <div>
                    <h3 className="text-sm font-black text-zinc-900">Bảng import_sp</h3>
                    <p className="text-xs font-semibold text-zinc-500">
                      {importSpRows.length} dòng gần nhất · dữ liệu Excel định mức NVL
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void loadImportSpRows()}
                      disabled={isLoadingImportSp}
                      className="flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-black text-zinc-700 hover:border-zinc-950 disabled:opacity-50"
                    >
                      {isLoadingImportSp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                      Tải lại
                    </button>
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={() => void handleSyncImportSp()}
                        disabled={isSyncingImportSp}
                        className="flex h-9 items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3 text-xs font-black text-violet-800 hover:bg-violet-100 disabled:opacity-50"
                      >
                        {isSyncingImportSp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                        Đồng bộ
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setIsImportSpViewOpen(false)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 text-zinc-600 hover:border-zinc-950"
                      aria-label="Đóng"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                {importSpError ? (
                  <p className="border-b border-rose-100 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700">
                    {importSpError}
                  </p>
                ) : null}
                <div className="min-h-0 flex-1 overflow-auto">
                  <table className="min-w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 bg-zinc-50 text-[10px] font-black uppercase tracking-wide text-zinc-500">
                      <tr>
                        <th className="border-b border-zinc-200 px-3 py-2">Dòng</th>
                        <th className="border-b border-zinc-200 px-3 py-2">Mã SP</th>
                        <th className="border-b border-zinc-200 px-3 py-2">Mã NVL</th>
                        <th className="border-b border-zinc-200 px-3 py-2">Loại</th>
                        <th className="border-b border-zinc-200 px-3 py-2">Giá trị</th>
                        <th className="border-b border-zinc-200 px-3 py-2">ĐVT</th>
                        <th className="border-b border-zinc-200 px-3 py-2">%</th>
                        <th className="border-b border-zinc-200 px-3 py-2">SL</th>
                        <th className="border-b border-zinc-200 px-3 py-2">Kg</th>
                        <th className="border-b border-zinc-200 px-3 py-2">File</th>
                        <th className="border-b border-zinc-200 px-3 py-2">TT</th>
                        <th className="border-b border-zinc-200 px-3 py-2">Batch</th>
                        <th className="border-b border-zinc-200 px-3 py-2">Lúc</th>
                      </tr>
                    </thead>
                    <tbody>
                      {isLoadingImportSp ? (
                        <tr>
                          <td colSpan={13} className="px-3 py-8 text-center font-bold text-zinc-500">
                            Đang tải…
                          </td>
                        </tr>
                      ) : importSpRows.length === 0 ? (
                        <tr>
                          <td colSpan={13} className="px-3 py-8 text-center font-bold text-zinc-500">
                            Chưa có dữ liệu. Bấm «Nhập định mức NVL» để đổ Excel vào đây.
                          </td>
                        </tr>
                      ) : (
                        importSpRows.map(row => (
                          <tr key={row.id} className="border-b border-zinc-100 hover:bg-amber-50/40">
                            <td className="px-3 py-1.5 font-semibold text-zinc-500">{row.so_dong_excel ?? '—'}</td>
                            <td className="px-3 py-1.5 font-black text-zinc-900 whitespace-pre">{row.ma_sp}</td>
                            <td className="px-3 py-1.5 font-bold text-zinc-800"><NvlGroupCode code={row.ma_nvl} /></td>
                            <td className="px-3 py-1.5 text-zinc-600">{row.loai || '—'}</td>
                            <td className="px-3 py-1.5 font-bold text-zinc-900">
                              {row.gia_tri === null || row.gia_tri === undefined
                                ? '—'
                                : formatNplDecimal(row.gia_tri)}
                            </td>
                            <td className="px-3 py-1.5 text-zinc-600">{row.dvt || '—'}</td>
                            <td className="px-3 py-1.5">
                              {row.phan_tram === null || row.phan_tram === undefined
                                ? '—'
                                : formatNplDecimal(row.phan_tram)}
                            </td>
                            <td className="px-3 py-1.5">
                              {row.so_luong === null || row.so_luong === undefined
                                ? '—'
                                : formatNplDecimal(row.so_luong)}
                            </td>
                            <td className="px-3 py-1.5 font-bold text-amber-800">
                              {row.khoi_luong_kg === null || row.khoi_luong_kg === undefined
                                ? '—'
                                : formatNplDecimal(row.khoi_luong_kg)}
                            </td>
                            <td className="max-w-[140px] truncate px-3 py-1.5 text-zinc-500" title={row.file_name || ''}>
                              {row.file_name || '—'}
                            </td>
                            <td className="px-3 py-1.5">
                              <span
                                className={
                                  row.trang_thai === 'da_ap_dung'
                                    ? 'rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-black text-emerald-700'
                                    : 'rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-black text-amber-800'
                                }
                              >
                                {row.trang_thai || 'moi'}
                              </span>
                            </td>
                            <td className="px-3 py-1.5 font-mono text-[10px] text-zinc-400" title={row.batch_id}>
                              {row.batch_id ? `${row.batch_id.slice(0, 8)}…` : '—'}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-zinc-500">
                              {row.imported_at
                                ? new Date(row.imported_at).toLocaleString('vi-VN')
                                : '—'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      {printQrLabels.length > 0 && typeof document !== 'undefined'
        ? createPortal(
            <div className="qr-print-sheet">
              <div className="qr-print-page">
                {printQrLabels.map(label => (
                  <div key={label.key} className="qr-print-card">
                    <div className="qr-print-code">
                      {printQrImages[label.qrPayload] && (
                        <img src={printQrImages[label.qrPayload]} alt={`QR ${label.qrPayload}`} />
                      )}
                    </div>
                    <div className="qr-print-tag-info">
                      <p className="qr-print-tag-label">Tên sản phẩm</p>
                      <p className="qr-print-tag-name">{label.product.name || '-'}</p>
                      <p className="qr-print-tag-code">{label.product.code || '-'}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>,
            document.body
          )
        : null}

      {catalogImportPlan && typeof document !== 'undefined'
        ? createPortal(
            <div className="fixed inset-0 z-[90] flex items-end justify-center bg-zinc-950/45 p-0 sm:items-center sm:p-4">
              <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
                <div className="flex items-start justify-between gap-3 border-b border-zinc-100 px-4 py-3">
                  <div>
                    <h3 className="text-sm font-black text-zinc-900">Xem trước nhập Excel SP</h3>
                    <p className="mt-0.5 text-xs font-semibold text-zinc-500">
                      {catalogImportFileName || 'File Excel'} · thêm {catalogImportPlan.createCount} · cập nhật{' '}
                      {catalogImportPlan.updateCount}
                      {catalogImportPlan.duplicateCodeGroups.length
                        ? ` · ${catalogImportPlan.duplicateCodeGroups.length} mã trùng trong file`
                        : ''}
                      {catalogImportPlan.warningCount ? ` · ${catalogImportPlan.warningCount} cảnh báo` : ''}
                    </p>
                    <p className="mt-1 text-[11px] font-semibold text-zinc-500">
                      Ô trống khi cập nhật giữ nguyên giá trị đang có. Hàng phế chỉ lấy cột Excel hoặc marker trong tên SX (không suy từ NP).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCatalogImportPlan(null);
                      setCatalogImportFileName('');
                    }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-200 text-zinc-600 hover:border-zinc-950"
                    aria-label="Đóng"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {catalogImportPlan.duplicateCodeGroups.length > 0 ? (
                  <div className="border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-900">
                    Mã trùng trong file:{' '}
                    {catalogImportPlan.duplicateCodeGroups
                      .slice(0, 5)
                      .map(group => `${group.code} (dòng ${group.rowNumbers.join(', ')})`)
                      .join(' · ')}
                    {catalogImportPlan.duplicateCodeGroups.length > 5
                      ? ` · +${catalogImportPlan.duplicateCodeGroups.length - 5} mã khác`
                      : ''}
                    . Dòng sau ghi đè dòng trước.
                  </div>
                ) : null}
                <div className="min-h-0 flex-1 overflow-auto">
                  <table className="min-w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 bg-zinc-50 text-[10px] font-black uppercase tracking-wide text-zinc-500">
                      <tr>
                        <th className="border-b border-zinc-200 px-3 py-2">Dòng</th>
                        <th className="border-b border-zinc-200 px-3 py-2">Thao tác</th>
                        <th className="border-b border-zinc-200 px-3 py-2">Mã</th>
                        <th className="border-b border-zinc-200 px-3 py-2">Tên</th>
                        <th className="border-b border-zinc-200 px-3 py-2">Tên SX</th>
                        <th className="border-b border-zinc-200 px-3 py-2">Cảnh báo / ô trống giữ nguyên</th>
                      </tr>
                    </thead>
                    <tbody>
                      {catalogImportPlan.items
                        .filter(item => item.action !== 'skip')
                        .map(item => (
                          <tr key={`${item.rowNumber}-${item.code}`} className="border-b border-zinc-100 align-top">
                            <td className="px-3 py-2 font-semibold text-zinc-500">{item.rowNumber}</td>
                            <td className="px-3 py-2">
                              <span
                                className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-black ${
                                  item.action === 'create'
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                    : 'border-sky-200 bg-sky-50 text-sky-800'
                                }`}
                              >
                                {item.action === 'create' ? 'Thêm mới' : 'Cập nhật'}
                              </span>
                            </td>
                            <td className="px-3 py-2 font-black text-zinc-900">{item.code || '—'}</td>
                            <td className="px-3 py-2 font-semibold text-zinc-800">{item.name || '—'}</td>
                            <td className="max-w-[220px] px-3 py-2 font-semibold text-zinc-700">
                              {item.productionName || '—'}
                            </td>
                            <td className="px-3 py-2 text-zinc-600">
                              {item.warnings.length ? (
                                <p className="font-bold text-amber-800">{item.warnings.join(' ')}</p>
                              ) : null}
                              {item.action === 'update' && item.clearedFields.length > 0 ? (
                                <p className="mt-0.5 text-[11px] font-semibold text-zinc-500">
                                  Giữ nguyên: {item.clearedFields.slice(0, 8).join(', ')}
                                  {item.clearedFields.length > 8 ? '…' : ''}
                                </p>
                              ) : null}
                              {!item.warnings.length && !(item.action === 'update' && item.clearedFields.length) ? (
                                <span className="text-zinc-400">—</span>
                              ) : null}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-100 bg-zinc-50 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => {
                      setCatalogImportPlan(null);
                      setCatalogImportFileName('');
                    }}
                    disabled={isImportingProductCatalog}
                    className="flex h-10 items-center justify-center rounded-xl border border-zinc-200 bg-white px-4 text-xs font-extrabold text-zinc-700 hover:border-zinc-400 disabled:opacity-60"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleConfirmProductCatalogImport()}
                    disabled={isImportingProductCatalog}
                    className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#ef1b2d] px-4 text-xs font-extrabold text-white hover:bg-[#b30d1c] disabled:opacity-60"
                  >
                    {isImportingProductCatalog ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    {isImportingProductCatalog ? 'Đang nhập...' : 'Xác nhận nhập'}
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      <ProductQrPrintModal
        open={catalogQrPrintOpen}
        labels={catalogQrPrintLabels}
        trackProductPrint={false}
        trackGoodsCatalogPrint
        showPayload={false}
        title="Mã QR sản phẩm"
        description={`${catalogQrPrintLabels.length} tem có mã QR duy nhất, đã được lưu trong CSDL`}
        onClose={() => {
          setCatalogQrPrintOpen(false);
          setCatalogQrPrintLabels([]);
        }}
      />
    </div>
  );
}


export function ProductsPanel(props: { onBack: () => void; warehouseFilter?: string; includeUnassigned?: boolean; asOfDate?: string; balanceRows?: InventoryBalanceRow[]; topControls?: ReactNode }) {
  const [region, setRegion] = useState<'mb' | 'mn'>('mb');
  if (props.warehouseFilter) return <ProductsPanelContent {...props} />;
  return <div className="space-y-4">
    <div className="rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-zinc-900">Danh mục sản phẩm</h2>
          <p className="mt-1 text-xs font-medium text-zinc-500">Chọn miền để xem và quản lý sản phẩm tương ứng.</p>
        </div>
        <div role="tablist" aria-label="Miền sản phẩm" className="grid w-full grid-cols-2 gap-1 rounded-xl bg-zinc-100 p-1 sm:w-auto">
          {([['mb', 'SP Miền Bắc'], ['mn', 'SP Miền Nam']] as const).map(([value, label]) =>
            <button key={value} type="button" role="tab" aria-selected={region === value} onClick={() => setRegion(value)} className={`rounded-lg px-5 py-2.5 text-sm font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${region === value ? 'bg-white text-red-700 shadow-sm' : 'text-zinc-500 hover:text-zinc-900'}`}>{label}</button>)}
        </div>
      </div>
    </div>
    <ProductsPanelContent key={region} {...props} regionScope={region} />
  </div>;
}
