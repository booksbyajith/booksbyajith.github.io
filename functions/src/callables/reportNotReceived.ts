import { onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { HASH_SALT, PUBLIC_CALLABLE, SMTP_SECRETS, TEAM_EMAILS, corsOrigins } from '../options.js';
import { reportNotReceivedSchema } from '../shared/schemas.js';
import type { AuditEvent, OrderDoc } from '../shared/types.js';
import { Timestamp, db } from '../lib/admin.js';
import { fail } from '../lib/errors.js';
import { clientIp, parse, requireAppCheck } from '../lib/guard.js';
import { log } from '../lib/log.js';
import { enforceRateLimit } from '../lib/rateLimit.js';
import { isTrackKey } from '../lib/trackKey.js';
import { runSends } from '../notify/core.js';
import { teamNotReceived } from '../notify/emailTemplates.js';
import { channelsFor, firestoreLedger, runtimeSettings } from '../notify/runtime.js';

/**
 * "I haven't received my book": only with the order's private tracking key, only once the
 * order has been posted, and rate-limited. Flags the order for the team and logs the comment.
 */
export async function handleReportNotReceived(request: CallableRequest<unknown>) {
  requireAppCheck(request);
  const input = parse(reportNotReceivedSchema, request.data);
  await enforceRateLimit({ scope: 'not-received-ip', id: clientIp(request), limit: 10, windowSec: 3600 });
  if (!isTrackKey(input.orderId, input.key)) fail('not-found', 'NOT_FOUND');
  await enforceRateLimit({ scope: 'not-received-order', id: input.orderId, limit: 3, windowSec: 86_400 });

  const ref = db().collection('orders').doc(input.orderId);
  const order = await db().runTransaction(async (tx) => {
    const order = (await tx.get(ref)).data() as OrderDoc | undefined;
    if (!order) fail('not-found', 'NOT_FOUND');
    if (order.status !== 'dispatched' && order.status !== 'delivered')
      fail('failed-precondition', 'INVALID_TRANSITION');
    const now = Timestamp.now();
    tx.update(ref, {
      notReceived: {
        open: true,
        comment: input.comment,
        at: now,
        count: (order.notReceived?.count ?? 0) + 1,
      },
      updatedAt: now,
    });
    const audit: AuditEvent = {
      type: 'not_received',
      at: now,
      by: null,
      from: null,
      to: null,
      note: input.comment,
      meta: null,
    };
    tx.create(ref.collection('audit').doc(), audit);
    return order;
  });
  log.info('not received reported', { orderId: input.orderId });

  try {
    const settings = await runtimeSettings();
    if (settings.teamEmails.length)
      await runSends(
        [
          {
            channel: 'email',
            role: 'team',
            run: (c) =>
              c.email(
                { to: settings.teamEmails, ...teamNotReceived(order, input.comment, settings.siteUrl) },
                { event: 'not_received', role: 'team', orderId: order.orderId },
              ),
          },
        ],
        { orderId: order.orderId, eventId: `not-received-${Date.now()}`, event: 'not_received' },
        channelsFor(settings),
        firestoreLedger(),
      );
  } catch {
    log.warn('not received email failed', { orderId: input.orderId });
  }
  return { ok: true };
}

export const reportNotReceived = onCall(
  { ...PUBLIC_CALLABLE, cors: corsOrigins(), secrets: [HASH_SALT, ...SMTP_SECRETS, TEAM_EMAILS] },
  handleReportNotReceived,
);
