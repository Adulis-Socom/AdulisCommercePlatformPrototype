// PROM-001 / PROM-003 (Batch 29F, part 1): Creator Promotion authoring, publication and the lifecycle actions that keep the canonical state honest.
// Pure: no React, no storage, no wall clock, no image loading, no network. The store folds these actions; the editor only offers controls.
// Sources (v0.1 founder-review drafts, not approved contracts): ADU-PROM-01 p.3 (fields, images, original post, one business, targets, disclosure,
// window, pin), p.4 (Creator-initiated scoped consent; material changes need fresh confirmation), p.5 (external business contacts, once-a-month
// contact change, Operator safety correction), p.6 (lifecycle, immutable published revisions, Market-local time, permanent = expires_at null, no silent
// resurrection), p.7 (strict any-unavailable-target suppression, explicit revalidation), p.11-12 (owner commands with explicit failure reasons).
// Prototype assumptions: CPD-048..056 in CREATOR_POLICY_DECISION_REGISTER.
//
// Seams for PROM-002 (Seller Partnerships) and claiming: `DECIDE_CONSENT` is the Seller decision (Owner in Seller context only); add WITHDRAW_REQUEST,
// REQUEST_REVOCATION and RESOLVE_REVOCATION beside it, and claim conversion as a new action that swaps an EXTERNAL_BUSINESS revision for a REGISTERED one
// through `revisionFrom` + a REQUESTED consent (never `publishNow` without the Seller's decision).
import { isoAt, reached } from '../simulation/clock.ts'
import { creatorOf, type AdmissionResult, type AdmissionState } from './admission.ts'
import { addCalendarMonth, canDecideConsent, contactEditAllowed, consentCovers, consentEffective, creatorCan, externalProblems, promotionStatus, revisionHash, sameTargets, sourceUrlOk, targetProblems, type PromotionStatus, type World } from './rules.ts'
import { DISCLOSURES, PRIVATE_REASONS, type Consent, type ConsentType, type Disclosure, type ExternalBusiness, type ModerationCase, type PrivateReason, type Promotion, type PromotionRevision, type Provider, type RegisteredTarget } from './types.ts'

export interface ExternalInput { business_name: string; phones: string[]; website: string | null; address: string | null; social_links: string[] }
/** What the editor submits. Image slots are placeholders standing for processed uploads (no Creator photographs exist, CPD-027); only alt text is authored. */
export interface DraftInput {
  title: string; description: string
  images: { alt: string }[]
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
export const AUTHORING_ACTIONS: readonly string[] = ['CREATE_DRAFT', 'EDIT_DRAFT', 'PUBLISH', 'DECIDE_CONSENT', 'SUPPRESS', 'CORRECT_CONTACT']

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
    title: rev.title, description: rev.description, images: rev.images.map(i => ({ alt: i.alt })), source: { provider: rev.source.provider, url: rev.source.url },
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

/** A revision built from a draft (images as ordered placeholder slots CRA-<promotion>-<revision>-<n>, READY in the simulated pipeline, CPD-027). */
export function revisionFrom(pid: string, no: number, d: DraftInput, at: string): PromotionRevision {
  const b = d.business, url = d.source.url.trim()
  const ext = b.kind === 'EXTERNAL_BUSINESS' ? (({ kind: _k, ...rest }) => rest)(b) : null
  const body = {
    promotion_id: pid, revision_no: no, title: d.title.trim(), description: d.description.trim(),
    source: { provider: d.source.provider, url, post_ref: url.split(/[/?#]/).filter(Boolean).at(-1) ?? '', availability: 'AVAILABLE' as const },
    target_kind: b.kind, registered: b.kind === 'REGISTERED_SELLER' ? { seller_id: b.seller_id, targets: b.targets.map(t => ({ type: t.type, id: t.id })) } : null,
    external: ext && { ...ext, business_name: ext.business_name.trim(), contact_created_at: at, last_contact_edit_at: null },
    images: d.images.map((im, i) => ({ asset_id: `CRA-${pid}-${no}-${i + 1}`, ordinal: i + 1, alt: im.alt.trim(), status: 'READY' as const })),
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
  const rev = revisionFrom(promo.promotion_id, no, draftOf(cur, promo), at) // publishNow restores the contact provenance from the current revision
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
    if (!canDecideConsent(w.member(a.member), a.context, c)) return no('NOT_OWNER', 'Only this Seller\'s Owner can decide partnership requests in the prototype.')
    if (c.status !== 'REQUESTED') return no('NOT_REQUESTED', `This request is already ${c.status.toLowerCase().replace(/_/g, ' ')}.`)
    const promo = s.promotions.find(p => p.promotion_id === c.promotion_id)!
    const draft = draftRevision(s, promo)
    if (!draft || draft.revision_no !== c.revision_no) return no('STALE_REQUEST', 'The Creator changed this Promotion after the request; there is nothing current to decide.')
    const decided: Consent = { ...c, status: a.decision === 'APPROVE' ? 'APPROVED' : 'DECLINED', decided_at: at, decision_actor: a.member, decision_context: 'SELLER', reason: a.reason?.trim() || null, version: c.version + 1 }
    const consents = s.consents.map(x => (x === c ? decided : x))
    if (a.decision === 'DECLINE') return yes('Declined. The Creator may revise and send a new request.', { consents })
    return yes(`Approved: revision ${c.revision_no} is published under this scope. It is public only while every eligibility check passes.`, publishNow(s, promo, draft, at, consents))
  }

  if (a.type === 'CORRECT_CONTACT') {
    const op = s.operators.find(o => o.operator_id === a.operator)
    if (!op) return no('UNKNOWN_OPERATOR', 'Only a Founder Operator can make a safety correction.')
    const promo = s.promotions.find(p => p.promotion_id === a.promotion_id)
    const cur = promo && currentRevision(s, promo)
    if (!promo || !cur?.external) return no('NOT_EXTERNAL', 'Only a published external business Promotion has contact data to correct.')
    if (!a.reason.trim()) return no('REASON_REQUIRED', 'Record why the contact data is corrected.')
    const external: ExternalBusiness = { ...a.external, business_name: a.external.business_name.trim(), contact_created_at: cur.external.contact_created_at, last_contact_edit_at: cur.external.last_contact_edit_at }
    const ps = externalProblems(external)
    if (ps.length) return first(ps.map(problem))
    if (contactKey(external) === contactKey(cur.external)) return no('NO_CHANGE', 'The contact data is unchanged.')
    const nr = nextNo(s, promo.promotion_id)
    const body = { ...cur, revision_no: nr, external, images: cur.images.map(i => ({ ...i, asset_id: `CRA-${promo.promotion_id}-${nr}-${i.ordinal}` })), authored_at: at, window: { start_at: promo.start_at, expires_at: promo.expires_at } }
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
  const gate = creatorCan(a.account, creator, a.type === 'PUBLISH' ? 'PUBLISH_PROMOTION' : 'CREATE_DRAFT_PROMOTION')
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

  if (a.type === 'EDIT_DRAFT') {
    const ps = draftProblems(w, s, a.account, a.draft, false)
    if (ps.length) return first(ps)
    // CPD-052: the business kind is fixed once published (one business per Promotion; no switch to external to bypass eligibility; claiming is the only conversion, PROM-002).
    if (cur && cur.target_kind !== a.draft.business.kind) return no('BUSINESS_KIND_LOCKED', 'A published Promotion keeps its kind of business. Create a new Promotion for a different kind.')
    const n = promo.draft_revision ?? nextNo(s, promo.promotion_id)
    const rev = revisionFrom(promo.promotion_id, n, a.draft, at)
    // Editing a draft that waits for a Seller withdraws that request: the Seller never decides content that has changed (ADU-PROM-01 p.4 "revise and resubmit").
    const consents = s.consents.map(c => (c.promotion_id === promo.promotion_id && c.status === 'REQUESTED' ? { ...c, status: 'WITHDRAWN' as const, decided_at: at, reason: 'The Creator revised the draft before the Seller decided' } : c))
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
  if (cur && cur.target_kind !== draft.target_kind) return no('BUSINESS_KIND_LOCKED', 'A published Promotion keeps its kind of business.')
  if (draft.external) {
    // CPD-012 / CPD-054: one material contact change per calendar month from the last one, checked when it would become public; copy edits are free.
    const prev = cur?.external
    if (prev && contactKey(prev) !== contactKey(draft.external) && !contactEditAllowed(prev, at)) {
      const last = prev.last_contact_edit_at!
      return no('CONTACT_EDIT_COOLDOWN', `Business contact details last changed ${last.slice(0, 16).replace('T', ' ')} EAT; the next change is possible from ${addCalendarMonth(last).slice(0, 16).replace('T', ' ')} EAT (once per calendar month). Copy and photos can change any time.`)
    }
    return yes(reached(input.start_at, s.now + 1) ? `Published (revision ${draft.revision_no}). Buyers see "Seller doesn't have an account on Adulis." with it.` : `Scheduled (revision ${draft.revision_no}): it goes live at its start.`, publishNow(s, promo, draft, at))
  }
  const reg = draft.registered!
  if (!needsSellerDecision(s, promo, input)) return yes(`Published (revision ${draft.revision_no}): only copy or photos changed, so the Seller's approval still covers it.`, publishNow(s, promo, draft, at, carryConsent(s, coveringConsent(s, promo)!, draft.revision_no, at)))
  const request: Consent = {
    consent_id: consentId(s, promo.promotion_id, draft.revision_no), creator_id: creator.creator_id, seller_id: reg.seller_id, promotion_id: promo.promotion_id, revision_no: draft.revision_no,
    targets: reg.targets.map(t => ({ ...t })), type: consentTypeFor(draft.disclosure), status: 'REQUESTED', requested_at: at, requester_context: 'CREATOR',
    decided_at: null, decision_actor: null, decision_context: null, agreed_from: input.start_at, agreed_until: input.expires_at, reason: null, version: 1,
  }
  return yes(cur ? `Revision ${draft.revision_no} sent to the Seller for approval; revision ${cur.revision_no} stays as it is meanwhile.` : 'Sent to the Seller for approval. It stays private until the Seller approves.', { consents: [...s.consents, request] })
}
