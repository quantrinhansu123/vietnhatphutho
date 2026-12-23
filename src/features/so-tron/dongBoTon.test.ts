import assert from 'node:assert/strict';
import test from 'node:test';
import { dongBoTon } from './dongBoTon';

type Row = Parameters<typeof dongBoTon>[0][number];
const row = (id: string, extra: Partial<Row> = {}): Row => ({
  material_id: id, ma_nvl: id, lay_trong_kho: '', ton_dau_ca: '', ton_dau_tu_dong: true, ...extra
});
const ton = (id: string, kg: number) => ({ keys: [id], kg, taoDong: () => row(id) });
const tom = (rows: Row[]) => rows.map(r => [r.material_id, r.ton_dau_ca]);
const chay = (rows: Row[], t: ReturnType<typeof ton>[], dung: string[] = []) =>
  dongBoTon(rows, t, String, r => dung.includes(r.material_id));

test('NVL còn tồn ngoài phiếu được thêm dòng, kể cả tồn âm; tồn 0 thì không', () => {
  const kq = chay([row('a')], [ton('a', 5), ton('b', 20), ton('c', 0), ton('d', -3)]);
  assert.deepEqual(tom(kq.rows), [['a', '5'], ['b', '20'], ['d', '-3']]);
  assert.deepEqual(kq.them.map(r => r.material_id), ['b', 'd']);
});

test('đồng bộ lại không thêm trùng', () => {
  const lan1 = chay([row('a')], [ton('b', 20)]);
  const lan2 = chay(lan1.rows, [ton('b', 20)]);
  assert.deepEqual(tom(lan2.rows), [['a', ''], ['b', '20']]);
  assert.equal(lan2.them.length, 0);
});

test('đổi sang ca khác thì số của lần đồng bộ trước không còn sót', () => {
  const lan1 = chay([row('a')], [ton('a', 5), ton('b', 20), ton('c', 7)]);
  const lan2 = chay(lan1.rows, [ton('d', 1)], ['c']);
  assert.deepEqual(tom(lan2.rows), [['a', ''], ['c', ''], ['d', '1']]);
});

test('số gõ tay ở NVL ca trước không có thì giữ', () => {
  const kq = chay([row('a', { ton_dau_ca: '9', ton_dau_tu_dong: false, dong_bo: 'them' })], [ton('b', 2)]);
  assert.deepEqual(tom(kq.rows), [['a', '9'], ['b', '2']]);
});
