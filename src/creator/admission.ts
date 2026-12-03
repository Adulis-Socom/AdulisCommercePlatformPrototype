// CRE-IDENTITY-01 (Batch 29D): the Creator admission action layer. Pure: no React, no storage, no wall clock, no network. The session store
// (store.tsx) folds a log of these actions over the fixture seed; every rule is enforced HERE (the UI only offers controls), and the shared rules
// (rules.ts: policyAt, meetsThreshold, identityConflicts, approvalProblems, creatorCan) decide. Sources: ADU-CRE-01 p.3-5 (v0.1 founder-review draft);
// prototype assumptions are CPD-035..041 / FDA-131..137. Suspension, appeals and reports are Batch 29I (CRE-OPS-01): add their actions here.
import { isoAt } from '../simulation/clock.ts'
import { approvalProblems, creatorCan, identityConflicts, meetsThreshold, policyAt } from './rules.ts'
import { handleProblem, handleSlug, normalizeHandle } from './handles.ts'
import type { AdmissionPolicy, Application, BusinessClaim, Consent, CreatorFixtures, CreatorProfile, CreatorState, HandleAlias, ModerationCase, Operator, Promotion, PromotionRevision, Provider, SocialLink } from './types.ts'

export const CREATOR_MARKET = 'Ethiopia'
export interface AdmissionState {
  /** FDA-135: the Creator clock, minutes after the dataset snapshot; every accepted change advances it one minute, so versions and decisions are ordered. */
  now: number
  policies: AdmissionPolicy[]; creators: CreatorProfile[]; links: SocialLink[]; applications: Application[]; cases: ModerationCase[]; operators: Operator[]
  /** CRE-MOBILE-01: the Promotion records Creator mode manages (promotions.ts); 29F adds authoring over the same lists. */
  promotions: Promotion[]; revisions: PromotionRevision[]; consents: Consent[]
  /** PROM-003 (29F part 2): explicit Seller claims of external business references. */
  claims: BusinessClaim[]
  /** STAB-002: retired handles; each still routes to its own Creator (subject to visibility) and is never given to another Creator. */
  aliases: HandleAlias[]
}
export const seedAdmission = (fx: CreatorFixtures): AdmissionState => ({
  now: 0, policies: fx.admission_policies, creators: fx.creators, links: fx.social_links, applications: fx.applications, cases: fx.moderation_cases, operators: fx.operators,
  promotions: fx.promotions, revisions: fx.promotion_revisions, consents: fx.consents, claims: fx.business_claims, aliases: fx.handle_aliases,
})

export type Decision = 'APPROVE' | 'REQUEST_INFO' | 'REJECT'
export type AdmissionAction =
  | { type: 'START'; account: string; display_name: string; handle: string }
  | { type: 'EDIT_PROFILE'; account: string; display_name: string; bio: string }
  /** STAB-002: change the Creator's own Adulis handle (not a provider handle); the old one is retired as an alias of the same Creator. */
  | { type: 'SET_HANDLE'; account: string; handle: string }
  | { type: 'LINK'; account: string; provider: Provider; subject: string; handle: string; followers: number }
  | { type: 'UNLINK'; account: string; link_id: string }
  | { type: 'SUBMIT'; account: string; note?: string }
  | { type: 'CLOSE'; account: string }
  | { type: 'DECIDE'; operator: string; creator_id: string; reviewed_revision: number; decision: Decision; reason: string }
  | { type: 'SET_POLICY'; operator: string; threshold: number }
/** `state` is the next state; it is the same object when nothing changed. A refused LINK may still change state: it records the conflict case. */
export interface AdmissionResult { ok: boolean; code: string; message: string; state: AdmissionState }

// ---------- reads ----------
export const creatorOf = (s: AdmissionState, account: string) => s.creators.find(c => c.account_id === account)
export const applicationsOf = (s: AdmissionState, creatorId: string) => s.applications.filter(a => a.creator_id === creatorId).sort((a, b) => a.revision - b.revision)
export const latestApplication = (s: AdmissionState, creatorId: string): Application | undefined => applicationsOf(s, creatorId).at(-1)
export const linksOf = (s: AdmissionState, creatorId: string) => s.links.filter(l => l.creator_id === creatorId)
export const currentPolicy = (s: AdmissionState, market = CREATOR_MARKET) => policyAt(s.policies, market, isoAt(s.now))
export const policyHistory = (s: AdmissionState, market = CREATOR_MARKET) => s.policies.filter(p => p.market === market).sort((a, b) => Date.parse(b.effective_at) - Date.parse(a.effective_at))
export const openIdentityCases = (s: AdmissionState) => s.cases.filter(c => c.target_type === 'SOCIAL_IDENTITY' && c.status === 'OPEN')
const PROVIDER_CODE: Record<Provider, string> = { TIKTOK: 'TT', INSTAGRAM: 'IG' }
export const PROVIDER_LABEL: Record<Provider, string> = { TIKTOK: 'TikTok', INSTAGRAM: 'Instagram' }

/**
 * CPD-036: the fictional provider accounts a SIMULATED authorization can return (no sign-in, no credential, no network). Subjects are stable per Account,
 * so two Accounts never collide by accident; the third entry of each provider is an identity another fixture Account already holds (the collision case).
 */
export function simulatedIdentities(account: string, handle: string, provider: Provider): { subject: string; handle: string; followers: number; note: string }[] {
  const tag = account.replace(/[^A-Za-z0-9]/g, '').toUpperCase(), base = handle.replace(/^@/, '') || 'creator'
  return provider === 'TIKTOK'
    ? [
        { subject: `SIM-TT-${tag}-1`, handle: `@${base}.clips`, followers: 31200, note: 'Above the threshold' },
        { subject: `SIM-TT-${tag}-2`, handle: `@${base}.daily`, followers: 24999, note: 'One follower below the 25,000 default' },
        { subject: 'sim-cre-03-tiktok', handle: '@selam_tiktok_demo', followers: 97000, note: 'Already connected to another Adulis Account (collision check)' },
      ]
    : [
        { subject: `SIM-IG-${tag}-1`, handle: `@${base}`, followers: 25000, note: 'Exactly at the 25,000 default' },
        { subject: `SIM-IG-${tag}-2`, handle: `@${base}.studio`, followers: 9400, note: 'Below the threshold' },
        { subject: 'sim-cre-01-instagram', handle: '@amira_instagram_demo', followers: 42000, note: 'Already connected to another Adulis Account (collision check)' },
      ]
}

// ---------- the action layer ----------
const SIM_SUBJECT = /^SIM-(TT|IG)-[A-Z0-9-]{3,40}$/
/** The simulated subjects the founder package gives the fixture Creators (sim-cre-NN-<provider>) are valid identities too (a collision check can offer them). */
const FIXTURE_SUBJECT = /^sim-cre-\d{2}-(tiktok|instagram)$/
const subjectOk = (provider: Provider, subject: string) => (SIM_SUBJECT.test(subject) && subject.startsWith(`SIM-${PROVIDER_CODE[provider]}-`)) || (FIXTURE_SUBJECT.test(subject) && subject.endsWith(`-${provider.toLowerCase()}`))
const fmt = (n: number) => n.toLocaleString('en-US')
const EDITABLE: readonly CreatorState[] = ['DRAFT', 'NEEDS_INFORMATION', 'REJECTED']

export function applyAdmission(s: AdmissionState, a: AdmissionAction): AdmissionResult {
  const no = (code: string, message: string, state = s): AdmissionResult => ({ ok: false, code, message, state })
  const at = isoAt(s.now + 1)
  const yes = (message: string, next: Partial<AdmissionState>): AdmissionResult => ({ ok: true, code: 'OK', message, state: { ...s, ...next, now: s.now + 1 } })
  const put = <T>(list: T[], match: (x: T) => boolean, patch: Partial<T>) => list.map(x => (match(x) ? { ...x, ...patch } : x))

  if (a.type === 'SET_POLICY') {
    const op = s.operators.find(o => o.operator_id === a.operator)
    if (!op) return no('UNKNOWN_OPERATOR', 'Only a Founder Operator can change the admission policy.')
    const cur = currentPolicy(s)
    if (!Number.isInteger(a.threshold) || a.threshold < 1 || a.threshold > 100_000_000) return no('INVALID_THRESHOLD', 'The threshold must be a whole number of followers between 1 and 100,000,000.')
    if (cur && cur.follower_threshold === a.threshold) return no('NO_CHANGE', `${cur.policy_version} already uses ${fmt(a.threshold)} followers.`)
    const version = `CRP-ET-${s.policies.filter(p => p.market === CREATOR_MARKET).length + 1}`
    const next: AdmissionPolicy = {
      policy_version: version, market: CREATOR_MARKET, follower_threshold: a.threshold, qualifying_method: 'ONE_VERIFIED_PROVIDER', supported_providers: ['TIKTOK', 'INSTAGRAM'],
      effective_at: at, status: 'ACTIVE', provenance: `Set by ${op.operator_id} (${op.title}) in this prototype session; a new version, never an edit (CPD-001, CPD-038)`,
    }
    // Policies are never edited: the old version is retired and stays in the history; applications keep the version they were judged against.
    return yes(`${version} is now in force: one verified account with at least ${fmt(a.threshold)} followers.`, { policies: [...s.policies.map(p => (p === cur ? { ...p, status: 'RETIRED' as const } : p)), next] })
  }

  if (a.type === 'DECIDE') {
    const op = s.operators.find(o => o.operator_id === a.operator)
    const creator = s.creators.find(c => c.creator_id === a.creator_id)
    if (!creator) return no('UNKNOWN_CREATOR', 'Unknown Creator application.')
    const app = latestApplication(s, creator.creator_id)
    if (!app || creator.state !== 'PENDING_REVIEW' || app.status !== 'PENDING_REVIEW') return no('NOT_PENDING', `This application is ${creator.state.replace(/_/g, ' ').toLowerCase()}: there is no pending revision to decide.`)
    if (a.decision !== 'APPROVE' && !a.reason.trim()) return no('REASON_REQUIRED', a.decision === 'REJECT' ? 'Give the applicant a reason for the rejection.' : 'Say what information the applicant must add.')
    const policy = currentPolicy(s)
    const decision = { operator_id: a.operator, code: a.decision === 'APPROVE' ? 'APPROVED' : a.decision === 'REJECT' ? 'REJECTED' : 'NEEDS_INFORMATION', reason: a.reason.trim() || 'Approved after review of the submitted evidence.', decided_at: at, reviewed_revision: a.reviewed_revision, policy_version: policy?.policy_version ?? '' }
    const all = approvalProblems({ ...app, decision }, creator, op, policy, s.links)
    // CPD-037: no Operator decides their own Account's application; every decision names the revision it reviewed. Policy and threshold gate approval only.
    const problems = a.decision === 'APPROVE' ? all : all.filter(p => p === 'UNKNOWN_OPERATOR' || p === 'SELF_APPROVAL' || p === 'STALE_REVISION')
    if (problems.length) {
      const p = problems[0]
      const why: Record<string, string> = {
        UNKNOWN_OPERATOR: 'Only a Founder Operator can decide Creator applications.',
        SELF_APPROVAL: 'You hold this applicant\'s ordinary Account, so another Founder Operator must decide it (no self-approval).',
        STALE_REVISION: `Revision ${a.reviewed_revision} is no longer current: the applicant submitted revision ${app.revision}. Review the current revision before deciding.`,
        POLICY_MISMATCH: `Revision ${app.revision} was submitted under ${app.policy_version} (${fmt(app.threshold_snapshot)} followers); ${policy?.policy_version ?? 'no policy'} is now in force. Request information so the applicant resubmits under the current policy.`,
        ELIGIBILITY_NOT_MET: `No single verified identity in revision ${app.revision} reaches ${fmt(app.threshold_snapshot)} followers (${app.policy_version}). Followers of several accounts are never added together.`,
      }
      return no(p, why[p] ?? p)
    }
    const status = a.decision === 'APPROVE' ? 'APPROVED' : a.decision === 'REJECT' ? 'REJECTED' : 'NEEDS_INFORMATION'
    return yes(
      a.decision === 'APPROVE' ? `${creator.display_name} is approved as a Creator (revision ${app.revision}, ${policy?.policy_version}).` : a.decision === 'REJECT' ? `Revision ${app.revision} rejected; the applicant sees the reason.` : `Information requested; the applicant can submit revision ${app.revision + 1}.`,
      {
        applications: put(s.applications, x => x === app, { status, decision }),
        creators: put(s.creators, c => c === creator, { state: status, state_changed_at: at, ...(status === 'APPROVED' ? { approved_at: at, policy_version: policy?.policy_version ?? null } : {}) }),
      },
    )
  }

  // ---------- the applicant's own actions: the acting Account must own the profile (creatorCan) ----------
  const creator = creatorOf(s, a.account)
  if (a.type === 'START') {
    if (creator) return no('DUPLICATE_APPLICATION', creator.state === 'CLOSED' ? 'This Account\'s Creator profile is closed; a new application is not available in this prototype.' : 'This Account already has a Creator application. One Creator profile per Account.')
    const policy = currentPolicy(s)
    if (!policy) return no('NO_POLICY', 'No admission policy is in force.')
    const id = `CRE-${String(s.creators.length + 1).padStart(2, '0')}`
    // STAB-002: the same uniqueness, format and reserved-word rules as a later handle change (IR-086: they used to apply only on fixture import).
    const bad = handleProblem(s, a.handle)
    if (bad) return no(bad.code, bad.message)
    const handle = normalizeHandle(a.handle)
    const profile: CreatorProfile = {
      creator_id: id, account_id: a.account, handle, public_slug: handleSlug(handle), display_name: a.display_name.trim() || handle, bio: '',
      market: CREATOR_MARKET, state: 'DRAFT', revision: 1, approved_at: null, policy_version: null, portrait_asset_id: `${id}-PORTRAIT`, created_at: at, state_changed_at: at, fictional: true,
    }
    const draft: Application = { application_id: `${id}-APP01`, creator_id: id, revision: 1, status: 'DRAFT', submitted_at: null, policy_version: policy.policy_version, threshold_snapshot: policy.follower_threshold, link_ids: [], follower_evidence: [], decision: null }
    return yes('Draft application started. Connect a social identity, then submit.', { creators: [...s.creators, profile], applications: [...s.applications, draft] })
  }
  if (!creator) return no('NO_APPLICATION', 'Start a Creator application first.')
  const gate = creatorCan(a.account, creator, 'EDIT_APPLICATION')
  const blocked = (): AdmissionResult => {
    if (creator.state === 'PENDING_REVIEW') return no(a.type === 'SUBMIT' ? 'DUPLICATE_SUBMISSION' : 'UNDER_REVIEW', a.type === 'SUBMIT' ? `Already submitted: revision ${creator.revision} is waiting for review.` : 'The application is under review; it cannot change until Adulis decides or asks for information.')
    if (creator.state === 'APPROVED') return no('ALREADY_APPROVED', 'This Account is already an approved Creator.')
    return no(gate.allowed ? 'NOT_ALLOWED' : gate.code, creator.state === 'SUSPENDED' ? 'The Creator profile is suspended.' : creator.state === 'CLOSED' ? 'The Creator profile is closed.' : 'Not allowed in this state.')
  }

  if (a.type === 'CLOSE') {
    if (creator.state === 'CLOSED') return no('CREATOR_CLOSED', 'The Creator profile is already closed.')
    // ADU-CRE-01 p.5: owner closure removes the public identity and revokes links; evidence and decisions stay on record.
    return yes('Creator profile closed. Your Buyer account is not affected.', { creators: put(s.creators, c => c === creator, { state: 'CLOSED', state_changed_at: at }), links: put(s.links, l => l.creator_id === creator.creator_id && l.status !== 'REVOKED', { status: 'REVOKED', last_checked_at: at }) })
  }
  // CRE-MOBILE-01 (CPD-041 extended, CPD-043): an APPROVED Creator keeps managing the profile from Creator mode: bio, connected identities. Suspended
  // and closed profiles stay read-only (creatorCan refuses PUBLIC_PROFILE), and an approved Creator never resubmits.
  const approvedEdit = creator.state === 'APPROVED' && (a.type === 'EDIT_PROFILE' || a.type === 'SET_HANDLE' || a.type === 'LINK' || a.type === 'UNLINK') && creatorCan(a.account, creator, 'PUBLIC_PROFILE').allowed
  if (!approvedEdit && (!gate.allowed || !EDITABLE.includes(creator.state))) return blocked()

  if (a.type === 'SET_HANDLE') {
    const handle = normalizeHandle(a.handle)
    if (handle === creator.handle) return { ok: true, code: 'NO_CHANGE', message: `${handle} is already your handle.`, state: s }
    const bad = handleProblem(s, a.handle, creator.creator_id)
    if (bad) return no(bad.code, bad.message)
    // IR-087 / FDS: ids, attribution, consents and Promotions name creator_id, never the handle, so nothing else changes. The old handle stays an alias of
    // THIS Creator (old Share links keep working while the profile is public); taking back an own retired handle drops that alias.
    const slug = handleSlug(handle)
    return yes(`Handle changed to ${handle}. Your old link ${creator.handle} still leads to your profile.`, {
      creators: put(s.creators, c => c === creator, { handle, public_slug: slug }),
      aliases: [...s.aliases.filter(x => !(x.creator_id === creator.creator_id && handleSlug(x.old_handle) === slug)), { old_handle: creator.handle, creator_id: creator.creator_id, retired_at: at }],
    })
  }

  if (a.type === 'EDIT_PROFILE') {
    const name = a.display_name.trim()
    if (!name) return no('NAME_REQUIRED', 'Enter the name Buyers will see.')
    if (name.length > 60 || a.bio.length > 280) return no('TOO_LONG', 'Name up to 60 and bio up to 280 characters.')
    // A public identity change on an approved profile needs review (step-up proposed, ADU-CRE-01 p.3); the prototype has no such review, so it is refused.
    if (approvedEdit && name !== creator.display_name) return no('NAME_CHANGE_REVIEW', 'Your approved Creator name changes only through Adulis review. You can edit your bio.')
    return yes(approvedEdit ? 'Profile saved.' : 'Draft saved.', { creators: put(s.creators, c => c === creator, { display_name: name, bio: a.bio.trim() }) })
  }
  if (a.type === 'LINK') {
    const policy = currentPolicy(s)
    if (!policy?.supported_providers.includes(a.provider)) return no('PROVIDER_UNSUPPORTED', 'This provider is not supported by the admission policy.')
    // Trust boundary: only simulated subjects of the matching provider; a real provider identity can never enter the prototype.
    if (!subjectOk(a.provider, a.subject)) return no('PROVIDER_SCOPE_MISSING', 'The simulated authorization returned no valid provider identity.')
    if (!Number.isInteger(a.followers) || a.followers < 0) return no('PROVIDER_SCOPE_MISSING', 'The simulated authorization returned no follower count.')
    const mine = s.links.find(l => l.account_id === a.account && l.provider === a.provider && l.provider_subject_id === a.subject)
    if (mine && mine.status !== 'REVOKED') return no('ALREADY_LINKED', `This ${PROVIDER_LABEL[a.provider]} identity is already connected.`)
    const active = s.links.filter(l => l.status !== 'REVOKED' && l !== mine)
    const candidate = { provider: a.provider, provider_subject_id: a.subject, account_id: a.account } as SocialLink
    const clash = identityConflicts([...active, candidate]).find(c => c.key === `${a.provider}:${a.subject}`)
    if (clash) {
      // ADU-CRE-01 p.3: a cross-Account collision is refused and sent to review, never transferred or merged. One open case per Account and identity.
      const held = active.find(l => l.provider === a.provider && l.provider_subject_id === a.subject && l.account_id !== a.account)!
      const msg = `This ${PROVIDER_LABEL[a.provider]} identity is already connected to another Adulis Account. It was not connected to yours; Adulis reviews the conflict and nothing is transferred.`
      if (s.cases.some(c => c.target_type === 'SOCIAL_IDENTITY' && c.target_id === held.link_id && c.status === 'OPEN' && c.note.includes(`Account ${a.account} `))) return no('SOCIAL_IDENTITY_CONFLICT', msg)
      const kase: ModerationCase = { case_id: `MC-${String(s.cases.length + 1).padStart(2, '0')}`, target_type: 'SOCIAL_IDENTITY', target_id: held.link_id, reason: 'PROVIDER_IDENTITY_CONFLICT', reporter_kind: 'SYSTEM', status: 'OPEN', outcome: null, opened_at: at, decided_at: null, operator_id: null, note: `Account ${a.account} attempted to connect ${PROVIDER_LABEL[a.provider]} subject ${a.subject}, already connected to ${held.creator_id}; refused (no transfer or merge), under review.` }
      return no('SOCIAL_IDENTITY_CONFLICT', msg, { ...s, cases: [...s.cases, kase], now: s.now + 1 })
    }
    const snapshot = { count: a.followers, captured_at: at, source: 'SIMULATED_PROVIDER' as const }
    if (mine) return yes(`${PROVIDER_LABEL[a.provider]} reconnected (simulated).`, { links: put(s.links, l => l === mine, { status: 'VERIFIED', handle: a.handle, follower_snapshot: snapshot, verified_at: at, last_checked_at: at }) })
    const link: SocialLink = {
      link_id: `L-${creator.creator_id}-${linksOf(s, creator.creator_id).length + 1}`, creator_id: creator.creator_id, account_id: a.account, provider: a.provider, provider_subject_id: a.subject,
      handle: a.handle, canonical_url: `https://www.${a.provider.toLowerCase()}.example/${a.handle}`, status: 'VERIFIED', follower_snapshot: snapshot, verified_at: at, last_checked_at: at, simulated: true,
    }
    return yes(`${PROVIDER_LABEL[a.provider]} connected (simulated authorization).`, { links: [...s.links, link] })
  }
  if (a.type === 'UNLINK') {
    const link = s.links.find(l => l.link_id === a.link_id && l.account_id === a.account && l.status !== 'REVOKED')
    if (!link) return no('UNKNOWN_LINK', 'That identity is not connected to this Account.')
    // ADU-CRE-01 p.5: an approved profile without any verified identity would need re-review; the prototype keeps the last one instead (CPD-043).
    if (approvedEdit && link.status === 'VERIFIED' && !s.links.some(l => l !== link && l.creator_id === creator.creator_id && l.status === 'VERIFIED')) return no('LAST_VERIFIED_IDENTITY', 'An approved Creator keeps at least one verified identity. Connect another one first, or close the Creator profile.')
    return yes(`${PROVIDER_LABEL[link.provider]} disconnected.`, { links: put(s.links, l => l === link, { status: 'REVOKED', last_checked_at: at }) })
  }
  // SUBMIT
  if (!creator.display_name.trim()) return no('NAME_REQUIRED', 'Enter the name Buyers will see.')
  const policy = currentPolicy(s)
  if (!policy) return no('NO_POLICY', 'No admission policy is in force.')
  const verified = linksOf(s, creator.creator_id).filter(l => l.status === 'VERIFIED' && policy.supported_providers.includes(l.provider))
  if (!verified.length) return no('SOCIAL_CONTROL_UNVERIFIED', 'Connect at least one TikTok or Instagram identity before submitting.')
  const last = latestApplication(s, creator.creator_id)!
  const revision = last.status === 'DRAFT' ? last.revision : last.revision + 1
  // Each revision records the policy version and threshold it is judged against, and the follower evidence as captured (CPD-001, CPD-035).
  const record: Application = {
    application_id: last.application_id, creator_id: creator.creator_id, revision, status: 'PENDING_REVIEW', submitted_at: at, policy_version: policy.policy_version, threshold_snapshot: policy.follower_threshold,
    link_ids: verified.map(l => l.link_id), follower_evidence: verified.map(l => ({ link_id: l.link_id, count: l.follower_snapshot.count, captured_at: l.follower_snapshot.captured_at })), decision: null,
    ...(a.note?.trim() ? { response: a.note.trim().slice(0, 500) } : {}),
  }
  const applications = last.status === 'DRAFT' ? s.applications.map(x => (x === last ? record : x)) : [...put(s.applications, x => x === last, { status: 'SUPERSEDED' }), record]
  return yes(`Revision ${revision} submitted for review.`, { applications, creators: put(s.creators, c => c === creator, { state: 'PENDING_REVIEW', revision, state_changed_at: at }) })
}

/** Whether the applicant's connected, verified identities meet a policy (for the hint; approval re-checks with `approvalProblems`). */
export const qualifies = (s: AdmissionState, creatorId: string) => { const p = currentPolicy(s); return !!p && meetsThreshold(p, linksOf(s, creatorId)) }
/** The Account an ordinary marketplace Buyer acts as (FDA-132): marketplace Buyers carry no account id, so the prototype derives one. */
export const buyerAccount = (buyerId: string) => `AC-${buyerId}`
