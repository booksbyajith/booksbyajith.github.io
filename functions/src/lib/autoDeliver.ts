import { AUTO_DELIVER_WORKING_DAYS, deliveryDueAt } from '../shared/delivery.js';
import type { AuditEvent, OrderDoc } from '../shared/types.js';
import { FieldValue, Timestamp, db } from './admin.js';
import { log } from './log.js';

const ms = (t: unknown) => (t instanceof Timestamp ? t.toMillis() : 0);

export function isDeliveryDue(order: Pick<OrderDoc, 'status' | 'dispatch'>, now = Date.now()): boolean {
  if (order.status !== 'dispatched') return false;
  const posted = Math.max(ms(order.dispatch?.dispatchedAt), ms(order.dispatch?.countdownFrom));
  return posted > 0 && now >= deliveryDueAt(posted);
}

/** Marks a posted order delivered once its working days have passed. Returns true when it changed. */
export async function deliverIfDue(orderId: string, now = Date.now()): Promise<boolean> {
  const ref = db().collection('orders').doc(orderId);
  const changed = await db().runTransaction(async (tx) => {
    const order = (await tx.get(ref)).data() as OrderDoc | undefined;
    if (!order || !isDeliveryDue(order, now)) return false;
    const at = Timestamp.fromMillis(now);
    tx.update(ref, {
      status: 'delivered',
      updatedAt: at,
      closedAt: at,
      statusHistory: FieldValue.arrayUnion({ status: 'delivered', at }),
    });
    const audit: AuditEvent = {
      type: 'status',
      at,
      by: null,
      from: 'dispatched',
      to: 'delivered',
      note: `Automatically marked delivered ${AUTO_DELIVER_WORKING_DAYS} working days after posting`,
      meta: { auto: true },
    };
    tx.create(ref.collection('audit').doc(), audit);
    return true;
  });
  if (changed) log.info('order auto-delivered', { orderId });
  return changed;
}

/** Checks every posted order (there are only ever a few). */
export async function sweepDeliveries(now = Date.now()): Promise<number> {
  const snap = await db().collection('orders').where('status', '==', 'dispatched').get();
  let n = 0;
  for (const d of snap.docs) {
    if (isDeliveryDue(d.data() as OrderDoc, now) && (await deliverIfDue(d.id, now))) n++;
  }
  return n;
}
