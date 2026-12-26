import assert from 'node:assert/strict';
import test from 'node:test';
import { checkExtraRows, hasHeaderGuide, normalizeGuideUrl, parseGuideItems } from '../../src/features/huong-dan-man-hinh/logic';
import { registerHuongDanManHinhRoutes } from '../../src/features/huong-dan-man-hinh/registerRoutes';

test('link: thêm https, giữ http/https, chặn scheme khác', () => {
  assert.equal(normalizeGuideUrl('  '), '');
  assert.equal(normalizeGuideUrl('docs.google.com/a?b=1'), 'https://docs.google.com/a?b=1');
  assert.equal(normalizeGuideUrl('http://localhost:3003/x'), 'http://localhost:3003/x');
  assert.equal(normalizeGuideUrl('example.com:8080/x'), 'https://example.com:8080/x');
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'xem file', 'abc']) assert.equal(normalizeGuideUrl(bad), null, bad);
});

test('danh sách rỗng hoặc link sai bị từ chối', () => {
  assert.ok('error' in parseGuideItems([]));
  assert.match((parseGuideItems([{ muc: 'Đơn bán', url: 'abc' }]) as { error: string }).error, /Đơn bán/);
});

function setup(options: { signedIn?: boolean; error?: any } = {}) {
  const routes: Record<string, any> = {};
  const app: any = { get: (p: string, h: any) => { routes.get = h; }, put: (p: string, h: any) => { routes.put = h; } };
  const upserts: any[] = [];
  const deletes: any[] = [];
  const supabase = {
    from: () => ({
      select: () => ({ eq: async () => ({ data: [{ muc: '', url: 'https://a.vn/', ghi_chu: 'x' }], error: options.error ?? null }) }),
      upsert: async (rows: any, opts: any) => { upserts.push({ rows, opts }); return { error: options.error ?? null }; },
      delete: () => ({ eq: (_c: string, screen: string) => ({ in: async (_m: string, names: string[]) => { deletes.push({ screen, names }); return { error: null }; } }) })
    })
  };
  registerHuongDanManHinhRoutes(app, {
    supabase, isMissingTable: error => error?.code === 'PGRST205', isSignedIn: () => options.signedIn ?? true
  });
  const call = async (verb: string, manHinh: string, body = {}) => {
    let status = 200; let json: any;
    const res: any = { status: (v: number) => { status = v; return res; }, json: (v: any) => { json = v; return res; } };
    await routes[verb]({ params: { manHinh }, body }, res);
    return { status, json };
  };
  return { call, upserts, deletes };
}

test('lưu: upsert theo màn hình + mục, cần đăng nhập', async () => {
  const s = setup();
  const saved = await s.call('put', 'don-hang', { items: [{ muc: 'Đơn bán', url: 'a.vn' }] });
  assert.equal(saved.status, 200);
  assert.equal(s.upserts[0].opts.onConflict, 'man_hinh,muc');
  assert.equal(s.upserts[0].rows[0].man_hinh, 'don-hang');
  assert.equal(s.upserts[0].rows[0].url, 'https://a.vn/');

  assert.equal((await s.call('put', 'so-tron', { items: [{ muc: '', url: 'a.vn', ghi_chu: 'n' }] })).status, 200);
  assert.equal(s.upserts[1].rows[0].man_hinh, 'so-tron');

  const anonymous = setup({ signedIn: false });
  assert.equal((await anonymous.call('put', 'don-hang', { items: [{ muc: '', url: '' }] })).status, 401);
  assert.equal(anonymous.upserts.length, 0);
});

test('dòng tự thêm: kiểm tra tên, xóa đúng dòng bị bỏ', async () => {
  const row = (muc: string, url = '') => ({ id: muc, muc, url });
  assert.deepEqual(checkExtraRows([row(' Đơn mẫu ', 'a.vn'), row('')], ['Đơn bán']), { items: [{ muc: 'Đơn mẫu', url: 'a.vn', ghi_chu: '' }] });
  assert.ok('error' in checkExtraRows([row('', 'a.vn')], []));
  assert.ok('error' in checkExtraRows([row('đơn bán')], ['Đơn bán']));

  const s = setup();
  await s.call('put', 'don-hang', { items: [{ muc: 'B', url: '' }], removed: ['A', 'B', ''] });
  assert.deepEqual(s.deletes, [{ screen: 'don-hang', names: ['A'] }]);
  await s.call('put', 'don-hang', { items: [{ muc: 'B', url: '' }] });
  assert.equal(s.deletes.length, 1);
});

test('màn hình lạ trả 404; thiếu bảng thì chỉ rõ file SQL', async () => {
  assert.equal((await setup().call('get', 'khac')).status, 404);
  assert.equal((await setup().call('get', 'materials')).status, 200);
  assert.ok(hasHeaderGuide('materials') && !hasHeaderGuide('orders') && !hasHeaderGuide('factory-kho'));
  const missing = await setup({ error: { code: 'PGRST205' } }).call('get', 'khach-hang');
  assert.equal(missing.status, 503);
  assert.match(missing.json.error, /supabase-huong-dan-man-hinh\.sql/);
});
