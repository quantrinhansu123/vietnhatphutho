import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, FileText, Loader2, Pencil, Play, Plus, Printer, Search, Trash2, X } from 'lucide-react';
import { BackButton } from '../../components/layout/NavButtons';
import { RepeatableLineRow, RepeatableLinesBlock } from '../../components/RepeatableLinesBlock';
import { useTabAccess } from '../../app/useTabAccess';
import { formatDateVN, VnCalendarPicker } from '../so-che-do-may';
import WarehouseSlipPrintModal, { type WarehouseSlipPrintData } from '../../components/WarehouseSlipPrintModal';
import { SearchableSelect } from '../../components/shared/SearchableSelect';
import { readApiErrorMessage, showAppToast } from '../../lib/appToast';
import { normalizeOrders } from '../don-hang';
import { isRetailCutOrderType, orderFieldClass, parseSouthTemFromProductionName } from '../_shared/orderHelpers';
import type { OrderProductLine, OrderRow } from '../_shared/orderRecordHelpers';
import { normalizeProducts, type ProductRow } from '../san-pham';
import { parseLocalizedNumber } from '../../utils';
import { northCutConversion } from '../../utils/northCutConversion';
import { DEFAULT_RONG_WIDTH_M, buildOrderProductionName, classifyProductPxGroup, extractDoLiDmNumber, normalizeDoLiDm, parseProductionNameParts, parseSongLengthMeters, replaceCutWidthMeters, sortProductsByKgThenMeters } from '../../utils/productProductionName';
import { CatLeApproveModal } from './CatLeApproveModal';
import { CutStockHint, invalidateCutStockCache } from './CutStockHint';
import type { CutTarget } from '../../utils/cutTarget';
import { CatLeDemoModal, type CatLeDemoSlipContext } from './CatLeDemoModal';
import { CatLeMeterSummaryBar } from './CatLeMeterSummaryBar';
import CatLeSlipPrintModal from './CatLeSlipPrintModal';
import { buildCatLeSlipPrintModel, type CatLeSlipPrintModel } from './catLeSlipPrint';
import { buildCatLeDemoArgsFromSavedLine, buildCatLeSavedLineLedger } from './demoModel';
import { cutOrderQuantityRegion, loadCutProductCatalog, readCutFormApi } from './formData';
import { summarizeCatLeLineMeters } from './meterSummary';
import { SourceStockLookupPanel } from './SourceStockLookupPanel';
import type { SourceStockItem } from './sourceStock';
import { cutStockMother } from './stockSuggestions';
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
const CUT_TARGET_QTY_GRID =
  'grid grid-cols-2 gap-2 sm:grid-cols-6 lg:grid-cols-[minmax(7.5rem,1.15fr)_minmax(4.5rem,0.8fr)_minmax(6.25rem,1.08fr)_minmax(4rem,0.8fr)_minmax(4.5rem,0.85fr)_3.25rem_minmax(5.75rem,1.55fr)] items-end';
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
  return {
    ...base,
    motherKey: '',
    orderCode: '',
    amisCode: nguon.ma_amis || nguon.ma_sp || '',
    productId: nguon.id_san_pham_trong_kho || '',
    productionName: nguon.ten_sp || '',
    productName: nguon.ten_goc || '',

    unit: (cat1 as unknown as { don_vi?: string }).don_vi || nguon.don_vi || '',
    sheetKg: nguon.kg > 0 ? String(nguon.kg) : '',
    nhomVthh: nguon.nhom_vthh || '',
    doLiDmText: doLiDmSo(nguon.do_li_dm || cat1.do_li_dm || ''),
    dinhMucKgText: String(item.dinh_muc_kg || '').trim(),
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
    ghiChu: item.ghi_chu || ''
  };
}

let lineSeq = 0;
const newCutLine = (): CutLine => {
  lineSeq += 1;
  return {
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
    sourceStockSnapshot: null,
    sourceOriginMaCu: ''
  };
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
  return {
    ...base,
    orderCode: order.orderCode,
    amisCode: code,
    productId: String(prodLine.productId || '').trim(),
    productionName: String(prodLine.productionName || '').trim(),
    productName: String(prodLine.productName || '').trim(),

    unit: String(prodLine.unit || 'Tấm').trim(),
    // Mang trọng lượng đơn qua: ưu tiên TL/tấm (kg 1 SP), rồi mới tới TL cuộn.
    sheetKg: String(prodLine.kg1Sp || prodLine.tlTam || prodLine.tlCuon || '').trim(),
    doLiDmText: doLiDmSo(String(prodLine.doLiDm || '')),
    dinhMucKgText: String(prodLine.dinhMucKg || '').trim(),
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
  };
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
  const [stockBusy, setStockBusy] = useState('');
  const [stockWarehouses, setStockWarehouses] = useState<string[]>([]);
  const [stockWarehousesLoading, setStockWarehousesLoading] = useState(false);
  const [stockWarehousesError, setStockWarehousesError] = useState('');
  const [stockKho, setStockKho] = useState<Record<string, string>>({});
  const [activeView, setActiveView] = useState<'list' | 'stock'>('list');
  const [stockRefreshNonce, setStockRefreshNonce] = useState(0);
  const [slipPrintModel, setSlipPrintModel] = useState<CatLeSlipPrintModel | null>(null);
  const [savedDemoState, setSavedDemoState] = useState<{
    lenhId: string;
    lenhFallback: CatLeLenh;
    lineIndex: number;
  } | null>(null);
  const [stockPickerLineKey, setStockPickerLineKey] = useState<string | null>(null);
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
    if (viewLenh?.id) setStockKho({});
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
  const [sourceOrderId, setSourceOrderId] = useState('');
  const [modalError, setModalError] = useState('');
  const [tuNgay, setTuNgay] = useState('');
  const [denNgay, setDenNgay] = useState('');
  const [timSp, setTimSp] = useState('');
  const [trangThai, setTrangThai] = useState('all');
  const [ngayCat, setNgayCat] = useState(todayISO());
  const [nguoiThucHien, setNguoiThucHien] = useState('');
  const [nguoiLap, setNguoiLap] = useState('');
  const [lines, setLines] = useState<CutLine[]>([newCutLine()]);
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

  const selectSourceOrder = (id: string) => {
    if (id === sourceOrderId) return;
    const order = cutOrders.find(item => item.id === id);
    if (!order) return;
    if (!order.products.length) {
      setModalError('Đơn cắt lẻ này chưa có sản phẩm.');
      return;
    }
    if (lines.some(line => !lineIsBlank(line)) &&
      !window.confirm('Thay các dòng sản phẩm hiện tại bằng toàn bộ sản phẩm của đơn đã chọn?')) return;
    setSourceOrderId(id);
    setLines(order.products.map(product => withCanonicalName(cutLineFromOrder(order, product), catalog)));
    setConfirmedByKey({});
    setDemoLineKey(null);
    setModalError('');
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
    setSourceOrderId('');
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
    setSourceOrderId('');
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
    setSourceOrderId('');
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

  const pickCatalogProduct = (key: string, nextValue: string) => {
    const raw = String(nextValue || '').trim();
    if (!raw) {
      updateLine(key, {
        amisCode: '',
        productId: '',
        productionName: '',
        productName: '',
        nhomVthh: '',
        sheetKg: '',
        doLiDmText: '',
        sourceStockSnapshot: null,
        sourceOriginMaCu: ''
      });
      return;
    }
    const match =
      catalogOptions.find(item => item.id === raw) || findBaseProduct(catalogOptions, '', raw);
    if (!match) {
      updateLine(key, { amisCode: raw, productId: '', productionName: '', doLiDmText: '', sourceStockSnapshot: null, sourceOriginMaCu: '' });
      return;
    }
    const code = match.amisCode || match.code;
    const northRow = northCatalog.get(match.id);
    const dims = northRow ? northCutConversion(northRow) : null;
    const rawUnit = match.unit && match.unit !== '-' ? match.unit : '';
    const unit = rawUnit
      ? /cuộn/iu.test(rawUnit) && !/tấm/iu.test(rawUnit)
        ? 'Cuộn'
        : /tấm/iu.test(rawUnit)
          ? 'Tấm'
          : rawUnit
      : 'Tấm';
    const roll = /cuộn|cuon/iu.test(unit);
    const stdLen =
      (roll ? dims?.kho_cuon_dai_m ?? dims?.kho_tam_dai_m : dims?.kho_tam_dai_m ?? dims?.kho_cuon_dai_m) ||
      parseMeterLabel(match.doDaiM);
    const sourceDoLi = match.doLi || parseProductionNameParts(match.productionName || match.name, match.group, code).doLi || '';
    const nextDoLiDm = doLiDmSo(match.doLiDm || '') || doLiDmSo(sourceDoLi.replace(/\s*li\s*$/iu, ''));
    const sheetKgNum =
      (roll
        ? dims?.trong_luong_kg_cuon ?? dims?.trong_luong_kg_tam
        : dims?.trong_luong_kg_tam ?? dims?.trong_luong_kg_cuon) || null;
    const fallbackWeight = match.totalWeight && match.totalWeight !== '-' ? match.totalWeight : '';
    const sheetKg = sheetKgNum ? String(sheetKgNum) : fallbackWeight;
    const group = match.group && match.group !== 'Chưa nhóm' ? match.group : '';
    const sourceTem = parseSouthTemFromProductionName(String(northRow?.ten_san_xuat || match.productionName || ''));
    const tem = String(northRow?.tem || match.tem || sourceTem.tem || '').trim();
    const mauTem = String(northRow?.mau_tem || match.mauTem || sourceTem.mauTem || '').trim();

    setConfirmedByKey({});
    setLines(prev =>
      prev.map(line => {
        if (line.key !== key) return line;
        const nextMDai = line.mDaiText.trim() ? line.mDaiText : stdLen ? String(stdLen) : '';
        const productionName =
          canonicalTenSanXuat({
            rawName: match.productionName || match.name,
            code,
            group,
            lengthText: nextMDai,
            widthText: line.khoRongText,
            doLiDm: nextDoLiDm
          }) ||
          match.productionName ||
          match.name;
        return {
          ...line,
          productId: match.id,
          amisCode: code,
          productionName,
          productName: match.name || match.tenGoc || '',
          unit,
          nhomVthh: group,
          doLiDmText: nextDoLiDm,
          mDaiText: nextMDai,
          sheetKg,
          tem,
          mauTem,
          sourceStockSnapshot: null,
          sourceOriginMaCu: ''
        };
      })
    );
  };

  const buildLineFromStockItem = (baseLine: CutLine, item: SourceStockItem): { line?: CutLine; catalogId?: string; error?: string } => {
    const codeLower = normCodeKey(item.maSp || item.maAmis);
    const exactMatches = catalogOptions.filter(opt =>
      [opt.amisCode, opt.code, opt.newCode].some(v => normCodeKey(v) === codeLower)
    );
    if (exactMatches.length === 1 && !item.isVariant) {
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
      line: {
        ...baseLine,
        productId: '',
        amisCode: item.maSp || mother.maSp,
        productionName: item.tenSp || mother.tenSp,
        productName: item.tenGoc || item.tenSp || mother.tenGoc || '',
        unit: item.donVi || mother.donVi || 'Tấm',
        nhomVthh: item.nhomVthh || '',
        doLiDmText: doLiDmSo(mother.doLiDm),
        sheetKg: mother.kg1 > 0 ? String(mother.kg1) : '',
        sourceStockSnapshot: mother,
        sourceOriginMaCu: item.maSpCu || ''
      }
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
      pickCatalogProduct(key, resolved.catalogId);
      setStockPickerLineKey(null);
      return;
    }
    if (resolved.line) {
      setModalError('');
      setConfirmedByKey({});
      setLines(prev => prev.map(l => (l.key === key ? resolved.line! : l)));
      setStockPickerLineKey(null);
    }
  };

  const openDraftFromSourceStock = (item: SourceStockItem) => {
    const fresh = newCutLine();
    const mother = cutStockMother(item.raw);
    if (!mother || !(mother.l1 > 0) || !(mother.a1 > 0)) {
      showAppToast(`Dòng tồn "${item.maSp || item.tenSp}" thiếu kích thước (m² / m dài) nên chưa thể lập lệnh nháp.`, 'error');
      return;
    }
    const populated: CutLine = {
      ...fresh,
      productId: '',
      amisCode: item.maSp || mother.maSp,
      productionName: item.tenSp || mother.tenSp,
      productName: item.tenGoc || item.tenSp || mother.tenGoc || '',
      unit: item.donVi || mother.donVi || 'Tấm',
      nhomVthh: item.nhomVthh || '',
      doLiDmText: doLiDmSo(mother.doLiDm),
      sheetKg: mother.kg1 > 0 ? String(mother.kg1) : '',
      sourceStockSnapshot: mother,
      sourceOriginMaCu: item.maSpCu || ''
    };
    setSourceOrderId('');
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

  const applyStockSource = (key: string, maSp: string) => {
    const match = findBaseProduct(catalogOptions, '', maSp);
    if (!match) {
      setModalError(`Tấm tồn ${maSp} chưa có trong danh mục hai miền. Gợi ý không đổi dòng và không ghi kho.`);
      return;
    }
    setModalError('');
    setConfirmedByKey({});
    setLines(prev => prev.map(line => (
      line.key === key
        ? { ...line, productId: match.id, amisCode: match.amisCode || match.code }
        : line
    )));
  };

  const removeLine = (key: string) => {
    setConfirmedByKey({});
    setDemoLineKey(prev => (prev === key ? null : prev));
    setLines(prev => (prev.length <= 1 ? prev : prev.filter(line => line.key !== key)));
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
  }

  const previews: LinePreview[] = useMemo(() => {
    return lines.map(line => {
      const empty: LinePreview = { mother: null, nhomVthh: '', w2: null, l2: null, qty: 0, pieces: 1, result: null, error: '' };
      if (!line.amisCode.trim() && !line.mDaiText.trim() && !line.conCanText.trim()) return empty;
      const mother = motherFromCutLine(line, catalog, northCatalog);
      if (!mother) {
        return { ...empty, error: line.amisCode.trim() ? 'Chưa đủ khổ / dài của sản phẩm chính để xem cắt.' : '' };
      }
      const wanted = line.amisCode.trim().toLocaleLowerCase('vi');
      const product = catalog.find(item =>
        (line.productId && item.id === line.productId) ||
        [item.amisCode, item.code, item.newCode].some(value => String(value || '').trim().toLocaleLowerCase('vi') === wanted)
      );
      const typedWidth = parseMeterInput(line.khoRongText);
      const w2 = typedWidth && typedWidth > 0 ? typedWidth : motherWidth(mother);
      const sourceWidth = parseMeterLabel(mother.doDayM);
      const inferredWidth = mother.a1 > 0 && mother.l1 > 0 ? mother.a1 / mother.l1 : null;
      const labelCutWidth =
        sourceWidth == null &&
        inferredWidth != null &&
        w2 != null &&
        Math.abs(w2 - inferredWidth) > 1e-9;
      const l2 = parseMeterInput(line.mDaiText);
      const regionTotal = regionSlTotal(line);
      const finished = regionTotal > 0 ? regionTotal : parseLocalizedNumber(line.conCanText);
      const namedGroup = line.nhomVthh.trim() || product?.group || '';
      // Catalog trống nhóm thì đoán từ tên/mã (rỗng/sóng/đặc) để suy đúng kho — không lộn kho.
      const nhomVthh = classifyProductPxGroup(namedGroup) === 'other'
        ? groupForProductionName(namedGroup, line.productionName || mother.tenSp || '', line.amisCode.trim()) || namedGroup
        : namedGroup;
      const base = { ...empty, mother, nhomVthh, w2, l2, qty: 0, pieces: 1 };
      if (!w2 || !l2) return { ...base, error: 'Nhập Dài cắt (m).' };
      if (!(finished > 0)) return { ...base, error: !line.region ? 'Chọn Miền và nhập Số lượng.' : 'Nhập Số lượng.' };
      try {
        const doLiMoi = doLiHaForLine(line, mother.doLi);
        const doLiDmGiu = normalizeDoLiDm(line.doLiDmText, 'li') || null;
        const plan = suggestCatLePlan(mother, { w2, l2, desiredConQty: finished, doLiMoi, allowIdentical: Boolean(line.orderCode.trim()) });
        const qty = line.qtyText.trim() ? parseLocalizedNumber(line.qtyText) : plan.mothers;
        if (!Number.isInteger(qty) || qty <= 0) return { ...base, error: 'Số lượng đem cắt phải là số nguyên dương.' };
        if (qty < plan.mothers) return { ...base, error: `Cần ít nhất ${plan.mothers} ${mother.donVi || 'tấm'} để đủ số lượng đặt.` };
        const result = computeCatLe(
          mother,
          { w2, l2, qty, doLiMoi, doLiDmGiu, kgCanThucTe: null, pieces: plan.pieces, labelCutWidth },
          { nhomVthh: base.nhomVthh, allowIdentical: Boolean(line.orderCode.trim()) }
        );
        return { ...base, qty, pieces: plan.pieces, result };
      } catch (err: any) {
        return { ...base, error: err?.message || 'Thông số cắt không hợp lệ.' };
      }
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

  const buildSanPhamLineForForm = (line: CutLine, preview: LinePreview): CatLeSanPhamLine => {
    const mother = preview.mother as CatLeMother;
    return buildCatLeSanPhamLine({
      idSanPhamTrongKho: line.productId,
      mother,
      nhomVthh: preview.nhomVthh,
      qty: preview.qty,
      w2: preview.w2 as number,
      l2: preview.l2 as number,
      doLiMoi: doLiHaForLine(line, mother.doLi),
      kgCanThucTe: null,
      pieces: preview.pieces,
      ghiChu: line.ghiChu.trim(),
      doLiDm: line.doLiDmText,
      originMaCu: originCuForLine(line, mother),
      allowIdentical: Boolean(line.orderCode.trim()),
      tenSanXuat: line.productionName.trim(),
      ngayCat,
      ...temArgsFromCutLine(line)
    });
  };

  const linesFromForm = (): CatLeSanPhamLine[] =>
    lines.map((line, index) => buildSanPhamLineForForm(line, previews[index]));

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
      error: ''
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
      const sanPham = lines.map((line, index) => {
        const preview = previews[index];
        const mother = preview.mother as CatLeMother;
        return {
          idSanPhamTrongKho: line.productId,
          orderCode: line.orderCode,
          maSpNguon: mother.maSp,
          tenSpNguon: mother.tenSp,
          donVi: mother.donVi,
          soLuong: preview.qty,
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
          nhomVthh: preview.nhomVthh,
          mDaiCat: preview.l2,
          khoRongM: preview.w2,
          doLiCat: doLiHaForLine(line, mother.doLi),
          tem: line.tem.trim(),
          mauTem: line.mauTem.trim(),
          danTem2Dau: line.danTem2Dau,
          slCan: parseLocalizedNumber(line.conCanText) || regionSlTotal(line) || null,
          slBac: line.slBac.trim(),
          slTrung: line.slTrung.trim(),
          slNam: line.slNam.trim(),
          dinhMucKg: line.dinhMucKgText.trim(),
          tongKg: line.tongKgText.trim(),
          soConMotMe: preview.pieces,
          kgCanThucTe: null,
          ghiChu: line.ghiChu.trim()
        };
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

  const handleStock = async (index: number, kind: CatLeStockKind) => {
    if (!viewLenh || stockBusy || completingId || !canEdit) return;
    const key = catLeStockKey(index, kind);
    const kho = stockKho[key] || '';
    if (kind !== 'nguon' && !kho) return;
    if (!window.confirm(kind === 'nguon' ? 'Tạo phiếu xuất và trừ tồn sản phẩm nguồn này?' : `Tạo phiếu nhập và ghi nhận tồn vào ${kho}?`)) return;
    setStockBusy(key);
    try {
      const res = await fetch(`/api/lenh-cat-le/${encodeURIComponent(viewLenh.id)}/ghi-kho`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ index, kind, kho })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(readApiErrorMessage(res, data, 'Không ghi được kho.'));
      if (data.record) setViewLenh(current => current?.id === data.record.id ? data.record : current);
      showAppToast(data.alreadyDone ? 'Dòng đã ghi kho, không tạo phiếu trùng.' : 'Đã tạo phiếu và ghi nhận tồn kho.', 'success');
      if (data.warning) showAppToast(data.warning, 'error');
      invalidateCutStockCache();
      setStockRefreshNonce(n => n + 1);
    } catch (err: any) {
      showAppToast(err.message || 'Không ghi được kho.', 'error');
    } finally {
      setStockBusy('');
      void loadLenh();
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
    if (!canEdit) return <span className="text-xs text-zinc-500">Không có quyền ghi kho</span>;
    const sourceDone = !!viewLenh.kho_actions?.[catLeStockKey(index, 'nguon')];
    const disabled = !!stockBusy || !!completingId;
    return <div className="space-y-1">
      {kind !== 'nguon' ? <select aria-label={`Kho nhập SP ${index + 1} ${kind}`}
        className="h-8 w-full rounded-lg border px-1 text-xs" value={stockKho[key] || ''}
        disabled={disabled || !sourceDone} onChange={e => setStockKho(prev => ({ ...prev, [key]: e.target.value }))}>
        <option value="">Chọn kho nhập</option>
        {stockWarehouses.map(kho => <option key={kho} value={kho}>{kho}</option>)}
      </select> : null}
      <button type="button" className="rounded-lg border border-red-200 px-2 py-1 text-xs font-bold text-red-700 disabled:opacity-40"
        disabled={disabled || (kind !== 'nguon' && (!sourceDone || !stockKho[key]))}
        onClick={() => void handleStock(index, kind)}>
        {stockBusy === key ? 'Đang ghi…' : kind === 'nguon' ? 'Xuất kho' : 'Nhập kho'}
      </button>
      {kind !== 'nguon' && !sourceDone ? <p className="text-[10px] text-zinc-500">Xuất nguồn trước khi nhập.</p> : null}
    </div>;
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
            Một lệnh nhiều sản phẩm. Lưu không ghi kho. Bấm Xem để Xuất/Nhập từng dòng, hoặc bấm Duyệt để duyệt xuất kho nguồn, chọn kho đích sản phẩm cuối và tạo các phiếu nhập kho. Đã ghi kho thì không sửa/xóa/hủy lệnh.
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
                <th className="px-3 py-2">Mã lệnh</th>
                <th className="px-3 py-2">Ngày</th>
                <th className="px-3 py-2">Sản phẩm nguồn</th>
                <th className="px-3 py-2">Sản phẩm cắt 1</th>
                <th className="px-3 py-2">Sản phẩm cắt 2</th>
                <th className="px-3 py-2 text-right">SL thành phẩm</th>
                <th className="px-3 py-2">Người TH</th>
                <th className="px-3 py-2">Người lập</th>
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
                  <td className="px-3 py-2 font-black">{row.ma_lenh}</td>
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
                  <td className="px-3 py-2 font-semibold">{row.nguoi_thuc_hien || '—'}</td>
                  <td className="px-3 py-2 font-semibold">{row.nguoi_lap || '—'}</td>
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
                    <div className="flex justify-end gap-1">
                      {products.length > 0 && (
                        <button
                          type="button"
                          title="Xem demo từng dòng của phiếu — không ghi kho"
                          onClick={() =>
                            setSavedDemoState({ lenhId: row.id, lenhFallback: row, lineIndex: 0 })
                          }
                          className="rounded border border-sky-300 bg-sky-50 px-2 py-1 text-[11px] font-black text-sky-800 hover:bg-sky-100"
                        >
                          <Play size={12} className="inline mr-0.5" /> Demo
                        </button>
                      )}
                      <button
                        type="button"
                        title="Xem trước & in mẫu Đơn đặt cắt lẻ"
                        onClick={() => setSlipPrintModel(buildCatLeSlipPrintModel(row))}
                        className="rounded border border-zinc-300 bg-zinc-50 px-2 py-1 text-[11px] font-black text-zinc-800 hover:bg-zinc-100"
                      >
                        <FileText size={12} className="inline mr-0.5" /> Phiếu cắt
                      </button>
                      <button
                        title="Xem chi tiết: sản phẩm chính, xuất, cắt, còn lại"
                        onClick={() => setViewLenh(row)}
                        className="rounded border border-zinc-300 px-2 py-1 text-[11px] font-black text-zinc-700"
                      >
                        Xem
                      </button>
                      {row.trang_thai === 'moi' && (
                        <button
                          title="Xem trước phiếu nhập / xuất — chưa ghi kho"
                          onClick={() =>
                            showSlipPreview({
                              ma_lenh: row.ma_lenh,
                              ngay_cat: row.ngay_cat,
                              kho_nguon: row.kho_nguon,
                              kho_dich: row.kho_dich,
                              nguoi_lap: row.nguoi_lap,
                              san_pham: products
                            })
                          }
                          className="rounded border border-sky-300 px-2 py-1 text-[11px] font-black text-sky-800"
                        >
                          Xem trước
                        </button>
                      )}
                      {(row.trang_thai === 'hoan_thanh' || Object.keys(row.kho_actions || {}).length > 0) && (
                        <button
                          title="In phiếu nhập / xuất"
                          onClick={() => openPrint(row)}
                          className="rounded border p-2 text-zinc-600"
                        >
                          <Printer size={14} />
                        </button>
                      )}
                      {row.trang_thai === 'moi' && canEdit && !Object.keys(row.kho_actions || {}).length && (
                        <button
                          title="Sửa lệnh — chưa ghi kho"
                          onClick={() => openEdit(row)}
                          className="rounded border px-2 py-1 text-[11px] font-black text-zinc-700"
                        >
                          <Pencil size={14} className="inline" /> Sửa
                        </button>
                      )}
                      {row.trang_thai === 'moi' && canEdit && (
                        <button
                          title="Duyệt — xuất kho nguồn, chọn kho đích và nhập kho"
                          onClick={() => openApproveModal(row)}
                          disabled={!!completingId || !!stockBusy}
                          className="rounded border border-emerald-300 px-2 py-1 text-[11px] font-black text-emerald-700 disabled:opacity-50"
                        >
                          {completingId === row.id ? <Loader2 size={14} className="inline animate-spin" /> : 'Duyệt'}
                        </button>
                      )}
                      {row.trang_thai === 'moi' && canEdit && !Object.keys(row.kho_actions || {}).length && (
                        <button title="Hủy lệnh" onClick={() => void handleCancel(row.id)} className="rounded border p-2 text-amber-600">
                          <X size={14} />
                        </button>
                      )}
                      {row.trang_thai === 'moi' && canDelete && !Object.keys(row.kho_actions || {}).length && (
                        <button title="Xóa lệnh" onClick={() => void handleDelete(row.id)} className="rounded border p-2 text-red-600">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
                );
              })}
              {filteredLenh.length === 0 && !listLoading && (
                <tr>
                  <td colSpan={11} className="px-3 py-8 text-center font-bold text-zinc-400">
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

              <section className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/40 p-3">
                <span className={cutFieldLabelClass}>Chọn đơn cắt lẻ để tự điền</span>
                <SearchableSelect
                  value={sourceOrderId}
                  onChange={selectSourceOrder}
                  options={cutOrders}
                  getValue={item => (item as OrderRow).id}
                  getLabel={item => `${(item as OrderRow).orderCode} · ${(item as OrderRow).customer || 'Chưa có khách hàng'}`}
                  getSearchText={item => {
                    const order = item as OrderRow;
                    return [order.orderCode, order.customer, order.orderType,
                      ...order.products.flatMap(product => [product.maAmis, product.productCode, product.productionName])].join(' ');
                  }}
                  placeholder="Chọn đơn cắt lẻ miền Bắc / miền Nam..."
                  emptyInputText={cutOrdersLoading ? 'Đang tải đơn cắt lẻ...' : cutOrdersError ? 'Chưa tải được đơn — bấm Tải lại dữ liệu' : cutOrders.length ? undefined : 'Chưa có đơn cắt lẻ'}
                  title="Chọn đơn cắt lẻ để tự điền toàn bộ sản phẩm bên dưới"
                  isLoading={cutOrdersLoading}
                  disabled={catalogLoading}
                  comboboxMode
                  desktopAutoFlip
                  allowEmpty={false}
                  maxResults={100}
                  inputClassName={cutFieldClass}
                />
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-zinc-600">
                  <span>Tự điền mã nguồn, tên sản xuất, quy cách cắt, số lượng, trọng lượng và tem từ đơn đã chọn.</span>
                  <button type="button" disabled={catalogLoading || cutOrdersLoading}
                    onClick={() => setFormDataRevision(value => value + 1)}
                    className="ml-auto rounded-lg border bg-white px-3 py-1.5 font-bold disabled:opacity-50">
                    {catalogLoading || cutOrdersLoading ? 'Đang tải dữ liệu…' : 'Tải lại dữ liệu'}
                  </button>
                </div>
                {catalogError || cutOrdersError ? <p role="alert" className="text-xs font-bold text-red-700">
                  {[catalogError, cutOrdersError].filter(Boolean).join(' ')}
                </p> : null}
              </section>

              <button
                type="button"
                onClick={openAutofill}
                disabled={cutOrdersLoading}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#ef1b2d]/25 bg-red-50 px-3 text-xs font-extrabold text-[#ef1b2d] hover:bg-red-100 disabled:opacity-50"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Tự điền từ đơn hàng
              </button>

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
                {lines.map((line, index) => {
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
                  const matchedCatalogRow = line.productId
                    ? catalogOptions.find(item => item.id === line.productId)
                    : undefined;
                  const northRow = line.productId ? northCatalog.get(line.productId) : undefined;
                  const sourceDisplayName =
                    (northRow ? String(northRow.ten_san_xuat || '').trim() : '') ||
                    preview?.mother?.tenSp ||
                    matchedCatalogRow?.productionName ||
                    matchedCatalogRow?.name ||
                    line.productName.trim() ||
                    '';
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
                      className="space-y-2.5 rounded-xl border border-zinc-200 bg-white p-3 shadow-xs"
                    >
                      {/* Thanh đầu dòng: STT, đơn nguồn, nút Xem số liệu, nút Xem demo và nút Xóa */}
                      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-100 pb-2">
                        <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-zinc-100 px-1.5 text-xs font-black tabular-nums text-zinc-700">
                          {index + 1}
                        </span>
                        {line.orderCode ? (
                          <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-bold text-zinc-600">
                            Đơn {line.orderCode}
                          </span>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => confirmLine(line.key, index)}
                          className={`h-8 rounded-lg border px-2.5 text-xs font-black whitespace-nowrap transition ${
                            confirmed
                              ? 'border-emerald-400 bg-emerald-100 text-emerald-900'
                              : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          }`}
                        >
                          {confirmed ? 'Ẩn' : 'Xem'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDemoLineKey(line.key)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2.5 text-xs font-black whitespace-nowrap text-sky-800 transition hover:bg-sky-100"
                        >
                          <Play className="h-3.5 w-3.5 shrink-0" />
                          Xem demo
                        </button>
                        <button
                          type="button"
                          title="Xóa dòng"
                          onClick={() => removeLine(line.key)}
                          disabled={lines.length <= 1}
                          className="ml-auto rounded-lg border border-zinc-200 p-2 text-red-600 transition hover:bg-red-50 disabled:opacity-30"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] xl:items-start">
                      {/* Phần 1: SP nguồn */}
                      <div
                        data-cut-section="source"
                        className="space-y-2 rounded-lg border border-sky-200/90 bg-sky-50/40 p-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-sky-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                              1. SP nguồn
                            </span>
                            <button
                              type="button"
                              onClick={() => setStockPickerLineKey(line.key)}
                              className="inline-flex h-6 items-center gap-1 rounded-md border border-sky-300 bg-white px-2 text-[11px] font-black text-sky-800 hover:bg-sky-50"
                            >
                              <Search className="h-3 w-3" /> Tra cứu tồn cuối
                            </button>
                            <span className="text-[11px] font-semibold text-sky-900/75">
                              Tấm / cuộn gốc xuất cắt
                            </span>
                            <label className="flex items-center gap-1.5">
                              <span className={cutFieldLabelClass}>ĐVT</span>
                              <input value={line.unit} onChange={e => updateLine(line.key, { unit: e.target.value })} placeholder="ĐVT" className={`${cutFieldClass} w-24 text-center`} />
                            </label>
                            <label className="flex items-center gap-1.5">
                              <span className={cutFieldLabelClass}>SL đem cắt</span>
                              <input value={line.qtyText} onChange={e => updateLine(line.key, { qtyText: e.target.value })} inputMode="numeric" placeholder={preview?.result && !preview.error ? fmtQty(preview.qty) : 'Tự tính'} className={`${cutFieldClass} w-24 text-center`} />
                            </label>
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
                        <div data-cut-row="source" className={CUT_SOURCE_GRID}>
                          <div className="col-span-2 sm:col-span-2 min-w-0 space-y-1">
                            <span className={cutFieldLabelClass}>Mã AMIS nguồn *</span>
                            <SearchableSelect
                              value={matchedCatalogRow ? matchedCatalogRow.id : line.amisCode}
                              onChange={picked => pickCatalogProduct(line.key, picked)}
                              options={catalogOptions}
                              placeholder="Tìm mã AMIS hoặc tên SX..."
                              emptyInputText={catalogLoading ? 'Đang tải mã AMIS nguồn...' : catalogOptions.length ? undefined : catalogError ? 'Chưa tải được mã — bấm Tải lại dữ liệu' : 'Danh mục sản phẩm đang trống'}
                              title="Click để mở danh sách sản phẩm hoặc gõ mã AMIS / tên sản xuất (nhiều từ khóa cách bởi dấu phẩy)"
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
                              resolveSelectedItem={(options, value) => line.productId
                                ? (options as ProductRow[]).find(product => product.id === line.productId) || null
                                : resolveCutAmisSelectedItem(options, value)}
                            />
                          </div>
                          <label className="col-span-2 sm:col-span-4 min-w-0 space-y-1">
                            <span className={cutFieldLabelClass}>Tên SP nguồn</span>
                            <input
                              value={sourceDisplayName}
                              readOnly
                              title={sourceDisplayName || undefined}
                              placeholder="Tự hiện khi chọn mã AMIS nguồn"
                              className={`${cutFieldClass} bg-white/80 text-zinc-700`}
                            />
                          </label>
                        </div>
                      </div>

                      {/* Phần 2: SP đích (quy cách cắt, hạ khổ & số lượng cần lấy) */}
                      <div
                        data-cut-section="target"
                        className="space-y-2.5 rounded-lg border border-emerald-200/90 bg-emerald-50/30 p-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                              2. SP đích
                            </span>
                            <span className="text-[11px] font-semibold text-emerald-900/75">
                              Quy cách cắt, hạ khổ &amp; thành phẩm cần lấy
                            </span>
                          </div>
                          {preview?.result && !preview.error ? (
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                              <span className="rounded-md border border-emerald-300 bg-emerald-100 px-2 py-0.5 font-black text-emerald-900">
                                Cắt {fmtQty(targetCutQty)} {unitLabel} (
                                {preview.result.doDayMCon ? `${preview.result.doDayMCon} × ` : ''}
                                {preview.result.doDaiMCon || `${fmtQty(preview.l2)}m`}) · {preview.result.pieces} TP/nguồn
                              </span>
                              {preview.result.m2Thua > 0 ? (
                                <span className="rounded-md border border-amber-300 bg-amber-100/90 px-2 py-0.5 text-amber-900">
                                  Thừa {preview.result.doDayMThua ? `${preview.result.doDayMThua} × ` : ''}
                                  {preview.result.doDaiMThua || `${fmtQty(preview.result.mDaiThua)}m`}
                                  {preview.result.m2Thua2 && preview.result.m2Thua2 > 0 ? ' + đuôi' : ''}
                                </span>
                              ) : null}
                            </div>
                          ) : null}
                        </div>

                        <div data-cut-row="target-1" className={CUT_TARGET_SPEC_GRID}>
                          <label className="col-span-2 sm:col-span-4 lg:col-span-1 min-w-0 space-y-1">
                            <span className={cutFieldLabelClass}>Tên sản xuất đích</span>
                            <input
                              value={line.productionName}
                              onChange={e => updateLine(line.key, { productionName: e.target.value })}
                              placeholder="Tên sản xuất đích"
                              className={cutFieldClass}
                            />
                          </label>
                          <label className="col-span-1 min-w-0 space-y-1">
                            <span className={cutFieldLabelClass}>Dài cắt (m) *</span>
                            <input
                              value={line.mDaiText}
                              onChange={e => {
                                const next = withCanonicalName({ ...line, mDaiText: e.target.value }, catalog);
                                updateLine(line.key, { mDaiText: e.target.value, productionName: next.productionName });
                              }}
                              onWheel={e => e.currentTarget.blur()}
                              inputMode="decimal"
                              title="Dài (m) đặt cắt"
                              placeholder="Dài (m)"
                              className={cutNumFieldClass}
                            />
                          </label>
                          <label className="col-span-1 min-w-0 space-y-1">
                            <span className={cutFieldLabelClass}>Hạ khổ rộng (m)</span>
                            <input
                              value={line.khoRongText}
                              onChange={e => {
                                const next = withCanonicalName({ ...line, khoRongText: e.target.value }, catalog);
                                updateLine(line.key, { khoRongText: e.target.value, productionName: next.productionName });
                              }}
                              onWheel={e => e.currentTarget.blur()}
                              inputMode="decimal"
                              title="Hạ khổ rộng (m). Trống = giữ khổ tấm chính. Khổ mới ghi vào mã AMIS."
                              placeholder={sourceWidthM != null ? `Giữ ${fmtQty(sourceWidthM)}m` : 'Khổ (m)'}
                              className={cutNumFieldClass}
                            />
                          </label>
                          <label className="col-span-1 min-w-0 space-y-1">
                            <span className={cutFieldLabelClass}>Độ li ĐM</span>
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
                          <label className="col-span-1 min-w-0 space-y-1">
                            <span className={cutFieldLabelClass}>Định mức KG</span>
                            <input
                              value={line.dinhMucKgText}
                              onChange={e => updateLine(line.key, { dinhMucKgText: e.target.value })}
                              onWheel={e => e.currentTarget.blur()}
                              inputMode="decimal"
                              placeholder="Định mức KG"
                              className={cutNumFieldClass}
                            />
                          </label>
                        </div>

                        <div data-cut-row="target-2" className={CUT_TARGET_QTY_GRID}>
                          <label className="col-span-1 sm:col-span-2 lg:col-span-1 min-w-0 space-y-1">
                            <span className={cutFieldLabelClass}>Miền</span>
                            <select value={line.region} className={cutFieldClass} onChange={e => {
                              const region = e.target.value as CutLine['region'];
                              if (!region) return;
                              updateLine(line.key, { region, slBac: '', slTrung: '', slNam: '', [region]: slTongText, conCanText: slTongText });
                            }}>
                              {!line.region && <option value="">Nhiều miền — chọn lại</option>}
                              <option value="slBac">Miền Bắc</option>
                              <option value="slTrung">Miền Trung</option>
                              <option value="slNam">Miền Nam</option>
                            </select>
                          </label>
                          <label className="col-span-1 sm:col-span-2 lg:col-span-1 min-w-0 space-y-1">
                            <span className={cutFieldLabelClass}>Số lượng *</span>
                            <input
                              value={slTongText}
                              disabled={!line.region}
                              onChange={e => {
                                if (line.region) updateLine(line.key, { slBac: '', slTrung: '', slNam: '', [line.region]: e.target.value, conCanText: e.target.value });
                              }}
                              onWheel={e => e.currentTarget.blur()}
                              inputMode="decimal"
                              className={cutNumFieldClass}
                              placeholder="0"
                            />
                          </label>
                          <label className="col-span-1 sm:col-span-2 lg:col-span-1 min-w-0 space-y-1">
                            <span className={cutFieldLabelClass}>Tổng KG (tự tính / nhập)</span>
                            <input
                              value={tongKgShown}
                              onChange={e => updateLine(line.key, { tongKgText: e.target.value })}
                              onWheel={e => e.currentTarget.blur()}
                              inputMode="decimal"
                              placeholder="Tổng KG"
                              className={cutNumFieldClass}
                            />
                          </label>
                          <label className="col-span-1 sm:col-span-2 lg:col-span-1 min-w-0 space-y-1">
                            <span className={cutFieldLabelClass}>Tem</span>
                            <input
                              value={line.tem}
                              onChange={e => updateLine(line.key, { tem: e.target.value, productionName: '' })}
                              placeholder="Tem"
                              className={cutFieldClass}
                            />
                          </label>
                          <label className="col-span-1 sm:col-span-2 lg:col-span-1 min-w-0 space-y-1">
                            <span className={cutFieldLabelClass}>Màu tem</span>
                            <input
                              value={line.mauTem}
                              onChange={e => updateLine(line.key, { mauTem: e.target.value, productionName: '' })}
                              placeholder="Màu tem"
                              className={cutFieldClass}
                            />
                          </label>
                          <label className="col-span-1 sm:col-span-2 lg:col-span-1 min-w-0 space-y-1">
                            <span className={`${cutFieldLabelClass} lg:text-center`}>2 Đầu</span>
                            <span className="flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2 text-xs font-bold text-zinc-700">
                              <input
                                type="checkbox"
                                checked={line.danTem2Dau}
                                onChange={e => updateLine(line.key, { danTem2Dau: e.target.checked, productionName: '' })}
                                className="h-4 w-4 accent-[#ef1b2d]"
                              />
                              <span className="text-xs font-semibold text-zinc-600 lg:hidden">Dán 2 đầu</span>
                            </span>
                          </label>
                          <label className="col-span-2 sm:col-span-6 lg:col-span-1 min-w-0 space-y-1">
                            <span className={cutFieldLabelClass}>Ghi chú</span>
                            <input
                              value={line.ghiChu}
                              onChange={e => updateLine(line.key, { ghiChu: e.target.value })}
                              placeholder="Ghi chú"
                              className={cutFieldClass}
                            />
                          </label>
                        </div>
                        <CutStockHint
                          target={{
                            originCode: line.amisCode,
                            productId: line.productId,
                            productionName: line.productionName,
                            width: line.khoRongText,
                            length: line.mDaiText,
                            doLi: line.doLiText,
                            doLiDm: line.doLiDmText,
                            kgPerUnit: line.dinhMucKgText,
                            quantity: parseLocalizedNumber(line.conCanText) || regionSlTotal(line),
                            unit: line.unit,
                            mang: '',
                            hangPhe: ''
                          } satisfies CutTarget}
                          onPick={maSp => applyStockSource(line.key, maSp)}
                        />
                      </div>

                      </div>

                      {preview?.error ? (
                        <p className="px-1 text-[11px] font-bold text-red-600">{preview.error}</p>
                      ) : null}
                      {!preview?.error && preview?.mother && preview?.result ? (() => {
                        let plannedLine: CatLeSanPhamLine | null = confirmed;
                        if (!plannedLine) {
                          try {
                            plannedLine = buildSanPhamLineForForm(line, preview);
                          } catch {
                            plannedLine = null;
                          }
                        }
                        if (!plannedLine) return null;
                        return (
                          <CatLeMeterSummaryBar
                            summary={summarizeCatLeLineMeters(plannedLine, {
                              lineIndex: index,
                              ngayCat,
                              trangThai: 'moi'
                            })}
                            compact
                          />
                        );
                      })() : null}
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
              </RepeatableLinesBlock>
              <p className="text-[11px] font-semibold text-zinc-500">
                Chia rõ 2 phần: SP nguồn (chọn tấm/cuộn gốc xuất cắt) và SP đích (quy cách dài cắt, hạ khổ rộng, độ li ĐM và số lượng cần lấy). Bấm Xem để xem số liệu xuất/cắt/còn; bấm Xem demo để xem hoạt ảnh mô phỏng cắt.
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-3 backdrop-blur-sm">
          <div className="flex h-[90dvh] max-h-[90dvh] w-[92vw] max-w-6xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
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
                    <CatLeMeterSummaryBar
                      summary={summarizeCatLeLineMeters(item, {
                        lineIndex: index,
                        ngayCat: viewLenh.ngay_cat,
                        trangThai: viewLenh.trang_thai,
                        khoActions: viewLenh.kho_actions
                      })}
                    />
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
            if (event.target === event.currentTarget) setStockPickerLineKey(null);
          }}
        >
          <div className="flex max-h-[92dvh] w-[96vw] max-w-6xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">
                  Tìm sản phẩm nguồn &amp; Tồn cuối
                </h3>
                <p className="mt-0.5 text-xs font-semibold text-zinc-500">
                  Chọn một sản phẩm từ tồn kho kỳ để điền nguồn cho dòng đang lập — không tự ghi kho.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStockPickerLineKey(null)}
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
                onPickStockRow={item => pickFromSourceStock(stockPickerLineKey, item)}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
