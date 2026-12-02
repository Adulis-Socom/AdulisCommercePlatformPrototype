// CRE-OPS-01 (Batch 29I): report-driven Creator / Promotion moderation and scoped Creator notices, no browser (src/creator/moderation.ts and
// src/creator/notices.ts through applyCreator, the function the store folds). Reports (who may report what, public targets only, dedupe, no self-report,
// immutable evidence), restriction, suspension hiding EVERY public projection at once, appeal -> restore with a current eligibility recheck, no automatic
// resurrection, separation of duties (self-decision refused, the appeal reviewed by the other Founder Operator), disputed claim review, audited contact
// correction, append-only history, and notices that derive from state and grant nothing.
// `node tests/unit/creator-moderation.mjs`
import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { seedAdmission } from '../../src/creator/admission.ts'
import { applyCreator, replayLog, statusOf } from '../../src/creator/promotions.ts'
import { currentRevision } from '../../src/creator/authoring.ts'
import { worldFromMarketplace } from '../../src/creator/rules.ts'
import { creatorBySlug, followedPromotions, promotionBySlug, publicProfilePromotions, publicPromotion, sceneLeads, searchCreators, searchPromotions } from '../../src/creator/discovery.ts'
import { creatorNotices, NOTICE_KINDS } from '../../src/creator/notices.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 500)}`); ok ? pass++ : fail++ }
const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
const FX = json('../../src/creator/data/fixtures.json')
const CAT = json('../../src/marketplace/data/catalogue.json'), OPS = json('../../src/marketplace/data/operations.json')
const W = worldFromMarketplace(CAT, OPS.team_members)
let s = seedAdmission(FX)
const log = []
const act = a => { const r = applyCreator(s, a, W); if (r.state !== s) log.push(a); s = r.state; return r }
const P = id => s.promotions.find(p => p.promotion_id === id)
const C = id => s.creators.find(c => c.creator_id === id)
const K = id => s.cases.find(k => k.case_id === id)
const st = id => statusOf(s, W, P(id))
const owner = seller => OPS.team_members.find(m => m.seller_id === seller && m.relationship_type === 'OWNERSHIP').member_id
const BUYER = 'AC-BY-01', BUYER2 = 'AC-BY-02', CEO = 'OP-FO-01', COO = 'OP-FO-02'
const name = id => CAT.sellers.find(x => x.seller_id === id)?.name ?? id
const lastCase = () => s.cases.at(-1)

// ---------- 1. reports: who, what, only public targets, dedupe, evidence ----------
let r = act({ type: 'REPORT', role: 'BUYER', actor: BUYER, target_type: 'PROMOTION', target_id: 'CRE-01-PR02', reason: 'IMPERSONATION' })
ck('a Buyer cannot pick a reason outside the Promotion list (REASON_NOT_ALLOWED)', !r.ok && r.code === 'REASON_NOT_ALLOWED', r)
r = act({ type: 'REPORT', role: 'BUYER', actor: 'guest', target_type: 'PROMOTION', target_id: 'CRE-01-PR02', reason: 'MISLEADING_PROMOTION' })
ck('no signed-in Account -> refused (SIGN_IN_REQUIRED)', !r.ok && r.code === 'SIGN_IN_REQUIRED', r)
r = act({ type: 'REPORT', role: 'BUYER', actor: BUYER, target_type: 'PROMOTION', target_id: 'CRE-01-PR05', reason: 'MISLEADING_PROMOTION' })
ck('a non-public Promotion cannot be reported (NOT_PUBLIC: nothing leaks about hidden ones)', !r.ok && r.code === 'NOT_PUBLIC', r)
r = act({ type: 'REPORT', role: 'BUYER', actor: 'AC-CRE-01', target_type: 'PROMOTION', target_id: 'CRE-01-PR02', reason: 'MISLEADING_PROMOTION' })
ck('the owner cannot report its own Promotion (SELF_REPORT)', !r.ok && r.code === 'SELF_REPORT', r)
const before = structuredClone(P('CRE-01-PR02'))
r = act({ type: 'REPORT', role: 'BUYER', actor: BUYER, target_type: 'PROMOTION', target_id: 'CRE-01-PR02', reason: 'MISLEADING_PROMOTION', details: 'Claims a fabric it is not.' })
const mc = lastCase()
ck('a signed-in Buyer reports a public Promotion: an OPEN PROMOTION case with reason and reporter ROLE only', r.ok && mc.status === 'OPEN' && mc.target_id === 'CRE-01-PR02' && mc.reason === 'MISLEADING_PROMOTION' && mc.reporter_kind === 'BUYER' && mc.reports === 1, mc)
ck('the report changes nothing public by itself (no universal takedown on a Buyer report)', isDeepStrictEqual(P('CRE-01-PR02'), before) && st('CRE-01-PR02').public, P('CRE-01-PR02'))
const rev2 = currentRevision(s, P('CRE-01-PR02'))
ck('evidence snapshot: revision, content hash, targets, states (immutable copy)', mc.evidence.revision_no === rev2.revision_no && mc.evidence.content_hash === rev2.content_hash && mc.evidence.targets.length === rev2.registered.targets.length && mc.evidence.promotion_state === 'ACTIVE' && mc.evidence.details === 'Claims a fabric it is not.', mc.evidence)
ck('no Buyer identity in the note, evidence or history (role only)', !JSON.stringify([mc.note, mc.evidence, mc.history]).includes(BUYER), [mc.note, mc.history])
r = act({ type: 'REPORT', role: 'BUYER', actor: BUYER, target_type: 'PROMOTION', target_id: 'CRE-01-PR02', reason: 'MISLEADING_PROMOTION' })
ck('the same Buyer reporting again is deduplicated (DUPLICATE_REPORT, state unchanged)', !r.ok && r.code === 'DUPLICATE_REPORT' && r.state === s, r)
const n = s.cases.length
r = act({ type: 'REPORT', role: 'BUYER', actor: BUYER2, target_type: 'PROMOTION', target_id: 'CRE-01-PR02', reason: 'MISLEADING_PROMOTION' })
ck('another Buyer joins the same open case (one case per target and reason, count 2)', r.ok && s.cases.length === n && K(mc.case_id).reports === 2, K(mc.case_id))
r = act({ type: 'REPORT', role: 'BUYER', actor: BUYER, target_type: 'CREATOR_PROFILE', target_id: 'CRE-04', reason: 'IMPERSONATION' })
const imp = lastCase()
ck('impersonation report on a public Creator profile opens a CREATOR_PROFILE case', r.ok && imp.target_type === 'CREATOR_PROFILE' && imp.target_id === 'CRE-04' && imp.reason === 'IMPERSONATION' && imp.evidence.handle === C('CRE-04').handle, imp)
r = act({ type: 'REPORT', role: 'BUYER', actor: BUYER, target_type: 'CREATOR_PROFILE', target_id: 'CRE-08', reason: 'IMPERSONATION' })
ck('a suspended (non-public) Creator cannot be reported (NOT_PUBLIC)', !r.ok && r.code === 'NOT_PUBLIC', r)

// Seller complaint: Owner, Seller context, external Promotion only; prompts a temporary takedown (CPD-092)
r = act({ type: 'REPORT', role: 'SELLER', actor: owner('DS-01'), context: 'SELLER', target_type: 'PROMOTION', target_id: 'CRE-01-PR02', reason: 'UNAUTHORIZED_BUSINESS_CONTACT' })
ck('a Seller complaint about a registered (consented) Promotion is refused (NOT_EXTERNAL)', !r.ok && r.code === 'NOT_EXTERNAL', r)
const team = OPS.team_members.find(m => m.seller_id === 'DS-01' && m.relationship_type !== 'OWNERSHIP')?.member_id
if (team) { r = act({ type: 'REPORT', role: 'SELLER', actor: team, context: 'SELLER', target_type: 'PROMOTION', target_id: 'CRE-04-PR04', reason: 'UNAUTHORIZED_BUSINESS_CONTACT' }); ck('a non-Owner team member cannot file a business complaint (NOT_OWNER)', !r.ok && r.code === 'NOT_OWNER', r) }
r = act({ type: 'REPORT', role: 'SELLER', actor: owner('DS-01'), context: 'CREATOR', target_type: 'PROMOTION', target_id: 'CRE-04-PR04', reason: 'UNAUTHORIZED_BUSINESS_CONTACT' })
ck('a business complaint outside Seller context is refused (WRONG_CONTEXT)', !r.ok && r.code === 'WRONG_CONTEXT', r)
r = act({ type: 'REPORT', role: 'SELLER', actor: owner('DS-01'), context: 'SELLER', target_type: 'PROMOTION', target_id: 'CRE-04-PR04', reason: 'UNAUTHORIZED_BUSINESS_CONTACT' })
const ubc = lastCase()
ck('an ACTIVE Seller Owner\'s unauthorized-contact complaint takes the external Promotion down at once (RESTRICTED, TEMPORARY_SUPPRESSION, case OPEN)', r.ok && P('CRE-04-PR04').state === 'RESTRICTED' && !st('CRE-04-PR04').public && ubc.status === 'OPEN' && ubc.outcome === 'TEMPORARY_SUPPRESSION' && ubc.reporter_kind === 'SELLER', [r, ubc])

// ---------- 2. separation of duties + restriction ----------
// A Buyer Account held by the CEO applies and is approved (by the COO), then is reported: the CEO may not decide that case.
act({ type: 'START', account: 'AC-OP-01', display_name: 'Founder side account', handle: '@founder.side' })
const own = s.creators.at(-1)
act({ type: 'LINK', account: 'AC-OP-01', provider: 'TIKTOK', subject: 'SIM-TT-ACOP01-1', handle: '@founder.side.clips', followers: 31200 })
act({ type: 'SUBMIT', account: 'AC-OP-01' })
r = act({ type: 'DECIDE', operator: COO, creator_id: own.creator_id, reviewed_revision: 1, decision: 'APPROVE', reason: '' })
ck('setup: the CEO-held applicant is approved by the COO/CTO', r.ok && C(own.creator_id).state === 'APPROVED', r)
act({ type: 'REPORT', role: 'BUYER', actor: BUYER, target_type: 'CREATOR_PROFILE', target_id: own.creator_id, reason: 'IMPERSONATION' })
const selfCase = lastCase()
r = act({ type: 'DECIDE_CASE', operator: CEO, case_id: selfCase.case_id, decision: 'DISMISS', reason: 'Looks fine' })
ck('an Operator who holds the Account concerned cannot decide its case (SELF_DECISION)', !r.ok && r.code === 'SELF_DECISION', r)
r = act({ type: 'DECIDE_CASE', operator: COO, case_id: selfCase.case_id, decision: 'DISMISS', reason: 'Genuine profile.' })
ck('the other Founder Operator decides it (DISMISSED, NO_ACTION)', r.ok && K(selfCase.case_id).status === 'DISMISSED' && K(selfCase.case_id).outcome === 'NO_ACTION', K(selfCase.case_id))
r = act({ type: 'DECIDE_CASE', operator: 'OP-STAFF-01', case_id: mc.case_id, decision: 'RESTRICT_PROMOTION', reason: 'x' })
ck('no Staff Operator: an unknown principal is refused (UNKNOWN_OPERATOR)', !r.ok && r.code === 'UNKNOWN_OPERATOR', r)
r = act({ type: 'DECIDE_CASE', operator: CEO, case_id: mc.case_id, decision: 'RESTRICT_PROMOTION', reason: '' })
ck('a decision needs a reason (REASON_REQUIRED)', !r.ok && r.code === 'REASON_REQUIRED', r)
const histBefore = structuredClone(K(mc.case_id).history)
r = act({ type: 'DECIDE_CASE', operator: CEO, case_id: mc.case_id, decision: 'RESTRICT_PROMOTION', reason: 'The fabric claim contradicts the Seller Product record.' })
ck('RESTRICT: canonical state RESTRICTED, not public', r.ok && st('CRE-01-PR02').state === 'RESTRICTED' && !st('CRE-01-PR02').public && K(mc.case_id).status === 'ACTIONED' && K(mc.case_id).outcome === 'RESTRICT_PROMOTION', [r, st('CRE-01-PR02')])
const slug2 = P('CRE-01-PR02').public_slug
ck('restricted: gone from Search, detail / share link, profile, Following, Collections, For You', !searchPromotions(s, W, 'Denim for a slow Saturday', name).some(x => x.promotion.promotion_id === 'CRE-01-PR02') && !promotionBySlug(s, W, slug2) && !publicPromotion(s, W, 'CRE-01-PR02') && !publicProfilePromotions(s, W, C('CRE-01')).some(x => x.promotion.promotion_id === 'CRE-01-PR02') && !followedPromotions(s, W, ['CRE-01']).some(x => x.promotion.promotion_id === 'CRE-01-PR02') && !sceneLeads(s, W).some(l => l.promotion_id === 'CRE-01-PR02'))
r = act({ type: 'DECIDE_CASE', operator: COO, case_id: mc.case_id, decision: 'DISMISS', reason: 'x' })
ck('a decided case cannot be decided again (NOT_OPEN)', !r.ok && r.code === 'NOT_OPEN', r)
r = act({ type: 'REPUBLISH', account: 'AC-CRE-01', promotion_id: 'CRE-01-PR02' })
ck('the Creator cannot self-restore a Restricted Promotion (REPUBLISH refused)', !r.ok && st('CRE-01-PR02').state === 'RESTRICTED', r)

// ---------- 3. appeal -> restore with a recheck, no automatic resurrection ----------
let notes = creatorNotices(s, W, 'CRE-01')
const modNotice = notes.find(x => x.kind === 'MODERATION_DECISION' && x.case_id === mc.case_id)
ck('notice: the Creator sees the moderation decision with its reason and an APPEAL action', !!modNotice && modNotice.action === 'APPEAL' && modNotice.body.includes('fabric claim'), notes)
ck('notice never names the reporter or the report text', !JSON.stringify(notes).includes(BUYER) && !JSON.stringify(notes).includes('Claims a fabric'), notes)
r = act({ type: 'APPEAL', account: 'AC-CRE-03', case_id: mc.case_id, statement: 'Not mine but let me in' })
ck('a notice grants nothing: another Creator\'s APPEAL on the case is refused (NOT_OWNER)', !r.ok && r.code === 'NOT_OWNER', r)
r = act({ type: 'APPEAL', account: 'AC-CRE-01', case_id: mc.case_id, statement: '' })
ck('an appeal needs a statement', !r.ok && r.code === 'STATEMENT_REQUIRED', r)
r = act({ type: 'APPEAL', account: 'AC-CRE-01', case_id: mc.case_id, statement: 'The fabric is listed on the Seller tag photo.' })
ck('the owner appeals: case APPEALED', r.ok && K(mc.case_id).status === 'APPEALED' && K(mc.case_id).appeal.statement.includes('tag photo'), K(mc.case_id))
r = act({ type: 'APPEAL', account: 'AC-CRE-01', case_id: mc.case_id, statement: 'again' })
ck('one appeal per decision (ALREADY_APPEALED)', !r.ok && r.code === 'ALREADY_APPEALED', r)
ck('after the appeal the notice no longer offers APPEAL', creatorNotices(s, W, 'CRE-01').find(x => x.case_id === mc.case_id && x.kind === 'MODERATION_DECISION')?.action === null)
r = act({ type: 'RESTORE', operator: CEO, case_id: mc.case_id, reason: 'Reviewing my own decision' })
ck('the deciding Operator cannot review the appeal (SAME_REVIEWER)', !r.ok && r.code === 'SAME_REVIEWER', r)
r = act({ type: 'RESTORE', operator: COO, case_id: mc.case_id, reason: 'The tag photo supports the claim.' })
ck('RESTORE by the other Operator: case RESTORED, appeal RESTORED, recheck reported', r.ok && K(mc.case_id).outcome === 'RESTORED' && K(mc.case_id).appeal.outcome === 'RESTORED' && /recheck/.test(r.message), [r, K(mc.case_id)])
ck('no automatic resurrection: restored Promotion is PRIVATE (REVALIDATION_REQUIRED), still not public', st('CRE-01-PR02').state === 'PRIVATE' && st('CRE-01-PR02').reasons.includes('REVALIDATION_REQUIRED') && !publicPromotion(s, W, 'CRE-01-PR02'), st('CRE-01-PR02'))
notes = creatorNotices(s, W, 'CRE-01')
ck('notices: appeal outcome + "revalidate" moderation notice + Private notice', notes.some(x => x.kind === 'APPEAL_OUTCOME' && x.case_id === mc.case_id && x.title === 'Appeal accepted') && notes.some(x => x.kind === 'MODERATION_DECISION' && x.case_id === mc.case_id && /revalidate/.test(x.title)) && notes.some(x => x.kind === 'PROMOTION_PRIVATE' && x.promotion_id === 'CRE-01-PR02'), notes.map(x => x.kind + ':' + x.title))
r = act({ type: 'REPUBLISH', account: 'AC-CRE-01', promotion_id: 'CRE-01-PR02' })
ck('the Creator revalidates (REPUBLISH with every current check): public again on a new revision', r.ok && st('CRE-01-PR02').public && P('CRE-01-PR02').current_revision > rev2.revision_no && !!promotionBySlug(s, W, slug2), [r, st('CRE-01-PR02')])
ck('the moderation Private notice disappears once public again (derived, not stored)', !creatorNotices(s, W, 'CRE-01').some(x => x.kind === 'PROMOTION_PRIVATE' && x.promotion_id === 'CRE-01-PR02'))

// Uphold path and dismissal of the temporary suppression
r = act({ type: 'DECIDE_CASE', operator: CEO, case_id: ubc.case_id, decision: 'DISMISS', reason: 'The business confirmed it agreed.' })
ck('dismissing the business complaint lifts the temporary suppression to PRIVATE awaiting revalidation (never straight back to public)', r.ok && P('CRE-04-PR04').state === 'PRIVATE' && P('CRE-04-PR04').private_reason === 'REVALIDATION_REQUIRED' && !st('CRE-04-PR04').public, [r, P('CRE-04-PR04')])

// ---------- 4. suspension hides every projection at once ----------
const followed = followedPromotions(s, W, ['CRE-03']).length, leads = sceneLeads(s, W).filter(l => l.creator_id === 'CRE-03').length
ck('setup: CRE-03 is public with public Promotions, Following items and For You leads', !!creatorBySlug(s, 'selam-creator-demo') && followed > 0 && leads > 0 && searchCreators(s, C('CRE-03').display_name).length > 0, [followed, leads])
act({ type: 'REPORT', role: 'BUYER', actor: BUYER, target_type: 'CREATOR_PROFILE', target_id: 'CRE-03', reason: 'IMPERSONATION' })
const susCase = lastCase()
const pub03 = s.promotions.filter(p => p.creator_id === 'CRE-03' && statusOf(s, W, p).public).map(p => p.promotion_id)
r = act({ type: 'DECIDE_CASE', operator: CEO, case_id: susCase.case_id, decision: 'SUSPEND_CREATOR', reason: 'Presents itself as an official brand account.' })
ck('SUSPEND: Creator SUSPENDED', r.ok && C('CRE-03').state === 'SUSPENDED', r)
ck('suspended: profile (slug), Search, every Promotion detail / share link, Following, Collections, For You: ALL gone in the same state', !creatorBySlug(s, 'selam-creator-demo') && searchCreators(s, C('CRE-03').display_name).length === 0 && pub03.every(id => !publicPromotion(s, W, id) && !promotionBySlug(s, W, P(id).public_slug)) && followedPromotions(s, W, ['CRE-03']).length === 0 && !sceneLeads(s, W).some(l => l.creator_id === 'CRE-03') && publicProfilePromotions(s, W, C('CRE-03')).length === 0 && pub03.every(id => !searchPromotions(s, W, currentRevision(s, P(id)).title, name).some(x => x.promotion.promotion_id === id)))
ck('suspension latches live Promotions Private (CREATOR_INELIGIBLE), so restoration cannot resurrect them', pub03.length >= 4 && pub03.every(id => P(id).state === 'PRIVATE' && P(id).private_reason === 'CREATOR_INELIGIBLE'), pub03.map(P))
r = act({ type: 'PIN', account: 'AC-CRE-03', promotion_id: pub03[0] })
ck('the suspended Creator is read-only (CREATOR_SUSPENDED)', !r.ok && r.code === 'CREATOR_SUSPENDED', r)
ck('notice: profile suspended with APPEAL', creatorNotices(s, W, 'CRE-03').some(x => x.case_id === susCase.case_id && x.title === 'Your Creator profile is suspended' && x.action === 'APPEAL'))
r = act({ type: 'APPEAL', account: 'AC-CRE-03', case_id: susCase.case_id, statement: 'I never claimed to be official.' })
ck('a SUSPENDED owner can still appeal', r.ok && K(susCase.case_id).status === 'APPEALED', r)
// Recheck: no verified identity -> restoration refused
const keep = s
s = { ...s, links: s.links.map(l => (l.creator_id === 'CRE-03' ? { ...l, status: 'REAUTH_REQUIRED' } : l)) }
r = applyCreator(s, { type: 'RESTORE', operator: COO, case_id: susCase.case_id, reason: 'ok' }, W)
ck('restoration re-checks admission eligibility NOW: no verified identity -> refused (NOT_ELIGIBLE)', !r.ok && r.code === 'NOT_ELIGIBLE', r)
ck('notice: identity reauthorization required (derived from the link state)', creatorNotices(s, W, 'CRE-03').some(x => x.kind === 'REAUTH_REQUIRED'))
s = keep
r = act({ type: 'RESTORE', operator: COO, case_id: susCase.case_id, reason: 'Wording clarified; no official claim.' })
ck('RESTORE (other Operator, verified identity at the current threshold): APPROVED again, profile public', r.ok && C('CRE-03').state === 'APPROVED' && !!creatorBySlug(s, 'selam-creator-demo'), r)
ck('no automatic resurrection: every formerly public Promotion is still not public', pub03.every(id => !publicPromotion(s, W, id) && st(id).state === 'PRIVATE'), pub03.map(id => st(id)))
r = act({ type: 'REPUBLISH', account: 'AC-CRE-03', promotion_id: pub03[0] })
ck('each Promotion returns only by explicit revalidation', r.ok && st(pub03[0]).public && pub03.slice(1).every(id => !st(id).public), r)

// ---- CRE-QA-10 / CRE-QA-11 on the founder records: the suspended CRE-08 and the open complaint CRE-CASE-01 on CRE-08-PR02 ----
ck('CRE-QA-10: the founder-suspended CRE-08 is hidden from the public profile, Search, share links and Following, with every Promotion non-public', !creatorBySlug(s, 'elias-creator-demo') && searchCreators(s, 'elias').length === 0 && !promotionBySlug(s, W, 'cre-08-pr01') && followedPromotions(s, W, ['CRE-08']).length === 0 && !sceneLeads(s, W).some(l => l.creator_id === 'CRE-08') && s.promotions.filter(p => p.creator_id === 'CRE-08').every(p => !statusOf(s, W, p).public))
ck('CRE-QA-10: the suspension history stays with the owner (notice with APPEAL, case CRE-CASE-02 actioned by a Founder Operator)', creatorNotices(s, W, 'CRE-08').some(x => x.case_id === 'CRE-CASE-02' && x.action === 'APPEAL') && K('CRE-CASE-02').status === 'ACTIONED' && K('CRE-CASE-02').operator_id === CEO)
r = act({ type: 'DECIDE_CASE', operator: CEO, case_id: 'CRE-CASE-01', decision: 'RESTRICT_PROMOTION', reason: 'The business did not consent to the published contact details.' })
ck('CRE-QA-11: the open complaint CRE-CASE-01 is decided by a Founder Operator: CRE-08-PR02 RESTRICTED, never public', r.ok && st('CRE-08-PR02').state === 'RESTRICTED' && !st('CRE-08-PR02').public && K('CRE-CASE-01').outcome === 'RESTRICT_PROMOTION', [r, st('CRE-08-PR02')])
r = act({ type: 'APPEAL', account: 'AC-CRE-08', case_id: 'CRE-CASE-01', statement: 'The business asked me to publish it.' })
ck('the (suspended) owner of CRE-08-PR02 can appeal the restriction', r.ok && K('CRE-CASE-01').status === 'APPEALED', r)
r = act({ type: 'UPHOLD', operator: COO, case_id: 'CRE-CASE-01', reason: 'The business denies it.' })
ck('UPHOLD: decision stands, still RESTRICTED, appeal outcome UPHELD + notice', r.ok && st('CRE-08-PR02').state === 'RESTRICTED' && K('CRE-CASE-01').appeal.outcome === 'UPHELD' && creatorNotices(s, W, 'CRE-08').some(x => x.kind === 'APPEAL_OUTCOME' && x.case_id === 'CRE-CASE-01'), K('CRE-CASE-01'))
r = act({ type: 'RESTORE', operator: CEO, case_id: 'CRE-CASE-01', reason: 'Later recovery' })
ck('after an upheld appeal the original decider can still restore (not an appeal review any more); the Promotion is Private, never public (CRE-08 stays suspended)', r.ok && st('CRE-08-PR02').state === 'PRIVATE' && !st('CRE-08-PR02').public, [r, st('CRE-08-PR02')])

// ---------- 5. disputed claim review, contact correction ----------
r = act({ type: 'REQUEST_CLAIM', member: owner('DS-15'), context: 'SELLER', promotion_id: 'CRE-05-PR05' })
const claim = s.claims.at(-1)
ck('setup: DS-15 claims the external CRE-05-PR05 and the Creator CRE-05 disputes it', r.ok && claim.promotion_id === 'CRE-05-PR05' && act({ type: 'DISPUTE_CLAIM', account: 'AC-CRE-05', promotion_id: 'CRE-05-PR05', claim_id: claim.claim_id, reason: 'This is a different pottery shop.' }).ok && s.claims.find(c => c.claim_id === claim.claim_id).status === 'DISPUTED', [r, claim])
r = act({ type: 'RESOLVE_CLAIM', operator: CEO, claim_id: claim.claim_id, decision: 'REOPEN_CLAIM', reason: '' })
ck('claim review needs a reason', !r.ok && r.code === 'REASON_REQUIRED', r)
r = act({ type: 'RESOLVE_CLAIM', operator: CEO, claim_id: claim.claim_id, decision: 'REOPEN_CLAIM', reason: 'The Seller showed the same shop sign.' })
ck('REOPEN_CLAIM: back to REQUESTED, the Creator must acknowledge (nothing public changes)', r.ok && s.claims.find(c => c.claim_id === claim.claim_id).status === 'REQUESTED' && !s.claims.find(c => c.claim_id === claim.claim_id).creator_acknowledged && st('CRE-05-PR05').public, r)
act({ type: 'DISPUTE_CLAIM', account: 'AC-CRE-05', promotion_id: 'CRE-05-PR05', claim_id: claim.claim_id, reason: 'Still a different shop.' })
r = act({ type: 'RESOLVE_CLAIM', operator: COO, claim_id: claim.claim_id, decision: 'REJECT_CLAIM', reason: 'Different business.' })
ck('REJECT_CLAIM: claim REJECTED, case DISMISSED, the external reference stays', r.ok && s.claims.find(c => c.claim_id === claim.claim_id).status === 'REJECTED' && K(claim.case_id).status === 'DISMISSED' && !!currentRevision(s, P('CRE-05-PR05')).external, r)
r = act({ type: 'RESOLVE_CLAIM', operator: COO, claim_id: claim.claim_id, decision: 'REJECT_CLAIM', reason: 'again' })
ck('a resolved claim is not reviewed twice (NOT_DISPUTED)', !r.ok && r.code === 'NOT_DISPUTED', r)
const ext9 = currentRevision(s, P('CRE-01-PR06')).external
r = act({ type: 'CORRECT_CONTACT', operator: CEO, promotion_id: 'CRE-01-PR06', external: { business_name: ext9.business_name, phones: ['+251 911 000 111'], website: ext9.website, address: ext9.address, social_links: ext9.social_links }, reason: 'Wrong number reported by the business.' })
const cc = lastCase()
ck('CORRECT_CONTACT: new published revision, audited case with an opening history entry by the Operator', r.ok && cc.outcome === 'CONTACT_CORRECTED' && cc.history?.length === 1 && cc.history[0].actor === CEO && currentRevision(s, P('CRE-01-PR06')).external.phones[0] === '+251 911 000 111', [r, cc])
ck('notice: the Creator sees the contact correction', creatorNotices(s, W, 'CRE-01').some(x => x.case_id === cc.case_id && x.kind === 'MODERATION_DECISION'))

// ---------- 6. audit history is append-only across the whole session; replay is faithful ----------
const seed = seedAdmission(FX)
let prefixOk = true, ss = seed
for (const a of log) {
  const next = applyCreator(ss, a, W).state
  for (const k of ss.cases) { const after = next.cases.find(x => x.case_id === k.case_id); if (!after || !isDeepStrictEqual(k.history ?? [], (after.history ?? []).slice(0, (k.history ?? []).length))) prefixOk = false }
  ss = next
}
ck('every case history before an action is an unchanged prefix of the history after it (append-only)', prefixOk)
ck('the restrict decision entry recorded earlier is still there, unchanged', isDeepStrictEqual(histBefore, K(mc.case_id).history.slice(0, histBefore.length)) && K(mc.case_id).history.some(e => e.action === 'RESTRICT_PROMOTION' && e.actor === CEO) && K(mc.case_id).history.some(e => e.action === 'APPEAL') && K(mc.case_id).history.some(e => e.action === 'RESTORE' && e.actor === COO))
ck('29F actions are audited too (the claim dispute and resolutions appended to the claim case)', K(claim.case_id).history?.length >= 3, K(claim.case_id).history)
ck('evidence snapshot unchanged after restriction, appeal, restoration and republish', isDeepStrictEqual(K(mc.case_id).evidence, mc.evidence))
const replay = replayLog(seed, log, W)
ck('replaying the session log reproduces cases, Creators and Promotions exactly', isDeepStrictEqual(replay.state.cases, s.cases) && isDeepStrictEqual(replay.state.creators, s.creators) && isDeepStrictEqual(replay.state.promotions, s.promotions))

// ---------- 7. notices are scoped and action-focused ----------
const all = s.creators.flatMap(c => creatorNotices(s, W, c.creator_id))
ck('notice kinds are only the scoped ones (no Like / Save / follower / engagement kinds)', all.every(x => NOTICE_KINDS.includes(x.kind)) && !all.some(x => /like|save|follow/i.test(x.kind)))
ck('notice ids are unique per Creator and stable across re-derivation', s.creators.every(c => { const a = creatorNotices(s, W, c.creator_id), b = creatorNotices(s, W, c.creator_id); return new Set(a.map(x => x.id)).size === a.length && isDeepStrictEqual(a, b) }))
ck('application decision notices (CRE-07 needs information; CRE-06 is still pending, so no decision notice yet)', creatorNotices(s, W, 'CRE-07').some(x => x.kind === 'APPLICATION_DECISION' && /information/.test(x.title)) && !creatorNotices(s, W, 'CRE-06').some(x => x.kind === 'APPLICATION_DECISION'))
ck('Seller decision notices (approved / declined / revoked consents)', all.some(x => x.kind === 'SELLER_DECISION'))
ck('a Creator never receives another Creator\'s notices', creatorNotices(s, W, 'CRE-02').every(x => !x.case_id || s.cases.find(k => k.case_id === x.case_id).target_id !== 'CRE-01-PR02'))

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
