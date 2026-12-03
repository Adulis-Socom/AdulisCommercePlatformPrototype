// ORIGIN-01 (FR-034): the manufacturing country of a Product and the rules derived from it. Pure (no React, storage or clock), so Node tests it.
//
//   origin   an ISO 3166-1 alpha-2 code from the pinned list (iso3166-1-alpha2.json, `pnpm run countries:build`), or null = unknown origin.
//            Unknown is a real state: it is never shown or counted as local or as imported.
//   local    derived, never stored: the origin equals the active Market's country code. Nothing else (Seller location, name, language,
//            category) makes a Product local (rule 2.12).
import data from './iso3166-1-alpha2.json' with { type: 'json' }

export interface Country { code: string; name: string }
export const COUNTRIES: readonly Country[] = data.countries
export const COUNTRY_DATASET = { source: data.source, names: data.names, version: data.version, count: data.count } as const
const BY_CODE = new Map(COUNTRIES.map(c => [c.code, c]))

/** null = unknown origin. */
export type Origin = string | null
/** The label of the explicit unknown state, everywhere it is shown. */
export const UNKNOWN_ORIGIN = 'Unknown origin'

export const isCountryCode = (code: unknown): code is string => typeof code === 'string' && BY_CODE.has(code)

/** The country's name: the pinned English name, or the browser's name in another locale when it has one. */
export function countryName(code: string, locale = 'en'): string | undefined {
  const pinned = BY_CODE.get(code)?.name
  if (!pinned || locale === 'en') return pinned
  try { return new Intl.DisplayNames([locale], { type: 'region', fallback: 'none' }).of(code) ?? pinned } catch { return pinned }
}
export const originLabel = (origin: Origin) => (origin === null ? UNKNOWN_ORIGIN : countryName(origin) ?? UNKNOWN_ORIGIN)

const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, "'").toLowerCase().trim()
/**
 * Countries matching a typed query, best first: the exact code, then names starting with it, then names with a word starting with it, then
 * any name containing it. Accents and case are ignored ("cote" finds Côte d’Ivoire). An empty query lists every country by name.
 */
export function searchCountries(query: string): Country[] {
  const q = fold(query)
  if (!q) return [...COUNTRIES].sort((a, b) => a.name.localeCompare(b.name))
  const rank = (c: Country) => {
    const name = fold(c.name)
    if (c.code.toLowerCase() === q) return 0
    if (name.startsWith(q)) return 1
    if (name.split(/[\s\-(),]+/).some(w => w.startsWith(q))) return 2
    return name.includes(q) ? 3 : -1
  }
  return COUNTRIES.map(c => ({ c, r: rank(c) })).filter(x => x.r >= 0).sort((a, b) => a.r - b.r || a.c.name.localeCompare(b.c.name)).map(x => x.c)
}

/** A Market as the origin rules need it: its country code. */
export interface MarketCountry { countryCode: string }

/** Locally made = the origin equals the Market's country. Unknown origin is never local. */
export const isLocallyMade = (origin: Origin | undefined, market: MarketCountry): boolean => !!origin && origin === market.countryCode

/**
 * Migration of the earlier yes/no flag: "locally made" in a Market means made in that Market's country; "not locally made" (or no flag) says
 * nothing about WHERE, so it is unknown, never a guessed foreign country.
 */
export const originFromLocallyMade = (flag: boolean | undefined, market: MarketCountry | null): Origin => (flag && market ? market.countryCode : null)
