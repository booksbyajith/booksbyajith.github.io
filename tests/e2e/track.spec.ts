import { expect, test } from '@playwright/test';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { db, outbox, resetAll, waitFor } from '../helpers/emulator.js';
import { adminLogin, makeUser } from './adminHelpers.js';
import { jpg } from '../helpers/files.js';
import { CUSTOMER, placeOrder } from './orderHelpers.js';

test.beforeEach(async () => {
  await resetAll();
});

test('tracking with correct and wrong phone digits', async ({ page, browser }) => {
  const orderId = await placeOrder(page);
  await db.doc(`orders/${orderId}`).update({
    status: 'dispatched',
    statusHistory: FieldValue.arrayUnion(
      { status: 'acknowledged', at: Timestamp.now() },
      { status: 'payment_verified', at: Timestamp.now() },
      { status: 'dispatched', at: Timestamp.now() },
    ),
    dispatch: {
      courier: 'Demo Courier',
      trackingNo: 'TRK42',
      trackingUrl: 'https://courier.example.com/track?n=TRK42',
      dispatchedAt: new Date(),
    },
  });

  // Prefilled from "My orders" via the link on the success page.
  await page.goto(`track/#${orderId}`);
  await expect(page.locator('[data-testid="track-status"]')).toBeVisible();
  await expect(page.locator('#t-order')).toHaveValue(orderId);
  await expect(page.locator('#t-last4')).toHaveValue('0001');
  await expect(page.locator('[data-testid="track-courier"]')).toHaveText('Demo Courier');
  await expect(page.locator('[data-testid="track-number"]')).toHaveText('TRK42');
  await expect(page.locator('[data-testid="my-orders"]')).toContainText(orderId);
  const body = await page.locator('main').innerText();
  for (const pii of [CUSTOMER.name, '94770000001', '0770000001', CUSTOMER.email, CUSTOMER.line1])
    expect(body).not.toContain(pii);

  // Another device: no saved orders, manual entry.
  const ctx = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const other = await ctx.newPage();
  await other.goto(`track/#${orderId}`);
  await expect(other.locator('form:has(#t-order)[data-hydrated="true"]')).toBeVisible();
  await expect(other.locator('#t-order')).toHaveValue(orderId);
  await other.fill('#t-last4', '9999');
  await other.click('[data-track-submit]');
  await expect(other.locator('[data-testid="track-error"]')).toBeVisible();
  await expect(other.locator('[data-testid="track-result"]')).toHaveCount(0);
  await other.fill('#t-last4', '0001');
  await other.click('[data-track-submit]');
  await expect(other.locator('[data-step-status="dispatched"]')).toHaveAttribute('data-reached', 'true');
  await expect(other.locator('[data-step-status="delivered"]')).toHaveAttribute('data-reached', 'false');
  await ctx.close();

  // Remove from this device.
  await page.goto('track/');
  page.once('dialog', (d) => void d.accept());
  await page
    .getByRole('button', { name: /ඉවත් කරන්න/ })
    .first()
    .click();
  await expect(page.locator('[data-testid="my-orders"]')).toHaveCount(0);
});

test('removing an order from this device asks first', async ({ page }) => {
  const orderId = await placeOrder(page);
  await page.goto('track/');
  const mine = page.locator('[data-testid="my-orders"]');
  await expect(mine).toContainText(orderId);

  // Cancel the question: the order stays.
  page.once('dialog', (d) => {
    expect(d.message()).toContain(orderId);
    void d.dismiss();
  });
  await page.click(`[data-my-remove="${orderId}"]`);
  await expect(mine).toContainText(orderId);

  // Confirm: it is removed.
  page.once('dialog', (d) => void d.accept());
  await page.click(`[data-my-remove="${orderId}"]`);
  await expect(page.locator(`[data-my-remove="${orderId}"]`)).toHaveCount(0);
});

test('a tracking link with the private key opens on any device without the phone digits', async ({
  page,
  browser,
}) => {
  const orderId = await placeOrder(page);
  // The success page's link carries the key.
  const link = (await page.locator(`a[href*="track/#${orderId}/"]`).first().getAttribute('href'))!;
  const key = link.split(`#${orderId}/`)[1];
  expect(key).toMatch(/^[0-9a-f]{32}$/);

  const ctx = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const other = await ctx.newPage();
  await other.goto(`track/#${orderId}/${key}`);
  await expect(other.locator('[data-testid="track-status"]')).toBeVisible();
  // No form or "enter your details" line when opened from the link.
  await expect(other.locator('#t-last4')).toHaveCount(0);
  await expect(other.locator('.track-intro')).toBeHidden();
  // Switching language keeps the same order open.
  await other.click('a[data-lang-toggle="en"]');
  await expect(other).toHaveURL(new RegExp(`/en/track/#${orderId}/${key}$`));
  await expect(other.locator('[data-testid="track-status"]')).toBeVisible();
  await expect(other.locator('#t-last4')).toHaveCount(0);
  // ...but another order can still be checked.
  await other.click('[data-testid="track-another"]');
  await expect(other.locator('#t-last4')).toBeVisible();
  await expect(other.locator('.track-intro')).toBeVisible();
  // A wrong key does not open it.
  await other.goto('about:blank');
  await other.goto(`track/#${orderId}/${'0'.repeat(32)}`);
  await expect(other.locator('[data-testid="track-status"]')).toHaveCount(0);
  // A bad link falls back to the form.
  await expect(other.locator('#t-last4')).toBeVisible();
  await ctx.close();
});

test('posted orders become delivered after 4 working days; the customer can report not received', async ({
  page,
  browser,
}) => {
  const orderId = await placeOrder(page);
  const link = (await page.locator(`a[href*="track/#${orderId}/"]`).first().getAttribute('href'))!;
  const key = link.split(`#${orderId}/`)[1];
  // Just posted: still "Posted", and no "not received" button yet.
  const now = Timestamp.now();
  await db.doc(`orders/${orderId}`).update({
    status: 'dispatched',
    dispatch: { courier: 'Sri Lanka Post', trackingNo: '', trackingUrl: null, dispatchedAt: now },
    statusHistory: FieldValue.arrayUnion({ status: 'dispatched', at: now }),
  });
  const early = await browser.newPage({ baseURL: test.info().project.use.baseURL });
  await early.goto(`track/#${orderId}/${key}`);
  await expect(early.locator('[data-testid="track-status"]')).toHaveText('තැපැල් කළා');
  await expect(early.locator('[data-testid="nr-open"]')).toHaveCount(0);
  await expect(early.locator('[data-testid="track-number"]')).toHaveCount(0);
  await early.close();

  // Posted 10 days ago.
  const posted = Timestamp.fromMillis(Date.now() - 10 * 86_400_000);
  await db.doc(`orders/${orderId}`).update({
    status: 'dispatched',
    dispatch: { courier: 'Sri Lanka Post', trackingNo: '', trackingUrl: null, dispatchedAt: posted },
    statusHistory: FieldValue.arrayUnion({ status: 'dispatched', at: posted }),
  });

  const ctx = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const other = await ctx.newPage();
  await other.goto(`track/#${orderId}/${key}`);
  // Opening the link marks it delivered (more than 4 working days since posting).
  await expect(other.locator('[data-testid="track-status"]')).toHaveText('බාර දුන්නා');
  expect((await db.doc(`orders/${orderId}`).get()).get('status')).toBe('delivered');
  const auto = await db.collection(`orders/${orderId}/audit`).where('to', '==', 'delivered').get();
  expect(auto.docs[0].get('meta')).toEqual({ auto: true });

  // Report "not received".
  await other.click('[data-testid="nr-open"]');
  await other.click('[data-testid="nr-send"]');
  await expect(other.locator('.field-error')).toBeVisible(); // too short
  await other.fill('#nr-comment', 'Still waiting, nothing at the post office');
  await other.click('[data-testid="nr-send"]');
  await expect(other.locator('[data-testid="nr-sent"]')).toBeVisible();
  const o = (await db.doc(`orders/${orderId}`).get()).data()!;
  expect(o.notReceived.open).toBe(true);
  expect(o.notReceived.comment).toBe('Still waiting, nothing at the post office');
  const log = await db.collection(`orders/${orderId}/audit`).where('type', '==', 'not_received').get();
  expect(log.docs[0].get('note')).toBe('Still waiting, nothing at the post office');
  // Reopening the link shows it was already reported.
  await other.reload();
  await expect(other.locator('[data-testid="nr-reported"]')).toBeVisible();
  await ctx.close();

  // Without the private key (phone digits only) there is no report button.
  const p2 = await browser.newPage({ baseURL: test.info().project.use.baseURL });
  await p2.goto('track/');
  await p2.fill('#t-order', orderId);
  await p2.fill('#t-last4', CUSTOMER.mobile.slice(-4));
  await p2.click('[data-track-submit]');
  await expect(p2.locator('[data-testid="track-status"]')).toBeVisible();
  await expect(p2.locator('[data-testid="nr-open"]')).toHaveCount(0);
  await expect(p2.locator('[data-testid="nr-reported"]')).toHaveCount(0);
  await p2.close();

  // The team is emailed, and the admin sees the order in red with the message.
  await waitFor(async () =>
    (await outbox((d) => d.meta?.event === 'not_received' && d.meta?.orderId === orderId)).length
      ? true
      : null,
  );
  await makeUser('admin@example.com', true);
  const admin = await browser.newPage({ baseURL: test.info().project.use.baseURL });
  await adminLogin(admin);
  await admin.goto(`admin/#/orders`);
  await expect(admin.locator(`[data-order-row="${orderId}"]`)).toHaveAttribute('data-not-received', 'true');
  await admin.click(`[data-order-row="${orderId}"] a`);
  await expect(admin.locator('[data-testid="not-received-alert"]')).toContainText(
    'nothing at the post office',
  );
  await expect(admin.locator('[data-audit-type="not_received"]')).toContainText('nothing at the post office');
  await admin.fill('[data-testid="not-received-alert"] textarea', 'Re-posted');
  await admin.click('[data-testid="nr-resolve"]');
  await expect(admin.locator('[data-testid="not-received-alert"]')).toHaveCount(0);
  await expect(admin.locator('[data-audit-type="not_received_resolved"]')).toContainText('Re-posted');
  await admin.goto(`admin/#/orders`);
  await expect(admin.locator(`[data-order-row="${orderId}"]`)).not.toHaveAttribute(
    'data-not-received',
    'true',
  );

  // Marked delivered but not arrived yet: back to posted. The countdown restarts, so it stays posted.
  await admin.click(`[data-order-row="${orderId}"] a`);
  await admin.click('[data-testid="undeliver"]');
  await expect(admin.locator('[data-testid="detail-status"]')).toHaveText(/තැපැල් කළා/);
  await expect(admin.locator('[data-testid="undeliver"]')).toHaveCount(0);
  await expect(
    admin.locator('[data-audit-type="status_revert"]', { hasText: 'delivered → dispatched' }),
  ).toBeVisible();
  const reposted = (await db.doc(`orders/${orderId}`).get()).data()!;
  expect(reposted.status).toBe('dispatched');
  expect(reposted.closedAt).toBeNull();
  expect(reposted.dispatch.courier).toBeTruthy();
  expect(reposted.dispatch.countdownFrom).toBeTruthy();
  expect(reposted.statusHistory.map((h: { status: string }) => h.status)).not.toContain('delivered');
  const look = await browser.newPage({ baseURL: test.info().project.use.baseURL });
  await look.goto(`track/#${orderId}/${key}`);
  await expect(look.locator('[data-testid="track-status"]')).toContainText('තැපැල්');
  await look.close();
  expect((await db.doc(`orders/${orderId}`).get()).get('status')).toBe('dispatched');

  // Marked posted too early: undo it. Back to packed, posting details gone, no customer message.
  await admin.click('[data-testid="unpost"]');
  await expect(admin.locator('[data-testid="detail-status"]')).toHaveText('ඇසුරුම් කළා – තැපැල් කිරීමට සූදානම්');
  await expect(admin.locator('[data-testid="unpost"]')).toHaveCount(0);
  await expect(
    admin.locator('[data-audit-type="status_revert"]', { hasText: 'dispatched → packed' }),
  ).toBeVisible();
  const back = (await db.doc(`orders/${orderId}`).get()).data()!;
  expect(back.status).toBe('packed');
  expect(back.dispatch).toBeNull();
  expect(back.closedAt).toBeNull();
  expect(back.statusHistory.map((h: { status: string }) => h.status)).not.toContain('delivered');
  expect(back.statusHistory.map((h: { status: string }) => h.status)).not.toContain('dispatched');

  // Posting it for real now sends no second "posted" message (unless ticked).
  const sentBefore = (await outbox((d) => d.meta?.orderId === orderId && d.meta?.event === 'dispatched'))
    .length;
  await admin.click('[data-action-to="dispatched"]');
  await expect(admin.locator('[data-testid="notify-again"] input')).not.toBeChecked();
  await admin.selectOption('#d-courier', 'Demo Courier');
  await admin.click('[data-confirm-action]');
  await expect(admin.locator('[data-testid="unpost"]')).toBeVisible();
  const repost = await db.collection(`orders/${orderId}/audit`).where('to', '==', 'dispatched').get();
  expect(repost.docs.some((d) => d.get('meta')?.silent === true)).toBe(true);
  await admin.waitForTimeout(4000);
  expect((await outbox((d) => d.meta?.orderId === orderId && d.meta?.event === 'dispatched')).length).toBe(
    sentBefore,
  );
  // Undo again so the tracking page shows packed below.
  await admin.click('[data-testid="unpost"]');
  await expect(admin.locator('[data-testid="unpost"]')).toHaveCount(0);
  await admin.close();
  const again = await browser.newPage({ baseURL: test.info().project.use.baseURL });
  await again.goto(`track/#${orderId}/${key}`);
  await expect(again.locator('[data-testid="track-status"]')).toContainText('ඇසුරුම්');
  await expect(again.locator('[data-testid="nr-open"]')).toHaveCount(0);
  await again.close();
});

test('overseas orders pay the postage fee from the tracking link once packed', async ({ page, browser }) => {
  const orderId = await placeOrder(page);
  const link = (await page.locator(`a[href*="track/#${orderId}/"]`).first().getAttribute('href'))!;
  const key = link.split(`#${orderId}/`)[1];
  const base = { baseURL: test.info().project.use.baseURL };
  const now = Timestamp.now();
  // An overseas order, packed and waiting for its postage fee.
  await db.doc(`orders/${orderId}`).update({
    'address.districtId': 'overseas',
    'address.country': 'Australia',
    status: 'packed',
    statusHistory: FieldValue.arrayUnion({ status: 'packed', at: now }),
  });

  // Before a fee is set, the tracking link says the postage fee is coming, with nothing to pay yet.
  const customer = await browser.newPage(base);
  await customer.goto(`track/#${orderId}/${key}`);
  await expect(customer.locator('[data-testid="track-status"]')).toBeVisible();
  await expect(customer.locator('[data-testid="postage"]')).toHaveAttribute('data-postage-status', 'pending');
  await expect(customer.locator('[data-testid="postage-file"]')).toHaveCount(0);

  // The admin sets the fee; a WhatsApp message opens and the customer is emailed.
  await makeUser('admin@example.com', true);
  const admin = await browser.newPage(base);
  await adminLogin(admin);
  await admin.goto(`admin/#/orders/${orderId}`);
  await expect(admin.locator('[data-testid="admin-postage"]')).toHaveAttribute('data-postage-status', 'none');
  await admin.fill('[data-testid="postage-fee-input"]', '3,250');
  await Promise.all([admin.context().waitForEvent('page'), admin.click('[data-testid="postage-set"]')]);
  await expect(admin.locator('[data-testid="admin-postage"]')).toHaveAttribute(
    'data-postage-status',
    'awaiting',
  );
  await expect(admin.locator('[data-testid="postage-wa-link"]')).toHaveAttribute('href', /wa\.me/);
  const mail = await waitFor(async () => {
    const m = await outbox((d) => d.meta?.orderId === orderId && d.meta?.event === 'postage_fee');
    return m.length ? m : null;
  });
  expect(JSON.stringify(mail[0])).toContain('3,250');
  expect(JSON.stringify(mail[0])).toContain('USD 10.73');
  await expect(admin.locator('[data-testid="admin-postage-fx"]')).toContainText('AUD 16.25');
  // Posting before the fee is paid shows a warning.
  await admin.click('[data-action-to="dispatched"]');
  await expect(admin.locator('[data-testid="postage-unpaid-warning"]')).toBeVisible();
  await admin.reload();

  // The customer sees the fee and the bank account, and uploads the postage slip.
  await customer.reload();
  await expect(customer.locator('[data-testid="postage"]')).toHaveAttribute(
    'data-postage-status',
    'awaiting',
  );
  await expect(customer.locator('[data-testid="postage-fee"]')).toContainText('3,250');
  // Also in US dollars and the customer's own currency (emulator rates: 1 LKR = 0.0033 USD, 0.005 AUD).
  await expect(customer.locator('[data-testid="postage-fx"]')).toHaveText('≈ USD 10.73 · ≈ AUD 16.25');
  await expect(customer.locator('#postage-bank-h')).toBeVisible();
  await customer
    .locator('[data-testid="postage-file"]')
    .setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') });
  await expect(customer.locator('[data-testid="postage-error"]')).toBeVisible();
  await customer
    .locator('[data-testid="postage-file"]')
    .setInputFiles({ name: 'postage.jpg', mimeType: 'image/jpeg', buffer: await jpg(200, 300) });
  await expect(customer.locator('[data-testid="postage-submitted"]')).toBeVisible();
  const team = await waitFor(async () => {
    const m = await outbox((d) => d.meta?.orderId === orderId && d.meta?.event === 'postage_slip');
    return m.length ? m : null;
  });
  expect(team.length).toBeGreaterThan(0);

  // The admin checks the slip and confirms it.
  await expect(admin.locator('[data-testid="admin-postage"]')).toHaveAttribute(
    'data-postage-status',
    'submitted',
  );
  await admin.click('[data-testid="postage-view-slip"]');
  await expect(admin.locator('[data-testid="postage-slip-image"]')).toBeVisible();
  await admin.click('[data-testid="postage-confirm"]');
  await expect(admin.locator('[data-testid="admin-postage"]')).toHaveAttribute('data-postage-status', 'paid');
  await admin.click('[data-action-to="dispatched"]');
  await expect(admin.locator('[data-testid="postage-unpaid-warning"]')).toHaveCount(0);
  await admin.close();

  await customer.reload();
  await expect(customer.locator('[data-testid="postage"]')).toHaveAttribute('data-postage-status', 'paid');
  // A fee set before the other currencies were added gets them when the link is opened.
  await db
    .doc(`orders/${orderId}`)
    .update({ 'postage.fx': FieldValue.delete(), 'postage.status': 'awaiting' });
  await customer.reload();
  await expect(customer.locator('[data-testid="postage-fx"]')).toHaveText('≈ USD 10.73 · ≈ AUD 16.25');
  expect((await db.doc(`orders/${orderId}`).get()).get('postage.fx.usd')).toBe(10.73);
  await db.doc(`orders/${orderId}`).update({ 'postage.status': 'paid' });
  await customer.reload();
  await expect(customer.locator('[data-testid="postage"]')).toHaveAttribute('data-postage-status', 'paid');
  await expect(customer.locator('[data-testid="postage-file"]')).toHaveCount(0);
  await customer.close();
});

test('the FedEx calculator prices overseas postage in US dollars, rupees and the local currency', async ({
  page,
  browser,
}) => {
  const orderId = await placeOrder(page);
  const link = (await page.locator(`a[href*="track/#${orderId}/"]`).first().getAttribute('href'))!;
  const key = link.split(`#${orderId}/`)[1];
  const base = { baseURL: test.info().project.use.baseURL };
  await db.doc(`orders/${orderId}`).update({
    'address.districtId': 'overseas',
    'address.country': 'New Zealand',
    status: 'packed',
    statusHistory: FieldValue.arrayUnion({ status: 'packed', at: Timestamp.now() }),
  });
  await makeUser('admin@example.com', true);
  const admin = await browser.newPage(base);
  await adminLogin(admin);
  await admin.goto(`admin/#/orders/${orderId}`);
  // New Zealand is FedEx zone C; a 1.4 kg Pak is charged as 1.5 kg: USD 43.73 (rate card).
  await expect(admin.locator('[data-testid="postage-calc"]')).toContainText('C');
  await admin.fill('[data-testid="postage-fuel-input"]', '0');
  await admin.fill('[data-testid="postage-weight-input"]', '1.4');
  await expect(admin.locator('[data-testid="postage-quote"]')).toContainText('USD 43.73');
  await expect(admin.locator('[data-testid="postage-usd-input"]')).toHaveValue('43.73');
  // Emulator rates: 1 LKR = 0.0033 USD, 0.0057 NZD.
  await expect(admin.locator('[data-testid="postage-fee-input"]')).toHaveValue('13252');
  await expect(admin.locator('label[for="postage-local"]')).toHaveText('NZD');
  await expect(admin.locator('[data-testid="postage-local-input"]')).toHaveValue('75.53');
  await Promise.all([admin.context().waitForEvent('page'), admin.click('[data-testid="postage-set"]')]);
  await expect(admin.locator('[data-testid="admin-postage-fx"]')).toContainText('≈ NZD 75.53');
  await expect(admin.locator('[data-testid="admin-postage-fx"]')).toContainText('FedEx C · 1.5 kg Pak');
  await expect(admin.locator('[data-testid="postage-wa-link"]')).toHaveAttribute(
    'href',
    /USD%2043\.73%20\(Rs\.%2013%2C252/,
  );
  const saved = (await db.doc(`orders/${orderId}`).get()).get('postage');
  expect(saved.feeLKR).toBe(13252);
  expect(saved.fx).toMatchObject({ usd: 43.73, usdExact: true, localExact: false });
  await admin.close();

  const customer = await browser.newPage(base);
  await customer.goto(`track/#${orderId}/${key}`);
  await expect(customer.locator('[data-testid="postage-usd"]')).toHaveText('USD 43.73');
  await expect(customer.locator('[data-testid="postage-fee"]')).toContainText('Rs. 13,252');
  await expect(customer.locator('[data-testid="postage-local"]')).toHaveText('≈ NZD 75.53');
  await customer.close();
});

test('local orders have no postage fee', async ({ page, browser }) => {
  const orderId = await placeOrder(page);
  await db.doc(`orders/${orderId}`).update({ status: 'packed' });
  await makeUser('admin@example.com', true);
  const admin = await browser.newPage({ baseURL: test.info().project.use.baseURL });
  await adminLogin(admin);
  await admin.goto(`admin/#/orders/${orderId}`);
  await expect(admin.locator('[data-testid="detail-status"]')).toBeVisible();
  await expect(admin.locator('[data-testid="admin-postage"]')).toHaveCount(0);
  const link = (await page.locator(`a[href*="track/#${orderId}/"]`).first().getAttribute('href'))!;
  await page.goto(`track/#${orderId}/${link.split(`#${orderId}/`)[1]}`);
  await expect(page.locator('[data-testid="track-status"]')).toBeVisible();
  await expect(page.locator('[data-testid="postage"]')).toHaveCount(0);
  await admin.close();
});
