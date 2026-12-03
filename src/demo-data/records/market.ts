// The demo market (docs/DEMO_DATA.md › Conventions).

export const MARKET = {
  id: 'MKT-ET',
  country: 'Ethiopia',
  /** ISO 3166-1 alpha-2 code of the Market's country: a Product is locally made when its manufacturing country equals it (ORIGIN-01). */
  countryCode: 'ET',
  city: 'Addis Ababa',
  currency: 'ETB',
  timeZone: 'EAT',
  utcOffset: '+03:00',
} as const
