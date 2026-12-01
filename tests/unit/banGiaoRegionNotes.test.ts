import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeRegion,
  normalizeStore,
  regionNotes,
  syncRegionLegacyNote,
  withUpdatedRegionNotes,
  createRegionNote,
  formatRegionRequirementText
} from '../../src/features/ban-giao-dh/annotations';

test('legacy single note migrates to notes[] without losing text', () => {
  const region = normalizeRegion({
    id: 'rg-1',
    kind: 'region',
    x: 10,
    y: 20,
    w: 30,
    h: 15,
    title: 'VÙNG 1',
    note: 'Phần này làm gọn lại'
  });
  assert.ok(region);
  assert.equal(region!.notes.length, 1);
  assert.equal(region!.notes[0].note, 'Phần này làm gọn lại');
  assert.equal(region!.note, 'Phần này làm gọn lại');
});

test('existing notes[] are kept and adding a note does not overwrite', () => {
  const region = normalizeRegion({
    id: 'rg-2',
    kind: 'region',
    x: 1,
    y: 2,
    w: 3,
    h: 4,
    title: 'Vùng 1',
    note: 'cũ',
    notes: [
      { id: 'rn-a', title: 'Ghi chú 1', note: 'Phần này làm gọn lại' },
      { id: 'rn-b', title: 'Ghi chú 2', note: 'Thêm khoảng trống' }
    ]
  });
  assert.ok(region);
  assert.equal(region!.notes.length, 2);
  const next = withUpdatedRegionNotes(region!, [
    ...region!.notes,
    createRegionNote({ title: 'Ghi chú 3', note: 'Mới' })
  ]);
  assert.equal(next.notes.length, 3);
  assert.equal(next.notes[0].note, 'Phần này làm gọn lại');
  assert.match(next.note, /Phần này làm gọn lại/);
  assert.match(next.note, /Mới/);
});

test('normalizeStore upgrades regions from localStorage shape', () => {
  const store = normalizeStore({
    regions: [
      {
        id: 'rg-legacy',
        kind: 'region',
        x: 5,
        y: 5,
        w: 20,
        h: 10,
        title: 'VÙNG 1',
        note: 'Một ghi chú cũ'
      }
    ],
    elements: []
  });
  assert.equal(store.regions.length, 1);
  assert.equal(regionNotes(store.regions[0]).length, 1);
  assert.equal(syncRegionLegacyNote(store.regions[0].notes), 'Một ghi chú cũ');
});

test('formatRegionRequirementText can copy one note independently', () => {
  const region = normalizeRegion({
    id: 'rg-3',
    kind: 'region',
    x: 0,
    y: 0,
    w: 10,
    h: 10,
    title: 'Vùng 1',
    notes: [
      { id: 'rn-1', title: 'Gọn UI', note: 'Phần này làm gọn lại' },
      { id: 'rn-2', title: 'Spacing', note: 'Thêm khoảng trống' }
    ]
  })!;
  const one = formatRegionRequirementText(region, region.notes[1]);
  assert.match(one, /Thêm khoảng trống/);
  assert.doesNotMatch(one, /Phần này làm gọn lại/);
  const all = formatRegionRequirementText(region);
  assert.match(all, /Phần này làm gọn lại/);
  assert.match(all, /Thêm khoảng trống/);
});
