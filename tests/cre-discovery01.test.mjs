// CRE-DISCOVERY-01 (Batch 29G): Buyer and public Creator / Promotion discovery through the REAL app, marketplace dataset, 1440x900, 390x844 and 390x667.
//   A. Ordinary Mobile Buyer, signed in as BY-01 (founder Creator package: follows CRE-01, CRE-03, CRE-05; likes CRE-01-PR01 and CRE-03-PR01; both saved in the
//      default Saved Collection):
//      typed Search (Creators and Promotions only when public), Creator profile follow / unfollow, Promotion like / unlike / save / unsave in private
//      Collections, registered destinations (Product, Scene, Seller, Seller chatbot) carrying the referral seam, external business outbound warning,
//      Following typed items, a Promotion turning Private -> tombstone in Collections and gone from Search, For You experiment off (no placement) and on
//      (cap 1 per 20 served units, never adjacent, Scene units unchanged).
//   B. Public browser Buyer (Guest): creator / promotion routes incl. refresh and Back/Forward, the short /c/ path (the Creator-mode Share link), unavailable
//      ids (expired, Private, restricted, suspended, pending, unknown, malformed) without leakage, Install prompts for follow / like / save / chat with
//      browser storage byte-identical, stable Promotion share link, no experiment control.
// Geometry: no horizontal page overflow, the five Search tabs reachable inside their own row, detail actions inside the app column, bottom navigation on screen.
import { readFileSync } from 'node:fs'
import { suite, BASE } from './harness.mjs'

const EV = process.env.EVIDENCE_DIR // optional screenshots
const FX = JSON.parse(readFileSync(new URL('../src/creator/data/fixtures.json', import.meta.url), 'utf8'))
const rev = id => { const p = FX.promotions.find(x => x.promotion_id === id); return FX.promotion_revisions.find(r => r.promotion_id === id && r.revision_no === p.current_revision) }

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 390, height: 667 }]) {
  await suite('cre-discovery01', viewport, async (page, t) => {
    const settle = ms => t.settle(ms ?? 350)
    const shot = async name => { if (EV) await page.screenshot({ path: `${EV}/${name}-${viewport.width}x${viewport.height}.png` }) }
    const frame = () => page.locator('.phone-frame')
    const body = () => page.locator('[data-referral-promotion], [data-referral-source]').first()
    const appBody = () => page.locator('.phone-frame > div:last-child > div').first()
    const click = async (loc, ms = 350) => { await loc.first().click(); await page.mouse.move(1, 1); await settle(ms) }
    const back = () => click(page.getByRole('button', { name: 'Back', exact: true }))
    const navBtn = name => page.locator('nav').last().getByRole('button', { name, exact: true })
    // Detail screens have no bottom navigation: Back until a tab's root screen shows it again (the Buyer's own history).
    const toRoot = async () => { for (let i = 0; i < 6 && !(await navBtn('Home').isVisible().catch(() => false)); i++) await back() }
    const store = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('adulis.seller-workspace.v1:marketplace') ?? '{}')?.buyers?.['marketplace|mvp|BY-01'] ?? {})
    // CRE-ATTR-01: the referral attribution log (session measurement, not Buyer or account state) is left out; account actions must change nothing else.
    const storage = () => page.evaluate(() => JSON.stringify([Object.entries(sessionStorage).filter(([k]) => !k.endsWith('|attribution')).sort(), Object.entries(localStorage).sort()]))
    const noOverflow = async label => t.ck(`${label}: no horizontal page overflow`, await page.evaluate(() => { const m = document.querySelector('main.app-main'); return !m || m.scrollWidth <= m.clientWidth + 1 }))
    const search = async q => {
      const box = page.getByPlaceholder('Search Products, Scenes, Sellers')
      await box.fill(q); await settle(400)
    }
    const hook = a => page.evaluate(x => window.__ADULIS_CREATOR__.act(x), a)

    // ======================= A. Ordinary Mobile Buyer (signed in, BY-01) =======================
    await t.open()
    await t.section('05 Mobile — Buyer')
    await click(page.getByRole('button', { name: 'Explore as guest' }))
    await page.getByLabel('Buyer account (prototype)').selectOption('BY-01'); await settle(600)

    // -- For You experiment OFF (default): Scene-only, no Creator placement --
    const exp = page.locator('[data-fyp-experiment]')
    t.ck('For You experiment switch exists in the prototype controls and is OFF by default', (await exp.count()) === 1 && !(await exp.isChecked()))
    const units = () => page.locator('#home-channel-panel article[data-feed-item]')
    const offUnits = await units().evaluateAll(a => a.map(e => e.getAttribute('aria-label')))
    t.ck('For You OFF: no Creator placement at all', (await page.locator('[data-fyp-placement]').count()) === 0 && offUnits.length > 20, offUnits.length)

    // -- For You experiment ON: cap 1/20, never adjacent, units unchanged --
    await exp.check(); await settle(500)
    const layout = await page.evaluate(() => {
      const panel = document.querySelector('#home-channel-panel [class*="overflow-y-auto"]') ?? document.querySelector('#home-channel-panel')
      const out = []; let unit = -1
      for (const el of panel.querySelectorAll('article[data-feed-item], [data-fyp-placement]')) { if (el.matches('article')) unit++; else out.push(unit + 1) }
      return { placedBefore: out, units: [...panel.querySelectorAll('article[data-feed-item]')].map(e => e.getAttribute('aria-label')) }
    })
    const placed = layout.placedBefore
    t.ck('For You ON: the Scene units are exactly the same, in the same order (Scene remains the unit)', JSON.stringify(layout.units) === JSON.stringify(offUnits))
    t.ck('For You ON: at least one Creator placement, at most one per 20 served units', placed.length >= 1 && new Set(placed.map(i => Math.floor(i / 20))).size === placed.length && placed.length <= Math.ceil(layout.units.length / 20), placed)
    t.ck('For You ON: placements are never adjacent', placed.every((i, k) => k === 0 || i - placed[k - 1] >= 2), placed)
    const firstPlacement = page.locator('[data-fyp-placement]').first()
    const placedPromo = await firstPlacement.getAttribute('data-fyp-placement')
    t.ck('For You ON: every attribution names a Scene-led registered Promotion (never Product-only or external)', (await page.locator('[data-fyp-placement]').evaluateAll(e => e.map(x => x.getAttribute('data-fyp-placement')))).every(id => { const r = rev(id); return r.target_kind === 'REGISTERED_SELLER' && r.registered.targets.some(x => x.type === 'SCENE') }))
    await firstPlacement.scrollIntoViewIfNeeded()
    await shot('fyp-on')
    await click(firstPlacement.getByRole('button', { name: 'View Promotion' }))
    t.ck('For You attribution opens the Promotion (referral source FYP)', (await page.locator(`[data-promotion-id="${placedPromo}"]`).count()) === 1 && (await body().getAttribute('data-referral-source')) === 'FYP')
    await back()
    await exp.uncheck(); await settle(400)
    t.ck('For You OFF again: no placement', (await page.locator('[data-fyp-placement]').count()) === 0)

    // -- typed Search --
    await click(navBtn('Shop'))
    await search('amira')
    const tabs = page.getByRole('tablist', { name: 'Result types' })
    t.ck('Search has five typed tabs (Top, Products, Scenes, Sellers, Creators)', (await tabs.getByRole('tab').allInnerTexts()).map(x => x.replace(/\s*\d+$/, '').toLowerCase()).join() === 'top,products,scenes,sellers,creators')
    const tabGeo = await tabs.evaluate(el => { const r = el.getBoundingClientRect(); const last = el.lastElementChild.getBoundingClientRect(); return { scroller: el.scrollWidth <= el.clientWidth + 1 || getComputedStyle(el).overflowX === 'auto', right: r.right, vw: innerWidth, lastW: last.width } })
    t.ck('Search tabs: the row fits or scrolls inside itself (every tab reachable, none squeezed to nothing)', tabGeo.scroller && tabGeo.right <= tabGeo.vw + 1 && tabGeo.lastW > 40, tabGeo)
    await noOverflow('Search with Creators tab')
    t.ck('Top results list Creators and Promotions headings', /Creators/.test(await appBody().innerText()) && /Promotions/.test(await appBody().innerText()))
    await click(tabs.getByRole('tab', { name: /^creators/i }))
    t.ck('Creators tab: Amira (CRE-01) as a Creator result', (await page.locator('[data-creator-result="amira-creator-demo"]').count()) === 1)
    t.ck('Creators tab: Promotions as their own typed results, each public', (await page.locator('[data-result-type="promotions"] [data-promotion-card]').evaluateAll(e => e.map(x => x.getAttribute('data-promotion-card')))).every(id => ['CRE-01-PR01', 'CRE-01-PR02', 'CRE-01-PR06'].includes(id)))
    await search('elias')
    t.ck('Search: a suspended Creator (CRE-08 Elias) never appears', (await page.locator('[data-creator-result]').count()) === 0)
    await search('complaint')
    t.ck('Search: a restricted Promotion (CRE-08-PR02) never appears', (await page.locator('[data-promotion-card="CRE-08-PR02"]').count()) === 0)
    await search('mikael')
    t.ck('Search: a pending Creator (CRE-06 Mikael, exactly 25,000) never appears', (await page.locator('[data-creator-result]').count()) === 0)

    // -- Creator profile: follow / unfollow --
    await search('amira'); await click(tabs.getByRole('tab', { name: /^creators/i }))
    await click(page.locator('[data-creator-result="amira-creator-demo"]'))
    const follow = () => page.locator('[data-follow-creator]')
    t.ck('Creator profile opens with the badge, bio and pinned Promotions first', (await page.locator('[data-creator-profile="amira-creator-demo"]').count()) === 1 && (await page.locator('[data-creator-badge]').count()) === 1 && (await page.locator('[data-creator-promotions] [data-promotion-card]').first().getAttribute('data-promotion-card')) === 'CRE-01-PR01')
    t.ck('seeded follow: BY-01 follows CRE-01', (await follow().getAttribute('data-follow-creator')) === 'on')
    await click(follow())
    t.ck('Unfollow: off, stored in the Buyer session store (seed untouched)', (await follow().getAttribute('data-follow-creator')) === 'off' && (await store()).creatorFollows?.['CRE-01'] === false)
    await click(follow())
    t.ck('Follow again: on', (await follow().getAttribute('data-follow-creator')) === 'on' && (await store()).creatorFollows?.['CRE-01'] === true)
    t.ck('No Creator chat or review control on the profile', (await appBody().getByRole('button', { name: /chat|message|review/i }).count()) === 0)
    await noOverflow('Creator profile')
    await shot('creator-profile')

    // -- Promotion detail: like / save, labels, destinations --
    await click(page.locator('[data-creator-promotions] [data-promotion-card="CRE-01-PR01"] button'))
    const like = () => page.locator('[data-like-promotion]'), save = () => page.locator('[data-save-promotion]')
    t.ck('Promotion detail from the profile (referral source CREATOR_PROFILE)', (await page.locator('[data-promotion-id="CRE-01-PR01"]').count()) === 1 && (await body().getAttribute('data-referral-source')) === 'CREATOR_PROFILE')
    t.ck('Official partnership label and Paid disclosure shown', (await page.locator('[data-promotion-detail] [data-promotion-label]').first().getAttribute('data-promotion-label')) === 'OFFICIAL_PARTNERSHIP' && /Disclosure: Paid partnership/.test(await appBody().innerText()))
    t.ck('seeded like: BY-01 likes CRE-01-PR01; no Like count is shown', (await like().getAttribute('data-like-promotion')) === 'on' && !/\d+\s+likes?/i.test(await appBody().innerText()))
    await click(like())
    t.ck('Unlike: off and stored', (await like().getAttribute('data-like-promotion')) === 'off' && (await store()).promotionLikes?.['CRE-01-PR01'] === false)
    await click(like())
    t.ck('Like again: on', (await like().getAttribute('data-like-promotion')) === 'on')
    t.eq('seeded save: BY-01 saved CRE-01-PR01 in the default Saved Collection', await save().getAttribute('data-save-promotion'), 'on')
    await click(save())
    t.eq('Unsave: off', await save().getAttribute('data-save-promotion'), 'off')
    await click(save())
    const cols = (await store()).collections ?? []
    t.ck('Save again: the Promotion is in the default Saved Collection as a promotion: key (Products and Scenes untouched)', (await save().getAttribute('data-save-promotion')) === 'on' && cols.find(c => c.isDefault)?.items.includes('promotion:CRE-01-PR01'))
    const actions = await page.locator('[data-promotion-detail] [role="group"][aria-label="Promotion actions"] button').evaluateAll(b => b.map(x => { const r = x.getBoundingClientRect(); return [r.left, r.right, r.height] }))
    const col = await appBody().boundingBox()
    // CRE-OPS-01: Like, Save, Share and Report (four actions)
    const minH = viewport.width <= 640 ? 44 : 32 // the phone touch-size rule (index.css) applies at phone widths only
    t.ck(`Promotion actions sit inside the app column and are at least ${minH} px tall`, actions.length === 4 && actions.every(([l, r, h]) => l >= col.x - 1 && r <= col.x + col.width + 1 && h >= minH), { actions, col })
    t.ck('Registered destination: no Add to Cart on the Promotion itself', (await appBody().getByRole('button', { name: /add to cart|order/i }).count()) === 0)
    await shot('promotion-registered')
    // Product target
    const target = rev('CRE-01-PR01').registered.targets
    const productTarget = target.find(x => x.type === 'PRODUCT').id, sceneTarget = target.find(x => x.type === 'SCENE').id
    await click(page.locator(`[data-target="PRODUCT:${productTarget}"] button`))
    t.ck('Product target opens the original Seller Product, carrying the referral seam (CRE-01-PR01)', (await page.locator('[data-referral-promotion="CRE-01-PR01"]').count()) === 1 && (await frame().getByRole('button', { name: /Ask Seller/i }).count()) >= 1)
    await back()
    t.ck('Back returns to the Promotion', (await page.locator('[data-promotion-id="CRE-01-PR01"]').count()) === 1)
    await click(page.locator(`[data-target="SCENE:${sceneTarget}"] button`))
    t.ck('Scene target opens Explore the Scene', (await frame().getByText(/Explore the Scene|Tagged Products/i).count()) >= 1 || (await frame().locator('[data-scene-frame]').count()) >= 1)
    await back()
    await click(page.locator('[data-registered-destination] button').first())
    t.ck('Seller row opens the Seller profile', (await frame().getByRole('button', { name: /^Follow|^Following/ }).count()) >= 1)
    await back()
    await click(page.locator('[data-ask-seller]'))
    t.ck('Ask Seller opens the Seller conversation / chatbot (never a Creator chat)', (await frame().getByRole('textbox').count()) >= 1)
    await back()
    t.ck('Back from the chat returns to the Promotion', (await page.locator('[data-promotion-id="CRE-01-PR01"]').count()) === 1)
    await toRoot()

    // -- Collections: seeded Promotion save, then Private -> tombstone --
    await click(navBtn('Saved'))
    t.ck('Saved overview counts the two Promotions of the default Saved Collection', /2 Promotions/.test(await appBody().innerText()))
    await click(appBody().locator('button').filter({ hasText: /· 2 Promotions/ }))
    t.ck('seeded saves: CRE-01-PR01 and CRE-03-PR01 are in the default Saved Collection and shown while public', (await page.locator('[data-saved-promotion="CRE-03-PR01"][data-available="true"]').count()) === 1 && (await page.locator('[data-saved-promotion="CRE-01-PR01"][data-available="true"]').count()) === 1)
    const title3 = rev('CRE-03-PR01').title
    const w = await hook({ type: 'WITHDRAW', account: 'AC-CRE-03', promotion_id: 'CRE-03-PR01' }); await settle(400)
    t.ck('the Creator withdraws CRE-03-PR01 (Private) -> the Collection shows a tombstone that names nothing', w.ok && (await page.locator('[data-saved-promotion="CRE-03-PR01"][data-available="false"]').count()) === 1 && !(await appBody().innerText()).includes(title3))
    await click(page.locator('[data-saved-promotion="CRE-03-PR01"] [data-card-remove]'))
    t.ck('unsave is always possible: the tombstone can be removed', (await page.locator('[data-saved-promotion="CRE-03-PR01"]').count()) === 0)
    await toRoot(); await click(navBtn('Shop')); await search('soft colour')
    t.ck('the Private Promotion is gone from Search', (await page.locator('[data-promotion-card="CRE-03-PR01"]').count()) === 0)

    // -- Following: typed items --
    await click(navBtn('Home'))
    await click(page.getByRole('tab', { name: 'Following', exact: true }), 500)
    const fItems = await page.evaluate(() => [...document.querySelectorAll('#home-channel-panel article[data-feed-item], #home-channel-panel [data-following-item="promotion"]')].map(e => (e.matches('article') ? 'scene' : e.querySelector('[data-promotion-card]').getAttribute('data-promotion-card'))))
    const promosIn = fItems.filter(x => x !== 'scene')
    const followedPublic = FX.promotions.filter(p => ['CRE-01', 'CRE-03', 'CRE-05'].includes(p.creator_id) && p.state === 'ACTIVE' && p.promotion_id !== 'CRE-03-PR01').map(p => p.promotion_id)
    t.ck('Following: followed Creators\' public Promotions as typed items (CRE-01, CRE-03, CRE-05; withdrawn CRE-03-PR01 absent; never a Private, scheduled or pending one)', promosIn.length >= 4 && !promosIn.includes('CRE-03-PR01') && promosIn.every(id => followedPublic.includes(id)), fItems)
    t.ck('Following: Seller Scenes stay first (first four items are Scenes)', fItems.slice(0, 4).every(x => x === 'scene'), fItems.slice(0, 6))
    // -- external business --
    await click(page.locator('#home-channel-panel [data-promotion-card="CRE-01-PR06"] button'))
    t.ck('Following opens the Promotion (referral source FOLLOWING)', (await body().getAttribute('data-referral-source')) === 'FOLLOWING')
    const ext = page.locator('[data-external-business]')
    t.ck('External business: "Seller doesn\'t have an account on Adulis." and no Cart, chat or Seller destination', (await ext.count()) === 1 && /Seller doesn't have an account on Adulis\./.test(await ext.innerText()) && (await page.locator('[data-ask-seller], [data-registered-destination]').count()) === 0)
    t.ck('the founder external reference lists no phone number, so no Call button exists (only a contact that exists can be tapped)', (await ext.locator('[data-outbound="PHONE"]').count()) === 0)
    await click(ext.locator('[data-outbound="ADDRESS"]'))
    const warn = page.locator('[data-outbound-warning="ADDRESS"]')
    t.ck('Address shows the fictional address inside an outbound-contact warning, with no link to follow (nothing dialled or opened by the app)', (await warn.count()) === 1 && /leaving Adulis/.test(await warn.innerText()) && (await warn.locator('[data-outbound-go]').count()) === 0)
    await shot('promotion-external-warning')
    await click(page.getByRole('button', { name: 'Done' }))
    await click(ext.locator('[data-outbound="WEBSITE"]'))
    // STAB-005 (IR-088, BLK-PRES-C4): the fixture website is fictional, so the confirmation is simulated: a button, no link, nothing opened.
    const wl = page.locator('[data-outbound-warning="WEBSITE"] [data-outbound-go]')
    t.ck('Website: warning kept, the Continue control is an inert simulated button (no href, no anchor in the sheet)', (await wl.evaluate(e => e.tagName)) === 'BUTTON' && (await page.locator('[data-outbound-warning="WEBSITE"] a').count()) === 0 && /simulated/i.test(await wl.innerText()))
    const pagesBefore = page.context().pages().length, urlBefore = page.url()
    await click(wl)
    t.ck('Website: confirming shows the simulated result, opens no tab and keeps the address', (await page.locator('[data-outbound-simulated="WEBSITE"]').count()) === 1 && page.context().pages().length === pagesBefore && page.url() === urlBefore)
    await click(page.getByRole('button', { name: 'Done' }))
    await noOverflow('External Promotion')

    // ======================= B. Public browser Buyer (Guest) =======================
    const col2 = () => page.locator('.buyer-public')
    const pscreen = () => page.locator('[data-public-buyer]').getAttribute('data-public-screen')
    const openPublic = async q => { await page.goto(BASE + q, { waitUntil: 'networkidle' }); await settle(500) }
    await openPublic('c/amira-creator-demo')
    t.ck('short path /c/amira-creator-demo (the Creator-mode Share link) opens the public Creator profile, address rewritten to the app route', (await pscreen()) === 'creator' && new URL(page.url()).searchParams.get('view') === 'creator' && new URL(page.url()).searchParams.get('id') === 'amira-creator-demo' && new URL(page.url()).pathname === '/')
    t.ck('public: no For You experiment control and no prototype toolbar', (await page.locator('[data-fyp-experiment], .prototype-switch').count()) === 0)
    const before = await storage()
    const install = async (loc, message, label) => {
      await click(loc)
      const dlg = page.getByRole('dialog', { name: 'Install Adulis' })
      const msg = (await dlg.count()) ? (await dlg.locator('[data-install-message]').innerText()).trim() : ''
      t.ck(`public ${label}: Install prompt "${message}"`, msg === message, msg)
      if (await dlg.count()) await click(dlg.getByRole('button', { name: 'Not now' }), 250)
    }
    await install(page.locator('[data-follow-creator]'), 'Install Adulis to follow Creators', 'Follow Creator')
    await click(page.locator('[data-creator-promotions] [data-promotion-card="CRE-01-PR01"] button'))
    t.ck('public: Promotion detail opens with the same presentation', (await pscreen()) === 'promotion' && new URL(page.url()).searchParams.get('id') === 'cre-01-pr01' && (await page.locator('[data-promotion-detail="cre-01-pr01"]').count()) === 1)
    await install(page.locator('[data-like-promotion]'), 'Install Adulis to like Promotions', 'Like Promotion')
    await install(page.locator('[data-save-promotion]'), 'Install Adulis to save', 'Save Promotion')
    await install(page.locator('[data-ask-seller]'), 'Install Adulis to chat with sellers', 'Ask Seller')
    t.ck('public: browser storage is byte-identical after follow / like / save / chat attempts', (await storage()) === before)
    await click(page.locator('[data-share-promotion]'))
    const url = await page.locator('[data-share-url]').inputValue()
    t.ck('public: stable Promotion share link (public slug, no internal id)', /[?&]surface=web&view=promotion&id=cre-01-pr01$/.test(url) && !/CRE-01-PR01/.test(url), url)
    await page.keyboard.press('Escape'); await settle(250)
    await page.reload({ waitUntil: 'networkidle' }); await settle(500)
    t.ck('public: refresh reopens the same Promotion', (await pscreen()) === 'promotion' && (await page.locator('[data-promotion-detail="cre-01-pr01"]').count()) === 1)
    await page.goBack(); await settle(600)
    t.ck('public: browser Back returns to the Creator profile', (await pscreen()) === 'creator' && new URL(page.url()).searchParams.get('id') === 'amira-creator-demo')
    await page.goForward(); await settle(600)
    t.ck('public: Forward returns to the Promotion', (await pscreen()) === 'promotion')
    const colBox = await col2().boundingBox(), stage = await page.locator('[data-public-buyer]').boundingBox()
    t.ck('public: the Promotion column is the Buyer column (max 480 px, centred in its stage)', colBox.width <= 481 && Math.abs((colBox.x + colBox.width / 2) - (stage.x + stage.width / 2)) <= 2, { colBox, stage })
    await noOverflow('public Promotion')
    await shot('public-promotion')
    // registered destination in public: the Product page is the public Product route
    await click(page.locator(`[data-target="PRODUCT:${productTarget}"] button`))
    t.ck('public: a registered Product target opens the public Product route', (await pscreen()) === 'product' && new URL(page.url()).searchParams.get('product') === productTarget)

    // unavailable ids: nothing leaks
    const unavailable = [['view=promotion&id=cre-01-pr07', 'expired', rev('CRE-01-PR07').title], ['view=promotion&id=cre-01-pr05', 'Private', rev('CRE-01-PR05').title], ['view=promotion&id=cre-08-pr02', 'restricted', rev('CRE-08-PR02').title],
      ['view=creator&id=elias-creator-demo', 'suspended Creator', 'Elias'], ['view=creator&id=mikael-creator-demo', 'pending Creator', 'Mikael'], ['view=promotion&id=cre-99-pr01', 'unknown', null], ['view=promotion&id=CRE-01-PR01', 'internal id', rev('CRE-01-PR01').title], ['view=creator&id=%3Cx%3E', 'malformed', null]]
    for (const [q, label, secret] of unavailable) {
      await openPublic(`?surface=web&${q}`)
      const txt = await col2().innerText()
      t.ck(`public ${label} link: generic unavailable page, nothing named`, (await pscreen()) === 'unavailable' && /This page is not available/.test(txt) && (!secret || !txt.includes(secret)), { screen: await pscreen(), txt: txt.slice(0, 120) })
    }
    // the same session's Creator store: CRE-03-PR01 was withdrawn in part A, so its direct link is unavailable (no leak through direct links either)
    await openPublic('?surface=web&view=promotion&id=cre-03-pr01')
    t.ck('public: the Promotion withdrawn earlier in this session is unavailable by direct link', (await pscreen()) === 'unavailable' && !(await col2().innerText()).includes(rev('CRE-03-PR01').title))
    await openPublic('?surface=web&view=promotion&id=cre-05-pr01')
    t.ck('public: CRE-05-PR01 opens while public, as an explicit SHARED_LINK open (referral seam)', (await pscreen()) === 'promotion' && (await page.locator('[data-referral-source="SHARED_LINK"][data-referral-promotion="CRE-05-PR01"]').count()) === 1)
    await hook({ type: 'WITHDRAW', account: 'AC-CRE-05', promotion_id: 'CRE-05-PR01' }); await settle(400)
    t.ck('public: a Promotion that turns Private while open becomes the unavailable state at once', (await page.locator('[data-unavailable]').count()) === 1 && !(await col2().innerText()).includes(rev('CRE-05-PR01').title))
    await noOverflow('public unavailable')
  })
}
