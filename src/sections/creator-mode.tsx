// CRE-MOBILE-01 (Batch 29E): Creator mode, the fourth ordinary Mobile App acting context (ADU-CRE-01 p.3, p.6). The SAME ordinary Account switches into
// it from its existing account experience (Buyer You tab, Seller Companion profile menu); there is no second login. Offered only to an Account whose
// Creator profile is APPROVED, or SUSPENDED (read-only, with a notice). Four tabs: Home, Promotions, Analytics, You. No Creator Console, inbox, DMs,
// comments, Stories, entertainment posts, Reels or follower-growth tools; no Orders, payment, revenue or commission content (Creator mode shows in the
// current MVP, FDA-131). Every control calls the shared action layer (admission.ts, promotions.ts) through the Creator store; nothing is decided here.
// Marketplace dataset only (the legacy dataset has no Creator data).
import { useState, type ReactNode } from 'react'
import { Button } from '../components/ui/Button'
import { Textarea } from '../components/ui/Input'
import { useCreators } from '../creator/store'
import { creatorOf, linksOf, currentPolicy, PROVIDER_LABEL } from '../creator/admission'
import { pinned, profileOrder, promotionsOf, revisionOf, statusOf, REASON_LABEL, type CreatorAction } from '../creator/promotions'
import { creatorCan } from '../creator/rules'
import { creatorNotices } from '../creator/notices'
import { CREATOR_DATA, creatorImageUrl } from '../creator/data'
import { accountBuyerId, requestBuyerAccount } from '../creator/accounts'
import { DISCLOSURES, PROMOTION_STATES, type CreatorProfile, type CreatorState, type Disclosure, type Promotion, type PromotionImage, type PromotionState, type Provider } from '../creator/types'
import { LIVE_POSTS, LIVE_PRODUCTS } from '../demo-data/live'
import { liveSellerPostsAt, liveSellerProductsAt } from '../demo-data/derived'
import type { SellerId } from '../demo-data/records/sellers'
import { isoAt } from '../simulation/clock'
import { INDEX, OPERATIONS } from '../marketplace/import'
import { setSelectedSeller } from '../selected-seller'
import { companionActions } from '../companion-session'
import { initials } from '../demo-data'
import { BottomNav, IconChart, IconGrid, IconHome, IconUser, PhoneFrame, usePhoto } from './ShellHelpers'
import { CreatorApplication, CreatorBadge, HandleEditor, STATE_LABEL, SimulatedAuthorization, Result } from './creator-application'
import { DISCLOSURE_LABEL, PromotionEditor } from './creator-promotion-editor'
// Circular on purpose (render time only): the analytics tab reads PROMOTION_STATE_LABEL from this file.
import { CreatorAnalytics, ReferralOverview } from './creator-analytics'
import { addDays, coverage } from '../creator/reports'
import { checkCreatorMedia, mediaMode, mediaSummary, setMediaMode, type MediaMode } from '../creator/media-check'

type Tab = 'home' | 'promotions' | 'analytics' | 'you'
export interface ModeSwitch { key: 'buyer' | 'seller'; label: string; go: () => void }
type Msg = { ok: boolean; text: string } | null

export const PROMOTION_STATE_LABEL: Record<PromotionState, string> = { DRAFT: 'Draft', PENDING_SELLER: 'Waiting for Seller', SCHEDULED: 'Scheduled', ACTIVE: 'Active', PRIVATE: 'Private', EXPIRED: 'Expired', RESTRICTED: 'Restricted', ARCHIVED: 'Archived' }
const STATE_TONE: Record<PromotionState, string> = { DRAFT: 'bg-surface-raised text-text-secondary', PENDING_SELLER: 'bg-info-bg text-info', SCHEDULED: 'bg-info-bg text-info', ACTIVE: 'bg-success-bg text-success', PRIVATE: 'bg-warning-bg text-warning', EXPIRED: 'bg-surface-raised text-text-muted', RESTRICTED: 'bg-danger-bg text-danger', ARCHIVED: 'bg-surface-raised text-text-muted' }
/** Kept distinct wherever a Promotion is shown (ADU-PROM-01 p.4, p.10): never imply an official partnership without Seller confirmation. */
export const CONSENT_LABEL: Record<string, string> = { OFFICIAL_PARTNERSHIP: 'Official partnership', INDEPENDENT_RECOMMENDATION: 'Independent recommendation', SELF_PROMOTION: 'Self-promotion' }
const DECISION_LABEL: Record<string, string> = { APPROVED: 'approved', DECLINED: 'declined', REVOCATION_REQUESTED: 'revocation requested by the Seller (Adulis reviews it)', REVOKED: 'revoked', WITHDRAWN: 'withdrawn' }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** Market-local (Africa/Addis_Ababa, +03:00) dates exactly as recorded; the prototype never reads the device clock or time zone. */
const day = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`
const dayTime = (iso: string) => `${day(iso)}, ${iso.slice(11, 16)} EAT`
const fmt = (n: number) => n.toLocaleString('en-US')
const sellerName = (id: string) => INDEX.seller.get(id)?.name ?? id

/** The Creator profile that may enter Creator mode: APPROVED, or SUSPENDED (read-only). Pre-approval and closed profiles get the application only. */
export const modeCreator = (creators: readonly CreatorProfile[], account: string | undefined) => {
  const c = account ? creators.find(x => x.account_id === account) : undefined
  return c && (c.state === 'APPROVED' || c.state === 'SUSPENDED') ? c : undefined
}
/** Whether this ordinary Account is offered Creator mode (false on the legacy dataset). */
export function useCreatorModeAvailable(account: string | undefined): boolean {
  const store = useCreators()
  return !!store && !!modeCreator(store.state.creators, account)
}

/** The phone in Creator mode, for whichever surface the Account switched from. */
export function CreatorPhone({ account, label, switches, toolbar }: { account: string; label: string; switches: ModeSwitch[]; toolbar?: ReactNode }) {
  const store = useCreators()
  return (
    <PhoneFrame label={label} clock={isoAt(store?.state.now ?? 0).slice(11, 16)} toolbar={toolbar}>
      <CreatorApp account={account} switches={switches} />
    </PhoneFrame>
  )
}

export function CreatorApp({ account, switches }: { account: string; switches: ModeSwitch[] }) {
  const store = useCreators()
  const [tab, setTab] = useState<Tab>('home')
  if (!store) return null
  const creator = modeCreator(store.state.creators, account)
  if (!creator) return <ModeBoundary account={account} switches={switches} />
  const suspended = creator.state === 'SUSPENDED'
  const titles: Record<Tab, string> = { home: 'Home', promotions: 'Promotions', analytics: 'Analytics', you: 'You' }
  return (
    <div className="relative flex flex-1 flex-col overflow-hidden" data-creator-mode={creator.state} data-creator-id={creator.creator_id} data-creator-tab={tab}>
      <header className="flex h-14 flex-shrink-0 items-center justify-between gap-2 border-b border-border px-4">
        <h1 className="font-display text-xl font-semibold">{titles[tab]}</h1>
        <span className="truncate rounded-full bg-brand-muted px-2.5 py-1 text-[11px] font-semibold text-brand-dark">Creator mode · {creator.handle}</span>
      </header>
      <div className="flex-1 overflow-y-auto p-4">
        {suspended && <p role="status" data-creator-suspended className="mb-4 rounded-xl bg-danger-bg p-3 text-xs leading-relaxed text-text-primary">Your Creator profile is suspended. Your Promotions and public profile are hidden from Buyers and you can't change them. Your Buyer and Seller accounts are not affected.</p>}
        {tab === 'home' && <HomeTab creator={creator} onTab={setTab} />}
        {tab === 'promotions' && <PromotionsTab account={account} creator={creator} />}
        {tab === 'analytics' && <CreatorAnalytics creator={creator} />}
        {tab === 'you' && <YouTab account={account} creator={creator} switches={switches} />}
      </div>
      <BottomNav
        items={[
          { key: 'home', label: 'Home', icon: <IconHome size={22} /> },
          { key: 'promotions', label: 'Promotions', icon: <IconGrid size={22} /> },
          { key: 'analytics', label: 'Analytics', icon: <IconChart size={22} /> },
          { key: 'you', label: 'You', icon: <IconUser size={22} /> },
        ]}
        active={tab}
        onSelect={key => setTab(key as Tab)}
      />
    </div>
  )
}

const BOUNDARY: Partial<Record<CreatorState, string>> = {
  DRAFT: 'Your Creator application is a draft. Finish and submit it; Creator mode opens after Adulis approves it.',
  PENDING_REVIEW: 'Your application is waiting for Adulis review. Creator mode opens once a Founder Operator approves it; nothing is public until then.',
  NEEDS_INFORMATION: 'Adulis asked for more information. Reply in your application and submit a new revision; Creator mode opens after approval.',
  REJECTED: 'This application was not approved. You can prepare and submit a new revision in your application.',
  CLOSED: 'This Account\'s Creator profile is closed. Your Buyer and Seller accounts are not affected.',
}
/**
 * CRE-UX-02 (FR-047): the access boundary for an Account whose Creator profile cannot enter Creator mode (pre-approval, rejected, closed). It explains the
 * state and opens the Account's own application (the same screen as the Buyer You tab); it grants nothing: every action is re-checked by the action layer.
 */
function ModeBoundary({ account, switches }: { account: string; switches: ModeSwitch[] }) {
  const store = useCreators()!
  const [open, setOpen] = useState(false)
  const c = creatorOf(store.state, account)
  if (open && c) return (
    <div className="relative flex flex-1 flex-col overflow-hidden" data-creator-mode="application" data-creator-state={c.state}>
      <header className="flex h-14 flex-shrink-0 items-center gap-2 border-b border-border px-2">
        <button type="button" onClick={() => setOpen(false)} className="min-h-11 px-2 text-sm font-semibold text-text-secondary" data-application-back>Back</button>
        <h1 className="font-display text-lg font-semibold">Creator application</h1>
      </header>
      <CreatorApplication account={account} name={c.display_name} handle={c.handle} />
    </div>
  )
  return (
    <div className="flex flex-1 flex-col justify-center gap-3 p-6 text-center" data-creator-mode="unavailable" data-creator-state={c?.state ?? 'none'}>
      <h2 className="font-display text-xl font-semibold">Creator mode is not available</h2>
      <p className="text-sm leading-relaxed text-text-secondary">{c ? BOUNDARY[c.state] ?? `This Account's Creator profile is ${STATE_LABEL[c.state].toLowerCase()}.` : 'This Account has no Creator profile. Apply from the Buyer You tab.'}</p>
      {c && c.state !== 'CLOSED' && <Button onClick={() => setOpen(true)} data-open-application>Open Creator application</Button>}
      {switches.map(m => <Button key={m.key} variant="secondary" onClick={m.go} data-mode-switch={m.key}>Switch to {m.label}</Button>)}
    </div>
  )
}

/** The same Account's Seller context, only for an Account that holds a Seller's OWNERSHIP relationship (Nahom / DS-19): independent permissions. */
export function sellerSwitch(account: string, onNavigate?: (section: string) => void): ModeSwitch[] {
  const owner = OPERATIONS.team_members.find(m => m.account_id === account && m.relationship_type === 'OWNERSHIP')
  return owner && onNavigate ? [{ key: 'seller', label: `Seller mode · ${sellerName(owner.seller_id)}`, go: () => { setSelectedSeller(owner.seller_id); companionActions.actAs(owner.seller_id, owner.member_id); onNavigate('06-seller-companion') } }] : []
}

function Label({ children }: { children: ReactNode }) {
  return <h2 className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wider text-text-muted first:mt-0">{children}</h2>
}
export function Portrait({ creator, size }: { creator: CreatorProfile; size: 'xs' | 'sm' | 'lg' }) {
  // The founder's Creator portrait (creatorImageUrl: a validated local file) fills the circle; without the file, or when it fails to load, the labelled initials
  // placeholder stays. Never a Seller photograph. `data-creator-portrait` says what is really shown.
  const [shown, failed] = usePhoto(creatorImageUrl(creator.portrait_asset_id, 'thumb') ?? undefined)
  return (
    <span data-creator-portrait={shown ? 'photo' : 'placeholder'} className={`flex flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-muted font-display font-bold text-brand-dark ${size === 'lg' ? 'h-20 w-20 text-2xl' : size === 'xs' ? 'h-9 w-9 text-xs' : 'h-14 w-14 text-lg'}`}>
      {shown ? <img src={shown} alt={`${creator.display_name}, portrait`} decoding="async" onError={failed} data-photo className="h-full w-full object-cover" /> : <span role="img" aria-label={`${creator.display_name}: portrait not available`}>{initials(creator.display_name)}</span>}
    </span>
  )
}
/** A Promotion's first Creator photo (thumbnail) in a list row, or its labelled initials placeholder (no file, or it failed to load). */
export function PromotionThumb({ images, title, className }: { images: readonly PromotionImage[]; title: string; className: string }) {
  const first = [...images].sort((a, b) => a.ordinal - b.ordinal)[0]
  const [shown, failed] = usePhoto(first ? creatorImageUrl(first.asset_id, 'thumb') ?? undefined : undefined)
  return shown
    ? <img src={shown} alt={first.alt} loading="lazy" decoding="async" onError={failed} data-photo className={`flex-shrink-0 object-cover ${className}`} />
    : <span role="img" aria-label={`${title}: photo not available`} data-photo-placeholder className={`flex flex-shrink-0 items-center justify-center bg-brand-muted font-display font-bold text-brand-dark ${className}`}>{initials(title)}</span>
}

/**
 * STAB-005 (prototype setting, FDS): which media rule Promotion publication uses on this device. Demo placeholder mode keeps the committed metadata and
 * labels missing photos; strict mode requires every photo file to be found by a real request (404 = unavailable). Never changes a Promotion record.
 */
function MediaCheckPanel() {
  useCreators() // re-render with the store (it follows media-check changes)
  const mode = mediaMode(), m = mediaSummary()
  const found = !m.checked ? 'Photo files not checked on this device yet.' : m.checking ? `Checking ${m.planned} Promotion photo files…` : `${m.present} of ${m.planned} Promotion photo files found on this device${m.absent ? `; ${m.absent} missing` : ''}.`
  return (
    <section data-media-check={mode} className="mb-3 rounded-xl border border-border bg-surface p-3 text-xs">
      <label className="flex flex-col gap-1 font-semibold text-text-secondary">
        <span>Photo readiness (prototype setting)</span>
        <select data-media-mode value={mode} onChange={e => setMediaMode(e.target.value as MediaMode)} className="h-10 rounded-lg border border-border bg-surface px-2 text-sm text-text-primary">
          <option value="DEMO_PLACEHOLDER">Demo placeholder mode: files may be absent</option>
          <option value="STRICT">Strict: publish only with photo files present</option>
        </select>
      </label>
      <p className="mt-2 leading-relaxed text-text-secondary" data-media-note>{mode === 'DEMO_PLACEHOLDER'
        ? 'Demo placeholder mode: Promotions follow the recorded photo metadata. A photo whose file is not on this device shows a labelled placeholder; nothing claims the file exists.'
        : 'Strict: a Promotion is public only while every one of its photo files is actually served (checked by a request; a missing file keeps it Private with "Promotion photos are not ready"). Switching back changes nothing permanently.'}</p>
      <p className="mt-1 text-text-muted" data-media-found={m.checked && !m.checking ? `${m.present}/${m.planned}` : 'unchecked'}>{found}</p>
      <button type="button" data-media-recheck onClick={() => void checkCreatorMedia()} className="mt-2 min-h-9 rounded-lg border border-border px-2.5 font-semibold">Check photo files now</button>
    </section>
  )
}

// ---------- Home ----------
function HomeTab({ creator, onTab }: { creator: CreatorProfile; onTab: (t: Tab) => void }) {
  const store = useCreators()!
  const { state, world } = store
  const [msg, setMsg] = useState<Msg>(null)
  const [claim, setClaim] = useState<string | null>(null)
  const run = (a: CreatorAction) => { const r = store.act(a); setMsg({ ok: r.ok, text: r.message }) }
  const canAct = creatorCan(creator.account_id, creator, 'PUBLISH_PROMOTION').allowed
  const promos = promotionsOf(state, creator.creator_id)
  // PROM-002: the Sellers' decisions and revocations with their reasons (copy-only carried records are not new decisions).
  const decisions = state.consents.filter(c => c.creator_id === creator.creator_id && !c.carried_from && (c.status === 'DECLINED' || c.status === 'REVOKED' || c.status === 'REVOCATION_REQUESTED' || (c.status === 'APPROVED' && c.decided_at)))
    .sort((a, b) => Date.parse(b.decided_at ?? b.requested_at) - Date.parse(a.decided_at ?? a.requested_at) || b.consent_id.localeCompare(a.consent_id)).slice(0, 8)
  const claims = state.claims.filter(k => promos.some(p => p.promotion_id === k.promotion_id))
  const status = new Map(promos.map(p => [p.promotion_id, statusOf(state, world, p)]))
  const title = (p: Promotion) => revisionOf(state, p)?.title ?? p.promotion_id
  const pending = state.consents.filter(c => c.creator_id === creator.creator_id && c.status === 'REQUESTED')
  const scheduled = promos.filter(p => status.get(p.promotion_id)!.state === 'SCHEDULED').sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at))
  const issues = [
    ...promos.filter(p => { const s = status.get(p.promotion_id)!; return s.state === 'RESTRICTED' || (s.state === 'PRIVATE' && !s.reasons.includes('OWNER_WITHDRAWN')) })
      .map(p => { const s = status.get(p.promotion_id)!; return { key: p.promotion_id, text: `${title(p)}: ${s.state === 'RESTRICTED' ? 'restricted by Adulis moderation' : s.reasons.map(r => REASON_LABEL[r] ?? r).join('; ')}` } }),
    ...linksOf(state, creator.creator_id).filter(l => l.status === 'REAUTH_REQUIRED').map(l => ({ key: l.link_id, text: `${PROVIDER_LABEL[l.provider]} ${l.handle}: authorize again to keep it verified` })),
  ]
  // CRE-UX-01: Home shows the last 28 days of the synthetic history (compared with the 28 days before), in the same hierarchy as Analytics.
  const history = coverage(CREATOR_DATA!.analytics), recent = { from: addDays(history.to, -27), to: history.to }
  const own = new Set(promos.map(p => p.promotion_id))
  return (
    <div data-creator-home>
      <div className="flex items-center gap-3">
        <Portrait creator={creator} size="sm" />
        <div className="min-w-0">
          <div className="break-words font-display text-xl font-semibold">{creator.display_name}</div>
          <div className="text-sm text-text-muted">{creator.handle} · {creator.market}</div>
        </div>
      </div>
      <Label>Verification and status</Label>
      <div data-creator-status={creator.state} className="rounded-xl bg-surface-raised p-3 text-sm">
        <div className="flex items-center justify-between gap-2"><span className="font-semibold">Creator profile</span><span className="rounded-full bg-surface px-2.5 py-1 text-xs font-semibold">{STATE_LABEL[creator.state]}</span></div>
        {creator.approved_at && <p className="mt-1 text-xs text-text-muted">Approved {day(creator.approved_at)} under {creator.policy_version}</p>}
      </div>
      {creatorCan(creator.account_id, creator, 'SHOW_BADGE').allowed && <div className="mt-2"><CreatorBadge /></div>}

      <Notices creator={creator} onTab={onTab} />

      <Label>Promotions</Label>
      <div className="grid grid-cols-4 gap-1.5" data-promotion-summary>
        {PROMOTION_STATES.map(s => (
          <button key={s} type="button" onClick={() => onTab('promotions')} data-summary={s} className="min-h-14 rounded-xl bg-surface-raised px-1.5 py-2 text-center">
            <span className="block font-display text-lg font-semibold">{promos.filter(p => status.get(p.promotion_id)!.state === s).length}</span>
            <span className="block text-[10px] leading-tight text-text-muted">{PROMOTION_STATE_LABEL[s]}</span>
          </button>
        ))}
      </div>

      <Label>Pending Seller decisions</Label>
      <Result msg={msg} />
      <ul data-pending-decisions className="flex flex-col gap-2">
        {pending.length === 0 && <li className="text-sm text-text-muted">No requests waiting for a Seller.</li>}
        {pending.map(c => {
          const own = world.ownerAccounts(c.seller_id).includes(creator.account_id)
          const p = promos.find(x => x.promotion_id === c.promotion_id)
          return (
            <li key={c.consent_id} data-pending={c.promotion_id} className="rounded-xl bg-surface-raised p-3 text-sm">
              <span className="block font-semibold">{p ? title(p) : c.promotion_id}</span>
              <span className="block text-xs text-text-muted">Waiting for {sellerName(c.seller_id)} · {CONSENT_LABEL[c.type]} · revision {c.revision_no} · requested {day(c.requested_at)}</span>
              {own && <span className="mt-1 block text-xs text-text-secondary" data-own-seller>You own this Seller. Decide it in Seller mode as its Owner, never from Creator mode.</span>}
              {canAct && <button type="button" data-withdraw-request={c.promotion_id} onClick={() => run({ type: 'WITHDRAW_REQUEST', account: creator.account_id, promotion_id: c.promotion_id })} className="mt-2 min-h-9 rounded-lg border border-border px-2.5 text-xs font-semibold">Withdraw request</button>}
            </li>
          )
        })}
      </ul>

      <Label>Seller decisions</Label>
      <ul data-seller-decisions className="flex flex-col gap-2">
        {decisions.length === 0 && <li className="text-sm text-text-muted">No Seller decisions yet.</li>}
        {decisions.map(c => {
          const p = promos.find(x => x.promotion_id === c.promotion_id)
          return (
            <li key={c.consent_id} data-seller-decision={c.consent_id} data-status={c.status} className={`rounded-xl p-3 text-sm ${c.status === 'APPROVED' ? 'bg-surface-raised' : 'border border-warning bg-warning-bg'}`}>
              <span className="block font-semibold">{p ? title(p) : c.promotion_id}</span>
              <span className="block text-xs text-text-secondary">{sellerName(c.seller_id)} · {CONSENT_LABEL[c.type]} · {DECISION_LABEL[c.status] ?? c.status}{c.decided_at ? ` ${day(c.decided_at)}` : ''}</span>
              {c.reason && <span className="mt-1 block break-words text-xs text-text-muted">{c.status === 'REVOCATION_REQUESTED' ? 'Seller\'s reason: ' : 'Reason: '}{c.reason}</span>}
            </li>
          )
        })}
      </ul>

      {claims.length > 0 && <>
        <Label>Business claims</Label>
        <ul data-business-claims className="flex flex-col gap-2">
          {claims.map(k => {
            const p = promos.find(x => x.promotion_id === k.promotion_id)
            const open = k.status === 'REQUESTED' && !k.creator_acknowledged
            return (
              <li key={k.claim_id} data-business-claim={k.claim_id} data-status={k.status} data-acknowledged={k.creator_acknowledged} className="rounded-xl bg-surface-raised p-3 text-sm">
                <span className="block font-semibold">{p ? title(p) : k.promotion_id}</span>
                <span className="block text-xs text-text-muted">{sellerName(k.claimant_seller_id)} says this external business is theirs · {k.status === 'APPROVED' ? 'converted to their Adulis listing' : k.status === 'DISPUTED' ? 'you disputed it: Adulis reviews it' : k.creator_acknowledged ? 'acknowledged: waiting for the Seller to confirm' : 'needs your answer'}</span>
                {open && canAct && <button type="button" data-review-claim={k.claim_id} onClick={() => setClaim(k.claim_id)} className="mt-2 min-h-9 rounded-lg border border-border px-2.5 text-xs font-semibold">Review claim</button>}
              </li>
            )
          })}
        </ul>
      </>}

      <Label>Upcoming scheduled publications</Label>
      <ul data-upcoming className="flex flex-col gap-2">
        {scheduled.length === 0 && <li className="text-sm text-text-muted">Nothing scheduled.</li>}
        {scheduled.map(p => <li key={p.promotion_id} data-upcoming-item={p.promotion_id} className="rounded-xl bg-surface-raised p-3 text-sm"><span className="block font-semibold">{title(p)}</span><span className="block text-xs text-text-muted">Starts {dayTime(p.start_at)}{p.expires_at ? ` · ends ${dayTime(p.expires_at)}` : ' · permanent'}</span></li>)}
      </ul>

      <Label>Action required</Label>
      <ul data-issues className="flex flex-col gap-2">
        {issues.length === 0 && <li className="text-sm text-text-muted">Nothing needs your attention.</li>}
        {issues.map(i => <li key={i.key} data-issue={i.key} className="rounded-xl border border-warning bg-warning-bg p-3 text-xs leading-relaxed text-text-primary">{i.text}</li>)}
      </ul>

      <Label>Referral performance · last 28 days</Label>
      <div data-referral-summary>
        <ReferralOverview creatorId={creator.creator_id} range={recent} inScope={row => own.has(row.promotion_id)} hook="data-metric" />
        <button type="button" data-open-analytics onClick={() => onTab('analytics')} className="mt-2 min-h-11 text-xs font-semibold text-brand-text underline">Open Analytics for other periods, Promotions and exports</button>
      </div>
      {claim && <ClaimSheet creator={creator} claimId={claim} onClose={m => { setClaim(null); if (m) setMsg({ ok: true, text: m }) }} />}
    </div>
  )
}

/**
 * CRE-OPS-01 (29I): scoped, action-focused notices derived from the Creator's records (src/creator/notices.ts; provisional, CRE-D02 OPEN). In-app only:
 * no push, SMS or engagement notices. A notice grants nothing: "Appeal" opens a form whose APPEAL action the moderation layer re-checks.
 */
function Notices({ creator, onTab }: { creator: CreatorProfile; onTab: (t: Tab) => void }) {
  const store = useCreators()!
  const [appeal, setAppeal] = useState<string | null>(null)
  const [statement, setStatement] = useState('')
  const [msg, setMsg] = useState<Msg>(null)
  const notices = creatorNotices(store.state, store.world, creator.creator_id, sellerName, r => REASON_LABEL[r] ?? r).slice(0, 12)
  const send = (caseId: string) => { const r = store.act({ type: 'APPEAL', account: creator.account_id, case_id: caseId, statement }); setMsg({ ok: r.ok, text: r.message }); if (r.ok) { setAppeal(null); setStatement('') } }
  return (
    <>
      <Label>Notices</Label>
      <Result msg={msg} />
      <ul data-creator-notices={notices.length} className="flex flex-col gap-2">
        {notices.length === 0 && <li className="text-sm text-text-muted">No notices. Adulis only tells you about decisions and things that need your action.</li>}
        {notices.map(n => (
          <li key={n.id} data-notice={n.kind} data-notice-id={n.id} className={`rounded-xl p-3 text-sm ${n.kind === 'MODERATION_DECISION' || n.kind === 'PUBLICATION_FAILED' || n.kind === 'REAUTH_REQUIRED' ? 'border border-warning bg-warning-bg' : 'bg-surface-raised'}`}>
            <span className="block break-words font-semibold">{n.title}</span>
            <span className="block text-[11px] text-text-muted">{dayTime(n.at)}</span>
            {n.body && <span className="mt-1 block break-words text-xs leading-relaxed text-text-secondary">{n.body}</span>}
            {n.action === 'PROMOTIONS' && <button type="button" onClick={() => onTab('promotions')} className="mt-2 min-h-9 rounded-lg border border-border px-2.5 text-xs font-semibold">Open Promotions</button>}
            {n.action === 'YOU' && <button type="button" onClick={() => onTab('you')} className="mt-2 min-h-9 rounded-lg border border-border px-2.5 text-xs font-semibold">Open You</button>}
            {n.action === 'APPEAL' && appeal !== n.case_id && <button type="button" data-appeal={n.case_id} onClick={() => { setMsg(null); setAppeal(n.case_id!) }} className="mt-2 min-h-9 rounded-lg border border-border px-2.5 text-xs font-semibold">Appeal</button>}
            {n.action === 'APPEAL' && appeal === n.case_id && (
              <div className="mt-2" data-appeal-form={n.case_id}>
                <Textarea label="Why should Adulis change this decision?" rows={3} maxLength={500} value={statement} onChange={e => setStatement(e.target.value)} />
                <div className="mt-2 flex gap-2"><Button size="sm" onClick={() => send(n.case_id!)} data-appeal-submit>Send appeal</Button><Button size="sm" variant="tertiary" onClick={() => setAppeal(null)}>Cancel</Button></div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

/**
 * PROM-003: the Creator answers a Seller's claim of one external business Promotion: acknowledge it by tagging that Seller's currently eligible Products or
 * Scenes (a new registered revision the Seller then confirms), or dispute it (Adulis reviews disputed claims, Batch 29I).
 */
function ClaimSheet({ creator, claimId, onClose }: { creator: CreatorProfile; claimId: string; onClose: (message?: string) => void }) {
  const store = useCreators()!
  const { state, world } = store
  const claim = state.claims.find(c => c.claim_id === claimId)!
  const promo = state.promotions.find(p => p.promotion_id === claim.promotion_id)!
  const seller = claim.claimant_seller_id
  const owns = world.ownerAccounts(seller).includes(creator.account_id)
  const current = revisionOf(state, promo)
  const [targets, setTargets] = useState<string[]>([])
  const [disclosure, setDisclosure] = useState<Disclosure | ''>(owns ? 'SELF_PROMOTION' : current && current.disclosure !== 'SELF_PROMOTION' ? current.disclosure : '')
  const [reason, setReason] = useState('')
  const [msg, setMsg] = useState<Msg>(null)
  const options = [
    ...liveSellerProductsAt(seller as SellerId).filter(p => world.product(p)?.available).map(p => ({ key: `PRODUCT:${p}`, name: LIVE_PRODUCTS[p].name, info: 'Product' })),
    ...liveSellerPostsAt(seller as SellerId).filter(p => world.scene(p)?.public).map(p => ({ key: `SCENE:${p}`, name: LIVE_POSTS[p].title, info: 'Scene' })),
  ]
  const finish = (r: { ok: boolean; message: string }) => (r.ok ? onClose(r.message) : setMsg({ ok: false, text: r.message }))
  const acknowledge = () => finish(store.act({ type: 'ACKNOWLEDGE_CLAIM', account: creator.account_id, promotion_id: promo.promotion_id, claim_id: claimId, disclosure: disclosure as Disclosure, targets: targets.map(k => ({ type: k.split(':')[0] as 'PRODUCT' | 'SCENE', id: k.slice(k.indexOf(':') + 1) })) }))
  const dispute = () => finish(store.act({ type: 'DISPUTE_CLAIM', account: creator.account_id, promotion_id: promo.promotion_id, claim_id: claimId, reason }))
  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-surface" role="dialog" aria-modal="true" aria-label="Business claim" data-claim-sheet={claimId}>
      <header className="flex h-14 flex-shrink-0 items-center justify-between gap-2 border-b border-border px-4">
        <h2 className="truncate font-display text-lg font-semibold">Business claim</h2>
        <button type="button" onClick={() => onClose()} className="min-h-11 px-2 text-sm font-semibold text-text-secondary">Close</button>
      </header>
      <div className="flex-1 overflow-y-auto p-4">
        <p className="text-sm leading-relaxed"><strong>{sellerName(seller)}</strong>, a verified Adulis Seller, says <strong>{current?.external?.business_name ?? 'the business'}</strong> in "{current?.title}" is their business.</p>
        <p className="mt-2 text-xs leading-relaxed text-text-muted">Only this Promotion is claimed. If you agree, tag their Products or Scenes: your words and photos stay, the external contact details are removed once the Seller confirms. If this is not the business you promoted, dispute it.</p>
        <Label>Tag {sellerName(seller)}'s Products or Scenes</Label>
        <div className="flex flex-col gap-1">
          {options.length === 0 && <p className="text-sm text-text-muted">This Seller has nothing eligible to tag right now.</p>}
          {options.map(o => (
            <label key={o.key} className="flex min-h-11 items-center gap-2.5 rounded-lg bg-surface-raised px-3 text-sm" data-claim-target={o.key}>
              <input type="checkbox" className="h-4 w-4 flex-shrink-0" checked={targets.includes(o.key)} onChange={() => setTargets(t => (t.includes(o.key) ? t.filter(k => k !== o.key) : [...t, o.key]))} />
              <span className="min-w-0 flex-1 break-words">{o.name}<span className="block text-[11px] text-text-muted">{o.info}</span></span>
            </label>
          ))}
        </div>
        <label className="mt-4 block text-xs font-semibold text-text-secondary">Disclosure
          <select className="mt-1 block h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-text-primary" value={disclosure} disabled={owns} data-claim-disclosure onChange={e => setDisclosure(e.target.value as Disclosure)}>
            <option value="">Choose…</option>
            {DISCLOSURES.filter(d => owns || d !== 'SELF_PROMOTION').map(d => <option key={d} value={d}>{DISCLOSURE_LABEL[d]}</option>)}
          </select>
        </label>
        <Button style={{ width: '100%', marginTop: 12 }} onClick={acknowledge} data-claim-acknowledge>Acknowledge and send to the Seller</Button>
        <Label>Not this business?</Label>
        <Textarea label="Why (shown to Adulis)" rows={2} value={reason} maxLength={300} onChange={e => setReason(e.target.value)} />
        <Button variant="secondary" style={{ width: '100%', marginTop: 8 }} onClick={dispute} data-claim-dispute>Dispute the claim</Button>
        <Result msg={msg} />
      </div>
    </div>
  )
}

// ---------- Promotions ----------
function PromotionsTab({ account, creator }: { account: string; creator: CreatorProfile }) {
  const store = useCreators()!
  const { state, world } = store
  const [filter, setFilter] = useState<PromotionState | 'ALL'>('ALL')
  const [msg, setMsg] = useState<Msg>(null)
  const [confirm, setConfirm] = useState<string | null>(null)
  const [authoring, setAuthoring] = useState<string | null>(null)
  const run = (a: CreatorAction) => { const r = store.act(a); setMsg({ ok: r.ok, text: r.message }); setConfirm(null) }
  const manage = creatorCan(account, creator, 'PUBLISH_PROMOTION').allowed
  const draft = creatorCan(account, creator, 'CREATE_DRAFT_PROMOTION').allowed
  const promos = promotionsOf(state, creator.creator_id)
  const status = new Map(promos.map(p => [p.promotion_id, statusOf(state, world, p)]))
  // Pinned first in profile order, then the newest start first.
  const ordered = [...pinned(state, creator.creator_id), ...promos.filter(p => p.pin_rank === null).sort((a, b) => Date.parse(b.start_at) - Date.parse(a.start_at))]
  const shown = ordered.filter(p => filter === 'ALL' || status.get(p.promotion_id)!.state === filter)
  const chip = (key: PromotionState | 'ALL', label: string, n: number) => <button key={key} type="button" aria-pressed={filter === key} data-filter={key} onClick={() => setFilter(key)} className={`min-h-9 flex-shrink-0 rounded-full px-3 text-xs font-semibold ${filter === key ? 'bg-brand text-on-brand' : 'bg-surface-raised text-text-secondary'}`}>{label} {n}</button>
  const small = 'min-h-9 rounded-lg border border-border px-2.5 text-xs font-semibold'
  return (
    <div data-creator-promotions>
      <MediaCheckPanel />
      {draft && <Button style={{ width: '100%' }} onClick={() => setAuthoring('new')} data-new-promotion>New Promotion</Button>}
      <div className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1" role="group" aria-label="Filter Promotions by state">
        {chip('ALL', 'All', promos.length)}
        {PROMOTION_STATES.map(s => chip(s, PROMOTION_STATE_LABEL[s], promos.filter(p => status.get(p.promotion_id)!.state === s).length))}
      </div>
      <Result msg={msg} />
      <ul className="mt-3 flex flex-col gap-2">
        {shown.length === 0 && <li className="text-sm text-text-muted">No Promotions in this state.</li>}
        {shown.map(p => {
          const s = status.get(p.promotion_id)!
          const rev = revisionOf(state, p)
          const consent = state.consents.filter(c => c.promotion_id === p.promotion_id && c.status !== 'SUPERSEDED').at(-1)
          const business = rev?.target_kind === 'EXTERNAL_BUSINESS' ? `${rev.external?.business_name} · Seller doesn't have an account on Adulis.` : rev?.registered ? `${sellerName(rev.registered.seller_id)}${consent ? ` · ${CONSENT_LABEL[consent.type]}` : ''}` : '—'
          return (
            <li key={p.promotion_id} data-promotion={p.promotion_id} data-state={s.state} data-pin={p.pin_rank ?? ''} className="rounded-xl bg-surface-raised p-3">
              <div className="flex items-start justify-between gap-2">
                {rev && <PromotionThumb images={rev.images} title={rev.title} className="h-16 w-12 rounded-md text-sm" />}
                <span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold">{rev?.title ?? p.promotion_id}</span><span className="block text-xs text-text-muted">{business}</span></span>
                <span className={`flex-shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATE_TONE[s.state]}`}>{PROMOTION_STATE_LABEL[s.state]}</span>
              </div>
              <p className="mt-1 text-xs text-text-muted">{p.pin_rank !== null && <span className="font-semibold text-brand-text" data-pinned>Pinned {p.pin_rank} · </span>}From {dayTime(p.start_at)} · {p.expires_at ? `until ${dayTime(p.expires_at)}` : 'permanent'}</p>
              {s.reasons.length > 0 && <p data-reasons={s.reasons.join(' ')} className="mt-1 text-xs text-text-secondary">Why it isn't public: {s.reasons.map(r => REASON_LABEL[r] ?? r).join('; ')}.</p>}
              {s.state === 'RESTRICTED' && <p data-reasons="RESTRICTED" className="mt-1 text-xs text-text-secondary">Restricted by Adulis moderation. It cannot be restored from here.</p>}
              {s.state === 'PENDING_SELLER' && <p className="mt-1 text-xs text-text-secondary">The Seller has not decided yet.</p>}
              {consent && ['DECLINED', 'REVOCATION_REQUESTED', 'REVOKED'].includes(consent.status) && <p data-consent-status={consent.status} className="mt-1 break-words text-xs text-text-secondary">Seller {DECISION_LABEL[consent.status]}{consent.reason ? `: ${consent.reason}` : '.'}</p>}
              {p.current_revision !== null && <p className="mt-1 text-[11px] text-text-muted" data-revision={p.current_revision}>Published revision {p.current_revision}{p.draft_revision !== null ? (state.consents.some(c => c.promotion_id === p.promotion_id && c.revision_no === p.draft_revision && c.status === 'REQUESTED') ? ` · revision ${p.draft_revision} waiting for the Seller` : ` · unpublished changes (revision ${p.draft_revision})`) : ''}</p>}
              {(manage || draft) && confirm !== p.promotion_id && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {manage && p.pin_rank === null && ['ACTIVE', 'SCHEDULED', 'PRIVATE'].includes(s.state) && <button type="button" className={small} data-act="PIN" onClick={() => run({ type: 'PIN', account, promotion_id: p.promotion_id })}>Pin</button>}
                  {manage && p.pin_rank !== null && p.pin_rank > 1 && <button type="button" className={small} data-act="PIN_UP" onClick={() => run({ type: 'PIN_UP', account, promotion_id: p.promotion_id })}>Move up</button>}
                  {manage && p.pin_rank !== null && <button type="button" className={small} data-act="UNPIN" onClick={() => run({ type: 'UNPIN', account, promotion_id: p.promotion_id })}>Unpin</button>}
                  {manage && ['ACTIVE', 'SCHEDULED', 'PRIVATE'].includes(s.state) && !p.withdrawn_at && <button type="button" className={small} data-act="WITHDRAW" onClick={() => run({ type: 'WITHDRAW', account, promotion_id: p.promotion_id })}>Withdraw</button>}
                  {manage && s.state === 'PRIVATE' && p.draft_revision === null && <button type="button" className={small} data-act="REPUBLISH" onClick={() => run({ type: 'REPUBLISH', account, promotion_id: p.promotion_id })}>Revalidate and republish</button>}
                  {/* PROM-001: any Promotion that is not archived or restricted can be edited; a published one gets a new revision on publish. */}
                  {s.state !== 'ARCHIVED' && s.state !== 'RESTRICTED' && <button type="button" className={small} data-act="EDIT" onClick={() => { setMsg(null); setAuthoring(p.promotion_id) }}>Edit</button>}
                  {manage && s.state !== 'ARCHIVED' && s.state !== 'RESTRICTED' && <button type="button" className={`${small} text-danger`} data-act="ARCHIVE" onClick={() => setConfirm(p.promotion_id)}>Archive…</button>}
                </div>
              )}
              {confirm === p.promotion_id && (
                <div className="mt-2 rounded-lg bg-danger-bg p-2 text-xs" data-confirm-archive>
                  <p>Archive this Promotion? It leaves your profile and can't be made public again in this prototype.{s.state === 'PENDING_SELLER' ? ' The open Seller request is withdrawn.' : ''}</p>
                  <div className="mt-2 flex gap-2"><Button size="sm" variant="destructive" onClick={() => run({ type: 'ARCHIVE', account, promotion_id: p.promotion_id })}>Archive</Button><Button size="sm" variant="tertiary" onClick={() => setConfirm(null)}>Keep it</Button></div>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {authoring && <PromotionEditor account={account} creator={creator} promotionId={authoring} onClose={m => { setAuthoring(null); if (m) setMsg({ ok: true, text: m }) }} />}
    </div>
  )
}


// ---------- You ----------
function YouTab({ account, creator, switches }: { account: string; creator: CreatorProfile; switches: ModeSwitch[] }) {
  const store = useCreators()!
  const { state, world } = store
  const [bio, setBio] = useState(creator.bio)
  const [msg, setMsg] = useState<Msg>(null)
  const [authorize, setAuthorize] = useState<Provider | null>(null)
  const [closing, setClosing] = useState(false)
  const [copied, setCopied] = useState(false)
  const run = (a: CreatorAction) => { const r = store.act(a); setMsg({ ok: r.ok, text: r.message }); return r }
  const editable = creatorCan(account, creator, 'PUBLIC_PROFILE').allowed
  const links = linksOf(state, creator.creator_id).filter(l => l.status !== 'REVOKED')
  const live = profileOrder(state, world, creator.creator_id)
  // ADU-CRE-01 p.7 proposed public route on the existing origin (domain OPEN). CRE-DISCOVERY-01: it opens the public Creator profile (App.tsx parsePublicPath).
  const shareUrl = `${location.origin}${import.meta.env.BASE_URL}c/${creator.public_slug}`
  const copy = async () => { try { await navigator.clipboard.writeText(shareUrl); setCopied(true) } catch { setCopied(false) } }
  return (
    <div data-creator-you>
      <div className="flex items-center gap-4">
        <Portrait creator={creator} size="lg" />
        <div className="min-w-0">
          <div className="break-words font-display text-2xl font-semibold" data-creator-name>{creator.display_name}</div>
          <div className="text-sm text-text-muted">{creator.handle}</div>
          <div className="text-[11px] text-text-muted">Fictional demo Creator</div>
        </div>
      </div>
      <Label>Edit profile</Label>
      {editable && <div className="mb-4" data-edit-profile><HandleEditor account={account} creator={creator} /></div>}
      {editable ? (
        <div className="flex flex-col gap-2" data-bio-editor>
          <Textarea label="Short bio" rows={3} value={bio} maxLength={280} onChange={e => setBio(e.target.value)} />
          <Button variant="secondary" onClick={() => run({ type: 'EDIT_PROFILE', account, display_name: creator.display_name, bio })}>Save bio</Button>
          <p className="text-[11px] text-text-muted">Your Creator name changes only through Adulis review.</p>
        </div>
      ) : <p className="rounded-xl bg-surface-raised p-3 text-sm text-text-secondary" data-bio>{creator.bio || 'No bio.'}</p>}

      <Label>Connected social identities</Label>
      <ul className="flex flex-col gap-2">
        {links.length === 0 && <li className="text-sm text-text-muted">None connected.</li>}
        {links.map(l => (
          <li key={l.link_id} data-creator-link={l.provider_subject_id} data-link-status={l.status} className="flex items-start justify-between gap-2 rounded-xl bg-surface-raised p-3">
            <span className="min-w-0"><span className="block text-sm font-semibold">{PROVIDER_LABEL[l.provider]} · {l.handle}</span><span className="block text-xs text-text-muted">{fmt(l.follower_snapshot.count)} followers · {l.status === 'VERIFIED' ? 'Verified (simulated)' : l.status === 'REAUTH_REQUIRED' ? 'Authorize again' : l.status.toLowerCase()}</span></span>
            {editable && <button type="button" onClick={() => run({ type: 'UNLINK', account, link_id: l.link_id })} className="min-h-11 flex-shrink-0 px-2 text-xs font-semibold text-danger">Disconnect</button>}
          </li>
        ))}
      </ul>
      {editable && <div className="mt-2 grid grid-cols-2 gap-2">{(currentPolicy(state)?.supported_providers ?? []).map(p => <Button key={p} variant="secondary" onClick={() => { setMsg(null); setAuthorize(p) }}>Connect {PROVIDER_LABEL[p]}</Button>)}</div>}
      <Result msg={msg} />

      <Label>Public profile preview</Label>
      <div data-profile-preview className="rounded-xl border border-border p-3">
        <div className="flex items-center gap-3"><Portrait creator={creator} size="sm" /><span className="min-w-0"><span className="block font-semibold">{creator.display_name}</span><span className="block text-xs text-text-muted">Creator · {creator.handle}</span></span></div>
        {creatorCan(account, creator, 'SHOW_BADGE').allowed && <div className="mt-2"><CreatorBadge /></div>}
        {creator.bio && <p className="mt-2 text-sm text-text-secondary">{creator.bio}</p>}
        <p className="mt-2 text-xs text-text-muted">{links.filter(l => l.status === 'VERIFIED').map(l => `${PROVIDER_LABEL[l.provider]} ${l.handle}`).join(' · ') || 'No verified links'}</p>
        <ol className="mt-2 flex flex-col gap-1 text-xs" data-preview-promotions>
          {!editable && <li className="text-text-muted">Hidden from Buyers while the profile is suspended.</li>}
          {editable && live.length === 0 && <li className="text-text-muted">No public Promotions.</li>}
          {editable && live.map(p => <li key={p.promotion_id} data-preview-item={p.promotion_id}>{p.pin_rank !== null ? `Pinned · ` : ''}{revisionOf(state, p)?.title}</li>)}
        </ol>
        <p className="mt-2 text-[11px] text-text-muted">Preview only. Buyers see your public profile through your Share link and in Search.</p>
      </div>

      <Label>Share</Label>
      {editable ? (
        <div data-creator-share className="rounded-xl bg-surface-raised p-3 text-xs">
          <span className="block break-all font-mono text-text-primary">{shareUrl}</span>
          <Button size="sm" variant="secondary" style={{ marginTop: 8 }} onClick={copy}>{copied ? 'Link copied' : 'Copy link'}</Button>
          <p className="mt-2 text-[11px] text-text-muted">For your TikTok or Instagram bio, where those platforms allow a link.</p>
        </div>
      ) : <p className="text-sm text-text-muted">Sharing is off while the profile is suspended.</p>}

      <Label>Account settings</Label>
      <div className="flex flex-col gap-2" data-account-settings>
        <p className="text-xs text-text-muted">One ordinary Account ({account}). Buyer, Seller and Creator permissions stay separate; switching mode never signs you in again.</p>
        {switches.map(m => <Button key={m.key} variant="secondary" onClick={m.go} data-mode-switch={m.key}>Switch to {m.label}</Button>)}
        {closing
          ? <div className="rounded-xl bg-danger-bg p-3 text-sm"><p>Close your Creator profile? Your connected identities are disconnected; your Buyer and Seller accounts stay as they are.</p><div className="mt-2 flex gap-2"><Button size="sm" variant="destructive" onClick={() => { run({ type: 'CLOSE', account }); setClosing(false) }}>Close Creator profile</Button><Button size="sm" variant="tertiary" onClick={() => setClosing(false)}>Keep it</Button></div></div>
          : <button type="button" onClick={() => setClosing(true)} className="min-h-11 text-left text-xs font-semibold text-danger">Close Creator profile…</button>}
      </div>
      {authorize && <SimulatedAuthorization provider={authorize} account={account} handle={creator.handle} onClose={() => setAuthorize(null)} onPick={id => { const r = run({ type: 'LINK', account, provider: authorize, ...id }); if (r.ok) setAuthorize(null) }} msg={msg} />}
    </div>
  )
}

// ---------- the prototype testing entry (section 13-creator, no sidebar entry) ----------
/**
 * Prototype-only: opens Creator mode as any Account that holds a Creator profile (the fixture Creators have no Buyer identity in the dataset, FDA-138).
 * Entered from the Prototype Guide's role launcher and the marketplace Master Demo. The Account selector above the phone is not product UI.
 */
export default function MobileCreator({ onNavigate }: { onNavigate: (section: string) => void }) {
  const store = useCreators()
  const [account, setAccount] = useState('AC-CRE-01')
  if (!store) return <div className="p-8 text-sm text-text-secondary" data-creator-mode="legacy">Creator mode needs the marketplace dataset; the legacy regression environment has no Creator data.</div>
  const creator = creatorOf(store.state, account)
  // CRE-UX-02: back to the same ordinary Account's Buyer mode (section 05 signed in as it, on its You tab), and, for an Account that also owns a Seller,
  // that Seller in Seller mode (the Companion), acting as its Owner: independent permission contexts. The selector itself grants nothing.
  const switches: ModeSwitch[] = [
    { key: 'buyer', label: 'Buyer mode', go: () => { requestBuyerAccount(accountBuyerId(account)); onNavigate('05-buyer') } },
    ...sellerSwitch(account, onNavigate),
  ]
  const toolbar = (
    <div className="prototype-switch mb-3 flex max-w-full flex-wrap items-center justify-center gap-2" role="group" aria-label="Prototype navigation, not production UI">
      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-text-muted">PROTOTYPE NAVIGATION — NOT PRODUCTION UI</span>
      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-secondary">
        <span>Account</span>
        <select aria-label="Creator account (prototype)" data-creator-account value={account} onChange={e => setAccount(e.target.value)} className="h-8 max-w-[14rem] rounded-md border border-border bg-surface px-2 text-xs font-semibold text-text-primary">
          {store.state.creators.map(c => <option key={c.account_id} value={c.account_id}>{c.display_name} · {STATE_LABEL[c.state]}</option>)}
        </select>
      </label>
    </div>
  )
  return <CreatorPhone key={account} account={account} label={`MOBILE APP · CREATOR MODE · ${(creator?.display_name ?? account).toUpperCase()}`} switches={switches} toolbar={toolbar} />
}
