// COURIER-FIX-01 (FR-030): the ONE effective Courier Delivery eligibility (src/simulation/courier-delivery.ts) and its enforcement in the shared action layer
// (src/simulation/orders.ts, relationships.ts), against the supplied operations dataset (no browser). `node tests/unit/courier-delivery.mjs`
import { readFileSync } from 'node:fs'
import { apply, buildWorld, canReceiveOffers, courierEligibility, expectedHandoff, seedState } from '../../src/simulation/orders.ts'
import { CONFIG_LABEL, configOf, courierDelivery, sourceMethods } from '../../src/simulation/courier-delivery.ts'
import { classify, canApply, inviteCandidates, opsFor, statusOf } from '../../src/simulation/relationships.ts'
import { DEFAULT_SNAPSHOT } from '../../src/demo-data/index.ts'
import { seedSignals } from '../../src/discovery/rank.ts'
import { OPERATIONS } from '../../src/marketplace/import.ts'
import { buildNotifications } from '../../src/notifications/buyer.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 300)}`); ok ? pass++ : fail++ }
const json = f => JSON.parse(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'))
const cat = json('src/marketplace/data/catalogue.json'), ops = json('src/marketplace/data/operations.json')
const W = buildWorld(ops, cat), seed = seedState(ops)
const S = id => ({ role: 'SELLER', id }), C = id => ({ role: 'COURIER', id }), B = id => ({ role: 'BUYER', id })
const ownerOf = id => ops.team_members.find(m => m.seller_id === id && m.membership_status === 'OWNER_RELATIONSHIP').member_id
const code = r => (r.ok ? 'OK' : r.code)
const step = (s, a) => { const r = apply(W, s, a); if (!r.ok) throw new Error(`${a.type} refused: ${r.code} ${r.reason}`); return r.state }
const toggle = (s, id, enabled) => apply(W, s, { type: 'SET_COURIER_DELIVERY', actor: S(id), member: ownerOf(id), enabled })
const set = (s, id, enabled) => step(s, { type: 'SET_COURIER_DELIVERY', actor: S(id), member: ownerOf(id), enabled })
const product = id => Object.values(W.products).find(p => p.sellerId === id && p.published && p.stock > 0 && !p.variants).id
const create = (s, id, mode = 'COURIER_DELIVERY', buyer = 'BY-02') => { const n = s.serial + 1, next = step(s, { type: 'CREATE_ORDER', actor: S(id), buyerId: buyer, mode, productId: product(id) }); return [next, `SIM-O-D${String(n).padStart(3, '0')}`] }
const ready = (s, id, orderId) => step(step(s, { type: 'START_PREPARING', actor: S(id), orderId }), { type: 'MARK_READY', actor: S(id), orderId })
const el = (s, id) => courierDelivery(W.sellers[id], s)

// ================= the five Seller fulfilment configurations =================
ck('source text parsing: Collection, Seller Delivery, both, neither', JSON.stringify([sourceMethods('Collection'), sourceMethods('Seller Delivery'), sourceMethods('Collection; Seller Delivery'), sourceMethods('Not configured')]) === JSON.stringify([{ collection: true, sellerDelivery: false }, { collection: false, sellerDelivery: true }, { collection: true, sellerDelivery: true }, { collection: false, sellerDelivery: false }]))
ck('configOf names the six combinations', [['collection'], ['sellerDelivery'], ['collection', 'sellerDelivery'], ['courier'], ['collection', 'courier'], []].map(ks => configOf({ collection: false, sellerDelivery: false, courier: false, ...Object.fromEntries(ks.map(k => [k, true])) })).join() === 'COLLECTION_ONLY,SELLER_DELIVERY_ONLY,MIXED_NON_COURIER,COURIER_ONLY,MIXED_COURIER,NONE' && Object.keys(CONFIG_LABEL).length === 6)
// real Sellers for four of the five; Courier-only has no Seller in the data, so a synthetic one (the source says nothing but the flag is on) stands in
const CASES = [
  { name: 'collection-only', id: 'DS-07', config: 'COLLECTION_ONLY', eligible: false },
  { name: 'Seller Delivery-only', id: 'DS-10', config: 'SELLER_DELIVERY_ONLY', eligible: false },
  { name: 'mixed non-Courier', id: 'DS-09', config: 'MIXED_NON_COURIER', eligible: false },
  { name: 'mixed Courier-enabled', id: 'DS-04', config: 'MIXED_COURIER', eligible: true },
]
for (const c of CASES) {
  const v = el(seed, c.id)
  ck(`${c.name} (${c.id}): config ${c.config}, Courier services ${c.eligible ? 'allowed' : 'refused'}${c.eligible ? '' : ' with code COURIER_DELIVERY_OFF'}`, v.config === c.config && v.eligible === c.eligible && (c.eligible || v.code === 'COURIER_DELIVERY_OFF'), v)
  const order = code(apply(W, seed, { type: 'CREATE_ORDER', actor: S(c.id), buyerId: 'BY-02', mode: 'COURIER_DELIVERY', productId: product(c.id) }))
  ck(`${c.name}: a Courier Delivery Order ${c.eligible ? 'can' : 'cannot'} be created (shared action layer)`, order === (c.eligible ? 'OK' : 'COURIER_NOT_ENABLED'), order)
  ck(`${c.name}: the source methods stay as the catalogue says (Courier Delivery is never part of the source text)`, !/courier/i.test(W.sellers[c.id].fulfilment))
}
{
  // Courier-only: no collection, no Seller Delivery, only Courier. Built from a Seller whose source text is empty ("Not configured") by turning the flag on in a world copy.
  const W2 = { ...W, sellers: { ...W.sellers, 'DS-04': { ...W.sellers['DS-04'], fulfilment: 'Not configured' } } }
  const v = courierDelivery(W2.sellers['DS-04'], seed)
  ck('Courier-only (synthetic): config COURIER_ONLY and eligible', v.config === 'COURIER_ONLY' && v.eligible)
  const off = courierDelivery(W2.sellers['DS-04'], { courierOn: { 'DS-04': false }, courierSet: {} })
  ck('Courier-only with the flag off is NONE and refused', off.config === 'NONE' && !off.eligible)
}
ck('the 23 Sellers by configuration: 5 collection-only, 3 Seller Delivery-only, 4 mixed non-Courier, 10 mixed Courier-enabled, 1 none; exactly the 10 mixed Courier-enabled are eligible', (() => {
  const counts = {}
  for (const id of Object.keys(W.sellers)) { const k = el(seed, id).config; counts[k] = (counts[k] ?? 0) + 1 }
  return JSON.stringify(counts) === JSON.stringify({ MIXED_COURIER: 10, MIXED_NON_COURIER: 4, SELLER_DELIVERY_ONLY: 3, COLLECTION_ONLY: 5, NONE: 1 }) || JSON.stringify(Object.entries(counts).sort()) === JSON.stringify(Object.entries({ MIXED_COURIER: 10, MIXED_NON_COURIER: 4, SELLER_DELIVERY_ONLY: 3, COLLECTION_ONLY: 5, NONE: 1 }).sort())
})() && Object.keys(W.sellers).filter(id => el(seed, id).eligible).length === 10 && ops.simulation_courier_settings.filter(s => s.courier_delivery_enabled).every(s => el(seed, s.seller_id).eligible))
ck('a Seller that is not ACTIVE is refused whatever its configuration (DS-23 suspended, DS-11 draft)', el(seed, 'DS-23').code === 'SELLER_NOT_ACTIVE' && el(seed, 'DS-11').code === 'SELLER_NOT_ACTIVE')
ck('an unknown Seller is refused', courierDelivery(undefined, seed).code === 'UNKNOWN_SELLER')

// ================= Courier status never makes a Seller eligible, and eligibility never approves a Courier =================
ck('approved but Seller off: Courier cannot receive offers (history is not eligibility)', (() => { const s = set(seed, 'DS-04', false); return statusOf(s, 'CR-02', 'DS-04') === 'APPROVED' && canReceiveOffers(W, s, 'CR-02', 'DS-04').code === 'COURIER_DELIVERY_OFF' })())
ck('approved + Seller on: eligible', canReceiveOffers(W, seed, 'CR-02', 'DS-04').ok)
ck('rejected (DS-14 application rejected after DS-14 turns Courier Delivery on) stays rejected through off/on and never receives offers', (() => {
  let s = set(seed, 'DS-14', true); s = step(s, { type: 'SELLER_COURIER', actor: S('DS-14'), member: ownerOf('DS-14'), courierId: 'CR-01', op: 'REJECT' })
  const rej = statusOf(s, 'CR-01', 'DS-14'); s = set(set(s, 'DS-14', false), 'DS-14', true)
  return rej === 'REJECTED' && statusOf(s, 'CR-01', 'DS-14') === 'REJECTED' && !canReceiveOffers(W, s, 'CR-01', 'DS-14').ok && opsFor('REJECTED').join() === 'INVITE'
})())
ck('suspended stays suspended through off/on: re-enabling does not auto-approve', (() => {
  let s = step(seed, { type: 'SELLER_COURIER', actor: S('DS-04'), member: ownerOf('DS-04'), courierId: 'CR-02', op: 'SUSPEND' })
  s = set(set(s, 'DS-04', false), 'DS-04', true)
  return statusOf(s, 'CR-02', 'DS-04') === 'SUSPENDED' && canReceiveOffers(W, s, 'CR-02', 'DS-04').code === 'RELATIONSHIP_SUSPENDED'
})())
ck('a seeded REJECTED (DS-10), SUSPENDED (DS-19) and REMOVED (DS-05) relationship is untouched by turning those Sellers on', ['DS-10', 'DS-19', 'DS-05'].every(id => { const s = set(seed, id, true); return Object.keys(seed.relStatus).every(k => s.relStatus[k] === seed.relStatus[k]) }))
ck('an INVITED and an APPLIED relationship stay as they were through off/on (no auto-approval)', (() => { const s = set(set(seed, 'DS-06', false), 'DS-06', true); const t = set(set(seed, 'DS-14', true), 'DS-14', false); return statusOf(s, 'CR-02', 'DS-06') === 'INVITED' && statusOf(t, 'CR-01', 'DS-14') === 'APPLIED' })())

// ================= relationship transitions =================
{
  const off = set(seed, 'DS-04', false)
  ck('Seller off: Approve, Invite and Reinstate are refused in the shared action layer; Reject, Suspend and Remove still work', (() => {
    const op = (s, sid, courier, o) => code(apply(W, s, { type: 'SELLER_COURIER', actor: S(sid), member: ownerOf(sid), courierId: courier, op: o }))
    const pending = set(seed, 'DS-14', false)
    return op(pending, 'DS-14', 'CR-01', 'APPROVE') === 'COURIER_DELIVERY_OFF' && op(off, 'DS-04', 'CR-03', 'INVITE') === 'COURIER_DELIVERY_OFF'
      && op(step(off, { type: 'SELLER_COURIER', actor: S('DS-04'), member: ownerOf('DS-04'), courierId: 'CR-02', op: 'SUSPEND' }), 'DS-04', 'CR-02', 'REINSTATE') === 'COURIER_DELIVERY_OFF'
      && op(pending, 'DS-14', 'CR-01', 'REJECT') === 'OK' && op(off, 'DS-04', 'CR-02', 'SUSPEND') === 'OK' && op(off, 'DS-04', 'CR-02', 'REMOVE') === 'OK'
  })())
  ck('Seller off: the Courier cannot apply or accept an invitation; a pending application can still be withdrawn', code(apply(W, set(seed, 'DS-14', false), { type: 'ACCEPT_INVITATION', actor: C('CR-01'), sellerId: 'DS-14' })) === 'NOT_INVITED'
    && code(apply(W, set(seed, 'DS-06', false), { type: 'ACCEPT_INVITATION', actor: C('CR-02'), sellerId: 'DS-06' })) === 'COURIER_DELIVERY_OFF'
    && code(apply(W, off, { type: 'APPLY', actor: C('CR-03'), sellerId: 'DS-04' })) === 'OUTSIDE_COVERAGE'
    && code(apply(W, seed, { type: 'WITHDRAW', actor: C('CR-01'), sellerId: 'DS-14' })) === 'OK')
  ck('opsFor hides admitting operations while off', opsFor('APPLIED', false).join() === 'REJECT' && opsFor(null, false).length === 0 && opsFor('SUSPENDED', false).join() === 'REMOVE' && opsFor('APPLIED', true).join() === 'APPROVE,REJECT')
  ck('invite candidates carry the reason while off', inviteCandidates(W, off, 'DS-04').every(k => /does not offer Courier Delivery/.test(k.blocker)) && Object.keys(W.sellers).some(id => el(seed, id).eligible && inviteCandidates(W, seed, id).some(k => k.blocker === null)))
  ck('Courier pools: a declared opportunity at a Seller without Courier Delivery is SELLER_INELIGIBLE, never ELIGIBLE (DS-16, DS-19)', classify(W, seed, 'CR-01', 'DS-16').group === 'SELLER_INELIGIBLE' && classify(W, seed, 'CR-02', 'DS-19').group === 'SELLER_INELIGIBLE' && !canApply(W, seed, 'CR-01', 'DS-16') && /does not offer Courier Delivery/.test(classify(W, seed, 'CR-01', 'DS-16').detail))
}

// ================= disabling: withdraw pending offers with a reason, preserve everything else =================
{
  const pendingIds = Object.values(seed.offers).filter(o => o.status === 'PENDING').map(o => o.id)
  const off = set(seed, 'DS-04', false), r = toggle(seed, 'DS-04', false)
  ck('turning DS-04 off withdraws exactly its pending offer (SIM-O-0139-OFF1) with a visible reason; DS-17 and DS-06 offers stay pending', pendingIds.length === 3 && off.offers['SIM-O-0139-OFF1'].status === 'WITHDRAWN' && /turned off Courier Delivery/.test(off.offers['SIM-O-0139-OFF1'].reason) && off.offers['SIM-O-0139-OFF1'].resolvedAt && off.offers['SIM-O-0140-OFF1'].status === 'PENDING' && off.offers['SIM-O-0141-OFF1'].status === 'PENDING')
  ck('the note says how many offers were withdrawn and that assigned deliveries continue', r.ok && /1 pending offer withdrawn/.test(r.note) && /continue/.test(r.note), r.note)
  ck('history is preserved: relationships, relationship events, comments, handoffs, Orders and accepted offers are identical', JSON.stringify([off.relStatus, off.relEvents, off.comments, off.handoffs, off.orders]) === JSON.stringify([seed.relStatus, seed.relEvents, seed.comments, seed.handoffs, seed.orders]) && Object.values(seed.offers).filter(o => o.status !== 'PENDING').every(o => JSON.stringify(off.offers[o.id]) === JSON.stringify(o)))
  ck('a withdrawn offer cannot be accepted or rejected (OFFER_CLOSED)', code(apply(W, off, { type: 'ACCEPT_OFFER', actor: C('CR-02'), offerId: 'SIM-O-0139-OFF1' })) === 'OFFER_CLOSED' && code(apply(W, off, { type: 'REJECT_OFFER', actor: C('CR-02'), offerId: 'SIM-O-0139-OFF1' })) === 'OFFER_CLOSED')
  const on = set(off, 'DS-04', true)
  ck('re-enabling does NOT resurrect the withdrawn offer (still WITHDRAWN, cannot be accepted); a fresh offer is needed and works', on.offers['SIM-O-0139-OFF1'].status === 'WITHDRAWN' && code(apply(W, on, { type: 'ACCEPT_OFFER', actor: C('CR-02'), offerId: 'SIM-O-0139-OFF1' })) === 'OFFER_CLOSED' && code(apply(W, on, { type: 'OFFER', actor: S('DS-04'), orderId: 'SIM-O-0139', courierId: 'CR-02' })) === 'OK')
  ck('the seed state is never mutated', seed.offers['SIM-O-0139-OFF1'].status === 'PENDING' && seed.courierOn['DS-04'] === true && Object.keys(seed.courierSet).length === 0)
  ck('turning it off or on twice is a no-op with the same state object', toggle(off, 'DS-04', false).state === off && toggle(seed, 'DS-04', true).state === seed)
  ck('source is reported: SEED until the Seller acts, then SELLER_SETTING', el(seed, 'DS-04').source === 'SEED' && el(off, 'DS-04').source === 'SELLER_SETTING')
}

// ================= direct action calls are rejected even if a control is hidden =================
{
  let [s, id] = create(seed, 'DS-04')
  s = ready(s, 'DS-04', id)
  s = step(s, { type: 'OFFER', actor: S('DS-04'), orderId: id, courierId: 'CR-02' })
  const offerId = Object.values(s.offers).find(o => o.orderId === id).id
  const off = set(s, 'DS-04', false)
  ck('OFFER on a waiting Courier Order is refused after the Seller turns Courier Delivery off (COURIER_DELIVERY_OFF)', code(apply(W, off, { type: 'OFFER', actor: S('DS-04'), orderId: id, courierId: 'CR-02' })) === 'COURIER_DELIVERY_OFF' && courierEligibility(W, off, id, 'CR-02').code === 'COURIER_DELIVERY_OFF')
  ck('the offer the Courier already held was withdrawn with the reason; the Order stays READY_FOR_DELIVERY (not cancelled, not abandoned)', off.offers[offerId].status === 'WITHDRAWN' && off.orders[id].status === 'READY_FOR_DELIVERY' && off.orders[id].assignedCourier === null)
  // defence in depth: a PENDING offer that somehow survives (state edited, not withdrawn) still cannot be accepted
  const stale = { ...s, courierOn: { ...s.courierOn, 'DS-04': false } }
  ck('ACCEPT_OFFER rechecks eligibility: a pending offer cannot be accepted once the Seller is off (even without the withdrawal)', code(apply(W, stale, { type: 'ACCEPT_OFFER', actor: C('CR-02'), offerId })) === 'COURIER_DELIVERY_OFF')
  ck('the Seller can still mark such an Order ready, and re-enabling lets it be offered again', (() => { const [a, oid] = create(seed, 'DS-04'); const a2 = set(a, 'DS-04', false); const b = ready(a2, 'DS-04', oid); return b.orders[oid].status === 'READY_FOR_DELIVERY' && code(apply(W, b, { type: 'OFFER', actor: S('DS-04'), orderId: oid, courierId: 'CR-02' })) === 'COURIER_DELIVERY_OFF' && code(apply(W, set(b, 'DS-04', true), { type: 'OFFER', actor: S('DS-04'), orderId: oid, courierId: 'CR-02' })) === 'OK' })())
}
{
  // a Seller that never offered Courier Delivery: an Order forced into the state is still refused by the relationship/pool layer, and the Courier-only action codes name a reason
  const forged = { ...seed, orders: { ...seed.orders, FORGED: { ...seed.orders['SIM-O-0139'], id: 'FORGED', sellerId: 'DS-09', status: 'READY_FOR_DELIVERY', assignedCourier: null } } }
  ck('a forged Courier Order at a Seller that never offered Courier Delivery cannot be offered to anyone', Object.keys(W.couriers).every(c => code(apply(W, forged, { type: 'OFFER', actor: S('DS-09'), orderId: 'FORGED', courierId: c })) !== 'OK'))
  const approvedElsewhere = { ...forged, relStatus: { ...forged.relStatus, 'CR-02|DS-09': 'APPROVED' } }
  ck('even an APPROVED relationship at that Seller yields COURIER_DELIVERY_OFF (history never grants eligibility)', code(apply(W, approvedElsewhere, { type: 'OFFER', actor: S('DS-09'), orderId: 'FORGED', courierId: 'CR-02' })) === 'COURIER_DELIVERY_OFF')
}

// ================= active custody continues =================
{
  let [s, id] = create(seed, 'DS-04'); s = ready(s, 'DS-04', id)
  s = step(s, { type: 'OFFER', actor: S('DS-04'), orderId: id, courierId: 'CR-02' })
  s = step(s, { type: 'ACCEPT_OFFER', actor: C('CR-02'), offerId: Object.values(s.offers).find(o => o.orderId === id && o.status === 'PENDING').id })
  const off = set(s, 'DS-04', false)
  ck('an Order already assigned to a Courier survives Courier Delivery being turned off: still COURIER_ASSIGNED to the same Courier, offer ACCEPTED, relationship approved', off.orders[id].status === 'COURIER_ASSIGNED' && off.orders[id].assignedCourier === 'CR-02' && Object.values(off.offers).find(o => o.orderId === id).status === 'ACCEPTED' && statusOf(off, 'CR-02', 'DS-04') === 'APPROVED')
  let t = step(off, { type: 'PRESENT', actor: S('DS-04'), orderId: id, stage: 'PICKUP' })
  t = step(t, { type: 'SCAN', actor: C('CR-02'), orderId: id, stage: 'PICKUP' })
  t = step(t, { type: 'START_TRANSPORT', actor: C('CR-02'), orderId: id })
  t = step(t, { type: 'PRESENT', actor: C('CR-02'), orderId: id, stage: 'DELIVERY' })
  t = step(t, { type: 'SCAN', actor: B('BY-02'), orderId: id, stage: 'DELIVERY' })
  ck('pickup, transport and the final handoff all complete while Courier Delivery is off: the Order COMPLETES and the Courier is freed', t.orders[id].status === 'COMPLETED' && t.availability['CR-02'] === 'AVAILABLE' && !courierDelivery(W.sellers['DS-04'], t).eligible)
  // a failed attempt and the return path also stay open
  let u = step(step(step(off, { type: 'PRESENT', actor: S('DS-04'), orderId: id, stage: 'PICKUP' }), { type: 'SCAN', actor: C('CR-02'), orderId: id, stage: 'PICKUP' }), { type: 'START_TRANSPORT', actor: C('CR-02'), orderId: id })
  u = step(u, { type: 'FAIL_DELIVERY', actor: C('CR-02'), orderId: id, reason: 'BUYER_UNAVAILABLE' })
  u = step(step(u, { type: 'PRESENT', actor: C('CR-02'), orderId: id, stage: 'RETURN' }), { type: 'SCAN', actor: S('DS-04'), orderId: id, stage: 'RETURN' })
  ck('a failed attempt and the return to the Seller also complete while off (authorised resolution path)', u.orders[id].status === 'RETURNED_TO_SELLER' && u.availability['CR-02'] === 'AVAILABLE')
  ck('the seeded SIM-O-0138 (out for delivery, CR-01) is not blocked by its Seller being off', (() => { const sid = seed.orders['SIM-O-0138'].sellerId; const o = set(seed, sid, false); return code(apply(W, step(o, { type: 'PRESENT', actor: C('CR-01'), orderId: 'SIM-O-0138', stage: 'DELIVERY' }), { type: 'SCAN', actor: B('BY-02'), orderId: 'SIM-O-0138', stage: 'DELIVERY' })) === 'OK' })())
}

// ================= who may change it =================
{
  const staff = ops.team_members.find(m => m.seller_id === 'DS-04' && m.member_id !== ownerOf('DS-04') && !m.roles.includes('ADMIN') && !m.roles.includes('OWNER'))
  ck('a team member without seller.store:fulfilment_update is refused', !staff || code(apply(W, seed, { type: 'SET_COURIER_DELIVERY', actor: S('DS-04'), member: staff.member_id, enabled: false })).startsWith('DENIED_'), staff && code(apply(W, seed, { type: 'SET_COURIER_DELIVERY', actor: S('DS-04'), member: staff.member_id, enabled: false })))
  ck('another Seller, a Courier, a Buyer or a missing member cannot change a Seller\'s Courier Delivery', code(apply(W, seed, { type: 'SET_COURIER_DELIVERY', actor: C('CR-01'), member: ownerOf('DS-04'), enabled: false })) === 'WRONG_PARTY' && code(apply(W, seed, { type: 'SET_COURIER_DELIVERY', actor: S('DS-04'), member: '', enabled: false })) === 'NO_MEMBER' && code(apply(W, seed, { type: 'SET_COURIER_DELIVERY', actor: S('DS-04'), member: ownerOf('DS-01'), enabled: false })).startsWith('DENIED_'))
  ck('a suspended Seller (DS-23) cannot switch it on', code(toggle(seed, 'DS-23', true)).startsWith('DENIED_') && !el(seed, 'DS-23').eligible)
  ck('a non-boolean value is refused', code(apply(W, seed, { type: 'SET_COURIER_DELIVERY', actor: S('DS-04'), member: ownerOf('DS-04'), enabled: 'yes' })) === 'BAD_VALUE')
}

// ================= notifications use the same decision =================
{
  let [s, id] = create(seed, 'DS-04', 'COURIER_DELIVERY', 'BY-02'); s = ready(s, 'DS-04', id)
  const g = seedSignals('BY-02')
  const list = sim => buildNotifications({ buyer: 'BY-02', at: DEFAULT_SNAPSHOT, simulation: true, follows: g.follows, savedProducts: g.savedProducts, sim, generated: [] })
  ck('no hold notification while the Seller offers Courier Delivery', !list(s).some(n => n.id === `order-hold:${id}`))
  const off = set(s, 'DS-04', false), a = list(off), b = list(off)
  ck('exactly one stable hold notification when it is off, the same on a rerender, targeting the Order', a.filter(n => n.id === `order-hold:${id}`).length === 1 && JSON.stringify(a) === JSON.stringify(b) && a.find(n => n.id === `order-hold:${id}`).target.id === id && a.find(n => n.id === `order-hold:${id}`).type === 'orders')
  ck('it disappears when Courier Delivery is turned back on', !list(set(off, 'DS-04', true)).some(n => n.id === `order-hold:${id}`))
  ck('the Current MVP never shows it (Order notifications are simulation-only)', !buildNotifications({ buyer: 'BY-02', at: DEFAULT_SNAPSHOT, simulation: false, follows: g.follows, savedProducts: g.savedProducts, sim: off, generated: [] }).some(n => /^order/.test(n.id)))
  ck('an Order in Courier custody gets no hold notification, whatever the Seller then does', (() => { let [x, oid] = create(seed, 'DS-04'); x = ready(x, 'DS-04', oid); x = step(x, { type: 'OFFER', actor: S('DS-04'), orderId: oid, courierId: 'CR-02' }); x = step(x, { type: 'ACCEPT_OFFER', actor: C('CR-02'), offerId: Object.values(x.offers).find(o => o.orderId === oid).id }); return !list(set(x, 'DS-04', false)).some(n => n.id === `order-hold:${oid}`) })())
}
ck('replaying the same action log twice gives the same state (the store replays its log)', (() => { const log = [{ type: 'SET_COURIER_DELIVERY', actor: S('DS-04'), member: ownerOf('DS-04'), enabled: false }, { type: 'SET_COURIER_DELIVERY', actor: S('DS-04'), member: ownerOf('DS-04'), enabled: true }]; const run = () => log.reduce((s, a) => step(s, a), seed); return JSON.stringify(run()) === JSON.stringify(run()) })())

console.log(`\ncourier-delivery: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
