import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCatLeSanPhamLine,
  normalizeCatLeSanPhamList,
  type CatLeMother
} from '../../src/features/lenh-cat-le/logic';
import {
  computeRollMeterSummary,
  summarizeCatLeLineMeters
} from '../../src/features/lenh-cat-le/meterSummary';

const dacMother20m: CatLeMother = {
  maSp: 'STD08-TR-20m',
  tenSp: 'Nhựa đặc trắng - 8li - 1.56m - 20m',
  donVi: 'Tấm',
  kg1: 30,
  a1: 31.2,
  l1: 20,
  tenGoc: 'Nhựa đặc trắng',
  doLi: '8li',
  doLiDm: '',
  doDayM: '1.56m',
  doDaiM: '20m',
  mang: '',
  hangPhe: '',
  maAmis: 'STD08-TR-20m'
};

describe('computeRollMeterSummary — tổng hợp mét cắt và còn lại cuộn gốc', () => {
  it('khớp mẫu Ảnh 2: cuộn 3.2m cắt 2.3m (1 tấm) + 0.9m (1 tấm) -> còn 0m', () => {
    const r = computeRollMeterSummary({
      sourceLengthM: 3.2,
      rollCount: 1,
      unit: 'tấm',
      segments: [
        { lengthM: 2.3, qty: 1, kind: 'requested' },
        { lengthM: 0.9, qty: 1, kind: 'requested' }
      ]
    });
    assert.equal(r.status, 'ok');
    assert.equal(r.linearMeterApplicable, true);
    assert.equal(r.totalSourceMeters, 3.2);
    assert.equal(r.totalCutMeters, 3.2);
    assert.equal(r.totalRemainingMeters, 0);
    assert.equal(r.conserved, true);
    assert.equal(r.xuatKhacNote, '2.3m = 1 tấm ; 0.9m = 1 tấm');
  });

  it('1 cuộn 20m cắt 12m -> cắt 12m, còn lại 8m', () => {
    const r = computeRollMeterSummary({
      sourceLengthM: 20,
      rollCount: 1,
      unit: 'tấm',
      segments: [{ lengthM: 12, qty: 1, kind: 'requested' }]
    });
    assert.equal(r.status, 'ok');
    assert.equal(r.totalSourceMeters, 20);
    assert.equal(r.totalCutMeters, 12);
    assert.equal(r.totalRemainingMeters, 8);
    assert.equal(r.perRollRemainingMeters, 8);
    assert.equal(r.xuatKhacNote, '12m = 1 tấm ; Còn lại 8m = 1 tấm');
  });

  it('nhiều cuộn cùng quy cách (2 × 20m cắt 2 × 12m) -> nguồn 40m, cắt 24m, còn 16m', () => {
    const r = computeRollMeterSummary({
      sourceLengthM: 20,
      rollCount: 2,
      unit: 'tấm',
      segments: [{ lengthM: 12, qty: 2, kind: 'requested' }]
    });
    assert.equal(r.status, 'ok');
    assert.equal(r.totalSourceMeters, 40);
    assert.equal(r.totalCutMeters, 24);
    assert.equal(r.totalRemainingMeters, 16);
    assert.equal(r.perRollCutMeters, 12);
    assert.equal(r.perRollRemainingMeters, 8);
    assert.equal(r.conserved, true);
  });

  it('tính cả cắt dư vào tổng cắt vật lý (4m cắt 1m cần 1, dư 3 -> tổng cắt 4m, còn 0m)', () => {
    const r = computeRollMeterSummary({
      sourceLengthM: 4,
      rollCount: 1,
      unit: 'tấm',
      segments: [
        { lengthM: 1, qty: 1, kind: 'requested' },
        { lengthM: 1, qty: 3, kind: 'surplus_cut' }
      ]
    });
    assert.equal(r.status, 'ok');
    assert.equal(r.requestedCutMeters, 1);
    assert.equal(r.surplusCutMeters, 3);
    assert.equal(r.totalCutMeters, 4);
    assert.equal(r.totalRemainingMeters, 0);
    assert.equal(r.xuatKhacNote, '1m = 1 tấm ; 1m (cắt dư) = 3 tấm');
  });

  it('số thập phân 0.1 + 0.2 và 2.86 + 3.14 không lệch sai số dấu phẩy động', () => {
    const dec1 = computeRollMeterSummary({
      sourceLengthM: 0.5,
      rollCount: 1,
      segments: [
        { lengthM: 0.1, qty: 1 },
        { lengthM: 0.2, qty: 1 }
      ]
    });
    assert.equal(dec1.status, 'ok');
    assert.equal(dec1.totalCutMeters, 0.3);
    assert.equal(dec1.totalRemainingMeters, 0.2);

    const dec2 = computeRollMeterSummary({
      sourceLengthM: 6,
      rollCount: 1,
      segments: [
        { lengthM: 2.86, qty: 1 },
        { lengthM: 3.14, qty: 1 }
      ]
    });
    assert.equal(dec2.status, 'ok');
    assert.equal(dec2.totalCutMeters, 6);
    assert.equal(dec2.totalRemainingMeters, 0);
  });

  it('sát biên & vượt nguồn: tổng cắt vượt nguồn bị chặn, không ra số âm', () => {
    const under = computeRollMeterSummary({
      sourceLengthM: 5,
      rollCount: 1,
      segments: [{ lengthM: 4.999, qty: 1 }]
    });
    assert.equal(under.status, 'ok');
    assert.equal(under.totalRemainingMeters, 0.001);

    const over = computeRollMeterSummary({
      sourceLengthM: 5,
      rollCount: 1,
      segments: [
        { lengthM: 3.2, qty: 1 },
        { lengthM: 2, qty: 1 }
      ]
    });
    assert.equal(over.status, 'overflow');
    assert.equal(over.overflowMeters, 0.2);
    assert.equal(over.totalRemainingMeters, null);
    assert.equal(over.perRollRemainingMeters, null);
    assert.equal(over.conserved, false);
    assert.match(over.warningMessage, /vượt chiều dài nguồn/i);
  });
});

describe('summarizeCatLeLineMeters — theo từng dòng lệnh, không gộp cuộn chéo dòng', () => {
  it('xẻ khổ (xe_kho) và cắt 2 chiều (ca_hai) không cộng mét tuyến tính, đối soát m² & kg đúng code thực tế', () => {
    const xeKhoLine = buildCatLeSanPhamLine({
      mother: dacMother20m,
      nhomVthh: 'TP; PX Đặc',
      qty: 1,
      w2: 0.7,
      l2: 20,
      pieces: 2
    });
    xeKhoLine.sl_can = 1;
    const xeKhoSummary = summarizeCatLeLineMeters(xeKhoLine, { lineIndex: 0, ngayCat: '2026-11-28' });
    assert.equal(xeKhoSummary.meter.status, 'non_linear');
    assert.equal(xeKhoSummary.meter.linearMeterApplicable, false);
    assert.equal(xeKhoSummary.areaAndWeight.m2Conserved, true);
    assert.equal(xeKhoSummary.areaAndWeight.kgConserved, true);
    assert.equal(xeKhoSummary.slCat, 1);
    assert.equal(xeKhoSummary.slDu, 1);
    assert.equal(xeKhoSummary.xuatKhacRow.ngayText, '28/11/2026');

    const caHaiLine = buildCatLeSanPhamLine({
      mother: dacMother20m,
      nhomVthh: 'TP; PX Đặc',
      qty: 1,
      w2: 1,
      l2: 12,
      pieces: 1
    });
    const caHaiSummary = summarizeCatLeLineMeters(caHaiLine, { lineIndex: 1, ngayCat: '2026-11-28' });
    assert.equal(caHaiSummary.meter.status, 'non_linear');
    assert.equal(caHaiSummary.remnantPieces.length, 2);
    // Thừa 1 (logic.ts): (w1 - w2) x l1 = 0.56 x 20
    assert.equal(caHaiSummary.remnantPieces[0].widthM, 0.56);
    assert.equal(caHaiSummary.remnantPieces[0].lengthM, 20);
    // Thừa 2 (logic.ts): w2 x (l1 - l2) = 1 x 8
    assert.equal(caHaiSummary.remnantPieces[1].widthM, 1);
    assert.equal(caHaiSummary.remnantPieces[1].lengthM, 8);
    assert.equal(caHaiSummary.areaAndWeight.m2Conserved, true);
  });

  it('đổi độ li ghi chú rõ không mặc định bảo toàn kg; dữ liệu cũ thiếu dài báo missing_length', () => {
    const doiLiLine = buildCatLeSanPhamLine({
      mother: dacMother20m,
      nhomVthh: 'TP; PX Đặc',
      qty: 1,
      w2: 1.56,
      l2: 20,
      doLiMoi: '5'
    });
    const doiLiSummary = summarizeCatLeLineMeters(doiLiLine, { lineIndex: 0 });
    assert.equal(doiLiSummary.areaAndWeight.thicknessChanged, true);
    assert.equal(doiLiSummary.areaAndWeight.kgConserved, false);
    assert.match(doiLiSummary.areaAndWeight.note, /Đổi độ li/);

    const legacyMissing = normalizeCatLeSanPhamList([
      {
        san_pham_nguon: { ma_sp: 'LEGACY', ten_sp: 'Cuộn cũ thiếu dài', don_vi: 'Cuộn', so_luong: 1 },
        san_pham_cat_1: { ten_sp: 'Cắt cũ', m_dai: 0 }
      }
    ])[0];
    const missingSummary = summarizeCatLeLineMeters(legacyMissing, { lineIndex: 0 });
    assert.equal(missingSummary.meter.status, 'missing_length');
    assert.equal(missingSummary.meter.totalCutMeters, null);
    assert.match(missingSummary.meter.warningMessage, /Thiếu chiều dài/);
  });

  it('phân biệt Dự kiến vs Thực tế một phần vs Thực tế từ kho_actions và không gộp 2 dòng độc lập', () => {
    const line1 = buildCatLeSanPhamLine({
      mother: dacMother20m,
      nhomVthh: 'TP; PX Đặc',
      qty: 1,
      w2: 1.56,
      l2: 12
    });
    const line2 = buildCatLeSanPhamLine({
      mother: { ...dacMother20m, l1: 15, a1: 23.4, doDaiM: '15m', maAmis: 'STD08-TR-15m' },
      nhomVthh: 'TP; PX Đặc',
      qty: 1,
      w2: 1.56,
      l2: 10
    });

    const planned = summarizeCatLeLineMeters(line1, { lineIndex: 0, trangThai: 'moi' });
    assert.equal(planned.dataMode, 'planned');
    assert.equal(planned.meter.totalCutMeters, 12);
    assert.equal(planned.meter.totalRemainingMeters, 8);

    const partial = summarizeCatLeLineMeters(line1, {
      lineIndex: 0,
      trangThai: 'moi',
      khoActions: { '0:nguon': { ma_phieu: 'PX-1', kho: 'Kho Đặc' } }
    });
    assert.equal(partial.dataMode, 'partial_actual');
    assert.equal(partial.postedActions.length, 1);

    const fullActual = summarizeCatLeLineMeters(line2, {
      lineIndex: 1,
      trangThai: 'hoan_thanh',
      khoActions: {
        '1:nguon': { ma_phieu: 'PX-2', kho: 'Kho Đặc' },
        '1:cat_1': { ma_phieu: 'PN-2', kho: 'Kho Đặc' },
        '1:cat_2': { ma_phieu: 'PN-3', kho: 'Kho Đặc' }
      }
    });
    assert.equal(fullActual.dataMode, 'actual');
    assert.equal(fullActual.meter.totalSourceMeters, 15);
    assert.equal(fullActual.meter.totalCutMeters, 10);
    assert.equal(fullActual.meter.totalRemainingMeters, 5);
  });
});
