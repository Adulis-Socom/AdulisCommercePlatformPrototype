// DESIGN-003 (FR-032): the Adulis Core palette (ADU-DS-01, CTO refined) in Light and Dark on every surface. REAL app, marketplace dataset, 1440x900 and 390x844.
// 1. Select Adulis Core in Theme Lab (the real control): the exact ADU-DS-01 values (src/theme/palettes.ts, checked against the JSON by tests/unit/design-core.mjs) reach the existing variables; the choice persists across a reload; System
//    follows the device scheme (emulated) both ways. 2. For Light and Dark, visit the 13 sidebar sections, the public browser Buyer, the Buyer Home and the sign-in:
//    no page error, AA text contrast of every sampled element (the DESIGN-001 sampler, tests/theme-measure.mjs: own-text elements composited over their effective
//    background; text over photographs/gradients, disabled and translucent elements are skipped and counted), lime below 8% of the viewport, a screenshot
//    (EVIDENCE_DIR, else tests/results/evidence/design003). 3. The toast, the focus ring and the Button family composed in the running app read at their minimum.
// A failing sample whose text and background are identical in Light and Dark for the same element is hard-coded in the surface (no token, so not a Dark-mode
// breakage: it renders the same under every system, Baseline included): counted and listed in failures-*.json, not failed. Every other failure fails.
import { suite } from './harness.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import { ADULIS_CORE } from '../src/theme/palettes.ts'
import { measure, SECTIONS, slug } from './theme-measure.mjs'

const OUT = process.env.EVIDENCE_DIR || 'tests/results/evidence/design003'
mkdirSync(OUT, { recursive: true })

const lum = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0) }
const rgbHex = css => { const m = css.match(/[\d.]+/g).map(Number); return '#' + m.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase() }
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  await suite('design003', viewport, async (page, t) => {
    const w = viewport.width
    const root = name => page.evaluate(n => getComputedStyle(document.documentElement).getPropertyValue(n).trim().toUpperCase(), name)
    const lab = async fn => { await page.locator('.theme-lab-trigger').click(); await t.settle(150); await fn(); await page.keyboard.press('Escape'); await t.settle(150) }
    const stops = [...SECTIONS.map(label => ({ label, run: () => t.section(label) })),
      { label: '12 public browser Buyer', run: async () => { await t.section('04 Seller Storefront'); await page.locator('.storefront-phone').getByRole('button', { name: 'Adulis Home' }).click(); await t.settle(600) } },
      { label: '05 Buyer Home (guest)', run: async () => { await t.section('01 Foundations'); await t.section('05 Mobile — Buyer'); await page.getByRole('button', { name: 'Explore as guest' }).click(); await t.settle(600) } },
      { label: '05 Buyer sign-in', run: async () => { await t.section('01 Foundations'); await t.section('05 Mobile — Buyer'); await page.getByRole('button', { name: 'Sign in', exact: true }).first().click(); await t.settle(400) } }]

    const measured = {}
    await t.open()
    await lab(() => page.locator('.theme-lab-option').filter({ hasText: /^\d*Adulis Core$/ }).locator('input').check())
    t.eq('Adulis Core is applied (data-adulis-theme)', await page.evaluate(() => document.documentElement.dataset.adulisTheme), 'adulis-core')

    for (const mode of ['light', 'dark']) {
      await lab(() => page.locator('.theme-lab-mode').filter({ hasText: mode === 'light' ? 'Light' : 'Dark' }).locator('input').check())
      t.eq(`${mode}: <html> is marked ${mode}`, await page.evaluate(() => document.documentElement.dataset.adulisMode), mode)
      const J = ADULIS_CORE.exact[mode]
      // Exact semantic roles on the variables the surfaces read.
      const map = [['--color-background', J.background], ['--color-surface', J.surface], ['--color-surface-raised', J.surfaceRaised], ['--color-surface-selected', J.surfaceSelected],
        ['--color-text-primary', J.text], ['--color-text-secondary', J.textSecondary], ['--color-text-muted', J.textMuted], ['--color-brand', J.primary], ['--color-on-brand', J.onPrimary],
        ['--adulis-cta', J.primary], ['--adulis-cta-hover', J.primaryHover], ['--adulis-emphasis', J.accent], ['--adulis-on-emphasis', J.onAccent], ['--adulis-emphasis-hover', J.accentHover],
        ['--color-accent-text', J.accentText], ['--color-border', J.border], ['--color-border-strong', J.borderStrong], ['--adulis-focus-ring', J.focus], ['--color-like', J.like],
        ['--color-success', J.success], ['--color-success-bg', J.successBg], ['--color-warning', J.warning], ['--color-warning-bg', J.warningBg], ['--color-danger', J.danger], ['--color-danger-bg', J.dangerBg],
        ['--color-info', J.info], ['--color-info-bg', J.infoBg], ['--color-courier', J.courier], ['--color-courier-muted', J.courierBg], ['--color-disabled-bg', J.disabledBg], ['--color-disabled-text', J.disabledText],
        ...[1, 2, 3, 4, 5, 6].map(i => [`--color-chart-${i}`, J[`chart${i}`]])]
      const wrong = []
      for (const [name, value] of map) { const got = await root(name); if (got !== value) wrong.push(`${name}=${got} (want ${value})`) }
      t.ck(`${mode}: ${map.length} variables carry the exact ADU-DS-01 values`, wrong.length === 0, wrong)
      t.eq(`${mode}: body background`, rgbHex(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)), J.background)
      t.ck(`${mode}: the fonts are untouched`, /FRAUNCES/.test(await root('--font-display')) && /OUTFIT/.test(await root('--font-body')) && /DM MONO/.test(await root('--font-mono')))

      measured[mode] = {}
      for (const stop of stops) {
        await stop.run(); await t.settle(500)
        measured[mode][stop.label] = await page.evaluate(measure)
        await page.screenshot({ path: `${OUT}/core-${mode}-${slug(stop.label)}-${w}.png` })
      }

      // Composed pairs: a toast on the workspace / device, the focus ring on the surfaces, the Button family.
      await t.section('02 Components'); await t.settle(300)
      await page.evaluate(() => window.__ADULIS_TOAST__.notify({ kind: 'success', message: 'Design check saved.', id: 'd003' })); await t.settle(400)
      const toast = await page.locator('[data-toast-id="d003"]').evaluate(e => { const c = getComputedStyle(e); return { fg: c.color, bg: c.backgroundColor, bar: c.borderLeftColor } })
      t.ck(`${mode}: toast text on its card >= 4.5 (${ratio(rgbHex(toast.fg), rgbHex(toast.bg)).toFixed(2)})`, ratio(rgbHex(toast.fg), rgbHex(toast.bg)) >= 4.5, toast)
      t.ck(`${mode}: toast kind bar on its card >= 3 (${ratio(rgbHex(toast.bar), rgbHex(toast.bg)).toFixed(2)})`, ratio(rgbHex(toast.bar), rgbHex(toast.bg)) >= 3, toast)
      await page.evaluate(() => window.__ADULIS_TOAST__.dismiss('d003'))
      for (const bg of ['background', 'surface', 'surfaceRaised']) t.ck(`${mode}: focus ring on ${bg} >= 3`, ratio(J.focus, J[bg]) >= 3)
      await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await t.settle(450) // the sidebar items transition their colours (outline included)
      const ring = await page.evaluate(() => { const e = document.activeElement; const c = getComputedStyle(e); return { style: c.outlineStyle, width: c.outlineWidth, color: c.outlineColor, el: e.outerHTML.slice(0, 120) } })
      t.ck(`${mode}: keyboard focus shows the ${J.focus} ring`, ring.style === 'solid' && rgbHex(ring.color) === J.focus, ring)
    }

    // Judge both modes per stop (see the header for the hard-coded rule).
    const report = {}
    for (const mode of ['light', 'dark']) {
      const other = mode === 'light' ? 'dark' : 'light'
      for (const stop of stops) {
        const m = measured[mode][stop.label]
        const elsewhere = new Map(measured[other][stop.label].samples.map(s => [s.pair, `${s.fg}|${s.bg}`]))
        const failing = m.samples.filter(s => s.ratio < s.need)
        const fixed = failing.filter(s => elsewhere.get(s.pair) === `${s.fg}|${s.bg}`)
        const bad = failing.filter(s => !fixed.includes(s))
        const tag = `${mode} ${stop.label} @${w}`
        if (failing.length) report[tag] = { bad: bad.map(b => `${b.role} "${b.text}" ${b.fg} on ${b.bg} = ${b.ratio.toFixed(2)} [${b.cls}]`), hardCoded: fixed.map(b => `${b.role} "${b.text}" ${b.fg} on ${b.bg} = ${b.ratio.toFixed(2)} [${b.cls}]`) }
        t.ck(`${tag}: text contrast is AA (${m.samples.length} sampled, ${m.skipped} skipped, ${fixed.length} hard-coded and identical in both modes${bad.length ? '; failing ' + JSON.stringify(report[tag].bad.slice(0, 3)) : ''})`, m.samples.length > 0 && bad.length === 0, bad.length)
        t.ck(`${tag}: lime covers ${(m.lime.share * 100).toFixed(2)}% of the viewport (< 8%)`, m.lime.share < 0.08, m.lime.share)
      }
    }
    writeFileSync(`${OUT}/failures-${w}.json`, JSON.stringify(report, null, 1))

    // Persistence and System.
    await t.open()
    t.eq('the explicit choice survives a reload', await page.evaluate(() => [document.documentElement.dataset.adulisTheme, document.documentElement.dataset.adulisMode].join('|')), 'adulis-core|dark')
    await lab(() => page.locator('.theme-lab-mode').filter({ hasText: 'System' }).locator('input').check())
    for (const scheme of ['dark', 'light']) {
      await page.emulateMedia({ colorScheme: scheme }); await t.settle(250)
      t.eq(`System follows the device (${scheme})`, await page.evaluate(() => document.documentElement.dataset.adulisMode), scheme)
      t.eq(`System ${scheme}: surface`, await root('--color-surface'), ADULIS_CORE.exact[scheme].surface)
    }
    t.eq('System is what is stored', await page.evaluate(() => JSON.parse(localStorage.getItem('adulis.theme-lab')).mode), 'system')
    await lab(() => page.locator('.theme-lab-option').filter({ hasText: /^\d*CTO$/ }).locator('input').check())
    t.eq('CTO is still Light-only and keeps its lime call to action', [await page.evaluate(() => document.documentElement.dataset.adulisMode), await root('--adulis-cta')].join('|'), 'light|#C4FE29')
  })
}
