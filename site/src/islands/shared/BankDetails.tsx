import { formatLKR } from '@shared/pricing';
import type { PublicConfig } from '@shared/types';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { I18nKey } from '../../i18n/si';

interface Props {
  bank: PublicConfig['bank'];
  reference: string;
  /** Shown as Rs. 4,500, copied as 4500. Null leaves the amount out. */
  amountLKR: number | null;
  t: (key: I18nKey, vars?: Record<string, string | number>) => string;
  /** Commercial Bank's logo, shown beside the bank name when the bank is Commercial Bank. */
  bankLogo?: string;
  title?: string;
  id?: string;
  testId?: string;
  children?: ComponentChildren;
}

/** The bank account to pay into, each value with a copy button (order page and postage payment). */
export function BankDetails({
  bank,
  reference,
  amountLKR,
  t,
  bankLogo,
  title,
  id = 'bank',
  testId,
  children,
}: Props) {
  const [copied, setCopied] = useState<string | null>(null);
  // Commercial Bank's logo replaces the written bank name (the copy button still copies the full name).
  const showBankLogo = !!bankLogo && /commercial\s+bank/i.test(bank.bankName);
  const copy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      /* ignore */
    }
  };
  return (
    <section class="card p-4" aria-labelledby={`${id}-h`} data-testid={testId}>
      <h3 id={`${id}-h`} class="flex items-center gap-3 font-sans text-lg font-semibold">
        <span
          class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-maroon text-white"
          aria-hidden="true"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M3 9.5L12 4l9 5.5"></path>
            <path d="M4.5 10v7M9 10v7M15 10v7M19.5 10v7"></path>
            <path d="M3 20h18"></path>
          </svg>
        </span>
        {title ?? t('order.payment.title')}
      </h3>
      <dl class="mt-3 space-y-3" data-testid={testId ? undefined : 'bank'}>
        {(
          [
            ['order.payment.bankName', bank.bankName],
            ['order.payment.branch', [bank.branch, bank.branchCode].filter(Boolean).join(' / ')],
            ['order.payment.accountName', bank.accountName],
            ['order.payment.accountNumber', bank.accountNumber],
            ['order.payment.reference', reference],
            // Shown as Rs. 4,500; copied as 4500 (bank apps reject commas).
            ...(amountLKR !== null
              ? [['order.payment.amount', formatLKR(amountLKR), String(amountLKR)]]
              : []),
          ] as [I18nKey, string, string?][]
        )
          .filter(([, v]) => v)
          .map(([k, v, copyAs]) => (
            <div>
              <dt class="text-sm text-ink-soft">{t(k)}</dt>
              <dd class="flex items-center justify-between gap-3 font-semibold">
                {k === 'order.payment.bankName' && showBankLogo ? (
                  <span class="flex min-w-0 flex-1 items-center justify-between gap-3">
                    <span class="min-w-0 break-words" data-bank-field={k}>
                      {/* "Commercial Bank of Ceylon PLC" reads as just "Commercial Bank" beside its logo */}
                      {v.replace(/\s+of\s+Ceylon\b.*$/i, '')}
                    </span>
                    <img src={bankLogo} alt="" class="h-6 w-auto shrink-0 sm:h-7" data-bank-logo />
                  </span>
                ) : (
                  <span class="min-w-0 break-words" data-bank-field={k}>
                    {v}
                  </span>
                )}
                <button
                  type="button"
                  class={`btn-quiet h-10 w-10 shrink-0 border border-line p-0 ${copied === k ? 'text-success' : ''}`}
                  onClick={() => copy(k, copyAs ?? v)}
                  aria-label={`${copied === k ? t('site.copied') : t('site.copy')}: ${t(k)}`}
                  title={copied === k ? t('site.copied') : t('site.copy')}
                >
                  {copied === k ? (
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2.4"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M5 12.5l4.5 4.5L19 7.5"></path>
                    </svg>
                  ) : (
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <rect x="9" y="9" width="11" height="11" rx="2"></rect>
                      <path d="M5 15V6a2 2 0 0 1 2-2h9"></path>
                    </svg>
                  )}
                </button>
              </dd>
            </div>
          ))}
      </dl>
      {children}
    </section>
  );
}
