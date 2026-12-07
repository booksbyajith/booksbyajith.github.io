import { onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { ADMIN_CALLABLE, corsOrigins } from '../options.js';
import { sweepDeliveries as sweep } from '../lib/autoDeliver.js';
import { requireAppCheck, requireStaff } from '../lib/guard.js';

/** Run when the admin or staff page opens: posted orders past their working days become delivered. */
export async function handleSweepDeliveries(request: CallableRequest<unknown>) {
  requireAppCheck(request);
  requireStaff(request);
  return { delivered: await sweep() };
}

export const sweepDeliveries = onCall({ ...ADMIN_CALLABLE, cors: corsOrigins() }, handleSweepDeliveries);
