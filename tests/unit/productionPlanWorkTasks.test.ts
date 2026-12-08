import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  normalizeWorkTasks, workTasksForLine, workTaskSummary, validateWorkTasks, workTaskTime, expandWorkTaskLines,
  type PlanWorkTask
} from '../../src/features/ke-hoach-san-xuat/workTasks';
import { WorkTaskDetails } from '../../src/features/ke-hoach-san-xuat/WorkTaskDetails';
import { getAvailablePlanStaffIds } from '../../src/features/ke-hoach-san-xuat/staffOptions';

const task: PlanWorkTask = {
  id: 'task-1', staff: 'NS01', description: 'Bảo trì máy', startTime: '23:00', endTime: '02:00', note: 'Kiểm tra ổ bi', moTaCv: 'Kiểm tra và thay ổ bi máy'
};
const parent = {
  id: 'cv-1', nguon: 'ke_hoach_cv', staff: 'NS01', congViec: 'Bảo trì máy', note: '',
  position: 'MAY01', shift: '12C2', planDate: '2026-12-01', workTasks: [task]
};

test('old flat snapshot becomes one child without losing staff, description or notes', () => {
  const tasks = workTasksForLine({ staff: 'NS01, NS02', congViec: 'Bảo trì', note: 'Ghi chú cũ' });
  assert.equal(tasks.length, 1);
  assert.deepEqual(tasks[0], {
    id: 'legacy-task', staff: 'NS01, NS02', description: 'Bảo trì', note: 'Ghi chú cũ', startTime: '', endTime: '', moTaCv: ''
  });
  assert.equal(validateWorkTasks(tasks, '12C1 (06:00 - 18:00)'), '');
});

test('JSON save/reopen roundtrip retains every child field and stable IDs', () => {
  const detailed: PlanWorkTask = { ...task, staffDetails: [{ staff: 'NS01', startTime: '23:00', endTime: '02:00', note: 'Phụ trách ổ bi số 3' }] };
  const second = { ...task, id: 'task-2', staff: 'NS02', description: 'Vệ sinh', startTime: '02:00', endTime: '04:00' };
  const stored = JSON.parse(JSON.stringify({ chi_tiet_cong_viec: [detailed, second] }));
  assert.deepEqual(normalizeWorkTasks(stored.chi_tiet_cong_viec), [detailed, second]);
});

test('deleted children are not silently recreated from legacy summary', () => {
  assert.deepEqual(workTasksForLine({ ...parent, workTasks: [] }), []);
  assert.match(validateWorkTasks([]), /ít nhất một/);
});

test('summaries preserve staff union for old consumers without losing child detail', () => {
  assert.deepEqual(workTaskSummary([task, { ...task, id: '2', staff: 'NS01, NS02', description: 'Vệ sinh' }]),
    { staff: 'NS01, NS02', congViec: 'Bảo trì máy; Vệ sinh' });
});

for (const [startTime, endTime] of [['18:00', '23:00'], ['23:00', '02:00'], ['01:00', '04:00'], ['18:00', '06:00']]) {
  test(`overnight shift accepts ${startTime} to ${endTime}`, () => {
    assert.equal(validateWorkTasks([{ ...task, startTime, endTime }], '12C2 (18:00 - 06:00)'), '');
  });
}

test('day shift and overnight shift reject times outside their boundaries', () => {
  assert.ok(validateWorkTasks([{ ...task, startTime: '17:00', endTime: '08:00' }], '12C1 (06:00 - 18:00)'));
  assert.ok(validateWorkTasks([{ ...task, startTime: '04:00', endTime: '08:00' }], '12C2 (18:00 - 06:00)'));
  assert.ok(validateWorkTasks([{ ...task, startTime: '02:00', endTime: '23:00' }], '12C2 (18:00 - 06:00)'));
  assert.equal(validateWorkTasks([{ ...task, startTime: '08:00', endTime: '12:00' }], '12C1 (06:00 - 18:00)'), '');
});

test('reject malformed hours, incomplete pairs and zero-duration tasks', () => {
  for (const [startTime, endTime] of [['24:00', '02:00'], ['23:60', '02:00'], ['2:00', '03:00'], ['08:00', ''], ['', '09:00'], ['08:00', '08:00']]) {
    assert.ok(validateWorkTasks([{ ...task, startTime, endTime }]), `${startTime}/${endTime}`);
  }
});

test('per-worker times must be a valid pair inside the shift', () => {
  assert.equal(validateWorkTasks([{ ...task, staffDetails: [{ staff: 'NS01', startTime: '', endTime: '', note: '' }] }], '12C2 (18:00 - 06:00)'), '');
  assert.ok(validateWorkTasks([{ ...task, staffDetails: [{ staff: 'NS01', startTime: '23:00', endTime: '', note: '' }] }], '12C2 (18:00 - 06:00)'));
  assert.ok(validateWorkTasks([{ ...task, staffDetails: [{ staff: 'NS01', startTime: '06:00', endTime: '08:00', note: '' }] }], '12C2 (18:00 - 06:00)'));
});

test('reject empty description, duplicate child IDs and empty parents', () => {
  assert.ok(validateWorkTasks([{ ...task, description: ' ' }]));
  assert.ok(validateWorkTasks([task, task]));
  assert.ok(validateWorkTasks([]));
});

test('allocation expansion retains machine, shift, child staff and time without mutating parents', () => {
  const before = structuredClone(parent);
  const expanded = expandWorkTaskLines([parent]);
  assert.equal(expanded[0].id, 'cv-1:task-1');
  assert.equal(expanded[0].position, 'MAY01');
  assert.equal(expanded[0].shift, '12C2');
  assert.equal(expanded[0].staff, 'NS01');
  assert.equal(expanded[0].note, task.note);
  assert.deepEqual(parent, before);
  assert.match(workTaskTime(task), /ngày hôm sau/);
});

test('child options keep their own people; removal releases staff and other shifts remain independent', () => {
  const assignments = expandWorkTaskLines([parent]);
  assert.deepEqual(getAvailablePlanStaffIds(['NS01', 'NS02'], assignments[0], assignments), ['NS01', 'NS02']);
  const second = { ...assignments[0], id: 'cv-2:task-2', staff: '' };
  assert.deepEqual(getAvailablePlanStaffIds(['NS01', 'NS02'], second, assignments), ['NS02']);
  assert.deepEqual(getAvailablePlanStaffIds(['NS01', 'NS02'], { ...second, shift: '12C1' }, assignments), ['NS01', 'NS02']);
  assert.deepEqual(getAvailablePlanStaffIds(['NS01', 'NS02'], second, []), ['NS01', 'NS02']);
});

test('shared print/history details include every child, staff name, hours and notes', () => {
  const html = renderToStaticMarkup(React.createElement(WorkTaskDetails, {
    line: { ...parent, workTasks: [{ ...task, staffDetails: [{ staff: 'NS01', startTime: '23:00', endTime: '02:00', note: 'Phụ trách ổ bi số 3' }] }, { ...task, id: '2', description: 'Vệ sinh máy', staff: 'NS02' }] },
    staffMap: new Map([['NS01', 'Công nhân A'], ['NS02', 'Công nhân B']])
  }));
  for (const text of ['Bảo trì máy', 'Vệ sinh máy', 'Công nhân A', 'Công nhân B', '23:00', '02:00', 'Kiểm tra ổ bi', 'Kiểm tra và thay ổ bi máy', 'Phụ trách ổ bi số 3', 'ngày hôm sau']) {
    assert.ok(html.includes(text), text);
  }
});
