// DISCOVERY-003 (FR-024), Batch 25L part 2 of PROTO-AUTONOMOUS-008: Buyer notifications.
//   * Distinct fixtures for all 11 Buyers (read from the REAL list and compared with the pure module's answer for the same records), unread badge on the bell,
//     read/unread per notification, Mark all read, per-account persistence (no leakage between accounts).
//   * Tapping a notification opens its real target (Story, Chat, collection, Scene, Product, Seller, simulated Order).
//   * Settings > Notifications: the type toggles actually filter the list and the bell; "nothing yet" and "all switched off" are different empty states.
//   * Order, Claim and Review-reminder notifications exist ONLY in the Internal Simulation (list, bell and settings); the MVP never shows or counts them.
//   * A real Seller Console edit (a saved Product's price cut and stock-out) generates events for the Buyers who saved it, once, with no duplicates after
//     re-render, remount or account switching. Guest has no notifications (sign-in gate).
//   * Geometry at 1440x900 and 390x844: badge inside the frame, list without horizontal overflow, 44 px targets.
// REAL app, marketplace dataset (tests/suites.json), expected values from the pure module and the generated data, never from the DOM.
import { suite } from './harness.mjs'
import { mkdirSync } from 'node:fs'
import { drivers, cat, ops, WS_KEY } from './sim-helpers.mjs'
import { BUYER_IDS, DEFAULT_SNAPSHOT } from '../src/demo-data/index.ts'
import { seedSignals } from '../src/discovery/rank.ts'
import { seedState } from '../src/simulation/orders.ts'
import { OPERATIONS } from '../src/marketplace/import.ts'
import { SIMULATION_ONLY, buildNotifications, isRead, unreadCount, visibleNotifications } from '../src/notifications/buyer.ts'

const OUT = process.env.TEST_EVIDENCE || 'tests/results/evidence/discovery003'
mkdirSync(OUT, { recursive: true })
const at = DEFAULT_SNAPSHOT
const sim = seedState(OPERATIONS)
const expectFor = (buyer, simulation = false, prefs = {}, read = []) => {
  const g = seedSignals(buyer)
  const all = buildNotifications({ buyer, at, simulation, follows: g.follows, savedProducts: g.savedProducts, sim, generated: [] })
  const items = visibleNotifications(all, prefs, simulation)
  return { all, items, ids: items.map(n => n.id), unread: unreadCount(items, read) }
}
const productName = id => cat.products.find(p => p.product_id === id).name
const sceneTitle = id => cat.scenes.find(s => s.scene_id === id).title
const sellerName = id => cat.sellers.find(s => s.seller_id === id).name
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const phone = viewport.width <= 640
  const w = viewport.width
  await suite('discovery003', viewport, async (page, t) => {
    const { setMode } = drivers(page, t, viewport)
    const settle = ms => t.settle(ms ?? 350)
    const frame = () => page.locator('.phone-frame')
    const account = async id => { await page.getByLabel('Buyer account (prototype)').selectOption(id); await settle(700) }
    // Screens without the bottom navigation (the list, a Product) are left with Back until the Home tab is there.
    const home = async () => {
      const tab = page.getByRole('button', { name: 'Home', exact: true })
      for (let i = 0; i < 8 && (await tab.count()) === 0; i++) { await page.locator('.phone-frame button[aria-label="Back"]').first().click(); await settle(300) }
      await tab.last().click(); await settle(400)
    }
    const bell = () => page.locator('[data-home-actions] button[aria-label="Notifications"]')
    const badge = async () => Number((await bell().getAttribute('data-unread')) ?? 0)
    const list = () => page.locator('[data-notification-list]')
    const rows = () => page.locator('[data-notification-id]')
    const ids = () => rows().evaluateAll(els => els.map(e => e.getAttribute('data-notification-id')))
    const toList = async () => { await home(); await bell().click(); await settle(450) }
    const back = async () => { await page.locator('.phone-frame button[aria-label="Back"]').first().click(); await settle(400) }
    const text = () => frame().innerText()
    const store = () => page.evaluate(k => JSON.parse(sessionStorage.getItem(k) ?? '{}'), WS_KEY)
    const slice = async buyer => (await store()).buyers?.[`marketplace|mvp|${buyer}`] ?? {}
    const toggles = () => page.locator('[role=switch][data-setting]')
    const openSettings = async () => { await page.getByRole('button', { name: 'Notification settings' }).last().click(); await settle(350) }

    // Entering the Buyer section from another one remounts it at its start screen; re-selecting it while it is open does not.
    const buyerSection = async () => { await t.section('Mobile — Buyer'); const g = page.getByRole('button', { name: 'Explore as guest' }); if (await g.count()) { await g.click(); await settle(300) } }
    await t.open(); await buyerSection()

    // =========================== GUEST ===========================
    t.eq('Guest: the bell has no unread count', await bell().getAttribute('data-unread'), null)
    await bell().click(); await settle(350)
    t.ck('Guest: the bell asks to sign in and shows no notification list', /Sign in to see notifications/.test(await text()) && (await list().count()) === 0 && (await rows().count()) === 0)

    // =========================== ALL 11 BUYERS ===========================
    const seen = {}
    for (const b of BUYER_IDS) {
      await account(b); await home()
      const want = expectFor(b)
      const got = await badge()
      t.eq(`${b}: the bell counts ${want.unread} unread (the module's MVP count)`, got, want.unread)
      await bell().click(); await settle(450)
      const idsNow = await ids()
      seen[b] = idsNow
      t.ck(`${b}: the list shows exactly the ${want.ids.length} MVP notifications, newest first, in the module's order`, same(idsNow, want.ids), { idsNow: idsNow.slice(0, 4), want: want.ids.slice(0, 4) })
      const types = await rows().evaluateAll(els => els.map(e => e.getAttribute('data-type')))
      t.ck(`${b}: no Order, payment, delivery, Claim or Review-reminder item in the MVP`, types.every(x => !SIMULATION_ONLY.includes(x)) && !/\b(Order SIM|payment|paid|handoff|Claim )/i.test(await list().innerText()))
      t.eq(`${b}: unread dots equal the bell count`, await page.locator('[data-notification-id][data-read="false"]').count(), want.unread)
      const ats = await rows().evaluateAll(els => els.map(e => e.getAttribute('data-at')))
      t.ck(`${b}: every item carries a simulated-clock timestamp, none later than the snapshot, newest first`, ats.every(x => /^\d{4}-\d\d-\d\dT/.test(x) && Date.parse(x) <= Date.parse(DEFAULT_SNAPSHOT.at)) && ats.every((x, i) => i === 0 || ats[i - 1] >= x))
    }
    let allDistinct = true
    for (let i = 0; i < BUYER_IDS.length; i++) for (let j = i + 1; j < BUYER_IDS.length; j++) if (same([...seen[BUYER_IDS[i]]].sort(), [...seen[BUYER_IDS[j]]].sort())) allDistinct = false
    t.ck('all 11 Buyers see a different notification list in the real UI', allDistinct)

    // ---------- geometry (Maya) ----------
    await account('BY-01'); await home()
    const f = await frame().boundingBox()
    const bb = await page.locator('[data-notification-badge]').boundingBox(), bellBox = await bell().boundingBox()
    t.ck('the unread badge sits inside the phone frame, on the bell\'s corner, not clipped', !!bb && bb.x >= f.x && bb.x + bb.width <= f.x + f.width && bb.y >= f.y && bb.width >= 14 && bb.height >= 14 && bb.x + bb.width > bellBox.x + bellBox.width * 0.6 && bb.y < bellBox.y + bellBox.height * 0.5, { bb, bellBox, f })
    t.ck('the Home action group (Search, Notifications) fits the frame', await page.locator('[data-home-actions]').evaluate((e, fr) => { const r = e.getBoundingClientRect(); return r.right <= fr.x + fr.width + 1 && r.left >= fr.x }, f))
    await page.screenshot({ path: `${OUT}/home-badge-${w}.png` })
    await bell().click(); await settle(450)
    const overflow = await list().evaluate(e => e.scrollWidth > e.clientWidth + 1)
    t.ck('the list has no horizontal overflow', !overflow)
    const heights = await rows().evaluateAll(els => els.map(e => e.getBoundingClientRect().height))
    t.ck('every item is a full-width target of at least 44 px', heights.every(h => h >= 44) && await rows().evaluateAll((els, fr) => els.every(e => { const r = e.getBoundingClientRect(); return r.left >= fr.x - 1 && r.right <= fr.x + fr.width + 1 }), f))
    const mar = await page.getByRole('button', { name: 'Mark all read' }).boundingBox()
    t.ck('Mark all read is a 44 px target', mar.height >= 44, mar)
    await page.screenshot({ path: `${OUT}/list-maya-${w}.png` })

    // ---------- read / unread, navigation to real targets (Maya) ----------
    const mayaWant = expectFor('BY-01')
    const nav = async (prefix, check, label, overlay = false) => {
      await toList()
      const item = rows().and(page.locator(`[data-notification-id^="${prefix}"]`)).first()
      t.ck(`${label}: Maya has a "${prefix}" notification`, (await item.count()) === 1)
      await item.click(); await settle(500)
      t.ck(`${label}: the tap opens the real target`, (overlay || (await list().count()) === 0) && await check(), (await text()).slice(0, 200))
    }
    // a Story of a followed Seller opens its Story viewer
    const storyItem = mayaWant.items.find(n => n.id.startsWith('story:'))
    await nav('story:', async () => (await page.getByRole('dialog', { name: new RegExp(`${sellerName(storyItem.target.id)} story`) }).count()) === 1, 'Story')
    await page.keyboard.press('Escape'); await settle(300)
    // a Seller's reply opens that Seller's Chat
    const reply = mayaWant.items.find(n => n.id.startsWith('reply:'))
    await nav('reply:', async () => new RegExp(sellerName(reply.target.id)).test(await text()) && /message|ask|chat/i.test(await text()), 'Chat')
    // an editorial collection opens its page
    const coll = mayaWant.items.find(n => n.id.startsWith('collection:'))
    await nav('collection:', async () => (await page.locator(`[data-collection-page="${coll.target.id}"]`).count()) === 1, 'Collection')
    // a followed Seller's Scene opens Explore the Scene
    const scene = mayaWant.items.find(n => n.id.startsWith('scene:'))
    await nav('scene:', async () => new RegExp(sceneTitle(scene.target.id).slice(0, 18).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(await text()), 'Scene')
    // a discounted Product opens the Product page, and Back returns to the list
    const prod = mayaWant.items.find(n => n.id.startsWith('discount:') && n.target.kind === 'product')
    await nav('discount:', async () => (await text()).includes(productName(prod.target.id)), 'Product')
    await back()
    t.ck('Back from the opened Product returns to the notification list', (await list().count()) === 1)
    // a new Seller opens the Seller profile
    const newSeller = mayaWant.items.find(n => n.id.startsWith('newseller:'))
    await nav('newseller:', async () => (await text()).includes(sellerName(newSeller.target.id)), 'Seller')
    // read state: every item opened is now read; the bell dropped by exactly those that were unread
    await toList()
    const opened = ['story:', 'reply:', 'collection:', 'scene:', 'discount:', 'newseller:']
    const openedIds = opened.map(p => mayaWant.items.find(n => n.id.startsWith(p)).id)
    const readNow = await rows().evaluateAll(els => els.filter(e => e.getAttribute('data-read') === 'true').map(e => e.getAttribute('data-notification-id')))
    t.ck('the notifications Maya opened are read; no other unread one was marked read', openedIds.every(i => readNow.includes(i)) && readNow.length === mayaWant.items.filter(n => isRead(n, openedIds)).length, { readNow: readNow.length })
    t.eq('the bell counts what is still unread', await (async () => { await home(); return badge() })(), unreadCount(mayaWant.items, openedIds))
    await toList()
    await page.getByRole('button', { name: 'Mark all read' }).click(); await settle(350)
    t.ck('Mark all read: nothing unread, the button is gone', (await page.locator('[data-notification-id][data-read="false"]').count()) === 0 && (await page.getByRole('button', { name: 'Mark all read' }).count()) === 0)
    await home(); t.eq('Mark all read: the bell has no count', await bell().getAttribute('data-unread'), null)
    await page.screenshot({ path: `${OUT}/home-all-read-${w}.png` })

    // ---------- per-account persistence, no leakage ----------
    const mayaSlice = await slice('BY-01')
    t.ck('Maya\'s read ids are stored in Maya\'s own slice', (mayaSlice.notif?.read ?? []).length >= mayaWant.items.length - mayaWant.items.filter(n => isRead(n, [])).length)
    await account('BY-02'); await home()
    t.eq('BY-02 is unaffected by Maya\'s reading (own unread count)', await badge(), expectFor('BY-02').unread)
    t.ck('BY-02 has stored no read state', (await slice('BY-02')).notif === undefined)
    await account('BY-01'); await home()
    t.eq('back as Maya: still all read (persisted for the account)', await bell().getAttribute('data-unread'), null)
    await page.reload({ waitUntil: 'networkidle' }); await settle(400)
    await buyerSection()
    await account('BY-01'); await home()
    t.eq('after a page reload (same browser session) Maya\'s read state remains', await bell().getAttribute('data-unread'), null)

    // =========================== PREFERENCES (Sara, BY-04) ===========================
    await account('BY-04'); await toList()
    const sara = expectFor('BY-04')
    await openSettings()
    t.eq('Settings > Notifications in the MVP: four toggles (Messages, Seller updates, Saved items, Collections)', (await toggles().evaluateAll(els => els.map(e => e.getAttribute('data-setting')))).join(), 'messages,sellers,saved,collections')
    t.ck('the MVP settings never offer Orders, Claims or Review reminders', !/Review reminders|Claims|Orders/.test(await page.locator('[role=switch]').first().locator('xpath=..').innerText()))
    await page.screenshot({ path: `${OUT}/settings-mvp-${w}.png` })
    const setting = key => page.locator(`[role=switch][data-setting="${key}"]`)
    const flip = async key => { await setting(key).click(); await settle(250) }
    const viewList = async () => { await back(); await settle(300) }
    const state = async () => ({ ids: await ids(), unread: await page.locator('[data-notification-id][data-read="false"]').count() })
    await flip('sellers'); await viewList()
    let want = expectFor('BY-04', false, { sellers: false })
    let st = await state()
    t.ck('Seller updates off: Seller-update notifications leave the list, the rest stay in order', same(st.ids, want.ids) && st.ids.length === sara.ids.length - sara.items.filter(n => n.type === 'sellers').length, { got: st.ids, want: want.ids })
    await home(); t.eq('Seller updates off: the bell counts only what is still shown', await badge(), want.unread)
    await toList(); await openSettings(); await flip('collections'); await viewList()
    want = expectFor('BY-04', false, { sellers: false, collections: false })
    st = await state()
    t.ck('Collections also off: only Messages remain', same(st.ids, want.ids) && st.ids.every(i => i.startsWith('reply:')), st.ids)
    await openSettings(); await flip('messages'); await viewList()
    t.ck('only Saved items on, but Sara has saved nothing that changed: the list says nothing matches her choices (not "no notifications yet")', (await rows().count()) === 0 && (await page.locator('[data-notifications-empty="filtered"]').count()) === 1 && /current notification choices/.test(await list().innerText()))
    await openSettings(); await flip('saved'); await viewList()
    t.ck('every type off: the "all switched off" empty state with a link to settings (not "no notifications yet")', (await rows().count()) === 0 && (await page.locator('[data-notifications-empty="filtered"]').count()) === 1 && (await page.locator('[data-notifications-empty="none"]').count()) === 0 && /switched off/.test(await list().innerText()))
    await page.screenshot({ path: `${OUT}/empty-all-off-${w}.png` })
    await home(); t.eq('every type off: the bell has no count', await bell().getAttribute('data-unread'), null)
    const saraSlice = await slice('BY-04')
    t.ck('the choices are stored in Sara\'s slice only', saraSlice.notifications?.sellers === false && saraSlice.notifications?.messages === false && (await slice('BY-02')).notifications === undefined && (await slice('BY-01')).notifications === undefined && saraSlice.notifications?.saved === false, saraSlice.notifications)
    await account('BY-02'); await toList()
    t.ck('another account is unaffected: BY-02 still sees its full list', same(await ids(), expectFor('BY-02').ids))
    await openSettings()
    t.ck('another account\'s toggles are all on', (await toggles().evaluateAll(els => els.every(e => e.getAttribute('aria-checked') === 'true'))))
    await account('BY-04'); await toList(); await openSettings()
    t.ck('back as Sara the choices persist (all four types still off)', (await toggles().evaluateAll(els => els.map(e => e.getAttribute('aria-checked')))).every(x => x === 'false'))
    await flip('sellers'); await flip('collections'); await flip('messages'); await flip('saved'); await viewList()
    t.ck('switching everything back on restores the full list and count', same(await ids(), sara.ids) && (await page.locator('[data-notification-id][data-read="false"]').count()) === sara.unread)

    // =========================== NOTHING YET (a Buyer whose only notifications are filtered cannot be empty; the fixtures are never empty) ===========================
    t.ck('no Buyer\'s MVP list is empty, so "No notifications yet" is the true first-run state only (covered by the module for a Buyer with no records)', BUYER_IDS.every(b => expectFor(b).items.length > 0))

    // =========================== INTERNAL SIMULATION ===========================
    await setMode(true)
    await buyerSection()
    await account('BY-02'); await home()
    const simWant = expectFor('BY-02', true)
    t.eq('Simulation: the bell counts the simulation notifications (Orders, Claim, Review reminders included)', await badge(), simWant.unread)
    await bell().click(); await settle(450)
    const simIds = await ids()
    t.ck('Simulation: the list equals the module\'s simulation list', same(simIds, simWant.ids), { got: simIds.slice(0, 4), want: simWant.ids.slice(0, 4) })
    const simTypes = await rows().evaluateAll(els => [...new Set(els.map(e => e.getAttribute('data-type')))])
    t.ck('Simulation: Order, Claim and Review reminder notifications are present for Hana', ['orders', 'claims', 'reviews'].every(x => simTypes.includes(x)), simTypes)
    await page.screenshot({ path: `${OUT}/list-simulation-${w}.png` })
    await openSettings()
    t.eq('Simulation settings: all seven toggles', await toggles().count(), 7)
    await viewList()
    const orderItem = rows().and(page.locator('[data-type="orders"]')).first()
    const orderId = (await orderItem.getAttribute('data-target')).split(':')[1]
    await orderItem.click(); await settle(500)
    t.ck('tapping an Order notification opens that simulated Order', (await page.locator(`[data-order-detail="${orderId}"]`).count()) === 1, orderId)
    await toList(); await openSettings()
    await page.locator('[role=switch][data-setting="orders"]').click(); await settle(200); await viewList()
    t.ck('Simulation: switching Orders off removes Order notifications and leaves Claims, Reviews and the rest', (await rows().and(page.locator('[data-type="orders"]')).count()) === 0 && same(await ids(), expectFor('BY-02', true, { orders: false }).ids))
    await page.locator('[role=switch][data-setting="orders"]').count()
    await openSettings(); await page.locator('[role=switch][data-setting="orders"]').click(); await settle(200)
    await setMode(false)
    await buyerSection()
    await account('BY-02'); await toList()
    t.ck('Back in the MVP the simulation notifications are gone from the list again', same(await ids(), expectFor('BY-02').ids) && (await rows().evaluateAll((els, sim) => els.every(e => !sim.includes(e.getAttribute('data-type'))), SIMULATION_ONLY)))
    await home(); t.eq('Back in the MVP the bell counts only the MVP notifications', await badge(), expectFor('BY-02').unread)

    // =========================== GENERATED EVENTS from a real Seller action ===========================
    // Hana (BY-02) and Maya (BY-01) saved DS-01-P02; Seller DS-01 cuts its price and runs out of stock in the Seller Console.
    const P02 = 'DS-01-P02'
    const consoleNav = async name => { if (phone) { await page.getByRole('button', { name: 'Open Seller Console navigation' }).click(); await settle(300) } await page.locator('.seller-console-sidebar').getByRole('button', { name: new RegExp('^' + name) }).first().click(); await settle(500) }
    await t.section('08 Seller Console'); await settle(500)
    await consoleNav('Products')
    await page.getByRole('button', { name: new RegExp(productName(P02)) }).first().click(); await settle(400)
    const cut = Math.round(cat.products.find(p => p.product_id === P02).regular_etb * 0.7)
    await page.getByLabel('Price (ETB)').fill(String(cut)); await page.getByLabel('Available quantity').fill('0')
    await page.getByRole('button', { name: 'Save changes' }).click(); await settle(500)
    await buyerSection()
    await account('BY-02'); await home()
    const priceId = `price:${P02}:${cut * 100}`, outId = `out:${P02}`
    const hana = expectFor('BY-02')
    t.eq('Hana: the bell counts the two generated events on top of the fixtures', await badge(), hana.unread + 2)
    await bell().click(); await settle(450)
    const gen = await rows().evaluateAll(els => els.filter(e => e.getAttribute('data-generated') === 'true').map(e => e.getAttribute('data-notification-id')))
    t.ck('Hana: the price cut and the stock-out are in her list as generated events, newest first', same([...gen].sort(), [outId, priceId].sort()) && (await ids()).slice(0, 2).every(i => gen.includes(i)), { gen, first: (await ids()).slice(0, 3) })
    t.ck('the price notification names the Product and the new price', new RegExp(`Price drop: ${productName(P02)}`).test(await list().innerText()) && new RegExp(`ETB ${cut.toLocaleString('en-US')}`).test(await list().innerText()))
    await page.screenshot({ path: `${OUT}/list-generated-${w}.png` })
    await rows().and(page.locator(`[data-notification-id="${priceId}"]`)).click(); await settle(500)
    t.ck('tapping the generated price notification opens the Product', (await text()).includes(productName(P02)) && (await list().count()) === 0)
    // no duplicates after re-render, remount, account switching, section switching
    const genOf = async b => ((await slice(b)).notif?.gen ?? []).map(g => g.id)
    t.eq('Hana\'s slice stores exactly the two generated events once', (await genOf('BY-02')).sort().join(), [outId, priceId].sort().join())
    await account('BY-01'); await home(); await account('BY-02'); await home()
    await t.section('08 Seller Console'); await buyerSection()
    await account('BY-02'); await toList()
    t.eq('after account switches and a section remount there are still exactly two generated events (no duplicates)', (await genOf('BY-02')).length, 2)
    t.eq('and the list shows each exactly once', (await ids()).filter(i => i === priceId || i === outId).length, 2)
    const gens = await rows().evaluateAll(els => els.filter(e => e.getAttribute('data-generated') === 'true').map(e => e.getAttribute('data-at')))
    t.ck('generated events carry the prototype-clock time stamped once (later than the fixtures)', gens.length === 2 && gens.every(x => x > DEFAULT_SNAPSHOT.at.slice(0, 16) || x >= '2026-11-27T10:00'), gens)
    // Maya saved the same Product: she gets her own two; Sara (who did not) gets none
    await account('BY-01'); await home()
    t.eq('Maya saved the Product too: she has her own two generated events', (await genOf('BY-01')).sort().join(), [outId, priceId].sort().join())
    await account('BY-04'); await home()
    t.ck('Sara never saved it: no generated events, her list is her fixtures', (await genOf('BY-04')).length === 0 && (await badge()) === expectFor('BY-04').unread)
    // Unsaving is account state, not a Seller action; a Buyer who did not save it is never told (leakage check across all other Buyers)
    for (const b of ['BY-03', 'BY-05', 'BY-06', 'BY-07', 'BY-08', 'BY-09', 'BY-10', 'BY-11']) t.ck(`${b}: no generated event leaked from other accounts' saves`, (await genOf(b)).length === 0)
    // restore the Seller's Product
    await t.section('08 Seller Console'); await settle(300); await consoleNav('Products')
    await page.getByRole('button', { name: new RegExp(productName(P02)) }).first().click(); await settle(400)
    await page.getByLabel('Price (ETB)').fill(String(cat.products.find(p => p.product_id === P02).regular_etb)); await page.getByLabel('Available quantity').fill(String(cat.products.find(p => p.product_id === P02).stock))
    await page.getByRole('button', { name: 'Save changes' }).click(); await settle(400)
    await buyerSection()
    await account('BY-02'); await toList()
    t.ck('after the Seller restores the Product, Hana keeps the events that happened (history is not rewritten) and gets no new ones', (await genOf('BY-02')).length === 2 && (await rows().and(page.locator(`[data-notification-id="${priceId}"]`)).count()) === 1)
  })
}
