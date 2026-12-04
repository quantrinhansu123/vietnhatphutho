/**
 * Thuật toán tự gợi ý tấm nguồn theo tấm đích (lệnh cắt lẻ). Thuần, không ghi dữ liệu.
 * Chạy: npx tsx --test tests/unit/cutSourcePlan.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { CutTarget } from '../../src/utils/cutTarget';
import { cutStockKey, type CutStockRow } from '../../src/features/lenh-cat-le/stockSuggestions';
import { cutTargetMismatch, planCutSources, reserveByKey, type CutSourceCandidate } from '../../src/features/lenh-cat-le/sourcePlan';

const target: CutTarget = {
  originCode: 'GOC-01', productId: '', productionName: '', width: '1.22', length: '10',
  doLi: '', doLiDm: '', kgPerUnit: '', quantity: 3, unit: 'Tấm', mang: '', hangPhe: ''
};

function row(length: number, stock: number, extra: Record<string, unknown> = {}): CutStockRow {
  return {
    ma_sp: `SP-${length}`, ma_sp_cu: 'GOC-01', ten_sp: `Tấm ${length}m`, ten_kho: 'Kho Đặc', don_vi: 'Tấm',
    trong_luong_kg_mot_sp: length / 2, so_m2_mot_sp: Math.round(1.22 * length * 1000) / 1000,
    so_m_dai_mot_sp: length, do_day_m: '1.22m', do_dai_m: `${length}m`, do_li: '0.8li',
    ton_cuoi: { sl: stock }, ...extra
  } as CutStockRow;
}
const cand = (r: CutStockRow, region?: string): CutSourceCandidate => ({ key: cutStockKey(r), row: r, region });
const totalSheets = (plan: ReturnType<typeof planCutSources>) => plan.allocations.reduce((s, a) => s + a.sheets, 0);

describe('gợi ý tấm nguồn tự động', () => {
  it('nhận mã gốc từ mã đích có quy cách khổ, không ghép mã tiền tố khác', () => {
    const plan = planCutSources({ ...target, originCode: 'GOC-01*1.22m-10m' }, [cand(row(10, 5))]);
    assert.equal(plan.allocations.length, 1);
    const wrong = planCutSources({ ...target, originCode: 'GOC-010*1.22m-10m' }, [cand(row(10, 5))]);
    assert.equal(wrong.allocations.length, 0);
  });

  it('chỉ chọn nguồn cùng màng và định mức li của SP đích', () => {
    const desired = { ...target, mang: 'ECO', doLiDm: '4.7' };
    const valid = cand(row(10, 5, { mang: 'ECO', do_li_dm: '(đm 4.7 li)' }));
    const otherFilm = cand(row(12, 5, { mang: 'STD', do_li_dm: '(đm 4.7 li)' }));
    const otherGrade = cand(row(15, 5, { mang: 'ECO', do_li_dm: '(đm 4.8 li)' }));
    const result = planCutSources(desired, [valid, otherFilm, otherGrade]);
    assert.equal(result.allocations.length, 1);
    assert.equal(result.allocations[0].row.mang, 'ECO');
    assert.equal(result.skipped['khác định mức li'], 1);
    assert.equal(cutTargetMismatch(desired, valid), null);
    assert.equal(cutTargetMismatch(desired, otherFilm), 'khác màng');
    assert.equal(cutTargetMismatch(desired, otherGrade), 'khác định mức li');
    assert.equal(cutTargetMismatch(desired, cand(row(10, 5, { ma_sp_cu: 'MÃ-KHÁC', mang: 'ECO', do_li_dm: '4.7' }))), 'khác mã gốc');
  });
  it('đủ tồn tấm nguyên đúng quy cách: xuất đúng số tấm, không thừa', () => {
    const plan = planCutSources(target, [cand(row(10, 5)), cand(row(20, 5))]);
    assert.equal(plan.status, 'exact');
    assert.equal(plan.allocations.length, 1);
    assert.equal(plan.allocations[0].row.ma_sp, 'SP-10');
    assert.equal(plan.allocations[0].sheets, 3);
    assert.equal(plan.allocations[0].identical, true);
    assert.equal(plan.missing, 0);
    assert.equal(plan.wasteM2, 0);
  });

  it('hết tồn hoặc tồn đã giữ hết thì không gợi ý', () => {
    assert.equal(planCutSources(target, [cand(row(10, 0))]).status, 'no_stock');
    const r = row(10, 3);
    const reserved = reserveByKey([{ key: cutStockKey(r), qty: 3 }]);
    const plan = planCutSources(target, [cand(r)], { reserved });
    assert.equal(plan.status, 'no_stock');
    assert.equal(plan.allocations.length, 0);
  });

  it('tồn có phần giữ chỉ được gợi ý phần còn lại, không vượt tồn', () => {
    const r = row(10, 3);
    const reserved = reserveByKey([{ key: cutStockKey(r), qty: 1 }]);
    const plan = planCutSources(target, [cand(r)], { reserved });
    assert.equal(plan.status, 'short');
    assert.equal(plan.allocations[0].sheets, 2);
    assert.equal(plan.covered, 2);
    assert.equal(plan.missing, 1);
  });

  it('tấm đúng quy cách không đủ thì thay bằng tấm lớn hơn và minh bạch phần thừa', () => {
    const plan = planCutSources({ ...target, quantity: 3 }, [cand(row(10, 1)), cand(row(25, 2))]);
    assert.notEqual(plan.status, 'short');
    assert.equal(plan.missing, 0);
    assert.equal(plan.usesLarger, true);
    assert.equal(plan.allocations.find(a => a.row.ma_sp === 'SP-10')?.sheets, 1);
    const big = plan.allocations.find(a => a.row.ma_sp === 'SP-25');
    assert.equal(big?.sheets, 1);
    assert.ok((big?.wasteM2 || 0) > 0);
    assert.equal(big?.larger, true);
    assert.ok(plan.warnings.some(w => w.includes('đúng quy cách')));
    for (const a of plan.allocations) assert.ok(a.sheets <= a.available);
  });

  it('tấm lớn cắt dư thì báo rõ số TP dư và diện tích thừa', () => {
    // 3 tấm đích cần, chỉ có tấm 30m ra 3 TP nhưng 25m ra 2 TP (thừa 5m) — thử với đích 2 TP từ 25m.
    const plan = planCutSources({ ...target, quantity: 1 }, [cand(row(25, 2))]);
    assert.equal(plan.allocations[0].sheets, 1);
    assert.equal(plan.allocations[0].piecesPerSheet, 2);
    assert.equal(plan.allocations[0].surplusPieces, 1);
    assert.ok(plan.allocations[0].wasteM2 > 0);
    assert.ok(plan.allocations[0].note.includes('dư 1 TP'));
    assert.equal(plan.surplusPieces, 1);
  });

  it('nhiều nguồn khi một nguồn không đủ, mỗi nguồn không vượt tồn', () => {
    const a = row(10, 2);
    const b = row(10, 2, { ma_sp: 'SP-10B', ten_kho: 'Kho Sóng' });
    const plan = planCutSources({ ...target, quantity: 4 }, [cand(a), cand(b)]);
    assert.equal(plan.status, 'exact');
    assert.equal(plan.allocations.length, 2);
    assert.equal(totalSheets(plan), 4);
    for (const x of plan.allocations) assert.ok(x.sheets <= x.available);
  });

  it('thiếu tồn tổng: dùng hết tồn khớp và báo phần thiếu', () => {
    const plan = planCutSources({ ...target, quantity: 10 }, [cand(row(10, 2)), cand(row(20, 1))]);
    assert.equal(plan.status, 'short');
    assert.equal(plan.covered, 4);
    assert.equal(plan.missing, 6);
    assert.equal(totalSheets(plan), 3);
  });

  it('trùng mã: cùng dòng tồn lặp chỉ tính một lần; cùng mã khác kho tính riêng', () => {
    const r = row(10, 2);
    const dup = planCutSources({ ...target, quantity: 4 }, [cand(r), cand(r)]);
    assert.equal(dup.status, 'short');
    assert.equal(dup.covered, 2);
    assert.equal(dup.skipped['trùng dòng tồn'], 1);
    const otherKho = row(10, 2, { ten_kho: 'Kho Sóng' });
    const both = planCutSources({ ...target, quantity: 4 }, [cand(r), cand(otherKho)]);
    assert.equal(both.status, 'exact');
    assert.equal(totalSheets(both), 4);
  });

  it('không ghép nhầm mã gốc, đơn vị, màng, hàng phế hay miền', () => {
    const rows = [
      cand(row(10, 5, { ma_sp: 'A1', ma_sp_cu: 'GOC-99' })),
      cand(row(10, 5, { ma_sp: 'A2', don_vi: 'Cuộn' })),
      cand(row(10, 5, { ma_sp: 'A3', mang: 'PE' })),
      cand(row(10, 5, { ma_sp: 'A4', hang_phe: 'Phế' })),
      cand(row(10, 5, { ma_sp: 'A5' }), 'Miền Nam')
    ];
    const plan = planCutSources({ ...target, mang: 'OPP', hangPhe: '' }, rows, { regions: ['Miền Bắc'] });
    assert.equal(plan.allocations.length, 0);
    assert.equal(plan.skipped['khác mã gốc'], 1);
    assert.equal(plan.skipped['khác đơn vị'], 1);
    assert.equal(plan.skipped['khác màng'], 3);
    const region = planCutSources(target, [cand(row(10, 5), 'Miền Nam')], { regions: ['Miền Bắc'] });
    assert.equal(region.status, 'no_candidates');
    assert.equal(region.skipped['khác miền'], 1);
    const phe = planCutSources({ ...target, hangPhe: 'Phế' }, [cand(row(10, 5)), cand(row(10, 5, { hang_phe: 'Phế', ten_kho: 'Kho Rỗng' }))]);
    assert.equal(phe.allocations.length, 1);
    assert.equal(phe.allocations[0].row.ten_kho, 'Kho Rỗng');
  });

  it('thiếu thông số đích hoặc nguồn thì không đoán', () => {
    for (const patch of [{ width: '' }, { length: '' }, { quantity: 0 }, { originCode: '' }]) {
      assert.equal(planCutSources({ ...target, ...patch }, [cand(row(10, 5))]).status, 'missing_input');
    }
    const noWeight = planCutSources(target, [cand(row(10, 5, { trong_luong_kg_mot_sp: 0 }))]);
    assert.equal(noWeight.status, 'no_candidates');
    assert.equal(noWeight.skipped['thiếu thông số nguồn'], 1);
    const noKho = planCutSources(target, [cand(row(10, 5, { ten_kho: '' }))]);
    assert.equal(noKho.skipped['thiếu kho'], 1);
  });

  it('cho phép gợi ý nháp từ tồn chưa phân kho khi được yêu cầu và cảnh báo', () => {
    const plan = planCutSources(target, [cand(row(10, 5, { ten_kho: '' }))], { allowUnassigned: true });
    assert.equal(plan.allocations.length, 1);
    assert.ok(plan.warnings.some(message => message.includes('chưa phân kho')));
  });

  it('tấm nhỏ hơn đích không cắt được bị loại', () => {
    const plan = planCutSources({ ...target, length: '30' }, [cand(row(20, 5))]);
    assert.equal(plan.status, 'no_candidates');
    assert.equal(plan.skipped['không cắt được'], 1);
  });

  it('phần thừa dùng lại được ưu tiên khi cùng chi phí diện tích', () => {
    const normal = row(10, 3);
    const remnant = row(10, 3, { ma_sp: 'SP-10R', ten_sp: 'Tấm thừa 10m', is_remnant: true });
    const plan = planCutSources({ ...target, quantity: 2 }, [cand(normal), cand(remnant)]);
    assert.equal(plan.allocations.length, 1);
    assert.equal(plan.allocations[0].row.ma_sp, 'SP-10R');
  });

  it('đơn lớn vẫn tính nhanh và không vượt tồn', () => {
    const plan = planCutSources({ ...target, quantity: 900 }, [cand(row(10, 500)), cand(row(20, 300)), cand(row(25, 100))]);
    assert.equal(plan.missing, 0);
    for (const a of plan.allocations) assert.ok(a.sheets <= a.available);
    assert.ok(plan.allocations.reduce((s, a) => s + a.output, 0) >= 900);
  });
});
