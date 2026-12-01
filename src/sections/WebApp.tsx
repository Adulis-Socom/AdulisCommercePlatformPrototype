// WEB-FIX-01 (FR-017): the Adulis Web App, the public Buyer browsing experience in an ordinary responsive browser layout (no simulated phone).
//
// A visitor has no account, so nothing here reads or writes one: Home shows the non-personalised public feed (public-web-feed.ts), Search is the Buyer's own
// index and ranking, a Seller's profile, Scene exploration and Product page are the Storefront's own screens (SellerStorefront.tsx, PublicSellerPage), and
// every account action (Like, Save, Follow, Chat, Add to Cart, notifications) opens the contextual "Install Adulis to ..." prompt and changes nothing.
// There is no account selector, Guest/Signed-in switch or other prototype control inside it; the prototype shell around it stays.
//
// The route is the address (`?surface=web&view=...`, see src/public-web.ts): App.tsx keeps it in sync with the History API for this surface only, so a
// refresh reopens the same page and Back/Forward walk the pages. This component is controlled: it renders `link` and asks App to navigate.
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { AdulisLogo } from '../App'
import { isLegacy } from '../marketplace/registry'
import { useStory } from '../StoryClock'
import { useWorkspace } from '../seller-workspace'
import { useSim } from '../simulation/store'
import { buyerVisibleSellers, currentPrice, formatEtb, type ProductId, type SellerId, type ShoppablePostId } from '../demo-data'
import { LIVE_POSTS, LIVE_PRODUCTS, LIVE_SELLERS } from '../demo-data/live'
import { publicHomeFeed } from '../public-web-feed'
import { installMessage, publicUrl, resolveWebRoute, type PublicLink } from '../public-web'
import { InstallPrompt, PublicSearch, PublicShareSheet, UnavailableView } from './storefront-public'
import { EditorialContents, resolveView } from './editorial-discovery'
import { PublicSellerPage, ownerOf, type WebSellerNav, type WebSellerRoute } from './SellerStorefront'

const SCENE_BACKGROUNDS = [
  'linear-gradient(135deg, #C2622D 0%, #943F1A 100%)',
  'linear-gradient(135deg, #4A7C59 0%, #2D5940 100%)',
  'linear-gradient(135deg, #7A5C3A 0%, #4A3420 100%)',
]
const TILE_BACKGROUNDS = [
  'linear-gradient(135deg, #F5EBE0 0%, #E8D5BE 100%)',
  'linear-gradient(135deg, #F7E8C8 0%, #E8CC88 100%)',
  'linear-gradient(135deg, #E8F0E8 0%, #C8DCC8 100%)',
  'linear-gradient(135deg, #F0EDE8 0%, #E0D8CC 100%)',
]
const ICON_BUTTON: CSSProperties = { width: 40, height: 40, borderRadius: '50%', border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }

const W = (link: Omit<PublicLink, 'surface'>): PublicLink => ({ surface: 'web', ...link })

export default function WebApp({ link, onNavigate, onOpenStorefront }: {
  link?: PublicLink
  /** Move to another page: pushes a history entry, or replaces the current one (a refinement of the same page, such as typing in Search). */
  onNavigate: (link: PublicLink, replace?: boolean) => void
  onOpenStorefront: (seller: SellerId) => void
}) {
  const story = useStory()
  const at = story.moment
  useWorkspace() // re-render when the effective records change, as every surface that reads them does
  if (!isLegacy) useSim() // eslint-disable-line react-hooks/rules-of-hooks -- isLegacy is a module constant
  const route = resolveWebRoute(link)
  const [prompt, setPrompt] = useState<string | null>(null)
  const [sharing, setSharing] = useState(false)
  const page = useRef<HTMLDivElement>(null)
  // A new page opens at its top; typing in Search (same page) does not.
  const pageKey = route.kind === 'search' ? 'search' : JSON.stringify(route)
  useEffect(() => { page.current?.scrollTo(0, 0) }, [pageKey])

  const go = (next: PublicLink, replace = false) => { setPrompt(null); setSharing(false); onNavigate(next, replace) }
  const nav: WebSellerNav = {
    toProduct: (seller, product) => go(W({ view: 'product', seller, product })),
    toScene: (seller, scene, product) => go(W({ view: 'scene', seller, scene, ...(product ? { product } : {}) }), !!product),
    toSeller: seller => go(W({ view: 'seller', seller })),
    toSearch: () => go(W({ view: 'search' })),
    toHome: () => go(W({ view: 'home' })),
    toStorefront: onOpenStorefront,
    install: (message = 'Open this in the Adulis app') => setPrompt(message),
    share: () => setSharing(true),
  }
  const toCollection = (id: string) => go(W({ view: 'collection', collection: id }))
  const search = (q: string) => go(W({ view: 'search', ...(q.trim() ? { q } : {}) }), route.kind === 'search')
  const searching = route.kind === 'search' ? route.q : ''

  // The Seller a record page belongs to: named by the link or the record's owner, and only ever a public (Active) Seller's.
  const named = route.kind === 'seller' ? route.seller : route.kind === 'scene' || route.kind === 'product' ? (route.seller ?? ownerOf({ surface: 'web', scene: route.kind === 'scene' ? route.scene : undefined, product: route.product })) : undefined
  const seller = named && buyerVisibleSellers().includes(named as SellerId) ? (named as SellerId) : undefined
  const sellerRoute: WebSellerRoute | undefined = route.kind === 'seller' ? { kind: 'seller' } : route.kind === 'product' ? { kind: 'product', product: route.product } : route.kind === 'scene' ? { kind: 'scene', scene: route.scene, product: route.product } : undefined

  const column = (children: React.ReactNode) => (
    <div data-web-column style={{ width: '100%', maxWidth: 760, height: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', background: 'var(--color-surface)', boxShadow: '0 0 0 1px var(--color-border)' }}>{children}</div>
  )

  return (
    <div className="web-app" data-web-app data-web-view={route.kind} style={{ position: 'relative', height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--color-background)', color: 'var(--color-text-primary)' }}>
      <header className="web-header" data-web-header style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', background: 'var(--color-surface)', borderBottom: '1px solid var(--color-border)', flexShrink: 0 }}>
        <button onClick={nav.toHome} aria-label="Adulis Home" data-adulis-home style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'transparent', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--color-text-primary)', flexShrink: 0 }}>
          <AdulisLogo size={28} />
          <span className="web-wordmark" style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 18 }}>Adulis</span>
        </button>
        <form role="search" onSubmit={e => { e.preventDefault(); if (route.kind !== 'search') nav.toSearch() }} style={{ flex: 1, minWidth: 0, maxWidth: 560 }}>
          <input aria-label="Search Adulis" type="search" value={searching} onChange={e => search(e.target.value)} placeholder="Search Products, Scenes, Sellers" style={{ width: '100%', boxSizing: 'border-box', border: '1px solid var(--color-border)', borderRadius: 999, background: 'var(--color-surface-raised)', padding: '10px 16px', fontSize: 14, color: 'var(--color-text-primary)' }} />
        </form>
        <button aria-label="Notifications" onClick={() => setPrompt(installMessage('open', 'your notifications'))} style={{ ...ICON_BUTTON, marginLeft: 'auto' }}>
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M4 13h10l-1.2-1.6V8a3.8 3.8 0 00-7.6 0v3.4L4 13zM7.5 15.2a1.6 1.6 0 003 0" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <button aria-label="Cart" onClick={() => setPrompt(installMessage('open', 'your Cart'))} style={ICON_BUTTON}>
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M2 3h2l1.6 7.6h7.6L15 5.6H5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /><circle cx="7" cy="14" r="1.1" fill="currentColor" /><circle cx="12.4" cy="14" r="1.1" fill="currentColor" /></svg>
        </button>
      </header>

      <div ref={page} data-web-page style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        {route.kind === 'home' && <Home at={at} nav={nav} />}
        {route.kind === 'search' && column(
          <PublicSearch at={at} query={route.q} onQuery={q => search(q)}
            onCollection={toCollection} onProduct={(owner, id) => nav.toProduct(owner, id)} onScene={(owner, id) => nav.toScene(owner, id)} onSeller={id => nav.toSeller(id)} />,
        )}
        {route.kind === 'collection' && (resolveView(route.collection, at) ? column(
          <EditorialContents at={at} viewId={route.collection} backLabel="Back to Search" onBack={nav.toSearch}
            onProduct={id => nav.toProduct(LIVE_PRODUCTS[id].seller, id)} onScene={id => nav.toScene(LIVE_POSTS[id].seller, id)} />,
        ) : column(<UnavailableView onHome={nav.toHome} onSearch={nav.toSearch} />))}
        {sellerRoute && seller && column(<PublicSellerPage key={pageKey} seller={seller} route={sellerRoute} nav={nav} />)}
        {(route.kind === 'unavailable' || (sellerRoute && !seller)) && column(<UnavailableView onHome={nav.toHome} onSearch={nav.toSearch} />)}
      </div>

      {prompt !== null && <InstallPrompt message={prompt} onClose={() => setPrompt(null)} />}
      {sharing && <PublicShareSheet title="this page" url={publicUrl(link ?? W({ view: 'home' }), location)} onClose={() => setSharing(false)} />}
    </div>
  )
}

/** Public Home: the non-personalised feed of eligible published Scenes and Products of public Sellers. */
function Home({ at, nav }: { at: Parameters<typeof publicHomeFeed>[0]; nav: WebSellerNav }) {
  const feed = publicHomeFeed(at)
  return (
    <div data-web-home style={{ maxWidth: 1100, margin: '0 auto', padding: '24px 16px 56px' }}>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 700, margin: '0 0 6px', lineHeight: 1.2 }}>Discover on Adulis</h1>
      <p style={{ fontSize: 14, color: 'var(--color-text-muted)', margin: '0 0 24px', lineHeight: 1.5, maxWidth: 640 }}>Scenes and Products from Sellers on Adulis. Anyone can browse; liking, saving, following, chatting and buying happen in the Adulis app.</p>

      <section aria-label="Scenes" data-home-scenes style={{ marginBottom: 32 }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 700, margin: '0 0 12px' }}>Scenes</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(240px, 100%), 1fr))', gap: 12 }}>
          {feed.scenes.map((id, index) => <HomeScene key={id} id={id} index={index} onOpen={() => nav.toScene(LIVE_POSTS[id].seller, id)} />)}
        </div>
      </section>

      <section aria-label="Products" data-home-products>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 700, margin: '0 0 12px' }}>Products</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(170px, 100%), 1fr))', gap: 12 }}>
          {feed.products.map((id, index) => <HomeProduct key={id} id={id} index={index} onOpen={() => nav.toProduct(LIVE_PRODUCTS[id].seller, id)} />)}
        </div>
      </section>
    </div>
  )
}

function HomeScene({ id, index, onOpen }: { id: ShoppablePostId; index: number; onOpen: () => void }) {
  const post = LIVE_POSTS[id]
  const tagged = post.tags.length
  return (
    <button onClick={onOpen} aria-label={`Scene: ${post.title}`} data-home-scene={id} style={{ display: 'block', width: '100%', height: 240, position: 'relative', padding: 0, border: 'none', borderRadius: 16, overflow: 'hidden', textAlign: 'left', cursor: 'pointer', background: SCENE_BACKGROUNDS[index % SCENE_BACKGROUNDS.length] }}>
      <span style={{ position: 'absolute', top: 10, left: 10, fontSize: 9, fontWeight: 700, letterSpacing: '0.08em', background: tagged ? 'var(--color-brand)' : 'rgba(0,0,0,0.45)', color: tagged ? 'var(--color-on-brand)' : '#fff', padding: '3px 8px', borderRadius: 999, textTransform: 'uppercase', fontFamily: 'var(--font-mono)' }}>{tagged ? `${tagged} product${tagged === 1 ? '' : 's'} tagged` : 'Scene'}</span>
      {!isLegacy && post.positioned === false && <span style={{ position: 'absolute', top: '45%', left: 0, right: 0, textAlign: 'center', fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.8)' }}>Photo pending</span>}
      <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '28px 12px 10px', background: 'linear-gradient(to top, rgba(0,0,0,0.6) 0%, transparent 100%)' }}>
        <span style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#fff', lineHeight: 1.3 }}>{post.title}</span>
        <span style={{ display: 'block', marginTop: 2, fontSize: 11, color: 'rgba(255,255,255,0.88)' }}>{LIVE_SELLERS[post.seller].name}</span>
      </span>
    </button>
  )
}

function HomeProduct({ id, index, onOpen }: { id: ProductId; index: number; onOpen: () => void }) {
  const product = LIVE_PRODUCTS[id]
  return (
    <button onClick={onOpen} data-home-product={id} style={{ display: 'block', width: '100%', padding: 0, textAlign: 'left', cursor: 'pointer', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 14, overflow: 'hidden', color: 'var(--color-text-primary)' }}>
      <div style={{ height: 120, background: TILE_BACKGROUNDS[index % TILE_BACKGROUNDS.length] }} />
      <div style={{ padding: '10px 10px 12px' }}>
        <p style={{ fontSize: 13, fontWeight: 600, margin: '0 0 3px', lineHeight: 1.3 }}>{product.name}</p>
        <p style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--color-brand-text)', margin: '0 0 3px' }}>{formatEtb(currentPrice(id))}{product.availability === 'Out of Stock' ? ' · Out of Stock' : ''}</p>
        <p style={{ fontSize: 11, color: 'var(--color-text-muted)', margin: 0 }}>{LIVE_SELLERS[product.seller].name}</p>
      </div>
    </button>
  )
}
