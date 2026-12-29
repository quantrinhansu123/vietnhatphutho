/** npx tsx --test tests/unit/entryDateLots.test.ts */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { splitByEntryDate, type LotMovement } from '../../src/features/kho-hang/entryDateLots';

const move = (loai_phieu: string, date: string, so_luong: number): LotMovement => ({
  loai_phieu,
  ngay_phieu: date,
  entryDate: date,
  so_luong,
  trong_luong_kg: so_luong * 10
});
const totals = (movements: LotMovement[]) =>
  splitByEntryDate(movements).map(lot => [
    lot.date,
    lot.movements.reduce((sum, m) => sum + (m.loai_phieu === 'xuat' ? -m.so_luong : m.so_luong), 0)
  ]);

describe('splitByEntryDate', () => {
  it('mỗi ngày nhập một dòng, cùng ngày gộp lại', () => {
    assert.deepEqual(
      totals([move('nhap', '2026-11-13', 10), move('nhap', '2026-10-23', 10), move('nhap', '2026-11-19', 3), move('nhap', '2026-11-19', 2)]),
      [['2026-10-23', 10], ['2026-11-13', 10], ['2026-11-19', 5]]
    );
  });

  it('xuất trừ ngày cũ nhất trước và chia đúng khối lượng', () => {
    const movements = [move('nhap', '2026-10-23', 10), move('nhap', '2026-11-13', 10), move('xuat', '2026-12-30', 14)];
    assert.deepEqual(totals(movements), [['2026-10-23', 0], ['2026-11-13', 6]]);
    const lots = splitByEntryDate(movements);
    assert.equal(lots[1].movements[1].trong_luong_kg, 40);
  });

  it('xuất quá tồn hoặc không có phiếu nhập vẫn giữ đủ số xuất', () => {
    assert.deepEqual(totals([move('nhap', '2026-10-23', 2), move('xuat', '2026-12-30', 5)]), [['2026-10-23', -3]]);
    assert.deepEqual(totals([move('xuat', '2026-12-30', 5)]), [['', -5]]);
  });
});
