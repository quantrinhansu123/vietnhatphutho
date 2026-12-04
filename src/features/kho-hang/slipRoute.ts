/**
 * Suy diễn và chuẩn hóa "Kho đi", "Kho tới / Khách hàng" và câu tóm tắt luồng
 * cho từng dòng chi tiết nhập/xuất kho trên `/kho-hang`.
 * File thuần TypeScript để dùng chung cả ở backend (`server.ts`) và frontend.
 */

export interface TransferSlipRoute {
  kho_di: string;
  kho_toi: string;
  ma_phieu_chuyen?: string;
  is_cancel?: boolean;
  source_kind?: 'chuyen_kho' | 'cat_le';
}

export interface TransferSlipRecord {
  ma_phieu?: string | null;
  kho_nguon?: string | null;
  kho_dich?: string | null;
  ma_phieu_xuat?: string | null;
  ma_phieu_nhap?: string | null;
  ma_phieu_xuat_huy?: string | null;
  ma_phieu_nhap_huy?: string | null;
}

export interface CutOrderRouteRecord {
  id?: string | null;
  ma_lenh?: string | null;
  kho_nguon?: string | null;
  kho_dich?: string | null;
  kho_actions?: Record<string, { ma_phieu?: string; kho?: string }> | null;
}

export interface SlipMovementRouteInput {
  ma_phieu?: string | null;
  loai_phieu?: string | null;
  ten_kho?: string | null;
  kho_di?: string | null;
  kho_toi?: string | null;
  khach_hang?: string | null;
  may?: string | null;
  ly_do?: string | null;
  loai_nhap_kho?: string | null;
  ma_phieu_chuyen?: string | null;
}

export interface ResolvedSlipRoute {
  khoDi: string;
  khoToiHoacKhachHang: string;
  khachHangPhu?: string;
  badge?: string;
  summary: string;
}

const CUT_SLIP_CODE_RE = /^P[XN]-CL-(.+)-(\d+)-(nguon|cat_1|cat_du|cat_2|cat_3)$/i;
const CUT_ACTION_KEY_RE = /^(\d+):(nguon|cat_1|cat_du|cat_2|cat_3)$/i;

/** Tách ID lệnh cắt lẻ từ mã phiếu dạng `PX-CL-<lenhId>-<index>-<kind>`. */
export function extractCutOrderIdFromSlipCode(maPhieu: string): string | null {
  const match = String(maPhieu || '').trim().match(CUT_SLIP_CODE_RE);
  return match ? match[1] : null;
}

/** Lập map mã phiếu xuất/nhập → tuyến Kho đi → Kho tới từ `phieu_chuyen_kho`. */
export function buildTransferRouteMap(records: TransferSlipRecord[]): Map<string, TransferSlipRoute> {
  const map = new Map<string, TransferSlipRoute>();
  for (const rec of records) {
    const khoNguon = String(rec.kho_nguon ?? '').trim();
    const khoDich = String(rec.kho_dich ?? '').trim();
    if (!khoNguon || !khoDich) continue;
    const maChuyen = String(rec.ma_phieu ?? '').trim() || undefined;

    for (const code of [rec.ma_phieu_xuat, rec.ma_phieu_nhap]) {
      const ma = String(code ?? '').trim();
      if (ma) {
        map.set(ma, {
          kho_di: khoNguon,
          kho_toi: khoDich,
          ma_phieu_chuyen: maChuyen,
          is_cancel: false,
          source_kind: 'chuyen_kho'
        });
      }
    }

    for (const code of [rec.ma_phieu_xuat_huy, rec.ma_phieu_nhap_huy]) {
      const ma = String(code ?? '').trim();
      if (ma) {
        map.set(ma, {
          kho_di: khoDich,
          kho_toi: khoNguon,
          ma_phieu_chuyen: maChuyen,
          is_cancel: true,
          source_kind: 'chuyen_kho'
        });
      }
    }
  }
  return map;
}

/** Lập map mã phiếu xuất/nhập → tuyến Kho đi → Kho tới từ `lenh_cat_le.kho_actions`. */
export function buildCutOrderRouteMap(records: CutOrderRouteRecord[]): Map<string, TransferSlipRoute> {
  const map = new Map<string, TransferSlipRoute>();
  for (const lenh of records) {
    const actions = lenh.kho_actions;
    if (!actions || typeof actions !== 'object') continue;
    const maLenh = String(lenh.ma_lenh ?? '').trim() || undefined;
    const lenhKhoNguon = String(lenh.kho_nguon ?? '').trim();
    const lenhKhoDich = String(lenh.kho_dich ?? '').trim();

    const byLine = new Map<
      string,
      {
        nguonKho?: string;
        cat1Kho?: string;
        entries: Array<{ maPhieu: string; kind: string; kho: string }>;
      }
    >();

    for (const [key, action] of Object.entries(actions)) {
      if (!action || typeof action !== 'object') continue;
      const match = key.match(CUT_ACTION_KEY_RE);
      if (!match) continue;
      const lineIdx = match[1];
      const kind = match[2].toLowerCase();
      const maPhieu = String(action.ma_phieu ?? '').trim();
      const kho = String(action.kho ?? '').trim();
      const group = byLine.get(lineIdx) || { entries: [] };
      if (kind === 'nguon' && kho) group.nguonKho = kho;
      if (kind === 'cat_1' && kho) group.cat1Kho = kho;
      if (maPhieu) group.entries.push({ maPhieu, kind, kho });
      byLine.set(lineIdx, group);
    }

    for (const group of byLine.values()) {
      const sourceKho = String(group.nguonKho || lenhKhoNguon).trim();
      const destKho = String(group.cat1Kho || lenhKhoDich || sourceKho).trim();
      for (const entry of group.entries) {
        const khoDi =
          entry.kind === 'nguon' ? entry.kho || sourceKho : sourceKho || entry.kho;
        const khoToi =
          entry.kind === 'nguon'
            ? destKho || khoDi
            : entry.kho || (entry.kind === 'cat_2' || entry.kind === 'cat_3' ? sourceKho : destKho) || khoDi;
        if (!khoDi || !khoToi) continue;
        map.set(entry.maPhieu, {
          kho_di: khoDi,
          kho_toi: khoToi,
          ma_phieu_chuyen: maLenh,
          source_kind: 'cat_le'
        });
      }
    }
  }
  return map;
}

function formatMachineLabel(rawMachine: string): string {
  const trimmed = rawMachine.trim();
  return /^m[aá]y\b/i.test(trimmed) ? trimmed : `Máy ${trimmed}`;
}

/** Suy diễn Kho đi, Kho tới / Khách hàng và chuỗi tóm tắt luồng cho một dòng phiếu kho. */
export function resolveSlipRoute(
  item: SlipMovementRouteInput,
  routeByMaPhieu?: Map<string, TransferSlipRoute>
): ResolvedSlipRoute {
  const maPhieu = String(item.ma_phieu ?? '').trim();
  const linked = maPhieu ? routeByMaPhieu?.get(maPhieu) : undefined;
  const isXuat = String(item.loai_phieu ?? '').trim().toLowerCase() === 'xuat';
  const tenKho = String(item.ten_kho ?? '').trim();
  const explicitKhoDi = String(item.kho_di ?? linked?.kho_di ?? '').trim();
  const explicitKhoToi = String(item.kho_toi ?? linked?.kho_toi ?? '').trim();
  const khachHang = String(item.khach_hang ?? '').trim();
  const may = String(item.may ?? '').trim();
  const lyDo = String(item.ly_do ?? '').trim();
  const loaiNhapKho = String(item.loai_nhap_kho ?? '').trim();
  const maChuyen = String(item.ma_phieu_chuyen ?? linked?.ma_phieu_chuyen ?? '').trim();

  const isCancel = Boolean(linked?.is_cancel) || /^h[uủ]y\s+chuy[eể]n\s+kho/i.test(lyDo);
  const isTransfer =
    Boolean(maChuyen && linked?.source_kind !== 'cat_le') ||
    /^chuy[eể]n\s+kho/i.test(lyDo) ||
    loaiNhapKho.toLocaleLowerCase('vi') === 'chuyển kho';
  const isCatLe =
    linked?.source_kind === 'cat_le' ||
    Boolean(extractCutOrderIdFromSlipCode(maPhieu)) ||
    /^c[aắ]t\s+l[eẻ]/i.test(lyDo) ||
    loaiNhapKho.toLocaleLowerCase('vi') === 'cắt lẻ';

  // Case 1: có rõ cả Kho đi và Kho tới (chuyển kho, hủy chuyển kho, lệnh cắt lẻ đã liên kết)
  if (explicitKhoDi && explicitKhoToi) {
    const badge = isCancel
      ? 'Hủy chuyển kho'
      : isTransfer
        ? 'Chuyển kho'
        : isCatLe
          ? 'Cắt lẻ'
          : undefined;
    return {
      khoDi: explicitKhoDi,
      khoToiHoacKhachHang: explicitKhoToi,
      khachHangPhu: khachHang || undefined,
      badge,
      summary: `${isXuat ? 'Xuất' : 'Nhập'} từ ${explicitKhoDi} tới ${explicitKhoToi}`
    };
  }

  // Case 2: Xuất kho
  if (isXuat) {
    const khoDi = explicitKhoDi || tenKho || '—';
    if (khachHang) {
      return {
        khoDi,
        khoToiHoacKhachHang: khachHang,
        badge: 'Khách hàng',
        summary: `Xuất từ ${khoDi} tới Khách hàng ${khachHang}`
      };
    }
    if (isCatLe) {
      const dest = lyDo || 'Cắt lẻ';
      return {
        khoDi,
        khoToiHoacKhachHang: dest,
        badge: 'Cắt lẻ',
        summary: `Xuất từ ${khoDi} tới ${dest}`
      };
    }
    if (may) {
      const machineLabel = formatMachineLabel(may);
      return {
        khoDi,
        khoToiHoacKhachHang: machineLabel,
        badge: 'Máy SX',
        summary: `Xuất từ ${khoDi} tới ${machineLabel}`
      };
    }
    if (lyDo) {
      return {
        khoDi,
        khoToiHoacKhachHang: lyDo,
        summary: `Xuất từ ${khoDi} (${lyDo})`
      };
    }
    return {
      khoDi,
      khoToiHoacKhachHang: 'Khách hàng',
      badge: 'Khách hàng',
      summary: `Xuất từ ${khoDi} tới Khách hàng`
    };
  }

  // Case 3: Nhập kho
  const khoToiHoacKhachHang = explicitKhoToi || tenKho || '—';
  let khoDi = '—';
  let badge: string | undefined;

  if (explicitKhoDi) {
    khoDi = explicitKhoDi;
    if (isCatLe) badge = 'Cắt lẻ';
    else if (isTransfer) badge = 'Chuyển kho';
  } else if (isCatLe) {
    khoDi = lyDo || 'Cắt lẻ';
    badge = 'Cắt lẻ';
  } else if (may) {
    khoDi = formatMachineLabel(may);
    badge = 'Sản xuất';
  } else if (loaiNhapKho) {
    khoDi = loaiNhapKho;
  } else if (lyDo) {
    khoDi = lyDo;
  }

  const summary =
    khoDi !== '—'
      ? `Nhập từ ${khoDi} tới ${khoToiHoacKhachHang}`
      : `Nhập vào ${khoToiHoacKhachHang}${khachHang ? ` (KH: ${khachHang})` : ''}`;

  return {
    khoDi,
    khoToiHoacKhachHang,
    khachHangPhu: khachHang || undefined,
    badge,
    summary
  };
}
