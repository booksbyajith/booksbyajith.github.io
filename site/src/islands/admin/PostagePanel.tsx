import {
  countryCode,
  currencyForCountry,
  fxText,
  localText,
  usdText,
  usdToLkr,
  usdToLocal,
} from '@shared/currency';
import { fedexQuote, fedexZone } from '@shared/fedex';
import { formatLKR } from '@shared/pricing';
import type { OrderDoc } from '@shared/types';
import { useEffect, useState } from 'preact/hooks';
import { call, callError } from '../../lib/firebase';
import { ms, type Ts } from './fb';
import type { I18nKey } from '../../i18n/si';
import { Section, fmtDate, useAdmin, useT } from './ui';

type Action = 'set' | 'confirm' | 'reject';

/** Overseas orders: set the postage fee once packed, then check the customer's second slip. */
export function PostagePanel({ orderId, order }: { orderId: string; order: OrderDoc }) {
  const t = useT();
  const { lang } = useAdmin();
  const p = order.postage ?? null;
  const [fee, setFee] = useState(p ? String(p.feeLKR) : '');
  // Optional: the same fee in US dollars and the customer's own currency, shown to them as typed.
  const localCur = currencyForCountry(order.address.country);
  const showLocal = !!localCur && localCur !== 'USD';
  const usdSet = !!(p?.fx && (p.fx.exact || p.fx.usdExact) && p.fx.usd !== null);
  const [usd, setUsd] = useState(usdSet ? String(p!.fx!.usd) : '');
  const [local, setLocal] = useState(p?.fx?.local ? String(p.fx.local.amount) : '');
  // The local amount is sent only when typed in; otherwise the server works it out (shown with ≈).
  const [localTyped, setLocalTyped] = useState(!!(p?.fx?.exact || p?.fx?.localExact));

  // FedEx calculator: the packed parcel's weight gives the price in dollars for the country's zone.
  const zone = fedexZone(countryCode(order.address.country));
  const [weight, setWeight] = useState(p?.fx?.quote ? String(p.fx.quote.chargedKg) : '');
  const [pak, setPak] = useState(p?.fx?.quote ? p.fx.quote.pak : true);
  const [fuel, setFuel] = useState(() => {
    if (p?.fx?.quote) return String(p.fx.quote.fuelPct);
    try {
      return localStorage.getItem('postageFuelPct') ?? '0';
    } catch {
      return '0';
    }
  });
  const [rates, setRates] = useState<Record<string, number> | null>(null);
  const num = (v: string) => Number(v.replace(/[,\s]/g, ''));
  const quote = zone && num(weight) > 0 ? fedexQuote(zone, num(weight), pak, num(fuel) || 0) : null;
  const canSet = order.status === 'packed' && (!p || p.status === 'awaiting');
  useEffect(() => {
    if (!canSet) return;
    void call<Record<string, never>, { rates: Record<string, number> | null }>('getFxRates', {})
      .then((r) => setRates(r.rates))
      .catch(() => setRates(null));
  }, [canSet]);

  /** A new dollar price: fill in the rupees and the local currency at today's rate. */
  const applyUsd = (v: string) => {
    setUsd(v);
    const x = num(v);
    if (!(x > 0) || !rates) return;
    const lkr = usdToLkr(x, rates);
    if (lkr) setFee(String(lkr));
    if (!localTyped) {
      const l = usdToLocal(x, rates, order.address.country);
      setLocal(l ? String(l.amount) : '');
    }
  };
  useEffect(() => {
    if (quote && (!usdSet || weight)) applyUsd(String(quote.usd));
  }, [quote?.usd, rates]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [waUrl, setWaUrl] = useState<string | null>(null);
  const [slip, setSlip] = useState<{ url: string; type: string } | null>(null);

  const run = async (action: Action) => {
    const data: Record<string, string | number | object> = { orderId, action };
    if (action === 'set') {
      const n = Number(fee.replace(/[,\s]/g, ''));
      if (!Number.isInteger(n) || n < 1) return setErr(t('admin.postage.feeInvalid'));
      data.feeLKR = n;
      for (const [k, v] of [
        ['usd', usd],
        ['local', showLocal && localTyped ? local : ''],
      ] as const) {
        if (!v.trim()) continue;
        const x = Number(v.replace(/[,\s]/g, ''));
        if (!(x > 0)) return setErr(t('admin.postage.feeInvalid'));
        data[k] = x;
      }
      if (quote && data.usd === quote.usd) {
        data.quote = {
          zone: quote.zone,
          chargedKg: quote.chargedKg,
          pak: quote.pak,
          fuelPct: num(fuel) || 0,
        } as never;
        try {
          localStorage.setItem('postageFuelPct', fuel || '0');
        } catch {
          /* private mode */
        }
      }
    }
    if (action === 'confirm' && !window.confirm(t('admin.postage.confirmPaid'))) return;
    if (action === 'reject') {
      if (note.trim().length < 3) return setErr(t('admin.error.missing'));
      data.note = note.trim();
    }
    setErr(null);
    setWaUrl(null);
    // Open the WhatsApp tab synchronously (inside the click) so pop-up blockers allow it.
    const win = action === 'confirm' ? null : window.open('', '_blank');
    setBusy(true);
    try {
      const r = await call<typeof data, { waUrl: string | null }>('updatePostage', data);
      setWaUrl(r.waUrl);
      if (win && r.waUrl) win.location.href = r.waUrl;
      else win?.close();
      if (action === 'reject') {
        setNote('');
        setSlip(null);
      }
    } catch (e) {
      win?.close();
      const ce = callError(e);
      setErr(
        ce.code === 'INVALID_TRANSITION' || ce.code === 'POSTAGE_STATE'
          ? t('admin.error.transition')
          : `${ce.status} ${ce.code ?? ''}`,
      );
    } finally {
      setBusy(false);
    }
  };

  const viewSlip = async () => {
    setErr(null);
    const win = p?.slip?.contentType === 'application/pdf' ? window.open('', '_blank') : null;
    try {
      const r = await call<{ orderId: string; which: 'postage' }, { url: string; contentType: string }>(
        'getSlipUrl',
        { orderId, which: 'postage' },
      );
      let url = r.url;
      if (url.startsWith('data:')) {
        const bin = atob(url.slice(url.indexOf(',') + 1));
        url = URL.createObjectURL(
          new Blob([Uint8Array.from(bin, (c) => c.charCodeAt(0))], { type: r.contentType }),
        );
      }
      if (win) win.location.href = url;
      setSlip({ url, type: r.contentType });
    } catch (e) {
      win?.close();
      const ce = callError(e);
      setErr(`${t('admin.slipError')} (${[ce.status, ce.code].filter(Boolean).join(' · ')})`);
    }
  };

  if (!p && order.status !== 'packed') return null;

  return (
    <Section title={t('admin.postage.title')} id="postage">
      <div data-testid="admin-postage" data-postage-status={p?.status ?? 'none'}>
        {p && (
          <p class="mb-3">
            <span class="text-xl font-bold">
              {usdText(p.fx) ? `${usdText(p.fx)} · ${formatLKR(p.feeLKR)}` : formatLKR(p.feeLKR)}
            </span>{' '}
            <span class={`badge ml-2 ${p.status === 'paid' ? 'bg-success text-white' : 'bg-warn-bg'}`}>
              {t(`admin.postage.status.${p.status}` as I18nKey)}
            </span>
            {p.fx && (
              <span class="block text-sm text-ink-soft" data-testid="admin-postage-fx">
                {usdText(p.fx) ? localText(p.fx) : fxText(p.fx)}
                {p.fx.quote &&
                  ` · FedEx ${p.fx.quote.zone} · ${p.fx.quote.chargedKg} kg${p.fx.quote.pak ? ' Pak' : ''}${p.fx.quote.fuelPct ? ` +${p.fx.quote.fuelPct}%` : ''}`}
                {order.address.country ? ` (${order.address.country})` : ''}
              </span>
            )}
            {p.status === 'paid' && p.paidAt && (
              <span class="ml-2 text-sm text-ink-soft">{fmtDate(lang, ms(p.paidAt as Ts))}</span>
            )}
          </p>
        )}
        {!p && <p class="mb-3 text-ink-soft">{t('admin.postage.none')}</p>}

        {canSet && (
          <div class="space-y-3">
            <div class="rounded-lg bg-paper-dark p-3" data-testid="postage-calc">
              <p class="text-sm font-semibold">
                {t('admin.postage.calc')}
                {zone ? ` · ${t('admin.postage.zone', { zone })}` : ''}
              </p>
              {!zone ? (
                <p class="mt-1 text-sm text-ink-soft">{t('admin.postage.noZone')}</p>
              ) : (
                <div class="mt-2 flex flex-wrap items-end gap-2">
                  <div>
                    <label class="field-label text-sm" for="postage-weight">
                      {t('admin.postage.weight')}
                    </label>
                    <input
                      id="postage-weight"
                      class="field-input w-24"
                      inputMode="decimal"
                      value={weight}
                      onInput={(e) =>
                        setWeight((e.currentTarget as HTMLInputElement).value.replace(/[^\d.]/g, ''))
                      }
                      data-testid="postage-weight-input"
                    />
                  </div>
                  <div>
                    <label class="field-label text-sm" for="postage-fuel">
                      {t('admin.postage.fuel')}
                    </label>
                    <input
                      id="postage-fuel"
                      class="field-input w-20"
                      inputMode="decimal"
                      value={fuel}
                      onInput={(e) =>
                        setFuel((e.currentTarget as HTMLInputElement).value.replace(/[^\d.]/g, ''))
                      }
                      data-testid="postage-fuel-input"
                    />
                  </div>
                  <label class="mb-3 flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={pak}
                      onChange={(e) => setPak((e.currentTarget as HTMLInputElement).checked)}
                      data-testid="postage-pak"
                    />
                    {t('admin.postage.pak')}
                  </label>
                </div>
              )}
              {quote && (
                <p class="mt-1 text-sm" data-testid="postage-quote">
                  {t('admin.postage.quote', {
                    kg: quote.chargedKg,
                    kind: quote.pak ? 'Pak' : t('admin.postage.box'),
                    base: quote.baseUSD.toFixed(2),
                    usd: quote.usd.toFixed(2),
                  })}
                </p>
              )}
              {canSet && !rates && <p class="mt-1 text-xs text-ink-soft">{t('admin.postage.noRates')}</p>}
            </div>
            <div class="flex flex-wrap items-end gap-2">
              <div>
                <label class="field-label text-sm" for="postage-usd">
                  USD
                </label>
                <input
                  id="postage-usd"
                  class="field-input w-28"
                  inputMode="decimal"
                  value={usd}
                  onInput={(e) =>
                    applyUsd((e.currentTarget as HTMLInputElement).value.replace(/[^\d.,]/g, ''))
                  }
                  data-testid="postage-usd-input"
                />
              </div>
              <div>
                <label class="field-label text-sm" for="postage-fee">
                  {t('admin.postage.fee')}
                </label>
                <input
                  id="postage-fee"
                  class="field-input w-32"
                  inputMode="numeric"
                  value={fee}
                  onInput={(e) => setFee((e.currentTarget as HTMLInputElement).value.replace(/[^\d,]/g, ''))}
                  data-testid="postage-fee-input"
                />
              </div>
              {showLocal && (
                <div>
                  <label class="field-label text-sm" for="postage-local">
                    {localCur}
                  </label>
                  <input
                    id="postage-local"
                    class="field-input w-28"
                    inputMode="decimal"
                    value={local}
                    placeholder={t('admin.postage.optional')}
                    onInput={(e) => {
                      setLocalTyped(true);
                      setLocal((e.currentTarget as HTMLInputElement).value.replace(/[^\d.,]/g, ''));
                    }}
                    data-testid="postage-local-input"
                  />
                </div>
              )}
              <button
                type="button"
                class="btn-primary"
                onClick={() => run('set')}
                disabled={busy}
                data-testid="postage-set"
              >
                {p ? t('admin.postage.change') : t('admin.postage.set')}
              </button>
            </div>
          </div>
        )}

        {p?.status === 'submitted' && (
          <div class="space-y-3">
            {!slip && (
              <button type="button" class="btn-secondary" onClick={viewSlip} data-testid="postage-view-slip">
                {p.slip?.contentType === 'application/pdf'
                  ? t('admin.order.openPdf')
                  : t('admin.postage.viewSlip')}
              </button>
            )}
            {slip && slip.type.startsWith('image/') && (
              <img
                src={slip.url}
                alt={t('admin.postage.viewSlip')}
                class="max-h-[70vh] w-auto rounded border border-line"
                data-testid="postage-slip-image"
              />
            )}
            {slip && slip.type === 'application/pdf' && (
              <a href={slip.url} target="_blank" rel="noopener" class="btn-secondary">
                {t('admin.order.openPdf')} ↗
              </a>
            )}
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                class="btn-primary"
                onClick={() => run('confirm')}
                disabled={busy}
                data-testid="postage-confirm"
              >
                ✓ {t('admin.postage.markPaid')}
              </button>
            </div>
            <div>
              <label class="field-label text-sm" for="postage-note">
                {t('admin.postage.rejectNote')}
              </label>
              <textarea
                id="postage-note"
                class="field-input"
                rows={2}
                value={note}
                onInput={(e) => setNote((e.currentTarget as HTMLTextAreaElement).value)}
              />
              <button
                type="button"
                class="btn-secondary mt-2"
                onClick={() => run('reject')}
                disabled={busy}
                data-testid="postage-reject"
              >
                {t('admin.postage.reject')}
              </button>
            </div>
          </div>
        )}

        {err && (
          <p class="field-error" role="alert">
            {err}
          </p>
        )}
        {waUrl && (
          <p class="mt-3">
            <a class="btn-primary" href={waUrl} target="_blank" rel="noopener" data-testid="postage-wa-link">
              {t('admin.action.sendWhatsapp')} ↗
            </a>
          </p>
        )}
      </div>
    </Section>
  );
}
