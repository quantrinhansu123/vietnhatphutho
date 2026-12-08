/**
 * Xếp nhiều mã đích lên ít tấm nguồn. Thuần.
 * Chạy: npx tsx --test tests/unit/sheetPacking.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { CutTarget } from '../../src/utils/cutTarget';
import { cutStockKey, type CutStockRow } from '../../src/features/lenh-cat-le/stockSuggestions';
import type { CutSourceCandidate } from '../../src/features/lenh-cat-le/sourcePlan';
import { packCutSheets } from '../../src/features/lenh-cat-le/sheetPacking';

const target = (width: string, length: string, quantity: number, originCode = 'GOC-01'): CutTarget => ({
  originCode, productId: '', productionName: '', width, length,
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

describe('xếp nhiều mã đích lên ít tấm', () => {
  it('4 mã đích khác nhau cùng khổ gộp lên 1 tấm dài', () => {
    const plan = packCutSheets(
      [1, 2, 3, 4].map(n => ({ lineKey: `l${n}`, target: target('1.22', String(n), 1) })),
      [cand(row(1.22, 10, 5))]
    );
    assert.equal(plan.sheets, 1);
    assert.equal(plan.groups.length, 1);
    assert.ok(plan.lines.every(l => l.missing === 0));
  });

  it('miếng không chồng nhau và nằm trong tấm', () => {
    const plan = packCutSheets(
      [{ lineKey: 'a', target: target('0.6', '2', 4) }, { lineKey: 'b', target: target('0.5', '3', 3) }],
      [cand(row(1.22, 6, 3))]
    );
    for (const g of plan.groups) {
      for (const p of g.pieces) {
        assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.l <= g.length + 1e-6 && p.y + p.w <= g.width + 1e-6);
      }
      for (let i = 0; i < g.pieces.length; i++) for (let j = i + 1; j < g.pieces.length; j++) {
        const a = g.pieces[i], b = g.pieces[j];
        const overlap = a.x < b.x + b.l - 1e-9 && b.x < a.x + a.l - 1e-9 && a.y < b.y + b.w - 1e-9 && b.y < a.y + a.w - 1e-9;
        assert.equal(overlap, false);
      }
    }
    assert.ok(plan.lines.every(l => l.missing === 0));
  });

  it('khác mã gốc không chung tấm; hết tồn thì báo thiếu', () => {
    const plan = packCutSheets(
      [{ lineKey: 'a', target: target('1.22', '2', 1) }, { lineKey: 'b', target: target('1.22', '2', 1, 'KHAC') }],
      [cand(row(1.22, 6, 1))]
    );
    assert.equal(plan.lines[0].missing, 0);
    assert.equal(plan.lines[1].missing, 1);
  });

  it('khổ đích trống: miếng chiếm trọn khổ tấm', () => {
    const plan = packCutSheets([{ lineKey: 'a', target: target('', '2', 3) }], [cand(row(1.22, 6, 2))]);
    assert.equal(plan.sheets, 1);
    assert.equal(plan.lines[0].missing, 0);
  });

  it('ưu tiên tấm cùng khổ (cắt dài) trước hạ khổ', () => {
    const plan = packCutSheets(
      [{ lineKey: 'a', target: target('1.22', '2', 1) }],
      [cand(row(2.44, 2, 5)), cand(row(1.22, 4, 5))]
    );
    assert.equal(plan.groups[0].tier, 'length');
  });

  it('không dùng quá tồn', () => {
    const plan = packCutSheets(
      [{ lineKey: 'a', target: target('1.22', '6', 3) }],
      [cand(row(1.22, 6, 2))]
    );
    assert.equal(plan.sheets, 2);
    assert.equal(plan.lines[0].missing, 1);
  });
});

describe('gộp lên tấm to khi có', () => {
  it('2 miếng cùng khổ gộp lên 1 tấm dài thay vì 2 tấm nhỏ', () => {
    // tấm nhỏ 1.08×2.5 (đủ cho từng miếng) và tấm to 1.08×5 (đủ cho cả hai)
    const plan = packCutSheets(
      [{ lineKey: 'a', target: target('1.08', '2.2', 1) }, { lineKey: 'b', target: target('1.08', '2', 1) }],
      [cand(row(1.08, 2.5, 10)), cand(row(1.08, 5, 10))]
    );
    assert.equal(plan.sheets, 1);
    assert.equal(plan.groups[0].length, 5);
    assert.ok(plan.lines.every(l => l.missing === 0));
  });

  it('không có tấm to thì vẫn mỗi miếng một tấm nhỏ', () => {
    const plan = packCutSheets(
      [{ lineKey: 'a', target: target('1.08', '2.2', 1) }, { lineKey: 'b', target: target('1.08', '2', 1) }],
      [cand(row(1.08, 2.5, 10))]
    );
    assert.equal(plan.sheets, 2);
  });
});

describe('ưu tiên tấm nhỏ / lẻ trước, tấm nguyên sau', () => {
  it('không dùng cuộn to chỉ để giảm số tấm', () => {
    const plan = packCutSheets(
      [{ lineKey: 'a', target: target('1.08', '2.2', 1) }, { lineKey: 'b', target: target('1.08', '2', 1) }],
      [cand(row(1.08, 2.5, 10)), cand(row(1.08, 30, 10))]
    );
    assert.equal(plan.sheets, 2);
    assert.ok(plan.groups.every(g => g.length === 2.5));
  });

  it('phần thừa (lẻ) được dùng trước tấm nguyên cùng khổ', () => {
    const remnant = cand({ ...row(1.22, 4, 1), ma_sp: 'LE', is_remnant: true } as CutStockRow);
    const whole = cand(row(1.22, 3, 5));
    const plan = packCutSheets([{ lineKey: 'a', target: target('1.22', '2', 1) }], [whole, remnant]);
    assert.equal(plan.groups[0].row.ma_sp, 'LE');
  });
});

describe('ưu tiên cắt mét dài, thiếu mới hạ khổ', () => {
  it('còn tấm cùng khổ thì không hạ khổ dù tấm hạ khổ nhỏ hơn', () => {
    const plan = packCutSheets(
      [{ lineKey: 'a', target: target('1.22', '2', 2) }],
      [cand(row(2.44, 2, 5)), cand(row(1.22, 6, 5))]
    );
    assert.ok(plan.groups.every(g => g.tier === 'length'));
    assert.equal(plan.lines[0].missing, 0);
  });

  it('hết tấm cùng khổ mới chuyển sang hạ khổ', () => {
    const plan = packCutSheets(
      [{ lineKey: 'a', target: target('1.22', '2', 4) }],
      [cand(row(1.22, 2, 1)), cand(row(2.44, 2, 5))]
    );
    assert.ok(plan.groups.some(g => g.tier === 'same' || g.tier === 'length'));
    assert.ok(plan.groups.some(g => g.tier === 'width'));
    assert.equal(plan.lines[0].missing, 0);
  });
});

describe('ưu tiên cuộn nhập kho cũ', () => {
  it('cùng nhóm cắt thì dùng lô nhập cũ trước', () => {
    const older = cand({ ...row(1.22, 6, 3), ma_sp: 'CU', ngay_nhap_cu: '2026-01-05' } as CutStockRow);
    const newer = cand({ ...row(1.22, 4, 3), ma_sp: 'MOI', ngay_nhap_cu: '2026-11-20' } as CutStockRow);
    const plan = packCutSheets([{ lineKey: 'a', target: target('1.22', '2', 1) }], [newer, older]);
    assert.equal(plan.groups[0].row.ma_sp, 'CU');
    assert.equal(plan.groups[0].ngayNhapCu, '2026-01-05');
  });
});
