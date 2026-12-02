import { motherFromNhapKhoRow, parseMeterInput, suggestCatLePlan, type CatLeMother } from './logic';
import type { CutTarget } from '../../utils/cutTarget';

export type CutStockRow = Record<string, unknown> & {
  ma_sp: string; ten_sp: string; ten_kho: string;
  ton_cuoi: { sl: number };
};
export type CutStockSuggestion = {
  key: string; row: CutStockRow; mother: CatLeMother;
  available: number; needed: number; capacity: number; missing: number;
  pieces: number; remnant: boolean; area: number;
};
const norm = (value: unknown) => String(value ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('vi');
export const cutStockKey = (row: Record<string, unknown>) => JSON.stringify([
  row.ten_kho, row.ma_sp, row.ten_sp,
  row.trong_luong_kg_mot_sp, row.so_m2_mot_sp, row.so_m_dai_mot_sp
].map(value => norm(value)));

export function cutStockMother(row: CutStockRow): CatLeMother | null {
  const mother = motherFromNhapKhoRow(row);
  if (!mother) return null;
  const width = parseMeterInput(row.do_day_m);
  const length = parseMeterInput(row.do_dai_m);
  if (!(mother.l1 > 0) && length) mother.l1 = length;
  if (!(mother.a1 > 0) && width && mother.l1 > 0) mother.a1 = width * mother.l1;
  // nhap_kho.ma_amis may contain the historical source code. Export the current
  // stock variant, and pass its explicit ma_sp_cu separately as the origin.
  mother.maAmis = row.ma_sp;
  return mother;
}

/** Confirmed policy: usable small remnants first, then the smallest sheet
 * sufficient for the whole order line. No inferred FIFO or code-prefix match. */
export function suggestCutStock(
  target: CutTarget, rows: CutStockRow[], reserved: Map<string, number> = new Map()
): CutStockSuggestion[] {
  const width = parseMeterInput(target.width);
  const length = parseMeterInput(target.length);
  if (!width || !length || !(target.quantity > 0) || !target.originCode.trim()) return [];
  const suggestions: CutStockSuggestion[] = [];
  for (const row of rows) {
    const origin = String(row.ma_sp_cu || row.ma_amis_cu || row.ma_sp || '').trim();
    if (norm(origin) !== norm(target.originCode)) continue;
    if (norm(row.don_vi) !== norm(target.unit)) continue;
    if (target.mang && norm(row.mang) !== norm(target.mang)) continue;
    if (target.hangPhe && norm(row.hang_phe) !== norm(target.hangPhe)) continue;
    const key = cutStockKey(row);
    const available = Math.max(0, Number(row.ton_cuoi?.sl) - (reserved.get(key) || 0));
    if (!(available > 0)) continue;
    const mother = cutStockMother(row);
    // Do not invent geometry or weights from the requested cut.
    if (!mother || !(mother.kg1 > 0) || !(mother.a1 > 0) || !(mother.l1 > 0)) continue;
    try {
      const plan = suggestCatLePlan(mother, {
        w2: width, l2: length, desiredConQty: target.quantity, doLiMoi: target.doLi || null,
        allowIdentical: true
      });
      const capacity = Math.floor(available) * plan.pieces;
      suggestions.push({
        key, row, mother, available, needed: plan.mothers, capacity,
        missing: Math.max(0, target.quantity - capacity), pieces: plan.pieces,
        remnant: row.is_remnant === true,
        area: mother.a1
      });
    } catch { /* Wrong dimensions / impossible cutting plan: not a candidate. */ }
  }
  return suggestions.sort((a, b) =>
    Number(a.missing > 0) - Number(b.missing > 0) ||
    Number(b.remnant) - Number(a.remnant) || a.area - b.area ||
    a.key.localeCompare(b.key, 'vi')
  );
}
