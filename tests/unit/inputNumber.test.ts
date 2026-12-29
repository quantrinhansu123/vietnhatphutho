/** npx tsx --test tests/unit/inputNumber.test.ts */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatNumberInput, parseInputNumber, sanitizeDecimalInput } from '../../src/utils';

describe('chuẩn số: phẩy hàng nghìn, chấm thập phân', () => {
  it('đọc ô nhập', () => {
    assert.equal(parseInputNumber('1,500'), 1500);
    assert.equal(parseInputNumber('1.500'), 1.5);
    assert.equal(parseInputNumber('1,250,000.5'), 1250000.5);
    assert.equal(parseInputNumber('1,5'), 1.5);
    assert.equal(parseInputNumber('0,125'), 0.125);
    assert.equal(parseInputNumber('1.234,5'), 1234.5);
    assert.ok(Number.isNaN(parseInputNumber('')));
  });
  it('định dạng lại khi rời ô và khi đang gõ giá', () => {
    assert.equal(formatNumberInput('1500.25'), '1,500.25');
    assert.equal(formatNumberInput('1,5'), '1.5');
    assert.equal(sanitizeDecimalInput('1,0000'), '10,000');
    assert.equal(sanitizeDecimalInput('1,250.'), '1,250.');
  });
});
