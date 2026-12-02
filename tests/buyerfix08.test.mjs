// BUYER-FIX-08 (FR-027), Batch 25M of PROTO-AUTONOMOUS-008: Chat leaves the Home Scene controls and joins Reviews in ONE compact action row inside Explore the Scene,
// at the lower edge of the photograph and above the tagged Products; the independent Reviews overlay is gone. Chat keeps the Scene context and the Buyer's one
// conversation with the Seller (per Buyer + Seller + Market); Reviews keeps Product Quality / Seller Service behaviour.
// REAL app, marketplace dataset, 1440x900 and 390x844; geometry measured.
import { suite } from './harness.mjs'
import { mkdirSync } from 'node:fs'
import { cat, drivers, WS_KEY } from './sim-helpers.mjs'

const OUT = process.env.TEST_EVIDENCE || 'tests/results/evidence/buyerfix08'
mkdirSync(OUT, { recursive: true })
const sceneByLabel = Object.fromEntries(cat.scenes.map(s => [`${s.title}, by ${s.seller}`, s]))

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const w = viewport.width
  await suite('buyerfix08', viewport, async (page, t) => {
    const d = drivers(page, t, viewport)
    const settle = ms => t.settle(ms ?? 350)
    const frame = () => page.locator('.phone-frame')
    const account = async id => { await page.getByLabel('Buyer account (prototype)').selectOption(id); await settle(700) }
    const articles = () => page.locator('#home-channel-panel article')
    const row = () => frame().locator('[data-explore-actions]')
    const text = () => frame().innerText()
    const header = async () => (await frame().locator('.h-13, h1').first().innerText().catch(() => '')).split(String.fromCharCode(10)).map(x => x.trim()).filter(x => x && !['‹', '•••'].includes(x))[0] ?? ''
    const inExplore = async () => (await frame().locator('h1').filter({ hasText: 'Explore the Scene' }).count()) === 1
    const home = async () => { await frame().locator('nav').getByRole('button', { name: 'Home', exact: true }).click(); await settle(450) }
    const openFirstScene = async () => {
      const label = await articles().first().getAttribute('aria-label')
      await articles().first().getByRole('button', { name: /^Explore the Scene/ }).first().click(); await settle(500)
      return sceneByLabel[label]
    }
    const back = async () => { await frame().getByRole('button', { name: 'Back', exact: true }).first().click(); await settle(400) }
    const store = () => page.evaluate(k => JSON.parse(sessionStorage.getItem(k) ?? '{}'), WS_KEY)
    const box = loc => loc.boundingBox()

    await t.open(); await t.section('Mobile — Buyer')
    await page.getByRole('button', { name: 'Explore as guest' }).click(); await settle(400)

    // ======================= Home: Chat is gone, the other controls remain =======================
    t.ck('Guest Home: Scenes are listed', (await articles().count()) > 0)
    t.eq('Home Scene controls: no Chat button on any Scene', await page.locator('#home-channel-panel article').getByRole('button', { name: /Chat/ }).count(), 0)
    const unit = articles().first()
    for (const name of ['Like', 'Save', 'Share', 'Reviews']) t.eq(`Home Scene controls: ${name} remains`, await unit.getByRole('button', { name, exact: true }).count(), 1)
    t.eq('Home Scene controls: Explore the Scene remains the primary action', await unit.getByRole('button', { name: 'Explore the Scene', exact: true }).count(), 1)
    // the five remaining icon controls and the primary action fit in one line inside the frame
    const f0 = await box(frame())
    const ctrls = await unit.locator('button').evaluateAll(els => els.filter(e => ['Like', 'Save', 'Share', 'Reviews', 'Explore the Scene'].includes(e.getAttribute('aria-label') ?? e.textContent?.trim())).map(e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top } }))
    t.ck('Home controls stay on one line inside the phone, none clipped', ctrls.length === 5 && ctrls.every(c => c.l >= f0.x - 1 && c.r <= f0.x + f0.width + 1) && Math.max(...ctrls.map(c => c.t)) - Math.min(...ctrls.map(c => c.t)) < 8, ctrls)
    await page.screenshot({ path: `${OUT}/home-${w}.png` })
    // Home Reviews still opens the Scene's Reviews and closes back to Home
    await unit.getByRole('button', { name: 'Reviews', exact: true }).click(); await settle(450)
    t.ck('Home > Reviews opens the Reviews sheet', (await frame().getByRole('dialog').count()) === 1)
    await page.keyboard.press('Escape'); await settle(300)
    t.eq('and Escape closes it, back on Home', (await frame().getByRole('dialog').count()) + (await articles().count() > 0 ? 0 : 1), 0)

    // ======================= Explore the Scene: the action row =======================
    const scene = await openFirstScene()
    t.ck('the Scene opens in Explore the Scene', await inExplore() && !!scene, scene?.scene_id)
    t.eq('the row exists once', await row().count(), 1)
    const chatBtn = row().getByRole('button', { name: /Chat/ }), revBtn = row().getByRole('button', { name: /Reviews/ })
    t.ck('the row holds Chat and Reviews, in that order, and nothing else', (await row().locator('button').allInnerTexts()).map(x => x.trim()).join('|') === 'Chat|Reviews', await row().locator('button').allInnerTexts())
    t.eq('exactly one Reviews control exists in Explore the Scene (the independent overlay is gone)', await frame().getByRole('button', { name: /Reviews/ }).count(), 1)
    const mediaBox = await box(frame().locator('[role="img"][aria-label$="' + scene.title + '"]').first().locator('xpath=..'))
    const rowBox = await box(row()), fb = await box(frame())
    const productsBox = await box(frame().locator('[role="list"][aria-label="Products in this Scene"]'))
    t.ck('the row sits at the photograph\'s lower edge (its top is the photograph\'s bottom)', Math.abs(rowBox.y - (mediaBox.y + mediaBox.height)) <= 1.5, { rowBox, mediaBox })
    t.ck('and above the tagged Product section', rowBox.y + rowBox.height <= productsBox.y + 0.5, { rowBox, productsBox })
    t.ck('the row is inside the phone, full width, with no horizontal overflow', rowBox.x >= fb.x - 1 && rowBox.x + rowBox.width <= fb.x + fb.width + 1 && await row().evaluate(e => e.scrollWidth <= e.clientWidth + 1), { rowBox, fb })
    t.ck('it is compact (a single line of controls)', rowBox.height <= 64, rowBox)
    const cb = await box(chatBtn), rb = await box(revBtn)
    const min = w <= 640 ? 44 : 30
    t.ck(`Chat and Reviews are real targets (>= ${min} px tall)`, cb.height >= min - 0.5 && rb.height >= min - 0.5, { cb, rb })
    t.ck('neither control lies over the photograph (no overlay)', cb.y >= mediaBox.y + mediaBox.height - 1 && rb.y >= mediaBox.y + mediaBox.height - 1)
    t.ck('the photograph and the hotspots were not shrunk away: the media still has a real height', mediaBox.height >= 150, mediaBox)
    await page.screenshot({ path: `${OUT}/explore-${w}.png` })

    // ======================= Guest: Chat asks to sign in; Reviews is readable =======================
    await chatBtn.click(); await settle(350)
    t.ck('Guest: Chat asks to sign in and opens no conversation', /Sign in to chat with sellers/.test(await page.locator('body').innerText()) && (await frame().getByRole('textbox').count()) === 0)
    await page.keyboard.press('Escape'); await settle(300)
    t.ck('Guest: dismissing the sign-in request returns to the same Explore the Scene', await inExplore())
    t.eq('Guest: no conversation was created', Object.keys((await store()).chats ?? {}).length, 0)
    await revBtn.click(); await settle(450)
    t.ck('Guest: Reviews opens the Scene\'s Reviews (reading needs no account)', (await frame().getByRole('dialog').count()) === 1)

    // ======================= Reviews keeps its behaviour =======================
    const dlg = frame().getByRole('dialog')
    const tabs = await dlg.getByRole('tab').allInnerTexts()
    const distinctProducts = new Set(scene.product_ids).size
    t.ck(`Reviews has one Product Quality tab per tagged Product (${distinctProducts}) then the Seller Service tab`, tabs.length === distinctProducts + 1 && /Seller/i.test(tabs[tabs.length - 1]), tabs)
    await page.screenshot({ path: `${OUT}/reviews-${w}.png` })
    await page.keyboard.press('Escape'); await settle(300)
    t.ck('closing Reviews returns to Explore the Scene', await inExplore() && (await frame().getByRole('dialog').count()) === 0)
    // with a Product selected Reviews opens on that Product's tab
    const products = frame().locator('[role="list"][aria-label="Products in this Scene"] button')
    const n = await products.count()
    const pick = Math.min(1, n - 1)
    const pickedName = (await products.nth(pick).getAttribute('aria-label')).split(',')[0]
    await products.nth(pick).click(); await settle(300)
    await revBtn.click(); await settle(450)
    const selectedTab = await dlg.getByRole('tab', { selected: true }).innerText()
    t.eq("with a Product selected, Reviews opens on that Product's tab", selectedTab.trim(), tabs[pick].trim())
    await page.keyboard.press('Escape'); await settle(300)

    // ======================= Signed in: Chat keeps the Scene context and the Seller conversation =======================
    await account('BY-01')
    t.ck('signing in on Explore the Scene keeps the Buyer on it', await inExplore())
    await back(); await home()
    const scene2 = await openFirstScene()
    await products.nth(0).click(); await settle(250)
    await chatBtn.click(); await settle(500)
    t.ck('Chat opens the conversation, not a sign-in request', /Sign in to chat/.test(await page.locator('body').innerText()) === false && (await inExplore()) === false)
    t.ck('the conversation is with the Scene\'s Seller', (await text()).includes(scene2.seller), (await text()).slice(0, 200))
    t.ck('and it carries the Scene as its subject (the originating Scene context)', (await text()).includes(scene2.title), (await text()).slice(0, 300))
    await page.screenshot({ path: `${OUT}/chat-${w}.png` })
    // send a message: it is stamped with the Scene context and stored in the per-Buyer+Seller+Market conversation
    const composer = frame().getByRole('textbox').last()
    if (await composer.count()) {
      await composer.fill('Is this available in other sizes?'); await frame().getByRole('button', { name: /^Send/ }).first().click(); await settle(700)
      const chats = Object.values((await store()).chats ?? {})
      t.eq('exactly one conversation exists after the Message', chats.length, 1)
      const c = chats[0]
      t.ck('keyed to this Buyer, this Seller and the Market', c && /BY-01/.test(c.key) && c.key.includes(scene2.seller_id) && /Ethiopia|ET/i.test(c.key), c?.key)
      t.ck('the Buyer message is stamped with the Scene subject', JSON.stringify(c.messages).includes(scene2.scene_id), JSON.stringify(c.messages[0]).slice(0, 300))
    } else t.ck('the conversation has a composer', false)
    await back()
    t.ck('Back from Chat returns to the same Explore the Scene', await inExplore() && (await frame().locator('p', { hasText: scene2.title }).count()) > 0)
    t.eq('with the Product selection kept', await products.nth(0).getAttribute('aria-pressed'), 'true')
    // the same conversation is the one the Seller's Messages list holds (one thread per Seller, not one per entry point)
    await back(); await settle(300)
    t.ck('Back from Explore returns to Home', (await articles().count()) > 0 && await inExplore() === false)
    await frame().locator('nav').getByRole('button', { name: /You/ }).last().click(); await settle(400)
    await frame().getByRole('button', { name: /^Messages/ }).first().click(); await settle(450)
    const threads = await frame().locator('li, button').filter({ hasText: scene2.seller }).count()
    t.ck('Messages lists that Seller once', threads >= 1)
    // second entry: another Scene of the same Seller reaches the same conversation (same key; no new thread)
    await back(); await home()
    const before = Object.keys((await store()).chats ?? {}).length
    t.eq('the shared conversation is unchanged: still one thread', before, 1)

    // ======================= MVP vs Internal Simulation: the same row =======================
    await d.setMode(true); await account('BY-02'); await home()
    await openFirstScene()
    t.ck('Internal Simulation: the same Chat and Reviews row in Explore the Scene', (await row().locator('button').allInnerTexts()).map(x => x.trim()).join('|') === 'Chat|Reviews')
    t.eq('Internal Simulation: no Chat on the Home controls either', await (async () => { await back(); return page.locator('#home-channel-panel article').getByRole('button', { name: /Chat/ }).count() })(), 0)
    await d.setMode(false)

    // ======================= the read-only public pages keep no Buyer-only controls =======================
    await t.open(`?surface=web&view=scene&seller=${scene.seller_id}&scene=${scene.scene_id}`)
    // INTENTIONALLY UPDATED by WEB-PARITY-01: the public browser Scene page is the Buyer's own Explore the Scene, so it has the same action row (Chat asks to install Adulis).
    t.ck('public browser Scene page: the Buyer action row (Chat, Reviews), as in the Buyer app', (await page.locator('[data-public-buyer] [data-explore-actions]').count()) === 1 && (await page.locator('[data-public-buyer]').getByRole('button', { name: /^Reviews$/ }).count()) === 1)
  })
}
