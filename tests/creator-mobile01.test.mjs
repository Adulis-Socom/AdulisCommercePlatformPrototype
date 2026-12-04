// CRE-MOBILE-01 (Batch 29E): Creator mode, the fourth ordinary Mobile App acting context, through the REAL app on the marketplace dataset. Testing entry
// (Master Demo, Prototype Guide) -> CRE-01 Amira Home / Promotions / Analytics / You (founder Creator package, PROTO-PRESENTATION-001); filters and
// eligibility reasons; pin, move up, unpin order; withdraw, revalidate, archive; suspended read-only (CRE-08) and pre-approval (CRE-06: no mode); CRE-02 Nahom
// (Account AC-DS-19-TM01, also the Signal Room DS-19 Owner): Creator -> Seller mode -> Creator -> Seller with independent permissions; a Buyer approved through the 29D flow: Buyer -> Creator -> Buyer. Geometry at 1440x900,
// 390x844 and 390x667: bottom navigation at the foot of the phone screen, sheets inside it, no horizontal page overflow. Legacy: no Creator mode.
import { suite, DATASET } from './harness.mjs'
import { drivers } from './sim-helpers.mjs'

const EV = process.env.EVIDENCE_DIR // optional: save the walkthrough screenshots there

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 390, height: 667 }]) {
  await suite('creator-mobile01', viewport, async (page, t) => {
    const d = drivers(page, t, viewport)
    const settle = ms => t.settle(ms ?? 350)
    const frame = () => page.locator('.phone-frame')
    const mode = () => frame().locator('[data-creator-mode]')
    const shot = async name => { if (EV) await page.screenshot({ path: `${EV}/${name}-${viewport.width}x${viewport.height}.png` }) }
    const hook = a => page.evaluate(x => window.__ADULIS_CREATOR__.act(x), a)
    const result = async () => { const m = frame().locator('[data-creator-result]').last(); return { kind: await m.getAttribute('data-creator-result'), text: (await m.innerText()).trim() } }
    const tab = async name => { await frame().locator('nav').last().getByRole('button', { name, exact: true }).click(); await settle(250) }
    const promo = id => frame().locator(`[data-promotion="${id}"]`)
    const actOn = async (id, act) => { await promo(id).locator(`[data-act="${act}"]`).click(); await settle(250) }
    const rows = () => frame().locator('[data-promotion]').evaluateAll(els => els.map(e => `${e.dataset.promotion}:${e.dataset.pin}`))
    const geometry = async label => {
      // The page scrolls to the foot of the phone first, as a person does: on a phone the frame is the viewport height minus the section bar and label.
      await frame().evaluate(f => f.scrollIntoView({ block: 'end' })); await settle(150)
      const g = await page.evaluate(() => { const f = document.querySelector('.phone-frame').getBoundingClientRect(), n = [...document.querySelectorAll('.phone-frame nav')].at(-1).getBoundingClientRect(); return { fb: f.bottom, nb: n.bottom, nt: n.top, vh: innerHeight } })
      // On a phone the frame is 100dvh - 104 px tall (index.css): without a prototype toolbar above it (Seller / Courier style) it ends up to 12 px above the
      // viewport's foot, with one it scrolls to the foot. On desktop it is the 390x844 bezel in the scrolling stage (the established baseline).
      t.ck(`${label}: the bottom navigation sits at the foot of the phone screen${d.phone ? ', fully visible at the foot of the viewport' : ''}`, Math.abs(g.fb - g.nb) <= 2 && g.nb - g.nt < 100 && (!d.phone || (g.nb <= g.vh + 1 && g.nb >= g.vh - 14)), g)
      t.ck(`${label}: no horizontal page overflow at ${viewport.width}x${viewport.height}`, (await d.noOverflow(label)).ok)
      t.ck(`${label}: the screen content does not scroll sideways`, await page.evaluate(() => [...document.querySelectorAll('.phone-frame [data-creator-mode] > div')].every(e => e.scrollWidth <= e.clientWidth + 1)))
    }
    const inside = async (sel, label) => {
      const g = await page.evaluate(s => { const f = document.querySelector('.phone-frame').getBoundingClientRect(), e = document.querySelector(s)?.getBoundingClientRect(); return e && { e: [e.left, e.top, e.right, e.bottom], f: [f.left, f.top, f.right, f.bottom] } }, sel)
      t.ck(`${label}: inside the phone screen`, !!g && g.e[0] >= g.f[0] - 1 && g.e[1] >= g.f[1] - 1 && g.e[2] <= g.f[2] + 1 && g.e[3] <= g.f[3] + 1, g)
    }
    const chooseCreator = async account => { await page.locator('[data-creator-account]').selectOption(account); await settle(400) }

    t.ck('this suite runs on the marketplace dataset', DATASET === 'marketplace', DATASET)
    await t.open(); await settle(300)
    t.ck('the app starts in the current MVP: Creator mode is shown there (FDA-131)', await page.getByText('INTERNAL SIMULATION · DEMO').count() === 0)

    // ---------- 1. testing entry and Home ----------
    t.ck('Master Demo (marketplace) offers the Creator Mobile Mode testing entry', await page.locator('[data-open-creator-mode]').count() === 1)
    await page.locator('[data-open-creator-mode]').click(); await settle(500)
    t.eq('the entry opens Creator mode as CRE-01 (approved)', [await mode().getAttribute('data-creator-mode'), await mode().getAttribute('data-creator-id')].join(), 'APPROVED,CRE-01')
    t.eq('four tabs: Home, Promotions, Analytics, You', (await frame().locator('nav').last().locator('button').allInnerTexts()).map(s => s.trim()).join(), 'Home,Promotions,Analytics,You')
    await geometry('Creator Home'); await shot('01-home')
    const home = () => frame().locator('[data-creator-home]')
    t.ck('Home: identity (name, handle, Market) and the portrait slot (the harness 404s the local founder photographs, so the labelled initials placeholder shows)', /Amira/.test(await home().innerText()) && /@amira-creator-demo · Ethiopia/.test(await home().innerText()) && await home().locator('[data-creator-portrait="placeholder"]').count() === 1)
    t.ck('Home: verification status Approved and the badge says what it is NOT (Seller trust, provider, Adulis endorsement)', (await home().locator('[data-creator-status]').getAttribute('data-creator-status')) === 'APPROVED' && /not a Seller trust level, not an endorsement by TikTok or Instagram, and not an Adulis endorsement/.test(await home().locator('[data-creator-badge]').innerText()))
    const summary = {}
    for (const s of ['DRAFT', 'PENDING_SELLER', 'SCHEDULED', 'ACTIVE', 'PRIVATE', 'EXPIRED', 'RESTRICTED', 'ARCHIVED']) summary[s] = Number((await home().locator(`[data-summary="${s}"] span`).first().innerText()).trim())
    t.eq('Home: Promotion summary by canonical state', JSON.stringify(summary), JSON.stringify({ DRAFT: 1, PENDING_SELLER: 1, SCHEDULED: 1, ACTIVE: 3, PRIVATE: 1, EXPIRED: 1, RESTRICTED: 0, ARCHIVED: 0 }))
    t.ck('Home: pending Seller decision CRE-01-PR04 (waiting for its Seller)', await home().locator('[data-pending="CRE-01-PR04"]').count() === 1 && /Waiting for/.test(await home().locator('[data-pending="CRE-01-PR04"]').innerText()))
    t.ck('Home: upcoming scheduled publication CRE-01-PR03 with its Market-local start (founder 8 Dec 09:00 UTC, shifted by the one common delta)', /Starts 3 Dec 2026, 10:00 EAT/.test(await home().locator('[data-upcoming-item="CRE-01-PR03"]').innerText()))
    t.ck('Home: action-required issue for the Private CRE-01-PR05 (out of stock, CRE-QA-05)', /out of stock/.test(await home().locator('[data-issue="CRE-01-PR05"]').innerText()))
    t.ck('Home: non-financial referral performance, labelled SYNTHETIC, counts are actions not people', await home().locator('[data-referral-summary] [data-metric]').count() === 7 && /SYNTHETIC DEMO BASELINE/.test(await home().locator('[data-synthetic]').innerText()) && /not unique people/.test(await home().locator('[data-synthetic]').innerText()))
    t.ck('Creator mode shows no money, Orders, payment or commission figures (current MVP)', !/ETB|\bpaid\b|payout|commission rate|Order total/i.test(await frame().innerText()))

    // ---------- 2. Promotions: filters, reasons, pins, withdraw, revalidate, archive ----------
    await tab('Promotions'); await geometry('Creator Promotions')
    t.eq('Promotions: All lists the eight CRE-01 Promotions, the pinned one first', (await rows()).slice(0, 1).join(), 'CRE-01-PR01:1')
    await frame().locator('[data-filter="PRIVATE"]').click(); await settle(200)
    t.ck('filter Private: only the Private Promotion CRE-01-PR05, with its eligibility reason', (await rows()).length === 1 && (await promo('CRE-01-PR05').getAttribute('data-state')) === 'PRIVATE' && /TARGET_OUT_OF_STOCK/.test(await promo('CRE-01-PR05').locator('[data-reasons]').getAttribute('data-reasons')))
    await frame().locator('[data-filter="EXPIRED"]').click(); await settle(200)
    t.ck('filter Expired: CRE-01-PR07 alone, with no Pin or Withdraw (nothing public to change)', (await rows()).join() === 'CRE-01-PR07:' && await promo('CRE-01-PR07').locator('[data-act="PIN"], [data-act="WITHDRAW"]').count() === 0)
    await frame().locator('[data-filter="ALL"]').click(); await settle(200)
    await actOn('CRE-01-PR06', 'PIN')
    t.ck('Pin CRE-01-PR06: appended as position 2', (await result()).kind === 'ok' && (await promo('CRE-01-PR06').getAttribute('data-pin')) === '2' && (await rows()).slice(0, 2).join() === 'CRE-01-PR01:1,CRE-01-PR06:2', await rows())
    await actOn('CRE-01-PR06', 'PIN_UP')
    t.eq('Move up: CRE-01-PR06 before CRE-01-PR01', (await rows()).slice(0, 2).join(), 'CRE-01-PR06:1,CRE-01-PR01:2')
    await actOn('CRE-01-PR01', 'UNPIN')
    t.eq('Unpin CRE-01-PR01: the remaining pin renumbers to 1 and leads the list', (await rows()).slice(0, 1).join(), 'CRE-01-PR06:1')
    await actOn('CRE-01-PR02', 'WITHDRAW')
    t.ck('Withdraw CRE-01-PR02: Private, reason "you withdrew it"', (await promo('CRE-01-PR02').getAttribute('data-state')) === 'PRIVATE' && (await promo('CRE-01-PR02').locator('[data-reasons]').getAttribute('data-reasons')) === 'OWNER_WITHDRAWN' && /you withdrew it/.test(await promo('CRE-01-PR02').innerText()))
    await actOn('CRE-01-PR02', 'REPUBLISH')
    t.ck('Revalidate and republish CRE-01-PR02: every check passes, Active again', (await result()).kind === 'ok' && (await promo('CRE-01-PR02').getAttribute('data-state')) === 'ACTIVE')
    await actOn('CRE-01-PR05', 'REPUBLISH')
    let r = await result()
    t.ck('Revalidate CRE-01-PR05: refused by the action layer with the eligibility reason (CRE-QA-05), still Private', r.kind === 'refused' && /out of stock/.test(r.text) && (await promo('CRE-01-PR05').getAttribute('data-state')) === 'PRIVATE', r)
    await actOn('CRE-01-PR04', 'ARCHIVE')
    t.ck('Archive asks for confirmation (and says the Seller request is withdrawn)', /open Seller request is withdrawn/.test(await promo('CRE-01-PR04').locator('[data-confirm-archive]').innerText()))
    await promo('CRE-01-PR04').locator('[data-confirm-archive]').getByRole('button', { name: 'Archive', exact: true }).click(); await settle(250)
    t.ck('Archive CRE-01-PR04: Archived, no further actions', (await promo('CRE-01-PR04').getAttribute('data-state')) === 'ARCHIVED' && await promo('CRE-01-PR04').locator('[data-act]').count() === 0)
    t.ck('an archived Promotion offers no Archive', await promo('CRE-01-PR04').locator('[data-act="ARCHIVE"]').count() === 0)
    await frame().locator('[data-new-promotion]').click(); await settle(200)
    // 29F (PROM-001) replaced the 29E authoring seam with the editor (covered in depth by prom001.test.mjs); closing it changes nothing.
    t.ck('New Promotion opens the Promotion editor inside the phone', await frame().locator('[data-promotion-editor="new"]').count() === 1)
    await inside('[data-promotion-editor]', 'Promotion editor'); await shot('02-promotions')
    await frame().locator('[data-promotion-editor]').getByRole('button', { name: 'Close', exact: true }).click(); await settle(200)
    t.ck('closing the editor without saving creates nothing', await frame().locator('[data-promotion]').count() === 8)
    await tab('Home')
    t.ck('Home follows the store: CRE-01-PR04 left Pending Seller decisions and the Archived count is 1', await home().locator('[data-pending="CRE-01-PR04"]').count() === 0 && (await home().locator('[data-summary="ARCHIVED"] span').first().innerText()).trim() === '1')

    // ---------- 3. Analytics ----------
    await tab('Analytics'); await geometry('Creator Analytics')
    const an = frame().locator('[data-creator-analytics]')
    // CRE-ATTR-01 (29H) replaced the export seam: seven baseline counts (phone taps now apart from other outbound), the CSV and printable report controls.
    t.ck('Analytics: freshness line, SYNTHETIC label, seven baseline action counts, eight weeks, per-Promotion rows', /fixed baseline, not live/.test(await an.locator('[data-freshness]').innerText()) && await an.locator('[data-synthetic]').count() === 1 && await an.locator('[data-analytics-metric]').count() === 7 && await an.locator('[data-week]').count() === 8 && await an.locator('[data-promotion-metrics]').count() > 0)
    t.ck('Analytics: CSV and printable report exports (CRE-ATTR-01) and no revenue figure', await an.locator('[data-export-csv]').count() === 1 && await an.locator('[data-open-report]').count() === 1 && !/ETB/.test(await an.innerText()))
    await shot('03-analytics')

    // ---------- 4. You ----------
    await tab('You'); await geometry('Creator You')
    const you = frame().locator('[data-creator-you]')
    t.ck('You: portrait slot (placeholder while the local photographs are absent), name, handle', await you.locator('[data-creator-portrait="placeholder"]').count() >= 1 && /Fictional demo Creator/.test(await you.innerText()) && (await you.locator('[data-creator-name]').innerText()).trim() === 'Amira')
    await you.locator('[data-bio-editor] textarea').fill('Practical outfits and everyday city life. Edited in Creator mode.'); await you.getByRole('button', { name: 'Save bio' }).click(); await settle(250)
    t.ck('You: bio saved through the action layer and shown in the public profile preview', (await result()).kind === 'ok' && /Edited in Creator mode/.test(await you.locator('[data-profile-preview]').innerText()))
    t.ck('You: connected social identities (two verified, simulated)', await you.locator('[data-creator-link][data-link-status="VERIFIED"]').count() === 2)
    t.eq('You: the public profile preview lists the pinned eligible Promotion first', (await you.locator('[data-preview-item]').evaluateAll(e => e.map(x => x.dataset.previewItem))).slice(0, 1).join(), 'CRE-01-PR06')
    t.ck('You: Share link on the proposed /c/ route and Account settings', /\/c\/amira-creator-demo$/m.test(await you.locator('[data-creator-share]').innerText()) && await you.locator('[data-account-settings]').count() === 1)
    t.eq('You: CRE-01 owns no Seller, so the only mode switch is back to its own Buyer mode (CRE-UX-02)', (await you.locator('[data-mode-switch]').evaluateAll(e => e.map(x => x.dataset.modeSwitch))).join(), 'buyer')
    await you.getByRole('button', { name: 'Connect Instagram' }).click(); await settle(250)
    await inside('[data-creator-authorize] > div', 'simulated authorization sheet in Creator mode')
    await frame().locator('[data-creator-authorize]').getByRole('button', { name: 'Cancel' }).click(); await settle(200)
    await shot('04-you')

    // ---------- 5. suspended (read-only) and pre-approval (no mode) ----------
    await chooseCreator('AC-CRE-08')
    t.eq('CRE-08 (suspended) opens Creator mode read-only', await mode().getAttribute('data-creator-mode'), 'SUSPENDED')
    t.ck('suspended: the notice is shown and no badge', await frame().locator('[data-creator-suspended]').count() === 1 && await frame().locator('[data-creator-badge]').count() === 0)
    await tab('Promotions')
    t.ck('suspended: no New Promotion and no Promotion actions', await frame().locator('[data-new-promotion], [data-act]').count() === 0 && (await promo('CRE-08-PR01').getAttribute('data-state')) === 'PRIVATE')
    r = await hook({ type: 'WITHDRAW', account: 'AC-CRE-08', promotion_id: 'CRE-08-PR01' })
    t.ck('suspended: the action layer refuses a direct call (CREATOR_SUSPENDED)', !r.ok && r.code === 'CREATOR_SUSPENDED', r)
    await tab('You')
    t.ck('suspended: no bio editor, no identity changes, no Share', await frame().locator('[data-bio-editor], [data-creator-share]').count() === 0 && await frame().getByRole('button', { name: 'Disconnect' }).count() === 0)
    await geometry('Suspended You'); await shot('05-suspended')
    await chooseCreator('AC-CRE-06')
    t.eq('CRE-06 (pending review, exactly 25,000) is not offered Creator mode', await mode().getAttribute('data-creator-mode'), 'unavailable')

    // ---------- 6. CRE-02 Nahom: Creator <-> Seller with independent permissions ----------
    await chooseCreator('AC-DS-19-TM01')
    t.eq('CRE-02 opens in Creator mode', await mode().getAttribute('data-creator-id'), 'CRE-02')
    t.ck('Creator mode has no Seller controls (store open, Seller Console, inbox)', await frame().locator('[data-toggle-store], [data-open-console], [data-profile-menu]').count() === 0)
    t.ck('Home: CRE-02-PR04 is a scheduled publication (its Seller already approved); nothing waits for a Seller decision', await frame().locator('[data-upcoming-item="CRE-02-PR04"]').count() === 1 && await frame().locator('[data-pending]').count() === 0)
    r = await hook({ type: 'WITHDRAW', account: 'AC-DS-19-TM02', promotion_id: 'CRE-02-PR01' })
    t.ck('a DS-19 team member cannot manage CRE-02 Promotions (NOT_OWNER)', !r.ok && r.code === 'NOT_OWNER', r)
    await tab('You')
    await frame().locator('[data-mode-switch="seller"]').click(); await settle(600)
    t.ck('Switch to Seller mode: the Companion opens on Signal Room (DS-19), acting as the Owner, with no Creator screen', /SELLER COMPANION · SIGNAL ROOM/.test(await page.locator('.phone-stage > p').first().textContent()) && await mode().count() === 0)
    await frame().locator('nav').last().getByRole('button', { name: 'Profile', exact: true }).click(); await settle(300)
    await frame().locator('[data-profile-menu]').click(); await settle(250)
    t.ck('Seller mode profile menu: Store open (Seller permission) and Switch to Creator mode (same Account)', await frame().locator('[data-toggle-store]').count() === 1 && await frame().locator('[data-mode-switch="creator"]').count() === 1)
    await frame().locator('[data-mode-switch="creator"]').click(); await settle(400)
    t.ck('Switch to Creator mode from Seller mode: CRE-02 in the same phone, without a sign-in', (await mode().getAttribute('data-creator-id')) === 'CRE-02' && await frame().getByText(/Sign in|Log in/).count() === 0)
    await geometry('Creator mode from the Companion')
    await tab('You')
    await frame().locator('[data-mode-switch="seller"]').click(); await settle(400)
    t.ck('Switch back to Seller mode: the Companion again', await mode().count() === 0 && /SELLER COMPANION/.test(await page.locator('.phone-stage > p').first().textContent()))
    await frame().locator('nav').last().getByRole('button', { name: 'Team', exact: true }).click(); await settle(300)
    await frame().locator('[data-acting-as]').click(); await settle(250)
    await frame().locator('[data-act-as="DS-19-TM02"]').click(); await settle(300)
    await frame().locator('nav').last().getByRole('button', { name: 'Profile', exact: true }).click(); await settle(300)
    await frame().locator('[data-profile-menu]').click(); await settle(250)
    t.ck('acting as another DS-19 member (a different Account): no Creator mode offered', await frame().locator('[data-mode-switch="creator"]').count() === 0)

    // ---------- 7. a Buyer approved through the 29D flow: Buyer -> Creator -> Buyer ----------
    const ACC = 'AC-BY-04'
    for (const a of [{ type: 'START', account: ACC, display_name: 'Selam', handle: '@selam.demo' }, { type: 'LINK', account: ACC, provider: 'INSTAGRAM', subject: 'SIM-IG-ACBY04-1', handle: '@selam.demo', followers: 25000 }, { type: 'SUBMIT', account: ACC }]) { r = await hook(a); t.ck(`29D flow: ${a.type} accepted`, r.ok, r) }
    const pending = await page.evaluate(() => window.__ADULIS_CREATOR__.state().creators.find(c => c.account_id === 'AC-BY-04'))
    r = await hook({ type: 'DECIDE', operator: 'OP-FO-01', creator_id: pending.creator_id, reviewed_revision: pending.revision, decision: 'APPROVE', reason: '' })
    t.ck('29D flow: the Founder Operator approves the Buyer', r.ok, r)
    await t.section('05 Mobile — Buyer'); await page.getByRole('button', { name: 'Explore as guest' }).click(); await settle()
    await page.getByLabel('Buyer account (prototype)').selectOption('BY-01'); await settle(500)
    await tab('You')
    t.ck('a Buyer without a Creator profile is not offered Creator mode', await frame().locator('[data-mode-switch="creator"]').count() === 0)
    await page.getByLabel('Buyer account (prototype)').selectOption('BY-04'); await settle(500)
    await tab('You')
    t.ck('the approved Buyer sees Switch to Creator mode in the You tab (existing account experience)', await frame().locator('[data-mode-switch="creator"]').count() === 1)
    await frame().locator('[data-mode-switch="creator"] button').click(); await settle(400)
    t.ck('Buyer -> Creator: the same Account (AC-BY-04) in Creator mode, approved', (await mode().getAttribute('data-creator-mode')) === 'APPROVED' && (await mode().getAttribute('data-creator-id')) === pending.creator_id && /CREATOR MODE/.test(await page.locator('.phone-stage > p').first().textContent()))
    await geometry('Creator mode from the Buyer')
    await tab('Promotions')
    t.ck('a newly approved Creator has no Promotions yet', /No Promotions in this state/.test(await frame().innerText()))
    await tab('You')
    t.ck('the new Creator profile carries the badge in the public profile preview', await frame().locator('[data-profile-preview] [data-creator-badge]').count() === 1)
    await frame().locator('[data-mode-switch="buyer"]').click(); await settle(500)
    t.ck('Creator -> Buyer: back on the Buyer You tab of the same Buyer', /MOBILE BUYER · /.test(await page.locator('.phone-stage > p').first().textContent()) && await frame().locator('[data-creator-entry]').count() === 1 && await frame().locator('[data-mode-switch="creator"]').count() === 1)
    await shot('06-buyer-you')

    // ---------- 8. Prototype Guide entry, legacy isolation ----------
    await t.section('00 Prototype Guide'); await settle(300)
    t.ck('Prototype Guide role launcher offers View as Creator', await page.getByRole('button', { name: /View as Creator/ }).count() === 1)
    await t.open('?dataset=legacy'); await settle(300)
    t.ck('legacy: no Creator testing entry on the Master Demo', await page.locator('[data-open-creator-mode]').count() === 0)
    await t.section('00 Prototype Guide'); await settle(300)
    t.ck('legacy: no View as Creator in the Prototype Guide', await page.getByRole('button', { name: /View as Creator/ }).count() === 0)
  })
}
