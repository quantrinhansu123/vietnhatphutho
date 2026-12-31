import { TAB_ROUTES, type AppTab } from '../../routes';

export type GuideScreen = 'don-hang' | 'khach-hang' | AppTab;
export type GuideItem = { muc: string; url: string; ghi_chu: string };

/** Đơn hàng, khách hàng giữ khóa riêng; các màn khác dùng chính tên tab. */
export const GUIDE_SCREENS: readonly string[] = ['don-hang', 'khach-hang', ...Object.keys(TAB_ROUTES)];

/** Trang chỉ gồm các thẻ menu và màn đã có nút Hướng dẫn riêng hoặc bản thân là hướng dẫn: không hiện nút trên thanh tiêu đề. */
const NO_HEADER_GUIDE = new Set<AppTab>([
  'menu', 'quan-tri', 'production-reports', 'report-forms', 'report-lists', 'bao-cao-truong-ca-tron',
  'facility-management', 'hcns', 'ke-toan', 'business', 'ban-giao', 'factory', 'factory-quan-doc', 'factory-qc',
  'factory-cong-nhan', 'factory-kho', 'cat-le',
  'orders', 'customers', 'so-tron', 'ban-giao-dh', 'ban-giao-lenh-sx', 'huong-dan-nhap-nvl'
]);
export const hasHeaderGuide = (tab: AppTab) => !NO_HEADER_GUIDE.has(tab);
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

export function getGuideVideo(url: string) {
  const href = normalizeGuideUrl(url);
  if (!href) return null;
  const link = new URL(href);
  if (link.hostname === 'drive.google.com') {
    const id = /^\/file\/d\/([^/]+)/.exec(link.pathname)?.[1] || link.searchParams.get('id');
    if (!id || !/^[\w-]+$/.test(id)) return null;
    const preview = new URL(`https://drive.google.com/file/d/${id}/preview`);
    const resourceKey = link.searchParams.get('resourcekey');
    if (resourceKey) preview.searchParams.set('resourcekey', resourceKey);
    return { kind: 'drive', src: preview.href, href } as const;
  }
  return /\.(mp4|webm|ogv)$/i.test(link.pathname) ? { kind: 'video', src: href, href } as const : null;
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

/** Tên các dòng tự thêm cần xóa; bỏ tên trống và tên vẫn còn trong danh sách lưu. */
export function parseRemovedGuideItems(value: unknown, kept: readonly GuideItem[]): string[] {
  if (!Array.isArray(value)) return [];
  const keptNames = new Set(kept.map(item => item.muc));
  const names = value.slice(0, MAX_ITEMS).map(name => String(name ?? '').trim());
  return [...new Set(names)].filter(name => name && !keptNames.has(name));
}

export type ExtraGuideRow = { id: string; muc: string; url: string };

/** Kiểm tra các dòng tự thêm; dòng trống cả tên lẫn link được bỏ qua. */
export function checkExtraRows(extras: readonly ExtraGuideRow[], fixed: readonly string[]): { items: GuideItem[] } | { error: string } {
  const seen = new Set(fixed.map(name => name.toLowerCase()));
  const items: GuideItem[] = [];
  for (const row of extras) {
    const muc = row.muc.trim();
    if (!muc && !row.url.trim()) continue;
    if (!muc) return { error: 'Hãy nhập tên cho dòng hướng dẫn mới thêm.' };
    if (seen.has(muc.toLowerCase())) return { error: `Tên hướng dẫn bị trùng (${muc}).` };
    seen.add(muc.toLowerCase());
    items.push({ muc, url: row.url, ghi_chu: '' });
  }
  return { items };
}
