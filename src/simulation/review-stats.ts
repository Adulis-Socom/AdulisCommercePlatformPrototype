// REVIEWS-001 (FR-031): scalable review management for the Seller Console, as pure derivation (Node-loadable: explicit .ts imports, no enums). Seller Service ratings
// and Product Quality ratings are two separate lists of INDIVIDUAL eligible ratings; nothing here is Trust, popularity or a blend. "Eligible" = a review that is
// PUBLISHED (not held by moderation) and not dated after the simulation clock; ineligible ratings are excluded from every count, average and list (FDA-098).
//
// Window rule (FDA-099): a window of N days is (now - N days, now], i.e. a review's age = now - publishedAt satisfies 0 <= age < N days. Recent = age < 30 days,
// previous = 30 days <= age < 60 days, so the two never overlap and never leave a gap: a review exactly 30 days old is in the PREVIOUS window, exactly 60 days old
// in neither. Minimum evidence (FDA-100): a 30-day window shows an average only with at least MIN_WINDOW_COUNT ratings; with fewer it shows the count and an
// insufficient-data state, and the change is not computed.
import { SNAPSHOT } from './clock.ts'
import type { SimState, World } from './orders.ts'
import { isVisible, type Agg, type SimRating, type SimReview } from './reviews.ts'

export const DAY_MS = 86400000
export const MIN_WINDOW_COUNT = 3
// REVIEW-UX-02 (FR-039): the first page, every "Load more reviews" click and every older-reviews step are exactly PAGE_SIZE records (or the fewer that remain).
export const PAGE_SIZE = 15
export const WINDOWS = [{ key: '30', days: 30, label: 'Last 30 days' }, { key: '60', days: 60, label: 'Last 60 days' }, { key: '90', days: 90, label: 'Last 90 days' }, { key: 'all', days: null, label: 'All time' }] as const
export type WindowKey = '30' | '60' | '90' | 'all'
export type StarFilter = 'all' | 1 | 2 | 3 | 4 | 5
export const STAR_FILTERS: StarFilter[] = ['all', 5, 4, 3, 2, 1]
export type SortKey = 'newest' | 'oldest' | 'highest' | 'lowest'
export const SORTS: { key: SortKey; label: string }[] = [{ key: 'newest', label: 'Newest first' }, { key: 'oldest', label: 'Oldest first' }, { key: 'highest', label: 'Highest rated' }, { key: 'lowest', label: 'Lowest rated' }]

export interface Rated { id: string; stars: number; at: string }
export interface ServiceItem extends Rated { review: SimReview }
export interface QualityItem extends Rated { productId: string; rating: SimRating; review: SimReview }

/** The simulation clock as epoch milliseconds (the dataset snapshot plus the minutes the session has advanced). */
export const simNow = (s: Pick<SimState, 'now'>) => Date.parse(SNAPSHOT) + s.now * 60000
const round2 = (n: number) => Math.round(n * 100) / 100
const agg = (stars: number[]): Agg => ({ count: stars.length, average: stars.length ? stars.reduce((a, b) => a + b, 0) / stars.length : null })
const age = (i: Rated, now: number) => now - Date.parse(i.at)
const eligible = (r: SimReview, now: number) => isVisible(r) && Date.parse(r.publishedAt) <= now

// ---------- the individual eligible ratings of one Seller ----------
/** Seller Service: one rating per eligible review of the Seller. */
export function serviceItems(s: SimState, sellerId: string): ServiceItem[] {
  const now = simNow(s)
  return Object.values(s.reviews).filter(r => r.sellerId === sellerId && eligible(r, now)).map(review => ({ id: review.id, stars: review.stars, at: review.publishedAt, review }))
}
/** Product Quality: one rating per eligible Product rating on a Product of the Seller (catalogue-wide figures use THESE, never Product averages). */
export function qualityItems(w: World, s: SimState, sellerId: string): QualityItem[] {
  const now = simNow(s)
  return Object.values(s.ratings).flatMap(rating => {
    const review = s.reviews[rating.reviewId]
    return review && eligible(review, now) && w.products[rating.productId]?.sellerId === sellerId ? [{ id: rating.id, stars: rating.stars, at: review.publishedAt, productId: rating.productId, rating, review }] : []
  })
}
/** Reviews of the Seller that moderation holds: excluded everywhere above (reported only as a count). */
export const heldServiceCount = (s: SimState, sellerId: string) => Object.values(s.reviews).filter(r => r.sellerId === sellerId && !isVisible(r)).length
export const heldQualityCount = (w: World, s: SimState, sellerId: string) => Object.values(s.ratings).filter(p => w.products[p.productId]?.sellerId === sellerId && s.reviews[p.reviewId] && !isVisible(s.reviews[p.reviewId])).length

// ---------- summary: overall, recent 30 days, previous 30 days, change ----------
export interface WindowAgg extends Agg { sufficient: boolean }
export type ChangeState = 'UP' | 'DOWN' | 'FLAT' | 'INSUFFICIENT'
export interface Summary { overall: Agg; recent: WindowAgg; previous: WindowAgg; change: { state: ChangeState; delta: number | null } }
/** Ratings whose age lies in [fromDays, toDays) days (see the window rule above). */
export const inRange = <T extends Rated>(items: T[], now: number, fromDays: number, toDays: number | null) => items.filter(i => { const a = age(i, now); return a >= fromDays * DAY_MS && (toDays === null || a < toDays * DAY_MS) })
const windowAgg = (items: Rated[]): WindowAgg => { const a = agg(items.map(i => i.stars)); const sufficient = a.count >= MIN_WINDOW_COUNT; return { count: a.count, average: sufficient ? a.average : null, sufficient } }
export function summarize(items: Rated[], now: number): Summary {
  const eligibleNow = items.filter(i => Date.parse(i.at) <= now)
  const recent = windowAgg(inRange(eligibleNow, now, 0, 30)), previous = windowAgg(inRange(eligibleNow, now, 30, 60))
  const delta = recent.average !== null && previous.average !== null ? round2(round2(recent.average) - round2(previous.average)) : null // from the rounded averages the screen shows
  return { overall: agg(eligibleNow.map(i => i.stars)), recent, previous, change: { state: delta === null ? 'INSUFFICIENT' : delta > 0 ? 'UP' : delta < 0 ? 'DOWN' : 'FLAT', delta } }
}

/** All-time star distribution, 5 down to 1 (share 0 when there are no ratings). */
export const distribution = (items: Rated[]) => [5, 4, 3, 2, 1].map(stars => { const count = items.filter(i => i.stars === stars).length; return { stars, count, share: items.length ? count / items.length : 0 } })

// ---------- the list: window, rating filter, sort, bounded pages, older expansion ----------
// `pages` pages of the window list in the chosen sort. Once the window is exhausted, `older` steps add the next eligible records dated BEFORE the window,
// same rating filter, always newest first (walking back in time), so every step appends at the end and nothing already shown moves (FDS-028).
export interface ListOpts { window: WindowKey; stars: StarFilter; sort: SortKey; pages: number; older?: number }
export interface OlderView<T> { total: number; rows: T[]; remaining: number; before: number | null }
const WIN_DAYS: Record<WindowKey, number | null> = { '30': 30, '60': 60, '90': 90, all: null }
const t = (i: Rated) => Date.parse(i.at)
const newest = (a: Rated, b: Rated) => t(b) - t(a) || (a.id < b.id ? -1 : 1)
export function listView<T extends Rated>(items: T[], now: number, o: ListOpts): { total: number; rows: T[]; remaining: number; filtered: Agg; older: OlderView<T> } {
  const days = WIN_DAYS[o.window]
  const starred = (xs: T[]) => (o.stars === 'all' ? xs : xs.filter(i => i.stars === o.stars))
  const order = o.sort === 'oldest' ? (a: Rated, b: Rated) => t(a) - t(b) || (a.id < b.id ? -1 : 1) : o.sort === 'highest' ? (a: Rated, b: Rated) => b.stars - a.stars || newest(a, b) : o.sort === 'lowest' ? (a: Rated, b: Rated) => a.stars - b.stars || newest(a, b) : newest
  const sorted = starred(inRange(items, now, 0, days)).sort(order)
  const shown = Math.max(1, Math.floor(o.pages)) * PAGE_SIZE
  const remaining = Math.max(0, sorted.length - shown)
  const pool = days === null ? [] : starred(inRange(items, now, days, null)).sort(newest)
  const olderShown = remaining === 0 ? Math.max(0, Math.floor(o.older ?? 0)) * PAGE_SIZE : 0
  return {
    total: sorted.length, rows: sorted.slice(0, shown), remaining, filtered: agg(sorted.map(i => i.stars)),
    older: { total: pool.length, rows: pool.slice(0, olderShown), remaining: Math.max(0, pool.length - olderShown), before: days === null ? null : now - days * DAY_MS },
  }
}

// ---------- Product Quality: per Product and catalogue-wide ----------
export interface ProductStat { productId: string; count: number; average: number | null }
export const forProduct = <T extends QualityItem>(items: T[], productId: string) => items.filter(i => i.productId === productId)
/** Per-Product count and mean of the eligible ratings (all time), in Product id order. */
export function productStats(items: QualityItem[]): ProductStat[] {
  const by = new Map<string, number[]>()
  for (const i of items) by.set(i.productId, [...(by.get(i.productId) ?? []), i.stars])
  return [...by.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([productId, stars]) => ({ productId, ...agg(stars) }))
}
/** The mean of the Product averages (every Product counts once). NOT the catalogue figure: shown only so a test can prove the two differ. */
export function unweightedProductMean(items: QualityItem[]): number | null {
  const avgs = productStats(items).map(p => p.average as number)
  return avgs.length ? avgs.reduce((a, b) => a + b, 0) / avgs.length : null
}
