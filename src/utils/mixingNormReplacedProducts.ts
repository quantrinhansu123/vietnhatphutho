import type { MixingProductionOrderProductLine } from './mixingOrderAutofill';

export type ReplacedNormProduct = {
  /** Vị trí trong danh sách SP của block. */
  index: number;
  code: string;
  /** san_pham_id đang lưu trên phiếu, không còn dòng nào trên lệnh SX. */
  productId: string;
  /** Các san_pham_id cùng mã trên lệnh SX mà phiếu chưa chọn — ứng viên thay thế. */
  candidateIds: string[];
};

const normalizeCode = (value: string) => value.trim().toLocaleLowerCase('vi').replace(/\s+/g, '');

/**
 * Tìm SP đã lưu trên phiếu nhưng lệnh SX đã đổi sang SP khác (cùng mã, khác ID).
 * ID là định danh nên không tự thay: chỉ trả ứng viên để người dùng xác nhận.
 *
 * @param productIds ID gốc (đã bỏ khóa biến thể), song song với `codes`.
 * @param usedProductIds ID gốc của mọi SP đã chọn trong cùng phần của phiếu.
 */
export function findReplacedNormProducts(
  codes: string[],
  productIds: string[],
  orderLines: Pick<MixingProductionOrderProductLine, 'productId' | 'productCode'>[],
  usedProductIds: Iterable<string>
): ReplacedNormProduct[] {
  // Dòng lệnh cũ chưa gắn ID vẫn khớp theo mã, không coi là đã đổi SP.
  const codesWithoutId = new Set<string>();
  const idsByCode = new Map<string, Set<string>>();
  const orderIds = new Set<string>();
  for (const line of orderLines) {
    const code = normalizeCode(line.productCode || '');
    const id = String(line.productId || '').trim();
    if (!id) {
      codesWithoutId.add(code);
      continue;
    }
    orderIds.add(id);
    if (!idsByCode.has(code)) idsByCode.set(code, new Set());
    idsByCode.get(code)!.add(id);
  }
  if (orderLines.length === 0) return [];

  const used = new Set(usedProductIds);
  return codes.flatMap((code, index) => {
    const productId = String(productIds[index] || '').trim();
    const codeKey = normalizeCode(code);
    if (!productId || orderIds.has(productId) || codesWithoutId.has(codeKey)) return [];
    return [{
      index,
      code,
      productId,
      candidateIds: [...(idsByCode.get(codeKey) || [])].filter(id => !used.has(id))
    }];
  });
}
