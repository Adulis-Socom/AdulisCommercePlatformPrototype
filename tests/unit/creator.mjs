// CRE-DATA-01 (Batch 29C) + PROTO-PRESENTATION-001: the founder Creator package, its converter, the media binding rules, the runtime copy, the validator and the
// pure Creator rules (no browser). `node tests/unit/creator.mjs`
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { validateCreatorFixtures } from '../../src/creator/validate.ts'
import { creatorAssetManifest } from '../../src/creator/assets.ts'
import { addCalendarMonth, canDecideConsent, checkReferralContext, contactEditAllowed, creatorCan, identityConflicts, isSafeOutboundUrl, meetsThreshold, promotionStatus, worldFromMarketplace } from '../../src/creator/rules.ts'
import { CREATOR_DATA, CREATOR_ASSETS, creatorImageUrl } from '../../src/creator/data.ts'
import { SNAPSHOT } from '../../src/simulation/clock.ts'
import { convertFounder, DERIVATIONS } from '../../tools/creator/convert-founder.mjs'
import { bindMedia, derivativeNames, nameCheck, sniffFormat } from '../../tools/creator/import-media.mjs'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 400)}`); ok ? pass++ : fail++ }
const text = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8')
const json = f => JSON.parse(text(f))
const clone = o => structuredClone(o)
const PKG = 'docs/references/creator/Adulis_Creator_Demo_Package/'
const SRC = json(PKG + 'Adulis_Creator_Demo_Fixtures.json')
const cat = json('src/marketplace/data/catalogue.json'), ops = json('src/marketplace/data/operations.json')
const MK = { catalogue: cat, operations: ops }
const MEDIA_JSON = json('src/creator/data/media-import.json')
const MEDIA = new Map(MEDIA_JSON.assets.map(a => [a.assetId, a]))
const convert = (media = MEDIA, src = SRC) => convertFounder(src, { operations: ops, media, sourceSha256: createHash('sha256').update(JSON.stringify(src)).digest('hex') })
const FX = convert()
const errors = (fx, mk = MK) => validateCreatorFixtures(fx, mk).filter(i => i.level === 'error')
const codes = (fx, mk) => [...new Set(errors(fx, mk).map(e => e.code))]
const min = iso => (Date.parse(iso) - Date.parse(SNAPSHOT)) / 60000
const sum = (rows, k) => rows.reduce((n, r) => n + r[k], 0)

// ---- the founder source: preserved, authoritative, not the legacy synthetic set ----
ck('founder JSON is the unmodified package file (canonical hash of the parsed content)', createHash('sha256').update(JSON.stringify(SRC)).digest('hex') === '631537b5d2da0ec4d62bed0df03046a64493c7166566fe8ca6a9e9c50a85b4b6')
ck('founder package counts match its README (8 / 16 / 8 / 35 / 35 / 85 / 6 / 29 / 51 / 15 / 5 / 6 / 8 / 2 / 297 / 524 / 422 / 18)', [SRC.creators.length, SRC.social_identities.length, SRC.applications.length, SRC.promotions.length, SRC.promotion_revisions.length, SRC.registered_targets.length, SRC.external_contacts.length, SRC.consents.length, SRC.asset_manifest.length, SRC.creator_follows.length, SRC.promotion_likes.length, SRC.promotion_saves.length, SRC.notifications.length, SRC.moderation_cases.length, SRC.profile_daily.length, SRC.promotion_daily.length, SRC.seller_referral_daily.length, SRC.scenarios.length].join() === '8,16,8,35,35,85,6,29,51,15,5,6,8,2,297,524,422,18')
const legacy = json('docs/references/creator/legacy-synthetic/Adulis_Creator_Demo_Fixtures.json')
ck('the previous synthetic set is kept as legacy-synthetic and differs from the founder file (CRT-xx / PRM-xxx, not CRE-xx)', legacy.creators[0].creator_id === 'CRT-01' && SRC.creators[0].creator_id === 'CRE-01' && JSON.stringify(legacy) !== JSON.stringify(SRC))

// ---- converter: deterministic, runtime copy == converter output ----
const runtime = json('src/creator/data/fixtures.json'), manifest = json('src/creator/data/asset-manifest.json')
ck('the converter is deterministic (two runs, identical output)', JSON.stringify(convert()) === JSON.stringify(convert()))
ck('runtime fixtures.json equals convertFounder(founder JSON, committed media-import.json) byte for byte', JSON.stringify(runtime) === JSON.stringify(FX))
ck('asset manifest = creatorAssetManifest(fixture, media) and records the source and fixtures hashes', JSON.stringify(manifest.entries) === JSON.stringify(creatorAssetManifest(FX, MEDIA)) && manifest.fixtures_sha256 === createHash('sha256').update(JSON.stringify(FX)).digest('hex') && manifest.source_sha256 === FX.metadata.founder.source_sha256)
ck('every derivation the converter makes is documented in DERIVATIONS', DERIVATIONS.length >= 14 && DERIVATIONS.every(d => d.length > 20))
ck('runtime module loads the marketplace Creator dataset in Node', CREATOR_DATA?.creators.length === 8 && CREATOR_DATA.promotions.length === 35)

// ---- identities preserved ----
ck('Creator ids CRE-01..08, Account ids AC-CRE-xx, and the existing Signal Room Owner Account for Nahom (CRE-02, DS-19)', FX.creators.map(c => c.creator_id).join() === SRC.creators.map(c => c.creator_id).join() && FX.creators.map(c => c.account_id).join() === SRC.creators.map(c => c.account_id).join() && FX.creators[1].account_id === 'AC-DS-19-TM01' && FX.accounts.find(a => a.account_id === 'AC-DS-19-TM01').source === 'operations.team_members' && ops.team_members.find(m => m.account_id === 'AC-DS-19-TM01').seller_id === 'DS-19' && cat.sellers.find(s => s.seller_id === 'DS-19').name === 'Signal Room')
ck('Promotion ids CRE-xx-PRyy, public slugs, titles, descriptions, disclosure, pins and revision numbers are the founder values', SRC.promotions.every(p => { const q = FX.promotions.find(x => x.promotion_id === p.promotion_id), r = SRC.promotion_revisions.find(x => x.revision_id === p.active_revision_id), v = FX.promotion_revisions.find(x => x.promotion_id === p.promotion_id); return q && q.public_slug === p.public_slug && q.pin_rank === p.pin_rank && q.creator_id === p.creator_id && v.title === r.title && v.description === r.description && v.disclosure === r.disclosure && v.revision_no === r.revision_no && r.revision_id === `${p.promotion_id}-R${String(r.revision_no).padStart(2, '0')}` }))
ck('social identities (16): ids, SIM subjects, handles, follower counts and statuses unchanged', SRC.social_identities.every(l => { const q = FX.social_links.find(x => x.link_id === l.link_id); return q && q.provider_subject_id === l.stable_subject_id && q.handle === l.handle && q.follower_snapshot.count === l.followers_snapshot && q.status === l.status && q.provider === l.provider && q.simulated === true }) && FX.social_links.length === 16)
ck('applications (8): founder status, reviewer mapped to a Founder Operator, decision note kept as the reason', SRC.applications.every(a => { const q = FX.applications.find(x => x.application_id === a.application_id); return q && q.status === a.status && q.threshold_snapshot === a.threshold_snapshot && (a.reviewed_at === null ? q.decision === null : q.decision.reason === a.decision_note && q.decision.operator_id === 'OP-FO-01') }))
ck('registered targets (85): every founder row is a typed target of its revision, in order, and belongs to the consent Seller', (() => {
  const rows = SRC.registered_targets, byRev = new Map()
  for (const r of rows) byRev.set(r.revision_id, [...(byRev.get(r.revision_id) ?? []), r])
  return FX.promotion_revisions.reduce((n, r) => n + (r.registered?.targets.length ?? 0), 0) === 85 && SRC.promotion_revisions.every(r => { const v = FX.promotion_revisions.find(x => x.promotion_id === r.promotion_id); const t = byRev.get(r.revision_id) ?? []; return !t.length || (v.registered.targets.map(x => `${x.type}:${x.id}`).join() === t.map(x => `${x.target_type}:${x.target_id}`).join() && t.every(x => x.seller_id === v.registered.seller_id)) })
})())
ck('every Seller / Product / Scene / Buyer / Collection the dataset names exists in the marketplace data', (() => {
  const ids = new Set([...cat.sellers.map(s => s.seller_id), ...cat.products.map(p => p.product_id), ...cat.scenes.map(s => s.scene_id), ...ops.buyers.map(b => b.buyer_id), ...ops.collections.map(c => c.collection_id)])
  return [...FX.promotion_revisions.flatMap(r => r.registered ? [r.registered.seller_id, ...r.registered.targets.map(t => t.id)] : []), ...FX.follows.map(f => f.buyer_id), ...FX.likes.map(l => l.buyer_id), ...FX.saves.flatMap(s => [s.buyer_id, s.collection_id])].every(id => ids.has(id))
})())
ck('external contacts (6): founder names, .invalid websites and the Seller-less disclaimer; no registered ids', FX.promotion_revisions.filter(r => r.external).length === 6 && SRC.external_contacts.every(e => { const v = FX.promotion_revisions.find(x => x.promotion_id === SRC.promotion_revisions.find(r => r.revision_id === e.revision_id).promotion_id); return v.external.business_name === e.business_name && v.external.website === e.website && v.external.phones.length === 0 && /\.invalid(\/|$)/.test(v.external.website) && e.disclaimer === 'Seller doesn’t have an account on Adulis.' && e.contact_value_status === 'NON_ROUTABLE_SIMULATION_ONLY' }))
ck('consents: 26 records (3 NOT_REQUESTED drafts have none), founder statuses and windows, decided only by a Seller Owner in the Seller context', FX.consents.length === 26 && SRC.consents.filter(c => c.status !== 'NOT_REQUESTED').every(c => { const q = FX.consents.find(x => x.consent_id === c.consent_id); return q && q.status === c.status && q.seller_id === c.seller_id && q.targets.map(t => t.id).sort().join() === [...c.target_ids].sort().join() && (q.decision_context === null || q.decision_context === 'SELLER') }) && FX.consents.filter(c => c.status === 'APPROVED').every(c => c.decision_context === 'SELLER' && ops.team_members.find(m => m.member_id === c.decision_actor).relationship_type === 'OWNERSHIP'))
ck('Buyer follows (15), Promotion likes (5), saves (6) are the founder rows; saves land in the Buyer default Collection', FX.follows.length === 15 && FX.likes.length === 5 && FX.saves.length === 6 && SRC.creator_follows.every(f => FX.follows.some(x => x.buyer_id === f.buyer_id && x.creator_id === f.creator_id)) && FX.saves.every(s => ops.collections.find(c => c.collection_id === s.collection_id).is_default))
ck('moderation: CRE-CASE-01 (open temporary suppression of CRE-08-PR02), CRE-CASE-02 (actioned suspension of CRE-08) and the derived CRE-CASE-03 revocation record', FX.moderation_cases.map(c => c.case_id).join() === 'CRE-CASE-01,CRE-CASE-02,CRE-CASE-03' && FX.moderation_cases[0].status === 'OPEN' && FX.moderation_cases[0].outcome === 'TEMPORARY_SUPPRESSION' && FX.moderation_cases[1].outcome === 'SUSPEND_CREATOR' && FX.moderation_cases[2].reason === 'CONSENT_REVOCATION' && /DERIVED/.test(FX.moderation_cases[2].note))
ck('notifications (8) and the 18 scenarios are carried', FX.notifications.length === 8 && FX.scenarios.length === 18 && FX.scenarios.map(s => s.id).join() === SRC.scenarios.map(s => s.id).join())
ck('policy: the founder policy (25,000, ONE_VERIFIED_PROVIDER) is the prototype policy and is kept verbatim in the metadata', FX.admission_policies.length === 1 && FX.admission_policies[0].policy_version === 'creator-demo-v1' && FX.admission_policies[0].follower_threshold === 25000 && FX.admission_policies[0].qualifying_method === 'ONE_VERIFIED_PROVIDER' && JSON.stringify(FX.metadata.founder.policy) === JSON.stringify(SRC.policy))

// ---- time: ONE common delta, intervals preserved ----
const delta = (Date.parse(SNAPSHOT) - Date.parse(SRC.metadata.anchor_utc))
ck('timestamps: one common delta (anchor 2026-12-02T09:00Z -> the prototype snapshot, -7,320 minutes), recorded in the metadata', FX.metadata.founder.rebase_delta_minutes === delta / 60000 && delta / 60000 === -7320)
ck('every Promotion start/expiry, Creator approval and consent window moved by exactly that delta (intervals and consent scope preserved)', SRC.promotions.every(p => { const q = FX.promotions.find(x => x.promotion_id === p.promotion_id); return Date.parse(q.start_at) === Date.parse(p.start_at) + delta && (p.expires_at === null ? q.expires_at === null : Date.parse(q.expires_at) === Date.parse(p.expires_at) + delta) }) && SRC.creators.filter(c => c.approved_at).every(c => Date.parse(FX.creators.find(x => x.creator_id === c.creator_id).approved_at) === Date.parse(c.approved_at) + delta) && SRC.consents.filter(c => c.status !== 'NOT_REQUESTED').every(c => { const q = FX.consents.find(x => x.consent_id === c.consent_id); return Date.parse(q.agreed_from) === Date.parse(c.agreed_start_at) + delta && (c.agreed_expires_at === null ? q.agreed_until === null : Date.parse(q.agreed_until) === Date.parse(c.agreed_expires_at) + delta) }))
ck('the shifted clock keeps behaviour sensible: nothing is dated after the snapshot except the scheduled starts and open windows', FX.creators.every(c => !c.approved_at || min(c.approved_at) <= 0) && FX.notifications.every(n => min(n.created_at) <= 0) && FX.promotions.filter(p => min(p.start_at) > 0).map(p => p.promotion_id).sort().join() === 'CRE-01-PR03,CRE-02-PR04,CRE-03-PR04')

// ---- validator on the converted fixture ----
const all = validateCreatorFixtures(FX, MK)
ck('validator: 0 errors and 0 gaps on the fixture with all 51 images validated', all.length === 0, all.slice(0, 5))

// ---- analytics: totals preserved, labelled synthetic ----
const A = FX.analytics
ck('analytics: weekly totals equal the founder daily totals (views, Product / Scene clicks, Seller arrivals, contact taps, profile visits)', sum(A.promotion_weekly, 'detail_views') === sum(SRC.promotion_daily, 'views') && sum(A.promotion_weekly, 'product_clicks') === sum(SRC.promotion_daily, 'product_clicks') && sum(A.promotion_weekly, 'scene_clicks') === sum(SRC.promotion_daily, 'scene_clicks') && sum(A.promotion_weekly, 'seller_arrivals') === sum(SRC.promotion_daily, 'seller_arrivals') && sum(A.promotion_weekly, 'phone_taps') + sum(A.promotion_weekly, 'website_taps') === sum(SRC.promotion_daily, 'phone_taps') + sum(SRC.promotion_daily, 'website_taps') && sum(A.creator_weekly, 'profile_visits') === sum(SRC.profile_daily, 'profile_visits'))
ck('analytics: the founder Seller referral rows mirror the registered promotion rows exactly (so they are derived, not carried)', SRC.seller_referral_daily.length === SRC.promotion_daily.filter(r => SRC.promotion_revisions.find(x => x.revision_id === r.revision_id).target_kind === 'REGISTERED_SELLER').length && SRC.seller_referral_daily.every(s => { const p = SRC.promotion_daily.find(r => r.promotion_id === s.promotion_id && r.report_date === s.report_date); return p && p.product_clicks === s.product_clicks && p.scene_clicks === s.scene_clicks && p.seller_arrivals === s.seller_arrivals }))
ck('analytics labelled SYNTHETIC on the dataset and every row', /SYNTHETIC/.test(A.label) && [...A.promotion_weekly, ...A.creator_weekly].every(r => r.synthetic === true))

// ---- states the founder scenarios intend (derived by the canonical rules at the snapshot) ----
const W = mk => worldFromMarketplace(mk.catalogue, mk.operations.team_members)
const cr = (id, fx = FX) => fx.creators.find(c => c.creator_id === id)
const promo = (fx, id) => fx.promotions.find(p => p.promotion_id === id)
const rev = (fx, id, no = 1) => fx.promotion_revisions.find(r => r.promotion_id === id && r.revision_no === no)
const inputs = (fx, id) => { const p = promo(fx, id); return { promotion: p, creator: cr(p.creator_id, fx), revisions: fx.promotion_revisions.filter(r => r.promotion_id === id), consents: fx.consents.filter(c => c.promotion_id === id) } }
const st = (id, now = 0, mk = MK, fx = FX) => promotionStatus(W(mk), inputs(fx, id), now)
ck('every Promotion\'s recorded state equals the canonical derived state; ACTIVE ones are public, none of the others is', FX.promotions.every(p => { const s = st(p.promotion_id); return s.state === p.state && s.public === (p.state === 'ACTIVE') }))
ck('all 19 intended-ACTIVE Promotions are ACTIVE and public once their images are valid', SRC.promotions.filter(p => p.intended_state === 'ACTIVE').length === 19 && SRC.promotions.filter(p => p.intended_state === 'ACTIVE').every(p => st(p.promotion_id).public))
ck('founder intended states are reproduced for every non-ACTIVE Promotion', SRC.promotions.filter(p => p.intended_state !== 'ACTIVE').every(p => st(p.promotion_id).state === p.intended_state))
{ // MEDIA READINESS: no images -> no public Promotion (CRE-QA-15)
  const none = convert(new Map())
  const issues = validateCreatorFixtures(none, MK)
  ck('no media at all: the converted dataset still validates (0 errors) and reports one media gap', issues.filter(i => i.level === 'error').length === 0 && issues.some(i => i.code === 'creator-media'), issues.slice(0, 3))
  ck('no media at all: none of the 19 intended-ACTIVE Promotions is public (PRIVATE / MEDIA_UNAVAILABLE); manifest slots are placeholders', none.promotions.filter(p => p.state === 'ACTIVE').length === 0 && SRC.promotions.filter(p => p.intended_state === 'ACTIVE').every(p => { const q = st(p.promotion_id, 0, MK, none); return q.state === 'PRIVATE' && q.reasons.includes('MEDIA_UNAVAILABLE') && !q.public }) && creatorAssetManifest(none).every(a => a.availability === 'placeholder' && a.path === null))
  const bad = new Map(MEDIA); bad.set('CRE-01-PR01-IMG02', { ...MEDIA.get('CRE-01-PR01-IMG02'), status: 'invalid' })
  const partial = convert(bad)
  ck('one invalid image of a two-image Promotion keeps that whole Promotion non-public, others unaffected', partial.promotions.find(p => p.promotion_id === 'CRE-01-PR01').state === 'PRIVATE' && partial.promotions.find(p => p.promotion_id === 'CRE-01-PR02').state === 'ACTIVE' && errors(partial).length === 0)
}

// ---- media: manifest of the 51 supplied photographs ----
const entries = CREATOR_ASSETS
ck('asset manifest: 51 slots = 8 portraits + 43 Promotion images, all available, ids from the founder asset_manifest', entries.length === 51 && entries.filter(a => a.role === 'creator-portrait').length === 8 && entries.filter(a => a.role === 'promotion-image').length === 43 && entries.every(a => a.availability === 'available') && SRC.asset_manifest.every(m => entries.some(a => a.assetId === m.asset_id && a.entityId === m.entity_id && a.ordinal === m.ordinal)))
ck('asset manifest: validated metadata only (sha256, bytes, size, revision, source file), local-only rights, factual alt text, no bytes', entries.every(a => /^[0-9a-f]{64}$/.test(a.sha256) && a.bytes > 100000 && a.width > 0 && a.height > 0 && a.thumbWidth > 0 && a.revision === a.sha256.slice(0, 8) && a.rights === 'FOUNDER_SUPPLIED_LOCAL_ONLY' && a.founderRights === 'UNVERIFIED_INTERNAL_ONLY' && a.alt.trim().length > 10 && a.format === 'png' && a.sourceFile.startsWith('incoming-assets/CRE-')) && new Set(entries.map(a => a.sha256)).size === 51)
ck('derivatives: portraits <= 640, Promotion images <= 1280 long edge, thumbs smaller, ids and revision in every runtime path, Creator folder tree, none of the Seller assets', entries.every(a => Math.max(a.width, a.height) <= (a.role === 'creator-portrait' ? 640 : 1280) && Math.max(a.thumbWidth, a.thumbHeight) < Math.max(a.width, a.height) && a.path.startsWith(`/demo-assets/marketplace/creators/${a.entityId.slice(0, 6)}/${a.role === 'creator-portrait' ? 'profile' : 'promotions'}/`) && a.path.includes(a.revision) && a.thumb.endsWith('-thumb.webp') && a.path.endsWith('.webp')) && new Set(entries.map(a => a.path)).size === 51)
ck('resolver: creatorImageUrl returns the full path or the thumb, null for an unknown or in-app slot (labelled placeholder)', creatorImageUrl('CRE-01-AVATAR') === entries.find(a => a.assetId === 'CRE-01-AVATAR').path && creatorImageUrl('CRE-01-AVATAR', 'thumb') === entries.find(a => a.assetId === 'CRE-01-AVATAR').thumb && creatorImageUrl('CRA-PRM-001-1-1') === null && creatorImageUrl('CRE-09-PORTRAIT') === null)
ck('every Promotion image slot of the fixture has a manifest entry (and no portrait is missing one)', FX.promotion_revisions.every(r => r.images.every(i => entries.some(a => a.assetId === i.asset_id && a.entityId === r.promotion_id))) && FX.creators.every(c => entries.some(a => a.assetId === c.portrait_asset_id)))

// ---- media binding rules (synthetic files, no founder file needed) ----
{
  const plan = [
    { asset_id: 'A-AV', creator_id: 'CRE-01', entity_id: 'CRE-01', role: 'CREATOR_AVATAR', ordinal: 1, path: 'CRE-01-Amira/profile/CRE-01.webp', aspect_ratio: '1:1', rights: 'X' },
    { asset_id: 'A-1', creator_id: 'CRE-01', entity_id: 'CRE-01-PR01', role: 'PROMOTION_IMAGE', ordinal: 1, path: 'CRE-01-Amira/promotions/CRE-01-PR01-01.webp', aspect_ratio: '4:5', rights: 'X' },
    { asset_id: 'A-2', creator_id: 'CRE-01', entity_id: 'CRE-01-PR01', role: 'PROMOTION_IMAGE', ordinal: 2, path: 'CRE-01-Amira/promotions/CRE-01-PR01-02.webp', aspect_ratio: '4:5', rights: 'X' },
    { asset_id: 'A-3', creator_id: 'CRE-01', entity_id: 'CRE-01-PR02', role: 'PROMOTION_IMAGE', ordinal: 1, path: 'CRE-01-Amira/promotions/CRE-01-PR02-01.webp', aspect_ratio: '4:5', rights: 'X' },
  ]
  const file = (rel, over = {}) => ({ rel, size: 1000, sha256: createHash('sha256').update(rel).digest('hex'), sniffed: 'png', decoded: { ok: true, format: 'png', width: 1122, height: 1402 }, ...over })
  const good = [file('CRE-01-Amira/profile/CRE-01.png', { decoded: { ok: true, width: 1254, height: 1254 } }), file('CRE-01-Amira/promotions/CRE-01-PR01-01.png'), file('CRE-01-Amira/promotions/CRE-01-PR01-02.png')]
  let b = bindMedia(plan, good)
  ck('binding: .png files resolve the planned .webp paths by exact id; a slot without a file is missing; counts add up', b.assets.filter(a => a.status === 'available').length === 3 && b.assets[3].status === 'missing' && b.counts.planned === 4 && b.counts.valid === 3 && b.counts.missing === 1 && b.counts.extras === 0 && b.assets[0].note?.includes('.png'), b)
  b = bindMedia(plan, [...good, file('CRE-01-Amira/promotions/CRE-01-PR09-01.png')])
  ck('binding: an extra file with no slot is reported, never bound', b.counts.extras === 1 && b.extras[0].file.endsWith('CRE-01-PR09-01.png'))
  b = bindMedia(plan, [good[0], file('CRE-01-Amira/promotions/CRE-01-PR01-01.png', { sniffed: 'jpeg' }), good[2]])
  ck('binding: an extension that lies about the bytes (.png holding JPEG) is invalid, not trusted', b.assets[1].status === 'invalid' && b.assets[1].issues.some(i => i.startsWith('format:')))
  b = bindMedia(plan, [good[0], file('CRE-01-Amira/promotions/CRE-01-PR01-01.png', { decoded: { ok: false, error: 'truncated' } }), good[2]])
  ck('binding: an unreadable file is invalid with the decoder message', b.assets[1].status === 'invalid' && b.assets[1].issues.some(i => i.startsWith('unreadable:')))
  b = bindMedia(plan, [good[0], file('CRE-01-Amira/promotions/CRE-01-PR01-01.png', { decoded: { ok: true, width: 1400, height: 1000 } }), good[2]])
  ck('binding: an image whose aspect ratio is not the manifest ratio is invalid', b.assets[1].status === 'invalid' && b.assets[1].issues.some(i => i.startsWith('aspect:')))
  b = bindMedia(plan, [good[0], file('CRE-01-Amira/promotions/CRE-01-PR01-01.png', { decoded: { ok: true, width: 300, height: 375 } }), good[2]])
  ck('binding: a too-small image is invalid', b.assets[1].status === 'invalid' && b.assets[1].issues.some(i => i.startsWith('too small:')))
  b = bindMedia(plan, [good[0], good[1], { ...good[2], sha256: good[1].sha256 }])
  ck('binding: identical bytes in two slots are flagged as a duplicate (the second is invalid)', b.counts.duplicates === 1 && b.assets[2].status === 'invalid' && b.assets[1].status === 'available')
  b = bindMedia(plan, [good[0], file('CRE-01-Amira/promotions/CRE-01-PR01-01.png'), file('CRE-01-Amira/promotions/CRE-01-PR01-01.jpg'), good[2]])
  ck('binding: two files for one planned path are ambiguous, never guessed', b.assets[1].status === 'invalid' && b.assets[1].issues.some(i => i.startsWith('ambiguous:')))
  ck('binding: the file name must carry the manifest\'s Creator, Promotion and ordinal (no numeric-suffix matching)', nameCheck({ ...plan[2], path: 'x/CRE-01-PR01-01.webp' }) === 'file name ordinal 01 differs from the manifest ordinal 2' && nameCheck({ ...plan[1], path: 'x/CRE-02-PR01-01.webp' })?.includes('differs from creator') && nameCheck(plan[1]) === null && nameCheck({ ...plan[0], path: 'x/CRE-01-PR01-01.webp' }) !== null)
  ck('magic bytes decide the format: PNG, JPEG, WebP, GIF, unknown', sniffFormat(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0])) === 'png' && sniffFormat(Buffer.from([0xff, 0xd8, 0xff, 0xe0])) === 'jpeg' && sniffFormat(Buffer.from('RIFFxxxxWEBP')) === 'webp' && sniffFormat(Buffer.from('GIF89a')) === 'gif' && sniffFormat(Buffer.from('hello world!')) === 'unknown')
  const n = derivativeNames({ role: 'promotion-image', creatorId: 'CRE-01', plannedPath: plan[1].path }, 'a'.repeat(64))
  ck('derivative names carry the canonical id and the revision (a replaced photograph never serves a stale file)', n.path === '/demo-assets/marketplace/creators/CRE-01/promotions/CRE-01-PR01-01-aaaaaaaa.webp' && n.thumb.endsWith('-aaaaaaaa-thumb.webp'))
}

// ---- validator catches each broken invariant ----
const mutate = (label, code, fn, mk) => { const fx = clone(FX); const m = mk ? clone(mk) : undefined; fn(fx, m); const got = codes(fx, m ?? MK); ck(`validator rejects: ${label} (${code})`, got.includes(code), got) }
mutate('mixed-Seller targets', 'registered-target', fx => rev(fx, 'CRE-01-PR01').registered.targets.push({ type: 'PRODUCT', id: 'DS-02-P01' }))
mutate('a registered Promotion without targets', 'registered-target', fx => { rev(fx, 'CRE-01-PR02').registered.targets = [] })
mutate('an unknown Product target', 'registered-target', fx => { rev(fx, 'CRE-01-PR02').registered.targets[0].id = 'DS-01-P99' })
mutate('registered and external at once', 'one-business', fx => { rev(fx, 'CRE-01-PR02').external = clone(rev(fx, 'CRE-01-PR06').external) })
mutate('a registered foreign key inside an external reference', 'external-business', fx => { rev(fx, 'CRE-01-PR06').external.seller_id = 'DS-01' })
mutate('a registered Product id hidden in external text', 'external-business', fx => { rev(fx, 'CRE-02-PR05').external.address = 'Next to DS-17-P02' })
mutate('three external phone numbers', 'external-business', fx => { rev(fx, 'CRE-01-PR06').external.phones = ['+251 000 410 101', '+251 000 410 102', '+251 000 410 103'] })
mutate('a non-https external link', 'external-business', fx => { rev(fx, 'CRE-03-PR05').external.website = 'http://example.invalid/x' })
mutate('a dialable-looking phone number', 'fixture-safety', fx => { rev(fx, 'CRE-04-PR04').external.phones = ['+251 911 234 567'] })
mutate('a routable external website', 'fixture-safety', fx => { rev(fx, 'CRE-04-PR04').external.website = 'https://real-business.com/page' })
mutate('an external business named like an ACTIVE registered Seller', 'external-business', fx => { rev(fx, 'CRE-01-PR06').external.business_name = 'Signal Room' })
mutate('one provider identity on two Accounts', 'provider-identity-collision', fx => { fx.social_links.find(l => l.link_id === 'CRE-07-TIKTOK').provider_subject_id = 'sim-cre-03-tiktok' })
mutate('a non-simulated provider subject', 'simulated-provider', fx => { fx.social_links[0].provider_subject_id = 'tt-9912345' })
mutate('permanent flag with an expiry', 'permanent', fx => { promo(fx, 'CRE-01-PR02').permanent = true })
mutate('a recorded state the rules do not derive', 'state-consistency', fx => { promo(fx, 'CRE-01-PR05').state = 'ACTIVE'; promo(fx, 'CRE-01-PR05').private_reason = null })
mutate('an ACTIVE Promotion whose image is not READY', 'state-consistency', fx => { rev(fx, 'CRE-01-PR02').images[0].status = 'PROCESSING'; rev(fx, 'CRE-01-PR02').content_hash = '00000000' })
mutate('an edited published revision', 'immutable-revision', fx => { rev(fx, 'CRE-03-PR01').title = 'Edited after publication' })
mutate('an image that is not a founder asset id', 'images', fx => { rev(fx, 'CRE-03-PR01').images[0].asset_id = 'CRA-CRE-03-PR01-1-1' })
mutate('self-approval', 'self-approval', fx => { fx.operators[0].account_id = 'AC-CRE-01' })
mutate('a stale approval', 'stale-decision', fx => { fx.applications.find(a => a.creator_id === 'CRE-01').decision.reviewed_revision = 0 })
mutate('approval below the threshold (24,999)', 'approval', fx => { fx.social_links.find(l => l.link_id === 'CRE-04-TIKTOK').follower_snapshot.count = 24999 })
mutate('a consent decided by a non-Owner team member', 'consent-actor', fx => { fx.consents.find(c => c.consent_id === 'CRE-01-PR01-CONSENT').decision_actor = 'DS-01-TM02' })
mutate('a consent decided in the Creator context', 'consent-actor', fx => { fx.consents.find(c => c.consent_id === 'CRE-01-PR02-CONSENT').decision_context = 'CREATOR' })
mutate('consent scope not matching the revision targets', 'consent-scope', fx => { fx.consents.find(c => c.consent_id === 'CRE-01-PR03-CONSENT').targets.pop() })
mutate('a Seller-owner Creator not disclosing self-promotion', 'disclosure', fx => { rev(fx, 'CRE-02-PR01').disclosure = 'INDEPENDENT' })
mutate('two Creator profiles on one Account', 'one-profile-per-account', fx => { fx.creators.find(c => c.creator_id === 'CRE-07').account_id = 'AC-CRE-01' })
mutate('a never-approved Creator with a published Promotion', 'creator-not-approved', fx => { promo(fx, 'CRE-01-PR01').creator_id = 'CRE-07' })
mutate('an unlabelled analytics row', 'analytics', fx => { fx.analytics.promotion_weekly[0].synthetic = false })
mutate('Seller referral credit on an external business Promotion', 'analytics', fx => { fx.analytics.promotion_weekly.find(r => r.promotion_id === 'CRE-01-PR06').seller_arrivals = 3 })
mutate('a Like on a never-public Promotion', 'like', fx => fx.likes.push({ buyer_id: 'BY-01', promotion_id: 'CRE-06-PR01', at: '2026-11-26T20:00:00+03:00' }))
mutate('a Save into another Buyer\'s Collection', 'save', fx => { fx.saves[0].collection_id = 'BY-02-COL-01' })
mutate('a forged referral context accepted', 'referral-context', fx => { fx.referral_contexts.find(r => r.referral_context_id === 'RC-003').expected = 'VALID' })
mutate('a notification of another Creator\'s Promotion', 'notification', fx => { fx.notifications[0].promotion_id = 'CRE-02-PR01' })
mutate('stock returning without explicit revalidation', 'private-reason', (fx, mk) => { mk.catalogue.products.find(p => p.product_id === 'DS-01-P06').stock = 4 }, MK)

// ---- pure rules ----
const policy = FX.admission_policies[0]
const link = (count, status = 'VERIFIED', provider = 'TIKTOK') => ({ provider, status, follower_snapshot: { count } })
ck('threshold: 24,999 fails, 25,000 passes (one verified provider identity)', !meetsThreshold(policy, [link(24999)]) && meetsThreshold(policy, [link(25000)]))
ck('threshold on the founder links: CRE-06 (25,000) qualifies, CRE-07 (24,999 + a pending 21,000) does not, CRE-04 qualifies on TikTok only', meetsThreshold(policy, FX.social_links.filter(l => l.creator_id === 'CRE-06')) && !meetsThreshold(policy, FX.social_links.filter(l => l.creator_id === 'CRE-07')) && meetsThreshold(policy, FX.social_links.filter(l => l.creator_id === 'CRE-04')))
ck('threshold: followers are never summed across accounts (CPD-002)', !meetsThreshold(policy, [link(20000), link(10000, 'VERIFIED', 'INSTAGRAM')]) && !meetsThreshold(policy, FX.social_links.filter(l => l.creator_id === 'CRE-07').map(l => ({ ...l, status: 'VERIFIED' }))))
ck('threshold: an unverified or reauth-required link does not count', !meetsThreshold(policy, [link(90000, 'REAUTH_REQUIRED'), link(90000, 'PENDING')]))
ck('identity is provider + stable subject, not the handle', identityConflicts([{ provider: 'TIKTOK', provider_subject_id: 'A', account_id: 'X', handle: '@a' }, { provider: 'TIKTOK', provider_subject_id: 'B', account_id: 'Y', handle: '@a' }]).length === 0 && identityConflicts([{ provider: 'TIKTOK', provider_subject_id: 'A', account_id: 'X', handle: '@a' }, { provider: 'TIKTOK', provider_subject_id: 'A', account_id: 'Y', handle: '@b' }]).length === 1)
ck('pending applicant (CRE-06): drafts yes, publication / badge / partnership request no', creatorCan('AC-CRE-06', cr('CRE-06'), 'CREATE_DRAFT_PROMOTION').allowed && ['PUBLISH_PROMOTION', 'SHOW_BADGE', 'REQUEST_PARTNERSHIP', 'PUBLIC_PROFILE'].every(a => creatorCan('AC-CRE-06', cr('CRE-06'), a).code === 'CREATOR_NOT_APPROVED'))
ck('approved Creator publishes; suspended (CRE-08) cannot but keeps history access', creatorCan('AC-CRE-01', cr('CRE-01'), 'PUBLISH_PROMOTION').allowed && creatorCan('AC-CRE-08', cr('CRE-08'), 'PUBLISH_PROMOTION').code === 'CREATOR_SUSPENDED' && creatorCan('AC-CRE-08', cr('CRE-08'), 'VIEW_HISTORY').allowed)
ck('another Account cannot act as the Creator; no Creator ever decides a partnership', creatorCan('AC-CRE-03', cr('CRE-01'), 'PUBLISH_PROMOTION').code === 'NOT_OWNER' && creatorCan('AC-DS-19-TM01', cr('CRE-02'), 'DECIDE_PARTNERSHIP').code === 'WRONG_CONTEXT')
const owner19 = ops.team_members.find(m => m.member_id === 'DS-19-TM01'), team19 = ops.team_members.find(m => m.seller_id === 'DS-19' && m.relationship_type === 'TEAM')
ck('Nahom decides his own self-promotion only from the Seller context, as Owner of Signal Room (DS-19); a team member never', canDecideConsent(owner19, 'SELLER', { seller_id: 'DS-19' }) && !canDecideConsent(owner19, 'CREATOR', { seller_id: 'DS-19' }) && !canDecideConsent(team19, 'SELLER', { seller_id: 'DS-19' }) && !canDecideConsent(owner19, 'SELLER', { seller_id: 'DS-17' }))

const p3 = promo(FX, 'CRE-01-PR03'), p2 = promo(FX, 'CRE-01-PR02')
ck('future start is SCHEDULED and not public; at the start minute it is ACTIVE', st('CRE-01-PR03').state === 'SCHEDULED' && !st('CRE-01-PR03').public && st('CRE-01-PR03', min(p3.start_at)).state === 'ACTIVE')
ck('exact expiry: ACTIVE one minute before, EXPIRED at the instant', st('CRE-01-PR02', min(p2.expires_at) - 1).state === 'ACTIVE' && st('CRE-01-PR02', min(p2.expires_at)).state === 'EXPIRED')
ck('permanent (expires_at null) is still ACTIVE ten years later', promo(FX, 'CRE-01-PR01').expires_at === null && st('CRE-01-PR01', 10 * 365 * 1440).state === 'ACTIVE')
const withMk = fn => { const m = clone(MK); fn(m); return m }
const outOfStock = withMk(m => { m.catalogue.products.find(p => p.product_id === 'DS-01-P01').stock = 0 })
ck('stock loss on ONE tagged Product makes the whole Promotion PRIVATE (strict any-target, CPD-013)', st('CRE-01-PR01', 0, outOfStock).state === 'PRIVATE' && st('CRE-01-PR01', 0, outOfStock).reasons.includes('TARGET_OUT_OF_STOCK'))
ck('a private linked Scene suppresses the Promotion', st('CRE-02-PR02', 0, withMk(m => { m.catalogue.scenes.find(s => s.scene_id === 'DS-17-S02').visibility = 'PRIVATE' })).reasons.includes('SCENE_PRIVATE'))
ck('a suspended Seller suppresses its registered Promotions', st('CRE-05-PR01', 0, withMk(m => { m.catalogue.sellers.find(s => s.seller_id === 'DS-08').lifecycle = 'SUSPENDED' })).reasons.includes('SELLER_INELIGIBLE'))
ck('a Scene target is judged by the Scene, not by the stock of its Products', (() => { const fx = clone(FX); rev(fx, 'CRE-01-PR01').registered.targets = [{ type: 'SCENE', id: 'DS-01-S01' }]; fx.consents.find(c => c.promotion_id === 'CRE-01-PR01').targets = [{ type: 'SCENE', id: 'DS-01-S01' }]; return promotionStatus(W(outOfStock), inputs(fx, 'CRE-01-PR01'), 0).state === 'ACTIVE' })())
ck('revoked consent makes a registered Promotion PRIVATE (CONSENT_INVALID)', (() => { const fx = clone(FX); fx.consents.find(c => c.consent_id === 'CRE-01-PR01-CONSENT').status = 'REVOKED'; return promotionStatus(W(MK), inputs(fx, 'CRE-01-PR01'), 0).reasons.includes('CONSENT_INVALID') })())
ck('a suspended Creator\'s Promotions are not public', st('CRE-08-PR01').state === 'PRIVATE' && st('CRE-08-PR01').reasons.includes('CREATOR_INELIGIBLE'))
const restock = withMk(m => { m.catalogue.products.find(p => p.product_id === 'DS-01-P06').stock = 4 })
ck('no automatic restoration: stock back, still PRIVATE with REVALIDATION_REQUIRED', st('CRE-01-PR05', 0, restock).state === 'PRIVATE' && st('CRE-01-PR05', 0, restock).reasons.join() === 'REVALIDATION_REQUIRED')
ck('no automatic resurrection: an EXPIRED Promotion stays EXPIRED', st('CRE-01-PR07', -60 * 24 * 30).state === 'EXPIRED')
ck('external business Promotions have no inventory dependency', st('CRE-01-PR06', 0, withMk(m => { for (const p of m.catalogue.products) p.stock = 0 })).state === 'ACTIVE')
ck('restricted stays restricted (cannot self-restore)', st('CRE-08-PR02').state === 'RESTRICTED')
ck('calendar month: Jan 31 -> Feb 28, Dec -> Jan, time and offset kept', addCalendarMonth('2026-01-31T10:00:00+03:00') === '2026-02-28T10:00:00+03:00' && addCalendarMonth('2026-12-05T09:30:00+03:00') === '2027-01-05T09:30:00+03:00')
const ext = rev(FX, 'CRE-01-PR06').external
ck('contact edit cooldown: blocked at the snapshot, allowed one calendar month after the last edit; never edited = allowed', !contactEditAllowed(ext, SNAPSHOT) && contactEditAllowed(ext, addCalendarMonth(ext.last_contact_edit_at)) && contactEditAllowed({ ...ext, last_contact_edit_at: null }, SNAPSHOT))
ck('outbound links: https plain hosts only', isSafeOutboundUrl('https://merkato-tailor.example/a?b=1') && !isSafeOutboundUrl('http://x.example') && !isSafeOutboundUrl('javascript:alert(1)') && !isSafeOutboundUrl('https://user@x.example') && !isSafeOutboundUrl('https://x.example/<script>'))
const rc1 = FX.referral_contexts.find(r => r.referral_context_id === 'RC-001'), p1 = promo(FX, 'CRE-01-PR01')
ck('a valid referral context expires after its short lifetime', checkReferralContext(rc1, p1, rev(FX, 'CRE-01-PR01'), st('CRE-01-PR01'), SNAPSHOT) === 'VALID' && checkReferralContext(rc1, p1, rev(FX, 'CRE-01-PR01'), st('CRE-01-PR01'), rc1.expires_at) === 'EXPIRED_CONTEXT')

// ---- the converter fails loudly on a broken source (nothing is repaired) ----
{
  const broken = clone(SRC); broken.registered_targets = broken.registered_targets.filter(t => t.revision_id !== 'CRE-01-PR01-R01')
  let thrown = null; try { convert(MEDIA, broken) } catch (e) { thrown = e.message }
  ck('a registered revision without targets stops the conversion', /needs targets of exactly one Seller/.test(thrown ?? ''), thrown)
  const wrong = clone(SRC); wrong.promotion_revisions.find(r => r.revision_id === 'CRE-01-PR01-R01').image_asset_ids = ['CRE-01-PR02-IMG01']
  thrown = null; try { convert(MEDIA, wrong) } catch (e) { thrown = e.message }
  ck('an image id that belongs to another Promotion stops the conversion (no suffix matching)', /manifest says/.test(thrown ?? ''), thrown)
  const mixed = clone(SRC); mixed.registered_targets.find(t => t.revision_id === 'CRE-01-PR01-R01' && t.target_type === 'PRODUCT').seller_id = 'DS-02'
  thrown = null; try { convert(MEDIA, mixed) } catch (e) { thrown = e.message }
  ck('a revision whose targets name two Sellers stops the conversion', /exactly one Seller/.test(thrown ?? ''), thrown)
}

console.log(`\ncreator: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
