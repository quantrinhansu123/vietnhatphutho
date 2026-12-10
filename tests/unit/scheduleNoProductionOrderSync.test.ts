import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const server = readFileSync('server.ts', 'utf8');

test('lưu lịch máy chỉ ghi người được chọn, không tự gắn lệnh sản xuất', () => {
  const start = server.indexOf("app.post('/api/phan-cong-nhan-su/nhom'");
  const end = server.indexOf("app.delete('/api/phan-cong-nhan-su/nhom'", start);
  assert.ok(start >= 0 && end > start);
  const route = server.slice(start, end);
  assert.doesNotMatch(route, /findLenhSxForMachineDate\s*\(/);
  assert.match(route, /id_lenh_sx:\s*null/);
  assert.match(route, /ma_lenh_sx:\s*null/);
  assert.match(route, /if \(!maNhanSu\) continue/);
});

test('lưu kế hoạch không tự đồng bộ nhân sự vào lịch', () => {
  assert.doesNotMatch(server, /await\s+syncProductionPlanToPhanCongNhanSu\s*\(/);
});
