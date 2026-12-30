import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { registerTraLaiKhoRoutes, loadReturnedByReport } from '../../src/features/tra-lai-kho/registerRoutes';
import { movementOf, scopeBalance } from '../../src/features/thong-ke-nvl/stockModel';
import { tonCuoiSauTra, tonSauTraKho, traKhoTheoDong } from '../../src/utils/soTronTraKho';
import { HEADER, KHO, makeApp, type Row } from './helpers/slipFakeDb';

// Bản in kéo theo logo .png mà Node không tự đọc được.
registerHooks({
  load: (url, context, nextLoad) =>
    url.endsWith('.png') ? { format: 'module', source: "export default 'logo.png'", shortCircuit: true } : nextLoad(url, context)
});
const { buildPhieuGiaoCaHtml } = await import('../../src/features/so-tron/printPhieuGiaoCa');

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
    lines: [{ ma_hang: code, so_luong: qty, don_vi: 'kg', don_gia: gia, src_loai: 'kho', src_id: kho, src_ten: kho, dich_dong_loai: 'may', dich_dong_id: may, ten_nvl_sx: `SX ${code}` }]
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
  /** Không truyền SL thực tế thì kho nhận đủ như yêu cầu. */
  const confirm = (id: string, extra: Row = {}) => api('post', '/:id/xac-nhan', {
    nguoi: 'Thủ kho',
    so_luong_thuc: s.db.yeu_cau_tra_kho.find(row => row.id === id)?.chi_tiet.map((row: Row) => String(row.so_luong)),
    ...extra
  }, { id });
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

test('không cần điền giá và phiếu không ghi giá; bấm hai lần chỉ sinh một phiếu', async () => {
  const s = await setup();
  const sent = await s.send([{ ma_nvl: 'A', kho: KHO, so_luong: 5 }]);
  const slips = s.db[HEADER].length;
  assert.equal((await s.confirm(sent.id)).status, 201);
  assert.equal(s.db[HEADER].at(-1)!.chi_tiet[0].don_gia, 0);
  assert.equal((await s.confirm(sent.id)).status, 409);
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

test('gửi từ Sổ trộn không kèm thời điểm trả và loại sản xuất: máy chủ tự điền', async () => {
  const s = await setup();
  const lines = [{ ma_nvl: 'A', kho: KHO, so_luong: 5 }];
  const sent = await s.send(lines, { loai_nhap: undefined, phan_xuong: undefined });
  assert.equal(sent.status, 201, JSON.stringify(sent.json));
  assert.deepEqual([s.db.yeu_cau_tra_kho[0].loai_nhap, s.db.yeu_cau_tra_kho[0].phan_xuong], ['Nhập lại từ máy giữa đợt', 'Đặc']);
  // Phiếu xuất cũ không ghi loại sản xuất: vẫn gửi và xác nhận được.
  s.db[HEADER].forEach(header => { header.phan_xuong = null; });
  const blank = await s.send(lines, { loai_nhap: undefined, phan_xuong: undefined });
  assert.equal(s.db.yeu_cau_tra_kho[1].phan_xuong, null);
  const done = await s.confirm(blank.id);
  assert.equal(done.status, 201, JSON.stringify(done.json));
});

test('cột Trả lại kho: trừ một lần, trùng mã chỉ trừ ở dòng cuối', () => {
  const rows = [{ ma_nvl: 'A', ton_cuoi_ca: 10 }, { ma_nvl: 'B', ton_cuoi_ca: 600 }, { ma_nvl: 'A', ton_cuoi_ca: 30 }];
  const report = { bang_ban_giao: rows, tra_kho: { A: 5.5, B: 200 } };
  assert.deepEqual(traKhoTheoDong(rows, report.tra_kho), [0, 200, 5.5]);
  assert.equal(tonCuoiSauTra(600, 200), 400);
  assert.equal(tonCuoiSauTra(600, 0), 600);
  // Tồn đầu ca sau bằng đúng Tồn cuối đang hiện.
  assert.deepEqual(rows.map(row => tonSauTraKho(report, row)), [10, 400, 24.5]);
});

test('phiếu giao ca chỉ in cột Trả lại kho khi có trả, số ô mỗi dòng khớp số cột', () => {
  const html = (traKho: number) => buildPhieuGiaoCaHtml({
    header: { tieuDeMay: 'M', kyHieu: '', lanBanHanh: '', ngayHieuLuc: '', gioTu: '6', gioDen: '18', ngay: '2026-12-03', soPhieu: '1', nguoiThucHien: '', tenMay: 'M' },
    vatTu: [{ key: '1', ma_nvl: 'A', ten_nvl: 'A', dvt: 'Kg', dinh_muc: '', ton_dau_ca: 1000, lay_trong_kho: 500, lan: ['900'], tong_su_dung: 900, tra_kho: traKho, ton_cuoi_ca: 600 - traKho }],
    giaoCaNote: '', thanhPham: [], hangLoi: [], suCoLuuY: '', chuKy: { thuKhoVatTu: '', truongCa: '', thuKhoThanhPham: '', keHoachSanXuat: '' }
  } as Parameters<typeof buildPhieuGiaoCaHtml>[0]);
  for (const [traKho, cells] of [[0, 8], [200, 9]]) {
    const table = html(traKho).split('data-keep-total="1"')[1].split('</table>')[0];
    assert.equal(table.includes('Trả lại<br>kho'), traKho > 0);
    assert.ok(table.startsWith(` data-cells="${cells}"`));
    assert.equal(table.split('<col ').length - 1, cells);
    assert.equal(table.split('<tr class="grid-row">')[1].split('</tr>')[0].split('<td').length - 1, cells);
    assert.ok(table.includes(traKho ? '400.0' : '600.0'));
  }
});

test('trả cuối đợt: giá kho gõ được ghi vào đúng dòng; trả giữa đợt bỏ qua giá; giá sai bị từ chối', async () => {
  const s = await setup();
  const last = () => s.db[HEADER].at(-1)!.chi_tiet.map((row: Row) => [row.don_gia, row.thanh_tien]);
  const price = (id: string, don_gia: unknown) => s.confirm(id, { don_gia });
  const end = await s.send([{ ma_nvl: 'A', kho: KHO, so_luong: 5 }, { ma_nvl: 'B', kho: KHO, so_luong: 2 }]);
  const slips = s.db[HEADER].length;
  assert.equal((await price(end.id, ['', '-1'])).status, 400);
  assert.equal(s.db[HEADER].length, slips);
  assert.equal((await price(end.id, ['', '12,000.5'])).status, 201);
  assert.deepEqual(last(), [[0, 0], [12000.5, 24001]]);
  const mid = await s.send([{ ma_nvl: 'A', kho: KHO, so_luong: 5 }], { loai_nhap: 'Nhập lại từ máy giữa đợt' });
  assert.equal((await price(mid.id, ['99'])).status, 201);
  assert.deepEqual(last(), [[0, 0]]);
});

test('SL thực tế và lý do kho điền: phiếu và tồn theo SL thực tế, dòng 0 không vào phiếu', async () => {
  const s = await setup();
  const sent = await s.send([{ ma_nvl: 'A', kho: KHO, so_luong: 5 }, { ma_nvl: 'B', kho: KHO, so_luong: 120.125 }]);
  const slips = s.db[HEADER].length;
  for (const so_luong_thuc of [undefined, ['5', ''], ['5', '-1'], ['5', 'abc'], ['0', '0']]) {
    assert.equal((await s.confirm(sent.id, { so_luong_thuc })).status, 400, JSON.stringify(so_luong_thuc));
  }
  assert.equal(s.db[HEADER].length, slips);
  const done = await s.confirm(sent.id, { so_luong_thuc: ['0', '118.5'], ly_do: 'Cân lại thiếu' });
  assert.equal(done.status, 201, JSON.stringify(done.json));
  const slip = s.db[HEADER].at(-1)!;
  assert.equal(slip.ly_do, 'Cân lại thiếu');
  assert.deepEqual(slip.chi_tiet.map((row: Row) => [row.ma_hang, row.so_luong]), [['B', 118.5]]);
  assert.deepEqual([s.ton('MAY01', 'A'), s.ton(KHO, 'B'), s.ton('MAY01', 'B')], [60, 218.5, 81.5]);
  assert.deepEqual(s.db.yeu_cau_tra_kho[0].chi_tiet.map((row: Row) => [row.so_luong, row.so_luong_thuc]), [[5, 0], [120.125, 118.5]]);
  // Phần thiếu vẫn còn tại máy theo Sổ trộn.
  assert.deepEqual([byCode(await s.source(), 'A').con_lai, byCode(await s.source(), 'B').con_lai], [30, 1.625]);
});

test('SL thực tế có dấu phẩy hàng nghìn; lý do trống thì dùng câu ghi sẵn', async () => {
  const s = await setup();
  s.db.so_tron[0].bang_ban_giao[0].ton_cuoi_ca = 2000;
  const sent = await s.send([{ ma_nvl: 'A', kho: KHO, so_luong: 50 }]);
  assert.equal((await s.confirm(sent.id, { so_luong_thuc: ['1,050.5'], ly_do: '  ' })).status, 201);
  const slip = s.db[HEADER].at(-1)!;
  assert.deepEqual([slip.chi_tiet[0].so_luong, slip.ly_do], [1050.5, 'Trả lại kho từ Máy 1']);
});

test('kho nhận vượt tồn Sổ trộn khi xác nhận; phiếu đó sửa lại được, phiếu lập tay vẫn bị chặn', async () => {
  const s = await setup();
  const sent = await s.send([{ ma_nvl: 'A', kho: KHO, so_luong: 30 }]);
  assert.equal((await s.confirm(sent.id, { so_luong_thuc: ['30.8'] })).status, 201);
  const slip = s.db[HEADER].at(-1)!;
  assert.equal(slip.chi_tiet[0].so_luong, 30.8);
  // Tồn còn lại không bị âm.
  assert.equal(byCode(await s.source(), 'A').con_lai, 0);
  const returned = await loadReturnedByReport(s.supabase, HEADER, () => false);
  assert.equal(tonSauTraKho({ tra_kho: Object.fromEntries(returned.get(R1) || []) }, { ma_nvl: 'A', ton_cuoi_ca: 30 }), 0);

  const body = (code: string, so_luong: string) => ({
    loai: 'nhap', ngay: '2026-12-04', caList: ['HC'], nguon_loai: 'may', nguon_id: 'MAY01', loai_nhap: 'Nhập lại từ máy cuối đợt', phan_xuong: 'Đặc',
    lines: [{ ma_hang: code, material_id: `${code}-${KHO}`, ten_nvl_sx: `SX ${code}`, don_vi: 'kg', so_luong, kho_dong: KHO, so_tron_id: R1, ngay_dong: '2026-12-03', ca_dong: 'HC' }]
  });
  const edited = await s.call('put', '/:id', { ...body('A', '30.8000'), ly_do: 'Sửa lý do' }, slip.id);
  assert.equal(edited.status, 200, JSON.stringify(edited.json));
  assert.match((await s.call('put', '/:id', body('A', '30.9000'), slip.id)).json.error, /chỉ còn 30.8/);
  // Cờ cho vượt tồn không nhận từ màn hình.
  assert.match((await s.call('post', '', { ...body('B', '121.0000'), overMachineStock: true })).json.error, /chỉ còn 120.125/);
});
