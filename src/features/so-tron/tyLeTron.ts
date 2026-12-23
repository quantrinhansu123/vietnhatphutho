/** Một khối cối trộn trên phiếu trộn định mức (một sản phẩm của một phiếu). */
type KhoiCoi = { ma_lenh_sx: string; ten_phieu: string; dinh_muc_id?: string; ma_sp: string; ten_sp: string };

const lenhCua = (khoi: KhoiCoi) =>
  String(khoi.ma_lenh_sx || '')
    .split(/[,;|/]+/)
    .map(code => code.trim())
    .filter(Boolean);

/** `tỷ lệ 2` lấy từ tên phiếu, không có thì trống. */
export function nhanTyLe(khoi: KhoiCoi): string {
  const so = String(khoi.ten_phieu || '').match(/tỷ lệ\s+(\d+)/iu);
  return so ? `tỷ lệ ${so[1]}` : '';
}

/** Khóa một khối trên tờ sổ: sản phẩm + số tỷ lệ. */
export function khoaTyLe(khoi: KhoiCoi): string {
  const sanPham = khoi.ma_sp || khoi.ten_sp || 'san-pham';
  const nhan = nhanTyLe(khoi);
  return nhan ? `${sanPham}::${nhan}` : sanPham;
}

/** Khóa một phiếu trộn định mức: id, sổ cũ không có id thì theo tên phiếu. */
export function khoaPhieu(khoi: KhoiCoi): string {
  return khoi.dinh_muc_id || khoi.ten_phieu;
}

export type PhieuOption = { key: string; ten: string; lenh: string[]; sanPham: string[] };

function thuocLenh(khoi: KhoiCoi, lenh: string[]): string[] {
  const co = new Set(lenhCua(khoi).map(code => code.toLowerCase()));
  return lenh.filter(code => co.has(code.trim().toLowerCase()));
}

/** Phiếu hiện tại, kèm khối đã lưu của phiếu không còn, hoặc phiếu của lệnh khác được chọn cho lệnh chưa có phiếu. */
function gopNguon<T extends KhoiCoi>(nguon: T[], daLuu: T[]): T[] {
  const lenhDaLuu = new Map<string, string[]>();
  for (const khoi of daLuu) lenhDaLuu.set(khoaPhieu(khoi), [...(lenhDaLuu.get(khoaPhieu(khoi)) || []), ...lenhCua(khoi)]);
  const daCo = new Set(nguon.map(khoaPhieu));
  return [
    ...nguon.map(khoi => {
      const goc = lenhCua(khoi);
      const them = (lenhDaLuu.get(khoaPhieu(khoi)) || []).filter(code => !goc.includes(code));
      return them.length > 0 ? { ...khoi, ma_lenh_sx: [...new Set([...goc, ...them])].join(', ') } : khoi;
    }),
    ...daLuu.filter(khoi => !daCo.has(khoaPhieu(khoi)))
  ];
}

/** Gắn các phiếu `keys` (lấy trong `danhMuc`) cho một lệnh chưa có phiếu, thay các phiếu đã gắn trước đó. */
export function ganPhieuChoLenh<T extends KhoiCoi>(daLuu: T[], danhMuc: T[], lenh: string, keys: string[]): T[] {
  const con: T[] = [];
  for (const khoi of daLuu) {
    const key = khoaPhieu(khoi);
    const khac = lenhCua(khoi).filter(code => code !== lenh);
    const moi = keys.includes(key) ? [...khac, lenh] : khac;
    if (moi.length > 0) con.push({ ...khoi, ma_lenh_sx: moi.join(', ') });
  }
  const daCo = new Set(con.map(khoaPhieu));
  const them = danhMuc.filter(khoi => keys.includes(khoaPhieu(khoi)) && !daCo.has(khoaPhieu(khoi)));
  return [...con, ...them.map(khoi => ({ ...khoi, ma_lenh_sx: lenh }))];
}

/** Các phiếu trộn định mức chọn được của những lệnh đang chọn. `daLuu` bù cho phiếu còn trong sổ nhưng đã bị xóa. */
export function danhSachPhieu<T extends KhoiCoi>(nguon: T[], daLuu: T[], lenh: string[]): PhieuOption[] {
  const map = new Map<string, PhieuOption>();
  for (const khoi of gopNguon(nguon, daLuu)) {
    const cua = thuocLenh(khoi, lenh);
    if (cua.length === 0) continue;
    const key = khoaPhieu(khoi);
    const phieu = map.get(key) || { key, ten: khoi.ten_phieu || cua.join(', '), lenh: [], sanPham: [] };
    phieu.lenh = [...new Set([...phieu.lenh, ...cua])];
    phieu.sanPham = [...new Set([...phieu.sanPham, khoi.ten_sp || khoi.ma_sp].filter(Boolean))];
    map.set(key, phieu);
  }
  return [...map.values()];
}

/** Mọi khối cối của các phiếu đã chọn. */
export function khoiTheoPhieu<T extends KhoiCoi>(nguon: T[], daLuu: T[], lenh: string[], chon: string[]): T[] {
  const dung = new Set(chon);
  return gopNguon(nguon, daLuu).filter(khoi => dung.has(khoaPhieu(khoi)) && thuocLenh(khoi, lenh).length > 0);
}
