// REVIEW-UX-02 (FR-039): the review list pages by exactly 15 and the older-reviews expansion, the all-time star distribution, and the summary figures
// reconciled with an INDEPENDENT computation (plain arithmetic over the fixture, never the module). `node tests/unit/review-ux02.mjs`
import { SNAPSHOT } from '../../src/simulation/clock.ts'
import { DAY_MS, PAGE_SIZE, distribution, forProduct, listView, summarize, unweightedProductMean } from '../../src/simulation/review-stats.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 300)}`); ok ? pass++ : fail++ }
const NOW = Date.parse(SNAPSHOT), HOUR = 3600000
const iso = ms => new Date(ms + 3 * HOUR).toISOString().slice(0, 19) + '+03:00'
// n ratings, one every `step` ms back from now (newest first), stars cycling 5,3,1,4,2
const make = (n, step = HOUR, from = 0) => Array.from({ length: n }, (_, i) => ({ id: 'r' + String(i + from).padStart(3, '0'), stars: 5 - (((i + from) * 2) % 5), at: iso(NOW - (i + from) * step) }))
const o = (p = {}) => ({ window: '30', stars: 'all', sort: 'newest', pages: 1, older: 0, ...p })

ck('page size is 15', PAGE_SIZE === 15)

// --- append by exactly 15 until exhausted, for 0, 14, 15, 16, 30, 31, 47 ---
for (const n of [0, 14, 15, 16, 30, 31, 47]) {
  const items = make(n)
  const expected = [...items] // already newest first
  const seen = [], steps = []
  let pages = 1, v = listView(items, NOW, o())
  steps.push(v.rows.length)
  for (let guard = 0; v.remaining > 0 && guard < 10; guard++) { const before = v.rows.length; pages++; v = listView(items, NOW, o({ pages })); steps.push(v.rows.length - before) }
  seen.push(...v.rows.map(r => r.id))
  const first = Math.min(15, n), wantSteps = n === 0 ? [0] : [first, ...Array.from({ length: Math.ceil(n / 15) - 1 }, (_, k) => Math.min(15, n - 15 * (k + 1)))]
  ck(`${n} ratings: first page ${first}, each append adds exactly 15 or the remainder (${wantSteps.join('+')}), then remaining 0 (button hidden)`, steps.join() === wantSteps.join() && v.remaining === 0 && v.total === n, { steps, wantSteps })
  ck(`${n} ratings: the final list equals the full ordered list: no duplicate, no skip`, seen.join() === expected.map(r => r.id).join() && new Set(seen).size === n)
  ck(`${n} ratings: each page is a prefix of the next (append only, nothing above moves)`, Array.from({ length: Math.max(0, pages - 1) }, (_, k) => k + 1).every(p => { const a = listView(items, NOW, o({ pages: p })).rows, b = listView(items, NOW, o({ pages: p + 1 })).rows; return a.every((r, i) => r.id === b[i].id) }))
}

// --- the exact boundaries of the button ---
{
  const b = n => { const v = listView(make(n), NOW, o()); return { rows: v.rows.length, remaining: v.remaining } }
  ck('14 -> 14 shown, no Load more; 15 -> 15 shown, no Load more; 16 -> 15 shown, 1 remaining', JSON.stringify([b(14), b(15), b(16)]) === JSON.stringify([{ rows: 14, remaining: 0 }, { rows: 15, remaining: 0 }, { rows: 15, remaining: 1 }]))
  ck('30 -> two pages exactly (15 remaining after page 1, 0 after page 2); 31 -> 1 remaining after page 2', listView(make(30), NOW, o()).remaining === 15 && listView(make(30), NOW, o({ pages: 2 })).remaining === 0 && listView(make(31), NOW, o({ pages: 2 })).remaining === 1)
  ck('pages beyond the end never invent rows (31 ratings, 9 pages -> 31)', listView(make(31), NOW, o({ pages: 9 })).rows.length === 31)
}

// --- the same paging under filter and sort ---
{
  const items = make(47)
  const fives = items.filter(i => i.stars === 5) // 10 of 47
  const v = listView(items, NOW, o({ stars: 5 }))
  ck(`a rating filter pages within its own matches (${fives.length} five-star) and reports them all`, v.total === fives.length && v.rows.length === Math.min(15, fives.length))
  const all = []; let p = 1, lv
  do { lv = listView(items, NOW, o({ sort: 'lowest', pages: p++ })) } while (lv.remaining > 0)
  all.push(...lv.rows)
  ck('Lowest rated with appends: stars never decrease down the whole appended list and every rating appears once', all.every((r, i) => i === 0 || all[i - 1].stars <= r.stars) && new Set(all.map(r => r.id)).size === 47)
}

// --- older-reviews expansion: next 15 dated before the window, filters kept, newest first ---
{
  // 20 ratings inside the last 30 days (one a day, ages 0..19 d), then the EXACT boundary (30 d), then 40 older ones (31..70 d)
  const inside = Array.from({ length: 20 }, (_, i) => ({ id: 'in' + String(i).padStart(2, '0'), stars: 5 - ((i * 2) % 5), at: iso(NOW - i * DAY_MS) }))
  const edge = { id: 'edge', stars: 4, at: iso(NOW - 30 * DAY_MS) }
  const old = Array.from({ length: 40 }, (_, i) => ({ id: 'old' + String(i).padStart(2, '0'), stars: 5 - ((i * 2) % 5), at: iso(NOW - (31 + i) * DAY_MS) }))
  const items = [...old, edge, ...inside].reverse()
  let v = listView(items, NOW, o({ older: 3 }))
  ck('while the window still has more (20 > 15), no older ratings are shown even if asked', v.remaining === 5 && v.older.rows.length === 0 && v.older.total === 41)
  v = listView(items, NOW, o({ pages: 2 }))
  ck('window exhausted: 41 older eligible ratings are available, none shown yet; the scope boundary is exactly 30 days before now', v.remaining === 0 && v.older.total === 41 && v.older.rows.length === 0 && v.older.before === NOW - 30 * DAY_MS)
  v = listView(items, NOW, o({ pages: 2, older: 1 }))
  ck('first older step: exactly 15, starting with the rating exactly 30 days old (outside the 30-day window), newest first', v.older.rows.length === 15 && v.older.rows[0].id === 'edge' && v.older.rows[1].id === 'old00' && v.older.remaining === 26)
  ck('no older rating is also in the window list (disjoint) and the window list is unchanged by the older steps', !v.older.rows.some(r => v.rows.some(w => w.id === r.id)) && v.rows.map(r => r.id).join() === listView(items, NOW, o({ pages: 2 })).rows.map(r => r.id).join())
  const v2 = listView(items, NOW, o({ pages: 2, older: 2 })), v3 = listView(items, NOW, o({ pages: 2, older: 3 }))
  ck('older steps: 15 -> 30 -> 41 (the remaining 11), then remaining 0 (the button goes away); each step is a prefix of the next', v2.older.rows.length === 30 && v3.older.rows.length === 41 && v3.older.remaining === 0 && v.older.rows.every((r, i) => r.id === v2.older.rows[i].id) && v2.older.rows.every((r, i) => r.id === v3.older.rows[i].id))
  ck('every older rating is dated at or before the boundary and they run newest first', v3.older.rows.every((r, i) => Date.parse(r.at) <= NOW - 30 * DAY_MS && (i === 0 || Date.parse(v3.older.rows[i - 1].at) >= Date.parse(r.at))))
  const f = listView(items, NOW, o({ stars: 5, older: 1 }))
  ck('the rating filter is kept in the older expansion (5 stars only)', f.older.rows.length > 0 && f.older.rows.every(r => r.stars === 5) && f.older.total === [...old, edge].filter(r => r.stars === 5).length)
  ck('the older order does not follow a rating sort (append only): Highest rated keeps the older steps newest first', listView(items, NOW, o({ sort: 'highest', pages: 2, older: 1 })).older.rows.map(r => r.id).join() === v.older.rows.map(r => r.id).join())
  ck('All time has no older expansion (nothing is outside it)', listView(items, NOW, o({ window: 'all', pages: 9, older: 2 })).older.total === 0 && listView(items, NOW, o({ window: 'all' })).older.before === null)
  ck('a reset (pages 1, older 0, as on every filter/period/Product change) is the first page again', listView(items, NOW, o()).rows.length === 15 && listView(items, NOW, o()).older.rows.length === 0)
  const z = listView([], NOW, o({ older: 1 }))
  ck('0 ratings: nothing listed, no Load more, no older expansion', z.total === 0 && z.remaining === 0 && z.older.total === 0)
}

// --- distribution and summary, reconciled by hand ---
{
  // 6 recent ratings (ages 1..6 days): 5,5,4,3,1,2 -> mean 20/6; 4 prior ratings (ages 31..34 days): 4,4,3,1 -> mean 3; 2 older (90 d): 5,5
  const rows = [[5, 1], [5, 2], [4, 3], [3, 4], [1, 5], [2, 6], [4, 31], [4, 32], [3, 33], [1, 34], [5, 90], [5, 91]].map(([stars, d], i) => ({ id: 'x' + i, stars, at: iso(NOW - d * DAY_MS) }))
  const s = summarize(rows, NOW)
  const sum = rows.reduce((a, r) => a + r.stars, 0)
  ck(`all-time average is the mean of the 12 individual ratings (${sum}/12) and counts 12`, s.overall.count === 12 && Math.abs(s.overall.average - sum / 12) < 1e-12)
  ck('current 30 days: 6 ratings, mean 20/6; prior 30 days: 4 ratings, mean 3', s.recent.count === 6 && Math.abs(s.recent.average - 20 / 6) < 1e-12 && s.previous.count === 4 && s.previous.average === 3)
  ck('change = round(3.33) - round(3.00) = +0.33, UP', s.change.state === 'UP' && s.change.delta === 0.33, s.change)
  const d = distribution(rows)
  ck('distribution 5..1 counts 4,3,2,1,2 (by hand) and sums to 12', d.map(x => x.stars).join() === '5,4,3,2,1' && d.map(x => x.count).join() === '4,3,2,1,2' && d.reduce((a, x) => a + x.count, 0) === 12 && Math.abs(d.reduce((a, x) => a + x.share, 0) - 1) < 1e-12)
  ck('distribution of no ratings is all zero (no division by zero)', distribution([]).every(x => x.count === 0 && x.share === 0))
  ck('the summary takes no list options: the same ratings give the same summary whatever the list shows (independent of filters and pages)', JSON.stringify(summarize(rows, NOW)) === JSON.stringify(s) && listView(rows, NOW, o({ stars: 1 })).filtered.average === 1)
  const noPrior = summarize(rows.filter(r => Date.parse(r.at) > NOW - 30 * DAY_MS), NOW)
  ck('no prior data -> change INSUFFICIENT (the screen says "Insufficient comparison data"), delta null', noPrior.change.state === 'INSUFFICIENT' && noPrior.change.delta === null && noPrior.previous.count === 0)
  const down = summarize([[1, 1], [2, 2], [1, 3], [5, 31], [5, 32], [4, 33]].map(([stars, dd], i) => ({ id: 'y' + i, stars, at: iso(NOW - dd * DAY_MS) })), NOW)
  ck('change DOWN: recent 4/3 = 1.33 against prior 14/3 = 4.67 -> -3.34 (from the rounded figures the screen shows)', down.change.state === 'DOWN' && down.change.delta === -3.34, down.change)
  // weighting: Product A has 1 rating (5), Product B has 3 (1,1,1): catalogue = 8/4 = 2, NOT (5 + 1) / 2 = 3
  const q = [{ id: 'a', stars: 5, productId: 'A' }, { id: 'b1', stars: 1, productId: 'B' }, { id: 'b2', stars: 1, productId: 'B' }, { id: 'b3', stars: 1, productId: 'B' }].map(x => ({ ...x, at: iso(NOW - DAY_MS) }))
  ck('catalogue average = mean of individual ratings (2), never the average of Product averages (3)', summarize(q, NOW).overall.average === 2 && unweightedProductMean(q) === 3 && summarize(forProduct(q, 'B'), NOW).overall.average === 1)
}

console.log(`\nreview-ux02: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
