// CRE-DATA-01 (Batch 29C): the Creator fixtures, their validator, the runtime copy and the pure Creator rules (no browser). `node tests/unit/creator.mjs`
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { validateCreatorFixtures } from '../../src/creator/validate.ts'
import { creatorAssetManifest } from '../../src/creator/assets.ts'
import { addCalendarMonth, canDecideConsent, checkReferralContext, contactEditAllowed, creatorCan, identityConflicts, isSafeOutboundUrl, meetsThreshold, promotionStatus, worldFromMarketplace } from '../../src/creator/rules.ts'
import { CREATOR_DATA, CREATOR_ASSETS, creatorImageUrl } from '../../src/creator/data.ts'
import { SNAPSHOT } from '../../src/simulation/clock.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 400)}`); ok ? pass++ : fail++ }
const text = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8')
const json = f => JSON.parse(text(f))
const clone = o => structuredClone(o)
const FX = json('docs/references/creator/Adulis_Creator_Demo_Fixtures.json')
const cat = json('src/marketplace/data/catalogue.json'), ops = json('src/marketplace/data/operations.json')
const MK = { catalogue: cat, operations: ops }
const errors = (fx, mk = MK) => validateCreatorFixtures(fx, mk).filter(i => i.level === 'error')
const codes = (fx, mk) => [...new Set(errors(fx, mk).map(e => e.code))]
const min = iso => (Date.parse(iso) - Date.parse(SNAPSHOT)) / 60000

// ---- source, runtime copy, determinism ----
const runtime = json('src/creator/data/fixtures.json'), manifest = json('src/creator/data/asset-manifest.json')
ck('runtime fixtures.json equals the docs fixture verbatim', JSON.stringify(runtime) === JSON.stringify(FX))
ck('asset manifest = creatorAssetManifest(fixture), hash of the minified fixture recorded', JSON.stringify(manifest.entries) === JSON.stringify(creatorAssetManifest(FX)) && manifest.fixtures_sha256 === createHash('sha256').update(JSON.stringify(FX)).digest('hex'))
const tmp = mkdtempSync(join(tmpdir(), 'creator-fx-'))
const run = spawnSync(process.execPath, ['tools/creator/author-fixtures.mjs', '--out', join(tmp, 'fx.json')], { cwd: new URL('../../', import.meta.url), encoding: 'utf8' })
ck('the authoring script reproduces the committed fixture exactly (deterministic synthetic data)', run.status === 0 && readFileSync(join(tmp, 'fx.json'), 'utf8') === text('docs/references/creator/Adulis_Creator_Demo_Fixtures.json').replace(/\r\n/g, '\n'), run.stderr)
rmSync(tmp, { recursive: true, force: true })
ck('runtime module loads the marketplace Creator dataset in Node', CREATOR_DATA?.creators.length === 8 && CREATOR_DATA.promotions.length === 35)

// ---- validator on the committed fixture ----
const all = validateCreatorFixtures(FX, MK)
ck('validator: 0 errors on the fixture', !all.some(i => i.level === 'error'), all.filter(i => i.level === 'error').slice(0, 5))
ck('validator: the only gap is the unsupplied Creator media', all.length === 1 && all[0].code === 'creator-media', all)

// ---- dataset coverage the work order asks for ----
const states = s => new Set(s)
const cs = states(FX.creators.map(c => c.state)), ps = states(FX.promotions.map(p => p.state)), ks = states(FX.consents.map(c => c.status))
ck('about eight Creators: approved, pending-review, needs-information, rejected, suspended', FX.creators.length === 8 && ['APPROVED', 'PENDING_REVIEW', 'NEEDS_INFORMATION', 'REJECTED', 'SUSPENDED'].every(s => cs.has(s)), [...cs])
ck('35 Promotions in every publication state', FX.promotions.length === 35 && ['DRAFT', 'PENDING_SELLER', 'SCHEDULED', 'ACTIVE', 'PRIVATE', 'EXPIRED', 'RESTRICTED', 'ARCHIVED'].every(s => ps.has(s)), [...ps])
ck('permanent Promotions (expires_at null) include an ACTIVE and a SCHEDULED one', FX.promotions.some(p => p.expires_at === null && p.state === 'ACTIVE') && FX.promotions.some(p => p.expires_at === null && p.state === 'SCHEDULED'))
const kinds = states(FX.promotion_revisions.map(r => r.target_kind))
ck('registered Seller and external business references both present', kinds.has('REGISTERED_SELLER') && kinds.has('EXTERNAL_BUSINESS'))
ck('consent approved, pending, declined, withdrawn, revoked (+ revocation requested, superseded)', ['APPROVED', 'REQUESTED', 'DECLINED', 'WITHDRAWN', 'REVOKED', 'REVOCATION_REQUESTED', 'SUPERSEDED'].every(s => ks.has(s)), [...ks])
const owners = new Map(ops.team_members.filter(m => m.relationship_type === 'OWNERSHIP').map(m => [m.account_id, m.seller_id]))
const sellerOwner = FX.creators.filter(c => c.state === 'APPROVED' && owners.has(c.account_id))
ck('an approved Creator owns an existing Seller through the same ordinary Account (no second login)', sellerOwner.length >= 1 && FX.accounts.find(a => a.account_id === sellerOwner[0].account_id)?.source === 'operations.team_members', sellerOwner.map(c => c.creator_id))
ck('every marketplace id referenced exists (Sellers, Products, Scenes, Buyers, Collections)', (() => {
  const ids = new Set([...cat.sellers.map(s => s.seller_id), ...cat.products.map(p => p.product_id), ...cat.scenes.map(s => s.scene_id), ...ops.buyers.map(b => b.buyer_id), ...ops.collections.map(c => c.collection_id)])
  const used = [...FX.promotion_revisions.flatMap(r => r.registered ? [r.registered.seller_id, ...r.registered.targets.map(t => t.id)] : []), ...FX.follows.map(f => f.buyer_id), ...FX.likes.map(l => l.buyer_id), ...FX.saves.flatMap(s => [s.buyer_id, s.collection_id]), ...FX.business_claims.map(b => b.claimant_seller_id)]
  return used.every(id => ids.has(id))
})())
ck('analytics labelled SYNTHETIC on the dataset and every row', /SYNTHETIC/.test(FX.analytics.label) && [...FX.analytics.promotion_weekly, ...FX.analytics.creator_weekly].every(r => r.synthetic === true))
ck('no Creator image is a photograph: every slot is a placeholder, none reuses a marketplace (Seller) asset', CREATOR_ASSETS.length === 59 && CREATOR_ASSETS.every(a => a.path === null && a.availability === 'placeholder' && a.assetId.startsWith('CRA-')) && CREATOR_ASSETS.every(a => creatorImageUrl(a.assetId) === null))
ck('external contacts are obviously fictional (.example hosts, +251 000 numbers)', FX.promotion_revisions.filter(r => r.external).every(r => r.external.phones.every(p => p.startsWith('+251 000 ')) && [r.external.website, ...r.external.social_links].filter(Boolean).every(u => /\.example(\/|$)/.test(u))))

// ---- validator catches each broken invariant ----
const mutate = (label, code, fn, mk) => { const fx = clone(FX); const m = mk ? clone(mk) : undefined; fn(fx, m); const got = codes(fx, m ?? MK); ck(`validator rejects: ${label} (${code})`, got.includes(code), got) }
const rev = (fx, id, no = 1) => fx.promotion_revisions.find(r => r.promotion_id === id && r.revision_no === no)
const promo = (fx, id) => fx.promotions.find(p => p.promotion_id === id)
mutate('mixed-Seller targets', 'registered-target', fx => rev(fx, 'PRM-001').registered.targets.push({ type: 'PRODUCT', id: 'DS-02-P01' }))
mutate('a registered Promotion without targets', 'registered-target', fx => { rev(fx, 'PRM-002').registered.targets = [] })
mutate('an unknown Product target', 'registered-target', fx => { rev(fx, 'PRM-002').registered.targets[0].id = 'DS-01-P99' })
mutate('registered and external at once', 'one-business', fx => { rev(fx, 'PRM-002').external = clone(rev(fx, 'PRM-009').external) })
mutate('a registered foreign key inside an external reference', 'external-business', fx => { rev(fx, 'PRM-009').external.seller_id = 'DS-01' })
mutate('a registered Product id hidden in external text', 'external-business', fx => { rev(fx, 'PRM-022').external.address = 'Next to DS-17-P02' })
mutate('three external phone numbers', 'external-business', fx => rev(fx, 'PRM-009').external.phones.push('+251 000 410 103'))
mutate('a non-https external link', 'external-business', fx => { rev(fx, 'PRM-026').external.website = 'http://gullele-candles.example' })
mutate('a dialable-looking phone number', 'fixture-safety', fx => { rev(fx, 'PRM-022').external.phones[0] = '+251 911 234 567' })
mutate('an external business named like an ACTIVE registered Seller', 'external-business', fx => { rev(fx, 'PRM-022').external.business_name = 'Pocket Circuit' })
mutate('one provider identity on two Accounts', 'provider-identity-collision', fx => { fx.social_links.find(l => l.link_id === 'L-CRT-07-TT').provider_subject_id = 'SIM-TT-1120045' })
mutate('permanent flag with an expiry', 'permanent', fx => { promo(fx, 'PRM-001').permanent = true })
mutate('a recorded state the rules do not derive', 'state-consistency', fx => { promo(fx, 'PRM-004').state = 'ACTIVE'; promo(fx, 'PRM-004').private_reason = null })
mutate('an edited published revision', 'immutable-revision', fx => { rev(fx, 'PRM-017').title = 'Edited after publication' })
mutate('self-approval', 'self-approval', fx => { fx.operators[0].account_id = 'AC-CRT-01' })
mutate('a stale approval', 'stale-decision', fx => { fx.applications.find(a => a.creator_id === 'CRT-01').decision.reviewed_revision = 0 })
mutate('approval below the threshold (24,999)', 'approval', fx => { fx.social_links.find(l => l.link_id === 'L-CRT-08-TT').follower_snapshot.count = 24999 })
mutate('a consent decided by a non-Owner team member', 'consent-actor', fx => { fx.consents.find(c => c.consent_id === 'CON-PRM-001-1').decision_actor = 'DS-01-TM02' })
mutate('a consent decided in the Creator context', 'consent-actor', fx => { fx.consents.find(c => c.consent_id === 'CON-PRM-011-1').decision_context = 'CREATOR' })
mutate('consent scope not matching the revision targets', 'consent-scope', fx => { fx.consents.find(c => c.consent_id === 'CON-PRM-017-1').targets.pop() })
mutate('a Seller-owner Creator not disclosing self-promotion', 'disclosure', fx => { rev(fx, 'PRM-011').disclosure = 'INDEPENDENT' })
mutate('two Creator profiles on one Account', 'one-profile-per-account', fx => { fx.creators.find(c => c.creator_id === 'CRT-07').account_id = 'AC-CRT-01' })
mutate('a never-approved Creator with a published Promotion', 'creator-not-approved', fx => { promo(fx, 'PRM-017').creator_id = 'CRT-07' })
mutate('an unlabelled analytics row', 'analytics', fx => { fx.analytics.promotion_weekly[0].synthetic = false })
mutate('Seller referral credit on an external business Promotion', 'analytics', fx => { fx.analytics.promotion_weekly.find(r => r.promotion_id === 'PRM-009').seller_arrivals = 3 })
mutate('a Like on a never-public Promotion', 'like', fx => fx.likes.push({ buyer_id: 'BY-01', promotion_id: 'PRM-006', at: '2026-11-26T20:00:00+03:00' }))
mutate('a Save into another Buyer\'s Collection', 'save', fx => { fx.saves[0].collection_id = 'BY-02-COL-01' })
mutate('a forged referral context accepted', 'referral-context', fx => { fx.referral_contexts.find(r => r.referral_context_id === 'RC-003').expected = 'VALID' })
mutate('stock returning without explicit revalidation', 'private-reason', (fx, mk) => { mk.catalogue.products.find(p => p.product_id === 'DS-01-P06').stock = 4 }, MK)

// ---- pure rules ----
const policy = FX.admission_policies[0]
const link = (count, status = 'VERIFIED', provider = 'TIKTOK') => ({ provider, status, follower_snapshot: { count } })
ck('threshold: 24,999 fails, 25,000 passes (one verified account)', !meetsThreshold(policy, [link(24999)]) && meetsThreshold(policy, [link(25000)]))
ck('threshold: followers are never summed across accounts (CPD-002)', !meetsThreshold(policy, [link(20000), link(10000, 'VERIFIED', 'INSTAGRAM')]))
ck('threshold: an unverified or reauth-required link does not count', !meetsThreshold(policy, [link(90000, 'REAUTH_REQUIRED'), link(90000, 'PENDING')]))
ck('identity is provider + stable subject, not the handle', identityConflicts([{ provider: 'TIKTOK', provider_subject_id: 'A', account_id: 'X', handle: '@a' }, { provider: 'TIKTOK', provider_subject_id: 'B', account_id: 'Y', handle: '@a' }]).length === 0 && identityConflicts([{ provider: 'TIKTOK', provider_subject_id: 'A', account_id: 'X', handle: '@a' }, { provider: 'TIKTOK', provider_subject_id: 'A', account_id: 'Y', handle: '@b' }]).length === 1)
const cr = id => FX.creators.find(c => c.creator_id === id)
ck('pending applicant: drafts yes, publication / badge / partnership request no', creatorCan('AC-CRT-05', cr('CRT-05'), 'CREATE_DRAFT_PROMOTION').allowed && ['PUBLISH_PROMOTION', 'SHOW_BADGE', 'REQUEST_PARTNERSHIP', 'PUBLIC_PROFILE'].every(a => creatorCan('AC-CRT-05', cr('CRT-05'), a).code === 'CREATOR_NOT_APPROVED'))
ck('approved Creator publishes; suspended cannot but keeps history access', creatorCan('AC-CRT-01', cr('CRT-01'), 'PUBLISH_PROMOTION').allowed && creatorCan('AC-CRT-08', cr('CRT-08'), 'PUBLISH_PROMOTION').code === 'CREATOR_SUSPENDED' && creatorCan('AC-CRT-08', cr('CRT-08'), 'VIEW_HISTORY').allowed)
ck('another Account cannot act as the Creator; no Creator ever decides a partnership', creatorCan('AC-CRT-03', cr('CRT-01'), 'PUBLISH_PROMOTION').code === 'NOT_OWNER' && creatorCan('AC-DS-14-TM01', cr('CRT-02'), 'DECIDE_PARTNERSHIP').code === 'WRONG_CONTEXT')
const owner14 = ops.team_members.find(m => m.member_id === 'DS-14-TM01'), team14 = ops.team_members.find(m => m.seller_id === 'DS-14' && m.relationship_type === 'TEAM')
ck('the Seller-owner Creator decides its own self-promotion only from the Seller context, as Owner', canDecideConsent(owner14, 'SELLER', { seller_id: 'DS-14' }) && !canDecideConsent(owner14, 'CREATOR', { seller_id: 'DS-14' }) && !canDecideConsent(team14, 'SELLER', { seller_id: 'DS-14' }) && !canDecideConsent(owner14, 'SELLER', { seller_id: 'DS-13' }))

const W = mk => worldFromMarketplace(mk.catalogue, mk.operations.team_members)
const inputs = (fx, id) => { const p = promo(fx, id); return { promotion: p, creator: cr(p.creator_id), revisions: fx.promotion_revisions.filter(r => r.promotion_id === id), consents: fx.consents.filter(c => c.promotion_id === id) } }
const st = (id, now = 0, mk = MK, fx = FX) => promotionStatus(W(mk), inputs(fx, id), now)
const p3 = promo(FX, 'PRM-003'), p1 = promo(FX, 'PRM-001')
ck('future start is SCHEDULED and not public; at the start minute it is ACTIVE', st('PRM-003').state === 'SCHEDULED' && !st('PRM-003').public && st('PRM-003', min(p3.start_at)).state === 'ACTIVE')
ck('exact expiry: ACTIVE one minute before, EXPIRED at the instant', st('PRM-001', min(p1.expires_at) - 1).state === 'ACTIVE' && st('PRM-001', min(p1.expires_at)).state === 'EXPIRED')
ck('permanent (expires_at null) is still ACTIVE ten years later', st('PRM-002', 10 * 365 * 1440).state === 'ACTIVE')
const withMk = fn => { const m = clone(MK); fn(m); return m }
const outOfStock = withMk(m => { m.catalogue.products.find(p => p.product_id === 'DS-01-P01').stock = 0 })
ck('stock loss on ONE tagged Product makes the whole Promotion PRIVATE (strict any-target, CPD-013)', st('PRM-001', 0, outOfStock).state === 'PRIVATE' && st('PRM-001', 0, outOfStock).reasons.includes('TARGET_OUT_OF_STOCK'))
ck('a private linked Scene suppresses the Promotion', st('PRM-017', 0, withMk(m => { m.catalogue.scenes.find(s => s.scene_id === 'DS-17-S03').visibility = 'PRIVATE' })).reasons.includes('SCENE_PRIVATE'))
ck('a suspended Seller suppresses its registered Promotions', st('PRM-025', 0, withMk(m => { m.catalogue.sellers.find(s => s.seller_id === 'DS-08').lifecycle = 'SUSPENDED' })).reasons.includes('SELLER_INELIGIBLE'))
ck('a Scene target is judged by the Scene, not by its own tags (DS-02-S03 stays eligible)', (() => { const fx = clone(FX); rev(fx, 'PRM-003').registered.targets = [{ type: 'SCENE', id: 'DS-02-S03' }]; fx.consents.find(c => c.promotion_id === 'PRM-003').targets = [{ type: 'SCENE', id: 'DS-02-S03' }]; return promotionStatus(W(MK), inputs(fx, 'PRM-003'), min(p3.start_at)).state === 'ACTIVE' })())
ck('revoked consent makes a registered Promotion PRIVATE (CONSENT_INVALID)', (() => { const fx = clone(FX); fx.consents.find(c => c.consent_id === 'CON-PRM-025-1').status = 'REVOKED'; return promotionStatus(W(MK), inputs(fx, 'PRM-025'), 0).reasons.includes('CONSENT_INVALID') })())
ck('a suspended Creator\'s Promotions are not public', st('PRM-035').state === 'PRIVATE' && st('PRM-035').reasons.includes('CREATOR_INELIGIBLE'))
const restock = withMk(m => { m.catalogue.products.find(p => p.product_id === 'DS-01-P06').stock = 4 })
ck('no automatic restoration: stock back, still PRIVATE with REVALIDATION_REQUIRED', st('PRM-004', 0, restock).state === 'PRIVATE' && st('PRM-004', 0, restock).reasons.join() === 'REVALIDATION_REQUIRED')
ck('no automatic resurrection: an EXPIRED Promotion stays EXPIRED', st('PRM-005', -60 * 24 * 30).state === 'EXPIRED')
ck('external business Promotions have no inventory dependency', st('PRM-009', 0, withMk(m => { for (const p of m.catalogue.products) p.stock = 0 })).state === 'ACTIVE')
ck('restricted stays restricted (cannot self-restore)', st('PRM-021').state === 'RESTRICTED' && st('PRM-027').state === 'RESTRICTED')
ck('calendar month: Jan 31 -> Feb 28, Dec -> Jan, time and offset kept', addCalendarMonth('2026-01-31T10:00:00+03:00') === '2026-02-28T10:00:00+03:00' && addCalendarMonth('2026-12-05T09:30:00+03:00') === '2027-01-05T09:30:00+03:00')
const candle = rev(FX, 'PRM-026').external
ck('contact edit cooldown: blocked at the snapshot, allowed one calendar month after the last edit', !contactEditAllowed(candle, SNAPSHOT) && contactEditAllowed(candle, '2026-12-20T11:00:00+03:00') && contactEditAllowed(rev(FX, 'PRM-009').external, SNAPSHOT))
ck('outbound links: https plain hosts only', isSafeOutboundUrl('https://merkato-tailor.example/a?b=1') && !isSafeOutboundUrl('http://x.example') && !isSafeOutboundUrl('javascript:alert(1)') && !isSafeOutboundUrl('https://user@x.example') && !isSafeOutboundUrl('https://x.example/<script>'))
const rc1 = FX.referral_contexts.find(r => r.referral_context_id === 'RC-001')
ck('a valid referral context expires after its short lifetime', checkReferralContext(rc1, p1, rev(FX, 'PRM-001'), st('PRM-001'), SNAPSHOT) === 'VALID' && checkReferralContext(rc1, p1, rev(FX, 'PRM-001'), st('PRM-001'), '2026-11-27T10:20:00+03:00') === 'EXPIRED_CONTEXT')

console.log(`\ncreator: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
