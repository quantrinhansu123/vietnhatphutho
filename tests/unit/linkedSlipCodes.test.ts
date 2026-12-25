import assert from 'node:assert/strict';
import test from 'node:test';
import { machineDeductionCode, mergedSlipCodes, oldDeductionCodes } from '../../src/features/thong-ke-nvl/linkedSlipCodes';

const oldReceipt = { ma_phieu_chung: 'NKVT-202612-016', loai: 'nhap', ma_phieu_nhap: 'NKVT-202612-016,NKVT-202612-017', ma_phieu_xuat: 'XKVT-202612-019' };
const newReceipt = { ma_phieu_chung: 'NKVT-202612-035', loai: 'nhap', ma_phieu_nhap: 'NKVT-202612-035,NKVT-202612-035-2', ma_phieu_xuat: 'NKVT-202612-035-DU' };
const twoWarehouses = { ma_phieu_chung: 'XKVT-202612-012', loai: 'xuat', ma_phieu_xuat: 'XKVT-202612-012,XKVT-202612-013' };

test('phiếu hai kho kiểu cũ: số của kho thứ hai gộp vào phiếu chính', () => {
  assert.deepEqual(mergedSlipCodes(twoWarehouses), ['XKVT-202612-013']);
  assert.deepEqual(mergedSlipCodes(oldReceipt), ['NKVT-202612-017']);
});

test('mã kiểu mới mang hậu tố không phải số riêng', () => {
  assert.deepEqual(mergedSlipCodes(newReceipt), []);
  assert.deepEqual(oldDeductionCodes(newReceipt), []);
  assert.deepEqual(mergedSlipCodes(undefined), []);
});

test('phần trừ tồn máy lấy số của phiếu nhập', () => {
  assert.equal(machineDeductionCode(oldReceipt), 'TTM-202612-016');
  assert.deepEqual(oldDeductionCodes(oldReceipt), ['XKVT-202612-019']);
  assert.equal(machineDeductionCode(newReceipt), 'TTM-202612-035');
});

test('phiếu xuất và phiếu nhập không có phần trừ thì không có số TTM', () => {
  assert.equal(machineDeductionCode(twoWarehouses), '');
  assert.equal(machineDeductionCode({ ma_phieu_chung: 'NKVT-202612-040', loai: 'nhap', ma_phieu_nhap: 'NKVT-202612-040', ma_phieu_xuat: null }), '');
});
