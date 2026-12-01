import assert from 'node:assert/strict';
import test from 'node:test';
import { splitMachineAllocationRows } from '../../src/features/ke-hoach-san-xuat/workAllocationGroups';

test('split machine/shift rows into active (has production order work) and paused (no production order work)', () => {
  const rows = [
    { id: 'MAY-01', shift: '12C1', assigned: [{ id: 'lsx-1', nguon: 'lenh_sx' }] },
    { id: 'MAY-01', shift: '12C2', assigned: [] },
    { id: 'MAY-02', shift: '12C1', assigned: [{ id: 'cv-1', nguon: 'ke_hoach_cv' }] },
    { id: 'MAY-02', shift: '12C2', assigned: [{ id: 'lsx-2' }, { id: 'cv-2', nguon: 'ke_hoach_cv' }] }
  ];
  const before = structuredClone(rows);
  const groups = splitMachineAllocationRows(rows);

  // MAY-01 / 12C1 has lenh_sx -> active
  // MAY-02 / 12C2 has legacy lenh_sx (nguon undefined) -> active
  assert.deepEqual(groups.active, [rows[0], rows[3]]);

  // MAY-01 / 12C2 is empty -> paused
  // MAY-02 / 12C1 only has ke_hoach_cv -> paused
  assert.deepEqual(groups.paused, [rows[1], rows[2]]);

  // Total count preserved, input array not mutated
  assert.equal(groups.active.length + groups.paused.length, rows.length);
  assert.deepEqual(rows, before);
});

test('handles empty, all-active, and all-paused machine rows', () => {
  assert.deepEqual(splitMachineAllocationRows([]), { active: [], paused: [] });

  const allActive = [
    { id: 'M1', shift: '12C1', assigned: [{ id: 'lsx-1', nguon: 'lenh_sx' }] },
    { id: 'M2', shift: '12C1', assigned: [{ id: 'lsx-2', nguon: undefined }] }
  ];
  assert.deepEqual(splitMachineAllocationRows(allActive), { active: allActive, paused: [] });

  const allPaused = [
    { id: 'M1', shift: '12C1', assigned: [] },
    { id: 'M2', shift: '12C1', assigned: [{ id: 'cv-1', nguon: 'ke_hoach_cv' }] }
  ];
  assert.deepEqual(splitMachineAllocationRows(allPaused), { active: [], paused: allPaused });
});
