/**
 * Tách tồn của một dòng sản phẩm theo ngày nhập.
 * Phiếu xuất không ghi lấy hàng của ngày nào nên trừ vào ngày nhập cũ nhất trước (nhập trước xuất trước).
 */
export type LotMovement = {
  loai_phieu: string;
  ngay_phieu: string;
  so_luong: number;
  trong_luong_kg?: number;
  so_m2?: number;
  so_m_dai?: number;
  thanh_tien?: number;
  /** Ngày hiện trên màn hình; '' = hàng không rõ ngày nhập. */
  entryDate: string;
};

export type EntryLot<T extends LotMovement> = { date: string; movements: T[] };

const isOut = (movement: LotMovement) => movement.loai_phieu.trim().toLowerCase() === 'xuat';

function portion<T extends LotMovement>(movement: T, ratio: number): T {
  if (ratio >= 1) return movement;
  const scale = (value: number | undefined) => (value || 0) * ratio;
  return {
    ...movement,
    so_luong: scale(movement.so_luong),
    trong_luong_kg: scale(movement.trong_luong_kg),
    so_m2: scale(movement.so_m2),
    so_m_dai: scale(movement.so_m_dai),
    thanh_tien: scale(movement.thanh_tien)
  };
}

export function splitByEntryDate<T extends LotMovement>(movements: T[]): EntryLot<T>[] {
  const lots = new Map<string, EntryLot<T> & { left: number }>();
  const lotOf = (date: string) => {
    let lot = lots.get(date);
    if (!lot) lots.set(date, (lot = { date, movements: [], left: 0 }));
    return lot;
  };
  for (const movement of movements) {
    if (isOut(movement)) continue;
    const lot = lotOf(movement.entryDate);
    lot.movements.push(movement);
    lot.left += movement.so_luong;
  }
  // Ngày trống ('') đứng đầu: coi là hàng cũ nhất.
  const ordered = [...lots.values()].sort((a, b) => a.date.localeCompare(b.date));

  const outbound = movements.filter(isOut).sort((a, b) => a.ngay_phieu.localeCompare(b.ngay_phieu));
  for (const movement of outbound) {
    let need = movement.so_luong;
    for (const lot of ordered) {
      if (need <= 0) break;
      const take = Math.min(need, lot.left);
      if (take <= 0) continue;
      lot.movements.push(portion(movement, take / movement.so_luong));
      lot.left -= take;
      need -= take;
    }
    // Xuất quá số đã nhập (hoặc phiếu không có số lượng): dồn phần còn lại vào ngày mới nhất.
    if (need > 0 || movement.so_luong <= 0) {
      const last = ordered[ordered.length - 1] || (ordered[0] = lotOf(''));
      last.movements.push(movement.so_luong > 0 ? portion(movement, need / movement.so_luong) : movement);
    }
  }
  return ordered.map(({ date, movements: items }) => ({ date, movements: items }));
}
