// SIM-003: purchased reviews in the internal simulation: the Buyer's review composer on an Order, the review a Seller sees, the Seller Console Reviews
// page, and the internal reconciliation readout. Seller Service stars and received-Product Quality ratings are always separate things; neither is Trust,
// popularity or a blended score. Nothing here is reached in the Current MVP (SimulationGate / hidden by usePrototypeMode).
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Button } from '../components/ui/Button'
import { SimulationGate, usePrototypeMode } from '../prototype-mode'
import { Page, Card } from '../sections/console/kit'
import { isoAt, SNAPSHOT } from './clock'
import { seed, useSim, WORLD } from './store'
import type { Action, Party, Result, SimOrder } from './orders'
import {
  fmtIso, grantOfOrder, grantStatus, isVisible, ratingsOfReview, reconcile, reviewOfGrant, visibleReviews, MAX_TEXT,
  type SimReview,
} from './reviews'
import {
  DAY_MS, distribution, forProduct, heldQualityCount, heldServiceCount, inRange, listView, MIN_WINDOW_COUNT, PAGE_SIZE, productStats, qualityItems, serviceItems, simNow, SORTS, STAR_FILTERS, summarize, WINDOWS,
  type ListOpts, type QualityItem, type Rated, type ServiceItem, type SortKey, type WindowAgg, type WindowKey,
} from './review-stats'
import { Msg, Section, useRun, partyName } from './ui'

export const fmtAvg = (n: number | null) => (n === null ? '—' : String(Number(n.toFixed(2))))
const Stars = ({ n, label }: { n: number; label: string }) => <span role="img" aria-label={`${label} ${n} out of 5`} className="text-warning">{'★'.repeat(n)}<span className="text-border-strong">{'★'.repeat(5 - n)}</span></span>
const sel = 'mt-1 block h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm'
const SEPARATE = 'Seller Service rates the Seller\'s service. Product Quality rates a Product you received. They are separate: neither is Trust or a blended score.'

/** A small "review waiting" marker on a Buyer's Order row. */
export function ReviewChip({ orderId }: { orderId: string }) {
  const { simulation } = usePrototypeMode()
  const { sim } = useSim()
  const g = grantOfOrder(sim, orderId)
  if (!simulation || !g) return null
  const st = grantStatus(sim, g)
  return st === 'WRITE_NOW' ? <span data-review-chip="open" className="ml-1 rounded-full bg-brand-muted px-2 py-0.5 text-[10px] font-semibold text-brand-dark">Review open</span> : st === 'NOT_YET' ? <span data-review-chip="soon" className="ml-1 rounded-full bg-surface-raised px-2 py-0.5 text-[10px] font-semibold text-text-secondary">Review opens soon</span> : null
}

function ReviewBody({ review, who }: { review: SimReview; who: 'buyer' | 'seller' }) {
  const { sim } = useSim()
  const ratings = ratingsOfReview(sim, review.id)
  return (
    <div data-review={review.id} data-review-visibility={review.visibility}>
      {!isVisible(review) && who === 'buyer' && <p data-review-held className="mb-2 rounded-lg bg-warning-bg p-2 text-xs">This review is held by moderation: it is not shown to others and not counted in any rating.</p>}
      <div className="flex flex-wrap items-center gap-2 text-xs"><span className="font-semibold">Seller Service</span><Stars n={review.stars} label="Seller Service" />{review.basis === 'VERIFIED_ORDER_FAILURE' && <span data-review-basis="failure" className="rounded-full bg-warning-bg px-2 py-0.5 text-[10px] font-semibold">Verified failure: service only</span>}</div>
      {review.text && <p className="mt-1 text-sm leading-snug">{review.text}</p>}
      {ratings.length > 0 && <ul className="mt-2 flex flex-col gap-1.5">{ratings.map(p => <li key={p.id} data-rating={p.id} className="rounded-lg bg-surface-raised p-2 text-xs"><span className="font-semibold">Product Quality · {WORLD.products[p.productId]?.name ?? p.productId}</span> <Stars n={p.stars} label="Product Quality" />{p.text && <span className="mt-0.5 block text-text-secondary">{p.text}</span>}</li>)}</ul>}
      <p className="mt-2 text-[11px] text-text-muted">{who === 'seller' ? `${partyName(review.buyerId)} · ` : ''}Published <time dateTime={review.publishedAt}>{fmtIso(review.publishedAt)}</time>{review.seeded ? '' : ' · written in this session: a simulation record, not a verified purchase'}</p>
    </div>
  )
}

/** The review on one Order: the Buyer's composer or published review, and the published review for the Order's Seller. */
export function OrderReview({ order: o, actor }: { order: SimOrder; actor: Party }) {
  const { simulation } = usePrototypeMode()
  const { sim } = useSim()
  const { msg, run } = useRun() // outside the composer, so the outcome stays visible after the review replaces it
  const g = grantOfOrder(sim, o.id)
  if (!simulation || !g) return null
  const review = reviewOfGrant(sim, g.id)
  if (actor.role === 'SELLER' && actor.id === g.sellerId) return review && isVisible(review) ? <Section title="Buyer review (simulation)"><ReviewBody review={review} who="seller" /></Section> : null
  if (actor.role !== 'BUYER' || actor.id !== g.buyerId) return null
  return <Section title="Your review (simulation)" hint={SEPARATE}>{review ? <ReviewBody review={review} who="buyer" /> : <Composer order={o} actor={actor} run={run} />}<Msg msg={msg} /></Section>
}

function Composer({ order: o, actor, run }: { order: SimOrder; actor: Party; run: (a: Action) => Result }) {
  const { sim } = useSim()
  const g = grantOfOrder(sim, o.id)!
  const [stars, setStars] = useState(''), [text, setText] = useState('')
  const [pq, setPq] = useState<Record<string, { stars: string; text: string }>>({})
  const failure = g.basis === 'VERIFIED_ORDER_FAILURE'
  const lines = sim.lines[o.id] ?? []
  const wait = Math.round((Date.parse(g.eligibleAt) - Date.parse(SNAPSHOT)) / 60000 - sim.now)
  const open = grantStatus(sim, g) === 'WRITE_NOW'
  return (
    <div data-review-composer={g.id} data-grant-state={open ? 'open' : 'soon'} className="grid gap-2">
      <p data-grant-note className="text-xs text-text-muted">{open ? 'Your Review Grant for this Order is open: one review per grant.' : `Your Review Grant opens at ${fmtIso(g.eligibleAt)} (simulated time), in ${wait} simulated minute${wait === 1 ? '' : 's'}. Use Advance simulated time.`}{failure ? ' This grant rests on a verified failure, so it rates the Seller\'s service only.' : ''}</p>
      <div><label htmlFor={`rv-s-${o.id}`} className="text-xs font-semibold text-text-secondary">Seller Service stars</label><select id={`rv-s-${o.id}`} value={stars} onChange={e => setStars(e.target.value)} className={sel}><option value="">Choose 1 to 5</option>{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} star{n === 1 ? '' : 's'}</option>)}</select></div>
      <div><label htmlFor={`rv-t-${o.id}`} className="text-xs font-semibold text-text-secondary">About the Seller's service ({text.length}/{MAX_TEXT})</label><textarea id={`rv-t-${o.id}`} value={text} onChange={e => setText(e.target.value)} rows={3} className="mt-1 block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm" /></div>
      {!failure && lines.map(l => (
        <div key={l.id} data-pq-line={l.id} className="rounded-lg bg-surface-raised p-2">
          <label htmlFor={`rv-q-${l.id}`} className="text-xs font-semibold text-text-secondary">Product Quality · {l.name}{l.variantLabel ? ` (${l.variantLabel})` : ''}</label>
          {l.received ? (
            <>
              <select id={`rv-q-${l.id}`} value={pq[l.id]?.stars ?? ''} onChange={e => setPq({ ...pq, [l.id]: { stars: e.target.value, text: pq[l.id]?.text ?? '' } })} className={sel}><option value="">No rating</option>{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} star{n === 1 ? '' : 's'}</option>)}</select>
              {pq[l.id]?.stars && <input aria-label={`Product Quality comment for ${l.name}`} value={pq[l.id]?.text ?? ''} onChange={e => setPq({ ...pq, [l.id]: { stars: pq[l.id].stars, text: e.target.value } })} placeholder="Optional comment" className="mt-1 block h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm" />}
            </>
          ) : <p className="mt-1 text-xs text-text-muted">Not received, so it cannot be rated.</p>}
        </div>
      ))}
      <div><Button variant="primary" size="md" onClick={() => run({ type: 'SUBMIT_REVIEW', actor, grantId: g.id, serviceStars: Number(stars), serviceText: text, ratings: failure ? [] : lines.filter(l => l.received && pq[l.id]?.stars).map(l => ({ orderLineId: l.id, stars: Number(pq[l.id].stars), text: pq[l.id].text ?? '' })) })}>Submit review</Button></div>
    </div>
  )
}

// ---------- Seller Console: Reviews on the marketplace dataset ----------
export function SellerReviews({ sellerId }: { sellerId: string }) {
  const { simulation } = usePrototypeMode()
  if (!simulation) return <SimulationGate title="Reviews">Purchased reviews come from simulated paid Orders, so there are none in the current MVP. Product Quality and Seller Service are shown in the internal simulation.</SimulationGate>
  return <SellerReviewsBody sellerId={sellerId} />
}
// REVIEWS-001 (FR-031): the Seller Console Reviews page. Two separate panes (Seller Service, Product Quality), each with a summary (overall, recent 30 days, previous
// 30 days, change, explicit insufficient-data state) and a bounded, filterable, sortable list of individual eligible ratings. All figures come from review-stats.ts.
const PAGE_LABEL = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(2)}`
const chip = (on: boolean) => `min-h-11 min-w-11 rounded-full px-3 text-sm font-semibold ${on ? 'bg-brand text-on-brand' : 'bg-surface-raised text-text-secondary'}`

// Dev-only seam for tests/review-ux02.test.mjs: the supplied data has at most 10 reviews per Seller, too few to page by 15, so the suite swaps in n labelled
// synthetic ratings (stepHours apart back from the simulated time; stars cycle 5,3,1,4,2). Never persisted, absent from production builds.
function useSynthetic(sellerId: string, now: number) {
  const [syn, setSyn] = useState<{ n: number; stepHours: number } | null>(null)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __ADULIS_REVIEWS__?: unknown }
    w.__ADULIS_REVIEWS__ = { synthetic: (n: number | null, stepHours = 12) => setSyn(n === null ? null : { n, stepHours }) }
    return () => { delete w.__ADULIS_REVIEWS__ }
  }, [])
  return useMemo(() => {
    if (!syn) return null
    const productId = Object.values(WORLD.products).find(p => p.sellerId === sellerId)?.id ?? ''
    const reviews = Array.from({ length: syn.n }, (_, i): SimReview => ({
      id: `SYN-${String(i + 1).padStart(3, '0')}`, grantId: '', orderId: 'SYNTHETIC', buyerId: 'Synthetic test Buyer', sellerId, basis: 'FINAL_HANDOFF', stars: 5 - ((i * 2) % 5),
      text: `Synthetic test review ${i + 1}`, publishedAt: isoAt((now - Date.parse(SNAPSHOT)) / 60000 - i * syn.stepHours * 60), visibility: 'PUBLISHED', moderationNote: null, seeded: true,
    }))
    return {
      key: `syn-${syn.n}-${syn.stepHours}`,
      service: reviews.map((review): ServiceItem => ({ id: review.id, stars: review.stars, at: review.publishedAt, review })),
      quality: reviews.map((review): QualityItem => ({ id: `${review.id}-Q`, stars: review.stars, at: review.publishedAt, productId, review, rating: { id: `${review.id}-Q`, reviewId: review.id, orderLineId: '', productId, stars: review.stars, text: review.text } })),
    }
  }, [syn, sellerId, now])
}

function SellerReviewsBody({ sellerId }: { sellerId: string }) {
  const { sim } = useSim()
  const [tab, setTab] = useState<'service' | 'quality'>('service')
  const lifecycle = WORLD.sellers[sellerId].lifecycle
  const now = simNow(sim)
  const syn = useSynthetic(sellerId, now)
  const realService = useMemo(() => serviceItems(sim, sellerId), [sim.reviews, sim.now, sellerId])
  const realQuality = useMemo(() => qualityItems(WORLD, sim, sellerId), [sim.reviews, sim.ratings, sim.now, sellerId])
  const service = syn?.service ?? realService, quality = syn?.quality ?? realQuality
  const Tab = ({ k, label }: { k: 'service' | 'quality'; label: string }) => <button type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-11 rounded-full px-4 text-sm font-semibold ${tab === k ? 'bg-brand text-on-brand' : 'bg-surface-raised text-text-secondary'}`}>{label}</button>
  return (
    <div data-sim-surface="seller-reviews">
      <Page title="Reviews" subtitle={`${partyName(sellerId)} · purchased reviews from simulated Orders (internal simulation). ${SEPARATE} Popularity and Trust are separate again.`}>
        {lifecycle !== 'ACTIVE' && <p className="mb-3 rounded-lg bg-warning-bg px-3 py-2 text-xs">{partyName(sellerId)} is {lifecycle.toLowerCase()}: its review history is internal and never shown publicly.</p>}
        <div role="tablist" aria-label="Review type" className="mb-4 flex gap-2"><Tab k="service" label="Seller Service" /><Tab k="quality" label="Product Quality" /></div>
        <p data-review-clock className="mb-3 text-xs text-text-muted">Windows count back from the simulated time, {fmtIso(isoAt(sim.now))} (it moves with Advance simulated time).</p>
        {tab === 'service'
          ? <ReviewsPane key={`service${syn?.key ?? ''}`} kind="service" items={service} now={now} held={heldServiceCount(sim, sellerId)} render={(i: ServiceItem) => <section key={i.id} data-service-review={i.id} data-at={i.at} data-stars={i.stars} className="rounded-2xl border border-border bg-surface p-4"><ReviewBody review={i.review} who="seller" /><p className="mt-1 text-[11px] font-mono text-text-muted">{i.review.orderId}</p></section>} />
          : <QualityPane key={`quality${syn?.key ?? ''}`} items={quality} now={now} held={heldQualityCount(WORLD, sim, sellerId)} sellerId={sellerId} />}
      </Page>
    </div>
  )
}

// REVIEW-UX-02 (FR-039), design manual p.13: Tier A = the all-time rating with its star distribution (focal, 8 of 12 columns), Tier B = the last and prior 30
// days with the signed change (supporting), Tier C = compact counts. Every figure is from the individual eligible ratings and ignores the list controls.
const dateOf = (ms: number) => fmtIso(isoAt((ms - Date.parse(SNAPSHOT)) / 60000))
// inline, not a grid-cols-[…] class: the phone rule in index.css collapses every Seller Console grid-cols class to one column
const DIST_COLUMNS = '2.25rem minmax(0, 1fr) 4.75rem'
const CHANGE_TONE = { UP: 'text-success', DOWN: 'text-danger', FLAT: 'text-text-secondary', INSUFFICIENT: 'text-text-muted' } as const

function PeriodCard({ stat, label, range, w, noun, children }: { stat: string; label: string; range: string; w: WindowAgg; noun: [string, string]; children?: ReactNode }) {
  const value = w.sufficient ? fmtAvg(w.average) : 'Not enough data'
  return (
    <section data-tier="B" data-stat={stat} data-value={value} data-state={w.sufficient ? 'OK' : 'INSUFFICIENT'} data-count={w.count} className="min-w-0 rounded-xl border border-border bg-surface p-4">
      <h3 className="text-xs font-semibold text-text-secondary">{label}</h3>
      <p className="text-[11px] text-text-muted">{range}</p>
      <div className={`mt-2 font-display font-semibold leading-tight ${w.sufficient ? 'text-2xl' : 'text-lg'}`}>{value}</div>
      <div className="mt-1 text-xs text-text-muted">{w.sufficient ? PAGE_LABEL(w.count, noun[0], noun[1]) : `${PAGE_LABEL(w.count, noun[0], noun[1])}: at least ${MIN_WINDOW_COUNT} are needed for an average`}</div>
      {children}
    </section>
  )
}

function Summary({ items, now, kind, noun, subject, held }: { items: Rated[]; now: number; kind: 'service' | 'quality'; noun: [string, string]; subject: string; held?: number }) {
  const s = summarize(items, now)
  const dist = distribution(inRange(items, now, 0, null))
  const ch = s.change
  const chValue = ch.state === 'INSUFFICIENT' ? 'Insufficient comparison data' : ch.state === 'FLAT' ? 'No change' : `${signed(ch.delta as number)} ${ch.state === 'UP' ? '▲ Up' : '▼ Down'}`
  const avg = s.overall.average
  const counts: [string, number][] = [[`All-time ${noun[1]}`, s.overall.count], ['Last 30 days', s.recent.count], ['Prior 30 days', s.previous.count], ...(held === undefined ? [] : [['Held by moderation', held] as [string, number]])]
  return (
    <div data-review-summary={kind} className="mb-4 grid gap-3 lg:grid-cols-12">
      <section data-tier="A" data-stat="overall" data-value={fmtAvg(avg)} data-count={s.overall.count} className="min-w-0 rounded-xl border border-border bg-surface p-5 lg:col-span-8">
        <h3 className="text-sm font-semibold text-text-secondary">{subject}: overall rating, all time</h3>
        <div className="mt-3 grid items-center gap-5 sm:grid-cols-[auto_1fr]">
          <div className="min-w-0">
            <div {...{ [`data-${kind}-average`]: '' }} className="font-display text-5xl font-semibold leading-none">{fmtAvg(avg)}</div>
            {avg !== null && <div className="mt-2 text-lg"><Stars n={Math.round(avg)} label={`${subject} average ${fmtAvg(avg)}, shown as`} /></div>}
            <div {...{ [`data-${kind}-count`]: '' }} className="mt-1 text-xs text-text-muted">{s.overall.count === 0 ? 'No reviews yet: not enough evidence for an average' : `${s.overall.count} ${kind === 'service' ? 'visible review' : 'eligible rating'}${s.overall.count === 1 ? '' : 's'}`}</div>
          </div>
          <ul data-star-distribution aria-label={`Star distribution, all time, ${PAGE_LABEL(s.overall.count, noun[0], noun[1])}`} className="grid min-w-0 gap-1.5">
            {dist.map(d => (
              <li key={d.stars} data-dist-stars={d.stars} data-dist-count={d.count} className="grid items-center gap-2 text-xs" style={{ gridTemplateColumns: DIST_COLUMNS }}>
                <span className="font-semibold">{d.stars} ★</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-surface-raised" aria-hidden="true"><span className="block h-full rounded-full bg-chart-1" style={{ width: `${d.share * 100}%` }} /></span>
                <span className="text-right text-text-muted">{d.count} · {Math.round(d.share * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <div className="grid min-w-0 grid-cols-2 gap-3 lg:col-span-4 lg:grid-cols-1">
        <PeriodCard stat="recent" label="Last 30 days" range={`${dateOf(now - 30 * DAY_MS)} to ${dateOf(now)}`} w={s.recent} noun={noun}>
          <p data-stat="change" data-value={chValue} data-state={ch.state} className={`mt-2 text-xs font-semibold ${CHANGE_TONE[ch.state]}`}>
            {ch.state === 'INSUFFICIENT' ? 'Insufficient comparison data' : ch.state === 'FLAT' ? 'No change vs prior 30 days' : <><span aria-hidden="true">{ch.state === 'UP' ? '▲' : '▼'} </span>{signed(ch.delta as number)} {ch.state === 'UP' ? 'Up' : 'Down'} vs prior 30 days</>}
          </p>
        </PeriodCard>
        <PeriodCard stat="previous" label="Prior 30 days (31 to 60 days back)" range={`${dateOf(now - 60 * DAY_MS)} to ${dateOf(now - 30 * DAY_MS)}`} w={s.previous} noun={noun} />
      </div>
      <dl data-tier="C" className="flex min-w-0 flex-wrap gap-2 lg:col-span-12">
        {counts.map(([k, n]) => <div key={k} data-count-label={k} className="min-w-32 flex-1 rounded-lg bg-surface-raised px-3 py-2"><dt className="text-[11px] text-text-muted">{k}</dt><dd className="text-sm font-semibold">{n}</dd></div>)}
      </dl>
    </div>
  )
}

function Controls({ o, set, extra }: { o: ListOpts; set: (p: Partial<ListOpts>) => void; extra?: ReactNode }) {
  return (
    <div data-review-controls className="mb-3 grid gap-3 sm:grid-cols-2">
      {extra}
      <label className="min-w-0 text-xs font-semibold text-text-secondary">Time window<select data-review-window value={o.window} onChange={e => set({ window: e.target.value as WindowKey, ...FIRST_PAGE })} className={sel}>{WINDOWS.map(w => <option key={w.key} value={w.key}>{w.label}</option>)}</select></label>
      <label className="min-w-0 text-xs font-semibold text-text-secondary">Sort<select data-review-sort value={o.sort} onChange={e => set({ sort: e.target.value as SortKey, ...FIRST_PAGE })} className={sel}>{SORTS.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
      <div className="min-w-0 sm:col-span-2"><div className="mb-1 text-xs font-semibold text-text-secondary">Rating</div><div role="group" aria-label="Filter by rating" className="flex flex-wrap gap-2">{STAR_FILTERS.map(f => <button key={String(f)} type="button" data-review-stars={String(f)} aria-pressed={o.stars === f} onClick={() => set({ stars: f, ...FIRST_PAGE })} className={chip(o.stars === f)}>{f === 'all' ? 'All' : `${f} ★`}</button>)}</div></div>
    </div>
  )
}

function Listing<T extends Rated>({ items, now, o, set, render, noun, empty }: { items: T[]; now: number; o: ListOpts; set: (p: Partial<ListOpts>) => void; render: (i: T) => ReactNode; noun: [string, string]; empty: string }) {
  const v = listView(items, now, o)
  const win = WINDOWS.find(w => w.key === o.window)!.label.toLowerCase()
  const only = o.stars === 'all' ? '' : `, ${o.stars} ★ only`
  // After an append, focus moves to the first added row WITHOUT scrolling, so the page never jumps and focus is not lost when the button goes away.
  const focusNext = useRef<string | null>(null), root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (focusNext.current) { root.current?.querySelector<HTMLElement>(`[data-row="${focusNext.current}"]`)?.focus({ preventScroll: true }); focusNext.current = null } })
  const row = (i: T) => <div key={i.id} data-row={i.id} tabIndex={-1} className="rounded-2xl">{render(i)}</div>
  const next = Math.min(PAGE_SIZE, v.remaining), nextOlder = Math.min(PAGE_SIZE, v.older.remaining)
  const before = v.older.before === null ? '' : dateOf(v.older.before)
  return (
    <div ref={root} className="pb-16"> {/* room under the list so the sticky simulation badge never covers the buttons */}
      <p data-review-shown data-total={v.total} data-rendered={v.rows.length} className="mb-2 text-xs text-text-muted">{v.total === 0 ? empty : `Showing ${v.rows.length} of ${PAGE_LABEL(v.total, noun[0], noun[1])} (${win}${only}), average ${fmtAvg(v.filtered.average)}`}</p>
      <div data-review-list className="flex flex-col gap-3">{v.rows.map(row)}</div>
      {v.remaining > 0 && <div className="mt-3"><Button variant="secondary" size="md" data-review-more data-next={next} onClick={() => { focusNext.current = v.rows.length < v.total ? listView(items, now, { ...o, pages: o.pages + 1 }).rows[v.rows.length].id : null; set({ pages: o.pages + 1 }) }}>Load more reviews (next {next} of {v.remaining})</Button></div>}
      {v.remaining === 0 && v.older.total > 0 && (
        <section data-review-older-list aria-label={`Older ${noun[1]}, on or before ${before}`} className="mt-5">
          {v.older.rows.length > 0 && <>
            <h3 data-older-scope data-rendered={v.older.rows.length} data-total={v.older.total} className="mb-2 text-xs font-semibold text-text-secondary">Older than the {win}: {v.older.rows.length} of {PAGE_LABEL(v.older.total, noun[0], noun[1])} dated on or before {before}{only}, newest first</h3>
            <div data-review-older-rows className="flex flex-col gap-3">{v.older.rows.map(row)}</div>
          </>}
          {v.older.remaining > 0 && <div className="mt-3"><Button variant="tertiary" size="md" data-review-older data-next={nextOlder} onClick={() => { focusNext.current = listView(items, now, { ...o, older: (o.older ?? 0) + 1 }).older.rows[v.older.rows.length].id; set({ older: (o.older ?? 0) + 1 }) }}>Show {nextOlder} older {nextOlder === 1 ? noun[0] : noun[1]} (on or before {before})</Button></div>}
        </section>
      )}
      {v.remaining === 0 && v.older.remaining === 0 && v.total + v.older.rows.length > 0 && <p data-review-end className="mt-3 text-xs text-text-muted">End of the list: every {noun[0]} that matches is shown.</p>}
    </div>
  )
}

const FIRST_PAGE = { pages: 1, older: 0 } // every filter, period or Product change starts again from the first page
const INITIAL: ListOpts = { window: '30', stars: 'all', sort: 'newest', ...FIRST_PAGE }
const useList = () => { const [o, setO] = useState<ListOpts>(INITIAL); return [o, (p: Partial<ListOpts>) => setO(x => ({ ...x, ...p }))] as const }
const HELD = (n: number, what: string) => n > 0 ? <p data-review-held-note className="mb-3 rounded-lg bg-warning-bg px-3 py-2 text-xs">{n} {what} held by moderation {n === 1 ? 'is' : 'are'} excluded from every count, average and list.</p> : null

function ReviewsPane({ kind, items, now, held, render }: { kind: 'service'; items: ServiceItem[]; now: number; held: number; render: (i: ServiceItem) => ReactNode }) {
  const [o, set] = useList()
  return (
    <div data-review-pane={kind}>
      <Summary items={items} now={now} kind={kind} noun={['review', 'reviews']} subject="Seller Service" held={held} />
      {HELD(held, held === 1 ? 'review' : 'reviews')}
      <Controls o={o} set={set} />
      <Listing items={items} now={now} o={o} set={set} render={render} noun={['review', 'reviews']} empty="No Seller Service reviews in this window with this rating." />
    </div>
  )
}

function QualityPane({ items, now, held, sellerId }: { items: QualityItem[]; now: number; held: number; sellerId: string }) {
  const [o, set] = useList()
  const [pid, setPid] = useState('')
  const stats = useMemo(() => new Map(productStats(items).map(p => [p.productId, p])), [items])
  const products = Object.values(WORLD.products).filter(p => p.sellerId === sellerId && (p.published || stats.has(p.id)))
  const shown = pid ? forProduct(items, pid) : items
  const st = pid ? stats.get(pid) : undefined
  const label = (id: string) => { const p = stats.get(id); return p ? `★ ${fmtAvg(p.average)} · ${p.count}` : 'No ratings yet' }
  return (
    <div data-review-pane="quality">
      <p className="mb-3 text-xs text-text-muted">Product Quality comes from ratings on received Order lines only. The catalogue figure is computed from every individual eligible rating, not from an average of Product averages.</p>
      <label className="mb-3 block text-xs font-semibold text-text-secondary">Product<select data-pq-select value={pid} onChange={e => { setPid(e.target.value); set(FIRST_PAGE) }} className={sel}><option value="">All Products (catalogue)</option>{products.map(p => <option key={p.id} value={p.id}>{p.name} ({p.id}) · {label(p.id)}</option>)}</select></label>
      <div data-product-quality={pid || 'ALL'} className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-surface-raised px-3 py-2 text-sm"><span className="min-w-0 truncate font-semibold">{pid ? WORLD.products[pid]?.name : 'All Products'}</span><span data-pq-summary className="shrink-0 font-semibold">{pid ? label(pid) : (items.length ? `★ ${fmtAvg(summarize(items, now).overall.average)} · ${items.length}` : 'No ratings yet')}</span></div>
      <Summary items={shown} now={now} kind="quality" noun={['rating', 'ratings']} subject={pid ? 'This Product' : 'Catalogue'} held={pid ? undefined : held} />
      {pid && !st && <p data-pq-none className="mb-3 text-sm text-text-muted">This Product has no eligible ratings yet, so it shows no average.</p>}
      {HELD(held, held === 1 ? 'rating' : 'ratings')}
      <Controls o={o} set={set} />
      <Listing items={shown} now={now} o={o} set={set} noun={['rating', 'ratings']} empty="No Product Quality ratings in this window with this rating."
        render={(i: QualityItem) => <section key={i.id} data-pq-rating={i.id} data-product={i.productId} data-at={i.at} data-stars={i.stars} className="rounded-2xl border border-border bg-surface p-3 text-xs">
          <div className="flex flex-wrap items-center gap-2"><Stars n={i.stars} label="Product Quality" /><span className="font-semibold">{WORLD.products[i.productId]?.name ?? i.productId}</span></div>
          {i.rating.text && <p className="mt-1 text-sm leading-snug">{i.rating.text}</p>}
          <p className="mt-1 text-[11px] text-text-muted">{partyName(i.review.buyerId)} · <span className="font-mono">{i.review.orderId}</span> · Rated <time dateTime={i.at}>{fmtIso(i.at)}</time></p>
        </section>} />
    </div>
  )
}

// ---------- Operator-style reconciliation readout ----------
export function ReputationReadout() {
  const { simulation } = usePrototypeMode()
  const { sim } = useSim()
  const [showProducts, setShowProducts] = useState(false)
  if (!simulation) return <div className="mx-auto my-8 max-w-lg rounded-2xl border border-border bg-surface"><SimulationGate title="Reputation reconciliation" compact>Reviews and ratings come from simulated Orders, so there is nothing to reconcile in the current MVP.</SimulationGate></div>
  const base = reconcile(WORLD, seed()), live = reconcile(WORLD, sim)
  const liveBy = Object.fromEntries(live.sellers.map(r => [r.sellerId, r])), liveProd = Object.fromEntries(live.products.map(r => [r.productId, r]))
  const mismatches = [...base.sellers.filter(r => !r.ok).map(r => r.sellerId), ...base.products.filter(r => !r.ok).map(r => r.productId)]
  const hidden = Object.values(sim.reviews).filter(r => !isVisible(r))
  const added = Object.values(sim.reviews).filter(r => !r.seeded).length
  const grants = Object.values(sim.grants)
  const cell = (n: number, a: number | null) => `${n} · ${fmtAvg(a)}`
  return (
    <div data-reputation-readout className="mx-auto my-6 max-w-6xl rounded-2xl bg-background p-8 text-text-primary max-sm:my-0 max-sm:rounded-none max-sm:p-4">
      <h1 className="font-display text-2xl font-semibold">Reputation reconciliation</h1>
      <p className="mt-1 max-w-3xl text-sm text-text-muted">Internal simulation readout. Seller Service and Product Quality are recomputed from the visible review records and compared with the supplied seller_reputation and product_reputation. Source numbers are never changed; a mismatch would be reported, not repaired. A blank average means insufficient evidence.</p>
      <div data-recon-summary className="mt-4 grid gap-3 text-sm sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface p-3"><div className="text-xs text-text-muted">Sellers reconciled</div><div className="font-semibold">{base.sellers.filter(r => r.ok).length} of {base.sellers.length}</div></div>
        <div className="rounded-xl border border-border bg-surface p-3"><div className="text-xs text-text-muted">Products reconciled</div><div className="font-semibold">{base.products.filter(r => r.ok).length} of {base.products.length}</div></div>
        <div className="rounded-xl border border-border bg-surface p-3"><div className="text-xs text-text-muted">Reviews visible / held by moderation</div><div className="font-semibold">{visibleReviews(sim).length} / {hidden.length}</div></div>
        <div className="rounded-xl border border-border bg-surface p-3"><div className="text-xs text-text-muted">Review Grants available / used</div><div className="font-semibold">{grants.filter(g => g.state === 'AVAILABLE').length} / {grants.filter(g => g.state === 'CONSUMED').length}</div></div>
      </div>
      <p data-recon-status className="mt-3 rounded-lg bg-surface-raised px-3 py-2 text-sm">{mismatches.length === 0 ? 'Source and recomputed figures agree for every Seller and Product at the dataset snapshot.' : `Source mismatch: ${mismatches.join(', ')}`}{added ? ` ${added} review${added === 1 ? '' : 's'} written in this session ${added === 1 ? 'is' : 'are'} included in the Live columns only.` : ''}</p>
      {hidden.length > 0 && <p data-recon-hidden className="mt-2 text-xs text-text-muted">Held by moderation and excluded from every count: {hidden.map(r => r.id).join(', ')}.</p>}
      <div className="mt-4 overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full min-w-[720px] text-left text-xs">
          <thead className="bg-surface-raised text-text-muted"><tr><th className="p-2">Seller</th><th className="p-2">Supplied service (n · avg)</th><th className="p-2">Recomputed service</th><th className="p-2">Supplied Product Quality (n · mean)</th><th className="p-2">Recomputed</th><th className="p-2">Live service</th><th className="p-2">Status</th></tr></thead>
          <tbody>{base.sellers.map(r => (
            <tr key={r.sellerId} data-recon-seller={r.sellerId} data-recon-ok={r.ok} className="border-t border-border">
              <td className="p-2 font-semibold">{r.name} <span className="font-mono text-text-muted">{r.sellerId}</span></td><td className="p-2">{cell(r.supplied.count, r.supplied.average)}</td><td className="p-2">{cell(r.service.count, r.service.average)}</td>
              <td className="p-2">{cell(r.supplied.pqCount, r.supplied.pqMean)}</td><td className="p-2">{cell(r.pq.count, r.pq.average)}</td><td className="p-2">{cell(liveBy[r.sellerId].service.count, liveBy[r.sellerId].service.average)}</td><td className="p-2 font-semibold">{r.ok ? 'Reconciled' : 'Mismatch'}</td>
            </tr>))}</tbody>
        </table>
      </div>
      <button type="button" onClick={() => setShowProducts(!showProducts)} aria-expanded={showProducts} className="mt-3 text-sm font-semibold text-brand-text">{showProducts ? 'Hide' : 'Show'} the {base.products.length} Product rows</button>
      {showProducts && (
        <div className="mt-2 overflow-x-auto rounded-2xl border border-border bg-surface"><table className="w-full min-w-[560px] text-left text-xs"><thead className="bg-surface-raised text-text-muted"><tr><th className="p-2">Product</th><th className="p-2">Supplied</th><th className="p-2">Recomputed</th><th className="p-2">Live</th><th className="p-2">Status</th></tr></thead>
          <tbody>{base.products.filter(p => p.supplied.count > 0 || liveProd[p.productId].quality.count > 0).map(r => <tr key={r.productId} data-recon-product={r.productId} className="border-t border-border"><td className="p-2">{r.name} <span className="font-mono text-text-muted">{r.productId}</span></td><td className="p-2">{cell(r.supplied.count, r.supplied.average)}</td><td className="p-2">{cell(r.quality.count, r.quality.average)}</td><td className="p-2">{cell(liveProd[r.productId].quality.count, liveProd[r.productId].quality.average)}</td><td className="p-2 font-semibold">{r.ok ? 'Reconciled' : 'Mismatch'}</td></tr>)}</tbody></table>
          <p className="p-2 text-[11px] text-text-muted">Products with no ratings (blank average) are not listed.</p></div>
      )}
    </div>
  )
}
