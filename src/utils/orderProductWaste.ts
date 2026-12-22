import { parseLocalizedNumber } from '../utils';

/** Tỷ lệ hao hụt hợp lệ (0–100%); trống/sai trả null để không nhầm thành 0%. */
export function parseWastePercent(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const parsed = parseLocalizedNumber(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 100 ? parsed : null;
}

type CatalogWasteRow = { id?: unknown; ty_le_hao_hut?: unknown };

function wasteByProductId(rows: unknown, idKey: 'id' | 'san_pham_id'): Map<string, number> {
  let list = rows;
  if (typeof list === 'string') {
    try {
      list = JSON.parse(list);
    } catch {
      list = [];
    }
  }
  const map = new Map<string, number>();
  for (const row of Array.isArray(list) ? list : []) {
    if (!row || typeof row !== 'object') continue;
    const record = row as Record<string, unknown>;
    const id = String(record[idKey] ?? '').trim();
    const waste = parseWastePercent(record.ty_le_hao_hut);
    if (id && waste !== null) map.set(id, waste);
  }
  return map;
}

/**
 * Ghi `ty_le_hao_hut` lên từng dòng đơn hàng / lệnh SX theo đúng san_pham_id.
 * Ưu tiên danh mục hiện tại; SP không còn trong danh mục thì giữ tỷ lệ đã lưu trước đó.
 * Không có nguồn nào thì bỏ trống (không ghi 0%).
 */
export function attachOrderProductWaste<T extends { san_pham_id?: string }>(
  products: T[],
  catalogRows: CatalogWasteRow[],
  previousProducts?: unknown
): Array<T & { ty_le_hao_hut?: number }> {
  const catalog = wasteByProductId(catalogRows, 'id');
  const previous = wasteByProductId(previousProducts, 'san_pham_id');
  return products.map(product => {
    const id = String(product.san_pham_id ?? '').trim();
    const waste = id ? catalog.get(id) ?? previous.get(id) : undefined;
    return waste === undefined ? product : { ...product, ty_le_hao_hut: waste };
  });
}
