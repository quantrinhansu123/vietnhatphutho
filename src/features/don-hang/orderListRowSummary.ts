import { formatNumber } from '../../utils';
import { isRetailCutOrderType } from '../../utils/orderScope';
import { formatOrderWaveProductionName } from '../../utils/productProductionName';
import type { OrderProductLine, OrderRow } from '../_shared/orderRecordHelpers';

/** Hiển thị khách hàng trên 1 dòng: đơn cắt lẻ ưu tiên tên khách từng dòng (không trùng), fallback khách chung. */
export function formatOrderRowCustomer(
  order: Pick<OrderRow, 'orderType' | 'customer'>,
  productLines: OrderProductLine[]
): string {
  if (isRetailCutOrderType(order.orderType)) {
    const customers: string[] = [];
    const seen = new Set<string>();
    for (const line of productLines) {
      const name = String(line.customer || '').trim();
      if (!name || name === '-' || seen.has(name)) continue;
      seen.add(name);
      customers.push(name);
    }
    if (customers.length > 0) return customers.join(', ');
  }
  const fallback = String(order.customer || '').trim();
  return fallback && fallback !== '-' ? fallback : '-';
}

/** Tóm tắt 1 dòng cột Sản phẩm: số dòng SP, tên xem trước và tooltip đầy đủ từng dòng. */
export function formatOrderRowProducts(productLines: OrderProductLine[]): {
  count: number;
  preview: string;
  tooltip: string;
} {
  const count = productLines.length;
  if (count === 0) return { count: 0, preview: '-', tooltip: '' };

  const first = productLines[0];
  const displayName = (line: OrderProductLine) =>
    String(formatOrderWaveProductionName(line.productionName || '') || line.productName || line.productCode || '-').trim() || '-';
  const preview = displayName(first);
  const tooltip = productLines
    .map((line, index) => {
      const stt = line.stt || index + 1;
      const name = displayName(line);
      const code = String(line.productCode || '').trim();
      const codePrefix = code && code !== '-' && code !== name ? `${code} - ` : '';
      const qty = line.quantity && line.quantity !== '-' ? String(line.quantity).trim() : '';
      const unit = line.unit && line.unit !== '-' ? ` ${String(line.unit).trim()}` : '';
      return `${stt}. ${codePrefix}${name}${qty ? ` (${qty}${unit})` : ''}`;
    })
    .join('\n');

  return { count, preview, tooltip };
}

/** Tổng số lượng hiển thị trên 1 dòng, kèm ĐVT nếu tất cả dòng cùng 1 đơn vị. */
export function formatOrderRowQuantity(
  order: Pick<OrderRow, 'quantity'>,
  productLines: OrderProductLine[]
): string {
  const rawOrderQty = String(order.quantity ?? '').trim();
  let total = rawOrderQty && rawOrderQty !== '-' ? Number(rawOrderQty) : NaN;

  if (!Number.isFinite(total)) {
    total = productLines.reduce((sum, line) => {
      const value = Number(String(line.quantity ?? '').trim());
      return Number.isFinite(value) && value > 0 ? sum + value : sum;
    }, 0);
  }

  if (!Number.isFinite(total) || total <= 0) return '-';

  const uniqueUnits = new Set<string>();
  for (const line of productLines) {
    const unit = String(line.unit ?? '').trim();
    if (unit && unit !== '-') uniqueUnits.add(unit);
  }

  const formattedTotal = formatNumber(total, 3);
  if (uniqueUnits.size === 1) {
    return `${formattedTotal} ${[...uniqueUnits][0]}`;
  }
  return formattedTotal;
}
