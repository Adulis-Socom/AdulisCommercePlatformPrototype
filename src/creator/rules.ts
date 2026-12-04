// CRE-DATA-01 (Batch 29C): the pure Creator rules. No React, no storage, no clock read ("now" is minutes after the snapshot, src/simulation/clock.ts),
// no image loading, no network. The fixture validator, the build script and tests/unit/creator.mjs run these exact functions; 29D..29I build their
// screens and actions on them. Every rule cites its source; PROPOSED/OPEN ones are recorded in CREATOR_POLICY_DECISION_REGISTER (CPD-###) and are
// prototype behaviour, not approved policy.
import { reached } from '../simulation/clock.ts'
import { canAct, type MembershipStatus } from '../marketplace/seller-ops.ts'
import type { SrcProduct, SrcScene, SrcSeller, SrcTeamMember } from '../marketplace/types.ts'
import type { AdmissionPolicy, Application, Consent, CreatorProfile, ExternalBusiness, Operator, PrivateReason, Promotion, PromotionRevision, PromotionState, ReferralContext, RegisteredTarget, SocialLink } from './types.ts'

const t = (iso: string) => Date.parse(iso)

// ---------- immutable revisions ----------
/** Deterministic FNV-1a (32-bit, hex) of a revision's canonical content. Published revisions are immutable (ADU-PROM-01 p.6, p.11). */
export function revisionHash(r: Omit<PromotionRevision, 'content_hash' | 'status'>): string {
  // The 29F window joins the hash only when present, so every 29C fixture hash stays valid.
  const canonical = JSON.stringify([r.promotion_id, r.revision_no, r.title, r.description, r.source, r.target_kind, r.registered, r.external, r.images, r.disclosure, r.authored_at, ...(r.window ? [r.window] : [])])
  let h = 0x811c9dc5
  for (let i = 0; i < canonical.length; i++) { h ^= canonical.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  return h.toString(16).padStart(8, '0')
}

// ---------- admission (ADU-CRE-01 p.4-5) ----------
/** The policy in force for a Market at a time: the latest ACTIVE version whose effective_at has passed. */
export const policyAt = (policies: readonly AdmissionPolicy[], market: string, iso: string): AdmissionPolicy | undefined =>
  policies.filter(p => p.market === market && p.status === 'ACTIVE' && t(p.effective_at) <= t(iso)).sort((a, b) => t(b.effective_at) - t(a.effective_at))[0]
/** CPD-002 (CRE-D01 OPEN, proposed): ONE verified link of a supported provider at or above the threshold. Followers are never summed. */
export const meetsThreshold = (policy: AdmissionPolicy, links: readonly SocialLink[]): boolean =>
  links.some(l => l.status === 'VERIFIED' && policy.supported_providers.includes(l.provider) && l.follower_snapshot.count >= policy.follower_threshold)
/** Provider identities claimed by more than one Account. Identity = provider + stable subject, never the handle (ADU-CRE-01 p.3). */
export function identityConflicts(links: readonly SocialLink[]): { key: string; accounts: string[] }[] {
  const by = new Map<string, Set<string>>()
  for (const l of links) { const k = `${l.provider}:${l.provider_subject_id}`; by.set(k, (by.get(k) ?? new Set()).add(l.account_id)) }
  return [...by].filter(([, a]) => a.size > 1).map(([key, a]) => ({ key, accounts: [...a].sort() }))
}
/** Why an approval decision is invalid: stale revision, self-approval, threshold not met, wrong policy (ADU-CRE-01 p.5). Empty = valid. */
export function approvalProblems(app: Application, creator: CreatorProfile, operator: Operator | undefined, policy: AdmissionPolicy | undefined, links: readonly SocialLink[]): string[] {
  const d = app.decision, out: string[] = []
  if (!d) return ['NO_DECISION']
  if (!operator) out.push('UNKNOWN_OPERATOR')
  else if (operator.account_id === creator.account_id) out.push('SELF_APPROVAL')
  if (d.reviewed_revision !== app.revision) out.push('STALE_REVISION')
  if (!policy || policy.policy_version !== d.policy_version || policy.follower_threshold !== app.threshold_snapshot) out.push('POLICY_MISMATCH')
  else if (!meetsThreshold(policy, links.filter(l => app.link_ids.includes(l.link_id)))) out.push('ELIGIBILITY_NOT_MET')
  return out
}

// ---------- acting context (ADU-CRE-01 p.3) ----------
export type CreatorAction = 'EDIT_APPLICATION' | 'CREATE_DRAFT_PROMOTION' | 'PUBLISH_PROMOTION' | 'PUBLIC_PROFILE' | 'SHOW_BADGE' | 'REQUEST_PARTNERSHIP' | 'VIEW_HISTORY' | 'DECIDE_PARTNERSHIP'
export type CreatorDecision = { allowed: true } | { allowed: false; code: 'CREATOR_NOT_APPROVED' | 'CREATOR_SUSPENDED' | 'CREATOR_CLOSED' | 'WRONG_CONTEXT' | 'NOT_OWNER' }
const PRE_APPROVAL = ['DRAFT', 'PENDING_REVIEW', 'NEEDS_INFORMATION'] as const
/** What the Creator context may do. Creator status never confers Seller, Courier or Operator rights; a partnership is never decided here. */
export function creatorCan(accountId: string, creator: CreatorProfile | undefined, action: CreatorAction): CreatorDecision {
  if (!creator || creator.account_id !== accountId) return { allowed: false, code: 'NOT_OWNER' }
  if (action === 'DECIDE_PARTNERSHIP') return { allowed: false, code: 'WRONG_CONTEXT' }
  const s = creator.state
  if (s === 'CLOSED') return { allowed: false, code: 'CREATOR_CLOSED' }
  if (action === 'VIEW_HISTORY') return s === 'DRAFT' ? { allowed: false, code: 'CREATOR_NOT_APPROVED' } : { allowed: true }
  if (s === 'SUSPENDED') return { allowed: false, code: 'CREATOR_SUSPENDED' }
  if (action === 'EDIT_APPLICATION') return s === 'DRAFT' || s === 'NEEDS_INFORMATION' || s === 'REJECTED' ? { allowed: true } : { allowed: false, code: 'CREATOR_NOT_APPROVED' }
  // CPD-005 (PROPOSED, ADU-PROM-01 p.12 "approved Creator or authorized draft state"): drafts before approval, never publication.
  if (action === 'CREATE_DRAFT_PROMOTION') return s === 'APPROVED' || (PRE_APPROVAL as readonly string[]).includes(s) ? { allowed: true } : { allowed: false, code: 'CREATOR_NOT_APPROVED' }
  return s === 'APPROVED' ? { allowed: true } : { allowed: false, code: 'CREATOR_NOT_APPROVED' }
}
/** A partnership decision needs the Seller context and, provisionally, the Seller's Owner (CPD-008; no invented team grant). A Creator who owns the Seller decides here, as Seller.
 *  STAB-001: the membership must also be able to act now (the shared permission model's `canAct`: an Owner relationship or an active membership). */
export const canDecideConsent = (member: Pick<SrcTeamMember, 'member_id' | 'seller_id' | 'relationship_type' | 'membership_status'> | undefined, context: string, consent: Pick<Consent, 'seller_id'>): boolean =>
  context === 'SELLER' && !!member && member.seller_id === consent.seller_id && member.relationship_type === 'OWNERSHIP' && canAct(member.membership_status as MembershipStatus)
export type SellerAuthorityProblem = 'WRONG_CONTEXT' | 'NOT_OWNER' | 'MEMBERSHIP_INACTIVE' | 'SELLER_NOT_ACTIVE'
/**
 * STAB-001 (IR-084, IR-067..069 as interpreted in BLK-S-003): may this team member act for `sellerId` in a partnership decision NOW? Read from the CURRENT
 * World (effective Seller lifecycle, membership standing and relationship), with the same gates as marketplace/permissions.ts `decide`: Seller context,
 * same Seller, the Owner (CPD-008), a membership that can act, an ACTIVE Seller (a suspended or draft Seller is read-only). Null = allowed.
 */
export function sellerAuthority(w: World, memberId: string | undefined, context: string, sellerId: string): SellerAuthorityProblem | null {
  if (context !== 'SELLER') return 'WRONG_CONTEXT'
  const m = memberId ? w.member(memberId) : undefined
  if (!m || m.seller_id !== sellerId || m.relationship_type !== 'OWNERSHIP') return 'NOT_OWNER'
  if (!canDecideConsent(m, context, { seller_id: sellerId })) return 'MEMBERSHIP_INACTIVE'
  return w.seller(sellerId)?.lifecycle === 'ACTIVE' ? null : 'SELLER_NOT_ACTIVE'
}
export const SELLER_AUTHORITY_MESSAGE: Record<SellerAuthorityProblem, string> = {
  WRONG_CONTEXT: 'A partnership is decided in Seller context by the Seller, never from Creator mode.',
  NOT_OWNER: 'Only the Seller\'s Owner can decide partnerships in this prototype: no team permission for partnerships has been approved yet.',
  MEMBERSHIP_INACTIVE: 'This membership cannot act now (it is not active), so it cannot decide partnerships.',
  SELLER_NOT_ACTIVE: 'This Seller is not active on Adulis, so its partnerships are read-only until it is.',
}

// ---------- the marketplace facts a Promotion reads (never copies) ----------
export interface World {
  seller(id: string): { lifecycle: string; market: string } | undefined
  /** available = published and in stock; `why` says which check failed. */
  product(id: string): { seller_id: string; available: boolean; why: 'OUT_OF_STOCK' | 'UNPUBLISHED' | null } | undefined
  scene(id: string): { seller_id: string; public: boolean } | undefined
  marketActive(market: string): boolean
  /** The ordinary Accounts holding the OWNERSHIP relationship of a Seller. */
  ownerAccounts(sellerId: string): string[]
  member(memberId: string): SrcTeamMember | undefined
  /** 29F: the registered Seller with exactly this name (case-insensitive), so a known Seller is never promoted as an unregistered business (ADU-PROM-01 p.3). */
  sellerNamed?(name: string): string | undefined
  /** STAB-005: strict media mode only: whether the image's file is actually available now (absent = the committed metadata decides). Read-time only. */
  mediaReady?(assetId: string): boolean
}
/** The World of the supplied marketplace records. 29F passes effective records (live.ts) through the same interface. */
export function worldFromMarketplace(cat: { sellers: SrcSeller[]; products: SrcProduct[]; scenes: SrcScene[] }, members: readonly SrcTeamMember[]): World {
  const sellers = new Map(cat.sellers.map(s => [s.seller_id, s])), products = new Map(cat.products.map(p => [p.product_id, p])), scenes = new Map(cat.scenes.map(s => [s.scene_id, s]))
  const markets = new Set(cat.sellers.map(s => s.market)), byMember = new Map(members.map(m => [m.member_id, m]))
  return {
    seller: id => { const s = sellers.get(id); return s && { lifecycle: s.lifecycle, market: s.market } },
    product: id => { const p = products.get(id); return p && { seller_id: p.seller_id, available: p.publication === 'PUBLISHED' && p.stock > 0, why: p.publication !== 'PUBLISHED' ? 'UNPUBLISHED' : p.stock > 0 ? null : 'OUT_OF_STOCK' } },
    scene: id => { const s = scenes.get(id); return s && { seller_id: s.seller_id, public: s.publication === 'PUBLISHED' && s.visibility === 'PUBLIC' } },
    marketActive: m => markets.has(m),
    ownerAccounts: id => members.filter(m => m.seller_id === id && m.relationship_type === 'OWNERSHIP').map(m => m.account_id),
    member: id => byMember.get(id),
    sellerNamed: name => cat.sellers.find(s => s.name.trim().toLowerCase() === name.trim().toLowerCase())?.seller_id,
  }
}

/**
 * BUG-29F-3: the World a REPLAY of accepted actions reads. Stock, publication and Scene visibility are time-dependent effective facts that were checked when
 * each action was accepted; replay re-applies history and does not check them again (a later stock-out must not erase a publication). The suppression
 * latch then handles current ineligibility. Ownership, Sellers, Markets and team members stay real (structural checks still apply).
 */
export const replayWorld = (w: World): World => ({
  ...w,
  product: id => { const p = w.product(id); return p && { ...p, available: true, why: null } },
  scene: id => { const sc = w.scene(id); return sc && { ...sc, public: true } },
  mediaReady: undefined, // STAB-005: a file missing today never rewrites history
})

// ---------- business target integrity (ADU-PROM-01 p.3, p.11) ----------
/** Structural problems of a registered target set: at least one, all from the one named Seller, which exists in the Promotion's Market, no duplicates. */
export function targetProblems(w: World, rev: Pick<PromotionRevision, 'registered'>, market: string): string[] {
  const r = rev.registered, out: string[] = []
  if (!r) return ['NO_REGISTERED_BUSINESS']
  const seller = w.seller(r.seller_id)
  if (!seller) out.push('UNKNOWN_SELLER')
  else if (seller.market !== market) out.push('WRONG_MARKET')
  if (!r.targets.length) out.push('NO_TARGETS')
  const keys = r.targets.map(x => `${x.type}:${x.id}`)
  if (new Set(keys).size !== keys.length) out.push('DUPLICATE_TARGET')
  for (const x of r.targets) {
    const rec = x.type === 'PRODUCT' ? w.product(x.id) : x.type === 'SCENE' ? w.scene(x.id) : undefined
    if (!rec) out.push(`UNKNOWN_TARGET ${x.type}:${x.id}`)
    else if (rec.seller_id !== r.seller_id) out.push(`MIXED_SELLER ${x.id}`)
  }
  return out
}
const SAFE_URL = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s"'<>]*)?$/i
/** Outbound links: https only, a plain host (so no credentials or port tricks), no script schemes, no whitespace or markup (ADU-PROM-01 p.13). */
export const isSafeOutboundUrl = (url: string): boolean => SAFE_URL.test(url)
/** CPD-049: the original post's hosts per provider (the real domains and the fixtures' simulated ones). Stored as text only: never fetched, embedded or played. */
export const PROVIDER_HOSTS: Record<'TIKTOK' | 'INSTAGRAM', readonly string[]> = {
  TIKTOK: ['tiktok.com', 'www.tiktok.com', 'm.tiktok.com', 'vm.tiktok.com', 'sim-tiktok.example'],
  INSTAGRAM: ['instagram.com', 'www.instagram.com', 'sim-instagram.example'],
}
/** An already published TikTok or Instagram post (ADU-PROM-01 p.3): a safe https link on that provider's own host. */
export const sourceUrlOk = (provider: 'TIKTOK' | 'INSTAGRAM', url: string): boolean => isSafeOutboundUrl(url) && PROVIDER_HOSTS[provider].includes(new URL(url).hostname.toLowerCase())
const PHONE = /^\+\d[\d ]{7,17}$/
const EXTERNAL_KEYS = ['business_name', 'phones', 'website', 'address', 'social_links', 'contact_created_at', 'last_contact_edit_at']
const REGISTERED_ID = /\bDS-\d{2}(-[PS]\d{2})?\b/
/** External business reference rules (ADU-PROM-01 p.5): name, <= 2 phones, <= 1 website, <= 1 address, social links, >= 1 contact (proposed), no registered keys. */
export function externalProblems(ext: ExternalBusiness | null): string[] {
  if (!ext) return ['NO_EXTERNAL_BUSINESS']
  const out: string[] = []
  const extra = Object.keys(ext).filter(k => !EXTERNAL_KEYS.includes(k))
  if (extra.length) out.push(`FOREIGN_KEY ${extra.join(',')}`)
  if (Object.values(ext).flat().some(v => typeof v === 'string' && REGISTERED_ID.test(v))) out.push('FOREIGN_KEY registered id in an external reference')
  if (!ext.business_name.trim()) out.push('NO_BUSINESS_NAME')
  if (ext.phones.length > 2) out.push('TOO_MANY_PHONES')
  for (const p of ext.phones) if (!PHONE.test(p)) out.push(`BAD_PHONE ${p}`)
  for (const u of [ext.website, ...ext.social_links]) if (u !== null && !isSafeOutboundUrl(u)) out.push(`UNSAFE_URL ${u}`)
  if (!ext.phones.length && !ext.website && !ext.address && !ext.social_links.length) out.push('NO_CONTACT')
  return out
}
/** CPD-012 (PROM-D03 OPEN, proposed rolling month): the next allowed contact edit, one calendar month after the last material edit (Market-local ISO in, same offset out; day clamped to month end). */
export function addCalendarMonth(iso: string): string {
  const y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)), d = Number(iso.slice(8, 10))
  const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate()
  return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}${iso.slice(10)}`
}
/** Initial creation is not an edit; afterwards one material contact edit per rolling calendar month. Operator safety correction is a separate audited path (29F/29I). */
export const contactEditAllowed = (ext: ExternalBusiness, nowIso: string): boolean => ext.last_contact_edit_at === null || t(nowIso) >= t(addCalendarMonth(ext.last_contact_edit_at))

// ---------- consent scope (ADU-PROM-01 p.4) ----------
export const sameTargets = (a: readonly RegisteredTarget[], b: readonly RegisteredTarget[]) => {
  const k = (x: readonly RegisteredTarget[]) => x.map(y => `${y.type}:${y.id}`).sort().join()
  return k(a) === k(b)
}
/** Whether a consent's scope covers exactly this revision: Creator, Seller, revision, the same targets and the publication dates (permanent needs an open-ended agreement). */
export function consentCovers(c: Consent, p: Promotion, rev: PromotionRevision): boolean {
  const r = rev.registered
  if (!r || c.creator_id !== p.creator_id || c.promotion_id !== p.promotion_id || c.revision_no !== rev.revision_no || c.seller_id !== r.seller_id || !sameTargets(c.targets, r.targets)) return false
  if (t(c.agreed_from) > t(p.start_at)) return false
  return c.agreed_until === null ? true : p.expires_at !== null && t(p.expires_at) <= t(c.agreed_until)
}
/** CPD-010 (PROPOSED): REVOCATION_REQUESTED keeps the consent effective until the revocation is resolved; it is not a silent destructive edit. */
export const consentEffective = (c: Consent) => c.status === 'APPROVED' || c.status === 'REVOCATION_REQUESTED'

// ---------- canonical publication state and public eligibility (ADU-PROM-01 p.6-7) ----------
export interface PromotionInputs { promotion: Promotion; creator: CreatorProfile; revisions: readonly PromotionRevision[]; consents: readonly Consent[] }
export interface PromotionStatus { state: PromotionState; reasons: PrivateReason[]; public: boolean }
/** Why a published revision cannot be public now (empty = eligible). Strict any-unavailable-target rule (CPD-013, PROM-D04 OPEN). */
export function eligibilityReasons(w: World, x: PromotionInputs, rev: PromotionRevision): PrivateReason[] {
  const { promotion: p, creator } = x, out = new Set<PrivateReason>()
  if (creator.state !== 'APPROVED') out.add('CREATOR_INELIGIBLE')
  if (!w.marketActive(p.market)) out.add('MARKET_INACTIVE')
  if (!rev.images.length || rev.images.some(i => i.status !== 'READY' || (w.mediaReady && !w.mediaReady(i.asset_id)))) out.add('MEDIA_UNAVAILABLE')
  const r = rev.registered
  if (rev.target_kind === 'REGISTERED_SELLER' && r) {
    if (w.seller(r.seller_id)?.lifecycle !== 'ACTIVE') out.add('SELLER_INELIGIBLE')
    for (const tg of r.targets) {
      if (tg.type === 'PRODUCT') { const pr = w.product(tg.id); if (!pr || pr.why === 'UNPUBLISHED') out.add('TARGET_UNAVAILABLE'); else if (!pr.available) out.add('TARGET_OUT_OF_STOCK') }
      else if (!w.scene(tg.id)?.public) out.add('SCENE_PRIVATE')
    }
    if (!x.consents.some(c => consentEffective(c) && consentCovers(c, p, rev))) out.add('CONSENT_INVALID')
  }
  return [...out]
}
/**
 * The one authoritative state every surface reads. Owner/moderation states (DRAFT, ARCHIVED, RESTRICTED) and the sticky ones (PRIVATE, EXPIRED: no
 * automatic restoration or resurrection, CPD-014) come from the record; SCHEDULED/ACTIVE/PRIVATE/EXPIRED are recomputed from time and eligibility at
 * every read, so a lagging job never keeps an ineligible Promotion public. `now` = minutes after the snapshot.
 */
export function promotionStatus(w: World, x: PromotionInputs, now: number): PromotionStatus {
  const p = x.promotion, s = p.state
  const no = (state: PromotionState, reasons: PrivateReason[] = []): PromotionStatus => ({ state, reasons, public: false })
  if (s === 'ARCHIVED' || s === 'RESTRICTED') return no(s)
  const rev = x.revisions.find(r => r.revision_no === p.current_revision && r.status === 'PUBLISHED')
  if (!rev) {
    const draft = x.revisions.find(r => r.revision_no === p.draft_revision)
    const asked = draft?.target_kind === 'REGISTERED_SELLER' && x.consents.some(c => c.revision_no === draft.revision_no && c.status === 'REQUESTED')
    return no(asked ? 'PENDING_SELLER' : 'DRAFT')
  }
  if (s === 'EXPIRED' || (p.expires_at !== null && reached(p.expires_at, now))) return no('EXPIRED')
  if (p.withdrawn_at) return no('PRIVATE', ['OWNER_WITHDRAWN'])
  const reasons = eligibilityReasons(w, x, rev)
  if (s === 'PRIVATE') return no('PRIVATE', reasons.length ? reasons : ['REVALIDATION_REQUIRED'])
  if (!reached(p.start_at, now)) return no('SCHEDULED', reasons)
  if (reasons.length) return no('PRIVATE', reasons)
  return { state: 'ACTIVE', reasons: [], public: true }
}

// ---------- referral provenance (ADU-ATTR-01 p.4) ----------
/** CPD-020 (ATTR-D01 OPEN): illustrative short, explicit-journey context lifetime. */
export const REFERRAL_CONTEXT_MINUTES = 30
/** 'VALID' or why a context earns no credit: bound to the Creator, exact current revision, Market and (registered) Seller; expired or forged contexts are rejected. */
export function checkReferralContext(ctx: ReferralContext, promo: Promotion | undefined, rev: PromotionRevision | undefined, status: PromotionStatus | undefined, nowIso: string): string {
  if (!promo || !status) return 'UNKNOWN_PROMOTION'
  if (ctx.creator_id !== promo.creator_id) return 'CREATOR_MISMATCH'
  if (ctx.revision_no !== promo.current_revision || !rev) return 'STALE_REVISION'
  if (ctx.market !== promo.market) return 'MARKET_MISMATCH'
  if (ctx.target_kind !== rev.target_kind || (rev.registered?.seller_id ?? null) !== ctx.registered_seller_id) return 'SELLER_MISMATCH'
  if (t(ctx.expires_at) - t(ctx.issued_at) > REFERRAL_CONTEXT_MINUTES * 60000 || t(ctx.issued_at) > t(nowIso)) return 'MALFORMED_CONTEXT'
  if (t(nowIso) >= t(ctx.expires_at)) return 'EXPIRED_CONTEXT'
  if (!status.public) return 'NOT_PUBLIC'
  return 'VALID'
}
