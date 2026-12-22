/** Dòng xuất vượt tồn: nền đỏ, viền đỏ, dùng chung cho mọi màn hình xuất NVL. */
export const OVER_STOCK_ROW_CLASS = 'relative z-10 rounded-md !bg-red-100 ring-2 ring-inset ring-red-600';
export const OVER_STOCK_INPUT_CLASS = '!border-red-600 !bg-red-200 !text-red-900';

export type OverStock = { stock: number; total: number };

/**
 * Các dòng chung một nguồn tồn được cộng lại rồi mới so với tồn (server cũng kiểm tra theo tổng).
 * `stock` null/undefined = chưa biết tồn, không báo.
 */
export function findOverStock(
  lines: Array<{ key: string; group: string; qty: number }>,
  stockOf: (group: string) => number | null | undefined
): Map<string, OverStock> {
  const totals = new Map<string, number>();
  for (const line of lines) {
    if (line.group && line.qty > 0) totals.set(line.group, (totals.get(line.group) || 0) + line.qty);
  }
  const over = new Map<string, OverStock>();
  for (const line of lines) {
    if (!line.group || !(line.qty > 0)) continue;
    const stock = stockOf(line.group);
    const total = totals.get(line.group) || 0;
    if (stock === null || stock === undefined || !Number.isFinite(stock) || total <= stock + 1e-9) continue;
    over.set(line.key, { stock, total: Math.round(total * 1000) / 1000 });
  }
  return over;
}
