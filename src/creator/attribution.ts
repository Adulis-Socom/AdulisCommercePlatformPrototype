// CRE-ATTR-01 (Batch 29H): prototype referral attribution. Pure: no React, no storage, no clock, no random (the caller passes ids and "now" from the
// simulated clock). Direct, deterministic referral attribution, NOT sales or multi-touch attribution (ADU-ATTR-01 p.4): a Buyer EXPLICITLY opens a
// Promotion, the prototype issues a short-lived context bound to the Creator, the exact current Promotion revision, the Market and the registered Seller,
// and the explicit downstream steps of that journey inherit it. Every step is validated here against the CURRENT Creator store and effective records.
// Events never carry a Buyer identity, a contact value (phone, address, URL) or money; the viewer's Account is used only to classify internal previews.
// Sources (v0.1 founder-review draft): ADU-ATTR-01 p.3 (metric definitions), p.4 (journeys, credit rules, context fields, ATTR-D01), p.5 (canonical
// events, no contact values), p.6 (dedup, forged context, self-generated activity), p.10 (acceptance). Prototype assumptions: CPD-078..089.
import type { AdmissionState } from './admission.ts'
import { currentRevision, statusOf } from './authoring.ts'
import { isPublicCreator, publicPromotion, type ReferralSeam } from './discovery.ts'
import { REFERRAL_CONTEXT_MINUTES, checkReferralContext, type World } from './rules.ts'
import type { PromotionRevision, SourceSurface } from './types.ts'

/** The eight measured event kinds (ADU-ATTR-01 p.3, p.5). A delivered card, a Seller click without arrival and a chatbot open are NOT among them. */
export const ATTR_KINDS = ['PROFILE_VISIT', 'PROMOTION_VIEW', 'PLACEMENT_IMPRESSION', 'PRODUCT_CLICK', 'SCENE_CLICK', 'SELLER_ARRIVAL', 'PHONE_TAP', 'EXTERNAL_OUTBOUND'] as const
export type AttrKind = (typeof ATTR_KINDS)[number]
/** Where an accepted event came from. Only GENUINE events count in displayed measurement; the others are tallied separately (ADU-ATTR-01 p.6). */
export const TRAFFIC_SOURCES = ['GENUINE', 'INTERNAL_PREVIEW', 'AUTOMATED_TEST'] as const
export type Traffic = (typeof TRAFFIC_SOURCES)[number]
export type ContactType = 'PHONE' | 'WEBSITE' | 'SOCIAL' | 'ADDRESS'

/** A context the prototype issued (ADU-ATTR-01 p.4 fields). The id is opaque; the record lives only in the session store, never in a public URL. */
export interface IssuedContext extends ReferralSeam { referral_context_id: string; issued_at: string; expires_at: string }
/** A presented context: what the Buyer app hands back at a later step (it may be stale, unrelated or forged). */
export type PresentedContext = ReferralSeam & Partial<Pick<IssuedContext, 'referral_context_id' | 'issued_at' | 'expires_at'>>

export interface AttrEvent {
  /** The stable client event id (view id / action id / visit id): a retry with the same id is a DUPLICATE, never a second count. */
  event_id: string; kind: AttrKind; occurred_at: string; traffic: Traffic
  creator_id: string; promotion_id: string | null; revision_no: number | null; market: string
  /** The registered Seller credited, only for events of a REGISTERED revision; always null for external business Promotions and profile visits. */
  seller_id: string | null
  target: { type: 'PRODUCT' | 'SCENE' | 'SELLER'; id: string } | null
  /** Which external contact was tapped; never its value. */
  contact_type: ContactType | null
  referral_context_id: string | null; source_surface: SourceSurface
}
export interface AttrRejection { id: string; step: string; code: string; at: string }
export interface AttrState { contexts: IssuedContext[]; events: AttrEvent[]; rejections: AttrRejection[] }
export const emptyAttribution = (): AttrState => ({ contexts: [], events: [], rejections: [] })

/** Market-local ISO (+03:00) `minutes` after `iso`. */
export const addMinutes = (iso: string, minutes: number) => new Date(Date.parse(iso) + minutes * 60000 + 3 * 3600000).toISOString().slice(0, 19) + '+03:00'

const SEAM_FIELDS = ['creator_id', 'promotion_id', 'revision_no', 'market', 'target_kind', 'registered_seller_id', 'source_surface'] as const
const asContext = (c: IssuedContext) => ({ ...c, expected: '' })

/**
 * Issue a context when a Buyer explicitly opens a Promotion. Refused (null) unless the seam names exactly the current public revision of that Promotion,
 * its Creator, Market and registered Seller: a client cannot mint credit for an arbitrary Creator id (ADU-ATTR-01 p.4). Re-issuing the same id is idempotent.
 */
export function issueContext(s: AttrState, cs: AdmissionState, w: World, seam: ReferralSeam, id: string, nowIso: string): { state: AttrState; context: IssuedContext | null; code: string } {
  const known = s.contexts.find(c => c.referral_context_id === id)
  if (known) return { state: s, context: known, code: 'DUPLICATE' }
  const context: IssuedContext = { ...pick(seam), referral_context_id: id, issued_at: nowIso, expires_at: addMinutes(nowIso, REFERRAL_CONTEXT_MINUTES) }
  const promo = cs.promotions.find(p => p.promotion_id === seam.promotion_id)
  const code = checkReferralContext(asContext(context), promo, promo && currentRevision(cs, promo), promo && statusOf(cs, w, promo), nowIso)
  return code === 'VALID' ? { state: { ...s, contexts: [...s.contexts, context] }, context, code } : { state: s, context: null, code }
}
const pick = (seam: ReferralSeam): ReferralSeam => Object.fromEntries(SEAM_FIELDS.map(k => [k, seam[k]])) as unknown as ReferralSeam

/**
 * Validate a presented context: it must be one this session issued, unaltered (any changed field = FORGED_CONTEXT), and still pass
 * `checkReferralContext` NOW (same Creator, exact current revision, Market, Seller, not expired, Promotion still public).
 */
export function verifyContext(s: AttrState, cs: AdmissionState, w: World, presented: PresentedContext | null, nowIso: string): { code: string; ctx?: IssuedContext; rev?: PromotionRevision } {
  if (!presented) return { code: 'NO_CONTEXT' }
  const issued = presented.referral_context_id ? s.contexts.find(c => c.referral_context_id === presented.referral_context_id) : undefined
  if (!issued || [...SEAM_FIELDS, 'issued_at', 'expires_at'].some(k => issued[k as keyof IssuedContext] !== presented[k as keyof PresentedContext])) return { code: 'FORGED_CONTEXT' }
  const promo = cs.promotions.find(p => p.promotion_id === issued.promotion_id)
  const rev = promo && currentRevision(cs, promo)
  const code = checkReferralContext(asContext(issued), promo, rev, promo && statusOf(cs, w, promo), nowIso)
  return code === 'VALID' ? { code, ctx: issued, rev } : { code }
}

/** One explicit step the Buyer app reports. `id` is the stable view / action / visit id. */
export type AttrInput =
  | { kind: 'PROFILE_VISIT'; id: string; creator_id: string }
  | { kind: 'PROMOTION_VIEW'; id: string; promotion_id: string; context: PresentedContext | null }
  | { kind: 'PLACEMENT_IMPRESSION'; id: string; promotion_id: string; scene_id: string; configured: boolean }
  | { kind: 'DESTINATION'; id: string; promotion_id: string; target: { type: 'PRODUCT' | 'SCENE'; id: string }; context: PresentedContext | null }
  | { kind: 'SELLER_ARRIVAL'; id: string; seller_id: string; context: PresentedContext | null }
  | { kind: 'EXTERNAL'; id: string; promotion_id: string; action: ContactType; context: PresentedContext | null }
/** Who is looking: the viewer's Account (never stored) and whether the session is automated (the browser harness). */
export interface Observer { viewer?: string; automated: boolean }
type Body = Omit<AttrEvent, 'event_id' | 'occurred_at' | 'traffic'>

function evaluate(s: AttrState, cs: AdmissionState, w: World, input: AttrInput, nowIso: string): { code: string } | { body: Body } {
  const base = { target: null, contact_type: null, referral_context_id: null }
  if (input.kind === 'PROFILE_VISIT') {
    const c = cs.creators.find(x => x.creator_id === input.creator_id)
    if (!isPublicCreator(c)) return { code: 'NOT_PUBLIC' }
    return { body: { ...base, kind: 'PROFILE_VISIT', creator_id: c.creator_id, promotion_id: null, revision_no: null, market: c.market, seller_id: null, source_surface: 'CREATOR_PROFILE' } }
  }
  if (input.kind === 'PROMOTION_VIEW' || input.kind === 'PLACEMENT_IMPRESSION') {
    if (input.kind === 'PLACEMENT_IMPRESSION' && !input.configured) return { code: 'NOT_CONFIGURED' } // only where a placement is configured (the For You experiment)
    const x = publicPromotion(cs, w, input.promotion_id)
    if (!x) return { code: 'NOT_PUBLIC' }
    const common = { creator_id: x.creator.creator_id, promotion_id: x.promotion.promotion_id, revision_no: x.revision.revision_no, market: x.promotion.market, seller_id: x.revision.registered?.seller_id ?? null }
    if (input.kind === 'PLACEMENT_IMPRESSION') {
      if (!x.revision.registered?.targets.some(t => t.type === 'SCENE' && t.id === input.scene_id)) return { code: 'UNRELATED_TARGET' }
      return { body: { ...base, ...common, kind: 'PLACEMENT_IMPRESSION', target: { type: 'SCENE', id: input.scene_id }, source_surface: 'FYP' } }
    }
    // A detail view counts for the Creator with or without a context; the context id is kept only when it is valid for THIS Promotion.
    const v = input.context ? verifyContext(s, cs, w, input.context, nowIso) : null
    const ctx = v?.ctx?.promotion_id === x.promotion.promotion_id ? v.ctx : undefined
    return { body: { ...base, ...common, kind: 'PROMOTION_VIEW', referral_context_id: ctx?.referral_context_id ?? null, source_surface: ctx?.source_surface ?? 'PROMOTION_DETAIL' } }
  }
  const v = verifyContext(s, cs, w, input.context, nowIso)
  if (!v.ctx || !v.rev) return { code: v.code }
  const ctx = v.ctx, rev = v.rev
  if (input.kind !== 'SELLER_ARRIVAL' && ctx.promotion_id !== input.promotion_id) return { code: 'UNRELATED_CONTEXT' }
  const common = { creator_id: ctx.creator_id, promotion_id: ctx.promotion_id, revision_no: ctx.revision_no, market: ctx.market, referral_context_id: ctx.referral_context_id, source_surface: ctx.source_surface }
  if (input.kind === 'DESTINATION') {
    if (!rev.registered?.targets.some(t => t.type === input.target.type && t.id === input.target.id)) return { code: 'UNRELATED_TARGET' }
    return { body: { ...base, ...common, kind: input.target.type === 'PRODUCT' ? 'PRODUCT_CLICK' : 'SCENE_CLICK', seller_id: rev.registered.seller_id, target: input.target } }
  }
  if (input.kind === 'SELLER_ARRIVAL') {
    // Validated arrival at the Seller the context's revision registers; any other Seller (or an external business context) earns nothing.
    if (rev.registered?.seller_id !== input.seller_id) return { code: 'UNRELATED_TARGET' }
    return { body: { ...base, ...common, kind: 'SELLER_ARRIVAL', seller_id: input.seller_id, target: { type: 'SELLER', id: input.seller_id } } }
  }
  // External contact: the Creator only, never registered Seller credit; the contact must exist on that revision; its value is never recorded.
  const ext = rev.external
  const has = !!ext && (input.action === 'PHONE' ? ext.phones.length > 0 : input.action === 'WEBSITE' ? !!ext.website : input.action === 'SOCIAL' ? ext.social_links.length > 0 : !!ext.address)
  if (rev.target_kind !== 'EXTERNAL_BUSINESS' || !has) return { code: 'UNRELATED_TARGET' }
  return { body: { ...base, ...common, kind: input.action === 'PHONE' ? 'PHONE_TAP' : 'EXTERNAL_OUTBOUND', seller_id: null, contact_type: input.action } }
}

/** AUTOMATED_TEST first, then INTERNAL_PREVIEW (the Creator looking at their own work, or an owner of the credited Seller), else GENUINE. */
export function trafficOf(cs: AdmissionState, w: World, body: Pick<AttrEvent, 'creator_id' | 'seller_id'>, o: Observer): Traffic {
  if (o.automated) return 'AUTOMATED_TEST'
  if (o.viewer && (cs.creators.find(c => c.creator_id === body.creator_id)?.account_id === o.viewer || (!!body.seller_id && w.ownerAccounts(body.seller_id).includes(o.viewer)))) return 'INTERNAL_PREVIEW'
  return 'GENUINE'
}

/** Validate, dedupe and record one step. 'ACCEPTED', 'DUPLICATE' (same id again: nothing changes) or the rejection code (kept once, for diagnostics). */
export function record(s: AttrState, cs: AdmissionState, w: World, input: AttrInput, nowIso: string, o: Observer): { state: AttrState; code: string } {
  if (s.events.some(e => e.event_id === input.id) || s.rejections.some(r => r.id === input.id)) return { state: s, code: 'DUPLICATE' }
  const out = evaluate(s, cs, w, input, nowIso)
  if ('code' in out) return { state: { ...s, rejections: [...s.rejections, { id: input.id, step: input.kind, code: out.code, at: nowIso }] }, code: out.code }
  const event: AttrEvent = { event_id: input.id, occurred_at: nowIso, traffic: trafficOf(cs, w, out.body, o), ...out.body }
  return { state: { ...s, events: [...s.events, event] }, code: 'ACCEPTED' }
}
