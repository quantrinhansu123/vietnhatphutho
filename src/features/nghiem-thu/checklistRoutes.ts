import type { Express } from 'express';
import { registerNghiemThuRoundRoutes } from './roundRoutes';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildSeedRecordFromTemplate,
  findMissingTemplateItems,
  getDepartmentConfig,
  isValidIsoDate,
  NGHIEM_THU_NOTICE_INFO
} from './checklistData';

function parseOptionalIsoDate(
  raw: unknown,
  label: string
): { error: string } | { provided: boolean; value: string | null } {
  if (raw === undefined) return { provided: false, value: null };
  if (raw === null) return { provided: true, value: null };
  const text = String(raw).trim();
  if (!text) return { provided: true, value: null };
  if (!isValidIsoDate(text)) {
    return { error: `${label} không hợp lệ (YYYY-MM-DD).` };
  }
  return { provided: true, value: text };
}

export function parseChecklistCreateUpdateBody(
  body: unknown
): { error: string } | { record: Record<string, unknown>; thuTu?: number } {
  const source = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const maBoPhan = String(source.ma_bo_phan ?? source.maBoPhan ?? '').trim();
  const dept = getDepartmentConfig(maBoPhan);
  if (!dept) {
    return { error: 'Bộ phận không hợp lệ.' };
  }

  const tieuDe = String(source.tieu_de ?? source.tieuDe ?? '').trim();
  if (!tieuDe) {
    return { error: 'Vui lòng nhập tiêu đề mục kiểm tra.' };
  }

  const daHoanThanh = Boolean(source.da_hoan_thanh ?? source.daHoanThanh);
  const ngayHoanThanhRes = parseOptionalIsoDate(
    source.ngay_hoan_thanh ?? source.ngayHoanThanh,
    'Ngày hoàn thành'
  );
  if ('error' in ngayHoanThanhRes) return { error: ngayHoanThanhRes.error };

  const hanHoanThanhRes = parseOptionalIsoDate(
    source.han_hoan_thanh ?? source.hanHoanThanh,
    'Hạn hoàn thành'
  );
  if ('error' in hanHoanThanhRes) return { error: hanHoanThanhRes.error };

  const rawThuTu = source.thu_tu ?? source.thuTu;
  const thuTu =
    rawThuTu !== undefined && rawThuTu !== null && String(rawThuTu).trim() !== '' && Number.isFinite(Number(rawThuTu))
      ? Math.trunc(Number(rawThuTu))
      : undefined;

  const record: Record<string, unknown> = {
    ma_bo_phan: dept.code,
    ten_bo_phan: String(source.ten_bo_phan ?? source.tenBoPhan ?? dept.name).trim() || dept.name,
    chi_tieu_chinh: String(source.chi_tieu_chinh ?? source.chiTieuChinh ?? dept.target).trim() || dept.target,
    phan_phu: String(source.phan_phu ?? source.phanPhu ?? '').trim(),
    tieu_de: tieuDe,
    mo_ta: String(source.mo_ta ?? source.moTa ?? '').trim(),
    da_hoan_thanh: daHoanThanh,
    ngay_hoan_thanh: daHoanThanh ? ngayHoanThanhRes.value : null,
    nguoi_hoan_thanh: String(source.nguoi_hoan_thanh ?? source.nguoiHoanThanh ?? '').trim(),
    han_hoan_thanh: hanHoanThanhRes.provided
      ? hanHoanThanhRes.value
      : NGHIEM_THU_NOTICE_INFO.hanHoanThanh,
    ghi_chu: String(source.ghi_chu ?? source.ghiChu ?? '').trim(),
    updated_at: new Date().toISOString()
  };

  if (thuTu !== undefined) {
    record.thu_tu = thuTu;
  }

  return { record, thuTu };
}

export function parseChecklistPatchBody(
  body: unknown
): { error: string } | { patch: Record<string, unknown> } {
  const source = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const patch: Record<string, unknown> = {};
  let touched = false;

  if ('ma_bo_phan' in source || 'maBoPhan' in source) {
    const maBoPhan = String(source.ma_bo_phan ?? source.maBoPhan ?? '').trim();
    const dept = getDepartmentConfig(maBoPhan);
    if (!dept) return { error: 'Bộ phận không hợp lệ.' };
    patch.ma_bo_phan = dept.code;
    patch.ten_bo_phan = dept.name;
    patch.chi_tieu_chinh = dept.target;
    touched = true;
  }

  if ('tieu_de' in source || 'tieuDe' in source) {
    const tieuDe = String(source.tieu_de ?? source.tieuDe ?? '').trim();
    if (!tieuDe) return { error: 'Tiêu đề mục kiểm tra không được để trống.' };
    patch.tieu_de = tieuDe;
    touched = true;
  }

  if ('phan_phu' in source || 'phanPhu' in source) {
    patch.phan_phu = String(source.phan_phu ?? source.phanPhu ?? '').trim();
    touched = true;
  }

  if ('mo_ta' in source || 'moTa' in source) {
    patch.mo_ta = String(source.mo_ta ?? source.moTa ?? '').trim();
    touched = true;
  }

  if ('nguoi_hoan_thanh' in source || 'nguoiHoanThanh' in source) {
    patch.nguoi_hoan_thanh = String(source.nguoi_hoan_thanh ?? source.nguoiHoanThanh ?? '').trim();
    touched = true;
  }

  if ('ghi_chu' in source || 'ghiChu' in source) {
    patch.ghi_chu = String(source.ghi_chu ?? source.ghiChu ?? '').trim();
    touched = true;
  }

  if ('thu_tu' in source || 'thuTu' in source) {
    const num = Number(source.thu_tu ?? source.thuTu);
    if (!Number.isFinite(num)) return { error: 'Thứ tự không hợp lệ.' };
    patch.thu_tu = Math.trunc(num);
    touched = true;
  }

  const ngayRes = parseOptionalIsoDate(
    'ngay_hoan_thanh' in source ? source.ngay_hoan_thanh : source.ngayHoanThanh,
    'Ngày hoàn thành'
  );
  if ('error' in ngayRes) return { error: ngayRes.error };
  if (ngayRes.provided) {
    patch.ngay_hoan_thanh = ngayRes.value;
    touched = true;
  }

  const hanRes = parseOptionalIsoDate(
    'han_hoan_thanh' in source ? source.han_hoan_thanh : source.hanHoanThanh,
    'Hạn hoàn thành'
  );
  if ('error' in hanRes) return { error: hanRes.error };
  if (hanRes.provided) {
    patch.han_hoan_thanh = hanRes.value;
    touched = true;
  }

  if ('da_hoan_thanh' in source || 'daHoanThanh' in source) {
    const done = Boolean(source.da_hoan_thanh ?? source.daHoanThanh);
    patch.da_hoan_thanh = done;
    if (!done && !ngayRes.provided) {
      patch.ngay_hoan_thanh = null;
    }
    touched = true;
  }

  if (!touched) {
    return { error: 'Không có dữ liệu cần cập nhật.' };
  }

  patch.updated_at = new Date().toISOString();
  return { patch };
}

export function registerNghiemThuChecklistRoutes(
  app: Express,
  deps: { supabase: SupabaseClient | null; tableName: string }
) {
  const { supabase, tableName } = deps;
  registerNghiemThuRoundRoutes(app, supabase);

  app.use('/api/nghiem-thu-checklist', async (req, res, next) => {
    const id = String(req.query.dot_id || '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return res.status(400).json({ error: 'Vui lòng chọn đợt nghiệm thu.' });
    if (!supabase) return res.status(503).json({ error: 'DB unavailable' });
    const { data, error } = await supabase.from('nghiem_thu_dot').select('id').eq('id', id).maybeSingle();
    if (error || !data) return res.status(404).json({ error: 'Không tìm thấy đợt nghiệm thu.' });
    next();
  });

  app.get('/api/nghiem-thu-checklist', async (req, res) => {
    if (!supabase) return res.json({ items: [], total: 0, source: 'local' });
    try {
      const boPhan = String(req.query.bo_phan || '').trim();
      let query = supabase
        .from(tableName)
        .select('*')
        .eq('dot_id', req.query.dot_id)
        .order('thu_tu', { ascending: true })
        .order('created_at', { ascending: true });
      if (boPhan && boPhan !== 'all') {
        query = query.eq('ma_bo_phan', boPhan);
      }
      const { data, error } = await query;
      if (error) {
        return res.status(500).json({
          error: `Không đọc được ${tableName}. Hãy chạy supabase-nghiem-thu-checklist.sql. ${error.message}`
        });
      }
      const items = data || [];
      return res.json({ items, total: items.length, source: 'supabase' });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Lỗi khi tải checklist nghiệm thu.' });
    }
  });

  app.post('/api/nghiem-thu-checklist/seed', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Supabase chưa được cấu hình.' });
    try {
      const { data: existing, error: readErr } = await supabase
        .from(tableName)
        .select('ma_mau').eq('dot_id', req.query.dot_id);
      if (readErr) {
        return res.status(500).json({
          error: `Không đọc được ${tableName}. Hãy chạy supabase-nghiem-thu-checklist.sql. ${readErr.message}`
        });
      }

      const missing = findMissingTemplateItems((existing || []) as Array<{ ma_mau?: string | null }>);
      let inserted = 0;
      if (missing.length > 0) {
        const rows = missing.map(item => ({ ...buildSeedRecordFromTemplate(item), dot_id: req.query.dot_id }));
        const { error: insertErr } = await supabase.from(tableName).insert(rows);
        if (insertErr && !String(insertErr.message || '').toLowerCase().includes('duplicate')) {
          return res.status(500).json({ error: `Không nạp được mẫu checklist: ${insertErr.message}` });
        }
        if (!insertErr) inserted = rows.length;
      }

      const { data: allRows, error: reloadErr } = await supabase
        .from(tableName)
        .select('*')
        .eq('dot_id', req.query.dot_id)
        .order('thu_tu', { ascending: true })
        .order('created_at', { ascending: true });
      if (reloadErr) {
        return res.status(500).json({ error: reloadErr.message });
      }
      return res.json({ success: true, inserted, items: allRows || [] });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Lỗi khi nạp mẫu checklist nghiệm thu.' });
    }
  });

  app.post('/api/nghiem-thu-checklist', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Supabase chưa được cấu hình.' });
    try {
      const parsed = parseChecklistCreateUpdateBody(req.body);
      if ('error' in parsed) return res.status(400).json({ error: parsed.error });

      const payload: Record<string, unknown> = { ...parsed.record, dot_id: req.query.dot_id };
      if (parsed.thuTu === undefined) {
        const maBoPhan = String(payload.ma_bo_phan);
        const dept = getDepartmentConfig(maBoPhan);
        const { data: maxRow } = await supabase
          .from(tableName)
          .select('thu_tu')
          .eq('dot_id', req.query.dot_id)
          .eq('ma_bo_phan', maBoPhan)
          .order('thu_tu', { ascending: false })
          .limit(1)
          .maybeSingle();
        const currentMax = Number(maxRow?.thu_tu);
        payload.thu_tu = Number.isFinite(currentMax)
          ? Math.trunc(currentMax) + 1
          : (dept?.order || 1) * 100 + 1;
      }

      const { data, error } = await supabase
        .from(tableName)
        .insert(payload)
        .select('*')
        .single();
      if (error) {
        return res.status(500).json({ error: `Không tạo được mục checklist: ${error.message}` });
      }
      return res.status(201).json({ success: true, item: data });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Lỗi khi tạo mục checklist nghiệm thu.' });
    }
  });

  app.put('/api/nghiem-thu-checklist/:id', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Supabase chưa được cấu hình.' });
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: 'Thiếu ID.' });
    try {
      const parsed = parseChecklistCreateUpdateBody(req.body);
      if ('error' in parsed) return res.status(400).json({ error: parsed.error });

      const { data, error } = await supabase
        .from(tableName)
        .update(parsed.record)
        .eq('id', id)
        .eq('dot_id', req.query.dot_id)
        .select('*')
        .maybeSingle();
      if (error) return res.status(500).json({ error: error.message });
      if (!data) return res.status(404).json({ error: 'Không tìm thấy mục checklist.' });
      return res.json({ success: true, item: data });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Lỗi khi cập nhật mục checklist.' });
    }
  });

  app.patch('/api/nghiem-thu-checklist/:id', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Supabase chưa được cấu hình.' });
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: 'Thiếu ID.' });
    try {
      const parsed = parseChecklistPatchBody(req.body);
      if ('error' in parsed) return res.status(400).json({ error: parsed.error });

      const { data, error } = await supabase
        .from(tableName)
        .update(parsed.patch)
        .eq('id', id)
        .eq('dot_id', req.query.dot_id)
        .select('*')
        .maybeSingle();
      if (error) return res.status(500).json({ error: error.message });
      if (!data) return res.status(404).json({ error: 'Không tìm thấy mục checklist.' });
      return res.json({ success: true, item: data });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Lỗi khi cập nhật trạng thái mục checklist.' });
    }
  });

  app.delete('/api/nghiem-thu-checklist/:id', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Supabase chưa được cấu hình.' });
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: 'Thiếu ID.' });
    try {
      const { data, error } = await supabase
        .from(tableName)
        .delete()
        .eq('id', id)
        .eq('dot_id', req.query.dot_id)
        .select('id')
        .maybeSingle();
      if (error) return res.status(500).json({ error: error.message });
      if (!data) return res.status(404).json({ error: 'Không tìm thấy mục checklist.' });
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Lỗi khi xóa mục checklist.' });
    }
  });
}
