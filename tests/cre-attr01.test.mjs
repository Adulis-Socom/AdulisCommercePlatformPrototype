// CRE-ATTR-01 (Batch 29H): referral attribution, Creator Analytics and Seller per-Creator reporting through the REAL app, marketplace dataset, at 1440x900,
// 390x844 and 390x667.
//   1. Exclusion: this harness is automated traffic (window.__ADULIS_AUTOMATED_TEST__ / navigator.webdriver): its events are recorded as AUTOMATED_TEST
//      and shown only as excluded, never in the measured counts.
//   2. Scripted journey, counted as genuine through the dev-only seam __ADULIS_ATTR__.countAutomation(true): Buyer (BY-01) Search -> Creator profile ->
//      Promotion -> tagged Product, tagged Scene, Seller arrival; a direct Seller visit (no credit); an external business website tap (the founder external references list no phone; no Seller credit).
//      Creator Analytics (CRE-01) = Seller Performance (DS-01) = the raw event log; Kora Menswear (DS-02) sees nothing.
//   3. Stale and forged contexts through the real handler; stale baseline after the attribution clock moves a day.
//   4. CSV exports (Creator and Seller): no Buyer ids, no contact values, formula-injection safe; the printable report (print media) renders alone.
//   5. Unavailable measurement after an unreadable stored log. Geometry: bottom navigation at the foot, no horizontal overflow, report inside the phone.
import { readFileSync, writeFileSync } from 'node:fs'
import { suite, BASE, DATASET } from './harness.mjs'
import { drivers, sellerName } from './sim-helpers.mjs'

const EV = process.env.EVIDENCE_DIR // optional: screenshots and the reconciliation table
const FX = JSON.parse(readFileSync(new URL('../src/creator/data/fixtures.json', import.meta.url), 'utf8'))
const rev = id => { const p = FX.promotions.find(x => x.promotion_id === id); return FX.promotion_revisions.find(r => r.promotion_id === id && r.revision_no === p.current_revision) }
const KEYS = ['profile_visits', 'promotion_views', 'placement_impressions', 'product_clicks', 'scene_clicks', 'seller_arrivals', 'phone_taps', 'external_outbound']
const KIND = { profile_visits: 'PROFILE_VISIT', promotion_views: 'PROMOTION_VIEW', placement_impressions: 'PLACEMENT_IMPRESSION', product_clicks: 'PRODUCT_CLICK', scene_clicks: 'SCENE_CLICK', seller_arrivals: 'SELLER_ARRIVAL', phone_taps: 'PHONE_TAP', external_outbound: 'EXTERNAL_OUTBOUND' }
const SELLER_KEYS = ['promotion_views', 'product_clicks', 'scene_clicks', 'seller_arrivals']
const ATTR_KEY = 'adulis.creator.v1:marketplace|creator|attribution'

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 390, height: 667 }]) {
  await suite('cre-attr01', viewport, async (page, t) => {
    const d = drivers(page, t, viewport)
    const settle = ms => t.settle(ms ?? 350)
    const shot = async name => { if (EV) await page.screenshot({ path: `${EV}/${name}-${viewport.width}x${viewport.height}.png` }) }
    const frame = () => page.locator('.phone-frame')
    const click = async (loc, ms = 350) => { await loc.first().click(); await page.mouse.move(1, 1); await settle(ms) }
    const back = () => click(page.getByRole('button', { name: 'Back', exact: true }))
    const navBtn = name => page.locator('nav').last().getByRole('button', { name, exact: true })
    const toRoot = async () => { for (let i = 0; i < 6 && !(await navBtn('Home').isVisible().catch(() => false)); i++) await back() }
    const attr = () => page.evaluate(() => window.__ADULIS_ATTR__.state())
    const genuine = (s, f) => s.events.filter(e => e.traffic === 'GENUINE' && f(e))
    const countOf = (s, scope, k) => genuine(s, e => e.kind === KIND[k] && (!scope.creator || e.creator_id === scope.creator) && (!scope.seller || e.seller_id === scope.seller)).length
    const openPublic = async q => { await page.goto(BASE + q, { waitUntil: 'networkidle' }); await settle(500) }
    const buyer = async () => {
      await t.section('05 Mobile — Buyer')
      await click(page.getByRole('button', { name: 'Explore as guest' }))
      await page.getByLabel('Buyer account (prototype)').selectOption('BY-01'); await settle(600)
    }
    const creatorAnalytics = async () => {
      await t.section('ADULIS MASTER DEMO'); await settle(400)
      await page.locator('[data-open-creator-mode]').click(); await settle(500)
      await page.locator('[data-creator-account]').selectOption('AC-CRE-01'); await settle(400)
      await frame().locator('nav').last().getByRole('button', { name: 'Analytics', exact: true }).click(); await settle(300)
    }
    const panel = () => page.locator('[data-partnerships]')
    const performance = async seller => {
      await t.section('08 Seller Console'); await settle(400)
      await page.getByRole('button', { name: /Switch Seller/ }).click(); await settle(300)
      await page.getByRole('menuitemradio', { name: new RegExp(sellerName(seller)) }).click(); await settle(500)
      if (d.phone) { await page.getByRole('button', { name: 'Open Seller Console navigation' }).click(); await settle(300) }
      await page.locator('.seller-console-sidebar nav').getByRole('button', { name: /^Partnerships/ }).first().click(); await settle(400)
      await panel().locator('[data-partnerships-tab="performance"]').click(); await settle(300)
    }
    const an = () => frame().locator('[data-creator-analytics]')
    const shown = async () => Object.fromEntries(await Promise.all(KEYS.map(async k => [k, Number((await an().locator(`[data-measured-metric="${k}"]`).innerText().catch(() => 'NaN')).replace(/,/g, ''))])))
    const sellerShown = async creator => { const txt = await panel().locator(`[data-perf-measured-creator="${creator}"]`).innerText(); return Object.fromEntries(SELLER_KEYS.map((k, i) => [k, Number(txt.split('\n').at(-1).split(' · ')[i].match(/^[\d,]+/)[0].replace(/,/g, ''))])) }
    const download = async loc => { const [dl] = await Promise.all([page.waitForEvent('download'), loc.click()]); return { name: dl.suggestedFilename(), text: readFileSync(await dl.path(), 'utf8') } }
    const cellsSafe = csv => csv.split('\r\n').filter(Boolean).every(row => (row.match(/"(?:[^"]|"")*"/g) ?? []).every(c => !/^"[=+\-@\t\r]/.test(c) && !/^"\s+[=+\-@]/.test(c)))
    const phoneGeometry = async label => {
      await frame().evaluate(f => f.scrollIntoView({ block: 'end' })); await settle(150)
      const g = await page.evaluate(() => { const f = document.querySelector('.phone-frame').getBoundingClientRect(), n = [...document.querySelectorAll('.phone-frame nav')].at(-1).getBoundingClientRect(); return { fb: f.bottom, nb: n.bottom, nt: n.top, vh: innerHeight } })
      t.ck(`${label}: the bottom navigation sits at the foot of the phone screen${d.phone ? ', visible at the foot of the viewport' : ''}`, Math.abs(g.fb - g.nb) <= 2 && g.nb - g.nt < 100 && (!d.phone || (g.nb <= g.vh + 1 && g.nb >= g.vh - 14)), g)
      t.ck(`${label}: no horizontal page overflow`, (await d.noOverflow(label)).ok)
      t.ck(`${label}: the screen content does not scroll sideways and the date fields fit the phone`, await page.evaluate(() => {
        const f = document.querySelector('.phone-frame').getBoundingClientRect()
        return [...document.querySelectorAll('.phone-frame [data-creator-mode] > div')].every(e => e.scrollWidth <= e.clientWidth + 1) && [...document.querySelectorAll('[data-range]')].every(i => { const r = i.getBoundingClientRect(); return r.left >= f.left - 1 && r.right <= f.right + 1 })
      }))
    }

    t.ck('this suite runs on the marketplace dataset', DATASET === 'marketplace', DATASET)
    await t.open(); await settle(300)

    // ======================= 1. automated traffic is excluded =======================
    t.ck('the harness page is marked as automated traffic', await page.evaluate(() => window.__ADULIS_AUTOMATED_TEST__ === true))
    await openPublic('?surface=web&view=promotion&id=cre-01-pr01')
    await click(page.locator(`[data-target="PRODUCT:${rev('CRE-01-PR01').registered.targets.find(x => x.type === 'PRODUCT').id}"] button`))
    let s = await attr()
    t.ck('automated events are recorded as AUTOMATED_TEST (view + Product click), none GENUINE', s.events.length >= 2 && s.events.every(e => e.traffic === 'AUTOMATED_TEST'), s.events.map(e => `${e.kind}:${e.traffic}`))
    await t.open(); await settle(300)
    await creatorAnalytics()
    t.ck('Creator Analytics: automated events never appear as measurement (no data) and are shown as excluded', (await an().locator('[data-measured-state]').getAttribute('data-measured-state')) === 'empty' && Number((await an().locator('[data-measured] [data-excluded]').getAttribute('data-excluded')).split(':')[1]) >= 2)

    // ======================= 2. scripted journey, counted as genuine =======================
    await page.evaluate(() => { window.__ADULIS_CREATOR__.reset(); window.__ADULIS_ATTR__.countAutomation(true) }); await settle(300)
    t.ck('Reset clears the attribution log', (await attr()).events.length === 0 && (await attr()).contexts.length === 0)
    await buyer()
    await click(navBtn('Shop'))
    await page.getByPlaceholder('Search Products, Scenes, Sellers').fill('amira'); await settle(400)
    await click(page.getByRole('tablist', { name: 'Result types' }).getByRole('tab', { name: /^creators/i }))
    await click(page.locator('[data-creator-result="amira-creator-demo"]'))
    await click(page.locator('[data-creator-promotions] [data-promotion-card="CRE-01-PR01"] button'))
    s = await attr()
    const ctx = s.contexts.at(-1)
    t.ck('opening CRE-01-PR01 from the profile issues an opaque context bound to CRE-01, revision 1, DS-01, CREATOR_PROFILE, 30 minutes', !!ctx && ctx.creator_id === 'CRE-01' && ctx.promotion_id === 'CRE-01-PR01' && ctx.revision_no === 1 && ctx.registered_seller_id === 'DS-01' && ctx.source_surface === 'CREATOR_PROFILE' && /^RC-[0-9a-f]{16}$/.test(ctx.referral_context_id) && Date.parse(ctx.expires_at) - Date.parse(ctx.issued_at) === 30 * 60000, ctx)
    t.ck('the context id is not in the address (no private ids in public URLs)', !page.url().includes(ctx.referral_context_id))
    t.ck('profile visit and one Promotion view recorded once each (development double effects deduplicated)', countOf(s, {}, 'profile_visits') === 1 && countOf(s, {}, 'promotion_views') === 1, s.events.map(e => e.kind))
    const targets = rev('CRE-01-PR01').registered.targets, P = targets.find(x => x.type === 'PRODUCT').id, S = targets.find(x => x.type === 'SCENE').id
    await click(page.locator(`[data-target="PRODUCT:${P}"] button`)); await back()
    await click(page.locator(`[data-target="SCENE:${S}"] button`)); await back()
    await click(page.locator('[data-registered-destination] button').first())
    s = await attr()
    t.ck('Product click, Scene click and a validated Seller arrival, each once, credited to DS-01', countOf(s, {}, 'product_clicks') === 1 && countOf(s, {}, 'scene_clicks') === 1 && countOf(s, {}, 'seller_arrivals') === 1 && genuine(s, e => ['PRODUCT_CLICK', 'SCENE_CLICK', 'SELLER_ARRIVAL'].includes(e.kind)).every(e => e.seller_id === 'DS-01' && e.referral_context_id === ctx.referral_context_id))
    t.ck('returning to the Promotion is an actual repeat view (counted again), never a click', countOf(s, {}, 'promotion_views') === 3)
    await back(); await toRoot()
    // A direct Seller visit (Home tab ends the journey; the Seller opened without a Promotion) gets no Creator credit.
    const arrivals = countOf(s, {}, 'seller_arrivals'), rejections = s.rejections.length
    await openPublic('?surface=web&view=seller&seller=DS-01')
    s = await attr()
    t.ck('direct Seller visit (public link, no referral context): no arrival, nothing credited', countOf(s, {}, 'seller_arrivals') === arrivals && s.rejections.length === rejections && (await page.locator('[data-public-buyer]').getAttribute('data-public-screen')) === 'seller')
    // External business: CRE-01-PR06 (CRE-01, a website and an address, no phone) website tap, Creator only.
    await t.open(); await settle(300); await buyer()
    await click(page.getByRole('tab', { name: 'Following', exact: true }), 500)
    await click(page.locator('#home-channel-panel [data-promotion-card="CRE-01-PR06"] button'))
    await click(page.locator('[data-external-business] [data-outbound="WEBSITE"]'))
    // STAB-005: the confirmation is an inert simulated button (nothing is dialled or opened); the confirmation click is what counts
    await click(page.locator('[data-outbound-go]'))
    await click(page.locator('[data-outbound-warning]').getByRole('button', { name: 'Done', exact: true }))
    s = await attr()
    const tap = genuine(s, e => e.kind === 'EXTERNAL_OUTBOUND').at(-1)
    t.ck('confirmed website tap recorded as EXTERNAL_OUTBOUND for CRE-01, with no Seller credit and no contact value', !!tap && tap.creator_id === 'CRE-01' && tap.promotion_id === 'CRE-01-PR06' && tap.seller_id === null && tap.contact_type === 'WEBSITE' && ![rev('CRE-01-PR06').external.website, rev('CRE-01-PR06').external.address].some(v => JSON.stringify(s).includes(v)), tap)
    await shot('01-buyer-external')
    // For You placement experiment: impressions only where configured (experiment on), only when at least half visible (a delivered card is not seen).
    await toRoot(); await click(navBtn('Home')); await click(page.getByRole('tab', { name: 'For You', exact: true }), 500)
    const impressions = async () => (await attr()).events.filter(e => e.kind === 'PLACEMENT_IMPRESSION')
    const viewsBefore = countOf(await attr(), {}, 'promotion_views')
    t.ck('For You experiment off: no placement and no placement impression', (await page.locator('[data-fyp-placement]').count()) === 0 && (await impressions()).length === 0)
    await page.locator('[data-fyp-experiment]').check(); await settle(500)
    const placements = await page.locator('[data-fyp-placement]').count()
    await page.locator('[data-fyp-placement]').first().scrollIntoViewIfNeeded(); await settle(500)
    const imp = await impressions()
    t.ck(`experiment on: the placement scrolled into view records a qualified impression (FYP, a tagged Scene); delivered but unseen placements do not (${imp.length} of ${placements})`, imp.length >= 1 && imp.every(e => e.source_surface === 'FYP' && e.target?.type === 'SCENE') && (placements < 2 || imp.length < placements), { imp: imp.length, placements })
    t.ck('a placement impression is not a Promotion detail view', countOf(await attr(), {}, 'promotion_views') === viewsBefore)
    await page.locator('[data-fyp-experiment]').uncheck(); await settle(300)

    // -- Creator Analytics = raw log --
    await creatorAnalytics()
    s = await attr()
    const ca = await shown()
    const rawC = Object.fromEntries(KEYS.map(k => [k, countOf(s, { creator: 'CRE-01' }, k)]))
    t.eq('Creator Analytics measured counts = the raw genuine event log for CRE-01 (all eight metrics)', JSON.stringify(ca), JSON.stringify(rawC))
    t.ck('Creator Analytics: measured and synthetic baseline are separate, each labelled', (await an().locator('[data-measured-note]').count()) === 1 && /SYNTHETIC/.test(await an().locator('[data-synthetic]').innerText()) && (await an().locator('[data-analytics-metric]').count()) === 7)
    t.ck('Creator Analytics: destinations list the tagged Product, Scene and the Seller arrival', (await an().locator(`[data-destination="PRODUCT:${P}"]`).count()) === 1 && (await an().locator(`[data-destination="SCENE:${S}"]`).count()) === 1 && (await an().locator('[data-destination="SELLER:DS-01"]').count()) === 1)
    t.ck('Creator Analytics: per-Promotion rows by revision, CRE-01-PR01 revision 1 and the external CRE-01-PR06', (await an().locator('[data-promotion-metrics="CRE-01-PR01"][data-revision="1"]').count()) === 1 && /External business/.test(await an().locator('[data-promotion-metrics="CRE-01-PR06"]').innerText()))
    t.ck('Creator Analytics: historical campaigns of this Creator (expired CRE-01-PR07) are listed, other Creators\' never', (await an().locator('[data-promotion-metrics="CRE-01-PR07"][data-state="EXPIRED"]').count()) === 1 && (await an().locator('[data-promotion-metrics="CRE-05-PR01"], [data-promotion-metrics="CRE-02-PR01"]').count()) === 0)
    t.ck('Creator Analytics: a session time series day and freshness on the simulated clock', (await an().locator('[data-measured-day]').count()) >= 1 && /simulated clock/.test(await an().locator('[data-freshness]').innerText()) && (await an().locator('[data-freshness]').getAttribute('data-freshness')) === 'FRESH')
    t.ck('Creator Analytics: no revenue, Order, commission or "unique" figure anywhere', !/ETB|revenue \d|commission \d|unique (visitors|customers|people) \d/i.test(await an().innerText()))
    await an().locator('[data-range="from"]').fill('2026-11-01'); await settle(250)
    t.ck('date range: 1 Nov to today keeps the session data and only the overlapping baseline weeks (4)', (await an().locator('[data-week]').count()) === 4 && (await an().locator('[data-measured-state]').getAttribute('data-measured-state')) === 'data')
    await an().locator('[data-range="to"]').fill('2026-11-20'); await settle(250)
    t.ck('date range before the session: measured shows no data (not zero)', (await an().locator('[data-measured-state]').getAttribute('data-measured-state')) === 'empty')
    await an().locator('[data-range="from"]').fill('2026-11-25'); await settle(250)
    t.ck('an invalid range (start after end) says so and selects nothing', (await an().locator('[data-range-error]').count()) === 1 && (await an().locator('[data-baseline-state="empty"]').count()) === 1)
    await an().locator('[data-range="from"]').fill('2026-10-02'); await an().locator('[data-range="to"]').fill('2026-11-27'); await settle(250)
    await an().locator('[data-promotion-filter]').selectOption('CRE-01-PR01'); await settle(250)
    t.ck('Promotion filter: CRE-01-PR01 only (profile visits are not a Promotion metric)', Number(await an().locator('[data-measured-metric="profile_visits"]').innerText()) === 0 && Number(await an().locator('[data-measured-metric="product_clicks"]').innerText()) === 1 && (await an().locator('[data-promotion-metrics]').count()) === 1)
    await an().locator('[data-promotion-filter]').selectOption(''); await settle(250)
    await phoneGeometry('Creator Analytics'); await shot('02-creator-analytics')

    // -- Creator CSV (with a Creator-authored formula-like title) and the printable report --
    await page.evaluate(() => window.__ADULIS_CREATOR__.act({ type: 'CREATE_DRAFT', account: 'AC-CRE-01', draft: { title: '=HYPERLINK("http://x.example","y")', description: 'Formula test.', images: [{ alt: 'x' }], source: { provider: 'TIKTOK', url: 'https://www.tiktok.com/@stylenotes.demo/video/7000300' }, business: { kind: 'REGISTERED_SELLER', seller_id: 'DS-01', targets: [{ type: 'PRODUCT', id: 'DS-01-P04' }] }, disclosure: 'PAID', start_at: '2026-11-27T09:00:00+03:00', expires_at: null } })); await settle(300)
    const csv = await download(an().locator('[data-export-csv]'))
    t.ck(`Creator CSV downloaded (${csv.name}) with both sources labelled, definitions and limitations`, /^adulis-creator-report-amira-creator-demo-/.test(csv.name) && /"SESSION_MEASURED"/.test(csv.text) && /"SYNTHETIC_BASELINE"/.test(csv.text) && /"Definition: Phone-button taps"/.test(csv.text) && /"Limitation"/.test(csv.text))
    t.ck('Creator CSV: the formula-like title is neutralised (apostrophe), every cell quoted, no cell starts with = + - @', csv.text.includes('"\'=HYPERLINK(""http://x.example"",""y"")"') && cellsSafe(csv.text))
    t.ck('Creator CSV: no Buyer id, no external contact value, no revenue', !/BY-\d\d|AC-BY/.test(csv.text) && ![...rev('CRE-01-PR06').external.phones, rev('CRE-01-PR06').external.website, rev('CRE-01-PR06').external.address].some(v => csv.text.includes(v)) && !/ETB/.test(csv.text) && !/"[^"]*(revenue|order value|commission|payment)[^"]*","\d+"/i.test(csv.text))
    t.ck('Creator CSV: session Product clicks row equals the screen', csv.text.includes(`"SESSION_MEASURED","2026-10-02 to 2026-11-27 (Market-local days, EAT)","","","All in scope","Product clicks","${ca.product_clicks}"`))
    await click(an().locator('[data-open-report]'))
    const view = frame().locator('[data-report-view]')
    t.ck('printable report view opens inside the phone with metrics, definitions and limitations', (await view.count()) === 1 && /Definitions/.test(await view.innerText()) && /Limitations/.test(await view.innerText()) && (await view.locator('[data-report-metrics] tbody tr').count()) === 8)
    const g = await page.evaluate(() => { const f = document.querySelector('.phone-frame').getBoundingClientRect(), v = document.querySelector('[data-report-view]').getBoundingClientRect(); return [v.left - f.left, f.right - v.right, v.top - f.top, f.bottom - v.bottom] })
    t.ck('the report view stays inside the phone screen', g.every(x => x >= -1), g)
    await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++ } })
    await click(view.locator('[data-print]'))
    t.ck('Print / Save PDF calls window.print()', await page.evaluate(() => window.__printed) === 1)
    await page.emulateMedia({ media: 'print' }); await settle(200)
    const pr = await page.evaluate(() => ({ report: getComputedStyle(document.querySelector('[data-print-report]')).display, root: getComputedStyle(document.getElementById('root')).display, text: document.querySelector('[data-print-report]').innerText, h: document.querySelector('[data-print-report]').getBoundingClientRect().height }))
    t.ck('print media: only the report renders (app hidden), with the Creator, range, both sources and limitations', pr.report === 'block' && pr.root === 'none' && pr.h > 300 && /Amira/.test(pr.text) && /Session measured/.test(pr.text) && /Synthetic baseline/.test(pr.text) && /never added together/.test(pr.text), { ...pr, text: pr.text.slice(0, 80) })
    await shot('03-print-report')
    await page.emulateMedia({ media: 'screen' }); await settle(200)
    t.ck('screen media: the print copy is hidden again', await page.evaluate(() => getComputedStyle(document.querySelector('[data-print-report]')).display) === 'none')
    await click(view.getByRole('button', { name: 'Close' }))

    // ======================= Seller Performance: own data only =======================
    await performance('DS-01')
    s = await attr()
    const sp = await sellerShown('CRE-01')
    const rawS = Object.fromEntries(SELLER_KEYS.map(k => [k, countOf(s, { seller: 'DS-01' }, k)]))
    t.eq('Seller Performance (DS-01, CRE-01) = the raw genuine DS-01 events', JSON.stringify(sp), JSON.stringify(rawS))
    // The Creator's views also include the external CRE-01-PR06 (never Seller credit); every other registered metric of this journey is DS-01's.
    const extViews = genuine(s, e => e.kind === 'PROMOTION_VIEW' && e.creator_id === 'CRE-01' && e.seller_id === null).length
    t.eq('Seller Performance = Creator Analytics for the registered DS-01 metrics (Creator views less the external Promotion\'s)', JSON.stringify(sp), JSON.stringify({ ...Object.fromEntries(SELLER_KEYS.map(k => [k, ca[k]])), promotion_views: ca.promotion_views - extViews }))
    t.ck('the external Promotion\'s view counted for the Creator only', extViews >= 1)
    t.ck('Seller Performance: no phone taps or profile visits (never Seller credit), no revenue / Orders', !/phone|profile visit/i.test(await panel().locator('[data-perf-measured]').innerText()) && !/ETB|revenue \d|Orders? \d/i.test(await panel().locator('[data-performance]').innerText()))
    t.ck('Seller Performance keeps the SYNTHETIC baseline apart (labelled) with per-Creator and per-Promotion rows', /SYNTHETIC/.test(await panel().locator('[data-synthetic]').innerText()) && (await panel().locator('[data-perf-creator]').count()) >= 1 && (await panel().locator('[data-perf-promotion]').count()) >= 1)
    const scsv = await download(panel().locator('[data-seller-export-csv]'))
    t.ck(`Seller CSV (${scsv.name}): aggregate rows for DS-01 only, Creator names, no Buyer ids, injection-safe`, /^adulis-creator-referrals-ds-01-/.test(scsv.name) && /"Aster & Thread \(DS-01\)"/.test(scsv.text) && /"SESSION_MEASURED"/.test(scsv.text) && !/BY-\d\d|AC-BY|DS-02/.test(scsv.text) && cellsSafe(scsv.text) && !/Phone-button taps","\d/.test(scsv.text))
    const dg = await page.evaluate(() => { const c = document.querySelector('.seller-console-content'); return { sideways: c.scrollWidth > c.clientWidth + 1 } })
    t.ck('Seller Performance fits the console width', !dg.sideways && (await d.noOverflow('Seller Performance')).ok, dg)
    await shot('04-seller-performance')
    if (EV && viewport.width === 1440) {
      const rows = KEYS.map(k => `| ${k} | ${ca[k]} | ${SELLER_KEYS.includes(k) ? sp[k] : k === 'placement_impressions' ? 'n/a (not in the Seller report)' : 'n/a (never Seller credit)'} | ${rawC[k]} |`)
      writeFileSync(`${EV}/attribution-reconciliation.md`, `# CRE-ATTR-01 reconciliation (generated by tests/cre-attr01.test.mjs @1440x900)\n\n| metric | Creator Analytics (CRE-01, shown) | Seller Performance (DS-01, shown) | raw genuine events (CRE-01) |\n|---|---|---|---|\n${rows.join('\n')}\n\nCreator Promotion views include ${extViews} view(s) of the external CRE-01-PR06 (seller_id null): Seller views = ${ca.promotion_views} - ${extViews} = ${sp.promotion_views}.\nRejected steps in the session: ${s.rejections.map(r => r.code).join(', ') || 'none'}. Excluded (non-genuine) events: ${s.events.filter(e => e.traffic !== 'GENUINE').length}.\n`)
    }
    await performance('DS-02')
    t.ck('another Seller (Kora Menswear, DS-02) sees no measured referral from this journey', (await panel().locator('[data-perf-measured] [data-measured-state="empty"]').count()) === 1 && (await panel().locator('[data-perf-measured-creator]').count()) === 0)

    // ======================= 3. stale and forged contexts, stale baseline =======================
    s = await attr()
    const issued = s.contexts.find(c => c.promotion_id === 'CRE-01-PR01')
    const step = (c, st) => page.evaluate(([c2, st2]) => { window.__ADULIS_ATTR__.step(c2, st2); return window.__ADULIS_ATTR__.state().rejections.at(-1)?.code }, [c, st])
    t.eq('forged context (an issued id with another Creator) is rejected', await step({ ...issued, creator_id: 'CRE-05' }, { kind: 'TARGET_OPENED', promotion_id: 'CRE-01-PR01', target: { type: 'PRODUCT', id: P } }), 'FORGED_CONTEXT')
    t.eq('unrelated context (CRE-01-PR01 context on a CRE-01-PR02 target) is rejected', await step(issued, { kind: 'TARGET_OPENED', promotion_id: 'CRE-01-PR02', target: { type: 'PRODUCT', id: rev('CRE-01-PR02').registered.targets.find(x => x.type === 'PRODUCT').id } }), 'UNRELATED_CONTEXT')
    await page.evaluate(() => window.__ADULIS_ATTR__.advance(24 * 60 + 1)); await settle(200)
    t.eq('a context used after its 30 minutes is rejected as expired', await step(issued, { kind: 'TARGET_OPENED', promotion_id: 'CRE-01-PR01', target: { type: 'PRODUCT', id: P } }), 'EXPIRED_CONTEXT')
    await creatorAnalytics()
    t.ck('a day later on the simulated clock, the baseline shows as stale', (await an().locator('[data-stale]').count()) === 1 && (await an().locator('[data-freshness]').getAttribute('data-freshness')) === 'STALE')

    // ======================= 5. unavailable measurement =======================
    await page.evaluate(k => sessionStorage.setItem(k, '{not json'), ATTR_KEY)
    await t.open(); await settle(300); await creatorAnalytics()
    t.ck('an unreadable stored log: measurement shows as unavailable, the baseline still shows', (await an().locator('[data-measured-state="unavailable"]').count()) === 1 && (await an().locator('[data-analytics-metric]').count()) === 7)
    await page.evaluate(() => { window.__ADULIS_CREATOR__.reset(); window.__ADULIS_ATTR__.countAutomation(false) }); await settle(300)
    t.ck('Reset recovers: measured shows no data again', (await an().locator('[data-measured-state="empty"]').count()) === 1)
  })
}
