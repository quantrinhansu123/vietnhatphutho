import assert from 'node:assert/strict';
import test from 'node:test';
import { registerTraLaiKhoRoutes, loadReturnedByReport } from '../../src/features/tra-lai-kho/registerRoutes';
import { movementOf, scopeBalance } from '../../src/features/thong-ke-nvl/stockModel';
import { tonSauTraKho } from '../../src/utils/soTronTraKho';
import { HEADER, KHO, makeApp, type Row } from './helpers/slipFakeDb';

const R1 = '11111111-1111-4111-8111-111111111111';
const R2 = '22222222-2222-4222-8222-222222222222';
const report = (id: string, ngay: string, lines: Row[]) => ({
  id, ngay, ca: 'HC', ma_may: 'MAY01', ten_may: 'Máy 1', created_at: `${ngay}T10:00:00Z`, bang_ban_giao: lines
});
const line = (code: string, ton: number, used: number) => ({ ma_nvl: code, material_id: `${code}-${KHO}`, ten_nvl_sx: `SX ${code}`, dvt: 'kg', ton_cuoi_ca: ton, tong_su_dung: used });

/** A đi từ hai kho, B chỉ từ Kho NVL chính; Sổ trộn còn A 30, B 120.125. */
async function setup() {
  const s = makeApp({ yeu_cau_tra_kho: [], so_tron: [report(R1, '2026-12-03', [line('A', 30, 30), line('B', 120.125, 79.875)])] });
  s.db.yeu_cau_tra_kho = [];
  s.db.nvl.push({ id: 'A-Kho PC', ma_npl: 'A', ten_nvl_sx: 'SX A', ten_kho: 'Kho PC', don_vi: 'kg', ton_dau_ky: 0 });
  const nhap = (code: string, qty: number, kho: string) => s.call('post', '', {
    loai: 'nhap', ngay: '2026-12-01', loai_nhap: 'Nhập kho từ Nhà cung cấp', nguon_loai: 'ncc', nguon_id: 'NCC1',
    lines: [{ ma_hang: code, material_id: `${code}-${kho}`, so_luong: qty, don_vi: 'kg', don_gia: 10, kho_dong: kho, ten_nvl_sx: `SX ${code}` }]
  });
  const xuat = (ngay: string, code: string, qty: number, kho: string, gia: number, may = 'MAY01') => s.call('post', '', {
    loai: 'xuat', ngay, loai_xuat: 'Xuất khác', phan_xuong: 'Đặc',
    lines: [{ ma_hang: code, so_luong: qty, don_vi: 'kg', don_gia: gia, id_dong_nhap_nguon: s.db.nhap.find(row => row.ma_npl === code && row.ten_kho === kho)!.id, src_loai: 'kho', src_id: kho, src_ten: kho, dich_dong_loai: 'may', dich_dong_id: may, ten_nvl_sx: `SX ${code}` }]
  });
  for (const result of [
    await nhap('A', 100, KHO), await nhap('A', 100, 'Kho PC'), await nhap('B', 300, KHO),
    await xuat('2026-12-01', 'A', 40, KHO, 11), await xuat('2026-12-02', 'A', 20, 'Kho PC', 12), await xuat('2026-12-02', 'B', 200, KHO, 13)
  ]) assert.equal(result.status, 201, JSON.stringify(result.json));

  registerTraLaiKhoRoutes(s.app, {
    supabase: s.supabase,
    tables: { request: 'yeu_cau_tra_kho', header: HEADER, soTron: 'so_tron', materials: 'nvl' },
    createSlip: s.createSlip, isMissingTable: () => false, normalizeKho: s.normalizeKho, today: () => '2026-12-04'
  });
  const api = async (verb: string, path: string, body: Row = {}, params: Row = {}, query: Row = {}) => {
    let status = 200; let json: any;
    const res: any = { status: (value: number) => { status = value; return res; }, json: (value: any) => { json = value; return res; } };
    await s.routes[`${verb} /api/yeu-cau-tra-kho${path}`]({ body, params, query }, res);
    return { status, json };
  };
  // Database thật tự điền các cột này.
  const send = async (lines: Row[], extra: Row = {}) => {
    const result = await api('post', '', { ma_may: 'MAY01', so_tron_id: R1, loai_nhap: 'Nhập lại từ máy cuối đợt', phan_xuong: 'Đặc', nguoi_yeu_cau: 'Trưởng ca', lines, ...extra });
    const saved = s.db.yeu_cau_tra_kho.at(-1);
    if (result.status === 201) Object.assign(saved!, { id: `33333333-3333-4333-8333-33333333333${s.db.yeu_cau_tra_kho.length}`, trang_thai: 'cho_xac_nhan' });
    return { ...result, id: saved?.id as string };
  };
  const confirm = (id: string, lo: unknown[] = []) => api('post', '/:id/xac-nhan', { nguoi: 'Thủ kho', lo }, { id });
  const source = async () => (await api('get', '/nguon', {}, {}, { ma_may: 'MAY01' })).json;
  return { ...s, api, send, confirm, source };
}
const byCode = (source: any, code: string) => source.lines.find((item: Row) => item.ma_nvl === code);

test('nguồn: chỉ các kho đã xuất cho máy, lần xuất mới nhất đứng đầu', async () => {
  const s = await setup();
  const source = await s.source();
  assert.equal(source.so_tron.id, R1);
  assert.equal(source.phan_xuong, 'Đặc');
  assert.deepEqual(byCode(source, 'A').kho.map((item: Row) => [item.kho, item.don_gia]), [['Kho PC', 12], [KHO, 11]]);
  assert.deepEqual(byCode(source, 'B').kho.map((item: Row) => item.kho), [KHO]);
});

test('gửi yêu cầu chưa đổi tồn; kho xác nhận thì nhập đúng kho và trừ tồn máy', async () => {
  const s = await setup();
  const before = [s.ton(KHO, 'A'), s.ton('Kho PC', 'A'), s.ton('MAY01', 'A'), s.ton(KHO, 'B'), s.ton('MAY01', 'B')];
  assert.deepEqual(before, [60, 80, 60, 100, 200]);
  const sent = await s.send([{ ma_nvl: 'A', kho: 'Kho PC', so_luong: 5 }, { ma_nvl: 'B', kho: KHO, so_luong: 120.125 }]);
  assert.equal(sent.status, 201, JSON.stringify(sent.json));
  assert.deepEqual([s.ton(KHO, 'A'), s.ton('Kho PC', 'A'), s.ton('MAY01', 'A'), s.ton(KHO, 'B'), s.ton('MAY01', 'B')], before);

  const done = await s.confirm(sent.id);
  assert.equal(done.status, 201, JSON.stringify(done.json));
  assert.deepEqual([s.ton(KHO, 'A'), s.ton('Kho PC', 'A'), s.ton('MAY01', 'A'), s.ton(KHO, 'B'), s.ton('MAY01', 'B')], [60, 85, 55, 220.125, 79.875]);
  const request = s.db.yeu_cau_tra_kho[0];
  const slip = s.db[HEADER].at(-1)!;
  assert.equal(request.trang_thai, 'da_xac_nhan');
  assert.equal(request.ma_phieu_nhap, slip.ma_phieu_chung);
  // Cộng trả vào đúng lô đã xuất từ từng kho, giá theo lô, không sinh lô mới.
  assert.deepEqual(slip.chi_tiet.map((item: Row) => [item.id_dong_nhap_nguon, item.don_gia]), [['A', 'Kho PC'], ['B', KHO]]
    .map(([code, kho]) => [s.db.nhap.find(row => row.ma_npl === code && row.ten_kho === kho && !row.id_dong_nhap_nguon)!.id, 10]));
  assert.equal(s.db.nhap.filter(row => row.ten_kho && !row.id_dong_nhap_nguon).length, 3);
  assert.equal(slip.loai_nhap, 'Nhập lại từ máy cuối đợt');
  assert.equal(String(slip.ngay).slice(0, 10), '2026-12-04');

  // Tab "Tồn & sử dụng": máy bị trừ phần trả, phần đã trộn giữ nguyên, tồn khớp Sổ trộn trừ phần trả.
  const moves = s.db[HEADER].flatMap(header => header.chi_tiet.map((item: Row) => movementOf(header, item)));
  const { rows } = scopeBalance(moves, s.db.so_tron as any, '2026-12-01', party => party.kind === 'may' && party.id === 'MAY01', value => value);
  const rowOf = (code: string) => rows.filter(item => item.code === code).map(item => [item.inbound, item.outbound, item.used, item.closing]);
  assert.deepEqual(rowOf('A'), [[60, 5, 30, 25]]);
  assert.deepEqual(rowOf('B'), [[200, 120.125, 79.875, 0]]);
});

test('không gửi quá phần còn lại, tính cả yêu cầu đang chờ; rút yêu cầu thì trả lại hạn mức', async () => {
  const s = await setup();
  const first = await s.send([{ ma_nvl: 'A', kho: KHO, so_luong: 20 }]);
  assert.equal(byCode(await s.source(), 'A').con_lai, 10);
  const over = await s.send([{ ma_nvl: 'A', kho: KHO, so_luong: 11 }]);
  assert.equal(over.status, 400);
  assert.match(over.json.error, /chỉ còn 10/);
  assert.equal((await s.api('post', '/:id/huy', { nguoi: 'Trưởng ca' }, { id: first.id })).status, 200);
  assert.equal(byCode(await s.source(), 'A').con_lai, 30);
  assert.equal((await s.confirm(first.id)).status, 409);
});

test('từ chối kho không xuất NVL đó, SL không hợp lệ và Sổ trộn cũ', async () => {
  const s = await setup();
  assert.match((await s.send([{ ma_nvl: 'B', kho: 'Kho PC', so_luong: 1 }])).json.error, /chỉ được trả về kho đã xuất/);
  assert.equal((await s.send([{ ma_nvl: 'A', kho: KHO, so_luong: 0 }])).status, 400);
  assert.equal((await s.send([])).status, 400);
  s.db.so_tron.push(report(R2, '2026-12-04', [line('A', 30, 0)]));
  assert.equal((await s.send([{ ma_nvl: 'A', kho: KHO, so_luong: 1 }])).status, 409);
  assert.equal(s.db.yeu_cau_tra_kho.length, 0);
});

test('không tìm được lô đã xuất thì bắt chọn; bấm hai lần chỉ sinh một phiếu', async () => {
  const s = await setup();
  const sent = await s.send([{ ma_nvl: 'A', kho: KHO, so_luong: 5 }]);
  const slips = s.db[HEADER].length;
  s.db.xuat.forEach(row => { row.id_dong_nhap_nguon = null; });
  const refused = await s.confirm(sent.id);
  assert.equal(refused.status, 400);
  assert.match(refused.json.error, /chọn lô/i);
  assert.equal((await s.confirm(sent.id, [{ lo_moi: true }])).status, 400);
  assert.equal(s.db[HEADER].length, slips);
  const id = s.db.nhap.find(row => row.ma_npl === 'A' && row.ten_kho === KHO)!.id;
  assert.equal((await s.confirm(sent.id, [{ id }])).status, 201);
  assert.equal(s.db[HEADER].at(-1)!.chi_tiet[0].id_dong_nhap_nguon, id);
  assert.equal((await s.confirm(sent.id, [{ id }])).status, 409);
  assert.equal(s.db[HEADER].length, slips + 1);
});

test('hai người xác nhận cùng lúc: phiếu của người sau bị hủy cả giao dịch', async () => {
  const s = await setup();
  const sent = await s.send([{ ma_nvl: 'A', kho: KHO, so_luong: 5 }]);
  const slips = s.db[HEADER].length;
  s.beforeCommit(() => { s.db.yeu_cau_tra_kho[0].trang_thai = 'da_xac_nhan'; });
  assert.equal((await s.confirm(sent.id)).status, 409);
  assert.equal(s.db[HEADER].length, slips);
  assert.equal(s.ton('MAY01', 'A'), 60);
});

test('kho từ chối phải có lý do và không đổi tồn', async () => {
  const s = await setup();
  const sent = await s.send([{ ma_nvl: 'A', kho: KHO, so_luong: 5 }]);
  assert.equal((await s.api('post', '/:id/tu-choi', { nguoi: 'Thủ kho' }, { id: sent.id })).status, 400);
  assert.equal((await s.api('post', '/:id/tu-choi', { nguoi: 'Thủ kho', ly_do: 'Bao rách' }, { id: sent.id })).status, 200);
  assert.equal(s.ton('MAY01', 'A'), 60);
  assert.equal(byCode(await s.source(), 'A').con_lai, 30);
});

test('tồn đầu ca sau trừ phần đã nhập lại; hủy phiếu nhập thì tính lại như cũ', async () => {
  const s = await setup();
  const sent = await s.send([{ ma_nvl: 'A', kho: KHO, so_luong: 5 }]);
  await s.confirm(sent.id);
  const carried = async () => {
    const returned = await loadReturnedByReport(s.supabase, HEADER, () => false);
    return tonSauTraKho({ tra_kho: Object.fromEntries(returned.get(R1) || []) }, { ma_nvl: 'A', ton_cuoi_ca: 30 });
  };
  assert.equal(await carried(), 25);
  s.db[HEADER].at(-1)!.trang_thai = 'huy';
  assert.equal(await carried(), 30);
  assert.equal(byCode(await s.source(), 'A').con_lai, 30);
  assert.equal((await s.api('get', '')).json.records[0].phieu_da_bo, true);
});
