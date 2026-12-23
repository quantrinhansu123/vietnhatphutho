import { parseSlipNumber } from './parseSlipNumber';

type TonRow = {
  material_id: string;
  ma_nvl: string;
  lay_trong_kho: string;
  ton_dau_ca: string;
  ton_dau_tu_dong: boolean;
  /** Tồn đầu ca do nút Đồng bộ ghi: 'dien' = điền vào dòng có sẵn, 'them' = dòng do Đồng bộ thêm. */
  dong_bo?: 'dien' | 'them';
};

export type TonCaTruoc<T> = { keys: string[]; kg: number; taoDong: () => T };

const khoa = (row: { material_id: string; ma_nvl: string }) => (row.material_id || row.ma_nvl).toLowerCase();

/**
 * Đưa tồn cuối của ca đã chọn vào Tồn đầu ca.
 * NVL còn tồn mà phiếu chưa có thì thêm dòng. Số của lần đồng bộ trước không còn ở ca mới chọn thì bỏ đi;
 * số gõ tay (ton_dau_tu_dong = false) ở NVL ca trước không có thì giữ.
 */
export function dongBoTon<T extends TonRow>(
  rows: T[],
  ton: TonCaTruoc<T>[],
  format: (kg: number) => string,
  coSuDung: (row: T) => boolean
): { rows: T[]; them: T[] } {
  const kgTheoKhoa = new Map<string, number>();
  for (const dong of ton) for (const key of dong.keys) if (key) kgTheoKhoa.set(key, dong.kg);

  const next: T[] = [];
  for (const row of rows) {
    const kg = kgTheoKhoa.get(khoa(row));
    if (kg !== undefined) {
      next.push({ ...row, ton_dau_ca: format(kg), ton_dau_tu_dong: true, dong_bo: row.dong_bo || 'dien' });
      continue;
    }
    if (!row.dong_bo || !row.ton_dau_tu_dong) {
      next.push(row);
      continue;
    }
    if (row.dong_bo === 'them' && !parseSlipNumber(row.lay_trong_kho) && !coSuDung(row)) continue;
    next.push({ ...row, ton_dau_ca: '' });
  }

  const daCo = new Set(next.map(khoa));
  const them: T[] = [];
  for (const dong of ton) {
    if (!dong.kg || dong.keys.length === 0 || dong.keys.some(key => daCo.has(key))) continue;
    const row = { ...dong.taoDong(), ton_dau_ca: format(dong.kg), ton_dau_tu_dong: true, dong_bo: 'them' as const };
    them.push(row);
    dong.keys.forEach(key => daCo.add(key));
  }
  return { rows: [...next, ...them], them };
}
