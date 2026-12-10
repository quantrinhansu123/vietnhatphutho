import { parseMeterInput, suggestCatLePlan, type CatLeMother } from './logic';
import { CUT_TIER_ORDER, classifyCutTier, type BatchLineInput, type BatchPlan, type CutTier } from './batchSourcePlan';
import { cutTargetMismatch, type CutSourceCandidate } from './sourcePlan';
import { cutStockMother, type CutStockRow } from './stockSuggestions';

/**
 * Xếp NHIỀU mã đích lên ÍT tấm nguồn nhất (thuần, không ghi kho).
 * Tấm: khổ (W) × dài (L). Miếng đích: khổ × dài, giữ nguyên chiều (không xoay).
 * Mỗi miếng thử đặt vào phần trống của tấm đã mở trước (vừa khít nhất); không còn chỗ mới mở tấm mới theo
 * thứ tự nhóm: y hệt → cùng khổ (cắt dài) → hạ khổ → cả hai, rồi phần thừa dùng lại, rồi tấm nhỏ nhất đủ dùng.
 * Khổ đích trống = giữ khổ nguồn (miếng chiếm trọn khổ tấm).
 */
export interface PackPiece { lineKey: string; x: number; y: number; l: number; w: number }

export interface PackGroup {
  /** Khóa dòng tồn của tấm nguồn. */
  key: string;
  row: CutStockRow;
  region?: string;
  mother: CatLeMother;
  /** Khổ và dài tấm nguồn (m). */
  width: number;
  length: number;
  /** Số tấm giống hệt nhau (cùng cách cắt). */
  count: number;
  /** Cách cắt của 1 tấm: x chạy theo dài, y chạy theo khổ. */
  pieces: PackPiece[];
  /** Số miếng mỗi dòng đích trên 1 tấm. */
  perLine: Record<string, number>;
  wasteM2PerSheet: number;
  tier: CutTier;
  /** Ngày nhập (YYYY-MM-DD) của lô cũ nhất còn tồn; trống = chưa rõ. */
  ngayNhapCu: string;
}

export interface PackLineStatus { lineKey: string; needed: number; covered: number; missing: number; invalid: boolean }

export interface PackPlan {
  groups: PackGroup[];
  lines: PackLineStatus[];
  sheets: number;
  wasteM2: number;
}

interface Rect { x: number; y: number; l: number; w: number }
interface OpenSheet { cand: CutSourceCandidate; mother: CatLeMother; width: number; length: number; tier: CutTier; free: Rect[]; pieces: PackPiece[] }
interface Viable { cand: CutSourceCandidate; mother: CatLeMother; tier: CutTier; width: number; length: number }

const EPS = 1e-6;
const MAX_PIECES = 5000;
/** Ngày nhập → số (YYYYMMDD) để so sánh; chưa rõ coi là cũ nhất (dùng trước). */
const dateRank = (row: CutStockRow) => {
  const digits = String(row.ngay_nhap_cu ?? '').slice(0, 10).replace(/[^0-9]/g, '');
  return digits.length === 8 ? Number(digits) : 0;
};
const round3 = (value: number) => Math.round((value + Math.sign(value) * 1e-12) * 1000) / 1000;

export function packCutSheets(
  lines: BatchLineInput[], candidates: CutSourceCandidate[], reserved: Map<string, number> = new Map()
): PackPlan {
  const available = new Map<string, number>();
  for (const cand of candidates) {
    if (available.has(cand.key)) continue;
    const stock = Number(cand.row.ton_cuoi?.sl);
    available.set(cand.key, Number.isFinite(stock) ? Math.max(0, Math.floor(stock - (reserved.get(cand.key) || 0) + EPS)) : 0);
  }
  const motherCache = new Map<string, CatLeMother | null>();
  const motherOf = (cand: CutSourceCandidate) => {
    if (!motherCache.has(cand.key)) motherCache.set(cand.key, cutStockMother(cand.row));
    return motherCache.get(cand.key)!;
  };

  const status = new Map<string, PackLineStatus>();
  const viableByLine = new Map<string, Viable[]>();
  const wanted: Array<{ lineKey: string; tw: number; tl: number; order: number }> = [];

  lines.forEach((line, order) => {
    const tw = parseMeterInput(line.target.width) || 0;
    const tl = parseMeterInput(line.target.length) || 0;
    const needed = line.target.quantity > 0 ? Math.ceil(line.target.quantity - 1e-9) : 0;
    const invalid = !(tl > 0 && needed > 0 && line.target.originCode.trim());
    status.set(line.lineKey, { lineKey: line.lineKey, needed, covered: 0, missing: needed, invalid });
    if (invalid) return;
    const viable: Viable[] = [];
    for (const cand of candidates) {
      if (!available.get(cand.key)) continue;
      if (cutTargetMismatch(line.target, cand, line.options)) continue;
      if (!String(cand.row.ten_kho || '').trim() && !line.options?.allowUnassigned) continue;
      const mother = motherOf(cand);
      if (!mother || !(mother.kg1 > 0) || !(mother.a1 > 0) || !(mother.l1 > 0)) continue;
      const width = mother.a1 / mother.l1;
      const tier = classifyCutTier(width, mother.l1, tw || width, tl);
      if (!tier) continue;
      try {
        suggestCatLePlan(mother, { w2: tw || width, l2: tl, desiredConQty: 1, doLiMoi: line.target.doLi || null, allowIdentical: true });
      } catch { continue; }
      viable.push({ cand, mother, tier, width: round3(width), length: mother.l1 });
    }
    // Cắt mét dài (cùng khổ) trước, không đủ mới hạ khổ; cùng nhóm: cuộn nhập kho cũ trước, rồi tấm lẻ / phần thừa và tấm nhỏ trước, tấm nguyên sau.
    viable.sort((a, b) =>
      CUT_TIER_ORDER.indexOf(a.tier) - CUT_TIER_ORDER.indexOf(b.tier)
      || dateRank(a.cand.row) - dateRank(b.cand.row)
      || Number(b.cand.row.is_remnant === true) - Number(a.cand.row.is_remnant === true)
      || a.mother.a1 - b.mother.a1 || a.cand.key.localeCompare(b.cand.key, 'vi'));
    viableByLine.set(line.lineKey, viable);
    for (let i = 0; i < Math.min(needed, MAX_PIECES); i++) wanted.push({ lineKey: line.lineKey, tw, tl, order });
  });

  // Miếng lớn trước (first-fit decreasing).
  wanted.sort((a, b) => b.tl * (b.tw || 1) - a.tl * (a.tw || 1) || b.tl - a.tl || a.order - b.order);

  const viableKeys = new Map<string, Set<string>>();
  for (const [lineKey, list] of viableByLine) viableKeys.set(lineKey, new Set(list.map(v => v.cand.key)));

  const place = (sheet: OpenSheet, rect: Rect, lineKey: string, pw: number, pl: number) => {
    sheet.pieces.push({ lineKey, x: rect.x, y: rect.y, l: pl, w: pw });
    const rest: Rect[] = (rect.l - pl) < (rect.w - pw)
      ? [{ x: rect.x + pl, y: rect.y, l: rect.l - pl, w: pw }, { x: rect.x, y: rect.y + pw, l: rect.l, w: rect.w - pw }]
      : [{ x: rect.x + pl, y: rect.y, l: rect.l - pl, w: rect.w }, { x: rect.x, y: rect.y + pw, l: pl, w: rect.w - pw }];
    sheet.free.splice(sheet.free.indexOf(rect), 1, ...rest.filter(r => r.l > EPS && r.w > EPS));
  };
  type Want = (typeof wanted)[number];
  /** Chỗ trống vừa khít nhất của một tấm cho miếng `piece`. */
  const bestRect = (sheet: OpenSheet, piece: Want): { rect: Rect; pw: number; score: number } | null => {
    const pw = piece.tw > 0 ? piece.tw : sheet.width;
    let best: { rect: Rect; pw: number; score: number } | null = null;
    for (const rect of sheet.free) {
      if (rect.l + EPS < piece.tl || rect.w + EPS < pw) continue;
      if (!(piece.tw > 0) && rect.w < sheet.width - EPS) continue;
      const score = rect.l * rect.w - piece.tl * pw;
      if (!best || score < best.score - 1e-9) best = { rect, pw, score };
    }
    return best;
  };
  const newSheet = (v: Viable): OpenSheet => ({
    cand: v.cand, mother: v.mother, width: v.width, length: v.length, tier: v.tier,
    free: [{ x: 0, y: 0, l: v.length, w: v.width }], pieces: []
  });

  /**
   * Chiến lược mở tấm mới:
   *  - small: tấm nhỏ nhất đủ cho miếng hiện tại (theo nhóm cắt dài → hạ khổ).
   *  - fill: tấm cho đặt được NHIỀU diện tích miếng còn lại nhất (gộp nhiều mã lên 1 tấm to).
   */
  const run = (strategy: 'small' | 'fill') => {
    const stock = new Map(available);
    const open: OpenSheet[] = [];
    wanted.forEach((piece, index) => {
      const keys = viableKeys.get(piece.lineKey)!;
      let best: { sheet: OpenSheet; rect: Rect; pw: number; score: number } | null = null;
      for (const sheet of open) {
        if (!keys.has(sheet.cand.key)) continue;
        const found = bestRect(sheet, piece);
        if (found && (!best || found.score < best.score - 1e-9)) best = { sheet, ...found };
      }
      if (best) { place(best.sheet, best.rect, piece.lineKey, best.pw, piece.tl); return; }
      let options = viableByLine.get(piece.lineKey)!.filter(v => (stock.get(v.cand.key) || 0) > 0);
      if (!options.length) return;
      // Chỉ xét nhóm cắt tốt nhất còn tồn: hết tấm cắt dài mới tới hạ khổ, rồi cắt cả hai.
      const bestTier = Math.min(...options.map(v => CUT_TIER_ORDER.indexOf(v.tier)));
      options = options.filter(v => CUT_TIER_ORDER.indexOf(v.tier) === bestTier);
      // Cùng nhóm: dùng lô nhập kho cũ nhất còn tồn trước (FIFO).
      const oldest = Math.min(...options.map(v => dateRank(v.cand.row)));
      options = options.filter(v => dateRank(v.cand.row) === oldest);
      let next = options[0];
      if (strategy === 'fill' && options.length > 1) {
        let bestScore: [number, number] | null = null;
        for (const v of options) {
          const trial = newSheet(v);
          let placed = 0;
          for (let j = index; j < wanted.length; j++) {
            const other = wanted[j];
            if (!viableKeys.get(other.lineKey)!.has(v.cand.key)) continue;
            const found = bestRect(trial, other);
            if (!found) continue;
            place(trial, found.rect, other.lineKey, found.pw, other.tl);
            placed += other.tl * found.pw;
          }
          const score: [number, number] = [placed, placed / (v.width * v.length)];
          if (!bestScore || score[0] > bestScore[0] + 1e-9 || (Math.abs(score[0] - bestScore[0]) <= 1e-9 && score[1] > bestScore[1] + 1e-9)) {
            bestScore = score; next = v;
          }
        }
      }
      stock.set(next.cand.key, (stock.get(next.cand.key) || 0) - 1);
      const sheet = newSheet(next);
      open.push(sheet);
      place(sheet, sheet.free[0], piece.lineKey, piece.tw > 0 ? piece.tw : next.width, piece.tl);
    });
    const placed = open.reduce((sum, sheet) => sum + sheet.pieces.length, 0);
    return {
      open, missing: wanted.length - placed, sheets: open.length,
      area: open.reduce((sum, sheet) => sum + sheet.width * sheet.length, 0),
      /** Chỉ tính tấm phải hạ khổ (1) hoặc cắt cả hai (2); y hệt và cắt dài là 0. */
      /** Ngày nhập trung bình của các tấm dùng (nhỏ = cũ). */
      ageCost: open.length ? open.reduce((sum, sheet) => sum + dateRank(sheet.cand.row), 0) / open.length : 0,
      tierCost: open.reduce((sum, sheet) => sum + Math.max(0, CUT_TIER_ORDER.indexOf(sheet.tier) - 1), 0),
      /** Diện tích tấm nguyên (không phải phần thừa) phải xuất. */
      wholeArea: open.reduce((sum, sheet) => sum + (sheet.cand.row.is_remnant === true ? 0 : sheet.width * sheet.length), 0)
    };
  };
  // Chọn phương án ít thiếu nhất, rồi ít phải hạ khổ nhất (ưu tiên cắt mét dài), rồi dùng cuộn nhập cũ, rồi ít tấm nguyên nhất (phần thừa / tấm lẻ trước), rồi ít diện tích tấm
  // nhất (tấm nhỏ trước, tấm to sau), cuối cùng mới tới ít tấm hơn.
  const candidatesRun = [run('small'), run('fill')];
  const chosen = candidatesRun.reduce((a, b) =>
    b.missing !== a.missing ? (b.missing < a.missing ? b : a)
      : b.tierCost !== a.tierCost ? (b.tierCost < a.tierCost ? b : a)
      : b.ageCost !== a.ageCost ? (b.ageCost < a.ageCost ? b : a)
      : Math.abs(b.wholeArea - a.wholeArea) > 1e-6 ? (b.wholeArea < a.wholeArea ? b : a)
        : Math.abs(b.area - a.area) > 1e-6 ? (b.area < a.area ? b : a)
          : (b.sheets < a.sheets ? b : a));
  const open = chosen.open;

  // Gộp các tấm giống hệt nhau.
  const groups = new Map<string, PackGroup>();
  for (const sheet of open) {
    const pieces = [...sheet.pieces].sort((a, b) => a.y - b.y || a.x - b.x);
    const signature = `${sheet.cand.key}|${pieces.map(p => `${p.lineKey}@${round3(p.x)},${round3(p.y)},${round3(p.l)},${round3(p.w)}`).join(';')}`;
    const found = groups.get(signature);
    if (found) { found.count++; continue; }
    const perLine: Record<string, number> = {};
    for (const p of pieces) perLine[p.lineKey] = (perLine[p.lineKey] || 0) + 1;
    groups.set(signature, {
      key: sheet.cand.key, row: sheet.cand.row, region: sheet.cand.region, mother: sheet.mother,
      width: sheet.width, length: sheet.length, count: 1, pieces, perLine, tier: sheet.tier,
      ngayNhapCu: String(sheet.cand.row.ngay_nhap_cu ?? '').slice(0, 10),
      wasteM2PerSheet: round3(Math.max(0, sheet.width * sheet.length - pieces.reduce((sum, p) => sum + p.l * p.w, 0)))
    });
  }
  const list = [...groups.values()].sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, 'vi'));
  for (const group of list) {
    for (const [lineKey, n] of Object.entries(group.perLine)) {
      const item = status.get(lineKey)!;
      item.covered += n * group.count;
    }
  }
  for (const item of status.values()) item.missing = Math.max(0, item.needed - item.covered);
  return {
    groups: list,
    lines: lines.map(line => status.get(line.lineKey)!),
    sheets: list.reduce((sum, g) => sum + g.count, 0),
    wasteM2: round3(list.reduce((sum, g) => sum + g.wasteM2PerSheet * g.count, 0))
  };
}

/** Chuyển phương án "mỗi dòng một tấm" sang cùng cấu trúc để modal dùng chung. */
export function packPlanFromBatch(plan: BatchPlan): PackPlan {
  const groups: PackGroup[] = [];
  for (const line of plan.lines) {
    for (const alloc of line.allocations) {
      const cols = Math.max(1, Math.floor(alloc.sourceLength / alloc.targetLength + EPS));
      const pieces: PackPiece[] = [];
      for (let i = 0; i < alloc.piecesPerSheet; i++) {
        pieces.push({ lineKey: line.lineKey, x: (i % cols) * alloc.targetLength, y: Math.floor(i / cols) * alloc.targetWidth, l: alloc.targetLength, w: alloc.targetWidth });
      }
      groups.push({
        key: alloc.key, row: alloc.row, region: alloc.region, mother: alloc.mother,
        width: alloc.sourceWidth, length: alloc.sourceLength, count: alloc.sheets, pieces,
        perLine: { [line.lineKey]: alloc.piecesPerSheet }, tier: alloc.tier,
        ngayNhapCu: String(alloc.row.ngay_nhap_cu ?? '').slice(0, 10),
        wasteM2PerSheet: round3(Math.max(0, alloc.sourceWidth * alloc.sourceLength - alloc.piecesPerSheet * alloc.targetWidth * alloc.targetLength))
      });
    }
  }
  return {
    groups,
    lines: plan.lines.map(line => ({ lineKey: line.lineKey, needed: line.needed, covered: line.covered, missing: line.missing, invalid: line.invalid })),
    sheets: plan.sheets,
    wasteM2: plan.wasteM2
  };
}
