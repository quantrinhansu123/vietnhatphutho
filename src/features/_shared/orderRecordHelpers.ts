import { parsePercentInput } from '../../utils';
import { pickText, formatCell } from './recordHelpers';
import {
  expandMergedProductionProducts,
  expandProductionOrderProductLines,
  type OrderProductLine
} from './productionProductHelpers';

export type { OrderProductLine };

export function readOrderProductStt(value: unknown, fallbackIndex: number): number {
  const parsed = typeof value === 'number' ? value : Number(String(value ?? '').trim());
  if (Number.isFinite(parsed) && parsed > 0) return Math.floor(parsed);
  return fallbackIndex + 1;
}

export function sortOrderProductLines<T extends { stt?: number }>(lines: T[]): T[] {
  return lines
    .map((line, index) => ({
      line,
      index,
      stt: readOrderProductStt(line.stt, index)
    }))
    .sort((a, b) => a.stt - b.stt || a.index - b.index)
    .map(item => item.line);
}

export function withNormalizedProductStt<T extends { stt?: number }>(lines: T[]): Array<T & { stt: number }> {
  return sortOrderProductLines(lines).map((line, index) => ({
    ...line,
    stt: index + 1
  }));
}

export interface OrderRow {
  maHt?: string;
  id: string;
  orderCode: string;
  orderType: string;
  status: string;
  staffName: string;
  customer: string;
  products: OrderProductLine[];
  productCode: string;
  productName: string;
  unit: string;
  quantity: string;
  note: string;
  deliveryDate: string;
  orderDate: string;
  createdAt: string;
  updatedAt?: string;
  productionOrder?: string;
  /** Đơn đã có lệnh SX → khóa sửa/xóa. */
  hasLenh?: boolean;
  lenhCodes?: string[];
  khu_vuc?: string;
  /** Soft delete: có giá trị = đã xóa (ẩn khỏi danh sách, xem lại ở thùng rác). */
  deletedAt?: string | null;
  isDeleted?: boolean;
}

export function parseOrderProductsFromRecord(
  record: Record<string, unknown>,
  options?: { includeSourceProduct?: boolean }
): OrderProductLine[] {
  let raw = record.san_pham ?? record.products;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed) {
      try {
        raw = JSON.parse(trimmed);
      } catch {
        raw = trimmed;
      }
    }
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const nested =
      (raw as { items?: unknown }).items ??
      (raw as { products?: unknown }).products ??
      (raw as { san_pham?: unknown }).san_pham;
    if (Array.isArray(nested)) {
      raw = nested;
    }
  }
  if (Array.isArray(raw) && raw.length > 0) {
    const parsed = raw
      .map((item, index): OrderProductLine | null => {
        if (!item || typeof item !== 'object') return null;
        const row = item as Record<string, unknown>;
        const productId = pickText(row, ['san_pham_id', 'productId', 'product_id'], '');
        const productCode = pickText(row, ['ma_sp', 'ma_hang', 'productCode', 'code'], '');
        const productName = pickText(row, ['ten_sp', 'ten_hang', 'productName', 'name'], '');
        const productionName = pickText(row, ['ten_san_xuat', 'productionName'], '');
        const productionDisplayName = pickText(row, ["ten_san_xuat", "productionName"], '');
        const tem = pickText(row, ['tem', 'tem_dan', 'dan_tem'], '');
        const mauTem = pickText(row, ['mau_tem', 'mauTem', 'mau'], '');
        const danTem2DauRaw = row.dan_tem_2_dau ?? row.danTem2Dau ?? row.dan_tem_hai_dau;
        const danTem2Dau = danTem2DauRaw === true || String(danTem2DauRaw || '').trim() === '1' || /2\s*đầu/ui.test(String(danTem2DauRaw || '')) || /Dán Tem 2 Đầu/u.test(productionDisplayName);
        const mang = pickText(row, ['mang'], '');
        const unit = formatCell(row.don_vi ?? row.unit);
        const quantity = formatCell(row.so_luong ?? row.quantity);
        const doLi = pickText(row, ['do_li', 'doLi'], '');
        const doLiDm = pickText(row, ['do_li_dm', 'doLiDm'], '');
        const kho = pickText(row, ['kho'], '');
        const daiM = pickText(row, ['dai_m', 'daiM'], '');
        const doDaiTamTieuChuan = pickText(row, ['do_dai_tam_tieu_chuan', 'doDaiTamTieuChuan'], '');
        const dinhMucTieuChuanKg = pickText(row, ['dinh_muc_tieu_chuan_kg', 'dinhMucTieuChuanKg'], '');
        const kg1Sp = pickText(row, ['kg_1_sp', 'kg1Sp', 'tl_tam', 'tlTam'], '');
        const tongKg = pickText(row, ['tong_kg', 'tongKg', 'trong_luong', 'trong_luong_kg'], '');
        const dinhMucKg = pickText(row, ['dinh_muc_kg', 'dinhMucKg'], '');
        const conversionSource = pickText(row, ['nguon_quy_doi', 'conversionSource', 'conversion_source'], '');
        const rawQuyCachMDai = pickText(row, ['quy_cach_m_dai', 'quyCachMDai'], '');
        const rawQuyCach = pickText(row, ['quy_cach', 'quyCach'], '');
        let resolvedQuyCachMDai = rawQuyCachMDai;
        if (!resolvedQuyCachMDai && rawQuyCach) {
          const match = rawQuyCach.match(/(\d+(?:[.,]\d+)?)/);
          if (match) resolvedQuyCachMDai = match[1].replace(',', '.');
        }
        if (!resolvedQuyCachMDai && daiM && Number(daiM) > 0) {
          resolvedQuyCachMDai = daiM;
        }
        const quyCachMDai = resolvedQuyCachMDai;
        const quyCach = quyCachMDai ? `Dài ${quyCachMDai}m` : rawQuyCach;
        const tlCuon = pickText(row, ['tl_cuon', 'tlCuon', 'kg_cuon', 'trong_luong_kg_cuon'], '');
        const tlTam = pickText(row, ['tl_tam', 'tlTam', 'trong_luong_kg_tam'], '');
        const m2 = pickText(row, ['m2', 'dien_tich_m2'], '');
        const mDai = pickText(row, ['m_dai', 'mDai', 'met_dai', 'chieu_dai_m'], '');
        const note = pickText(row, ['ghi_chu', 'note'], '');
        const savedRegionQty = row.sl_sx && typeof row.sl_sx === 'object'
          ? row.sl_sx as Record<string, unknown>
          : {};
        const soLuongBac = pickText(row, ['so_luong_bac', 'sl_bac', 'slsx_bac', 'bac', 'slBac'], '') || formatCell(savedRegionQty.bac);
        const soLuongTrung = pickText(row, ['so_luong_trung', 'sl_trung', 'slsx_trung', 'trung', 'slTrung'], '') || formatCell(savedRegionQty.trung);
        const soLuongNam = pickText(row, ['so_luong_nam', 'sl_nam', 'slsx_nam', 'nam', 'slNam'], '') || formatCell(savedRegionQty.nam);
        if (!productCode && !productName) return null;
        return {
          ...(options?.includeSourceProduct ? { sourceProduct: { ...row } } : {}),
          mien: pickText(row, ['mien', 'region'], '') || undefined,
          productId,
          customer: pickText(row, ['khach_hang', 'customer'], '') || undefined,
          customerId: pickText(row, ['khach_hang_id', 'customerId'], '') || undefined,
          multipleCustomers: row.nhieu_khach_hang === true || undefined,
          productCode,
          productName,
          productionName: productionName || productionDisplayName,
          tem: tem || undefined,
          mauTem: mauTem || undefined,
          danTem2Dau: danTem2Dau || undefined,
          mang: mang || undefined,
          maAmis: pickText(row, ['ma_amis', 'maAmis', 'amisCode'], '') || undefined,
          maAmisCu: pickText(row, ['ma_amis_cu', 'maAmisCu', 'amisOldCode'], '') || undefined,
          unit,
          quantity,
          stt: readOrderProductStt(row.stt ?? row.STT, index),
          doLi: doLi || undefined,
          doLiDm: doLiDm || undefined,
          kho: kho || undefined,
          daiM: daiM || undefined,
          doDaiTamTieuChuan: doDaiTamTieuChuan || undefined,
          dinhMucTieuChuanKg: dinhMucTieuChuanKg || undefined,
          kg1Sp: kg1Sp || undefined,
          tongKg: tongKg || undefined,
          dinhMucKg: dinhMucKg || undefined,
          conversionSource: conversionSource || undefined,
          note: note || undefined,
          quyCach: quyCach || undefined,
          quyCachMDai: quyCachMDai || undefined,
          tlCuon: tlCuon || undefined,
          tlTam: tlTam || undefined,
          m2: m2 || undefined,
          mDai: mDai || undefined,
          soLuongBac: soLuongBac || undefined,
          soLuongTrung: soLuongTrung || undefined,
          soLuongNam: soLuongNam || undefined,
          soLuongLenh: pickText(row, ['so_luong_lenh', 'soLuongLenh'], '') || undefined,
          soLuongDaSx: pickText(row, ['so_luong_da_sx', 'soLuongDaSx'], '') || undefined,
          conversionResults: Array.isArray(row.ket_qua_quy_doi)
            ? row.ket_qua_quy_doi.map(item => {
                const result = item && typeof item === 'object' ? item as Record<string, unknown> : {};
                return { unit: pickText(result, ['don_vi', 'unit'], ''), value: Number(result.gia_tri ?? result.value) };
              }).filter(item => item.unit && Number.isFinite(item.value))
            : undefined,
          orderRef: pickText(row, ['ma_don_hang', 'orderRef', 'order_code'], '')
        };
      })
      .filter((line): line is OrderProductLine => Boolean(line));

    return sortOrderProductLines(expandProductionOrderProductLines(sortOrderProductLines(parsed)));
  }

  const productCode = pickText(record, ['ma_hang', 'ma_sp', 'product_code'], '');
  const productName = pickText(record, ['ten_hang', 'ten_sp', 'product_name'], '');
  if (!productCode && !productName) return [];

  return expandMergedProductionProducts(
    productCode,
    productName,
    formatCell(record.don_vi),
    formatCell(record.so_luong ?? record.sl ?? record.quantity),
    pickText(record, ['ma_don_hang', 'orderRef', 'order_code'], '')
  );
}

export function summarizeOrderProducts(products: OrderProductLine[]) {
  const productCode = products.map(item => item.productCode).filter(Boolean).join(', ') || '-';
  const productName = products.map(item => item.productName).filter(Boolean).join(', ') || '-';
  const unit =
    products.length === 1
      ? products[0].unit
      : products
          .map(item => item.unit)
          .filter(unit => unit && unit !== '-')
          .join(', ') || '-';
  const total = products.reduce((sum, item) => sum + parsePercentInput(item.quantity), 0);

  return {
    productCode,
    productName,
    unit,
    quantity: total > 0 ? String(total) : '-'
  };
}

export function orderUsesMultipleCustomers(order: OrderRow): boolean {
  return order.products.some(line => line.multipleCustomers);
}

export function getOrderProductLines(
  order: OrderRow,
  { inheritCustomer = true }: { inheritCustomer?: boolean } = {}
): OrderProductLine[] {
  // Trong chế độ nhiều khách hàng, cấp đơn chứa tên tổng hợp, không phải khách hàng mặc định.
  const defaultCustomer = order.customer && order.customer !== '-'
    && !orderUsesMultipleCustomers(order)
    ? order.customer
    : undefined;
  if (order.products.length > 0) return sortOrderProductLines(order.products).map(line =>
    inheritCustomer && line.customer === undefined
      ? { ...line, customer: defaultCustomer }
      : line
  );
  if (!order.productCode && !order.productName) return [];
  return [
    {
      productCode: order.productCode,
      productName: order.productName,
      ...(inheritCustomer && defaultCustomer ? { customer: defaultCustomer } : {}),
      unit: order.unit,
      quantity: order.quantity,
      stt: 1
    }
  ];
}

export function formatOrderProductsSummary(products: OrderProductLine[]) {
  if (products.length === 0) return '-';
  return products
    .map(line => {
      const qty = line.quantity && line.quantity !== '-' ? line.quantity : '';
      const unit = line.unit && line.unit !== '-' ? line.unit : '';
      const label = line.productCode || line.productName || '-';
      return `${label}${qty ? ` × ${qty}` : ''}${unit ? ` ${unit}` : ''}`;
    })
    .join(' · ');
}

/** Tách các mã đơn trong chuỗi ma_don_hang (ngăn bởi , ; + | /). */
export function splitOrderRefCodes(orderRef: string): string[] {
  return String(orderRef || '')
    .split(/[,;+|/]+/)
    .map(part => part.trim())
    .filter(part => part && part !== '-');
}

/**
 * Ghép ghi chú chung của các đơn hàng thành văn bản nhiều dòng cho lệnh SX.
 * Mỗi ghi chú một dòng, cấu trúc `Mã đơn hàng - ghi chú` (vd `DH001 - Giao gấp`).
 * Chỉ gồm đơn có ghi chú; ghi chú nhiều dòng được gọn thành một dòng.
 */
export function buildOrderGeneralNotesText(
  orders: Pick<OrderRow, 'orderCode' | 'note'>[],
  orderRefs: Iterable<string> | string
): string {
  const rawCodes: string[] = typeof orderRefs === 'string' ? splitOrderRefCodes(orderRefs) : [...orderRefs]
    .flatMap(code => splitOrderRefCodes(String(code || '')));
  const uniqueCodes: string[] = [];
  for (const code of rawCodes) {
    const trimmed = String(code || '').trim();
    if (!trimmed || trimmed === '-' || uniqueCodes.includes(trimmed)) continue;
    uniqueCodes.push(trimmed);
  }
  const byCode = new Map(
    orders
      .filter(order => order.orderCode && order.orderCode !== '-')
      .map(order => [order.orderCode.trim(), order] as const)
  );
  // Khớp không phân biệt hoa thường khi mã lệch case.
  const lowerByCode = new Map(
    [...byCode.entries()].map(([code, order]) => [code.toLowerCase(), order] as const)
  );
  const lines: string[] = [];
  for (const code of uniqueCodes) {
    const order = byCode.get(code) ?? lowerByCode.get(code.toLowerCase());
    const note = String(order?.note || '')
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map(part => part.trim())
      .filter(Boolean)
      .join('; ');
    if (!note) continue;
    lines.push(`${code} - ${note}`);
  }
  return lines.join('\n');
}
