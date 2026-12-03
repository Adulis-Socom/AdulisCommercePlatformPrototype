// CRE-OPS-01 (Batch 29I): report-driven Creator and Promotion moderation by a Founder Operator. Pure: no React, no storage, no wall clock, no network.
// Routed by `applyCreator` (promotions.ts); every rule is enforced HERE, the Operator and Buyer screens only offer controls.
// Sources (v0.1 founder-review drafts, not approved contracts): ADU-CRE-01 p.5 (SUSPENDED suppresses the profile and Promotions on every public surface;
// the owner keeps permitted history and the appeal; reviewer never decides their own Account), p.10 (CREATOR_PROFILE / PROMOTION targets, report reasons,
// no universal pre-publication review, scoped case queue, urgent temporary suppression, reasons/evidence/appeal/actor recorded, Staff Operator inactive),
// ADU-PROM-01 p.7 (one canonical eligibility; restored Promotions come back only through explicit revalidation), p.9 (Buyer reports: impersonation,
// misinformation, unauthorized business contact), p.10 (take down, suspend, request evidence, restore only after an eligibility recheck; reports confidential
// and deduplicated, immutable evidence snapshots, auditable appeals; non-consensual external-business complaints prompt public takedown and investigation).
// Prototype assumptions: CPD-090..099 in CREATOR_POLICY_DECISION_REGISTER.
//
// Public effect needs no extra code: RESTRICTED is a sticky record state and SUSPENDED fails `isPublicCreator` / `eligibilityReasons`, and every public
// projection (Search, profile, Promotion detail, Following, Collections, For You, share links, referral credit) reads that one rule at render time.
import { isoAt } from '../simulation/clock.ts'
import { currentPolicy, type AdmissionResult, type AdmissionState } from './admission.ts'
import { currentRevision, statusOf } from './authoring.ts'
import { SELLER_AUTHORITY_MESSAGE, canDecideConsent, eligibilityReasons, meetsThreshold, type World } from './rules.ts'
import type { CaseEvent, CreatorProfile, ModerationCase, Promotion } from './types.ts'

export type ReportReason = 'IMPERSONATION' | 'MISLEADING_PROMOTION' | 'UNAUTHORIZED_BUSINESS_CONTACT'
export type ReportTarget = 'CREATOR_PROFILE' | 'PROMOTION'
/** CPD-090: who may report what (ADU-PROM-01 p.9; ADU-CRE-01 p.10 lists more reasons, the prototype offers the three the work order names). */
export const REPORT_REASONS: Record<'BUYER' | 'SELLER', Record<ReportTarget, readonly ReportReason[]>> = {
  BUYER: { CREATOR_PROFILE: ['IMPERSONATION'], PROMOTION: ['MISLEADING_PROMOTION', 'UNAUTHORIZED_BUSINESS_CONTACT'] },
  SELLER: { CREATOR_PROFILE: [], PROMOTION: ['UNAUTHORIZED_BUSINESS_CONTACT'] },
}
export const REASON_TEXT: Record<string, string> = {
  IMPERSONATION: 'Impersonation', MISLEADING_PROMOTION: 'Misleading Promotion', UNAUTHORIZED_BUSINESS_CONTACT: 'Unauthorized business contact',
  FRAUDULENT_BUSINESS: 'Fraudulent business', PROHIBITED_CONTENT: 'Prohibited content', INTELLECTUAL_PROPERTY: 'Intellectual property', PROVIDER_IDENTITY_CONFLICT: 'Provider identity conflict',
  CONSENT_REVOCATION: 'Partnership revocation', BUSINESS_CLAIM: 'Business claim', OTHER: 'Other',
}
export type ModerationAction =
  /** A signed-in Buyer (ordinary Account) or a registered Seller's Owner in Seller context (team member id) reports a PUBLIC Creator or Promotion. */
  | { type: 'REPORT'; role: 'BUYER' | 'SELLER'; actor: string; context?: 'SELLER' | 'CREATOR'; target_type: ReportTarget; target_id: string; reason: ReportReason; details?: string }
  | { type: 'DECIDE_CASE'; operator: string; case_id: string; decision: 'RESTRICT_PROMOTION' | 'SUSPEND_CREATOR' | 'DISMISS'; reason: string }
  /** The Creator who owns the target appeals an enforcement decision once (allowed while SUSPENDED: ADU-CRE-01 p.5). */
  | { type: 'APPEAL'; account: string; case_id: string; statement: string }
  /** Recovery: lift a restriction or suspension after a current eligibility recheck. The Promotion returns PRIVATE (REVALIDATION_REQUIRED), never public. */
  | { type: 'RESTORE'; operator: string; case_id: string; reason: string }
  | { type: 'UPHOLD'; operator: string; case_id: string; reason: string }
  /** Review of a business claim the Creator disputed (PROM-003): reject the claim, or reopen it for the Creator's acknowledgement. */
  | { type: 'RESOLVE_CLAIM'; operator: string; claim_id: string; decision: 'REJECT_CLAIM' | 'REOPEN_CLAIM'; reason: string }
export const MODERATION_ACTIONS: readonly string[] = ['REPORT', 'DECIDE_CASE', 'APPEAL', 'RESTORE', 'UPHOLD', 'RESOLVE_CLAIM']

const ENFORCED = ['RESTRICT_PROMOTION', 'SUSPEND_CREATOR'] as const
const RESTRICTING = ['RESTRICT_PROMOTION', 'TEMPORARY_SUPPRESSION']
/** Cases a Founder Operator works in the Creator moderation queue (report targets, not identity collisions, revocations or claims). */
export const isModerationCase = (k: ModerationCase) => (k.target_type === 'CREATOR_PROFILE' || k.target_type === 'PROMOTION') && k.reason !== 'CONSENT_REVOCATION'
/** The Creator a case concerns (its profile, or the owner of its Promotion). */
export function caseCreator(s: AdmissionState, k: ModerationCase): CreatorProfile | undefined {
  const id = k.target_type === 'CREATOR_PROFILE' ? k.target_id : k.target_type === 'PROMOTION' || k.target_type === 'EXTERNAL_BUSINESS_CLAIM' ? s.promotions.find(p => p.promotion_id === k.target_id)?.creator_id : undefined
  return s.creators.find(c => c.creator_id === id)
}
/** Whether the Creator may appeal this case now (one appeal per enforcement decision). */
export const appealable = (k: ModerationCase) => k.status === 'ACTIONED' && (ENFORCED as readonly string[]).includes(k.outcome ?? '') && !k.appeal
/** A case still restricting its Promotion (another restrictive case keeps the Promotion RESTRICTED when one is lifted). */
const restricting = (k: ModerationCase, pid: string) => k.target_type === 'PROMOTION' && k.target_id === pid && RESTRICTING.includes(k.outcome ?? '') && (k.status === 'ACTIONED' || k.status === 'APPEALED' || (k.status === 'OPEN' && k.outcome === 'TEMPORARY_SUPPRESSION'))
const suspending = (k: ModerationCase, s: AdmissionState, creatorId: string) => k.outcome === 'SUSPEND_CREATOR' && (k.status === 'ACTIONED' || k.status === 'APPEALED') && caseCreator(s, k)?.creator_id === creatorId
const event = (at: string, actor: string, action: string, k: Pick<ModerationCase, 'status' | 'outcome'>, note?: string): CaseEvent => ({ at, actor, action, status: k.status, outcome: k.outcome, ...(note ? { note } : {}) })
const append = (k: ModerationCase, e: CaseEvent): ModerationCase => ({ ...k, history: [...(k.history ?? []), e] })

/**
 * The append-only audit trail for EVERY case-changing action (29D identity collisions, 29F revocations / claims / contact corrections, the actions below):
 * a new case gets its opening entry, a changed case that the action did not already log gets one entry. History entries are only ever appended.
 */
export function withAudit(before: AdmissionState, r: AdmissionResult, a: { type: string; operator?: string; member?: string; account?: string }): AdmissionResult {
  if (r.state === before) return r
  const old = new Map(before.cases.map(k => [k.case_id, k]))
  const at = isoAt(r.state.now), actor = a.operator ?? (a.member ? `SELLER:${a.member}` : a.account ? 'CREATOR' : 'SYSTEM')
  let changed = false
  const cases = r.state.cases.map(k => {
    const prev = old.get(k.case_id)
    if (prev === k || (prev && (k.history?.length ?? 0) > (prev.history?.length ?? 0)) || (!prev && k.history?.length)) return k
    changed = true
    return append(k, event(at, actor, prev ? a.type : `OPENED (${a.type})`, k))
  })
  return changed ? { ...r, state: { ...r.state, cases } } : r
}

export function applyModeration(s: AdmissionState, a: ModerationAction, w: World): AdmissionResult {
  const no = (code: string, message: string): AdmissionResult => ({ ok: false, code, message, state: s })
  const yes = (message: string, next: Partial<AdmissionState>): AdmissionResult => ({ ok: true, code: 'OK', message, state: { ...s, ...next, now: s.now + 1 } })
  const at = isoAt(s.now + 1)
  const putCase = (k: ModerationCase) => s.cases.map(x => (x.case_id === k.case_id ? k : x))
  const isPublicPromo = (p: Promotion) => statusOf(s, w, p).public && s.creators.find(c => c.creator_id === p.creator_id)?.state === 'APPROVED'

  if (a.type === 'REPORT') {
    if (!(REPORT_REASONS[a.role]?.[a.target_type] ?? []).includes(a.reason)) return no('REASON_NOT_ALLOWED', 'Choose one of the listed reasons.')
    let account = a.actor
    if (a.role === 'SELLER') {
      // A business complaint comes from a registered Seller's Owner, in Seller context (as claims and revocations, CPD-008).
      if (a.context !== 'SELLER') return no('WRONG_CONTEXT', 'A business complaint is made in Seller context.')
      const m = w.member(a.actor)
      if (!m || m.relationship_type !== 'OWNERSHIP') return no('NOT_OWNER', 'Only the Seller\'s Owner can file a business complaint in the prototype.')
      if (!canDecideConsent(m, a.context, m)) return no('MEMBERSHIP_INACTIVE', SELLER_AUTHORITY_MESSAGE.MEMBERSHIP_INACTIVE)
      if (w.seller(m.seller_id)?.lifecycle !== 'ACTIVE') return no('SELLER_NOT_VERIFIED', 'Only an active, verified Adulis Seller can file a business complaint.')
      account = m.account_id
    } else if (!/^AC-[A-Z0-9-]{2,40}$/.test(account)) return no('SIGN_IN_REQUIRED', 'Sign in to report.')
    const promo = a.target_type === 'PROMOTION' ? s.promotions.find(p => p.promotion_id === a.target_id) : undefined
    const creator = a.target_type === 'CREATOR_PROFILE' ? s.creators.find(c => c.creator_id === a.target_id) : promo && s.creators.find(c => c.creator_id === promo.creator_id)
    // Reports come from public screens: only a currently public Creator or Promotion can be reported (nothing leaks about hidden ones).
    if (!creator || creator.state !== 'APPROVED' || (a.target_type === 'PROMOTION' && (!promo || !isPublicPromo(promo)))) return no('NOT_PUBLIC', 'This is no longer available.')
    if (creator.account_id === account) return no('SELF_REPORT', 'You cannot report your own Creator profile or Promotion.')
    const rev = promo && currentRevision(s, promo)
    if (a.role === 'SELLER' && !rev?.external) return no('NOT_EXTERNAL', 'An unauthorized-contact complaint applies to a Promotion that names an external business with its contact details.')
    const details = (a.details ?? '').trim().slice(0, 300)
    const open = s.cases.find(k => k.target_type === a.target_type && k.target_id === a.target_id && k.reason === a.reason && (k.status === 'OPEN' || k.status === 'APPEALED'))
    // Reports are confidential and deduplicated (ADU-PROM-01 p.10): one open case per target and reason; the same reporter counts once.
    if (open?.reporter_accounts?.includes(account)) return no('DUPLICATE_REPORT', 'You already reported this. Adulis reviews it; thank you.')
    const takedown = a.role === 'SELLER' && promo && promo.state !== 'RESTRICTED'
    // CPD-092: a verified business's non-consensual contact complaint takes the Promotion down at once while Adulis investigates (ADU-PROM-01 p.10).
    const promotions = takedown ? s.promotions.map(p => (p === promo ? { ...p, state: 'RESTRICTED' as const, private_reason: null, state_changed_at: at } : p)) : s.promotions
    if (open) {
      let k: ModerationCase = { ...open, reports: (open.reports ?? 1) + 1, reporter_accounts: [...(open.reporter_accounts ?? []), account], ...(takedown ? { outcome: 'TEMPORARY_SUPPRESSION' as const } : {}) }
      k = append(k, event(at, a.role, 'REPORT', k, `Another ${a.role.toLowerCase()} report (deduplicated)`))
      if (takedown) k = append(k, event(at, 'SYSTEM', 'TEMPORARY_SUPPRESSION', k, 'Business complaint: hidden from Buyers while Adulis investigates'))
      return yes('Report received. Adulis reviews reports confidentially; the Creator is never told who reported.', { cases: putCase(k), promotions })
    }
    let k: ModerationCase = {
      case_id: `MC-${String(s.cases.length + 1).padStart(2, '0')}`, target_type: a.target_type, target_id: a.target_id, reason: a.reason, reporter_kind: a.role, status: 'OPEN', outcome: takedown ? 'TEMPORARY_SUPPRESSION' : null,
      opened_at: at, decided_at: null, operator_id: null, note: `${a.role === 'BUYER' ? 'Buyer' : 'Seller'} report: ${REASON_TEXT[a.reason]}.`, reports: 1, reporter_accounts: [account], decision_reason: null,
      evidence: {
        captured_at: at, creator_id: creator.creator_id, creator_state: creator.state, display_name: creator.display_name, handle: creator.handle,
        promotion_id: promo?.promotion_id ?? null, revision_no: rev?.revision_no ?? null, content_hash: rev?.content_hash ?? null, title: rev?.title ?? null, target_kind: rev?.target_kind ?? null,
        targets: rev?.registered?.targets.map(t => `${t.type}:${t.id}`) ?? [], business: rev ? (rev.registered?.seller_id ?? rev.external?.business_name ?? null) : null,
        promotion_state: promo ? statusOf(s, w, promo).state : null, details,
      },
      history: [],
    }
    k = append(k, event(at, a.role, 'REPORT', { status: 'OPEN', outcome: null }, `Opened by a ${a.role.toLowerCase()} report; evidence snapshot taken`))
    if (takedown) k = append(k, event(at, 'SYSTEM', 'TEMPORARY_SUPPRESSION', k, 'Business complaint: hidden from Buyers while Adulis investigates'))
    return yes(`Report received (${k.case_id}). Adulis reviews reports confidentially; the Creator is never told who reported.${takedown ? ' The Promotion is hidden from Buyers while Adulis investigates.' : ''}`, { cases: [...s.cases, k], promotions })
  }

  // ---------- the Creator's appeal ----------
  if (a.type === 'APPEAL') {
    const k = s.cases.find(x => x.case_id === a.case_id)
    const creator = k && caseCreator(s, k)
    if (!k || !creator || !isModerationCase(k)) return no('UNKNOWN_CASE', 'Unknown decision.')
    // Ownership, not creatorCan: a SUSPENDED owner keeps the appeal path (ADU-CRE-01 p.5); a notice never grants it.
    if (creator.account_id !== a.account) return no('NOT_OWNER', 'Only the Creator concerned can appeal this decision.')
    if (creator.state === 'CLOSED') return no('CREATOR_CLOSED', 'This Creator profile is closed.')
    if (k.appeal) return no('ALREADY_APPEALED', 'This decision was already appealed.')
    if (!appealable(k)) return no('NOT_APPEALABLE', 'There is no enforcement decision to appeal here.')
    if (!a.statement.trim()) return no('STATEMENT_REQUIRED', 'Say why the decision should change.')
    const next = append({ ...k, status: 'APPEALED', appeal: { at, statement: a.statement.trim().slice(0, 500), resolved_at: null, outcome: null, operator_id: null, reason: null } }, event(at, 'CREATOR', 'APPEAL', { status: 'APPEALED', outcome: k.outcome }))
    return yes('Appeal sent. Another Founder Operator reviews it; you will see the outcome here.', { cases: putCase(next) })
  }

  // ---------- Founder Operator decisions ----------
  const op = s.operators.find(o => o.operator_id === a.operator)
  if (!op) return no('UNKNOWN_OPERATOR', 'Only a Founder Operator can decide moderation cases.')
  if (!a.reason.trim()) return no('REASON_REQUIRED', 'Record the reason for the decision.')
  const reason = a.reason.trim().slice(0, 500)

  if (a.type === 'RESOLVE_CLAIM') {
    const claim = s.claims.find(c => c.claim_id === a.claim_id)
    if (!claim) return no('UNKNOWN_CLAIM', 'Unknown business claim.')
    if (claim.status !== 'DISPUTED') return no('NOT_DISPUTED', 'Only a claim the Creator disputed waits for Operator review.')
    const promo = s.promotions.find(p => p.promotion_id === claim.promotion_id)
    const creator = promo && s.creators.find(c => c.creator_id === promo.creator_id)
    if (creator?.account_id === op.account_id || w.ownerAccounts(claim.claimant_seller_id).includes(op.account_id)) return no('SELF_DECISION', 'You hold an Account concerned by this claim, so another Founder Operator must decide it.')
    const k = s.cases.find(x => x.case_id === claim.case_id)
    const reject = a.decision === 'REJECT_CLAIM'
    const kase = k && append({ ...k, ...(reject ? { status: 'DISMISSED' as const, outcome: 'NO_ACTION' as const, decided_at: at } : {}), operator_id: op.operator_id, decision_reason: reason }, event(at, op.operator_id, a.decision, { status: reject ? 'DISMISSED' : k.status, outcome: reject ? 'NO_ACTION' : k.outcome }, reason))
    return yes(reject ? `Claim ${claim.claim_id} rejected: the Promotion keeps its external business reference.` : `Claim ${claim.claim_id} reopened: the Creator is asked again to acknowledge it and tag the Seller's Products or Scenes. Nothing changes publicly until the Seller confirms.`, {
      claims: s.claims.map(c => (c === claim ? (reject ? { ...c, status: 'REJECTED' as const, resolved_at: at } : { ...c, status: 'REQUESTED' as const, creator_acknowledged: false }) : c)),
      cases: kase ? putCase(kase) : s.cases,
    })
  }

  const k = s.cases.find(x => x.case_id === a.case_id)
  const creator = k && caseCreator(s, k)
  if (!k || !creator || !isModerationCase(k)) return no('UNKNOWN_CASE', 'Unknown moderation case.')
  // Separation of duties (ADU-CRE-01 p.5, CPD-037 extended): an Operator who holds the Account concerned (the Creator's or a reporter's) never decides it.
  if (op.account_id === creator.account_id || k.reporter_accounts?.includes(op.account_id)) return no('SELF_DECISION', 'You hold an Account concerned by this case, so another Founder Operator must decide it.')
  const promo = k.target_type === 'PROMOTION' ? s.promotions.find(p => p.promotion_id === k.target_id) : undefined
  const recheck = (p: Promotion) => { const rev = currentRevision(s, p); return rev ? eligibilityReasons(w, { promotion: p, creator: { ...creator, state: 'APPROVED' }, revisions: [rev], consents: s.consents.filter(c => c.promotion_id === p.promotion_id) }, rev) : [] }
  /** Lift a restriction: PRIVATE awaiting the Creator's explicit revalidation (no automatic resurrection), unless another case still restricts it. */
  const lift = (p: Promotion | undefined, cases: ModerationCase[]) => (!p || p.state !== 'RESTRICTED' || cases.some(x => x.case_id !== k.case_id && restricting(x, p.promotion_id)) ? s.promotions : s.promotions.map(x => (x === p ? { ...x, state: 'PRIVATE' as const, private_reason: 'REVALIDATION_REQUIRED' as const, state_changed_at: at } : x)))

  if (a.type === 'DECIDE_CASE') {
    if (k.status !== 'OPEN') return no('NOT_OPEN', `This case is already ${k.status.toLowerCase()}.`)
    const decided = (outcome: ModerationCase['outcome'], status: ModerationCase['status']) => append({ ...k, status, outcome, decided_at: at, operator_id: op.operator_id, decision_reason: reason }, event(at, op.operator_id, a.decision, { status, outcome }, reason))
    if (a.decision === 'DISMISS') {
      const kase = decided('NO_ACTION', 'DISMISSED')
      const promotions = k.outcome === 'TEMPORARY_SUPPRESSION' ? lift(promo, s.cases) : s.promotions
      return yes(`Dismissed: no action.${promotions !== s.promotions ? ' The temporary suppression is lifted; the Promotion stays Private until its Creator revalidates it.' : ''}`, { cases: putCase(kase), promotions })
    }
    if (a.decision === 'RESTRICT_PROMOTION') {
      if (!promo) return no('NOT_A_PROMOTION', 'Restriction applies to a Promotion; suspend the Creator for a profile case.')
      if (promo.state === 'ARCHIVED') return no('ARCHIVED', 'The Promotion is archived: nothing public to restrict.')
      return yes(`${promo.promotion_id} is Restricted: it disappears from every public surface at once. Evidence and history are kept; the Creator can appeal.`, {
        cases: putCase(decided('RESTRICT_PROMOTION', 'ACTIONED')),
        promotions: s.promotions.map(p => (p === promo ? { ...p, state: 'RESTRICTED' as const, private_reason: null, state_changed_at: at } : p)),
      })
    }
    // SUSPEND_CREATOR
    if (creator.state === 'SUSPENDED') return no('ALREADY_SUSPENDED', `${creator.display_name} is already suspended.`)
    if (creator.state !== 'APPROVED') return no('NOT_APPROVED', `${creator.display_name} is not an approved Creator.`)
    // The profile and every Promotion leave public view at once; live ones are latched Private so restoration never resurrects them (CPD-014, CPD-094).
    return yes(`${creator.display_name} is suspended: the profile and all Promotions disappear from every public surface at once. Buyer and Seller roles are not affected.`, {
      cases: putCase(decided('SUSPEND_CREATOR', 'ACTIONED')),
      creators: s.creators.map(c => (c === creator ? { ...c, state: 'SUSPENDED' as const, state_changed_at: at } : c)),
      promotions: s.promotions.map(p => (p.creator_id === creator.creator_id && (p.state === 'ACTIVE' || p.state === 'SCHEDULED') && p.current_revision !== null ? { ...p, state: 'PRIVATE' as const, private_reason: 'CREATOR_INELIGIBLE' as const, state_changed_at: at } : p)),
    })
  }

  // RESTORE / UPHOLD
  if (a.type === 'UPHOLD' && k.status !== 'APPEALED') return no('NOT_APPEALED', 'Only an appealed decision can be upheld.')
  if (a.type === 'RESTORE' && !((k.status === 'ACTIONED' || k.status === 'APPEALED') && (ENFORCED as readonly string[]).includes(k.outcome ?? ''))) return no('NOT_RESTORABLE', 'There is no restriction or suspension to lift on this case.')
  // CPD-095: an appeal is reviewed by a Founder Operator other than the one who decided (the two founders review each other).
  if (k.status === 'APPEALED' && k.operator_id === op.operator_id) return no('SAME_REVIEWER', 'You made this decision: the other Founder Operator reviews the appeal.')
  const resolved = (status: ModerationCase['status'], outcome: ModerationCase['outcome'], action: string, note: string) => append({
    ...k, status, outcome, decided_at: at, operator_id: op.operator_id, decision_reason: reason,
    ...(k.appeal ? { appeal: { ...k.appeal, resolved_at: at, outcome: action === 'UPHOLD' ? 'UPHELD' as const : 'RESTORED' as const, operator_id: op.operator_id, reason } } : {}),
  }, event(at, op.operator_id, action, { status, outcome }, note))
  if (a.type === 'UPHOLD') return yes('Appeal reviewed: the decision stands. The Creator sees the outcome.', { cases: putCase(resolved('ACTIONED', k.outcome, 'UPHOLD', reason)) })

  if (k.outcome === 'RESTRICT_PROMOTION') {
    const p = promo!
    const cases = putCase(resolved('ACTIONED', 'RESTORED', 'RESTORE', reason))
    const promotions = lift(p, cases)
    const still = recheck(p)
    return yes(`Restriction lifted after a current eligibility recheck${still.length ? ` (still failing: ${still.join(', ')})` : ' (passes)'}. ${p.promotion_id} is Private until its Creator revalidates and republishes it; nothing returns automatically.${promotions === s.promotions ? ' Another case still restricts it.' : ''}`, { cases, promotions })
  }
  // SUSPEND_CREATOR: restoration re-checks admission eligibility NOW (one verified identity at the current policy threshold) and any other suspension.
  if (s.cases.some(x => x.case_id !== k.case_id && suspending(x, s, creator.creator_id))) return no('OTHER_ENFORCEMENT', 'Another suspension case is still in force for this Creator.')
  const policy = currentPolicy(s)
  if (!policy || !meetsThreshold(policy, s.links.filter(l => l.creator_id === creator.creator_id))) return no('NOT_ELIGIBLE', `Restoration needs a current eligibility recheck: no verified identity of ${creator.display_name} meets ${policy?.policy_version ?? 'the policy'} now.`)
  return yes(`${creator.display_name} is restored after a current eligibility recheck (${policy.policy_version}). The public profile returns; every Promotion stays Private until the Creator revalidates it.`, {
    cases: putCase(resolved('ACTIONED', 'RESTORED', 'RESTORE', reason)),
    creators: s.creators.map(c => (c === creator ? { ...c, state: 'APPROVED' as const, state_changed_at: at } : c)),
    promotions: s.promotions.map(p => (p.creator_id === creator.creator_id && (p.state === 'ACTIVE' || p.state === 'SCHEDULED') && p.current_revision !== null ? { ...p, state: 'PRIVATE' as const, private_reason: 'REVALIDATION_REQUIRED' as const, state_changed_at: at } : p)),
  })
}
