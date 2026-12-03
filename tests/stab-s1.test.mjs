// PROTO-STABILIZATION-001 Batch S1 (STAB-001, STAB-002, CRE-UX-02 / FR-046, FR-047) through the REAL app on the marketplace dataset:
// the visible "13 — Mobile — Creator" sidebar entry (measured at each width), the Account selector over all eight fixture Creators and their access
// boundaries, You > Edit profile handle change with inline availability and explicit Save, the old public link resolving to the same Creator after a
// reload (replayed session log), Buyer -> Creator application -> Operator decision -> Creator mode -> Buyer for a pending fixture Account (CRE-06),
// the needs-information reply (CRE-07), Nahom's independent Buyer / Creator / Seller contexts, and a Seller decision reaching Creator mode.
import { suite, DATASET } from './harness.mjs'
import { drivers } from './sim-helpers.mjs'

const EV = process.env.EVIDENCE_DIR

for (const viewport of [{ width: 1440, height: 900 }, { width: 1024, height: 768 }, { width: 390, height: 844 }]) {
  await suite('stab-s1', viewport, async (page, t) => {
    const d = drivers(page, t, viewport)
    const settle = ms => t.settle(ms ?? 350)
    const frame = () => page.locator('.phone-frame')
    const mode = () => frame().locator('[data-creator-mode]')
    const shot = async name => { if (EV) await page.screenshot({ path: `${EV}/${name}-${viewport.width}x${viewport.height}.png` }) }
    const hook = a => page.evaluate(x => window.__ADULIS_CREATOR__.act(x), a)
    const cstate = () => page.evaluate(() => window.__ADULIS_CREATOR__.state())
    const tab = async name => { await frame().locator('nav').last().getByRole('button', { name, exact: true }).click(); await settle(250) }
    const chooseCreator = async account => { await page.locator('[data-creator-account]').selectOption(account); await settle(400) }
    const stageLabel = async () => (await page.locator('.phone-stage > p').first().textContent()) ?? ''
    const insidePhone = async (sel, label) => {
      const g = await page.evaluate(s => { const f = document.querySelector('.phone-frame').getBoundingClientRect(), e = document.querySelector(s)?.getBoundingClientRect(); return e && { e: [e.left, e.right], f: [f.left, f.right] } }, sel)
      t.ck(`${label}: within the phone width`, !!g && g.e[0] >= g.f[0] - 1 && g.e[1] <= g.f[1] + 1, g)
    }

    t.ck('this suite runs on the marketplace dataset', DATASET === 'marketplace', DATASET)
    await t.open(); await settle(300)

    // ---------- 1. the sidebar entry (CRE-UX-02), measured ----------
    const nav = page.locator('nav[aria-label="Prototype sections"]')
    const labels = await nav.locator('button').evaluateAll(b => b.map(x => x.getAttribute('aria-label')))
    t.ck('sidebar: 13 entries, Guide and Master Demo kept, "13 Mobile — Creator" last', labels.length === 13 && labels[0] === '00 Prototype Guide' && labels.includes('10 ADULIS MASTER DEMO') && labels[12] === '13 Mobile — Creator', labels)
    const entry = nav.locator('button[aria-label="13 Mobile — Creator"]')
    await entry.scrollIntoViewIfNeeded()
    const g = await page.evaluate(() => {
      const b = document.querySelector('nav[aria-label="Prototype sections"] button[aria-label="13 Mobile — Creator"]').getBoundingClientRect(), n = document.querySelector('nav[aria-label="Prototype sections"]').getBoundingClientRect()
      const prev = document.querySelector('nav[aria-label="Prototype sections"] button[aria-label="11 System States"]').getBoundingClientRect()
      const text = document.querySelector('nav[aria-label="Prototype sections"] button[aria-label="13 Mobile — Creator"] span:last-child')
      return { b: [b.left, b.top, b.right, b.bottom], n: [n.left, n.top, n.right, n.bottom], prev: [prev.left, prev.top, prev.right, prev.bottom], textShown: !!text && getComputedStyle(text).display !== 'none' && text.textContent.includes('Creator'), vw: innerWidth, vh: innerHeight }
    })
    const [bl, bt, br, bb] = g.b, [nl, nt, nr, nb] = g.n
    t.ck(`sidebar entry inside the navigation box at ${viewport.width}px`, bl >= nl - 1 && br <= nr + 1 && bt >= nt - 1 && bb <= nb + 1 && bb <= g.vh + 1, g)
    t.ck('sidebar entry at least 28 px tall and follows 11 System States without overlap', bb - bt >= 28 && (viewport.width <= 640 ? bl >= g.prev[2] - 1 : bt >= g.prev[3] - 1), g)
    t.ck(viewport.width > 1200 ? 'desktop: the label "Mobile — Creator" is shown' : 'compact sidebar: number badge only (label hidden by the responsive rules)', viewport.width > 1200 ? g.textShown : !g.textShown, g)
    await entry.click(); await settle(500)
    t.ck('the entry opens Creator mode (section 13) as CRE-01, marked current', (await mode().getAttribute('data-creator-id')) === 'CRE-01' && (await entry.getAttribute('aria-current')) === 'page')
    t.ck('no horizontal page overflow on the Creator section', (await d.noOverflow('creator')).ok)
    await shot('01-sidebar-creator')

    // ---------- 2. all eight fixture Accounts and their boundaries ----------
    const options = await page.locator('[data-creator-account] option').evaluateAll(o => o.map(x => x.value))
    t.eq('the Account selector lists all eight fixture Creators', options.join(), 'AC-CRE-01,AC-DS-19-TM01,AC-CRE-03,AC-CRE-04,AC-CRE-05,AC-CRE-06,AC-CRE-07,AC-CRE-08')
    const seen = {}
    for (const a of options) { await chooseCreator(a); seen[a] = `${await mode().getAttribute('data-creator-mode')}${(await mode().getAttribute('data-creator-state')) ? '/' + await mode().getAttribute('data-creator-state') : ''}` }
    t.eq('modes: approved x5, pending and needs-information boundaries, suspended read-only', JSON.stringify(seen), JSON.stringify({ 'AC-CRE-01': 'APPROVED', 'AC-DS-19-TM01': 'APPROVED', 'AC-CRE-03': 'APPROVED', 'AC-CRE-04': 'APPROVED', 'AC-CRE-05': 'APPROVED', 'AC-CRE-06': 'unavailable/PENDING_REVIEW', 'AC-CRE-07': 'unavailable/NEEDS_INFORMATION', 'AC-CRE-08': 'SUSPENDED' }))
    await chooseCreator('AC-CRE-04')
    const tabs = []
    for (const name of ['Promotions', 'Analytics', 'You', 'Home']) { await tab(name); tabs.push(await mode().getAttribute('data-creator-tab')) }
    t.eq('four functional tabs with the selected state following the tap', tabs.join(), 'promotions,analytics,you,home')
    await chooseCreator('AC-CRE-07')
    t.ck('needs-information boundary explains the state and grants no Creator tabs', /asked for more information/.test(await mode().innerText()) && await frame().locator('nav').count() === 0)
    await frame().locator('[data-open-application]').click(); await settle(300)
    t.eq('Open Creator application: the Account\'s own application (needs information)', await frame().locator('[data-creator-apply]').getAttribute('data-creator-apply'), 'NEEDS_INFORMATION')
    await frame().getByLabel('Your reply to Adulis').fill('Added my second account as asked.')
    await frame().getByRole('button', { name: /^Submit revision/ }).click(); await settle(300)
    t.eq('Ruth replies and submits a new revision (now pending review)', await frame().locator('[data-creator-apply]').getAttribute('data-creator-apply'), 'PENDING_REVIEW')
    await frame().locator('[data-application-back]').click(); await settle(200)
    t.eq('back on the boundary, now pending review', await mode().getAttribute('data-creator-state'), 'PENDING_REVIEW')
    await insidePhone('[data-creator-mode]', 'boundary screen'); await shot('02-boundary')

    // ---------- 3. You > Edit profile: the handle (STAB-002, FR-046) ----------
    await chooseCreator('AC-CRE-01'); await tab('You')
    const input = frame().locator('input[data-handle-input]'), fb = frame().locator('[data-handle-feedback]'), save = frame().locator('[data-handle-save]')
    t.ck('Edit profile shows the current handle, marked as yours, Save off', (await input.inputValue()) === '@amira-creator-demo' && (await fb.getAttribute('data-handle-feedback')) === 'own' && await save.isDisabled())
    await input.fill('@Selam_Creator.Demo'); await settle(150)
    t.ck('another Creator\'s handle by canonical slug: inline "already taken", Save off', (await fb.getAttribute('data-handle-feedback')) === 'HANDLE_TAKEN' && /already taken/.test(await fb.innerText()) && await save.isDisabled())
    await input.fill('@search'); await settle(150)
    t.eq('a reserved route word is refused inline', await fb.getAttribute('data-handle-feedback'), 'HANDLE_RESERVED')
    await input.fill('@a b'); await settle(150)
    t.eq('invalid format is refused inline', await fb.getAttribute('data-handle-feedback'), 'HANDLE_FORMAT')
    await input.fill('@AMIRA-creator-demo'); await settle(150)
    t.eq('own handle in other case: allowed (yours)', await fb.getAttribute('data-handle-feedback'), 'own')
    await input.fill('@Amira.Style'); await settle(150)
    t.ck('a free handle: available, with the public link it will have', (await fb.getAttribute('data-handle-feedback')) === 'ok' && /\/c\/amira-style/.test(await fb.innerText()) && !(await save.isDisabled()))
    await insidePhone('[data-handle-editor]', 'handle editor')
    let r = await hook({ type: 'SET_HANDLE', account: 'AC-CRE-03', handle: '@amira.style' }); await settle(200)
    t.ck('live availability: another Creator takes it meanwhile, the field turns to "already taken" and Save off', r.ok && (await fb.getAttribute('data-handle-feedback')) === 'HANDLE_TAKEN' && await save.isDisabled(), r)
    r = await hook({ type: 'SET_HANDLE', account: 'AC-CRE-01', handle: '@amira.style' })
    t.ck('the shared action layer validates again: a direct Save of the taken handle is refused', !r.ok && r.code === 'HANDLE_TAKEN', r)
    await hook({ type: 'SET_HANDLE', account: 'AC-CRE-03', handle: '@selam-creator-demo' })
    await input.fill('@amira.studio'); await settle(150)
    await save.click(); await settle(300)
    t.ck('Save: success shown inline, header and Share link follow the new handle', /Handle changed to @amira\.studio/.test(await frame().locator('[data-handle-editor] [data-creator-result="ok"]').innerText()) && /@amira\.studio/.test(await mode().locator('header').innerText()) && /\/c\/amira-studio$/m.test(await frame().locator('[data-creator-share]').innerText()))
    const st = await cstate()
    t.ck('creator id, Account and Promotion references unchanged; the old handle is an alias of CRE-01', st.creators.find(c => c.creator_id === 'CRE-01').account_id === 'AC-CRE-01' && st.promotions.filter(p => p.creator_id === 'CRE-01').length === 8 && st.aliases.some(a => a.creator_id === 'CRE-01' && a.old_handle === '@amira-creator-demo'))
    await shot('03-handle')

    // ---------- 4. Seller decision reaches Creator mode (STAB-001 cross-surface) ----------
    r = await hook({ type: 'DECIDE_CONSENT', member: 'DS-07-TM01', context: 'SELLER', consent_id: 'CRE-01-PR04-CONSENT', decision: 'APPROVE', reason: '' })
    await tab('Home')
    t.ck('a Seller Owner\'s approval appears in the Creator\'s Seller decisions at once', r.ok && await frame().locator('[data-seller-decision="CRE-01-PR04-CONSENT"][data-status="APPROVED"]').count() === 1, r)
    r = await hook({ type: 'DECIDE_CONSENT', member: 'DS-07-TM01', context: 'SELLER', consent_id: 'CRE-01-PR04-CONSENT', decision: 'DECLINE', reason: '' })
    t.ck('a stale second decision is refused', !r.ok && r.code === 'NOT_REQUESTED', r)

    // ---------- 5. pending fixture Account: Buyer -> application -> Operator decision -> Creator -> Buyer ----------
    await chooseCreator('AC-CRE-06')
    await frame().locator('[data-mode-switch="buyer"]').click(); await settle(700)
    t.ck('Switch to Buyer mode: section 05 signed in as Mikael (minimal Creator Account identity) on the You tab', /MOBILE BUYER · MIKAEL/.test(await stageLabel()) && (await frame().locator('[data-creator-entry]').getAttribute('data-creator-entry')) === 'Pending review', await stageLabel())
    t.ck('Mikael\'s Buyer identity invents no purchases or Orders', !/ETB/.test(await frame().innerText()))
    await frame().locator('[data-creator-entry]').click(); await settle(300)
    t.eq('the Buyer You tab opens the same application (pending review)', await frame().locator('[data-creator-apply]').getAttribute('data-creator-apply'), 'PENDING_REVIEW')
    r = await hook({ type: 'DECIDE', operator: 'OP-FO-01', creator_id: 'CRE-06', reviewed_revision: 1, decision: 'APPROVE', reason: '' })
    t.ck('Founder Operator approves CRE-06 (exactly 25,000)', r.ok, r)
    await frame().getByRole('button', { name: /Back/ }).first().click(); await settle(300)
    t.ck('the You tab now offers Switch to Creator mode', await frame().locator('[data-mode-switch="creator"]').count() === 1)
    await frame().locator('[data-mode-switch="creator"] button').click(); await settle(400)
    t.ck('Buyer -> Creator: CRE-06 approved, same Account, no sign-in', (await mode().getAttribute('data-creator-id')) === 'CRE-06' && (await mode().getAttribute('data-creator-mode')) === 'APPROVED' && await frame().getByText(/Sign in|Log in/).count() === 0)
    await tab('You')
    await frame().locator('[data-mode-switch="buyer"]').click(); await settle(500)
    t.ck('Creator -> Buyer: back on Mikael\'s Buyer You tab', /MOBILE BUYER · MIKAEL/.test(await stageLabel()) && (await frame().locator('[data-creator-entry]').getAttribute('data-creator-entry')) === 'Approved')
    await shot('04-buyer-mikael')

    // ---------- 6. Nahom: Buyer, Creator and Seller contexts of one Account ----------
    await t.section('13 Mobile — Creator'); await settle(400)
    await chooseCreator('AC-DS-19-TM01'); await tab('You')
    t.eq('Nahom\'s You tab: Buyer mode and Seller mode (Signal Room) switches', (await frame().locator('[data-mode-switch]').evaluateAll(e => e.map(x => x.dataset.modeSwitch))).join(), 'buyer,seller')
    await frame().locator('[data-mode-switch="buyer"]').click(); await settle(600)
    t.ck('Nahom in Buyer mode', /MOBILE BUYER · NAHOM/.test(await stageLabel()), await stageLabel())
    await frame().locator('[data-mode-switch="creator"] button').click(); await settle(400)
    await tab('You')
    t.eq('Creator mode entered from the Buyer app keeps the Seller switch for the Owner Account', (await frame().locator('[data-mode-switch]').evaluateAll(e => e.map(x => x.dataset.modeSwitch))).join(), 'buyer,seller')
    await frame().locator('[data-mode-switch="seller"]').click(); await settle(600)
    t.ck('Seller mode: the Companion on Signal Room', /SIGNAL ROOM/.test(await stageLabel()), await stageLabel())

    // ---------- 7. old public link after a reload (replayed log) ----------
    await t.open('?surface=web&view=creator&id=amira-creator-demo'); await settle(600)
    t.ck('reload replays the session: the retired handle\'s link opens the same Creator under the current slug', await page.locator('[data-creator-profile="amira-studio"]').count() === 1, await page.locator('[data-creator-profile]').evaluateAll(e => e.map(x => x.dataset.creatorProfile)))
    await t.open('?surface=web&view=creator&id=elias-creator-demo'); await settle(500)
    t.ck('a suspended Creator\'s link stays unavailable', await page.locator('[data-creator-profile]').count() === 0)
  })
}
