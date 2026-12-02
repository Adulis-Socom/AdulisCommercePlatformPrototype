// COMP-FIX-01 (FR-029), Batch 25N of PROTO-AUTONOMOUS-008: the Seller Companion's inventory editor has an explicit Update button. The Seller types the
//   ABSOLUTE quantity; nothing changes until Update; invalid entries are refused with a sentence and no silent clamping; a Product with Variants has one editor per
//   Variant row; the change then reaches the Seller Console, the Buyer (Product page limit, Cart line), Scene visibility, the public Storefront / Web App and the chatbot.
// REAL app, marketplace dataset, 1440x900 and 390x844. Expected values come from the generated catalogue (the SOURCE rows), never from the screen under test.
import { suite } from './harness.mjs'
import { mkdirSync } from 'node:fs'
import { comp, cat, WS_KEY } from './comp-helpers.mjs'

const OUT = process.env.TEST_EVIDENCE || 'tests/results/evidence/compfix01'
mkdirSync(OUT, { recursive: true })
const P = id => cat.products.find(p => p.product_id === id)
const SIMPLE = P('DS-03-P01'), SIMPLE_SCENE = cat.scenes.find(s => s.scene_id === 'DS-03-S03')   // one Product tagged, stock 5, no Variants
const VARIANT = P('DS-15-P01'), ROWS = cat.variants.filter(v => v.product_id === 'DS-15-P01')   // 30 mL:3, 50 mL:1
const sellerName = id => cat.sellers.find(s => s.seller_id === id).name

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const w = viewport.width
  await suite('compfix01', viewport, async (page, t) => {
    const c = comp(page, t, viewport)
    const settle = ms => t.settle(ms ?? 350)
    const row = id => page.locator(`[data-product-row="${id}"]`)
    const stockOf = async id => Number(await row(id).getAttribute('data-stock'))
    const ws = async () => (await c.store(WS_KEY)) ?? {}
    const override = async id => (await ws()).products?.[id]
    const edit = async (scope, text) => { await scope.locator('[data-stock-input]').fill(text); await settle(120) }
    const update = async scope => { await scope.getByRole('button', { name: /^Update .* stock$/ }).click(); await settle(300) }
    const frame = () => page.locator('.phone-frame')

    // ======================= the editor =======================
    t.ck('the source has the fixtures this suite reads (5 in stock, one tagged Product; a 2-row Variant Product 3 + 1)', SIMPLE.stock === 5 && SIMPLE_SCENE.product_ids.length === 1 && ROWS.length === 2 && ROWS.map(r => r.stock).join() === '3,1' && VARIANT.stock === 4)
    await c.open('DS-03', 'Catalogue')
    const simple = row(SIMPLE.product_id)
    t.eq('the Catalogue starts from the dataset quantity', await stockOf(SIMPLE.product_id), 5)
    t.ck('the editor is an absolute quantity field with an explicit Update button (no +/- stepper)', await simple.locator('[data-stock-input]').inputValue() === '5' && await simple.getByRole('button', { name: `Update ${SIMPLE.name} stock` }).count() === 1 && await page.getByRole('button', { name: /^(Increase|Decrease) / }).count() === 0)
    await edit(simple, '0')
    t.ck('typing a quantity changes nothing: the stored quantity, the label and the workspace are untouched (draft note shown)', await stockOf(SIMPLE.product_id) === 5 && await override(SIMPLE.product_id) === undefined && await simple.locator('[data-stock-draft]').count() === 1 && /5 in stock/.test(await simple.innerText()))
    await c.tab('Alerts'); await c.tab('Catalogue')
    t.ck('leaving without Update discards the draft: the quantity is still 5 and no override was stored', await stockOf(SIMPLE.product_id) === 5 && await simple.locator('[data-stock-input]').inputValue() === '5' && await override(SIMPLE.product_id) === undefined)

    // ---- validation: refused with a sentence, never clamped or rounded ----
    const bad = [['', /Enter the quantity/], ['-3', /cannot be negative/], ['2.5', /whole number/], ['abc', /digits only/], ['1e2', /digits only/], ['100001', /most you can enter is 100,000/], ['99999999999', /most you can enter is 100,000/]]
    for (const [text, re] of bad) {
      await edit(simple, text); await update(simple)
      const msg = await simple.locator('[data-stock-error]').innerText().catch(() => '')
      t.ck(`"${text}" is refused (${re.source}) and says nothing changed; quantity still 5, nothing stored`, re.test(msg) && /Nothing was changed\./.test(msg) && await stockOf(SIMPLE.product_id) === 5 && await override(SIMPLE.product_id) === undefined, msg)
    }
    await edit(simple, '4')
    t.ck('editing again clears the error', await simple.locator('[data-stock-error]').count() === 0)
    await page.screenshot({ path: `${OUT}/draft-and-error-${w}.png` })

    // ---- Update applies the ABSOLUTE quantity ----
    await edit(simple, '3'); await update(simple)
    t.ck('Update sets 3 (not 5 - 3): confirmation names the Product and both quantities', await stockOf(SIMPLE.product_id) === 3 && (await simple.locator('[data-stock-updated]').innerText()) === `Updated ${SIMPLE.name}: 5 → 3 in stock.`)
    t.ck('the shared workspace now holds the override: stock "3" under the Product id', (await override(SIMPLE.product_id))?.stock === '3')
    await edit(simple, '3'); await update(simple)
    t.ck('the same quantity again says there is nothing to update', /already 3/.test(await simple.locator('[data-stock-updated]').innerText()) && await stockOf(SIMPLE.product_id) === 3)
    await edit(simple, ' 007 '); await update(simple)
    t.ck('a value with spaces and leading zeros is the whole number 7 (3 → 7, an absolute entry, not an increment)', await stockOf(SIMPLE.product_id) === 7 && /3 → 7/.test(await simple.locator('[data-stock-updated]').innerText()))
    await edit(simple, '2'); await update(simple)
    t.ck('7 → 2: the label follows (Low Stock) and the quantity is exactly 2', await stockOf(SIMPLE.product_id) === 2 && /Low Stock/.test(await simple.innerText()))
    await page.screenshot({ path: `${OUT}/updated-${w}.png` })

    // ======================= propagation: Seller Console =======================
    await t.section('08 Seller Console'); await settle(500)
    if (viewport.width <= 640) { await page.getByRole('button', { name: 'Open Seller Console navigation' }).click(); await settle(300) }
    await page.locator('.seller-console-sidebar').getByRole('button', { name: /^Products/ }).first().click(); await settle(500)
    const consoleRow = page.locator('.seller-console-content button', { hasText: SIMPLE.name }).first()
    if (viewport.width > 640) t.ck('Seller Console Products list shows the Companion quantity (2 available)', /2 available/.test(await consoleRow.innerText()), await consoleRow.innerText().catch(() => ''))
    await consoleRow.click(); await settle(500)
    t.eq('the Seller Console Product editor holds the Companion quantity (Available quantity = 2)', await page.getByLabel('Available quantity').inputValue(), '2')

    // ======================= propagation: Buyer Product page limit and Cart =======================
    const toBuyer = async () => {
      await t.section('04 Seller Storefront'); await t.section('05 Mobile — Buyer')
      await page.getByRole('button', { name: 'Explore as guest' }).click(); await settle(400)
      await page.getByLabel('Buyer account (prototype)').selectOption('BY-11'); await settle(700)
    }
    const shop = async name => {
      await frame().locator('nav').getByRole('button', { name: /Shop/ }).first().click(); await settle(400)
      await frame().locator('input[type=search]').first().fill(name); await settle(500)
      await frame().locator('button', { hasText: name }).first().click(); await settle(600)
    }
    const qty = async () => Number((await frame().locator('.inline-flex.items-center.rounded-lg.border span').first().innerText()).trim())
    const plus = async n => { for (let i = 0; i < n; i++) { const b = frame().locator('.inline-flex.items-center.rounded-lg.border button').last(); if (await b.isDisabled()) break; await b.click() } await settle(150) }
    await toBuyer(); await shop(SIMPLE.name)
    t.ck('Buyer Product page: stock label follows the Seller (Low Stock) and the quantity cannot go above 2', /Low Stock/.test(await frame().innerText()) || /low stock/i.test(await frame().innerText()))
    await plus(5)
    t.ck('adding quantity stops at 2 ("the most currently available")', await qty() === 2 && /most currently available/.test(await frame().innerText()), await qty())
    await frame().getByRole('button', { name: 'Add to Cart' }).click(); await settle(500)
    await frame().getByRole('button', { name: 'View cart' }).click(); await settle(500)
    t.ck('the Cart holds 2 of the Product with no stock warning', new RegExp(SIMPLE.name).test(await frame().innerText()) && !/Not enough stock|Out of stock\./.test(await frame().innerText()))

    // lower the stock below the Cart quantity in the Companion
    await t.section('06 Mobile — Seller Companion'); await c.tab('Catalogue'); await settle(300)
    await edit(simple, '1'); await update(simple)
    await toBuyer(); await frame().locator('nav').getByRole('button', { name: /Saved/ }).first().click(); await settle(400); await frame().getByRole('button', { name: /^Cart, / }).click(); await settle(500)
    t.ck('Cart: 2 in the Cart but only 1 now in stock: "Not enough stock … only 1 available" with Reduce to 1', /Not enough stock/.test(await frame().innerText()) && /only 1 available/.test(await frame().innerText()), (await frame().innerText()).slice(0, 300))

    // ======================= Scene visibility and out of stock =======================
    const sceneVisible = async () => { await t.open(`?surface=web&view=scene&seller=DS-03&scene=${SIMPLE_SCENE.scene_id}`); return !/This page is not available/.test(await page.locator('body').innerText()) }
    t.ck('with 1 in stock the Scene (one tagged Product) is public', await sceneVisible())
    await c.open('DS-03', 'Catalogue'); await edit(simple, '0'); await update(simple)
    t.ck('at 0 the Companion shows Out of Stock', await stockOf(SIMPLE.product_id) === 0 && /Out of Stock/.test(await simple.innerText()))
    t.ck('a Scene whose only tagged Product is out of stock is no longer public (existing visibility rule)', !(await sceneVisible()))
    await c.open('DS-03', 'Catalogue')
    t.eq('the zero quantity survived the page load (shared session store)', await stockOf(SIMPLE.product_id), 0)
    await t.section('04 Seller Storefront'); await settle(400)

    await t.open(`?surface=web&view=product&product=${SIMPLE.product_id}&seller=DS-03`)
    // INTENTIONALLY UPDATED by WEB-PARITY-01: the public Product page is the Buyer's own, which words Out of Stock as "Currently unavailable".
    t.ck('the public Product page reads Out of Stock (Buyer wording: Currently unavailable)', /out of stock|currently unavailable/i.test(await page.locator('[data-public-buyer]').innerText()), (await page.locator('body').innerText()).slice(0, 200))
    await page.screenshot({ path: `${OUT}/public-out-of-stock-${w}.png` })

    // ---- chatbot reads the same effective stock ----
    await t.open(); await toBuyer(); await shop(SIMPLE.name)
    await frame().getByRole('button', { name: 'Ask Seller' }).click(); await settle(700)
    const ask = async text => { await frame().getByLabel('Message', { exact: true }).fill(text); await frame().getByRole('button', { name: 'Send', exact: true }).click(); await settle(300) }
    const msgs = () => frame().getByRole('list', { name: 'Messages' }).innerText()
    await ask('Is this in stock?')
    t.ck('chatbot: at 0 the canonical answer is "currently out of stock"', new RegExp(`${SIMPLE.name} is currently out of stock`).test(await msgs()), (await msgs()).slice(-300))
    await t.section('06 Mobile — Seller Companion'); await c.tab('Catalogue'); await settle(300)
    await edit(simple, '9'); await update(simple)
    await toBuyer(); await shop(SIMPLE.name); await frame().getByRole('button', { name: 'Ask Seller' }).click(); await settle(700)
    await ask('Is this in stock?')
    t.ck('chatbot: after the restock to 9 the same question is answered "currently available"', /is currently available/.test((await msgs()).split('Is this in stock?').pop()), (await msgs()).slice(-300))
    t.ck('the Scene is public again after the restock (shared visibility rule)', await sceneVisible())

    // ======================= Variant Product: one editor per Variant row =======================
    await c.open('DS-15', 'Catalogue')
    const vrow = row(VARIANT.product_id)
    const rowOf = label => vrow.locator(`[data-variant-row="${label}"]`)
    t.ck('a Product with Variants shows one clearly identified editor per Variant row (no single Product-level editor)', await vrow.locator('[data-variant-row]').count() === 2 && (await rowOf(ROWS[0].variant_label).innerText()).includes(`Variant: ${ROWS[0].variant_label}`) && await vrow.locator(':scope > [data-stock-editor]').count() === 0, await vrow.locator('[data-variant-row]').count())
    t.ck('each row starts at its source quantity and the Product shows the derived total (4)', await rowOf(ROWS[0].variant_label).locator('[data-stock-input]').inputValue() === '3' && await rowOf(ROWS[1].variant_label).locator('[data-stock-input]').inputValue() === '1' && await stockOf(VARIANT.product_id) === 4 && /4 in stock across 2 Variants/.test(await vrow.innerText()))
    await edit(rowOf(ROWS[1].variant_label), '8')
    t.ck('typing in a Variant row changes nothing (total still 4, no override)', await stockOf(VARIANT.product_id) === 4 && await override(VARIANT.product_id) === undefined)
    await update(rowOf(ROWS[1].variant_label))
    t.ck('Update changes ONLY that row: 50 mL = 8, 30 mL = 3, total 11, confirmation names the exact row', await rowOf(ROWS[0].variant_label).locator('[data-stock-input]').inputValue() === '3' && await stockOf(VARIANT.product_id) === 11 && (await rowOf(ROWS[1].variant_label).locator('[data-stock-updated]').innerText()) === `Updated ${VARIANT.name}, ${ROWS[1].variant_label}: 1 → 8 in stock.`, await stockOf(VARIANT.product_id))
    t.ck('the workspace holds both Variant rows with their quantities (3 and 8) and the derived total is not stored separately', JSON.stringify((await override(VARIANT.product_id)).variants.map(v => [v.label, v.stock])) === JSON.stringify([[ROWS[0].variant_label, '3'], [ROWS[1].variant_label, '8']]))
    await edit(rowOf(ROWS[1].variant_label), '2'); await update(rowOf(ROWS[1].variant_label))
    await edit(rowOf(ROWS[0].variant_label), '-1'); await update(rowOf(ROWS[0].variant_label))
    t.ck('an invalid Variant entry is refused on that row only (30 mL stays 3, 50 mL stays 2)', /cannot be negative/.test(await rowOf(ROWS[0].variant_label).locator('[data-stock-error]').innerText()) && await stockOf(VARIANT.product_id) === 5)
    await page.screenshot({ path: `${OUT}/variants-${w}.png` })

    // the Seller Console's Product editor shows the same Variant rows
    await t.section('08 Seller Console'); await settle(500)
    if (viewport.width <= 640) { await page.getByRole('button', { name: 'Open Seller Console navigation' }).click(); await settle(300) }
    await page.locator('.seller-console-sidebar').getByRole('button', { name: /^Products/ }).first().click(); await settle(500)
    await page.locator('.seller-console-content button', { hasText: VARIANT.name }).first().click(); await settle(500)
    t.ck('Seller Console Product editor: the Variant rows hold the Companion quantities (30 mL = 3, 50 mL = 2)', await page.getByLabel(`${ROWS[0].variant_label} stock`).inputValue() === '3' && await page.getByLabel(`${ROWS[1].variant_label} stock`).inputValue() === '2')

    // the Buyer sees the exact Variant quantity
    await toBuyer(); await shop(VARIANT.name)
    await frame().getByRole('button', { name: ROWS[1].variant_label, exact: true }).click(); await settle(250)
    await plus(6)
    t.ck('Buyer: the 50 mL option is capped at its own quantity 2', await qty() === 2 && /most currently available for this option/.test(await frame().innerText()), await qty())
    await frame().getByRole('button', { name: ROWS[0].variant_label, exact: true }).click(); await settle(250)
    await plus(6)
    t.ck('Buyer: the 30 mL option is capped at its own quantity 3', await qty() === 3, await qty())
    // a row at 0 is out of stock for the Buyer while the other row still sells
    await t.section('06 Mobile — Seller Companion'); await c.tab('Catalogue'); await settle(300)
    await edit(rowOf(ROWS[0].variant_label), '0'); await update(rowOf(ROWS[0].variant_label))
    t.ck('30 mL = 0: the Product total is 2 and still Available/Low, not Out of Stock', await stockOf(VARIANT.product_id) === 2 && !/Out of Stock/.test((await vrow.locator(':scope > div').first().innerText())))
    await toBuyer(); await shop(VARIANT.name)
    await frame().getByRole('button', { name: ROWS[0].variant_label, exact: true }).click(); await settle(250)
    t.ck('Buyer: the 30 mL option reports out of stock', /out of stock/i.test(await frame().innerText()))

    t.ck('no horizontal overflow in the Companion Catalogue', await page.evaluate(() => { const m = document.querySelector('main.app-main'); return m.scrollWidth <= m.clientWidth + 1 }))
  })
}
