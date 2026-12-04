import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { MachineRow } from '../../src/features/danh-sach-may';
import type { ProductionPlanLine } from '../../src/features/ke-hoach-san-xuat';
import { WorkAllocationView } from '../../src/features/ke-hoach-san-xuat/WorkAllocationView';

function makeMachine(id: string, code: string, name: string): MachineRow {
  return {
    id,
    code,
    name,
    type: '-',
    branch: '-',
    location: '-',
    status: '-',
    note: '',
    dinhLuong: '',
    mixingRatios: []
  };
}

function makeLine(overrides: Partial<ProductionPlanLine>): ProductionPlanLine {
  return {
    id: 'line-1',
    nguon: 'lenh_sx',
    code: 'LSX-01',
    name: 'LSX-01',
    productCode: '',
    productName: '',
    quantity: '',
    unit: '',
    products: [],
    status: '',
    orderRef: '',
    position: 'Máy Đặc 1',
    staff: 'NS01',
    shift: '12C1',
    priority: 1,
    note: '',
    danhSachPtdm: [],
    ...overrides
  };
}

const machines: MachineRow[] = [
  makeMachine('m-1', 'MAY01', 'Máy Đặc 1'),
  makeMachine('m-2', 'SONG01', 'Sóng 1')
];

const staffMap = new Map<string, string>([['NS01', 'Bùi Giang Đông']]);

test('worker table renders separate Máy / khu vực and Công việc columns without merging them', () => {
  const html = renderToStaticMarkup(
    React.createElement(WorkAllocationView, {
      mode: 'workers',
      lines: [
        makeLine({
          id: 'cv-1',
          nguon: 'ke_hoach_cv',
          code: '',
          position: 'Máy Đặc 1',
          shift: '12C1',
          workTasks: [
            {
              id: 'task-1',
              staff: 'NS01',
              description: 'bảo trì',
              startTime: '06:00',
              endTime: '08:00',
              note: 'fsfsf'
            }
          ]
        })
      ],
      machines,
      staffMap,
      shifts: ['12C1']
    })
  );

  assert.match(html, />Máy \/ khu vực<\/th>/);
  assert.match(html, />Công việc<\/th>/);
  assert.doesNotMatch(html, /Làm gì · tại máy nào/);
  assert.doesNotMatch(html, /Máy\/khu vực:/);

  const cells = [...html.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(match => match[1]);
  assert.equal(cells.length, 5);
  assert.equal(cells[0], 'Bùi Giang Đông');
  assert.equal(cells[1], '12C1');
  assert.match(cells[2], /1 việc/);
  assert.equal(cells[3], 'Máy Đặc 1');
  assert.match(cells[4], /CV: bảo trì/);
  assert.match(cells[4], /Giờ: 06:00 – 08:00/);
  assert.match(cells[4], /fsfsf/);
});

test('worker with multiple tasks across different machines in the same shift renders rowSpan=2 and separate machine/work cells', () => {
  const html = renderToStaticMarkup(
    React.createElement(WorkAllocationView, {
      mode: 'workers',
      lines: [
        makeLine({
          id: 'lsx-1',
          nguon: 'lenh_sx',
          code: 'LSX-01',
          position: 'Máy Đặc 1',
          shift: '12C1',
          staff: 'NS01'
        }),
        makeLine({
          id: 'cv-2',
          nguon: 'ke_hoach_cv',
          code: '',
          position: 'Sóng 1',
          shift: '12C1',
          workTasks: [
            {
              id: 'task-2',
              staff: 'NS01',
              description: 'Vệ sinh trục',
              startTime: '10:00',
              endTime: '11:00',
              note: ''
            }
          ]
        })
      ],
      machines,
      staffMap,
      shifts: ['12C1'],
      onAssignWorker: () => undefined
    })
  );

  const rowSpanCount = (html.match(/rowSpan="2"/gi) || []).length;
  assert.equal(rowSpanCount, 4);

  const rows = [...html.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)][0]?.[1]
    .match(/<tr[^>]*>[\s\S]*?<\/tr>/g) || [];
  assert.equal(rows.length, 2);

  const firstRowCells = [...rows[0].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(match => match[1]);
  const secondRowCells = [...rows[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(match => match[1]);

  assert.equal(firstRowCells.length, 6);
  assert.equal(firstRowCells[3], 'Máy Đặc 1');
  assert.match(firstRowCells[4], /Lệnh SX: LSX-01/);
  assert.match(firstRowCells[5], /\+ Thêm việc/);

  assert.equal(secondRowCells.length, 2);
  assert.equal(secondRowCells[0], 'Sóng 1');
  assert.match(secondRowCells[1], /CV: Vệ sinh trục/);
});

test('worker line created with machine id resolves to machine name in Máy / khu vực column', () => {
  const html = renderToStaticMarkup(
    React.createElement(WorkAllocationView, {
      mode: 'workers',
      lines: [
        makeLine({
          id: 'cv-by-id',
          nguon: 'ke_hoach_cv',
          code: '',
          position: 'm-1',
          shift: '12C1',
          workTasks: [
            {
              id: 'task-3',
              staff: 'NS01',
              description: 'Kiểm tra đầu ca',
              startTime: '',
              endTime: '',
              note: ''
            }
          ]
        })
      ],
      machines,
      staffMap,
      shifts: ['12C1']
    })
  );

  const cells = [...html.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(match => match[1]);
  assert.equal(cells[3], 'Máy Đặc 1');
  assert.doesNotMatch(cells[3], /\bm-1\b/);
});

test('machine table separates Công nhân phụ trách and Công việc columns per task with rowSpan=2', () => {
  const html = renderToStaticMarkup(
    React.createElement(WorkAllocationView, {
      mode: 'machines',
      lines: [
        makeLine({
          id: 'lsx-dh002',
          nguon: 'lenh_sx',
          code: 'LSX-DH002',
          position: 'Máy Đặc 1',
          shift: '12C1',
          staff: 'Chưa phân công'
        }),
        makeLine({
          id: 'cv-bt',
          nguon: 'ke_hoach_cv',
          code: '',
          position: 'Máy Đặc 1',
          shift: '12C1',
          workTasks: [
            {
              id: 'task-bt',
              staff: 'NS01',
              description: 'bảo trì',
              startTime: '06:00',
              endTime: '08:00',
              note: 'fsfsf'
            }
          ]
        })
      ],
      machines: [makeMachine('m-1', 'MAY01', 'Máy Đặc 1')],
      staffMap,
      shifts: ['12C1'],
      onEditMachineWork: () => undefined
    })
  );

  assert.match(html, />Công nhân phụ trách<\/th>/);
  assert.match(html, />Công việc<\/th>/);
  assert.doesNotMatch(html, /Đang làm gì · ai phụ trách/);
  assert.doesNotMatch(html, /Phụ trách:/);

  const rowSpanCount = (html.match(/rowSpan="2"/gi) || []).length;
  assert.equal(rowSpanCount, 4);

  const rows = [...html.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)][0]?.[1]
    .match(/<tr[^>]*>[\s\S]*?<\/tr>/g) || [];
  assert.equal(rows.length, 2);

  const firstRowCells = [...rows[0].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(match => match[1]);
  const secondRowCells = [...rows[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(match => match[1]);

  assert.equal(firstRowCells.length, 6);
  assert.match(firstRowCells[3], /Chưa có người phụ trách/);
  assert.match(firstRowCells[4], /Lệnh SX: LSX-DH002/);
  assert.match(firstRowCells[5], />Sửa<\/button>/);

  assert.equal(secondRowCells.length, 2);
  assert.match(secondRowCells[0], /Bùi Giang Đông/);
  assert.match(secondRowCells[1], /CV: bảo trì/);
  assert.match(secondRowCells[1], /Giờ: 06:00 – 08:00/);
  assert.match(secondRowCells[1], /fsfsf/);
});
