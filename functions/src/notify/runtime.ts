import { buildReceiptPdf } from '../lib/receiptPdf.js';
import { buildTrackUrl } from '../shared/templates.js';
import {
  SITE_URL,
  SMTP,
  TEAM_EMAILS,
  TELEGRAM,
  WHATSAPP,
  isEmulator,
  isSet,
  secretFields,
} from '../options.js';
import type { OrderDoc } from '../shared/types.js';
import { FieldValue, Timestamp, bucket, db } from '../lib/admin.js';
import { getPrivateConfig, getPublicConfig } from '../lib/config.js';
import { sha256 } from '../lib/hash.js';
import { errorCode, errorMessage, log } from '../lib/log.js';
import { templateVars } from '../lib/messages.js';
import type { NotifySettings, SendLedger } from './core.js';
import { sendEmail } from './email.js';
import { sendTelegram } from './telegram.js';
import type { Channels, EmailAttachment } from './types.js';
import { sendWhatsAppTemplate } from './whatsappCloud.js';

const secret = (p: { value(): string }) => {
  try {
    return p.value();
  } catch {
    return '';
  }
};

/** In the emulator every channel writes to dev_outbox instead of sending. */
export function outboxChannels(): Channels {
  const write = (channel: string, data: Record<string, unknown>, meta: Record<string, string>) =>
    db()
      .collection('dev_outbox')
      .add({ channel, ...data, meta, createdAt: FieldValue.serverTimestamp() })
      .then(() => log.info('dev_outbox', { channel, event: meta.event, orderId: meta.orderId }));
  return {
    email: (m, meta) =>
      write(
        'email',
        {
          to: m.to,
          subject: m.subject,
          html: m.html,
          text: m.text,
          attachments: (m.attachments ?? []).map((a) => ({
            filename: a.filename,
            sizeBytes: a.content.length,
            contentType: a.contentType,
          })),
        },
        meta,
      ),
    telegram: (text, meta) =>
      write('telegram', { to: 'team', subject: null, html: null, text, attachments: [] }, meta),
    whatsapp: (m, meta) =>
      write(
        'whatsapp_cloud',
        { to: m.to, subject: m.templateName, html: null, text: m.parameters.join(' | '), attachments: [] },
        { ...meta, languageCode: m.languageCode },
      ),
  };
}

export function realChannels(graphApiVersion: string): Channels {
  return {
    email: (m) => {
      const smtp = secretFields(SMTP);
      return sendEmail(
        {
          host: smtp.host ?? '',
          port: Number(smtp.port) || 587,
          user: smtp.user ?? '',
          pass: smtp.pass ?? '',
          from: smtp.from ?? '',
        },
        m,
      );
    },
    telegram: (text) => {
      const tg = secretFields(TELEGRAM);
      return sendTelegram(tg.token ?? '', tg.chatId ?? '', text);
    },
    whatsapp: (m) => {
      const wa = secretFields(WHATSAPP);
      return sendWhatsAppTemplate(
        { token: wa.token ?? '', phoneNumberId: wa.phoneNumberId ?? '', graphApiVersion },
        m,
      );
    },
  };
}

export function firestoreLedger(): SendLedger {
  const ref = (key: string) => db().collection('notification_log').doc(sha256(key));
  return {
    async claim(key, info) {
      try {
        await ref(key).create({
          ...info,
          sentAt: Timestamp.now(),
          expiresAt: Timestamp.fromMillis(Date.now() + 90 * 86400 * 1000),
        });
        return true;
      } catch (err) {
        if ((err as { code?: number }).code === 6) return false; // ALREADY_EXISTS
        throw err;
      }
    },
    async release(key) {
      await ref(key).delete();
    },
    async recordFailure({ orderId, event, channel, err }) {
      log.warn('notification failed', { orderId, event, channel, code: errorCode(err) });
      await db()
        .collection('notification_failures')
        .add({
          orderId,
          event,
          channel,
          errorCode: errorCode(err),
          errorMessage: errorMessage(err),
          at: Timestamp.now(),
          attempt: 1,
        });
    },
  };
}

export async function loadSlip(order: OrderDoc): Promise<EmailAttachment | null> {
  if (!order.slip) return null;
  const [content] = await bucket().file(order.slip.path).download();
  const ext = order.slip.path.split('.').pop();
  return { filename: `slip-${order.orderId}.${ext}`, content, contentType: order.slip.contentType };
}

export async function buildReceipt(order: OrderDoc): Promise<EmailAttachment | null> {
  const url = buildTrackUrl(SITE_URL.value(), order.lang, order.orderId, order.trackKey);
  const content = await buildReceiptPdf(order, url);
  return { filename: `receipt-${order.orderId}.pdf`, content, contentType: 'application/pdf' };
}

export async function runtimeSettings(): Promise<NotifySettings> {
  const [pub, priv] = await Promise.all([getPublicConfig(), getPrivateConfig()]);
  return {
    siteUrl: SITE_URL.value(),
    teamEmails: secret(TEAM_EMAILS)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    telegramEnabled: isSet(secretFields(TELEGRAM).token) && isSet(secretFields(TELEGRAM).chatId),
    whatsappEnabled: isSet(secretFields(WHATSAPP).token) && isSet(secretFields(WHATSAPP).phoneNumberId),
    pub,
    priv,
    templateVars: (o) => templateVars(o, pub),
    loadSlip,
    buildReceipt,
  };
}

export function channelsFor(settings: NotifySettings): Channels {
  return isEmulator()
    ? outboxChannels()
    : realChannels(settings.priv.notifications.whatsappCloud.graphApiVersion);
}
