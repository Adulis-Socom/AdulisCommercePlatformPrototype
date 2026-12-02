// CRE-ATTR-01 (Batch 29H): referral attribution and reports, no browser. Context issue and validation (each rejection case), dedupe, no-credit cases,
// internal-preview / automated-test exclusion, scoped Creator and Seller reports, synthetic baseline kept apart, freshness, CSV formula-injection safety,
// and that no aggregate is labelled unique. `node tests/unit/creator-attribution.mjs`
import { readFileSync } from 'node:fs'
import { seedAdmission } from '../../src/creator/admission.ts'
import { applyCreator } from '../../src/creator/promotions.ts'
import { worldFromMarketplace } from '../../src/creator/rules.ts'
import { publicPromotion, referralSeam } from '../../src/creator/discovery.ts'
import { ATTR_KINDS, addMinutes, emptyAttribution, issueContext, record, verifyContext } from '../../src/creator/attribution.ts'
import { DEFINITIONS, LIMITATIONS, METRICS, SELLER_METRICS, baseline, baselineWatermark, csvCell, freshness, measured, metricRows, toCsv } from '../../src/creator/reports.ts'
import { isoAt } from '../../src/simulation/clock.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 400)}`); ok ? pass++ : fail++ }
const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
const FX = json('../../src/creator/data/fixtures.json')
const CAT = json('../../src/marketplace/data/catalogue.json'), OPS = json('../../src/marketplace/data/operations.json')
const W = worldFromMarketplace(CAT, OPS.team_members)
const cs = seedAdmission(FX)
const NOW = isoAt(cs.now)
const GENUINE = { automated: false }
const ALL = { from: '2026-01-01', to: '2026-12-31' }
const x1 = publicPromotion(cs, W, 'CRE-01-PR01'), x2 = publicPromotion(cs, W, 'CRE-01-PR02'), x9 = publicPromotion(cs, W, 'CRE-01-PR06'), x25 = publicPromotion(cs, W, 'CRE-05-PR01')
const rev1 = x1.revision.registered, prod1 = rev1.targets.find(t => t.type === 'PRODUCT').id, scene1 = rev1.targets.find(t => t.type === 'SCENE').id

// ---------- issuing ----------
let a = emptyAttribution()
let r = issueContext(a, cs, W, referralSeam(x1, 'CREATOR_PROFILE'), 'RC-1', NOW)
ck('issue: an explicit Promotion open gets an opaque context bound to Creator, exact revision, Market and Seller, expiring after 30 minutes', r.code === 'VALID' && r.context.creator_id === 'CRE-01' && r.context.revision_no === x1.revision.revision_no && r.context.registered_seller_id === 'DS-01' && r.context.expires_at === addMinutes(NOW, 30), r)
a = r.state
const ctx1 = r.context
ck('issue: re-issuing the same id is idempotent (no second context)', issueContext(a, cs, W, referralSeam(x1, 'CREATOR_PROFILE'), 'RC-1', NOW).state === a)
ck('issue refused: a client-chosen Creator id (forged seam)', issueContext(a, cs, W, { ...referralSeam(x1, 'SEARCH'), creator_id: 'CRE-05' }, 'RC-x', NOW).code === 'CREATOR_MISMATCH')
ck('issue refused: another Seller named in the seam', issueContext(a, cs, W, { ...referralSeam(x1, 'SEARCH'), registered_seller_id: 'DS-02' }, 'RC-x', NOW).code === 'SELLER_MISMATCH')
ck('issue refused: wrong Market', issueContext(a, cs, W, { ...referralSeam(x1, 'SEARCH'), market: 'MK-XX' }, 'RC-x', NOW).code === 'MARKET_MISMATCH')
ck('issue refused: an old revision number', issueContext(a, cs, W, { ...referralSeam(x1, 'SEARCH'), revision_no: 99 }, 'RC-x', NOW).code === 'STALE_REVISION')
const p4 = cs.promotions.find(p => p.promotion_id === 'CRE-01-PR05')
ck('issue refused: a Promotion that is not public (CRE-01-PR05 Private)', issueContext(a, cs, W, { ...referralSeam(x1, 'SEARCH'), promotion_id: 'CRE-01-PR05', revision_no: p4.current_revision }, 'RC-x', NOW).code === 'NOT_PUBLIC')

// ---------- the scripted journey (genuine) ----------
const step = (input, o = GENUINE, at = NOW) => { const out = record(a, cs, W, input, at, o); a = out.state; return out.code }
ck('profile visit accepted (no context needed)', step({ kind: 'PROFILE_VISIT', id: 'V-1', creator_id: 'CRE-01' }) === 'ACCEPTED')
ck('Promotion detail view accepted with its context', step({ kind: 'PROMOTION_VIEW', id: 'V-2', promotion_id: 'CRE-01-PR01', context: ctx1 }) === 'ACCEPTED' && a.events.at(-1).referral_context_id === 'RC-1')
ck('Product click accepted (a tagged Product)', step({ kind: 'DESTINATION', id: 'A-1', promotion_id: 'CRE-01-PR01', target: { type: 'PRODUCT', id: prod1 }, context: ctx1 }) === 'ACCEPTED')
ck('Scene click accepted (a tagged Scene)', step({ kind: 'DESTINATION', id: 'A-2', promotion_id: 'CRE-01-PR01', target: { type: 'SCENE', id: scene1 }, context: ctx1 }) === 'ACCEPTED')
ck('validated Seller arrival accepted (the registered Seller)', step({ kind: 'SELLER_ARRIVAL', id: 'SV-1', seller_id: 'DS-01', context: ctx1 }) === 'ACCEPTED')

// ---------- dedupe ----------
const before = a.events.length
ck('retry with the same view id: DUPLICATE, counted once', step({ kind: 'PROMOTION_VIEW', id: 'V-2', promotion_id: 'CRE-01-PR01', context: ctx1 }) === 'DUPLICATE' && a.events.length === before)
ck('retry with the same action id: DUPLICATE', step({ kind: 'DESTINATION', id: 'A-1', promotion_id: 'CRE-01-PR01', target: { type: 'PRODUCT', id: prod1 }, context: ctx1 }) === 'DUPLICATE' && a.events.length === before)
ck('an actual repeat view (new view id) counts separately', step({ kind: 'PROMOTION_VIEW', id: 'V-3', promotion_id: 'CRE-01-PR01', context: ctx1 }) === 'ACCEPTED' && a.events.length === before + 1)

// ---------- rejections ----------
const rejections = a.rejections.length
ck('direct Seller visit without context: NO_CONTEXT, no credit', step({ kind: 'SELLER_ARRIVAL', id: 'SV-2', seller_id: 'DS-01', context: null }) === 'NO_CONTEXT')
ck('forged: an id this session never issued', step({ kind: 'DESTINATION', id: 'A-3', promotion_id: 'CRE-01-PR01', target: { type: 'PRODUCT', id: prod1 }, context: { ...ctx1, referral_context_id: 'RC-made-up' } }) === 'FORGED_CONTEXT')
ck('forged: an issued id with an altered Creator', step({ kind: 'DESTINATION', id: 'A-4', promotion_id: 'CRE-01-PR01', target: { type: 'PRODUCT', id: prod1 }, context: { ...ctx1, creator_id: 'CRE-05' } }) === 'FORGED_CONTEXT')
ck('forged: an issued id with a pushed-out expiry', step({ kind: 'DESTINATION', id: 'A-5', promotion_id: 'CRE-01-PR01', target: { type: 'PRODUCT', id: prod1 }, context: { ...ctx1, expires_at: addMinutes(NOW, 600) } }) === 'FORGED_CONTEXT')
ck('forged: a seam without any id (never issued)', step({ kind: 'SELLER_ARRIVAL', id: 'SV-3', seller_id: 'DS-01', context: referralSeam(x1, 'SEARCH') }) === 'FORGED_CONTEXT')
ck('stale: the context has expired (31 minutes later)', step({ kind: 'DESTINATION', id: 'A-6', promotion_id: 'CRE-01-PR01', target: { type: 'PRODUCT', id: prod1 }, context: ctx1 }, GENUINE, addMinutes(NOW, 31)) === 'EXPIRED_CONTEXT')
ck('still valid one minute before expiry', step({ kind: 'DESTINATION', id: 'A-7', promotion_id: 'CRE-01-PR01', target: { type: 'SCENE', id: scene1 }, context: ctx1 }, GENUINE, addMinutes(NOW, 29)) === 'ACCEPTED')
ck('unrelated target: a Product that CRE-01-PR01\'s revision does not tag', step({ kind: 'DESTINATION', id: 'A-8', promotion_id: 'CRE-01-PR01', target: { type: 'PRODUCT', id: 'DS-02-P01' }, context: ctx1 }) === 'UNRELATED_TARGET')
ck('unrelated target: arrival at another Seller (DS-02) with a DS-01 context', step({ kind: 'SELLER_ARRIVAL', id: 'SV-4', seller_id: 'DS-02', context: ctx1 }) === 'UNRELATED_TARGET')
ck('unrelated context: CRE-01-PR01\'s context presented for a CRE-01-PR02 target', step({ kind: 'DESTINATION', id: 'A-9', promotion_id: 'CRE-01-PR02', target: { type: 'PRODUCT', id: x2.revision.registered.targets.find(t => t.type === 'PRODUCT').id }, context: ctx1 }) === 'UNRELATED_CONTEXT')
const csStale = { ...cs, promotions: cs.promotions.map(p => (p.promotion_id === 'CRE-01-PR01' ? { ...p, current_revision: 2 } : p)), revisions: [...cs.revisions, { ...x1.revision, revision_no: 2 }] }
ck('stale revision: the Promotion was republished as revision 2 after the context was issued', verifyContext(a, csStale, W, ctx1, NOW).code === 'STALE_REVISION')
const csWithdrawn = applyCreator(cs, { type: 'WITHDRAW', account: 'AC-CRE-01', promotion_id: 'CRE-01-PR01' }, W).state
ck('not public any more: CRE-01-PR01 withdrawn -> its context earns nothing', verifyContext(a, csWithdrawn, W, ctx1, NOW).code === 'NOT_PUBLIC' && record(a, csWithdrawn, W, { kind: 'PROMOTION_VIEW', id: 'V-9', promotion_id: 'CRE-01-PR01', context: ctx1 }, NOW, GENUINE).code === 'NOT_PUBLIC')
ck('a rejected step is kept once for diagnostics and never becomes an event', a.rejections.length === rejections + 9 && !a.events.some(e => ['SV-2', 'A-3', 'A-4', 'A-5', 'SV-3', 'A-6', 'A-8', 'SV-4', 'A-9'].includes(e.event_id)), a.rejections.length - rejections)
ck('a rejected id retried is a DUPLICATE (not a second rejection)', step({ kind: 'SELLER_ARRIVAL', id: 'SV-2', seller_id: 'DS-01', context: null }) === 'DUPLICATE')

// ---------- external business: Creator only ----------
const ctx9 = (() => { const o = issueContext(a, cs, W, referralSeam(x9, 'FOLLOWING'), 'RC-9', NOW); a = o.state; return o.context })()
ck('external address reveal accepted as EXTERNAL_OUTBOUND (ADDRESS) for the Creator, with no Seller credit', step({ kind: 'EXTERNAL', id: 'A-20', promotion_id: 'CRE-01-PR06', action: 'ADDRESS', context: ctx9 }) === 'ACCEPTED' && a.events.at(-1).kind === 'EXTERNAL_OUTBOUND' && a.events.at(-1).contact_type === 'ADDRESS' && a.events.at(-1).seller_id === null)
ck('a phone tap on a founder external reference that lists no phone number is refused (UNRELATED_TARGET): only a contact that exists can be tapped', step({ kind: 'EXTERNAL', id: 'A-23', promotion_id: 'CRE-01-PR06', action: 'PHONE', context: ctx9 }) === 'UNRELATED_TARGET')
ck('external website tap: EXTERNAL_OUTBOUND, no Seller credit', step({ kind: 'EXTERNAL', id: 'A-21', promotion_id: 'CRE-01-PR06', action: 'WEBSITE', context: ctx9 }) === 'ACCEPTED' && a.events.at(-1).kind === 'EXTERNAL_OUTBOUND' && a.events.at(-1).contact_type === 'WEBSITE' && a.events.at(-1).seller_id === null)
ck('an external business context cannot credit a registered Seller arrival', step({ kind: 'SELLER_ARRIVAL', id: 'SV-9', seller_id: 'DS-01', context: ctx9 }) === 'UNRELATED_TARGET')
ck('a registered Promotion has no external contact: phone tap rejected', step({ kind: 'EXTERNAL', id: 'A-22', promotion_id: 'CRE-01-PR01', action: 'PHONE', context: ctx1 }) === 'UNRELATED_TARGET')
const raw = JSON.stringify(a.events)
const contacts = [...x9.revision.external.phones, x9.revision.external.website, x9.revision.external.address, ...x9.revision.external.social_links].filter(Boolean)
ck('no contact value (phone, website, address, social link) is ever recorded', contacts.every(v => !raw.includes(v)), contacts)
ck('events carry no Buyer identity: exactly the event fields, no account / buyer / viewer key', a.events.every(e => Object.keys(e).sort().join() === 'contact_type,creator_id,event_id,kind,market,occurred_at,promotion_id,referral_context_id,revision_no,seller_id,source_surface,target,traffic') && !/BY-\d|AC-BY/.test(raw))
ck('every event kind is one of the eight', a.events.every(e => ATTR_KINDS.includes(e.kind)) && ATTR_KINDS.length === 8)

// ---------- placement impressions: only where configured ----------
const leadScene = x25.revision.registered.targets.find(t => t.type === 'SCENE').id
ck('placement impression refused when not configured (experiment off)', step({ kind: 'PLACEMENT_IMPRESSION', id: 'PI-1', promotion_id: 'CRE-05-PR01', scene_id: leadScene, configured: false }) === 'NOT_CONFIGURED')
ck('placement impression accepted when configured, for a tagged Scene', step({ kind: 'PLACEMENT_IMPRESSION', id: 'PI-2', promotion_id: 'CRE-05-PR01', scene_id: leadScene, configured: true }) === 'ACCEPTED' && a.events.at(-1).source_surface === 'FYP')
ck('placement impression for a Scene the revision does not tag: UNRELATED_TARGET', step({ kind: 'PLACEMENT_IMPRESSION', id: 'PI-3', promotion_id: 'CRE-05-PR01', scene_id: scene1, configured: true }) === 'UNRELATED_TARGET')
ck('a placement impression is not a Promotion detail view', measured(a.events, { creator_id: 'CRE-05' }, ALL).counts.promotion_views === 0 && measured(a.events, { creator_id: 'CRE-05' }, ALL).counts.placement_impressions === 1)

// ---------- exclusions: internal previews and automated tests ----------
const owner = W.ownerAccounts('DS-01')[0]
ck('the Creator viewing their own profile: INTERNAL_PREVIEW', step({ kind: 'PROFILE_VISIT', id: 'V-30', creator_id: 'CRE-01' }, { viewer: 'AC-CRE-01', automated: false }) === 'ACCEPTED' && a.events.at(-1).traffic === 'INTERNAL_PREVIEW')
ck('an Owner of the credited Seller viewing the Promotion: INTERNAL_PREVIEW', step({ kind: 'PROMOTION_VIEW', id: 'V-31', promotion_id: 'CRE-01-PR01', context: ctx1 }, { viewer: owner, automated: false }) === 'ACCEPTED' && a.events.at(-1).traffic === 'INTERNAL_PREVIEW')
ck('an automated (test harness) session: AUTOMATED_TEST, whoever the viewer', step({ kind: 'DESTINATION', id: 'A-31', promotion_id: 'CRE-01-PR01', target: { type: 'PRODUCT', id: prod1 }, context: ctx1 }, { viewer: 'AC-BY-01', automated: true }) === 'ACCEPTED' && a.events.at(-1).traffic === 'AUTOMATED_TEST')
ck('an ordinary Buyer: GENUINE', step({ kind: 'PROFILE_VISIT', id: 'V-32', creator_id: 'CRE-01' }, { viewer: 'AC-BY-01', automated: false }) === 'ACCEPTED' && a.events.at(-1).traffic === 'GENUINE')

// ---------- reports: scoped, genuine only, reconciled ----------
const mc = measured(a.events, { creator_id: 'CRE-01' }, ALL)
const ms = measured(a.events, { seller_id: 'DS-01' }, ALL)
const genuine = kind => a.events.filter(e => e.traffic === 'GENUINE' && e.creator_id === 'CRE-01' && e.kind === kind).length
ck('Creator report = genuine raw events per kind (previews and tests excluded)', mc.counts.profile_visits === genuine('PROFILE_VISIT') && mc.counts.promotion_views === genuine('PROMOTION_VIEW') && mc.counts.product_clicks === genuine('PRODUCT_CLICK') && mc.counts.scene_clicks === genuine('SCENE_CLICK') && mc.counts.seller_arrivals === genuine('SELLER_ARRIVAL') && mc.counts.phone_taps === genuine('PHONE_TAP'), mc.counts)
ck('excluded events are tallied apart: 2 internal previews, 1 automated test for CRE-01', mc.excluded.INTERNAL_PREVIEW === 2 && mc.excluded.AUTOMATED_TEST === 1, mc.excluded)
ck('journey counts: 2 profile visits, 2 views, 1 Product click, 2 Scene clicks, 1 Seller arrival, 0 phone taps, 2 other outbound (website, address)', JSON.stringify([mc.counts.profile_visits, mc.counts.promotion_views, mc.counts.product_clicks, mc.counts.scene_clicks, mc.counts.seller_arrivals, mc.counts.phone_taps, mc.counts.external_outbound]) === '[2,2,1,2,1,0,2]', mc.counts)
ck('Seller DS-01 report = the Creator\'s registered DS-01 referrals (views, clicks, arrivals), never profile visits or phone taps', SELLER_METRICS.every(k => ms.counts[k] === mc.counts[k]) && ms.counts.profile_visits === 0 && ms.counts.phone_taps === 0 && ms.counts.external_outbound === 0, { ms: ms.counts, mc: mc.counts })
ck('no cross-Seller data: DS-02 sees nothing from this journey; DS-08 sees only its placement impression', measured(a.events, { seller_id: 'DS-02' }, ALL).events === 0 && measured(a.events, { seller_id: 'DS-08' }, ALL).counts.placement_impressions === 1 && measured(a.events, { seller_id: 'DS-08' }, ALL).counts.promotion_views === 0)
ck('no cross-Creator data: CRE-05 sees only its own events', measured(a.events, { creator_id: 'CRE-05' }, ALL).events === 1)
ck('Seller report by Creator names CRE-01 only (no Buyer identities in any group key)', ms.byCreator.map(x => x.creator_id).join() === 'CRE-01')
ck('destination breakdown: the tagged Product, Scene and the Seller arrival', ['PRODUCT:' + prod1, 'SCENE:' + scene1, 'SELLER:DS-01'].every(k => mc.byDestination.some(d => `${d.type}:${d.id}` === k)))
ck('date range: a range before the session has no measured data', measured(a.events, { creator_id: 'CRE-01' }, { from: '2026-10-01', to: '2026-11-26' }).events === 0)
ck('by revision: CRE-01-PR01 revision 1 holds its views and clicks', mc.byRevision.find(x => x.promotion_id === 'CRE-01-PR01' && x.revision_no === 1)?.counts.product_clicks === 1)

// ---------- never "unique" ----------
ck('no metric label says unique, customer, visitor or people', METRICS.every(([, l]) => !/unique|customer|visitor|people/i.test(l)))
ck('no total / sum / unique field in a report', !Object.keys(mc).some(k => /total|sum|unique/i.test(k)) && !Object.keys(mc.counts).some(k => /total|sum|unique/i.test(k)))
ck('the limitations state counts are not unique customers and never summed', LIMITATIONS.some(l => /never added together/.test(l) && /unique customers/.test(l)))
ck('definitions: Product clicks are not purchases; phone taps are not calls; cards are not views', DEFINITIONS.some(([k, v]) => /Product clicks/.test(k) && /Not purchases/.test(v)) && DEFINITIONS.some(([k, v]) => /Phone/.test(k) && /Not completed calls/.test(v)) && DEFINITIONS.some(([, v]) => /card .* is not a view/.test(v)))

// ---------- synthetic baseline: separate, scoped ----------
const own1 = new Set(cs.promotions.filter(p => p.creator_id === 'CRE-01').map(p => p.promotion_id))
const b = baseline(FX.analytics, ALL, row => own1.has(row.promotion_id), 'CRE-01')
ck('baseline profile visits = the fixture\'s CRE-01 weekly rows', b.counts.profile_visits === FX.analytics.creator_weekly.filter(w => w.creator_id === 'CRE-01').reduce((n, w) => n + w.profile_visits, 0) && b.weeks.length === 8)
ck('baseline placement impressions stay 0 (null in the fixture: not measured)', b.counts.placement_impressions === 0)
ck('baseline one-week range: only the overlapping week', baseline(FX.analytics, { from: '2026-11-21', to: '2026-11-21' }, () => true).weeks.length === 1)
ck('baseline empty range: hasData false (no data, not zero)', !baseline(FX.analytics, { from: '2026-12-01', to: '2026-12-02' }, () => true).hasData)
const sb = baseline(FX.analytics, ALL, row => cs.revisions.find(v => v.promotion_id === row.promotion_id && v.revision_no === row.revision_no)?.registered?.seller_id === 'DS-01')
ck('Seller baseline: only revisions registering DS-01, no phone taps', sb.byRevision.every(x => cs.revisions.find(v => v.promotion_id === x.promotion_id)?.registered?.seller_id === 'DS-01') && sb.counts.phone_taps === 0 && sb.byRevision.length > 0)
ck('measured and baseline stay separate objects (nothing adds them)', mc.counts !== b.counts && mc.counts.promotion_views !== mc.counts.promotion_views + b.counts.promotion_views)

// ---------- freshness ----------
const wm = baselineWatermark(FX.analytics)
ck('freshness: the baseline (26 Nov 23:59) is FRESH at the snapshot', freshness(wm, NOW) === 'FRESH')
ck('freshness: STALE more than 24 hours after its watermark', freshness(wm, addMinutes(NOW, 24 * 60)) === 'STALE')
ck('freshness: UNAVAILABLE without a watermark', freshness(null, NOW) === 'UNAVAILABLE')

// ---------- CSV formula injection ----------
ck('csv: = + - @ are neutralised with an apostrophe', csvCell('=HYPERLINK("x")') === '"\'=HYPERLINK(""x"")"' && csvCell('+1') === '"\'+1"' && csvCell('-2') === '"\'-2"' && csvCell('@SUM(A1)') === '"\'@SUM(A1)"')
ck('csv: a leading tab or carriage return is neutralised', csvCell('\tx') === '"\'\tx"' && csvCell('\rx') === '"\'\rx"')
ck('csv: a formula after leading spaces is neutralised', csvCell('  =1+1') === '"\'  =1+1"')
ck('csv: quotes doubled, commas and newlines kept inside quotes', csvCell('a "b", c\nd') === '"a ""b"", c\nd"')
ck('csv: ordinary text and numbers are only quoted', csvCell('Mekdes') === '"Mekdes"' && csvCell(12) === '"12"' && csvCell(null) === '""')
const csv = toCsv([['h1', 'h2'], ['=cmd|"/c calc"!A1', 3]])
ck('csv: rows joined with CRLF, every cell quoted, no cell starts with a bare formula character', csv === '"h1","h2"\r\n"\'=cmd|""/c calc""!A1","3"\r\n' && csv.split('\r\n').filter(Boolean).every(row => row.split(',').every(c => !/^"?[=+\-@]/.test(c))))
ck('csv: metric rows are long-format (one metric per row, no total)', metricRows('SESSION_MEASURED', 'p', ['', ''], mc.counts, SELLER_METRICS).length === 4 && !metricRows('SESSION_MEASURED', 'p', [], mc.counts, SELLER_METRICS).some(rw => /total|unique/i.test(rw.join())))

// ---------- reconciliation table (printed for CREATOR_ATTRIBUTION_REGISTER) ----------
console.log('RECONCILIATION metric | creator CRE-01 | seller DS-01 | raw genuine events')
for (const [k, label] of METRICS) console.log(`RECONCILIATION ${label} | ${mc.counts[k]} | ${SELLER_METRICS.includes(k) ? ms.counts[k] : 'n/a'} | ${a.events.filter(e => e.traffic === 'GENUINE' && e.creator_id === 'CRE-01' && ({ profile_visits: 'PROFILE_VISIT', promotion_views: 'PROMOTION_VIEW', placement_impressions: 'PLACEMENT_IMPRESSION', product_clicks: 'PRODUCT_CLICK', scene_clicks: 'SCENE_CLICK', seller_arrivals: 'SELLER_ARRIVAL', phone_taps: 'PHONE_TAP', external_outbound: 'EXTERNAL_OUTBOUND' })[k] === e.kind).length}`)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
