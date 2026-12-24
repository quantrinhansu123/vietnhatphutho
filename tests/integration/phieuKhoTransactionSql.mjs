// PostgreSQL/WASM trong bộ nhớ, không bao giờ nối vào database thật.
// node tests/integration/phieuKhoTransactionSql.mjs <đường dẫn tuyệt đối tới @electric-sql/pglite/dist/index.js>
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(pathToFileURL(process.argv[2]).href);
const db = new PGlite();
const sql = name => readFile(new URL(`../../${name}`, import.meta.url), 'utf8');
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table phieu_nhap_kho (id uuid primary key default gen_random_uuid(), created_at timestamptz default now(), ma_phieu text,
    loai_phieu text default 'nhap', ngay_phieu date, ma_npl text, so_luong numeric, ca_list text[], ten_kho text, id_dong_nhap_nguon uuid);
  create table phieu_xuat_kho (like phieu_nhap_kho including all);
  create table phieu_xuat_nhap_kho (like phieu_nhap_kho including all);
  create table phieu_nhap_xuat_tong_hop (id uuid primary key default gen_random_uuid(), ma_phieu_chung text, ma_phieu_xuat text,
    chi_tiet jsonb, trang_thai text default 'hoan_thanh', updated_at timestamptz default now());
  create table phieu_xuat_nhap_kho_lich_su (id uuid primary key default gen_random_uuid(), ma_phieu text not null,
    snapshot_cu jsonb not null default '[]', snapshot_moi jsonb not null default '[]');
`);
for (const file of ['supabase-nvl-lo-ton-counter.sql', 'supabase-nvl-slip-number.sql', 'supabase-thanh-pham-slip-number.sql']) await db.exec(await sql(file));
const requests = await sql('supabase-yeu-cau-tra-kho.sql');
await db.exec(requests);
await db.exec(requests);
const migration = await sql('supabase-phieu-kho-transaction.sql');
await db.exec(migration);
await db.exec(migration); // chạy lại được

const write = async (ops, key = randomUUID()) =>
  (await db.query('select ghi_phieu_kho_transaction($1,$2) as r', [key, JSON.stringify(ops)])).rows[0].r;
const state = async () => JSON.stringify(await Promise.all(
  ['phieu_nhap_kho', 'phieu_xuat_kho', 'phieu_nhap_xuat_tong_hop', 'phieu_xuat_nhap_kho_lich_su', 'nvl_slip_counters', 'phieu_kho_giao_dich']
    .map(async t => (await db.query(`select * from ${t} order by 1`)).rows)));
const T = '@@SO_PHIEU_1@@';
const code = { op: 'code', token: T, loai: 'xuat', ngay: '2026-12-22', catalog: 'nvl' };
const lot = randomUUID();
await write([{ op: 'insert', table: 'phieu_nhap_kho', rows: [{ id: lot, ma_phieu: 'NK', ma_npl: 'A', so_luong: 10 }] }]);
const issue = (qty, header = {}) => [
  code,
  { op: 'insert', table: 'phieu_xuat_kho', optional: ['dot'], rows: [
    { id: randomUUID(), ma_phieu: T, loai_phieu: 'xuat', ma_npl: 'A', so_luong: qty, ca_list: ['HC', '12C1'], id_dong_nhap_nguon: lot, dot: 1 },
    { id: randomUUID(), ma_phieu: `${T}-2`, loai_phieu: 'xuat', ma_npl: 'B', so_luong: 1 }] },
  { op: 'history', table: 'phieu_xuat_nhap_kho_lich_su', row: { ma_phieu: T, snapshot_cu: [] }, moi: { ma_phieu: T, tables: ['phieu_nhap_kho', 'phieu_xuat_kho'] } },
  { op: 'insert', table: 'phieu_nhap_xuat_tong_hop', rows: [{ ma_phieu_chung: T, ma_phieu_xuat: `${T},${T}-2`, chi_tiet: [{ a: 1 }], ...header }] }
];
const lotUsed = async () => Number((await db.query('select so_luong_da_xuat as u from phieu_nhap_kho where id=$1', [lot])).rows[0].u);

// Ghi đủ mọi bảng, số phiếu thay đúng chỗ, lô được trừ.
const key = randomUUID();
const saved = await write(issue(4), key);
assert.equal(saved.codes[T], 'XKVT-202612-001');
assert.equal(saved.results[3][0].ma_phieu_xuat, 'XKVT-202612-001,XKVT-202612-001-2');
assert.deepEqual(saved.results[1][0].ca_list, ['HC', '12C1']);
assert.equal(saved.results[2][0].snapshot_moi.length, 1);
assert.equal(await lotUsed(), 4);

// Gửi lại cùng khóa: trả kết quả cũ, không ghi thêm.
let before = await state();
assert.deepEqual(await write(issue(4), key), saved);
assert.equal(await state(), before);

// Lỗi ở bước đầu, giữa hay cuối đều trả nguyên trạng, kể cả bộ đếm số phiếu.
await assert.rejects(write(issue(7)), /vuot ton lo/);
await assert.rejects(write(issue(1, { cot_la: 1 })), /thiếu cột cot_la/);
await assert.rejects(write([...issue(1), { op: 'insert', table: 'nhap_kho', rows: [{ ma_sp: 'x' }] }]), /chưa có/);
await assert.rejects(write([...issue(1), { op: 'insert', table: 'nhan_su', rows: [{ a: 1 }] }]), /Không được ghi bảng/);
await assert.rejects(write([{ op: 'delete', table: 'phieu_xuat_kho', where: {} }]), /Thiếu điều kiện/);
await assert.rejects(write([{ op: 'delete', table: 'phieu_xuat_kho', where: { ma_phieu: '' } }]), /Thiếu điều kiện/);
assert.equal(await state(), before);

// Sửa phiếu: xóa dòng cũ rồi ghi lại; header đã đổi thì từ chối và dòng cũ còn nguyên.
const header = (await db.query('select id, updated_at::text from phieu_nhap_xuat_tong_hop')).rows[0];
const edit = expect => [
  { op: 'delete', table: 'phieu_xuat_kho', where: { ma_phieu: 'XKVT-202612-001' } },
  { op: 'insert', table: 'phieu_xuat_kho', rows: [{ ma_phieu: 'XKVT-202612-001', loai_phieu: 'xuat', ma_npl: 'A', so_luong: 9, id_dong_nhap_nguon: lot }] },
  { op: 'update', table: 'phieu_nhap_xuat_tong_hop', where: { id: header.id }, expect, set: { trang_thai: 'huy' }, one: true }
];
await assert.rejects(write(edit({ updated_at: '2020-01-01T00:00:00Z' })), error => error.code === '40001');
assert.equal(await state(), before);
await write(edit({ updated_at: header.updated_at }));
assert.equal(await lotUsed(), 9);

// Bảng phụ chưa có thì bỏ qua khi được phép; số tiếp theo liên tục dù đã lỗi nhiều lần.
const next = await write([code, { op: 'insert', table: 'nhap_kho', rows: [{ ma_sp: 'x' }], skip_missing_table: true }]);
assert.deepEqual([next.codes[T], next.results[1]], ['XKVT-202612-002', null]);

// Trả lại kho: phiếu nhập và trạng thái yêu cầu ghi cùng lúc; xác nhận lần hai không ghi gì thêm.
const request = (await db.query(`insert into yeu_cau_tra_kho (so_tron_id, ngay, ca, ma_may, loai_nhap, chi_tiet, nguoi_yeu_cau)
  values (gen_random_uuid(), '2026-12-22', 'HC', 'MAY01', 'Nhập lại từ máy cuối đợt', '[{"ma_nvl":"A"}]', 'x') returning id`)).rows[0].id;
const confirmReturn = [
  { ...code, loai: 'nhap' },
  { op: 'insert', table: 'phieu_nhap_kho', rows: [{ ma_phieu: T, ma_npl: 'A', so_luong: 1 }] },
  { op: 'update', table: 'yeu_cau_tra_kho', where: { id: request }, expect: { trang_thai: 'cho_xac_nhan' },
    set: { trang_thai: 'da_xac_nhan', nguoi_xu_ly: 'kho', xu_ly_luc: '2026-12-22T01:00:00Z', ma_phieu_nhap: T }, one: true }
];
const confirmed = await write(confirmReturn);
assert.equal((await db.query('select ma_phieu_nhap as m from yeu_cau_tra_kho')).rows[0].m, confirmed.codes[T]);
before = await state();
await assert.rejects(write(confirmReturn), error => error.code === '40001');
assert.equal(await state(), before);

// Khóa công khai của web không gọi thẳng được hàm ghi.
for (const role of ['anon', 'authenticated']) {
  await db.exec(`set role ${role}`);
  await assert.rejects(db.query('select * from yeu_cau_tra_kho'), /permission denied/);
  await assert.rejects(write([code]), /permission denied/);
  await db.exec('reset role');
}
// Nhập lại: cộng trả vào lô gốc; sửa (xóa rồi ghi lại) và xóa đều khớp; view đối soát rỗng.
{
  const goc = randomUUID(); const tra = randomUUID(); const x = randomUUID();
  const con = async () => Number((await db.query('select so_luong_con as c from phieu_nhap_kho where id=$1', [goc])).rows[0].c);
  const lech = async () => (await db.query('select * from v_nvl_lo_ton_lech where id=$1', [goc])).rows.length;
  const xuat = { op: 'insert', table: 'phieu_xuat_kho', rows: [{ id: x, ma_phieu: 'XR', loai_phieu: 'xuat', ma_npl: 'R', so_luong: 100, id_dong_nhap_nguon: goc }] };
  const nhapLai = qty => ({ op: 'insert', table: 'phieu_nhap_kho', rows: [{ id: tra, ma_phieu: 'NR', loai_phieu: 'nhap', ma_npl: 'R', so_luong: qty, id_dong_nhap_nguon: goc }] });
  await write([{ op: 'insert', table: 'phieu_nhap_kho', rows: [{ id: goc, ma_phieu: 'NG', loai_phieu: 'nhap', ma_npl: 'R', so_luong: 100 }] }, xuat, nhapLai(40)]);
  assert.deepEqual([await con(), await lech()], [40, 0]);
  await write([{ op: 'delete', table: 'phieu_xuat_kho', where: { ma_phieu: 'XR' } }, xuat]);
  assert.deepEqual([await con(), await lech()], [40, 0]);
  await write([{ op: 'delete', table: 'phieu_nhap_kho', where: { ma_phieu: 'NR' } }, nhapLai(25)]);
  assert.deepEqual([await con(), await lech()], [25, 0]);
  await db.exec(await sql('supabase-nvl-lo-ton-counter.sql'));
  assert.deepEqual([await con(), await lech()], [25, 0]);
  await write([{ op: 'delete', table: 'phieu_nhap_kho', where: { ma_phieu: 'NR' } }]);
  assert.deepEqual([await con(), await lech()], [0, 0]);
}

console.log('phieu kho transaction SQL: OK');
process.exit(0);
