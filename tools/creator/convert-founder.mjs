// PROTO-PRESENTATION-001: the founder Creator package -> the runtime Creator schema (src/creator/types.ts CreatorFixtures). PURE: no I/O, no clock, no randomness;
// the same inputs always give the same output. `tools/creator/build.mjs` reads the files and calls `convertFounder`; the shared validator
// (src/creator/validate.ts) then judges the result and nothing is repaired. Every derivation (a value the founder package does not state) is recorded in
// `DERIVATIONS` below and in the deliverable CREATOR_DATASET_RECONCILIATION.md. The founder JSON itself is never changed.
//
// Time (clock_policy: "rebase all timestamps by one common delta, never independently"): the package is anchored at 2026-12-02T09:00:00Z, the prototype's
// simulated clock "now" is SNAPSHOT (2026-11-27 10:00 EAT; every marketplace record and simulation is anchored there). ONE delta = SNAPSHOT - anchor
// (-5 days 2 hours) moves every timestamp, so every interval (start, expiry, consent window, review chronology) is preserved; date-only report days move by
// the whole days of the same delta (-5). Output timestamps are Market-local ISO (+03:00), the runtime convention.
import { revisionHash } from '../../src/creator/rules.ts'
import { SNAPSHOT } from '../../src/simulation/clock.ts'

export const DERIVATIONS = [
  'accounts: one per Creator (the founder account ids; AC-DS-19-TM01 is the existing Signal Room Owner Account, source operations.team_members) plus the two Founder Operator Accounts AC-OP-01/02 (the runtime refuses self-approval and an appeal needs the OTHER Operator)',
  'operators: OP-FO-01 / OP-FO-02 (founder package names one reviewer, DEMO_FOUNDER_OPERATOR, mapped to OP-FO-01)',
  'admission_policies: one version from the founder policy (creator-demo-v1, 25,000, ONE_VERIFIED_PROVIDER); effective_at = midnight of the earliest application submission day; the rest of the founder policy is kept verbatim in metadata.founder.policy',
  'creators: public_slug = handle without the @; created_at = application submitted_at; state_changed_at = approved_at / review time / the suspension case time; policy_version only for approved-like states',
  'social_links: canonical_url = https://sim-<provider>.example/<handle> (the founder public_url is null); verified_at = evidence_at when VERIFIED; last_checked_at = evidence_at; the subject keeps the founder lower-case SIM id',
  'applications: link_ids = all of the Creator links; follower_evidence = the link counts captured at the submission time (the package holds one count per link); decision.operator_id = OP-FO-01; decision.code = APPROVED / NEEDS_INFORMATION',
  'promotions: state = intended_state, except an intended ACTIVE whose images are not all READY becomes PRIVATE / MEDIA_UNAVAILABLE (no valid media = not public); state_changed_at = start (ACTIVE), the snapshot (media-gated PRIVATE), expiry (EXPIRED), the Promotion notification or moderation-case time, else the revision authored_at; archived_at = state_changed_at',
  'revisions: status PUBLISHED when the Promotion has a current revision, else DRAFT; source.url = <link canonical_url>/post/<post_ref> on the simulated .example host (founder source_url is null); alt text from the title and the Creator; content_hash = revisionHash',
  'external business: contact_created_at = revision authored_at; the founder .invalid website values are kept unchanged',
  'consents: type SELF_PROMOTION when the Creator owns the Seller, else OFFICIAL_PARTNERSHIP (official_partnership true) or INDEPENDENT_RECOMMENDATION; requested_at = revision authored_at; decided_at = requested_at + 1 day capped at the snapshot (a REVOKED consent: the CONSENT_REVOKED notification time); decision_actor = the Seller Owner member; NOT_REQUESTED consents have no record',
  'moderation_cases: CRE-CASE-01 OPEN + TEMPORARY_SUPPRESSION (reporter BUSINESS); CRE-CASE-02 ACTIONED + SUSPEND_CREATOR by OP-FO-01 at the report time (founder reason REVIEW_REQUIRED -> OTHER); CRE-CASE-03 is DERIVED: the resolved CONSENT_REVOCATION record the runtime requires for the REVOKED consent of CRE-02-PR06',
  'follows / likes / saves: the founder rows plus derived times (follow = approval + n days, like = start + 1 day, save = start + 1 day 1 hour); the save collection is the Buyer default Collection (DEFAULT_SAVED)',
  'analytics: the founder daily rows are carried as the canonical creator_daily / promotion_daily (report days rebased, revision_id -> revision_no; STAB-006) and also aggregated to the runtime weekly shape (7-day weeks ending the day before the snapshot), totals preserved; social_taps / address_taps = 0; qualified_placement_impressions = null; seller_referral_daily verified equal to the registered promotion_daily rows and not carried',
  'referral_contexts: seven deterministic illustrative contexts (one valid, six rejection cases) with hand-stated expectations; exports, handle_aliases, business_claims: empty (the founder package has none)',
  'notifications / scenarios: carried verbatim (times rebased) as optional fixture fields',
]
const DAY = 86400000
const pad2 = n => String(n).padStart(2, '0')
const sortBy = (rows, f) => [...rows].sort((a, b) => (f(a) < f(b) ? -1 : f(a) > f(b) ? 1 : 0))

export function convertFounder(src, { operations, media = new Map(), sourceSha256 = '' }) {
  const snapshotMs = Date.parse(SNAPSHOT), anchorMs = Date.parse(src.metadata.anchor_utc), delta = snapshotMs - anchorMs
  const dayDelta = Math.trunc(delta / DAY)
  const local = ms => new Date(ms + 3 * 3600000).toISOString().slice(0, 19) + '+03:00'
  const ts = iso => (iso === null || iso === undefined ? null : local(Date.parse(iso) + delta))
  const tsMs = iso => Date.parse(iso) + delta
  const day = d => new Date(Date.parse(`${d}T00:00:00Z`) + dayDelta * DAY).toISOString().slice(0, 10)
  const fail = m => { throw new Error(`convert-founder: ${m}`) }
  const by = (rows, key) => rows.reduce((m, r) => (m.has(r[key]) ? m.get(r[key]).push(r) : m.set(r[key], [r]), m), new Map())

  const creatorsSrc = src.creators, creatorById = new Map(creatorsSrc.map(c => [c.creator_id, c]))
  const revById = new Map(src.promotion_revisions.map(r => [r.revision_id, r]))
  const planById = new Map(src.asset_manifest.map(a => [a.asset_id, a]))
  const linksBy = by(src.social_identities, 'creator_id'), targetsBy = by(src.registered_targets, 'revision_id')
  const extBy = new Map(src.external_contacts.map(e => [e.revision_id, e]))
  const consentBy = new Map(src.consents.map(c => [c.revision_id, c]))
  const owners = new Map(operations.team_members.filter(m => m.relationship_type === 'OWNERSHIP').map(m => [m.seller_id, m]))
  const defaultCollection = new Map(operations.collections.filter(c => c.is_default).map(c => [c.buyer_id, c.collection_id]))
  const OP = 'OP-FO-01'

  // ---------- accounts, operators, policy ----------
  const accounts = [
    ...creatorsSrc.map(c => {
      const existing = operations.team_members.find(m => m.account_id === c.account_id)
      return existing
        ? { account_id: c.account_id, source: 'operations.team_members', label: `Existing Owner of ${existing.seller_id} (Signal Room) and the same ordinary Account of Creator ${c.creator_id}: no second login` }
        : { account_id: c.account_id, source: 'creator-fixture', label: `Fictional human ${c.creator_id.slice(-2)} (Creator only)` }
    }),
    { account_id: 'AC-OP-01', source: 'creator-fixture', label: 'Founder Operator CEO: own ordinary Account (used only to refuse self-approval)' },
    { account_id: 'AC-OP-02', source: 'creator-fixture', label: 'Founder Operator COO/CTO: own ordinary Account (used only to refuse self-approval)' },
  ]
  const operators = [
    { operator_id: 'OP-FO-01', principal: 'FOUNDER_OPERATOR', title: 'CEO (fictional reviewer; the founder package DEMO_FOUNDER_OPERATOR)', account_id: 'AC-OP-01' },
    { operator_id: 'OP-FO-02', principal: 'FOUNDER_OPERATOR', title: 'COO/CTO (fictional reviewer)', account_id: 'AC-OP-02' },
  ]
  const earliestSubmit = Math.min(...src.applications.filter(a => a.submitted_at).map(a => tsMs(a.submitted_at)))
  const providers = [...new Set(src.social_identities.map(l => l.provider))].sort()
  const admission_policies = [{
    policy_version: src.policy.version, market: 'Ethiopia', follower_threshold: src.policy.follower_threshold, qualifying_method: src.policy.qualifying_method, supported_providers: providers,
    effective_at: `${local(earliestSubmit).slice(0, 10)}T00:00:00+03:00`, status: 'ACTIVE',
    provenance: `FOUNDER PACKAGE v${src.metadata.version} policy ${src.policy.version}: ${src.policy.follower_threshold.toLocaleString('en-US')} followers on ONE verified provider identity (ADU-CRE-01 p.4 established threshold; CRE-D01 method OPEN, prototype policy). Provisional.`,
  }]

  // ---------- creators, links, applications ----------
  const host = p => `sim-${p.toLowerCase()}.example`
  const social_links = sortBy(src.social_identities, l => l.link_id).map(l => {
    const c = creatorById.get(l.creator_id) ?? fail(`link ${l.link_id}: unknown creator`)
    const evidence = ts(l.evidence_at)
    return {
      link_id: l.link_id, creator_id: l.creator_id, account_id: c.account_id, provider: l.provider, provider_subject_id: l.stable_subject_id, handle: l.handle,
      canonical_url: `https://${host(l.provider)}/${l.handle}`, status: l.status,
      follower_snapshot: { count: l.followers_snapshot, captured_at: evidence, source: 'SIMULATED_PROVIDER' }, verified_at: l.status === 'VERIFIED' ? evidence : null, last_checked_at: evidence, simulated: true,
    }
  })
  const linksOf = id => social_links.filter(l => l.creator_id === id)
  const caseBy = new Map(src.moderation_cases.map(c => [`${c.target_type}:${c.target_id}`, c]))
  const appBy = new Map(src.applications.map(a => [a.creator_id, a]))
  const creators = creatorsSrc.map(c => {
    const a = appBy.get(c.creator_id) ?? fail(`creator ${c.creator_id}: no application`)
    const approvedLike = ['APPROVED', 'SUSPENDED', 'CLOSED'].includes(c.state)
    const suspension = caseBy.get(`CREATOR_PROFILE:${c.creator_id}`)
    const changed = c.state === 'SUSPENDED' && suspension ? ts(suspension.reported_at) : approvedLike ? ts(c.approved_at) : ts(a.reviewed_at ?? a.submitted_at)
    return {
      creator_id: c.creator_id, account_id: c.account_id, handle: c.handle, public_slug: c.handle.replace(/^@/, '').toLowerCase(), display_name: c.display_name, bio: c.bio, market: c.market,
      state: c.state, revision: c.profile_revision, approved_at: approvedLike ? ts(c.approved_at) : null, policy_version: approvedLike ? c.policy_version : null, portrait_asset_id: c.avatar_asset_id,
      created_at: ts(a.submitted_at), state_changed_at: changed, fictional: true, niche: c.niche, location: c.location, age: c.age,
    }
  })
  const applications = src.applications.map(a => {
    const links = linksOf(a.creator_id), decided = a.reviewed_at !== null
    return {
      application_id: a.application_id, creator_id: a.creator_id, revision: a.revision, status: a.status, submitted_at: ts(a.submitted_at), policy_version: src.policy.version, threshold_snapshot: a.threshold_snapshot,
      link_ids: links.map(l => l.link_id), follower_evidence: links.map(l => ({ link_id: l.link_id, count: l.follower_snapshot.count, captured_at: ts(a.submitted_at) })),
      decision: decided ? { operator_id: OP, code: a.status === 'APPROVED' ? 'APPROVED' : a.status, reason: a.decision_note, decided_at: ts(a.reviewed_at), reviewed_revision: a.revision, policy_version: src.policy.version } : null,
    }
  })

  // ---------- Promotions ----------
  const notifByPromo = new Map(src.notifications.filter(n => n.promotion_id).map(n => [n.promotion_id, n]))
  const imageStatus = id => { const m = media.get(id); return m?.status === 'available' ? 'READY' : m?.status === 'invalid' ? 'REJECTED' : 'PROCESSING' }
  const promotions = [], promotion_revisions = [], consents = []
  for (const p of src.promotions) {
    const c = creatorById.get(p.creator_id) ?? fail(`${p.promotion_id}: unknown creator`)
    const r = revById.get(p.active_revision_id) ?? fail(`${p.promotion_id}: unknown revision`)
    if (r.promotion_id !== p.promotion_id) fail(`${p.promotion_id}: revision belongs to ${r.promotion_id}`)
    const link = linksOf(c.creator_id).find(l => l.provider === r.source_provider)
    const authored = ts(r.authored_at)
    const images = r.image_asset_ids.map((id, i) => {
      const plan = planById.get(id) ?? fail(`${p.promotion_id}: image ${id} is not in the asset manifest`)
      if (plan.entity_id !== p.promotion_id || plan.ordinal !== i + 1) fail(`${id}: manifest says ${plan.entity_id} #${plan.ordinal}, revision says ${p.promotion_id} #${i + 1}`)
      return { asset_id: id, ordinal: i + 1, alt: `${r.title}: campaign photo${r.image_asset_ids.length > 1 ? ` ${i + 1} of ${r.image_asset_ids.length}` : ''} by ${c.display_name}`, status: imageStatus(id) }
    })
    const mediaReady = images.every(i => i.status === 'READY')
    const intended = p.intended_state
    let state = intended, reason = null
    if (intended === 'ACTIVE' && !mediaReady) { state = 'PRIVATE'; reason = 'MEDIA_UNAVAILABLE' }
    else if (intended === 'PRIVATE') reason = p.initial_reason.split(';')[0].trim()
    const draftOnly = state === 'DRAFT' || state === 'PENDING_SELLER'
    const reg = r.target_kind === 'REGISTERED_SELLER'
    const targets = (targetsBy.get(r.revision_id) ?? []).map(t => ({ type: t.target_type, id: t.target_id }))
    const sellers = [...new Set((targetsBy.get(r.revision_id) ?? []).map(t => t.seller_id))]
    if (reg && sellers.length !== 1) fail(`${r.revision_id}: registered revision needs targets of exactly one Seller`)
    const e = extBy.get(r.revision_id)
    if (!reg && !e) fail(`${r.revision_id}: external revision without a contact record`)
    const body = {
      promotion_id: p.promotion_id, revision_no: r.revision_no, title: r.title, description: r.description,
      source: { provider: r.source_provider, url: `${link.canonical_url}/post/${r.source_post_ref}`, post_ref: r.source_post_ref, availability: 'AVAILABLE' },
      target_kind: r.target_kind, registered: reg ? { seller_id: sellers[0], targets } : null,
      external: reg ? null : { business_name: e.business_name, phones: e.phones, website: e.website, address: e.address, social_links: e.social_links, contact_created_at: authored, last_contact_edit_at: ts(e.last_contact_edit_at) },
      images, disclosure: r.disclosure, authored_at: authored,
    }
    promotion_revisions.push({ ...body, status: draftOnly ? 'DRAFT' : 'PUBLISHED', content_hash: revisionHash(body) })

    const note = notifByPromo.get(p.promotion_id), cs = caseBy.get(`PROMOTION:${p.promotion_id}`), creatorCase = caseBy.get(`CREATOR_PROFILE:${p.creator_id}`)
    const changed = reason === 'MEDIA_UNAVAILABLE' ? local(snapshotMs) : state === 'ACTIVE' ? ts(p.start_at) : state === 'EXPIRED' ? ts(p.expires_at)
      : state === 'RESTRICTED' && cs ? ts(cs.reported_at) : note ? ts(note.created_at) : creatorCase && c.state === 'SUSPENDED' ? ts(creatorCase.reported_at) : authored
    promotions.push({
      promotion_id: p.promotion_id, creator_id: p.creator_id, market: p.market, public_slug: p.public_slug, state, private_reason: reason, state_changed_at: changed,
      current_revision: draftOnly ? null : r.revision_no, draft_revision: draftOnly ? r.revision_no : null, start_at: ts(p.start_at), expires_at: ts(p.expires_at), permanent: p.expires_at === null,
      pin_rank: p.pin_rank, withdrawn_at: null, archived_at: state === 'ARCHIVED' ? changed : null, created_at: authored,
    })

    const k = consentBy.get(r.revision_id)
    if (k && k.status !== 'NOT_REQUESTED') {
      const owner = owners.get(k.seller_id)
      const selfOwned = owner?.account_id === c.account_id
      const decided = ['APPROVED', 'DECLINED', 'REVOKED'].includes(k.status)
      const revokedNote = src.notifications.find(n => n.promotion_id === p.promotion_id && n.event === 'CONSENT_REVOKED')
      const decidedAt = !decided ? null : k.status === 'REVOKED' && revokedNote ? ts(revokedNote.created_at) : local(Math.min(Date.parse(authored) + DAY, snapshotMs))
      consents.push({
        consent_id: k.consent_id, creator_id: k.creator_id, seller_id: k.seller_id, promotion_id: p.promotion_id, revision_no: r.revision_no, targets: targets.map(t => ({ ...t })),
        type: selfOwned ? 'SELF_PROMOTION' : k.official_partnership ? 'OFFICIAL_PARTNERSHIP' : 'INDEPENDENT_RECOMMENDATION', status: k.status, requested_at: authored, requester_context: 'CREATOR',
        decided_at: decidedAt, decision_actor: decided ? owner.member_id : null, decision_context: decided ? 'SELLER' : null, agreed_from: ts(k.agreed_start_at), agreed_until: ts(k.agreed_expires_at), reason: null, version: 1,
      })
    }
  }

  // ---------- moderation ----------
  const moderation_cases = src.moderation_cases.map(m => {
    const at = ts(m.reported_at)
    return m.target_type === 'PROMOTION'
      ? { case_id: m.case_id, target_type: 'PROMOTION', target_id: m.target_id, reason: m.reason, reporter_kind: 'BUSINESS', status: 'OPEN', outcome: 'TEMPORARY_SUPPRESSION', opened_at: at, decided_at: null, operator_id: null, note: `${m.evidence} (founder state ${m.state})` }
      : { case_id: m.case_id, target_type: 'CREATOR_PROFILE', target_id: m.target_id, reason: 'OTHER', reporter_kind: 'SYSTEM', status: 'ACTIONED', outcome: 'SUSPEND_CREATOR', opened_at: at, decided_at: at, operator_id: OP, note: `${m.evidence} (founder reason ${m.reason}, state ${m.state})`, decision_reason: m.evidence }
  })
  for (const k of consents.filter(x => x.status === 'REVOKED')) {
    moderation_cases.push({ case_id: 'CRE-CASE-03', target_type: 'PROMOTION', target_id: k.promotion_id, reason: 'CONSENT_REVOCATION', reporter_kind: 'SELLER', status: 'ACTIONED', outcome: 'REVOKE_CONSENT', opened_at: k.decided_at, decided_at: k.decided_at, operator_id: OP, note: 'DERIVED by the converter: the resolved revocation record the runtime requires for the founder REVOKED consent', decision_reason: 'Seller revoked the partnership consent.' })
  }

  // ---------- Buyer engagement ----------
  const approvedAt = id => Date.parse(creators.find(c => c.creator_id === id).approved_at)
  const followN = new Map()
  const follows = sortBy(src.creator_follows, f => `${f.creator_id}|${f.buyer_id}`).map(f => {
    const n = (followN.get(f.creator_id) ?? 0) + 1; followN.set(f.creator_id, n)
    return { buyer_id: f.buyer_id, creator_id: f.creator_id, at: local(approvedAt(f.creator_id) + n * DAY) }
  })
  const startOf = id => Date.parse(promotions.find(p => p.promotion_id === id).start_at)
  const likes = src.promotion_likes.map(l => ({ buyer_id: l.buyer_id, promotion_id: l.promotion_id, at: local(startOf(l.promotion_id) + DAY) }))
  const saves = src.promotion_saves.map(s => ({ buyer_id: s.buyer_id, collection_id: defaultCollection.get(s.buyer_id) ?? fail(`${s.buyer_id}: no default Collection`), promotion_id: s.promotion_id, at: local(startOf(s.promotion_id) + DAY + 3600000) }))

  // ---------- referral contexts (hand-stated expectations) ----------
  const stateOf = id => promotions.find(p => p.promotion_id === id).state
  const sellerOf = id => promotion_revisions.find(r => r.promotion_id === id).registered?.seller_id ?? null
  const minutes = n => local(snapshotMs + n * 60000)
  const ctx = (n, creator, promo, rev, market, seller, surface, issued, expires, expected) => ({ referral_context_id: `RC-${String(n).padStart(3, '0')}`, creator_id: creator, promotion_id: promo, revision_no: rev, market, target_kind: 'REGISTERED_SELLER', registered_seller_id: seller, source_surface: surface, issued_at: minutes(issued), expires_at: minutes(expires), expected })
  const referral_contexts = [
    ctx(1, 'CRE-01', 'CRE-01-PR01', 1, 'Ethiopia', sellerOf('CRE-01-PR01'), 'CREATOR_PROFILE', -10, 20, stateOf('CRE-01-PR01') === 'ACTIVE' ? 'VALID' : 'NOT_PUBLIC'),
    ctx(2, 'CRE-03', 'CRE-03-PR01', 1, 'Ethiopia', sellerOf('CRE-03-PR01'), 'SEARCH', -60, -30, 'EXPIRED_CONTEXT'),
    ctx(3, 'CRE-02', 'CRE-01-PR01', 1, 'Ethiopia', sellerOf('CRE-01-PR01'), 'SHARED_LINK', -5, 25, 'CREATOR_MISMATCH'),
    ctx(4, 'CRE-01', 'CRE-01-PR01', 2, 'Ethiopia', sellerOf('CRE-01-PR01'), 'COLLECTION', -5, 25, 'STALE_REVISION'),
    ctx(5, 'CRE-01', 'CRE-01-PR05', 1, 'Ethiopia', sellerOf('CRE-01-PR05'), 'FOLLOWING', -5, 25, 'NOT_PUBLIC'),
    ctx(6, 'CRE-01', 'CRE-01-PR01', 1, 'Kenya', sellerOf('CRE-01-PR01'), 'SEARCH', -5, 25, 'MARKET_MISMATCH'),
    ctx(7, 'CRE-01', 'CRE-01-PR01', 1, 'Ethiopia', 'DS-02', 'SEARCH', -5, 25, 'SELLER_MISMATCH'),
  ]

  // ---------- analytics: daily -> weekly ----------
  const dates = [...src.profile_daily, ...src.promotion_daily].map(r => day(r.report_date)).sort()
  const lastDay = dates.at(-1), firstDay = dates[0]
  const addDay = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10)
  const weeks = []
  for (let end = lastDay; end >= firstDay; end = addDay(end, -7)) weeks.unshift({ start: addDay(end, -6), end })
  const weekOf = d => weeks.find(w => d >= w.start && d <= w.end) ?? fail(`report day ${d} is outside the derived weeks`)
  const creatorWeekly = new Map(), promotionWeekly = new Map(), creatorDaily = [], promotionDaily = []
  for (const r of src.profile_daily) {
    creatorDaily.push({ creator_id: r.creator_id, day: day(r.report_date), profile_visits: r.profile_visits, synthetic: true })
    const w = weekOf(day(r.report_date)), k = `${r.creator_id}@${w.start}`
    const row = creatorWeekly.get(k) ?? { creator_id: r.creator_id, week_start: w.start, week_end: w.end, profile_visits: 0, synthetic: true }
    row.profile_visits += r.profile_visits; creatorWeekly.set(k, row)
  }
  for (const r of src.promotion_daily) {
    const w = weekOf(day(r.report_date)), k = `${r.promotion_id}@${w.start}`, rev = revById.get(r.revision_id) ?? fail(`analytics row of unknown revision ${r.revision_id}`)
    promotionDaily.push({ promotion_id: r.promotion_id, revision_no: rev.revision_no, day: day(r.report_date), detail_views: r.views, product_clicks: r.product_clicks, scene_clicks: r.scene_clicks, seller_arrivals: r.seller_arrivals, phone_taps: r.phone_taps, website_taps: r.website_taps, synthetic: true })
    const row = promotionWeekly.get(k) ?? { promotion_id: r.promotion_id, revision_no: rev.revision_no, week_start: w.start, week_end: w.end, detail_views: 0, qualified_placement_impressions: null, product_clicks: 0, scene_clicks: 0, seller_arrivals: 0, phone_taps: 0, website_taps: 0, social_taps: 0, address_taps: 0, synthetic: true }
    row.detail_views += r.views; row.product_clicks += r.product_clicks; row.scene_clicks += r.scene_clicks; row.seller_arrivals += r.seller_arrivals; row.phone_taps += r.phone_taps; row.website_taps += r.website_taps
    promotionWeekly.set(k, row)
  }
  // STAB-006: seller_referral_daily must be exactly promotion_daily projected onto the Promotion's registered Seller, so promotion_daily alone stays canonical.
  const projected = new Map(src.promotion_daily.map(r => [`${r.promotion_id}|${r.revision_id}|${r.report_date}`, r]))
  for (const r of src.seller_referral_daily) {
    const p = projected.get(`${r.promotion_id}|${r.revision_id}|${r.report_date}`) ?? fail(`seller_referral_daily row without a promotion_daily row: ${r.promotion_id} ${r.report_date}`)
    if (r.seller_id !== sellerOf(r.promotion_id) || r.product_clicks !== p.product_clicks || r.scene_clicks !== p.scene_clicks || r.seller_arrivals !== p.seller_arrivals) fail(`seller_referral_daily disagrees with promotion_daily: ${r.promotion_id} ${r.report_date}`)
  }
  const withSeller = src.promotion_daily.filter(r => sellerOf(r.promotion_id)).length
  if (withSeller !== src.seller_referral_daily.length) fail(`seller_referral_daily has ${src.seller_referral_daily.length} rows, promotion_daily has ${withSeller} rows with a Seller`)
  const analytics = {
    label: 'SYNTHETIC DEMO BASELINE: founder-package demo history (scope SYNTHETIC_HISTORY), not real traffic, not Seller revenue, not purchases', metric_version: src.promotion_daily[0].metric_version, generated_by: 'tools/creator/convert-founder.mjs (founder daily rows canonical; weekly derived, totals preserved)',
    weeks, creator_weekly: sortBy([...creatorWeekly.values()], r => `${r.creator_id}|${r.week_start}`), promotion_weekly: sortBy([...promotionWeekly.values()], r => `${r.promotion_id}|${r.week_start}`),
    creator_daily: sortBy(creatorDaily, r => `${r.creator_id}|${r.day}`), promotion_daily: sortBy(promotionDaily, r => `${r.promotion_id}|${r.day}|${r.revision_no}`),
  }

  const fixtures = {
    metadata: {
      dataset_id: 'ADULIS-CREATOR-DEMO-FOUNDER-1', snapshot: SNAPSHOT, market_timezone: 'Africa/Addis_Ababa', fictional: true,
      notice: 'Fictional Creator demo data from the founder package (v1.0): people, handles, provider identities, posts, external businesses and every metric are invented; analytics are synthetic history. Marketplace ids refer to the existing demo dataset. All timestamps are rebased by one common delta to the prototype clock. Not production data, not approved policy.',
      sources: [...src.metadata.design_sources, `Adulis_Creator_Demo_Fixtures.json v${src.metadata.version} (founder package, converted by tools/creator/convert-founder.mjs)`],
      founder: { version: src.metadata.version, scope: src.metadata.scope, anchor_utc: src.metadata.anchor_utc, rebase_delta_minutes: delta / 60000, source_sha256: sourceSha256, production_status: src.metadata.production_status, media_status: src.metadata.media_status, policy: src.policy },
    },
    accounts, operators, admission_policies, creators, handle_aliases: [], social_links, applications, promotions, promotion_revisions, consents, moderation_cases, business_claims: [],
    follows, likes, saves, referral_contexts, analytics, exports: [],
    notifications: src.notifications.map(n => ({ notification_id: n.notification_id, creator_id: n.creator_id, promotion_id: n.promotion_id, event: n.event, created_at: ts(n.created_at), read: n.read })),
    scenarios: src.scenarios.map(s => ({ id: s.id, scenario: s.scenario, expected: s.expected })),
  }
  return fixtures
}
