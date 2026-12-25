/**
 * Phiếu xuất: mỗi NVL (mã + tên sản xuất) cùng nơi lấy, nơi đến chỉ một dòng, ở phiếu lẫn sổ kho.
 * Dùng cho cả lúc lưu (server) và lúc mở phiếu cũ từng bị tách theo lô.
 */
type Raw = Record<string, unknown>;

const text = (value: unknown) => String(value ?? '').trim();
const fold = (value: unknown) => text(value).replace(/\s+/g, ' ').toLocaleLowerCase('vi');
const round3 = (value: number) => Math.round(value * 1000) / 1000;
const numberOrNull = (value: unknown) => {
  const parsed = value === null || value === undefined || value === '' ? NaN : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

function mergeKey(line: Raw) {
  return JSON.stringify([
    text(line.ma_hang), fold(line.ten_nvl_sx) || text(line.material_id), fold(line.don_vi),
    text(line.src_loai || line.nguon_dong_loai), fold(line.src_id || line.nguon_dong_id),
    text(line.dich_dong_loai), fold(line.dich_dong_id || line.kho_dong_id),
    // Phiếu nhập lại kiểu cũ đối chiếu theo từng giá đã cấp nên không gộp khác giá.
    text(line.so_tron_id), text(line.so_tron_id) ? [text(line.ton_may_nhom_kho), Number(line.don_gia) || 0] : null
  ]);
}

export function mergeExportLines<T extends object>(lines: T[]): T[] {
  const merged = new Map<string, Raw>();
  for (const source of lines) {
    // Dòng xuất không trỏ vào một lô nào: tồn tính theo tổng nhập trừ tổng xuất.
    const { id_dong_nhap_nguon: _lot, ma_phieu_nhap_nguon: _slip, sourceInboundLineId: _lotAlias, sourceInboundSlipCode: _slipAlias, ...line } = source as Raw;
    const key = mergeKey(line);
    const current = merged.get(key);
    if (!current) {
      merged.set(key, line);
      continue;
    }
    const amount = (row: Raw) => numberOrNull(row.thanh_tien) ?? (Number(row.so_luong) || 0) * (Number(row.don_gia) || 0);
    const thanhTien = round3(amount(current) + amount(line));
    for (const field of ['so_luong', 'quy_doi_kg', 'so_luong_ct']) {
      const [a, b] = [numberOrNull(current[field]), numberOrNull(line[field])];
      if (a !== null || b !== null) current[field] = round3((a || 0) + (b || 0));
    }
    const qty = Number(current.so_luong) || 0;
    // Chỉ phiếu cũ còn giá: giữ nguyên tổng tiền. Phiếu mới giá 0.
    current.thanh_tien = thanhTien;
    current.don_gia = qty > 0 ? Math.round((thanhTien / qty) * 10000) / 10000 : 0;
    const costs = [current.chi_phi_kem_theo, line.chi_phi_kem_theo].flatMap(list => (Array.isArray(list) ? list : []));
    if (costs.length) current.chi_phi_kem_theo = costs;
    for (const [field, value] of Object.entries(line)) {
      if (current[field] === undefined || current[field] === null || current[field] === '') current[field] = value;
    }
  }
  return [...merged.values()] as T[];
}
