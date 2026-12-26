/** Dòng "Tồn trên phễu giao ca": bốn ô nhập tay (kg), không tự tính, không cộng vào Giao ca. */
export type TonPheu = { dau: string; kho: string; sd: string; cuoi: string };
export const TON_PHEU_TRONG: TonPheu = { dau: '', kho: '', sd: '', cuoi: '' };

/** Khóa lưu trên mục `lan_coi` của `coi_tron_mau`. `ton_pheu` (tồn cuối) có từ trước, giữ nguyên tên. */
const KHOA_PHEU = { dau: 'ton_pheu_dau', kho: 'ton_pheu_kho', sd: 'ton_pheu_sd', cuoi: 'ton_pheu' } as const;
const O_PHEU = Object.keys(KHOA_PHEU) as (keyof TonPheu)[];

/** null = sổ không có dòng này. */
export function docTonPheu(coiTronMau: unknown): TonPheu | null {
  if (!Array.isArray(coiTronMau)) return null;
  const muc = coiTronMau.find(entry => entry?.loai === 'lan_coi');
  const pheu = { ...TON_PHEU_TRONG };
  for (const o of O_PHEU) pheu[o] = String(muc?.[KHOA_PHEU[o]] ?? '').trim();
  return O_PHEU.some(o => pheu[o]) ? pheu : null;
}

/** Các khóa để lưu, bỏ ô trống. */
export function luuTonPheu(pheu: TonPheu | null): Record<string, string> {
  return Object.fromEntries(O_PHEU.filter(o => pheu?.[o].trim()).map(o => [KHOA_PHEU[o], pheu![o].trim()]));
}

/** Chữ trên phiếu giao ca: `120 kg (Tồn đầu ca 10 kg, Lấy kho 5 kg)`. */
export function chuTonPheu(pheu: TonPheu | null): string {
  if (!pheu) return '';
  const phu = ([['Tồn đầu ca', pheu.dau], ['Lấy kho', pheu.kho], ['Tổng SD', pheu.sd]] as const)
    .filter(([, kg]) => kg)
    .map(([ten, kg]) => `${ten} ${kg} kg`)
    .join(', ');
  return [pheu.cuoi ? `${pheu.cuoi} kg` : '', phu ? `(${phu})` : ''].filter(Boolean).join(' ');
}

/** Vị trí (0 = Lần 1) của các lần tẩy lồng, đọc từ mục `lan_coi` trong `coi_tron_mau`. */
export function lanTayLongIndexes(coiTronMau: unknown): number[] {
  if (!Array.isArray(coiTronMau)) return [];
  const found = new Set<number>();
  for (const entry of coiTronMau) {
    if (!entry || entry.loai !== 'lan_coi' || !Array.isArray(entry.items)) continue;
    for (const item of entry.items) {
      const lan = Number(item?.lan);
      if (item?.tay_long === true && Number.isInteger(lan) && lan >= 1) found.add(lan - 1);
    }
  }
  return [...found].sort((a, b) => a - b);
}
