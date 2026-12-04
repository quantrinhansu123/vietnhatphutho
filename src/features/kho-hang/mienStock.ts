/**
 * /kho-hang (tạm thời): hai tab Miền Bắc / Miền Nam.
 * Danh mục = `san_pham_mb` / `san_pham_mn` (qua GET /api/san-pham?format=table&mien=...).
 * Tồn đầu / Nhập / Xuất / Tồn = cộng từ phiếu kho thành phẩm, ghép theo định danh ổn định:
 *   1) `id_danh_muc` trên dòng phiếu (nếu có, loại danh mục là thành phẩm) = `id` dòng danh mục;
 *   2) `ma_sp + ten_sp + ten_san_xuat` (định danh unique của danh mục — KHÔNG dùng `ma_sp` đơn lẻ vì
 *      cùng mã có nhiều biến thể và 2 miền có thể trùng mã).
 * Dòng phiếu không ghép được duy nhất vào 1 sản phẩm của 1 miền thì KHÔNG tính vào tồn
 * (đếm vào `unmatched` / `ambiguous` để người dùng thấy).
 */
import {
  addTonKhoMetric,
  emptyTonKhoMetric,
  parseThanhPhamNumber,
  subTonKhoMetric,
  type TonKhoMetric
} from '../phieu-xuat-nhap-kho/thanhPham';

export const KHO_HANG_MIEN_TABS = [
  { region: 'Miền Bắc', table: 'san_pham_mb', label: 'Miền Bắc' },
  { region: 'Miền Nam', table: 'san_pham_mn', label: 'Miền Nam' }
] as const;

export type KhoHangRegion = (typeof KHO_HANG_MIEN_TABS)[number]['region'];
export type KhoHangRegionTable = (typeof KHO_HANG_MIEN_TABS)[number]['table'];

export type MienCatalogProduct = {
  id: string;
  ma_sp: string;
  ma_amis?: string | null;
  ten_sp: string;
  ten_san_xuat?: string | null;
  don_vi?: string | null;
  nhom_vthh?: string | null;
};

export type MienMovement = {
  id?: string;
  ma_phieu?: string;
  khach_hang?: string;
  kho_di?: string | null;
  kho_toi?: string | null;
  ma_phieu_chuyen?: string | null;
  may?: string | null;
  ly_do?: string | null;
  loai_nhap_kho?: string | null;
  don_vi?: string;
  ma_sp: string;
  ten_sp: string;
  ten_san_xuat?: string | null;
  id_danh_muc?: string | null;
  loai_danh_muc?: string | null;
  loai_phieu: string;
  ngay_phieu: string;
  ten_kho?: string | null;
  so_luong?: number | string | null;
  trong_luong_kg?: number | string | null;
  so_m2?: number | string | null;
  so_m_dai?: number | string | null;
  thanh_tien?: number | string | null;
  don_gia?: number | string | null;
};

export type MienStockRow = {
  id: string;
  region: KhoHangRegion;
  ma_sp: string;
  ten_sp: string;
  ten_san_xuat: string;
  don_vi: string;
  nhom_vthh: string;
  kho: string[];
  ton_dau: TonKhoMetric;
  nhap: TonKhoMetric;
  xuat: TonKhoMetric;
  ton_cuoi: TonKhoMetric;
};

export type MienStockResult = {
  rows: Record<KhoHangRegion, MienStockRow[]>;
  /** Số dòng phiếu (đến ngày `to`) không khớp sản phẩm nào của hai miền. */
  unmatched: number;
  /** Số dòng phiếu khớp nhiều hơn một sản phẩm (trùng định danh / trùng giữa hai miền). */
  ambiguous: number;
};

/** Loại danh mục trên phiếu được coi là thành phẩm (NVL = `kho_nvl` bị bỏ qua khi ghép theo id). */
const PRODUCT_CATALOG_KINDS = new Set(['san_pham', 'san_pham_mb', 'san_pham_mn']);

function norm(value: unknown): string {
  return String(value ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('vi');
}

/** Định danh ổn định: mã + tên bán + tên sản xuất (không dùng riêng `ma_sp`). */
export function mienProductIdentityKey(maSp: unknown, tenSp: unknown, tenSanXuat: unknown): string {
  return `${norm(maSp)}||${norm(tenSp)}||${norm(tenSanXuat)}`;
}

function nameOnlyKey(maSp: unknown, tenSp: unknown): string {
  return `${norm(maSp)}||${norm(tenSp)}`;
}

type IndexedProduct = { region: KhoHangRegion; product: MienCatalogProduct };

function pushIndex(map: Map<string, IndexedProduct[]>, key: string, entry: IndexedProduct) {
  const list = map.get(key);
  if (list) list.push(entry);
  else map.set(key, [entry]);
}

function movementMetric(row: MienMovement): TonKhoMetric {
  const amount = parseThanhPhamNumber(row.thanh_tien);
  const qty = Math.max(0, parseThanhPhamNumber(row.so_luong));
  return {
    sl: qty,
    kg: Math.max(0, parseThanhPhamNumber(row.trong_luong_kg)),
    m_dai: Math.max(0, parseThanhPhamNumber(row.so_m_dai)),
    m2: Math.max(0, parseThanhPhamNumber(row.so_m2)),
    tien: amount > 0 ? amount : qty * Math.max(0, parseThanhPhamNumber(row.don_gia))
  };
}

export type MienMatch =
  | { kind: 'ok'; entry: IndexedProduct }
  | { kind: 'ambiguous' }
  | { kind: 'none' };

export function buildMienCatalogIndex(catalogs: Record<KhoHangRegion, MienCatalogProduct[]>) {
  const byId = new Map<string, IndexedProduct[]>();
  const byIdentity = new Map<string, IndexedProduct[]>();
  const byNameOnly = new Map<string, IndexedProduct[]>();
  for (const { region } of KHO_HANG_MIEN_TABS) {
    for (const product of catalogs[region] || []) {
      const entry = { region, product };
      const id = String(product.id ?? '').trim();
      if (id) pushIndex(byId, id, entry);
      pushIndex(byIdentity, mienProductIdentityKey(product.ma_sp, product.ten_sp, product.ten_san_xuat), entry);
      pushIndex(byNameOnly, nameOnlyKey(product.ma_sp, product.ten_sp), entry);
    }
  }
  return { byId, byIdentity, byNameOnly };
}

export type MienCatalogIndex = ReturnType<typeof buildMienCatalogIndex>;

/** Ghép 1 dòng phiếu vào đúng 1 sản phẩm của đúng 1 miền; không chắc chắn thì không ghép. */
export function matchMienMovement(index: MienCatalogIndex, row: MienMovement): MienMatch {
  const catalogId = String(row.id_danh_muc ?? '').trim();
  if (catalogId && PRODUCT_CATALOG_KINDS.has(norm(row.loai_danh_muc))) {
    const hits = index.byId.get(catalogId) || [];
    const kind = norm(row.loai_danh_muc);
    const scoped = hits.filter(hit =>
      kind === 'san_pham' ||
      KHO_HANG_MIEN_TABS.some(tab => tab.table === kind && tab.region === hit.region)
    );
    if (scoped.length === 1) return { kind: 'ok', entry: scoped[0] };
    if (scoped.length > 1) return { kind: 'ambiguous' };
    // id không có trong danh mục miền: rơi xuống ghép theo định danh bên dưới.
  }

  const tenSx = norm(row.ten_san_xuat);
  const candidates = tenSx
    ? index.byIdentity.get(mienProductIdentityKey(row.ma_sp, row.ten_sp, row.ten_san_xuat)) || []
    // Phiếu cũ không lưu tên SX: chỉ chấp nhận khi mã + tên chỉ ra đúng 1 sản phẩm trên cả hai miền.
    : index.byNameOnly.get(nameOnlyKey(row.ma_sp, row.ten_sp)) || [];
  if (!norm(row.ma_sp) || !norm(row.ten_sp)) return { kind: 'none' };
  if (candidates.length === 1) return { kind: 'ok', entry: candidates[0] };
  if (candidates.length > 1) return { kind: 'ambiguous' };
  return { kind: 'none' };
}

export function computeMienStock(
  catalogs: Record<KhoHangRegion, MienCatalogProduct[]>,
  movements: MienMovement[],
  options: { from?: string | null; to?: string | null } = {}
): MienStockResult {
  const from = String(options.from || '').slice(0, 10);
  const to = String(options.to || '').slice(0, 10);
  const index = buildMienCatalogIndex(catalogs);

  type Acc = MienStockRow & { khoSet: Set<string> };
  const accByKey = new Map<string, Acc>();
  const rows = {} as Record<KhoHangRegion, MienStockRow[]>;
  const accList = {} as Record<KhoHangRegion, Acc[]>;
  for (const { region } of KHO_HANG_MIEN_TABS) {
    accList[region] = [];
    for (const product of catalogs[region] || []) {
      const acc: Acc = {
        id: String(product.id),
        region,
        ma_sp: String(product.ma_sp ?? '').trim(),
        ten_sp: String(product.ten_sp ?? '').trim(),
        ten_san_xuat: String(product.ten_san_xuat ?? '').trim(),
        don_vi: String(product.don_vi ?? '').trim(),
        nhom_vthh: String(product.nhom_vthh ?? '').trim(),
        kho: [],
        ton_dau: emptyTonKhoMetric(),
        nhap: emptyTonKhoMetric(),
        xuat: emptyTonKhoMetric(),
        ton_cuoi: emptyTonKhoMetric(),
        khoSet: new Set<string>()
      };
      accByKey.set(`${region}::${acc.id}`, acc);
      accList[region].push(acc);
    }
  }

  let unmatched = 0;
  let ambiguous = 0;
  for (const movement of movements) {
    const ngay = String(movement.ngay_phieu || '').slice(0, 10);
    if (!ngay || (to && ngay > to)) continue;
    const match = matchMienMovement(index, movement);
    if (match.kind === 'none') { unmatched += 1; continue; }
    if (match.kind === 'ambiguous') { ambiguous += 1; continue; }
    const acc = accByKey.get(`${match.entry.region}::${match.entry.product.id}`);
    if (!acc) { unmatched += 1; continue; }
    const metric = movementMetric(movement);
    const isXuat = String(movement.loai_phieu || '').trim().toLowerCase() === 'xuat';
    const kho = String(movement.ten_kho ?? '').trim();
    if (kho) acc.khoSet.add(kho);
    if (from && ngay < from) {
      acc.ton_dau = isXuat ? subTonKhoMetric(acc.ton_dau, metric) : addTonKhoMetric(acc.ton_dau, metric);
    } else if (isXuat) {
      acc.xuat = addTonKhoMetric(acc.xuat, metric);
    } else {
      acc.nhap = addTonKhoMetric(acc.nhap, metric);
    }
  }

  for (const { region } of KHO_HANG_MIEN_TABS) {
    rows[region] = accList[region].map(({ khoSet, ...acc }) => ({
      ...acc,
      kho: [...khoSet].sort((a, b) => a.localeCompare(b, 'vi')),
      ton_cuoi: subTonKhoMetric(addTonKhoMetric(acc.ton_dau, acc.nhap), acc.xuat)
    }));
  }
  return { rows, unmatched, ambiguous };
}
