/**
 * Nhập lại từ máy: cộng trả vào đúng lô đã xuất, giữ giá lô, không tự tạo lô mới.
 * Phần tính thuần, dùng chung cho server (lúc ghi) và màn hình (lúc xem trước).
 * Dòng sổ nhập có `id_dong_nhap_nguon` là hàng trả về lô đó, bản thân nó không phải một lô.
 */
type Row = Record<string, unknown>;

export type ReturnLot = {
  id: string;
  ma_phieu: string;
  ngay_phieu: string;
  don_gia: number;
  /** Đã xuất lô này cho máy mà chưa trả (0 với lô chưa từng xuất cho máy). */
  chua_tra: number;
  /** Phiếu xuất gần nhất lấy từ lô này cho máy. */
  phieu_xuat: string;
  ngay_xuat: string;
};

export type ReturnLotPool = {
  /** Lô đã xuất cho máy, theo thứ tự cộng trả: phiếu xuất gần nhất trước, trong một phiếu thì lô mới nhất trước. */
  da_xuat: ReturnLot[];
  /** Các lô khác của NVL trong kho, chỉ để người dùng tự chọn. */
  lo_khac: ReturnLot[];
  /** Kho khác đã xuất NVL này cho máy, để nhắc khi chọn nhầm kho nhận. */
  kho_da_xuat: string[];
};

export type ReturnLine = {
  /** Vị trí nhóm lô của dòng; các dòng chung nhóm chia nhau hạn mức. */
  pool: ReturnLotPool;
  qty: number;
  /** Lô người dùng tự chọn; bỏ trống thì tự tìm. */
  lotId?: string;
  /** Người dùng xác nhận tạo lô mới (chỉ khi kho chưa có lô nào của NVL). */
  newLot?: boolean;
};

export type ReturnPlan = {
  allocs: Array<{ lot: ReturnLot; qty: number }>;
  /** khong_co_lo: kho chưa có lô nào; chon_lo: có lô nhưng không tự xác định được; lo_sai: lô đã chọn không thuộc NVL / kho này. */
  problem: '' | 'chon_lo' | 'khong_co_lo' | 'lo_sai';
  /** Phần tự xác định được theo phiếu xuất. */
  known: number;
};

const text = (value: unknown) => String(value ?? '').trim();
const round3 = (value: number) => Math.round(value * 1000) / 1000;

/** Hàng đã xuất cho máy được trả về kho (không gồm phế hay thành phẩm từ máy). */
export function isReturnLoaiNhap(loaiNhap: unknown) {
  return text(loaiNhap).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').startsWith('nhap lai');
}

const newestFirst = (a: Row, b: Row) =>
  text(b.ngay_phieu).localeCompare(text(a.ngay_phieu)) ||
  text(b.created_at).localeCompare(text(a.created_at)) ||
  text(b.ma_phieu).localeCompare(text(a.ma_phieu));

/**
 * @param lots dòng nhập (lô) đúng NVL và đúng kho nhận.
 * @param issues dòng xuất kho → máy còn hiệu lực.
 * @param returned SL máy này đã trả về từng lô.
 */
export function buildReturnLotPool(lots: Row[], issues: Row[], returned: Map<string, number>, khoDaXuat: string[] = []): ReturnLotPool {
  const byLot = new Map<string, Row[]>();
  for (const row of issues) {
    const id = text(row.id_dong_nhap_nguon);
    if (id) byLot.set(id, [...(byLot.get(id) || []), row]);
  }
  const ranked = lots.map(lot => {
    const id = text(lot.id);
    const rows = [...(byLot.get(id) || [])].sort(newestFirst);
    const issued = rows.reduce((sum, row) => sum + (Number(row.so_luong) || 0), 0);
    return {
      lot,
      last: rows[0],
      view: {
        id,
        ma_phieu: text(lot.ma_phieu),
        ngay_phieu: text(lot.ngay_phieu).slice(0, 10),
        don_gia: Number(lot.don_gia) || 0,
        chua_tra: Math.max(0, round3(issued - (returned.get(id) || 0))),
        phieu_xuat: text(rows[0]?.ma_phieu),
        ngay_xuat: text(rows[0]?.ngay_phieu).slice(0, 10)
      } satisfies ReturnLot
    };
  });
  const sameSlip = (a: Row, b: Row) => text(a.ma_phieu) === text(b.ma_phieu);
  const open = ranked.filter(item => item.last && item.view.chua_tra > 0)
    .sort((a, b) => (sameSlip(a.last, b.last) ? 0 : newestFirst(a.last, b.last)) || newestFirst(a.lot, b.lot));
  const rest = ranked.filter(item => !open.includes(item)).sort((a, b) => newestFirst(a.lot, b.lot));
  return { da_xuat: open.map(item => item.view), lo_khac: rest.map(item => item.view), kho_da_xuat: khoDaXuat };
}

/** Chia từng dòng nhập lại vào lô; lô người dùng chọn được giữ chỗ trước. */
export function planReturnLots(lines: ReturnLine[]): ReturnPlan[] {
  const used = new Map<string, number>();
  const plans: ReturnPlan[] = lines.map(() => ({ allocs: [], problem: '', known: 0 }));
  const take = (lot: ReturnLot, qty: number) => {
    used.set(lot.id, round3((used.get(lot.id) || 0) + qty));
    return { lot, qty };
  };
  lines.forEach((line, index) => {
    if (!line.lotId) return;
    const lot = [...line.pool.da_xuat, ...line.pool.lo_khac].find(item => item.id === line.lotId);
    if (lot) plans[index] = { allocs: [take(lot, round3(line.qty))], problem: '', known: line.qty };
    else plans[index].problem = 'lo_sai';
  });
  lines.forEach((line, index) => {
    if (line.lotId) return;
    if (!line.pool.da_xuat.length && !line.pool.lo_khac.length) {
      plans[index].problem = line.newLot ? '' : 'khong_co_lo';
      return;
    }
    let left = round3(line.qty);
    const picks: Array<{ lot: ReturnLot; qty: number }> = [];
    for (const lot of line.pool.da_xuat) {
      const qty = Math.min(left, round3(lot.chua_tra - (used.get(lot.id) || 0)));
      if (qty <= 0) continue;
      picks.push({ lot, qty });
      left = round3(left - qty);
      if (left <= 0) break;
    }
    const known = round3(picks.reduce((sum, item) => sum + item.qty, 0));
    // Thiếu thì không ghi nửa vời: người dùng phải chỉ định lô cho cả dòng (hoặc tách dòng).
    if (left > 0 || !picks.length) plans[index] = { allocs: [], problem: 'chon_lo', known };
    else plans[index] = { allocs: picks.map(item => take(item.lot, item.qty)), problem: '', known };
  });
  return plans;
}

/** Giá của dòng: giá lô, nhiều lô thì bình quân theo số lượng (chỉ để hiển thị; sổ ghi giá từng lô). */
export function planPrice(plan: ReturnPlan): number | null {
  const qty = plan.allocs.reduce((sum, item) => sum + item.qty, 0);
  if (!plan.allocs.length) return null;
  if (plan.allocs.length === 1 || qty <= 0) return plan.allocs[0].lot.don_gia;
  return Math.round(plan.allocs.reduce((sum, item) => sum + item.qty * item.lot.don_gia, 0) / qty * 10000) / 10000;
}
