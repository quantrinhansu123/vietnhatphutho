/** Khoảng ngày (ISO YYYY-MM-DD) đang lọc ở danh sách sổ trộn. */
export type KhoangNgay = { tu: string; den: string };

/** Mặc định: từ ngày 1 của tháng hiện tại đến hôm nay. */
export function khoangMacDinh(homNay: string): KhoangNgay {
  return { tu: `${homNay.slice(0, 8)}01`, den: homNay };
}

/**
 * Đổi một đầu của khoảng ngày. Xóa ô nào thì ô đó về mặc định (nếu bị ngược thì cả hai về mặc định).
 * Chọn ngược (từ ngày sau đến ngày) thì đầu còn lại đi theo ngày vừa chọn.
 */
export function doiKhoangNgay(cu: KhoangNgay, dau: 'tu' | 'den', ngay: string, homNay: string): KhoangNgay {
  const moi = { ...cu, [dau]: ngay || khoangMacDinh(homNay)[dau] };
  if (moi.tu <= moi.den) return moi;
  if (!ngay) return khoangMacDinh(homNay);
  return dau === 'tu' ? { tu: moi.tu, den: moi.tu } : { tu: moi.den, den: moi.den };
}
