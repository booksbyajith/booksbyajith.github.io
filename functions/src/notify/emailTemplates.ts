import { feeText } from '../shared/currency.js';
import { OVERSEAS, regionLine } from '../shared/districts.js';
import { l10nText } from '../shared/l10n.js';
import { formatLKR } from '../shared/pricing.js';
import { bookTitles, buildOrderUrl, buildTrackUrl } from '../shared/templates.js';
import type { Lang, L10n, OrderDoc } from '../shared/types.js';
import { button, esc, layout, socialRow, table } from './html.js';
import type { EmailContent } from './types.js';

const T = {
  si: {
    siteName: 'අජිත් අමරසිංහ පොත්',
    footer: 'මෙය ස්වයංක්‍රීය පණිවිඩයකි. ප්‍රශ්න ඇත්නම් WhatsApp හරහා අප අමතන්න.',
    orderId: 'ඇණවුම් අංකය',
    items: 'පොත්',
    total: 'මුළු මුදල',
    track: 'ඇණවුම පරීක්ෂා කරන්න',
    confirmSubject: 'ඔබගේ ඇණවුම ලැබුණා',
    confirmBody:
      'ඔබගේ ඇණවුමට අපගේ හෘදයාංගම ස්තුතිය! 🙏 අපි ඔබගේ බැංකු ගෙවීම පරීක්ෂා කර පොත තැපැල් කරන්නෙමු. ඔබගේ ඇණවුමේ ප්‍රගතිය ඕනෑම වේලාවක පහත බොත්තමෙන් පරීක්ෂා කළ හැක.',
    packedSubject: 'ඔබගේ පොත ඇසුරුම් කළා',
    packedBody: 'ඔබගේ පොත ඇසුරුම් කර තැපැල් කිරීමට සූදානම්. යැවූ පසු ලුහුබැඳීමේ අංකය ඔබට ලැබේ.',
    verifiedSubject: 'ගෙවීම තහවුරු විය',
    verifiedBody:
      'ඔබගේ ඇණවුමට අපගේ හෘදයාංගම ස්තුතිය! 🙏 ඔබගේ ගෙවීම තහවුරු වූ අතර, අපි දැන් ඔබගේ පොත තැපැල් කිරීමට සූදානම් කරමින් සිටිමු. ඔබගේ රිසිට්පත මෙම ඊමේල් පණිවිඩයට අමුණා ඇත. ඔබගේ ඇණවුමේ ප්‍රගතිය ඕනෑම වේලාවක පහත බොත්තමෙන් පරීක්ෂා කළ හැක.',
    dispatchedSubject: 'ඔබගේ පොත යවා ඇත',
    dispatchedBody:
      'සුබ ආරංචියක්! ඔබගේ ඇණවුම තැපැල් කර ඇත. වැඩකරන දින 3ක් ඇතුළත ඔබට ලැබෙනු ඇත. ඇණවුම් කිරීම ගැන ඔබට නැවතත් හෘදයාංගම ස්තුතිය! 🙏',
    courier: 'කුරියර් සේවය',
    trackingNo: 'ලුහුබැඳීමේ අංකය',
    rejectedSubject: 'ගෙවීම තහවුරු කළ නොහැකි විය',
    rejectedBody: 'ඔබගේ ගෙවීම තහවුරු කිරීමට අපට නොහැකි විය.',
    reason: 'හේතුව',
    reply: 'කරුණාකර WhatsApp හරහා අප අමතන්න, අපි ඔබට උදව් කරන්නෙමු.',
    hello: 'ආයුබෝවන්',
    backSubject: 'පොත නැවත ලබා ගත හැක',
    backBody: 'ඔබ ඉල්ලූ පොත දැන් නැවත ඇණවුම් කළ හැක:',
    orderNow: 'දැන් ඇණවුම් කරන්න',
    followUs: 'නව පොත් සහ ලිපි ගැන දැනුවත් වීමට අපව අනුගමනය කරන්න:',
    followInvite: 'ශ්‍රී ලංකාවේ සැඟවුණු ඉතිහාසය ගැන තවත් දැනගැනීමට කරුණාකර අපව අනුගමනය කරන්න!',
    postageSubject: 'තැපැල් ගාස්තුව ගෙවන්න',
    postageBody:
      'ඔබගේ පොත ඇසුරුම් කර විදෙස් තැපැල් කිරීමට සූදානම්. කරුණාකර පහත තැපැල් ගාස්තුව අපගේ බැංකු ගිණුමට බැර කර, පහත බොත්තම ඔබා බැංකු ගිණුම් විස්තර බලා රිසිට්පත උඩුගත කරන්න. ගෙවීම තහවුරු වූ පසු අපි පොත තැපැල් කරන්නෙමු.',
    postageFee: 'තැපැල් ගාස්තුව',
    postagePay: 'තැපැල් ගාස්තුව ගෙවන්න',
  },
  en: {
    siteName: 'Books by Ajith Amarasinghe',
    footer: 'This is an automatic message. If you have questions, contact us on WhatsApp.',
    orderId: 'Order number',
    items: 'Books',
    total: 'Total',
    track: 'Track your order',
    confirmSubject: 'We received your order',
    confirmBody:
      'Thank you very much for your order! 🙏 We will check your bank transfer and post your book. You can check your order’s progress at any time with the button below.',
    packedSubject: 'Your book is packed',
    packedBody:
      'Your book is packed and ready to post. You will receive the tracking number once it has been sent.',
    verifiedSubject: 'Payment verified',
    verifiedBody:
      'Thank you very much for your order! 🙏 Your payment has been confirmed and we are now preparing your book for posting. Your receipt is attached to this email. You can check your order’s progress at any time with the button below.',
    dispatchedSubject: 'Your book is on its way',
    dispatchedBody:
      'Good news! Your order has been posted and should reach you within 3 working days. Thank you again for ordering! 🙏',
    courier: 'Courier',
    trackingNo: 'Tracking number',
    rejectedSubject: 'We could not verify your payment',
    rejectedBody: 'We could not verify the payment for your order.',
    reason: 'Reason',
    reply: 'Please contact us on WhatsApp so we can help.',
    hello: 'Hello',
    backSubject: 'The book is available again',
    backBody: 'The book you asked about can be ordered again:',
    orderNow: 'Order now',
    followUs: 'Follow us for news about new books and articles:',
    followInvite: 'Please follow us to discover more of Sri Lanka’s hidden history!',
    postageSubject: 'Please pay the postage fee',
    postageBody:
      'Your book is packed and ready to post overseas. Please transfer the postage fee below to our bank account: tap the button to see the bank details and upload your slip. We will post the book once the payment is confirmed.',
    postageFee: 'Postage fee',
    postagePay: 'Pay the postage fee',
  },
  ta: {
    siteName: 'வைத்தியர் அஜித் அமரசிங்க புத்தகங்கள்',
    footer: 'இது ஒரு தானியங்கிச் செய்தி. கேள்விகள் இருந்தால் WhatsApp மூலம் எங்களைத் தொடர்பு கொள்ளுங்கள்.',
    orderId: 'ஆர்டர் எண்',
    items: 'புத்தகங்கள்',
    total: 'மொத்தம்',
    track: 'உங்கள் ஆர்டரைக் கண்காணிக்கவும்',
    confirmSubject: 'உங்கள் ஆர்டர் கிடைத்தது',
    confirmBody:
      'உங்கள் ஆர்டருக்கு மனமார்ந்த நன்றி! 🙏 உங்கள் வங்கிப் பரிமாற்றத்தைச் சரிபார்த்து நூலைத் தபாலில் அனுப்புவோம். கீழே உள்ள பொத்தானின் மூலம் உங்கள் ஆர்டரின் நிலையை எப்போது வேண்டுமானாலும் பார்க்கலாம்.',
    packedSubject: 'உங்கள் நூல் பொதி செய்யப்பட்டது',
    packedBody: 'உங்கள் நூல் பொதி செய்யப்பட்டு அனுப்பத் தயாராக உள்ளது. அனுப்பியதும் கண்காணிப்பு எண் உங்களுக்குக் கிடைக்கும்.',
    verifiedSubject: 'கட்டணம் சரிபார்க்கப்பட்டது',
    verifiedBody:
      'உங்கள் ஆர்டருக்கு மனமார்ந்த நன்றி! 🙏 உங்கள் கட்டணம் உறுதிசெய்யப்பட்டது, உங்கள் நூலைத் தபாலில் அனுப்பத் தயார் செய்து வருகிறோம். உங்கள் ரசீது இந்த மின்னஞ்சலுடன் இணைக்கப்பட்டுள்ளது. கீழே உள்ள பொத்தானின் மூலம் உங்கள் ஆர்டரின் நிலையை எப்போது வேண்டுமானாலும் பார்க்கலாம்.',
    dispatchedSubject: 'உங்கள் புத்தகம் அனுப்பப்பட்டது',
    dispatchedBody:
      'நல்ல செய்தி! உங்கள் ஆர்டர் தபாலில் அனுப்பப்பட்டது, 3 வேலை நாட்களுக்குள் உங்களுக்குக் கிடைக்கும். ஆர்டர் செய்ததற்கு மீண்டும் மனமார்ந்த நன்றி! 🙏',
    courier: 'கூரியர் சேவை',
    trackingNo: 'கண்காணிப்பு எண்',
    rejectedSubject: 'உங்கள் கட்டணத்தைச் சரிபார்க்க முடியவில்லை',
    rejectedBody: 'உங்கள் ஆர்டருக்கான கட்டணத்தைச் சரிபார்க்க முடியவில்லை.',
    reason: 'காரணம்',
    reply: 'உதவுவதற்கு WhatsApp மூலம் எங்களைத் தொடர்பு கொள்ளுங்கள்.',
    hello: 'வணக்கம்',
    backSubject: 'புத்தகம் மீண்டும் கிடைக்கிறது',
    backBody: 'நீங்கள் கேட்ட புத்தகத்தை இப்போது மீண்டும் ஆர்டர் செய்யலாம்:',
    orderNow: 'இப்போதே ஆர்டர் செய்யுங்கள்',
    followUs: 'புதிய நூல்கள் மற்றும் கட்டுரைகள் பற்றி அறிய எங்களைப் பின்தொடருங்கள்:',
    followInvite: 'இலங்கையின் மறைந்திருக்கும் வரலாற்றைப் பற்றி மேலும் அறிய எங்களைப் பின்தொடருங்கள்!',
    postageSubject: 'தபால் கட்டணத்தைச் செலுத்தவும்',
    postageBody:
      'உங்கள் புத்தகம் பொதி செய்யப்பட்டு வெளிநாட்டுக்கு அனுப்பத் தயாராக உள்ளது. கீழே உள்ள தபால் கட்டணத்தை எங்கள் வங்கிக் கணக்கில் செலுத்தவும்: வங்கி விவரங்களைப் பார்க்கவும் ரசீதைப் பதிவேற்றவும் பொத்தானை அழுத்தவும். கட்டணம் உறுதிசெய்யப்பட்டதும் புத்தகத்தை அனுப்புவோம்.',
    postageFee: 'தபால் கட்டணம்',
    postagePay: 'தபால் கட்டணத்தைச் செலுத்தவும்',
  },
} as const;

type SocialName = 'Facebook' | 'YouTube' | 'TikTok';
function socialLinks(order: OrderDoc): [SocialName, string][] {
  const s = order.social ?? {};
  return (
    [
      ['Facebook', s.facebook],
      ['YouTube', s.youtube],
      ['TikTok', s.tiktok],
    ] as [SocialName, string | undefined][]
  ).filter((x): x is [SocialName, string] => !!x[1] && /^https:\/\//.test(x[1]));
}

function itemsHtml(order: OrderDoc, lang: Lang): string {
  return order.items
    .map((i) => `${esc(l10nText(i.title, lang))} × ${i.qty} — ${esc(formatLKR(i.lineTotalLKR))}`)
    .join('<br>');
}

function itemsText(order: OrderDoc, lang: Lang): string {
  return order.items
    .map((i) => `- ${l10nText(i.title, lang)} x ${i.qty}: ${formatLKR(i.lineTotalLKR)}`)
    .join('\n');
}

function customerEmail(
  order: OrderDoc,
  siteUrl: string,
  subjectKey:
    | 'confirmSubject'
    | 'verifiedSubject'
    | 'packedSubject'
    | 'dispatchedSubject'
    | 'rejectedSubject'
    | 'postageSubject',
  intro: string,
  extraRows: [string, string][] = [],
  outro = '',
  // Social links: a short line after the first paragraph, or an invitation at the end.
  follow?: 'afterIntro' | 'end',
  /** Label of the button to the tracking page (default "Track your order"). */
  buttonLabel?: string,
): EmailContent {
  const lang = order.lang;
  const t = T[lang];
  // "WhatsApp (+94…)" so customers can find the number straight away.
  const footer = order.contactWhatsapp
    ? t.footer.replace('WhatsApp', `WhatsApp (+${order.contactWhatsapp})`)
    : t.footer;
  const trackUrl = buildTrackUrl(siteUrl, lang, order.orderId, order.trackKey);
  const subject = `${t[subjectKey]} — ${order.orderId}`;
  const rows: [string, string][] = [
    [t.orderId, `<strong>${esc(order.orderId)}</strong>`],
    [t.items, itemsHtml(order, lang)],
    [t.total, esc(formatLKR(order.totals.grandTotalLKR))],
    ...extraRows.map(([k, v]) => [k, esc(v)] as [string, string]),
  ];
  const links = socialLinks(order);
  const followText = follow === 'end' ? t.followInvite : t.followUs;
  const followHtml =
    follow && links.length
      ? `<p style="margin:16px 0 4px;">${esc(followText)}</p>${socialRow(siteUrl, links)}`
      : '';
  const followPlain = follow && links.length ? [followText, ...links.map(([n, u]) => `${n}: ${u}`)] : [];
  const html = layout(
    lang,
    t[subjectKey],
    `<p>${esc(t.hello)} ${esc(order.customer.name)},</p><p>${esc(intro)}</p>${follow === 'afterIntro' ? followHtml : ''}${table(rows)}${outro ? `<p>${esc(outro)}</p>` : ''}${button(trackUrl, buttonLabel ?? t.track)}${follow === 'end' ? followHtml : ''}`,
    `${esc(t.siteName)} · ${esc(footer)}`,
  );
  const text = [
    `${t.hello} ${order.customer.name},`,
    '',
    intro,
    ...(follow === 'afterIntro' && followPlain.length ? ['', ...followPlain] : []),
    '',
    `${t.orderId}: ${order.orderId}`,
    itemsText(order, lang),
    `${t.total}: ${formatLKR(order.totals.grandTotalLKR)}`,
    ...extraRows.map(([k, v]) => `${k}: ${v}`),
    outro,
    '',
    `${buttonLabel ?? t.track}: ${trackUrl}`,
    ...(follow === 'end' && followPlain.length ? ['', ...followPlain] : []),
    '',
    footer,
  ].join('\n');
  return { subject, html, text };
}

export const customerConfirmation = (order: OrderDoc, siteUrl: string) =>
  customerEmail(order, siteUrl, 'confirmSubject', T[order.lang].confirmBody);

export const customerVerified = (order: OrderDoc, siteUrl: string) =>
  customerEmail(order, siteUrl, 'verifiedSubject', T[order.lang].verifiedBody, [], '', 'afterIntro');

export const customerPacked = (order: OrderDoc, siteUrl: string) =>
  customerEmail(order, siteUrl, 'packedSubject', T[order.lang].packedBody);

export const customerDispatched = (order: OrderDoc, siteUrl: string) => {
  const t = T[order.lang];
  return customerEmail(
    order,
    siteUrl,
    'dispatchedSubject',
    t.dispatchedBody,
    [
      [t.courier, order.dispatch?.courier ?? ''],
      ...(order.dispatch?.trackingNo ? [[t.trackingNo, order.dispatch.trackingNo] as [string, string]] : []),
    ],
    '',
    'end',
  );
};

export const customerRejected = (order: OrderDoc, siteUrl: string) => {
  const t = T[order.lang];
  return customerEmail(
    order,
    siteUrl,
    'rejectedSubject',
    t.rejectedBody,
    [[t.reason, order.rejection?.reason ?? '']],
    t.reply,
  );
};

/** Overseas orders: the postage fee is set, pay it from the tracking page. */
export const customerPostage = (order: OrderDoc, siteUrl: string) => {
  const t = T[order.lang];
  return customerEmail(
    order,
    siteUrl,
    'postageSubject',
    t.postageBody,
    [[t.postageFee, feeText(order.postage?.feeLKR ?? 0, order.postage?.fx)]],
    '',
    undefined,
    t.postagePay,
  );
};

/** The customer uploaded the overseas postage slip (attached). */
export function teamPostageSlip(order: OrderDoc, siteUrl: string): EmailContent {
  const adminUrl = `${siteUrl.replace(/\/+$/, '')}/admin/#/orders/${order.orderId}`;
  const fee = feeText(order.postage?.feeLKR ?? 0, order.postage?.fx);
  const rows: [string, string][] = [
    ['Order', `<strong>${esc(order.orderId)}</strong>`],
    ['Customer', esc(order.customer.name)],
    ['Country', esc(order.address.country ?? '')],
    ['Postage fee', esc(fee)],
  ];
  return {
    subject: `Postage slip: ${order.orderId}`,
    html: layout(
      'en',
      `Postage slip received — ${order.orderId}`,
      `<p>The customer uploaded the postage payment slip (attached). Check it, then confirm it in the admin panel.</p>${table(rows)}${button(adminUrl, 'Open in admin')}`,
      'Internal notification.',
    ),
    text: [
      `Postage slip received: ${order.orderId}`,
      `Customer: ${order.customer.name}, ${order.address.country ?? ''}`,
      `Postage fee: ${fee}`,
      adminUrl,
    ].join('\n'),
  };
}

/** Team emails are in English, with Sinhala book titles alongside. */
export function teamNewOrder(order: OrderDoc, siteUrl: string): EmailContent {
  const adminUrl = `${siteUrl.replace(/\/+$/, '')}/admin/#/orders/${order.orderId}`;
  const a = order.address;
  const address = [a.line1, a.line2, a.city, regionLine(a, 'en'), a.landmark].filter(Boolean).join(', ');
  const titles = order.items.map((i) => `${i.title.en} / ${i.title.si} × ${i.qty}`);
  const t = order.totals;
  const rows: [string, string][] = [
    ['Order', `<strong>${esc(order.orderId)}</strong>`],
    ['Books', titles.map(esc).join('<br>')],
    ['Subtotal', esc(formatLKR(t.subtotalLKR))],
    ['Bundle discount', esc(formatLKR(t.bundleDiscountLKR))],
    ['Signed copy', esc(formatLKR(t.signedSurchargeLKR))],
    [
      'Delivery',
      a.districtId === OVERSEAS
        ? 'Overseas: postage to be agreed with the customer'
        : esc(formatLKR(t.deliveryFeeLKR)),
    ],
    [
      'Total',
      `<strong>${esc(formatLKR(t.grandTotalLKR))}</strong>${order.totalMismatch ? ' ⚠ customer saw ' + esc(formatLKR(order.clientExpectedTotalLKR)) : ''}`,
    ],
    ['Name', esc(order.customer.name)],
    ['Mobile', esc(order.customer.mobile)],
    ['WhatsApp', esc(order.customer.whatsapp)],
    ['Email', esc(order.customer.email ?? '—')],
    ['Address', esc(address)],
    [
      'Location',
      order.geo
        ? `<a href="https://maps.google.com/?q=${order.geo.lat},${order.geo.lng}">Google Maps</a>`
        : '—',
    ],
    ['Signed copy requested', order.signedCopy ? 'Yes' : 'No'],
    ['Dedication / gift note', esc(order.dedicationNote ?? '—')],
    ['Language', order.lang === 'si' ? 'Sinhala' : 'English'],
  ];
  const html = layout(
    'en',
    `New order ${order.orderId}`,
    `<p>A new order is waiting for payment verification. The bank slip is attached.</p>${table(rows)}${button(adminUrl, 'Open in admin')}`,
    'Internal notification.',
  );
  const text = [
    `New order ${order.orderId} — waiting for payment verification. Bank slip attached.`,
    '',
    ...titles,
    `Total: ${formatLKR(t.grandTotalLKR)}${order.totalMismatch ? ` (customer saw ${formatLKR(order.clientExpectedTotalLKR)})` : ''}`,
    `Name: ${order.customer.name}`,
    `Mobile: ${order.customer.mobile}`,
    `WhatsApp: ${order.customer.whatsapp}`,
    `Email: ${order.customer.email ?? '-'}`,
    `Address: ${address}`,
    `Signed copy: ${order.signedCopy ? 'yes' : 'no'}`,
    `Dedication: ${order.dedicationNote ?? '-'}`,
    '',
    `Admin: ${adminUrl}`,
  ].join('\n');
  return { subject: `New order ${order.orderId} — ${formatLKR(t.grandTotalLKR)}`, html, text };
}

export interface EnquiryForEmail {
  kind: string;
  organisation: string;
  contactName: string;
  phone: string;
  email: string | null;
  books: { slug: string; qty: number }[];
  message: string | null;
  lang: Lang;
}

export function teamEnquiry(e: EnquiryForEmail, siteUrl: string): EmailContent {
  const adminUrl = `${siteUrl.replace(/\/+$/, '')}/admin/#/enquiries`;
  const rows: [string, string][] = [
    ['Type', esc(e.kind)],
    ['Organisation', esc(e.organisation)],
    ['Contact', esc(e.contactName)],
    ['Phone', esc(e.phone)],
    ['Email', esc(e.email ?? '—')],
    ['Books', e.books.map((b) => `${esc(b.slug)} × ${b.qty}`).join('<br>')],
    ['Message', esc(e.message ?? '—')],
  ];
  return {
    subject: `Bulk enquiry: ${e.organisation}`,
    html: layout(
      'en',
      'New bulk / institutional enquiry',
      `${table(rows)}${button(adminUrl, 'Open enquiries')}`,
      'Internal notification.',
    ),
    text: [
      `Bulk enquiry from ${e.organisation} (${e.kind})`,
      `Contact: ${e.contactName}, ${e.phone}, ${e.email ?? '-'}`,
      ...e.books.map((b) => `${b.slug} x ${b.qty}`),
      e.message ?? '',
      adminUrl,
    ].join('\n'),
  };
}

/** The customer says the book has not arrived. */
export function teamNotReceived(order: OrderDoc, comment: string, siteUrl: string): EmailContent {
  const adminUrl = `${siteUrl.replace(/\/+$/, '')}/admin/#/orders/${order.orderId}`;
  const rows: [string, string][] = [
    ['Order', `<strong>${esc(order.orderId)}</strong>`],
    ['Customer', esc(order.customer.name)],
    ['Mobile', esc(order.customer.mobile)],
    ['Courier', esc(order.dispatch?.courier ?? '—')],
    ['Tracking number', esc(order.dispatch?.trackingNo || '—')],
    ['Customer’s message', esc(comment)],
  ];
  return {
    subject: `Not received: ${order.orderId}`,
    html: layout(
      'en',
      `Book not received — ${order.orderId}`,
      `<p>The customer reported that the book has not arrived.</p>${table(rows)}${button(adminUrl, 'Open in admin')}`,
      'Internal notification.',
    ),
    text: [
      `Book not received: ${order.orderId}`,
      `Customer: ${order.customer.name}, ${order.customer.mobile}`,
      `Courier: ${order.dispatch?.courier ?? '-'} ${order.dispatch?.trackingNo ?? ''}`,
      `Message: ${comment}`,
      adminUrl,
    ].join('\n'),
  };
}

export function backInStock(title: L10n, slug: string, lang: Lang, siteUrl: string): EmailContent {
  const t = T[lang];
  const url = buildOrderUrl(siteUrl, lang, slug);
  const name = l10nText(title, lang);
  return {
    subject: `${t.backSubject}: ${name}`,
    html: layout(
      lang,
      t.backSubject,
      `<p>${esc(t.backBody)} <strong>${esc(name)}</strong></p>${button(url, t.orderNow)}`,
      `${esc(t.siteName)} · ${esc(t.footer)}`,
    ),
    text: `${t.backBody} ${name}\n${url}\n\n${t.footer}`,
  };
}

export { bookTitles };
