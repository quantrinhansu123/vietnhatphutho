/** Immutable customer requirement, kept separate from the sheet selected by the warehouse. */
export interface CutTarget {
  originCode: string;
  productId: string;
  productionName: string;
  width: string;
  length: string;
  doLi: string;
  doLiDm: string;
  kgPerUnit: string;
  quantity: number;
  unit: string;
  mang: string;
  hangPhe: string;
}

export function normalizeCutTarget(raw: unknown): CutTarget | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const row = raw as Record<string, unknown>;
  const text = (key: string) => String(row[key] ?? '').trim();
  const quantity = Number(row.quantity);
  return {
    originCode: text('originCode'), productId: text('productId'), productionName: text('productionName'),
    width: text('width'), length: text('length'), doLi: text('doLi'), doLiDm: text('doLiDm'),
    kgPerUnit: text('kgPerUnit'), quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 0,
    unit: text('unit'), mang: text('mang'), hangPhe: text('hangPhe')
  };
}

/** Dòng hiển thị của đơn cắt lẻ: thông số khách cần cắt, trước mã nguồn. */
export function retailCutDestinationLead(line: {
  daiM?: string | number | null;
  kho?: string | number | null;
  doLiDm?: string | null;
  doLi?: string | null;
  quantity?: string | number | null;
  unit?: string | null;
}): string {
  const text = (value: unknown) => String(value ?? '').trim();
  const meters = (value: unknown) => text(value).replace(/\s*m$/iu, '');
  const parts: string[] = [];
  const length = meters(line.daiM);
  const width = meters(line.kho);
  if (length) parts.push(`Dài ${length}m`);
  if (width) parts.push(`Khổ ${width}m`);
  // Cùng quy tắc tên sản xuất: `(đm 4.7 li)` / `đm 4.7` / `4,7` → chỉ hiện số (kg thì kèm "kg").
  const dmMatch = text(line.doLiDm).match(/(\d+(?:[.,]\d+)?)\s*(kg)?/iu);
  const dm = dmMatch ? `${dmMatch[1].replace(',', '.')}${dmMatch[2] ? ' kg' : ''}` : '';
  const li = text(line.doLi);
  if (dm) parts.push(`Độ li ĐM ${dm}`);
  else if (li) parts.push(`Độ li ${li}`);
  const qty = text(line.quantity);
  if (qty && qty !== '-') parts.push(`SL ${qty}${text(line.unit) ? ` ${text(line.unit)}` : ''}`);
  return parts.join(' · ');
}

export function cutTargetSummary(target: Partial<CutTarget>): string {
  return [
    `Khổ đích: ${target.width || 'chưa xác định'}${target.width ? ' m' : ''}`,
    `Dài đích: ${target.length || 'chưa xác định'}${target.length ? ' m' : ''}`,
    target.doLi ? `Độ li: ${target.doLi}` : '',
    target.doLiDm ? `Độ li ĐM: ${target.doLiDm}` : '',
    `SL cần: ${target.quantity || 0} ${target.unit || 'SP'}`,
    target.kgPerUnit ? `Định mức: ${target.kgPerUnit} kg/${target.unit || 'SP'}` : ''
  ].filter(Boolean).join(' · ');
}
