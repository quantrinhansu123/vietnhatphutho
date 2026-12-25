/**
 * Khóa sửa/xóa đơn hàng đã có lệnh SX.
 * Lệnh trỏ tới đơn bằng mã: `ma_don_hang` đầu lệnh (có thể gộp "DH1, DH2") và `ma_don_hang` từng dòng `san_pham`.
 * Cột `don_hang.da_co_lenh` (supabase-don-hang-da-co-lenh.sql) dùng cùng quy tắc này trong trigger.
 */
export function orderCodeKey(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

function parseLenhLines(value: unknown): unknown[] {
  let raw = value;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const nested = raw as Record<string, unknown>;
    raw = nested.items ?? nested.products ?? nested.san_pham;
  }
  return Array.isArray(raw) ? raw : [];
}

/** Mọi mã đơn (chữ thường) mà một lệnh SX đang tham chiếu. */
export function lenhOrderKeys(lenh: Record<string, unknown>): string[] {
  const values = [
    lenh.ma_don_hang,
    ...parseLenhLines(lenh.san_pham).map(line =>
      line && typeof line === 'object' ? (line as Record<string, unknown>).ma_don_hang : ''
    )
  ];
  const keys = values
    .flatMap(value => String(value ?? '').split(/[,;+]/))
    .map(orderCodeKey)
    .filter(key => key && key !== '-');
  return [...new Set(keys)];
}

/** Mã đơn (chữ thường) → danh sách mã lệnh SX. */
export function buildLenhCodesByOrder(lenhRows: Record<string, unknown>[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const lenh of lenhRows) {
    const code = String(lenh.ma_lenh_sx ?? '').trim() || '(chưa có mã)';
    for (const key of lenhOrderKeys(lenh)) {
      const codes = map.get(key) ?? [];
      if (!codes.includes(code)) codes.push(code);
      map.set(key, codes);
    }
  }
  return map;
}

export function orderLockedMessage(lenhCodes: string[] = []): string {
  const list = lenhCodes.length > 0 ? ` (${lenhCodes.join(', ')})` : '';
  return `Đơn hàng đã có lệnh sản xuất${list} nên không được sửa hay xóa. Muốn thay đổi, hãy xóa lệnh hoặc gỡ đơn này khỏi lệnh trước.`;
}
