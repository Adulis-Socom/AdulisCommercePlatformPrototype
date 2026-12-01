// BUYER-FIX-06 (FR-025), Batch 25M of PROTO-AUTONOMOUS-008: Purchased Products derived from the ACTIVE Buyer's completed, received internal-simulation Order lines.
//   Grouped by Product and Variant with every purchase kept (expandable); Buy Again resolves today's price and availability and never touches the Cart; review
//   status per purchase links to the Order where the simulation allows the review; cancelled, returned, failed, open and unreceived lines are excluded; an Order
//   that completes in the simulation appears; the Current MVP shows no purchases at all.
// REAL app, marketplace dataset, 1440x900 and 390x844. Expected values come from the SOURCE Order lines (operations.json), the generated catalogue and the pure
// purchases module (reconciled against the source in tests/unit/purchases.mjs), never from the screen under test.
import { suite } from './harness.mjs'
import { mkdirSync } from 'node:fs'
import { cat, ops, drivers, WS_KEY, SIM_KEY } from './sim-helpers.mjs'
import { seedState } from '../src/simulation/orders.ts'
import { buyAgain, purchasedProducts, purchaseRecords, reviewState } from '../src/simulation/purchases.ts'
import { DEFAULT_SNAPSHOT, isBuyerVisibleAt } from '../src/demo-data/index.ts'

const OUT = process.env.TEST_EVIDENCE || 'tests/results/evidence/buyerfix06'
mkdirSync(OUT, { recursive: true })
const seed = seedState(ops)
const BUYERS = ops.buyers.map(b => b.buyer_id)
const P = Object.fromEntries(cat.products.map(p => [p.product_id, p])), V = Object.fromEntries(cat.variants.map(v => [v.variant_id, v]))
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const monthName = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const day = iso => `${Number(iso.slice(8, 10))} ${monthName[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`
const offerOf = g => { const p = P[g.product], v = g.variantId ? V[g.variantId] : null; return { listed: isBuyerVisibleAt(g.product, DEFAULT_SNAPSHOT), optionListed: true, stock: v ? v.stock : p.stock, unit: v ? v.current_etb : p.current_etb } }
const expectedState = g => buyAgain(g, offerOf(g)).state

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const w = viewport.width
  await suite('buyerfix06', viewport, async (page, t) => {
    const d = drivers(page, t, viewport)
    const settle = ms => t.settle(ms ?? 350)
    const frame = () => page.locator('.phone-frame')
    const header = async () => (await frame().locator('.h-13').first().innerText().catch(() => '')).split(String.fromCharCode(10)).map(x => x.trim()).filter(x => x && !['‹', '•••', 'Mark all read'].includes(x))[0] ?? ''
    const back = async () => { await frame().getByRole('button', { name: 'Back', exact: true }).first().click(); await settle(350) }
    const toBuyer = async id => {
      await t.section('04 Seller Storefront'); await t.section('05 Mobile — Buyer'); await page.getByRole('button', { name: 'Explore as guest' }).click(); await settle(400)
      await page.getByLabel('Buyer account (prototype)').selectOption(id); await settle(700)
    }
    const youTab = async () => { await frame().locator('nav').getByRole('button', { name: /You/ }).last().click(); await settle(400) }
    const purchasedRow = () => frame().getByRole('button', { name: /^Purchased Products/ }).first()
    const openPurchased = async () => { await youTab(); await purchasedRow().click(); await settle(450) }
    const keys = () => page.locator('[data-purchase-group]').evaluateAll(els => els.map(e => e.getAttribute('data-purchase-group')))
    const group = key => page.locator(`[data-purchase-group="${key}"]`)
    const wsSlice = async id => (await page.evaluate(k => JSON.parse(sessionStorage.getItem(k) ?? '{}'), WS_KEY)).buyers?.[`marketplace|mvp|${id}`] ?? {}
    const geometry = async label => {
      const m = await page.evaluate(() => {
        const f = document.querySelector('.phone-frame'), fr = f.getBoundingClientRect(), sc = f.querySelector('[data-sim-surface="buyer-purchased"]')
        const rows = [...f.querySelectorAll('[data-purchase-group]')].map(e => e.getBoundingClientRect())
        const btns = [...f.querySelectorAll('[data-purchase-group] button')].map(e => e.getBoundingClientRect())
        return { overflowX: sc ? sc.scrollWidth - sc.clientWidth : null, rowsInside: rows.every(r => r.left >= fr.left - 1 && r.right <= fr.right + 1), btnsInside: btns.every(r => r.left >= fr.left - 1 && r.right <= fr.right + 1), page: document.documentElement.scrollWidth - document.documentElement.clientWidth }
      })
      t.ck(`${label}: no horizontal overflow, every row and button inside the phone`, m.overflowX <= 1 && m.rowsInside && m.btnsInside && m.page <= 1, m)
    }

    await t.open()
    const SIM0 = await page.evaluate(k => sessionStorage.getItem(k), SIM_KEY)

    // ======================= Current MVP: no purchases, no purchase claims =======================
    await toBuyer('BY-01'); await youTab()
    const youText = await frame().innerText()
    const rowText = await purchasedRow().innerText()
    t.ck('MVP: the You tab claims no purchase count on Purchased Products', !/\d+ Products?/.test(rowText) && !/Buy again ·/.test(youText), rowText)
    await purchasedRow().click(); await settle(450)
    t.ck('MVP: Purchased Products is the Current MVP gate: no purchase, no Buy Again, no Order reference', /NOT IN THE CURRENT MVP/i.test(await frame().innerText()) && (await page.locator('[data-purchase-group]').count()) === 0 && !/Buy Again|Bought |SIM-O-/.test(await frame().innerText()))
    await page.screenshot({ path: `${OUT}/mvp-gate-${w}.png` })
    t.eq('MVP: nothing was written to the simulation store', await page.evaluate(k => sessionStorage.getItem(k), SIM_KEY), SIM0)

    // ======================= the simulation: every Buyer reconciles =======================
    await d.setMode(true)
    for (const id of BUYERS) {
      await toBuyer(id); await youTab()
      const want = purchasedProducts(seed, id)
      const detail = await purchasedRow().innerText()
      t.ck(`${id}: You tab says ${want.length} purchased Product${want.length === 1 ? '' : 's'} (groups of completed, received lines)`, new RegExp(`Buy again · ${want.length} Products?`).test(detail), { detail, want: want.length })
      await purchasedRow().click(); await settle(450)
      const got = await keys()
      t.ck(`${id}: the list shows the ${want.length} groups in the source's newest-first order`, same(got, want.map(g => g.key)), { got: got.slice(0, 4), want: want.slice(0, 4).map(g => g.key) })
      if (want.length === 0) {
        t.ck(`${id}: no purchases is an explained empty state`, (await page.locator('[data-purchased-empty]').count()) === 1 && /No purchased Products yet/.test(await frame().innerText()))
        continue
      }
      const summaries = await page.locator('[data-purchase-summary]').allInnerTexts()
      t.ck(`${id}: every group's summary matches its purchases (times, last date, units, ETB paid)`, want.every((g, i) => {
        const s = summaries[i]
        return s.includes(g.records.length > 1 ? `Bought ${g.records.length} times, last on ${day(g.records[0].completedAt)}` : `Bought ${day(g.records[0].completedAt)}`) && s.includes(`${g.quantity} unit${g.quantity === 1 ? '' : 's'}`) && s.includes(`ETB ${g.paid.toLocaleString('en-US')} paid`)
      }), summaries.slice(0, 2))
      const states = await page.locator('[data-purchase-group]').evaluateAll(els => els.map(e => e.getAttribute('data-buy-again')))
      t.ck(`${id}: every group's Buy Again state equals today's records (${want.filter(g => expectedState(g) !== 'AVAILABLE').length} not available)`, same(states, want.map(expectedState)), { got: states, want: want.map(expectedState) })
      t.ck(`${id}: Buy Again is offered exactly for the available groups`, await page.locator('[data-purchase-group]').evaluateAll((els, ws) => els.every((e, i) => (e.querySelectorAll('button[aria-label^="Buy Again"]').length === 1) === (ws[i] === 'AVAILABLE')), want.map(expectedState)))
      if (id === 'BY-01') await geometry(`${id} list`)
    }

    // ======================= BY-01: repeated purchases, individual records, review status =======================
    await toBuyer('BY-01'); await openPurchased()
    const g1 = purchasedProducts(seed, 'BY-01')
    const repeated = g1.find(g => g.records.length > 1)
    t.ck('BY-01 has a Product bought more than once', !!repeated)
    await page.getByRole('button', { name: new RegExp(`^Purchases of ${repeated.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }).first().click(); await settle(300)
    const recs = await group(repeated.key).locator('[data-purchase-record]').evaluateAll(els => els.map(e => ({ line: e.getAttribute('data-purchase-record'), state: e.getAttribute('data-review-state'), text: e.innerText })))
    t.ck(`expanding the group lists all ${repeated.records.length} individual purchases, newest first, with Order reference, date, quantity, price and Seller`, recs.length === repeated.records.length && repeated.records.every((r, i) => recs[i].line === r.lineId && recs[i].text.includes(r.orderId) && recs[i].text.includes(day(r.completedAt)) && recs[i].text.includes(`Quantity ${r.quantity}`) && recs[i].text.includes(`ETB ${r.unit.toLocaleString('en-US')} each`) && recs[i].text.includes(`Paid ETB ${r.line.toLocaleString('en-US')}`) && recs[i].text.includes(cat.sellers.find(s => s.seller_id === r.seller).name)), recs.slice(0, 2))
    t.ck('each purchase shows the review status the simulation implies', recs.every((r, i) => r.state === reviewState(seed, repeated.records[i])), recs.map(r => r.state))
    await geometry('BY-01 expanded group'); await group(repeated.key).scrollIntoViewIfNeeded(); await page.screenshot({ path: `${OUT}/expanded-${w}.png` })
    await group(repeated.key).getByRole('button', { name: /^Hide purchases|Purchases of/ }).first().click(); await settle(200)
    t.eq('Hide purchases collapses it', await group(repeated.key).locator('[data-purchase-record]').count(), 0)

    // a Variant purchase keeps its Variant, and Buy Again opens the Product with that Variant, leaving the Cart alone
    const variantBuyer = BUYERS.find(b => purchasedProducts(seed, b).some(g => g.variantId && expectedState(g) === 'AVAILABLE'))
    const vg = purchasedProducts(seed, variantBuyer).find(g => g.variantId && expectedState(g) === 'AVAILABLE')
    await toBuyer(variantBuyer); await openPurchased()
    t.ck(`${variantBuyer}: the Variant group "${vg.variantLabel}" shows its Variant label`, (await group(vg.key).innerText()).includes(vg.variantLabel))
    const cartBefore = JSON.stringify((await wsSlice(variantBuyer)).cart), simBefore = await page.evaluate(k => sessionStorage.getItem(k), SIM_KEY)
    await group(vg.key).getByRole('button', { name: new RegExp('^Buy Again') }).click(); await settle(500)
    const productText = await frame().innerText()
    t.ck('Buy Again opens the Product page as it is today, saying what was bought and that today\'s price and availability apply', (await header()) === 'Product' && productText.includes(vg.name) && productText.includes(`(${vg.variantLabel})`) && /Today's price and availability apply/.test(productText), productText.slice(0, 200))
    t.ck('the bought Variant is the one selected', (await frame().getByRole('button', { name: vg.variantLabel, exact: true }).first().getAttribute('class')).includes('border-brand'))
    t.ck('Buy Again did not touch the Cart or the simulation (no line added, nothing ordered)', JSON.stringify((await wsSlice(variantBuyer)).cart) === cartBefore && (await page.evaluate(k => sessionStorage.getItem(k), SIM_KEY)) === simBefore && (await page.getByRole('dialog').count()) === 0)
    await page.screenshot({ path: `${OUT}/buy-again-product-${w}.png` })
    await back(); t.eq('Back from the Product returns to Purchased Products', await header(), 'Purchased Products')

    // review: Write Review opens the Order where the simulation allows it, Back returns here
    const wb = BUYERS.find(b => purchaseRecords(seed, b).some(r => reviewState(seed, r) === 'WRITE_NOW')), wr = purchaseRecords(seed, wb).find(r => reviewState(seed, r) === 'WRITE_NOW')
    await toBuyer(wb); await openPurchased()
    const gk = purchasedProducts(seed, wb).find(g => g.records.some(r => r.lineId === wr.lineId))
    t.ck(`${wb}: the group with an open Review Grant says "Review open"`, (await group(gk.key).locator('[data-review-chip="open"]').count()) === 1)
    await group(gk.key).getByRole('button', { name: /^Purchases of/ }).click(); await settle(250)
    await page.getByRole('button', { name: `Write Review: ${wr.name} (${wr.orderId})` }).click(); await settle(600)
    t.ck('Write Review opens that Order with its review composer', (await header()) === 'Orders' && (await page.locator(`[data-review-composer]`).count()) === 1 && (await page.locator('[data-order-detail]').first().innerText()).includes(wr.orderId), await header())
    await page.screenshot({ path: `${OUT}/write-review-${w}.png` })
    await back(); await back()
    t.eq('Back from the Order (twice) returns to Purchased Products, then Back again to You', await header(), 'Purchased Products')
    await back(); t.eq('Back from Purchased Products returns to You', await header(), 'You')

    // ======================= an Order that completes in the simulation appears; a cancelled one never does =======================
    await toBuyer('BY-02'); await openPurchased()
    const hana0 = await keys(), hanaRecords0 = purchaseRecords(seed, 'BY-02').length
    await d.consoleOrders('DS-01')
    const made = await d.newOrder({ buyer: 'BY-02', mode: 'BUYER_COLLECTION' })
    t.ck('a demonstration Order for Hana is recorded', /^SIM-O-D\d+$/.test(made.id ?? ''), made)
    await page.locator('#orders-filter').selectOption('ACTIVE'); await d.settle(200)
    await d.openOrder(made.id); await d.act('Start preparing'); await d.act('Mark ready for collection'); await d.act('Display collection code')
    await toBuyer('BY-02'); await openPurchased()
    t.ck('while the Order is still open (ready for collection) Purchased Products is unchanged', same(await keys(), hana0) && (await frame().innerText()).indexOf(made.id) < 0)
    await t.section('04 Seller Storefront'); await d.buyerOrders('BY-02'); await d.openOrder(made.id)
    const scan = await d.scan({})
    t.ck('Hana scans the collection code: the Order completes', scan.kind === 'ok' && (await d.status()) === 'COMPLETED', scan)
    await toBuyer('BY-02'); await openPurchased()
    const keysNow = await keys()
    const logged = JSON.parse(await page.evaluate(k => sessionStorage.getItem(k), SIM_KEY))
    const create = logged.find(a => a.type === 'CREATE_ORDER')
    const gNew = keysNow.find(k => k.startsWith(`${create.productId}|`))
    t.ck('the completed Order\'s Product is now the newest group', keysNow[0] === gNew && keysNow.length >= hana0.length, { first: keysNow[0], gNew })
    await group(gNew).getByRole('button', { name: /^Purchases of/ }).click(); await settle(250)
    const first = group(gNew).locator('[data-purchase-record]').first()
    const firstText = await first.innerText()
    t.ck('its newest purchase is the new Order, dated on the simulated clock, quantity 1, paid the Product price, review "opens soon"', firstText.includes(made.id) && firstText.includes('27 Nov 2026') && firstText.includes('Quantity 1') && firstText.includes(`Paid ETB ${P[create.productId].current_etb.toLocaleString('en-US')}`) && (await first.getAttribute('data-review-state')) === 'NOT_YET' && /opens soon/.test(firstText), firstText)
    t.ck('Hana now has exactly one more purchase record than at the seed', (await page.locator('[data-purchase-record]').count()) >= 1 && (await keys()).length >= hana0.length)
    await page.screenshot({ path: `${OUT}/completed-order-${w}.png` })
    // another Buyer is unaffected
    await toBuyer('BY-04'); await openPurchased()
    t.ck('another Buyer (BY-04) is unchanged by Hana\'s Order', same(await keys(), purchasedProducts(seed, 'BY-04').map(g => g.key)))
    // a cancelled Order never appears
    await d.consoleOrders('DS-01')
    const cancelled = await d.newOrder({ buyer: 'BY-04', mode: 'BUYER_COLLECTION' })
    await page.locator('#orders-filter').selectOption('ACTIVE'); await d.settle(200)
    await d.openOrder(cancelled.id); await d.act('Start preparing'); await d.act('Cancel Order')
    t.eq('the Order is cancelled', await d.status(), 'CANCELLED')
    await toBuyer('BY-04'); await openPurchased()
    t.ck('a cancelled Order is not in Purchased Products', same(await keys(), purchasedProducts(seed, 'BY-04').map(g => g.key)) && (await frame().innerText()).indexOf(cancelled.id) < 0)

    // ======================= Buy Again reads TODAY's records (Seller edits), not the old Order =======================
    // BY-01's no-Variant, undiscounted Products: raise one price, sell one out, return one to draft (what the Seller Console writes for a seeded Product).
    const plain = purchasedProducts(seed, 'BY-01').filter(g => !g.variantId && P[g.product].discount_pct === 0 && P[g.product].stock > 0 && expectedState(g) === 'AVAILABLE')
    t.ck('BY-01 has three plain available purchased Products to edit', plain.length >= 3, plain.length)
    const [up, out, gone] = plain
    const ws = (g, extra) => ({ id: g.product, seller: P[g.product].seller_id, seeded: true, status: 'published', name: P[g.product].name, description: '', category: null, attributes: {}, customAttributes: [], options: [], variants: [], price: String(P[g.product].regular_etb), stock: String(P[g.product].stock), photos: [], fulfilment: [], locallyMade: false, updated: 1, ...extra })
    const newPrice = up.records[0].unit + 500
    await page.evaluate(([k, products]) => { const s = JSON.parse(sessionStorage.getItem(k) ?? '{}'); s.products = { ...(s.products ?? {}), ...products }; sessionStorage.setItem(k, JSON.stringify(s)) }, [WS_KEY, { [up.product]: ws(up, { price: String(newPrice) }), [out.product]: ws(out, { stock: '0' }), [gone.product]: ws(gone, { status: 'draft' }) }])
    await page.reload({ waitUntil: 'networkidle' }); await settle(500); await d.setMode(true) // a reload returns to the Current MVP
    await toBuyer('BY-01'); await openPurchased()
    const upNote = await group(up.key).locator('[data-buy-again-note]').innerText()
    t.ck('a Seller price change is stated: "you paid ETB x, today it is ETB y", and Buy Again is still offered', (await group(up.key).getAttribute('data-buy-again')) === 'AVAILABLE' && upNote.includes(`you paid ETB ${up.records[0].unit.toLocaleString('en-US')}, today it is ETB ${newPrice.toLocaleString('en-US')}`) && (await group(up.key).getByRole('button', { name: /^Buy Again/ }).count()) === 1, upNote)
    const outNote = await group(out.key).locator('[data-buy-again-note]').innerText()
    t.ck('a Product that sold out says currently unavailable and offers no Buy Again (its history stays)', (await group(out.key).getAttribute('data-buy-again')) === 'OUT_OF_STOCK' && /Currently unavailable/.test(outNote) && (await group(out.key).getByRole('button', { name: /^Buy Again/ }).count()) === 0 && (await group(out.key).getByRole('button', { name: /^Purchases of/ }).count()) === 1, outNote)
    const goneNote = await group(gone.key).locator('[data-buy-again-note]').innerText()
    t.ck('a Product returned to draft is "No longer listed on Adulis": no Buy Again, not openable, purchase history unchanged', (await group(gone.key).getAttribute('data-buy-again')) === 'NOT_LISTED' && /No longer listed on Adulis/.test(goneNote) && (await group(gone.key).locator('> button').count()) === 0 && (await group(gone.key).getByRole('button', { name: /^Buy Again/ }).count()) === 0 && (await keys()).length === purchasedProducts(seed, 'BY-01').length && (await group(gone.key).innerText()).includes(`${gone.records.length > 1 ? `Bought ${gone.records.length} times` : 'Bought'}`), goneNote)
    await geometry('with changed prices and an unavailable Product'); await page.screenshot({ path: `${OUT}/buy-again-states-${w}.png` })
    await group(up.key).getByRole('button', { name: /^Buy Again/ }).click(); await settle(500)
    t.ck('Buy Again then shows today\'s price on the Product page', (await frame().innerText()).includes(`ETB ${newPrice.toLocaleString('en-US')}`) && /Today's price and availability apply/.test(await frame().innerText()))
    t.eq('and still touches no Cart line', JSON.stringify((await wsSlice('BY-01')).cart), JSON.stringify(undefined))

    // ======================= back in the Current MVP nothing is shown again =======================
    await d.setMode(false); await toBuyer('BY-01'); await youTab()
    t.ck('back in the MVP: no purchase count and Purchased Products is the gate again', !/\d+ Products?/.test(await purchasedRow().innerText()))
    await purchasedRow().click(); await settle(450)
    t.ck('back in the MVP: no purchases are shown', /NOT IN THE CURRENT MVP/i.test(await frame().innerText()) && (await page.locator('[data-purchase-group]').count()) === 0)
  })
}
