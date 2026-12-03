// PRESENTATION-001 / AUTH-STYLE-02 (FR-048): the shared ordinary-Account sign-in shows the background chosen in Theme Lab (src/theme/auth-background.ts;
// src/index.css `.auth-maritime`): Maritime Wave (default), Ship Icon Retail, Premium Lifestyle. For every background x (Adulis Core Light, Adulis Core Dark,
// CTO) at 320, 360, 390 and 430 px wide and a short 390x520 viewport: the photograph covers the whole screen (cover, centred, no repeat, never stretched),
// the brand navy #193449 is the fallback colour, the content fits without horizontal overflow, the action stays inside the viewport, labels and errors read
// at AA against the colour actually under them (light on the navy for Maritime; dark on the light panel, composited over the navy as the worst case, for
// the two retail pictures), the panel leaves the embedded ship / wordmark band and most of the picture uncovered, and validation errors appear. Then:
// a missing file keeps the navy and readable light text; the Theme Lab setting (signed out) previews all three, marks the selection, persists across a
// reload independently of the palette, and resets; the public browser Buyer stays install-gated. Sign-in behaviour is unchanged (any 6 digits signs in).
// Screenshots go to EVIDENCE_DIR when set. Real-device virtual keyboards are not exercised (the short viewport stands in for a keyboard-shortened screen).
import { suite, BASE } from './harness.mjs'
import { mkdirSync } from 'node:fs'

const OUT = process.env.EVIDENCE_DIR
if (OUT) mkdirSync(OUT, { recursive: true })
const parse = css => { const m = css.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0]; return [m[0], m[1], m[2], m[3] ?? 1] }
const over = (top, under) => [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3])).concat(1)
const luminance = c => { const [r, g, b] = c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const NAVY = [25, 52, 73, 1]
const FALLBACK = 'rgb(25, 52, 73)'
const FILES = { maritime: 'adulis-maritime-wave-background.png', retail: 'adulis-ship-icon-retail.png', lifestyle: 'adulis-premium-lifestyle.png' }
const THEMES = [['adulis-core', 'light'], ['adulis-core', 'dark'], ['cto', 'light']]

async function openSignIn(page, t, { palette = 'baseline', mode = 'light', bg } = {}) {
  await page.goto(BASE); await page.waitForTimeout(200)
  await page.evaluate(([p, m, b]) => { localStorage.setItem('adulis.theme-lab', JSON.stringify({ palette: p, mode: m })); if (b) localStorage.setItem('adulis.auth-background', JSON.stringify({ id: b })); else localStorage.removeItem('adulis.auth-background') }, [palette, mode, bg])
  await page.goto(BASE); await page.waitForTimeout(400)
  await t.section('05 Mobile — Buyer')
  await page.getByRole('button', { name: 'Sign in', exact: true }).first().click(); await page.waitForTimeout(350)
}

// Runs in the page: geometry, computed styles and the colours under the labels.
const measure = () => {
  const el = document.querySelector('[data-auth-screen]'); const cs = getComputedStyle(el); const r = el.getBoundingClientRect()
  const cta = [...el.querySelectorAll('button')].find(b => b.textContent.trim() === 'Continue').getBoundingClientRect()
  const label = [...el.querySelectorAll('label')].find(l => l.textContent.includes('Phone number'))
  const title = el.querySelector(':scope > div:first-child > div')
  const panel = el.querySelector('[data-auth-panel]'); const p = panel.getBoundingClientRect()
  const frame = el.closest('.phone-frame')?.getBoundingClientRect() ?? { left: 0, right: innerWidth }
  return { bg: el.dataset.authBackground, tone: el.dataset.authTone, missing: el.hasAttribute('data-auth-missing'), image: cs.backgroundImage, size: cs.backgroundSize, pos: cs.backgroundPosition, repeat: cs.backgroundRepeat, color: cs.backgroundColor,
    overflowX: el.scrollWidth > el.clientWidth + 1, rect: { l: r.left, r: r.right, t: r.top, b: r.bottom, h: r.height, w: r.width }, cta: { t: cta.top, b: cta.bottom, l: cta.left, r: cta.right },
    label: label && getComputedStyle(label).color, title: getComputedStyle(title).color, panelBg: getComputedStyle(panel).backgroundColor, panel: { t: p.top, b: p.bottom, l: p.left, r: p.right, h: p.height, w: p.width },
    frame: { l: frame.left, r: frame.right }, docOverflow: document.documentElement.scrollWidth > innerWidth + 1,
    statusText: getComputedStyle(el.closest('.phone-frame')?.querySelector(':scope > div:first-child span') ?? document.body).color, srName: el.textContent.includes('Adulis') }
}
/** The colour a label actually sits on: Maritime's navy (the picture's darkest tone, also the fallback), or the light panel composited over that navy. */
const ground = m => (m.tone === 'light' ? over(parse(m.panelBg), NAVY) : NAVY)

for (const viewport of [{ width: 320, height: 640 }, { width: 360, height: 740 }, { width: 390, height: 844 }, { width: 430, height: 932 }, { width: 390, height: 520 }]) {
  await suite('auth-background', viewport, async (page, t) => {
    const vp = `${viewport.width}x${viewport.height}`
    let first = true
    for (const bg of Object.keys(FILES)) for (const [palette, mode] of THEMES) {
      const tag = `${bg} · ${palette} ${mode}`
      await openSignIn(page, t, { palette, mode, bg })
      t.eq(`${tag}: phone step uses the shared sign-in surface`, await page.locator('[data-auth-screen]').count(), 1)
      const m = await page.evaluate(measure)
      t.eq(`${tag}: the chosen background is applied`, m.bg, bg)
      t.ck(`${tag}: background is the supplied ${FILES[bg]}`, m.image.includes(FILES[bg]), m.image.slice(-90))
      t.ck(`${tag}: image is cover-sized (never stretched), centred and not tiled`, /cover$/.test(m.size) && /50% 50%$/.test(m.pos) && /no-repeat$/.test(m.repeat), { size: m.size, pos: m.pos, repeat: m.repeat })
      t.eq(`${tag}: brand navy #193449 fallback colour`, m.color, FALLBACK)
      t.ck(`${tag}: the screen fills its phone width`, Math.abs(m.rect.l - m.frame.l) <= 1 && Math.abs(m.rect.r - m.frame.r) <= 1, { rect: m.rect, frame: m.frame })
      t.ck(`${tag}: no horizontal overflow`, !m.overflowX && !m.docOverflow)
      t.ck(`${tag}: the primary action is inside the visible screen`, m.cta.t >= 0 && m.cta.b <= m.rect.b + 1 && m.cta.b <= viewport.height + 1 && m.cta.l >= m.rect.l && m.cta.r <= m.rect.r, { cta: m.cta, rect: m.rect })
      const g = ground(m)
      t.ck(`${tag}: label reads at AA on what is under it (${contrast(parse(m.label), g).toFixed(2)})`, contrast(over(parse(m.label), g), g) >= 4.5, { label: m.label, ground: g })
      t.ck(`${tag}: the Adulis name is available to assistive technology`, m.srName)
      if (m.tone === 'light') {
        t.ck(`${tag}: top bar title is navy on the light wall`, m.title === FALLBACK, m.title)
        t.ck(`${tag}: status bar text is navy on the light wall`, m.statusText === FALLBACK, m.statusText)
        t.ck(`${tag}: the panel covers less than half of the screen (${((m.panel.w * m.panel.h) / (m.rect.w * m.rect.h) * 100).toFixed(0)}%)`, (m.panel.w * m.panel.h) / (m.rect.w * m.rect.h) < 0.5, m.panel)
        if (viewport.height >= 640) t.ck(`${tag}: the panel starts below the embedded ship / wordmark band (top at ${((m.panel.t - m.rect.t) / m.rect.h * 100).toFixed(0)}% of the screen)`, m.panel.t - m.rect.t >= 0.3 * m.rect.h, { panel: m.panel, rect: m.rect })
      } else t.ck(`${tag}: light text on the navy (title)`, contrast(parse(m.title), NAVY) >= 4.5, m.title)
      // Validation error: stays on the surface, readable, form still usable.
      await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForTimeout(150)
      const err = page.locator('[data-auth-screen] [role="alert"]')
      t.eq(`${tag}: validation error shown`, await err.count(), 1)
      const errColor = parse(await err.evaluate(e => getComputedStyle(e).color))
      t.ck(`${tag}: error text reads at AA on what is under it (${contrast(over(errColor, g), g).toFixed(2)})`, contrast(over(errColor, g), g) >= 4.5)
      t.ck(`${tag}: error does not push the action out of view`, await page.getByRole('button', { name: 'Continue' }).evaluate(b => b.getBoundingClientRect().bottom <= innerHeight + 1))
      if (OUT) await page.screenshot({ path: `${OUT}/signin-${bg}-${palette}-${mode}-${vp}.png` })
      if (first) {
        // Behaviour unchanged: a full number then any 6 digits signs in (once per viewport).
        first = false
        await page.getByPlaceholder('9 XX XX XX XX').fill('911223344'); await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForTimeout(200)
        t.eq(`${tag}: code step uses the same surface`, await page.locator('[data-auth-screen]').count(), 1)
        await page.getByRole('button', { name: 'Sign in', exact: true }).last().click(); await page.waitForTimeout(150)
        t.eq(`${tag}: too few digits: error, still on sign-in`, await page.locator('[data-auth-screen]').count(), 1)
        await page.getByPlaceholder('000000').fill('123456'); await page.getByRole('button', { name: 'Sign in', exact: true }).last().click(); await page.waitForTimeout(400)
        t.eq(`${tag}: after sign-in the surface is gone (Buyer is signed in)`, await page.locator('[data-auth-screen]').count(), 0)
      }
    }
  })
}

await suite('auth-background-fallback', { width: 390, height: 844 }, async (page, t) => {
  await page.route('**/assets/branding/auth/**', r => r.abort())
  for (const bg of Object.keys(FILES)) {
    await openSignIn(page, t, { palette: 'adulis-core', mode: 'light', bg })
    await page.waitForTimeout(300)
    const m = await page.evaluate(measure)
    t.eq(`${bg} missing: navy fallback colour shows`, m.color, FALLBACK)
    t.ck(`${bg} missing: the screen is marked as missing its picture`, m.missing, m)
    t.ck(`${bg} missing: the title stays light on the navy (${contrast(parse(m.title), NAVY).toFixed(2)})`, contrast(parse(m.title), NAVY) >= 4.5, m.title)
    t.ck(`${bg} missing: status bar text stays light`, contrast(parse(m.statusText), NAVY) >= 4.5, m.statusText)
    t.ck(`${bg} missing: labels still read at AA`, contrast(over(parse(m.label), ground(m)), ground(m)) >= 4.5)
    await page.getByPlaceholder('9 XX XX XX XX').fill('911223344')
    t.ck(`${bg} missing: form still works without the asset`, await page.getByRole('button', { name: 'Continue' }).isEnabled())
    if (process.env.EVIDENCE_DIR) await page.screenshot({ path: `${process.env.EVIDENCE_DIR}/signin-${bg}-missing-file-390x844.png` })
  }
})

await suite('auth-background-setting', { width: 1440, height: 900 }, async (page, t) => {
  await openSignIn(page, t, { palette: 'adulis-core', mode: 'light' })
  t.eq('default: Maritime Wave', await page.locator('[data-auth-screen]').getAttribute('data-auth-background'), 'maritime')
  await page.locator('.theme-lab-trigger').click(); await t.settle(200)
  const setting = page.locator('[data-auth-background-setting]')
  t.eq('Theme Lab has a Sign-in background setting while signed out', await setting.count(), 1)
  t.eq('three choices', await setting.locator('input[type="radio"]').count(), 3)
  t.eq('choice names', (await setting.locator('.theme-lab-auth-option').allInnerTexts()).map(s => s.split('\n')[0].trim()).join('|'), 'Maritime Wave|Ship Icon Retail|Premium Lifestyle')
  const thumbs = await setting.locator('.theme-lab-auth-thumb').evaluateAll(els => els.map(e => { const c = getComputedStyle(e); const r = e.getBoundingClientRect(); return { img: c.backgroundImage, size: c.backgroundSize, ratio: r.width / r.height } }))
  t.ck('each choice has a preview thumbnail of its own file, cover-sized at the picture ratio', thumbs.every((th, i) => th.img.includes(Object.values(FILES)[i]) && th.size === 'cover' && Math.abs(th.ratio - 941 / 1672) < 0.02), thumbs)
  t.eq('Maritime is marked selected', await setting.locator('[data-selected]').getAttribute('data-auth-choice'), 'maritime')
  t.ck('reset is disabled on the default', await setting.getByRole('button', { name: 'Reset to Maritime Wave' }).isDisabled())
  if (process.env.EVIDENCE_DIR) { await setting.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${process.env.EVIDENCE_DIR}/theme-lab-signin-setting-1440.png` }) }
  await setting.getByLabel('Ship Icon Retail').check(); await t.settle(300)
  t.eq('the open sign-in screen follows at once (no reload)', await page.locator('[data-auth-screen]').getAttribute('data-auth-background'), 'retail')
  t.eq('selected indicator moved', await setting.locator('[data-selected]').getAttribute('data-auth-choice'), 'retail')
  t.ck('"✓ Selected" text marks the choice (not colour only)', (await setting.locator('[data-selected]').innerText()).includes('Selected'))
  t.eq('stored on its own key', await page.evaluate(() => localStorage.getItem('adulis.auth-background')), '{"id":"retail"}')
  t.eq('the palette choice is untouched', await page.evaluate(() => JSON.parse(localStorage.getItem('adulis.theme-lab')).palette), 'adulis-core')
  await page.locator('.theme-lab-option').filter({ hasText: /^\d*CTO$/ }).locator('input').check(); await t.settle(200)
  t.eq('changing the palette keeps the background', await page.evaluate(() => localStorage.getItem('adulis.auth-background')), '{"id":"retail"}')
  await page.keyboard.press('Escape')
  await page.goto(BASE); await page.waitForTimeout(400); await t.section('05 Mobile — Buyer')
  await page.getByRole('button', { name: 'Sign in', exact: true }).first().click(); await page.waitForTimeout(300)
  t.eq('the choice survives a reload', await page.locator('[data-auth-screen]').getAttribute('data-auth-background'), 'retail')
  t.eq('and the palette too', await page.evaluate(() => document.documentElement.dataset.adulisTheme), 'cto')
  await page.locator('.theme-lab-trigger').click(); await t.settle(200)
  await page.locator('[data-auth-background-setting]').getByRole('button', { name: 'Reset to Maritime Wave' }).click(); await t.settle(200)
  t.eq('reset returns to Maritime Wave', await page.locator('[data-auth-screen]').getAttribute('data-auth-background'), 'maritime')
  t.eq('reset is stored', await page.evaluate(() => localStorage.getItem('adulis.auth-background')), '{"id":"maritime"}')
  await page.keyboard.press('Escape')
  await page.evaluate(() => localStorage.setItem('adulis.auth-background', '{not json'))
  await page.goto(BASE); await page.waitForTimeout(400); await t.section('05 Mobile — Buyer')
  await page.getByRole('button', { name: 'Sign in', exact: true }).first().click(); await page.waitForTimeout(300)
  t.eq('an unreadable stored value falls back to Maritime Wave', await page.locator('[data-auth-screen]').getAttribute('data-auth-background'), 'maritime')
  await page.evaluate(() => localStorage.setItem('adulis.auth-background', JSON.stringify({ id: 'retail' })))
  for (const section of ['08 Seller Console', '09 Operator Console', '03 Company Website']) {
    await t.section(section)
    t.eq(`${section}: no shared sign-in surface (unchanged by the setting)`, await page.locator('[data-auth-screen]').count(), 0)
  }
})

await suite('auth-background-public', { width: 390, height: 844 }, async (page, t) => {
  await page.goto(`${BASE}${BASE.includes('?') ? '&' : '?'}surface=web&view=home`); await page.waitForTimeout(500)
  t.eq('public browser Buyer has no sign-in surface', await page.locator('[data-auth-screen]').count(), 0)
  const invite = page.getByRole('button', { name: /Install Adulis to save/ })
  if (await invite.count()) { await invite.first().click(); await page.waitForTimeout(250) }
  t.eq('still install-gated after tapping the account action', await page.locator('[data-auth-screen]').count(), 0)
  t.ck('no phone number input is exposed', (await page.getByPlaceholder('9 XX XX XX XX').count()) === 0)
})
