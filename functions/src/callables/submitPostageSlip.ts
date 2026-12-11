import { onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { HASH_SALT, PUBLIC_CALLABLE, corsOrigins } from '../options.js';
import { OVERSEAS } from '../shared/districts.js';
import { submitPostageSlipSchema } from '../shared/schemas.js';
import type { AuditEvent, OrderDoc, Postage } from '../shared/types.js';
import { Timestamp, bucket, db } from '../lib/admin.js';
import { fail } from '../lib/errors.js';
import { clientIp, parse, requireAppCheck } from '../lib/guard.js';
import { log } from '../lib/log.js';
import { enforceRateLimit } from '../lib/rateLimit.js';
import { decodeSlip } from '../lib/slip.js';
import { isTrackKey } from '../lib/trackKey.js';

/**
 * The customer's postage slip for an overseas order: only with the private tracking key, only
 * while the order is packed and a postage fee is waiting (or a slip can still be replaced).
 * The team is emailed with the slip by the audit trigger.
 */
export async function handleSubmitPostageSlip(request: CallableRequest<unknown>) {
  requireAppCheck(request);
  const input = parse(submitPostageSlipSchema, request.data);
  await enforceRateLimit({ scope: 'postage-ip', id: clientIp(request), limit: 10, windowSec: 3600 });
  if (!isTrackKey(input.orderId, input.key)) fail('not-found', 'NOT_FOUND');
  await enforceRateLimit({ scope: 'postage-order', id: input.orderId, limit: 6, windowSec: 86_400 });
  const slip = decodeSlip(input.slip);

  const ref = db().collection('orders').doc(input.orderId);
  const ready = (o: OrderDoc | undefined): o is OrderDoc & { postage: Postage } =>
    !!o &&
    o.address.districtId === OVERSEAS &&
    o.status === 'packed' &&
    !!o.postage &&
    (o.postage.status === 'awaiting' || o.postage.status === 'submitted');

  const before = (await ref.get()).data() as OrderDoc | undefined;
  if (!before) fail('not-found', 'NOT_FOUND');
  if (!ready(before)) fail('failed-precondition', 'POSTAGE_STATE');

  // A new file name each time, so a slip being replaced is never overwritten mid-check.
  const now = Timestamp.now();
  const path = `slips/${input.orderId}/postage-${now.toMillis()}.${slip.ext}`;
  await bucket()
    .file(path)
    .save(slip.buffer, {
      contentType: slip.contentType,
      resumable: false,
      metadata: { metadata: { orderId: input.orderId, sha256: slip.sha256, kind: 'postage' } },
    });

  let replaced: string | null = null;
  try {
    await db().runTransaction(async (tx) => {
      const order = (await tx.get(ref)).data() as OrderDoc | undefined;
      if (!ready(order)) fail('failed-precondition', 'POSTAGE_STATE');
      replaced = order.postage.slip?.path ?? null;
      tx.update(ref, {
        postage: {
          ...order.postage,
          status: 'submitted',
          slip: {
            path,
            contentType: slip.contentType,
            sizeBytes: slip.sizeBytes,
            sha256: slip.sha256,
            at: now,
          },
        } satisfies Postage,
        updatedAt: now,
      });
      const audit: AuditEvent = {
        type: 'postage_slip',
        at: now,
        by: null,
        from: null,
        to: null,
        note: null,
        meta: { feeLKR: order.postage.feeLKR },
      };
      tx.create(ref.collection('audit').doc(), audit);
    });
  } catch (err) {
    await bucket().file(path).delete({ ignoreNotFound: true });
    throw err;
  }
  if (replaced) await bucket().file(replaced).delete({ ignoreNotFound: true });
  log.info('postage slip received', { orderId: input.orderId });
  return { ok: true };
}

export const submitPostageSlip = onCall(
  { ...PUBLIC_CALLABLE, memory: '512MiB', cors: corsOrigins(), secrets: [HASH_SALT] },
  handleSubmitPostageSlip,
);
