import { parseMeterInput } from './logic';
import {
  cutTargetMismatch,
  planCutSources,
  type CutSourceAllocation,
  type CutSourceCandidate,
  type CutSourcePlanOptions
} from './sourcePlan';
import { cutStockMother } from './stockSuggestions';
import type { CutTarget } from '../../utils/cutTarget';

/**
 * Gợi ý tấm nguồn cho NHIỀU dòng đích cùng lúc, dùng chung một kho tồn (thuần, không ghi kho).
 *
 * Mỗi dòng lần lượt thử từng nhóm theo thứ tự ưu tiên:
 *   same   – tấm y hệt đích (không cắt)
 *   length – cùng khổ, dài hơn  → cắt mét dài
 *   width  – khổ rộng hơn, cùng dài → hạ khổ
 *   both   – khổ và dài đều lớn hơn → cắt cả hai
 * Hết nhóm trước mới sang nhóm sau. Trong một nhóm dùng lại `planCutSources`
 * (tối thiểu tổng diện tích nguồn ⇒ ít thừa nhất).
 * Dòng khó (ít tấm ứng viên, đích lớn) được xếp trước để không bị dòng nhỏ lấy mất tấm duy nhất.
 */
export type CutTier = 'same' | 'length' | 'width' | 'both';
export const CUT_TIER_ORDER: CutTier[] = ['same', 'length', 'width', 'both'];

export interface BatchLineInput {
  lineKey: string;
  target: CutTarget;
  options?: CutSourcePlanOptions;
}

/** Phần thừa (m, trên 1 tấm nguồn). x chạy theo chiều dài, y chạy theo khổ; l = dài, w = khổ. */
export interface LeftoverRect { x: number; y: number; l: number; w: number }

/** Miếng của dòng khác cắt trên phần thừa của tấm nguồn này. */
export interface SharedPiece {
  lineKey: string;
  rect: number;
  /** Số miếng trên mỗi tấm (để vẽ) và tổng số miếng / số tấm dùng. */
  piecesPerSheet: number;
  pieces: number;
  sheets: number;
  tw: number;
  tl: number;
}

export interface BatchAllocation extends CutSourceAllocation {
  /** Số miếng của dòng chính thực cắt trên mỗi tấm khi có chia phần thừa. */
  cutPieces: number;
  leftovers: LeftoverRect[];
  shared: SharedPiece[];
  tier: CutTier;
  /** Khổ nguồn (m) và khổ đích (m) — để vẽ sơ đồ. */
  sourceWidth: number;
  sourceLength: number;
  targetWidth: number;
  targetLength: number;
}

/** Dòng cắt từ phần thừa của tấm nguồn dòng khác (chưa ghi kho, làm lệnh sau). */
export interface BatchReuse {
  fromLineKey: string;
  fromKey: string;
  row: CutSourceAllocation['row'];
  pieces: number;
  sheets: number;
  tw: number;
  tl: number;
}

export interface BatchLinePlan {
  reuse: BatchReuse[];
  lineKey: string;
  needed: number;
  covered: number;
  missing: number;
  allocations: BatchAllocation[];
  /** Không đọc đủ thông số đích (khổ/dài/số lượng/mã gốc). */
  invalid: boolean;
}

export interface BatchPlan {
  /** Cùng thứ tự với đầu vào. */
  lines: BatchLinePlan[];
  sheets: number;
  wasteM2: number;
  doneLines: number;
  shortLines: number;
}

const EPS = 1e-6;
const round3 = (value: number) => Math.round((value + Math.sign(value) * 1e-12) * 1000) / 1000;

export function classifyCutTier(sourceWidth: number, sourceLength: number, w2: number, l2: number): CutTier | null {
  const sameW = Math.abs(sourceWidth - w2) < EPS;
  const sameL = Math.abs(sourceLength - l2) < EPS;
  if (sourceWidth < w2 - EPS || sourceLength < l2 - EPS) return null;
  if (sameW && sameL) return 'same';
  if (sameW) return 'length';
  if (sameL) return 'width';
  return 'both';
}

interface Prepared {
  input: BatchLineInput;
  index: number;
  w2: number;
  l2: number;
  needed: number;
  tiers: Map<CutTier, CutSourceCandidate[]>;
  eligible: number;
}

/**
 * Phần thừa trên 1 tấm sau khi cắt `pieces` miếng tw×tl, xếp dọc theo chiều dài trước (khớp sơ đồ):
 * dải khổ còn lại bên dưới (suốt chiều dài) + đoạn dài còn lại trong dải đã cắt.
 */
function leftoverRects(sw: number, sl: number, tw: number, tl: number, pieces: number): LeftoverRect[] {
  const cols = Math.max(1, Math.floor(sl / tl + EPS));
  const rows = Math.max(1, Math.ceil(pieces / cols));
  const usedL = rows === 1 ? Math.min(pieces, cols) * tl : cols * tl;
  return [
    { x: 0, y: rows * tw, l: sl, w: round3(sw - rows * tw) },
    { x: usedL, y: 0, l: round3(sl - usedL), w: round3(rows * tw) }
  ].filter(rect => rect.w > EPS && rect.l > EPS);
}

/**
 * Dòng còn thiếu thì cắt tiếp trên phần thừa của tấm nguồn dòng khác (cùng mã gốc, vừa kích thước).
 * Mỗi phần thừa chỉ giao cho một dòng để sơ đồ không chồng nhau.
 */
function reuseLeftovers(order: Prepared[], results: Map<string, BatchLinePlan>) {
  const pool: Array<{ alloc: BatchAllocation; owner: string; index: number; left: number; hostLine: string; owned: string }> = [];
  for (const plan of results.values()) {
    for (const alloc of plan.allocations) {
      const used = Math.max(1, Math.min(alloc.piecesPerSheet, Math.ceil(alloc.allocated / alloc.sheets)));
      alloc.leftovers = leftoverRects(alloc.sourceWidth, alloc.sourceLength, alloc.targetWidth, alloc.targetLength, used);
      alloc.leftovers.forEach((_, index) => pool.push({
        alloc, owner: plan.lineKey, index, left: alloc.sheets, hostLine: plan.lineKey, owned: ''
      }));
    }
  }
  for (const line of order) {
    const plan = results.get(line.input.lineKey)!;
    if (plan.invalid) continue;
    for (const entry of pool) {
      if (plan.missing <= 0) break;
      if (entry.hostLine === plan.lineKey || entry.left <= 0 || (entry.owned && entry.owned !== plan.lineKey)) continue;
      const { alloc } = entry;
      const rect = alloc.leftovers[entry.index];
      if (cutTargetMismatch(line.input.target, { key: alloc.key, row: alloc.row, region: alloc.region }, line.input.options)) continue;
      const tw = line.w2 > 0 ? line.w2 : (Math.abs(rect.w - alloc.sourceWidth) < EPS ? rect.w : 0);
      const tl = line.l2;
      if (!(tw > 0) || tw > rect.w + EPS || tl > rect.l + EPS) continue;
      const per = Math.floor(rect.w / tw + EPS) * Math.floor(rect.l / tl + EPS);
      if (per < 1) continue;
      const take = Math.min(plan.missing, per * entry.left);
      const sheets = Math.ceil(take / per);
      const used = Math.max(1, Math.min(alloc.piecesPerSheet, Math.ceil(alloc.allocated / alloc.sheets)));
      alloc.cutPieces = used;
      alloc.shared.push({ lineKey: plan.lineKey, rect: entry.index, piecesPerSheet: Math.min(per, take), pieces: take, sheets, tw, tl });
      alloc.wasteM2 = Math.max(0, round3(alloc.wasteM2 - take * tw * tl));
      entry.left -= sheets;
      entry.owned = plan.lineKey;
      plan.reuse.push({ fromLineKey: entry.hostLine, fromKey: alloc.key, row: alloc.row, pieces: take, sheets, tw, tl });
      plan.covered += take;
      plan.missing -= take;
    }
  }
}

export function planAllCutSources(
  lines: BatchLineInput[], candidates: CutSourceCandidate[], reservedInitial: Map<string, number> = new Map(),
  options: { shareLeftover?: boolean } = {}
): BatchPlan {
  const reserved = new Map(reservedInitial);
  const motherCache = new Map<string, ReturnType<typeof cutStockMother>>();
  const motherOf = (cand: CutSourceCandidate) => {
    if (!motherCache.has(cand.key)) motherCache.set(cand.key, cutStockMother(cand.row));
    return motherCache.get(cand.key)!;
  };

  const prepared: Prepared[] = lines.map((input, index) => {
    const w2 = parseMeterInput(input.target.width) || 0;
    const l2 = parseMeterInput(input.target.length) || 0;
    const needed = input.target.quantity > 0 ? Math.ceil(input.target.quantity - 1e-9) : 0;
    const tiers = new Map<CutTier, CutSourceCandidate[]>();
    let eligible = 0;
    if (l2 > 0 && needed > 0 && input.target.originCode.trim()) {
      for (const cand of candidates) {
        if (cutTargetMismatch(input.target, cand, input.options)) continue;
        const mother = motherOf(cand);
        if (!mother || !(mother.kg1 > 0) || !(mother.a1 > 0) || !(mother.l1 > 0)) continue;
        // Khổ đích trống = giữ khổ nguồn → chỉ cắt mét dài.
        const tier = classifyCutTier(mother.a1 / mother.l1, mother.l1, w2 || mother.a1 / mother.l1, l2);
        if (!tier) continue;
        if (!tiers.has(tier)) tiers.set(tier, []);
        tiers.get(tier)!.push(cand);
        eligible++;
      }
    }
    return { input, index, w2, l2, needed, tiers, eligible };
  });

  // Dòng khó trước: ít ứng viên, rồi diện tích đích lớn.
  const order = [...prepared].sort((a, b) =>
    a.eligible - b.eligible || b.w2 * b.l2 - a.w2 * a.l2 || a.index - b.index);

  const results = new Map<string, BatchLinePlan>();
  for (const line of order) {
    const allocations: BatchAllocation[] = [];
    let remaining = line.needed;
    const invalid = !(line.l2 > 0 && line.needed > 0 && line.input.target.originCode.trim());
    if (!invalid) {
      for (const tier of CUT_TIER_ORDER) {
        if (remaining <= 0) break;
        const pool = line.tiers.get(tier);
        if (!pool?.length) continue;
        // Có khổ đích: một lượt cho cả nhóm. Khổ trống: tách theo khổ nguồn, chọn khổ ít thừa nhất.
        const groups: Array<{ width: number; pool: CutSourceCandidate[] }> = line.w2 > 0
          ? [{ width: line.w2, pool }]
          : [...pool.reduce((map, cand) => {
              const mother = motherOf(cand)!;
              const width = round3(mother.a1 / mother.l1);
              map.set(width, [...(map.get(width) || []), cand]);
              return map;
            }, new Map<number, CutSourceCandidate[]>())].map(([width, items]) => ({ width, pool: items }));
        while (remaining > 0 && groups.length) {
          let best: { plan: ReturnType<typeof planCutSources>; width: number; area: number } | null = null;
          for (const group of groups) {
            const plan = planCutSources(
              { ...line.input.target, width: String(group.width), quantity: remaining }, group.pool,
              { ...line.input.options, reserved }
            );
            if (!plan.covered) continue;
            const area = plan.allocations.reduce((sum, a) => sum + a.sheets * a.mother.a1, 0);
            let better: boolean;
            if (!best) better = true;
            else if ((plan.missing === 0) !== (best.plan.missing === 0)) better = plan.missing === 0;
            else better = plan.missing === 0 ? area < best.area : plan.covered > best.plan.covered;
            if (better) best = { plan, width: group.width, area };
          }
          if (!best) break;
          for (const alloc of best.plan.allocations) {
            if (!(alloc.sheets > 0)) continue;
            reserved.set(alloc.key, (reserved.get(alloc.key) || 0) + alloc.sheets);
            allocations.push({
              ...alloc, tier, cutPieces: alloc.piecesPerSheet, leftovers: [], shared: [],
              sourceWidth: round3(alloc.mother.a1 / alloc.mother.l1), sourceLength: alloc.mother.l1,
              targetWidth: best.width, targetLength: line.l2
            });
            remaining -= alloc.allocated;
          }
          if (line.w2 > 0) break;
        }
      }
    }
    const covered = line.needed - Math.max(0, remaining);
    results.set(line.input.lineKey, {
      lineKey: line.input.lineKey, needed: line.needed, covered, missing: Math.max(0, remaining), allocations, invalid, reuse: []
    });
  }

  if (options.shareLeftover !== false) reuseLeftovers(order, results);

  const ordered = lines.map(line => results.get(line.lineKey)!);
  const all = ordered.flatMap(line => line.allocations);
  return {
    lines: ordered,
    sheets: all.reduce((sum, a) => sum + a.sheets, 0),
    wasteM2: round3(all.reduce((sum, a) => sum + a.wasteM2, 0)),
    doneLines: ordered.filter(line => !line.invalid && line.missing === 0).length,
    shortLines: ordered.filter(line => line.invalid || line.missing > 0).length
  };
}
