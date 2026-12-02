// CRE-DISCOVERY-01 (Batch 29G): Buyer and public Creator / Promotion discovery, no browser. The one public rule (src/creator/discovery.ts), typed Search
// eligibility, Following composition, Collections key type, public routes (src/public-web.ts) and the For You placement experiment
// (src/discovery/creator-placement.ts: off = the feed unchanged; on = cap, no adjacency, no duplicate Scene/revision). `node tests/unit/creator-discovery.mjs`
import { readFileSync } from 'node:fs'
import { seedAdmission } from '../../src/creator/admission.ts'
import { applyCreator, statusOf } from '../../src/creator/promotions.ts'
import { worldFromMarketplace } from '../../src/creator/rules.ts'
import {
  FOLLOWING_SCENES_PER_PROMOTION, LABEL_TEXT, creatorBySlug, followedPromotions, followingFeed, isPublicCreator, promotionBySlug, promotionLabel, promotionSaveKey,
  publicProfilePromotions, publicPromotion, referralSeam, sceneLeads, searchCreators, searchPromotions,
} from '../../src/creator/discovery.ts'
import { DEFAULT_PLACEMENT, placeCreatorAttributions } from '../../src/discovery/creator-placement.ts'
import { buyerLink, parsePublicLink, parsePublicPath, publicUrl, resolveWebRoute } from '../../src/public-web.ts'
import { normalize, split } from '../../src/buyer-collections.ts'
import { DEFAULT_SNAPSHOT } from '../../src/demo-data/index.ts'
import { rankedForYou } from '../../src/discovery/rank.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 400)}`); ok ? pass++ : fail++ }
const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
const FX = json('../../src/creator/data/fixtures.json')
const CAT = json('../../src/marketplace/data/catalogue.json'), OPS = json('../../src/marketplace/data/operations.json')
const W = worldFromMarketplace(CAT, OPS.team_members)
const sellerName = id => CAT.sellers.find(s => s.seller_id === id)?.name ?? id
let s = seedAdmission(FX)
const ids = list => list.map(x => x.promotion?.promotion_id ?? x.creator_id).sort().join()

// ---- the one public rule: expected sets recomputed from the canonical status, never copied ----
const expectedPublic = s.promotions.filter(p => statusOf(s, W, p).public && s.creators.find(c => c.creator_id === p.creator_id).state === 'APPROVED').map(p => p.promotion_id).sort()
const gotPublic = s.promotions.filter(p => publicPromotion(s, W, p.promotion_id)).map(p => p.promotion_id).sort()
ck('public Promotions = exactly the canonically public ones (ACTIVE, approved Creator)', gotPublic.join() === expectedPublic.join() && gotPublic.length > 0, { gotPublic, expectedPublic })
ck('no SCHEDULED/PRIVATE/EXPIRED/RESTRICTED/ARCHIVED/DRAFT/PENDING Promotion is public (the 19 intended-ACTIVE ones are)', ['CRE-01-PR03', 'CRE-01-PR05', 'CRE-01-PR07', 'CRE-08-PR02', 'CRE-08-PR03', 'CRE-01-PR08', 'CRE-01-PR04', 'CRE-02-PR06', 'CRE-08-PR01', 'CRE-06-PR01', 'CRE-02-PR04'].every(id => !publicPromotion(s, W, id)))
ck('public Creators = APPROVED only (pending, needs-information, suspended never)', s.creators.filter(isPublicCreator).map(c => c.creator_id).join() === s.creators.filter(c => c.state === 'APPROVED').map(c => c.creator_id).join() && !isPublicCreator(s.creators.find(c => c.creator_id === 'CRE-08')))
ck('slugs: amira-creator-demo resolves; suspended elias-, pending mikael-, needs-information ruth-creator-demo, unknown and malformed (internal id) do not', !!creatorBySlug(s, 'amira-creator-demo') && ['elias-creator-demo', 'mikael-creator-demo', 'ruth-creator-demo', 'nobody-creator-demo', 'CRE-01', '../x', ''].every(x => !creatorBySlug(s, x)))
ck('Promotion slugs: cre-01-pr01 resolves; expired cre-01-pr07, Private cre-01-pr05, restricted cre-08-pr02, internal id CRE-01-PR01 do not', !!promotionBySlug(s, W, 'cre-01-pr01') && ['cre-01-pr07', 'cre-01-pr05', 'cre-08-pr02', 'CRE-01-PR01', 'cre-99-pr01'].every(x => !promotionBySlug(s, W, x)))
ck('a suspended Creator\'s profile lists nothing (CRE-08-PR01 belongs to CRE-08)', publicProfilePromotions(s, W, s.creators.find(c => c.creator_id === 'CRE-08')).length === 0)
ck('profile order: CRE-01 pinned CRE-01-PR01 first, then the other public ones (PR02, PR06)', (() => { const o = publicProfilePromotions(s, W, creatorBySlug(s, 'amira-creator-demo')).map(x => x.promotion.promotion_id); return o[0] === 'CRE-01-PR01' && o.slice().sort().join() === 'CRE-01-PR01,CRE-01-PR02,CRE-01-PR06' })())

// ---- labels ----
const L = id => { const x = publicPromotion(s, W, id); return promotionLabel(s, x.promotion, x.revision) }
ck('labels: official partnership CRE-01-PR01, self-promotion CRE-02-PR01 (Nahom / Signal Room), external CRE-01-PR06', L('CRE-01-PR01') === 'OFFICIAL_PARTNERSHIP' && L('CRE-02-PR01') === 'SELF_PROMOTION' && L('CRE-01-PR06') === 'EXTERNAL_BUSINESS', [L('CRE-01-PR01'), L('CRE-02-PR01'), L('CRE-01-PR06')])
ck('external label is the exact required sentence', LABEL_TEXT.EXTERNAL_BUSINESS === "Seller doesn't have an account on Adulis.")

// ---- typed Search ----
ck('Search Creators: "amira" finds Amira (CRE-01)', searchCreators(s, 'amira').map(c => c.creator_id).join() === 'CRE-01')
ck('Search Creators: suspended "elias" (CRE-08), pending "mikael" (CRE-06), needs-information "ruth" (CRE-07) find nothing', ['elias', 'mikael', 'ruth'].every(q => searchCreators(s, q).length === 0))
ck('Search Creators: empty query finds nothing', searchCreators(s, '  ').length === 0)
const promoHits = q => searchPromotions(s, W, q, sellerName).map(x => x.promotion.promotion_id)
ck('Search Promotions: "wardrobe" finds ACTIVE CRE-01-PR01 only', promoHits('wardrobe').join() === 'CRE-01-PR01', promoHits('wardrobe'))
ck('Search Promotions: "complaint" (RESTRICTED CRE-08-PR02), "pearls" (SCHEDULED CRE-01-PR03), "satin" (Private CRE-01-PR05), "evening" (EXPIRED PR07 / Private CRE-08-PR01) find nothing', ['complaint', 'pearls', 'satin', 'evening'].every(q => promoHits(q).length === 0), ['complaint', 'pearls', 'satin', 'evening'].map(promoHits))
ck('Search Promotions: an external business by name ("juniper" -> CRE-01-PR06; the restricted "horizon" CRE-08-PR02 never)', promoHits('juniper').join() === 'CRE-01-PR06' && promoHits('horizon').length === 0, [promoHits('juniper'), promoHits('horizon')])
ck('Search Promotions: every hit is public', ['a', 'e', 'my', 'the'].flatMap(promoHits).every(id => expectedPublic.includes(id)))
ck('Search Promotions: by Creator name ("nahom" -> the four public CRE-02 Promotions only)', promoHits('nahom').slice().sort().join() === 'CRE-02-PR01,CRE-02-PR02,CRE-02-PR03,CRE-02-PR05', promoHits('nahom'))

// ---- Following composition ----
const fp = followedPromotions(s, W, ['CRE-01', 'CRE-08', 'CRE-06']).map(x => x.promotion.promotion_id)
ck('followed Promotions: only public ones of public Creators (suspended CRE-08 and pending CRE-06 add nothing)', fp.slice().sort().join() === 'CRE-01-PR01,CRE-01-PR02,CRE-01-PR06', fp)
const scenes = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9']
const feed = followingFeed(scenes, ['P1', 'P2', 'P3'])
ck('Following: Scene order is unchanged', feed.filter(i => i.kind === 'scene').map(i => i.id).join() === scenes.join())
ck(`Following: a Promotion after every ${FOLLOWING_SCENES_PER_PROMOTION} Scenes, the rest at the end, typed`, feed.map(i => `${i.kind[0]}${i.id}`).join() === 'sS1,sS2,sS3,sS4,pP1,sS5,sS6,sS7,sS8,pP2,sS9,pP3', feed)
ck('Following: no Promotions = the Scenes only', followingFeed(scenes, []).every(i => i.kind === 'scene') && followingFeed(scenes, []).length === 9)
ck('Following: Promotions only (no followed Sellers)', followingFeed([], ['P1']).map(i => i.kind).join() === 'promotion')
ck('Following: duplicates are served once', followingFeed(['S1', 'S1'], ['P1', 'P1']).length === 2)

// ---- Collections: promotion is its own key type ----
const col = normalize([{ id: 'C', name: 'Saved', isDefault: true, items: ['product:P1', 'post:S1', promotionSaveKey('CRE-01-PR02'), 'bogus:1'] }])
ck('Collections keep "promotion:" keys (independent target type) and drop unknown kinds', col[0].items.join() === 'product:P1,post:S1,promotion:CRE-01-PR02')
ck('split() returns Promotions separately from Products and Scenes', JSON.stringify(split(col[0])) === JSON.stringify({ products: ['P1'], posts: ['S1'], promotions: ['CRE-01-PR02'] }))

// ---- public routes ----
const link = parsePublicLink('?surface=web&view=creator&id=amira-creator-demo')
ck('route: view=creator&id=<slug>', link?.view === 'creator' && link.id === 'amira-creator-demo' && resolveWebRoute(link).kind === 'creator')
ck('route: view=promotion&id=<slug>', resolveWebRoute(parsePublicLink('?surface=web&view=promotion&id=cre-01-pr01')).slug === 'cre-01-pr01')
ck('route: a malformed id is unavailable (upper case, path, script)', ['CRE-01', '../etc', '<x>', 'a b'].every(id => resolveWebRoute(parsePublicLink(`?surface=web&view=promotion&id=${encodeURIComponent(id)}`)).kind === 'unavailable'))
ck('route: view=creator without id is unavailable', resolveWebRoute(parsePublicLink('?surface=web&view=creator')).kind === 'unavailable')
ck('buyerLink round-trips creator and promotion', buyerLink({ screen: 'creator', creator: 'amira-creator-demo' })?.id === 'amira-creator-demo' && buyerLink({ screen: 'promotion', promotion: 'cre-01-pr01' })?.view === 'promotion' && buyerLink({ screen: 'creator' }) === null)
ck('publicUrl carries id', publicUrl({ surface: 'web', view: 'promotion', id: 'cre-01-pr01' }, { origin: 'https://x.test', pathname: '/', search: '' }) === 'https://x.test/?surface=web&view=promotion&id=cre-01-pr01')
ck('short paths /c/<slug> and /c/<slug>/p/<slug> (base aware)', parsePublicPath('/c/amira-creator-demo')?.view === 'creator' && parsePublicPath('/app/c/amira-creator-demo/p/cre-01-pr01', '/app/')?.id === 'cre-01-pr01' && parsePublicPath('/') === undefined && parsePublicPath('/c/BAD!')?.bad === true)

// ---- referral seam (29H consumes it) ----
const seam = referralSeam(publicPromotion(s, W, 'CRE-01-PR01'), 'SEARCH')
ck('referral seam binds Creator, exact revision, Market, registered Seller and the source surface; no id/time yet', seam.creator_id === 'CRE-01' && seam.revision_no === publicPromotion(s, W, 'CRE-01-PR01').revision.revision_no && seam.market === 'Ethiopia' && seam.registered_seller_id === 'DS-01' && seam.source_surface === 'SEARCH' && !('referral_context_id' in seam))
ck('external referral seam has no registered Seller', referralSeam(publicPromotion(s, W, 'CRE-01-PR06'), 'FOLLOWING').registered_seller_id === null)

// ---- eligibility follows the store: a withdrawn Promotion leaves Search, profile and Following at once ----
s = applyCreator(s, { type: 'WITHDRAW', account: 'AC-CRE-01', promotion_id: 'CRE-01-PR02' }, W).state
ck('after WITHDRAW: CRE-01-PR02 is not public, not in Search, not on the profile, not in Following', !publicPromotion(s, W, 'PRM-002') && !promoHits('denim').includes('CRE-01-PR02') && !publicProfilePromotions(s, W, creatorBySlug(s, 'amira-creator-demo')).some(x => x.promotion.promotion_id === 'CRE-01-PR02') && !followedPromotions(s, W, ['CRE-01']).some(x => x.promotion.promotion_id === 'CRE-01-PR02'))
s = seedAdmission(FX)

// ---- For You: Scene-led candidates ----
const leads = sceneLeads(s, W)
const leadPromos = [...new Set(leads.map(l => l.promotion_id))].sort()
ck('Scene-led candidates: public REGISTERED Promotions with a public linked Scene only', leadPromos.every(id => { const x = publicPromotion(s, W, id); return x && x.revision.target_kind === 'REGISTERED_SELLER' && x.revision.registered.targets.some(t => t.type === 'SCENE') }) && leadPromos.length > 0, leadPromos)
ck('external Promotions (CRE-01-PR06, CRE-02-PR05, CRE-03-PR05, CRE-04-PR04, CRE-05-PR05) are never candidates; a registered Promotion with no Scene would not be either', ['CRE-01-PR06', 'CRE-02-PR05', 'CRE-03-PR05', 'CRE-04-PR04', 'CRE-05-PR05'].every(id => !leadPromos.includes(id)))
ck('every lead names a Scene the Promotion targets', leads.every(l => publicPromotion(s, W, l.promotion_id).revision.registered.targets.some(t => t.type === 'SCENE' && t.id === l.scene)))

// ---- For You placement ----
const today = rankedForYou(DEFAULT_SNAPSHOT, null)
const off = placeCreatorAttributions(today, leads)
ck('config OFF (the default) = today\'s feed, unit for unit, no attribution', DEFAULT_PLACEMENT.enabled === false && off.map(u => u.scene).join() === today.join() && off.every(u => !u.lead))
ck('config OFF explicit = identical', placeCreatorAttributions(today, leads, { enabled: false, per: 20 }).map(u => u.scene).join() === today.join())
const on = placeCreatorAttributions(today, leads, { enabled: true, per: 20 })
const placedAt = on.flatMap((u, i) => (u.lead ? [i] : []))
ck('config ON: the feed itself is unchanged (Scene-only units, same order)', on.map(u => u.scene).join() === today.join())
ck('config ON: at most one placement per 20 served units', Math.max(0, ...Object.values(placedAt.reduce((m, i) => ({ ...m, [Math.floor(i / 20)]: (m[Math.floor(i / 20)] ?? 0) + 1 }), {}))) <= 1 && placedAt.length <= Math.ceil(today.length / 20), placedAt)
ck('config ON: at least one placement on the real feed (the experiment is demonstrable)', placedAt.length >= 1, { placedAt, n: today.length })
ck('config ON: never adjacent', placedAt.every((i, k) => k === 0 || i - placedAt[k - 1] >= 2))
ck('config ON: each attribution sits on the Scene its Promotion links', on.every(u => !u.lead || u.lead.scene === u.scene))
ck('config ON: no Promotion revision served twice', new Set(on.filter(u => u.lead).map(u => `${u.lead.promotion_id}#${u.lead.revision_no}`)).size === placedAt.length)
// synthetic: every unit has a lead -> cap and adjacency do the work
const syn = Array.from({ length: 45 }, (_, i) => `S${i}`)
const synLeads = syn.map((sc, i) => ({ scene: sc, promotion_id: `P${i}`, revision_no: 1, creator_id: `C${i % 3}` }))
const synOn = placeCreatorAttributions(syn, synLeads, { enabled: true, per: 20 }).flatMap((u, i) => (u.lead ? [i] : []))
ck('synthetic 45 units, all eligible: placements at 0, 20, 40 (cap 1/20)', synOn.join() === '0,20,40', synOn)
const edge = placeCreatorAttributions(['A', 'B'], [{ scene: 'A', promotion_id: 'P', revision_no: 1, creator_id: 'C' }, { scene: 'B', promotion_id: 'Q', revision_no: 1, creator_id: 'D' }], { enabled: true, per: 1 })
ck('adjacency holds even when the cap would allow both (per = 1)', edge.filter(u => u.lead).length === 1)
const dup = placeCreatorAttributions(['A', 'X', 'Y', 'A'], [{ scene: 'A', promotion_id: 'P', revision_no: 1, creator_id: 'C' }, { scene: 'A', promotion_id: 'Q', revision_no: 1, creator_id: 'D' }], { enabled: true, per: 2 })
ck('a repeated Scene unit is never attributed again (no duplicate Scene serving)', dup.filter(u => u.lead).length === 1 && !dup[3].lead)
const sameRev = placeCreatorAttributions(['A', 'X', 'Y', 'B'], [{ scene: 'A', promotion_id: 'P', revision_no: 1, creator_id: 'C' }, { scene: 'B', promotion_id: 'P', revision_no: 1, creator_id: 'C' }], { enabled: true, per: 2 })
ck('the same Promotion revision is placed once even when it links two served Scenes', sameRev.filter(u => u.lead).length === 1)
const diverse = placeCreatorAttributions(['A', 'X', 'B'], [{ scene: 'A', promotion_id: 'P', revision_no: 1, creator_id: 'C' }, { scene: 'B', promotion_id: 'Q', revision_no: 1, creator_id: 'C' }, { scene: 'B', promotion_id: 'R', revision_no: 1, creator_id: 'D' }], { enabled: true, per: 2 })
ck('Creator diversity: a different Creator is preferred after a placement', diverse[2].lead?.creator_id === 'D')

console.log(`\ncreator-discovery: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
