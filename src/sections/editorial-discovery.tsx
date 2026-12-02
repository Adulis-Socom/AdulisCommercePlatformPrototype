// DISCOVERY-001 (FR-020): the Search landing and the collection pages, shared by the Buyer app's Search (a signed-in Buyer: personalised, with recent searches)
// and the public Web App / Storefront Search (a visitor or Guest: the same registry in its fixed, non-personalised order, no recent searches, nothing stored).
// It reads the effective records through the editorial registry and the ranking module; it owns no state beyond what its host passes in, and every
// account action stays with the host. Tailwind, like the Buyer app it lives beside.
import { useState } from 'react'
import { activeDiscount, buyerVisiblePostsAt, buyerVisibleProductsAt, currentPrice, formatEtb, type Moment, type ProductId, type ShoppablePostId } from '../demo-data'
import { LIVE_POSTS, LIVE_PRODUCTS, LIVE_SELLERS, livePhoto, liveScenePhoto } from '../demo-data/live'
import { TAXONOMY } from '../demo-data/taxonomy'
import { isLegacy } from '../marketplace/registry'
import { COLLECTION_BY_ID, categoryCounts, categoryMembers, collectionMembers, coverUrl, EDITORIAL_COVER_STATUS, type CollectionMembers } from '../editorial/collections'
import { featuredCollection, mixedDiscovery, orderedCollections, type DiscoverySignals } from '../discovery/rank'
import { publicHomeFeed } from '../public-web-feed'
import { usePhoto } from './ShellHelpers'

/** A collection or category page's id: `ADCOL-07` or `CAT-fashion`. */
export const categoryViewId = (major: string) => `CAT-${major}`

export interface DiscoveryView { id: string; title: string; blurb: string; rule: string; kind: 'collection' | 'category'; members: CollectionMembers }
/** What a collection or category id opens, resolved at `at`; undefined for an id that is neither. */
export function resolveView(id: string | null | undefined, at: Moment): DiscoveryView | undefined {
  if (!id) return undefined
  const collection = COLLECTION_BY_ID[id]
  if (collection) return { id, kind: 'collection', title: collection.title, blurb: collection.blurb, rule: collection.rule, members: collectionMembers(id, at) }
  const major = id.startsWith('CAT-') ? TAXONOMY.find(m => m.id === id.slice(4)) : undefined
  if (!major) return undefined
  return { id, kind: 'category', title: major.name, blurb: `Everything on Adulis in ${major.name}.`, rule: `Every Product Buyers can see in ${major.name} right now, and the Scenes that tag any of them. Out-of-stock Products stay, labelled and last.`, members: categoryMembers(major.id, at) }
}

const initialsOf = (text: string) => text.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('')
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

// ---------- tiles ----------

/** A collection's cover: the supplied picture when one is named in the registry and loads, else a member's own photo (only if one really exists), else a labelled placeholder. */
function Cover({ id, title, at, className, featured }: { id: string; title: string; at: Moment; className: string; featured?: boolean }) {
  // Candidates in order; one that fails to load (supplied photographs are absent on a clean checkout) is skipped, none left = the placeholder.
  const [failed, setFailed] = useState<readonly string[]>([])
  const members = id.startsWith('ADCOL-') ? collectionMembers(id, at) : { products: [], scenes: [] }
  const provisional = members.products.map(p => livePhoto(p)).find(Boolean) ?? members.scenes.map(s => liveScenePhoto(s)).find(Boolean)
  const src = [coverUrl(id, featured ? 'full' : 'thumb'), provisional].find(s => s && !failed.includes(s))
  if (src) return <img src={src} alt="" onError={() => setFailed(f => [...f, src])} className={`object-cover ${className}`} />
  return (
    <div data-cover-placeholder={EDITORIAL_COVER_STATUS} aria-hidden="true" className={`flex flex-col items-center justify-center gap-1 bg-gradient-to-br from-brand-muted to-surface-raised font-display font-bold text-brand-dark ${className}`}>
      <span className="text-2xl">{initialsOf(title)}</span>
      <span className="font-sans text-[9px] font-semibold uppercase tracking-wider text-text-muted">Cover pending</span>
    </div>
  )
}

function CollectionTile({ id, title, blurb, count, at, featured, onOpen }: { id: string; title: string; blurb: string; count: number; at: Moment; featured?: boolean; onOpen: () => void }) {
  return (
    <button onClick={onOpen} data-collection={id} {...(featured ? { 'data-featured-collection': id } : {})} aria-label={`${title}, ${count ? plural(count, 'item') : 'no items right now'}`}
      className={`block overflow-hidden rounded-xl border border-border bg-surface text-left ${featured ? 'w-full' : 'w-36 flex-shrink-0'}`}>
      <Cover id={id} title={title} at={at} featured={featured} className={`w-full ${featured ? 'h-40' : 'h-24'}`} />
      <span className="block px-3 pb-3 pt-2">
        <span className={`block font-display font-semibold leading-snug text-text-primary ${featured ? 'text-lg' : 'text-sm'}`}>{title}</span>
        <span className={`mt-0.5 block text-text-muted ${featured ? 'text-xs leading-relaxed' : 'line-clamp-2 text-[11px] leading-snug'}`}>{blurb}</span>
        <span className="mt-1 block text-[11px] font-semibold text-brand-text">{count ? plural(count, 'item') : 'No items right now'}</span>
      </span>
    </button>
  )
}

export function ProductTile({ id, onOpen, attr = 'data-collection-product' }: { id: ProductId; onOpen: () => void; attr?: string }) {
  const product = LIVE_PRODUCTS[id]
  const out = product.availability === 'Out of Stock'
  const [photo, failed] = usePhoto(livePhoto(id))
  return (
    <button onClick={onOpen} {...{ [attr]: id }} className={`block w-full min-w-0 overflow-hidden rounded-xl border border-border bg-surface text-left ${out ? 'opacity-70' : ''}`}>
      {photo ? <img src={photo} alt={product.name} loading="lazy" onError={failed} className="aspect-[4/5] w-full object-cover" />
        : <div role="img" aria-label={product.name} className="flex aspect-[4/5] w-full items-center justify-center bg-surface-raised font-display text-2xl font-bold text-text-muted">{initialsOf(product.name)}</div>}
      <span className="block px-2.5 pb-2.5 pt-2">
        <span className="block break-words text-xs font-semibold leading-snug text-text-primary">{product.name}</span>
        <span className="mt-0.5 block font-mono text-xs text-brand-text">
          {formatEtb(currentPrice(id))}{activeDiscount(id) && <span className="ml-1 font-sans font-normal text-text-muted line-through"><span className="sr-only">Regular price </span>{formatEtb(product.price)}</span>}
        </span>
        <span className="mt-0.5 block text-[11px] text-text-muted">{out ? 'Currently unavailable' : product.availability === 'Low Stock' ? 'Low stock' : LIVE_SELLERS[product.seller].name}</span>
      </span>
    </button>
  )
}

export function SceneTile({ id, onOpen, attr = 'data-collection-scene' }: { id: ShoppablePostId; onOpen: () => void; attr?: string }) {
  const post = LIVE_POSTS[id]
  const [photo, failed] = usePhoto(liveScenePhoto(id))
  return (
    <button onClick={onOpen} aria-label={`Scene: ${post.title}`} {...{ [attr]: id }} className="relative block w-full min-w-0 overflow-hidden rounded-xl text-left">
      {photo ? <img src={photo} alt="" loading="lazy" onError={failed} className="aspect-[4/5] w-full object-cover" />
        : <div aria-hidden="true" className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-1 bg-gradient-to-br from-[#6B5444] to-[#2E2520] font-display text-2xl font-bold text-white/25">{initialsOf(post.title)}{!isLegacy && post.positioned === false && <span className="font-sans text-[10px] font-semibold uppercase tracking-wider text-white/75">Photo pending</span>}</div>}
      <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">{post.tags.length === 0 ? 'Scene' : plural(post.tags.length, 'product') + ' tagged'}</span>
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2.5 pb-2 pt-8">
        <span className="block break-words text-xs font-semibold leading-snug text-white">{post.title}</span>
        <span className="block text-[11px] text-white/85">{LIVE_SELLERS[post.seller].name}</span>
      </span>
    </button>
  )
}

const GRID = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(140px, 100%), 1fr))', gap: 12 } as const
const Heading = ({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) => (
  <div className="mb-3 mt-7 flex items-end justify-between gap-3"><h2 className="font-display text-lg font-semibold text-text-primary">{children}</h2>{action}</div>
)

// ---------- landing ----------

export function EditorialLanding({ at, viewer, recent, onPickRecent, onRemoveRecent, onClearRecent, onView, onProduct, onScene, extra }: {
  at: Moment
  /** The signed-in Buyer's signals; null = Guest or public visitor (fixed order, no recent searches). */
  viewer: DiscoverySignals | null
  /** Recent searches of the signed-in Buyer; omitted or empty = the section is not shown. */
  recent?: readonly string[]
  onPickRecent?: (q: string) => void; onRemoveRecent?: (q: string) => void; onClearRecent?: () => void
  onView: (id: string) => void
  onProduct: (id: ProductId) => void
  onScene: (id: ShoppablePostId) => void
  /** Prototype-only controls of the host (the Buyer app's zero-result example). */
  extra?: React.ReactNode
}) {
  const ordered = orderedCollections(viewer, at)
  const featuredId = featuredCollection(viewer, at)
  const row = ordered.filter(r => r.id !== featuredId)
  const categories = categoryCounts(at)
  // Mixed discovery: the Buyer's top Scenes and Products alternating; a visitor gets the public Home feed (non-personalised, one per Seller in turn).
  const feed = publicHomeFeed(at, 24)
  const available = (viewer ? buyerVisibleProductsAt(at) : feed.products).filter(id => LIVE_PRODUCTS[id].availability !== 'Out of Stock')
  const mixed = mixedDiscovery(at, viewer, viewer ? buyerVisiblePostsAt(at) : feed.scenes, available, 8)
  return (
    <div data-search-landing data-personalised={viewer ? 'yes' : 'no'} className="flex-1 overflow-y-auto px-4 pb-8 pt-4">
      <h1 className="font-display text-2xl font-semibold text-text-primary">What are you looking for?</h1>
      <p className="mt-1 text-sm text-text-muted">Search Products, Scenes and Sellers, or start from a collection.</p>

      {recent && recent.length > 0 && (
        <section aria-label="Recent searches" data-recent-searches>
          <Heading action={<button onClick={onClearRecent} className="text-xs font-semibold text-brand-text underline">Clear all</button>}>Recent searches</Heading>
          <ul className="flex flex-wrap gap-2">
            {recent.map(q => (
              <li key={q} className="flex items-center overflow-hidden rounded-full border border-border bg-surface">
                <button onClick={() => onPickRecent?.(q)} data-recent-search={q} className="min-h-9 py-1.5 pl-3 pr-1.5 text-xs font-semibold text-text-secondary">{q}</button>
                <button onClick={() => onRemoveRecent?.(q)} aria-label={`Remove recent search ${q}`} className="min-h-9 min-w-9 pr-1 text-sm text-text-muted">×</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {featuredId && (
        <section aria-label="Featured collection" data-featured>
          <Heading>Featured collection</Heading>
          <CollectionTile id={featuredId} featured at={at} title={COLLECTION_BY_ID[featuredId].title} blurb={COLLECTION_BY_ID[featuredId].blurb} count={ordered.find(r => r.id === featuredId)?.count ?? 0} onOpen={() => onView(featuredId)} />
        </section>
      )}

      <section aria-label={viewer ? 'Collections for you' : 'Collections'} data-collections-row>
        <Heading>{viewer ? 'Collections for you' : 'Collections'}</Heading>
        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2" role="list">
          {row.map(r => (
            <div role="listitem" key={r.id} className="flex-shrink-0">
              <CollectionTile id={r.id} at={at} title={COLLECTION_BY_ID[r.id].title} blurb={COLLECTION_BY_ID[r.id].blurb} count={r.count} onOpen={() => onView(r.id)} />
            </div>
          ))}
        </div>
      </section>

      <section aria-label="Browse by category" data-categories>
        <Heading>Browse by category</Heading>
        {categories.length === 0 ? <p className="text-sm text-text-muted">No categories have Products right now.</p> : (
          <div role="list" className="grid grid-cols-3 gap-2">
            {categories.map(c => (
              <div role="listitem" key={c.id}>
                <button onClick={() => onView(categoryViewId(c.id))} data-category={c.id} className="flex min-h-16 w-full flex-col items-start justify-center rounded-xl border border-border bg-surface-raised px-3 py-2 text-left">
                  <span className="text-sm font-semibold text-text-primary">{TAXONOMY.find(m => m.id === c.id)?.name ?? c.id}</span>
                  <span className="text-[11px] text-text-muted">{plural(c.products, 'Product')}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section aria-label="Discover" data-discover>
        <Heading>{viewer ? 'Picked for you' : 'Discover on Adulis'}</Heading>
        {mixed.length === 0 ? <p className="text-sm text-text-muted">Nothing to show right now.</p> : (
          <div style={GRID} role="list">
            {mixed.map(m => (
              <div role="listitem" key={`${m.kind}:${m.id}`} className="min-w-0">
                {m.kind === 'scene' ? <SceneTile id={m.id as ShoppablePostId} attr="data-discover-scene" onOpen={() => onScene(m.id as ShoppablePostId)} /> : <ProductTile id={m.id as ProductId} attr="data-discover-product" onOpen={() => onProduct(m.id as ProductId)} />}
              </div>
            ))}
          </div>
        )}
      </section>
      {extra}
    </div>
  )
}

// ---------- collection / category page ----------

export function EditorialContents({ at, viewId, onBack, backLabel = 'Back', onProduct, onScene }: {
  at: Moment; viewId: string; onBack: () => void; backLabel?: string
  onProduct: (id: ProductId) => void; onScene: (id: ShoppablePostId) => void
}) {
  const view = resolveView(viewId, at)
  const members = view?.members
  const total = members ? members.products.length + members.scenes.length : 0
  return (
    <div data-collection-page={viewId} className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-13 flex-shrink-0 items-center gap-3 border-b border-border bg-surface px-4">
        <button aria-label={backLabel} onClick={onBack} className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-surface-raised text-lg text-text-secondary">‹</button>
        <h1 className="flex-1 truncate font-display text-lg font-semibold text-text-primary">{view?.title ?? 'Collection'}</h1>
      </div>
      <div className="flex-1 overflow-y-auto px-4 pb-8 pt-4">
        {!view ? <p role="status" className="rounded-xl bg-surface-raised p-4 text-sm text-text-secondary">This collection is not available.</p> : (
          <>
            <p className="text-sm text-text-secondary">{view.blurb}</p>
            <p data-collection-count className="mt-1 text-xs font-semibold text-text-muted">{plural(members!.products.length, 'Product')} · {plural(members!.scenes.length, 'Scene')}</p>
            <details className="mt-2 text-xs text-text-muted"><summary className="cursor-pointer font-semibold text-brand-text">How this is chosen</summary><p data-collection-rule className="mt-1 leading-relaxed">{view.rule}</p></details>
            {total === 0 && <p role="status" data-collection-empty className="mt-5 rounded-xl bg-surface-raised p-4 text-sm text-text-secondary">Nothing matches this collection right now. It fills in as Sellers publish and discount Products; nothing is shown in its place.</p>}
            {members!.scenes.length > 0 && (
              <section aria-label="Scenes" data-collection-scenes><Heading>Scenes</Heading>
                <div style={GRID} role="list">{members!.scenes.map(id => <div role="listitem" key={id} className="min-w-0"><SceneTile id={id} onOpen={() => onScene(id)} /></div>)}</div>
              </section>
            )}
            {members!.products.length > 0 && (
              <section aria-label="Products" data-collection-products><Heading>Products</Heading>
                <div style={GRID} role="list">{members!.products.map(id => <div role="listitem" key={id} className="min-w-0"><ProductTile id={id} onOpen={() => onProduct(id)} /></div>)}</div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  )
}

