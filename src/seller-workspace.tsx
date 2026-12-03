import type { Generated } from './notifications/buyer'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { confirmWrite, keepValidSections, quarantine, readStored, registerSnapshot, reportRecovery, writeStored } from './persistence'
import { migrateTags, photoRevision, tagNumber, tagsFromProducts, visiblePins, type PinTag, type Tag, type TagState } from './scene-tags'
import { scenePhotoRevision } from './marketplace/assets'
import { DEFAULT_SNAPSHOT, MARKET, PRODUCTS, SELLERS, SHOPPABLE_POSTS, SURFACE_DEFAULTS, buyerVisibleSellers, sellerProductsAt, type Moment, type ProductId, type Santim, type SellerId } from './demo-data'
import { BASE_EXTRAS } from './demo-data/base'
import { setLiveOverlay, type AuthoredLive, type AuthoredProductLive, type AuthoredSceneLive, type ProductOverlay, type SellerOverlay } from './demo-data/live'
import { findTaxonomy } from './demo-data/taxonomy'
import { DATASET, datasetKey, isLegacy } from './marketplace/registry'
import { INDEX, OPERATIONS } from './marketplace/import'
import { isCountryCode, isLocallyMade, originFromLocallyMade, type Origin } from './countries/origin'
import { LOW_STOCK_AT } from './marketplace/alerts'
import { minutesLeft, storyMinutes } from './story-duration'
import type { Knowledge } from './sections/console/chatbot-engine'
import type { BotConfig } from './chatbot/config'
import type { ChatMsg, Conversation } from './chatbot/chat'
import type { Pending } from './chatbot/types'
import type { BotFeedback } from './chatbot/feedback'
import type { BuyerCollection } from './buyer-collections'

/**
 * Seller workspace (SC-001..SC-006): what a Seller authors in the Seller Console during a session (store setup, Products,
 * Scenes, Stories), shared by every surface that needs it. Prototype persistence only: sessionStorage, images kept as small
 * thumbnails, nothing uploaded. Seeded DEMO_DATA records are never mutated: editing one stores an override under its id.
 */
export type Fulfilment = 'Buyer Collection' | 'Seller Delivery' | 'Courier Delivery'
/** `values` is the exact Variant identity: one value per option, in option order (absent only on Variants saved before it existed, which fall back to the label). */
export interface WsVariant { key: string; label: string; price: string; stock: string; values?: string[] }
/** The most Variants one Product may list. Combinations are never silently dropped: the Seller must reduce options or values first. */
export const MAX_VARIANTS = 60
/** A Variant's values in option order. */
export const variantValues = (v: WsVariant): string[] => v.values ?? v.label.split(' / ')
export interface WsProduct {
  id: string; seller: SellerId; seeded?: boolean; status: 'draft' | 'published'
  name: string; description: string; category: string | null
  attributes: Record<string, string>; customAttributes: { name: string; value: string }[]
  options: { name: string; values: string[] }[]; variants: WsVariant[]
  price: string; stock: string; photos: string[]; fulfilment: Fulfilment[]; updated: number
  /** ORIGIN-01: ISO 3166-1 alpha-2 manufacturing country, null = the Seller chose Unknown origin, '' = not chosen yet (a new Product cannot be
   *  published until it is). Absent on Products saved before ORIGIN-01: read through `wsOrigin`, which migrates `locallyMade`. */
  manufacturingCountryCode?: string | null
  /** Before ORIGIN-01 only (read for migration, never written). */
  locallyMade?: boolean
}
/** The Product's manufacturing country: the stored code, else the earlier flag migrated (yes = the Market's country, no = unknown); '' = not chosen. */
export const wsOrigin = (p: Pick<WsProduct, 'manufacturingCountryCode' | 'locallyMade'>): Origin | '' =>
  p.manufacturingCountryCode !== undefined ? p.manufacturingCountryCode : originFromLocallyMade(p.locallyMade, MARKET)
/** FR-001: `id` is the tag's immutable identity (never reused); the number shown is its place in the composition (src/scene-tags.ts). */
/** `review`: the Seller replaced the photo after placing this hotspot, so it is not shown to Buyers until moved or confirmed (ASSET-IMPORT-03). */
export interface WsHotspot extends Tag { x: number; y: number; review?: boolean }
export interface WsScene {
  id: string; seller: SellerId; status: 'draft' | 'published' | 'archived'; caption: string; image: string | null; alt: string; tags: WsHotspot[]; updated: number
  /** Next tag id number to hand out (only grows). */
  nextTag?: number
  /** Set by Operator moderation (simulated). Only the Operator lifts it; stock changes never do. */
  restricted?: { reason: string } | null
}
/** The number shown on a hotspot: its place in the Scene's composition, so deleting a tag compacts the rest and stock never moves one. */
export const hotspotNumber = (_scene: Pick<WsScene, 'tags'>, index: number) => tagNumber(index)
/** A Scene saved before tag ids existed (tags carried a number `n`, the counter was `nextN`) gets ids on load; an already migrated one is returned as is. */
function migrateScene(scene: WsScene & { nextN?: number }): WsScene {
  if (scene.nextTag !== undefined && scene.tags.every(t => typeof t.id === 'string')) return scene
  const { nextN, ...rest } = scene
  const migrated = migrateTags<WsHotspot>(scene.tags as never, scene.nextTag ?? nextN)
  return { ...rest, tags: migrated.tags, nextTag: migrated.next }
}
/** The tag composition of a seeded (dataset) Scene: the Seller's edits once made, else the dataset's tagged Products as unpositioned tags T1..Tn. */
export const seededSceneTags = (state: Pick<WorkspaceState, 'sceneTags'>, sceneId: string): TagState<PinTag> => state.sceneTags?.[sceneId] ?? tagsFromProducts(SHOPPABLE_POSTS[sceneId as keyof typeof SHOPPABLE_POSTS]?.tags ?? [])
/** ASSET-IMPORT-03: the revision a dataset Scene's pins bind to: the Seller's replacement photo, else the supplied photograph's (null when there is none). */
export const seededSceneRevision = (state: Pick<WorkspaceState, 'scenePhotos'>, sceneId: string): string | null => {
  const own = state.scenePhotos?.[sceneId]
  return own ? photoRevision(own.image) : scenePhotoRevision(sceneId)
}
export interface WsStory { id: string; seller: SellerId; image: string | null; alt: string; text: string; link: { kind: 'product' | 'scene'; id: string } | null; status: 'draft' | 'published' | 'withdrawn' | 'expired'; publishedAt: number | null
  /** STORY-01: the exact duration in whole minutes, 1..1440 (absent on Stories saved before it: 24 hours). Expiry = publishedAt + duration. */
  durationMinutes?: number }
export interface WsSetup {
  storeName: string; handle: string; about: string; contactPhone: string; ownerName: string
  coverage: string[]; collection: { on: boolean; place: string }; sellerDelivery: { on: boolean; fee: string }; courier: boolean; blank: boolean
  /** COMP-003: the store's area as edited from the Companion profile; absent = the dataset's area. */
  area?: string
  /** ASSET-IMPORT-03: absent = the supplied logo / cover photograph, null = removed, a string = the Seller's own picture (a small thumbnail or a supplied URL). */
  logo?: string | null; cover?: string | null
  /** SELLER-INFO-01: the public business type (absent = the dataset's, or not provided). */
  businessType?: 'COMPANY' | 'INDIVIDUAL'
  /** SELLER-INFO-01: show the owner name on the public profile (default off: the owner name and mobile number stay private to the Seller and Adulis). */
  showOwner?: boolean
}
/**
 * DEMO-003: what ONE Buyer keeps in this session, stored in `WorkspaceState.buyers` under `buyerKey(...)`: dataset, mode and Buyer. A field that is
 * absent means "the dataset's seed" (cart_lines, follows, Collections of that Buyer), so a seed is read on first use and a later change of the
 * Buyer's own is never overwritten. Only the ordinary MVP scope is stored here; the simulation and guided-flow scope keep their own copies.
 */
export interface BuyerSession {
  cart?: { product: string; options: string[]; quantity: number; seen?: number; seller?: string; name?: string }[]
  collections?: BuyerCollection[]
  /** Earlier sessions' save map (read only, migrated into Collections on first read). */
  saved?: Record<string, boolean>
  /** Follow and Unfollow over the Buyer's seeded follows: true = follows now, false = unfollowed. */
  follows?: Record<string, boolean>
  /** The Nearby area the Buyer chose. */
  area?: string
  /** Recent searches, newest first (capped by the Buyer app at 8). */
  recent?: string[]
  /** DISCOVERY-002: discovery interactions this session, newest first ('product:ID' | 'scene:ID' | 'seller:ID'), capped; they only shape this Buyer's own ranking. */
  opened?: string[]
  notifications?: Record<string, boolean>
  /** DISCOVERY-003: this Buyer's notification state: ids opened or marked read, and the session's generated events (stamped once, newest last). */
  notif?: { read?: string[]; gen?: Generated[] }
  profile?: { name?: string; area?: string }
  /** FR-023: the Buyer's own phone number (canonical +251 form), set in Edit Profile after a simulated verification. Per Buyer; never shared. */
  phone?: string
  liked?: string[]; hidden?: string[]; hiddenScenes?: string[]; seenStories?: string[]
  /** CRE-DISCOVERY-01: Follow / Unfollow of Creators and Like / Unlike of Promotions over the Buyer's seeded ones (Creator fixtures): true = on now, false = undone. */
  creatorFollows?: Record<string, boolean>; promotionLikes?: Record<string, boolean>
}
export const buyerKey = (mode: 'mvp' | 'isolated', buyer: string) => `${DATASET}|${mode}|${buyer}`
/** The Buyer's stored session. The dataset's primary Buyer also reads the three top-level fields earlier sessions kept (buyerCart, buyerCollections, buyerSaved). */
export function sessionOf(state: WorkspaceState, key: string): BuyerSession {
  const own = state.buyers?.[key]
  if (own) return own
  if (key !== buyerKey('mvp', SURFACE_DEFAULTS.buyer)) return {}
  return { ...(state.buyerCart ? { cart: state.buyerCart } : {}), ...(state.buyerCollections ? { collections: state.buyerCollections } : {}), ...(state.buyerSaved ? { saved: state.buyerSaved } : {}) }
}
export interface WorkspaceState {
  products: Record<string, WsProduct>; scenes: Record<string, WsScene>; stories: Record<string, WsStory>
  /** FR-001: the Seller's tag edits on a SEEDED (dataset) Scene, by Scene id; an absent id means the dataset's own tags. ASSET-IMPORT-03: a tag may carry a pin (x / y in 0..1, bound to the photo revision `rev`). */
  sceneTags: Record<string, TagState<PinTag>>
  /** ASSET-IMPORT-03: the Seller's own photo on a SEEDED Scene, replacing the supplied one (absent = the supplied photograph). */
  scenePhotos: Record<string, { image: string; alt: string }>
  setup: Partial<Record<SellerId, WsSetup>>
  /** The Seller's approved chatbot answers once edited; absent means the DEMO_DATA answers. */
  knowledge: Partial<Record<SellerId, Knowledge[]>>
  /** BOT-004: structured chatbot policy and knowledge per Seller (absent = nothing configured). */
  bot: Partial<Record<SellerId, BotConfig>>
  /** BOT-006: conversations keyed by Buyer|Seller|Market, shared by the Buyer app and the Seller Inbox. */
  chats: Record<string, Conversation>
  /** BOT-FIX-03: Seller feedback on assistant answers, reviewed by an Operator. Never edits a template. */
  botFeedback: BotFeedback[]
  /** The Buyer's temporary Cart once the Buyer has edited it this session (so it survives switching surfaces); null until then. Never a record. */
  /** The Buyer's Saves and unsaves this session (keyed "product:ID" / "post:ID"), kept so they survive switching surfaces; null until the Buyer saves something. */
  buyerSaved: Record<string, boolean> | null
  /** BUYER-FIX-02: the Buyer's private Collections once changed this session (default "Saved" plus custom ones); null = the seeded ones. Supersedes buyerSaved, which is still read from earlier sessions. */
  buyerCollections: BuyerCollection[] | null
  buyerCart: { product: string; options: string[]; quantity: number; seen?: number; seller?: string; name?: string }[] | null
  /** DEMO-003: every Buyer's own session by `buyerKey` (dataset, mode, Buyer). Supersedes the three Buyer fields above, which are only read for the primary Buyer. */
  buyers: Record<string, BuyerSession>
  /** Prototype hours since the session began; Story lifetimes read it, so expiry is deterministic and demonstrable. */
  clockHours: number
}
type Action =
  | { type: 'product'; item: WsProduct } | { type: 'scene'; item: WsScene } | { type: 'story'; item: WsStory }
  | { type: 'remove'; collection: 'products' | 'scenes' | 'stories'; id: string }
  | { type: 'scene-tags'; scene: string; tags: TagState<PinTag> }
  /** STAB-004: a validated hotspot mapping import, applied to several catalogue Scenes in one write. */
  | { type: 'scene-tags-many'; tags: Record<string, TagState<PinTag>> }
  | { type: 'scene-photo'; scene: string; photo: { image: string; alt: string } | null }
  | { type: 'restrict'; scene: string; reason: string | null }
  | { type: 'bot'; seller: SellerId; config: BotConfig }
  | { type: 'buyer'; key: string; update: (current: BuyerSession) => Partial<BuyerSession> }
  | { type: 'feedback-add'; item: BotFeedback }
  | { type: 'feedback-review'; id: string; review: NonNullable<BotFeedback['review']> }
  | { type: 'chat-exchange'; conversation: Conversation; messages: ChatMsg[]; pending: Pending | null; escalate?: string; waiting?: boolean }
  | { type: 'chat-seller'; key: string; message: ChatMsg; conversation?: Conversation }
  | { type: 'chat-mode'; key: string; mode: Conversation['mode'] }
  | { type: 'setup'; seller: SellerId; setup: WsSetup } | { type: 'knowledge'; seller: SellerId; entries: Knowledge[] } | { type: 'clock'; hours: number } | { type: 'reset' }

const KEY = datasetKey('adulis.seller-workspace.v1') // legacy keeps its key; the marketplace dataset has its own session
const EMPTY: WorkspaceState = { products: {}, scenes: {}, stories: {}, sceneTags: {}, scenePhotos: {}, setup: {}, knowledge: {}, bot: {}, chats: {}, botFeedback: [], buyerCart: null, buyerSaved: null, buyerCollections: null, buyers: {}, clockHours: 0 }

function reducer(state: WorkspaceState, action: Action): WorkspaceState {
  switch (action.type) {
    case 'product': return { ...state, products: { ...state.products, [action.item.id]: action.item } }
    case 'scene': return { ...state, scenes: { ...state.scenes, [action.item.id]: action.item } }
    case 'story': return { ...state, stories: { ...state.stories, [action.item.id]: action.item } }
    case 'scene-tags': return { ...state, sceneTags: { ...state.sceneTags, [action.scene]: action.tags } }
    case 'scene-tags-many': return Object.keys(action.tags).length ? { ...state, sceneTags: { ...state.sceneTags, ...action.tags } } : state
    case 'scene-photo': { const next = { ...state.scenePhotos }; if (action.photo) next[action.scene] = action.photo; else delete next[action.scene]; return { ...state, scenePhotos: next } }
    case 'remove': { const next = { ...state[action.collection] }; delete next[action.id]; return { ...state, [action.collection]: next } }
    case 'setup': return { ...state, setup: { ...state.setup, [action.seller]: action.setup } }
    case 'buyer': { const current = sessionOf(state, action.key); return { ...state, buyers: { ...state.buyers, [action.key]: { ...current, ...action.update(current) } } } }
    case 'feedback-add': return { ...state, botFeedback: [...state.botFeedback, action.item] }
    case 'feedback-review': return { ...state, botFeedback: state.botFeedback.map(f => (f.id === action.id ? { ...f, status: 'reviewed' as const, review: action.review } : f)) }
    case 'bot': return { ...state, bot: { ...state.bot, [action.seller]: action.config } }
    case 'chat-exchange': {
      const base = state.chats[action.conversation.key] ?? action.conversation
      const messages = base.messages.map(m => (action.escalate && m.id === action.escalate ? { ...m, escalated: true } : m)).concat(action.messages)
      return { ...state, chats: { ...state.chats, [base.key]: { ...base, messages, pending: action.pending, waiting: action.escalate ? true : action.waiting ?? base.waiting, seq: base.seq + action.messages.length } } }
    }
    case 'chat-seller': {
      const c = state.chats[action.key] ?? action.conversation
      return c ? { ...state, chats: { ...state.chats, [c.key]: { ...c, messages: [...c.messages, action.message], mode: 'human_takeover', waiting: false, pending: null, seq: c.seq + 1 } } } : state
    }
    case 'chat-mode': { const c = state.chats[action.key]; return c ? { ...state, chats: { ...state.chats, [c.key]: { ...c, mode: action.mode, waiting: action.mode === 'bot' ? c.waiting : false } } } : state }
    case 'knowledge': return { ...state, knowledge: { ...state.knowledge, [action.seller]: action.entries } }
    case 'restrict': { const scene = state.scenes[action.scene]; return scene ? { ...state, scenes: { ...state.scenes, [scene.id]: { ...scene, restricted: action.reason ? { reason: action.reason } : null } } } : state }
    case 'clock': return moveClock(state, action.hours)
    case 'reset': return EMPTY
  }
}

/**
 * Moves the prototype clock. A Story that has run its duration becomes `expired` for good, and a rewind keeps every live Story's
 * remaining time (publishedAt moves with the clock), so neither a restock nor a clock reset can bring a finished Story back.
 */
function moveClock(state: WorkspaceState, delta: number): WorkspaceState {
  const clockHours = Math.max(0, Math.round((state.clockHours + delta) * 60) / 60) // STORY-01: whole minutes
  const applied = clockHours - state.clockHours
  const reach = Math.max(clockHours, state.clockHours)
  const stories = Object.fromEntries(Object.entries(state.stories).map(([id, s]) => {
    if (s.status !== 'published') return [id, s]
    if (minutesLeft(s, reach) <= 0) return [id, { ...s, status: 'expired' as const }]
    return [id, applied < 0 ? { ...s, publishedAt: (s.publishedAt ?? 0) + applied } : s]
  }))
  return { ...state, clockHours, stories }
}

/**
 * STAB-003: a corrupt saved copy is quarantined (`<key>|quarantine`), never silently dropped; a readable one keeps every section and Scene that is
 * still valid and skips only what is not, with a sticky notice. The cleaned copy is written back at once.
 */
const load = (): WorkspaceState => {
  const read = readStored(KEY)
  if (read.status === 'corrupt') { quarantine(KEY, read.raw); reportRecovery('workspace', { quarantined: true }); return EMPTY }
  if (read.status !== 'ok') return EMPTY
  const { value: saved, dropped } = keepValidSections(read.value, EMPTY)
  const scenes: Record<string, WsScene> = {}
  for (const [id, scene] of Object.entries(saved.scenes)) { try { scenes[id] = migrateScene(scene) } catch { dropped.push(`scenes.${id}`) } } // FR-001: old Scenes get tag ids
  const state = { ...saved, scenes }
  if (dropped.length) { quarantine(KEY, JSON.stringify(read.value)); writeStored('workspace', KEY, state); reportRecovery('workspace', { dropped }) }
  return state
}

/** `dispatch(action, confirm?)`: applies the action, writes the session, and only then shows `confirm` as a success toast (or says it is kept in
 *  memory only when the write failed). Returns false when the action changed nothing (no toast). */
export type WorkspaceDispatch = (action: Action, confirm?: string) => boolean
const Ctx = createContext<{ state: WorkspaceState; dispatch: WorkspaceDispatch; next: (kind: 'product' | 'scene' | 'story') => string }>({ state: EMPTY, dispatch: () => false, next: () => '' })

export function SellerWorkspaceProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(load)
  // STAB-003: written synchronously inside dispatch (not in an effect), so a confirmation follows the actual write. The ref lets several dispatches in one event chain.
  const live = useRef(state)
  live.current = state
  registerSnapshot('workspace', () => live.current)
  // Once at start (after load has quarantined anything unreadable): the session owns its key from the first render, and a storage that cannot be
  // written is reported before the first change.
  useEffect(() => { writeStored('workspace', KEY, live.current) }, [])
  const dispatch = useCallback<WorkspaceDispatch>((action, confirm) => {
    const next = reducer(live.current, action)
    if (next === live.current) return false
    live.current = next
    setState(next)
    const saved = writeStored('workspace', KEY, next)
    if (confirm) confirmWrite(saved, confirm)
    return true
  }, [])
  // Ids come from a counter in the state, so they are stable and readable (PRD-NEW-001), never random.
  // FIX-001: publish the effective seeded Product/Seller values before children render (idempotent; keyed on the state).
  const overlay = useMemo(() => effectiveOverlay(state), [state])
  setLiveOverlay(overlay.products, overlay.sellers, overlay.authored)
  const value = useMemo(() => {
    const next = (kind: 'product' | 'scene' | 'story') => {
      const prefix = `${{ product: 'PRD', scene: 'SCN', story: 'STY' }[kind]}-NEW-`
      const pool = { product: state.products, scene: state.scenes, story: state.stories }[kind]
      const max = Object.keys(pool).reduce((m, id) => (id.startsWith(prefix) ? Math.max(m, Number(id.slice(prefix.length)) || 0) : m), 0)
      return `${prefix}${String(max + 1).padStart(3, '0')}`
    }
    return { state, dispatch, next }
  }, [state, dispatch])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
export const useWorkspace = () => useContext(Ctx)

/** What the Seller changed on seeded Products and Sellers, in the shape demo-data/live.ts applies over the seeded records. */
export function effectiveOverlay(state: WorkspaceState): { products: Record<string, ProductOverlay>; sellers: Record<string, SellerOverlay>; authored: AuthoredLive } {
  const products: Record<string, ProductOverlay> = {}
  for (const p of Object.values(state.products)) {
    if (!p.seeded) continue
    const stock = productStock(p)
    const prices = productPrices(p)
    products[p.id] = {
      published: p.status === 'published', name: p.name, description: p.description, price: prices.length ? Math.min(...prices) : null,
      stock, availability: stockState(stock), manufacturingCountryCode: wsOrigin(p) || null, photos: p.photos,
      variants: p.options.length ? p.options.map(o => ({ name: o.name, options: o.values })) : undefined,
      // COMP-FIX-01: a seeded Product's exact Variant rows follow the Seller's per-row stock; a row whose price was left blank keeps the dataset price.
      rows: exactVariants(p)?.map(r => { const base = BASE_EXTRAS[p.id]?.rows?.find(b => b.label === r.label); return base && !p.variants.find(v => v.label === r.label)?.price.trim() ? { ...r, price: base.price } : r }),
      attributes: [...Object.entries(p.attributes).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`), ...p.customAttributes.filter(a => a.value).map(a => (a.name ? `${a.name}: ${a.value}` : a.value))],
    }
  }
  const sellers: Record<string, SellerOverlay> = {}
  for (const [id, s] of Object.entries(state.setup)) {
    if (!s || s.blank) continue
    const handle = s.handle.trim()
    sellers[id] = { name: s.storeName.trim(), handle: handle && !handle.startsWith('@') ? `@${handle}` : handle, bio: s.about.trim(), area: s.area?.trim() || undefined, collectionPlace: s.collection.on ? s.collection.place.trim() : '', logo: s.logo, cover: s.cover,
      // SELLER-INFO-01: only these two Seller-information fields become public; the owner name only by the Seller's choice, the mobile number never.
      businessType: s.businessType, publicOwner: s.showOwner && s.ownerName.trim() ? s.ownerName.trim() : undefined }
  }
  // FIX-004: published authored Products and public authored Scenes become first-class records (same shape as the seeded ones).
  const authoredProducts: Record<string, AuthoredProductLive> = {}
  for (const p of Object.values(state.products)) {
    if (p.seeded || p.status !== 'published' || !buyerVisibleSellers().includes(p.seller)) continue
    const prices = productPrices(p)
    if (!prices.length) continue
    const stock = productStock(p)
    const origin = wsOrigin(p) || null
    const details = [...Object.entries(p.attributes).filter(([, v]) => v.trim()).map(([label, value]) => ({ label, value })), ...p.customAttributes.filter(a => a.name.trim() && a.value.trim()).map(a => ({ label: a.name, value: a.value }))]
    authoredProducts[p.id] = {
      record: { seller: p.seller, name: p.name, price: Math.min(...prices) as Santim, variants: p.options.map(o => ({ name: o.name, options: o.values })), stock, availability: stockState(stock), locallyMade: isLocallyMade(origin, MARKET), manufacturingCountryCode: origin, description: p.description, attributes: details.map(d => `${d.label}: ${d.value}`), quality: null },
      photos: p.photos, category: p.category, rows: exactVariants(p), details,
    }
  }
  const authoredScenes: Record<string, AuthoredSceneLive> = {}
  for (const scene of Object.values(state.scenes)) {
    if (scene.status !== 'published' || sceneVisibility(scene, state, DEFAULT_SNAPSHOT) !== 'public') continue
    // The number is the tag's place in the composition, taken before any filtering, so it matches the Seller's editor exactly.
    const spots = scene.tags.map((t, i) => ({ product: t.product, x: t.x, y: t.y, n: tagNumber(i), review: !!t.review })).filter(t => t.product in PRODUCTS || t.product in authoredProducts)
    const ids = spots.map(t => t.product).filter((id, i, all) => all.indexOf(id) === i)
    authoredScenes[scene.id] = {
      record: { seller: scene.seller, title: scene.caption.trim() || 'Scene', tags: ids as ProductId[], hotspots: spots.length, publication: 'Published', caption: scene.caption },
      image: scene.image, alt: scene.alt, spots, revision: scene.updated,
    }
  }
  const sceneTags = Object.fromEntries(Object.entries(state.sceneTags).map(([id, s]) => [id, s.tags.map(t => t.product)]))
  // ASSET-IMPORT-03: a seeded Scene's replacement photo and the pins Buyers may see (current revision only).
  const scenePhotos = Object.fromEntries(Object.entries(state.scenePhotos).map(([id, p]) => [id, { ...p, rev: photoRevision(p.image) }]))
  const scenePins = Object.fromEntries(Object.entries(state.sceneTags).map(([id, s]) => [id, visiblePins(s.tags, scenePhotos[id]?.rev ?? scenePhotoRevision(id))]))
  return { products, sellers, authored: { products: authoredProducts, scenes: authoredScenes, sceneTags, scenePhotos, scenePins } }
}

/** The exact Variants a Seller listed (labels are "S / Black" in option order); null when the Product has no options or no listed rows. */
export function exactVariants(p: WsProduct): { values: Record<string, string>; label: string; price: number | null; stock: number }[] | null {
  if (!p.options.length || !p.variants.length) return null
  return p.variants.map(v => {
    const parts = variantValues(v)
    return { values: Object.fromEntries(p.options.map((o, i) => [o.name, parts[i] ?? ''])), label: v.label, price: variantPrice(p, v), stock: parseCount(v.stock) ?? 0 }
  })
}

// ---------- Derived rules (no state of their own) ----------

// Prototype placeholder limits (founder decision FD-005 still open): they only keep absurd input out of the workspace.
export const MAX_PRICE_BIRR = 1_000_000
export const MAX_STOCK = 100_000
/** Santim for a price such as "2,450" or "2450.50"; null for blank, zero, negative, non-numeric, exponent, infinite or above MAX_PRICE_BIRR. */
export const parseMoney = (text: string): number | null => {
  const raw = text.trim()
  // Thousands separators only where they belong ("2,450"), never "1,2,3".
  if (!/^(\d{1,3}(,\d{3})+|\d{1,9})(\.\d{1,2})?$/.test(raw)) return null
  const t = raw.replace(/,/g, '')
  const value = Math.round(Number(t) * 100)
  return value > 0 && value <= MAX_PRICE_BIRR * 100 ? value : null
}
/** A whole-number quantity from 0 to MAX_STOCK; null otherwise. */
export const parseCount = (text: string): number | null => {
  const t = text.trim()
  if (!/^\d{1,9}$/.test(t)) return null
  const n = Number(t)
  return n <= MAX_STOCK ? n : null
}
/** A Variant's effective price in santim: its own price when entered, else the Product's base price; null when neither is valid (never 0). */
export const variantPrice = (p: Pick<WsProduct, 'price'>, v: WsVariant): number | null => parseMoney(v.price.trim() ? v.price : p.price)
/** Every valid effective price of the Product (one per Variant, or the single price). */
export const productPrices = (p: Pick<WsProduct, 'price' | 'variants'>): number[] =>
  (p.variants.length ? p.variants.map(v => variantPrice(p, v)) : [parseMoney(p.price)]).filter((x): x is number => x !== null)
const norm = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase()
export const formatBirr = (santim: number) => `ETB ${(santim / 100).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: santim % 100 ? 2 : 0 })}`

/** Total stock: the sum over Variants when there are any, else the Product's own figure. Unparseable counts as 0. */
export function productStock(p: Pick<WsProduct, 'variants' | 'stock'>): number {
  return p.variants.length ? p.variants.reduce((sum, v) => sum + (parseCount(v.stock) ?? 0), 0) : (parseCount(p.stock) ?? 0)
}
export type StockState = 'Available' | 'Low Stock' | 'Out of Stock'
export { LOW_STOCK_AT } // prototype threshold only (defined once in marketplace/alerts.ts, which the alert rules share); the governing designs set no number
export const stockState = (stock: number): StockState => (stock <= 0 ? 'Out of Stock' : stock <= LOW_STOCK_AT ? 'Low Stock' : 'Available')

export interface Issue { field: string; message: string }
/** Every publication blocker at once (CATINV): each names its field. A draft may stay incomplete. */
export function publicationIssues(p: WsProduct): Issue[] {
  const issues: Issue[] = []
  if (p.name.trim().length < 2) issues.push({ field: 'name', message: 'Add a Product name.' })
  const taxonomy = findTaxonomy(p.category)
  if (!p.seeded && !taxonomy?.category) issues.push({ field: 'category', message: 'Choose a category (required before first publication).' })
  else if (!p.seeded && taxonomy?.category?.subcategories.length && !taxonomy.sub) issues.push({ field: 'category', message: 'Choose a subcategory.' })
  if (!p.seeded && p.photos.length === 0) issues.push({ field: 'photos', message: 'Add at least one photo.' })
  if (!p.variants.length && parseMoney(p.price) === null) issues.push({ field: 'price', message: `Enter a price above zero and at most ${MAX_PRICE_BIRR.toLocaleString('en-US')}, such as 2450 or 2450.50.` })
  if (!p.variants.length && parseCount(p.stock) === null) issues.push({ field: 'stock', message: `Enter the available quantity as a whole number from 0 to ${MAX_STOCK.toLocaleString('en-US')}.` })
  const names = new Set<string>()
  p.options.forEach((o, i) => {
    const key = norm(o.name)
    if (!key || !o.values.length) issues.push({ field: 'variants', message: `Option ${i + 1} needs a name and at least one value, or remove it.` })
    else if (names.has(key)) issues.push({ field: 'variants', message: `Two options are both called “${o.name.trim()}”.` })
    names.add(key)
    const seen = new Set<string>()
    o.values.forEach(value => { const k = norm(value); if (seen.has(k)) issues.push({ field: 'variants', message: `${o.name.trim() || `Option ${i + 1}`} lists “${value}” more than once.` }); seen.add(k) })
  })
  const expected = p.options.length && p.options.every(o => o.name.trim() && o.values.length) ? p.options.reduce((n, o) => n * o.values.length, 1) : 0
  if (expected > MAX_VARIANTS || expected > p.variants.length) issues.push({ field: 'variants', message: `The options make ${expected} combinations but only ${p.variants.length} are listed (at most ${MAX_VARIANTS} are allowed). Remove an option value so every combination is listed.` })
  const combos = new Set<string>()
  p.variants.forEach(v => {
    const k = JSON.stringify(variantValues(v).map(norm))
    if (combos.has(k)) issues.push({ field: `variant:${v.key}`, message: `${v.label}: this combination appears twice.` })
    combos.add(k)
    if (v.price.trim() && parseMoney(v.price) === null) issues.push({ field: `variant:${v.key}`, message: `${v.label}: price must be above zero and at most ${MAX_PRICE_BIRR.toLocaleString('en-US')}.` })
    else if (variantPrice(p, v) === null) issues.push({ field: `variant:${v.key}`, message: `${v.label}: set a price here or a base price.` })
    if (parseCount(v.stock) === null) issues.push({ field: `variant:${v.key}`, message: `${v.label}: enter the quantity as a whole number from 0 to ${MAX_STOCK.toLocaleString('en-US')}.` })
  })
  if (!p.seeded && p.fulfilment.length === 0) issues.push({ field: 'fulfilment', message: 'Choose at least one fulfilment method.' })
  // ORIGIN-01 (provisional, FDS-019): a country from the list or an explicit Unknown origin; never left unanswered on a new Product.
  const origin = wsOrigin(p)
  if (origin === '') issues.push({ field: 'origin', message: 'Choose the country of manufacture, or Unknown origin.' })
  else if (origin !== null && !isCountryCode(origin)) issues.push({ field: 'origin', message: 'Choose a country from the list, or Unknown origin.' })
  return issues
}

/** A Product a Scene or Story may link right now: same Seller, published, in stock (seeded Products read DEMO_DATA, with overrides). */
export interface LinkableProduct { id: string; name: string; stock: number; cover: string | null }
export function linkableProducts(state: WorkspaceState, seller: SellerId, at: Moment, includeOutOfStock = false): LinkableProduct[] {
  const seeded = sellerProductsAt(seller, at).map((id): LinkableProduct & { published: boolean } => {
    const o = state.products[id]
    return { id, name: o?.name ?? PRODUCTS[id].name, stock: o ? productStock(o) : PRODUCTS[id].stock, cover: o?.photos[0] ?? null, published: o ? o.status === 'published' : isLegacy || PRODUCTS[id].publication !== 'Draft' }
  })
  const authored = Object.values(state.products).filter(p => p.seller === seller && !p.seeded).map(p => ({ id: p.id, name: p.name || 'Untitled Product', stock: productStock(p), cover: p.photos[0] ?? null, published: p.status === 'published' }))
  return [...seeded, ...authored].filter(p => p.published && (includeOutOfStock || p.stock > 0)).map(({ published: _p, ...rest }) => rest)
}
export const productAvailableNow = (state: WorkspaceState, id: string, seller: SellerId, at: Moment) => linkableProducts(state, seller, at).some(p => p.id === id)

export type SceneVisibility = 'draft' | 'public' | 'private' | 'archived' | 'restricted'
export type SceneGate = 'product' | 'seller' | 'market' | 'media'
/** Every public-visibility gate a published Scene fails now, each with the reason shown to the Seller. Empty means every gate passes. */
export function sceneGateFailures(scene: WsScene, state: WorkspaceState, at: Moment): { gate: SceneGate; reason: string }[] {
  const out: { gate: SceneGate; reason: string }[] = []
  if (!scene.tags.some(tag => productAvailableNow(state, tag.product, scene.seller, at))) out.push({ gate: 'product', reason: 'Every tagged Product is out of stock or unpublished.' })
  if (!buyerVisibleSellers().includes(scene.seller)) out.push({ gate: 'seller', reason: 'This Seller’s store is not visible to Buyers.' })
  const setup = state.setup[scene.seller]
  if (setup && !setup.blank && setup.coverage.length === 0) out.push({ gate: 'market', reason: `The store serves no area in ${MARKET.country}. Choose a service area in Store setup.` })
  if (!scene.image || scene.alt.trim().length < 3) out.push({ gate: 'media', reason: 'The photo or its description is missing.' })
  return out
}
/**
 * A Scene's effective Buyer visibility (rules 1.7, 1.9). Draft, Archived and Restricted come from the Seller's or the Operator's
 * decision; Private is every other gate failing (tagged Products, Seller, Market, media). Public returns on its own, but never past
 * Archived or Restricted: a restock does not lift a moderation restriction.
 */
export function sceneVisibility(scene: WsScene, state: WorkspaceState, at: Moment): SceneVisibility {
  if (scene.status === 'draft') return 'draft'
  if (scene.status === 'archived') return 'archived'
  if (scene.restricted) return 'restricted'
  return sceneGateFailures(scene, state, at).length ? 'private' : 'public'
}
/** Why a Scene is not public, in words for the Seller; empty when it is public or only a draft. */
export function sceneReasons(scene: WsScene, state: WorkspaceState, at: Moment): string[] {
  const vis = sceneVisibility(scene, state, at)
  if (vis === 'archived') return ['You archived this Scene. Return it to draft to edit and publish it again.']
  if (vis === 'restricted') return [`Restricted by Adulis moderation: ${scene.restricted!.reason}. Restocking does not lift this.`]
  if (vis === 'private') return sceneGateFailures(scene, state, at).map(f => f.reason)
  return []
}
export function sceneIssues(scene: WsScene, state: WorkspaceState, at: Moment): Issue[] {
  const issues: Issue[] = []
  if (!scene.image) issues.push({ field: 'image', message: 'Choose a photo for the Scene.' })
  if (scene.image && scene.alt.trim().length < 3) issues.push({ field: 'alt', message: 'Describe the photo for people who cannot see it.' })
  if (scene.caption.trim().length < 3) issues.push({ field: 'caption', message: 'Write a short caption.' })
  if (!scene.tags.some(tag => productAvailableNow(state, tag.product, scene.seller, at))) issues.push({ field: 'tags', message: 'Tag at least one of your Products that is published and in stock.' })
  return issues
}

export const STORY_LIFETIME_HOURS = 24
export type StoryPhase = 'draft' | 'live' | 'expired' | 'withdrawn' | 'hidden'
/** Live for its own duration (STORY-01, 1 minute..24 hours) from publication; hidden while its linked Product or Scene is not publicly eligible (fail closed). */
export function storyPhase(story: WsStory, state: WorkspaceState, at: Moment): { phase: StoryPhase; hoursLeft: number; minutesLeft: number } {
  const timed = (phase: StoryPhase, minutes: number) => ({ phase, hoursLeft: minutes / 60, minutesLeft: minutes })
  if (story.status === 'draft') return timed('draft', storyMinutes(story))
  if (story.status === 'withdrawn') return timed('withdrawn', 0)
  if (story.status === 'expired') return timed('expired', 0)
  const left = minutesLeft(story, state.clockHours)
  if (left <= 0) return timed('expired', 0)
  const link = story.link
  if (link) {
    const linkOk = link.kind === 'product' ? productAvailableNow(state, link.id, story.seller, at) : (() => { const s = state.scenes[link.id]; return !!s && sceneVisibility(s, state, at) === 'public' })()
    if (!linkOk) return timed('hidden', left)
  }
  return timed('live', left)
}

// ---------- Setup readiness (SC-001) ----------
export const COVERAGE_AREAS = ['Addis Ababa', 'Adama', 'Bahir Dar', 'Hawassa', 'Dire Dawa', 'Mekelle', 'Gondar', 'Jimma', 'Harar', 'Nationwide shipping by arrangement'] as const
export function defaultSetup(seller: SellerId): WsSetup {
  const s = SELLERS[seller]
  // Marketplace dataset: the cities the Seller's source coverage states plainly ("by arrangement" is not coverage); otherwise its own area.
  const cities = isLegacy ? [] : (s.sellerDelivery?.coverage ?? '').split(/[;,]/).map(c => c.trim()).filter(c => (COVERAGE_AREAS as readonly string[]).includes(c))
  // SELLER-INFO-01: the marketplace form starts from the canonical record: the store bio, the source's registered demo owner label (fictional, "Demo owner 01")
  // and business type. No mobile number exists in the source ("no real number"), so none is filled in. The legacy default is unchanged.
  const src = isLegacy ? undefined : INDEX.seller.get(seller)
  return { storeName: s.name, handle: s.handle, about: src ? s.bio ?? '' : '', contactPhone: '', ownerName: src?.owner_label ?? '', ...(s.businessType ? { businessType: s.businessType } : {}), coverage: cities.length ? cities : s.area ? [s.area] : [],
    // FR-003: the marketplace form starts from the Seller's EFFECTIVE methods (what the Buyer is offered), not from literals. The legacy default is unchanged.
    collection: { on: isLegacy || !!s.buyerCollection, place: s.buyerCollection?.place ?? s.area ?? '' }, sellerDelivery: { on: !isLegacy && !!s.sellerDelivery, fee: '' },
    // COURIER-FIX-01: the seeded Courier Delivery flag of the marketplace dataset (operations.simulation_courier_settings), so a restored sample keeps it; the live flag is SimState.courierOn.
    courier: !isLegacy && (OPERATIONS.simulation_courier_settings as unknown as { seller_id: string; courier_delivery_enabled: boolean }[]).some(c => c.seller_id === seller && c.courier_delivery_enabled), blank: false }
}
export const blankSetup = (): WsSetup => ({ storeName: '', handle: '', about: '', contactPhone: '', ownerName: '', coverage: [], collection: { on: false, place: '' }, sellerDelivery: { on: false, fee: '' }, courier: false, blank: true })
export interface ReadinessItem { key: 'profile' | 'seller' | 'coverage' | 'fulfilment' | 'catalogue'; title: string; done: boolean; problems: string[]; action: string }
export function readiness(setup: WsSetup, publishedProducts: number): ReadinessItem[] {
  const profile: string[] = []
  if (setup.storeName.trim().length < 2) profile.push('Add a store name.')
  if (!/^@?[a-z0-9._]{3,30}$/i.test(setup.handle.trim())) profile.push('Choose a handle of 3 to 30 letters, numbers, dots or underscores.')
  if (setup.about.trim().length < 20) profile.push('Write a short store description (at least 20 characters).')
  const seller: string[] = []
  if (setup.ownerName.trim().length < 2) seller.push('Add the owner’s name.')
  if (!/^(\+251|0)?9\d{8}$/.test(setup.contactPhone.replace(/[\s-]/g, ''))) seller.push('Add an Ethiopian mobile number, for example 0912 345 678.')
  const coverage: string[] = setup.coverage.length ? [] : ['Choose at least one area you serve.']
  const fulfilment: string[] = []
  if (!setup.collection.on && !setup.sellerDelivery.on && !setup.courier) fulfilment.push('Turn on at least one fulfilment method.')
  if (setup.collection.on && setup.collection.place.trim().length < 3) fulfilment.push('Say where Buyers collect.')
  if (setup.sellerDelivery.on && (setup.sellerDelivery.fee.trim() === '' || !/^\d+(\.\d{1,2})?$/.test(setup.sellerDelivery.fee.trim()))) fulfilment.push('Enter your delivery charge in birr (0 for free).')
  const catalogue: string[] = publishedProducts > 0 ? [] : ['Publish your first Product.']
  return [
    { key: 'profile', title: 'Store profile', done: !profile.length, problems: profile, action: 'Complete profile' },
    { key: 'seller', title: 'Seller information', done: !seller.length, problems: seller, action: 'Add details' },
    { key: 'coverage', title: 'Service coverage', done: !coverage.length, problems: coverage, action: 'Choose areas' },
    { key: 'fulfilment', title: 'Fulfilment', done: !fulfilment.length, problems: fulfilment, action: 'Set up fulfilment' },
    { key: 'catalogue', title: 'Catalogue', done: !catalogue.length, problems: catalogue, action: 'Add a Product' },
  ]
}

/** A downsized preview kept in the workspace (thumbnails only: the prototype stores no originals). */
export async function toThumbnail(blob: Blob, maxSide = 640): Promise<string> {
  const bitmap = await createImageBitmap(blob)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.8)
}
