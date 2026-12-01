export type StaffAssignmentRow = {
  key: string;
  staff: string;
  shift: string;
  machine: string;
  order: string;
};

/** Định dạng ngày kiểu Việt Nam kèm thứ (ví dụ: Thứ Hai, ngày 22/07/2026) */
export function formatPlanDateWithDayOfWeek(dateStr: string): string {
  if (!dateStr) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (!match) return dateStr;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);
  const dateObj = new Date(year, month - 1, day);
  const daysOfWeek = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  const dayName = daysOfWeek[dateObj.getDay()] || '';
  return `${dayName}, ngày ${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
}

/** Tự động suy luận khung giờ chuẩn từ tên ca */
export function resolveShiftTimeFrame(shift: string): string {
  if (!shift) return '—';
  const s = shift.toUpperCase();
  if (s.includes('12C1') || s.includes('NGÀY') || s.includes('NGAY') || s.includes('SG1') || s.includes('12H SÁNG')) {
    return '06:00 - 18:00';
  }
  if (s.includes('12C2') || s.includes('ĐÊM') || s.includes('DEM') || s.includes('SG2') || s.includes('12H TỐI')) {
    return '18:00 - 06:00';
  }
  if (s.includes('CA 1') || s.includes('CA1') || s.includes('8A')) {
    return '06:00 - 14:00';
  }
  if (s.includes('CA 2') || s.includes('CA2') || s.includes('8B')) {
    return '14:00 - 22:00';
  }
  if (s.includes('CA 3') || s.includes('CA3') || s.includes('8C')) {
    return '22:00 - 06:00';
  }
  if (s.includes('HC') || s.includes('HÀNH CHÍNH') || s.includes('HANH CHINH')) {
    return '07:30 - 16:30';
  }
  const match = /\((\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2})\)/.exec(shift);
  if (match) return match[1];
  return '—';
}

/** Trọng số sắp xếp ca theo trình tự ca ngày -> ca đêm -> ca 8h -> hành chính */
export function getShiftSortWeight(shift: string): number {
  const s = shift.toUpperCase();
  if (s.includes('12C1') || s.includes('NGÀY') || s.includes('SG1')) return 10;
  if (s.includes('12C2') || s.includes('ĐÊM') || s.includes('SG2')) return 20;
  if (s.includes('CA 1') || s.includes('CA1') || s.includes('8A')) return 30;
  if (s.includes('CA 2') || s.includes('CA2') || s.includes('8B')) return 40;
  if (s.includes('CA 3') || s.includes('CA3') || s.includes('8C')) return 50;
  if (s.includes('HC') || s.includes('HÀNH CHÍNH')) return 60;
  return 100;
}

/** Chuẩn hóa tên ca hiển thị ngắn gọn */
export function formatShiftLabel(shift: string): string {
  const trimmed = shift.trim();
  if (/^ca\s+/i.test(trimmed)) return trimmed;
  if (/^12c\d/i.test(trimmed) || /^8[abc]/i.test(trimmed)) return `Ca ${trimmed}`;
  return trimmed || 'Chưa phân ca';
}
