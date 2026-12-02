import { catLeConQty, type CatLeSanPhamLine } from './logic';

export const CAT_LE_STOCK_KINDS = ['nguon', 'cat_1', 'cat_du', 'cat_2', 'cat_3'] as const;
export const CAT_LE_IMPORT_KINDS = ['cat_1', 'cat_du', 'cat_2', 'cat_3'] as const;
export type CatLeStockKind = typeof CAT_LE_STOCK_KINDS[number];
export type CatLeStockActions = Record<string, { ma_phieu: string; kho: string; nguoi_lap?: string | null; at?: string }>;
export type CatLePendingStockItem = { index: number; kind: CatLeStockKind; line: CatLeSanPhamLine; key: string };
export const catLeStockKey = (index: number, kind: CatLeStockKind) => `${index}:${kind}`;
export const catLePiece = (line: CatLeSanPhamLine, kind: CatLeStockKind) =>
  kind === 'nguon' ? line.san_pham_nguon : kind === 'cat_du' ?
    (catLeStockQty(line, kind) > 0 ? line.san_pham_cat_1 : null) : line[`san_pham_${kind}`];

export function catLeStockQty(line: CatLeSanPhamLine, kind: CatLeStockKind): number {
  const total = catLeConQty(line);
  const requested = Number(line.sl_can);
  const cut = requested > 0 ? Math.min(requested, total) : total;
  return kind === 'cat_1' ? cut : kind === 'cat_du' ? Math.round((total - cut) * 1000) / 1000 :
    Number(line.san_pham_nguon.so_luong);
}

export function pendingCatLeStock(
  lines: CatLeSanPhamLine[],
  actions: CatLeStockActions,
  selected?: { index: number; kind: CatLeStockKind }
) {
  if (selected && (!Number.isInteger(selected.index) || !lines[selected.index] || !CAT_LE_STOCK_KINDS.includes(selected.kind))) {
    throw new Error('Dòng sản phẩm không hợp lệ.');
  }
  const pending: Array<{ index: number; kind: CatLeStockKind; line: CatLeSanPhamLine; key: string }> = [];
  lines.forEach((line, index) => {
    for (const kind of CAT_LE_STOCK_KINDS) {
      if (selected && (selected.index !== index || selected.kind !== kind)) continue;
      if (!catLePiece(line, kind)) {
        if (selected) throw new Error('Dòng này không có sản phẩm để ghi kho.');
        continue;
      }
      const key = catLeStockKey(index, kind);
      if (!actions[key]) pending.push({ index, kind, line, key });
    }
  });
  for (const item of pending) {
    if (item.kind !== 'nguon' && !actions[catLeStockKey(item.index, 'nguon')] &&
      !pending.some(p => p.index === item.index && p.kind === 'nguon')) {
      throw new Error('Phải xuất kho sản phẩm nguồn trước khi nhập sản phẩm cắt/phần còn lại.');
    }
  }
  return pending.sort((a, b) => Number(b.kind === 'nguon') - Number(a.kind === 'nguon'));
}

/** Danh sách dòng nguồn chưa xuất kho. */
export function pendingCatLeExports(
  lines: CatLeSanPhamLine[],
  actions: CatLeStockActions
): CatLePendingStockItem[] {
  const pending: CatLePendingStockItem[] = [];
  lines.forEach((line, index) => {
    if (!catLePiece(line, 'nguon')) return;
    const key = catLeStockKey(index, 'nguon');
    if (!actions[key]) pending.push({ index, kind: 'nguon', line, key });
  });
  return pending;
}

/** Danh sách sản phẩm sau cắt chưa nhập kho. */
export function pendingCatLeImports(
  lines: CatLeSanPhamLine[],
  actions: CatLeStockActions
): CatLePendingStockItem[] {
  const pending: CatLePendingStockItem[] = [];
  lines.forEach((line, index) => {
    for (const kind of CAT_LE_IMPORT_KINDS) {
      if (!catLePiece(line, kind)) continue;
      const key = catLeStockKey(index, kind);
      if (!actions[key]) pending.push({ index, kind, line, key });
    }
  });
  return pending;
}

/**
 * Chuẩn hóa bản đồ kho đích cho từng dòng nhập kho, hỗ trợ bắt buộc chọn kho rõ ràng
 * khi duyệt 2 bước hoặc rơi về kho mặc định khi gọi hoàn thành tương thích cũ.
 */
export function resolveImportWarehouseMap(
  pending: CatLePendingStockItem[],
  khoByKey: Record<string, string> | undefined,
  defaultKhoFor: (item: CatLePendingStockItem) => string,
  requireExplicit: boolean
): { resolvedByKey: Record<string, string>; explicitWarehouses: string[] } {
  const resolvedByKey: Record<string, string> = {};
  const explicitSet = new Set<string>();
  for (const item of pending) {
    if (item.kind === 'nguon') continue;
    const picked = String(khoByKey?.[item.key] || '').trim();
    if (!picked) {
      if (requireExplicit) {
        throw new Error('Hãy chọn kho đích cho tất cả sản phẩm nhập kho.');
      }
      resolvedByKey[item.key] = defaultKhoFor(item);
    } else {
      resolvedByKey[item.key] = picked;
      explicitSet.add(picked);
    }
  }
  return { resolvedByKey, explicitWarehouses: Array.from(explicitSet) };
}
