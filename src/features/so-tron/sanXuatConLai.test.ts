import assert from 'node:assert/strict';
import test from 'node:test';
import { lenhDaSanXuatDu, tinhSanXuatConLai } from './sanXuatConLai.ts';

const LENH = 'LSX-DH145';
const MA = 'STD05-TRÀ-5li*1.22m';
const lenh = [
  { maLenh: LENH, maSp: MA, tenSp: 'TRÀ-5li-1.22m-30m-ECO', dat: 3 },
  { maLenh: LENH, maSp: MA, tenSp: 'TRÀ-5li-1.22m-3.56m-ECO', dat: 27 },
  { maLenh: LENH, maSp: 'XANH', tenSp: 'XDT-8li', dat: 7 }
];

test('sản phẩm chung mã chỉ trừ đúng dòng được nhập', () => {
  const { rows, chuaKhop } = tinhSanXuatConLai(
    lenh,
    [{ maLenh: LENH, maSp: MA, tenSp: 'TRÀ-5li-1.22m-3.56m-ECO', soLuong: '10' }],
    []
  );
  assert.deepEqual(rows.map(r => r.daSanXuat), [0, 10, 0]);
  assert.deepEqual(rows.map(r => r.conLai), [3, 17, 7]);
  assert.equal(chuaKhop, 0);
});

test('cộng phiếu khác với phiếu đang nhập, vượt SL đặt thì còn lại 0 và báo dư', () => {
  const dong = { maLenh: LENH, maSp: 'XANH', tenSp: 'XDT-8li' };
  const { rows } = tinhSanXuatConLai(lenh, [{ ...dong, soLuong: '5' }], [{ ...dong, soLuong: 4 }]);
  assert.equal(rows[2].daSanXuat, 9);
  assert.equal(rows[2].phieuKhac, 4);
  assert.equal(rows[2].conLai, 0);
  assert.equal(rows[2].du, 2);
});

test('tên đã đổi: khớp theo mã khi mã là duy nhất, mã trùng nhiều dòng thì báo chưa khớp', () => {
  const { rows, chuaKhop } = tinhSanXuatConLai(
    lenh,
    [
      { maLenh: LENH, maSp: 'xanh', tenSp: 'tên cũ', soLuong: '2' },
      { maLenh: LENH, maSp: MA, tenSp: 'tên cũ', soLuong: '1' }
    ],
    []
  );
  assert.equal(rows[2].conLai, 5);
  assert.equal(chuaKhop, 1);
});

test('hai dòng giống hệt nhau không cộng trùng; lệnh khác không tính', () => {
  const doi = [
    { maLenh: LENH, maSp: 'A', tenSp: 'a', dat: 3 },
    { maLenh: LENH, maSp: 'A', tenSp: 'a', dat: 4 }
  ];
  const { rows } = tinhSanXuatConLai(
    doi,
    [{ maLenh: LENH, maSp: 'A', tenSp: 'a', soLuong: '5' }],
    [{ maLenh: 'LSX-KHAC', maSp: 'A', tenSp: 'a', soLuong: '9' }]
  );
  assert.deepEqual(rows.map(r => r.daSanXuat), [3, 2]);
});

test('lệnh chỉ coi là đã sản xuất xong khi mọi dòng đều đủ', () => {
  const ghi = lenh.map(l => ({ maLenh: l.maLenh, maSp: l.maSp, tenSp: l.tenSp, soLuong: l.dat }));
  assert.equal(lenhDaSanXuatDu(tinhSanXuatConLai(lenh, [], ghi).rows), true);
  assert.equal(lenhDaSanXuatDu(tinhSanXuatConLai(lenh, [], ghi.slice(1)).rows), false);
  assert.equal(lenhDaSanXuatDu([]), false);
});
