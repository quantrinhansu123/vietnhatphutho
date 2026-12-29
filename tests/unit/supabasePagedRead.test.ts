/** npx tsx --test tests/unit/supabasePagedRead.test.ts */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { pagedReadFetch } from '../../src/utils/supabasePagedRead';

const TOTAL = 2345;

/** PostgREST giả: cắt 1.000 dòng mỗi lần như máy chủ thật. */
function fakeClient() {
  const calls: URL[] = [];
  const inner: typeof fetch = async input => {
    const url = new URL(String(input));
    calls.push(url);
    const offset = Number(url.searchParams.get('offset') || 0);
    const limit = Math.min(Number(url.searchParams.get('limit') || 1000), 1000);
    const rows = Array.from({ length: Math.max(0, Math.min(limit, TOTAL - offset)) }, (_, i) => ({ id: offset + i }));
    return new Response(JSON.stringify(rows), {
      status: 200,
      headers: { 'content-type': 'application/json', 'content-range': `${offset}-${offset + rows.length - 1}/${TOTAL}` }
    });
  };
  const client = createClient('https://example.supabase.co', 'key', {
    global: { fetch: pagedReadFetch(inner, ['phieu_nhap_kho']) }
  });
  return { client, calls };
}

describe('pagedReadFetch', () => {
  it('đọc đủ dòng khi xin .limit(50000), thêm id vào thứ tự', async () => {
    const { client, calls } = fakeClient();
    const { data, count } = await client
      .from('phieu_nhap_kho')
      .select('*', { count: 'exact' })
      .order('ngay_phieu', { ascending: true })
      .limit(50000);
    assert.equal(data?.length, TOTAL);
    assert.equal(new Set(data?.map(row => row.id)).size, TOTAL);
    assert.equal(count, TOTAL);
    assert.equal(calls.length, 3);
    assert.equal(calls[0].searchParams.get('order'), 'ngay_phieu.asc,id.asc');
  });

  it('đọc đủ khi không đặt limit, dừng đúng ở limit nhỏ hơn tổng', async () => {
    assert.equal((await fakeClient().client.from('phieu_nhap_kho').select('*')).data?.length, TOTAL);
    assert.equal((await fakeClient().client.from('phieu_nhap_kho').select('*').limit(1500)).data?.length, 1500);
  });

  it('giữ nguyên truy vấn nhỏ, phân trang sẵn có và bảng khác', async () => {
    for (const run of [
      (c: ReturnType<typeof fakeClient>['client']) => c.from('phieu_nhap_kho').select('*').limit(10),
      (c: ReturnType<typeof fakeClient>['client']) => c.from('phieu_nhap_kho').select('*').range(1000, 1999),
      (c: ReturnType<typeof fakeClient>['client']) => c.from('khach_hang').select('*')
    ]) {
      const { client, calls } = fakeClient();
      await run(client);
      assert.equal(calls.length, 1);
      assert.equal(calls[0].searchParams.get('order'), null);
    }
  });
});
