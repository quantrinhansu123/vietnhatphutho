import { isSouthOrderType, orderProductLookupUrl } from '../../utils/orderScope';
import { parseLocalizedNumber } from '../../utils';

export function cutOrderQuantityRegion(orderType: string, product: {
  soLuongBac?: string; soLuongTrung?: string; soLuongNam?: string
}): 'slBac' | 'slTrung' | 'slNam' | '' {
  const entries = [
    ['slBac', product.soLuongBac], ['slTrung', product.soLuongTrung], ['slNam', product.soLuongNam]
  ] as const;
  const positive = entries.filter(([, value]) => parseLocalizedNumber(String(value || '')) > 0);
  return positive.length > 1 ? '' : positive[0]?.[0] || (isSouthOrderType(orderType) ? 'slNam' : 'slBac');
}

export async function readCutFormApi(url: string, request: typeof fetch = fetch): Promise<Record<string, any>> {
  const response = await request(url, { signal: AbortSignal.timeout(20000) });
  let data: Record<string, any>;
  try {
    data = await response.json();
  } catch {
    throw new Error('API không trả dữ liệu JSON. Kiểm tra server và thử Tải lại dữ liệu.');
  }
  if (!response.ok) throw new Error(String(data.error || `Không tải được dữ liệu (${response.status}).`));
  return data;
}

/** Keep a working region usable when the other region cannot be loaded. Never
 * silently substitute the legacy san_pham table for a regional catalogue. */
export async function loadCutProductCatalog(request: typeof fetch = fetch) {
  const sources = [
    { region: 'Miền Bắc' as const, table: 'san_pham_mb' },
    { region: 'Miền Nam' as const, table: 'san_pham_mn' }
  ];
  const results = await Promise.allSettled(sources.map(async source => {
    const data = await readCutFormApi(orderProductLookupUrl(source.region), request);
    if (data.sourceTables?.length !== 1 || data.sourceTables[0] !== source.table || !Array.isArray(data.products)) {
      throw new Error(`Nguồn danh mục ${source.region} không hợp lệ.`);
    }
    return data.products.map((row: Record<string, unknown>) => ({ ...row, mien: source.region }));
  }));
  const rows: Record<string, unknown>[] = [];
  const warnings: string[] = [];
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') rows.push(...result.value);
    else warnings.push(`${sources[index].region}: ${result.reason instanceof Error ? result.reason.message : 'Không tải được danh mục.'}`);
  });
  if (results.every(result => result.status === 'rejected')) throw new Error(warnings.join(' '));
  return { rows, warnings };
}
