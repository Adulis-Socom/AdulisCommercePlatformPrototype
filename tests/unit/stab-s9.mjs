// Batch S9 of PROTO-STABILIZATION-001, no browser. `node tests/unit/stab-s9.mjs`
//   SAVED-FIX-01: saved times, newest-first order with a deterministic tie-break, re-add = new time, no duplicates, Recently saved across Collections
//     (latest save wins), the Saved screen Collection order, stored times survive normalisation; fixture times come from the source (never invented).
//   STAB-006: the canonical daily rows reconcile with the weekly rows, exact day boundaries, clipped weeks, prior-period comparison and its insufficient cases,
//     weekly-only fallback (no invented daily precision), Seller scope, CSV formula protection kept.
//   STAB-005: strict media readiness (metadata READY AND the file found), probe verdicts, read-time gate only (replay and the latch never see it).
import { readFileSync } from 'node:fs'
import * as C from '../../src/buyer-collections.ts'
import { baseline, compare, coverage, csvCell, daysIn, priorRange, clip } from '../../src/creator/reports.ts'
import { seedAdmission } from '../../src/creator/admission.ts'
import { eligibilityReasons, replayWorld, worldFromMarketplace } from '../../src/creator/rules.ts'
import { statusOf } from '../../src/creator/promotions.ts'
import { suppressions } from '../../src/creator/authoring.ts'
import { probeVerdict, strictReady } from '../../src/creator/media-check.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 400)}`); ok ? pass++ : fail++ }
const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))

// ======================= SAVED-FIX-01 =======================
const T = (d, h = 0) => new Date(Date.parse(`${d}T00:00:00+03:00`) + h * 3600000).toISOString()
ck('a source date reads as the start of that Market day (EAT)', C.savedTime('2026-11-26') === Date.parse('2026-11-26T00:00:00+03:00'))
ck('an unknown or unreadable time ranks below every known one', C.savedTime(undefined) === -Infinity && C.savedTime('not a date') === -Infinity)
const timed = { id: 'A', name: 'Saved', isDefault: true, items: ['product:P1', 'product:P2', 'promotion:R1', 'post:S1'], savedAt: { 'product:P1': '2026-11-26', 'product:P2': '2026-11-26', 'promotion:R1': '2026-10-26T11:00:00+03:00', 'post:S1': T('2026-11-27', 5) } }
ck('newest first by saved time (a Promotion saved in October goes after November Products even though it was appended later)', JSON.stringify(C.newestFirst(timed)) === JSON.stringify(['post:S1', 'product:P2', 'product:P1', 'promotion:R1']), C.newestFirst(timed))
ck('equal times keep a stable tie-break: the later insertion first', C.newestFirst(timed).indexOf('product:P2') < C.newestFirst(timed).indexOf('product:P1'))
const untimed = { id: 'L', name: 'Legacy', isDefault: false, items: ['product:X', 'post:Y', 'product:Z'] }
ck('a fixture without times uses its insertion order (newest = last), deterministically', JSON.stringify(C.newestFirst(untimed)) === JSON.stringify(['product:Z', 'post:Y', 'product:X']) && JSON.stringify(C.newestFirst(untimed)) === JSON.stringify(C.newestFirst({ ...untimed })))
let r = C.add([untimed], 'L', 'product:N', T('2026-12-04', 1))
ck('a new save gets the given current time and goes first; timed beats untimed', r.added && r.list[0].savedAt['product:N'] === T('2026-12-04', 1) && C.newestFirst(r.list[0])[0] === 'product:N')
ck('add stamps "now" when no time is given (a real current timestamp)', Math.abs(Date.parse(C.add([untimed], 'L', 'post:Q').list[0].savedAt['post:Q']) - Date.now()) < 5000)
const dup = C.add(r.list, 'L', 'product:N', T('2026-12-05'))
ck('a duplicate is never added and keeps its original time', !dup.added && dup.list[0].items.filter(k => k === 'product:N').length === 1 && dup.list[0].savedAt['product:N'] === T('2026-12-04', 1))
const removed = C.removeItem(r.list, 'L', 'product:X')
ck('remove drops the membership and its time', !removed[0].items.includes('product:X') && !('product:X' in (removed[0].savedAt ?? {})))
const readd = C.add(removed, 'L', 'product:X', T('2026-12-06'))
ck('re-adding is a NEW save: new time, first in the order, still once', readd.list[0].items.filter(k => k === 'product:X').length === 1 && C.newestFirst(readd.list[0])[0] === 'product:X' && readd.list[0].savedAt['product:X'] === T('2026-12-06'))
ck('unsave removes the time from every Collection', Object.keys(C.unsave([timed], 'post:S1')[0].savedAt).every(k => k !== 'post:S1'))
const created = C.create([timed], 'Gifts', ['post:S9'], T('2026-12-04'))
ck('create stamps its first item', 'list' in created && created.list.at(-1).savedAt['post:S9'] === T('2026-12-04'))
// Recently saved across Collections
const custom = { id: 'B', name: 'Wardrobe', isDefault: false, items: ['product:P1', 'post:S2'], savedAt: { 'product:P1': T('2026-12-01'), 'post:S2': '2026-11-20' } }
const rs = C.recentlySaved([timed, custom])
ck('Recently saved: every item once, all three kinds', rs.length === 5 && new Set(rs.map(x => x.key)).size === 5 && ['product:', 'post:', 'promotion:'].every(p => rs.some(x => x.key.startsWith(p))), rs)
ck('Recently saved: a repeated membership counts at its LATEST save (P1 re-saved to Wardrobe on 1 Dec)', rs.find(x => x.key === 'product:P1').collectionId === 'B' && rs.findIndex(x => x.key === 'product:P1') === 0, rs)
ck('Recently saved: newest first overall', rs[1].key === 'post:S1' && rs.at(-1).key === 'promotion:R1', rs.map(x => x.key))
ck('Recently saved: the limit caps the strip', C.recentlySaved([timed, custom], 2).length === 2)
ck('Recently saved: untimed Collections tie-break deterministically (Collection order, each newest first)', JSON.stringify(C.recentlySaved([untimed, { id: 'M', name: 'M', isDefault: false, items: ['post:Y', 'post:W'] }]).map(x => x.key)) === JSON.stringify(['product:Z', 'post:Y', 'product:X', 'post:W']))
// Saved screen order
const emptyC = { id: 'E', name: 'Empty', isDefault: false, items: [] }
const order = C.savedScreenOrder([custom, emptyC, { ...untimed }, { ...timed, isDefault: true }, { id: 'N', name: 'Newest', isDefault: false, items: ['post:Z'], savedAt: { 'post:Z': T('2026-12-07') } }]).map(c => c.id)
ck('Saved screen: the default Collection first, then custom by latest save; ties keep the Buyer order', JSON.stringify(order) === JSON.stringify(['A', 'N', 'B', 'E', 'L']), order)
// normalisation (session storage)
const n = C.normalize([{ id: 'A', name: 'Saved', isDefault: true, items: ['product:P1', 'post:S1'], savedAt: { 'product:P1': '2026-11-26', 'post:S1': 42, 'product:GONE': '2026-11-01' } }])
ck('normalize keeps readable times of current members only (a bad value is dropped, never repaired into a date)', n[0].savedAt['product:P1'] === '2026-11-26' && !('post:S1' in n[0].savedAt) && !('product:GONE' in n[0].savedAt), n[0])
ck('normalize of an older session without times stays untimed', C.normalize([{ id: 'A', name: 'Saved', isDefault: true, items: ['product:P1'] }])[0].savedAt === undefined)
ck('ensureDefault copies times (no shared object)', (() => { const src = [{ ...timed }]; const out = C.ensureDefault(src); out[0].savedAt['x'] = '1'; return !('x' in timed.savedAt) })())
// fixture times are the source's
const OPS = json('../../src/marketplace/data/operations.json'), FX = json('../../src/creator/data/fixtures.json')
ck('every marketplace save and every Creator Promotion save has a source time (nothing to invent)', OPS.saves.every(s => C.savedTime(s.saved_at) > -Infinity) && FX.saves.every(s => C.savedTime(s.at) > -Infinity))

// ======================= STAB-006 =======================
const A = FX.analytics
const sum = (rows, k) => rows.reduce((n, r) => n + r[k], 0)
ck('the canonical daily rows are carried (creator_daily, promotion_daily)', A.creator_daily?.length > 0 && A.promotion_daily?.length > 0, [A.creator_daily?.length, A.promotion_daily?.length])
const SRC = json('../../docs/references/creator/Adulis_Creator_Demo_Package/Adulis_Creator_Demo_Fixtures.json')
ck('daily rows equal the founder rows one for one (count and totals)', A.promotion_daily.length === SRC.promotion_daily.length && A.creator_daily.length === SRC.profile_daily.length && sum(A.promotion_daily, 'seller_arrivals') === sum(SRC.promotion_daily, 'seller_arrivals') && sum(A.promotion_daily, 'detail_views') === sum(SRC.promotion_daily, 'views') && sum(A.creator_daily, 'profile_visits') === sum(SRC.profile_daily, 'profile_visits'))
ck('daily totals reconcile with the derived weekly rows', sum(A.promotion_daily, 'seller_arrivals') === sum(A.promotion_weekly, 'seller_arrivals') && sum(A.promotion_daily, 'website_taps') === sum(A.promotion_weekly, 'website_taps') && sum(A.creator_daily, 'profile_visits') === sum(A.creator_weekly, 'profile_visits'))
const cov = coverage(A)
ck('history coverage = first week start .. last week end (26 Nov, the day before the snapshot)', cov.from === A.weeks[0].start && cov.to === '2026-11-26')
const own1 = row => row.promotion_id.startsWith('CRE-01-')
const day1 = A.promotion_daily.find(r => r.promotion_id.startsWith('CRE-01-') && r.seller_arrivals > 0)
const one = baseline(A, { from: day1.day, to: day1.day }, own1, 'CRE-01')
const exact = A.promotion_daily.filter(r => r.day === day1.day && r.promotion_id.startsWith('CRE-01-'))
ck('a one-day range counts exactly that Market day (no whole week)', one.precision === 'DAY' && one.counts.seller_arrivals === sum(exact, 'seller_arrivals') && one.byDay.length === 1 && one.weeks.length === 1 && one.weeks[0].partial === true, one.counts)
const wk = A.weeks[5], inside = { from: wk.start, to: '2026-' + wk.start.slice(5, 7) + '-' + String(Number(wk.start.slice(8)) + 2).padStart(2, '0') }
const part = baseline(A, inside, own1, 'CRE-01')
ck('a three-day range inside a week counts only those days (weekly-only data would have counted 7)', part.byDay.length === 3 && part.counts.seller_arrivals === sum(A.promotion_daily.filter(r => own1(r) && r.day >= inside.from && r.day <= inside.to), 'seller_arrivals'))
const all = baseline(A, { from: '2026-01-01', to: '2026-12-31' }, own1, 'CRE-01')
ck('the whole history: weeks complete (none partial), byDay dense over the coverage', all.weeks.length === 8 && all.weeks.every(w => !w.partial) && all.byDay.length === daysIn(cov) && all.covered.from === cov.from && all.covered.to === cov.to)
ck('the range is clipped to the history: today (27 Nov) has no baseline day', baseline(A, { from: '2026-11-27', to: '2026-11-27' }, own1).hasData === false)
ck('profile visits come only with a Creator scope (a Promotion filter has none)', baseline(A, cov, r => r.promotion_id === 'CRE-01-PR01').counts.profile_visits === 0 && all.counts.profile_visits === sum(A.creator_daily.filter(r => r.creator_id === 'CRE-01'), 'profile_visits'))
ck('priorRange / clip / daysIn', JSON.stringify(priorRange({ from: '2026-11-20', to: '2026-11-26' })) === JSON.stringify({ from: '2026-11-13', to: '2026-11-19' }) && clip({ from: '2026-12-01', to: '2026-12-02' }, cov) === null && daysIn({ from: '2026-11-01', to: '2026-11-30' }) === 30)
const last28 = { from: '2026-10-30', to: '2026-11-26' }
const c28 = compare(A, last28, own1, 'CRE-01', 'seller_arrivals')
const prior28 = sum(A.promotion_daily.filter(r => own1(r) && r.day >= '2026-10-02' && r.day <= '2026-10-29'), 'seller_arrivals')
ck('compare: last 28 days vs the 28 before, signed delta and percentage reconcile with the daily rows', c28.reason === null && c28.priorValue === prior28 && c28.delta === c28.value - prior28 && c28.state === (c28.delta > 0 ? 'UP' : c28.delta < 0 ? 'DOWN' : 'FLAT') && (prior28 === 0 ? c28.pct === null : Math.abs(c28.pct - Math.round(c28.delta / prior28 * 1000) / 10) < 1e-9), c28)
ck('compare: a prior period starting before the history is insufficient (never a fabricated baseline)', compare(A, { from: cov.from, to: '2026-11-27' }, own1, 'CRE-01', 'seller_arrivals').reason === 'BEFORE_HISTORY')
ck('compare: no data in the range is insufficient', compare(A, { from: '2026-12-01', to: '2026-12-02' }, own1, 'CRE-01', 'seller_arrivals').reason === 'NO_DATA')
const weeklyOnly = { ...A, creator_daily: undefined, promotion_daily: undefined }
const wo = baseline(weeklyOnly, { from: day1.day, to: day1.day }, own1, 'CRE-01')
ck('weekly-only fallback: whole overlapping week, marked WEEK, no daily series', wo.precision === 'WEEK' && wo.byDay.length === 0 && wo.weeks.length === 1 && wo.counts.seller_arrivals >= one.counts.seller_arrivals)
ck('weekly-only data never yields a period comparison', compare(weeklyOnly, last28, own1, 'CRE-01', 'seller_arrivals').reason === 'WEEKLY_ONLY')
const cs = seedAdmission(FX)
const sellerRows = baseline(A, cov, row => cs.revisions.find(v => v.promotion_id === row.promotion_id && v.revision_no === row.revision_no)?.registered?.seller_id === 'DS-01')
ck('Seller scope: only revisions registering DS-01, no external contact actions', sellerRows.byRevision.length > 0 && sellerRows.byRevision.every(x => cs.revisions.find(v => v.promotion_id === x.promotion_id)?.registered?.seller_id === 'DS-01') && sellerRows.counts.phone_taps === 0 && sellerRows.counts.external_outbound === 0)
ck('no financial field in the daily rows', A.promotion_daily.every(r => !Object.keys(r).some(k => /revenue|gmv|order|commission|price|amount|sale/i.test(k))))
ck('CSV formula protection kept', csvCell('=HYPERLINK("x")') === '"\'=HYPERLINK(""x"")"' && csvCell(' +1') === '"\' +1"')

// ======================= STAB-005 =======================
ck('probe verdict: only a 2xx image answer is the file', probeVerdict({ ok: true, contentType: 'image/webp' }) === 'present' && probeVerdict({ ok: false, contentType: 'text/html' }) === 'absent' && probeVerdict({ ok: true, contentType: 'text/html' }) === 'absent' && probeVerdict({ ok: true, contentType: null }) === 'absent')
const img = { asset_id: 'X', status: 'READY' }
ck('strict readiness needs READY metadata AND a found file (checking / absent / unknown = not ready)', strictReady(img, () => 'present') && !strictReady(img, () => 'absent') && !strictReady(img, () => 'checking') && !strictReady(img, () => undefined) && !strictReady({ ...img, status: 'MISSING' }, () => 'present'))
const CAT = json('../../src/marketplace/data/catalogue.json')
const W = worldFromMarketplace(CAT, OPS.team_members)
const active = cs.promotions.find(p => statusOf(cs, W, p).state === 'ACTIVE')
const rev = cs.revisions.find(v => v.promotion_id === active.promotion_id && v.revision_no === active.current_revision)
const strictNone = { ...W, mediaReady: () => false }
ck('demo placeholder mode (no mediaReady): an ACTIVE Promotion with READY metadata stays public', statusOf(cs, W, active).public && !eligibilityReasons(W, { promotion: active, creator: cs.creators.find(c => c.creator_id === active.creator_id), revisions: [rev], consents: cs.consents.filter(c => c.promotion_id === active.promotion_id) }, rev).includes('MEDIA_UNAVAILABLE'))
ck('strict mode with the files missing: Private for MEDIA_UNAVAILABLE at read time', statusOf(cs, strictNone, active).state === 'PRIVATE' && statusOf(cs, strictNone, active).reasons.includes('MEDIA_UNAVAILABLE'))
ck('strict mode with every file found: public again (nothing was latched)', statusOf(cs, { ...W, mediaReady: () => true }, active).public)
ck('replay never sees the strict gate (history is not rewritten by a missing file)', replayWorld(strictNone).mediaReady === undefined)
ck('the latch world (no mediaReady) suppresses nothing because of media alone', !suppressions(cs, { ...strictNone, mediaReady: undefined }).some(x => x.reasons.includes('MEDIA_UNAVAILABLE')) && suppressions(cs, strictNone).some(x => x.reasons.includes('MEDIA_UNAVAILABLE')))
const src = readFileSync(new URL('../../src/sections/buyer-creators.tsx', import.meta.url), 'utf8')
ck('IR-088: the Buyer outbound sheet has no link, tel: or window.open (inert simulated confirmation)', !/<a\s[^>]*href=\{outbound|tel:\$\{|window\.open/.test(src) && /data-outbound-simulated/.test(src))

console.log(`UNIT stab-s9: ${pass} passed, ${fail} failed`)
process.exitCode = fail ? 1 : 0
