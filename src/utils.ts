import { ProductionReport, ComputedReportMetrics, STANDARD_PRODUCTS } from './types';

export function sumArray(arr: number[] | undefined): number {
  if (!arr) return 0;
  return arr.reduce((sum, val) => sum + (Number(val) || 0), 0);
}

export function computeReportMetrics(report: Omit<ProductionReport, 'id' | 'createdAt'>): ComputedReportMetrics {
  const { productEntry, materials } = report;
  
  // Total of each material
  const totalVirginPlastic = sumArray(materials.virginPlastic);
  const totalRecycledPlastic = sumArray(materials.recycledPlastic);
  const totalPlastic = totalVirginPlastic + totalRecycledPlastic;
  
  const totalBrightener = sumArray(materials.brightenerPowder);
  const totalDispersionOil = sumArray(materials.dispersionOil);
  const totalOtherAdditives = sumArray(materials.otherAdditives);
  
  // Total raw materials mixed
  const totalMaterials = totalPlastic + totalBrightener + totalDispersionOil + totalOtherAdditives;
  
  // Mixing proportion based on total plastic
  const divisor = totalPlastic || 1;
  const virginPercent = (totalVirginPlastic / divisor) * 100;
  const recycledPercent = (totalRecycledPlastic / divisor) * 100;
  
  // Product details
  const matchingProduct = STANDARD_PRODUCTS.find(p => p.code === productEntry.productCode);
  const normWeight = matchingProduct ? matchingProduct.normWeight : 0;
  const expectedProductWeight = Number(productEntry.rolls || 0) * normWeight;
  const actualProductWeight = Number(productEntry.actualWeight || 0);
  
  // Variance = Plastic used - Finished product weight
  // A negative variance means we got more product weight than plastic used (unexpected, usually reporting error or dynamic moisture/filler)
  // A positive variance means plastic lost/wasted during extrusion
  const varianceWeight = totalPlastic - actualProductWeight;
  const variancePercent = totalPlastic > 0 ? (varianceWeight / totalPlastic) * 100 : 0;
  
  // Determine warning status based on threshold limits:
  // e.g., standard variance should be between 0% and +3.5% (normal melt loss, trimming loss).
  // If variance is negative, or greater than 5%, it flags a warning.
  // Over 8% or negative below -2% triggers error alert.
  let status: 'optimal' | 'warning' | 'error' = 'optimal';
  let statusMessage = 'Chỉ số bình thường';
  
  if (totalPlastic === 0 || actualProductWeight === 0) {
    status = 'warning';
    statusMessage = 'Chưa đầy đủ dữ liệu tính toán';
  } else if (variancePercent < -2 || variancePercent > 8) {
    status = 'error';
    statusMessage = variancePercent < 0 
      ? `Lỗi hao hụt âm (${formatNumber(variancePercent, 1)}%): Thành phẩm lớn hơn lượng hạt nhựa nạp vào`
      : `Lao hụt quá cao (${formatNumber(variancePercent, 1)}%): Khách hàng hoặc kỹ thuật cần kiểm tra máy`;
  } else if (variancePercent < 0 || variancePercent > 3.5) {
    status = 'warning';
    statusMessage = variancePercent < 0 
      ? `Hao hụt âm nhẹ (${formatNumber(variancePercent, 1)}%): Kiểm tra hiệu chuẩn cân`
      : `Hao hụt hơi cao (${formatNumber(variancePercent, 1)}%): Kiểm tra phế phẩm biên`;
  }
  
  return {
    totalVirginPlastic,
    totalRecycledPlastic,
    totalPlastic,
    virginPercent,
    recycledPercent,
    totalBrightener,
    totalDispersionOil,
    totalOtherAdditives,
    totalMaterials,
    expectedProductWeight,
    actualProductWeight,
    varianceWeight,
    variancePercent,
    status,
    statusMessage
  };
}

/** Chuẩn hiển thị số: phần nghìn `,`, thập phân `.` (VD: 1,234.5). */
export function formatNumber(val: number, fractionDigits: number = 1): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: fractionDigits
  }).format(val);
}

/** Tiền VND: phần nghìn `,` (VD: 1,250,000). Lẻ dùng `.` (VD: 1,250.5). */
export function formatMoney(val: number, fractionDigits: number = 0): string {
  if (!Number.isFinite(val)) return '0';
  const rounded = Math.round(val * 10 ** fractionDigits) / 10 ** fractionDigits;
  const [intPart, decPart = ''] = Math.abs(rounded).toFixed(fractionDigits).split('.');
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const sign = rounded < 0 ? '-' : '';
  if (fractionDigits > 0) {
    const trimmedDec = decPart.replace(/0+$/, '');
    return trimmedDec ? `${sign}${withCommas}.${trimmedDec}` : `${sign}${withCommas}`;
  }
  return `${sign}${withCommas}`;
}

/** Tiền hiển thị theo chuẩn dấu phẩy/dấu chấm mà không làm tròn phần lẻ đang lưu. */
export function formatMoneyExact(val: number): string {
  if (!Number.isFinite(val)) return '0';
  const text = String(val);
  const decimal = text.includes('e') ? text.toLowerCase().split('e')[0].split('.')[1] : text.split('.')[1];
  return formatMoney(val, Math.min(20, decimal?.length || 0));
}

/**
 * Số lượng tồn/phiếu: phần nghìn `,`, thập phân `.`, làm tròn 2 số,
 * luôn hiện đủ 2 số sau `.` (VD: 1,234.50 / 22.58 / 0.00).
 */
export function formatQty(val: number): string {
  if (!Number.isFinite(val)) return '0.00';
  const rounded = Math.round(val * 100) / 100;
  const [intPart, decPart = ''] = Math.abs(rounded).toFixed(2).split('.');
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${rounded < 0 ? '-' : ''}${withCommas}.${decPart}`;
}

/**
 * Đọc số theo quy ước hiện tại: dấu chấm luôn là thập phân, dấu phẩy là hàng nghìn.
 * Ví dụ: 6.125 -> 6.125, 6,125 -> 6125, 1,250.5 -> 1250.5.
 * Giữ tương thích số nguyên cũ có nhiều nhóm chấm (1.250.000 -> 1250000),
 * nhưng một nhóm chấm duy nhất không bao giờ bị hiểu thành hàng nghìn.
 */
export function parseLocalizedNumber(value: unknown): number {
  const text = String(value ?? '').trim().replace(/\s/g, '');
  if (!text) return NaN;
  const lastDot = text.lastIndexOf('.');
  const lastComma = text.lastIndexOf(',');
  let normalized = text;
  if (lastDot >= 0 && lastComma >= 0) {
    // Dấu chấm là thập phân; mọi dấu phẩy đều là phân nhóm hàng nghìn.
    normalized = text.replace(/,/g, '');
  } else if (lastComma >= 0) {
    // Dấu phẩy chỉ dùng phân nhóm hàng nghìn, không dùng làm dấu thập phân.
    normalized = text.replace(/,/g, '');
  } else if ((text.match(/\./g) || []).length > 1 && /^-?\d{1,3}(\.\d{3})+$/.test(text)) {
    // Tương thích số nguyên cũ kiểu 1.250.000; 6.125 vẫn là số thập phân.
    normalized = text.replace(/\./g, '');
  }
  return Number(normalized);
}

/**
 * Đọc số người dùng gõ vào ô nhập. Chuẩn hệ thống: phẩy hàng nghìn, chấm thập phân.
 * Phẩy không đúng nhóm 3 số ("1,5") và kiểu cũ "1.234,5" vẫn hiểu là thập phân để không nhân nhầm lên 10 lần.
 */
export function parseInputNumber(value: unknown): number {
  const text = String(value ?? '').trim().replace(/\s/g, '');
  if (!text) return NaN;
  const lastDot = text.lastIndexOf('.');
  const lastComma = text.lastIndexOf(',');
  if (lastDot >= 0 && lastComma > lastDot) return Number(text.replace(/\./g, '').replace(',', '.'));
  if (lastDot < 0 && /^-?\d*,\d*$/.test(text) && !/^-?[1-9]\d{0,2},\d{3}$/.test(text)) return Number(text.replace(',', '.'));
  return parseLocalizedNumber(text);
}

/** Format giá trị vừa nhập, giữ nguyên số chữ số thập phân người dùng đã gõ. */
export function formatNumberInput(value: string, fallbackFractionDigits = 3): string {
  const parsed = parseInputNumber(value);
  if (!Number.isFinite(parsed)) return value;
  const fractionDigits = String(parsed).split('.')[1]?.length || 0;
  return formatNumber(parsed, Math.min(20, Math.max(fallbackFractionDigits, fractionDigits)));
}

/** Ô nhập giá còn đang gõ: phẩy hàng nghìn tự chèn lại, giữ phần thập phân sau dấu chấm. */
export function sanitizeDecimalInput(value: string): string {
  const cleaned = value.replace(/[^\d.]/g, '');
  if (!cleaned) return '';
  const dot = cleaned.indexOf('.');
  const integer = (dot >= 0 ? cleaned.slice(0, dot) : cleaned).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return dot >= 0 ? `${integer}.${cleaned.slice(dot + 1).replace(/\./g, '')}` : integer;
}

/** Đọc số tiền nhập tay: 25,000 -> 25000, 1,250.5 -> 1250.5 (vẫn đọc được 1.250.000 và 1.250,5 cũ). */
export function parseMoneyInput(value: string): number {
  return parseLocalizedNumber(value);
}

/** Format ô nhập giá: chỉ giữ số, hiển thị dấu phẩy phân cách (24000 -> 24,000) */
export function sanitizeMoneyInput(value: string): string {
  const digits = value.replace(/[^\d]/g, '');
  if (!digits) return '';
  return formatMoney(Number(digits), 0);
}

export function formatPercent(val: number): string {
  return formatNumber(val, 2);
}

export function parsePercentInput(value: string): number {
  // Chuẩn mới "3,000.00", vẫn đọc được kiểu cũ "3.000,00".
  return parseLocalizedNumber(value);
}

/** Ô thập phân kiểu chấm (Dài, Khổ, Độ li ĐM, Định mức KG): `.` luôn là thập phân, không phải phân cách nghìn — `0.555` giữ nguyên là 0.555. `,` đổi thành `.`. */
export function normalizeDecimalDotInput(value: unknown): string {
  const raw = String(value ?? '');
  const text = raw.trim().replace(/\s/g, '').replace(/,/g, '.');
  if (!text) return '';
  return /^\d*\.?\d*$/.test(text) ? text : raw;
}

/** Đọc số từ ô kiểu chấm: `0.555` → 0.555 (không đọc thành 555). Không phải số → NaN. */
export function parseDecimalDotNumber(value: unknown): number {
  const text = String(value ?? '').trim().replace(/\s/g, '').replace(/,/g, '.');
  if (!/\d/.test(text) || !/^\d*\.?\d*$/.test(text)) return NaN;
  return Number(text);
}
