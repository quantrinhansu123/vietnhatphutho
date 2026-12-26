import { tonCuoiGiaoCa } from './giaoCa';
import { parseSlipNumber } from './parseSlipNumber';

/** Hai ô chỉ sửa được ở dòng thêm bằng nút Thêm NVL. Trống = tự tính. */
export type SoGoTay = { sd_tay?: string; cuoi_tay?: string };

const coSo = (value: unknown) => String(value ?? '').trim() !== '';

/** Tổng SD và Tồn cuối của một dòng Nhựa bàn giao ca sau: lấy số gõ tay nếu có, không thì tự tính. */
export function soBanGiao(
  row: SoGoTay & { ton_dau_ca: unknown; lay_trong_kho: unknown },
  suDungTuTinh: number
): { suDung: number; tonCuoi: number } {
  const suDung = coSo(row.sd_tay) ? parseSlipNumber(row.sd_tay) : suDungTuTinh;
  const tonCuoi = coSo(row.cuoi_tay)
    ? parseSlipNumber(row.cuoi_tay)
    : tonCuoiGiaoCa(row.ton_dau_ca, row.lay_trong_kho, suDung);
  return { suDung, tonCuoi };
}
