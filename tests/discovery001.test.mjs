// DISCOVERY-001 / DISCOVERY-002 (FR-020), Batch 25L of PROTO-AUTONOMOUS-008.
//   001: the Search landing is editorial discovery (Search input, Recent searches, a Featured collection, a collections row, category browsing, a mixed Product/Scene
//        section); collection tiles open pages whose Products and Scenes equal what the registry computes from the data; typing shows the Search results and clearing
//        restores the landing; Recent searches are per Buyer, capped, removable and absent for a Guest; the public Web App's landing is the same registry, non-personalised,
//        and mutates nothing.
//   002: Buyer-aware ranking in the REAL UI: all Buyers' For You differs, it changes after a follow / like / save / search (and equals the ranking module's answer for
//        exactly those signals), another account shows its own original order, Guest and public visitors get the fixed order.
// REAL app, marketplace dataset (tests/suites.json), 1440x900 and 390x844. Expected values come from the ranking module and the generated data, never from the DOM.
import { suite, BASE } from './harness.mjs'
import { readFileSync } from 'node:fs'
import { DEFAULT_SNAPSHOT, BUYER_IDS, forYouAt } from '../src/demo-data/index.ts'
import { EDITORIAL_COLLECTIONS, categoryCounts, collectionMembers, categoryMembers } from '../src/editorial/collections.ts'
import { featuredCollection, orderedCollections, rankedForYou, seedSignals, MAX_SEARCHES } from '../src/discovery/rank.ts'

const cat = JSON.parse(readFileSync(new URL('../src/marketplace/data/catalogue.json', import.meta.url), 'utf8'))
const at = DEFAULT_SNAPSHOT
const sceneByLabel = Object.fromEntries(cat.scenes.map(s => [`${s.title}, by ${s.seller}`, s.scene_id]))
const sellerName = id => cat.sellers.find(s => s.seller_id === id).name
const P = Object.fromEntries(cat.products.map(p => [p.product_id, p]))

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  await suite('discovery001', viewport, async (page, t) => {
    const settle = ms => t.settle(ms ?? 350)
    const vw = viewport.width
    const frame = () => page.locator('.phone-frame')
    const landing = () => page.locator('[data-search-landing]')
    const articles = () => page.locator('#home-channel-panel article')
    const storage = () => page.evaluate(() => JSON.stringify([Object.entries(sessionStorage).sort(), Object.entries(localStorage).sort()]))
    const account = async id => { await page.getByLabel('Buyer account (prototype)').selectOption(id); await settle(600) }
    const nav = async name => { await page.getByRole('button', { name, exact: true }).first().click(); await settle(450) }
    const searchBox = () => page.locator('input[type=search]').first()
    const attrs = (loc, attr) => loc.evaluateAll((els, a) => els.map(e => e.getAttribute(a)), attr)
    const feedLabels = async n => (await articles().evaluateAll(els => els.slice(0, 40).map(e => e.getAttribute('aria-label')))).map(l => sceneByLabel[l]).slice(0, n)
    const rowIds = () => attrs(page.locator('[data-collections-row] [data-collection]'), 'data-collection')
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
    const type = async (q, enter = false) => { await searchBox().fill(q); if (enter) await searchBox().press('Enter'); await settle(350) }
    const clear = async () => { await searchBox().fill(''); await settle(350) }
    const recents = () => attrs(page.locator('[data-recent-search]'), 'data-recent-search')
    const goHomeTab = async () => { await nav('Home'); await settle(300) }

    await t.open(); await t.section('Mobile — Buyer')
    await page.getByRole('button', { name: 'Explore as guest' }).click(); await settle(400)

    // =========================== GUEST ===========================
    const guestFeed = await feedLabels(10)
    t.ck('Guest For You is the fixed non-personalised order (equals the data\'s own order, not a ranking)', same(guestFeed, forYouAt(at).slice(0, 10)), { guestFeed, want: forYouAt(at).slice(0, 10) })
    await nav('Shop')
    t.ck('Guest: the Search landing is the editorial landing, not personalised', (await landing().count()) === 1 && (await landing().getAttribute('data-personalised')) === 'no')
    t.ck('the old empty landing prompt is gone (no "Search intentionally across Products, Posts and Sellers")', !/Search intentionally/.test(await frame().innerText()))
    t.eq('Guest: a Search input is present', await searchBox().isVisible(), true)
    t.eq('Guest: no Recent searches section', await page.locator('[data-recent-searches]').count(), 0)
    t.eq('Guest: the Featured collection is the fixed ADCOL-01', await page.locator('[data-featured-collection]').getAttribute('data-featured-collection'), 'ADCOL-01')
    const guestRow = (await rowIds())
    const guestOrder = orderedCollections(null, at).map(r => r.id).filter(id => id !== 'ADCOL-01')
    t.ck('Guest: the collections row has the other 19 collections in the registry order', same(guestRow, guestOrder) && guestRow.length === 19, { guestRow })
    t.eq('Guest: three top-level categories', await page.locator('[data-category]').count(), 3)
    t.ck('category tiles show the eligible Product counts', await (async () => { const want = categoryCounts(at); const got = await page.locator('[data-category]').evaluateAll(els => els.map(e => [e.getAttribute('data-category'), e.innerText])); return want.every(w => got.some(([id, text]) => id === w.id && text.includes(`${w.products} Product`))) })(), categoryCounts(at))
    t.eq('Guest: the mixed Discover section has 8 tiles, alternating Scene and Product', (await page.locator('[data-discover-scene], [data-discover-product]').count()), 8)
    t.ck('the mixed section holds both Scenes and Products', (await page.locator('[data-discover-scene]').count()) > 0 && (await page.locator('[data-discover-product]').count()) > 0)

    // Geometry: nothing overflows sideways, tiles fill their cells, the bottom navigation sits at the bottom of the phone.
    const lb = await landing().evaluate(e => ({ sw: e.scrollWidth, cw: e.clientWidth }))
    t.ck('the landing has no horizontal overflow', lb.sw <= lb.cw + 1, lb)
    const f = await frame().boundingBox()
    const navBar = await page.locator('.phone-frame').getByRole('button', { name: 'Home', exact: true }).first().boundingBox()
    t.ck('the bottom navigation is at the bottom of the phone frame', navBar.y + navBar.height <= f.y + f.height + 1 && navBar.y + navBar.height >= f.y + f.height - 70, { navBar, f })
    await page.locator('[data-collections-row]').scrollIntoViewIfNeeded()
    const tiles = await page.locator('[data-collections-row] [data-collection]').evaluateAll(els => els.map(e => { const b = e.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height) } }))
    t.ck('collection tiles are all one width and tall enough (no collapsed slivers)', new Set(tiles.map(x => x.w)).size === 1 && tiles[0].w >= 120 && tiles.every(x => x.h >= 120), tiles.slice(0, 3))
    const rowScrolls = await page.locator('[data-collections-row] [role=list]').evaluate(e => e.scrollWidth > e.clientWidth && /auto|scroll/.test(getComputedStyle(e).overflowX))
    t.ck('the collections row scrolls inside itself', rowScrolls)
    const dgrid = await page.locator('[data-discover] [role=listitem]').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().width)))
    t.ck('Discover tiles fill their grid cells (equal widths, none collapsed)', new Set(dgrid).size === 1 && dgrid[0] >= 100, dgrid)

    // Every collection tile opens the actual contents.
    const before = await storage()
    for (const c of EDITORIAL_COLLECTIONS) {
      const tile = page.locator(`[data-collection="${c.id}"]`).first()
      await tile.scrollIntoViewIfNeeded(); await tile.click(); await settle(250)
      const m = collectionMembers(c.id, at)
      const gotP = await attrs(page.locator('[data-collection-product]'), 'data-collection-product')
      const gotS = await attrs(page.locator('[data-collection-scene]'), 'data-collection-scene')
      t.ck(`${c.id} ${c.title}: the page lists exactly the registry's Products and Scenes, in order (${m.products.length} P, ${m.scenes.length} S)`, same(gotP, m.products) && same(gotS, m.scenes), { gotP: gotP.length, gotS: gotS.length })
      if (m.products.length + m.scenes.length === 0) t.eq(`${c.id}: an empty collection says so honestly`, await page.locator('[data-collection-empty]').count(), 1)
      await page.getByRole('button', { name: 'Back', exact: true }).first().click(); await settle(200)
      if ((await landing().count()) !== 1) t.ck(`${c.id}: Back returns to the landing`, false)
    }
    t.ck('Back returned to the landing after every collection', (await landing().count()) === 1)
    t.eq('Guest: browsing collections stored nothing', await storage(), before)

    // One collection in detail: counts, geometry, availability labels, openable pages, Back chain.
    await page.locator('[data-collection="ADCOL-06"]').first().scrollIntoViewIfNeeded()
    await page.locator('[data-collection="ADCOL-06"]').first().click(); await settle(300)
    const text = await page.locator('[data-collection-page]').innerText()
    t.ck('Made Close to Home: the title, the count line and the rule are shown', /Made Close to Home/.test(text) && /10 Products/.test(text) && (await page.locator('[data-collection-rule]').textContent()).includes('locally made'))
    const unavailable = collectionMembers('ADCOL-06', at).products.filter(id => P[id].stock === 0)
    t.ck('an out-of-stock member is labelled "Currently unavailable" and listed last', unavailable.length > 0 && unavailable.every(id => /Currently unavailable/.test(text)) && (await attrs(page.locator('[data-collection-product]'), 'data-collection-product')).at(-1) === unavailable.at(-1))
    const cells = await page.locator('[data-collection-products] [role=listitem]').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().width)))
    t.ck('Product cells fill the grid (equal widths, none collapsed, none overflowing)', new Set(cells).size === 1 && cells[0] >= 100, cells)
    const pg = await page.locator('[data-collection-page]').evaluate(e => ({ sw: e.scrollWidth, cw: e.clientWidth }))
    t.ck('the collection page has no horizontal overflow', pg.sw <= pg.cw + 1, pg)
    const firstProduct = collectionMembers('ADCOL-06', at).products[0]
    await page.locator(`[data-collection-product="${firstProduct}"]`).click(); await settle(450)
    t.ck('a Product tile opens its Product page', new RegExp(P[firstProduct].name).test(await frame().innerText()) && (await page.locator('[data-collection-page]').count()) === 0)
    await page.getByRole('button', { name: 'Back', exact: true }).first().click(); await settle(450)
    t.ck('Back from the Product returns to the collection page', (await page.locator('[data-collection-page="ADCOL-06"]').count()) === 1)
    const firstScene = collectionMembers('ADCOL-06', at).scenes[0]
    await page.locator(`[data-collection-scene="${firstScene}"]`).click(); await settle(450)
    t.ck('a Scene tile opens Explore the Scene', new RegExp(cat.scenes.find(s => s.scene_id === firstScene).title).test(await frame().innerText()))
    await page.getByRole('button', { name: 'Back', exact: true }).first().click(); await settle(450)
    await page.getByRole('button', { name: 'Back', exact: true }).first().click(); await settle(300)
    t.ck('Back returns to the landing', (await landing().count()) === 1)

    // A category page.
    await page.locator('[data-category="electronics"]').click(); await settle(300)
    const cm = categoryMembers('electronics', at)
    t.ck('a category tile opens that category\'s eligible Products and Scenes', same(await attrs(page.locator('[data-collection-product]'), 'data-collection-product'), cm.products) && same(await attrs(page.locator('[data-collection-scene]'), 'data-collection-scene'), cm.scenes))
    await page.getByRole('button', { name: 'Back', exact: true }).first().click(); await settle(250)

    // Typing shows Search results at once; clearing restores discovery.
    await type('dress')
    t.ck('typing a query shows the actual Search results immediately', (await page.getByRole('tablist', { name: 'Result types' }).count()) === 1 && (await landing().count()) === 0 && /Olive linen midi dress/.test(await frame().innerText()))
    await clear()
    t.ck('clearing the query restores the landing', (await landing().count()) === 1 && (await page.getByRole('tablist', { name: 'Result types' }).count()) === 0)
    await page.locator('[data-collection="ADCOL-07"]').first().scrollIntoViewIfNeeded(); await page.locator('[data-collection="ADCOL-07"]').first().click(); await settle(250)
    await type('bag')
    t.ck('typing while a collection is open shows results (not the collection)', (await page.locator('[data-collection-page]').count()) === 0 && (await page.getByRole('tablist', { name: 'Result types' }).count()) === 1)
    await clear()
    t.ck('...and clearing restores the landing', (await landing().count()) === 1)
    await type('harp')
    t.ck('the zero-result query still reports no results', /No results for/.test(await frame().innerText()))
    await clear()
    t.eq('Guest: searching stored nothing (no recent searches, no account state)', await storage(), before)
    t.eq('Guest: still no Recent searches', await page.locator('[data-recent-searches]').count(), 0)

    // =========================== SIGNED-IN BUYERS ===========================
    await account('BY-01')
    await nav('Shop')
    t.ck('Signed in: the landing is personalised', (await landing().getAttribute('data-personalised')) === 'yes')
    t.eq('BY-01 starts with no Recent searches (the marketplace data holds none)', await page.locator('[data-recent-searches]').count(), 0)
    const maya = orderedCollections(seedSignals('BY-01'), at).map(r => r.id)
    t.eq('BY-01: the Featured collection is the personalisation module\'s choice', await page.locator('[data-featured-collection]').getAttribute('data-featured-collection'), featuredCollection(seedSignals('BY-01'), at))
    t.ck('BY-01: the collections row is in the Buyer\'s personalised order', same(await rowIds(), maya.filter(id => id !== featuredCollection(seedSignals('BY-01'), at))), { got: (await rowIds()).slice(0, 5), want: maya.slice(0, 5) })
    t.ck('BY-01 order differs from the Guest order', !same(await rowIds(), guestRow))
    await type('linen', true); await clear()
    await type('perfume', true); await clear()
    t.ck('Recent searches show what BY-01 searched, newest first', same(await recents(), ['perfume', 'linen']), await recents())
    await page.getByRole('button', { name: 'Remove recent search linen' }).click(); await settle(250)
    t.ck('a recent search can be removed', same(await recents(), ['perfume']))
    await page.locator('[data-recent-search="perfume"]').click(); await settle(350)
    t.ck('choosing a recent search runs it', (await searchBox().inputValue()) === 'perfume' && (await page.getByRole('tablist', { name: 'Result types' }).count()) === 1)
    await clear()
    await nav('Home'); await nav('Shop')
    t.ck('Recent searches persist when leaving and returning to Search', same(await recents(), ['perfume']))
    await account('BY-02')
    t.eq('another Buyer (BY-02) has her own, empty Recent searches (per-Buyer slice)', await page.locator('[data-recent-searches]').count(), 0)
    await type('shoes', true); await clear()
    await account('BY-01')
    t.ck('BY-01 still has only her own', same(await recents(), ['perfume']))
    for (const q of ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']) { await type(q, true) }
    await clear()
    const capped = await recents()
    t.ck(`Recent searches are capped at ${MAX_SEARCHES}, newest first`, capped.length === MAX_SEARCHES && capped[0] === 'nine', capped)
    await page.getByRole('button', { name: 'Clear all' }).click(); await settle(250)
    t.eq('Clear all removes every recent search', await page.locator('[data-recent-searches]').count(), 0)
    await nav('Home'); await nav('Shop')
    t.eq('...and stays cleared', await page.locator('[data-recent-searches]').count(), 0)
    // Guest again.
    await page.getByRole('button', { name: 'Guest', exact: true }).first().click(); await settle(500)
    await nav('Shop')
    t.eq('back as Guest: no Recent searches at all', await page.locator('[data-recent-searches]').count(), 0)

    // ------- For You in the real UI -------
    const topOf = async b => { await account(b); await goHomeTab(); return feedLabels(10) }
    const real = {}
    for (const b of BUYER_IDS) real[b] = await topOf(b)
    for (const b of BUYER_IDS) t.ck(`${b}: the real For You top 10 equals the ranking module's order for that Buyer's data`, same(real[b], rankedForYou(at, seedSignals(b)).slice(0, 10)), { got: real[b], want: rankedForYou(at, seedSignals(b)).slice(0, 10) })
    const distinct = new Set(Object.values(real).map(l => l.join()))
    t.ck('the eleven Buyers do NOT all see the same For You', distinct.size > 1, distinct.size)
    t.eq('all eleven see different top-10 lists', distinct.size, 11)
    t.ck('For You stays Scene-only for every Buyer', (await page.locator('#home-channel-panel [data-feed-item]').evaluateAll(els => els.every(e => e.tagName === 'ARTICLE'))))

    // ------- recommendations change after account actions, and do not leak -------
    await account('BY-08'); await goHomeTab()
    const original = await feedLabels(10)
    const originalAll = await feedLabels(40)
    t.ck('BY-08 starts at the module\'s order', same(original, rankedForYou(at, seedSignals('BY-08')).slice(0, 10)))
    // Like, Save and Follow on Scenes of the feed itself.
    const seed = seedSignals('BY-08')
    const labelsAll = await articles().evaluateAll(els => els.map(e => ({ label: e.getAttribute('aria-label'), follow: [...e.querySelectorAll('button')].map(b => b.innerText.trim()).find(x => x === 'Follow' || x === 'Following') })))
    const toFollow = labelsAll.find(x => x.follow === 'Follow' && !seed.follows.includes(cat.scenes.find(s => s.scene_id === sceneByLabel[x.label]).seller_id) && originalAll.indexOf(sceneByLabel[x.label]) > 9)
    const followSeller = cat.scenes.find(s => s.scene_id === sceneByLabel[toFollow.label]).seller_id
    const article = page.locator(`#home-channel-panel article[aria-label="${toFollow.label}"]`)
    await article.scrollIntoViewIfNeeded()
    await article.getByRole('button', { name: 'Follow', exact: true }).click(); await settle(300)
    const likeLabel = labelsAll.find(x => x.label !== toFollow.label && !originalAll.slice(0, 3).includes(sceneByLabel[x.label]) && originalAll.indexOf(sceneByLabel[x.label]) > 9 && cat.scenes.find(s => s.scene_id === sceneByLabel[x.label]).seller_id !== followSeller)
    const likeId = sceneByLabel[likeLabel.label]
    const likeArt = page.locator(`#home-channel-panel article[aria-label="${likeLabel.label}"]`)
    await likeArt.scrollIntoViewIfNeeded(); await likeArt.getByRole('button', { name: 'Like', exact: true }).click(); await settle(250)
    const saveLabel = labelsAll.find(x => ![toFollow.label, likeLabel.label].includes(x.label) && originalAll.indexOf(sceneByLabel[x.label]) > 9)
    const saveId = sceneByLabel[saveLabel.label]
    const saveArt = page.locator(`#home-channel-panel article[aria-label="${saveLabel.label}"]`)
    await saveArt.scrollIntoViewIfNeeded(); await saveArt.getByRole('button', { name: 'Save', exact: true }).click(); await settle(250)
    const now = await feedLabels(10)
    t.ck('the feed does not reshuffle under the Buyer while they use it (order is taken when Home is opened)', same(now, original), { now, original })
    // A search, then return to Home from another tab.
    await nav('Shop'); await type('perfume', true); await clear()
    await goHomeTab()
    const after = await feedLabels(10)
    const expected = rankedForYou(at, { ...seed, follows: [...seed.follows, followSeller], likedScenes: [likeId], savedScenes: [...seed.savedScenes, saveId], searches: ['perfume'] }).slice(0, 10)
    t.ck('after FOLLOW + LIKE + SAVE + SEARCH, For You changed', !same(after, original), { after, original })
    t.ck('...and equals the ranking module\'s order for exactly those signals', same(after, expected), { after, expected })
    const idxBefore = originalAll.findIndex(id => cat.scenes.find(s => s.scene_id === id).seller_id === followSeller), idxAfter = (await feedLabels(40)).findIndex(id => cat.scenes.find(s => s.scene_id === id).seller_id === followSeller)
    t.ck(`the followed Seller (${sellerName(followSeller)}) moved up: best Scene ${idxBefore} -> ${idxAfter}`, idxAfter < idxBefore, { idxBefore, idxAfter })
    t.ck('the liked Scene\'s Seller moved up too', (await feedLabels(40)).findIndex(id => cat.scenes.find(s => s.scene_id === id).seller_id === cat.scenes.find(s => s.scene_id === likeId).seller_id) <= originalAll.findIndex(id => cat.scenes.find(s => s.scene_id === id).seller_id === cat.scenes.find(s => s.scene_id === likeId).seller_id))
    // Opening a Scene and coming back (a discovery interaction) does not reshuffle the feed under the Buyer.
    await articles().first().getByRole('button', { name: /^Explore the Scene:/ }).click(); await settle(450)
    await page.getByRole('button', { name: 'Back', exact: true }).first().click(); await settle(450)
    t.ck('opening a Scene and coming Back leaves the feed in the same order', same(await feedLabels(10), expected), await feedLabels(10))
    // Another account: its own ORIGINAL order, untouched by BY-08's actions.
    await account('BY-03'); await goHomeTab()
    t.ck('switching to BY-03 shows BY-03\'s original order (no leakage from BY-08\'s actions)', same(await feedLabels(10), rankedForYou(at, seedSignals('BY-03')).slice(0, 10)))
    await account('BY-01'); await goHomeTab()
    t.ck('BY-01 is still its own original order', same(await feedLabels(10), rankedForYou(at, seedSignals('BY-01')).slice(0, 10)))
    await account('BY-08'); await goHomeTab()
    t.ck('BY-08 keeps the changed order (its own actions persist in its own slice)', same(await feedLabels(10), expected))

    // ------- Following / Discounts / Locally Made are only ordered, never widened -------
    await account('BY-01'); await goHomeTab()
    await page.getByRole('tab', { name: 'Following', exact: true }).click(); await settle(400)
    const followIds = (await feedLabels(60))
    const folls = new Set(seedSignals('BY-01').follows)
    t.ck('Following shows only Scenes of followed Sellers', followIds.length > 0 && followIds.every(id => folls.has(cat.scenes.find(s => s.scene_id === id).seller_id)), followIds.length)
    await page.getByRole('tab', { name: 'Discounts', exact: true }).click(); await settle(400)
    const discItems = await page.locator('#home-channel-panel [role=listitem]').count()
    t.eq('Discounts shows exactly the 4 genuinely discounted Products', discItems, cat.products.filter(p => p.publication === 'PUBLISHED' && p.discount_pct > 0).length)
    await page.getByRole('tab', { name: 'Locally Made', exact: true }).click(); await settle(400)
    t.eq('Locally Made shows exactly the locally made Products', await page.locator('#home-channel-panel [role=listitem]').count(), cat.products.filter(p => p.publication === 'PUBLISHED' && p.locally_made === 'Yes').length)

    // =========================== PUBLIC WEB APP ===========================
    const web = async (query = '?surface=web&view=search') => { await page.goto(BASE + query, { waitUntil: 'networkidle' }); await settle(600) }
    await page.evaluate(() => { /* a signed-in session may exist in storage: the public page must neither read nor change it */ })
    await web()
    const wsBefore = await storage()
    t.ck('Web App Search: the landing is editorial and not personalised', (await landing().getAttribute('data-personalised')) === 'no')
    t.eq('Web App: no Recent searches section', await page.locator('[data-recent-searches]').count(), 0)
    t.eq('Web App: the Featured collection is the fixed ADCOL-01', await page.locator('[data-featured-collection]').getAttribute('data-featured-collection'), 'ADCOL-01')
    t.ck('Web App: the collections row has the registry order (the same as Guest)', same(await rowIds(), guestOrder))
    t.ck('Web App: no internal selector, account switch or prototype control inside the landing', (await landing().getByText(/Preview zero-results|Buyer account|Guest|Signed in/).count()) === 0)
    const wl = await landing().evaluate(e => ({ sw: e.scrollWidth, cw: e.clientWidth }))
    t.ck(`Web App landing has no horizontal overflow at ${vw}px`, wl.sw <= wl.cw + 1, wl)
    await page.locator('[data-collection="ADCOL-07"]').first().scrollIntoViewIfNeeded(); await page.locator('[data-collection="ADCOL-07"]').first().click(); await settle(400)
    const wp = new URL(page.url()).searchParams
    t.ck('a Web App collection has its own address (view=collection, collection=ADCOL-07)', wp.get('view') === 'collection' && wp.get('collection') === 'ADCOL-07', page.url())
    t.ck('Web App collection page lists exactly the registry members', same(await attrs(page.locator('[data-collection-product]'), 'data-collection-product'), collectionMembers('ADCOL-07', at).products))
    await page.reload({ waitUntil: 'networkidle' }); await settle(500)
    t.ck('refreshing the collection address reopens the same collection', (await page.locator('[data-collection-page="ADCOL-07"]').count()) === 1)
    await page.goBack({ waitUntil: 'networkidle' }); await settle(600)
    t.ck('browser Back returns to the Search landing', (await landing().count()) === 1)
    await page.goForward({ waitUntil: 'networkidle' }); await settle(500)
    await page.locator(`[data-collection-product="${collectionMembers('ADCOL-07', at).products[0]}"]`).click(); await settle(450)
    t.eq('a Product opens from a public collection', new URL(page.url()).searchParams.get('view'), 'product')
    await page.goBack({ waitUntil: 'networkidle' }); await settle(500)
    t.ck('Back from the Product returns to the collection', (await page.locator('[data-collection-page="ADCOL-07"]').count()) === 1)
    await page.locator('[data-public-buyer]').getByRole('button', { name: 'Back', exact: true }).click(); await settle(400) // WEB-PARITY-01: the Buyer's own collection page (its Back)
    await page.locator('[data-public-buyer]').getByPlaceholder('Search Products, Scenes, Sellers').fill('dress'); await settle(400)
    t.ck('Web App: typing shows results, clearing restores the landing', (await page.getByRole('tablist', { name: 'Result types' }).count()) === 1)
    await page.locator('[data-public-buyer]').getByPlaceholder('Search Products, Scenes, Sellers').fill(''); await settle(500)
    t.ck('...restored', (await landing().count()) === 1)
    await web('?surface=web&view=collection&collection=ADCOL-99'); t.ck('an unknown collection says "This page is not available"', /This page is not available/.test(await page.locator('[data-public-buyer]').innerText()))
    await web('?surface=web&view=collection&collection=CAT-fashion'); t.eq('a category page opens by address', await page.locator('[data-collection-page="CAT-fashion"]').count(), 1)
    await web()
    t.eq('Web App: browsing collections, a query and a category changed no browser storage', await storage(), wsBefore)

    // =========================== LEGACY ===========================
    await page.goto(BASE + '?dataset=legacy', { waitUntil: 'networkidle' }); await settle(500)
    await t.section('Mobile — Buyer')
    await page.getByRole('button', { name: 'Explore as guest' }).click(); await settle(400)
    await nav('Shop')
    t.ck('legacy: the historical Search landing is kept (no editorial landing)', /Search intentionally across Products, Posts and Sellers/.test(await frame().innerText()) && (await landing().count()) === 0)
    await nav('Home')
    t.ck('legacy: For You is the fixed legacy order (first Scene "Autumn Layers")', /Autumn Layers/.test(await articles().first().getAttribute('aria-label')))
  })
}
