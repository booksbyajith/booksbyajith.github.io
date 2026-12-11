import { describe, expect, it } from 'vitest';
import {
  backInStock,
  customerConfirmation,
  customerDispatched,
  customerRejected,
  customerPostage,
  customerVerified,
  teamEnquiry,
  teamPostageSlip,
  teamNewOrder,
} from './emailTemplates.js';
import { testOrder } from './testOrder.fixture.js';

const site = 'https://books.example.com/site';

describe('email templates', () => {
  it.each(['si', 'en'] as const)('customer emails render in %s', (lang) => {
    const o = testOrder({
      lang,
      dispatch: { courier: 'Demo Courier', trackingNo: 'T1', trackingUrl: null, dispatchedAt: null },
      rejection: { reason: 'Amount <wrong>', at: null },
    });
    for (const fn of [customerConfirmation, customerVerified, customerDispatched, customerRejected]) {
      const e = fn(o, site);
      expect(e.subject).toContain('AJ-2611-7K3Q');
      expect(e.html).toContain(`lang="${lang}"`);
      expect(e.html).toContain(`${site}${lang === 'en' ? '/en' : ''}/track/#AJ-2611-7K3Q`);
      expect(e.text).toContain('AJ-2611-7K3Q');
    }
    expect(customerRejected(o, site).html).toContain('Amount &lt;wrong&gt;');
    expect(customerDispatched(o, site).text).toContain('Demo Courier');
  });
  it('Sinhala confirmation uses Sinhala text', () => {
    expect(customerVerified(testOrder({ lang: 'si' }), site).html).toContain('රිසිට්පත');
  });
  it('payment and posted emails invite customers to follow us', () => {
    const social = { facebook: 'https://fb.example/p', youtube: 'https://yt.example/c', tiktok: undefined };
    const o = testOrder({
      lang: 'en',
      social,
      dispatch: { courier: 'Demo Courier', trackingNo: '', trackingUrl: null, dispatchedAt: null },
    });
    const v = customerVerified(o, site);
    // Right after the first paragraph, before the order table.
    expect(v.html.indexOf('Follow us')).toBeLessThan(v.html.indexOf('Order number'));
    expect(v.html).toContain(`${site}/email/facebook.png`);
    expect(v.html).toContain('href="https://yt.example/c"');
    expect(v.html).not.toContain('tiktok.png');
    expect(v.text).toContain('Facebook: https://fb.example/p');
    const d = customerDispatched(o, site);
    expect(d.html.indexOf('hidden history')).toBeGreaterThan(d.html.indexOf('Track your order'));
    expect(d.text).toContain('YouTube: https://yt.example/c');
    // Nothing when no links are set, and not in other emails.
    expect(customerVerified(testOrder({ lang: 'en' }), site).html).not.toContain('Follow us');
    expect(customerRejected(o, site).html).not.toContain('email/facebook.png');
  });
  it('team email has full details and the admin link', () => {
    const e = teamNewOrder(testOrder({ totalMismatch: true, clientExpectedTotalLKR: 4000 }), site);
    expect(e.text).toContain('94770000001');
    expect(e.text).toContain('1 Test Road');
    expect(e.text).toContain(`${site}/admin/#/orders/AJ-2611-7K3Q`);
    expect(e.text).toContain('customer saw Rs. 4,000');
  });
  it('enquiry and back-in-stock emails', () => {
    expect(
      teamEnquiry(
        {
          kind: 'library',
          organisation: 'Test Library',
          contactName: 'X',
          phone: '94770000001',
          email: null,
          books: [{ slug: 'a', qty: 20 }],
          message: null,
          lang: 'en',
        },
        site,
      ).subject,
    ).toContain('Test Library');
    const b = backInStock({ si: 'පොත', en: 'Book' }, 'finding-sinhabahu', 'en', site);
    expect(b.text).toContain(`${site}/en/order/?book=finding-sinhabahu`);
  });
});

describe('overseas postage emails', () => {
  it.each(['si', 'en', 'ta'] as const)('customer email shows the fee and a pay button (%s)', (lang) => {
    const o = testOrder({
      lang,
      trackKey: 'k'.repeat(32),
      postage: { feeLKR: 6200, status: 'awaiting', setAt: null, slip: null, paidAt: null },
    });
    const e = customerPostage(o, site);
    expect(e.subject).toContain('AJ-2611-7K3Q');
    expect(e.html).toContain('Rs. 6,200');
    expect(e.text).toContain('Rs. 6,200');
    expect(e.html).toContain('k'.repeat(32));
  });
  it('team email names the order and fee', () => {
    const o = testOrder({
      postage: { feeLKR: 6200, status: 'submitted', setAt: null, slip: null, paidAt: null },
    });
    const e = teamPostageSlip(o, site);
    expect(e.subject).toBe('Postage slip: AJ-2611-7K3Q');
    expect(e.text).toContain('Rs. 6,200');
    expect(e.html).toContain('/admin/#/orders/AJ-2611-7K3Q');
  });
});
