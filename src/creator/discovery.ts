// CRE-DISCOVERY-01 (Batch 29G): what a Buyer, and a public browser visitor, may discover of Creators and Promotions. Pure: no React, no storage, no clock,
// no network. ONE public rule for every surface (Search, Creator profile, Promotion detail, Following, Collections, For You, direct links): a Creator is
// public only while APPROVED, a Promotion only while `statusOf(...).public` (rules.ts `promotionStatus`, which already requires an APPROVED Creator, a
// current published revision, an open window and every effective target). Nothing here reads a Seller's private data or copies inventory or prices.
// Sources (v0.1 founder-review drafts): ADU-CRE-01 p.7 (public profile, Promotions list, detail, Buyer actions, unavailable routes), ADU-PROM-01 p.8
// (typed Search results, Following merge, Collections tombstones, Scene-led For You), p.9 (engagement, destinations), ADU-ATTR-01 p.4 (referral context
// fields). Prototype assumptions: CPD-068..077 in CREATOR_POLICY_DECISION_REGISTER.
import { score, tokens } from '../buyer-search.ts'
import type { AdmissionState } from './admission.ts'
import { coveringConsent, currentRevision, statusOf } from './authoring.ts'
import { profileOrder } from './promotions.ts'
import { aliasOwner } from './handles.ts'
import type { World } from './rules.ts'
import type { CreatorProfile, Promotion, PromotionRevision, SourceSurface } from './types.ts'

// ---------- the one public rule ----------
/** A Creator profile is public only while APPROVED (pending, needs-information, rejected, suspended and closed never appear: ADU-CRE-01 p.4, p.10). */
export const isPublicCreator = (c: CreatorProfile | undefined): c is CreatorProfile => !!c && c.state === 'APPROVED'
export interface PublicPromotion { promotion: Promotion; revision: PromotionRevision; creator: CreatorProfile }
/** The public view of a Promotion, or undefined when it is not public NOW (unknown, draft, scheduled, private, expired, restricted, archived, suspended Creator). */
export function publicPromotion(s: AdmissionState, w: World, promotionId: string): PublicPromotion | undefined {
  const promotion = s.promotions.find(p => p.promotion_id === promotionId)
  if (!promotion || !statusOf(s, w, promotion).public) return undefined
  const creator = s.creators.find(c => c.creator_id === promotion.creator_id)
  const revision = currentRevision(s, promotion)
  return isPublicCreator(creator) && revision ? { promotion, revision, creator } : undefined
}
const SLUG = /^[a-z0-9][a-z0-9-]{0,39}$/
/** Public routes name the stable opaque slug, never an internal id (ADU-CRE-01 p.7). A malformed slug resolves to nothing. STAB-002: a retired handle's
 *  slug resolves to the SAME Creator (its alias, never transferred), under the same visibility rule; callers show `public_slug` as the canonical one. */
export function creatorBySlug(s: AdmissionState, slug: string | undefined): CreatorProfile | undefined {
  if (!slug || !SLUG.test(slug)) return undefined
  const id = s.creators.find(c => c.public_slug === slug)?.creator_id ?? aliasOwner(s.aliases, slug)
  const c = s.creators.find(x => x.creator_id === id)
  return isPublicCreator(c) ? c : undefined
}
export function promotionBySlug(s: AdmissionState, w: World, slug: string | undefined): PublicPromotion | undefined {
  if (!slug || !SLUG.test(slug)) return undefined
  const p = s.promotions.find(x => x.public_slug === slug)
  return p && publicPromotion(s, w, p.promotion_id)
}
/** The public profile's Promotions: pinned eligible first, then the other public ones (promotions.ts `profileOrder`); empty for a non-public Creator. */
export const publicProfilePromotions = (s: AdmissionState, w: World, c: CreatorProfile | undefined): PublicPromotion[] =>
  isPublicCreator(c) ? profileOrder(s, w, c.creator_id).flatMap(p => publicPromotion(s, w, p.promotion_id) ?? []) : []

/** The relationship label a Buyer sees (ADU-PROM-01 p.4-5): the covering consent's type for a registered Promotion, else the external business label. */
export type PromotionLabel = 'OFFICIAL_PARTNERSHIP' | 'INDEPENDENT_RECOMMENDATION' | 'SELF_PROMOTION' | 'EXTERNAL_BUSINESS'
export function promotionLabel(s: AdmissionState, p: Promotion, rev: PromotionRevision): PromotionLabel {
  if (rev.target_kind === 'EXTERNAL_BUSINESS') return 'EXTERNAL_BUSINESS'
  return coveringConsent(s, p)?.type ?? 'INDEPENDENT_RECOMMENDATION' // a public registered Promotion always has a covering consent; the fallback is never reached
}
export const LABEL_TEXT: Record<PromotionLabel, string> = {
  OFFICIAL_PARTNERSHIP: 'Official partnership', INDEPENDENT_RECOMMENDATION: 'Independent recommendation', SELF_PROMOTION: 'Self-promotion',
  EXTERNAL_BUSINESS: "Seller doesn't have an account on Adulis.",
}

// ---------- typed Search (ADU-PROM-01 p.8: eligibility before ranking, separate result types) ----------
/** Creators matching a query: public profiles only, by name, handle and bio. */
export function searchCreators(s: AdmissionState, query: string): CreatorProfile[] {
  const q = tokens(query)
  if (!q.length) return []
  return s.creators.filter(isPublicCreator).map(c => ({ c, n: score(q, [[c.display_name, 5], [c.handle, 4], [c.bio, 1]]) })).filter(r => r.n > 0).sort((a, b) => b.n - a.n || a.c.display_name.localeCompare(b.c.display_name)).map(r => r.c)
}
/** Promotions matching a query: public ones only, by title, business (registered Seller name or external business name), Creator and description. */
export function searchPromotions(s: AdmissionState, w: World, query: string, sellerName: (id: string) => string): PublicPromotion[] {
  const q = tokens(query)
  if (!q.length) return []
  return s.promotions.flatMap(p => publicPromotion(s, w, p.promotion_id) ?? []).map(x => {
    const business = x.revision.registered ? sellerName(x.revision.registered.seller_id) : x.revision.external?.business_name ?? ''
    return { x, n: score(q, [[x.revision.title, 5], [business, 3], [x.creator.display_name, 3], [x.revision.description, 1]]) }
  }).filter(r => r.n > 0).sort((a, b) => b.n - a.n || a.x.promotion.promotion_id.localeCompare(b.x.promotion.promotion_id)).map(r => r.x)
}

// ---------- Following (ADU-CRE-01 p.7, ADU-PROM-01 p.8: typed items, no forced follow prompts) ----------
/** Public Promotions of the followed Creators, newest start first (a followed Creator that is no longer public contributes nothing). */
export function followedPromotions(s: AdmissionState, w: World, creatorIds: readonly string[]): PublicPromotion[] {
  return creatorIds.flatMap(id => publicProfilePromotions(s, w, s.creators.find(c => c.creator_id === id))).sort((a, b) => Date.parse(b.promotion.start_at) - Date.parse(a.promotion.start_at) || a.promotion.promotion_id.localeCompare(b.promotion.promotion_id))
}
export type FollowingItem = { kind: 'scene'; id: string } | { kind: 'promotion'; id: string }
/** CPD-071 (PROTOTYPE-ASSUMED): one Promotion after every FOLLOWING_SCENES_PER_PROMOTION Scenes, the rest after the last Scene. The Scene order never changes. */
export const FOLLOWING_SCENES_PER_PROMOTION = 4
export function followingFeed(scenes: readonly string[], promotions: readonly string[]): FollowingItem[] {
  const out: FollowingItem[] = []
  let next = 0
  scenes.forEach((id, i) => {
    out.push({ kind: 'scene', id })
    if ((i + 1) % FOLLOWING_SCENES_PER_PROMOTION === 0 && next < promotions.length) out.push({ kind: 'promotion', id: promotions[next++] })
  })
  for (; next < promotions.length; next++) out.push({ kind: 'promotion', id: promotions[next] })
  return [...new Map(out.map(item => [`${item.kind}:${item.id}`, item])).values()] // each typed item once
}

// ---------- For You candidates (ADU-PROM-01 p.8: Scene-led only) ----------
/** A public REGISTERED Promotion with at least one public linked Scene. Product-only and external-business Promotions are never candidates. */
export interface SceneLead { scene: string; promotion_id: string; revision_no: number; creator_id: string }
export function sceneLeads(s: AdmissionState, w: World): SceneLead[] {
  return s.promotions.flatMap(p => {
    const x = publicPromotion(s, w, p.promotion_id)
    if (!x || x.revision.target_kind !== 'REGISTERED_SELLER' || !x.revision.registered) return []
    return x.revision.registered.targets.filter(t => t.type === 'SCENE' && w.scene(t.id)?.public).map(t => ({ scene: t.id, promotion_id: p.promotion_id, revision_no: x.revision.revision_no, creator_id: p.creator_id }))
  })
}

// ---------- Collections (ADU-PROM-01 p.8: PROMOTION target type, safe tombstone) ----------
export const promotionSaveKey = (promotionId: string): `promotion:${string}` => `promotion:${promotionId}`

// ---------- the referral seam for Batch 29H (ADU-ATTR-01 p.4) ----------
/**
 * The context fields a Creator referral binds to, built when a Buyer EXPLICITLY opens a Promotion (from a profile, Search, Following, a Collection, a
 * shared link or a For You placement) and carried to the target the Buyer then opens from it. The store's handler (29H, attribution.ts) issues the opaque
 * `referral_context_id` / `issued_at` / `expires_at` on PROMOTION_OPENED and validates every later step with `checkReferralContext`.
 */
export interface ReferralSeam {
  creator_id: string; promotion_id: string; revision_no: number; market: string
  target_kind: 'REGISTERED_SELLER' | 'EXTERNAL_BUSINESS'; registered_seller_id: string | null; source_surface: SourceSurface
}
export const referralSeam = (x: PublicPromotion, source: SourceSurface): ReferralSeam => ({
  creator_id: x.creator.creator_id, promotion_id: x.promotion.promotion_id, revision_no: x.revision.revision_no, market: x.promotion.market,
  target_kind: x.revision.target_kind, registered_seller_id: x.revision.registered?.seller_id ?? null, source_surface: source,
})
/**
 * What the Buyer did (29H, CRE-ATTR-01). `id` is the stable view / action / visit id (the handler makes one for a click when absent). EXTERNAL_ACTION never
 * carries registered Seller credit (ADU-ATTR-01 p.4). The *_VIEWED / SEEN / ARRIVED steps are reported once per screen instance by `ReferralTrack`.
 */
export type ReferralStep =
  | { kind: 'PROMOTION_OPENED' }
  | { kind: 'TARGET_OPENED'; promotion_id: string; target: { type: 'PRODUCT' | 'SCENE' | 'SELLER' | 'CHATBOT'; id: string }; id?: string }
  | { kind: 'EXTERNAL_ACTION'; promotion_id: string; action: 'PHONE' | 'WEBSITE' | 'SOCIAL' | 'ADDRESS' | 'ORIGINAL_POST'; id?: string }
  | { kind: 'SELLER_ARRIVED'; seller_id: string; id: string }
  | { kind: 'PROMOTION_VIEWED'; promotion_id: string; id: string }
  | { kind: 'PROFILE_VIEWED'; creator_id: string; id: string }
  | { kind: 'PLACEMENT_SEEN'; promotion_id: string; scene_id: string; configured: boolean; id: string }
/**
 * THE hook (29G seam, implemented by the Creator store in 29H: validate, dedupe, record; `setReferralHandler`). `context` is the referral context the Buyer
 * app holds (null = none); `viewer` is the signed-in Account, used only to exclude internal previews. Returns the context to keep: PROMOTION_OPENED returns
 * the newly issued context (or null when refused); other steps return `context` unchanged. Without a store (legacy) it records nothing.
 */
export type ReferralHandler = (context: ReferralSeam | null, step: ReferralStep, viewer?: string) => ReferralSeam | null
export let onReferral: ReferralHandler = context => context
export const setReferralHandler = (handler: ReferralHandler) => { onReferral = handler }
