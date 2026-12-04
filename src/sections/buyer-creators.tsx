// CRE-DISCOVERY-01 (Batch 29G): Creator and Promotion discovery INSIDE the Buyer app (MobileBuyer.tsx), so the ordinary Mobile Buyer and the public browser
// Buyer (the same app, WEB-PARITY-01) show one presentation. Public Creator profile, Promotion detail, the Promotion card used by Search / Following /
// Collections, the For You attribution and the prototype-only For You experiment switch. Every screen reads ONE public rule (src/creator/discovery.ts over
// `statusOf(...).public`), at every render, so a Promotion that becomes Private, expires or is restricted turns into the safe unavailable state at once.
// Engagement (follow, like, save) is decided by the Buyer app (account actions: a Guest gets the sign-in / Install prompt and nothing changes); these
// components only call back. Registered destinations open the existing Buyer screens; external businesses get an explicit outbound-contact warning.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '../components/ui/Button'
import { newInteractionId, useCreators } from '../creator/store'
import { creatorImageUrl } from '../creator/data'
import { LABEL_TEXT, creatorBySlug, onReferral, promotionBySlug, promotionLabel, publicProfilePromotions, publicPromotion, type PublicPromotion, type ReferralSeam, type ReferralStep } from '../creator/discovery'
import { isSafeOutboundUrl } from '../creator/rules'
import { REASON_TEXT, REPORT_REASONS, type ReportReason, type ReportTarget } from '../creator/moderation'
import { mediaMode } from '../creator/media-check'
import { PROVIDER_LABEL, linksOf } from '../creator/admission'
import type { CreatorProfile } from '../creator/types'
import { LIVE_SELLERS } from '../demo-data/live'
import type { Moment, ProductId, SellerId, ShoppablePostId } from '../demo-data'
import { CreatorBadge } from './creator-application'
import { Portrait } from './creator-mode'
import { DISCLOSURE_LABEL } from './creator-promotion-editor'
import { UnavailableView } from './storefront-public'
// Circular on purpose (as AdulisLogo): MobileBuyer renders these screens, and they reuse its own primitives so the presentation stays the Buyer's.
import { BottomSheet, Header, IconButton, Placeholder, PostRow, ProductRow, SectionLabel, SellerRow } from './MobileBuyer'

export const sellerName = (id: string) => LIVE_SELLERS[id as SellerId]?.name ?? 'Seller'
const businessOf = (x: PublicPromotion) => (x.revision.registered ? sellerName(x.revision.registered.seller_id) : x.revision.external?.business_name ?? '')
/** The Promotion's first image, or its labelled placeholder (a missing file keeps the initials placeholder: never a Seller photo, CRE-DATA-01). */
const firstImage = (x: PublicPromotion) => [...x.revision.images].sort((a, b) => a.ordinal - b.ordinal)[0]

function LabelChip({ x }: { x: PublicPromotion }) {
  const store = useCreators()!
  const label = promotionLabel(store.state, x.promotion, x.revision)
  return <span data-promotion-label={label} className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${label === 'EXTERNAL_BUSINESS' ? 'bg-warning-bg text-warning' : 'bg-brand-muted text-brand-dark'}`}>{LABEL_TEXT[label]}</span>
}

/** A Promotion as a typed result / feed / Collection card: image, title, Creator, business and its relationship label (ADU-PROM-01 p.8). */
export function PromotionCard({ x, onOpen, footer }: { x: PublicPromotion; onOpen: () => void; footer?: ReactNode }) {
  const img = firstImage(x)
  return (
    <div data-promotion-card={x.promotion.promotion_id} className="min-w-0">
      <button type="button" onClick={onOpen} className="flex w-full gap-3 rounded-xl bg-surface-raised p-2 text-left">
        <Placeholder label={img?.alt ?? x.revision.title} initialsOf={x.revision.title} photo={img ? creatorImageUrl(img.asset_id, 'thumb') ?? undefined : undefined} className="h-20 w-20 flex-shrink-0 rounded-lg" />
        <span className="min-w-0 flex-1 py-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-text">Creator Promotion</span>
          <span className="mt-1 block break-words text-sm font-semibold">{x.revision.title}</span>
          <span className="block text-xs text-text-muted">{x.creator.display_name} · {businessOf(x)}</span>
          <span className="mt-1 block"><LabelChip x={x} /></span>
        </span>
      </button>
      {footer}
    </div>
  )
}

/** A Creator as a typed Search result. */
export function CreatorRow({ creator, onOpen }: { creator: CreatorProfile; onOpen: () => void }) {
  return (
    <button type="button" data-creator-result={creator.public_slug} onClick={onOpen} className="flex w-full items-center gap-3 rounded-xl bg-surface-raised p-3 text-left">
      <Portrait creator={creator} size="sm" />
      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{creator.display_name}</span><span className="block text-xs text-text-muted">Creator · {creator.handle}</span></span>
      <span className="text-xs font-semibold text-brand-text">View</span>
    </button>
  )
}

/** A Promotion saved in a Collection: the card while it is public, otherwise a tombstone that names nothing (no title, photo or contact: ADU-CRE-01 p.7). */
export function SavedPromotion({ id, onOpen, remove }: { id: string; onOpen: (x: PublicPromotion) => void; remove: (label: string) => ReactNode }) {
  const store = useCreators()
  const x = store ? publicPromotion(store.state, store.world, id) : undefined
  if (!x) return <div data-card="unavailable" data-saved-promotion={id} data-available="false" className="min-w-0 rounded-xl bg-surface-raised p-3"><div role="status" className="text-xs text-text-muted">Saved Promotion · no longer available</div>{remove('unavailable Promotion')}</div>
  return <div data-saved-promotion={id} data-available="true"><PromotionCard x={x} onOpen={() => onOpen(x)} footer={remove(x.revision.title)} /></div>
}

/** A followed Creator's Promotion in the Following channel (a typed item between Seller Scenes); nothing once it stops being public. */
export function FollowingPromotion({ id, onOpen }: { id: string; onOpen: (x: PublicPromotion) => void }) {
  const store = useCreators()
  const x = store ? publicPromotion(store.state, store.world, id) : undefined
  return x ? <div data-following-item="promotion" className="bg-surface px-3 py-3"><PromotionCard x={x} onOpen={() => onOpen(x)} /></div> : null
}

/** SAVED-FIX-01: a saved Promotion's public record and first photo (thumbnail) for the Saved mosaic and Recently saved; undefined once it is not public (no leak). */
export function useSavedPromotion() {
  const store = useCreators()
  return (id: string) => {
    const x = store ? publicPromotion(store.state, store.world, id) : undefined
    if (!x) return undefined
    const img = firstImage(x)
    return { x, title: x.revision.title, photo: img ? creatorImageUrl(img.asset_id, 'thumb') ?? undefined : undefined }
  }
}

/** What a saved Promotion is called (Save sheet, Saved tiles), without leaking anything once it is not public. */
export function usePromotionTitle() {
  const store = useCreators()
  return (id: string) => (store && publicPromotion(store.state, store.world, id)?.revision.title) || 'Unavailable Promotion'
}

// ---------- Report a Creator or a Promotion (CRE-OPS-01; ADU-PROM-01 p.9) ----------
export interface CreatorReportTarget { target_type: ReportTarget; target_id: string; subject: string }
/** The signed-in Buyer's report (the Buyer app gates it: Guests get the sign-in sheet, public visitors the Install prompt). The moderation layer decides. */
export function CreatorReportSheet({ target, account, onClose }: { target: CreatorReportTarget; account: string; onClose: () => void }) {
  const store = useCreators()!
  const [reason, setReason] = useState<ReportReason | ''>('')
  const [details, setDetails] = useState('')
  const [done, setDone] = useState<{ ok: boolean; message: string } | null>(null)
  const submit = () => { if (reason) { const r = store.act({ type: 'REPORT', role: 'BUYER', actor: account, target_type: target.target_type, target_id: target.target_id, reason, details }); setDone({ ok: r.ok, message: r.message }) } }
  return (
    <BottomSheet title={target.target_type === 'PROMOTION' ? 'Report Promotion' : 'Report Creator'} onClose={onClose}>
      {dismiss => done ? (
        <div className="py-2" data-report-result={done.ok ? 'ok' : 'refused'} role="status">
          <p className="font-display text-lg font-semibold">{done.ok ? 'Report submitted' : 'Not submitted'}</p>
          <p className="mt-1 text-sm text-text-secondary">{done.message}</p>
          <Button variant="tertiary" onClick={dismiss} style={{ marginTop: 12 }}>Done</Button>
        </div>
      ) : (
        <div data-creator-report={target.target_type}>
          <p className="text-xs text-text-muted">{target.subject} · Reports are confidential: the Creator never learns who reported.</p>
          <div className="mt-3 flex flex-col gap-2">{REPORT_REASONS.BUYER[target.target_type].map(v => <button key={v} type="button" data-report-reason={v} aria-pressed={reason === v} onClick={() => setReason(v)} className={`rounded-xl border p-3 text-left text-sm font-semibold ${reason === v ? 'border-brand bg-brand-muted' : 'border-border'}`}>{REASON_TEXT[v]}</button>)}</div>
          <label className="mt-3 block text-xs font-semibold text-text-secondary">What is wrong? (optional)
            <textarea rows={2} maxLength={300} value={details} onChange={e => setDetails(e.target.value)} className="mt-1 block w-full rounded-xl border border-border bg-surface p-2 text-sm text-text-primary" />
          </label>
          <Button disabled={!reason} onClick={submit} data-report-submit style={{ width: '100%', marginTop: 12 }}>Submit report</Button>
        </div>
      )}
    </BottomSheet>
  )
}

// ---------- public Creator profile (ADU-CRE-01 p.7) ----------
export function CreatorProfileView({ slug, following, onFollow, onBack, onShare, onReport, onPromotion, onHome, onSearch }: {
  slug: string; following: boolean; onFollow: (creator: CreatorProfile) => void; onBack: () => void; onShare: (creator: CreatorProfile) => void
  onReport: (target: CreatorReportTarget) => void
  onPromotion: (x: PublicPromotion) => void; onHome: () => void; onSearch: () => void
}) {
  const store = useCreators()
  const creator = store ? creatorBySlug(store.state, slug) : undefined
  if (!store || !creator) return <><Header title="Creator" onBack={onBack} /><UnavailableView onHome={onHome} onSearch={onSearch} /></>
  const promotions = publicProfilePromotions(store.state, store.world, creator)
  const links = linksOf(store.state, creator.creator_id).filter(l => l.status === 'VERIFIED')
  return (
    <>
      <Header title="Creator" onBack={onBack} trailing={<IconButton label="Share Creator profile" onClick={() => onShare(creator)}>⤴</IconButton>} />
      <div data-creator-profile={creator.public_slug} className="flex-1 overflow-y-auto p-4">
        <div className="flex items-center gap-4">
          <Portrait creator={creator} size="lg" />
          <div className="min-w-0">
            <h1 className="break-words font-display text-2xl font-semibold">{creator.display_name}</h1>
            <div className="text-sm text-text-muted">Creator · {creator.handle}</div>
          </div>
        </div>
        <div className="mt-3"><CreatorBadge /></div>
        {creator.bio && <p className="mt-3 text-sm leading-relaxed text-text-secondary">{creator.bio}</p>}
        {links.length > 0 && <p data-creator-links className="mt-2 text-xs text-text-muted">{links.map(l => `${PROVIDER_LABEL[l.provider]} ${l.handle}`).join(' · ')} · verified (simulated)</p>}
        <Button size="sm" variant={following ? 'secondary' : 'primary'} aria-pressed={following} data-follow-creator={following ? 'on' : 'off'} onClick={() => onFollow(creator)} style={{ marginTop: 12 }}>{following ? 'Following' : 'Follow'}</Button>
        <Button size="sm" variant="tertiary" data-report-creator onClick={() => onReport({ target_type: 'CREATOR_PROFILE', target_id: creator.creator_id, subject: creator.display_name })} style={{ marginTop: 12, marginLeft: 8 }}>Report</Button>
        <SectionLabel>Promotions</SectionLabel>
        {promotions.length === 0
          ? <p role="status" className="rounded-xl bg-surface-raised p-4 text-sm text-text-secondary">No public Promotions right now.</p>
          : <div data-creator-promotions className="flex flex-col gap-2">{promotions.map(x => <div key={x.promotion.promotion_id}>{x.promotion.pin_rank !== null && <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-text-muted">Pinned</span>}<PromotionCard x={x} onOpen={() => onPromotion(x)} /></div>)}</div>}
        <p className="mt-6 text-[11px] leading-relaxed text-text-muted">Creators recommend; Sellers sell. There is no Creator chat or Creator review on Adulis.</p>
      </div>
    </>
  )
}

// ---------- Promotion detail (ADU-CRE-01 p.7, ADU-PROM-01 p.9) ----------
export type OutboundAction = 'PHONE' | 'WEBSITE' | 'SOCIAL' | 'ADDRESS' | 'ORIGINAL_POST'
const PHONE = /^\+\d[\d ]{7,17}$/
export function PromotionDetailView({ slug, at, liked, saved, onLike, onSave, onShare, onReport, onBack, onCreator, onProduct, onScene, onSeller, onAskSeller, onOutbound, onHome, onSearch }: {
  slug: string; at: Moment; liked: boolean; saved: boolean
  onLike: (x: PublicPromotion) => void; onSave: (x: PublicPromotion) => void; onShare: (x: PublicPromotion) => void; onReport: (target: CreatorReportTarget) => void; onBack: () => void; onCreator: (x: PublicPromotion) => void
  onProduct: (x: PublicPromotion, id: ProductId) => void; onScene: (x: PublicPromotion, id: ShoppablePostId) => void; onSeller: (x: PublicPromotion, id: SellerId) => void; onAskSeller: (x: PublicPromotion, id: SellerId) => void
  /** An explicit external action the Buyer confirmed (29H records it for the Creator only, never as a registered Seller referral). */
  onOutbound: (x: PublicPromotion, action: OutboundAction) => void
  onHome: () => void; onSearch: () => void
}) {
  const store = useCreators()
  const x = store ? promotionBySlug(store.state, store.world, slug) : undefined
  const [photo, setPhoto] = useState(0)
  const [failed, setFailed] = useState<string[]>([]) // photos whose file did not load: the caption then says so (labelled placeholder)
  // STAB-005 (IR-088, BLK-PRES-C4): every fixture contact and source link is fictional (.invalid / .example hosts, demo numbers). The sheet keeps the warning
  // and the confirmed tap is still measured, but nothing is dialled or opened: `go` is only a flag for "this action has a target to confirm".
  const [outbound, setOutbound] = useState<{ action: OutboundAction; label: string; go: boolean; text: string; done?: boolean } | null>(null)
  if (!x) return <><Header title="Promotion" onBack={onBack} /><UnavailableView onHome={onHome} onSearch={onSearch} /></>
  const images = [...x.revision.images].sort((a, b) => a.ordinal - b.ordinal)
  const shown = images[Math.min(photo, images.length - 1)]
  const r = x.revision.registered, ext = x.revision.external
  const src = x.revision.source
  return (
    <>
      <Header title="Promotion" onBack={onBack} />
      <div data-promotion-detail={x.promotion.public_slug} data-promotion-id={x.promotion.promotion_id} className="flex-1 overflow-y-auto">
        <div role="group" aria-roledescription="carousel" aria-label={`${x.revision.title}: photos`} className="relative">
          <Placeholder label={shown.alt} initialsOf={x.revision.title} photo={creatorImageUrl(shown.asset_id) ?? undefined} onFail={() => setFailed(f => (f.includes(shown.asset_id) ? f : [...f, shown.asset_id]))} className="aspect-[4/5] w-full text-3xl" />
          <span className="absolute bottom-3 left-3 rounded-full bg-black/60 px-2 py-1 text-[10px] font-semibold text-white" data-photo-position>Photo {photo + 1} of {images.length}{creatorImageUrl(shown.asset_id) && !failed.includes(shown.asset_id) ? '' : mediaMode() === 'DEMO_PLACEHOLDER' ? ' · photo not available · demo placeholder: the file is not on this device' : ' · photo not available'}</span>
          {images.length > 1 && <div className="absolute bottom-2 right-2 flex gap-1">
            <IconButton dark label="Previous photo" onClick={() => setPhoto(p => (p + images.length - 1) % images.length)}>‹</IconButton>
            <IconButton dark label="Next photo" onClick={() => setPhoto(p => (p + 1) % images.length)}>›</IconButton>
          </div>}
        </div>
        <div className="p-4">
          <h1 className="break-words font-display text-2xl font-semibold">{x.revision.title}</h1>
          <button type="button" data-open-creator onClick={() => onCreator(x)} className="mt-2 flex min-h-11 items-center gap-2 text-left">
            <Portrait creator={x.creator} size="sm" />
            <span><span className="block text-sm font-semibold">{x.creator.display_name}</span><span className="block text-xs text-text-muted">Creator · {x.creator.handle}</span></span>
          </button>
          <div className="mt-2 flex flex-wrap items-center gap-2"><LabelChip x={x} /><span data-disclosure={x.revision.disclosure} className="text-xs text-text-secondary">Disclosure: {DISCLOSURE_LABEL[x.revision.disclosure]}</span></div>
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-text-secondary">{x.revision.description}</p>
          {src.availability === 'AVAILABLE' && isSafeOutboundUrl(src.url)
            ? <button type="button" data-original-post onClick={() => setOutbound({ action: 'ORIGINAL_POST', label: `Original post on ${PROVIDER_LABEL[src.provider]}`, go: true, text: src.url })} className="mt-2 min-h-11 text-xs font-semibold text-brand-text underline">Original post on {PROVIDER_LABEL[src.provider]}</button>
            : <p data-original-post="unavailable" className="mt-2 text-xs text-text-muted">Original post unavailable</p>}
          <div role="group" aria-label="Promotion actions" className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant={liked ? 'secondary' : 'tertiary'} aria-pressed={liked} data-like-promotion={liked ? 'on' : 'off'} onClick={() => onLike(x)}>{liked ? 'Liked' : 'Like'}</Button>
            <Button size="sm" variant={saved ? 'secondary' : 'tertiary'} aria-pressed={saved} data-save-promotion={saved ? 'on' : 'off'} onClick={() => onSave(x)}>{saved ? 'Saved' : 'Save'}</Button>
            <Button size="sm" variant="tertiary" data-share-promotion onClick={() => onShare(x)}>Share</Button>
            <Button size="sm" variant="tertiary" data-report-promotion onClick={() => onReport({ target_type: 'PROMOTION', target_id: x.promotion.promotion_id, subject: x.revision.title })}>Report</Button>
          </div>

          {r && (
            <div data-registered-destination={r.seller_id}>
              <SectionLabel>Shop at {sellerName(r.seller_id)}</SectionLabel>
              <SellerRow sellerId={r.seller_id as SellerId} at={at} onClick={() => onSeller(x, r.seller_id as SellerId)} />
              <div className="mt-2 flex flex-col gap-2">
                {r.targets.map(t => <div key={`${t.type}:${t.id}`} data-target={`${t.type}:${t.id}`}>{t.type === 'PRODUCT' ? <ProductRow productId={t.id as ProductId} onClick={() => onProduct(x, t.id as ProductId)} /> : <PostRow postId={t.id as ShoppablePostId} onClick={() => onScene(x, t.id as ShoppablePostId)} />}</div>)}
              </div>
              <Button variant="secondary" data-ask-seller onClick={() => onAskSeller(x, r.seller_id as SellerId)} style={{ width: '100%', marginTop: 12 }}>Ask {sellerName(r.seller_id)}</Button>
              <p className="mt-2 text-[11px] leading-relaxed text-text-muted">You buy from {sellerName(r.seller_id)} on Adulis, at the Seller's current price and stock. The Creator is not a party to the sale.</p>
            </div>
          )}
          {ext && (
            <div data-external-business className="mt-6 rounded-2xl border border-warning/30 bg-warning-bg p-4">
              <div className="font-display text-lg font-semibold">{ext.business_name}</div>
              <p data-external-label className="mt-1 text-sm font-semibold text-warning">Seller doesn't have an account on Adulis.</p>
              <p className="mt-1 text-xs leading-relaxed text-text-secondary">Contact happens outside Adulis, at your discretion: no Cart, chat, Order or Adulis review is available for this business.</p>
              <div className="mt-3 flex flex-col gap-2">
                {ext.phones.filter(p => PHONE.test(p)).map(p => <Button key={p} size="sm" variant="secondary" data-outbound="PHONE" onClick={() => setOutbound({ action: 'PHONE', label: `Call ${ext.business_name}`, go: true, text: p })}>Call {p}</Button>)}
                {ext.website && isSafeOutboundUrl(ext.website) && <Button size="sm" variant="secondary" data-outbound="WEBSITE" onClick={() => setOutbound({ action: 'WEBSITE', label: 'Open website', go: true, text: ext.website! })}>Website</Button>}
                {ext.social_links.filter(isSafeOutboundUrl).map(u => <Button key={u} size="sm" variant="secondary" data-outbound="SOCIAL" onClick={() => setOutbound({ action: 'SOCIAL', label: 'Open social page', go: true, text: u })}>{new URL(u).hostname}</Button>)}
                {/* The address has no link to confirm: revealing it is the explicit action (counted for the Creator only, CRE-ATTR-01). */}
                {ext.address && <Button size="sm" variant="secondary" data-outbound="ADDRESS" onClick={() => { setOutbound({ action: 'ADDRESS', label: 'Address', go: false, text: ext.address! }); onOutbound(x, 'ADDRESS') }}>Address</Button>}
              </div>
            </div>
          )}
        </div>
      </div>
      {outbound && (
        <BottomSheet title={outbound.label} onClose={() => setOutbound(null)}>
          {dismiss => (
            <div data-outbound-warning={outbound.action}>
              <p className="text-sm font-semibold text-warning">{outbound.action === 'ORIGINAL_POST' ? `You are leaving Adulis for ${PROVIDER_LABEL[src.provider]}.` : `You are leaving Adulis. ${ext?.business_name ?? 'This business'} doesn't have an account on Adulis.`}</p>
              <p className="mt-2 text-xs leading-relaxed text-text-secondary">{outbound.action === 'ORIGINAL_POST' ? 'The original post opens on its own platform. Adulis does not embed or play it.' : 'Adulis cannot verify this business, protect a payment or help with an order made outside Adulis. Never share a code or pay in advance to someone you do not know.'}</p>
              <p className="mt-3 break-all rounded-xl bg-surface-raised p-3 font-mono text-xs text-text-primary" data-outbound-target>{outbound.text}</p>
              {outbound.go && <p className="mt-2 text-[11px] leading-relaxed text-text-muted" data-outbound-fictional>Demo contact: fictional and not reachable. In this prototype the step is simulated: nothing is dialled or opened.</p>}
              {outbound.done && <p role="status" data-outbound-simulated={outbound.action} className="mt-3 rounded-xl bg-info-bg p-3 text-xs font-semibold text-text-primary">Simulated: {outbound.action === 'PHONE' ? 'no call was placed' : 'nothing was opened'}. You are still on Adulis.</p>}
              <div className="mt-4 flex flex-col gap-2">
                {outbound.go && !outbound.done && <Button data-outbound-go onClick={() => { onOutbound(x, outbound.action); setOutbound({ ...outbound, done: true }) }}>{outbound.action === 'PHONE' ? 'Call (simulated)' : 'Continue (simulated)'}</Button>}
                <Button variant="tertiary" onClick={dismiss}>{outbound.go && !outbound.done ? 'Stay on Adulis' : 'Done'}</Button>
              </div>
            </div>
          )}
        </BottomSheet>
      )}
    </>
  )
}

// ---------- For You (prototype experiment, disabled by default) ----------
/** The distinct Creator attribution on a canonical Seller Scene unit; it opens the Promotion. The Scene below stays the feed unit (ADU-PROM-01 p.8). */
export function ForYouAttribution({ promotionId, onOpen, onSeen }: { promotionId: string; onOpen: (x: PublicPromotion) => void; onSeen?: (id: string) => void }) {
  const store = useCreators()
  const x = store ? publicPromotion(store.state, store.world, promotionId) : undefined
  // CRE-ATTR-01: a delivered (rendered) attribution is NOT an impression. A qualified placement impression = at least half of it visible, once per
  // placement instance (CPD-083: an illustrative threshold; ATTR-D03 leaves the real dwell/viewport policy OPEN).
  const ref = useRef<HTMLDivElement>(null)
  const [id] = useState(() => newInteractionId('PI'))
  const visible = !!x
  useEffect(() => {
    const el = ref.current
    if (!el || !visible || !onSeen || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(entries => { if (entries.some(e => e.intersectionRatio >= 0.5)) { onSeen(id); io.disconnect() } }, { threshold: 0.5 })
    io.observe(el)
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, id])
  if (!x) return null
  return (
    <div ref={ref} data-fyp-placement={promotionId} className="flex items-center gap-2 border-t border-border bg-surface px-4 py-2">
      <span className="min-w-0 flex-1 truncate text-xs text-text-secondary"><span className="font-semibold text-text-primary">Creator Promotion</span> · {x.creator.display_name} features this Scene</span>
      <button type="button" onClick={() => onOpen(x)} className="min-h-9 flex-shrink-0 rounded-full border border-border px-3 text-xs font-semibold text-brand-text">View Promotion</button>
    </div>
  )
}
// ---------- CRE-ATTR-01: one measured screen instance ----------
type TrackStep = { kind: 'SELLER_ARRIVED'; seller_id: string } | { kind: 'PROMOTION_VIEWED'; promotion_id: string } | { kind: 'PROFILE_VIEWED'; creator_id: string }
/**
 * Reports a profile visit, a Promotion detail view or a Seller arrival ONCE per mounted screen instance. The id is fixed at mount, so React's development
 * double effect (or any retry of the same instance) is a DUPLICATE, while a genuine repeat visit (a new mount) counts again (ADU-ATTR-01 p.10).
 */
export function ReferralTrack({ context, step, viewer }: { context: ReferralSeam | null; step: TrackStep; viewer?: string }) {
  const [id] = useState(() => newInteractionId(step.kind === 'SELLER_ARRIVED' ? 'SV' : 'V'))
  useEffect(() => { onReferral(context, { ...step, id } as ReferralStep, viewer) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

/** Prototype control (ordinary Mobile Buyer toolbar only, never the public browser): the unresolved For You placement experiment, off by default (CPD-074). */
export function ForYouExperimentSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-secondary" title="Unresolved policy experiment (ADU-PROM-01 PROM-D05), not approved ranking">
      <input type="checkbox" data-fyp-experiment checked={on} onChange={e => onChange(e.target.checked)} className="h-4 w-4" />
      <span>For You Creator placement (experiment)</span>
    </label>
  )
}
