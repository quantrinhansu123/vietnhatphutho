import { parseSlipNumber } from './parseSlipNumber';

export type DongLenh = { maLenh: string; maSp: string; tenSp: string; dat: number };
export type DongSanXuat = { maLenh: string; maSp: string; tenSp: string; soLuong: unknown };
export type DongConLai = DongLenh & {
  /** Tổng đã sản xuất = phiếu đang mở + các phiếu khác. */
  daSanXuat: number;
  /** Phần đã ghi ở các phiếu khác (ca khác / ngày khác). */
  phieuKhac: number;
  /** Cần sản xuất thêm, không âm. */
  conLai: number;
  /** Sản xuất vượt SL đặt. */
  du: number;
};

const key = (value: string) => String(value || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * SL đặt trên lệnh trừ SL đã sản xuất, theo từng dòng sản phẩm.
 * Nhiều sản phẩm của một lệnh có thể chung mã (chỉ khác chiều dài / màu), nên phải khớp cả mã lẫn tên;
 * chỉ khớp riêng mã khi lệnh có đúng một dòng mang mã đó (tên đã đổi sau khi ghi sổ).
 */
export function tinhSanXuatConLai(
  dongLenh: DongLenh[],
  phieuNay: DongSanXuat[],
  phieuKhac: DongSanXuat[]
): { rows: DongConLai[]; chuaKhop: number } {
  const nay = dongLenh.map(() => 0);
  const khac = dongLenh.map(() => 0);

  /** Cộng một dòng vào đúng sản phẩm; false = không tìm được sản phẩm. */
  const cong = (dich: number[], dong: DongSanXuat, soLuong: number): boolean => {
    const cungLenh = dongLenh.map((_, i) => i).filter(i => key(dongLenh[i].maLenh) === key(dong.maLenh));
    const cungMa = cungLenh.filter(i => key(dongLenh[i].maSp) === key(dong.maSp));
    let khop = cungMa.filter(i => key(dongLenh[i].tenSp) === key(dong.tenSp));
    if (khop.length === 0 && key(dong.maSp) && cungMa.length === 1) khop = cungMa;
    if (khop.length === 0) return false;
    // Lệnh có 2 dòng giống hệt nhau: lấp đủ dòng trước rồi mới sang dòng sau, không cộng trùng.
    let con = soLuong;
    khop.forEach((i, thuTu) => {
      const cuoi = thuTu === khop.length - 1;
      const phan = cuoi ? con : Math.min(con, Math.max(0, dongLenh[i].dat - nay[i] - khac[i]));
      dich[i] += phan;
      con -= phan;
    });
    return true;
  };

  for (const dong of phieuKhac) {
    const soLuong = parseSlipNumber(dong.soLuong);
    if (soLuong > 0) cong(khac, dong, soLuong);
  }
  let chuaKhop = 0;
  for (const dong of phieuNay) {
    const soLuong = parseSlipNumber(dong.soLuong);
    if (soLuong > 0 && !cong(nay, dong, soLuong)) chuaKhop += soLuong;
  }

  return {
    rows: dongLenh.map((dong, i) => {
      const daSanXuat = round2(nay[i] + khac[i]);
      const chenh = round2(dong.dat - daSanXuat);
      return { ...dong, daSanXuat, phieuKhac: round2(khac[i]), conLai: Math.max(0, chenh), du: Math.max(0, -chenh) };
    }),
    chuaKhop: round2(chuaKhop)
  };
}

/** Lệnh đã sản xuất đủ: mọi dòng sản phẩm có SL đặt đều đã đủ. Lệnh không có SL đặt thì chưa coi là xong. */
export function lenhDaSanXuatDu(rows: DongConLai[]): boolean {
  const coDat = rows.filter(row => row.dat > 0);
  return coDat.length > 0 && coDat.every(row => row.conLai === 0);
}
