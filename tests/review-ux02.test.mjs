// REVIEW-UX-02 (FR-039), Batch S6 of PROTO-STABILIZATION-001, through the REAL Seller Console Reviews page (marketplace dataset), 1440x900 and 390x844.
//   Current MVP: the gate only. Internal simulation: Tier A (all-time rating + star distribution) MEASURED larger than the Tier B period cards; signed change with an
//   arrow and a text label; the distribution equals the raw source rows; the all-time figure ignores filters and paging. Paging: the supplied data has at most 10
//   reviews per Seller, so the dev-only seam window.__ADULIS_REVIEWS__.synthetic(n, stepHours) swaps in n LABELLED synthetic ratings (never persisted) to drive
//   0 / 14 / 15 / 16 / 30 / 31: first page 15, each "Load more reviews" appends exactly 15 (or the rest), no duplicates, the scroll position and the anchor row do
//   not move, focus goes to the first added row, then the button is gone and the end is stated; older-reviews expansion with a stated date scope, filters kept;
//   every filter / period / Product change resets to the first page. BUG-S5-07: the keyboard focus ring under Baseline, CTO and Adulis Core Light/Dark.
import { suite } from './harness.mjs'
import { mkdirSync } from 'node:fs'
import { ops, drivers } from './sim-helpers.mjs'

const EV = process.env.EVIDENCE_DIR
if (EV) mkdirSync(EV, { recursive: true })

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  await suite('review-ux02', viewport, async (page, t) => {
    const d = drivers(page, t, viewport)
    const phone = viewport.width <= 640, w = viewport.width
    const shot = async name => { if (EV) await page.screenshot({ path: `${EV}/${name}-${w}.png` }) }
    const sel = s => page.locator(`[data-review-pane] ${s}`)
    const nav = async (seller, label) => {
      await d.consoleOrders(seller)
      if (phone) { await page.getByRole('button', { name: 'Open Seller Console navigation' }).click(); await d.settle(300); await page.locator('.seller-console-sidebar').getByRole('button', { name: new RegExp('^' + label) }).first().click() } else await page.getByRole('button', { name: new RegExp('^' + label) }).first().click()
      await d.settle(450)
    }
    const synthetic = async (n, stepHours = 12) => { await page.evaluate(([a, b]) => window.__ADULIS_REVIEWS__.synthetic(a, b), [n, stepHours]); await d.settle(300) }
    const shown = async () => ({ total: Number(await sel('[data-review-shown]').getAttribute('data-total')), rendered: Number(await sel('[data-review-shown]').getAttribute('data-rendered')) })
    const rowIds = () => sel('[data-row]').evaluateAll(els => els.map(e => e.getAttribute('data-row')))
    const overall = async () => [await sel('[data-stat="overall"]').getAttribute('data-value'), await sel('[data-stat="overall"]').getAttribute('data-count'), await sel('[data-star-distribution]').innerText()].join('|')
    // the scroll container of the list and the position of an anchor row inside the viewport
    const measure = id => page.evaluate(rid => {
      const row = document.querySelector(`[data-row="${rid}"]`)
      let sc = row.parentElement; while (sc && !(sc.scrollHeight > sc.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement
      sc = sc || document.scrollingElement
      return { top: Math.round(row.getBoundingClientRect().top), scrollTop: Math.round(sc.scrollTop), active: document.activeElement?.getAttribute('data-row') ?? document.activeElement?.tagName }
    }, id)
    const box = s => page.locator(s).first().evaluate(e => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, area: r.width * r.height } })

    await t.open()

    // ================= Current MVP: the simulation gate, no simulated verified purchases =================
    await nav('DS-08', 'Reviews')
    t.ck('MVP: Reviews is the simulation gate: no summary, list, distribution or review text', /not in the current mvp/i.test(await d.main()) && (await page.locator('[data-review-summary], [data-review-list], [data-star-distribution]').count()) === 0)
    t.ck('MVP: the dev seam is not mounted with the gate (nothing to inject into)', await page.evaluate(() => window.__ADULIS_REVIEWS__ === undefined))
    await shot('mvp-gate')
    await d.setMode(true)
    await nav('DS-08', 'Reviews')

    // ================= Hierarchy (manual p.13): Tier A focal, Tier B supporting, Tier C compact =================
    const A = await box('[data-review-pane] [data-tier="A"]'), B1 = await box('[data-review-pane] [data-tier="B"][data-stat="recent"]'), B2 = await box('[data-review-pane] [data-tier="B"][data-stat="previous"]'), C = await box('[data-review-pane] [data-tier="C"] > div')
    t.ck(`Tier A (${Math.round(A.w)}x${Math.round(A.h)}) is larger than each Tier B card (${Math.round(B1.w)}x${Math.round(B1.h)}, ${Math.round(B2.w)}x${Math.round(B2.h)}), which are larger than a Tier C count (${Math.round(C.w)}x${Math.round(C.h)})`, A.area > B1.area && A.area > B2.area && B1.area > C.area && (phone || A.w > B1.w), { A, B1, B2, C })
    const fonts = await page.evaluate(() => ['[data-service-average]', '[data-tier="B"] .font-display', '[data-tier="C"] dd'].map(s => parseFloat(getComputedStyle(document.querySelector(s)).fontSize)))
    t.ck(`type scale follows the tiers: all-time ${fonts[0]}px > period ${fonts[1]}px > count ${fonts[2]}px`, fonts[0] > fonts[1] && fonts[1] > fonts[2], fonts)
    if (!phone) t.ck('desktop: Tier A spans 8 of 12 columns and the period cards stack beside it (same row)', A.w / (A.w + B1.w) > 0.6 && Math.abs((await sel('[data-tier="A"]').boundingBox()).y - (await sel('[data-tier="B"]').first().boundingBox()).y) < 2)
    else t.ck('phone: Tier A is full width and first; the period cards follow it, each shorter than Tier A; a distribution row keeps label, bar and count on one line', A.w > 300 && (await sel('[data-stat="recent"]').boundingBox()).y > (await sel('[data-tier="A"]').boundingBox()).y && B1.h < A.h && B2.h < A.h && (await sel('[data-dist-stars]').first().evaluate(e => e.getBoundingClientRect().height)) < 24)
    const geo = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth - document.documentElement.clientWidth, main: (m => m.scrollWidth - m.clientWidth)(document.querySelector('main.app-main')) }))
    t.ck(`${w}px: no horizontal overflow`, geo.doc <= 1 && geo.main <= 1, geo)
    // distribution = raw source rows (independent of the module)
    const raw = ops.reviews.filter(r => r.seller_id === 'DS-08' && r.visibility === 'PUBLISHED')
    const dist = await sel('[data-dist-stars]').evaluateAll(els => els.map(e => [e.getAttribute('data-dist-stars'), Number(e.getAttribute('data-dist-count'))]))
    t.ck(`star distribution 5..1 equals the ${raw.length} raw source reviews of DS-08 (${dist.map(x => x.join(':')).join(' ')})`, dist.map(x => x[0]).join() === '5,4,3,2,1' && dist.every(([s, n]) => n === raw.filter(r => String(r.seller_service_stars) === s).length))
    const rawAvg = raw.reduce((a, r) => a + r.seller_service_stars, 0) / raw.length
    t.ck(`all-time figure ${String(Number(rawAvg.toFixed(2)))} from ${raw.length} individual ratings`, (await sel('[data-stat="overall"]').getAttribute('data-value')) === String(Number(rawAvg.toFixed(2))) && Number(await sel('[data-stat="overall"]').getAttribute('data-count')) === raw.length)
    const change = sel('[data-stat="change"]'), chState = await change.getAttribute('data-state'), chText = await change.innerText()
    t.ck(`change is stated in words and a sign/arrow, not colour alone ("${chText}")`, chState === 'INSUFFICIENT' ? /Insufficient comparison data/.test(chText) : chState === 'FLAT' ? /No change/.test(chText) : /[▲▼]/.test(chText) && /[+−]\d\.\d\d/.test(chText) && /\b(Up|Down)\b/.test(chText) && /vs prior 30 days/.test(chText))
    t.ck('the period cards state their date ranges', /to/.test(await sel('[data-stat="recent"]').innerText()) && /31 to 60 days back/.test(await sel('[data-stat="previous"]').innerText()))
    await shot('hierarchy-ds08')
    // the all-time summary ignores list controls
    const o0 = await overall()
    await sel('[data-review-stars="1"]').click(); await d.settle(200); await sel('[data-review-window]').selectOption('all'); await d.settle(200); await sel('[data-review-sort]').selectOption('lowest'); await d.settle(200)
    t.ck('the all-time figure, count and distribution do not change with the rating filter, period or sort', (await overall()) === o0)
    await sel('[data-review-stars="all"]').click(); await sel('[data-review-window]').selectOption('30'); await sel('[data-review-sort]').selectOption('newest'); await d.settle(200)

    // ================= Paging by exactly 15 (synthetic ratings, all inside the last 30 days) =================
    for (const n of [0, 14, 15, 16, 30, 31]) {
      await synthetic(n, 12)
      const s0 = await shown()
      t.ck(`${n} ratings: first page ${Math.min(15, n)}, Load more ${n > 15 ? 'offered' : 'absent'}`, s0.total === n && s0.rendered === Math.min(15, n) && (await sel('[data-review-more]').count()) === (n > 15 ? 1 : 0), s0)
      const before = await overall()
      const steps = [s0.rendered]
      for (let guard = 0; guard < 4 && (await sel('[data-review-more]').count()); guard++) {
        const ids = await rowIds(), anchor = ids[ids.length - 1]
        await sel('[data-review-more]').scrollIntoViewIfNeeded()
        const m0 = await measure(anchor)
        await sel('[data-review-more]').click(); await d.settle(250)
        const m1 = await measure(anchor), ids2 = await rowIds()
        steps.push(ids2.length - ids.length)
        t.ck(`${n} ratings, append ${steps.length - 1}: the earlier rows are unchanged (prefix), no duplicate, the anchor row and scroll position did not move (${m0.top}->${m1.top}, ${m0.scrollTop}->${m1.scrollTop}), focus is on the first added row`, ids.every((id, i) => ids2[i] === id) && new Set(ids2).size === ids2.length && Math.abs(m1.top - m0.top) <= 1 && Math.abs(m1.scrollTop - m0.scrollTop) <= 1 && m1.active === ids2[ids.length], { m0, m1, active: m1.active, want: ids2[ids.length] })
      }
      const want = n === 0 ? [0] : [Math.min(15, n), ...Array.from({ length: Math.ceil(n / 15) - 1 }, (_, k) => Math.min(15, n - 15 * (k + 1)))]
      t.ck(`${n} ratings: steps ${steps.join('+')} (want ${want.join('+')}); all ${n} rendered once; the button is gone and the end is stated`, steps.join() === want.join() && (await rowIds()).length === n && new Set(await rowIds()).size === n && (await sel('[data-review-more]').count()) === 0 && (n === 0 ? /No Seller Service reviews/.test(await sel('[data-review-shown]').innerText()) : (await sel('[data-review-end]').count()) === 1))
      t.ck(`${n} ratings: paging never changed the all-time summary`, (await overall()) === before)
      if (n === 31) await shot('appended-31')
    }
    // reset on filter / period / sort (null first: injecting the same synthetic set again keeps the pane and its paging)
    await synthetic(null); await synthetic(31, 12)
    await sel('[data-review-more]').click(); await d.settle(200)
    t.ck('30 rendered after one append', (await shown()).rendered === 30)
    await sel('[data-review-sort]').selectOption('highest'); await d.settle(200)
    t.ck('a sort change resets to the first page of 15', (await shown()).rendered === 15)
    await sel('[data-review-more]').click(); await d.settle(200)
    const hi = await sel('[data-row] [data-stars]').evaluateAll(els => els.map(e => Number(e.getAttribute('data-stars'))))
    t.ck('Highest rated with an append: 30 rows, stars never increase', hi.length === 30 && hi.every((x, i) => i === 0 || hi[i - 1] >= x))
    await sel('[data-review-stars="5"]').click(); await d.settle(200)
    t.ck('a rating filter resets to the first page (5 stars: 7 of 31 synthetic ratings)', (await shown()).rendered === 7 && (await shown()).total === 7)
    await sel('[data-review-stars="all"]').click(); await sel('[data-review-sort]').selectOption('newest'); await d.settle(200)
    await sel('[data-review-more]').click(); await d.settle(200)
    await sel('[data-review-window]').selectOption('60'); await d.settle(200)
    t.ck('a period change resets to the first page', (await shown()).rendered === 15)
    await sel('[data-review-window]').selectOption('30'); await d.settle(200)

    // ================= Older-reviews expansion (47 ratings, 36 h apart: 20 inside 30 days, 27 older) =================
    await synthetic(47, 36)
    t.ck('20 in the last 30 days: first page 15', (await shown()).total === 20 && (await shown()).rendered === 15)
    t.ck('no older expansion while the window still has more', (await sel('[data-review-older]').count()) === 0)
    await sel('[data-review-more]').click(); await d.settle(200)
    t.ck('window exhausted: Load more gone, "Show 15 older reviews" offered with its date scope', (await sel('[data-review-more]').count()) === 0 && /^Show 15 older reviews \(on or before \d+ \w{3}, \d\d:\d\d\)$/.test((await sel('[data-review-older]').innerText()).trim()), await sel('[data-review-older]').innerText().catch(() => ''))
    for (const [step, want] of [[1, 15], [2, 27]]) {
      const ids = await rowIds()
      await sel('[data-review-older]').click(); await d.settle(250)
      const ids2 = await rowIds()
      t.ck(`older step ${step}: ${want} older rows (added ${ids2.length - ids.length}), the earlier rows unchanged, no duplicate`, Number(await sel('[data-older-scope]').getAttribute('data-rendered')) === want && ids.every((id, i) => ids2[i] === id) && new Set(ids2).size === ids2.length && ids2.length - ids.length === (step === 1 ? 15 : 12))
    }
    const scope = await sel('[data-older-scope]').innerText()
    t.ck(`older rows state their date scope ("${scope}")`, /^Older than the last 30 days: 27 of 27 reviews dated on or before \d+ \w{3}, \d\d:\d\d, newest first$/.test(scope.trim()))
    const olderAt = await sel('[data-review-older-rows] [data-at]').evaluateAll(els => els.map(e => Date.parse(e.getAttribute('data-at'))))
    const listAt = await sel('[data-review-list] [data-at]').evaluateAll(els => els.map(e => Date.parse(e.getAttribute('data-at'))))
    t.ck('every older row is older than every row of the window list, newest first', olderAt.length === 27 && Math.max(...olderAt) < Math.min(...listAt) && olderAt.every((x, i) => i === 0 || olderAt[i - 1] >= x))
    t.ck('older expansion exhausted: no button, the end is stated', (await sel('[data-review-older]').count()) === 0 && (await sel('[data-review-end]').count()) === 1)
    await shot('older-expanded')
    await sel('[data-review-stars="5"]').click(); await d.settle(200)
    t.ck('a filter change resets the older expansion too', (await sel('[data-older-scope]').count()) === 0)
    for (let i = 0; i < 4 && (await sel('[data-review-more], [data-review-older]').count()); i++) { await sel('[data-review-more], [data-review-older]').first().click(); await d.settle(200) }
    const fives = await sel('[data-row] [data-stars]').evaluateAll(els => els.map(e => e.getAttribute('data-stars')))
    t.ck(`the older expansion keeps the rating filter: ${fives.length} rows (all 10 five-star of 47), every one 5 stars`, fives.length === 10 && fives.every(s => s === '5'))

    // ================= Product Quality: separate, Product change resets =================
    await page.getByRole('tab', { name: 'Product Quality' }).click(); await d.settle(250)
    t.ck('Product Quality has its own Tier A/B/C summary', (await page.locator('[data-review-pane="quality"] [data-tier="A"]').count()) === 1 && /Catalogue: overall rating/.test(await sel('[data-tier="A"]').innerText()))
    await synthetic(31, 12)
    await sel('[data-review-more]').click(); await d.settle(200)
    t.ck('Product Quality pages by 15 too (30 after one append)', (await shown()).rendered === 30)
    const pid = await sel('[data-pq-select] option').nth(1).getAttribute('value')
    await sel('[data-pq-select]').selectOption(pid); await d.settle(200)
    t.ck('a Product change resets to the first page; the selected Product\'s own statistics show (Tier A titled This Product)', (await shown()).rendered === 15 && /This Product: overall rating/.test(await sel('[data-tier="A"]').innerText()))
    await shot('quality-product')
    await synthetic(null)

    // ================= Insufficient comparison data =================
    await nav('DS-07', 'Reviews')
    t.ck('DS-07 (2 reviews): "Insufficient comparison data", no arrow', (await sel('[data-stat="change"]').getAttribute('data-state')) === 'INSUFFICIENT' && /^Insufficient comparison data$/.test((await sel('[data-stat="change"]').innerText()).trim()))
    await shot('insufficient')

    // ================= BUG-S5-07: the keyboard focus ring under every palette =================
    const lab = async fn => { await page.locator('.theme-lab-trigger').click(); await d.settle(150); await fn(); await page.keyboard.press('Escape'); await d.settle(150) }
    for (const [name, mode] of [['Baseline — Current Adulis'], ['CTO'], ['Adulis Core', 'light'], ['Adulis Core', 'dark']]) {
      if (phone) await page.setViewportSize({ width: 1440, height: 900 })
      await lab(async () => {
        await page.locator('.theme-lab-option').filter({ hasText: new RegExp(`^\\d*${name}$`) }).locator('input').check()
        if (mode) await page.locator('.theme-lab-mode').filter({ hasText: mode === 'light' ? 'Light' : 'Dark' }).locator('input').check()
      })
      if (phone) { await page.setViewportSize(viewport); await d.settle(300) }
      await sel('[data-review-stars="all"]').focus(); await page.keyboard.press('Tab'); await d.settle(200)
      const ring = await page.evaluate(() => { const e = document.activeElement, c = getComputedStyle(e); const probe = document.createElement('i'); probe.style.color = getComputedStyle(document.documentElement).getPropertyValue('--adulis-focus-ring'); document.body.append(probe); const want = getComputedStyle(probe).color; probe.remove(); return { el: e.getAttribute('data-review-stars'), style: c.outlineStyle, width: parseFloat(c.outlineWidth), color: c.outlineColor, want } })
      t.ck(`${name}${mode ? ' ' + mode : ''}: keyboard focus on a filter chip shows the ${ring.want} ring (solid ${ring.width}px)`, ring.el === '5' && ring.style === 'solid' && ring.width >= 3 && ring.color === ring.want, ring)
      if (mode === 'dark') await shot('core-dark')
    }
    if (phone) await page.setViewportSize({ width: 1440, height: 900 })
    await lab(() => page.locator('.theme-lab-option').filter({ hasText: /^\d*Baseline — Current Adulis$/ }).locator('input').check())
    if (phone) { await page.setViewportSize(viewport); await d.settle(300) }

    await d.setMode(false)
    await nav('DS-08', 'Reviews')
    t.ck('back in the Current MVP: the gate again, nothing of the simulation', /not in the current mvp/i.test(await d.main()) && (await page.locator('[data-review-pane]').count()) === 0)
  })
}
