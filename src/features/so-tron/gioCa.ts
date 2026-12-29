import { parseProductionCShift } from '../../utils/shiftSettings';

/** Giờ ca tự điền trên phiếu giao ca. Ca 12 giờ xét số đứng sau chữ C, vì "12C1" cũng chứa số 2. */
export function gioCaMacDinh(ca: string): { gioTu: string; gioDen: string } {
  const parsed = parseProductionCShift(ca);
  const laCa12H = parsed !== null && (parsed.family === '12' || parsed.family === '');
  const laCaDem = laCa12H
    ? parsed.num === 2
    : ca.includes('2') || ca.toLowerCase().includes('đêm') || ca.includes('18');
  return laCaDem ? { gioTu: '18', gioDen: '6' } : { gioTu: '6', gioDen: '18' };
}
