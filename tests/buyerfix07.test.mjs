// BUYER-FIX-07 (FR-026), Batch 25M of PROTO-AUTONOMOUS-008: Saved Product and Scene card layouts.
//   Root cause (reproduced on the committed code with Yonas's laptops and Maya's Wardrobe ideas): ProductCard and PostTile are `button`s, a button shrinks to its
//   content unless told to fill, so inside a grid cell the tile collapsed to 110 px (Products) or 35-44 px (Scenes) of a 175 px cell, and the inline Remove button
//   sat beside the tile, over the Scene initials. Fix: cards fill their cell (block w-full min-w-0), tiles are 4:5, Remove is a block as wide as the tile.
// REAL app, marketplace dataset, 1440x900 and 390x844. Measured geometry: equal cell widths, no collapse, no overflow, controls as wide as tiles, 4:5 ratio,
// badge inside its tile, names not overflowing, object-fit cover on real photographs. Collections of 1, 2 and many items, unavailable items, placeholders, All/Products/Scenes.
import { suite } from './harness.mjs'
import { mkdirSync } from 'node:fs'
import { cat, WS_KEY } from './sim-helpers.mjs'

const OUT = process.env.TEST_EVIDENCE || 'tests/results/evidence/buyerfix07'
mkdirSync(OUT, { recursive: true })
const img = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC' // a 10x10 (square) photograph
const near = (a, b, tol = 1.5) => Math.abs(a - b) <= tol
const longest = [...cat.products].filter(p => p.publication === 'PUBLISHED').sort((a, b) => b.name.length - a.name.length).slice(0, 3).map(p => `product:${p.product_id}`)
const okProducts = cat.products.filter(p => p.publication === 'PUBLISHED' && p.stock > 0 && cat.sellers.find(s => s.seller_id === p.seller_id).lifecycle === 'ACTIVE').map(p => `product:${p.product_id}`)
const okScenes = cat.scenes.filter(s => s.publication === 'PUBLISHED' && s.visibility === 'PUBLIC').map(s => `post:${s.scene_id}`)
const soldOut = cat.products.find(p => p.publication === 'PUBLISHED' && p.stock === 0)
const COLLECTIONS = [
  { id: 'BY-01-COL-01', name: 'Saved', isDefault: true, items: ['product:DS-01-P01', 'product:DS-01-P02', 'product:DS-01-P03', 'post:DS-01-S01'] },
  { id: 'BY-01-COL-02', name: 'Wardrobe ideas', isDefault: false, items: ['post:DS-01-S01', 'post:DS-01-S02'] }, // Maya's seeded Collection (the founder's screenshot)
  { id: 'T-ONE', name: 'One item', isDefault: false, items: ['product:DS-01-P01'] },
  { id: 'T-TWO', name: 'Two items', isDefault: false, items: ['product:DS-01-P02', 'post:DS-01-S01'] },
  { id: 'T-MANY', name: 'Many items', isDefault: false, items: [...okProducts.slice(0, 11), ...okScenes.slice(0, 9)] },
  { id: 'T-GONE', name: 'Gone items', isDefault: false, items: ['product:DS-01-P02', 'product:DS-99-P99', `product:${soldOut.product_id}`, 'post:DS-01-S02', 'post:NOPE-S99'] },
  { id: 'T-LONG', name: 'Long names', isDefault: false, items: longest },
]
const ws = (id, seller, name, extra) => ({ id, seller, seeded: true, status: 'published', name, description: '', category: null, attributes: {}, customAttributes: [], options: [], variants: [], price: '1960', stock: '8', photos: [], fulfilment: [], locallyMade: false, updated: 1, ...extra })

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const w = viewport.width
  await suite('buyerfix07', viewport, async (page, t) => {
    const settle = ms => t.settle(ms ?? 350)
    const frame = () => page.locator('.phone-frame')
    const toBuyer = async id => {
      await t.section('04 Seller Storefront'); await t.section('05 Mobile — Buyer'); await page.getByRole('button', { name: 'Explore as guest' }).click(); await settle(400)
      await page.getByLabel('Buyer account (prototype)').selectOption(id); await settle(700)
    }
    const savedTab = async () => { await frame().getByRole('button', { name: 'Saved', exact: true }).last().click(); await settle(400) }
    const openCollection = async name => { await savedTab(); await frame().locator('button').filter({ has: page.locator('span.font-semibold', { hasText: new RegExp(`^${name}$`) }) }).first().click(); await settle(500) }
    const back = async () => { await frame().getByRole('button', { name: 'Back', exact: true }).first().click(); await settle(350) }
    const show = async label => { await frame().getByRole('button', { name: new RegExp(`^${label} \\d+`) }).click(); await settle(250) }

    // Everything a card grid shows, measured in the browser.
    const measure = () => page.evaluate(() => {
      const f = document.querySelector('.phone-frame'), fr = f.getBoundingClientRect(), sc = f.querySelector('.overflow-y-auto')
      const grids = [...f.querySelectorAll('[data-card-grid]')].map(g => {
        const gr = g.getBoundingClientRect(), cols = getComputedStyle(g).gridTemplateColumns.split(' ').length
        const cells = [...g.children].map(c => {
          const r = c.getBoundingClientRect(), card = c.matches('[data-card]') ? c : c.querySelector('[data-card]'), kind = card?.getAttribute('data-card') ?? 'unknown'
          const cr = card?.getBoundingClientRect(), tile = card?.querySelector('img,[role=img]'), tr = tile?.getBoundingClientRect()
          const rm = c.querySelector('[data-card-remove]'), rr = rm?.getBoundingClientRect(), badge = card?.querySelector('span.absolute'), br = badge?.getBoundingClientRect(), name = card?.querySelector('span.break-words')
          return {
            kind, w: r.width, x: r.x, h: r.height, cardW: cr?.width, tileW: tr?.width, tileH: tr?.height, tileX: tr?.x, tileBottom: tr?.bottom, tileTag: tile?.tagName, fit: tile && getComputedStyle(tile).objectFit,
            rmW: rr?.width, rmX: rr?.x, rmY: rr?.y, badgeInside: br && tr ? br.left >= tr.left - 1 && br.right <= tr.right + 1 && br.top >= tr.top - 1 && br.bottom <= tr.bottom + 1 : null,
            badgeClipped: badge ? badge.scrollWidth > badge.clientWidth + 1 : null, nameOverflow: name ? name.scrollWidth > name.clientWidth + 1 : null,
            inside: r.left >= fr.left - 1 && r.right <= fr.right + 1,
          }
        })
        return { kind: g.getAttribute('data-card-grid'), width: gr.width, cols, cells }
      })
      return { grids, scrollOverflow: sc ? sc.scrollWidth - sc.clientWidth : 0, pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }
    })
    // The assertions that make a layout correct, for one measurement.
    const check = (label, m, expect) => {
      const cells = m.grids.flatMap(g => g.cells)
      t.ck(`${label}: ${expect.cells} card cell${expect.cells === 1 ? '' : 's'} in ${m.grids.length} grid(s)`, cells.length === expect.cells && m.grids.length === expect.grids, { cells: cells.length, grids: m.grids.length })
      for (const g of m.grids) {
        const gap = g.cols === 2 ? (g.width - 2 * g.cells[0].w) : 0
        t.ck(`${label}: ${g.kind} cells are all one width (${Math.round(g.cells[0].w)} px of a ${Math.round(g.width)} px grid, ${g.cols} columns), none collapsed`, g.cols === 2 && g.cells.every(c => near(c.w, g.cells[0].w) && c.w > g.width / 2 - 12) && gap >= 0 && gap <= 16, g.cells.map(c => Math.round(c.w)))
      }
      const cards = cells.filter(c => c.kind === 'product' || c.kind === 'scene')
      t.ck(`${label}: every card, tile and Remove control is exactly as wide as its cell`, cards.every(c => near(c.cardW, c.w) && near(c.tileW, c.w) && near(c.rmW, c.w) && near(c.tileX, c.x) && near(c.rmX, c.x)), cards.map(c => [c.w, c.cardW, c.tileW, c.rmW].map(Math.round)))
      t.ck(`${label}: every tile is 4:5 (width:height ${'0.80'})`, cards.every(c => near(c.tileW / c.tileH, 0.8, 0.012)), cards.map(c => (c.tileW / c.tileH).toFixed(3)))
      t.ck(`${label}: Remove sits below its tile, never beside or over it`, cards.every(c => c.rmY >= c.tileBottom - 1), cards.map(c => [Math.round(c.rmY), Math.round(c.tileBottom)]))
      t.ck(`${label}: Scene badges stay inside their tile and are not clipped`, cards.filter(c => c.kind === 'scene').every(c => c.badgeInside && !c.badgeClipped))
      t.ck(`${label}: Product names do not overflow their card`, cards.filter(c => c.kind === 'product').every(c => c.nameOverflow === false))
      t.ck(`${label}: nothing overflows horizontally and every cell is inside the phone`, m.scrollOverflow <= 1 && m.pageOverflow <= 1 && cells.every(c => c.inside), { scroll: m.scrollOverflow, page: m.pageOverflow })
      return cards
    }

    await t.open()
    // ---- the session store: Maya's synthetic Collections and a photograph on DS-01-P01 (what the Seller Console writes for a seeded Product) ----
    await page.evaluate(([k, collections, product]) => {
      const s = JSON.parse(sessionStorage.getItem(k) ?? '{}')
      s.buyers = { ...(s.buyers ?? {}), 'marketplace|mvp|BY-01': { ...(s.buyers?.['marketplace|mvp|BY-01'] ?? {}), collections } }
      s.products = { ...(s.products ?? {}), [product.id]: product }
      sessionStorage.setItem(k, JSON.stringify(s))
    }, [WS_KEY, COLLECTIONS, ws('DS-01-P01', 'DS-01', cat.products.find(p => p.product_id === 'DS-01-P01').name, { photos: [img] })])
    await page.reload({ waitUntil: 'networkidle' }); await settle(400)

    // =============== the founder's two cases, as seeded: Yonas (Saved laptops) and Maya (Wardrobe ideas) ===============
    await toBuyer('BY-08'); await openCollection('Saved')
    let cards = check('Yonas, Saved (2 laptops), All', await measure(), { cells: 2, grids: 1 })
    t.ck('Yonas: the two cards are the laptops, as placeholders (no photograph exists yet)', cards.every(c => c.kind === 'product' && c.tileTag === 'DIV'), cards.map(c => c.tileTag))
    t.ck('Yonas: the names read in full', /Silver 14-inch laptop/.test(await frame().innerText()) && /Black 15-inch laptop/.test(await frame().innerText()))
    await page.screenshot({ path: `${OUT}/yonas-saved-${w}.png` })
    await show('Products'); check('Yonas, Saved, Products tab', await measure(), { cells: 2, grids: 1 })
    await show('Scenes'); t.ck('Yonas: the Scenes tab has no card grid and says so', (await measure()).grids.length === 0 && /No Scenes in this Collection/.test(await frame().innerText()))

    await toBuyer('BY-01'); await openCollection('Wardrobe ideas')
    cards = check('Maya, Wardrobe ideas (2 Scenes), All', await measure(), { cells: 2, grids: 1 })
    t.ck('Maya: both are Scene tiles with their tag-count badge', cards.every(c => c.kind === 'scene') && (await page.locator('[data-card="scene"]').allInnerTexts()).every(x => /\d+ products?/.test(x)))
    await page.screenshot({ path: `${OUT}/maya-wardrobe-${w}.png` })
    await show('Scenes'); check('Maya, Wardrobe ideas, Scenes tab', await measure(), { cells: 2, grids: 1 })
    await show('Products'); t.ck('Maya: the Products tab has no card grid', (await measure()).grids.length === 0 && /No Products in this Collection/.test(await frame().innerText()))
    await back()

    // =============== collections of 1, 2 and many items, unavailable items, long names, a real photograph ===============
    await openCollection('One item')
    cards = check('one item, All', await measure(), { cells: 1, grids: 1 })
    t.ck('one item: a single card is still exactly one cell wide, not stretched across the row', near(cards[0].w, (358 - 8) / 2, 2), cards[0].w)
    t.ck('one item: a real photograph fills the 4:5 tile with object-fit cover (not distorted) and has no placeholder text', cards[0].tileTag === 'IMG' && cards[0].fit === 'cover', cards[0])
    await page.screenshot({ path: `${OUT}/one-item-photo-${w}.png` })
    await back()
    await openCollection('Two items')
    cards = check('two items (one Product, one Scene), All', await measure(), { cells: 2, grids: 2 })
    t.ck('two items: a Products grid and a Scenes grid, each one cell wide', cards.map(c => c.kind).join() === 'product,scene' && near(cards[0].w, cards[1].w))
    await show('Products'); check('two items, Products tab', await measure(), { cells: 1, grids: 1 })
    await show('Scenes'); check('two items, Scenes tab', await measure(), { cells: 1, grids: 1 })
    await back()
    await openCollection('Many items')
    check('many items (11 Products, 9 Scenes), All', await measure(), { cells: 20, grids: 2 })
    await page.screenshot({ path: `${OUT}/many-all-${w}.png`, fullPage: false })
    await show('Products'); check('many items, Products tab (odd count: the last row is one cell)', await measure(), { cells: 11, grids: 1 })
    await show('Scenes'); check('many items, Scenes tab (odd count)', await measure(), { cells: 9, grids: 1 })
    // scrolled to the end the last (odd) card is still a normal cell
    await frame().locator('.overflow-y-auto').evaluate(e => { e.scrollTop = e.scrollHeight }); await settle(200)
    check('many items, Scenes tab scrolled to the end', await measure(), { cells: 9, grids: 1 })
    await back()
    await openCollection('Gone items')
    const gone = await measure()
    const goneCells = gone.grids.flatMap(g => g.cells)
    t.ck('unavailable items: 2 cards, the removed Product and the removed Scene as notices, plus the sold-out Product still a card', goneCells.filter(c => c.kind === 'unavailable').length === 2 && goneCells.filter(c => c.kind === 'product').length === 2 && goneCells.filter(c => c.kind === 'scene').length === 1, goneCells.map(c => c.kind))
    for (const g of gone.grids) t.ck(`unavailable items: the ${g.kind} grid keeps equal cell widths, none collapsed`, g.cells.every(c => near(c.w, g.cells[0].w) && c.w > g.width / 2 - 12) && g.cells.length > 0, g.cells.map(c => Math.round(c.w)))
    t.ck('unavailable notices carry a Remove control that stays inside its cell', await page.locator('[data-card="unavailable"]').evaluateAll(els => els.every(e => { const b = e.querySelector('[data-card-remove]').getBoundingClientRect(), r = e.getBoundingClientRect(); return b.left >= r.left - 1 && b.right <= r.right + 1 })))
    t.ck('the sold-out Product shows "Currently unavailable" where its price would be', /Currently unavailable/.test(await frame().innerText()))
    t.ck('the notice for the removed Scene and Product names no invented title', /Saved Scene · no longer available/.test(await frame().innerText()) && /Saved Product · no longer available/.test(await frame().innerText()))
    t.ck('the unavailable summary is shown', /saved Products? (is|are) unavailable/.test(await frame().innerText()))
    check('unavailable items: the available cards are exact', { ...gone, grids: gone.grids.map(g => ({ ...g, cells: g.cells.filter(c => c.kind !== 'unavailable') })) }, { cells: 3, grids: 2 })
    await page.screenshot({ path: `${OUT}/gone-items-${w}.png` })
    await back()
    await openCollection('Long names')
    cards = check('long Product names (the three longest in the catalogue), All', await measure(), { cells: 3, grids: 1 })
    t.ck('long names wrap inside the card: the card is taller than a short-name one but never wider', cards.every(c => near(c.w, cards[0].w)) && cards.every(c => c.nameOverflow === false))
    await page.screenshot({ path: `${OUT}/long-names-${w}.png` })
    await back()

    // =============== the other usages of the shared cards and grids ===============
    // Saved: the mosaic of each Collection and "Recently saved". SAVED-FIX-01 (intentional update): Recently saved is a strip of equal 4:5 tiles across every
    // Collection, and the mosaic follows the item count (1 fills, 2 split, 3+ = 1 large + 2); the detailed contract is in tests/stab-s9.test.mjs.
    await savedTab()
    const strip = await frame().locator('[data-recent-item]').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(), i = e.querySelector('img,[role=img]').getBoundingClientRect(); return { w: r.width, tw: i.width, th: i.height } }))
    t.ck('Saved: "Recently saved" tiles share one width at 4:5', strip.length >= 2 && strip.every(c => near(c.w, strip[0].w) && near(c.tw / c.th, 0.8, 0.012)), strip)
    const mosaic = await frame().locator('[data-mosaic]').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return { w: r.width, n: Number(e.getAttribute('data-mosaic-count')), kids: [...e.children].map(c => c.getBoundingClientRect().width) } }))
    t.ck('Saved: every Collection tile mosaic is intact (equal columns for 2+, the full width for 1, none collapsed)', mosaic.length === COLLECTIONS.length && mosaic.every(m => (m.n <= 1 ? near(m.kids[0], m.w, 2) : near(m.kids[0], m.kids[1], 3) && m.kids[0] > m.w / 2 - 6)), mosaic)
    await page.screenshot({ path: `${OUT}/saved-list-${w}.png` })
    // a Seller profile (Buyer): its Products tab uses ProductCard in the grid directly, its Scenes tab SceneTile
    await frame().locator('nav').getByRole('button', { name: /You/ }).last().click(); await settle(400)
    await frame().getByRole('button', { name: /^Following, \d+ Sellers?/ }).click(); await settle(400)
    await frame().locator('[aria-label="Followed Sellers"] li > button').first().click(); await settle(500)
    await frame().getByRole('tab', { name: /^Products/ }).click(); await settle(400)
    const sp = await measure()
    t.ck('Seller profile, Products tab: ProductCards fill equal cells at 4:5', sp.grids.length === 1 && sp.grids[0].kind === 'seller-products' && sp.grids[0].cells.length >= 2 && sp.grids[0].cells.every(c => near(c.w, sp.grids[0].cells[0].w) && near(c.tileW, c.w) && near(c.tileW / c.tileH, 0.8, 0.012)), sp.grids[0]?.cells.slice(0, 3))
    await frame().getByRole('tab', { name: /^Scenes/ }).click(); await settle(400)
    const scenes = await page.evaluate(() => [...document.querySelectorAll('.phone-frame .grid-cols-2')].filter(g => g.children.length > 1).map(g => [...g.children].map(c => Math.round(c.getBoundingClientRect().width))))
    t.ck('Seller profile, Scenes tab: Scene tiles fill equal cells', scenes.length >= 1 && scenes.every(row => row.every(x => Math.abs(x - row[0]) <= 1 && x > 100)), scenes)
    // Search results: PostTile in the Scenes result tab
    await toBuyer('BY-01'); await frame().locator('nav').getByRole('button', { name: /Shop/ }).last().click(); await settle(400)
    await frame().locator('input[type=search]').first().fill('evening'); await settle(500)
    await frame().locator('[aria-label="Result types"] [role=tab]').nth(2).click(); await settle(400)
    const res = await page.evaluate(() => [...document.querySelectorAll('.phone-frame .grid-cols-2')].map(g => [...g.children].map(c => { const r = c.getBoundingClientRect(), i = c.querySelector('img,[role=img]')?.getBoundingClientRect(); return { w: Math.round(r.width), tile: i && Math.round((i.width / i.height) * 100) / 100 } })).filter(r => r.length))
    t.ck('Search results, Scenes: tiles fill equal cells at 4:5', res.length >= 1 && res.every(row => row.every(c => Math.abs(c.w - row[0].w) <= 1 && c.w > 100 && Math.abs(c.tile - 0.8) <= 0.012)), res)

    // the public Storefront and Web App have their own card components: their grids must be equal too
    const gridsOf = () => page.evaluate(() => [...document.querySelectorAll('main *')].filter(e => getComputedStyle(e).display === 'grid').map(g => ({ cols: getComputedStyle(g).gridTemplateColumns.split(' ').length, w: g.getBoundingClientRect().width, kids: [...g.children].filter(c => c.getBoundingClientRect().width > 0).map(c => Math.round(c.getBoundingClientRect().width)) })).filter(g => g.cols >= 2 && g.kids.length >= 2 && g.w >= 200))
    const equalGrids = (label, gs) => t.ck(`${label}: every card grid has equal-width cells (${gs.length} grids, none collapsed)`, gs.length >= 1 && gs.every(g => g.kids.every(k => Math.abs(k - g.kids[0]) <= 1.5 && k > 60)), gs)
    await t.section('04 Seller Storefront'); await settle(500)
    equalGrids('Storefront home', await gridsOf())
    await page.getByRole('tab', { name: /Products/ }).first().click(); await settle(400); equalGrids('Storefront Products', await gridsOf())
    await page.goto(new URL('?surface=web&view=seller&seller=DS-01', page.url()).toString() + '&dataset=marketplace', { waitUntil: 'networkidle' }); await settle(600)
    equalGrids('Web App seller profile, Scenes', await gridsOf())
    await page.getByRole('tab', { name: /Products/ }).first().click(); await settle(400); equalGrids('Web App seller profile, Products', await gridsOf())
    await page.goto(new URL('?surface=web&view=collection&collection=ADCOL-07', page.url()).toString() + '&dataset=marketplace', { waitUntil: 'networkidle' }); await settle(600)
    equalGrids('Web App collection page', await gridsOf())
  })
}
