// CRE-MOBILE-01 (Batch 29E): the Creator's Promotion management actions (pin, unpin, pin order, withdraw, republish after revalidation, archive) and the
// reads Creator mode shows. Pure: no React, no storage, no wall clock. Every rule is enforced HERE; the screens only offer controls. The canonical state
// and the eligibility reasons are `promotionStatus` / `eligibilityReasons` (rules.ts), so Creator mode, the later public surfaces (29G) and the Operator
// (29I) agree. Authoring (create, edit, schedule, Seller requests) is Batch 29F (PROM-001..003): add its actions here. Sources: ADU-PROM-01 p.6 (pins
// only order the profile; owner withdraws, unpins or archives; no automatic restoration), p.12 (publish | schedule | withdraw | pin are owner commands with
// an explicit failure reason), ADU-CRE-01 p.3 (approved and not suspended for publishing). Prototype assumptions: CPD-042..046.
// Batch 29F (PROM-001/003) adds authoring (authoring.ts, routed below) and makes REPUBLISH publish a new revision (CPD-051).
import { isoAt } from '../simulation/clock.ts'
import { applyAdmission, creatorOf, type AdmissionAction, type AdmissionResult, type AdmissionState } from './admission.ts'
import { AUTHORING_ACTIONS, applyAuthoring, republish, statusOf, type AuthoringAction } from './authoring.ts'
import { MODERATION_ACTIONS, applyModeration, withAudit, type ModerationAction } from './moderation.ts'
import { creatorCan, eligibilityReasons, replayWorld, type World } from './rules.ts'
import type { Promotion, PromotionRevision } from './types.ts'
export { statusOf }

export type PromotionAction =
  | { type: 'PIN'; account: string; promotion_id: string }
  | { type: 'UNPIN'; account: string; promotion_id: string }
  /** Move a pinned Promotion one place earlier in the profile order. */
  | { type: 'PIN_UP'; account: string; promotion_id: string }
  | { type: 'WITHDRAW'; account: string; promotion_id: string }
  /** Explicit revalidation of a Private Promotion: it returns only when every current check passes (no automatic restoration, CPD-014). */
  | { type: 'REPUBLISH'; account: string; promotion_id: string }
  | { type: 'ARCHIVE'; account: string; promotion_id: string }
export type CreatorAction = AdmissionAction | PromotionAction | AuthoringAction | ModerationAction
const PROMOTION_ACTIONS: readonly string[] = ['PIN', 'UNPIN', 'PIN_UP', 'WITHDRAW', 'REPUBLISH', 'ARCHIVE']

// ---------- reads ----------
export const promotionsOf = (s: AdmissionState, creatorId: string) => s.promotions.filter(p => p.creator_id === creatorId)
/** The revision a list shows: the current published one, else the draft. */
export const revisionOf = (s: AdmissionState, p: Promotion): PromotionRevision | undefined =>
  s.revisions.find(r => r.promotion_id === p.promotion_id && r.revision_no === (p.current_revision ?? p.draft_revision))
/** Pinned Promotions in profile order (rank 1 first). Pins only order the owner's profile; they never raise discovery entitlement (ADU-PROM-01 p.6). */
export const pinned = (s: AdmissionState, creatorId: string) => promotionsOf(s, creatorId).filter(p => p.pin_rank !== null).sort((a, b) => a.pin_rank! - b.pin_rank!)
/** The public profile order: pinned eligible Promotions first, then the other ACTIVE ones, newest start first (ADU-CRE-01 p.7). */
export function profileOrder(s: AdmissionState, w: World, creatorId: string): Promotion[] {
  const live = promotionsOf(s, creatorId).filter(p => statusOf(s, w, p).public)
  return [...live.filter(p => p.pin_rank !== null).sort((a, b) => a.pin_rank! - b.pin_rank!), ...live.filter(p => p.pin_rank === null).sort((a, b) => Date.parse(b.start_at) - Date.parse(a.start_at))]
}

const PINNABLE = ['ACTIVE', 'SCHEDULED', 'PRIVATE']
const WITHDRAWABLE = ['ACTIVE', 'SCHEDULED', 'PRIVATE']
/** Re-number pins 1..n in their current order (after an unpin or an archive), so ranks stay contiguous. */
const compact = (list: Promotion[], creatorId: string): Promotion[] => {
  const order = list.filter(p => p.creator_id === creatorId && p.pin_rank !== null).sort((a, b) => a.pin_rank! - b.pin_rank!).map(p => p.promotion_id)
  return list.map(p => (p.creator_id === creatorId && p.pin_rank !== null ? { ...p, pin_rank: order.indexOf(p.promotion_id) + 1 } : p))
}

export function applyPromotion(s: AdmissionState, a: PromotionAction, w: World): AdmissionResult {
  const no = (code: string, message: string): AdmissionResult => ({ ok: false, code, message, state: s })
  const creator = creatorOf(s, a.account)
  const promo = s.promotions.find(p => p.promotion_id === a.promotion_id)
  if (!promo) return no('UNKNOWN_PROMOTION', 'Unknown Promotion.')
  // Ownership first: another Account (a Seller's team member, another Creator) can never manage this Promotion, whatever its context.
  if (!creator || promo.creator_id !== creator.creator_id) return no('NOT_OWNER', 'Only the Creator who owns this Promotion can change it.')
  const gate = creatorCan(a.account, creator, 'PUBLISH_PROMOTION')
  if (!gate.allowed) return no(gate.code, gate.code === 'CREATOR_SUSPENDED' ? 'Your Creator profile is suspended: Promotions are read-only and hidden from Buyers.' : gate.code === 'CREATOR_CLOSED' ? 'This Creator profile is closed.' : 'Only an approved Creator can manage published Promotions.')
  const status = statusOf(s, w, promo)
  const at = isoAt(s.now + 1)
  const yes = (message: string, promotions: Promotion[], extra: Partial<AdmissionState> = {}): AdmissionResult => ({ ok: true, code: 'OK', message, state: { ...s, ...extra, promotions, now: s.now + 1 } })
  const set = (patch: Partial<Promotion>) => s.promotions.map(p => (p === promo ? { ...p, ...patch } : p))
  const title = revisionOf(s, promo)?.title ?? promo.promotion_id

  if (a.type === 'PIN') {
    if (promo.pin_rank !== null) return no('ALREADY_PINNED', `"${title}" is already pinned (position ${promo.pin_rank}).`)
    // CPD-042: only a published, not expired, restricted or archived Promotion can hold a pin; it shows on the profile while it is eligible.
    if (!PINNABLE.includes(status.state)) return no('NOT_PINNABLE', `A ${status.state.toLowerCase().replace('_', ' ')} Promotion cannot be pinned.`)
    const rank = pinned(s, creator.creator_id).length + 1
    return yes(`Pinned at position ${rank}. Pins only order your profile; they do not change discovery.`, set({ pin_rank: rank }))
  }
  if (a.type === 'UNPIN') {
    if (promo.pin_rank === null) return no('NOT_PINNED', `"${title}" is not pinned.`)
    return yes('Unpinned.', compact(set({ pin_rank: null }), creator.creator_id))
  }
  if (a.type === 'PIN_UP') {
    if (promo.pin_rank === null) return no('NOT_PINNED', `"${title}" is not pinned.`)
    if (promo.pin_rank === 1) return no('ALREADY_FIRST', `"${title}" is already first.`)
    const before = pinned(s, creator.creator_id).find(p => p.pin_rank === promo.pin_rank! - 1)!
    return yes(`Moved to position ${promo.pin_rank - 1}.`, s.promotions.map(p => (p === promo ? { ...p, pin_rank: p.pin_rank! - 1 } : p === before ? { ...p, pin_rank: p.pin_rank! + 1 } : p)))
  }
  if (a.type === 'WITHDRAW') {
    if (promo.withdrawn_at) return no('ALREADY_WITHDRAWN', `"${title}" is already withdrawn.`)
    if (!WITHDRAWABLE.includes(status.state)) return no('NOT_WITHDRAWABLE', `A ${status.state.toLowerCase().replace('_', ' ')} Promotion has nothing public to withdraw.`)
    // ADU-PROM-01 p.6: owner withdrawal makes it Private at once; the published revision and its evidence stay; the pin is kept (owner-managed).
    return yes(`"${title}" is withdrawn: it is Private and hidden from Buyers.`, set({ state: 'PRIVATE', private_reason: 'OWNER_WITHDRAWN', withdrawn_at: at, state_changed_at: at }))
  }
  if (a.type === 'REPUBLISH') {
    if (status.state !== 'PRIVATE') return no('NOT_PRIVATE', `Only a Private Promotion can be revalidated; this one is ${status.state.toLowerCase().replace('_', ' ')}.`)
    if (promo.draft_revision !== null) return no('DRAFT_OPEN', `You have unpublished changes (revision ${promo.draft_revision}): open Edit and publish them; publishing revalidates too.`)
    const rev = s.revisions.find(r => r.promotion_id === promo.promotion_id && r.revision_no === promo.current_revision && r.status === 'PUBLISHED')!
    const creatorRec = s.creators.find(c => c.creator_id === promo.creator_id)!
    const reasons = eligibilityReasons(w, { promotion: promo, creator: creatorRec, revisions: [rev], consents: s.consents.filter(c => c.promotion_id === promo.promotion_id) }, rev)
    if (reasons.length) return no('NOT_ELIGIBLE', `Still not eligible: ${reasons.map(r => REASON_LABEL[r] ?? r).join('; ')}.`)
    // CPD-051: a NEW immutable revision with the same content (the record leaves the sticky PRIVATE state); a registered one carries its unchanged consent.
    const next = republish(s, promo, at)
    return yes(`"${title}" passed every current check and is published again as revision ${next.promotions!.find(p => p.promotion_id === promo.promotion_id)!.current_revision}.`, next.promotions!, next)
  }
  // ARCHIVE
  if (status.state === 'ARCHIVED') return no('ALREADY_ARCHIVED', `"${title}" is already archived.`)
  // CPD-044: a moderation restriction cannot be self-restored or hidden by the owner; it stays visible to the owner as Restricted.
  if (status.state === 'RESTRICTED') return no('RESTRICTED', 'A Restricted Promotion is under Adulis moderation and cannot be archived.')
  // CPD-045: archiving a Promotion waiting for a Seller withdraws the open request (the Seller no longer has anything to decide). Archive is final in the prototype.
  const consents = s.consents.map(c => (c.promotion_id === promo.promotion_id && c.status === 'REQUESTED' ? { ...c, status: 'WITHDRAWN' as const, decided_at: at, reason: 'Creator archived the Promotion' } : c))
  return yes(`"${title}" is archived: it is no longer public and leaves your profile.`, compact(set({ state: 'ARCHIVED', archived_at: at, pin_rank: null, state_changed_at: at }), creator.creator_id), { consents })
}

/** The one action entry point of the Creator store: admission (admission.ts), Promotion management (above), authoring, or moderation (29I); every
 *  case-changing result gets its append-only audit entry (`withAudit`). */
export const applyCreator = (s: AdmissionState, a: CreatorAction, w: World): AdmissionResult => withAudit(s,
  PROMOTION_ACTIONS.includes(a.type) ? applyPromotion(s, a as PromotionAction, w) : AUTHORING_ACTIONS.includes(a.type) ? applyAuthoring(s, a as AuthoringAction, w) : MODERATION_ACTIONS.includes(a.type) ? applyModeration(s, a as ModerationAction, w) : applyAdmission(s, a as AdmissionAction),
  a as { type: string })

/**
 * Fold a saved log over the seed as HISTORY (BUG-29F-3): time-dependent effective facts are not re-checked (`replayWorld`), so a Promotion published while
 * eligible stays published after a later stock-out and a reload; the store's suppression latch then makes it Private. An action that still does not apply
 * (a structural change, an unknown id) is dropped instead of discarding the whole log.
 */
/**
 * STAB-003 (FDS-009): ids of the RETIRED synthetic Creator set (CRT-nn, AC-CRT-nn, APP-CRT-nn and the seed Promotions PRM-001..PRM-035; reconciliation
 * PROTO-PRESENTATION-001). An action from an old session that names one is never replayed over the founder data (a START by AC-CRT-01 would otherwise
 * create a Creator). Promotions authored in the app are PRM-036 onward and stay valid. shortcut: matched anywhere in the action's JSON, so free text
 * quoting such an id is dropped too; acceptable for a session log.
 */
const RETIRED_REF = /\b(?:AC-)?CRT-\d+\b|\bAPP-CRT-|\bPRM-0(?:0[1-9]|[12]\d|3[0-5])\b/
export const isRetiredAction = (a: unknown): boolean => RETIRED_REF.test(JSON.stringify(a) ?? '')
/** Replay a saved log after dropping retired-id actions and non-actions: what was kept, and how many were retired or skipped (no longer apply). */
export function replaySaved(seed: AdmissionState, saved: readonly unknown[], w: World): { log: CreatorAction[]; state: AdmissionState; retired: number; skipped: number } {
  const usable = saved.filter(a => !!a && typeof a === 'object' && typeof (a as CreatorAction).type === 'string')
  const current = usable.filter(a => !isRetiredAction(a)) as CreatorAction[]
  const r = replayLog(seed, current, w)
  return { ...r, retired: usable.length - current.length, skipped: saved.length - usable.length + current.length - r.log.length }
}

export function replayLog(seed: AdmissionState, saved: readonly CreatorAction[], w: World): { log: CreatorAction[]; state: AdmissionState } {
  const history = replayWorld(w)
  let state = seed
  const log: CreatorAction[] = []
  for (const action of saved) {
    let next = state
    try { next = applyCreator(state, action, history).state } catch { /* a malformed saved action is skipped, not fatal (STAB-003) */ }
    if (next !== state) { log.push(action); state = next }
  }
  return { log, state }
}

/** Owner-facing wording of the canonical Private reasons (ADU-PROM-01 p.7). */
export const REASON_LABEL: Record<string, string> = {
  TARGET_OUT_OF_STOCK: 'a tagged Product is out of stock', TARGET_UNAVAILABLE: 'a tagged Product is no longer published', SCENE_PRIVATE: 'a tagged Scene is Private',
  SELLER_INELIGIBLE: 'the Seller is not active', CONSENT_INVALID: 'no Seller approval covers this revision', MEDIA_UNAVAILABLE: 'Promotion photos are not ready',
  CREATOR_INELIGIBLE: 'your Creator profile is not approved', MARKET_INACTIVE: 'the Market is not active', OWNER_WITHDRAWN: 'you withdrew it',
  REVALIDATION_REQUIRED: 'it needs your explicit revalidation to return',
}
