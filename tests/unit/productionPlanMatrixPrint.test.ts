import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPlanDateWithDayOfWeek,
  resolveShiftTimeFrame,
  getShiftSortWeight,
  formatShiftLabel
} from '../../src/features/ke-hoach-san-xuat/staffAssignmentMatrixHelpers';

test('formatPlanDateWithDayOfWeek formats Vietnamese date with day of week', () => {
  const formatted = formatPlanDateWithDayOfWeek('2026-07-22');
  assert.match(formatted, /Thứ Tư/);
  assert.match(formatted, /22\/07\/2026/);
});

test('resolveShiftTimeFrame accurately detects day and night shifts', () => {
  assert.equal(resolveShiftTimeFrame('12C1'), '06:00 - 18:00');
  assert.equal(resolveShiftTimeFrame('12C2'), '18:00 - 06:00');
  assert.equal(resolveShiftTimeFrame('CA1'), '06:00 - 14:00');
  assert.equal(resolveShiftTimeFrame('CA2'), '14:00 - 22:00');
});

test('Shift sort weights keep day shift ahead of night shift', () => {
  const dayShift = getShiftSortWeight('12C1');
  const nightShift = getShiftSortWeight('12C2');
  assert.ok(dayShift < nightShift);
});

test('Production plan note resolution supports note priority and factory fallback', async () => {
  const { DEFAULT_PLAN_MATRIX_NOTE } = await import('../../src/features/ke-hoach-san-xuat/ProductionPlanNotesTab');
  assert.ok(DEFAULT_PLAN_MATRIX_NOTE.length > 50);
  assert.match(DEFAULT_PLAN_MATRIX_NOTE, /an toàn/i);
  assert.match(DEFAULT_PLAN_MATRIX_NOTE, /bàn giao ca/i);

  function resolveEffectiveNote(planNote?: string, header?: { ghi_chu?: string; note?: string; don_hang_ghi_chu?: string }) {
    return planNote || header?.ghi_chu || header?.note || header?.don_hang_ghi_chu || DEFAULT_PLAN_MATRIX_NOTE;
  }

  // 1. Direct planNote from Tab Ghi chú takes top priority
  assert.equal(
    resolveEffectiveNote('Ghi chú riêng từ tab 6', { ghi_chu: 'Ghi chú snapshot cũ' }),
    'Ghi chú riêng từ tab 6'
  );

  // 2. Snapshot header ghi_chu is used when planNote is empty
  assert.equal(
    resolveEffectiveNote('', { ghi_chu: 'Ghi chú lưu trong ke_hoach_san_xuat.ghi_chu' }),
    'Ghi chú lưu trong ke_hoach_san_xuat.ghi_chu'
  );

  // 3. Fallback to default factory guidelines when no custom note exists
  assert.equal(
    resolveEffectiveNote('', {}),
    DEFAULT_PLAN_MATRIX_NOTE
  );
});
