// PROM-001 / PROM-003 (Batch 29F, part 1): Creator Promotion authoring and lifecycle through the REAL app on the marketplace dataset. CRT-01 authors a
// registered Promotion (DS-01: one Product and one Scene from the current effective records) -> refused wrong-provider link -> sent to the Seller ->
// the DS-01 Owner approves through the store's action layer in SELLER context (a Creator-context decision is refused) -> ACTIVE. An external business
// Promotion: unsafe link refused, "Seller doesn't have an account on Adulis.", permanent, published at once; one contact change allowed, the second
// refused by the monthly limit. The tagged Product goes out of stock in the Seller Companion inventory UI -> the Promotion is Private in Creator mode with
// the reason; restock -> still Private (explicit revalidation), Revalidate and republish -> ACTIVE on a new revision. Geometry at 1440x900, 390x844, 390x667.
import { suite, DATASET } from './harness.mjs'
import { drivers } from './sim-helpers.mjs'

const EV = process.env.EVIDENCE_DIR // optional: save screenshots there
const PRODUCT = 'DS-01-P04', PRODUCT_NAME = 'Sand tailored blazer', SCENE = 'DS-01-S04'

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 390, height: 667 }]) {
  await suite('prom001', viewport, async (page, t) => {
    const d = drivers(page, t, viewport)
    const settle = ms => t.settle(ms ?? 350)
    const frame = () => page.locator('.phone-frame')
    const editor = () => frame().locator('[data-promotion-editor]')
    const shot = async name => { if (EV) await page.screenshot({ path: `${EV}/${name}-${viewport.width}x${viewport.height}.png` }) }
    const hook = a => page.evaluate(x => window.__ADULIS_CREATOR__.act(x), a)
    const creatorState = () => page.evaluate(() => window.__ADULIS_CREATOR__.state())
    const result = async (scope = frame()) => { const m = scope.locator('[data-creator-result]').last(); return { kind: await m.getAttribute('data-creator-result'), text: (await m.innerText()).trim() } }
    const tab = async name => { await frame().locator('nav').last().getByRole('button', { name, exact: true }).click(); await settle(250) }
    const promo = id => frame().locator(`[data-promotion="${id}"]`)
    const stateOf = id => promo(id).getAttribute('data-state')
    const openCreator = async () => { await page.locator('[data-open-creator-mode]').click(); await settle(500); await tab('Promotions') }
    const backToCreator = async () => { await t.section('ADULIS MASTER DEMO'); await settle(400); await openCreator() }
    const geometry = async label => {
      await frame().evaluate(f => f.scrollIntoView({ block: 'end' })); await settle(150)
      const g = await page.evaluate(() => { const f = document.querySelector('.phone-frame').getBoundingClientRect(), n = [...document.querySelectorAll('.phone-frame nav')].at(-1).getBoundingClientRect(); return { fb: f.bottom, nb: n.bottom, nt: n.top, vh: innerHeight } })
      t.ck(`${label}: the bottom navigation sits at the foot of the phone screen${d.phone ? ', visible at the foot of the viewport' : ''}`, Math.abs(g.fb - g.nb) <= 2 && g.nb - g.nt < 100 && (!d.phone || (g.nb <= g.vh + 1 && g.nb >= g.vh - 14)), g)
      t.ck(`${label}: no horizontal page overflow`, (await d.noOverflow(label)).ok)
    }
    const editorGeometry = async label => {
      await frame().evaluate(f => f.scrollIntoView({ block: 'end' })); await settle(150)
      const g = await page.evaluate(() => {
        const box = s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom] }
        const body = document.querySelector('[data-editor-body]')
        return { f: box('.phone-frame'), e: box('[data-promotion-editor]'), foot: box('[data-editor-footer]'), pub: box('[data-publish]'), vh: innerHeight, sideways: body.scrollWidth > body.clientWidth + 1 }
      })
      t.ck(`${label}: the editor covers the phone screen and stays inside it`, g.e[0] >= g.f[0] - 1 && g.e[1] >= g.f[1] - 1 && g.e[2] <= g.f[2] + 1 && g.e[3] <= g.f[3] + 1, g)
      t.ck(`${label}: the footer with the publish button is at the foot of the editor and on screen`, Math.abs(g.foot[3] - g.e[3]) <= 2 && g.pub[3] <= g.foot[3] && g.pub[3] <= g.vh + 1 && g.pub[1] >= g.e[1], g)
      t.ck(`${label}: the form does not scroll sideways`, !g.sideways, g)
      t.ck(`${label}: no horizontal page overflow`, (await d.noOverflow(label)).ok)
    }
    const fill = async (label, value) => { await editor().getByLabel(label, { exact: true }).fill(value) }
    const companionStock = async qty => {
      await d.companion('Catalogue', 'DS-01')
      await page.getByLabel(`${PRODUCT_NAME} quantity in stock`, { exact: true }).fill(String(qty))
      await page.getByRole('button', { name: `Update ${PRODUCT_NAME} stock`, exact: true }).click(); await settle(400)
      return Number(await page.locator(`[data-product-row="${PRODUCT}"]`).first().getAttribute('data-stock'))
    }

    t.ck('this suite runs on the marketplace dataset', DATASET === 'marketplace', DATASET)
    await t.open(); await settle(300)
    await openCreator()
    t.eq('Creator mode as CRT-01 on Promotions', await frame().locator('[data-creator-mode]').getAttribute('data-creator-id'), 'CRT-01')

    // ---------- 1. registered Promotion ----------
    await frame().locator('[data-new-promotion]').click(); await settle(300)
    t.ck('New Promotion opens the editor in the phone', await editor().count() === 1)
    await editorGeometry('editor (new)'); await shot('01-editor')
    await fill('Title', 'Office week, the blazer edit')
    await fill('Short description', 'One blazer, three office looks. Prices and stock are the Seller\'s current ones.')
    await fill('Photo 1 description (alt text)', 'Creator wearing the sand blazer over a white shirt')
    await editor().locator('[data-add-image]').click()
    await fill('Photo 2 description (alt text)', 'Close-up of the blazer lapel')
    t.eq('two ordered placeholder photo slots', await editor().locator('[data-image-slot]').count(), 2)
    await fill('Link to the published post', 'https://www.instagram.com/p/SIM123')
    await editor().locator('[data-seller-select]').selectOption('DS-01'); await settle(200)
    const offered = await editor().locator('[data-target]').evaluateAll(els => els.map(e => e.dataset.target))
    t.ck('targets come from the Seller\'s current effective records: in-stock Products and public Scenes only (DS-01-P06 out of stock and the Private DS-01-S03 are not offered)', offered.includes(`PRODUCT:${PRODUCT}`) && offered.includes(`SCENE:${SCENE}`) && !offered.includes('PRODUCT:DS-01-P06') && !offered.includes('SCENE:DS-01-S03') && offered.every(k => k.includes('DS-01-')), offered)
    t.ck('no price or stock figure is copied into the editor (Creator mode stays non-financial)', !/ETB/.test(await editor().innerText()))
    await editor().locator(`[data-target="PRODUCT:${PRODUCT}"] input`).check()
    await editor().locator(`[data-target="SCENE:${SCENE}"] input`).check()
    await editor().locator('[data-disclosure]').selectOption('PAID')
    t.ck('the window summary shows the exact Market-local end instant', /Ends exactly \d+ \w{3} 20\d\d, \d\d:\d\d EAT/.test(await editor().locator('[data-window-summary]').innerText()))
    t.eq('the primary action says it goes to the Seller', (await editor().locator('[data-publish]').innerText()).trim(), 'Send to Seller for approval')
    await editor().locator('[data-publish]').click(); await settle(300)
    let r = await result(editor())
    t.ck('an instagram.com link for a TikTok post is refused by the action layer; the draft is kept', r.kind === 'refused' && /tiktok\.com/.test(r.text) && /draft is saved/.test(r.text) && await editor().count() === 1, r)
    await fill('Link to the published post', 'https://www.tiktok.com/@stylenotes.demo/video/7000123')
    await editor().locator('[data-publish]').click(); await settle(400)
    t.ck('sent: the editor closes and the list says so', await editor().count() === 0 && /Sent to the Seller for approval/.test((await result()).text))
    const st0 = await creatorState()
    const A = st0.promotions.at(-1).promotion_id
    const req = st0.consents.find(c => c.promotion_id === A && c.status === 'REQUESTED')
    t.ck(`${A} waits for the Seller (PENDING_SELLER) with a scoped request: Creator, Seller, revision 1, both targets, the dates`, (await stateOf(A)) === 'PENDING_SELLER' && req && req.creator_id === 'CRT-01' && req.seller_id === 'DS-01' && req.revision_no === 1 && req.targets.length === 2 && !!req.agreed_from, req)
    r = await hook({ type: 'DECIDE_CONSENT', member: 'DS-01-TM01', context: 'CREATOR', consent_id: req.consent_id, decision: 'APPROVE' })
    t.ck('a decision through Creator context is refused (WRONG_CONTEXT)', !r.ok && r.code === 'WRONG_CONTEXT', r)
    r = await hook({ type: 'DECIDE_CONSENT', member: 'DS-01-TM02', context: 'SELLER', consent_id: req.consent_id, decision: 'APPROVE' })
    t.ck('a non-Owner team member cannot approve (NOT_OWNER)', !r.ok && r.code === 'NOT_OWNER', r)
    r = await hook({ type: 'DECIDE_CONSENT', member: 'DS-01-TM01', context: 'SELLER', consent_id: req.consent_id, decision: 'APPROVE' })
    await settle(300)
    t.ck('the DS-01 Owner approves in Seller context: ACTIVE on published revision 1', r.ok && (await stateOf(A)) === 'ACTIVE' && (await promo(A).locator('[data-revision]').getAttribute('data-revision')) === '1', r)
    await geometry('Promotions after approval'); await shot('02-registered-active')

    // ---------- 2. external business Promotion ----------
    await frame().locator('[data-new-promotion]').click(); await settle(300)
    await editor().locator('[data-business-kind="EXTERNAL_BUSINESS"]').click(); await settle(150)
    t.ck('external business: the editor says "Seller doesn\'t have an account on Adulis." with the draft disclaimer', /Seller doesn't have an account on Adulis\./.test(await editor().locator('[data-external-label]').innerText()))
    await fill('Title', 'Framing that lasts')
    await fill('Short description', 'Where I frame my prints.')
    await fill('Photo 1 description (alt text)', 'Framed print on a living-room wall')
    await fill('Link to the published post', 'https://www.tiktok.com/@stylenotes.demo/video/7000124')
    await fill('Business name', 'Bole Frame Studio (fictional)')
    await fill('Business mobile number 1', '+251 000 555 101')
    await fill('Website (optional)', 'javascript:alert(1)')
    await editor().locator('[data-disclosure]').selectOption('INDEPENDENT')
    await editor().locator('[data-permanent]').check()
    t.ck('Permanent: no end date, said plainly', /Permanent: no end date/.test(await editor().locator('[data-window-summary]').innerText()) && await editor().locator('[data-expiry]').count() === 0)
    await editorGeometry('editor (external)'); await shot('03-editor-external')
    await editor().locator('[data-publish]').click(); await settle(300)
    r = await result(editor())
    t.ck('an unsafe website link is refused by the action layer', r.kind === 'refused' && /plain https:\/\//.test(r.text), r)
    await fill('Website (optional)', 'https://bole-frame.example')
    t.eq('the external primary action is Publish (no Seller decision)', (await editor().locator('[data-publish]').innerText()).trim(), 'Publish')
    await editor().locator('[data-publish]').click(); await settle(400)
    const B = (await creatorState()).promotions.at(-1).promotion_id
    t.ck(`${B} is ACTIVE at once, permanent, labelled "Seller doesn't have an account on Adulis."`, await editor().count() === 0 && (await stateOf(B)) === 'ACTIVE' && /Seller doesn't have an account on Adulis\./.test(await promo(B).innerText()) && /permanent/.test(await promo(B).innerText()))
    t.ck('no Seller request exists for the external Promotion', !(await creatorState()).consents.some(c => c.promotion_id === B))
    // first contact change: allowed; second: refused by the monthly limit
    await promo(B).locator('[data-act="EDIT"]').click(); await settle(300)
    t.ck('editing a published Promotion says the published revision stays as it is', await editor().locator('[data-editor-revision]').count() === 1 && /No change yet/.test(await editor().locator('[data-contact-limit]').innerText()))
    await fill('Business mobile number 1', '+251 000 555 199')
    await editor().locator('[data-publish]').click(); await settle(400)
    t.ck('the first contact change publishes revision 2', await editor().count() === 0 && (await promo(B).locator('[data-revision]').getAttribute('data-revision')) === '2')
    await promo(B).locator('[data-act="EDIT"]').click(); await settle(300)
    t.ck('the editor shows when the next contact change is possible', /next change from \d+ \w{3} 20\d\d/.test(await editor().locator('[data-contact-limit]').innerText()))
    await fill('Business mobile number 1', '+251 000 555 177')
    await editor().locator('[data-publish]').click(); await settle(300)
    r = await result(editor())
    t.ck('a second contact change within the month is refused (once per calendar month)', r.kind === 'refused' && /once per calendar month/.test(r.text), r)
    await editor().getByRole('button', { name: 'Close', exact: true }).click(); await settle(200)
    t.eq('the refused change left revision 2 public', await promo(B).locator('[data-revision]').getAttribute('data-revision'), '2')

    // ---------- 3. stock-out in the Seller Companion inventory UI -> suppressed in Creator mode ----------
    t.eq('Seller Companion (DS-01 Owner): the tagged Product is set to 0 in stock', await companionStock(0), 0)
    t.eq('the invalidation latched the Promotion Private at once (store)', (await creatorState()).promotions.find(p => p.promotion_id === A).state, 'PRIVATE')
    await backToCreator()
    t.ck(`${A} is Private in Creator mode with the reason shown`, (await stateOf(A)) === 'PRIVATE' && /TARGET_OUT_OF_STOCK/.test(await promo(A).locator('[data-reasons]').getAttribute('data-reasons')) && /a tagged Product is out of stock/.test(await promo(A).innerText()))
    await tab('Home')
    t.ck('Home lists it under Action required', /out of stock/.test(await frame().locator(`[data-issue="${A}"]`).innerText()))
    await shot('04-suppressed'); await tab('Promotions')
    t.eq('Seller Companion: restocked', await companionStock(5), 5)
    await backToCreator()
    t.ck('stock is back but the Promotion stays Private until revalidated (no automatic restoration)', (await stateOf(A)) === 'PRIVATE' && (await promo(A).locator('[data-reasons]').getAttribute('data-reasons')) === 'REVALIDATION_REQUIRED')
    await promo(A).locator('[data-act="REPUBLISH"]').click(); await settle(300)
    t.ck('Revalidate and republish: ACTIVE on a NEW revision 2', (await result()).kind === 'ok' && (await stateOf(A)) === 'ACTIVE' && (await promo(A).locator('[data-revision]').getAttribute('data-revision')) === '2')
    await geometry('Promotions after revalidation'); await shot('05-revalidated')

    // ---------- 4. persistence: a reload replays the same store ----------
    await t.open(); await settle(300); await openCreator()
    t.ck('after a reload both Promotions keep their states and revisions', (await stateOf(A)) === 'ACTIVE' && (await stateOf(B)) === 'ACTIVE' && (await promo(B).locator('[data-revision]').getAttribute('data-revision')) === '2')
  })
}
