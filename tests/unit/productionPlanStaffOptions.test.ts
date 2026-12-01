import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getAvailablePlanStaffIds, loadSavedPlanStaffAssignments, type StaffAssignmentLine
} from '../../src/features/ke-hoach-san-xuat/staffOptions';

const candidates = ['NS01', 'NS02', 'NS03', 'NS04'];
const work: StaffAssignmentLine = {
  id: 'cv-1', staff: ' NS01, NS02 ', planDate: '2026-12-01', shift: '12C1', position: 'MAY01'
};
const empty: StaffAssignmentLine = { ...work, id: 'cv-2', staff: '' };

test('hide staff only on another selected row in the same date, shift and machine', () => {
  assert.deepEqual(getAvailablePlanStaffIds(candidates, empty, [work, empty]), ['NS03', 'NS04']);
});

test('12C1 staff remain selectable in 12C2 even when both shifts are filtered', () => {
  const night = { ...empty, shift: '12C2' };
  assert.deepEqual(getAvailablePlanStaffIds(candidates, night, [work, night]), candidates);
});

test('different machine or date never excludes the employee', () => {
  assert.deepEqual(getAvailablePlanStaffIds(candidates, { ...empty, position: 'MAY02' }, [work]), candidates);
  assert.deepEqual(getAvailablePlanStaffIds(candidates, { ...empty, planDate: '2026-12-02' }, [work]), candidates);
});

test('multi-shift orders conflict only on the individual overlapping shifts', () => {
  const mixed = { ...work, shift: '12C1, 12C2' };
  assert.deepEqual(getAvailablePlanStaffIds(candidates, { ...empty, shift: '12C2' }, [mixed]), ['NS03', 'NS04']);
  assert.deepEqual(getAvailablePlanStaffIds(candidates, { ...empty, shift: 'HC1' }, [mixed]), candidates);
});

test('match machine ID/code/name aliases and shift labels from saved snapshots', () => {
  const machines = [{ id: 'machine-1', code: 'MAY01', name: 'Máy Đặc 1' }];
  const saved = { ...work, id: 'saved:p1:row', position: 'Máy Đặc 1', shift: '12C1 (06:00 - 18:00)' };
  assert.deepEqual(getAvailablePlanStaffIds(candidates, empty, [saved], machines), ['NS03', 'NS04']);
  assert.deepEqual(getAvailablePlanStaffIds(candidates, { ...empty, position: 'machine-1' }, [saved], machines), ['NS03', 'NS04']);
});

test('unassigned machine or shift does not guess an exclusion scope', () => {
  assert.deepEqual(getAvailablePlanStaffIds(candidates, { ...empty, position: '' }, [work]), candidates);
  assert.deepEqual(getAvailablePlanStaffIds(candidates, { ...empty, shift: '' }, [work]), candidates);
});

test('retain own staff even in conflicting saved snapshots; never alter assignments', () => {
  const saved = { ...work, id: 'saved:p1:row', staff: 'NS01, NS99' };
  const own = { ...empty, staff: 'NS01, NS99' };
  const before = structuredClone([saved, own]);
  assert.deepEqual(getAvailablePlanStaffIds(candidates, own, [saved, own]), candidates);
  assert.deepEqual([saved, own], before);
});

test('removal, unchecking or filtering out an assignment releases its staff', () => {
  assert.deepEqual(getAvailablePlanStaffIds(candidates, empty, [{ ...work, staff: 'NS02' }]), ['NS01', 'NS03', 'NS04']);
  assert.deepEqual(getAvailablePlanStaffIds(candidates, empty, []), candidates);
});

test('ignore unassigned placeholders and preserve candidate order', () => {
  const before = [...candidates];
  assert.deepEqual(getAvailablePlanStaffIds(candidates, empty, [{ ...work, staff: '-, Chưa phân công, ' }]), candidates);
  assert.deepEqual(candidates, before);
});

test('load other saved plans in the exact day, exclude edited plan and retain scope', async () => {
  const requests: string[] = [];
  const request = (async (url: string) => {
    requests.push(url);
    return Response.json(url.includes('?ngay=') ? { plans: [
      { id: 'edit', ngay_ke_hoach: '2026-12-01' },
      { id: 'other', ngay_ke_hoach: '2026-12-01' },
      { id: 'outside', ngay_ke_hoach: '2026-12-02' }
    ] } : {
      plan: { id: 'other', ngay_ke_hoach: '2026-12-01' },
      lines: [{ id: 'row1', nhan_su: 'NS01', ca: '12C1', may: 'MAY01' }]
    });
  }) as typeof fetch;
  const saved = await loadSavedPlanStaffAssignments('2026-12-01', 'edit', request);
  assert.equal(requests.length, 2);
  assert.ok(requests[1].endsWith('id=other'));
  assert.deepEqual(getAvailablePlanStaffIds(candidates, empty, saved), ['NS02', 'NS03', 'NS04']);
  assert.deepEqual(getAvailablePlanStaffIds(candidates, { ...empty, shift: '12C2' }, saved), candidates);
  assert.deepEqual(getAvailablePlanStaffIds(candidates, { ...empty, position: 'MAY02' }, saved), candidates);
});

test('no stale edited snapshot prevents removing staff in its draft', async () => {
  const request = (async () => Response.json({ plans: [{ id: 'edit', ngay_ke_hoach: '2026-12-01' }] })) as typeof fetch;
  assert.deepEqual(await loadSavedPlanStaffAssignments('2026-12-01', 'edit', request), []);
});

test('surface failed or capped saved-plan reads rather than claim full coverage', async () => {
  await assert.rejects(loadSavedPlanStaffAssignments('2026-12-01', '', (async () =>
    new Response('', { status: 500 })) as typeof fetch), /Không thể đối chiếu/);
  await assert.rejects(loadSavedPlanStaffAssignments('2026-12-01', '', (async () =>
    Response.json({ plans: Array.from({ length: 500 }, () => ({})) })) as typeof fetch), /quá nhiều/);
});

test('reject a detail response for a changed date', async () => {
  const request = (async (url: string) => Response.json(url.includes('?ngay=') ? {
    plans: [{ id: 'other', ngay_ke_hoach: '2026-12-01' }]
  } : { plan: { ngay_ke_hoach: '2026-12-02' }, lines: [] })) as typeof fetch;
  await assert.rejects(loadSavedPlanStaffAssignments('2026-12-01', '', request), /không khớp ngày/);
});
