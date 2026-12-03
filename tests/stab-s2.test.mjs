// PROTO-STABILIZATION-001 Batch S2 (STAB-003 / IR-085, UX-FEEDBACK-01 / FR-035) through the REAL app on the marketplace dataset.
// Measured, not just present: the founder's case (Seller Console Product "Save draft" after scrolling far down: no scroll jump, the toast is visible
// bottom-right of the workspace and gone after ~3 s, timed in the page), hover pause, de-duplication, max 3 stacked with a queue, a Companion stock
// update toast INSIDE the phone above the bottom navigation (320/390 px phones fill the viewport), the public Buyer column, reduced motion, a dark
// theme, quota exceeded (setItem stubbed to throw) -> sticky "in memory only" + persistent "Not saved" note with Export -> recovery, and a reload over
// corrupt workspace JSON, a stale simulation log and a v1 Creator log holding a retired CRT action (quarantined / skipped / migrated, nothing wiped).
import { suite, DATASET } from './harness.mjs'
import { comp, WS_KEY } from './comp-helpers.mjs'
import { SIM_KEY } from './sim-helpers.mjs'

const EV = process.env.EVIDENCE_DIR
const CREATOR_V1 = 'adulis.creator.v1:marketplace|creator', CREATOR_V2 = 'adulis.creator.v2:marketplace|creator'

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 640 }]) {
  await suite('stab-s2', viewport, async (page, t) => {
    const phone = viewport.width <= 640
    const c = comp(page, t, viewport)
    const settle = ms => t.settle(ms ?? 350)
    const shot = async name => { if (EV) await page.screenshot({ path: `${EV}/${name}-${viewport.width}x${viewport.height}.png` }) }
    const box = sel => page.evaluate(s => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && { l: r.left, t: r.top, r: r.right, b: r.bottom } }, sel)
    const toasts = () => page.evaluate(() => [...document.querySelectorAll('[data-toast]')].map(e => ({ kind: e.getAttribute('data-toast'), id: e.getAttribute('data-toast-id'), text: e.textContent, leaving: e.hasAttribute('data-leaving') })))
    // Records when each toast node is added to / removed from the DOM (performance.now, in the page).
    const watch = () => page.evaluate(() => {
      window.__toastLife = {}
      new MutationObserver(list => { for (const m of list) {
        for (const n of m.addedNodes) if (n.nodeType === 1 && n.matches?.('[data-toast]')) (window.__toastLife[n.getAttribute('data-toast-id')] ??= {}).shown = performance.now()
        for (const n of m.removedNodes) if (n.nodeType === 1 && n.matches?.('[data-toast]')) (window.__toastLife[n.getAttribute('data-toast-id')] ??= {}).gone = performance.now()
      } }).observe(document.body, { childList: true, subtree: true })
    })
    const life = id => page.evaluate(i => window.__toastLife?.[i], id)
    const waitGone = async id => { for (let i = 0; i < 120; i++) { const l = await life(id); if (l?.gone) return l.gone - l.shown; await page.waitForTimeout(100) } return null }
    const toConsoleProducts = async () => {
      await t.section('08 Seller Console'); await settle(500)
      if (phone) { await page.getByRole('button', { name: 'Open Seller Console navigation' }).click(); await settle(300) }
      await page.locator('.seller-console-sidebar').getByRole('button', { name: /^Products/ }).first().click(); await settle(500)
    }

    t.ck('this suite runs on the marketplace dataset', DATASET === 'marketplace', DATASET)
    await t.open(); await settle(300)

    // ---------- 1. the founder's case: Save draft far down the Product form ----------
    await toConsoleProducts()
    await page.getByRole('button', { name: 'Create Product' }).first().click(); await settle(500)
    await page.getByLabel('Product name').fill('Toast check product')
    await page.evaluate(() => { const s = document.querySelector('.seller-console-content'); s.scrollTop = s.scrollHeight })
    await settle(300)
    const before = await page.evaluate(() => { const s = document.querySelector('.seller-console-content'); window.__probe = document.elementFromPoint(innerWidth / 2, innerHeight * 0.4); return { top: s.scrollTop, max: s.scrollHeight - s.clientHeight, probe: window.__probe?.getBoundingClientRect().top } })
    t.ck('the form is scrolled far below its top before saving', before.top > 300 && before.top >= before.max - 2, before)
    await watch()
    await page.getByRole('button', { name: 'Save draft' }).click()
    await page.mouse.move(2, 2) // the pointer leaves the controls (a hover over the toast would pause it, by design)
    await settle(250)
    const after = await page.evaluate(() => { const s = document.querySelector('.seller-console-content'); return { top: s.scrollTop, probe: window.__probe?.getBoundingClientRect().top } })
    t.ck('no scroll jump: the content under the Seller stays put (<= 2 px) and the form did not return to the top', Math.abs(after.probe - before.probe) <= 2 && after.top > 300, { before, after })
    let list = await toasts()
    const saved = list.find(x => x.kind === 'success' && /Draft saved/.test(x.text))
    t.ck('a success toast confirms the save (after the write)', !!saved, list)
    const tb = await box('[data-toast="success"]'), main = await box('main.app-main')
    t.ck('the toast is fully inside the viewport (visible without scrolling)', !!tb && tb.t >= 0 && tb.b <= viewport.height && tb.l >= 0 && tb.r <= viewport.width, tb)
    t.ck('workspace placement: fixed at the right of main.app-main (16 px) and inside its bottom (>= 14 px clear, above any sticky action bar)', (await page.locator('[data-toast-stack]').getAttribute('data-toast-anchor')) === 'workspace' && Math.abs(main.r - 16 - tb.r) <= 2 && main.b - tb.b >= 14, { tb, main })
    const bar = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent === 'Save draft').getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom } })
    t.ck('the toast does not cover the sticky Save draft button', tb.r <= bar.l + 0.5 || tb.l >= bar.r - 0.5 || tb.b <= bar.t + 0.5 || tb.t >= bar.b - 0.5, { tb, bar })
    const through = await page.evaluate(() => { const r = document.querySelector('[data-toast="success"] .toast-text').getBoundingClientRect(); const hit = document.elementFromPoint(r.left + 10, (r.top + r.bottom) / 2); return { inToast: !!hit?.closest('[data-toast]'), closeTakes: !!document.elementFromPoint(...(b => [(b.left + b.right) / 2, (b.top + b.bottom) / 2])(document.querySelector('[data-toast="success"] .toast-close').getBoundingClientRect()))?.closest('.toast-close') } })
    t.ck('the card lets clicks through to the control beneath; only its Dismiss button takes the pointer', !through.inToast && through.closeTakes, through)
    t.ck('the old top-of-page success banner is gone (nothing inserted above the Seller)', !(await page.locator('.seller-console-content [role="status"]').filter({ hasText: 'Nothing is visible to Buyers' }).count()))
    t.ck('the sticky save bar still says "All changes saved"', /All changes saved/.test(await page.locator('.seller-console-content').innerText()))
    await shot('01-product-save-toast')
    const ms = await waitGone(saved?.id)
    t.ck(`visible ~3 s, then gone: ${Math.round(ms ?? -1)} ms incl. the 180 ms exit (2,900..3,700)`, ms !== null && ms >= 2900 && ms <= 3700, ms)

    // ---------- 2. hover pauses the timer; same message de-duplicates ----------
    await page.evaluate(() => { window.__toastLife = {} })
    await page.getByLabel('Product name').fill('Toast check product 2')
    await page.getByRole('button', { name: 'Save draft' }).click(); await page.mouse.move(2, 2); await settle(200)
    const id2 = (await toasts()).find(x => x.kind === 'success')?.id
    const hb = await box('[data-toast="success"]'); await page.mouse.move((hb.l + hb.r) / 2 - 40, (hb.t + hb.b) / 2, { steps: 3 }); await page.waitForTimeout(3600)
    t.ck('hover pauses the 3 s timer (still shown after 3.6 s under the pointer)', (await toasts()).some(x => x.id === id2 && !x.leaving))
    await page.mouse.move(2, 2)
    const rest = await waitGone(id2)
    t.ck('after the pointer leaves, the remaining time runs out and it goes', rest !== null && rest >= 3600 + 300, rest)
    await page.getByLabel('Product name').fill('Toast check product 3')
    await page.getByRole('button', { name: 'Save draft' }).click(); await page.mouse.move(2, 2)
    await page.getByLabel('Product name').fill('Toast check product 4')
    await page.getByRole('button', { name: 'Save draft' }).click(); await page.mouse.move(2, 2); await settle(200)
    t.eq('two saves with the same message: one toast (de-duplicated, timer restarted)', (await toasts()).filter(x => /Draft saved/.test(x.text)).length, 1)

    // ---------- 3. stacking: at most three, the rest queued; dismiss; live region; reduced motion ----------
    await page.evaluate(() => window.__ADULIS_TOAST__.list().forEach(x => window.__ADULIS_TOAST__.dismiss(x.id))); await settle(400)
    await page.evaluate(() => { for (const n of [1, 2, 3, 4, 5]) window.__ADULIS_TOAST__.notify({ kind: 'info', message: `Queued note ${n}` }) })
    await settle(250)
    list = await toasts()
    t.ck('at most three visible, oldest first; the others wait', list.map(x => x.text.replace(/^Note: /, '')).join() === 'Queued note 1,Queued note 2,Queued note 3', list.map(x => x.text))
    const live = await page.locator('[data-toast-live]').innerText()
    t.ck('a polite live region announces them (role=status, aria-live=polite), focus not moved', (await page.locator('[data-toast-live]').getAttribute('aria-live')) === 'polite' && /Queued note/.test(live) && await page.evaluate(() => !document.activeElement?.closest('[data-toast]')))
    await page.locator('[data-toast]').first().getByRole('button', { name: 'Dismiss notification' }).click(); await page.mouse.move(2, 2); await settle(400)
    t.ck('dismissing one lets the next queued toast in', (await toasts()).map(x => x.text.replace(/^Note: /, '')).join() === 'Queued note 2,Queued note 3,Queued note 4', (await toasts()).map(x => x.text))
    const stackGap = await page.evaluate(() => { const r = [...document.querySelectorAll('[data-toast]')].map(e => e.getBoundingClientRect()); return r.slice(1).every((b, i) => b.top >= r[i].bottom - 0.5) })
    t.ck('stacked toasts do not overlap', stackGap)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.evaluate(() => window.__ADULIS_TOAST__.notify({ kind: 'info', message: 'Reduced motion note' })); await settle(150)
    const anim = await page.evaluate(() => [...document.querySelectorAll('[data-toast]')].map(e => getComputedStyle(e).animationName))
    t.ck('reduced motion: no entry/exit animation (no transform movement)', anim.every(a => a === 'none'), anim)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.evaluate(() => window.__ADULIS_TOAST__.list().forEach(x => window.__ADULIS_TOAST__.dismiss(x.id))); await settle(400)

    // ---------- 4. quota exceeded: honest "in memory only", sticky, persistent note, then recovery ----------
    await page.evaluate(() => { window.__realSet = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new DOMException('quota', 'QuotaExceededError') } })
    await page.getByLabel('Product name').fill('Toast check product quota')
    await page.getByRole('button', { name: 'Save draft' }).click(); await page.mouse.move(2, 2); await settle(300)
    list = await toasts()
    t.ck('no false success: the save says "in memory only"', list.some(x => x.kind === 'error' && /in memory only/.test(x.text)) && !list.some(x => x.kind === 'success' && /Draft saved/.test(x.text)), list.map(x => x.text))
    t.ck('a sticky error names the store and the reason (storage full)', list.some(x => x.id === 'persist:workspace' && /storage is full/.test(x.text)))
    t.ck('the persistent "Not saved" note with Export is shown', await page.locator('[data-not-saved]').count() === 1 && await page.locator('[data-not-saved]').getByRole('button', { name: 'Export' }).count() === 1)
    t.ck('the sticky save bar is honest: "Kept in memory only (not saved)", not "All changes saved"', /Kept in memory only \(not saved\)/.test(await page.locator('.seller-console-content').innerText()))
    await shot('02-quota-in-memory-only')
    await page.waitForTimeout(3500)
    t.ck('the error persists past 3 s (requires attention), the note too', (await toasts()).some(x => x.id === 'persist:workspace') && await page.locator('[data-not-saved]').count() === 1)
    await page.locator('[data-toast-id="persist:workspace"]').getByRole('button', { name: 'Dismiss notification' }).click(); await page.mouse.move(2, 2); await settle(400)
    t.ck('dismissing the error keeps the persistent note while saving still fails', await page.locator('[data-not-saved]').count() === 1)
    const dl = page.waitForEvent('download', { timeout: 5000 }).catch(() => null)
    await page.locator('[data-not-saved]').getByRole('button', { name: 'Export' }).click()
    const file = await dl
    t.ck('Export downloads the in-memory session as JSON (no network)', !!file && /^adulis-session-.*\.json$/.test(file.suggestedFilename()), file?.suggestedFilename())
    await page.evaluate(() => { Storage.prototype.setItem = window.__realSet })
    await page.getByLabel('Product name').fill('Toast check product recovered')
    await page.getByRole('button', { name: 'Save draft' }).click(); await page.mouse.move(2, 2); await settle(400)
    t.ck('the next successful write clears the note, says saving works again and stores the CURRENT draft', await page.locator('[data-not-saved]').count() === 0 && (await toasts()).some(x => /saving works again/.test(x.text)) && /Toast check product recovered/.test(await page.evaluate(k => sessionStorage.getItem(k), WS_KEY)))

    // ---------- 5. phone placement: Companion stock update inside the device, above the bottom navigation ----------
    await c.open('DS-03', 'Catalogue'); await settle(300)
    const row = page.locator('[data-product-row="DS-03-P01"]')
    await row.locator('[data-stock-input]').fill('4')
    await row.getByRole('button', { name: /^Update .* stock$/ }).click(); await page.mouse.move(2, 2); await settle(300)
    list = await toasts()
    t.ck('Companion stock update: success toast after the write', list.some(x => x.kind === 'success' && /Stock updated/.test(x.text)), list.map(x => x.text))
    const g = await page.evaluate(() => {
      const f = document.querySelector('.phone-frame').getBoundingClientRect(), n = document.querySelector('.phone-frame [data-bottom-nav]').getBoundingClientRect()
      const e = document.querySelector('.phone-frame [data-toast]')?.getBoundingClientRect()
      return e && { e: [e.left, e.top, e.right, e.bottom], f: [f.left, f.top, f.right, f.bottom], nav: n.top, anchor: document.querySelector('[data-toast-stack]').getAttribute('data-toast-anchor') }
    })
    t.ck('device placement: the toast is rendered INSIDE the phone frame', !!g && g.anchor === 'device', g)
    t.ck('inside the phone width and height, above the bottom navigation (>= 8 px clear)', !!g && g.e[0] >= g.f[0] && g.e[2] <= g.f[2] && g.e[1] >= g.f[1] && g.e[3] <= g.nav - 8, g)
    t.ck('visible in the viewport (not at the bottom of the desktop page)', !!g && g.e[3] <= viewport.height && g.e[1] >= 0, g)
    await shot('03-companion-stock-toast')
    await page.evaluate(() => window.__ADULIS_TOAST__.list().forEach(x => window.__ADULIS_TOAST__.dismiss(x.id))); await settle(400)

    // ---------- 6. public Buyer column and a dark theme ----------
    await t.open('?surface=web&view=home'); await settle(500)
    await page.evaluate(() => window.__ADULIS_TOAST__.notify({ kind: 'success', message: 'Public column check' })); await settle(250)
    const pg = await page.evaluate(() => { const col = document.querySelector('.buyer-public').getBoundingClientRect(), e = document.querySelector('.buyer-public [data-toast]')?.getBoundingClientRect(); return e && { inside: e.left >= col.left && e.right <= col.right && e.bottom <= col.bottom } })
    t.ck('public Buyer (?surface=web): the toast sits inside the .buyer-public column', !!pg?.inside, pg)
    await page.evaluate(() => localStorage.setItem('adulis.theme-lab', JSON.stringify({ palette: 'cto', mode: 'dark' })))
    await t.open(); await settle(400)
    await page.evaluate(() => window.__ADULIS_TOAST__.notify({ kind: 'success', message: 'Dark theme check' })); await settle(300)
    const contrast = await page.evaluate(() => {
      const e = document.querySelector('[data-toast]'), cs = getComputedStyle(e)
      const rgb = s => s.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
      const L = s => { const [r, g, b] = rgb(s); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
      const a = L(cs.color), b = L(cs.backgroundColor)
      return { ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), theme: document.documentElement.getAttribute('data-theme-mode') ?? document.documentElement.className }
    })
    t.ck(`dark CTO theme: toast text/background contrast ${contrast.ratio.toFixed(1)}:1 >= 4.5 (opaque token pair)`, contrast.ratio >= 4.5, contrast)
    await shot('04-dark-theme-toast')
    await page.evaluate(() => localStorage.removeItem('adulis.theme-lab'))

    // ---------- 7. reload over corrupt / stale / retired storage: recover, never wipe everything ----------
    await page.evaluate(([ws, sim, v1]) => {
      sessionStorage.setItem(ws, '{"products": {broken')
      sessionStorage.setItem(sim, JSON.stringify([{ type: 'ADVANCE_TIME', minutes: 5 }, { type: 'NO_SUCH_ACTION' }, { type: 'ADVANCE_TIME', minutes: 15 }]))
      sessionStorage.removeItem('adulis.creator.v2:marketplace|creator')
      sessionStorage.setItem(v1, JSON.stringify([{ type: 'START', account: 'AC-CRT-01', display_name: 'Mekdes', handle: '@style.notes' }, { type: 'PIN', account: 'AC-CRE-01', promotion_id: 'PRM-004' }]))
    }, [WS_KEY, SIM_KEY, CREATOR_V1])
    await page.reload({ waitUntil: 'networkidle' }); await settle(600)
    const keys = await page.evaluate(([ws, sim, v1, v2]) => ({ wsQ: sessionStorage.getItem(ws + '|quarantine'), sim: JSON.parse(sessionStorage.getItem(sim) ?? 'null'), simQ: !!sessionStorage.getItem(sim + '|quarantine'), v1: sessionStorage.getItem(v1), v2: sessionStorage.getItem(v2) }), [WS_KEY, SIM_KEY, CREATOR_V1, CREATOR_V2])
    t.ck('corrupt workspace JSON is quarantined byte-for-byte (not silently wiped)', keys.wsQ === '{"products": {broken', keys.wsQ)
    t.ck('stale simulation log: both valid actions kept (+20 min), only the dead one skipped, original quarantined', keys.sim?.length === 2 && keys.simQ && (await page.evaluate(() => window.__ADULIS_SIM__.state().now)) === 20, keys.sim)
    const cs = await page.evaluate(() => window.__ADULIS_CREATOR__.state().creators.map(x => x.creator_id))
    t.ck('v1 Creator log migrated to v2: the retired CRT/PRM actions are ignored, no Creator was created, v1 removed', keys.v1 === null && keys.v2 === '[]' && cs.length === 8 && !cs.some(id => /CRT/.test(id)), { keys, cs })
    list = await toasts()
    t.ck('each recovery is reported once in a sticky notice that says what was set aside and that the rest was kept', ['recovered:workspace', 'recovered:simulation', 'recovered:creator'].every(id => list.some(x => x.id === id && /kept/.test(x.text))) && list.some(x => x.id === 'recovered:creator' && /2 actions from the retired demo data ignored/.test(x.text)), list.map(x => x.id))
    await shot('05-recovery-notices')
  })
}
