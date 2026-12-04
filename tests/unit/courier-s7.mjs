// Batch S7 (PROTO-STABILIZATION-001): COURIER-GATE-01 (FR-040) Seller Console Couriers gate and COURIER-UX-02 (FR-041) Courier Pools sections, read-only
// application records and the Courier's own operations, against the supplied operations dataset (no browser). `node tests/unit/courier-s7.mjs`
import { readFileSync } from 'node:fs'
import { apply, buildWorld, seedState } from '../../src/simulation/orders.ts'
import { courierDelivery } from '../../src/simulation/courier-delivery.ts'
import { applicationsOf, classify, courierGate, courierOps, poolSections, statusOf } from '../../src/simulation/relationships.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 300)}`); ok ? pass++ : fail++ }
const json = f => JSON.parse(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'))
const cat = json('src/marketplace/data/catalogue.json'), ops = json('src/marketplace/data/operations.json')
const W = buildWorld(ops, cat), seed = seedState(ops)
const S = id => ({ role: 'SELLER', id }), C = id => ({ role: 'COURIER', id })
const ownerOf = id => ops.team_members.find(m => m.seller_id === id && m.membership_status === 'OWNER_RELATIONSHIP').member_id
const code = r => (r.ok ? 'OK' : r.code)
const step = (s, a) => { const r = apply(W, s, a); if (!r.ok) throw new Error(`${a.type} refused: ${r.code} ${r.reason}`); return r.state }
const setCd = (s, id, enabled) => step(s, { type: 'SET_COURIER_DELIVERY', actor: S(id), member: ownerOf(id), enabled })
const ids = rows => rows.map(r => r.sellerId).sort().join(',')

// ================= COURIER-UX-02: Pools sections (no "Not available to you") =================
const d0 = poolSections(W, seed, 'CR-01')
ck('Daniel at seed: 6 approved, invited DS-12, applied DS-14, no eligible opportunity (DS-16 has no Courier Delivery), history DS-05/DS-10/DS-19', d0.approved.length === 6 && ids(d0.invited) === 'DS-12' && ids(d0.applied) === 'DS-14' && d0.eligible.length === 0 && ids(d0.history) === 'DS-05,DS-10,DS-19', { inv: ids(d0.invited), app: ids(d0.applied), el: ids(d0.eligible), h: ids(d0.history) })
const listed = s => { const p = poolSections(W, s, 'CR-01'); return new Set([...p.approved, ...p.invited, ...p.applied, ...p.eligible, ...p.history].map(r => r.sellerId)) }
ck('pairs without a status, opportunity or history are not listed at all (DS-03 outside coverage, DS-11 draft, DS-21 no opportunity, DS-23 suspended, DS-16 off)', ['DS-03', 'DS-11', 'DS-21', 'DS-23', 'DS-16'].every(id => !listed(seed).has(id)))
const b0 = poolSections(W, seed, 'CR-05')
ck('Bethel (verification pending): nothing to list, and no Apply operation for any Seller', Object.values(b0).every(r => r.length === 0) && Object.keys(W.sellers).every(id => courierOps(W, seed, 'CR-05', id).length === 0))
const sam = poolSections(W, seed, 'CR-02')
ck('Samuel at seed: 4 approved, invited DS-06, no applications or history', sam.approved.length === 4 && ids(sam.invited) === 'DS-06' && sam.applied.length === 0 && sam.history.length === 0)

// ================= application records: stable id, state, timestamp, reason; reading changes nothing =================
const a14 = applicationsOf(W, seed, 'CR-01', 'DS-14')
ck('DS-14: one PENDING application, id CR-01-DS-14-A1, submitted 14 Oct, not decided, with a reason', a14.length === 1 && a14[0].id === 'CR-01-DS-14-A1' && a14[0].state === 'PENDING' && a14[0].submittedAt.startsWith('2026-10-14') && a14[0].decidedAt === null && /Curl Pantry/.test(a14[0].reason), a14)
const a10 = applicationsOf(W, seed, 'CR-01', 'DS-10')[0], a05 = applicationsOf(W, seed, 'CR-01', 'DS-05')[0], a19 = applicationsOf(W, seed, 'CR-01', 'DS-19')[0]
ck('DS-10 rejected (decided 23 Oct), DS-05 approved then removed, DS-19 approved then suspended: each application keeps its own outcome', a10.state === 'REJECTED' && a10.decidedAt.startsWith('2026-10-23') && a05.state === 'APPROVED' && a19.state === 'APPROVED', [a10, a05, a19])
ck('an invitation is not an application: DS-12 (invited) has no application record', applicationsOf(W, seed, 'CR-01', 'DS-12').length === 0)
const pendingWithoutApplied = Object.values(W.relationships).flatMap(r => applicationsOf(W, seed, r.courierId, r.sellerId).filter(a => a.state === 'PENDING' && statusOf(seed, r.courierId, r.sellerId) !== 'APPLIED').map(a => a.id))
ck('every seeded PENDING application belongs to a relationship whose status is APPLIED (115 pairs)', pendingWithoutApplied.length === 0, pendingWithoutApplied)
const before = JSON.stringify(seed)
for (const c of Object.keys(W.couriers)) { poolSections(W, seed, c); for (const id of Object.keys(W.sellers)) { applicationsOf(W, seed, c, id); courierOps(W, seed, c, id); classify(W, seed, c, id) } }
ck('reading sections, applications and operations for all 5 Couriers x 23 Sellers leaves the state byte-identical', JSON.stringify(seed) === before)

// ================= Courier operations: only what is permitted now, re-checked by the action layer =================
ck('Daniel may only WITHDRAW on DS-14; ACCEPT the DS-12 invitation; nothing on approved DS-01 or rejected DS-10', courierOps(W, seed, 'CR-01', 'DS-14').join() === 'WITHDRAW' && courierOps(W, seed, 'CR-01', 'DS-12').join() === 'ACCEPT_INVITATION' && courierOps(W, seed, 'CR-01', 'DS-01').length === 0 && courierOps(W, seed, 'CR-01', 'DS-10').length === 0)
let s = step(seed, { type: 'WITHDRAW', actor: C('CR-01'), sellerId: 'DS-14' })
const w14 = applicationsOf(W, s, 'CR-01', 'DS-14')
ck('Daniel withdraws DS-14: the same application id is now WITHDRAWN with a decision time; the pair stays listed under history (application history kept)', w14.length === 1 && w14[0].id === 'CR-01-DS-14-A1' && w14[0].state === 'WITHDRAWN' && !!w14[0].decidedAt && poolSections(W, s, 'CR-01').history.some(r => r.sellerId === 'DS-14'), w14)
ck('DS-14 (no Courier Delivery) is not an opportunity after the withdrawal: no Apply offered, and APPLY is refused by the action layer', courierOps(W, s, 'CR-01', 'DS-14').length === 0 && code(apply(W, s, { type: 'APPLY', actor: C('CR-01'), sellerId: 'DS-14' })) === 'SELLER_INELIGIBLE')
ck('a second WITHDRAW is refused (nothing to withdraw)', code(apply(W, s, { type: 'WITHDRAW', actor: C('CR-01'), sellerId: 'DS-14' })) === 'NOT_APPLIED')
s = setCd(seed, 'DS-16', true)
ck('DS-16 turns Courier Delivery on: an eligible opportunity for Daniel with APPLY', ids(poolSections(W, s, 'CR-01').eligible) === 'DS-16' && courierOps(W, s, 'CR-01', 'DS-16').join() === 'APPLY')
s = step(s, { type: 'APPLY', actor: C('CR-01'), sellerId: 'DS-16' })
const first = applicationsOf(W, s, 'CR-01', 'DS-16')
s = step(s, { type: 'WITHDRAW', actor: C('CR-01'), sellerId: 'DS-16' }); s = step(s, { type: 'APPLY', actor: C('CR-01'), sellerId: 'DS-16' })
const again = applicationsOf(W, s, 'CR-01', 'DS-16')
ck('apply, withdraw, apply again: two records; the first keeps its id and becomes WITHDRAWN, the new one is PENDING with a new id', first.length === 1 && again.length === 2 && again[0].id === first[0].id && again[0].state === 'WITHDRAWN' && again[1].state === 'PENDING' && again[1].id !== again[0].id && again.every(a => a.session), again)
ck('only the Seller decides: the Courier cannot approve itself (WRONG_PARTY), a Sales support member cannot approve (DENIED_ROLE), another Courier cannot withdraw it (NOT_APPLIED)', code(apply(W, s, { type: 'SELLER_COURIER', actor: C('CR-01'), member: ownerOf('DS-16'), courierId: 'CR-01', op: 'APPROVE' })) === 'WRONG_PARTY' && code(apply(W, s, { type: 'SELLER_COURIER', actor: S('DS-14'), member: 'DS-14-TM02', courierId: 'CR-01', op: 'APPROVE' })) === 'DENIED_ROLE' && code(apply(W, s, { type: 'WITHDRAW', actor: C('CR-02'), sellerId: 'DS-16' })) === 'NOT_APPLIED')
const ap = step(s, { type: 'SELLER_COURIER', actor: S('DS-16'), member: ownerOf('DS-16'), courierId: 'CR-01', op: 'APPROVE' })
ck('the Owner approves: the pending record becomes APPROVED; Daniel has no operation left there', applicationsOf(W, ap, 'CR-01', 'DS-16').at(-1).state === 'APPROVED' && courierOps(W, ap, 'CR-01', 'DS-16').length === 0)
const off12 = setCd(seed, 'DS-12', false)
ck('effective eligibility at action time: DS-12 turns Courier Delivery off, the invitation stays (history) but Accept is not offered and is refused', statusOf(off12, 'CR-01', 'DS-12') === 'INVITED' && courierOps(W, off12, 'CR-01', 'DS-12').length === 0 && code(apply(W, off12, { type: 'ACCEPT_INVITATION', actor: C('CR-01'), sellerId: 'DS-12' })) === 'COURIER_DELIVERY_OFF')
// disabled Sellers never come back as actionable opportunities, for every Courier, whatever is toggled
let t = seed
for (const id of ['DS-16', 'DS-19', 'DS-14']) t = setCd(t, id, true)
for (const id of ['DS-04', 'DS-16']) t = setCd(t, id, false)
const leaks = Object.keys(W.couriers).flatMap(c => poolSections(W, t, c).eligible.filter(r => !courierDelivery(W.sellers[r.sellerId], t).eligible).map(r => `${c}|${r.sellerId}`))
const applyLeaks = Object.keys(W.couriers).flatMap(c => Object.keys(W.sellers).filter(id => courierOps(W, t, c, id).includes('APPLY') && !courierDelivery(W.sellers[id], t).eligible).map(id => `${c}|${id}`))
ck('after mixed on/off toggles no Courier sees an eligible opportunity or an Apply for a Seller without Courier Delivery', leaks.length === 0 && applyLeaks.length === 0, { leaks, applyLeaks })
ck('Daniel keeps his DS-04 approved relationship (history) while DS-04 is off, with no operation', statusOf(t, 'CR-01', 'DS-04') === 'APPROVED' && poolSections(W, t, 'CR-01').approved.some(r => r.sellerId === 'DS-04') && courierOps(W, t, 'CR-01', 'DS-04').length === 0)

// ================= COURIER-GATE-01: the Seller Console Couriers gate =================
const g = (seller, member, st = seed) => courierGate(W, st, seller, member)
const o14 = g('DS-14', ownerOf('DS-14'))
ck('DS-14 (Courier Delivery off), Owner: may view, page blocked (COURIER_DELIVERY_OFF), may enable (settings shortcut)', o14.view.allowed && !o14.open && o14.verdict.code === 'COURIER_DELIVERY_OFF' && o14.canEnable.allowed)
const ss14 = g('DS-14', 'DS-14-TM02'), inv14 = g('DS-14', 'DS-14-TM03')
ck('DS-14 Sales support and Inventory: may view the blocked page, may NOT enable (contact the Owner)', ss14.view.allowed && !ss14.canEnable.allowed && ss14.canEnable.code === 'role' && inv14.view.allowed && !inv14.canEnable.allowed)
const ad18 = g('DS-18', 'DS-18-TM02'), an18 = g('DS-18', 'DS-18-TM05'), rv18 = g('DS-18', 'DS-18-TM09')
ck('DS-18: Admin may enable; Analyst may not even view (no seller.couriers:read); a revoked member may not view', ad18.view.allowed && ad18.canEnable.allowed && !an18.view.allowed && an18.view.code === 'role' && !rv18.view.allowed && rv18.view.code === 'membership')
const cm05 = g('DS-05', 'DS-05-TM03')
ck('DS-05 Campaign manager: not permitted to view Couriers', !cm05.view.allowed && cm05.view.code === 'role')
const su23 = g('DS-23', ownerOf('DS-23'))
ck('DS-23 (suspended): blocked with SELLER_NOT_ACTIVE and no enable shortcut even for the Owner', !su23.open && su23.verdict.code === 'SELLER_NOT_ACTIVE' && !su23.canEnable.allowed)
const on04 = g('DS-04', ownerOf('DS-04'))
ck('DS-04 (Courier Delivery on): open, no enable shortcut needed', on04.open && on04.view.allowed && !on04.canEnable.allowed)
ck('a member of another Seller cannot view this Seller\'s Couriers', !g('DS-14', ownerOf('DS-04')).view.allowed && g('DS-14', ownerOf('DS-04')).view.code === 'seller')
const before2 = JSON.stringify(seed)
for (const id of Object.keys(W.sellers)) for (const m of Object.values(W.members).filter(x => x.sellerId === id)) courierGate(W, seed, id, m.id)
ck('reading the gate for every Seller and member changes nothing (visiting enables nothing)', JSON.stringify(seed) === before2)

// action-layer refusals for a Seller without Courier Delivery, and the enable / disable transitions
const prod = Object.values(W.products).find(p => p.sellerId === 'DS-14' && p.published && p.stock > 0 && !p.variants)
ck('DS-14 off: INVITE and APPROVE refused (COURIER_DELIVERY_OFF); a Courier Delivery Order is refused (COURIER_NOT_ENABLED); REJECT (closing) still allowed', code(apply(W, seed, { type: 'SELLER_COURIER', actor: S('DS-14'), member: ownerOf('DS-14'), courierId: 'CR-02', op: 'INVITE' })) === 'COURIER_DELIVERY_OFF' && code(apply(W, seed, { type: 'SELLER_COURIER', actor: S('DS-14'), member: ownerOf('DS-14'), courierId: 'CR-01', op: 'APPROVE' })) === 'COURIER_DELIVERY_OFF' && (!prod || code(apply(W, seed, { type: 'CREATE_ORDER', actor: S('DS-14'), buyerId: 'BY-02', mode: 'COURIER_DELIVERY', productId: prod.id })) === 'COURIER_NOT_ENABLED') && code(apply(W, seed, { type: 'SELLER_COURIER', actor: S('DS-14'), member: ownerOf('DS-14'), courierId: 'CR-01', op: 'REJECT' })) === 'OK')
ck('only the Owner or an Admin turns it on: DS-14 Sales support refused (DENIED_ROLE); DS-18 Admin allowed', code(apply(W, seed, { type: 'SET_COURIER_DELIVERY', actor: S('DS-14'), member: 'DS-14-TM02', enabled: true })) === 'DENIED_ROLE' && code(apply(W, seed, { type: 'SET_COURIER_DELIVERY', actor: S('DS-18'), member: 'DS-18-TM02', enabled: true })) === 'OK')
let e = setCd(seed, 'DS-14', true)
ck('DS-14 on: the gate opens and INVITE is accepted; the pending application is untouched by enabling', g('DS-14', ownerOf('DS-14'), e).open && statusOf(e, 'CR-01', 'DS-14') === 'APPLIED' && code(apply(W, e, { type: 'SELLER_COURIER', actor: S('DS-14'), member: ownerOf('DS-14'), courierId: 'CR-02', op: 'INVITE' })) === 'OK')
e = setCd(e, 'DS-14', false)
ck('DS-14 off again: blocked, admitting refused again, history kept', !g('DS-14', ownerOf('DS-14'), e).open && code(apply(W, e, { type: 'SELLER_COURIER', actor: S('DS-14'), member: ownerOf('DS-14'), courierId: 'CR-01', op: 'APPROVE' })) === 'COURIER_DELIVERY_OFF' && statusOf(e, 'CR-01', 'DS-14') === 'APPLIED')

console.log(`\ncourier-s7: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
