// FIX-001: the effective Product and Seller records. DEMO_DATA stays immutable; the Seller workspace publishes what a Seller
// changed (name, price, stock, media, store identity) here, and LIVE_PRODUCTS / LIVE_SELLERS return the seeded record with
// those changes applied. Public surfaces (Buyer, Storefront, Companion) and the derived visibility rules read these, so one
// edit reaches all of them. Historical Orders, Claims and Reviews keep reading the seeded records.
import type { Santim } from './money.ts'
import type { ProductId, ProductRecord, VariantGroup } from './records/products.ts'
import type { ShoppablePostId, ShoppablePostRecord } from './records/posts.ts'
import type { SellerId, SellerRecord } from './records/sellers.ts'
import { BASE_EXTRAS, PRODUCTS, PRODUCT_IDS, SELLERS, SHOPPABLE_POSTS, SHOPPABLE_POST_IDS } from './base.ts' // the ACTIVE dataset's base records
import type { Availability } from './types.ts'
import { MARKET } from './records/market.ts'
import { isLocallyMade, originFromLocallyMade, type Origin } from '../countries/origin.ts'
import { productPhotoUrls, scenePhotoRevision, scenePhotoUrl, sellerCoverUrl, sellerLogoUrl, thumbOf } from '../marketplace/assets.ts'

export interface ProductOverlay {
  published: boolean; name: string; description: string
  /** Regular price in santim; null while no valid price is set (the seeded price then stays, never 0). */
  price: Santim | null
  stock: number; availability: Availability
  /** ORIGIN-01: the Seller's manufacturing country (ISO 3166-1 alpha-2), null = unknown origin. Locally made is derived from it. */
  manufacturingCountryCode: string | null
  variants?: readonly VariantGroup[]; attributes?: readonly string[]; photos: readonly string[]
  /** COMP-FIX-01: the exact Variant rows once the Seller changed a seeded Product that has them (stock per row); absent = the dataset rows. */
  rows?: AuthoredProductLive['rows']
}
/** `logo` / `cover` (ASSET-IMPORT-03): absent = the supplied photograph, null = the Seller removed it, a string = the Seller's own picture. */
/** SELLER-INFO-01: `businessType` the public business type; `publicOwner` the owner's display name, set only while the Seller chose to show it (absent = not shown). */
export interface SellerOverlay { name?: string; handle?: string; bio?: string; area?: string; collectionPlace?: string; logo?: string | null; cover?: string | null; businessType?: 'COMPANY' | 'INDIVIDUAL'; publicOwner?: string }

/**
 * FIX-004: Products and Scenes a Seller authored are first-class records here, exactly like the seeded ones, so every Buyer surface
 * (feed, Scene explorer, Product page, Search, Collections, Cart, chat) reads one shape. Ids are cast to the seeded id types at this
 * boundary only (shortcut: the ProductId/ShoppablePostId unions stay seeded-only in the type system; upgrade when the marketplace
 * dataset replaces the seeds).
 */
export interface AuthoredProductLive {
  record: ProductRecord; photos: readonly string[]; category: string | null
  /** Exact Variants the Seller listed (price and stock each); null when the Product has no options. Combinations not listed here are NOT offered. */
  rows: readonly { values: Record<string, string>; label: string; price: number | null; stock: number }[] | null
  details: readonly { label: string; value: string }[]
}
export interface AuthoredSceneLive { record: ShoppablePostRecord; image: string | null; alt: string; spots: readonly { product: string; x: number; y: number; n: number; review?: boolean }[]; revision: number }
/** `sceneTags`: FR-001, the Seller's edited tag list (Product ids, in composition order) on a SEEDED Scene; it replaces the seeded `tags` everywhere the Scene is read. */
/**
 * ASSET-IMPORT-03: `scenePhotos` is a Seller's own photo on a SEEDED Scene (replacing the supplied one, with its revision); `scenePins` the pins Buyers
 * may see on a seeded Scene: placed on the current photo revision only (needs-review and unpositioned tags are listed, never drawn), x / y in 0..1.
 */
export interface AuthoredLive {
  products: Readonly<Record<string, AuthoredProductLive>>; scenes: Readonly<Record<string, AuthoredSceneLive>>; sceneTags?: Readonly<Record<string, readonly string[]>>
  scenePhotos?: Readonly<Record<string, { image: string; alt: string; rev: string }>>; scenePins?: Readonly<Record<string, readonly { product: string; n: number; x: number; y: number }[]>>
}
const NONE: AuthoredLive = { products: {}, scenes: {} }
let authored: AuthoredLive = NONE
/** Live id lists: seeded ids, then authored ones. Mutated in place so existing readers of the exported arrays always see current ids. */
export const LIVE_PRODUCT_IDS: ProductId[] = [...PRODUCT_IDS]
export const LIVE_POST_IDS: ShoppablePostId[] = [...SHOPPABLE_POST_IDS]
/** Authored Scene ids only, newest edit first: they lead For You. */
export const authoredPostIds = (): ShoppablePostId[] => Object.keys(authored.scenes).sort((a, b) => authored.scenes[b].revision - authored.scenes[a].revision) as ShoppablePostId[]
// The marketplace dataset's seeded Products carry a taxonomy id and exact Variant rows too (BASE_EXTRAS); legacy has none.
const detailsCache = new Map<string, AuthoredProductLive>()
export const liveProductDetails = (id: string): AuthoredProductLive | undefined => {
  if (authored.products[id]) return authored.products[id]
  const base = BASE_EXTRAS[id], rows = products[id]?.rows
  if (!base || !rows) return base
  let merged = detailsCache.get(id)
  if (!merged) { merged = { ...base, rows }; detailsCache.set(id, merged) }
  return merged
}
export const liveSceneMedia = (id: string) => authored.scenes[id]

let products: Readonly<Record<string, ProductOverlay>> = {}
let sellers: Readonly<Record<string, SellerOverlay>> = {}
const productCache = new Map<string, ProductRecord>()
const sellerCache = new Map<string, SellerRecord>()

/** Called by the workspace provider whenever its state changes. */
export function setLiveOverlay(p: Readonly<Record<string, ProductOverlay>>, s: Readonly<Record<string, SellerOverlay>>, a: AuthoredLive = NONE) {
  if (p === products && s === sellers && a === authored) return
  products = p; sellers = s; authored = a; productCache.clear(); sellerCache.clear(); postCache.clear(); detailsCache.clear()
  LIVE_PRODUCT_IDS.length = 0; LIVE_PRODUCT_IDS.push(...PRODUCT_IDS, ...(Object.keys(a.products) as ProductId[]))
  LIVE_POST_IDS.length = 0; LIVE_POST_IDS.push(...SHOPPABLE_POST_IDS, ...(Object.keys(a.scenes) as ShoppablePostId[]))
}

function liveProduct(id: ProductId): ProductRecord {
  const own = authored.products[id]
  if (own) return own.record
  const seed = PRODUCTS[id]
  const o = products[id]
  if (!o) return seed
  let rec = productCache.get(id)
  if (!rec) {
    const price = o.price ?? seed.price
    // The seeded discount keeps its percentage when the Seller changes the regular price.
    const discount = seed.discount && { ...seed.discount, price: Math.round(price * (100 - seed.discount.percent) / 100) as Santim }
    rec = {
      ...seed, name: o.name || seed.name, description: o.description || seed.description, price, stock: o.stock, availability: o.availability,
      manufacturingCountryCode: o.manufacturingCountryCode, locallyMade: isLocallyMade(o.manufacturingCountryCode, MARKET), discount, variants: o.variants ?? seed.variants, attributes: o.attributes ?? seed.attributes,
    }
    productCache.set(id, rec)
  }
  return rec
}

function liveSeller(id: SellerId): SellerRecord {
  const seed = SELLERS[id]
  const o = sellers[id]
  if (!o) return seed
  let rec = sellerCache.get(id)
  if (!rec) {
    rec = {
      ...seed, name: o.name || seed.name, handle: o.handle || seed.handle, bio: o.bio || seed.bio, area: o.area || seed.area,
      buyerCollection: seed.buyerCollection && o.collectionPlace ? { ...seed.buyerCollection, place: o.collectionPlace } : seed.buyerCollection,
      businessType: o.businessType ?? seed.businessType, publicOwner: o.publicOwner,
    }
    sellerCache.set(id, rec)
  }
  return rec
}

const proxy = <K extends string, V extends object>(seed: Readonly<Record<K, V>>, resolve: (id: K) => V, extra?: (id: string) => boolean) =>
  new Proxy(seed, {
    get: (target, key) => (typeof key === 'string' && (key in target || extra?.(key)) ? resolve(key as K) : Reflect.get(target, key)),
    has: (target, key) => key in target || (typeof key === 'string' && !!extra?.(key)),
  }) as Readonly<Record<K, V>>

export const LIVE_PRODUCTS = proxy<ProductId, ProductRecord>(PRODUCTS, liveProduct, id => id in authored.products)
const postCache = new Map<string, ShoppablePostRecord>()
function livePost(id: ShoppablePostId): ShoppablePostRecord {
  const own = authored.scenes[id]
  if (own) return own.record
  const edited = authored.sceneTags?.[id]
  if (!edited) return SHOPPABLE_POSTS[id]
  let rec = postCache.get(id)
  if (!rec) { rec = { ...SHOPPABLE_POSTS[id], tags: edited as ProductId[] }; postCache.set(id, rec) }
  return rec
}
export const LIVE_POSTS = proxy<ShoppablePostId, ShoppablePostRecord>(SHOPPABLE_POSTS, livePost, id => id in authored.scenes)
export const LIVE_SELLERS = proxy<SellerId, SellerRecord>(SELLERS, liveSeller)
// ASSET-IMPORT-02: a Seller's own photos win; otherwise the founder-supplied photographs in the asset manifest (marketplace dataset only). Those files may
// be absent (clean checkout), so every reader falls back to its placeholder when a picture fails to load.
/** The Product's first photo (the 480 px derivative for a manifest photo): the Seller's own, else the supplied cover. */
export const livePhoto = (id: ProductId) => authored.products[id]?.photos[0] ?? thumbOf(products[id]?.photos[0]) ?? productPhotoUrls(id, 'thumb')[0]
/** Every photo of a Product in order: the Seller's own (authored or seeded), else the supplied gallery (cover, detail, ...). */
export const livePhotos = (id: ProductId): readonly string[] => authored.products[id]?.photos ?? (products[id]?.photos.length ? products[id].photos : productPhotoUrls(id))
/** The Scene's photo: an authored Scene's own, else the Seller's replacement on a dataset Scene, else the supplied photograph. */
export const liveScenePhoto = (id: ShoppablePostId) => authored.scenes[id]?.image ?? authored.scenePhotos?.[id]?.image ?? scenePhotoUrl(id)
/** The revision of a dataset Scene's current photo (what its pins bind to); null without a photo. */
export const liveSceneRevision = (id: string): string | null => authored.scenePhotos?.[id]?.rev ?? scenePhotoRevision(id)
/** A dataset Scene's pins Buyers may see (current revision only; empty until the Seller places them: the source data has no coordinates). */
export const liveScenePins = (id: string) => authored.scenePins?.[id] ?? []
const own = (o: string | null | undefined, supplied: string | undefined) => (o === null ? undefined : o ?? supplied)
/** The Seller's logo / cover: its own, else the supplied photograph (absent on a clean checkout, so callers keep their initials fallback). */
export const liveSellerLogo = (id: string) => own(sellers[id]?.logo, sellerLogoUrl(id))
export const liveSellerCover = (id: string) => own(sellers[id]?.cover, sellerCoverUrl(id))
/** The exact price (santim) of the chosen options, from the Variants the Seller listed; null when the Product keeps no such row. */
export function liveVariantRow(id: string, options: readonly string[]) {
  const own = liveProductDetails(id)
  if (!own?.rows) return null
  // Exact match: the chosen value of each option group, by that group's name and position (never by value alone: two options may share a value).
  const groups = own.record.variants
  if (groups.length !== options.length) return null
  return own.rows.find(r => groups.every((g, i) => r.values[g.name ?? ''] === options[i])) ?? null
}
/** Seeded Products the Seller returned to draft: Buyers cannot see them. */
export const isUnpublishedSeeded = (id: ProductId) => products[id]?.published === false || PRODUCTS[id]?.publication === 'Draft'
/** ORIGIN-01: a Product record's manufacturing country; a legacy record without one is migrated from its yes/no flag (yes = the Market's country, no = unknown). */
export const productOrigin = (rec: Pick<ProductRecord, 'locallyMade' | 'manufacturingCountryCode'>): Origin =>
  rec.manufacturingCountryCode !== undefined ? rec.manufacturingCountryCode : originFromLocallyMade(rec.locallyMade, MARKET)
/** Locally made, derived: the manufacturing country equals the active Market's country. Unknown origin is never local. */
export const isLocalProduct = (rec: Pick<ProductRecord, 'locallyMade' | 'manufacturingCountryCode'>) => isLocallyMade(productOrigin(rec), MARKET)
/** The effective manufacturing country of a Product (the Seller's edit, else the dataset's). */
export const liveOrigin = (id: ProductId): Origin => productOrigin(LIVE_PRODUCTS[id])
