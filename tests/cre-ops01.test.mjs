// CRE-OPS-01 (Batch 29I): Founder Operator Creator / Promotion moderation and scoped Creator notices through the REAL app, marketplace dataset, 1440x900,
// 390x844 and 390x667. 1) Public Guest: Report is an Install prompt. 2) Signed-in Buyer BY-01 reports CRE-01-PR01 (misleading) -> Operator CEO restricts in
// CREATORS > Creator moderation -> CRE-01-PR01 is gone from Search, its detail / share link and the Collection (tombstone) -> Creator CRE-01 sees the notice and
// appeals -> the CEO may not review it (SAME_REVIEWER), the COO/CTO lifts it after a recheck -> still not public until the Creator revalidates -> public
// again. 3) Impersonation report on CRE-03's profile -> suspension -> profile, Search, Promotion share links and For You placements gone at once; Creator
// mode is read-only with the notice. 4) Disputed claim review (DS-15 claims the external CRE-05-PR05, the Creator disputes it). 5) Audited contact correction
// (the founder complaint CRE-CASE-01 on the external CRE-08-PR02). 6) Seller unauthorized-contact complaint
// from Partnerships. Geometry: report sheet inside the phone, Operator queue rows as cards and the drawer full-width on a phone, no page overflow.
import { readFileSync } from 'node:fs'
import { suite, BASE, DATASET } from './harness.mjs'
import { drivers, sellerName } from './sim-helpers.mjs'

const EV = process.env.EVIDENCE_DIR // optional screenshots
const FX = JSON.parse(readFileSync(new URL('../src/creator/data/fixtures.json', import.meta.url), 'utf8'))

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 390, height: 667 }]) {
  await suite('cre-ops01', viewport, async (page, t) => {
    const d = drivers(page, t, viewport)
    const settle = ms => t.settle(ms ?? 350)
    const shot = async name => { if (EV) await page.screenshot({ path: `${EV}/${name}-${viewport.width}x${viewport.height}.png` }) }
    const frame = () => page.locator('.phone-frame')
    const click = async (loc, ms = 350) => { await loc.first().click(); await page.mouse.move(1, 1); await settle(ms) }
    const navBtn = name => frame().locator('nav').last().getByRole('button', { name, exact: true })
    const appBody = () => page.locator('.phone-frame > div:last-child > div').first()
    const hook = a => page.evaluate(x => window.__ADULIS_CREATOR__.act(x), a)
    const cs = () => page.evaluate(() => window.__ADULIS_CREATOR__.state())
    const pscreen = () => page.locator('[data-public-buyer]').getAttribute('data-public-screen')
    const openPublic = async q => { await page.goto(BASE + q, { waitUntil: 'networkidle' }); await settle(500) }
    const result = async scope => { const m = scope.locator('[data-creator-result]').last(); return (await m.count()) ? { kind: await m.getAttribute('data-creator-result'), text: (await m.innerText()).trim() } : { kind: 'none', text: '' } }
    const noOverflow = async label => t.ck(`${label}: no horizontal page overflow`, (await d.noOverflow(label)).ok)
    const toBuyer = async () => {
      await t.section('05 Mobile — Buyer'); await click(page.getByRole('button', { name: 'Explore as guest' }))
      await page.getByLabel('Buyer account (prototype)').selectOption('BY-01'); await settle(600)
    }
    const search = async q => { await click(navBtn('Shop')); await page.getByPlaceholder('Search Products, Scenes, Sellers').fill(q); await settle(450) }
    const goOp = async label => {
      await t.section('09 Operator Console'); await settle(300)
      if (d.phone) { await page.getByRole('button', { name: 'Open Operator navigation' }).click(); await settle(250) }
      await page.locator('.operator-console-sidebar nav').getByRole('button', { name: new RegExp('^' + label) }).first().click(); await settle(400)
    }
    const drawer = () => page.locator('[data-op-drawer]')
    const actAs = async who => { await drawer().getByRole('group', { name: 'Acting Founder Operator' }).getByRole('button', { name: who }).click(); await settle(200) }
    const decide = async (button, reason) => { await drawer().locator('[data-cr-mod-actions] textarea').fill(reason); await click(drawer().getByRole('button', { name: button, exact: true }), 400); return result(drawer()) }
    const closeDrawer = async () => { await drawer().getByRole('button', { name: /^Close/ }).click(); await settle(250) }
    const creatorMode = async (account, tab = 'Home') => {
      await t.section('ADULIS MASTER DEMO'); await settle(400)
      await page.locator('[data-open-creator-mode]').click(); await settle(500)
      await page.locator('[data-creator-account]').selectOption(account); await settle(400)
      await navBtn(tab).click(); await settle(250)
    }
    const inPhone = async (sel, label, fully = false) => {
      const g = await page.evaluate(s => { const f = document.querySelector('.phone-frame').getBoundingClientRect(), e = document.querySelector(s)?.getBoundingClientRect(); return e && { e: [e.left, e.top, e.right, e.bottom], f: [f.left, f.top, f.right, f.bottom] } }, sel)
      t.ck(`${label}: inside the phone screen`, !!g && g.e[0] >= g.f[0] - 1 && g.e[2] <= g.f[2] + 1 && (!fully || (g.e[1] >= g.f[1] - 1 && g.e[3] <= g.f[3] + 1)), g)
    }
    const opGeometry = async label => {
      const g = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('[data-cr-mod]')].map(r => r.getBoundingClientRect()), head = document.querySelector('[data-op-panel="creator-moderation"] .rtable-head')
        const btns = [...document.querySelectorAll('[data-op-panel="creator-moderation"] button')].map(b => b.getBoundingClientRect()).filter(r => r.width > 0)
        return { rows: rows.length, tallest: Math.max(...rows.map(r => r.height)), headShown: !!head && getComputedStyle(head).display !== 'none', out: btns.filter(r => r.right > innerWidth + 1 || r.left < -1).length, vw: innerWidth }
      })
      // On a phone the rtable rows become stacked cards (header hidden, each row a multi-line card); on desktop a one-line table row.
      t.ck(`${label}: ${d.phone ? 'rows are cards (table header hidden, stacked fields)' : 'table rows with a header'}; every button on screen`, g.rows > 0 && g.out === 0 && (d.phone ? !g.headShown && g.tallest > 90 : g.headShown && g.tallest < 90), g)
      await noOverflow(label)
    }

    t.ck('this suite runs on the marketplace dataset', DATASET === 'marketplace', DATASET)
    await t.open(); await settle(300)
    t.ck('the app starts in the current MVP (no simulation badge): moderation is not commerce', await page.getByText('INTERNAL SIMULATION · DEMO').count() === 0)

    // ---------- 1. public Guest: reporting is an account action -> Install prompt ----------
    await openPublic('?surface=web&view=promotion&id=cre-01-pr01')
    t.eq('public: CRE-01-PR01 detail opens', await pscreen(), 'promotion')
    await click(page.locator('[data-report-promotion]'))
    const dlg = page.getByRole('dialog', { name: 'Install Adulis' })
    t.ck('public Guest: Report opens the Install prompt and no report sheet', await dlg.count() === 1 && await page.locator('[data-creator-report]').count() === 0)
    if (await dlg.count()) await click(dlg.getByRole('button', { name: 'Not now' }), 250)
    t.eq('public Guest: no case was opened', (await cs()).cases.length, FX.moderation_cases.length)
    await t.open(); await settle(300)

    // ---------- 2. Buyer reports CRE-01-PR01 -> restrict -> gone everywhere -> appeal -> restore -> revalidate ----------
    await toBuyer()
    await search('wardrobe')
    await click(page.locator('[data-promotion-card="CRE-01-PR01"] button'))
    t.eq('Buyer BY-01 opens CRE-01-PR01 from Search', await page.locator('[data-promotion-detail]').getAttribute('data-promotion-id'), 'CRE-01-PR01')
    const actions = await page.locator('[role="group"][aria-label="Promotion actions"] button').evaluateAll(b => b.map(x => { const r = x.getBoundingClientRect(); return [r.left, r.right] }))
    const col = await appBody().boundingBox()
    t.ck('Promotion actions (Like, Save, Share, Report) all inside the app column', actions.length === 4 && actions.every(([l, r]) => l >= col.x - 1 && r <= col.x + col.width + 1), { actions, col })
    await click(page.locator('[data-report-promotion]'))
    t.ck('signed-in Buyer: the report sheet offers exactly the Promotion reasons', (await page.locator('[data-report-reason]').evaluateAll(e => e.map(x => x.getAttribute('data-report-reason')))).join() === 'MISLEADING_PROMOTION,UNAUTHORIZED_BUSINESS_CONTACT')
    await inPhone('[data-creator-report]', 'report sheet')
    await shot('01-report-sheet')
    await click(page.locator('[data-report-reason="MISLEADING_PROMOTION"]'), 150)
    await page.locator('[data-creator-report] textarea').fill('The fabric claim is not on the Product.')
    await click(page.locator('[data-report-submit]'), 400)
    t.eq('report submitted', await page.locator('[data-report-result]').getAttribute('data-report-result'), 'ok')
    const k1 = (await cs()).cases.at(-1)
    t.ck(`a new OPEN case ${k1.case_id} for CRE-01-PR01 (MISLEADING_PROMOTION, reporter role BUYER)`, k1.status === 'OPEN' && k1.target_id === 'CRE-01-PR01' && k1.reason === 'MISLEADING_PROMOTION' && k1.reporter_kind === 'BUYER', k1)
    t.ck('the report alone changes nothing public (no takedown on a Buyer report)', await page.locator('[data-promotion-detail]').count() === 1)

    await goOp('Creator moderation')
    t.ck('Operator CREATORS > Creator moderation lists the new case as waiting', await page.locator(`[data-cr-mod="${k1.case_id}"][data-status="OPEN"]`).count() === 1)
    t.ck('no pre-approval queue: only reported cases are listed (never every Promotion)', await page.locator('[data-cr-mod]').count() < 10)
    await opGeometry('moderation queue'); await shot('02-queue')
    await click(page.locator(`[data-cr-mod="${k1.case_id}"]`).getByRole('button'))
    const box = await drawer().locator('.operator-panel').boundingBox()
    t.ck('case drawer: within the viewport (full width on a phone)', !!box && box.x + box.width <= viewport.width + 1 && (!d.phone || box.width >= viewport.width - 2), box)
    const dtext = await drawer().innerText()
    t.ck('drawer: evidence snapshot (revision, hash, reporter\'s words) and reporter shown as a role only', /revision \d+ · hash [0-9a-f]{8}/.test(dtext) && /The fabric claim is not on the Product/.test(dtext) && /buyer · 1 report \(identities withheld\)/.test(dtext) && !/BY-01|AC-BY-01/.test(dtext), dtext.slice(0, 300))
    await actAs('CEO')
    let r = await decide('Restrict Promotion', '')
    t.ck('Restrict without a reason: refused', r.kind === 'refused', r)
    r = await decide('Restrict Promotion', 'The fabric claim contradicts the Seller Product record.')
    t.ck('CEO restricts CRE-01-PR01', r.kind === 'ok' && (await cs()).promotions.find(p => p.promotion_id === 'CRE-01-PR01').state === 'RESTRICTED', r)
    t.ck('append-only history in the drawer: report then restriction', (await drawer().locator('[data-cr-event]').evaluateAll(e => e.map(x => x.getAttribute('data-cr-event')))).join() === 'REPORT,RESTRICT_PROMOTION')
    await shot('03-drawer'); await closeDrawer()

    await openPublic('?surface=web&view=promotion&id=cre-01-pr01')
    t.eq('restricted: the shared Promotion link is the generic unavailable page', await pscreen(), 'unavailable')
    await t.open(); await settle(300)
    await toBuyer()
    await search('wardrobe')
    t.ck('restricted: gone from Search', await page.locator('[data-promotion-card="CRE-01-PR01"]').count() === 0)
    await click(navBtn('Saved'))
    await click(appBody().locator('button').filter({ hasText: /· 2 Promotions/ }))
    t.ck('restricted: the saved Promotion is a tombstone in the Collection (names nothing)', await page.locator('[data-saved-promotion="CRE-01-PR01"][data-available="false"]').count() === 1 && !(await appBody().innerText()).includes('Monday wardrobe in motion'))

    await creatorMode('AC-CRE-01')
    const notice = frame().locator(`[data-notice="MODERATION_DECISION"]`).filter({ has: page.locator(`[data-appeal="${k1.case_id}"]`) })
    t.ck('Creator CRE-01 Home: the moderation notice with the reason and an Appeal action', await notice.count() === 1 && /fabric claim contradicts/.test(await notice.innerText()) && !/The fabric claim is not on the Product/.test(await frame().locator('[data-creator-notices]').innerText()))
    await inPhone('[data-creator-notices]', 'notices list')
    await click(notice.locator(`[data-appeal="${k1.case_id}"]`), 200)
    await frame().locator(`[data-appeal-form="${k1.case_id}"] textarea`).fill('The fabric is printed on the Seller\'s tag photo.')
    await click(frame().locator('[data-appeal-submit]'), 400)
    t.ck('the Creator appeals: case APPEALED, the Appeal action is gone', (await cs()).cases.find(k => k.case_id === k1.case_id).status === 'APPEALED' && await frame().locator(`[data-appeal="${k1.case_id}"]`).count() === 0)
    await shot('04-notice-appeal')

    await goOp('Creator moderation')
    await click(page.locator(`[data-cr-mod="${k1.case_id}"]`).getByRole('button'))
    t.ck('drawer: the appeal statement waits for the other Founder Operator', /tag photo/.test(await drawer().locator('[data-cr-appeal]').innerText()) && (await drawer().locator('[data-cr-appeal]').getAttribute('data-cr-appeal')) === 'pending')
    await actAs('CEO')
    r = await decide('Lift restriction (recheck now)', 'Reviewing my own decision')
    t.ck('the deciding CEO cannot review the appeal (refused)', r.kind === 'refused' && /other Founder Operator/.test(r.text), r)
    await actAs('COO/CTO')
    r = await decide('Lift restriction (recheck now)', 'The tag photo supports the claim.')
    t.ck('COO/CTO lifts the restriction after a current eligibility recheck', r.kind === 'ok' && /recheck/.test(r.text), r)
    const p2 = (await cs()).promotions.find(p => p.promotion_id === 'CRE-01-PR01')
    t.ck('no automatic resurrection: CRE-01-PR01 is Private (revalidation required)', p2.state === 'PRIVATE' && p2.private_reason === 'REVALIDATION_REQUIRED', p2)
    await closeDrawer()
    await openPublic('?surface=web&view=promotion&id=cre-01-pr01')
    t.eq('after restoration, before revalidation: still unavailable publicly', await pscreen(), 'unavailable')
    await t.open(); await settle(300)
    await creatorMode('AC-CRE-01')
    t.ck('Creator Home: "Appeal accepted" notice', await frame().locator('[data-notice="APPEAL_OUTCOME"]').filter({ hasText: 'Appeal accepted' }).count() === 1)
    await navBtn('Promotions').click(); await settle(250)
    await click(frame().locator('[data-promotion="CRE-01-PR01"] [data-act="REPUBLISH"]'), 400)
    t.eq('the Creator revalidates and republishes: CRE-01-PR01 ACTIVE', await frame().locator('[data-promotion="CRE-01-PR01"]').getAttribute('data-state'), 'ACTIVE')
    await openPublic('?surface=web&view=promotion&id=cre-01-pr01')
    t.eq('public again: the shared link opens the Promotion', await pscreen(), 'promotion')
    await t.open(); await settle(300)

    // ---------- 3. impersonation report -> Creator suspension removes every projection at once ----------
    await toBuyer()
    await search('selam') // Top lists Creators and Promotions
    await click(page.locator('[data-creator-result="selam-creator-demo"]'))
    await click(page.locator('[data-report-creator]'))
    t.ck('Creator profile report: Impersonation is the reason offered', (await page.locator('[data-report-reason]').evaluateAll(e => e.map(x => x.getAttribute('data-report-reason')))).join() === 'IMPERSONATION')
    await click(page.locator('[data-report-reason="IMPERSONATION"]'), 150)
    await click(page.locator('[data-report-submit]'), 400)
    const k2 = (await cs()).cases.at(-1)
    t.ck(`impersonation report opens ${k2.case_id} on CRE-03's profile`, k2.target_type === 'CREATOR_PROFILE' && k2.target_id === 'CRE-03' && k2.reason === 'IMPERSONATION', k2)
    await goOp('Creator moderation')
    await click(page.locator(`[data-cr-mod="${k2.case_id}"]`).getByRole('button'))
    await actAs('CEO')
    r = await decide('Suspend Creator', 'Presents itself as an official brand account.')
    t.ck('CEO suspends CRE-03', r.kind === 'ok' && (await cs()).creators.find(c => c.creator_id === 'CRE-03').state === 'SUSPENDED', r)
    await closeDrawer()
    await openPublic('?surface=web&view=creator&id=selam-creator-demo')
    t.eq('suspended: public profile link unavailable', await pscreen(), 'unavailable')
    await openPublic('?surface=web&view=promotion&id=cre-03-pr02')
    t.eq('suspended: its Promotion share links unavailable (CRE-03-PR02)', await pscreen(), 'unavailable')
    await t.open(); await settle(300)
    await toBuyer()
    await search('selam')
    t.ck('suspended: no Creator result and none of its Promotions in Search', await page.locator('[data-creator-result="selam-creator-demo"]').count() === 0 && await page.locator('[data-promotion-card="CRE-03-PR02"], [data-promotion-card="CRE-03-PR03"], [data-promotion-card="CRE-03-PR05"]').count() === 0)
    await click(navBtn('Home'))
    const exp = page.locator('[data-fyp-experiment]')
    await exp.check(); await settle(500)
    const placed = await page.locator('[data-fyp-placement]').evaluateAll(e => e.map(x => x.getAttribute('data-fyp-placement')))
    t.ck('suspended: For You placements never name its Promotions (CRE-03-PRnn)', !placed.some(id => id.startsWith('CRE-03-')), placed)
    await exp.uncheck(); await settle(300)
    await creatorMode('AC-CRE-03')
    t.ck('Creator mode (CRE-03): suspended, read-only, notice with Appeal', await frame().locator('[data-creator-suspended]').count() === 1 && await frame().locator(`[data-appeal="${k2.case_id}"]`).count() === 1)

    // ---------- 4. disputed claim review ----------
    const ask = await hook({ type: 'REQUEST_CLAIM', member: 'DS-15-TM01', context: 'SELLER', promotion_id: 'CRE-05-PR05' })
    const XBC = (await cs()).claims.at(-1), XCASE = XBC?.case_id
    const disp = await hook({ type: 'DISPUTE_CLAIM', account: 'AC-CRE-05', promotion_id: 'CRE-05-PR05', claim_id: XBC?.claim_id, reason: 'A different pottery shop.' })
    t.ck('setup: the DS-15 Owner claims the external CRE-05-PR05 and its Creator CRE-05 disputes the claim', ask.ok && disp.ok, [ask, disp])
    await goOp('Partnership cases')
    const claim = page.locator(`[data-op-claim="${XBC.claim_id}"]`)
    t.eq('Partnership cases: the claim is listed as DISPUTED', await claim.getAttribute('data-status'), 'DISPUTED')
    await claim.locator('textarea').fill('The claimant is a different business.')
    await click(claim.getByRole('button', { name: 'Reject claim' }), 400)
    t.ck('the Operator rejects the disputed claim: REJECTED, the case is dismissed', (await cs()).claims.find(c => c.claim_id === XBC.claim_id).status === 'REJECTED' && (await cs()).cases.find(k => k.case_id === XCASE).status === 'DISMISSED')
    await noOverflow('Partnership cases')

    // ---------- 5. audited contact correction (CRE-CASE-01, the external CRE-08-PR02 of the suspended CRE-08) ----------
    await goOp('Creator moderation')
    await click(page.getByRole('group', { name: 'Case filter' }).getByRole('button', { name: 'All' }), 250)
    await click(page.locator('[data-cr-mod="CRE-CASE-01"]').getByRole('button'))
    await actAs('CEO')
    const fix = drawer().locator('[data-cr-correct="CRE-08-PR02"]')
    t.ck('CRE-CASE-01 drawer: contact correction form for the external business', await fix.count() === 1)
    await fix.locator('[data-cr-correct-field="phones"]').fill('+251 911 000 222')
    await fix.locator('textarea').fill('The business asked for its old number to be removed.')
    await click(fix.getByRole('button', { name: 'Publish corrected contact data' }), 400)
    const cc = (await cs()).cases.at(-1)
    t.ck('correction published and audited as its own case (CONTACT_CORRECTED, history entry by OP-FO-01)', (await result(drawer())).kind === 'ok' && cc.outcome === 'CONTACT_CORRECTED' && cc.target_id === 'CRE-08-PR02' && cc.history?.[0]?.actor === 'OP-FO-01', cc)
    await closeDrawer()

    // ---------- 6. Seller unauthorized-contact complaint from Partnerships ----------
    await t.section('08 Seller Console'); await settle(400)
    await page.getByRole('button', { name: /Switch Seller/ }).click(); await settle(300)
    await page.getByRole('menuitemradio', { name: new RegExp(sellerName('DS-15')) }).click(); await settle(500)
    if (d.phone) { await page.getByRole('button', { name: 'Open Seller Console navigation' }).click(); await settle(300) }
    await page.locator('.seller-console-sidebar nav').getByRole('button', { name: /^Partnerships/ }).first().click(); await settle(400)
    await page.locator('[data-claim-input]').fill('CRE-04-PR04')
    await click(page.locator('[data-contact-complaint]'), 400)
    const p26 = (await cs()).promotions.find(p => p.promotion_id === 'CRE-04-PR04'), k3 = (await cs()).cases.at(-1)
    t.ck('DS-15 Owner complains about CRE-04-PR04: hidden while Adulis investigates (TEMPORARY_SUPPRESSION, case OPEN, reporter SELLER)', p26.state === 'RESTRICTED' && k3.outcome === 'TEMPORARY_SUPPRESSION' && k3.status === 'OPEN' && k3.reporter_kind === 'SELLER', [p26.state, k3])
    await noOverflow('Partnerships complaint')
  })
}
