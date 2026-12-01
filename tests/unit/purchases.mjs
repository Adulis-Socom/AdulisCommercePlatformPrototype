// BUYER-FIX-06 (FR-025): Purchased Products derived from the internal-simulation Orders (src/simulation/purchases.ts), reconciled against the SOURCE Order lines
// (operations.json read directly, never through the module under test) for all 11 Buyers, then against Orders that complete or are cancelled in a session.
// `node tests/unit/purchases.mjs` (no browser)
import { readFileSync } from 'node:fs'
import { apply, buildWorld, seedState, isoAt } from '../../src/simulation/orders.ts'
import { buyAgain, exclusion, purchaseRecords, purchasedProducts, reviewState } from '../../src/simulation/purchases.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 300)}`); ok ? pass++ : fail++ }
const json = f => JSON.parse(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'))
const cat = json('src/marketplace/data/catalogue.json'), ops = json('src/marketplace/data/operations.json')
const W = buildWorld(ops, cat), seed = seedState(ops)
const sum = (rows, f) => rows.reduce((a, r) => a + f(r), 0)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// ---- the independent expectation, straight from the source rows ----
const orderOf = Object.fromEntries(ops.orders.map(o => [o.order_id, o]))
const completedAt = Object.fromEntries(ops.order_events.filter(e => e.state === 'COMPLETED').map(e => [e.order_id, e.at]))
const eligible = buyer => ops.order_lines.filter(l => orderOf[l.order_id].buyer_id === buyer && orderOf[l.order_id].status === 'COMPLETED' && l.received === true)
const buyers = ops.buyers.map(b => b.buyer_id)
ck('there are 11 Buyers', buyers.length === 11, buyers)

// ---- 1. per Buyer: counts, quantities and totals equal the eligible source lines ----
for (const b of buyers) {
  const want = eligible(b)
  const recs = purchaseRecords(seed, b), groups = purchasedProducts(seed, b)
  const wantGroups = new Set(want.map(l => `${l.product_id}|${l.variant_id ?? ''}`))
  ck(`${b}: ${want.length} purchase records = the completed, received Order lines`, recs.length === want.length && same(recs.map(r => r.lineId).sort(), want.map(l => l.order_line_id).sort()), { got: recs.length, want: want.length })
  ck(`${b}: quantity ${sum(want, l => l.quantity)} and amount paid ETB ${sum(want, l => l.line_etb)} reconcile`, sum(recs, r => r.quantity) === sum(want, l => l.quantity) && sum(recs, r => r.line) === sum(want, l => l.line_etb) && sum(groups, g => g.quantity) === sum(want, l => l.quantity) && sum(groups, g => g.paid) === sum(want, l => l.line_etb))
  ck(`${b}: ${wantGroups.size} Product/Variant groups, each holding all of its records`, groups.length === wantGroups.size && sum(groups, g => g.records.length) === want.length && groups.every(g => g.records.every(r => `${r.product}|${r.variantId ?? ''}` === g.key)), { got: groups.length, want: wantGroups.size })
  ck(`${b}: every record carries its Order, Seller, Variant, unit price and completion date from the source`, recs.every(r => { const l = ops.order_lines.find(x => x.order_line_id === r.lineId), o = orderOf[r.orderId]; return l.order_id === r.orderId && o.seller_id === r.seller && l.variant_label === r.variantLabel && l.unit_etb === r.unit && r.completedAt === completedAt[r.orderId] && r.paidAt === o.paid_at && l.product_id === r.product }))
  ck(`${b}: records are newest first and groups are ordered by their latest purchase`, recs.every((r, i) => i === 0 || recs[i - 1].completedAt >= r.completedAt) && groups.every((g, i) => i === 0 || groups[i - 1].records[0].completedAt >= g.records[0].completedAt) && groups.every(g => g.records.every((r, i) => i === 0 || g.records[i - 1].completedAt >= r.completedAt)))
}
ck('across all Buyers: 183 purchase records, none invented', sum(buyers, b => purchaseRecords(seed, b).length) === 183 && eligible && sum(buyers, b => eligible(b).length) === 183)
ck('the three Buyers with no Orders have no Purchased Products (BY-03, BY-10, BY-11)', ['BY-03', 'BY-10', 'BY-11'].every(b => purchasedProducts(seed, b).length === 0 && !ops.orders.some(o => o.buyer_id === b)))

// ---- 2. excluded: cancelled, returned, failed, open and unreceived lines ----
const notCompleted = ops.orders.filter(o => o.status !== 'COMPLETED')
ck('there are source Orders that are not completed (cancelled, returned, failed, open) to exclude', notCompleted.length === 9 && new Set(notCompleted.map(o => o.status)).size >= 5, notCompleted.map(o => o.status))
for (const o of notCompleted) {
  const lines = ops.order_lines.filter(l => l.order_id === o.order_id)
  ck(`${o.order_id} (${o.status}, ${o.buyer_id}) has ${lines.length} line(s), none a purchase`, !purchaseRecords(seed, o.buyer_id).some(r => r.orderId === o.order_id) && lines.every(l => exclusion(seed, o.order_id, l.order_line_id) === 'ORDER_NOT_COMPLETED'))
}
// a completed Order whose line was not received is excluded too (only the line, not the rest of the Order)
{
  const o = ops.orders.find(x => x.status === 'COMPLETED' && ops.order_lines.filter(l => l.order_id === x.order_id).length > 1)
  const ls = seed.lines[o.order_id]
  const s = { ...seed, lines: { ...seed.lines, [o.order_id]: ls.map((l, i) => (i === 0 ? { ...l, received: false } : l)) } }
  const got = purchaseRecords(s, o.buyer_id).filter(r => r.orderId === o.order_id)
  ck(`an unreceived line of a completed Order (${ls[0].id}) is excluded and its sibling stays`, got.length === ls.length - 1 && !got.some(r => r.lineId === ls[0].id) && exclusion(s, o.order_id, ls[0].id) === 'LINE_NOT_RECEIVED' && exclusion(s, o.order_id, ls[1].id) === null)
  const q = { ...seed, lines: { ...seed.lines, [o.order_id]: ls.map((l, i) => (i === 0 ? { ...l, quantity: 3, line: l.unit * 3 } : l)) } }
  const before = purchasedProducts(seed, o.buyer_id), after = purchasedProducts(q, o.buyer_id)
  ck('quantity and amount paid come from the Order line (a line of 3 adds 3 units and 3x the unit price)', sum(after, g => g.quantity) === sum(before, g => g.quantity) + 2 && sum(after, g => g.paid) === sum(before, g => g.paid) + 2 * ls[0].unit)
}

// ---- 3. grouping: repeated purchases are grouped, individual records are kept, Variants are separate groups ----
{
  const b = 'BY-01', groups = purchasedProducts(seed, b)
  const repeated = groups.filter(g => g.records.length > 1)
  ck('BY-01 has Products bought more than once, each shown once with every purchase kept', repeated.length > 0 && repeated.every(g => g.records.length === eligible(b).filter(l => `${l.product_id}|${l.variant_id ?? ''}` === g.key).length && new Set(g.records.map(r => r.orderId)).size === g.records.length), repeated.length)
  const withVariant = ops.order_lines.filter(l => l.variant_id && orderOf[l.order_id].status === 'COMPLETED')
  ck('a Variant purchase keeps its Variant label and is its own group', withVariant.every(l => { const r = purchaseRecords(seed, orderOf[l.order_id].buyer_id).find(x => x.lineId === l.order_line_id); return r && r.variantId === l.variant_id && r.variantLabel === l.variant_label && purchasedProducts(seed, orderOf[l.order_id].buyer_id).some(g => g.variantId === l.variant_id && g.records.some(x => x.lineId === r.lineId)) }))
  // two Variants of one Product are two groups, the same Variant twice is one
  const s2 = { ...seed, orders: { ...seed.orders, X1: { ...seed.orders[ops.orders[0].order_id], id: 'X1' } }, lines: { ...seed.lines, X1: [{ id: 'X1-L1', productId: 'P', variantId: 'V1', variantLabel: 'S', name: 'P', quantity: 1, unit: 10, line: 10, received: true }, { id: 'X1-L2', productId: 'P', variantId: 'V2', variantLabel: 'M', name: 'P', quantity: 1, unit: 10, line: 10, received: true }] }, events: { ...seed.events, X1: [{ orderId: 'X1', index: 1, state: 'COMPLETED', at: '2026-11-01T10:00:00+03:00', actor: 'SYSTEM_FIXTURE' }] } }
  const owner = s2.orders.X1.buyerId
  ck('two Variants of one Product are two groups under the same Product', purchasedProducts(s2, owner).filter(g => g.product === 'P').length === 2)
}

// ---- 4. the simulation: an Order that completes appears, one that is cancelled or still open does not; nobody else changes ----
const step = (s, a) => { const r = apply(W, s, a); if (!r.ok) throw new Error(`${a.type} refused: ${r.reason}`); return r.state }
const P = { seller: id => ({ role: 'SELLER', id }), buyer: id => ({ role: 'BUYER', id }) }
{
  const sid = 'DS-01', buyer = 'BY-02'
  const product = Object.values(W.products).find(p => p.sellerId === sid && p.published && p.stock > 0 && !p.variants)
  const others = buyers.filter(b => b !== buyer)
  const snap = Object.fromEntries(others.map(b => [b, JSON.stringify(purchasedProducts(seed, b))]))
  const base = purchaseRecords(seed, buyer).length
  let s = step(seed, { type: 'CREATE_ORDER', actor: P.seller(sid), buyerId: buyer, mode: 'BUYER_COLLECTION', productId: product.id })
  const id = Object.keys(s.orders).find(k => !seed.orders[k])
  const count = () => purchaseRecords(s, buyer).length
  ck('a new simulated Order (PAID) is not a purchase yet', count() === base)
  s = step(s, { type: 'START_PREPARING', actor: P.seller(sid), orderId: id }); ck('PREPARING is not a purchase', count() === base)
  s = step(s, { type: 'MARK_READY', actor: P.seller(sid), orderId: id }); ck('READY_FOR_COLLECTION is not a purchase', count() === base)
  s = step(s, { type: 'PRESENT', actor: P.seller(sid), orderId: id, stage: 'DELIVERY' }); ck('a presented but unscanned code is not a purchase', count() === base)
  s = step(s, { type: 'SCAN', actor: P.buyer(buyer), orderId: id, stage: 'DELIVERY' })
  ck('the verified final handoff completes the Order and it becomes a purchase', s.orders[id].status === 'COMPLETED' && count() === base + 1)
  const rec = purchaseRecords(s, buyer).find(r => r.orderId === id)
  ck('the new record has the Product, Seller, quantity 1, the price paid and the simulated completion time', rec.product === product.id && rec.seller === sid && rec.quantity === 1 && rec.unit === product.price && rec.line === product.price && rec.completedAt === isoAt(s.now) && rec.variantLabel === null, rec)
  ck('it is the newest purchase of the Buyer', purchaseRecords(s, buyer)[0].orderId === id && purchasedProducts(s, buyer).some(g => g.product === product.id && g.records[0].orderId === id))
  ck('no other Buyer\'s Purchased Products changed', others.every(b => JSON.stringify(purchasedProducts(s, b)) === snap[b]))
  // the review state follows the simulated clock
  ck('the Review Grant is not open until the simulated delay has passed (NOT_YET), then WRITE_NOW', reviewState(s, rec) === 'NOT_YET' && reviewState(step(s, { type: 'ADVANCE_TIME', minutes: 60 }), rec) === 'WRITE_NOW')
  const open = step(s, { type: 'ADVANCE_TIME', minutes: 60 })
  const done = step(open, { type: 'SUBMIT_REVIEW', actor: P.buyer(buyer), grantId: `${id}-GR1`, serviceStars: 5, serviceText: 'ok', ratings: [{ orderLineId: `${id}-L01`, stars: 4, text: '' }] })
  ck('after the review is written, the line is RATED', reviewState(done, rec) === 'RATED')
  const noRating = step(open, { type: 'SUBMIT_REVIEW', actor: P.buyer(buyer), grantId: `${id}-GR1`, serviceStars: 5, serviceText: '', ratings: [] })
  ck('a review that rated no Product leaves the line ORDER_REVIEWED (a used grant cannot be reused)', reviewState(noRating, rec) === 'ORDER_REVIEWED')

  // a Buyer Collection Order cancelled while preparing never appears
  let c = step(seed, { type: 'CREATE_ORDER', actor: P.seller(sid), buyerId: buyer, mode: 'BUYER_COLLECTION', productId: product.id })
  const cid = Object.keys(c.orders).find(k => !seed.orders[k])
  c = step(step(c, { type: 'START_PREPARING', actor: P.seller(sid), orderId: cid }), { type: 'CANCEL', actor: P.seller(sid), orderId: cid })
  ck('a cancelled Order is never a purchase', c.orders[cid].status === 'CANCELLED' && purchaseRecords(c, buyer).length === base && exclusion(c, cid, `${cid}-L01`) === 'ORDER_NOT_COMPLETED')
}

// ---- 5. the review state of the seeded purchases is the source's own ----
{
  const ratedLines = new Set(ops.product_ratings.map(p => p.order_line_id))
  const reviewVisible = Object.fromEntries(ops.reviews.map(r => [r.review_id, r.visibility === 'PUBLISHED']))
  const lineReview = Object.fromEntries(ops.product_ratings.map(p => [p.order_line_id, p.review_id]))
  const grantOrders = new Set(ops.review_grants.map(g => g.order_id))
  let rated = 0, bad = []
  for (const b of buyers) for (const r of purchaseRecords(seed, b)) {
    const st = reviewState(seed, r)
    if (ratedLines.has(r.lineId)) { rated++; if (st !== (reviewVisible[lineReview[r.lineId]] ? 'RATED' : 'HELD')) bad.push([r.lineId, st]) }
    else if (!grantOrders.has(r.orderId)) { if (st !== 'NONE') bad.push([r.lineId, st]) }
    else if (!['WRITE_NOW', 'NOT_YET', 'ORDER_REVIEWED'].includes(st)) bad.push([r.lineId, st])
  }
  ck(`every seeded purchase has the review state the source implies (${rated} rated lines)`, bad.length === 0 && rated > 0, bad.slice(0, 4))
}

// ---- 6. Buy Again is resolved from TODAY's records, never from the old Order ----
{
  const g = { key: 'P|V', product: 'P', variantId: 'V', variantLabel: 'M / Olive', name: 'P', seller: 'DS-01', records: [{ unit: 1960 }], quantity: 1, paid: 1960 }
  const offer = o => ({ listed: true, optionListed: true, stock: 5, unit: 1960, ...o })
  const same_ = buyAgain(g, offer({})), up = buyAgain(g, offer({ unit: 2450 })), down = buyAgain(g, offer({ unit: 1500 }))
  ck('available at the same price: Buy Again offered, price unchanged', same_.state === 'AVAILABLE' && same_.can && same_.change === 'SAME' && same_.unit === 1960 && /same/.test(same_.note))
  ck('available at a higher price: says so with both prices', up.can && up.change === 'HIGHER' && up.unit === 2450 && /you paid ETB 1,960, today it is ETB 2,450/.test(up.note))
  ck('available at a lower price: says so', down.can && down.change === 'LOWER' && /today it is ETB 1,500/.test(down.note))
  const out = buyAgain(g, offer({ stock: 0 })), gone = buyAgain(g, offer({ optionListed: false })), unlisted = buyAgain(g, offer({ listed: false })), missing = buyAgain(g, null)
  ck('out of stock: not offered, says currently unavailable in that Variant', out.state === 'OUT_OF_STOCK' && !out.can && /Currently unavailable in M \/ Olive/.test(out.note))
  ck('Variant no longer offered: not offered, says so', gone.state === 'OPTION_UNAVAILABLE' && !gone.can && /no longer offered/.test(gone.note))
  ck('not listed (Seller or Product withdrawn) or a missing record: not offered, nothing current claimed, history unchanged', [unlisted, missing].every(x => x.state === 'NOT_LISTED' && !x.can && x.unit === null && x.change === null && /purchase history is unchanged/.test(x.note)))
}

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
