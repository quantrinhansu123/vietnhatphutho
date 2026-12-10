import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldShowAllSelectedOptions } from '../../src/components/shared/SearchableSelect';

const label = 'NHỰA SÓNG TRẮNG - 9 SÓNG - 6ZEM - (đm 4.8 kg/6m) - 2,4m - NP';

test('reopening a selected production name with decimal comma shows all sibling lengths', () => {
  assert.equal(shouldShowAllSelectedOptions(label, label, true), true);
  assert.equal(shouldShowAllSelectedOptions('  ' + label.toLowerCase() + '  ', label, true), true);
});

test('selected labels may contain multiple commas, or use a decimal point', () => {
  const multiple = 'NHỰA SÓNG - (đm 4,8 kg/6m) - 2,4m - NP';
  assert.equal(shouldShowAllSelectedOptions(multiple, multiple, true), true);
  assert.equal(shouldShowAllSelectedOptions(label.replace('2,4m', '2.4m'), label.replace('2,4m', '2.4m'), true), true);
});

test('typing a different query still applies search; empty/disabled queries retain normal behavior', () => {
  assert.equal(shouldShowAllSelectedOptions('2,5m', label, true), false);
  assert.equal(shouldShowAllSelectedOptions('TRẮNG,NP', label, true), false);
  assert.equal(shouldShowAllSelectedOptions('', label, true), false);
  assert.equal(shouldShowAllSelectedOptions('', '', true), false);
  assert.equal(shouldShowAllSelectedOptions(label, label, false), false);
});
