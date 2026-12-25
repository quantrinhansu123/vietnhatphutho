/** Sắp các lần nhập theo ngày rồi số phiếu. */
export type LotLike = { ma_phieu?: string; ngay_phieu?: string };

export function sortLotsFifo<T extends LotLike>(lots: T[]): T[] {
  return [...lots].sort((a, b) =>
    String(a.ngay_phieu || '').localeCompare(String(b.ngay_phieu || '')) ||
    String(a.ma_phieu || '').localeCompare(String(b.ma_phieu || ''))
  );
}
