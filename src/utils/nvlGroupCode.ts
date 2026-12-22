/**
 * Mã tổng NVL (kho_nvl.ma_nhom) để hiển thị; ma_npl là mã con, chỉ dùng làm khóa nội bộ.
 * Không bao giờ trả về mã con của danh mục: thiếu mã tổng thì trả NVL_NO_GROUP_LABEL, không xác định được thì trả ''.
 */
export type NvlGroupCodeOf = (materialId: unknown, code: unknown, productionName?: unknown) => string;

/** Có trong danh mục nhưng chưa khai mã tổng: báo rõ thay vì hiện mã con. */
export const NVL_NO_GROUP_LABEL = 'Chưa có mã tổng';

type CatalogRow = { id: string; code: string; name: string; group: string };

const text = (v: unknown) => String(v ?? '').trim();
const norm = (v: unknown) => text(v).replace(/\s+/g, ' ').toLocaleLowerCase('vi');

export function buildNvlGroupCodeOf(records: Array<Record<string, unknown>>): NvlGroupCodeOf {
  const byId = new Map<string, CatalogRow>();
  const byCode = new Map<string, CatalogRow[]>();
  for (const record of records) {
    const row = {
      id: text(record.id),
      code: norm(record.ma_npl),
      name: norm(record.ten_nvl_sx),
      group: text(record.ma_nhom) || NVL_NO_GROUP_LABEL
    };
    if (row.id) byId.set(row.id, row);
    if (row.code) byCode.set(row.code, [...(byCode.get(row.code) ?? []), row]);
  }

  return (materialId, code, productionName) => {
    const exact = byId.get(text(materialId));
    if (exact) return exact.group;
    const sameCode = byCode.get(norm(code));
    // Không phải mã con trong danh mục (đã là mã tổng, hoặc mã thành phẩm): giữ nguyên.
    if (!sameCode) return text(code);
    const name = norm(productionName);
    const sameName = name ? sameCode.filter(row => row.name === name) : [];
    const groups = new Set((sameName.length ? sameName : sameCode).map(row => row.group));
    return groups.size === 1 ? [...groups][0] : '';
  };
}
