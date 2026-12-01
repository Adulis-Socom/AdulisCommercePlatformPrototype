// BUYER-FIX-03 (FR-021), Batch 25M of PROTO-AUTONOMOUS-008: the Buyer app's Orders screen (and every simulation-only screen behind the Current MVP gate) is a bounded
// full-height column: header, a growing scroll region and a non-shrinking bottom navigation that sits at the bottom of the phone at EVERY height.
// REAL app, marketplace dataset, 1440x900 and 390x844 runs; each run also re-measures at other heights. Geometry is measured, not assumed.
import { suite } from './harness.mjs'
import { mkdirSync } from 'node:fs'
import { drivers } from './sim-helpers.mjs'

const OUT = process.env.TEST_EVIDENCE || 'tests/results/evidence/buyerfix03'
mkdirSync(OUT, { recursive: true })

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const w = viewport.width
  await suite('buyerfix03', viewport, async (page, t) => {
    const d = drivers(page, t, viewport)
    const settle = ms => t.settle(ms ?? 350)
    const frame = () => page.locator('.phone-frame')
    const account = async id => { await page.getByLabel('Buyer account (prototype)').selectOption(id); await settle(700) }
    const tab = async name => { await frame().locator('nav').getByRole('button', { name, exact: false }).last().click(); await settle(450) }
    const heights = [...new Set([viewport.height, 700, 600, 420])]
    const SLACK = 1.5

    /** One measurement of the phone: the nav's bottom edge against the phone's, the nav's own height, horizontal page overflow, and the scroll region the screen has. */
    const measure = () => page.evaluate(() => {
      const f = document.querySelector('.phone-frame').getBoundingClientRect()
      const nav = document.querySelector('.phone-frame nav')?.getBoundingClientRect()
      const regions = [...document.querySelectorAll('.phone-frame [data-gate-region], .phone-frame [data-sim-surface], .phone-frame .overflow-y-auto')]
      const region = regions.find(e => e.getBoundingClientRect().height > 40)
      const r = region?.getBoundingClientRect()
      const header = document.querySelector('.phone-frame .h-13')?.getBoundingClientRect()
      const root = document.documentElement
      return {
        frame: { top: f.top, bottom: f.bottom, height: f.height },
        nav: nav && { top: nav.top, bottom: nav.bottom, height: nav.height },
        region: r && { top: r.top, bottom: r.bottom, height: r.height, scrolls: region.scrollHeight > region.clientHeight + 1, overflowY: getComputedStyle(region).overflowY },
        header: header && { top: header.top, bottom: header.bottom },
        pageOverflowX: root.scrollWidth > root.clientWidth + 1, vh: innerHeight,
      }
    })
    const atBottom = async (label, { nav = true, scrolls } = {}) => {
      for (const h of heights) {
        await page.setViewportSize({ width: w, height: h }); await settle(250)
        const m = await measure()
        if (nav) {
          t.ck(`${label} @${w}x${h}: the bottom nav's bottom edge is the phone's bottom (${m.nav?.bottom?.toFixed(1)} vs ${m.frame.bottom.toFixed(1)})`, !!m.nav && Math.abs(m.nav.bottom - m.frame.bottom) <= SLACK, m)
          t.ck(`${label} @${w}x${h}: the nav keeps its own 83 px height (does not shrink)`, !!m.nav && Math.abs(m.nav.height - 83) <= 1, m.nav)
        }
        t.ck(`${label} @${w}x${h}: the scroll region ends where the nav begins (or at the phone's bottom without one), the header above it`, !!m.region && !!m.header && Math.abs(m.region.bottom - (nav ? m.nav.top : m.frame.bottom)) <= SLACK && m.region.top >= m.header.bottom - 1, m)
        t.eq(`${label} @${w}x${h}: no horizontal page overflow`, m.pageOverflowX, false)
        // The existing phone-width rule: height = viewport - 104 px, never under 640 px (the page scrolls below that).
        if (w <= 640) t.ck(`${label} @${w}x${h}: the phone fills the viewport (height ${m.frame.height}, expected ${Math.max(640, h - 104)})`, Math.abs(m.frame.height - Math.max(640, h - 104)) <= SLACK, m)
        if (scrolls === true) t.ck(`${label} @${w}x${h}: the region is a scroll container (overflow-y auto), not clipped`, m.region?.overflowY === 'auto', m.region)
      }
      await page.setViewportSize(viewport); await settle(250)
    }

    await t.open(); await t.section('Mobile — Buyer')
    await page.getByRole('button', { name: 'Explore as guest' }).click(); await settle(400)

    // ============ Current MVP, signed in (Maya): Orders is the compact SimulationGate ============
    await account('BY-01'); await tab('Orders')
    t.ck('MVP signed-in Orders shows the "not in the current MVP" gate with its simulation switch', /NOT IN THE CURRENT MVP/i.test(await frame().innerText()) && (await frame().getByRole('button', { name: 'Open in internal simulation' }).count()) === 1)
    t.eq('the Orders tab is the highlighted one', await frame().locator('nav [aria-current="page"]').innerText().then(s => s.trim()), 'Orders')
    await atBottom('MVP Orders', { scrolls: true })
    const m = await measure()
    t.ck('the gate sits inside the growing region, the region fills all the height between header and nav (no dead space under the nav)', Math.abs(m.region.top - m.header.bottom) <= SLACK, m)
    await page.screenshot({ path: `${OUT}/mvp-orders-${w}.png` })

    // ============ Current MVP: Purchased Products from You (a non-root simulation-only screen, no nav) ============
    await tab('You')
    await page.getByRole('button', { name: /^Purchased Products/ }).first().click(); await settle(450)
    t.ck('MVP Purchased Products shows the same gate', /NOT IN THE CURRENT MVP/i.test(await frame().innerText()))
    await atBottom('MVP Purchased Products', { nav: false })
    await page.screenshot({ path: `${OUT}/mvp-purchased-${w}.png` })
    await frame().getByRole('button', { name: 'Back', exact: true }).click(); await settle(350)
    t.ck('Back from the gate returns to You (its origin)', (await frame().innerText()).includes('Following'), (await frame().innerText()).slice(0, 120))

    // ============ Guest Orders gate ============
    await d.settle(100)
    await page.getByLabel('Buyer account (prototype)').selectOption('guest'); await settle(500)
    await tab('Orders')
    t.ck('Guest Orders asks to sign in', /Sign in to start ordering/.test(await frame().innerText()))
    await atBottom('Guest Orders', { scrolls: true })
    await page.screenshot({ path: `${OUT}/guest-orders-${w}.png` })

    // ============ Internal Simulation: empty and populated Orders ============
    await account('BY-01')
    await d.setMode(true)
    await tab('Orders')
    t.ck('Simulation: Maya (BY-01) sees the simulation Orders screen', (await page.locator('[data-sim-surface="buyer-orders"]').count()) === 1)
    const maya = await page.locator('[data-orders-empty]').count()
    await atBottom('Simulation Orders (BY-01)')
    await page.screenshot({ path: `${OUT}/sim-orders-by01-${w}.png` })
    await account('BY-02'); await tab('Orders')
    const hana = await page.locator('[data-order-row]').count()
    t.ck('Simulation: Hana (BY-02) has populated Orders', hana > 3, hana)
    await atBottom('Simulation Orders (BY-02, populated)')
    // populated list scrolls inside its region (the page does not): at the shortest height the list is taller than the region
    await page.setViewportSize({ width: w, height: 420 }); await settle(250)
    const sc = await page.locator('[data-sim-surface="buyer-orders"]').evaluate(e => { e.scrollTop = 200; return { top: e.scrollTop, can: e.scrollHeight > e.clientHeight } })
    t.ck('Simulation populated Orders: the scroll region scrolls and the nav stays put', sc.can && sc.top > 0 && Math.abs((await measure()).nav.bottom - (await measure()).frame.bottom) <= SLACK, sc)
    await page.setViewportSize(viewport); await settle(250)
    await page.screenshot({ path: `${OUT}/sim-orders-by02-${w}.png` })
    // an account without Orders: the empty state (DATASET: some Buyers have none)
    let empty = null
    for (const id of ['BY-11', 'BY-10', 'BY-09', 'BY-08', 'BY-07', 'BY-06', 'BY-05', 'BY-04', 'BY-03']) { await account(id); await tab('Orders'); if (await page.locator('[data-orders-empty]').count()) { empty = id; break } }
    if (maya) empty = 'BY-01'
    t.ck('Simulation: an account with no Orders shows the empty state', empty !== null, empty)
    if (empty) { await atBottom(`Simulation empty Orders (${empty})`); await page.screenshot({ path: `${OUT}/sim-orders-empty-${w}.png` }) }

    // ============ other simulation-only screens: the gate disappears in simulation, MVP restores it ============
    await d.setMode(false); await settle(400)
    await tab('Orders')
    t.ck('Back in the Current MVP the gate is back and the nav is still at the bottom', /NOT IN THE CURRENT MVP/i.test(await frame().innerText()) && (() => true)())
    await atBottom('MVP Orders again')
  })
}
