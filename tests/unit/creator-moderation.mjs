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
const FX = json('../../docs/references/creator/Adulis_Creator_Demo_Fixtures.json')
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
let r = act({ type: 'REPORT', role: 'BUYER', actor: BUYER, target_type: 'PROMOTION', target_id: 'PRM-002', reason: 'IMPERSONATION' })
ck('a Buyer cannot pick a reason outside the Promotion list (REASON_NOT_ALLOWED)', !r.ok && r.code === 'REASON_NOT_ALLOWED', r)
r = act({ type: 'REPORT', role: 'BUYER', actor: 'guest', target_type: 'PROMOTION', target_id: 'PRM-002', reason: 'MISLEADING_PROMOTION' })
ck('no signed-in Account -> refused (SIGN_IN_REQUIRED)', !r.ok && r.code === 'SIGN_IN_REQUIRED', r)
r = act({ type: 'REPORT', role: 'BUYER', actor: BUYER, target_type: 'PROMOTION', target_id: 'PRM-004', reason: 'MISLEADING_PROMOTION' })
ck('a non-public Promotion cannot be reported (NOT_PUBLIC: nothing leaks about hidden ones)', !r.ok && r.code === 'NOT_PUBLIC', r)
r = act({ type: 'REPORT', role: 'BUYER', actor: 'AC-CRT-01', target_type: 'PROMOTION', target_id: 'PRM-002', reason: 'MISLEADING_PROMOTION' })
ck('the owner cannot report its own Promotion (SELF_REPORT)', !r.ok && r.code === 'SELF_REPORT', r)
const before = structuredClone(P('PRM-002'))
r = act({ type: 'REPORT', role: 'BUYER', actor: BUYER, target_type: 'PROMOTION', target_id: 'PRM-002', reason: 'MISLEADING_PROMOTION', details: 'Claims a fabric it is not.' })
const mc = lastCase()
ck('a signed-in Buyer reports a public Promotion: an OPEN PROMOTION case with reason and reporter ROLE only', r.ok && mc.status === 'OPEN' && mc.target_id === 'PRM-002' && mc.reason === 'MISLEADING_PROMOTION' && mc.reporter_kind === 'BUYER' && mc.reports === 1, mc)
ck('the report changes nothing public by itself (no universal takedown on a Buyer report)', isDeepStrictEqual(P('PRM-002'), before) && st('PRM-002').public, P('PRM-002'))
const rev2 = currentRevision(s, P('PRM-002'))
ck('evidence snapshot: revision, content hash, targets, states (immutable copy)', mc.evidence.revision_no === rev2.revision_no && mc.evidence.content_hash === rev2.content_hash && mc.evidence.targets.length === rev2.registered.targets.length && mc.evidence.promotion_state === 'ACTIVE' && mc.evidence.details === 'Claims a fabric it is not.', mc.evidence)
ck('no Buyer identity in the note, evidence or history (role only)', !JSON.stringify([mc.note, mc.evidence, mc.history]).includes(BUYER), [mc.note, mc.history])
r = act({ type: 'REPORT', role: 'BUYER', actor: BUYER, target_type: 'PROMOTION', target_id: 'PRM-002', reason: 'MISLEADING_PROMOTION' })
ck('the same Buyer reporting again is deduplicated (DUPLICATE_REPORT, state unchanged)', !r.ok && r.code === 'DUPLICATE_REPORT' && r.state === s, r)
const n = s.cases.length
r = act({ type: 'REPORT', role: 'BUYER', actor: BUYER2, target_type: 'PROMOTION', target_id: 'PRM-002', reason: 'MISLEADING_PROMOTION' })
ck('another Buyer joins the same open case (one case per target and reason, count 2)', r.ok && s.cases.length === n && K(mc.case_id).reports === 2, K(mc.case_id))
r = act({ type: 'REPORT', role: 'BUYER', actor: BUYER, target_type: 'CREATOR_PROFILE', target_id: 'CRT-04', reason: 'IMPERSONATION' })
const imp = lastCase()
ck('impersonation report on a public Creator profile opens a CREATOR_PROFILE case', r.ok && imp.target_type === 'CREATOR_PROFILE' && imp.target_id === 'CRT-04' && imp.reason === 'IMPERSONATION' && imp.evidence.handle === C('CRT-04').handle, imp)
r = act({ type: 'REPORT', role: 'BUYER', actor: BUYER, target_type: 'CREATOR_PROFILE', target_id: 'CRT-08', reason: 'IMPERSONATION' })
ck('a suspended (non-public) Creator cannot be reported (NOT_PUBLIC)', !r.ok && r.code === 'NOT_PUBLIC', r)

// Seller complaint: Owner, Seller context, external Promotion only; prompts a temporary takedown (CPD-092)
r = act({ type: 'REPORT', role: 'SELLER', actor: owner('DS-01'), context: 'SELLER', target_type: 'PROMOTION', target_id: 'PRM-002', reason: 'UNAUTHORIZED_BUSINESS_CONTACT' })
ck('a Seller complaint about a registered (consented) Promotion is refused (NOT_EXTERNAL)', !r.ok && r.code === 'NOT_EXTERNAL', r)
const team = OPS.team_members.find(m => m.seller_id === 'DS-01' && m.relationship_type !== 'OWNERSHIP')?.member_id
if (team) { r = act({ type: 'REPORT', role: 'SELLER', actor: team, context: 'SELLER', target_type: 'PROMOTION', target_id: 'PRM-026', reason: 'UNAUTHORIZED_BUSINESS_CONTACT' }); ck('a non-Owner team member cannot file a business complaint (NOT_OWNER)', !r.ok && r.code === 'NOT_OWNER', r) }
r = act({ type: 'REPORT', role: 'SELLER', actor: owner('DS-01'), context: 'CREATOR', target_type: 'PROMOTION', target_id: 'PRM-026', reason: 'UNAUTHORIZED_BUSINESS_CONTACT' })
ck('a business complaint outside Seller context is refused (WRONG_CONTEXT)', !r.ok && r.code === 'WRONG_CONTEXT', r)
r = act({ type: 'REPORT', role: 'SELLER', actor: owner('DS-01'), context: 'SELLER', target_type: 'PROMOTION', target_id: 'PRM-026', reason: 'UNAUTHORIZED_BUSINESS_CONTACT' })
const ubc = lastCase()
ck('an ACTIVE Seller Owner\'s unauthorized-contact complaint takes the external Promotion down at once (RESTRICTED, TEMPORARY_SUPPRESSION, case OPEN)', r.ok && P('PRM-026').state === 'RESTRICTED' && !st('PRM-026').public && ubc.status === 'OPEN' && ubc.outcome === 'TEMPORARY_SUPPRESSION' && ubc.reporter_kind === 'SELLER', [r, ubc])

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
ck('RESTRICT: canonical state RESTRICTED, not public', r.ok && st('PRM-002').state === 'RESTRICTED' && !st('PRM-002').public && K(mc.case_id).status === 'ACTIONED' && K(mc.case_id).outcome === 'RESTRICT_PROMOTION', [r, st('PRM-002')])
const slug2 = P('PRM-002').public_slug
ck('restricted: gone from Search, detail / share link, profile, Following, Collections, For You', !searchPromotions(s, W, 'Two pieces re-wearing', name).some(x => x.promotion.promotion_id === 'PRM-002') && !promotionBySlug(s, W, slug2) && !publicPromotion(s, W, 'PRM-002') && !publicProfilePromotions(s, W, C('CRT-01')).some(x => x.promotion.promotion_id === 'PRM-002') && !followedPromotions(s, W, ['CRT-01']).some(x => x.promotion.promotion_id === 'PRM-002') && !sceneLeads(s, W).some(l => l.promotion_id === 'PRM-002'))
r = act({ type: 'DECIDE_CASE', operator: COO, case_id: mc.case_id, decision: 'DISMISS', reason: 'x' })
ck('a decided case cannot be decided again (NOT_OPEN)', !r.ok && r.code === 'NOT_OPEN', r)
r = act({ type: 'REPUBLISH', account: 'AC-CRT-01', promotion_id: 'PRM-002' })
ck('the Creator cannot self-restore a Restricted Promotion (REPUBLISH refused)', !r.ok && st('PRM-002').state === 'RESTRICTED', r)

// ---------- 3. appeal -> restore with a recheck, no automatic resurrection ----------
let notes = creatorNotices(s, W, 'CRT-01')
const modNotice = notes.find(x => x.kind === 'MODERATION_DECISION' && x.case_id === mc.case_id)
ck('notice: the Creator sees the moderation decision with its reason and an APPEAL action', !!modNotice && modNotice.action === 'APPEAL' && modNotice.body.includes('fabric claim'), notes)
ck('notice never names the reporter or the report text', !JSON.stringify(notes).includes(BUYER) && !JSON.stringify(notes).includes('Claims a fabric'), notes)
r = act({ type: 'APPEAL', account: 'AC-CRT-03', case_id: mc.case_id, statement: 'Not mine but let me in' })
ck('a notice grants nothing: another Creator\'s APPEAL on the case is refused (NOT_OWNER)', !r.ok && r.code === 'NOT_OWNER', r)
r = act({ type: 'APPEAL', account: 'AC-CRT-01', case_id: mc.case_id, statement: '' })
ck('an appeal needs a statement', !r.ok && r.code === 'STATEMENT_REQUIRED', r)
r = act({ type: 'APPEAL', account: 'AC-CRT-01', case_id: mc.case_id, statement: 'The fabric is listed on the Seller tag photo.' })
ck('the owner appeals: case APPEALED', r.ok && K(mc.case_id).status === 'APPEALED' && K(mc.case_id).appeal.statement.includes('tag photo'), K(mc.case_id))
r = act({ type: 'APPEAL', account: 'AC-CRT-01', case_id: mc.case_id, statement: 'again' })
ck('one appeal per decision (ALREADY_APPEALED)', !r.ok && r.code === 'ALREADY_APPEALED', r)
ck('after the appeal the notice no longer offers APPEAL', creatorNotices(s, W, 'CRT-01').find(x => x.case_id === mc.case_id && x.kind === 'MODERATION_DECISION')?.action === null)
r = act({ type: 'RESTORE', operator: CEO, case_id: mc.case_id, reason: 'Reviewing my own decision' })
ck('the deciding Operator cannot review the appeal (SAME_REVIEWER)', !r.ok && r.code === 'SAME_REVIEWER', r)
r = act({ type: 'RESTORE', operator: COO, case_id: mc.case_id, reason: 'The tag photo supports the claim.' })
ck('RESTORE by the other Operator: case RESTORED, appeal RESTORED, recheck reported', r.ok && K(mc.case_id).outcome === 'RESTORED' && K(mc.case_id).appeal.outcome === 'RESTORED' && /recheck/.test(r.message), [r, K(mc.case_id)])
ck('no automatic resurrection: restored Promotion is PRIVATE (REVALIDATION_REQUIRED), still not public', st('PRM-002').state === 'PRIVATE' && st('PRM-002').reasons.includes('REVALIDATION_REQUIRED') && !publicPromotion(s, W, 'PRM-002'), st('PRM-002'))
notes = creatorNotices(s, W, 'CRT-01')
ck('notices: appeal outcome + "revalidate" moderation notice + Private notice', notes.some(x => x.kind === 'APPEAL_OUTCOME' && x.case_id === mc.case_id && x.title === 'Appeal accepted') && notes.some(x => x.kind === 'MODERATION_DECISION' && x.case_id === mc.case_id && /revalidate/.test(x.title)) && notes.some(x => x.kind === 'PROMOTION_PRIVATE' && x.promotion_id === 'PRM-002'), notes.map(x => x.kind + ':' + x.title))
r = act({ type: 'REPUBLISH', account: 'AC-CRT-01', promotion_id: 'PRM-002' })
ck('the Creator revalidates (REPUBLISH with every current check): public again on a new revision', r.ok && st('PRM-002').public && P('PRM-002').current_revision > rev2.revision_no && !!promotionBySlug(s, W, slug2), [r, st('PRM-002')])
ck('the moderation Private notice disappears once public again (derived, not stored)', !creatorNotices(s, W, 'CRT-01').some(x => x.kind === 'PROMOTION_PRIVATE' && x.promotion_id === 'PRM-002'))

// Uphold path and dismissal of the temporary suppression
r = act({ type: 'DECIDE_CASE', operator: CEO, case_id: ubc.case_id, decision: 'DISMISS', reason: 'The business confirmed it agreed.' })
ck('dismissing the business complaint lifts the temporary suppression to PRIVATE awaiting revalidation (never straight back to public)', r.ok && P('PRM-026').state === 'PRIVATE' && P('PRM-026').private_reason === 'REVALIDATION_REQUIRED' && !st('PRM-026').public, [r, P('PRM-026')])
r = act({ type: 'APPEAL', account: 'AC-CRT-03', case_id: 'MC-01', statement: 'The battery claim is from the box.' })
ck('fixture MC-01 (PRM-021 restricted by OP-FO-01) can be appealed by its owner', r.ok && K('MC-01').status === 'APPEALED', r)
r = act({ type: 'UPHOLD', operator: COO, case_id: 'MC-01', reason: 'The Seller record does not support it.' })
ck('UPHOLD: decision stands, still RESTRICTED, appeal outcome UPHELD + notice', r.ok && st('PRM-021').state === 'RESTRICTED' && K('MC-01').appeal.outcome === 'UPHELD' && creatorNotices(s, W, 'CRT-03').some(x => x.kind === 'APPEAL_OUTCOME' && x.case_id === 'MC-01'), K('MC-01'))
r = act({ type: 'RESTORE', operator: CEO, case_id: 'MC-01', reason: 'Later recovery' })
ck('after an upheld appeal the original decider can still restore (not an appeal review any more)', r.ok && st('PRM-021').state === 'PRIVATE', r)

// ---------- 4. suspension hides every projection at once ----------
const followed = followedPromotions(s, W, ['CRT-03']).length, leads = sceneLeads(s, W).filter(l => l.creator_id === 'CRT-03').length
ck('setup: CRT-03 is public with public Promotions, Following items and For You leads', !!creatorBySlug(s, 'c-crt-03') && followed > 0 && leads > 0 && searchCreators(s, C('CRT-03').display_name).length > 0, [followed, leads])
act({ type: 'REPORT', role: 'BUYER', actor: BUYER, target_type: 'CREATOR_PROFILE', target_id: 'CRT-03', reason: 'IMPERSONATION' })
const susCase = lastCase()
const pub03 = s.promotions.filter(p => p.creator_id === 'CRT-03' && statusOf(s, W, p).public).map(p => p.promotion_id)
r = act({ type: 'DECIDE_CASE', operator: CEO, case_id: susCase.case_id, decision: 'SUSPEND_CREATOR', reason: 'Presents itself as an official brand account.' })
ck('SUSPEND: Creator SUSPENDED', r.ok && C('CRT-03').state === 'SUSPENDED', r)
ck('suspended: profile (slug), Search, every Promotion detail / share link, Following, Collections, For You: ALL gone in the same state', !creatorBySlug(s, 'c-crt-03') && searchCreators(s, C('CRT-03').display_name).length === 0 && pub03.every(id => !publicPromotion(s, W, id) && !promotionBySlug(s, W, P(id).public_slug)) && followedPromotions(s, W, ['CRT-03']).length === 0 && !sceneLeads(s, W).some(l => l.creator_id === 'CRT-03') && publicProfilePromotions(s, W, C('CRT-03')).length === 0 && pub03.every(id => !searchPromotions(s, W, currentRevision(s, P(id)).title, name).some(x => x.promotion.promotion_id === id)))
ck('suspension latches live Promotions Private (CREATOR_INELIGIBLE), so restoration cannot resurrect them', pub03.every(id => P(id).state === 'PRIVATE' && P(id).private_reason === 'CREATOR_INELIGIBLE'), pub03.map(P))
r = act({ type: 'PIN', account: 'AC-CRT-03', promotion_id: pub03[0] })
ck('the suspended Creator is read-only (CREATOR_SUSPENDED)', !r.ok && r.code === 'CREATOR_SUSPENDED', r)
ck('notice: profile suspended with APPEAL', creatorNotices(s, W, 'CRT-03').some(x => x.case_id === susCase.case_id && x.title === 'Your Creator profile is suspended' && x.action === 'APPEAL'))
r = act({ type: 'APPEAL', account: 'AC-CRT-03', case_id: susCase.case_id, statement: 'I never claimed to be official.' })
ck('a SUSPENDED owner can still appeal', r.ok && K(susCase.case_id).status === 'APPEALED', r)
// Recheck: drop the follower evidence below the threshold -> restoration refused
const keep = s
s = { ...s, links: s.links.map(l => (l.creator_id === 'CRT-03' ? { ...l, status: 'REAUTH_REQUIRED' } : l)) }
r = applyCreator(s, { type: 'RESTORE', operator: COO, case_id: susCase.case_id, reason: 'ok' }, W)
ck('restoration re-checks admission eligibility NOW: no verified identity -> refused (NOT_ELIGIBLE)', !r.ok && r.code === 'NOT_ELIGIBLE', r)
ck('notice: identity reauthorization required (derived from the link state)', creatorNotices(s, W, 'CRT-03').some(x => x.kind === 'REAUTH_REQUIRED'))
s = keep
r = act({ type: 'RESTORE', operator: COO, case_id: susCase.case_id, reason: 'Wording clarified; no official claim.' })
ck('RESTORE (other Operator, verified identity at the current threshold): APPROVED again, profile public', r.ok && C('CRT-03').state === 'APPROVED' && !!creatorBySlug(s, 'c-crt-03'), r)
ck('no automatic resurrection: every formerly public Promotion is still not public', pub03.every(id => !publicPromotion(s, W, id) && st(id).state === 'PRIVATE'), pub03.map(id => st(id)))
r = act({ type: 'REPUBLISH', account: 'AC-CRT-03', promotion_id: pub03[0] })
ck('each Promotion returns only by explicit revalidation', r.ok && st(pub03[0]).public && pub03.slice(1).every(id => !st(id).public), r)

// ---------- 5. disputed claim review, contact correction ----------
r = act({ type: 'DISPUTE_CLAIM', account: 'AC-CRT-04', promotion_id: 'PRM-030', claim_id: 'XBC-01', reason: 'This is a different paper shop.' })
ck('setup: CRT-04 disputes XBC-01', r.ok && s.claims.find(c => c.claim_id === 'XBC-01').status === 'DISPUTED', r)
r = act({ type: 'RESOLVE_CLAIM', operator: CEO, claim_id: 'XBC-01', decision: 'REOPEN_CLAIM', reason: '' })
ck('claim review needs a reason', !r.ok && r.code === 'REASON_REQUIRED', r)
r = act({ type: 'RESOLVE_CLAIM', operator: CEO, claim_id: 'XBC-01', decision: 'REOPEN_CLAIM', reason: 'The Seller showed the same shop sign.' })
ck('REOPEN_CLAIM: back to REQUESTED, the Creator must acknowledge (nothing public changes)', r.ok && s.claims.find(c => c.claim_id === 'XBC-01').status === 'REQUESTED' && !s.claims.find(c => c.claim_id === 'XBC-01').creator_acknowledged && st('PRM-030').public, r)
act({ type: 'DISPUTE_CLAIM', account: 'AC-CRT-04', promotion_id: 'PRM-030', claim_id: 'XBC-01', reason: 'Still a different shop.' })
r = act({ type: 'RESOLVE_CLAIM', operator: COO, claim_id: 'XBC-01', decision: 'REJECT_CLAIM', reason: 'Different business.' })
ck('REJECT_CLAIM: claim REJECTED, case DISMISSED, the external reference stays', r.ok && s.claims.find(c => c.claim_id === 'XBC-01').status === 'REJECTED' && K('MC-05').status === 'DISMISSED' && !!currentRevision(s, P('PRM-030')).external, r)
r = act({ type: 'RESOLVE_CLAIM', operator: COO, claim_id: 'XBC-01', decision: 'REJECT_CLAIM', reason: 'again' })
ck('a resolved claim is not reviewed twice (NOT_DISPUTED)', !r.ok && r.code === 'NOT_DISPUTED', r)
const ext9 = currentRevision(s, P('PRM-009')).external
r = act({ type: 'CORRECT_CONTACT', operator: CEO, promotion_id: 'PRM-009', external: { business_name: ext9.business_name, phones: ['+251 911 000 111'], website: ext9.website, address: ext9.address, social_links: ext9.social_links }, reason: 'Wrong number reported by the business.' })
const cc = lastCase()
ck('CORRECT_CONTACT: new published revision, audited case with an opening history entry by the Operator', r.ok && cc.outcome === 'CONTACT_CORRECTED' && cc.history?.length === 1 && cc.history[0].actor === CEO && currentRevision(s, P('PRM-009')).external.phones[0] === '+251 911 000 111', [r, cc])
ck('notice: the Creator sees the contact correction', creatorNotices(s, W, 'CRT-01').some(x => x.case_id === cc.case_id && x.kind === 'MODERATION_DECISION'))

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
ck('29F actions are audited too (the claim dispute and resolutions appended to MC-05)', K('MC-05').history?.length >= 3, K('MC-05').history)
ck('evidence snapshot unchanged after restriction, appeal, restoration and republish', isDeepStrictEqual(K(mc.case_id).evidence, mc.evidence))
const replay = replayLog(seed, log, W)
ck('replaying the session log reproduces cases, Creators and Promotions exactly', isDeepStrictEqual(replay.state.cases, s.cases) && isDeepStrictEqual(replay.state.creators, s.creators) && isDeepStrictEqual(replay.state.promotions, s.promotions))

// ---------- 7. notices are scoped and action-focused ----------
const all = s.creators.flatMap(c => creatorNotices(s, W, c.creator_id))
ck('notice kinds are only the scoped ones (no Like / Save / follower / engagement kinds)', all.every(x => NOTICE_KINDS.includes(x.kind)) && !all.some(x => /like|save|follow/i.test(x.kind)))
ck('notice ids are unique per Creator and stable across re-derivation', s.creators.every(c => { const a = creatorNotices(s, W, c.creator_id), b = creatorNotices(s, W, c.creator_id); return new Set(a.map(x => x.id)).size === a.length && isDeepStrictEqual(a, b) }))
ck('application decision notices (CRT-07 rejected, CRT-06 needs information)', creatorNotices(s, W, 'CRT-07').some(x => x.kind === 'APPLICATION_DECISION' && /not approved/.test(x.title)) && creatorNotices(s, W, 'CRT-06').some(x => x.kind === 'APPLICATION_DECISION' && /information/.test(x.title)))
ck('Seller decision notices (approved / declined / revoked consents)', all.some(x => x.kind === 'SELLER_DECISION'))
ck('a Creator never receives another Creator\'s notices', creatorNotices(s, W, 'CRT-02').every(x => !x.case_id || s.cases.find(k => k.case_id === x.case_id).target_id !== 'PRM-002'))

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
