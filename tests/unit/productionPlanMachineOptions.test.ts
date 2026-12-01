import assert from 'node:assert/strict';
import test from 'node:test';
import { sortMachineOptionsByCode } from '../../src/features/ke-hoach-san-xuat/machineOptions';

test('machine options use ascending natural code order, not machine names', () => {
  const machines = [
    { code: 'MAY06', name: 'Máy Tạo Hạt 1' },
    { code: 'MAY07', name: 'Máy Tạo Hạt 2' },
    { code: 'MAY08', name: 'Máy Băm Nước' },
    { code: 'MAY02', name: 'Máy Sóng 1 (máy cũ)' },
    { code: 'MAY01', name: 'Máy Đặc 1' },
    { code: 'MAY10', name: 'Máy 10' },
    { code: 'MAY2', name: 'Máy 2' }
  ];
  const original = [...machines];
  const sorted = sortMachineOptionsByCode(machines);
  assert.deepEqual(sorted.map(machine => machine.code),
    ['MAY01', 'MAY02', 'MAY2', 'MAY06', 'MAY07', 'MAY08', 'MAY10']);
  assert.deepEqual(machines, original, 'Do not reorder the shared catalog');
  for (const machine of sorted) {
    assert.ok(machines.includes(machine), 'Keep option identities and all fields unchanged');
  }
});

test('empty and single-machine catalogs remain usable', () => {
  assert.deepEqual(sortMachineOptionsByCode([]), []);
  const machine = { code: 'MAY01', name: 'Máy Đặc 1' };
  assert.deepEqual(sortMachineOptionsByCode([machine]), [machine]);
});
