/** Khổ / m dài của SP trên phiếu trộn định mức — để xếp và so sánh mỗi SP một dòng. */
export type NormProductSize = { width: number | null; length: number | null };

type NormProductSizeSource = {
  code?: string;
  /** Tên sản xuất, vd `Tấm nhựa đặc XDT-8li (đm 7.7 li)-1.82m-8m-ECO`. */
  productionName?: string;
  /** Khổ rộng trên danh mục (m). */
  catalogWidth?: number | null;
  /** Quy cách m dài trên dòng lệnh SX. */
  orderLength?: number | null;
};

const toNumber = (raw: string) => Number(raw.replace(',', '.'));
const positive = (value?: number | null) => (value != null && Number.isFinite(value) && value > 0 ? value : null);

/**
 * Nhựa đặc ghi `…-khổ-m dài-…`; nhựa rỗng / sóng chỉ ghi m dài.
 * Bỏ phần trong ngoặc vì `(đm 5.2 kg/6m)` là định mức, không phải kích thước.
 */
export function resolveNormProductSize(source: NormProductSizeSource): NormProductSize {
  const segments = String(source.productionName ?? '')
    .replace(/\([^)]*\)/g, ' ')
    .split('-')
    .map(part => part.trim().match(/^(\d+(?:[.,]\d+)?)\s*m(?![\p{L}\d])/iu)?.[1])
    .filter((part): part is string => Boolean(part))
    .map(toNumber);
  const codeMatch = String(source.code ?? '').match(/\*\s*(\d+(?:[.,]\d+)?)\s*m(?![\p{L}\d])/iu);
  const codeWidth = codeMatch ? toNumber(codeMatch[1]) : null;
  const onlyWidth = segments.length === 1 && segments[0] === codeWidth;
  const nameWidth = segments.length >= 2 || onlyWidth ? segments[0] : null;
  const nameLength = segments.length >= 2 ? segments[1] : onlyWidth ? null : segments[0] ?? null;
  return {
    width: positive(nameWidth) ?? positive(codeWidth) ?? positive(source.catalogWidth),
    length: positive(source.orderLength) ?? positive(nameLength)
  };
}

/** Khổ tăng dần, rồi m dài tăng dần; thiếu kích thước thì xếp cuối. */
export function compareNormProductSize(a: NormProductSize, b: NormProductSize) {
  const compare = (x: number | null, y: number | null) =>
    x === y ? 0 : x === null ? 1 : y === null ? -1 : x - y;
  return compare(a.width, b.width) || compare(a.length, b.length);
}
