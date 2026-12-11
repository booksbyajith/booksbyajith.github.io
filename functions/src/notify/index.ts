import type { OrderDoc } from '../shared/types.js';
import { eventName, planSends, runSends, type NotifyEvent, type Send } from './core.js';
import { customerPostage, teamPostageSlip } from './emailTemplates.js';
import { bucket } from '../lib/admin.js';
import { channelsFor, firestoreLedger, runtimeSettings } from './runtime.js';
import { trackKeyFor } from '../lib/trackKey.js';

export async function notify(stored: OrderDoc, event: NotifyEvent) {
  const settings = await runtimeSettings();
  // Emails link to the order's tracking page with its private key.
  const order = {
    ...stored,
    trackKey: trackKeyFor(stored.orderId),
    contactWhatsapp: settings.pub.contact.whatsappNumber || undefined,
    social: {
      facebook: settings.pub.contact.facebookPageUrl || undefined,
      youtube: settings.pub.contact.youtubeUrl || undefined,
      tiktok: settings.pub.contact.tiktokUrl || undefined,
    },
  };
  const sends = planSends(order, event, settings);
  return runSends(
    sends,
    { orderId: order.orderId, eventId: event.eventId, event: eventName(event) },
    channelsFor(settings),
    firestoreLedger(),
  );
}

export type { NotifyEvent };

/**
 * Overseas postage: the fee was set (email the customer a link to pay), or the customer sent the
 * postage slip (email the team, slip attached). Each send runs once per audit event.
 */
export async function notifyPostage(stored: OrderDoc, kind: 'postage_fee' | 'postage_slip', eventId: string) {
  const settings = await runtimeSettings();
  const order = {
    ...stored,
    trackKey: trackKeyFor(stored.orderId),
    contactWhatsapp: settings.pub.contact.whatsappNumber || undefined,
  };
  const meta = { orderId: order.orderId, event: kind };
  const sends: Send[] = [];
  if (kind === 'postage_fee' && order.customer.email && settings.priv.notifications.customerEmails)
    sends.push({
      channel: 'email',
      role: 'customer',
      run: (c) =>
        c.email(
          { to: [order.customer.email!], ...customerPostage(order, settings.siteUrl) },
          { ...meta, role: 'customer' },
        ),
    });
  if (kind === 'postage_slip' && settings.teamEmails.length)
    sends.push({
      channel: 'email',
      role: 'team',
      run: async (c) => {
        const slip = order.postage?.slip;
        const attachments = slip
          ? [
              {
                filename: `postage-slip-${order.orderId}.${slip.path.split('.').pop()}`,
                content: (await bucket().file(slip.path).download())[0],
                contentType: slip.contentType,
              },
            ]
          : [];
        await c.email(
          { to: settings.teamEmails, ...teamPostageSlip(order, settings.siteUrl), attachments },
          { ...meta, role: 'team' },
        );
      },
    });
  return runSends(
    sends,
    { orderId: order.orderId, eventId, event: kind },
    channelsFor(settings),
    firestoreLedger(),
  );
}
