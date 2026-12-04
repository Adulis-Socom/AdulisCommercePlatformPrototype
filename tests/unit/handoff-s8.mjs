// Batch S8 (PROTO-STABILIZATION-001): COMP-OPS-01 "Offer to all" fan-out and HANDOFF-LINES-01 exact line + quantity handoffs, against the supplied
// operations dataset through the one shared action layer (src/simulation/orders.ts). No browser. `node tests/unit/handoff-s8.mjs`
import { readFileSync } from 'node:fs'
import { ASSIGNED_ELSEWHERE, CRED_TTL_MIN, apply, buildWorld, checkItems, currentCredential, custody, offerAllPlan, pendingOffers, replay, seedState } from '../../src/simulation/orders.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 400)}`); ok ? pass++ : fail++ }
const json = f => JSON.parse(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'))
const ops = json('src/marketplace/data/operations.json')
const W = buildWorld(ops, json('src/marketplace/data/catalogue.json')), seed = seedState(ops)
const P = { seller: id => ({ role: 'SELLER', id }), buyer: id => ({ role: 'BUYER', id }), courier: id => ({ role: 'COURIER', id }) }
const step = (s, a) => { const r = apply(W, s, a); if (!r.ok) throw new Error(`${a.type} refused: ${r.code} ${r.reason}`); return r.state }
const refused = (label, s, a, code) => { const r = apply(W, s, a); ck(label, !r.ok && r.code === code, r.ok ? 'accepted: ' + r.note : `${r.code}: ${r.reason}`); return r }
const newId = (before, after) => Object.keys(after.orders).find(k => !before.orders[k])
const create = (s, sid, mode, extra = {}) => { const n = step(s, { type: 'CREATE_ORDER', actor: P.seller(sid), buyerId: 'BY-02', mode, ...extra }); return [n, newId(s, n)] }
const ready = (s, sid, id) => step(step(s, { type: 'START_PREPARING', actor: P.seller(sid), orderId: id }), { type: 'MARK_READY', actor: P.seller(sid), orderId: id })
const offersFor = (s, id) => Object.values(s.offers).filter(f => f.orderId === id)
const grants = (s, id) => Object.values(s.grants).filter(g => g.orderId === id)
const OWNER4 = 'DS-04-TM01'
// Daniel (CR-01) is busy with SIM-O-0138 in the seed: completing it frees him, so Daniel and Samuel (CR-02) are both eligible for a DS-04 Courier Order.
const freed = step(step(seed, { type: 'PRESENT', actor: P.courier('CR-01'), orderId: 'SIM-O-0138', stage: 'DELIVERY' }), { type: 'SCAN', actor: P.buyer('BY-02'), orderId: 'SIM-O-0138', stage: 'DELIVERY' })
let [base, oid] = create(freed, 'DS-04', 'COURIER_DELIVERY', { productId: 'DS-04-P01' })
base = ready(base, 'DS-04', oid)
const all = (s, member = OWNER4, actor = P.seller('DS-04')) => ({ type: 'OFFER_ALL', actor, member, orderId: oid })

// ======================= COMP-OPS-01 =======================
{
  const plan = offerAllPlan(W, base, oid, P.seller('DS-04'), OWNER4)
  ck('plan: Daniel and Samuel are the eligible recipients (approved, verified, available, cover Addis Ababa); Mekdes, Yared, Bethel are not', plan.denied === null && plan.eligible.join() === 'CR-01,CR-02' && plan.recipients.join() === 'CR-01,CR-02', plan)
  ck('plan: each non-recipient carries its own reason (not in pool / not verified)', plan.verdicts.filter(v => !v.verdict.ok).every(v => v.verdict.reason.length > 0))
  const s1 = step(base, all())
  const fan = offersFor(s1, oid)
  ck('fan-out: exactly one PENDING offer per eligible Courier, one shared batch id, none assigned', fan.length === 2 && fan.every(f => f.status === 'PENDING' && f.batch === `${oid}-ALL1`) && fan.map(f => f.courierId).sort().join() === 'CR-01,CR-02' && s1.orders[oid].assignedCourier === null, fan)
  ck('notifications scoped to recipients: only Daniel and Samuel hold an offer for this Order', Object.values(s1.offers).filter(f => f.orderId === oid).every(f => ['CR-01', 'CR-02'].includes(f.courierId)))
  const retry = refused('retry is idempotent: a second Offer to all sends nothing (ALREADY_OFFERED)', s1, all(), 'ALREADY_OFFERED')
  ck('the refused retry left the offers unchanged (no duplicate offer or notification)', offersFor(s1, oid).length === 2 && !retry.ok)
  refused('wrong Seller: DS-01 cannot offer DS-04\'s Order', base, all(base, 'DS-01-TM01', P.seller('DS-01')), 'WRONG_PARTY')
  refused('a member of another Seller cannot act for DS-04', base, all(base, 'DS-01-TM01'), 'DENIED_SELLER')
  refused('staff permission: Sales support lacks seller.orders:courier_request', base, all(base, 'DS-04-TM03'), 'DENIED_ROLE')
  refused('staff permission: a revoked member cannot act', base, all(base, 'DS-04-TM09'), 'DENIED_MEMBERSHIP')
  refused('no member chosen is refused', base, all(base, 'NOPE'), 'NO_MEMBER')
  ck('Inventory and Admin may offer to all (role grants)', offerAllPlan(W, base, oid, P.seller('DS-04'), 'DS-04-TM04').denied === null && offerAllPlan(W, base, oid, P.seller('DS-04'), 'DS-04-TM02').denied === null)
  const off = step(base, { type: 'SET_COURIER_DELIVERY', actor: P.seller('DS-04'), member: OWNER4, enabled: false })
  refused('disabled Courier Delivery: Offer to all is refused with the Seller-level reason', off, all(), 'COURIER_DELIVERY_OFF')
  const offAfter = step(s1, { type: 'SET_COURIER_DELIVERY', actor: P.seller('DS-04'), member: OWNER4, enabled: false })
  ck('turning Courier Delivery off after the fan-out withdraws every pending fan-out offer', offersFor(offAfter, oid).every(f => f.status === 'WITHDRAWN'))
  refused('a withdrawn fan-out offer cannot be accepted', offAfter, { type: 'ACCEPT_OFFER', actor: P.courier('CR-02'), offerId: fan.find(f => f.courierId === 'CR-02').id }, 'OFFER_CLOSED')
  const reOn = step(offAfter, { type: 'SET_COURIER_DELIVERY', actor: P.seller('DS-04'), member: OWNER4, enabled: true })
  ck('re-enabled: withdrawn offers stay withdrawn and a new Offer to all sends a new batch', offersFor(reOn, oid).every(f => f.status === 'WITHDRAWN') && offersFor(step(reOn, all()), oid).filter(f => f.batch === `${oid}-ALL2` && f.status === 'PENDING').length === 2)
  // zero eligible: DS-02's only pool member is Daniel, busy in the seed
  let [z, zid] = create(seed, 'DS-02', 'COURIER_DELIVERY', { productId: Object.values(W.products).find(p => p.sellerId === 'DS-02' && p.published && p.stock > 0 && !p.variants).id })
  z = ready(z, 'DS-02', zid)
  const zr = refused('zero eligible: NO_ELIGIBLE_COURIERS', z, { type: 'OFFER_ALL', actor: P.seller('DS-02'), member: Object.values(W.members).find(m => m.sellerId === 'DS-02' && m.status === 'OWNER_RELATIONSHIP').id, orderId: zid }, 'NO_ELIGIBLE_COURIERS')
  ck('the zero-eligible explanation names Daniel and why', /Daniel \(courier is busy right now\)/.test(zr.reason ?? ''), zr.reason)
  refused('an Order that is not ready cannot be offered to all (NOT_READY)', create(freed, 'DS-04', 'COURIER_DELIVERY', { productId: 'DS-04-P01' })[0], { type: 'OFFER_ALL', actor: P.seller('DS-04'), member: OWNER4, orderId: `SIM-O-D${String(freed.serial + 1).padStart(3, '0')}` }, 'NOT_READY')
  // individual offer first, then Offer to all reaches only the rest
  const ind = step(base, { type: 'OFFER', actor: P.seller('DS-04'), orderId: oid, courierId: 'CR-02' })
  const mix = step(ind, all())
  ck('individual offer kept: after offering Samuel directly, Offer to all adds only Daniel (one outstanding offer per Order and Courier)', pendingOffers(mix, oid).length === 2 && pendingOffers(mix, oid).filter(f => f.courierId === 'CR-02').length === 1 && pendingOffers(mix, oid).find(f => f.courierId === 'CR-01').batch && !pendingOffers(mix, oid).find(f => f.courierId === 'CR-02').batch)
  refused('a direct offer to a Courier who already holds a fan-out offer is a duplicate', s1, { type: 'OFFER', actor: P.seller('DS-04'), orderId: oid, courierId: 'CR-01' }, 'DUPLICATE_OFFER')

  // competing acceptances: Samuel first, then Daniel; and the reverse
  const [fd, fs] = ['CR-01', 'CR-02'].map(c => fan.find(f => f.courierId === c).id)
  for (const [first, second, firstOffer, secondOffer] of [['CR-02', 'CR-01', fs, fd], ['CR-01', 'CR-02', fd, fs]]) {
    const won = step(s1, { type: 'ACCEPT_OFFER', actor: P.courier(first), offerId: firstOffer })
    ck(`${first} accepts first: assigned, COURIER_ASSIGNED, busy`, won.orders[oid].assignedCourier === first && won.orders[oid].status === 'COURIER_ASSIGNED' && won.availability[first] === 'BUSY')
    ck(`${second}'s sibling offer closed as assigned elsewhere in the same state change`, won.offers[secondOffer].status === 'EXPIRED' && won.offers[secondOffer].reason === ASSIGNED_ELSEWHERE)
    const late = refused(`${second}'s later acceptance is rejected (OFFER_CLOSED)`, won, { type: 'ACCEPT_OFFER', actor: P.courier(second), offerId: secondOffer }, 'OFFER_CLOSED')
    ck('the refusal says the Order was assigned elsewhere', /assigned elsewhere/.test(late.reason ?? ''), late.reason)
    refused(`${first} accepting again (stale retry) is rejected and assigns nothing twice`, won, { type: 'ACCEPT_OFFER', actor: P.courier(first), offerId: firstOffer }, 'OFFER_CLOSED')
    ck(`${second} stays available and gains no custody`, won.availability[second] === 'AVAILABLE' && won.events[oid].filter(e => e.state === 'COURIER_ASSIGNED').length === 1)
    const shown = step(won, { type: 'PRESENT', actor: P.seller('DS-04'), orderId: oid, stage: 'PICKUP' })
    refused(`no second custody grant: ${second} cannot scan the pickup`, shown, { type: 'SCAN', actor: P.courier(second), orderId: oid, stage: 'PICKUP' }, 'NOT_ASSIGNED')
    refused('Offer to all after assignment is refused (ALREADY_ASSIGNED)', won, all(), 'ALREADY_ASSIGNED')
  }
  // pool change between offer and acceptance
  const susp = step(s1, { type: 'SELLER_COURIER', actor: P.seller('DS-04'), member: OWNER4, courierId: 'CR-02', op: 'SUSPEND' })
  refused('Samuel suspended after the fan-out: his acceptance is refused at acceptance time', susp, { type: 'ACCEPT_OFFER', actor: P.courier('CR-02'), offerId: fs }, 'RELATIONSHIP_SUSPENDED')
  ck('the refused acceptance leaves his offer pending (suspension logic unchanged)', susp.offers[fs].status === 'PENDING')
  const dWins = step(susp, { type: 'ACCEPT_OFFER', actor: P.courier('CR-01'), offerId: fd })
  ck('Daniel then accepts and wins; Samuel\'s pending offer closes as assigned elsewhere', dWins.orders[oid].assignedCourier === 'CR-01' && dWins.offers[fs].status === 'EXPIRED' && dWins.offers[fs].reason === ASSIGNED_ELSEWHERE)
  const rein = step(dWins, { type: 'SELLER_COURIER', actor: P.seller('DS-04'), member: OWNER4, courierId: 'CR-02', op: 'REINSTATE' })
  refused('Samuel reinstated: the closed offer still cannot be accepted', rein, { type: 'ACCEPT_OFFER', actor: P.courier('CR-02'), offerId: fs }, 'OFFER_CLOSED')
  const removed = step(s1, { type: 'SELLER_COURIER', actor: P.seller('DS-04'), member: OWNER4, courierId: 'CR-01', op: 'REMOVE' })
  refused('Daniel removed from the pool after the fan-out: his acceptance is refused', removed, { type: 'ACCEPT_OFFER', actor: P.courier('CR-01'), offerId: fd }, 'RELATIONSHIP_REMOVED')
  ck('historical seeded offers are untouched by fan-outs', ['SIM-O-0139-OFF1', 'SIM-O-0139-OFF2', 'SIM-O-0141-OFF1'].every(id => JSON.stringify(s1.offers[id]) === JSON.stringify(seed.offers[id])))
}

// ======================= HANDOFF-LINES-01 =======================
const it = (lineId, quantity) => ({ lineId, quantity })
// Buyer Collection: 2 x DS-01-P02 + 1 x DS-01-P03
{
  let [s, id] = create(seed, 'DS-01', 'BUYER_COLLECTION', { productId: 'DS-01-P02', quantity: 2, extraProductId: 'DS-01-P03' })
  const S = P.seller('DS-01'), B = P.buyer('BY-02'), L1 = `${id}-L01`, L2 = `${id}-L02`
  ck('a demonstration Order can carry 2 lines with quantities (2 + 1) and a matching simulated total', s.lines[id].map(l => `${l.id}:${l.quantity}`).join() === `${L1}:2,${L2}:1` && s.orders[id].merchandise === s.lines[id].reduce((t, l) => t + l.line, 0))
  refused('a quantity beyond 5 or stock is refused', seed, { type: 'CREATE_ORDER', actor: S, buyerId: 'BY-02', mode: 'BUYER_COLLECTION', productId: 'DS-01-P09', quantity: 3 }, 'BAD_QUANTITY')
  refused('the second Product must differ from the first', seed, { type: 'CREATE_ORDER', actor: S, buyerId: 'BY-02', mode: 'BUYER_COLLECTION', productId: 'DS-01-P02', extraProductId: 'DS-01-P02' }, 'NO_PRODUCT')
  s = ready(s, 'DS-01', id)
  ck('default selection = every remaining line in full', JSON.stringify(checkItems(s, s.orders[id], 'DELIVERY')) === JSON.stringify({ ok: true, items: [it(L1, 2), it(L2, 1)] }))
  const pr = (items, st = s) => ({ type: 'PRESENT', actor: S, orderId: id, stage: 'DELIVERY', items })
  refused('wrong line (another Order\'s line) is refused', s, pr([it('SIM-O-0142-L01', 1)]), 'WRONG_LINE')
  refused('a duplicate line is refused', s, pr([it(L1, 1), it(L1, 1)]), 'DUPLICATE_LINE')
  refused('an excess quantity is refused', s, pr([it(L1, 3)]), 'EXCESS_QUANTITY')
  refused('a zero or fractional quantity is refused', s, pr([it(L1, 0.5)]), 'BAD_QUANTITY')
  refused('an empty selection is refused', s, pr([]), 'NO_ITEMS')
  refused('the Buyer cannot present the collection code (unauthorised giver)', s, { type: 'PRESENT', actor: B, orderId: id, stage: 'DELIVERY', items: [it(L1, 1)] }, 'WRONG_PARTY')
  s = step(s, pr([it(L1, 1)]))
  const tok1 = currentCredential(s, id, 'DELIVERY').token
  ck('the code is bound to the exact selection', JSON.stringify(currentCredential(s, id, 'DELIVERY').items) === JSON.stringify([it(L1, 1)]))
  refused('another Buyer cannot receive (unauthorised receiver)', s, { type: 'SCAN', actor: P.buyer('BY-01'), orderId: id, stage: 'DELIVERY', token: tok1 }, 'NOT_YOUR_ORDER')
  refused('the Seller cannot scan its own collection code', s, { type: 'SCAN', actor: S, orderId: id, stage: 'DELIVERY', token: tok1 }, 'WRONG_PARTY')
  const p1 = step(s, { type: 'SCAN', actor: B, orderId: id, stage: 'DELIVERY', token: tok1 })
  ck('partial collection: evidence records exactly 1 x line 1; the Order stays ready for collection, not completed, no Review Grant, no line received', JSON.stringify(p1.handoffs[id][0].items) === JSON.stringify([it(L1, 1)]) && p1.orders[id].status === 'READY_FOR_COLLECTION' && !p1.orders[id].finalHandoffId && grants(p1, id).length === 0 && p1.lines[id].every(l => !l.received))
  ck('reconcile: 1 of line 1 and 1 of line 2 remain', custody(p1, p1.orders[id]).map(r => r.remaining).join() === '1,1')
  refused('replay of the used code is refused', p1, { type: 'SCAN', actor: B, orderId: id, stage: 'DELIVERY', token: tok1 }, 'ALREADY_USED')
  refused('selecting more than remains after the partial handoff is refused', p1, pr([it(L1, 2)]), 'EXCESS_QUANTITY')
  const firstEvidence = JSON.stringify(p1.handoffs[id][0])
  let p2 = step(p1, pr(undefined))
  const tok2 = currentCredential(p2, id, 'DELIVERY').token
  ck('the next code defaults to the remaining 1 + 1', JSON.stringify(currentCredential(p2, id, 'DELIVERY').items) === JSON.stringify([it(L1, 1), it(L2, 1)]))
  const exp = step(p2, { type: 'ADVANCE_TIME', minutes: CRED_TTL_MIN })
  refused('an expired code is refused', exp, { type: 'SCAN', actor: B, orderId: id, stage: 'DELIVERY', token: tok2 }, 'EXPIRED')
  refused('a wrong code is refused', p2, { type: 'SCAN', actor: B, orderId: id, stage: 'DELIVERY', token: 'ADU-SIM-AAAA-BBBB' }, 'INCORRECT_TOKEN')
  const narrower = step(p2, pr([it(L2, 1)]))
  refused('changing the selection issues a new code and supersedes the old one', narrower, { type: 'SCAN', actor: B, orderId: id, stage: 'DELIVERY', token: tok2 }, 'SUPERSEDED')
  const done = step(p2, { type: 'SCAN', actor: B, orderId: id, stage: 'DELIVERY', token: tok2 })
  ck('the second scan completes: COMPLETED, final handoff = the completing record, every line received, one Review Grant', done.orders[id].status === 'COMPLETED' && done.orders[id].finalHandoffId === `${id}-H-DELIVERY-2` && done.lines[id].every(l => l.received) && grants(done, id).length === 1)
  ck('the first evidence record is unchanged (immutable)', JSON.stringify(done.handoffs[id][0]) === firstEvidence)
  ck('delivered quantities equal the ordered quantities', custody(done, done.orders[id], null).every(r => r.delivered === r.line.quantity))
}
// Seller Delivery: 2 x DS-12-P01, partial then failure; and partial then completion
{
  let [s, id] = create(seed, 'DS-12', 'SELLER_DELIVERY', { productId: 'DS-12-P01', quantity: 2 })
  const S = P.seller('DS-12'), B = P.buyer('BY-02'), L1 = `${id}-L01`
  s = step(ready(s, 'DS-12', id), { type: 'START_DELIVERY', actor: S, orderId: id })
  s = step(step(s, { type: 'PRESENT', actor: S, orderId: id, stage: 'DELIVERY', items: [it(L1, 1)] }), { type: 'SCAN', actor: B, orderId: id, stage: 'DELIVERY' })
  ck('Seller Delivery partial: still out for delivery, 1 of 2 delivered, no grant', s.orders[id].status === 'OUT_FOR_DELIVERY' && custody(s, s.orders[id]).map(r => `${r.delivered}/${r.remaining}`).join() === '1/1' && grants(s, id).length === 0)
  const failed = step(s, { type: 'FAIL_DELIVERY', actor: S, orderId: id, reason: 'BUYER_UNAVAILABLE' })
  ck('a failed attempt after a partial delivery ends the Seller Delivery as failed (never delivered), keeps the partial evidence, no grant', failed.orders[id].status === 'DELIVERY_FAILED' && failed.handoffs[id].length === 1 && grants(failed, id).length === 0 && failed.lines[id].every(l => !l.received))
  const done = step(step(s, { type: 'PRESENT', actor: S, orderId: id, stage: 'DELIVERY' }), { type: 'SCAN', actor: B, orderId: id, stage: 'DELIVERY' })
  ck('subsequent completion: COMPLETED with a Review Grant', done.orders[id].status === 'COMPLETED' && grants(done, id).length === 1)
}
// Courier Delivery: pickup in two parts, final delivery in two parts; failure -> return of what the Courier holds
{
  let [s, id] = create(freed, 'DS-04', 'COURIER_DELIVERY', { productId: 'DS-04-P01', quantity: 2, extraProductId: 'DS-04-P04' })
  const S = P.seller('DS-04'), B = P.buyer('BY-02'), C = P.courier('CR-02'), L1 = `${id}-L01`, L2 = `${id}-L02`
  s = ready(s, 'DS-04', id)
  s = step(s, { type: 'OFFER', actor: S, orderId: id, courierId: 'CR-02' })
  s = step(s, { type: 'ACCEPT_OFFER', actor: C, offerId: pendingOffers(s, id)[0].id })
  s = step(s, { type: 'PRESENT', actor: S, orderId: id, stage: 'PICKUP', items: [it(L2, 1)] })
  refused('an unauthorised Courier (Daniel) cannot receive the pickup', s, { type: 'SCAN', actor: P.courier('CR-01'), orderId: id, stage: 'PICKUP' }, 'NOT_ASSIGNED')
  s = step(s, { type: 'SCAN', actor: C, orderId: id, stage: 'PICKUP' })
  ck('partial pickup: custody of line 2 only; the Order stays Courier assigned (pickup open)', s.orders[id].status === 'COURIER_ASSIGNED' && custody(s, s.orders[id], null).map(r => r.picked).join() === '0,1')
  refused('transport cannot start before every item is picked up', s, { type: 'START_TRANSPORT', actor: C, orderId: id }, 'BAD_STATE')
  refused('the Courier cannot present a final code while the pickup is open', s, { type: 'PRESENT', actor: C, orderId: id, stage: 'DELIVERY' }, 'NO_HANDOFF_OPEN')
  // the invariant behind it: final delivery is measured against picked-up custody
  const forced = { ...s, orders: { ...s.orders, [id]: { ...s.orders[id], status: 'OUT_FOR_DELIVERY' } } }
  ck('final delivery never exceeds the picked-up quantity: line 1 (not picked up) is NOT_IN_CUSTODY', checkItems(forced, forced.orders[id], 'DELIVERY', [it(L1, 1)]).code === 'NOT_IN_CUSTODY')
  s = step(step(s, { type: 'PRESENT', actor: S, orderId: id, stage: 'PICKUP' }), { type: 'SCAN', actor: C, orderId: id, stage: 'PICKUP' })
  ck('second pickup completes the stage: PICKUP_VERIFIED, two pickup records', s.orders[id].status === 'PICKUP_VERIFIED' && s.handoffs[id].filter(h => h.stage === 'PICKUP').map(h => h.id).join() === `${id}-H-PICKUP,${id}-H-PICKUP-2`)
  s = step(s, { type: 'START_TRANSPORT', actor: C, orderId: id })
  refused('the Seller cannot present the final code of a Courier Delivery', s, { type: 'PRESENT', actor: S, orderId: id, stage: 'DELIVERY' }, 'WRONG_PARTY')
  s = step(step(s, { type: 'PRESENT', actor: C, orderId: id, stage: 'DELIVERY', items: [it(L1, 2)] }), { type: 'SCAN', actor: B, orderId: id, stage: 'DELIVERY' })
  ck('partial final delivery: still out for delivery, Courier still busy, no grant, nothing received', s.orders[id].status === 'OUT_FOR_DELIVERY' && s.availability['CR-02'] === 'BUSY' && grants(s, id).length === 0 && s.lines[id].every(l => !l.received))
  refused('a line already delivered in full cannot be delivered again', s, { type: 'PRESENT', actor: C, orderId: id, stage: 'DELIVERY', items: [it(L1, 1)] }, 'NOTHING_REMAINING')
  const fin = step(step(s, { type: 'PRESENT', actor: C, orderId: id, stage: 'DELIVERY' }), { type: 'SCAN', actor: B, orderId: id, stage: 'DELIVERY' })
  ck('the rest delivered: COMPLETED, Courier free, one grant, final handoff recorded', fin.orders[id].status === 'COMPLETED' && fin.availability['CR-02'] === 'AVAILABLE' && grants(fin, id).length === 1 && fin.orders[id].finalHandoffId === `${id}-H-DELIVERY-2`)
  // failure after the partial final delivery: the return takes back exactly what the Courier still holds
  const fl = step(s, { type: 'FAIL_DELIVERY', actor: C, orderId: id, reason: 'BUYER_UNAVAILABLE' })
  refused('a partial return is refused explicitly', fl, { type: 'PRESENT', actor: C, orderId: id, stage: 'RETURN', items: [] }, 'NO_ITEMS')
  ck('return default covers exactly the held item (line 2 x 1)', JSON.stringify(checkItems(fl, fl.orders[id], 'RETURN')) === JSON.stringify({ ok: true, items: [it(L2, 1)] }))
  refused('returning a delivered line is refused', fl, { type: 'PRESENT', actor: C, orderId: id, stage: 'RETURN', items: [it(L1, 1)] }, 'NOTHING_REMAINING')
  const back = step(step(fl, { type: 'PRESENT', actor: C, orderId: id, stage: 'RETURN' }), { type: 'SCAN', actor: S, orderId: id, stage: 'RETURN' })
  ck('return verified: RETURNED_TO_SELLER, the delivered line stays recorded, no grant, Courier free', back.orders[id].status === 'RETURNED_TO_SELLER' && custody(back, back.orders[id], null).map(r => `${r.delivered}+${r.returned}`).join() === '2+0,0+1' && grants(back, id).length === 0 && back.availability['CR-02'] === 'AVAILABLE')
}
// a two-line Courier Order where a partial return would be possible is refused
{
  let [s, id] = create(freed, 'DS-04', 'COURIER_DELIVERY', { productId: 'DS-04-P01', quantity: 2 })
  const S = P.seller('DS-04'), C = P.courier('CR-02'), L1 = `${id}-L01`
  s = ready(s, 'DS-04', id); s = step(s, { type: 'OFFER', actor: S, orderId: id, courierId: 'CR-02' }); s = step(s, { type: 'ACCEPT_OFFER', actor: C, offerId: pendingOffers(s, id)[0].id })
  s = step(step(s, { type: 'PRESENT', actor: S, orderId: id, stage: 'PICKUP' }), { type: 'SCAN', actor: C, orderId: id, stage: 'PICKUP' })
  s = step(step(s, { type: 'START_TRANSPORT', actor: C, orderId: id }), { type: 'FAIL_DELIVERY', actor: C, orderId: id, reason: 'BUYER_UNAVAILABLE' })
  refused('returning 1 of the 2 held units is refused (PARTIAL_RETURN)', s, { type: 'PRESENT', actor: C, orderId: id, stage: 'RETURN', items: [it(L1, 1)] }, 'PARTIAL_RETURN')
}
// historical evidence: supplied Handoffs (no items) count as the whole Order
ck('supplied history: a completed seeded Order has every line delivered in full by its item-less Handoffs', custody(seed, seed.orders['SIM-O-0001'], null).every(r => r.delivered === r.line.quantity))
// a saved session (fan-out, acceptance, partial pickup) replays to the same state
{
  const lg = [all(), { type: 'ACCEPT_OFFER', actor: P.courier('CR-02'), offerId: offersFor(step(base, all()), oid).find(f => f.courierId === 'CR-02').id }, { type: 'PRESENT', actor: P.seller('DS-04'), orderId: oid, stage: 'PICKUP', items: [it(`${oid}-L01`, 1)] }]
  const r1 = replay(W, base, lg), r2 = replay(W, base, lg)
  ck('an S8 action log replays deterministically and completely', r1.skipped === 0 && JSON.stringify(r1.state) === JSON.stringify(r2.state) && r1.state.orders[oid].assignedCourier === 'CR-02', r1.skipped)
}

console.log(`\nhandoff-s8: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
