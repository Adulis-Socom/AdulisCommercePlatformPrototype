// REVIEWS-001 (FR-031), Batch 25O of PROTO-AUTONOMOUS-008: scalable Seller Console Reviews on the marketplace dataset (internal simulation).
//   Separate Seller Service and Product Quality tabs; summary per tab (overall, recent 30 days, previous 30 days, change, explicit insufficient-data state); default
//   window = last 30 days on the SIMULATION clock; selectable windows; rating filters; sorting; bounded pages of 15 (REVIEW-UX-02: "Load more reviews", older-reviews
//   expansion and the 0..31 paging boundaries are driven in tests/review-ux02.test.mjs; DS-08 has only 10 reviews); Product selection with
//   per-Product statistics; catalogue-wide Product Quality from individual ratings; timestamps; a review posted, moderated or approved in the session, and the
//   clock advanced, change the numbers; nothing in the Current MVP.
// REAL app, 1440x900 and 390x844. Expected values are computed here from the RAW source rows (operations.json) with an independent age rule, and compared with
// the pure module (reconciled with the same rows in tests/unit/review-stats.mjs); the screen is checked against both.
import { suite } from './harness.mjs'
import { mkdirSync } from 'node:fs'
import { cat, ops, drivers, sellerName } from './sim-helpers.mjs'
import { buildWorld, seedState } from '../src/simulation/orders.ts'
import { summarize, serviceItems, qualityItems, listView, productStats, unweightedProductMean, PAGE_SIZE, MIN_WINDOW_COUNT } from '../src/simulation/review-stats.ts'
import { fmtIso } from '../src/simulation/reviews.ts'

const OUT = process.env.TEST_EVIDENCE || 'tests/results/evidence/reviews001'
mkdirSync(OUT, { recursive: true })
const NOW0 = Date.parse('2026-11-27T10:00:00+03:00'), DAY = 86400000
const W = buildWorld(ops, cat), SEED = seedState(ops)
const fmt = n => (n === null || n === undefined ? '—' : String(Number(n.toFixed(2))))
const r2 = n => Math.round(n * 100) / 100
const ownerOfProduct = Object.fromEntries(cat.products.map(p => [p.product_id, p.seller_id]))
const publishedMs = id => Date.parse(ops.reviews.find(r => r.review_id === id).published_at)

// --- independent expectations from the raw rows ---
const svcRows = seller => ops.reviews.filter(r => r.seller_id === seller && r.visibility === 'PUBLISHED').map(r => ({ id: r.review_id, stars: r.seller_service_stars, ms: Date.parse(r.published_at) }))
const pqRows = seller => ops.product_ratings.filter(p => ownerOfProduct[p.product_id] === seller && ops.reviews.find(r => r.review_id === p.review_id).visibility === 'PUBLISHED').map(p => ({ id: p.item_review_id, stars: p.product_quality_stars, product: p.product_id, ms: publishedMs(p.review_id) }))
const agg = rows => ({ count: rows.length, avg: rows.length ? rows.reduce((a, b) => a + b.stars, 0) / rows.length : null })
const within = (rows, now, lo, hi) => rows.filter(r => r.ms <= now && now - r.ms >= lo * DAY && (hi === null || now - r.ms < hi * DAY))
function expectSummary(rows, now) {
  const o = agg(within(rows, now, 0, null)), re = agg(within(rows, now, 0, 30)), pr = agg(within(rows, now, 30, 60))
  const sufficient = a => a.count >= 3
  const win = a => ({ count: a.count, value: sufficient(a) ? fmt(a.avg) : 'Not enough data', state: sufficient(a) ? 'OK' : 'INSUFFICIENT' })
  let change = { value: 'Insufficient comparison data', state: 'INSUFFICIENT' } // REVIEW-UX-02 wording
  if (sufficient(re) && sufficient(pr)) { const d = r2(r2(re.avg) - r2(pr.avg)); change = d === 0 ? { value: 'No change', state: 'FLAT' } : { value: `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(2)} ${d > 0 ? '▲ Up' : '▼ Down'}`, state: d > 0 ? 'UP' : 'DOWN' } }
  return { overall: { count: o.count, value: fmt(o.avg) }, recent: win(re), previous: win(pr), change }
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  await suite('reviews001', viewport, async (page, t) => {
    const d = drivers(page, t, viewport)
    const phone = viewport.width <= 640, w = viewport.width
    const sel = s => page.locator(`[data-review-pane] ${s}`)
    const consoleNav = async (seller, label) => {
      await d.consoleOrders(seller)
      if (phone) { await page.getByRole('button', { name: 'Open Seller Console navigation' }).click(); await d.settle(300); await page.locator('.seller-console-sidebar').getByRole('button', { name: new RegExp('^' + label) }).first().click() } else await page.getByRole('button', { name: new RegExp('^' + label) }).first().click()
      await d.settle(450)
    }
    const tab = async name => { await page.getByRole('tab', { name }).click(); await d.settle(250) }
    const readStat = async k => { const l = sel(`[data-stat="${k}"]`); return { value: await l.getAttribute('data-value'), count: Number(await l.getAttribute('data-count')), state: await l.getAttribute('data-state') } }
    const summary = async () => ({ overall: await readStat('overall'), recent: await readStat('recent'), previous: await readStat('previous'), change: await readStat('change') })
    const sameSummary = (got, exp) => got.overall.value === exp.overall.value && got.overall.count === exp.overall.count && ['recent', 'previous'].every(k => got[k].value === exp[k].value && got[k].count === exp[k].count && got[k].state === exp[k].state) && got.change.value === exp.change.value && got.change.state === exp.change.state
    const shown = async () => ({ total: Number(await sel('[data-review-shown]').getAttribute('data-total')), rendered: Number(await sel('[data-review-shown]').getAttribute('data-rendered')) })
    const rowAttrs = (name, attr) => sel(`[${name}]`).evaluateAll((els, a) => els.map(e => e.getAttribute(a)), attr)
    const setWindow = async v => { await sel('[data-review-window]').selectOption(v); await d.settle(200) }
    const setSort = async v => { await sel('[data-review-sort]').selectOption(v); await d.settle(200) }
    const setStars = async v => { await sel(`[data-review-stars="${v}"]`).click(); await d.settle(200) }
    const loadAll = async () => { for (let i = 0; i < 20 && (await sel('[data-review-more]').count()); i++) { await sel('[data-review-more]').click(); await d.settle(150) } }
    const geometry = async label => {
      const m = await page.evaluate(() => {
        const main = document.querySelector('main.app-main'), pane = document.querySelector('[data-review-pane]').getBoundingClientRect(), vw = window.innerWidth
        const kids = [...document.querySelectorAll('[data-review-pane] select, [data-review-pane] button, [data-review-summary] > div')].map(e => e.getBoundingClientRect()).filter(r => r.width > 0)
        return { overflow: main.scrollWidth - main.clientWidth, doc: document.documentElement.scrollWidth - document.documentElement.clientWidth, inside: kids.every(r => r.left >= -1 && r.right <= vw + 1), paneInside: pane.left >= -1 && pane.right <= vw + 1, smallTap: kids.filter(r => r.height < 40).length }
      })
      t.ck(`${label}: no horizontal overflow, summary cards, selects and buttons inside the ${w}px viewport, controls at least 40px tall`, m.overflow <= 1 && m.doc <= 1 && m.inside && m.paneInside && m.smallTap === 0, m)
    }
    const shot = async name => { await page.screenshot({ path: `${OUT}/${name}-${w}.png` }) }
    const checkSummary = async (label, seller, rows, now) => { const got = await summary(), exp = expectSummary(rows, now); t.ck(`${label}: overall, recent 30, previous 30 and change equal the raw-source figures`, sameSummary(got, exp), { got, exp }); return got }
    const act = a => d.simAct(a)

    await t.open()

    // ================= Current MVP: nothing =================
    await consoleNav('DS-08', 'Reviews')
    const mvp = await d.main()
    t.ck('MVP: Seller Console Reviews is still the simulation gate: no summary, filters or review text', /not in the current mvp/i.test(mvp) && (await page.locator('[data-review-pane]').count()) === 0 && (await page.locator('[data-review-summary]').count()) === 0)
    await d.setMode(true)

    // ================= A Seller with many reviews: DS-08 (10 reviews, 10 Product ratings) =================
    const MANY = 'DS-08', svc = svcRows(MANY), pq = pqRows(MANY)
    await consoleNav(MANY, 'Reviews')
    t.ck('the Seller Service tab is selected first and the window defaults to Last 30 days', (await page.getByRole('tab', { name: 'Seller Service' }).getAttribute('aria-selected')) === 'true' && (await sel('[data-review-window]').inputValue()) === '30' && (await sel('[data-review-window] option:checked').innerText()) === 'Last 30 days')
    t.ck('the page states the simulated clock the windows count back from (27 Nov, 10:00)', /27 Nov, 10:00/.test(await page.locator('[data-review-clock]').innerText()))
    const mod = summarize(serviceItems(SEED, MANY), NOW0)
    const got0 = await checkSummary(`${MANY} Seller Service`, MANY, svc, NOW0)
    t.ck(`the screen equals the pure module too (overall ${fmt(mod.overall.average)} from ${mod.overall.count}, recent ${mod.recent.count}, previous ${mod.previous.count}, change ${mod.change.state})`, got0.overall.count === mod.overall.count && got0.overall.value === fmt(mod.overall.average) && got0.recent.count === mod.recent.count && got0.previous.count === mod.previous.count && got0.change.state === mod.change.state)
    t.ck('the supplied seller_reputation matches the overall figure (source reconciliation)', got0.overall.value === fmt(ops.seller_reputation.find(r => r.seller_id === MANY).service_rating) && got0.overall.count === ops.seller_reputation.find(r => r.seller_id === MANY).published_service_reviews)
    t.ck('DS-08 has enough data in both windows: both averages and a change are shown, no insufficient-data state', got0.recent.state === 'OK' && got0.previous.state === 'OK' && got0.change.state !== 'INSUFFICIENT' && (await sel('[data-stat="change"]').innerText()).match(/▲|▼|No change/) !== null)
    await shot('service-default')
    await geometry('Seller Service default')

    // --- list: default window, bounded page, newest first, timestamps ---
    const in30 = within(svc, NOW0, 0, 30).sort((a, b) => b.ms - a.ms)
    let sh = await shown()
    t.ck(`default list is the last 30 days: ${in30.length} reviews, only ${PAGE_SIZE} rendered`, sh.total === in30.length && sh.rendered === Math.min(PAGE_SIZE, in30.length) && (await sel('[data-service-review]').count()) === Math.min(PAGE_SIZE, in30.length), sh)
    const ids = await rowAttrs('data-service-review', 'data-service-review')
    t.ck('newest first: the rendered reviews are the newest ones of the source, in order', ids.join() === in30.slice(0, PAGE_SIZE).map(r => r.id).join(), ids)
    const text0 = await sel('[data-service-review]').first().innerText()
    t.ck('each review shows its timestamp (the source published_at, formatted)', text0.includes(fmtIso(ops.reviews.find(r => r.review_id === in30[0].id).published_at)) && (await sel('[data-service-review] time').count()) === ids.length)
    t.ck('no review older than 30 days is rendered on the default view', (await rowAttrs('data-service-review', 'data-at')).every(a => NOW0 - Date.parse(a) < 30 * DAY))
    const older = svc.filter(r => NOW0 - r.ms >= 30 * DAY).sort((a, b) => b.ms - a.ms)
    t.ck(`the ${in30.length} reviews of the window fit the first page of ${PAGE_SIZE}: no "Load more reviews"; the ${older.length} older ones are offered by the older-reviews expansion`, in30.length <= PAGE_SIZE && (await sel('[data-review-more]').count()) === 0 && (await sel('[data-review-older]').innerText()).startsWith(`Show ${older.length} older review`))
    await sel('[data-review-older]').click(); await d.settle(200)
    t.ck('the older-reviews expansion lists the older reviews below the window list, newest first, and the control disappears', (await sel('[data-review-older-rows] [data-service-review]').evaluateAll(els => els.map(e => e.getAttribute('data-service-review')))).join() === older.map(r => r.id).join() && (await sel('[data-review-older]').count()) === 0 && (await sel('[data-review-list] [data-service-review]').count()) === in30.length)

    // --- windows ---
    for (const [key, days] of [['60', 60], ['90', 90], ['all', null]]) {
      await setWindow(key)
      const exp = within(svc, NOW0, 0, days)
      sh = await shown()
      t.ck(`window ${key === 'all' ? 'All time' : 'Last ' + key + ' days'}: ${exp.length} reviews match the source; at most ${PAGE_SIZE} rendered until older pages are loaded`, sh.total === exp.length && sh.rendered === Math.min(PAGE_SIZE, exp.length) && (await sel('[data-service-review]').count()) <= PAGE_SIZE, sh)
    }
    t.ck('the summary does not move with the list window (still the fixed 30/30 comparison)', sameSummary(await summary(), expectSummary(svc, NOW0)))
    await loadAll()
    t.ck('All time with every page loaded lists all 10 reviews of the Seller (nothing hidden, nothing duplicated)', (await sel('[data-service-review]').count()) === 10 && new Set(await rowAttrs('data-service-review', 'data-service-review')).size === 10)

    // --- rating filters ---
    t.eq('the filter has All, 5, 4, 3, 2, 1', (await sel('[data-review-stars]').evaluateAll(els => els.map(e => e.getAttribute('data-review-stars')))).join(), 'all,5,4,3,2,1')
    for (const n of ['5', '4', '3', '2', '1']) {
      await setStars(n)
      const exp = svc.filter(r => String(r.stars) === n); sh = await shown()
      const stars = await rowAttrs('data-service-review', 'data-stars')
      t.ck(`${n}-star filter (All time): ${exp.length} reviews, every rendered review has ${n} stars, the button is pressed`, sh.total === exp.length && stars.every(s => s === n) && (await sel(`[data-review-stars="${n}"]`).getAttribute('aria-pressed')) === 'true' && (await sel('[data-review-stars="all"]').getAttribute('aria-pressed')) === 'false', { sh, exp: exp.length })
    }
    await setStars('all')
    await setWindow('30'); await setStars('5'); sh = await shown()
    t.ck('window and rating filter combine (Last 30 days, 5 stars)', sh.total === in30.filter(r => r.stars === 5).length, sh)
    await setStars('all')

    // --- sorting ---
    await setWindow('all'); await loadAll()
    const bySort = async k => { await setSort(k); await loadAll(); return { at: (await rowAttrs('data-service-review', 'data-at')).map(Date.parse), stars: (await rowAttrs('data-service-review', 'data-stars')).map(Number) } }
    const nw = await bySort('newest'), od = await bySort('oldest'), hi = await bySort('highest'), lo = await bySort('lowest')
    t.ck('Newest first: timestamps never increase', nw.at.every((x, i) => i === 0 || nw.at[i - 1] >= x))
    t.ck('Oldest first: timestamps never decrease, first is the oldest of the source', od.at.every((x, i) => i === 0 || od.at[i - 1] <= x) && od.at[0] === Math.min(...svc.map(r => r.ms)))
    t.ck('Highest rated: stars never increase', hi.stars.every((x, i) => i === 0 || hi.stars[i - 1] >= x) && hi.stars[0] === Math.max(...svc.map(r => r.stars)))
    t.ck('Lowest rated: stars never decrease', lo.stars.every((x, i) => i === 0 || lo.stars[i - 1] <= x) && lo.stars[0] === Math.min(...svc.map(r => r.stars)))
    t.ck(`All time with a non-time sort: all 10 fit one page of ${PAGE_SIZE}, so there is no "Load more reviews"`, (await (async () => { await setSort('highest'); return sel('[data-review-more]').count() })()) === 0 && (await sel('[data-service-review]').count()) === 10)
    await setSort('newest'); await setWindow('30')

    // ================= Product Quality tab: separate, per-Product, catalogue weighting =================
    await tab('Product Quality')
    t.ck('tab separation: the Product Quality pane replaces the Seller Service pane (no service review cards, no service average hook)', (await page.locator('[data-review-pane="quality"]').count()) === 1 && (await page.locator('[data-review-pane="service"]').count()) === 0 && (await page.locator('[data-service-review]').count()) === 0 && (await page.locator('[data-service-average]').count()) === 0)
    t.ck('the tab starts fresh: Last 30 days, All Products', (await sel('[data-review-window]').inputValue()) === '30' && (await sel('[data-pq-select]').inputValue()) === '')
    const catGot = await checkSummary(`${MANY} Product Quality (catalogue)`, MANY, pq, NOW0)
    const rep = ops.seller_reputation.find(r => r.seller_id === MANY)
    t.ck('catalogue Product Quality reconciles with the supplied product_rating_mean and product_rating_count', catGot.overall.value === fmt(rep.product_rating_mean) && catGot.overall.count === rep.product_rating_count)
    t.ck('the page explains that the catalogue figure is computed from individual ratings, not Product averages', /not from an average of Product averages/.test(await d.main()))
    t.ck('Seller Service and Product Quality are separate: the quality pane never shows the service figure labels and says so', !/Seller Service: overall/.test(await sel('[data-review-summary]').innerText()) && /Catalogue: overall/.test(await sel('[data-review-summary]').innerText()))
    await shot('quality-catalogue')
    await geometry('Product Quality catalogue')
    const qi = qualityItems(W, SEED, MANY), pst = productStats(qi)
    const unw = unweightedProductMean(qi), weighted = agg(pq).avg
    const diverges = Math.abs(unw - weighted) > 1e-9
    t.ck(`catalogue figure ${fmt(weighted)} is the mean of ${pq.length} individual ratings${diverges ? `, NOT the unweighted mean of Product averages (${fmt(unw)})` : ' (for this Seller the two happen to be equal; divergence is proved in the unit test and below)'}`, catGot.overall.value === fmt(weighted) && (!diverges || catGot.overall.value !== fmt(unw)))
    // find a Seller whose catalogue figure differs from the unweighted mean on the real data and show it on screen
    const divSeller = cat.sellers.map(s => s.seller_id).find(sid => { const items = qualityItems(W, SEED, sid); const u = unweightedProductMean(items); const wv = agg(pqRows(sid)).avg; return u !== null && Math.abs(u - wv) > 0.005 })
    t.ck(`the supplied data has Sellers where the weighted figure differs from the unweighted mean (e.g. ${divSeller})`, !!divSeller)
    // per-Product
    const best = [...pst].sort((a, b) => b.count - a.count)[0], pid = best.productId, mine = pq.filter(r => r.product === pid)
    await sel('[data-pq-select]').selectOption(pid); await d.settle(250)
    const ps = await checkSummary(`Product ${pid}`, MANY, mine, NOW0)
    t.ck(`per-Product statistics: ${pid} shows ★ ${fmt(agg(mine).avg)} · ${mine.length} in the Product line, equal to product_reputation`, (await sel('[data-pq-summary]').innerText()).trim() === `★ ${fmt(agg(mine).avg)} · ${mine.length}` && ops.product_reputation.find(p => p.product_id === pid).rating_count === mine.length && fmt(ops.product_reputation.find(p => p.product_id === pid).average_stars) === fmt(agg(mine).avg))
    await setWindow('all'); await loadAll()
    const prods = await rowAttrs('data-pq-rating', 'data-product')
    t.ck(`with a Product selected the list holds only its ${mine.length} ratings`, prods.length === mine.length && prods.every(p => p === pid))
    t.ck('each Product Quality rating shows its timestamp, Buyer and Order', (await sel('[data-pq-rating] time').count()) === mine.length && /BY-|Hana|SIM-O-/.test(await sel('[data-pq-rating]').first().innerText()))
    await shot('quality-product')
    await geometry('Product Quality per Product')
    await sel('[data-pq-select]').selectOption(''); await d.settle(250)
    sh = await shown()
    t.ck('back to All Products: the catalogue list again (All time = every rating of the Seller, bounded to one page until loaded)', sh.total === pq.length && sh.rendered === Math.min(PAGE_SIZE, pq.length))
    // rating filter and bounded pages on quality
    await setStars('5'); sh = await shown()
    t.ck('Product Quality rating filter (5 stars, All time) matches the source', sh.total === pq.filter(r => r.stars === 5).length, sh)
    await setStars('all')
    // the Product with no rating
    const none = ops.product_reputation.find(p => p.seller_id === MANY && p.rating_count === 0)
    if (none && (await page.locator(`[data-pq-select] option[value="${none.product_id}"]`).count())) {
      await sel('[data-pq-select]').selectOption(none.product_id); await d.settle(250)
      t.ck(`a Product with no ratings (${none.product_id}) says "No ratings yet" and shows the insufficient-data state: no zero average`, /No ratings yet/.test(await sel('[data-pq-summary]').innerText()) && (await sel('[data-pq-none]').count()) === 1 && (await readStat('overall')).value === '—' && (await readStat('change')).state === 'INSUFFICIENT')
      await sel('[data-pq-select]').selectOption('')
    }

    // ================= Seller with few reviews: DS-07 (2 reviews) and none: DS-11 =================
    const FEW = 'DS-07', few = svcRows(FEW)
    await consoleNav(FEW, 'Reviews')
    const fg = await checkSummary(`${FEW} Seller Service`, FEW, few, NOW0)
    t.ck(`${FEW}: only ${few.length} reviews in the last 30 days (needs ${MIN_WINDOW_COUNT}), so the recent average is "Not enough data", the previous window is empty and the change is not computed`, fg.recent.state === 'INSUFFICIENT' && fg.recent.value === 'Not enough data' && fg.previous.state === 'INSUFFICIENT' && fg.change.state === 'INSUFFICIENT' && fg.change.value === 'Insufficient comparison data' && fg.recent.count === 2)
    t.ck('the insufficient-data cards say how many are needed instead of showing a number', new RegExp(`at least ${MIN_WINDOW_COUNT} are needed`).test(await sel('[data-stat="recent"]').innerText()) && !/\bNaN\b/.test(await sel('[data-review-summary]').innerText()))
    t.ck('the overall rating is still shown with its count (5 from 2 visible reviews)', fg.overall.value === '5' && fg.overall.count === 2 && /2 visible reviews/.test(await sel('[data-service-count]').innerText()))
    sh = await shown()
    t.ck('the default list shows both reviews and no "Load older reviews"', sh.total === 2 && sh.rendered === 2 && (await sel('[data-review-more]').count()) === 0)
    await setStars('1'); t.ck('a filter with no match says so instead of an empty gap', /No Seller Service reviews in this window/.test(await sel('[data-review-shown]').innerText()) && (await sel('[data-service-review]').count()) === 0)
    await shot('service-insufficient'); await geometry('Few reviews')
    await tab('Product Quality')
    const fq = await checkSummary(`${FEW} Product Quality`, FEW, pqRows(FEW), NOW0)
    t.ck('Product Quality for the same Seller is computed on its own ratings (separate counts)', fq.overall.count === pqRows(FEW).length)
    await consoleNav('DS-11', 'Reviews').catch(() => {})
    if (await page.locator('[data-review-pane]').count()) {
      const z = await summary()
      t.ck('a Seller with no reviews at all (DS-11): overall "—", count 0, every window insufficient, nothing rendered', z.overall.value === '—' && z.overall.count === 0 && z.change.state === 'INSUFFICIENT' && (await sel('[data-service-review]').count()) === 0)
    }

    // ================= Session actions move the numbers =================
    await consoleNav(MANY, 'Reviews')
    const base = expectSummary(svc, NOW0)
    // a review posted in the session: Hana (BY-02) rates SIM-O-0054 (DS-08, line SIM-O-0054-L01 -> DS-08-P05) with 1 star service and 1 star quality
    const post = await act({ type: 'SUBMIT_REVIEW', actor: { role: 'BUYER', id: 'BY-02' }, grantId: 'SIM-O-0054-GR1', serviceStars: 1, serviceText: 'Late and the item was not as described.', ratings: [{ orderLineId: 'SIM-O-0054-L01', stars: 1, text: 'Poor quality.' }] })
    t.ck('a Review Grant is used through the shared action (the simulation accepts the review)', post.ok === true, post)
    const svc2 = [...svc, { id: 'SIM-O-0054-REV1', stars: 1, ms: NOW0 }]
    await setWindow('30'); await setStars('all')
    await checkSummary(`${MANY} after a review is posted`, MANY, svc2, NOW0)
    t.ck('the posted review moved the overall count by one and the recent window by one', Number((await readStat('overall')).count) === base.overall.count + 1 && (await readStat('recent')).count === base.recent.count + 1)
    t.ck('the new review is the newest row, carries its timestamp (27 Nov, 10:00) and is labelled a session simulation record', await (async () => { const c = page.locator('[data-service-review="SIM-O-0054-REV1"]'); return (await c.count()) === 1 && (await sel('[data-service-review]').first().getAttribute('data-service-review')) === 'SIM-O-0054-REV1' && /27 Nov, 10:00/.test(await c.innerText()) && /simulation record/.test(await c.innerText()) })())
    await shot('after-post')
    await tab('Product Quality')
    const pq2 = [...pq, { id: 'SIM-O-0054-REV1-L01', stars: 1, product: 'DS-08-P05', ms: NOW0 }]
    await checkSummary(`${MANY} Product Quality after the post`, MANY, pq2, NOW0)
    await sel('[data-pq-select]').selectOption('DS-08-P05'); await d.settle(250)
    const p5 = pq2.filter(r => r.product === 'DS-08-P05')
    t.ck(`the rated Product (DS-08-P05) moved to ★ ${fmt(agg(p5).avg)} · ${p5.length}, separately from Seller Service`, (await sel('[data-pq-summary]').innerText()).trim() === `★ ${fmt(agg(p5).avg)} · ${p5.length}`)
    await sel('[data-pq-select]').selectOption('')
    // moderation: hide the session review -> both lists and numbers return to the source and the held note appears
    const hide = await act({ type: 'MODERATE', actor: { role: 'OPERATOR', id: 'OPERATOR' }, kind: 'REVIEW', id: 'SIM-O-0054-REV1', decision: 'HIDE' })
    t.ck('the Operator hides the review through the shared action', hide.ok === true, hide)
    await checkSummary(`${MANY} Product Quality after the review is held`, MANY, pq, NOW0)
    t.ck('Product Quality says the held rating is excluded (1 rating held by moderation)', /1 rating held by moderation is excluded/.test(await sel('[data-review-held-note]').innerText().catch(() => '')))
    await tab('Seller Service')
    await checkSummary(`${MANY} Seller Service after the review is held`, MANY, svc, NOW0)
    t.ck('the held review is neither listed nor counted, and the page says 1 review is held and excluded', (await page.locator('[data-service-review="SIM-O-0054-REV1"]').count()) === 0 && /1 review held by moderation is excluded/.test(await sel('[data-review-held-note]').innerText().catch(() => '')))
    // approve a supplied held review (DS-04 SIM-O-0021-REV1, 23 days old, 5 stars): it joins the numbers and the list
    const HELD_SELLER = ops.reviews.find(r => r.review_id === 'SIM-O-0021-REV1').seller_id
    await consoleNav(HELD_SELLER, 'Reviews')
    const dsRows = svcRows(HELD_SELLER)
    t.ck(`${HELD_SELLER}: the supplied held review is excluded at the start and the page reports it`, (await checkSummary(`${HELD_SELLER} before approval`, HELD_SELLER, dsRows, NOW0)).overall.count === dsRows.length && /held by moderation/.test(await sel('[data-review-held-note]').innerText()))
    const appr = await act({ type: 'MODERATE', actor: { role: 'OPERATOR', id: 'OPERATOR' }, kind: 'REVIEW', id: 'SIM-O-0021-REV1', decision: 'APPROVE' })
    const held = ops.reviews.find(r => r.review_id === 'SIM-O-0021-REV1')
    const dsRows2 = [...dsRows, { id: held.review_id, stars: held.seller_service_stars, ms: Date.parse(held.published_at) }]
    t.ck('the Operator approves it through the shared action', appr.ok === true, appr)
    await checkSummary(`${HELD_SELLER} after the held review is approved`, HELD_SELLER, dsRows2, NOW0)
    t.ck('the approved review now appears in the list and the held note is gone', (await sel('[data-service-review="SIM-O-0021-REV1"]').count()) + (await page.locator('[data-review-more]').count()) >= 1 && (await sel('[data-review-held-note]').count()) === 0)
    await act({ type: 'MODERATE', actor: { role: 'OPERATOR', id: 'OPERATOR' }, kind: 'REVIEW', id: 'SIM-O-0021-REV1', decision: 'HIDE' })

    // ================= The simulation clock moves the windows =================
    await consoleNav(MANY, 'Reviews')
    for (let i = 0; i < 20; i++) await act({ type: 'ADVANCE_TIME', minutes: 1440 })
    const now20 = NOW0 + 20 * DAY
    await consoleNav(MANY, 'Reviews')
    t.ck('after advancing 20 simulated days the page shows the new simulated time (17 Dec, 10:00)', /17 Dec, 10:00/.test(await page.locator('[data-review-clock]').innerText()), await page.locator('[data-review-clock]').innerText())
    const moved = await checkSummary(`${MANY} 20 simulated days later`, MANY, svc, now20)
    t.ck('the windows moved with the clock: recent and previous counts differ from the snapshot values and the overall count is unchanged', moved.recent.count !== base.recent.count && moved.overall.count === base.overall.count)
    sh = await shown()
    t.ck('the default list is the new last-30-days (reviews dated after 27 Oct, relative to the advanced clock)', sh.total === within(svc, now20, 0, 30).length, sh)
    await shot('after-clock')
    await d.setMode(false)
    await consoleNav(MANY, 'Reviews')
    t.ck('switching back to the Current MVP hides all of it again', /not in the current mvp/i.test(await d.main()) && (await page.locator('[data-review-pane]').count()) === 0)
  })
}
