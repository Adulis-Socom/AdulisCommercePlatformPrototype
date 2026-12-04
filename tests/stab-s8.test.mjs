// Batch S8 of PROTO-STABILIZATION-001 through the REAL app (marketplace dataset, internal simulation), 1440x900 and 390x844:
//   COMP-OPS-01 (FR-044a): Companion Orders "Offer to all" beside the direct per-Courier offers: avatar (photo or initials), name, membership and availability,
//     eligible recipient count, explicit confirmation (Cancel writes nothing), one pending offer per eligible Courier, offers only in the recipients' Offers tabs,
//     retry sends nothing, Daniel vs Samuel: the first acceptance wins and the sibling closes as "assigned elsewhere", stale acceptance refused, staff
//     permission (Sales support), disabled Courier Delivery, wrong Seller, pool change between offer and acceptance.
//   HANDOFF-LINES-01 (FR-044b): the line picker before the simulated scan (line id, Variant, thumbnail, remaining amount, default all selected, deselect,
//     quantity within the remaining amount, validation), immutable evidence of the exact items, partial Buyer Collection then completion, Courier pickup and
//     final delivery in parts, repeated / expired / unauthorised scans refused, Review Grant only after the completing handoff.
import { suite } from './harness.mjs'
import { mkdirSync } from 'node:fs'
import { drivers, ownerOf } from './sim-helpers.mjs'

const EV = process.env.EVIDENCE_DIR
if (EV) mkdirSync(EV, { recursive: true })

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  await suite('stab-s8', viewport, async (page, t) => {
    const d = drivers(page, t, viewport)
    const w = viewport.width
    const shot = async (name, sel) => { if (!EV) return; if (sel) await page.locator(sel).first().scrollIntoViewIfNeeded(); await page.evaluate(() => window.__ADULIS_TOAST__.list().forEach(x => window.__ADULIS_TOAST__.dismiss(x.id))); await t.settle(400); await page.screenshot({ path: `${EV}/${name}-${w}.png` }) }
    const noOverflow = async label => { const g = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth - document.documentElement.clientWidth, main: (m => m.scrollWidth - m.clientWidth)(document.querySelector('main.app-main')) })); t.ck(`${label}: no horizontal overflow at ${w}px`, g.doc <= 1 && g.main <= 1, g) }
    const sim = () => page.evaluate(() => window.__ADULIS_SIM__.state())
    const must = async a => { const r = await d.simAct(a); if (!r.ok) throw new Error(`${a.type} refused: ${r.code} ${r.reason}`); return r }
    const S = id => ({ role: 'SELLER', id }), C = id => ({ role: 'COURIER', id }), B = id => ({ role: 'BUYER', id })
    const create = async (seller, extra) => { const before = Object.keys((await sim()).orders); await must({ type: 'CREATE_ORDER', actor: S(seller), buyerId: 'BY-02', ...extra }); const id = Object.keys((await sim()).orders).find(k => !before.includes(k)); return id }
    const ready = async (seller, id) => { await must({ type: 'START_PREPARING', actor: S(seller), orderId: id }); await must({ type: 'MARK_READY', actor: S(seller), orderId: id }) }
    const toasts = () => page.locator('[data-toast]').allInnerTexts()
    const offersOf = async id => Object.values((await sim()).offers).filter(f => f.orderId === id)
    const inPhone = async sel => { const f = await page.locator('.phone-stage, main.app-main').first().boundingBox(), b = await page.locator(sel).first().boundingBox(); return !!b && b.x >= f.x - 1 && b.x + b.width <= f.x + f.width + 1 }
    t.founderPhotos(true) // avatars use the Courier photograph when the local file exists, initials otherwise: both are accepted below
    await t.open()
    await d.setMode(true)

    // ======================= COMP-OPS-01 =======================
    // Daniel (CR-01) finishes SIM-O-0138, so Daniel and Samuel (CR-02) are both eligible for a DS-04 Courier Order.
    await must({ type: 'PRESENT', actor: C('CR-01'), orderId: 'SIM-O-0138', stage: 'DELIVERY' }); await must({ type: 'SCAN', actor: B('BY-02'), orderId: 'SIM-O-0138', stage: 'DELIVERY' })
    const o1 = await create('DS-04', { mode: 'COURIER_DELIVERY', productId: 'DS-04-P01' }); await ready('DS-04', o1)
    await d.companion('Orders', 'DS-04'); await d.openOrder(o1)
    const panel = page.locator(`[data-offer-all="${o1}"]`)
    t.eq('Companion Orders: Offer to all shows the eligible recipient count (Daniel + Samuel)', await panel.getAttribute('data-recipients'), '2')
    t.ck('the count text says 2 eligible Couriers in the pool', /^2 eligible Couriers in your pool/.test((await panel.locator('[data-eligible-count]').innerText()).trim()))
    const avatars = await page.locator('[data-courier-avatar]').evaluateAll(els => els.map(e => ({ id: e.getAttribute('data-courier-avatar'), photo: !!e.querySelector('img[data-photo]'), text: e.textContent.trim(), w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height })))
    t.ck(`every Courier row has an avatar: a photo or initials fallback, 40x40 (${avatars.map(a => `${a.id}:${a.photo ? 'photo' : a.text}`).join(' ')})`, avatars.length === 5 && avatars.every(a => (a.photo || /^[A-Z]{1,2}$/.test(a.text)) && Math.round(a.w) === 40 && Math.round(a.h) === 40), avatars)
    const rowText = async id => page.locator(`[data-courier-offer="${id}"]`).innerText()
    t.ck('Daniel and Samuel: approved pool members, available; Mekdes: not in this pool; Bethel: verification pending', /Approved pool member · Available/.test(await rowText('CR-01')) && /Approved pool member · Available/.test(await rowText('CR-02')) && /Not in your pool/.test(await rowText('CR-03')) && /Cannot receive/.test(await rowText('CR-05')))
    t.ck('the direct per-Courier offer buttons remain', (await page.locator('[data-courier-offer] button').count()) === 5 && await page.getByRole('button', { name: 'Offer to Samuel' }).count() === 1)
    t.ck('the Offer to all block lies inside the phone screen', await inPhone(`[data-offer-all="${o1}"]`))
    await noOverflow('Offer to all panel')
    await shot('offer-all-panel', '[data-offer-all]')
    const before = await d.simState()
    await panel.locator('[data-offer-all-button]').click(); await d.settle(250)
    const ask = page.locator('[data-confirm="OFFER_ALL"]')
    t.ck('Offer to all asks for confirmation naming the recipients', /Send this Order to 2 eligible Couriers \(Daniel, Samuel\)/.test(await ask.innerText()))
    await shot('offer-all-confirm', '[data-confirm]')
    await ask.locator('[data-confirm-no]').click(); await d.settle(250)
    t.ck('Cancel writes nothing (simulation store unchanged, no offer)', (await d.simState()) === before && (await offersOf(o1)).length === 0)
    await panel.locator('[data-offer-all-button]').click(); await d.settle(200); await page.locator('[data-confirm="OFFER_ALL"] [data-confirm-yes]').click(); await d.settle(400)
    const fan = await offersOf(o1)
    t.ck('confirmed: exactly one PENDING offer for Daniel and one for Samuel, same batch, nobody assigned', fan.length === 2 && fan.every(f => f.status === 'PENDING' && f.batch) && new Set(fan.map(f => f.batch)).size === 1 && fan.map(f => f.courierId).sort().join() === 'CR-01,CR-02' && (await sim()).orders[o1].assignedCourier === null, fan)
    t.ck('the shared toast confirms the fan-out', (await toasts()).some(x => /Offer sent to 2 eligible Couriers \(Daniel, Samuel\)/.test(x)), await toasts())
    t.ck('the panel now says every eligible Courier already has an offer (no second button)', (await page.locator('[data-offer-all-none="ALREADY_OFFERED"]').count()) === 1 && (await panel.locator('[data-offer-all-button]').count()) === 0)
    const retry = await d.simAct({ type: 'OFFER_ALL', actor: S('DS-04'), member: ownerOf('DS-04'), orderId: o1 })
    t.ck('a retry through the action layer is refused (ALREADY_OFFERED) and adds no offer', !retry.ok && retry.code === 'ALREADY_OFFERED' && (await offersOf(o1)).length === 2)
    const wrong = await d.simAct({ type: 'OFFER_ALL', actor: S('DS-01'), member: ownerOf('DS-01'), orderId: o1 })
    t.ck('wrong Seller (DS-01) is refused', !wrong.ok && wrong.code === 'WRONG_PARTY')
    // recipients only
    await d.courier('CR-03', 'Offers')
    t.ck('Mekdes (not a recipient) has no offer for this Order', (await page.locator(`[data-offer^="${o1}"]`).count()) === 0)
    await d.courier('CR-02', 'Offers')
    t.ck('Samuel sees the offer, labelled as sent to all eligible Couriers', /Sent to 2 eligible Couriers/.test(await page.locator(`[data-offer="${fan.find(f => f.courierId === 'CR-02').id}"]`).innerText()))
    // Daniel accepts first in his app
    await d.courier('CR-01', 'Offers')
    await page.locator(`[data-offer="${fan.find(f => f.courierId === 'CR-01').id}"]`).getByRole('button', { name: 'Accept offer' }).click(); await d.settle(400)
    let st = await sim()
    t.ck('Daniel\'s acceptance wins: assigned, Courier assigned', st.orders[o1].assignedCourier === 'CR-01' && st.orders[o1].status === 'COURIER_ASSIGNED')
    const samOffer = fan.find(f => f.courierId === 'CR-02').id
    t.ck('Samuel\'s sibling offer closed as assigned elsewhere in the same change', st.offers[samOffer].status === 'EXPIRED' && /Assigned elsewhere/.test(st.offers[samOffer].reason))
    await d.courier('CR-02', 'Offers')
    t.ck('Samuel\'s Offers tab no longer offers it and lists it under Closed offers as "Assigned elsewhere"', (await page.locator(`[data-offer="${samOffer}"] button`).count()) === 0 && /Assigned elsewhere/.test(await page.locator(`[data-offer="${samOffer}"][data-offer-status="EXPIRED"]`).innerText()))
    await shot('samuel-assigned-elsewhere', '[data-offers-withdrawn]')
    const late = await d.simAct({ type: 'ACCEPT_OFFER', actor: C('CR-02'), offerId: samOffer })
    t.ck('Samuel\'s later acceptance is refused (OFFER_CLOSED), still one assignment', !late.ok && late.code === 'OFFER_CLOSED' && (await sim()).orders[o1].assignedCourier === 'CR-01')
    const again = await d.simAct({ type: 'ACCEPT_OFFER', actor: C('CR-01'), offerId: fan.find(f => f.courierId === 'CR-01').id })
    t.ck('Daniel accepting again is refused: no duplicate assignment', !again.ok && (await sim()).events[o1].filter(e => e.state === 'COURIER_ASSIGNED').length === 1)
    await d.companion('Orders', 'DS-04'); await d.openOrder(o1)
    t.ck('the Seller\'s Order shows ACCEPTED for Daniel and EXPIRED (assigned elsewhere) for Samuel', (await page.locator(`[data-offer="${fan.find(f => f.courierId === 'CR-01').id}"]`).getAttribute('data-offer-status')) === 'ACCEPTED' && /Assigned elsewhere/.test(await page.locator(`[data-offer="${samOffer}"]`).innerText()))

    // staff permission, disabled Courier Delivery, pool change (second Order: only Samuel is eligible now, Daniel is busy)
    const o2 = await create('DS-04', { mode: 'COURIER_DELIVERY', productId: 'DS-04-P03' }); await ready('DS-04', o2)
    await d.companion('Team'); await page.locator('[data-acting-as]').click(); await d.settle(250); await page.locator('[data-act-as="DS-04-TM03"]').click(); await d.settle(300)
    await d.companion('Orders'); await d.openOrder(o2)
    t.ck('acting as Sales support: Offer to all is not offered and says why (missing seller.orders:courier_request)', (await page.locator('[data-offer-all-none="DENIED_ROLE"]').count()) === 1 && /seller\.orders:courier_request/.test(await page.locator('[data-offer-all-none]').innerText()) && (await page.locator('[data-offer-all-button]').count()) === 0)
    await d.companion('Team'); await page.locator('[data-acting-as]').click(); await d.settle(250); await page.locator(`[data-act-as="${ownerOf('DS-04')}"]`).click(); await d.settle(300)
    await d.companion('Orders'); await d.openOrder(o2)
    t.eq('back as the Owner: 1 eligible recipient (Samuel; Daniel is busy)', await page.locator(`[data-offer-all="${o2}"]`).getAttribute('data-recipients'), '1')
    await d.setCourier('DS-04', false); await d.settle(300)
    t.ck('Courier Delivery off: Offer to all explains it and offers no button', (await page.locator('[data-offer-all-none="COURIER_DELIVERY_OFF"]').count()) === 1 && (await page.locator('[data-offer-all-button]').count()) === 0)
    await d.setCourier('DS-04', true); await d.settle(300)
    await page.locator(`[data-offer-all="${o2}"] [data-offer-all-button]`).click(); await d.settle(200); await page.locator('[data-confirm="OFFER_ALL"] [data-confirm-yes]').click(); await d.settle(400)
    const o2Offer = (await offersOf(o2)).find(f => f.courierId === 'CR-02')
    await must({ type: 'SELLER_COURIER', actor: S('DS-04'), member: ownerOf('DS-04'), courierId: 'CR-02', op: 'SUSPEND' })
    await d.courier('CR-02', 'Offers')
    await page.locator(`[data-offer="${o2Offer.id}"]`).getByRole('button', { name: 'Accept offer' }).click(); await d.settle(350)
    const susp = await d.lastResult()
    t.ck('pool change after the offer: Samuel (now suspended) accepting in his app is refused at acceptance time, the offer stays pending', susp.kind === 'refused' && /suspended/.test(susp.text) && (await sim()).offers[o2Offer.id].status === 'PENDING' && (await sim()).orders[o2].assignedCourier === null, susp)
    await must({ type: 'SELLER_COURIER', actor: S('DS-04'), member: ownerOf('DS-04'), courierId: 'CR-02', op: 'REINSTATE' })

    // ======================= HANDOFF-LINES-01 =======================
    // Buyer Collection with 2 x Ivory ribbed knit top + 1 x Black wide-leg trousers, recorded in the Seller Console form
    await d.consoleOrders('DS-01')
    await page.locator('#neworder-product').selectOption('DS-01-P02'); await page.locator('#neworder-qty').selectOption('2'); await page.locator('#neworder-extra').selectOption('DS-01-P03')
    const made = await d.newOrder({ mode: 'BUYER_COLLECTION' })
    const h1 = made.id
    st = await sim()
    t.ck(`the demonstration Order form records 2 lines with quantities (${h1})`, made.kind === 'ok' && st.lines[h1].map(l => l.quantity).join() === '2,1')
    await d.openOrder(h1); await d.act('Start preparing'); await d.act('Mark ready for collection')
    const lines = page.locator('[data-line-picker] [data-handoff-line]')
    t.ck('the line picker lists both lines, every remaining item selected by default (3 of 3)', (await lines.count()) === 2 && (await page.locator('[data-line-picker] [data-handoff-line][data-selected="true"]').count()) === 2 && /^3 of 3 remaining items selected/.test(await page.locator('[data-selection-summary]').innerText()))
    const l1 = page.locator(`[data-handoff-line="${h1}-L01"]`), l2 = page.locator(`[data-handoff-line="${h1}-L02"]`)
    t.ck('each line shows its id, thumbnail and remaining amount', /SIM-O-D\d+-L01/.test(await l1.innerText()) && /2 of 2 remaining/.test(await l1.innerText()) && (await l1.locator('img[data-photo], [role="img"]').count()) === 1)
    await l2.locator('input[type="checkbox"]').uncheck(); await d.settle(150)
    await l1.locator('[data-line-qty]').fill('1'); await d.settle(150)
    t.ck('deselecting line 2 and setting line 1 to 1 selects 1 of 3, the stage stays open', /^1 of 3 remaining items selected · 2 will stay with the Seller/.test(await page.locator('[data-selection-summary]').innerText()))
    await l1.locator('[data-line-qty]').fill('9'); await d.settle(150)
    t.eq('a quantity above the remaining amount is clamped to it', await l1.locator('[data-line-qty]').inputValue(), '2')
    await l1.locator('[data-line-qty]').fill('1'); await l1.locator('input[type="checkbox"]').uncheck(); await d.settle(150)
    t.ck('nothing selected: a validation message and no Display button', (await page.locator('[data-selection-error]').count()) === 1 && (await page.getByRole('button', { name: 'Display collection code' }).count()) === 0)
    await l1.locator('input[type="checkbox"]').check(); await l1.locator('[data-line-qty]').fill('1'); await d.settle(150)
    const pb = await page.locator('[data-line-picker]').boundingBox(), sb = await page.locator('[data-order-detail]').first().boundingBox()
    t.ck(`the picker fits the Order detail width (${Math.round(pb.width)} <= ${Math.round(sb.width)})`, pb.x >= sb.x - 1 && pb.x + pb.width <= sb.x + sb.width + 1)
    const qb = await l1.locator('[data-line-qty]').boundingBox()
    t.ck('the quantity field is a 40 px touch target', Math.round(qb.height) >= 40, qb)
    await noOverflow('line picker')
    await shot('line-picker', '[data-line-picker]')
    if (d.phone) for (const width of [320, 360, 430]) {
      await page.setViewportSize({ width, height: 800 }); await d.settle(300)
      const fit = await page.evaluate(() => { const p = document.querySelector('[data-line-picker]').getBoundingClientRect(), o = document.querySelector('[data-order-detail]').getBoundingClientRect(), m = document.querySelector('main.app-main'); return { inside: p.left >= o.left - 1 && p.right <= o.right + 1, rows: [...document.querySelectorAll('[data-handoff-line]')].every(r => r.scrollWidth <= r.clientWidth + 1), main: m.scrollWidth - m.clientWidth } })
      t.ck(`line picker at ${width}px: inside the Order detail, no row or page overflow`, fit.inside && fit.rows && fit.main <= 1, fit)
    }
    if (d.phone) { await page.setViewportSize(viewport); await d.settle(300) }
    await page.getByRole('button', { name: 'Display collection code' }).click(); await d.settle(300)
    t.ck('the code is bound to the selection (Hands over: Ivory ribbed knit top × 1)', /Hands over: Ivory ribbed knit top × 1$/.test((await page.locator('[data-credential-items]').innerText()).trim()))
    const tok = await d.token()
    await d.buyerOrders('BY-02'); await d.openOrder(h1)
    t.ck('the Buyer sees what the code on display hands over before scanning', /hands over: Ivory ribbed knit top × 1/.test(await page.locator('[data-scan-items]').innerText()))
    const p1 = await d.scan({ stage: 'DELIVERY' })
    t.ck('partial collection verified: 1 item, 2 remain, the Order is not complete', p1.kind === 'ok' && /verified for 1 item\. 2 items remain/.test(p1.text), p1)
    st = await sim()
    t.ck('status stays Ready for collection, no Review Grant, evidence = exactly 1 x line 1', st.orders[h1].status === 'READY_FOR_COLLECTION' && !Object.values(st.grants).some(g => g.orderId === h1) && JSON.stringify(st.handoffs[h1][0].items) === JSON.stringify([{ lineId: `${h1}-L01`, quantity: 1 }]))
    t.ck('the evidence and custody are shown on the Order', /Ivory ribbed knit top × 1/.test(await page.locator(`[data-handoff-items="${h1}-H-DELIVERY"]`).innerText()) && /Collected 1 of 2/.test(await page.locator(`[data-line-custody="${h1}-L01"]`).innerText()))
    await shot('partial-collection-buyer', '[data-handoff-items]')
    const rep = await d.scan({ stage: 'DELIVERY', token: tok })
    t.ck('replaying the used code is refused', rep.kind === 'refused' && /already used/.test(rep.text), rep)
    await d.consoleOrders('DS-01'); await d.openOrder(h1)
    t.ck('the next selection defaults to what is left (1 + 1 = 2 of 2)', /^2 of 2 remaining items selected/.test(await page.locator('[data-selection-summary]').innerText()) && /1 of 2 remaining/.test(await page.locator(`[data-handoff-line="${h1}-L01"]`).innerText()))
    await page.getByRole('button', { name: 'Display a new code' }).click(); await d.settle(300)
    await d.advance(15)
    await d.buyerOrders('BY-02'); await d.openOrder(h1)
    const ex = await d.scan({ stage: 'DELIVERY', token: await page.evaluate(id => window.__ADULIS_SIM__.state().credentials[Object.keys(window.__ADULIS_SIM__.state().credentials).filter(k => window.__ADULIS_SIM__.state().credentials[k].orderId === id).at(-1)].token, h1) })
    t.ck('an expired code is refused', ex.kind === 'refused' && /expired/.test(ex.text), ex)
    const wrongBuyer = await d.simAct({ type: 'SCAN', actor: B('BY-01'), orderId: h1, stage: 'DELIVERY' })
    t.ck('another Buyer cannot receive (NOT_YOUR_ORDER)', !wrongBuyer.ok && wrongBuyer.code === 'NOT_YOUR_ORDER')
    await must({ type: 'PRESENT', actor: S('DS-01'), orderId: h1, stage: 'DELIVERY' })
    const fin = await d.scan({ stage: 'DELIVERY' })
    st = await sim()
    t.ck('the remaining items complete the collection: COMPLETED, every line received, one Review Grant', fin.kind === 'ok' && st.orders[h1].status === 'COMPLETED' && st.lines[h1].every(l => l.received) && Object.values(st.grants).filter(g => g.orderId === h1).length === 1, fin)
    t.ck('two immutable evidence records, the first unchanged', st.handoffs[h1].length === 2 && JSON.stringify(st.handoffs[h1][0].items) === JSON.stringify([{ lineId: `${h1}-L01`, quantity: 1 }]))

    // Courier Delivery in parts: pickup of line 2 only (Seller Console picker, Samuel scans in his app), then the rest; final delivery in parts
    const c1 = await create('DS-04', { mode: 'COURIER_DELIVERY', productId: 'DS-04-P04', quantity: 2, extraProductId: 'DS-04-P05' }); await ready('DS-04', c1)
    await must({ type: 'OFFER', actor: S('DS-04'), orderId: c1, courierId: 'CR-02' })
    await must({ type: 'ACCEPT_OFFER', actor: C('CR-02'), offerId: (await offersOf(c1)).find(f => f.status === 'PENDING').id })
    await d.consoleOrders('DS-04'); await d.openOrder(c1)
    await page.locator(`[data-handoff-line="${c1}-L01"] input[type="checkbox"]`).uncheck(); await d.settle(150)
    await page.getByRole('button', { name: 'Display pickup code' }).click(); await d.settle(300)
    const unauth = await d.simAct({ type: 'SCAN', actor: C('CR-01'), orderId: c1, stage: 'PICKUP' })
    t.ck('an unauthorised Courier (Daniel) cannot receive the pickup', !unauth.ok && unauth.code === 'NOT_ASSIGNED')
    await d.courier('CR-02', 'Active'); await d.openOrder(c1)
    const pk = await d.scan({ stage: 'PICKUP' })
    st = await sim()
    t.ck('partial pickup verified in Samuel\'s app: the Order stays Courier assigned, custody of line 2 only, no Start transport', pk.kind === 'ok' && st.orders[c1].status === 'COURIER_ASSIGNED' && (await page.getByRole('button', { name: 'Start transport' }).count()) === 0 && /Picked up 0 of 2/.test(await page.locator(`[data-line-custody="${c1}-L01"]`).innerText()), pk)
    await shot('partial-pickup-courier', '[data-line-custody]')
    await must({ type: 'PRESENT', actor: S('DS-04'), orderId: c1, stage: 'PICKUP' }); await must({ type: 'SCAN', actor: C('CR-02'), orderId: c1, stage: 'PICKUP' })
    await must({ type: 'START_TRANSPORT', actor: C('CR-02'), orderId: c1 })
    await d.courier('CR-02', 'Active'); await d.openOrder(c1)
    await page.locator(`[data-handoff-line="${c1}-L02"] input[type="checkbox"]`).uncheck(); await d.settle(150)
    await page.getByRole('button', { name: 'Display final delivery code' }).click(); await d.settle(300)
    await d.buyerOrders('BY-02'); await d.openOrder(c1)
    const fd1 = await d.scan({ stage: 'DELIVERY' })
    st = await sim()
    t.ck('partial final delivery (2 of 3): still out for delivery, no Review Grant, Samuel still busy', fd1.kind === 'ok' && st.orders[c1].status === 'OUT_FOR_DELIVERY' && !Object.values(st.grants).some(g => g.orderId === c1) && st.availability['CR-02'] === 'BUSY', fd1)
    const over = await d.simAct({ type: 'PRESENT', actor: C('CR-02'), orderId: c1, stage: 'DELIVERY', items: [{ lineId: `${c1}-L01`, quantity: 1 }] })
    t.ck('a line already delivered in full cannot be handed over again', !over.ok && over.code === 'NOTHING_REMAINING')
    await must({ type: 'PRESENT', actor: C('CR-02'), orderId: c1, stage: 'DELIVERY' })
    const fd2 = await d.scan({ stage: 'DELIVERY' })
    st = await sim()
    t.ck('the last item completes the delivery: COMPLETED, one Review Grant, Samuel free', fd2.kind === 'ok' && st.orders[c1].status === 'COMPLETED' && Object.values(st.grants).filter(g => g.orderId === c1).length === 1 && st.availability['CR-02'] === 'AVAILABLE', fd2)
    t.ck('evidence: 2 pickups and 2 final deliveries with their exact items', st.handoffs[c1].map(h => `${h.stage}:${h.items.map(i => i.lineId.slice(-3) + 'x' + i.quantity).join('+')}`).join(' ') === 'PICKUP:L02x1 PICKUP:L01x2 DELIVERY:L01x2 DELIVERY:L02x1', st.handoffs[c1].map(h => h.items))
    await shot('completed-courier-buyer')
    await noOverflow('completed Order')
  })
}
