import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildCatLeSanPhamLine, type CatLeMother } from '../../src/features/lenh-cat-le/logic';
import { buildCatLeSlipPrintModel } from '../../src/features/lenh-cat-le/catLeSlipPrint';

const mother: CatLeMother = {
  maSp: 'STD08-TR-6m',
  tenSp: 'Nhựa đặc 8li trắng - 1.56m - 6m',
  donVi: 'Tấm',
  kg1: 12,
  a1: 9.36,
  l1: 6,
  tenGoc: 'Nhựa đặc 8li trắng',
  doLi: '8li',
  doLiDm: '',
  doDayM: '1.56m',
  doDaiM: '6m',
  mang: '',
  hangPhe: '',
  maAmis: 'STD08-TR-6m'
};

describe('catLeSlipPrint — mẫu ĐƠN ĐẶT CẮT LẺ & tổng hợp Xuất khác', () => {
  it('bản nháp/chờ duyệt gắn trạng thái Dự kiến, giữ đúng cột Ảnh 1 và định dạng ngày Phú Thọ', () => {
    const line1 = buildCatLeSanPhamLine({
      mother,
      nhomVthh: 'TP; PX Đặc',
      qty: 1,
      w2: 1.56,
      l2: 2.86,
      ghiChu: 'Phương Mão'
    });
    const line2 = buildCatLeSanPhamLine({
      mother: { ...mother, maAmis: 'STD10-XA-6m', doLi: '10li', doDayM: '2.1m', a1: 12.6, l1: 6, doDaiM: '6m' },
      nhomVthh: 'TP; PX Đặc',
      qty: 1,
      w2: 2.1,
      l2: 3,
      ghiChu: 'Hưng Phát'
    });

    const model = buildCatLeSlipPrintModel(
      {
        ma_lenh: 'CL-202611-001',
        ngay_cat: '2026-11-28',
        trang_thai: 'moi',
        ghi_chu: 'yêu cầu bọc bạt cẩn thận dán tem mác đầy đủ',
        nguoi_lap: 'Mai',
        nguoi_thuc_hien: 'Hùng',
        san_pham: [line1, line2]
      },
      { isDraft: true }
    );

    assert.equal(model.dataMode, 'planned');
    assert.equal(model.placeDateText, 'Phú Thọ, ngày 28 tháng 11 năm 2026');
    assert.equal(model.orderRows.length, 2);
    assert.equal(model.orderRows[0].doLi, '8li');
    assert.equal(model.orderRows[0].kho, '1.56');
    assert.equal(model.orderRows[0].dai, '2.86');
    assert.equal(model.orderRows[0].ghiChu, 'Phương Mão');
    assert.equal(model.orderRows[1].doLi, '10li');
    assert.equal(model.orderRows[1].kho, '2.1');
    assert.equal(model.orderRows[1].dai, '3');

    // Hai dòng độc lập giữ nguyên tổng hợp mét từng nguồn riêng biệt
    assert.equal(model.sourceSummaries.length, 2);
    assert.equal(model.sourceSummaries[0].meter.totalCutMeters, 2.86);
    assert.equal(model.sourceSummaries[0].meter.totalRemainingMeters, 3.14);
    assert.equal(model.sourceSummaries[1].meter.totalCutMeters, 3);
    assert.equal(model.sourceSummaries[1].meter.totalRemainingMeters, 3);
  });

  it('phiếu đã ghi kho đọc đúng chứng từ thực tế từ kho_actions', () => {
    const line = buildCatLeSanPhamLine({
      mother,
      nhomVthh: 'TP; PX Đặc',
      qty: 1,
      w2: 1.56,
      l2: 3,
      pieces: 2
    });

    const model = buildCatLeSlipPrintModel({
      ma_lenh: 'CL-202611-002',
      ngay_cat: '2026-11-28',
      trang_thai: 'hoan_thanh',
      san_pham: [line],
      kho_actions: {
        '0:nguon': { ma_phieu: 'PX-CL-1', kho: 'Kho Đặc' },
        '0:cat_1': { ma_phieu: 'PN-CL-1', kho: 'Kho Đặc' }
      }
    });

    assert.equal(model.dataMode, 'actual');
    assert.deepEqual(model.ledgerSlipCodes, ['PX-CL-1', 'PN-CL-1']);
    assert.equal(model.sourceSummaries[0].dataMode, 'actual');
    assert.equal(model.sourceSummaries[0].meter.totalCutMeters, 6);
    assert.equal(model.sourceSummaries[0].meter.totalRemainingMeters, 0);
  });
});
