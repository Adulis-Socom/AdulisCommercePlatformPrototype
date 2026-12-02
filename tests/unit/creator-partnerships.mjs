// PROM-002 / PROM-003 (Batch 29F, part 2): Seller partnerships, revocation, verified claiming of external business references and replay fidelity, no
// browser (src/creator/authoring.ts through applyCreator; replay through promotions.ts `replayLog`, the function the store's load() uses). Owner-only Seller
// decisions in Seller context (a Creator who owns the Seller, CRE-02 Nahom / DS-19, is refused in Creator context), scope mismatch, Creator withdrawal,
// revocation request -> Founder Operator resolution -> suppression, explicit claim by an ACTIVE Seller only, Creator acknowledgement or dispute, atomic
// conversion, no inference between external references, and BUG-29F-3 (a Promotion published while eligible survives a later stock-out + reload).
// `node tests/unit/creator-partnerships.mjs`
import { readFileSync } from 'node:fs'
import { seedAdmission } from '../../src/creator/admission.ts'
import { applyCreator, replayLog, statusOf } from '../../src/creator/promotions.ts'
import { currentRevision, suppressions } from '../../src/creator/authoring.ts'
import { consentCovers, worldFromMarketplace } from '../../src/creator/rules.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 500)}`); ok ? pass++ : fail++ }
const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
const FX = json('../../src/creator/data/fixtures.json')
const CAT = json('../../src/marketplace/data/catalogue.json'), OPS = json('../../src/marketplace/data/operations.json')
let cat = structuredClone(CAT)
let W = worldFromMarketplace(cat, OPS.team_members)
const edit = fn => { fn(cat); W = worldFromMarketplace(cat, OPS.team_members) }
let s = seedAdmission(FX)
const log = []
const act = a => { const r = applyCreator(s, a, W); if (r.state !== s) log.push(a); s = r.state; return r }
const latch = () => { const due = suppressions(s, W); return due.length ? act({ type: 'SUPPRESS', promotions: due }) : null }
const P = id => s.promotions.find(p => p.promotion_id === id)
const st = id => statusOf(s, W, P(id))
const owner = seller => OPS.team_members.find(m => m.seller_id === seller && m.relationship_type === 'OWNERSHIP').member_id
const team = seller => OPS.team_members.find(m => m.seller_id === seller && m.relationship_type === 'TEAM').member_id
const inStock = (seller, skip = []) => CAT.products.find(p => p.seller_id === seller && p.publication === 'PUBLISHED' && p.stock > 3 && !skip.includes(p.product_id))?.product_id
const MEKDES = 'AC-CRE-01', BINIAM = 'AC-DS-19-TM01', TSION = 'AC-CRE-04', HAIR = 'AC-CRE-03', OP = 'OP-FO-01'
const draft = (business, extra = {}) => ({
  title: 'Weekend layers', description: 'Three ways to wear it.', images: [{ alt: 'Creator photo of the outfit' }],
  source: { provider: 'TIKTOK', url: 'https://www.tiktok.com/@demo/video/7000001' }, business, disclosure: 'PAID',
  start_at: '2026-11-27T09:00:00+03:00', expires_at: '2027-01-31T23:59:00+03:00', ...extra,
})
const reg = (seller, targets) => ({ kind: 'REGISTERED_SELLER', seller_id: seller, targets })
const author = (account, d) => { act({ type: 'CREATE_DRAFT', account, draft: d }); const id = s.promotions.at(-1).promotion_id; const r = act({ type: 'PUBLISH', account, promotion_id: id }); return { id, r, req: s.consents.filter(c => c.promotion_id === id).at(-1) } }

// ---------- 1. who decides: Owner only, Seller context only (CRT-02 owns DS-19) ----------
const p19 = inStock('DS-19')
const self = author(BINIAM, draft(reg('DS-19', [{ type: 'PRODUCT', id: p19 }]), { disclosure: 'SELF_PROMOTION' }))
ck('CRE-02 sends a Self-promotion request to its own Seller DS-19 (type SELF_PROMOTION, PENDING_SELLER)', self.r.ok && self.req.status === 'REQUESTED' && self.req.type === 'SELF_PROMOTION' && st(self.id).state === 'PENDING_SELLER', [self.r, self.req])
let r = act({ type: 'DECIDE_CONSENT', member: owner('DS-19'), context: 'CREATOR', consent_id: self.req.consent_id, decision: 'APPROVE' })
ck('the same Account (DS-19 Owner = CRE-02) is refused in Creator context (WRONG_CONTEXT)', !r.ok && r.code === 'WRONG_CONTEXT', r)
r = act({ type: 'DECIDE_CONSENT', member: team('DS-19'), context: 'SELLER', consent_id: self.req.consent_id, decision: 'APPROVE' })
ck('a DS-19 team member (not the Owner) is refused in Seller context (NOT_OWNER: no invented team grant)', !r.ok && r.code === 'NOT_OWNER', r)
r = act({ type: 'DECIDE_CONSENT', member: owner('DS-01'), context: 'SELLER', consent_id: self.req.consent_id, decision: 'APPROVE' })
ck('another Seller\'s Owner is refused (NOT_OWNER)', !r.ok && r.code === 'NOT_OWNER', r)
r = act({ type: 'DECIDE_CONSENT', member: owner('DS-19'), context: 'SELLER', consent_id: self.req.consent_id, decision: 'APPROVE' })
ck('the DS-19 Owner approves in Seller context: published, ACTIVE, decision audited with actor and context', r.ok && st(self.id).state === 'ACTIVE' && s.consents.find(c => c.consent_id === self.req.consent_id).decision_actor === owner('DS-19') && s.consents.find(c => c.consent_id === self.req.consent_id).decision_context === 'SELLER', r)

// ---------- 2. decline, Creator withdrawal, scope mismatch ----------
const [pa, pb] = [inStock('DS-01'), inStock('DS-01', [inStock('DS-01')])]
const D = author(MEKDES, draft(reg('DS-01', [{ type: 'PRODUCT', id: pa }])))
r = act({ type: 'DECIDE_CONSENT', member: owner('DS-01'), context: 'SELLER', consent_id: D.req.consent_id, decision: 'DECLINE', reason: 'Not a fit this season' })
ck('decline: DECLINED with the reason, the Promotion stays a Draft (nothing public)', r.ok && s.consents.find(c => c.consent_id === D.req.consent_id).status === 'DECLINED' && s.consents.find(c => c.consent_id === D.req.consent_id).reason === 'Not a fit this season' && st(D.id).state === 'DRAFT' && !st(D.id).public, r)
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: D.id })
const D2 = s.consents.filter(c => c.promotion_id === D.id).at(-1)
ck('after a decline the Creator may resubmit (a new REQUESTED record)', r.ok && D2.status === 'REQUESTED' && D2.consent_id !== D.req.consent_id, [r, D2])
r = act({ type: 'WITHDRAW_REQUEST', account: TSION, promotion_id: D.id })
ck('another Creator cannot withdraw it (NOT_OWNER)', !r.ok && r.code === 'NOT_OWNER', r)
r = act({ type: 'WITHDRAW_REQUEST', account: MEKDES, promotion_id: D.id })
ck('the Creator withdraws its pending request: WITHDRAWN, back to Draft', r.ok && s.consents.find(c => c.consent_id === D2.consent_id).status === 'WITHDRAWN' && st(D.id).state === 'DRAFT', r)
r = act({ type: 'DECIDE_CONSENT', member: owner('DS-01'), context: 'SELLER', consent_id: D2.consent_id, decision: 'APPROVE' })
ck('the Seller can no longer approve a withdrawn request (NOT_REQUESTED)', !r.ok && r.code === 'NOT_REQUESTED', r)
r = act({ type: 'WITHDRAW_REQUEST', account: MEKDES, promotion_id: D.id })
ck('nothing left to withdraw (NO_REQUEST)', !r.ok && r.code === 'NO_REQUEST', r)
// approve, then a material change (another target) needs a new consent: the old one does not cover the new scope
act({ type: 'PUBLISH', account: MEKDES, promotion_id: D.id })
const D3 = s.consents.filter(c => c.promotion_id === D.id).at(-1)
act({ type: 'DECIDE_CONSENT', member: owner('DS-01'), context: 'SELLER', consent_id: D3.consent_id, decision: 'APPROVE' })
act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: D.id, draft: draft(reg('DS-01', [{ type: 'PRODUCT', id: pa }, { type: 'PRODUCT', id: pb }])) })
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: D.id })
const D4 = s.consents.filter(c => c.promotion_id === D.id).at(-1)
const r2 = s.revisions.find(x => x.promotion_id === D.id && x.revision_no === D4.revision_no)
ck('scope mismatch: an added target needs a new Seller request; the approved consent does not cover the new revision; revision 1 stays public', r.ok && D4.status === 'REQUESTED' && D4.revision_no === 2 && !consentCovers(s.consents.find(c => c.consent_id === D3.consent_id), P(D.id), r2) && st(D.id).state === 'ACTIVE' && P(D.id).current_revision === 1, [r, D4])
act({ type: 'WITHDRAW_REQUEST', account: MEKDES, promotion_id: D.id })
ck('withdrawing the revision-2 request keeps revision 1 public under its consent', st(D.id).state === 'ACTIVE' && P(D.id).current_revision === 1 && P(D.id).draft_revision === 2)

// ---------- 3. revocation: Seller requests, Founder Operator resolves, the Promotion is suppressed ----------
const con = s.consents.find(c => c.consent_id === D3.consent_id)
r = act({ type: 'REQUEST_REVOCATION', member: owner('DS-01'), context: 'CREATOR', consent_id: con.consent_id, reason: 'x' })
ck('revocation through Creator context refused (WRONG_CONTEXT)', !r.ok && r.code === 'WRONG_CONTEXT', r)
r = act({ type: 'REQUEST_REVOCATION', member: team('DS-01'), context: 'SELLER', consent_id: con.consent_id, reason: 'x' })
ck('revocation by a non-Owner refused (NOT_OWNER)', !r.ok && r.code === 'NOT_OWNER', r)
r = act({ type: 'REQUEST_REVOCATION', member: owner('DS-01'), context: 'SELLER', consent_id: con.consent_id, reason: '  ' })
ck('revocation without a documented reason refused (REASON_REQUIRED)', !r.ok && r.code === 'REASON_REQUIRED', r)
const cases0 = s.cases.length
r = act({ type: 'REQUEST_REVOCATION', member: owner('DS-01'), context: 'SELLER', consent_id: con.consent_id, reason: 'The Creator misdescribes the blazer' })
const kase = s.cases.at(-1)
ck('revocation requested: REVOCATION_REQUESTED, an OPEN CONSENT_REVOCATION case, and the Promotion stays ACTIVE until resolved (CPD-010)', r.ok && s.consents.find(c => c.consent_id === con.consent_id).status === 'REVOCATION_REQUESTED' && s.cases.length === cases0 + 1 && kase.reason === 'CONSENT_REVOCATION' && kase.status === 'OPEN' && kase.reporter_kind === 'SELLER' && st(D.id).state === 'ACTIVE', [r, kase])
r = act({ type: 'REQUEST_REVOCATION', member: owner('DS-01'), context: 'SELLER', consent_id: con.consent_id, reason: 'again' })
ck('a second request on the same consent refused (NOT_APPROVED)', !r.ok && r.code === 'NOT_APPROVED', r)
r = act({ type: 'RESOLVE_REVOCATION', operator: 'OP-STAFF-01', consent_id: con.consent_id, decision: 'REVOKE', reason: 'x' })
ck('only a Founder Operator resolves (UNKNOWN_OPERATOR)', !r.ok && r.code === 'UNKNOWN_OPERATOR', r)
r = act({ type: 'RESOLVE_REVOCATION', operator: OP, consent_id: con.consent_id, decision: 'KEEP', reason: 'Description is accurate' })
ck('KEEP: the partnership is approved again and the case dismissed', r.ok && s.consents.find(c => c.consent_id === con.consent_id).status === 'APPROVED' && s.cases.find(k => k.case_id === kase.case_id).status === 'DISMISSED' && st(D.id).public, r)
act({ type: 'REQUEST_REVOCATION', member: owner('DS-01'), context: 'SELLER', consent_id: con.consent_id, reason: 'Stopped working together' })
r = act({ type: 'RESOLVE_REVOCATION', operator: OP, consent_id: con.consent_id, decision: 'REVOKE', reason: 'Seller ended the partnership' })
ck('REVOKE: consent REVOKED, the canonical state is Private CONSENT_INVALID at once (no public read)', r.ok && s.consents.find(c => c.consent_id === con.consent_id).status === 'REVOKED' && st(D.id).state === 'PRIVATE' && st(D.id).reasons.includes('CONSENT_INVALID') && !st(D.id).public, [r, st(D.id)])
latch()
ck('the suppression latch records it Private; the published revision is kept as evidence', P(D.id).state === 'PRIVATE' && P(D.id).private_reason === 'CONSENT_INVALID' && !!currentRevision(s, P(D.id)))
r = act({ type: 'REPUBLISH', account: MEKDES, promotion_id: D.id })
ck('the Creator cannot simply republish a revoked partnership (DRAFT_OPEN / NOT_ELIGIBLE: a new request is needed)', !r.ok, r)
const m13 = FX.consents.find(c => c.consent_id === 'CRE-03-PR02-CONSENT')
act({ type: 'REQUEST_REVOCATION', member: owner('DS-13'), context: 'SELLER', consent_id: m13.consent_id, reason: 'The partnership ended' })
const kase13 = s.cases.at(-1)
r = act({ type: 'RESOLVE_REVOCATION', operator: 'OP-FO-02', consent_id: m13.consent_id, decision: 'REVOKE', reason: 'Seller ended the partnership' })
latch()
ck('founder CRE-03-PR02 (CRE-QA-07): the DS-13 Owner requests, the OTHER Founder Operator resolves REVOKE, the case closes and the Promotion is Private CONSENT_INVALID', r.ok && s.cases.find(k => k.case_id === kase13.case_id).status === 'ACTIONED' && s.cases.find(k => k.case_id === kase13.case_id).outcome === 'REVOKE_CONSENT' && st('CRE-03-PR02').state === 'PRIVATE' && st('CRE-03-PR02').reasons.includes('CONSENT_INVALID'), [r, st('CRE-03-PR02')])
const f06 = s.consents.find(c => c.consent_id === 'CRE-02-PR06-CONSENT')
ck('founder CRE-02-PR06 (CRE-QA-07): consent REVOKED and stock gone are two independent reasons, both reported, never public', f06.status === 'REVOKED' && st('CRE-02-PR06').reasons.includes('CONSENT_INVALID') && st('CRE-02-PR06').reasons.includes('TARGET_OUT_OF_STOCK') && !st('CRE-02-PR06').public, st('CRE-02-PR06'))

// ---------- 4. verified claiming of an external business reference ----------
r = act({ type: 'REQUEST_CLAIM', member: owner('DS-11'), context: 'SELLER', promotion_id: 'CRE-03-PR05' })
ck('DS-11 (a DRAFT Seller still in admission) cannot claim (SELLER_NOT_VERIFIED: no registration bypass)', !r.ok && r.code === 'SELLER_NOT_VERIFIED', r)
r = act({ type: 'REQUEST_CLAIM', member: owner('DS-15'), context: 'CREATOR', promotion_id: 'CRE-03-PR05' })
ck('a claim through Creator context refused (WRONG_CONTEXT)', !r.ok && r.code === 'WRONG_CONTEXT', r)
r = act({ type: 'REQUEST_CLAIM', member: team('DS-15') ?? 'none', context: 'SELLER', promotion_id: 'CRE-03-PR05' })
ck('a claim by a non-Owner refused (NOT_OWNER)', !r.ok && r.code === 'NOT_OWNER', r)
r = act({ type: 'REQUEST_CLAIM', member: owner('DS-15'), context: 'SELLER', promotion_id: 'CRE-01-PR01' })
ck('a registered Promotion cannot be claimed (NOT_EXTERNAL)', !r.ok && r.code === 'NOT_EXTERNAL', r)
r = act({ type: 'REQUEST_CLAIM', member: owner('DS-15'), context: 'SELLER', promotion_id: 'CRE-03-PR05' })
const claim = s.claims.at(-1)
ck('DS-15 (ACTIVE) claims CRE-03-PR05 explicitly: REQUESTED, not acknowledged, with its own BUSINESS_CLAIM case; nothing public changes', r.ok && claim.promotion_id === 'CRE-03-PR05' && claim.claimant_seller_id === 'DS-15' && claim.status === 'REQUESTED' && !claim.creator_acknowledged && s.cases.find(k => k.case_id === claim.case_id)?.reason === 'BUSINESS_CLAIM' && st('CRE-03-PR05').state === 'ACTIVE' && !!currentRevision(s, P('CRE-03-PR05')).external, [r, claim])
r = act({ type: 'REQUEST_CLAIM', member: owner('DS-15'), context: 'SELLER', promotion_id: 'CRE-03-PR05' })
ck('a Promotion with an open claim cannot be claimed again (CLAIM_OPEN)', !r.ok && r.code === 'CLAIM_OPEN', r)
// never infer two external references are the same business: claiming one touches that reference only
r = act({ type: 'REQUEST_CLAIM', member: owner('DS-02'), context: 'SELLER', promotion_id: 'CRE-01-PR06' })
const claim9 = s.claims.at(-1)
ck('claiming CRE-01-PR06 links that one reference only: the other external references get no claim and no change', r.ok && claim9.promotion_id === 'CRE-01-PR06' && s.claims.length === 2 && JSON.stringify(s.revisions.filter(x => x.promotion_id === 'CRE-02-PR05')) === JSON.stringify(FX.promotion_revisions.filter(x => x.promotion_id === 'CRE-02-PR05')), r)
r = act({ type: 'DISPUTE_CLAIM', account: MEKDES, promotion_id: 'CRE-01-PR06', claim_id: claim9.claim_id, reason: '' })
ck('dispute needs a reason (REASON_REQUIRED)', !r.ok && r.code === 'REASON_REQUIRED', r)
r = act({ type: 'DISPUTE_CLAIM', account: MEKDES, promotion_id: 'CRE-01-PR06', claim_id: claim9.claim_id, reason: 'Kora Menswear is not the cafe I promoted' })
ck('the Creator disputes: DISPUTED, the case stays OPEN for Operator review (29I), CRE-01-PR06 unchanged', r.ok && s.claims.find(c => c.claim_id === claim9.claim_id).status === 'DISPUTED' && s.cases.find(k => k.case_id === claim9.case_id).status === 'OPEN' && st('CRE-01-PR06').state === 'ACTIVE', r)
r = act({ type: 'ACKNOWLEDGE_CLAIM', account: MEKDES, promotion_id: 'CRE-01-PR06', claim_id: claim9.claim_id, targets: [{ type: 'PRODUCT', id: inStock('DS-02') }], disclosure: 'PAID' })
ck('a disputed claim cannot be acknowledged afterwards (CLAIM_NOT_OPEN)', !r.ok && r.code === 'CLAIM_NOT_OPEN', r)
const p15 = inStock('DS-15'), p15b = inStock('DS-15', [inStock('DS-15')])
r = act({ type: 'ACKNOWLEDGE_CLAIM', account: MEKDES, promotion_id: 'CRE-03-PR05', claim_id: claim.claim_id, targets: [{ type: 'PRODUCT', id: p15 }], disclosure: 'GIFTED' })
ck('another Creator cannot acknowledge (NOT_OWNER)', !r.ok && r.code === 'NOT_OWNER', r)
r = act({ type: 'ACKNOWLEDGE_CLAIM', account: HAIR, promotion_id: 'CRE-03-PR05', claim_id: claim.claim_id, targets: [], disclosure: 'GIFTED' })
ck('acknowledgement needs at least one registered target (NO_TARGETS)', !r.ok && r.code === 'NO_TARGETS', r)
r = act({ type: 'ACKNOWLEDGE_CLAIM', account: HAIR, promotion_id: 'CRE-03-PR05', claim_id: claim.claim_id, targets: [{ type: 'PRODUCT', id: inStock('DS-01') }], disclosure: 'GIFTED' })
ck('targets must belong to the claimant Seller (MIXED_SELLER)', !r.ok && r.code === 'MIXED_SELLER', r)
r = act({ type: 'ACKNOWLEDGE_CLAIM', account: HAIR, promotion_id: 'CRE-03-PR05', claim_id: claim.claim_id, targets: [{ type: 'PRODUCT', id: p15 }, { type: 'PRODUCT', id: p15b }], disclosure: 'GIFTED' })
const convReq = s.consents.filter(c => c.promotion_id === 'CRE-03-PR05').at(-1)
const convDraft = s.revisions.find(x => x.promotion_id === 'CRE-03-PR05' && x.revision_no === P('CRE-03-PR05').draft_revision)
ck('acknowledged: a registered draft revision (DS-15, two targets, no external contacts) and a REQUESTED consent to DS-15; the external revision stays public meanwhile', r.ok && s.claims.find(c => c.claim_id === claim.claim_id).creator_acknowledged && convDraft.target_kind === 'REGISTERED_SELLER' && convDraft.registered.seller_id === 'DS-15' && convDraft.external === null && convReq.status === 'REQUESTED' && convReq.seller_id === 'DS-15' && convReq.revision_no === convDraft.revision_no && st('CRE-03-PR05').state === 'ACTIVE' && currentRevision(s, P('CRE-03-PR05')).target_kind === 'EXTERNAL_BUSINESS', [r, convReq])
const extRev = currentRevision(s, P('CRE-03-PR05')).revision_no
r = act({ type: 'DECIDE_CONSENT', member: owner('DS-19'), context: 'SELLER', consent_id: convReq.consent_id, decision: 'APPROVE' })
ck('only the claimant Seller\'s Owner confirms the conversion (NOT_OWNER for DS-19)', !r.ok && r.code === 'NOT_OWNER', r)
r = act({ type: 'DECIDE_CONSENT', member: owner('DS-15'), context: 'SELLER', consent_id: convReq.consent_id, decision: 'APPROVE' })
const now05 = currentRevision(s, P('CRE-03-PR05'))
ck('confirmed: converted atomically (registered revision current, external revision SUPERSEDED, claim APPROVED, case CLAIM_CONVERTED) and ACTIVE', r.ok && now05.target_kind === 'REGISTERED_SELLER' && now05.external === null && s.revisions.find(x => x.promotion_id === 'CRE-03-PR05' && x.revision_no === extRev).status === 'SUPERSEDED' && s.claims.find(c => c.claim_id === claim.claim_id).status === 'APPROVED' && s.cases.find(k => k.case_id === claim.case_id).outcome === 'CLAIM_CONVERTED' && st('CRE-03-PR05').state === 'ACTIVE', [r, st('CRE-03-PR05')])
r = act({ type: 'EDIT_DRAFT', account: HAIR, promotion_id: 'CRE-03-PR05', draft: draft({ kind: 'EXTERNAL_BUSINESS', business_name: 'Sage Mirror Hair Studio', phones: [], website: 'https://example.invalid/x', address: null, social_links: [] }) })
ck('after conversion the Promotion cannot switch back to external (BUSINESS_KIND_LOCKED)', !r.ok && r.code === 'BUSINESS_KIND_LOCKED', r)
// CRE-QA-11: the restricted founder reference CRE-08-PR02 cannot be claimed while moderation restricts it (the claim path never lifts a restriction)
r = act({ type: 'REQUEST_CLAIM', member: owner('DS-03'), context: 'SELLER', promotion_id: 'CRE-08-PR02' })
ck('CRE-QA-11: a claim on the restricted CRE-08-PR02 is refused (NOT_CLAIMABLE); it stays RESTRICTED and not public, and a claim never bypasses Seller admission and consent', !r.ok && r.code === 'NOT_CLAIMABLE' && st('CRE-08-PR02').state === 'RESTRICTED' && !st('CRE-08-PR02').public && !s.claims.some(c => c.promotion_id === 'CRE-08-PR02'), r)

// ---------- 5. replay fidelity (BUG-29F-3) ----------
const seed = seedAdmission(FX)
const replayed = replayLog(seed, log, W)
ck('replay with unchanged facts reproduces the same state', JSON.stringify(replayed.state) === JSON.stringify(s) && replayed.log.length === log.length, { log: log.length, kept: replayed.log.length })
// a Promotion published while eligible, then the tagged Product goes out of stock (no latch has run yet: the reload happens first)
const fresh = []
let t = seedAdmission(FX)
const play = a => { const res = applyCreator(t, a, W); if (res.state !== t) fresh.push(a); t = res.state; return res }
const pr = inStock('DS-04')
play({ type: 'CREATE_DRAFT', account: MEKDES, draft: draft(reg('DS-04', [{ type: 'PRODUCT', id: pr }])) })
const RP = t.promotions.at(-1).promotion_id
play({ type: 'PUBLISH', account: MEKDES, promotion_id: RP })
play({ type: 'DECIDE_CONSENT', member: owner('DS-04'), context: 'SELLER', consent_id: t.consents.at(-1).consent_id, decision: 'APPROVE' })
ck(`${RP} published while eligible (ACTIVE)`, statusOf(t, W, t.promotions.find(p => p.promotion_id === RP)).state === 'ACTIVE')
const W0 = W
edit(c => { c.products.find(p => p.product_id === pr).stock = 0 })
let naive = seedAdmission(FX)
for (const a of fresh) naive = applyCreator(naive, a, W).state
ck('the bug: re-checking stock during replay drops the PUBLISH and the Promotion silently reverts to an unpublished Draft', naive.promotions.find(p => p.promotion_id === RP).current_revision === null && statusOf(naive, W, naive.promotions.find(p => p.promotion_id === RP)).state === 'DRAFT')
const back = replayLog(seedAdmission(FX), fresh, W)
const bp = () => back.state.promotions.find(p => p.promotion_id === RP)
ck('the fix: replay keeps every accepted action and the published revision', back.log.length === fresh.length && bp().current_revision === 1, back.log.length)
ck('current ineligibility is visible at once through the canonical state (Private, TARGET_OUT_OF_STOCK)', statusOf(back.state, W, bp()).state === 'PRIVATE' && statusOf(back.state, W, bp()).reasons.includes('TARGET_OUT_OF_STOCK'))
const due = suppressions(back.state, W)
const latched = applyCreator(back.state, { type: 'SUPPRESS', promotions: due }, W).state
ck('the suppression latch then records it Private; restock does not resurrect it (explicit revalidation)', due.some(d => d.promotion_id === RP) && latched.promotions.find(p => p.promotion_id === RP).state === 'PRIVATE' && statusOf(latched, W0, latched.promotions.find(p => p.promotion_id === RP)).state === 'PRIVATE')
ck('replay still drops structurally impossible actions (unknown Promotion)', replayLog(seedAdmission(FX), [{ type: 'PIN', account: MEKDES, promotion_id: 'CRE-99-PR01' }], W).log.length === 0)

console.log(`\ncreator-partnerships: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
