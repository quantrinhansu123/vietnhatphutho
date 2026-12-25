import assert from 'node:assert/strict';
import test from 'node:test';
import { linkedSlipCodes } from '../../src/features/thong-ke-nvl/linkedSlipCodes';

test('phiếu xuất hai kho: số thứ hai là phần kho khác', () => {
  assert.deepEqual(
    linkedSlipCodes({ ma_phieu_chung: 'XKVT-202612-012', loai: 'xuat', dich_loai: 'may', ma_phieu_xuat: 'XKVT-202612-012,XKVT-202612-013' }),
    [{ maPhieu: 'XKVT-202612-013', kind: 'xuat', note: 'Phần kho khác của phiếu xuất' }]
  );
});

test('phiếu nhập từ máy: số xuất kèm là phần trừ tồn máy', () => {
  assert.deepEqual(
    linkedSlipCodes({ ma_phieu_chung: 'NKVT-202612-016', loai: 'nhap', nguon_loai: 'may', ma_phieu_nhap: 'NKVT-202612-016,NKVT-202612-017', ma_phieu_xuat: 'XKVT-202612-019' }),
    [
      { maPhieu: 'NKVT-202612-017', kind: 'nhap', note: 'Phần kho khác của phiếu nhập' },
      { maPhieu: 'XKVT-202612-019', kind: 'xuat', note: 'Trừ tồn máy của phiếu nhập' }
    ]
  );
});

test('mã kiểu mới mang hậu tố không tạo dòng riêng', () => {
  assert.deepEqual(
    linkedSlipCodes({ ma_phieu_chung: 'NKVT-202612-035', loai: 'nhap', nguon_loai: 'may', ma_phieu_nhap: 'NKVT-202612-035,NKVT-202612-035-2', ma_phieu_xuat: 'NKVT-202612-035-DU' }),
    []
  );
});
