// WEB-PARITY-01 (Batch 29A, PROTO-AUTONOMOUS-009): the public browser Buyer IS the Mobile Buyer app in its public context (section 12-web-app, no sidebar
// entry), replacing the independently designed Web App (tests/webfix01.test.mjs, retired with it). REAL app, marketplace dataset, 1440x900 and 390x844.
//   1. No sidebar entry; the Storefront's Adulis logo opens it (Back/Forward return); never the Company Website.
//   2. No device frame, status bar, prototype control or simulation badge inside it; always the current MVP.
//   3. VISUAL PARITY with the ordinary Mobile Buyer as Guest, same theme, same clicks: at 390 px the public column and the phone's content area are the same
//      size (the public viewport height is set so the two app bodies are equal), so the geometry and computed styles of every visible element in the top
//      region and the bottom navigation must match, and cropped screenshots are pixel-compared (diff ratio recorded, tolerance 1.5%: the only intended
//      difference is "Sign in to save" -> "Install Adulis to save" in the Guest strip; everything else must be identical). At 1440 px the public column is
//      480 px against the phone's 390 px, so the comparison is structural: the same elements, in the same order, with the same text, fonts and colours.
//   4. Every route by direct URL, refresh, in-app navigation with Back/Forward and history rewriting, legacy dataset; crafted links -> "not available".
//   5. Every account action opens a contextual Install prompt (only "Not now", no store link, no fake install) and changes nothing: browser storage is
//      byte-identical after a full public browse. Public link Share works for Scenes, Products and Sellers.
//   6. No private data: no demo Buyer name or handle, no recent searches or follows (seeded on purpose), Guest discovery order.
// Set EVIDENCE_DIR to keep the parity screenshots (they may contain founder photographs: keep them outside Git).
import { writeFileSync, mkdirSync } from 'node:fs'
import { suite, BASE } from './harness.mjs'
import { web, P, S, SC, draftProducts } from './web-helpers.mjs'
import { readFileSync } from 'node:fs'

const OPS = JSON.parse(readFileSync(new URL('../src/marketplace/data/operations.json', import.meta.url), 'utf8'))
const BUYER_WORDS = OPS.buyers.flatMap(b => [b.display_name, b.handle]).filter(Boolean)
const PRIVATE_QUERY = 'zzprivatequery'
const FAKE = /app store|google play|play store|apple|download|installing|progress|redirecting|opening adulis/i
const HOME_TEXT = /Discover products through the way people actually like to see them used/
const SCENE = SC['DS-02-S03']
const PICK = SCENE.product_ids.find(pid => P[pid].stock > 0)
const PIXEL_TOLERANCE = 0.015
const EVIDENCE = process.env.EVIDENCE_DIR

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  await suite('webparity01', viewport, async (page, t) => {
    // A demo Buyer's private state (recent searches, follows) that must never reach the public browser.
    await page.addInitScript(([q]) => {
      try {
        const key = 'adulis.seller-workspace.v1:marketplace'
        if (sessionStorage.getItem(key)) return
        const buyers = {}
        for (const id of ['BY-01', 'BY-02']) buyers[`marketplace|mvp|${id}`] = { recent: [q], follows: { 'DS-02': true } }
        sessionStorage.setItem(key, JSON.stringify({ buyers }))
      } catch { /* fixture only */ }
    }, [PRIVATE_QUERY])
    const w = web(page, t, viewport)
    const { sf, settle } = w
    const phone = viewport.width <= 640
    const click = async (loc, ms = 350) => { await loc.first().click(); await page.mouse.move(1, 1); await settle(ms) }
    const main = () => page.locator('main.app-main')
    const root = () => page.locator('[data-public-buyer]')
    const col = () => page.locator('.buyer-public')
    const app = () => page.locator('.buyer-public > div')
    const screen = () => root().getAttribute('data-public-screen')
    const params = () => new URL(page.url()).searchParams
    const open = async query => { await t.open(query); await settle(500) }
    const text = () => col().innerText()
    const hlen = () => page.evaluate(() => history.length)

    // ---- 1. No sidebar entry; the Storefront logo is the entry ----
    await open()
    const labels = await page.locator('nav[aria-label="Prototype sections"] button').evaluateAll(b => b.map(x => x.getAttribute('aria-label')))
    t.ck('the sidebar has the sections 00..11 plus 13 Mobile Creator (CRE-UX-02) and no Adulis Web App entry', labels.length === 13 && labels[11] === '11 System States' && labels[12] === '13 Mobile — Creator' && !labels.some(l => /web app|^12/i.test(l)), labels)
    await t.section('04 Seller Storefront'); await settle(500)
    await w.pick('DS-02')
    await click(sf().getByRole('button', { name: 'Adulis Home' }), 600)
    t.ck('the Storefront Adulis logo opens the public browser Buyer on Home (?surface=web&view=home), not the Company Website', (await main().getAttribute('data-section')) === '12-web-app' && (await screen()) === 'feed' && params().get('surface') === 'web' && params().get('view') === 'home' && !HOME_TEXT.test(await main().innerText()))
    t.ck('it is the Buyer app: the Buyer channels and bottom navigation', (await app().getByRole('tab', { name: 'For You' }).count()) === 1 && JSON.stringify(await app().locator('nav button').allInnerTexts()) === JSON.stringify(['Home', 'Shop', 'Saved', 'Orders', 'You']))
    await page.goBack(); await settle(600)
    t.ck('browser Back returns to the Storefront on the same Seller', (await main().getAttribute('data-section')) === '04-storefront' && (await sf().locator('h1').first().innerText()) === S['DS-02'].name && !params().has('surface'))
    await page.goForward(); await settle(500)
    t.ck('browser Forward reopens the public Home', (await screen()) === 'feed')

    // ---- 2. No frame, status bar, prototype control or simulation inside it ----
    const chrome = async label => {
      const g = await page.evaluate(() => {
        const m = document.querySelector('main.app-main'), c = document.querySelector('.buyer-public'), body = c.firstElementChild, nav = c.querySelector('nav')
        const cr = c.getBoundingClientRect(), br = body.getBoundingClientRect(), mr = m.getBoundingClientRect(), nr = nav?.getBoundingClientRect()
        const lab = document.querySelector('.theme-lab-trigger')?.getBoundingClientRect()
        return {
          frames: m.querySelectorAll('.phone-frame, .phone-stage, .prototype-switch, .storefront-phone, [data-web-app], .web-header').length,
          controls: m.querySelectorAll('[aria-label="Prototype navigation, not production UI"], [aria-label="Buyer account (prototype)"], [aria-label="Checkout test run"], [aria-label="Buyer sign-in state"]').length,
          bodyAtTop: Math.round(br.top - cr.top), overflow: m.scrollWidth - m.clientWidth, pageScroll: m.scrollHeight - m.clientHeight,
          colW: Math.round(cr.width), colH: Math.round(cr.height), mainW: m.clientWidth, mainH: m.clientHeight, gapL: Math.round(cr.left - mr.left), gapR: Math.round(mr.right - cr.right),
          navBottom: nr && Math.round(cr.bottom - nr.bottom), navToViewport: nr && Math.round(innerHeight - nr.bottom),
          labClear: !lab || lab.right <= cr.left || lab.left >= cr.right || lab.bottom <= cr.top || lab.top >= cr.bottom || phoneWidth(),
        }
        function phoneWidth() { return innerWidth <= 640 }
      })
      t.ck(`${label}: no device frame, status bar or prototype control inside the public Buyer`, g.frames === 0 && g.controls === 0 && g.bodyAtTop === 0, g)
      t.ck(`${label}: no horizontal overflow and no page scroll around the app`, g.overflow <= 1 && g.pageScroll <= 1, g)
      t.ck(`${label}: ${phone ? 'the column spans the phone width' : 'a centred 480 px column'} the full height of the page`, (phone ? g.colW === g.mainW : g.colW === 480 && Math.abs(g.gapL - g.gapR) <= 1) && g.colH === g.mainH, g)
      if (g.navBottom !== null && g.navBottom !== undefined) t.ck(`${label}: the bottom navigation sits on the column's bottom edge, at the bottom of the window`, g.navBottom === 0 && g.navToViewport === 0, g)
      t.ck(`${label}: Theme Lab (the shell's control) does not lie over the column`, g.labClear, g)
      return g
    }
    await chrome('Home')
    const bodyText = await text()
    t.ck('no prototype wording inside the experience (no "Prototype", account selector, Signed in, zero-results preview, simulation badge)', !/prototype|signed in|preview zero-results|internal simulation|checkout test|demo data/i.test(bodyText) && !/INTERNAL SIMULATION/.test(await main().innerText()))
    // the internal simulation on in the shell (its switch is in the sidebar footer, hidden on a phone: pressed by script): still the current MVP, no badge
    await open()
    await page.evaluate(() => document.querySelector('[aria-label="Prototype mode"] button:last-child').click()); await settle(300)
    await t.section('04 Seller Storefront'); await settle(500)
    t.ck('(the simulation badge shows on the Storefront)', /INTERNAL SIMULATION/.test(await main().innerText()))
    await click(sf().getByRole('button', { name: 'Adulis Home' }), 600)
    t.ck('with the simulation on in the shell the public Buyer shows no simulation badge', (await screen()) === 'feed' && !/INTERNAL SIMULATION|Internal simulation/.test(await main().innerText()))
    // other heights: the navigation stays on the bottom edge
    for (const height of [phone ? 664 : 700]) {
      await page.setViewportSize({ width: viewport.width, height }); await open('?surface=web'); await chrome(`Home at ${viewport.width}x${height}`)
    }
    await page.setViewportSize(viewport)

    // ---- 3. Visual parity with the ordinary Mobile Buyer as Guest ----
    const capture = (sel) => page.evaluate(([sel]) => {
      const body = document.querySelector(sel), r = body.getBoundingClientRect()
      const nav = body.querySelector('nav')
      const cutoff = Math.min(r.height - (nav ? nav.getBoundingClientRect().height + 8 : 8), 640)
      const vis = e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== 'hidden' }
      const pick = [...body.querySelectorAll('h1, h2, h3, p, button, [role=tab], [role=img], img, input, a, span')].filter(vis)
      const row = (e, fromBottom) => { const b = e.getBoundingClientRect(), cs = getComputedStyle(e); return { text: (e.getAttribute('aria-label') || e.innerText || e.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 48), tag: e.tagName, x: Math.round(b.left - r.left), y: Math.round(fromBottom ? r.bottom - b.bottom : b.top - r.top), w: Math.round(b.width), h: Math.round(b.height), ff: cs.fontFamily, fs: cs.fontSize, fw: cs.fontWeight, color: cs.color, bg: cs.backgroundColor } }
      return {
        rect: { x: r.left, y: r.top, w: r.width, h: r.height },
        top: pick.filter(e => !nav?.contains(e) && e.getBoundingClientRect().bottom - r.top <= cutoff && e.getBoundingClientRect().top >= r.top).map(e => row(e, false)),
        nav: nav ? [...nav.querySelectorAll('button')].map(e => row(e, true)) : [],
        cutoff,
      }
    }, [sel])
    const steps = ['home', 'search', 'scene', 'scene-product', 'product', 'seller']
    const walk = async (body, sel, shoot) => {
      const out = {}
      // ASSET-IMPORT-02: wait until no marketplace photograph is still on screen as an <img> (the harness 404s them; each falls back to its placeholder),
      // so both sides are captured in the same settled state.
      const photosSettled = () => page.waitForFunction(() => ![...document.images].some(i => { const b = i.getBoundingClientRect(); return i.src.includes('/demo-assets/marketplace/') && b.width > 0 && b.bottom > 0 && b.top < innerHeight }), null, { timeout: 2500 }).catch(() => {})
      const snap = async name => { await page.mouse.move(1, 1); await settle(250); await photosSettled(); out[name] = await capture(sel); if (shoot) out[name].png = await page.screenshot({ clip: { x: out[name].rect.x, y: out[name].rect.y, width: out[name].rect.w, height: Math.min(out[name].rect.h, viewport.height - out[name].rect.y) } }) }
      await snap('home')
      out.order = await body().getByRole('button', { name: /^Explore the Scene: / }).evaluateAll(b => b.map(x => x.getAttribute('aria-label')))
      await click(body().locator('nav').getByRole('button', { name: 'Shop', exact: true }), 400); await snap('search')
      await click(body().locator('nav').getByRole('button', { name: 'Home', exact: true }), 400)
      await click(body().getByRole('button', { name: /^Explore the Scene: / }), 450); await snap('scene')
      await click(body().getByRole('list', { name: 'Products in this Scene' }).getByRole('button'), 300); await snap('scene-product')
      await click(body().getByRole('button', { name: 'View Product' }), 450); await snap('product')
      await click(body().getByRole('button', { name: 'Back', exact: true }), 400)
      await click(body().getByRole('button', { name: /^Seller: / }), 450); await snap('seller')
      return out
    }
    // the ordinary Mobile Buyer, as Guest
    await open(); await t.section('05 Mobile — Buyer'); await settle(400)
    await click(page.getByRole('button', { name: 'Explore as guest' }), 450)
    const ordinarySel = '.phone-frame > div:last-child > div'
    const ordinary = await walk(() => page.locator(ordinarySel), ordinarySel, phone)
    // the public browser Buyer, with an app body of the same size at 390 (the phone's content height + the 52 px section bar)
    if (phone) await page.setViewportSize({ width: viewport.width, height: Math.round(ordinary.home.rect.h) + 52 })
    else await page.setViewportSize({ width: viewport.width, height: Math.round(ordinary.home.rect.h) })
    await open('?surface=web')
    const pub = await walk(app, '.buyer-public > div', phone)
    await page.setViewportSize(viewport)
    const DIFFERS = /Sign in to save|Install Adulis to save/ // the one intended difference (Guest strip)
    const pixels = {}
    for (const step of steps) {
      const a = ordinary[step], b = pub[step]
      const strip = list => list.filter(e => !DIFFERS.test(e.text))
      const textsA = strip(a.top).map(e => e.text), textsB = strip(b.top).map(e => e.text)
      t.ck(`parity ${step}: the same visible elements in the same order with the same text (${textsA.length})`, textsA.length > 3 && JSON.stringify(textsA) === JSON.stringify(textsB), { a: textsA.slice(0, 12), b: textsB.slice(0, 12) })
      const style = e => `${e.tag}|${e.ff}|${e.fs}|${e.fw}|${e.color}|${e.bg}`
      const sa = strip(a.top).map(style), sb = strip(b.top).map(style)
      t.ck(`parity ${step}: identical font families, sizes, weights, colours and backgrounds`, JSON.stringify(sa) === JSON.stringify(sb), sa.find((s, i) => s !== sb[i]))
      t.ck(`parity ${step}: the same bottom navigation (labels, sizes, fonts, colours, offset from the bottom)`, JSON.stringify(a.nav.map(e => [e.text, e.h, e.y, style(e), ...(phone ? [e.x, e.w] : [])])) === JSON.stringify(b.nav.map(e => [e.text, e.h, e.y, style(e), ...(phone ? [e.x, e.w] : [])])), { a: a.nav.slice(0, 2), b: b.nav.slice(0, 2) })
      if (!phone) continue
      const geo = list => strip(list).map(e => [e.x, e.y, e.w, e.h])
      const ga = geo(a.top), gb = geo(b.top)
      const off = ga.findIndex((g, i) => !gb[i] || g.some((v, k) => Math.abs(v - gb[i][k]) > 1))
      t.ck(`parity ${step} at 390: every element has the same position and size (±1 px), cards included`, a.rect.w === b.rect.w && Math.abs(a.rect.h - b.rect.h) <= 1 && off === -1, { body: [a.rect, b.rect], at: off, a: strip(a.top)[off], b: strip(b.top)[off] })
      const ratio = await page.evaluate(async ([x, y]) => {
        const load = s => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.src = 'data:image/png;base64,' + s })
        const [p, q] = await Promise.all([load(x), load(y)])
        const W = Math.min(p.width, q.width), H = Math.min(p.height, q.height)
        const data = img => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(img, 0, 0); return g.getImageData(0, 0, W, H).data }
        const d1 = data(p), d2 = data(q)
        let diff = 0
        for (let i = 0; i < d1.length; i += 4) if (Math.abs(d1[i] - d2[i]) > 24 || Math.abs(d1[i + 1] - d2[i + 1]) > 24 || Math.abs(d1[i + 2] - d2[i + 2]) > 24) diff++
        return diff / (W * H)
      }, [a.png.toString('base64'), b.png.toString('base64')])
      pixels[step] = Number(ratio.toFixed(5))
      t.ck(`parity ${step} at 390: cropped screenshots differ in ${(ratio * 100).toFixed(3)}% of pixels (tolerance ${PIXEL_TOLERANCE * 100}%)`, ratio <= PIXEL_TOLERANCE, ratio)
      if (EVIDENCE) { mkdirSync(EVIDENCE, { recursive: true }); writeFileSync(`${EVIDENCE}/${step}-mobile-buyer.png`, a.png); writeFileSync(`${EVIDENCE}/${step}-public.png`, b.png) }
    }
    if (phone) console.log(`PIXEL-DIFF ${JSON.stringify(pixels)}`)
    t.ck(`Guest discovery: the public For You lists the same ${ordinary.order.length} Scenes, in the same order, as the ordinary Guest`, ordinary.order.length > 3 && JSON.stringify(ordinary.order) === JSON.stringify(pub.order), { a: ordinary.order.slice(0, 4), b: pub.order.slice(0, 4) })

    // ---- 4. Routes: direct URLs, refresh, Back/Forward ----
    const routes = [
      ['Home', '?surface=web&view=home', async () => (await screen()) === 'feed'],
      ['Search with a query', '?surface=web&view=search&q=dress', async () => (await screen()) === 'search' && (await app().locator('input').first().inputValue()) === 'dress' && (await app().getByRole('tablist', { name: 'Result types' }).count()) === 1],
      ['Search landing', '?surface=web&view=search', async () => (await screen()) === 'search' && (await app().locator('[data-search-landing]').getAttribute('data-personalised')) === 'no'],
      ['Editorial collection', '?surface=web&view=collection&collection=ADCOL-07', async () => (await screen()) === 'search' && (await app().locator('[data-collection-page="ADCOL-07"]').count()) === 1],
      ['Category page', '?surface=web&view=collection&collection=CAT-fashion', async () => (await app().locator('[data-collection-page="CAT-fashion"]').count()) === 1],
      ['Scene with a Product', `?surface=web&view=scene&seller=${SCENE.seller_id}&scene=${SCENE.scene_id}&product=${PICK}`, async () => (await screen()) === 'post' && (await app().getByRole('list', { name: 'Products in this Scene' }).getByRole('button', { pressed: true }).count()) === 1],
      ['Scene, Seller from the record', `?surface=web&scene=${SCENE.scene_id}`, async () => (await screen()) === 'post' && (await text()).includes(SCENE.title) && params().get('seller') === SCENE.seller_id && params().get('view') === 'scene'],
      ['Product', '?surface=web&view=product&seller=DS-01&product=DS-01-P01', async () => (await screen()) === 'product' && (await text()).includes(P['DS-01-P01'].name)],
      ['Product, Seller from the record', '?surface=web&product=DS-01-P01', async () => (await screen()) === 'product' && params().get('seller') === 'DS-01'],
      ['Seller profile', '?surface=web&view=seller&seller=DS-12', async () => (await screen()) === 'seller' && (await text()).includes(S['DS-12'].name)],
    ]
    for (const [label, query, check] of routes) {
      await open(query)
      t.ck(`direct URL, ${label}: opens that Buyer screen (${query})`, await check(), (await text()).slice(0, 120))
      const url = page.url()
      await page.reload({ waitUntil: 'networkidle' }); await settle(500)
      t.ck(`refresh on ${label}: the same screen at the same address`, page.url() === url && await check(), { url, now: page.url() })
    }
    // in-app navigation writes the address; Back/Forward walk it
    await open('?surface=web')
    const h0 = await hlen()
    await click(app().getByRole('button', { name: /^Explore the Scene: / }), 450)
    const sceneId = params().get('scene')
    t.ck('opening a Scene pushes ?surface=web&view=scene&seller=&scene=', (await screen()) === 'post' && params().get('view') === 'scene' && SC[sceneId]?.seller_id === params().get('seller') && (await hlen()) === h0 + 1, page.url())
    await click(app().getByRole('list', { name: 'Products in this Scene' }).getByRole('button'), 300)
    const picked = params().get('product')
    t.ck('choosing a Product in the Scene names it in the address without a new history entry', !!picked && SC[sceneId].product_ids.includes(picked) && (await hlen()) === h0 + 1, page.url())
    await click(app().getByRole('button', { name: 'View Product' }), 450)
    t.ck('View Product pushes the Product address', (await screen()) === 'product' && params().get('view') === 'product' && params().get('product') === picked && (await hlen()) === h0 + 2)
    await page.goBack(); await settle(500)
    t.ck('browser Back returns to the Scene with the same Product selected', (await screen()) === 'post' && params().get('scene') === sceneId && (await app().getByRole('list', { name: 'Products in this Scene' }).getByRole('button', { pressed: true }).count()) === 1)
    await page.goBack(); await settle(500)
    t.ck('browser Back again returns to Home', (await screen()) === 'feed' && params().get('view') === 'home')
    await page.goForward(); await settle(500)
    t.ck('browser Forward reopens the Scene', (await screen()) === 'post' && params().get('scene') === sceneId)
    await click(app().getByRole('button', { name: 'Back', exact: true }), 400)
    t.ck('the in-app Back button also works (Home) and writes the address', (await screen()) === 'feed' && params().get('view') === 'home')
    await click(app().locator('nav').getByRole('button', { name: 'Shop', exact: true }), 400)
    t.ck('the Shop tab opens Search at ?view=search', (await screen()) === 'search' && params().get('view') === 'search' && !params().has('q'))
    const input = () => app().locator('input').first()
    await input().fill('d'); await settle(300)
    const h1 = await hlen()
    await input().fill('dress'); await settle(400)
    t.ck('typing rewrites the address in place (q=dress, no history spam)', params().get('q') === 'dress' && (await hlen()) === h1)
    await click(app().getByRole('tab', { name: /^products/i }), 300)
    await click(app().locator('.overflow-y-auto button').filter({ hasText: /ETB/ }), 450)
    t.ck('a result opens its Product (pushed)', (await screen()) === 'product' && params().get('view') === 'product')
    await page.goBack(); await settle(500)
    t.ck('Back restores Search with the query', (await screen()) === 'search' && (await input().inputValue()) === 'dress' && params().get('q') === 'dress')
    await input().fill(''); await settle(300)
    t.ck('clearing the query returns to the landing and drops q', !params().has('q') && (await app().locator('[data-search-landing]').count()) === 1)
    // leaving for another section drops the address; a refresh then returns to the Master Demo
    await open('?surface=web&view=product&product=DS-01-P01')
    await t.section('03 Company Website'); await settle(500)
    t.ck('leaving for another section drops the public address', !params().has('surface') && (await main().getAttribute('data-section')) === '03-website')

    // ---- crafted links: never reach hidden content ----
    const draft = draftProducts[0]
    const crafted = [
      ['Suspended Seller', '?surface=web&view=seller&seller=DS-23', S['DS-23'].name],
      ['Draft Seller', '?surface=web&view=seller&seller=DS-11', S['DS-11'].name],
      ['Suspended Seller Product, no Seller named', '?surface=web&product=DS-23-P01', P['DS-23-P01'].name],
      ['Draft Product', `?surface=web&view=product&seller=${draft.seller_id}&product=${draft.product_id}`, draft.name],
      ['Private Scene', '?surface=web&view=scene&seller=DS-01&scene=DS-01-S03', SC['DS-01-S03'].title],
      ['Draft Scene', '?surface=web&scene=DS-01-S07', SC['DS-01-S07'].title],
      ['Archived Scene', '?surface=web&view=scene&seller=DS-10&scene=DS-10-S06', SC['DS-10-S06'].title],
      ['Moderation-restricted Scene', '?surface=web&view=scene&seller=DS-06&scene=DS-06-S05', SC['DS-06-S05'].title],
      ['Suspended Seller Scene', '?surface=web&scene=DS-23-S01', SC['DS-23-S01'].title],
      ['a Scene of another Seller', '?surface=web&view=scene&seller=DS-01&scene=DS-02-S03', ''],
      ['a Product of another Seller', '?surface=web&view=product&seller=DS-02&product=DS-01-P01', ''],
      ['a Product not in the Scene', '?surface=web&view=scene&seller=DS-02&scene=DS-02-S03&product=DS-02-P01', ''],
      ['an unknown Seller', '?surface=web&view=seller&seller=DS-99', 'DS-99'],
      ['a prototype-key id', '?surface=web&view=product&product=constructor', ''],
      ['an unknown collection', '?surface=web&view=collection&collection=ADCOL-99', ''],
      ['a malformed id', '?surface=web&view=product&product=%3Cscript%3E', 'script'],
      ['an unknown view', '?surface=web&view=admin', ''],
      ['a scene view naming no Scene', '?surface=web&view=scene&seller=DS-01', ''],
    ]
    for (const [label, query, name] of crafted) {
      await open(query)
      const body = await text()
      t.ck(`crafted link, ${label}: "This page is not available", nothing of the record`, (await screen()) === 'unavailable' && /This page is not available/.test(body) && (!name || !body.includes(name)) && page.url().includes(query.replace(/^\?/, '').split('&')[0]), body.slice(0, 120))
    }
    t.ck('the unavailable state keeps the crafted address (a refresh shows it again)', params().get('view') === 'scene' && (await screen()) === 'unavailable')
    await click(app().getByRole('button', { name: 'Search Adulis' }), 400)
    t.ck('"Search Adulis" opens the Buyer Search', (await screen()) === 'search' && params().get('view') === 'search')
    await open('?surface=web&view=seller&seller=DS-23'); await click(app().getByRole('button', { name: 'Adulis Home' }), 400)
    t.ck('"Adulis Home" opens the Buyer Home', (await screen()) === 'feed' && params().get('view') === 'home')

    // ---- 5. Install prompts for every account action; nothing stored ----
    await open('?surface=web')
    const browseStart = await w.storage()
    const expectPrompt = async (label, button, message) => {
      const pre = await w.storage(), before = await screen()
      await click(button, 300)
      const dlg = page.getByRole('dialog', { name: 'Install Adulis' })
      const shown = (await dlg.count()) === 1
      const msg = shown ? (await dlg.locator('[data-install-message]').innerText()).trim() : ''
      const body = shown ? await dlg.innerText() : ''
      const box = shown ? await dlg.boundingBox() : null, colBox = await col().boundingBox()
      const clean = shown && (await dlg.locator('a, [href]').count()) === 0 && !FAKE.test(body) && JSON.stringify(await dlg.getByRole('button').allInnerTexts()) === '["Not now"]'
      t.ck(`${label}: Install prompt "${message}", only "Not now", no store link or fake install, inside the column`, shown && msg === message && clean && !!box && Math.abs(box.x - colBox.x) <= 1 && Math.abs(box.width - colBox.width) <= 1, { msg, body: body.slice(0, 160) })
      await click(dlg.getByRole('button', { name: 'Not now' }), 250)
      t.ck(`${label}: dismissed, the same screen, browser storage byte-identical`, (await dlg.count()) === 0 && (await screen()) === before && (await w.storage()) === pre)
    }
    const unit = () => app().locator('#home-channel-panel')
    await expectPrompt('Home Like', unit().getByRole('button', { name: 'Like', exact: true }), 'Install Adulis to like Scenes')
    await expectPrompt('Home Save', unit().getByRole('button', { name: 'Save', exact: true }), 'Install Adulis to save')
    await expectPrompt('Home Follow', unit().getByRole('button', { name: 'Follow', exact: true }), 'Install Adulis to follow sellers')
    await expectPrompt('Home Notifications', app().locator('[data-home-actions]').getByRole('button', { name: 'Notifications' }), 'Install Adulis to see notifications')
    await expectPrompt('Guest strip', app().getByRole('button', { name: 'Install Adulis to save' }), 'Install Adulis to save')
    await click(unit().getByRole('button', { name: 'More options' }), 300)
    await expectPrompt('More > Not interested', app().getByRole('button', { name: 'Not interested in this content' }), "Install Adulis to hide content you're not interested in")
    await click(unit().getByRole('button', { name: 'More options' }), 300)
    await expectPrompt('More > Report', app().getByRole('button', { name: 'Report', exact: true }), 'Install Adulis to report this Scene')
    await expectPrompt('Saved tab', app().locator('nav').getByRole('button', { name: 'Saved' }), 'Install Adulis to save')
    await expectPrompt('Orders tab', app().locator('nav').getByRole('button', { name: 'Orders' }), 'Install Adulis to start ordering and track your orders')
    await expectPrompt('You tab', app().locator('nav').getByRole('button', { name: 'You' }), 'Install Adulis to see your profile')
    await click(app().getByRole('tab', { name: 'Following' }), 300)
    t.ck('Following (no account): an install message, never a demo Buyer\'s followed Sellers', /Install Adulis to see Scenes from Sellers you follow/.test(await text()) && (await unit().getByRole('button', { name: /^Explore the Scene: / }).count()) === 0)
    await expectPrompt('Following', app().getByRole('button', { name: 'Install Adulis', exact: true }), 'Install Adulis to see Scenes from Sellers you follow')
    await click(app().getByRole('tab', { name: 'For You' }), 300)
    // Share: the public link
    await click(unit().getByRole('button', { name: 'Share', exact: true }), 300)
    const shareUrl = async () => new URL(await page.locator('[data-share-url]').inputValue())
    let u = await shareUrl()
    t.ck('Scene Share: the public Scene link (surface=web&view=scene&seller=&scene=)', u.searchParams.get('surface') === 'web' && u.searchParams.get('view') === 'scene' && !!SC[u.searchParams.get('scene')] && u.origin + u.pathname === new URL(page.url()).origin + new URL(page.url()).pathname, u.href)
    await page.keyboard.press('Escape'); await settle(200)
    await open(`?surface=web&view=scene&seller=${SCENE.seller_id}&scene=${SCENE.scene_id}`)
    const sb = await w.storage()
    await expectPrompt('Scene Chat', app().getByRole('button', { name: 'Chat', exact: true }), 'Install Adulis to chat with sellers')
    await click(app().getByRole('button', { name: 'Reviews', exact: true }), 350)
    t.ck('Scene Reviews are public reading (no install prompt, nothing stored)', (await page.getByRole('dialog', { name: 'Install Adulis' }).count()) === 0 && (await w.storage()) === sb)
    await page.keyboard.press('Escape'); await settle(200)
    await open('?surface=web&view=product&seller=DS-01&product=DS-01-P01')
    await expectPrompt('Product Save', app().getByRole('button', { name: 'Save', exact: true }), 'Install Adulis to save')
    await expectPrompt('Product Ask Seller', app().getByRole('button', { name: 'Ask Seller' }), 'Install Adulis to chat with sellers')
    await expectPrompt('Product Add to Cart (no public Cart or checkout)', app().getByRole('button', { name: 'Add to Cart' }), 'Install Adulis to add this Product to your Cart')
    await click(app().getByRole('button', { name: 'Share', exact: true }), 300)
    u = await shareUrl()
    t.ck('Product Share: the public Product link', u.searchParams.get('view') === 'product' && u.searchParams.get('product') === 'DS-01-P01' && u.searchParams.get('seller') === 'DS-01', u.href)
    await page.keyboard.press('Escape'); await settle(200)
    await open('?surface=web&view=seller&seller=DS-02')
    await expectPrompt('Seller Follow', app().getByRole('button', { name: 'Follow', exact: true }), 'Install Adulis to follow sellers')
    await expectPrompt('Seller Message', app().getByRole('button', { name: 'Message', exact: true }), 'Install Adulis to chat with sellers')
    await click(app().getByRole('button', { name: 'Share', exact: true }), 300)
    u = await shareUrl()
    t.ck('Seller Share: the public Seller link', u.searchParams.get('view') === 'seller' && u.searchParams.get('seller') === 'DS-02', u.href)
    await page.keyboard.press('Escape'); await settle(200)
    t.ck('after the full public browse (Home, prompts, Following, Scene, Reviews, Product, Seller, Share) browser storage is byte-identical', (await w.storage()) === browseStart)
    t.ck('no request left the app (no tracking, install or store service)', t.requests.every(h => ['127.0.0.1', 'localhost', 'fonts.googleapis.com', 'fonts.gstatic.com', 'images.unsplash.com'].includes(h.split(':')[0])))

    // ---- 6. No private data ----
    const seen = []
    for (const query of ['?surface=web', '?surface=web&view=search', '?surface=web&view=seller&seller=DS-02', `?surface=web&view=scene&seller=${SCENE.seller_id}&scene=${SCENE.scene_id}`]) { await open(query); seen.push(await text()) }
    const all = seen.join('\n')
    const leaks = BUYER_WORDS.filter(word => new RegExp(`(^|[^A-Za-z])${word.replace(/[.*+?^${}()|[\]\\@]/g, '\\$&')}([^A-Za-z]|$)`).test(all))
    t.ck('no demo Buyer name or handle appears in the public Buyer', leaks.length === 0, leaks)
    t.ck('no recent searches (a seeded private query) and no Recent searches section', !all.includes(PRIVATE_QUERY) && (await page.locator('[data-recent-searches]').count()) === 0)
    await open('?surface=web&view=seller&seller=DS-02')
    t.ck('a Seller the seeded demo Buyer follows shows "Follow", not "Following"', (await app().getByRole('button', { name: 'Follow', exact: true }).count()) === 1)

    // ---- legacy dataset ----
    await page.goto(BASE + '?dataset=legacy&surface=web&view=home', { waitUntil: 'networkidle' }); await settle(600)
    t.ck('?dataset=legacy boots the public Buyer on its Home', (await screen()) === 'feed' && params().get('dataset') === 'legacy')
    await click(app().locator('nav').getByRole('button', { name: 'Shop', exact: true }), 400)
    t.ck('legacy: navigation keeps ?dataset=legacy in the address and shows no zero-results preview', params().get('dataset') === 'legacy' && params().get('view') === 'search' && !/Preview zero-results/.test(await text()))
  })
}
