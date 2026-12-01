// DISCOVERY-003 (FR-024): Buyer notifications, pure TypeScript (explicit .ts imports, no enums or parameter properties) so Node unit-tests it over the REAL
// marketplace data (tests/unit/notifications.mjs). No React, storage, wall clock or randomness: the same Buyer, records and stored state always give the same
// list with the same ids.
//
// TWO SOURCES, ONE LIST
//  1. FIXTURES: derived at read time from the Buyer's own records (follows, saved Products, Chats, Orders, the dataset's Stories and Scenes), so every item
//     references a real Seller, Product, Scene, conversation or simulated Order and the eleven Buyers differ because their records differ. Where the dataset
//     records a time (a Story's posting, a Seller's reply, an Order event, a Claim decision, a review grant) that is the time; otherwise (a new Scene, a
//     discount, a collection pick) the time is a FIXTURE offset before the snapshot, hashed from the Buyer and the item (documented in PERSONALIZATION notes).
//  2. GENERATED events: things that happen in this session (a Seller reduces or runs out of a Product the Buyer saved, a followed Seller publishes a Scene,
//     Product or Story, a Seller team member replies in a Chat). `liveCandidates` finds them from the effective records; `reconcile` stamps each NEW one once
//     (deterministic id, so a re-render or a remount never adds a duplicate) and the Buyer app stores the stamped entries in the Buyer's own slice.
//
// ELIGIBILITY IS CHECKED WHEN READ: a notification whose target is no longer visible to Buyers (unpublished, Private, Suspended Seller, unknown Order) is
// dropped, never shown with a dead link. Order, payment, delivery, Claim and purchased-review notifications are built ONLY when `simulation` is true.
import {
  BUYERS, CONVERSATIONS, CONVERSATION_IDS, PRODUCTS, activeDiscount, buyerGeo, buyerVisibleSellers, currentPrice, formatEtb, isBuyerVisibleAt, isBuyerVisiblePostAt,
  liveSellerPostsAt, liveSellerProductsAt, messagesAt, storiesAt,
} from '../demo-data/index.ts'
import type { Moment } from '../demo-data/index.ts'
import { LIVE_POSTS, LIVE_PRODUCTS, LIVE_SELLERS, authoredPostIds } from '../demo-data/live.ts'
import { COLLECTION_BY_ID, collectionMembers, isNewSeller } from '../editorial/collections.ts'
import { orderedCollections, seedSignals } from '../discovery/rank.ts'
import { CATALOGUE, OPERATIONS } from '../marketplace/import.ts'
import { courierDelivery } from '../simulation/courier-delivery.ts'
import { rankNearby } from '../marketplace/geography.ts'
import { MODE_LABEL, STATUS_LABEL, ordersOfBuyer } from '../simulation/orders.ts'
import type { SimState } from '../simulation/orders.ts'
import { isoAt, reached } from '../simulation/clock.ts'

export const NOTIFICATION_TYPES = ['orders', 'claims', 'reviews', 'messages', 'sellers', 'saved', 'collections'] as const
export type NotificationType = (typeof NOTIFICATION_TYPES)[number]
/** Types that exist only in the Internal Simulation: the current MVP has no Orders, payment, delivery, Claims or purchased Reviews. */
export const SIMULATION_ONLY: readonly NotificationType[] = ['orders', 'claims', 'reviews']
export const TYPE_LABEL: Record<NotificationType, string> = {
  orders: 'Orders', claims: 'Claims', reviews: 'Review reminders', messages: 'Messages', sellers: 'Seller updates', saved: 'Saved items', collections: 'Collections',
}
export const TYPE_DETAIL: Record<NotificationType, string> = {
  orders: 'Payment, preparation, delivery and handoff updates (simulation)', claims: 'Status updates on Claims you open (simulation)',
  reviews: 'A reminder to review a completed Order (simulation)', messages: 'Replies from Sellers in Chat',
  sellers: 'Stories, Scenes and offers from Sellers you follow, and new Sellers near you', saved: 'Price drops and stock changes on Products you saved',
  collections: 'Collections picked for you',
}
/** The settings a Buyer sees: the simulation-only ones appear only in the Internal Simulation. */
export const settingsFor = (simulation: boolean): NotificationType[] => NOTIFICATION_TYPES.filter(t => simulation || !SIMULATION_ONLY.includes(t))

export type TargetKind = 'product' | 'scene' | 'seller' | 'story' | 'chat' | 'collection' | 'order'
export interface Target { kind: TargetKind; id: string }
export interface BuyerNotification {
  id: string; type: NotificationType
  /** ISO timestamp on the simulated clock. */
  at: string
  title: string; detail: string
  target: Target
  /** A session-generated event (false: a fixture). */
  generated: boolean
}

/** A generated event once stamped, as the Buyer's slice stores it. `m` = simulated minutes after the snapshot. */
export type GeneratedKind = 'price' | 'out' | 'scene' | 'product' | 'story' | 'reply'
export interface Generated { id: string; type: NotificationType; kind: GeneratedKind; a: string; b?: string; t?: string; m: number }
export type Candidate = Omit<Generated, 'm'>

export interface NotificationInput {
  buyer: string
  at: Moment
  simulation: boolean
  /** The Buyer's effective follows and saved Products (the dataset's seed with this session's changes). */
  follows: readonly string[]
  savedProducts: readonly string[]
  /** The simulation state; read only when `simulation` is true. */
  sim: SimState | null
  generated: readonly Generated[]
}

// ---------- helpers ----------

/** 32-bit FNV-1a: the one deterministic "random" here, used only for the fixture offsets. */
function hash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  return h >>> 0
}
/** A FIXTURE time: between `lo` and `hi` hours before the snapshot, on a 5-minute step, hashed from the key. */
function fixtureTime(key: string, loHours: number, hiHours: number): string {
  const span = Math.max(1, (hiHours - loHours) * 12)
  return isoAt(-(loHours * 60 + (hash(key) % span) * 5))
}
const clip = (text: string, n = 110) => (text.length > n ? `${text.slice(0, n - 1).trimEnd()}…` : text)
const sellerName = (id: string) => LIVE_SELLERS[id as keyof typeof LIVE_SELLERS]?.name ?? id
const sellerRec = (id: string) => LIVE_SELLERS[id as keyof typeof LIVE_SELLERS] as { city?: string; area: string }
const productName = (id: string) => LIVE_PRODUCTS[id as keyof typeof LIVE_PRODUCTS]?.name ?? id
const sceneTitle = (id: string) => LIVE_POSTS[id as keyof typeof LIVE_POSTS]?.title ?? id
const baseProduct = (id: string) => (PRODUCTS as Record<string, (typeof PRODUCTS)[keyof typeof PRODUCTS] | undefined>)[id]
/** What a new Order paid for the Product in the dataset's own record (before any Seller edit this session). */
const seedPrice = (id: string) => { const p = baseProduct(id); return p ? (p.discount?.status === 'Active' ? p.discount.price : p.price) : undefined }
const visibleProduct = (id: string, at: Moment) => { try { return isBuyerVisibleAt(id as never, at) } catch { return false } }

/** A fixture older than this before the snapshot starts as already read. */
export const SEED_READ_HOURS = 36
const seedReadBefore = isoAt(-SEED_READ_HOURS * 60)

// ---------- fixtures ----------

function fixtures(input: NotificationInput): BuyerNotification[] {
  const { buyer, at, follows, savedProducts, simulation, sim } = input
  const out: BuyerNotification[] = []
  const add = (n: Omit<BuyerNotification, 'generated'>) => out.push({ ...n, generated: false })
  const visibleSellers = new Set<string>(buyerVisibleSellers())
  const followed = follows.filter(s => visibleSellers.has(s))
  const authoredScenes = new Set<string>(authoredPostIds())
  const record = BUYERS[buyer as keyof typeof BUYERS]
  const geo = buyerGeo(buyer)

  // Stories live now from Sellers the Buyer follows (the Story's own posting time).
  for (const story of storiesAt(at)) {
    if (!followed.includes(story.seller)) continue
    add({ id: `story:${story.id}`, type: 'sellers', at: story.posted, title: `${sellerName(story.seller)} shared a Story`, detail: clip(story.text), target: { kind: 'story', id: story.seller } })
  }
  // A followed Seller's newest public Scene.
  for (const seller of followed) {
    const scene = liveSellerPostsAt(seller as never, at).filter(id => !authoredScenes.has(id) && isBuyerVisiblePostAt(id, at)).pop()
    if (scene) add({ id: `scene:${scene}`, type: 'sellers', at: fixtureTime(`${buyer}|${scene}`, 3, 70), title: `New Scene from ${sellerName(seller)}`, detail: clip(sceneTitle(scene)), target: { kind: 'scene', id: scene } })
  }
  // Saved Products with an active discount, or out of stock (the dataset's own fields).
  for (const id of savedProducts) {
    if (!visibleProduct(id, at)) continue
    const p = LIVE_PRODUCTS[id as keyof typeof LIVE_PRODUCTS]
    const d = baseProduct(id)?.discount
    if (d?.status === 'Active' && activeDiscount(id as never)) {
      add({ id: `discount:${id}`, type: 'saved', at: fixtureTime(`${buyer}|${id}`, 2, 48), title: `${p.name} is ${d.percent}% off`, detail: `${sellerName(p.seller)} · now ${formatEtb(currentPrice(id as never))}`, target: { kind: 'product', id } })
    }
    if (p.availability === 'Out of Stock' && baseProduct(id)?.availability === 'Out of Stock') {
      add({ id: `out:${id}`, type: 'saved', at: fixtureTime(`${buyer}|${id}`, 2, 48), title: `${p.name} is out of stock`, detail: `${sellerName(p.seller)} · saved in your Collections`, target: { kind: 'product', id } })
    }
  }
  // A followed Seller's discounted Product (not already saved), at most two.
  let offers = 0
  for (const seller of followed) {
    for (const id of liveSellerProductsAt(seller as never, at)) {
      if (offers >= 2 || savedProducts.includes(id) || !visibleProduct(id, at) || !baseProduct(id)?.discount || !activeDiscount(id as never)) continue
      offers++
      add({ id: `discount:${id}`, type: 'sellers', at: fixtureTime(`${buyer}|${id}`, 2, 48), title: `${sellerName(seller)} has ${productName(id)} at ${baseProduct(id)!.discount!.percent}% off`, detail: `Now ${formatEtb(currentPrice(id as never))}`, target: { kind: 'product', id } })
    }
  }
  // Seller replies already in the Buyer's seeded Chats (the message's own time).
  for (const conv of CONVERSATION_IDS) {
    const c = CONVERSATIONS[conv]
    if (c.buyer !== buyer || !visibleSellers.has(c.seller)) continue
    messagesAt(conv, at).forEach((m, i) => { if (m.from !== 'buyer') add({ id: `reply:${conv}:${i}`, type: 'messages', at: m.at, title: `${sellerName(c.seller)} replied`, detail: clip(m.text), target: { kind: 'chat', id: c.seller } }) })
  }
  // Collections picked from the Buyer's seeded signals (stable: a later Like or Save does not rewrite history), the two best.
  const signals = seedSignals(buyer)
  for (const row of orderedCollections(signals, at).filter(r => r.count > 0).slice(0, 2)) {
    const c = COLLECTION_BY_ID[row.id]
    add({ id: `collection:${row.id}`, type: 'collections', at: fixtureTime(`${buyer}|${row.id}`, 1, 30), title: `Picked for you: ${c.title}`, detail: clip(c.blurb), target: { kind: 'collection', id: row.id } })
  }
  // New Sellers near the Buyer (same city, area first) the Buyer does not follow yet, at most two.
  const near = rankNearby(
    [...visibleSellers].filter(s => !follows.includes(s) && isNewSeller(s as never, at)).map(s => ({ id: s, city: sellerRec(s).city ?? '', area: sellerRec(s).area })), geo,
  ).slice(0, 2)
  for (const s of near) add({ id: `newseller:${s}`, type: 'sellers', at: fixtureTime(`${buyer}|${s}`, 6, 60), title: `${sellerName(s)} is new on Adulis`, detail: `${sellerRec(s).area}${record?.city ? `, ${sellerRec(s).city}` : ''}`, target: { kind: 'seller', id: s } })

  if (simulation && sim) {
    // The Buyer's six newest simulated Order events that the simulated clock has reached.
    const events = ordersOfBuyer(sim, buyer).flatMap(o => (sim.events[o.id] ?? []).filter(e => reached(e.at, sim.now)).map(e => ({ o, e })))
      .sort((a, b) => b.e.at.localeCompare(a.e.at) || b.e.index - a.e.index || a.o.id.localeCompare(b.o.id)).slice(0, 6)
    for (const { o, e } of events) add({ id: `order:${o.id}:${e.index}`, type: 'orders', at: e.at, title: `Order ${o.id}: ${STATUS_LABEL[e.state]}`, detail: `${sellerName(o.sellerId)} · ${MODE_LABEL[o.mode]} (simulation)`, target: { kind: 'order', id: o.id } })
    // COURIER-FIX-01: a Courier Delivery Order still waiting for a Courier while its Seller does not offer Courier Delivery now is on hold: say so (one stable id per Order, so no duplicate on rerender).
    // A Courier-operational event for an Order already in Courier custody, or for history, is never rewritten: only the waiting Order changes.
    for (const o of ordersOfBuyer(sim, buyer)) {
      const seller = (CATALOGUE.sellers as unknown as { seller_id: string; name: string; lifecycle: string; fulfilment: string }[]).find(s => s.seller_id === o.sellerId)
      if (o.mode !== 'COURIER_DELIVERY' || o.status !== 'READY_FOR_DELIVERY' || o.assignedCourier || !seller) continue
      const el = courierDelivery({ id: seller.seller_id, name: seller.name, lifecycle: seller.lifecycle, fulfilment: seller.fulfilment }, sim)
      if (!el.eligible) add({ id: `order-hold:${o.id}`, type: 'orders', at: (sim.events[o.id] ?? []).at(-1)?.at ?? isoAt(sim.now), title: `Order ${o.id}: delivery on hold`, detail: `${seller.name} is not offering Courier Delivery right now (simulation)`, target: { kind: 'order', id: o.id } })
    }
    for (const c of OPERATIONS.claims as unknown as { claim_id: string; order_id: string; buyer_id: string; outcome: string; basis: string; decided_at: string }[]) {
      if (c.buyer_id === buyer && reached(c.decided_at, sim.now)) add({ id: `claim:${c.claim_id}`, type: 'claims', at: c.decided_at, title: `Claim ${c.claim_id} decided`, detail: `Order ${c.order_id} · ${c.outcome.toLowerCase().replace(/_/g, ' ')} (simulation)`, target: { kind: 'order', id: c.order_id } })
    }
    for (const g of Object.values(sim.grants).filter(g => g.buyerId === buyer && g.state === 'AVAILABLE' && reached(g.eligibleAt, sim.now)).sort((a, b) => b.eligibleAt.localeCompare(a.eligibleAt) || a.id.localeCompare(b.id)).slice(0, 3)) {
      add({ id: `review:${g.id}`, type: 'reviews', at: g.eligibleAt, title: `Review your Order ${g.orderId}`, detail: `${sellerName(g.sellerId)} (simulation)`, target: { kind: 'order', id: g.orderId } })
    }
  }
  return out
}

// ---------- generated events ----------

/** What a Seller authored in this session that a Buyer could be told about (read from the Seller workspace by the Buyer app). */
export interface LiveFacts {
  scenes: readonly { id: string; seller: string }[]
  products: readonly { id: string; seller: string }[]
  stories: readonly { id: string; seller: string; text: string }[]
  /** Replies a Seller team member wrote in this Buyer's Chats. */
  replies: readonly { id: string; seller: string; text: string }[]
}
export const NO_LIVE_FACTS: LiveFacts = { scenes: [], products: [], stories: [], replies: [] }

/** Every generated event the Buyer's current effective records imply, sorted by id (deterministic). The caller stores only the ones not stored yet. */
export function liveCandidates(input: Pick<NotificationInput, 'buyer' | 'at' | 'follows' | 'savedProducts'>, facts: LiveFacts): Candidate[] {
  const { at, follows, savedProducts } = input
  const sellers = new Set<string>(buyerVisibleSellers())
  const followed = follows.filter(s => sellers.has(s))
  const out: Candidate[] = []
  // A price below the dataset's own current price, on a saved Product or one of a followed Seller (an id per price, so a further reduction is a new event).
  const watched = [...new Set([...savedProducts, ...followed.flatMap(s => liveSellerProductsAt(s as never, at))])]
  for (const id of watched) {
    const before = seedPrice(id)
    if (before === undefined || !visibleProduct(id, at)) continue
    const now = currentPrice(id as never)
    if (now < before) out.push({ id: `price:${id}:${now}`, type: savedProducts.includes(id) ? 'saved' : 'sellers', kind: 'price', a: id, b: String(now) })
  }
  for (const id of savedProducts) {
    if (baseProduct(id) && baseProduct(id)!.availability !== 'Out of Stock' && visibleProduct(id, at) && LIVE_PRODUCTS[id as keyof typeof LIVE_PRODUCTS].availability === 'Out of Stock') out.push({ id: `out:${id}`, type: 'saved', kind: 'out', a: id })
  }
  for (const s of facts.scenes) if (followed.includes(s.seller)) out.push({ id: `live-scene:${s.id}`, type: 'sellers', kind: 'scene', a: s.id })
  for (const p of facts.products) if (followed.includes(p.seller)) out.push({ id: `live-product:${p.id}`, type: 'sellers', kind: 'product', a: p.id })
  for (const s of facts.stories) if (followed.includes(s.seller)) out.push({ id: `live-story:${s.id}`, type: 'sellers', kind: 'story', a: s.seller, b: s.id, t: clip(s.text) })
  for (const r of facts.replies) if (sellers.has(r.seller)) out.push({ id: `live-reply:${r.id}`, type: 'messages', kind: 'reply', a: r.seller, b: r.id, t: clip(r.text) })
  return out.sort((x, y) => x.id.localeCompare(y.id))
}

/**
 * The candidates not stored yet, stamped in order after what is stored: `m` = `baseMinutes` (the session's prototype clock) + the number already stored + 1..n.
 * Returns [] when everything is stored, so the caller dispatches nothing and a re-render or a remount can never add a duplicate.
 */
export function reconcile(stored: readonly Generated[], candidates: readonly Candidate[], baseMinutes: number): Generated[] {
  const have = new Set(stored.map(g => g.id))
  const fresh = candidates.filter((c, i) => !have.has(c.id) && candidates.findIndex(o => o.id === c.id) === i)
  return fresh.map((c, i) => ({ ...c, m: baseMinutes + stored.length + i + 1 }))
}

function renderGenerated(g: Generated): Omit<BuyerNotification, 'generated'> {
  const at = isoAt(g.m)
  switch (g.kind) {
    case 'price': return { id: g.id, type: g.type, at, title: `Price drop: ${productName(g.a)}`, detail: `${sellerName(LIVE_PRODUCTS[g.a as keyof typeof LIVE_PRODUCTS]?.seller ?? '')} · now ${formatEtb(Number(g.b))}`, target: { kind: 'product', id: g.a } }
    case 'out': return { id: g.id, type: g.type, at, title: `${productName(g.a)} is out of stock`, detail: `${sellerName(LIVE_PRODUCTS[g.a as keyof typeof LIVE_PRODUCTS]?.seller ?? '')} · saved in your Collections`, target: { kind: 'product', id: g.a } }
    case 'scene': return { id: g.id, type: g.type, at, title: `New Scene from ${sellerName(LIVE_POSTS[g.a as keyof typeof LIVE_POSTS]?.seller ?? '')}`, detail: clip(sceneTitle(g.a)), target: { kind: 'scene', id: g.a } }
    case 'product': return { id: g.id, type: g.type, at, title: `New Product from ${sellerName(LIVE_PRODUCTS[g.a as keyof typeof LIVE_PRODUCTS]?.seller ?? '')}`, detail: productName(g.a), target: { kind: 'product', id: g.a } }
    case 'story': return { id: g.id, type: g.type, at, title: `${sellerName(g.a)} shared a Story`, detail: g.t ?? '', target: { kind: 'story', id: g.a } }
    case 'reply': return { id: g.id, type: g.type, at, title: `${sellerName(g.a)} replied`, detail: g.t ?? '', target: { kind: 'chat', id: g.a } }
  }
}

// ---------- the list ----------

/** Whether a notification's target can still be opened by a Buyer (fail closed). */
export function targetOpen(t: Target, at: Moment, sim: SimState | null): boolean {
  switch (t.kind) {
    case 'product': return visibleProduct(t.id, at)
    case 'scene': return isBuyerVisiblePostAt(t.id as never, at)
    case 'seller': case 'story': case 'chat': return buyerVisibleSellers().includes(t.id as never)
    case 'collection': { const m = collectionMembers(t.id, at); return m.products.length + m.scenes.length > 0 }
    case 'order': return !!sim?.orders[t.id]
  }
}

/** Every notification of the Buyer, newest first (ties by id), fixtures and generated events together, without duplicates and without a dead target. */
export function buildNotifications(input: NotificationInput): BuyerNotification[] {
  const sim = input.simulation ? input.sim : null
  const seen = new Set<string>()
  const all = [...fixtures({ ...input, sim }), ...input.generated.map(g => ({ ...renderGenerated(g), generated: true }))]
  return all
    .filter(n => (input.simulation || !SIMULATION_ONLY.includes(n.type)) && !seen.has(n.id) && seen.add(n.id) && targetOpen(n.target, input.at, sim))
    .sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id))
}

/** The list the Buyer sees and the bell counts: types the Buyer switched off are left out (a missing choice means on). */
export const visibleNotifications = (all: readonly BuyerNotification[], prefs: Partial<Record<string, boolean>>, simulation: boolean): BuyerNotification[] =>
  all.filter(n => (simulation || !SIMULATION_ONLY.includes(n.type)) && prefs[n.type] !== false)

/** A fixture older than SEED_READ_HOURS starts read; anything else is unread until the Buyer opens it or marks all read. Generated events always start unread. */
export const isRead = (n: BuyerNotification, read: readonly string[]): boolean => read.includes(n.id) || (!n.generated && n.at < seedReadBefore)
export const unreadCount = (list: readonly BuyerNotification[], read: readonly string[]): number => list.filter(n => !isRead(n, read)).length

