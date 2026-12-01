/** Keep each worker/shift row intact: a person can be busy in one shift and idle in another. */
export function splitWorkerAllocationRows<T extends { assigned: readonly unknown[] }>(rows: readonly T[]) {
  return {
    assigned: rows.filter(row => row.assigned.length > 0),
    unassigned: rows.filter(row => row.assigned.length === 0)
  };
}

/** Keep each machine/shift row intact: split by whether it has work belonging to production orders. */
export function splitMachineAllocationRows<T extends { assigned: readonly { nguon?: string }[] }>(rows: readonly T[]) {
  return {
    active: rows.filter(row => row.assigned.some(line => line.nguon !== 'ke_hoach_cv')),
    paused: rows.filter(row => !row.assigned.some(line => line.nguon !== 'ke_hoach_cv'))
  };
}
