import test from 'node:test';
import assert from 'node:assert/strict';
import { findOverStock } from '../../src/utils/nvlOverStock';

const line = (key: string, group: string, qty: number) => ({ key, group, qty });

test('báo dòng vượt tồn, kể cả khi tồn bằng 0', () => {
  const over = findOverStock([line('a', 'x', 10), line('b', 'y', 5)], g => (g === 'x' ? 0 : 5));
  assert.deepEqual([...over], [['a', { stock: 0, total: 10 }]]);
});

test('cộng các dòng chung nguồn trước khi so tồn', () => {
  const over = findOverStock([line('a', 'x', 6), line('b', 'x', 6)], () => 10);
  assert.deepEqual([...over.keys()], ['a', 'b']);
  assert.equal(over.get('a')?.total, 12);
});

test('chưa biết tồn hoặc chưa nhập số lượng thì không báo', () => {
  assert.equal(findOverStock([line('a', 'x', 9)], () => undefined).size, 0);
  assert.equal(findOverStock([line('a', 'x', NaN), line('b', '', 9)], () => 0).size, 0);
});
