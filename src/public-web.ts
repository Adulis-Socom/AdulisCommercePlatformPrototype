// WEB-002 / WEB-FIX-01: the public web's pure rules. No React, no store: Node unit-tests it (explicit imports only).
//
// A public link is `?surface=storefront&seller=DS-01&scene=DS-01-S01&product=DS-01-P01`. It names records only; the app decides what is public when it
// resolves them, so a crafted link can never reach a Draft or Suspended Seller, an unpublished Product or a hidden Scene. `?dataset=` is carried along.
//
// WEB-FIX-01 / WEB-PARITY-01: `?surface=web` is the public browser Buyer's route set (the Mobile Buyer app itself, no phone frame). `view` picks the page:
//   ?surface=web                                     Home (the default view)
//   ?surface=web&view=search&q=dress                 Search (q optional)
//   ?surface=web&view=scene&seller=DS-02&scene=DS-02-S03[&product=DS-02-P02]   Scene exploration
//   ?surface=web&view=product&seller=DS-02&product=DS-02-P01                   Product detail (seller optional: the Product's own Seller)
//   ?surface=web&view=seller&seller=DS-02                                      Seller public profile
//   ?surface=web&view=collection&collection=ADCOL-07                           An editorial collection or category page (ADCOL-nn, CAT-fashion) opened from Search
//   ?surface=web&view=creator&id=amira-creator-demo                                      CRE-DISCOVERY-01: a public Creator profile (id = the Creator's stable public slug)
//   ?surface=web&view=promotion&id=cre-01-pr01                                   CRE-DISCOVERY-01: a public Promotion detail (id = the Promotion's stable public slug)
// `view` may be left out: it is then read from the records named (scene, product, seller, q), Home when none.
// CRE-DISCOVERY-01: the proposed short paths `/c/<creator slug>` and `/c/<creator slug>/p/<promotion slug>` (ADU-CRE-01 p.7) open the same two views.

export type WebView = 'home' | 'search' | 'scene' | 'product' | 'seller' | 'collection' | 'creator' | 'promotion'
export interface PublicLink {
  surface: 'storefront' | 'home' | 'web'; seller?: string; scene?: string; product?: string
  /** Web App only: the page, and the Search text. */
  view?: WebView; q?: string
  /** Web App only: the editorial collection or category page id (DISCOVERY-001). */
  collection?: string
  /** Web App only (CRE-DISCOVERY-01): the public slug of the Creator or Promotion the view names. Never an internal id. */
  id?: string
  /** An id that is not shaped like one: never resolved. */
  bad?: boolean
}

const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/
const KEYS = ['seller', 'scene', 'product'] as const
export const VIEWS: readonly string[] = ['home', 'search', 'scene', 'product', 'seller', 'collection', 'creator', 'promotion']
/** Public slugs are lower-case and opaque (amira-creator-demo, cre-01-pr01). */
const SLUG = /^[a-z0-9][a-z0-9-]{0,39}$/
const MAX_QUERY = 80

/** The link a query string carries, or undefined when it names no public surface. */
export function parsePublicLink(search: string): PublicLink | undefined {
  const q = new URLSearchParams(search)
  const surface = q.get('surface')
  if (surface !== 'storefront' && surface !== 'home' && surface !== 'web') return undefined
  const link: PublicLink = { surface }
  for (const key of KEYS) {
    const value = q.get(key)
    if (value === null) continue
    if (ID.test(value)) link[key] = value
    else link.bad = true
  }
  if (surface === 'web') {
    const view = q.get('view')
    if (view !== null) { if (VIEWS.includes(view)) link.view = view as WebView; else link.bad = true }
    const text = q.get('q')?.trim().slice(0, MAX_QUERY)
    if (text) link.q = text
    const collection = q.get('collection')
    if (collection !== null) { if (ID.test(collection)) link.collection = collection; else link.bad = true }
    const id = q.get('id')
    if (id !== null) { if (SLUG.test(id)) link.id = id; else link.bad = true }
  }
  return link
}

/** CRE-DISCOVERY-01: the short public paths (ADU-CRE-01 p.7, proposed): `<base>c/<creator slug>` and `<base>c/<creator slug>/p/<promotion slug>`. */
export function parsePublicPath(pathname: string, base = '/'): PublicLink | undefined {
  if (!pathname.startsWith(base)) return undefined
  const m = /^c\/([^/]+)(?:\/p\/([^/]+))?\/?$/.exec(pathname.slice(base.length))
  if (!m) return undefined
  const [, creator, promotion] = m
  if (!SLUG.test(creator) || (promotion !== undefined && !SLUG.test(promotion))) return { surface: 'web', bad: true }
  return promotion ? { surface: 'web', view: 'promotion', id: promotion } : { surface: 'web', view: 'creator', id: creator }
}

/** The shareable address for a public view: the page's own origin and path, the dataset when one is chosen, then the link. */
export function publicUrl(link: Omit<PublicLink, 'bad'>, where: { origin: string; pathname: string; search: string }): string {
  const q = new URLSearchParams()
  const dataset = new URLSearchParams(where.search).get('dataset')
  if (dataset) q.set('dataset', dataset)
  q.set('surface', link.surface)
  if (link.view) q.set('view', link.view)
  for (const key of KEYS) if (link[key]) q.set(key, link[key]!)
  if (link.q) q.set('q', link.q)
  if (link.collection) q.set('collection', link.collection)
  if (link.id) q.set('id', link.id)
  return `${where.origin}${where.pathname}?${q.toString()}`
}

/** Where a Web App link opens, before any record is looked up: the page and the records it names. Visibility is the app's call, never this function's. */
export type WebRoute =
  | { kind: 'home' }
  | { kind: 'search'; q: string }
  | { kind: 'scene'; scene: string; seller?: string; product?: string }
  | { kind: 'product'; product: string; seller?: string }
  | { kind: 'seller'; seller: string }
  | { kind: 'collection'; collection: string }
  | { kind: 'creator'; slug: string }
  | { kind: 'promotion'; slug: string }
  | { kind: 'unavailable' }

export function resolveWebRoute(link: PublicLink | undefined): WebRoute {
  if (!link) return { kind: 'home' }
  if (link.bad) return { kind: 'unavailable' }
  const view = link.view ?? (link.scene ? 'scene' : link.product ? 'product' : link.seller ? 'seller' : link.collection ? 'collection' : link.q ? 'search' : 'home')
  switch (view) {
    case 'home': return { kind: 'home' }
    case 'search': return { kind: 'search', q: link.q ?? '' }
    case 'scene': return link.scene ? { kind: 'scene', scene: link.scene, seller: link.seller, product: link.product } : { kind: 'unavailable' }
    case 'product': return link.product ? { kind: 'product', product: link.product, seller: link.seller } : { kind: 'unavailable' }
    case 'seller': return link.seller ? { kind: 'seller', seller: link.seller } : { kind: 'unavailable' }
    case 'collection': return link.collection ? { kind: 'collection', collection: link.collection } : { kind: 'unavailable' }
    case 'creator': return link.id ? { kind: 'creator', slug: link.id } : { kind: 'unavailable' }
    case 'promotion': return link.id ? { kind: 'promotion', slug: link.id } : { kind: 'unavailable' }
  }
}

/**
 * WEB-PARITY-01: where the public browser Buyer is, as the Buyer app's own state names it (its screen and the records it shows). The public Buyer is the
 * Mobile Buyer app itself (MobileBuyer.tsx, public context), so its address is derived from that state: Home = feed, Search = search (with the query, or
 * the editorial page open under Search), Scene = post (with the selected Product), Product = product, Seller = seller / seller-shop. Any other screen
 * (the "not available" state, a sheet) has no address of its own: null, and the address stays as it is.
 */
export interface BuyerPlace { screen: string; scene?: string; seller?: string; product?: string; pick?: string | null; q?: string; collection?: string | null; creator?: string; promotion?: string }
export function buyerLink(p: BuyerPlace): PublicLink | null {
  switch (p.screen) {
    case 'feed': return { surface: 'web', view: 'home' }
    case 'search': {
      const q = (p.q ?? '').trim().slice(0, MAX_QUERY)
      return q ? { surface: 'web', view: 'search', q } : p.collection ? { surface: 'web', view: 'collection', collection: p.collection } : { surface: 'web', view: 'search' }
    }
    case 'post': return p.scene ? { surface: 'web', view: 'scene', seller: p.seller, scene: p.scene, ...(p.pick ? { product: p.pick } : {}) } : null
    case 'product': return p.product ? { surface: 'web', view: 'product', seller: p.seller, product: p.product } : null
    case 'seller': case 'seller-shop': return p.seller ? { surface: 'web', view: 'seller', seller: p.seller } : null
    // CRE-DISCOVERY-01: `creator` / `promotion` are the public slugs of the Creator profile and Promotion detail on screen.
    case 'creator': return p.creator ? { surface: 'web', view: 'creator', id: p.creator } : null
    case 'promotion': return p.promotion ? { surface: 'web', view: 'promotion', id: p.promotion } : null
    default: return null
  }
}
/** A move that refines the page already open (typing in Search, choosing a Product in the same Scene) rewrites its history entry instead of adding one. */
export const refinesPage = (prev: PublicLink, next: PublicLink): boolean =>
  (prev.view === 'search' && next.view === 'search') || (prev.view === 'scene' && next.view === 'scene' && prev.scene === next.scene)
/** The Buyer app's own sign-in sentence ("Sign in to follow sellers", "Sign in to save.") as the public Install prompt words it. */
export const installFromSignIn = (text: string): string => text.replace(/^Sign in to /, 'Install Adulis to ').replace(/\.$/, '')

/** What a public page cannot do without an account, and the sentence the Install prompt opens with. Nothing is created by any of them. */
export type InstallAction = 'like' | 'save' | 'follow' | 'chat' | 'cart' | 'open'
const PHRASE: Record<InstallAction, (what: string) => string> = {
  like: what => `like ${what}`,
  save: what => `save ${what}`,
  follow: what => `follow ${what}`,
  chat: what => `chat with ${what}`,
  cart: what => `add ${what} to your Cart`,
  open: what => `open ${what}`,
}
export const installMessage = (action: InstallAction, what: string): string => `Install Adulis to ${PHRASE[action](what)}`
