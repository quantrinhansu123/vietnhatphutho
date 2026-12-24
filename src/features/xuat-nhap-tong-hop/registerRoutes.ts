/**
 * Phiếu nhập / xuất tổng hợp.
 * Header không có tên kho chung. Kho hoặc máy nằm trên từng dòng / đích.
 * Ghi vế vào phieu_nhap_kho / phieu_xuat_kho. ten_kho không bao giờ là tên máy.
 */
import { isIsoDate } from '../../utils/isoDate';
import type { Express } from 'express';
import { nvlLabel } from '../../utils/nvlServerLabel';
import { findExceededMachinePriceGroup, machinePriceGroupKey } from './machineReturnPriceGroups';
import { isSxRelatedLoaiXuat, parseNvlPrice } from './model';
import { SlipConflictError, SlipTransaction, isTransactionKey, type SlipCommit } from './slipTransaction';
import { buildReturnLotPool, isReturnLoaiNhap, planReturnLots, type ReturnLotPool } from './returnLots';
import { isMachineOnlySlipRow, matchInboundRows, slipLegCode, splitSlipCodes, stockEffectsOf, sumEffects, type LedgerRow, type StockEffect } from './slipRevision';

type ChiPhiKemTheo = { ten: string; don_gia: number; thanh_tien: number };

type SlipLine = {
  code: string;
  name: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  lineAmount: number;
  chi_phi_kem_theo?: ChiPhiKemTheo[];
  lineNote?: string;
  materialClass: 'nvl_chinh' | 'nvl_phu' | 'chua_phan_loai';
  documentQuantity?: number;
  weightKg?: number;
  machine?: string;
  productionName?: string;
  nhomVthh?: string;
  tonDauCaMay?: number;
  actualWeightImageUrl?: string;
  actualWeightImagePublicId?: string;
  sourceInboundLineId?: string;
  sourceInboundSlipCode?: string;
};

type DetailLine = {
  material_id?: string;
  ma_hang: string;
  ten_hang: string;
  don_vi: string;
  so_luong: number;
  don_gia: number;
  thanh_tien: number;
  /** Chi phí kèm theo, độc lập với don_gia/thanh_tien của dòng. */
  chi_phi_kem_theo: ChiPhiKemTheo[];
  ghi_chu_dong?: string;
  quy_doi_kg: number | null;
  /** Tên NVL sản xuất (snapshot từng dòng, tra kho_nvl theo mã khi thiếu). */
  ten_nvl_sx: string;
  /** Nhập: kho hoặc nhà cung cấp lấy hàng (header). Xuất: nguồn riêng từng dòng (mới)
   *  hoặc kho lấy hàng ra (cũ, phiếu trước bản nguồn-dòng). */
  nguon_dong_loai: '' | 'kho' | 'may' | 'ncc';
  nguon_dong_id: string;
  nguon_dong_ten: string;
  /** Xuất kiểu mới: nguồn riêng từng dòng (ghi đè nguon_dong_* sau resolve). */
  src_loai?: string;
  src_id?: string;
  src_ten?: string;
  /** Ngày / ca riêng từng dòng (trống = theo ngày-ca header). */
  ngay_dong?: string;
  ca_dong?: string;
  /** Tồn đầu ca từng dòng (tham chiếu sổ trộn, sửa tay được). */
  ton_dau_ca?: number | null;
  /** Kho nhận hàng (nhập: kho đích trên header, copy xuống dòng). */
  kho_dong_id: string;
  kho_dong_ten: string;
  kho_dong_ma: string | null;
  kho_dong_vat_tu: boolean;
  /** Xuất: nơi xuất đến (giữ nguyên từ payload để không lẫn với hack cũ). */
  dich_dong_loai?: string;
  dich_dong_id?: string;
  /** Phân loại NVL trên lưới xuất (nvl_chinh / nvl_phu / chua_phan_loai). */
  phan_loai_nvl?: string;
  /** SL chứng từ (định mức), khác SL thực ở so_luong. */
  so_luong_ct?: number | null;
  nhom_vthh?: string;
  norm_kg_per_unit?: number | null;
  link_anh_can_thuc_te?: string;
  link_anh_can_thuc_te_public_id?: string;
  /** Lô nhập nguồn khi xuất từ kho (trừ tồn theo giá). */
  id_dong_nhap_nguon?: string;
  ma_phieu_nhap_nguon?: string;
  /** Nhập lại: người dùng xác nhận tạo lô mới vì kho chưa có lô nào của NVL. */
  lo_moi?: boolean;
  /** Return metadata: exact Sổ trộn snapshot used to check machine quantity. */
  so_tron_id?: string;
  /** Warehouse/price bucket shown to the operator; no export slip is selected. */
  ton_may_nhom_kho?: string;
};

/** Nguồn từng dòng của phiếu xuất: ưu tiên src_* (kiểu mới), null = dùng nguồn header (kiểu cũ). */
function xuatLineSrcOf(line: DetailLine): { loai: 'kho' | 'may'; id: string } | null {
  const kind = text(line.src_loai).toLowerCase();
  const id = text(line.src_id || line.src_ten);
  if ((kind === 'kho' || kind === 'may') && id) return { loai: kind, id };
  return null;
}

/** Đích từng dòng của phiếu xuất: ưu tiên dich_* (kiểu mới), fallback hack cũ + kho_dong. */
function xuatLineDestOf(line: DetailLine): { loai: 'kho' | 'may' | 'ncc' | 'phan_xuong'; id: string } {
  const kind = text(line.dich_dong_loai).toLowerCase();
  const id = text(line.dich_dong_id);
  if ((kind === 'kho' || kind === 'may' || kind === 'ncc' || kind === 'phan_xuong') && id) {
    return { loai: kind, id };
  }
  if (line.nguon_dong_loai === 'may' && line.nguon_dong_id) {
    return { loai: 'may', id: line.nguon_dong_id };
  }
  return { loai: 'kho', id: line.kho_dong_id };
}

const PHAN_XUONG_DEST = new Set(['Đặc', 'Sóng', 'Rỗng', 'Nẹp']);

function phanXuongParty(id: string): Party | { error: string } {
  const value = text(id);
  if (!PHAN_XUONG_DEST.has(value)) {
    return { error: 'Xuất đến phân xưởng phải là Đặc, Sóng, Rỗng hoặc Nẹp.' };
  }
  return { loai: 'phan_xuong', id: value, ten: `Phân xưởng ${value}`, maKho: null, vatTu: true };
}

function materialClassOf(value: unknown): 'nvl_chinh' | 'nvl_phu' | 'chua_phan_loai' {
  const raw = text(value).toLowerCase();
  if (raw === 'nvl_chinh' || raw === 'nvl_phu') return raw;
  return 'chua_phan_loai';
}

/** Map mã/loại NVL (kể cả nhãn tiếng Việt) về phan_loai kho_nvl. Không phân loại được = null. */
function nvlCatalogPhanLoaiLabel(value: unknown): string | null {
  const normalized = text(value)
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[\s-]+/g, '_');
  if (normalized === 'nvl_phu' || normalized.includes('nguyen_vat_lieu_phu')) return 'Nguyên vật liệu phụ';
  if (normalized === 'nvl_chinh' || normalized.includes('nguyen_vat_lieu_chinh')) return 'Nguyên vật liệu chính';
  return null;
}

type Party = { loai: 'kho' | 'may' | 'ncc' | 'phan_xuong'; id: string; ten: string; maKho: string | null; vatTu: boolean };

type ParsedHeader = {
  loai: 'nhap' | 'xuat';
  ngay: string;
  ca: string | null;
  caList: string[];
  nguon: Party | null;
  dich: Party;
  loaiNhap: string | null;
  loaiXuat: string | null;
  nguoiLap: string | null;
  nguoiGiao: string | null;
  diaDiem: string | null;
  lyDo: string | null;
  ghiChu: string | null;
  lines: DetailLine[];
  catalog: 'nvl' | 'san_pham';
  /** Hủy: chỉ ghi vế xuất, không nhập lại nơi đến. */
  skipInbound?: boolean;
  /** Vế nhập kho cộng trả vào lô ghi trên dòng (nhập lại từ máy, hủy phiếu xuất), không thành lô mới. */
  returnToLots?: boolean;
  dotSanXuatId?: string | null;
  dotSo?: string | null;
  phanXuong?: string | null;
  phieuXuatGocId?: string | null;
  phieuXuatGocMa?: string | null;
};

export type TongHopRouteDeps = {
  supabase: { from: (table: string) => any } | null;
  tables: {
    header: string;
    warehouses: string;
    suppliers: string;
    machines: string;
    materials: string;
    nhapKho: string;
    history: string;
  };
  parseDate: (value: unknown) => string | null;
  isVatTuKho: (name: unknown) => boolean;
  resolveMaKho: (tenKho: unknown, fallback?: string) => Promise<string>;
  buildSlipRecords: (parsed: any, maPhieu: string) => Array<Record<string, unknown>>;
  /** Ghi mọi thao tác của phiếu trong một transaction của database. */
  commitSlips: SlipCommit;
  /** Kết quả lần lưu trước của cùng khóa (bấm Lưu lại sau khi mất phản hồi); chưa có thì null. */
  findCommitted: (key: string) => Promise<{ results: unknown[] } | null>;
  /** Mọi bảng có thể chứa dòng phiếu, kể cả bảng cũ. */
  slipTables: string[];
  /** Cột được bỏ qua khi database chưa chạy migration. */
  optionalSlipColumns: string[];
  optionalNhapKhoColumns: string[];
  writeTable: (loai: 'nhap' | 'xuat') => Promise<string>;
  readTables: (loai: 'nhap' | 'xuat' | null) => Promise<string[]>;
  insertNhapKho: (rows: Array<Record<string, unknown>>) => Promise<{ saved: boolean; error?: string }>;
  /** Đã có bộ mã + tên + tên sản xuất + kho thì bỏ qua; thiếu thì thêm dòng kho_nvl. */
  ensureKhoNvlCatalog: (
    lines: Array<{ code: string; name: string; productionName?: string; unit: string; materialClass?: string; phanLoai?: string }>,
    tenKho: string
  ) => Promise<{ ensured: number; skipped: number; error?: string }>;
  /** Mã nhập là mã tổng của dòng cùng tên, cùng kho → duplicateId; mã con đã có ở kho khác → groupCode. */
  lookupNvlGroup: (code: string, productionName: string, tenKho: string) => Promise<{ duplicateId: string; groupCode: string }>;
  attachLiveKhoNvlIds: <T extends Record<string, unknown>>(
    records: T[],
    lines: Array<{ code: string; name: string; productionName?: string; unit: string; materialClass?: string; phanLoai?: string }>,
    tenKho: string
  ) => Promise<{ records: T[]; ensured: number; skipped: number; error?: string }>;
  liveKhoNvlIds: (codes: string[], tenKho: string) => Promise<Map<string, Set<string>>>;
  slipsHaveCatalogStamp: () => Promise<boolean>;
  isMissingTable: (error: { message?: string; code?: string } | null) => boolean;
  isMissingColumn: (error: { message?: string; code?: string } | null) => boolean;
  /** Số phiếu thành phẩm của phiếu tổng hợp (theo giờ, không dùng bộ đếm). */
  newProductSlipCode: (loai: 'nhap' | 'xuat') => string;
  normalizeKho: (name: unknown) => string;
};

const SELECT =
  'id, ma_phieu_chung, loai, ngay, kho_dich, nguon_loai, nguon_id, dich_loai, dich_id, ca, loai_nhap, loai_xuat, chi_tiet, ma_phieu_nhap, ma_phieu_xuat, ma_phieu_nhap_huy, ma_phieu_xuat_huy, trang_thai, nguoi_lap, nguoi_giao, dia_diem, ly_do, ghi_chu, dot_san_xuat_id, dot_so, phan_xuong, phieu_xuat_goc_id, phieu_xuat_goc_ma, created_at, updated_at';
const HEADER_SX_COLUMNS = ['dot_san_xuat_id', 'dot_so', 'phan_xuong', 'phieu_xuat_goc_id', 'phieu_xuat_goc_ma'];
const SELECT_LEGACY =
  'id, ma_phieu_chung, loai, ngay, kho_dich, nguon_loai, nguon_id, dich_loai, dich_id, ca, loai_nhap, loai_xuat, chi_tiet, ma_phieu_nhap, ma_phieu_xuat, ma_phieu_nhap_huy, ma_phieu_xuat_huy, trang_thai, nguoi_lap, nguoi_giao, dia_diem, ly_do, ghi_chu, created_at, updated_at';

function text(value: unknown) {
  return String(value ?? '').trim();
}

function round3(n: number) {
  return Math.round(n * 1000) / 1000;
}

/** Đọc số theo chuẩn mới `1,250,000.5`, vẫn chịu được số cũ `1.250.000,5`. */
function parseLocalizedNumber(value: unknown): number {
  const text = String(value ?? '').trim().replace(/\s/g, '');
  if (!text) return NaN;
  const lastDot = text.lastIndexOf('.');
  const lastComma = text.lastIndexOf(',');
  let normalized = text;
  if (lastDot >= 0 && lastComma >= 0) {
    if (lastComma > lastDot) {
      const parts = text.replace(/\./g, '').split(',');
      const dec = parts.pop() as string;
      normalized = `${parts.join('')}.${dec}`;
    } else {
      const parts = text.replace(/,/g, '').split('.');
      const dec = parts.pop() as string;
      normalized = parts.length ? `${parts.join('')}.${dec}` : `0.${dec}`;
    }
  } else if (lastComma >= 0) {
    normalized = /^-?\d{1,3}(,\d{3})+$/.test(text) ? text.replace(/,/g, '') : text.replace(/,/g, '.');
  } else if (lastDot >= 0 && /^-?\d{1,3}(\.\d{3})+$/.test(text)) {
    // 120.000 / 1.250.000 — tránh Number('120.000') = 120.
    normalized = text.replace(/\./g, '');
  } else if ((text.match(/\./g) || []).length > 1) {
    normalized = text.replace(/\./g, '');
  }
  return Number(normalized);
}

/** Tên dòng trong thông báo lỗi: ưu tiên tên sản xuất, không đưa mã con NVL ra màn hình. */
function nvlLineLabel(line: object | undefined) {
  const row = (line || {}) as Record<string, unknown>;
  return nvlLabel(
    row.material_id ?? row.materialId,
    row.ma_hang ?? row.maHang ?? row.code,
    text(row.ten_nvl_sx ?? row.tenSanXuat) || text(row.ten_hang ?? row.tenHang)
  );
}

/** Thành tiền kèm theo do user nhập, không suy từ đơn giá. Thiếu mảng = []. */
function parseChiPhiKemTheo(
  raw: unknown,
  lineNo: number,
  ma: string
): { error: string } | { items: ChiPhiKemTheo[] } {
  if (raw == null || raw === '') return { items: [] };
  const list = Array.isArray(raw) ? raw : null;
  if (!list) return { error: `Dòng ${lineNo} (${ma}): chi phí kèm theo không hợp lệ.` };
  if (list.length > 50) return { error: `Dòng ${lineNo} (${ma}): tối đa 50 khoản chi phí kèm theo.` };
  const items: ChiPhiKemTheo[] = [];
  for (let index = 0; index < list.length; index += 1) {
    const row = (list[index] && typeof list[index] === 'object' ? list[index] : {}) as Record<string, unknown>;
    const ten = text(row.ten ?? row.name).slice(0, 120);
    const donRaw = row.don_gia ?? row.donGia ?? row.unitPrice;
    const tienRaw = row.thanh_tien ?? row.thanhTien ?? row.lineAmount;
    const blank =
      !ten &&
      String(donRaw ?? '').trim() === '' &&
      String(tienRaw ?? '').trim() === '';
    if (blank) continue;
    if (!ten) return { error: `Dòng ${lineNo} (${ma}), khoản ${index + 1}: thiếu tên chi phí.` };
    const donGia = parseNvlPrice(donRaw ?? 0);
    const thanhTien = parseNvlPrice(tienRaw ?? 0);
    if (!Number.isFinite(donGia) || donGia < 0) {
      return { error: `Dòng ${lineNo} (${ma}), khoản ${index + 1}: đơn giá phải lớn hơn hoặc bằng 0.` };
    }
    if (!Number.isFinite(thanhTien) || thanhTien < 0) {
      return { error: `Dòng ${lineNo} (${ma}), khoản ${index + 1}: thành tiền phải lớn hơn hoặc bằng 0.` };
    }
    items.push({ ten, don_gia: donGia, thanh_tien: thanhTien });
  }
  return { items };
}

function slipItems(lines: DetailLine[], machine?: string): SlipLine[] {
  return lines.map(line => ({
    code: line.ma_hang,
    name: line.ten_hang,
    unit: line.don_vi || '',
    quantity: line.so_luong,
    unitPrice: line.don_gia,
    lineAmount: line.thanh_tien,
    chi_phi_kem_theo: line.chi_phi_kem_theo || [],
    ...(text(line.ghi_chu_dong) ? { lineNote: text(line.ghi_chu_dong) } : {}),
    materialClass: materialClassOf(line.phan_loai_nvl),
    ...(Number.isFinite(Number(line.so_luong_ct)) && Number(line.so_luong_ct) > 0
      ? { documentQuantity: Number(line.so_luong_ct) }
      : {}),
    ...(line.quy_doi_kg && line.quy_doi_kg > 0 ? { weightKg: line.quy_doi_kg } : {}),
    ...(machine ? { machine } : {}),
    ...(text(line.nhom_vthh) ? { nhomVthh: text(line.nhom_vthh) } : {}),
    // Snapshot tên SX + tồn đầu ca xuống vế phiếu (server ghi resilient, thiếu cột thì bỏ qua).
    ...(text(line.ten_nvl_sx) ? { productionName: text(line.ten_nvl_sx) } : {}),
    ...(Number.isFinite(Number(line.ton_dau_ca)) ? { tonDauCaMay: Number(line.ton_dau_ca) } : {}),
    ...(text(line.link_anh_can_thuc_te) ? { actualWeightImageUrl: text(line.link_anh_can_thuc_te) } : {}),
    ...(text(line.link_anh_can_thuc_te_public_id)
      ? { actualWeightImagePublicId: text(line.link_anh_can_thuc_te_public_id) }
      : {}),
    ...(text(line.id_dong_nhap_nguon)
      ? { sourceInboundLineId: text(line.id_dong_nhap_nguon) }
      : {}),
    ...(text(line.ma_phieu_nhap_nguon)
      ? { sourceInboundSlipCode: text(line.ma_phieu_nhap_nguon) }
      : {})
  }));
}

/** Phiếu không sửa / xóa được vì hàng của nó đã được dùng tiếp. */
class SlipInUseError extends Error {}

/** Phiếu nhập lại chưa xác định được lô nhận hàng trả. */
class ReturnLotError extends SlipInUseError {}

export type CreateSlip = (
  body: unknown,
  options?: { requestKey?: unknown; also?: (tx: SlipTransaction, maPhieu: string) => void }
) => Promise<{ status: number; body: Record<string, unknown> }>;

export function registerXuatNhapTongHopRoutes(app: Express, deps: TongHopRouteDeps) {
  const tableMissing = (error: { message?: string } | null | undefined) =>
    `Bảng phieu_nhap_xuat_tong_hop chưa sẵn sàng. Hãy chạy supabase-phieu-nhap-xuat-tong-hop.sql. ${error?.message || ''}`.trim();

  async function loadParty(loai: string, id: string): Promise<Party | { error: string }> {
    const kind = text(loai).toLowerCase();
    const key = text(id);
    if (!deps.supabase) return { error: 'Supabase chưa được cấu hình.' };
    if (kind === 'kho') {
      if (!key) return { error: 'Thiếu kho.' };
      const { data, error } = await deps.supabase
        .from(deps.tables.warehouses)
        .select('ten_kho, ma_kho')
        .limit(5000);
      if (error) return { error: error.message || 'Không tải được danh mục kho.' };
      const row = ((data || []) as Array<Record<string, unknown>>).find(item => {
        const name = text(item.ten_kho);
        return name === key || deps.normalizeKho(name) === deps.normalizeKho(key);
      });
      if (!row) return { error: `Kho "${key}" không có trong quản lý kho.` };
      const ten = text(row.ten_kho);
      return {
        loai: 'kho',
        id: ten,
        ten,
        maKho: text(row.ma_kho) || (await deps.resolveMaKho(ten, deps.isVatTuKho(ten) ? 'kho_nvl' : 'kho_thanh_pham')),
        vatTu: deps.isVatTuKho(ten)
      };
    }
    if (kind === 'may') {
      if (!key) return { error: 'Thiếu máy.' };
      const { data, error } = await deps.supabase
        .from(deps.tables.machines)
        .select('ma_may, ten_may')
        .limit(5000);
      if (error) return { error: error.message || 'Không tải được danh sách máy.' };
      const row = ((data || []) as Array<Record<string, unknown>>).find(item => {
        const code = text(item.ma_may);
        const name = text(item.ten_may);
        return code === key || name === key;
      });
      if (!row) return { error: `Máy "${key}" không có trong danh sách máy.` };
      return { loai: 'may', id: text(row.ma_may), ten: text(row.ten_may) || text(row.ma_may), maKho: null, vatTu: true };
    }
    if (kind === 'ncc') {
      if (!key) return { error: 'Thiếu nhà cung cấp.' };
      const { data, error } = await deps.supabase
        .from(deps.tables.suppliers)
        .select('id, ma_nha_cung_cap, ten_nha_cung_cap')
        .limit(20000);
      if (error) return { error: error.message || 'Không tải được nhà cung cấp.' };
      const row = ((data || []) as Array<Record<string, unknown>>).find(item => {
        return text(item.id) === key || text(item.ma_nha_cung_cap) === key || text(item.ten_nha_cung_cap) === key;
      });
      if (!row) return { error: `Nhà cung cấp "${key}" không tồn tại.` };
      const idValue = text(row.ma_nha_cung_cap) || text(row.id);
      return { loai: 'ncc', id: idValue, ten: text(row.ten_nha_cung_cap) || idValue, maKho: null, vatTu: true };
    }
    if (!kind) return { error: 'Chưa chọn nguồn. Hãy chọn kho, máy hoặc nhà cung cấp.' };
    return { error: `Loại nguồn "${kind}" không hợp lệ. Chỉ nhận kho, máy hoặc nhà cung cấp.` };
  }

  function parseLines(raw: unknown, loai: 'nhap' | 'xuat'): { error: string } | { lines: DetailLine[] } {
    if (!Array.isArray(raw) || raw.length === 0) return { error: 'Phiếu phải có ít nhất 1 dòng.' };
    const lines: DetailLine[] = [];
    for (let index = 0; index < raw.length; index += 1) {
      const item = (raw[index] && typeof raw[index] === 'object' ? raw[index] : {}) as Record<string, unknown>;
      const ma = text(item.ma_hang ?? item.maHang ?? item.code);
      if (!ma) return { error: `Dòng ${index + 1}: thiếu mã.` };
      const qty = parseLocalizedNumber(item.so_luong ?? item.soLuong ?? item.quantity ?? '');
      if (!Number.isFinite(qty) || qty <= 0) return { error: `Dòng ${index + 1} (${nvlLineLabel(item)}): số lượng phải lớn hơn 0.` };
      const rawPrice = item.don_gia ?? item.donGia ?? item.unitPrice;
      const price = parseNvlPrice(rawPrice ?? 0);
      if (loai === 'nhap' && text(item.so_tron_id ?? item.soTronId)
        && (!text(rawPrice) || !Number.isFinite(price) || price < 0)) {
        return { error: `Dòng ${index + 1} (${nvlLineLabel(item)}): nhập đơn giá hợp lệ trước khi lưu.` };
      }
      const donGia = Number.isFinite(price) && price >= 0 ? price : 0;
      const quyDoiRaw = parseLocalizedNumber(item.quy_doi_kg ?? item.quyDoiKg ?? item.weightKg ?? '');
      const quyDoi = Number.isFinite(quyDoiRaw) && quyDoiRaw > 0 ? round3(quyDoiRaw) : null;
      const nguonDongLoaiRaw = text(item.nguon_dong_loai ?? item.nguonDongLoai).toLowerCase();
      const nguonDongId = text(item.nguon_dong_id ?? item.nguonDongId ?? item.kho_nguon ?? item.khoNguon ?? item.kho);
      const khoNhap = text(item.kho_dong ?? item.khoDong ?? item.kho_dich ?? item.khoDich);
      if (loai === 'nhap' && !khoNhap) return { error: `Dòng ${index + 1}: chọn kho nhập.` };
      const dichDongLoai = text(item.dich_dong_loai ?? item.dichDongLoai).toLowerCase() || (loai === 'xuat' ? nguonDongLoaiRaw : '');
      const dichDongId = text(item.dich_dong_id ?? item.dichDongId) || (loai === 'xuat' ? nguonDongId || khoNhap : '');
      if (loai === 'xuat') {
        if (
          dichDongLoai !== 'kho'
          && dichDongLoai !== 'may'
          && dichDongLoai !== 'ncc'
          && dichDongLoai !== 'phan_xuong'
        ) {
          return { error: `Dòng ${index + 1}: chọn kho, máy, phân xưởng hoặc nhà cung cấp xuất đến.` };
        }
        if (!dichDongId) return { error: `Dòng ${index + 1}: chọn nơi xuất đến.` };
      }
      const classRaw = text(item.phan_loai_nvl ?? item.phanLoaiNvl ?? item.warehouseClass);
      const slCtRaw = parseLocalizedNumber(item.so_luong_ct ?? item.soLuongCt ?? item.documentQuantity ?? '');
      const normRaw = parseLocalizedNumber(item.norm_kg_per_unit ?? item.normKgPerUnit ?? '');
      const imageUrl = text(item.link_anh_can_thuc_te ?? item.linkAnhCanThucTe ?? item.actualWeightImageUrl);
      const imageId = text(
        item.link_anh_can_thuc_te_public_id ?? item.linkAnhCanThucTePublicId ?? item.actualWeightImagePublicId
      );
      const tenNvlSx = text(
        item.ten_nvl_sx ?? item.tenNvlSx ?? item.ten_san_xuat ?? item.tenSanXuat ?? item.productionName
      );
      const ghiChuDong = text(item.ghi_chu_dong ?? item.lineNote ?? item.dien_giai).slice(0, 2000);
      const srcLoai = text(item.src_loai ?? item.srcLoai).toLowerCase();
      const srcId = text(item.src_id ?? item.srcId ?? item.src_ten ?? item.srcTen);
      const ngayDong = text(item.ngay_dong ?? item.ngayDong).slice(0, 10);
      const caDong = text(item.ca_dong ?? item.caDong);
      const tonDauRaw = parseLocalizedNumber(item.ton_dau_ca ?? item.tonDauCa ?? '');
      const lotId = text(
        item.id_dong_nhap_nguon ?? item.idDongNhapNguon ?? item.sourceInboundLineId ?? item.source_inbound_line_id
      );
      const lotSlip = text(
        item.ma_phieu_nhap_nguon ?? item.maPhieuNhapNguon ?? item.sourceInboundSlipCode ?? item.source_inbound_slip_code
      );
      // Xuất từ tồn đầu kỳ có thể không gắn lô nhập; khi đó giá vốn không tự suy đoán.
      const kem = parseChiPhiKemTheo(item.chi_phi_kem_theo ?? item.chiPhiKemTheo, index + 1, nvlLineLabel(item));
      if ('error' in kem) return kem;
      lines.push({
        ma_hang: ma,
        material_id: text(item.material_id ?? item.materialId),
        ten_hang: text(item.ten_hang ?? item.tenHang ?? item.name),
        ten_nvl_sx: tenNvlSx,
        don_vi: text(item.don_vi ?? item.donVi ?? item.unit),
        so_luong: round3(qty),
        don_gia: donGia,
        thanh_tien: round3(qty * donGia),
        chi_phi_kem_theo: kem.items,
        ...(ghiChuDong ? { ghi_chu_dong: ghiChuDong } : {}),
        quy_doi_kg: quyDoi,
        // Nguồn riêng từng dòng (phiếu xuất kiểu mới). Kiểu cũ không gửi 2 key này.
        ...(srcLoai === 'kho' || srcLoai === 'may' ? { src_loai: srcLoai } : {}),
        ...(srcId ? { src_id: srcId } : {}),
        ...(text(item.src_ten ?? item.srcTen) ? { src_ten: text(item.src_ten ?? item.srcTen) } : {}),
        ...(ngayDong ? { ngay_dong: ngayDong } : {}),
        ...(caDong ? { ca_dong: caDong } : {}),
        ...(Number.isFinite(tonDauRaw) ? { ton_dau_ca: round3(tonDauRaw) } : {}),
        nguon_dong_loai: loai === 'xuat' && dichDongLoai === 'may' ? 'may' : '',
        nguon_dong_id: loai === 'xuat' && dichDongLoai === 'may' ? dichDongId : '',
        nguon_dong_ten: loai === 'xuat' && dichDongLoai === 'may' ? dichDongId : '',
        // Giữ đích tường minh (kiểu mới đọc đích từ đây, không lẫn hack cũ).
        ...(loai === 'xuat' && dichDongLoai ? { dich_dong_loai: dichDongLoai } : {}),
        ...(loai === 'xuat' && dichDongId ? { dich_dong_id: dichDongId } : {}),
        ...(classRaw ? { phan_loai_nvl: materialClassOf(classRaw) } : {}),
        ...(Number.isFinite(slCtRaw) && slCtRaw > 0 ? { so_luong_ct: round3(slCtRaw) } : {}),
        ...(text(item.nhom_vthh ?? item.nhomVthh) ? { nhom_vthh: text(item.nhom_vthh ?? item.nhomVthh) } : {}),
        ...(Number.isFinite(normRaw) && normRaw > 0 ? { norm_kg_per_unit: normRaw } : {}),
        ...(imageUrl ? { link_anh_can_thuc_te: imageUrl } : {}),
        ...(imageId ? { link_anh_can_thuc_te_public_id: imageId } : {}),
        ...(lotId ? { id_dong_nhap_nguon: lotId } : {}),
        ...(lotSlip ? { ma_phieu_nhap_nguon: lotSlip } : {}),
        ...(loai === 'nhap' && (item.lo_moi === true || item.loMoi === true) ? { lo_moi: true } : {}),
        ...(text(item.so_tron_id ?? item.soTronId) ? { so_tron_id: text(item.so_tron_id ?? item.soTronId) } : {}),
        ...(text(item.ton_may_nhom_kho ?? item.tonMayNhomKho)
          ? { ton_may_nhom_kho: text(item.ton_may_nhom_kho ?? item.tonMayNhomKho) }
          : {}),
        kho_dong_id: loai === 'nhap' ? khoNhap : loai === 'xuat' && dichDongLoai === 'kho' ? dichDongId : '',
        kho_dong_ten: loai === 'nhap' ? khoNhap : loai === 'xuat' && dichDongLoai === 'kho' ? dichDongId : '',
        kho_dong_ma: null,
        kho_dong_vat_tu: false
      });
    }
    return { lines };
  }

  async function parseBody(body: unknown): Promise<{ error: string } | { header: ParsedHeader }> {
    const source = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const loaiRaw = text(source.loai ?? source.loaiPhieu).toLowerCase();
    if (loaiRaw !== 'nhap' && loaiRaw !== 'xuat') return { error: 'Loại phiếu phải là nhập hoặc xuất.' };
    const loai = loaiRaw as 'nhap' | 'xuat';
    const ngay = deps.parseDate(source.ngay ?? source.ngayPhieu);
    if (!ngay) return { error: 'Vui lòng chọn ngày phiếu hợp lệ.' };
    const caRaw = source.caList ?? source.ca_list ?? source.ca;
    const caList = (Array.isArray(caRaw) ? caRaw : String(caRaw ?? '').split(/[,;+]/))
      .map(item => text(item))
      .filter((item, index, all) => item && all.indexOf(item) === index);
    const ca = caList.length ? caList.join(', ') : null;
    let nguon: Party | null = null;
    let dich: Party | null = null;
    if (loai === 'nhap') {
      const kind = text(source.nguon_loai ?? source.nguonLoai);
      const id = text(source.nguon_id ?? source.nguonId);
      if (kind && id) {
        const loaded = await loadParty(kind, id);
        if ('error' in loaded) return { error: loaded.error };
        nguon = loaded;
      }
    } else {
      // Phiếu xuất kiểu mới: nguồn nằm trên từng dòng (src_*), header được phép trống.
      // Kiểu cũ: nguồn chung ở header (nguon_loai/nguon_id).
      const headerSrcKind = text(source.nguon_loai ?? source.nguonLoai ?? source.dich_loai ?? source.dichLoai);
      const headerSrcId = text(source.nguon_id ?? source.nguonId ?? source.dich_id ?? source.dichId);
      if (headerSrcKind || headerSrcId) {
        const loaded = await loadParty(headerSrcKind, headerSrcId);
        if ('error' in loaded) return { error: loaded.error };
        if (loaded.loai === 'ncc') return { error: 'Nguồn xuất là kho hoặc máy.' };
        nguon = loaded;
      }
    }
    const parsedLines = parseLines(source.lines ?? source.chi_tiet, loai);
    if ('error' in parsedLines) return parsedLines;
    for (const line of parsedLines.lines) {
      if (loai === 'nhap') {
        const kho = await loadParty('kho', line.kho_dong_id);
        if ('error' in kho) return { error: kho.error };
        line.kho_dong_id = kho.id;
        line.kho_dong_ten = kho.ten;
        line.kho_dong_ma = kho.maKho;
        line.kho_dong_vat_tu = kho.vatTu;
        if (nguon) {
          const sourceNvl = nguon.loai === 'ncc' || nguon.vatTu;
          if (sourceNvl !== kho.vatTu) {
            return { error: `Dòng ${nvlLineLabel(line)}: kho nhập phải cùng loại với nguồn nhập.` };
          }
          if (nguon.loai === 'kho' && deps.normalizeKho(nguon.ten) === deps.normalizeKho(kho.ten)) {
            return { error: `Dòng ${nvlLineLabel(line)}: kho nguồn và kho nhập phải khác nhau.` };
          }
        }
      } else if (loai === 'xuat') {
        // Nguồn riêng từng dòng (src_* kiểu mới) hoặc nguồn header (kiểu cũ).
        const partyCache = new Map<string, Party>();
        const loadCached = async (kind: string, id: string): Promise<Party> => {
          const key = `${kind}|${id}`.toLowerCase();
          const hit = partyCache.get(key);
          if (hit) return hit;
          const loaded = await loadParty(kind, id);
          if ('error' in loaded) throw new Error(loaded.error);
          if (loaded.loai === 'ncc') throw new Error('Nguồn xuất là kho hoặc máy.');
          partyCache.set(key, loaded);
          return loaded;
        };
        const lineSrcs: Party[] = [];
        let firstDest: Party | null = null;
        const catalogSet = new Set<'nvl' | 'san_pham'>();
        for (let li = 0; li < parsedLines.lines.length; li += 1) {
          const line = parsedLines.lines[li];
          const tag = `Dòng ${li + 1} (${nvlLineLabel(line)})`;
          const hinted = xuatLineSrcOf(line);
          let src: Party;
          try {
            if (hinted) src = await loadCached(hinted.loai, hinted.id);
            else if (nguon) src = nguon;
            else return { error: `${tag}: thiếu nguồn xuất.` };
          } catch (err: any) {
            return { error: `${tag}: ${err?.message || 'nguồn xuất không hợp lệ.'}` };
          }
          // Chuẩn hóa nguồn lên dòng để legs/stock/hủy đọc thống nhất.
          line.nguon_dong_loai = src.loai === 'may' ? 'may' : 'kho';
          line.nguon_dong_id = src.id;
          line.nguon_dong_ten = src.ten;
          const dest = xuatLineDestOf(line);
          let destParty: Party;
          try {
            if (dest.loai === 'ncc') {
              const loaded = await loadParty('ncc', dest.id);
              if ('error' in loaded) throw new Error(loaded.error);
              destParty = loaded;
            } else if (dest.loai === 'phan_xuong') {
              const loaded = phanXuongParty(dest.id);
              if ('error' in loaded) throw new Error(loaded.error);
              destParty = loaded;
            } else {
              destParty = await loadCached(dest.loai, dest.id);
            }
          } catch (err: any) {
            return { error: `${tag}: ${err?.message || 'nơi đến không hợp lệ.'}` };
          }
          const sourceNvl = src.loai === 'may' || src.vatTu;
          if (destParty.loai === 'ncc' || destParty.loai === 'phan_xuong') {
            line.kho_dong_id = '';
            line.kho_dong_ten = '';
            line.kho_dong_ma = null;
            line.kho_dong_vat_tu = false;
            line.dich_dong_loai = destParty.loai;
            line.dich_dong_id = destParty.id;
            if (!sourceNvl) {
              return {
                error: destParty.loai === 'phan_xuong'
                  ? `${tag}: xuất theo loại sản xuất chỉ xuất từ kho NVL hoặc máy.`
                  : `${tag}: trả nhà cung cấp chỉ xuất từ kho NVL.`
              };
            }
          } else if (destParty.loai === 'may') {
            line.kho_dong_id = '';
            line.kho_dong_ten = '';
            line.kho_dong_ma = null;
            line.kho_dong_vat_tu = false;
            line.dich_dong_loai = 'may';
            line.dich_dong_id = destParty.id;
            if (!sourceNvl) return { error: 'Máy chỉ nhận NVL.' };
            if (src.loai === 'may' && src.id === destParty.id) {
              return { error: `${tag}: máy nguồn và máy đến phải khác nhau.` };
            }
          } else {
            line.kho_dong_id = destParty.id;
            line.kho_dong_ten = destParty.ten;
            line.kho_dong_ma = destParty.maKho;
            line.kho_dong_vat_tu = destParty.vatTu;
            line.dich_dong_loai = 'kho';
            line.dich_dong_id = destParty.id;
            if (sourceNvl !== destParty.vatTu) {
              return { error: `${tag}: nơi đến phải cùng loại với nguồn xuất.` };
            }
            if (src.loai === 'kho' && deps.normalizeKho(src.ten) === deps.normalizeKho(destParty.ten)) {
              return { error: `${tag}: kho nguồn và kho đến phải khác nhau.` };
            }
          }
          catalogSet.add(sourceNvl ? 'nvl' : 'san_pham');
          lineSrcs.push(src);
          if (!firstDest) firstDest = destParty;
        }
        if (catalogSet.size > 1) return { error: 'Một phiếu xuất chỉ dùng một loại hàng (NVL hoặc thành phẩm).' };
        if (catalogSet.has('nvl')) {
          const loaiXuat = text(source.loai_xuat ?? source.loaiXuat);
          // Đợt chỉ theo dõi ở xuất NVL cho sản xuất (đến máy); phế/trả NCC/xuất khác không cần đợt.
          if (isSxRelatedLoaiXuat(loaiXuat)) {
            const dotRaw = text(source.dot_so ?? source.dotSo);
            const dotMatch = dotRaw.match(/(\d{1,2})/);
            const dotNumber = dotMatch ? Number(dotMatch[1]) : 0;
            if (!Number.isInteger(dotNumber) || dotNumber < 1 || dotNumber > 10) {
              return { error: 'Phiếu xuất NVL cho sản xuất phải có đợt sản xuất từ Đợt 1 đến Đợt 10.' };
            }
          }
          const foldedLoaiXuat = text(source.loai_xuat ?? source.loaiXuat)
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd')
            .replace(/\s+/g, ' ')
            .trim();
          if (foldedLoaiXuat === 'xuat theo may' && parsedLines.lines.some(line => xuatLineDestOf(line).loai !== 'may')) {
            return { error: 'Loại “Xuất theo máy” phải chọn máy làm nơi xuất đến.' };
          }
        }
        const firstSrc = lineSrcs[0];
        // Header giữ nguồn chung khi đồng nhất (list/in tương thích), nhiều nguồn thì null.
        nguon = lineSrcs.every(s => s.loai === firstSrc.loai && s.id === firstSrc.id) ? firstSrc : null;
        (parsedLines as { xuatCatalog?: 'nvl' | 'san_pham' }).xuatCatalog = catalogSet.has('san_pham')
          ? 'san_pham'
          : 'nvl';
        (parsedLines as { xuatFirstDest?: Party }).xuatFirstDest = firstDest;
      }
    }
    if (loai === 'nhap') {
      const first = parsedLines.lines[0];
      if (!first?.kho_dong_id) return { error: 'Chọn kho nhập.' };
      dich = {
        loai: 'kho',
        id: first.kho_dong_id,
        ten: first.kho_dong_ten,
        maKho: first.kho_dong_ma,
        vatTu: first.kho_dong_vat_tu
      };
    }
    if (loai === 'xuat') {
      const stored = parsedLines as { xuatFirstDest?: Party };
      if (!stored.xuatFirstDest) return { error: 'Thiếu nơi xuất đến.' };
      dich = stored.xuatFirstDest;
    }
    if (!dich) return { error: 'Thiếu nơi xuất đến.' };
    const catalog: 'nvl' | 'san_pham' = loai === 'nhap'
      ? (!nguon || nguon.loai === 'ncc' || nguon.vatTu ? 'nvl' : 'san_pham')
      : ((parsedLines as { xuatCatalog?: 'nvl' | 'san_pham' }).xuatCatalog
        || (nguon?.loai === 'may' || nguon?.vatTu ? 'nvl' : 'san_pham'));
    if (dich.loai === 'may' && catalog !== 'nvl') return { error: 'Máy chỉ làm việc với NVL.' };
    return {
      header: {
        loai,
        ngay,
        ca,
        caList,
        nguon,
        dich,
        loaiNhap: loai === 'nhap' ? text(source.loai_nhap ?? source.loaiNhap).slice(0, 120) || null : null,
        loaiXuat: loai === 'xuat' ? text(source.loai_xuat ?? source.loaiXuat).slice(0, 200) || null : null,
        nguoiLap: text(source.nguoi_lap ?? source.nguoiLap) || null,
        nguoiGiao: text(source.nguoi_giao ?? source.nguoiGiao) || null,
        diaDiem: text(source.dia_diem ?? source.diaDiem) || null,
        lyDo: text(source.ly_do ?? source.lyDo) || null,
        ghiChu: text(source.ghi_chu ?? source.ghiChu) || null,
        lines: parsedLines.lines,
        catalog,
        dotSanXuatId: text(source.dot_san_xuat_id ?? source.dotSanXuatId) || null,
        // Phiếu nhập không có đợt; chỉ xuất NVL cho sản xuất lưu đợt.
        dotSo: loai === 'xuat' && catalog === 'nvl' && isSxRelatedLoaiXuat(text(source.loai_xuat ?? source.loaiXuat))
          ? text(source.dot_so ?? source.dotSo).slice(0, 80) || null
          : null,
        phanXuong: text(source.phan_xuong ?? source.phanXuong).slice(0, 40)
          || (dich.loai === 'phan_xuong' ? dich.id : '')
          || null,
        phieuXuatGocId: text(source.phieu_xuat_goc_id ?? source.phieuXuatGocId) || null,
        phieuXuatGocMa: text(source.phieu_xuat_goc_ma ?? source.phieuXuatGocMa).slice(0, 80) || null
      }
    };
  }

  async function stockOfMany(
    codes: string[],
    party: { loai: 'kho' | 'may'; id: string },
    catalog: 'nvl' | 'san_pham',
    tables: string[],
    matchCatalogId: boolean,
    /** Bỏ qua các phiếu này (phiếu đang sửa / xóa) khi cộng tồn. */
    excludeSlips: string[] = []
  ) {
    const excluded = new Set(excludeSlips);
    const totals = new Map<string, number>(codes.map(code => [code, 0]));
    if (!deps.supabase || !codes.length) return totals;
    const liveIdsByCode = matchCatalogId ? await deps.liveKhoNvlIds(codes, party.id) : null;
    const codeColumn = catalog === 'nvl' ? 'ma_npl' : 'ma_sp';
    // Tồn đầu kỳ NVL là số dư hợp lệ để xuất dù không có phiếu nhập/lô giá.
    // Các phát sinh vẫn lấy từ sổ phiếu bên dưới.
    if (catalog === 'nvl' && party.loai === 'kho') {
      const { data: openingRows, error: openingError } = await deps.supabase
        .from(deps.tables.materials)
        .select('id, ma_npl, ten_kho, ton_dau_ky')
        .in('ma_npl', codes);
      if (openingError && !deps.isMissingTable(openingError) && !deps.isMissingColumn(openingError)) {
        throw new Error(openingError.message || 'Không đọc được tồn đầu kỳ NVL.');
      }
      for (const row of (openingRows || []) as Array<Record<string, unknown>>) {
        const code = text(row.ma_npl);
        if (!totals.has(code) || deps.normalizeKho(text(row.ten_kho)) !== deps.normalizeKho(party.id)) continue;
        if (matchCatalogId && !liveIdsByCode?.get(code)?.has(text(row.id))) continue;
        const opening = Number(row.ton_dau_ky);
        if (Number.isFinite(opening) && opening > 0) {
          totals.set(code, round3((totals.get(code) || 0) + opening));
        }
      }
    }
    const pageSize = 1000;
    for (const table of tables) {
      let offset = 0;
      while (true) {
        const { data, error } = await deps.supabase
          .from(table)
          .select(
            matchCatalogId
              ? 'ma_phieu, ma_npl, ma_sp, ten_kho, may, loai_phieu, so_luong, id_danh_muc, loai_danh_muc'
              : 'ma_phieu, ma_npl, ma_sp, ten_kho, may, loai_phieu, so_luong'
          )
          .in(codeColumn, codes)
          .range(offset, offset + pageSize - 1);
        if (error) {
          if (deps.isMissingTable(error) || deps.isMissingColumn(error)) break;
          throw new Error(error.message || 'Không tính được tồn.');
        }
        const rows = (data || []) as Array<Record<string, unknown>>;
        for (const row of rows) {
          const code = text(row[codeColumn]);
          if (!totals.has(code) || excluded.has(text(row.ma_phieu))) continue;
          const qty = Number(row.so_luong) || 0;
          const xuat = text(row.loai_phieu).toLowerCase() === 'xuat';
          const tenKho = text(row.ten_kho);
          const may = text(row.may);
          if (party.loai === 'kho') {
            if (isMachineOnlySlipRow(row)) continue;
            if (matchCatalogId) {
              const catalogId = text(row.id_danh_muc);
              if (text(row.loai_danh_muc) !== 'kho_nvl' || !liveIdsByCode?.get(code)?.has(catalogId)) continue;
            } else if (deps.normalizeKho(tenKho) !== deps.normalizeKho(party.id)) {
              continue;
            }
            totals.set(code, (totals.get(code) || 0) + (xuat ? -qty : qty));
          } else if (may === party.id) {
            const inbound = (xuat && tenKho) || (!xuat && !tenKho);
            const outbound = (xuat && !tenKho) || (!xuat && tenKho);
            if (inbound) totals.set(code, (totals.get(code) || 0) + qty);
            if (outbound) totals.set(code, (totals.get(code) || 0) - qty);
          }
        }
        if (rows.length < pageSize) break;
        offset += pageSize;
      }
    }
    for (const [code, ton] of totals) totals.set(code, round3(ton));
    return totals;
  }

  async function stockOf(
    code: string,
    party: { loai: 'kho' | 'may'; id: string },
    catalog: 'nvl' | 'san_pham',
    excludeSlips: string[] = []
  ) {
    const tables = await deps.readTables(null);
    const matchCatalogId = catalog === 'nvl' && party.loai === 'kho'
      ? await deps.slipsHaveCatalogStamp()
      : false;
    const stock = await stockOfMany([code], party, catalog, tables, matchCatalogId, excludeSlips);
    return stock.get(code) || 0;
  }

  async function assertMachineReturnStock(header: ParsedHeader, inboundReturn = false, editingId?: string) {
    if (!deps.supabase) return;
    const reportIds = [...new Set(header.lines.map(line => text(line.so_tron_id)).filter(Boolean))];
    if (reportIds.length !== 1 || header.lines.some(line => !text(line.so_tron_id))) {
      throw new Error('Phiếu nhập lại từ máy phải tham chiếu đúng một phiếu Sổ trộn.');
    }
    const reportRes = await deps.supabase
      .from('so_tron')
      .select('id, ngay, ca, ma_may, ten_may, bang_ban_giao')
      .eq('id', reportIds[0])
      .maybeSingle();
    if (reportRes.error) throw new Error(reportRes.error.message || 'Không đọc được phiếu Sổ trộn.');
    const report = reportRes.data as Record<string, unknown> | null;
    if (!report) throw new Error('Không tìm thấy phiếu Sổ trộn đã chọn.');
    const first = header.lines[0];
    const machineId = inboundReturn
      ? (header.nguon?.loai === 'may' ? text(header.nguon.id) : '')
      : text(first?.nguon_dong_id || first?.src_id);
    const reportMachines = [text(report.ma_may), text(report.ten_may)].filter(Boolean);
    if (!machineId || !reportMachines.some(value => deps.normalizeKho(machineId) === deps.normalizeKho(value))) {
      throw new Error('Máy trên phiếu nhập lại không khớp máy của phiếu Sổ trộn.');
    }
    const reportDate = text(report.ngay).slice(0, 10);
    const reportShift = text(report.ca);
    if (header.lines.some(line => text(line.ngay_dong).slice(0, 10) !== reportDate || text(line.ca_dong) !== reportShift)) {
      throw new Error('Ngày/ca nhập lại phải khớp với phiếu Sổ trộn đang kiểm tra.');
    }

    let previousReturnsQuery = deps.supabase
      .from(deps.tables.header)
      .select('loai, loai_nhap, loai_xuat, chi_tiet, trang_thai')
      .contains('chi_tiet', [{ so_tron_id: reportIds[0] }]);
    if (!inboundReturn) previousReturnsQuery = previousReturnsQuery.eq('loai', 'xuat').eq('loai_xuat', header.loaiXuat);
    if (editingId) previousReturnsQuery = previousReturnsQuery.neq('id', editingId);
    const { data: previousRows, error: previousError } = await previousReturnsQuery.limit(5000);
    if (previousError && !deps.isMissingTable(previousError)) {
      throw new Error(previousError.message || 'Không kiểm tra được các lần nhập lại trước.');
    }
    const returnedByCode = new Map<string, number>();
    const returnedByPriceGroup = new Map<string, number>();
    for (const row of (previousRows || []) as Array<Record<string, unknown>>) {
      if (text(row.trang_thai) === 'huy') continue;
      if (inboundReturn) {
        const isInboundReceipt = row.loai === 'nhap'
          && ['Nhập lại từ máy giữa đợt', 'Nhập lại từ máy cuối đợt'].includes(text(row.loai_nhap));
        const isLegacyReceipt = row.loai === 'xuat' && text(row.loai_xuat) === 'Nhập lại từ máy vào kho';
        if (!isInboundReceipt && !isLegacyReceipt) continue;
      }
      const priorLines = Array.isArray(row.chi_tiet) ? row.chi_tiet as Array<Record<string, unknown>> : [];
      for (const line of priorLines) {
        if (text(line.so_tron_id) !== reportIds[0]) continue;
        const code = text(line.ma_hang);
        returnedByCode.set(code, (returnedByCode.get(code) || 0) + (Number(line.so_luong) || 0));
        const warehouse = text(line.ton_may_nhom_kho);
        if (!inboundReturn && warehouse) {
          const unitPrice = Number(line.don_gia) || 0;
          const key = machinePriceGroupKey(code, warehouse, unitPrice, deps.normalizeKho);
          returnedByPriceGroup.set(key, (returnedByPriceGroup.get(key) || 0) + (Number(line.so_luong) || 0));
        }
      }
    }

    const reportedByCode = new Map<string, number>();
    const handover = Array.isArray(report.bang_ban_giao)
      ? report.bang_ban_giao as Array<Record<string, unknown>>
      : [];
    for (const line of handover) {
      const code = text(line.ma_nvl || line.ma_npl);
      if (code) reportedByCode.set(code, Number(line.ton_cuoi_ca) || 0);
    }
    const lineNameOf = (code: string) => nvlLineLabel(header.lines.find(line => line.ma_hang === code));
    const requestedByCode = new Map<string, number>();
    for (const line of header.lines) {
      requestedByCode.set(line.ma_hang, (requestedByCode.get(line.ma_hang) || 0) + line.so_luong);
    }
    for (const [code, requested] of requestedByCode) {
      const reported = reportedByCode.get(code);
      if (reported === undefined) throw new Error(`NVL ${lineNameOf(code)} không có trong phiếu Sổ trộn.`);
      const available = Math.max(0, reported - (returnedByCode.get(code) || 0));
      if (requested > available + 1e-9) {
        throw new Error(`NVL ${lineNameOf(code)} chỉ còn ${round3(available)} theo Sổ trộn; không thể nhập lại ${round3(requested)}.`);
      }
    }
    // Phiếu nhập dùng đơn giá do người lập nhập. Luồng phiếu xuất cũ vẫn đối chiếu lớp giá cấp.
    if (inboundReturn) return;
    const { data: issuedRows, error: issuedError } = await deps.supabase
      .from(deps.tables.header)
      .select('ngay, trang_thai, nguon_loai, nguon_id, dich_loai, dich_id, chi_tiet')
      .eq('loai', 'xuat')
      .lte('ngay', reportDate)
      .limit(5000);
    if (issuedError && !deps.isMissingTable(issuedError)) {
      throw new Error(issuedError.message || 'Không kiểm tra được lịch sử cấp NVL theo giá.');
    }
    const issuedByPriceGroup = new Map<string, number>();
    const machineKey = deps.normalizeKho(machineId);
    for (const row of (issuedRows || []) as Array<Record<string, unknown>>) {
      if (text(row.trang_thai) === 'huy') continue;
      const issuedDate = text(row.ngay).slice(0, 10);
      if (issuedDate && issuedDate > reportDate) continue;
      const details = Array.isArray(row.chi_tiet) ? row.chi_tiet as Array<Record<string, unknown>> : [];
      for (const line of details) {
        const destinationKind = text(line.dich_dong_loai || row.dich_loai).toLowerCase();
        const destinationId = text(line.dich_dong_id || row.dich_id);
        if (destinationKind !== 'may' || deps.normalizeKho(destinationId) !== machineKey) continue;
        const sourceKind = text(line.src_loai || line.nguon_dong_loai || row.nguon_loai).toLowerCase();
        if (sourceKind && sourceKind !== 'kho') continue;
        const warehouse = text(line.src_id || line.nguon_dong_id || row.nguon_id || line.src_ten);
        const code = text(line.ma_hang);
        if (!warehouse || !code) continue;
        const unitPrice = Number(line.don_gia) || 0;
        const key = machinePriceGroupKey(code, warehouse, unitPrice, deps.normalizeKho);
        issuedByPriceGroup.set(key, (issuedByPriceGroup.get(key) || 0) + (Number(line.so_luong) || 0));
      }
    }
    const requestedByPriceGroup = new Map<string, { code: string; warehouse: string; unitPrice: number; qty: number }>();
    for (const line of header.lines) {
      const warehouse = text(line.ton_may_nhom_kho);
      if (!warehouse) continue;
      const unitPrice = line.don_gia;
      const key = machinePriceGroupKey(line.ma_hang, warehouse, unitPrice, deps.normalizeKho);
      const bucket = requestedByPriceGroup.get(key) || { code: line.ma_hang, warehouse, unitPrice, qty: 0 };
      bucket.qty += line.so_luong;
      requestedByPriceGroup.set(key, bucket);
    }
    const exceeded = findExceededMachinePriceGroup(
      [...requestedByPriceGroup.values()].map(row => ({
        code: row.code,
        warehouse: row.warehouse,
        unitPrice: row.unitPrice,
        quantity: row.qty
      })),
      issuedByPriceGroup,
      returnedByPriceGroup,
      deps.normalizeKho
    );
    if (exceeded) {
      if (!issuedByPriceGroup.has(machinePriceGroupKey(exceeded.code, exceeded.warehouse, exceeded.unitPrice, deps.normalizeKho))) {
        throw new Error(`NVL ${lineNameOf(exceeded.code)} không có lịch sử cấp từ ${exceeded.warehouse} với đơn giá ${exceeded.unitPrice}.`);
      }
      throw new Error(`NVL ${lineNameOf(exceeded.code)} tại ${exceeded.warehouse}, đơn giá ${exceeded.unitPrice} chỉ còn ${round3(exceeded.available)} theo lớp giá; không thể nhập lại ${round3(exceeded.quantity)}.`);
    }

  }

  async function assertSourceStock(header: ParsedHeader, excludeCodes: string[], editingId?: string) {
    const isMachineReturn =
      header.loai === 'xuat' &&
      text(header.loaiXuat).toLocaleLowerCase('vi') === 'nhập lại từ máy vào kho';
    if (isMachineReturn) {
      await assertMachineReturnStock(header, false, editingId);
      return;
    }
    const hasSoTronReference = header.loai === 'nhap' && header.lines.some(line => Boolean(text(line.so_tron_id)));
    if (hasSoTronReference && !['Nhập lại từ máy giữa đợt', 'Nhập lại từ máy cuối đợt'].includes(text(header.loaiNhap))) {
      throw new Error('Phiếu gắn Sổ trộn phải chọn loại “Nhập lại từ máy giữa đợt” hoặc “Nhập lại từ máy cuối đợt”.');
    }
    const isLinkedMachineInboundReturn =
      hasSoTronReference &&
      ['Nhập lại từ máy giữa đợt', 'Nhập lại từ máy cuối đợt'].includes(text(header.loaiNhap));
    if (isLinkedMachineInboundReturn) {
      await assertMachineReturnStock(header, true, editingId);
      return;
    }
    // Nhập là ghi nhận hàng vào kho; không trừ tồn hiện có của nguồn. Phiếu nhập gắn Sổ trộn đã được
    // kiểm tra riêng ở assertMachineReturnStock phía trên.
    if (header.loai === 'nhap') return;
    type StockGroup = { party: { loai: 'kho' | 'may'; id: string }; qty: number; code: string };
    const groups = new Map<string, StockGroup>();
    const sources: Array<{ party: { loai: 'kho' | 'may'; id: string }; code: string; qty: number }> = [];
    if (header.loai === 'nhap') {
      if (header.nguon?.loai === 'kho') {
        for (const line of header.lines) {
          sources.push({ party: { loai: 'kho', id: header.nguon.id }, code: line.ma_hang, qty: line.so_luong });
        }
      } else if (header.nguon?.loai === 'may') {
        for (const line of header.lines) {
          sources.push({ party: { loai: 'may', id: header.nguon.id }, code: line.ma_hang, qty: line.so_luong });
        }
      }
    } else {
      for (const line of header.lines) {
        // Nguồn riêng từng dòng (kiểu mới), fallback nguồn header (kiểu cũ).
        const hinted = xuatLineSrcOf(line);
        const kind = hinted?.loai
          || (header.nguon && header.nguon.loai !== 'ncc' ? header.nguon.loai : '');
        const id = hinted?.id || (header.nguon ? header.nguon.id : '');
        if ((kind === 'kho' || kind === 'may') && id) {
          sources.push({ party: { loai: kind, id }, code: line.ma_hang, qty: line.so_luong });
        }
      }
    }
    for (const row of sources) {
      const key = `${row.party.loai}|${row.party.id}|${row.code}`;
      const current = groups.get(key);
      if (current) current.qty = round3(current.qty + row.qty);
      else groups.set(key, { party: row.party, qty: row.qty, code: row.code });
    }
    const byParty = new Map<string, { party: { loai: 'kho' | 'may'; id: string }; groups: Map<string, StockGroup> }>();
    for (const [key, group] of groups) {
      const partyKey = `${group.party.loai}|${group.party.id}`;
      let bucket = byParty.get(partyKey);
      if (!bucket) {
        bucket = { party: group.party, groups: new Map() };
        byParty.set(partyKey, bucket);
      }
      bucket.groups.set(key, group);
    }
    if (!byParty.size) return;
    const tables = await deps.readTables(null);
    const matchCatalogId = header.catalog === 'nvl' && [...byParty.values()].some(bucket => bucket.party.loai === 'kho')
      ? await deps.slipsHaveCatalogStamp()
      : false;
    for (const bucket of byParty.values()) {
      const stock = await stockOfMany(
        [...new Set([...bucket.groups.values()].map(group => group.code))],
        bucket.party,
        header.catalog,
        tables,
        matchCatalogId && bucket.party.loai === 'kho',
        // Sửa phiếu: số cũ của chính phiếu được hoàn lại trước khi so tồn.
        excludeCodes
      );
      for (const group of bucket.groups.values()) {
        const ton = stock.get(group.code) || 0;
        if (ton + 1e-9 < group.qty) {
          const where = group.party.loai === 'may' ? `máy ${group.party.id}` : group.party.id;
          throw new Error(`${where} chỉ còn ${ton} ${nvlLineLabel(header.lines.find(line => line.ma_hang === group.code))} — không đủ xuất ${group.qty}.`);
        }
      }
    }
  }

  /**
   * Xuất khỏi kho: KHÔNG tạo/sửa master kho_nvl — chỉ gắn id_danh_muc của dòng
   * đang sống. Tên / tên sản xuất không khớp kho nguồn thì lỗi, không tự sinh mã mới.
   */
  async function stampOutboundKhoNvlIds<T extends Record<string, unknown>>(
    records: T[],
    lines: Array<{ code: string; name: string; productionName?: string }>,
    tenKho: string
  ): Promise<T[]> {
    if (!deps.supabase) throw new Error('Supabase chưa được cấu hình.');
    const warehouse = text(tenKho);
    const codes = [...new Set(lines.map(line => text(line.code)).filter(Boolean))];
    const hits = new Map<string, string>();
    for (let index = 0; index < codes.length; index += 150) {
      const chunk = codes.slice(index, index + 150);
      const { data, error } = await deps.supabase
        .from(deps.tables.materials)
        .select('id, ma_npl, ten_npl, ten_nvl_sx, ten_kho')
        .in('ma_npl', chunk);
      if (error) throw new Error(error.message || 'Không đọc được danh mục kho_nvl.');
      for (const row of ((data || []) as Array<Record<string, unknown>>)) {
        const id = text(row.id);
        if (!id) continue;
        // Danh mục không còn tên NVL: nhận diện = mã + tên NVL sản xuất + kho.
        hits.set([text(row.ma_npl), text(row.ten_nvl_sx), text(row.ten_kho)].join(''), id);
      }
    }
    return records.map(record => {
      const identity = [
        text(record.ma_npl),
        text(record.ten_nvl_sx) || text(record.ten_npl),
        text(record.ten_kho ?? warehouse)
      ].join('');
      const hit = hits.get(identity);
      if (!hit) {
        throw new Error(
          `Dòng ${text(record.ma_npl)}: tên / tên sản xuất không khớp danh mục ${warehouse} — phiếu xuất không được tạo mã NVL mới.`
        );
      }
      return { ...record, id_danh_muc: hit, loai_danh_muc: 'kho_nvl' } as T;
    });
  }

  async function legPlan(header: ParsedHeader) {
    type Leg = {
      loai: 'nhap' | 'xuat';
      tenKho: string;
      may: string | null;
      maKho: string;
      loaiKho: 'nvl' | 'san_pham';
      lines: DetailLine[];
      loaiNhap: string | null;
      nguoiGiao: string | null;
    };
    const legs: Leg[] = [];
    const push = (leg: Leg) => {
      if (leg.lines.length) legs.push(leg);
    };
    if (header.loai === 'nhap' && header.dich.loai === 'may') {
      push({
        loai: 'nhap',
        tenKho: '',
        may: header.dich.id,
        maKho: '',
        loaiKho: 'nvl',
        lines: header.lines,
        loaiNhap: header.loaiNhap,
        nguoiGiao: null
      });
      return legs;
    }
    if (header.loai === 'nhap') {
      if (header.nguon?.loai === 'kho' && header.catalog !== 'nvl') {
        push({
          loai: 'xuat',
          tenKho: header.nguon.ten,
          may: null,
          maKho: header.nguon.maKho || '',
          loaiKho: header.catalog,
          lines: header.lines,
          loaiNhap: null,
          nguoiGiao: null
        });
      } else if (header.nguon?.loai === 'may') {
        push({
          loai: 'xuat',
          tenKho: '',
          may: header.nguon.id,
          maKho: '',
          loaiKho: 'nvl',
          lines: header.lines,
          loaiNhap: null,
          nguoiGiao: null
        });
      }
      const byDest = new Map<string, DetailLine[]>();
      for (const line of header.lines) {
        const key = line.kho_dong_ten || line.kho_dong_id;
        byDest.set(key, [...(byDest.get(key) || []), line]);
      }
      for (const [tenKho, group] of byDest) {
        push({
          loai: 'nhap',
          tenKho,
          may: null,
          maKho: group[0]?.kho_dong_ma || '',
          loaiKho: header.catalog,
          lines: group,
          loaiNhap: header.loaiNhap,
          nguoiGiao: header.nguon?.loai === 'ncc' ? header.nguon.ten : null
        });
      }
      return legs;
    }
    // Phiếu xuất: mỗi dòng có nguồn + đích riêng (nguon_dong_* = nguồn đã chuẩn hóa,
    // dich_dong_*/kho_dong_* = đích). Gộp vế giống nhau để ít phiếu lẻ.
    const partyCache = new Map<string, Party>();
    const resolveLegParty = async (kind: 'kho' | 'may', id: string): Promise<Party> => {
      const key = `${kind}|${id}`.toLowerCase();
      const hit = partyCache.get(key);
      if (hit) return hit;
      const loaded = await loadParty(kind, id);
      if ('error' in loaded) throw new Error(loaded.error);
      partyCache.set(key, loaded);
      return loaded;
    };
    const mergeLeg = (
      bucket: Map<string, {
        loai: 'nhap' | 'xuat';
        tenKho: string;
        may: string | null;
        maKho: string;
        loaiKho: 'nvl' | 'san_pham';
        lines: DetailLine[];
        loaiNhap: string | null;
        nguoiGiao: string | null;
      }>,
      leg: {
        loai: 'nhap' | 'xuat';
        tenKho: string;
        may: string | null;
        maKho: string;
        loaiKho: 'nvl' | 'san_pham';
        lines: DetailLine[];
        loaiNhap: string | null;
        nguoiGiao: string | null;
      }
    ) => {
      const key = `${leg.loai}|${leg.tenKho}|${leg.may}|${leg.maKho}|${leg.loaiKho}|${leg.loaiNhap}`;
      const cur = bucket.get(key);
      if (cur) cur.lines.push(...leg.lines);
      else bucket.set(key, leg);
    };
    const xuatBucket = new Map<string, Parameters<typeof mergeLeg>[1]>();
    const nhapBucket = new Map<string, Parameters<typeof mergeLeg>[1]>();
    for (const line of header.lines) {
      const srcKind = line.nguon_dong_loai === 'may' ? 'may' : 'kho';
      if (!line.nguon_dong_id) throw new Error(`Dòng ${nvlLineLabel(line)}: thiếu nguồn xuất.`);
      const src = await resolveLegParty(srcKind, line.nguon_dong_id);
      if (src.loai === 'ncc') throw new Error(`Dòng ${nvlLineLabel(line)}: nguồn xuất là kho hoặc máy.`);
      const dest = xuatLineDestOf(line);
      if (dest.loai === 'ncc' || dest.loai === 'phan_xuong') {
        // NCC / phân xưởng: chỉ vế xuất (trừ nguồn); đích lưu trên chi_tiet + header.phan_xuong.
        mergeLeg(xuatBucket, {
          loai: 'xuat',
          tenKho: src.loai === 'kho' ? src.ten : '',
          may: src.loai === 'may' ? src.id : null,
          maKho: src.maKho || '',
          loaiKho: 'nvl',
          lines: [line],
          loaiNhap: null,
          nguoiGiao: null
        });
        continue;
      }
      const destParty = await resolveLegParty(dest.loai, dest.id);
      const loaiKho = header.catalog;
      mergeLeg(xuatBucket, {
        loai: 'xuat',
        tenKho: src.loai === 'kho' ? src.ten : '',
        may: src.loai === 'may' ? src.id : destParty.loai === 'may' ? destParty.id : null,
        maKho: src.maKho || '',
        loaiKho: src.loai === 'may' ? 'nvl' : loaiKho,
        lines: [line],
        loaiNhap: null,
        nguoiGiao: null
      });
      if (header.skipInbound) continue;
      // Kho → máy: chỉ vế xuất (tồn máy tính từ chính vế này, thêm vế nhập sẽ double).
      if (src.loai === 'kho' && destParty.loai === 'may') continue;
      if (destParty.loai === 'may') {
        mergeLeg(nhapBucket, {
          loai: 'nhap',
          tenKho: '',
          may: destParty.id,
          maKho: '',
          loaiKho: 'nvl',
          lines: [line],
          loaiNhap: header.loaiXuat,
          nguoiGiao: null
        });
      } else {
        mergeLeg(nhapBucket, {
          loai: 'nhap',
          tenKho: destParty.ten,
          may: null,
          maKho: destParty.maKho || '',
          loaiKho,
          lines: [line],
          loaiNhap: header.loaiXuat || 'Nhập điều chuyển',
          nguoiGiao: null
        });
      }
    }
    for (const leg of xuatBucket.values()) push(leg);
    for (const leg of nhapBucket.values()) push(leg);
    return legs;
  }

  /** Dòng sổ của một phiếu, kèm bảng chứa nó, để khôi phục nguyên trạng nếu ghi lại lỗi. */
  type SlipSnapshot = Array<{ table: string; row: LedgerRow }>;

  async function snapshotSlips(codes: string[]): Promise<SlipSnapshot> {
    const snapshot: SlipSnapshot = [];
    if (!deps.supabase || !codes.length) return snapshot;
    for (const table of await deps.readTables(null)) {
      for (const code of codes) {
        const { data, error } = await deps.supabase.from(table).select('*').eq('ma_phieu', code).limit(1000);
        if (error) {
          if (deps.isMissingTable(error)) break;
          throw new Error(`Không đọc được phiếu kho ${code}: ${error.message || 'lỗi không rõ'}.`);
        }
        for (const row of (data || []) as LedgerRow[]) snapshot.push({ table, row });
      }
    }
    return snapshot;
  }

  /**
   * SL các phiếu KHÁC đã xuất từ từng lô nhập của phiếu này, trừ phần đã trả lại lô.
   * Lô có mặt trong kết quả (kể cả 0) là lô đang được phiếu khác trỏ tới.
   */
  async function consumedByOthers(snapshot: SlipSnapshot, ownCodes: string[]) {
    const consumed = new Map<string, number>();
    const lotIds = [...new Set(snapshot.filter(({ row }) => text(row.loai_phieu) === 'nhap').map(({ row }) => text(row.id)).filter(Boolean))];
    if (!deps.supabase || !lotIds.length) return consumed;
    const seen = new Set<string>();
    const pageSize = 1000;
    for (const table of await deps.readTables(null)) {
      for (let start = 0; start < lotIds.length; start += 50) {
        for (let offset = 0; ; offset += pageSize) {
          const { data, error } = await deps.supabase
            .from(table)
            .select('id, ma_phieu, so_luong, loai_phieu, id_dong_nhap_nguon')
            .in('id_dong_nhap_nguon', lotIds.slice(start, start + 50))
            .order('id', { ascending: true })
            .range(offset, offset + pageSize - 1);
          if (error) {
            if (deps.isMissingTable(error) || deps.isMissingColumn(error)) break;
            throw new Error(error.message || 'Không kiểm tra được các phiếu đã xuất từ lô nhập.');
          }
          const rows = (data || []) as LedgerRow[];
          for (const row of rows) {
            const id = text(row.id);
            if (seen.has(id) || ownCodes.includes(text(row.ma_phieu))) continue;
            seen.add(id);
            const lotId = text(row.id_dong_nhap_nguon);
            const sign = text(row.loai_phieu) === 'xuat' ? 1 : -1;
            consumed.set(lotId, round3((consumed.get(lotId) || 0) + sign * (Number(row.so_luong) || 0)));
          }
          if (rows.length < pageSize) break;
        }
      }
    }
    return consumed;
  }

  /** Đọc hết các dòng khớp điều kiện ở mọi bảng phiếu (bảng cũ và mới có thể trùng id). */
  async function readSlipRows(loai: 'nhap' | 'xuat' | null, filter: (query: any) => any): Promise<LedgerRow[]> {
    const rows = new Map<string, LedgerRow>();
    const pageSize = 1000;
    for (const table of deps.supabase ? await deps.readTables(loai) : []) {
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await filter(deps.supabase!.from(table).select('*'))
          .order('id', { ascending: true })
          .range(offset, offset + pageSize - 1);
        if (error) {
          if (deps.isMissingTable(error)) break;
          throw new Error(error.message || 'Không đọc được lô nhập.');
        }
        for (const row of (data || []) as LedgerRow[]) if (!rows.has(text(row.id))) rows.set(text(row.id), row);
        if ((data || []).length < pageSize) break;
      }
    }
    return [...rows.values()].filter(row => !loai || text(row.loai_phieu).toLowerCase() === loai);
  }

  /** Lô nhận hàng trả của từng dòng: lô đã xuất cho máy và các lô khác cùng NVL trong kho nhận. */
  async function loadReturnLotPools(
    machineId: string,
    lines: Array<{ ma_hang: string; ten_nvl_sx: string; ten_kho: string }>,
    /** Phiếu đang sửa: bỏ các dòng sổ và phần đã trả của chính nó. */
    own?: { id: string; codes: string[] }
  ): Promise<ReturnLotPool[]> {
    const codes = [...new Set(lines.map(line => line.ma_hang).filter(Boolean))];
    if (!deps.supabase || !codes.length) return lines.map(() => buildReturnLotPool([], [], new Map()));
    const fold = (value: unknown) => text(value).replace(/\s+/g, ' ').toLocaleLowerCase('vi');
    const ownCodes = new Set(own?.codes || []);
    const need = <T,>(result: { data: T[] | null; error: { message?: string } | null }): T[] => {
      if (result.error) throw new Error(result.error.message || 'Không đọc được lô đã xuất cho máy.');
      return result.data || [];
    };
    const readHeaders = async (filter: (query: any) => any) => {
      const rows: LedgerRow[] = [];
      for (let offset = 0; ; offset += 1000) {
        const page = need<LedgerRow>(await filter(deps.supabase!.from(deps.tables.header)
          .select('id, trang_thai, loai, ma_phieu_xuat, chi_tiet')).order('id', { ascending: true }).range(offset, offset + 999));
        rows.push(...page);
        if (page.length < 1000) return rows;
      }
    };
    const [catalogResult, stamped, issueRows, returnHeaders, cancelled] = await Promise.all([
      deps.supabase.from(deps.tables.materials).select('id, ma_npl, ten_nvl_sx, ten_kho').in('ma_npl', codes),
      deps.slipsHaveCatalogStamp(),
      readSlipRows('xuat', query => query.eq('may', machineId)),
      readHeaders(query => query.eq('loai', 'nhap').eq('nguon_loai', 'may').eq('nguon_id', machineId)),
      readHeaders(query => query.eq('loai', 'xuat').eq('trang_thai', 'huy'))
    ]);
    const catalog = need<LedgerRow>(catalogResult);
    const catalogIds = catalog.map(row => text(row.id)).filter(Boolean);
    // Danh mục đổi mã thì lô cũ vẫn tìm được qua id danh mục.
    const [byCode, byCatalog] = await Promise.all([
      readSlipRows('nhap', query => query.in('ma_npl', codes)),
      stamped && catalogIds.length ? readSlipRows('nhap', query => query.in('id_danh_muc', catalogIds)) : Promise.resolve([] as LedgerRow[])
    ]);
    const lots = [...new Map([...byCode, ...byCatalog].map(row => [text(row.id), row])).values()].filter(row =>
      !text(row.id_dong_nhap_nguon) && !isMachineOnlySlipRow(row) && Number(row.so_luong) > 0 && !ownCodes.has(text(row.ma_phieu)));
    const cancelledCodes = new Set(cancelled.flatMap(row => splitSlipCodes(row.ma_phieu_xuat)));
    const issues = issueRows.filter(row => text(row.ten_kho) && !cancelledCodes.has(text(row.ma_phieu)));
    const returned = new Map<string, number>();
    for (const row of returnHeaders) {
      if (text(row.trang_thai) === 'huy' || (own && text(row.id) === own.id)) continue;
      for (const line of (Array.isArray(row.chi_tiet) ? row.chi_tiet : []) as LedgerRow[]) {
        const lotId = text(line.id_dong_nhap_nguon);
        if (lotId) returned.set(lotId, round3((returned.get(lotId) || 0) + (Number(line.so_luong) || 0)));
      }
    }
    const issuedLots = new Set(issues.map(row => text(row.id_dong_nhap_nguon)).filter(Boolean));
    return lines.map(line => {
      const ids = new Set(catalog.filter(row => text(row.ma_npl) === line.ma_hang && fold(row.ten_nvl_sx) === fold(line.ten_nvl_sx)).map(row => text(row.id)));
      const same = lots.filter(row => ids.has(text(row.id_danh_muc)) || (text(row.ma_npl) === line.ma_hang
        && (!text(row.ten_nvl_sx) || !line.ten_nvl_sx || fold(row.ten_nvl_sx) === fold(line.ten_nvl_sx))));
      const inKho = (row: LedgerRow) => deps.normalizeKho(row.ten_kho) === deps.normalizeKho(line.ten_kho);
      const others = same.filter(row => !inKho(row) && issuedLots.has(text(row.id))).map(row => text(row.ten_kho));
      return buildReturnLotPool(same.filter(inKho), issues, returned, [...new Set(others)]);
    });
  }

  /** Nhập lại từ máy: gắn từng dòng vào lô đã xuất, giữ giá lô. Không bao giờ tự sinh lô mới. */
  async function assignReturnLots(header: ParsedHeader, existing?: Record<string, unknown>) {
    if (header.loai !== 'nhap') return;
    if (header.catalog !== 'nvl' || !isReturnLoaiNhap(header.loaiNhap)) {
      for (const line of header.lines) {
        delete line.id_dong_nhap_nguon;
        delete line.ma_phieu_nhap_nguon;
        delete line.lo_moi;
      }
      return;
    }
    const machine = header.nguon?.loai === 'may' ? header.nguon : null;
    if (!machine && !existing) throw new ReturnLotError('Chọn máy trả hàng để tìm đúng lô đã xuất.');
    // Phiếu cũ (lập trước quy tắc này) và lô mới đã xác nhận: dòng giữ nguyên lô của chính nó khi sửa.
    const ownLots = ((Array.isArray(existing?.chi_tiet) ? existing!.chi_tiet : []) as LedgerRow[]).filter(line => !text(line.id_dong_nhap_nguon));
    const keepsOwnLot = (line: DetailLine) => {
      if (text(line.id_dong_nhap_nguon)) return false;
      const index = ownLots.findIndex(old => text(old.ma_hang) === line.ma_hang
        && deps.normalizeKho(old.kho_dong_ten || old.kho_dong_id) === deps.normalizeKho(line.kho_dong_ten)
        && (!text(old.ten_nvl_sx) || text(old.ten_nvl_sx) === line.ten_nvl_sx));
      if (index < 0) return false;
      ownLots.splice(index, 1);
      return true;
    };
    const open = header.lines.filter(line => !keepsOwnLot(line));
    header.returnToLots = true;
    if (!open.length) return;
    if (!machine) throw new ReturnLotError('Chọn máy trả hàng để tìm đúng lô đã xuất.');
    const pools = await loadReturnLotPools(
      machine.id,
      open.map(line => ({ ma_hang: line.ma_hang, ten_nvl_sx: line.ten_nvl_sx, ten_kho: line.kho_dong_ten })),
      existing ? { id: text(existing.id), codes: splitSlipCodes(existing.ma_phieu_nhap) } : undefined
    );
    // Các dòng cùng lô dùng chung hạn mức nhờ khóa theo id lô.
    const plans = planReturnLots(open.map((line, index) => ({
      pool: pools[index], qty: line.so_luong, lotId: text(line.id_dong_nhap_nguon), newLot: line.lo_moi
    })));
    const split = new Map<DetailLine, DetailLine[]>();
    open.forEach((line, index) => {
      const plan = plans[index];
      const label = nvlLineLabel(line);
      const kho = line.kho_dong_ten;
      if (plan.problem === 'lo_sai') throw new ReturnLotError(`${label}: lô đã chọn không còn hoặc không thuộc ${kho}. Hãy chọn lại lô.`);
      if (plan.problem === 'khong_co_lo') {
        throw new ReturnLotError(`${label}: ${kho} chưa có lô nào của NVL này.${pools[index].kho_da_xuat.length ? ` Hàng đã xuất cho máy từ ${pools[index].kho_da_xuat.join(', ')}, hãy kiểm tra lại kho nhận.` : ' Hãy kiểm tra lại kho nhận, hoặc chọn tạo lô mới.'}`);
      }
      if (plan.problem === 'chon_lo') {
        throw new ReturnLotError(plan.known > 0
          ? `${label}: theo phiếu xuất, ${machine.ten} chỉ nhận ${plan.known} từ ${kho} mà chưa trả, không đủ cho ${line.so_luong}. Hãy chọn lô nhận hàng trả, hoặc tách dòng.`
          : `${label}: không tìm thấy phiếu xuất theo lô từ ${kho} tới ${machine.ten}. Hãy chọn lô nhận hàng trả.`);
      }
      if (!plan.allocs.length) return; // Người dùng xác nhận tạo lô mới.
      delete line.lo_moi;
      split.set(line, plan.allocs.map(({ lot, qty }, part) => ({
        ...line,
        so_luong: qty,
        don_gia: lot.don_gia,
        thanh_tien: round3(qty * lot.don_gia),
        quy_doi_kg: line.quy_doi_kg ? round3(line.quy_doi_kg * qty / line.so_luong) : line.quy_doi_kg,
        ...(line.so_luong_ct ? { so_luong_ct: round3(line.so_luong_ct * qty / line.so_luong) } : {}),
        chi_phi_kem_theo: part ? [] : line.chi_phi_kem_theo,
        id_dong_nhap_nguon: lot.id,
        ma_phieu_nhap_nguon: lot.ma_phieu
      })));
    });
    header.lines = header.lines.flatMap(line => split.get(line) || [line]);
  }

  /** Bớt hàng đã trả về lô (sửa / hủy / xóa phiếu nhập lại) không được làm âm lô: hàng trả có thể đã xuất tiếp. */
  async function assertReturnedLotsFree(before: LedgerRow[], after: LedgerRow[], action: 'sửa' | 'hủy' | 'xóa') {
    const drop = new Map<string, number>();
    const seen = new Set<string>();
    const add = (rows: LedgerRow[], sign: number) => {
      for (const row of rows) {
        const lotId = text(row.id_dong_nhap_nguon);
        const id = text(row.id);
        if (!lotId || isMachineOnlySlipRow(row) || (id && seen.has(id))) continue;
        if (id) seen.add(id);
        const delta = (text(row.loai_phieu) === 'xuat' ? -1 : 1) * (Number(row.so_luong) || 0);
        drop.set(lotId, round3((drop.get(lotId) || 0) + sign * delta));
      }
    };
    // `after` không mang id: vế mới có thể dùng lại id của vế cũ.
    add(before, 1);
    add(after.map(({ id: _id, ...row }) => row), -1);
    const ids = [...drop].filter(([, qty]) => qty > 0.0005).map(([id]) => id);
    if (!ids.length) return;
    const [lots, moves] = await Promise.all([
      readSlipRows('nhap', query => query.in('id', ids)),
      readSlipRows(null, query => query.in('id_dong_nhap_nguon', ids))
    ]);
    for (const lot of lots) {
      const id = text(lot.id);
      let left = Number(lot.so_luong) || 0;
      for (const row of moves) {
        if (text(row.id_dong_nhap_nguon) !== id || isMachineOnlySlipRow(row)) continue;
        left += (text(row.loai_phieu) === 'xuat' ? -1 : 1) * (Number(row.so_luong) || 0);
      }
      if (left - drop.get(id)! < -0.0005) {
        throw new SlipInUseError(`Không ${action} được: hàng ${nvlLineLabel({ ma_hang: lot.ma_npl, ten_nvl_sx: lot.ten_nvl_sx })} trả về lô ${text(lot.ma_phieu)} đã được xuất tiếp. Hãy sửa hoặc xóa phiếu xuất sau đó trước.`);
      }
    }
  }

  /** Bỏ / thay vế cũ không được làm âm tồn nơi đã nhận hàng (hàng đã chuyển tiếp hoặc dùng rồi). */
  async function assertStockAfterRevision(
    snapshot: SlipSnapshot,
    next: StockEffect[],
    ownCodes: string[],
    action: 'sửa' | 'xóa'
  ) {
    const seen = new Set<string>();
    const names = new Map<string, unknown>();
    const before: Record<'nvl' | 'san_pham', StockEffect[]> = { nvl: [], san_pham: [] };
    for (const { row } of snapshot) {
      const id = text(row.id);
      if (id && seen.has(id)) continue;
      seen.add(id);
      const catalog = text(row.loai_danh_muc) === 'san_pham' || !text(row.ma_npl) ? 'san_pham' : 'nvl';
      const code = catalog === 'nvl' ? text(row.ma_npl) : text(row.ma_sp);
      names.set(code, { ma_hang: code, ten_nvl_sx: row.ten_nvl_sx, ten_hang: row.ten_npl || row.ten_sp });
      before[catalog].push(...stockEffectsOf(row, code));
    }
    const after = sumEffects(next, deps.normalizeKho);
    for (const catalog of ['nvl', 'san_pham'] as const) {
      for (const [key, old] of sumEffects(before[catalog], deps.normalizeKho)) {
        const nextDelta = after.get(key)?.delta || 0;
        if (nextDelta >= old.delta - 1e-9) continue;
        const party = { loai: old.loai, id: old.id };
        const left = round3((await stockOf(old.code, party, catalog, ownCodes)) + nextDelta);
        if (left >= -1e-9) continue;
        const current = await stockOf(old.code, party, catalog);
        if (left >= current - 1e-9) continue;
        throw new SlipInUseError(
          `Không ${action} được: ${old.loai === 'may' ? `máy ${old.id}` : old.id} sẽ bị âm ${round3(-left)} ${nvlLineLabel(names.get(old.code) as object)} vì hàng của phiếu này đã được xuất đi. Hãy sửa hoặc xóa phiếu xuất sau đó trước.`
        );
      }
    }
  }

  /** so_luong_con do database tự tính; so_luong_da_xuat chỉ giữ phần phiếu khác đã xuất. */
  function lotRow(row: LedgerRow, consumed: Map<string, number>): LedgerRow {
    const { so_luong_con: _generated, ...copy } = row;
    if ('so_luong_da_xuat' in copy) copy.so_luong_da_xuat = consumed.get(text(row.id)) || 0;
    return copy;
  }

  /** Lịch sử phiếu, ghi cùng transaction. `moi` = chụp lại dòng sổ sau khi ghi. */
  function addHistory(tx: SlipTransaction, entry: {
    maPhieu: string; loaiPhieu: string; loaiKho: string; ngayPhieu: string | null; ca: string | null;
    nguoiSua: string | null; snapshotCu: unknown[]; moi?: boolean;
  }) {
    tx.add({
      op: 'history',
      table: deps.tables.history,
      skip_missing_table: true,
      row: {
        ma_phieu: entry.maPhieu,
        loai_phieu: entry.loaiPhieu || null,
        loai_kho: entry.loaiKho || null,
        ngay_phieu: entry.ngayPhieu,
        ca: entry.ca,
        nguoi_sua: entry.nguoiSua,
        snapshot_cu: entry.snapshotCu
      },
      ...(entry.moi ? { moi: { ma_phieu: entry.maPhieu, tables: deps.slipTables } } : {})
    });
  }

  /** Xếp các vế của phiếu vào transaction; chưa ghi gì cho tới khi commit. */
  async function writeLegs(
    tx: SlipTransaction,
    header: ParsedHeader,
    /** Số phiếu gốc đặt sẵn (phiếu đảo khi hủy); bỏ trống thì cấp số mới. */
    baseCode: string,
    reason: string,
    /** Sửa phiếu: dùng lại số phiếu và id lô cũ để phiếu khác đang trỏ tới không bị đứt. */
    keep?: { nhapCodes: string[]; xuatCodes: string[]; lots: Array<LedgerRow | null>; consumed: Map<string, number> }
  ) {
    const keepNhap = [...(keep?.nhapCodes || [])];
    const keepXuat = [...(keep?.xuatCodes || [])];
    const keepLots = [...(keep?.lots || [])];
    const plan = await legPlan(header);
    let maNhap = '';
    let maXuat = '';
    // Một phiếu chỉ dùng một số trong bộ đếm. Các vế phụ (thêm kho, vế máy đối ứng)
    // mang hậu tố của số đó để danh sách phiếu không bị ngắt quãng.
    let mainCode = (header.loai === 'nhap' ? keepNhap[0] : keepXuat[0]) || baseCode;
    const nhapLegs = plan.filter(leg => leg.loai === 'nhap');
    const xuatLegs = plan.filter(leg => leg.loai === 'xuat');
    const insertedNhapIds: string[] = [];
    if (!mainCode) {
      mainCode = header.catalog === 'nvl'
        ? tx.reserveCode(header.loai, header.ngay, 'nvl')
        : deps.newProductSlipCode(header.loai);
    }
    const codeOf = (loai: 'nhap' | 'xuat', index: number) =>
      (loai === 'nhap' ? keepNhap : keepXuat)[index] || slipLegCode(mainCode, loai === header.loai, index);

    const writeOne = async (leg: (typeof plan)[number], maPhieu: string, link?: { id: string; code: string }) => {
      const maKho =
        leg.maKho ||
        (leg.tenKho ? await deps.resolveMaKho(leg.tenKho, leg.loaiKho === 'nvl' ? 'kho_nvl' : 'kho_thanh_pham') : leg.loaiKho === 'nvl' ? 'kho_nvl' : 'kho_thanh_pham');
      // id_dong_nhap_nguon = lô nhập để trừ tồn theo giá. Không ghi đè nếu dòng đã chọn lô.
      // Hàng lấy ra từ máy không trừ lô nào trong kho.
      const fromMachine = leg.loai === 'xuat' && !leg.tenKho;
      const items = slipItems(leg.lines, leg.may || undefined).map(item => {
        if (fromMachine) return { ...item, sourceInboundLineId: '', sourceInboundSlipCode: '' };
        if (text(item.sourceInboundLineId)) return item;
        return link ? { ...item, sourceInboundLineId: link.id, sourceInboundSlipCode: link.code } : item;
      });
      const built = deps.buildSlipRecords(
        {
          loaiPhieu: leg.loai,
          loaiKho: leg.loaiKho,
          maKho,
          ngayPhieu: header.ngay,
          lyDo: header.lyDo || reason,
          ghiChu: header.ghiChu,
          nguoiLap: header.nguoiLap,
          ca: header.caList[0] || null,
          caList: header.caList,
          tenKho: leg.tenKho || null,
          nguoiGiao: header.nguoiGiao || leg.nguoiGiao,
          diaDiem: header.diaDiem,
          loaiNhapKho: leg.loai === 'nhap' ? leg.loaiNhap : null,
          may: leg.may,
          items
        },
        maPhieu
      );
      let records = built.map((record, index) => {
        const imageUrl = text(items[index]?.actualWeightImageUrl);
        if (!imageUrl) return record;
        return {
          ...record,
          link_anh_can_thuc_te: imageUrl,
          link_anh_can_thuc_te_public_id: text(items[index]?.actualWeightImagePublicId) || null
        };
      });
      // Vế máy cũng phải giữ ID đã xác thực từ dòng phiếu. Chỉ vế kho
      // mới đổi ID theo danh mục của kho nguồn/nhận ở bước bên dưới.
      if (leg.loaiKho === 'nvl' && !leg.tenKho) {
        records = records.map((record, index) => {
          const materialId = text(leg.lines[index]?.material_id);
          if (!materialId) throw new Error('Dòng NVL máy thiếu ID vật liệu; hãy chọn lại tên sản xuất.');
          return { ...record, id_danh_muc: materialId, loai_danh_muc: 'kho_nvl' };
        });
      }
      if (leg.loaiKho === 'nvl' && leg.tenKho) {
        if (leg.loai === 'nhap') {
          // Nhập vào kho: thiếu bộ mã + tên + tên SX + kho thì thêm dòng kho_nvl.
          const attached = await deps.attachLiveKhoNvlIds(
            records,
            leg.lines.map(line => ({
              code: line.ma_hang,
              name: line.ten_hang,
              productionName: line.ten_nvl_sx,
              unit: line.don_vi,
              materialClass: line.phan_loai_nvl
            })),
            leg.tenKho
          );
          if (attached.error) throw new Error(attached.error);
          records = attached.records;
        } else {
          // Xuất khỏi kho: không tạo/sửa master — sai tên thì lỗi.
          records = await stampOutboundKhoNvlIds(
            records,
            leg.lines.map(line => ({
              code: line.ma_hang,
              name: line.ten_hang,
              productionName: line.ten_nvl_sx
            })),
            leg.tenKho
          );
        }
      }
      if (leg.loai === 'nhap' && leg.tenKho && header.returnToLots) {
        records = records.map((record, index) => {
          const lotId = text(leg.lines[index]?.id_dong_nhap_nguon);
          return lotId
            ? { ...record, id_dong_nhap_nguon: lotId, ma_phieu_nhap_nguon: text(leg.lines[index].ma_phieu_nhap_nguon) || null }
            : record;
        });
      }
      if (leg.loai === 'nhap' && keep) {
        records = records.map(record => {
          const old = keepLots.shift();
          if (!old) return record;
          const used = lotRow(old, keep.consumed);
          return { ...record, id: old.id, ...('so_luong_da_xuat' in used ? { so_luong_da_xuat: used.so_luong_da_xuat } : {}) };
        });
      }
      const table = await deps.writeTable(leg.loai);
      return tx.insertSlipRows(table, records, deps.optionalSlipColumns);
    };

    const nhapCodes: string[] = [];
    if (nhapLegs.length) {
      for (const [index, leg] of nhapLegs.entries()) {
        const code = codeOf('nhap', index);
        const rows = await writeOne(leg, code);
        nhapCodes.push(code);
        for (const row of rows) {
          const id = text(row.id);
          if (id) insertedNhapIds.push(id);
        }
        if (header.catalog === 'san_pham' && leg.tenKho) {
          tx.insert(
            deps.tables.nhapKho,
            leg.lines.map(line => ({
              ma_sp: line.ma_hang,
              ten_sp: line.ten_hang,
              don_vi: line.don_vi || 'Cái',
              loai_kho: leg.maKho || line.kho_dong_ma,
              ten_kho: leg.tenKho,
              ma_may: null,
              ten_may: null
            }))
          );
        }
      }
      maNhap = nhapCodes.join(',');
    }
    const xuatCodes: string[] = [];
    if (xuatLegs.length) {
      for (let index = 0; index < xuatLegs.length; index += 1) {
        const code = codeOf('xuat', index);
        const linkId = insertedNhapIds[0];
        await writeOne(xuatLegs[index], code, linkId ? { id: linkId, code: maNhap } : undefined);
        xuatCodes.push(code);
      }
      maXuat = xuatCodes.join(',');
    }
    return { maNhap: maNhap || null, maXuat: maXuat || null };
  }

  function isMissingColumnError(error: { message?: string } | null | undefined) {
    const msg = String(error?.message || '').toLowerCase();
    return msg.includes('column') && (msg.includes('does not exist') || msg.includes('schema cache'));
  }

  app.get('/api/xuat-nhap-tong-hop', async (req, res) => {
    if (!deps.supabase) return req.query.paged === '1'
      ? res.status(503).json({ error: 'Supabase chưa được cấu hình; không thể thống kê phiếu.' })
      : res.json({ records: [], total: 0, source: 'local' });
    const loai = text(req.query.loai);
    const from = text(req.query.from || req.query.tu_ngay);
    const to = text(req.query.to || req.query.den_ngay);
    const ncc = text(req.query.ncc || req.query.nguon_id || req.query.nha_cung_cap);
    const loaiNhap = text(req.query.loai_nhap);
    const loaiXuat = text(req.query.loai_xuat);
    const limit = Math.min(2000, Math.max(1, Number(req.query.limit) || 500));
    const paged = req.query.paged === '1';
    const cursor = text(req.query.cursor);
    const [cursorDate, cursorId] = cursor.split('|');
    if ((from && !isIsoDate(from)) || (to && !isIsoDate(to)) || (from && to && from > to) ||
        (cursor && (!isIsoDate(cursorDate) || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(cursorId || '') || cursor.split('|').length !== 2))) {
      return res.status(400).json({ error: 'Khoảng ngày hoặc con trỏ không hợp lệ.' });
    }
    const buildListQuery = (columns: string) => {
      let query = deps.supabase!.from(deps.tables.header).select(columns).order('ngay', { ascending: false }).order('id', { ascending: false }).limit(paged ? Math.min(500, limit) : limit + 1);
      if (cursor) query = query.or('ngay.lt.' + cursorDate + ',and(ngay.eq.' + cursorDate + ',id.lt.' + cursorId + ')');
      if (loai === 'nhap' || loai === 'xuat') query = query.eq('loai', loai);
      if (from) query = query.gte('ngay', from.slice(0, 10));
      if (to) query = query.lte('ngay', to.slice(0, 10));
      if (loaiNhap) query = query.eq('loai_nhap', loaiNhap);
      if (loaiXuat) query = query.eq('loai_xuat', loaiXuat);
      if (ncc) query = query.or(`nguon_id.eq.${ncc},dich_id.eq.${ncc}`);
      return query;
    };
    let { data, error } = await buildListQuery(SELECT);
    if (error && isMissingColumnError(error)) {
      ({ data, error } = await buildListQuery(SELECT_LEGACY));
    }
    if (error) {
      if (deps.isMissingTable(error)) return res.status(503).json({ error: tableMissing(error), records: [] });
      return res.status(500).json({ error: error.message || 'Không tải được phiếu tổng hợp.' });
    }
    const records = paged ? (data || []) : (data || []).slice(0, limit);
    const last = records[records.length - 1] as unknown as { ngay: string; id: string } | undefined;
    return res.json({ records, total: records.length, source: 'supabase',
      ...(paged ? { next_cursor: records.length === Math.min(500, limit) && last ? last.ngay + '|' + last.id : null } :
        { truncated: (data || []).length > limit }) });
  });

  app.post('/api/xuat-nhap-tong-hop/ton-danh-sach', async (req, res) => {
    try {
      const codes = [...new Set((Array.isArray(req.body?.codes) ? req.body.codes : [])
        .map((value: unknown) => text(value)).filter(Boolean))].slice(0, 5000);
      const tenKho = text(req.body?.ten_kho);
      if (!codes.length || !tenKho) return res.status(400).json({ error: 'Thiếu danh sách mã NVL hoặc kho.' });
      if (!deps.supabase) return res.json({ tons: {} });
      const tables = await deps.readTables(null);
      const matchCatalogId = await deps.slipsHaveCatalogStamp();
      const stock = await stockOfMany(codes, { loai: 'kho', id: tenKho }, 'nvl', tables, matchCatalogId);
      return res.json({ tons: Object.fromEntries(stock) });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Không tính được tồn NVL theo kho.' });
    }
  });

  /** Lô nhận hàng trả cho từng dòng của phiếu nhập lại (chỉ xem trước, lúc lưu server tính lại). */
  app.post('/api/xuat-nhap-tong-hop/lo-nhap-lai', async (req, res) => {
    try {
      const maMay = text(req.body?.ma_may);
      const raw = (Array.isArray(req.body?.lines) ? req.body.lines : []).slice(0, 200) as LedgerRow[];
      if (!maMay || !raw.length) return res.status(400).json({ error: 'Thiếu máy hoặc NVL cần nhập lại.' });
      if (!deps.supabase) return res.status(503).json({ error: 'Supabase chưa được cấu hình.' });
      const id = text(req.body?.phieu_id);
      let codes: string[] = [];
      if (id) {
        const { data, error } = await deps.supabase.from(deps.tables.header).select('ma_phieu_nhap').eq('id', id).limit(1);
        if (error) throw new Error(error.message);
        codes = splitSlipCodes((data || [])[0]?.ma_phieu_nhap);
      }
      const pools = await loadReturnLotPools(
        maMay,
        raw.map(line => ({ ma_hang: text(line?.ma_hang), ten_nvl_sx: text(line?.ten_nvl_sx), ten_kho: text(line?.ten_kho) })),
        id ? { id, codes } : undefined
      );
      return res.json({ pools });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Không tải được lô đã xuất cho máy.' });
    }
  });

  app.get('/api/xuat-nhap-tong-hop/ton', async (req, res) => {
    try {
      const code = text(req.query.ma_hang ?? req.query.ma);
      const tenKho = text(req.query.ten_kho);
      const maMay = text(req.query.ma_may);
      if (!code || (!tenKho && !maMay)) return res.status(400).json({ error: 'Thiếu mã hàng và kho hoặc máy.' });
      const catalog = text(req.query.catalog) === 'san_pham' ? 'san_pham' : 'nvl';
      const ton = await stockOf(code, tenKho ? { loai: 'kho', id: tenKho } : { loai: 'may', id: maMay }, catalog);
      return res.json({ ton, ma_hang: code, ten_kho: tenKho || null, ma_may: maMay || null });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Không tính được tồn.' });
    }
  });

  app.get('/api/ton-may', async (req, res) => {
    if (!deps.supabase) return res.json({ rows: [], total: 0, source: 'local' });
    const maMay = text(req.query.ma_may);
    if (!maMay) return res.status(400).json({ error: 'Thiếu ma_may.' });
    try {
      const tables = await deps.readTables(null);
      const map = new Map<string, { ma_nvl: string; ten_nvl: string; don_vi: string; nhap: number; xuat: number }>();
      for (const table of tables) {
        const { data, error } = await deps.supabase.from(table).select('ma_npl, ten_npl, don_vi, ten_kho, may, loai_phieu, so_luong').eq('may', maMay).limit(20000);
        if (error) continue;
        for (const row of (data || []) as Array<Record<string, unknown>>) {
          const code = text(row.ma_npl);
          if (!code) continue;
          const current = map.get(code) || { ma_nvl: code, ten_nvl: text(row.ten_npl), don_vi: text(row.don_vi), nhap: 0, xuat: 0 };
          const qty = Number(row.so_luong) || 0;
          const xuat = text(row.loai_phieu).toLowerCase() === 'xuat';
          const tenKho = text(row.ten_kho);
          const inbound = (xuat && Boolean(tenKho)) || (!xuat && !tenKho);
          if (inbound) current.nhap = round3(current.nhap + qty);
          else current.xuat = round3(current.xuat + qty);
          map.set(code, current);
        }
      }
      let catalog: unknown[] = [];
      const cat = await deps.supabase.from(deps.tables.nhapKho).select('ma_sp, ten_sp, don_vi, ma_may, ten_may, ten_kho').eq('ma_may', maMay).limit(5000);
      if (!cat.error) catalog = cat.data || [];
      const ngay = text(req.query.ngay);
      const ca = text(req.query.ca);
      let soTron: unknown[] = [];
      let baoCao: unknown[] = [];
      if (ngay) {
        const tron = await deps.supabase.from('so_tron').select('id, ngay, ma_may, ca, bang_ban_giao').eq('ma_may', maMay).eq('ngay', ngay).limit(20);
        if (!tron.error) {
          soTron = ((tron.data || []) as Array<Record<string, unknown>>).filter(row => !ca || text(row.ca) === ca);
        }
        const bc = await deps.supabase.from('bao_cao_may_nvl_ton').select('id, ngay, ma_may, ca, loai_bao_cao').eq('ma_may', maMay).eq('ngay', ngay).limit(50);
        if (!bc.error) baoCao = bc.data || [];
      }
      const rows = [...map.values()].map(row => ({ ...row, ton: round3(row.nhap - row.xuat) }));
      return res.json({ rows, catalog, so_tron: soTron, bao_cao_may_nvl_ton: baoCao, total: rows.length, source: 'supabase' });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Không tải được tồn máy.' });
    }
  });

  /** Kiểm tra rồi xếp phiếu vào transaction. Trả dòng header để caller ghi cùng transaction. */
  async function saveHeader(
    tx: SlipTransaction,
    header: ParsedHeader,
    existing?: Record<string, unknown>
  ) {
    // Catalog names are used transiently when attaching an inbound catalog row, never saved on the slip.
    if (header.catalog !== 'san_pham' && deps.supabase) {
      for (const line of header.lines) {
        const { data, error } = await deps.supabase.from(deps.tables.materials)
          .select('id,ma_npl,ten_npl,ten_nvl_sx,ten_kho,don_vi')
          .eq('ma_npl', line.ma_hang)
          .limit(200);
        if (error) throw new Error(`Không kiểm tra được NVL ${nvlLineLabel(line)}: ${error.message || 'Lỗi đọc danh mục.'}`);

        const rows = (data || []) as Array<Record<string, unknown>>;
        const sameText = (left: unknown, right: unknown) =>
          text(left).replace(/\s+/g, ' ').toLocaleLowerCase('vi') === text(right).replace(/\s+/g, ' ').toLocaleLowerCase('vi');
        const sameWarehouse = (left: unknown, right: unknown) =>
          deps.normalizeKho(text(left)) === deps.normalizeKho(text(right));
        // Nhập chọn danh mục ở bất kỳ kho nào; attachLiveKhoNvlIds gắn lại ID kho nhận.
        const lineWarehouse = header.loai === 'nhap' ? '' : line.kho_dong_ten || line.src_id;
        const idCandidate = line.material_id
          ? rows.find(row => text(row.id) === line.material_id)
          : undefined;
        const byId = idCandidate &&
          (!line.ten_nvl_sx || sameText(idCandidate.ten_nvl_sx, line.ten_nvl_sx)) &&
          (!lineWarehouse || sameWarehouse(idCandidate.ten_kho, lineWarehouse)) &&
          (!line.don_vi || sameText(idCandidate.don_vi, line.don_vi))
          ? idCandidate
          : undefined;
        // ID trên dòng có thể cũ/mất khi danh mục được đồng bộ lại. Chỉ tự khớp
        // thay thế khi mã + tên SX + kho (+ đơn vị nếu có) tạo ra đúng một NVL.
        const byIdentity = rows.filter(row =>
          (!line.ten_nvl_sx || sameText(row.ten_nvl_sx, line.ten_nvl_sx)) &&
          (!lineWarehouse || sameWarehouse(row.ten_kho, lineWarehouse)) &&
          (!line.don_vi || sameText(row.don_vi, line.don_vi))
        );
        const material = byId || (byIdentity.length === 1 ? byIdentity[0] : null);
        if (!material) {
          const detail = byIdentity.length > 1
            ? 'Có nhiều dòng cùng mã; hãy chọn đúng tên sản xuất và kho.'
            : 'Không tìm thấy dòng khớp mã, tên sản xuất và kho; hãy chọn lại NVL từ danh mục.';
          throw new Error(`NVL ${nvlLineLabel(line)}: ${detail}`);
        }
        line.material_id = text(material.id);
        line.ten_hang = text(material.ten_npl);
        line.ten_nvl_sx = line.ten_nvl_sx || text(material.ten_nvl_sx);
      }
    }
    if (!deps.supabase) throw new Error('Supabase chưa được cấu hình.');
    await assignReturnLots(header, existing);
    const oldNhapCodes = splitSlipCodes(existing?.ma_phieu_nhap);
    const oldXuatCodes = splitSlipCodes(existing?.ma_phieu_xuat);
    const oldCodes = [...oldXuatCodes, ...oldNhapCodes];
    await assertSourceStock(header, oldCodes, text(existing?.id) || undefined);
    const reason = header.loai === 'nhap'
      ? `Nhập tổng hợp ${header.dich.ten}`
      : `Xuất tổng hợp tới ${header.dich.ten}`;
    let codes: { maNhap: string | null; maXuat: string | null };
    if (existing) {
      const snapshot = await snapshotSlips(oldCodes);
      const consumed = await consumedByOthers(snapshot, oldCodes);
      const plan = await legPlan(header);
      const inbound = plan.filter(leg => leg.loai === 'nhap').flatMap(leg => leg.lines.map(line => ({
        ma_hang: line.ma_hang, ten_nvl_sx: line.ten_nvl_sx, ten_kho: leg.tenKho, so_luong: line.so_luong, don_gia: line.don_gia,
        tra_ve_lo: Boolean(header.returnToLots && leg.tenKho && text(line.id_dong_nhap_nguon))
      })));
      const oldInbound = new Map<string, LedgerRow>();
      for (const { row } of snapshot) {
        if (text(row.loai_phieu) === 'nhap' && !oldInbound.has(text(row.id))) oldInbound.set(text(row.id), row);
      }
      const { kept, blocked } = matchInboundRows([...oldInbound.values()], inbound, consumed, deps.normalizeKho);
      if (blocked) {
        throw new SlipInUseError(`Không sửa được: ${nvlLineLabel({ ma_hang: blocked.row.ma_npl, ten_nvl_sx: blocked.row.ten_nvl_sx })} của phiếu này đã được phiếu khác xuất ${blocked.consumed}. Giữ nguyên NVL, kho và số lượng không nhỏ hơn ${blocked.consumed}, hoặc sửa phiếu xuất đó trước.`);
      }
      if (header.loai === 'nhap') {
        await assertReturnedLotsFree(snapshot.map(({ row }) => row), header.returnToLots ? plan.filter(leg => leg.loai === 'nhap').flatMap(leg => leg.lines.map(line => ({
          loai_phieu: 'nhap', ten_kho: leg.tenKho, so_luong: line.so_luong, id_dong_nhap_nguon: line.id_dong_nhap_nguon
        }))) : [], 'sửa');
      }
      await assertStockAfterRevision(
        snapshot,
        plan.flatMap(leg => leg.lines.flatMap(line => stockEffectsOf(
          { loai_phieu: leg.loai, ten_kho: leg.tenKho, may: leg.may, so_luong: line.so_luong }, line.ma_hang
        ))),
        oldCodes,
        'sửa'
      );
      for (const code of oldCodes) tx.deleteSlip(deps.slipTables, code);
      codes = await writeLegs(tx, header, '', reason, { nhapCodes: oldNhapCodes, xuatCodes: oldXuatCodes, lots: kept, consumed });
      for (const [loaiPhieu, list] of [['xuat', oldXuatCodes], ['nhap', oldNhapCodes]] as const) {
        for (const code of list) {
          addHistory(tx, {
            maPhieu: code,
            loaiPhieu,
            loaiKho: header.catalog,
            ngayPhieu: header.ngay,
            ca: header.ca,
            nguoiSua: header.nguoiLap,
            snapshotCu: snapshot.filter(({ row }) => text(row.ma_phieu) === code).map(({ row }) => row)
          });
        }
      }
    } else {
      codes = await writeLegs(tx, header, '', reason);
    }
    for (const code of text(codes.maXuat).split(',').map(item => item.trim()).filter(Boolean)) {
      addHistory(tx, {
        maPhieu: code,
        loaiPhieu: 'xuat',
        loaiKho: header.catalog,
        ngayPhieu: header.ngay,
        ca: header.ca,
        nguoiSua: header.nguoiLap,
        snapshotCu: [],
        moi: true
      });
    }
    for (const code of text(codes.maNhap).split(',').map(item => item.trim()).filter(Boolean)) {
      addHistory(tx, {
        maPhieu: code,
        loaiPhieu: 'nhap',
        loaiKho: header.catalog,
        ngayPhieu: header.ngay,
        ca: header.ca,
        nguoiSua: header.nguoiLap,
        snapshotCu: [],
        moi: true
      });
    }
    // Xuất nhiều nguồn/đích: header giữ tên gộp để list hiển thị, chi tiết từng dòng trong chi_tiet.
    const xuatSrcLabels = header.loai === 'xuat'
      ? [...new Set(header.lines.map(line => line.nguon_dong_ten || line.nguon_dong_id).filter(Boolean))]
      : [];
    const xuatDestLabels = header.loai === 'xuat'
      ? [...new Set(header.lines.map(line => {
        const d = xuatLineDestOf(line);
        if (d.loai === 'may') return line.dich_dong_id || d.id;
        if (d.loai === 'phan_xuong') return `Phân xưởng ${d.id}`;
        if (d.loai === 'ncc') return line.dich_dong_id || d.id;
        return line.kho_dong_ten || d.id;
      }).filter(Boolean))]
      : [];
    const row = {
      loai: header.loai,
      ngay: header.ngay,
      kho_dich: header.loai === 'nhap'
        ? [...new Set(header.lines.map(line => line.kho_dong_ten).filter(Boolean))].join(', ')
        : xuatDestLabels.join(', ') || (header.dich.loai === 'kho' ? header.dich.ten : ''),
      nguon_loai: header.nguon?.loai || null,
      nguon_id: header.nguon?.id || (xuatSrcLabels.length ? xuatSrcLabels.join(', ') : null),
      dich_loai: header.dich.loai,
      dich_id: header.dich.id,
      ca: header.ca,
      loai_nhap: header.loaiNhap,
      loai_xuat: header.loaiXuat,
      chi_tiet: header.lines.map(line => ({ ...line, loai_danh_muc: header.catalog === 'san_pham' ? 'san_pham' : 'kho_nvl' })),
      ma_phieu_nhap: codes.maNhap,
      ma_phieu_xuat: codes.maXuat,
      trang_thai: 'hoan_thanh',
      nguoi_lap: header.nguoiLap,
      nguoi_giao: header.nguoiGiao,
      dia_diem: header.diaDiem,
      ly_do: header.lyDo,
      ghi_chu: header.ghiChu,
      dot_san_xuat_id: header.dotSanXuatId || null,
      dot_so: header.dotSo || null,
      phan_xuong: header.phanXuong || null,
      phieu_xuat_goc_id: header.phieuXuatGocId || null,
      phieu_xuat_goc_ma: header.phieuXuatGocMa || null
    };
    return row;
  }

  /** Trạng thái phiếu lúc đọc; database từ chối ghi nếu phiếu đã đổi từ lúc đó. */
  const unchanged = (current: Record<string, unknown>) =>
    current.updated_at ? { updated_at: current.updated_at } : {};

  /** Kiểm tra và ghi một phiếu mới. `also` xếp thêm thao tác vào cùng transaction (nhận số phiếu tạm). */
  const createSlip: CreateSlip = async (body, options = {}) => {
    try {
      // Màn hình gửi lại đúng phiếu vừa lưu (lần trước mất phản hồi): trả phiếu đã ghi, không ghi lần hai.
      const requestKey = isTransactionKey(options.requestKey) ? options.requestKey : '';
      if (requestKey && deps.supabase) {
        const done = await deps.findCommitted(requestKey);
        if (done) {
          const record = done.results.flat().find(row => Boolean(row && typeof row === 'object' && 'ma_phieu_chung' in row));
          return { status: 200, body: { success: true, record: record || null, already_saved: true } };
        }
      }
      const parsed = await parseBody(body);
      if ('error' in parsed) return { status: 400, body: { error: parsed.error } };
      if (!deps.supabase) return { status: 503, body: { error: 'Supabase chưa được cấu hình.' } };
      const tx = new SlipTransaction();
      const row = await saveHeader(tx, parsed.header);
      const linkedCodes = parsed.header.loai === 'nhap' ? row.ma_phieu_nhap : row.ma_phieu_xuat;
      const maChung = text((body as any)?.ma_phieu_chung) || splitSlipCodes(linkedCodes)[0];
      if (!maChung) return { status: 400, body: { error: 'Phiếu không có dòng nào để ghi.' } };
      const headerOp = tx.insert(deps.tables.header, [{ ...row, ma_phieu_chung: maChung }], { optional: HEADER_SX_COLUMNS });
      options.also?.(tx, maChung);
      const saved = await tx.commit(deps.commitSlips, requestKey || undefined);
      return { status: 201, body: { success: true, record: saved.rows(headerOp)[0] || null } };
    } catch (err: any) {
      const message = err.message || 'Lỗi khi lưu phiếu tổng hợp.';
      const status = err instanceof SlipConflictError ? 409 : err instanceof SlipInUseError || /không đủ|chỉ còn/.test(message) ? 400 : 500;
      return { status, body: { error: message } };
    }
  };

  app.post('/api/xuat-nhap-tong-hop', async (req, res) => {
    const result = await createSlip(req.body, { requestKey: (req.body as any)?.request_key });
    return res.status(result.status).json(result.body);
  });

  app.put('/api/xuat-nhap-tong-hop/:id', async (req, res) => {
    try {
      if (!deps.supabase) return res.status(503).json({ error: 'Supabase chưa được cấu hình.' });
      const id = text(req.params.id);
      let { data: existing, error: loadError } = await deps.supabase.from(deps.tables.header).select(SELECT).eq('id', id).limit(1);
      if (loadError && isMissingColumnError(loadError)) {
        ({ data: existing, error: loadError } = await deps.supabase.from(deps.tables.header).select(SELECT_LEGACY).eq('id', id).limit(1));
      }
      if (loadError) return res.status(500).json({ error: loadError.message });
      const current = (existing || [])[0] as Record<string, unknown> | undefined;
      if (!current) return res.status(404).json({ error: 'Không tìm thấy phiếu.' });
      if (text(current.trang_thai) === 'huy') return res.status(400).json({ error: 'Phiếu đã hủy — không sửa được.' });
      const parsed = await parseBody({ ...(req.body as object), loai: current.loai });
      if ('error' in parsed) return res.status(400).json({ error: parsed.error });
      const tx = new SlipTransaction();
      const row = await saveHeader(tx, parsed.header, current);
      const headerOp = tx.add({
        op: 'update', table: deps.tables.header, where: { id }, expect: unchanged(current), set: row, optional: HEADER_SX_COLUMNS, one: true
      });
      const saved = await tx.commit(deps.commitSlips);
      return res.json({ success: true, record: saved.rows(headerOp)[0] || null });
    } catch (err: any) {
      const message = err.message || 'Lỗi khi sửa phiếu tổng hợp.';
      return res.status(err instanceof SlipConflictError ? 409 : err instanceof SlipInUseError || /không đủ|chỉ còn/.test(message) ? 400 : 500).json({ error: message });
    }
  });

  app.post('/api/xuat-nhap-tong-hop/:id/huy', async (req, res) => {
    try {
      if (!deps.supabase) return res.status(503).json({ error: 'Supabase chưa được cấu hình.' });
      const id = text(req.params.id);
      let { data: existing, error: loadError } = await deps.supabase.from(deps.tables.header).select(SELECT).eq('id', id).limit(1);
      if (loadError && isMissingColumnError(loadError)) {
        ({ data: existing, error: loadError } = await deps.supabase.from(deps.tables.header).select(SELECT_LEGACY).eq('id', id).limit(1));
      }
      if (loadError) return res.status(500).json({ error: loadError.message });
      const current = (existing || [])[0] as Record<string, unknown> | undefined;
      if (!current) return res.status(404).json({ error: 'Không tìm thấy phiếu.' });
      if (text(current.trang_thai) === 'huy') return res.status(400).json({ error: 'Phiếu đã hủy.' });
      const lines = (Array.isArray(current.chi_tiet) ? current.chi_tiet : []) as DetailLine[];
      const dichLoai = text(current.dich_loai) === 'may' ? 'may' : 'kho';
      const dichId = text(current.dich_id);
      const catalog: 'nvl' | 'san_pham' = dichLoai === 'may' ? 'nvl' : 'nvl';
      const party = await loadParty(dichLoai, dichId);
      const resolvedCatalog: 'nvl' | 'san_pham' =
        'error' in party ? catalog : party.loai === 'may' || party.vatTu ? 'nvl' : 'san_pham';
      // Hủy phiếu xuất = lấy lại từ từng nơi đến → holder là đích từng dòng.
      // Phiếu nhập có thể gộp nhiều kho; dùng kho nhận trên từng dòng thay vì
      // `kho_dich` tổng hợp (có thể chứa nhiều tên kho nối bằng dấu phẩy).
      const huyPartyCache = new Map<string, Party>();
      const huyParty = async (kind: 'kho' | 'may', id: string): Promise<Party> => {
        const key = `${kind}|${id}`.toLowerCase();
        const hit = huyPartyCache.get(key);
        if (hit) return hit;
        const loaded = await loadParty(kind, id);
        if ('error' in loaded) throw new Error(loaded.error);
        huyPartyCache.set(key, loaded);
        return loaded;
      };
      for (const line of lines) {
        if (text(current.loai) === 'xuat') {
          const dest = xuatLineDestOf(line);
          if (!dest.id) return res.status(400).json({ error: `Dòng ${nvlLineLabel(line)}: thiếu nơi đến, không hủy được.` });
          // Phân xưởng là nơi ghi nhận sử dụng, không có tồn đích để kiểm tra khi đảo phiếu.
          if (dest.loai === 'ncc' || dest.loai === 'phan_xuong') continue;
          const destPartyOf = await huyParty(dest.loai, dest.id);
          const lineCatalog: 'nvl' | 'san_pham' =
            destPartyOf.loai === 'may' || destPartyOf.vatTu ? 'nvl' : 'san_pham';
          const holder = { loai: destPartyOf.loai === 'may' ? ('may' as const) : ('kho' as const), id: destPartyOf.id };
          const ton = await stockOf(line.ma_hang, holder, lineCatalog);
          if (ton + 1e-9 < Number(line.so_luong)) {
            return res.status(400).json({
              error: `${holder.loai === 'may' ? 'Máy' : 'Kho'} ${destPartyOf.ten || destPartyOf.id} chỉ còn ${ton} ${nvlLineLabel(line)} — không đủ để hủy.`
            });
          }
          continue;
        }
        const receivingWarehouse = text(line.kho_dong_id || line.kho_dong_ten || current.kho_dich || dichId);
        const holder =
          dichLoai === 'may'
            ? { loai: 'may' as const, id: dichId }
            : { loai: 'kho' as const, id: receivingWarehouse };
        const ton = await stockOf(line.ma_hang, holder, resolvedCatalog);
        if (ton + 1e-9 < Number(line.so_luong)) {
          return res.status(400).json({
            error: `${holder.loai === 'may' ? 'Máy' : 'Kho'} chỉ còn ${ton} ${nvlLineLabel(line)} — không đủ để hủy.`
          });
        }
      }
      if (text(current.loai) === 'nhap') {
        await assertReturnedLotsFree((await snapshotSlips(splitSlipCodes(current.ma_phieu_nhap))).map(({ row }) => row), [], 'hủy');
      }
      const destParty: Party = 'error' in party
        ? { loai: dichLoai, id: dichId, ten: text(current.kho_dich) || dichId, maKho: null, vatTu: resolvedCatalog === 'nvl' }
        : party;
      const caText = text(current.ca);
      const caList = caText.split(/[,;+]/).map(item => item.trim()).filter(Boolean);
      const tx = new SlipTransaction();
      const reason = `Hủy phiếu tổng hợp ${text(current.ma_phieu_chung)}`;
      // Phiếu đảo mang số của phiếu bị hủy, không lấy số mới trong bộ đếm.
      let huyCount = 0;
      const nextHuyCode = () => `${text(current.ma_phieu_chung)}-HUY${++huyCount > 1 ? huyCount : ''}`;
      const merged = { maNhap: '', maXuat: '' };
      const joinCode = (currentCode: string, next: string | null) => [currentCode, next || ''].filter(Boolean).join(',');
      if (text(current.loai) === 'nhap') {
        const groups = new Map<string, DetailLine[]>();
        for (const line of lines) {
          const receivingWarehouse = text(line.kho_dong_id || line.kho_dong_ten || current.kho_dich || dichId);
          const key = `${line.nguon_dong_loai}|${line.nguon_dong_id}|${receivingWarehouse}`;
          groups.set(key, [...(groups.get(key) || []), line]);
        }
        for (const group of groups.values()) {
          const sample = group[0];
          const fromKho = sample?.nguon_dong_loai === 'kho';
          const back = fromKho ? await loadParty('kho', text(sample?.nguon_dong_id)) : null;
          const backParty: Party = back && !('error' in back)
            ? back
            : await huyParty('kho', text(sample?.kho_dong_id || sample?.kho_dong_ten || current.kho_dich || dichId));
          const receivingParty = await huyParty('kho', text(sample?.kho_dong_id || sample?.kho_dong_ten || current.kho_dich || dichId));
          const header: ParsedHeader = {
            loai: 'xuat',
            ngay: new Date().toISOString().slice(0, 10),
            ca: caText || null,
            caList,
            nguon: null,
            dich: fromKho ? backParty : receivingParty,
            loaiNhap: 'Hủy phiếu tổng hợp',
            loaiXuat: 'Hủy phiếu tổng hợp',
            nguoiLap: text((req.body as any)?.nguoiLap) || text(current.nguoi_lap) || null,
            nguoiGiao: text(current.nguoi_giao) || null,
            diaDiem: text(current.dia_diem) || null,
            lyDo: reason,
            ghiChu: `Hủy ${text(current.ma_phieu_chung)}`,
            lines: group.map(line => ({
              ...line,
              nguon_dong_loai: 'kho',
              nguon_dong_id: receivingParty.ten || receivingParty.id,
              nguon_dong_ten: receivingParty.ten || receivingParty.id
            })),
            catalog: receivingParty.vatTu ? 'nvl' : resolvedCatalog,
            skipInbound: !fromKho
          };
          const codes = await writeLegs(tx, header, nextHuyCode(), reason);
          merged.maNhap = joinCode(merged.maNhap, codes.maNhap);
          merged.maXuat = joinCode(merged.maXuat, codes.maXuat);
        }
      } else {
        // Đảo phiếu xuất theo cặp (nguồn, đích): lấy từ đích trả về nguồn.
        // Dòng cũ không có src_* thì nguồn = nguồn header (nguon_loai/nguon_id).
        const legacySrc = text(current.nguon_loai) === 'kho' || text(current.nguon_loai) === 'may'
          ? { loai: text(current.nguon_loai) as 'kho' | 'may', id: text(current.nguon_id) }
          : null;
        const pairGroups = new Map<string, {
          src: { loai: 'kho' | 'may'; id: string };
          dest: { loai: 'kho' | 'may'; id: string };
          lines: DetailLine[];
        }>();
        const nccGroups = new Map<string, {
          src: { loai: 'kho' | 'may'; id: string };
          nccId: string;
          lines: DetailLine[];
        }>();
        const workshopGroups = new Map<string, {
          src: { loai: 'kho' | 'may'; id: string };
          lines: DetailLine[];
        }>();
        for (const line of lines) {
          const s = xuatLineSrcOf(line) || legacySrc;
          if (!s?.id) return res.status(400).json({ error: `Dòng ${nvlLineLabel(line)}: thiếu nguồn xuất, không hủy được.` });
          const d = xuatLineDestOf(line);
          if (!d.id) return res.status(400).json({ error: `Dòng ${nvlLineLabel(line)}: thiếu nơi đến, không hủy được.` });
          if (d.loai === 'ncc') {
            const key = `${s.loai}|${s.id}=>ncc|${d.id}`;
            const cur = nccGroups.get(key);
            if (cur) cur.lines.push(line);
            else nccGroups.set(key, { src: { loai: s.loai, id: s.id }, nccId: d.id, lines: [line] });
            continue;
          }
          if (d.loai === 'phan_xuong') {
            const key = `${s.loai}|${s.id}=>phan_xuong|${d.id}`;
            const cur = workshopGroups.get(key);
            if (cur) cur.lines.push(line);
            else workshopGroups.set(key, { src: { loai: s.loai, id: s.id }, lines: [line] });
            continue;
          }
          const key = `${s.loai}|${s.id}=>${d.loai}|${d.id}`;
          const cur = pairGroups.get(key);
          if (cur) cur.lines.push(line);
          else pairGroups.set(key, { src: { loai: s.loai, id: s.id }, dest: { loai: d.loai, id: d.id }, lines: [line] });
        }
        const today = new Date().toISOString().slice(0, 10);
        for (const pair of pairGroups.values()) {
          const takeFrom = await huyParty(pair.dest.loai, pair.dest.id);
          const giveBack = await huyParty(pair.src.loai, pair.src.id);
          const pairCatalog: 'nvl' | 'san_pham' =
            takeFrom.loai === 'may' || takeFrom.vatTu || giveBack.loai === 'may' || giveBack.vatTu ? 'nvl' : 'san_pham';
          const codes = await writeLegs(tx, {
            loai: 'xuat',
            ngay: today,
            ca: caText || null,
            caList,
            nguon: takeFrom,
            dich: giveBack,
            loaiNhap: 'Hủy phiếu tổng hợp',
            loaiXuat: 'Hủy phiếu tổng hợp',
            nguoiLap: text((req.body as any)?.nguoiLap) || text(current.nguoi_lap) || null,
            nguoiGiao: text(current.nguoi_giao) || null,
            diaDiem: text(current.dia_diem) || null,
            lyDo: reason,
            ghiChu: `Hủy ${text(current.ma_phieu_chung)}`,
            lines: pair.lines.map(line => ({
              ...line,
              // Đích mới = nguồn cũ (trả hàng về). legPlan đọc nguồn từ nguon_dong_*,
              // đích từ dich_dong_*/kho_dong_* — vế kho→máy chỉ sinh vế xuất (không double).
              dich_dong_loai: pair.src.loai,
              dich_dong_id: pair.src.id,
              kho_dong_id: pair.src.loai === 'kho' ? pair.src.id : '',
              kho_dong_ten: pair.src.loai === 'kho' ? giveBack.ten : '',
              kho_dong_ma: pair.src.loai === 'kho' ? giveBack.maKho : null,
              kho_dong_vat_tu: pair.src.loai === 'kho' ? giveBack.vatTu : false,
              nguon_dong_loai: takeFrom.loai,
              nguon_dong_id: takeFrom.id,
              nguon_dong_ten: takeFrom.ten
            })),
            catalog: pairCatalog,
            // Kho → máy bị hủy: hàng về lại đúng lô đã xuất.
            returnToLots: giveBack.loai === 'kho' && takeFrom.loai === 'may'
          }, nextHuyCode(), reason);
          merged.maXuat = joinCode(merged.maXuat, codes.maXuat);
          merged.maNhap = joinCode(merged.maNhap, codes.maNhap);
        }
        for (const group of nccGroups.values()) {
          if (group.src.loai !== 'kho') {
            return res.status(400).json({ error: 'Không hủy được phiếu trả nhà cung cấp khi nguồn không phải kho.' });
          }
          const ncc = await loadParty('ncc', group.nccId);
          if ('error' in ncc) return res.status(400).json({ error: ncc.error });
          const kho = await huyParty('kho', group.src.id);
          const codes = await writeLegs(tx, {
            loai: 'nhap',
            ngay: today,
            ca: caText || null,
            caList,
            nguon: ncc,
            dich: kho,
            loaiNhap: 'Hủy phiếu tổng hợp',
            loaiXuat: null,
            nguoiLap: text((req.body as any)?.nguoiLap) || text(current.nguoi_lap) || null,
            nguoiGiao: text(current.nguoi_giao) || null,
            diaDiem: text(current.dia_diem) || null,
            lyDo: reason,
            ghiChu: `Hủy ${text(current.ma_phieu_chung)}`,
            lines: group.lines.map(line => ({
              ...line,
              kho_dong_id: kho.id,
              kho_dong_ten: kho.ten,
              kho_dong_ma: kho.maKho,
              kho_dong_vat_tu: kho.vatTu,
              dich_dong_loai: '',
              dich_dong_id: ''
            })),
            catalog: 'nvl',
            returnToLots: true
          }, nextHuyCode(), reason);
          merged.maNhap = joinCode(merged.maNhap, codes.maNhap);
          merged.maXuat = joinCode(merged.maXuat, codes.maXuat);
        }
        for (const group of workshopGroups.values()) {
          const source = await huyParty(group.src.loai, group.src.id);
          const codes = await writeLegs(tx, {
            loai: 'nhap',
            ngay: today,
            ca: caText || null,
            caList,
            nguon: null,
            dich: source,
            loaiNhap: 'Hủy phiếu tổng hợp',
            loaiXuat: null,
            nguoiLap: text((req.body as any)?.nguoiLap) || text(current.nguoi_lap) || null,
            nguoiGiao: text(current.nguoi_giao) || null,
            diaDiem: text(current.dia_diem) || null,
            lyDo: reason,
            ghiChu: `Hủy ${text(current.ma_phieu_chung)}`,
            lines: group.lines.map(line => ({
              ...line,
              kho_dong_id: group.src.loai === 'kho' ? source.id : '',
              kho_dong_ten: group.src.loai === 'kho' ? source.ten : '',
              kho_dong_ma: group.src.loai === 'kho' ? source.maKho : null,
              kho_dong_vat_tu: group.src.loai === 'kho' ? source.vatTu : false,
              dich_dong_loai: '',
              dich_dong_id: ''
            })),
            catalog: 'nvl',
            returnToLots: true
          }, nextHuyCode(), reason);
          merged.maNhap = joinCode(merged.maNhap, codes.maNhap);
          merged.maXuat = joinCode(merged.maXuat, codes.maXuat);
        }
      }
      const codes = { maNhap: merged.maNhap || null, maXuat: merged.maXuat || null };
      const headerOp = tx.add({
        op: 'update',
        table: deps.tables.header,
        where: { id },
        expect: unchanged(current),
        set: { trang_thai: 'huy', ma_phieu_xuat_huy: codes.maXuat, ma_phieu_nhap_huy: codes.maNhap },
        one: true
      });
      const saved = await tx.commit(deps.commitSlips);
      return res.json({ success: true, record: saved.rows(headerOp)[0] || null, ...codes });
    } catch (err: any) {
      return res.status(err instanceof SlipConflictError ? 409 : err instanceof SlipInUseError ? 400 : 500).json({ error: err.message || 'Lỗi khi hủy phiếu tổng hợp.' });
    }
  });

  /** Xóa vĩnh viễn 1 phiếu theo id + các vế kho / phiếu đảo liên quan. */
  app.delete('/api/xuat-nhap-tong-hop/:id', async (req, res) => {
    try {
      if (!deps.supabase) return res.status(503).json({ error: 'Supabase chưa được cấu hình.' });
      const id = text(req.params.id);
      if (!id) return res.status(400).json({ error: 'Thiếu id phiếu.' });
      let { data: existing, error: loadError } = await deps.supabase.from(deps.tables.header).select(SELECT).eq('id', id).limit(1);
      if (loadError && isMissingColumnError(loadError)) {
        ({ data: existing, error: loadError } = await deps.supabase.from(deps.tables.header).select(SELECT_LEGACY).eq('id', id).limit(1));
      }
      if (loadError) return res.status(500).json({ error: loadError.message });
      const current = (existing || [])[0] as Record<string, unknown> | undefined;
      if (!current) return res.status(404).json({ error: 'Không tìm thấy phiếu.' });

      // Xóa xuất trước (trả tồn lô), rồi nhập, rồi phiếu đảo.
      const deletedSlips = [...new Set([
        ...splitSlipCodes(current.ma_phieu_xuat),
        ...splitSlipCodes(current.ma_phieu_xuat_huy),
        ...splitSlipCodes(current.ma_phieu_nhap),
        ...splitSlipCodes(current.ma_phieu_nhap_huy)
      ])];
      const snapshot = await snapshotSlips(deletedSlips);
      const consumed = await consumedByOthers(snapshot, deletedSlips);
      const used = snapshot.find(({ row }) => consumed.has(text(row.id)))?.row;
      if (used) {
        return res.status(400).json({
          error: `Không xóa được: ${nvlLineLabel({ ma_hang: used.ma_npl, ten_nvl_sx: used.ten_nvl_sx })} của phiếu này đã được phiếu khác xuất ${consumed.get(text(used.id))}. Hãy sửa hoặc xóa phiếu xuất đó trước.`
        });
      }
      await assertReturnedLotsFree(snapshot.map(({ row }) => row), [], 'xóa');
      await assertStockAfterRevision(snapshot, [], deletedSlips, 'xóa');
      const tx = new SlipTransaction();
      for (const code of deletedSlips) tx.deleteSlip(deps.slipTables, code);
      tx.add({ op: 'delete', table: deps.tables.header, where: { id }, expect: unchanged(current), one: true });
      for (const code of deletedSlips) {
        const rows = snapshot.filter(({ row }) => text(row.ma_phieu) === code).map(({ row }) => row);
        if (!rows.length) continue;
        addHistory(tx, {
          maPhieu: code,
          loaiPhieu: text(rows[0].loai_phieu),
          loaiKho: text(rows[0].loai_danh_muc) === 'san_pham' ? 'san_pham' : 'nvl',
          ngayPhieu: text(rows[0].ngay_phieu).slice(0, 10) || null,
          ca: text(rows[0].ca) || null,
          nguoiSua: null,
          snapshotCu: rows
        });
      }
      await tx.commit(deps.commitSlips);
      return res.json({
        success: true,
        id,
        ma_phieu_chung: text(current.ma_phieu_chung),
        deleted_slips: deletedSlips
      });
    } catch (err: any) {
      return res.status(err instanceof SlipConflictError ? 409 : err instanceof SlipInUseError ? 400 : 500).json({ error: err.message || 'Lỗi khi xóa phiếu tổng hợp.' });
    }
  });

  app.post('/api/xuat-nhap-tong-hop/ma-moi', async (req, res) => {
    if (!deps.supabase) return res.status(503).json({ error: 'Supabase chưa được cấu hình.' });
    const source = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const catalog = text(source.catalog) === 'san_pham' ? 'san_pham' : 'nvl';
    const code = text(source.code ?? source.ma);
    const name = text(source.name ?? source.ten);
    const unit = text(source.unit ?? source.don_vi) || (catalog === 'nvl' ? 'kg' : 'Cái');
    // NVL chỉ cần mã + tên NVL sản xuất (không còn tên NVL); thành phẩm vẫn cần tên.
    if (!code || (catalog !== 'nvl' && !name)) return res.status(400).json({ error: 'Nhập mã và tên.' });
    if (catalog === 'nvl') {
      // Master kho_nvl khóa unique mã + tên + tên SX + kho: thiếu kho sẽ thành dòng
      // trống kho hiện canonical "Kho NVL" 0/0/0 gây nhiễu; thiếu tên SX/phân loại sẽ
      // lệch với dòng ensure từ phiếu (cùng mã khác tên SX là các dòng khác nhau).
      const tenKhoNvl = text(source.ten_kho ?? source.tenKho ?? source.warehouse);
      const tenNvlSx = text(
        source.ten_nvl_sx ?? source.tenNvlSx ?? source.ten_san_xuat ?? source.tenSanXuat ?? source.productionName
      );
      const phanLoai = nvlCatalogPhanLoaiLabel(
        source.phan_loai ?? source.phanLoai ?? source.materialClass ?? source.warehouseClass ?? source.phan_loai_nvl
      );
      const sxName = tenNvlSx || name;
      if (!sxName) return res.status(400).json({ error: 'Nhập tên NVL sản xuất.' });
      if (!tenKhoNvl) return res.status(400).json({ error: 'Chọn kho NVL (Kho NVL Chính / Phụ / PC) để thêm mã.' });
      const kho = await loadParty('kho', tenKhoNvl);
      if ('error' in kho) return res.status(400).json({ error: kho.error });
      if (!kho.vatTu) return res.status(400).json({ error: `Kho "${kho.ten}" không phải kho NVL.` });
      const group = await deps.lookupNvlGroup(code, sxName, kho.ten);
      if (group.duplicateId) {
        const existing = await deps.supabase.from(deps.tables.materials).select().eq('id', group.duplicateId).limit(1);
        if (existing.error) return res.status(500).json({ error: existing.error.message });
        const hit = ((existing.data || []) as Array<Record<string, unknown>>)[0];
        if (hit) return res.status(200).json({ success: true, duplicate: true, item: { ...hit, ten_npl: sxName } });
      }
      const baseRecord: Record<string, unknown> = { ma_npl: code, ten_npl: null, don_vi: unit };
      const fullRecord: Record<string, unknown> = {
        ...baseRecord,
        ...(group.groupCode ? { ma_nhom: group.groupCode } : {}),
        ten_nvl_sx: sxName,
        ten_kho: kho.ten,
        loai_kho: kho.maKho || (await deps.resolveMaKho(kho.ten, 'kho_nvl')),
        ...(phanLoai ? { phan_loai: phanLoai } : {})
      };
      const selectAll = async (record: Record<string, unknown>) =>
        deps.supabase!.from(deps.tables.materials).insert(record).select().limit(1);
      let nvlResult = await selectAll(fullRecord);
      if (nvlResult.error && deps.isMissingColumn(nvlResult.error)) {
        // DB cũ thiếu cột: thử bỏ phan_loai trước, rồi bỏ tên SX/kho.
        const withoutPhanLoai: Record<string, unknown> = { ...fullRecord };
        delete withoutPhanLoai.phan_loai;
        nvlResult = await selectAll(withoutPhanLoai);
        if (nvlResult.error && deps.isMissingColumn(nvlResult.error)) {
          nvlResult = await selectAll(baseRecord);
        }
      }
      if (nvlResult.error) {
        // Trùng unique mã + tên + tên SX + kho: trả dòng đang sống thay vì 500.
        if (String((nvlResult.error as { code?: unknown }).code || '') === '23505') {
          const existing = await deps.supabase!
            .from(deps.tables.materials)
            .select()
            .eq('ma_npl', code)
            .limit(500);
          if (!existing.error) {
            const hit = ((existing.data || []) as Array<Record<string, unknown>>).find(
              item =>
                text(item.ten_nvl_sx) === sxName &&
                deps.normalizeKho(text(item.ten_kho)) === deps.normalizeKho(kho.ten)
            );
            if (hit) return res.status(200).json({ success: true, duplicate: true, item: { ...hit, ten_npl: sxName } });
          }
          return res.status(409).json({ error: 'Mã và tên NVL sản xuất đã tồn tại trong kho này.' });
        }
        return res.status(500).json({ error: nvlResult.error.message || 'Không thêm được NVL.' });
      }
      const { data, error } = nvlResult;
      if (error) return res.status(500).json({ error: error.message || 'Không thêm được NVL.' });
      // Trả `ten_npl` = tên NVL sản xuất để form phiếu vẫn có tên hiển thị.
      return res.status(201).json({
        success: true,
        item: { ...((data || [])[0] || { ma_npl: code, don_vi: unit }), ten_npl: sxName }
      });
    }
    const tenKho = text(source.ten_kho);
    const saved = await deps.insertNhapKho([
      {
        ma_sp: code,
        ten_sp: name,
        don_vi: unit,
        loai_kho: tenKho ? await deps.resolveMaKho(tenKho) : 'kho_thanh_pham',
        ten_kho: tenKho,
        ma_may: null,
        ten_may: null
      }
    ]);
    if (!saved.saved) return res.status(500).json({ error: saved.error || 'Không thêm được sản phẩm vào sổ kho.' });
    return res.status(201).json({ success: true, item: { ma_sp: code, ten_sp: name, don_vi: unit, ten_kho: tenKho } });
  });

  return { createSlip };
}

export async function aggregateSlipOwnsCode(
  supabase: { from: (table: string) => any } | null,
  table: string,
  maPhieu: string,
  isMissingTable: (error: { message?: string; code?: string } | null) => boolean
): Promise<boolean> {
  if (!supabase || !maPhieu) return false;
  const { data, error } = await supabase
    .from(table)
    .select('id, ma_phieu_nhap, ma_phieu_xuat, ma_phieu_nhap_huy, ma_phieu_xuat_huy')
    .or(`ma_phieu_nhap.eq.${maPhieu},ma_phieu_xuat.eq.${maPhieu},ma_phieu_nhap_huy.eq.${maPhieu},ma_phieu_xuat_huy.eq.${maPhieu}`)
    .limit(1);
  if (error) {
    if (isMissingTable(error) || /ma_phieu_.*_huy/i.test(error.message || '')) return false;
    return false;
  }
  return Array.isArray(data) && data.length > 0;
}
