/** Posted orders count as delivered this many working days (Mon–Fri, Sri Lanka time) after posting. */
export const AUTO_DELIVER_WORKING_DAYS = 4;

const DAY = 86_400_000;
const COLOMBO_OFFSET = 5.5 * 3_600_000;

/** When a posted order is treated as delivered. Public holidays are not skipped. */
export function deliveryDueAt(dispatchedAtMs: number, workingDays = AUTO_DELIVER_WORKING_DAYS): number {
  let t = dispatchedAtMs;
  let added = 0;
  while (added < workingDays) {
    t += DAY;
    const weekday = new Date(t + COLOMBO_OFFSET).getUTCDay(); // 0 Sunday … 6 Saturday
    if (weekday !== 0 && weekday !== 6) added++;
  }
  return t;
}
