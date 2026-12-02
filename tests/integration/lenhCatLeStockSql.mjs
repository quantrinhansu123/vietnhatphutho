// Isolated PostgreSQL/WASM test, never connects to the project's live database.
// node tests/integration/lenhCatLeStockSql.mjs <absolute path to @electric-sql/pglite/dist/index.js>
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(pathToFileURL(process.argv[2]).href);
const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create table lenh_cat_le (
    id uuid primary key, ma_lenh text, ngay_cat date, trang_thai text default 'moi',
    san_pham jsonb, ma_phieu_xuat text, ma_phieu_nhap_tp text, ma_phieu_nhap_thua text,
    updated_at timestamptz default now()
  );
  create table phieu_nhap_kho (id uuid default gen_random_uuid(), ma_phieu text,
    ma_sp text, ten_sp text, ten_kho text, loai_phieu text, loai_kho text, so_luong numeric);
  create table phieu_xuat_kho (like phieu_nhap_kho including defaults);
  create table nhap_kho (id uuid default gen_random_uuid(), ma_sp text, ten_sp text, ten_kho text);
  create table bang_cat_le (id uuid default gen_random_uuid(), ma_lenh text, loai text, ma_amis text,
    kho text, so_luong numeric, constraint bang_cat_le_lenh_loai_ma_key unique(ma_lenh,loai,ma_amis));
`);
const migration = await readFile(new URL('../../supabase-lenh-cat-le-stock-actions.sql', import.meta.url), 'utf8');
await db.exec(migration);
await db.exec(migration); // rerunnable migration
const id = '11111111-1111-4111-8111-111111111111';
await db.query(`insert into lenh_cat_le(id,ma_lenh,san_pham) values ($1,'CL-TEST','[{}]')`, [id]);
await db.exec(`insert into phieu_nhap_kho(ma_phieu,ma_sp,ten_sp,ten_kho,loai_phieu,loai_kho,so_luong)
  values ('SEED','SP','Nguồn','Kho Đặc','nhap','san_pham',5)`);
const current = async () => (await db.query('select * from lenh_cat_le where id=$1', [id])).rows[0];
const commit = async (snapshot, actions, records, complete = false, catalog = [], bang = []) => {
  return db.query(`select commit_lenh_cat_le_stock($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) as record`, [
    id, { san_pham: snapshot.san_pham, updated_at: snapshot.updated_at },
    snapshot.kho_actions, snapshot.san_pham, actions, complete,
    [{ table: records[0]?.loai_phieu === 'nhap' ? 'phieu_nhap_kho' : 'phieu_xuat_kho', records }], catalog, bang,
    ['phieu_nhap_kho','phieu_xuat_kho'], ['san_pham']
  ]);
};
const record = (code, qty) => ({ ma_phieu: code, ma_sp: 'SP', ten_sp: 'Nguồn',
  ten_kho: 'Kho Đặc', loai_phieu: 'xuat', loai_kho: 'san_pham', so_luong: qty });
const snapshot = await current();
const ledger = { '0:nguon': { ma_phieu: 'PX-TEST', kho: 'Kho Đặc' } };
await commit(snapshot, ledger, [record('PX-TEST', 2)]);
assert.equal((await db.query('select sum(so_luong) as qty from phieu_xuat_kho')).rows[0].qty, '2');
await assert.rejects(commit(snapshot, ledger, [record('PX-TEST', 2)]), /vừa thay đổi/);
let saved = await current();
await assert.rejects(commit(saved, { ...ledger, '1:nguon': { ma_phieu: 'PX-OVER', kho: 'Kho Đặc' } },
  [record('PX-OVER', 4)]), /không đủ xuất/);
assert.equal((await db.query('select count(*) as n from phieu_xuat_kho')).rows[0].n, 1);
await assert.rejects(db.query('delete from lenh_cat_le where id=$1', [id]), /không được xóa/);
await assert.rejects(db.exec(`update lenh_cat_le set trang_thai='huy'`), /không được sửa/);
await assert.rejects(db.exec(`delete from phieu_xuat_kho where ma_phieu='PX-TEST'`), /không được sửa/);
// A late failure rolls back the slip too, leaving the old ledger intact.
await assert.rejects(commit(saved, { ...ledger, '1:nguon': { ma_phieu: 'PX-FAIL', kho: 'Kho Đặc' } },
  [record('PX-FAIL', 1)], false, [], [
    { ma_lenh: 'CL-TEST', loai: 'nguon', dong_index: 0, ma_amis: 'SP' },
    { ma_lenh: 'CL-TEST', loai: 'nguon', dong_index: 0, ma_amis: 'SP' }
  ]), /duplicate key/);
assert.equal((await db.query('select count(*) as n from phieu_xuat_kho')).rows[0].n, 1);
assert.deepEqual((await current()).kho_actions, ledger);
const finalLedger = { ...ledger, '0:cat_1': { ma_phieu: 'PN-TEST', kho: 'Kho cắt lẻ' } };
await commit(await current(), finalLedger, [{
  ma_phieu: 'PN-TEST', ma_sp: 'MOI', ten_sp: 'Cắt', ten_kho: 'Kho cắt lẻ',
  loai_phieu: 'nhap', loai_kho: 'san_pham', so_luong: 3
}], false, [{ ma_sp: 'MOI', ten_sp: 'Cắt', ten_kho: 'Kho cắt lẻ' }], [
  { ma_lenh: 'CL-TEST', loai: 'nguon', dong_index: 0, ma_amis: 'SP', so_luong: 2 },
  { ma_lenh: 'CL-TEST', loai: 'cat_1', dong_index: 0, ma_amis: 'MOI', so_luong: 3 },
  { ma_lenh: 'CL-TEST', loai: 'cat_1', dong_index: 1, ma_amis: 'MOI', so_luong: 1 }
]);
assert.equal((await db.query(`select so_luong from phieu_nhap_kho where ma_phieu='PN-TEST'`)).rows[0].so_luong, '3');
assert.equal((await db.query('select count(*) as n from nhap_kho')).rows[0].n, 1);
assert.equal((await db.query('select count(*) as n from bang_cat_le')).rows[0].n, 3);
const projection = (await db.query('select to_jsonb(b) as r from bang_cat_le b')).rows.map(row => row.r);
await commit(await current(), finalLedger, [], true, [], projection);
assert.equal((await current()).trang_thai, 'hoan_thanh');
console.log('PASS: migration rerun, atomic commit, stale retry, insufficient stock, mutation guards, late rollback, approval without duplicate.');
await db.close();
