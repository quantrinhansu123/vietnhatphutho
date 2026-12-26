import type { Express, Request, Response } from 'express';
import { GUIDE_SCREENS, parseGuideItems, parseRemovedGuideItems } from './logic';

const TABLE = 'huong_dan_man_hinh';

type DbError = { message?: string; code?: string } | null;

export type HuongDanDeps = {
  supabase: { from: (table: string) => any } | null;
  isMissingTable: (error: any) => boolean;
  isSignedIn: (req: Request) => boolean;
};

/** GET/PUT /api/huong-dan-man-hinh/:manHinh — link + ghi chú hướng dẫn dùng chung. */
export function registerHuongDanManHinhRoutes(app: Express, deps: HuongDanDeps) {
  const fail = (res: Response, error: DbError, fallback: string) =>
    deps.isMissingTable(error)
      ? res.status(503).json({ error: 'Chưa có bảng hướng dẫn. Hãy chạy supabase-huong-dan-man-hinh.sql.' })
      : res.status(500).json({ error: error?.message || fallback });

  app.get('/api/huong-dan-man-hinh/:manHinh', async (req, res) => {
    const manHinh = String(req.params.manHinh);
    if (!GUIDE_SCREENS.includes(manHinh)) return res.status(404).json({ error: 'Màn hình không có hướng dẫn.' });
    if (!deps.supabase) return res.status(503).json({ error: 'Supabase chưa được cấu hình.' });
    try {
      const { data, error } = await deps.supabase.from(TABLE).select('muc, url, ghi_chu').eq('man_hinh', manHinh);
      if (error) return fail(res, error, 'Không tải được hướng dẫn.');
      return res.json({ items: data || [] });
    } catch (error: any) {
      return fail(res, error, 'Không tải được hướng dẫn.');
    }
  });

  app.put('/api/huong-dan-man-hinh/:manHinh', async (req, res) => {
    const manHinh = String(req.params.manHinh);
    if (!GUIDE_SCREENS.includes(manHinh)) return res.status(404).json({ error: 'Màn hình không có hướng dẫn.' });
    if (!deps.isSignedIn(req)) {
      return res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn. Hãy đăng xuất rồi đăng nhập lại.' });
    }
    const parsed = parseGuideItems(req.body?.items);
    if ('error' in parsed) return res.status(400).json({ error: parsed.error });
    if (!deps.supabase) return res.status(503).json({ error: 'Supabase chưa được cấu hình.' });
    try {
      const updated_at = new Date().toISOString();
      const { error } = await deps.supabase
        .from(TABLE)
        .upsert(parsed.items.map(item => ({ man_hinh: manHinh, ...item, updated_at })), { onConflict: 'man_hinh,muc' });
      if (error) return fail(res, error, 'Không lưu được hướng dẫn.');
      const removed = parseRemovedGuideItems(req.body?.removed, parsed.items);
      if (removed.length > 0) {
        const { error: removeError } = await deps.supabase.from(TABLE).delete().eq('man_hinh', manHinh).in('muc', removed);
        if (removeError) return fail(res, removeError, 'Không xóa được dòng hướng dẫn.');
      }
      return res.json({ items: parsed.items });
    } catch (error: any) {
      return fail(res, error, 'Không lưu được hướng dẫn.');
    }
  });
}
