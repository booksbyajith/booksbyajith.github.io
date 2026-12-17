import { convertFee, fxText, localText, usdText } from '../shared/currency.js';
import { lkrRates } from '../lib/fxRates.js';
import { onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { HASH_SALT, PUBLIC_CALLABLE, corsOrigins } from '../options.js';
import { trackOrderSchema } from '../shared/schemas.js';
import { OVERSEAS } from '../shared/districts.js';
import { paymentRef } from '../shared/orderRef.js';
import type { OrderDoc, OrderStatus, PostageStatus } from '../shared/types.js';
import { Timestamp, db } from '../lib/admin.js';
import { fail } from '../lib/errors.js';
import { clientIp, parse, requireAppCheck } from '../lib/guard.js';
import { enforceRateLimit, hit, peek } from '../lib/rateLimit.js';
import { isTrackKey } from '../lib/trackKey.js';
import { deliverIfDue, isDeliveryDue } from '../lib/autoDeliver.js';

export interface TrackOrderResult {
  orderId: string;
  status: OrderStatus;
  timeline: { status: OrderStatus; at: number }[];
  courier: string | null;
  trackingNo: string | null;
  trackingUrl: string | null;
  /** Only for the private tracking link: whether "not received" can be reported, and when it was. */
  canReportNotReceived: boolean;
  notReceivedAt: number | null;
  /**
   * Overseas orders, private link only, from "packed" on: the postage fee to pay (and whether a slip
   * can be sent). Before the team sets the fee: status 'pending', fee null.
   */
  postage: {
    feeLKR: number | null;
    status: PostageStatus | 'pending';
    canUpload: boolean;
    paymentRef: string;
    /** "≈ USD 10.73 · ≈ NZD 18.53" at the rate on the day the fee was set ('' without rates). */
    fx: string;
    /** The amounts were typed in by the team, not worked out at a rate. */
    fxExact: boolean;
    /** "USD 43.73" when the fee is priced in dollars (FedEx), else null. */
    usd: string | null;
    /** "≈ NZD 75.80" (with usd only). */
    local: string;
    country: string | null;
  } | null;
}

const FAIL_WINDOW = 3600;
const FAIL_LIMIT = 5;

const toMillis = (t: unknown) => (t instanceof Timestamp ? t.toMillis() : 0);

export async function handleTrackOrder(request: CallableRequest<unknown>): Promise<TrackOrderResult> {
  requireAppCheck(request);
  const input = parse(trackOrderSchema, request.data);
  await enforceRateLimit({ scope: 'track-ip', id: clientIp(request), limit: 30, windowSec: 600 });

  const failSpec = { scope: 'track-fail', id: input.orderId, windowSec: FAIL_WINDOW };
  if ((await peek(failSpec)) >= FAIL_LIMIT) fail('resource-exhausted', 'LOCKED');

  const snap = await db().collection('orders').doc(input.orderId).get();
  const order = snap.data() as OrderDoc | undefined;
  const ok =
    !!order && (input.key ? isTrackKey(input.orderId, input.key) : order.phoneLast4 === input.phoneLast4);
  if (!order || !ok) {
    const n = await hit({ ...failSpec, limit: FAIL_LIMIT });
    if (n >= FAIL_LIMIT + 1) fail('resource-exhausted', 'LOCKED');
    fail('not-found', 'NOT_FOUND');
  }

  let current: OrderDoc = order;
  if (isDeliveryDue(order) && (await deliverIfDue(order.orderId)))
    current = (await snap.ref.get()).data() as OrderDoc;
  const viaKey = !!input.key;
  // Fees set before amounts in other currencies were added: work them out once, at today's rate.
  if (
    viaKey &&
    current.address.districtId === OVERSEAS &&
    current.postage &&
    current.postage.fx === undefined
  ) {
    const rates = await lkrRates();
    if (rates) {
      const fx = convertFee(current.postage.feeLKR, rates, current.address.country);
      await snap.ref.update({ 'postage.fx': fx });
      current = { ...current, postage: { ...current.postage, fx } };
    }
  }
  const open = current.notReceived?.open ? current.notReceived : null;

  return {
    orderId: current.orderId,
    status: current.status,
    timeline: current.statusHistory.map((h) => ({ status: h.status, at: toMillis(h.at) })),
    courier: current.dispatch?.courier ?? null,
    trackingNo: current.dispatch?.trackingNo || null,
    trackingUrl: current.dispatch?.trackingUrl ?? null,
    // Only once it counts as delivered (4 working days after posting).
    canReportNotReceived: viaKey && current.status === 'delivered',
    notReceivedAt: viaKey && open ? toMillis(open.at) : null,
    postage:
      viaKey && current.address.districtId === OVERSEAS && current.postage
        ? {
            feeLKR: current.postage.feeLKR,
            status: current.postage.status,
            canUpload: current.status === 'packed' && current.postage.status !== 'paid',
            paymentRef: paymentRef(current.orderId),
            fx: fxText(current.postage.fx),
            fxExact: !!current.postage.fx?.exact,
            usd: usdText(current.postage.fx),
            local: localText(current.postage.fx),
            country: current.address.country ?? null,
          }
        : viaKey && current.address.districtId === OVERSEAS && current.status === 'packed'
          ? {
              feeLKR: null,
              status: 'pending',
              canUpload: false,
              paymentRef: paymentRef(current.orderId),
              fx: '',
              fxExact: false,
              usd: null,
              local: '',
              country: current.address.country ?? null,
            }
          : null,
  };
}

export const trackOrder = onCall(
  { ...PUBLIC_CALLABLE, cors: corsOrigins(), secrets: [HASH_SALT] },
  handleTrackOrder,
);
