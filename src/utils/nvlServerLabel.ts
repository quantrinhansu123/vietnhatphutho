import { buildNvlGroupCodeOf, type NvlGroupCodeOf } from './nvlGroupCode';

const MAX_AGE_MS = 60_000;
let groupCodeOf: NvlGroupCodeOf = () => '';
let loadedAt = 0;

/** Nạp danh mục kho_nvl để thông báo lỗi ghi được mã tổng. Lỗi nạp không chặn request, khi đó nhãn chỉ có tên. */
export async function refreshNvlLabels(load: () => Promise<Array<Record<string, unknown>>>) {
  if (Date.now() - loadedAt < MAX_AGE_MS) return;
  try {
    groupCodeOf = buildNvlGroupCodeOf(await load());
    loadedAt = Date.now();
  } catch (error) {
    console.error('Không nạp được mã tổng NVL cho thông báo:', error);
  }
}

/** Nhãn NVL trong thông báo của server: `mã tổng · tên sản xuất`, không ghi mã con. */
export function nvlLabel(materialId: unknown, code: unknown, name: unknown) {
  const nameText = String(name ?? '').trim();
  return [groupCodeOf(materialId, code, nameText), nameText].filter(Boolean).join(' · ') || 'NVL chưa có tên';
}
