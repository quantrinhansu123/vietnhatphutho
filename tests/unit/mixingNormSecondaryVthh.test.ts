import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canonicalVthhFromAmisCode,
  canonicalVthhFromWorkshop,
  getProductCanonicalVthh
} from '../../src/utils/mixingNormAuxiliary';

test('getProductCanonicalVthh nhận tên có rỗng/đặc/sóng', () => {
  assert.equal(getProductCanonicalVthh('Tấm nhựa rỗng màu XDT'), 'TP; PX Rỗng');
  assert.equal(getProductCanonicalVthh('TP; PX Đặc'), 'TP; PX Đặc');
  assert.equal(getProductCanonicalVthh('TP; PX Sóng'), 'TP; PX Sóng');
});

test('canonicalVthhFromWorkshop map PX → nhóm chuẩn', () => {
  assert.equal(canonicalVthhFromWorkshop('rong'), 'TP; PX Rỗng');
  assert.equal(canonicalVthhFromWorkshop('dac'), 'TP; PX Đặc');
  assert.equal(canonicalVthhFromWorkshop('song'), 'TP; PX Sóng');
  assert.equal(canonicalVthhFromWorkshop('unknown'), '');
});

test('canonicalVthhFromAmisCode suy ECR/STS/STD', () => {
  assert.equal(canonicalVthhFromAmisCode('ECR02-XANH-4.5ll-5.8m'), 'TP; PX Rỗng');
  assert.equal(canonicalVthhFromAmisCode('STS06-5.0kg'), 'TP; PX Sóng');
  assert.equal(canonicalVthhFromAmisCode('STD09-5.0li'), 'TP; PX Đặc');
  assert.equal(canonicalVthhFromAmisCode('OTHER01'), null);
});
