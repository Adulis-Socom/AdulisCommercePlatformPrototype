// PRESENTATION-001: the shared ordinary-Account sign-in shows the founder-supplied Adulis Maritime Wave background (src/index.css `.auth-maritime`).
// Geometry and computed styles at 320, 360, 390 and 430 px wide (and a short 390x520 viewport): the photograph covers the whole screen (cover, centred,
// no repeat), the content fits without horizontal overflow, the primary action stays inside the viewport, labels are light on the dark blue, validation
// errors appear, the code step uses the same surface, the dark-blue fallback holds when the file is missing, and the public browser Buyer stays
// install-gated (no sign-in surface). Sign-in behaviour itself is unchanged (any 6 digits signs in).
import { suite, BASE } from './harness.mjs'

const luminance = css => {
  const m = css.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0]
  const [r, g, b] = m.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const FALLBACK = 'rgb(30, 55, 82)'

async function openSignIn(page, t) {
  await page.goto(BASE); await page.waitForTimeout(400)
  await t.section('05 Mobile — Buyer')
  await page.getByRole('button', { name: 'Sign in', exact: true }).first().click(); await page.waitForTimeout(300)
}

for (const viewport of [{ width: 320, height: 640 }, { width: 360, height: 740 }, { width: 390, height: 844 }, { width: 430, height: 932 }, { width: 390, height: 520 }]) {
  await suite('auth-background', viewport, async (page, t) => {
    await openSignIn(page, t)
    const screen = page.locator('[data-auth-screen]')
    t.eq('phone step uses the shared sign-in surface', await screen.count(), 1)
    const m = await page.evaluate(() => {
      const el = document.querySelector('[data-auth-screen]'); const cs = getComputedStyle(el); const r = el.getBoundingClientRect()
      const cta = [...el.querySelectorAll('button')].find(b => b.textContent.trim() === 'Continue').getBoundingClientRect()
      const label = [...el.querySelectorAll('label')].find(l => l.textContent.includes('Phone number'))
      const frame = el.closest('.phone-frame')?.getBoundingClientRect() ?? { left: 0, right: innerWidth }
      return { image: cs.backgroundImage, size: cs.backgroundSize, pos: cs.backgroundPosition, repeat: cs.backgroundRepeat, color: cs.backgroundColor,
        overflowX: el.scrollWidth > el.clientWidth + 1, rect: { l: r.left, r: r.right, t: r.top, b: r.bottom }, cta: { t: cta.top, b: cta.bottom, l: cta.left, r: cta.right },
        label: label && getComputedStyle(label).color, frame: { l: frame.left, r: frame.right }, vh: innerHeight, docOverflow: document.documentElement.scrollWidth > innerWidth + 1 }
    })
    t.ck('background is the supplied maritime image', /adulis-maritime-wave-background\.png/.test(m.image), m.image.slice(-90))
    t.ck('image is cover-sized (not stretched), centred and not tiled', /cover$/.test(m.size) && /50% 50%$/.test(m.pos) && /no-repeat$/.test(m.repeat), { size: m.size, pos: m.pos, repeat: m.repeat })
    t.eq('dark maritime-blue fallback colour', m.color, FALLBACK)
    t.ck('the screen fills its phone width (no white gap at the sides)', Math.abs(m.rect.l - m.frame.l) <= 1 && Math.abs(m.rect.r - m.frame.r) <= 1, { rect: m.rect, frame: m.frame })
    t.ck('no horizontal overflow', !m.overflowX && !m.docOverflow, m)
    t.ck('the primary action is inside the visible screen', m.cta.t >= 0 && m.cta.b <= m.rect.b + 1 && m.cta.l >= m.rect.l && m.cta.r <= m.rect.r, { cta: m.cta, rect: m.rect })
    t.ck('labels are light on the dark blue (contrast >= 4.5)', contrast(m.label, FALLBACK) >= 4.5, { label: m.label, ratio: contrast(m.label, FALLBACK) })

    // Validation error: stays on the surface, light error text, form still usable.
    await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForTimeout(150)
    const err = page.locator('[data-auth-screen] [role="alert"]')
    t.eq('validation error shown', await err.count(), 1)
    t.ck('error text readable on the dark blue', contrast(await err.evaluate(e => getComputedStyle(e).color), FALLBACK) >= 4.5)
    t.ck('error does not push the action out of view', await page.getByRole('button', { name: 'Continue' }).evaluate(b => b.getBoundingClientRect().bottom <= innerHeight + 1))

    // Behaviour unchanged: a full number then any 6 digits signs in.
    await page.getByPlaceholder('9 XX XX XX XX').fill('911223344'); await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForTimeout(200)
    t.eq('code step uses the same surface', await screen.count(), 1)
    await page.getByRole('button', { name: 'Sign in', exact: true }).last().click(); await page.waitForTimeout(150)
    t.eq('too few digits: error, still on sign-in', await screen.count(), 1)
    await page.getByPlaceholder('000000').fill('123456'); await page.getByRole('button', { name: 'Sign in', exact: true }).last().click(); await page.waitForTimeout(400)
    t.eq('after sign-in the surface is gone (Buyer is signed in)', await screen.count(), 0)
  })
}

await suite('auth-background-fallback', { width: 390, height: 844 }, async (page, t) => {
  await page.route('**/adulis-maritime-wave-background.png', r => r.abort())
  await openSignIn(page, t)
  t.eq('missing image: fallback colour shows', await page.locator('[data-auth-screen]').evaluate(e => getComputedStyle(e).backgroundColor), FALLBACK)
  await page.getByPlaceholder('9 XX XX XX XX').fill('911223344')
  t.ck('form still works without the asset', await page.getByRole('button', { name: 'Continue' }).isEnabled())
})

await suite('auth-background-public', { width: 390, height: 844 }, async (page, t) => {
  await page.goto(`${BASE}${BASE.includes('?') ? '&' : '?'}surface=web&view=home`); await page.waitForTimeout(500)
  t.eq('public browser Buyer has no sign-in surface', await page.locator('[data-auth-screen]').count(), 0)
  const invite = page.getByRole('button', { name: /Install Adulis to save/ })
  if (await invite.count()) { await invite.first().click(); await page.waitForTimeout(250) }
  t.eq('still install-gated after tapping the account action', await page.locator('[data-auth-screen]').count(), 0)
  t.ck('no phone number input is exposed', (await page.getByPlaceholder('9 XX XX XX XX').count()) === 0)
})
