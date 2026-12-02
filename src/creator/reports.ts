// CRE-ATTR-01 (Batch 29H): Creator Analytics and Seller per-Creator reporting over two SEPARATE sources that are never added together:
//   SESSION_MEASURED  = genuine events recorded by attribution.ts in this prototype session (internal previews and automated tests excluded, tallied apart);
//   SYNTHETIC_BASELINE = the 29C fixture's weekly rows (labelled SYNTHETIC, generated, not real traffic).
// Pure (no React, no clock). Counts are distinct ACTIONS that may overlap: nothing here sums them or calls them unique people, customers or visitors
// (ADU-ATTR-01 p.3, p.7). No revenue, Order value, commission, payment or conversion figure exists in either source. CSV cells are formula-injection safe.
import type { AttrEvent, AttrKind } from './attribution.ts'
import type { CreatorAnalytics, PromotionWeek } from './types.ts'

export const METRICS = [
  ['profile_visits', 'Profile visits'], ['promotion_views', 'Promotion detail views'], ['placement_impressions', 'Qualified placement impressions'],
  ['product_clicks', 'Product clicks'], ['scene_clicks', 'Scene clicks'], ['seller_arrivals', 'Validated Seller arrivals'],
  ['phone_taps', 'Phone-button taps'], ['external_outbound', 'Other external outbound actions'],
] as const
export type MetricKey = (typeof METRICS)[number][0]
export type Counts = Record<MetricKey, number>
export const METRIC_LABEL = Object.fromEntries(METRICS) as Record<MetricKey, string>
/** What a Seller sees about its own registered referrals (never profile visits or external contact taps, which never credit a Seller). */
export const SELLER_METRICS: MetricKey[] = ['promotion_views', 'product_clicks', 'scene_clicks', 'seller_arrivals']
const KIND_METRIC: Record<AttrKind, MetricKey> = {
  PROFILE_VISIT: 'profile_visits', PROMOTION_VIEW: 'promotion_views', PLACEMENT_IMPRESSION: 'placement_impressions', PRODUCT_CLICK: 'product_clicks',
  SCENE_CLICK: 'scene_clicks', SELLER_ARRIVAL: 'seller_arrivals', PHONE_TAP: 'phone_taps', EXTERNAL_OUTBOUND: 'external_outbound',
}
export const zero = (): Counts => Object.fromEntries(METRICS.map(([k]) => [k, 0])) as Counts

/** Definitions and limitations printed with every report and export (ADU-ATTR-01 p.3, p.7). */
export const DEFINITIONS: [string, string][] = [
  ['Profile visits', 'Opened Creator profile screens, once per view; repeat visits count again. Not unique people.'],
  ['Promotion detail views', 'Opened Promotion detail screens, once per view. A card shown in a list or feed is not a view.'],
  ['Qualified placement impressions', 'Only while the For You placement experiment is on: the Creator attribution at least half visible. Separate from views.'],
  ['Product clicks / Scene clicks', 'Explicit taps from a Promotion to one of its tagged Products or Scenes. Not purchases.'],
  ['Validated Seller arrivals', 'The registered Seller\'s profile actually opened within a valid referral journey. A tap without arrival is not counted.'],
  ['Phone-button taps', 'Confirmed taps on an external business phone button. Not completed calls, leads or sales.'],
  ['Other external outbound actions', 'Confirmed website or social taps and address reveals of an external business. No claim of a visit there.'],
]
export const LIMITATIONS = [
  'Counts are separate actions that can overlap; they are never added together and never mean unique customers.',
  'SESSION_MEASURED counts come from this prototype browser session only: not real traffic. Internal previews and automated tests are excluded.',
  'SYNTHETIC_BASELINE counts are generated demo figures, not real traffic, not purchases and not Seller revenue.',
  'No revenue, Order value, commission, payment or conversion figure is measured or reported. No Buyer identity or contact detail is included.',
]

/** An inclusive Market-local date range (YYYY-MM-DD). */
export interface Range { from: string; to: string }
export const dayOf = (iso: string) => iso.slice(0, 10) // every timestamp is recorded with the Market offset (+03:00)
const within = (day: string, r: Range) => day >= r.from && day <= r.to

export interface Scope { creator_id?: string; seller_id?: string; promotion_id?: string }
const inScope = (e: AttrEvent, s: Scope) => (!s.creator_id || e.creator_id === s.creator_id) && (!s.seller_id || e.seller_id === s.seller_id) && (!s.promotion_id || e.promotion_id === s.promotion_id)
const add = (c: Counts, e: AttrEvent) => { c[KIND_METRIC[e.kind]]++; return c }
function groupBy<T>(list: T[], key: (x: T) => string, fold: (c: Counts, x: T) => Counts): Map<string, Counts> {
  const m = new Map<string, Counts>()
  for (const x of list) m.set(key(x), fold(m.get(key(x)) ?? zero(), x))
  return m
}

export interface Measured {
  counts: Counts; events: number
  /** Accepted events in scope that do not count: internal previews and automated tests (ADU-ATTR-01 p.6: show clearly what is excluded). */
  excluded: { INTERNAL_PREVIEW: number; AUTOMATED_TEST: number }
  byDay: { day: string; counts: Counts }[]
  byRevision: { promotion_id: string; revision_no: number; counts: Counts }[]
  byCreator: { creator_id: string; counts: Counts }[]
  /** Registered destinations reached: tagged Products and Scenes clicked, the Seller arrived at. */
  byDestination: { type: 'PRODUCT' | 'SCENE' | 'SELLER'; id: string; count: number }[]
  last_event_at: string | null
}
/** The genuine session-measured counts for a scope (one Creator, or one Seller's registered referrals) and range. */
export function measured(events: readonly AttrEvent[], scope: Scope, range: Range): Measured {
  const scoped = events.filter(e => inScope(e, scope) && within(dayOf(e.occurred_at), range))
  const g = scoped.filter(e => e.traffic === 'GENUINE')
  const dest = new Map<string, number>()
  for (const e of g) if (e.target && e.kind !== 'PLACEMENT_IMPRESSION') dest.set(`${e.target.type}:${e.target.id}`, (dest.get(`${e.target.type}:${e.target.id}`) ?? 0) + 1)
  return {
    counts: g.reduce(add, zero()), events: g.length,
    excluded: { INTERNAL_PREVIEW: scoped.filter(e => e.traffic === 'INTERNAL_PREVIEW').length, AUTOMATED_TEST: scoped.filter(e => e.traffic === 'AUTOMATED_TEST').length },
    byDay: [...groupBy(g, e => dayOf(e.occurred_at), add)].sort(([a], [b]) => a.localeCompare(b)).map(([day, counts]) => ({ day, counts })),
    byRevision: [...groupBy(g.filter(e => e.promotion_id), e => `${e.promotion_id}#${e.revision_no}`, add)].map(([k, counts]) => ({ promotion_id: k.split('#')[0], revision_no: Number(k.split('#')[1]), counts })).sort((a, b) => a.promotion_id.localeCompare(b.promotion_id) || a.revision_no - b.revision_no),
    byCreator: [...groupBy(g, e => e.creator_id, add)].map(([creator_id, counts]) => ({ creator_id, counts })).sort((a, b) => a.creator_id.localeCompare(b.creator_id)),
    byDestination: [...dest].map(([k, count]) => ({ type: k.slice(0, k.indexOf(':')) as 'PRODUCT' | 'SCENE' | 'SELLER', id: k.slice(k.indexOf(':') + 1), count })).sort((a, b) => b.count - a.count || a.id.localeCompare(b.id)),
    last_event_at: g.length ? g.map(e => e.occurred_at).sort().at(-1)! : null,
  }
}

export interface Baseline {
  counts: Counts; weeks: { start: string; end: string; counts: Counts }[]
  byRevision: { promotion_id: string; revision_no: number; counts: Counts }[]
  /** Whether any baseline week overlaps the range at all ("no data" is not "zero"). */
  hasData: boolean
}
const weekCounts = (r: PromotionWeek, c: Counts) => {
  c.promotion_views += r.detail_views; c.product_clicks += r.product_clicks; c.scene_clicks += r.scene_clicks; c.seller_arrivals += r.seller_arrivals
  c.phone_taps += r.phone_taps; c.external_outbound += r.website_taps + r.social_taps + r.address_taps // qualified placement impressions: null in the baseline (not measured)
  return c
}
/**
 * The synthetic weekly baseline for the weeks that OVERLAP the range (weekly rows cannot be split by day). `promotion` selects the rows in scope (one
 * Creator's Promotions, or the revisions that register one Seller); `creatorId` adds that Creator's profile visits.
 */
export function baseline(a: CreatorAnalytics, range: Range, promotion: (row: PromotionWeek) => boolean, creatorId?: string): Baseline {
  const weeks = a.weeks.filter(w => w.start <= range.to && w.end >= range.from)
  const open = new Set(weeks.map(w => w.start))
  const rows = a.promotion_weekly.filter(r => open.has(r.week_start) && promotion(r))
  const visits = creatorId ? a.creator_weekly.filter(r => r.creator_id === creatorId && open.has(r.week_start)) : []
  const perWeek = weeks.map(w => {
    const c = rows.filter(r => r.week_start === w.start).reduce((n, r) => weekCounts(r, n), zero())
    c.profile_visits = visits.filter(v => v.week_start === w.start).reduce((n, v) => n + v.profile_visits, 0)
    return { ...w, counts: c }
  })
  const counts = zero()
  for (const w of perWeek) for (const [k] of METRICS) counts[k] += w.counts[k]
  return {
    counts, weeks: perWeek, hasData: weeks.length > 0,
    byRevision: [...groupBy(rows, r => `${r.promotion_id}#${r.revision_no}`, (c, r) => weekCounts(r, c))].map(([k, c]) => ({ promotion_id: k.split('#')[0], revision_no: Number(k.split('#')[1]), counts: c })).sort((x, y) => x.promotion_id.localeCompare(y.promotion_id) || x.revision_no - y.revision_no),
  }
}

// ---------- freshness (ADU-ATTR-01 p.3 watermark, p.7 empty/stale/restricted, ATTR-D02 OPEN) ----------
/** CPD-087 (PROTOTYPE-ASSUMED, ATTR-D02 OPEN): a projection older than a day is shown as stale. */
export const STALE_AFTER_HOURS = 24
export const baselineWatermark = (a: CreatorAnalytics) => `${a.weeks.at(-1)!.end}T23:59:59+03:00`
export type Freshness = 'FRESH' | 'STALE' | 'UNAVAILABLE'
export const freshness = (watermark: string | null, nowIso: string): Freshness =>
  watermark === null ? 'UNAVAILABLE' : Date.parse(nowIso) - Date.parse(watermark) > STALE_AFTER_HOURS * 3600000 ? 'STALE' : 'FRESH'

// ---------- CSV (formula-injection safe, ADU-ATTR-01 p.8) ----------
/**
 * One CSV cell: always quoted, quotes doubled, and a cell that a spreadsheet would read as a formula (starting with = + - @, a tab or a carriage return,
 * also after leading spaces) is prefixed with an apostrophe so it stays text.
 */
export function csvCell(v: string | number | null): string {
  let s = v === null ? '' : String(v)
  if (/^\s*[=+\-@]/.test(s) || /^[\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}
export const toCsv = (rows: readonly (readonly (string | number | null)[])[]) => rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n'

/** Long-format metric rows (one row per metric): nothing is pivoted into a total column, so no sum is implied. */
export function metricRows(source: 'SESSION_MEASURED' | 'SYNTHETIC_BASELINE', period: string, scope: (string | number)[], counts: Counts, keys: readonly MetricKey[]): (string | number)[][] {
  return keys.map(k => [source, period, ...scope, METRIC_LABEL[k], counts[k]])
}
