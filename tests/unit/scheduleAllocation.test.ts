import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scheduleStaffMap, assignScheduleWorker, scheduleGroupId, scheduleAllocationLines, type AllocationScheduleRow } from '../../src/features/ke-hoach-san-xuat/scheduleAllocation';
import { expandWorkTaskLines } from '../../src/features/ke-hoach-san-xuat/workTasks';

const date = '2026-12-08';
const row = (overrides: Partial<AllocationScheduleRow> = {}): AllocationScheduleRow => ({
  ngay_lam_viec: date, ca_lam_viec: '12C1', ma_may: 'SONG2', may: 'Máy Sóng 2 (máy mới)',
  ma_nhan_su: 'NS1', vai_tro: 'Trưởng ca', ghi_chu: 'Công việc 1',
  thoi_gian_bat_dau: '06:00', thoi_gian_ket_thuc: '18:00', ...overrides
});

test('hiện đủ 5 nhân sự đã xếp lịch dù chưa gắn bất kỳ lệnh SX nào', () => {
  const rows = [row(), ...[2, 3, 4, 5].map(id => row({ ma_nhan_su: `NS${id}`, ghi_chu: '', vai_tro: '' }))];
  const lines = scheduleAllocationLines(rows, date);
  assert.equal(lines.length, 1);
  const allocations = expandWorkTaskLines(lines);
  assert.deepEqual(allocations.map(line => line.staff), ['NS1', 'NS2', 'NS3', 'NS4', 'NS5']);
  assert.equal(allocations[0].congViec, 'Công việc 1');
  assert.match(allocations[0].note, /Trưởng ca/);
  assert.equal(allocations[0].workTime, '06:00 – 18:00');
  assert.equal(allocations[4].congViec, 'Chưa nhập công việc');
  assert.equal(allocations[4].note, 'Chưa phân vị trí');
});

test('tách đúng ngày, ca và máy; không lẫn người giữa các ca', () => {
  const lines = scheduleAllocationLines([row(), row({ ngay_lam_viec: '2026-12-09', ma_nhan_su: 'OTHER' }),
    row({ ca_lam_viec: '12C2', ma_nhan_su: 'NS2' }), row({ ma_may: 'DAC1', ma_nhan_su: 'NS3' })], date);
  assert.deepEqual(lines.map(line => [line.position, line.shift, line.staff]), [
    ['SONG2', '12C1', 'NS1'], ['SONG2', '12C2', 'NS2'], ['DAC1', '12C1', 'NS3']
  ]);
});

test('mỗi người giữ công việc, vai trò và giờ riêng; mã lệnh chỉ là tham chiếu', () => {
  const input = [row({ ma_lenh_sx: 'LSX01' }), row({ ma_nhan_su: 'NS2', vai_tro: 'Trộn', ghi_chu: 'Trộn nguyên liệu', thoi_gian_bat_dau: '08:00' })];
  const snapshot = JSON.stringify(input);
  const lines = expandWorkTaskLines(scheduleAllocationLines(input, date));
  assert.match(lines[0].note, /Lệnh SX: LSX01/);
  assert.equal(lines[1].congViec, 'Trộn nguyên liệu');
  assert.equal(lines[1].workTime, '08:00 – 18:00');
  assert.match(lines[1].note, /Trộn/);
  assert.equal(JSON.stringify(input), snapshot);
});

const transfer = { workerRef: 'NS1', shift: '12C1', from: { lineId: scheduleGroupId('SONG2', '12C1') },
  target: { kind: 'existing' as const, lineId: scheduleGroupId('DAC1', '12C1') } };

test('khớp mã nhân sự của lịch thay vì UUID danh mục, không nhân đôi một người', () => {
  const names = scheduleStaffMap({ branches: [{ departments: [{ name: 'Phân xưởng sản xuất', members: [
    { id: 'uuid-1', code: 'NS1', name: 'Bùi Văn Sỹ' }
  ] }] }] }, [row()]);
  assert.deepEqual([...names], [['NS1', 'Bùi Văn Sỹ']]);
});

test('luân chuyển giữ công việc, vai trò, giờ và các đồng nghiệp tại hai máy', async () => {
  const calls: Array<{ machine: string; rows: AllocationScheduleRow[] }> = [];
  await assignScheduleWorker([row(), row({ ma_nhan_su: 'NS2' }), row({ ma_may: 'DAC1', ma_nhan_su: 'NS3' })], date, transfer,
    async (machine, _shift, rows) => { calls.push({ machine, rows }); });
  assert.deepEqual(calls.map(call => [call.machine, call.rows.map(row => row.ma_nhan_su)]), [['SONG2', ['NS2']], ['DAC1', ['NS3', 'NS1']]]);
  const moved = calls[1].rows[1];
  assert.equal(moved.vai_tro, 'Trưởng ca');
  assert.equal(moved.ghi_chu, 'Công việc 1');
  assert.equal(moved.thoi_gian_bat_dau, '06:00');
});

test('luân chuyển nhận giờ bắt đầu và kết thúc đã sửa trong hộp thoại', async () => {
  const original = [row()];
  let moved: AllocationScheduleRow | undefined;
  await assignScheduleWorker(original, date, { ...transfer, startTime: '07:15', endTime: '16:45' },
    async (machine, _shift, rows) => { if (machine === 'DAC1') moved = rows[0]; });
  assert.equal(moved?.thoi_gian_bat_dau, '07:15');
  assert.equal(moved?.thoi_gian_ket_thuc, '16:45');
  assert.equal(original[0].thoi_gian_bat_dau, '06:00');
});

test('khôi phục người về máy cũ khi máy đích không lưu được', async () => {
  const calls: AllocationScheduleRow[][] = [];
  await assert.rejects(assignScheduleWorker([row()], date, transfer, async (machine, _shift, rows) => {
    calls.push(rows);
    if (machine === 'DAC1') throw new Error('save failed');
  }), /save failed/);
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[0], []);
  assert.deepEqual(calls[2], [row()]);
});

test('không ghi đè khi người đã chuyển máy trước khi bấm lưu', async () => {
  await assert.rejects(assignScheduleWorker([], date, transfer, async () => { assert.fail('Không được ghi dữ liệu'); }), /Lịch nguồn đã thay đổi/);
});
