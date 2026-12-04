// CRE-ATTR-01 (Batch 29H): Creator Analytics (Creator mode > Analytics) and the Seller's per-Creator referral report (Seller Console > Partnerships >
// Performance). Two sources are shown SEPARATELY and never added together (src/creator/reports.ts): the genuine events measured in this prototype session
// (attribution.ts; internal previews and automated tests excluded and shown as excluded) and the SYNTHETIC weekly baseline of the 29C fixture. Neither is
// real traffic. Counts are actions, never unique people; no revenue, Order value, commission, payment or conversion figure exists here. Exports are private,
// aggregate-only, formula-injection-safe CSV and a printable report (window.print() of a report view; "Save as PDF" in the browser's print dialog).
// Sources: ADU-ATTR-01 p.2 (what Creator and Seller see), p.3 (definitions), p.7 (screens, export, empty/stale states), p.8 (access), p.10 (acceptance).
import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../components/ui/Button'
import { useCreators, type CreatorStore } from '../creator/store'
import { CREATOR_DATA } from '../creator/data'
import { promotionsOf, statusOf } from '../creator/promotions'
import {
  DEFINITIONS, LIMITATIONS, METRICS, METRIC_LABEL, SELLER_METRICS, addDays, baseline, baselineWatermark, compare, coverage, dayOf, daysIn, freshness, measured, metricRows, toCsv,
  type Baseline, type Change, type Counts, type Measured, type MetricKey, type Range,
} from '../creator/reports'
import type { CreatorProfile, PromotionState } from '../creator/types'
import { LIVE_POSTS, LIVE_PRODUCTS } from '../demo-data/live'
import type { ProductId } from '../demo-data/records/products'
import type { ShoppablePostId } from '../demo-data/records/posts'
import { INDEX } from '../marketplace/import'
import { PROMOTION_STATE_LABEL } from './creator-mode'
import { dayTime } from './creator-promotion-editor'

const fmt = (n: number) => n.toLocaleString('en-US')
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const shortDay = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`
const longDay = (d: string) => `${shortDay(d)} ${d.slice(0, 4)}`
const span = (r: Range) => `${shortDay(r.from)} – ${longDay(r.to)}`
const sellerName = (id: string) => INDEX.seller.get(id)?.name ?? id
const targetName = (type: string, id: string) => (type === 'PRODUCT' ? LIVE_PRODUCTS[id as ProductId]?.name : type === 'SCENE' ? LIVE_POSTS[id as ShoppablePostId]?.title : sellerName(id)) ?? id
const NOTHING: Range = { from: '9999-12-31', to: '0000-01-01' } // an invalid range selects nothing
const BASELINE_KEYS = METRICS.map(([k]) => k).filter(k => k !== 'placement_impressions') // the baseline never measured placements (null in the fixture)
const HISTORICAL: PromotionState[] = ['EXPIRED', 'ARCHIVED']
const kindLabel = (k: string) => (k === 'REGISTERED_SELLER' ? 'Registered Seller' : 'External business')

/** Private local download of a text file (no upload, no link). */
function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url; a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function Label({ children }: { children: ReactNode }) {
  return <h2 className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wider text-text-muted first:mt-0">{children}</h2>
}
function RangeFields({ range, onChange, min, max }: { range: Range; onChange: (r: Range) => void; min: string; max: string }) {
  const field = (key: 'from' | 'to', label: string) => (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-semibold text-text-secondary">
      <span>{label}</span>
      <input type="date" value={range[key]} min={min} max={max} data-range={key} onChange={e => e.target.value && onChange({ ...range, [key]: e.target.value })} className="h-10 min-w-0 rounded-lg border border-border bg-surface px-2 text-sm text-text-primary" />
    </label>
  )
  return (
    <fieldset className="flex gap-2" data-range-fields>
      <legend className="sr-only">Date range (Market-local days, East Africa Time)</legend>
      {field('from', 'From')}{field('to', 'To')}
    </fieldset>
  )
}
function CountsGrid({ counts, keys, hook }: { counts: Counts; keys: readonly MetricKey[]; hook: string }) {
  return (
    <dl className="grid grid-cols-2 gap-2">
      {keys.map(k => <div key={k} className="rounded-xl bg-surface-raised p-3"><dt className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">{METRIC_LABEL[k]}</dt><dd className="font-display text-lg font-semibold" {...{ [hook]: k }}>{fmt(counts[k])}</dd></div>)}
    </dl>
  )
}
function Bars({ rows, hook }: { rows: { key: string; label: string; value: number }[]; hook: string }) {
  const top = Math.max(1, ...rows.map(r => r.value))
  return (
    <ul className="flex flex-col gap-1.5">
      {rows.map(r => (
        <li key={r.key} className="flex items-center gap-2 text-xs" {...{ [hook]: r.key }}>
          <span className="w-14 flex-shrink-0 text-text-muted">{r.label}</span>
          <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-raised"><span className="block h-full rounded-full bg-brand" style={{ width: `${(r.value / top) * 100}%` }} /></span>
          <span className="w-10 flex-shrink-0 text-right font-semibold">{fmt(r.value)}</span>
        </li>
      ))}
    </ul>
  )
}
const line = (c: Counts, keys: readonly MetricKey[]) => keys.map(k => `${fmt(c[k])} ${METRIC_LABEL[k].toLowerCase()}`).join(' · ')
function Excluded({ m }: { m: Measured }) {
  return <p data-excluded={`${m.excluded.INTERNAL_PREVIEW}:${m.excluded.AUTOMATED_TEST}`} className="mt-2 text-[11px] text-text-muted">Not counted: {fmt(m.excluded.INTERNAL_PREVIEW)} internal previews (your own or the Seller's views) · {fmt(m.excluded.AUTOMATED_TEST)} automated-test events.</p>
}
function MeasuredNote() {
  return <p className="rounded-lg bg-info-bg p-2 text-[11px] leading-snug text-text-primary" data-measured-note>PROTOTYPE SESSION MEASUREMENT: actions taken in this browser session only, recorded on the simulated clock. Not real traffic. Counts are actions, not unique people, and never sales.</p>
}

// ---------- CRE-UX-01 (FR-046): the referral overview in the design manual hierarchy (p.13) ----------
// Tier A: the focal non-financial referral KPI (Validated Seller arrivals) with its daily trend and a signed, labelled change vs the equal prior period.
// Tier B: exposure (Promotion detail views, profile visits) and destination mix (Product / Scene clicks, Seller arrivals) in two smaller cards.
// Tier C: compact counts (external contact actions, placements not measured), the period, the sample and what is missing. Source: the SYNTHETIC
// baseline's canonical daily rows only (never added to session measurement). Series colours are the chart-1..6 tokens with text labels.
const SERIES: Partial<Record<MetricKey, string>> = { seller_arrivals: 'bg-chart-1', product_clicks: 'bg-chart-2', scene_clicks: 'bg-chart-3', promotion_views: 'bg-chart-4', profile_visits: 'bg-chart-5', phone_taps: 'bg-chart-6' }
const signed = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : '0')
const CHANGE_TONE: Record<Change['state'], string> = { UP: 'text-success', DOWN: 'text-danger', FLAT: 'text-text-secondary', INSUFFICIENT: 'text-text-muted' }
/** The change line: arrow + signed value + word, so the direction never depends on colour (manual p.13). */
export function ChangeText({ c }: { c: Change }) {
  const text = c.state === 'INSUFFICIENT'
    ? (c.reason === 'BEFORE_HISTORY' ? `Insufficient comparison data: the prior ${daysIn(c.current!)} days start before the synthetic history (${shortDay(c.prior!.from)})` : c.reason === 'WEEKLY_ONLY' ? 'Insufficient comparison data: weekly totals only' : 'No data to compare')
    : c.state === 'FLAT' ? `No change vs ${span(c.prior!)}` : null
  return (
    <p data-kpi-change={c.state} data-delta={c.delta ?? ''} className={`mt-1 text-xs font-semibold ${CHANGE_TONE[c.state]}`}>
      {text ?? <><span aria-hidden="true">{c.state === 'UP' ? '▲' : '▼'} </span>{signed(c.delta!)}{c.pct !== null ? ` (${c.pct > 0 ? '+' : c.pct < 0 ? '−' : ''}${Math.abs(c.pct).toFixed(1)}%)` : ''} {c.state === 'UP' ? 'Up' : 'Down'} vs {span(c.prior!)} ({fmt(c.priorValue!)})</>}
    </p>
  )
}
/** Daily bars with a zero baseline, labelled first/last day and maximum; values in the accessible name and on each bar. */
function TrendBars({ days, metric, unit }: { days: Baseline['byDay']; metric: MetricKey; unit: string }) {
  const top = Math.max(0, ...days.map(d => d.counts[metric]))
  if (!days.length) return null
  return (
    <figure data-trend={metric} className="mt-3">
      <div role="img" aria-label={`${unit} per day, ${span({ from: days[0].day, to: days.at(-1)!.day })}, highest ${fmt(top)}`} className="relative flex h-20 items-end gap-px border-b border-border">
        {days.map(d => <span key={d.day} data-trend-day={d.day} data-value={d.counts[metric]} title={`${shortDay(d.day)}: ${fmt(d.counts[metric])}`} className={`min-w-0 flex-1 rounded-t-sm ${SERIES[metric] ?? 'bg-chart-1'}`} style={{ height: top ? `${(d.counts[metric] / top) * 100}%` : '0%' }} />)}
        <span className="absolute left-0 top-0 rounded bg-surface/80 px-1 text-[10px] text-text-muted">max {fmt(top)}/day</span>
      </div>
      <figcaption className="mt-1 flex justify-between text-[10px] text-text-muted"><span>{shortDay(days[0].day)}</span><span>{unit} per day · 0 baseline</span><span>{shortDay(days.at(-1)!.day)}</span></figcaption>
    </figure>
  )
}
/** `hook` = the attribute every metric value carries (Home: data-metric, Analytics: data-analytics-metric). */
export function ReferralOverview({ creatorId, range, inScope, hook }: { creatorId?: string; range: Range | null; inScope: (row: { promotion_id: string; revision_no: number }) => boolean; hook: string }) {
  const a = CREATOR_DATA!.analytics
  const b = baseline(a, range ?? NOTHING, inScope, creatorId)
  const c = compare(a, range ?? NOTHING, inScope, creatorId, 'seller_arrivals')
  const v = (k: MetricKey, cls: string) => <dd className={cls} {...{ [hook]: k }}>{fmt(b.counts[k])}</dd>
  const covered = b.covered
  const note = <p data-synthetic className="rounded-lg bg-warning-bg p-2 text-[11px] leading-snug text-text-primary">{a.label}. Counts are actions, not unique people, and never sales. Shown apart from session measurement and never added to it.</p>
  if (!b.hasData || !covered) return <div data-referral-overview="empty">{note}<p role="status" data-baseline-state="empty" className="mt-2 rounded-xl bg-surface-raised p-3 text-sm text-text-secondary">No synthetic baseline in this range (the history covers {span(coverage(a))}). This is no data, not zero.</p></div>
  const mix: [MetricKey, string][] = [['product_clicks', 'Product clicks'], ['scene_clicks', 'Scene clicks'], ['seller_arrivals', 'Seller arrivals']]
  const mixTop = Math.max(1, ...mix.map(([k]) => b.counts[k]))
  return (
    <div data-referral-overview="data" data-precision={b.precision}>
      {note}
      <section data-tier="A" data-kpi="seller_arrivals" className="mt-2 rounded-2xl border border-border bg-surface p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-xs font-semibold text-text-secondary">Validated Seller arrivals</h3>
          <span className="rounded-full bg-warning-bg px-2 py-0.5 text-[10px] font-semibold text-text-primary">Synthetic baseline</span>
        </div>
        <dl><dt className="sr-only">Validated Seller arrivals, {span(covered)}</dt>{v('seller_arrivals', 'mt-1 font-display text-4xl font-semibold leading-none')}</dl>
        <p className="mt-1 text-[11px] text-text-muted" data-kpi-period>{span(covered)} · {daysIn(covered)} day{daysIn(covered) === 1 ? '' : 's'} (Market-local, EAT) · arrivals counted, not people</p>
        <ChangeText c={c} />
        {b.precision === 'DAY' && <TrendBars days={b.byDay} metric="seller_arrivals" unit="Arrivals" />}
      </section>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <section data-tier="B" data-card="exposure" className="min-w-0 rounded-xl border border-border bg-surface p-3">
          <h3 className="text-[11px] font-semibold text-text-secondary">Exposure</h3>
          <dl className="mt-1 grid gap-1.5">
            <div><dt className="text-[10px] uppercase tracking-wider text-text-muted">Promotion detail views</dt>{v('promotion_views', 'font-display text-xl font-semibold')}</div>
            <div><dt className="text-[10px] uppercase tracking-wider text-text-muted">Profile visits</dt>{v('profile_visits', 'font-display text-xl font-semibold')}</div>
          </dl>
        </section>
        <section data-tier="B" data-card="destinations" className="min-w-0 rounded-xl border border-border bg-surface p-3">
          <h3 className="text-[11px] font-semibold text-text-secondary">Destination mix</h3>
          <ul className="mt-1 grid gap-1.5">
            {mix.map(([k, label]) => (
              <li key={k} data-mix={k} className="text-[10px] text-text-muted">
                <div className="flex justify-between gap-1"><span>{label}</span>{k === 'seller_arrivals' ? <span className="font-semibold text-text-primary">{fmt(b.counts[k])}</span> : <dl><dt className="sr-only">{label}</dt>{v(k, 'font-semibold text-text-primary')}</dl>}</div>
                <span className="mt-0.5 block h-1.5 overflow-hidden rounded-full bg-surface-raised" aria-hidden="true"><span className={`block h-full rounded-full ${SERIES[k]}`} style={{ width: `${(b.counts[k] / mixTop) * 100}%` }} /></span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <dl data-tier="C" className="mt-2 flex flex-wrap gap-1.5">
        <div className="min-w-24 flex-1 rounded-lg bg-surface-raised px-2.5 py-1.5"><dt className="text-[10px] text-text-muted">Phone-button taps</dt>{v('phone_taps', 'text-sm font-semibold')}</div>
        <div className="min-w-24 flex-1 rounded-lg bg-surface-raised px-2.5 py-1.5"><dt className="text-[10px] text-text-muted">Other external outbound</dt>{v('external_outbound', 'text-sm font-semibold')}</div>
        <div className="min-w-24 flex-1 rounded-lg bg-surface-raised px-2.5 py-1.5"><dt className="text-[10px] text-text-muted">Placement impressions</dt><dd className="text-sm font-semibold">not measured</dd></div>
        <div className="min-w-24 flex-1 rounded-lg bg-surface-raised px-2.5 py-1.5" data-sample><dt className="text-[10px] text-text-muted">Days with activity</dt><dd className="text-sm font-semibold">{b.byDay.filter(d => METRICS.some(([k]) => d.counts[k] > 0)).length} of {daysIn(covered)}</dd></div>
      </dl>
      {range && (range.from < covered.from || range.to > covered.to) && <p data-missing-days className="mt-1 text-[11px] text-text-muted">The synthetic history covers {span(coverage(a))}: days of the range outside it have no baseline data and are not counted.</p>}
    </div>
  )
}

// ---------- the report model shared by the screen, the CSV and the printable report ----------
interface ReportRow { promotion_id: string; revision_no: number; title: string; state: PromotionState; kind: string; m: Counts | null; b: Counts | null }
interface Report { title: string; meta: [string, string][]; keys: MetricKey[]; m: Measured; b: Baseline; rows: ReportRow[]; promotions: { id: string; rev: number | null; title: string; state: PromotionState; kind: string }[] }

function creatorReport(store: CreatorStore, creator: CreatorProfile, range: Range | null, promo: string): Report {
  const { state, world, attribution, attributionNow: now } = store
  const a = CREATOR_DATA!.analytics
  const own = promotionsOf(state, creator.creator_id) // authorization: this Creator's own Promotions only, including expired and archived ones
  const ids = new Set(own.map(p => p.promotion_id))
  const r = range ?? NOTHING
  const m = measured(attribution.events, { creator_id: creator.creator_id, promotion_id: promo || undefined }, r)
  const b = baseline(a, r, row => ids.has(row.promotion_id) && (!promo || row.promotion_id === promo), promo ? undefined : creator.creator_id)
  const keyOf = (x: { promotion_id: string; revision_no: number }) => `${x.promotion_id}#${x.revision_no}`
  const mm = new Map(m.byRevision.map(x => [keyOf(x), x.counts])), bm = new Map(b.byRevision.map(x => [keyOf(x), x.counts]))
  const rows = [...new Set([...mm.keys(), ...bm.keys()])].sort().map(k => {
    const [pid, no] = [k.split('#')[0], Number(k.split('#')[1])]
    const p = own.find(x => x.promotion_id === pid)!
    const rev = state.revisions.find(x => x.promotion_id === pid && x.revision_no === no)
    return { promotion_id: pid, revision_no: no, title: rev?.title ?? pid, state: statusOf(state, world, p).state, kind: kindLabel(rev?.target_kind ?? ''), m: mm.get(k) ?? null, b: bm.get(k) ?? null }
  })
  const titleOf = (pid: string) => { const p = own.find(x => x.promotion_id === pid); const rev = p && state.revisions.find(x => x.promotion_id === pid && x.revision_no === (p.current_revision ?? p.draft_revision)); return rev?.title ?? pid }
  return {
    title: 'Creator campaign report', keys: METRICS.map(([k]) => k), m, b, rows,
    promotions: own.map(p => ({ id: p.promotion_id, rev: p.current_revision, title: titleOf(p.promotion_id), state: statusOf(state, world, p).state, kind: kindLabel(state.revisions.find(x => x.promotion_id === p.promotion_id)?.target_kind ?? '') })),
    meta: [
      ['Report', 'Creator campaign report (private, aggregate only)'], ['Creator', `${creator.display_name} (${creator.handle})`],
      ['Promotion', promo ? `${promo} · ${titleOf(promo)}` : 'All Promotions'], ['Date range', range ? `${range.from} to ${range.to} (Market-local days, EAT)` : 'invalid range: nothing selected'],
      ['Generated', `${dayTime(now)} (simulated clock)`], ['Session measurements as of', store.attributionUnavailable ? 'unavailable' : dayTime(now)],
      ['Synthetic baseline as of', `${dayTime(baselineWatermark(a))} (metric version ${a.metric_version}; ${b.precision === 'DAY' ? 'canonical daily rows, exact Market-local days; weeks clipped to the range' : 'weekly rows only: whole weeks overlapping the range'})`],
    ],
  }
}
function creatorCsv(rep: Report): string {
  const head = ['source', 'period', 'promotion_id', 'revision_no', 'promotion_title', 'metric', 'count']
  const range = rep.meta.find(x => x[0] === 'Date range')![1]
  return toCsv([
    ['field', 'value'], ...rep.meta, ...DEFINITIONS.map(([k, v]) => [`Definition: ${k}`, v]), ...LIMITATIONS.map(v => ['Limitation', v]), [],
    head,
    ...metricRows('SESSION_MEASURED', range, ['', '', 'All in scope'], rep.m.counts, rep.keys),
    ...rep.m.byDay.flatMap(d => metricRows('SESSION_MEASURED', d.day, ['', '', 'All in scope'], d.counts, rep.keys)),
    ...rep.rows.flatMap(r => (r.m ? metricRows('SESSION_MEASURED', range, [r.promotion_id, r.revision_no, r.title], r.m, rep.keys) : [])),
    ...metricRows('SYNTHETIC_BASELINE', range, ['', '', 'All in scope'], rep.b.counts, BASELINE_KEYS),
    ...rep.b.byDay.flatMap(d => metricRows('SYNTHETIC_BASELINE', d.day, ['', '', 'All in scope'], d.counts, BASELINE_KEYS)),
    ...rep.b.weeks.flatMap(w => metricRows('SYNTHETIC_BASELINE', `${w.start} to ${w.end}${w.partial ? ' (part of the week inside the range)' : ''}`, ['', '', 'All in scope'], w.counts, BASELINE_KEYS)),
    ...rep.rows.flatMap(r => (r.b ? metricRows('SYNTHETIC_BASELINE', range, [r.promotion_id, r.revision_no, r.title], r.b, BASELINE_KEYS) : [])),
    [], ['promotion_id', 'published_revision', 'promotion_title', 'status_now', 'business'],
    ...rep.promotions.map(p => [p.id, p.rev ?? 'never published', p.title, PROMOTION_STATE_LABEL[p.state], p.kind]),
  ])
}

// ---------- Creator mode > Analytics ----------
export function CreatorAnalytics({ creator }: { creator: CreatorProfile }) {
  const store = useCreators()!
  const { state, world, attributionNow: now, attributionUnavailable } = store
  const a = CREATOR_DATA!.analytics
  const first = a.weeks[0].start, today = dayOf(now)
  const [range, setRange] = useState<Range>({ from: first, to: today })
  const [promo, setPromo] = useState('')
  const [metric, setMetric] = useState<MetricKey>('promotion_views')
  const [report, setReport] = useState(false)
  const valid = range.from <= range.to
  const rep = creatorReport(store, creator, valid ? range : null, promo)
  const { m, b } = rep
  const bFresh = freshness(baselineWatermark(a), now)
  const own = promotionsOf(state, creator.creator_id)
  const ids = new Set(own.map(p => p.promotion_id))
  const csvName = `adulis-creator-report-${creator.public_slug}-${range.from}-${range.to}.csv`
  const presets: [string, Range][] = [['Last 7 days', { from: addDays(today, -6), to: today }], ['Last 28 days', { from: addDays(today, -27), to: today }], ['All history', { from: first, to: today }]]
  return (
    <div data-creator-analytics>
      <div role="group" aria-label="Period" className="mb-2 flex flex-wrap gap-1.5">
        {presets.map(([label, r]) => <button key={label} type="button" data-range-preset={label} aria-pressed={range.from === r.from && range.to === r.to} onClick={() => setRange(r)} className={`min-h-9 rounded-full border px-3 text-xs font-semibold ${range.from === r.from && range.to === r.to ? 'border-brand bg-brand-muted text-brand-dark' : 'border-border text-text-secondary'}`}>{label}</button>)}
      </div>
      <RangeFields range={range} onChange={setRange} min={first} max={today} />
      {!valid && <p role="alert" data-range-error className="mt-2 rounded-lg bg-danger-bg p-2 text-xs text-text-primary">The start date is after the end date: choose a valid range.</p>}
      <label className="mt-3 flex flex-col gap-1 text-[11px] font-semibold text-text-secondary">
        <span>Promotion</span>
        <select data-promotion-filter value={promo} onChange={e => setPromo(e.target.value)} className="h-10 min-w-0 rounded-lg border border-border bg-surface px-2 text-sm text-text-primary">
          <option value="">All Promotions</option>
          {rep.promotions.filter(p => p.rev !== null).map(p => <option key={p.id} value={p.id}>{p.title} · {PROMOTION_STATE_LABEL[p.state]}{HISTORICAL.includes(p.state) ? ' (historical)' : ''}</option>)}
        </select>
      </label>
      <p data-freshness={bFresh} className="mt-3 text-xs leading-relaxed text-text-secondary">Generated {dayTime(now)} on the simulated clock. Session measurements as of {attributionUnavailable ? '— (unavailable)' : dayTime(now)}. Synthetic baseline as of {dayTime(baselineWatermark(a))}: a fixed baseline, not live measurement.</p>
      {bFresh === 'STALE' && <p role="status" data-stale className="mt-2 rounded-lg bg-warning-bg p-2 text-xs text-text-primary">The baseline is more than a day old: figures may be out of date. Last refresh {dayTime(baselineWatermark(a))}.</p>}

      <Label>Referral performance</Label>
      <ReferralOverview creatorId={promo ? undefined : creator.creator_id} range={valid ? range : null} inScope={row => ids.has(row.promotion_id) && (!promo || row.promotion_id === promo)} hook="data-analytics-metric" />

      <Label>Measured in this session</Label>
      <div data-measured>
        <MeasuredNote />
        <div className="mt-2">
          {attributionUnavailable ? <p role="status" data-measured-state="unavailable" className="rounded-xl bg-surface-raised p-3 text-sm text-text-secondary">Session measurement is unavailable: the stored log could not be read. Nothing is recorded until the prototype is reset; browsing is not affected.</p>
            : m.events === 0 ? <p role="status" data-measured-state="empty" className="rounded-xl bg-surface-raised p-3 text-sm text-text-secondary">No measured activity in this range yet. This is no data, not zero.</p>
            : <div data-measured-state="data"><CountsGrid counts={m.counts} keys={rep.keys} hook="data-measured-metric" /></div>}
        </div>
        <Excluded m={m} />
      </div>

      <Label>Over time</Label>
      <label className="mb-2 flex items-center gap-2 text-[11px] font-semibold text-text-secondary">
        <span>Metric</span>
        <select data-series-metric value={metric} onChange={e => setMetric(e.target.value as MetricKey)} className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-surface px-2 text-xs text-text-primary">
          {METRICS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </label>
      <p className="mb-1 text-[11px] font-semibold text-text-muted">Session, by day</p>
      {m.byDay.length ? <Bars hook="data-measured-day" rows={m.byDay.map(d => ({ key: d.day, label: shortDay(d.day), value: d.counts[metric] }))} /> : <p className="text-xs text-text-muted">No measured days in this range.</p>}
      <p className="mb-1 mt-3 text-[11px] font-semibold text-text-muted">Synthetic baseline, by week{b.precision === 'DAY' ? ' (from daily rows; a part week counts only its days in the range, marked *)' : ' (weekly rows only: whole weeks)'}</p>
      {metric === 'placement_impressions' ? <p className="text-xs text-text-muted">The baseline has no placement impressions (the For You experiment is off by default).</p>
        : b.weeks.length ? <Bars hook="data-week" rows={b.weeks.map(w => ({ key: w.start, label: `${shortDay(w.start)}${w.partial ? '*' : ''}`, value: w.counts[metric] }))} /> : <p className="text-xs text-text-muted">No baseline weeks in this range.</p>}

      <Label>Destinations</Label>
      <div data-destinations>
        {m.byDestination.length === 0 ? <p className="text-xs text-text-muted">No measured destination in this range.</p> : (
          <ul className="flex flex-col gap-1.5">{m.byDestination.map(d => <li key={`${d.type}:${d.id}`} data-destination={`${d.type}:${d.id}`} className="flex justify-between gap-2 rounded-lg bg-surface-raised px-3 py-2 text-xs"><span className="min-w-0 break-words">{d.type === 'PRODUCT' ? 'Product' : d.type === 'SCENE' ? 'Scene' : 'Seller arrival'} · {targetName(d.type, d.id)}</span><span className="font-semibold">{fmt(d.count)}</span></li>)}</ul>
        )}
        <p className="mt-2 text-[11px] text-text-muted">Baseline by destination type: {fmt(b.counts.product_clicks)} Product clicks · {fmt(b.counts.scene_clicks)} Scene clicks · {fmt(b.counts.seller_arrivals)} Seller arrivals · {fmt(b.counts.phone_taps)} phone taps · {fmt(b.counts.external_outbound)} other outbound (no per-target split).</p>
      </div>

      <Label>By Promotion and revision</Label>
      <ul className="flex flex-col gap-2" data-per-promotion>
        {rep.rows.length === 0 && <li className="text-sm text-text-muted">No Promotion activity in this range.</li>}
        {rep.rows.map(r => (
          <li key={`${r.promotion_id}#${r.revision_no}`} data-promotion-metrics={r.promotion_id} data-revision={r.revision_no} data-state={r.state} className="rounded-xl bg-surface-raised p-3 text-xs">
            <span className="block text-sm font-semibold">{r.title}</span>
            <span className="block text-text-muted">Revision {r.revision_no} · {r.kind} · {PROMOTION_STATE_LABEL[r.state]}{HISTORICAL.includes(r.state) ? ' · historical campaign' : ''}</span>
            {/* CRE-OPS-01 (CPD-097): the owner keeps its historical aggregates of a moderated Promotion, labelled; a restriction earns no new credit. */}
            {r.state === 'RESTRICTED' && <span className="mt-1 block text-text-secondary" data-restricted-figures>Restricted by Adulis moderation: historical figures only; it earns no new referral credit while restricted.</span>}
            <span className="mt-1 block" data-row-source="measured">Session: {r.m ? line(r.m, rep.keys.filter(k => k !== 'profile_visits')) : 'no measured activity'}</span>
            <span className="mt-0.5 block text-text-secondary" data-row-source="baseline">Baseline: {r.b ? line(r.b, BASELINE_KEYS.filter(k => k !== 'profile_visits')) : 'no baseline rows'}</span>
          </li>
        ))}
      </ul>
      {own.some(p => HISTORICAL.includes(statusOf(state, world, p).state)) && <p className="mt-2 text-[11px] text-text-muted">Expired and archived Promotions stay in your own reports. Only you can see them here.</p>}

      <Label>Export</Label>
      <div data-export className="flex flex-col gap-2">
        <Button variant="secondary" data-export-csv disabled={!valid} onClick={() => downloadText(csvName, creatorCsv(rep))}>Download CSV</Button>
        <Button variant="secondary" data-open-report disabled={!valid} onClick={() => setReport(true)}>Printable report (PDF)</Button>
        <p className="text-[11px] leading-relaxed text-text-muted">Private, aggregate-only reports for you to keep or share at your discretion. No Buyer identities, contact details, revenue, Orders or commissions.</p>
      </div>
      {report && <ReportSheet rep={rep} onClose={() => setReport(false)} />}
    </div>
  )
}

/** The printable report: shown inside the phone, and portalled into <body> where the print stylesheet (index.css) prints only it. */
function ReportSheet({ rep, onClose }: { rep: Report; onClose: () => void }) {
  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-surface" data-report-view role="dialog" aria-label="Printable campaign report">
      <div className="flex h-14 flex-shrink-0 items-center justify-between gap-2 border-b border-border px-4">
        <span className="font-display text-lg font-semibold">Campaign report</span>
        <div className="flex gap-2"><Button size="sm" data-print onClick={() => window.print()}>Print / Save PDF</Button><Button size="sm" variant="tertiary" onClick={onClose}>Close</Button></div>
      </div>
      <div className="flex-1 overflow-y-auto p-4 text-xs"><ReportBody rep={rep} /></div>
      {createPortal(<div data-print-report><ReportBody rep={rep} /></div>, document.body)}
    </div>
  )
}
function ReportBody({ rep }: { rep: Report }) {
  const cell = 'border-b border-border py-1 pr-2 text-left align-top'
  return (
    <article data-report-body>
      <h1 className="font-display text-xl font-semibold">{rep.title}</h1>
      <dl className="mt-2 grid grid-cols-[8rem_1fr] gap-x-2 gap-y-0.5">{rep.meta.map(([k, v]) => <div key={k} className="contents"><dt className="text-text-muted">{k}</dt><dd className="break-words">{v}</dd></div>)}</dl>
      <h2 className="mt-4 font-semibold">Metrics</h2>
      <table className="mt-1 w-full border-collapse" data-report-metrics>
        <thead><tr><th className={cell}>Metric</th><th className={cell}>Session measured</th><th className={cell}>Synthetic baseline</th></tr></thead>
        <tbody>{rep.keys.map(k => <tr key={k}><td className={cell}>{METRIC_LABEL[k]}</td><td className={cell}>{fmt(rep.m.counts[k])}</td><td className={cell}>{k === 'placement_impressions' ? 'not measured' : fmt(rep.b.counts[k])}</td></tr>)}</tbody>
      </table>
      <p className="mt-1 text-text-muted">The two columns are separate sources and are never added together. Excluded from session counts: {rep.m.excluded.INTERNAL_PREVIEW} internal previews, {rep.m.excluded.AUTOMATED_TEST} automated-test events.</p>
      <h2 className="mt-4 font-semibold">By Promotion and revision</h2>
      <table className="mt-1 w-full border-collapse">
        <thead><tr><th className={cell}>Promotion</th><th className={cell}>Status</th><th className={cell}>Session (views / Product / Scene / Seller / phone / other)</th><th className={cell}>Baseline (same order)</th></tr></thead>
        <tbody>{rep.rows.map(r => { const six = (c: Counts | null) => (c ? [c.promotion_views, c.product_clicks, c.scene_clicks, c.seller_arrivals, c.phone_taps, c.external_outbound].join(' / ') : '—'); return <tr key={`${r.promotion_id}#${r.revision_no}`}><td className={cell}>{r.title} (revision {r.revision_no}, {r.kind})</td><td className={cell}>{PROMOTION_STATE_LABEL[r.state]}</td><td className={cell}>{six(r.m)}</td><td className={cell}>{six(r.b)}</td></tr> })}</tbody>
      </table>
      <h2 className="mt-4 font-semibold">Definitions</h2>
      <dl className="mt-1">{DEFINITIONS.map(([k, v]) => <div key={k} className="mt-0.5"><dt className="inline font-semibold">{k}: </dt><dd className="inline">{v}</dd></div>)}</dl>
      <h2 className="mt-4 font-semibold">Limitations</h2>
      <ul className="mt-1 list-disc pl-4">{LIMITATIONS.map(v => <li key={v}>{v}</li>)}</ul>
    </article>
  )
}

// ---------- Seller Console > Partnerships > Performance ----------
/** Per-Creator registered referral performance for THIS Seller only: its registered revisions; never profile visits or external contact taps. */
export function SellerReferralPerformance({ store, sellerId }: { store: CreatorStore; sellerId: string }) {
  const { state, attribution, attributionNow: now, attributionUnavailable } = store
  const a = CREATOR_DATA!.analytics
  const first = a.weeks[0].start, today = dayOf(now)
  const [range, setRange] = useState<Range>({ from: first, to: today })
  const valid = range.from <= range.to
  const r = valid ? range : NOTHING
  const ours = (pid: string, no: number) => state.revisions.find(x => x.promotion_id === pid && x.revision_no === no)?.registered?.seller_id === sellerId
  const m = measured(attribution.events, { seller_id: sellerId }, r)
  const b = baseline(a, r, row => ours(row.promotion_id, row.revision_no))
  const creatorOf = (pid: string) => state.promotions.find(p => p.promotion_id === pid)?.creator_id ?? ''
  const creatorName = (cid: string) => { const c = state.creators.find(x => x.creator_id === cid); return c ? `${c.display_name} (${c.handle})` : cid }
  const titleOf = (pid: string, no: number) => state.revisions.find(x => x.promotion_id === pid && x.revision_no === no)?.title ?? pid
  const bCreators = new Map<string, Counts>()
  for (const x of b.byRevision) { const cid = creatorOf(x.promotion_id); const c = bCreators.get(cid) ?? Object.fromEntries(METRICS.map(([k]) => [k, 0])) as Counts; for (const [k] of METRICS) c[k] += x.counts[k]; bCreators.set(cid, c) }
  const bFresh = freshness(baselineWatermark(a), now)
  const rangeText = valid ? `${range.from} to ${range.to} (Market-local days, EAT)` : 'invalid range'
  const csv = () => toCsv([
    ['field', 'value'], ['Report', 'Creator referral report (private, aggregate only)'], ['Seller', `${sellerName(sellerId)} (${sellerId})`], ['Date range', rangeText],
    ['Generated', `${dayTime(now)} (simulated clock)`], ['Synthetic baseline as of', dayTime(baselineWatermark(a))],
    ...DEFINITIONS.filter(([k]) => /Promotion detail|Product clicks|Seller arrivals/.test(k)).map(([k, v]) => [`Definition: ${k}`, v]), ...LIMITATIONS.map(v => ['Limitation', v]), [],
    ['source', 'period', 'creator', 'promotion_id', 'revision_no', 'promotion_title', 'metric', 'count'],
    ...m.byCreator.flatMap(x => metricRows('SESSION_MEASURED', rangeText, [creatorName(x.creator_id), '', '', ''], x.counts, SELLER_METRICS)),
    ...m.byRevision.flatMap(x => metricRows('SESSION_MEASURED', rangeText, [creatorName(creatorOf(x.promotion_id)), x.promotion_id, x.revision_no, titleOf(x.promotion_id, x.revision_no)], x.counts, SELLER_METRICS)),
    ...[...bCreators].flatMap(([cid, c]) => metricRows('SYNTHETIC_BASELINE', rangeText, [creatorName(cid), '', '', ''], c, SELLER_METRICS)),
    ...b.byRevision.flatMap(x => metricRows('SYNTHETIC_BASELINE', rangeText, [creatorName(creatorOf(x.promotion_id)), x.promotion_id, x.revision_no, titleOf(x.promotion_id, x.revision_no)], x.counts, SELLER_METRICS)),
  ])
  const rowItem = (key: string, hook: Record<string, string>, title: string, c: Counts) => <li key={key} {...hook} className="rounded-xl bg-surface-raised p-3 text-xs"><span className="block text-sm font-semibold">{title}</span><span className="text-text-secondary">{line(c, SELLER_METRICS)}</span></li>
  return (
    <div data-performance>
      <div className="max-w-md"><RangeFields range={range} onChange={setRange} min={first} max={today} /></div>
      {!valid && <p role="alert" data-range-error className="mt-2 rounded-lg bg-danger-bg p-2 text-xs text-text-primary">The start date is after the end date: choose a valid range.</p>}
      <p data-freshness={bFresh} className="mt-3 text-xs text-text-secondary">Only {sellerName(sellerId)}'s registered referrals: no other Seller's data, no Buyer identities, no revenue, Orders, commissions or conversion. Generated {dayTime(now)} (simulated clock); baseline as of {dayTime(baselineWatermark(a))}.</p>
      {bFresh === 'STALE' && <p role="status" data-stale className="mt-2 rounded-lg bg-warning-bg p-2 text-xs text-text-primary">The baseline is more than a day old.</p>}
      <h2 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-text-muted">Measured in this session · by Creator</h2>
      <MeasuredNote />
      <ul className="mt-2 flex flex-col gap-2" data-perf-measured>
        {attributionUnavailable ? <li role="status" data-measured-state="unavailable" className="text-sm text-text-muted">Session measurement is unavailable.</li>
          : m.events === 0 ? <li role="status" data-measured-state="empty" className="text-sm text-text-muted">No measured Creator referrals in this range yet.</li>
          : m.byCreator.map(x => rowItem(x.creator_id, { 'data-perf-measured-creator': x.creator_id }, creatorName(x.creator_id), x.counts))}
      </ul>
      {m.byRevision.length > 0 && <ul className="mt-2 flex flex-col gap-2">{m.byRevision.map(x => rowItem(`${x.promotion_id}#${x.revision_no}`, { 'data-perf-measured-promotion': x.promotion_id }, `${titleOf(x.promotion_id, x.revision_no)} · revision ${x.revision_no}`, x.counts))}</ul>}
      <Excluded m={m} />
      <h2 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-text-muted">Synthetic baseline</h2>
      <p data-synthetic className="rounded-lg bg-warning-bg p-2.5 text-xs leading-snug text-text-primary">{a.label}. Counts are actions, not unique people, and never sales, Orders or revenue. {b.precision === 'DAY' ? 'Counted by exact Market-local day from the daily rows.' : 'Weeks overlapping the range are counted whole (weekly rows only).'}</p>
      <h3 className="mb-2 mt-3 text-[11px] font-semibold uppercase tracking-wider text-text-muted">By Creator</h3>
      <ul className="flex flex-col gap-2">
        {bCreators.size === 0 && <li className="text-sm text-text-muted">No Creator referral activity for this Seller in this range.</li>}
        {[...bCreators].map(([cid, c]) => rowItem(cid, { 'data-perf-creator': cid }, creatorName(cid), c))}
      </ul>
      <h3 className="mb-2 mt-3 text-[11px] font-semibold uppercase tracking-wider text-text-muted">By Promotion</h3>
      <ul className="flex flex-col gap-2">{b.byRevision.map(x => rowItem(`${x.promotion_id}#${x.revision_no}`, { 'data-perf-promotion': x.promotion_id }, `${titleOf(x.promotion_id, x.revision_no)} · revision ${x.revision_no}`, x.counts))}</ul>
      <div className="mt-5 flex flex-wrap items-center gap-3" data-seller-export>
        <Button variant="secondary" data-seller-export-csv disabled={!valid} onClick={() => downloadText(`adulis-creator-referrals-${sellerId.toLowerCase()}-${range.from}-${range.to}.csv`, csv())}>Download CSV</Button>
        <span className="text-[11px] text-text-muted">Private, aggregate counts only.</span>
      </div>
    </div>
  )
}
