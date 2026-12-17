import { feeText } from '../shared/currency.js';
import { SITE_URL } from '../options.js';
import { formatLKR } from '../shared/pricing.js';
import { bookTitles, buildTrackUrl, buildWaUrl, renderTemplate } from '../shared/templates.js';
import type { OrderDoc, PrivateConfig, PublicConfig } from '../shared/types.js';
import { templateKeyFor } from '../shared/status.js';
import { trackKeyFor } from './trackKey.js';

export function templateVars(order: OrderDoc, pub: PublicConfig): Record<string, string> {
  return {
    name: order.customer.name,
    orderId: order.orderId,
    bookTitles: bookTitles(order.items, order.lang),
    total: formatLKR(order.totals.grandTotalLKR),
    courier: order.dispatch?.courier ?? '',
    trackingNo: order.dispatch?.trackingNo ?? '',
    trackingUrl: buildTrackUrl(SITE_URL.value(), order.lang, order.orderId, trackKeyFor(order.orderId)),
    facebookUrl: pub.contact.facebookPageUrl,
    reason: order.rejection?.reason ?? '',
  };
}

export function statusMessage(
  order: OrderDoc,
  pub: PublicConfig,
  priv: PrivateConfig,
): { message: string; waUrl: string } | null {
  const key = templateKeyFor(order.status);
  if (!key || !order.customer.whatsapp) return null;
  const tpl = priv.templates[key][order.lang] || priv.templates[key].en;
  const message = renderTemplate(tpl, templateVars(order, pub));
  return { message, waUrl: buildWaUrl(order.customer.whatsapp, message) };
}

const POSTAGE_TEXT = {
  set: {
    si: 'ආයුබෝවන් {name}, ඔබගේ ඇණවුම {orderId} ඇසුරුම් කර විදෙස් තැපැල් කිරීමට සූදානම්. තැපැල් ගාස්තුව {fee}. කරුණාකර මෙම මුදල අපගේ බැංකු ගිණුමට බැර කර, පහත සබැඳියෙන් රිසිට්පත උඩුගත කරන්න: {link}',
    en: 'Hi {name}, your order {orderId} is packed and ready to post overseas. The postage fee is {fee}. Please transfer it to our bank account and upload the slip here: {link}',
    ta: 'வணக்கம் {name}, உங்கள் ஆர்டர் {orderId} பொதி செய்யப்பட்டு வெளிநாட்டுக்கு அனுப்பத் தயாராக உள்ளது. தபால் கட்டணம் {fee}. தயவுசெய்து இந்தத் தொகையை எங்கள் வங்கிக் கணக்கில் செலுத்தி, ரசீதை இங்கே பதிவேற்றவும்: {link}',
  },
  reject: {
    si: 'ආයුබෝවන් {name}, ඔබගේ ඇණවුම {orderId} සඳහා තැපැල් ගාස්තු ගෙවීම තහවුරු කිරීමට අපට නොහැකි විය.{note} කරුණාකර නැවත රිසිට්පත උඩුගත කරන්න: {link}',
    en: 'Hi {name}, we could not verify the postage payment for your order {orderId}.{note} Please upload the slip again here: {link}',
    ta: 'வணக்கம் {name}, உங்கள் ஆர்டர் {orderId} க்கான தபால் கட்டணத்தை எங்களால் உறுதிப்படுத்த முடியவில்லை.{note} தயவுசெய்து ரசீதை மீண்டும் இங்கே பதிவேற்றவும்: {link}',
  },
} as const;

/** WhatsApp message for the overseas postage fee (or asking for the slip again). */
export function postageMessage(order: OrderDoc, kind: 'set' | 'reject', note = ''): string | null {
  if (!order.customer.whatsapp || !order.postage) return null;
  const message = renderTemplate(POSTAGE_TEXT[kind][order.lang] || POSTAGE_TEXT[kind].en, {
    name: order.customer.name,
    orderId: order.orderId,
    fee: feeText(order.postage.feeLKR, order.postage.fx),
    link: buildTrackUrl(SITE_URL.value(), order.lang, order.orderId, trackKeyFor(order.orderId)),
    note: note ? ` ${note}` : '',
  });
  return buildWaUrl(order.customer.whatsapp, message);
}
