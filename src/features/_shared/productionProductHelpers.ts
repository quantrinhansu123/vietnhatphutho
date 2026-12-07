import { buildOrderProductionName, seedProductionSpecs, stripTrailingDuplicateCutAfterTem } from '../../utils/productProductionName';

export interface OrderProductLine {
  multipleCustomers?: boolean;
  customer?: string;
  customerId?: string;
  /** Bản ghi gốc trong JSON `don_hang.san_pham`, dùng để form sửa không làm mất dữ liệu đã lưu. */
  sourceProduct?: Record<string, unknown>;
  productId?: string;
  productCode: string;
  productName: string;
  productionName?: string;
  unit: string;
  quantity: string;
  orderRef?: string;
  conversionResults?: Array<{ unit: string; value: number }>;
  kg1Sp?: string;
  tongKg?: string;
  /** Chỉ dùng cho "Đơn miền nam": định mức KG/tấm nhập tay — có giá trị thì Tổng KG = Định mức × SL. */
  dinhMucKg?: string;
  conversionSource?: string;
  /** Thứ tự dòng trong JSON `san_pham` của đơn hàng. */
  stt?: number;
  /** Chỉ dùng cho đơn "Đơn đặt sản xuất theo quy cách của khách" (đơn cắt lẻ). */
  doLi?: string;
  /** Chỉ dùng cho "Đơn miền nam": định mức thực tế, dạng `(đm n li)` / `(đm n kg)`. */
  doLiDm?: string;
  kho?: string;
  daiM?: string;
  note?: string;
  quyCach?: string;
  quyCachMDai?: number | string;
  /** Tên ghép (đơn cắt lẻ) — hiển thị thay ten_san_xuat khi in đơn / lệnh SX. */

  /** Chỉ dùng cho "Đơn miền nam": loại tem (vd 5li) + màu tem (Hồng/Vàng) + checkbox Dán Tem 2 Đầu. */
  tem?: string;
  mauTem?: string;
  danTem2Dau?: boolean;
  /** Chỉ dùng cho "Đơn miền nam": Màng (SUN PC / STD / ECO / ...). */
  mang?: string;
  /** Mã AMIS mới của biến thể cắt lẻ / đơn miền nam (ma_amis của dòng biến thể). */
  maAmis?: string;
  /** Mã AMIS gốc của biến thể cắt lẻ / đơn miền nam. */
  maAmisCu?: string;
  tlCuon?: string;
  tlTam?: string;
  m2?: string;
  mDai?: string;
  /** Đơn miền nam: độ dài tấm tiêu chuẩn (m). */
  doDaiTamTieuChuan?: string;
  /** Đơn miền nam: định mức tiêu chuẩn, đơn vị kg. */
  dinhMucTieuChuanKg?: string;
  /** SL theo miền cho loại "Đơn sản xuất" (Bắc/Trung/Nam). SL tổng = B + T + N. */
  soLuongBac?: string;
  soLuongTrung?: string;
  soLuongNam?: string;
  /** KHSX: SL gốc lệnh (đối chiếu); `quantity` = SL kế hoạch ngày. */
  soLuongLenh?: string;
  /** KHSX: đã SX (gợi ý từ sổ trộn, cho sửa tay). */
  soLuongDaSx?: string;
}

export function isUuidLike(val?: string | null): boolean {
  if (!val) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim());
}

export function resolveActualProductCode(
  productCode: string | undefined | null,
  productId: string | undefined | null,
  catalogProducts?: Array<{ id: string; code?: string; ma_sp?: string }>
): string {
  const code = (productCode || '').trim();
  if (code && !isUuidLike(code) && code !== '-') {
    return code;
  }
  const idToFind = (productId && isUuidLike(productId))
    ? productId.trim()
    : (isUuidLike(code) ? code : '');
  if (idToFind && catalogProducts?.length) {
    const catalogItem = catalogProducts.find(p => p.id === idToFind);
    const resolvedCode = catalogItem?.code || (catalogItem as any)?.ma_sp;
    if (resolvedCode && !isUuidLike(resolvedCode)) {
      return resolvedCode;
    }
  }
  return code && !isUuidLike(code) ? code : (code === '-' ? '-' : '');
}

export function splitProductionProductCodes(raw: string): string[] {
  return raw
    .split(',')
    .map(code => code.trim())
    .filter(code => code && code !== '-');
}

export function splitProductionProductNames(raw: string, expectedCount: number): string[] {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-' || expectedCount <= 1) {
    return trimmed && trimmed !== '-' ? [trimmed] : [];
  }

  const matchCount = (parts: string[]) =>
    parts.length === expectedCount ? parts : null;

  const byPlus = matchCount(trimmed.split(/\s+\+\s+/).map(part => part.trim()).filter(Boolean));
  if (byPlus) return byPlus;

  const byComma = matchCount(trimmed.split(/,\s+/).map(part => part.trim()).filter(Boolean));
  if (byComma) return byComma;

  const byProductPrefix = matchCount(
    trimmed.split(/,\s*(?=Màng\s)/u).map(part => part.trim()).filter(Boolean)
  );
  if (byProductPrefix) return byProductPrefix;

  return [trimmed];
}

export function splitProductionFieldValues(
  raw: string,
  expectedCount: number,
  options?: { duplicateSingle?: boolean }
): string[] {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-' || expectedCount <= 1) {
    return [trimmed || '-'];
  }

  const parts = trimmed.split(/,\s+/).map(part => part.trim()).filter(Boolean);
  if (parts.length === expectedCount) return parts;
  if (parts.length === 1) {
    if (options?.duplicateSingle) {
      return Array(expectedCount).fill(parts[0]);
    }
    return [parts[0], ...Array(expectedCount - 1).fill('-')];
  }

  return [trimmed, ...Array(expectedCount - 1).fill('-')];
}

export function expandMergedProductionProducts(
  productCode: string,
  productName: string,
  unit: string,
  quantity: string,
  orderRef?: string
): OrderProductLine[] {
  const codes = splitProductionProductCodes(productCode);
  if (codes.length <= 1) {
    if (!productCode && !productName) return [];
    return [{ productCode, productName, unit, quantity, orderRef }];
  }

  const names = splitProductionProductNames(productName, codes.length);
  const units = splitProductionFieldValues(unit, codes.length, { duplicateSingle: true });
  const quantities = splitProductionFieldValues(quantity, codes.length);

  return codes.map((code, index) => ({
    productCode: code,
    productName: names[index] ?? names[0] ?? '',
    unit: units[index] ?? units[0] ?? unit,
    quantity: quantities[index] ?? quantities[0] ?? quantity,
    orderRef
  }));
}

export function expandProductionOrderProductLines(lines: OrderProductLine[]): OrderProductLine[] {
  return lines.flatMap(line => {
    if (splitProductionProductCodes(line.productCode).length <= 1) return [line];
    return expandMergedProductionProducts(
      line.productCode,
      line.productName,
      line.unit,
      line.quantity,
      line.orderRef
    ).map(product => ({
      ...product,
      customer: line.customer,
      customerId: line.customerId,
      multipleCustomers: line.multipleCustomers
    }));
  });
}

export function formatProductionNameWithLength(
  name: string,
  length?: number | string,
  options?: { productionName?: string; nhomVthh?: string; maAmis?: string }
): string {
  // Tên trên snapshot đơn đã là tên cuối sau hạ khổ/li/mét; không ghép thêm tên thứ hai khi in.
  const canonicalName = String(name || '').trim();
  if (canonicalName && canonicalName !== '-') return stripTrailingDuplicateCutAfterTem(canonicalName);
  const storedProductionName = String(options?.productionName || '').trim();
  if (storedProductionName) return stripTrailingDuplicateCutAfterTem(storedProductionName);

  const cleanName = (name || '').trim();
  const numericLength = Number(String(length ?? '').replace(',', '.'));
  const hasValidLength = Number.isFinite(numericLength) && numericLength > 0;
  if (!cleanName || cleanName === '-') {
    if (!hasValidLength) return '-';
    return buildOrderProductionName('', { cutLengthM: numericLength }) || '-';
  }
  if (!hasValidLength) {
    // Mọi loại đơn đều hiển thị tên ghép (kể cả khi không có mét dài).
    // Chỉ ghép lại khi tên chứa thông số parse được; tên tự do (vd "Hàng mẫu - test")
    // giữ nguyên để không cắt mất đoạn sau dấu '-'.
    const seeded = seedProductionSpecs({
      tenSanXuat: cleanName,
      nhomVthh: options?.nhomVthh || '',
      maAmis: options?.maAmis || ''
    });
    const hasSpecs = [seeded.doLi, seeded.doDayM, seeded.doDaiM, seeded.mang, seeded.hangPhe, seeded.doLiDm]
      .some(part => String(part || '').trim() !== '');
    if (!hasSpecs) return cleanName;
    return seeded.productionName || cleanName;
  }

  return buildOrderProductionName(cleanName, {
    nhomVthh: options?.nhomVthh,
    maAmis: options?.maAmis,
    cutLengthM: numericLength
  });
}

/** Re-export engine ghép tên SP (Đặc/Sóng/Rỗng) — dùng dần thay raw ten_san_xuat khi đã có thông số. */
export {
  buildOrderProductionName,
  composeProductionDisplayName,
  extractDoLiDm,
  replaceCutLengthMeters,
  seedProductionSpecs,
  stripTrailingDuplicateCutAfterTem
} from '../../utils/productProductionName';

function escapeNoteRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Bóc tiền tố "mã đơn - mã SP - … tên ghép:" khỏi ghi chú dòng để khi in
 * ô Ghi chú chỉ còn nội dung (mã đơn / tên SX đã có cột riêng).
 * Không khớp thì giữ nguyên; bóc xong rỗng thì giữ nguyên.
 */
export function extractBareNoteText(
  note: string,
  identifiers?: { orderCode?: string; productCode?: string; productionName?: string; tenGhep?: string }
): string {
  let text = String(note || '').trim();
  if (!text) return '';
  const original = text;

  // Bóc tiền tố "mã đơn - " / "mã SP: " ở đầu (dài trước để nuốt cả mã ghép dấu -).
  const leaders = [identifiers?.orderCode, identifiers?.productCode]
    .map(part => String(part || '').trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  let changed = true;
  while (changed && text) {
    changed = false;
    for (const id of leaders) {
      const match = text.match(new RegExp(`^${escapeNoteRegExp(id)}\\s*[-:–—]\\s*`, 'i'));
      if (match) {
        text = text.slice(match[0].length).trim();
        changed = true;
        break;
      }
    }
  }
  if (!text) return original;

  // Bóc đoạn tên ghép + dấu phân cách sau nó. Chỉ bóc khi phần trước tên ghép
  // không phải câu chữ (trống, hoặc mã/ký hiệu ngắn có số) để khỏi cắt câu thật.
  const productionDisplayName = String(identifiers?.tenGhep || identifiers?.productionName || '').trim();
  if (productionDisplayName) {
    const idx = text.toLowerCase().indexOf(productionDisplayName.toLowerCase());
    if (idx >= 0) {
      const head = text.slice(0, idx).replace(/[\s:–—-]+$/, '');
      const rest = text.slice(idx + productionDisplayName.length).replace(/^[\s:–—-]+/, '').trim();
      const headIsCodes =
        head === '' ||
        (head.length <= 30 &&
          /[0-9]/.test(head) &&
          /^[\p{L}0-9\s.,\-–—:/]+$/u.test(head) &&
          !/[a-zà-ỹ]{4,}/.test(head));
      if (rest && headIsCodes) text = rest;
    }
  }

  return text || original;
}

