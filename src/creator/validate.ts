// CRE-DATA-01 (Batch 29C): the pure validator of the Creator demo fixtures. No I/O, no React; the build script (tools/creator/build.mjs) and
// tests/unit/creator.mjs run this same function against docs/references/creator/Adulis_Creator_Demo_Fixtures.json and the marketplace data.
// It never repairs anything. `error` = an invariant the Creator batches rely on; `gap` = something the founder has not supplied (registered, never invented).
import { SNAPSHOT } from '../simulation/clock.ts'
import type { SrcCollection, SrcProduct, SrcScene, SrcSeller, SrcTeamMember } from '../marketplace/types.ts'
import { approvalProblems, checkReferralContext, consentCovers, externalProblems, identityConflicts, isSafeOutboundUrl, promotionStatus, revisionHash, targetProblems, worldFromMarketplace, type PromotionInputs } from './rules.ts'
import type { CreatorFixtures, PromotionRevision } from './types.ts'

export interface Issue { level: 'error' | 'gap'; code: string; entity: string; message: string }
export interface MarketplaceInput { catalogue: { sellers: SrcSeller[]; products: SrcProduct[]; scenes: SrcScene[] }; operations: { team_members: SrcTeamMember[]; buyers: { buyer_id: string }[]; collections: SrcCollection[] } }

const t = (iso: string) => Date.parse(iso)
const dupes = (v: string[]) => [...new Set(v.filter((x, i) => v.indexOf(x) !== i))]
/** Fixture safety: invented contacts must be unmistakably fictional (reserved non-routable .example / .invalid hosts, +251 000 numbers, which no Ethiopian number starts with). */
const exampleUrl = (u: string) => isSafeOutboundUrl(u) && /^https:\/\/[^/]+\.(example|invalid)(\/|$)/i.test(u)
const samplePhone = (p: string) => /^\+251 000 \d{3} \d{3}$/.test(p)

export function validateCreatorFixtures(fx: CreatorFixtures, mk: MarketplaceInput): Issue[] {
  const out: Issue[] = []
  const err = (code: string, entity: string, message: string) => out.push({ level: 'error', code, entity, message })
  const gap = (code: string, entity: string, message: string) => out.push({ level: 'gap', code, entity, message })
  const w = worldFromMarketplace(mk.catalogue, mk.operations.team_members)
  const opAccounts = new Set(mk.operations.team_members.map(m => m.account_id))
  const buyers = new Set(mk.operations.buyers.map(b => b.buyer_id))
  const collections = new Map(mk.operations.collections.map(c => [c.collection_id, c]))

  if (fx.metadata.fictional !== true || fx.metadata.snapshot !== SNAPSHOT) err('metadata', 'metadata', 'fixtures must be marked fictional and use the simulation snapshot')

  // ---- keys ----
  const keyed: [string, string[]][] = [
    ['accounts', fx.accounts.map(a => a.account_id)], ['operators', fx.operators.map(o => o.operator_id)], ['admission_policies', fx.admission_policies.map(p => p.policy_version)],
    ['creators', fx.creators.map(c => c.creator_id)], ['creator handles', [...fx.creators.map(c => c.handle.toLowerCase()), ...fx.handle_aliases.map(a => a.old_handle.toLowerCase())]],
    ['public slugs', [...fx.creators.map(c => c.public_slug), ...fx.promotions.map(p => p.public_slug)]], ['social_links', fx.social_links.map(l => l.link_id)],
    ['applications', fx.applications.map(a => `${a.application_id}#${a.revision}`)], ['promotions', fx.promotions.map(p => p.promotion_id)],
    ['promotion_revisions', fx.promotion_revisions.map(r => `${r.promotion_id}#${r.revision_no}`)], ['images', fx.promotion_revisions.flatMap(r => r.images.map(i => `${r.promotion_id}#${r.revision_no}:${i.asset_id}`))],
    ['consents', fx.consents.map(c => c.consent_id)], ['moderation_cases', fx.moderation_cases.map(c => c.case_id)], ['business_claims', fx.business_claims.map(c => c.claim_id)],
    ['follows', fx.follows.map(f => `${f.buyer_id}>${f.creator_id}`)], ['likes', fx.likes.map(l => `${l.buyer_id}>${l.promotion_id}`)], ['saves', fx.saves.map(s => `${s.collection_id}>${s.promotion_id}`)],
    ['referral_contexts', fx.referral_contexts.map(r => r.referral_context_id)], ['exports', fx.exports.map(e => e.export_id)],
  ]
  for (const [table, keys] of keyed) for (const d of dupes(keys)) err('duplicate-id', table, `${table}: duplicate key ${d}`)

  // ---- accounts and operators: one human = one ordinary Account ----
  const accounts = new Map(fx.accounts.map(a => [a.account_id, a]))
  for (const a of fx.accounts) {
    if (a.source === 'operations.team_members' && !opAccounts.has(a.account_id)) err('account', a.account_id, 'listed as an existing marketplace Account but not in operations.team_members')
    if (a.source === 'creator-fixture' && opAccounts.has(a.account_id)) err('account', a.account_id, 'a new fixture Account must not reuse a marketplace Account id')
  }
  const operators = new Map(fx.operators.map(o => [o.operator_id, o]))
  for (const o of fx.operators) if (!accounts.has(o.account_id)) err('operator', o.operator_id, `operator's ordinary Account ${o.account_id} is not listed`)

  // ---- creators ----
  const creators = new Map(fx.creators.map(c => [c.creator_id, c]))
  for (const d of dupes(fx.creators.map(c => c.account_id))) err('one-profile-per-account', d, 'more than one Creator profile on one Account (CPD-004)')
  const everApproved = (id: string) => !!creators.get(id)?.approved_at
  for (const c of fx.creators) {
    if (!accounts.has(c.account_id)) err('creator-account', c.creator_id, `Account ${c.account_id} is not listed`)
    if (fx.operators.some(o => o.account_id === c.account_id)) err('creator-account', c.creator_id, 'a Founder Operator principal must not double as a Creator in the fixtures')
    if (!w.marketActive(c.market)) err('market', c.creator_id, `Market ${c.market} is not active`)
    if (c.fictional !== true) err('fictional', c.creator_id, 'Creator must be marked fictional')
    if (c.portrait_asset_id !== `${c.creator_id}-AVATAR`) err('asset', c.creator_id, 'portrait slot must be <creator>-AVATAR (the founder asset id)')
    const approvedLike = c.state === 'APPROVED' || c.state === 'SUSPENDED' || c.state === 'CLOSED'
    if (approvedLike !== !!c.approved_at || approvedLike !== !!c.policy_version) err('creator-state', c.creator_id, `${c.state} with approved_at=${c.approved_at}`)
    if (c.state === 'SUSPENDED' && !fx.moderation_cases.some(m => m.target_type === 'CREATOR_PROFILE' && m.target_id === c.creator_id && m.status === 'ACTIONED' && m.outcome === 'SUSPEND_CREATOR')) err('creator-state', c.creator_id, 'SUSPENDED without an actioned suspension case')
  }
  for (const a of fx.handle_aliases) if (!creators.has(a.creator_id)) err('alias', a.old_handle, `unknown Creator ${a.creator_id}`)

  // ---- social identity links ----
  for (const l of fx.social_links) {
    const c = creators.get(l.creator_id)
    if (!c) { err('link', l.link_id, `unknown Creator ${l.creator_id}`); continue }
    if (l.account_id !== c.account_id) err('link-account', l.link_id, 'link Account differs from the Creator Account')
    if (l.simulated !== true || l.follower_snapshot.source !== 'SIMULATED_PROVIDER' || !/^SIM-/i.test(l.provider_subject_id)) err('simulated-provider', l.link_id, 'provider identities must be simulated (SIM- subject, SIMULATED_PROVIDER evidence)')
    if (!exampleUrl(l.canonical_url)) err('fixture-safety', l.link_id, `canonical_url must be an https .example address: ${l.canonical_url}`)
    if ((l.status === 'VERIFIED' && !l.verified_at) || (l.status === 'PENDING' && l.verified_at)) err('link-state', l.link_id, `${l.status} with verified_at=${l.verified_at}`)
  }
  for (const x of identityConflicts(fx.social_links)) err('provider-identity-collision', x.key, `one provider identity on several Accounts: ${x.accounts.join(', ')}`)

  // ---- applications ----
  const policies = new Map(fx.admission_policies.map(p => [p.policy_version, p]))
  const byCreator = new Map<string, typeof fx.applications>()
  for (const a of fx.applications) byCreator.set(a.creator_id, [...(byCreator.get(a.creator_id) ?? []), a])
  for (const c of fx.creators) {
    const apps = (byCreator.get(c.creator_id) ?? []).sort((a, b) => a.revision - b.revision)
    if (!apps.length) { err('application', c.creator_id, 'Creator without an application'); continue }
    if (new Set(apps.map(a => a.application_id)).size !== 1) err('application', c.creator_id, 'one application (with revisions) per Creator')
    if (apps.some((a, i) => a.revision !== i + 1)) err('application', c.creator_id, 'revisions must run 1..n')
    if (apps.slice(0, -1).some(a => a.status !== 'SUPERSEDED') || apps.at(-1)!.status === 'SUPERSEDED') err('application', c.creator_id, 'only the latest revision is live; earlier ones are SUPERSEDED')
    const latest = apps.at(-1)!
    const expect = latest.status === 'APPROVED' ? ['APPROVED', 'SUSPENDED', 'CLOSED'] : [latest.status]
    if (!expect.includes(c.state)) err('creator-state', c.creator_id, `Creator ${c.state} but latest application ${latest.status}`)
    const links = fx.social_links.filter(l => l.creator_id === c.creator_id)
    for (const a of apps) {
      const p = policies.get(a.policy_version)
      if (!p) { err('application', `${a.application_id}#${a.revision}`, `unknown policy ${a.policy_version}`); continue }
      if (a.threshold_snapshot !== p.follower_threshold) err('application', `${a.application_id}#${a.revision}`, 'threshold snapshot differs from its policy version')
      if (a.link_ids.some(id => !links.some(l => l.link_id === id)) || a.follower_evidence.some(e => !a.link_ids.includes(e.link_id))) err('application', `${a.application_id}#${a.revision}`, 'evidence must cite the Creator\'s own links')
      if ((a.status === 'DRAFT') !== (a.submitted_at === null)) err('application', `${a.application_id}#${a.revision}`, 'only a DRAFT is unsubmitted')
      const decided = a.decision !== null
      if (a.status === 'APPROVED' || a.status === 'REJECTED' || a.status === 'NEEDS_INFORMATION') {
        if (!decided) { err('application', `${a.application_id}#${a.revision}`, `${a.status} without a decision`); continue }
        const op = operators.get(a.decision!.operator_id)
        if (!op) err('application', `${a.application_id}#${a.revision}`, 'decision by an unknown operator')
        else if (op.account_id === c.account_id) err('self-approval', `${a.application_id}#${a.revision}`, 'reviewer decided their own application')
        if (a.decision!.reviewed_revision !== a.revision) err('stale-decision', `${a.application_id}#${a.revision}`, 'decision reviewed another revision')
      } else if (decided && a.status !== 'SUPERSEDED') err('application', `${a.application_id}#${a.revision}`, `${a.status} must not carry a decision`)
      if (a.status === 'APPROVED') for (const pr of approvalProblems(a, c, operators.get(a.decision!.operator_id), p, links)) err('approval', `${a.application_id}#${a.revision}`, pr)
    }
    if (apps.filter(a => a.status === 'PENDING_REVIEW' || a.status === 'NEEDS_INFORMATION').length > 1) err('application', c.creator_id, 'more than one live review')
  }

  // ---- promotions and revisions ----
  const revs = new Map<string, PromotionRevision[]>()
  for (const r of fx.promotion_revisions) revs.set(r.promotion_id, [...(revs.get(r.promotion_id) ?? []), r])
  const promos = new Map(fx.promotions.map(p => [p.promotion_id, p]))
  for (const r of fx.promotion_revisions) if (!promos.has(r.promotion_id)) err('revision', `${r.promotion_id}#${r.revision_no}`, 'revision of an unknown Promotion')
  const pins = new Map<string, number[]>()
  const statusOf = new Map<string, ReturnType<typeof promotionStatus>>()
  for (const p of fx.promotions) {
    const id = p.promotion_id, c = creators.get(p.creator_id)
    if (!c) { err('promotion', id, `unknown Creator ${p.creator_id}`); continue }
    if (p.market !== c.market) err('market', id, 'Promotion Market differs from the Creator Market')
    if (p.permanent !== (p.expires_at === null)) err('permanent', id, 'permanent must equal expires_at = null')
    if (p.expires_at !== null && t(p.expires_at) <= t(p.start_at)) err('time-window', id, 'expiry must be later than start')
    if ((p.state === 'ARCHIVED') !== !!p.archived_at) err('promotion-state', id, 'archived_at iff ARCHIVED')
    if (p.pin_rank !== null) pins.set(p.creator_id, [...(pins.get(p.creator_id) ?? []), p.pin_rank])
    if (!everApproved(c.creator_id) && (p.state !== 'DRAFT' || p.current_revision !== null)) err('creator-not-approved', id, 'a Creator who was never approved may hold drafts only (CPD-005)')
    const list = (revs.get(id) ?? []).sort((a, b) => a.revision_no - b.revision_no)
    if (!list.length || list.some((r, i) => r.revision_no !== i + 1)) err('revision', id, 'revisions must run 1..n')
    const published = list.filter(r => r.status === 'PUBLISHED')
    if (published.length > 1 || (published[0]?.revision_no ?? null) !== p.current_revision) err('revision', id, 'current_revision must point at the one PUBLISHED revision')
    if (list.some(r => r.status === 'SUPERSEDED' && (p.current_revision === null || r.revision_no > p.current_revision))) err('revision', id, 'only revisions older than the current one are SUPERSEDED')
    const draft = list.filter(r => r.status === 'DRAFT')
    if (draft.length > 1 || (draft[0]?.revision_no ?? null) !== p.draft_revision) err('revision', id, 'draft_revision must point at the one DRAFT revision')
    for (const r of list) {
      const rid = `${id}#${r.revision_no}`
      if (revisionHash(r) !== r.content_hash) err('immutable-revision', rid, 'content_hash does not match the content (a published payload changed)')
      const reg = r.target_kind === 'REGISTERED_SELLER', ext = r.target_kind === 'EXTERNAL_BUSINESS'
      if (!(reg && r.registered && !r.external) && !(ext && r.external && !r.registered)) err('one-business', rid, 'exactly one business: registered Seller XOR external business')
      if (reg) for (const pr of targetProblems(w, r, p.market)) err('registered-target', rid, pr)
      if (ext && r.external) {
        for (const pr of externalProblems(r.external)) err('external-business', rid, pr)
        for (const ph of r.external.phones) if (!samplePhone(ph)) err('fixture-safety', rid, `phone must be a non-dialable sample (+251 000 ### ###): ${ph}`)
        for (const u of [r.external.website, ...r.external.social_links]) if (u !== null && !exampleUrl(u)) err('fixture-safety', rid, `link must be an https .example address: ${u}`)
        const clash = mk.catalogue.sellers.find(s => s.lifecycle === 'ACTIVE' && s.name.toLowerCase() === r.external!.business_name.toLowerCase())
        if (clash) err('external-business', rid, `named like the registered Seller ${clash.seller_id}: no unregistered fallback for a registered Seller`)
      }
      if (!r.images.length) err('images', rid, 'at least one image')
      if (r.images.some((im, i) => im.ordinal !== i + 1 || im.asset_id !== `${id}-IMG${String(im.ordinal).padStart(2, '0')}` || !im.alt.trim())) err('images', rid, 'images: ordinals 1..n, asset <promotion>-IMG<nn> (the founder asset id), alt text required')
      if (!exampleUrl(r.source.url) || !r.source.post_ref.startsWith('SIM-')) err('fixture-safety', rid, 'source post must be a simulated .example reference')
      if (r.status !== 'DRAFT' && !fx.social_links.some(l => l.creator_id === c.creator_id && l.provider === r.source.provider && l.status === 'VERIFIED')) err('provenance', rid, `source ${r.source.provider} is not a verified linked identity of the Creator`)
      const owns = reg && r.registered ? w.ownerAccounts(r.registered.seller_id).includes(c.account_id) : false
      if (reg && owns !== (r.disclosure === 'SELF_PROMOTION')) err('disclosure', rid, owns ? 'the Creator owns this Seller: disclosure must be SELF_PROMOTION' : 'SELF_PROMOTION on a Seller the Creator does not own')
    }
    const inputs: PromotionInputs = { promotion: p, creator: c, revisions: list, consents: fx.consents.filter(x => x.promotion_id === id) }
    const st = promotionStatus(w, inputs, 0)
    statusOf.set(id, st)
    if (st.state !== p.state) err('state-consistency', id, `recorded ${p.state}, derived ${st.state} [${st.reasons.join(',')}]`)
    if (p.state === 'PRIVATE' ? !p.private_reason || !st.reasons.includes(p.private_reason) : p.private_reason !== null) err('private-reason', id, `private_reason ${p.private_reason} vs derived [${st.reasons.join(',')}]`)
    if (p.state === 'RESTRICTED' && !fx.moderation_cases.some(m => m.target_type === 'PROMOTION' && m.target_id === id && (m.outcome === 'RESTRICT_PROMOTION' || m.outcome === 'TEMPORARY_SUPPRESSION'))) err('promotion-state', id, 'RESTRICTED without a moderation case')
  }
  for (const [cid, ranks] of pins) for (const d of dupes(ranks.map(String))) err('pin', cid, `pin rank ${d} used twice`)

  // ---- Seller consent ----
  for (const k of fx.consents) {
    const p = promos.get(k.promotion_id), r = (revs.get(k.promotion_id) ?? []).find(x => x.revision_no === k.revision_no), c = creators.get(k.creator_id)
    if (!p || !r || !c) { err('consent', k.consent_id, 'unknown Promotion, revision or Creator'); continue }
    if (p.creator_id !== k.creator_id || r.registered?.seller_id !== k.seller_id) err('consent-scope', k.consent_id, 'consent Creator/Seller differ from the Promotion revision')
    else if (k.targets.map(x => `${x.type}:${x.id}`).sort().join() !== r.registered.targets.map(x => `${x.type}:${x.id}`).sort().join()) err('consent-scope', k.consent_id, 'consent targets differ from the revision targets (material change needs fresh consent)')
    if (k.requester_context !== 'CREATOR') err('consent', k.consent_id, 'the Creator initiates every request')
    const owns = w.ownerAccounts(k.seller_id).includes(c.account_id)
    if (owns !== (k.type === 'SELF_PROMOTION')) err('consent-type', k.consent_id, 'SELF_PROMOTION iff the Creator owns the Seller')
    const decided = k.status !== 'REQUESTED' && k.status !== 'WITHDRAWN'
    if (decided) {
      const m = k.decision_actor ? w.member(k.decision_actor) : undefined
      if (!k.decided_at || k.decision_context !== 'SELLER' || !m || m.seller_id !== k.seller_id || m.relationship_type !== 'OWNERSHIP') err('consent-actor', k.consent_id, 'decided in the Seller context by the Seller Owner (CPD-008), never by the Creator context')
    } else if (k.decision_actor || k.decided_at) err('consent', k.consent_id, `${k.status} must not carry a decision`)
    if (k.status === 'APPROVED' && p.current_revision === k.revision_no && !consentCovers(k, p, r)) err('consent-scope', k.consent_id, 'approved consent does not cover the published dates/targets')
    if (k.status === 'REVOKED' && !fx.moderation_cases.some(m => m.target_id === k.promotion_id && m.reason === 'CONSENT_REVOCATION' && m.status === 'ACTIONED')) err('consent', k.consent_id, 'REVOKED without a resolved revocation case')
    if (k.status === 'REVOCATION_REQUESTED' && !fx.moderation_cases.some(m => m.target_id === k.promotion_id && m.reason === 'CONSENT_REVOCATION' && m.status === 'OPEN')) err('consent', k.consent_id, 'REVOCATION_REQUESTED without an open revocation case')
  }
  for (const d of dupes(fx.consents.filter(k => ['REQUESTED', 'APPROVED', 'REVOCATION_REQUESTED'].includes(k.status)).map(k => `${k.promotion_id}#${k.revision_no}`))) err('consent', d, 'more than one live consent for one revision')

  // ---- moderation and claims ----
  for (const m of fx.moderation_cases) {
    const exists = m.target_type === 'CREATOR_PROFILE' ? creators.has(m.target_id) : m.target_type === 'SOCIAL_IDENTITY' ? fx.social_links.some(l => l.link_id === m.target_id) : promos.has(m.target_id)
    if (!exists) err('case', m.case_id, `unknown ${m.target_type} ${m.target_id}`)
    if ((m.status === 'ACTIONED' || m.status === 'DISMISSED') && (!m.operator_id || !operators.has(m.operator_id) || !m.decided_at)) err('case', m.case_id, 'a decided case needs a Founder Operator and a time')
  }
  for (const b of fx.business_claims) {
    const p = promos.get(b.promotion_id), cur = p && (revs.get(p.promotion_id) ?? []).find(r => r.revision_no === p.current_revision)
    if (!cur || cur.target_kind !== 'EXTERNAL_BUSINESS') err('claim', b.claim_id, 'a claim converts a published external business reference')
    if (!w.seller(b.claimant_seller_id)) err('claim', b.claim_id, `unknown claimant Seller ${b.claimant_seller_id}`)
    if (!fx.moderation_cases.some(m => m.case_id === b.case_id && m.reason === 'BUSINESS_CLAIM' && m.target_id === b.promotion_id)) err('claim', b.claim_id, 'claim without its review case')
    if (b.status === 'APPROVED' && (w.seller(b.claimant_seller_id)?.lifecycle !== 'ACTIVE' || !b.creator_acknowledged)) err('claim', b.claim_id, 'approval needs an ACTIVE verified Seller and Creator acknowledgement (no registration bypass)')
  }

  // ---- engagement ----
  const wasPublic = (id: string) => promos.get(id)?.current_revision != null
  const snap = t(SNAPSHOT)
  for (const f of fx.follows) if (!buyers.has(f.buyer_id) || !everApproved(f.creator_id) || t(f.at) > snap) err('follow', `${f.buyer_id}>${f.creator_id}`, 'follow needs a known Buyer, an approved Creator and a past time')
  for (const l of fx.likes) if (!buyers.has(l.buyer_id) || !wasPublic(l.promotion_id) || t(l.at) > snap || t(l.at) < t(promos.get(l.promotion_id)!.start_at)) err('like', `${l.buyer_id}>${l.promotion_id}`, 'like needs a known Buyer and a Promotion that was public at that time')
  for (const s of fx.saves) {
    const col = collections.get(s.collection_id)
    if (!buyers.has(s.buyer_id) || col?.buyer_id !== s.buyer_id || !wasPublic(s.promotion_id) || t(s.at) > snap || t(s.at) < t(promos.get(s.promotion_id)!.start_at)) err('save', `${s.collection_id}>${s.promotion_id}`, 'save needs the Buyer\'s own private Collection and a Promotion that was public at that time')
  }

  // ---- referral contexts ----
  for (const r of fx.referral_contexts) {
    const p = promos.get(r.promotion_id), rev = p ? (revs.get(p.promotion_id) ?? []).find(x => x.revision_no === r.revision_no && x.status === 'PUBLISHED') : undefined
    const got = checkReferralContext(r, p, rev, statusOf.get(r.promotion_id), SNAPSHOT)
    if (got !== r.expected) err('referral-context', r.referral_context_id, `expected ${r.expected}, rule says ${got}`)
  }

  // ---- analytics (synthetic, labelled) ----
  const A = fx.analytics
  if (!/SYNTHETIC/.test(A.label)) err('analytics-label', 'analytics', 'the dataset label must say SYNTHETIC')
  const weeks = new Map(A.weeks.map(x => [x.start, x.end]))
  const nat = (n: number) => Number.isInteger(n) && n >= 0
  for (const row of A.creator_weekly) {
    if (row.synthetic !== true || weeks.get(row.week_start) !== row.week_end || !everApproved(row.creator_id) || !nat(row.profile_visits)) err('analytics', `${row.creator_id}@${row.week_start}`, 'creator row: synthetic, known week, approved Creator, count >= 0')
    else if (t(row.week_end + 'T23:59:59+03:00') < t(creators.get(row.creator_id)!.approved_at!)) err('analytics', `${row.creator_id}@${row.week_start}`, 'profile visits before the public profile existed')
  }
  for (const row of A.promotion_weekly) {
    const key = `${row.promotion_id}@${row.week_start}`, p = promos.get(row.promotion_id)
    const rev = (revs.get(row.promotion_id) ?? []).find(r => r.revision_no === row.revision_no && r.status !== 'DRAFT')
    if (!p || !rev || row.synthetic !== true || weeks.get(row.week_start) !== row.week_end) { err('analytics', key, 'promotion row: published revision, synthetic, known week'); continue }
    const counts = [row.detail_views, row.product_clicks, row.scene_clicks, row.seller_arrivals, row.phone_taps, row.website_taps, row.social_taps, row.address_taps]
    if (!counts.every(nat)) err('analytics', key, 'counts must be whole numbers >= 0')
    if (row.qualified_placement_impressions !== null) err('analytics', key, 'qualified placement impressions stay null: the For You placement is disabled by default (CPD-017)')
    const end = p.state === 'ACTIVE' ? SNAPSHOT : p.state_changed_at
    if (t(row.week_end + 'T23:59:59+03:00') < t(p.start_at) || t(row.week_start + 'T00:00:00+03:00') > t(end)) err('analytics', key, 'week outside the period the Promotion was public')
    if (rev.target_kind === 'EXTERNAL_BUSINESS' && row.product_clicks + row.scene_clicks + row.seller_arrivals > 0) err('analytics', key, 'external business Promotions earn no registered Seller referral')
    if (rev.target_kind === 'REGISTERED_SELLER') {
      if (row.phone_taps + row.website_taps + row.social_taps + row.address_taps > 0) err('analytics', key, 'registered Promotions have no external contact actions')
      const types = new Set(rev.registered!.targets.map(x => x.type))
      if ((!types.has('PRODUCT') && row.product_clicks) || (!types.has('SCENE') && row.scene_clicks)) err('analytics', key, 'clicks on a target type the revision does not tag')
    }
  }
  // STAB-006: the canonical daily rows (when carried) are well formed, inside the synthetic history, and reconcile exactly with the derived weekly rows.
  if (A.creator_daily && A.promotion_daily) {
    const first = A.weeks[0]?.start ?? '', last = A.weeks.at(-1)?.end ?? ''
    const weekOf = (d: string) => A.weeks.find(w => d >= w.start && d <= w.end)?.start
    const sums = new Map<string, number[]>()
    const add = (k: string, v: number[]) => { const s = sums.get(k) ?? v.map(() => 0); sums.set(k, s.map((x, i) => x + v[i])) }
    for (const r of A.creator_daily) {
      if (r.synthetic !== true || !/^\d{4}-\d{2}-\d{2}$/.test(r.day) || r.day < first || r.day > last || !nat(r.profile_visits)) err('analytics-daily', `${r.creator_id}@${r.day}`, 'creator day: synthetic, inside the history, count >= 0')
      else add(`C|${r.creator_id}|${weekOf(r.day)}`, [r.profile_visits])
    }
    for (const r of A.promotion_daily) {
      const v = [r.detail_views, r.product_clicks, r.scene_clicks, r.seller_arrivals, r.phone_taps, r.website_taps]
      if (r.synthetic !== true || !/^\d{4}-\d{2}-\d{2}$/.test(r.day) || r.day < first || r.day > last || !v.every(nat) || !promos.has(r.promotion_id)) err('analytics-daily', `${r.promotion_id}@${r.day}`, 'promotion day: known Promotion, synthetic, inside the history, counts >= 0')
      else add(`P|${r.promotion_id}|${weekOf(r.day)}`, v)
    }
    const weekly = new Map<string, number[]>([
      ...A.creator_weekly.map(r => [`C|${r.creator_id}|${r.week_start}`, [r.profile_visits]] as [string, number[]]),
      ...A.promotion_weekly.map(r => [`P|${r.promotion_id}|${r.week_start}`, [r.detail_views, r.product_clicks, r.scene_clicks, r.seller_arrivals, r.phone_taps, r.website_taps + r.social_taps + r.address_taps]] as [string, number[]]),
    ])
    for (const k of new Set([...sums.keys(), ...weekly.keys()])) if (JSON.stringify(sums.get(k)) !== JSON.stringify(weekly.get(k))) err('analytics-reconcile', k, 'daily rows do not add up to the weekly row')
    for (const d of dupes(A.promotion_daily.map(r => `${r.promotion_id}@${r.day}`))) err('duplicate-id', 'promotion_daily', d)
    for (const d of dupes(A.creator_daily.map(r => `${r.creator_id}@${r.day}`))) err('duplicate-id', 'creator_daily', d)
  }
  for (const d of dupes(A.promotion_weekly.map(r => `${r.promotion_id}@${r.week_start}`))) err('duplicate-id', 'promotion_weekly', d)
  for (const d of dupes(A.creator_weekly.map(r => `${r.creator_id}@${r.week_start}`))) err('duplicate-id', 'creator_weekly', d)

  // ---- exports ----
  const first = A.weeks[0]?.start, last = A.weeks.at(-1)?.end
  for (const e of fx.exports) {
    if (!creators.has(e.creator_id) || (e.promotion_id !== null && promos.get(e.promotion_id)?.creator_id !== e.creator_id)) err('export', e.export_id, 'export of another Creator\'s data')
    if (e.aggregate_only !== true || e.metric_version !== A.metric_version) err('export', e.export_id, 'exports are aggregate-only at the dataset metric version')
    if (!first || !last || e.range_start < first || e.range_end > last || e.range_start > e.range_end) err('export', e.export_id, 'range outside the synthetic history')
    if ((e.status === 'EXPIRED') !== (t(e.expires_at) <= snap)) err('export', e.export_id, 'status disagrees with expires_at at the snapshot')
  }

  // ---- what the founder has not supplied ----
  const notReady = fx.promotion_revisions.flatMap(r => r.images.filter(i => i.status !== 'READY').map(i => i.asset_id))
  if (notReady.length) gap('creator-media', 'assets', `${notReady.length} Promotion image(s) are not READY (missing or invalid Creator photographs): their Promotions cannot be public`)

  // ---- founder package extras ----
  for (const n of fx.notifications ?? []) if (!creators.has(n.creator_id) || (n.promotion_id !== null && promos.get(n.promotion_id)?.creator_id !== n.creator_id)) err('notification', n.notification_id, 'notification of an unknown Creator or of a Promotion of another Creator')
  return out
}
