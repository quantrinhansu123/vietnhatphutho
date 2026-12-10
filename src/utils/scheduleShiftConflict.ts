/** Hai ca 12 giờ trong cùng ngày không được xếp cùng một người. */
export function scheduleShiftsConflict(first: string, second: string): boolean {
  const normalize = (value: string) => value.trim().toUpperCase().replace(/\s+/g, '');
  const a = normalize(first);
  const b = normalize(second);
  return Boolean(a && b && (a === b || (/^12C[12]$/.test(a) && /^12C[12]$/.test(b))));
}
