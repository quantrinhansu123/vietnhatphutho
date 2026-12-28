import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSlipGridLayout,
  clampSlipColumnWidth,
  defaultSlipColumnSettings,
  mergeSlipColumnSettings,
  moveSlipColumn,
  type SlipColumnDef
} from '../../src/features/_shared/slipColumns/model';

const defs: SlipColumnDef[] = [
  { key: 'ma', label: 'Mã', width: 100, required: true },
  { key: 'ten', label: 'Tên', width: 200 },
  { key: 'gia', label: 'Giá', width: 80, available: false },
  { key: 'sl', label: 'SL', width: 60, required: true }
];

test('cột bắt buộc không bị ẩn, cột lạ và cột lặp bị bỏ', () => {
  const merged = mergeSlipColumnSettings(defs, [
    { key: 'sl', visible: false, width: 70 },
    { key: 'xyz', width: 10 },
    { key: 'sl', width: 99 },
    { key: 'ten', visible: false }
  ]);
  assert.deepEqual(merged.map(row => row.key), ['ma', 'sl', 'ten', 'gia']);
  assert.equal(merged.find(row => row.key === 'sl')?.visible, true);
  assert.equal(merged.find(row => row.key === 'sl')?.width, 70);
  assert.equal(merged.find(row => row.key === 'ten')?.visible, false);
});

test('dữ liệu lưu hỏng thì về mặc định', () => {
  assert.deepEqual(mergeSlipColumnSettings(defs, 'hỏng'), defaultSlipColumnSettings(defs));
  assert.deepEqual(mergeSlipColumnSettings(defs, [null, 3]), defaultSlipColumnSettings(defs));
});

test('độ rộng nằm trong giới hạn', () => {
  assert.equal(clampSlipColumnWidth('5', 100), 40);
  assert.equal(clampSlipColumnWidth(5000, 100), 900);
  assert.equal(clampSlipColumnWidth('', 100), 100);
});

test('đổi thứ tự lên và xuống', () => {
  const base = defaultSlipColumnSettings(defs);
  assert.deepEqual(moveSlipColumn(base, 'sl', 'ma').map(row => row.key), ['sl', 'ma', 'ten', 'gia']);
  assert.deepEqual(moveSlipColumn(base, 'ma', 'ten').map(row => row.key), ['ten', 'ma', 'gia', 'sl']);
});

test('cột cố định đứng đầu với vị trí dính cộng dồn; cột không có trên phiếu không chiếm chỗ', () => {
  const settings = defaultSlipColumnSettings(defs).map(row => ({ ...row, pinned: row.key === 'sl' || row.key === 'ten' }));
  const layout = buildSlipGridLayout(defs, settings, 40);
  assert.deepEqual(layout.tracks.map(row => row.key), ['stt', 'ten', 'sl', 'ma', 'thao_tac']);
  assert.deepEqual(layout.tracks.map(row => row.left), [0, 40, 248, null, null]);
  assert.equal(layout.template, '32px 200px 60px minmax(100px, 100fr) 40px');
  assert.equal(layout.minWidth, 32 + 200 + 60 + 100 + 40 + 4 * 8 + 16);
});
