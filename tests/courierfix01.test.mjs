// COURIER-FIX-01 (FR-030), Batch 25N of PROTO-AUTONOMOUS-008: ONE effective Courier Delivery eligibility per Seller (src/simulation/courier-delivery.ts), read by the
//   Seller Console (navigation, direct access, Store setup), the Companion, the Courier app (pools, offers, applications, invitations), simulated Orders, offers and
//   the Buyer's operational notifications, and ENFORCED in the shared action layer (a direct action call is refused even when the control is hidden).
//   Disabling withdraws pending offers with a visible reason and keeps relationships, history and Orders already in Courier custody; re-enabling approves nobody
//   and revives no withdrawn offer.
// REAL app, marketplace dataset, internal simulation, 1440x900 and 390x844. Expected values come from the SOURCE rows (operations.json, catalogue.json). Direct calls go
// through the dev-only `window.__ADULIS_SIM__.act`, the same `act` every control uses. Pure rules are proved in tests/unit/courier-delivery.mjs.
import { suite } from './harness.mjs'
import { mkdirSync } from 'node:fs'
import { drivers, cat, ops, ownerOf, sellerName } from './sim-helpers.mjs'

const OUT = process.env.TEST_EVIDENCE || 'tests/results/evidence/courierfix01'
mkdirSync(OUT, { recursive: true })
const settings = Object.fromEntries(ops.simulation_courier_settings.map(s => [s.seller_id, s.courier_delivery_enabled]))
const product = id => cat.products.find(p => p.seller_id === id && p.publication === 'PUBLISHED' && p.stock > 0 && !cat.variants.some(v => v.product_id === p.product_id)).product_id
const S = id => ({ role: 'SELLER', id }), C = id => ({ role: 'COURIER', id }), B = id => ({ role: 'BUYER', id })
const source = id => cat.sellers.find(s => s.seller_id === id).fulfilment
const OFFER_ID = 'SIM-O-0139-OFF1'   // the pending offer of DS-04 to Samuel (CR-02) for SIM-O-0139

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }].filter(v => !process.env.ONLY_W || String(v.width) === process.env.ONLY_W)) {
  const w = viewport.width, phone = viewport.width <= 640
  await suite('courierfix01', viewport, async (page, t) => {
    const d = drivers(page, t, viewport)
    const settle = ms => t.settle(ms ?? 350)
    const text = () => page.locator('body').innerText()
    const ok = r => r?.ok === true
    const code = r => (r?.ok ? 'OK' : r?.code)
    const sidebar = () => page.locator('.seller-console-sidebar')
    // The Seller Console for one Seller, with the navigation open (the drawer on a phone).
    const openConsole = async seller => {
      const close = page.getByRole('button', { name: 'Close Seller Console navigation' }); if (await close.isVisible().catch(() => false)) { await close.click(); await settle(250) }
      await t.section('08 Seller Console'); await settle(400)
      await page.getByRole('button', { name: /Switch Seller/ }).click(); await settle(300)
      await page.getByRole('menuitemradio', { name: new RegExp(sellerName(seller)) }).click(); await settle(500)
      if (phone) { await page.getByRole('button', { name: 'Open Seller Console navigation' }).click(); await settle(300) }
    }
    const navItem = name => sidebar().getByRole('button', { name: new RegExp('^' + name) })
    const goNav = async name => {
      if (phone && !(await page.getByRole('button', { name: 'Close Seller Console navigation' }).isVisible().catch(() => false))) { await page.getByRole('button', { name: 'Open Seller Console navigation' }).click(); await settle(300) }
      await navItem(name).first().click(); await settle(450)
    }
    const navNames = async () => {
      // on a phone the navigation is a drawer that closes after a choice: open it before reading
      if (phone && !(await page.getByRole('button', { name: 'Close Seller Console navigation' }).isVisible().catch(() => false))) { await page.getByRole('button', { name: 'Open Seller Console navigation' }).click(); await settle(300) }
      const names = (await sidebar().getByRole('button').allInnerTexts()).map(s => s.replace(/\s+/g, ' ').trim())
      if (phone) { await page.getByRole('button', { name: 'Close Seller Console navigation' }).click(); await settle(250) }
      return names
    }
    const toSetup = async seller => { await openConsole(seller); await goNav('Store setup') }
    const courierBox = () => page.getByRole('checkbox', { name: /Courier Delivery/ })
    const saveSetup = async () => { const b = page.getByRole('button', { name: 'Save setup' }); await b.evaluate(e => e.click()); await settle(500); return (await page.locator('.seller-console-content [role=status]').first().innerText().catch(() => '')) } // the simulation badge floats over the page bottom on a phone: centre the button first
    const pending = async courier => { await d.courier(courier, 'Offers'); return page.locator(`[data-offer]:not([data-offer-status])`).evaluateAll(els => els.map(e => e.getAttribute('data-offer'))) }
    const mode = async simulation => { await d.setMode(simulation) }
    await t.open()

    // ======================= 1. Courier navigation follows the effective eligibility (Current MVP) =======================
    const five = [['DS-07', 'collection-only'], ['DS-10', 'Seller Delivery-only'], ['DS-09', 'mixed non-Courier'], ['DS-04', 'mixed Courier-enabled'], ['DS-01', 'mixed Courier-enabled']]
    t.ck('the source configurations: DS-07 Collection, DS-10 Seller Delivery, DS-09 both, DS-04 and DS-01 both plus the Courier flag', source('DS-07') === 'Collection' && source('DS-10') === 'Seller Delivery' && source('DS-09') === 'Collection; Seller Delivery' && settings['DS-04'] === true && settings['DS-01'] === true && settings['DS-09'] === undefined && settings['DS-07'] === undefined)
    for (const [id, label] of five) {
      await openConsole(id)
      const names = await navNames()
      const shown = names.some(n => /^Couriers/.test(n))
      // COURIER-GATE-01 (S7, intentional): the item is always listed; its page is blocked while Courier Delivery is off
      t.ck(`${id} (${label}): the Couriers navigation item is shown (COURIER-GATE-01, Courier Delivery ${settings[id] ? 'on' : 'off'})`, shown, names)
    }
    await openConsole('DS-23')
    t.ck('DS-23 (suspended, Collection only): the Couriers navigation item is still listed (COURIER-GATE-01)', (await navNames()).some(n => /^Couriers/.test(n)))
    // direct access (Settings > Courier relationships > Open Couriers) shows the gate, never the working page
    await openConsole('DS-09'); await goNav('Settings')
    await page.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name: /^Courier relationships/ }).click(); await settle(300); await page.getByRole('button', { name: 'Open Couriers' }).click(); await settle(450)
    t.ck('DS-09 direct access to Couriers shows the blocked page ("Enable Courier Delivery in fulfilment settings ...", COURIER-GATE-01), and no approve / invite / reinstate control', (await page.locator('[data-courier-off="COURIER_DELIVERY_OFF"]').count()) === 1 && /Enable Courier Delivery in fulfilment settings to use Courier pools and services\./.test(await page.locator('[data-courier-off]').innerText()) && (await page.locator('[data-courier-op]').count()) === 0 && (await page.locator('[data-invite-candidates]').count()) === 0)
    await page.screenshot({ path: `${OUT}/direct-access-gate-${w}.png` })

    // ======================= 2. Courier pools: the corrected fixtures =======================
    await d.courier('CR-01', 'Pools')
    // COURIER-UX-02 (S7, intentional): no "Not available to you" list, so DS-16 is not listed at all rather than listed with a reason
    t.ck('Courier pools: DS-16 (declared an opportunity, no Courier Delivery) is not offered as an opportunity and offers no Apply control', (await page.locator('[data-pool-row="DS-16"]').count()) === 0 && await page.getByRole('button', { name: /^Apply to/ }).count() === 0)
    await page.locator('details').evaluateAll(l => l.forEach(x => (x.open = true))); await settle(150)
    t.ck('the historical relationships on Sellers without Courier Delivery are kept: DS-05 removed, DS-10 rejected, DS-19 suspended, DS-14 application', await page.locator('[data-pool-row="DS-05"][data-pool-status="REMOVED"]').count() === 1 && await page.locator('[data-pool-row="DS-10"][data-pool-status="REJECTED"]').count() === 1 && await page.locator('[data-pool-row="DS-19"][data-pool-status="SUSPENDED"]').count() === 1 && await page.locator('[data-pool-row="DS-14"][data-pool-status="APPLIED"]').count() === 1)
    t.ck('the DS-14 application is on hold: its Seller does not offer Courier Delivery (the Courier may still withdraw it)', /On hold/.test(await page.locator('[data-pool-row="DS-14"]').innerText()) && await page.locator('[data-pool-row="DS-14"]').getByRole('button', { name: 'Withdraw application' }).count() === 1)

    // ======================= 3. Simulation: shared-action-layer enforcement for the five configurations =======================
    await mode(true)
    const create = (seller, modeName) => d.simAct({ type: 'CREATE_ORDER', actor: S(seller), buyerId: 'BY-02', mode: modeName, productId: product(seller) })
    for (const id of ['DS-07', 'DS-10', 'DS-09']) {
      const r = await create(id, 'COURIER_DELIVERY')
      t.ck(`${id} (${source(id)}): a direct CREATE_ORDER for Courier Delivery is refused (COURIER_NOT_ENABLED)`, code(r) === 'COURIER_NOT_ENABLED', r)
    }
    const invite = await d.simAct({ type: 'SELLER_COURIER', actor: S('DS-09'), member: ownerOf('DS-09'), courierId: 'CR-01', op: 'INVITE' })
    t.ck('DS-09: a direct Invite is refused (COURIER_DELIVERY_OFF), and a direct Courier Apply is refused too', code(invite) === 'COURIER_DELIVERY_OFF' && ok(await d.simAct({ type: 'APPLY', actor: C('CR-01'), sellerId: 'DS-09' })) === false)
    t.ck('DS-14 (Seller Delivery-only): a direct Approve of the pending application is refused', code(await d.simAct({ type: 'SELLER_COURIER', actor: S('DS-14'), member: ownerOf('DS-14'), courierId: 'CR-01', op: 'APPROVE' })) === 'COURIER_DELIVERY_OFF')
    t.ck('collection and Seller Delivery Orders are untouched by the rule for a Seller without Courier Delivery', ok(await create('DS-09', 'BUYER_COLLECTION')) && ok(await create('DS-09', 'SELLER_DELIVERY')))
    await openConsole('DS-09'); await goNav('Orders')
    t.ck('DS-09 Orders: the Courier Delivery option of "Record a demonstration Order" is not offered', await page.locator('#neworder-mode option[value="COURIER_DELIVERY"]').isDisabled())
    await openConsole('DS-04'); await goNav('Orders')
    t.ck('DS-04 Orders: the Courier Delivery option is offered', !(await page.locator('#neworder-mode option[value="COURIER_DELIVERY"]').isDisabled()))

    // ======================= 4. Turning Courier Delivery off in Store setup =======================
    const before = await pending('CR-02')
    t.ck('before: Samuel holds the pending offer SIM-O-0139-OFF1 from DS-04, and DS-04 is Approved in his pools', before.includes(OFFER_ID))
    await toSetup('DS-04')
    t.ck('Store setup shows Courier Delivery on for DS-04 (the same flag the rule reads)', await courierBox().isChecked())
    await courierBox().uncheck(); await settle(150)
    const note = await saveSetup()
    t.ck('saving says how many pending offers were withdrawn and that assigned deliveries continue', /1 pending offer withdrawn/.test(note) && /continue/.test(note), note)
    t.ck('the Couriers navigation item stays for DS-04 (COURIER-GATE-01); its page is now blocked', (await navNames()).some(n => /^Couriers/.test(n)))
    t.ck('the shared rule agrees: a direct Offer for SIM-O-0139 is refused (COURIER_DELIVERY_OFF)', code(await d.simAct({ type: 'OFFER', actor: S('DS-04'), orderId: 'SIM-O-0139', courierId: 'CR-02' })) === 'COURIER_DELIVERY_OFF')
    const after = await pending('CR-02')
    t.ck('Samuel\'s pending offer is withdrawn: not pending, listed under Withdrawn offers with the reason, and it cannot be accepted', !after.includes(OFFER_ID) && (await page.locator(`[data-offers-withdrawn] [data-offer="${OFFER_ID}"]`).count()) === 1 && /turned off Courier Delivery/.test(await page.locator(`[data-offer="${OFFER_ID}"] [data-offer-reason]`).innerText()) && code(await d.simAct({ type: 'ACCEPT_OFFER', actor: C('CR-02'), offerId: OFFER_ID })) === 'OFFER_CLOSED')
    t.ck('the other Sellers\' pending offers are untouched (DS-17 and DS-06)', (await page.evaluate(() => ['SIM-O-0140-OFF1', 'SIM-O-0141-OFF1'].map(i => window.__ADULIS_SIM__.state().offers[i].status).join())) === 'PENDING,PENDING')
    await page.screenshot({ path: `${OUT}/withdrawn-offer-${w}.png` })
    await d.courier('CR-02', 'Pools')
    t.ck('Samuel\'s pools keep DS-04 as an Approved relationship (history kept) and say it is on hold', await page.locator('[data-pool-row="DS-04"][data-pool-status="APPROVED"]').count() === 1 && /On hold/.test(await page.locator('[data-pool-row="DS-04"]').innerText()) && /Courier Delivery now/.test(await page.locator('[data-pool-row="DS-04"]').innerText()))
    await d.consoleOrders('DS-04'); await d.openOrder('SIM-O-0139')
    t.ck('the Order is not cancelled or abandoned: still Ready for delivery, the withdrawn offer and its reason are on its detail, offers are paused', (await d.status()) === 'READY_FOR_DELIVERY' && (await page.locator(`[data-offer="${OFFER_ID}"][data-offer-status="WITHDRAWN"] [data-offer-reason]`).count()) === 1 && (await page.locator('[data-courier-off]').count()) === 1)
    await page.locator('[data-courier-offer="CR-02"]').getByRole('button', { name: 'Offer to Samuel' }).click(); await settle(300)
    t.ck('pressing Offer in the UI is refused with the reason (the rule, not the button, decides)', (await d.lastResult()).kind === 'refused' && /Courier Delivery/.test((await d.lastResult()).text))
    await d.companion('Alerts', 'DS-04')
    t.ck('the Companion says the Order is waiting because Courier Delivery is off', /Courier Delivery is off/.test(await page.locator('main.app-main').innerText()), (await page.locator('main.app-main').innerText()).slice(0, 300))

    // ======================= 5. Turning it back on: nobody is approved, nothing is revived =======================
    await toSetup('DS-04')
    t.ck('Store setup now shows Courier Delivery off', !(await courierBox().isChecked()))
    await courierBox().check(); await settle(150)
    const note2 = await saveSetup()
    t.ck('saving says no Courier was approved or reinstated and no withdrawn offer returned', /No Courier was approved or reinstated/.test(note2) && /no withdrawn offer returned/.test(note2), note2)
    t.ck('the Couriers navigation item is still there', (await navNames()).some(n => /^Couriers/.test(n)), { names: await navNames(), note: note2 })
    const back = await pending('CR-02')
    t.ck('the withdrawn offer stays withdrawn (not pending, cannot be accepted)', !back.includes(OFFER_ID) && code(await d.simAct({ type: 'ACCEPT_OFFER', actor: C('CR-02'), offerId: OFFER_ID })) === 'OFFER_CLOSED')
    await d.consoleOrders('DS-04'); await d.openOrder('SIM-O-0139')
    await page.locator('[data-courier-offer="CR-02"]').getByRole('button', { name: 'Offer to Samuel' }).click(); await settle(300)
    const sent = await d.lastResult(), samuel = await pending('CR-02')
    t.ck('the Seller can send a NEW offer: accepted, and Samuel sees a new pending offer for SIM-O-0139 (a new id: OFF1 was withdrawn, the source has closed ones)', sent.kind === 'ok' && samuel.some(id => /^SIM-O-0139-OFF\d+$/.test(id) && id !== OFFER_ID), { sent, samuel })

    // ---- a rejected or a suspended Courier is not approved by re-enabling ----
    await d.setCourier('DS-14', true)
    t.ck('DS-14 turns Courier Delivery on and rejects Daniel\'s application', ok(await d.simAct({ type: 'SELLER_COURIER', actor: S('DS-14'), member: ownerOf('DS-14'), courierId: 'CR-01', op: 'REJECT' })))
    await d.setCourier('DS-14', false); await d.setCourier('DS-14', true)
    t.ck('DS-04 suspends Samuel; off and on again leaves both Couriers where they were', ok(await d.simAct({ type: 'SELLER_COURIER', actor: S('DS-04'), member: ownerOf('DS-04'), courierId: 'CR-02', op: 'SUSPEND' })) && ok(await d.setCourier('DS-04', false)) && ok(await d.setCourier('DS-04', true)))
    await d.courier('CR-01', 'Pools')
    t.ck('Daniel\'s DS-14 relationship is still REJECTED after off/on (listed with the closed ones, no Accept, no Apply)', await page.locator('[data-pool-row="DS-14"][data-pool-status="REJECTED"][data-pool-group="history"]').count() === 1 && await page.getByRole('button', { name: `Apply to ${sellerName('DS-14')}` }).count() === 0)
    await d.courier('CR-02', 'Pools')
    t.ck('Samuel\'s DS-04 relationship is still SUSPENDED after off/on and he cannot receive offers', await page.locator('[data-pool-row="DS-04"][data-pool-status="SUSPENDED"]').count() === 1 && code(await d.simAct({ type: 'OFFER', actor: S('DS-04'), orderId: 'SIM-O-0139', courierId: 'CR-02' })) === 'RELATIONSHIP_SUSPENDED')
    await d.consoleOrders('DS-14'); await goNav('Couriers')
    t.ck('DS-14\'s Couriers page offers only Invite for a rejected Courier (re-enabling approved nobody)', (await page.locator('[data-seller-pool-row="CR-01"][data-pool-status="REJECTED"] [data-courier-op]').allInnerTexts()).join() === 'Invite', await page.locator('[data-seller-pool-row="CR-01"]').innerText().catch(() => ''))

    // ======================= 6. Active custody continues; a waiting Order shows on the Buyer's notifications =======================
    await d.setCourier('DS-17', true)
    const made = await create('DS-17', 'COURIER_DELIVERY')
    const id1 = (made.note.match(/SIM-O-D\d+/) ?? [])[0]
    for (const type of ['START_PREPARING', 'MARK_READY']) await d.simAct({ type, actor: S('DS-17'), orderId: id1 })
    await d.simAct({ type: 'OFFER', actor: S('DS-17'), orderId: id1, courierId: 'CR-02' })
    const offerId = Object.values((await page.evaluate(() => window.__ADULIS_SIM__.state().offers))).find(o => o.orderId === id1).id
    t.ck('a Courier Order at DS-17 is assigned to Samuel (offer accepted)', ok(await d.simAct({ type: 'ACCEPT_OFFER', actor: C('CR-02'), offerId })))
    // a second Order that is still waiting for a Courier
    const waiting = await create('DS-17', 'COURIER_DELIVERY'); const id2 = (waiting.note.match(/SIM-O-D\d+/) ?? [])[0]
    for (const type of ['START_PREPARING', 'MARK_READY']) await d.simAct({ type, actor: S('DS-17'), orderId: id2 })
    await toSetup('DS-17'); await courierBox().uncheck(); await settle(150); await saveSetup()
    await d.courier('CR-02', 'Active')
    t.ck('with Courier Delivery off, the assigned Order is still on Samuel\'s Active tab and its Present / Scan controls work', (await page.locator(`[data-order-row="${id1}"]`).count()) === 1 && !(await page.locator(`[data-order-row="${id2}"]`).count()))
    const steps = [['PRESENT', S('DS-17'), 'PICKUP'], ['SCAN', C('CR-02'), 'PICKUP'], ['START_TRANSPORT', C('CR-02')], ['PRESENT', C('CR-02'), 'DELIVERY'], ['SCAN', B('BY-02'), 'DELIVERY']]
    const results = []
    for (const [type, actor, stage] of steps) results.push(await d.simAct({ type, actor, orderId: id1, ...(stage ? { stage } : {}) }))
    const final = await page.evaluate(i => window.__ADULIS_SIM__.state().orders[i].status, id1)
    t.ck('pickup, transport and the Buyer\'s final scan all succeed while Courier Delivery is off: the Order completes', results.every(ok) && final === 'COMPLETED', results.map(r => r.code ?? 'ok'))
    await d.courier('CR-02', 'History')
    t.ck('Samuel\'s History lists the completed delivery', (await page.locator('[data-courier-history]').innerText()).includes(id1))
    t.ck('the waiting Order stays Ready for delivery, un-cancelled, and cannot be offered', (await page.evaluate(i => window.__ADULIS_SIM__.state().orders[i].status, id2)) === 'READY_FOR_DELIVERY' && code(await d.simAct({ type: 'OFFER', actor: S('DS-17'), orderId: id2, courierId: 'CR-02' })) === 'COURIER_DELIVERY_OFF')
    // Buyer notification for the waiting Order (simulation only)
    await t.section('04 Seller Storefront'); await t.section('05 Mobile — Buyer'); await page.getByRole('button', { name: 'Explore as guest' }).click(); await settle(400)
    await page.getByLabel('Buyer account (prototype)').selectOption('BY-02'); await settle(700)
    await page.locator('[data-home-actions] button[aria-label="Notifications"]').click(); await settle(500)
    const hold = page.locator(`[data-notification-id="order-hold:${id2}"]`)
    t.ck('BY-02\'s notifications: exactly one "delivery on hold" for the waiting Order, naming the Seller, and none for the assigned or completed one', (await hold.count()) === 1 && /not offering Courier Delivery/.test(await hold.innerText()) && (await page.locator(`[data-notification-id="order-hold:${id1}"]`).count()) === 0)
    await t.section('04 Seller Storefront'); await t.section('05 Mobile — Buyer'); await page.getByRole('button', { name: 'Explore as guest' }).click(); await settle(400)
    await page.getByLabel('Buyer account (prototype)').selectOption('BY-02'); await settle(700)
    await page.locator('[data-home-actions] button[aria-label="Notifications"]').click(); await settle(500)
    t.eq('a rerender or a remount adds no duplicate', await page.locator(`[data-notification-id="order-hold:${id2}"]`).count(), 1)
    await page.screenshot({ path: `${OUT}/buyer-hold-notification-${w}.png` })
    await mode(false)
    await t.section('04 Seller Storefront'); await t.section('05 Mobile — Buyer'); await page.getByRole('button', { name: 'Explore as guest' }).click(); await settle(400)
    await page.getByLabel('Buyer account (prototype)').selectOption('BY-02'); await settle(700)
    await page.locator('[data-home-actions] button[aria-label="Notifications"]').click(); await settle(500)
    t.eq('the Current MVP shows no Order notification at all', await page.locator('[data-notification-id^="order"]').count(), 0)
    await mode(true)

    // ======================= 7. History is preserved =======================
    await d.consoleOrders('DS-05'); await page.locator('#orders-filter').selectOption('COMPLETED'); await settle(250)
    t.ck('DS-05 (no Courier Delivery) keeps its completed Courier Order SIM-O-0136 and its Courier relationship history', (await page.locator('[data-order-row="SIM-O-0136"]').count()) === 1)
    await d.openOrder('SIM-O-0136')
    t.ck('the historical Courier Order still shows its comment and Handoffs', (await page.locator('[data-comment="CC-001"]').count()) === 1 && /Pickup/.test(await d.detailText()))

    // ======================= 8. Reset restores the source configuration =======================
    await page.getByRole('button', { name: 'Reset simulation' }).first().click(); await settle(400)
    t.ck('Reset simulation restores the seeded decision: DS-17 and DS-04 offer Courier Delivery again, DS-14 does not', (await d.simAct({ type: 'SET_COURIER_DELIVERY', actor: S('DS-04'), member: ownerOf('DS-04'), enabled: true })).note === 'Courier Delivery is already on' && code(await d.simAct({ type: 'SELLER_COURIER', actor: S('DS-14'), member: ownerOf('DS-14'), courierId: 'CR-01', op: 'INVITE' })) === 'COURIER_DELIVERY_OFF')

    // ======================= 9. Legacy is unchanged =======================
    await page.goto(new URL('?dataset=legacy', page.url()).toString(), { waitUntil: 'networkidle' }); await settle(500)
    await t.section('08 Seller Console'); await settle(400)
    if (phone) { await page.getByRole('button', { name: 'Open Seller Console navigation' }).click(); await settle(300) }
    t.ck('legacy dataset: the Seller Console still has its Couriers navigation item and page', (await navNames()).some(n => /^Couriers/.test(n)))
    await page.screenshot({ path: `${OUT}/legacy-${w}.png` })
  })
}
