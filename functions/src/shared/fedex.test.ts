import { describe, expect, it } from 'vitest';
import { countryCode } from './currency.js';
import { fedexQuote, fedexZone } from './fedex.js';

describe('FedEx postage', () => {
  it('finds the zone from the order country', () => {
    expect(fedexZone(countryCode('New Zealand'))).toBe('C');
    expect(fedexZone(countryCode('United Kingdom'))).toBe('F');
    expect(fedexZone(countryCode('United States'))).toBe('E');
    expect(fedexZone(countryCode('India'))).toBe('L');
    expect(fedexZone(countryCode('Czechia'))).toBeNull();
  });

  it('prices a parcel by weight, rounding up to the half kilo', () => {
    // New Zealand, 1.5 kg Pak: USD 43.73 (as on the rate card).
    expect(fedexQuote('C', 1.5, true)).toEqual({
      zone: 'C',
      chargedKg: 1.5,
      pak: true,
      baseUSD: 43.73,
      usd: 43.73,
    });
    expect(fedexQuote('C', 1.2, true)?.usd).toBe(43.73);
    expect(fedexQuote('C', 1.5, false)?.usd).toBe(46.97);
    // A Pak only goes up to 2.5 kg.
    expect(fedexQuote('C', 3, true)).toMatchObject({ pak: false, usd: 65.14 });
    expect(fedexQuote('F', 19.5, false)?.usd).toBe(170.87);
    // 20 kg and over: per kilo.
    expect(fedexQuote('C', 25.2, false)).toMatchObject({ chargedKg: 26, usd: 335.66 });
    // Fuel surcharge on top.
    expect(fedexQuote('C', 1.5, true, 10)?.usd).toBe(48.1);
    expect(fedexQuote('C', 0, true)).toBeNull();
  });
});
