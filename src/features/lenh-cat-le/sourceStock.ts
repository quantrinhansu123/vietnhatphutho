import { parseMeterLabel } from './logic';
import { cutStockKey, type CutStockRow } from './stockSuggestions';
import { buildMienCatalogIndex, computeMienStock, matchMienMovement, type KhoHangRegion, type MienCatalogIndex, type MienCatalogProduct, type MienMovement } from '../kho-hang/mienStock';
import { parseThanhPhamNumber } from '../phieu-xuat-nhap-kho/thanhPham';
import { seedProductionSpecs } from '../../utils/productProductionName';

export interface SourceStockItem {
  region?: KhoHangRegion;
  productionName?: string;
  key: string;
  id: string;
  tenKho: string;
  loaiKho: string;
  nhomVthh: string;
  maSp: string;
  maAmis: string;
  maSpCu: string;
  isVariant: boolean;
  tenSp: string;
  tenGoc: string;
  donVi: string;
  doLi: string;
  doDayM: string;
  doDaiM: string;
  kgPerUnit: number;
  m2PerUnit: number;
  mDaiPerUnit: number | null;
  mDaiSource: 'coeff' | 'spec' | 'missing';
  tonDauSl: number;
  nhapSl: number;
  xuatSl: number;
  tonCuoiSl: number;
  tonCuoiKg: number;
  tonCuoiM2: number;
  tonCuoiMeters: number | null;
  totalMetersSource: 'ledger' | 'computed' | 'missing';
  missingConversion: boolean;
  /** Ngày (YYYY-MM-DD) của lô nhập cũ nhất còn tồn theo FIFO. Trống = tồn đầu / không có phiếu nhập. */
  ngayNhapCu: string;
  raw: CutStockRow;
}

/**
 * Ngày nhập của lô cũ nhất còn tồn cho từng sản phẩm (FIFO): xuất kho trừ dần từ lô nhập cũ nhất.
 * Khóa: `${miền}::${id sản phẩm}`.
 */
export function oldestRemainingImportDates(
  index: MienCatalogIndex, movements: MienMovement[], to: string
): Map<string, string> {
  const lots = new Map<string, Array<{ date: string; qty: number }>>();
  const issued = new Map<string, number>();
  for (const movement of movements) {
    const date = String(movement.ngay_phieu || '').slice(0, 10);
    if (!date || (to && date > to)) continue;
    const match = matchMienMovement(index, movement);
    if (match.kind !== 'ok') continue;
    const key = `${match.entry.region}::${match.entry.product.id}`;
    const qty = Math.max(0, parseThanhPhamNumber(movement.so_luong));
    if (String(movement.loai_phieu || '').trim().toLowerCase() === 'xuat') {
      issued.set(key, (issued.get(key) || 0) + qty);
    } else {
      if (!lots.has(key)) lots.set(key, []);
      lots.get(key)!.push({ date, qty });
    }
  }
  const result = new Map<string, string>();
  for (const [key, list] of lots) {
    list.sort((a, b) => a.date.localeCompare(b.date));
    let toConsume = issued.get(key) || 0;
    for (const lot of list) {
      const left = lot.qty - Math.min(lot.qty, toConsume);
      toConsume = Math.max(0, toConsume - lot.qty);
      if (left > 1e-9) { result.set(key, lot.date); break; }
    }
  }
  return result;
}

/** Đọc hai danh mục miền và ghép phiếu theo định danh duy nhất trên cả hai miền. */
export async function fetchRegionalSourceStockPeriod(
  params: { from: string; to: string; tenKho?: string }, request: typeof fetch = fetch
): Promise<{ rows: SourceStockItem[]; unmatched: number; ambiguous: number }> {
  if (!params.from || !params.to || params.from > params.to) throw new Error('Vui lòng chọn khoảng ngày hợp lệ.');
  const loadCatalog = async (region: KhoHangRegion, table: string) => {
    const response = await request(`/api/san-pham?format=table&mien=${encodeURIComponent(region)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Không tải được danh mục ${region}.`);
    if (!Array.isArray(data.sourceTables) || data.sourceTables.length !== 1 || data.sourceTables[0] !== table) throw new Error(`Sai nguồn danh mục ${region}.`);
    return (Array.isArray(data.products) ? data.products : []) as Array<MienCatalogProduct & Record<string, unknown>>;
  };
  const [north, south, response] = await Promise.all([
    loadCatalog('Miền Bắc', 'san_pham_mb'), loadCatalog('Miền Nam', 'san_pham_mn'),
    request(`/api/kho-hang/phieu-san-pham?to=${encodeURIComponent(params.to)}`)
  ]);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không tải được phiếu kho.');
  const catalogs = { 'Miền Bắc': north, 'Miền Nam': south };
  const movements = (Array.isArray(data.movements) ? data.movements : []) as MienMovement[];
  const index = buildMienCatalogIndex(catalogs);
  let unmatched = 0, ambiguous = 0;
  const warehouses = new Set<string>();
  for (const movement of movements) {
    const match = matchMienMovement(index, movement);
    if (match.kind === 'none') unmatched++;
    else if (match.kind === 'ambiguous') ambiguous++;
    else if (String(movement.ten_kho || '').trim()) warehouses.add(String(movement.ten_kho).trim());
  }
  const selected = String(params.tenKho || '').trim();
  const scopes = selected ? [selected] : [...warehouses, ''];
  const rows: SourceStockItem[] = [];
  for (const kho of scopes) {
    const relevant = movements.filter(movement => String(movement.ten_kho || '').trim().toLocaleLowerCase('vi') === kho.toLocaleLowerCase('vi'));
    const stock = computeMienStock(catalogs, relevant, { from: params.from, to: params.to });
    const oldestDates = oldestRemainingImportDates(index, relevant, params.to);
    for (const region of ['Miền Bắc', 'Miền Nam'] as const) {
      const byId = new Map(catalogs[region].map(product => [String(product.id), product]));
      for (const balance of stock.rows[region]) {
        const product = byId.get(balance.id)!;
        if (kho && !balance.kho.length) continue;
        const unit = String(product.don_vi || '').toLocaleLowerCase('vi');
        const directWeight = unit === 'cuộn' ? product.trong_luong_kg_cuon : product.trong_luong_kg_tam ?? product.trong_luong_kg_cay;
        const weight = Number(directWeight) > 0 ? Number(directWeight)
          : (Number(product.trong_luong_kg_m2) > 0 && Number(product.kho_dien_tich) > 0
            ? Number(product.trong_luong_kg_m2) * Number(product.kho_dien_tich) : 0);
        // Tồn đầu danh mục chưa gắn kho: chỉ cộng vào dòng không có kho,
        // không phân bổ sang một kho cụ thể hay lặp lại cho mọi kho.
        const openingQty = kho ? 0 : Number(product.ton_dau_ky) || 0;
        const areaPerUnit = Number(product.kho_dien_tich) || 0;
        const openingArea = unit === 'm2' || unit === 'm²' ? openingQty : openingQty * areaPerUnit;
        const openingWeight = openingQty * (Number(weight) || 0);
        const openingLength = openingQty * (Number(product.kho_tam_dai ?? product.kho_cuon_dai) || 0);
        const withOpening = (metric: typeof balance.ton_dau) => ({
          ...metric, sl: metric.sl + openingQty, m2: metric.m2 + openingArea,
          kg: metric.kg + openingWeight, m_dai: metric.m_dai + openingLength
        });
        const raw = {
          ...product, id: balance.id, ten_kho: kho, loai_kho: 'san_pham',
          do_day_m: product.kho_rong_m ?? product.kho_tam_rong ?? product.kho_cuon_rong,
          do_dai_m: product.do_dai_m ?? product.met_dai ?? product.kho_tam_dai ?? product.kho_cuon_dai,
          trong_luong_kg_mot_sp: weight, so_m2_mot_sp: product.kho_dien_tich,
          so_m_dai_mot_sp: product.kho_tam_dai ?? product.kho_cuon_dai,
          ton_dau: withOpening(balance.ton_dau), nhap: balance.nhap, xuat: balance.xuat, ton_cuoi: withOpening(balance.ton_cuoi)
        } as unknown as CutStockRow;
        const ngayNhapCu = oldestDates.get(`${region}::${balance.id}`) || '';
        const item = normalizeSourceStockRows([{ ...raw, ngay_nhap_cu: ngayNhapCu }])[0];
        item.key = `${region}::${balance.id}::${kho}`;
        item.region = region;
        item.productionName = String(product.ten_san_xuat || '');
        rows.push(item);
      }
    }
  }
  return { rows, unmatched, ambiguous };
}

export interface SourceStockSummary {
  rowCount: number;
  totalSl: number;
  totalMeters: number;
  rowsMissingMeters: number;
  totalM2: number;
  totalKg: number;
}

function round3(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Math.sign(value) * 1e-12) * 1000) / 1000;
}

function normalizeSearchText(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ');
}

function normalizeKhoText(value: unknown): string {
  return normalizeSearchText(value);
}

/**
 * Chuẩn hóa danh sách dòng từ `/api/nhap-kho` (chế độ tồn kỳ).
 * Bảo toàn từng định danh theo `ten_kho + ma_sp + ten_sp + hệ số 1 SP`, không gộp dòng trùng mã khác kho/hệ số.
 */
export function normalizeSourceStockRows(rows: unknown[]): SourceStockItem[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((raw): raw is Record<string, unknown> => Boolean(raw && typeof raw === 'object'))
    .map(raw => {
      const row = raw as CutStockRow;
      const maSp = String(row.ma_sp ?? '').trim();
      const maAmis = String(row.ma_amis ?? '').trim();
      const maSpCu = String(row.ma_sp_cu ?? row.ma_amis_cu ?? '').trim();
      const isVariant =
        Boolean(maSpCu) &&
        maSpCu.toLocaleLowerCase('vi') !== (maSp || maAmis).toLocaleLowerCase('vi');
      const tenKho = String(row.ten_kho ?? '').trim();
      const loaiKho = String(row.loai_kho ?? '').trim();
      const nhomVthh = String(row.nhom_vthh ?? '').trim();
      const tenSp = String(row.ten_sp ?? '').trim();
      const tenGoc = String(row.ten_goc ?? '').trim();
      const donVi = String(row.don_vi ?? '').trim() || 'Tấm';
      const doLi = String(row.do_li ?? '').trim();
      const doDayM = String(row.do_day_m ?? '').trim();
      const doDaiM = String(row.do_dai_m ?? '').trim();

      const kgPerUnit = round3(Number(row.trong_luong_kg_mot_sp) || 0);
      const m2PerUnit = round3(Number(row.so_m2_mot_sp) || 0);
      const coeffLen = Number(row.so_m_dai_mot_sp);
      const specLen = parseMeterLabel(doDaiM);

      let mDaiPerUnit: number | null = null;
      let mDaiSource: SourceStockItem['mDaiSource'] = 'missing';
      if (Number.isFinite(coeffLen) && coeffLen > 0) {
        mDaiPerUnit = round3(coeffLen);
        mDaiSource = 'coeff';
      } else if (specLen !== null && specLen > 0) {
        mDaiPerUnit = round3(specLen);
        mDaiSource = 'spec';
      }

      const tonDau = (row.ton_dau && typeof row.ton_dau === 'object' ? row.ton_dau : {}) as Record<string, unknown>;
      const nhap = (row.nhap && typeof row.nhap === 'object' ? row.nhap : {}) as Record<string, unknown>;
      const xuat = (row.xuat && typeof row.xuat === 'object' ? row.xuat : {}) as Record<string, unknown>;
      const tonCuoi = (row.ton_cuoi && typeof row.ton_cuoi === 'object' ? row.ton_cuoi : {}) as Record<string, unknown>;

      const tonDauSl = round3(Number(tonDau.sl) || 0);
      const nhapSl = round3(Number(nhap.sl) || 0);
      const xuatSl = round3(Number(xuat.sl) || 0);
      const tonCuoiSl = round3(Number(tonCuoi.sl) || 0);
      const tonCuoiKg = round3(Number(tonCuoi.kg) || 0);
      const tonCuoiM2 = round3(Number(tonCuoi.m2) || 0);

      const ledgerMDaiRaw = tonCuoi.m_dai;
      const ledgerMDai = Number(ledgerMDaiRaw);
      const hasLedgerMDai =
        ledgerMDaiRaw !== null &&
        ledgerMDaiRaw !== undefined &&
        Number.isFinite(ledgerMDai) &&
        (Math.abs(ledgerMDai) > 1e-9 || tonCuoiSl === 0);

      let tonCuoiMeters: number | null = null;
      let totalMetersSource: SourceStockItem['totalMetersSource'] = 'missing';
      if (hasLedgerMDai) {
        tonCuoiMeters = round3(ledgerMDai);
        totalMetersSource = 'ledger';
      } else if (mDaiPerUnit !== null) {
        tonCuoiMeters = round3(tonCuoiSl * mDaiPerUnit);
        totalMetersSource = 'computed';
      }

      const missingConversion = !(kgPerUnit > 0) || !(m2PerUnit > 0) || mDaiPerUnit === null;

      return {
        key: cutStockKey(row),
        id: String(row.id ?? '').trim(),
        tenKho,
        loaiKho,
        nhomVthh,
        maSp,
        maAmis,
        maSpCu,
        isVariant,
        tenSp,
        tenGoc,
        donVi,
        doLi,
        doDayM,
        doDaiM,
        kgPerUnit,
        m2PerUnit,
        mDaiPerUnit,
        mDaiSource,
        tonDauSl,
        nhapSl,
        xuatSl,
        tonCuoiSl,
        tonCuoiKg,
        tonCuoiM2,
        tonCuoiMeters,
        totalMetersSource,
        missingConversion,
        ngayNhapCu: String(row.ngay_nhap_cu ?? '').trim().slice(0, 10),
        raw: row
      };
    });
}

/**
 * Lọc danh sách tồn nguồn theo từ khóa (có dấu/không dấu), kho và tùy chọn chỉ lấy tồn > 0.
 */
export function filterSourceStockRows(
  items: SourceStockItem[],
  filters: {
    query?: string;
    warehouse?: string;
    onlyPositive?: boolean;
  }
): SourceStockItem[] {
  const qNorm = normalizeSearchText(filters.query);
  const qRaw = String(filters.query ?? '').trim().toLocaleLowerCase('vi');
  const tokens = qNorm ? qNorm.split(' ').filter(Boolean) : [];
  const whNorm = normalizeKhoText(filters.warehouse);
  const onlyPositive = Boolean(filters.onlyPositive);

  return items.filter(item => {
    if (onlyPositive && !(item.tonCuoiSl > 1e-9)) return false;
    if (whNorm && normalizeKhoText(item.tenKho) !== whNorm) return false;
    if (!tokens.length && !qRaw) return true;

    const fields = [
      item.maSp,
      item.maSpCu,
      item.maAmis,
      item.tenSp,
      item.productionName,
      item.region,
      item.tenGoc,
      item.tenKho,
      item.nhomVthh,
      item.doLi,
      item.doDayM,
      item.doDaiM
    ];
    const haystackRaw = fields.map(v => String(v || '').toLocaleLowerCase('vi')).join(' ');
    if (qRaw && haystackRaw.includes(qRaw)) return true;
    const haystackNorm = normalizeSearchText(fields.join(' '));
    return tokens.every(token => haystackNorm.includes(token));
  });
}

export function summarizeSourceStock(items: SourceStockItem[]): SourceStockSummary {
  let totalSl = 0;
  let totalMeters = 0;
  let rowsMissingMeters = 0;
  let totalM2 = 0;
  let totalKg = 0;

  for (const item of items) {
    totalSl += item.tonCuoiSl;
    totalM2 += item.tonCuoiM2;
    totalKg += item.tonCuoiKg;
    if (item.tonCuoiMeters === null) {
      rowsMissingMeters += 1;
    } else {
      totalMeters += item.tonCuoiMeters;
    }
  }

  return {
    rowCount: items.length,
    totalSl: round3(totalSl),
    totalMeters: round3(totalMeters),
    rowsMissingMeters,
    totalM2: round3(totalM2),
    totalKg: round3(totalKg)
  };
}

/**
 * Tải tồn cuối kỳ từ `/api/nhap-kho` (sổ nhập/xuất thành phẩm).
 * Không đọc catalog `san_pham_mb/mn` và không tự ghi kho.
 */
export async function fetchSourceStockPeriod(
  params: {
    from: string;
    to: string;
    tenKho?: string;
    query?: string;
  },
  request: typeof fetch = fetch
): Promise<{
  rows: SourceStockItem[];
  rawRows: CutStockRow[];
  from: string;
  to: string;
}> {
  const from = String(params.from || '').trim();
  const to = String(params.to || '').trim();
  if (!from || !to) {
    throw new Error('Vui lòng chọn Từ ngày và Đến ngày để xem tồn cuối.');
  }
  if (from > to) {
    throw new Error('Từ ngày không được lớn hơn Đến ngày.');
  }

  const search = new URLSearchParams();
  search.set('from', from);
  search.set('to', to);
  const tenKho = String(params.tenKho || '').trim();
  if (tenKho) {
    search.set('ten_kho', tenKho);
    search.set('strict_kho', '1');
  }
  const q = String(params.query || '').trim();
  if (q) search.set('q', q);

  const response = await request(`/api/nhap-kho?${search.toString()}`);
  let data: Record<string, unknown>;
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    throw new Error('API tồn kho không trả về dữ liệu JSON hợp lệ.');
  }
  if (!response.ok) {
    throw new Error(String(data.error || `Không tải được tồn kho (${response.status}).`));
  }

  const rawRows = Array.isArray(data.rows) ? (data.rows as CutStockRow[]) : [];
  return {
    rows: normalizeSourceStockRows(rawRows),
    rawRows,
    from,
    to
  };
}

/** Kho có sổ tồn riêng dùng số dư theo kho, kể cả biến thể chưa ghép được danh mục miền. */
export async function fetchCutSuggestionStock(
  params: { from: string; to: string },
  request: typeof fetch = fetch
): Promise<SourceStockItem[]> {
  const warehouseGroups = [
    ['Kho Đặc', 'TP; PX Đặc'],
    ['Kho Rỗng', 'TP; PX Rỗng'],
    ['Kho Sóng', 'TP; PX Sóng']
  ] as const;
  const [regional, warehouseStocks] = await Promise.all([
    fetchRegionalSourceStockPeriod(params, request),
    Promise.all(warehouseGroups.map(async ([tenKho, group]) => ({
      group,
      rows: (await fetchSourceStockPeriod({ ...params, tenKho }, request)).rows
    })))
  ]);
  const dedicated = new Set(warehouseGroups.map(([name]) => normalizeKhoText(name)));
  const regionalByIdentity = new Map<string, SourceStockItem[]>();
  const identity = (item: SourceStockItem) => JSON.stringify([
    item.tenKho, item.maSp, item.productionName, item.donVi
  ].map(value => String(value ?? '').normalize('NFC').trim().toLocaleLowerCase('vi')));
  for (const item of regional.rows) {
    if (!dedicated.has(normalizeKhoText(item.tenKho))) continue;
    const key = identity(item);
    const matches = regionalByIdentity.get(key) ?? [];
    matches.push(item);
    regionalByIdentity.set(key, matches);
  }
  const physical = warehouseStocks.flatMap(({ group, rows }) => rows
    .filter(item => item.tonCuoiSl > 0)
    .map(item => {
      const productionName = String(item.raw.ten_san_xuat || item.tenSp).trim();
      const nhomVthh = item.nhomVthh || group;
      const specs = seedProductionSpecs({ tenSanXuat: productionName, maAmis: item.maAmis || item.maSp, nhomVthh });
      const matches = regionalByIdentity.get(identity({ ...item, productionName })) ?? [];
      return {
        ...item,
        key: JSON.stringify([item.key, productionName]),
        productionName,
        nhomVthh,
        ...(matches.length === 1 ? { region: matches[0].region } : {}),
        raw: {
          ...item.raw,
          nhom_vthh: nhomVthh,
          ten_goc: item.raw.ten_goc || specs.tenGoc,
          do_li: item.raw.do_li || specs.doLi,
          do_li_dm: item.raw.do_li_dm || specs.doLiDm,
          do_day_m: item.raw.do_day_m || specs.doDayM,
          do_dai_m: item.raw.do_dai_m || specs.doDaiM,
          mang: item.raw.mang || specs.mang,
          hang_phe: item.raw.hang_phe || specs.hangPhe
        }
      };
    }));
  return [
    ...regional.rows.filter(item => !dedicated.has(normalizeKhoText(item.tenKho))),
    ...physical
  ];
}
