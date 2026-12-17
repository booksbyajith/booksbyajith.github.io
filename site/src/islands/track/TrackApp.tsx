import type { Lang } from '@shared/constants';
import { ORDER_ID_REGEX } from '@shared/constants';
import { formatLKR } from '@shared/pricing';
import type { OrderStatus, PublicConfig } from '@shared/types';
import { useEffect, useState } from 'preact/hooks';
import { formatDate } from '../../i18n/index';
import type { I18nKey } from '../../i18n/si';
import { call, callError } from '../../lib/firebase';
import { prepareSlip } from '../../lib/imageCompress';
import { myOrders, removeMyOrder, type MyOrder } from '../../lib/myOrders';
import { fetchPublicConfig } from '../../lib/publicData';
import { blobToBase64 } from '../../lib/slipStore';
import { BankDetails } from '../shared/BankDetails';
import { Field, describedBy } from '../shared/Field';
import { makeT, type MiniDict } from '../shared/i18n';
import { useHydrated } from '../shared/useHydrated';

interface TrackResult {
  orderId: string;
  status: OrderStatus;
  timeline: { status: OrderStatus; at: number }[];
  courier: string | null;
  trackingNo: string | null;
  trackingUrl: string | null;
  canReportNotReceived?: boolean;
  notReceivedAt?: number | null;
  /** Overseas orders only, on a private tracking link, once we've set the postage fee. */
  postage?: {
    feeLKR: number | null;
    status: 'pending' | 'awaiting' | 'submitted' | 'paid';
    canUpload: boolean;
    paymentRef: string;
    fx: string;
    fxExact?: boolean;
    usd?: string | null;
    local?: string;
    country: string | null;
  } | null;
}

interface Props {
  lang: Lang;
  dict: MiniDict;
  bankLogo?: string;
}

const FLOW: OrderStatus[] = [
  'pending_verification',
  'acknowledged',
  'payment_verified',
  'packed',
  'dispatched',
  'delivered',
];

/** "Haven't received your book?": only on a private tracking link, once the book has been posted. */
function NotReceived({
  t,
  lang,
  orderId,
  trackKey,
  reportedAt,
}: {
  t: ReturnType<typeof makeT>;
  lang: Lang;
  orderId: string;
  trackKey: string;
  reportedAt: number | null;
}) {
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<I18nKey | null>(null);
  const [sent, setSent] = useState(false);
  if (sent)
    return (
      <p class="card mt-4 p-4" role="status" data-testid="nr-sent">
        {t('track.nr.sent')}
      </p>
    );
  if (reportedAt)
    return (
      <p class="card mt-4 p-4" data-testid="nr-reported">
        {t('track.nr.reported', { date: formatDate(lang, reportedAt) })}
      </p>
    );
  const send = async (e: Event) => {
    e.preventDefault();
    if (comment.trim().length < 3) return setMsg('track.nr.short');
    setBusy(true);
    setMsg(null);
    try {
      await call('reportNotReceived', { orderId, key: trackKey, comment: comment.trim() });
      setSent(true);
    } catch {
      setMsg('track.nr.error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div class="card mt-4 p-4" data-testid="not-received">
      {!open ? (
        <button type="button" class="btn-secondary" onClick={() => setOpen(true)} data-testid="nr-open">
          {t('track.nr.ask')}
        </button>
      ) : (
        <form onSubmit={send} noValidate>
          <h2 class="font-sans text-lg font-semibold">{t('track.nr.ask')}</h2>
          <p class="mt-1 text-ink-soft">{t('track.nr.help')}</p>
          <label class="field-label mt-3" for="nr-comment">
            {t('track.nr.label')}
          </label>
          <textarea
            id="nr-comment"
            class="field-input min-h-24"
            maxLength={1000}
            value={comment}
            onInput={(e) => setComment((e.currentTarget as HTMLTextAreaElement).value)}
          />
          <button class="btn-primary mt-3" type="submit" disabled={busy} data-testid="nr-send">
            {busy ? '…' : t('track.nr.send')}
          </button>
          {msg && (
            <p class="field-error" role="alert">
              {t(msg)}
            </p>
          )}
        </form>
      )}
    </div>
  );
}

/** Overseas orders: the postage fee, where to pay it and a place to upload the slip. */
function Postage({
  t,
  orderId,
  trackKey,
  postage,
  bankLogo,
  onUploaded,
}: {
  t: ReturnType<typeof makeT>;
  orderId: string;
  trackKey: string;
  postage: NonNullable<TrackResult['postage']>;
  bankLogo?: string;
  onUploaded: () => void;
}) {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<I18nKey | null>(null);
  const [replacing, setReplacing] = useState(false);
  const needsBank = postage.status === 'awaiting' && postage.canUpload;
  useEffect(() => {
    if (needsBank) void fetchPublicConfig().then(setConfig);
  }, [needsBank]);

  // Packed, but the team hasn't worked out the postage to the customer's country yet.
  if (postage.status === 'pending' || postage.feeLKR === null)
    return (
      <div class="card mt-4 p-4" data-testid="postage" data-postage-status="pending">
        <h2 class="font-sans text-lg font-semibold">{t('track.postage.title')}</h2>
        <p class="mt-2">{t('track.postage.pending')}</p>
      </div>
    );
  const fee = postage.feeLKR;
  if (postage.status === 'paid')
    return (
      <p class="card mt-4 p-4 font-semibold text-success" data-testid="postage" data-postage-status="paid">
        ✓{' '}
        {t('track.postage.paid', {
          fee: postage.usd ? `${postage.usd} (${formatLKR(fee)})` : formatLKR(fee),
        })}
      </p>
    );
  if (!postage.canUpload) return null;

  const upload = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setMsg(null);
    setBusy(true);
    try {
      const r = await prepareSlip(file);
      if (!r.ok) {
        setMsg(r.reason === 'type' ? 'order.slip.wrongType' : 'order.slip.tooLarge');
        return;
      }
      await call('submitPostageSlip', {
        orderId,
        key: trackKey,
        slip: { fileName: file.name, contentType: r.type, dataBase64: await blobToBase64(r.file) },
      });
      setReplacing(false);
      onUploaded();
    } catch {
      setMsg('track.postage.error');
    } finally {
      setBusy(false);
    }
  };

  const uploader = (
    <div class="mt-4">
      <label class="btn-primary cursor-pointer" aria-disabled={busy}>
        {busy ? t('track.postage.uploading') : `⬆ ${t('track.postage.upload')}`}
        <input
          type="file"
          class="sr-only"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          disabled={busy}
          onChange={upload}
          data-testid="postage-file"
        />
      </label>
      <p class="mt-1 text-sm text-ink-soft">{t('order.slip.hint')}</p>
      {msg && (
        <p class="field-error" role="alert" data-testid="postage-error">
          {t(msg)}
        </p>
      )}
    </div>
  );

  return (
    <div class="card mt-4 p-4" data-testid="postage" data-postage-status={postage.status}>
      <h2 class="font-sans text-lg font-semibold">{t('track.postage.title')}</h2>
      {postage.status === 'submitted' ? (
        <>
          <p class="mt-2" role="status" data-testid="postage-submitted">
            ✓ {t('track.postage.submitted')}
          </p>
          {replacing ? (
            uploader
          ) : (
            <button type="button" class="btn-quiet mt-2 text-sm" onClick={() => setReplacing(true)}>
              {t('track.postage.replace')}
            </button>
          )}
        </>
      ) : (
        <>
          {postage.usd ? (
            <>
              <p class="mt-2">{t('track.postage.awaitingUsd', { usd: postage.usd, fee: formatLKR(fee) })}</p>
              <p class="mt-2 text-2xl font-bold" data-testid="postage-usd">
                {postage.usd}
              </p>
              <p class="text-lg font-semibold" data-testid="postage-fee">
                = {formatLKR(fee)}
              </p>
              {postage.local && (
                <p class="text-lg" data-testid="postage-local">
                  {postage.local}
                </p>
              )}
              <p class="mt-1 text-sm text-ink-soft">
                {t('track.postage.usdNote', { country: postage.country ?? '' })}
              </p>
            </>
          ) : (
            <>
              <p class="mt-2">{t('track.postage.awaiting', { fee: formatLKR(fee) })}</p>
              <p class="mt-2 text-2xl font-bold" data-testid="postage-fee">
                {formatLKR(fee)}
              </p>
              {postage.fx && (
                <>
                  <p class="text-lg font-semibold" data-testid="postage-fx">
                    {postage.fx}
                  </p>
                  <p class="mt-1 text-sm text-ink-soft">
                    {t(postage.fxExact ? 'track.postage.fxExactNote' : 'track.postage.fxNote', {
                      country: postage.country ?? '',
                    })}
                  </p>
                </>
              )}
            </>
          )}
          {config && (
            <div class="mt-3">
              <BankDetails
                bank={config.bank}
                reference={postage.paymentRef}
                amountLKR={fee}
                t={t}
                bankLogo={bankLogo}
                id="postage-bank"
              />
            </div>
          )}
          {uploader}
        </>
      )}
    </div>
  );
}

function TrackLoading({ label }: { label: string }) {
  return (
    <div class="card mt-6 flex items-center gap-3 p-5" role="status" data-testid="track-loading">
      <span class="track-spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export default function TrackApp({ lang, dict, bankLogo }: Props) {
  const t = makeT(dict);
  const [orderId, setOrderId] = useState('');
  const [last4, setLast4] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<I18nKey | null>(null);
  const [result, setResult] = useState<TrackResult | null>(null);
  const [usedKey, setUsedKey] = useState<string | null>(null);
  // Opened from a link we sent (it carries the order's private key): no form to fill in.
  const [direct, setDirect] = useState(
    () => typeof location !== 'undefined' && /\/[0-9a-f]{32}$/i.test(decodeURIComponent(location.hash)),
  );
  useEffect(() => {
    if (direct) document.documentElement.dataset.trackDirect = 'true';
    else delete document.documentElement.dataset.trackDirect;
  }, [direct]);
  // The page's own placeholder spinner (shown before this island loads) hides once we take over.
  useEffect(() => {
    document.documentElement.dataset.trackReady = 'true';
  }, []);
  const [mine, setMine] = useState<MyOrder[]>([]);
  const hydrated = useHydrated();

  /** Look up by phone digits, or by the private key from a tracking link. */
  const lookup = async (id: string, digits: string, key?: string, quiet = false) => {
    const oid = id.trim().toUpperCase();
    if (!ORDER_ID_REGEX.test(oid) || (!key && !/^\d{4}$/.test(digits.trim()))) {
      setError('track.notFound');
      return;
    }
    setBusy(!quiet);
    setError(null);
    if (!quiet) setResult(null);
    setUsedKey(key ?? null);
    try {
      setResult(
        await call<unknown, TrackResult>(
          'trackOrder',
          key ? { orderId: oid, key } : { orderId: oid, phoneLast4: digits.trim() },
        ),
      );
    } catch (e) {
      const ce = callError(e);
      setDirect(false);
      setError(
        ce.code === 'LOCKED' || ce.status === 'resource-exhausted' ? 'track.locked' : 'track.notFound',
      );
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const list = myOrders();
    setMine(list);
    // "#AJ-2611-8FV7" or, from a link we sent, "#AJ-2611-8FV7/<private key>".
    const [rawId, rawKey] = decodeURIComponent(location.hash.slice(1)).split('/');
    const id = (rawId ?? '').toUpperCase();
    const key = /^[0-9a-f]{32}$/.test(rawKey ?? '') ? rawKey : undefined;
    if (ORDER_ID_REGEX.test(id)) {
      setOrderId(id);
      const known = list.find((o) => o.orderId === id);
      if (known) setLast4(known.phoneLast4);
      if (key) void lookup(id, '', key);
      else if (known?.trackKey) void lookup(id, '', known.trackKey);
      else if (known) void lookup(id, known.phoneLast4);
    }
  }, []);

  const pick = (o: MyOrder) => {
    setOrderId(o.orderId);
    setLast4(o.phoneLast4);
    history.replaceState(null, '', `#${o.orderId}`);
    void lookup(o.orderId, o.phoneLast4, o.trackKey);
  };

  const reached = (s: OrderStatus) => result?.timeline.find((x) => x.status === s);
  const offFlow = result && (result.status === 'rejected' || result.status === 'cancelled');

  return (
    <div class="grid gap-8 lg:grid-cols-[1fr_320px]">
      <div>
        {direct ? (
          <p>
            <button
              type="button"
              class="btn-quiet min-h-9 px-2 py-0 text-sm"
              data-testid="track-another"
              onClick={() => {
                setDirect(false);
                history.replaceState(null, '', location.pathname);
              }}
            >
              {t('track.another')}
            </button>
          </p>
        ) : (
          <form
            class="card p-4"
            noValidate
            method="post"
            data-hydrated={hydrated ? 'true' : 'false'}
            onSubmit={(e) => {
              e.preventDefault();
              void lookup(orderId, last4);
            }}
          >
            <div class="grid gap-x-4 sm:grid-cols-2">
              <Field id="t-order" label={t('track.orderId')}>
                <input
                  id="t-order"
                  class="field-input font-mono uppercase"
                  value={orderId}
                  onInput={(e) => setOrderId((e.currentTarget as HTMLInputElement).value)}
                  placeholder="AJ-0000-XXXX"
                  autocomplete="off"
                  autocapitalize="characters"
                  maxLength={12}
                />
              </Field>
              <Field id="t-last4" label={t('track.last4')}>
                <input
                  id="t-last4"
                  class="field-input"
                  value={last4}
                  onInput={(e) =>
                    setLast4((e.currentTarget as HTMLInputElement).value.replace(/\D/g, '').slice(0, 4))
                  }
                  inputMode="numeric"
                  maxLength={4}
                  autocomplete="off"
                  aria-describedby={describedBy('t-last4', undefined, null)}
                />
              </Field>
            </div>
            <button class="btn-primary" type="submit" disabled={!hydrated || busy} data-track-submit>
              {busy ? '…' : t('track.submit')}
            </button>
            {error && (
              <p class="field-error" role="alert" data-testid="track-error">
                {t(error)}
              </p>
            )}
          </form>
        )}

        {(busy || (direct && !result && !error)) && <TrackLoading label={t('track.loading')} />}

        {result && (
          <section class="card mt-6 p-5" aria-labelledby="tl-h" data-testid="track-result">
            <p class="font-mono text-xl font-bold">{result.orderId}</p>
            <p class="mt-1 text-lg">
              <span class="badge bg-maroon text-white" data-testid="track-status">
                {t(`status.${result.status}` as I18nKey)}
              </span>
            </p>
            <p class="mt-2 text-ink-soft">{t(`status.desc.${result.status}` as I18nKey)}</p>
            <h2 id="tl-h" class="mt-5 font-sans text-lg font-semibold">
              {t('track.timeline')}
            </h2>
            <ol class="mt-3 space-y-3 border-l-2 border-line pl-5">
              {(offFlow ? result.timeline.map((x) => x.status) : FLOW).map((s) => {
                const hit = reached(s);
                return (
                  <li
                    class={`relative ${hit ? '' : 'text-ink-soft'}`}
                    data-step-status={s}
                    data-reached={hit ? 'true' : 'false'}
                  >
                    <span
                      class={`absolute top-2 -left-[27px] h-3 w-3 rounded-full ${hit ? 'bg-maroon' : 'border-2 border-line bg-paper'}`}
                      aria-hidden="true"
                    />
                    <span class="font-semibold">{t(`status.${s}` as I18nKey)}</span>
                    {hit && (
                      <span class="ml-2 text-sm">
                        {formatDate(lang, hit.at, { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
            {result.courier && (
              <dl class="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <dt class="font-semibold">{t('track.courier')}</dt>
                <dd data-testid="track-courier">{result.courier}</dd>
                {result.trackingNo && (
                  <>
                    <dt class="font-semibold">{t('track.trackingNo')}</dt>
                    <dd class="font-mono" data-testid="track-number">
                      {result.trackingNo}
                    </dd>
                  </>
                )}
              </dl>
            )}
            {result.trackingUrl && (
              <p class="mt-3">
                <a href={result.trackingUrl} target="_blank" rel="noopener">
                  {t('track.courierLink')} ↗
                </a>
              </p>
            )}
          </section>
        )}
        {result?.postage && usedKey && (
          <Postage
            t={t}
            orderId={result.orderId}
            trackKey={usedKey}
            postage={result.postage}
            bankLogo={bankLogo}
            onUploaded={() => void lookup(result.orderId, '', usedKey, true)}
          />
        )}
        {result?.canReportNotReceived && usedKey && (
          <NotReceived
            t={t}
            lang={lang}
            orderId={result.orderId}
            trackKey={usedKey}
            reportedAt={result.notReceivedAt ?? null}
          />
        )}
      </div>
      <aside class={direct && mine.length === 0 ? 'hidden' : ''}>
        <h2 class="font-sans text-lg font-semibold">{t('track.myOrders')}</h2>
        {mine.length === 0 ? (
          <p class="mt-2 text-ink-soft">{t('track.myOrders.none')}</p>
        ) : (
          <ul class="mt-2 space-y-2" data-testid="my-orders">
            {mine.map((o) => (
              <li class="card p-3">
                <p class="font-mono font-semibold">{o.orderId}</p>
                <p class="text-sm text-ink-soft">
                  {formatDate(lang, o.createdAt)} · {formatLKR(o.totalLKR)}
                </p>
                <p class="text-sm">{o.titles.join(', ')}</p>
                <div class="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    class="btn-secondary min-h-9 px-3 py-0"
                    onClick={() => pick(o)}
                    data-my-track={o.orderId}
                  >
                    {t('track.myOrders.track')}
                  </button>
                  <button
                    type="button"
                    class="btn-quiet min-h-9 px-3 py-0 text-sm"
                    onClick={() => {
                      // Ask first: once removed, the order (and its saved receipt) is gone from this device.
                      if (!window.confirm(t('track.myOrders.removeConfirm', { orderId: o.orderId }))) return;
                      removeMyOrder(o.orderId);
                      setMine(myOrders());
                    }}
                    data-my-remove={o.orderId}
                  >
                    {t('track.myOrders.remove')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
