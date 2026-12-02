// PROTO-PRESENTATION-001: the 18 founder acceptance scenarios (CRE-QA-01..18, Adulis_Creator_Demo_Fixtures.json `scenarios`) as unit tests against the CONVERTED
// runtime fixture (src/creator/data/fixtures.json) and the real action layer. Each scenario's facts come from the converted records, not from copies of the old
// synthetic set. Browser-only parts (tombstone rendering, the Install prompt, the phone frame) are covered by the browser suites named in the
// CREATOR_DATASET_RECONCILIATION coverage table. `node tests/unit/creator-scenarios.mjs`
import { readFileSync } from 'node:fs'
import { applyAdmission, creatorOf, seedAdmission, simulatedIdentities, buyerAccount } from '../../src/creator/admission.ts'
import { applyCreator, statusOf } from '../../src/creator/promotions.ts'
import { creatorNotices } from '../../src/creator/notices.ts'
import { LABEL_TEXT, creatorBySlug, followedPromotions, promotionBySlug, promotionLabel, publicPromotion, sceneLeads, searchCreators, searchPromotions } from '../../src/creator/discovery.ts'
import { canDecideConsent, creatorCan, meetsThreshold, worldFromMarketplace } from '../../src/creator/rules.ts'
import { addMinutes, emptyAttribution, issueContext, record } from '../../src/creator/attribution.ts'
import { METRICS, metricRows, toCsv, baseline, measured, SELLER_METRICS } from '../../src/creator/reports.ts'
import { referralSeam } from '../../src/creator/discovery.ts'
import { DEFAULT_PLACEMENT, placeCreatorAttributions } from '../../src/discovery/creator-placement.ts'
import { isSaved, normalize, unsave, split } from '../../src/buyer-collections.ts'
import { SNAPSHOT, isoAt } from '../../src/simulation/clock.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 500)}`); ok ? pass++ : fail++ }
const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
const FX = json('../../src/creator/data/fixtures.json')
const SRC = json('../../docs/references/creator/Adulis_Creator_Demo_Package/Adulis_Creator_Demo_Fixtures.json')
const CAT = json('../../src/marketplace/data/catalogue.json'), OPS = json('../../src/marketplace/data/operations.json')
const W = worldFromMarketplace(CAT, OPS.team_members)
const owner = seller => OPS.team_members.find(m => m.seller_id === seller && m.relationship_type === 'OWNERSHIP').member_id
const min = iso => (Date.parse(iso) - Date.parse(SNAPSHOT)) / 60000
const scen = id => FX.scenarios.find(x => x.id === id)
const ids = [...Array(18)].map((_, i) => `CRE-QA-${String(i + 1).padStart(2, '0')}`)
ck('the 18 founder scenarios are carried with their expected text', ids.every(id => scen(id)?.expected === SRC.scenarios.find(x => x.id === id).expected && scen(id).expected.length > 20))
const fresh = () => { let s = seedAdmission(FX), w = W; const log = []; return { get s() { return s }, set s(v) { s = v }, set world(v) { w = v }, act(a) { const r = applyCreator(s, a, w); if (r.state !== s) log.push(a); s = r.state; return r }, st(id) { return statusOf(s, w, s.promotions.find(p => p.promotion_id === id)) } } }
const draft = (business, extra = {}) => ({ title: 'A new feature', description: 'Copy.', images: [{ alt: 'Creator photo' }], source: { provider: 'TIKTOK', url: 'https://www.tiktok.com/@demo/video/7000001' }, business, disclosure: 'PAID', start_at: '2026-11-27T09:00:00+03:00', expires_at: '2027-01-31T23:59:00+03:00', ...extra })
const inStock = (seller) => CAT.products.find(p => p.seller_id === seller && p.publication === 'PUBLISHED' && p.stock > 3).product_id
const worldWith = fn => { const c = structuredClone(CAT); fn(c); return worldFromMarketplace(c, OPS.team_members) }

// ---- CRE-QA-01 threshold boundary ----
{ const t = fresh(), policy = FX.admission_policies[0], links = id => FX.social_links.filter(l => l.creator_id === id)
  ck('QA-01 CRE-06 at exactly 25,000 qualifies for review; CRE-07 at 24,999 does not (one verified provider, never summed)', meetsThreshold(policy, links('CRE-06')) && !meetsThreshold(policy, links('CRE-07')) && links('CRE-06').some(l => l.follower_snapshot.count === 25000) && links('CRE-07').some(l => l.follower_snapshot.count === 24999) && t.s.creators.find(c => c.creator_id === 'CRE-06').state === 'PENDING_REVIEW')
  ck('QA-01 CRE-06 cannot publish while pending (CREATOR_NOT_APPROVED) and its Promotions are not public; CRE-07 is refused approval (ELIGIBILITY_NOT_MET)', creatorCan('AC-CRE-06', creatorOf(t.s, 'AC-CRE-06'), 'PUBLISH_PROMOTION').code === 'CREATOR_NOT_APPROVED' && t.act({ type: 'PUBLISH', account: 'AC-CRE-06', promotion_id: 'CRE-06-PR01' }).code === 'CREATOR_NOT_APPROVED' && ['CRE-06-PR01', 'CRE-06-PR02', 'CRE-07-PR01'].every(id => !t.st(id).public) && applyAdmission(t.s, { type: 'DECIDE', operator: 'OP-FO-02', creator_id: 'CRE-07', reviewed_revision: 1, decision: 'APPROVE', reason: '' }).code === 'NOT_PENDING') }

// ---- CRE-QA-02 dual role / CRE-QA-18 self-promotion ----
{ const t = fresh(), nahom = creatorOf(t.s, 'AC-DS-19-TM01')
  const k = t.s.consents.find(c => c.consent_id === 'CRE-02-PR01-CONSENT'), x = publicPromotion(t.s, W, 'CRE-02-PR01')
  ck('QA-02 Nahom (CRE-02) uses the existing Signal Room Owner Account AC-DS-19-TM01: no second login, approval recorded in the Seller owner context, self-promotion label', nahom.creator_id === 'CRE-02' && OPS.team_members.find(m => m.account_id === nahom.account_id)?.seller_id === 'DS-19' && k.type === 'SELF_PROMOTION' && k.decision_context === 'SELLER' && k.decision_actor === owner('DS-19') && promotionLabel(t.s, x.promotion, x.revision) === 'SELF_PROMOTION' && x.revision.disclosure === 'SELF_PROMOTION')
  t.act({ type: 'CREATE_DRAFT', account: 'AC-DS-19-TM01', draft: draft({ kind: 'REGISTERED_SELLER', seller_id: 'DS-19', targets: [{ type: 'PRODUCT', id: inStock('DS-19') }] }, { disclosure: 'SELF_PROMOTION' }) })
  const id = t.s.promotions.at(-1).promotion_id; t.act({ type: 'PUBLISH', account: 'AC-DS-19-TM01', promotion_id: id })
  const req = t.s.consents.at(-1)
  const viaCreator = t.act({ type: 'DECIDE_CONSENT', member: owner('DS-19'), context: 'CREATOR', consent_id: req.consent_id, decision: 'APPROVE' })
  ck('QA-18 a Creator cannot approve their own request in Creator context (WRONG_CONTEXT, still PENDING_SELLER, not public)', !viaCreator.ok && viaCreator.code === 'WRONG_CONTEXT' && t.st(id).state === 'PENDING_SELLER' && !t.st(id).public && creatorCan('AC-DS-19-TM01', nahom, 'DECIDE_PARTNERSHIP').code === 'WRONG_CONTEXT' && !canDecideConsent(OPS.team_members.find(m => m.member_id === owner('DS-19')), 'CREATOR', req))
  const viaSeller = t.act({ type: 'DECIDE_CONSENT', member: owner('DS-19'), context: 'SELLER', consent_id: req.consent_id, decision: 'APPROVE' })
  ck('QA-18 ...only the separate Seller scope (the Owner, Seller context) approves it', viaSeller.ok && t.st(id).state === 'ACTIVE' && t.s.consents.find(c => c.consent_id === req.consent_id).decision_context === 'SELLER') }

// ---- CRE-QA-03 pending consent ----
{ const a = fresh(), b = fresh()
  const imgs = id => JSON.stringify(a.s.revisions.find(r => r.promotion_id === id).images), hash = id => a.s.revisions.find(r => r.promotion_id === id).content_hash
  const k = a.s.consents.find(c => c.consent_id === 'CRE-01-PR04-CONSENT'), media = imgs('CRE-01-PR04'), h0 = hash('CRE-01-PR04')
  ck('QA-03 CRE-01-PR04 waits for its Seller (PENDING_SELLER, REQUESTED consent, not public, no Seller-owned content)', a.st('CRE-01-PR04').state === 'PENDING_SELLER' && !a.st('CRE-01-PR04').public && k.status === 'REQUESTED' && k.decided_at === null)
  const ok = a.act({ type: 'DECIDE_CONSENT', member: owner('DS-07'), context: 'SELLER', consent_id: k.consent_id, decision: 'APPROVE' })
  ck('QA-03 the Seller Owner approves: ACTIVE and public, and the Creator media and content hash are untouched', ok.ok && a.st('CRE-01-PR04').public && imgs('CRE-01-PR04') === media && hash('CRE-01-PR04') === h0)
  const no = b.act({ type: 'DECIDE_CONSENT', member: owner('DS-07'), context: 'SELLER', consent_id: k.consent_id, decision: 'DECLINE', reason: 'Not now' })
  ck('QA-03 or declines: not public, the draft and its media are untouched', no.ok && !b.st('CRE-01-PR04').public && b.s.revisions.find(r => r.promotion_id === 'CRE-01-PR04').content_hash === h0 && JSON.stringify(b.s.revisions.find(r => r.promotion_id === 'CRE-01-PR04').images) === media) }

// ---- CRE-QA-04 scheduled and permanent ----
{ const t = fresh(), p3 = t.s.promotions.find(p => p.promotion_id === 'CRE-01-PR03'), p1 = t.s.promotions.find(p => p.promotion_id === 'CRE-01-PR01')
  const at = (now, w = W) => statusOf({ ...t.s, now }, w, p3)
  ck('QA-04 CRE-01-PR03 is not visible until its start and ACTIVE at the exact start minute; CRE-01-PR01 has a null expiry', t.st('CRE-01-PR03').state === 'SCHEDULED' && !t.st('CRE-01-PR03').public && at(min(p3.start_at) - 1).state === 'SCHEDULED' && at(min(p3.start_at)).state === 'ACTIVE' && p1.expires_at === null && p1.permanent && statusOf({ ...t.s, now: 10 * 365 * 1440 }, W, p1).state === 'ACTIVE')
  const lost = worldWith(c => { c.products.find(p => p.product_id === 'DS-06-P02').stock = 0 })
  ck('QA-04 the clock transition revalidates: with a tagged Product out of stock the Promotion is NOT public at its start', statusOf({ ...t.s, now: min(p3.start_at) }, lost, p3).state === 'PRIVATE' && statusOf({ ...t.s, now: min(p3.start_at) }, lost, p3).reasons.includes('TARGET_OUT_OF_STOCK')) }

// ---- CRE-QA-05 stock loss / CRE-QA-06 private Scene ----
{ const t = fresh()
  ck('QA-05 CRE-01-PR05 and CRE-03-PR06 are Private for stock loss', ['CRE-01-PR05', 'CRE-03-PR06'].every(id => t.st(id).state === 'PRIVATE' && t.st(id).reasons.includes('TARGET_OUT_OF_STOCK') && !t.st(id).public))
  const back = worldWith(c => { for (const id of ['DS-01-P06', 'DS-13-P07']) c.products.find(p => p.product_id === id).stock = 5 })
  const x = statusOf(t.s, back, t.s.promotions.find(p => p.promotion_id === 'CRE-01-PR05'), 0), y = statusOf(t.s, back, t.s.promotions.find(p => p.promotion_id === 'CRE-03-PR06'), 0)
  ck('QA-05 stock returns: still Private (REVALIDATION_REQUIRED) until an explicit republish; republish then works', x.reasons.join() === 'REVALIDATION_REQUIRED' && y.reasons.join() === 'REVALIDATION_REQUIRED' && !x.public && (() => { t.world = back; const r = t.act({ type: 'REPUBLISH', account: 'AC-CRE-01', promotion_id: 'CRE-01-PR05' }); return r.ok && t.st('CRE-01-PR05').public && !t.st('CRE-03-PR06').public })())
  ck('QA-05 no change to the Seller Scene rules: a Product stock-out never hides a Scene', CAT.scenes.filter(s => s.seller_id === 'DS-01').every(s => W.scene(s.scene_id).public === (s.publication === 'PUBLISHED' && s.visibility === 'PUBLIC')))
  const f = fresh(), p4 = CAT.products.find(p => p.product_id === 'DS-06-P08'), sc = CAT.scenes.find(s => s.scene_id === 'DS-06-S05')
  ck('QA-06 CRE-05-PR04 is hidden by the Private Scene alone, despite Product stock', p4.stock > 0 && sc.visibility === 'PRIVATE' && f.st('CRE-05-PR04').reasons.join() === 'SCENE_PRIVATE' && !f.st('CRE-05-PR04').public) }

// ---- CRE-QA-07 revocation ----
{ const t = fresh(), reasons = (w, kmut) => { const s = structuredClone(t.s); if (kmut) kmut(s); return statusOf(s, w, s.promotions.find(p => p.promotion_id === 'CRE-02-PR06'), 0).reasons }
  const restock = worldWith(c => { c.products.find(p => p.product_id === 'DS-17-P09').stock = 4 })
  ck('QA-07 CRE-02-PR06 is blocked by the revoked consent AND by stock, each independently', t.st('CRE-02-PR06').reasons.includes('CONSENT_INVALID') && t.st('CRE-02-PR06').reasons.includes('TARGET_OUT_OF_STOCK') && reasons(restock).join() === 'CONSENT_INVALID' && reasons(W, s => { s.consents = s.consents.map(k => (k.consent_id === 'CRE-02-PR06-CONSENT' ? { ...k, status: 'APPROVED' } : k)) }).join() === 'TARGET_OUT_OF_STOCK')
  ck('QA-07 the revocation is on record (resolved CONSENT_REVOCATION case) and the Seller Owner decided in Seller context', FX.consents.find(c => c.consent_id === 'CRE-02-PR06-CONSENT').status === 'REVOKED' && FX.moderation_cases.some(k => k.reason === 'CONSENT_REVOCATION' && k.target_id === 'CRE-02-PR06' && k.status === 'ACTIONED')) }

// ---- CRE-QA-08 external business ----
{ const t = fresh(), x = publicPromotion(t.s, W, 'CRE-01-PR06'), ext = x.revision.external
  ck('QA-08 CRE-01-PR06 is an external business: no Seller account, no registered target, no consent, the exact disclaimer, a non-routable contact', x.revision.registered === null && !t.s.consents.some(c => c.promotion_id === 'CRE-01-PR06') && promotionLabel(t.s, x.promotion, x.revision) === 'EXTERNAL_BUSINESS' && LABEL_TEXT.EXTERNAL_BUSINESS === SRC.external_contacts[0].disclaimer.replace('’', "'") && /\.invalid(\/|$)/.test(ext.website) && ext.phones.length === 0 && !CAT.sellers.some(s => s.name === ext.business_name))
  let a = emptyAttribution(); const o = issueContext(a, t.s, W, referralSeam(x, 'FOLLOWING'), 'RC-1', isoAt(0)); a = o.state
  const arrive = record(a, t.s, W, { kind: 'SELLER_ARRIVAL', id: 'S1', seller_id: 'DS-01', context: o.context }, isoAt(0), { automated: false })
  const tap = record(a, t.s, W, { kind: 'EXTERNAL', id: 'T1', promotion_id: 'CRE-01-PR06', action: 'WEBSITE', context: o.context }, isoAt(0), { automated: false })
  ck('QA-08 contact is a simulated tap that credits no Seller; no Seller arrival, no cart / chat / review target exists for it', arrive.code === 'UNRELATED_TARGET' && tap.code === 'ACCEPTED' && tap.state.events.at(-1).seller_id === null && !('registered' in (referralSeam(x, 'FOLLOWING')) && referralSeam(x, 'FOLLOWING').registered_seller_id !== null)) }

// ---- CRE-QA-09 expired saved item ----
{ const t = fresh(), save = FX.saves.find(s => s.buyer_id === 'BY-07' && s.promotion_id === 'CRE-01-PR07')
  const cols = normalize([{ id: save.collection_id, name: 'Saved', isDefault: true, items: [`promotion:${save.promotion_id}`] }])
  ck('QA-09 BY-07 saved CRE-01-PR07 (EXPIRED): the save is kept, the Promotion is not public (tombstone), and unsave removes it', !!save && t.st('CRE-01-PR07').state === 'EXPIRED' && !publicPromotion(t.s, W, 'CRE-01-PR07') && isSaved(cols, 'promotion:CRE-01-PR07') && split(cols[0]).promotions.join() === 'CRE-01-PR07' && !isSaved(unsave(cols, 'promotion:CRE-01-PR07'), 'promotion:CRE-01-PR07') && OPS.collections.find(c => c.collection_id === save.collection_id).buyer_id === 'BY-07') }

// ---- CRE-QA-10 suspension ----
{ const t = fresh(), name = id => CAT.sellers.find(s => s.seller_id === id)?.name ?? id
  const all = t.s.promotions.filter(p => p.creator_id === 'CRE-08')
  ck('QA-10 CRE-08 is hidden: profile, public links, Search, Following, For You; every Promotion non-public', creatorOf(t.s, 'AC-CRE-08').state === 'SUSPENDED' && !creatorBySlug(t.s, 'elias-creator-demo') && searchCreators(t.s, 'elias').length === 0 && all.every(p => !promotionBySlug(t.s, W, p.public_slug) && !publicPromotion(t.s, W, p.promotion_id)) && searchPromotions(t.s, W, 'evening', name).every(x => x.promotion.creator_id !== 'CRE-08') && followedPromotions(t.s, W, ['CRE-08']).length === 0 && !sceneLeads(t.s, W).some(l => l.creator_id === 'CRE-08'))
  ck('QA-10 the history stays with the owner (history access allowed, notices with an appeal, no publishing)', creatorCan('AC-CRE-08', creatorOf(t.s, 'AC-CRE-08'), 'VIEW_HISTORY').allowed && creatorCan('AC-CRE-08', creatorOf(t.s, 'AC-CRE-08'), 'PUBLISH_PROMOTION').code === 'CREATOR_SUSPENDED' && creatorNotices(t.s, W, 'CRE-08').some(n => n.action === 'APPEAL')) }

// ---- CRE-QA-11 report and claim ----
{ const t = fresh()
  ck('QA-11 CRE-08-PR02 is RESTRICTED by the open complaint CRE-CASE-01 and not public', t.st('CRE-08-PR02').state === 'RESTRICTED' && !t.st('CRE-08-PR02').public && FX.moderation_cases[0].case_id === 'CRE-CASE-01' && FX.moderation_cases[0].outcome === 'TEMPORARY_SUPPRESSION')
  const claim = t.act({ type: 'REQUEST_CLAIM', member: owner('DS-03'), context: 'SELLER', promotion_id: 'CRE-08-PR02' })
  const draftSeller = t.act({ type: 'REQUEST_CLAIM', member: owner('DS-11'), context: 'SELLER', promotion_id: 'CRE-01-PR06' })
  ck('QA-11 a simulated claim cannot bypass anything: refused while restricted (NOT_CLAIMABLE); a Seller still in admission is refused (SELLER_NOT_VERIFIED)', !claim.ok && claim.code === 'NOT_CLAIMABLE' && !draftSeller.ok && draftSeller.code === 'SELLER_NOT_VERIFIED')
  const ok = t.act({ type: 'REQUEST_CLAIM', member: owner('DS-15'), context: 'SELLER', promotion_id: 'CRE-01-PR06' })
  const ack = t.act({ type: 'ACKNOWLEDGE_CLAIM', account: 'AC-CRE-01', promotion_id: 'CRE-01-PR06', claim_id: t.s.claims.at(-1)?.claim_id, targets: [{ type: 'PRODUCT', id: inStock('DS-15') }], disclosure: 'PAID' })
  ck('QA-11 an eligible claim converts only through the Creator acknowledgement AND the Seller decision (the external revision stays public until the Owner approves)', ok.ok && ack.ok && publicPromotion(t.s, W, 'CRE-01-PR06').revision.target_kind === 'EXTERNAL_BUSINESS' && t.act({ type: 'DECIDE_CONSENT', member: owner('DS-15'), context: 'SELLER', consent_id: t.s.consents.at(-1).consent_id, decision: 'APPROVE' }).ok && publicPromotion(t.s, W, 'CRE-01-PR06').revision.target_kind === 'REGISTERED_SELLER') }

// ---- CRE-QA-12 analytics ----
{ const t = fresh(), x = publicPromotion(t.s, W, 'CRE-01-PR01'), seed = referralSeam(x, 'SEARCH')
  let a = emptyAttribution(); const o = issueContext(a, t.s, W, seed, 'RC-1', isoAt(0)); a = o.state
  const step = (input) => { const r = record(a, t.s, W, input, isoAt(0), { automated: false }); a = r.state; return r.code }
  const prod = x.revision.registered.targets.find(tt => tt.type === 'PRODUCT').id
  ck('QA-12 no double counting: a retried view and a retried click carry the same id and count once', step({ kind: 'PROMOTION_VIEW', id: 'V1', promotion_id: 'CRE-01-PR01', context: o.context }) === 'ACCEPTED' && step({ kind: 'PROMOTION_VIEW', id: 'V1', promotion_id: 'CRE-01-PR01', context: o.context }) === 'DUPLICATE' && step({ kind: 'DESTINATION', id: 'A1', promotion_id: 'CRE-01-PR01', target: { type: 'PRODUCT', id: prod }, context: o.context }) === 'ACCEPTED' && step({ kind: 'DESTINATION', id: 'A1', promotion_id: 'CRE-01-PR01', target: { type: 'PRODUCT', id: prod }, context: o.context }) === 'DUPLICATE' && a.events.length === 2)
  step({ kind: 'SELLER_ARRIVAL', id: 'SV1', seller_id: 'DS-01', context: o.context })
  const m = measured(a.events, { creator_id: 'CRE-01' }, { from: '2026-01-01', to: '2026-12-31' })
  ck('QA-12 Seller arrivals are distinct from clicks (own counts, never merged)', m.counts.product_clicks === 1 && m.counts.seller_arrivals === 1 && !('total' in m.counts))
  const own = new Set(t.s.promotions.filter(p => p.creator_id === 'CRE-01').map(p => p.promotion_id))
  const b = baseline(FX.analytics, { from: '2026-01-01', to: '2026-12-31' }, row => own.has(row.promotion_id), 'CRE-01')
  const csv = toCsv([['metric', 'count'], ...METRICS.map(([k, label]) => [label, m.counts[k]]), ...metricRows('SYNTHETIC_BASELINE', 'all', ['CRE-01'], b.counts, SELLER_METRICS)])
  ck('QA-12 no financial metric (no money, revenue, sales, orders, commission) and no raw Buyer id or account in the export or the measured events', !/revenue|sales|orders?|commission|ETB|price|payment|purchase/i.test(METRICS.map(x => x[1]).join(' ')) && !/BY-\d|AC-BY|AC-CRE|AC-DS/.test(csv + JSON.stringify(a.events)) && FX.analytics.promotion_weekly.every(r => r.synthetic === true) && /SYNTHETIC/.test(FX.analytics.label)) }

// ---- CRE-QA-13 discovery ----
{ const t = fresh(), name = id => CAT.sellers.find(s => s.seller_id === id)?.name ?? id
  const creators = searchCreators(t.s, 'amira'), promos = searchPromotions(t.s, W, 'wardrobe', name)
  ck('QA-13 Creators and Promotions are typed separately in Search (different record shapes)', creators.every(c => 'creator_id' in c && !('promotion' in c)) && promos.every(p => 'promotion' in p) && creators.length === 1 && promos.length === 1)
  const by01 = FX.follows.filter(f => f.buyer_id === 'BY-01').map(f => f.creator_id)
  const items = followedPromotions(t.s, W, by01)
  ck('QA-13 Following merges only eligible items (BY-01 follows CRE-01, CRE-03, CRE-05: only their public Promotions)', by01.join() === 'CRE-01,CRE-03,CRE-05' && items.length > 0 && items.every(x => statusOf(t.s, W, x.promotion).public) && !items.some(x => ['CRE-01-PR05', 'CRE-03-PR06', 'CRE-05-PR04', 'CRE-01-PR03'].includes(x.promotion.promotion_id)))
  const today = ['A', 'B', 'C', 'D', 'E']
  ck('QA-13 For You stays Scene-only by default: placement OFF (policy fyp_scene_led_enabled false) leaves the feed unchanged', FX.metadata.founder.policy.fyp_scene_led_enabled === false && DEFAULT_PLACEMENT.enabled === false && placeCreatorAttributions(today, sceneLeads(t.s, W)).map(u => u.scene).join() === today.join() && placeCreatorAttributions(today, sceneLeads(t.s, W)).every(u => !u.lead)) }

// ---- CRE-QA-14 account isolation ----
{ const t = fresh()
  const amira = creatorOf(t.s, 'AC-CRE-01')
  ck('QA-14 a Buyer Account is not a Creator Account (AC-BY-01 vs AC-CRE-01); a Buyer cannot act in Creator mode', buyerAccount('BY-01') === 'AC-BY-01' && buyerAccount('BY-01') !== amira.account_id && t.act({ type: 'PIN', account: buyerAccount('BY-01'), promotion_id: 'CRE-01-PR01' }).code === 'NOT_OWNER')
  ck('QA-14 private notices stay scoped: each Creator sees only their own; saves live in the Buyer\'s own collection', t.s.creators.every(c => creatorNotices(t.s, W, c.creator_id).every(n => !n.promotion_id || t.s.promotions.find(p => p.promotion_id === n.promotion_id).creator_id === c.creator_id)) && FX.saves.every(s => OPS.collections.find(c => c.collection_id === s.collection_id).buyer_id === s.buyer_id && OPS.collections.find(c => c.collection_id === s.collection_id).visibility === 'PRIVATE') && FX.notifications.every(n => t.s.creators.some(c => c.creator_id === n.creator_id)))
  const expect = { 'CRE-01-PR04': 'PARTNERSHIP_PENDING', 'CRE-01-PR05': 'TARGET_OUT_OF_STOCK', 'CRE-02-PR06': 'CONSENT_REVOKED', 'CRE-03-PR06': 'TARGET_OUT_OF_STOCK', 'CRE-05-PR04': 'SCENE_PRIVATE', 'CRE-08-PR02': 'RESTRICTION_NOTICE' }
  ck('QA-14 every founder action notification is explained by the Creator\'s own records (a derived Private / moderation notice, or the visible pending request)', FX.notifications.filter(n => n.promotion_id).every(n => { const nn = creatorNotices(t.s, W, n.creator_id); const p = t.s.promotions.find(x => x.promotion_id === n.promotion_id); return expect[n.promotion_id] === n.event && (nn.some(x => x.promotion_id === n.promotion_id) || (n.event === 'PARTNERSHIP_PENDING' && t.s.consents.some(k => k.promotion_id === p.promotion_id && k.status === 'REQUESTED'))) })) }

// ---- CRE-QA-15 media readiness ----
{ const t = fresh(), intended = new Map(SRC.promotions.map(p => [p.promotion_id, p.intended_state]))
  ck('QA-15 with the validated images the public Promotions are exactly the 19 intended-ACTIVE ones (media never publishes a Private / Scheduled / Expired / Restricted / Draft one)', t.s.promotions.filter(p => t.st(p.promotion_id).public).map(p => p.promotion_id).sort().join() === SRC.promotions.filter(p => p.intended_state === 'ACTIVE').map(p => p.promotion_id).sort().join() && t.s.promotions.every(p => (intended.get(p.promotion_id) === 'ACTIVE') === t.st(p.promotion_id).public))
  const noImage = structuredClone(t.s); noImage.revisions = noImage.revisions.map(r => ({ ...r, images: r.images.map(i => ({ ...i, status: 'PROCESSING' })) }))
  ck('QA-15 no valid image means no public Promotion (every revision with a non-READY image is MEDIA_UNAVAILABLE)', noImage.promotions.every(p => !statusOf(noImage, W, p).public) && statusOf(noImage, W, noImage.promotions.find(p => p.promotion_id === 'CRE-01-PR01')).reasons.includes('MEDIA_UNAVAILABLE')) }

// ---- CRE-QA-16 no real integrations ----
{ const t = fresh(), real = applyAdmission(t.s, { type: 'LINK', account: 'AC-CRE-07', provider: 'TIKTOK', subject: 'tiktok_real_user_991', handle: '@real', followers: 90000 })
  ck('QA-16 provider links are simulation-only: SIM subjects, example hosts, no real subject accepted (PROVIDER_SCOPE_MISSING)', FX.social_links.every(l => l.simulated === true && /^sim-/i.test(l.provider_subject_id) && /\.example\//.test(l.canonical_url)) && !real.ok && real.code === 'PROVIDER_SCOPE_MISSING' && simulatedIdentities('AC-CRE-06', '@x', 'TIKTOK').every(i => /^(SIM-|sim-cre-)/.test(i.subject)))
  ck('QA-16 external contacts cannot dial or navigate: no phone number at all, only non-routable .invalid websites; simulated post links on .example hosts', FX.promotion_revisions.filter(r => r.external).every(r => r.external.phones.length === 0 && /\.invalid(\/|$)/.test(r.external.website)) && FX.promotion_revisions.every(r => /\.example\//.test(r.source.url)) && SRC.external_contacts.every(e => e.contact_value_status === 'NON_ROUTABLE_SIMULATION_ONLY' && /Simulate tap/.test(e.outbound_behavior))) }

// ---- CRE-QA-17 reject and appeal ----
{ let s = seedAdmission(FX); const act = a => { const r = applyAdmission(s, a); s = r.state; return r }
  let r = act({ type: 'DECIDE', operator: 'OP-FO-01', creator_id: 'CRE-06', reviewed_revision: 1, decision: 'REJECT', reason: 'Identity evidence incomplete.' })
  const app1 = s.applications.find(a => a.creator_id === 'CRE-06' && a.revision === 1)
  ck('QA-17 an Operator rejects Mikael (CRE-06) with a recorded reason', r.ok && creatorOf(s, 'AC-CRE-06').state === 'REJECTED' && app1.decision.reason === 'Identity evidence incomplete.' && app1.decision.operator_id === 'OP-FO-01')
  r = act({ type: 'SUBMIT', account: 'AC-CRE-06', note: 'Added evidence.' })
  const stale = act({ type: 'DECIDE', operator: 'OP-FO-02', creator_id: 'CRE-06', reviewed_revision: 1, decision: 'APPROVE', reason: '' })
  ck('QA-17 controlled resubmission creates revision 2 (revision 1 SUPERSEDED, decision kept); approving the stale revision is refused (STALE_REVISION)', r.ok && s.applications.filter(a => a.creator_id === 'CRE-06').length === 2 && s.applications.find(a => a.creator_id === 'CRE-06' && a.revision === 1).status === 'SUPERSEDED' && !stale.ok && stale.code === 'STALE_REVISION' && creatorOf(s, 'AC-CRE-06').state === 'PENDING_REVIEW')
  const ok = act({ type: 'DECIDE', operator: 'OP-FO-02', creator_id: 'CRE-06', reviewed_revision: 2, decision: 'APPROVE', reason: '' })
  ck('QA-17 the current revision (exactly 25,000, one verified provider) is approved', ok.ok && creatorOf(s, 'AC-CRE-06').state === 'APPROVED') }

console.log(`\ncreator-scenarios: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
