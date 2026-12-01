import assert from 'node:assert/strict';
import test from 'node:test';
import { splitWorkerAllocationRows } from '../../src/features/ke-hoach-san-xuat/workAllocationGroups';

test('split worker/shift rows without merging different shifts or changing assignments', () => {
  const rows = [
    { id: 'NS01', shift: '12C1', assigned: [{ id: 'cv-1' }] },
    { id: 'NS01', shift: '12C2', assigned: [] },
    { id: 'NS02', shift: '12C1', assigned: [] },
    { id: 'NS02', shift: '12C2', assigned: [{ id: 'lsx-1' }, { id: 'cv-2' }] }
  ];
  const before = structuredClone(rows);
  const groups = splitWorkerAllocationRows(rows);
  assert.deepEqual(groups.assigned, [rows[0], rows[3]]);
  assert.deepEqual(groups.unassigned, [rows[1], rows[2]]);
  assert.equal(groups.assigned.length + groups.unassigned.length, rows.length);
  assert.deepEqual(rows, before);
});

test('empty, all-assigned and all-unassigned groups have no missing rows', () => {
  assert.deepEqual(splitWorkerAllocationRows([]), { assigned: [], unassigned: [] });
  const busy = [{ assigned: ['cv-1'] }];
  const idle = [{ assigned: [] }];
  assert.deepEqual(splitWorkerAllocationRows(busy), { assigned: busy, unassigned: [] });
  assert.deepEqual(splitWorkerAllocationRows(idle), { assigned: [], unassigned: idle });
});
