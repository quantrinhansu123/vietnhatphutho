import { KHO_HANG_MIEN_TABS, type KhoHangRegion } from './mienStock';

export type InventoryCatalogKind = 'materials' | 'products';

/** Chuẩn hóa tên kho không phân biệt hoa/thường hay dấu tiếng Việt. */
export function normalizeWarehouseName(name: string): string {
  return String(name ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

/** True = kho vật tư (NVL, Nguyên vật liệu, Vật tư, Kho PC) — mirror `isVatTuKho` phía server. */
export function isNvlWarehouseName(name: string): boolean {
  const n = normalizeWarehouseName(name);
  if (!n) return false;
  if (n.includes('nvl') || n.includes('nguyen vat lieu') || n.includes('vat tu')) return true;
  return /(^|[\s_-])pc([\s_-]|$)/.test(n);
}

/** Phân loại kho sang giao diện Kho NVL hoặc Kho thành phẩm / kho khác. */
export function warehouseCatalogKind(name: string): InventoryCatalogKind {
  return isNvlWarehouseName(name) ? 'materials' : 'products';
}

export const NVL_CORE_WAREHOUSE_KEYS = [
  'kho nvl',
  'kho pc',
  'kho nvl phu',
  'kho nvl chinh'
] as const;

const NVL_WAREHOUSE_ROW_ORDER = ['kho pc', 'kho nvl phu', 'kho nvl chinh', 'kho nvl'];

/** Thứ tự kho khi xếp dòng NVL: PC → Phụ → Chính → Kho NVL chung → chưa gán / kho khác. */
export function compareNvlWarehouses(a: string, b: string): number {
  const rank = (name: string) => {
    const index = NVL_WAREHOUSE_ROW_ORDER.indexOf(normalizeWarehouseName(name));
    return index < 0 ? NVL_WAREHOUSE_ROW_ORDER.length : index;
  };
  return rank(a) - rank(b);
}

/** Kho NVL, Kho PC, Kho NVL Phụ, Kho NVL Chính — đúng bốn kho vật tư lõi trên /kho-nvl và /kho-hang. */
export function isNvlCoreWarehouse(name: string): boolean {
  return (NVL_CORE_WAREHOUSE_KEYS as readonly string[]).includes(normalizeWarehouseName(name));
}

/** Giữ tên gốc từ Quản lý kho theo thứ tự chuẩn: Kho NVL (toàn nhóm) → PC → Phụ → Chính. */
export function pickNvlCoreWarehouses(names: string[]): string[] {
  const byKey = new Map<string, string>();
  for (const name of names) {
    const trimmed = String(name ?? '').trim();
    if (!trimmed) continue;
    const key = normalizeWarehouseName(trimmed);
    if ((NVL_CORE_WAREHOUSE_KEYS as readonly string[]).includes(key) && !byKey.has(key)) {
      byKey.set(key, trimmed);
    }
  }
  return NVL_CORE_WAREHOUSE_KEYS.map(key => byKey.get(key)).filter((name): name is string => Boolean(name));
}

const PRODUCT_WAREHOUSE_PRIORITY = [
  'kho dac',
  'kho rong',
  'kho song',
  'kho nep',
  'kho thanh pham',
  'kho hang hoa',
  'kho tai che',
  'kho hang ton',
  'kho hang hong',
  'kho cong cu dung cu'
] as const;

const PRODUCT_PRIORITY_INDEX = new Map<string, number>(
  PRODUCT_WAREHOUSE_PRIORITY.map((key, index) => [key, index])
);

/** Sắp xếp các kho thành phẩm / kho khác theo thứ tự ưu tiên (Đặc, Rỗng, Sóng, Nẹp...) rồi A-Z tiếng Việt. */
export function sortKhoHangProductWarehouses(names: string[]): string[] {
  const deduped = new Map<string, string>();
  for (const raw of names) {
    const trimmed = String(raw ?? '').trim();
    if (!trimmed) continue;
    const key = normalizeWarehouseName(trimmed);
    if (!deduped.has(key)) deduped.set(key, trimmed);
  }

  return Array.from(deduped.entries())
    .sort(([keyA, labelA], [keyB, labelB]) => {
      const idxA = PRODUCT_PRIORITY_INDEX.get(keyA);
      const idxB = PRODUCT_PRIORITY_INDEX.get(keyB);
      if (idxA !== undefined && idxB !== undefined) return idxA - idxB;
      if (idxA !== undefined) return -1;
      if (idxB !== undefined) return 1;
      return labelA.localeCompare(labelB, 'vi');
    })
    .map(([, label]) => label);
}

export type KhoHangView =
  | { kind: 'mien'; region: KhoHangRegion }
  | { kind: 'materials'; warehouseName: string }
  | { kind: 'products'; warehouseName: string };

export interface KhoHangTabGroups {
  mienTabs: Array<(typeof KHO_HANG_MIEN_TABS)[number]>;
  nvlWarehouses: string[];
  productWarehouses: string[];
  defaultView: KhoHangView | null;
}

/** Tạo nhóm tab hiển thị cho `/kho-hang` theo quyền xem và danh sách kho trong `quan_ly_kho`. */
export function buildKhoHangTabGroups(params: {
  warehouses: string[];
  canViewProducts: boolean;
  canViewMaterials: boolean;
}): KhoHangTabGroups {
  const { warehouses, canViewProducts, canViewMaterials } = params;
  const mienTabs = canViewProducts ? [...KHO_HANG_MIEN_TABS] : [];
  const nvlWarehouses = canViewMaterials ? pickNvlCoreWarehouses(warehouses) : [];
  const productWarehouses = canViewProducts
    ? sortKhoHangProductWarehouses(warehouses.filter(name => warehouseCatalogKind(name) === 'products'))
    : [];

  let defaultView: KhoHangView | null = null;
  if (canViewProducts) {
    defaultView = { kind: 'mien', region: 'Miền Bắc' };
  } else if (nvlWarehouses.length > 0) {
    defaultView = { kind: 'materials', warehouseName: nvlWarehouses[0] };
  }

  return { mienTabs, nvlWarehouses, productWarehouses, defaultView };
}

/** Kiểm tra view đang chọn còn hợp lệ với nhóm tab hiện hành không. */
export function isKhoHangViewValid(view: KhoHangView | null, groups: KhoHangTabGroups): boolean {
  if (!view) return false;
  if (view.kind === 'mien') {
    return groups.mienTabs.some(tab => tab.region === view.region);
  }
  if (view.kind === 'materials') {
    return groups.nvlWarehouses.includes(view.warehouseName);
  }
  return groups.productWarehouses.includes(view.warehouseName);
}
