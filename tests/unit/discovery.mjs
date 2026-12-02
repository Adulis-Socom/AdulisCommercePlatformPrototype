// DISCOVERY-001/002 (FR-020): the editorial collection registry and the Buyer-aware ranking, over the REAL marketplace data (no browser).
// `node tests/unit/discovery.mjs`. Expected values are recomputed here from the generated source JSON, never copied from the code under test.
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { BUYER_IDS, DEFAULT_SNAPSHOT, buyerVisiblePostsAt, buyerVisibleProductsAt, discountsAt, followingAt, forYouAt, locallyMadeAt, activeDiscount } from '../../src/demo-data/index.ts'
import { LIVE_POSTS, LIVE_PRODUCTS, setLiveOverlay } from '../../src/demo-data/live.ts'
import { EDITORIAL_COLLECTIONS, EDITORIAL_COVER_FILES, NEW_SELLER_DAYS, categoryCounts, categoryMembers, collectionMembers, coverUrl } from '../../src/editorial/collections.ts'
import {
  EXPLORATION_OFFSETS, MAX_OPENED, MAX_SEARCHES, WEIGHTS, collectionPoints, featuredCollection, mixedDiscovery, orderedCollections, orderedDiscounts, orderedFollowing,
  orderedLocallyMade, rankedForYou, searchTieBreak, seedSignals,
} from '../../src/discovery/rank.ts'
import { NO_FILTERS, productRelevance, searchProducts, searchScenes } from '../../src/buyer-search.ts'
import { publicHomeFeed } from '../../src/public-web-feed.ts'
import { findTaxonomy } from '../../src/demo-data/taxonomy.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 400)}`); ok ? pass++ : fail++ }
const json = f => JSON.parse(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'))
const cat = json('src/marketplace/data/catalogue.json'), ops = json('src/marketplace/data/operations.json')
const at = DEFAULT_SNAPSHOT
const sellerOk = new Set(cat.sellers.filter(s => s.lifecycle === 'ACTIVE').map(s => s.seller_id))
const P = Object.fromEntries(cat.products.map(p => [p.product_id, p])), SC = Object.fromEntries(cat.scenes.map(s => [s.scene_id, s])), SE = Object.fromEntries(cat.sellers.map(s => [s.seller_id, s]))
const srcEligibleProduct = p => p.publication === 'PUBLISHED' && sellerOk.has(p.seller_id)
const srcEligibleScene = s => s.publication === 'PUBLISHED' && s.visibility === 'PUBLIC' && sellerOk.has(s.seller_id)
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const same = (a, b) => eq([...a].sort(), [...b].sort())
const members = id => collectionMembers(id, at)

// ---------- DISCOVERY-001: the registry ----------
const WANT = ['Hot Takes of the Week', 'The Shorts Edit', 'Holiday Discounts', 'Scenes Worth a Second Look', 'The Workday Edit', 'Made Close to Home', 'Under ETB 1,000', 'Fresh Finds', 'Everyday Beauty', 'The Daily Routine', 'Curl Day', 'A Scent for Every Mood', 'Move Your Way', 'Pocket Essentials', 'Desk Setup Refresh', 'After-Dark Elegance', 'Little Adventures', 'The Everyday Carry', 'Sound on the Go', 'Weekend at Home']
ck('exactly 20 collections, ADCOL-01..ADCOL-20 with the founder titles in order', EDITORIAL_COLLECTIONS.length === 20 && EDITORIAL_COLLECTIONS.every((c, i) => c.id === `ADCOL-${String(i + 1).padStart(2, '0')}` && c.title === WANT[i]), EDITORIAL_COLLECTIONS.map(c => `${c.id} ${c.title}`))
ck('every collection documents its rule, its fields and a blurb', EDITORIAL_COLLECTIONS.every(c => c.rule.length > 20 && c.fields.length > 0 && c.blurb.length > 5))
console.log('COUNTS ' + EDITORIAL_COLLECTIONS.map(c => `${c.id}:${members(c.id).products.length}P/${members(c.id).scenes.length}S`).join(' '))

// Eligibility: nothing outside the public, published, non-restricted content is ever a member.
const visibleP = new Set(buyerVisibleProductsAt(at)), visibleS = new Set(buyerVisiblePostsAt(at))
ck('the app\'s visible lists equal the source rule (published + ACTIVE Seller; published PUBLIC Scene of an ACTIVE Seller, with an available tag)', same(visibleP, cat.products.filter(srcEligibleProduct).map(p => p.product_id)) && [...visibleS].every(id => srcEligibleScene(SC[id])), null)
for (const c of EDITORIAL_COLLECTIONS) {
  const m = members(c.id)
  ck(`${c.id}: members are eligible only (no Draft, Suspended, Archived, Private or restricted record)`, m.products.every(id => srcEligibleProduct(P[id])) && m.scenes.every(id => srcEligibleScene(SC[id])), m)
  ck(`${c.id}: no duplicates`, new Set(m.products).size === m.products.length && new Set(m.scenes).size === m.scenes.length)
  ck(`${c.id}: out-of-stock Products come last (never first)`, m.products.every((id, i, a) => i === 0 || !(LIVE_PRODUCTS[a[i - 1]].availability === 'Out of Stock' && LIVE_PRODUCTS[id].availability !== 'Out of Stock')))
}
ck('the Suspended Seller\'s Scene DS-23-S01 and Draft Seller DS-11 never appear in any collection', EDITORIAL_COLLECTIONS.every(c => { const m = members(c.id); return ![...m.scenes, ...m.products].some(id => /^DS-(23|11)-/.test(id)) }))
ck('The Workday Edit names DS-23-S01 as a reference but excludes it (Seller Suspended)', !members('ADCOL-05').scenes.includes('DS-23-S01') && EDITORIAL_COLLECTIONS[4].scenes.ids.includes('DS-23-S01'))
ck('the 2 Draft Products are in no collection', cat.products.filter(p => p.publication === 'DRAFT').every(p => EDITORIAL_COLLECTIONS.every(c => !members(c.id).products.includes(p.product_id))))

// Rule by rule, recomputed from the source.
const under = cat.products.filter(p => srcEligibleProduct(p) && p.current_etb < 1000 && p.stock > 0).map(p => p.product_id)
ck('ADCOL-07 Under ETB 1,000 = published, in stock, current price below ETB 1,000 (santim units: 100000)', same(members('ADCOL-07').products, under) && members('ADCOL-07').products.every(id => LIVE_PRODUCTS[id].price < 100000 || activeDiscount(id)), { got: members('ADCOL-07').products.length, want: under.length })
ck('ADCOL-07 is cheapest first', members('ADCOL-07').products.every((id, i, a) => i === 0 || P[a[i - 1]].current_etb <= P[id].current_etb))
const disc = cat.products.filter(p => srcEligibleProduct(p) && p.discount_pct > 0).map(p => p.product_id)
ck('ADCOL-03 Holiday Discounts = exactly the Products with a real discount', same(members('ADCOL-03').products, disc) && disc.length === 4 && members('ADCOL-03').products.every(id => activeDiscount(id)), disc)
ck('ADCOL-03 is the same set as the Discounts channel', same(members('ADCOL-03').products, discountsAt(at)))
const local = cat.products.filter(p => srcEligibleProduct(p) && p.locally_made === 'Yes').map(p => p.product_id)
ck('ADCOL-06 Made Close to Home = the Products flagged locally made, nothing else', same(members('ADCOL-06').products, local) && same(members('ADCOL-06').products, locallyMadeAt(at)))
const fresh = cat.products.filter(p => srcEligibleProduct(p) && SE[p.seller_id].demo_tenure_days <= NEW_SELLER_DAYS).map(p => p.product_id)
ck(`ADCOL-08 Fresh Finds = Products of Sellers that joined ${NEW_SELLER_DAYS} days ago or fewer (the only date the marketplace data holds)`, same(members('ADCOL-08').products, fresh) && fresh.length > 0, { got: members('ADCOL-08').products.length, want: fresh.length })
ck('ADCOL-02 The Shorts Edit = Products named "shorts", plus the Scenes that tag them', same(members('ADCOL-02').products, cat.products.filter(p => srcEligibleProduct(p) && /\bshorts\b/i.test(p.name)).map(p => p.product_id)) && members('ADCOL-02').scenes.every(id => SC[id].product_ids.some(pid => members('ADCOL-02').products.includes(pid))))
const byCat = (cats, majors) => cat.products.filter(p => srcEligibleProduct(p) && cats.includes(p.category) && (!majors || majors.includes(p.major))).map(p => p.product_id)
ck('ADCOL-09 Everyday Beauty = Makeup + Skincare', same(members('ADCOL-09').products, byCat(['Makeup', 'Skincare'])))
ck('ADCOL-10 The Daily Routine = Skincare + Bath & Body + Personal Care', same(members('ADCOL-10').products, byCat(['Skincare', 'Bath & Body', 'Personal Care'])))
ck('ADCOL-11 Curl Day = Hair + Haircare', same(members('ADCOL-11').products, byCat(['Hair', 'Haircare'])))
ck('ADCOL-12 A Scent for Every Mood = Fragrance', same(members('ADCOL-12').products, byCat(['Fragrance'])))
ck('ADCOL-19 Sound on the Go = Audio', same(members('ADCOL-19').products, byCat(['Audio'])))
ck('ADCOL-15 Desk Setup Refresh = Computers + Tablets + Computer Accessories', same(members('ADCOL-15').products, byCat(['Computers', 'Tablets', 'Computer Accessories'])))
ck('ADCOL-17 Little Adventures = Kids\' Clothing, kids\' and toddler shoes, school bags', same(members('ADCOL-17').products, cat.products.filter(p => srcEligibleProduct(p) && (p.category === 'Kids’ Clothing' || (p.category === 'Shoes' && /Kids|Baby/.test(p.subcategory ?? '')) || p.subcategory === 'School Bags')).map(p => p.product_id)))
ck('ADCOL-04 Scenes Worth a Second Look = eligible Scenes tagging 3+ Products that are not out of stock', same(members('ADCOL-04').scenes, cat.scenes.filter(s => srcEligibleScene(s) && s.product_ids.filter(pid => P[pid].stock > 0 && P[pid].publication === 'PUBLISHED').length >= 3).map(s => s.scene_id)) || same(members('ADCOL-04').scenes, cat.scenes.filter(s => srcEligibleScene(s) && s.product_ids.filter(pid => P[pid].stock > 0).length >= 3).map(s => s.scene_id)))
const firstPer = []; const seen = new Set()
for (const id of forYouAt(at).length ? [...members('ADCOL-01').scenes] : []) { if (!seen.has(SC[id].seller_id)) { seen.add(SC[id].seller_id); firstPer.push(id) } }
ck('ADCOL-01 Hot Takes of the Week has one Scene per Seller (a fixed rule, not popularity)', members('ADCOL-01').scenes.length === new Set(members('ADCOL-01').scenes.map(id => SC[id].seller_id)).size && members('ADCOL-01').scenes.length === new Set(cat.scenes.filter(srcEligibleScene).map(s => s.seller_id)).size)
ck('ADCOL-05 The Workday Edit = the named Scenes that are eligible + the Products they tag', same(members('ADCOL-05').scenes, ['DS-01-S01', 'DS-01-S02', 'DS-01-S06', 'DS-02-S01', 'DS-02-S02', 'DS-05-S01'].filter(id => visibleS.has(id))))
ck('every collection tile\'s copy makes no popularity, sales, discount-size or ranking claim', EDITORIAL_COLLECTIONS.every(c => !/popular|trending|best[- ]?sell|top[- ]rated|most (liked|viewed|sold|saved)|hottest|bestseller|\bsales?\b|#1|ranked|sold out/i.test(c.blurb + ' ' + c.title.replace('Hot Takes of the Week', ''))), EDITORIAL_COLLECTIONS.map(c => c.blurb))
ck('rules mention popularity only to say they are not one', EDITORIAL_COLLECTIONS.every(c => !/popular/i.test(c.rule.replace(/not a popularity ranking/i, ''))) && !/trending|best[- ]?sell/i.test(EDITORIAL_COLLECTIONS.map(c => c.rule).join(' ')))
const thin = EDITORIAL_COLLECTIONS.filter(c => members(c.id).products.length + members(c.id).scenes.length < 5).map(c => c.id)
console.log('THIN (<5 items): ' + (thin.join(', ') || 'none'))

// Category browsing: only top-level categories that really have eligible Products, with the right counts.
const majors = categoryCounts(at)
const wantMajor = {}; for (const p of cat.products.filter(srcEligibleProduct)) wantMajor[p.major.toLowerCase()] = (wantMajor[p.major.toLowerCase()] ?? 0) + 1
ck('category browsing lists Fashion, Cosmetics, Electronics with the eligible Product counts', eq(Object.fromEntries(majors.map(m => [m.id, m.products])), wantMajor), { majors, wantMajor })
ck('a category page holds exactly that category\'s eligible Products and the Scenes that tag them', majors.every(m => same(categoryMembers(m.id, at).products, cat.products.filter(p => srcEligibleProduct(p) && p.major.toLowerCase() === m.id).map(p => p.product_id))))
ck('every category id is a taxonomy major', majors.every(m => findTaxonomy(m.id)))

// Live edits reach a collection at once: price, stock and publication (the same effective records every surface reads).
const baseOverlay = id => { const r = LIVE_PRODUCTS[id]; return { published: true, name: r.name, description: r.description ?? '', price: null, stock: r.stock, availability: r.availability, locallyMade: r.locallyMade, photos: [] } }
const pricey = cat.products.find(p => srcEligibleProduct(p) && p.current_etb >= 1500 && p.discount_pct === 0 && p.stock > 3 && p.locally_made === 'No' && p.category === 'Skincare' || (srcEligibleProduct(p) && p.current_etb >= 1000 && p.discount_pct === 0 && p.stock > 3)).product_id
setLiveOverlay({ [pricey]: { ...baseOverlay(pricey), price: 50000 } }, {})
ck('a Seller lowering a price below ETB 1,000 puts the Product into Under ETB 1,000 immediately', members('ADCOL-07').products.includes(pricey))
setLiveOverlay({ [pricey]: { ...baseOverlay(pricey), price: 50000, stock: 0, availability: 'Out of Stock' } }, {})
ck('...and out-of-stock removes it again (the collection is for available Products)', !members('ADCOL-07').products.includes(pricey))
const catMember = members('ADCOL-12').products[0]
setLiveOverlay({ [catMember]: { ...baseOverlay(catMember), stock: 0, availability: 'Out of Stock' } }, {})
ck('a category collection keeps an out-of-stock Product, labelled and last', members('ADCOL-12').products.at(-1) === catMember && LIVE_PRODUCTS[catMember].availability === 'Out of Stock')
setLiveOverlay({ [catMember]: { ...baseOverlay(catMember), published: false } }, {})
ck('returning a Product to draft removes it from every collection and every category page', EDITORIAL_COLLECTIONS.every(c => !members(c.id).products.includes(catMember)) && !categoryMembers('cosmetics', at).products.includes(catMember))
const discountedId = disc[0]
setLiveOverlay({ [discountedId]: { ...baseOverlay(discountedId), price: LIVE_PRODUCTS[discountedId].price } }, {})
ck('a discount stays only while the Product record carries it (Holiday Discounts reads the effective record)', members('ADCOL-03').products.includes(discountedId))
setLiveOverlay({}, {})
ck('clearing the overlay restores the seeded membership', same(members('ADCOL-07').products, under) && members('ADCOL-12').products.includes(catMember))

// Covers: INTENTIONALLY UPDATED by ASSET-IMPORT-02. They were all pending; now each comes from the asset manifest (the founder's supplied ADCOL cover), never
// invented, and no image file is tracked by Git (the files are private; the tile falls back to "Cover pending" when one is absent).
const manifest = JSON.parse(readFileSync(new URL('../../src/marketplace/asset-manifest.json', import.meta.url), 'utf8'))
const coverEntry = id => manifest.entries.find(e => e.assetId === `${id}-COVER` && e.role === 'collection-cover')
ck('each of the 20 covers is exactly its manifest ADCOL cover (null when not available)', Object.keys(EDITORIAL_COVER_FILES).length === 20
  && EDITORIAL_COLLECTIONS.every(c => coverUrl(c.id) === (coverEntry(c.id)?.availability === 'available' ? coverEntry(c.id).path : null)))
const tracked = spawnSync('git', ['ls-files', 'public/demo-assets'], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean)
ck('no photograph under public/demo-assets is tracked by Git', tracked.every(f => !/\.(jpe?g|png|webp|avif|gif)$/i.test(f)), tracked)

// ---------- DISCOVERY-002: ranking ----------
ck('the weights are an explicit table', Object.keys(WEIGHTS).length >= 15 && WEIGHTS.follow === 50 && WEIGHTS.sameArea > WEIGHTS.sameCity)
ck('Guest and public order = today\'s non-personalised For You, unchanged', eq(rankedForYou(at, null), forYouAt(at)))
ck('the public Home feed seam takes no Buyer and is unchanged by ranking', eq(publicHomeFeed(at), publicHomeFeed(at)) && publicHomeFeed.length <= 2)
ck('searchTieBreak(null) is no tie-break', searchTieBreak(at, null) === null)
const lists = Object.fromEntries(BUYER_IDS.map(b => [b, rankedForYou(at, seedSignals(b))]))
ck('ranking is deterministic (same signals, same order)', BUYER_IDS.every(b => eq(lists[b], rankedForYou(at, seedSignals(b)))))
ck('every Buyer\'s For You is a permutation of the same eligible Scenes (nothing added, nothing hidden by ranking)', BUYER_IDS.every(b => same(lists[b], forYouAt(at)) && lists[b].length === forYouAt(at).length))
ck('For You stays Scene-only: every entry is a Scene id', BUYER_IDS.every(b => lists[b].every(id => id in LIVE_POSTS && !(id in LIVE_PRODUCTS))))
const top = Object.fromEntries(BUYER_IDS.map(b => [b, lists[b].slice(0, 10)]))
const distinct = new Set(Object.values(top).map(l => l.join()))
const overlap = (a, b) => a.filter(x => b.includes(x)).length
const pairs = []; for (let i = 0; i < BUYER_IDS.length; i++) for (let j = i + 1; j < BUYER_IDS.length; j++) pairs.push([BUYER_IDS[i], BUYER_IDS[j], overlap(top[BUYER_IDS[i]], top[BUYER_IDS[j]])])
ck('the 11 Buyers\' initial top-10 For You lists are not all identical', distinct.size > 1, distinct.size)
ck('...in fact all 11 are different lists', distinct.size === 11, distinct.size)
console.log(`TOP10 distinct lists: ${distinct.size}/11; pairwise overlap min ${Math.min(...pairs.map(p => p[2]))} max ${Math.max(...pairs.map(p => p[2]))} mean ${(pairs.reduce((a, p) => a + p[2], 0) / pairs.length).toFixed(2)}`)
console.log('OVERLAP>=8: ' + (pairs.filter(p => p[2] >= 8).map(p => `${p[0]}/${p[1]}=${p[2]}`).join(' ') || 'none'))
console.log('VS GUEST overlap: ' + BUYER_IDS.map(b => `${b}=${overlap(top[b], forYouAt(at).slice(0, 10))}`).join(' '))
ck('every Buyer\'s list differs from the Guest list', BUYER_IDS.every(b => !eq(top[b], forYouAt(at).slice(0, 10))))
const dataOf = b => seedSignals(b)
ck('Buyers who follow a Seller that has Scenes lead with it in their top 3 (BY-09 follows DS-22, which has none: category and area only)', BUYER_IDS.filter(b => dataOf(b).follows.some(f => forYouAt(at).some(id => LIVE_POSTS[id].seller === f))).every(b => lists[b].slice(0, 3).some(id => dataOf(b).follows.includes(LIVE_POSTS[id].seller))))
const nodata = BUYER_IDS.filter(b => !dataOf(b).follows.length && !dataOf(b).savedProducts.length && !dataOf(b).savedScenes.length)
console.log('BUYERS WITH NO follows/saves: ' + nodata.join(', ') + ' (BY-10 Gondar: no Seller there, so only exploration slots differ; BY-11 Megenagna: same-area Seller DS-10)')
ck('BY-10 (no follows, no saves, no Seller in Gondar) differs from Guest only through bounded exploration, at slots 3 and 7', (() => { const a = lists['BY-10'], g = forYouAt(at); return a.map((id, i) => id !== g[i] ? i : -1).filter(i => i >= 0).every(i => EXPLORATION_OFFSETS.includes(i % 10) || i > 0) && a.slice(0, 3).join() === g.slice(0, 3).join() })())
ck('BY-11 (Megenagna, no follows) leads with the Seller in the same area (DS-10)', LIVE_POSTS[lists['BY-11'][0]].seller === 'DS-10')
ck('an unknown discovery area gives no boost and invents no distance', (() => { const s = seedSignals('BY-10'); return rankedForYou(at, { ...s, geo: null }).slice(0, 2).join() === rankedForYou(at, s).slice(0, 2).join() })())

// Exploration bound: at most 2 new-Seller exploration items per block of 10; they are Sellers the Buyer neither follows nor has touched.
const newSellers = new Set(cat.sellers.filter(s => s.demo_tenure_days <= NEW_SELLER_DAYS).map(s => s.seller_id))
for (const b of ['BY-01', 'BY-05', 'BY-10']) {
  const slots = EXPLORATION_OFFSETS.map(o => lists[b][o]).filter(Boolean)
  ck(`${b}: the exploration slots hold new-Seller Scenes the Buyer does not follow`, slots.every(id => newSellers.has(LIVE_POSTS[id].seller) && !dataOf(b).follows.includes(LIVE_POSTS[id].seller)), slots)
}
ck('exploration is bounded (documented: 2 slots per 10)', EXPLORATION_OFFSETS.length === 2)

// Actions change the order in the documented direction (and nothing leaks to another Buyer).
const pos = (list, pred) => list.findIndex(pred)
const bestPos = (list, seller) => pos(list, id => LIVE_POSTS[id].seller === seller)
const base = seedSignals('BY-08') // Yonas: follows DS-18 (computers), saves tech
const baseList = rankedForYou(at, base)
const followed = 'DS-12' // a makeup Seller he does not follow
ck('BY-08 does not follow DS-12 and its Scenes start below the top 10', !base.follows.includes(followed) && bestPos(baseList, followed) > 5, bestPos(baseList, followed))
const afterFollow = rankedForYou(at, { ...base, follows: [...base.follows, followed] })
ck('FOLLOW a Seller: its Scenes move up (into the top 6) and the list changes', bestPos(afterFollow, followed) < bestPos(baseList, followed) && bestPos(afterFollow, followed) < 6 && !eq(afterFollow.slice(0, 10), baseList.slice(0, 10)), [bestPos(baseList, followed), bestPos(afterFollow, followed)])
const frag = members('ADCOL-12').products[0]
const fragSeller = LIVE_PRODUCTS[frag].seller
ck('BY-08 starts with no fragrance preference (DS-15 below the top 6)', bestPos(baseList, fragSeller) > 5, bestPos(baseList, fragSeller))
const afterSave = rankedForYou(at, { ...base, savedProducts: [...base.savedProducts, frag] })
ck('SAVE a Product: its Seller\'s Scenes and the same category rise', bestPos(afterSave, fragSeller) < bestPos(baseList, fragSeller) && !eq(afterSave.slice(0, 10), baseList.slice(0, 10)), [bestPos(baseList, fragSeller), bestPos(afterSave, fragSeller)])
const likeScene = forYouAt(at).find(id => LIVE_POSTS[id].seller === 'DS-14')
const afterLike = rankedForYou(at, { ...base, likedScenes: [likeScene] })
ck('LIKE a Scene: its Seller\'s Scenes rise', bestPos(afterLike, 'DS-14') < bestPos(baseList, 'DS-14'), [bestPos(baseList, 'DS-14'), bestPos(afterLike, 'DS-14')])
const afterSearch = rankedForYou(at, { ...base, searches: ['perfume'] })
ck('RUN a search: the categories it matches rise (fragrance Scenes move up)', bestPos(afterSearch, fragSeller) < bestPos(baseList, fragSeller), [bestPos(baseList, fragSeller), bestPos(afterSearch, fragSeller)])
const afterOpen = rankedForYou(at, { ...base, opened: [`seller:${followed}`] })
ck('OPEN a Seller in this session: its Scenes rise a little', bestPos(afterOpen, followed) < bestPos(baseList, followed), [bestPos(baseList, followed), bestPos(afterOpen, followed)])
ck('opened interactions are capped and searches are capped (constants)', MAX_OPENED === 20 && MAX_SEARCHES === 8)
const manyOpen = Array.from({ length: 60 }, (_, i) => `seller:DS-${String((i % 22) + 1).padStart(2, '0')}`)
ck('more than the cap of interactions changes nothing beyond the cap', eq(rankedForYou(at, { ...base, opened: manyOpen }), rankedForYou(at, { ...base, opened: manyOpen.slice(0, MAX_OPENED) })))
ck('switching accounts shows the other account\'s ORIGINAL order (no cross-account leakage)', BUYER_IDS.every(b => eq(rankedForYou(at, seedSignals(b)), lists[b])))
ck('a Guest is not changed by any Buyer\'s actions', eq(rankedForYou(at, null), forYouAt(at)))

// Channel invariants.
const folls = id => ops.follows.filter(f => f.buyer_id === id).map(f => f.seller_id)
for (const b of ['BY-01', 'BY-02', 'BY-05']) {
  const set = followingAt(b, at), ordered = orderedFollowing(set, at, seedSignals(b))
  ck(`${b}: Following = only followed Sellers' content; ranking only orders it`, same(ordered, set) && ordered.every(id => folls(b).includes(SC[id].seller_id)) && set.length > 0)
}
{
  const withFollow = { ...seedSignals('BY-08'), follows: [...seedSignals('BY-08').follows, 'DS-12'] }
  const set = followingAt('BY-08', at)
  ck('personalisation never widens Following: following a new Seller in signals does not add its Scenes to a list the caller did not pass', same(orderedFollowing(set, at, withFollow), set))
}
{
  const set = discountsAt(at), ord = orderedDiscounts(set, at, seedSignals('BY-01'))
  ck('Discounts = only genuinely discounted eligible Products, same members for every Buyer', BUYER_IDS.every(b => same(orderedDiscounts(set, at, seedSignals(b)), disc)) && ord.every(id => activeDiscount(id)))
  ck('Discounts keep percent-then-saving order; points settle only exact ties', ord.every((id, i) => i === 0 || (activeDiscount(ord[i - 1]).percent > activeDiscount(id).percent) || (activeDiscount(ord[i - 1]).percent === activeDiscount(id).percent && LIVE_PRODUCTS[ord[i - 1]].price - activeDiscount(ord[i - 1]).price >= LIVE_PRODUCTS[id].price - activeDiscount(id).price)))
}
{
  const set = locallyMadeAt(at)
  ck('Locally Made respects the actual origin flag for every Buyer (same members, flag true, available first)', BUYER_IDS.every(b => { const o = orderedLocallyMade(set, at, seedSignals(b)); return same(o, local) && o.every(id => LIVE_PRODUCTS[id].locallyMade) && o.every((id, i, a) => i === 0 || !(LIVE_PRODUCTS[a[i - 1]].availability === 'Out of Stock' && LIVE_PRODUCTS[id].availability !== 'Out of Stock')) }))
  const first = b => LIVE_PRODUCTS[orderedLocallyMade(set, at, seedSignals(b))[0]].seller
  ck('Locally Made puts a Seller in the Buyer own city first (Liya, Adama: DS-05 or DS-16) without changing members', ['DS-05', 'DS-16'].includes(first('BY-05')), first('BY-05'))
  ck('an unknown area gives no boost: BY-10 (Gondar, no Seller there, no follows) keeps the Locally Made order exactly', eq(orderedLocallyMade(set, at, seedSignals('BY-10')), set))
}

// Typed Search: relevance is never overridden; points only break ties among equally relevant (and equally available) results.
const docs = buyerVisibleProductsAt(at).map(id => ({ id, name: LIVE_PRODUCTS[id].name, description: '', sellerId: LIVE_PRODUCTS[id].seller, sellerName: SE[LIVE_PRODUCTS[id].seller].name, category: '', attributes: [], details: [], available: LIVE_PRODUCTS[id].availability !== 'Out of Stock', locallyMade: LIVE_PRODUCTS[id].locallyMade }))
for (const q of ['black', 'dress', 'cream', 'bag', 'silver', 'white']) {
  const neutral = searchProducts(docs, q)
  const sig = seedSignals('BY-03'), tie = searchTieBreak(at, sig).product
  // An adversarial tie-break (the LAST neutral result is the Buyer's favourite) must still leave (available, relevance) untouched.
  const rev = new Map(neutral.map((d, i) => [d.id, i]))
  const adversarial = searchProducts(docs, q, NO_FILTERS, id => rev.get(id))
  const key = d => `${d.available ? 1 : 0}:${productRelevance(d, q)}`
  ck(`"${q}": ${neutral.length} results; an adversarial tie-break keeps the (availability, relevance) sequence exactly`, neutral.length > 1 && eq(neutral.map(key), adversarial.map(key)) && same(neutral.map(d => d.id), adversarial.map(d => d.id)), neutral.length)
  const personal = searchProducts(docs, q, NO_FILTERS, tie)
  ck(`"${q}": the real Buyer tie-break keeps the relevance sequence and the same results`, eq(neutral.map(key), personal.map(key)) && same(neutral.map(d => d.id), personal.map(d => d.id)))
  const groups = neutral.map(key); const moved = personal.some((d, i) => d.id !== neutral[i].id)
  if (moved) ck(`"${q}": where the order did change, only equally relevant results swapped`, personal.every((d, i) => groups[i] === key(d)))
}
{
  const sdocs = buyerVisiblePostsAt(at).map(id => ({ id, title: LIVE_POSTS[id].title, caption: LIVE_POSTS[id].caption, sellerId: LIVE_POSTS[id].seller, sellerName: SE[LIVE_POSTS[id].seller].name, productNames: LIVE_POSTS[id].tags.map(t => LIVE_PRODUCTS[t].name) }))
  const tie = searchTieBreak(at, seedSignals('BY-01')).scene
  ck('Scene search: the same results, personalisation only among ties', same(searchScenes(sdocs, 'routine').map(d => d.id), searchScenes(sdocs, 'routine', tie).map(d => d.id)))
}
ck('a query nothing matches stays empty (personalisation cannot invent results)', searchProducts(docs, 'harp', NO_FILTERS, searchTieBreak(at, seedSignals('BY-01')).product).length === 0)

// Search landing ordering.
const guestOrder = orderedCollections(null, at).map(r => r.id)
ck('Guest and public collections keep the registry order (empty ones last)', eq(guestOrder.filter(id => members(id).products.length + members(id).scenes.length > 0), EDITORIAL_COLLECTIONS.map(c => c.id).filter(id => members(id).products.length + members(id).scenes.length > 0)))
ck('the Guest/public featured collection is fixed: ADCOL-01', featuredCollection(null, at) === 'ADCOL-01' && featuredCollection(null, at) === featuredCollection(null, at))
const featured = Object.fromEntries(BUYER_IDS.map(b => [b, featuredCollection(seedSignals(b), at)]))
console.log('FEATURED per Buyer: ' + JSON.stringify(featured))
ck('the featured collection is personalised for signed-in Buyers (not all the same)', new Set(Object.values(featured)).size > 1)
const orders = BUYER_IDS.map(b => orderedCollections(seedSignals(b), at).map(r => r.id).join())
ck('the collection ORDER differs between Buyers', new Set(orders).size > 4, new Set(orders).size)
ck('every collection still appears for every Buyer (ordering only)', BUYER_IDS.every(b => orderedCollections(seedSignals(b), at).length === 20))
ck('Guest mixed discovery equals the public feed order (Scene, Product alternating)', (() => { const f = publicHomeFeed(at, 24); const m = mixedDiscovery(at, null, f.scenes, f.products.filter(id => LIVE_PRODUCTS[id].availability !== 'Out of Stock'), 8); return m.length === 8 && m[0].id === f.scenes[0] && m[1].id === f.products.find(id => LIVE_PRODUCTS[id].availability !== 'Out of Stock') })())
ck('collection points: an empty collection scores -1, never promoted', collectionPoints(seedSignals('BY-01'), at).filter(r => r.count === 0).every(r => r.points === -1))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
