import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ClipboardCheck, FileText, Loader2, MoreVertical, Pencil, Play, Plus, Printer, Search, Trash2, X } from 'lucide-react';
import { BackButton } from '../../components/layout/NavButtons';
import { RepeatableLineRow, RepeatableLinesBlock } from '../../components/RepeatableLinesBlock';
import { useTabAccess } from '../../app/useTabAccess';
import { formatDateVN, VnCalendarPicker } from '../so-che-do-may';
import WarehouseSlipPrintModal, { type WarehouseSlipPrintData } from '../../components/WarehouseSlipPrintModal';
import { SearchableSelect } from '../../components/shared/SearchableSelect';
import { readApiErrorMessage, showAppToast } from '../../lib/appToast';
import { normalizeOrders } from '../don-hang';
import { isRetailCutOrderType, orderFieldClass, parseSouthTemFromProductionName } from '../_shared/orderHelpers';
import { isSouthOrderType } from '../../utils/orderScope';
import type { OrderProductLine, OrderRow } from '../_shared/orderRecordHelpers';
import { normalizeProducts, type ProductRow } from '../san-pham';
import { parseLocalizedNumber } from '../../utils';
import { northCutConversion } from '../../utils/northCutConversion';
import { DEFAULT_RONG_WIDTH_M, buildOrderProductionName, classifyProductPxGroup, extractDinhMucKg, extractDoLiDmNumber, normalizeDoLiDm, parseProductionNameParts, parseSongLengthMeters, replaceCutWidthMeters, sortProductsByKgThenMeters } from '../../utils/productProductionName';
import { CatLeApproveModal } from './CatLeApproveModal';
import { CutOrderMultiSelect } from './CutOrderMultiSelect';
import {
  clearSelectedCutOrders,
  reconcileSelectedCutOrderIds,
  selectMultipleCutOrders,
  toggleSelectedCutOrder
} from './cutOrderSelection';
import { invalidateCutStockCache } from './CutStockHint';
import { CatLeDemoModal, type CatLeDemoSlipContext } from './CatLeDemoModal';
import CatLeSlipPrintModal from './CatLeSlipPrintModal';
import { buildCatLeSlipPrintModel, type CatLeSlipPrintModel } from './catLeSlipPrint';
import { buildCatLeDemoArgsFromSavedLine, buildCatLeSavedLineLedger } from './demoModel';
import { cutOrderQuantityRegion, loadCutProductCatalog, readCutFormApi } from './formData';
import { summarizeCatLeLineMeters } from './meterSummary';
import { SourceStockLookupPanel } from './SourceStockLookupPanel';
import type { SourceStockItem } from './sourceStock';
import { cutStockMother } from './stockSuggestions';
import type { CutSourcePlanOptions } from './sourcePlan';
import {
  catLeStockKey,
  catLeStockQty,
  pendingCatLeExports,
  pendingCatLeImports,
  type CatLeStockKind,
  type CatLeStockActions
} from './stockActions';
import {
  buildCatLePrintSlips,
  buildCatLeSanPhamLine,
  catDisplayName,
  computeCatLe,
  normalizeCatLeSanPhamList,
  normalizeDoLiLabel,
  parseMeterInput,
  parseMeterLabel,
  isRetiredCatLeKho,
  resolveOriginMaCu,
  suggestCatLePlan,
  type CatLeMother,
  type CatLePrintSlip,
  type CatLeSanPhamLine
} from './logic';

export interface CatLeLenh {
  id: string;
  ma_lenh: string;
  ngay_cat: string;
  trang_thai: string;
  kho_actions?: CatLeStockActions;
  kho_nguon?: string | null;
  kho_dich?: string | null;
  san_pham?: CatLeSanPhamLine[] | null;
  ma_phieu_xuat: string | null;
  ma_phieu_nhap_tp: string | null;
  ma_phieu_nhap_thua: string | null;
  nguoi_thuc_hien: string | null;
  nguoi_lap: string | null;
  ghi_chu: string | null;
  created_at?: string;
}

interface CutLine {
  key: string;
  motherKey: string;
  /** ID đơn cắt lẻ (tracking chọn nhiều đơn trong dropdown). */
  sourceOrderId?: string;
  /** Mã đơn cắt lẻ — điền từ Tự điền đơn hàng. */
  orderCode: string;
  /** Mã AMIS trên đơn. */
  amisCode: string;
  productId: string;
  productionName: string;
  /** Tên sản phẩm trên đơn / danh mục. */
  productName: string;

  unit: string;
  /** Kg 1 tấm chuẩn (tl cuộn / tấm đủ dài). */
  sheetKg: string;
  nhomVthh: string;
  doLiDmText: string;
  dinhMucKgText: string;
  slBac: string;
  slTrung: string;
  slNam: string;
  region: 'slBac' | 'slTrung' | 'slNam' | '';
  tongKgText: string;
  tem: string;
  mauTem: string;
  danTem2Dau: boolean;
  /** Mã hàng đơn khi chưa khớp được tồn nguồn. */
  missingCode: string;
  /** Hạ li đích. Trống = giữ độ li nguồn. */
  doLiText: string;
  /** Hạ khổ đích (m), từ do_day_m. Trống = giữ nguồn. */
  khoRongText: string;
  /** Dài (m) đặt cắt, từ đơn. */
  mDaiText: string;
  /** SL nguồn xuất — tính ngầm, không hiện ô nhập. */
  qtyText: string;
  /** Số TP/nguồn — tính ngầm từ hạ khổ / m cắt dài. */
  soConText: string;
  /** SL thành phẩm cần cắt — ô số lượng duy nhất trên form. */
  conCanText: string;
  kgCanText: string;
  ghiChu: string;
  /** Mã SP của đơn đích. Không phải mã tấm nguồn. */
  targetCode: string;
  targetProductId: string;
  /** M2 của đơn đích. Trống thì tính SL × khổ × m dài. */
  m2Text: string;
  /** Nhiều tấm nguồn cắt cho cùng một đơn đích. */
  sources: CutSource[];
  sourceStockSnapshot?: CatLeMother | null;
  sourceOriginMaCu?: string;
}

interface CutSource {
  key: string;
  productId: string;
  amisCode: string;
  unit: string;
  qtyText: string;
  sheetKg: string;
  nhomVthh: string;
  sourceStockSnapshot?: CatLeMother | null;
  sourceOriginMaCu?: string;
}

const inputClass = orderFieldClass;
const cutFieldClass =
  'h-10 w-full min-w-0 rounded-lg border border-zinc-200 bg-white px-2.5 text-sm leading-5 font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10';
const cutNumFieldClass = `${cutFieldClass} px-2 text-right tabular-nums`;
const cutFieldLabelClass =
  'block text-[10px] font-black uppercase tracking-wide text-zinc-500 leading-3.5';
const CUT_SOURCE_GRID =
  'grid grid-cols-2 gap-2 sm:grid-cols-6 items-end';
const CUT_TARGET_SPEC_GRID =
  'grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-[minmax(12rem,2.6fr)_minmax(5.25rem,0.95fr)_minmax(6.25rem,1.15fr)_minmax(4.5rem,0.85fr)_minmax(5.25rem,1fr)] items-end';
const AUTOFILL_PRODUCT_GRID =
  'grid-cols-[7rem_minmax(9rem,1fr)_minmax(11rem,1.25fr)_4.5rem_5rem_6rem_8.5rem_6rem_4.5rem_4.5rem_4.5rem_5rem_6rem_6.5rem_6.5rem_5rem_minmax(8rem,1fr)]';
const AUTOFILL_PRODUCT_MIN_WIDTH = 'min-w-[2220px]';
const autofillReadClass = `${orderFieldClass} bg-zinc-50`;

function doLiDmSo(value: string): string {
  const number = extractDoLiDmNumber(value);
  return number;
}

/** Độ li hạ đem vào phép cắt: ô hạ li, hoặc Độ li ĐM khi khác độ li tấm chính. */
function doLiHaForLine(line: CutLine, motherDoLi: string): string | null {
  const explicit = normalizeDoLiLabel(line.doLiText);
  const fromDm = normalizeDoLiLabel(doLiDmSo(line.doLiDmText));
  const next = explicit || fromDm;
  if (!next) return null;
  const nextN = Number(next.replace(/\s*l?i\s*$/iu, '').replace(',', '.'));
  const sourceN = Number(String(motherDoLi || '').replace(/\s*l?i\s*$/iu, '').replace(',', '.'));
  if (Number.isFinite(nextN) && Number.isFinite(sourceN) && Math.abs(nextN - sourceN) < 1e-9) return null;
  if (!Number.isFinite(sourceN) && next.toLocaleLowerCase('vi') === normalizeDoLiLabel(motherDoLi).toLocaleLowerCase('vi')) return null;
  return next;
}

function changedAmisCode(sourceCode: string, nextCode: string): string {
  const next = String(nextCode || '').trim();
  const source = String(sourceCode || '').trim();
  if (!next || next.toLocaleLowerCase('vi') === source.toLocaleLowerCase('vi')) return '';
  return next;
}

function lookupProductName(line: CutLine, catalog: ProductRow[], tenGoc: string): string {
  const saved = line.productName.trim();
  if (saved) return saved;
  const root = String(tenGoc || '').trim();
  if (root) return root;
  const product = findBaseProduct(catalog, line.productId, line.amisCode.trim());
  return String(product?.name || '').trim();
}

const RESULT_GRID = 'grid-cols-[5rem_minmax(7.5rem,0.85fr)_minmax(8rem,1fr)_minmax(11rem,1.45fr)_3.5rem_4rem_4rem_5.5rem_5rem]';
const RESULT_ACTION_GRID = 'grid-cols-[5rem_minmax(7.5rem,0.85fr)_minmax(8rem,1fr)_minmax(11rem,1.45fr)_3.5rem_4rem_4rem_5.5rem_5rem_14rem]';

function CutResultRow({
  label,
  tone,
  code,
  productName,
  productionName,
  qty,
  doLi,
  dai,
  kg,
  m2,
  action
}: {
  label: string;
  tone: 'source' | 'cut' | 'rest' | 'none';
  code: string;
  productName: string;
  productionName: string;
  qty: number;
  doLi: string;
  dai: string;
  kg: number;
  m2: number;
  action?: React.ReactNode;
}) {
  const toneClass = tone === 'source' ? 'text-sky-800' : tone === 'cut' ? 'text-emerald-800' : tone === 'rest' ? 'text-amber-800' : 'text-zinc-400';
  const cell = 'min-w-0 break-words whitespace-normal text-xs font-semibold text-zinc-800';
  const tongKg = qty > 0 && kg > 0 ? kg * qty : 0;
  return (
    <div className={`grid ${action !== undefined ? RESULT_ACTION_GRID : RESULT_GRID} items-center gap-2 px-2 py-1.5`}>
      <span className={`text-[11px] font-black ${toneClass}`}>{label}</span>
      <span className={cell} title={code || 'Không đổi mã'}>{code || '—'}</span>
      <span className={cell} title={productName}>{productName || '—'}</span>
      <span className={cell} title={productionName}>{productionName || '—'}</span>
      <span className="text-right text-xs font-black tabular-nums text-zinc-900">{qty > 0 ? fmtQty(qty) : '—'}</span>
      <span className="text-right text-xs font-semibold tabular-nums text-zinc-800">{doLi || '—'}</span>
      <span className="text-right text-xs font-semibold tabular-nums text-zinc-800">{dai || '—'}</span>
      <span className="text-right text-xs font-semibold tabular-nums text-zinc-800" title={kg > 0 ? `1 SP: ${fmtQty(kg)} kg` : ''}>{tongKg > 0 ? `${fmtQty(tongKg)} kg` : '—'}</span>
      <span className="text-right text-xs font-semibold tabular-nums text-zinc-800">{m2 > 0 ? `${fmtQty(m2)} m²` : '—'}</span>
      {action !== undefined ? <div className="min-w-0">{action}</div> : null}
    </div>
  );
}

function todayISO(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

function fmtQty(value: number | null | undefined): string {
  if (!Number.isFinite(Number(value))) return '—';
  return String(Math.round(Number(value) * 1000) / 1000);
}

/** Quy đổi 1 SP: kg, m², m dài — đúng bộ số ghi vào nhap_kho. */
function fmtQuyDoi(piece: { kg: number; m2: number; m_dai: number }): string {
  return `1 SP: ${fmtQty(piece.kg)} kg · ${fmtQty(piece.m2)} m² · ${fmtQty(piece.m_dai)} m`;
}

function toPrintData(slip: CatLePrintSlip, temporary = false): WarehouseSlipPrintData {
  return {
    slipCode: slip.slipCode,
    slipType: slip.slipType,
    warehouseKind: 'san_pham',
    slipDate: slip.slipDate,
    reason: slip.reason,
    note: slip.note,
    createdBy: slip.createdBy,
    totalAmount: 0,
    warehouseName: slip.warehouseName,
    useWarehouseNameInTitle: true,
    isTemporary: temporary,
    lines: slip.lines.map(line => ({
      code: line.code,
      name: line.name,
      unit: line.unit,
      quantity: line.quantity,
      unitPrice: 0,
      lineAmount: 0,
      weightKg: line.weightKg
    }))
  };
}

function CatLeRowMenu({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) {
      const width = 196;
      const estimatedHeight = 280;
      const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
      const below = rect.bottom + 4;
      const top = below + estimatedHeight > window.innerHeight ? Math.max(8, rect.top - estimatedHeight - 4) : below;
      setPos({ top, left });
    }
    setOpen(value => !value);
  };

  return (
    <div className="flex justify-end">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Thao tác"
        aria-expanded={open}
        onClick={toggle}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
      >
        <MoreVertical size={16} />
      </button>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              style={{ top: pos.top, left: pos.left }}
              className="fixed z-[80] w-[196px] overflow-hidden rounded-xl border border-zinc-200 bg-white py-1 shadow-xl"
              onClick={() => setOpen(false)}
            >
              {children}
            </div>,
            document.body
          )
        : null}
    </div>
  );
}

function rowMenuItemClass(tone: 'default' | 'sky' | 'emerald' | 'amber' | 'red' = 'default') {
  const toneClass =
    tone === 'sky'
      ? 'text-sky-800'
      : tone === 'emerald'
        ? 'text-emerald-700'
        : tone === 'amber'
          ? 'text-amber-700'
          : tone === 'red'
            ? 'text-red-700'
            : 'text-zinc-800';
  return `flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-bold ${toneClass} hover:bg-zinc-50 disabled:opacity-50`;
}

function trangThaiLabel(value: string): string {
  if (value === 'hoan_thanh') return 'Đã duyệt';
  if (value === 'huy') return 'Đã hủy';
  return 'Chờ duyệt';
}

function cutLineFromSaved(item: CatLeSanPhamLine): CutLine {
  const nguon = item.san_pham_nguon;
  const cat1 = item.san_pham_cat_1;
  const w = parseMeterLabel(cat1.do_day_m);
  const l = parseMeterLabel(cat1.do_dai_m) || (cat1.m_dai > 0 ? cat1.m_dai : null);
  const doLiChanged = Boolean(cat1.do_li) && cat1.do_li !== nguon.do_li;
  const base = newCutLine();
  const piecesSaved = Math.max(
    1,
    Math.floor(Number((item as { so_con_mot_me?: unknown }).so_con_mot_me) || 1)
  );
  const finished = Math.round((Number(nguon.so_luong) || 0) * piecesSaved * 1000) / 1000;
  const slBac = String(item.sl_bac || '').trim();
  const slTrung = String(item.sl_trung || '').trim();
  const slNam = String(item.sl_nam || '').trim();
  const regionSum = [slBac, slTrung, slNam]
    .map(value => parseLocalizedNumber(value))
    .filter(value => Number.isFinite(value) && value > 0)
    .reduce((sum, value) => sum + value, 0);
  const ordered = regionSum > 0 ? regionSum : Number(item.sl_can) > 0 ? Number(item.sl_can) : finished;
  const temSaved = parseSouthTemFromProductionName(cat1.ten_sp || nguon.ten_sp || '');
  const saved: CutLine = {
    ...base,
    motherKey: '',
    orderCode: '',
    amisCode: nguon.ma_amis || nguon.ma_sp || '',
    productId: nguon.id_san_pham_trong_kho || '',
    productionName: cat1.ten_sp || nguon.ten_sp || '',
    productName: nguon.ten_goc || '',

    unit: (cat1 as unknown as { don_vi?: string }).don_vi || nguon.don_vi || '',
    sheetKg: nguon.kg > 0 ? String(nguon.kg) : '',
    nhomVthh: nguon.nhom_vthh || '',
    doLiDmText: doLiDmSo(nguon.do_li_dm || cat1.do_li_dm || ''),
    dinhMucKgText: doLiDmSo(String(item.dinh_muc_kg || extractDinhMucKg(cat1.ten_sp || '') || '').trim()),
    slBac,
    slTrung,
    slNam,
    region: [slBac, slTrung, slNam].filter(v => parseLocalizedNumber(v) > 0).length > 1 ? '' : slNam ? 'slNam' : slTrung ? 'slTrung' : 'slBac',
    tongKgText: String(item.tong_kg || '').trim(),
    tem: String(item.tem || temSaved.tem || '').trim(),
    mauTem: String(item.mau_tem || temSaved.mauTem || '').trim(),
    danTem2Dau: Boolean(item.dan_tem_2_dau) || temSaved.danTem2Dau,
    mDaiText: l ? String(l) : '',
    missingCode: '',
    doLiText: doLiChanged ? cat1.do_li.replace(/\s*li\s*$/iu, '') : '',
    khoRongText: w ? String(w) : '',
    qtyText: String(nguon.so_luong || 1),
    soConText: String(piecesSaved),
    conCanText: ordered > 0 ? String(Math.round(ordered * 1000) / 1000) : '',
    kgCanText: '',
    ghiChu: item.ghi_chu || '',
    targetCode: changedAmisCode(nguon.ma_amis || nguon.ma_sp || '', cat1.ma_amis || '') || cat1.ma_amis || '',
    targetProductId: '',
    m2Text: Number(cat1.m2) > 0 && ordered > 0 ? String(Math.round(Number(cat1.m2) * ordered * 1000) / 1000) : ''
  };
  return applySources(saved, [{
    key: `src-saved-${saved.key}`,
    productId: nguon.id_san_pham_trong_kho || '',
    amisCode: nguon.ma_amis || nguon.ma_sp || '',
    unit: nguon.don_vi || '',
    qtyText: String(nguon.so_luong || 1),
    sheetKg: nguon.kg > 0 ? String(nguon.kg) : '',
    nhomVthh: nguon.nhom_vthh || '',
    sourceStockSnapshot: null,
    sourceOriginMaCu: ''
  }]);
}

let lineSeq = 0;
let sourceSeq = 0;
const newCutSource = (): CutSource => {
  sourceSeq += 1;
  return {
    key: `src-${Date.now()}-${sourceSeq}`,
    productId: '',
    amisCode: '',
    unit: '',
    qtyText: '',
    sheetKg: '',
    nhomVthh: '',
    sourceStockSnapshot: null,
    sourceOriginMaCu: ''
  };
};
const applySources = (line: CutLine, sources: CutSource[]): CutLine => {
  const first = sources[0] || newCutSource();
  return {
    ...line,
    sources: sources.length > 0 ? sources : [first],
    productId: first.productId,
    amisCode: first.amisCode,
    qtyText: first.qtyText,
    sheetKg: first.sheetKg,
    sourceStockSnapshot: first.sourceStockSnapshot || null,
    sourceOriginMaCu: first.sourceOriginMaCu || ''
  };
};
const newCutLine = (): CutLine => {
  lineSeq += 1;
  const source = newCutSource();
  return applySources({
    key: `line-${Date.now()}-${lineSeq}`,
    motherKey: '',
    orderCode: '',
    amisCode: '',
    productId: '',
    productionName: '',
    productName: '',

    unit: '',
    sheetKg: '',
    nhomVthh: '',
    doLiDmText: '',
    dinhMucKgText: '',
    slBac: '',
    slTrung: '',
    slNam: '',
    region: 'slBac',
    tongKgText: '',
    tem: '',
    mauTem: '',
    danTem2Dau: false,
    missingCode: '',
    doLiText: '',
    khoRongText: '',
    mDaiText: '',
    qtyText: '',
    soConText: '',
    conCanText: '',
    kgCanText: '',
    ghiChu: '',
    targetCode: '',
    targetProductId: '',
    m2Text: '',
    sources: [source],
    sourceStockSnapshot: null,
    sourceOriginMaCu: ''
  }, [source]);
};

function destinationQuantity(line: CutLine): number {
  const regionTotal = regionSlTotal(line);
  if (regionTotal > 0) return regionTotal;
  const qty = parseLocalizedNumber(line.conCanText);
  return Number.isFinite(qty) && qty > 0 ? qty : 0;
}

function destinationM2Text(line: CutLine): string {
  const saved = line.m2Text.trim();
  if (saved) return saved;
  const qty = destinationQuantity(line);
  const width = parseMeterInput(line.khoRongText);
  const length = parseMeterInput(line.mDaiText);
  if (!(qty > 0) || !width || !length) return '';
  return String(Math.round(qty * width * length * 1000) / 1000);
}

function orderFinishedQty(line: OrderProductLine): number {
  const regions = [line.soLuongBac, line.soLuongTrung, line.soLuongNam]
    .map(value => parseLocalizedNumber(value))
    .filter(value => Number.isFinite(value) && value > 0);
  if (regions.length > 0) return regions.reduce((sum, value) => sum + value, 0);
  const qty = parseLocalizedNumber(line.quantity);
  return Number.isFinite(qty) && qty > 0 ? qty : 0;
}

/** Nhóm để ghép tên khi dòng chưa có nhóm VTHH. */
function groupForProductionName(group: string, name: string, code: string): string {
  if (classifyProductPxGroup(group) !== 'other') return group;
  if (/rỗng/iu.test(name) || /^ecr/i.test(code)) return 'TP; PX Rỗng';
  if (/sóng/iu.test(name) || /^sts/i.test(code)) return 'TP; PX Sóng';
  if (/đặc/iu.test(name) || /^std/i.test(code)) return 'TP; PX Đặc';
  return group;
}

/**
 * Một quy định tên sản xuất: ten gốc - hàng phế - màng - độ li - đm - khổ - mét dài.
 * Rỗng bỏ khổ 2.1m mặc định. Khổ/dài/đm trên dòng thì ghi vào đúng vị trí đó.
 */
function canonicalTenSanXuat(input: {
  rawName: string;
  code?: string;
  group?: string;
  lengthText?: string;
  widthText?: string;
  doLiDm?: string;
}): string {
  const raw = String(input.rawName || '').trim();
  if (!raw) return '';
  const code = String(input.code || '').trim();
  const group = groupForProductionName(String(input.group || '').trim(), raw, code);
  const length = parseMeterInput(input.lengthText || '');
  const width = parseMeterInput(input.widthText || '');
  const parts = parseProductionNameParts(raw, group, code);
  const sourceWidth = parseMeterLabel(parts.doDayM);
  let name = buildOrderProductionName(raw, {
    nhomVthh: group,
    maAmis: code,
    cutLengthM: length && length > 0 ? length : undefined,
    doLiDm: input.doLiDm || undefined
  });
  const rongMacDinh = classifyProductPxGroup(group) === 'rong' && width != null && Math.abs(width - DEFAULT_RONG_WIDTH_M) < 1e-9;
  if (width && width > 0 && !rongMacDinh && (sourceWidth == null || Math.abs(sourceWidth - width) > 1e-9)) {
    name = replaceCutWidthMeters(name, width, sourceWidth, length || undefined);
  }
  return name.replace(/[ \t]{2,}/g, ' ').trim();
}

function withCanonicalName(line: CutLine, catalog: ProductRow[]): CutLine {
  const product = findBaseProduct(catalog, line.productId, line.amisCode);
  const raw = line.productionName.trim() || line.productionName.trim() || product?.productionName || '';
  const group = line.nhomVthh.trim() || product?.group || '';
  const name = canonicalTenSanXuat({
    rawName: raw,
    code: line.amisCode,
    group,
    lengthText: line.mDaiText,
    widthText: line.khoRongText,
    doLiDm: line.doLiDmText
  });
  if (!name) return line;
  return { ...line, productionName: name,  nhomVthh: group || line.nhomVthh };
}

function lineIsBlank(line: CutLine): boolean {
  return !line.motherKey && !line.orderCode && !line.amisCode && !line.conCanText.trim() && !line.mDaiText;
}

/** Tem / màu tem / dán 2 đầu trên dòng hoặc trong tên → hậu tố mã `TEM1.5li-MVKH-2DAU`. */
function temArgsFromCutLine(line: CutLine | undefined): { tem: string; mauTem: string; danTem2Dau: boolean } {
  const fromName = parseSouthTemFromProductionName(line?.productionName || '');
  return {
    tem: String(line?.tem || '').trim() || fromName.tem,
    mauTem: String(line?.mauTem || '').trim() || fromName.mauTem,
    danTem2Dau: Boolean(line?.danTem2Dau) || fromName.danTem2Dau
  };
}

function regionSlTotal(line: CutLine): number {
  const parts = [line.slBac, line.slTrung, line.slNam]
    .map(value => parseLocalizedNumber(value))
    .filter(value => Number.isFinite(value) && value > 0);
  if (parts.length === 0) return 0;
  return Math.round(parts.reduce((sum, value) => sum + value, 0) * 1000) / 1000;
}

/** Một dòng lệnh từ một dòng đơn cắt lẻ. SL trên form là SL thành phẩm. */
function cutLineFromOrder(order: OrderRow, prodLine: OrderProductLine): CutLine {
  const code = String(prodLine.maAmis || prodLine.productCode || '').trim();
  const cutM = String(prodLine.daiM || prodLine.quyCachMDai || '').trim();
  const finished = orderFinishedQty(prodLine);
  const base = newCutLine();
  return applySources({
    ...base,
    orderCode: order.orderCode,
    amisCode: '',
    productId: '',
    targetCode: code,
    targetProductId: String(prodLine.productId || '').trim(),
    m2Text: String(prodLine.m2 || '').trim(),
    productionName: String(prodLine.productionName || '').trim(),
    productName: String(prodLine.productName || '').trim(),

    unit: String(prodLine.unit || 'Tấm').trim(),
    // Mang trọng lượng đơn qua: ưu tiên TL/tấm (kg 1 SP), rồi mới tới TL cuộn.
    sheetKg: String(prodLine.kg1Sp || prodLine.tlTam || prodLine.tlCuon || '').trim(),
    doLiDmText: doLiDmSo(String(prodLine.doLiDm || '')),
    dinhMucKgText: doLiDmSo(String(prodLine.dinhMucKg || extractDinhMucKg(prodLine.productionName || '') || '').trim()),
    slBac: String(prodLine.soLuongBac || '').trim(),
    slTrung: String(prodLine.soLuongTrung || '').trim(),
    slNam: String(prodLine.soLuongNam || '').trim(),
    region: cutOrderQuantityRegion(order.orderType, prodLine),
    tongKgText: String(prodLine.tongKg || '').trim(),
    tem: String(prodLine.tem || '').trim(),
    mauTem: String(prodLine.mauTem || '').trim(),
    danTem2Dau: Boolean(prodLine.danTem2Dau),
    missingCode: '',
    motherKey: '',
    khoRongText: String(prodLine.kho || '').replace(/\s*m\s*$/iu, '').trim(),
    mDaiText: cutM.replace(/\s*m\s*$/iu, '').trim(),
    conCanText: finished > 0 ? String(Math.round(finished * 1000) / 1000) : '',
    ghiChu: String(prodLine.note || '').trim()
  }, [newCutSource()]);
};

/** Khổ rộng sản phẩm chính (m). */
function motherWidth(mother: CatLeMother): number | null {
  if (mother.a1 > 0 && mother.l1 > 0) return mother.a1 / mother.l1;
  return parseMeterLabel(mother.doDayM);
}

/** Sản phẩm chính trên dòng lệnh — lấy từ danh mục / tên sản xuất, không đối chiếu tồn kho. */
function normCodeKey(value: unknown): string {
  return String(value || '').trim().toLocaleLowerCase('vi');
}

const CUT_AMIS_SEARCH_MAX_RESULTS = 400;

function getCutAmisValue(item: unknown): string {
  return (item as ProductRow).id;
}

function getCutAmisLabel(item: unknown): string {
  const product = item as ProductRow;
  return product.amisCode || product.code;
}

function getCutAmisOptionLabel(item: unknown): string {
  const product = item as ProductRow & { sourceRegion?: string };
  const code = product.amisCode || product.code;
  const name = product.productionName || product.name;
  return `${name ? `${code} - ${name}` : code}${product.sourceRegion ? ` · ${product.sourceRegion}` : ''}`;
}

function getCutAmisSearchText(item: unknown): string {
  const product = item as ProductRow & { sourceRegion?: string };
  return [product.amisCode, product.code, product.newCode, product.name, product.productionName, product.sourceRegion]
    .map(part => String(part || '').trim())
    .filter(Boolean)
    .join(' ');
}

function resolveCutAmisSelectedItem(options: unknown[], value: string): unknown | null {
  const wanted = normCodeKey(value);
  if (!wanted) return null;
  const list = options as ProductRow[];
  const byId = list.find(item => item.id === value);
  if (byId) return byId;
  return (
    list.find(
      item =>
        normCodeKey(item.amisCode) === wanted ||
        normCodeKey(item.code) === wanted ||
        normCodeKey(item.newCode) === wanted
    ) ?? null
  );
}

/**
 * Tìm SP GỐC trong danh mục theo mã.
 * - Ưu tiên id, rồi khớp trực tiếp (mã AMIS / mã SP / mã mới). Khớp trực tiếp
 *   trúng dòng biến thể (cắt chuỗi, vd 12m→10m) thì giữ nguyên để cắt tiếp.
 * - Chỉ khi mã gõ vào trùng đúng mã cũ (amisOldCode) của biến thể mà KHÔNG
 *   trùng mã trực tiếp nào, mới suy ra dòng gốc (dòng không có mã cũ).
 *   Tránh lấy nhầm_specs biến thể (dài/thừa, mã ghép) làm nguồn.
 */
function findBaseProduct(catalog: ProductRow[], productId: string, code: string): ProductRow | undefined {
  const wanted = normCodeKey(code);
  if (!wanted) return undefined;
  if (productId) {
    const byId = catalog.find(item => item.id === productId);
    // An order references one exact catalogue row. Do not substitute another
    // region/size sharing its AMIS code when that row was not loaded.
    return byId;
  }
  const direct = catalog.find(item =>
    [item.amisCode, item.code, item.newCode].some(value => normCodeKey(value) === wanted)
  );
  if (direct) return direct;
  const variant = catalog.find(item => normCodeKey(item.amisOldCode) === wanted);
  if (!variant) return undefined;
  const baseKey = normCodeKey(variant.amisOldCode);
  return catalog.find(
    item =>
      [item.amisCode, item.code, item.newCode].some(value => normCodeKey(value) === baseKey) &&
      !normCodeKey(item.amisOldCode)
  );
}

/** Sản phẩm chính trên dòng lệnh — lấy từ danh mục / tên sản xuất, không đối chiếu tồn kho. */
function motherFromCutLine(line: CutLine, catalog: ProductRow[], northCatalog: Map<string, Record<string, unknown>>): CatLeMother | null {
  const snapshotCode = line.amisCode.trim();
  if (
    snapshotCode &&
    line.sourceStockSnapshot &&
    normCodeKey(line.sourceStockSnapshot.maSp || line.sourceStockSnapshot.maAmis) === normCodeKey(snapshotCode)
  ) {
    return line.sourceStockSnapshot;
  }
  const code = line.amisCode.trim();
  if (!code) return null;
  const product = findBaseProduct(catalog, line.productId, code);
  const source = line.productId ? northCatalog.get(line.productId) : undefined;
  if (line.productId && !source && !product) return null;
  const sourceCode = source ? String(source.ma_sp || source.ma_amis || code) : code;
  const name = (source ? String(source.ten_san_xuat || '') : '') || product?.productionName || product?.name || line.productionName.trim() || '';
  const group = (source ? String(source.nhom_vthh || '') : '') || line.nhomVthh.trim() || product?.group || '';
  const dimensions = source ? northCutConversion(source) : null;
  const roll = /cuộn|cuon/iu.test(line.unit);
  const sourceLength = roll ? dimensions?.kho_cuon_dai_m : dimensions?.kho_tam_dai_m;
  const sourceWidth = roll ? dimensions?.kho_cuon_rong_m : dimensions?.kho_tam_rong_m;
  const sourceKg = roll ? dimensions?.trong_luong_kg_cuon : dimensions?.trong_luong_kg_tam;
  const parts = parseProductionNameParts(name, group, sourceCode);
  const doDaiM = String(sourceLength || product?.doDaiM || parts.doDaiM || '').trim();
  const doDayM = String(sourceWidth || product?.doDayM || parts.doDayM || '').trim();
  const song = classifyProductPxGroup(group) === 'song' || /sóng/iu.test(name) || /^sts/i.test(code);
  const songLength = song ? parseSongLengthMeters(name) : null;
  let length = parseMeterLabel(doDaiM) || lengthFromProductName(name, parseMeterLabel(doDayM));
  let width = parseMeterLabel(doDayM);
  let widthKnown = width != null;
  if (song && songLength && !sourceWidth) {
    length = sourceLength || songLength;
    // Khổ sóng chỉ khi tên có mét khác mét dài. Không lấy khổ 1m giả của danh mục.
    const widthInName = metersInName(name).find(n => Math.abs(n - songLength) > 0.001) ?? null;
    if (widthInName == null) {
      width = 1;
      widthKnown = false;
    } else {
      width = widthInName;
      widthKnown = true;
    }
  }
  if (!width && song && length) {
    width = 1;
    widthKnown = false;
  }
  if (!length || !width) return null;
  const cutLen = parseMeterInput(line.mDaiText);
  const finished = parseLocalizedNumber(line.conCanText);
  const tongKg = parseLocalizedNumber(line.tongKgText);
  const sheet = parseLocalizedNumber(line.sheetKg);
  let kg1 = sourceKg || (dimensions?.trong_luong_kg_m_dai || 0) * length
    || (dimensions?.trong_luong_kg_m2 || 0) * width * length;
  if (!(kg1 > 0) && sheet > 0) kg1 = source && cutLen ? sheet * length / cutLen : sheet;
  if (!(kg1 > 0) && tongKg > 0 && finished > 0 && cutLen && cutLen < length) {
    kg1 = (tongKg / finished) * (length / cutLen);
  }
  if (!(kg1 > 0) && tongKg > 0 && finished > 0) kg1 = tongKg / finished;
  const sourceGroup = groupForProductionName(group, name, code);
  const sourceProductionName = canonicalTenSanXuat({
    rawName: name,
    code: sourceCode,
    group: sourceGroup,
    lengthText: String(length || ''),
    widthText: widthKnown ? String(width || '') : '',
    doLiDm: product?.doLiDm || product?.dinhMucKg || parts.doLiDm || parts.dinhMucKg
  });
  return {
    maSp: sourceCode,
    tenSp: sourceProductionName || name || code,
    donVi: line.unit.trim() || product?.unit || 'Tấm',
    kg1,
    a1: width * length,
    l1: length,
    tenGoc: product?.tenGoc || parts.tenGoc,
    doLi: product?.doLi || parts.doLi,
    doLiDm: product?.doLiDm || product?.dinhMucKg || parts.doLiDm || parts.dinhMucKg,
    doDayM: widthKnown ? (doDayM || `${width}m`) : '',
    doDaiM: doDaiM || `${length}m`,
    mang: product?.mang || parts.mang,
    hangPhe: product?.hangPhe || parts.hangPhe,
    maAmis: (source ? String(source.ma_amis || '') : '') || product?.amisCode || code,
    moTaTem: ''
  };
}

interface SourcePlan {
  sourceKey: string;
  mother: CatLeMother | null;
  nhomVthh: string;
  w2: number | null;
  l2: number | null;
  qty: number;
  pieces: number;
  output: number;
  allocated: number;
  result: ReturnType<typeof computeCatLe> | null;
  error: string;
}

function lineForSource(line: CutLine, source: CutSource): CutLine {
  return {
    ...line,
    productId: source.productId,
    amisCode: source.amisCode,
    unit: source.unit || line.unit,
    qtyText: source.qtyText,
    sheetKg: source.sheetKg,
    nhomVthh: source.nhomVthh || line.nhomVthh,
    sourceStockSnapshot: source.sourceStockSnapshot || null,
    sourceOriginMaCu: source.sourceOriginMaCu || ''
  };
}

/** Mỗi tấm nguồn cắt ra một phần của cùng một đơn đích. Tổng tấm ra phải đủ số lượng đích. */
function planCutSources(line: CutLine, catalog: ProductRow[], northCatalog: Map<string, Record<string, unknown>>): {
  plans: SourcePlan[];
  error: string;
  covered: number;
  finished: number;
  w2: number | null;
  l2: number | null;
} {
  const finished = destinationQuantity(line);
  const l2 = parseMeterInput(line.mDaiText);
  const typedWidth = parseMeterInput(line.khoRongText);
  const chosen = line.sources.filter(source => source.amisCode.trim());
  const plans: SourcePlan[] = [];
  let remaining = finished;
  let cardError = '';
  if (!l2) cardError = 'Nhập m dài đích.';
  else if (!(finished > 0)) cardError = !line.region ? 'Chọn Miền và nhập Số lượng đích.' : 'Nhập Số lượng đích.';
  else if (chosen.length === 0) cardError = 'Chọn tấm nguồn để cắt đủ đơn đích.';
  if (cardError && (!l2 || !(finished > 0) || chosen.length === 0)) {
    return { plans, error: cardError, covered: 0, finished, w2: typedWidth, l2 };
  }
  for (const source of chosen) {
    const view = lineForSource(line, source);
    const mother = motherFromCutLine(view, catalog, northCatalog);
    const w2 = typedWidth && typedWidth > 0 ? typedWidth : mother ? motherWidth(mother) : null;
    const base: SourcePlan = {
      sourceKey: source.key,
      mother,
      nhomVthh: '',
      w2,
      l2,
      qty: 0,
      pieces: 1,
      output: 0,
      allocated: 0,
      result: null,
      error: ''
    };
    if (!mother) {
      plans.push({ ...base, error: 'Chưa đủ khổ / dài của tấm nguồn.' });
      continue;
    }
    if (!w2) {
      plans.push({ ...base, error: 'Nhập hạ khổ đích hoặc chọn tấm nguồn có khổ.' });
      continue;
    }
    const product = findBaseProduct(catalog, source.productId, source.amisCode);
    const namedGroup = source.nhomVthh.trim() || line.nhomVthh.trim() || product?.group || '';
    const nhomVthh = classifyProductPxGroup(namedGroup) === 'other'
      ? groupForProductionName(namedGroup, mother.tenSp || '', source.amisCode.trim()) || namedGroup
      : namedGroup;
    const sourceWidth = parseMeterLabel(mother.doDayM);
    const inferredWidth = mother.a1 > 0 && mother.l1 > 0 ? mother.a1 / mother.l1 : null;
    const labelCutWidth = sourceWidth == null && inferredWidth != null && Math.abs(w2 - inferredWidth) > 1e-9;
    try {
      const doLiMoi = doLiHaForLine(view, mother.doLi);
      const doLiDmGiu = normalizeDoLiDm(line.doLiDmText, 'li') || null;
      if (!source.qtyText.trim() && !(remaining > 0)) continue;
      const desired = remaining > 0 ? remaining : 1;
      const plan = suggestCatLePlan(mother, { w2, l2, desiredConQty: desired, doLiMoi, allowIdentical: Boolean(line.orderCode.trim()) });
      const typedQty = source.qtyText.trim() ? parseLocalizedNumber(source.qtyText) : plan.mothers;
      if (!Number.isInteger(typedQty) || typedQty <= 0) {
        plans.push({ ...base, mother, nhomVthh, error: 'Số lượng đem cắt phải là số nguyên dương.' });
        continue;
      }
      const result = computeCatLe(
        mother,
        { w2, l2, qty: typedQty, doLiMoi, doLiDmGiu, kgCanThucTe: null, pieces: plan.pieces, labelCutWidth },
        { nhomVthh, allowIdentical: Boolean(line.orderCode.trim()) }
      );
      const output = Math.round(typedQty * plan.pieces * 1000) / 1000;
      const allocated = Math.min(output, Math.max(0, remaining));
      remaining = Math.round((remaining - allocated) * 1000) / 1000;
      plans.push({ ...base, mother, nhomVthh, qty: typedQty, pieces: plan.pieces, output, allocated, result });
    } catch (err: any) {
      plans.push({ ...base, mother, nhomVthh, error: err?.message || 'Thông số cắt không hợp lệ.' });
    }
  }
  const planError = plans.find(plan => plan.error)?.error || '';
  if (!cardError && planError) cardError = planError;
  if (!cardError && chosen.length > 0 && remaining > 0) {
    cardError = `Còn thiếu ${remaining} thành phẩm. Thêm tấm nguồn để đủ đơn đích.`;
  }
  return { plans, error: cardError, covered: Math.round((finished - Math.max(0, remaining)) * 1000) / 1000, finished, w2: typedWidth, l2 };
}

function metersInName(tenSp: string): number[] {
  const values: number[] = [];
  for (const match of String(tenSp || '').matchAll(/(\d+(?:[.,]\d+)?)\s*m\b/giu)) {
    const n = parseMeterLabel(match[1]);
    if (n) values.push(n);
  }
  return values;
}

/** Mét trong tên SP, bỏ token trùng khổ — mét còn lại là m dài. */
function lengthFromProductName(tenSp: string, width: number | null): number | null {
  const values: number[] = [];
  for (const match of String(tenSp || '').matchAll(/(\d+(?:[.,]\d+)?)\s*m\b/giu)) {
    const n = parseMeterLabel(match[1]);
    if (n) values.push(n);
  }
  const rest = width ? values.filter(n => Math.abs(n - width) > 0.001) : values;
  if (rest.length === 0) return null;
  return rest[rest.length - 1];
}

export function LenCatLePanel({ onBack }: { onBack: () => void }) {
  const { canCreate, canEdit, canDelete } = useTabAccess('lenh-cat-le');
  const [lenhList, setLenhList] = useState<CatLeLenh[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [completingId, setCompletingId] = useState('');
  const [printSlips, setPrintSlips] = useState<WarehouseSlipPrintData[] | null>(null);
  const [viewLenh, setViewLenh] = useState<CatLeLenh | null>(null);
  const [approveLenh, setApproveLenh] = useState<CatLeLenh | null>(null);
  const [approveExportBusy, setApproveExportBusy] = useState(false);
  const [approveImportBusy, setApproveImportBusy] = useState(false);
  const [approveError, setApproveError] = useState('');
  const [stockWarehouses, setStockWarehouses] = useState<string[]>([]);
  const [stockWarehousesLoading, setStockWarehousesLoading] = useState(false);
  const [stockWarehousesError, setStockWarehousesError] = useState('');
  const [activeView, setActiveView] = useState<'list' | 'stock'>('list');
  const [stockRefreshNonce, setStockRefreshNonce] = useState(0);
  const [slipPrintModel, setSlipPrintModel] = useState<CatLeSlipPrintModel | null>(null);
  const [savedDemoState, setSavedDemoState] = useState<{
    lenhId: string;
    lenhFallback: CatLeLenh;
    lineIndex: number;
  } | null>(null);
  const [stockPickerLineKey, setStockPickerLineKey] = useState<string | null>(null);
  const [stockPickerSourceKey, setStockPickerSourceKey] = useState<string | null>(null);
  const loadStockWarehouses = useCallback(async () => {
    setStockWarehousesLoading(true);
    setStockWarehousesError('');
    try {
      const res = await fetch('/api/quan-ly-kho');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(readApiErrorMessage(res, data, 'Không tải được danh mục kho.'));
      const names = Array.from(
        new Set(
          ((data as { records?: Array<{ ten_kho?: string }> }).records || [])
            .map(r => String(r.ten_kho || '').trim())
            .filter(name => Boolean(name) && !isRetiredCatLeKho(name))
        )
      );
      setStockWarehouses(names);
    } catch (err: any) {
      const msg = err?.message || 'Không tải được danh mục kho.';
      setStockWarehousesError(msg);
      showAppToast(msg, 'error');
    } finally {
      setStockWarehousesLoading(false);
    }
  }, []);
  useEffect(() => {
    if (!viewLenh?.id && !approveLenh?.id && activeView !== 'stock' && !stockPickerLineKey) return;
    void loadStockWarehouses();
  }, [viewLenh?.id, approveLenh?.id, activeView, stockPickerLineKey, loadStockWarehouses]);

  // Modal lập lệnh
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmedByKey, setConfirmedByKey] = useState<Record<string, CatLeSanPhamLine>>({});
  const [demoLineKey, setDemoLineKey] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<ProductRow[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [formDataRevision, setFormDataRevision] = useState(0);
  const [sourceOrderIds, setSourceOrderIds] = useState<string[]>([]);
  const [formRegion, setFormRegion] = useState<'Tất cả' | 'Miền Bắc' | 'Miền Nam'>('Tất cả');
  const [modalError, setModalError] = useState('');
  const [tuNgay, setTuNgay] = useState('');
  const [denNgay, setDenNgay] = useState('');
  const [timSp, setTimSp] = useState('');
  const [trangThai, setTrangThai] = useState('all');
  const [ngayCat, setNgayCat] = useState(todayISO());
  const [nguoiThucHien, setNguoiThucHien] = useState('');
  const [nguoiLap, setNguoiLap] = useState('');
  const [lines, setLines] = useState<CutLine[]>([newCutLine()]);
  const [activeLineKey, setActiveLineKey] = useState('');
  const [sourceHost, setSourceHost] = useState<HTMLElement | null>(null);
  // Tạo lệnh từ đơn cắt lẻ kho (chỉ load Đơn cắt lẻ; Đơn theo quy cách đi Lệnh SX).
  const [cutOrders, setCutOrders] = useState<OrderRow[]>([]);
  const [cutOrdersLoading, setCutOrdersLoading] = useState(false);
  const [cutOrdersError, setCutOrdersError] = useState('');
  const [northCatalog, setNorthCatalog] = useState(() => new Map<string, Record<string, unknown>>());
  const [showAutofill, setShowAutofill] = useState(false);
  const [autofillDate, setAutofillDate] = useState('');
  const [autofillSearch, setAutofillSearch] = useState('');
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [selectedProductKeys, setSelectedProductKeys] = useState<string[]>([]);

  useEffect(() => {
    if (!showModal) return;
    let cancelled = false;
    setCatalogLoading(true);
    setCatalogError('');
    void loadCutProductCatalog()
      .then(({ rows, warnings }) => {
        if (cancelled) return;
        setNorthCatalog(new Map(rows.map(row => [String(row.id), row])));
        const normalized = normalizeProducts(rows);
        setCatalog(normalized);
        setCatalogError([...warnings, normalized.length ? '' : 'Danh mục sản phẩm đang trống.'].filter(Boolean).join(' '));
      })
      .catch(err => {
        if (!cancelled) setCatalogError(err instanceof Error ? err.message : 'Không tải được danh mục sản phẩm.');
      })
      .finally(() => {
        if (!cancelled) setCatalogLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showModal, formDataRevision]);

  useEffect(() => {
    if (!showModal) return;
    let cancelled = false;
    setCutOrdersLoading(true);
    setCutOrdersError('');
    void readCutFormApi('/api/don-hang')
      .then(data => {
        if (!cancelled) setCutOrders(normalizeOrders(data).filter(order => isRetailCutOrderType(order.orderType) && !order.isDeleted));
      })
      .catch(err => { if (!cancelled) setCutOrdersError(err instanceof Error ? err.message : 'Không tải được đơn cắt lẻ.'); })
      .finally(() => { if (!cancelled) setCutOrdersLoading(false); });
    return () => { cancelled = true; };
  }, [showModal, formDataRevision]);

  const catalogOptions = useMemo(() => sortProductsByKgThenMeters(catalog).map(product => ({
    ...product, sourceRegion: String(northCatalog.get(product.id)?.mien || '')
  })), [catalog, northCatalog]);

  const cutOrdersById = useMemo(
    () => new Map(cutOrders.map(order => [order.id, order])),
    [cutOrders]
  );

  // Ô Miền trên đầu form lọc danh sách đơn cắt lẻ và mã SP đích theo miền.
  const regionCutOrders = useMemo(() => formRegion === 'Tất cả'
    ? cutOrders
    : cutOrders.filter(order => isSouthOrderType(order.orderType) === (formRegion === 'Miền Nam')), [cutOrders, formRegion]);
  const targetCatalogOptions = useMemo(() => formRegion === 'Tất cả'
    ? catalogOptions
    : catalogOptions.filter(item => item.sourceRegion === formRegion), [catalogOptions, formRegion]);
  const autofillOrders = useMemo(() => {
    const day = autofillDate.trim();
    const q = autofillSearch.trim().toLocaleLowerCase('vi');
    return cutOrders.filter(order => {
      if (day) {
        const raw = String(order.orderDate || order.createdAt || '').slice(0, 10);
        if (raw && raw !== day) return false;
      }
      if (!q) return true;
      const hay = [order.orderCode, order.customer, ...order.products.flatMap(line => [line.productCode, line.productName, line.productionName, line.productionName])]
        .map(value => String(value || '').toLocaleLowerCase('vi'))
        .join(' ');
      return hay.includes(q);
    });
  }, [autofillDate, autofillSearch, cutOrders]);

  const autofillProducts = useMemo(() => {
    return autofillOrders
      .filter(order => selectedOrderIds.includes(order.id))
      .flatMap(order => order.products.map((line, index) => ({ order, line, index, key: `${order.id}::${index}` })));
  }, [autofillOrders, selectedOrderIds]);

  const openAutofill = () => {
    setAutofillDate('');
    setAutofillSearch('');
    setSelectedOrderIds([]);
    setSelectedProductKeys([]);
    setShowAutofill(true);
  };

  const buildLinesForCutOrder = (order: OrderRow): CutLine[] =>
    order.products.map(product => ({
      ...withCanonicalName(cutLineFromOrder(order, product), catalog),
      sourceOrderId: order.id
    }));

  const applySelectionSyncResult = (result: { nextIds: string[]; nextLines: CutLine[]; error: string }) => {
    setSourceOrderIds(result.nextIds);
    setLines(result.nextLines);
    setConfirmedByKey({});
    setDemoLineKey(null);
    setModalError(result.error);
  };

  const toggleSourceOrder = (id: string) => {
    const result = toggleSelectedCutOrder({
      currentIds: sourceOrderIds,
      currentLines: lines,
      targetOrderId: id,
      ordersById: cutOrdersById,
      isBlank: lineIsBlank,
      buildLinesForOrder: buildLinesForCutOrder,
      createBlankLine: newCutLine
    });
    if (result.error) {
      setModalError(result.error);
      return;
    }
    applySelectionSyncResult(result);
  };

  const selectMultipleSourceOrders = (ids: string[]) => {
    const result = selectMultipleCutOrders({
      currentIds: sourceOrderIds,
      currentLines: lines,
      targetOrderIds: ids,
      ordersById: cutOrdersById,
      isBlank: lineIsBlank,
      buildLinesForOrder: buildLinesForCutOrder
    });
    applySelectionSyncResult(result);
  };

  const clearSourceOrders = () => {
    const result = clearSelectedCutOrders({
      currentIds: sourceOrderIds,
      currentLines: lines,
      createBlankLine: newCutLine
    });
    applySelectionSyncResult(result);
  };

  const toggleAutofillOrder = (orderId: string) => {
    setSelectedOrderIds(prev => {
      const on = prev.includes(orderId);
      if (on) {
        setSelectedProductKeys(keys => keys.filter(key => !key.startsWith(`${orderId}::`)));
        return prev.filter(id => id !== orderId);
      }
      return [...prev, orderId];
    });
  };

  const applyAutofill = () => {
    const picked = autofillProducts
      .filter(item => selectedProductKeys.includes(item.key))
      .map(item => withCanonicalName(cutLineFromOrder(item.order, item.line), catalog));
    if (picked.length === 0) {
      setModalError('Vui lòng chọn ít nhất một sản phẩm trong đơn hàng.');
      return;
    }
    setLines(prev => {
      const kept = prev.filter(line => !lineIsBlank(line));
      return kept.length > 0 ? [...kept, ...picked] : picked;
    });
    setConfirmedByKey({});
    setModalError('');
    setShowAutofill(false);
  };

  const loadLenh = useCallback(async () => {
    setListLoading(true);
    try {
      const res = await fetch('/api/lenh-cat-le');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(readApiErrorMessage(res, data, 'Không tải được lệnh cắt.'));
      const records = Array.isArray((data as { records?: unknown }).records)
        ? ((data as { records: unknown[] }).records as CatLeLenh[])
        : [];
      setLenhList(records);
      setViewLenh(current => current ? records.find(r => r.id === current.id) || current : null);
      setApproveLenh(current => current ? records.find(r => r.id === current.id) || current : null);
    } catch (err: any) {
      setLenhList([]);
      showAppToast(err?.message || 'Không tải được lệnh cắt.', 'error');
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLenh();
  }, [loadLenh]);

  const openModal = () => {
    setSourceOrderIds([]);
    setShowAutofill(false);
    setEditingId(null);
    setNgayCat(todayISO());
    setNguoiThucHien('');
    setNguoiLap('');
    setLines([newCutLine()]);
    setConfirmedByKey({});
    setDemoLineKey(null);
    setModalError('');
    setShowModal(true);
  };

  const openEdit = (row: CatLeLenh) => {
    if (row.trang_thai !== 'moi') return;
    setSourceOrderIds([]);
    setShowAutofill(false);
    const products = normalizeCatLeSanPhamList(row.san_pham);
    setEditingId(row.id);
    setNgayCat(String(row.ngay_cat || '').slice(0, 10) || todayISO());
    setNguoiThucHien(row.nguoi_thuc_hien || '');
    setNguoiLap(row.nguoi_lap || '');
    setLines(products.length > 0 ? products.map(item => withCanonicalName(cutLineFromSaved(item), catalog)) : [newCutLine()]);
    setConfirmedByKey({});
    setDemoLineKey(null);
    setModalError('');
    setShowModal(true);
  };

  const updateLine = (key: string, patch: Partial<CutLine>) => {
    setConfirmedByKey({});
    setLines(prev => prev.map(line => (line.key === key ? { ...line, ...patch } : line)));
  };

  const commitSources = (key: string, sources: CutSource[]) => {
    setConfirmedByKey({});
    setLines(prev => prev.map(line => (line.key === key ? applySources(line, sources) : line)));
  };

  const catalogUnit = (match: ProductRow) => {
    const rawUnit = match.unit && match.unit !== '-' ? match.unit : '';
    if (!rawUnit) return 'Tấm';
    if (/cuộn/iu.test(rawUnit) && !/tấm/iu.test(rawUnit)) return 'Cuộn';
    if (/tấm/iu.test(rawUnit)) return 'Tấm';
    return rawUnit;
  };

  const pickTargetProduct = (key: string, nextValue: string) => {
    const raw = String(nextValue || '').trim();
    if (!raw) {
      updateLine(key, { targetCode: '', targetProductId: '', productionName: '', productName: '', dinhMucKgText: '', m2Text: '' });
      return;
    }
    const match = catalogOptions.find(item => item.id === raw) || findBaseProduct(catalogOptions, '', raw);
    if (!match) {
      updateLine(key, { targetCode: raw, targetProductId: '', dinhMucKgText: '', m2Text: '' });
      return;
    }
    const code = match.amisCode || match.code;
    const group = match.group && match.group !== 'Chưa nhóm' ? match.group : '';
    const length = parseMeterLabel(match.doDaiM);
    const width = parseMeterLabel(match.doDayM);
    setConfirmedByKey({});
    setLines(prev => prev.map(line => {
      if (line.key !== key) return line;
      const mDaiText = length ? String(length) : line.mDaiText;
      const khoRongText = width ? String(width) : line.khoRongText;
      const doLiDmText = doLiDmSo(match.doLiDm || '') || line.doLiDmText;
      const productionName = canonicalTenSanXuat({
        rawName: match.productionName || match.name,
        code,
        group,
        lengthText: mDaiText,
        widthText: khoRongText,
        doLiDm: doLiDmText
      }) || match.productionName || match.name;
      return {
        ...line,
        targetCode: code,
        targetProductId: match.id,
        productionName,
        productName: match.name || match.tenGoc || '',
        unit: catalogUnit(match),
        nhomVthh: group || line.nhomVthh,
        doLiDmText,
        dinhMucKgText: doLiDmSo(match.dinhMucKg || extractDinhMucKg(match.productionName || '')),
        mDaiText,
        khoRongText,
        m2Text: ''
      };
    }));
  };

  const pickCatalogProduct = (key: string, nextValue: string, sourceKey?: string) => {
    const raw = String(nextValue || '').trim();
    const match = raw
      ? catalogOptions.find(item => item.id === raw) || findBaseProduct(catalogOptions, '', raw)
      : undefined;
    setConfirmedByKey({});
    setLines(prev => prev.map(line => {
      if (line.key !== key) return line;
      const targetKey = sourceKey || line.sources[0]?.key || '';
      const previous = line.sources.find(source => source.key === targetKey) || newCutSource();
      let nextSource: CutSource = { ...previous, key: targetKey || previous.key, amisCode: raw, productId: '', sourceStockSnapshot: null, sourceOriginMaCu: '' };
      if (match) {
        const code = match.amisCode || match.code;
        const northRow = northCatalog.get(match.id);
        const dims = northRow ? northCutConversion(northRow) : null;
        const unit = catalogUnit(match);
        const roll = /cuộn|cuon/iu.test(unit);
        const sheetKgNum = roll
          ? dims?.trong_luong_kg_cuon ?? dims?.trong_luong_kg_tam
          : dims?.trong_luong_kg_tam ?? dims?.trong_luong_kg_cuon;
        const fallbackWeight = match.totalWeight && match.totalWeight !== '-' ? match.totalWeight : '';
        nextSource = {
          ...nextSource,
          productId: match.id,
          amisCode: code,
          unit,
          sheetKg: sheetKgNum ? String(sheetKgNum) : fallbackWeight,
          nhomVthh: match.group && match.group !== 'Chưa nhóm' ? match.group : '',
          sourceStockSnapshot: null,
          sourceOriginMaCu: ''
        };
      }
      const sources = line.sources.some(source => source.key === nextSource.key)
        ? line.sources.map(source => source.key === nextSource.key ? nextSource : source)
        : [...line.sources, nextSource];
      return applySources(line, sources);
    }));
  };

  const buildLineFromStockItem = (baseLine: CutLine, item: SourceStockItem): { source?: CutSource; catalogId?: string; error?: string } => {
    const codeLower = normCodeKey(item.maSp || item.maAmis);
    const exactMatches = catalogOptions.filter(opt =>
      [opt.amisCode, opt.code, opt.newCode].some(v => normCodeKey(v) === codeLower)
    );
    if (!item.region && exactMatches.length === 1 && !item.isVariant) {
      const catMatch = exactMatches[0];
      const catRow = northCatalog.get(catMatch.id);
      const catDims = catRow ? northCutConversion(catRow) : null;
      const catLen = catDims?.kho_tam_dai_m ?? catDims?.kho_cuon_dai_m ?? parseMeterLabel(catMatch.doDaiM);
      const sameLen = item.mDaiPerUnit === null || catLen === null || Math.abs(item.mDaiPerUnit - catLen) <= 1e-6;
      if (sameLen) {
        return { catalogId: catMatch.id };
      }
    }
    const mother = cutStockMother(item.raw);
    if (!mother || !(mother.l1 > 0) || !(mother.a1 > 0)) {
      return {
        error: `Dòng tồn "${item.maSp || item.tenSp}" thiếu kích thước (m² / m dài) nên chưa thể dùng làm nguồn cắt.`
      };
    }
    return {
      source: {
        key: newCutSource().key,
        productId: '',
        amisCode: item.maSp || mother.maSp,
        unit: item.donVi || mother.donVi || 'Tấm',
        qtyText: '',
        sheetKg: mother.kg1 > 0 ? String(mother.kg1) : '',
        nhomVthh: item.nhomVthh || '',
        sourceStockSnapshot: mother,
        sourceOriginMaCu: item.maSpCu || ''
      } satisfies CutSource
    };
  };

  const pickFromSourceStock = (key: string, item: SourceStockItem) => {
    const current = lines.find(l => l.key === key) || newCutLine();
    const resolved = buildLineFromStockItem(current, item);
    if (resolved.error) {
      setModalError(resolved.error);
      showAppToast(resolved.error, 'error');
      return;
    }
    if (resolved.catalogId) {
      setModalError('');
      pickCatalogProduct(key, resolved.catalogId, stockPickerSourceKey || undefined);
      setStockPickerLineKey(null);
      return;
    }
    if (resolved.source) {
      setModalError('');
      setConfirmedByKey({});
      setLines(prev => prev.map(l => {
        if (l.key !== key) return l;
        const sourceKey = stockPickerSourceKey || l.sources.find(source => !source.amisCode.trim())?.key || l.sources[0]?.key;
        const sources = l.sources.map(source => source.key === sourceKey ? { ...resolved.source!, key: source.key } : source);
        return applySources(l, sources);
      }));
      setStockPickerLineKey(null);
    }
  };

  const pickMultipleSourceStock = (key: string, items: SourceStockItem[], qtyByKey?: Record<string, number>) => {
    if (!items.length) return;
    const current = lines.find(line => line.key === key);
    if (!current) return;
    const prepared = items.map((item, index) => buildLineFromStockItem(index === 0 ? current : newCutLine(), item));
    const failure = prepared.find(result => result.error || !result.source);
    if (failure) {
      const message = failure.error || 'Không thể chọn nguồn này; vui lòng chọn nguồn có đủ thông số.';
      setModalError(message);
      showAppToast(message, 'error');
      return;
    }
    const [first, ...rest] = prepared.map((result, index) => {
      const qty = qtyByKey?.[items[index].key];
      return qty && qty > 0 ? { ...result.source!, qtyText: String(qty) } : result.source!;
    });
    setLines(prev => prev.map(line => {
      if (line.key !== key) return line;
      const targetKey = stockPickerSourceKey || line.sources.find(source => !source.amisCode.trim())?.key || line.sources[0]?.key;
      const sources = targetKey && line.sources.some(source => source.key === targetKey)
        ? line.sources.flatMap(source => source.key === targetKey ? [{ ...first, key: source.key }, ...rest] : [source])
        : [...line.sources, first, ...rest];
      return applySources(line, sources);
    }));
    setConfirmedByKey({});
    setModalError('');
    setStockPickerLineKey(null);
    if (items.some(item => !item.tenKho || item.tonCuoiSl <= 0)) {
      showAppToast('Đã thêm nguồn vào nháp; một số nguồn chưa có tồn dương tại kho.', 'error');
    }
  };

  /** Thông số tấm đích + tồn đã giữ cho dòng khác, để panel tự gợi ý nguồn. */
  const stockSuggestionFor = (key: string) => {
    const line = lines.find(item => item.key === key);
    if (!line) return undefined;
    const targetProduct = findBaseProduct(catalogOptions, line.targetProductId, line.targetCode);
    const originCode = targetProduct?.amisOldCode?.trim() || line.targetCode || line.amisCode;
    const regions = line.region === 'slBac' ? ['Miền Bắc'] : line.region === 'slNam' ? ['Miền Nam'] : [];
    const options: CutSourcePlanOptions = {
      regions,
      allowUnassigned: true,
      originCodes: [originCode, line.amisCode, line.targetCode].filter(code => code.trim())
    };
    const reservedByCode: Record<string, number> = {};
    for (const other of lines) {
      if (other.key === key) continue;
      for (const source of other.sources) {
        const qty = parseLocalizedNumber(source.qtyText);
        const code = source.amisCode.trim().toLocaleLowerCase('vi');
        if (code && Number.isFinite(qty) && qty > 0) reservedByCode[code] = (reservedByCode[code] || 0) + qty;
      }
    }
    return {
      target: {
        originCode,
        productId: line.targetProductId,
        productionName: line.productionName,
        width: line.khoRongText,
        length: line.mDaiText,
        doLi: line.doLiText,
        doLiDm: line.doLiDmText,
        kgPerUnit: line.dinhMucKgText,
        quantity: destinationQuantity(line),
        unit: line.unit,
        mang: targetProduct?.mang || line.productionName.match(/\b(?:ECO|STD|LUX|SUN\s*PC)\b/iu)?.[0] || '',
        hangPhe: targetProduct?.hangPhe || ''
      },
      options,
      reservedByCode
    };
  };

  const openDraftFromSourceStock = (item: SourceStockItem) => {
    const fresh = newCutLine();
    const mother = cutStockMother(item.raw);
    if (!mother || !(mother.l1 > 0) || !(mother.a1 > 0)) {
      showAppToast(`Dòng tồn "${item.maSp || item.tenSp}" thiếu kích thước (m² / m dài) nên chưa thể lập lệnh nháp.`, 'error');
      return;
    }
    const populated = applySources(fresh, [{
      key: fresh.sources[0]?.key || newCutSource().key,
      productId: '',
      amisCode: item.maSp || mother.maSp,
      unit: item.donVi || mother.donVi || 'Tấm',
      qtyText: '',
      sheetKg: mother.kg1 > 0 ? String(mother.kg1) : '',
      nhomVthh: item.nhomVthh || '',
      sourceStockSnapshot: mother,
      sourceOriginMaCu: item.maSpCu || ''
    }]);
    setSourceOrderIds([]);
    setShowAutofill(false);
    setEditingId(null);
    setNgayCat(todayISO());
    setNguoiThucHien('');
    setNguoiLap('');
    setLines([populated]);
    setConfirmedByKey({});
    setDemoLineKey(null);
    setModalError('');
    setShowModal(true);
  };

  const removeLine = (key: string) => {
    setConfirmedByKey({});
    setDemoLineKey(prev => (prev === key ? null : prev));
    if (lines.length <= 1) return;
    const nextLines = lines.filter(line => line.key !== key);
    setLines(nextLines);
    setSourceOrderIds(prev => reconcileSelectedCutOrderIds(prev, nextLines));
  };

  interface LinePreview {
    mother: CatLeMother | null;
    nhomVthh: string;
    w2: number | null;
    l2: number | null;
    qty: number;
    pieces: number;
    result: ReturnType<typeof computeCatLe> | null;
    error: string;
    plans: SourcePlan[];
    covered: number;
  }

  const previews: LinePreview[] = useMemo(() => {
    return lines.map(line => {
      const empty: LinePreview = { mother: null, nhomVthh: '', w2: null, l2: null, qty: 0, pieces: 1, result: null, error: '', plans: [], covered: 0 };
      if (!line.targetCode.trim() && !line.mDaiText.trim() && !line.conCanText.trim() && !line.sources.some(source => source.amisCode.trim())) return empty;
      const planned = planCutSources(line, catalog, northCatalog);
      const first = planned.plans[0];
      return {
        mother: first?.mother || null,
        nhomVthh: first?.nhomVthh || line.nhomVthh,
        w2: first?.w2 || planned.w2,
        l2: planned.l2,
        qty: planned.plans.reduce((sum, plan) => sum + plan.qty, 0),
        pieces: first?.pieces || 1,
        result: first?.result || null,
        error: planned.error,
        plans: planned.plans,
        covered: planned.covered
      };
    });
  }, [lines, catalog, northCatalog]);

  const totals = useMemo(() => {
    let qtyCon = 0;
    previews.forEach((preview, index) => {
      if (!preview.result) return;
      const finished = parseLocalizedNumber(lines[index]?.conCanText);
      qtyCon += Number.isFinite(finished) && finished > 0 ? finished : 0;
    });
    return { qtyCon };
  }, [previews, lines]);

  const canSave =
    lines.length > 0 &&
    lines.every((_, index) => {
      const preview = previews[index];
      return preview && preview.mother && preview.result && !preview.error;
    });

  const filteredLenh = useMemo(() => {
    const q = timSp.trim().toLocaleLowerCase('vi');
    return lenhList.filter(row => {
      if (trangThai !== 'all' && String(row.trang_thai || '') !== trangThai) return false;
      const day = String(row.ngay_cat || '').slice(0, 10);
      if (!day) {
        if (tuNgay || denNgay) return false;
      } else {
        if (tuNgay && day < tuNgay) return false;
        if (denNgay && day > denNgay) return false;
      }
      if (q) {
        const products = normalizeCatLeSanPhamList(row.san_pham);
        const hay = [
          row.ma_lenh,
          row.nguoi_thuc_hien,
          row.nguoi_lap,
          row.ghi_chu,
          row.ma_phieu_xuat,
          row.ma_phieu_nhap_tp,
          row.ma_phieu_nhap_thua,
          ...products.flatMap(item => [
            item.san_pham_nguon?.ma_sp,
            item.san_pham_nguon?.ten_sp,
            item.san_pham_cat_1?.ten_sp,
            item.san_pham_cat_2?.ten_sp,
            item.san_pham_cat_3?.ten_sp
          ])
        ]
          .map(v => String(v ?? '').toLocaleLowerCase('vi'))
          .join(' | ');
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [lenhList, tuNgay, denNgay, timSp, trangThai]);

  const openPrint = (row: CatLeLenh) => {
    const slips = buildCatLePrintSlips(row).map(slip => toPrintData(slip));
    if (slips.length === 0) {
      showAppToast('Lệnh chưa ghi kho — chưa có phiếu để in.', 'error');
      return;
    }
    setPrintSlips(slips);
  };

  const showSlipPreview = (lenh: Parameters<typeof buildCatLePrintSlips>[0]) => {
    const slips = buildCatLePrintSlips(lenh, { preview: true }).map(slip => toPrintData(slip, true));
    if (slips.length === 0) {
      showAppToast('Chưa có sản phẩm để xem trước phiếu nhập / xuất.', 'error');
      return;
    }
    setPrintSlips(slips);
  };

  /** Mã cũ chốt cho dòng: ưu tiên mã cũ đã lưu trong danh mục (quy về gốc). */
  const originCuForLine = (line: CutLine, mother: CatLeMother): string => {
    const baseAmis = mother.maAmis || mother.maSp;
    const srcRow = findBaseProduct(catalog, line.productId, line.amisCode.trim());
    return resolveOriginMaCu(line.sourceOriginMaCu || srcRow?.amisOldCode, baseAmis);
  };

  const buildSanPhamLineForForm = (line: CutLine, preview: LinePreview, plan?: SourcePlan): CatLeSanPhamLine => {
    const chosen = plan || preview.plans[0];
    const source = chosen ? line.sources.find(item => item.key === chosen.sourceKey) : undefined;
    const view = source ? lineForSource(line, source) : line;
    const mother = (chosen?.mother || preview.mother) as CatLeMother;
    return buildCatLeSanPhamLine({
      idSanPhamTrongKho: view.productId,
      mother,
      nhomVthh: chosen?.nhomVthh || preview.nhomVthh,
      qty: chosen?.qty || preview.qty,
      w2: (chosen?.w2 || preview.w2) as number,
      l2: (chosen?.l2 || preview.l2) as number,
      doLiMoi: doLiHaForLine(view, mother.doLi),
      kgCanThucTe: null,
      pieces: chosen?.pieces || preview.pieces,
      ghiChu: line.ghiChu.trim(),
      doLiDm: line.doLiDmText,
      originMaCu: originCuForLine(view, mother),
      allowIdentical: Boolean(line.orderCode.trim()),
      tenSanXuat: line.productionName.trim(),
      ngayCat,
      ...temArgsFromCutLine(line)
    });
  };

  const linesFromForm = (): CatLeSanPhamLine[] =>
    lines.flatMap((line, index) => {
      const preview = previews[index];
      const plans = preview?.plans.filter(plan => plan.mother && plan.result && !plan.error) || [];
      return (plans.length > 0 ? plans : [undefined]).map(plan => buildSanPhamLineForForm(line, preview, plan));
    });

  const demoTarget = useMemo(() => {
    if (!showModal || !demoLineKey) return null;
    const index = lines.findIndex(line => line.key === demoLineKey);
    if (index < 0) return null;
    const line = lines[index];
    const regionTotal = regionSlTotal(line);
    const demoLine = {
      ...line,
      conCanText: regionTotal > 0 ? String(regionTotal) : line.conCanText
    };
    const preview = previews[index] || {
      mother: null,
      nhomVthh: '',
      w2: null,
      l2: null,
      qty: 0,
      pieces: 1,
      result: null,
      error: '',
      plans: [],
      covered: 0
    };
    let built: CatLeSanPhamLine | null = confirmedByKey[line.key] || null;
    if (!built && preview.mother && preview.result && !preview.error) {
      try {
        built = buildSanPhamLineForForm(line, preview);
      } catch {
        built = null;
      }
    }
    const meterSummary = built
      ? summarizeCatLeLineMeters(built, { lineIndex: index, ngayCat, trangThai: 'moi' })
      : null;
    return { index, line: demoLine, preview, built, meterSummary };
  }, [showModal, demoLineKey, lines, previews, confirmedByKey, catalog, ngayCat]);

  const savedDemoTarget = useMemo(() => {
    if (!savedDemoState) return null;
    const lenh = lenhList.find(item => item.id === savedDemoState.lenhId) || savedDemoState.lenhFallback;
    const products = normalizeCatLeSanPhamList(lenh.san_pham);
    if (products.length === 0) return null;
    const safeIndex = Math.max(0, Math.min(savedDemoState.lineIndex, products.length - 1));
    const currentLine = products[safeIndex];
    const args = buildCatLeDemoArgsFromSavedLine(currentLine, {
      lineIndex: safeIndex,
      ngayCat: lenh.ngay_cat,
      trangThai: lenh.trang_thai,
      khoActions: lenh.kho_actions
    });
    const lineTabs = products.map((productLine, idx) => {
      const ledgerState = buildCatLeSavedLineLedger(productLine, idx, lenh.kho_actions, lenh.trang_thai);
      return {
        index: idx,
        label: `SP ${idx + 1}`,
        code: String(productLine.san_pham_nguon.ma_amis || productLine.san_pham_nguon.ma_sp || '').trim(),
        postedLabel:
          ledgerState.dataMode === 'actual'
            ? 'Thực tế'
            : ledgerState.dataMode === 'partial_actual'
              ? 'Một phần'
              : 'Dự kiến'
      };
    });
    const slipContext: CatLeDemoSlipContext = {
      maLenh: lenh.ma_lenh,
      ngayCat: lenh.ngay_cat,
      trangThai: lenh.trang_thai,
      nguoiLap: lenh.nguoi_lap,
      nguoiThucHien: lenh.nguoi_thuc_hien,
      totalLines: products.length,
      activeLineIndex: safeIndex,
      lineTabs,
      onSelectLine: nextIndex =>
        setSavedDemoState(prev => (prev ? { ...prev, lineIndex: nextIndex } : null)),
      ledger: args.ledger
    };
    return { index: safeIndex, args, slipContext };
  }, [savedDemoState, lenhList]);

  const confirmLine = (key: string, index: number) => {
    if (confirmedByKey[key]) {
      setConfirmedByKey(prev => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }
    const preview = previews[index];
    const line = lines[index];
    if (!line || !preview?.mother || !preview.result || preview.error) {
      setModalError(preview?.error || 'Chưa đủ Dài (m) và SL (tổng) để xem sản phẩm cắt ra.');
      return;
    }
    try {
      const built = buildSanPhamLineForForm(line, preview);
      setConfirmedByKey(prev => ({ ...prev, [key]: built }));
      setModalError('');
    } catch (err: any) {
      setModalError(err?.message || 'Không xem được sản phẩm cắt ra.');
    }
  };

  const handleSaveModal = async () => {
    if (!canSave) {
      setModalError('Còn dòng chưa hợp lệ — kiểm tra Mã AMIS, Dài (m) và SL (tổng).');
      return;
    }
    setSaving(true);
    setModalError('');
    try {
      const sanPham = lines.flatMap((line, index) => {
        const preview = previews[index];
        return preview.plans.filter(plan => plan.mother && plan.result && !plan.error).map(plan => {
          const mother = plan.mother as CatLeMother;
          const source = line.sources.find(item => item.key === plan.sourceKey);
          const regionAmount = String(plan.allocated || '');
          return {
            idSanPhamTrongKho: source?.productId || '',
            orderCode: line.orderCode,
            maSpNguon: mother.maSp,
            tenSpNguon: mother.tenSp,
            donVi: mother.donVi,
            soLuong: plan.qty,
            kgNguon: mother.kg1,
            m2Nguon: mother.a1,
            mDaiNguon: mother.l1,
            tenGoc: mother.tenGoc,
            doLi: mother.doLi,
            doLiDm: normalizeDoLiDm(line.doLiDmText, 'li') || mother.doLiDm,
            doDayM: mother.doDayM,
            doDaiM: mother.doDaiM,
            mang: mother.mang,
            hangPhe: mother.hangPhe,
            maAmis: mother.maAmis,
            moTaTem: mother.moTaTem || '',
            nhomVthh: plan.nhomVthh,
            mDaiCat: plan.l2,
            khoRongM: plan.w2,
            doLiCat: doLiHaForLine(lineForSource(line, source || line.sources[0]), mother.doLi),
            tem: line.tem.trim(),
            mauTem: line.mauTem.trim(),
            danTem2Dau: line.danTem2Dau,
            slCan: plan.allocated || null,
            slBac: line.region === 'slBac' ? regionAmount : '',
            slTrung: line.region === 'slTrung' ? regionAmount : '',
            slNam: line.region === 'slNam' ? regionAmount : '',
            dinhMucKg: line.dinhMucKgText.trim(),
            tongKg: line.tongKgText.trim(),
            soConMotMe: plan.pieces,
            kgCanThucTe: null,
            ghiChu: line.ghiChu.trim()
          };
        });
      });
      const payload = {
        ngayCat,
        // Để trống kho → lúc Duyệt server suy theo nhóm VTHH từng dòng
        // (Đặc → Kho Đặc; Sóng → Kho Sóng; Rỗng → Kho Rỗng), không lộn kho.
        // SP cắt + phần thừa nhập lại chính kho nguồn của dòng.
        khoNguon: '',
        khoDich: '',
        nguoiThucHien: nguoiThucHien.trim(),
        nguoiLap: nguoiLap.trim(),
        sanPham
      };
      const res = await fetch(editingId ? `/api/lenh-cat-le/${encodeURIComponent(editingId)}` : '/api/lenh-cat-le', {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(readApiErrorMessage(res, data, editingId ? 'Không sửa được lệnh cắt.' : 'Không tạo được lệnh cắt.'));
      showAppToast(editingId ? 'Đã lưu sửa. Bấm Duyệt để ghi kho.' : 'Đã lưu lệnh chờ duyệt. Bấm Duyệt để ghi kho.', 'success');
      setDemoLineKey(null);
      setShowModal(false);
    } catch (err: any) {
      setModalError(err?.message || 'Không lưu được lệnh cắt.');
    } finally {
      setSaving(false);
      void loadLenh();
    }
  };

  const openApproveModal = (row: CatLeLenh) => {
    setApproveError('');
    setApproveLenh(row);
  };

  const handleApproveExport = async () => {
    if (!approveLenh || approveExportBusy || approveImportBusy || !canEdit) return;
    setApproveError('');
    setApproveExportBusy(true);
    setCompletingId(approveLenh.id);
    try {
      const res = await fetch(`/api/lenh-cat-le/${encodeURIComponent(approveLenh.id)}/duyet-xuat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 409) void loadLenh();
        throw new Error(readApiErrorMessage(res, data, 'Không duyệt được lệnh xuất kho.'));
      }
      const record = (data as { record?: CatLeLenh }).record;
      if (record) {
        setApproveLenh(record);
        setViewLenh(current => (current?.id === record.id ? record : current));
      }
      showAppToast(
        (data as { alreadyDone?: boolean }).alreadyDone
          ? 'Lệnh xuất kho đã được duyệt trước đó.'
          : 'Đã duyệt lệnh xuất kho sản phẩm nguồn. Tiếp tục chọn kho đích cho sản phẩm cuối.',
        'success'
      );
      invalidateCutStockCache();
      setStockRefreshNonce(n => n + 1);
      void loadLenh();
    } catch (err: any) {
      const msg = err?.message || 'Không duyệt được lệnh xuất kho.';
      setApproveError(msg);
      showAppToast(msg, 'error');
    } finally {
      setApproveExportBusy(false);
      setCompletingId('');
    }
  };

  const handleApproveImport = async (khoByKey: Record<string, string>) => {
    if (!approveLenh || approveExportBusy || approveImportBusy || !canEdit) return;
    setApproveError('');
    setApproveImportBusy(true);
    setCompletingId(approveLenh.id);
    try {
      const res = await fetch(`/api/lenh-cat-le/${encodeURIComponent(approveLenh.id)}/hoan-thanh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          khoByKey,
          requireKhoDich: true,
          requireExportedFirst: true
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 409) void loadLenh();
        throw new Error(readApiErrorMessage(res, data, 'Không duyệt được phiếu nhập kho.'));
      }
      const record = (data as { record?: CatLeLenh }).record;
      const warning = String((data as { warning?: string }).warning || '').trim();
      setApproveLenh(null);
      if (record) {
        setViewLenh(current => (current?.id === record.id ? record : current));
        openPrint(record);
      }
      showAppToast('Đã duyệt và tạo các phiếu nhập kho liên quan.', 'success');
      if (warning) showAppToast(warning, 'error');
      invalidateCutStockCache();
      setStockRefreshNonce(n => n + 1);
      void loadLenh();
    } catch (err: any) {
      const msg = err?.message || 'Không duyệt được phiếu nhập kho.';
      setApproveError(msg);
      showAppToast(msg, 'error');
    } finally {
      setApproveImportBusy(false);
      setCompletingId('');
    }
  };

  const stockAction = (index: number, kind: CatLeStockKind) => {
    if (!viewLenh) return null;
    const key = catLeStockKey(index, kind);
    const done = viewLenh.kho_actions?.[key];
    if (done) return <div className="break-all text-[11px] font-semibold text-emerald-700">
      <span className="block">Đã {kind === 'nguon' ? 'xuất' : 'nhập'} · {done.kho}</span>
      <button type="button" className="text-left underline" onClick={() => openPrint(viewLenh)}>{done.ma_phieu}</button>
    </div>;
    if (viewLenh.trang_thai !== 'moi') return <span className="text-xs text-zinc-500">{viewLenh.trang_thai === 'hoan_thanh' ? 'Đã ghi kho khi duyệt' : 'Đã hủy'}</span>;
    return <span className="text-xs text-zinc-400">Chờ duyệt</span>;
  };

  const handleCancel = async (id: string) => {
    if (!window.confirm('Hủy lệnh cắt này?')) return;
    try {
      const res = await fetch(`/api/lenh-cat-le/${encodeURIComponent(id)}/huy`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(readApiErrorMessage(res, data, 'Không hủy được lệnh cắt.'));
      showAppToast('Đã hủy lệnh cắt.', 'success');
      void loadLenh();
    } catch (err: any) {
      showAppToast(err?.message || 'Không hủy được lệnh cắt.', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Xóa lệnh cắt này?')) return;
    try {
      const res = await fetch(`/api/lenh-cat-le/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(readApiErrorMessage(res, data, 'Không xóa được lệnh cắt.'));
      showAppToast('Đã xóa lệnh cắt.', 'success');
      void loadLenh();
    } catch (err: any) {
      showAppToast(err?.message || 'Không xóa được lệnh cắt.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <BackButton onClick={onBack} />
        <div>
          <h2 className="text-lg font-black text-zinc-900">Lệnh cắt lẻ</h2>
          <p className="text-xs font-semibold text-zinc-500">
            Một lệnh nhiều sản phẩm. Lưu không ghi kho. Bấm Duyệt để xuất kho nguồn một lần, chọn kho đích sản phẩm cuối và tạo các phiếu nhập kho. Đã ghi kho thì không sửa/xóa/hủy lệnh.
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {canCreate && (
            <button
              onClick={openModal}
              className="flex items-center gap-1 rounded-lg bg-[#ef1b2d] px-4 py-2 text-sm font-black text-white"
            >
              <Plus size={16} /> Tạo mới
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveView('list')}
          className={`rounded-lg border px-3 py-1.5 text-xs font-black transition ${
            activeView === 'list'
              ? 'border-[#ef1b2d] bg-[#ef1b2d] text-white'
              : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
          }`}
        >
          Danh sách lệnh cắt
        </button>
        <button
          type="button"
          onClick={() => setActiveView('stock')}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-black transition ${
            activeView === 'stock'
              ? 'border-[#ef1b2d] bg-[#ef1b2d] text-white'
              : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
          }`}
        >
          <Search className="h-3.5 w-3.5" />
          Tìm SP nguồn &amp; Tồn cuối
        </button>
      </div>

      {activeView === 'stock' ? (
        <SourceStockLookupPanel
          warehouses={stockWarehouses}
          refreshNonce={stockRefreshNonce}
          mode="view"
          onCreateDraftFromStock={canCreate ? openDraftFromSourceStock : undefined}
        />
      ) : (
        <>
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Từ ngày</span>
            <VnCalendarPicker value={tuNgay} onChange={setTuNgay} />
          </div>
          <div className="space-y-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Đến ngày</span>
            <VnCalendarPicker value={denNgay} onChange={setDenNgay} />
          </div>
          <label className="min-w-[200px] flex-1 space-y-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Tìm SP</span>
            <input
              value={timSp}
              onChange={e => setTimSp(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d]"
              placeholder="Mã / QR / tên / tính chất / nhóm"
            />
          </label>
          <label className="w-44 space-y-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Trạng thái</span>
            <select
              value={trangThai}
              onChange={e => setTrangThai(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d]"
            >
              <option value="all">Tất cả</option>
              <option value="moi">Chờ duyệt</option>
              <option value="hoan_thanh">Đã duyệt</option>
              <option value="huy">Đã hủy</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => {
              void loadLenh();
            }}
            className="rounded-lg bg-[#ef1b2d] px-4 py-2 text-xs font-black uppercase tracking-wide text-white hover:bg-[#d41424]"
          >
            Xem
          </button>
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-3 border-b px-3 py-2">
          <div className="text-xs font-black uppercase text-zinc-600">
            Danh sách lệnh cắt {listLoading ? '(đang tải...)' : `(${filteredLenh.length})`}
          </div>
          {(tuNgay || denNgay || timSp.trim() || trangThai !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setTuNgay('');
                setDenNgay('');
                setTimSp('');
                setTrangThai('all');
              }}
              className="ml-auto rounded-lg border px-3 py-2 text-xs font-bold text-zinc-600"
            >
              Xóa lọc
            </button>
          )}
        </div>
        <div className="overflow-auto">
          <table className="w-full min-w-[980px] text-left text-xs">
            <thead className="bg-zinc-50 text-[10px] uppercase text-zinc-500">
              <tr>
                <th className="px-3 py-2">Ngày</th>
                <th className="px-3 py-2">Sản phẩm nguồn</th>
                <th className="px-3 py-2">Sản phẩm cắt 1</th>
                <th className="px-3 py-2">Sản phẩm cắt 2</th>
                <th className="px-3 py-2 text-right">SL thành phẩm</th>
                <th className="px-3 py-2">Trạng thái</th>
                <th className="px-3 py-2">Phiếu</th>
                <th className="px-3 py-2 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filteredLenh.map(row => {
                const products = normalizeCatLeSanPhamList(row.san_pham);
                const nguonList = products
                  .map(item => item.san_pham_nguon.ten_sp || item.san_pham_nguon.ma_sp)
                  .filter(Boolean);
                const cat1List = products
                  .map(item =>
                    catDisplayName(
                      item.san_pham_cat_1.ten_sp,
                      item.san_pham_nguon.mo_ta_tem,
                      item.san_pham_nguon.ten_sp
                    )
                  )
                  .filter(Boolean);
                const cat2List = products
                  .flatMap(item => [
                    item.san_pham_cat_2
                      ? catDisplayName(
                          item.san_pham_cat_2.ten_sp || '',
                          item.san_pham_nguon.mo_ta_tem,
                          item.san_pham_nguon.ten_sp
                        )
                      : null,
                    item.san_pham_cat_3
                      ? catDisplayName(
                          item.san_pham_cat_3.ten_sp || '',
                          item.san_pham_nguon.mo_ta_tem,
                          item.san_pham_nguon.ten_sp
                        )
                      : null
                  ])
                  .filter(Boolean);
                const soLuongCon = products.reduce(
                  (sum, item) =>
                    sum +
                    (Number(item.so_luong_cat_1) ||
                      (Number(item.san_pham_nguon.so_luong) || 0) * (Number(item.so_con_mot_me) || 1)),
                  0
                );
                return (
                <tr key={row.id} className="border-t">
                  <td className="px-3 py-2 font-semibold">{formatDateVN(row.ngay_cat)}</td>
                  <td className="px-3 py-2 font-semibold">
                    {products.length > 1 ? <p className="font-black text-zinc-500">{products.length} SP</p> : null}
                    <div className="space-y-1">
                      {nguonList.map((name, i) => (
                        <p key={i} className="border-b border-dashed border-zinc-100 pb-1 last:border-0 last:pb-0">{name}</p>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-2 font-semibold">
                    {cat1List.length > 0 ? (
                      <div className="space-y-1">
                        {cat1List.map((name, i) => (
                          <p key={i} className="border-b border-dashed border-zinc-100 pb-1 last:border-0 last:pb-0">{name}</p>
                        ))}
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-3 py-2 font-semibold">
                    {cat2List.length > 0 ? (
                      <div className="space-y-1">
                        {cat2List.map((name, i) => (
                          <p key={i} className="border-b border-dashed border-zinc-100 pb-1 last:border-0 last:pb-0">{name}</p>
                        ))}
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-3 py-2 text-right font-bold">{fmtQty(soLuongCon)}</td>
                  <td className="px-3 py-2 font-bold">
                    {(() => {
                      const actions = row.kho_actions || {};
                      const hasActions = Object.keys(actions).length > 0;
                      if (row.trang_thai === 'moi' && hasActions) {
                        const remExp = pendingCatLeExports(products, actions).length;
                        const remImp = pendingCatLeImports(products, actions).length;
                        return (
                          <div className="space-y-0.5">
                            <span>{trangThaiLabel(row.trang_thai)}</span>
                            <span className="block text-[10px] font-bold text-sky-700">
                              {remExp === 0 && remImp > 0 ? 'Đã xuất nguồn · Chờ nhập kho' : 'Đã ghi kho dở'}
                            </span>
                          </div>
                        );
                      }
                      return trangThaiLabel(row.trang_thai);
                    })()}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px]">
                    {[row.ma_phieu_xuat, row.ma_phieu_nhap_tp, row.ma_phieu_nhap_thua]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </td>
                  <td className="px-3 py-2">
                    <CatLeRowMenu>
                      {products.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSavedDemoState({ lenhId: row.id, lenhFallback: row, lineIndex: 0 })}
                          className={rowMenuItemClass('sky')}
                        >
                          <Play size={14} /> Demo
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSlipPrintModel(buildCatLeSlipPrintModel(row))}
                        className={rowMenuItemClass()}
                      >
                        <FileText size={14} /> Phiếu cắt
                      </button>
                      <button type="button" onClick={() => setViewLenh(row)} className={rowMenuItemClass()}>
                        <Search size={14} /> Xem
                      </button>
                      {(row.trang_thai === 'hoan_thanh' || Object.keys(row.kho_actions || {}).length > 0) && (
                        <button type="button" onClick={() => openPrint(row)} className={rowMenuItemClass()}>
                          <Printer size={14} /> In phiếu
                        </button>
                      )}
                      {row.trang_thai === 'moi' && canEdit && !Object.keys(row.kho_actions || {}).length && (
                        <button type="button" onClick={() => openEdit(row)} className={rowMenuItemClass()}>
                          <Pencil size={14} /> Sửa
                        </button>
                      )}
                      {row.trang_thai === 'moi' && canEdit && (
                        <button
                          type="button"
                          onClick={() => openApproveModal(row)}
                          disabled={!!completingId}
                          className={rowMenuItemClass('emerald')}
                        >
                          {completingId === row.id ? <Loader2 size={14} className="animate-spin" /> : <ClipboardCheck size={14} />}
                          Duyệt
                        </button>
                      )}
                      {row.trang_thai === 'moi' && canEdit && !Object.keys(row.kho_actions || {}).length && (
                        <button type="button" onClick={() => void handleCancel(row.id)} className={rowMenuItemClass('amber')}>
                          <X size={14} /> Hủy
                        </button>
                      )}
                      {row.trang_thai === 'moi' && canDelete && !Object.keys(row.kho_actions || {}).length && (
                        <button type="button" onClick={() => void handleDelete(row.id)} className={rowMenuItemClass('red')}>
                          <Trash2 size={14} /> Xóa
                        </button>
                      )}
                    </CatLeRowMenu>
                  </td>
                </tr>
                );
              })}
              {filteredLenh.length === 0 && !listLoading && (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center font-bold text-zinc-400">
                    {tuNgay || denNgay || timSp.trim() ? 'Chưa có lệnh cắt trong khoảng lọc này.' : 'Chưa có lệnh cắt nào.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

        </>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-1 sm:p-2 backdrop-blur-sm">
          <div className="flex h-full w-full flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl">
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-b bg-white px-4 py-3">
              <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">{editingId ? 'Sửa lệnh cắt lẻ' : 'Thêm lệnh cắt lẻ mới'}</h3>
              <span className="text-xs font-semibold text-zinc-500">Đủ trường như đơn cắt lẻ. Bấm Xem để xem số liệu xuất/cắt/còn, bấm Xem demo để mở hoạt ảnh mô phỏng cắt.</span>
              <button
                type="button"
                onClick={() => {
                  setDemoLineKey(null);
                  setShowModal(false);
                }}
                className="ml-auto rounded border p-2 text-zinc-600"
              >
                <X size={14} />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              <section className="grid grid-cols-1 gap-3 rounded-xl border border-amber-200 bg-amber-50/40 p-3 sm:grid-cols-2 xl:grid-cols-3">
                <div className="space-y-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Ngày lệnh cắt</span>
                  <VnCalendarPicker value={ngayCat} onChange={setNgayCat} />
                  <p className="text-[11px] font-semibold text-zinc-600">{formatDateVN(ngayCat)}</p>
                </div>
                <label className="space-y-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Người thực hiện</span>
                  <input value={nguoiThucHien} onChange={e => setNguoiThucHien(e.target.value)} placeholder="Người trực tiếp cắt" className={inputClass} />
                </label>
                <label className="space-y-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Người lập phiếu</span>
                  <input value={nguoiLap} onChange={e => setNguoiLap(e.target.value)} placeholder="Người lập lệnh" className={inputClass} />
                </label>
              </section>

              <section className="rounded-xl border border-sky-200 bg-sky-50/40 p-3">
                <div className="flex flex-nowrap items-center gap-2">
                  <select
                    aria-label="Lọc theo miền"
                    value={formRegion}
                    onChange={e => setFormRegion(e.target.value as typeof formRegion)}
                    className="h-10 shrink-0 rounded-lg border bg-white px-2 text-xs font-bold"
                  >
                    <option value="Tất cả">Tất cả miền</option>
                    <option value="Miền Bắc">Miền Bắc</option>
                    <option value="Miền Nam">Miền Nam</option>
                  </select>
                  <span className={`${cutFieldLabelClass} shrink-0`}>Chọn đơn cắt lẻ để tự điền</span>
                  <div className="min-w-0 flex-1">
                    <CutOrderMultiSelect
                      selectedIds={sourceOrderIds}
                      orders={regionCutOrders}
                      allOrders={cutOrders}
                      onToggleOrder={toggleSourceOrder}
                      onSelectOrders={selectMultipleSourceOrders}
                      onClearAll={clearSourceOrders}
                      isLoading={cutOrdersLoading}
                      disabled={catalogLoading}
                      errorText={cutOrdersError}
                      totalOrderCount={cutOrders.length}
                      inputClassName={cutFieldClass}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={catalogLoading || cutOrdersLoading}
                    onClick={() => setFormDataRevision(value => value + 1)}
                    className="h-10 shrink-0 rounded-lg border bg-white px-3 text-xs font-bold disabled:opacity-50"
                  >
                    {catalogLoading || cutOrdersLoading ? 'Đang tải dữ liệu…' : 'Tải lại dữ liệu'}
                  </button>
                  <button
                    type="button"
                    onClick={openAutofill}
                    disabled={cutOrdersLoading}
                    className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[#ef1b2d]/25 bg-red-50 px-3 text-xs font-extrabold text-[#ef1b2d] hover:bg-red-100 disabled:opacity-50"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    Tự điền từ đơn hàng
                  </button>
                </div>
                {catalogError || cutOrdersError ? <p role="alert" className="mt-2 text-xs font-bold text-red-700">
                  {[catalogError, cutOrdersError].filter(Boolean).join(' ')}
                </p> : null}
              </section>

              <RepeatableLinesBlock
                title="Sản phẩm"
                required
                columns={[]}
                linesClassName="flex flex-col gap-3"
                onAdd={() => {
                  setConfirmedByKey({});
                  setLines(prev => [...prev, newCutLine()]);
                }}
                addButtonClassName="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100"
                extraHeaderButtons={
                  <>
                    {canSave && (
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            setSlipPrintModel(
                              buildCatLeSlipPrintModel(
                                {
                                  ngay_cat: ngayCat,
                                  nguoi_lap: nguoiLap.trim(),
                                  nguoi_thuc_hien: nguoiThucHien.trim(),
                                  san_pham: linesFromForm()
                                },
                                { isDraft: true }
                              )
                            );
                          } catch (err: any) {
                            setModalError(err?.message || 'Không mở được mẫu phiếu cắt lẻ.');
                          }
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-black text-zinc-800 hover:bg-zinc-50"
                      >
                        <FileText size={14} /> Mẫu phiếu cắt lẻ
                      </button>
                    )}
                    {canSave && (
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            showSlipPreview({
                              ngay_cat: ngayCat,
                              kho_nguon: '',
                              kho_dich: '',
                              nguoi_lap: nguoiLap.trim(),
                              san_pham: linesFromForm()
                            });
                          } catch (err: any) {
                            setModalError(err?.message || 'Không xem trước được phiếu.');
                          }
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-3 text-xs font-black text-sky-800"
                      >
                        <Printer size={14} /> Xem trước phiếu
                      </button>
                    )}
                  </>
                }
              >
                <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,7fr)_minmax(0,3fr)] xl:items-start">
                <div className="min-w-0 space-y-2">
                <div className="hidden xl:grid-cols-[2.25rem_minmax(8.5rem,1.4fr)_minmax(8.5rem,1.7fr)_3.75rem_3.75rem_3.75rem_3.75rem_3.75rem_3.75rem_3.75rem_6.5rem] gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-wide text-emerald-900 xl:grid" data-cut-header>
                  <span>#</span><span>Mã SP đích *</span><span>Tên sản xuất đích</span><span className="text-right">SL *</span><span className="text-right">m dài *</span><span className="text-right">M2</span><span className="text-right">Hạ khổ</span><span className="text-right">Độ li ĐM</span><span className="text-right">ĐM kg</span><span className="text-right">Tổng kg</span><span />
                </div>
                {lines.map((line, index) => {
                  const isActiveLine = (lines.some(item => item.key === activeLineKey) ? activeLineKey : lines[0]?.key) === line.key;
                  const preview = previews[index];
                  const confirmed = confirmedByKey[line.key] || null;
                  const regionTotal = regionSlTotal(line);
                  const slTongText = regionTotal > 0 ? String(regionTotal) : line.conCanText;
                  const slNum = parseLocalizedNumber(slTongText);
                  const dmNum = parseLocalizedNumber(line.dinhMucKgText);
                  const tongKgShown = line.tongKgText.trim()
                    ? line.tongKgText
                    : preview?.result && preview.result.kgCon > 0 && slNum > 0
                      ? String(Math.round(preview.result.kgCon * slNum * 1000) / 1000)
                      : dmNum > 0 && slNum > 0
                        ? String(Math.round(dmNum * slNum * 100) / 100)
                      : '';
                  const sourceWidthM =
                    preview?.mother && preview.mother.doDayM && preview.mother.a1 > 0 && preview.mother.l1 > 0
                      ? preview.mother.a1 / preview.mother.l1
                      : null;
                  const unitLabel = preview?.mother?.donVi || line.unit.trim() || 'SP';
                  const targetCutQty = slNum > 0 ? slNum : preview?.result ? preview.qty * preview.pieces : 0;
                  return (
                    <div
                      key={line.key}
                      data-cut-line-card={index + 1}
                      onClickCapture={() => setActiveLineKey(line.key)}
                      onFocusCapture={() => setActiveLineKey(line.key)}
                      className={`space-y-2.5 rounded-xl border bg-white p-3 shadow-xs ${isActiveLine ? 'border-sky-400 ring-1 ring-sky-300' : 'border-zinc-200'}`}
                    >
                      <div className="grid grid-cols-1 gap-2.5">
                      {/* SP nguồn — chọn sau đơn đích, có thể nhiều tấm */}
                      {isActiveLine && sourceHost ? createPortal(
                      <div
                        data-cut-section="source"
                        className="space-y-2 rounded-lg border border-sky-200/90 bg-sky-50/40 p-2.5"
                      >
                        <p className="text-[11px] font-black text-sky-900">Nguồn cho dòng {index + 1}{line.targetCode ? ` · ${line.targetCode}` : ''}</p>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-sky-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                              2. SP nguồn
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setStockPickerSourceKey(line.sources.find(source => !source.amisCode.trim())?.key || line.sources[0]?.key || null);
                                setStockPickerLineKey(line.key);
                              }}
                              className="inline-flex h-6 items-center gap-1 rounded-md border border-sky-300 bg-white px-2 text-[11px] font-black text-sky-800 hover:bg-sky-50"
                            >
                              <Search className="h-3 w-3" /> Tra cứu tồn cuối
                            </button>
                            <span className="text-[11px] font-semibold text-sky-900/75">
                              Chọn nhiều tấm để cắt đủ 1 đơn đích
                            </span>
                            <button
                              type="button"
                              onClick={() => commitSources(line.key, [...line.sources, newCutSource()])}
                              className="inline-flex h-6 items-center gap-1 rounded-md border border-sky-400 bg-white px-2 text-[11px] font-black text-sky-800 hover:bg-sky-50"
                            >
                              <Plus className="h-3 w-3" /> Thêm tấm nguồn
                            </button>
                          </div>
                          {preview?.mother ? (
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                              {sourceWidthM != null ? (
                                <span className="rounded-md border border-sky-200 bg-white/90 px-2 py-0.5 text-zinc-700">
                                  Khổ nguồn: {fmtQty(sourceWidthM)}m
                                </span>
                              ) : null}
                              <span className="rounded-md border border-sky-200 bg-white/90 px-2 py-0.5 text-zinc-700">
                                Dài nguồn: {fmtQty(preview.mother.l1)}m
                              </span>
                              {preview.mother.doLi ? (
                                <span className="rounded-md border border-sky-200 bg-white/90 px-2 py-0.5 text-zinc-700">
                                  Độ li: {preview.mother.doLi}
                                </span>
                              ) : null}
                              {preview.mother.kg1 > 0 ? (
                                <span className="rounded-md border border-sky-200 bg-white/90 px-2 py-0.5 text-zinc-700">
                                  TL: {fmtQty(preview.mother.kg1)} kg/{unitLabel}
                                </span>
                              ) : null}
                              {preview.result && !preview.error ? (
                                <span className="rounded-md border border-sky-300 bg-sky-100 px-2 py-0.5 font-black text-sky-900">
                                  Xuất {fmtQty(preview.qty)} {unitLabel}
                                </span>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                        <div className="overflow-x-auto rounded-md border border-sky-100 bg-white/70">
                          <div className="grid min-w-[760px] grid-cols-[minmax(200px,1.2fr)_minmax(240px,1.6fr)_80px_96px_80px] gap-2 border-b border-sky-100 bg-sky-50 px-2 py-2 text-[10px] font-black uppercase tracking-wide text-zinc-500">
                            <span>Mã AMIS nguồn</span><span>Tên SP nguồn</span><span>ĐVT</span><span>SL đem cắt</span><span>Thao tác</span>
                          </div>
                          {line.sources.map((source, sourceIndex) => {
                            const sourceRow = source.productId ? catalogOptions.find(item => item.id === source.productId) : undefined;
                            const sourcePlan = preview?.plans.find(item => item.sourceKey === source.key);
                            const sourceName = sourcePlan?.mother?.tenSp || sourceRow?.productionName || sourceRow?.name || '';
                            return (
                              <div key={source.key} data-cut-row="source" className="min-w-[760px] border-b border-sky-100 p-2 last:border-b-0">
                                <div className="grid grid-cols-[minmax(200px,1.2fr)_minmax(240px,1.6fr)_80px_96px_80px] items-center gap-2">
                                  <div className="min-w-0">
                                    <SearchableSelect
                                      value={sourceRow ? sourceRow.id : source.amisCode}
                                      onChange={picked => pickCatalogProduct(line.key, picked, source.key)}
                                      options={catalogOptions}
                                      placeholder="Tìm mã AMIS hoặc tên SX..."
                                      emptyInputText={catalogLoading ? 'Đang tải mã AMIS nguồn...' : catalogOptions.length ? undefined : catalogError ? 'Chưa tải được mã — bấm Tải lại dữ liệu' : 'Danh mục sản phẩm đang trống'}
                                      title="Chọn tấm nguồn. Có thể thêm nhiều tấm để đủ số lượng đích."
                                      isLoading={catalogLoading}
                                      comboboxMode
                                      allowCustomValue
                                      skipUnchangedBlurCommit
                                      showAllWhenQueryMatchesSelection
                                      desktopAutoFlip
                                      dropdownMaxHeight={280}
                                      maxResults={CUT_AMIS_SEARCH_MAX_RESULTS}
                                      commaSearchMode="and"
                                      inputClassName={cutFieldClass}
                                      getValue={getCutAmisValue}
                                      getLabel={getCutAmisLabel}
                                      getOptionLabel={getCutAmisOptionLabel}
                                      getSearchText={getCutAmisSearchText}
                                      resolveSelectedItem={(options, value) => source.productId
                                        ? (options as ProductRow[]).find(product => product.id === source.productId) || null
                                        : resolveCutAmisSelectedItem(options, value)}
                                    />
                                  </div>
                                  <input value={sourceName} readOnly placeholder="Tên SP nguồn" aria-label={`Tên SP nguồn ${sourceIndex + 1}`} className={`${cutFieldClass} bg-white/80 text-zinc-700`} />
                                  <label>
                                    <input aria-label={`ĐVT nguồn ${sourceIndex + 1}`} value={source.unit} onChange={e => commitSources(line.key, line.sources.map(item => item.key === source.key ? { ...item, unit: e.target.value } : item))} className={`${cutFieldClass} text-center`} />
                                  </label>
                                  <label>
                                    <input
                                      aria-label={`SL đem cắt nguồn ${sourceIndex + 1}`}
                                      value={source.qtyText}
                                      onChange={e => commitSources(line.key, line.sources.map(item => item.key === source.key ? { ...item, qtyText: e.target.value } : item))}
                                      inputMode="numeric"
                                      placeholder={sourcePlan ? fmtQty(sourcePlan.qty) : 'Tự tính'}
                                      className={`${cutFieldClass} text-center`}
                                    />
                                  </label>
                                  <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    title="Tra cứu tồn của tấm này"
                                    onClick={() => {
                                      setStockPickerLineKey(line.key);
                                      setStockPickerSourceKey(source.key);
                                    }}
                                    className="mb-0.5 rounded-lg border border-sky-200 p-2 text-sky-800 hover:bg-sky-50"
                                  >
                                    <Search size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    title="Bỏ tấm nguồn"
                                    disabled={line.sources.length <= 1}
                                    onClick={() => commitSources(line.key, line.sources.filter(item => item.key !== source.key))}
                                    className="mb-0.5 rounded-lg border border-zinc-200 p-2 text-red-600 hover:bg-red-50 disabled:opacity-30"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                  </div>
                                </div>
                                {sourcePlan && !sourcePlan.error ? (
                                  <p className="mt-1 text-[11px] font-bold text-sky-900">
                                    Xuất {fmtQty(sourcePlan.qty)} · ra {fmtQty(sourcePlan.output)} thành phẩm · tính vào đơn {fmtQty(sourcePlan.allocated)}
                                  </p>
                                ) : null}
                              </div>
                            );
                          })}
                          {preview && destinationQuantity(line) > 0 ? (
                            <p className="text-[11px] font-black text-sky-950">
                              Đã đủ {fmtQty(preview.covered)} / {fmtQty(destinationQuantity(line))} thành phẩm đích
                            </p>
                          ) : null}
                        </div>
                      </div>,
                      sourceHost) : null}

                      {/* SP đích: một dòng dạng bảng (tiêu đề cột ở đầu danh sách) */}
                      <div data-cut-section="target" className="space-y-1.5">
                        <div data-cut-row="target-1" className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-[2.25rem_minmax(8.5rem,1.4fr)_minmax(8.5rem,1.7fr)_3.75rem_3.75rem_3.75rem_3.75rem_3.75rem_3.75rem_3.75rem_6.5rem] items-end xl:items-center">
                          <div className="col-span-full flex items-center gap-1.5 xl:col-span-1 xl:flex-col xl:gap-0.5">
                            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-zinc-100 px-1.5 text-xs font-black tabular-nums text-zinc-700">{index + 1}</span>
                            {line.orderCode ? <span title={`Đơn ${line.orderCode}`} className="truncate rounded border border-zinc-200 bg-zinc-50 px-1 text-[10px] font-bold text-zinc-600">{line.orderCode}</span> : null}
                          </div>
                          <div className="col-span-2 min-w-0 space-y-1 sm:col-span-2 xl:col-span-1">
                            <span className={`${cutFieldLabelClass} xl:sr-only`}>Mã SP đích *</span>
                            <SearchableSelect
                              value={line.targetProductId || line.targetCode}
                              onChange={picked => pickTargetProduct(line.key, picked)}
                              options={targetCatalogOptions}
                              placeholder="Chọn mã SP đích..."
                              emptyInputText={catalogLoading ? 'Đang tải mã...' : undefined}
                              title="Chọn sản phẩm đích trước. Mã, số lượng, m dài và m² là của đơn cần cắt."
                              isLoading={catalogLoading}
                              comboboxMode
                              allowCustomValue
                              skipUnchangedBlurCommit
                              showAllWhenQueryMatchesSelection
                              desktopAutoFlip
                              dropdownMaxHeight={280}
                              maxResults={CUT_AMIS_SEARCH_MAX_RESULTS}
                              commaSearchMode="and"
                              inputClassName={cutFieldClass}
                              getValue={getCutAmisValue}
                              getLabel={getCutAmisLabel}
                              getOptionLabel={getCutAmisOptionLabel}
                              getSearchText={getCutAmisSearchText}
                              resolveSelectedItem={(options, value) => line.targetProductId
                                ? (options as ProductRow[]).find(product => product.id === line.targetProductId) || null
                                : resolveCutAmisSelectedItem(options, value)}
                            />
                          </div>
                          <label className="col-span-2 min-w-0 space-y-1 sm:col-span-2 xl:col-span-1">
                            <span className={`${cutFieldLabelClass} xl:sr-only`}>Tên sản xuất đích</span>
                            <input
                              value={line.productionName}
                              title={line.productionName}
                              onChange={e => updateLine(line.key, { productionName: e.target.value, dinhMucKgText: doLiDmSo(extractDinhMucKg(e.target.value)) })}
                              placeholder="Tên sản xuất đích"
                              className={cutFieldClass}
                            />
                          </label>
                          <label className="min-w-0 space-y-1">
                            <span className={`${cutFieldLabelClass} xl:sr-only`}>Số lượng *</span>
                            <input
                              value={slTongText}
                              disabled={!line.region}
                              onChange={e => {
                                if (line.region) updateLine(line.key, { slBac: '', slTrung: '', slNam: '', [line.region]: e.target.value, conCanText: e.target.value, m2Text: '' });
                              }}
                              inputMode="decimal"
                              className={cutNumFieldClass}
                              placeholder="0"
                            />
                          </label>
                          <label className="min-w-0 space-y-1">
                            <span className={`${cutFieldLabelClass} xl:sr-only`}>m dài *</span>
                            <input
                              value={line.mDaiText}
                              onChange={e => {
                                const next = withCanonicalName({ ...line, mDaiText: e.target.value, m2Text: '' }, catalog);
                                updateLine(line.key, { mDaiText: e.target.value, m2Text: '', productionName: next.productionName });
                              }}
                              inputMode="decimal"
                              className={cutNumFieldClass}
                              placeholder="m"
                            />
                          </label>
                          <label className="min-w-0 space-y-1">
                            <span className={`${cutFieldLabelClass} xl:sr-only`}>M2</span>
                            <input value={destinationM2Text(line)} readOnly className={`${cutNumFieldClass} bg-emerald-50/80`} title="M2 của đơn đích" />
                          </label>
                          <label className="min-w-0 space-y-1">
                            <span className={`${cutFieldLabelClass} xl:sr-only`}>Hạ khổ rộng (m)</span>
                            <input
                              value={line.khoRongText}
                              onChange={e => {
                                const next = withCanonicalName({ ...line, khoRongText: e.target.value }, catalog);
                                updateLine(line.key, { khoRongText: e.target.value, m2Text: '', productionName: next.productionName });
                              }}
                              onWheel={e => e.currentTarget.blur()}
                              inputMode="decimal"
                              title="Hạ khổ rộng (m). Trống = giữ khổ tấm chính. Khổ mới ghi vào mã AMIS."
                              placeholder={sourceWidthM != null ? `${fmtQty(sourceWidthM)}` : 'Khổ'}
                              className={cutNumFieldClass}
                            />
                          </label>
                          <label className="min-w-0 space-y-1">
                            <span className={`${cutFieldLabelClass} xl:sr-only`}>Độ li ĐM</span>
                            <input
                              value={/\(|đm/iu.test(line.doLiDmText) ? doLiDmSo(line.doLiDmText) : line.doLiDmText}
                              onChange={e => {
                                const next = withCanonicalName({ ...line, doLiDmText: e.target.value }, catalog);
                                updateLine(line.key, { doLiDmText: e.target.value, productionName: next.productionName });
                              }}
                              onWheel={e => e.currentTarget.blur()}
                              inputMode="decimal"
                              title="Độ li ĐM — chỉ số"
                              placeholder="Độ li"
                              className={cutNumFieldClass}
                            />
                          </label>
                          <label className="min-w-0 space-y-1">
                            <span className={`${cutFieldLabelClass} xl:sr-only`}>Định mức KG</span>
                            <input
                              value={line.dinhMucKgText}
                              onChange={e => updateLine(line.key, { dinhMucKgText: e.target.value })}
                              onWheel={e => e.currentTarget.blur()}
                              inputMode="decimal"
                              placeholder="ĐM"
                              className={cutNumFieldClass}
                            />
                          </label>
                          <label className="min-w-0 space-y-1">
                            <span className={`${cutFieldLabelClass} xl:sr-only`}>Tổng KG</span>
                            <input
                              value={tongKgShown}
                              onChange={e => updateLine(line.key, { tongKgText: e.target.value })}
                              onWheel={e => e.currentTarget.blur()}
                              inputMode="decimal"
                              placeholder="Tổng"
                              className={cutNumFieldClass}
                            />
                          </label>
                          <div className="col-span-full flex items-center justify-end gap-1 xl:col-span-1">
                            <button type="button" onClick={() => confirmLine(line.key, index)} className={`h-8 rounded-lg border px-2 text-xs font-black whitespace-nowrap transition ${confirmed ? 'border-emerald-400 bg-emerald-100 text-emerald-900' : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'}`}>{confirmed ? 'Ẩn' : 'Xem'}</button>
                            <button type="button" title="Xem demo" onClick={() => setDemoLineKey(line.key)} className="inline-flex h-8 items-center rounded-lg border border-sky-300 bg-sky-50 px-2 text-sky-800 transition hover:bg-sky-100"><Play className="h-3.5 w-3.5" /></button>
                            <button type="button" title="Xóa dòng" onClick={() => removeLine(line.key)} disabled={lines.length <= 1} className="h-8 rounded-lg border border-zinc-200 px-2 text-red-600 transition hover:bg-red-50 disabled:opacity-30"><Trash2 size={14} /></button>
                          </div>
                        </div>
                        {preview?.result && !preview.error ? (
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                            <span className="rounded-md border border-emerald-300 bg-emerald-100 px-2 py-0.5 font-black text-emerald-900">
                              Cắt {fmtQty(targetCutQty)} {unitLabel} ({preview.result.doDayMCon ? `${preview.result.doDayMCon} × ` : ''}{preview.result.doDaiMCon || `${fmtQty(preview.l2)}m`}) · {preview.result.pieces} TP/nguồn
                            </span>
                            {preview.result.m2Thua > 0 ? (
                              <span className="rounded-md border border-amber-300 bg-amber-100/90 px-2 py-0.5 text-amber-900">
                                Thừa {preview.result.doDayMThua ? `${preview.result.doDayMThua} × ` : ''}{preview.result.doDaiMThua || `${fmtQty(preview.result.mDaiThua)}m`}{preview.result.m2Thua2 && preview.result.m2Thua2 > 0 ? ' + đuôi' : ''}
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                      </div>

                      {preview?.error ? (
                        <p className="px-1 text-[11px] font-bold text-red-600">{preview.error}</p>
                      ) : null}
                      {confirmed?.san_pham_cat_1 ? (() => {
                        const xuatChinh = Number(confirmed.san_pham_nguon.so_luong) || 0;
                        const slRa = Number(confirmed.so_luong_cat_1) || 0;
                        const slCan = parseLocalizedNumber(line.conCanText);
                        const slCat = slCan > 0 && slCan < slRa ? slCan : slRa;
                        const slDu = Math.max(0, Math.round((slRa - slCat) * 1000) / 1000);
                        const slThua = confirmed.san_pham_cat_2 ? xuatChinh : 0;
                        const slThua2 = confirmed.san_pham_cat_3 ? xuatChinh : 0;
                        const countThua = (confirmed.san_pham_cat_2 ? 1 : 0) + (confirmed.san_pham_cat_3 ? 1 : 0);
                        const donVi = line.unit.trim() || 'tấm';
                        const conLaiText = slDu > 0 && countThua > 0
                          ? `${fmtQty(slDu)} ${donVi} cắt dư, ${fmtQty(xuatChinh * countThua)} ${donVi} thừa`
                          : countThua > 1
                            ? `${fmtQty(xuatChinh * countThua)} ${donVi} (${countThua} quy cách)`
                            : `${fmtQty(slDu || slThua)} ${donVi}`;
                        const tenSp = lookupProductName(line, catalog, confirmed.san_pham_nguon.ten_goc);
                        const nguon = confirmed.san_pham_nguon;
                        const cat = confirmed.san_pham_cat_1;
                        const daiNguon = nguon.do_dai_m || (nguon.m_dai > 0 ? `${fmtQty(nguon.m_dai)}m` : '');
                        const daiCat = cat.do_dai_m || (cat.m_dai > 0 ? `${fmtQty(cat.m_dai)}m` : '');
                        const maCat = changedAmisCode(line.amisCode, cat.ma_amis || '') || line.amisCode;
                        return (
                        <div className="rounded-lg border border-zinc-200 bg-zinc-50">
                          <div className="grid grid-cols-1 gap-2 border-b border-zinc-300 bg-white px-3 py-2.5 sm:grid-cols-3">
                            <span className="text-sm font-black text-zinc-950">Xuất tấm chính: {fmtQty(xuatChinh)} {donVi}</span>
                            <span className="text-sm font-black text-emerald-800">Cắt: {fmtQty(slCat)} {donVi}</span>
                            <span className="text-sm font-black text-amber-800">Còn lại: {conLaiText}</span>
                          </div>
                          <div className="overflow-x-auto">
                          <div className="min-w-[860px]">
                            <div className={`grid ${RESULT_GRID} gap-2 border-b border-zinc-200 px-2 py-1 text-[10px] font-black uppercase tracking-wider text-zinc-500`}>
                              <span />
                              <span>Mã AMIS</span>
                              <span>Tên sản phẩm</span>
                              <span>Tên sản xuất</span>
                              <span className="text-right">SL</span>
                              <span className="text-right">Độ li</span>
                              <span className="text-right">Dài</span>
                              <span className="text-right">Tổng kg</span>
                              <span className="text-right">m²</span>
                            </div>
                            <CutResultRow
                              label="Xuất"
                              tone="source"
                              code={line.amisCode}
                              productName={tenSp}
                              productionName={nguon.ten_sp}
                              qty={xuatChinh}
                              doLi={nguon.do_li}
                              dai={daiNguon}
                              kg={Number(nguon.kg) || 0}
                              m2={Number(nguon.m2) || 0}
                            />
                            <CutResultRow
                              label="Cắt"
                              tone="cut"
                              code={maCat}
                              productName={tenSp}
                              productionName={cat.ten_sp}
                              qty={slCat}
                              doLi={cat.do_li}
                              dai={daiCat}
                              kg={Number(cat.kg) || 0}
                              m2={Number(cat.m2) || 0}
                            />
                            {slDu > 0 ? (
                              <CutResultRow
                                label="Còn lại"
                                tone="rest"
                                code={maCat}
                                productName={tenSp}
                                productionName={cat.ten_sp}
                                qty={slDu}
                                doLi={cat.do_li}
                                dai={daiCat}
                                kg={Number(cat.kg) || 0}
                                m2={Number(cat.m2) || 0}
                              />
                            ) : null}
                            {confirmed.san_pham_cat_2 ? (
                              <CutResultRow
                                label={slDu > 0 ? 'Thừa 1' : countThua > 1 ? 'Còn lại 1' : 'Còn lại'}
                                tone="rest"
                                code={changedAmisCode(line.amisCode, confirmed.san_pham_cat_2.ma_amis || '') || line.amisCode}
                                productName={tenSp}
                                productionName={confirmed.san_pham_cat_2.ten_sp}
                                qty={slThua}
                                doLi={confirmed.san_pham_cat_2.do_li}
                                dai={confirmed.san_pham_cat_2.do_dai_m || (confirmed.san_pham_cat_2.m_dai > 0 ? `${fmtQty(confirmed.san_pham_cat_2.m_dai)}m` : '')}
                                kg={Number(confirmed.san_pham_cat_2.kg) || 0}
                                m2={Number(confirmed.san_pham_cat_2.m2) || 0}
                              />
                            ) : null}
                            {confirmed.san_pham_cat_3 ? (
                              <CutResultRow
                                label={slDu > 0 ? 'Thừa 2' : 'Còn lại 2'}
                                tone="rest"
                                code={changedAmisCode(line.amisCode, confirmed.san_pham_cat_3.ma_amis || '') || line.amisCode}
                                productName={tenSp}
                                productionName={confirmed.san_pham_cat_3.ten_sp}
                                qty={slThua2}
                                doLi={confirmed.san_pham_cat_3.do_li}
                                dai={confirmed.san_pham_cat_3.do_dai_m || (confirmed.san_pham_cat_3.m_dai > 0 ? `${fmtQty(confirmed.san_pham_cat_3.m_dai)}m` : '')}
                                kg={Number(confirmed.san_pham_cat_3.kg) || 0}
                                m2={Number(confirmed.san_pham_cat_3.m2) || 0}
                              />
                            ) : null}
                            {!confirmed.san_pham_cat_2 && !confirmed.san_pham_cat_3 && slDu <= 0 ? (
                              <CutResultRow
                                label="Còn lại"
                                tone="none"
                                code=""
                                productName=""
                                productionName="Không còn"
                                qty={0}
                                doLi=""
                                dai=""
                                kg={0}
                                m2={0}
                              />
                            ) : null}
                          </div>
                          </div>
                        </div>
                        );
                      })() : null}
                    </div>
                  );
                })}
                </div>
                <aside ref={setSourceHost} className="min-w-0 xl:sticky xl:top-2" data-cut-source-host />
                </div>
              </RepeatableLinesBlock>
              <p className="text-[11px] font-semibold text-zinc-500">
                Chọn SP đích trước: mã SP, số lượng, m dài và m² của đơn. Sau đó chọn nhiều tấm nguồn bên cạnh để cắt đủ đơn đích đó. Bấm Xem để xem số liệu xuất/cắt/còn.
              </p>

              {modalError && <p className="text-xs font-bold text-red-600">{modalError}</p>}

              <div className="flex items-center justify-end gap-2 border-t pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setDemoLineKey(null);
                    setShowModal(false);
                  }}
                  className="rounded-lg border px-4 py-2 text-sm font-bold text-zinc-600"
                >
                  Hủy
                </button>
                <button
                  onClick={handleSaveModal}
                  disabled={saving || !canSave}
                  className="flex items-center gap-1 rounded-lg bg-[#ef1b2d] px-5 py-2 text-sm font-black text-white disabled:opacity-50"
                >
                  {saving ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                  {editingId ? 'Lưu sửa' : 'Lưu lệnh'} ({lines.length} SP)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showAutofill && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/50 p-2 sm:p-4 backdrop-blur-sm">
          <div className="flex h-[90dvh] max-h-[90dvh] w-[90vw] max-w-[90vw] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 py-3">
              <div>
                <h4 className="text-sm font-black uppercase tracking-wider text-zinc-950">Tự điền từ đơn hàng</h4>
                <p className="mt-0.5 text-xs font-semibold text-zinc-500">
                  Chọn đơn cắt lẻ, rồi tick sản phẩm. Các cột giống đơn hàng.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAutofill(false)}
                className="h-9 rounded-lg border border-zinc-200 px-3 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50"
              >
                Đóng
              </button>
            </div>
            <div className="shrink-0 border-b border-zinc-100 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <label className="space-y-1.5 sm:w-48">
                  <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Ngày đơn</span>
                  <VnCalendarPicker value={autofillDate} onChange={setAutofillDate} />
                </label>
                <label className="min-w-0 flex-1 space-y-1.5">
                  <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Tìm đơn / mã hàng</span>
                  <input
                    value={autofillSearch}
                    onChange={e => setAutofillSearch(e.target.value)}
                    placeholder="Mã đơn, khách, mã hàng..."
                    className={inputClass}
                  />
                </label>
                {autofillDate && (
                  <button
                    type="button"
                    onClick={() => setAutofillDate('')}
                    className="h-10 rounded-lg border px-3 text-xs font-bold text-zinc-600"
                  >
                    Tất cả ngày
                  </button>
                )}
              </div>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-auto p-4">
              {cutOrdersLoading && <p className="text-xs font-semibold text-zinc-500">Đang tải đơn cắt lẻ...</p>}
              {cutOrdersError && (
                <div role="alert" className="flex items-center gap-3 text-xs font-semibold text-rose-700">
                  <span>{cutOrdersError}</span>
                  <button type="button" onClick={openAutofill} className="underline">Thử lại</button>
                </div>
              )}
              {!cutOrdersLoading && !cutOrdersError && autofillOrders.length === 0 && (
                <p className="text-xs font-semibold text-zinc-500">Không có đơn cắt lẻ trong bộ lọc này.</p>
              )}
              <div className="space-y-2">
                {autofillOrders.map(order => {
                  const checked = selectedOrderIds.includes(order.id);
                  return (
                    <label key={order.id} className="flex cursor-pointer items-start gap-2 rounded-lg border border-zinc-200 px-3 py-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAutofillOrder(order.id)}
                        className="mt-1"
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-black text-zinc-900">{order.orderCode}</span>
                        <span className="block text-xs font-semibold text-zinc-500">
                          {order.customer || '—'} · {order.products.length} dòng
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {autofillProducts.length > 0 && (
                <div className="overflow-x-auto">
                  <div className={AUTOFILL_PRODUCT_MIN_WIDTH}>
                    <RepeatableLinesBlock
                      title="Sản phẩm"
                      hideAddButton
                      showColumnHeaders
                      alwaysShowColumnHeaders
                      linesClassName="flex flex-col gap-2"
                      gridTemplateClass={AUTOFILL_PRODUCT_GRID}
                      onAdd={() => undefined}
                      extraHeaderButtons={
                        <button
                          type="button"
                          onClick={() => {
                            const keys = autofillProducts.map(item => item.key);
                            const allOn = keys.every(key => selectedProductKeys.includes(key));
                            setSelectedProductKeys(prev => (allOn ? prev.filter(key => !keys.includes(key)) : [...new Set([...prev, ...keys])]));
                          }}
                          className="text-xs font-bold text-[#ef1b2d]"
                        >
                          {autofillProducts.every(item => selectedProductKeys.includes(item.key)) ? 'Bỏ chọn' : 'Chọn tất cả'}
                        </button>
                      }
                      columns={[
                        { key: 'stt', label: 'STT' },
                        { key: 'code', label: 'Mã AMIS', required: true },
                        { key: 'productionName', label: 'Tên sản xuất' },
                        { key: 'unit', label: 'ĐVT' },
                        { key: 'daiM', label: 'Dài (m)', required: true },
                        { key: 'khoRong', label: 'Hạ khổ rộng (m)' },
                        { key: 'doLi', label: 'Độ li ĐM' },
                        { key: 'dinhMucKg', label: 'Định mức KG' },
                        { key: 'bac', label: 'Bắc' },
                        { key: 'trung', label: 'Trung' },
                        { key: 'nam', label: 'Nam' },
                        { key: 'qty', label: 'SL (tổng)', required: true },
                        { key: 'tongKg', label: 'Tổng KG (nhập)' },
                        { key: 'tem', label: 'Tem' },
                        { key: 'mauTem', label: 'Màu tem' },
                        { key: 'haiDau', label: '2 Đầu' },
                        { key: 'note', label: 'Ghi chú' }
                      ]}
                    >
                      {autofillProducts.map((item, index) => {
                        const checked = selectedProductKeys.includes(item.key);
                        const toggle = () =>
                          setSelectedProductKeys(prev =>
                            prev.includes(item.key) ? prev.filter(key => key !== item.key) : [...prev, item.key]
                          );
                        return (
                          <RepeatableLineRow key={item.key} gridTemplateClass={AUTOFILL_PRODUCT_GRID} className="!py-2">
                            <label className="flex h-11 cursor-pointer items-center gap-2">
                              <input type="checkbox" checked={checked} onChange={toggle} />
                              <span className="text-xs font-black tabular-nums text-zinc-500">{index + 1}</span>
                            </label>
                            <div className="min-w-0">
                              <input readOnly value={item.line.maAmis || item.line.productCode || ''} className={autofillReadClass} />
                              <p className="mt-1 text-xs font-semibold text-zinc-600">KH: {item.line.customer || item.order.customer || '—'}</p>
                            </div>
                            <input readOnly value={canonicalTenSanXuat({ rawName: item.line.productionName || '', code: item.line.maAmis || item.line.productCode || '', lengthText: item.line.daiM, widthText: item.line.kho, doLiDm: item.line.doLiDm })} className={autofillReadClass} />
                            <input readOnly value={item.line.unit || ''} className={`${autofillReadClass} text-center`} />
                            <input readOnly value={item.line.daiM || ''} className={`${autofillReadClass} text-right`} />
                            <input readOnly value={item.line.kho || ''} className={`${autofillReadClass} text-right`} />
                            <input readOnly value={doLiDmSo(item.line.doLiDm || '')} className={`${autofillReadClass} text-right`} />
                            <input readOnly value={item.line.dinhMucKg || ''} className={`${autofillReadClass} text-right`} />
                            <input readOnly value={item.line.soLuongBac || ''} className={`${autofillReadClass} text-right`} />
                            <input readOnly value={item.line.soLuongTrung || ''} className={`${autofillReadClass} text-right`} />
                            <input readOnly value={item.line.soLuongNam || ''} className={`${autofillReadClass} text-right`} />
                            <input readOnly value={fmtQty(orderFinishedQty(item.line))} className={`${autofillReadClass} text-right font-black`} />
                            <input readOnly value={item.line.tongKg || ''} className={`${autofillReadClass} text-right`} />
                            <input readOnly value={item.line.tem || ''} className={autofillReadClass} />
                            <input readOnly value={item.line.mauTem || ''} className={autofillReadClass} />
                            <div className="flex h-11 items-center justify-center">
                              <input type="checkbox" checked={Boolean(item.line.danTem2Dau)} readOnly />
                            </div>
                            <input readOnly value={item.line.note || ''} className={autofillReadClass} />
                          </RepeatableLineRow>
                        );
                      })}
                    </RepeatableLinesBlock>
                  </div>
                </div>
              )}
            </div>
            <div className="flex shrink-0 justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
              <button
                type="button"
                onClick={() => setShowAutofill(false)}
                className="h-10 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-600"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={applyAutofill}
                className="h-10 rounded-xl bg-[#ef1b2d] px-4 text-xs font-extrabold text-white"
              >
                Điền vào lệnh
              </button>
            </div>
          </div>
        </div>
      )}

      {viewLenh ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 backdrop-blur-sm">
          <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-2xl">
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-4 py-3">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">
                  Lệnh {viewLenh.ma_lenh}
                </h3>
                <p className="mt-0.5 text-xs font-semibold text-zinc-500">
                  {formatDateVN(viewLenh.ngay_cat)} · {trangThaiLabel(viewLenh.trang_thai)}
                  {viewLenh.kho_nguon ? ` · Xuất ${viewLenh.kho_nguon}` : ''}
                  {viewLenh.kho_dich ? ` → nhập ${viewLenh.kho_dich}` : ''} · Lập: {viewLenh.nguoi_lap || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewLenh(null)}
                className="ml-auto rounded-lg border px-4 py-2 text-sm font-bold text-zinc-600"
              >
                Đóng
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-auto p-4">
              {normalizeCatLeSanPhamList(viewLenh.san_pham).length > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2">
                  <span className="text-xs font-semibold text-zinc-600">
                    Chế độ xem chi tiết phiếu (không tự ghi kho khi mở demo hoặc mẫu phiếu).
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSavedDemoState({
                          lenhId: viewLenh.id,
                          lenhFallback: viewLenh,
                          lineIndex: 0
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-black text-sky-800 hover:bg-sky-100"
                    >
                      <Play className="h-3.5 w-3.5" /> Xem demo phiếu
                    </button>
                    <button
                      type="button"
                      onClick={() => setSlipPrintModel(buildCatLeSlipPrintModel(viewLenh))}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-black text-zinc-800 hover:bg-zinc-100"
                    >
                      <FileText className="h-3.5 w-3.5" /> Mẫu phiếu cắt lẻ
                    </button>
                  </div>
                </div>
              ) : null}
              {normalizeCatLeSanPhamList(viewLenh.san_pham).map((item, index) => {
                const nguon = item.san_pham_nguon;
                const cat = item.san_pham_cat_1;
                const thua = item.san_pham_cat_2;
                const nguonCode = String(nguon.ma_amis || nguon.ma_sp || '').trim();
                const slCat = catLeStockQty(item, 'cat_1');
                const slDu = catLeStockQty(item, 'cat_du');
                return (
                  <section key={index} className="space-y-2 rounded-xl border border-zinc-200 p-3">
                    <h4 className="text-xs font-black uppercase tracking-wider text-zinc-700">
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <span>SP {index + 1} — Sản phẩm chính</span>
                        <button
                          type="button"
                          onClick={() =>
                            setSavedDemoState({
                              lenhId: viewLenh.id,
                              lenhFallback: viewLenh,
                              lineIndex: index
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1 text-[11px] font-black normal-case tracking-normal text-sky-800 hover:bg-sky-100"
                        >
                          <Play className="h-3 w-3" /> Xem demo dòng
                        </button>
                      </span>
                    </h4>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
                      <div><dt className="font-bold text-zinc-500">Mã AMIS</dt><dd className="font-black">{nguonCode || '—'}</dd></div>
                      <div className="col-span-2 sm:col-span-3"><dt className="font-bold text-zinc-500">Tên sản phẩm</dt><dd className="font-semibold">{nguon.ten_sp || '—'}</dd></div>
                      <div><dt className="font-bold text-zinc-500">ĐVT</dt><dd className="font-semibold">{nguon.don_vi || '—'}</dd></div>
                      <div><dt className="font-bold text-zinc-500">SL nguồn</dt><dd className="font-black tabular-nums">{fmtQty(Number(nguon.so_luong) || 0)}</dd></div>
                      <div><dt className="font-bold text-zinc-500">Độ li</dt><dd className="font-semibold">{nguon.do_li || '—'}</dd></div>
                      <div><dt className="font-bold text-zinc-500">Khổ / Dài</dt><dd className="font-semibold">{[nguon.do_day_m, nguon.do_dai_m].filter(Boolean).join(' × ') || '—'}</dd></div>
                      <div className="col-span-2 sm:col-span-4"><dt className="font-bold text-zinc-500">Quy đổi 1 SP</dt><dd className="font-semibold">{fmtQuyDoi({ kg: Number(nguon.kg) || 0, m2: Number(nguon.m2) || 0, m_dai: Number(nguon.m_dai) || 0 })}</dd></div>
                    </dl>
                    <div className="overflow-x-auto rounded-lg border border-zinc-200">
                      <div className="min-w-[1180px]">
                        <div className={`grid ${RESULT_ACTION_GRID} gap-2 border-b border-zinc-200 bg-zinc-50 px-2 py-1 text-[10px] font-black uppercase tracking-wider text-zinc-500`}>
                          <span />
                          <span>Mã AMIS</span>
                          <span>Tên sản phẩm</span>
                          <span>Tên sản xuất</span>
                          <span className="text-right">SL</span>
                          <span className="text-right">Độ li</span>
                          <span className="text-right">Dài</span>
                          <span className="text-right">Tổng kg</span>
                          <span className="text-right">m²</span>
                          <span>Hành động</span>
                        </div>
                        <CutResultRow
                          label="Xuất"
                          tone="source"
                          code={nguonCode}
                          action={stockAction(index, 'nguon')}
                          productName={String(nguon.ten_goc || '')}
                          productionName={String(nguon.ten_sp || '')}
                          qty={Number(nguon.so_luong) || 0}
                          doLi={String(nguon.do_li || '')}
                          dai={String(nguon.do_dai_m || '') || (Number(nguon.m_dai) > 0 ? `${fmtQty(Number(nguon.m_dai))}m` : '')}
                          kg={Number(nguon.kg) || 0}
                          m2={Number(nguon.m2) || 0}
                        />
                        <CutResultRow
                          label="Cắt"
                          tone="cut"
                          code={String(cat.ma_amis || '') || nguonCode}
                          action={stockAction(index, 'cat_1')}
                          productName={String(nguon.ten_goc || '')}
                          productionName={String(cat.ten_sp || '')}
                          qty={slCat}
                          doLi={String(cat.do_li || '')}
                          dai={String(cat.do_dai_m || '') || (Number(cat.m_dai) > 0 ? `${fmtQty(Number(cat.m_dai))}m` : '')}
                          kg={Number(cat.kg) || 0}
                          m2={Number(cat.m2) || 0}
                        />
                        {slDu > 0 ? <CutResultRow label="Còn lại" tone="rest"
                          code={String(cat.ma_amis || '') || nguonCode}
                          productName={String(nguon.ten_goc || '')} productionName={String(cat.ten_sp || '')}
                          qty={slDu} doLi={String(cat.do_li || '')} dai={String(cat.do_dai_m || '')}
                          kg={Number(cat.kg) || 0} m2={Number(cat.m2) || 0}
                          action={stockAction(index, 'cat_du')} /> : null}
                        {thua ? (
                          <CutResultRow
                            label={slDu > 0 ? 'Thừa 1' : item.san_pham_cat_3 ? 'Còn lại 1' : 'Còn lại'}
                            tone="rest"
                            code={String(thua.ma_amis || '') || nguonCode}
                            action={stockAction(index, 'cat_2')}
                            productName={String(nguon.ten_goc || '')}
                            productionName={String(thua.ten_sp || '')}
                            qty={Number(nguon.so_luong) || 0}
                            doLi={String(thua.do_li || '')}
                            dai={String(thua.do_dai_m || '') || (Number(thua.m_dai) > 0 ? `${fmtQty(Number(thua.m_dai))}m` : '')}
                            kg={Number(thua.kg) || 0}
                            m2={Number(thua.m2) || 0}
                          />
                        ) : null}
                        {item.san_pham_cat_3 ? (
                          <CutResultRow
                            label={slDu > 0 ? 'Thừa 2' : 'Còn lại 2'}
                            tone="rest"
                            code={String(item.san_pham_cat_3.ma_amis || '') || nguonCode}
                            action={stockAction(index, 'cat_3')}
                            productName={String(nguon.ten_goc || '')}
                            productionName={String(item.san_pham_cat_3.ten_sp || '')}
                            qty={Number(nguon.so_luong) || 0}
                            doLi={String(item.san_pham_cat_3.do_li || '')}
                            dai={String(item.san_pham_cat_3.do_dai_m || '') || (Number(item.san_pham_cat_3.m_dai) > 0 ? `${fmtQty(Number(item.san_pham_cat_3.m_dai))}m` : '')}
                            kg={Number(item.san_pham_cat_3.kg) || 0}
                            m2={Number(item.san_pham_cat_3.m2) || 0}
                          />
                        ) : null}
                        {!thua && !item.san_pham_cat_3 && !slDu ? (
                          <CutResultRow
                            label="Còn lại"
                            tone="none"
                            code=""
                            productName=""
                            productionName="Không còn"
                            action={null}
                            qty={0}
                            doLi=""
                            dai=""
                            kg={0}
                            m2={0}
                          />
                        ) : null}
                      </div>
                    </div>
                  </section>
                );
              })}
              {normalizeCatLeSanPhamList(viewLenh.san_pham).length === 0 ? (
                <p className="py-8 text-center text-xs font-bold text-zinc-400">Lệnh chưa có sản phẩm.</p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {demoTarget ? (
        <CatLeDemoModal
          open
          lineIndex={demoTarget.index}
          line={demoTarget.line}
          preview={demoTarget.preview}
          built={demoTarget.built}
          meterSummary={demoTarget.meterSummary}
          onClose={() => setDemoLineKey(null)}
        />
      ) : null}

      {approveLenh ? (
        <CatLeApproveModal
          lenh={approveLenh}
          warehouses={stockWarehouses}
          warehousesLoading={stockWarehousesLoading}
          warehousesError={stockWarehousesError}
          onReloadWarehouses={() => void loadStockWarehouses()}
          exportBusy={approveExportBusy}
          importBusy={approveImportBusy}
          actionError={approveError}
          onApproveExport={handleApproveExport}
          onApproveImport={handleApproveImport}
          onPrint={openPrint}
          onClose={() => setApproveLenh(null)}
        />
      ) : null}

      <WarehouseSlipPrintModal open={Boolean(printSlips?.length)} slips={printSlips} onClose={() => setPrintSlips(null)} />

      {savedDemoTarget ? (
        <CatLeDemoModal
          open
          lineIndex={savedDemoTarget.index}
          line={savedDemoTarget.args.line}
          preview={savedDemoTarget.args.preview}
          built={savedDemoTarget.args.built}
          meterSummary={savedDemoTarget.args.meterSummary}
          slipContext={savedDemoTarget.slipContext}
          onClose={() => setSavedDemoState(null)}
        />
      ) : null}

      <CatLeSlipPrintModal
        open={Boolean(slipPrintModel)}
        model={slipPrintModel}
        onClose={() => setSlipPrintModel(null)}
      />

      {stockPickerLineKey ? (
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center bg-zinc-950/55 p-2 sm:p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Tra cứu sản phẩm nguồn & tồn cuối"
          onClick={event => {
            if (event.target === event.currentTarget) {
              setStockPickerLineKey(null);
              setStockPickerSourceKey(null);
            }
          }}
        >
          <div className="flex h-[98dvh] w-[99vw] max-w-none flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">
                  Tìm sản phẩm nguồn &amp; Tồn cuối
                </h3>
                <p className="mt-0.5 text-xs font-semibold text-zinc-500">
                  Chọn nhiều sản phẩm để thêm nguồn cho dòng đang lập. Tồn kho sẽ được kiểm tra khi ghi kho.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStockPickerLineKey(null);
                  setStockPickerSourceKey(null);
                }}
                className="rounded-lg border border-zinc-200 p-2 text-zinc-600 hover:bg-zinc-50"
                aria-label="Đóng tra cứu tồn"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto bg-zinc-50/50 p-4">
              <SourceStockLookupPanel
                warehouses={stockWarehouses}
                refreshNonce={stockRefreshNonce}
                mode="picker"
                onPickStockRows={(items, qtyByKey) => pickMultipleSourceStock(stockPickerLineKey, items, qtyByKey)}
                suggestion={stockSuggestionFor(stockPickerLineKey)}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
