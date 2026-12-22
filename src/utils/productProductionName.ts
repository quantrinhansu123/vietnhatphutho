/** Suy luận thông số + ghép tên sản xuất theo nhóm VTHH (Đặc / Sóng / Rỗng). */

import { truncateTo4Decimals } from './weightTruncate';

export type ProductPxGroup = 'dac' | 'song' | 'rong' | 'other';

export const FILM_OPTIONS = ['ECO', 'STD', 'SUN PC', 'HA', 'LUX'] as const;

export const WASTE_GRADE_OPTIONS = [
  'hàng chạy 100% NS Off',
  'chạy 100% NS OFF',
  'hàng 100% NS Off',
  'hàng chạy 100% phế',
  'hàng nguyên phế',
  'hàng tiêu chuẩn',
  '(GIÁ RẺ)',
  '100% NS'
] as const;

/** Màu dài đứng trước màu ngắn để `trắng sữa` không bị nhận thành `trắng`. */
export const PRODUCT_COLOR_OPTIONS = [
  'xanh lá cây',
  'trắng trong',
  'trắng sứ',
  'trắng sữa',
  'trắng xứ',
  'xám khói',
  'khuếch tán',
  'trắng',
  'xanh',
  'xám',
  'xdt',
  'trà',
  'đen',
  'đỏ',
  'vàng',
  'hồng',
  'nâu',
  'cam'
] as const;

export interface AmisSpecs {
  doLi: string;
  doDayM: string;
  zem: string;
}

export interface ProductionNameParts {
  /** Miền danh mục nguồn; độc lập với miền của đơn sản xuất tổng hợp. */
  mien?: string;
  songPhang?: boolean;
  tenGoc: string;
  doLi: string;
  doDayM: string;
  doDaiM: string;
  mang: string;
  hangPhe: string;
  /** Chỉ chứa `(đm n li)` — định mức kg nằm ở `dinhMucKg`. */
  doLiDm: string;
  /** `(đm n kg)` — định mức kg (Sóng / đơn miền nam). */
  dinhMucKg: string;
  /** Mét dài tấm tiêu chuẩn của ĐM kg (Sóng), vd `6m` trong `ĐM 9.5KG/6M`. */
  doDaiTamTieuChuan?: string;
  /** `TCMB` (tiêu chuẩn miền bắc) hoặc ''. */
  tcmb: string;
  /** `6ZEM`, `8ZEM` — nối ngay sau sóng (Sóng) / sau màu (Đặc). */
  zem: string;
  /** Số sóng (`11` của `11 SÓNG`). */
  soSong: string;
  /** Màu tấm. `Trắng` và `trắng sữa` là hai màu khác nhau. `trắng xứ` chuẩn hóa thành `trắng sữa`. */
  mau?: string;
  /** Token `NP` đứng riêng, không phải NP2. */
  np?: string;
  /** Tiêu chuẩn miền nam. */
  tcmn?: string;
  /** `Giá rẻ` — cột riêng, không gộp vào hàng phế. */
  giaRe?: string;
  /** Token `OFF` của nhóm Đặc. */
  off?: string;
}

/** `(đm n li|kg)` hoặc `( ĐM nKG )` / `( ĐM nKG/6M )`. */
const DO_LI_DM_RE = /\(\s*đm\s*([\d.,]+)\s*(li|kg)(?:\s*\/\s*[\d.,]+\s*m)?\s*\)/iu;
const TCMB_RE = /\bTCMB\b/iu;
const SONG_COUNT_RE = /(\d+)\s*sóng\b/iu;
/** Tên master có thể ghi `5KG/6M` hoặc `5KG/6`, không có nhãn ĐM. */
const KG_PER_STANDARD_LENGTH_RE = /(\d+(?:[.,]\d+)?)\s*kg\s*\/\s*(\d+(?:[.,]\d+)?)\s*m?\b/iu;
const AMIS_LI_RE = /-\s*([\d.,]+)\s*li\b/iu;
const AMIS_DAY_RE = /\*\s*([\d.,]+)\s*m\b/iu;
const AMIS_ZEM_RE = /(\d+(?:[.,]\d+)?)\s*zem\b/iu;
const NAME_MANG_RE = /(?:màng\s+)?(ECO|STD|SUN\s*PC|HA|LUX|STANDA)\b/iu;
const NAME_HANG_PHE_RE =
  /(hàng\s+chạy\s+100%\s+NS\s+Off|hàng\s+100%\s+NS\s+Off|hàng\s+chạy\s+100%\s+phế|hàng\s+100%\s+phế|chạy\s+100%\s+phế|hàng\s+nguyên\s+phế|hàng\s+tiêu\s+chuẩn|100%\s*NS\b|\(\s*GIÁ\s+RẺ\s*\))/iu;
const NAME_MANG_SEGMENT_RE = /^(?:màng\s+)?(?:ECO|STD|SUN\s*PC|HA|LUX|STANDA)$/iu;
const NAME_HANG_PHE_QUALIFIER_RE = /^(?:NP|OFF|hàng\s+chạy\s+100%\s+NS\s+Off|hàng\s+100%\s+NS\s+Off|hàng\s+chạy\s+100%\s+phế|hàng\s+100%\s+phế|chạy\s+100%\s+phế|hàng\s+nguyên\s+phế|hàng\s+tiêu\s+chuẩn|100%\s*NS)$/iu;
const TRAILING_PRODUCTION_QUALIFIERS_RE = /((?:\s*[-–—]\s*(?:(?:màng\s+)?(?:ECO|STD|SUN\s*PC|HA|LUX|STANDA)|NP|OFF|hàng\s+chạy\s+100%\s+NS\s+Off|hàng\s+100%\s+NS\s+Off|hàng\s+chạy\s+100%\s+phế|hàng\s+100%\s+phế|chạy\s+100%\s+phế|hàng\s+nguyên\s+phế|hàng\s+tiêu\s+chuẩn|100%\s*NS))+\s*)$/iu;
/** Token OFF đứng riêng (không khớp OFFICE). */
const BARE_OFF_TOKEN_RE = /(^|[\s-])OFF(?=[\s-]|$)/iu;
/** Mét sau dấu `-` (standalone), cho phép text theo sau như `30m hàng…`. */
const DASH_METER_RE = /-\s*([\d.,]+)\s*m(?=\b)/giu;
/** Mọi token mét trong chuỗi (Sóng: lấy cái cuối). */
const ANY_METER_RE = /([\d.,]+)\s*m\b/giu;
/** Rỗng/Đặc: `Nli x Am x Bm` hoặc `Nli x Am`. */
const LI_X_METERS_RE = /([\d.,]+)\s*li\s*x\s*([\d.,]+)\s*m(?:\s*x\s*([\d.,]+)\s*m)?/iu;

export function normalizeDecimalToken(raw: string): string {
  return String(raw || '').trim().replace(/\s+/g, '').replace(/,/g, '.');
}

/**
 * Đổi dấu phẩy thập phân → chấm trong chuỗi hiển thị (`4,8` → `4.8`, `1,08` → `1.08`).
 * Không đụng dấu phẩy không nằm giữa hai chữ số.
 */
export function normalizeDecimalCommasInText(text: string): string {
  let out = String(text || '');
  let prev = '';
  while (out !== prev) {
    prev = out;
    out = out.replace(/(\d),(\d)/g, '$1.$2');
  }
  return out;
}

export function formatMetersLabel(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '';
  const n = Number.isInteger(value) ? String(value) : String(Math.round(value * 1000) / 1000);
  return `${n}m`;
}

function parseMeterNumber(raw: string): number | null {
  const n = Number(normalizeDecimalToken(raw));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Parse số m dài từ ô "Mét dài" của form SP (`6m`, `5.8`, `5,8m`) → số mét.
 * Dùng để tự động tính quy đổi khi tạo SP mới cắt lẻ. Trả `null` khi không parse được.
 */
export function parseDoDaiMLength(raw: string): number | null {
  const text = String(raw || '').trim();
  if (!text) return null;
  return parseMeterNumber(text.replace(/\s*m\s*$/iu, ''));
}

/** Giá trị kg để sort danh sách SP (thiếu → Infinity = xếp cuối). */
export function productSortKgValue(totalWeight?: string | null, dinhMucKg?: string | null): number {
  const fromTotal = parseMeterNumber(String(totalWeight || '').trim());
  if (fromTotal !== null && fromTotal > 0) return fromTotal;
  const dinhMucMatch = String(dinhMucKg || '').match(/(\d+(?:[.,]\d+)?)/);
  if (dinhMucMatch) {
    const fromDinhMuc = parseMeterNumber(dinhMucMatch[1]);
    if (fromDinhMuc !== null && fromDinhMuc > 0) return fromDinhMuc;
  }
  return Number.POSITIVE_INFINITY;
}

/** Mét dài để sort danh sách SP (thiếu → Infinity = xếp cuối). */
export function productSortMetersValue(doDaiM?: string | null): number {
  return parseDoDaiMLength(String(doDaiM || '')) ?? Number.POSITIVE_INFINITY;
}

/** Sort tăng dần: kg → số m → mã. */
export function compareProductsByKgThenMeters(
  a: { totalWeight?: string | null; dinhMucKg?: string | null; doDaiM?: string | null; code?: string | null; name?: string | null },
  b: { totalWeight?: string | null; dinhMucKg?: string | null; doDaiM?: string | null; code?: string | null; name?: string | null }
): number {
  const byKg = productSortKgValue(a.totalWeight, a.dinhMucKg) - productSortKgValue(b.totalWeight, b.dinhMucKg);
  if (byKg !== 0) return byKg;
  const byMeters = productSortMetersValue(a.doDaiM) - productSortMetersValue(b.doDaiM);
  if (byMeters !== 0) return byMeters;
  const byCode = String(a.code || '').localeCompare(String(b.code || ''), 'vi');
  if (byCode !== 0) return byCode;
  return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
}

export function sortProductsByKgThenMeters<T extends {
  totalWeight?: string | null;
  dinhMucKg?: string | null;
  doDaiM?: string | null;
  code?: string | null;
  name?: string | null;
}>(products: T[]): T[] {
  return [...products].sort(compareProductsByKgThenMeters);
}

/** Extract `(đm n li)` hoặc `(đm n kg)` (sóng) từ ten_san_xuat → chuỗi lưu cột `do_li_dm`. */
export function extractDoLiDm(tenSanXuat: string): string | null {
  const text = String(tenSanXuat || '');
  const match = text.match(DO_LI_DM_RE);
  if (!match) return null;
  const n = normalizeDecimalToken(match[1]);
  if (!n) return null;
  return `(đm ${n} ${match[2].trim().toLowerCase()})`;
}

/** Chỉ nhánh `(đm n li)` (bỏ kg) — lưu cột `do_li_dm`. */
export function extractDoLiDmLi(tenSanXuat: string): string {
  const raw = extractDoLiDm(tenSanXuat);
  return raw && !/\bkg\b/iu.test(raw) ? raw : '';
}

/** Chỉ nhánh `(đm n kg)` — lưu cột `dinh_muc_kg`. */
export function extractDinhMucKg(tenSanXuat: string): string {
  const raw = extractDoLiDm(tenSanXuat);
  if (raw && /\bkg\b/iu.test(raw)) return raw;
  const ratio = String(tenSanXuat || '').match(KG_PER_STANDARD_LENGTH_RE);
  return ratio ? normalizeDinhMucKg(ratio[1]) : '';
}

/** `TCMB` (tiêu chuẩn miền bắc) trong tên sản xuất. */
export function extractTcmb(tenSanXuat: string): string {
  return TCMB_RE.test(String(tenSanXuat || '')) ? 'TCMB' : '';
}

/** ZEM chuẩn hoá `6ZEM` (nhận `6zem`, `6 ZEM`, `(6zem)`). */
export function extractZemToken(tenSanXuat: string): string {
  const match = String(tenSanXuat || '').match(AMIS_ZEM_RE);
  if (!match) return '';
  const n = normalizeDecimalToken(match[1]);
  return n ? `${n}ZEM` : '';
}

/** Số sóng: `11 SÓNG` → `11`. */
export function extractSoSong(tenSanXuat: string): string {
  const match = String(tenSanXuat || '').match(SONG_COUNT_RE);
  return match ? String(Number(match[1])) : '';
}

/** Bỏ token ZEM khỏi chuỗi (`màu TRẮNG 8ZEM` → `màu TRẮNG`, `(6zem)` → ''). */
export function stripZemToken(text: string): string {
  return String(text || '')
    .replace(/\s*[-–—]?\s*[([]?\s*\d+(?:[.,]\d+)?\s*zem\s*[)\]]?/giu, ' ')
    .replace(/\(\s*\)/gu, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*[-–—]\s*$/u, '')
    .trim();
}

/** Bỏ token `TCMB` khỏi chuỗi (dùng khi chuẩn hoá ten_goc cũ). */
export function stripTcmbToken(text: string): string {
  return String(text || '')
    .replace(/\s*[-–—]?\s*\bTCMB\b\s*/giu, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*[-–—]\s*$/u, '')
    .trim();
}

/**
 * Tự tính `(đm n li)` cho TP; PX Đặc từ độ li (bảng đã đối chiếu dữ liệu):
 * li < 1 → trừ 0.05; li < 2.8 → trừ 0.1; li < 5 → trừ 0.2; còn lại → trừ 0.3.
 * Trả '' khi không phải Đặc hoặc không parse được độ li.
 */
export function calculateDoLiDm(doLiText: string, nhomVthh: string): string {
  if (classifyProductPxGroup(nhomVthh) !== 'dac') return '';
  const numText = normalizeDecimalToken(String(doLiText || '').replace(/\s*l?i\s*$/iu, ''));
  const li = Number(numText);
  if (!Number.isFinite(li) || li <= 0) return '';
  const delta = li < 1 ? 0.05 : li < 2.8 ? 0.1 : li < 5 ? 0.2 : 0.3;
  const dm = Math.round((li - delta) * 100) / 100;
  if (!Number.isFinite(dm) || dm <= 0) return '';
  return `(đm ${String(dm)} li)`;
}

/** SP nhựa Đặc màu trắng sứ (STD01) đã ngừng kinh doanh — chặn thêm/sửa/import. */
export function isDiscontinuedWhiteSuProduct(input: {
  group?: string;
  maAmis?: string;
  names?: Array<string | null | undefined>;
}): boolean {
  if (classifyProductPxGroup(input.group || '') !== 'dac') return false;
  if (/^STD01/i.test(String(input.maAmis || '').trim())) return true;
  return (input.names || []).some(name => /trắng\s*sứ/iu.test(String(name || '')));
}

export function classifyProductPxGroup(nhomVthh: string): ProductPxGroup {
  const key = String(nhomVthh || '').trim().toLocaleLowerCase('vi');
  if (key.includes('px đặc') || key.includes('px dac')) return 'dac';
  if (key.includes('px sóng') || key.includes('px song')) return 'song';
  if (key.includes('px rỗng') || key.includes('px rong')) return 'rong';
  return 'other';
}

function tidyNameText(text: string): string {
  return String(text || '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*[-–—]\s*(?:[-–—]\s*)+/g, '-')
    .replace(/^\s*[-–—]\s*/u, '')
    .replace(/\s*[-–—]\s*$/u, '')
    .trim();
}

function colorPattern(color: string): string {
  return color.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
}

const PRODUCT_COLOR_ALT = PRODUCT_COLOR_OPTIONS.map(colorPattern).join('|');
const LABELED_COLOR_RE = new RegExp(`màu\\s+(${PRODUCT_COLOR_ALT})(?=$|[^\\p{L}\\p{N}])`, 'iu');
const SONG_COLOR_RE = new RegExp(`(sóng)\\s+(${PRODUCT_COLOR_ALT})(?=$|[^\\p{L}\\p{N}])`, 'iu');
const BARE_COLOR_RE = new RegExp(`(^|[^\\p{L}\\p{N}])(${PRODUCT_COLOR_ALT})(?=$|[^\\p{L}\\p{N}])`, 'iu');

/** `trắng xứ` là cách gọi cũ của `trắng sữa`. `Trắng` giữ nguyên, không gộp vào trắng sữa. */
export function canonicalProductColor(raw: string): string {
  const text = String(raw || '').replace(/\s+/g, ' ').trim();
  if (/^trắng\s+xứ$/iu.test(text)) return 'trắng sữa';
  return text;
}

/** Lấy màu dài nhất. `trắng sữa` không bị rút thành `trắng`. */
export function extractProductColor(text: string): string {
  const source = String(text || '');
  const labeled = source.match(LABELED_COLOR_RE);
  if (labeled) return canonicalProductColor(labeled[1]);
  const song = source.match(SONG_COLOR_RE);
  if (song) return canonicalProductColor(song[2]);
  const bare = source.match(BARE_COLOR_RE);
  if (bare) return canonicalProductColor(bare[2]);
  return '';
}

export function stripProductColor(text: string): string {
  return tidyNameText(
    String(text || '')
      .replace(LABELED_COLOR_RE, ' ')
      .replace(SONG_COLOR_RE, '$1')
  );
}

/** Tách màu, NP, OFF, TCMN, Giá rẻ, số sóng ra khỏi tên gốc. */
export function splitProductionIdentity(tenGoc: string): {
  tenGoc: string;
  mau: string;
  np: string;
  tcmn: string;
  giaRe: string;
  off: string;
} {
  const source = String(tenGoc || '').trim();
  const mau = extractProductColor(source);
  let text = stripProductColor(source);
  if (mau) {
    const alternatives = /^trắng sữa$/iu.test(mau) ? ['trắng sữa', 'trắng xứ'] : [mau];
    const token = alternatives.map(colorPattern).join('|');
    text = text.replace(new RegExp(`(^|[^\\p{L}\\p{N}])(?:${token})(?=$|[^\\p{L}\\p{N}])`, 'iu'), '$1');
  }
  const kept: string[] = [];
  let np = '';
  let tcmn = '';
  let giaRe = '';
  let off = '';
  for (const segment of text.split(/\s*[-–—]\s*/).map(part => part.trim()).filter(Boolean)) {
    if (!np && /^NP$/iu.test(segment)) {
      np = 'NP';
      continue;
    }
    if (!off && /^OFF$/iu.test(segment)) {
      off = 'OFF';
      continue;
    }
    if (!tcmn && /^(?:hàng\s+)?tcmn$/iu.test(segment)) {
      tcmn = 'TCMN';
      continue;
    }
    if (!giaRe && /^\(?\s*giá\s*rẻ\s*\)?$/iu.test(segment)) {
      giaRe = 'Giá rẻ';
      continue;
    }
    if (/^\d+\s*sóng$/iu.test(segment)) continue;
    kept.push(segment);
  }
  text = tidyNameText(kept.join('-')).replace(/\b\d+\s+sóng\b/giu, ' ');
  return { tenGoc: tidyNameText(text), mau, np, tcmn, giaRe, off };
}

function applyProductionIdentity(parts: ProductionNameParts): ProductionNameParts {
  const identity = splitProductionIdentity(parts.tenGoc);
  const hangPhe = String(parts.hangPhe || '').trim();
  const giaFromPhe = /^\(?\s*giá\s*rẻ\s*\)?$/iu.test(hangPhe);
  return {
    ...parts,
    tenGoc: identity.tenGoc,
    mau: parts.mau || identity.mau,
    np: parts.np || identity.np,
    tcmn: parts.tcmn || identity.tcmn,
    giaRe: parts.giaRe || identity.giaRe || (giaFromPhe ? 'Giá rẻ' : ''),
    off: parts.off || identity.off,
    hangPhe: giaFromPhe ? '' : hangPhe
  };
}

/**
 * `(đm 4.8 kg)` + mét dài ĐM → `(đm 4.8 kg/6m)` trên tên sản xuất Sóng (khớp file master V01).
 * Thiếu mét dài ĐM thì mặc định `6m` (`SONG_STANDARD_LENGTH_M`).
 * Vẫn parse được nhãn cũ `( ĐM 4.8KG/6M )` khi đọc vào.
 */
export function formatSongDinhMucKgLabel(value: string, standardLengthM?: string | number): string {
  const match = String(value || '').match(/(\d+(?:[.,]\d+)?)/);
  if (!match) return '';
  const kg = match[1].replace(',', '.');
  const length = parseDoDaiMLength(String(standardLengthM ?? '')) ?? SONG_STANDARD_LENGTH_M;
  const lengthToken = `${String(length).replace(/\.0$/, '')}m`;
  return `(đm ${kg} kg/${lengthToken})`;
}

export function parseAmisSpecs(maAmis: string): AmisSpecs {
  const text = String(maAmis || '').trim();
  const liMatch = text.match(AMIS_LI_RE);
  const dayMatch = text.match(AMIS_DAY_RE);
  const zemMatch = text.match(AMIS_ZEM_RE);
  const doLi = liMatch ? `${normalizeDecimalToken(liMatch[1])}li` : '';
  const doDayM = dayMatch ? formatMetersLabel(Number(normalizeDecimalToken(dayMatch[1]))) : '';
  const zemNum = zemMatch ? normalizeDecimalToken(zemMatch[1]) : '';
  const zem = zemNum ? `${zemNum}ZEM` : '';
  return { doLi, doDayM, zem };
}

/** Sóng: mét dài = token `…m` cuối cùng trong tên (vd 3,5M trước ghi chú, hoặc 30M sau 1.2m). */
export function parseSongLengthMeters(tenSanXuat: string): number | null {
  const text = String(tenSanXuat || '').trim();
  const matches = [...text.replace(KG_PER_STANDARD_LENGTH_RE, '').matchAll(ANY_METER_RE)];
  if (matches.length === 0) return null;
  return parseMeterNumber(matches[matches.length - 1][1]);
}

function splitFirstDash(text: string): { before: string; after: string } {
  const idx = text.indexOf('-');
  if (idx < 0) return { before: text.trim(), after: '' };
  return { before: text.slice(0, idx).trim(), after: text.slice(idx + 1).trim() };
}

export function extractMang(tenSanXuat: string): string {
  const match = String(tenSanXuat || '').match(NAME_MANG_RE);
  if (!match) return '';
  const raw = match[1].replace(/\s+/g, ' ').trim().toUpperCase();
  if (raw === 'SUNPC' || raw === 'SUN PC') return 'SUN PC';
  if (raw === 'STANDA') return 'STD';
  return raw;
}

/**
 * Hàng phế CHỈ khi tên sản xuất ghi rõ cụm hàng phế
 * (hàng chạy 100% NS Off / hàng 100% NS Off / hàng chạy 100% phế / …
 *  (GIÁ RẺ) của sóng NP2 → chuẩn hóa `(GIÁ RẺ)`).
 * Không suy diễn từ mã AMIS hay token "NP" — tránh gán nhầm hàng phế
 * cho sản phẩm thường rồi lọt vào tên ghép.
 * Đặc + token OFF / NS Off: chuẩn hóa `hàng chạy 100% NS Off` (xem `resolveDacHangPhe`).
 */
export function extractHangPhe(tenSanXuat: string): string {
  const fromName = String(tenSanXuat || '').match(NAME_HANG_PHE_RE);
  if (!fromName) return '';
  const t = fromName[1].trim();
  if (/GIÁ\s+RẺ/i.test(t)) return '(GIÁ RẺ)';
  if (/^100%\s*NS$/i.test(t)) return '100% NS';
  if (/NS\s*Off/i.test(t)) return 'hàng chạy 100% NS Off';
  if (/^chạy\s+100%\s*phế$/i.test(t) || (/100%\s*phế/i.test(t) && !/NS\s*Off/i.test(t))) {
    return 'hàng chạy 100% phế';
  }
  return t;
}

/** Đặc NP2/OFF: tên có OFF hoặc NS Off → bắt buộc hàng phế `hàng chạy 100% NS Off`. */
export function resolveDacHangPhe(tenSanXuat: string, hangPheFromName = ''): string {
  const text = String(tenSanXuat || '');
  const fromName = String(hangPheFromName || extractHangPhe(text) || '').trim();
  const hasOff =
    BARE_OFF_TOKEN_RE.test(text) ||
    /NS\s*Off/iu.test(text) ||
    /NS\s*Off/iu.test(fromName);
  if (hasOff) return 'hàng chạy 100% NS Off';
  return fromName;
}

/** Bỏ token OFF trần khỏi ten_goc khi đã có segment hàng phế NS Off. */
function stripBareOffToken(text: string): string {
  return String(text || '')
    .replace(/(^|[\s-])OFF(?=[\s-]|$)/giu, '$1')
    .replace(/\s*[-–—]\s*(?:[-–—]\s*)+/g, '-')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*[-–—]\s*$/u, '')
    .replace(/^\s*[-–—]\s*/u, '')
    .trim();
}

function resolveDoLi(maAmis: string, tenSanXuat: string, _group: ProductPxGroup): string {
  // Có ZEM trong tên → không dùng độ li (kể cả `-0.8li` trên mã AMIS).
  if (hasZemInName(tenSanXuat)) return '';
  const amis = parseAmisSpecs(maAmis);
  if (amis.doLi && !/\bkg\b/i.test(amis.doLi)) return amis.doLi;
  // Chỉ nhận li tường minh (…li, …i như "10i"). ZEM trong tên SX/mã AMIS KHÔNG phải độ li.
  const liInName = String(tenSanXuat || '').match(/([\d.,]+)\s*l?i\b/iu);
  if (liInName) {
    const li = `${normalizeDecimalToken(liInName[1])}li`;
    if (isValidDoLiToken(li)) return li;
  }
  return '';
}

/** Chuẩn hóa token độ li về dạng `Nli` (vd `10i` → `10li`). Trả '' khi không hợp lệ. */
export function normalizeDoLiToken(value: string): string {
  const t = String(value || '').trim();
  if (!isValidDoLiToken(t)) return '';
  return `${normalizeDecimalToken(t.replace(/\s*l?i\s*$/iu, ''))}li`;
}

/**
 * Token độ li trên mã AMIS mới: số nguyên nhỏ hơn 10 ghi `.0` (`4li` → `4.0li`).
 * `10li`, `2.5li`, `4.0li` giữ nguyên. Nhận cả số trần (`1` → `1.0li`).
 */
export function formatAmisDoLiToken(value: string): string {
  const text = String(value || '').trim();
  if (!text) return '';
  const withUnit = /l?i$/iu.test(text) ? text : `${text}li`;
  const token = normalizeDoLiToken(withUnit);
  if (!token) return '';
  const number = token.replace(/li$/iu, '');
  if (/^\d+$/u.test(number) && Number(number) < 10) return `${number}.0li`;
  return token;
}

/** Trong mã AMIS mới: mọi `Nli` (N = 0–9, chưa có thập phân) → `N.0li`. */
export function ensureAmisIntegerLiDot0(code: string): string {
  return String(code || '').replace(/(^|[^0-9.])([0-9])li\b/giu, '$1$2.0li');
}

/**
 * Nhận `(đm 0.75 li)`, `đm 0.75 li`, `0.75` hoặc `7,8 kg` → `(đm n li|kg)`.
 * Ô đơn miền nam lưu đúng cột `do_li_dm`, không phải `do_li`.
 */
export function normalizeDoLiDm(
  value: string | null | undefined,
  unitHint: 'li' | 'kg' = 'li'
): string {
  const t = String(value || '').trim();
  if (!t) return '';
  const extracted = extractDoLiDm(t);
  if (extracted) return extracted;
  const labeled = t.match(/^đm\s*([\d.,]+)\s*(li|kg)\s*$/iu);
  if (labeled) {
    return `(đm ${normalizeDecimalToken(labeled[1])} ${labeled[2].toLowerCase()})`;
  }
  const bare = t.match(/^([\d.,]+)(?:\s+(li|kg))?\s*$/iu);
  if (!bare) return '';
  const unit = (bare[2] || unitHint || 'li').toLowerCase();
  return `(đm ${normalizeDecimalToken(bare[1])} ${unit})`;
}

/**
 * Nhận `(đm 4.8 kg)`, `đm 4.8 kg`, `4.8` → `(đm 4.8 kg)`.
 * Cột `dinh_muc_kg` luôn lưu chuỗi canonical kèm `kg`.
 */
export function normalizeDinhMucKg(value: string | null | undefined): string {
  const t = String(value || '').trim();
  if (!t) return '';
  const number = extractDoLiDmNumber(t) || normalizeDecimalToken(t.replace(/\bkg\b/iu, ''));
  if (!number || !Number.isFinite(Number(number)) || Number(number) <= 0) return '';
  return `(đm ${number} kg)`;
}

/** Sóng: kg ghi trong tên là định mức của tấm dài 6m, không phải kg của mét dài đang cắt. */
export const SONG_STANDARD_LENGTH_M = 6;

/**
 * Mét dài tấm tiêu chuẩn của ĐM kg trong tên SX (vd `/6M` trong `ĐM 9.5KG/6M`).
 * Không phải `do_dai_m` (mét dài SP đang cắt).
 */
export function extractDoDaiTamTieuChuan(tenSanXuat: string): string {
  const match = String(tenSanXuat || '').match(KG_PER_STANDARD_LENGTH_RE);
  if (!match) return '';
  const meters = Number(String(match[2]).replace(',', '.'));
  if (!Number.isFinite(meters) || meters <= 0) return '';
  return formatMetersLabel(meters);
}

/** Sóng: lấy mét dài ĐM từ tên hoặc mặc định `6m` khi đã có đm kg. */
export function resolveSongDoDaiTamTieuChuan(
  tenSanXuat: string,
  dinhMucKg: string,
  explicit = ''
): string {
  const fromExplicit = parseDoDaiMLength(explicit);
  if (fromExplicit != null) return formatMetersLabel(fromExplicit);
  const fromName = extractDoDaiTamTieuChuan(tenSanXuat);
  if (fromName) return fromName;
  if (normalizeDinhMucKg(dinhMucKg) || /[\d.,]\s*kg\b/iu.test(tenSanXuat)) {
    return formatMetersLabel(SONG_STANDARD_LENGTH_M);
  }
  return '';
}

/** Tên có token kg (`12kg`, `12 kg`, `(đm 12 kg)`). */
export function productionNameHasKg(text: string): boolean {
  return /[\d.,]\s*kg\b/iu.test(String(text || ''));
}

/**
 * Đm chuẩn Sóng = (kg/Tấm của mét dài hiện tại / mét dài) × 6.
 * Kết quả là `(đm n kg)` của tấm 6m. Thiếu kg hoặc mét dài thì trả ''.
 */
export function songStandardDinhMucKg(kgPerSheet: unknown, lengthM: unknown): string {
  const kg = Number(String(kgPerSheet ?? '').replace(',', '.').replace(/m\s*$/iu, '').trim());
  const length = Number(String(lengthM ?? '').replace(',', '.').replace(/m\s*$/iu, '').trim());
  if (!Number.isFinite(kg) || !Number.isFinite(length) || kg <= 0 || length <= 0) return '';
  const standard = truncateTo4Decimals((kg / length) * SONG_STANDARD_LENGTH_M);
  if (!(standard > 0)) return '';
  return normalizeDinhMucKg(String(standard));
}

/**
 * TL/tấm Sóng theo mét dài = cắt 4 số của (kg tấm chuẩn 6m × mét / 6).
 * Tính một lần trên tích — không cắt kg/m rồi mới nhân mét (tránh 7.92 thay vì 7.916).
 */
export function songSheetWeightFromStandardKg(standardKgAt6m: unknown, lengthM: unknown): number | null {
  const kg = Number(String(standardKgAt6m ?? '').replace(',', '.').replace(/m\s*$/iu, '').trim());
  const length = Number(String(lengthM ?? '').replace(',', '.').replace(/m\s*$/iu, '').trim());
  if (!Number.isFinite(kg) || !Number.isFinite(length) || kg <= 0 || length <= 0) return null;
  const value = truncateTo4Decimals((kg * length) / SONG_STANDARD_LENGTH_M);
  return value > 0 ? value : null;
}

/** Bỏ `12kg` đứng ngoài ngoặc. Giữ `(đm 12 kg)`. */
export function stripBareKgToken(text: string): string {
  const cleaned = String(text || '')
    .split(/(\([^()]*\))/g)
    .map(part => (
      part.startsWith('(')
        ? part
        : part.replace(/(?:^|\s*[-–—]\s*|\s+)[\d.,]+\s*kg\b/giu, ' ')
    ))
    .join('');
  return cleaned
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*[-–—]\s*(?:[-–—]\s*)+/g, '-')
    .replace(/\s*[-–—]\s*$/u, '')
    .replace(/^\s*[-–—]\s*/u, '')
    .trim();
}

/**
 * Lấy số thuần từ `do_li_dm` để hiển thị trên form đơn miền nam
 * (`(đm 0.75 li)` / `0.75` → `0.75`). Trả '' khi không parse được.
 */
/**
 * Hệ số kg/m² khi Độ li trên dòng đơn khác chuẩn danh mục.
 * - Nhóm khác: so `(đm n li)` của dòng với danh mục.
 * - Nhóm Đặc (ô = độ li thực): caller truyền token độ li chính (`2li`) làm chuẩn.
 * Số trần / token `nli` / `(đm n li)` đều đọc được; đm kg hoặc thiếu số = null (giữ nguyên).
 */
export function doLiDmWeightScale(lineDoLiDm: string | null | undefined, catalogDoLiDm: string | null | undefined): number | null {
  const isKg = (t: string | null | undefined) => /kg/i.test(String(t || ''));
  if (isKg(lineDoLiDm) || isKg(catalogDoLiDm)) return null;
  const numOf = (t: string | null | undefined): number => {
    const fromDm = extractDoLiDmNumber(t);
    if (fromDm) return Number(fromDm.replace(',', '.'));
    const bare = String(t || '').trim().match(/^([\d.,]+)\s*l?i?\s*$/iu);
    return bare ? Number(normalizeDecimalToken(bare[1])) : Number.NaN;
  };
  const line = numOf(lineDoLiDm);
  const catalog = numOf(catalogDoLiDm);
  if (!Number.isFinite(line) || !Number.isFinite(catalog) || line <= 0 || catalog <= 0) return null;
  return line / catalog;
}

export function extractDoLiDmNumber(value: string | null | undefined): string {
  const t = String(value || '').trim();
  if (!t) return '';
  const fromParen = t.match(/\(\s*đm\s*([\d.,]+)\s*(?:li|kg)\s*\)/iu);
  if (fromParen) return normalizeDecimalToken(fromParen[1]);
  const labeled = t.match(/^đm\s*([\d.,]+)\s*(?:li|kg)?\s*$/iu);
  if (labeled) return normalizeDecimalToken(labeled[1]);
  const bare = t.match(/^([\d.,]+)\s*$/u);
  if (bare) return normalizeDecimalToken(bare[1]);
  return '';
}

/** Đọc giá trị cho ô Độ li ĐM. Chỉ nhận định mức li hoặc số trong trường độ li. */
export function extractDoLiDmLiNumber(value: string | null | undefined): string {
  const text = String(value ?? '').trim();
  const explicitLi = text.match(/\(\s*đm\s*(\d+(?:[.,]\d+)?)\s*li\s*\)/iu);
  if (explicitLi) return normalizeDecimalToken(explicitLi[1]);

  // Giá trị rời có thể là số trần, 2.1li hoặc "đm 2.1 li".
  // Không lấy số từ định mức kg, kể cả định mức kg theo chiều dài.
  const field = text.match(/^(?:đm\s*)?(\d+(?:[.,]\d+)?)\s*(?:li)?$/iu);
  return field ? normalizeDecimalToken(field[1]) : '';
}

/**
 * Đơn miền nam: thay segment định mức thực tế `(đm n li|kg)` trong tên ghép.
 * Không đụng token độ li (`0.8li`) hay tem `(Dán Tem 5li)`.
 */
/**
 * Đơn miền nam: đưa Định mức tiêu chuẩn của khách vào tên ghép dạng `(đm 4.8 kg)`.
 * - Đã có `(đm n li)` (độ li đổi) → chèn ngay sau đó: `… - (đm 5.7 li) - (đm 4.8 kg) - 2.5m`.
 * - Chưa có → chèn trước mét dài: `… - SUN PC - (đm 4.8 kg) - 2.5m`.
 * - Đã có định mức kg cũ trong tên thì thay bằng số mới. kg rỗng / không hợp lệ → giữ nguyên tên.
 */
export function setDinhMucKgInProductionName(productionDisplayName: string, kg: string | number | null | undefined): string {
  const text = String(productionDisplayName || '').trim();
  const token = normalizeDecimalToken(String(kg ?? ''));
  const parsed = Number(token);
  if (!text || !token || !Number.isFinite(parsed) || parsed <= 0) return text;
  const segment = `(đm ${token} kg)`;
  const base = text
    .replace(/\s*-\s*\(\s*đm\s*[\d.,]+\s*kg\s*\)/giu, '')
    .replace(/\s*\(\s*đm\s*[\d.,]+\s*kg\s*\)/giu, '')
    .replace(/\s*-\s*đm\s*[\d.,]+\s*kg\b/giu, '')
    .trim();
  const liMatch = base.match(/\(\s*đm\s*[\d.,]+\s*li\s*\)/iu);
  if (liMatch && liMatch.index != null) {
    const end = liMatch.index + liMatch[0].length;
    return `${base.slice(0, end)}-${segment}${base.slice(end)}`.trim();
  }
  const meterMatch = base.match(/\s*-\s*[\d.,]+\s*m\b/iu);
  if (meterMatch && meterMatch.index != null) {
    return `${base.slice(0, meterMatch.index)}-${segment}${base.slice(meterMatch.index)}`.trim();
  }
  return `${base}-${segment}`;
}

/**
 * Đơn miền nam có nhập Tem: bỏ token độ li chính (vd `1.2li`) khỏi tên ghép để không lẫn với Tem.
 * Chỉ bỏ đoạn đứng riêng `- 1.2li`; giữ `(đm 1.1 li)`, `(đm n kg)` và các số khác (11.2li, 1.22m...).
 * Độ li phải được lưu riêng (`do_li`) trên dòng đơn trước khi gọi hàm này.
 */
export function stripDoLiTokenFromProductionName(productionDisplayName: string, doLi: string | null | undefined): string {
  const text = String(productionDisplayName || '').trim();
  const match = String(doLi || '').trim().match(/(\d+(?:[.,]\d+)?)\s*li\b/iu);
  if (!text || !match) return text;
  const num = match[1].replace(',', '.').split('.').join('\\.');
  const pattern = new RegExp(`\\s*-\\s*(?<![\\d.])${num}\\s*li\\b`, 'iu');
  return text.replace(pattern, '').replace(/\s{2,}/g, ' ').trim();
}

/** Tên có ZEM (hàng sóng): định mức tính theo kg, không dùng độ li ĐM. */
export function hasZemInName(...parts: Array<string | null | undefined>): boolean {
  return parts.some(part => /zem/i.test(String(part || '')));
}

/** Bỏ đoạn `(đm n kg)` khỏi tên ghép (giữ nguyên `(đm n li)`). Dùng khi SP không phải Sóng. */
export function stripDinhMucKgSegment(productionDisplayName: string): string {
  return String(productionDisplayName || '')
    .replace(/\s*-\s*\(\s*đm\s*[\d.,]+\s*kg\s*\)/giu, '')
    .replace(/\s*\(\s*đm\s*[\d.,]+\s*kg\s*\)/giu, '')
    .replace(/\s*-\s*đm\s*[\d.,]+\s*kg\b/giu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Bỏ đoạn `(đm n li)` khỏi tên ghép (giữ nguyên `(đm n kg)`). */
export function stripDoLiDmLiSegment(productionDisplayName: string): string {
  return String(productionDisplayName || '')
    .replace(/\s*-\s*\(\s*đm\s*[\d.,]+\s*li\s*\)/giu, '')
    .replace(/\s*\(\s*đm\s*[\d.,]+\s*li\s*\)/giu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function replaceDoLiDmInProductionName(
  productionDisplayName: string,
  doLiDm: string | null | undefined,
  unitHint: 'li' | 'kg' = 'li'
): string {
  const text = String(productionDisplayName || '').trim();
  const normalized = normalizeDoLiDm(doLiDm, unitHint);
  if (!text || !normalized) return text;
  if (DO_LI_DM_RE.test(text)) {
    return text.replace(DO_LI_DM_RE, normalized);
  }
  const meterMatch = text.match(/\s*-\s*[\d.,]+\s*m\b/iu);
  if (meterMatch && meterMatch.index != null) {
    return `${text.slice(0, meterMatch.index)}-${normalized}${text.slice(meterMatch.index)}`.trim();
  }
  return `${text}-${normalized}`;
}

/**
 * Tem trên đơn = thay token độ li chính (`1.2li` → `1.5li`).
 * Không đụng `(đm n li)`, `(đm n kg)` hay `(Dán Tem nli)`.
 */
export function replaceDoLiTokenInProductionName(
  productionDisplayName: string,
  doLi: string | null | undefined
): string {
  const text = String(productionDisplayName || '').trim();
  if (!text) return text;
  const rawInput = String(doLi ?? '').trim();
  if (!rawInput || /\bkg\b/iu.test(rawInput)) return text;
  const dmNumber = extractDoLiDmNumber(rawInput)
    || rawInput.match(/([\d.,]+)\s*(?:l?i)?\s*$/iu)?.[1]
    || '';
  const token = dmNumber ? normalizeDoLiToken(`${dmNumber}li`) : '';
  if (!token) return text;
  const parts = text.split(/(\([^()]*\))/g);
  let replaced = false;
  const out = parts
    .map(part => {
      if (replaced || part.startsWith('(')) return part;
      return part.replace(
        /(^|[^\p{L}\p{N})])(\s*)(\d+(?:[.,]\d+)?)\s*l?i\b/iu,
        (m0, pre: string, spacing: string) => {
          if (replaced) return m0;
          replaced = true;
          return `${pre}${spacing}${token}`;
        }
      );
    })
    .join('');
  if (replaced) return out.replace(/\s{2,}/g, ' ').trim();
  const meterMatch = out.match(/\s*-\s*[\d.,]+\s*m\b/iu);
  if (meterMatch && meterMatch.index != null) {
    return `${out.slice(0, meterMatch.index)}-${token}${out.slice(meterMatch.index)}`.trim();
  }
  return `${out}-${token}`;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cleanupNameHyphens(str: string): string {
  return str
    .replace(/\s*[-–—]\s*[-–—]\s*/g, '-')
    .replace(/\s*[-–—]\s*(\()/g, ' $1')
    .replace(/\s*[-–—]\s*$/g, '')
    .replace(/^\s*[-–—]\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Đơn miền nam: thay màng trong tên sản xuất hoặc tên ghép.
 * Nhận diện cả dạng `- SUN PC`, `Màng SUNPC`, hoặc màng tự do theo oldMangHint.
 * Nếu newMang rỗng -> xóa màng và dọn dẹp các dấu gạch ngang/khoảng trắng thừa.
 * Nếu trong tên chưa có màng -> chèn trước `(` nếu có, hoặc nối vào cuối `- newMang`.
 */
export function replaceMangInName(
  name: string,
  newMang?: string | null,
  oldMangHint?: string | null
): string {
  const text = String(name || '').trim();
  if (!text) return '';
  const next = String(newMang ?? '').trim();
  const hint = String(oldMangHint ?? '').trim();

  const candidates: string[] = [];
  if (hint) {
    candidates.push(hint);
    if (/^SUN\s*PC$/i.test(hint)) {
      candidates.push('SUN PC', 'SUNPC');
    }
  }
  candidates.push('SUN PC', 'SUNPC', 'STANDA', 'STD', 'ECO', 'HA', 'LUX');
  const uniqueCandidates: string[] = [];
  for (const c of candidates) {
    if (!uniqueCandidates.some(u => u.toLowerCase() === c.toLowerCase())) {
      uniqueCandidates.push(c);
    }
  }

  const candidatePattern = uniqueCandidates
    .map(c => escapeRegex(c).replace(/\\ /g, '\\s*'))
    .join('|');

  // 1. Khớp có tiền tố "màng": vd "Màng SUNPC", "màng ECO"
  const withMangPrefixRe = new RegExp(`(\\b(?:màng)\\s+)(${candidatePattern})\\b`, 'iu');
  const matchPrefix = text.match(withMangPrefixRe);
  if (matchPrefix && matchPrefix.index != null) {
    if (next) {
      const prefix = matchPrefix[1];
      return (
        text.slice(0, matchPrefix.index) +
        `${prefix}${next}` +
        text.slice(matchPrefix.index + matchPrefix[0].length)
      ).trim();
    } else {
      const before = text.slice(0, matchPrefix.index).trimEnd();
      const after = text.slice(matchPrefix.index + matchPrefix[0].length).trimStart();
      return cleanupNameHyphens(`${before} ${after}`);
    }
  }

  // 2. Khớp dạng segment sau dấu gạch ngang: vd "- SUN PC", "- ECO"
  const dashSegmentRe = new RegExp(`(-\\s*)(${candidatePattern})(?=\\s*(?:[-–—(]|$))`, 'iu');
  const matchDash = text.match(dashSegmentRe);
  if (matchDash && matchDash.index != null) {
    if (next) {
      const dash = matchDash[1];
      return (
        text.slice(0, matchDash.index) +
        `${dash}${next}` +
        text.slice(matchDash.index + matchDash[0].length)
      ).trim();
    } else {
      const before = text.slice(0, matchDash.index).trimEnd();
      const after = text.slice(matchDash.index + matchDash[0].length).trimStart();
      return cleanupNameHyphens(`${before} ${after}`);
    }
  }

  // 3. Khớp dạng từ đứng lẻ (bare token): vd "SUN PC", "ECO"
  const bareTokenRe = new RegExp(`\\b(${candidatePattern})\\b`, 'iu');
  const matchBare = text.match(bareTokenRe);
  if (matchBare && matchBare.index != null) {
    if (next) {
      return (
        text.slice(0, matchBare.index) +
        next +
        text.slice(matchBare.index + matchBare[0].length)
      ).trim();
    } else {
      const before = text.slice(0, matchBare.index).trimEnd();
      const after = text.slice(matchBare.index + matchBare[0].length).trimStart();
      return cleanupNameHyphens(`${before} ${after}`);
    }
  }

  // 4. Nếu chưa có màng trong tên:
  if (!next) {
    return text;
  }

  const parenIdx = text.indexOf('(');
  if (parenIdx >= 0) {
    const before = text.slice(0, parenIdx).trim().replace(/\s*[-–—]\s*$/, '');
    const after = text.slice(parenIdx).trim();
    return `${before}-${next} ${after}`.trim();
  }

  const cleanBase = text.replace(/\s*[-–—]\s*$/, '').trim();
  return `${cleanBase}-${next}`.trim();
}

/** Token độ li hợp lệ: …li hoặc …i (vd `10i`) — không phải KG, không phải ZEM. */
export function isValidDoLiToken(value: string): boolean {
  const t = String(value || '').trim();
  if (!t) return false;
  if (/kg/i.test(t)) return false;
  if (/zem/i.test(t)) return false;
  return /^\d+[.,]?\d*\s*l?i$/i.test(t);
}

/** Khổ mặc định của TP; PX Rỗng — bỏ khỏi tên ghép nhưng vẫn lưu DB. */
export const DEFAULT_RONG_WIDTH_M = 2.1;

/** Mét dài Đặc thường gặp — ưu tiên nhận diện là do_dai_m. */
export const DEFAULT_DAC_LENGTH_METERS = [8, 9, 20, 30] as const;

function isDefaultDacLength(n: number): boolean {
  return (DEFAULT_DAC_LENGTH_METERS as readonly number[]).some(v => Math.abs(v - n) < 1e-9);
}

/**
 * Đặc: các mét standalone sau `-` (không tính pattern `x …m`).
 * Ưu tiên 8m / 9m / 20m / 30m làm mét dài; mét còn lại = độ dày/khổ.
 * Fallback: lớn = dài, nhỏ = dày.
 */
export function parseDacDashMeters(tenSanXuat: string): { doDayM: string; doDaiM: string } {
  const text = String(tenSanXuat || '');
  const withoutX = text.replace(/\bx\s*[\d.,]+\s*m\b/giu, ' ');
  const values: number[] = [];
  for (const match of withoutX.matchAll(DASH_METER_RE)) {
    const n = parseMeterNumber(match[1]);
    if (n != null) values.push(n);
  }
  if (values.length === 0) return { doDayM: '', doDaiM: '' };
  if (values.length === 1) {
    const only = values[0];
    if (isDefaultDacLength(only)) {
      return { doDayM: '', doDaiM: formatMetersLabel(only) };
    }
    // Một mét không thuộc bộ dài mặc định → coi là độ dày/khổ (vd chỉ có 1.56m)
    return { doDayM: formatMetersLabel(only), doDaiM: '' };
  }

  const knownLength = values.find(isDefaultDacLength);
  if (knownLength != null) {
    const other = values.find(v => Math.abs(v - knownLength) >= 1e-9);
    return {
      doDayM: other != null ? formatMetersLabel(other) : '',
      doDaiM: formatMetersLabel(knownLength)
    };
  }

  const max = Math.max(...values);
  const min = Math.min(...values);
  return {
    doDayM: formatMetersLabel(min),
    doDaiM: formatMetersLabel(max)
  };
}

/** Rỗng (và Đặc kiểu x): `li x khổ x dài` hoặc `li x khổ` (không có dài). */
export function parseLiXMeters(tenSanXuat: string): { doLi: string; doDayM: string; doDaiM: string } {
  const match = String(tenSanXuat || '').match(LI_X_METERS_RE);
  if (!match) return { doLi: '', doDayM: '', doDaiM: '' };
  const doLi = `${normalizeDecimalToken(match[1])}li`;
  const doDayM = formatMetersLabel(Number(normalizeDecimalToken(match[2])));
  const doDaiM = match[3] ? formatMetersLabel(Number(normalizeDecimalToken(match[3]))) : '';
  return { doLi, doDayM, doDaiM };
}

function songTenGoc(tenSanXuat: string, lengthMeters: number | null): string {
  const text = String(tenSanXuat || '').trim();
  if (lengthMeters == null) {
    const idx = text.lastIndexOf('-');
    return idx >= 0 ? text.slice(0, idx).trim() : text;
  }
  // Cắt từ dấu `-` gắn với mét dài cuối (cho phép ghi chú sau như `( GIÁ RẺ )`)
  const re = new RegExp(
    `-\\s*${String(lengthMeters).replace('.', '[,.]')}\\s*m\\b.*$`,
    'iu'
  );
  const cut = text.replace(re, '').trim().replace(/[-\s]+$/u, '').trim();
  return cut || text;
}

/**
 * Rỗng dạng đã ghép (`… - ECO - 4.5li - 6m`, không còn `li x khổ x dài`):
 * mét sau `-` — cái cuối = m dài; mét còn lại = khổ (nếu có).
 */
function parseRongDashMeters(tenSanXuat: string): { doDayM: string; doDaiM: string } {
  const text = String(tenSanXuat || '');
  const values: number[] = [];
  for (const match of text.matchAll(DASH_METER_RE)) {
    const n = parseMeterNumber(match[1]);
    if (n != null) values.push(n);
  }
  if (values.length === 0) return { doDayM: '', doDaiM: '' };
  if (values.length === 1) {
    return { doDayM: '', doDaiM: formatMetersLabel(values[0]) };
  }
  return {
    doDayM: formatMetersLabel(values[0]),
    doDaiM: formatMetersLabel(values[values.length - 1])
  };
}

/**
 * Bỏ khỏi ten_goc các segment đã tách (hàng phế / màng / li / đm / mét)
 * để parse→compose idempotent khi `ten_san_xuat` đã là chuỗi canonical.
 */
export function stripParsedSegmentsFromTenGoc(
  tenGoc: string,
  parts: Partial<
    Pick<ProductionNameParts, 'hangPhe' | 'mang' | 'doLi' | 'doLiDm' | 'dinhMucKg' | 'doDayM' | 'doDaiM'>
  >
): string {
  let text = String(tenGoc || '').trim();
  if (!text) return text;
  const original = text;

  // TCMB / ZEM luôn là field riêng → không bao giờ nằm trong ten_goc.
  text = stripTcmbToken(stripZemToken(text));
  if (!text) return original;

  // `(đm n kg)` đã tách sang field — bỏ mọi bản trong ten_goc (kể cả dính giữa tên), compose gắn lại một lần.
  if (parts.dinhMucKg) {
    text = text
      .replace(/\s*[-–—]?\s*\(\s*đm\s*[\d.,]+\s*kg\s*\)/giu, ' ')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s*[-–—]\s*(?:[-–—]\s*)+/g, '-')
      .replace(/\s*[-–—]\s*$/u, '')
      .replace(/^\s*[-–—]\s*/u, '')
      .trim();
  }

  const stripTail = (pattern: RegExp) => {
    text = text.replace(pattern, '').replace(/\s*[-–—]\s*$/u, '').trim();
  };

  // Lặp vài vòng — thứ tự segment có thể lẫn khi tên thô + composed.
  for (let i = 0; i < 6; i += 1) {
    const before = text;
    // Chuẩn mới đặt Màng – Phế/NP/OFF – Giá rẻ ở cuối. Bóc theo chiều ngược
    // để tên gốc không giữ lại các nhãn rồi bị ghép lặp khi lưu lại.
    stripTail(/(?:^|\s*[-–—]\s*)\(?\s*GIÁ\s+RẺ\s*\)?\s*$/iu);

    const hangPhe = String(parts.hangPhe || '').trim();
    if (hangPhe) {
      const esc = escapeRegex(hangPhe).replace(/\s+/g, '\\s+');
      stripTail(new RegExp(`(?:^|\\s*[-–—]\\s*)${esc}\\s*$`, 'iu'));
      // Alias NS Off ngắn hơn (khi hangPhe đã chuẩn hóa `hàng chạy 100% NS Off`).
      if (/NS\s*Off/iu.test(hangPhe)) {
        stripTail(/(?:^|\s*[-–—]\s*)hàng\s+100%\s+NS\s+Off\s*$/iu);
        text = stripBareOffToken(text);
      }
    }
    const mang = String(parts.mang || '').trim();
    if (mang) {
      const esc = escapeRegex(mang).replace(/\s+/g, '\\s+');
      stripTail(new RegExp(`(?:^|\\s*[-–—]\\s*)(?:màng\\s+)?${esc}\\s*$`, 'iu'));
    }

    if (parts.doLiDm || parts.dinhMucKg) {
      stripTail(/(?:^|\s*[-–—]\s*)\(\s*đm\s*[\d.,]+\s*(?:li|kg)(?:\s*\/\s*[\d.,]+\s*m)?\s*\)\s*$/iu);
      // `1.5li ( ĐM 12KG/6M )` — đm dính sau độ li, không có dấu `-`.
      stripTail(/\s*\(\s*đm\s*[\d.,]+\s*(?:li|kg)(?:\s*\/\s*[\d.,]+\s*m)?\s*\)\s*$/iu);
    }

    const doLi = String(parts.doLi || '').trim();
    if (doLi) {
      const num = escapeRegex(doLi.replace(/\s*l?i\s*$/iu, '').replace(',', '.'));
      stripTail(new RegExp(`(?:^|\\s*[-–—]\\s*)${num.replace('\\.', '[,.]')}\\s*l?i\\s*$`, 'iu'));
    }

    for (const meter of [parts.doDaiM, parts.doDayM]) {
      const label = String(meter || '').trim();
      if (!label) continue;
      const num = escapeRegex(label.replace(/\s*m\s*$/iu, '').replace(',', '.'));
      stripTail(new RegExp(`(?:^|\\s*[-–—]\\s*|\\s+)${num.replace('\\.', '[,.]')}\\s*m\\s*$`, 'iu'));
    }

    // Bỏ mọi mét / li / (đm) / màng còn dính cuối ten_goc (kể cả giá trị cũ khác field hiện tại)
    // để đổi khổ / mét dài / ĐM / màng luôn ghép lại đúng từ thông số.
    stripTail(/(?:^|\s*[-–—]\s*|\s+)[\d.,]+\s*m\s*$/iu);
    stripTail(/(?:^|\s*[-–—]\s*)\(\s*đm\s*[\d.,]+\s*(?:li|kg)(?:\s*\/\s*[\d.,]+\s*m)?\s*\)\s*$/iu);
    stripTail(/\s*\(\s*đm\s*[\d.,]+\s*(?:li|kg)(?:\s*\/\s*[\d.,]+\s*m)?\s*\)\s*$/iu);
    stripTail(/(?:^|\s*[-–—]\s*)[\d.,]+\s*l?i\s*$/iu);
    stripTail(/(?:^|\s*[-–—]\s*)(?:màng\s+)?(?:ECO|STD|SUN\s*PC|LUX|HA)\s*$/iu);

    if (text === before) break;
  }

  return text || original;
}

/** Bỏ mọi token độ li đứng ngoài ngoặc (`1.5li`, `2LI`, `1.5li` lặp). `(đm n li)` và tem giữ nguyên. */
function stripLooseDoLiTokens(text: string): string {
  const parts = String(text || '').split(/(\([^()]*\))/g);
  const cleaned = parts
    .map(part => {
      if (part.startsWith('(')) return part;
      return part.replace(/(?:^|\s*[-–—]\s*|\s+)(\d+(?:[.,]\d+)?)\s*l?i\b/giu, ' ');
    })
    .join('');
  return cleaned
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*[-–—]\s*(?:[-–—]\s*)+/g, '-')
    .replace(/\s*[-–—]\s*$/u, '')
    .replace(/^\s*[-–—]\s*/u, '')
    .trim();
}

/** Trên đơn hàng, Sóng hiện độ li từ định mức 7.8 kg trên tấm chuẩn 6 m. */
export function formatOrderWaveProductionName(name: string, nhomVthh = ''): string {
  const group = classifyProductPxGroup(nhomVthh);
  const isWave = group === 'song'
    || (group === 'other' && /(?:nhựa\s+sóng|sóng\s+phẳng|\d+\s+sóng)\b/iu.test(name));
  if (!isWave) return name;
  const normKg = Number(extractDoLiDmNumber(extractDinhMucKg(name)).replace(',', '.'));
  const normLength = parseDoDaiMLength(extractDoDaiTamTieuChuan(name)) ?? SONG_STANDARD_LENGTH_M;
  return normKg > 0 && normKg * SONG_STANDARD_LENGTH_M < 7.8 * normLength
    ? stripLooseDoLiTokens(name)
    : name;
}

/** Tên sản xuất chuẩn; không có tên hiển thị thứ hai. */
export function resolveProductProductionDisplayName(input: {
  tenSanXuat?: string | null;
  productionName?: string | null;

}): string {
  return (
    String(input.tenSanXuat ?? input.productionName ?? '').trim()
  );
}

function normalizeProductionNameKey(value: string): string {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('vi');
}

/** So khớp tên SX / tên ghép legacy (không phân biệt hoa thường, gộp khoảng trắng). */
export function productionNamesMatch(a: string, b: string): boolean {
  const na = normalizeProductionNameKey(a);
  const nb = normalizeProductionNameKey(b);
  return Boolean(na && nb && na === nb);
}

export function parseProductionNameParts(
  tenSanXuat: string,
  nhomVthh: string,
  maAmis = '',
  mien = ''
): ProductionNameParts {
  const group = classifyProductPxGroup(nhomVthh);
  const text = String(tenSanXuat || '').trim();
  const identity = splitProductionIdentity(text);
  const amis = parseAmisSpecs(maAmis);
  let doLiDm = extractDoLiDmLi(text);
  const parsedDinhMucKg = extractDinhMucKg(text);
  // Đặc / Rỗng không có ĐM kg — không điền ô từ tên.
  const dinhMucKg = group === 'dac' || group === 'rong' ? '' : parsedDinhMucKg;
  const zem = group === 'song' && mien === 'Miền Bắc' ? '' : extractZemToken(text) || amis.zem;
  const tcmb = extractTcmb(text);
  const soSong = extractSoSong(text);
  const extra = {
    mien,
    songPhang: group === 'song' && /sóng\s+phẳng/iu.test(`${text} ${maAmis}`),
    dinhMucKg,
    zem,
    tcmb,
    soSong,
    np: identity.np,
    giaRe: /giá\s+rẻ/iu.test(text) ? 'Giá rẻ' : ''
  };
  const mang = extractMang(text);
  let hangPhe = extractHangPhe(text);
  // Đặc: OFF / NS Off trên tên → luôn gắn `hàng chạy 100% NS Off` (NP2).
  if (group === 'dac') hangPhe = resolveDacHangPhe(text, hangPhe);
  let doLi = resolveDoLi(maAmis, text, group);
  if (doLi && !isValidDoLiToken(doLi)) doLi = '';
  // Hàng ZEM: không độ li / không đm-li (đm-kg sóng vẫn giữ nếu có trong tên).
  if (zem || (hasZemInName(text) && !(group === 'song' && mien === 'Miền Bắc'))) {
    doLi = '';
    doLiDm = '';
  }
  // Đặc: thiếu đm trong tên thì tự tính theo bảng trừ lùi (không áp dụng hàng ZEM — doLi đã rỗng).
  if (!doLiDm) doLiDm = calculateDoLiDm(doLi, nhomVthh);

  if (group === 'song') {
    // Sóng: lấy đúng mét dài từ tên SX của dòng (không lấy max giữa các biến thể)
    const lengthM = parseSongLengthMeters(text);
    const doDaiM = lengthM != null ? formatMetersLabel(lengthM) : '';
    // Sóng phẳng có thể ghi cả khổ và dài trong master (…-1.2m-50m-NP).
    const flatDimensions = extra.songPhang ? [...text.matchAll(DASH_METER_RE)] : [];
    const flatWidth = flatDimensions.length >= 2
      ? parseMeterNumber(flatDimensions[flatDimensions.length - 2][1])
      : null;
    const doDayM = flatWidth != null ? formatMetersLabel(flatWidth) : '';
    const stripped = stripParsedSegmentsFromTenGoc(songTenGoc(text, lengthM), {
      hangPhe,
      mang,
      doLi,
      doLiDm,
      dinhMucKg,
      doDaiM,
      doDayM
    });
    // Độ li đã có field riêng. Tên lỗi có thể dính hai token (`1.5li` và `1li`) — bỏ hết rồi compose gắn một lần.
    const tenGoc = doLi ? stripLooseDoLiTokens(stripped) : stripped;
    return applyProductionIdentity({
      tenGoc,
      doLi,
      doDayM,
      doDaiM,
      doDaiTamTieuChuan: extractDoDaiTamTieuChuan(text),
      mang,
      hangPhe,
      doLiDm,
      ...extra
    });
  }

  const { before } = splitFirstDash(text);
  const xParts = parseLiXMeters(text);

  if (group === 'rong') {
    if (xParts.doLi && !doLi) doLi = xParts.doLi;
    const dashParts = xParts.doDaiM || xParts.doDayM ? xParts : parseRongDashMeters(text);
    const doDayM = dashParts.doDayM || amis.doDayM;
    const doDaiM = dashParts.doDaiM;
    // Bỏ cụm `Nli x Am x Bm` trước; rồi strip segment đã tách trên cả chuỗi
    // (giữ token như `NP`, không cắt ở dấu `-` đầu tiên).
    const withoutLiX = text
      .replace(LI_X_METERS_RE, ' ')
      .replace(/\s*[-–—]\s*[-–—]\s*/g, '-')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s*[-–—]\s*$/u, '')
      .replace(/^\s*[-–—]\s*/u, '')
      .trim();
    const tenGoc = stripParsedSegmentsFromTenGoc(withoutLiX || before || text, {
      hangPhe,
      mang,
      doLi,
      doLiDm,
      dinhMucKg: parsedDinhMucKg,
      doDayM,
      doDaiM
    });
    return applyProductionIdentity({
      tenGoc,
      doLi,
      doDayM,
      doDaiM,
      mang,
      hangPhe,
      doLiDm,
      ...extra
    });
  }

  // Đặc (+ other): giữ token như `NP` trong ten_goc (không cắt ở dấu `-` đầu).
  const dashMeters = parseDacDashMeters(text);
  const dacDoDayM = xParts.doDayM || dashMeters.doDayM || amis.doDayM;
  const dacDoDaiM =
    xParts.doDayM && !xParts.doDaiM ? '' : xParts.doDaiM || dashMeters.doDaiM;
  if (xParts.doLi && !doLi) doLi = xParts.doLi;
  // doLi dùng để strip ten_goc: kể cả khi ZEM đã xóa doLi field, vẫn bỏ token li thừa trong tên.
  const doLiForStrip = doLi || xParts.doLi || amis.doLi;
  const withoutLiXDac = text
    .replace(LI_X_METERS_RE, ' ')
    .replace(/\s*[-–—]\s*[-–—]\s*/g, '-')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*[-–—]\s*$/u, '')
    .replace(/^\s*[-–—]\s*/u, '')
    .trim();
  let tenGocDac = stripParsedSegmentsFromTenGoc(withoutLiXDac || before || text, {
    hangPhe,
    mang,
    doLi: doLiForStrip,
    doLiDm: doLiDm || extractDoLiDm(text) || '',
    dinhMucKg: parsedDinhMucKg,
    doDayM: dacDoDayM,
    doDaiM: dacDoDaiM
  });
  // Làm sạch đuôi còn sót (hangPhe sau mét không dấu `-`, li khi ZEM, màng…).
  tenGocDac = stripDacTenGocTailNoise(tenGocDac, { hangPhe, mang });
  tenGocDac = stripZemToken(tenGocDac);
  // OFF đã chuyển thành segment hàng phế — không giữ token OFF trần trong ten_goc.
  if (/NS\s*Off/iu.test(hangPhe)) tenGocDac = stripBareOffToken(tenGocDac);
  return applyProductionIdentity({
    tenGoc: tenGocDac,
    off: BARE_OFF_TOKEN_RE.test(text) ? 'OFF' : '',
    doLi,
    doDayM: dacDoDayM,
    doDaiM: dacDoDaiM,
    mang,
    hangPhe,
    doLiDm,
    ...extra
  });
}

/** Bỏ đuôi thừa khi parse Đặc từ tên đã ghép / ZEM (giữ NP trong thân tên). */
function stripDacTenGocTailNoise(
  tenGoc: string,
  parts: { hangPhe?: string; mang?: string }
): string {
  let text = String(tenGoc || '').trim();
  if (!text) return text;
  for (let i = 0; i < 8; i += 1) {
    const before = text;
    const hangPhe = String(parts.hangPhe || '').trim();
    if (hangPhe) {
      const esc = escapeRegex(hangPhe).replace(/\s+/g, '\\s+');
      text = text
        .replace(new RegExp(`(?:^|\\s*[-–—]\\s*|\\s+)${esc}\\s*$`, 'iu'), '')
        .trim();
    }
    const mang = String(parts.mang || '').trim();
    if (mang) {
      const esc = escapeRegex(mang).replace(/\s+/g, '\\s+');
      text = text
        .replace(new RegExp(`(?:^|\\s*[-–—]\\s*)(?:màng\\s+)?${esc}\\s*$`, 'iu'), '')
        .trim();
    }
    text = text
      // `( đm n li )` có thể dính sau độ li không có dấu `-` (`10li ( đm 9.7 li )`).
      .replace(/\s*\(\s*đm\s*[\d.,]+\s*(?:li|kg)\s*\)\s*$/iu, '')
      .replace(/(?:^|\s*[-–—]\s*)\(\s*đm\s*[\d.,]+\s*(?:li|kg)\s*\)\s*$/iu, '')
      .replace(/(?:^|\s*[-–—]\s*)[\d.,]+\s*l?i\s*$/iu, '')
      .replace(/(?:^|\s*[-–—]\s*)[\d.,]+\s*m\s*$/iu, '')
      .replace(/\s*[-–—]\s*$/u, '')
      .trim();
    if (text === before) break;
  }
  return text;
}

/** Nối định mức li với độ li và định mức kg với quy cách Sóng liền trước. */
export function normalizeProductionNormSeparators(name: string): string {
  return name
    .replace(/(\d+(?:[.,]\d+)?\s*li)\s*[-–—]\s*(\(\s*đm\s*[\d.,]+\s*li\s*\))/giu, '$1 $2')
    .replace(/(\d+\s*SÓNG|SÓNG\s+PHẲNG)\s*[-–—]\s*(\(\s*đm\s*\d+(?:[.,]\d+)?\s*kg(?:\s*\/\s*\d+(?:[.,]\d+)?\s*m)?\s*\))/giu, '$1 $2');
}

function joinSegments(parts: Array<string | null | undefined>): string {
  return parts
    .map(p => String(p || '').trim())
    .filter(Boolean)
    .join('-');
}

/**
 * Bỏ token độ li ở cuối tên gốc khi trùng với segment độ li
 * (vd tenGoc "...11 SÓNG 1,2LI" + doLi "1.2li" → "...11 SÓNG").
 * Tránh tên ghép bị trùng ("1,2LI - 1.2li"). Không đụng token trong ngoặc (vd đm).
 */
export function stripDuplicateLiFromTenGoc(tenGoc: string, doLi: string): string {
  const base = String(tenGoc || '').trim();
  const li = String(doLi || '').trim();
  if (!base || !li) return base;
  const tail = base.match(/([\d.,]+)\s*l?i\s*$/iu);
  if (!tail) return base;
  const prefix = base.slice(0, base.length - tail[0].length);
  const opens = (prefix.match(/\(/g) || []).length;
  const closes = (prefix.match(/\)/g) || []).length;
  if (opens > closes) return base;
  const tailNum = Number(normalizeDecimalToken(tail[1]));
  const liNum = Number(normalizeDecimalToken(li.replace(/\s*li\s*$/iu, '')));
  if (!Number.isFinite(tailNum) || !Number.isFinite(liNum)) return base;
  if (Math.abs(tailNum - liNum) > 1e-9) return base;
  return prefix.trim().replace(/\s*[-–—]\s*$/, '') || base;
}

/**
 * Ghép tên từ từng cột.
 * Sóng: phần quy cách / ĐM / mét dài trước; các nhãn Màng – Phế/NP/OFF – Giá rẻ ở cuối.
 * Đặc, Rỗng: ZEM / độ li / khổ / mét dài trước; các nhãn Màng – Phế/NP/OFF – Giá rẻ ở cuối.
 * Có ZEM thì bỏ độ li và đm li. Sóng và Rỗng không hiện khổ. Đặc và Rỗng không hiện đm kg.
 */
export function composeProductionDisplayName(
  parts: Partial<ProductionNameParts>,
  nhomVthh: string
): string {
  const rawDoLi = String(parts.doLi || '').trim();
  const sourceTenGoc = stripTcmbToken(stripZemToken(stripDuplicateLiFromTenGoc(String(parts.tenGoc || '').trim(), rawDoLi)));
  const identity = splitProductionIdentity(sourceTenGoc);
  const group = classifyProductPxGroup(nhomVthh);
  const mau = canonicalProductColor(parts.mau !== undefined ? String(parts.mau || '') : identity.mau);
  const hangPheRaw = String(parts.hangPhe || '').trim();
  const np = (parts.np !== undefined ? (/^NP$/iu.test(String(parts.np || '')) ? 'NP' : '') : identity.np)
    || (group === 'song' && /^(?:hàng\s+)?nguyên\s+phế$/iu.test(hangPheRaw) ? 'NP' : '');
  const tcmn = parts.tcmn !== undefined ? (/tcmn/iu.test(String(parts.tcmn || '')) ? 'TCMN' : '') : identity.tcmn;
  const off = parts.off !== undefined ? (/^OFF$/iu.test(String(parts.off || '')) ? 'OFF' : '') : identity.off;
  const giaReField = parts.giaRe !== undefined ? String(parts.giaRe || '').trim() : identity.giaRe;
  const giaFromPhe = /^\(?\s*giá\s*rẻ\s*\)?$/iu.test(hangPheRaw);
  const showOff = group === 'dac' && (off === 'OFF' || /^OFF$/iu.test(hangPheRaw) || BARE_OFF_TOKEN_RE.test(sourceTenGoc));
  const giaRe = showOff ? '' : (giaReField || (giaFromPhe ? 'Giá rẻ' : ''));
  const hangPhe =
    giaFromPhe || (showOff && /NS\s*Off/iu.test(hangPheRaw)) || (np && (!hangPheRaw || /^hàng\s+nguyên\s+phế$/iu.test(hangPheRaw)))
      ? ''
      : hangPheRaw;

  const head =
    group === 'song'
      ? ['NHỰA SÓNG', mau].filter(Boolean).join(' ')
      : group === 'dac'
        ? (mau ? `Tấm nhựa đặc màu ${mau}` : 'Tấm nhựa đặc')
        : group === 'rong'
          ? (mau ? `Tấm nhựa rỗng màu ${mau}` : 'Tấm nhựa rỗng')
          : [identity.tenGoc, mau].filter(Boolean).join(' ');

  const zem = group === 'song' && parts.mien === 'Miền Bắc' ? '' :
    String(parts.zem || '').trim() ||
    extractZemToken(String(parts.tenGoc || '')) ||
    extractZemToken(rawDoLi);
  const tcmb = String(parts.tcmb || '').trim() || extractTcmb(String(parts.tenGoc || ''));
  // Excel có thể trả số nguyên dạng "11.0"; bỏ dấu chấm sẽ biến thành 110.
  const songCount = String(parts.soSong || '').trim().match(/^(\d+)(?:[.,]0+)?(?:\s*SÓNG)?$/iu);
  const soSong = songCount ? String(Number(songCount[1])) : extractSoSong(sourceTenGoc);
  const songPhang = parts.songPhang || /sóng\s+phẳng/iu.test(sourceTenGoc);
  // File master V01: `11 SÓNG - 6ZEM` (có dấu `-`), không dính `11 SÓNG 6ZEM`.
  const songSegment = [songPhang ? 'SÓNG PHẲNG' : soSong ? `${soSong} SÓNG` : '', zem].filter(Boolean).join('-');
  const doLi = zem ? '' : rawDoLi;
  const mang = String(parts.mang || '').trim();
  const doLiDm = zem ? '' : String(parts.doLiDm || '').trim();
  // Độ li và định mức li là cùng một cụm: `4li (đm 3.8 li)`.
  const thicknessSegment = [doLi, doLiDm].filter(Boolean).join(' ');
  const doDaiTamTieuChuan =
    group === 'song'
      ? resolveSongDoDaiTamTieuChuan(
        [parts.tenGoc, parts.dinhMucKg, parts.doDaiM].filter(Boolean).join(' '),
        String(parts.dinhMucKg || ''),
        String(parts.doDaiTamTieuChuan || '')
      )
      : '';
  const dinhMucKg =
    group === 'song'
      ? formatSongDinhMucKgLabel(String(parts.dinhMucKg || '').trim(), doDaiTamTieuChuan)
      : '';
  const rawDayM = String(parts.doDayM || '').trim();
  const dayMNum = Number(normalizeDecimalToken(rawDayM.replace(/\s*m\s*$/iu, '')));
  const doDayM =
    (group === 'dac' || (group === 'song' && songPhang)) && Number.isFinite(dayMNum) && dayMNum > 0
      ? formatMetersLabel(dayMNum)
      : group === 'rong' && Number.isFinite(dayMNum) && dayMNum > 0 && Math.abs(dayMNum - DEFAULT_RONG_WIDTH_M) > 1e-9
        ? formatMetersLabel(dayMNum)
        : '';
  const parsedDaiM = parseDoDaiMLength(String(parts.doDaiM || '').trim());
  const doDaiM = parsedDaiM != null ? formatMetersLabel(parsedDaiM) : String(parts.doDaiM || '').trim();
  const songGiaRe = group === 'song' && Boolean(giaRe);
  const phe = songGiaRe ? '' : showOff ? 'OFF' : np;
  const displayHangPhe = songGiaRe ? '' : hangPhe;

  const segments =
    group === 'song'
      ? [head, songSegment, tcmb, tcmn, thicknessSegment, dinhMucKg, doDayM, doDaiM, mang, phe, displayHangPhe, giaRe]
      : group === 'dac'
        ? [head, zem, tcmb, tcmn, thicknessSegment, doDayM, doDaiM, mang, phe, hangPhe, giaRe]
        : group === 'rong'
          ? [head, zem, tcmb, tcmn, thicknessSegment, doDayM, doDaiM, mang, phe, hangPhe, giaRe]
          : [head, tcmb, tcmn, thicknessSegment, doDayM || (Number.isFinite(dayMNum) && dayMNum > 0 ? formatMetersLabel(dayMNum) : ''), doDaiM, mang, phe, hangPhe, giaRe];

  return normalizeDecimalCommasInText(normalizeProductionNormSeparators(joinSegments(segments) || head || '-'));
}

/**
 * Sắp xếp nhãn cuối khi ghép tên theo thứ tự Màng – Phế/NP – Giá rẻ.
 * Giữ nguyên phần quy cách và cách viết của từng nhãn.
 */
export function reorderProductionNameQualifiers(name: string, mangValue?: string): string {
  const source = String(name || '').trim();
  if (!source) return source;
  const segments = source.split(/\s*[-–—]\s*/u).map(segment => segment.trim()).filter(Boolean);
  const core: string[] = [];
  const mang: string[] = [];
  const hangPhe: string[] = [];
  const giaRe: string[] = [];

  for (const segment of segments) {
    if (/^\(?\s*giá\s+rẻ\s*\)?$/iu.test(segment)) {
      giaRe.push(segment);
    } else if (NAME_MANG_SEGMENT_RE.test(segment) && (
      mangValue === undefined ||
      /^màng\s+/iu.test(segment) ||
      normalizeMangQualifier(mangValue) === normalizeMangQualifier(segment)
    )) {
      mang.push(segment);
    } else if (NAME_HANG_PHE_QUALIFIER_RE.test(segment)) {
      hangPhe.push(segment);
    } else {
      core.push(segment);
    }
  }

  return [...core, ...mang, ...hangPhe, ...giaRe].join('-');
}

/**
 * Kiểm tra cấu trúc tên sản xuất khi tạo sản phẩm.
 * Các thông số là tùy chọn: chỉ kiểm tra phần đã nhập, không bắt buộc phải có đủ token.
 */
export function getProductionNameStructureWarnings(name: string, nhomVthh: string): string[] {
  const source = String(name || '').trim();
  const group = classifyProductPxGroup(nhomVthh);
  if (!source || group === 'other') return [];

  const warnings: string[] = [];
  if (/[-–—]\s*[-–—]/u.test(source)) {
    warnings.push('Có dấu gạch nối bị lặp; giữa các phần chỉ để một dấu “-”.');
  }

  const expectedHead = group === 'dac'
    ? /^tấm\s+nhựa\s+đặc\b/iu
    : group === 'rong'
      ? /^tấm\s+nhựa\s+rỗng\b/iu
      : /^(?:nhựa\s+sóng|tấm\s+nhựa\s+sóng)\b/iu;
  if (!expectedHead.test(source)) {
    const label = group === 'dac' ? 'Tấm nhựa đặc' : group === 'rong' ? 'Tấm nhựa rỗng' : 'Nhựa sóng';
    warnings.push(`Tên chưa bắt đầu theo cấu trúc nhóm ${label}.`);
  }

  const normalized = (value: string) => value
    .replace(/\s*[-–—]\s*/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('vi');
  const reordered = reorderProductionNameQualifiers(source);
  if (normalized(reordered) !== normalized(source)) {
    warnings.push('Thứ tự phần cuối nên là Màng → Hàng phế/NP/OFF → Giá rẻ.');
  }

  const segments = source.split(/\s*[-–—]\s*/u).map(segment => segment.trim()).filter(Boolean);
  const countMatching = (pattern: RegExp) => segments.filter(segment => pattern.test(segment)).length;
  if (countMatching(NAME_MANG_SEGMENT_RE) > 1) warnings.push('Tên có nhiều hơn một phần Màng.');
  if (countMatching(NAME_HANG_PHE_QUALIFIER_RE) > 1) warnings.push('Tên có nhiều hơn một phần Hàng phế/NP/OFF.');
  if (segments.filter(segment => /^giá\s+rẻ$/iu.test(segment)).length > 1) warnings.push('Tên có phần Giá rẻ bị lặp.');

  return warnings;
}

function normalizeMangQualifier(value: string): string {
  const normalized = String(value || '').replace(/^màng\s+/iu, '').replace(/\s+/g, '').toLocaleUpperCase('vi');
  return normalized === 'STANDA' ? 'STD' : normalized === 'SUNPC' ? 'SUNPC' : normalized;
}

/** Seed đầy đủ từ bản ghi catalog theo đúng tên SX của dòng. */
export function seedProductionSpecs(input: {
  tenSanXuat: string;
  maAmis?: string;
  nhomVthh: string;
  mien?: string;
}): ProductionNameParts & { productionName: string } {
  const parts = parseProductionNameParts(
    input.tenSanXuat,
    input.nhomVthh,
    input.maAmis || '',
    input.mien || ''
  );
  const tenGoc = stripDuplicateLiFromTenGoc(
    stripParsedSegmentsFromTenGoc(parts.tenGoc, parts),
    parts.doLi
  );
  const deduped = { ...parts, tenGoc };
  return {
    ...deduped,
    // ten_san_xuat giữ tên field nội bộ (= canonical ten_san_xuat khi lưu SP).
    productionName: composeProductionDisplayName(deduped, input.nhomVthh)
  };
}

/**
 * Tên ghép cho đơn cắt lẻ: ghép từ ten_san_xuat; nếu có m dài cắt thì thay segment mét dài cuối.
 * Ví dụ cắt 3m: `… - 1.22m - 9m` → `… - 1.22m - 3m`.
 */
export function buildOrderProductionName(
  tenSanXuat: string,
  options?: {
    nhomVthh?: string;
    maAmis?: string;
    mien?: string;
    cutLengthM?: number | string | null;
    /** Định mức thực tế `do_li_dm` (đơn miền nam) — ghi đè segment `(đm n li|kg)`, không đổi `do_li`. */
    doLiDm?: string | null;
    /** Màng (đơn miền nam) — ghi đè segment màng nếu có. */
    mang?: string | null;
    /** Độ li mới. Có giá trị thì ghi đè cột độ li trước khi ghép. */
    doLi?: string | null;
    /** Khổ rộng mới. Sóng và Rỗng không đưa khổ vào tên. */
    doDayM?: number | string | null;
  }
): string {
  const nhomVthh = String(options?.nhomVthh || '').trim();
  const seeded = seedProductionSpecs({
    tenSanXuat,
    nhomVthh,
    maAmis: options?.maAmis || '',
    mien: options?.mien
  });
  const overrides: Partial<ProductionNameParts> = {};
  const cut = Number(String(options?.cutLengthM ?? '').replace(',', '.'));
  if (Number.isFinite(cut) && cut > 0) {
    overrides.doDaiM = formatMetersLabel(cut);
  }
  // Hàng ZEM không mang `(đm …)`. Sóng Miền Bắc luôn bỏ ZEM khi ghép (composeProductionDisplayName),
  // nên xét theo tên ĐẦU RA: nếu xét tên đầu vào thì lần lưu 1 bỏ ZEM + mất đm, lần 2 mới thêm đm.
  const isSongBac = classifyProductPxGroup(nhomVthh) === 'song' && options?.mien === 'Miền Bắc';
  const keepsZemInOutput = Boolean(seeded.zem || hasZemInName(tenSanXuat, seeded.tenGoc)) && !isSongBac;
  const dmOverride = normalizeDoLiDm(options?.doLiDm);
  if (dmOverride && /\bkg\b/iu.test(dmOverride)) {
    // Định mức kg → cột riêng, kể cả hàng ZEM.
    overrides.dinhMucKg = dmOverride;
  } else if (dmOverride && !keepsZemInOutput) {
    overrides.doLiDm = dmOverride;
  }
  if (options?.mang !== undefined) {
    overrides.mang = String(options.mang ?? '').trim();
  }
  const nextDoLi = String(options?.doLi ?? '').trim();
  // Token không hợp lệ (vd số trần "2") → chuẩn hóa ra rỗng; không ghi đè để tránh xóa độ li hiện có.
  const nextDoLiToken = nextDoLi && !/\bkg\b/iu.test(nextDoLi) ? normalizeDoLiToken(nextDoLi) : '';
  if (nextDoLiToken) {
    overrides.doLi = nextDoLiToken;
  }
  const width = Number(String(options?.doDayM ?? '').replace(/m\s*$/iu, '').replace(',', '.'));
  if (Number.isFinite(width) && width > 0) {
    overrides.doDayM = formatMetersLabel(width);
  }
  const changed = Object.entries(overrides).some(([key, value]) => {
    const original = seeded[key as keyof ProductionNameParts];
    if (key === 'doDaiM' || key === 'doDayM') return parseDoDaiMLength(String(value)) !== parseDoDaiMLength(String(original || ''));
    return String(value || '').trim() !== String(original || '').trim();
  });
  const source = String(tenSanXuat || '').trim();
  const nameKey = (name: string) => name.replace(/\s*[-–—]\s*/g, '-').replace(/\s+/g, ' ').trim();
  const invalidSongName = classifyProductPxGroup(nhomVthh) === 'song' && (
    (options?.mien === 'Miền Bắc' && hasZemInName(source)) ||
    (options?.mien === 'Miền Nam' && Boolean(seeded.zem) && !hasZemInName(source)) ||
    (seeded.songPhang && !/sóng\s+phẳng/iu.test(source)) ||
    (seeded.giaRe && /(?:\bNP\b|nguyên\s+phế)/iu.test(source))
  );
  if (options?.mien && source && !changed && !invalidSongName && nameKey(reorderProductionNameQualifiers(source)) === nameKey(source)) return source;
  if (Object.keys(overrides).length > 0) {
    return composeProductionDisplayName({ ...seeded, ...overrides }, nhomVthh);
  }
  return seeded.productionName;
}

/** Sửa từng phần của tên master trên đơn hàng, giữ chữ và khoảng trắng bên trong mỗi phần. */
export function updateMasterOrderProductionName(
  source: string,
  options: NonNullable<Parameters<typeof buildOrderProductionName>[1]> & { addMissingWidth?: boolean }
): string {
  const group = classifyProductPxGroup(options.nhomVthh || '');
  const north = options.mien === 'Miền Bắc';
  const south = options.mien === 'Miền Nam';
  const base = source.trim();
  if (!base || (!north && !south) || !/^(?:Tấm nhựa (?:đặc|rỗng)|NHỰA SÓNG)\s+/iu.test(base)) {
    return buildOrderProductionName(base, options);
  }

  const segments = base.split(/\s*[-–—]\s*(?![^()]*\))/u).filter(Boolean);
  const core: string[] = [];
  const qualifiers = { mang: [] as string[], phe: [] as string[], price: [] as string[], oldNorm: [] as string[] };
  for (const segment of segments) {
    if (NAME_MANG_SEGMENT_RE.test(segment)) qualifiers.mang.push(segment);
    else if (NAME_HANG_PHE_QUALIFIER_RE.test(segment)) qualifiers.phe.push(segment);
    else if (/^\(?giá\s+rẻ\)?$/iu.test(segment)) qualifiers.price.push(segment);
    else if (/^đm\s+cũ$/iu.test(segment)) qualifiers.oldNorm.push(segment);
    else core.push(segment);
  }
  if (options.mang !== undefined) {
    const mang = String(options.mang ?? '').trim();
    if (normalizeMangQualifier(mang) !== normalizeMangQualifier(qualifiers.mang[0] || '')) {
      qualifiers.mang = mang ? [mang] : [];
    }
  }
  if (group === 'song' && qualifiers.price.length) qualifiers.phe = [];

  const meterToken = /^([\d.,]+)\s*m$/iu;
  const dimensions = core.map((segment, index) => meterToken.test(segment) ? index : -1).filter(index => index >= 0);
  const lengthIndex = dimensions[dimensions.length - 1] ?? core.length;
  const widthIndex = dimensions[dimensions.length - 2];
  const length = parseDoDaiMLength(String(options.cutLengthM ?? ''));
  const width = parseDoDaiMLength(String(options.doDayM ?? ''));
  let spec = core.slice(0, widthIndex ?? lengthIndex).join('-');
  let dimensionsText = core.slice(widthIndex ?? lengthIndex);
  if (length != null && parseDoDaiMLength(core[lengthIndex] || '') !== length) {
    dimensionsText[lengthIndex - (widthIndex ?? lengthIndex)] = formatMetersLabel(length);
  }
  if (group !== 'song' && width != null) {
    if (widthIndex === undefined && options.addMissingWidth !== false) dimensionsText = [formatMetersLabel(width), ...dimensionsText];
    else if (widthIndex !== undefined && parseDoDaiMLength(core[widthIndex]) !== width) dimensionsText[0] = formatMetersLabel(width);
  }

  if (group === 'dac' || group === 'rong') {
    spec = spec.replace(/^(Tấm nhựa (?:đặc|rỗng))\s+(?:màu\s+)?/iu, `$1 ${south ? 'màu ' : ''}`);
  }
  const dmToken = /\(\s*đm\s*([\d.,]+)(\s*)(li|kg)\b[^)]*\)/iu;
  const oldDm = spec.match(dmToken);
  const nextDm = normalizeDoLiDm(options.doLiDm).match(dmToken);
  const songFlat = group === 'song' && /sóng\s+phẳng/iu.test(spec);
  const forcedSongLi = group === 'song' && oldDm?.[3].toLowerCase() === 'kg' && [7.8, 8].includes(Number(oldDm[1].replace(',', '.')));
  if (group === 'song') {
    const sourceZem = extractZemToken(spec);
    const zem = north || forcedSongLi ? '' : sourceZem || extractZemToken(options.maAmis || '');
    if (!zem && sourceZem) spec = spec.replace(/(?:\s*-\s*|\s+)\d+(?:[.,]\d+)?\s*ZEM\b/iu, '');
    if (zem && !sourceZem) {
      const wave = songFlat ? /sóng\s+phẳng/iu : /\d+\s+SÓNG\b/iu;
      spec = spec.replace(wave, token => `${token}${songFlat ? ' ' : '-'}${zem.replace(/ZEM$/iu, ' ZEM')}`);
    }
  }
  const doLi = forcedSongLi ? '1li' : normalizeDoLiToken(String(options.doLi || ''));
  if (doLi && !hasZemInName(spec)) {
    const dmStart = spec.search(dmToken);
    const beforeDm = dmStart < 0 ? spec : spec.slice(0, dmStart);
    const realLi = /\b(\d+(?:[.,]\d+)?)\s*li\b/iu;
    const oldLi = beforeDm.match(realLi);
    if (oldLi && normalizeDoLiToken(oldLi[0]) !== doLi) {
      spec = beforeDm.replace(realLi, doLi) + (dmStart < 0 ? '' : spec.slice(dmStart));
    } else if (!oldLi) {
      const separator = group === 'song' && (north || songFlat) ? ' ' : '-';
      spec = `${beforeDm.trimEnd()}${separator}${doLi}${dmStart < 0 ? '' : ` ${spec.slice(dmStart)}`}`;
    }
  }
  if (nextDm && (!hasZemInName(spec) || nextDm[3].toLowerCase() === 'kg')) {
    const unit = nextDm[3].toLowerCase();
    const currentDm = spec.match(dmToken);
    if (currentDm?.[3].toLowerCase() === unit) {
      if (Number(currentDm[1].replace(',', '.')) !== Number(nextDm[1].replace(',', '.'))) {
        spec = spec.replace(dmToken, token => token.replace(currentDm[1], nextDm[1]));
      }
    } else if (!currentDm && unit === 'li' && group !== 'song') {
      spec += ` (đm ${nextDm[1]}${north ? ' ' : ''}li)`;
    }
  }
  return [spec, ...dimensionsText, ...qualifiers.mang, ...qualifiers.phe, ...qualifiers.price, ...qualifiers.oldNorm].filter(Boolean).join('-');
}

/**
 * Đơn cắt lẻ: thay mét dài của tên ghép đã lưu thành mét cắt.
 * - Ưu tiên thay đúng token m dài chính (vd 6m), kể cả khi nó không đứng cuối.
 *   Tránh ra "...6m - 8m" khi token cuối là khổ (vd "...6m - 2.1m" cắt 8m → "...8m - 2.1m").
 * - Không tìm thấy m dài chính: token cuối là số + m thì thay số đó,
 *   ngược lại thêm "- Nm" vào cuối (vd `… (Quy cách: 3 m)`, `… - 1.22m - 30m`).
 * Ví dụ cắt 15m: `…8ZEM - … - 0.8li - 1.22m - 30m` → `… - 0.8li - 1.22m - 15m`.
 */
export function replaceCutLengthMeters(
  productionDisplayName: string,
  cutLengthM: number | string | null | undefined,
  mainLengthM?: number | string | null
): string {
  const text = String(productionDisplayName || '').trim();
  const cut = Number(String(cutLengthM ?? '').replace(',', '.'));
  if (!text || !Number.isFinite(cut) || cut <= 0) return text;
  const label = formatMetersLabel(cut);
  const main = Number(String(mainLengthM ?? '').replace(',', '.'));
  const trailingPrice = text.match(/\s*[-–—]?\s*\(?\s*GIÁ\s+RẺ\s*\)?\s*$/iu);
  const withoutPrice = trailingPrice?.index != null
    ? text.slice(0, trailingPrice.index).trim().replace(/\s*[-–—]\s*$/u, '')
    : text;
  const trailingQualifiers = withoutPrice.match(TRAILING_PRODUCTION_QUALIFIERS_RE);
  const qualifierSuffix = trailingQualifiers ? trailingQualifiers[1].trim().replace(/^[-–—]\s*/, '') : '';
  const priceSuffix = trailingPrice ? trailingPrice[0].trim().replace(/^[-–—]\s*/, '') : '';
  const suffix = [qualifierSuffix, priceSuffix].filter(Boolean).join('-');
  const nameCore = trailingQualifiers?.index != null
    ? withoutPrice.slice(0, trailingQualifiers.index).trim().replace(/\s*[-–—]\s*$/u, '')
    : withoutPrice;
  const withSuffix = (value: string) =>
    suffix ? reorderProductionNameQualifiers(`${value}-${suffix}`) : value;

  if (Number.isFinite(main) && main > 0) {
    const tokenRe = /(\d[\d.,]*)\s*m\b/giu;
    let match: RegExpExecArray | null;
    let lastIndex = -1;
    let lastLen = 0;
    while ((match = tokenRe.exec(nameCore)) !== null) {
      const prev = match.index > 0 ? text[match.index - 1] : '';
      // Bỏ qua khớp nằm trong số dài hơn (vd "22m" trong "1.22m").
      if (prev && /[\d.,]/.test(prev)) continue;
      const value = Number(match[1].replace(',', '.'));
      if (Number.isFinite(value) && Math.abs(value - main) < 1e-9) {
        lastIndex = match.index;
        lastLen = match[0].length;
      }
    }
    if (lastIndex >= 0) {
      return withSuffix(`${nameCore.slice(0, lastIndex)}${label}${nameCore.slice(lastIndex + lastLen)}`.trim());
    }
  }

  if (/[\d.,]+\s*m\s*$/iu.test(nameCore)) {
    return withSuffix(nameCore.replace(/[\d.,]+\s*m\s*$/iu, label));
  }
  // Tên sóng NP2 kết thúc bằng marker (GIÁ RẺ): chèn mét cắt trước marker,
  // không để ra dạng `… (GIÁ RẺ) - 3m`. Marker chuẩn hóa về `(GIÁ RẺ)`.
  if (/[\d.,]+\s*m\s*$/iu.test(nameCore)) {
    return withSuffix(nameCore.replace(/[\d.,]+\s*m\s*$/iu, label));
  }
  return withSuffix(`${nameCore}-${label}`);
}

function meterTokenAt(text: string, target: number): { index: number; length: number } | null {
  const tokenRe = /(\d[\d.,]*)\s*m\b/giu;
  let match: RegExpExecArray | null;
  let found: { index: number; length: number } | null = null;
  while ((match = tokenRe.exec(text)) !== null) {
    const prev = match.index > 0 ? text[match.index - 1] : '';
    if (prev && /[\d.,]/.test(prev)) continue;
    const value = Number(match[1].replace(',', '.'));
    if (Number.isFinite(value) && Math.abs(value - target) < 1e-9) {
      found = { index: match.index, length: match[0].length };
    }
  }
  return found;
}

/**
 * Hạ khổ rộng trên tên ghép: thay đúng token khổ nguồn (vd 1.22m), không đụng mét dài.
 * Không thấy token khổ thì chèn trước mét dài đang giữ.
 */
export function replaceCutWidthMeters(
  productionDisplayName: string,
  widthM: number | string | null | undefined,
  sourceWidthM?: number | string | null,
  keepLengthM?: number | string | null
): string {
  const text = String(productionDisplayName || '').trim();
  const width = Number(String(widthM ?? '').replace(',', '.'));
  if (!text || !Number.isFinite(width) || width <= 0) return text;
  const label = formatMetersLabel(width);
  const source = Number(String(sourceWidthM ?? '').replace(/m\s*$/iu, '').replace(',', '.'));
  const keep = Number(String(keepLengthM ?? '').replace(/m\s*$/iu, '').replace(',', '.'));
  if (Number.isFinite(source) && source > 0 && Math.abs(source - width) > 1e-9) {
    const hit = meterTokenAt(text, source);
    const keepHit = Number.isFinite(keep) && keep > 0 ? meterTokenAt(text, keep) : null;
    if (hit && (!keepHit || hit.index !== keepHit.index)) {
      return `${text.slice(0, hit.index)}${label}${text.slice(hit.index + hit.length)}`.trim();
    }
  }
  const already = meterTokenAt(text, width);
  if (already && !(Number.isFinite(keep) && Math.abs(keep - width) < 1e-9)) return text;
  const anchor = Number.isFinite(keep) && keep > 0 ? meterTokenAt(text, keep) : null;
  if (anchor) {
    const before = text.slice(0, anchor.index).replace(/[\s-]+$/, '');
    const after = text.slice(anchor.index);
    return `${before}-${label}-${after}`.replace(/\s*-\s*(?:-\s*)+/g, '-').trim();
  }
  return `${text}-${label}`;
}

/** Khổ rộng trên mã AMIS dùng dấu `*` (`*1.22m`). Không có thì chèn trước mét dài cuối. */
export function applyCutWidthToAmis(base: string, widthM: number): string {
  const label = formatMetersLabel(widthM);
  if (!label) return base;
  if (/\*\s*\d[\d.,]*\s*m\b/iu.test(base)) {
    return base.replace(/\*\s*\d[\d.,]*\s*m\b/iu, `*${label}`);
  }
  const trail = base.match(/-\d[\d.,]*\s*m\s*$/iu);
  if (trail && trail.index != null) {
    return `${base.slice(0, trail.index)}*${label}${base.slice(trail.index)}`;
  }
  return `${base}*${label}`;
}

/** Bỏ mét cắt bị nối sau hậu tố tem khi mét đó đã đứng ngay trước "(Dán Tem". */
export function stripTrailingDuplicateCutAfterTem(productionDisplayName: string): string {
  let text = String(productionDisplayName || '').trim();
  for (let i = 0; i < 5; i += 1) {
    const match = text.match(/^(.*?)(?:\s*-\s*|\s+)(\d[\d.,]*)\s*m\s*$/iu);
    if (!match) break;
    const head = match[1].trim();
    const meter = match[2].replace(',', '.');
    const esc = meter.replace(/\./g, '[,.]');
    if (!new RegExp(`${esc}\\s*m\\s*\\(Dán Tem`, 'iu').test(head)) break;
    text = head;
  }
  return text;
}

/** Mã MV theo màu tem: Hồng→MVCC, Vàng→MVKH, Trắng→MVPY, Xanh→MVGL; lạ→MVCC. */
export function mvByMauTem(mauTem?: string | null): string {
  const value = String(mauTem || '')
    .trim()
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
  if (value === 'vang') return 'MVKH';
  if (value === 'trang') return 'MVPY';
  if (value === 'xanh') return 'MVGL';
  return 'MVCC';
}

/**
 * Chuẩn hóa ngày cắt thành token `(DD.MM.YYYY)` ở đuôi mã AMIS.
 * Nhận `2026-10-09`, `09/10/2026`, `09-10-2026`, `09.10.2026` hoặc Date object.
 * Trả về `(09.10.2026)` hoặc `''` nếu không hợp lệ.
 */
export function formatAmisDateToken(date?: string | Date | null): string {
  if (!date) return '';
  if (date instanceof Date) {
    if (isNaN(date.getTime())) return '';
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yyyy = String(date.getFullYear());
    return `(${dd}.${mm}.${yyyy})`;
  }
  const raw = String(date).trim();
  if (!raw) return '';
  // Đã có sẵn dạng (DD.MM.YYYY) hoặc DD.MM.YYYY / DD/MM/YYYY
  const wrapped = raw.match(/^\(?\s*(\d{1,2})[./-](\d{1,2})[./-](\d{4})\s*\)?$/);
  if (wrapped) {
    const dd = wrapped[1].padStart(2, '0');
    const mm = wrapped[2].padStart(2, '0');
    const yyyy = wrapped[3];
    return `(${dd}.${mm}.${yyyy})`;
  }
  // Dạng ISO YYYY-MM-DD
  const iso = raw.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
  if (iso) {
    const yyyy = iso[1];
    const mm = iso[2].padStart(2, '0');
    const dd = iso[3].padStart(2, '0');
    return `(${dd}.${mm}.${yyyy})`;
  }
  return '';
}

/**
 * Xóa token ngày `(DD.MM.YYYY)` ở đuôi mã AMIS để tránh nhân đôi khi sửa/cắt tiếp.
 */
export function stripAmisDateToken(code?: string | null): string {
  let text = String(code || '').trim();
  if (!text) return '';
  return text.replace(/\s*\(\s*\d{1,2}[./-]\d{1,2}[./-]\d{4}\s*\)\s*$/u, '').trim();
}

export interface MaAmisMoiInput {
  /** Mã chuẩn gốc (vd STD06-0.8li*1.22m, STS06-5.0kg-NP2). */
  baseMaAmis: string;
  nhomVthh?: string;
  /** Mét dài cắt (vd 3). Bỏ qua khi trùng mét đã có trong mã (Rỗng). */
  cutLengthM?: number | string | null;
  /** Khổ rộng hạ (m). Thay token `*1.22m`, không có thì chèn `*Nm`. */
  cutWidthM?: number | string | null;
  /** Độ li hạ thật (vd `8li`) — thay token li trong mã gốc. */
  doLi?: string | null;
  /** Định mức thực tế (vd `6.7`, `(đm 6.7 li)`) — thay token li trong mã (`6li` → `6.7li`). */
  doLiDm?: string | null;
  /** Màng (vd `ECO`, `STD`) — viết tắt nối `-ECO`, không ghi chữ "màng". */
  mang?: string | null;
  /** Hàng phế trong tên (vd `hàng chạy 100% phế`) — viết tắt `100PHE`, `NGPHE`, `NSOFF`, `100NS`, `TC`, `NP2`. */
  hangPhe?: string | null;
  /** Tem dán (vd `1.5li`) + màu tem + dán 2 đầu — thêm `- TEM1.5li-MVKH-2DAU`. `2DAU` = dán tem 2 đầu. */
  tem?: string | null;
  mauTem?: string | null;
  danTem2Dau?: boolean | null;
  /**
   * Tên sản xuất (hoặc tên ghép đã hạ khổ/dài). Cắt lẻ rút màu, ZEM, số sóng, kg
   * thành viết tắt rồi ghép vào mã để mã mang đủ thông tin của tên.
   */
  tenSanXuat?: string | null;
  /** Ngày cắt / ngày tạo đơn (vd `2026-10-09` hoặc `09/10/2026`), sẽ định dạng thành `(DD.MM.YYYY)` ở đuôi mã. */
  ngayCat?: string | Date | null;
}

/** Hàng phế trong tên → viết tắt trên mã. Không suy ngược từ token NP đã có trong mã gốc. */
export function abbreviateHangPhe(value: string | null | undefined): string {
  const text = String(value || '').trim();
  if (!text) return '';
  if (/GIÁ\s*RẺ/iu.test(text)) return 'NP2';
  if (/NS\s*Off/iu.test(text)) return 'NSOFF';
  if (/100%\s*NS/iu.test(text)) return '100NS';
  if (/nguyên\s*phế/iu.test(text)) return 'NGPHE';
  if (/100%\s*phế/iu.test(text)) return '100PHE';
  if (/tiêu\s*chuẩn/iu.test(text)) return 'TC';
  return '';
}

/** Nhãn tường minh trong tên: OFF/off hoặc NP2 → NP2; NP → NP. */
export function productionNameAmisGrade(value: string | null | undefined): string {
  const text = String(value || '');
  if (/\b(?:OFF|NP2)\b|GIÁ\s*RẺ/iu.test(text)) return 'NP2';
  return /\bNP\b/iu.test(text) ? 'NP' : '';
}

function applyProductionNameGrade(base: string, suffix: string, input: MaAmisMoiInput) {
  const nameGrade = productionNameAmisGrade(input.tenSanXuat) || productionNameAmisGrade(input.hangPhe);
  // NP trong tên không hạ cấp mã NP2 đã có; OFF luôn nâng NP thành NP2.
  const grade = nameGrade === 'NP' && /\bNP2\b/iu.test(`${base}${suffix}`) ? 'NP2' : nameGrade;
  if (!grade) return { base, suffix };
  // Mã cũ có thể đã chứa NP ở giữa. Bóc trước để OFF đổi thành NP2 và không nối lặp.
  const cleaned = base.replace(/(^|[\s-])(?:NP2?|OFF)(?=[\s-]|$)/giu, '$1')
    .replace(/-+/g, '-').replace(/^-+|-+$/g, '').trim();
  return { base: cleaned, suffix: `-${grade}` };
}

/** `(đm 6.7 li)` / `6,7` → `6.7li` để thay token li trong mã. Định mức kg không đổi token li. */
function doLiTokenFromDm(value: string): string {
  const normalized = normalizeDoLiDm(value, 'li');
  if (!normalized || /\bkg\b/iu.test(normalized)) return '';
  const number = extractDoLiDmNumber(normalized);
  return number ? normalizeDoLiToken(`${number}li`) : '';
}

function replaceLiToken(base: string, token: string): string {
  if (!token) return base;
  const liRe = /\d[\d.,]*\s*l?i\b/iu;
  if (liRe.test(base)) return base.replace(liRe, token);
  return `${base}-${token}`;
}

/**
 * Viết tắt phần chữ của tên sản xuất để nhét vào mã AMIS.
 * TRẮNG→TR, XANH→XA, ĐEN→DEN, VÀNG→VA, ĐỎ→DO, HỒNG→HO, XÁM→XM, TRÀ→TRA, XDT→XDT,
 * trắng sứ→TSU, `11 SÓNG`→`11s`, `8ZEM`→`8ZEM`, `5KG`→`5kg`.
 * Li, khổ, mét dài, màng, hàng phế do chỗ khác ghép — không rút ở đây.
 */
export function abbreviateProductionNameFacts(tenSanXuat: string | null | undefined): string[] {
  const text = String(tenSanXuat || '');
  if (!text.trim()) return [];
  const facts: string[] = [];
  const word = (token: string) => new RegExp(`(^|[^\\p{L}\\p{N}])${token}([^\\p{L}\\p{N}]|$)`, 'iu');
  const color: Array<[RegExp, string]> = [
    [word('trắng\\s*sứ'), 'TSU'],
    [word('trắng\\s*sữa'), 'TSUA'],
    [word('trắng\\s*xứ'), 'TSUA'],
    [word('trắng\\s*trong'), 'TTR'],
    [word('trắng'), 'TR'],
    [word('xanh\\s*lá\\s*cây'), 'XLC'],
    [word('xanh'), 'XA'],
    [word('đen'), 'DEN'],
    [word('vàng'), 'VA'],
    [word('đỏ'), 'DO'],
    [word('hồng'), 'HO'],
    [word('xám\\s*khói'), 'XKH'],
    [word('xám'), 'XM'],
    [word('trà'), 'TRA'],
    [word('XDT'), 'XDT']
  ];
  let colorHit: { index: number; code: string } | null = null;
  for (const [re, code] of color) {
    const match = text.match(re);
    if (!match || match.index == null) continue;
    if (!colorHit || match.index < colorHit.index) colorHit = { index: match.index, code };
  }
  if (colorHit) facts.push(colorHit.code);
  const song = text.match(/(\d+)\s*sóng/iu);
  if (song) facts.push(`${song[1]}s`);
  const zem = text.match(/(\d+)\s*zem/iu);
  if (zem) facts.push(`${zem[1]}ZEM`);
  const kgRe = /([\d.,]+)\s*kg\b/giu;
  let kgMatch: RegExpExecArray | null;
  const seenKg = new Set<string>();
  while ((kgMatch = kgRe.exec(text)) !== null) {
    const num = normalizeDecimalToken(kgMatch[1]);
    if (!num || seenKg.has(num)) continue;
    seenKg.add(num);
    facts.push(`${num}kg`);
  }
  return facts;
}

function factAlreadyInCode(base: string, fact: string): boolean {
  const song = fact.match(/^(\d+)s$/iu);
  if (song) return new RegExp(`(^|-)\\s*${song[1]}\\s*s\\b`, 'iu').test(base);
  const zem = fact.match(/^(\d+)ZEM$/iu);
  if (zem) return new RegExp(`(^|-)\\s*${zem[1]}\\s*zem\\b`, 'iu').test(base);
  const kg = fact.match(/^([\d.]+)kg$/iu);
  if (kg) {
    const target = Number(kg[1]);
    const re = /([\d.,]+)\s*kg\b/giu;
    let match: RegExpExecArray | null;
    while ((match = re.exec(base)) !== null) {
      const value = Number(match[1].replace(',', '.'));
      if (Number.isFinite(value) && Math.abs(value - target) < 1e-6) return true;
    }
    return false;
  }
  return new RegExp(`(^|-)${fact}(-|$)`, 'iu').test(base);
}

/** Chèn viết tắt của tên ngay sau mã dòng (`STD06`, `STS02`), bỏ token đã có trong mã. */
function insertProductionNameFacts(base: string, tenSanXuat: string | null | undefined): string {
  const facts = abbreviateProductionNameFacts(tenSanXuat).filter(fact => !factAlreadyInCode(base, fact));
  if (facts.length === 0) return base;
  const block = facts.join('-');
  const head = base.match(/^[A-Za-z]+\d+/);
  if (head) {
    const rest = base.slice(head[0].length).replace(/^-+/, '');
    return rest ? `${head[0]}-${block}-${rest}` : `${head[0]}-${block}`;
  }
  return `${block}-${base}`.replace(/-+/g, '-');
}

/** `1.5li` / `1,5` → `TEM1.5li`. */
function amisTemToken(tem: string): string {
  const compact = String(tem || '').replace(/\s+/g, '');
  if (!compact) return '';
  const match = compact.match(/^([\d.,]+)(?:li)?$/iu);
  if (!match) return `TEM${compact}`;
  return `TEM${match[1].replace(',', '.')}li`;
}

/**
 * Sinh Mã AMIS mới cho biến thể cắt lẻ / đơn miền nam từ mã chuẩn gốc.
 * Độ li ĐM thay token li trong mã (`STD06-6li` + đm 6.7 → `STD06-6.7li`), không thêm `DM…`.
 * Thứ tự còn lại: `BASE[*khổ rộng][-mét cắt][-NP/NP2][-100PHE][-màng][ - TEM..-MV..[-2DAU]]`.
 * `2DAU` = dán tem 2 đầu. `100PHE` = 100% phế.
 * Mã gốc giữ nguyên để truy vết qua `ma_amis_cu`.
 * Vd: `STD06-0.8li*1.22m` + cắt 3m + đm 0.75 + ECO + tem 1.2li Vàng 2 đầu
 * → `STD06-0.75li*1.22m-3m-ECO - TEM1.2li-MVKH-2DAU`.
 */
export function buildMaAmisMoi(input: MaAmisMoiInput): string {
  const raw = stripAmisDateToken(String(input.baseMaAmis || '').trim().replace(/\s+/g, ' '));
  if (!raw) return '';
  // Chuẩn hóa mã cũ: bỏ chữ "Giá rẻ" thừa (đã mã hóa bằng NP2), gộp cách quanh `-`.
  let base = raw
    .replace(/\s*-+\s*/g, '-')
    .replace(/\s+Giá\s+rẻ\s*$/iu, '')
    .replace(/\s+/g, ' ')
    .trim();
  // Chuẩn hóa hậu tố NP: `NP2`, `NP`, `NS` (data cũ có ` NS`, ` NP`, ` NP2`).
  const npMatch = base.match(/-?\s*(NP2|NP|NS)\s*$/iu);
  let npSuffix = '';
  if (npMatch) {
    npSuffix = `-${npMatch[1].toUpperCase()}`;
    base = base.slice(0, npMatch.index).trim().replace(/-+$/, '');
  }
  ({ base, suffix: npSuffix } = applyProductionNameGrade(base, npSuffix, input));

  const group = classifyProductPxGroup(input.nhomVthh || '');

  // Độ li ĐM thay token li (`6li` → `6.7li`). Không có đm thì mới dùng độ li hạ thật.
  // Giữ nguyên họ mã gốc (`STD08`, `STS06`). Không đổi thành DAC/SONG/RONG.
  const doLiNew = formatAmisDoLiToken(doLiTokenFromDm(input.doLiDm || '') || input.doLi || '');
  if (doLiNew) base = replaceLiToken(base, doLiNew);

  const width = Number(String(input.cutWidthM ?? '').replace(',', '.'));
  if (Number.isFinite(width) && width > 0) base = applyCutWidthToAmis(base, width);

  // Mét cắt: Rỗng thay mét dài đã có; Đặc/Sóng thêm `-Nm` (mã chuẩn không chứa mét).
  const cut = Number(String(input.cutLengthM ?? '').replace(',', '.'));
  if (Number.isFinite(cut) && cut > 0) {
    const label = formatMetersLabel(cut);
    if (group === 'rong' && /-\d[\d.,]*\s*m(\s*-\s*(NP2|NP|NS))?\s*$/iu.test(`${base}${npSuffix}`)) {
      base = base.replace(/-\d[\d.,]*\s*m\s*$/iu, `-${label}`);
    } else {
      base = `${base}-${label}`;
    }
  }

  const mang = String(input.mang || '').trim().toUpperCase().replace(/\s+/g, '');
  const phe = abbreviateHangPhe(input.hangPhe);
  const pheSuffix = phe && phe !== npSuffix.replace(/^-/, '') ? `-${phe}` : '';

  const temText = String(input.tem || '').trim();
  const mauText = String(input.mauTem || '').trim();
  const haiDau = Boolean(input.danTem2Dau);
  let temSuffix = '';
  if (temText || mauText || haiDau) {
    const mv = mauText ? mvByMauTem(mauText) : '';
    const temNorm = amisTemToken(temText);
    temSuffix = `- ${[temNorm, mv, haiDau ? '2DAU' : ''].filter(Boolean).join('-')}`;
  }

  const dateToken = formatAmisDateToken(input.ngayCat);
  const dateSuffix = dateToken ? ` ${dateToken}` : '';

  return ensureAmisIntegerLiDot0(
    `${base}${npSuffix}${pheSuffix}${mang ? `-${mang}` : ''}${temSuffix ? ` ${temSuffix}` : ''}${dateSuffix}`
      .replace(/\s+/g, ' ')
      .trim()
  );
}

/**
 * Mã biến thể cắt lẻ ĐỦ THÔNG TIN (mẫu: `STD06-0.75li*1.22m-TC-ECO-30m - TEM1.2li-MVKH-2DAU (09.10.2026)`):
 * `{gốc}-{TC|phế}-{MÀNG}-{dài}m`, mét dài luôn cuối (trước hậu tố tem).
 * `-TC-` cho hàng chuẩn (không phế); giữ `-NP-…` cho hàng phế.
 * Dùng cho đơn cắt lẻ kho và đơn miền nam. Giữ họ mã gốc (`STD08`, `STS06`), không đổi thành DAC/SONG/RONG.
 */
export function buildCutAmisCodeFull(input: MaAmisMoiInput & { ensureWidthM?: number | string | null }): string {
  const raw = stripAmisDateToken(String(input.baseMaAmis || '').trim().replace(/\s+/g, ' '));
  if (!raw) return '';
  let base = raw
    .replace(/\s*-+\s*/g, '-')
    .replace(/\s+Giá\s+rẻ\s*$/iu, '')
    .replace(/\s+/g, ' ')
    .trim();
  const npMatch = base.match(/-?\s*(NP2|NP|NS)\s*$/iu);
  let npSuffix = '';
  if (npMatch) {
    npSuffix = `-${npMatch[1].toUpperCase()}`;
    base = base.slice(0, npMatch.index).trim().replace(/-+$/, '');
  }
  ({ base, suffix: npSuffix } = applyProductionNameGrade(base, npSuffix, input));

  // Độ li ĐM thay token li; không có đm thì dùng độ li hạ thật.
  const doLiNew = formatAmisDoLiToken(doLiTokenFromDm(input.doLiDm || '') || input.doLi || '');
  if (doLiNew) base = replaceLiToken(base, doLiNew);

  const width = Number(String(input.cutWidthM ?? '').replace(',', '.'));
  if (Number.isFinite(width) && width > 0) base = applyCutWidthToAmis(base, width);
  base = insertProductionNameFacts(base, input.tenSanXuat);
  const nameMang = extractMang(input.tenSanXuat || '');
  const namePhe = extractHangPhe(input.tenSanXuat || '');
  // Bóc mét dài cuối (dạng `-Nm`, không đụng khổ `*Nm`) để ráp lại cuối cùng.
  let strippedLen: number | null = null;
  const trail = base.match(/-(\d[\d.,]*)\s*m\s*$/iu);
  if (trail) {
    strippedLen = Number(trail[1].replace(',', '.'));
    if (Number.isFinite(strippedLen)) base = base.slice(0, trail.index).replace(/-+$/, '');
    else strippedLen = null;
  }
  // Bảo đảm có khổ `*Nm` khi biết rộng (đủ thông tin).
  const ensureW = Number(String(input.ensureWidthM ?? '').replace(',', '.'));
  if (Number.isFinite(ensureW) && ensureW > 0 && !/\*\s*\d[\d.,]*\s*m\b/iu.test(base)) {
    base = `${base}*${formatMetersLabel(ensureW)}`;
  }

  const cut = Number(String(input.cutLengthM ?? '').replace(',', '.'));
  const len = Number.isFinite(cut) && cut > 0 ? cut : strippedLen;
  const lenPart = len != null && Number.isFinite(len) && len > 0 ? `-${formatMetersLabel(len)}` : '';

  const mang = String(input.mang || nameMang || '').trim().toUpperCase().replace(/\s+/g, '');
  const mangPart = mang && !new RegExp(`(^|-)${mang}(-|$)`, 'iu').test(base) ? `-${mang}` : '';
  const phe = abbreviateHangPhe(input.hangPhe || namePhe);
  const phePart = phe && phe !== npSuffix.replace(/^-/, '') ? `-${phe}` : '';
  // -TC- cho hàng chuẩn, trừ khi đã có TC/NP hoặc hàng phế.
  const midBlock =
    `${npSuffix}${phePart}` ||
    (/(^|-)TC(-|$)/iu.test(base) || /-(NP2|NP|NS)(-|$)/iu.test(base) ? '' : '-TC');

  const temText = String(input.tem || '').trim();
  const mauText = String(input.mauTem || '').trim();
  const haiDau = Boolean(input.danTem2Dau);
  let temSuffix = '';
  if (temText || mauText || haiDau) {
    const mv = mauText ? mvByMauTem(mauText) : '';
    const temNorm = amisTemToken(temText);
    temSuffix = `- ${[temNorm, mv, haiDau ? '2DAU' : ''].filter(Boolean).join('-')}`;
  }
  // Cắt tiếp mã đã có hậu tố tem giống hệt thì không nối lặp.
  const flat = (s: string) => String(s || '').replace(/[\s-]+/g, '').toLocaleLowerCase('vi');
  if (temSuffix && flat(base).endsWith(flat(temSuffix))) temSuffix = '';

  const dateToken = formatAmisDateToken(input.ngayCat);
  const dateSuffix = dateToken ? ` ${dateToken}` : '';

  return ensureAmisIntegerLiDot0(
    `${base}${midBlock}${mangPart}${lenPart}${temSuffix ? ` ${temSuffix}` : ''}${dateSuffix}`
      .replace(/\s+/g, ' ')
      .trim()
  );
}

/**
 * Mã AMIS khi tạo sản phẩm mới từ đơn miền nam.
 * Giữ họ mã (`STD05`, `ECR06`, `STS02`) và hậu tố `NP`/`NP2`/`NS`.
 * - Đặc: độ li = tem (`2.5li`), khổ rộng = ô khổ (`*1.52m`). Không thêm mét dài.
 * - Rỗng: giữ độ li của mã, khổ rộng = ô khổ (`*1.22m`), mét dài = ô m dài (`-6m`).
 * - Sóng: giữ độ li của mã. Không thêm khổ, mét dài, không đổi độ li theo tem.
 * Độ li số nguyên dưới 10 luôn ghi `.0` trên mã mới (`4li` → `4.0li`) khi mã được sửa.
 * Hàng ZEM và nhóm khác chưa có công thức: trả mã gốc, không sửa token.
 */
export function buildSouthOrderProductAmis(input: {
  baseMaAmis: string;
  nhomVthh?: string | null;
  tenSanXuat?: string | null;
  /** Ô dán tem (`2.5li`). Chỉ nhóm Đặc thay token độ li. Sóng và Rỗng giữ độ li của mã. */
  tem?: string | null;
  cutWidthM?: number | string | null;
  cutLengthM?: number | string | null;
}): string {
  const raw = stripAmisDateToken(String(input.baseMaAmis || '').trim().replace(/\s+/g, ' '))
    .replace(/\s*-+\s*/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  if (!raw) return '';
  const group = classifyProductPxGroup(input.nhomVthh || '');
  if (hasZemInName(raw, input.tenSanXuat) || (group !== 'dac' && group !== 'rong' && group !== 'song')) {
    return raw;
  }

  const npMatch = raw.match(/-?(NP2|NP|NS)\s*$/iu);
  let npSuffix = '';
  let base = raw;
  if (npMatch && npMatch.index != null) {
    npSuffix = `-${npMatch[1].toUpperCase()}`;
    base = raw.slice(0, npMatch.index).trim().replace(/-+$/, '');
  }

  const temToken = group === 'dac' ? formatAmisDoLiToken(String(input.tem || '')) : '';
  if (temToken) base = replaceLiToken(base, temToken);

  const width = Number(String(input.cutWidthM ?? '').replace(/m\s*$/iu, '').replace(',', '.'));
  const length = Number(String(input.cutLengthM ?? '').replace(/m\s*$/iu, '').replace(',', '.'));
  if (group === 'dac' && Number.isFinite(width) && width > 0) {
    base = applyCutWidthToAmis(base, width);
  }
  if (group === 'rong' && Number.isFinite(length) && length > 0) {
    const label = formatMetersLabel(length);
    base = /-\d[\d.,]*\s*m\s*$/iu.test(base)
      ? base.replace(/-\d[\d.,]*\s*m\s*$/iu, `-${label}`)
      : `${base}-${label}`;
  }
  // Rỗng: khổ `*Nm` đứng trước mét dài (`ECR06-4.0li*1.22m-6m`).
  if (group === 'rong' && Number.isFinite(width) && width > 0) {
    base = applyCutWidthToAmis(base, width);
  }

  return ensureAmisIntegerLiDot0(`${base}${npSuffix}`.replace(/-+/g, '-').replace(/-\*/g, '*'));
}

function isKnownLengthMeter(value: number): boolean {
  return (KNOWN_LENGTH_METERS as readonly number[]).some(item => Math.abs(item - value) < 1e-9);
}

/** Rỗng không viết `li x khổ x dài`: sửa token li đầu và mét cuối (`- 2.1m - 5.8m` hoặc chỉ `- 5.8m`). */
function rewriteRongDashProductName(
  name: string,
  liDisplay: (matched: string) => string,
  widthLabel: string,
  lengthLabel: string
): string {
  let next = name;
  const liMatch = next.match(/([\d.,]+)\s*l?i\b/iu);
  if (liMatch && liMatch.index != null) {
    next = `${next.slice(0, liMatch.index)}${liDisplay(liMatch[0])}${next.slice(liMatch.index + liMatch[0].length)}`;
  }
  const meters = [...next.matchAll(/([\d.,]+)\s*m\b/giu)];
  if (!meters.length) return next;
  const last = meters[meters.length - 1];
  if (last.index == null) return next;
  const lastNum = Number(normalizeDecimalToken(last[1]));
  if (meters.length >= 2 && (widthLabel || lengthLabel)) {
    const prev = meters[meters.length - 2];
    if (prev.index == null) return next;
    const nextWidth = widthLabel || `${normalizeDecimalToken(prev[1])}m`;
    const nextLength = lengthLabel || `${normalizeDecimalToken(last[1])}m`;
    return `${next.slice(0, prev.index)}${nextWidth}${next.slice(prev.index + prev[0].length, last.index)}${nextLength}${next.slice(last.index + last[0].length)}`;
  }
  if (isKnownLengthMeter(lastNum) && widthLabel) {
    const length = lengthLabel || formatMetersLabel(lastNum);
    return `${next.slice(0, last.index)}${widthLabel} x ${length}${next.slice(last.index + last[0].length)}`;
  }
  if (lengthLabel) {
    return `${next.slice(0, last.index)}${lengthLabel}${next.slice(last.index + last[0].length)}`;
  }
  return next;
}

/**
 * Đổi độ li / khổ / mét dài trong **tên sản phẩm** (ten_sp) khi tạo biến thể từ đơn.
 * - Đặc: `3.5li x 1.22m` hoặc `10i khổ 1.52m` (độ li + khổ rộng).
 * - Rỗng: `4.5li x 2.1m x 5.8m`, hoặc chỉ `5li x 5.8m` (thiếu khổ), hoặc `4.5li - 2.1m - 5.8m`.
 */
export function rewriteOrderVariantProductName(input: {
  name: string;
  group?: string | null;
  doLi?: string | null;
  widthM?: string | number | null;
  lengthM?: string | number | null;
}): string {
  const name = String(input.name || '').trim();
  if (!name) return '';
  const group = classifyProductPxGroup(input.group || '');
  const liToken = normalizeDoLiToken(String(input.doLi || '')) || formatAmisDoLiToken(String(input.doLi || ''));
  const widthN = Number(String(input.widthM ?? '').replace(/m\s*$/iu, '').replace(',', '.'));
  const lengthN = Number(String(input.lengthM ?? '').replace(/m\s*$/iu, '').replace(',', '.'));
  const widthLabel = Number.isFinite(widthN) && widthN > 0 ? formatMetersLabel(widthN) : '';
  const lengthLabel = Number.isFinite(lengthN) && lengthN > 0 ? formatMetersLabel(lengthN) : '';

  const liDisplay = (matched: string) => {
    if (!liToken) return matched;
    const number = liToken.replace(/li$/iu, '');
    const usedBareI = /(?<!l)i\b/iu.test(matched) && !/li\b/iu.test(matched);
    return usedBareI ? `${number}i` : `${number}li`;
  };

  if (group === 'rong') {
    const triple = /([\d.,]+)\s*l?i\s*x\s*([\d.,]+\s*m)\s*x\s*([\d.,]+\s*m)/iu;
    if (triple.test(name)) {
      return name.replace(triple, (full, _li, widthPart, lengthPart) => {
        const li = liDisplay(full);
        const width = widthLabel || String(widthPart).replace(/\s+/g, '');
        const length = lengthLabel || String(lengthPart).replace(/\s+/g, '');
        return `${li} x ${width} x ${length}`;
      });
    }
    // `5li x 5.8m`: mét là mét dài (thiếu khổ) khi nằm trong danh sách mét dài thường gặp.
    const pair = /([\d.,]+)\s*l?i\s*x\s*([\d.,]+)\s*m\b/iu;
    const pairMatch = name.match(pair);
    if (pairMatch) {
      const meter = Number(normalizeDecimalToken(pairMatch[2]));
      const meterIsLength = (KNOWN_LENGTH_METERS as readonly number[]).some(value => Math.abs(value - meter) < 1e-9);
      const li = liDisplay(pairMatch[0]);
      const written = meterIsLength
        ? (widthLabel
          ? `${li} x ${widthLabel} x ${lengthLabel || formatMetersLabel(meter)}`
          : `${li} x ${lengthLabel || formatMetersLabel(meter)}`)
        : (lengthLabel
          ? `${li} x ${widthLabel || formatMetersLabel(meter)} x ${lengthLabel}`
          : `${li} x ${widthLabel || formatMetersLabel(meter)}`);
      return name.replace(pair, written);
    }
    return rewriteRongDashProductName(name, liDisplay, widthLabel, lengthLabel);
  }

  if (group === 'dac') {
    const withKho = name.replace(
      /([\d.,]+)\s*l?i\s+khổ\s+([\d.,]+\s*m)/iu,
      (full, _li, widthPart) => {
        const li = liDisplay(full);
        const width = widthLabel || String(widthPart).replace(/\s+/g, '');
        return `${li} khổ ${width}`;
      }
    );
    if (withKho !== name) return withKho;
    return name.replace(
      /([\d.,]+)\s*l?i\s*x\s*([\d.,]+\s*m)/iu,
      (full, _li, widthPart) => {
        const li = liDisplay(full);
        const width = widthLabel || String(widthPart).replace(/\s+/g, '');
        return `${li} x ${width}`;
      }
    );
  }

  return name;
}

/** Khổ rộng ghi trong mã AMIS (`*2.1m`). Không có thì null (không kiểm tra được). */
export function extractAmisWidthM(maAmis?: string | null): number | null {
  const match = String(maAmis || '').match(/\*\s*(\d+(?:[.,]\d+)?)\s*m\b/iu);
  if (!match) return null;
  const value = Number(match[1].replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** Mét dài thường gặp (phân biệt với khổ khi đối chiếu mã-vs-tên). */
export const KNOWN_LENGTH_METERS = [5.8, 6, 8, 9, 11.7, 12, 15, 20, 30] as const;

function isKnownLengthMeters(n: number): boolean {
  return (KNOWN_LENGTH_METERS as readonly number[]).some(v => Math.abs(v - n) < 1e-9);
}

/** Mọi token mét trong tên (`Nm`, N < 10 để loại mét dài 30m...; 8m/9m giữ lại để đối chiếu). */
function meterTokensUnder10(text: string): number[] {
  const values: number[] = [];
  const tokenRe = /(\d+(?:[.,]\d+)?)\s*m\b/giu;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(text)) !== null) {
    const prev = match.index > 0 ? text[match.index - 1] : '';
    if (prev && /[\d.,]/.test(prev)) continue;
    const value = Number(match[1].replace(',', '.'));
    if (!Number.isFinite(value) || value <= 0 || value >= 10) continue;
    // Mét dài (5.8m/6m cuộn rỗng, 8m/9m tấm đặc...) không phải khổ → bỏ qua.
    if (isKnownLengthMeters(value)) continue;
    values.push(value);
  }
  return values;
}

/**
 * Phát hiện dòng lai: mã AMIS có khổ `*Wm` nhưng Tên sản xuất không chứa khổ đó.
 * (vd mã `STD08-2li*2.1m` đi với tên `... - 30m - 1.22m - ECO` — tên sót của variant cũ).
 * Trả về khổ mã + khổ tìm thấy trong tên khi lệch; `null` khi không kết luận được
 * (mã không ghi khổ, tên không có token mét, hoặc tên đã chứa đúng khổ).
 */
export function detectOrderLineWidthMismatch(
  maAmis?: string | null,
  tenSanXuat?: string | null
): { codeWidthM: number; nameWidthsM: number[] } | null {
  const codeWidth = extractAmisWidthM(maAmis);
  if (codeWidth === null) return null;
  const text = String(tenSanXuat || '').trim();
  if (!text) return null;
  const nameWidths = meterTokensUnder10(text);
  if (nameWidths.length === 0) return null;
  if (nameWidths.some(value => Math.abs(value - codeWidth) < 1e-9)) return null;
  return { codeWidthM: codeWidth, nameWidthsM: nameWidths };
}
