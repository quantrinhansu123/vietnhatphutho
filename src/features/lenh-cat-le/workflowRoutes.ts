import type { Express } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';

export function registerCutWorkflowRoutes(app: Express, db: SupabaseClient) {
  const table = 'quy_trinh_cat_le';

  app.get('/api/quy-trinh-cat-le', async (_req, res) => {
    const { data, error } = await db.from(table).select('workflows, revision').eq('id', 1).maybeSingle();
    if (error) return res.status(503).json({ error: 'Không đọc được quy trình cắt lẻ.' });
    return res.json(data ?? { workflows: null, revision: null });
  });

  app.put('/api/quy-trinh-cat-le', async (req, res) => {
    const { workflows, revision } = req.body ?? {};
    const validSteps = (steps: unknown) => Array.isArray(steps) && steps.length <= 100 &&
      steps.every(step => step && typeof step.id === 'string' && step.id.length > 0 && step.id.length <= 100 &&
        typeof step.title === 'string' && step.title.length <= 300 &&
        typeof step.note === 'string' && step.note.length <= 30000) &&
      new Set(steps.map(step => step.id)).size === steps.length;
    if (!validSteps(workflows?.manual) || !validSteps(workflows?.system) ||
      (revision !== null && (!Number.isSafeInteger(revision) || revision < 1 || revision >= 2147483647))) {
      return res.status(400).json({ error: 'Dữ liệu quy trình không hợp lệ.' });
    }
    const values = {
      workflows: { manual: workflows.manual, system: workflows.system },
      revision: revision === null ? 1 : revision + 1,
      updated_at: new Date().toISOString()
    };
    const write = revision === null
      ? db.from(table).insert({ id: 1, ...values })
      : db.from(table).update(values).eq('id', 1).eq('revision', revision);
    const { data, error } = await write.select('revision').maybeSingle();
    if (error?.code === '23505' || (!error && !data)) {
      return res.status(409).json({ error: 'Quy trình đã được thay đổi ở phiên khác. Bản chỉnh sửa của bạn vẫn lưu trên trình duyệt.' });
    }
    if (error) return res.status(503).json({ error: 'Không lưu được quy trình vào Supabase.' });
    return res.json(data);
  });
}
