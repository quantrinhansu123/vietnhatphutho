import { parseSlipNumber } from './parseSlipNumber';

type LayKhoRow = { material_id: string; ma_nvl: string; lay_trong_kho: string; lay_kho_tu_dong: boolean };

/**
 * Điền Lấy kho theo phiếu xuất (key = id kho, không có thì mã, chữ thường).
 * Bình thường chỉ điền dòng tự động; `ghiDe` (bấm nút cập nhật) thì thay cả số đã lưu / nhập tay.
 * Dòng không có phiếu xuất giữ nguyên. Không có gì đổi thì trả lại đúng mảng cũ.
 */
export function dienLayKho<T extends LayKhoRow>(
  rows: T[],
  xuatKho: Map<string, number>,
  format: (kg: number) => string,
  ghiDe = false
): { rows: T[]; soDongDoi: number } {
  let soDongDoi = 0;
  const next = rows.map(row => {
    if (!ghiDe && !row.lay_kho_tu_dong) return row;
    const kg = xuatKho.get((row.material_id || row.ma_nvl).toLowerCase());
    if (kg === undefined || parseSlipNumber(row.lay_trong_kho) === kg) return row;
    soDongDoi += 1;
    return { ...row, lay_trong_kho: format(kg), lay_kho_tu_dong: true };
  });
  return soDongDoi ? { rows: next, soDongDoi } : { rows, soDongDoi };
}

type VatTu = { id: string; code: string; productionName: string; warehouse: string };

/**
 * Dòng danh mục của một dòng phiếu kho: theo id ghi trên phiếu, không có thì theo mã + tên sản xuất,
 * vẫn trùng (cùng NVL khai ở hai kho) thì theo tên kho. Không xác định duy nhất → undefined.
 */
export function vatTuCuaDongXuat<T extends VatTu>(
  danhMuc: T[],
  dong: { catalogId?: string; itemCode: string; itemProductionName?: string; warehouseName?: string }
): T | undefined {
  const chuan = (v: unknown) => String(v ?? '').trim().toLowerCase();
  const theoId = dong.catalogId ? danhMuc.find(item => item.id === dong.catalogId) : undefined;
  if (theoId) return theoId;
  const ten = chuan(dong.itemProductionName);
  const khop = danhMuc.filter(
    item => chuan(item.code) === chuan(dong.itemCode) && (!ten || chuan(item.productionName) === ten)
  );
  if (khop.length === 1) return khop[0];
  const kho = chuan(dong.warehouseName);
  const cungKho = kho ? khop.filter(item => chuan(item.warehouse) === kho) : [];
  return cungKho.length === 1 ? cungKho[0] : undefined;
}

export type XuatKhoDong = { itemCode: string; itemProductionName: string; quantity: number };

/** Lượng xuất của một dòng vật tư: đúng mã, và đúng tên sản xuất khi cả hai bên đều có tên. Không có phiếu → undefined. */
export function kgXuatKho(xuat: XuatKhoDong[], maNvl: string, tenSx: string): number | undefined {
  const chuan = (v: unknown) => String(v ?? '').trim().toLowerCase();
  const ma = chuan(maNvl);
  const ten = chuan(tenSx);
  if (!ma) return undefined;
  const khop = xuat.filter(x => {
    const tenX = chuan(x.itemProductionName);
    return chuan(x.itemCode) === ma && (!ten || !tenX || ten === tenX);
  });
  if (khop.length === 0) return undefined;
  return Math.round((khop.reduce((sum, x) => sum + (Number(x.quantity) || 0), 0) + Number.EPSILON) * 100) / 100;
}
