// CRE-IDENTITY-01 (Batch 29D): Creator application, simulated provider identity linking and Founder Operator admission review, through the REAL app on the
// marketplace dataset. Applicant (Buyer BY-04, Account AC-BY-04) -> Operator requests information -> applicant revises -> stale approval refused -> Operator
// approves; rejection (the founder pending applicant CRE-06 at exactly 25,000), collision, duplicate submission, self-approval, policy versioning, both Reset controls, legacy isolation. Geometry at 1440x900,
// 390x844 and 390x667 (no page overflow, bottom navigation at the frame's foot, the sheet and drawers inside the screen).
import { suite, DATASET } from './harness.mjs'
import { drivers } from './sim-helpers.mjs'

const KEY = 'adulis.creator.v2:marketplace|creator' // STAB-003: the Creator log is versioned v2 (founder set)
const ACC = 'AC-BY-04'
const EV = process.env.EVIDENCE_DIR // optional: save the walkthrough screenshots there

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 390, height: 667 }]) {
  await suite('creator-identity01', viewport, async (page, t) => {
    const d = drivers(page, t, viewport)
    const settle = ms => t.settle(ms ?? 350)
    const frame = () => page.locator('.phone-frame')
    const shot = async name => { if (EV) await page.screenshot({ path: `${EV}/${name}-${viewport.width}x${viewport.height}.png` }) }
    const hook = a => page.evaluate(x => window.__ADULIS_CREATOR__.act(x), a)
    const cstate = () => page.evaluate(() => window.__ADULIS_CREATOR__.state())
    const result = async (scope = page) => { const m = scope.locator('[data-creator-result]').last(); return { kind: await m.getAttribute('data-creator-result'), text: (await m.innerText()).trim() } }
    const noOverflow = async label => t.ck(`${label}: no horizontal page overflow at ${viewport.width}x${viewport.height}`, (await d.noOverflow(label)).ok)
    const inside = async (sel, label) => {
      const g = await page.evaluate(s => { const f = document.querySelector('.phone-frame').getBoundingClientRect(), e = document.querySelector(s)?.getBoundingClientRect(); return e && { e: [e.left, e.top, e.right, e.bottom], f: [f.left, f.top, f.right, f.bottom] } }, sel)
      t.ck(`${label}: inside the phone screen`, !!g && g.e[0] >= g.f[0] - 1 && g.e[1] >= g.f[1] - 1 && g.e[2] <= g.f[2] + 1 && g.e[3] <= g.f[3] + 1, g)
    }
    const toBuyer = async () => {
      await t.section('05 Mobile — Buyer'); await page.getByRole('button', { name: 'Explore as guest' }).click(); await settle()
      await page.getByLabel('Buyer account (prototype)').selectOption('BY-04'); await settle(600)
      await frame().locator('nav').getByRole('button', { name: 'You', exact: true }).click(); await settle()
    }
    const openApplication = async () => { await frame().locator('[data-creator-entry] button').click(); await settle() }
    const goOp = async label => {
      await t.section('09 Operator Console'); await settle(300)
      if (d.phone) { await page.getByRole('button', { name: 'Open Operator navigation' }).click(); await settle(250) }
      await page.locator('.operator-console-sidebar nav').getByRole('button', { name: new RegExp('^' + label) }).first().click(); await settle(400)
    }
    const row = id => page.locator(`[data-cr-app="${id}"]`)
    const openCase = async id => { await row(id).getByRole('button').click(); await settle(300) }
    const drawer = () => page.locator('[data-op-drawer]')
    const closeCase = async () => { await drawer().getByRole('button', { name: /^Close/ }).click(); await settle(250) }
    const authorize = async (provider, index) => {
      await frame().getByRole('button', { name: `Connect ${provider}` }).click(); await settle(250)
      const sheet = frame().locator(`[data-creator-authorize]`)
      await sheet.locator('input[type=radio]').nth(index).check()
      await sheet.getByRole('button', { name: 'Authorize (simulated)' }).click(); await settle(300)
      return sheet
    }

    t.ck('this suite runs on the marketplace dataset', DATASET === 'marketplace', DATASET)
    await t.open(); await settle(300)
    t.ck('the app starts in the current MVP (no simulation badge): Creator admission is offered there (FDA-131)', await page.getByText('INTERNAL SIMULATION · DEMO').count() === 0)

    // ---------- 1. Applicant: entry, draft, evidence ----------
    await toBuyer()
    t.eq('You tab: the signed-in Account has no application yet', await frame().locator('[data-creator-entry]').getAttribute('data-creator-entry'), 'none')
    t.ck('You tab: the entry reads "Apply to become a Creator"', /Apply to become a Creator/.test(await frame().locator('[data-creator-entry]').innerText()))
    const nav = await page.evaluate(() => { const f = document.querySelector('.phone-frame').getBoundingClientRect(), n = [...document.querySelectorAll('.phone-frame nav')].at(-1).getBoundingClientRect(); return { fb: f.bottom, nb: n.bottom, nt: n.top, vh: innerHeight } })
    // On a phone the frame fills the viewport; on desktop it is the 390x844 bezel in the scrolling stage (the established baseline).
    t.ck(`You tab: the bottom navigation sits at the foot of the phone screen${d.phone ? ' and of the viewport' : ''}`, Math.abs(nav.fb - nav.nb) <= 2 && nav.nb - nav.nt < 100 && (!d.phone || (nav.nb <= nav.vh + 1 && nav.nb >= nav.vh - 2)), nav)
    await noOverflow('You tab')
    await openApplication()
    t.ck('Creator application: the bottom navigation is hidden (a sub-screen with Back)', await frame().locator('nav').count() === 0 && await frame().getByRole('button', { name: 'Back', exact: true }).count() > 0)
    t.ck('intro states the policy threshold (25,000, creator-demo-v1) and that publishing stays off until approval', /25,000 followers/.test(await frame().innerText()) && /creator-demo-v1/.test(await frame().innerText()) && /stay off until approval/.test(await frame().innerText()))
    await frame().getByRole('button', { name: 'Start application' }).click(); await settle()
    t.eq('Start application: a DRAFT application', await frame().locator('[data-creator-status]').getAttribute('data-creator-status'), 'DRAFT')
    t.ck('DRAFT: no Creator badge before approval', await frame().locator('[data-creator-badge]').count() === 0)
    await frame().getByRole('button', { name: 'Submit application' }).click(); await settle()
    let r = await result(frame())
    t.ck('Submit without a connected identity: refused in the action layer', r.kind === 'refused' && /Connect at least one/.test(r.text), r)

    // collision through the simulated authorization
    await frame().getByRole('button', { name: 'Connect TikTok' }).click(); await settle(250)
    const sheet = frame().locator('[data-creator-authorize="TIKTOK"]')
    t.ck('the sheet is labelled "Simulated TikTok authorization (prototype — no real sign-in)"', (await sheet.getAttribute('aria-label')) === 'Simulated TikTok authorization (prototype — no real sign-in)' && /Simulated TikTok authorization \(prototype — no real sign-in\)/.test(await sheet.innerText()))
    t.ck('the sheet asks for no credential (no password or text field)', await sheet.locator('input[type=password], input[type=text], input[type=email]').count() === 0)
    await inside('[data-creator-authorize] > div', 'simulated authorization sheet'); await shot('01-simulated-authorization')
    await sheet.locator('input[type=radio]').nth(2).check(); await sheet.getByRole('button', { name: 'Authorize (simulated)' }).click(); await settle(300)
    r = await result(sheet)
    t.ck('collision: an identity another Account holds is refused, nothing connected', r.kind === 'refused' && /already connected to another Adulis Account/.test(r.text) && await frame().locator('[data-creator-link]').count() === 0, r)
    await sheet.locator('input[type=radio]').nth(1).check(); await sheet.getByRole('button', { name: 'Authorize (simulated)' }).click(); await settle(300)
    t.ck('24,999 identity connected with its provider ID; the handle is display-only', await frame().locator('[data-creator-link="SIM-TT-ACBY04-2"]').count() === 1 && /24,999 followers/.test(await frame().locator('[data-creator-link]').innerText()) && /provider ID/.test(await frame().innerText()))
    t.ck('threshold hint: no single identity reaches 25,000', /No single connected identity reaches 25,000/.test(await frame().locator('[data-creator-threshold]').innerText()))
    await frame().getByRole('button', { name: 'Submit application' }).click(); await settle()
    t.eq('Submit: PENDING_REVIEW', await frame().locator('[data-creator-status]').getAttribute('data-creator-status'), 'PENDING_REVIEW')
    t.ck('PENDING_REVIEW: no Submit or Connect control (evidence frozen)', await frame().getByRole('button', { name: /Submit|Connect/ }).count() === 0)
    r = await hook({ type: 'SUBMIT', account: ACC })
    t.ck('duplicate submission called directly on the action layer: refused DUPLICATE_SUBMISSION', !r.ok && r.code === 'DUPLICATE_SUBMISSION', r)
    t.ck('the session log is kept under its own key', (await page.evaluate(k => sessionStorage.getItem(k), KEY))?.includes('"SUBMIT"'))

    // ---------- 2. Operator: threshold refusal, request information ----------
    await goOp('Creator applications')
    t.eq('queue: the 8 fixture applications plus the new one', await page.locator('[data-cr-app]').count(), 9)
    t.eq('queue: the new application is pending review', await row('CRE-09').getAttribute('data-state'), 'PENDING_REVIEW')
    await noOverflow('Creator applications queue')
    await openCase('CRE-09')
    const box = await drawer().locator('.operator-panel').boundingBox()
    t.ck('case drawer: within the viewport (full width on a phone)', !!box && box.x + box.width <= viewport.width + 1 && (!d.phone || box.width >= viewport.width - 2), box)
    t.ck('evidence: provider ID, 24,999 followers and the policy version', /SIM-TT-ACBY04-2/.test(await drawer().innerText()) && /24,999 followers/.test(await drawer().innerText()) && /creator-demo-v1 · 25,000 followers/.test(await drawer().innerText()))
    await drawer().getByRole('button', { name: 'Approve', exact: true }).click(); await settle()
    r = await result(drawer())
    t.ck('Approve at 24,999: refused ELIGIBILITY_NOT_MET', r.kind === 'refused' && /never added together/.test(r.text), r)
    await drawer().getByRole('button', { name: 'Request information', exact: true }).click(); await settle()
    t.ck('Request information without a reason: refused', (await result(drawer())).kind === 'refused')
    await drawer().locator('textarea').fill('Please connect an account with at least 25,000 followers.')
    await drawer().getByRole('button', { name: 'Request information', exact: true }).click(); await settle()
    t.ck('Request information: accepted', (await result(drawer())).kind === 'ok')
    await closeCase()
    t.eq('queue: NEEDS_INFORMATION', await row('CRE-09').getAttribute('data-state'), 'NEEDS_INFORMATION')

    // ---------- 3. Applicant revises ----------
    await toBuyer()
    t.eq('You tab: the entry shows the state', await frame().locator('[data-creator-entry]').getAttribute('data-creator-entry'), 'Information requested')
    await openApplication()
    t.ck('the Operator\'s reason is shown to the applicant', /at least 25,000 followers/.test(await frame().locator('[data-creator-reason]').innerText()))
    await authorize('Instagram', 0)
    t.ck('25,000-exactly Instagram identity connected', await frame().locator('[data-creator-link="SIM-IG-ACBY04-1"]').count() === 1 && /meets the 25,000-follower threshold/.test(await frame().locator('[data-creator-threshold]').innerText()))
    await frame().locator('textarea').last().fill('Added my main Instagram account.')
    await frame().getByRole('button', { name: 'Submit revision 2' }).dblclick(); await settle()
    let st = await cstate()
    t.ck('double-pressed Submit: exactly one new revision (2), revision 1 superseded', st.applications.filter(a => a.creator_id === 'CRE-09').map(a => `${a.revision}:${a.status}`).join() === '1:SUPERSEDED,2:PENDING_REVIEW', st.applications.filter(a => a.creator_id === 'CRE-09'))
    await noOverflow('Creator application')

    // ---------- 4. Stale approval through the UI, then approval ----------
    await goOp('Creator applications')
    await openCase('CRE-09')
    t.eq('case opened on revision 2', await drawer().locator('[data-cr-case-detail]').getAttribute('data-reviewed'), '2')
    // While this Operator looks at revision 2, the other Founder asks for more and the applicant answers (revision 3).
    await hook({ type: 'DECIDE', operator: 'OP-FO-02', creator_id: 'CRE-09', reviewed_revision: 2, decision: 'REQUEST_INFO', reason: 'Confirm the Instagram account is yours.' })
    await hook({ type: 'SUBMIT', account: ACC, note: 'Confirmed.' }); await settle()
    await shot('02-stale-revision-banner')
    t.ck('the drawer announces revision 3 instead of swapping it in', await drawer().locator('[data-cr-stale]').count() === 1 && await drawer().locator('[data-cr-case-detail]').getAttribute('data-reviewed') === '2')
    await drawer().getByRole('button', { name: 'Approve', exact: true }).click(); await settle()
    r = await result(drawer())
    t.ck('Approve while reviewing revision 2: refused STALE_REVISION', r.kind === 'refused' && /Revision 2 is no longer current/.test(r.text), r)
    await drawer().getByRole('button', { name: 'Review revision 3' }).click(); await settle()
    await drawer().getByRole('button', { name: 'Approve', exact: true }).click(); await settle()
    t.ck('Approve revision 3: accepted', (await result(drawer())).kind === 'ok')
    await closeCase()
    t.eq('queue: APPROVED', await row('CRE-09').getAttribute('data-state'), 'APPROVED')
    st = await cstate()
    t.ck('decision records the reviewer, revision 3 and creator-demo-v1', (() => { const a = st.applications.find(x => x.creator_id === 'CRE-09' && x.revision === 3); return a?.decision?.operator_id === 'OP-FO-01' && a.decision.reviewed_revision === 3 && a.decision.policy_version === 'creator-demo-v1' })())

    await toBuyer(); await openApplication()
    await shot('03-approved-badge')
    const badge = await frame().locator('[data-creator-badge]').innerText().catch(() => '')
    t.ck('approved: the badge says it is not Seller trust, not a TikTok or Instagram endorsement and not an Adulis endorsement of Products', /not a Seller trust level/.test(badge) && /not an endorsement by TikTok or Instagram/.test(badge) && /not an Adulis endorsement of any Product/.test(badge), badge)

    // ---------- 5. Rejection, self-approval, conflict case ----------
    await goOp('Creator applications')
    await openCase('CRE-06')
    await drawer().getByRole('button', { name: 'Reject', exact: true }).click(); await settle()
    t.ck('Reject without a reason: refused', (await result(drawer())).kind === 'refused')
    await drawer().locator('textarea').fill('Recent activity could not be confirmed.')
    await drawer().getByRole('button', { name: 'Reject', exact: true }).click(); await settle()
    t.ck('Reject with a reason: accepted', (await result(drawer())).kind === 'ok')
    await closeCase()
    t.eq('queue: CRE-06 REJECTED', await row('CRE-06').getAttribute('data-state'), 'REJECTED')
    // A Founder Operator's own ordinary Account applies (seeded through the action layer: no Operator Account exists in the Buyer app).
    await hook({ type: 'START', account: 'AC-OP-01', display_name: 'Founder applicant', handle: '@founder' })
    await hook({ type: 'LINK', account: 'AC-OP-01', provider: 'TIKTOK', subject: 'SIM-TT-ACOP01-1', handle: '@founder.clips', followers: 31200 })
    await hook({ type: 'SUBMIT', account: 'AC-OP-01' }); await settle()
    await openCase('CRE-10')
    await drawer().getByRole('group', { name: 'Acting Founder Operator' }).getByRole('button', { name: 'CEO' }).click(); await settle(200)
    t.ck('the case shows the Account is held by the CEO', /held by CEO/.test(await drawer().innerText()))
    await drawer().getByRole('button', { name: 'Approve', exact: true }).click(); await settle()
    r = await result(drawer())
    t.ck('CEO approving the CEO\'s own application: refused (no self-approval)', r.kind === 'refused' && /no self-approval/.test(r.text), r)
    await drawer().getByRole('group', { name: 'Acting Founder Operator' }).getByRole('button', { name: 'COO/CTO' }).click(); await settle(200)
    await drawer().getByRole('button', { name: 'Approve', exact: true }).click(); await settle()
    t.ck('COO/CTO approving it: accepted', (await result(drawer())).kind === 'ok')
    await closeCase()
    t.ck('the refused collision is listed as an open provider identity conflict (MC-04), never transferred', await page.locator('[data-cr-case="MC-04"]').count() === 1 && /sim-cre-03-tiktok/.test(await page.locator('[data-cr-case="MC-04"]').innerText()))

    // ---------- 6. Policy versioning ----------
    await goOp('Admission policy')
    t.eq('policy in force: creator-demo-v1', await page.locator('[data-cr-policy]').getAttribute('data-cr-policy'), 'creator-demo-v1')
    await page.locator('[data-cr-policy] input[type=number]').fill('25000'); await page.getByRole('button', { name: 'Publish new version' }).click(); await settle()
    t.ck('same threshold: refused', (await result()).kind === 'refused')
    await page.locator('[data-cr-policy] input[type=number]').fill('30000'); await page.getByRole('button', { name: 'Publish new version' }).click(); await settle()
    t.ck('30,000: CRP-ET-2 in force, creator-demo-v1 retired in the history', (await page.locator('[data-cr-policy]').getAttribute('data-cr-policy')) === 'CRP-ET-2' && (await page.locator('[data-cr-policy-version="creator-demo-v1"]').getAttribute('data-status')) === 'RETIRED' && await page.locator('[data-cr-policy-version]').count() === 2)
    await noOverflow('Admission policy'); await shot('04-policy-history')

    // ---------- 7. Reset controls ----------
    await goOp('Creator applications')
    await page.getByRole('button', { name: 'Reset Creator demo' }).click(); await settle()
    t.ck('Reset Creator demo: back to the 8 fixture applications, creator-demo-v1, log cleared', await page.locator('[data-cr-app]').count() === 8 && (await cstate()).policies.length === 1 && (await page.evaluate(k => sessionStorage.getItem(k), KEY)) === null)
    await hook({ type: 'START', account: ACC, display_name: 'x', handle: '@xdemo' })
    await d.setMode(true)
    await goOp('Unified Work Queue')
    await page.getByRole('button', { name: 'Reset simulation' }).first().click(); await settle()
    t.ck('the existing Reset simulation control also clears the Creator session', (await cstate()).creators.length === 8 && (await page.evaluate(k => sessionStorage.getItem(k), KEY)) === null)
    await d.setMode(false)

    // ---------- 8. Legacy: no Creator anything ----------
    await t.open('?dataset=legacy'); await settle(300)
    await t.section('09 Operator Console'); await settle(300)
    if (d.phone) { await page.getByRole('button', { name: 'Open Operator navigation' }).click(); await settle(250) }
    t.ck('legacy: no Creator navigation in the Operator Console', await page.locator('.operator-console-sidebar nav').getByRole('button', { name: /Creator applications|Admission policy/ }).count() === 0)
    t.ck('legacy: no Creator store or hook', await page.evaluate(() => window.__ADULIS_CREATOR__ === undefined))
  })
}
