import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePlanNoteSegments } from '../../src/features/ke-hoach-san-xuat/planNoteHelpers';

test('parsePlanNoteSegments handles empty or placeholder values', () => {
  assert.deepEqual(parsePlanNoteSegments(''), []);
  assert.deepEqual(parsePlanNoteSegments('   '), []);
  assert.deepEqual(parsePlanNoteSegments('-'), []);
  assert.deepEqual(parsePlanNoteSegments(null), []);
  assert.deepEqual(parsePlanNoteSegments(undefined), []);
});

test('parsePlanNoteSegments parses semicolon-delimited key-value notes', () => {
  const note = 'Ghi chú kiểm tra: Đạt tiêu chuẩn; Quy cách đơn hàng: Thùng 5 lớp; Số lượng: 5000 cái; Lệnh nguồn: LSX-202611-001';
  const result = parsePlanNoteSegments(note);
  assert.equal(result.length, 4);
  assert.deepEqual(result[0], {
    label: 'Ghi chú kiểm tra',
    value: 'Đạt tiêu chuẩn',
    full: 'Ghi chú kiểm tra: Đạt tiêu chuẩn'
  });
  assert.deepEqual(result[1], {
    label: 'Quy cách đơn hàng',
    value: 'Thùng 5 lớp',
    full: 'Quy cách đơn hàng: Thùng 5 lớp'
  });
  assert.deepEqual(result[2], {
    label: 'Số lượng',
    value: '5000 cái',
    full: 'Số lượng: 5000 cái'
  });
  assert.deepEqual(result[3], {
    label: 'Lệnh nguồn',
    value: 'LSX-202611-001',
    full: 'Lệnh nguồn: LSX-202611-001'
  });
});

test('parsePlanNoteSegments parses newline-delimited order notes', () => {
  const note = 'DH-01 - Hàng giao trước 11h\nDH-02 - Đóng gói màng co';
  const result = parsePlanNoteSegments(note);
  assert.equal(result.length, 2);
  assert.deepEqual(result[0], {
    label: 'DH-01',
    value: 'Hàng giao trước 11h',
    full: 'DH-01 - Hàng giao trước 11h'
  });
  assert.deepEqual(result[1], {
    label: 'DH-02',
    value: 'Đóng gói màng co',
    full: 'DH-02 - Đóng gói màng co'
  });
});

test('parsePlanNoteSegments parses comma-separated known labels', () => {
  const note = 'Ghi chú kiểm tra: Đạt, Quy cách đơn hàng: 25x35, Số lượng: 100 cuộn, Lệnh nguồn: LSX-01';
  const result = parsePlanNoteSegments(note);
  assert.equal(result.length, 4);
  assert.equal(result[0].label, 'Ghi chú kiểm tra');
  assert.equal(result[0].value, 'Đạt');
  assert.equal(result[1].label, 'Quy cách đơn hàng');
  assert.equal(result[1].value, '25x35');
  assert.equal(result[2].label, 'Số lượng');
  assert.equal(result[2].value, '100 cuộn');
  assert.equal(result[3].label, 'Lệnh nguồn');
  assert.equal(result[3].value, 'LSX-01');
});

test('parsePlanNoteSegments preserves single plain text note', () => {
  const note = 'Cần giao gấp trong buổi sáng';
  const result = parsePlanNoteSegments(note);
  assert.equal(result.length, 1);
  assert.equal(result[0].label, undefined);
  assert.equal(result[0].value, 'Cần giao gấp trong buổi sáng');
});
