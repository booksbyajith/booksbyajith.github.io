import { isEmulator } from '../options.js';
import { log } from './log.js';

/** Fixed rates for the local emulator (no internet there), so tests see the same numbers. */
const EMULATOR_RATES: Record<string, number> = { USD: 0.0033, AUD: 0.005, NZD: 0.0057, GBP: 0.0026 };

/**
 * Today's exchange rates from rupees ("1 LKR = x"), from the free Exchange Rate API (no key;
 * updated daily). Null when it can't be reached: the fee is then shown in rupees only.
 */
export async function lkrRates(): Promise<Record<string, number> | null> {
  if (isEmulator()) return EMULATOR_RATES;
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/LKR', { signal: AbortSignal.timeout(4000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as { result?: string; rates?: Record<string, number> };
    if (body.result !== 'success' || !body.rates?.USD) throw new Error('no rates');
    return body.rates;
  } catch (e) {
    log.warn('exchange rates unavailable', { error: String(e) });
    return null;
  }
}
