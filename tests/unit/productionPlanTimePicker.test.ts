import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TimePickerInput } from '../../src/features/ke-hoach-san-xuat/TimePickerInput';
import { WorkPlanEditor } from '../../src/features/ke-hoach-san-xuat/WorkPlanEditor';

test('TimePickerInput renders input with value, placeholder and clock icon button', () => {
  const html = renderToStaticMarkup(
    React.createElement(TimePickerInput, {
      value: '08:30',
      onChange: () => {},
      placeholder: 'HH:mm',
      ariaLabel: 'Giờ bắt đầu'
    })
  );

  assert.ok(html.includes('value="08:30"'), 'Should render current value in input');
  assert.ok(html.includes('placeholder="HH:mm"'), 'Should render HH:mm placeholder');
  assert.ok(html.includes('aria-label="Giờ bắt đầu"'), 'Should have aria-label for accessibility');
  assert.ok(html.includes('title="Chọn giờ"'), 'Should render clock button with title');
  assert.ok(html.includes('Mở bộ chọn giờ'), 'Should render clock button with descriptive aria-label');
  assert.ok(html.includes('lucide-clock'), 'Should render clock icon');
});

test('TimePickerInput handles empty values and disabled states', () => {
  const emptyHtml = renderToStaticMarkup(
    React.createElement(TimePickerInput, {
      value: '',
      onChange: () => {},
      placeholder: 'HH:mm'
    })
  );
  assert.ok(emptyHtml.includes('value=""'), 'Should handle empty value');

  const disabledHtml = renderToStaticMarkup(
    React.createElement(TimePickerInput, {
      value: '14:00',
      disabled: true,
      onChange: () => {}
    })
  );
  assert.ok(disabledHtml.includes('disabled=""') || disabledHtml.includes('disabled'), 'Should propagate disabled attribute');
});

test('WorkPlanEditor renders TimePickerInput for both start and end time fields in each task row', () => {
  const mockLine = {
    id: 'line-1',
    nguon: 'ke_hoach_cv',
    position: 'MAY01',
    shift: '12C1',
    workTasks: [
      {
        id: 'task-1',
        staff: 'NS01',
        description: 'Bảo trì máy',
        startTime: '08:00',
        endTime: '10:30',
        note: 'Kiểm tra dầu mỡ'
      }
    ]
  };

  const html = renderToStaticMarkup(
    React.createElement(WorkPlanEditor, {
      lines: [mockLine as any],
      machines: [{ code: 'MAY01', name: 'Máy cắt 1' } as any],
      shifts: [{ value: '12C1', label: '12C1 (06:00 - 18:00)' }],
      workNames: ['Bảo trì máy'],
      selectedIds: new Set(['line-1']),
      onSelect: () => {},
      onUpdate: () => {},
      onRemove: () => {},
      staffOptions: () => ['NS01']
    })
  );

  assert.ok(html.includes('value="08:00"'), 'Should render task startTime');
  assert.ok(html.includes('value="10:30"'), 'Should render task endTime');
  assert.ok(html.includes('aria-label="Giờ bắt đầu nhóm 1 dòng 1"'), 'Should label start time properly');
  assert.ok(html.includes('aria-label="Giờ kết thúc nhóm 1 dòng 1"'), 'Should label end time properly');
  assert.ok(html.match(/lucide-clock/g)?.length! >= 2, 'Should render at least 2 clock icons for start and end time');
});
