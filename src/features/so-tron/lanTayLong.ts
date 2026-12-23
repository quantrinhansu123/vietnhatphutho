/** Tồn ca trên phễu (kg, nhập tay), lưu ở `ton_pheu` của mục `lan_coi` trong `coi_tron_mau`. Không cộng vào Giao ca. */
export function docTonPheu(coiTronMau: unknown): string {
  if (!Array.isArray(coiTronMau)) return '';
  const muc = coiTronMau.find(entry => entry?.loai === 'lan_coi');
  return String(muc?.ton_pheu ?? '').trim();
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
