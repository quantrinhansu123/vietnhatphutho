/**
 * Nguyên vật liệu theo Máy → Lệnh SX, lấy từ sổ trộn (`so_tron`).
 * Ánh xạ thật theo schema: so_tron.ma_may / ten_may / ca,
 * so_tron.lenh_sx[{id, ma_lenh}], so_tron.bang_nvl[{material_id, ma_nvl, ten_nvl_sx, ten_nvl, dvt, tong, lenh_sx[]}].
 */

export type SoTronMaterial = {
  key: string;
  maNvl: string;
  tenNvl: string;
  dvt: string;
  tong: number;
  /** Các ca (từ sổ trộn) có dùng NVL này cho lệnh. */
  shifts: string[];
};

export type SoTronMachineOrder = {
  maLenh: string;
  /** Lệnh có trong sổ trộn nhưng không có dòng NVL nào gắn được. */
  materials: SoTronMaterial[];
};

export type SoTronMachineGroup = {
  machineKey: string;
  machineLabel: string;
  shifts: string[];
  orders: SoTronMachineOrder[];
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
const text = (value: unknown) => (value == null ? '' : String(value).trim());
const norm = (value: string) => value.trim().toLocaleLowerCase('vi');

export function extractSoTronRows(payload: unknown): Record<string, unknown>[] {
  const p = payload as { reports?: unknown; items?: unknown; data?: unknown } | null;
  const rows = Array.isArray(payload) ? payload
    : Array.isArray(p?.reports) ? p.reports
    : Array.isArray(p?.items) ? p.items
    : Array.isArray(p?.data) ? p.data : [];
  return rows.map(asRecord).filter((row): row is Record<string, unknown> => !!row);
}

function lenhCodes(row: Record<string, unknown>): string[] {
  const list = Array.isArray(row.lenh_sx) ? row.lenh_sx : [];
  return [...new Set(list.map(item => {
    const rec = asRecord(item);
    return rec ? text(rec.ma_lenh) : text(item);
  }).filter(Boolean))];
}

/**
 * @param orderCodes mã lệnh SX của các dòng kế hoạch đang xem; rỗng = không lọc.
 * @param shiftMatches lọc ca của sổ trộn theo ca kế hoạch (bỏ qua nếu không truyền).
 */
export function buildMaterialsByMachineAndOrder(
  payload: unknown,
  orderCodes: string[],
  shiftMatches?: (soTronShift: string) => boolean
): SoTronMachineGroup[] {
  const wanted = new Set(orderCodes.map(norm).filter(Boolean));
  const machines = new Map<string, {
    label: string; shifts: Set<string>;
    orders: Map<string, Map<string, SoTronMaterial & { shiftSet: Set<string> }>>;
  }>();

  extractSoTronRows(payload).forEach(row => {
    const ca = text(row.ca);
    if (shiftMatches && ca && !shiftMatches(ca)) return;
    const codes = lenhCodes(row).filter(code => !wanted.size || wanted.has(norm(code)));
    if (!codes.length) return;
    const maMay = text(row.ma_may);
    const tenMay = text(row.ten_may);
    const machineKey = norm(maMay || tenMay) || '-';
    const entry = machines.get(machineKey) ?? {
      label: [maMay, tenMay].filter(Boolean).join(' · ') || 'Chưa có máy',
      shifts: new Set<string>(), orders: new Map()
    };
    if (ca) entry.shifts.add(ca);
    machines.set(machineKey, entry);

    const allCodes = lenhCodes(row);
    const nvlRows = (Array.isArray(row.bang_nvl) ? row.bang_nvl : []).map(asRecord).filter((r): r is Record<string, unknown> => !!r);
    codes.forEach(code => {
      const materials = entry.orders.get(code) ?? new Map();
      entry.orders.set(code, materials);
      nvlRows.forEach(nvl => {
        const tags = (Array.isArray(nvl.lenh_sx) ? nvl.lenh_sx : []).map(text).filter(Boolean).map(norm);
        // Dòng NVL chưa ghi lệnh chỉ gán được khi sổ này chỉ có đúng 1 lệnh.
        const belongs = tags.length ? tags.includes(norm(code)) : allCodes.length === 1;
        if (!belongs) return;
        const maNvl = text(nvl.ma_nvl);
        const tenNvl = text(nvl.ten_nvl_sx) || text(nvl.ten_nvl);
        const key = text(nvl.material_id) || maNvl || tenNvl;
        if (!key) return;
        const tong = Number(nvl.tong);
        const current = materials.get(key) ?? {
          key, maNvl, tenNvl, dvt: text(nvl.dvt) || 'kg', tong: 0, shifts: [], shiftSet: new Set<string>()
        };
        current.tong += Number.isFinite(tong) ? tong : 0;
        if (ca) current.shiftSet.add(ca);
        materials.set(key, current);
      });
    });
  });

  return [...machines.entries()]
    .sort((a, b) => a[1].label.localeCompare(b[1].label, 'vi', { numeric: true }))
    .map(([machineKey, entry]) => ({
      machineKey, machineLabel: entry.label,
      shifts: [...entry.shifts].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true })),
      orders: [...entry.orders.entries()]
        .sort((a, b) => a[0].localeCompare(b[0], 'vi', { numeric: true }))
        .map(([maLenh, materials]) => ({
          maLenh,
          materials: [...materials.values()]
            .map(({ shiftSet, ...item }) => ({ ...item, shifts: [...shiftSet] }))
            .sort((a, b) => a.maNvl.localeCompare(b.maNvl, 'vi', { numeric: true }))
        }))
    }));
}
