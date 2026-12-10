import test from 'node:test';
import assert from 'node:assert/strict';
import { scheduleShiftsConflict } from '../../src/utils/scheduleShiftConflict';

test('12C1 và 12C2 không được xếp cùng một người trong ngày', () => {
  assert.equal(scheduleShiftsConflict('12C1', '12C2'), true);
  assert.equal(scheduleShiftsConflict(' 12c2 ', '12C1'), true);
  assert.equal(scheduleShiftsConflict('12C1', '12C1'), true);
  assert.equal(scheduleShiftsConflict('12C1', '8C2'), false);
  assert.equal(scheduleShiftsConflict('', '12C1'), false);
});
