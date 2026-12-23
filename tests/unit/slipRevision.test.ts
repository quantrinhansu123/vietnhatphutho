import assert from 'node:assert/strict';
import test from 'node:test';
import { SlipConflictError } from '../../src/features/xuat-nhap-tong-hop/slipTransaction';
import { isMachineOnlySlipRow, matchInboundRows, slipLegCode, stockEffectsOf } from '../../src/features/xuat-nhap-tong-hop/slipRevision';
import { HEADER, KHO, makeApp, type Row } from './helpers/slipFakeDb';

const nhapBody = (lines: Row[]) => ({
  loai: 'nhap', ngay: '2026-12-01', loai_nhap: 'Nhập kho từ Nhà cung cấp', nguon_loai: 'ncc', nguon_id: 'NCC1',
  lines: lines.map(line => ({ don_vi: 'kg', don_gia: 10, kho_dong: KHO, ten_nvl_sx: `SX ${line.ma_hang}`, ...line }))
});
const xuatBody = (lines: Row[], may = 'MAY01') => ({
  loai: 'xuat', ngay: '2026-12-02', loai_xuat: 'Xuất khác',
  lines: lines.map(line => ({ don_vi: 'kg', don_gia: 10, src_loai: 'kho', src_id: KHO, dich_dong_loai: 'may', dich_dong_id: may, ten_nvl_sx: `SX ${line.ma_hang}`, ...line }))
});

async function seeded() {
  const app = makeApp();
  const nhap = await app.call('post', '', nhapBody([{ ma_hang: 'A', so_luong: 100 }, { ma_hang: 'B', so_luong: 50 }, { ma_hang: 'C', so_luong: 20 }]));
  assert.equal(nhap.status, 201, JSON.stringify(nhap.json));
  const lot = (code: string) => app.db.nhap.find(row => row.ma_npl === code && row.ten_kho)!;
  const xuat = await app.call('post', '', xuatBody([
    { ma_hang: 'A', so_luong: 100, id_dong_nhap_nguon: lot('A').id }, { ma_hang: 'B', so_luong: 30, id_dong_nhap_nguon: lot('B').id }
  ]));
  assert.equal(xuat.status, 201, JSON.stringify(xuat.json));
  const [n, x] = app.db[HEADER];
  return { ...app, n, x, lot };
}

test('lưu lại phiếu xuất đã dùng hết tồn: không báo thiếu, tồn và số phiếu giữ nguyên', async () => {
  const s = await seeded();
  assert.equal(s.ton(KHO, 'A'), 0);
  const code = s.x.ma_phieu_xuat;
  const result = await s.call('put', '/:id', xuatBody(s.x.chi_tiet), s.x.id);
  assert.equal(result.status, 200, JSON.stringify(result.json));
  assert.deepEqual([s.ton(KHO, 'A'), s.ton('MAY01', 'A'), s.ton(KHO, 'B'), s.ton('MAY01', 'B')], [0, 100, 20, 30]);
  assert.equal(s.db[HEADER][1].ma_phieu_xuat, code);
  assert.equal(s.lot('A').so_luong_da_xuat, 100);
  assert.equal(s.db[HEADER][1].chi_tiet.length, 2);
});

test('sửa số lượng, đổi máy và bỏ dòng phiếu xuất: tồn kho, máy, lô theo số mới', async () => {
  const s = await seeded();
  const result = await s.call('put', '/:id', xuatBody([{ ...s.x.chi_tiet[0], so_luong: 40, dich_dong_id: 'MAY02' }], 'MAY02'), s.x.id);
  assert.equal(result.status, 200, JSON.stringify(result.json));
  assert.deepEqual([s.ton(KHO, 'A'), s.ton('MAY01', 'A'), s.ton('MAY02', 'A'), s.ton(KHO, 'B'), s.ton('MAY01', 'B')], [60, 0, 40, 50, 0]);
  assert.deepEqual([s.lot('A').so_luong_con, s.lot('B').so_luong_con], [60, 50]);
});

test('sửa phiếu xuất vượt tồn bị từ chối và không đổi gì', async () => {
  const s = await seeded();
  const before = s.ledger();
  const result = await s.call('put', '/:id', xuatBody([{ ...s.x.chi_tiet[0], so_luong: 101 }]), s.x.id);
  assert.equal(result.status, 400);
  assert.match(result.json.error, /chỉ còn 100/);
  assert.equal(s.ledger(), before);
});

test('xóa phiếu xuất: hàng về kho, máy và lô được trả lại', async () => {
  const s = await seeded();
  const result = await s.call('delete', '/:id', {}, s.x.id);
  assert.equal(result.status, 200, JSON.stringify(result.json));
  assert.deepEqual([s.ton(KHO, 'A'), s.ton('MAY01', 'A'), s.lot('A').so_luong_con], [100, 0, 100]);
  assert.equal(s.db[HEADER].length, 1);
  assert.ok(s.history.some(entry => entry.snapshot_cu.length === 2 && !entry.moi));
});

test('xóa phiếu nhập đã có hàng xuất đi bị từ chối; xóa phiếu xuất trước thì xóa được', async () => {
  const s = await seeded();
  const before = s.ledger();
  const refused = await s.call('delete', '/:id', {}, s.n.id);
  assert.equal(refused.status, 400);
  assert.match(refused.json.error, /đã được phiếu khác xuất/);
  assert.equal(s.ledger(), before);
  assert.equal((await s.call('delete', '/:id', {}, s.x.id)).status, 200);
  assert.equal((await s.call('delete', '/:id', {}, s.n.id)).status, 200);
  assert.deepEqual([s.db.nhap.length, s.db.xuat.length, s.db[HEADER].length], [0, 0, 0]);
});

test('hàng xuất không gắn lô vẫn chặn xóa / giảm phiếu nhập làm âm kho', async () => {
  const s = await seeded();
  s.db.xuat.forEach(row => { row.id_dong_nhap_nguon = null; });
  s.db.nhap.forEach(row => { row.so_luong_da_xuat = 0; });
  const refused = await s.call('delete', '/:id', {}, s.n.id);
  assert.equal(refused.status, 400);
  assert.match(refused.json.error, /sẽ bị âm 100/);
  const reduced = await s.call('put', '/:id', nhapBody([{ ...s.n.chi_tiet[0], so_luong: 90 }, s.n.chi_tiet[1], s.n.chi_tiet[2]]), s.n.id);
  assert.equal(reduced.status, 400);
  assert.match(reduced.json.error, /sẽ bị âm 10 /);
});

test('sửa phiếu nhập giữ id lô, phiếu xuất cũ vẫn trỏ đúng; không cho giảm dưới phần đã xuất', async () => {
  const s = await seeded();
  const id = s.lot('B').id;
  const [a, b, c] = s.n.chi_tiet;
  const ok = await s.call('put', '/:id', nhapBody([c, { ...b, so_luong: 35, don_gia: 12 }, a]), s.n.id);
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  assert.deepEqual([s.lot('B').id, s.lot('B').so_luong_da_xuat, s.lot('B').so_luong_con, s.lot('B').don_gia], [id, 30, 5, 12]);
  assert.equal(s.ton(KHO, 'B'), 5);
  const before = s.ledger();
  const refused = await s.call('put', '/:id', nhapBody([a, { ...b, so_luong: 29 }, c]), s.n.id);
  assert.equal(refused.status, 400);
  assert.match(refused.json.error, /đã được phiếu khác xuất 30/);
  assert.equal(s.ledger(), before);
});

test('ghi lỗi giữa chừng: sổ được trả về đúng như trước', async () => {
  const s = await seeded();
  const before = s.ledger();
  s.fail.insertXuat = true;
  assert.equal((await s.call('put', '/:id', xuatBody([{ ...s.x.chi_tiet[0], so_luong: 40 }]), s.x.id)).status, 500);
  assert.equal(s.ledger(), before);
  s.fail.updateHeader = true;
  assert.equal((await s.call('put', '/:id', xuatBody([{ ...s.x.chi_tiet[0], so_luong: 40 }]), s.x.id)).status, 500);
  assert.equal(s.ledger(), before);
  s.fail.deleteHeader = true;
  assert.equal((await s.call('delete', '/:id', {}, s.x.id)).status, 500);
  assert.equal(s.ledger(), before);
});

test('ghép lô ưu tiên dòng đã xuất và đúng giá', () => {
  const line = { ma_hang: 'A', ten_kho: KHO, so_luong: 10 };
  const rows = [{ id: '1', ma_npl: 'A', ten_kho: KHO, so_luong: 10, don_gia: 5 }, { id: '2', ma_npl: 'A', ten_kho: KHO, so_luong: 10, don_gia: 7 }];
  const { kept, blocked } = matchInboundRows(rows, [{ ...line, don_gia: 7 }, { ...line, don_gia: 5 }], new Map([['2', 4]]), String);
  assert.deepEqual([kept.map(row => row?.id), blocked], [['2', '1'], null]);
});

test('một phiếu chỉ dùng một số: kho thứ hai và vế máy mang hậu tố', () => {
  assert.deepEqual([0, 1, 2].map(i => slipLegCode('NKVT-202612-016', true, i)), ['NKVT-202612-016', 'NKVT-202612-016-2', 'NKVT-202612-016-3']);
  assert.deepEqual([0, 1].map(i => slipLegCode('NKVT-202612-016', false, i)), ['NKVT-202612-016-DU', 'NKVT-202612-016-DU2']);
});

test('nhập nhiều kho: các vế chung một số phiếu; sửa lại vẫn giữ số', async () => {
  const s = makeApp();
  const body = nhapBody([{ ma_hang: 'A', so_luong: 5 }, { ma_hang: 'B', so_luong: 7, kho_dong: 'Kho PC' }]);
  const saved = await s.call('post', '', body);
  assert.equal(saved.status, 201, JSON.stringify(saved.json));
  const [main, second, ...rest] = s.db[HEADER][0].ma_phieu_nhap.split(',');
  assert.deepEqual([second, rest, s.db[HEADER][0].ma_phieu_chung], [`${main}-2`, [], main]);
  s.db[HEADER][0].ma_phieu_nhap = `${main},N999`;
  s.db.nhap.filter(row => row.ma_phieu === second).forEach(row => { row.ma_phieu = 'N999'; });
  const edited = await s.call('put', '/:id', body, s.db[HEADER][0].id);
  assert.equal(edited.status, 200, JSON.stringify(edited.json));
  assert.equal(s.db[HEADER][0].ma_phieu_nhap, `${main},N999`);
});

test('ghi phiếu mới thất bại: không còn dòng nào, số phiếu không bị mất', async () => {
  const s = await seeded();
  const before = s.ledger(); const seqBefore = s.seq(); const headers = s.db[HEADER].length;
  s.fail.insertXuat = true;
  const body = xuatBody([{ ma_hang: 'B', so_luong: 1, id_dong_nhap_nguon: s.lot('B').id }]);
  assert.equal((await s.call('post', '', body)).status, 500);
  assert.deepEqual([s.ledger(), s.seq(), s.db[HEADER].length], [before, seqBefore, headers]);
});

test('lưu lại cùng khóa sau khi mất phản hồi: trả phiếu đã ghi, không ghi trùng', async () => {
  const s = await seeded();
  const body = { ...xuatBody([{ ma_hang: 'B', so_luong: 20, id_dong_nhap_nguon: s.lot('B').id }]), request_key: '11111111-1111-4111-8111-111111111111' };
  const first = await s.call('post', '', body);
  assert.equal(first.status, 201, JSON.stringify(first.json));
  const before = s.ledger();
  const again = await s.call('post', '', body);
  assert.equal(again.status, 200, JSON.stringify(again.json));
  assert.equal(again.json.record.ma_phieu_chung, first.json.record.ma_phieu_chung);
  assert.equal(s.ledger(), before);
});

test('phiếu bị người khác sửa giữa chừng: từ chối, không đổi gì', async () => {
  const s = await seeded();
  s.db[HEADER][1].updated_at = 'cũ';
  const before = s.ledger();
  s.beforeCommit(() => { s.db[HEADER][1].updated_at = 'mới'; });
  const result = await s.call('put', '/:id', xuatBody([{ ...s.x.chi_tiet[0], so_luong: 40 }]), s.x.id);
  assert.equal(result.status, 409, JSON.stringify(result.json));
  assert.equal(s.ledger(), before);
});

test('hủy phiếu: phiếu đảo mang số của phiếu bị hủy', async () => {
  const s = await seeded();
  const result = await s.call('post', '/:id/huy', {}, s.x.id);
  assert.equal(result.status, 200, JSON.stringify(result.json));
  assert.equal(s.db[HEADER][1].ma_phieu_xuat_huy, `${s.x.ma_phieu_chung}-HUY`);
});

test('chuyển hàng từ máy về kho: vế máy không gắn lô kho', async () => {
  const s = await seeded();
  const result = await s.call('post', '', xuatBody([{
    ma_hang: 'A', so_luong: 10, src_loai: 'may', src_id: 'MAY01', material_id: `A-${KHO}`, id_dong_nhap_nguon: s.lot('A').id,
    dich_dong_loai: 'kho', dich_dong_id: KHO, kho_dong: KHO
  }]));
  assert.equal(result.status, 201, JSON.stringify(result.json));
  const code = s.db[HEADER][2].ma_phieu_xuat;
  const leg = s.db.xuat.find(row => row.ma_phieu === code)!;
  assert.equal(isMachineOnlySlipRow(leg), true);
  assert.ok(!leg.id_dong_nhap_nguon);
  assert.equal(s.db[HEADER][2].ma_phieu_nhap, `${code}-DU`);
  assert.deepEqual([s.ton('MAY01', 'A'), s.ton(KHO, 'A')], [90, 10]);
});
