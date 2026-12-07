import { onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { ADMIN_CALLABLE, corsOrigins } from '../options.js';
import { addOrderNoteSchema } from '../shared/schemas.js';
import type { AuditEvent } from '../shared/types.js';
import { Timestamp, db } from '../lib/admin.js';
import type { OrderDoc } from '../shared/types.js';
import { fail } from '../lib/errors.js';
import { parse, requireAdmin, requireAppCheck } from '../lib/guard.js';

export async function handleAddOrderNote(request: CallableRequest<unknown>) {
  requireAppCheck(request);
  const actor = requireAdmin(request);
  const input = parse(addOrderNoteSchema, request.data);
  const ref = db().collection('orders').doc(input.orderId);
  const snap = await ref.get();
  if (!snap.exists) fail('not-found', 'NOT_FOUND');
  const now = Timestamp.now();
  const resolving = !!input.resolveNotReceived && !!(snap.data() as OrderDoc).notReceived?.open;
  if (resolving) await ref.update({ 'notReceived.open': false, updatedAt: now });
  const event: AuditEvent = {
    type: resolving ? 'not_received_resolved' : 'note',
    at: now,
    by: actor,
    from: null,
    to: null,
    note: input.note,
    meta: null,
  };
  await ref.collection('audit').add(event);
  return { ok: true };
}

export const addOrderNote = onCall({ ...ADMIN_CALLABLE, cors: corsOrigins() }, handleAddOrderNote);
