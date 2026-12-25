import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeExportLines } from '../../src/features/xuat-nhap-tong-hop/mergeExportLines';
import { HEADER, KHO, makeApp, type Row } from './helpers/slipFakeDb';

const line = (patch: Row): Row => ({
  ma_hang: 'A', ten_nvl_sx: 'SX A', don_vi: 'kg', src_loai: 'kho', src_id: KHO, dich_dong_loai: 'may', dich_dong_id: 'MAY01', so_luong: 1, don_gia: 0, ...patch
});
const xuat = (lines: Row[]) => ({ loai: 'xuat', ngay: '2026-12-02', loai_xuat: 'Xuất khác', lines });
const nhap = (lines: Row[]) => ({
  loai: 'nhap', ngay: '2026-12-01', loai_nhap: 'Nhập kho từ Nhà cung cấp', nguon_loai: 'ncc', nguon_id: 'NCC1',
  lines: lines.map(item => ({ don_vi: 'kg', kho_dong: KHO, ...item }))
});

test('gộp 3 dòng tách theo lô thành 1 dòng, giữ tổng tiền phiếu cũ và chi phí kèm', () => {
  const kem = [{ ten: 'Bốc xếp', don_gia: 5, thanh_tien: 5 }];
  const merged = mergeExportLines([
    line({ so_luong: 922, quy_doi_kg: 922, don_gia: 10, thanh_tien: 9220, id_dong_nhap_nguon: 'l1', chi_phi_kem_theo: kem }),
    line({ so_luong: 2, quy_doi_kg: 2, don_gia: 0, thanh_tien: 0, id_dong_nhap_nguon: 'l2' }),
    line({ so_luong: 950, quy_doi_kg: 950, don_gia: 20, thanh_tien: 19000, id_dong_nhap_nguon: 'l3' })
  ]) as Row[];
  assert.equal(merged.length, 1);
  assert.deepEqual([merged[0].so_luong, merged[0].quy_doi_kg, merged[0].thanh_tien, merged[0].chi_phi_kem_theo], [1874, 1874, 28220, kem]);
  assert.ok(!('id_dong_nhap_nguon' in merged[0]));
});

test('không gộp khác tên sản xuất, khác kho lấy hoặc khác nơi đến', () => {
  assert.equal(mergeExportLines([line({}), line({ ten_nvl_sx: 'SX khác' }), line({ src_id: 'Kho PC' }), line({ dich_dong_id: 'MAY02' })]).length, 4);
});

test('lưu phiếu xuất gửi 3 dòng cùng NVL: phiếu và sổ kho chỉ có 1 dòng, tồn đúng', async () => {
  const s = makeApp();
  assert.equal((await s.call('post', '', nhap([{ ma_hang: 'A', ten_nvl_sx: 'SX A', so_luong: 922 }, { ma_hang: 'A', ten_nvl_sx: 'SX A', so_luong: 1000 }]))).status, 201);
  const saved = await s.call('post', '', xuat([922, 2, 950].map(so_luong => line({ so_luong, id_dong_nhap_nguon: s.db.nhap[0].id }))));
  assert.equal(saved.status, 201, JSON.stringify(saved.json));
  assert.deepEqual(s.db[HEADER][1].chi_tiet.map((row: Row) => row.so_luong), [1874]);
  assert.deepEqual(s.db.xuat.map(row => [row.so_luong, row.id_dong_nhap_nguon]), [[1874, null]]);
  assert.deepEqual([s.ton(KHO, 'A'), s.ton('MAY01', 'A')], [48, 1874]);
  assert.equal((await s.call('post', '', xuat([line({ so_luong: 49 })]))).status, 400);
});

test('tồn đầu ở danh mục đã có phiếu «Tồn đầu» thì không cộng hai lần', async () => {
  const s = makeApp();
  s.db.nvl.forEach(row => { if (row.ma_npl === 'A' || row.ma_npl === 'B') row.ton_dau_ky = 100; });
  s.db.nhap.push({ id: 'dau', ma_phieu: 'N0', loai_phieu: 'nhap', ma_npl: 'A', ten_nvl_sx: 'SX A', ten_kho: KHO, so_luong: 100, ly_do: 'Tồn đầu tháng 12/2026' });
  const refused = await s.call('post', '', xuat([line({ so_luong: 101 })]));
  assert.equal(refused.status, 400);
  assert.match(refused.json.error, /chỉ còn 100/);
  assert.equal((await s.call('post', '', xuat([line({ so_luong: 100 })]))).status, 201);
  // B chưa có phiếu tồn đầu: vẫn xuất được theo số ở danh mục.
  assert.equal((await s.call('post', '', xuat([line({ ma_hang: 'B', ten_nvl_sx: 'SX B', so_luong: 100 })]))).status, 201);
});

test('một mã có hai tên sản xuất: tồn xét riêng từng tên', async () => {
  const s = makeApp({ nvl: ['Xám', 'Vàng'].map(ten => ({ id: `id-${ten}`, ma_npl: 'A', ten_npl: ten, ten_nvl_sx: ten, ten_kho: KHO, don_vi: 'kg', ton_dau_ky: 0 })) }, true);
  s.db.nhap.push(...[['Xám', 10], ['Vàng', 90]].map(([ten, so_luong]) => ({
    id: `n-${ten}`, ma_phieu: 'N0', loai_phieu: 'nhap', ma_npl: 'A', ten_nvl_sx: ten, ten_kho: KHO, so_luong, id_danh_muc: `id-${ten}`, loai_danh_muc: 'kho_nvl'
  })));
  const refused = await s.call('post', '', xuat([line({ ten_nvl_sx: 'Xám', so_luong: 11 })]));
  assert.equal(refused.status, 400, JSON.stringify(refused.json));
  assert.match(refused.json.error, /chỉ còn 10 /);
  assert.equal((await s.call('post', '', xuat([line({ ten_nvl_sx: 'Xám', so_luong: 10 }), line({ ten_nvl_sx: 'Vàng', so_luong: 90 })]))).status, 201);
  assert.equal(s.db.xuat.length, 2);
});
