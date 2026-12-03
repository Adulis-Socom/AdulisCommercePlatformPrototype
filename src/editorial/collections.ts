// DISCOVERY-001 (FR-020): the shared editorial collection registry. Twenty Adulis-curated collections (ADCOL-01..ADCOL-20), separate from a Buyer's private
// Saved Collections (src/buyer-collections.ts): nobody owns, saves into or edits one. Each has a declarative RULE; membership is never a stored list but the
// result of that rule over the ACTIVE dataset's effective records at a story moment, so a Seller's edit (price, stock, publication, a new Scene) reaches a
// collection at once, and a Draft, Suspended or Archived Seller/Product/Scene, a restricted or Private Scene and a non-public Seller can never be a member.
//
// Where the founder named something that only exact marketplace references can express (a Scene such as "Monday capsule"), the rule lists those exact
// Scene ids and they are STILL filtered by eligibility. Nothing here claims popularity, sales, ranking or a comparison: a collection says what it
// contains and how it was chosen (`rule`), in plain words. Plain TypeScript, safe in Node (explicit .ts imports; no enums or parameter properties).
import {
  activeDiscount, buyerVisiblePostsAt, buyerVisibleProductsAt, currentPrice, etb, FOR_YOU_ORDER, hasAvailableProductAt, minutesBetween, onAdulisSince,
} from '../demo-data/index.ts'
import type { Moment, ProductId, SellerId, ShoppablePostId, Santim } from '../demo-data/index.ts'
import { LIVE_POSTS, LIVE_PRODUCTS, authoredPostIds, isLocalProduct, liveProductDetails } from '../demo-data/live.ts'
import { collectionCoverUrl } from '../marketplace/assets.ts'

/** A Seller counts as new for Fresh Finds and for bounded new-Seller exploration while it joined Adulis this many days ago or fewer (the Seller's own joined date). */
export const NEW_SELLER_DAYS = 60

export interface ProductRule {
  /** Taxonomy ids (src/demo-data/taxonomy.ts): the Product's category id equals one of them or is below it. */
  paths?: readonly string[]
  /** Whole words (case-insensitive) in the Product name. */
  nameWords?: readonly string[]
  /** Current price (the active discounted price when there is one) strictly below this, in santim. */
  maxPrice?: Santim
  /** The Product has an active discount (a real field; none is ever invented). */
  discounted?: boolean
  /** Locally made: the Seller's stated manufacturing country is the Market's country (ORIGIN-01). */
  locallyMade?: boolean
  /** Listed by a Seller that joined Adulis NEW_SELLER_DAYS ago or fewer, or created during the demo. */
  newlyListed?: boolean
  /** Only Products that are not out of stock (otherwise out-of-stock members stay, labelled and last). */
  inStockOnly?: boolean
  /** Also the eligible Products tagged in this collection's Scenes. */
  fromScenes?: boolean
}
export interface SceneRule {
  /** Exact marketplace Scene references (still filtered by eligibility). */
  ids?: readonly string[]
  /** Scenes that tag at least one member Product. */
  taggingMembers?: boolean
  /** The first eligible Scene of every Seller (Scenes Sellers published during the demo lead). */
  onePerSeller?: boolean
  /** Scenes with at least this many currently available tagged Products. */
  minAvailableTags?: number
}
export interface EditorialCollection {
  id: string
  title: string
  /** One plain sentence on the tile: what it contains, never a popularity or ranking claim. */
  blurb: string
  /** How membership is decided, in plain words (shown on the collection page). */
  rule: string
  /** The record fields the rule reads (documented in EDITORIAL_COLLECTIONS.md). */
  fields: readonly string[]
  products?: ProductRule
  scenes?: SceneRule
  /** The default order inside the collection (after available-before-unavailable). */
  order?: 'catalogue' | 'price-asc'
}

const ADCOL = (id: number) => `ADCOL-${String(id).padStart(2, '0')}`
const S = (seller: number, scene: number) => `DS-${String(seller).padStart(2, '0')}-S${String(scene).padStart(2, '0')}`

export const EDITORIAL_COLLECTIONS: readonly EditorialCollection[] = [
  { id: ADCOL(1), title: 'Hot Takes of the Week', blurb: 'One Scene from every Seller on Adulis.', rule: 'The first eligible Scene of each Seller on Adulis, taken one Seller at a time; Scenes a Seller published recently on Adulis come first. This is a fixed rule, not a popularity ranking.', fields: ['Scene publication, visibility, restriction', 'Scene Seller', 'Seller lifecycle', 'Scene created (authored Scenes)'], scenes: { onePerSeller: true } },
  { id: ADCOL(2), title: 'The Shorts Edit', blurb: 'Shorts on Adulis, and the Scenes that show them.', rule: 'Products whose name contains the word "shorts", and the Scenes that tag them.', fields: ['Product name', 'Scene tags'], products: { nameWords: ['shorts'] }, scenes: { taggingMembers: true } },
  { id: ADCOL(3), title: 'Holiday Discounts', blurb: 'Products with an active discount right now.', rule: 'Products with an active Seller discount at this moment, with the discounted price shown. A Product with no active discount is never in it; when none has one this collection is empty.', fields: ['Product discount (status, price, percent)', 'Product availability'], products: { discounted: true } },
  { id: ADCOL(4), title: 'Scenes Worth a Second Look', blurb: 'Scenes that tag three or more available Products.', rule: 'Eligible Scenes that currently tag three or more Products that are not out of stock. It describes the Scene, not how many people liked it.', fields: ['Scene tags', 'Product availability'], scenes: { minAvailableTags: 3 } },
  { id: ADCOL(5), title: 'The Workday Edit', blurb: 'Outfits for the office, the commute and after work.', rule: 'Hand-picked marketplace Scenes (Monday capsule, Coffee after work, Navy city edit, Smart casual Friday, Boardroom to dinner, Office commute, Muted workwear) and the Products they tag.', fields: ['Scene ids (exact references)', 'Scene tags'], products: { fromScenes: true }, scenes: { ids: [S(1, 1), S(1, 2), S(1, 6), S(2, 1), S(2, 2), S(5, 1), S(23, 1)] } },
  { id: ADCOL(6), title: 'Made Close to Home', blurb: 'Products made in the Market\'s country, as their Sellers state it.', rule: 'Products that are locally made: their Seller states the Market\'s country as the country of manufacture (an unknown origin never counts), and the Scenes that tag them. Where a Buyer\'s area is known, Products from Sellers in the Buyer\'s own area and city come first; an unknown area changes nothing.', fields: ['Product manufacturing country (= the Market\'s country)', 'Seller city and area', 'Buyer area (only when signed in)'], products: { locallyMade: true }, scenes: { taggingMembers: true } },
  { id: ADCOL(7), title: 'Under ETB 1,000', blurb: 'Available Products priced below ETB 1,000.', rule: 'Published Products that are not out of stock and whose current price (the discounted price when there is one) is below ETB 1,000, cheapest first.', fields: ['Product current price', 'Product discount', 'Product availability'], products: { maxPrice: etb('1,000.00'), inStockOnly: true }, order: 'price-asc' },
  { id: ADCOL(8), title: 'Fresh Finds', blurb: 'Products from Sellers who joined Adulis recently.', rule: `Products from Sellers that joined Adulis ${NEW_SELLER_DAYS} days ago or fewer (the Seller's joined date), and Products Sellers created during the demo. Products carry no date of their own in the marketplace data, so this uses the Seller's.`, fields: ['Seller joined date (tenure)', 'Product created (authored Products)'], products: { newlyListed: true } },
  { id: ADCOL(9), title: 'Everyday Beauty', blurb: 'Makeup and skincare.', rule: 'Products in the Makeup and Skincare categories, and the Scenes that tag them.', fields: ['Product taxonomy category'], products: { paths: ['cosmetics/makeup', 'cosmetics/skincare'] }, scenes: { taggingMembers: true } },
  { id: ADCOL(10), title: 'The Daily Routine', blurb: 'Skincare, body care and personal care.', rule: 'Products in the Skincare, Bath & Body and Personal Care categories, and the Scenes that tag them.', fields: ['Product taxonomy category'], products: { paths: ['cosmetics/skincare', 'cosmetics/bath-and-body', 'cosmetics/personal-care'] }, scenes: { taggingMembers: true } },
  { id: ADCOL(11), title: 'Curl Day', blurb: 'Hair care and hair accessories.', rule: 'Products in the Hair and Haircare categories, and the Scenes that tag them.', fields: ['Product taxonomy category'], products: { paths: ['cosmetics/hair', 'cosmetics/haircare'] }, scenes: { taggingMembers: true } },
  { id: ADCOL(12), title: 'A Scent for Every Mood', blurb: 'Fragrance.', rule: 'Products in the Fragrance category, and the Scenes that tag them.', fields: ['Product taxonomy category'], products: { paths: ['cosmetics/fragrance'] }, scenes: { taggingMembers: true } },
  { id: ADCOL(13), title: 'Move Your Way', blurb: 'Activewear, sports shoes and gym bags.', rule: 'Products in Activewear, Sports & Athletic Shoes and Sports & Gym Bags, and the Scenes that tag them.', fields: ['Product taxonomy category'], products: { paths: ['fashion/womens-clothing/activewear', 'fashion/mens-clothing/activewear', 'fashion/shoes/sports-and-athletic-shoes', 'fashion/bags/sports-and-gym-bags'] }, scenes: { taggingMembers: true } },
  { id: ADCOL(14), title: 'Pocket Essentials', blurb: 'Small things you carry every day.', rule: 'Products in Wallets, Purses & Card Holders, Phone Accessories, Chargers & Power and Accessories, and the Scenes that tag them.', fields: ['Product taxonomy category'], products: { paths: ['fashion/bags/wallets-purses-and-card-holders', 'electronics/phone-accessories', 'electronics/chargers-and-power', 'fashion/accessories'] }, scenes: { taggingMembers: true } },
  { id: ADCOL(15), title: 'Desk Setup Refresh', blurb: 'Computers, tablets and desk accessories.', rule: 'Products in Computers, Tablets and Computer Accessories, the Scenes that tag them, and the Scenes Desk charging, Home office and Study station.', fields: ['Product taxonomy category', 'Scene ids (exact references)'], products: { paths: ['electronics/computers', 'electronics/tablets', 'electronics/computer-accessories'] }, scenes: { taggingMembers: true, ids: [S(17, 2), S(18, 1), S(18, 2)] } },
  { id: ADCOL(16), title: 'After-Dark Elegance', blurb: 'Evening and occasion looks.', rule: 'Hand-picked marketplace Scenes (Evening in black, Occasion after dark, Pearl occasion, Wedding detail, Formal essentials) and the Products they tag.', fields: ['Scene ids (exact references)', 'Scene tags'], products: { fromScenes: true }, scenes: { ids: [S(1, 3), S(9, 1), S(6, 2), S(6, 4), S(4, 2)] } },
  { id: ADCOL(17), title: 'Little Adventures', blurb: 'Clothes, shoes and school gear for children.', rule: 'Products in Kids\' Clothing, Kids\' Shoes, Baby & Toddler Shoes and School Bags, and the Scenes that tag them.', fields: ['Product taxonomy category'], products: { paths: ['fashion/kids-clothing', 'fashion/shoes/kids-shoes', 'fashion/shoes/baby-and-toddler-shoes', 'fashion/bags/school-bags'] }, scenes: { taggingMembers: true } },
  { id: ADCOL(18), title: 'The Everyday Carry', blurb: 'Bags for work, school and every day.', rule: 'Products in Women\'s Bags, Men\'s Bags, Backpacks, Business & Laptop Bags and Outdoor & Utility Bags, and the Scenes that tag them.', fields: ['Product taxonomy category'], products: { paths: ['fashion/bags/womens-bags', 'fashion/bags/mens-bags', 'fashion/bags/backpacks', 'fashion/bags/business-and-laptop-bags', 'fashion/bags/outdoor-and-utility-bags'] }, scenes: { taggingMembers: true } },
  { id: ADCOL(19), title: 'Sound on the Go', blurb: 'Headphones, earbuds and speakers.', rule: 'Products in the Audio category, and the Scenes that tag them.', fields: ['Product taxonomy category'], products: { paths: ['electronics/audio'] }, scenes: { taggingMembers: true } },
  { id: ADCOL(20), title: 'Weekend at Home', blurb: 'Loungewear, body care and home entertainment.', rule: 'Products in Loungewear & Sleepwear, Bath & Body and TVs & Entertainment, the Scenes that tag them, and the Scenes Shower shelf and Movie night.', fields: ['Product taxonomy category', 'Scene ids (exact references)'], products: { paths: ['fashion/womens-clothing/loungewear-and-sleepwear', 'cosmetics/bath-and-body', 'electronics/tvs-and-entertainment'] }, scenes: { taggingMembers: true, ids: [S(16, 1), S(20, 2)] } },
]

export const COLLECTION_BY_ID: Readonly<Record<string, EditorialCollection>> = Object.fromEntries(EDITORIAL_COLLECTIONS.map(c => [c.id, c]))
export const isCollectionId = (id: string) => id in COLLECTION_BY_ID

// ---------- membership ----------

export interface CollectionMembers { products: ProductId[]; scenes: ShoppablePostId[] }

const categoryOf = (id: string): string | null => liveProductDetails(id)?.category ?? null
const underPath = (category: string | null, path: string) => category !== null && (category === path || category.startsWith(`${path}/`))
const nameHas = (name: string, words: readonly string[]) => {
  const have = name.toLowerCase().split(/[^\p{L}\p{N}]+/u)
  return words.some(w => have.includes(w.toLowerCase()))
}
export const isOutOfStock = (id: string) => LIVE_PRODUCTS[id as ProductId].availability === 'Out of Stock'

/** Whole days since the Seller joined Adulis, at `at`. */
export function sellerTenureDays(seller: SellerId, at: Moment): number {
  return Math.floor(minutesBetween(onAdulisSince(seller), at.at) / 1440)
}
export const isNewSeller = (seller: SellerId, at: Moment) => sellerTenureDays(seller, at) <= NEW_SELLER_DAYS

function matchesProduct(rule: ProductRule, id: ProductId, at: Moment): boolean {
  const p = LIVE_PRODUCTS[id]
  // Every stated criterion must hold: a Product is a member only when ALL of them are true. A rule with no criterion matches nothing.
  const checks: boolean[] = []
  if (rule.paths) checks.push(rule.paths.some(path => underPath(categoryOf(id), path)))
  if (rule.nameWords) checks.push(nameHas(p.name, rule.nameWords))
  if (rule.maxPrice !== undefined) checks.push(currentPrice(id) < rule.maxPrice)
  if (rule.discounted) checks.push(activeDiscount(id) !== undefined)
  if (rule.locallyMade) checks.push(isLocalProduct(p))
  if (rule.newlyListed) checks.push(p.created !== undefined || isNewSeller(p.seller, at))
  if (rule.inStockOnly) checks.push(p.availability !== 'Out of Stock')
  return checks.length > 0 && checks.every(Boolean)
}

/** Scene order: Scenes Sellers authored first (newest edit first), then the dataset's round-robin order; ids not in either keep id order at the end. */
export function sceneOrderIndex(): Map<string, number> {
  const order = [...authoredPostIds(), ...FOR_YOU_ORDER]
  return new Map(order.map((id, i) => [id, i]))
}
const byScene = (ids: Iterable<string>): ShoppablePostId[] => {
  const index = sceneOrderIndex()
  return [...ids].sort((a, b) => (index.get(a) ?? 1e9) - (index.get(b) ?? 1e9) || a.localeCompare(b)) as ShoppablePostId[]
}

/** The rule applied to the Products and Scenes Buyers can see at `at` (public Sellers only; publication, restriction, Private and stock all resolved). */
export function membersOf(collection: EditorialCollection, at: Moment): CollectionMembers {
  const eligibleProducts = buyerVisibleProductsAt(at)
  const eligibleScenes = new Set<string>(buyerVisiblePostsAt(at))
  const rule = collection.scenes ?? {}
  // 1. Scenes that do not depend on the Products.
  const base = new Set<string>()
  for (const id of rule.ids ?? []) if (eligibleScenes.has(id)) base.add(id)
  if (rule.minAvailableTags !== undefined) {
    for (const id of eligibleScenes) if (LIVE_POSTS[id as ShoppablePostId].tags.filter(t => hasAvailableProductAt([t], at)).length >= rule.minAvailableTags) base.add(id)
  }
  if (rule.onePerSeller) {
    const seen = new Set<string>()
    for (const id of byScene(eligibleScenes)) { const seller = LIVE_POSTS[id as ShoppablePostId].seller; if (!seen.has(seller)) { seen.add(seller); base.add(id) } }
  }
  // 2. Products: the rule, plus the Products the base Scenes tag.
  const products = new Set<ProductId>()
  if (collection.products) for (const id of eligibleProducts) if (matchesProduct(collection.products, id, at)) products.add(id)
  if (collection.products?.fromScenes) {
    const visible = new Set<string>(eligibleProducts)
    for (const scene of base) for (const tag of LIVE_POSTS[scene as ShoppablePostId].tags) if (visible.has(tag)) products.add(tag)
  }
  // 3. Scenes that tag a member Product.
  const scenes = new Set<string>(base)
  if (rule.taggingMembers) for (const id of eligibleScenes) if (LIVE_POSTS[id as ShoppablePostId].tags.some(t => products.has(t))) scenes.add(id)
  // Order: available Products first, then the collection's own order (catalogue = buyer-visible order, or price ascending).
  const catalogue = new Map(eligibleProducts.map((id, i) => [id, i]))
  const list = [...products].sort((a, b) => Number(isOutOfStock(a)) - Number(isOutOfStock(b))
    || (collection.order === 'price-asc' ? currentPrice(a) - currentPrice(b) : 0) || (catalogue.get(a) ?? 0) - (catalogue.get(b) ?? 0) || a.localeCompare(b))
  return { products: list, scenes: byScene(scenes) }
}
export const collectionMembers = (id: string, at: Moment): CollectionMembers => (COLLECTION_BY_ID[id] ? membersOf(COLLECTION_BY_ID[id], at) : { products: [], scenes: [] })

// ---------- category browsing ----------

/** Top-level taxonomy categories (Fashion, Cosmetics, Electronics) that have eligible Products right now, with how many. Uses the eligible Products only. */
export function categoryCounts(at: Moment): { id: string; products: number }[] {
  const counts = new Map<string, number>()
  for (const id of buyerVisibleProductsAt(at)) { const major = categoryOf(id)?.split('/')[0]; if (major) counts.set(major, (counts.get(major) ?? 0) + 1) }
  return [...counts].map(([id, products]) => ({ id, products })).sort((a, b) => b.products - a.products || a.id.localeCompare(b.id))
}
/** The eligible Products of a top-level category and the eligible Scenes that tag any of them. */
export function categoryMembers(major: string, at: Moment): CollectionMembers {
  const eligible = buyerVisibleProductsAt(at)
  const products = eligible.filter(id => categoryOf(id)?.split('/')[0] === major)
    .sort((a, b) => Number(isOutOfStock(a)) - Number(isOutOfStock(b)))
  const set = new Set<string>(products)
  return { products, scenes: byScene(buyerVisiblePostsAt(at).filter(id => LIVE_POSTS[id].tags.some(t => set.has(t)))) }
}

// ---------- covers ----------

/**
 * ASSET-IMPORT-02: the founder's supplied cover per collection, from the asset manifest (`ADCOL-##-COVER`, src/marketplace/assets.ts); null = none supplied
 * (or the legacy dataset). The file itself is private and may be absent: the tile falls back to its labelled "Cover pending" placeholder when it fails to load.
 */
export const EDITORIAL_COVER_STATUS = 'pending founder supply' as const
export const coverUrl = (id: string, size: 'full' | 'thumb' = 'full'): string | null => collectionCoverUrl(id, size) ?? null
export const EDITORIAL_COVER_FILES: Readonly<Record<string, string | null>> = Object.fromEntries(EDITORIAL_COLLECTIONS.map(c => [c.id, coverUrl(c.id)]))
