// REVIEWS-001 (FR-031): the pure review-management derivation (src/simulation/review-stats.ts) on synthetic fixtures (date boundaries, ineligible exclusion,
// Seller Service vs Product Quality separation, insufficient data, catalogue-wide weighting, pagination, filters, sorting) and on the supplied marketplace
// dataset for all 23 Sellers, reconciled against the RAW source rows (operations.json), never against the module itself. `node tests/unit/review-stats.mjs`
import { readFileSync } from 'node:fs'
import { buildWorld, seedState } from '../../src/simulation/orders.ts'
import { SNAPSHOT } from '../../src/simulation/clock.ts'
import {
  DAY_MS, MIN_WINDOW_COUNT, PAGE_SIZE, WINDOWS, forProduct, heldQualityCount, heldServiceCount, inRange, listView, productStats, qualityItems, serviceItems, simNow, summarize, unweightedProductMean,
} from '../../src/simulation/review-stats.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 300)}`); ok ? pass++ : fail++ }
const json = f => JSON.parse(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'))
const near = (a, b) => a === b || (a !== null && b !== null && Math.abs(a - b) < 1e-9)

// ---------------- synthetic fixtures ----------------
const NOW = Date.parse(SNAPSHOT)
const iso = ms => new Date(ms + 3 * 3600000).toISOString().slice(0, 19) + '+03:00' // +03:00 wall time; whole seconds only, so the boundary cases are exact
const at = ageMs => iso(NOW - ageMs)
const item = (id, stars, ageMs) => ({ id, stars, at: at(ageMs) })

ck('constants: minimum 3 per window, page size 15 (REVIEW-UX-02), windows 30/60/90/all', MIN_WINDOW_COUNT === 3 && PAGE_SIZE === 15 && WINDOWS.map(w => w.key).join() === '30,60,90,all')
ck('simNow is the snapshot plus the advanced minutes', simNow({ now: 0 }) === NOW && simNow({ now: 90 }) === NOW + 90 * 60000)

// --- date boundaries: window of N days = age in [0, N days); recent 0..30, previous 30..60 ---
{
  const items = [
    item('a-0', 5, 0), item('a-29d23h', 5, 30 * DAY_MS - 3600000), item('a-30d-1s', 5, 30 * DAY_MS - 1000), item('a-30d', 1, 30 * DAY_MS), item('a-30d+1s', 1, 30 * DAY_MS + 1000),
    item('a-59d', 1, 59 * DAY_MS), item('a-60d-1s', 1, 60 * DAY_MS - 1000), item('a-60d', 3, 60 * DAY_MS), item('a-90d', 3, 90 * DAY_MS), item('future', 2, -1000),
  ]
  const ids = (a, b) => inRange(items, NOW, a, b).map(i => i.id).sort().join()
  ck('recent window: now and 1 second short of 30 days are in; exactly 30 days is out', ids(0, 30) === 'a-0,a-29d23h,a-30d-1s', ids(0, 30))
  ck('previous window: exactly 30 days is IN (no gap), 1 second short of 60 days is in, exactly 60 days is OUT (no overlap)', ids(30, 60) === 'a-30d,a-30d+1s,a-59d,a-60d-1s', ids(30, 60))
  ck('a rating dated after the simulation clock is in no window', !ids(0, null).includes('future'))
  const view = w => listView(items, NOW, { window: w, stars: 'all', sort: 'newest', pages: 9 }).rows.map(i => i.id)
  ck('selectable windows use the same rule: 30 days excludes exactly 30 days, 60 days includes it but not exactly 60, 90 days excludes exactly 90, All time includes all past ratings', view('30').length === 3 && view('60').includes('a-30d') && !view('60').includes('a-60d') && view('90').includes('a-60d') && !view('90').includes('a-90d') && view('all').length === 9, [view('30').length, view('60').length, view('90').length, view('all').length])
  const s = summarize(items, NOW)
  ck('summary: overall counts every past rating (9), recent 3 and previous 4 by the boundary rule; the future one is not counted anywhere', s.overall.count === 9 && s.recent.count === 3 && s.previous.count === 4)
  ck('summary: recent average is 5 (3 ratings, the minimum), previous average 1', s.recent.average === 5 && s.previous.average === 1 && s.recent.sufficient && s.previous.sufficient)
  ck('summary: change is +4 UP (recent 5 against previous 1)', s.change.state === 'UP' && s.change.delta === 4, s.change)
}

// --- insufficient data ---
{
  const two = summarize([item('1', 5, DAY_MS), item('2', 4, 2 * DAY_MS)], NOW)
  ck('2 ratings in the recent window: count 2, NO average (null), insufficient', two.recent.count === 2 && two.recent.average === null && !two.recent.sufficient)
  ck('the overall average is still shown for 2 ratings (4.5 from 2), only the 30-day windows need the minimum', two.overall.count === 2 && two.overall.average === 4.5)
  ck('change is INSUFFICIENT with no delta when either window is below the minimum', two.change.state === 'INSUFFICIENT' && two.change.delta === null)
  const three = summarize([item('1', 5, DAY_MS), item('2', 4, 2 * DAY_MS), item('3', 3, 3 * DAY_MS), item('p1', 4, 40 * DAY_MS), item('p2', 4, 41 * DAY_MS)], NOW)
  ck('exactly 3 recent ratings are enough (average 4); 2 previous are not: change stays INSUFFICIENT', three.recent.sufficient && three.recent.average === 4 && !three.previous.sufficient && three.previous.average === null && three.change.state === 'INSUFFICIENT')
  const empty = summarize([], NOW)
  ck('no ratings at all: count 0, null averages, INSUFFICIENT (never a zero average)', empty.overall.count === 0 && empty.overall.average === null && empty.recent.average === null && empty.change.state === 'INSUFFICIENT')
  const mk = (rs, ps) => [...rs.map((n, i) => item('r' + i, n, (i + 1) * DAY_MS)), ...ps.map((n, i) => item('p' + i, n, (31 + i) * DAY_MS))]
  ck('change UP when recent beats previous (+0.67), DOWN when it trails, FLAT when equal', summarize(mk([5, 5, 4], [4, 4, 4]), NOW).change.state === 'UP' && summarize(mk([5, 5, 4], [4, 4, 4]), NOW).change.delta === 0.67 && summarize(mk([3, 3, 3], [4, 4, 4]), NOW).change.state === 'DOWN' && summarize(mk([4, 4, 4], [4, 4, 4]), NOW).change.state === 'FLAT' && summarize(mk([4, 4, 4], [4, 4, 4]), NOW).change.delta === 0)
}

// --- a minimal world and state: ineligible exclusion and Service vs Quality separation ---
const W = { products: { 'S1-P1': { sellerId: 'S1' }, 'S1-P2': { sellerId: 'S1' }, 'S1-P3': { sellerId: 'S1' }, 'S2-P1': { sellerId: 'S2' } } }
const rev = (id, seller, stars, ageMs, visibility = 'PUBLISHED') => ({ id, grantId: id + 'g', orderId: 'O-' + id, buyerId: 'BY-01', sellerId: seller, basis: 'FINAL_HANDOFF', stars, text: '', publishedAt: at(ageMs), visibility, moderationNote: null, seeded: true })
const rat = (id, reviewId, productId, stars) => ({ id, reviewId, orderLineId: id + 'l', productId, stars, text: '' })
const state = (reviews, ratings, now = 0) => ({ now, reviews: Object.fromEntries(reviews.map(r => [r.id, r])), ratings: Object.fromEntries(ratings.map(r => [r.id, r])) })
{
  const s = state(
    [rev('R1', 'S1', 5, DAY_MS), rev('R2', 'S1', 4, 2 * DAY_MS), rev('R3', 'S1', 1, 3 * DAY_MS, 'HIDDEN_MODERATION'), rev('R4', 'S1', 3, -DAY_MS), rev('R5', 'S2', 2, DAY_MS)],
    [rat('R1-a', 'R1', 'S1-P1', 1), rat('R2-a', 'R2', 'S1-P1', 2), rat('R3-a', 'R3', 'S1-P2', 5), rat('R4-a', 'R4', 'S1-P1', 5), rat('R5-a', 'R5', 'S2-P1', 3)])
  const sv = serviceItems(s, 'S1'), q = qualityItems(W, s, 'S1')
  ck('moderated (held) and future-dated reviews are excluded from Seller Service: only R1 and R2 remain', sv.map(i => i.id).sort().join() === 'R1,R2')
  ck('ratings inside a held or future-dated review are excluded from Product Quality, and another Seller\'s ratings are never included', q.map(i => i.id).sort().join() === 'R1-a,R2-a')
  ck('held reviews and held ratings are reported as counts only (1 and 1)', heldServiceCount(s, 'S1') === 1 && heldQualityCount(W, s, 'S1') === 1 && heldServiceCount(s, 'S2') === 0)
  ck('Seller Service and Product Quality are separate: service stars 5,4 (mean 4.5) while the same reviews\' Product ratings are 1,2 (mean 1.5)', summarize(sv, NOW).overall.average === 4.5 && summarize(q, NOW).overall.average === 1.5)
  ck('each list has its own ids (review ids vs rating ids) and Quality items carry the Product, Service items do not', sv.every(i => !('productId' in i)) && q.every(i => i.productId === 'S1-P1'))
  // moderating one more review changes both numbers; approving the held one brings it back
  const hidden = { ...s, reviews: { ...s.reviews, R1: { ...s.reviews.R1, visibility: 'HIDDEN_MODERATION' } } }
  ck('hiding R1 in the session removes its service rating AND its Product ratings (service 4, quality 2)', summarize(serviceItems(hidden, 'S1'), NOW).overall.average === 4 && summarize(qualityItems(W, hidden, 'S1'), NOW).overall.average === 2)
  const adv = { ...s, now: 4 * 1440 }
  ck('advancing the simulation clock past a future-dated review makes it eligible (R4 now counts)', serviceItems(adv, 'S1').map(i => i.id).sort().join() === 'R1,R2,R4')
}

// --- catalogue-wide Product Quality from individual ratings, not the mean of Product averages ---
{
  const s = state([rev('R1', 'S1', 5, DAY_MS)], [rat('a1', 'R1', 'S1-P1', 5), rat('b1', 'R1', 'S1-P2', 1), rat('b2', 'R1', 'S1-P2', 1), rat('b3', 'R1', 'S1-P2', 1), rat('b4', 'R1', 'S1-P2', 1)])
  const q = qualityItems(W, s, 'S1')
  const overall = summarize(q, NOW).overall
  ck('fixture: P1 has one 5-star rating (average 5), P2 has four 1-star ratings (average 1)', productStats(q).map(p => `${p.productId}:${p.count}:${p.average}`).join() === 'S1-P1:1:5,S1-P2:4:1')
  ck('catalogue Product Quality = 9 / 5 = 1.8 over 5 individual ratings', overall.count === 5 && near(overall.average, 1.8), overall)
  ck('the unweighted mean of the Product averages would be 3 and is NOT what the catalogue shows', unweightedProductMean(q) === 3 && !near(overall.average, unweightedProductMean(q)))
  ck('per-Product statistics are separate: P2 alone is 1 from 4, P1 alone is 5 from 1', summarize(forProduct(q, 'S1-P2'), NOW).overall.average === 1 && summarize(forProduct(q, 'S1-P2'), NOW).overall.count === 4 && summarize(forProduct(q, 'S1-P1'), NOW).overall.average === 5)
  const recent = summarize(q, NOW)
  ck('the catalogue 30-day window is also weighted by ratings (5 ratings, below nothing: 1.8) and P2 alone has 4 recent', recent.recent.count === 5 && near(recent.recent.average, 1.8) && summarize(forProduct(q, 'S1-P2'), NOW).recent.count === 4)
}

// --- pagination, filters, sorting ---
{
  const items = Array.from({ length: 32 }, (_, i) => item('i' + String(i).padStart(2, '0'), (i % 5) + 1, (i + 1) * DAY_MS)) // REVIEW-UX-02: 32 so three pages of 15 are needed
  const o = (p = {}) => ({ window: 'all', stars: 'all', sort: 'newest', pages: 1, ...p })
  const v1 = listView(items, NOW, o()), v2 = listView(items, NOW, o({ pages: 2 })), v3 = listView(items, NOW, o({ pages: 3 }))
  ck('page 1 renders exactly PAGE_SIZE (15) of 32 and reports 17 more', v1.rows.length === 15 && v1.total === 32 && v1.remaining === 17)
  ck('page 2 renders 30 (remaining 2); page 3 renders all 32 (remaining 0); never more than pages x 15', v2.rows.length === 30 && v2.remaining === 2 && v3.rows.length === 32 && v3.remaining === 0)
  ck('"Load older" extends the same ordered list (page 1 is a prefix of page 2)', v1.rows.every((r, i) => r.id === v2.rows[i].id))
  ck('a pages value below 1 is treated as 1 (bounded)', listView(items, NOW, o({ pages: 0 })).rows.length === 15 && listView(items, NOW, o({ pages: -4 })).rows.length === 15)
  ck('default newest-first order is by timestamp (i00 is the newest)', v3.rows[0].id === 'i00' && v3.rows[31].id === 'i31')
  ck('oldest-first reverses it', listView(items, NOW, o({ sort: 'oldest', pages: 3 })).rows.map(r => r.id).join() === [...v3.rows].reverse().map(r => r.id).join())
  const hi = listView(items, NOW, o({ sort: 'highest', pages: 3 })).rows, lo = listView(items, NOW, o({ sort: 'lowest', pages: 3 })).rows
  ck('highest rated: stars never increase down the list, ties newest first', hi.every((r, i) => i === 0 || hi[i - 1].stars > r.stars || (hi[i - 1].stars === r.stars && Date.parse(hi[i - 1].at) > Date.parse(r.at))))
  ck('lowest rated: stars never decrease down the list, ties newest first', lo.every((r, i) => i === 0 || lo[i - 1].stars < r.stars || (lo[i - 1].stars === r.stars && Date.parse(lo[i - 1].at) > Date.parse(r.at))))
  for (const n of [1, 2, 3, 4, 5]) {
    const want = items.filter(i => i.stars === n).length, v = listView(items, NOW, o({ stars: n, pages: 9 }))
    ck(`rating filter ${n}: ${want} ratings, all ${n} stars, filtered average ${n}`, v.total === want && v.rows.every(r => r.stars === n) && v.filtered.average === n)
  }
  ck('window and rating filter combine (30 days, 5 stars): the 30-day window keeps the 29 ratings 1..29 days old, and of them the 5-star ones', listView(items, NOW, o({ window: '30', stars: 5, pages: 9 })).total === items.filter((i, k) => i.stars === 5 && k < 29).length)
  const tie = [{ id: 'b', stars: 4, at: at(DAY_MS) }, { id: 'a', stars: 4, at: at(DAY_MS) }]
  ck('an identical timestamp falls back to the id, so the order is deterministic', listView(tie, NOW, o()).rows.map(r => r.id).join() === 'a,b')
}

// ---------------- the supplied dataset: all 23 Sellers against the RAW rows ----------------
{
  const ops = json('src/marketplace/data/operations.json'), cat = json('src/marketplace/data/catalogue.json')
  const w = buildWorld(ops, cat), seed = seedState(ops)
  const ownerOfProduct = Object.fromEntries(cat.products.map(p => [p.product_id, p.seller_id]))
  const sellers = cat.sellers.map(s => s.seller_id)
  ck('the dataset has 23 Sellers, 119 reviews and the ratings table', sellers.length === 23 && ops.reviews.length === 119 && ops.product_ratings.length > 0)
  const pubAt = r => Date.parse(r.published_at)
  const shifts = [0, 20 * 1440, 45 * 1440, 70 * 1440] // the simulation clock at the snapshot and advanced by 20, 45 and 70 days
  let checked = 0, bad = []
  let diverging = 0
  for (const shift of shifts) {
    const now = NOW + shift * 60000, st = { ...seed, now: shift }
    for (const sid of sellers) {
      const rr = ops.reviews.filter(r => r.seller_id === sid && r.visibility === 'PUBLISHED' && pubAt(r) <= now)
      const ok = new Set(rr.map(r => r.review_id))
      const pr = ops.product_ratings.filter(p => ok.has(p.review_id) && ownerOfProduct[p.product_id] === sid)
      const raw = (rows, stars, from, to) => { const xs = rows.filter(r => { const a = now - pubAt(rows === rr ? r : ops.reviews.find(x => x.review_id === r.review_id)); return a >= from * DAY_MS && (to === null || a < to * DAY_MS) }).map(stars); return { count: xs.length, avg: xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null } }
      const sv = summarize(serviceItems(st, sid), now), qs = qualityItems(w, st, sid), qv = summarize(qs, now)
      const svc = [raw(rr, r => r.seller_service_stars, 0, null), raw(rr, r => r.seller_service_stars, 0, 30), raw(rr, r => r.seller_service_stars, 30, 60)]
      const pq = [raw(pr, p => p.product_quality_stars, 0, null), raw(pr, p => p.product_quality_stars, 0, 30), raw(pr, p => p.product_quality_stars, 30, 60)]
      const cmp = (m, r, win) => m.count === r.count && near(win ? (r.count >= MIN_WINDOW_COUNT ? r.avg : null) : r.avg, m.average)
      const good = cmp(sv.overall, svc[0]) && cmp(sv.recent, svc[1], true) && cmp(sv.previous, svc[2], true) && cmp(qv.overall, pq[0]) && cmp(qv.recent, pq[1], true) && cmp(qv.previous, pq[2], true)
        && serviceItems(st, sid).length === rr.length && qs.length === pr.length
      checked++; if (!good) bad.push([shift, sid])
      if (shift === 0) {
        const rep = ops.seller_reputation.find(r => r.seller_id === sid)
        if (!(sv.overall.count === rep.published_service_reviews && near(sv.overall.average === null ? null : Number(sv.overall.average.toFixed(2)), rep.service_rating) && qv.overall.count === rep.product_rating_count && near(qv.overall.average === null ? null : Number(qv.overall.average.toFixed(2)), rep.product_rating_mean))) bad.push(['reputation', sid])
        const un = unweightedProductMean(qs)
        if (un !== null && qv.overall.average !== null && Math.abs(un - qv.overall.average) > 1e-9) diverging++
        // per-Product statistics against product_reputation
        for (const ps of productStats(qs)) { const pp = ops.product_reputation.find(p => p.product_id === ps.productId); if (!(pp.rating_count === ps.count && near(Number(ps.average.toFixed(2)), pp.average_stars))) bad.push(['product', ps.productId]) }
      }
    }
  }
  ck(`all 23 Sellers x 4 clock positions (${checked}): overall, recent 30, previous 30 count and average (Service and Quality) equal the raw source rows`, checked === 92 && bad.length === 0, bad.slice(0, 5))
  ck('at the snapshot every Seller\'s overall count/average equals seller_reputation and every rated Product equals product_reputation (bad list empty above)', bad.length === 0)
  ck(`the real catalogue figure differs from the unweighted mean of Product averages for ${diverging} Sellers (weighting matters on the supplied data)`, diverging > 0, diverging)
  // filter / pagination reconcile with the raw rows for a Seller with many reviews and one with few
  const many = 'DS-08', few = 'DS-07'
  const sItems = serviceItems(seed, many)
  const raw30 = ops.reviews.filter(r => r.seller_id === many && r.visibility === 'PUBLISHED' && NOW - pubAt(r) < 30 * DAY_MS)
  const lv = listView(sItems, NOW, { window: '30', stars: 'all', sort: 'newest', pages: 1 })
  ck(`${many}: default 30-day list has ${raw30.length} reviews, page 1 shows ${Math.min(PAGE_SIZE, raw30.length)} newest first, rest reachable`, lv.total === raw30.length && lv.rows.length === Math.min(PAGE_SIZE, raw30.length) && lv.rows[0].id === raw30.sort((a, b) => pubAt(b) - pubAt(a))[0].review_id && lv.remaining === Math.max(0, raw30.length - PAGE_SIZE), lv.total)
  for (const n of [1, 2, 3, 4, 5]) { const want = ops.reviews.filter(r => r.seller_id === many && r.visibility === 'PUBLISHED' && r.seller_service_stars === n).length; ck(`${many}: all-time ${n}-star filter has ${want} reviews as in the source`, listView(sItems, NOW, { window: 'all', stars: n, sort: 'newest', pages: 9 }).total === want) }
  const fv = summarize(serviceItems(seed, few), NOW)
  ck(`${few}: only ${ops.reviews.filter(r => r.seller_id === few).length} reviews, so the 30-day averages are insufficient and the change is not computed`, fv.recent.average === null && fv.previous.average === null && fv.change.state === 'INSUFFICIENT' && fv.overall.count === 2)
  const dsRev = ops.reviews.filter(r => r.visibility !== 'PUBLISHED')
  ck('the 4 reviews held by moderation are in no Seller\'s list or count at the snapshot', dsRev.length === 4 && dsRev.every(r => !serviceItems(seed, r.seller_id).some(i => i.id === r.review_id) && !qualityItems(w, seed, r.seller_id).some(i => i.review.id === r.review_id)) && dsRev.reduce((n, r) => n + (heldServiceCount(seed, r.seller_id) > 0 ? 1 : 0), 0) >= 1)
}

console.log(`\nreview-stats: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
