import { parseMeterInput, suggestCatLePlan, type CatLeMother } from './logic';
import { cutStockMother, type CutStockRow } from './stockSuggestions';
import type { CutTarget } from '../../utils/cutTarget';

/**
 * Tự gợi ý tấm nguồn cho tấm đích (thuần, không ghi kho).
 *
 * Quy tắc:
 * - Chỉ nhận tấm cùng mã gốc (ma_sp_cu → ma_amis_cu → ma_sp), cùng đơn vị, cùng màng / hàng phế (nếu đích có yêu cầu),
 *   cùng miền (nếu có chọn miền). Thiếu thông số hình học / trọng lượng thì loại, không đoán.
 * - Số tấm mỗi nguồn không vượt tồn khả dụng (tồn − phần đã giữ cho dòng khác).
 * - Tối ưu: tổng diện tích nguồn xuất ra nhỏ nhất (= ít thừa + ít dư nhất) ⇒ tấm đúng quy cách / cắt khít luôn được dùng
 *   trước; hết tồn mới thay bằng tấm lớn hơn. Hòa thì ít nguồn hơn, ưu tiên phần thừa dùng lại.
 * - Không đủ tồn thì trả phương án dùng hết tồn khớp và báo rõ phần thiếu.
 */
export interface CutSourceCandidate {
  /** Định danh duy nhất của dòng tồn (kho + miền + ID). Trùng key chỉ tính một lần. */
  key: string;
  row: CutStockRow;
  region?: string;
}

export interface CutSourceAllocation {
  key: string;
  row: CutStockRow;
  region?: string;
  mother: CatLeMother;
  available: number;
  /** Số tấm nguồn đề nghị xuất. */
  sheets: number;
  piecesPerSheet: number;
  /** Tổng thành phẩm cắt ra từ nguồn này. */
  output: number;
  /** Phần đóng góp vào đơn đích. */
  allocated: number;
  /** Thành phẩm cắt dư (output − allocated). */
  surplusPieces: number;
  /** Phần thừa (m²) / kg trên các tấm của nguồn này, không tính thành phẩm cắt dư. */
  wasteM2: number;
  wasteKg: number;
  identical: boolean;
  exactFit: boolean;
  /** Tấm lớn hơn tấm đích (thay thế). */
  larger: boolean;
  remnant: boolean;
  note: string;
}

export type CutSourcePlanStatus = 'missing_input' | 'no_candidates' | 'no_stock' | 'short' | 'exact' | 'ok';

export interface CutSourcePlan {
  status: CutSourcePlanStatus;
  needed: number;
  covered: number;
  missing: number;
  surplusPieces: number;
  wasteM2: number;
  usesLarger: boolean;
  allocations: CutSourceAllocation[];
  skipped: Record<string, number>;
  summary: string;
  warnings: string[];
}

export interface CutSourcePlanOptions {
  /** Số lượng đã giữ cho dòng khác, theo key của candidate. */
  reserved?: Map<string, number>;
  /** Giới hạn miền (vd ['Miền Bắc']). Trống = mọi miền. */
  regions?: string[];
  /** Mã gốc chấp nhận thêm ngoài `target.originCode` (vd mã AMIS của đơn). */
  originCodes?: string[];
  /** Cho phép dự kiến từ tồn danh mục chưa phân kho; chỉ dùng khi lập nháp. */
  allowUnassigned?: boolean;
}

const norm = (value: unknown) => String(value ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('vi');
const nominalThickness = (value: unknown): number | null => {
  const match = String(value ?? '').match(/\d+(?:[.,]\d+)?/);
  return match ? Number(match[0].replace(',', '.')) : null;
};
/** Mã đích biến thể có thể thêm khổ sau dấu *, ví dụ GOC*1.01m-1m. */
export function matchesCutOrigin(origin: string, targetOrigins: Iterable<string>): boolean {
  const candidate = norm(origin);
  if (!candidate) return false;
  for (const value of targetOrigins) {
    const target = norm(value);
    if (candidate === target) return true;
    if (target.startsWith(`${candidate}*`) && /^\*\d+(?:[.,]\d+)?\s*m(?:\b|[- ])/u.test(target.slice(candidate.length))) return true;
  }
  return false;
}
/** Cùng điều kiện nhận diện nguồn cho bảng tra cứu và phương án cắt. */
export function cutTargetMismatch(target: CutTarget, cand: CutSourceCandidate, options: CutSourcePlanOptions = {}): string | null {
  const row = cand.row;
  const origins = [target.originCode, ...(options.originCodes || [])].map(norm).filter(Boolean);
  const origin = String(row.ma_sp_cu || row.ma_amis_cu || row.ma_sp || '').trim();
  if (!matchesCutOrigin(origin, origins)) return 'khác mã gốc';
  if (target.unit && norm(row.don_vi) !== norm(target.unit)) return 'khác đơn vị';
  if (target.mang && norm(row.mang) !== norm(target.mang)) return 'khác màng';
  if (target.hangPhe && norm(row.hang_phe) !== norm(target.hangPhe)) return 'khác hàng phế';
  const dm = nominalThickness(target.doLiDm);
  if (dm !== null && nominalThickness(row.do_li_dm) !== dm) return 'khác định mức li';
  const regions = (options.regions || []).map(norm).filter(Boolean);
  if (regions.length && cand.region && !regions.includes(norm(cand.region))) return 'khác miền';
  return null;
}
const round3 = (value: number) => Math.round((value + Math.sign(value) * 1e-12) * 1000) / 1000;
const EPS = 1e-9;
const SOURCE_PENALTY = 1e-6;
const NON_REMNANT_PENALTY = 1e-7;
const DP_LIMIT = 4_000_000;

interface Viable {
  cand: CutSourceCandidate;
  mother: CatLeMother;
  available: number;
  pieces: number;
  max: number;
  area: number;
  cost: number;
  remnant: boolean;
  exactFit: boolean;
  identical: boolean;
  larger: boolean;
  wasteM2PerSheet: number;
}

export function planCutSources(
  target: CutTarget, candidates: CutSourceCandidate[], options: CutSourcePlanOptions = {}
): CutSourcePlan {
  const skipped: Record<string, number> = {};
  const skip = (reason: string) => { skipped[reason] = (skipped[reason] || 0) + 1; };
  const empty = (status: CutSourcePlanStatus, needed: number, summary: string): CutSourcePlan => ({
    status, needed, covered: 0, missing: needed, surplusPieces: 0, wasteM2: 0, usesLarger: false,
    allocations: [], skipped, summary, warnings: []
  });

  const width = parseMeterInput(target.width);
  const length = parseMeterInput(target.length);
  const needed = Number.isFinite(target.quantity) && target.quantity > 0 ? Math.ceil(target.quantity - EPS) : 0;
  const lacking = [
    !target.originCode.trim() ? 'mã gốc' : '', !width ? 'khổ đích' : '', !length ? 'dài đích' : '', !needed ? 'số lượng' : ''
  ].filter(Boolean);
  if (lacking.length) return empty('missing_input', needed, `Thiếu thông số đích: ${lacking.join(', ')}.`);

  const reserved = options.reserved || new Map<string, number>();
  const seen = new Set<string>();
  const targetArea = width! * length!;
  const viable: Viable[] = [];

  for (const cand of candidates) {
    const row = cand.row;
    if (seen.has(cand.key)) { skip('trùng dòng tồn'); continue; }
    seen.add(cand.key);
    const mismatch = cutTargetMismatch(target, cand, options);
    if (mismatch) { skip(mismatch); continue; }
    if (!String(row.ten_kho || '').trim() && !options.allowUnassigned) { skip('thiếu kho'); continue; }
    const stock = Number(row.ton_cuoi?.sl);
    const available = Number.isFinite(stock) ? Math.floor(stock - (reserved.get(cand.key) || 0) + EPS) : 0;
    if (!(available > 0)) { skip('hết tồn'); continue; }
    const mother = cutStockMother(row);
    if (!mother || !(mother.kg1 > 0) || !(mother.a1 > 0) || !(mother.l1 > 0)) { skip('thiếu thông số nguồn'); continue; }
    let pieces: number;
    try {
      pieces = suggestCatLePlan(mother, {
        w2: width!, l2: length!, desiredConQty: needed, doLiMoi: target.doLi || null, allowIdentical: true
      }).pieces;
    } catch { skip('không cắt được'); continue; }
    const area = mother.a1;
    const wasteM2PerSheet = Math.max(0, area - pieces * targetArea);
    const identical = Math.abs(area - targetArea) < 1e-6 && Math.abs(mother.l1 - length!) < 1e-6;
    const remnant = row.is_remnant === true;
    viable.push({
      cand, mother, available, pieces, area, remnant, identical,
      max: Math.min(available, Math.ceil(needed / pieces)),
      cost: area + (remnant ? 0 : NON_REMNANT_PENALTY),
      exactFit: wasteM2PerSheet < 1e-6,
      larger: area > targetArea + 1e-6,
      wasteM2PerSheet
    });
  }

  if (!viable.length) {
    const noStock = (skipped['hết tồn'] || 0) > 0 && Object.keys(skipped).every(k => k === 'hết tồn' || k === 'trùng dòng tồn');
    return empty(noStock ? 'no_stock' : 'no_candidates', needed, noStock
      ? 'Các tấm khớp đều đã hết tồn (hoặc đã giữ cho dòng khác).'
      : 'Không có tấm tồn khớp mã gốc, đơn vị, miền và kích thước đích.');
  }

  viable.sort((a, b) => a.cost / a.pieces - b.cost / b.pieces || a.cand.key.localeCompare(b.cand.key, 'vi'));
  const capacity = viable.reduce((sum, v) => sum + v.max * v.pieces, 0);
  const counts = capacity < needed ? viable.map(v => v.max) : chooseCounts(viable, needed);

  const warnings: string[] = [];
  const allocations: CutSourceAllocation[] = [];
  let remaining = needed;
  let covered = 0, surplusTotal = 0, wasteTotal = 0;
  viable.forEach((v, index) => {
    const sheets = counts[index];
    if (!(sheets > 0)) return;
    const output = sheets * v.pieces;
    const allocated = Math.min(output, remaining);
    remaining -= allocated;
    covered += allocated;
    const surplusPieces = output - allocated;
    const wasteM2 = round3(sheets * v.wasteM2PerSheet);
    surplusTotal += surplusPieces;
    wasteTotal += wasteM2;
    const parts = [
      `Xuất ${sheets}/${v.available} tấm ${v.mother.doDaiM || `${v.mother.l1}m`} → ${output} TP/${v.pieces} mỗi tấm`
    ];
    if (v.identical) parts.push('đúng quy cách, không thừa');
    else if (v.exactFit) parts.push('cắt khít, không thừa');
    else parts.push(`thừa ${wasteM2} m²`);
    if (surplusPieces > 0) parts.push(`dư ${surplusPieces} TP`);
    if (v.larger) parts.push('thay bằng tấm lớn hơn');
    if (v.remnant) parts.push('phần thừa dùng lại');
    allocations.push({
      key: v.cand.key, row: v.cand.row, region: v.cand.region, mother: v.mother, available: v.available,
      sheets, piecesPerSheet: v.pieces, output, allocated, surplusPieces, wasteM2,
      wasteKg: round3(v.mother.kg1 * (wasteM2 / v.area)),
      identical: v.identical, exactFit: v.exactFit, larger: v.larger, remnant: v.remnant, note: parts.join(' · ')
    });
  });

  const missing = Math.max(0, needed - covered);
  const usesLarger = allocations.some(a => a.larger);
  if (allocations.some(a => !String(a.row.ten_kho || '').trim())) {
    warnings.push('Có nguồn từ tồn danh mục chưa phân kho; cần xác định kho và kiểm tra tồn trước khi ghi kho.');
  }
  const exactStock = viable.filter(v => v.exactFit && !v.larger).reduce((s, v) => s + v.max * v.pieces, 0);
  if (usesLarger && exactStock < needed) {
    warnings.push(exactStock > 0
      ? `Tấm đúng quy cách chỉ ra tối đa ${exactStock}/${needed}; phần còn lại dùng tấm lớn hơn.`
      : 'Không có tấm đúng quy cách còn tồn; dùng tấm lớn hơn.');
  }
  if (surplusTotal > 0) warnings.push(`Cắt dư ${surplusTotal} thành phẩm (nhập kho riêng).`);
  if (wasteTotal > 0) warnings.push(`Phần thừa ${round3(wasteTotal)} m² nhập lại kho nguồn.`);

  const status: CutSourcePlanStatus = missing > 0
    ? 'short'
    : allocations.every(a => a.exactFit) && surplusTotal === 0 ? 'exact' : 'ok';
  const summary = missing > 0
    ? `Tồn khớp chỉ cắt được ${covered}/${needed}, thiếu ${missing}.`
    : `Đủ ${needed} từ ${allocations.length} nguồn${status === 'exact' ? ', khít không thừa' : ''}.`;
  return {
    status, needed, covered, missing, surplusPieces: surplusTotal, wasteM2: round3(wasteTotal),
    usesLarger, allocations, skipped, summary, warnings
  };
}

/** Chọn số tấm mỗi nguồn: tối thiểu tổng diện tích nguồn xuất, đủ `needed` thành phẩm. */
function chooseCounts(viable: Viable[], needed: number): number[] {
  const work = viable.reduce((sum, v) => sum + v.max, 0) * (needed + 1);
  if (work > DP_LIMIT) return greedyCounts(viable, needed);
  const groups = viable.length;
  let best = new Float64Array(needed + 1).fill(Infinity);
  best[0] = 0;
  const choice: Int32Array[] = [];
  const prev: Int32Array[] = [];
  for (const v of viable) {
    const next = new Float64Array(needed + 1).fill(Infinity);
    const pick = new Int32Array(needed + 1);
    const from = new Int32Array(needed + 1).fill(-1);
    for (let c = 0; c <= needed; c++) {
      if (!Number.isFinite(best[c])) continue;
      for (let k = 0; k <= v.max; k++) {
        const to = Math.min(needed, c + k * v.pieces);
        const cost = best[c] + (k ? k * v.cost + SOURCE_PENALTY : 0);
        if (cost < next[to] - 1e-12) { next[to] = cost; pick[to] = k; from[to] = c; }
        if (to === needed) break;
      }
    }
    best = next; choice.push(pick); prev.push(from);
  }
  const counts = new Array<number>(groups).fill(0);
  let c = needed;
  for (let g = groups - 1; g >= 0; g--) {
    counts[g] = choice[g][c];
    c = prev[g][c];
    if (c < 0) return greedyCounts(viable, needed);
  }
  return counts;
}

function greedyCounts(viable: Viable[], needed: number): number[] {
  const counts = viable.map(() => 0);
  let remaining = needed;
  viable.forEach((v, i) => {
    if (remaining <= 0) return;
    const take = Math.min(v.max, Math.ceil(remaining / v.pieces));
    counts[i] = take;
    remaining -= take * v.pieces;
  });
  return counts;
}

/** Số lượng đã giữ theo key candidate: cộng các lượng đã chọn ở dòng khác. */
export function reserveByKey(entries: Array<{ key: string; qty: number }>): Map<string, number> {
  const map = new Map<string, number>();
  for (const { key, qty } of entries) {
    if (qty > 0) map.set(key, (map.get(key) || 0) + qty);
  }
  return map;
}
