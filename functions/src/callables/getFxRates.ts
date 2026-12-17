import { onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { ADMIN_CALLABLE, corsOrigins } from '../options.js';
import { lkrRates } from '../lib/fxRates.js';
import { requireAdmin, requireAppCheck } from '../lib/guard.js';

/** Admin: today's exchange rates from rupees ("1 LKR = x"), for working out the postage fee. */
export async function handleGetFxRates(request: CallableRequest<unknown>) {
  requireAppCheck(request);
  requireAdmin(request);
  return { rates: await lkrRates() };
}

export const getFxRates = onCall({ ...ADMIN_CALLABLE, cors: corsOrigins() }, handleGetFxRates);
