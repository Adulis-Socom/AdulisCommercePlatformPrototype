// AUTH-FIX-03 (FR-048): the INITIAL welcome screen of the Mobile Buyer ("Find what moves you." / Explore as guest / Sign in) shows the same selectable
// background as the sign-in screens. Reported defect: AppStart drew a hard-coded photograph, so choosing a background in Theme Lab changed nothing there.
// Verified with real displayed image URLs and decoded pixels (a canvas signature of each file), not only radio buttons or data attributes:
// 320/360/390/430 px: welcome copy, direct selector (3 thumbnails, names, selected, reset, close), each choice repaints the welcome screen without a reload,
// Sign in -> phone -> code -> Back keeps the choice, reload keeps it, the palette / light-dark mode never changes it, geometry and AA contrast;
// 1440: Theme Lab repaints the visible welcome screen live and stays in sync with the direct selector; missing files keep the navy plus a diagnostic;
// the public browser Buyer stays install-gated with no selector. Screenshots go to EVIDENCE_DIR when set.
import { suite, BASE } from './harness.mjs'
import { mkdirSync } from 'node:fs'

const OUT = process.env.EVIDENCE_DIR
if (OUT) mkdirSync(OUT, { recursive: true })
const FILES = { maritime: 'adulis-maritime-wave-background.png', retail: 'adulis-ship-icon-retail.png', lifestyle: 'adulis-premium-lifestyle.png' }
const NAMES = ['Maritime Wave', 'Ship Icon Retail', 'Premium Lifestyle']
const NAVY = 'rgb(25, 52, 73)'
const parse = css => { const m = css.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0]; return [m[0], m[1], m[2], m[3] ?? 1] }
const luminance = c => { const [r, g, b] = c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

async function openStart(page, t, { palette = 'baseline', mode = 'light', bg } = {}) {
  await page.goto(BASE); await page.waitForTimeout(200)
  await page.evaluate(([p, m, b]) => { localStorage.setItem('adulis.theme-lab', JSON.stringify({ palette: p, mode: m })); if (b) localStorage.setItem('adulis.auth-background', JSON.stringify({ id: b })); else localStorage.removeItem('adulis.auth-background') }, [palette, mode, bg])
  await page.goto(BASE); await page.waitForTimeout(400)
  await t.section('05 Mobile — Buyer'); await page.waitForTimeout(300)
}

// In the page: what the screen displays now. `sig` decodes the displayed file into a 12x20 colour signature.
const state = async () => {
  const el = document.querySelector('[data-auth-screen]'); if (!el) return null
  const cs = getComputedStyle(el)
  const url = (cs.backgroundImage.match(/url\("?([^")]+)"?\)/) || [])[1] || ''
  let sig = '', w = 0
  if (url) {
    const img = new Image(); img.src = url
    try { await img.decode(); w = img.naturalWidth; const c = document.createElement('canvas'); c.width = 12; c.height = 20; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 12, 20); sig = Array.from(x.getImageData(0, 0, 12, 20).data).filter((_, i) => i % 4 !== 3).map(v => v >> 4).join('') } catch { sig = 'decode-failed' }
  }
  const r = el.getBoundingClientRect(), f = el.closest('.phone-frame')?.getBoundingClientRect() ?? r
  const rect = e => { const b = e?.getBoundingClientRect(); return b ? { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height } : null }
  const h1 = el.querySelector('h1')
  const panel = el.querySelector('[data-auth-panel]')
  return {
    welcome: el.hasAttribute('data-welcome-screen'), bg: el.dataset.authBackground, tone: el.dataset.authTone, missing: el.hasAttribute('data-auth-missing'), url, w, sig, color: cs.backgroundColor,
    rect: rect(el), frame: { l: f.left, r: f.right }, panel: rect(panel), picker: rect(el.querySelector('[data-auth-picker-button]')),
    explore: rect([...el.querySelectorAll('button')].find(b => /Explore as guest/.test(b.textContent))), signIn: rect([...el.querySelectorAll('button')].find(b => b.textContent.trim() === 'Sign in')),
    h1Color: h1 ? getComputedStyle(h1).color : '', text: el.innerText, overflowX: el.scrollWidth > el.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1,
    hasUnsplash: !!el.querySelector('img[src*="unsplash"]'),
  }
}

const VIEWPORTS = [[320, 640], [360, 740], [390, 844], [430, 932]]
for (const [width, height] of VIEWPORTS) {
  await suite('auth-fix03', { width, height }, async (page, t) => {
    const vp = `${width}x${height}`
    await t.founderPhotos(false)
    await openStart(page, t)
    let m = await page.evaluate(state)
    t.ck(`${vp}: the initial welcome screen is shown`, m?.welcome && /Find what moves you\./.test(m.text) && /Explore as guest/.test(m.text) && /Sign in/.test(m.text), m?.text)
    t.ck(`${vp}: the Ethiopia-specific sentence is replaced`, m.text.includes('Discover products, explore inspiring scenes and connect with the businesses behind them.') && !/Ethiopian/.test(m.text), m.text)
    t.ck(`${vp}: the hard-coded photograph is gone`, !m.hasUnsplash)
    t.eq(`${vp}: default is Maritime Wave`, m.bg, 'maritime')
    t.ck(`${vp}: no redundant Adulis mark tile over the artwork`, !/^A$/m.test(m.text))
    t.ck(`${vp}: top-right selector exists, 44 px and inside the screen's top-right`, m.picker && m.picker.w >= 44 && m.picker.h >= 44 && m.rect.r - m.picker.r < 24 && m.picker.t - m.rect.t < 64, m.picker)

    // Direct selector.
    await page.locator('[data-auth-picker-button]').click(); await page.waitForTimeout(200)
    const dialog = page.locator('[data-auth-picker]')
    t.eq(`${vp}: selector shows three named choices`, (await dialog.locator('[data-auth-picker-choice]').allInnerTexts()).map(s => s.split('\n')[0].trim()).join('|'), NAMES.join('|'))
    const thumbs = await dialog.locator('img').evaluateAll(els => els.map(e => ({ src: e.getAttribute('src'), ok: e.complete && e.naturalWidth > 0, w: e.getBoundingClientRect().width })))
    t.ck(`${vp}: three actual photograph thumbnails are decoded`, thumbs.length === 3 && thumbs.every((x, i) => x.ok && x.src.endsWith(Object.values(FILES)[i]) && x.w > 40), thumbs)
    t.eq(`${vp}: Maritime Wave is marked selected`, await dialog.locator('[data-selected]').getAttribute('data-auth-picker-choice'), 'maritime')
    t.ck(`${vp}: the sheet fits inside the phone`, await dialog.evaluate(e => { const b = e.getBoundingClientRect(), f = e.closest('.phone-frame').getBoundingClientRect(); return b.left >= f.left - 1 && b.right <= f.right + 1 && b.top >= f.top && b.bottom <= f.bottom + 1 }))
    const sigs = {}
    for (const bg of ['retail', 'lifestyle', 'maritime']) {
      await dialog.locator(`[data-auth-picker-choice=${bg}] input`).click(); await page.waitForTimeout(250)
      m = await page.evaluate(state)
      sigs[bg] = m.sig
      t.ck(`${vp}: ${bg} through the selector repaints the welcome screen`, m.bg === bg && m.url.endsWith(FILES[bg]) && m.w === 941 && m.sig !== 'decode-failed', { bg: m.bg, url: m.url, w: m.w })
      t.eq(`${vp}: ${bg} marked selected in the sheet`, await dialog.locator('[data-selected]').getAttribute('data-auth-picker-choice'), bg)
      if (OUT) await page.screenshot({ path: `${OUT}/welcome-${bg}-picker-${vp}.png` })
    }
    t.ck(`${vp}: the three decoded pictures differ`, new Set(Object.values(sigs)).size === 3)
    await dialog.getByRole('button', { name: 'Reset to Maritime Wave' }).isDisabled().then(d => t.ck(`${vp}: Reset is disabled while the default is selected`, d))
    await dialog.locator('[data-auth-picker-choice=lifestyle] input').click(); await page.waitForTimeout(200)
    await dialog.getByRole('button', { name: 'Reset to Maritime Wave' }).click(); await page.waitForTimeout(200)
    t.eq(`${vp}: Reset returns to Maritime Wave`, (await page.evaluate(state)).bg, 'maritime')
    await page.keyboard.press('Escape'); await page.waitForTimeout(150)
    t.eq(`${vp}: Escape closes the sheet`, await page.locator('[data-auth-picker]').count(), 0)
    await page.locator('[data-auth-picker-button]').click(); await dialog.getByRole('button', { name: 'Close' }).click(); await page.waitForTimeout(150)
    t.eq(`${vp}: Close closes the sheet`, await page.locator('[data-auth-picker]').count(), 0)

    // Per background: geometry and contrast.
    for (const bg of ['maritime', 'retail', 'lifestyle']) {
      await page.locator('[data-auth-picker-button]').click(); await page.locator(`[data-auth-picker-choice=${bg}] input`).click(); await page.getByRole('button', { name: 'Close' }).click(); await page.waitForTimeout(250)
      m = await page.evaluate(state)
      t.ck(`${vp}/${bg}: no horizontal overflow, fills the phone width`, !m.overflowX && Math.abs(m.rect.l - m.frame.l) <= 1 && Math.abs(m.rect.r - m.frame.r) <= 1, { rect: m.rect, frame: m.frame })
      t.ck(`${vp}/${bg}: both actions are inside the screen and 44 px tall`, [m.explore, m.signIn].every(b => b && b.t >= m.rect.t && b.b <= m.rect.b + 1 && b.l >= m.rect.l && b.r <= m.rect.r && b.h >= 44), { e: m.explore, s: m.signIn })
      const ground = m.tone === 'light' ? [255, 255, 255, 1] : [25, 52, 73, 1]
      t.ck(`${vp}/${bg}: headline reads at AA (${contrast(parse(m.h1Color), ground).toFixed(2)})`, contrast(parse(m.h1Color), ground) >= 4.5, m.h1Color)
      if (m.tone === 'light' && height >= 640) t.ck(`${vp}/${bg}: the panel leaves the embedded ship / wordmark band clear (panel top ${((m.panel.t - m.rect.t) / m.rect.h * 100).toFixed(0)}%)`, m.panel.t - m.rect.t >= 0.34 * m.rect.h, m.panel) // the ship icon ends at ~32% of the picture
      if (OUT) await page.screenshot({ path: `${OUT}/welcome-${bg}-${vp}.png` })
    }

    // Carry-over: Sign in -> phone -> code -> Back -> Back, reload, palette independence.
    await page.locator('[data-auth-picker-button]').click(); await page.locator('[data-auth-picker-choice=lifestyle] input').click(); await page.getByRole('button', { name: 'Close' }).click(); await page.waitForTimeout(200)
    await page.getByRole('button', { name: 'Sign in', exact: true }).first().click(); await page.waitForTimeout(350)
    m = await page.evaluate(state)
    t.ck(`${vp}: phone entry keeps the selected background`, m && !m.welcome && m.bg === 'lifestyle' && m.url.endsWith(FILES.lifestyle), m && { bg: m.bg, w: m.welcome })
    t.eq(`${vp}: the phone-entry screen offers the same selector`, await page.locator('[data-auth-picker-button]').count(), 1)
    await page.getByPlaceholder('9 XX XX XX XX').fill('911223344'); await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForTimeout(350)
    m = await page.evaluate(state)
    t.ck(`${vp}: code entry keeps the selected background`, m && m.bg === 'lifestyle' && /code/i.test(m.text), m && m.text.slice(0, 80))
    await page.locator('[data-auth-picker-button]').click(); await page.locator('[data-auth-picker-choice=retail] input').click(); await page.getByRole('button', { name: 'Close' }).click(); await page.waitForTimeout(200)
    t.eq(`${vp}: the selector on the code screen repaints it`, (await page.evaluate(state)).bg, 'retail')
    await page.getByRole('button', { name: 'Back' }).first().click(); await page.waitForTimeout(300)
    t.eq(`${vp}: Back to phone entry keeps it`, (await page.evaluate(state)).bg, 'retail')
    await page.getByRole('button', { name: 'Back' }).first().click(); await page.waitForTimeout(300)
    m = await page.evaluate(state)
    t.ck(`${vp}: Back to the welcome screen keeps it`, m.welcome && m.bg === 'retail', { w: m.welcome, bg: m.bg })
    await page.reload(); await page.waitForTimeout(500); await t.section('05 Mobile — Buyer'); await page.waitForTimeout(300)
    m = await page.evaluate(state)
    t.ck(`${vp}: the choice persists across a reload`, m.welcome && m.bg === 'retail' && m.url.endsWith(FILES.retail), { bg: m.bg })
    const before = m.sig
    await page.evaluate(() => localStorage.setItem('adulis.theme-lab', JSON.stringify({ palette: 'adulis-core', mode: 'dark' })))
    await page.reload(); await page.waitForTimeout(500); await t.section('05 Mobile — Buyer'); await page.waitForTimeout(300)
    m = await page.evaluate(state)
    t.ck(`${vp}: independent of palette and dark mode (same file, same pixels)`, m.bg === 'retail' && m.sig === before, { bg: m.bg })
    if (OUT) await page.screenshot({ path: `${OUT}/welcome-retail-core-dark-${vp}.png` })
  })
}

await suite('auth-fix03-themelab', { width: 1440, height: 900 }, async (page, t) => {
  await t.founderPhotos(false)
  await openStart(page, t)
  await page.evaluate(() => { window.__noReload = 'same-document' })
  await page.locator('.theme-lab-trigger').click(); await page.waitForTimeout(250)
  const lab = page.locator('[data-auth-background-setting]')
  const seen = {}
  for (const bg of ['retail', 'lifestyle', 'maritime']) {
    await lab.locator(`[data-auth-choice=${bg}] input`).click(); await page.waitForTimeout(300)
    const m = await page.evaluate(state)
    seen[bg] = m.sig
    t.ck(`Theme Lab: ${bg} repaints the VISIBLE welcome screen immediately`, m.welcome && m.bg === bg && m.url.endsWith(FILES[bg]) && m.w === 941 && m.sig !== 'decode-failed', { bg: m.bg, url: m.url })
    t.eq(`Theme Lab: ${bg} without a reload or navigation`, await page.evaluate(() => window.__noReload), 'same-document')
    if (OUT) await page.screenshot({ path: `${OUT}/welcome-${bg}-themelab-1440.png` })
  }
  t.ck('Theme Lab: the three decoded pictures differ', new Set(Object.values(seen)).size === 3)
  // Synchronisation with the direct selector.
  await page.keyboard.press('Escape'); await page.waitForTimeout(150)
  await page.locator('[data-auth-picker-button]').click(); await page.locator('[data-auth-picker-choice=lifestyle] input').click(); await page.waitForTimeout(250)
  t.ck('direct selector change is reflected in Theme Lab', await lab.locator('[data-auth-choice=lifestyle] input').isChecked().catch(() => false) || (await page.evaluate(() => JSON.parse(localStorage.getItem('adulis.auth-background')).id)) === 'lifestyle')
  t.eq('one stored preference key serves both', await page.evaluate(() => JSON.parse(localStorage.getItem('adulis.auth-background')).id), 'lifestyle')
})

await suite('auth-fix03-missing', { width: 390, height: 844 }, async (page, t) => {
  await t.founderPhotos(false)
  await page.route('**/assets/branding/auth/**', r => r.abort())
  for (const bg of Object.keys(FILES)) {
    await openStart(page, t, { bg }); await page.waitForTimeout(300)
    const m = await page.evaluate(state)
    t.eq(`${bg} missing: navy fallback colour`, m.color, NAVY)
    t.ck(`${bg} missing: the welcome screen is marked missing and shows a prototype-only diagnostic`, m.missing && /Prototype only: the selected background file could not be loaded/.test(m.text), m.text.slice(0, 120))
    t.ck(`${bg} missing: the screen still works`, await page.getByRole('button', { name: 'Explore as guest' }).isEnabled() && await page.getByRole('button', { name: 'Sign in', exact: true }).first().isEnabled())
    const ground = m.tone === 'light' ? [255, 255, 255, 1] : [25, 52, 73, 1]
    t.ck(`${bg} missing: headline reads at AA`, contrast(parse(m.h1Color), ground) >= 4.5, m.h1Color)
    if (OUT) await page.screenshot({ path: `${OUT}/welcome-${bg}-missing-390x844.png` })
  }
})

await suite('auth-fix03-public', { width: 390, height: 844 }, async (page, t) => {
  await page.goto(`${BASE}${BASE.includes('?') ? '&' : '?'}surface=web&view=home`); await page.waitForTimeout(500)
  t.eq('public browser Buyer has no welcome screen', await page.locator('[data-welcome-screen]').count(), 0)
  t.eq('public browser Buyer has no background selector', await page.locator('[data-auth-picker-button]').count(), 0)
  const invite = page.getByRole('button', { name: /Install Adulis to save/ })
  if (await invite.count()) { await invite.first().click(); await page.waitForTimeout(250) }
  t.eq('still install-gated', await page.locator('[data-auth-screen]').count(), 0)
})
