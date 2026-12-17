import { onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { ADMIN_CALLABLE, HASH_SALT, corsOrigins } from '../options.js';
import { OVERSEAS } from '../shared/districts.js';
import { updatePostageSchema } from '../shared/schemas.js';
import type { AuditEvent, OrderDoc, Postage } from '../shared/types.js';
import { Timestamp, bucket, db } from '../lib/admin.js';
import { fail } from '../lib/errors.js';
import { parse, requireAdmin, requireAppCheck } from '../lib/guard.js';
import { log } from '../lib/log.js';
import { lkrRates } from '../lib/fxRates.js';
import { postageMessage } from '../lib/messages.js';
import { convertFee, currencyForCountry, usdToLocal, type PostageFx } from '../shared/currency.js';

/**
 * Amounts from the team: US dollars (the FedEx price, the actual cost) and the customer's currency.
 * A missing local amount is worked out from the dollars at the day's rate.
 */
function typedFx(
  usd: number | undefined,
  local: number | undefined,
  country: string | null | undefined,
  rates: Record<string, number> | null,
  quote: PostageFx['quote'],
): PostageFx {
  const cur = currencyForCountry(country);
  const typedLocal = local !== undefined && cur && cur !== 'USD' ? { currency: cur, amount: local } : null;
  return {
    usd: usd ?? null,
    local: typedLocal ?? (usd !== undefined && rates ? usdToLocal(usd, rates, country) : null),
    usdExact: usd !== undefined,
    localExact: !!typedLocal,
    quote: quote ?? null,
  };
}

export interface UpdatePostageResult {
  orderId: string;
  postage: { feeLKR: number; status: Postage['status'] };
  /** WhatsApp link with the message for the customer (fee set, or slip not accepted). */
  waUrl: string | null;
}

/**
 * Overseas orders pay postage separately, once the book is packed and weighed.
 * set: the fee (the customer is emailed and can pay from their tracking link) ·
 * confirm: the customer's postage slip is correct · reject: ask them to upload it again.
 */
export async function handleUpdatePostage(request: CallableRequest<unknown>): Promise<UpdatePostageResult> {
  requireAppCheck(request);
  const actor = requireAdmin(request);
  const input = parse(updatePostageSchema, request.data);
  const ref = db().collection('orders').doc(input.orderId);
  let oldSlipPath: string | null = null;
  // Today's rates, fetched before the transaction (which may run more than once).
  const typed = input.usd !== undefined || input.local !== undefined;
  // Today's rates, for amounts the team didn't give (fetched before the transaction, which may rerun).
  const rates = input.action === 'set' && input.local === undefined ? await lkrRates() : null;

  const order = await db().runTransaction(async (tx) => {
    const order = (await tx.get(ref)).data() as OrderDoc | undefined;
    if (!order) fail('not-found', 'NOT_FOUND');
    if (order.address.districtId !== OVERSEAS) fail('failed-precondition', 'NOT_OVERSEAS');
    const cur = order.postage ?? null;
    const now = Timestamp.now();
    let next: Postage;
    let type: AuditEvent['type'];

    if (input.action === 'set') {
      // Only while packed, and not once the customer has sent a slip (check or reject that first).
      if (order.status !== 'packed') fail('failed-precondition', 'INVALID_TRANSITION');
      if (cur && cur.status !== 'awaiting') fail('failed-precondition', 'POSTAGE_STATE');
      next = {
        feeLKR: input.feeLKR!,
        status: 'awaiting',
        setAt: now,
        slip: null,
        paidAt: null,
        fx: typed
          ? typedFx(input.usd, input.local, order.address.country, rates, input.quote)
          : rates
            ? convertFee(input.feeLKR!, rates, order.address.country)
            : null,
      };
      type = 'postage_fee';
    } else {
      if (!cur || cur.status !== 'submitted') fail('failed-precondition', 'POSTAGE_STATE');
      if (input.action === 'confirm') {
        next = { ...cur, status: 'paid', paidAt: now };
        type = 'postage_paid';
      } else {
        oldSlipPath = cur.slip?.path ?? null;
        next = { ...cur, status: 'awaiting', slip: null };
        type = 'postage_rejected';
      }
    }

    tx.update(ref, { postage: next, updatedAt: now });
    const audit: AuditEvent = {
      type,
      at: now,
      by: actor,
      from: null,
      to: null,
      note: input.note ?? null,
      meta: { feeLKR: next.feeLKR },
    };
    tx.create(ref.collection('audit').doc(), audit);
    return { ...order, postage: next } as OrderDoc;
  });

  // A slip that was not accepted is not kept.
  if (oldSlipPath) await bucket().file(oldSlipPath).delete({ ignoreNotFound: true });
  log.info('postage updated', { orderId: order.orderId, action: input.action });
  const waUrl =
    input.action === 'set'
      ? postageMessage(order, 'set')
      : input.action === 'reject'
        ? postageMessage(order, 'reject', input.note ?? '')
        : null;
  return {
    orderId: order.orderId,
    postage: { feeLKR: order.postage!.feeLKR, status: order.postage!.status },
    waUrl,
  };
}

export const updatePostage = onCall(
  { ...ADMIN_CALLABLE, cors: corsOrigins(), secrets: [HASH_SALT] },
  handleUpdatePostage,
);
