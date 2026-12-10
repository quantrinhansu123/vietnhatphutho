import type { Express } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isValidIsoDate } from './checklistData';

export function parseRound(body: Record<string, unknown>) {
  const record = {
    ngay: String(body.ngay || '').trim(),
    ten_dot: String(body.ten_dot || '').trim(),
    nhan_su_phu_trach: String(body.nhan_su_phu_trach || '').trim(),
    ngay_bat_dau: String(body.ngay_bat_dau || '').trim(),
    han_hoan_thanh: String(body.han_hoan_thanh || '').trim()
  };
  if (!record.ten_dot || !record.nhan_su_phu_trach) return { error: 'Vui lòng nhập tên đợt và nhân sự phụ trách.' };
  if (![record.ngay, record.ngay_bat_dau, record.han_hoan_thanh].every(isValidIsoDate)) return { error: 'Vui lòng chọn đầy đủ ngày hợp lệ.' };
  if (record.han_hoan_thanh < record.ngay_bat_dau) return { error: 'Hạn hoàn thành phải từ ngày bắt đầu trở đi.' };
  return { record };
}

export function registerNghiemThuRoundRoutes(app: Express, supabase: SupabaseClient | null) {
  const table = 'nghiem_thu_dot';
  app.get('/api/nghiem-thu-dot', async (_req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Chưa kết nối DB.' });
    try {
      const { data, error } = await supabase.from(table).select('*').order('ngay', { ascending: false }).order('created_at', { ascending: false });
      if (error) throw error;
      res.json({ items: data || [] });
    } catch { res.status(500).json({ error: 'Không tải được bảng tổng đợt nghiệm thu. Kiểm tra bảng nghiem_thu_dot trong DB.' }); }
  });
  for (const method of ['post', 'put'] as const) {
    app[method](method === 'post' ? '/api/nghiem-thu-dot' : '/api/nghiem-thu-dot/:id', async (req, res) => {
      if (!supabase) return res.status(503).json({ error: 'Chưa kết nối DB.' });
      const parsed = parseRound(req.body || {});
      if ('error' in parsed) return res.status(400).json({ error: parsed.error });
      try {
        const query = method === 'post'
          ? supabase.from(table).insert(parsed.record)
          : supabase.from(table).update({ ...parsed.record, updated_at: new Date().toISOString() }).eq('id', req.params.id);
        const { data, error } = await query.select().single();
        if (error) throw error;
        res.json({ item: data });
      } catch { res.status(500).json({ error: 'Không lưu được đợt nghiệm thu.' }); }
    });
  }
}
