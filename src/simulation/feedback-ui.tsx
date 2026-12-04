// COURIER-001 / COURIER-002: the Courier's pool pages and shared feedback, the Seller's Courier pool and shared-feedback view, and the Order-level comment
// piece. Tailwind classes, as the mobile apps and consoles use. Everything reads the one simulation store (store.tsx); the rules live in
// relationships.ts and feedback.ts. Shared comments and private relationship notes are different data in different sections with different labels.
import { useLayoutEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react'
import { Button } from '../components/ui/Button'
import { SimulationGate, usePrototypeMode } from '../prototype-mode'
import { WORLD, useSim } from './store'
import { canReceiveOffers, ordersOfCourier, type Party, type SimOrder } from './orders'
import { APPLICATION_STATE_LABEL, OP_LABEL, STATUS_LABEL, applicationsOf, classify, courierGate, courierOps, historyOf, inviteCandidates, opsFor, poolSections, privateNote, visibleRelationships, type CourierOp, type PoolStatus, type SellerCourierOp } from './relationships'
import { EXPERIMENT_LABEL, MAX_TEXT, SENTIMENTS, SENTIMENT_LABEL, TOPICS, TOPIC_LABEL, commentableOrders, commentsFor, isHidden, isPending, servedSellers, summary, type SimComment } from './feedback'
import { courierDelivery } from './courier-delivery'
import { Page } from '../sections/console/kit'
import { Msg, Section, etb, fmtAt, partyName, useRun } from './ui'
import { CourierSellerProfile } from './courier-seller-profile'
import { IconTruck, Pic } from '../sections/ShellHelpers'
import { initials } from '../demo-data'
import { liveSellerLogo } from '../demo-data/live'

const SENTIMENT_TONE: Record<string, string> = { POSITIVE: 'bg-success-bg text-text-primary', NEUTRAL: 'bg-surface-raised text-text-secondary', NEGATIVE: 'bg-danger-bg text-text-primary' }
const STATUS_TONE: Record<string, string> = { APPROVED: 'bg-success-bg text-text-primary', INVITED: 'bg-info-bg text-info', APPLIED: 'bg-brand-muted text-brand-dark', REJECTED: 'bg-danger-bg text-text-primary', SUSPENDED: 'bg-warning-bg text-text-primary', REMOVED: 'bg-danger-bg text-text-primary' }
const Pill = ({ tone, children, ...rest }: { tone: string; children: ReactNode } & HTMLAttributes<HTMLSpanElement>) => <span {...rest} className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${tone}`}>{children}</span>
/** The label every shared-feedback surface carries. */
export const ExperimentNote = () => <p data-experiment-label className="rounded-lg bg-warning-bg px-3 py-2 text-[11px] font-semibold leading-snug text-text-primary">{EXPERIMENT_LABEL}</p>

function History({ courierId, sellerId }: { courierId: string; sellerId: string }) {
  const { sim } = useSim()
  const events = historyOf(WORLD, sim, courierId, sellerId)
  if (!events.length) return <p className="mt-1 text-[11px] text-text-muted">No relationship events recorded.</p>
  return <ol data-rel-history className="mt-1 flex flex-col gap-0.5">{events.map((e, i) => <li key={i} className="text-[11px] text-text-secondary"><span className="font-semibold">{e.status === 'WITHDRAWN' ? 'Withdrawn' : STATUS_LABEL[e.status as PoolStatus] ?? e.status}</span> · {fmtAt(e.at)}{e.session && <span className="text-text-muted"> · this session</span>}</li>)}</ol>
}

// ---------- Courier app: Pools ----------
// COURIER-UX-02 (FR-041): relationships by status, eligible opportunities and history; no "Not available to you" list (poolSections). A Seller name opens its
// public-style profile; "View application" opens a read-only record. Nothing changes a status on opening: Apply, Withdraw and Accept invitation each ask for
// confirmation first, and the shared action layer (relationshipAction) re-checks current eligibility when confirmed.
const OP_TEXT: Record<CourierOp, { label: (n: string) => string; ask: (n: string) => string; yes: string; no: string }> = {
  APPLY: { label: n => `Apply to ${n}`, ask: n => `Send an application to ${n}'s Courier pool? It stays pending until ${n} decides.`, yes: 'Send application', no: 'Cancel' },
  WITHDRAW: { label: () => 'Withdraw application', ask: n => `Withdraw your application to ${n}? You can apply again later only while ${n} offers an opportunity.`, yes: 'Withdraw application', no: 'Keep application' },
  ACCEPT_INVITATION: { label: () => 'Accept invitation', ask: n => `Join ${n}'s Courier pool as an approved Courier?`, yes: 'Accept invitation', no: 'Not now' },
}
/** The Courier's permitted operations on one Seller, each behind an explicit confirmation. Used on the list rows, the application record and the profile. */
function CourierActions({ courierId, sellerId }: { courierId: string; sellerId: string }) {
  const { sim } = useSim()
  const { msg, run } = useRun()
  const [ask, setAsk] = useState<CourierOp | null>(null)
  const ops = courierOps(WORLD, sim, courierId, sellerId), name = WORLD.sellers[sellerId].name
  const actor: Party = { role: 'COURIER', id: courierId }
  const go = (op: CourierOp) => { setAsk(null); run({ type: op, actor, sellerId }) }
  return (
    <div data-courier-actions={sellerId}>
      {ask ? (
        <div role="group" aria-label={`Confirm: ${OP_TEXT[ask].label(name)}`} data-confirm={ask} className="mt-1.5 rounded-lg border border-border-strong bg-surface p-2.5 text-xs">
          <p className="leading-snug">{OP_TEXT[ask].ask(name)}</p>
          <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant={ask === 'WITHDRAW' ? 'destructive' : 'primary'} autoFocus data-confirm-yes style={{ height: 44 }} onClick={() => go(ask)}>{OP_TEXT[ask].yes}</Button><Button size="sm" variant="secondary" data-confirm-no style={{ height: 44 }} onClick={() => setAsk(null)}>{OP_TEXT[ask].no}</Button></div>
        </div>
      ) : ops.length > 0 && <div className="mt-1.5 flex flex-wrap gap-2">{ops.map(op => <Button key={op} size="sm" variant={op === 'WITHDRAW' ? 'secondary' : 'primary'} data-courier-action={op} style={{ height: 44 }} onClick={() => setAsk(op)}>{OP_TEXT[op].label(name)}</Button>)}</div>}
      <Msg msg={msg} />
    </div>
  )
}

const SECTIONS: { key: 'approved' | 'invited' | 'applied' | 'eligible' | 'history'; label: string; empty: string }[] = [
  { key: 'approved', label: 'Approved pools', empty: 'No approved pool yet.' },
  { key: 'invited', label: 'Invitations', empty: 'No invitation.' },
  { key: 'applied', label: 'Applications', empty: 'No pending application.' },
  { key: 'eligible', label: 'Eligible opportunities', empty: 'No open opportunity right now.' },
  { key: 'history', label: 'Suspended, removed, rejected or withdrawn', empty: 'Nothing here.' },
]
type PoolView = { kind: 'list' } | { kind: 'seller' | 'application'; sellerId: string }

/** The Courier's Seller pools (list, read-only application record, Seller profile). Keyed by Courier in the app, so switching accounts starts at the list. */
export function CourierPools({ courierId }: { courierId: string }) {
  const { simulation } = usePrototypeMode()
  const [view, setView] = useState<PoolView>({ kind: 'list' })
  const root = useRef<HTMLDivElement>(null), back = useRef({ top: 0, focus: '' })
  const scroller = () => root.current?.closest<HTMLElement>('.overflow-y-auto') ?? null
  const open = (v: PoolView, focus: string) => { back.current = { top: scroller()?.scrollTop ?? 0, focus }; setView(v) }
  // Back restores the list where it was and returns focus to the control that opened the detail; a detail opens at its top.
  useLayoutEffect(() => {
    const sc = scroller()
    if (!sc) return
    if (view.kind !== 'list') { sc.scrollTop = 0; root.current?.querySelector<HTMLElement>('[data-profile-back], [data-application-back]')?.focus({ preventScroll: true }); return }
    sc.scrollTop = back.current.top
    if (back.current.focus) root.current?.querySelector<HTMLElement>(back.current.focus)?.focus({ preventScroll: true })
  }, [view])
  const list = () => setView({ kind: 'list' })
  return (
    <div ref={root} data-courier-pools={courierId} data-pools-view={view.kind}>
      {view.kind === 'list' && <PoolList courierId={courierId} simulation={simulation} onSeller={id => open({ kind: 'seller', sellerId: id }, `[data-seller-link="${id}"]`)} onApplication={id => open({ kind: 'application', sellerId: id }, `[data-view-application="${id}"]`)} />}
      {view.kind === 'application' && <ApplicationRecord courierId={courierId} sellerId={view.sellerId} onBack={list} onSeller={() => setView({ kind: 'seller', sellerId: view.sellerId })} />}
      {view.kind === 'seller' && <CourierSellerProfile sellerId={view.sellerId} onBack={list}><Relationship courierId={courierId} sellerId={view.sellerId} simulation={simulation} onApplication={() => setView({ kind: 'application', sellerId: view.sellerId })} /></CourierSellerProfile>}
    </div>
  )
}

function PoolList({ courierId, simulation, onSeller, onApplication }: { courierId: string; simulation: boolean; onSeller: (id: string) => void; onApplication: (id: string) => void }) {
  const { sim } = useSim()
  const c = WORLD.couriers[courierId]
  const sections = poolSections(WORLD, sim, courierId)
  const members = sections.approved.length + sections.invited.length + sections.applied.length + sections.history.filter(r => r.status).length
  return (
    <div className="flex flex-col gap-3 p-4">
      <p className="text-xs text-text-muted">{c.name} ({courierId}) · {c.verification === 'VERIFIED' ? 'Verified' : `Verification ${c.verification.toLowerCase()}`} · {members} Seller relationship{members === 1 ? '' : 's'}. Tap a Seller to see its public profile. {simulation ? '' : 'Relationship records are prototype data; delivery offers and compensation belong to the internal simulation.'}</p>
      {c.verification !== 'VERIFIED' && <div data-verification-restriction className="rounded-xl border border-warning bg-warning-bg p-3 text-xs"><span className="font-semibold">Verification {c.verification.toLowerCase()}.</span> You cannot apply to a Seller, accept an invitation or receive a Delivery Offer until Adulis verifies you.</div>}
      {SECTIONS.map(g => {
        const rows = sections[g.key]
        return (
          <Section key={g.key} title={`${g.label} · ${rows.length}`} hint={g.key === 'eligible' ? 'Active Sellers offering Courier Delivery in your coverage that declared an opportunity you qualify for.' : undefined}>
            {rows.length === 0 ? <p className="text-xs text-text-muted" data-pool-empty={g.key}>{g.empty}</p> : (
              <ul className="flex flex-col gap-2">{rows.map(r => <PoolRow key={r.sellerId} courierId={courierId} sellerId={r.sellerId} group={g.key} status={r.status} detail={r.detail} simulation={simulation} onSeller={onSeller} onApplication={onApplication} />)}</ul>
            )}
          </Section>
        )
      })}
    </div>
  )
}

function PoolRow({ courierId, sellerId, group, status, detail, simulation, onSeller, onApplication }: { courierId: string; sellerId: string; group: string; status: PoolStatus | null; detail: string; simulation: boolean; onSeller: (id: string) => void; onApplication: (id: string) => void }) {
  const { sim } = useSim()
  const s = WORLD.sellers[sellerId], comp = WORLD.opportunities[`${courierId}|${sellerId}`]?.compensation
  const offers = canReceiveOffers(WORLD, sim, courierId, sellerId), off = courierDelivery(s, sim) // COURIER-FIX-01: a relationship is history; current Courier Delivery decides what is possible now
  const apps = applicationsOf(WORLD, sim, courierId, sellerId)
  const note = status ? privateNote(WORLD, { role: 'COURIER', id: courierId }, courierId, sellerId) : null
  return (
    <li data-pool-row={sellerId} data-pool-group={group} data-pool-status={status ?? undefined} className="rounded-lg bg-surface-raised p-2.5 text-xs">
      <div className="flex items-center gap-2">
        <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg bg-brand-muted text-[11px] font-bold text-brand-dark"><Pic src={liveSellerLogo(sellerId)} alt="">{initials(s.name)}</Pic></span>
        <span className="min-w-0 flex-1">
          <button type="button" onClick={() => onSeller(sellerId)} data-seller-link={sellerId} className="min-h-11 text-left text-sm font-semibold text-brand-text underline decoration-1 underline-offset-2">{s.name}</button>
          <span className="block text-text-muted"><span className="font-mono">{sellerId}</span> · {s.city}{simulation && comp ? ` · simulated compensation ${etb(comp)} (simulation only)` : ''}</span>
        </span>
        {status ? <Pill tone={STATUS_TONE[status]} data-status-pill>{STATUS_LABEL[status]}</Pill> : group === 'eligible' ? <Pill tone="bg-brand-muted text-brand-dark">Can apply</Pill> : apps.length ? <Pill tone="bg-surface text-text-secondary">{APPLICATION_STATE_LABEL[apps.at(-1)!.state]}</Pill> : null}
      </div>
      {group === 'eligible' && <div className="mt-1 text-text-muted">{detail}</div>}
      {status === 'APPROVED' && simulation && <div data-can-receive={offers.ok} className="mt-1">{offers.ok ? 'Can receive this Seller\'s offers now.' : `Cannot receive offers now: ${offers.reason}.`}</div>}
      {status && !off.eligible && <div data-seller-courier-off={off.code} className="mt-1 rounded bg-warning-bg px-2 py-1 text-[11px] font-semibold">On hold: {off.reason}. The relationship and its history are kept.</div>}
      <CourierActions courierId={courierId} sellerId={sellerId} />
      {apps.length > 0 && <button type="button" onClick={() => onApplication(sellerId)} data-view-application={sellerId} className="mt-1 min-h-11 font-semibold text-brand-text">View application{apps.length > 1 ? `s (${apps.length})` : ''} ›</button>}
      {group !== 'eligible' && <details className="mt-1.5"><summary className="cursor-pointer font-semibold text-brand-text">Relationship history</summary><History courierId={courierId} sellerId={sellerId} /></details>}
      {note && <p data-private-note className="mt-1.5 rounded bg-surface p-1.5 text-[11px] text-text-secondary"><span className="font-semibold">Private relationship note</span> (visible to you only, not to other Sellers or Buyers): {note}</p>}
    </li>
  )
}

/** The Courier's relationship with one Seller, on its profile: status, application, history, the private note (this Courier's only) and the permitted actions. */
function Relationship({ courierId, sellerId, simulation, onApplication }: { courierId: string; sellerId: string; simulation: boolean; onApplication: () => void }) {
  const { sim } = useSim()
  const cl = classify(WORLD, sim, courierId, sellerId), apps = applicationsOf(WORLD, sim, courierId, sellerId)
  const note = privateNote(WORLD, { role: 'COURIER', id: courierId }, courierId, sellerId)
  const offers = canReceiveOffers(WORLD, sim, courierId, sellerId), off = courierDelivery(WORLD.sellers[sellerId], sim)
  return (
    <Section title="Your Courier relationship">
      <div data-profile-relationship={cl.status ?? cl.group} className="text-xs">
        <div className="flex flex-wrap items-center gap-2">{cl.status ? <Pill tone={STATUS_TONE[cl.status]} data-status-pill>{STATUS_LABEL[cl.status]}</Pill> : <span className="font-semibold">{cl.group === 'ELIGIBLE' ? 'No relationship yet: you can apply' : 'No current relationship'}</span>}</div>
        {!cl.status && cl.group !== 'ELIGIBLE' && <p className="mt-1 text-text-muted">{cl.detail}.</p>}
        {cl.status === 'APPROVED' && simulation && <p data-can-receive={offers.ok} className="mt-1">{offers.ok ? 'Can receive this Seller\'s offers now.' : `Cannot receive offers now: ${offers.reason}.`}</p>}
        {cl.status && !off.eligible && <p data-seller-courier-off={off.code} className="mt-1 rounded bg-warning-bg px-2 py-1 text-[11px] font-semibold">On hold: {off.reason}. The relationship and its history are kept.</p>}
        <CourierActions courierId={courierId} sellerId={sellerId} />
        {apps.length > 0 && <button type="button" onClick={onApplication} data-view-application={sellerId} className="mt-1 min-h-11 font-semibold text-brand-text">View application{apps.length > 1 ? `s (${apps.length})` : ''} ›</button>}
        <details className="mt-1.5"><summary className="cursor-pointer font-semibold text-brand-text">Relationship history</summary><History courierId={courierId} sellerId={sellerId} /></details>
        {note && <p data-private-note className="mt-1.5 rounded bg-surface-raised p-1.5 text-[11px] text-text-secondary"><span className="font-semibold">Private relationship note</span> (visible to you only, not to other Sellers or Buyers): {note}</p>}
      </div>
    </Section>
  )
}

/** A read-only application record: opening it never submits, withdraws, deletes, accepts or hides anything. Withdraw stays an explicit, confirmed action. */
function ApplicationRecord({ courierId, sellerId, onBack, onSeller }: { courierId: string; sellerId: string; onBack: () => void; onSeller: () => void }) {
  const { sim } = useSim()
  const apps = applicationsOf(WORLD, sim, courierId, sellerId), s = WORLD.sellers[sellerId]
  const latest = apps.at(-1)
  return (
    <div data-application-record={latest?.id ?? 'none'} data-application-state={latest?.state}>
      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        <button type="button" onClick={onBack} aria-label="Back to Pools" data-application-back className="flex h-11 min-w-11 items-center justify-center rounded-full bg-surface-raised px-3 text-sm font-semibold text-text-secondary">‹ Pools</button>
        <span className="truncate text-sm font-semibold">Application to {s.name}</span>
      </div>
      <div className="flex flex-col gap-3 p-4">
        {!latest ? <p className="text-sm text-text-muted">No application to {s.name} is recorded.</p> : apps.slice().reverse().map((a, i) => (
          <Section key={a.id} title={i === 0 ? 'Latest application' : 'Earlier application'}>
            <dl data-application={a.id} className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
              <dt className="text-text-muted">Application</dt><dd className="font-mono font-semibold" data-application-id>{a.id}</dd>
              <dt className="self-center text-text-muted">Seller</dt><dd className="flex flex-wrap items-center gap-1"><button type="button" onClick={onSeller} data-seller-link={sellerId} className="font-semibold text-brand-text underline decoration-1 underline-offset-2">{s.name}</button> <span className="font-mono text-text-muted">{sellerId}</span></dd>
              <dt className="text-text-muted">State</dt><dd><Pill tone={a.state === 'PENDING' ? STATUS_TONE.APPLIED : a.state === 'APPROVED' ? STATUS_TONE.APPROVED : a.state === 'REJECTED' ? STATUS_TONE.REJECTED : 'bg-surface-raised text-text-secondary'} data-application-state-pill>{APPLICATION_STATE_LABEL[a.state]}</Pill></dd>
              <dt className="text-text-muted">Submitted</dt><dd data-application-submitted>{fmtAt(a.submittedAt)}{a.session ? ' · this session' : ''}</dd>
              <dt className="text-text-muted">{a.state === 'PENDING' ? 'Status' : 'Decided'}</dt><dd data-application-decided>{a.decidedAt ? fmtAt(a.decidedAt) : 'Not decided yet'}</dd>
              <dt className="text-text-muted">Reason</dt><dd data-application-reason>{a.reason}</dd>
            </dl>
          </Section>
        ))}
        <p className="text-[11px] text-text-muted">Viewing an application changes nothing. Only you can withdraw a pending application, and only {s.name}'s Owner or an Admin decides it.</p>
        <CourierActions courierId={courierId} sellerId={sellerId} />
      </div>
    </div>
  )
}

// ---------- shared comments ----------
function CommentCard({ c, seller, own, children }: { c: SimComment; seller: boolean; own: boolean; children?: ReactNode }) {
  const pending = isPending(c)
  return (
    <li data-comment={c.id} data-comment-sentiment={c.sentiment} data-comment-moderation={c.moderation} className="rounded-lg bg-surface-raised p-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <Pill tone={SENTIMENT_TONE[c.sentiment]}>{SENTIMENT_LABEL[c.sentiment]}</Pill>
        <span className="font-semibold">{TOPIC_LABEL[c.topic] ?? c.topic}</span>
        {pending ? <Pill tone="bg-warning-bg text-text-primary" data-pending>Pending moderation · not counted</Pill> : isHidden(c) ? <Pill tone="bg-danger-bg text-text-primary" data-hidden>Hidden by moderation · not counted</Pill> : <Pill tone="bg-success-bg text-text-primary">Visible</Pill>}
      </div>
      <p className="mt-1 text-sm leading-snug">{c.text}</p>
      <p className="mt-1 text-[11px] text-text-muted">{seller ? (own ? 'Your comment' : 'Another Seller') : `${partyName(c.sellerId)} (${c.sellerId})`}{!seller || own ? ` · Order ${c.orderId}` : ''} · {fmtAt(c.createdAt)}{!seller && ` · ${pending ? 'Not shared yet' : 'Shared with eligible Sellers'}`}</p>
      {children}
    </li>
  )
}
function Summary({ rows }: { rows: SimComment[] }) {
  const sum = summary(rows)
  return (
    <div data-comment-summary className="flex flex-wrap items-center gap-1.5 text-[11px]">
      <Pill tone={SENTIMENT_TONE.POSITIVE}>Positive {sum.positive}</Pill><Pill tone={SENTIMENT_TONE.NEUTRAL}>Neutral {sum.neutral}</Pill><Pill tone={SENTIMENT_TONE.NEGATIVE}>Negative {sum.negative}</Pill>
      <span className="text-text-muted">{sum.total} visible comment{sum.total === 1 ? '' : 's'}{sum.pending ? ` · ${sum.pending} pending moderation, not counted` : ''}</span>
    </div>
  )
}

/** The Courier's own shared feedback: grouped counts, filters, each comment with its Seller, Order link and moderation state. Simulation only. */
export function CourierFeedback({ courierId, onOpenOrder }: { courierId: string; onOpenOrder: (orderId: string) => void }) {
  const { simulation } = usePrototypeMode()
  if (!simulation) return <SimulationGate title="Courier feedback" compact>Shared Courier feedback is an internal-simulation experiment: it comes from simulated Orders, so there is none in the current MVP.</SimulationGate>
  return <CourierFeedbackBody courierId={courierId} onOpenOrder={onOpenOrder} />
}
function CourierFeedbackBody({ courierId, onOpenOrder }: { courierId: string; onOpenOrder: (orderId: string) => void }) {
  const { sim } = useSim()
  const [sentiment, setSentiment] = useState('ALL'), [topic, setTopic] = useState('ALL')
  const all = commentsFor(sim, { role: 'COURIER', id: courierId }, courierId)
  const shown = all.filter(c => (sentiment === 'ALL' || (sentiment === 'PENDING' ? isPending(c) : c.sentiment === sentiment && !isPending(c))) && (topic === 'ALL' || c.topic === topic))
  const sel = 'block h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm'
  return (
    <div data-courier-feedback={courierId} className="flex flex-col gap-3 p-4">
      <ExperimentNote />
      <p className="text-xs text-text-muted">Comments Sellers wrote about deliveries you made, each tied to its simulated Order. There are no ratings. They are separate from your private relationship notes, which are in Pools.</p>
      <Summary rows={all} />
      <div className="grid grid-cols-2 gap-2">
        <div><label htmlFor="fb-sentiment" className="mb-1 block text-xs font-semibold text-text-secondary">Sentiment</label><select id="fb-sentiment" value={sentiment} onChange={e => setSentiment(e.target.value)} className={sel}><option value="ALL">All</option>{SENTIMENTS.map(s => <option key={s} value={s}>{SENTIMENT_LABEL[s]}</option>)}<option value="PENDING">Pending moderation</option></select></div>
        <div><label htmlFor="fb-topic" className="mb-1 block text-xs font-semibold text-text-secondary">Topic</label><select id="fb-topic" value={topic} onChange={e => setTopic(e.target.value)} className={sel}><option value="ALL">All topics</option>{TOPICS.map(t => <option key={t} value={t}>{TOPIC_LABEL[t]}</option>)}</select></div>
      </div>
      <p data-comment-count className="text-xs text-text-muted">{shown.length} of {all.length} comments</p>
      {shown.length === 0 ? <p className="py-6 text-center text-sm text-text-muted">No comments match.</p> : (
        <ul className="flex flex-col gap-2">{shown.map(c => <CommentCard key={c.id} c={c} seller={false} own={false}><button type="button" onClick={() => onOpenOrder(c.orderId)} data-comment-order={c.orderId} className="mt-1 min-h-7 text-[11px] font-semibold text-brand-text">Open Order {c.orderId}</button></CommentCard>)}</ul>
      )}
    </div>
  )
}

// ---------- the Order-level comment (Seller composer, Seller and Courier view) ----------
export function OrderFeedback({ order: o, actor }: { order: SimOrder; actor: Party }) {
  const { simulation } = usePrototypeMode()
  const { sim } = useSim()
  const { msg, run } = useRun()
  const [sentiment, setSentiment] = useState<string>('POSITIVE'), [topic, setTopic] = useState<string>('RELIABILITY'), [text, setText] = useState('')
  if (!simulation || !o.assignedCourier || (actor.role !== 'SELLER' && actor.role !== 'COURIER')) return null
  const comment = Object.values(sim.comments).find(c => c.orderId === o.id)
  const visible = comment && commentsFor(sim, actor, o.assignedCourier).some(c => c.id === comment.id)
  const canWrite = actor.role === 'SELLER' && actor.id === o.sellerId && commentableOrders(sim, o.sellerId).some(x => x.id === o.id)
  if (!visible && !canWrite) return null
  const sel = 'mt-1 block h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm'
  return (
    <Section title="Courier feedback (shared)" hint={EXPERIMENT_LABEL}>
      {visible && <ul data-order-comment><CommentCard c={comment!} seller={actor.role === 'SELLER'} own={comment!.sellerId === actor.id} /></ul>}
      {canWrite && (
        <div data-comment-composer className="grid gap-2">
          <p className="text-xs text-text-muted">The Courier served this finished Order, so you can leave one short factual comment about {partyName(o.assignedCourier)}. It starts pending moderation. No stars, no rating.</p>
          <div><label htmlFor={`cc-s-${o.id}`} className="text-xs font-semibold text-text-secondary">Sentiment</label><select id={`cc-s-${o.id}`} value={sentiment} onChange={e => setSentiment(e.target.value)} className={sel}>{SENTIMENTS.map(s => <option key={s} value={s}>{SENTIMENT_LABEL[s]}</option>)}</select></div>
          <div><label htmlFor={`cc-t-${o.id}`} className="text-xs font-semibold text-text-secondary">Topic</label><select id={`cc-t-${o.id}`} value={topic} onChange={e => setTopic(e.target.value)} className={sel}>{TOPICS.map(t => <option key={t} value={t}>{TOPIC_LABEL[t]}</option>)}</select></div>
          <div><label htmlFor={`cc-x-${o.id}`} className="text-xs font-semibold text-text-secondary">Comment ({text.length}/{MAX_TEXT})</label><textarea id={`cc-x-${o.id}`} value={text} onChange={e => setText(e.target.value)} maxLength={MAX_TEXT + 50} rows={3} className="mt-1 block w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm" /></div>
          <div><Button variant="secondary" size="md" onClick={() => { const r = run({ type: 'COMMENT', actor, orderId: o.id, sentiment, topic, text }); if (r.ok) setText('') }}>Add comment</Button></div>
        </div>
      )}
      <Msg msg={msg} />
    </Section>
  )
}

// ---------- Seller Console: Couriers page on the marketplace dataset ----------
const SELLER_GROUPS: { label: string; statuses: PoolStatus[] }[] = [
  { label: 'Approved', statuses: ['APPROVED'] }, { label: 'Applications', statuses: ['APPLIED'] }, { label: 'Invitations', statuses: ['INVITED'] }, { label: 'Suspended, removed or rejected', statuses: ['SUSPENDED', 'REMOVED', 'REJECTED'] },
]
export function SellerCouriers({ sellerId, onOpenSetup }: { sellerId: string; onOpenSetup?: () => void }) {
  const { sim } = useSim()
  const { simulation } = usePrototypeMode()
  const { msg, run } = useRun()
  const viewer = { role: 'SELLER' as const, id: sellerId }
  // DEMO-002 (OB-12): the Console acts as the Seller's Owner unless another team member is chosen; the permission model (src/marketplace/permissions.ts) decides.
  const team = Object.values(WORLD.members).filter(m => m.sellerId === sellerId)
  const [member, setMember] = useState(() => (team.find(m => m.status === 'OWNER_RELATIONSHIP') ?? team[0])?.id ?? '')
  // COURIER-GATE-01 (FR-040): the page is always reachable; reading it changes nothing. While the Seller does not offer Courier Delivery (COURIER-FIX-01, direct access
  // included) it shows the blocked state and keeps only history and the closing operations (reject, suspend, remove); the shared action layer refuses the rest.
  const gate = courierGate(WORLD, sim, sellerId, member), off = gate.verdict, canView = gate.view.allowed
  const owner = team.find(m => m.status === 'OWNER_RELATIONSHIP')
  const act = (courierId: string, op: SellerCourierOp) => run({ type: 'SELLER_COURIER', actor: { role: 'SELLER', id: sellerId }, member, courierId, op })
  const candidates = inviteCandidates(WORLD, sim, sellerId)
  const mine = visibleRelationships(WORLD, sim, viewer)
  const seller = WORLD.sellers[sellerId]
  const served = Object.values(WORLD.couriers).filter(c => servedSellers(sim, c.id).has(sellerId))
  return (
    <div data-seller-couriers={sellerId}>
      <Page title="Couriers" subtitle={`Private Courier relationships for ${seller.name} only. No other Seller's relationships appear here. Approving, rejecting, inviting, suspending and removing a Courier are session actions for the Owner or an Admin.`}>
      <div className="grid gap-4">
        <div className="rounded-2xl border border-border bg-surface p-4">
          <label htmlFor="couriers-actor" className="text-xs font-semibold text-text-secondary">Acting as (prototype)</label>
          <select id="couriers-actor" data-couriers-actor value={member} onChange={e => setMember(e.target.value)} className="mt-1 block h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm">{team.map(m => <option key={m.id} value={m.id}>{m.name} · {m.roles.join(' + ').replace(/_/g, ' ').toLowerCase()} · {m.status === 'OWNER_RELATIONSHIP' ? 'owner' : m.status.toLowerCase()}</option>)}</select>
          <Msg msg={msg} />
        </div>
        {!canView && <div role="status" data-couriers-not-permitted={gate.view.allowed ? '' : gate.view.code} className="rounded-2xl border border-border bg-surface p-6 text-center text-sm"><div className="font-semibold">Couriers are not available to this team member</div><p className="mt-1 text-xs text-text-secondary">{gate.view.allowed ? '' : gate.view.message}</p></div>}
        {canView && !off.eligible && (
          <section role="status" aria-labelledby="courier-gate-title" data-courier-off={off.code} data-courier-gate className="flex flex-col items-center rounded-2xl border border-border bg-surface px-6 py-10 text-center">
            <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-raised text-text-secondary"><IconTruck size={26} /></span>
            <h2 id="courier-gate-title" className="mt-4 font-display text-xl font-semibold">{off.code === 'COURIER_DELIVERY_OFF' ? 'Courier Delivery is off' : 'Courier services are not available'}</h2>
            <p data-gate-message className="mt-2 max-w-md text-sm leading-relaxed text-text-secondary">{off.code === 'COURIER_DELIVERY_OFF' ? 'Enable Courier Delivery in fulfilment settings to use Courier pools and services.' : `${off.reason}.`}</p>
            {gate.canEnable.allowed && onOpenSetup ? <div className="mt-4"><Button data-gate-settings onClick={onOpenSetup}>Open fulfilment settings</Button></div>
              : off.code === 'COURIER_DELIVERY_OFF' && <p data-gate-contact-owner className="mt-4 max-w-md rounded-xl bg-surface-raised px-4 py-3 text-xs leading-relaxed text-text-secondary">Only the Owner or an Admin can turn on Courier Delivery. Contact the Owner{owner && owner.id !== member ? ` (${owner.name})` : ''} to enable it.</p>}
            {mine.length > 0 && <p className="mt-4 max-w-md text-xs text-text-muted">Existing Courier relationships and their history are kept below, read-only: no Courier can be approved, invited or reinstated and no offer sent until Courier Delivery is on. Turning it on approves nobody.</p>}
          </section>
        )}
        {canView && off.eligible && mine.length === 0 && <p data-no-pool className="rounded-2xl border border-dashed border-border-strong bg-surface p-6 text-center text-sm text-text-muted">{seller.name} has no Courier relationships{seller.lifecycle !== 'ACTIVE' ? ` (the Seller is ${seller.lifecycle.toLowerCase()})` : ''}.</p>}
        {SELLER_GROUPS.map(g => {
          const rows = mine.filter(r => g.statuses.includes(r.status!))
          if (!rows.length || !canView) return null
          return (
            <section key={g.label} className="rounded-2xl border border-border bg-surface p-4"><h2 className="font-display text-lg font-semibold">{g.label} · {rows.length}</h2>
              <ul className="mt-2 divide-y divide-border">{rows.map(r => {
                const c = WORLD.couriers[r.courierId], offers = canReceiveOffers(WORLD, sim, r.courierId, sellerId), last = historyOf(WORLD, sim, r.courierId, sellerId).at(-1)
                return (
                  <li key={r.courierId} data-seller-pool-row={r.courierId} data-pool-status={r.status} className="py-2.5 text-sm">
                    <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{c.name}</span><span className="font-mono text-xs text-text-muted">{c.id}</span><Pill tone={STATUS_TONE[r.status!]}>{STATUS_LABEL[r.status!]}</Pill></div>
                    <div className="text-xs text-text-muted">{c.vehicle} · {c.verification === 'VERIFIED' ? 'Verified' : `Verification ${c.verification.toLowerCase()}`} · covers {c.cities.join(', ')}{last ? ` · ${STATUS_LABEL[last.status as PoolStatus] ?? last.status} ${fmtAt(last.at)}` : ''}</div>
                    {r.status === 'APPROVED' && simulation && <div data-can-receive={offers.ok} className="text-xs text-text-secondary">{offers.ok ? 'Can receive an offer now.' : `Cannot receive an offer now: ${offers.reason}.`}</div>}
                    <div className="mt-1.5 flex flex-wrap gap-2">{opsFor(r.status, off.eligible).map(op => <Button key={op} variant={op === 'APPROVE' || op === 'REINSTATE' ? 'primary' : 'secondary'} size="sm" data-courier-op={op} onClick={() => act(r.courierId, op)}>{OP_LABEL[op]}</Button>)}</div>
                  </li>
                )
              })}</ul>
            </section>
          )
        })}
        {canView && off.eligible && <section data-invite-candidates className="rounded-2xl border border-border bg-surface p-4"><h2 className="font-display text-lg font-semibold">Invite a Courier · {candidates.length}</h2>
          <p className="mt-1 text-xs text-text-muted">Couriers {seller.name} does not work with now. Only a VERIFIED Courier who covers {seller.city} can be invited. The Courier accepts in their app.</p>
          <ul className="mt-2 divide-y divide-border">{candidates.map(k => { const c = WORLD.couriers[k.courierId]; return (
            <li key={k.courierId} data-candidate={k.courierId} className="flex flex-wrap items-center gap-2 py-2.5 text-sm"><span className="font-semibold">{c.name}</span><span className="font-mono text-xs text-text-muted">{c.id}</span><span className="text-xs text-text-muted">{k.status ? `${STATUS_LABEL[k.status]} · ` : ''}{k.blocker ?? 'Can be invited'}</span><span className="flex-1" /><Button variant="secondary" size="sm" data-courier-op="INVITE" onClick={() => act(k.courierId, 'INVITE')}>Invite</Button></li>
          ) })}</ul>
        </section>}
        {canView && (off.eligible || served.length > 0) && <section className="rounded-2xl border border-border bg-surface p-4" data-seller-feedback>
          <h2 className="font-display text-lg font-semibold">Shared Courier feedback</h2>
          {!simulation ? <p className="mt-2 text-sm text-text-muted">Shared Courier feedback comes from simulated Orders, so it is part of the internal simulation. There is none in the current MVP.</p> : (
            <div className="mt-2 flex flex-col gap-3">
              <ExperimentNote />
              <p className="text-xs text-text-muted">Comments about Couriers that served {seller.name}. You see shared comments that moderation has cleared, plus your own pending ones. A new comment is written on the Order it is about. These are separate from the relationship status above, which stays private.</p>
              {served.length === 0 && <p data-no-served className="text-sm text-text-muted">No Courier has served {seller.name} yet, so there is no shared feedback to show.</p>}
              {served.map(c => {
                const rows = commentsFor(sim, viewer, c.id), nOrders = ordersOfCourier(sim, c.id).filter(o => o.sellerId === sellerId).length
                return (
                  <div key={c.id} data-feedback-courier={c.id} className="rounded-xl border border-border p-3">
                    <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{c.name}</span><span className="font-mono text-xs text-text-muted">{c.id}</span><span className="text-xs text-text-muted">served {nOrders} of your Order{nOrders === 1 ? '' : 's'}</span></div>
                    <div className="mt-2"><Summary rows={rows} /></div>
                    {rows.length === 0 ? <p className="mt-2 text-xs text-text-muted">No shared comments yet.</p> : <ul className="mt-2 flex flex-col gap-2">{rows.map(x => <CommentCard key={x.id} c={x} seller own={x.sellerId === sellerId} />)}</ul>}
                  </div>
                )
              })}
            </div>
          )}
        </section>}
      </div>
      </Page>
    </div>
  )
}

