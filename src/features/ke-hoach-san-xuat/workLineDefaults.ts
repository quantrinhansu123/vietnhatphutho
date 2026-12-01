/** A new work line needs one visible shift, not the whole multi-shift filter. */
export function getNewWorkLineShift(selectedShifts: readonly string[]): string {
  return selectedShifts
    .flatMap(shift => shift.split(','))
    .map(shift => shift.trim())
    .find(shift => shift && shift !== '-') || '';
}
