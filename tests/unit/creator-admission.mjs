// CRE-IDENTITY-01 (Batch 29D): the Creator admission action layer (src/creator/admission.ts), no browser. Collisions, duplicates, stale and self approval,
// policy versioning, the NEEDS_INFORMATION round trip, closure and suspension, replay determinism. `node tests/unit/creator-admission.mjs`
import { readFileSync } from 'node:fs'
import { applyAdmission, applicationsOf, creatorOf, currentPolicy, latestApplication, openIdentityCases, policyHistory, seedAdmission, simulatedIdentities } from '../../src/creator/admission.ts'
import { creatorCan } from '../../src/creator/rules.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 400)}`); ok ? pass++ : fail++ }
const FX = JSON.parse(readFileSync(new URL('../../src/creator/data/fixtures.json', import.meta.url), 'utf8'))
const SEED = seedAdmission(FX)
let s = SEED
const act = a => { const r = applyAdmission(s, a); s = r.state; return r }
const ids = (acc, p) => simulatedIdentities(acc, '@maya', p)
const link = (account, p, i) => { const id = ids(account, p)[i]; return act({ type: 'LINK', account, provider: p, subject: id.subject, handle: id.handle, followers: id.followers }) }

// ---- seed ----
ck('seed: creator-demo-v1 in force, 25,000 on one verified account', currentPolicy(s)?.policy_version === 'creator-demo-v1' && currentPolicy(s).follower_threshold === 25000)
ck('seed: one PENDING_REVIEW (CRE-06, exactly 25,000) and one NEEDS_INFORMATION (CRE-07, 24,999) in the queue', s.creators.filter(c => c.state === 'PENDING_REVIEW').map(c => c.creator_id).join() === 'CRE-06' && s.creators.filter(c => c.state === 'NEEDS_INFORMATION').map(c => c.creator_id).join() === 'CRE-07')
ck('simulated identities: stable per Account, all SIM- subjects, distinct across Accounts except the two collision entries (the founder CRE-03 TikTok and CRE-01 Instagram identities)', ids('AC-BY-01', 'TIKTOK')[0].subject === 'SIM-TT-ACBY01-1' && ids('AC-BY-02', 'TIKTOK')[0].subject !== ids('AC-BY-01', 'TIKTOK')[0].subject && ids('AC-BY-02', 'INSTAGRAM')[2].subject === ids('AC-BY-01', 'INSTAGRAM')[2].subject && ['TIKTOK', 'INSTAGRAM'].every(p => ids('AC-BY-01', p).every(i => /^SIM-(TT|IG)-|^sim-cre-\d{2}-(tiktok|instagram)$/.test(i.subject))) && ids('AC-BY-01', 'TIKTOK')[2].subject === FX.social_links.find(l => l.link_id === 'CRE-03-TIKTOK').provider_subject_id && ids('AC-BY-01', 'INSTAGRAM')[2].subject === FX.social_links.find(l => l.link_id === 'CRE-01-INSTAGRAM').provider_subject_id)

// ---- applicant: start, duplicates, evidence ----
const A = 'AC-BY-01'
let r = act({ type: 'START', account: A, display_name: 'Maya', handle: '@mayademo' })
const me = () => creatorOf(s, A)
ck('START: a DRAFT profile and a DRAFT revision 1 for the Account', r.ok && me()?.state === 'DRAFT' && me().creator_id === 'CRE-09' && latestApplication(s, 'CRE-09')?.status === 'DRAFT', r)
r = act({ type: 'START', account: A, display_name: 'Maya 2', handle: '@x' })
ck('START again: refused, one Creator profile per Account (CPD-004)', !r.ok && r.code === 'DUPLICATE_APPLICATION' && s.creators.filter(c => c.account_id === A).length === 1, r)
r = act({ type: 'SUBMIT', account: A })
ck('SUBMIT without a verified identity: refused SOCIAL_CONTROL_UNVERIFIED', !r.ok && r.code === 'SOCIAL_CONTROL_UNVERIFIED', r)
r = act({ type: 'LINK', account: A, provider: 'TIKTOK', subject: 'TT-REAL-123', handle: '@x', followers: 50000 })
ck('LINK with a non-simulated subject: refused (trust boundary)', !r.ok && r.code === 'PROVIDER_SCOPE_MISSING', r)
r = act({ type: 'LINK', account: A, provider: 'TIKTOK', subject: 'SIM-IG-ABC-1', handle: '@x', followers: 50000 })
ck('LINK with another provider\'s subject: refused', !r.ok && r.code === 'PROVIDER_SCOPE_MISSING', r)

// ---- collision ----
const before = s
const casesBefore = s.cases.length
r = link(A, 'TIKTOK', 2)
ck('LINK an identity another Account holds (CRE-03 TikTok): refused SOCIAL_IDENTITY_CONFLICT, nothing linked or transferred', !r.ok && r.code === 'SOCIAL_IDENTITY_CONFLICT' && !s.links.some(l => l.account_id === A) && s.links.find(l => l.provider_subject_id === 'sim-cre-03-tiktok').account_id === 'AC-CRE-03', r)
ck('collision: a SOCIAL_IDENTITY review case is recorded (MC-04) against the holder\'s link', s !== before && s.cases.length === casesBefore + 1 && s.cases.at(-1).case_id === 'MC-04' && s.cases.at(-1).target_id === 'CRE-03-TIKTOK' && openIdentityCases(s).some(c => c.case_id === 'MC-04'), s.cases.at(-1))
const after = s
r = link(A, 'TIKTOK', 2)
ck('collision repeated by the same Account: refused again, no second case', !r.ok && s === after)
r = link(A, 'TIKTOK', 1)
ck('LINK 24,999 (simulated authorization): VERIFIED link with a simulated snapshot', r.ok && s.links.at(-1).status === 'VERIFIED' && s.links.at(-1).follower_snapshot.count === 24999 && s.links.at(-1).follower_snapshot.source === 'SIMULATED_PROVIDER' && s.links.at(-1).simulated === true, r)
r = link(A, 'TIKTOK', 1)
ck('LINK the same identity twice: refused ALREADY_LINKED', !r.ok && r.code === 'ALREADY_LINKED')
r = link(A, 'INSTAGRAM', 1)
ck('LINK a second provider identity (9,400): multiple identities per Creator', r.ok && s.links.filter(l => l.account_id === A && l.status === 'VERIFIED').length === 2)

// ---- submit, duplicate submission ----
r = act({ type: 'SUBMIT', account: A })
let app = latestApplication(s, 'CRE-09')
ck('SUBMIT: revision 1 PENDING_REVIEW records creator-demo-v1, the 25,000 snapshot and both evidence rows', r.ok && me().state === 'PENDING_REVIEW' && app.revision === 1 && app.status === 'PENDING_REVIEW' && app.policy_version === 'creator-demo-v1' && app.threshold_snapshot === 25000 && app.follower_evidence.length === 2 && applicationsOf(s, 'CRE-09').length === 1, app)
const pending = s
r = act({ type: 'SUBMIT', account: A })
ck('SUBMIT again while pending: refused DUPLICATE_SUBMISSION, state unchanged', !r.ok && r.code === 'DUPLICATE_SUBMISSION' && s === pending, r)
r = link(A, 'INSTAGRAM', 0)
ck('LINK while under review: refused (evidence frozen)', !r.ok && r.code === 'UNDER_REVIEW', r)
ck('pre-approval: no badge, no publishing, drafts only (creatorCan)', !creatorCan(A, me(), 'SHOW_BADGE').allowed && !creatorCan(A, me(), 'PUBLISH_PROMOTION').allowed && !creatorCan(A, me(), 'PUBLIC_PROFILE').allowed)

// ---- operator: threshold, reason, request info ----
r = act({ type: 'DECIDE', operator: 'OP-FO-01', creator_id: 'CRE-09', reviewed_revision: 1, decision: 'APPROVE', reason: '' })
ck('APPROVE 24,999 + 9,400: refused ELIGIBILITY_NOT_MET (followers never combined)', !r.ok && r.code === 'ELIGIBILITY_NOT_MET' && me().state === 'PENDING_REVIEW', r)
r = act({ type: 'DECIDE', operator: 'OP-STAFF', creator_id: 'CRE-09', reviewed_revision: 1, decision: 'REJECT', reason: 'x' })
ck('a non-Founder principal cannot decide: UNKNOWN_OPERATOR', !r.ok && r.code === 'UNKNOWN_OPERATOR', r)
r = act({ type: 'DECIDE', operator: 'OP-FO-01', creator_id: 'CRE-09', reviewed_revision: 1, decision: 'REQUEST_INFO', reason: ' ' })
ck('REQUEST_INFO without a reason: refused REASON_REQUIRED', !r.ok && r.code === 'REASON_REQUIRED')
r = act({ type: 'DECIDE', operator: 'OP-FO-01', creator_id: 'CRE-09', reviewed_revision: 1, decision: 'REQUEST_INFO', reason: 'Connect an account at the threshold.' })
app = latestApplication(s, 'CRE-09')
ck('REQUEST_INFO: NEEDS_INFORMATION with the reviewer, revision, policy and reason recorded', r.ok && me().state === 'NEEDS_INFORMATION' && app.status === 'NEEDS_INFORMATION' && app.decision.operator_id === 'OP-FO-01' && app.decision.reviewed_revision === 1 && app.decision.policy_version === 'creator-demo-v1' && app.decision.reason === 'Connect an account at the threshold.', app)
r = act({ type: 'DECIDE', operator: 'OP-FO-01', creator_id: 'CRE-09', reviewed_revision: 1, decision: 'REQUEST_INFO', reason: 'again' })
ck('deciding again: refused NOT_PENDING (idempotent)', !r.ok && r.code === 'NOT_PENDING')

// ---- applicant revises ----
r = link(A, 'INSTAGRAM', 0)
ck('NEEDS_INFORMATION: the applicant may connect another identity (25,000 exactly)', r.ok)
r = act({ type: 'SUBMIT', account: A, note: 'Added my main Instagram account.' })
const revs = applicationsOf(s, 'CRE-09')
ck('SUBMIT after an information request: revision 2 PENDING_REVIEW with the reply; revision 1 SUPERSEDED keeps its decision', r.ok && revs.length === 2 && revs[0].status === 'SUPERSEDED' && revs[0].decision?.code === 'NEEDS_INFORMATION' && revs[1].revision === 2 && revs[1].status === 'PENDING_REVIEW' && revs[1].response === 'Added my main Instagram account.' && me().revision === 2, revs)

// ---- stale approval ----
r = act({ type: 'DECIDE', operator: 'OP-FO-02', creator_id: 'CRE-09', reviewed_revision: 1, decision: 'APPROVE', reason: '' })
ck('APPROVE naming revision 1 while revision 2 is current: refused STALE_REVISION', !r.ok && r.code === 'STALE_REVISION' && me().state === 'PENDING_REVIEW', r)
r = act({ type: 'DECIDE', operator: 'OP-FO-02', creator_id: 'CRE-09', reviewed_revision: 1, decision: 'REJECT', reason: 'stale' })
ck('REJECT naming a stale revision: refused STALE_REVISION too', !r.ok && r.code === 'STALE_REVISION')
r = act({ type: 'DECIDE', operator: 'OP-FO-02', creator_id: 'CRE-09', reviewed_revision: 2, decision: 'APPROVE', reason: '' })
ck('APPROVE revision 2 (25,000 exactly, one verified account): APPROVED under creator-demo-v1', r.ok && me().state === 'APPROVED' && me().policy_version === 'creator-demo-v1' && latestApplication(s, 'CRE-09').status === 'APPROVED' && latestApplication(s, 'CRE-09').decision.reviewed_revision === 2, r)
ck('after approval: badge and publishing allowed by creatorCan; no partnership decision from Creator context', creatorCan(A, me(), 'SHOW_BADGE').allowed && creatorCan(A, me(), 'PUBLISH_PROMOTION').allowed && creatorCan(A, me(), 'DECIDE_PARTNERSHIP').code === 'WRONG_CONTEXT')
r = act({ type: 'SUBMIT', account: A })
ck('approved Creator cannot resubmit: ALREADY_APPROVED', !r.ok && r.code === 'ALREADY_APPROVED')
r = act({ type: 'DECIDE', operator: 'OP-FO-02', creator_id: 'CRE-09', reviewed_revision: 2, decision: 'APPROVE', reason: '' })
ck('approving twice: refused NOT_PENDING', !r.ok && r.code === 'NOT_PENDING')

// ---- self approval ----
const OP = 'AC-OP-01'
act({ type: 'START', account: OP, display_name: 'Founder', handle: '@founder' }); link(OP, 'TIKTOK', 0); act({ type: 'SUBMIT', account: OP })
const opCreator = creatorOf(s, OP).creator_id
r = act({ type: 'DECIDE', operator: 'OP-FO-01', creator_id: opCreator, reviewed_revision: 1, decision: 'APPROVE', reason: '' })
ck('APPROVE by the Operator who holds the applicant Account: refused SELF_APPROVAL', !r.ok && r.code === 'SELF_APPROVAL', r)
r = act({ type: 'DECIDE', operator: 'OP-FO-01', creator_id: opCreator, reviewed_revision: 1, decision: 'REJECT', reason: 'no' })
ck('REJECT of one\'s own application: refused too (CPD-037)', !r.ok && r.code === 'SELF_APPROVAL')
r = act({ type: 'DECIDE', operator: 'OP-FO-02', creator_id: opCreator, reviewed_revision: 1, decision: 'APPROVE', reason: '' })
ck('the other Founder Operator may approve it', r.ok && creatorOf(s, OP).state === 'APPROVED', r)

// ---- policy versioning ----
r = act({ type: 'SET_POLICY', operator: 'OP-NOBODY', threshold: 30000 })
ck('SET_POLICY by a non-Founder: refused', !r.ok && r.code === 'UNKNOWN_OPERATOR')
r = act({ type: 'SET_POLICY', operator: 'OP-FO-01', threshold: 25000 })
ck('SET_POLICY with the same threshold: refused NO_CHANGE', !r.ok && r.code === 'NO_CHANGE')
r = act({ type: 'SET_POLICY', operator: 'OP-FO-01', threshold: 2.5 })
ck('SET_POLICY with a fractional threshold: refused', !r.ok && r.code === 'INVALID_THRESHOLD')
r = act({ type: 'SET_POLICY', operator: 'OP-FO-01', threshold: 30000 })
const hist = policyHistory(s)
ck('SET_POLICY 30,000: CRP-ET-2 in force, creator-demo-v1 retired and kept in the history', r.ok && currentPolicy(s).policy_version === 'CRP-ET-2' && currentPolicy(s).follower_threshold === 30000 && hist.length === 2 && hist[1].policy_version === 'creator-demo-v1' && hist[1].status === 'RETIRED', hist)
ck('approved Creators keep the version they were judged against', me().policy_version === 'creator-demo-v1')
r = act({ type: 'DECIDE', operator: 'OP-FO-01', creator_id: 'CRE-06', reviewed_revision: 1, decision: 'APPROVE', reason: '' })
ck('CRE-06 (submitted under creator-demo-v1, 25,000): approval under CRP-ET-2 refused POLICY_MISMATCH', !r.ok && r.code === 'POLICY_MISMATCH', r)
r = act({ type: 'DECIDE', operator: 'OP-FO-01', creator_id: 'CRE-06', reviewed_revision: 1, decision: 'REQUEST_INFO', reason: 'The policy changed; please resubmit.' })
ck('a decision other than approval still works under the new policy', r.ok)
r = act({ type: 'SUBMIT', account: 'AC-CRE-06' })
const c5 = latestApplication(s, 'CRE-06')
ck('CRE-06 revision 2 is judged against CRP-ET-2 (30,000)', r.ok && c5.revision === 2 && c5.policy_version === 'CRP-ET-2' && c5.threshold_snapshot === 30000, c5)
r = act({ type: 'DECIDE', operator: 'OP-FO-02', creator_id: 'CRE-06', reviewed_revision: 2, decision: 'APPROVE', reason: '' })
ck('25,000 < 30,000: approval refused ELIGIBILITY_NOT_MET', !r.ok && r.code === 'ELIGIBILITY_NOT_MET', r)

// ---- rejection, reapplication, suspension, closure ----
r = act({ type: 'SUBMIT', account: 'AC-CRE-07' })
ck('CRE-07 (needs information at 24,999) may submit a new revision (CPD-034)', r.ok && latestApplication(s, 'CRE-07').revision === 2 && applicationsOf(s, 'CRE-07')[0].decision.code === 'NEEDS_INFORMATION')
r = act({ type: 'DECIDE', operator: 'OP-FO-01', creator_id: 'CRE-07', reviewed_revision: 2, decision: 'REJECT', reason: 'Still below the threshold.' })
ck('REJECT: REJECTED with the reason', r.ok && creatorOf(s, 'AC-CRE-07').state === 'REJECTED' && latestApplication(s, 'CRE-07').decision.reason === 'Still below the threshold.')
r = link('AC-CRE-08', 'TIKTOK', 0)
ck('suspended Creator (CRE-08): cannot link (CREATOR_SUSPENDED)', !r.ok && r.code === 'CREATOR_SUSPENDED', r)
ck('suspended Creator: cannot submit', act({ type: 'SUBMIT', account: 'AC-CRE-08' }).code === 'CREATOR_SUSPENDED')
r = act({ type: 'CLOSE', account: 'AC-CRE-05' })
ck('CLOSE: CLOSED, links revoked, evidence kept', r.ok && creatorOf(s, 'AC-CRE-05').state === 'CLOSED' && s.links.filter(l => l.account_id === 'AC-CRE-05').every(l => l.status === 'REVOKED') && applicationsOf(s, 'CRE-05').length === 1)
ck('closed: cannot start again or decide', act({ type: 'START', account: 'AC-CRE-05', display_name: 'x', handle: '@x' }).code === 'DUPLICATE_APPLICATION' && act({ type: 'DECIDE', operator: 'OP-FO-01', creator_id: 'CRE-05', reviewed_revision: 1, decision: 'APPROVE', reason: '' }).code === 'NOT_PENDING')
r = act({ type: 'LINK', account: 'AC-BY-05', provider: 'INSTAGRAM', subject: 'sim-cre-05-instagram', handle: '@bethlehem_instagram_demo', followers: 51000 })
ck('a revoked (closed) identity no longer blocks another Account — but it needs an application first', !r.ok && r.code === 'NO_APPLICATION')

// ---- unlink / relink ----
const B = 'AC-BY-03'
act({ type: 'START', account: B, display_name: 'B', handle: '@bdemo' }); link(B, 'TIKTOK', 0)
const bl = s.links.at(-1)
r = act({ type: 'UNLINK', account: B, link_id: bl.link_id })
ck('UNLINK: the link becomes REVOKED (explicit disconnect)', r.ok && s.links.find(l => l.link_id === bl.link_id).status === 'REVOKED')
ck('UNLINK someone else\'s link: refused', act({ type: 'UNLINK', account: B, link_id: 'CRE-01-TIKTOK' }).code === 'UNKNOWN_LINK')
r = link(B, 'TIKTOK', 0)
ck('re-authorizing a revoked identity reactivates the same link record', r.ok && s.links.find(l => l.link_id === bl.link_id).status === 'VERIFIED' && s.links.filter(l => l.account_id === B).length === 1)
r = link(B, 'INSTAGRAM', 0)
ck('identity = provider + subject, not handle: B links "@maya" on Instagram although A holds the same handle with another subject', r.ok && s.links.filter(l => l.provider === 'INSTAGRAM' && l.handle === '@maya' && l.status === 'VERIFIED').length === 2)

// ---- replay determinism and ordering ----
{ let t = SEED; const fullLog = []
  const script = [
    { type: 'START', account: A, display_name: 'Maya', handle: '@mayademo' },
    { type: 'LINK', account: A, provider: 'INSTAGRAM', subject: ids(A, 'INSTAGRAM')[0].subject, handle: '@maya', followers: 25000 },
    { type: 'SUBMIT', account: A },
    { type: 'SET_POLICY', operator: 'OP-FO-02', threshold: 40000 },
  ]
  for (const a of script) { const x = applyAdmission(t, a); fullLog.push(a); t = x.state }
  let u = SEED; for (const a of fullLog) u = applyAdmission(u, a).state
  const replay = JSON.stringify(t) === JSON.stringify(u)
  const times = [creatorOf(t, A).created_at, latestApplication(t, 'CRE-09').submitted_at, currentPolicy(t).effective_at]
  ck('replaying the same log reproduces the same state (deterministic, no wall clock)', replay)
  ck('timestamps advance one simulated minute per accepted change, after the snapshot', t.now === 4 && times.every((x, i) => i === 0 || Date.parse(x) > Date.parse(times[i - 1])) && times[0] === '2026-11-27T10:01:00+03:00', times)
}
ck('the fixture seed is never mutated', JSON.stringify(SEED.creators) === JSON.stringify(FX.creators) && JSON.stringify(SEED.applications) === JSON.stringify(FX.applications) && SEED.policies.length === 1)

console.log(`\ncreator-admission: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
