/**
 * Số hiển thị của các phần trong một phiếu NVL:
 * - Phiếu nhiều kho chỉ có một số. Trước 23/12/2026 kho thứ hai dùng số riêng, các số đó gộp vào phiếu chính.
 * - Phần trừ tồn máy của phiếu nhập từ máy lấy số phiếu nhập, đổi NKVT thành TTM.
 * Chỉ là số hiển thị; `ma_phieu_nhap` / `ma_phieu_xuat` trong cơ sở dữ liệu giữ nguyên.
 */
type SlipCodes = {
  ma_phieu_chung: string;
  loai: string;
  ma_phieu_nhap?: string | null;
  ma_phieu_xuat?: string | null;
};

const OWN_NUMBER = /^(NKVT|XKVT)-\d{6}-\d+$/;
const RECEIPT_NUMBER = /^NKVT-(\d{6}-\d+)$/;

const ownNumbers = (codes: string | null | undefined) =>
  [...new Set(String(codes || '').split(',').map(code => code.trim()))].filter(code => OWN_NUMBER.test(code));

/** Số cũ của các kho khác đã gộp vào phiếu này. */
export function mergedSlipCodes(slip: SlipCodes | undefined): string[] {
  if (!slip) return [];
  const main = String(slip.ma_phieu_chung || '').trim();
  return ownNumbers(slip.loai === 'nhap' ? slip.ma_phieu_nhap : slip.ma_phieu_xuat).filter(code => code !== main);
}

/** NKVT-202612-011 → TTM-202612-011; rỗng nếu phiếu nhập không có phần trừ. Nơi gọi tự kiểm tra nguồn là máy. */
export function machineDeductionCode(slip: SlipCodes): string {
  const number = RECEIPT_NUMBER.exec(String(slip.ma_phieu_chung || '').trim())?.[1];
  return slip.loai === 'nhap' && number && String(slip.ma_phieu_xuat || '').trim() ? `TTM-${number}` : '';
}

/** Số XKVT cũ mà phần trừ tồn máy từng dùng. */
export function oldDeductionCodes(slip: SlipCodes): string[] {
  return slip.loai === 'nhap' ? ownNumbers(slip.ma_phieu_xuat) : [];
}
