import { describe, expect, it } from 'vitest';
import { deliveryDueAt } from './delivery.js';

// Times are Sri Lanka time (+05:30).
const at = (s: string) => Date.parse(`${s}+05:30`);

describe('deliveryDueAt', () => {
  it('counts four working days from a weekday', () => {
    expect(deliveryDueAt(at('2026-12-07T10:00:00'))).toBe(at('2026-12-11T10:00:00')); // Mon → Fri
    expect(deliveryDueAt(at('2026-12-09T10:00:00'))).toBe(at('2026-12-15T10:00:00')); // Wed → Tue
  });
  it('skips the weekend when posted on a Saturday', () => {
    expect(deliveryDueAt(at('2026-12-12T10:00:00'))).toBe(at('2026-12-17T10:00:00')); // Sat → Thu
  });
  it('uses Sri Lanka days near midnight', () => {
    expect(deliveryDueAt(at('2026-12-11T23:30:00'))).toBe(at('2026-12-17T23:30:00')); // Fri late → Thu
  });
});
