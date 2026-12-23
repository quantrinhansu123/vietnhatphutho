import assert from 'node:assert/strict';
import test from 'node:test';
import { boKhoiKhoi, congLan, datTongTay, docTongTay, tongSuDungDong, tongTayHieuLuc, type TongTay } from './tongSuDung';

type Dong = { lan: string[]; tong_tay?: TongTay };
const sp = ['A', 'A', 'B'];
const dong = (...lan: string[]): Dong => ({ lan });

test('tự cộng các lần', () => {
  assert.equal(tongSuDungDong(dong('1,000', '25.5', ''), sp), 1025.5);
  assert.equal(congLan(['10', '20', '30'], [0, 1]), 30);
});

test('sửa tay từng khối, cộng đúng tổng cả dòng', () => {
  const a = datTongTay(dong('10', '20', '30'), 'A', [0, 1], '28', sp);
  assert.equal(tongSuDungDong(a, sp), 58);
  const b = datTongTay(a, 'B', [2], '35', sp);
  assert.equal(tongSuDungDong(b, sp), 63);
});

test('xóa trống hoặc gõ đúng tổng thì trở lại tự tính', () => {
  const a = datTongTay(dong('10', '20', ''), 'A', [0, 1], '28', sp);
  assert.equal(datTongTay(a, 'A', [0, 1], '', sp).tong_tay, undefined);
  assert.equal(datTongTay(a, 'A', [0, 1], '30', sp).tong_tay, undefined);
});

test('đổi kg hoặc sản phẩm của một lần thì bỏ số sửa tay, thêm lần trống thì giữ', () => {
  const a = datTongTay(dong('10', '20', ''), 'A', [0, 1], '28', sp);
  assert.equal(tongSuDungDong({ ...a, lan: ['10', '25', ''] }, sp), 35);
  assert.equal(tongSuDungDong(a, ['B', 'A', 'B']), 30);
  assert.equal(tongSuDungDong({ ...a, lan: [...a.lan, ''] }, [...sp, 'A']), 28);
});

test('lưu rồi đọc lại vẫn còn hiệu lực', () => {
  const a = datTongTay(dong('10', '20.125', ''), 'A', [0, 1], '28', sp);
  const lai = { lan: [10, 20.125, 0], tong_tay: docTongTay(JSON.parse(JSON.stringify(a.tong_tay))) };
  assert.ok(tongTayHieuLuc(lai, sp));
  assert.equal(tongSuDungDong(lai, sp), 28);
  assert.equal(docTongTay({ goc: 1 }), undefined);
});

test('bỏ NVL khỏi một khối thì số sửa tay của khối khác còn nguyên', () => {
  const sp = ['A', 'B'];
  const row = datTongTay({ lan: ['10', '20'] }, 'B', [1], '25', sp);
  const sau = boKhoiKhoi(row, 'A', new Set([0]), sp);
  assert.deepEqual(sau.lan, ['', '20']);
  assert.equal(tongSuDungDong(sau, sp), 25);
});
