import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPlanDateWithDayOfWeek,
  resolveShiftTimeFrame,
  getShiftSortWeight,
  formatShiftLabel
} from '../../src/features/ke-hoach-san-xuat/staffAssignmentMatrixHelpers';

test('formatPlanDateWithDayOfWeek formats Vietnamese date with day of week', () => {
  // 2026-07-22: 2026-07-22 is Wednesday (Thứ Tư)
  const formatted = formatPlanDateWithDayOfWeek('2026-07-22');
  assert.match(formatted, /Thứ Tư/);
  assert.match(formatted, /22\/07\/2026/);

  // Fallback on empty
  assert.equal(formatPlanDateWithDayOfWeek(''), '');
});

test('resolveShiftTimeFrame resolves correct standard time frame', () => {
  assert.equal(resolveShiftTimeFrame('12C1'), '06:00 - 18:00');
  assert.equal(resolveShiftTimeFrame('Ca Ngày (12C1)'), '06:00 - 18:00');
  assert.equal(resolveShiftTimeFrame('12C2'), '18:00 - 06:00');
  assert.equal(resolveShiftTimeFrame('Ca Đêm'), '18:00 - 06:00');
  assert.equal(resolveShiftTimeFrame('CA1'), '06:00 - 14:00');
  assert.equal(resolveShiftTimeFrame('Ca 8A'), '06:00 - 14:00');
  assert.equal(resolveShiftTimeFrame('CA2'), '14:00 - 22:00');
  assert.equal(resolveShiftTimeFrame('CA3'), '22:00 - 06:00');
  assert.equal(resolveShiftTimeFrame('HC'), '07:30 - 16:30');
  assert.equal(resolveShiftTimeFrame('Hành chính'), '07:30 - 16:30');
  assert.equal(resolveShiftTimeFrame('Ca đặc biệt (08:00 - 17:00)'), '08:00 - 17:00');
});

test('getShiftSortWeight prioritizes standard shifts in logical chronological order', () => {
  const w12C1 = getShiftSortWeight('12C1');
  const w12C2 = getShiftSortWeight('12C2');
  const wCA1 = getShiftSortWeight('CA1');
  const wCA2 = getShiftSortWeight('CA2');
  const wHC = getShiftSortWeight('HC');

  assert.ok(w12C1 < w12C2);
  assert.ok(w12C2 < wCA1);
  assert.ok(wCA1 < wCA2);
  assert.ok(wCA2 < wHC);
});

test('formatShiftLabel formats short shift label cleanly', () => {
  assert.equal(formatShiftLabel('12C1'), 'Ca 12C1');
  assert.equal(formatShiftLabel('Ca 12C2'), 'Ca 12C2');
  assert.equal(formatShiftLabel('8A'), 'Ca 8A');
});
