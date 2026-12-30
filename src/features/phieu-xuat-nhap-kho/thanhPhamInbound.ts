import {
  mergeSoTronProductsByMaTen,
  type ProductConversionHint,
  type SoTronProductLineInput
} from './thanhPham';
import { parseLocalizedNumber, parseInputNumber } from '../../utils';

export function formatTpAreaM2(value: number): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 4,
    maximumFractionDigits: 4
  }).format(value);
}

export function formatTpNumber(value: number, fractionDigits = 12): string {
  return new Intl.NumberFormat('en-US', {
    useGrouping: false,
    maximumFractionDigits: fractionDigits
  }).format(value);
}

export function parseTpNumber(value: unknown): number {
  return parseLocalizedNumber(value);
}

/**
 * Đọc ô quy đổi kg / m² / m dài của dòng phiếu thành phẩm.
 * Các ô này do formatTpNumber / formatTpAreaM2 ghi: chấm luôn là thập phân ("619.272" = 619,272 kg),
 * nên không được đọc bằng parser VN (sẽ ra 619272). Phẩy đứng một mình chỉ có khi người dùng gõ
 * kiểu Việt ("619,272") nên cũng là thập phân.
 */
export function parseTpLineNumber(value: unknown): number {
  const text = String(value ?? '').trim().replace(/\s/g, '');
  return parseTpNumber(/^-?\d*,\d*$/.test(text) ? text.replace(',', '.') : text);
}

export type SoTronOptionForTp = {
  id: string;
  label: string;
  ngay: string;
  ca: string;
  ma_may: string;
  ten_may: string;
  bang_san_pham: (SoTronProductLineInput & {
    ma_lenh_sx: string;
    san_pham_id: string;
    kg_1_sp: number;
    m2_1_sp: number;
    m_dai_1_sp: number;
  })[];
};

export function formatSoTronOptionLabel(row: {
  id?: string;
  ngay?: string;
  ca?: string;
  ma_may?: string;
  ten_may?: string;
}): string {
  const ngay = String(row.ngay || '').slice(0, 10);
  const [y, m, d] = ngay.split('-');
  const ngayVn = y && m && d ? `${d}/${m}/${y}` : ngay;
  const may = String(row.ten_may || row.ma_may || '').trim() || '—';
  const ca = String(row.ca || '').trim() || '—';
  return `${ngayVn} · ${may} · ${ca}`;
}

export function mapSoTronApiRecords(records: unknown[]): SoTronOptionForTp[] {
  return (Array.isArray(records) ? records : [])
    .map((raw): SoTronOptionForTp | null => {
      if (!raw || typeof raw !== 'object') return null;
      const row = raw as Record<string, unknown>;
      const id = String(row.id ?? '').trim();
      if (!id) return null;
      const bang = Array.isArray(row.bang_san_pham) ? row.bang_san_pham : [];
      const products: SoTronOptionForTp['bang_san_pham'] = bang.map(item => {
        const line = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return {
          soTronId: id,
          ma_lenh_sx: String(line.ma_lenh_sx ?? row.ma_lenh_sx ?? '').trim(),
          san_pham_id: String(line.san_pham_id ?? '').trim(),
          kg_1_sp: parseLocalizedNumber(line.kg_1_sp ?? 0) || 0,
          m2_1_sp: parseLocalizedNumber(line.m2_1_sp ?? 0) || 0,
          m_dai_1_sp: parseLocalizedNumber(line.m_dai_1_sp ?? 0) || 0,
          ma_sp: String(line.ma_sp ?? '').trim(),
          ten_sp: String(line.ten_sp ?? '').trim(),
          so_luong: line.so_luong as string | number | null,
          trong_luong: line.trong_luong as string | number | null,
          tong_m2: (line.tong_m2 ?? line.so_m2) as string | number | null,
          tong_m_dai: (line.tong_m_dai ?? line.so_m_dai) as string | number | null,
          trong_luong_kg_tam: line.trong_luong_kg_tam as string | number | null,
          trong_luong_kg_cuon: line.trong_luong_kg_cuon as string | number | null,
          dvt: String(line.dvt ?? line.don_vi ?? '').trim(),
          nhom_vthh: String(line.nhom_vthh ?? '').trim()
        };
      });
      return {
        id,
        label: formatSoTronOptionLabel(row),
        ngay: String(row.ngay ?? '').slice(0, 10),
        ca: String(row.ca ?? '').trim(),
        ma_may: String(row.ma_may ?? '').trim(),
        ten_may: String(row.ten_may ?? '').trim(),
        bang_san_pham: products
      };
    })
    .filter((row): row is SoTronOptionForTp => Boolean(row));
}

export function filterSoTronByShifts(
  options: SoTronOptionForTp[],
  ngay: string,
  shifts: string[]
): SoTronOptionForTp[] {
  const date = String(ngay || '').slice(0, 10);
  const shiftSet = new Set(shifts.map(s => String(s || '').trim().toLowerCase()).filter(Boolean));
  return options.filter(opt => {
    if (date && opt.ngay !== date) return false;
    if (shiftSet.size === 0) return true;
    return shiftSet.has(opt.ca.toLowerCase());
  });
}

export function buildTpLinesFromSelectedSoTron(
  options: SoTronOptionForTp[],
  selectedIds: string[],
  catalogHints: ProductConversionHint[] = []
) {
  const selected = new Set(selectedIds);
  const lines = options
    .filter(opt => selected.has(opt.id))
    .flatMap(opt => opt.bang_san_pham);
  return mergeSoTronProductsByMaTen(lines, catalogHints);
}

/**
 * Tên sản xuất của dòng nạp từ Sổ trộn: tên trên chính dòng sổ trộn → dòng lệnh SX → danh mục.
 * Danh mục đứng cuối vì cùng mã có nhiều quy cách (30m, 3.56m, màu / tem…), danh mục chỉ giữ một tên.
 */
export function soTronLineProductionName(
  line: { ma_sp?: string | null; ten_sp?: string | null },
  orderLine?: { productionName?: string; name?: string },
  catalog?: { productionName?: string; name?: string }
): string {
  const code = String(line.ma_sp || '').trim();
  const own = String(line.ten_sp || '').trim();
  // Sổ trộn cũ có thể để mã sản phẩm ở ô tên — khi đó coi như chưa có tên.
  const ownName = own.toLocaleLowerCase('vi') === code.toLocaleLowerCase('vi') ? '' : own;
  return [ownName, orderLine?.productionName, orderLine?.name, catalog?.productionName, catalog?.name, own]
    .map(value => String(value || '').trim())
    .find(Boolean) || '';
}

export function tpLineMetricsFromQuantity(
  quantityText: string,
  kgPerUnit: number,
  m2PerUnit: number,
  mDaiPerUnit: number
) {
  // Ô số lượng theo kiểu VN ("1,5"; "1.500"), phải đọc giống lúc lưu phiếu.
  const quantity = parseInputNumber(quantityText || '');
  const qty = Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
  // Keep the same precision as the source Sổ trộn; the shared inventory helper
  // rounds to 3 decimals, which would truncate values such as 269.0688 kg.
  const metrics = {
    weightKg: qty * Math.max(0, kgPerUnit || 0),
    m2: qty * Math.max(0, m2PerUnit || 0),
    mDai: qty * Math.max(0, mDaiPerUnit || 0)
  };
  return {
    quantity: qty > 0 ? String(qty) : quantityText,
    weightKg: metrics.weightKg > 0 ? formatTpNumber(metrics.weightKg) : '',
    areaM2: metrics.m2 > 0 ? formatTpAreaM2(metrics.m2) : '',
    lengthM: metrics.mDai > 0 ? formatTpNumber(metrics.mDai) : ''
  };
}

function normalizeMachineKey(value: string) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ');
}

/** Khớp máy lệnh SX với máy đã chọn (mã / tên / "mã · tên"). */
export function tpInboundMachineMatches(
  orderMachine: string,
  selectedMachine: string,
  machines: Array<{ code: string; name: string }> = []
): boolean {
  const ref = String(orderMachine || '').trim();
  const selected = String(selectedMachine || '').trim();
  if (!ref || ref === '-' || !selected) return false;

  const selectedKey = normalizeMachineKey(selected);
  const candidates = new Set<string>([selectedKey]);

  // Chỉ bung mã/tên của máy ĐÃ CHỌN (không thêm cả danh mục).
  for (const machine of machines) {
    const code = String(machine.code || '').trim();
    const name = String(machine.name || '').trim();
    const labels = [
      code && name ? `${code} · ${name}` : '',
      code && name ? `${code} - ${name}` : ''
    ].filter(Boolean);
    const keys = [code, name, ...labels].map(normalizeMachineKey).filter(Boolean);
    const isSelectedMachine = keys.some(key => key === selectedKey);
    if (!isSelectedMachine) continue;
    keys.forEach(key => candidates.add(key));
  }

  const orderKey = normalizeMachineKey(ref);
  return [...candidates].some(key => key === orderKey);
}

export type TpInboundLenhSxOption = {
  orderCode: string;
  machine: string;
  shift?: string;
  status?: string;
  startDate: string;
  endDate?: string;
  lines: Array<{
    code: string;
    name: string;
    productionName?: string;
    /** Mã AMIS (ma_sp trên phiếu chính là mã AMIS). */
    amisCode?: string;
    unit: string;
    quantity: number | null;
    weightKg?: number | null;
    areaM2?: number | null;
    lengthM?: number | null;
    kgPerUnit?: number | null;
    m2PerUnit?: number | null;
    mDaiPerUnit?: number | null;
    /** Nhân viên kinh doanh phụ trách dòng, suy từ đơn hàng gốc của lệnh SX. */
    salesEmployee?: string;
    /** Khách hàng của dòng đơn hàng gốc (tương thích lệnh SX cũ). */
    customer?: string;
    /** Mã đơn hàng của dòng lệnh SX (`san_pham[].ma_don_hang`). */
    orderRef?: string;
    /** `san_pham[].san_pham_id` — khớp đúng dòng trong đơn hàng. */
    productId?: string;
  }>;
  /** Mã đơn hàng ghi trên lệnh (`lenh_sx.ma_don_hang`, có thể nhiều mã). */
  orderRefs?: string[];
};

/** Lọc lệnh SX theo ngày lọc + danh sách máy (ngày nằm trong [bắt đầu, kết thúc]). */
export function filterLenhSxForTpInbound(
  orders: TpInboundLenhSxOption[],
  dateIso: string,
  selectedMachines: string | string[],
  machines: Array<{ code: string; name: string }> = []
): TpInboundLenhSxOption[] {
  const ngay = String(dateIso || '').trim().slice(0, 10);
  const machineList = (Array.isArray(selectedMachines) ? selectedMachines : [selectedMachines])
    .map(item => String(item || '').trim())
    .filter(Boolean);
  if (!ngay || machineList.length === 0) return [];

  return orders.filter(order => {
    const start = String(order.startDate || '').slice(0, 10);
    const end = String(order.endDate || order.startDate || '').slice(0, 10);
    if (start && ngay < start) return false;
    if (end && ngay > end) return false;
    if (!start && !end) return false;
    const matchedMachine = machineList.some(machine =>
      tpInboundMachineMatches(order.machine, machine, machines)
    );
    if (!matchedMachine) return false;
    return order.lines.some(line => String(line.code || '').trim() || String(line.name || '').trim());
  });
}

/** Chuẩn hóa text để so khóa variant (mã / tên ghép / ĐVT): bỏ khoảng trắng thừa, không phân biệt hoa thường. */
function normalizeVariantText(value: unknown): string {
  return String(value || '')
    .trim()
    .toLocaleLowerCase('vi')
    .replace(/\s+/g, ' ');
}

/** Lượng hóa hệ số 1 SP để so khóa variant (tránh lệch float rác). */
function quantizePerUnit(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return '';
  return String(Math.round(n * 1_000_000) / 1_000_000);
}

/**
 * Khóa gộp variant: cùng mã nhưng khác tên ghép (mét cắt / specs) hoặc khác ĐVT /
 * hệ số 1 SP là 2 variant khác nhau, KHÔNG được gộp (mỗi variant một dòng phiếu).
 * Chỉ gộp khi toàn bộ đặc trưng trùng nhau (cùng variant ở nhiều lệnh SX).
 */
export function tpInboundVariantKey(line: {
  code: string;
  productionName: string;
  unit: string;
  kgPerUnit: number;
  m2PerUnit: number;
  mDaiPerUnit: number;
}): string {
  return [
    normalizeVariantText(line.code),
    normalizeVariantText(line.productionName),
    normalizeVariantText(line.unit),
    quantizePerUnit(line.kgPerUnit),
    quantizePerUnit(line.m2PerUnit),
    quantizePerUnit(line.mDaiPerUnit)
  ].join('|');
}

/** Gộp SP từ các lệnh SX đã chọn (khóa theo variant). name = tên bán hàng, productionName = tên SX. */
export function mergeProductsFromLenhSx(
  orders: TpInboundLenhSxOption[]
): Array<{
  code: string;
  name: string;
  productionName: string;
  amisCode?: string;
  salesEmployee: string;
  customer: string;
  unit: string;
  quantity: number;
  weightKg: number;
  areaM2: number;
  lengthM: number;
  kgPerUnit: number;
  m2PerUnit: number;
  mDaiPerUnit: number;
}> {
  const merged = new Map<
    string,
    {
      code: string;
      name: string;
      productionName: string;
      amisCode?: string;
      salesEmployee: string;
      customer: string;
      unit: string;
      quantity: number;
      weightKg: number;
      areaM2: number;
      lengthM: number;
      kgPerUnit: number;
      m2PerUnit: number;
      mDaiPerUnit: number;
    }
  >();
  for (const order of orders) {
    for (const line of order.lines) {
      const code = String(line.code || '').trim();
      if (!code) continue;
      const qty = Number(line.quantity);
      const productionName =
        String(line.productionName || '').trim() || String(line.name || '').trim() || code;
      // Tên bán hàng giữ ở name, tên SX giữ ở productionName — không gộp 2 ô làm một.
      const name = String(line.name || '').trim() || productionName;
      const amisCode = String((line as { amisCode?: unknown }).amisCode || '').trim() || undefined;
      const unit = String(line.unit || '').trim();
      const weightKg = Number(line.weightKg) > 0 ? Number(line.weightKg) : 0;
      const areaM2 = Number(line.areaM2) > 0 ? Number(line.areaM2) : 0;
      const lengthM = Number(line.lengthM) > 0 ? Number(line.lengthM) : 0;
      const kgPerUnit = Number(line.kgPerUnit) > 0 ? Number(line.kgPerUnit) : 0;
      const m2PerUnit = Number(line.m2PerUnit) > 0 ? Number(line.m2PerUnit) : 0;
      const mDaiPerUnit = Number(line.mDaiPerUnit) > 0 ? Number(line.mDaiPerUnit) : 0;
      const salesEmployee = String(line.salesEmployee || '').trim();
      const customer = String(line.customer || '').trim();
      // Giữ phân biệt theo nhân viên để không gộp sản lượng phụ trách bởi người khác.
      const key =
        tpInboundVariantKey({ code, productionName, unit, kgPerUnit, m2PerUnit, mDaiPerUnit }) +
        '|' +
        normalizeVariantText(salesEmployee) + '|' + normalizeVariantText(customer);
      const existing = merged.get(key);
      if (existing) {
        if (Number.isFinite(qty) && qty > 0) existing.quantity += qty;
        existing.weightKg += weightKg;
        existing.areaM2 += areaM2;
        existing.lengthM += lengthM;
      } else {
        merged.set(key, {
          code,
          name,
          productionName,
          amisCode,
          salesEmployee,
          customer,
          unit,
          quantity: Number.isFinite(qty) && qty > 0 ? qty : 0,
          weightKg,
          areaM2,
          lengthM,
          kgPerUnit,
          m2PerUnit,
          mDaiPerUnit
        });
      }
    }
  }

  return [...merged.values()]
    .map(row => {
      const qty = row.quantity > 0 ? row.quantity : 0;
      const kgPerUnit =
        row.kgPerUnit > 0 ? row.kgPerUnit : qty > 0 && row.weightKg > 0 ? row.weightKg / qty : 0;
      const m2PerUnit =
        row.m2PerUnit > 0 ? row.m2PerUnit : qty > 0 && row.areaM2 > 0 ? row.areaM2 / qty : 0;
      const mDaiPerUnit =
        row.mDaiPerUnit > 0 ? row.mDaiPerUnit : qty > 0 && row.lengthM > 0 ? row.lengthM / qty : 0;
      return {
        ...row,
        kgPerUnit,
        m2PerUnit,
        mDaiPerUnit
      };
    })
    .sort(
      (a, b) =>
        a.code.localeCompare(b.code, 'vi') || a.productionName.localeCompare(b.productionName, 'vi')
    );
}

/* ───────── Nhân viên kinh doanh theo dòng lệnh SX ─────────
 * Nhân viên lấy từ đơn hàng gốc (`don_hang.nhan_vien`). Mỗi dòng `lenh_sx.san_pham[]`
 * mang `ma_don_hang` + `san_pham_id` để tra đúng dòng và đơn hàng.
 */

export type OrderSalesEmployeeLine = { productId: string; productCode: string; salesEmployee: string; customer: string };
export type OrderSalesEmployeeEntry = { salesEmployee: string; customer: string; lines: OrderSalesEmployeeLine[] };
export type OrderSalesEmployeeIndex = Map<string, OrderSalesEmployeeEntry>;

function orderKey(value: unknown): string {
  return String(value || '').trim().toUpperCase();
}

/** Tách nhiều mã đơn hàng ghi trên một lệnh (`DH001, DH002`). */
export function splitOrderRefs(value: unknown): string[] {
  return String(value || '')
    .split(/[,;|/\s]+/)
    .map(item => item.trim())
    .filter(Boolean);
}

function readJsonArray(value: unknown): Record<string, unknown>[] {
  let raw = value;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  return Array.isArray(raw)
    ? raw.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    : [];
}

/** Chỉ mục mã đơn hàng → nhân viên kinh doanh từ `/api/don-hang`. */
export function buildOrderSalesEmployeeIndex(orders: unknown[]): OrderSalesEmployeeIndex {
  const index: OrderSalesEmployeeIndex = new Map();
  for (const raw of Array.isArray(orders) ? orders : []) {
    if (!raw || typeof raw !== 'object') continue;
    const order = raw as Record<string, unknown>;
    const code = orderKey(order.ma_don_hang);
    if (!code) continue;
    const lines = readJsonArray(order.san_pham).map(line => ({
      productId: String(line.san_pham_id ?? '').trim(),
      productCode: String(line.ma_sp ?? line.ma_hang ?? '').trim(),
      salesEmployee: String(line.nhan_vien_kinh_doanh ?? line.nhan_vien ?? '').trim(),
      customer: String(line.khach_hang ?? '').trim()
    }));
    index.set(code, {
      salesEmployee: String(order.nhan_vien_kinh_doanh ?? order.nhan_vien ?? '').trim(),
      customer: String(order.khach_hang ?? '').trim(),
      lines
    });
  }
  return index;
}

/** Khách hàng của một dòng lệnh SX: ưu tiên khách ghi trên dòng, sau đó tra đơn hàng gốc. */
export function resolveLenhSxLineSalesEmployee(
  line: { code?: string; salesEmployee?: string; orderRef?: string; productId?: string },
  lenhOrderRefs: string[],
  index: OrderSalesEmployeeIndex
): string {
  const own = String(line.salesEmployee || '').trim();
  if (own) return own;
  const refs = line.orderRef ? splitOrderRefs(line.orderRef) : lenhOrderRefs;
  const productId = String(line.productId || '').trim();
  const code = String(line.code || '').trim().toLowerCase();
  for (const ref of refs) {
    const entry = index.get(orderKey(ref));
    if (!entry) continue;
    const byId = productId ? entry.lines.find(item => item.productId === productId) : undefined;
    if (byId) return byId.salesEmployee || entry.salesEmployee;
    const byCode = code ? entry.lines.filter(item => item.productCode.toLowerCase() === code) : [];
    if (byCode.length > 0) return byCode.find(item => item.salesEmployee)?.salesEmployee || entry.salesEmployee;
    if (refs.length === 1) return entry.salesEmployee;
  }
  return '';
}

/** Điền nhân viên kinh doanh cho từng dòng lệnh SX (không đổi dữ liệu gốc). */
export function enrichLenhSxSalesEmployees<T extends TpInboundLenhSxOption>(
  orders: T[],
  index: OrderSalesEmployeeIndex
): T[] {
  if (index.size === 0) return orders;
  const customerIndex = buildCustomerIndexFromSalesIndex(index);
  return orders.map(order => {
    const refs = order.orderRefs && order.orderRefs.length > 0 ? order.orderRefs : [];
    return {
      ...order,
      lines: order.lines.map(line => ({
        ...line,
        salesEmployee: resolveLenhSxLineSalesEmployee(line, refs, index) || line.salesEmployee || '',
        customer: resolveLenhSxLineCustomer(line, refs, customerIndex) || line.customer || ''
      }))
    };
  });
}

function buildCustomerIndexFromSalesIndex(index: OrderSalesEmployeeIndex): OrderCustomerIndex {
  return new Map([...index].map(([code, entry]) => [code, {
    customer: entry.customer,
    lines: entry.lines.map(line => ({ productId: line.productId, productCode: line.productCode, customer: line.customer }))
  }]));
}

/** Các khách hàng khác nhau của cùng một SP trong các lệnh đã chọn (ưu tiên khớp cả tên SX). */
export function salesEmployeesForTpLine(
  orders: TpInboundLenhSxOption[],
  line: { code: string; productionName?: string }
): string[] {
  const code = String(line.code || '').trim().toLowerCase();
  if (!code) return [];
  const sxName = normalizeVariantText(line.productionName);
  const same = orders
    .flatMap(order => order.lines)
    .filter(item => String(item.code || '').trim().toLowerCase() === code);
  const exact = sxName
    ? same.filter(item => normalizeVariantText(item.productionName || item.name) === sxName)
    : [];
  const pool = exact.length > 0 ? exact : same;
  return [...new Set(pool.map(item => String(item.salesEmployee || '').trim()).filter(Boolean))];
}

// Các helper khách hàng còn được import bởi tiện ích cũ và bộ typecheck; luồng nhập TP mới
// dùng helper nhân viên kinh doanh ở trên.
export type OrderCustomerLine = { productId: string; productCode: string; customer: string };
export type OrderCustomerEntry = { customer: string; lines: OrderCustomerLine[] };
export type OrderCustomerIndex = Map<string, OrderCustomerEntry>;

export function buildOrderCustomerIndex(orders: unknown[]): OrderCustomerIndex {
  const index: OrderCustomerIndex = new Map();
  for (const raw of Array.isArray(orders) ? orders : []) {
    if (!raw || typeof raw !== 'object') continue;
    const order = raw as Record<string, unknown>;
    const code = orderKey(order.ma_don_hang);
    if (!code) continue;
    const lines = readJsonArray(order.san_pham).map(line => ({
      productId: String(line.san_pham_id ?? '').trim(),
      productCode: String(line.ma_sp ?? line.ma_hang ?? '').trim(),
      customer: String(line.khach_hang ?? '').trim()
    }));
    index.set(code, { customer: String(order.khach_hang ?? '').trim(), lines });
  }
  return index;
}

export function resolveLenhSxLineCustomer(
  line: { code?: string; customer?: string; orderRef?: string; productId?: string },
  lenhOrderRefs: string[],
  index: OrderCustomerIndex
): string {
  const own = String(line.customer || '').trim();
  if (own) return own;
  const refs = line.orderRef ? splitOrderRefs(line.orderRef) : lenhOrderRefs;
  const productId = String(line.productId || '').trim();
  const code = String(line.code || '').trim().toLowerCase();
  for (const ref of refs) {
    const entry = index.get(orderKey(ref));
    if (!entry) continue;
    const byId = productId ? entry.lines.find(item => item.productId === productId) : undefined;
    if (byId) return byId.customer || entry.customer;
    const byCode = code ? entry.lines.filter(item => item.productCode.toLowerCase() === code) : [];
    if (byCode.length > 0) return byCode.find(item => item.customer)?.customer || entry.customer;
    if (refs.length === 1) return entry.customer;
  }
  return '';
}

export function enrichLenhSxCustomers(
  orders: TpInboundLenhSxOption[],
  index: OrderCustomerIndex
): TpInboundLenhSxOption[] {
  if (index.size === 0) return orders;
  return orders.map(order => ({
    ...order,
    lines: order.lines.map(line => ({
      ...line,
      customer: resolveLenhSxLineCustomer(line, order.orderRefs || [], index) || line.customer || ''
    }))
  }));
}

export function customersForTpLine(
  orders: TpInboundLenhSxOption[],
  line: { code: string; productionName?: string }
): string[] {
  const code = String(line.code || '').trim().toLowerCase();
  if (!code) return [];
  const sxName = normalizeVariantText(line.productionName);
  const same = orders.flatMap(order => order.lines).filter(item => String(item.code || '').trim().toLowerCase() === code);
  const exact = sxName ? same.filter(item => normalizeVariantText(item.productionName || item.name) === sxName) : [];
  const pool = exact.length > 0 ? exact : same;
  return [...new Set(pool.map(item => String(item.customer || '').trim()).filter(Boolean))];
}
