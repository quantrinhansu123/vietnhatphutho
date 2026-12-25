/** 34 tỉnh/thành phố (sau sắp xếp đơn vị hành chính 2025) — dùng sinh mã khách hàng theo tỉnh. */
export const VN_PROVINCES: readonly string[] = [
  'An Giang', 'Bắc Ninh', 'Cà Mau', 'Cao Bằng', 'Cần Thơ', 'Đà Nẵng', 'Đắk Lắk', 'Điện Biên',
  'Đồng Nai', 'Đồng Tháp', 'Gia Lai', 'Hà Nội', 'Hà Tĩnh', 'Hải Phòng', 'Hưng Yên', 'Huế',
  'Khánh Hòa', 'Lai Châu', 'Lâm Đồng', 'Lạng Sơn', 'Lào Cai', 'Nghệ An', 'Ninh Bình', 'Phú Thọ',
  'Quảng Ngãi', 'Quảng Ninh', 'Quảng Trị', 'Sơn La', 'Tây Ninh', 'Thái Nguyên', 'Thanh Hóa',
  'TP Hồ Chí Minh', 'Tuyên Quang', 'Vĩnh Long'
];

/** "Phú Thọ" → "PHUTHO"; "TP Hồ Chí Minh" → "HOCHIMINH". */
export function provinceCodePrefix(province: string): string {
  return String(province || '')
    .replace(/^TP\s+/i, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase();
}

/** Mã kế tiếp của tỉnh: PHUTHO + (số lớn nhất hiện có + 1), tối thiểu 3 chữ số. */
export function nextProvinceCustomerCode(province: string, existingCodes: Iterable<string>): string {
  const prefix = provinceCodePrefix(province);
  if (!prefix) return '';
  const pattern = new RegExp(`^${prefix}(\\d+)$`);
  let max = 0;
  for (const raw of existingCodes) {
    const match = String(raw || '').trim().toUpperCase().match(pattern);
    if (!match) continue;
    const num = Number(match[1]);
    if (Number.isFinite(num) && num > max) max = num;
  }
  const next = max + 1;
  return `${prefix}${String(next).padStart(Math.max(3, String(next).length), '0')}`;
}
