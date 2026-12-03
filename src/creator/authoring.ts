// PROM-001 / PROM-003 (Batch 29F, part 1): Creator Promotion authoring, publication and the lifecycle actions that keep the canonical state honest.
// Pure: no React, no storage, no wall clock, no image loading, no network. The store folds these actions; the editor only offers controls.
// Sources (v0.1 founder-review drafts, not approved contracts): ADU-PROM-01 p.3 (fields, images, original post, one business, targets, disclosure,
// window, pin), p.4 (Creator-initiated scoped consent; material changes need fresh confirmation), p.5 (external business contacts, once-a-month
// contact change, Operator safety correction), p.6 (lifecycle, immutable published revisions, Market-local time, permanent = expires_at null, no silent
// resurrection), p.7 (strict any-unavailable-target suppression, explicit revalidation), p.11-12 (owner commands with explicit failure reasons).
// Prototype assumptions: CPD-048..056 in CREATOR_POLICY_DECISION_REGISTER.
//
// Part 2 (PROM-002 Seller Partnerships, PROM-003 claiming): WITHDRAW_REQUEST (Creator), REQUEST_REVOCATION (Seller Owner, Seller context),
// RESOLVE_REVOCATION (Founder Operator; REVOKED -> the store's suppression latch makes the Promotion Private CONSENT_INVALID), REQUEST_CLAIM (an ACTIVE
// Seller's Owner names ONE external Promotion), ACKNOWLEDGE_CLAIM (the Creator picks that Seller's targets: a registered draft revision + a REQUESTED
// consent; DECIDE_CONSENT approval converts it atomically and retires the external revision), DISPUTE_CLAIM (the case waits for Operator review, 29I).
// Assumptions: CPD-059..067 in CREATOR_POLICY_DECISION_REGISTER.
import { isoAt, reached } from '../simulation/clock.ts'
import { creatorOf, type AdmissionResult, type AdmissionState } from './admission.ts'
import { SELLER_AUTHORITY_MESSAGE, addCalendarMonth, canDecideConsent, sellerAuthority, contactEditAllowed, consentCovers, consentEffective, creatorCan, externalProblems, promotionStatus, revisionHash, sameTargets, sourceUrlOk, targetProblems, type PromotionStatus, type World } from './rules.ts'
import { DISCLOSURES, PRIVATE_REASONS, type BusinessClaim, type Consent, type ConsentType, type Disclosure, type ExternalBusiness, type ModerationCase, type PrivateReason, type Promotion, type PromotionImage, type PromotionRevision, type Provider, type RegisteredTarget } from './types.ts'

export interface ExternalInput { business_name: string; phones: string[]; website: string | null; address: string | null; social_links: string[] }
/**
 * What the editor submits. A NEW image slot is a placeholder standing for a processed upload (the prototype has no upload, CPD-027): only alt text is authored.
 * `asset_id` names a photo the Promotion ALREADY has (a founder-supplied Creator photo, or an earlier slot): `revisionFrom` keeps that asset and its status
 * only when the id belongs to the same Promotion, so editing the copy never drops the pictures and a client cannot attach another record's photo.
 */
export interface DraftInput {
  title: string; description: string
  images: { alt: string; asset_id?: string }[]
  source: { provider: Provider; url: string }
  business: { kind: 'REGISTERED_SELLER'; seller_id: string; targets: RegisteredTarget[] } | ({ kind: 'EXTERNAL_BUSINESS' } & ExternalInput)
  disclosure: Disclosure
  /** Market-local ISO (+03:00, Africa/Addis_Ababa); expires_at null = permanent. */
  start_at: string; expires_at: string | null
}
export type AuthoringAction =
  | { type: 'CREATE_DRAFT'; account: string; draft: DraftInput }
  | { type: 'EDIT_DRAFT'; account: string; promotion_id: string; draft: DraftInput }
  /** Publish the draft revision: external -> SCHEDULED/ACTIVE now; registered -> a scoped Seller request (PENDING_SELLER), or at once when only copy changed under a covering consent. */
  | { type: 'PUBLISH'; account: string; promotion_id: string }
  /** The Seller's decision, Owner in Seller context only (CPD-008). Approval publishes the requested revision; the canonical state then decides whether it is public. */
  | { type: 'DECIDE_CONSENT'; member: string; context: 'SELLER' | 'CREATOR'; consent_id: string; decision: 'APPROVE' | 'DECLINE'; reason?: string }
  /** The dependency-invalidation job (ADU-PROM-01 p.12): latches Promotions that became ineligible, so they never return without explicit revalidation. */
  | { type: 'SUPPRESS'; promotions: { promotion_id: string; reasons: PrivateReason[] }[] }
  /** The audited Founder Operator safety correction of external contact data, outside the monthly limit (PROM-D03 proposed; Operator UI is 29I). */
  | { type: 'CORRECT_CONTACT'; operator: string; promotion_id: string; external: ExternalInput; reason: string }
  /** The Creator withdraws its own open Seller request (ADU-PROM-01 p.4 WITHDRAWN); the draft stays. */
  | { type: 'WITHDRAW_REQUEST'; account: string; promotion_id: string }
  /** The Seller's Owner, in Seller context, asks to revoke an approved consent with a documented reason; it stays effective until resolved (CPD-010). */
  | { type: 'REQUEST_REVOCATION'; member: string; context: 'SELLER' | 'CREATOR'; consent_id: string; reason: string }
  /** A Founder Operator resolves the revocation request through the dispute/revocation route (ADU-PROM-01 p.4; CPD-060). */
  | { type: 'RESOLVE_REVOCATION'; operator: string; consent_id: string; decision: 'REVOKE' | 'KEEP'; reason: string }
  /** An ACTIVE registered Seller's Owner claims exactly one external business Promotion as its own business (ADU-PROM-01 p.5). */
  | { type: 'REQUEST_CLAIM'; member: string; context: 'SELLER' | 'CREATOR'; promotion_id: string }
  /** The Creator acknowledges the claim and picks the claimant Seller's registered targets; the Seller then confirms (DECIDE_CONSENT). */
  | { type: 'ACKNOWLEDGE_CLAIM'; account: string; promotion_id: string; claim_id: string; targets: RegisteredTarget[]; disclosure: Disclosure }
  /** The Creator does not recognise the claimant as the promoted business: the claim is DISPUTED and its case waits for Operator review (29I). */
  | { type: 'DISPUTE_CLAIM'; account: string; promotion_id: string; claim_id: string; reason: string }
export const AUTHORING_ACTIONS: readonly string[] = ['CREATE_DRAFT', 'EDIT_DRAFT', 'PUBLISH', 'DECIDE_CONSENT', 'SUPPRESS', 'CORRECT_CONTACT', 'WITHDRAW_REQUEST', 'REQUEST_REVOCATION', 'RESOLVE_REVOCATION', 'REQUEST_CLAIM', 'ACKNOWLEDGE_CLAIM', 'DISPUTE_CLAIM']

/** CPD-050 (PROM-D01 OPEN): prototype bounds. No numerical cap on active Promotions (ADU-PROM-01 p.3). */
export const LIMITS = { title: 80, description: 300, alt: 200, images: 10, name: 80, address: 160, socials: 5 }
const LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?\+03:00$/
export interface Problem { code: string; message: string }
const MESSAGES: Record<string, string> = {
  NO_REGISTERED_BUSINESS: 'Choose a registered Seller.', UNKNOWN_SELLER: 'Choose a registered Seller.', WRONG_MARKET: 'That Seller is not in your Market.',
  NO_TARGETS: 'Tag at least one Product or Scene of the Seller.', DUPLICATE_TARGET: 'A Product or Scene is tagged twice.', UNKNOWN_TARGET: 'A tagged Product or Scene does not exist.',
  MIXED_SELLER: 'Every tagged Product and Scene must belong to the one chosen Seller.',
  NO_EXTERNAL_BUSINESS: 'Enter the external business.', FOREIGN_KEY: 'An external business cannot carry a registered Seller, Product or Scene reference.',
  NO_BUSINESS_NAME: 'Enter the business name.', TOO_MANY_PHONES: 'Up to two public business mobile numbers.', BAD_PHONE: 'Enter mobile numbers in international form, for example +251 911 000 000.',
  UNSAFE_URL: 'Links must be plain https:// web addresses (no other scheme, credentials or markup).', NO_CONTACT: 'Give at least one public business contact: phone, website, address or social link.',
}
const problem = (raw: string): Problem => { const code = raw.split(' ')[0]; return { code, message: MESSAGES[code] ?? raw } }

export const consentTypeFor = (d: Disclosure): ConsentType => (d === 'SELF_PROMOTION' ? 'SELF_PROMOTION' : d === 'INDEPENDENT' ? 'INDEPENDENT_RECOMMENDATION' : 'OFFICIAL_PARTNERSHIP')
const contactKey = (e: ExternalInput) => JSON.stringify([e.business_name.trim(), e.phones, e.website, e.address, e.social_links])
const nextNo = (s: AdmissionState, pid: string) => Math.max(0, ...s.revisions.filter(r => r.promotion_id === pid).map(r => r.revision_no)) + 1
export const currentRevision = (s: AdmissionState, p: Promotion) => s.revisions.find(r => r.promotion_id === p.promotion_id && r.revision_no === p.current_revision && r.status === 'PUBLISHED')
export const draftRevision = (s: AdmissionState, p: Promotion) => (p.draft_revision === null ? undefined : s.revisions.find(r => r.promotion_id === p.promotion_id && r.revision_no === p.draft_revision))
/** THE canonical state, owner-visible reasons and public flag of a Promotion now (rules.ts `promotionStatus`), with Creator state read from the store. */
export function statusOf(s: AdmissionState, w: World, p: Promotion): PromotionStatus {
  const creator = s.creators.find(c => c.creator_id === p.creator_id)!
  return promotionStatus(w, { promotion: p, creator, revisions: s.revisions.filter(r => r.promotion_id === p.promotion_id), consents: s.consents.filter(c => c.promotion_id === p.promotion_id) }, s.now)
}

/** The editor's starting point for a revision (draft, or the current published one for a new revision). */
export function draftOf(rev: PromotionRevision, p: Promotion): DraftInput {
  const e = rev.external
  return {
    title: rev.title, description: rev.description, images: rev.images.map(i => ({ alt: i.alt, asset_id: i.asset_id })), source: { provider: rev.source.provider, url: rev.source.url },
    business: rev.registered ? { kind: 'REGISTERED_SELLER', seller_id: rev.registered.seller_id, targets: rev.registered.targets.map(t => ({ ...t })) } : { kind: 'EXTERNAL_BUSINESS', business_name: e?.business_name ?? '', phones: [...(e?.phones ?? [])], website: e?.website ?? null, address: e?.address ?? null, social_links: [...(e?.social_links ?? [])] },
    disclosure: rev.disclosure, start_at: rev.window?.start_at ?? p.start_at, expires_at: rev.window ? rev.window.expires_at : p.expires_at,
  }
}

/**
 * Why a draft cannot be saved (`publish` false: only the structural invariants that never hold, such as mixed Sellers or registered keys in an external
 * reference) or published (`publish` true: complete, current-eligible and truthful). Empty = fine. Reads current effective facts through `w`, never copies.
 */
export function draftProblems(w: World, s: AdmissionState, account: string, d: DraftInput, publish: boolean): Problem[] {
  const out: Problem[] = [], add = (code: string, message: string) => out.push({ code, message })
  const creator = creatorOf(s, account)
  if (d.title.length > LIMITS.title) add('TITLE_TOO_LONG', `Title up to ${LIMITS.title} characters.`)
  if (d.description.length > LIMITS.description) add('DESCRIPTION_TOO_LONG', `Short description up to ${LIMITS.description} characters.`)
  if (d.images.length > LIMITS.images) add('TOO_MANY_IMAGES', `Up to ${LIMITS.images} photos.`)
  if (d.images.some(i => i.alt.length > LIMITS.alt)) add('ALT_TOO_LONG', `Each photo description up to ${LIMITS.alt} characters.`)
  if (publish && !DISCLOSURES.includes(d.disclosure)) add('BAD_DISCLOSURE', 'Choose the disclosure that is true for this Promotion.')
  const b = d.business
  if (b?.kind === 'REGISTERED_SELLER') {
    for (const raw of targetProblems(w, { registered: { seller_id: b.seller_id, targets: b.targets } }, creator?.market ?? '')) if (publish || !raw.startsWith('NO_TARGETS')) out.push(problem(raw))
  } else if (b?.kind === 'EXTERNAL_BUSINESS') {
    const { kind: _kind, ...ext } = b
    // Every key beyond the contact fields (a seller_id, targets, ...) is a registered foreign key and is refused, as are registered ids inside the text.
    for (const raw of externalProblems({ ...ext, contact_created_at: '', last_contact_edit_at: null } as ExternalBusiness)) if (publish || !(raw === 'NO_BUSINESS_NAME' || raw === 'NO_CONTACT')) out.push(problem(raw))
    if ((b.business_name ?? '').length > LIMITS.name) add('NAME_TOO_LONG', `Business name up to ${LIMITS.name} characters.`)
    if ((b.address ?? '').length > LIMITS.address) add('ADDRESS_TOO_LONG', `Address up to ${LIMITS.address} characters.`)
    if ((b.social_links ?? []).length > LIMITS.socials) add('TOO_MANY_SOCIAL_LINKS', `Up to ${LIMITS.socials} social links.`)
    // ADU-PROM-01 p.3, p.7: no unregistered fallback for a known registered Seller (and no switch to external to bypass its eligibility).
    if (b.business_name && w.sellerNamed?.(b.business_name)) add('KNOWN_REGISTERED_SELLER', `"${b.business_name.trim()}" is a registered Adulis Seller: promote it as a registered Seller.`)
  } else add('NO_BUSINESS', 'Choose a registered Seller or an external business.')
  if (!LOCAL.test(d.start_at)) add('START_INVALID', 'Choose a start date and time.')
  if (d.expires_at !== null && !LOCAL.test(d.expires_at)) add('EXPIRY_INVALID', 'Choose an end date and time, or make it permanent.')
  else if (d.expires_at !== null && LOCAL.test(d.start_at) && Date.parse(d.expires_at) <= Date.parse(d.start_at)) add('EXPIRY_BEFORE_START', 'The end must be later than the start.')
  if (!publish) return out
  if (!d.title.trim()) add('TITLE_REQUIRED', 'Enter a title.')
  if (!d.description.trim()) add('DESCRIPTION_REQUIRED', 'Enter a short description.')
  if (!d.images.length) add('NO_IMAGES', 'Add at least one photo.')
  else if (d.images.some(i => !i.alt.trim())) add('ALT_REQUIRED', 'Describe every photo for people who cannot see it.')
  if (!sourceUrlOk(d.source.provider, d.source.url.trim())) add('SOURCE_URL_INVALID', `Link the original, already published ${d.source.provider === 'TIKTOK' ? 'TikTok' : 'Instagram'} post: an https:// address on ${d.source.provider === 'TIKTOK' ? 'tiktok.com' : 'instagram.com'}.`)
  if (d.expires_at !== null && LOCAL.test(d.expires_at) && reached(d.expires_at, s.now)) add('ALREADY_EXPIRED', 'The end date has already passed.')
  if (b?.kind === 'REGISTERED_SELLER' && w.seller(b.seller_id)) {
    if (w.seller(b.seller_id)!.lifecycle !== 'ACTIVE') add('SELLER_INELIGIBLE', 'That Seller is not active on Adulis.')
    for (const t of b.targets) {
      const ok = t.type === 'PRODUCT' ? w.product(t.id)?.available : w.scene(t.id)?.public
      if (ok === false) add('TARGET_NOT_ELIGIBLE', t.type === 'PRODUCT' ? 'A tagged Product is out of stock or unpublished: remove it or wait until the Seller restocks.' : 'A tagged Scene is Private: remove it.')
    }
    // CPD-015: self-promotion is derived from verified ownership for a registered Seller, never chosen freely.
    const owns = !!creator && w.ownerAccounts(b.seller_id).includes(creator.account_id)
    if (owns && d.disclosure !== 'SELF_PROMOTION') add('SELF_PROMOTION_REQUIRED', 'You own this Seller: the disclosure must be Self-promotion.')
    if (!owns && d.disclosure === 'SELF_PROMOTION') add('SELF_PROMOTION_NOT_OWNER', 'Self-promotion is only for a Seller your Account owns.')
  }
  return out
}

/**
 * A revision built from a draft. New images are ordered placeholder slots CRA-<promotion>-<revision>-<n>, READY in the simulated pipeline (CPD-027); an image
 * naming an asset the same Promotion already has (`known`) keeps that asset id and its recorded status (a founder photo stays a founder photo).
 */
export function revisionFrom(pid: string, no: number, d: DraftInput, at: string, known: readonly PromotionImage[] = []): PromotionRevision {
  const b = d.business, url = d.source.url.trim()
  const ext = b.kind === 'EXTERNAL_BUSINESS' ? (({ kind: _k, ...rest }) => rest)(b) : null
  const body = {
    promotion_id: pid, revision_no: no, title: d.title.trim(), description: d.description.trim(),
    source: { provider: d.source.provider, url, post_ref: url.split(/[/?#]/).filter(Boolean).at(-1) ?? '', availability: 'AVAILABLE' as const },
    target_kind: b.kind, registered: b.kind === 'REGISTERED_SELLER' ? { seller_id: b.seller_id, targets: b.targets.map(t => ({ type: t.type, id: t.id })) } : null,
    external: ext && { ...ext, business_name: ext.business_name.trim(), contact_created_at: at, last_contact_edit_at: null },
    images: d.images.map((im, i) => { const k = im.asset_id ? known.find(x => x.asset_id === im.asset_id) : undefined; return { asset_id: k ? k.asset_id : `CRA-${pid}-${no}-${i + 1}`, ordinal: i + 1, alt: im.alt.trim(), status: k ? k.status : ('READY' as const) } }),
    disclosure: d.disclosure, authored_at: at, window: { start_at: d.start_at, expires_at: d.expires_at },
  }
  return { ...body, status: 'DRAFT', content_hash: revisionHash(body) }
}

/**
 * Publish a revision now: it becomes the immutable current revision (contact provenance fixed, hash recomputed), the previous one is SUPERSEDED (kept as
 * evidence), the Promotion takes the revision's window and leaves any withdrawal or latched Private state. The canonical state decides SCHEDULED/ACTIVE/PRIVATE.
 */
export function publishNow(s: AdmissionState, promo: Promotion, draft: PromotionRevision, at: string, consents = s.consents): Partial<AdmissionState> {
  const cur = currentRevision(s, promo), prev = cur?.external
  const win = draft.window ?? { start_at: promo.start_at, expires_at: promo.expires_at }
  // ADU-PROM-01 p.5: initial creation is not an edit; afterwards a changed contact bundle records the edit time (the monthly limit reads it).
  const external = draft.external && { ...draft.external, contact_created_at: prev?.contact_created_at ?? at, last_contact_edit_at: prev ? (contactKey(prev) !== contactKey(draft.external) ? at : prev.last_contact_edit_at) : null }
  const published: PromotionRevision = { ...draft, external, status: 'PUBLISHED', content_hash: revisionHash({ ...draft, external }) }
  return {
    revisions: [...s.revisions.filter(r => r !== draft).map(r => (r === cur ? { ...r, status: 'SUPERSEDED' as const } : r)), published],
    promotions: s.promotions.map(p => (p === promo ? { ...p, current_revision: draft.revision_no, draft_revision: null, start_at: win.start_at, expires_at: win.expires_at, permanent: win.expires_at === null, state: reached(win.start_at, s.now + 1) ? 'ACTIVE' as const : 'SCHEDULED' as const, private_reason: null, withdrawn_at: null, state_changed_at: at } : p)),
    consents,
  }
}

const consentId = (s: AdmissionState, pid: string, no: number) => { const id = `CON-${pid}-${no}`; return s.consents.some(c => c.consent_id === id) ? `${id}-${s.now + 1}` : id }
/** The effective consent covering the current published revision, if any. */
export const coveringConsent = (s: AdmissionState, p: Promotion) => { const cur = currentRevision(s, p); return cur && s.consents.find(c => c.promotion_id === p.promotion_id && consentEffective(c) && consentCovers(c, p, cur)) }
/** CPD-048: a copy-only revision keeps the Seller's decision on the unchanged scope: the old record is SUPERSEDED and a new one, naming it, covers the new revision. */
export function carryConsent(s: AdmissionState, from: Consent, toRevision: number, at: string): Consent[] {
  const carried: Consent = { ...from, consent_id: consentId(s, from.promotion_id, toRevision), revision_no: toRevision, carried_from: from.consent_id, version: from.version + 1, reason: `Scope unchanged (copy-only revision ${toRevision}, ${at}); the Seller decision on ${from.consent_id} still applies (CPD-048)` }
  return [...s.consents.map(c => (c === from ? { ...c, status: 'SUPERSEDED' as const } : c)), carried]
}
/** 29E's REPUBLISH fixed (CPD-046 superseded by CPD-051): revalidation publishes a NEW revision with the same content; a registered one carries its consent. */
export function republish(s: AdmissionState, promo: Promotion, at: string): Partial<AdmissionState> {
  const cur = currentRevision(s, promo)!
  const no = nextNo(s, promo.promotion_id)
  const rev = revisionFrom(promo.promotion_id, no, draftOf(cur, promo), at, cur.images) // publishNow restores the contact provenance from the current revision
  const from = coveringConsent(s, promo)
  return publishNow(s, promo, rev, at, from ? carryConsent(s, from, no, at) : s.consents)
}

/**
 * Whether publishing this registered draft needs a (new) Seller decision. CPD-011 / CPD-048: the Seller, targets, window and disclosure are the agreed
 * scope; a change there, a first publication or no covering consent needs one. Copy-only changes (title, description, photos, original post) keep it.
 */
export function needsSellerDecision(s: AdmissionState, promo: Promotion | undefined, d: DraftInput): boolean {
  const cur = promo && currentRevision(s, promo), b = d.business
  if (!promo || !cur?.registered || b.kind !== 'REGISTERED_SELLER' || !coveringConsent(s, promo)) return true
  return cur.registered.seller_id !== b.seller_id || !sameTargets(cur.registered.targets, b.targets) || d.start_at !== promo.start_at || d.expires_at !== promo.expires_at || cur.disclosure !== d.disclosure
}

/** Promotions the canonical state now holds Private while their record still says SCHEDULED/ACTIVE: what the invalidation job latches (SUPPRESS). */
export const suppressions = (s: AdmissionState, w: World) =>
  s.promotions.filter(p => (p.state === 'ACTIVE' || p.state === 'SCHEDULED') && p.current_revision !== null && !p.withdrawn_at)
    .map(p => ({ promotion_id: p.promotion_id, st: statusOf(s, w, p) })).filter(x => x.st.state === 'PRIVATE').map(x => ({ promotion_id: x.promotion_id, reasons: x.st.reasons }))

/** The open claim of a Promotion that its Creator acknowledged (optionally for one Seller): the ONLY path from external to registered (CPD-052, CPD-064). */
export const acknowledgedClaim = (s: AdmissionState, pid: string, sellerId?: string) =>
  s.claims.find(c => c.promotion_id === pid && c.status === 'REQUESTED' && c.creator_acknowledged && (sellerId === undefined || c.claimant_seller_id === sellerId))
/** An open (undecided) claim of a Promotion: one at a time, so two Sellers never race for one reference. */
export const openClaim = (s: AdmissionState, pid: string) => s.claims.find(c => c.promotion_id === pid && (c.status === 'REQUESTED' || c.status === 'DISPUTED'))
const caseId = (s: AdmissionState) => `MC-${String(s.cases.length + 1).padStart(2, '0')}`
/** A scoped Seller request for a registered draft revision: Creator, Seller, Promotion, revision, exact targets and the agreed dates (CPD-011). */
function sellerRequest(s: AdmissionState, creatorId: string, draft: PromotionRevision, input: DraftInput, at: string): Consent {
  const reg = draft.registered!
  return {
    consent_id: consentId(s, draft.promotion_id, draft.revision_no), creator_id: creatorId, seller_id: reg.seller_id, promotion_id: draft.promotion_id, revision_no: draft.revision_no,
    targets: reg.targets.map(t => ({ ...t })), type: consentTypeFor(draft.disclosure), status: 'REQUESTED', requested_at: at, requester_context: 'CREATOR',
    decided_at: null, decision_actor: null, decision_context: null, agreed_from: input.start_at, agreed_until: input.expires_at, reason: null, version: 1,
  }
}
const withdrawOpen = (cs: Consent[], pid: string, at: string, reason: string) => cs.map(c => (c.promotion_id === pid && c.status === 'REQUESTED' ? { ...c, status: 'WITHDRAWN' as const, decided_at: at, reason, version: c.version + 1 } : c))

export function applyAuthoring(s: AdmissionState, a: AuthoringAction, w: World): AdmissionResult {
  const no = (code: string, message: string): AdmissionResult => ({ ok: false, code, message, state: s })
  const yes = (message: string, next: Partial<AdmissionState>): AdmissionResult => ({ ok: true, code: 'OK', message, state: { ...s, ...next, now: s.now + 1 } })
  const at = isoAt(s.now + 1)
  const first = (ps: Problem[]) => no(ps[0].code, ps.map(p => p.message).filter((m, i, all) => all.indexOf(m) === i).join(' '))

  if (a.type === 'SUPPRESS') {
    let changed = false
    const promotions = s.promotions.map(p => {
      const x = a.promotions.find(v => v.promotion_id === p.promotion_id && v.reasons.length > 0 && v.reasons.every(r => PRIVATE_REASONS.includes(r)))
      if (!x || p.current_revision === null || p.withdrawn_at || (p.state !== 'ACTIVE' && p.state !== 'SCHEDULED')) return p
      changed = true
      return { ...p, state: 'PRIVATE' as const, private_reason: x.reasons[0], state_changed_at: at }
    })
    return changed ? yes('Ineligible Promotions are Private until their Creator revalidates them.', { promotions }) : no('NO_CHANGE', 'Nothing to suppress.')
  }

  if (a.type === 'DECIDE_CONSENT') {
    const c = s.consents.find(x => x.consent_id === a.consent_id)
    if (!c) return no('UNKNOWN_CONSENT', 'Unknown partnership request.')
    // ADU-PROM-01 p.4: never decided through Creator context (even by a Creator who owns the Seller); Owner only, provisionally (CPD-008).
    if (a.context !== 'SELLER') return no('WRONG_CONTEXT', 'A partnership request is decided in Seller context by the Seller, never from Creator mode.')
    const who = sellerAuthority(w, a.member, a.context, c.seller_id)
    if (who === 'NOT_OWNER') return no('NOT_OWNER', 'Only this Seller\'s Owner can decide partnership requests in the prototype.')
    if (who) return no(who, SELLER_AUTHORITY_MESSAGE[who])
    if (c.status !== 'REQUESTED') return no('NOT_REQUESTED', `This request is already ${c.status.toLowerCase().replace(/_/g, ' ')}.`)
    const promo = s.promotions.find(p => p.promotion_id === c.promotion_id)!
    const draft = draftRevision(s, promo)
    if (!draft || draft.revision_no !== c.revision_no) return no('STALE_REQUEST', 'The Creator changed this Promotion after the request; there is nothing current to decide.')
    const decided: Consent = { ...c, status: a.decision === 'APPROVE' ? 'APPROVED' : 'DECLINED', decided_at: at, decision_actor: a.member, decision_context: 'SELLER', reason: a.reason?.trim() || null, version: c.version + 1 }
    const consents = s.consents.map(x => (x === c ? decided : x))
    if (a.decision === 'DECLINE') return yes('Declined. The Creator may revise and send a new request.', { consents })
    // PROM-003 claim conversion: the acknowledged claim's registered revision replaces the external one atomically (the external revision is SUPERSEDED and
    // kept as evidence, its contact presentation gone); the canonical state then keeps it Private if a target is not eligible (ADU-PROM-01 p.5).
    const claim = draft.registered ? acknowledgedClaim(s, promo.promotion_id, draft.registered.seller_id) : undefined
    if (claim && w.seller(claim.claimant_seller_id)?.lifecycle !== 'ACTIVE') return no('SELLER_NOT_VERIFIED', 'Only an active, verified Adulis Seller can complete a business claim.')
    const published = publishNow(s, promo, draft, at, consents)
    if (!claim) return yes(`Approved: revision ${c.revision_no} is published under this scope. It is public only while every eligibility check passes.`, published)
    return yes(`Claim ${claim.claim_id} completed: revision ${c.revision_no} now points at this Seller's Products and Scenes and the external business reference is retired.`, {
      ...published,
      claims: s.claims.map(x => (x === claim ? { ...x, status: 'APPROVED' as const, resolved_at: at } : x)),
      cases: s.cases.map(k => (k.case_id === claim.case_id ? { ...k, status: 'ACTIONED' as const, outcome: 'CLAIM_CONVERTED' as const, decided_at: at, note: `${k.note} Creator acknowledged; ${claim.claimant_seller_id} confirmed revision ${c.revision_no} (${a.member}); external revision retired.` } : k)),
    })
  }

  if (a.type === 'REQUEST_REVOCATION') {
    const c = s.consents.find(x => x.consent_id === a.consent_id)
    if (!c) return no('UNKNOWN_CONSENT', 'Unknown partnership.')
    if (a.context !== 'SELLER') return no('WRONG_CONTEXT', 'A partnership is revoked in Seller context by the Seller, never from Creator mode.')
    const who = sellerAuthority(w, a.member, a.context, c.seller_id)
    if (who === 'NOT_OWNER') return no('NOT_OWNER', 'Only this Seller\'s Owner can request a revocation in the prototype.')
    if (who) return no(who, SELLER_AUTHORITY_MESSAGE[who])
    if (c.status !== 'APPROVED') return no('NOT_APPROVED', `Only an approved partnership can be revoked; this one is ${c.status.toLowerCase().replace(/_/g, ' ')}.`)
    if (!a.reason.trim()) return no('REASON_REQUIRED', 'Document why the partnership should be revoked.')
    const kase: ModerationCase = { case_id: caseId(s), target_type: 'PROMOTION', target_id: c.promotion_id, reason: 'CONSENT_REVOCATION', reporter_kind: 'SELLER', status: 'OPEN', outcome: null, opened_at: at, decided_at: null, operator_id: null, note: `${c.seller_id} asks to revoke ${c.consent_id} (revision ${c.revision_no}): ${a.reason.trim()}` }
    return yes(`Revocation requested (${kase.case_id}). Adulis reviews it; until then the Promotion stays as it is (no silent edit).`, {
      consents: s.consents.map(x => (x === c ? { ...x, status: 'REVOCATION_REQUESTED' as const, reason: a.reason.trim(), version: x.version + 1 } : x)), cases: [...s.cases, kase],
    })
  }

  if (a.type === 'RESOLVE_REVOCATION') {
    const op = s.operators.find(o => o.operator_id === a.operator)
    if (!op) return no('UNKNOWN_OPERATOR', 'Only a Founder Operator can resolve a revocation.')
    const c = s.consents.find(x => x.consent_id === a.consent_id)
    if (!c) return no('UNKNOWN_CONSENT', 'Unknown partnership.')
    if (c.status !== 'REVOCATION_REQUESTED') return no('NOT_REVOCATION_REQUESTED', 'No revocation is waiting on this partnership.')
    if (!a.reason.trim()) return no('REASON_REQUIRED', 'Record the reason for the decision.')
    const revoke = a.decision === 'REVOKE'
    const kase = s.cases.find(k => k.reason === 'CONSENT_REVOCATION' && k.target_id === c.promotion_id && k.status === 'OPEN')
    // REVOKED makes the consent ineffective: the canonical state turns the Promotion Private (CONSENT_INVALID) at once and the latch records it; evidence stays.
    return yes(revoke ? `Revoked. The Promotion is no longer covered and leaves public view; the record and evidence are kept.` : 'Revocation declined: the partnership stays approved.', {
      consents: s.consents.map(x => (x === c ? { ...x, status: revoke ? 'REVOKED' as const : 'APPROVED' as const, decided_at: revoke ? at : x.decided_at, reason: `${revoke ? 'Revoked' : 'Revocation declined'} by ${op.operator_id}: ${a.reason.trim()}`, version: x.version + 1 } : x)),
      cases: s.cases.map(k => (k === kase ? { ...k, status: revoke ? 'ACTIONED' as const : 'DISMISSED' as const, outcome: revoke ? 'REVOKE_CONSENT' as const : 'NO_ACTION' as const, decided_at: at, operator_id: op.operator_id } : k)),
    })
  }

  if (a.type === 'REQUEST_CLAIM') {
    if (a.context !== 'SELLER') return no('WRONG_CONTEXT', 'A business claim is made in Seller context.')
    const m = w.member(a.member)
    if (!m || m.relationship_type !== 'OWNERSHIP') return no('NOT_OWNER', 'Only the Seller\'s Owner can claim a business reference in the prototype.')
    if (!canDecideConsent(m, a.context, m)) return no('MEMBERSHIP_INACTIVE', SELLER_AUTHORITY_MESSAGE.MEMBERSHIP_INACTIVE)
    const seller = w.seller(m.seller_id)
    // ADU-PROM-01 p.5: existing admission and ownership verification first; no registration bypass.
    if (seller?.lifecycle !== 'ACTIVE') return no('SELLER_NOT_VERIFIED', 'Only an active, verified Adulis Seller can claim a business reference. Finish Seller admission first.')
    const promo = s.promotions.find(p => p.promotion_id === a.promotion_id)
    const cur = promo && currentRevision(s, promo)
    if (!promo || !cur?.external) return no('NOT_EXTERNAL', 'Only a published external business Promotion can be claimed.')
    const st = statusOf(s, w, promo).state
    if (st === 'ARCHIVED' || st === 'RESTRICTED' || st === 'EXPIRED') return no('NOT_CLAIMABLE', `A ${st.toLowerCase()} Promotion cannot be claimed.`)
    if (promo.market !== seller.market) return no('WRONG_MARKET', 'That Promotion is in another Market.')
    if (openClaim(s, promo.promotion_id)) return no('CLAIM_OPEN', 'This Promotion already has an open claim.')
    let n = s.claims.length + 1
    while (s.claims.some(c => c.claim_id === `XBC-${String(n).padStart(2, '0')}`)) n++
    const kase: ModerationCase = { case_id: caseId(s), target_type: 'EXTERNAL_BUSINESS_CLAIM', target_id: promo.promotion_id, reason: 'BUSINESS_CLAIM', reporter_kind: 'BUSINESS', status: 'OPEN', outcome: null, opened_at: at, decided_at: null, operator_id: null, note: `${m.seller_id} claims ${promo.promotion_id} ("${cur.external.business_name}") as its business; explicit claim of this one reference only.` }
    const claim: BusinessClaim = { claim_id: `XBC-${String(n).padStart(2, '0')}`, promotion_id: promo.promotion_id, claimant_seller_id: m.seller_id, case_id: kase.case_id, status: 'REQUESTED', creator_acknowledged: false, resolved_at: null, requested_at: at, requested_by: m.member_id }
    return yes(`Claim ${claim.claim_id} sent. The Creator must acknowledge it and tag your Products or Scenes; you then confirm. Nothing changes publicly until then.`, { claims: [...s.claims, claim], cases: [...s.cases, kase] })
  }

  if (a.type === 'CORRECT_CONTACT') {
    const op = s.operators.find(o => o.operator_id === a.operator)
    if (!op) return no('UNKNOWN_OPERATOR', 'Only a Founder Operator can make a safety correction.')
    const promo = s.promotions.find(p => p.promotion_id === a.promotion_id)
    const cur = promo && currentRevision(s, promo)
    if (!promo || !cur?.external) return no('NOT_EXTERNAL', 'Only a published external business Promotion has contact data to correct.')
    // CRE-OPS-01: separation of duties, as every moderation decision (no Operator corrects a Promotion of an Account they hold).
    if (s.creators.find(c => c.creator_id === promo.creator_id)?.account_id === op.account_id) return no('SELF_DECISION', 'You hold the Creator\'s Account, so another Founder Operator must make this correction.')
    if (!a.reason.trim()) return no('REASON_REQUIRED', 'Record why the contact data is corrected.')
    const external: ExternalBusiness = { ...a.external, business_name: a.external.business_name.trim(), contact_created_at: cur.external.contact_created_at, last_contact_edit_at: cur.external.last_contact_edit_at }
    const ps = externalProblems(external)
    if (ps.length) return first(ps.map(problem))
    if (contactKey(external) === contactKey(cur.external)) return no('NO_CHANGE', 'The contact data is unchanged.')
    const nr = nextNo(s, promo.promotion_id)
    const body = { ...cur, revision_no: nr, external, images: cur.images, authored_at: at, window: { start_at: promo.start_at, expires_at: promo.expires_at } }
    const rev: PromotionRevision = { ...body, status: 'PUBLISHED', content_hash: revisionHash(body) }
    const kase: ModerationCase = { case_id: `MC-${String(s.cases.length + 1).padStart(2, '0')}`, target_type: 'PROMOTION', target_id: promo.promotion_id, reason: 'OTHER', reporter_kind: 'SYSTEM', status: 'ACTIONED', outcome: 'CONTACT_CORRECTED', opened_at: at, decided_at: at, operator_id: op.operator_id, note: `Safety correction of external contact data by ${op.operator_id}: ${a.reason.trim()}. Revision ${cur.revision_no} -> ${nr}; revision ${cur.revision_no} kept as evidence; the Creator's monthly allowance is unchanged.` }
    // CPD-053: the correction is published at once (dangerous data must not stay online); an open Creator draft is superseded, so it cannot re-publish the old data unseen.
    return yes(`Contact data corrected (revision ${nr}); audited as ${kase.case_id}.`, {
      revisions: [...s.revisions.map(r => (r === cur || (r.promotion_id === promo.promotion_id && r.revision_no === promo.draft_revision) ? { ...r, status: 'SUPERSEDED' as const } : r)), rev],
      promotions: s.promotions.map(p => (p === promo ? { ...p, current_revision: nr, draft_revision: null, state_changed_at: at } : p)),
      cases: [...s.cases, kase],
    })
  }

  // ---------- the Creator's own commands ----------
  const creator = creatorOf(s, a.account)
  if (!creator) return no('NOT_OWNER', 'Only a Creator can author Promotions.')
  const gate = creatorCan(a.account, creator, a.type === 'PUBLISH' || a.type === 'ACKNOWLEDGE_CLAIM' || a.type === 'DISPUTE_CLAIM' ? 'PUBLISH_PROMOTION' : 'CREATE_DRAFT_PROMOTION')
  if (!gate.allowed) return no(gate.code, gate.code === 'CREATOR_SUSPENDED' ? 'Your Creator profile is suspended: Promotions are read-only.' : gate.code === 'CREATOR_CLOSED' ? 'This Creator profile is closed.' : 'Only an approved Creator can publish Promotions.')

  if (a.type === 'CREATE_DRAFT') {
    const ps = draftProblems(w, s, a.account, a.draft, false)
    if (ps.length) return first(ps)
    let n = s.promotions.length + 1
    while (s.promotions.some(p => p.promotion_id === `PRM-${String(n).padStart(3, '0')}`)) n++
    const pid = `PRM-${String(n).padStart(3, '0')}`
    const promo: Promotion = {
      promotion_id: pid, creator_id: creator.creator_id, market: creator.market, public_slug: `p-${pid.toLowerCase()}`, state: 'DRAFT', private_reason: null, state_changed_at: at,
      current_revision: null, draft_revision: 1, start_at: a.draft.start_at, expires_at: a.draft.expires_at, permanent: a.draft.expires_at === null, pin_rank: null, withdrawn_at: null, archived_at: null, created_at: at,
    }
    return yes(`Draft ${pid} saved. Nothing is public until you publish.`, { promotions: [...s.promotions, promo], revisions: [...s.revisions, revisionFrom(pid, 1, a.draft, at)] })
  }

  const promo = s.promotions.find(p => p.promotion_id === a.promotion_id)
  if (!promo) return no('UNKNOWN_PROMOTION', 'Unknown Promotion.')
  if (promo.creator_id !== creator.creator_id) return no('NOT_OWNER', 'Only the Creator who owns this Promotion can change it.')
  const st = statusOf(s, w, promo)
  if (st.state === 'ARCHIVED') return no('NOT_EDITABLE', 'An archived Promotion cannot change.')
  if (st.state === 'RESTRICTED') return no('RESTRICTED', 'A Restricted Promotion is under Adulis moderation and cannot change.')
  const cur = currentRevision(s, promo)
  // CPD-052 / CPD-064: the business kind is fixed once published; the only switch is external -> registered for the Seller of an acknowledged claim.
  const kindLocked = (d: DraftInput | PromotionRevision) => {
    const kind = 'business' in d ? d.business.kind : d.target_kind
    const seller = 'business' in d ? (d.business.kind === 'REGISTERED_SELLER' ? d.business.seller_id : undefined) : d.registered?.seller_id
    return !!cur && cur.target_kind !== kind && !(kind === 'REGISTERED_SELLER' && seller && acknowledgedClaim(s, promo.promotion_id, seller))
  }

  if (a.type === 'WITHDRAW_REQUEST') {
    if (!s.consents.some(c => c.promotion_id === promo.promotion_id && c.status === 'REQUESTED')) return no('NO_REQUEST', 'No request is waiting for the Seller.')
    return yes(`Request withdrawn. Your draft is kept; ${cur ? `revision ${cur.revision_no} stays as it is` : 'nothing is public'}.`, { consents: withdrawOpen(s.consents, promo.promotion_id, at, 'The Creator withdrew the request') })
  }

  if (a.type === 'ACKNOWLEDGE_CLAIM' || a.type === 'DISPUTE_CLAIM') {
    const claim = s.claims.find(c => c.claim_id === a.claim_id && c.promotion_id === promo.promotion_id)
    if (!claim) return no('UNKNOWN_CLAIM', 'Unknown business claim.')
    if (claim.status !== 'REQUESTED' || claim.creator_acknowledged) return no('CLAIM_NOT_OPEN', `This claim is already ${claim.creator_acknowledged ? 'acknowledged' : claim.status.toLowerCase()}.`)
    if (a.type === 'DISPUTE_CLAIM') {
      if (!a.reason.trim()) return no('REASON_REQUIRED', 'Say why this is not the business you promoted.')
      return yes(`Claim ${claim.claim_id} disputed. Adulis reviews it; the Promotion stays as it is meanwhile.`, {
        claims: s.claims.map(c => (c === claim ? { ...c, status: 'DISPUTED' as const, dispute_reason: a.reason.trim() } : c)),
        cases: s.cases.map(k => (k.case_id === claim.case_id ? { ...k, note: `${k.note} Creator disputed: ${a.reason.trim()}` } : k)),
      })
    }
    // No registration bypass: the claimant must still be an ACTIVE (admitted, verified) Seller when the Creator acknowledges.
    if (w.seller(claim.claimant_seller_id)?.lifecycle !== 'ACTIVE') return no('SELLER_NOT_VERIFIED', 'The claiming business is not an active, verified Adulis Seller yet; it cannot be acknowledged.')
    if (!cur?.external) return no('NOT_EXTERNAL', 'Only a published external business Promotion can be converted.')
    const input: DraftInput = { ...draftOf(cur, promo), business: { kind: 'REGISTERED_SELLER', seller_id: claim.claimant_seller_id, targets: a.targets }, disclosure: a.disclosure }
    const ps = draftProblems(w, s, a.account, input, true)
    if (ps.length) return first(ps)
    const n = promo.draft_revision ?? nextNo(s, promo.promotion_id)
    const rev = revisionFrom(promo.promotion_id, n, input, at, cur.images)
    return yes(`Claim acknowledged: revision ${n} tags the Seller's Products or Scenes and waits for the Seller to confirm. The external reference stays as it is until then.`, {
      revisions: [...s.revisions.filter(r => !(r.promotion_id === promo.promotion_id && r.revision_no === n)), rev],
      promotions: s.promotions.map(p => (p === promo ? { ...p, draft_revision: n } : p)),
      consents: [...withdrawOpen(s.consents, promo.promotion_id, at, 'Replaced by the business claim conversion'), sellerRequest(s, creator.creator_id, rev, input, at)],
      claims: s.claims.map(c => (c === claim ? { ...c, creator_acknowledged: true } : c)),
    })
  }

  if (a.type === 'EDIT_DRAFT') {
    const ps = draftProblems(w, s, a.account, a.draft, false)
    if (ps.length) return first(ps)
    // CPD-052: the business kind is fixed once published (one business per Promotion; no switch to external to bypass eligibility; claiming is the only conversion, PROM-003).
    if (kindLocked(a.draft)) return no('BUSINESS_KIND_LOCKED', 'A published Promotion keeps its kind of business. Create a new Promotion for a different kind.')
    const n = promo.draft_revision ?? nextNo(s, promo.promotion_id)
    const rev = revisionFrom(promo.promotion_id, n, a.draft, at, s.revisions.filter(r => r.promotion_id === promo.promotion_id).flatMap(r => r.images))
    // Editing a draft that waits for a Seller withdraws that request: the Seller never decides content that has changed (ADU-PROM-01 p.4 "revise and resubmit").
    const consents = withdrawOpen(s.consents, promo.promotion_id, at, 'The Creator revised the draft before the Seller decided')
    const withdrew = consents.some((c, i) => c !== s.consents[i])
    return yes(`Draft revision ${n} saved${withdrew ? '; the open Seller request was withdrawn, publish again to send a new one' : ''}. ${cur ? `Revision ${cur.revision_no} stays public until you publish.` : 'Nothing is public until you publish.'}`, {
      revisions: [...s.revisions.filter(r => !(r.promotion_id === promo.promotion_id && r.revision_no === n)), rev],
      promotions: s.promotions.map(p => (p === promo ? { ...p, draft_revision: n, ...(cur ? {} : { start_at: a.draft.start_at, expires_at: a.draft.expires_at, permanent: a.draft.expires_at === null }) } : p)),
      consents,
    })
  }

  // PUBLISH
  const draft = draftRevision(s, promo)
  if (!draft) return no('NOTHING_TO_PUBLISH', st.state === 'PRIVATE' ? 'No unpublished changes. Use Revalidate and republish.' : 'No unpublished changes.')
  if (s.consents.some(c => c.promotion_id === promo.promotion_id && c.revision_no === draft.revision_no && c.status === 'REQUESTED')) return no('ALREADY_REQUESTED', `Revision ${draft.revision_no} is already waiting for the Seller.`)
  const input = draftOf(draft, promo)
  const ps = draftProblems(w, s, a.account, input, true)
  if (ps.length) return first(ps)
  if (kindLocked(draft)) return no('BUSINESS_KIND_LOCKED', 'A published Promotion keeps its kind of business.')
  if (draft.external) {
    // CPD-012 / CPD-054: one material contact change per calendar month from the last one, checked when it would become public; copy edits are free.
    const prev = cur?.external
    if (prev && contactKey(prev) !== contactKey(draft.external) && !contactEditAllowed(prev, at)) {
      const last = prev.last_contact_edit_at!
      return no('CONTACT_EDIT_COOLDOWN', `Business contact details last changed ${last.slice(0, 16).replace('T', ' ')} EAT; the next change is possible from ${addCalendarMonth(last).slice(0, 16).replace('T', ' ')} EAT (once per calendar month). Copy and photos can change any time.`)
    }
    return yes(reached(input.start_at, s.now + 1) ? `Published (revision ${draft.revision_no}). Buyers see "Seller doesn't have an account on Adulis." with it.` : `Scheduled (revision ${draft.revision_no}): it goes live at its start.`, publishNow(s, promo, draft, at))
  }
  if (!needsSellerDecision(s, promo, input)) return yes(`Published (revision ${draft.revision_no}): only copy or photos changed, so the Seller's approval still covers it.`, publishNow(s, promo, draft, at, carryConsent(s, coveringConsent(s, promo)!, draft.revision_no, at)))
  const request = sellerRequest(s, creator.creator_id, draft, input, at)
  return yes(cur ? `Revision ${draft.revision_no} sent to the Seller for approval; revision ${cur.revision_no} stays as it is meanwhile.` : 'Sent to the Seller for approval. It stays private until the Seller approves.', { consents: [...s.consents, request] })
}
