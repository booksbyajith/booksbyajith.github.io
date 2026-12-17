import { formatLKR } from './pricing.js';

/** Each overseas country's currency (ISO 3166 code → ISO 4217 code). */
const CURRENCY: Record<string, string> = {
  AE: 'AED',
  AF: 'AFN',
  AL: 'ALL',
  AM: 'AMD',
  AO: 'AOA',
  AR: 'ARS',
  AT: 'EUR',
  AU: 'AUD',
  AZ: 'AZN',
  BA: 'BAM',
  BB: 'BBD',
  BD: 'BDT',
  BE: 'EUR',
  BG: 'EUR',
  BH: 'BHD',
  BJ: 'XOF',
  BN: 'BND',
  BO: 'BOB',
  BR: 'BRL',
  BS: 'BSD',
  BT: 'BTN',
  BW: 'BWP',
  BY: 'BYN',
  BZ: 'BZD',
  CA: 'CAD',
  CD: 'CDF',
  CH: 'CHF',
  CI: 'XOF',
  CL: 'CLP',
  CM: 'XAF',
  CN: 'CNY',
  CO: 'COP',
  CR: 'CRC',
  CU: 'CUP',
  CY: 'EUR',
  CZ: 'CZK',
  DE: 'EUR',
  DJ: 'DJF',
  DK: 'DKK',
  DO: 'DOP',
  DZ: 'DZD',
  EC: 'USD',
  EE: 'EUR',
  EG: 'EGP',
  ER: 'ERN',
  ES: 'EUR',
  ET: 'ETB',
  FI: 'EUR',
  FJ: 'FJD',
  FR: 'EUR',
  GA: 'XAF',
  GB: 'GBP',
  GE: 'GEL',
  GH: 'GHS',
  GM: 'GMD',
  GN: 'GNF',
  GR: 'EUR',
  GT: 'GTQ',
  GY: 'GYD',
  HK: 'HKD',
  HN: 'HNL',
  HR: 'EUR',
  HT: 'HTG',
  HU: 'HUF',
  ID: 'IDR',
  IE: 'EUR',
  IL: 'ILS',
  IN: 'INR',
  IQ: 'IQD',
  IR: 'IRR',
  IS: 'ISK',
  IT: 'EUR',
  JM: 'JMD',
  JO: 'JOD',
  JP: 'JPY',
  KE: 'KES',
  KG: 'KGS',
  KH: 'KHR',
  KR: 'KRW',
  KW: 'KWD',
  KZ: 'KZT',
  LA: 'LAK',
  LB: 'LBP',
  LR: 'LRD',
  LS: 'LSL',
  LT: 'EUR',
  LU: 'EUR',
  LV: 'EUR',
  LY: 'LYD',
  MA: 'MAD',
  MD: 'MDL',
  ME: 'EUR',
  MG: 'MGA',
  MK: 'MKD',
  ML: 'XOF',
  MM: 'MMK',
  MN: 'MNT',
  MO: 'MOP',
  MR: 'MRU',
  MT: 'EUR',
  MU: 'MUR',
  MV: 'MVR',
  MW: 'MWK',
  MX: 'MXN',
  MY: 'MYR',
  MZ: 'MZN',
  NA: 'NAD',
  NE: 'XOF',
  NG: 'NGN',
  NI: 'NIO',
  NL: 'EUR',
  NO: 'NOK',
  NP: 'NPR',
  NZ: 'NZD',
  OM: 'OMR',
  PA: 'PAB',
  PE: 'PEN',
  PG: 'PGK',
  PH: 'PHP',
  PK: 'PKR',
  PL: 'PLN',
  PR: 'USD',
  PS: 'ILS',
  PT: 'EUR',
  PY: 'PYG',
  QA: 'QAR',
  RO: 'RON',
  RS: 'RSD',
  RU: 'RUB',
  RW: 'RWF',
  SA: 'SAR',
  SC: 'SCR',
  SD: 'SDG',
  SE: 'SEK',
  SG: 'SGD',
  SI: 'EUR',
  SK: 'EUR',
  SL: 'SLE',
  SN: 'XOF',
  SO: 'SOS',
  SR: 'SRD',
  SS: 'SSP',
  SV: 'USD',
  SY: 'SYP',
  SZ: 'SZL',
  TD: 'XAF',
  TG: 'XOF',
  TH: 'THB',
  TJ: 'TJS',
  TL: 'USD',
  TM: 'TMT',
  TN: 'TND',
  TO: 'TOP',
  TR: 'TRY',
  TT: 'TTD',
  TW: 'TWD',
  TZ: 'TZS',
  UA: 'UAH',
  UG: 'UGX',
  US: 'USD',
  UY: 'UYU',
  UZ: 'UZS',
  VE: 'VES',
  VN: 'VND',
  YE: 'YER',
  ZA: 'ZAR',
  ZM: 'ZMW',
  ZW: 'USD',
};

let byName: Map<string, string> | null = null;

/** The currency of a country given by its English name (as the order form stores it), if known. */
export function currencyForCountry(country: string | null | undefined): string | null {
  if (!country) return null;
  if (!byName) {
    const names = new Intl.DisplayNames(['en'], { type: 'region' });
    byName = new Map(Object.keys(CURRENCY).map((c) => [(names.of(c) ?? c).toLowerCase(), c]));
  }
  const code = byName.get(country.trim().toLowerCase());
  return code ? (CURRENCY[code] ?? null) : null;
}

/** The postage fee in US dollars and in the customer's own currency, worked out when the fee was set. */
export interface PostageFx {
  usd: number | null;
  /** Null when the country's currency is US dollars or unknown. */
  local: { currency: string; amount: number } | null;
  /** Typed in by the team (shown as is), rather than worked out at the day's rate (shown with ≈). */
  exact?: boolean;
}

/** "USD 10.80", "NZD 18.20", "JPY 1,620". */
export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'code' })
      .format(amount)
      .replace(/\u00a0/g, ' ');
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

/** "≈ USD 10.80 · ≈ NZD 18.20", or '' when there are no rates. */
export function fxText(fx: PostageFx | null | undefined): string {
  if (!fx) return '';
  const about = fx.exact ? '' : '≈ ';
  const parts: string[] = [];
  if (fx.usd !== null) parts.push(`${about}${formatMoney(fx.usd, 'USD')}`);
  if (fx.local) parts.push(`${about}${formatMoney(fx.local.amount, fx.local.currency)}`);
  return parts.join(' · ');
}

/** "Rs. 3,250 (≈ USD 10.80 · ≈ NZD 18.20)", or just "Rs. 3,250" without rates. */
export function feeText(feeLKR: number, fx: PostageFx | null | undefined): string {
  const extra = fxText(fx);
  return extra ? `${formatLKR(feeLKR)} (${extra})` : formatLKR(feeLKR);
}

/** Converts a rupee amount with "1 LKR = x" rates (as exchange-rate services give them). */
export function convertFee(
  feeLKR: number,
  rates: Record<string, number>,
  country: string | null | undefined,
): PostageFx | null {
  const round = (n: number) => Math.round(n * 100) / 100;
  const usd = rates.USD ? round(feeLKR * rates.USD) : null;
  const cur = currencyForCountry(country);
  const local =
    cur && cur !== 'USD' && rates[cur] ? { currency: cur, amount: round(feeLKR * rates[cur]) } : null;
  return usd === null && !local ? null : { usd, local };
}
