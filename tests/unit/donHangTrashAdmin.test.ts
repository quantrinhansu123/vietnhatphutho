import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { hasFullMenuAccess, PRIMARY_ADMIN_USERNAME } from '../../src/features/nhan-su/menuViews';
import { buildLenhCodesByOrder, orderCodeKey, orderLockedMessage } from '../../src/utils/orderLenhLock';
import { signSoTronToken, verifySoTronToken } from '../../src/features/so-tron/soTronToken';

// Chạy handler thực với kho dữ liệu giả lập; không khởi động server hoặc ghi Supabase.
const source = ts.createSourceFile('server.ts', fs.readFileSync(new URL('../../server.ts', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
const functions = new Map<string, string>();
const routes = new Map<string, string>();
function visit(node: ts.Node) {
  if (ts.isFunctionDeclaration(node) && node.name) functions.set(node.name.text, node.getText(source));
  if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.arguments[0] && ts.isStringLiteral(node.arguments[0]) && node.arguments[1]) {
    routes.set(`${node.expression.name.text} ${node.arguments[0].text}`, node.arguments[1].getText(source));
  }
  ts.forEachChild(node, visit);
}
visit(source);

const SECRET = 'test-secret';
const STAFF = [
  { id: '1', ten_dang_nhap: 'sep', chuc_vu: 'Quản trị viên' },
  { id: '2', ten_dang_nhap: 'quandoc', chuc_vu: 'Quản đốc' },
  { id: '3', ten_dang_nhap: 'cu', chuc_vu: 'Quản trị', deleted_at: '2026-01-01' },
  { id: '4', ten_dang_nhap: '%', chuc_vu: 'Nhân viên' }
];
const tokenFor = (id: string, username: string, secret = SECRET) =>
  signSoTronToken({ id, username, name: username, roles: ['ADMIN'], ca: '' }, secret);

async function invoke(route: string, token: string, query: Record<string, string> = {}, staffError = false, lenhRows: Record<string, unknown>[] | null = []) {
  const writes: string[] = [];
  const from = (table: string) => {
    if (table === 'nhan_su') {
      const chain = { select: () => chain, ilike: () => chain, limit: async () => (staffError ? { data: null, error: { message: 'x' } } : { data: STAFF, error: null }) };
      return chain;
    }
    if (table === 'lenh_sx') {
      const chain = { select: () => chain, order: () => chain, range: async () => (lenhRows ? { data: lenhRows, error: null } : { data: null, error: { message: 'x' } }) };
      return chain;
    }
    const result = { data: { id: 'o1', ma_don_hang: 'DH001' }, error: null };
    const chain: any = { eq: () => chain, is: () => chain, select: () => chain, maybeSingle: async () => result, then: (ok: any) => ok({ data: [{ id: 'o1' }], error: null }) };
    return {
      select: () => chain,
      delete: () => { writes.push('delete'); return chain; },
      update: (value: any) => { writes.push(value.deleted_at === null ? 'restore' : 'soft'); return chain; }
    };
  };
  const context = vm.createContext({
    console, hasFullMenuAccess, verifySoTronToken, supabase: { from },
    buildLenhCodesByOrder, orderCodeKey, orderLockedMessage,
    SUPABASE_ORDERS_TABLE: 'don_hang', SUPABASE_PRODUCTION_ORDERS_TABLE: 'lenh_sx', soTronJwtSecret: () => SECRET
  });
  const names = ['readSoTronActorReq', 'denyUnlessOrderAdmin', 'pickStaffField', 'isStaffDeletedRow', 'orderSoftDeleteMissingColumnHint', 'loadLenhCodesByOrder', 'orderLockedByLenhError'];
  const code = `${names.map(name => functions.get(name)).join('\n')}\n(${routes.get(route)})`;
  const run = vm.runInContext(ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText, context);
  let status = 200;
  const res = { status(value: number) { status = value; return res; }, json() { return res; } };
  await run({ params: { id: 'o1' }, query, body: {}, headers: token ? { authorization: `Bearer ${token}` } : {} }, res);
  return { status, writes };
}

const DELETE = 'delete /api/don-hang/:id';
const RESTORE = 'post /api/don-hang/:id/restore';

for (const [label, route, query, write] of [
  ['khôi phục', RESTORE, {}, 'restore'],
  ['xóa vĩnh viễn', DELETE, { hard: '1' }, 'delete']
] as const) {
  test(`${label}: quản trị viên được phép`, async () => {
    assert.deepEqual(await invoke(route, tokenFor('admin', PRIMARY_ADMIN_USERNAME), query), { status: 200, writes: [write] });
    assert.deepEqual(await invoke(route, tokenFor('1', 'sep'), query), { status: 200, writes: [write] });
  });
  test(`${label}: chặn người khác, không ghi dữ liệu`, async () => {
    assert.deepEqual(await invoke(route, '', query), { status: 401, writes: [] });
    assert.deepEqual(await invoke(route, tokenFor('admin', PRIMARY_ADMIN_USERNAME, 'sai-khoa'), query), { status: 401, writes: [] });
    // Quản đốc có vai ADMIN trong token sổ trộn nhưng không phải Quản trị viên.
    assert.deepEqual(await invoke(route, tokenFor('2', 'quandoc'), query), { status: 403, writes: [] });
    assert.deepEqual(await invoke(route, tokenFor('3', 'cu'), query), { status: 403, writes: [] });
    assert.deepEqual(await invoke(route, tokenFor('4', '%'), query), { status: 403, writes: [] });
    assert.deepEqual(await invoke(route, tokenFor('1', 'sep'), query, true), { status: 500, writes: [] });
  });
}

test('xóa mềm ở danh sách thường giữ nguyên như cũ', async () => {
  assert.deepEqual(await invoke(DELETE, ''), { status: 200, writes: ['soft'] });
});

const ADMIN = tokenFor('admin', PRIMARY_ADMIN_USERNAME);
const PATCH = 'patch /api/don-hang/:id';
const LENH = [{ ma_lenh_sx: 'LSX1', ma_don_hang: 'DH009, dh001', san_pham: '[]' }];

test('đơn đã có lệnh: chặn sửa, xóa mềm, xóa vĩnh viễn; không ghi dữ liệu', async () => {
  for (const [route, query] of [[PATCH, {}], [DELETE, {}], [DELETE, { hard: '1' }]] as const) {
    assert.deepEqual(await invoke(route, ADMIN, query, false, LENH), { status: 409, writes: [] });
    // Không đọc được lệnh thì không cho ghi.
    assert.deepEqual(await invoke(route, ADMIN, query, false, null), { status: 500, writes: [] });
  }
});

test('đơn chưa có lệnh vẫn xóa được, đơn đã xóa vẫn khôi phục được dù có lệnh', async () => {
  const other = [{ ma_lenh_sx: 'LSX2', ma_don_hang: 'DH0010', san_pham: '[{"ma_don_hang":"DH0011"}]' }];
  assert.deepEqual(await invoke(DELETE, '', {}, false, other), { status: 200, writes: ['soft'] });
  assert.deepEqual(await invoke(RESTORE, ADMIN, {}, false, LENH), { status: 200, writes: ['restore'] });
});

test('nhận mã đơn từ đầu lệnh gộp và từng dòng, khớp đúng mã', () => {
  const map = buildLenhCodesByOrder([
    { ma_lenh_sx: 'A', ma_don_hang: 'DH1, DH2', san_pham: '[{"ma_don_hang":"DH3"},{"ma_don_hang":"-"}]' },
    { ma_lenh_sx: 'B', ma_don_hang: null, san_pham: [{ ma_don_hang: 'dh1' }] },
    { ma_lenh_sx: 'C', ma_don_hang: '', san_pham: 'hỏng' }
  ]);
  assert.deepEqual(Object.fromEntries(map), { dh1: ['A', 'B'], dh2: ['A'], dh3: ['A'] });
});
