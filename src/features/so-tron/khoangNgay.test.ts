import assert from 'node:assert/strict';
import { test } from 'node:test';
import { doiKhoangNgay, khoangMacDinh } from './khoangNgay';

const HOM_NAY = '2026-12-25';

test('mặc định từ đầu tháng đến hôm nay', () => {
  assert.deepEqual(khoangMacDinh(HOM_NAY), { tu: '2026-12-01', den: HOM_NAY });
  assert.deepEqual(khoangMacDinh('2027-01-01'), { tu: '2027-01-01', den: '2027-01-01' });
});

test('đổi một đầu giữ nguyên đầu kia', () => {
  const cu = khoangMacDinh(HOM_NAY);
  assert.deepEqual(doiKhoangNgay(cu, 'tu', '2026-11-10', HOM_NAY), { tu: '2026-11-10', den: HOM_NAY });
  assert.deepEqual(doiKhoangNgay(cu, 'den', '2026-12-21', HOM_NAY), { tu: '2026-12-01', den: '2026-12-21' });
});

test('chọn ngược thì đầu còn lại đi theo ngày vừa chọn', () => {
  const cu = khoangMacDinh(HOM_NAY);
  assert.deepEqual(doiKhoangNgay(cu, 'tu', '2026-12-28', HOM_NAY), { tu: '2026-12-28', den: '2026-12-28' });
  assert.deepEqual(doiKhoangNgay(cu, 'den', '2026-11-19', HOM_NAY), { tu: '2026-11-19', den: '2026-11-19' });
});

test('xóa một ô thì ô đó về mặc định', () => {
  const cu = { tu: '2026-11-10', den: '2026-11-20' };
  assert.deepEqual(doiKhoangNgay(cu, 'tu', '', HOM_NAY), khoangMacDinh(HOM_NAY));
  assert.deepEqual(doiKhoangNgay(cu, 'den', '', HOM_NAY), { tu: '2026-11-10', den: HOM_NAY });
});
