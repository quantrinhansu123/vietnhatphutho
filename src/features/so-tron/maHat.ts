/** Mã tổng (kho_nvl.ma_nhom) của NVL hạt mà sản xuất được tự nhập khi kho chưa kịp lập phiếu xuất. */
const MA_HAT = new Set(['MN03', 'MN04', 'MN06']);

/** Chỉ dùng để lọc danh sách chọn, không lọc dòng đã có trên phiếu. */
export const laMaHat = (nvl: { groupCode?: string }): boolean =>
  MA_HAT.has(String(nvl.groupCode ?? '').replace(/\s+/g, '').toUpperCase());
