/**
 * Chuẩn hóa + so khớp tìm kiếm cho tên/mã sản phẩm (và mọi ô tìm dùng SearchableSelect).
 *
 * Mục tiêu: gõ `2.5`, `2,5`, `2.50`, `2,5li`, `2.5 ly`, `li 2.5`, `2.5mm`, `250cm`… đều tìm ra
 * cùng sản phẩm `2,5li` / `2.5m`, nhưng KHÔNG trả nhầm `12.5`, `2.55`, `25`.
 *
 * Quy tắc (xem tests/unit/searchNormalize.test.ts):
 *  1. Fold: NFKC (full-width, ², nbsp…), bỏ dấu tiếng Việt, đ→d, hoa→thường, `×`→`x`, mọi gạch ngang → `-`.
 *  2. Số thập phân: `,` hoặc `.` kẹp giữa hai chữ số là dấu thập phân; `2.50` = `2.5`.
 *  3. Số + đơn vị tách nhau/dính nhau/đảo thứ tự đều như nhau: `2.5li`, `2.5 li`, `li 2.5`.
 *     Đơn vị: li = ly = lí = mm = i (độ dày); m = mét; cm → m (÷100); m2; kg; g; zem.
 *     `2m4` = 2.4m, `1m22` = 1.22m (trừ `…m2` = m²).
 *  4. Token số so SÁNH THEO GIÁ TRỊ trên các số có trong chuỗi (không so chuỗi con) →
 *     `2` không khớp `12.5`; có đơn vị thì đơn vị phải cùng loại (`2.5li` ≠ `2.5m`); không đơn vị thì khớp mọi đơn vị.
 *     Số nguyên ≥ 3 chữ số còn được so chuỗi con trong từ dạng mã (`STD0123`) để tìm theo mã.
 *  5. Token chữ/mã (`xanh`, `std01`): chuỗi con trên văn bản đã fold. Truy vấn dạng mã có ≥ 2 chữ cái
 *     (`std-01`, `std 01`) còn được thử khớp dạng liền (bỏ ký tự phân cách).
 *  6. Gần đúng (`fuzzy`, chỉ dùng khi chế độ chặt không ra kết quả nào): token chữ ≥ 5 ký tự được sai 1 ký tự
 *     (thiếu/thừa/sai/đảo). Token số vẫn phải khớp chính xác.
 */

const DIACRITICS = /[̀-ͯ]/g;
const SPACE_LIKE = /[   -​  　﻿]/g;
const DASH_LIKE = /[‐-―−­]/g;

/** Fold cơ bản: không đụng tới cấu trúc số. */
export function foldSearchText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(SPACE_LIKE, ' ')
    .replace(DASH_LIKE, '-')
    .replace(/×/g, 'x')
    .toLowerCase()
    .normalize('NFD')
    .replace(DIACRITICS, '')
    .replace(/đ/g, 'd');
}

type UnitClass = 'li' | 'm' | 'm2' | 'kg' | 'g' | 'zem';

const UNIT_ALIASES: Record<string, { unit: UnitClass; scale?: number }> = {
  li: { unit: 'li' },
  ly: { unit: 'li' },
  lyi: { unit: 'li' },
  i: { unit: 'li' },
  mm: { unit: 'li' },
  m: { unit: 'm' },
  met: { unit: 'm' },
  cm: { unit: 'm', scale: 0.01 },
  m2: { unit: 'm2' },
  kg: { unit: 'kg' },
  kgs: { unit: 'kg' },
  g: { unit: 'g' },
  zem: { unit: 'zem' }
};

/** Đơn vị được phép đứng TRƯỚC số (`li 2.5`, `kg 4.8`). Bỏ `m`, `g`, `i` vì quá mơ hồ. */
const LEADING_UNITS = new Set(['li', 'ly', 'mm', 'cm', 'kg', 'zem']);
/** Đơn vị rời đứng SAU số rời (`2.5 mm`, `122 cm`, `2 m`). */
const TRAILING_UNITS = new Set(['li', 'ly', 'mm', 'cm', 'kg', 'zem', 'm', 'm2']);

const UNIT_PATTERN = 'm2|mm|cm|kgs|kg|lyi|ly|li|zem|met|m|g|i';

function formatNumberKey(value: number): string {
  return String(Number(value.toFixed(6)));
}

/** `2,5`/`2.50` → `2.5`; `2m4` → `2.4m`. Chạy trên chuỗi đã fold. */
function canonicalizeNumbers(folded: string): string {
  return folded
    .replace(/(\d)[,.](?=\d)/g, '$1.')
    .replace(/(?<![a-z0-9.])(\d+)m(\d{1,2})(?![a-z0-9])/g, (all, whole: string, frac: string) =>
      frac === '2' ? all : `${whole}.${frac}m`
    )
    .replace(/(?<![a-z0-9.])(\d+\.\d*?)0+(?![\d.])/g, (_all, head: string) => (head.endsWith('.') ? head.slice(0, -1) : head));
}

export interface SearchIndex {
  /** Văn bản đã fold + chuẩn hóa số. */
  text: string;
  /** `text` bỏ mọi ký tự không phải chữ/số. */
  compact: string;
  /** `giá trị` và `giá trị|đơn vị` của mọi số xuất hiện (không nằm trong từ dạng mã). */
  nums: Set<string>;
  /** Từ chữ/số thuần (tách theo ký tự phân cách). */
  words: string[];
}

export function buildSearchIndex(value: unknown): SearchIndex {
  const text = canonicalizeNumbers(foldSearchText(value));
  const nums = new Set<string>();
  const numRe = new RegExp(`(?<![a-z0-9.])(\\d+(?:\\.\\d+)?)\\s?(?:(${UNIT_PATTERN})(?![a-z]))?`, 'g');
  let match: RegExpExecArray | null;
  while ((match = numRe.exec(text))) {
    let amount = Number(match[1]);
    const alias = match[2] ? UNIT_ALIASES[match[2]] : undefined;
    if (alias?.scale) amount *= alias.scale;
    const key = formatNumberKey(amount);
    nums.add(key);
    if (alias) nums.add(`${key}|${alias.unit}`);
  }
  return {
    text,
    compact: text.replace(/[^a-z0-9]+/g, ''),
    nums,
    words: text.split(/[^a-z0-9]+/).filter(Boolean)
  };
}

type QueryToken =
  | { kind: 'num'; key: string; unit?: UnitClass; integerDigits: string | null; codeDigits: string | null }
  | { kind: 'text'; value: string; letters: boolean };

export interface SearchQuery {
  tokens: QueryToken[];
  /** Truy vấn liền (chỉ khi dạng mã: ≥ 2 chữ cái, ≥ 4 ký tự). */
  compact: string | null;
}

function numToken(amountText: string, unitText: string): QueryToken | null {
  const alias = unitText ? UNIT_ALIASES[unitText] : undefined;
  if (unitText && !alias) return null;
  let amount = Number(amountText);
  if (!Number.isFinite(amount)) return null;
  if (alias?.scale) amount *= alias.scale;
  return {
    kind: 'num',
    key: formatNumberKey(amount),
    unit: alias?.unit,
    integerDigits: /^[1-9]\d{2,}$/.test(amountText) && !alias ? amountText : null,
    // `01`, `02`: số có 0 đứng đầu là phần mã (STD01), không phải số đo `1`, `2`.
    codeDigits: /^0\d+$/.test(amountText) && !alias ? amountText : null
  };
}

export function parseSearchQuery(raw: unknown): SearchQuery {
  const folded = canonicalizeNumbers(foldSearchText(raw))
    // `1.22 x 30`, `1.22x30` → hai số riêng
    .replace(/(?<=\d)\s*x\s*(?=\d)/g, ' ');
  const parts = folded
    .split(/[^a-z0-9.]+/)
    .map(part => part.replace(/^\.+|\.+$/g, ''))
    .filter(Boolean);

  const tokens: QueryToken[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    // số rời + đơn vị rời: `2.5 mm`, `122 cm`
    if (/^\d+(?:\.\d+)?$/.test(part) && i + 1 < parts.length && TRAILING_UNITS.has(parts[i + 1])) {
      const t = numToken(part, parts[i + 1]);
      if (t) {
        tokens.push(t);
        i += 1;
        continue;
      }
    }
    let m = part.match(/^(\d+(?:\.\d+)?)([a-z0-9]*)$/);
    if (m && (m[2] === '' || UNIT_ALIASES[m[2]])) {
      const t = numToken(m[1], m[2]);
      if (t) {
        tokens.push(t);
        continue;
      }
    }
    // đơn vị đứng trước số: `li2.5`
    m = part.match(/^([a-z]+)(\d+(?:\.\d+)?)$/);
    if (m && LEADING_UNITS.has(m[1])) {
      const t = numToken(m[2], m[1]);
      if (t) {
        tokens.push(t);
        continue;
      }
    }
    // đơn vị rời đứng trước số rời: `li 2.5`
    if (LEADING_UNITS.has(part) && i + 1 < parts.length && /^\d+(?:\.\d+)?$/.test(parts[i + 1])) {
      const t = numToken(parts[i + 1], part);
      if (t) {
        tokens.push(t);
        i += 1;
        continue;
      }
    }
    tokens.push({ kind: 'text', value: part, letters: /^[a-z]+$/.test(part) });
  }

  const compact = folded.replace(/[^a-z0-9]+/g, '');
  const letterCount = (compact.match(/[a-z]/g) || []).length;
  return { tokens, compact: letterCount >= 2 && compact.length >= 4 ? compact : null };
}

/** Khoảng cách chỉnh sửa ≤ 1 (thêm/bớt/sai 1 ký tự hoặc đảo 2 ký tự liền nhau). */
export function withinOneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i += 1;
  if (la === lb) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true;
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  }
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

export type SearchMatchMode = 'strict' | 'fuzzy';

function matchToken(index: SearchIndex, token: QueryToken, mode: SearchMatchMode): boolean {
  if (token.kind === 'num') {
    const codeDigits = token.codeDigits;
    if (codeDigits !== null) return index.words.some(word => word.includes(codeDigits));
    if (index.nums.has(token.unit ? `${token.key}|${token.unit}` : token.key)) return true;
    // Mã số dài (≥ 3 chữ số) tìm theo chuỗi con trong từ dạng mã: `0123` ↔ `STD0123`.
    return token.integerDigits !== null && index.words.some(word => word.includes(token.integerDigits as string));
  }
  if (index.text.includes(token.value)) return true;
  if (mode === 'fuzzy' && token.letters && token.value.length >= 5) {
    return index.words.some(
      word => Math.abs(word.length - token.value.length) <= 1 && withinOneEdit(word, token.value)
    );
  }
  return false;
}

export function matchSearchIndex(index: SearchIndex, query: SearchQuery, mode: SearchMatchMode = 'strict'): boolean {
  if (query.tokens.length === 0) return true;
  if (query.tokens.every(token => matchToken(index, token, mode))) return true;
  return query.compact !== null && index.compact.includes(query.compact);
}

/** Tiện ích một lần (test / chỗ không cần dựng index sẵn). */
export function matchesSearch(haystack: unknown, query: unknown, mode: SearchMatchMode = 'strict'): boolean {
  return matchSearchIndex(buildSearchIndex(haystack), parseSearchQuery(query), mode);
}

/** Dấu phẩy kẹp giữa hai chữ số (`2,5`) là số thập phân, không phải ngăn cách từ khóa. */
export function splitCommaSearchTerms(raw: unknown): string[] {
  const text = String(raw ?? '');
  const terms: string[] = [];
  let current = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if ((ch === ',' || ch === '，') && !(/\d/.test(text[i - 1] ?? '') && /\d/.test(text[i + 1] ?? ''))) {
      terms.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  terms.push(current);
  return terms.map(term => term.trim()).filter(Boolean);
}
