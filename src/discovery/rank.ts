// DISCOVERY-002 (FR-020): deterministic Buyer-aware discovery ranking. Pure TypeScript (explicit .ts imports, no enums or parameter properties): Node
// unit-tests it over the real marketplace data (tests/unit/discovery.mjs). No model, network, clock, randomness or tracking service: the same Buyer
// signals and the same effective records always give the same order. The weights, caps, decay and tie-breaks are the table below, documented in
// PERSONALIZATION_RULES.md; nothing here is a production recommender and none of it claims popularity, sales or a comparison.
//
// WHO IS PERSONALISED: only a signed-in Buyer (a `DiscoverySignals`). A Guest and every public Web App visitor pass `null` and receive the
// non-personalised order unchanged. WHAT IT NEVER DOES: widen a list (Following stays the followed Sellers' content, Discounts stays genuinely
// discounted Products, Locally Made stays locally made Products: ranking only ORDERS what the channel's own rule already admits), override a typed
// Search query's relevance (it only breaks ties among equally relevant results), or show anything ineligible (the candidates are the Buyer-visible lists).
import {
  BUYERS, COLLECTIONS, COLLECTION_IDS, buyerGeo, buyerVisibleProductsAt, currentPrice, forYouAt, activeDiscount,
} from '../demo-data/index.ts'
import type { Moment, ProductId, ShoppablePostId } from '../demo-data/index.ts'
import { LIVE_POSTS, LIVE_PRODUCTS, LIVE_SELLERS, liveProductDetails } from '../demo-data/live.ts'
import { findTaxonomy } from '../demo-data/taxonomy.ts'
import { deliveryTo } from '../marketplace/geography.ts'
import type { Geo } from '../marketplace/geography.ts'
import { tokens } from '../buyer-search.ts'
import { EDITORIAL_COLLECTIONS, isNewSeller, membersOf } from '../editorial/collections.ts'

/** What the ranking may know about a signed-in Buyer. Everything is the Buyer's own account state; nothing here is a guess about the person. */
export interface DiscoverySignals {
  buyer: string
  /** Followed Seller ids. */
  follows: readonly string[]
  /** Saved Product and Scene ids (in any of the Buyer's private Collections). */
  savedProducts: readonly string[]
  savedScenes: readonly string[]
  likedScenes: readonly string[]
  /** Recent searches, newest first. */
  searches: readonly string[]
  /** Discovery interactions this session, newest first: 'product:ID' | 'scene:ID' | 'seller:ID'. */
  opened: readonly string[]
  /** The Buyer's discovery area (city and area) when known; null = unknown, which gives no boost. */
  geo: Geo | null
}

/** The prototype weights (PERSONALIZATION_RULES.md). Points add up; the order is by points, highest first. */
export const WEIGHTS = {
  /** A Seller the Buyer follows. */
  follow: 50,
  /** Per saved Product or Scene of a Seller, capped. */
  savedSeller: 12, savedSellerCap: 24,
  /** Per liked Scene of a Seller, capped. */
  likedSeller: 10, likedSellerCap: 20,
  /** Per opened Product, Scene or Seller of a Seller (each opening decays), capped. */
  openedSeller: 4, openedSellerCap: 12,
  /** A recent search that names the Seller. */
  searchSeller: 10,
  /** Category affinity, in points added to a category for each signal. */
  categoryFollow: 6, categorySaved: 10, categoryLiked: 8, categorySearch: 8, categoryOpened: 3,
  /** An item's category points are the sum over its categories, capped; the top-level (major) category carries MAJOR_SHARE of every increment, capped. */
  categoryCap: 30, majorShare: 0.4, majorCap: 12,
  /** Recency decay per step back: searches count 0.8^n, interactions 0.9^n. */
  searchDecay: 0.8, openedDecay: 0.9,
  /** Discovery area: same area, same city, and a Seller that states it delivers to the Buyer's place. An unknown or unmatched place scores 0. */
  sameArea: 14, sameCity: 8, statedDelivery: 4,
  /** Scene lists only: each Scene already placed from the same Seller costs the next one this many points, so one Seller does not fill the top of a feed. */
  repeatSeller: 8,
} as const

/** At most EXPLORATION_SLOTS_PER_BLOCK of every EXPLORATION_BLOCK results are new-Seller exploration, at these 0-based offsets inside each block. */
export const EXPLORATION_BLOCK = 10
export const EXPLORATION_OFFSETS: readonly number[] = [3, 7]
export const EXPLORATION_SLOTS_PER_BLOCK = EXPLORATION_OFFSETS.length
export const MAX_SEARCHES = 8
export const MAX_OPENED = 20

/** 32-bit FNV-1a: the one deterministic "random" in the module, used only to pick which new-Seller items fill the exploration slots for a Buyer. */
function fnv(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  return h >>> 0
}

const categoryKey = (id: string): string | null => {
  const category = liveProductDetails(id)?.category
  return category ? category.split('/').slice(0, 2).join('/') : null
}
const majorKey = (key: string) => key.split('/')[0]

/** The dataset's own starting signals for a Buyer: the follows, the saves in the Buyer's seeded Collections and the Buyer's area. The marketplace data has no likes and no recent searches. */
export function seedSignals(buyer: string): DiscoverySignals {
  const record = BUYERS[buyer as keyof typeof BUYERS]
  const items = COLLECTION_IDS.filter(id => COLLECTIONS[id].owner === buyer).flatMap(id => COLLECTIONS[id].items)
  return {
    buyer, follows: [...(record?.follows ?? [])],
    savedProducts: items.flatMap(i => ('product' in i ? [i.product as string] : [])), savedScenes: items.flatMap(i => ('post' in i ? [i.post as string] : [])),
    likedScenes: [], searches: [...(record?.recentSearches ?? [])], opened: [], geo: record ? buyerGeo(buyer) : null,
  }
}

export interface Scorer {
  scene: (id: string) => number
  product: (id: string) => number
  seller: (id: string) => number
  /** The Seller the Buyer follows or has otherwise engaged with (saved, liked or opened). */
  known: (seller: string) => boolean
}

/** The Buyer's points for every item, computed once from the signals and the eligible records at `at`. */
export function makeScorer(signals: DiscoverySignals, at: Moment): Scorer {
  const eligible = buyerVisibleProductsAt(at)
  const sellerCategories = new Map<string, Set<string>>()
  for (const id of eligible) { const key = categoryKey(id); if (key) sellerCategories.set(LIVE_PRODUCTS[id].seller, (sellerCategories.get(LIVE_PRODUCTS[id].seller) ?? new Set()).add(key)) }
  const sceneCategories = (id: string): string[] => [...new Set(LIVE_POSTS[id as ShoppablePostId]?.tags.map(categoryKey).filter((k): k is string => !!k))]
  const productSeller = (id: string) => LIVE_PRODUCTS[id as ProductId]?.seller
  const sceneSeller = (id: string) => LIVE_POSTS[id as ShoppablePostId]?.seller

  const sellerPoints = new Map<string, number>()
  const add = (map: Map<string, number>, key: string, points: number, cap = Infinity) => map.set(key, Math.min(cap, (map.get(key) ?? 0) + points))
  const categoryPoints = new Map<string, number>()
  const addCategory = (key: string, points: number) => {
    add(categoryPoints, key, points)
    add(categoryPoints, majorKey(key), points * WEIGHTS.majorShare)
  }
  const knownSellers = new Set<string>(signals.follows)

  // Follows.
  for (const seller of signals.follows) {
    add(sellerPoints, seller, WEIGHTS.follow)
    for (const key of sellerCategories.get(seller) ?? []) addCategory(key, WEIGHTS.categoryFollow)
  }
  // Saves and likes: the item's Seller and categories.
  const saved = new Map<string, number>(), liked = new Map<string, number>(), opened = new Map<string, number>()
  const itemCategories = (kind: 'product' | 'scene', id: string) => (kind === 'product' ? [categoryKey(id)].filter((k): k is string => !!k) : sceneCategories(id))
  for (const id of signals.savedProducts) { const s = productSeller(id); if (s) { add(saved, s, WEIGHTS.savedSeller, WEIGHTS.savedSellerCap); knownSellers.add(s) } for (const k of itemCategories('product', id)) addCategory(k, WEIGHTS.categorySaved) }
  for (const id of signals.savedScenes) { const s = sceneSeller(id); if (s) { add(saved, s, WEIGHTS.savedSeller, WEIGHTS.savedSellerCap); knownSellers.add(s) } for (const k of itemCategories('scene', id)) addCategory(k, WEIGHTS.categorySaved) }
  for (const id of signals.likedScenes) { const s = sceneSeller(id); if (s) { add(liked, s, WEIGHTS.likedSeller, WEIGHTS.likedSellerCap); knownSellers.add(s) } for (const k of itemCategories('scene', id)) addCategory(k, WEIGHTS.categoryLiked) }
  // Opened this session: newest first, each older opening counts a little less.
  signals.opened.slice(0, MAX_OPENED).forEach((key, rank) => {
    const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)]
    const decay = Math.pow(WEIGHTS.openedDecay, rank)
    const seller = kind === 'seller' ? id : kind === 'product' ? productSeller(id) : kind === 'scene' ? sceneSeller(id) : undefined
    if (seller && LIVE_SELLERS[seller as keyof typeof LIVE_SELLERS]) { add(opened, seller, WEIGHTS.openedSeller * decay, WEIGHTS.openedSellerCap); knownSellers.add(seller) }
    if (kind === 'product' || kind === 'scene') for (const k of itemCategories(kind, id)) addCategory(k, WEIGHTS.categoryOpened * decay)
  })
  // Recent searches: the categories of the Products they match (shared out by how many matched in each), and a Seller they name.
  const label = (id: string) => { const c = liveProductDetails(id)?.category; return c ? findTaxonomy(c)?.label ?? '' : '' }
  signals.searches.slice(0, MAX_SEARCHES).forEach((query, rank) => {
    const q = tokens(query)
    if (!q.length) return
    const decay = Math.pow(WEIGHTS.searchDecay, rank)
    const hits = eligible.filter(id => { const words = tokens(`${LIVE_PRODUCTS[id].name} ${label(id)}`); return q.every(t => words.some(w => w.startsWith(t))) })
    const byCategory = new Map<string, number>()
    for (const id of hits) { const k = categoryKey(id); if (k) byCategory.set(k, (byCategory.get(k) ?? 0) + 1) }
    for (const [k, n] of byCategory) addCategory(k, WEIGHTS.categorySearch * decay * (n / hits.length))
    for (const seller of new Set(eligible.map(id => LIVE_PRODUCTS[id].seller))) {
      const words = tokens(LIVE_SELLERS[seller as keyof typeof LIVE_SELLERS].name)
      if (q.every(t => words.some(w => w.startsWith(t)))) add(sellerPoints, seller, WEIGHTS.searchSeller * decay, WEIGHTS.searchSeller)
    }
  })

  const sellerScore = (seller: string): number => {
    const record = LIVE_SELLERS[seller as keyof typeof LIVE_SELLERS]
    let points = (sellerPoints.get(seller) ?? 0) + (saved.get(seller) ?? 0) + (liked.get(seller) ?? 0) + (opened.get(seller) ?? 0)
    // Discovery area: only what the records state. An unknown Buyer area, or a Seller with no city, adds nothing.
    const geo = signals.geo
    if (geo && record) {
      const sameCity = !!record.city && record.city.trim().toLowerCase() === geo.city.trim().toLowerCase()
      const sameArea = sameCity && geo.area !== null && !!record.area && record.area.trim().toLowerCase() === geo.area.trim().toLowerCase()
      points += sameArea ? WEIGHTS.sameArea : sameCity ? WEIGHTS.sameCity : 0
      if (record.sellerDelivery && deliveryTo(record.sellerDelivery.coverage, geo) === 'yes') points += WEIGHTS.statedDelivery
    }
    return points
  }
  const categoryScore = (keys: readonly string[]): number => {
    const own = Math.min(WEIGHTS.categoryCap, keys.reduce((sum, k) => sum + (categoryPoints.get(k) ?? 0), 0))
    const major = Math.min(WEIGHTS.majorCap, Math.max(0, ...keys.map(k => categoryPoints.get(majorKey(k)) ?? 0)))
    return own + major
  }
  const round = (n: number) => Math.round(n * 1000) / 1000
  return {
    scene: id => round(sellerScore(sceneSeller(id) ?? '') + categoryScore(sceneCategories(id))),
    product: id => round(sellerScore(productSeller(id) ?? '') + categoryScore(itemCategories('product', id))),
    seller: id => round(sellerScore(id)),
    known: seller => knownSellers.has(seller),
  }
}

// ---------- ordering ----------

/** Stable ordering by points (highest first); ties keep the given (non-personalised) order, then break by id. */
export function orderByPoints<T extends string>(ids: readonly T[], points: (id: T) => number): T[] {
  const base = new Map(ids.map((id, i) => [id, i]))
  return [...ids].sort((a, b) => points(b) - points(a) || (base.get(a) ?? 0) - (base.get(b) ?? 0) || a.localeCompare(b))
}

/** Scenes by points with the same-Seller repetition cost applied greedily (still deterministic: ties keep the given order, then id). */
export function orderDiversified<T extends string>(ids: readonly T[], points: (id: T) => number, sellerOf: (id: T) => string): T[] {
  const base = new Map(ids.map((id, i) => [id, i]))
  const left = new Set(ids), placed = new Map<string, number>(), out: T[] = []
  while (left.size) {
    let best: T | undefined, bestPoints = -Infinity
    for (const id of left) {
      const net = points(id) - WEIGHTS.repeatSeller * (placed.get(sellerOf(id)) ?? 0)
      if (best === undefined || net > bestPoints || (net === bestPoints && ((base.get(id) ?? 0) < (base.get(best) ?? 0) || ((base.get(id) ?? 0) === (base.get(best) ?? 0) && id < best)))) { best = id; bestPoints = net }
    }
    left.delete(best as T); out.push(best as T); placed.set(sellerOf(best as T), (placed.get(sellerOf(best as T)) ?? 0) + 1)
  }
  return out
}

/** Fill the exploration slots (offsets 3 and 7 of every block of 10) with new-Seller items the Buyer has not engaged with; at most two per block. */
function explore<T extends string>(ranked: readonly T[], pool: readonly T[]): T[] {
  const out: T[] = [], used = new Set<T>()
  let p = 0, r = 0
  for (let pos = 0; pos < ranked.length; pos++) {
    if (EXPLORATION_OFFSETS.includes(pos % EXPLORATION_BLOCK)) {
      while (p < pool.length && used.has(pool[p])) p++
      if (p < pool.length) { out.push(pool[p]); used.add(pool[p]); p++; continue }
    }
    while (r < ranked.length && used.has(ranked[r])) r++
    if (r < ranked.length) { out.push(ranked[r]); used.add(ranked[r]); r++ }
  }
  return out
}

/**
 * For You (Scenes only). `signals` null (Guest, public visitor) = today's non-personalised order, unchanged. Otherwise the eligible For You Scenes by points,
 * with new-Seller exploration in the bounded slots.
 */
export function rankedForYou(at: Moment, signals: DiscoverySignals | null): ShoppablePostId[] {
  const base = forYouAt(at)
  if (!signals) return base
  const scorer = makeScorer(signals, at)
  const ranked = orderDiversified(base, id => scorer.scene(id), id => LIVE_POSTS[id].seller)
  const pool = base.filter(id => { const s = LIVE_POSTS[id].seller; return isNewSeller(s, at) && !scorer.known(s) })
    .sort((a, b) => fnv(`${signals.buyer}|${a}`) - fnv(`${signals.buyer}|${b}`) || a.localeCompare(b))
  return explore(ranked, pool)
}

/** Products for a Buyer: the given eligible Products by points (no exploration), `null` signals = unchanged. */
export function rankedProducts(ids: readonly ProductId[], at: Moment, signals: DiscoverySignals | null): ProductId[] {
  if (!signals) return [...ids]
  const scorer = makeScorer(signals, at)
  return orderByPoints(ids, id => scorer.product(id))
}

/** Following: the same Scenes in the same membership, ordered by points; never a Scene of a Seller the Buyer does not follow (the caller passes only followed content). */
export function orderedFollowing(ids: readonly ShoppablePostId[], at: Moment, signals: DiscoverySignals | null): ShoppablePostId[] {
  if (!signals) return [...ids]
  const scorer = makeScorer(signals, at)
  return orderDiversified(ids, id => scorer.scene(id), id => LIVE_POSTS[id].seller)
}

/** Locally Made: membership and the available-before-unavailable grouping stay; inside each group the Buyer's points order them (a nearby Seller first). */
export function orderedLocallyMade(ids: readonly ProductId[], at: Moment, signals: DiscoverySignals | null): ProductId[] {
  if (!signals) return [...ids]
  const scorer = makeScorer(signals, at)
  const out = (id: ProductId) => LIVE_PRODUCTS[id].availability === 'Out of Stock'
  const group = (flag: boolean) => orderByPoints(ids.filter(id => out(id) === flag), id => scorer.product(id))
  return [...group(false), ...group(true)]
}

/** Discounts: the channel's own order (largest percent, then larger saving) stays first; the Buyer's points only settle exact ties. */
export function orderedDiscounts(ids: readonly ProductId[], at: Moment, signals: DiscoverySignals | null): ProductId[] {
  if (!signals) return [...ids]
  const scorer = makeScorer(signals, at)
  const saving = (id: ProductId) => LIVE_PRODUCTS[id].price - currentPrice(id)
  const base = new Map(ids.map((id, i) => [id, i]))
  return [...ids].sort((a, b) => (activeDiscount(b)?.percent ?? 0) - (activeDiscount(a)?.percent ?? 0) || saving(b) - saving(a) || scorer.product(b) - scorer.product(a) || (base.get(a) ?? 0) - (base.get(b) ?? 0))
}

/**
 * Typed Search: a Buyer's points may only break ties between results that are EQUALLY relevant. Returns the key `searchProducts/searchScenes/searchSellers`
 * take as their tie-break (higher first, after relevance). `null` signals = no tie-break (the non-personalised order).
 */
export function searchTieBreak(at: Moment, signals: DiscoverySignals | null): { product: (id: string) => number; scene: (id: string) => number; seller: (id: string) => number } | null {
  if (!signals) return null
  const scorer = makeScorer(signals, at)
  return { product: scorer.product, scene: scorer.scene, seller: scorer.seller }
}

// ---------- editorial collections on the Search landing ----------

export interface CollectionPoints { id: string; count: number; points: number }

/** A collection's points for a Buyer: the average of its three best members' points (Scenes and Products on one scale). -1 for an empty collection. */
export function collectionPoints(signals: DiscoverySignals | null, at: Moment): CollectionPoints[] {
  const scorer = signals ? makeScorer(signals, at) : null
  return EDITORIAL_COLLECTIONS.map(c => {
    const m = membersOf(c, at)
    const count = m.products.length + m.scenes.length
    if (!count) return { id: c.id, count, points: -1 }
    const top = [...m.products.map(id => scorer?.product(id) ?? 0), ...m.scenes.map(id => scorer?.scene(id) ?? 0)].sort((a, b) => b - a).slice(0, 3)
    return { id: c.id, count, points: top.reduce((a, b) => a + b, 0) / top.length }
  })
}

/** The collections in the order the landing shows them: the registry order for a Guest or public visitor; for a Buyer by points, with empty ones last (ties keep the registry order). */
export function orderedCollections(signals: DiscoverySignals | null, at: Moment): CollectionPoints[] {
  const rows = collectionPoints(signals, at)
  if (!signals) return [...rows.filter(r => r.count > 0), ...rows.filter(r => r.count === 0)]
  const index = new Map(rows.map((r, i) => [r.id, i]))
  return [...rows].sort((a, b) => Number(a.count === 0) - Number(b.count === 0) || b.points - a.points || (index.get(a.id) ?? 0) - (index.get(b.id) ?? 0))
}

/** The one featured collection: a fixed one (the first non-empty in the registry) for a Guest or public visitor; for a Buyer the highest-points collection. */
export function featuredCollection(signals: DiscoverySignals | null, at: Moment): string | undefined {
  return orderedCollections(signals, at).find(r => r.count > 0)?.id
}

/** The mixed "Discover" section: Scenes and Products alternating, the Buyer's top points first. Without signals the order is the given non-personalised one. */
export function mixedDiscovery(at: Moment, signals: DiscoverySignals | null, scenes: readonly ShoppablePostId[], products: readonly ProductId[], size = 8): { kind: 'scene' | 'product'; id: string }[] {
  const scorer = signals ? makeScorer(signals, at) : null
  const s = scorer ? orderByPoints(scenes, id => scorer.scene(id)) : [...scenes]
  const p = scorer ? orderByPoints(products, id => scorer.product(id)) : [...products]
  const out: { kind: 'scene' | 'product'; id: string }[] = []
  for (let i = 0; out.length < size && (i < s.length || i < p.length); i++) {
    if (i < s.length) out.push({ kind: 'scene', id: s[i] })
    if (out.length < size && i < p.length) out.push({ kind: 'product', id: p[i] })
  }
  return out
}
