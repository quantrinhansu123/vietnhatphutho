import { parseLocalizedNumber } from '../utils';
import { truncateTo4Decimals } from './weightTruncate';
export type WorkshopType = 'rong' | 'dac' | 'song' | 'unknown';

export function normalizeNhomVatTuPhuKey(group: string): string {
  const s = (group || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
  if (s.includes('bang dinh') || s.includes('bang keo')) return 'Băng Dính';
  if (s.includes('bat doc') || s.includes('bat boc')) return 'Bạt Dọc';
  if (s.includes('mang')) return 'Màng';
  if (s.includes('tem')) return 'Tem';
  if (s.includes('muc in')) return 'Mực In';
  if (s.includes('kep sat')) return 'Kẹp Sắt';
  if (s.includes('day dai') || s.includes('day buoc')) return 'Dây Đai';
  if (s.includes('dung moi')) return 'Dung Môi';
  return (group || '').trim();
}

export function isTapeOrStampMaterial(groupOrName: string): boolean {
  const norm = normalizeNhomVatTuPhuKey(groupOrName);
  return norm === 'Băng Dính' || norm === 'Tem';
}

export function resolveWorkshopType(nhomVthh: string): WorkshopType {
  const s = (nhomVthh || '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (s.includes('rong')) return 'rong';
  if (s.includes('dac')) return 'dac';
  if (s.includes('song')) return 'song';
  return 'unknown';
}

export function canonicalVthhFromWorkshop(type: WorkshopType): string {
  if (type === 'rong') return 'TP; PX Rỗng';
  if (type === 'dac') return 'TP; PX Đặc';
  if (type === 'song') return 'TP; PX Sóng';
  return '';
}

/** Họ mã AMIS thường gặp: ECR = Rỗng, STS = Sóng, STD = Đặc. */
export function canonicalVthhFromAmisCode(code?: string): string | null {
  const text = String(code || '').trim().toUpperCase();
  if (/^ECR\d/i.test(text)) return 'TP; PX Rỗng';
  if (/^STS\d/i.test(text)) return 'TP; PX Sóng';
  if (/^STD\d/i.test(text)) return 'TP; PX Đặc';
  return null;
}

export function getProductCanonicalVthh(nhomVthh?: string): string | null {
  const canonical = canonicalVthhFromWorkshop(resolveWorkshopType(nhomVthh || ''));
  return canonical || null;
}

const WORKSHOP_PX_SHORT_LABEL: Record<Exclude<WorkshopType, 'unknown'>, string> = {
  song: 'Sóng',
  dac: 'Đặc',
  rong: 'Rỗng'
};

const WORKSHOP_PX_SHORT_ORDER = ['Sóng', 'Đặc', 'Rỗng'] as const;

/** Nhãn ngắn Đặc / Rỗng / Sóng. Chuỗi không thuộc 3 phân xưởng thì trả về rỗng. */
export function workshopPxShortLabel(value: string): string {
  const type = resolveWorkshopType(value);
  if (type === 'unknown') return '';
  return WORKSHOP_PX_SHORT_LABEL[type];
}

/** Gom nhãn Đặc / Rỗng / Sóng, mỗi loại một lần, thứ tự Sóng → Đặc → Rỗng. */
export function collectWorkshopPxLabels(sources: Array<string | null | undefined>): string[] {
  const found = new Set<string>();
  for (const source of sources) {
    const label = workshopPxShortLabel(String(source || ''));
    if (label) found.add(label);
  }
  return WORKSHOP_PX_SHORT_ORDER.filter(label => found.has(label));
}

export function roundWeight4(val: number): number {
  return Math.round(val * 10000) / 10000;
}

export function calcAuxiliaryWeight(
  workshop: WorkshopType,
  nhomVatTuPhu: string,
  donVi: string,
  giaTri: number | null
): number | null {
  if (giaTri === null || !Number.isFinite(giaTri)) return null;

  // 2.4 Nếu nvl phụ có đơn vị tính là kg thì không cần công thức số lượng * trọng lượng,
  // mà trọng lượng sậ bằng với giá trị luôn.
  const normUnit = (donVi || '').trim().toLowerCase();
  if (normUnit === 'kg') {
    return roundWeight4(giaTri);
  }

  const group = normalizeNhomVatTuPhuKey(nhomVatTuPhu);

  // 2.1 Nhóm VTHH là TP; PX Rỗng: BÃng dính 0.5kg, Tem 0.0023kg
  if (workshop === 'rong') {
    if (group === 'Băng Dính') return roundWeight4(giaTri * 0.5);
    if (group === 'Tem') return roundWeight4(giaTri * 0.0023);
  }

  // 2.2 Nhóm VTHH là TP; PX Đặc: Băng dính 0.4kg, Tem 0.0013kg
  if (workshop === 'dac') {
    if (group === 'Băng Dính') return roundWeight4(giaTri * 0.4);
    if (group === 'Tem') return roundWeight4(giaTri * 0.0013);
  }

  // 2.3 Nhóm VTHH là TP; PX Sóng: Tem: 0.0013kg, Băng dính: 0.4kg
  if (workshop === 'song') {
    if (group === 'Băng Dính') return roundWeight4(giaTri * 0.4);
    if (group === 'Tem') return roundWeight4(giaTri * 0.0013);
  }

  return roundWeight4(giaTri);
}

export function getAllowedSecondaryGroups(workshop: WorkshopType): string[] | null {
  if (workshop === 'rong') {
    return ['Băng Dính', 'Màng', 'Tem'];
  }
  if (workshop === 'dac') {
    return ['Tem', 'Băng Dính', 'Bạt Dọc', 'Màng', 'Kẹp Sắt', 'Dây Đai'];
  }
  if (workshop === 'song') {
    return ['Tem', 'Băng Dính', 'Bạt Dọc', 'Mực In', 'Dung Môi'];
  }
  return null;
}

type PreferredMaterial = {
  code: string;
  name: string;
  productionName: string;
  phanLoai: string;
  warehouse?: string;
};

function isSecondaryMaterialWarehouse(value: unknown): boolean {
  const key = String(value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ');
  return key === 'kho nvl phu' || key === 'kho pc';
}

function pickMaterialsByClassification<T extends PreferredMaterial>(materials: T[], phanLoai: string): T[] {
  return materials
    .filter(item => item.phanLoai === phanLoai)
    .sort((a, b) =>
    `${a.code} ${a.name} ${a.productionName}`.localeCompare(
      `${b.code} ${b.name} ${b.productionName}`,
      'vi'
    )
  );
}

/**
 * NVL chính: giữ riêng từng bản ghi danh mục có phân loại Nguyên vật liệu chính,
 * kể cả khi mã/tên trùng nhau; material_id xác định đúng NVL và kho.
 */
export function pickPreferredMainMaterials<T extends PreferredMaterial>(materials: T[]): T[] {
  return pickMaterialsByClassification(materials, 'Nguyên vật liệu chính');
}

/**
 * NVL phụ: giữ riêng từng bản ghi danh mục có phân loại Nguyên vật liệu phụ,
 * kể cả khi mã/tên trùng nhau; material_id xác định đúng NVL và kho.
 */
export function pickPreferredSecondaryMaterials<T extends PreferredMaterial>(materials: T[]): T[] {
  return materials
    .filter(item => item.phanLoai === 'Nguyên vật liệu phụ' || isSecondaryMaterialWarehouse(item.warehouse))
    .sort((a, b) =>
      `${a.code} ${a.name} ${a.productionName}`.localeCompare(
        `${b.code} ${b.name} ${b.productionName}`,
        'vi'
      )
    );
}

export function filterSecondaryMaterialOptions<T extends {
  id?: string;
  code: string;
  name?: string;
  productionName?: string;
  nhomVatTuPhu?: string;
  warehouse?: string;
}>(
  options: T[],
  allowedGroups: string[] | null,
  currentLine?: { materialId?: string; maNvl?: string }
): T[] {
  if (!allowedGroups || allowedGroups.length === 0) return options;
  const set = new Set(allowedGroups.map(normalizeNhomVatTuPhuKey));
  return options.filter(item => {
    // Hiển thị đầy đủ Kho NVL Phụ và Kho PC, kể cả vật tư không thuộc nhóm lọc theo xưởng.
    if (isSecondaryMaterialWarehouse(item.warehouse)) return true;
    if (currentLine && ((item.id && item.id === currentLine.materialId) || item.code === currentLine.maNvl)) {
      return true;
    }
    // Dữ liệu danh mục cũ có thể chưa được gán `nhom_vat_tu_phu`.
    // Suy nhóm từ tên/mã để các NVL như Băng dính, Bạt bọc vẫn xuất hiện trong picker.
    const groupSource = String(item.nhomVatTuPhu || '').trim() ||
      [item.name, item.productionName, item.code].map(value => String(value || '').trim()).filter(Boolean).join(' ');
    const groupKey = normalizeNhomVatTuPhuKey(groupSource);
    return set.has(groupKey);
  });
}

/** Chuẩn hóa chuỗi mã lệnh SX cho tên phiếu: các mã cách nhau bằng ` - `. */
export function normalizeMixingSlipOrderCodes(value?: string | null): string {
  const codes = String(value ?? '')
    .split(/[,;|/]+/)
    .map(part => part.trim())
    .filter(Boolean);
  return codes.join(' - ');
}

/** Ghép tên phiếu trộn định mức: `PTĐM - <tên máy> - <mã lệnh SX>` (không ghép ngày, nhiều mã nối bằng ` - `). */
export function formatMixingNormSlipName(
  tenMay?: string | null,
  maLenhSx?: string | null
): string {
  const parts: string[] = ['PTĐM'];
  const may = String(tenMay ?? '').trim();
  const ref = normalizeMixingSlipOrderCodes(maLenhSx);
  if (may) parts.push(may);
  if (ref) parts.push(ref);
  return parts.join(' - ');
}

/** Bỏ hậu tố phiên bản để luôn lấy đúng tên của phiếu định mức ban đầu. */
export function stripMixingNormRevisionSuffix(value?: string | null): string {
  return String(value ?? '')
    .replace(/\s*-\s*tỷ lệ\s+\d+\s*$/iu, '')
    .trim();
}

/** Tên một phiên bản thay đổi định mức, ví dụ "PTĐM ... - tỷ lệ 2". */
export function buildMixingNormRevisionName(baseName: string, revision: number): string {
  const normalizedRevision = Math.max(1, Math.trunc(Number(revision) || 1));
  const normalizedBaseName = stripMixingNormRevisionSuffix(baseName) || 'PTĐM';
  return `${normalizedBaseName} - tỷ lệ ${normalizedRevision}`;
}

/** Đọc số lần thay đổi từ hậu tố tên phiếu. */
export function getMixingNormRevisionNumber(value?: string | null): number {
  const match = String(value ?? '').trim().match(/\s-\s*tỷ lệ\s+(\d+)\s*$/iu);
  return match ? Math.max(0, Math.trunc(Number(match[1]) || 0)) : 0;
}

type MixingNormHistoryLine = {
  material_id?: unknown;
  ma_nvl?: unknown;
  ten_nvl?: unknown;
  ten_nvl_san_xuat?: unknown;
  nhom_vthh?: unknown;
  gia_tri?: unknown;
  don_vi?: unknown;
  khoi_luong?: unknown;
  tong_khoi_luong?: unknown;
};

type MixingNormHistoryProduct = {
  loai?: unknown;
  dinh_luong_coi?: unknown;
  san_pham_id?: unknown;
  san_pham_ids?: unknown;
  ma_sp?: unknown;
  nvl?: MixingNormHistoryLine[];
  chi_tiet?: MixingNormHistoryLine[];
  nvl_phu?: MixingNormHistoryLine[];
};

function normalizeHistoryNumber(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const parsed = parseLocalizedNumber(value);
  return Number.isFinite(parsed) ? Math.round(parsed * 1_000_000) / 1_000_000 : null;
}

type MixingNormFormula = { kind: 'chinh' | 'phu'; lines: MixingNormHistoryLine[] };

/** Các danh sách NVL trên phiếu; không gắn với SP vì đổi SP không phải là đổi tỷ lệ. */
function mixingNormFormulas(products: MixingNormHistoryProduct[]): MixingNormFormula[] {
  return (Array.isArray(products) ? products : []).flatMap(product => {
    const batch = normalizeHistoryNumber(product.dinh_luong_coi);
    const main = Array.isArray(product.nvl) ? product.nvl : Array.isArray(product.chi_tiet) ? product.chi_tiet : [];
    const formulas: MixingNormFormula[] = [
      {
        kind: 'chinh',
        // Phiếu cũ nhập theo % được form đổi sang kg/cối khi mở, nên quy về kg trước khi so.
        lines: String(product.loai ?? '').trim() === 'nvl_phu' ? [] : main.map(line => {
          const percent = normalizeHistoryNumber(line.gia_tri);
          return String(line.don_vi ?? '').trim() === '%' && percent !== null && batch
            ? { ...line, gia_tri: truncateTo4Decimals((percent / 100) * batch) }
            : line;
        })
      },
      { kind: 'phu', lines: Array.isArray(product.nvl_phu) ? product.nvl_phu : [] }
    ];
    return formulas.filter(formula => formula.lines.length > 0);
  });
}

function isSameHistoryLine(a: MixingNormHistoryLine, b: MixingNormHistoryLine): boolean {
  const text = (value: unknown) => String(value ?? '').trim().toLocaleLowerCase('vi');
  const sameId = Boolean(text(a.material_id)) && text(a.material_id) === text(b.material_id);
  const nameOf = (line: MixingNormHistoryLine) => text(line.ten_nvl_san_xuat) || text(line.ten_nvl);
  const sameName = text(a.ma_nvl) === text(b.ma_nvl) && nameOf(a) === nameOf(b) &&
    Boolean(text(a.ma_nvl) || nameOf(a));
  if (!sameId && !sameName) return false;
  // Băng dính / tem chọn theo nhóm VTHH; phiếu cũ chưa lưu nhóm thì không coi là đổi.
  if (text(a.nhom_vthh) && text(b.nhom_vthh) && text(a.nhom_vthh) !== text(b.nhom_vthh)) return false;
  const left = normalizeHistoryNumber(a.gia_tri);
  const right = normalizeHistoryNumber(b.gia_tri);
  return left === null || right === null ? left === right : Math.abs(left - right) < 0.00001;
}

/** Hai danh sách khớp từng phần tử, không xét thứ tự. */
function matchesInAnyOrder<T>(a: T[], b: T[], same: (x: T, y: T) => boolean): boolean {
  if (a.length !== b.length) return false;
  const rest = [...b];
  return a.every(item => {
    const index = rest.findIndex(other => same(item, other));
    if (index < 0) return false;
    rest.splice(index, 1);
    return true;
  });
}

/**
 * FE dùng hàm này để quyết định có tạo tỷ lệ mới hay lưu đè phiếu đang sửa.
 * Chỉ tính là đổi khi thêm / bớt / thay NVL chính, NVL phụ hoặc sửa giá trị của chúng.
 * Đổi SP, hao hụt, số lượng (kéo theo tổng KG tính lại), tên, ghi chú, ngày, máy: giữ nguyên tỷ lệ.
 */
export function hasMixingNormMaterialWeightChanges(
  before: MixingNormHistoryProduct[],
  after: MixingNormHistoryProduct[]
): boolean {
  return !matchesInAnyOrder(
    mixingNormFormulas(before),
    mixingNormFormulas(after),
    (a, b) => a.kind === b.kind && matchesInAnyOrder(a.lines, b.lines, isSameHistoryLine)
  );
}

/** Ẩn nhãn chuẩn kiểu STD01/STD02 trên phiếu in. */
export function isMixingNormStdLabel(value?: string | null): boolean {
  return /^STD\s*\d+$/i.test(String(value ?? '').trim());
}

/** Lấy phần ghi chú còn lại sau khi bỏ tiền tố STD0x. */
export function stripMixingNormStdPrefix(value?: string | null): string {
  return String(value ?? '')
    .replace(/^\s*STD\s*\d+\s*[-–—:]?\s*/i, '')
    .trim();
}

/**
 * Tính trọng lượng định mức (kg/ĐVT) cho nguyên vật liệu phụ.
 * - Băng Dính: Rỗng = 0.5 kg/cuộn, Đặc/Sóng = 0.4 kg/cuộn
 * - Tem: Rỗng = 0.0023 kg/cái, Đặc/Sóng = 0.0013 kg/cái
 * - Đơn vị kg: luôn bằng 1.0
 */
export function resolveAuxiliaryWeightPerUnit(
  groupOrName: string,
  nhomVthh?: string | null,
  unit?: string | null
): number | undefined {
  const normUnit = (unit || '').trim().toLowerCase();
  if (normUnit === 'kg') return 1.0;
  const group = normalizeNhomVatTuPhuKey(groupOrName || '');
  const ws = resolveWorkshopType(nhomVthh || '');

  if (group === 'Băng Dính') {
    if (ws === 'rong') return 0.5;
    if (ws === 'dac' || ws === 'song') return 0.4;
    return 0.5;
  }
  if (group === 'Tem') {
    if (ws === 'rong') return 0.0023;
    if (ws === 'dac' || ws === 'song') return 0.0013;
    return 0.0023;
  }
  return undefined;
}


