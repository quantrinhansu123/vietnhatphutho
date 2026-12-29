import assert from 'node:assert/strict';
import test from 'node:test';
import { gioCaMacDinh } from './gioCa';

const NGAY = { gioTu: '6', gioDen: '18' };
const DEM = { gioTu: '18', gioDen: '6' };

test('12C1 là ca ngày, 12C2 là ca đêm', () => {
  for (const ca of ['12C1', '12c1', 'Ca 12C1', '12C1 (06:00 - 18:00)', 'C1']) assert.deepEqual(gioCaMacDinh(ca), NGAY, ca);
  for (const ca of ['12C2', '12c2', 'Ca 12C2', '12C2 (18:00 - 06:00)', 'C2', 'Ca đêm']) assert.deepEqual(gioCaMacDinh(ca), DEM, ca);
});
