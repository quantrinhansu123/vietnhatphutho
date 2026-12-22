import assert from 'node:assert/strict';
import test from 'node:test';
import { findReplacedNormProducts } from '../../src/utils/mixingNormReplacedProducts';

const CODE = 'STD02-XANH-8li*1.82m';

test('lệnh đổi SP cùng mã: trả SP mới làm ứng viên', () => {
  assert.deepEqual(
    findReplacedNormProducts([CODE], ['std'], [{ productId: 'eco', productCode: CODE }], ['std']),
    [{ index: 0, code: CODE, productId: 'std', candidateIds: ['eco'] }]
  );
});

test('SP còn trên lệnh thì không báo', () => {
  assert.deepEqual(
    findReplacedNormProducts([CODE], ['eco'], [{ productId: 'eco', productCode: CODE }], ['eco']),
    []
  );
});

test('không đề xuất SP đã chọn ở chỗ khác hoặc khác mã', () => {
  const lines = [{ productId: 'eco', productCode: CODE }, { productId: 'x', productCode: 'KHAC' }];
  assert.deepEqual(findReplacedNormProducts([CODE], ['std'], lines, ['std', 'eco'])[0].candidateIds, []);
});

test('nhiều SP cùng mã: trả đủ để người dùng chọn', () => {
  const lines = [
    { productId: 'eco', productCode: CODE },
    { productId: 'eco', productCode: CODE },
    { productId: 'lux', productCode: CODE }
  ];
  assert.deepEqual(findReplacedNormProducts([CODE], ['std'], lines, ['std'])[0].candidateIds, ['eco', 'lux']);
});

test('dòng lệnh chưa có ID, phiếu chưa có ID hoặc chưa tải lệnh: không báo', () => {
  assert.deepEqual(findReplacedNormProducts([CODE], ['std'], [{ productCode: CODE }], ['std']), []);
  assert.deepEqual(findReplacedNormProducts([CODE], [''], [{ productId: 'eco', productCode: CODE }], []), []);
  assert.deepEqual(findReplacedNormProducts([CODE], ['std'], [], ['std']), []);
});
