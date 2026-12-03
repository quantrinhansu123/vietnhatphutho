import { parseMeterLabel } from './logic';
import { cutStockKey, type CutStockRow } from './stockSuggestions';

export interface SourceStockItem {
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
  raw: CutStockRow;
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
