// PROM-002 / PROM-003 (Batch 29F, part 2): Seller Console Partnerships, Creator-side decisions, revocation and verified external business claiming through
// the REAL app on the marketplace dataset. Requests are authored through the Creator action layer (window.__ADULIS_CREATOR__.act: the editor UI is covered
// by prom001); every decision below is made in the UI. 1) Requests: scoped consent shown, copy read-only, a non-Owner sees read-only with the reason,
// approve -> Active -> the Creator sees ACTIVE; decline with a reason -> History and the Creator's Home. 2) Creator withdraws a pending request. 3) Seller
// requests a revocation -> Founder Operator revokes -> the Promotion is Private (CONSENT_INVALID) for the Creator. 4) CRE-02 self-promotion: no decision in
// Creator mode (WRONG_CONTEXT), approved after switching to Seller mode. 5) Claim: DS-11 (Draft Seller) refused; DS-15 claims CRE-04-PR04 -> CRE-04 acknowledges
// with DS-15 targets -> DS-15 confirms -> registered Promotion. Geometry at 1440x900, 390x844, 390x667.
import { suite, DATASET } from './harness.mjs'
import { drivers, sellerName } from './sim-helpers.mjs'

const EV = process.env.EVIDENCE_DIR // optional: save screenshots there
const draft = (business, extra = {}) => ({
  title: 'Office week, the blazer edit', description: 'One blazer, three office looks.', images: [{ alt: 'Creator wearing the sand blazer' }],
  source: { provider: 'TIKTOK', url: 'https://www.tiktok.com/@stylenotes.demo/video/7000200' }, business, disclosure: 'PAID',
  start_at: '2026-11-27T09:00:00+03:00', expires_at: '2027-01-31T23:59:00+03:00', ...extra,
})
const reg = (seller, ids) => ({ kind: 'REGISTERED_SELLER', seller_id: seller, targets: ids.map(id => ({ type: /-S\d\d$/.test(id) ? 'SCENE' : 'PRODUCT', id })) })

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 390, height: 667 }]) {
  await suite('prom002', viewport, async (page, t) => {
    const d = drivers(page, t, viewport)
    const settle = ms => t.settle(ms ?? 350)
    const frame = () => page.locator('.phone-frame')
    const shot = async name => { if (EV) await page.screenshot({ path: `${EV}/${name}-${viewport.width}x${viewport.height}.png` }) }
    const hook = a => page.evaluate(x => window.__ADULIS_CREATOR__.act(x), a)
    const cs = () => page.evaluate(() => window.__ADULIS_CREATOR__.state())
    const author = async (account, dr) => { await hook({ type: 'CREATE_DRAFT', account, draft: dr }); const id = (await cs()).promotions.at(-1).promotion_id; const r = await hook({ type: 'PUBLISH', account, promotion_id: id }); return { id, r } }
    const result = async (scope = page) => { const m = scope.locator('[data-creator-result]').last(); return { kind: await m.getAttribute('data-creator-result'), text: (await m.innerText()).trim() } }
    const consentOf = async id => (await cs()).consents.filter(c => c.promotion_id === id).at(-1)
    const panel = () => page.locator('[data-partnerships]')
    const partnerships = async (seller, tabName = 'requests') => {
      await t.section('08 Seller Console'); await settle(400)
      await page.getByRole('button', { name: /Switch Seller/ }).click(); await settle(300)
      await page.getByRole('menuitemradio', { name: new RegExp(sellerName(seller)) }).click(); await settle(500)
      if (d.phone) { await page.getByRole('button', { name: 'Open Seller Console navigation' }).click(); await settle(300) }
      await page.locator('.seller-console-sidebar nav').getByRole('button', { name: /^Partnerships/ }).first().click(); await settle(400)
      if (tabName !== 'requests') { await panel().locator(`[data-partnerships-tab="${tabName}"]`).click(); await settle(250) }
    }
    const tabTo = async name => { await panel().locator(`[data-partnerships-tab="${name}"]`).click(); await settle(250) }
    const consoleGeometry = async label => {
      const g = await page.evaluate(() => {
        const c = document.querySelector('.seller-console-content'), p = document.querySelector('[data-partnerships]').getBoundingClientRect()
        const btns = [...document.querySelectorAll('[data-partnerships] button')].map(b => b.getBoundingClientRect()).filter(r => r.width > 0)
        return { sideways: c.scrollWidth > c.clientWidth + 1, right: p.right, vw: innerWidth, btnOut: btns.filter(r => r.right > innerWidth + 1 || r.left < -1).length }
      })
      t.ck(`${label}: Partnerships fits the console width (no sideways scroll, every button on screen)`, !g.sideways && g.right <= g.vw + 1 && g.btnOut === 0, g)
      t.ck(`${label}: no horizontal page overflow`, (await d.noOverflow(label)).ok)
    }
    const creator = async (account = 'AC-CRE-01', tab = 'Home') => {
      await t.section('ADULIS MASTER DEMO'); await settle(400)
      await page.locator('[data-open-creator-mode]').click(); await settle(500)
      await page.locator('[data-creator-account]').selectOption(account); await settle(400)
      await frame().locator('nav').last().getByRole('button', { name: tab, exact: true }).click(); await settle(250)
    }
    const phoneGeometry = async (label, sel) => {
      await frame().evaluate(f => f.scrollIntoView({ block: 'end' })); await settle(150)
      const g = await page.evaluate(s => {
        const f = document.querySelector('.phone-frame').getBoundingClientRect(), n = [...document.querySelectorAll('.phone-frame nav')].at(-1)?.getBoundingClientRect(), e = s && document.querySelector(s)?.getBoundingClientRect()
        return { f: [f.left, f.top, f.right, f.bottom], nb: n?.bottom, nt: n?.top, e: e && [e.left, e.top, e.right, e.bottom], vh: innerHeight }
      }, sel)
      if (g.nb !== undefined && !sel) t.ck(`${label}: the bottom navigation sits at the foot of the phone screen${d.phone ? ', visible at the foot of the viewport' : ''}`, Math.abs(g.f[3] - g.nb) <= 2 && g.nb - g.nt < 100 && (!d.phone || (g.nb <= g.vh + 1 && g.nb >= g.vh - 14)), g)
      // A sheet must cover the phone exactly; a card in a scrolling list must stay within the phone's width (it may be taller than the screen).
      if (sel) t.ck(`${label}: ${sel} stays inside the phone screen`, !!g.e && g.e[0] >= g.f[0] - 1 && g.e[2] <= g.f[2] + 1 && (!sel.includes('sheet') || (g.e[1] >= g.f[1] - 1 && g.e[3] <= g.f[3] + 1)), g)
      t.ck(`${label}: no horizontal page overflow`, (await d.noOverflow(label)).ok)
    }

    t.ck('this suite runs on the marketplace dataset', DATASET === 'marketplace', DATASET)
    await t.open(); await settle(300)

    // ---------- 1. Requests: approve and decline ----------
    const A = await author('AC-CRE-01', draft(reg('DS-01', ['DS-01-P04', 'DS-01-S04'])))
    const B = await author('AC-CRE-01', draft(reg('DS-01', ['DS-01-P02']), { title: 'Knit top, honest notes', disclosure: 'INDEPENDENT' }))
    t.ck(`two requests sent to DS-01 (${A.id} official, ${B.id} independent)`, A.r.ok && B.r.ok, [A.r, B.r])
    await partnerships('DS-01')
    const reqA = panel().locator(`[data-request][data-promotion-id="${A.id}"]`), reqB = panel().locator(`[data-request][data-promotion-id="${B.id}"]`)
    t.ck('Requests lists both; the tab counts them', await reqA.count() === 1 && await reqB.count() === 1 && /Requests · 2/.test(await panel().locator('[data-partnerships-tab="requests"]').innerText()))
    const scope = await reqA.locator('[data-request-scope]').innerText()
    t.ck('the scoped consent is shown: revision, tagged Product and Scene by name, dates, disclosure, original post', /first publication/.test(scope) && /Sand tailored blazer/.test(scope) && /Scene:/.test(scope) && /From \d+ \w{3} 2026/.test(scope) && /until 31 Jan 2027/.test(scope) && /Paid partnership/.test(scope) && /tiktok\.com/.test(scope), scope)
    t.ck('Official partnership and Independent recommendation are distinct labels', (await reqA.locator('[data-kind]').getAttribute('data-kind')) === 'OFFICIAL_PARTNERSHIP' && /Official partnership/.test(await reqA.locator('[data-kind]').innerText()) && /Independent recommendation/.test(await reqB.locator('[data-kind]').innerText()))
    t.ck('the Creator\'s copy is read-only (no editable title or description)', await reqA.locator('input, textarea').count() === 1 && await reqA.getByLabel('Reason for the Creator (optional)').count() === 1 && await reqA.locator('[data-request-copy]').evaluate(e => e.tagName) === 'P')
    t.ck('no Seller-initiated invitation, Creator directory or payment controls', await panel().getByText(/Invite|Find Creators|Commission|Pay /).count() === 0)
    await panel().locator('[data-partnership-actor]').selectOption('DS-01-TM02'); await settle(300)
    t.ck('acting as a non-Owner team member: read-only with the reason, no Approve/Decline', await panel().locator('[data-partnership-read-only]').count() === 1 && await panel().locator('[data-approve]').count() === 0 && /Only the Seller's Owner/.test(await reqA.locator('[data-read-only]').innerText()))
    await panel().locator('[data-partnership-actor]').selectOption('DS-01-TM01'); await settle(300)
    await consoleGeometry('Partnerships Requests'); await shot('01-requests')
    await reqA.locator('[data-approve]').click(); await settle(400)
    t.ck(`Owner approves ${A.id}: confirmed, gone from Requests`, (await result(panel())).kind === 'ok' && await reqA.count() === 0)
    await reqB.getByLabel('Reason for the Creator (optional)').fill('Not a fit for this season')
    await reqB.locator('[data-decline]').click(); await settle(400)
    t.ck(`Owner declines ${B.id} with a reason`, (await result(panel())).kind === 'ok' && (await consentOf(B.id)).status === 'DECLINED')
    await tabTo('active')
    t.eq(`Active: ${A.id} approved, its Promotion ACTIVE on Adulis`, await panel().locator(`[data-active="${(await consentOf(A.id)).consent_id}"]`).getAttribute('data-promotion-state'), 'ACTIVE')
    await tabTo('history')
    t.ck(`History: ${B.id} Declined with its reason, ${A.id} Approved`, /Not a fit for this season/.test(await panel().locator(`[data-history="${(await consentOf(B.id)).consent_id}"]`).innerText()) && (await panel().locator(`[data-history="${(await consentOf(A.id)).consent_id}"]`).getAttribute('data-status')) === 'APPROVED')
    await tabTo('performance')
    t.ck('Performance: SYNTHETIC label, per-Creator and per-Promotion counts for DS-01 only, never sales', /SYNTHETIC/.test(await panel().locator('[data-synthetic]').innerText()) && await panel().locator('[data-perf-creator]').count() >= 1 && await panel().locator('[data-perf-promotion]').count() >= 1 && !/ETB|revenue \d|Orders? \d/i.test(await panel().locator('[data-perf-promotion]').first().innerText()) && await panel().locator('[data-seller-export-csv]').count() === 1) // CRE-ATTR-01 replaced the report seam with the aggregate CSV export
    await consoleGeometry('Partnerships Performance'); await shot('02-performance')

    await creator('AC-CRE-01', 'Promotions')
    t.eq(`Creator mode: ${A.id} is ACTIVE`, await frame().locator(`[data-promotion="${A.id}"]`).getAttribute('data-state'), 'ACTIVE')
    t.ck(`Creator mode: ${B.id} shows the Seller's decline and reason`, /declined: Not a fit for this season/.test(await frame().locator(`[data-promotion="${B.id}"] [data-consent-status]`).innerText()))
    await frame().locator('nav').last().getByRole('button', { name: 'Home', exact: true }).click(); await settle(250)
    t.ck('Home: Seller decisions list the decline with its reason', /declined/.test(await frame().locator(`[data-seller-decision="${(await consentOf(B.id)).consent_id}"]`).innerText()) && /Not a fit/.test(await frame().locator(`[data-seller-decision="${(await consentOf(B.id)).consent_id}"]`).innerText()))

    // ---------- 2. the Creator withdraws a pending request ----------
    const C = await author('AC-CRE-01', draft(reg('DS-01', ['DS-01-P01']), { title: 'Linen for the rains' }))
    await frame().locator('nav').last().getByRole('button', { name: 'Promotions', exact: true }).click(); await settle(200)
    await frame().locator('nav').last().getByRole('button', { name: 'Home', exact: true }).click(); await settle(250)
    await frame().locator(`[data-withdraw-request="${C.id}"]`).click(); await settle(300)
    t.ck(`Creator withdraws the ${C.id} request: WITHDRAWN, back to Draft`, (await result(frame())).kind === 'ok' && (await consentOf(C.id)).status === 'WITHDRAWN' && await frame().locator(`[data-pending="${C.id}"]`).count() === 0)
    await phoneGeometry('Creator Home')
    await shot('03-creator-home')

    // ---------- 3. revocation: Seller requests, Founder Operator revokes, suppressed ----------
    await partnerships('DS-01', 'active')
    const conA = (await consentOf(A.id)).consent_id
    t.ck('the withdrawn request is not in Requests', !(await cs()).consents.some(c => c.promotion_id === C.id && c.status === 'REQUESTED'))
    await panel().locator(`[data-active="${conA}"] [data-revoke]`).click(); await settle(200)
    await panel().locator('[data-revoke-confirm]').click(); await settle(300)
    t.ck('a revocation without a reason is refused', (await result(panel())).kind === 'refused')
    await panel().getByLabel('Reason and evidence (required)').fill('Partnership ended on 1 Dec')
    await panel().locator('[data-revoke-confirm]').click(); await settle(400)
    t.ck('revocation requested: the Promotion stays ACTIVE until Adulis resolves it', (await panel().locator(`[data-active="${conA}"]`).getAttribute('data-status')) === 'REVOCATION_REQUESTED' && (await panel().locator(`[data-active="${conA}"]`).getAttribute('data-promotion-state')) === 'ACTIVE' && await panel().locator('[data-revocation-pending]').count() >= 1)
    await consoleGeometry('Partnerships Active'); await shot('04-revocation-requested')
    await t.section('09 Operator Console'); await settle(300)
    if (d.phone) { await page.getByRole('button', { name: 'Open Operator navigation' }).click(); await settle(250) }
    await page.locator('.operator-console-sidebar nav').getByRole('button', { name: /^Partnership cases/ }).first().click(); await settle(400)
    const opRow = page.locator(`[data-op-revocation="${conA}"]`)
    await opRow.getByLabel('Decision reason (required)').fill('Seller ended the partnership')
    await opRow.getByRole('button', { name: 'Revoke partnership' }).click(); await settle(400)
    t.ck('Founder Operator revokes it', (await result()).kind === 'ok' && (await consentOf(A.id)).status === 'REVOKED')
    t.ck('Operator panel: no horizontal page overflow', (await d.noOverflow('Partnership cases')).ok)
    await creator('AC-CRE-01', 'Promotions')
    t.ck(`Creator mode: ${A.id} is Private, consent invalid, with the revocation shown`, (await frame().locator(`[data-promotion="${A.id}"]`).getAttribute('data-state')) === 'PRIVATE' && /CONSENT_INVALID/.test(await frame().locator(`[data-promotion="${A.id}"] [data-reasons]`).getAttribute('data-reasons')) && /revoked/.test(await frame().locator(`[data-promotion="${A.id}"] [data-consent-status]`).innerText()))
    t.eq('the latch recorded it Private in the store', (await cs()).promotions.find(p => p.promotion_id === A.id).state, 'PRIVATE')
    await shot('05-revoked')

    // ---------- 4. CRE-02 self-promotion: Seller context only ----------
    const S = await author('AC-DS-19-TM01', draft(reg('DS-19', ['DS-19-P01']), { title: 'My bonnet routine', disclosure: 'SELF_PROMOTION' }))
    await creator('AC-DS-19-TM01', 'Home')
    t.ck(`CRE-02 Home: ${S.id} waits for its own Seller with the Seller-mode note, and Creator mode offers no approval`, await frame().locator(`[data-pending="${S.id}"] [data-own-seller]`).count() === 1 && await frame().locator('[data-approve]').count() === 0, S.r)
    let r = await hook({ type: 'DECIDE_CONSENT', member: 'DS-19-TM01', context: 'CREATOR', consent_id: (await consentOf(S.id)).consent_id, decision: 'APPROVE' })
    t.ck('a direct decision through Creator context is refused (WRONG_CONTEXT)', !r.ok && r.code === 'WRONG_CONTEXT', r)
    await frame().locator('nav').last().getByRole('button', { name: 'You', exact: true }).click(); await settle(250)
    await frame().locator('[data-mode-switch="seller"]').click(); await settle(600)
    await frame().locator('nav').last().getByRole('button', { name: 'Profile', exact: true }).click(); await settle(300)
    const comp = frame().locator('[data-companion-partnerships]')
    await comp.scrollIntoViewIfNeeded()
    t.ck('Seller mode (Companion, DS-19 Owner): the request shows Self-promotion', await comp.locator(`[data-request][data-promotion-id="${S.id}"] [data-self-promotion]`).count() === 1 && await comp.locator('[data-own-creator]').count() === 1)
    await phoneGeometry('Companion partnership request', `[data-companion-partnerships] [data-request][data-promotion-id="${S.id}"]`)
    await shot('06-companion-self-promotion')
    await comp.locator(`[data-request][data-promotion-id="${S.id}"] [data-approve]`).click(); await settle(400)
    t.ck('approved in Seller context: published', (await result(comp)).kind === 'ok' && (await cs()).promotions.find(p => p.promotion_id === S.id).current_revision === 1)

    // ---------- 5. verified claiming of an external business reference ----------
    await partnerships('DS-11')
    await panel().locator('[data-claim-input] input, input[data-claim-input]').first().fill('CRE-04-PR04')
    await panel().locator('[data-claim-send]').click(); await settle(300)
    t.ck('DS-11 (a Draft Seller still in admission) cannot claim: no registration bypass', /active, verified Adulis Seller/.test((await result(panel())).text) && (await result(panel())).kind === 'refused')
    await partnerships('DS-15')
    await panel().locator('input[data-claim-input]').fill('https://example.test/cre-04-pr04')
    await panel().locator('[data-claim-send]').click(); await settle(300)
    const claim = (await cs()).claims.at(-1)
    t.ck('DS-15 claims CRE-04-PR04 by its link: REQUESTED, waiting for the Creator; nothing public changes', (await result(panel())).kind === 'ok' && claim.promotion_id === 'CRE-04-PR04' && claim.claimant_seller_id === 'DS-15' && (await panel().locator(`[data-claim="${claim.claim_id}"]`).getAttribute('data-status')) === 'REQUESTED')
    await consoleGeometry('Partnerships claims')
    await creator('AC-CRE-04', 'Home')
    await frame().locator(`[data-review-claim="${claim.claim_id}"]`).click(); await settle(300)
    const sheet = frame().locator(`[data-claim-sheet="${claim.claim_id}"]`)
    t.ck('the claim sheet offers only DS-15 targets', (await sheet.locator('[data-claim-target]').evaluateAll(els => els.map(e => e.dataset.claimTarget))).every(k => k.includes('DS-15-')) && await sheet.locator('[data-claim-target]').count() > 0)
    await phoneGeometry('Claim sheet', '[data-claim-sheet]'); await shot('07-claim-sheet')
    await sheet.locator('[data-claim-target="PRODUCT:DS-15-P01"] input').check()
    await sheet.locator('[data-claim-disclosure]').selectOption('GIFTED')
    await sheet.locator('[data-claim-acknowledge]').click(); await settle(400)
    t.ck('CRE-04 acknowledges: a registered revision waits for DS-15; the external reference is still public', (await result(frame())).kind === 'ok' && (await cs()).claims.find(c => c.claim_id === claim.claim_id).creator_acknowledged && (await consentOf('CRE-04-PR04')).status === 'REQUESTED')
    await partnerships('DS-15')
    const conv = panel().locator('[data-request][data-promotion-id="CRE-04-PR04"]')
    t.ck('DS-15 Requests: the conversion is labelled as the business claim', await conv.locator('[data-claim-conversion]').count() === 1)
    await conv.locator('[data-approve]').click(); await settle(400)
    t.ck('DS-15 confirms: claim completed', (await result(panel())).kind === 'ok' && (await panel().locator(`[data-claim="${claim.claim_id}"]`).getAttribute('data-status')) === 'APPROVED')
    await creator('AC-CRE-04', 'Promotions')
    const p26 = frame().locator('[data-promotion="CRE-04-PR04"]')
    t.ck('Creator mode: CRE-04-PR04 is ACTIVE for Scent Ledger, no longer an external business', (await p26.getAttribute('data-state')) === 'ACTIVE' && /Scent Ledger/.test(await p26.innerText()) && !/doesn't have an account/.test(await p26.innerText()))
    await phoneGeometry('Creator Promotions after the claim'); await shot('08-claimed')
  })
}
