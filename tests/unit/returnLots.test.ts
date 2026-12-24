import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReturnLotPool, isReturnLoaiNhap, planReturnLots } from '../../src/features/xuat-nhap-tong-hop/returnLots';
import { HEADER, KHO, makeApp, type Row } from './helpers/slipFakeDb';

const nhap = (ngay: string, lines: Row[]) => ({
  loai: 'nhap', ngay, loai_nhap: 'Nhập kho từ Nhà cung cấp', nguon_loai: 'ncc', nguon_id: 'NCC1',
  lines: lines.map(line => ({ don_vi: 'kg', kho_dong: KHO, ten_nvl_sx: `SX ${line.ma_hang}`, ...line }))
});
const xuat = (ngay: string, lines: Row[], may = 'MAY01') => ({
  loai: 'xuat', ngay, loai_xuat: 'Xuất khác',
  lines: lines.map(line => ({ don_vi: 'kg', don_gia: 99, src_loai: 'kho', src_id: KHO, dich_dong_loai: 'may', dich_dong_id: may, ten_nvl_sx: `SX ${line.ma_hang}`, ...line }))
});
const tra = (lines: Row[], may = 'MAY01', loai = 'Nhập lại từ máy cuối đợt') => ({
  loai: 'nhap', ngay: '2026-12-05', loai_nhap: loai, nguon_loai: 'may', nguon_id: may,
  lines: lines.map(line => ({ don_vi: 'kg', don_gia: 0, kho_dong: KHO, ten_nvl_sx: `SX ${line.ma_hang}`, ...line }))
});

/** A có hai lô: cũ 100 giá 10, mới 50 giá 20; đã xuất 30 lô cũ rồi (phiếu sau) 40 lô cũ + 50 lô mới cho MAY01. */
async function setup() {
  const s = makeApp();
  const ok = async (verb: string, path: string, body: Row, id = '') => {
    const result = await s.call(verb, path, body, id);
    assert.ok(result.status < 300, JSON.stringify(result.json));
    return result.json.record as Row;
  };
  await ok('post', '', nhap('2026-12-01', [{ ma_hang: 'A', so_luong: 100, don_gia: 10 }]));
  await ok('post', '', nhap('2026-12-02', [{ ma_hang: 'A', so_luong: 50, don_gia: 20 }, { ma_hang: 'B', so_luong: 60, don_gia: 5 }]));
  const lot = (code: string, price: number) => s.db.nhap.find(row => row.ma_npl === code && row.don_gia === price && !row.id_dong_nhap_nguon)!;
  const cu = lot('A', 10).id; const moi = lot('A', 20).id;
  await ok('post', '', xuat('2026-12-03', [{ ma_hang: 'A', so_luong: 30, id_dong_nhap_nguon: cu }]));
  const x2 = await ok('post', '', xuat('2026-12-04', [
    { ma_hang: 'A', so_luong: 40, id_dong_nhap_nguon: cu }, { ma_hang: 'A', so_luong: 50, id_dong_nhap_nguon: moi }
  ]));
  const con = (id: string) => s.db.nhap.find(row => row.id === id)!.so_luong_con;
  const lots = () => s.db.nhap.filter(row => row.ten_kho && !row.id_dong_nhap_nguon).length;
  return { ...s, ok, cu, moi, con, lots, x2 };
}
const header = (s: { db: Record<string, Row[]> }) => s.db[HEADER].at(-1)!;

test('tự cộng trả vào lô đã xuất, lô mới nhất trước, giữ giá lô, không sinh lô mới', async () => {
  const s = await setup();
  const before = s.lots();
  await s.ok('post', '', tra([{ ma_hang: 'A', so_luong: 60, don_gia: 777, quy_doi_kg: 60 }]));
  assert.deepEqual(header(s).chi_tiet.map((line: Row) => [line.id_dong_nhap_nguon, line.so_luong, line.don_gia, line.thanh_tien, line.quy_doi_kg]),
    [[s.moi, 50, 20, 1000, 50], [s.cu, 10, 10, 100, 10]]);
  assert.deepEqual([s.con(s.moi), s.con(s.cu), s.lots(), s.ton(KHO, 'A'), s.ton('MAY01', 'A')], [50, 40, before, 90, 60]);
  // Lần trả sau chỉ còn phần chưa trả của lô cũ.
  await s.ok('post', '', tra([{ ma_hang: 'A', so_luong: 60 }]));
  assert.deepEqual(header(s).chi_tiet.map((line: Row) => [line.id_dong_nhap_nguon, line.so_luong]), [[s.cu, 60]]);
  assert.equal(s.con(s.cu), 100);
});

test('không có phiếu xuất tới máy: bắt chọn lô; chọn rồi thì vào đúng lô đó', async () => {
  const s = await setup();
  const before = s.ledger();
  for (const body of [tra([{ ma_hang: 'B', so_luong: 5 }]), tra([{ ma_hang: 'A', so_luong: 5 }], 'MAY02'), tra([{ ma_hang: 'A', so_luong: 121 }])]) {
    const refused = await s.call('post', '', body);
    assert.equal(refused.status, 400, JSON.stringify(refused.json));
    assert.match(refused.json.error, /chọn lô/);
  }
  assert.equal(s.ledger(), before);
  const lotB = s.db.nhap.find(row => row.ma_npl === 'B')!.id;
  await s.ok('post', '', tra([{ ma_hang: 'B', so_luong: 5, id_dong_nhap_nguon: lotB }]));
  assert.equal(s.con(lotB), 65);
  assert.equal(header(s).chi_tiet[0].don_gia, 5);
  const wrong = await s.call('post', '', tra([{ ma_hang: 'A', so_luong: 5, id_dong_nhap_nguon: lotB }]));
  assert.equal(wrong.status, 400);
  assert.match(wrong.json.error, /chọn lại lô/);
});

test('lô mới chỉ khi kho chưa có lô nào và người dùng xác nhận', async () => {
  const s = await setup();
  assert.equal((await s.call('post', '', tra([{ ma_hang: 'C', so_luong: 5, don_gia: 8 }]))).status, 400);
  await s.ok('post', '', tra([{ ma_hang: 'C', so_luong: 5, don_gia: 8, lo_moi: true }]));
  assert.deepEqual([header(s).chi_tiet[0].don_gia, header(s).chi_tiet[0].id_dong_nhap_nguon], [8, undefined]);
  // Đã có lô thì cờ lô mới không lách được quy tắc.
  assert.equal((await s.call('post', '', tra([{ ma_hang: 'B', so_luong: 5, don_gia: 8, lo_moi: true }]))).status, 400);
});

test('sửa phiếu nhập lại: lô theo số mới; hàng trả đã xuất tiếp thì không cho bớt, hủy, xóa', async () => {
  const s = await setup();
  const r = await s.ok('post', '', tra([{ ma_hang: 'A', so_luong: 20 }]));
  await s.ok('put', '/:id', tra([{ ma_hang: 'A', so_luong: 35 }]), r.id);
  assert.deepEqual([s.con(s.moi), s.db.nhap.filter(row => row.id_dong_nhap_nguon).length], [35, 1]);
  await s.ok('post', '', xuat('2026-12-06', [{ ma_hang: 'A', so_luong: 30, id_dong_nhap_nguon: s.moi }], 'MAY02'));
  const before = s.ledger();
  // Kho vẫn còn lô khác nên tồn tổng không âm; phải chặn theo lô.
  for (const [verb, path, body] of [['put', '/:id', tra([{ ma_hang: 'A', so_luong: 20 }])], ['post', '/:id/huy', {}], ['delete', '/:id', {}]] as const) {
    const refused = await s.call(verb, path, body, r.id);
    assert.equal(refused.status, 400, `${verb} ${JSON.stringify(refused.json)}`);
    assert.match(refused.json.error, /đã được xuất tiếp/);
  }
  assert.equal(s.ledger(), before);
  await s.ok('put', '/:id', { ...tra([{ ma_hang: 'A', so_luong: 35 }]), ghi_chu: 'chỉ sửa ghi chú' }, r.id);
  assert.equal(s.con(s.moi), 5);
});

test('xóa và hủy phiếu nhập lại trả lô về như trước', async () => {
  const s = await setup();
  const r = await s.ok('post', '', tra([{ ma_hang: 'A', so_luong: 20 }]));
  await s.call('delete', '/:id', {}, r.id);
  assert.equal(s.con(s.moi), 0);
  const r2 = await s.ok('post', '', tra([{ ma_hang: 'A', so_luong: 20 }]));
  assert.equal((await s.call('post', '/:id/huy', {}, r2.id)).status, 200);
  assert.equal(s.con(s.moi), 0);
  // Phiếu đã hủy không chiếm hạn mức trả.
  await s.ok('post', '', tra([{ ma_hang: 'A', so_luong: 50 }]));
  assert.equal(s.con(s.moi), 50);
});

test('hủy phiếu xuất: hàng về đúng lô và phiếu đó không còn được tính là đã xuất', async () => {
  const s = await setup();
  const before = s.lots();
  const cancelled = await s.call('post', '/:id/huy', {}, s.x2.id);
  assert.equal(cancelled.status, 200, JSON.stringify(cancelled.json));
  assert.deepEqual([s.con(s.moi), s.con(s.cu), s.lots()], [50, 70, before]);
  assert.equal((await s.call('post', '', tra([{ ma_hang: 'A', so_luong: 31 }]))).status, 400);
  await s.ok('post', '', tra([{ ma_hang: 'A', so_luong: 30 }]));
  assert.equal(s.con(s.cu), 100);
});

test('phiếu nhập gốc còn hàng trả trỏ tới thì không xóa được, sửa vẫn giữ phần đã trả', async () => {
  const s = await setup();
  await s.ok('post', '', tra([{ ma_hang: 'A', so_luong: 50 }]));
  const origin = s.db[HEADER].find(row => row.ngay === '2026-12-02')!;
  assert.equal((await s.call('delete', '/:id', {}, origin.id)).status, 400);
  await s.ok('put', '/:id', { ...nhap('2026-12-02', origin.chi_tiet), ghi_chu: 'x' }, origin.id);
  assert.equal(s.con(s.moi), 50);
});

test('phiếu nhập lại cũ (không gắn lô) sửa được và giữ lô riêng', async () => {
  const s = await setup();
  const r = await s.ok('post', '', tra([{ ma_hang: 'C', so_luong: 5, don_gia: 0, lo_moi: true }]));
  delete header(s).chi_tiet[0].lo_moi;
  const id = s.db.nhap.find(row => row.ma_npl === 'C')!.id;
  await s.ok('put', '/:id', tra([{ ma_hang: 'C', so_luong: 4 }]), r.id);
  const row = s.db.nhap.find(item => item.ma_npl === 'C')!;
  assert.deepEqual([row.id, row.so_luong, row.id_dong_nhap_nguon ?? null], [id, 4, null]);
});

test('xem trước dùng cùng quy tắc với lúc lưu', async () => {
  const s = await setup();
  const { json } = await s.call('post', '/lo-nhap-lai', { ma_may: 'MAY01', lines: [{ ma_hang: 'A', ten_nvl_sx: 'SX A', ten_kho: KHO }] });
  assert.deepEqual(json.pools[0].da_xuat.map((lot: Row) => [lot.id, lot.chua_tra, lot.don_gia]), [[s.moi, 50, 20], [s.cu, 70, 10]]);
});

test('các dòng chung lô chia nhau hạn mức; phế và thành phẩm không phải nhập lại', () => {
  const pool = buildReturnLotPool([{ id: 'l', ma_phieu: 'N', don_gia: 1 }], [{ id_dong_nhap_nguon: 'l', so_luong: 10, ma_phieu: 'X' }], new Map([['l', 4]]));
  const plans = planReturnLots([{ pool, qty: 4 }, { pool, qty: 3 }]);
  assert.deepEqual(plans.map(plan => [plan.problem, plan.known]), [['', 4], ['chon_lo', 2]]);
  assert.deepEqual(['Nhập lại từ máy giữa đợt', 'Nhập lại phế băm xuất cho máy tạo hạt (khi chưa tạo hạt xong)', 'Nhập phế của các máy sóng, rỗng, đặc', 'Nhập thành phẩm từ máy băm', ''].map(isReturnLoaiNhap),
    [true, true, false, false, false]);
});
