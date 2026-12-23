import assert from 'node:assert/strict';
import test from 'node:test';
import { danhSachPhieu, ganPhieuChoLenh, khoiTheoPhieu } from './tyLeTron';

const k = (id: string, ma_lenh_sx: string, ma_sp: string, gc = '') => ({
  dinh_muc_id: id, ma_lenh_sx, ma_sp, ten_sp: `Tên ${ma_sp}`, ten_phieu: `PTĐM - ${id}`, gc
});

test('một phiếu nhiều sản phẩm là một lựa chọn, phiếu gộp nhiều lệnh chỉ hiện một lần', () => {
  const nguon = [k('P1', 'L1', 'A'), k('P1', 'L1', 'B'), k('P2', 'L1,L2', 'A'), k('P3', 'L3', 'C')];
  assert.deepEqual(danhSachPhieu(nguon, [], ['L1', 'L2']), [
    { key: 'P1', ten: 'PTĐM - P1', lenh: ['L1'], sanPham: ['Tên A', 'Tên B'] },
    { key: 'P2', ten: 'PTĐM - P2', lenh: ['L1', 'L2'], sanPham: ['Tên A'] }
  ]);
});

test('chọn phiếu thì lấy hết sản phẩm của phiếu đó', () => {
  const nguon = [k('P1', 'L1', 'A'), k('P1', 'L1', 'B'), k('P2', 'L1', 'A')];
  assert.deepEqual(khoiTheoPhieu(nguon, [], ['L1'], ['P1']), nguon.slice(0, 2));
  assert.deepEqual(khoiTheoPhieu(nguon, [], ['L1'], []), []);
});

test('mở sổ cũ: ưu tiên phiếu hiện tại, phiếu đã xóa thì giữ bản đã lưu', () => {
  const nguon = [k('P1', 'L1', 'A', 'mới')];
  const daLuu = [k('P1', 'L1', 'A', 'cũ'), k('P2', 'L1', 'B', 'cũ')];
  assert.deepEqual(khoiTheoPhieu(nguon, daLuu, ['L1'], ['P1', 'P2']).map(x => [x.ma_sp, x.gc]), [['A', 'mới'], ['B', 'cũ']]);
});

test('lệnh chưa có phiếu: gắn phiếu của lệnh khác, đổi và bỏ được', () => {
  const danhMuc = [k('P1', 'L1', 'A'), k('P1', 'L1', 'B'), k('P2', 'L9', 'C')];
  const gan = ganPhieuChoLenh([], danhMuc, 'X', ['P1']);
  assert.deepEqual(gan.map(x => [x.ma_lenh_sx, x.ma_sp]), [['X', 'A'], ['X', 'B']]);
  // Lệnh L1 cũng đang chọn: phiếu dùng chung cho hai lệnh, không nhân đôi khối.
  assert.deepEqual(khoiTheoPhieu(danhMuc.slice(0, 2), gan, ['L1', 'X'], ['P1']).map(x => x.ma_lenh_sx), ['L1, X', 'L1, X']);
  const hai = ganPhieuChoLenh(gan, danhMuc, 'Y', ['P1', 'P2']);
  assert.deepEqual(hai.map(x => [x.ma_lenh_sx, x.ma_sp]), [['X, Y', 'A'], ['X, Y', 'B'], ['Y', 'C']]);
  assert.deepEqual(ganPhieuChoLenh(hai, danhMuc, 'X', []).map(x => x.ma_lenh_sx), ['Y', 'Y', 'Y']);
});
