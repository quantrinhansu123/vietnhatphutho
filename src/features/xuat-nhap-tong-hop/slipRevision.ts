/**
 * Sửa / xóa phiếu tổng hợp: phần tính thuần, không đụng database.
 * Tồn đọc trực tiếp từ sổ phiếu, nên bỏ hoặc ghi lại vế phiếu là tồn tự đổi;
 * ở đây chỉ kiểm tra thay đổi đó không làm hụt hàng đã xuất tiếp đi nơi khác.
 */
export type LedgerRow = Record<string, unknown>;

export type StockEffect = { loai: 'kho' | 'may'; id: string; code: string; delta: number };

const text = (value: unknown) => String(value ?? '').trim();
const round3 = (value: number) => Math.round(value * 1000) / 1000;

export function splitSlipCodes(raw: unknown): string[] {
  return [...new Set(text(raw).split(',').map(item => item.trim()).filter(Boolean))];
}

/** Một dòng sổ làm tồn tăng / giảm ở đâu — cùng quy ước với stockOfMany. */
/** Vế máy (không có kho): chỉ đổi tồn máy, không bao giờ cộng/trừ tồn kho hay lô nhập. */
export function isMachineOnlySlipRow(row: LedgerRow) {
  return !text(row.ten_kho) && Boolean(text(row.may));
}

/**
 * Số của từng vế trong một phiếu: vế đầu cùng loại dùng đúng số phiếu, kho thứ 2 trở đi `-2`, `-3`;
 * vế đối ứng khác loại (vd. trừ tồn máy khi nhập lại) `-DU`, `-DU2`.
 */
export function slipLegCode(mainCode: string, sameType: boolean, index: number) {
  if (sameType) return index ? `${mainCode}-${index + 1}` : mainCode;
  return `${mainCode}-DU${index ? index + 1 : ''}`;
}

export function stockEffectsOf(row: LedgerRow, code: string): StockEffect[] {
  const qty = Number(row.so_luong) || 0;
  if (!code || !qty) return [];
  const xuat = text(row.loai_phieu).toLowerCase() === 'xuat';
  const kho = text(row.ten_kho);
  const may = text(row.may);
  const effects: StockEffect[] = [];
  if (kho) effects.push({ loai: 'kho', id: kho, code, delta: xuat ? -qty : qty });
  if (may) effects.push({ loai: 'may', id: may, code, delta: xuat === Boolean(kho) ? qty : -qty });
  return effects;
}

/** Cộng dồn theo nơi giữ hàng + mã. */
export function sumEffects(effects: StockEffect[], normalizeKho: (name: unknown) => string) {
  const sums = new Map<string, StockEffect>();
  for (const effect of effects) {
    const key = JSON.stringify([effect.loai, effect.loai === 'kho' ? normalizeKho(effect.id) : effect.id, effect.code]);
    const current = sums.get(key);
    if (current) current.delta = round3(current.delta + effect.delta);
    else sums.set(key, { ...effect });
  }
  return sums;
}

export type InboundLine = { ma_hang: string; ten_nvl_sx?: string; ten_kho: string; so_luong: number; don_gia: number; /** Dòng trả về lô khác, không tự là lô. */ tra_ve_lo?: boolean };

/**
 * Ghép dòng nhập mới với dòng cũ để giữ id lô: phiếu xuất khác đang trỏ tới id này.
 * `consumed` = SL các phiếu khác đã xuất từ từng lô, đã trừ phần trả lại; có mặt trong map là lô đang được phiếu khác dùng. Lô đã xuất phải còn dòng cùng mã, tên SX, kho
 * với SL không nhỏ hơn phần đã xuất; không thì trả `blocked`.
 */
export function matchInboundRows(
  oldRows: LedgerRow[],
  lines: InboundLine[],
  consumed: Map<string, number>,
  normalizeKho: (name: unknown) => string
): { kept: Array<LedgerRow | null>; blocked: { row: LedgerRow; consumed: number } | null } {
  const kept: Array<LedgerRow | null> = lines.map(() => null);
  const fold = (value: unknown) => text(value).replace(/\s+/g, ' ').toLocaleLowerCase('vi');
  const usedOf = (row: LedgerRow) => consumed.get(text(row.id)) || 0;
  const ordered = [...oldRows].sort((a, b) => usedOf(b) - usedOf(a));
  for (const row of ordered) {
    const used = usedOf(row);
    const candidates = lines
      .map((line, index) => ({ line, index }))
      .filter(({ line, index }) =>
        !kept[index] &&
        Boolean(line.tra_ve_lo) === Boolean(text(row.id_dong_nhap_nguon)) &&
        line.ma_hang === text(row.ma_npl) &&
        normalizeKho(line.ten_kho) === normalizeKho(row.ten_kho) &&
        (!text(line.ten_nvl_sx) || !text(row.ten_nvl_sx) || fold(line.ten_nvl_sx) === fold(row.ten_nvl_sx)) &&
        line.so_luong + 0.0005 >= used
      )
      .sort((a, b) =>
        Math.abs(a.line.don_gia - (Number(row.don_gia) || 0)) - Math.abs(b.line.don_gia - (Number(row.don_gia) || 0)) ||
        Math.abs(a.line.so_luong - (Number(row.so_luong) || 0)) - Math.abs(b.line.so_luong - (Number(row.so_luong) || 0))
      );
    if (candidates.length) kept[candidates[0].index] = row;
    else if (consumed.has(text(row.id))) return { kept, blocked: { row, consumed: round3(used) } };
  }
  return { kept, blocked: null };
}
