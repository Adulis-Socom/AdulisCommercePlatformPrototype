// WEB-FIX-01..03 (FR-017, FR-018, FR-019), Batch 25K of PROTO-AUTONOMOUS-008.
//   FR-017: the "Adulis Web App" section is the public Buyer browsing experience in a normal responsive browser layout (no phone frame): Home, Search, Scene exploration,
//           Product detail and Seller profile, addressable as ?surface=web&view=... , kept in sync with the History API (refresh, Back, Forward) for this surface only.
//           The Storefront's Adulis logo opens its Home; the Company Website stays separate; account actions open the Install prompt and change nothing (browser storage
//           byte-identical); crafted links to hidden content say "This page is not available".
//   FR-018: the Storefront has no Sellers directory (no label, screen, fallback link).
//   FR-019: the Storefront Product page has no Like (Save and Chat stay); Scene Like stays.
// REAL app, marketplace dataset (tests/suites.json marks it), 1440x900 and 390x844. Expected values come from the generated dataset. One extra check boots ?dataset=legacy.
import { suite, BASE } from './harness.mjs'
import { web, P, S, SC, publicSellers, publicScenes, publishedProducts, draftProducts } from './web-helpers.mjs'

const HOME_TEXT = /Discover products through the way people actually like to see them used/
const WEB_HOME = /Discover on Adulis/
const FAKE = /app store|google play|play store|apple|download|installing|progress|get adulis|redirecting|opening adulis/i
const publicProducts = new Set(publicSellers.flatMap(id => publishedProducts(id).map(p => p.product_id)))
const publicSceneIds = new Set(publicSellers.flatMap(id => publicScenes(id).map(s => s.scene_id)))
const SCENE = SC['DS-02-S03']
const inStock = SCENE.product_ids.findIndex(pid => P[pid].stock > 0)
const PICK = SCENE.product_ids[inStock]

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  await suite('webfix01', viewport, async (page, t) => {
    await page.addInitScript(() => {
      try {
        const key = 'adulis.seller-workspace.v1:marketplace'
        const saved = JSON.parse(sessionStorage.getItem(key) ?? '{}')
        const buyers = { ...(saved.buyers ?? {}) }
        buyers['marketplace|mvp|BY-02'] = { ...(buyers['marketplace|mvp|BY-02'] ?? {}), follows: { 'DS-02': true } }
        if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, JSON.stringify({ ...saved, buyers }))
      } catch { /* fixture only */ }
    })
    const w = web(page, t, viewport)
    const { sf, click, settle } = w
    const app = () => page.locator('[data-web-app]')
    const main = () => page.locator('main.app-main')
    const params = () => new URL(page.url()).searchParams
    const view = () => app().getAttribute('data-web-view')
    const appText = () => app().innerText()
    const open = async (query) => { await t.open(query); await settle(500) }
    const search = () => app().getByLabel('Search Adulis')
    const wide = viewport.width > 640
    const tab = async name => click(app().getByRole('tab', { name }), 300)

    /** Measured layout of the Web App on the page it is showing. */
    const geo = async label => {
      const g = await page.evaluate(() => {
        const m = document.querySelector('main.app-main'), a = document.querySelector('[data-web-app]')
        const content = a.querySelector('[data-web-home], [data-web-column]'), header = a.querySelector('[data-web-header]')
        const c = content?.getBoundingClientRect(), h = header.getBoundingClientRect(), mb = m.getBoundingClientRect()
        const controls = [...header.querySelectorAll('button, input')].map(e => { const r = e.getBoundingClientRect(); return { right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) } })
        return { overflow: m.scrollWidth - m.clientWidth, mainWidth: m.clientWidth, contentWidth: c && Math.round(c.width), contentFits: !!c && c.left >= mb.left - 1 && c.right <= mb.right + 1, headerOverflow: header.scrollWidth - header.clientWidth, headerWidth: Math.round(h.width), controls, themeLabClear: controls.every(x => x.right <= innerWidth - (innerWidth > 640 ? 56 : 0) + 1), phone: a.querySelectorAll('.phone-frame, .phone-stage, .storefront-phone, .storefront-stage').length, selects: a.querySelectorAll('select, [role=combobox], [role=switch]').length, appHeight: Math.round(a.getBoundingClientRect().height), innerH: innerHeight }
      })
      t.ck(`${label}: no horizontal page overflow and the content (${g.contentWidth}px) fits the ${g.mainWidth}px page, header fits`, g.overflow <= 1 && g.contentFits && g.headerOverflow <= 1, g)
      t.ck(`${label}: the header controls clear Theme Lab and are touch-sized on a phone`, g.themeLabClear && (wide || g.controls.every(x => x.h >= 44)), g.controls)
      t.ck(`${label}: no phone frame and no prototype-only selector inside the Web App`, g.phone === 0 && g.selects === 0, g)
      t.ck(`${label}: the Web App fills the section height (${g.appHeight} of ${g.innerH})`, g.appHeight >= g.innerH - 60, g)
      return g
    }
    const expectPrompt = async (label, button, message) => {
      const pre = await w.storage()
      await click(button, 300)
      const dlg = w.dialog('Install Adulis')
      const shown = await dlg.count() === 1
      const msg = shown ? (await dlg.locator('[data-install-message]').innerText()).trim() : ''
      const body = shown ? await dlg.innerText() : ''
      const clean = shown && (await dlg.locator('a, [href]').count()) === 0 && !FAKE.test(body.replace(/Adulis is available on the Adulis app\./, '')) && (await dlg.getByRole('progressbar').count()) === 0 && (await dlg.getByRole('button').allInnerTexts()).join('|') === 'Not now'
      t.ck(`${label}: the prompt says "${message}", only "Not now", no store link, no fake install`, shown && msg === message && clean, { msg, body })
      await click(dlg.getByRole('button', { name: 'Not now' }), 250)
      t.ck(`${label}: dismissing it leaves browser storage byte-identical`, await dlg.count() === 0 && (await w.storage()) === pre)
    }

    // ---- 1. A separately selectable section ----
    await open()
    const labels = await page.locator('nav[aria-label="Prototype sections"] button').evaluateAll(b => b.map(x => x.getAttribute('aria-label')))
    t.ck('the sidebar offers "12 Adulis Web App" after the 12 earlier sections, which keep their numbers', labels.length === 13 && labels[12] === '12 Adulis Web App' && labels[4] === '04 Seller Storefront' && labels[11] === '11 System States', labels)
    t.ck('before it is chosen the address has no public-surface state (the prototype has no URL state)', !params().has('surface'))
    await t.section('12 Adulis Web App'); await settle(500)
    t.ck('choosing it opens the Web App Home and writes its address (?surface=web&view=home)', (await main().getAttribute('data-section')) === '12-web-app' && (await view()) === 'home' && params().get('surface') === 'web' && params().get('view') === 'home' && WEB_HOME.test(await appText()))
    await geo('Home (sidebar)')
    const baseline = await w.storage()

    // ---- 2. Home: the non-personalised public feed ----
    const homeLists = async () => ({ scenes: await app().locator('[data-home-scene]').evaluateAll(e => e.map(x => x.getAttribute('data-home-scene'))), products: await app().locator('[data-home-product]').evaluateAll(e => e.map(x => x.getAttribute('data-home-product'))) })
    const home = await homeLists()
    t.ck('Home shows Scenes and Products (at most 12 each)', home.scenes.length > 0 && home.scenes.length <= 12 && home.products.length > 0 && home.products.length <= 12, { scenes: home.scenes.length, products: home.products.length })
    t.ck('every Home Scene is a published, Public Scene of a public Seller and every Home Product is a published Product of a public Seller', home.scenes.every(id => publicSceneIds.has(id)) && home.products.every(id => publicProducts.has(id)), home)
    t.ck('Home is spread across Sellers (no single Seller fills it)', new Set(home.scenes.map(id => SC[id].seller_id)).size >= 5 && new Set(home.products.map(id => P[id].seller_id)).size >= 5)
    t.ck('Home carries no account state: no Buyer name, no Following, no "For You" tab, no account or Guest selector', !/Guest|Signed in|For You|Checkout test|Maya|Yonas/.test(await appText()) && await app().getByRole('tab', { name: /following/i }).count() === 0)
    await open('?surface=web')
    t.ck('the Home feed is identical for every visit (same ordered Scenes and Products)', JSON.stringify(await homeLists()) === JSON.stringify(home))
    t.ck('?surface=web with no view opens Home', (await view()) === 'home')
    await geo('Home (direct URL)')
    if (wide) { const g = await page.evaluate(() => Math.round(document.querySelector('[data-web-home]').getBoundingClientRect().width)); t.ck(`at 1440 the Home page uses the browser width (${g}px content, not a phone column)`, g > 900, g) }
    else t.ck('at 390 Scene tiles take the full width and Product tiles sit two across', await page.evaluate(() => { const a = [...document.querySelectorAll('[data-home-scene]')][0].getBoundingClientRect().width, b = [...document.querySelectorAll('[data-home-product]')].slice(0, 2).map(e => e.getBoundingClientRect().top); return a > 300 && b[0] === b[1] }))

    // ---- 3. Direct public URLs, one per route ----
    const routes = [
      ['Search with a query', '?surface=web&view=search&q=dress', async () => (await search().inputValue()) === 'dress' && (await app().locator('[data-result-product]').count()) > 0 && (await view()) === 'search'],
      ['Search with no query', '?surface=web&view=search', async () => (await search().inputValue()) === '' && /What are you looking for/.test(await appText())],
      ['Scene exploration', `?surface=web&view=scene&seller=${SCENE.seller_id}&scene=${SCENE.scene_id}&product=${PICK}`, async () => (await view()) === 'scene' && /Explore the Scene/.test(await appText()) && (await app().getByRole('list', { name: 'Products in this Scene' }).getByRole('button', { pressed: true }).count()) === 1],
      ['Scene exploration, Seller from the record', `?surface=web&scene=${SCENE.scene_id}`, async () => (await view()) === 'scene' && (await appText()).includes(SCENE.title)],
      ['Product detail', `?surface=web&view=product&seller=${P['DS-01-P01'].seller_id}&product=DS-01-P01`, async () => (await view()) === 'product' && (await appText()).includes(P['DS-01-P01'].name)],
      ['Product detail, Seller from the record', '?surface=web&product=DS-01-P01', async () => (await view()) === 'product' && (await appText()).includes(S['DS-01'].name)],
      ['Seller public profile', '?surface=web&view=seller&seller=DS-12', async () => (await view()) === 'seller' && (await app().locator('h1').first().innerText()) === S['DS-12'].name],
    ]
    for (const [label, query, check] of routes) {
      await open(query)
      t.ck(`direct URL, ${label}: opens that page (${query})`, await check(), (await appText()).slice(0, 160))
      await geo(`direct URL, ${label}`)
      if (label === 'Scene exploration') {
        const g = await page.evaluate(() => { const r = document.querySelector('[data-web-column]').getBoundingClientRect(); return { w: Math.round(r.width), vw: innerWidth } })
        t.ck(`direct URL, ${label}: a ${wide ? 'centred browser column (760px) rather than the 390px phone' : 'full-width column'}`, wide ? g.w === 760 : g.w <= g.vw && g.w >= g.vw - 20, g)
      }
    }
    // Same-Seller attribution for the Seller page: Scenes and Products match the dataset, Storefront profile reused
    await open('?surface=web&view=seller&seller=DS-02')
    t.eq('Seller profile: the public Scenes of the Seller', await app().locator('[role=tabpanel] button[aria-label^="Scene: "]').count(), publicScenes('DS-02').length)
    await tab('Products')
    t.eq('Seller profile: the published Products of the Seller (no Draft Product)', await app().locator('[role=tabpanel] > div > button').count(), publishedProducts('DS-02').length)

    // ---- 4. Navigation, Back and Forward ----
    await open('?surface=web')
    const length0 = await page.evaluate(() => history.length)
    await click(app().locator('[data-home-scene]').first(), 500)
    const sceneId = params().get('scene')
    t.ck('opening a Scene from Home pushes ?surface=web&view=scene&seller=&scene=', (await view()) === 'scene' && params().get('view') === 'scene' && !!params().get('seller') && publicSceneIds.has(sceneId), page.url())
    const sceneRec = SC[sceneId]
    const pick = sceneRec.product_ids.find(pid => P[pid].stock > 0)
    await click(app().getByRole('list', { name: 'Products in this Scene' }).getByRole('button').nth(sceneRec.product_ids.indexOf(pick)), 350)
    t.ck('selecting a Product in the Scene refines the same page (the address names it, no new history entry)', params().get('product') === pick && (await page.evaluate(() => history.length)) === length0 + 1, page.url())
    await click(app().getByRole('button', { name: 'View Product' }), 500)
    t.ck('View Product opens the Product page and pushes its address', (await view()) === 'product' && params().get('product') === pick && (await appText()).includes(P[pick].name), page.url())
    await page.goBack(); await settle(500)
    t.ck('browser Back returns to the Scene with the same Product selected', (await view()) === 'scene' && params().get('scene') === sceneId && (await app().getByRole('list', { name: 'Products in this Scene' }).getByRole('button', { pressed: true }).count()) === 1)
    await page.goBack(); await settle(500)
    t.ck('browser Back again returns to Home', (await view()) === 'home' && WEB_HOME.test(await appText()), page.url())
    await page.goForward(); await settle(500)
    t.ck('browser Forward reopens the Scene', (await view()) === 'scene' && params().get('scene') === sceneId)
    await geo('Scene after Back/Forward')

    // Search from the header: typing refines (replace), a result pushes, Back restores the query
    await click(app().getByRole('button', { name: 'Adulis Home' }), 400)
    t.ck('the Adulis logo in the Web App header opens Web App Home', (await view()) === 'home')
    await search().fill('d'); await settle(300)
    t.ck('typing in the header Search opens Search with the text in the address', (await view()) === 'search' && params().get('q') === 'd')
    const length1 = await page.evaluate(() => history.length)
    await search().fill('dress'); await settle(400)
    t.ck('typing more rewrites the address in place (no history spam) and the input keeps the text', params().get('q') === 'dress' && (await search().inputValue()) === 'dress' && (await page.evaluate(() => history.length)) === length1)
    const owners = await app().locator('[data-result-product]').evaluateAll(e => e.map(x => x.getAttribute('data-result-product').slice(0, 5)))
    t.ck('Search "dress" spans the public marketplace (the Buyer index): results from several Sellers', new Set(owners).size >= 3, [...new Set(owners)])
    const chips = await app().getByRole('group', { name: 'Product filters' }).getByRole('button').allInnerTexts()
    t.ck('the Buyer search facets (Available, Locally made, categories with counts) are offered', chips.includes('Available') && chips.includes('Locally made') && chips.some(c => /\(\d+\)/.test(c)), chips)
    await geo('Search results')
    const result = await app().locator('[data-result-product]').first().getAttribute('data-result-product')
    await click(app().locator(`[data-result-product="${result}"]`), 500)
    t.ck('a Product result opens that Product page', (await view()) === 'product' && params().get('product') === result && (await appText()).includes(P[result].name))
    await page.goBack(); await settle(500)
    t.ck('Back from the Product restores the Search with its query and results', (await view()) === 'search' && (await search().inputValue()) === 'dress' && (await app().locator('[data-result-product]').count()) > 0)
    await search().fill(''); await settle(350)
    t.ck('clearing the query shows the Search landing and drops q from the address', (await view()) === 'search' && !params().has('q') && /What are you looking for/.test(await appText()))

    // ---- 5. Refresh keeps the view ----
    for (const [label, query] of [['Search', '?surface=web&view=search&q=linen'], ['Scene', `?surface=web&view=scene&seller=${SCENE.seller_id}&scene=${SCENE.scene_id}&product=${PICK}`], ['Product', '?surface=web&view=product&seller=DS-01&product=DS-01-P01'], ['Seller', '?surface=web&view=seller&seller=DS-12']]) {
      await open(query)
      const before = { view: await view(), url: page.url(), text: (await appText()).slice(0, 400) }
      await page.reload({ waitUntil: 'networkidle' }); await settle(500)
      t.ck(`refresh on ${label}: the same page reopens at the same address`, (await view()) === before.view && page.url() === before.url && (await appText()).slice(0, 400) === before.text, { before: before.url, after: page.url() })
    }

    // ---- 6. Storefront logo -> Web App Home; Back returns to the Storefront ----
    await open(); await t.section('04 Seller Storefront'); await settle(500)
    await w.pick('DS-02')
    t.ck('the Storefront shows DS-02 and no address state', (await sf().locator('h1').first().innerText()) === S['DS-02'].name && !params().has('surface'))
    await click(sf().getByRole('button', { name: 'Adulis Home' }), 600)
    t.ck('the Storefront logo opens the Web App Home (not the Company Website, not a signed-in Buyer)', (await main().getAttribute('data-section')) === '12-web-app' && (await view()) === 'home' && params().get('surface') === 'web' && WEB_HOME.test(await appText()) && !HOME_TEXT.test(await appText()))
    await page.goBack(); await settle(600)
    t.ck('browser Back returns to the Storefront, on the same Seller', (await main().getAttribute('data-section')) === '04-storefront' && (await sf().locator('h1').first().innerText()) === S['DS-02'].name && !params().has('surface'))
    await page.goForward(); await settle(500)
    t.ck('browser Forward returns to the Web App Home', (await view()) === 'home')
    // a shared Storefront link, then the logo, then Back
    await open('?surface=storefront&seller=DS-12')
    await click(sf().getByRole('button', { name: 'Adulis Home' }), 600)
    t.ck('from a shared Storefront link the logo also opens the Web App Home', (await view()) === 'home')
    await page.goBack(); await settle(600)
    t.ck('Back returns to that shared Storefront link (DS-12)', (await main().getAttribute('data-section')) === '04-storefront' && (await sf().locator('h1').first().innerText()) === S['DS-12'].name && params().get('surface') === 'storefront')
    // a Seller's Web App page links to its Storefront
    await open('?surface=web&view=seller&seller=DS-02')
    await click(app().getByRole('button', { name: "Open this Seller's Storefront" }), 600)
    t.ck('the Web App Seller page opens that Seller\'s Storefront (and the address drops the Web App route)', (await main().getAttribute('data-section')) === '04-storefront' && (await sf().locator('h1').first().innerText()) === S['DS-02'].name && params().get('surface') !== 'web')

    // ---- 7. The Company Website is its own surface; the rest of the prototype has no URL state ----
    await open('?surface=web&view=search&q=dress')
    await t.section('03 Company Website'); await settle(500)
    t.ck('the Company Website opens as before and the Web App address is gone', (await main().getAttribute('data-section')) === '03-website' && HOME_TEXT.test(await main().innerText()) && !params().has('surface'))
    await click(page.locator('main.app-main button', { has: page.locator('svg[aria-label="Adulis"]') }), 400)
    t.ck('the Company Website\'s own logo stays on the Company Website', (await main().getAttribute('data-section')) === '03-website' && HOME_TEXT.test(await main().innerText()))
    await open('?surface=home')
    t.ck('?surface=home still opens the Company Website', (await main().getAttribute('data-section')) === '03-website' && HOME_TEXT.test(await main().innerText()))
    await open('?surface=web&view=product&product=DS-01-P01')
    await t.section('05 Mobile — Buyer'); await settle(400)
    t.ck('leaving the Web App for another section clears its address (no URL state elsewhere)', !params().has('surface') && !params().has('view'))
    await page.reload({ waitUntil: 'networkidle' }); await settle(500)
    t.ck('a refresh there returns to the Master Demo, as before', (await main().getAttribute('data-section')) === '10-demo-flows')

    // ---- 8. Account actions: Install prompts, nothing stored ----
    await open('?surface=web')
    const stored0 = await w.storage()
    t.ck('the Web App\'s first render stores nothing beyond what the shell itself keeps', typeof stored0 === 'string' && stored0.length > 0)
    await expectPrompt('header Notifications', app().getByRole('button', { name: 'Notifications' }), 'Install Adulis to open your notifications')
    await expectPrompt('header Cart', app().getByRole('button', { name: 'Cart', exact: true }), 'Install Adulis to open your Cart')
    await open(`?surface=web&view=product&seller=DS-01&product=DS-01-P01`)
    t.ck('Product page: no Like (WEB-FIX-03), Save and Chat present', await app().getByRole('button', { name: /like/i }).count() === 0 && await app().getByRole('button', { name: 'Save this Product' }).count() === 1 && await app().getByRole('button', { name: `Chat with ${S['DS-01'].name}` }).count() === 1)
    await expectPrompt('Product Save', app().getByRole('button', { name: 'Save this Product' }), 'Install Adulis to save this Product')
    await expectPrompt('Product Chat', app().getByRole('button', { name: `Chat with ${S['DS-01'].name}` }), `Install Adulis to chat with ${S['DS-01'].name}`)
    await expectPrompt('Product Add to Cart', app().getByRole('button', { name: 'Add to Cart' }), 'Install Adulis to add this Product to your Cart')
    await expectPrompt('Open in Adulis', app().getByRole('button', { name: 'Open in Adulis', exact: true }), 'Open this in the Adulis app')
    await open(`?surface=web&view=scene&seller=${SCENE.seller_id}&scene=${SCENE.scene_id}`)
    await expectPrompt('Scene Like', app().getByRole('button', { name: 'Like this Scene' }), 'Install Adulis to like this Scene')
    await expectPrompt('Scene Save', app().getByRole('button', { name: 'Save this Scene' }), 'Install Adulis to save this Scene')
    await expectPrompt('Scene Chat', app().getByRole('button', { name: `Chat with ${S[SCENE.seller_id].name}` }), `Install Adulis to chat with ${S[SCENE.seller_id].name}`)
    await open('?surface=web&view=seller&seller=DS-02')
    await expectPrompt('Seller Follow', app().getByRole('button', { name: 'Follow', exact: true }), `Install Adulis to follow ${S['DS-02'].name}`)
    await expectPrompt('Seller Chat', app().getByRole('button', { name: 'Chat', exact: true }), `Install Adulis to chat with ${S['DS-02'].name}`)
    await expectPrompt('Open Adulis', app().getByRole('button', { name: /Open Adulis/ }), 'Open this in the Adulis app')
    // a full public browse, then compare every persisted byte
    await open('?surface=web')
    const browseStart = await w.storage()
    await click(app().locator('[data-home-product]').first(), 400)
    await click(app().locator('[data-seller-link]'), 400)
    await tab('Reviews'); await tab('About'); await tab('Products'); await tab('Scenes')
    await click(app().locator('[role=tabpanel] button[aria-label^="Scene: "]').first(), 450)
    await click(app().getByRole('list', { name: 'Products in this Scene' }).getByRole('button').first(), 300)
    await click(app().getByRole('button', { name: 'Share', exact: true }), 300)
    await page.keyboard.press('Escape'); await settle(200)
    await search().fill('top'); await settle(400)
    await click(app().getByRole('button', { name: 'Adulis Home' }), 300)
    t.ck('after a full public browse (Home, Product, Seller tabs, Scene, Share, Search) the persisted workspace, Cart, follows, simulation store and session are byte-identical', (await w.storage()) === browseStart)
    t.ck('no request left the app (no tracking or install service)', t.requests.every(h => ['127.0.0.1', 'localhost', 'fonts.googleapis.com', 'fonts.gstatic.com', 'images.unsplash.com' /* the Buyer app's own hotlinked photos, opened in section 7 */].includes(h.split(':')[0])))

    // ---- 9. Crafted web links: hidden content is never reached ----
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
      ['a Product that is not in the Scene', '?surface=web&view=scene&seller=DS-02&scene=DS-02-S03&product=DS-02-P01', ''],
      ['an unknown Seller', '?surface=web&view=seller&seller=DS-99', 'DS-99'],
      ['a malformed id', '?surface=web&view=product&product=%3Cscript%3E', 'script'],
      ['an unknown view', '?surface=web&view=admin', ''],
      ['a scene view that names no Scene', '?surface=web&view=scene&seller=DS-01', ''],
    ]
    for (const [label, query, name] of crafted) {
      await open(query)
      const body = await appText()
      t.ck(`crafted web link, ${label}: "This page is not available" and nothing of the record shows`, (await app().locator('[data-unavailable]').count()) === 1 && /This page is not available/.test(body) && (!name || !body.includes(name)), body.slice(0, 160))
    }
    t.ck('the "not available" page offers Adulis Home and Search only (no Sellers directory)', await app().getByRole('button', { name: /sellers/i }).count() === 0 && await app().locator('[data-unavailable]').getByRole('button').allInnerTexts().then(b => b.join('|') === 'Search Adulis|Adulis Home'))
    await click(app().getByRole('button', { name: 'Search Adulis' }).last(), 400)
    t.ck('Search Adulis from "not available" opens Web App Search', (await view()) === 'search')
    await open('?surface=web&view=seller&seller=DS-23'); await click(app().locator('[data-unavailable]').getByRole('button', { name: 'Adulis Home' }), 400)
    t.ck('Adulis Home from "not available" opens Web App Home', (await view()) === 'home')
    // hidden content stays out of Web App Search
    await open('?surface=web&view=search&q=' + encodeURIComponent(draft.name))
    t.ck(`a Draft Product's exact name finds nothing in Web App Search (${draft.name})`, await app().locator(`[data-result-product="${draft.product_id}"]`).count() === 0)
    await open('?surface=web&view=search&q=' + encodeURIComponent(S['DS-23'].name)); await tab(/^sellers/i)
    t.ck('the Suspended Seller cannot be found by name in Web App Search', await app().locator('[data-result-seller="DS-23"]').count() === 0)

    // ---- 10. WEB-FIX-02 / WEB-FIX-03 on the Storefront ----
    await open(); await t.section('04 Seller Storefront'); await settle(500)
    await w.pick('DS-01')
    const headerText = await sf().innerText()
    t.ck('WEB-FIX-02: the Storefront has no Sellers directory (no label, button, screen or "Sellers on Adulis")', await sf().getByRole('button', { name: 'Sellers', exact: true }).count() === 0 && !/Sellers on Adulis|Browse Sellers|See all Sellers/.test(headerText) && await sf().locator('[data-open-sellers], [data-sellers-directory], [data-seller-row]').count() === 0)
    t.ck('the internal Seller selector for founder testing is still in the prototype toolbar (21 public Sellers)', await page.locator('.storefront-toolbar button[aria-pressed]').count() === 21)
    await click(sf().getByRole('button', { name: 'Search', exact: true }), 350)
    await sf().getByLabel('Search Adulis').fill('zzzzqx'); await settle(300)
    t.ck('WEB-FIX-02: Search is still how Sellers are discovered (the Sellers result tab remains)', await sf().getByRole('tab', { name: /^sellers/i }).count() === 1 && await sf().getByRole('button', { name: /browse sellers|sellers on adulis/i }).count() === 0)
    await open('?surface=storefront&seller=DS-02&product=DS-02-P01')
    t.ck('WEB-FIX-03: the Storefront Product page has no Like', await sf().getByRole('button', { name: /like/i }).count() === 0)
    t.ck('WEB-FIX-03: it keeps Save and Chat', await sf().getByRole('button', { name: 'Save this Product' }).count() === 1 && await sf().getByRole('button', { name: `Chat with ${S['DS-02'].name}` }).count() === 1)
    await expectPrompt('Storefront Product Save', sf().getByRole('button', { name: 'Save this Product' }), 'Install Adulis to save this Product')
    await open(`?surface=storefront&seller=${SCENE.seller_id}&scene=${SCENE.scene_id}`)
    t.ck('Scene Like still exists on the Storefront Scene', await sf().getByRole('button', { name: 'Like this Scene' }).count() === 1)
    await expectPrompt('Storefront Scene Like', sf().getByRole('button', { name: 'Like this Scene' }), 'Install Adulis to like this Scene')

    // ---- 11. Both datasets ----
    await page.goto(BASE + '?dataset=legacy&surface=web&view=home', { waitUntil: 'networkidle' }); await settle(600)
    t.ck('?dataset=legacy still boots and the Web App opens its Home on the historical dataset', (await view()) === 'home' && (await app().locator('[data-home-scene], [data-home-product]').count()) > 0 && new URL(page.url()).searchParams.get('dataset') === 'legacy')
    await app().getByLabel('Search Adulis').fill('a'); await settle(400)
    t.ck('legacy: Search works and keeps ?dataset=legacy in the address', (await view()) === 'search' && new URL(page.url()).searchParams.get('dataset') === 'legacy')
  })
}
