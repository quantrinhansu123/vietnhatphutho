/**
 * Thông số đích của đơn cắt lẻ và thứ tự gợi ý tồn.
 * Chạy: npx tsx --test tests/unit/cutStockHint.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { retailCutDestinationLead, type CutTarget } from '../../src/utils/cutTarget';
import { suggestCutStock, type CutStockRow } from '../../src/features/lenh-cat-le/stockSuggestions';

describe('đơn cắt lẻ hiện thông số đích trước', () => {
  it('ghép dài, khổ, độ li ĐM và số lượng, không kèm mã nguồn', () => {
    assert.equal(
      retailCutDestinationLead({ daiM: '2.6m', kho: '1.22', doLiDm: '0.7li', doLi: '0.8li', quantity: 12, unit: 'Tấm' }),
      'Dài 2.6m · Khổ 1.22m · Độ li ĐM 0.7li · SL 12 Tấm'
    );
  });

  it('dòng chưa có thông số thì không hiện dòng đích', () => {
    assert.equal(retailCutDestinationLead({ daiM: '', kho: '', quantity: '', unit: 'Tấm' }), '');
  });
});

function stockRow(overrides: Record<string, unknown>): CutStockRow {
  return {
    ma_sp: 'SP-20',
    ten_sp: 'Tấm 20m',
    ten_kho: 'Kho Đặc',
    don_vi: 'Tấm',
    trong_luong_kg_mot_sp: 10,
    so_m2_mot_sp: 24.4,
    so_m_dai_mot_sp: 20,
    do_day_m: '1.22m',
    do_dai_m: '20m',
    do_li: '0.8li',
    ton_cuoi: { sl: 4 },
    ...overrides
  } as CutStockRow;
}

const target: CutTarget = {
  originCode: 'GOC-01',
  productId: '',
  productionName: '',
  width: '1.22',
  length: '10',
  doLi: '',
  doLiDm: '',
  kgPerUnit: '',
  quantity: 1,
  unit: 'Tấm',
  mang: '',
  hangPhe: ''
};

describe('gợi ý tồn theo thông số đích', () => {
  it('ưu tiên phần thừa dùng được, rồi tấm nhỏ hơn, và khớp mã gốc qua ma_sp_cu', () => {
    const remnant = stockRow({
      ma_sp: 'SP-12',
      ten_sp: 'Tấm thừa 12m',
      ma_sp_cu: 'GOC-01',
      is_remnant: true,
      so_m2_mot_sp: 14.64,
      so_m_dai_mot_sp: 12,
      do_dai_m: '12m',
      ton_cuoi: { sl: 1 }
    });
    const large = stockRow({ ma_sp: 'SP-20', ma_sp_cu: 'GOC-01', ton_cuoi: { sl: 3 } });
    const otherOrigin = stockRow({ ma_sp: 'SP-KHAC', ma_sp_cu: 'GOC-99', ten_kho: 'Kho Sóng' });
    const ranked = suggestCutStock(target, [large, otherOrigin, remnant]);
    assert.deepEqual(ranked.map(item => item.row.ma_sp), ['SP-12', 'SP-20']);
    assert.equal(ranked[0].remnant, true);
    assert.ok(ranked[0].area < ranked[1].area);
  });

  it('chưa có khổ đích thì không gợi ý', () => {
    assert.deepEqual(suggestCutStock({ ...target, width: '' }, [stockRow({ ma_sp_cu: 'GOC-01' })]), []);
  });
});
