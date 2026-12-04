/**
 * Đơn miền nam: kg/1m và số đơn hàng (phần nghìn `,`, thập phân `.`).
 * npx tsx --test tests/unit/donHangSouthWeight.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  alignSouthStandardKgToStoredDoLi,
  inferSpecsFromProductionName,
  nextDoLiDmAfterTem,
  orderDoLiDmLiNumber,
  temLiLockedForGroup,
  orderDuplicateDecimalText,
  southKgPerStandardMeter,
  southLengthScaledTotalKg,
  southOrderKgPerMeter,
  southOrderTlAndTotal
} from '../../src/features/don-hang/southWeight';

describe('don-hang — phần nghìn phẩy, thập phân chấm', () => {
  it('giữ thập phân là dấu chấm và đổi hàng nghìn cũ sang phẩy', () => {
    assert.equal(orderDuplicateDecimalText('2.8'), '2.8');
    assert.equal(orderDuplicateDecimalText('5,7'), '5.7');
    assert.equal(orderDuplicateDecimalText('1.250.000'), '1,250,000');
  });

  it('đưa số cũ dùng phẩy thập phân về chuẩn mới', () => {
    assert.equal(orderDuplicateDecimalText('1,234.5'), '1,234.5');
    assert.equal(orderDuplicateDecimalText('12,5'), '12.5');
    assert.equal(orderDuplicateDecimalText('10'), '10');
  });
});

describe('don-hang miền nam — kg/1m × dài × SL', () => {
  it('kg/1m = định mức tiêu chuẩn (kg) / độ dài tấm tiêu chuẩn', () => {
    // KG/1m giữ nguyên kết quả chia (không làm tròn trung gian) → so bằng dung sai 1e-9.
    assert.equal(Math.abs((southKgPerStandardMeter('5.7', '10') ?? 0) - 0.57) < 1e-9, true);
    assert.equal(southLengthScaledTotalKg('5.7', '10', '3', '6'), 10.26);
  });

  it('thiếu độ dài tấm thì không chia', () => {
    assert.equal(southKgPerStandardMeter('5.7', ''), null);
    assert.equal(southLengthScaledTotalKg('5.7', '', '3', '6'), null);
  });

  it('ưu tiên kg/1m DB khi không có số kg nhập, giữ số kg người dùng đã sửa', () => {
    assert.equal(Math.abs((southOrderKgPerMeter('5.7', 9, 1, '10') ?? 0) - 0.57) < 1e-9, true);
    assert.equal(southOrderKgPerMeter('', 5.7, 1, '10'), 1);
    assert.equal(southOrderKgPerMeter('', '', 0.57, ''), 0.57);
  });

  it('Dài đúng độ dài tấm tiêu chuẩn thì TL/tấm = định mức kg, không lẻ do kg/1m đã cắt số', () => {
    assert.deepEqual(
      southOrderTlAndTotal({ kgPerMeter: 1.3621, daiM: 5.8, quantity: 10, standardKg: '7.9', doDaiTamTieuChuan: '5.8' }),
      { tl: 7.9, total: 79 }
    );
  });

  it('Dài khác độ dài tiêu chuẩn vẫn tính kg/1m × Dài', () => {
    assert.deepEqual(
      southOrderTlAndTotal({ kgPerMeter: 1.3621, daiM: 6, quantity: 10, standardKg: '7.9', doDaiTamTieuChuan: '5.8' }),
      { tl: 8.1726, total: 81.726 }
    );
  });
});

describe('don-hang miền nam — khóa tem độ li theo nhóm', () => {
  it('Sóng và Rỗng khóa tem độ li, Đặc không khóa', () => {
    assert.equal(temLiLockedForGroup('TP; PX Sóng'), true);
    assert.equal(temLiLockedForGroup('TP; PX Rỗng'), true);
    assert.equal(temLiLockedForGroup('TP; PX Đặc'), false);
    assert.equal(temLiLockedForGroup(''), false);
  });
});

describe('don-hang miền nam — dán tem đổi độ li ĐM', () => {
  it('tem đổi ô li, ZEM và đm kg giữ nguyên, xóa tem trả về danh mục', () => {
    assert.equal(nextDoLiDmAfterTem({ tem: '1.5li', currentDoLiDm: '1.1', catalogDoLiDm: '(đm 1.1 li)', allowReplace: true }), '1.5');
    assert.equal(nextDoLiDmAfterTem({ tem: '1.5li', currentDoLiDm: '1.1', zem: true, allowReplace: true }), '1.1');
    assert.equal(nextDoLiDmAfterTem({ tem: '2li', currentDoLiDm: '4.8 kg', allowReplace: true }), '4.8 kg');
    assert.equal(nextDoLiDmAfterTem({ tem: '1.5li', currentDoLiDm: '4', allowReplace: false }), '4');
    assert.equal(nextDoLiDmAfterTem({
      tem: '',
      previousTem: '1.5li',
      currentDoLiDm: '1.5',
      catalogDoLiDm: '(đm 1.1 li)',
      allowReplace: true
    }), '1.1');
  });

  it('ĐM tự tính theo độ li cũ được nâng theo tem, số đã sửa tay thì giữ', () => {
    const scaled = alignSouthStandardKgToStoredDoLi({
      catalogSheetKg: 36,
      catalogDoLiDm: '(đm 1.2 li)',
      fieldDoLiDm: '1.2',
      storedDoLiDm: '(đm 1.5 li)',
      enteredStandardKg: 36
    });
    assert.equal(scaled, 45);
    const already = alignSouthStandardKgToStoredDoLi({
      catalogSheetKg: 36,
      catalogDoLiDm: '(đm 1.2 li)',
      fieldDoLiDm: '1.5',
      storedDoLiDm: '(đm 1.5 li)',
      enteredStandardKg: 45
    });
    assert.equal(already, 45);
    const manual = alignSouthStandardKgToStoredDoLi({
      catalogSheetKg: 36,
      catalogDoLiDm: '(đm 1.2 li)',
      fieldDoLiDm: '1.2',
      storedDoLiDm: '(đm 1.5 li)',
      enteredStandardKg: 40
    });
    assert.equal(manual, 40);
    assert.equal(alignSouthStandardKgToStoredDoLi({
      catalogSheetKg: 10,
      catalogDoLiDm: '(đm 1.2 li)',
      fieldDoLiDm: '1.2',
      storedDoLiDm: '(đm 1.5 li)',
      enteredStandardKg: 10,
      zem: true
    }), 10);
  });
});

describe('don-hang miền nam — cột Màng và trích xuất màng', () => {
  it('extractMang trích xuất đúng màng từ tên sản xuất', async () => {
    const { extractMang } = await import('../../src/utils/productProductionName');
    assert.equal(extractMang('Nhựa Đặc Trắng 1.1li (1.22x30m) Màng SUNPC (Dán Tem 1.5li) Màu Hồng MVCC'), 'SUN PC');
    assert.equal(extractMang('Tấm nhựa đặc màu XDT 8ZEM - 1.22m - 30m hàng nguyên phế - SUN PC'), 'SUN PC');
    assert.equal(extractMang('Nhựa Đặc 1.1li Trắng (1.22x30m) Màng STANDA (Dán Tem 1.2li) MVCC'), 'STD');
    assert.equal(extractMang('Nhựa Đặc 1.1li Trắng (1.22x30m) ECO'), 'ECO');
    assert.equal(extractMang('Nhựa Đặc 1.1li Trắng (1.22x30m)'), '');
  });

  it('normalizeOrderProducts map đúng cột mang và totalWeight từ danh mục', async () => {
    const { normalizeOrderProducts } = await import('../../src/features/_shared/orderHelpers');
    const mockProducts = [
      {
        id: 'sp1',
        ma_amis: 'STD06-0.8li*1.22m',
        ten_san_pham: 'Tấm nhựa đặc',
        ten_san_xuat: 'Tấm nhựa đặc - SUN PC',
        mang: 'SUN PC',
        tong_trong_luong: '5.7',
        don_vi: 'Tấm',
        nhom_vthh: 'TP; PX Đặc'
      }
    ];
    const normalized = normalizeOrderProducts(mockProducts);
    assert.equal(normalized.length, 1);
    assert.equal(normalized[0].mang, 'SUN PC');
    assert.equal(normalized[0].totalWeight, '5.7');
  });

  it('lấy độ li từ mã AMIS khi danh mục bỏ trống, không nhầm ZEM', async () => {
    const { normalizeOrderProducts } = await import('../../src/features/_shared/orderHelpers');
    const products = normalizeOrderProducts([
      { id: 'a', ma_amis: 'STS02-11S-XANH-0.555li-NP2', ten_sp: 'Nhựa sóng', ten_san_xuat: 'NHỰA SÓNG XDT-11 SÓNG (đm 4.8 kg/6m)-2m-Giá rẻ', don_vi: 'Tấm', nhom_vthh: 'TP; PX Sóng' },
      { id: 'b', ma_amis: 'STS02-0.8li', ten_sp: 'Nhựa sóng', ten_san_xuat: 'NHỰA SÓNG 8ZEM', don_vi: 'Tấm', nhom_vthh: 'TP; PX Sóng' }
    ]);
    assert.equal(products.find(p => p.id === 'a')?.doLi, '0.555li');
    assert.equal(products.find(p => p.id === 'b')?.doLi, '');
  });

  it('buildMaAmisMoi sinh mã đúng với màng', async () => {
    const { buildMaAmisMoi } = await import('../../src/utils/productProductionName');
    const code = buildMaAmisMoi({
      baseMaAmis: 'STD06-0.8li*1.22m',
      nhomVthh: 'TP; PX Đặc',
      mang: 'SUN PC'
    });
    assert.ok(code.includes('SUNPC'));
  });

  it('replaceMangInName thay thế hoặc xóa màng chính xác trong tên sản xuất và tên ghép', async () => {
    const { replaceMangInName } = await import('../../src/utils/productProductionName');

    // Dạng segment "- SUN PC" -> đổi sang màng khác
    assert.equal(
      replaceMangInName('TRẮNG 8ZEM - 30m - SUN PC', 'STD'),
      'TRẮNG 8ZEM - 30m - STD'
    );
    assert.equal(
      replaceMangInName('TẤM LẤY SÁNG ĐẶC 1.22M - 30M - SUN PC (đm 0.75 li)', 'ECO'),
      'TẤM LẤY SÁNG ĐẶC 1.22M - 30M - ECO (đm 0.75 li)'
    );

    // Dạng "Màng SUNPC" -> đổi sang màng khác
    assert.equal(
      replaceMangInName('Nhựa Đặc Trắng 1.1li (1.22x30m) Màng SUNPC (Dán Tem 1.5li) Màu Hồng MVCC', 'STD'),
      'Nhựa Đặc Trắng 1.1li (1.22x30m) Màng STD (Dán Tem 1.5li) Màu Hồng MVCC'
    );

    // Xóa màng khi newMang rỗng
    assert.equal(
      replaceMangInName('TRẮNG 8ZEM - 30m - SUN PC', ''),
      'TRẮNG 8ZEM - 30m'
    );
    assert.equal(
      replaceMangInName('TẤM LẤY SÁNG ĐẶC 1.22M - 30M - SUN PC (đm 0.75 li)', ''),
      'TẤM LẤY SÁNG ĐẶC 1.22M - 30M (đm 0.75 li)'
    );
    assert.equal(
      replaceMangInName('Nhựa Đặc Trắng 1.1li (1.22x30m) Màng SUNPC (Dán Tem 1.5li) Màu Hồng MVCC', ''),
      'Nhựa Đặc Trắng 1.1li (1.22x30m) (Dán Tem 1.5li) Màu Hồng MVCC'
    );

    // Tên ban đầu chưa có màng -> thêm màng
    assert.equal(
      replaceMangInName('TẤM NHỰA THÔNG MINH - 6M', 'SUN PC'),
      'TẤM NHỰA THÔNG MINH - 6M - SUN PC'
    );
    assert.equal(
      replaceMangInName('TẤM LẤY SÁNG ĐẶC 1.22M - 30M (đm 0.75 li)', 'SUN PC'),
      'TẤM LẤY SÁNG ĐẶC 1.22M - 30M - SUN PC (đm 0.75 li)'
    );

    // Màng tùy ý theo oldMangHint
    assert.equal(
      replaceMangInName('TẤM NHỰA THÔNG MINH - 6M - PE', 'HA', 'PE'),
      'TẤM NHỰA THÔNG MINH - 6M - HA'
    );
  });

  it('buildOrderProductionName hỗ trợ override màng mới và xóa màng', async () => {
    const { buildOrderProductionName } = await import('../../src/utils/productProductionName');
    const base = 'TRẮNG 8ZEM - 30m - SUN PC';
    const updated = buildOrderProductionName(base, {
      nhomVthh: 'TP; PX Đặc',
      mang: 'ECO'
    });
    assert.ok(updated.includes('ECO'));
    assert.ok(!updated.includes('SUN PC'));

    const cleared = buildOrderProductionName(base, {
      nhomVthh: 'TP; PX Đặc',
      mang: ''
    });
    assert.ok(!cleared.includes('SUN PC'));
  });
});

describe('Độ li ĐM không lấy (đm n kg)', () => {
  it('sóng chỉ có (đm 9.5 kg) thì ô trống', () => {
    const name = 'NHỰA 11 SÓNG XANH - NP - 1.2li - (đm 9.5 kg) - 3m';
    assert.equal(orderDoLiDmLiNumber('(đm 9.5 kg)', name), '');
    assert.equal(inferSpecsFromProductionName(name, 'TP; PX Sóng').doLiDm, '');
  });

  it('vẫn lấy số trong (đm n li)', () => {
    const name = 'Tấm nhựa đặc màu TRẮNG - OFF - STD - 1.2li - (đm 1.1 li) - 1.22m - 30m';
    assert.equal(orderDoLiDmLiNumber(name), '1.1');
    assert.equal(inferSpecsFromProductionName(name, 'TP; PX Đặc').doLiDm, '1.1');
  });
});


