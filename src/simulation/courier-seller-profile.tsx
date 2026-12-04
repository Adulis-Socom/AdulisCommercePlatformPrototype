// COURIER-UX-02 (FR-041): a Seller's public-style profile seen from the Courier app's Pools. Only PUBLIC Seller information (the same effective records and
// the one public/private rule, sellerPublicFacts, the Buyer and the Storefront use): logo, cover, About, area, business type, owner name only when the Seller
// shows it, and its Buyer-visible Products and Scenes as read-only thumbnails. No Follow, Message, Cart or Buyer navigation, no Seller staff control, no
// team or contact data. The Courier's own relationship with this Seller and its actions come from the simulation store (relationships.ts) below it.
import type { ReactNode } from 'react'
import { buyerVisibleProductsAt, formatMonthYear, initials, isBuyerVisiblePostAt, liveSellerPostsAt, liveSellerProductsAt, onAdulisSince, type ProductId, type SellerId } from '../demo-data'
import { LIVE_PRODUCTS, LIVE_POSTS, LIVE_SELLERS, livePhoto, liveScenePhoto, liveSellerCover, liveSellerLogo } from '../demo-data/live'
import { useWorkspace } from '../seller-workspace'
import { sellerPublicFacts } from '../seller-profile'
import { Pic } from '../sections/ShellHelpers'

const MAX_TILES = 6

/** The public part of the profile. `children` is the Courier's relationship panel. */
export function CourierSellerProfile({ sellerId, onBack, children }: { sellerId: string; onBack: () => void; children: ReactNode }) {
  useWorkspace() // re-render when the Seller edits its public profile (LIVE_SELLERS is published by the workspace provider)
  const id = sellerId as SellerId
  const s = LIVE_SELLERS[id]
  const active = (s.lifecycle ?? 'ACTIVE') === 'ACTIVE'
  const visible = new Set(buyerVisibleProductsAt())
  const products = active ? liveSellerProductsAt(id).filter(p => visible.has(p)) : []
  const scenes = active ? liveSellerPostsAt(id).filter(p => isBuyerVisiblePostAt(p)) : []
  const facts: [string, string][] = [
    ['Category', s.category],
    ...sellerPublicFacts(s),
    ['Based in', [s.area, s.city].filter(Boolean).join(', ') || '—'],
    ['On Adulis since', formatMonthYear(onAdulisSince(id))],
  ]
  return (
    <div data-courier-seller-profile={sellerId}>
      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        <button type="button" onClick={onBack} aria-label="Back to Pools" data-profile-back className="flex h-11 min-w-11 items-center justify-center rounded-full bg-surface-raised px-3 text-sm font-semibold text-text-secondary">‹ Pools</button>
        <span className="truncate text-sm font-semibold">Seller profile</span>
      </div>
      <div className="relative h-28 overflow-hidden bg-brand-muted" data-profile-cover><Pic src={liveSellerCover(id)} alt="" /></div>
      <div className="px-4">
        <span className="relative -mt-8 flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border-2 border-surface bg-brand-muted font-display text-xl font-bold text-brand-dark" data-profile-logo><Pic src={liveSellerLogo(id)} alt={`${s.name} logo`}>{initials(s.name)}</Pic></span>
        <h2 className="mt-2 font-display text-xl font-semibold leading-tight" data-profile-name>{s.name}</h2>
        <p className="text-xs text-text-muted">{s.handle} · <span className="font-mono">{sellerId}</span></p>
        {!active && <p data-profile-not-public className="mt-3 rounded-lg bg-surface-raised p-2.5 text-xs text-text-secondary">This store is {s.lifecycle?.toLowerCase()}: it is not public, so its Products and Scenes are not shown.</p>}
        <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-text-muted">About</h3>
        <p className="mt-1 text-sm leading-relaxed text-text-secondary" data-profile-about>{s.bio || 'No description yet.'}</p>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs" data-profile-facts>
          {facts.map(([k, v]) => <div key={k} className="contents"><dt className="text-text-muted">{k}</dt><dd className="font-semibold text-text-secondary">{v}</dd></div>)}
        </dl>
        <div className="mt-4">{children}</div>
        {active && <Tiles title="Products" total={products.length} items={products.slice(0, MAX_TILES).map(p => ({ id: p, label: LIVE_PRODUCTS[p].name, src: livePhoto(p as ProductId) }))} kind="product" />}
        {active && <Tiles title="Scenes" total={scenes.length} items={scenes.slice(0, MAX_TILES).map(p => ({ id: p, label: LIVE_POSTS[p].title, src: liveScenePhoto(p) }))} kind="scene" />}
        <p className="mb-6 mt-4 text-[11px] text-text-muted">Public information only, as Buyers see it. Seller contact details, team and private notes are not shared with Couriers.</p>
      </div>
    </div>
  )
}

function Tiles({ title, total, items, kind }: { title: string; total: number; items: { id: string; label: string; src?: string }[]; kind: string }) {
  return (
    <section className="mt-4" data-profile-tiles={kind}>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted">{title} · {total}</h3>
      {total === 0 ? <p className="mt-1 text-xs text-text-muted">None public right now.</p> : (
        <ul className="mt-2 grid grid-cols-3 gap-2">{items.map(t => (
          <li key={t.id} data-profile-tile={t.id} className="overflow-hidden rounded-lg bg-surface-raised">
            <div className="flex aspect-square items-center justify-center bg-brand-muted text-xs font-bold text-brand-dark"><Pic src={t.src} alt={t.label}>{initials(t.label)}</Pic></div>
            <div className="truncate px-1.5 py-1 text-[10px] font-semibold">{t.label}</div>
          </li>
        ))}</ul>
      )}
      {total > items.length && <p className="mt-1 text-[11px] text-text-muted">and {total - items.length} more</p>}
    </section>
  )
}
