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
