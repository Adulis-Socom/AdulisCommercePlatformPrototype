// Batch S7 of PROTO-STABILIZATION-001 through the REAL app (marketplace dataset), 1440x900 (console) and 390x844 (phone):
//   COURIER-GATE-01 (FR-040): the Seller Console Couriers item is always listed; with Courier Delivery off the page is a clean blocked state with the exact text, the
//     fulfilment-settings shortcut only for members allowed to change it (Owner, Admin), "contact the Owner" for the others, not-permitted for members without
//     seller.couriers:read; visiting writes nothing; enable/disable transitions; action-layer refusals.
//   COURIER-UX-02 (FR-041): no "Not available to you"; read-only application record (stable id, state, time, reason) that changes nothing on open; Back restores the
//     list scroll and focus; Apply / Withdraw / Accept behind a confirmation with a toast; pending, rejected, invited, approved, removed, suspended; account switching
//     and reload; Seller names open a public-style profile (no Cart / chat / staff controls, no private data); eligibility re-checked at action time.
//   COURIER-UX-03 (FR-042/043): no Feedback tab; Account > three-dot Settings > Feedback with Back to Settings then Account, Account tab stays selected; Daniel,
//     Samuel and Bethel (pending, no comments); no cross-Courier comment.
import { suite } from './harness.mjs'
import { mkdirSync } from 'node:fs'
import { cat, drivers, ops, ownerOf } from './sim-helpers.mjs'

const EV = process.env.EVIDENCE_DIR
if (EV) mkdirSync(EV, { recursive: true })
const GATE_TEXT = 'Enable Courier Delivery in fulfilment settings to use Courier pools and services.'

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  await suite('stab-s7', viewport, async (page, t) => {
    const d = drivers(page, t, viewport)
    const phone = viewport.width <= 640, w = viewport.width
    const shot = async name => { if (EV) await page.screenshot({ path: `${EV}/${name}-${w}.png` }) }
    const overflow = () => page.evaluate(() => ({ doc: document.documentElement.scrollWidth - document.documentElement.clientWidth, main: (m => m.scrollWidth - m.clientWidth)(document.querySelector('main.app-main')) }))
    const noOverflow = async label => { const g = await overflow(); t.ck(`${label}: no horizontal overflow at ${w}px`, g.doc <= 1 && g.main <= 1, g) }
    const box = sel => page.locator(sel).first().boundingBox()
    const openSc = async () => { if (phone && !(await page.getByRole('button', { name: 'Close Seller Console navigation' }).isVisible().catch(() => false))) { await page.getByRole('button', { name: 'Open Seller Console navigation' }).click(); await d.settle(300) } }
    const closeSc = async () => { if (phone && await page.getByRole('button', { name: 'Close Seller Console navigation' }).isVisible().catch(() => false)) { await page.getByRole('button', { name: 'Close Seller Console navigation' }).click(); await d.settle(250) } }
    const couriersItem = () => page.locator('.seller-console-sidebar').getByRole('button', { name: /^Couriers/ })
    const sellerCouriers = async seller => { await d.consoleOrders(seller); await openSc(); await couriersItem().first().click(); await d.settle(450) }
    const actAs = async member => { await page.locator('[data-couriers-actor]').selectOption(member); await d.settle(250) }
    const scroller = '[data-surface="marketplace-courier"] > div.overflow-y-auto'
    const scrollTop = () => page.locator(scroller).evaluate(e => e.scrollTop)
    const focused = () => page.evaluate(() => { const a = document.activeElement; return a ? [...a.attributes].filter(x => x.name.startsWith('data-') || x.name === 'aria-label').map(x => `${x.name}=${x.value}`).join(' ') : '' })
    const toasts = () => page.locator('[data-toast]').allInnerTexts()
    await t.open()

    // ======================= COURIER-GATE-01 =======================
    const simBefore = await d.simState()
    await sellerCouriers('DS-09')
    t.ck('DS-09 (Collection + Seller Delivery, Courier Delivery off): the Couriers navigation item is listed and opens the page', (await page.locator('[data-seller-couriers="DS-09"]').count()) === 1)
    t.eq('the blocked page states the exact text', (await page.locator('[data-courier-gate] [data-gate-message]').innerText()).trim(), GATE_TEXT)
    t.ck('the Owner gets the actionable "Open fulfilment settings" shortcut and no contact-the-Owner note', (await page.locator('[data-gate-settings]').count()) === 1 && (await page.locator('[data-gate-contact-owner]').count()) === 0)
    t.ck('visiting enables nothing: no pool rows, no invite list, no Courier operation, no feedback section, and nothing was written to the simulation store', (await page.locator('[data-seller-pool-row], [data-invite-candidates], [data-courier-op], [data-seller-feedback]').count()) === 0 && (await d.simState()) === simBefore)
    const gb = await box('[data-courier-gate]'), mb = await box('main.app-main')
    t.ck(`the blocked panel lies inside the workspace (x ${Math.round(gb.x)}..${Math.round(gb.x + gb.width)} within ${Math.round(mb.x)}..${Math.round(mb.x + mb.width)}) and its text is centred`, gb.x >= mb.x - 1 && gb.x + gb.width <= mb.x + mb.width + 1 && await page.locator('[data-courier-gate]').evaluate(e => getComputedStyle(e).textAlign) === 'center', { gb, mb })
    await noOverflow('blocked Couriers page')
    await shot('gate-owner')
    await page.locator('[data-gate-settings]').click(); await d.settle(500)
    t.ck('"Open fulfilment settings" opens Store setup with the fulfilment section focused and on screen', await page.evaluate(() => { const el = document.getElementById('setup-fulfilment'); const r = el?.getBoundingClientRect(); return document.activeElement === el && !!r && r.top < innerHeight && r.bottom > 0 }))
    t.ck('following the shortcut changed nothing either (simulation store untouched)', (await d.simState()) === simBefore)

    // role limits (DS-14: Owner, Sales support, Inventory; DS-18: Admin, Analyst, revoked)
    await sellerCouriers('DS-14')
    await actAs('DS-14-TM02')
    t.ck('DS-14 Sales support: sees the blocked page with "contact the Owner" naming the Owner, and no settings shortcut', (await page.locator('[data-gate-settings]').count()) === 0 && /Contact the Owner \(Biniam DS-14\)/.test(await page.locator('[data-gate-contact-owner]').innerText()), await page.locator('[data-courier-gate]').innerText())
    await shot('gate-contact-owner')
    t.ck('the existing application (Daniel, pending) stays visible as history with only the closing operation (Reject)', (await page.locator('[data-seller-pool-row="CR-01"][data-pool-status="APPLIED"] [data-courier-op]').allInnerTexts()).join() === 'Reject')
    await actAs(ownerOf('DS-14'))
    t.ck('DS-14 Owner: the settings shortcut appears', (await page.locator('[data-gate-settings]').count()) === 1)
    await sellerCouriers('DS-18')
    await actAs('DS-18-TM02'); const admin = await page.locator('[data-gate-settings]').count()
    await actAs('DS-18-TM05'); const analyst = { gate: await page.locator('[data-courier-gate]').count(), np: await page.locator('[data-couriers-not-permitted="role"]').count() }
    await actAs('DS-18-TM09'); const revoked = await page.locator('[data-couriers-not-permitted="membership"]').count()
    t.ck('DS-18: the Admin gets the shortcut; the Analyst (no seller.couriers:read) and a revoked member see "not available to this team member" instead of the page', admin === 1 && analyst.gate === 0 && analyst.np === 1 && revoked === 1, { admin, analyst, revoked })
    await sellerCouriers('DS-23')
    t.ck('DS-23 (suspended): blocked with the lifecycle reason, no settings shortcut and no contact note (turning it on would not help)', (await page.locator('[data-courier-off="SELLER_NOT_ACTIVE"]').count()) === 1 && /suspended/.test(await page.locator('[data-gate-message]').innerText()) && (await page.locator('[data-gate-settings], [data-gate-contact-owner]').count()) === 0)

    // enable / disable transitions and the action layer
    t.ck('action layer: DS-09 Invite and Approve refused (COURIER_DELIVERY_OFF), Daniel\'s Apply to DS-09 refused', (await d.simAct({ type: 'SELLER_COURIER', actor: { role: 'SELLER', id: 'DS-09' }, member: ownerOf('DS-09'), courierId: 'CR-01', op: 'INVITE' })).code === 'COURIER_DELIVERY_OFF' && (await d.simAct({ type: 'SELLER_COURIER', actor: { role: 'SELLER', id: 'DS-14' }, member: ownerOf('DS-14'), courierId: 'CR-01', op: 'APPROVE' })).code === 'COURIER_DELIVERY_OFF' && (await d.simAct({ type: 'APPLY', actor: { role: 'COURIER', id: 'CR-01' }, sellerId: 'DS-09' })).ok === false)
    t.ck('a Sales support member cannot turn Courier Delivery on through the action layer', (await d.simAct({ type: 'SET_COURIER_DELIVERY', actor: { role: 'SELLER', id: 'DS-14' }, member: 'DS-14-TM02', enabled: true })).code === 'DENIED_ROLE')
    await sellerCouriers('DS-14')
    await d.setCourier('DS-14', true); await d.settle(300)
    t.ck('DS-14 turns Courier Delivery on: the page opens at once (no gate, invite list shown), the item is still listed', (await page.locator('[data-courier-gate]').count()) === 0 && (await page.locator('[data-invite-candidates]').count()) === 1 && (await openSc(), await couriersItem().count()) === 1)
    await closeSc()
    await d.setCourier('DS-14', false); await d.settle(300)
    t.ck('and off again: the blocked page is back, the application kept, the item still listed', (await page.locator('[data-courier-gate]').count()) === 1 && (await page.locator('[data-seller-pool-row="CR-01"][data-pool-status="APPLIED"]').count()) === 1 && (await openSc(), await couriersItem().count()) === 1)
    await closeSc()
    await page.getByRole('button', { name: 'Reset simulation' }).first().click().catch(() => {})
    await page.evaluate(k => sessionStorage.removeItem(k), 'adulis.simulation.v1:marketplace|simulation'); await page.reload(); await d.settle(1200)

    // ======================= COURIER-UX-02 =======================
    await d.courier('CR-01', 'Pools')
    const poolsText = await page.locator('[data-courier-pools]').innerText()
    t.ck('Daniel\'s Pools: no "Not available to you" section, none of its groups, no dead control', !/not available to you|Outside your coverage|Verification required ·|Seller not accepting|No declared opportunity/i.test(poolsText) && (await page.locator('[data-not-available], [data-courier-pools] button:disabled').count()) === 0)
    t.eq('five sections: approved 6, invitations 1, applications 1, eligible 0, history 3', (await page.locator('[data-courier-pools] h3').allInnerTexts()).map(x => x.match(/\d+$/)?.[0]).join(), '6,1,1,0,3')
    // the founder defect reproduced before the fix: the only control on the application row was a one-tap Withdraw (BUG-S7-01); now it is "View application"
    const sim0 = await d.simState()
    await page.locator('[data-pool-row="DS-14"]').scrollIntoViewIfNeeded(); await page.locator(scroller).evaluate(e => { e.scrollTop = Math.max(0, e.scrollTop + 40) }); await d.settle(150)
    const top0 = await scrollTop()
    await page.locator('[data-view-application="DS-14"]').click(); await d.settle(350)
    t.ck('View application opens a read-only record: id CR-01-DS-14-A1, Pending, submitted 14 Oct 08:00, not decided, with a reason', (await page.locator('[data-application-record="CR-01-DS-14-A1"][data-application-state="PENDING"]').count()) === 1 && /14 Oct, 08:00/.test(await page.locator('[data-application-submitted]').first().innerText()) && /Not decided yet/.test(await page.locator('[data-application-decided]').first().innerText()) && /Curl Pantry/.test(await page.locator('[data-application-reason]').first().innerText()))
    t.ck('opening it changed nothing: the simulation store is identical, no toast', (await d.simState()) === sim0 && (await toasts()).length === 0)
    t.ck('the detail opens at its top with focus on its Back control', (await scrollTop()) === 0 && /data-application-back/.test(await focused()))
    await shot('application-record')
    await page.locator('[data-application-back]').click(); await d.settle(350)
    const top1 = await scrollTop()
    t.ck(`Back restores the list at the same scroll position (${top0} -> ${top1}) with focus on "View application"`, Math.abs(top1 - top0) <= 1 && /data-view-application=DS-14/.test(await focused()), { top0, top1, f: await focused() })
    t.ck('and the application is still pending', (await page.locator('[data-pool-row="DS-14"][data-pool-status="APPLIED"]').count()) === 1)
    // explicit, confirmed withdraw
    await page.locator('[data-pool-row="DS-14"] [data-courier-action="WITHDRAW"]').click(); await d.settle(200)
    const cb = await box('[data-pool-row="DS-14"] [data-confirm]'), rb = await box('[data-pool-row="DS-14"]')
    t.ck('Withdraw first asks for confirmation inside the row (nothing changed yet, confirm button focused)', !!cb && cb.x >= rb.x - 1 && cb.x + cb.width <= rb.x + rb.width + 1 && (await d.simState()) === sim0 && /data-confirm-yes/.test(await focused()), { cb, rb })
    await page.locator('[data-pool-row="DS-14"] [data-confirm-no]').click(); await d.settle(200)
    t.ck('"Keep application" cancels: still pending, store unchanged', (await page.locator('[data-pool-row="DS-14"][data-pool-status="APPLIED"]').count()) === 1 && (await d.simState()) === sim0)
    await d.confirmOp(page.locator('[data-pool-row="DS-14"]'), 'Withdraw application')
    t.ck('confirmed: a success toast, the row moves to history as Withdrawn, with no Apply (DS-14 has no Courier Delivery)', (await toasts()).some(x => /Application to Curl Pantry withdrawn/.test(x)) && (await page.locator('[data-pool-row="DS-14"][data-pool-group="history"]').count()) === 1 && (await page.locator('[data-pool-row="DS-14"] [data-courier-action]').count()) === 0, await toasts())
    await page.locator('[data-view-application="DS-14"]').click(); await d.settle(300)
    t.ck('the same application id is now Withdrawn with a decision time', (await page.locator('[data-application-record="CR-01-DS-14-A1"][data-application-state="WITHDRAWN"]').count()) === 1 && !/Not decided/.test(await page.locator('[data-application-decided]').first().innerText()))
    await page.locator('[data-application-back]').click(); await d.settle(250)
    // rejected, removed, suspended, approved records
    const rec = async id => { await page.locator(`[data-view-application="${id}"]`).click(); await d.settle(300); const r = [await page.locator('[data-application-record]').getAttribute('data-application-record'), await page.locator('[data-application-record]').getAttribute('data-application-state')]; await page.locator('[data-application-back]').click(); await d.settle(250); return r.join(':') }
    t.eq('rejected DS-10, removed DS-05, suspended DS-19 and approved DS-01: each application keeps its own id and outcome', [await rec('DS-10'), await rec('DS-05'), await rec('DS-19'), await rec('DS-01')].join(' '), 'CR-01-DS-10-A1:REJECTED CR-01-DS-05-A1:APPROVED CR-01-DS-19-A1:APPROVED CR-01-DS-01-A1:APPROVED')
    t.ck('status pills: DS-05 Removed, DS-10 Rejected, DS-19 Suspended (history), DS-12 Invited with no application record', (await page.locator('[data-pool-row="DS-05"][data-pool-status="REMOVED"][data-pool-group="history"]').count()) === 1 && (await page.locator('[data-pool-row="DS-10"][data-pool-status="REJECTED"]').count()) === 1 && (await page.locator('[data-pool-row="DS-19"][data-pool-status="SUSPENDED"]').count()) === 1 && (await page.locator('[data-view-application="DS-12"]').count()) === 0)
    // reload keeps it
    await page.reload(); await d.settle(1200); await d.courier('CR-01', 'Pools')
    t.ck('after a reload the withdrawal is kept (DS-14 Withdrawn in history)', (await page.locator('[data-pool-row="DS-14"][data-pool-group="history"]').count()) === 1 && /Withdrawn/.test(await page.locator('[data-pool-row="DS-14"]').innerText()))
    // eligibility re-checked at action time: DS-12 turns Courier Delivery off between opening the confirmation and confirming
    await page.locator('[data-pool-row="DS-12"] [data-courier-action="ACCEPT_INVITATION"]').click(); await d.settle(200)
    await d.setCourier('DS-12', false)
    const accept = page.locator('[data-pool-row="DS-12"] [data-confirm-yes]')
    if (await accept.count()) { await accept.click(); await d.settle(300) }
    t.ck('DS-12 turns Courier Delivery off before the Courier confirms: no acceptance (the control is withdrawn or the action refused), the invitation stays, on hold', (await page.locator('[data-pool-row="DS-12"][data-pool-status="INVITED"]').count()) === 1 && /On hold/.test(await page.locator('[data-pool-row="DS-12"]').innerText()) && (await page.locator('[data-pool-row="DS-12"] [data-courier-action]').count()) === 0)
    await d.setCourier('DS-12', true)
    await d.confirmOp(page.locator('[data-pool-row="DS-12"]'), 'Accept invitation')
    t.ck('back on: Accept invitation (confirmed) makes DS-12 an approved pool, with a toast', (await page.locator('[data-pool-row="DS-12"][data-pool-group="approved"]').count()) === 1 && (await toasts()).some(x => /Invitation accepted/.test(x)))
    // disabled Sellers never return as actionable opportunities
    await d.setCourier('DS-16', true)
    t.ck('DS-16 turns Courier Delivery on: an eligible opportunity with Apply', (await page.locator('[data-pool-row="DS-16"][data-pool-group="eligible"] [data-courier-action="APPLY"]').count()) === 1)
    await d.setCourier('DS-16', false)
    t.ck('DS-16 off again: gone from the page (not an actionable opportunity); Daniel\'s DS-04 approval is untouched', (await page.locator('[data-pool-row="DS-16"]').count()) === 0 && (await page.locator('[data-pool-row="DS-04"][data-pool-status="APPROVED"]').count()) === 1)
    await d.setCourier('DS-16', true)
    await d.confirmOp(page.locator('[data-pool-row="DS-16"]'), /^Apply to/)
    t.ck('Apply (confirmed) sends a pending application with a toast and a new record CR-01-DS-16-A1', (await page.locator('[data-pool-row="DS-16"][data-pool-status="APPLIED"]').count()) === 1 && (await toasts()).some(x => /Application sent/.test(x)) && (await rec('DS-16')) === 'CR-01-DS-16-A1:PENDING')
    await noOverflow('Courier Pools')
    const fb = await box('[data-surface="marketplace-courier"]'), lb = await box('[data-courier-pools]')
    t.ck(`the Pools page fits the phone screen (${Math.round(lb.width)} <= ${Math.round(fb.width)} px)`, lb.width <= fb.width + 1 && lb.x >= fb.x - 1, { fb, lb })
    const targets = await page.locator('[data-seller-link], [data-view-application], [data-courier-action]').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().height)))
    t.ck(`every Seller link, View application and action is at least 44 px tall (min ${Math.min(...targets)} px over ${targets.length})`, targets.length > 10 && Math.min(...targets) >= 44, targets)
    await shot('pools')

    // the public-style Seller profile
    const wsBefore = await d.wsState(), sim1 = await d.simState()
    await page.locator('[data-pool-row="DS-01"]').scrollIntoViewIfNeeded()
    const top2 = await scrollTop()
    await page.locator('[data-seller-link="DS-01"]').first().click(); await d.settle(400)
    const prof = page.locator('[data-courier-seller-profile="DS-01"]'), ptext = await prof.innerText()
    const src = cat.sellers.find(s => s.seller_id === 'DS-01')
    t.ck('a Seller name opens its public-style profile: cover, logo, name, About from the record, public facts', (await prof.locator('[data-profile-cover]').count()) === 1 && (await prof.locator('[data-profile-logo]').count()) === 1 && (await prof.locator('[data-profile-name]').innerText()) === src.name && /Business type/.test(ptext) && (await prof.locator('[data-profile-about]').innerText()).length > 20)
    t.ck('Products and Scenes appear as read-only tiles (no Buyer navigation)', (await prof.locator('[data-profile-tiles="product"] [data-profile-tile]').count()) > 0 && (await prof.locator('[data-profile-tile] button, [data-profile-tile] a').count()) === 0)
    t.ck('no Buyer or staff controls (Follow, Message, Add to Cart, Save, edit) and no private Seller data (phone, contact note, team)', !/\b(Follow|Message|Add to Cart|Edit profile|Store setup)\b/.test(ptext) && !/\+251|phone|contact note|team member/i.test(ptext.replace(/Seller contact details, team and private notes are not shared with Couriers\./, '')), ptext.slice(0, 300))
    t.ck('the Courier\'s own relationship panel: Approved, his application record, history, his private note only', (await prof.locator('[data-profile-relationship="APPROVED"]').count()) === 1 && (await prof.locator('[data-view-application="DS-01"]').count()) === 1 && (await prof.locator('[data-private-note]').count()) === 1)
    const cov = await box('[data-courier-seller-profile] [data-profile-cover]')
    t.ck(`the cover spans the phone screen width (${Math.round(cov.width)} vs ${Math.round(fb.width)} px) and the logo sits below the cover's top`, Math.abs(cov.width - fb.width) <= 2 && (await box('[data-profile-logo]')).y > cov.y, { cov, fb })
    await shot('seller-profile')
    await page.locator('[data-profile-back]').click(); await d.settle(350)
    t.ck(`Back from the profile restores the list scroll (${top2} -> ${await scrollTop()}) and focus on the Seller name`, Math.abs((await scrollTop()) - top2) <= 1 && /data-seller-link=DS-01/.test(await focused()))
    t.ck('viewing the profile wrote nothing: no Cart, chat or workspace change, no simulation action', (await d.wsState()) === wsBefore && (await d.simState()) === sim1)
    await page.locator('[data-seller-link="DS-14"]').first().click(); await d.settle(350)
    t.ck('a Seller without Courier Delivery (DS-14) still opens its profile, with the withdrawn record and no operation', (await page.locator('[data-courier-seller-profile="DS-14"] [data-view-application="DS-14"]').count()) === 1 && (await page.locator('[data-courier-seller-profile="DS-14"] [data-courier-action]').count()) === 0)
    // account switching resets to the list and shows only that Courier's relationships
    await page.locator('#courier-account').selectOption('CR-02'); await d.settle(400)
    t.ck('switching to Samuel while a profile is open returns to his list: his DS-06 invitation, no DS-14 row, no Daniel record', (await page.locator('[data-courier-pools="CR-02"][data-pools-view="list"]').count()) === 1 && (await page.locator('[data-pool-row="DS-06"][data-pool-status="INVITED"]').count()) === 1 && (await page.locator('[data-pool-row="DS-14"]').count()) === 0)
    await page.locator('#courier-account').selectOption('CR-05'); await d.settle(400)
    t.ck('Bethel (verification pending): the restriction banner and five empty sections, no Seller row and no action', (await page.locator('[data-verification-restriction]').count()) === 1 && (await page.locator('[data-pool-empty]').count()) === 5 && (await page.locator('[data-pool-row], [data-courier-action]').count()) === 0)

    // ======================= COURIER-UX-03 =======================
    const nav = page.locator('[data-surface="marketplace-courier"] nav')
    const navInfo = await nav.evaluate(n => { const f = n.getBoundingClientRect(); const b = [...n.querySelectorAll('button')]; return { n: b.length, labels: b.map(x => x.textContent.trim()), inside: b.every(x => { const r = x.getBoundingClientRect(); return r.left >= f.left - 1 && r.right <= f.right + 1 }), widths: b.map(x => Math.round(x.getBoundingClientRect().width)) } })
    t.ck('the bottom navigation has five equal tabs (Offers, Active, History, Pools, Account), no Feedback, all inside the frame', navInfo.n === 5 && navInfo.labels.join() === 'Offers,Active,History,Pools,Account' && navInfo.inside && Math.max(...navInfo.widths) - Math.min(...navInfo.widths) <= 1, navInfo)
    await page.locator('#courier-account').selectOption('CR-01'); await d.settle(300)
    await nav.getByRole('button', { name: /^Account/ }).click(); await d.settle(300)
    const dots = await box('[data-courier-settings-button]')
    t.ck(`Account shows the three-dot Settings button in the header (${Math.round(dots.width)}x${Math.round(dots.height)} px, inside the frame)`, dots.width >= 44 && dots.height >= 44 && dots.x + dots.width <= fb.x + fb.width + 1 && (await page.locator('[data-courier-settings-button]').getAttribute('aria-label')) === 'Settings')
    t.ck('the Account text points to Settings > Feedback', /Settings \(the three-dot button\) > Feedback/.test(await page.locator('[data-courier-account]').innerText()))
    await page.locator('[data-courier-settings-button]').click(); await d.settle(300)
    const current = () => nav.locator('[aria-current="page"]').innerText()
    t.ck('Settings opens (Companion pattern: grouped rows, Feedback first) with the Account tab still selected', (await page.locator('[data-courier-settings="CR-01"]').count()) === 1 && (await current()).trim() === 'Account' && (await page.locator('[data-settings-item="feedback"]').count()) === 1 && (await page.locator('[data-courier-privacy]').count()) === 1)
    t.ck('MVP: the Feedback row says internal simulation only', /Internal simulation only/.test(await page.locator('[data-settings-item="feedback"]').innerText()))
    await shot('settings')
    await page.locator('[data-settings-item="feedback"]').click(); await d.settle(300)
    t.ck('MVP: Feedback is the simulation gate (no comment); Back reads "Back to Settings"; Account still selected', /internal-simulation experiment/i.test(await d.main()) && (await page.locator('[data-comment]').count()) === 0 && (await page.locator('[data-courier-back="feedback"]').getAttribute('aria-label')) === 'Back to Settings' && (await current()).trim() === 'Account')
    await page.locator('[data-courier-back="feedback"]').click(); await d.settle(250)
    t.ck('Back to Settings returns to Settings with focus on the Feedback row', (await page.locator('[data-courier-settings]').count()) === 1 && /data-settings-item=feedback/.test(await focused()))
    await page.locator('[data-courier-back="settings"]').click(); await d.settle(250)
    t.ck('Back to Account returns to Account with focus on the three-dot button', (await page.locator('[data-courier-account="CR-01"]').count()) === 1 && /data-courier-settings-button/.test(await focused()))

    await d.setMode(true)
    const visibleOf = id => ops.courier_comments.filter(c => c.courier_id === id).map(c => c.comment_id).sort()
    for (const [id, label] of [['CR-01', 'Daniel'], ['CR-02', 'Samuel'], ['CR-05', 'Bethel (pending verification, no comments)']]) {
      await d.courier(id, 'Feedback')
      const shown = (await page.locator('[data-comment]').evaluateAll(els => els.map(e => e.getAttribute('data-comment')))).sort()
      t.ck(`${label}: Settings > Feedback lists exactly their own ${visibleOf(id).length} comment(s), none of another Courier's`, (await page.locator(`[data-courier-feedback="${id}"]`).count()) === 1 && shown.join() === visibleOf(id).join(), { shown, expected: visibleOf(id) })
    }
    t.ck('Bethel: the empty state is stated', /No comments match/.test(await page.locator('[data-courier-feedback="CR-05"]').innerText()))
    await d.courier('CR-01', 'Feedback')
    t.ck('Daniel: the pending comment (CC-009) is flagged pending moderation and not counted', (await page.locator('[data-comment="CC-009"] [data-pending]').count()) === 1 && /1 pending moderation, not counted/.test(await page.locator('[data-comment-summary]').innerText()))
    await page.locator('#courier-account').selectOption('CR-02'); await d.settle(350)
    t.ck('switching account while on Feedback shows Samuel\'s feedback only (no Daniel comment remains)', (await page.locator('[data-courier-feedback="CR-02"]').count()) === 1 && (await page.locator('[data-comment="CC-009"]').count()) === 0)
    await page.locator('#courier-account').selectOption('CR-01'); await d.settle(350)
    await page.locator('[data-comment-order]').first().click(); await d.settle(400)
    t.ck('"Open Order" from a comment opens it on the Active tab (selected tab follows)', (await current()).trim() === 'Active' && (await page.locator('[data-order-detail]').count()) === 1)
    await nav.getByRole('button', { name: /^Account/ }).click(); await d.settle(250)
    t.ck('choosing Account again starts at the Account level', (await page.locator('[data-courier-account]').count()) === 1)
    await d.courier('CR-01', 'Feedback'); await noOverflow('Courier Feedback'); await shot('feedback-sim')
  })
}
