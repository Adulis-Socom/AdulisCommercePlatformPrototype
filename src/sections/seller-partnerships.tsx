// PROM-002 / PROM-003 (Batch 29F, part 2): Seller Console > Partnerships (Requests, Active, History, Performance) and the Companion's pending requests, for
// the acting Seller on the marketplace dataset. Creators initiate every request; a Seller only approves, declines, asks to revoke or claims ONE external
// business reference it names. No invitations, recruitment directory, hiring, contracts, negotiation, commissions or payments. Every rule is enforced in
// the Creator action layer (src/creator/authoring.ts): Owner-only in Seller context (CPD-008, no invented team grant), scoped consent, no editing of the
// Creator's copy. Sources: ADU-PROM-01 p.4 (relationship states, Partnerships, Self-promotion), p.5 (claims), p.12 (API: Seller context + permission).
// Not commerce: shown in the current MVP (FDA-131).
import { useState, type ReactNode } from 'react'
import { Button } from '../components/ui/Button'
import { TextInput } from '../components/ui/Input'
import { useCreators, type CreatorStore } from '../creator/store'
import { acknowledgedClaim, currentRevision } from '../creator/authoring'
import { revisionOf, statusOf, type CreatorAction } from '../creator/promotions'
import { canDecideConsent } from '../creator/rules'
import type { Consent, ConsentState } from '../creator/types'
import { LIVE_POSTS, LIVE_PRODUCTS } from '../demo-data/live'
import type { ProductId } from '../demo-data/records/products'
import type { ShoppablePostId } from '../demo-data/records/posts'
import type { SellerId } from '../demo-data'
import { companionActions } from '../companion-session'
import { useActing } from './companion-team'
import { CONSENT_LABEL, PROMOTION_STATE_LABEL, Portrait, PromotionThumb } from './creator-mode'
import { DISCLOSURE_LABEL, dayTime } from './creator-promotion-editor'
import { Result } from './creator-application'
import { SellerReferralPerformance } from './creator-analytics'

type Msg = { ok: boolean; text: string } | null
type Tab = 'requests' | 'active' | 'history' | 'performance'
const STATUS_LABEL: Record<ConsentState, string> = { REQUESTED: 'Requested', APPROVED: 'Approved', DECLINED: 'Declined', WITHDRAWN: 'Withdrawn by the Creator', REVOCATION_REQUESTED: 'Revocation requested', REVOKED: 'Revoked', SUPERSEDED: 'Superseded by a newer revision' }
const targetName = (t: { type: string; id: string }) => (t.type === 'PRODUCT' ? LIVE_PRODUCTS[t.id as ProductId]?.name : LIVE_POSTS[t.id as ShoppablePostId]?.title) ?? t.id
const NOT_OWNER = 'Only the Seller\'s Owner can decide partnerships in this prototype: no team permission for partnerships has been approved yet.'

/** The pending requests of a Seller (for badges and the Companion). */
export const pendingRequests = (store: CreatorStore | null, sellerId: string) => store?.state.consents.filter(c => c.seller_id === sellerId && c.status === 'REQUESTED') ?? []

function Chip({ children, tone = 'bg-surface-raised text-text-secondary', hook }: { children: ReactNode; tone?: string; hook?: Record<string, string> }) {
  return <span {...hook} className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone}`}>{children}</span>
}
/** Official partnership, Independent recommendation and Self-promotion stay three distinct labels. */
function Kind({ store, consent }: { store: CreatorStore; consent: Consent }) {
  const creator = store.state.creators.find(c => c.creator_id === consent.creator_id)
  const self = consent.type === 'SELF_PROMOTION' || (!!creator && store.world.ownerAccounts(consent.seller_id).includes(creator.account_id))
  return self ? <Chip tone="bg-warning-bg text-text-primary" hook={{ 'data-self-promotion': '' }}>Self-promotion</Chip> : <Chip tone={consent.type === 'OFFICIAL_PARTNERSHIP' ? 'bg-brand-muted text-brand-dark' : 'bg-info-bg text-info'} hook={{ 'data-kind': consent.type }}>{CONSENT_LABEL[consent.type]}</Chip>
}
function Who({ store, consent }: { store: CreatorStore; consent: Consent }) {
  const c = store.state.creators.find(x => x.creator_id === consent.creator_id)
  const promo = store.state.promotions.find(p => p.promotion_id === consent.promotion_id)
  const title = promo && (store.state.revisions.find(r => r.promotion_id === promo.promotion_id && r.revision_no === consent.revision_no) ?? revisionOf(store.state, promo))?.title
  const rev = promo && (store.state.revisions.find(r => r.promotion_id === promo.promotion_id && r.revision_no === consent.revision_no) ?? revisionOf(store.state, promo))
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <span className="flex min-w-0 items-start gap-2">
        {rev && <PromotionThumb images={rev.images} title={rev.title} className="h-16 w-12 rounded-md text-sm" />}
        {c && <Portrait creator={c} size="xs" />}
        <span className="min-w-0"><span className="block break-words text-sm font-semibold">{title ?? consent.promotion_id}</span><span className="block text-xs text-text-muted">{c ? `${c.display_name} · ${c.handle}` : consent.creator_id} · {consent.promotion_id} revision {consent.revision_no}</span></span>
      </span>
      <Kind store={store} consent={consent} />
    </div>
  )
}

/** One request, with the exact scope the Seller decides: Creator, Promotion revision, targets, dates and disclosure. Copy is read-only. */
function RequestCard({ store, consent, memberId, onMsg }: { store: CreatorStore; consent: Consent; memberId?: string; onMsg: (m: Msg) => void }) {
  const { state, world } = store
  const [reason, setReason] = useState('')
  const promo = state.promotions.find(p => p.promotion_id === consent.promotion_id)!
  const rev = state.revisions.find(r => r.promotion_id === promo.promotion_id && r.revision_no === consent.revision_no)
  const cur = currentRevision(state, promo)
  const creator = state.creators.find(c => c.creator_id === consent.creator_id)
  const own = !!creator && world.ownerAccounts(consent.seller_id).includes(creator.account_id)
  const claim = acknowledgedClaim(state, promo.promotion_id, consent.seller_id)
  const allowed = canDecideConsent(memberId ? world.member(memberId) : undefined, 'SELLER', consent)
  const decide = (decision: 'APPROVE' | 'DECLINE') => { if (!memberId) return; const r = store.act({ type: 'DECIDE_CONSENT', member: memberId, context: 'SELLER', consent_id: consent.consent_id, decision, reason }); onMsg({ ok: r.ok, text: r.message }) }
  return (
    <li data-request={consent.consent_id} data-promotion-id={promo.promotion_id} className="rounded-xl border border-border bg-surface p-4">
      <Who store={store} consent={consent} />
      {rev && <p className="mt-2 whitespace-pre-line break-words text-sm text-text-secondary" data-request-copy>{rev.description}</p>}
      <dl className="mt-3 grid gap-x-4 gap-y-1.5 text-xs sm:grid-cols-[9rem_1fr]" data-request-scope>
        <dt className="text-text-muted">Revision</dt><dd>{consent.revision_no}{cur ? ` (revision ${cur.revision_no} is the published one now)` : ' (first publication)'}</dd>
        <dt className="text-text-muted">Tagged</dt><dd data-request-targets>{consent.targets.map(t => `${t.type === 'PRODUCT' ? 'Product' : 'Scene'}: ${targetName(t)}`).join(' · ')}</dd>
        <dt className="text-text-muted">Dates</dt><dd>From {dayTime(consent.agreed_from)} · {consent.agreed_until ? `until ${dayTime(consent.agreed_until)}` : 'permanent (no end date)'}</dd>
        <dt className="text-text-muted">Disclosure</dt><dd>{rev ? DISCLOSURE_LABEL[rev.disclosure] : '—'}</dd>
        <dt className="text-text-muted">Original post</dt><dd className="break-all">{rev ? `${rev.source.provider === 'TIKTOK' ? 'TikTok' : 'Instagram'} · ${rev.source.url}` : '—'}</dd>
        <dt className="text-text-muted">Requested</dt><dd>{dayTime(consent.requested_at)}</dd>
      </dl>
      {own && <p className="mt-3 rounded-lg bg-warning-bg p-2.5 text-xs leading-relaxed text-text-primary" data-own-creator>Self-promotion: the Creator's Account owns this Seller. It is decided here, in Seller context, never from Creator mode; Buyers see it labelled Self-promotion.</p>}
      {claim && <p className="mt-3 rounded-lg bg-info-bg p-2.5 text-xs leading-relaxed text-text-primary" data-claim-conversion>Business claim {claim.claim_id}: approving switches this Promotion from the external business reference to these Products and Scenes, and removes the external contact details.</p>}
      <p className="mt-3 text-[11px] text-text-muted">The Creator's title, words and photos are theirs: you can approve or decline this scope, not edit it.</p>
      {allowed ? (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1"><TextInput label="Reason for the Creator (optional)" value={reason} maxLength={200} onChange={e => setReason(e.target.value)} /></div>
          <div className="flex gap-2"><Button onClick={() => decide('APPROVE')} data-approve>Approve</Button><Button variant="secondary" onClick={() => decide('DECLINE')} data-decline>Decline</Button></div>
        </div>
      ) : <p role="note" className="mt-3 rounded-lg bg-surface-raised p-2.5 text-xs text-text-secondary" data-read-only>Read-only. {NOT_OWNER}</p>}
    </li>
  )
}

/** The Seller's pending requests; shared by the Console's Requests tab and the Companion. */
export function PartnershipRequests({ sellerId, memberId, compact }: { sellerId: string; memberId?: string; compact?: boolean }) {
  const store = useCreators()
  const [msg, setMsg] = useState<Msg>(null)
  if (!store) return null
  const list = pendingRequests(store, sellerId)
  return (
    <div data-partnership-requests={list.length}>
      <Result msg={msg} />
      <ul className={`flex flex-col gap-3 ${msg ? 'mt-3' : ''}`}>
        {list.length === 0 && <li className="text-sm text-text-muted">No partnership requests waiting.</li>}
        {list.map(c => <RequestCard key={c.consent_id} store={store} consent={c} memberId={memberId} onMsg={setMsg} />)}
      </ul>
      {compact && list.length > 0 && <p className="mt-2 text-[11px] text-text-muted">Active partnerships, history and performance are in the Seller Console under Partnerships.</p>}
    </div>
  )
}

/** Seller Console > Partnerships. */
export function SellerPartnerships({ sellerId }: { sellerId: string }) {
  const store = useCreators()!
  const acting = useActing(sellerId as SellerId)
  const [tab, setTab] = useState<Tab>('requests')
  const memberId = acting.member?.id
  const { state } = store
  const mine = state.consents.filter(c => c.seller_id === sellerId)
  const tabs: [Tab, string, number?][] = [['requests', 'Requests', pendingRequests(store, sellerId).length], ['active', 'Active'], ['history', 'History'], ['performance', 'Performance']]
  return (
    <div className="mx-auto max-w-5xl p-8 max-sm:p-4" data-partnerships={sellerId}>
      <div className="mb-4"><h1 className="font-display text-3xl font-semibold">Partnerships</h1><p className="mt-1 text-sm text-text-muted">Creators ask to promote your Products and Scenes; you approve or decline each request. You cannot invite, hire or pay Creators through Adulis.</p></div>
      {acting.team && acting.member && (
        <label className="mb-4 flex flex-wrap items-center gap-2 text-xs font-semibold text-text-secondary">
          <span className="uppercase tracking-wider text-text-muted">Acting as · prototype</span>
          <select data-partnership-actor value={acting.member.id} onChange={e => companionActions.actAs(sellerId, e.target.value)} className="h-9 max-w-full rounded-lg border border-border bg-surface px-2 text-xs font-semibold text-text-primary">
            {acting.team.members.map(m => <option key={m.id} value={m.id}>{m.name} · {m.owner ? 'Owner' : m.roles.join(' + ')}</option>)}
          </select>
        </label>
      )}
      {memberId && !canDecideConsent(store.world.member(memberId), 'SELLER', { seller_id: sellerId }) && <p role="note" data-partnership-read-only className="mb-4 rounded-xl bg-surface-raised p-3 text-xs text-text-secondary">You can see partnerships but not decide them. {NOT_OWNER}</p>}
      <div role="tablist" aria-label="Partnerships" className="mb-5 flex gap-1 overflow-x-auto border-b border-border">
        {tabs.map(([key, label, n]) => <button key={key} role="tab" id={`partnerships-tab-${key}`} aria-selected={tab === key} aria-controls="partnerships-panel" data-partnerships-tab={key} onClick={() => setTab(key)} className={`min-h-11 flex-shrink-0 border-b-2 px-4 text-sm font-semibold max-sm:flex-1 max-sm:px-1.5 max-sm:text-[13px] ${tab === key ? 'border-brand text-brand-text' : 'border-transparent text-text-muted'}`}>{label}{n ? ` · ${n}` : ''}</button>)}
      </div>
      <div role="tabpanel" id="partnerships-panel" aria-labelledby={`partnerships-tab-${tab}`}>
        {tab === 'requests' && <><PartnershipRequests sellerId={sellerId} memberId={memberId} /><Claims store={store} sellerId={sellerId} memberId={memberId} /></>}
        {tab === 'active' && <Active store={store} list={mine.filter(c => c.status === 'APPROVED' || c.status === 'REVOCATION_REQUESTED')} memberId={memberId} />}
        {tab === 'history' && <History store={store} list={mine.filter(c => c.status !== 'REQUESTED')} />}
        {tab === 'performance' && <SellerReferralPerformance store={store} sellerId={sellerId} />}
      </div>
    </div>
  )
}

function Active({ store, list, memberId }: { store: CreatorStore; list: Consent[]; memberId?: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [msg, setMsg] = useState<Msg>(null)
  const run = (a: CreatorAction) => { const r = store.act(a); setMsg({ ok: r.ok, text: r.message }); if (r.ok) { setOpen(null); setReason('') } }
  return (
    <div data-partnerships-active>
      <Result msg={msg} />
      <ul className="mt-3 flex flex-col gap-3">
        {list.length === 0 && <li className="text-sm text-text-muted">No active partnerships.</li>}
        {list.map(c => {
          const promo = store.state.promotions.find(p => p.promotion_id === c.promotion_id)!
          const st = statusOf(store.state, store.world, promo)
          const allowed = canDecideConsent(memberId ? store.world.member(memberId) : undefined, 'SELLER', c)
          return (
            <li key={c.consent_id} data-active={c.consent_id} data-status={c.status} data-promotion-state={st.state} className="rounded-xl border border-border bg-surface p-4">
              <Who store={store} consent={c} />
              <p className="mt-2 text-xs text-text-secondary">{c.targets.map(targetName).join(' · ')} · from {dayTime(c.agreed_from)} · {c.agreed_until ? `until ${dayTime(c.agreed_until)}` : 'permanent'}</p>
              <p className="mt-1 text-xs"><Chip>{PROMOTION_STATE_LABEL[st.state]}</Chip> <span className="text-text-muted">Promotion status on Adulis now</span></p>
              {c.status === 'REVOCATION_REQUESTED' && <p className="mt-2 rounded-lg bg-warning-bg p-2.5 text-xs text-text-primary" data-revocation-pending>Revocation requested: {c.reason}. Adulis reviews it; until then the Promotion stays as it is.</p>}
              {c.status === 'APPROVED' && allowed && open !== c.consent_id && <button type="button" data-revoke onClick={() => { setOpen(c.consent_id); setMsg(null) }} className="mt-3 min-h-10 rounded-lg border border-border px-3 text-xs font-semibold text-danger">Request revocation…</button>}
              {open === c.consent_id && (
                <div className="mt-3 rounded-lg bg-danger-bg p-3" data-revoke-form>
                  <TextInput label="Reason and evidence (required)" value={reason} maxLength={300} onChange={e => setReason(e.target.value)} />
                  <p className="mt-2 text-[11px] text-text-secondary">Adulis reviews the request; if it is revoked, the Promotion leaves public view. The Creator's content is never edited.</p>
                  <div className="mt-2 flex gap-2"><Button size="sm" variant="destructive" data-revoke-confirm onClick={() => memberId && run({ type: 'REQUEST_REVOCATION', member: memberId, context: 'SELLER', consent_id: c.consent_id, reason })}>Send revocation request</Button><Button size="sm" variant="tertiary" onClick={() => setOpen(null)}>Cancel</Button></div>
                </div>
              )}
              {c.status === 'APPROVED' && !allowed && <p className="mt-2 text-[11px] text-text-muted" data-read-only>{NOT_OWNER}</p>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function History({ store, list }: { store: CreatorStore; list: Consent[] }) {
  const when = (c: Consent) => c.decided_at ?? c.requested_at
  const sorted = [...list].sort((a, b) => Date.parse(when(b)) - Date.parse(when(a)) || b.consent_id.localeCompare(a.consent_id))
  return (
    <ul className="flex flex-col gap-2" data-partnerships-history>
      {sorted.length === 0 && <li className="text-sm text-text-muted">No history yet.</li>}
      {sorted.map(c => (
        <li key={c.consent_id} data-history={c.consent_id} data-status={c.status} className="rounded-xl bg-surface-raised p-3">
          <Who store={store} consent={c} />
          <p className="mt-1 text-xs text-text-secondary"><span className="font-semibold">{STATUS_LABEL[c.status]}</span> · {dayTime(when(c))}{c.decision_actor ? ` · by ${c.decision_actor}` : ''}{c.carried_from ? ` · carried from ${c.carried_from}` : ''}</p>
          {c.reason && <p className="mt-1 break-words text-xs text-text-muted">{c.reason}</p>}
        </li>
      ))}
    </ul>
  )
}

/** Explicit claim of ONE external business Promotion the Seller names (ADU-PROM-01 p.5): never matched or merged by business name. */
function Claims({ store, sellerId, memberId }: { store: CreatorStore; sellerId: string; memberId?: string }) {
  const [ref, setRef] = useState('')
  const [msg, setMsg] = useState<Msg>(null)
  const claims = store.state.claims.filter(c => c.claimant_seller_id === sellerId)
  const send = () => {
    // A Promotion id (CRE-08-PR02; PRM-nnn for one authored in the app) or its public link (…/cre-08-pr02): the exact reference, nothing fuzzy.
    const id = /cre-\d{2}-pr\d{2}\b|prm-\d{3}\b/i.exec(ref)?.[0].toUpperCase()
    if (!id || !memberId) return setMsg({ ok: false, text: 'Enter the Promotion reference exactly, for example CRE-08-PR02 or its shared link.' })
    const r = store.act({ type: 'REQUEST_CLAIM', member: memberId, context: 'SELLER', promotion_id: id })
    setMsg({ ok: r.ok, text: r.message }); if (r.ok) setRef('')
  }
  // CRE-OPS-01: a complaint that a Creator published this business's contact details without consent (ADU-PROM-01 p.10): taken down while Adulis investigates.
  const complain = () => {
    const id = /cre-\d{2}-pr\d{2}\b|prm-\d{3}\b/i.exec(ref)?.[0].toUpperCase()
    if (!id || !memberId) return setMsg({ ok: false, text: 'Enter the Promotion reference exactly, for example CRE-08-PR02 or its shared link.' })
    const r = store.act({ type: 'REPORT', role: 'SELLER', actor: memberId, context: 'SELLER', target_type: 'PROMOTION', target_id: id, reason: 'UNAUTHORIZED_BUSINESS_CONTACT' })
    setMsg({ ok: r.ok, text: r.message }); if (r.ok) setRef('')
  }
  const label: Record<string, string> = { REQUESTED: 'Waiting for the Creator', APPROVED: 'Converted to your Products and Scenes', REJECTED: 'Rejected', DISPUTED: 'Disputed by the Creator: Adulis reviews it' }
  return (
    <section className="mt-8 border-t border-border pt-5" data-claims>
      <h2 className="font-display text-lg font-semibold">Business claims</h2>
      <p className="mt-1 text-xs leading-relaxed text-text-muted">A Creator promoted your business before it was on Adulis? Name that one Promotion. The Creator acknowledges it and tags your Products or Scenes, then you confirm. Adulis never links other references to your business by name. If a Creator published your contact details without your consent, report it instead: Adulis hides it while investigating.</p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end" data-claim-form>
        <div className="min-w-0 flex-1"><TextInput label="Promotion reference" value={ref} onChange={e => setRef(e.target.value)} placeholder="CRE-08-PR02 or the shared link" data-claim-input /></div>
        <Button variant="secondary" onClick={send} data-claim-send>Send claim</Button>
        <Button variant="tertiary" onClick={complain} data-contact-complaint>Report unauthorized contact</Button>
      </div>
      <Result msg={msg} />
      <ul className="mt-3 flex flex-col gap-2">
        {claims.map(c => {
          const promo = store.state.promotions.find(p => p.promotion_id === c.promotion_id)
          const rev = promo && revisionOf(store.state, promo)
          return <li key={c.claim_id} data-claim={c.claim_id} data-status={c.status} data-acknowledged={c.creator_acknowledged} className="rounded-xl bg-surface-raised p-3 text-xs"><span className="block text-sm font-semibold">{c.claim_id} · {c.promotion_id}{rev ? ` · ${rev.title}` : ''}</span><span className="text-text-secondary">{c.status === 'REQUESTED' && c.creator_acknowledged ? 'Acknowledged: confirm it under Requests above' : label[c.status]}{c.dispute_reason ? ` · ${c.dispute_reason}` : ''}</span></li>
        })}
      </ul>
    </section>
  )
}

