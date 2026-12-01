// BUYER-FIX-06 (FR-025): the Buyer's Purchased Products on the marketplace dataset, derived from the internal-simulation Orders. Pure TypeScript (no React, no
// clock, no storage): it reads the one simulation state (`SimState`, the seed folded over the accepted actions), so an Order that completes in the simulation
// shows up here and a cancelled, returned, failed or still-open one never does. INTERNAL_SIMULATION only: the Current MVP has no purchases and never reaches this.
//
// A purchase is one ORDER LINE of an Order that is COMPLETED and whose line was RECEIVED (a verified final handoff). Purchases of the same Product and Variant are
// grouped, each purchase record is kept (the group lists them), and nothing here is stored: it is recomputed from the Orders each time, so it cannot disagree with them.
// What a Buy Again would pay or find is NOT read from an old Order: it is resolved from the CURRENT records the caller passes in (`CurrentOffer`).
import { grantOfOrder, grantStatus } from './reviews.ts'
import type { SimOrder, SimState } from './orders.ts'

export interface PurchaseRecord {
  orderId: string; lineId: string; product: string; variantId: string | null; variantLabel: string | null; name: string; seller: string
  quantity: number
  /** What was paid per unit and for the whole line, in whole ETB, exactly as the Order line recorded them. */
  unit: number; line: number
  paidAt: string
  /** When the Order was completed (the final handoff was verified and the Order closed): the purchase date shown to the Buyer. */
  completedAt: string
}
export interface PurchaseGroup {
  key: string; product: string; variantId: string | null; variantLabel: string | null; name: string; seller: string
  /** Every purchase of this Product and Variant, newest first. */
  records: PurchaseRecord[]
  quantity: number; paid: number
}

const latestFirst = (a: PurchaseRecord, b: PurchaseRecord) => b.completedAt.localeCompare(a.completedAt) || b.orderId.localeCompare(a.orderId) || a.lineId.localeCompare(b.lineId)

/** The date an Order was completed: its last COMPLETED event (an Order that has none was not completed). */
const completedAtOf = (s: SimState, o: SimOrder): string | null => [...(s.events[o.id] ?? [])].reverse().find(e => e.state === 'COMPLETED')?.at ?? null

/** Why a line of one of the Buyer's Orders is NOT a purchase, or null when it is. Cancelled, returned, failed, open and unreceived lines are all excluded. */
export function exclusion(s: SimState, orderId: string, lineId: string): 'ORDER_NOT_COMPLETED' | 'LINE_NOT_RECEIVED' | null {
  const o = s.orders[orderId]
  if (!o || o.status !== 'COMPLETED' || !completedAtOf(s, o)) return 'ORDER_NOT_COMPLETED'
  const line = (s.lines[orderId] ?? []).find(l => l.id === lineId)
  return line?.received ? null : 'LINE_NOT_RECEIVED'
}

/** The Buyer's purchase records, newest first: one per received line of each of the Buyer's completed Orders. */
export function purchaseRecords(s: SimState, buyerId: string): PurchaseRecord[] {
  const out: PurchaseRecord[] = []
  for (const o of Object.values(s.orders)) {
    if (o.buyerId !== buyerId) continue
    const completedAt = completedAtOf(s, o)
    if (o.status !== 'COMPLETED' || !completedAt) continue
    for (const l of s.lines[o.id] ?? []) {
      if (!l.received) continue
      out.push({ orderId: o.id, lineId: l.id, product: l.productId, variantId: l.variantId, variantLabel: l.variantLabel, name: l.name, seller: o.sellerId, quantity: l.quantity, unit: l.unit, line: l.line, paidAt: o.paidAt, completedAt })
    }
  }
  return out.sort(latestFirst)
}

/** The Buyer's Purchased Products: records grouped by Product and Variant, the most recently bought group first. */
export function purchasedProducts(s: SimState, buyerId: string): PurchaseGroup[] {
  const groups = new Map<string, PurchaseGroup>()
  for (const r of purchaseRecords(s, buyerId)) { // already newest first, so each group's first record is its latest
    const key = `${r.product}|${r.variantId ?? ''}`
    const g = groups.get(key)
    if (g) { g.records.push(r); g.quantity += r.quantity; g.paid += r.line } else groups.set(key, { key, product: r.product, variantId: r.variantId, variantLabel: r.variantLabel, name: r.name, seller: r.seller, records: [r], quantity: r.quantity, paid: r.line })
  }
  return [...groups.values()]
}

// ---------- review status per purchase ----------
/**
 * Where a purchased line stands for review: NONE (no Review Grant on its Order), NOT_YET (the grant opens later in simulated time), WRITE_NOW (open),
 * RATED (a published Product Quality rating exists for this exact line), HELD (rated, but the review is held by moderation) or ORDER_REVIEWED (the Order was
 * reviewed without a rating for this line: a used grant cannot be reused). Writing the review is done on the Order, where the simulation allows it.
 */
export type ReviewState = 'NONE' | 'NOT_YET' | 'WRITE_NOW' | 'RATED' | 'HELD' | 'ORDER_REVIEWED'
export function reviewState(s: SimState, r: PurchaseRecord): ReviewState {
  const rating = Object.values(s.ratings).find(p => p.orderLineId === r.lineId)
  if (rating) return s.reviews[rating.reviewId]?.visibility === 'PUBLISHED' ? 'RATED' : 'HELD'
  const g = grantOfOrder(s, r.orderId)
  if (!g) return 'NONE'
  const st = grantStatus(s, g)
  return st === 'REVIEWED' ? 'ORDER_REVIEWED' : st
}

// ---------- Buy Again: today's availability and price ----------
/** What the Product is NOW (live records: the Seller's stock, price and discounts, the Seller's status, publication). `unit` is the price one unit pays now, in whole ETB. */
export interface CurrentOffer {
  /** Buyers can see the Product now (its Seller is Active and the Product is published). */
  listed: boolean
  /** The purchased Variant is still one of the Product's Variants (always true for a Product without Variants). */
  optionListed: boolean
  stock: number
  unit: number
}
export type BuyAgainState = 'AVAILABLE' | 'OUT_OF_STOCK' | 'OPTION_UNAVAILABLE' | 'NOT_LISTED'
export interface BuyAgain {
  state: BuyAgainState
  /** Whether Buy Again is offered: it only opens the Product to choose afresh, so it needs a listed Product and Variant in stock. */
  can: boolean
  /** Today's price per unit (whole ETB) when the Product is listed, else null; `change` compares it with the last purchase's unit price. */
  unit: number | null
  change: 'SAME' | 'HIGHER' | 'LOWER' | null
  note: string
}
const etb = (n: number) => `ETB ${n.toLocaleString('en-US')}`

/** Resolve Buy Again for a group from today's records. A missing record (`null`) is a Product no longer on Adulis; the purchase history is untouched either way. */
export function buyAgain(group: PurchaseGroup, now: CurrentOffer | null): BuyAgain {
  if (!now || !now.listed) return { state: 'NOT_LISTED', can: false, unit: null, change: null, note: 'No longer listed on Adulis. Your purchase history is unchanged.' }
  const last = group.records[0].unit
  const change = now.unit === last ? 'SAME' : now.unit > last ? 'HIGHER' : 'LOWER'
  const price = change === 'SAME' ? `Today's price is the same as when you bought it (${etb(now.unit)}).` : `Price changed: you paid ${etb(last)}, today it is ${etb(now.unit)}.`
  if (!now.optionListed) return { state: 'OPTION_UNAVAILABLE', can: false, unit: now.unit, change, note: `The ${group.variantLabel ?? 'option'} you bought is no longer offered. Open the Product to see what is available. ${price}` }
  if (now.stock <= 0) return { state: 'OUT_OF_STOCK', can: false, unit: now.unit, change, note: `Currently unavailable${group.variantLabel ? ` in ${group.variantLabel}` : ''}. ${price}` }
  return { state: 'AVAILABLE', can: true, unit: now.unit, change, note: price }
}
