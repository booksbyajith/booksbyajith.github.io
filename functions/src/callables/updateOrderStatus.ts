import { onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { ADMIN_CALLABLE, HASH_SALT, corsOrigins } from '../options.js';
import { updateOrderStatusSchema } from '../shared/schemas.js';
import {
  canRevert,
  canTransition,
  isClosing,
  releasesStock,
  requiredFields,
  reservesStock,
} from '../shared/status.js';
import { buildCourierTrackingUrl } from '../shared/templates.js';
import type { AuditEvent, BookDoc, OrderDoc, OrderStatus } from '../shared/types.js';
import { FieldValue, Timestamp, db } from '../lib/admin.js';
import { getPrivateConfig, getPublicConfig } from '../lib/config.js';
import { fail } from '../lib/errors.js';
import { parse, requireAdmin, requireAppCheck, requireStaff } from '../lib/guard.js';
import { log } from '../lib/log.js';
import { statusMessage } from '../lib/messages.js';

export interface UpdateOrderStatusResult {
  orderId: string;
  status: OrderStatus;
  waUrl: string | null;
  message: string | null;
}

export async function handleUpdateOrderStatus(
  request: CallableRequest<unknown>,
): Promise<UpdateOrderStatusResult> {
  requireAppCheck(request);
  // Packing staff may only mark verified orders as packed; everything else is for admins.
  const input = parse(updateOrderStatusSchema, request.data);
  const actor = input.to === 'packed' && !input.revert ? requireStaff(request) : requireAdmin(request);
  if (input.revert) return revertOrderStatus(input.orderId, input.to, actor, input.reason ?? null);
  const missing = requiredFields(input.to).filter((f) => !input[f]);
  if (missing.length) fail('invalid-argument', 'MISSING_FIELDS', { fields: missing });
  const pub = await getPublicConfig();

  let silent = false;
  const order = await db().runTransaction(async (tx) => {
    const ref = db().collection('orders').doc(input.orderId);
    const snap = await tx.get(ref);
    if (!snap.exists) fail('not-found', 'NOT_FOUND');
    const order = snap.data() as OrderDoc;
    const from = order.status;
    if (!canTransition(from, input.to)) fail('failed-precondition', 'INVALID_TRANSITION');
    // Posted again after "undo posting" (the flag, or the log for orders undone before the flag existed).
    const repost =
      input.to === 'dispatched' &&
      (!!order.postedBefore ||
        !(
          await tx.get(
            ref.collection('audit').where('type', '==', 'status_revert').where('to', '==', 'packed').limit(1),
          )
        ).empty);
    silent = repost && !input.notifyCustomer;

    const stockLines = order.items.filter((i) => !i.preorder);
    const bookRefs = stockLines.map((i) => db().collection('books').doc(i.slug));
    const bookSnaps = await Promise.all(bookRefs.map((r) => tx.get(r)));
    const now = Timestamp.now();
    const patch: Record<string, unknown> = { status: input.to, updatedAt: now };

    if (releasesStock(input.to) && order.stockReserved) {
      stockLines.forEach((line, idx) => {
        if (bookSnaps[idx].exists)
          tx.update(bookRefs[idx], { stock: FieldValue.increment(line.qty), updatedAt: now });
      });
      patch.stockReserved = false;
    }
    if (reservesStock(from, input.to) && !order.stockReserved) {
      const short = stockLines
        .filter((line, idx) => !bookSnaps[idx].exists || (bookSnaps[idx].data() as BookDoc).stock < line.qty)
        .map((l) => l.slug);
      if (short.length) fail('failed-precondition', 'OUT_OF_STOCK', { slugs: short });
      stockLines.forEach((line, idx) =>
        tx.update(bookRefs[idx], { stock: FieldValue.increment(-line.qty), updatedAt: now }),
      );
      patch.stockReserved = true;
    }

    patch.closedAt = isClosing(input.to) ? now : null;
    if (input.to === 'dispatched') {
      const courier = pub.couriers.find((c) => c.name.toLowerCase() === input.courier!.toLowerCase());
      patch.dispatch = {
        courier: input.courier!,
        trackingNo: input.trackingNo ?? '',
        trackingUrl: input.trackingNo
          ? buildCourierTrackingUrl(courier?.trackingUrlTemplate, input.trackingNo)
          : null,
        dispatchedAt: now,
      };
    }
    if (input.to === 'rejected') patch.rejection = { reason: input.reason!, at: now };
    if (input.to === 'pending_verification') patch.rejection = null;
    patch.statusHistory = FieldValue.arrayUnion({ status: input.to, at: now });

    const meta: Record<string, unknown> = {};
    // Posted again after "undo posting": the customer already had the "posted" message.
    if (silent) meta.silent = true;
    if (input.courier) meta.courier = input.courier;
    if (input.trackingNo) meta.trackingNo = input.trackingNo;
    const audit: AuditEvent = {
      type: 'status',
      at: now,
      by: actor,
      from,
      to: input.to,
      note: input.reason ?? null,
      meta: Object.keys(meta).length ? meta : null,
    };
    tx.update(ref, patch);
    tx.create(ref.collection('audit').doc(), audit);
    return {
      ...order,
      ...patch,
      statusHistory: [...order.statusHistory, { status: input.to, at: now }],
    } as OrderDoc;
  });

  log.info('order status changed', { orderId: order.orderId, to: order.status });
  if (silent) return { orderId: order.orderId, status: order.status, waUrl: null, message: null };
  const msg = statusMessage(order, pub, await getPrivateConfig());
  return {
    orderId: order.orderId,
    status: order.status,
    waUrl: msg?.waUrl ?? null,
    message: msg?.message ?? null,
  };
}

/** Takes a posted or delivered order back to packed, e.g. when it was marked posted too early. */
async function revertOrderStatus(
  orderId: string,
  to: OrderStatus,
  actor: AuditEvent['by'],
  reason: string | null,
): Promise<UpdateOrderStatusResult> {
  await db().runTransaction(async (tx) => {
    const ref = db().collection('orders').doc(orderId);
    const snap = await tx.get(ref);
    if (!snap.exists) fail('not-found', 'NOT_FOUND');
    const order = snap.data() as OrderDoc;
    const from = order.status;
    if (!canRevert(from, to)) fail('failed-precondition', 'INVALID_TRANSITION');
    const now = Timestamp.now();
    if (to === 'dispatched') {
      // Posted but not arrived yet: drop "delivered", keep the posting details, restart the countdown.
      tx.update(ref, {
        status: to,
        updatedAt: now,
        closedAt: null,
        statusHistory: order.statusHistory.filter((h) => h.status !== 'delivered'),
        ...(order.dispatch ? { 'dispatch.countdownFrom': now } : {}),
      });
      tx.create(ref.collection('audit').doc(), {
        type: 'status_revert',
        at: now,
        by: actor,
        from,
        to,
        note: reason,
        meta: null,
      } satisfies AuditEvent);
      return;
    }
    // The customer's timeline should no longer say posted or delivered.
    const history = order.statusHistory.filter((h) => h.status !== 'dispatched' && h.status !== 'delivered');
    if (!history.some((h) => h.status === to)) history.push({ status: to, at: now });
    tx.update(ref, {
      status: to,
      updatedAt: now,
      closedAt: null,
      dispatch: null,
      notReceived: null,
      postedBefore: true,
      statusHistory: history,
    });
    // Its own audit type, so no customer email or WhatsApp message goes out.
    const audit: AuditEvent = {
      type: 'status_revert',
      at: now,
      by: actor,
      from,
      to,
      note: reason,
      meta: order.dispatch
        ? { courier: order.dispatch.courier, trackingNo: order.dispatch.trackingNo || null }
        : null,
    };
    tx.create(ref.collection('audit').doc(), audit);
  });
  log.info('order status reverted', { orderId, to });
  return { orderId, status: to, waUrl: null, message: null };
}

export const updateOrderStatus = onCall(
  { ...ADMIN_CALLABLE, cors: corsOrigins(), secrets: [HASH_SALT] },
  handleUpdateOrderStatus,
);
