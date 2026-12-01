import assert from 'node:assert/strict';
import test from 'node:test';
import { getNewWorkLineShift } from '../../src/features/ke-hoach-san-xuat/workLineDefaults';
import { shiftNamesMatch } from '../../src/utils/shiftSettings';

for (const selected of [
  ['12C1', '12C2'],
  ['12C2', '12C1'],
  ['12C1'],
  ['12C2'],
  ['12C1, 12C2', '12C2, 12C1'],
  ['12C2, 12C1'],
  ['HC1', 'HC2'],
  ['12C1 (06:00 - 18:00)', '12C2 (18:00 - 06:00)']
]) {
  test(`new CV stays visible with shift filter ${selected.join(' / ')}`, () => {
    const original = [...selected];
    const shift = getNewWorkLineShift(selected);
    assert.ok(shift);
    assert.ok(!shift.includes(','), 'A CV must have exactly one shift');
    assert.ok(selected.some(filter => shiftNamesMatch(shift, filter)));
    assert.deepEqual(selected, original, 'Creating a CV must not change the filter');
  });
}

test('without a shift filter the new CV keeps its unassigned shift', () => {
  assert.equal(getNewWorkLineShift([]), '');
});
