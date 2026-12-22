/** Dòng kho_nvl rút gọn: `ma_npl` = mã con (khóa), `ma_nhom` = mã tổng. */
export type NvlCatalogKeyRow = {
  id?: unknown;
  ma_npl?: unknown;
  ma_nhom?: unknown;
  ten_nvl_sx?: unknown;
  ten_kho?: unknown;
};

const text = (value: unknown) => String(value ?? '').trim();
const norm = (value: unknown) => text(value).normalize('NFC').replace(/\s+/g, ' ').toLocaleLowerCase('vi');

/**
 * Các dòng đang có mà `enteredCode` thực ra là mã tổng của chúng, cùng tên sản xuất và cùng kho.
 * Thêm mới với mã này sẽ thành dòng trùng (mã tổng bị ghi vào ô mã con).
 */
export function findRowsByGroupCode<T extends NvlCatalogKeyRow>(
  rows: T[],
  entry: { enteredCode: unknown; productionName: unknown; warehouse: unknown; ignoreId?: unknown },
  warehouseKey: (value: unknown) => string = norm
): T[] {
  const code = norm(entry.enteredCode);
  const name = norm(entry.productionName);
  if (!code || !name) return [];
  const warehouse = warehouseKey(entry.warehouse);
  const ignoreId = text(entry.ignoreId);
  return rows.filter(
    row =>
      norm(row.ma_nhom) === code &&
      norm(row.ten_nvl_sx) === name &&
      warehouseKey(row.ten_kho) === warehouse &&
      (!ignoreId || text(row.id) !== ignoreId)
  );
}

/** Mã tổng của một mã con theo các kho khác; ưu tiên cùng tên sản xuất. Không rõ (nhiều mã tổng) thì trả ''. */
export function groupCodeForChildCode(rows: NvlCatalogKeyRow[], childCode: unknown, productionName: unknown): string {
  const code = norm(childCode);
  if (!code) return '';
  const siblings = rows.filter(row => norm(row.ma_npl) === code && text(row.ma_nhom));
  const name = norm(productionName);
  const sameName = siblings.filter(row => norm(row.ten_nvl_sx) === name);
  const groups = new Set((sameName.length ? sameName : siblings).map(row => text(row.ma_nhom)));
  return groups.size === 1 ? [...groups][0] : '';
}
