/**
 * FedEx International Priority outbound rates from Sri Lanka (Advantis Express, valid from
 * 30 September 2024), in US dollars. Fuel surcharge and the destination's duties are extra.
 */
export type FedexZone = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'L' | 'M';
const ZONES: FedexZone[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M'];

/** Zone of each country (ISO code), from FedEx's country chart. */
const ZONE_OF: Record<string, FedexZone> = {};
for (const [zone, codes] of Object.entries({
  A: 'AE',
  B: 'HK MO TW TH',
  C: 'AS AU BN KH CN CK TL FJ PF GU ID JP LA MY MH FM MN MM NC NZ PW PG PH MP WS KR VU VN',
  D: 'BH BD BT CY EG IQ IL JO KW LB NP OM PK PS QA SY YE',
  E: 'CA US',
  F: 'GB',
  G: 'BE FR DE IE IT LI LU MC NL ES CH TR VA',
  H: 'AL AD AT BY BA BG HR DK EE FI GI GR HU IS LV LT MK MT MD NO PL PT RO RU RS SK SI SE UA',
  I: 'PA PY PE AF DZ AO AI AG AR AM AW AZ BS BB BZ BM BO BW BR VG CV KY CF TD CL CO CR CD DJ DM DO EC SV GQ ER ET GF GA GM GE GH GD GP GT GN GW GY HT HN CI JM KZ KE KG LS LR LY MG ML MQ MR MU MX ME MS MA NA NI NG RW SA SC SL LC VC SD SR SZ TZ TT TM TC UG UY UZ VE VI ZM ZW SO ZA KN',
  J: 'BJ BF BI CM CG MW MZ NE RE SN TG TN',
  K: 'MV',
  L: 'IN',
  M: 'SG',
}))
  for (const c of codes.split(' ')) ZONE_OF[c] = zone as FedexZone;

const row = (s: string) => s.split(' ').map(Number);
/** FedEx Pak (a padded envelope), 0.5 to 2.5 kg in half kilos, zones A–M. */
const PAK = [
  '22.50 22.50 34.28 28.39 35.38 29.28 32.74 33.17 34.28 48.26 12.12 23.53 22.42',
  '24.04 23.90 37.96 31.41 36.21 29.86 33.10 33.68 42.82 57.02 12.19 24.12 24.04',
  '27.01 28.20 43.73 36.44 42.05 35.34 38.87 39.45 53.01 68.11 13.61 29.44 27.01',
  '29.98 32.49 49.49 41.46 47.90 41.11 44.63 45.21 63.19 79.18 15.03 34.78 29.98',
  '32.95 36.79 55.26 46.48 53.74 46.87 50.40 50.98 73.37 90.25 16.44 40.11 32.95',
].map(row);
/** Box (package), 0.5 to 19.5 kg in half kilos, zones A–M. */
const PACKAGE = [
  '23.46 27.88 36.79 31.12 39.95 35.98 47.75 47.47 52.54 63.95 12.19 26.19 23.46',
  '25.08 29.07 41.20 33.33 41.43 36.56 48.94 49.22 53.72 65.27 12.27 27.23 25.08',
  '28.05 31.52 46.97 36.90 44.25 38.49 51.46 52.34 61.40 73.63 13.69 29.62 28.05',
  '31.02 34.34 52.73 41.92 49.72 43.97 57.52 59.00 69.08 81.97 15.11 35.52 31.02',
  '33.99 37.17 58.50 46.94 55.20 49.45 63.59 65.65 76.76 90.32 16.52 41.43 33.99',
  '37.69 40.86 65.14 52.84 61.56 52.26 66.99 69.65 80.16 93.88 18.82 44.70 37.69',
  '41.59 44.77 71.98 58.94 68.12 55.27 70.59 73.85 88.78 103.17 21.32 48.17 41.59',
  '45.63 48.80 78.96 65.18 74.82 61.95 77.88 81.72 97.52 112.59 23.95 55.30 45.63',
  '49.67 52.84 85.94 71.42 81.51 68.65 85.16 89.59 106.27 122.01 26.58 62.42 49.67',
  '53.70 56.88 92.92 77.65 88.21 75.34 92.43 97.46 115.02 131.44 29.21 69.55 53.70',
  '57.74 60.78 98.46 82.89 94.58 78.64 96.17 101.79 123.77 140.86 31.85 73.16 57.74',
  '61.78 64.67 103.96 88.11 100.98 81.93 99.91 106.12 132.52 150.28 34.48 76.76 61.78',
  '65.81 68.55 109.47 93.34 107.38 85.23 103.65 110.46 141.26 159.71 37.11 80.37 65.81',
  '69.85 72.44 114.98 98.56 113.78 88.52 109.47 116.84 150.01 169.13 39.74 86.01 69.85',
  '73.89 76.33 120.49 103.79 120.18 91.81 115.28 123.24 158.76 178.55 42.38 91.67 73.89',
  '77.92 80.22 126.00 109.01 126.58 95.11 121.08 129.64 167.51 187.97 45.01 97.32 77.92',
  '81.96 84.11 131.50 114.24 132.98 98.40 126.89 136.04 176.26 197.40 47.64 102.98 81.96',
  '86.00 87.99 137.01 119.46 139.37 101.70 132.69 142.44 185.00 206.82 50.27 108.63 86.00',
  '90.03 91.88 142.52 124.69 145.77 104.99 138.50 148.84 193.75 216.24 52.91 114.29 90.03',
  '94.07 95.77 148.03 129.91 152.17 108.28 144.30 155.24 202.50 225.67 55.54 119.95 94.07',
  '97.75 99.55 153.54 135.14 157.61 111.58 148.03 159.57 210.94 234.63 58.17 123.54 97.75',
  '101.43 103.29 159.04 140.36 163.05 114.87 151.77 163.90 219.39 243.68 60.80 127.14 101.43',
  '105.10 107.03 164.55 145.58 168.49 118.17 156.38 169.11 227.84 252.72 63.44 131.61 105.10',
  '108.77 110.77 170.06 150.81 173.93 121.46 161.00 174.34 236.29 261.77 66.07 136.08 108.77',
  '112.44 114.51 175.57 156.03 179.37 124.75 165.62 179.56 244.74 270.81 68.70 140.55 112.44',
  '116.11 118.25 181.08 161.26 184.82 128.05 170.24 184.79 253.19 279.86 71.33 145.02 116.11',
  '119.79 121.99 186.58 166.48 190.26 131.34 174.85 190.01 261.64 288.90 73.97 149.49 119.79',
  '123.46 125.73 192.09 171.71 195.70 134.64 179.47 195.24 270.09 297.95 76.60 153.95 123.46',
  '127.13 129.47 197.60 176.93 201.14 137.93 184.09 200.46 278.55 306.99 79.23 158.42 127.13',
  '130.80 133.20 203.11 182.16 206.58 141.22 188.70 205.69 287.00 316.04 81.86 162.89 130.80',
  '134.47 136.94 208.62 187.38 212.02 144.52 193.32 210.91 295.45 325.08 84.50 167.36 134.47',
  '138.15 140.68 214.12 192.60 217.46 147.81 197.94 216.14 303.90 334.13 87.13 171.83 138.15',
  '141.82 144.42 219.63 197.83 222.90 151.11 202.55 221.36 312.35 343.17 89.76 176.30 141.82',
  '145.49 148.16 225.14 203.05 228.34 154.40 207.17 226.58 320.80 352.22 92.39 180.77 145.49',
  '149.16 151.90 230.65 208.28 233.78 157.69 211.79 231.81 329.25 361.26 95.03 185.23 149.16',
  '152.83 155.64 236.16 213.50 239.22 160.99 216.41 237.03 337.70 370.31 97.66 189.70 152.83',
  '156.51 159.38 241.66 218.73 244.66 164.28 221.02 242.26 346.15 379.35 100.29 194.17 156.51',
  '160.18 163.12 247.17 223.95 250.10 167.58 225.64 247.48 354.60 388.40 102.92 198.64 160.18',
  '163.85 166.86 252.68 229.18 255.54 170.87 230.26 252.71 363.06 397.44 105.56 203.11 163.85',
].map(row);
/** 20 kg and over: per kilo, by band (from 20, 30, 50, 70 kg). */
const PER_KG: [number, number[]][] = [
  [70, row('6.83 7.53 11.14 10.04 10.56 6.25 8.66 9.82 14.76 15.84 5.31 8.06 6.83')],
  [50, row('7.25 7.78 11.65 10.50 10.90 6.70 9.30 10.46 15.68 16.89 5.32 8.58 7.25')],
  [30, row('7.79 8.14 12.28 11.10 11.85 7.75 10.45 11.60 17.09 18.55 5.36 9.44 7.79')],
  [20, row('8.38 8.53 12.91 11.72 13.05 8.71 11.74 12.90 18.58 20.32 5.41 10.38 8.38')],
];

/** The FedEx zone of a country, by ISO code; null when FedEx's chart doesn't list it. */
export function fedexZone(countryCode: string | null): FedexZone | null {
  return countryCode ? (ZONE_OF[countryCode] ?? null) : null;
}

export interface FedexQuote {
  zone: FedexZone;
  /** The weight charged: rounded up to the next half kilo (whole kilo from 20 kg). */
  chargedKg: number;
  pak: boolean;
  /** The tariff, before fuel surcharge. */
  baseUSD: number;
  /** With the fuel surcharge, rounded to cents. */
  usd: number;
}

/**
 * The FedEx price for a parcel. A Pak (padded envelope) is only up to 2.5 kg; heavier parcels go as
 * a box. Null when the weight is out of range.
 */
export function fedexQuote(zone: FedexZone, weightKg: number, pak: boolean, fuelPct = 0): FedexQuote | null {
  if (!(weightKg > 0) || weightKg > 1000) return null;
  const z = ZONES.indexOf(zone);
  let chargedKg: number;
  let baseUSD: number;
  if (weightKg < 20) {
    chargedKg = Math.ceil(weightKg * 2) / 2;
    const usePak = pak && chargedKg <= 2.5;
    pak = usePak;
    baseUSD = (usePak ? PAK : PACKAGE)[chargedKg * 2 - 1]![z]!;
  } else {
    chargedKg = Math.ceil(weightKg);
    pak = false;
    const band = PER_KG.find(([from]) => chargedKg >= from)!;
    baseUSD = Math.round(band[1][z]! * chargedKg * 100) / 100;
  }
  const usd = Math.round(baseUSD * (1 + Math.max(0, fuelPct) / 100) * 100) / 100;
  return { zone, chargedKg, pak, baseUSD, usd };
}
