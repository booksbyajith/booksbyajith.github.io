import { describe, expect, it } from 'vitest';
import { convertFee, currencyForCountry, feeText, formatMoney } from './currency.js';

describe('postage currency', () => {
  it('finds the currency of a country named on the order form', () => {
    expect(currencyForCountry('New Zealand')).toBe('NZD');
    expect(currencyForCountry('united kingdom')).toBe('GBP');
    expect(currencyForCountry('Germany')).toBe('EUR');
    expect(currencyForCountry('Atlantis')).toBeNull();
    expect(currencyForCountry('')).toBeNull();
  });

  it('converts the rupee fee to US dollars and the local currency', () => {
    const rates = { USD: 0.0033, NZD: 0.0057, JPY: 0.5 };
    expect(convertFee(3250, rates, 'New Zealand')).toEqual({
      usd: 10.73,
      local: { currency: 'NZD', amount: 18.53 },
    });
    // US customers only see dollars once.
    expect(convertFee(3250, rates, 'United States')).toEqual({ usd: 10.73, local: null });
    expect(convertFee(3250, {}, 'New Zealand')).toBeNull();
  });

  it('writes the fee with the converted amounts', () => {
    expect(formatMoney(10.73, 'USD')).toBe('USD 10.73');
    expect(formatMoney(1625, 'JPY')).toBe('JPY 1,625');
    expect(feeText(3250, { usd: 10.73, local: { currency: 'NZD', amount: 18.53 } })).toBe(
      'Rs. 3,250 (≈ USD 10.73 · ≈ NZD 18.53)',
    );
    expect(feeText(3250, null)).toBe('Rs. 3,250');
    // Amounts typed in by the team are shown exactly.
    expect(feeText(14816, { usd: 50, local: { currency: 'NZD', amount: 85 }, exact: true })).toBe(
      'Rs. 14,816 (USD 50.00 · NZD 85.00)',
    );
  });
});
