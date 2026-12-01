/** Sort a copy so the shared machine catalog and selected values stay unchanged. */
export function sortMachineOptionsByCode<T extends { code: string }>(machines: readonly T[]): T[] {
  return [...machines].sort((left, right) =>
    left.code.localeCompare(right.code, 'vi', { numeric: true, sensitivity: 'base' })
  );
}
