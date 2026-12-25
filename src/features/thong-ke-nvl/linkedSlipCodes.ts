/**
 * Trước 23/12/2026 một phiếu có thể lấy nhiều số: kho thứ hai và vế trừ / cộng tồn máy đều dùng số riêng.
 * Trả về các số đó để danh sách chứng từ không bị nhảy số. Mã kiểu mới (-2, -DU, -HUY) không phải số riêng nên bỏ qua.
 */
export type LinkedSlipCode = { maPhieu: string; kind: 'nhap' | 'xuat'; note: string };

type SlipCodes = {
  ma_phieu_chung: string;
  loai: string;
  nguon_loai?: string | null;
  dich_loai?: string | null;
  ma_phieu_nhap?: string | null;
  ma_phieu_xuat?: string | null;
};

const OWN_NUMBER = /^(NKVT|XKVT)-\d{6}-\d+$/;

export function linkedSlipCodes(slip: SlipCodes): LinkedSlipCode[] {
  const main = String(slip.ma_phieu_chung || '').trim();
  const codes = `${slip.ma_phieu_nhap || ''},${slip.ma_phieu_xuat || ''}`.split(',').map(code => code.trim());
  return [...new Set(codes)]
    .filter(code => code !== main && OWN_NUMBER.test(code))
    .map(code => {
      const kind = code.startsWith('NKVT') ? 'nhap' as const : 'xuat' as const;
      const parent = slip.loai === 'nhap' ? 'phiếu nhập' : 'phiếu xuất';
      const note = kind === slip.loai
        ? `Phần kho khác của ${parent}`
        : kind === 'xuat'
          ? `${slip.nguon_loai === 'may' ? 'Trừ tồn máy' : 'Phần xuất'} của ${parent}`
          : `${slip.dich_loai === 'may' ? 'Cộng tồn máy' : 'Phần nhập'} của ${parent}`;
      return { maPhieu: code, kind, note };
    });
}
