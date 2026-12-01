// DISCOVERY-003 (FR-024): Buyer notifications, pure rules over the REAL marketplace data (no browser). `node tests/unit/notifications.mjs`.
// Expected values come from the generated source JSON (catalogue.json, operations.json), never from the code under test.
import { readFileSync } from 'node:fs'
import { BUYER_IDS, DEFAULT_SNAPSHOT } from '../../src/demo-data/index.ts'
import { LIVE_PRODUCTS, setLiveOverlay } from '../../src/demo-data/live.ts'
import { seedSignals } from '../../src/discovery/rank.ts'
import { seedState } from '../../src/simulation/orders.ts'
import { OPERATIONS } from '../../src/marketplace/import.ts'
import { SNAPSHOT, isoAt } from '../../src/simulation/clock.ts'
import {
  NOTIFICATION_TYPES, SIMULATION_ONLY, buildNotifications, isRead, liveCandidates, reconcile, settingsFor, unreadCount, visibleNotifications, NO_LIVE_FACTS,
} from '../../src/notifications/buyer.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 400)}`); ok ? pass++ : fail++ }
const json = f => JSON.parse(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'))
const cat = json('src/marketplace/data/catalogue.json'), ops = json('src/marketplace/data/operations.json')
const at = DEFAULT_SNAPSHOT
const sim = seedState(OPERATIONS)
const ids = new Set(), P = new Set(cat.products.map(p => p.product_id)), S = new Set(cat.scenes.map(s => s.scene_id)), SE = new Set(cat.sellers.map(s => s.seller_id)), O = new Set(ops.orders.map(o => o.order_id))
const inputFor = (buyer, extra = {}) => { const g = seedSignals(buyer); return { buyer, at, simulation: false, follows: g.follows, savedProducts: g.savedProducts, sim, generated: [], ...extra } }
const build = (buyer, extra) => buildNotifications(inputFor(buyer, extra))
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+03:00$/
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x))

ck('there are 11 marketplace Buyers (BY-01..BY-11)', BUYER_IDS.length === 11, BUYER_IDS)
ck('seven notification types; Orders, Claims and Review reminders are the simulation-only ones', NOTIFICATION_TYPES.length === 7 && sameSet([...SIMULATION_ONLY], ['orders', 'claims', 'reviews']))
ck('the Settings list drops the simulation-only types in the MVP and has all seven in the simulation', settingsFor(false).length === 4 && settingsFor(true).length === 7 && settingsFor(false).every(t => !SIMULATION_ONLY.includes(t)))

// ---------- fixtures for every Buyer ----------
const mvp = {}, simu = {}
for (const b of BUYER_IDS) { mvp[b] = build(b); simu[b] = build(b, { simulation: true }) }
for (const b of BUYER_IDS) ck(`${b}: has MVP notifications`, mvp[b].length >= 2, mvp[b].length)
console.log('COUNTS MVP ' + BUYER_IDS.map(b => `${b}:${mvp[b].length}`).join(' ') + ' | SIM ' + BUYER_IDS.map(b => `${b}:${simu[b].length}`).join(' '))
ck('MVP: no Order, payment, delivery, Claim or Review-reminder notification for any Buyer, even when a simulation state is available', BUYER_IDS.every(b => mvp[b].every(n => !SIMULATION_ONLY.includes(n.type) && !/^(order|claim|review):/.test(n.id) && n.target.kind !== 'order')))
ck('MVP: nothing mentions payment, paid, delivery or handoff', BUYER_IDS.every(b => mvp[b].every(n => !/\b(paid|payment|delivery|handoff|courier)\b/i.test(`${n.title} ${n.detail}`))))
ck('simulation: Buyers with simulated Orders get Order notifications; Buyers without (BY-03, BY-10, BY-11) get none', BUYER_IDS.every(b => (simu[b].some(n => n.type === 'orders') === (ops.orders.some(o => o.buyer_id === b)))))
ck('simulation: at most 6 Order notifications per Buyer; the simulation list is the MVP list plus simulation-only types', BUYER_IDS.every(b => simu[b].filter(n => n.type === 'orders').length <= 6 && mvp[b].every(n => simu[b].some(m => m.id === n.id))))
ck('simulation: only BY-02 has a Claim notification (the one claim in the data)', BUYER_IDS.every(b => simu[b].some(n => n.type === 'claims') === (b === 'BY-02')) && ops.claims.length === 1)
ck('simulation: Review reminders exist only for Buyers with an AVAILABLE review grant', BUYER_IDS.every(b => simu[b].some(n => n.type === 'reviews') === ops.review_grants.some(g => g.buyer_id === b && g.state === 'AVAILABLE')))

// Every reference is real.
for (const b of BUYER_IDS) {
  const list = simu[b]
  ck(`${b}: every target is a real Seller, Product, Scene, Chat, collection or simulated Order`, list.every(n => ({
    product: P.has(n.target.id), scene: S.has(n.target.id), seller: SE.has(n.target.id), story: SE.has(n.target.id), chat: SE.has(n.target.id),
    collection: /^ADCOL-\d\d$/.test(n.target.id), order: O.has(n.target.id) && ops.orders.find(o => o.order_id === n.target.id).buyer_id === b,
  })[n.target.kind]), list.filter(n => n.target.kind === 'order').slice(0, 2))
  ck(`${b}: unique ids, ISO timestamps on the simulated clock, newest first, none after the snapshot`, new Set(list.map(n => n.id)).size === list.length
    && list.every(n => ISO.test(n.at) && Date.parse(n.at) <= Date.parse(SNAPSHOT)) && list.every((n, i, a) => i === 0 || a[i - 1].at >= n.at), list.slice(0, 3))
}
// Times the dataset records are those times.
const chatSeller = ops.chat_messages.filter(m => m.sender === 'SELLER')
ck('Seller replies in seeded Chats carry the chat message time and open that Seller\'s Chat', chatSeller.every(m => { const n = mvp[m.buyer_id].find(n => n.type === 'messages' && n.target.id === m.seller_id); return n && n.at === m.sent_at }), chatSeller.slice(0, 2))
ck('BY-05, BY-06, BY-07, BY-09, BY-10, BY-11 (no seeded Chat) have no message notification', ['BY-05', 'BY-06', 'BY-07', 'BY-09', 'BY-10', 'BY-11'].every(b => mvp[b].every(n => n.type !== 'messages')))
const stories = cat.stories.filter(s => s.expected_state === 'Live')
ck('a followed Seller\'s live Story is a notification at the Story\'s own posting time (snapshot minus age_hours)', stories.every(s => {
  const buyers = BUYER_IDS.filter(b => seedSignals(b).follows.includes(s.seller_id)); return buyers.every(b => { const n = mvp[b].find(n => n.id.startsWith('story:') && n.target.id === s.seller_id); return n && n.at === isoAt(-s.age_hours * 60) }) }), stories.map(s => s.story_id))
ck('Stories of Sellers the Buyer does not follow, and expired, withdrawn or hidden Stories, never appear', BUYER_IDS.every(b => mvp[b].filter(n => n.id.startsWith('story:')).every(n => seedSignals(b).follows.includes(n.target.id))) && !BUYER_IDS.some(b => mvp[b].some(n => /story:.*(DS-03-T01|DS-08-T01|DS-23-T01|DS-21-T01|DS-01-T02)/.test(n.id))))
ck('a saved, discounted Product is a "Saved items" notification with the dataset\'s own percentage', ['BY-01', 'BY-02'].every(b => { const n = mvp[b].find(n => n.id === 'discount:DS-01-P01'); const p = cat.products.find(p => p.product_id === 'DS-01-P01'); return n && n.type === 'saved' && n.title.includes(`${p.discount_pct}%`) }))
const order = ops.order_events.filter(e => e.order_id === simu['BY-02'].find(n => n.type === 'orders').target.id)
ck('an Order notification\'s time is an Order event time from the data', simu['BY-02'].filter(n => n.type === 'orders').every(n => ops.order_events.some(e => e.order_id === n.target.id && e.at === n.at && n.id === `order:${e.order_id}:${e.event_index}`)), order.length)

// ---------- distinct per Buyer ----------
let distinct = true
for (let i = 0; i < BUYER_IDS.length; i++) for (let j = i + 1; j < BUYER_IDS.length; j++) if (sameSet(mvp[BUYER_IDS[i]].map(n => n.id), mvp[BUYER_IDS[j]].map(n => n.id))) { distinct = false; console.log('SAME', BUYER_IDS[i], BUYER_IDS[j]) }
ck('all 11 Buyers have a different MVP notification list (by id)', distinct)
let distinctSim = true
for (let i = 0; i < BUYER_IDS.length; i++) for (let j = i + 1; j < BUYER_IDS.length; j++) if (sameSet(simu[BUYER_IDS[i]].map(n => n.id), simu[BUYER_IDS[j]].map(n => n.id))) distinctSim = false
ck('all 11 Buyers have a different simulation list too', distinctSim)
ck('Buyers see only their own Sellers: each Buyer\'s Seller-update targets are followed, or new Sellers in the Buyer\'s own city', BUYER_IDS.every(b => {
  const follows = seedSignals(b).follows, city = ops.buyers.find(x => x.buyer_id === b).city
  return mvp[b].filter(n => n.type === 'sellers').every(n => { const sid = n.target.kind === 'scene' ? n.target.id.slice(0, 5) : n.target.kind === 'product' ? n.target.id.slice(0, 5) : n.target.id; return follows.includes(sid) || (n.id.startsWith('newseller:') && cat.sellers.find(s => s.seller_id === sid).city === city) }) }))
ck('deterministic: building twice gives the same list, ids and times', BUYER_IDS.every(b => JSON.stringify(build(b)) === JSON.stringify(mvp[b])))

// ---------- read / unread and per-type preferences ----------
const maya = mvp['BY-01']
ck('read state: fixtures older than 36 simulated hours start read, the rest unread; unreadCount agrees', unreadCount(maya, []) === maya.filter(n => n.at >= isoAt(-36 * 60)).length && maya.some(n => isRead(n, [])) && maya.some(n => !isRead(n, [])), unreadCount(maya, []))
const firstUnread = maya.find(n => !isRead(n, []))
ck('opening one marks only that one read (count drops by 1; others unchanged)', unreadCount(maya, [firstUnread.id]) === unreadCount(maya, []) - 1 && !isRead(maya.find(n => !isRead(n, []) && n.id !== firstUnread.id), [firstUnread.id]))
ck('mark all read leaves nothing unread', unreadCount(maya, maya.map(n => n.id)) === 0)
for (const type of settingsFor(true)) {
  const all = simu['BY-02'], shown = visibleNotifications(all, { [type]: false }, true)
  ck(`preference: ${type} off removes exactly the ${type} notifications (and the count follows)`, shown.every(n => n.type !== type) && shown.length === all.filter(n => n.type !== type).length && unreadCount(shown, []) === unreadCount(all.filter(n => n.type !== type), []), { shown: shown.length })
}
ck('a missing choice means on; all types off leaves an empty list while the Buyer still has notifications', visibleNotifications(maya, {}, false).length === maya.length && visibleNotifications(maya, Object.fromEntries(NOTIFICATION_TYPES.map(t => [t, false])), false).length === 0 && maya.length > 0)
ck('the MVP never lists a simulation-only type even if the choice says on', visibleNotifications(simu['BY-02'], Object.fromEntries(NOTIFICATION_TYPES.map(t => [t, true])), false).every(n => !SIMULATION_ONLY.includes(n.type)))

// ---------- generated events: deterministic ids, no duplicates, stamped once ----------
const overlay = id => ({ published: true, name: LIVE_PRODUCTS[id].name, description: LIVE_PRODUCTS[id].description ?? '', price: LIVE_PRODUCTS[id].price, stock: LIVE_PRODUCTS[id].stock, availability: LIVE_PRODUCTS[id].availability, locallyMade: LIVE_PRODUCTS[id].locallyMade, photos: [] })
const saved = seedSignals('BY-04').savedProducts[0] // DS-03-P01
const base = id => ({ buyer: 'BY-04', at, follows: seedSignals('BY-04').follows, savedProducts: seedSignals('BY-04').savedProducts })
ck('no session change: no generated candidates', liveCandidates(base(), NO_LIVE_FACTS).length === 0)
setLiveOverlay({ [saved]: { ...overlay(saved), price: Math.round(LIVE_PRODUCTS[saved].price * 0.8) } }, {})
let cands = liveCandidates(base(), NO_LIVE_FACTS)
ck('a Seller reducing a saved Product\'s price makes one "price" candidate for that Buyer only (a Buyer who did not save it gets none)', cands.length === 1 && cands[0].kind === 'price' && cands[0].a === saved && cands[0].type === 'saved'
  && !liveCandidates({ buyer: 'BY-06', at, follows: seedSignals('BY-06').follows, savedProducts: seedSignals('BY-06').savedProducts }, NO_LIVE_FACTS).some(c => c.a === saved), cands)
let stored = reconcile([], cands, 0)
ck('reconcile stamps a new event once (m = clock minutes + stored + 1) and a second pass adds nothing', stored.length === 1 && stored[0].m === 1 && reconcile(stored, cands, 0).length === 0)
const withGen = build('BY-04', { generated: stored })
ck('the generated event shows as the newest notification, flagged generated, opening the Product, and unread', withGen[0].id === stored[0].id && withGen[0].generated && withGen[0].target.kind === 'product' && withGen[0].target.id === saved && !isRead(withGen[0], []) && withGen[0].at === isoAt(1), withGen[0])
ck('re-render and remount cannot duplicate it: building with the stored list twice, or with it stored twice, lists it once', build('BY-04', { generated: [...stored, ...stored] }).filter(n => n.id === stored[0].id).length === 1)
// a further reduction is a NEW event (an id per price); the first stays
setLiveOverlay({ [saved]: { ...overlay(saved), price: Math.round(LIVE_PRODUCTS[saved].price * 0.5) } }, {})
cands = liveCandidates(base(), NO_LIVE_FACTS)
const next = reconcile(stored, cands, 0)
ck('a further price cut is one more event, stamped after the first', next.length === 1 && next[0].id !== stored[0].id && next[0].m === 2, next)
// out of stock
setLiveOverlay({ [saved]: { ...overlay(saved), stock: 0, availability: 'Out of Stock' } }, {})
cands = liveCandidates(base(), NO_LIVE_FACTS)
ck('a saved Product that runs out is an "out" candidate', cands.some(c => c.kind === 'out' && c.a === saved && c.type === 'saved'), cands)
// restored: nothing new, and what was stored is kept
setLiveOverlay({}, {})
ck('after the Seller restores the record there are no candidates, but stored events remain', liveCandidates(base(), NO_LIVE_FACTS).length === 0 && build('BY-04', { generated: stored }).some(n => n.id === stored[0].id))
// followed Seller publishes / replies
const facts = { scenes: [{ id: 'DS-03-S01', seller: 'DS-03' }, { id: 'DS-09-S01', seller: 'DS-09' }], products: [], stories: [{ id: 'st1', seller: 'DS-13', text: 'New batch in' }], replies: [{ id: 'BY-04|DS-03|MARKET#3', seller: 'DS-03', text: 'We can deliver on Friday.' }] }
cands = liveCandidates(base(), facts)
ck('followed Sellers\' new Scene and Story and a Seller reply become candidates; a Scene of a Seller the Buyer does not follow does not', cands.some(c => c.id === 'live-scene:DS-03-S01') && !cands.some(c => c.id === 'live-scene:DS-09-S01') && cands.some(c => c.kind === 'story' && c.a === 'DS-13') && cands.some(c => c.kind === 'reply' && c.type === 'messages'), cands.map(c => c.id))
const gen = reconcile([], cands, 120)
ck('stamps follow the prototype clock: the first is at 120 + 1 minutes, in id order', gen[0].m === 121 && gen.every((g, i) => g.m === 121 + i) && gen.map(g => g.id).join() === [...gen.map(g => g.id)].sort().join())
const list = build('BY-04', { generated: gen })
ck('generated events of one Buyer are not in another Buyer\'s list', !build('BY-05', { generated: [] }).some(n => gen.some(g => g.id === n.id)) && list.filter(n => n.generated).length === gen.length)
ck('a dead target is dropped, never listed: a generated event for an unknown Product disappears', !build('BY-04', { generated: [{ id: 'x1', type: 'saved', kind: 'price', a: 'DS-99-P99', b: '100', m: 1 }] }).some(n => n.id === 'x1'))
ck('generated event of a simulation-only type is dropped in the MVP', !build('BY-04', { generated: [{ id: 'o1', type: 'orders', kind: 'scene', a: 'DS-03-S01', m: 1 }] }).some(n => n.id === 'o1'))

console.log(`\nnotifications unit: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
