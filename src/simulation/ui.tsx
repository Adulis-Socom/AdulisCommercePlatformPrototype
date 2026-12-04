// SIM-001 / SIM-002: the shared Order, Handoff and Courier-offer pieces every marketplace surface renders from the one simulation store
// (Seller Console, Seller Companion, Buyer, Courier). Tailwind classes, as the mobile apps and consoles use. Everything here sits inside the
// "Internal simulation" label (SimBar) and is reached only when the prototype mode is the simulation.
import { useState, type ReactNode } from 'react'
import { Button } from '../components/ui/Button'
import { Thumb } from '../sections/console/kit'
import { productPhotoUrls } from '../marketplace/assets'
import { ownerOf, useSim, WORLD } from './store'
import { useCreators } from '../creator/store'
import { exportSession } from '../persistence'
import { notify } from '../toast'
import { courierDelivery } from './courier-delivery'
import { OrderFeedback } from './feedback-ui'
import { OrderReview, ReviewChip } from './reviews-ui'
import { Pic } from '../sections/ShellHelpers'
import { portraitUrl } from '../marketplace/assets'
import { initials } from '../demo-data'
import {
  ASSIGNED_ELSEWHERE, CRED_TTL_MIN, FAIL_REASONS, MODES, MODE_LABEL, STAGE_LABEL, STATUS_LABEL, countItems, credentialState, currentCredential, custody, expectedHandoff, isoAt,
  offerAllPlan, offersOf, sameItems, scenarioStatus, type Action, type HandoffItem, type Party, type SimLine, type SimOrder, type Stage, type Status,
} from './orders'

export const etb = (n: number) => `ETB ${n.toLocaleString('en-US')}`
/** ASSET-IMPORT-03: an Order line shows the Product's supplied photograph (historical Orders keep the seeded record, not the Seller's later edits). */
const linePhoto = (productId: string | undefined) => (productId ? productPhotoUrls(productId, 'thumb')[0] : undefined)
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const fmtAt = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}, ${iso.slice(11, 16)}`
export const partyName = (id: string) => WORLD.sellers[id]?.name ?? WORLD.buyers[id]?.name ?? WORLD.couriers[id]?.name ?? id
const roleOf = (id: string) => (id.startsWith('DS-') ? 'Seller' : id.startsWith('BY-') ? 'Buyer' : 'Courier')

/** Runs a simulation action and keeps the outcome (accepted or refused, with the reason) to show beside the control. */
export function useRun() {
  const { act } = useSim()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  return { msg, run: (a: Action) => { const r = act(a); setMsg(r.ok ? { ok: true, text: r.note } : { ok: false, text: r.reason }); return r } }
}
export function Msg({ msg }: { msg: { ok: boolean; text: string } | null }) {
  if (!msg) return null
  return <div role={msg.ok ? 'status' : 'alert'} data-sim-result={msg.ok ? 'ok' : 'refused'} className={`mt-2 rounded-lg px-3 py-2 text-xs leading-snug ${msg.ok ? 'bg-success-bg text-text-primary' : 'bg-danger-bg text-text-primary'}`}>{msg.ok ? '' : 'Refused: '}{msg.text}</div>
}

/** The persistent label, the simulated clock (advanced only by the buttons here) and the Reset control. Rendered above the scrolling area, so it never scrolls away. */
export function SimBar() {
  const { sim, act, reset } = useSim()
  const creators = useCreators() // CRE-IDENTITY-01: the one Reset control also clears the Creator session log
  return (
    <div role="region" aria-label="Internal simulation" className="sticky top-0 z-20 flex-shrink-0 border-b border-warning bg-warning-bg px-3 py-2 text-[11px] leading-snug text-text-primary">
      <div><span className="font-mono font-bold">INTERNAL SIMULATION</span> <span className="text-text-secondary">Orders, paid labels, offers and Courier compensation are simulated. No payment, stock or Cart effect.</span></div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <span data-sim-clock className="font-mono">Simulated time {fmtAt(isoAt(sim.now))} (+{sim.now} min)</span>
        <span className="font-semibold">Advance simulated time</span>
        {[5, 15].map(m => <button key={m} type="button" aria-label={`Advance simulated time by ${m} minutes`} onClick={() => act({ type: 'ADVANCE_TIME', minutes: m })} className="min-h-7 rounded-full bg-surface px-2.5 font-semibold text-brand-text">+{m} min</button>)}
        <button type="button" onClick={() => { reset(); creators?.reset(); notify({ kind: 'info', message: 'Simulation and Creator session reset to the seeded demo data.' }) }} className="min-h-7 rounded-full bg-surface px-2.5 font-semibold text-danger">Reset simulation</button>
        {/* STAB-003: the same scope as Reset, downloaded as JSON before (or instead of) clearing it. No network. */}
        <button type="button" data-export-simulation onClick={() => exportSession(['simulation', 'creator', 'attribution'], 'adulis-simulation')} className="min-h-7 rounded-full bg-surface px-2.5 font-semibold text-brand-text">Export session</button>
      </div>
    </div>
  )
}

const TONE: Partial<Record<Status, string>> = { COMPLETED: 'bg-success-bg text-text-primary', CANCELLED: 'bg-danger-bg text-text-primary', DELIVERY_FAILED: 'bg-danger-bg text-text-primary', RETURNED_TO_SELLER: 'bg-warning-bg text-text-primary', PAID: 'bg-brand-muted text-brand-dark', PREPARING: 'bg-brand-muted text-brand-dark' }
export function StatusPill({ status }: { status: Status }) {
  return <span data-status={status} className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${TONE[status] ?? 'bg-info-bg text-info'}`}>{STATUS_LABEL[status]}</span>
}

export const itemsOf = (orderId: string, lines: Record<string, { name: string; quantity: number }[]>) => (lines[orderId] ?? []).map(l => `${l.name}${l.quantity > 1 ? ` × ${l.quantity}` : ''}`).join(', ')

export function OrderRows({ orders, onOpen, who }: { orders: SimOrder[]; onOpen: (id: string) => void; who: 'buyer' | 'seller' }) {
  const { sim } = useSim()
  if (!orders.length) return <p className="px-4 py-10 text-center text-sm text-text-muted">No Orders here.</p>
  return (
    <ul className="divide-y divide-border">
      {orders.map(o => (
        <li key={o.id}>
          <button type="button" onClick={() => onOpen(o.id)} data-order-row={o.id} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-surface-raised">
            <Thumb src={linePhoto(sim.lines[o.id]?.[0]?.productId)} label={itemsOf(o.id, sim.lines) || o.id} className="h-11 w-11" />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs font-semibold">{o.id}</span><StatusPill status={o.status} />{who === 'buyer' && <ReviewChip orderId={o.id} />}</span>
              <span className="mt-1 block truncate text-sm font-semibold">{itemsOf(o.id, sim.lines)}</span>
              <span className="block text-xs text-text-muted">{who === 'seller' ? partyName(o.buyerId) : partyName(o.sellerId)} · {MODE_LABEL[o.mode]} · {fmtAt(o.paidAt)}</span>
            </span>
            {/* BUYER-010: the Buyer's total says it is simulated; the Seller Console's rows keep their own wording. */}
            <span className="flex-shrink-0 text-right"><span className="block text-sm font-semibold">{etb(o.total)}</span>{who === 'buyer' && <span className="block text-[10px] text-text-muted">simulated total</span>}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export function Section({ title, children, hint }: { title: string; children: ReactNode; hint?: string }) {
  return <section className="rounded-xl border border-border bg-surface p-3"><h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted">{title}</h3>{hint && <p className="mt-0.5 text-[11px] text-text-muted">{hint}</p>}<div className="mt-2">{children}</div></section>
}

/** Order detail for one actor. Every action offered is the actor's own; the rules in orders.ts refuse anything else with a reason. */
export function OrderDetail({ orderId, actor, onBack, backLabel = 'Back to Orders', member }: { orderId: string; actor: Party; onBack: () => void; backLabel?: string; /** COMP-OPS-01: the Seller team member acting (Offer to all checks their permission); defaults to the Owner. */ member?: string }) {
  const { sim } = useSim()
  const o = sim.orders[orderId]
  if (!o) return <div className="p-4 text-sm">Unknown Order. <button type="button" onClick={onBack} className="font-semibold text-brand-text">{backLabel}</button></div>
  const events = sim.events[o.id] ?? [], handoffs = sim.handoffs[o.id] ?? [], lines = sim.lines[o.id] ?? []
  // HANDOFF-LINES-01: per-line custody once a line-level Handoff exists (supplied history moved whole Orders and shows no counts).
  const tracked = handoffs.some(h => h.items), held = tracked ? custody(sim, o, null) : []
  const lineName = (id: string) => { const l = lines.find(x => x.id === id); return l ? `${l.name}${l.variantLabel ? ` (${l.variantLabel})` : ''}` : id }
  const status = scenarioStatus(sim, o)
  return (
    <div data-order-detail={o.id} className="flex flex-col gap-3 p-4">
      <button type="button" onClick={onBack} className="self-start text-sm font-semibold text-brand-text">← {backLabel}</button>
      <div>
        <div className="flex flex-wrap items-center gap-2"><h2 className="font-mono text-base font-semibold">{o.id}</h2><StatusPill status={o.status} />{status !== o.status && <span className="rounded-full bg-surface-raised px-2 py-0.5 font-mono text-[10px] font-semibold text-text-secondary">{status}</span>}</div>
        <p className="mt-1 text-xs text-text-muted">{MODE_LABEL[o.mode]} · simulated paid {fmtAt(o.paidAt)}{o.city ? ` · delivery to ${o.city}` : ''}{o.seeded ? '' : ' · demonstration Order'}</p>
      </div>
      <Section title="Parties">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          <dt className="text-text-muted">Buyer</dt><dd>{partyName(o.buyerId)} <span className="font-mono text-text-muted">{o.buyerId}</span></dd>
          <dt className="text-text-muted">Seller</dt><dd>{partyName(o.sellerId)} <span className="font-mono text-text-muted">{o.sellerId}</span></dd>
          {o.mode === 'COURIER_DELIVERY' && <><dt className="text-text-muted">Courier</dt><dd>{o.assignedCourier ? <>{partyName(o.assignedCourier)} <span className="font-mono text-text-muted">{o.assignedCourier}</span></> : 'Not assigned yet'}</dd></>}
          <dt className="text-text-muted">Fulfilment</dt><dd>{MODE_LABEL[o.mode]}</dd>
        </dl>
      </Section>
      <Section title="Items">
        <ul className="text-sm">{lines.map(l => { const c = held.find(h => h.line.id === l.id); return <li key={l.id} className="flex items-center justify-between gap-2 py-0.5"><Thumb src={linePhoto(l.productId)} label={l.name} className="h-8 w-8" /><span className="min-w-0 flex-1">{l.name}{l.variantLabel ? ` (${l.variantLabel})` : ''} × {l.quantity}{c && <span data-line-custody={l.id} className="block text-[11px] text-text-muted">{o.mode === 'COURIER_DELIVERY' ? `Picked up ${c.picked} of ${l.quantity} · ` : ''}{o.mode === 'BUYER_COLLECTION' ? 'Collected' : 'Delivered'} {c.delivered} of {l.quantity}{c.returned ? ` · Returned ${c.returned}` : ''}</span>}</span><span>{etb(l.line)}</span></li> })}</ul>
        <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 border-t border-border pt-2 text-xs"><dt className="text-text-muted">Merchandise</dt><dd>{etb(o.merchandise)}</dd><dt className="text-text-muted">{o.mode === 'COURIER_DELIVERY' ? 'Courier Delivery' : o.mode === 'SELLER_DELIVERY' ? 'Seller Delivery' : 'Delivery'} (simulated)</dt><dd>{etb(o.delivery)}</dd><dt className="font-semibold">Total (simulated paid)</dt><dd className="font-semibold">{etb(o.total)}</dd></dl>
        {(o.attemptReason || o.cancelReason) && <p className="mt-2 text-xs"><span className="font-semibold">Recorded reason:</span> <span className="font-mono">{o.attemptReason ?? o.cancelReason}</span></p>}
      </Section>
      <Section title="Timeline">
        <ol className="flex flex-col gap-1.5">{events.map(e => <li key={e.index} data-event={e.state} className="flex items-baseline gap-2 text-xs"><span className="h-2 w-2 flex-shrink-0 rounded-full bg-brand" /><span className="font-semibold">{STATUS_LABEL[e.state]}</span><span className="text-text-muted">{fmtAt(e.at)} · {e.actor.replace('_FIXTURE', '').toLowerCase()}</span></li>)}</ol>
      </Section>
      {actor.role === 'SELLER' && o.mode === 'COURIER_DELIVERY' && offersOf(sim, o.id).length > 0 && (
        <Section title="Courier offers" hint="Pending offers go to Couriers who are not yet assigned. The first acceptance assigns the Order.">
          <ul className="flex flex-col gap-1">{offersOf(sim, o.id).map(f => <li key={f.id} data-offer={f.id} data-offer-status={f.status} className="text-xs"><span className="font-mono">{f.id}</span> · {partyName(f.courierId)} · <span className="font-semibold">{f.status}</span> · offered {fmtAt(f.offeredAt)}{f.resolvedAt ? ` · resolved ${fmtAt(f.resolvedAt)}` : ''}{f.reason ? <span data-offer-reason> · {f.reason}</span> : null}</li>)}</ul>
        </Section>
      )}
      <OrderReview order={o} actor={actor} />
      <OrderFeedback order={o} actor={actor} />
      <Section title="Handoffs" hint="Evidence supplied with the Order. Synthetic credentials only: DEMO_ONLY_NON_REUSABLE, no real QR authority.">
        {handoffs.length === 0 ? <p className="text-xs text-text-muted">No Handoff has been verified yet.</p> : (
          <ul className="flex flex-col gap-2">{handoffs.map(h => (
            <li key={h.id} data-handoff={h.stage} className="rounded-lg bg-surface-raised p-2 text-xs">
              <div className="font-semibold">{STAGE_LABEL[h.stage]} · {h.result}</div>
              <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
                <dt className="text-text-muted">Presenter</dt><dd>{partyName(h.presenterId)} ({roleOf(h.presenterId)})</dd>
                <dt className="text-text-muted">Scanner</dt><dd>{partyName(h.scannerId)} ({roleOf(h.scannerId)})</dd>
                <dt className="text-text-muted">Method</dt><dd>{h.method}</dd>
                <dt className="text-text-muted">Verified</dt><dd>{fmtAt(h.verifiedAt)}</dd>
                <dt className="text-text-muted">Credential</dt><dd className="font-mono">{h.credential}</dd>
                <dt className="text-text-muted">Items</dt><dd data-handoff-items={h.id}>{h.items ? h.items.map(i => `${lineName(i.lineId)} × ${i.quantity}`).join(', ') : 'Whole Order (supplied evidence, recorded before line-level handoffs)'}</dd>
              </dl>
            </li>))}</ul>
        )}
      </Section>
      <OrderActions order={o} actor={actor} member={member ?? ownerOf(o.sellerId)} />
    </div>
  )
}

function OrderActions({ order: o, actor, member }: { order: SimOrder; actor: Party; member: string }) {
  const { sim } = useSim()
  const { msg, run } = useRun()
  const fr = useRun()
  const [reason, setReason] = useState<string>(FAIL_REASONS[0])
  const seller = actor.role === 'SELLER'
  const mine = (id: string | null) => !!id && actor.id === id
  const go = (type: 'START_PREPARING' | 'MARK_READY' | 'CANCEL' | 'START_DELIVERY' | 'START_TRANSPORT', label: string, variant: 'primary' | 'secondary' | 'destructive' = 'primary') => <Button key={type} variant={variant} size="md" onClick={() => run({ type, actor, orderId: o.id })}>{label}</Button>
  const buttons: ReactNode[] = []
  if (seller && mine(o.sellerId)) {
    if (o.status === 'PAID') buttons.push(go('START_PREPARING', 'Start preparing'))
    if (o.status === 'PREPARING') { buttons.push(go('MARK_READY', o.mode === 'BUYER_COLLECTION' ? 'Mark ready for collection' : 'Mark ready for delivery')); if (o.mode === 'BUYER_COLLECTION') buttons.push(go('CANCEL', 'Cancel Order', 'destructive')) }
    if (o.mode === 'SELLER_DELIVERY' && o.status === 'READY_FOR_DELIVERY') buttons.push(go('START_DELIVERY', 'Start Seller Delivery'))
  }
  if (actor.role === 'COURIER' && mine(o.assignedCourier) && o.status === 'PICKUP_VERIFIED') buttons.push(go('START_TRANSPORT', 'Start transport'))
  const canFail = o.status === 'OUT_FOR_DELIVERY' && ((seller && mine(o.sellerId)) || (actor.role === 'COURIER' && mine(o.assignedCourier)))
  return (
    <div className="flex flex-col gap-3" data-sim-actions>
      {buttons.length > 0 && <Section title="Next step"><div className="flex flex-wrap gap-2">{buttons}</div><Msg msg={msg} /></Section>}
      {seller && mine(o.sellerId) && o.status === 'READY_FOR_DELIVERY' && o.mode === 'COURIER_DELIVERY' && <OfferPanel order={o} actor={actor} member={member} />}
      {/* Remounted after every verified Handoff so the line picker defaults to what is left. */}
      <PresentPanel key={`${expectedHandoff(o)?.stage}|${(sim.handoffs[o.id] ?? []).length}`} order={o} actor={actor} />
      <ScanPanel order={o} actor={actor} />
      {canFail && (
        <Section title="Record a failed delivery attempt">
          <label className="block text-xs font-semibold text-text-secondary" htmlFor={`fail-${o.id}-${actor.role}`}>Reason</label>
          <select id={`fail-${o.id}-${actor.role}`} value={reason} onChange={e => setReason(e.target.value)} className="mt-1 block h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm">{FAIL_REASONS.map(r => <option key={r} value={r}>{r}</option>)}</select>
          <Button variant="secondary" size="md" style={{ marginTop: 8 }} onClick={() => fr.run({ type: 'FAIL_DELIVERY', actor, orderId: o.id, reason })}>Record failed attempt</Button>
          <Msg msg={fr.msg} />
        </Section>
      )}
    </div>
  )
}

const MEMBERSHIP: Record<string, string> = { APPROVED: 'Approved pool member', INVITED: 'Invited', APPLIED: 'Applied', REJECTED: 'Application rejected', SUSPENDED: 'Suspended', REMOVED: 'Removed from pool' }
const AVAILABILITY: Record<string, string> = { AVAILABLE: 'Available', BUSY: 'Busy', UNAVAILABLE: 'Unavailable' }
/**
 * The Seller's offer controls. COMP-OPS-01: "Offer to all" sends one pending offer to every currently eligible Courier (count shown, explicit confirmation),
 * through the same action layer; each Courier row keeps its own direct offer. A Courier who cannot receive the offer is refused with the reason.
 */
function OfferPanel({ order: o, actor, member }: { order: SimOrder; actor: Party; member: string }) {
  const { sim } = useSim()
  const { msg, run } = useRun()
  const [ask, setAsk] = useState(false)
  const fee = WORLD.settings[o.sellerId]?.fee
  const off = courierDelivery(WORLD.sellers[o.sellerId], sim)
  const plan = offerAllPlan(WORLD, sim, o.id, actor, member)
  const n = plan.recipients.length, names = plan.recipients.map(c => WORLD.couriers[c].name).join(', ')
  return (
    <Section title="Offer to a Courier" hint={`Courier compensation (simulated, simulation only${fee ? `: ${etb(fee)}` : ''}). It is never a delivery charge in the current MVP.`}>
      {!off.eligible && <p data-courier-off={off.code} role="status" className="mb-2 rounded-lg bg-warning-bg px-3 py-2 text-xs font-semibold leading-snug">Offers are paused: {off.reason}. This Order stays ready and waits; no Courier can be offered it or accept it until Courier Delivery is on again.</p>}
      <div data-offer-all={o.id} data-recipients={n} className="mb-3 rounded-lg border border-border p-2.5 text-xs">
        <div className="text-sm font-semibold">Offer to all eligible Couriers</div>
        <p data-eligible-count className="mt-0.5 leading-snug text-text-secondary">{plan.eligible.length} eligible Courier{plan.eligible.length === 1 ? '' : 's'} in your pool{plan.eligible.length > n ? ` · ${plan.eligible.length - n} already ha${plan.eligible.length - n === 1 ? 's' : 've'} a pending offer` : ''}. The first to accept is assigned; the other offers then close as assigned elsewhere.</p>
        {plan.denied ? <p data-offer-all-none={plan.denied.code} role="status" className="mt-2 rounded-lg bg-surface-raised px-3 py-2 leading-snug">{plan.denied.code === 'ALREADY_OFFERED' ? '' : 'Offer to all is not available: '}{plan.denied.reason}</p>
          : ask ? (
            <div role="group" aria-label="Confirm: Offer to all" data-confirm="OFFER_ALL" className="mt-2 rounded-lg border border-border-strong bg-surface p-2.5">
              <p className="leading-snug">Send this Order to {n} eligible Courier{n === 1 ? '' : 's'} ({names})? Each gets one pending offer in their Offers tab (simulation only, no push or SMS).</p>
              <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant="primary" autoFocus data-confirm-yes style={{ height: 44 }} onClick={() => { setAsk(false); run({ type: 'OFFER_ALL', actor, member, orderId: o.id }) }}>Send {n} offer{n === 1 ? '' : 's'}</Button><Button size="sm" variant="secondary" data-confirm-no style={{ height: 44 }} onClick={() => setAsk(false)}>Cancel</Button></div>
            </div>
          ) : <Button size="sm" variant="primary" data-offer-all-button style={{ marginTop: 8, height: 44 }} onClick={() => setAsk(true)}>Offer to all ({n})</Button>}
      </div>
      <ul className="flex flex-col gap-2">
        {plan.verdicts.map(({ courierId, verdict: v, pending }) => {
          const c = WORLD.couriers[courierId], rel = sim.relStatus[`${courierId}|${o.sellerId}`]
          return (
            <li key={c.id} data-courier-offer={c.id} data-eligible={v.ok} className="flex flex-wrap items-center gap-2 rounded-lg bg-surface-raised p-2 text-xs">
              <span data-courier-avatar={c.id} className="flex h-10 w-10 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-courier-brand-muted font-display text-sm font-bold text-courier-brand"><Pic src={portraitUrl(c.id)} alt={`${c.name}, profile photo`}>{initials(c.name)}</Pic></span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{c.name} <span className="font-mono text-text-muted">{c.id}</span></span>
                <span className="block text-text-secondary"><span data-membership>{rel ? MEMBERSHIP[rel] ?? rel : 'Not in your pool'}</span> · <span data-availability>{AVAILABILITY[sim.availability[c.id]] ?? sim.availability[c.id]}</span>{pending && <> · <span data-pending-offer className="font-semibold">Offer pending</span></>}</span>
                <span className="block text-text-muted">{v.ok ? 'Eligible: approved, verified, available, covers the city' : `Cannot receive this offer: ${v.reason}`}</span>
              </span>
              <Button variant={v.ok ? 'primary' : 'secondary'} size="sm" onClick={() => run({ type: 'OFFER', actor, orderId: o.id, courierId: c.id })}>Offer to {c.name}</Button>
            </li>
          )
        })}
      </ul>
      <Msg msg={msg} />
    </Section>
  )
}

/** A deterministic synthetic pattern drawn from the token: it looks like a code and is not one (no payload, nothing to scan with a camera). */
function SyntheticCode({ token }: { token: string }) {
  let h = 2166136261
  for (const ch of token) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0 }
  const N = 11, cells: ReactNode[] = []
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const finder = (x < 3 && y < 3) || (x > N - 4 && y < 3) || (x < 3 && y > N - 4)
    h = Math.imul(h ^ (x * 31 + y), 1103515245) + 12345 >>> 0
    if (finder || (h >> 16) & 1) cells.push(<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />)
  }
  return <svg role="img" aria-label="Synthetic demonstration code, not a real QR" viewBox={`0 0 ${N} ${N}`} width="132" height="132" fill="currentColor" shapeRendering="crispEdges">{cells}</svg>
}

/** The presenting party's side of a Handoff: display the single-use synthetic code. */
function PresentPanel({ order: o, actor }: { order: SimOrder; actor: Party }) {
  const exp = expectedHandoff(o)
  if (!exp || exp.presenter.role !== actor.role || exp.presenter.id !== actor.id) return null
  return <PresentBody order={o} actor={actor} stage={exp.stage} />
}
function PresentBody({ order: o, actor, stage }: { order: SimOrder; actor: Party; stage: Stage }) {
  const { sim } = useSim()
  const { msg, run } = useRun()
  const rows = custody(sim, o, stage).filter(r => r.remaining > 0)
  // HANDOFF-LINES-01: every remaining line is selected in full by default (provisional, FDS); 0 = not selected.
  const [qty, setQty] = useState<Record<string, number>>(() => Object.fromEntries(rows.map(r => [r.line.id, r.remaining])))
  const items: HandoffItem[] = rows.filter(r => (qty[r.line.id] ?? 0) > 0).map(r => ({ lineId: r.line.id, quantity: Math.min(qty[r.line.id], r.remaining) }))
  const total = rows.reduce((t, r) => t + r.remaining, 0), chosen = countItems(items)
  const cred = currentCredential(sim, o.id, stage)
  const state = cred ? credentialState(sim, cred) : null
  const active = !!cred && state === 'ACTIVE', same = active && sameItems(cred.items, items)
  const title = stage === 'DELIVERY' && o.mode === 'BUYER_COLLECTION' ? 'Collection code' : `${STAGE_LABEL[stage]} code`
  const lines = sim.lines[o.id] ?? []
  return (
    <Section title={`Present the ${title.toLowerCase()}`} hint={stage === 'PICKUP' ? 'Scanning this code passes custody to the Courier for the selected items. It never completes the Order.' : stage === 'RETURN' ? 'Scanned by the Seller to take back everything the Courier still holds.' : 'Scanned by the Buyer. Only this final handoff completes the Order, once every item is handed over.'}>
      <LinePicker rows={rows} lines={lines} qty={qty} setQty={setQty} locked={stage === 'RETURN'} />
      <p data-selection-summary className="mt-2 text-xs font-semibold">{chosen} of {total} remaining item{total === 1 ? '' : 's'} selected{chosen && chosen < total ? ` · ${total - chosen} will stay with the ${stage === 'PICKUP' ? 'Seller' : stage === 'RETURN' ? 'Courier' : o.mode === 'COURIER_DELIVERY' ? 'Courier' : 'Seller'} and the stage stays open` : ''}</p>
      {chosen === 0 && <p role="alert" data-selection-error className="mt-1 text-xs text-danger">Select at least one item to hand over.</p>}
      {active && (
        <div data-credential={cred.token} data-credential-state="ACTIVE" className="mt-2 flex flex-col items-center gap-2 rounded-xl border border-border bg-surface-raised p-3 text-text-primary">
          <SyntheticCode token={cred.token} />
          <div className="font-mono text-sm font-bold tracking-wider" data-token>{cred.token}</div>
          <div className="text-[11px] text-text-muted" data-minutes-left>{cred.expiresAt - sim.now} of {CRED_TTL_MIN} simulated minutes left · single use · bound to {o.id} · DEMO_ONLY_NON_REUSABLE</div>
          <div data-credential-items className="text-center text-[11px]">Hands over: {cred.items.map(i => `${lines.find(l => l.id === i.lineId)?.name ?? i.lineId} × ${i.quantity}`).join(', ')}</div>
        </div>
      )}
      {cred && state !== 'ACTIVE' && <p data-credential-state={state} className="mb-2 mt-2 text-xs text-text-muted">The last code ({cred.token}) is {state === 'USED' ? 'used' : 'expired'}.</p>}
      {!same && chosen > 0 && <Button variant="primary" size="md" style={{ marginTop: 8 }} onClick={() => run({ type: 'PRESENT', actor, orderId: o.id, stage, items })}>{active ? 'Display a new code for this selection' : state ? 'Display a new code' : `Display ${title.toLowerCase()}`}</Button>}
      <Msg msg={msg} />
    </Section>
  )
}

/** HANDOFF-LINES-01: the exact Order lines (id, Variant, thumbnail, name) and quantities to hand over, within what remains for the stage. */
function LinePicker({ rows, lines, qty, setQty, locked }: { rows: ReturnType<typeof custody>; lines: SimLine[]; qty: Record<string, number>; setQty: (q: Record<string, number>) => void; locked: boolean }) {
  return (
    <fieldset data-line-picker className="min-w-0">
      <legend className="text-xs font-semibold text-text-secondary">{locked ? 'Items the Courier still holds (a return takes all of them)' : 'Items in this handoff'}</legend>
      <ul className="mt-1 flex flex-col gap-1.5">{rows.map(r => {
        const l = r.line, q = qty[l.id] ?? 0, id = `pick-${l.id}`
        return (
          <li key={l.id} data-handoff-line={l.id} data-remaining={r.remaining} data-selected={q > 0} className="flex flex-wrap items-center gap-2 rounded-lg bg-surface-raised p-2 text-xs">
            {!locked && <input id={id} type="checkbox" checked={q > 0} onChange={e => setQty({ ...qty, [l.id]: e.target.checked ? r.remaining : 0 })} className="h-5 w-5 flex-shrink-0 accent-[var(--color-brand)]" />}
            <Thumb src={linePhoto(l.productId)} label={l.name} className="h-10 w-10" />
            <label htmlFor={locked ? undefined : id} className="min-w-[9rem] flex-1">
              <span className="block font-semibold">{l.name}{l.variantLabel ? ` · ${l.variantLabel}` : ''}</span>
              <span className="block font-mono text-[10px] text-text-muted">{l.id}{l.variantId ? ` · ${l.variantId}` : ''}</span>
              <span className="block text-text-muted" data-remaining-text>{r.remaining} of {l.quantity} remaining</span>
            </label>
            {!locked && r.remaining > 1 && q > 0 && <span className="flex items-center gap-1"><label htmlFor={`${id}-qty`} className="text-text-secondary">Qty</label><input id={`${id}-qty`} data-line-qty type="number" min={1} max={r.remaining} step={1} value={q} onChange={e => { const v = Math.floor(Number(e.target.value)); setQty({ ...qty, [l.id]: Number.isFinite(v) ? Math.max(1, Math.min(r.remaining, v)) : 1 }) }} className="h-10 w-16 rounded-lg border border-border bg-surface px-2 text-sm" /></span>}
            {(locked || r.remaining === 1 || q === 0) && <span className="font-semibold">{!locked && q === 0 ? 'Not selected' : `× ${locked ? r.remaining : q}`}</span>}
          </li>
        )
      })}</ul>
    </fieldset>
  )
}

const DEFAULT_STAGE = { BUYER: 'DELIVERY', COURIER: 'PICKUP', SELLER: 'RETURN' } as const
/** The scanning party's side: a simulated scan. With the field empty it reads the code on display for that Stage; a pasted token is validated as typed. No camera. */
export function ScanPanel({ order, actor, editableOrder }: { order: SimOrder; actor: Party; editableOrder?: boolean }) {
  const { msg, run } = useRun()
  const exp = expectedHandoff(order)
  const natural: Stage = !editableOrder && exp && exp.scanner.role === actor.role ? exp.stage : DEFAULT_STAGE[actor.role as keyof typeof DEFAULT_STAGE]
  const [stage, setStage] = useState<Stage>(natural)
  const [token, setToken] = useState('')
  const [target, setTarget] = useState(order.id)
  const { sim } = useSim()
  const id = `scan-${actor.role}-${order.id}`
  // HANDOFF-LINES-01: what the code on display for this Order and stage hands over (the presenter's exact selection); the scan records exactly that.
  const shown = sim.orders[editableOrder ? target.trim() : order.id] ? currentCredential(sim, editableOrder ? target.trim() : order.id, stage) : undefined
  const shownLines = shown ? sim.lines[shown.orderId] ?? [] : []
  return (
    <Section title="Scan a handoff code" hint="A simulated scan: leave the field empty to scan the code on display, or paste a code. No camera is used.">
      {shown && credentialState(sim, shown) === 'ACTIVE' && <p data-scan-items className="mb-2 rounded-lg bg-surface-raised px-3 py-2 text-xs leading-snug"><span className="font-semibold">The {STAGE_LABEL[stage].toLowerCase()} code on display hands over:</span> {shown.items.map(i => `${shownLines.find(l => l.id === i.lineId)?.name ?? i.lineId} × ${i.quantity}`).join(', ')}. Scanning records exactly these items.</p>}
      <div className="grid gap-2">
        {editableOrder && <div><label htmlFor={`${id}-order`} className="mb-1 block text-xs font-semibold text-text-secondary">Order</label><input id={`${id}-order`} value={target} onChange={e => setTarget(e.target.value)} className="block h-11 w-full rounded-lg border border-border bg-surface px-3 font-mono text-sm" /></div>}
        <div><label htmlFor={`${id}-stage`} className="mb-1 block text-xs font-semibold text-text-secondary">Handoff</label>
          <select id={`${id}-stage`} value={stage} onChange={e => setStage(e.target.value as Stage)} className="block h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm">{(['PICKUP', 'DELIVERY', 'RETURN'] as Stage[]).map(s => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select></div>
        <div><label htmlFor={`${id}-token`} className="mb-1 block text-xs font-semibold text-text-secondary">Code (optional)</label><input id={`${id}-token`} value={token} onChange={e => setToken(e.target.value)} placeholder="ADU-SIM-XXXX-XXXX" autoCapitalize="characters" spellCheck={false} className="block h-11 w-full rounded-lg border border-border bg-surface px-3 font-mono text-sm" /></div>
        <Button variant="primary" size="md" onClick={() => { const r = run({ type: 'SCAN', actor, orderId: editableOrder ? target.trim() : order.id, stage, token: token.trim() === '' ? undefined : token }); if (r.ok) setToken('') }}>Scan</Button>
      </div>
      <Msg msg={msg} />
    </Section>
  )
}

/** The Seller's "new demonstration Order": the simulation's stand-in for a paid checkout (there is none in the MVP), so the preparation steps can be exercised. */
export function NewOrderForm({ sellerId }: { sellerId: string }) {
  const { msg, run } = useRun()
  const { sim } = useSim()
  const courierOff = courierDelivery(WORLD.sellers[sellerId], sim)
  const products = Object.values(WORLD.products).filter(p => p.sellerId === sellerId && p.published && p.stock > 0 && !p.variants)
  const [buyerId, setBuyer] = useState('BY-02')
  const [mode, setMode] = useState(MODES[0])
  const [productId, setProduct] = useState(products[0]?.id ?? '')
  const [quantity, setQuantity] = useState(1)
  const [extra, setExtra] = useState('')
  const maxQty = Math.min(5, WORLD.products[productId]?.stock ?? 1)
  const actor: Party = { role: 'SELLER', id: sellerId }
  return (
    <Section title="Record a demonstration Order" hint="The simulation's stand-in for a paid checkout, so preparation and handoff can be exercised. It changes no stock and no Cart. Add a quantity or a second Product to try a handoff of selected items.">
      <div className="grid gap-2 sm:grid-cols-3">
        <div><label htmlFor="neworder-buyer" className="mb-1 block text-xs font-semibold text-text-secondary">Buyer</label><select id="neworder-buyer" value={buyerId} onChange={e => setBuyer(e.target.value)} className="block h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm">{Object.values(WORLD.buyers).map(b => <option key={b.id} value={b.id}>{b.name} · {b.city} ({b.id})</option>)}</select></div>
        <div><label htmlFor="neworder-mode" className="mb-1 block text-xs font-semibold text-text-secondary">Fulfilment</label><select id="neworder-mode" value={mode} onChange={e => setMode(e.target.value as typeof mode)} className="block h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm">{MODES.map(m => <option key={m} value={m} disabled={m === 'COURIER_DELIVERY' && !courierOff.eligible}>{MODE_LABEL[m]}{m === 'COURIER_DELIVERY' && !courierOff.eligible ? ' (not offered)' : ''}</option>)}</select></div>
        <div><label htmlFor="neworder-product" className="mb-1 block text-xs font-semibold text-text-secondary">Product</label><select id="neworder-product" value={productId} onChange={e => setProduct(e.target.value)} className="block h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm">{products.map(p => <option key={p.id} value={p.id}>{p.name} · {etb(p.price)}</option>)}</select></div>
        <div><label htmlFor="neworder-qty" className="mb-1 block text-xs font-semibold text-text-secondary">Quantity</label><select id="neworder-qty" value={Math.min(quantity, maxQty)} onChange={e => setQuantity(Number(e.target.value))} className="block h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm">{Array.from({ length: maxQty }, (_, i) => i + 1).map(q => <option key={q} value={q}>{q}</option>)}</select></div>
        <div className="sm:col-span-2"><label htmlFor="neworder-extra" className="mb-1 block text-xs font-semibold text-text-secondary">Second Product (optional, 1 unit)</label><select id="neworder-extra" value={extra === productId ? '' : extra} onChange={e => setExtra(e.target.value)} className="block h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm"><option value="">None</option>{products.filter(p => p.id !== productId).map(p => <option key={p.id} value={p.id}>{p.name} · {etb(p.price)}</option>)}</select></div>
      </div>
      <Button variant="secondary" size="md" style={{ marginTop: 10 }} onClick={() => run({ type: 'CREATE_ORDER', actor, buyerId, mode, productId, ...(Math.min(quantity, maxQty) > 1 ? { quantity: Math.min(quantity, maxQty) } : {}), ...(extra && extra !== productId ? { extraProductId: extra } : {}) })}>Record demonstration Order</Button>
      <Msg msg={msg} />
    </Section>
  )
}

/** A Courier's pending offers: accept or reject. Acceptance rechecks eligibility; a refusal leaves the offer pending. */
export function CourierOffers({ courierId, onOpen }: { courierId: string; onOpen: (orderId: string) => void }) {
  const { sim } = useSim()
  const { msg, run } = useRun()
  const actor: Party = { role: 'COURIER', id: courierId }
  const offers = Object.values(sim.offers).filter(f => f.courierId === courierId && f.status === 'PENDING' && sim.orders[f.orderId]?.status === 'READY_FOR_DELIVERY')
  // COMP-OPS-01: an offer closed because another Courier accepted first is listed too, so the Courier knows why it is gone.
  const withdrawn = Object.values(sim.offers).filter(f => f.courierId === courierId && (f.status === 'WITHDRAWN' || (f.status === 'EXPIRED' && f.reason === ASSIGNED_ELSEWHERE)))
  const withdrawnList = withdrawn.length > 0 && <li data-offers-withdrawn><div className="text-xs font-semibold text-text-secondary">Closed offers</div><ul className="mt-1 flex flex-col gap-1">{withdrawn.map(f => <li key={f.id} data-offer={f.id} data-offer-status={f.status} className="rounded-lg bg-surface-raised p-2 text-xs"><span className="font-mono font-semibold">{f.orderId}</span> · {partyName(f.sellerId)} · <span className="font-semibold">{f.status === 'WITHDRAWN' ? 'Withdrawn' : 'Assigned elsewhere'}</span>{f.resolvedAt ? ` ${fmtAt(f.resolvedAt)}` : ''}<span data-offer-reason className="block text-text-muted">{f.reason}. It cannot be accepted.</span></li>)}</ul></li>
  if (!offers.length) return withdrawnList ? <ul className="flex flex-col gap-3 p-4"><li><p data-no-offers className="py-4 text-center text-sm text-text-muted">No offers for {WORLD.couriers[courierId].name} right now.</p></li>{withdrawnList}</ul> : <p data-no-offers className="px-4 py-10 text-center text-sm text-text-muted">No offers for {WORLD.couriers[courierId].name} right now.</p>
  return (
    <ul className="flex flex-col gap-3 p-4">
      {offers.map(f => {
        const o = sim.orders[f.orderId]
        const fee = WORLD.opportunities[`${courierId}|${o.sellerId}`]?.compensation ?? WORLD.settings[o.sellerId]?.fee
        return (
          <li key={f.id} data-offer={f.id} className="rounded-xl border border-border bg-surface p-3">
            <div className="flex items-center justify-between gap-2"><span className="font-mono text-xs font-semibold">{o.id}</span><span className="text-[11px] text-text-muted">offered {fmtAt(f.offeredAt)}</span></div>
            <div className="mt-1 text-sm font-semibold">{partyName(o.sellerId)} → {o.city}</div>
            {f.batch && <div data-offer-batch className="text-[11px] text-text-secondary">Sent to {offersOf(sim, o.id).filter(x => x.batch === f.batch).length} eligible Couriers: the first to accept is assigned.</div>}
            <div className="text-xs text-text-muted">{itemsOf(o.id, sim.lines)}</div>
            <div className="mt-1 text-xs"><span className="rounded bg-warning-bg px-1.5 py-0.5 font-semibold">Simulated compensation {fee ? etb(fee) : 'n/a'}</span> <span className="text-text-muted">simulation only, not a delivery charge</span></div>
            <div className="mt-3 flex gap-2"><Button variant="primary" size="md" onClick={() => run({ type: 'ACCEPT_OFFER', actor, offerId: f.id })}>Accept offer</Button><Button variant="secondary" size="md" onClick={() => run({ type: 'REJECT_OFFER', actor, offerId: f.id })}>Reject offer</Button><button type="button" onClick={() => onOpen(o.id)} className="text-xs font-semibold text-brand-text">Details</button></div>
          </li>
        )
      })}
      <li><Msg msg={msg} /></li>
      {withdrawnList}
    </ul>
  )
}
