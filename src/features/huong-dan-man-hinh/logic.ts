export type GuideScreen = 'don-hang' | 'khach-hang' | 'so-tron';
export type GuideItem = { muc: string; url: string; ghi_chu: string };

export const GUIDE_SCREENS: readonly string[] = ['don-hang', 'khach-hang', 'so-tron'];
const MAX_ITEMS = 50;
const MAX_URL = 2000;
const MAX_NOTE = 5000;

/** Trả về URL http/https đầy đủ (tự thêm https:// khi thiếu), '' khi để trống, null khi không hợp lệ. */
export function normalizeGuideUrl(value: unknown): string | null {
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (/\s/.test(text) || text.length > MAX_URL) return null;
  // "host:port/..." không phải scheme; chỉ coi là scheme khi có "//" hoặc sau dấu ":" không phải số.
  const hasScheme = /^[a-z][a-z\d+.-]*:(?!\d)/i.test(text);
  try {
    const url = new URL(hasScheme ? text : `https://${text}`);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!hasScheme && !url.hostname.includes('.')) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function parseGuideItems(value: unknown): { items: GuideItem[] } | { error: string } {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_ITEMS) {
    return { error: 'Danh sách hướng dẫn không hợp lệ.' };
  }
  const items = new Map<string, GuideItem>();
  for (const raw of value) {
    const row = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const muc = String(row.muc ?? '').trim();
    const url = normalizeGuideUrl(row.url);
    const ghi_chu = String(row.ghi_chu ?? '').trim();
    const suffix = muc ? ` (${muc})` : '';
    if (url === null) return { error: `Link không hợp lệ${suffix}. Hãy dán link bắt đầu bằng https://.` };
    if (muc.length > 200 || ghi_chu.length > MAX_NOTE) return { error: `Nội dung quá dài${suffix}.` };
    items.set(muc, { muc, url, ghi_chu });
  }
  return { items: [...items.values()] };
}
