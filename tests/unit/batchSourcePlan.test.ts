/**
 * Gợi ý nguồn cho nhiều dòng đích (ưu tiên cắt mét dài → hạ khổ). Thuần.
 * Chạy: npx tsx --test tests/unit/batchSourcePlan.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { CutTarget } from '../../src/utils/cutTarget';
import { cutStockKey, type CutStockRow } from '../../src/features/lenh-cat-le/stockSuggestions';
import type { CutSourceCandidate } from '../../src/features/lenh-cat-le/sourcePlan';
import { classifyCutTier, planAllCutSources } from '../../src/features/lenh-cat-le/batchSourcePlan';

const target = (width: string, length: string, quantity: number): CutTarget => ({
  originCode: 'GOC-01', productId: '', productionName: '', width, length,
  doLi: '', doLiDm: '', kgPerUnit: '', quantity, unit: 'Tấm', mang: '', hangPhe: ''
});

function row(width: number, length: number, stock: number): CutStockRow {
  return {
    ma_sp: `SP-${width}-${length}`, ma_sp_cu: 'GOC-01', ten_sp: `Tấm ${width}x${length}`, ten_kho: 'Kho',
    don_vi: 'Tấm', trong_luong_kg_mot_sp: width * length, so_m2_mot_sp: Math.round(width * length * 1000) / 1000,
    so_m_dai_mot_sp: length, do_day_m: `${width}m`, do_dai_m: `${length}m`, do_li: '0.8li',
    ton_cuoi: { sl: stock }
  } as CutStockRow;
}
const cand = (r: CutStockRow): CutSourceCandidate => ({ key: cutStockKey(r), row: r });

describe('gợi ý nguồn cả đơn', () => {
  it('phân nhóm cắt dài / hạ khổ / cả hai / y hệt', () => {
    assert.equal(classifyCutTier(1.22, 2, 1.22, 2), 'same');
    assert.equal(classifyCutTier(1.22, 4, 1.22, 2), 'length');
    assert.equal(classifyCutTier(2.44, 2, 1.22, 2), 'width');
    assert.equal(classifyCutTier(2.44, 4, 1.22, 2), 'both');
    assert.equal(classifyCutTier(1, 4, 1.22, 2), null);
  });

  it('ưu tiên tấm cùng khổ (cắt dài) dù tấm hạ khổ nhỏ hơn', () => {
    const plan = planAllCutSources(
      [{ lineKey: 'a', target: target('1.22', '2', 2) }],
      [cand(row(1.22, 4, 5)), cand(row(2.44, 2, 5))]
    );
    const [line] = plan.lines;
    assert.equal(line.missing, 0);
    assert.equal(line.allocations.length, 1);
    assert.equal(line.allocations[0].tier, 'length');
  });

  it('hết mét dài thì sang hạ khổ', () => {
    const plan = planAllCutSources(
      [{ lineKey: 'a', target: target('1.22', '2', 4) }],
      [cand(row(1.22, 4, 1)), cand(row(2.44, 2, 5))]
    );
    const [line] = plan.lines;
    assert.equal(line.missing, 0);
    assert.deepEqual(line.allocations.map(a => a.tier), ['length', 'width']);
    assert.equal(line.covered, 4);
  });

  it('hai dòng chia nhau một kho, không dùng trùng tồn', () => {
    const stock = [cand(row(1.22, 4, 1))];
    const plan = planAllCutSources(
      [{ lineKey: 'a', target: target('1.22', '2', 2) }, { lineKey: 'b', target: target('1.22', '2', 2) }],
      stock
    );
    assert.equal(plan.sheets, 1);
    assert.equal(plan.doneLines, 1);
    assert.equal(plan.shortLines, 1);
  });

  it('dòng ít lựa chọn được xếp trước', () => {
    const only = cand(row(1.22, 4, 1));
    const other = cand(row(2.44, 2, 1));
    const plan = planAllCutSources(
      [{ lineKey: 'flex', target: target('1.22', '2', 2) }, { lineKey: 'tight', target: target('1.22', '4', 1) }],
      [only, other]
    );
    const byKey = Object.fromEntries(plan.lines.map(l => [l.lineKey, l]));
    assert.equal(byKey.tight.missing, 0);
    assert.equal(byKey.tight.allocations[0].key, only.key);
    assert.equal(byKey.flex.missing, 0);
  });

  it('tồn đã giữ cho dòng gõ tay bị trừ', () => {
    const c = cand(row(1.22, 4, 2));
    const plan = planAllCutSources([{ lineKey: 'a', target: target('1.22', '2', 4) }], [c], new Map([[c.key, 2]]));
    assert.equal(plan.lines[0].allocations.length, 0);
    assert.equal(plan.lines[0].missing, 4);
  });
});

describe('khổ đích để trống', () => {
  it('giữ khổ nguồn: chỉ cắt dài, chọn khổ ít thừa', () => {
    const plan = planAllCutSources(
      [{ lineKey: 'a', target: target('', '2', 2) }],
      [cand(row(1.22, 4, 5)), cand(row(2.1, 4, 5))]
    );
    const [line] = plan.lines;
    assert.equal(line.invalid, false);
    assert.equal(line.missing, 0);
    assert.ok(line.allocations.every(a => a.tier === 'length' && a.targetWidth === a.sourceWidth));
  });
});

describe('chia phần thừa của tấm cho dòng khác', () => {
  it('dòng thiếu cắt tiếp trên phần thừa của tấm dòng khác', () => {
    const plan = planAllCutSources(
      [{ lineKey: 'a', target: target('1.22', '2', 1) }, { lineKey: 'b', target: target('1.22', '2', 2) }],
      [cand(row(1.22, 6, 1))]
    );
    const [a, b] = plan.lines;
    assert.equal(a.missing, 0);
    assert.equal(b.missing, 0);
    assert.equal(b.reuse.length, 1);
    assert.equal(b.reuse[0].fromLineKey, 'a');
    assert.equal(b.reuse[0].pieces, 2);
    assert.equal(plan.sheets, 1);
    assert.equal(a.allocations[0].shared.length, 1);
    assert.equal(a.allocations[0].cutPieces, 1);
  });

  it('khác mã gốc thì không dùng phần thừa', () => {
    const other = { ...target('1.22', '2', 2), originCode: 'GOC-KHAC' };
    const plan = planAllCutSources(
      [{ lineKey: 'a', target: target('1.22', '2', 1) }, { lineKey: 'b', target: other }],
      [cand(row(1.22, 6, 1))]
    );
    assert.equal(plan.lines[1].reuse.length, 0);
    assert.equal(plan.lines[1].missing, 2);
  });
});

describe('tắt chia phần thừa', () => {
  it('mỗi dòng tự lấy tấm riêng, không có reuse', () => {
    const plan = planAllCutSources(
      [{ lineKey: 'a', target: target('1.22', '2', 1) }, { lineKey: 'b', target: target('1.22', '2', 2) }],
      [cand(row(1.22, 6, 1))], new Map(), { shareLeftover: false }
    );
    assert.equal(plan.lines.every(l => l.reuse.length === 0), true);
  });
});
