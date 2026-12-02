// CRE-DATA-01 (Batch 29C): writes docs/references/creator/Adulis_Creator_Demo_Fixtures.json from the compact tables below. `node tools/creator/author-fixtures.mjs`
// Deterministic: no clock, no Math.random (the synthetic analytics use a seeded mulberry32 per Promotion/Creator and week), so re-running gives the same
// bytes. Everything is FICTIONAL: people, handles, provider subjects (SIM-), posts, external businesses (.example hosts, +251 000 numbers, which no
// Ethiopian number starts with). Marketplace ids (DS-##, DS-##-P##/S##, BY-##, BY-##-COL-##, AC-DS-14-TM01) are existing records, never invented.
// After editing, run `pnpm run creator:build` (validates and writes the runtime copy under src/creator/data/).
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { revisionHash } from '../../src/creator/rules.ts'
import { SNAPSHOT } from '../../src/simulation/clock.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const OUT = process.argv[2] === '--out' ? process.argv[3] : join(root, 'docs', 'references', 'creator', 'Adulis_Creator_Demo_Fixtures.json') // --out: the unit test's determinism check
const at = (d, hm = '09:00') => `${d}T${hm}:00+03:00`
const END = d => at(d, '23:59')

// ---------- people ----------
const accounts = [
  { account_id: 'AC-CRT-01', source: 'creator-fixture', label: 'Fictional human 01 (Creator only)' },
  { account_id: 'AC-DS-14-TM01', source: 'operations.team_members', label: 'Existing Owner of DS-14 Curl Pantry; the same ordinary Account holds Creator CRT-02' },
  ...['03', '04', '05', '06', '07', '08'].map(n => ({ account_id: `AC-CRT-${n}`, source: 'creator-fixture', label: `Fictional human ${n} (Creator only)` })),
  { account_id: 'AC-OP-01', source: 'creator-fixture', label: 'Founder Operator CEO: own ordinary Account (used only to refuse self-approval)' },
  { account_id: 'AC-OP-02', source: 'creator-fixture', label: 'Founder Operator COO/CTO: own ordinary Account (used only to refuse self-approval)' },
]
const operators = [
  { operator_id: 'OP-FO-01', principal: 'FOUNDER_OPERATOR', title: 'CEO (fictional reviewer)', account_id: 'AC-OP-01' },
  { operator_id: 'OP-FO-02', principal: 'FOUNDER_OPERATOR', title: 'COO/CTO (fictional reviewer)', account_id: 'AC-OP-02' },
]
const admission_policies = [{
  policy_version: 'CRP-ET-1', market: 'Ethiopia', follower_threshold: 25000, qualifying_method: 'ONE_VERIFIED_ACCOUNT', supported_providers: ['TIKTOK', 'INSTAGRAM'],
  effective_at: at('2026-08-01', '00:00'), status: 'ACTIVE', provenance: 'PROVISIONAL prototype default: 25,000 (ADU-CRE-01 p.4, established); one verified account at or above it (CRE-D01 OPEN, proposed; CPD-002)',
}]

// id, account, handle, name, bio, state, approved, created, stateChanged, links [provider, subject, followers, status]
const C = [
  ['CRT-01', 'AC-CRT-01', '@stylenotes.demo', 'Mekdes · Style Notes', 'Workwear and occasion styling from Addis boutiques. Fictional demo Creator.', 'APPROVED', '2026-09-20', '2026-09-02', [['TIKTOK', 'SIM-TT-4810021', 48200, 'VERIFIED'], ['INSTAGRAM', 'SIM-IG-7730144', 21400, 'VERIFIED']]],
  ['CRT-02', 'AC-DS-14-TM01', '@curldiary.demo', 'Biniam · Curl Diary', 'Wash-day routines and curl care, including products from my own shop. Fictional demo Creator.', 'APPROVED', '2026-09-28', '2026-09-12', [['INSTAGRAM', 'SIM-IG-3390877', 33900, 'VERIFIED']]],
  ['CRT-03', 'AC-CRT-03', '@gadgetdesk.demo', 'Abenezer · Gadget Desk', 'Honest desk-setup and phone accessory picks. Fictional demo Creator.', 'APPROVED', '2026-09-15', '2026-08-20', [['TIKTOK', 'SIM-TT-1120045', 112000, 'VERIFIED'], ['INSTAGRAM', 'SIM-IG-0980312', 9800, 'VERIFIED']]],
  ['CRT-04', 'AC-CRT-04', '@homeandglow.demo', 'Tsion · Home & Glow', 'Calm homes, handmade objects and simple skincare. Fictional demo Creator.', 'APPROVED', '2026-10-01', '2026-09-14', [['INSTAGRAM', 'SIM-IG-3150991', 31500, 'VERIFIED'], ['TIKTOK', 'SIM-TT-2270410', 18300, 'REAUTH_REQUIRED']]],
  ['CRT-05', 'AC-CRT-05', '@littlesteps.demo', 'Kalkidan · Little Steps', 'Practical picks for toddlers and new parents. Fictional demo applicant.', 'PENDING_REVIEW', null, '2026-11-18', [['TIKTOK', 'SIM-TT-2630777', 26300, 'VERIFIED']]],
  ['CRT-06', 'AC-CRT-06', '@runclubdiary.demo', 'Ruth · Run Club Diary', 'Running kit and recovery for city runners. Fictional demo applicant.', 'NEEDS_INFORMATION', null, '2026-11-10', [['INSTAGRAM', 'SIM-IG-5512090', 25000, 'VERIFIED']]],
  ['CRT-07', 'AC-CRT-07', '@streetfits.demo', 'Henok · Street Fits', 'Street style on a budget. Fictional demo applicant.', 'REJECTED', null, '2026-10-25', [['TIKTOK', 'SIM-TT-2499901', 24999, 'VERIFIED']]],
  ['CRT-08', 'AC-CRT-08', '@scentstories.demo', 'Feven · Scent Stories', 'Fragrance notes and gifting ideas. Fictional demo Creator (suspended).', 'SUSPENDED', '2026-09-25', '2026-09-05', [['TIKTOK', 'SIM-TT-4010077', 40100, 'VERIFIED']]],
]
const stateChanged = { 'CRT-05': at('2026-11-24', '11:00'), 'CRT-06': at('2026-11-21', '15:00'), 'CRT-07': at('2026-11-05', '10:30'), 'CRT-08': at('2026-11-19', '12:00') }
const host = p => (p === 'TIKTOK' ? 'sim-tiktok.example' : 'sim-instagram.example')
const creators = [], social_links = []
for (const [id, acc, handle, name, bio, state, approved, created, links] of C) {
  creators.push({
    creator_id: id, account_id: acc, handle, public_slug: `c-${id.toLowerCase()}`, display_name: name, bio, market: 'Ethiopia', state, revision: id === 'CRT-03' ? 2 : 1,
    approved_at: approved && at(approved, '12:00'), policy_version: approved && 'CRP-ET-1', portrait_asset_id: `CRA-${id}-portrait`, created_at: at(created, '10:00'),
    state_changed_at: stateChanged[id] ?? (approved ? at(approved, '12:00') : at(created, '10:00')), fictional: true,
  })
  for (const [provider, subject, followers, status] of links) {
    const linked = at(created, '10:30')
    social_links.push({
      link_id: `L-${id}-${provider === 'TIKTOK' ? 'TT' : 'IG'}`, creator_id: id, account_id: acc, provider, provider_subject_id: subject, handle, canonical_url: `https://${host(provider)}/${handle}`,
      status, follower_snapshot: { count: followers, captured_at: linked, source: 'SIMULATED_PROVIDER' }, verified_at: linked, last_checked_at: status === 'REAUTH_REQUIRED' ? at('2026-11-20', '08:00') : linked, simulated: true,
    })
  }
}
const handle_aliases = [{ old_handle: '@gadgetdesk.old.demo', creator_id: 'CRT-03', retired_at: at('2026-09-01', '10:00') }]

// ---------- admission applications ----------
const app = (creator, revision, status, submitted, decision) => {
  const links = social_links.filter(l => l.creator_id === creator)
  return {
    application_id: `APP-${creator}`, creator_id: creator, revision, status, submitted_at: submitted && at(submitted, '10:00'), policy_version: 'CRP-ET-1', threshold_snapshot: 25000,
    link_ids: links.map(l => l.link_id), follower_evidence: links.map(l => ({ link_id: l.link_id, count: l.follower_snapshot.count, captured_at: l.follower_snapshot.captured_at })),
    decision: decision && { operator_id: decision[0], code: decision[1], reason: decision[2], decided_at: at(decision[3], '12:00'), reviewed_revision: revision, policy_version: 'CRP-ET-1' },
  }
}
const applications = [
  app('CRT-01', 1, 'APPROVED', '2026-09-05', ['OP-FO-01', 'APPROVED', 'One verified TikTok identity above the threshold; genuine activity observed (simulated evidence).', '2026-09-20']),
  app('CRT-02', 1, 'APPROVED', '2026-09-14', ['OP-FO-02', 'APPROVED', 'Verified Instagram identity above the threshold. Creator approval is separate from the Seller approval of DS-14.', '2026-09-28']),
  app('CRT-03', 1, 'SUPERSEDED', '2026-08-25', ['OP-FO-01', 'NEEDS_INFORMATION', 'Please confirm control of the TikTok identity (simulated challenge).', '2026-09-05']),
  app('CRT-03', 2, 'APPROVED', '2026-09-10', ['OP-FO-02', 'APPROVED', 'Control confirmed on revision 2; one verified identity above the threshold.', '2026-09-15']),
  app('CRT-04', 1, 'APPROVED', '2026-09-16', ['OP-FO-01', 'APPROVED', 'Verified Instagram identity above the threshold.', '2026-10-01']),
  app('CRT-05', 1, 'PENDING_REVIEW', '2026-11-24', null),
  app('CRT-06', 1, 'NEEDS_INFORMATION', '2026-11-12', ['OP-FO-01', 'NEEDS_ACTIVITY_EVIDENCE', 'Exactly at the threshold; please add evidence of genuine recent activity (simulated).', '2026-11-21']),
  app('CRT-07', 1, 'REJECTED', '2026-10-28', ['OP-FO-02', 'ELIGIBILITY_NOT_MET', 'Largest verified identity has 24,999 followers, below the 25,000 threshold of CRP-ET-1.', '2026-11-05']),
  app('CRT-08', 1, 'APPROVED', '2026-09-08', ['OP-FO-01', 'APPROVED', 'Verified TikTok identity above the threshold.', '2026-09-25']),
]

// ---------- Promotions ----------
const EXT = {
  merkato: { business_name: 'Merkato Tailor Corner (fictional)', phones: ['+251 000 410 101', '+251 000 410 102'], website: 'https://merkato-tailor.example', address: 'Shop 12, Sample Arcade, Merkato, Addis Ababa (fictional address)', social_links: ['https://social.example/@merkatotailor.demo'], contact_created_at: at('2026-10-20'), last_contact_edit_at: null },
  kiosk: { business_name: 'Bole Phone Repair Kiosk (fictional)', phones: ['+251 000 520 301'], website: null, address: 'Kiosk 3, Sample Plaza, Bole, Addis Ababa (fictional address)', social_links: [], contact_created_at: at('2026-10-26'), last_contact_edit_at: null },
  candle: { business_name: 'Gullele Candle Workshop (fictional)', phones: [], website: 'https://gullele-candles.example', address: null, social_links: ['https://social.example/@gullelecandles.demo'], contact_created_at: at('2026-10-14'), last_contact_edit_at: at('2026-11-20', '11:00') },
  merkato2: { business_name: 'Merkato Tailor Corner (fictional)', phones: ['+251 000 410 777'], website: null, address: null, social_links: ['https://social.example/@merkato.tailoring.demo'], contact_created_at: at('2026-10-30'), last_contact_edit_at: null },
  firstfold: { business_name: 'First Fold Studio', phones: ['+251 000 630 401'], website: null, address: null, social_links: ['https://social.example/@firstfold.demo'], contact_created_at: at('2026-11-02'), last_contact_edit_at: null },
  piassa: { business_name: 'Piassa Frame Shop (fictional)', phones: [], website: 'https://piassa-frames.example', address: 'Sample Street 7, Piassa, Addis Ababa (fictional address)', social_links: [], contact_created_at: at('2026-09-30'), last_contact_edit_at: null },
}
// [id, creator, seller | external key, targets 'S01,P01', state, start, expires|null, disclosure, title, extra]
const P = [
  ['PRM-001', 'CRT-01', 'DS-01', 'S01,P01', 'ACTIVE', '2026-10-05', '2027-01-31', 'PAID', 'Monday capsule, three ways', { pin: 1, images: 3, draftEdit: true }],
  ['PRM-002', 'CRT-01', 'DS-01', 'P07,P08', 'ACTIVE', '2026-10-12', null, 'INDEPENDENT', 'Two pieces I keep re-wearing', { pin: 2, images: 2, provider: 'INSTAGRAM' }],
  ['PRM-003', 'CRT-01', 'DS-02', 'S01', 'SCHEDULED', '2026-12-05', '2027-02-28', 'GIFTED', 'Holiday menswear edit', { images: 2, decided: '2026-11-24' }],
  ['PRM-004', 'CRT-01', 'DS-01', 'P05,P06', 'PRIVATE', '2026-10-19', '2027-01-19', 'PAID', 'Weekend layering picks', { images: 2, reason: 'TARGET_OUT_OF_STOCK', changed: at('2026-11-18', '14:00') }],
  ['PRM-005', 'CRT-01', 'DS-04', 'P01', 'EXPIRED', '2026-10-02', '2026-11-15', 'PAID', 'Office-to-evening shoes', {}],
  ['PRM-006', 'CRT-01', 'DS-09', 'P01,P02', 'PENDING_SELLER', '2026-12-01', '2027-01-31', 'PAID', 'Modest wear for the season', { consent: 'REQUESTED', requested: '2026-11-25' }],
  ['PRM-007', 'CRT-01', 'DS-02', 'P03,P04', 'DRAFT', '2026-11-15', '2026-12-31', 'PAID', 'Smart casual for him', { consent: 'DECLINED', requested: '2026-11-03', decided: '2026-11-10', note: 'Seller declined; the Creator may revise and resubmit without pressing the Seller.' }],
  ['PRM-008', 'CRT-01', 'DS-23', 'P01,P02', 'PRIVATE', '2026-10-09', '2026-12-31', 'PAID', 'Pre-loved wardrobe finds', { reason: 'SELLER_INELIGIBLE', changed: at('2026-11-03', '09:30') }],
  ['PRM-009', 'CRT-01', 'merkato', '', 'ACTIVE', '2026-10-23', '2027-03-31', 'PAID', 'Where I get my alterations done', { images: 2 }],
  ['PRM-010', 'CRT-01', 'DS-01', 'S02', 'ARCHIVED', '2026-10-02', '2026-10-31', 'PAID', 'October workwear capsule', { archived: at('2026-11-05', '10:00') }],
  ['PRM-011', 'CRT-02', 'DS-14', 'S01,P04', 'ACTIVE', '2026-10-03', null, 'SELF_PROMOTION', 'My wash-day kit (my own shop)', { pin: 1, images: 2, provider: 'INSTAGRAM' }],
  ['PRM-012', 'CRT-02', 'DS-14', 'P01,P02', 'ACTIVE', '2026-10-17', '2027-01-15', 'SELF_PROMOTION', 'Leave-in and gel, side by side', { pin: 2, provider: 'INSTAGRAM' }],
  ['PRM-013', 'CRT-02', 'DS-13', 'S02', 'ACTIVE', '2026-10-26', '2027-01-26', 'GIFTED', 'A gentle evening routine', { provider: 'INSTAGRAM' }],
  ['PRM-014', 'CRT-02', 'DS-16', 'S01', 'PRIVATE', '2026-10-10', '2027-01-10', 'PAID', 'Soft Sunday reset', { provider: 'INSTAGRAM', reason: 'CONSENT_INVALID', changed: at('2026-11-14', '12:00'), consent: 'REVOKED', decided: '2026-10-05' }],
  ['PRM-015', 'CRT-02', 'DS-14', 'S03', 'SCHEDULED', '2026-12-10', null, 'SELF_PROMOTION', 'New-year curl refresh (my own shop)', { provider: 'INSTAGRAM', decided: '2026-11-26' }],
  ['PRM-016', 'CRT-02', 'DS-13', 'P03', 'PENDING_SELLER', '2026-12-03', '2027-02-03', 'GIFTED', 'One serum, four weeks', { provider: 'INSTAGRAM', consent: 'REQUESTED', requested: '2026-11-26' }],
  ['PRM-017', 'CRT-03', 'DS-17', 'S01,S03', 'ACTIVE', '2026-10-04', '2027-04-04', 'PAID', 'Everyday carry, phone edition', { pin: 1, images: 3 }],
  ['PRM-018', 'CRT-03', 'DS-18', 'P01,P04,P05', 'ACTIVE', '2026-10-11', null, 'INDEPENDENT', 'The desk setup I actually use', { pin: 2, images: 2, sourceGone: true }],
  ['PRM-019', 'CRT-03', 'DS-20', 'S02', 'ACTIVE', '2026-10-18', '2026-12-31', 'AFFILIATE', 'Streaming corner upgrade', { revised: { at: '2026-11-20', oldUntil: '2026-11-30' } }],
  ['PRM-020', 'CRT-03', 'DS-21', 'S01', 'PRIVATE', '2026-10-14', '2027-01-14', 'PAID', 'Smart ring first look', { reason: 'SCENE_PRIVATE', changed: at('2026-11-08', '16:00') }],
  ['PRM-021', 'CRT-03', 'DS-19', 'P02', 'RESTRICTED', '2026-10-21', '2027-01-21', 'PAID', 'All-week battery, really?', { changed: at('2026-11-12', '12:00') }],
  ['PRM-022', 'CRT-03', 'kiosk', '', 'ACTIVE', '2026-10-28', null, 'INDEPENDENT', 'Fast screen repair near Bole', {}],
  ['PRM-023', 'CRT-03', 'DS-20', 'P01', 'ACTIVE', '2026-10-25', '2027-01-25', 'PAID', 'A monitor arm that stays put', { consent: 'REVOCATION_REQUESTED', decided: '2026-10-20' }],
  ['PRM-024', 'CRT-03', 'DS-17', 'P02', 'EXPIRED', '2026-10-02', '2026-11-20', 'PAID', 'Charging cable shoot-out', {}],
  ['PRM-025', 'CRT-04', 'DS-08', 'S01', 'ACTIVE', '2026-10-06', '2027-02-06', 'PAID', 'Handwoven textures for a calm room', { pin: 1, provider: 'INSTAGRAM', images: 2 }],
  ['PRM-026', 'CRT-04', 'candle', '', 'ACTIVE', '2026-10-16', '2027-02-14', 'GIFTED', 'Small-batch candles from Gullele', { provider: 'INSTAGRAM' }],
  ['PRM-027', 'CRT-04', 'merkato2', '', 'RESTRICTED', '2026-11-02', '2027-02-02', 'INDEPENDENT', 'Tailoring I recommend', { provider: 'INSTAGRAM', changed: at('2026-11-21', '17:00') }],
  ['PRM-028', 'CRT-04', 'DS-06', 'S05', 'PRIVATE', '2026-10-20', '2027-01-20', 'PAID', 'Layered gold for evenings', { provider: 'INSTAGRAM', reason: 'SCENE_PRIVATE', changed: at('2026-11-10', '09:00') }],
  ['PRM-029', 'CRT-04', 'DS-12', 'S02', 'PRIVATE', '2026-10-13', '2027-01-13', 'GIFTED', 'Five-minute makeup', { provider: 'INSTAGRAM', reason: 'OWNER_WITHDRAWN', changed: at('2026-11-22', '16:00'), withdrawn: at('2026-11-22', '16:00') }],
  ['PRM-030', 'CRT-04', 'firstfold', '', 'ACTIVE', '2026-11-04', '2027-03-04', 'PAID', 'Folded-paper gifts I love', { provider: 'INSTAGRAM' }],
  ['PRM-031', 'CRT-04', 'DS-15', 'P01', 'DRAFT', '2026-12-01', '2027-03-01', 'PAID', 'A scent for slow mornings', { provider: 'INSTAGRAM', consent: 'WITHDRAWN', requested: '2026-11-15', withdrawnReq: '2026-11-19' }],
  ['PRM-032', 'CRT-04', 'piassa', '', 'ARCHIVED', '2026-10-02', '2026-11-10', 'INDEPENDENT', 'Framing prints in Piassa', { provider: 'INSTAGRAM', archived: at('2026-11-12', '10:00') }],
  ['PRM-033', 'CRT-04', 'DS-07', 'S02', 'PRIVATE', '2026-10-24', '2027-01-24', 'PAID', 'Matte finishes, close up', { provider: 'INSTAGRAM', images: 2, rejectImage: 2, reason: 'MEDIA_UNAVAILABLE', changed: at('2026-11-16', '13:00') }],
  ['PRM-034', 'CRT-05', 'DS-03', 'S01', 'DRAFT', '2026-12-15', '2027-03-15', 'PAID', 'First-steps shoes (draft)', {}],
  ['PRM-035', 'CRT-08', 'DS-15', 'S01', 'PRIVATE', '2026-10-08', '2027-01-08', 'PAID', 'Gift sets for the holidays', { reason: 'CREATOR_INELIGIBLE', changed: at('2026-11-19', '12:00') }],
]
const handleOf = Object.fromEntries(creators.map(c => [c.creator_id, c.handle]))
const consentType = d => (d === 'SELF_PROMOTION' ? 'SELF_PROMOTION' : d === 'INDEPENDENT' ? 'INDEPENDENT_RECOMMENDATION' : 'OFFICIAL_PARTNERSHIP')
const minusDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') - n * 86400000).toISOString().slice(0, 10)
const promotions = [], promotion_revisions = [], consents = []
let post = 0
for (const [id, creator, biz, tg, state, start, expires, disclosure, title, x] of P) {
  const registered = biz.startsWith('DS-'), provider = x.provider ?? (creator === 'CRT-02' || creator === 'CRT-04' ? 'INSTAGRAM' : 'TIKTOK')
  const targets = registered ? tg.split(',').map(s => ({ type: s[0] === 'S' ? 'SCENE' : 'PRODUCT', id: `${biz}-${s}` })) : []
  const published = !['DRAFT', 'PENDING_SELLER'].includes(state)
  const created = minusDays(start, 10)
  const makeRev = (no, status, desc, authored) => {
    post++
    const n = x.images ?? 1
    const r = {
      promotion_id: id, revision_no: no, status, title, description: desc,
      source: { provider, url: `https://${host(provider)}/${handleOf[creator]}/post/SIM-POST-${String(post).padStart(4, '0')}`, post_ref: `SIM-POST-${String(post).padStart(4, '0')}`, availability: x.sourceGone ? 'UNAVAILABLE' : 'AVAILABLE' },
      target_kind: registered ? 'REGISTERED_SELLER' : 'EXTERNAL_BUSINESS', registered: registered ? { seller_id: biz, targets } : null, external: registered ? null : EXT[biz],
      images: Array.from({ length: n }, (_, i) => ({ asset_id: `CRA-${id}-${no}-${i + 1}`, ordinal: i + 1, alt: `${title}: Creator photo ${i + 1} of ${n} (not yet supplied)`, status: x.rejectImage === i + 1 ? 'REJECTED' : 'READY' })),
      disclosure, authored_at: authored,
    }
    return { ...r, content_hash: revisionHash(r) }
  }
  const desc = registered ? `${title}. Tap a tagged item to see it on the Seller's page; prices and stock are always the Seller's current ones.` : `${title}. This business is not on Adulis: contact it directly at your own discretion.`
  let current = null, draft = null
  if (x.revised) {
    promotion_revisions.push(makeRev(1, 'SUPERSEDED', desc, at(created, '11:00')), makeRev(2, 'PUBLISHED', desc + ' Updated: the placement now runs to the end of December.', at(x.revised.at, '10:00')))
    current = 2
  } else {
    promotion_revisions.push(makeRev(1, published ? 'PUBLISHED' : 'DRAFT', desc, at(created, '11:00')))
    if (published) current = 1; else draft = 1
    if (x.draftEdit) { promotion_revisions.push(makeRev(2, 'DRAFT', desc + ' (Draft edit: adds a second blazer; would need fresh Seller consent before publishing.)', at('2026-11-26', '18:00'))); draft = 2 }
  }
  const startAt = at(start), expiresAt = expires && END(expires)
  promotions.push({
    promotion_id: id, creator_id: creator, market: 'Ethiopia', public_slug: `p-${id.toLowerCase()}`, state, private_reason: x.reason ?? null,
    state_changed_at: x.changed ?? x.archived ?? (state === 'EXPIRED' ? expiresAt : state === 'ACTIVE' ? (x.revised ? at(x.revised.at, '10:00') : startAt) : state === 'SCHEDULED' ? at(x.decided, '12:00') : at(x.requested ?? created, '11:00')),
    current_revision: current, draft_revision: draft, start_at: startAt, expires_at: expiresAt, permanent: expires === null,
    pin_rank: x.pin ?? null, withdrawn_at: x.withdrawn ?? null, archived_at: x.archived ?? null, created_at: at(created, '11:00'),
  })
  if (!registered || (state === 'DRAFT' && !x.consent)) continue
  const owner = `${biz}-TM01`
  const base = { creator_id: creator, seller_id: biz, promotion_id: id, targets, type: consentType(disclosure), requester_context: 'CREATOR', agreed_from: at(x.requested ?? minusDays(start, 7), '10:00'), agreed_until: expiresAt, reason: x.note ?? null }
  const requested = at(x.requested ?? minusDays(start, 7), '10:00'), decidedAt = at(x.decided ?? minusDays(start, 3), '12:00')
  if (x.revised) {
    consents.push({ consent_id: `CON-${id}-1`, ...base, revision_no: 1, status: 'SUPERSEDED', requested_at: requested, decided_at: decidedAt, decision_actor: owner, decision_context: 'SELLER', agreed_until: END(x.revised.oldUntil), reason: 'Superseded by the consent for revision 2 (expiry extended).', version: 1 })
    consents.push({ consent_id: `CON-${id}-2`, ...base, revision_no: 2, status: 'APPROVED', requested_at: at(minusDays(x.revised.at, 2), '10:00'), decided_at: at(x.revised.at, '09:00'), decision_actor: owner, decision_context: 'SELLER', version: 2 })
    continue
  }
  const status = x.consent ?? 'APPROVED', open = status === 'REQUESTED' || status === 'WITHDRAWN'
  consents.push({
    consent_id: `CON-${id}-1`, ...base, revision_no: current ?? draft, status, requested_at: requested, decided_at: open ? null : decidedAt, decision_actor: open ? null : owner, decision_context: open ? null : 'SELLER',
    reason: base.reason ?? (status === 'REVOKED' ? 'Seller revoked the association; resolved through the revocation case.' : status === 'REVOCATION_REQUESTED' ? 'Seller asked to end the association; pending resolution (the Promotion stays as published until resolved).' : status === 'WITHDRAWN' ? `Creator withdrew the request on ${x.withdrawnReq}.` : null),
    version: 1,
  })
}

// ---------- moderation, claims ----------
const kase = (case_id, target_type, target_id, reason, reporter_kind, status, outcome, opened, decided, operator_id, note) =>
  ({ case_id, target_type, target_id, reason, reporter_kind, status, outcome, opened_at: at(opened, '10:00'), decided_at: decided && at(decided, '12:00'), operator_id, note })
const moderation_cases = [
  kase('MC-01', 'PROMOTION', 'PRM-021', 'MISLEADING_PROMOTION', 'BUYER', 'ACTIONED', 'RESTRICT_PROMOTION', '2026-11-09', '2026-11-12', 'OP-FO-01', 'Battery claim in the copy is not supported by the Seller Product record (fictional case).'),
  kase('MC-02', 'CREATOR_PROFILE', 'CRT-08', 'IMPERSONATION', 'BUSINESS', 'ACTIONED', 'SUSPEND_CREATOR', '2026-11-15', '2026-11-19', 'OP-FO-02', 'Profile presented itself as a brand ambassador without authority (fictional case). Buyer, Seller and Courier roles are not affected.'),
  kase('MC-03', 'SOCIAL_IDENTITY', 'L-CRT-03-TT', 'PROVIDER_IDENTITY_CONFLICT', 'SYSTEM', 'OPEN', null, '2026-11-04', null, null, 'Another Account attempted to connect the same simulated TikTok subject; refused (no transfer or merge), under review.'),
  kase('MC-04', 'PROMOTION', 'PRM-027', 'UNAUTHORIZED_BUSINESS_CONTACT', 'BUSINESS', 'OPEN', 'TEMPORARY_SUPPRESSION', '2026-11-21', null, 'OP-FO-01', 'Business says it did not consent to being promoted; public visibility removed while investigated.'),
  kase('MC-05', 'EXTERNAL_BUSINESS_CLAIM', 'PRM-030', 'BUSINESS_CLAIM', 'BUSINESS', 'OPEN', null, '2026-11-23', null, null, 'Business started Seller admission as DS-11 and asks to claim this reference; waits for admission and Creator acknowledgement.'),
  kase('MC-06', 'PROMOTION', 'PRM-014', 'CONSENT_REVOCATION', 'SELLER', 'ACTIONED', 'REVOKE_CONSENT', '2026-11-12', '2026-11-14', 'OP-FO-02', 'Seller revoked the partnership; the Promotion became Private, evidence retained, Creator copy untouched.'),
  kase('MC-07', 'PROMOTION', 'PRM-023', 'CONSENT_REVOCATION', 'SELLER', 'OPEN', null, '2026-11-24', null, null, 'Seller asked to end the association; pending resolution.'),
]
const business_claims = [{ claim_id: 'XBC-01', promotion_id: 'PRM-030', claimant_seller_id: 'DS-11', case_id: 'MC-05', status: 'REQUESTED', creator_acknowledged: false, resolved_at: null }]

// ---------- engagement and referral contexts ----------
const follows = [['BY-01', 'CRT-01', '2026-10-08'], ['BY-02', 'CRT-01', '2026-10-15'], ['BY-05', 'CRT-02', '2026-10-20'], ['BY-03', 'CRT-03', '2026-10-06'], ['BY-08', 'CRT-03', '2026-11-02'], ['BY-04', 'CRT-04', '2026-10-21'], ['BY-01', 'CRT-04', '2026-11-11'], ['BY-09', 'CRT-08', '2026-10-30']]
  .map(([buyer_id, creator_id, d]) => ({ buyer_id, creator_id, at: at(d, '19:00') }))
const likes = [['BY-01', 'PRM-001', '2026-10-09'], ['BY-02', 'PRM-001', '2026-10-16'], ['BY-05', 'PRM-011', '2026-10-21'], ['BY-03', 'PRM-017', '2026-10-07'], ['BY-08', 'PRM-018', '2026-11-03'], ['BY-01', 'PRM-004', '2026-10-25'], ['BY-04', 'PRM-026', '2026-10-22']]
  .map(([buyer_id, promotion_id, d]) => ({ buyer_id, promotion_id, at: at(d, '20:00') }))
const saves = [['BY-01', 'BY-01-COL-02', 'PRM-002', '2026-10-14'], ['BY-02', 'BY-02-COL-01', 'PRM-005', '2026-10-20'], ['BY-04', 'BY-04-COL-02', 'PRM-030', '2026-11-06'], ['BY-05', 'BY-05-COL-01', 'PRM-011', '2026-10-21']]
  .map(([buyer_id, collection_id, promotion_id, d]) => ({ buyer_id, collection_id, promotion_id, at: at(d, '20:30') }))
const rc = (n, promotion_id, creator_id, revision_no, kind, seller, surface, issued, expiresHm, expected) =>
  ({ referral_context_id: `RC-${n}`, creator_id, promotion_id, revision_no, market: 'Ethiopia', target_kind: kind, registered_seller_id: seller, source_surface: surface, issued_at: at('2026-11-27', issued), expires_at: at('2026-11-27', expiresHm), expected })
const referral_contexts = [
  rc('001', 'PRM-001', 'CRT-01', 1, 'REGISTERED_SELLER', 'DS-01', 'CREATOR_PROFILE', '09:50', '10:20', 'VALID'),
  rc('002', 'PRM-017', 'CRT-03', 1, 'REGISTERED_SELLER', 'DS-17', 'SEARCH', '09:00', '09:30', 'EXPIRED_CONTEXT'),
  rc('003', 'PRM-001', 'CRT-01', 1, 'REGISTERED_SELLER', 'DS-02', 'SHARED_LINK', '09:52', '10:22', 'SELLER_MISMATCH'),
  rc('004', 'PRM-019', 'CRT-03', 1, 'REGISTERED_SELLER', 'DS-20', 'FOLLOWING', '09:40', '10:10', 'STALE_REVISION'),
  rc('005', 'PRM-009', 'CRT-01', 1, 'EXTERNAL_BUSINESS', null, 'SHARED_LINK', '09:55', '10:25', 'VALID'),
  rc('006', 'PRM-004', 'CRT-01', 1, 'REGISTERED_SELLER', 'DS-01', 'COLLECTION', '09:45', '10:15', 'NOT_PUBLIC'),
  rc('007', 'PRM-011', 'CRT-01', 1, 'REGISTERED_SELLER', 'DS-14', 'PROMOTION_DISCOVERY', '09:48', '10:18', 'CREATOR_MISMATCH'),
]

// ---------- synthetic analytics (the marketplace's eight analytics weeks) ----------
const mk = JSON.parse(readFileSync(join(root, 'src', 'marketplace', 'data', 'analytics.json'), 'utf8'))
const weeks = [...new Map(mk.seller_weekly.map(r => [r.week_start, r.week_end]))].map(([start, end]) => ({ start, end })).sort((a, b) => a.start.localeCompare(b.start))
const seedOf = s => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h }
const rng = seed => () => { seed = (seed + 0x6d2b79f5) >>> 0; let z = seed; z = Math.imul(z ^ (z >>> 15), z | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296 }
const DAY = 86400000, dayMs = d => Date.parse(d + 'T00:00:00+03:00')
const overlap = (w, from, to) => Math.max(0, Math.min(dayMs(w.end) + DAY, to) - Math.max(dayMs(w.start), from)) / DAY
const REACH = { 'CRT-01': 120, 'CRT-02': 60, 'CRT-03': 200, 'CRT-04': 80, 'CRT-08': 50 }
const snapMs = Date.parse(SNAPSHOT)
const creator_weekly = [], promotion_weekly = []
for (const c of creators.filter(c => c.approved_at)) {
  const from = Date.parse(c.approved_at), to = c.state === 'SUSPENDED' ? Date.parse(c.state_changed_at) : snapMs
  for (const w of weeks) {
    const days = overlap(w, from, to)
    if (!days) continue
    const r = rng(seedOf(`${c.creator_id}@${w.start}`))
    creator_weekly.push({ creator_id: c.creator_id, week_start: w.start, week_end: w.end, profile_visits: Math.round(REACH[c.creator_id] * 0.6 * (0.6 + 0.8 * r()) * days / 7), synthetic: true })
  }
}
for (const p of promotions.filter(p => p.current_revision !== null)) {
  const from = Date.parse(p.start_at)
  let to = p.state === 'ACTIVE' ? snapMs : Date.parse(p.state_changed_at)
  if (p.expires_at) to = Math.min(to, Date.parse(p.expires_at))
  const revsOf = promotion_revisions.filter(r => r.promotion_id === p.promotion_id && r.status !== 'DRAFT')
  for (const w of weeks) {
    const days = overlap(w, from, to)
    if (!days) continue
    const rev = revsOf.length > 1 && dayMs(w.start) >= dayMs(revsOf[1].authored_at.slice(0, 10)) ? revsOf[1] : revsOf[0]
    const r = rng(seedOf(`${p.promotion_id}@${w.start}`)), views = Math.round(REACH[p.creator_id] * (0.6 + 0.8 * r()) * days / 7)
    const types = new Set(rev.registered?.targets.map(t => t.type) ?? []), ext = rev.external
    const share = (on, lo, hi) => (on ? Math.round(views * (lo + (hi - lo) * r())) : 0)
    promotion_weekly.push({
      promotion_id: p.promotion_id, revision_no: rev.revision_no, week_start: w.start, week_end: w.end, detail_views: views, qualified_placement_impressions: null,
      product_clicks: share(types.has('PRODUCT'), 0.15, 0.3), scene_clicks: share(types.has('SCENE'), 0.05, 0.15), seller_arrivals: share(!!rev.registered, 0.05, 0.12),
      phone_taps: share(!!ext?.phones.length, 0.03, 0.08), website_taps: share(!!ext?.website, 0.02, 0.06), social_taps: share(!!ext?.social_links.length, 0.02, 0.06), address_taps: share(!!ext?.address, 0.01, 0.03),
      synthetic: true,
    })
  }
}
const analytics = {
  label: 'SYNTHETIC DEMO BASELINE: deterministic generated metrics, not real traffic, not Seller revenue, not purchases',
  metric_version: 'CRE-DEMO-1', generated_by: 'tools/creator/author-fixtures.mjs (mulberry32 per Promotion/Creator and week)', weeks, creator_weekly, promotion_weekly,
}
const exp = (export_id, creator_id, promotion_id, range_start, range_end, format, status, requested, expires) =>
  ({ export_id, creator_id, promotion_id, range_start, range_end, format, status, watermark: END(weeks.at(-1).end), requested_at: requested, expires_at: expires, metric_version: 'CRE-DEMO-1', aggregate_only: true })
const exports = [
  exp('EXP-001', 'CRT-01', 'PRM-001', weeks[0].start, weeks.at(-1).end, 'CSV', 'READY', at('2026-11-26', '18:00'), at('2026-12-03', '18:00')),
  exp('EXP-002', 'CRT-03', null, '2026-10-30', weeks.at(-1).end, 'PDF', 'READY', at('2026-11-27', '08:00'), at('2026-12-04', '08:00')),
  exp('EXP-003', 'CRT-01', 'PRM-005', weeks[0].start, '2026-11-19', 'CSV', 'EXPIRED', at('2026-11-16', '09:00'), at('2026-11-23', '09:00')),
]

const fixtures = {
  metadata: {
    dataset_id: 'ADULIS-CREATOR-DEMO-1', snapshot: SNAPSHOT, market_timezone: 'Africa/Addis_Ababa', fictional: true,
    notice: 'Fictional Creator demo data for the prototype (CRE-DATA-01). People, handles, provider identities, posts, external businesses and every metric are invented; analytics are synthetic. Marketplace ids refer to the existing demo dataset. Not production data, not approved policy.',
    sources: ['ADU-CRE-01 v0.1 Founder Review', 'ADU-PROM-01 v0.1 Founder Review', 'ADU-ATTR-01 v0.1 Founder Review'],
  },
  accounts, operators, admission_policies, creators, handle_aliases, social_links, applications, promotions, promotion_revisions, consents,
  moderation_cases, business_claims, follows, likes, saves, referral_contexts, analytics, exports,
}
writeFileSync(OUT, JSON.stringify(fixtures, null, 2) + '\n')
console.log(`wrote ${OUT}: ${creators.length} Creators, ${promotions.length} Promotions, ${promotion_revisions.length} revisions, ${consents.length} consents, ${promotion_weekly.length} + ${creator_weekly.length} synthetic weekly rows`)
