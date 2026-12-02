// CRE-IDENTITY-01 (Batch 29D): Founder Operator review of Creator applications and the versioned admission policy (marketplace dataset only). Same queue,
// drawer and responsive table idiom as operator-marketplace.tsx (rtable rows become cards on a phone, the drawer goes full-screen). Every decision runs
// through the Creator action layer (src/creator/admission.ts): stale revisions, self-approval, policy mismatch and the threshold are refused THERE.
// Not commerce: shown in the current MVP (FDA-131). Batch 29I (CRE-OPS-01) adds suspension, appeals, reports and conflict resolution beside this queue.
import { useState, type CSSProperties } from 'react'
import { Textarea } from '../components/ui/Input'
import { useCreators, type CreatorStore } from '../creator/store'
import { applicationsOf, currentPolicy, latestApplication, openIdentityCases, policyHistory, PROVIDER_LABEL, type Decision } from '../creator/admission'
import { CREATOR_STATES, type CreatorState } from '../creator/types'
import { REASON_TEXT, caseCreator, isModerationCase } from '../creator/moderation'
import { revisionOf, statusOf, type CreatorAction } from '../creator/promotions'
import { currentRevision } from '../creator/authoring'
import { STATE_LABEL } from './creator-application'
import { Portrait, PromotionThumb } from './creator-mode'
import { Block, Drawer, Line } from './operator-marketplace'
import { ACCENT, BG, BORDER, DarkField, MUTED, OperatorButton, OperatorHeader, OperatorState, RAISED, SURFACE, TEXT } from './OperatorConsole'

const th = 'text-[9px] font-semibold uppercase tracking-wider'
const fmt = (n: number) => n.toLocaleString('en-US')
const when = (iso: string | null) => (iso ? `${iso.slice(0, 10)} ${iso.slice(11, 16)}` : '—')
const TONE: Record<CreatorState, 'danger' | 'warning' | 'success' | 'neutral'> = { DRAFT: 'neutral', PENDING_REVIEW: 'warning', NEEDS_INFORMATION: 'warning', APPROVED: 'success', REJECTED: 'danger', SUSPENDED: 'danger', CLOSED: 'neutral' }
type Msg = { ok: boolean; text: string } | null

/** The acting Founder Operator principal (CPD-031: CEO and COO/CTO only; no Staff Operator). */
function ActorSwitch({ store, actor, setActor }: { store: CreatorStore; actor: string; setActor: (id: string) => void }) {
  return (
    <div role="group" aria-label="Acting Founder Operator" className="flex flex-wrap items-center gap-2">
      <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: MUTED }}>Acting as</span>
      <span className="flex rounded-lg p-1" style={{ background: RAISED }}>{store.state.operators.map(o => <button key={o.operator_id} type="button" aria-pressed={actor === o.operator_id} onClick={() => setActor(o.operator_id)} className="rounded px-3 py-2 text-xs font-semibold" style={{ background: actor === o.operator_id ? SURFACE : 'transparent', color: actor === o.operator_id ? ACCENT : MUTED }}>{o.title.replace(/ \(fictional reviewer\)/, '')}</button>)}</span>
    </div>
  )
}
function Result({ msg }: { msg: Msg }) {
  if (!msg) return null
  return <p role={msg.ok ? 'status' : 'alert'} data-creator-result={msg.ok ? 'ok' : 'refused'} className="mt-3 rounded-lg px-3 py-2 text-xs leading-snug" style={{ background: msg.ok ? 'var(--color-success-bg)' : 'var(--color-danger-bg)', color: 'var(--color-text-primary)' }}>{msg.ok ? '' : 'Refused: '}{msg.text}</p>
}

export function CreatorApplicationsPanel() {
  const store = useCreators()!
  const [actor, setActor] = useState(store.state.operators[0]?.operator_id ?? '')
  const [filter, setFilter] = useState<'All' | CreatorState>('All')
  const [open, setOpen] = useState<string | null>(null)
  const { state } = store
  const rows = state.creators.filter(c => filter === 'All' || c.state === filter).sort((a, b) => Number(b.state === 'PENDING_REVIEW') - Number(a.state === 'PENDING_REVIEW') || a.creator_id.localeCompare(b.creator_id))
  const count = (s: CreatorState) => state.creators.filter(c => c.state === s).length
  const best = (creatorId: string) => Math.max(0, ...(latestApplication(state, creatorId)?.follower_evidence.map(e => e.count) ?? []))
  const cases = openIdentityCases(state)
  const cols = 'grid-cols-[72px_1.4fr_130px_150px_70px_90px_110px_84px]'
  return (
    <div className="mx-auto max-w-[1500px] p-8" data-op-panel="creator-applications">
      <OperatorHeader title="Creator applications" description={`${state.creators.length} applications · ${count('PENDING_REVIEW')} pending review · ${count('NEEDS_INFORMATION')} awaiting information · ${count('APPROVED')} approved · fictional demonstration data`} trailing={<OperatorButton variant="secondary" onClick={() => { store.reset(); setOpen(null) }}>Reset Creator demo</OperatorButton>} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <ActorSwitch store={store} actor={actor} setActor={setActor} />
        <div role="group" aria-label="Application state" className="flex flex-wrap rounded-lg p-1" style={{ background: RAISED }}>{(['All', ...CREATOR_STATES] as const).map(v => <button key={v} type="button" aria-pressed={filter === v} onClick={() => setFilter(v)} className="rounded px-3 py-2 text-xs font-semibold" style={{ background: filter === v ? SURFACE : 'transparent', color: filter === v ? ACCENT : MUTED }}>{v === 'All' ? 'All' : STATE_LABEL[v]}</button>)}</div>
      </div>
      <div className="rtable rtable-scroll overflow-hidden rounded-2xl border" style={{ borderColor: BORDER, background: SURFACE, '--rtable-min': '900px' } as CSSProperties}>
        <div className={`rtable-head grid ${cols} gap-3 px-4 py-3 ${th}`} style={{ background: RAISED, color: MUTED }}><span>Creator</span><span>Applicant</span><span>Account</span><span>State</span><span>Revision</span><span>Policy</span><span>Best verified</span><span>Review</span></div>
        {rows.map(c => {
          const app = latestApplication(state, c.creator_id)
          return (
            <div key={c.creator_id} data-cr-app={c.creator_id} data-state={c.state} className={`rtable-row grid ${cols} items-center gap-3 border-t px-4 py-3 text-xs`} style={{ borderColor: BORDER, color: TEXT }}>
              <span className="rtable-primary font-mono font-semibold" style={{ color: ACCENT }}>{c.creator_id}</span>
              <span data-label="Applicant" className="rtable-wide"><span className="block font-semibold">{c.display_name}</span><span style={{ color: MUTED }}>{c.handle}</span></span>
              <span data-label="Account" className="font-mono">{c.account_id}</span>
              <span data-label="State"><OperatorState tone={TONE[c.state]}>{STATE_LABEL[c.state]}</OperatorState></span>
              <span data-label="Revision" className="font-mono">{app?.revision ?? '—'}</span>
              <span data-label="Policy" className="font-mono">{app?.submitted_at ? app.policy_version : '—'}</span>
              <span data-label="Best verified" className="font-mono">{app?.submitted_at ? fmt(best(c.creator_id)) : '—'}</span>
              <span className="rtable-wide"><OperatorButton variant={c.state === 'PENDING_REVIEW' ? 'primary' : 'secondary'} onClick={() => setOpen(c.creator_id)}>{c.state === 'PENDING_REVIEW' ? 'Review' : 'Open'}</OperatorButton></span>
            </div>
          )
        })}
      </div>
      {rows.length === 0 && <p data-op-empty className="mt-4 text-xs" style={{ color: MUTED }}>No applications in this state.</p>}
      <section className="mt-6 rounded-2xl border p-5" style={{ borderColor: BORDER, background: SURFACE }} data-cr-conflicts={cases.length}>
        <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: MUTED }}>Provider identity conflicts · {cases.length} open</h2>
        {cases.length === 0 ? <Line>None open.</Line> : cases.map(k => <p key={k.case_id} data-cr-case={k.case_id} className="mt-2 text-xs leading-relaxed" style={{ color: TEXT }}><span className="font-mono font-semibold" style={{ color: ACCENT }}>{k.case_id}</span> · {when(k.opened_at)} · {k.note}</p>)}
        <p className="mt-3 text-[11px]" style={{ color: MUTED }}>A provider identity held by another Account is refused and recorded here; it is never transferred or merged. Resolution arrives with Creator moderation.</p>
      </section>
      <p className="mt-3 text-[11px]" style={{ color: MUTED }}>Provider identities and follower counts are simulated: no TikTok or Instagram data is fetched. Approval needs one verified identity at or above the threshold of the policy the revision was submitted under; followers are never combined.</p>
      {open && <ApplicationCase key={open} store={store} creatorId={open} actor={actor} setActor={setActor} onClose={() => setOpen(null)} />}
    </div>
  )
}

function ApplicationCase({ store, creatorId, actor, setActor, onClose }: { store: CreatorStore; creatorId: string; actor: string; setActor: (id: string) => void; onClose: () => void }) {
  const { state } = store
  const creator = state.creators.find(c => c.creator_id === creatorId)!
  const current = latestApplication(state, creatorId)!
  // The revision this Operator is looking at is fixed when the case opens; a newer submission is announced, never swapped in silently (STALE_REVISION).
  const [reviewed, setReviewed] = useState(current.revision)
  const [reason, setReason] = useState('')
  const [msg, setMsg] = useState<Msg>(null)
  const app = applicationsOf(state, creatorId).find(a => a.revision === reviewed) ?? current
  const policy = currentPolicy(state)
  const decide = (decision: Decision) => { const r = store.act({ type: 'DECIDE', operator: actor, creator_id: creatorId, reviewed_revision: reviewed, decision, reason }); setMsg({ ok: r.ok, text: r.message }); if (r.ok) setReason('') }
  const holder = state.operators.find(o => o.account_id === creator.account_id)
  return (
    <Drawer title={`${creator.display_name} · Creator application`} id={creatorId} onClose={onClose} width={680}>
      <div className="mb-4"><ActorSwitch store={store} actor={actor} setActor={setActor} /></div>
      {current.revision !== reviewed && (
        <div data-cr-stale className="mb-4 rounded-lg px-3 py-2 text-xs" style={{ background: 'var(--color-warning-bg)', color: 'var(--color-text-primary)' }}>
          Revision {current.revision} was submitted after you opened revision {reviewed}. <button type="button" onClick={() => { setReviewed(current.revision); setMsg(null) }} className="font-semibold underline">Review revision {current.revision}</button>
        </div>
      )}
      <div className="mb-4 flex items-center gap-3" data-cr-identity>
        <Portrait creator={creator} size="sm" />
        <div className="min-w-0"><div className="break-words text-sm font-semibold" style={{ color: TEXT }}>{creator.display_name}</div><div className="text-xs" style={{ color: MUTED }}>{creator.handle}{creator.niche ? ` · ${creator.niche}` : ''}{creator.location ? ` · ${creator.location}` : ''}</div></div>
      </div>
      <div className="grid grid-cols-2 gap-5" data-cr-case-detail={creatorId} data-reviewed={reviewed}>
        <DarkField label="State" value={STATE_LABEL[creator.state]} /><DarkField label="Revision under review" value={`${reviewed} of ${current.revision}`} />
        <DarkField label="Ordinary Account" value={`${creator.account_id}${holder ? ` · held by ${holder.title.replace(/ \(fictional reviewer\)/, '')}` : ''}`} /><DarkField label="Handle (display only)" value={creator.handle} />
        <DarkField label="Judged against" value={app.submitted_at ? `${app.policy_version} · ${fmt(app.threshold_snapshot)} followers` : 'Not submitted'} /><DarkField label="Policy in force now" value={policy ? `${policy.policy_version} · ${fmt(policy.follower_threshold)} followers` : '—'} />
        <DarkField label="Submitted" value={when(app.submitted_at)} /><DarkField label="Market" value={creator.market} />
      </div>
      <Block title="Evidence · linked identities (simulated provider)">
        {app.follower_evidence.length === 0 ? <Line>No identity submitted.</Line> : app.follower_evidence.map(e => {
          const l = state.links.find(x => x.link_id === e.link_id)
          const meets = l?.status === 'VERIFIED' && e.count >= app.threshold_snapshot
          return <p key={e.link_id} data-cr-evidence={l?.provider_subject_id} className="mt-1 text-xs leading-relaxed" style={{ color: TEXT }}>{l ? PROVIDER_LABEL[l.provider] : '?'} · {l?.handle} · <span className="font-mono">{l?.provider_subject_id}</span> · {fmt(e.count)} followers (captured {when(e.captured_at)}) · link {l?.status.toLowerCase().replace(/_/g, ' ')}{meets ? ' · meets the threshold' : ''}</p>
        })}
        <p className="mt-2 text-[11px]" style={{ color: MUTED }}>The provider ID is the identity; handles are display-only. Counts are demonstration values from the simulated authorization.</p>
      </Block>
      {app.response && <Block title="Applicant's reply"><Line>{app.response}</Line></Block>}
      {creator.bio && <Block title="Profile"><Line>{creator.bio}</Line></Block>}
      <Block title="History">
        {applicationsOf(state, creatorId).map(a => <p key={a.revision} className="text-xs leading-relaxed" style={{ color: TEXT }}>Revision {a.revision} · {a.status.toLowerCase().replace(/_/g, ' ')}{a.submitted_at ? ` · submitted ${when(a.submitted_at)}` : ''}{a.decision ? ` · ${a.decision.code.toLowerCase().replace(/_/g, ' ')} by ${a.decision.operator_id} (${a.decision.policy_version}, reviewed revision ${a.decision.reviewed_revision}): ${a.decision.reason}` : ''}</p>)}
      </Block>
      {creator.state === 'PENDING_REVIEW' ? (
        <div className="mt-5" data-cr-actions>
          <Textarea label="Reason shown to the applicant (required to request information or reject)" rows={3} value={reason} onChange={e => setReason(e.target.value)} />
          <div className="mt-3 flex flex-wrap gap-2">
            <OperatorButton onClick={() => decide('APPROVE')}>Approve</OperatorButton>
            <OperatorButton variant="secondary" onClick={() => decide('REQUEST_INFO')}>Request information</OperatorButton>
            <OperatorButton variant="secondary" onClick={() => decide('REJECT')}>Reject</OperatorButton>
          </div>
        </div>
      ) : <p className="mt-5 text-xs" style={{ color: MUTED }}>{creator.state === 'SUSPENDED' ? 'Suspended Creator: suspension, appeal and recovery are handled with Creator moderation.' : 'No pending revision: nothing to decide.'}</p>}
      <Result msg={msg} />
    </Drawer>
  )
}

/**
 * PROM-002 (29F part 2): Seller revocation requests resolved by a Founder Operator through the dispute/revocation route (ADU-PROM-01 p.4; CPD-060), and the
 * read-only list of disputed business claims. Seam for Batch 29I (CRE-OPS-01): Operator review of disputed claims, evidence and appeals belong here.
 */
export function PartnershipCasesPanel() {
  const store = useCreators()!
  const { state } = store
  const [actor, setActor] = useState(state.operators[0]?.operator_id ?? '')
  const [reason, setReason] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState<Msg>(null)
  const pending = state.consents.filter(c => c.status === 'REVOCATION_REQUESTED')
  const disputed = state.claims.filter(c => c.status === 'DISPUTED' || (c.status === 'REQUESTED' && !c.creator_acknowledged))
  const title = (pid: string) => { const p = state.promotions.find(x => x.promotion_id === pid); return state.revisions.find(r => r.promotion_id === pid && r.revision_no === (p?.current_revision ?? p?.draft_revision))?.title ?? pid }
  const resolve = (consent_id: string, decision: 'REVOKE' | 'KEEP') => { const r = store.act({ type: 'RESOLVE_REVOCATION', operator: actor, consent_id, decision, reason: reason[consent_id] ?? '' }); setMsg({ ok: r.ok, text: r.message }) }
  const claimReview = (claim_id: string, decision: 'REJECT_CLAIM' | 'REOPEN_CLAIM') => { const r = store.act({ type: 'RESOLVE_CLAIM', operator: actor, claim_id, decision, reason: reason[claim_id] ?? '' }); setMsg({ ok: r.ok, text: r.message }) }
  return (
    <div className="mx-auto max-w-5xl p-8" data-op-panel="partnership-cases">
      <OperatorHeader title="Partnership cases" description={`${pending.length} revocation request${pending.length === 1 ? '' : 's'} · ${disputed.length} open business claim${disputed.length === 1 ? '' : 's'} · fictional demonstration data`} />
      <div className="mb-4"><ActorSwitch store={store} actor={actor} setActor={setActor} /></div>
      <Result msg={msg} />
      <section className="mt-4 rounded-2xl border p-5" style={{ borderColor: BORDER, background: SURFACE }}>
        <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: MUTED }}>Seller revocation requests</h2>
        {pending.length === 0 && <Line>None waiting.</Line>}
        {pending.map(c => {
          const kase = state.cases.find(k => k.reason === 'CONSENT_REVOCATION' && k.target_id === c.promotion_id && k.status === 'OPEN')
          return (
            <div key={c.consent_id} data-op-revocation={c.consent_id} className="mt-3 border-t pt-3 text-xs" style={{ borderColor: BORDER, color: TEXT }}>
              <p><span className="font-mono font-semibold" style={{ color: ACCENT }}>{kase?.case_id ?? '—'}</span> · {c.promotion_id} "{title(c.promotion_id)}" · {c.creator_id} → {c.seller_id} · {c.consent_id} (revision {c.revision_no})</p>
              <p className="mt-1" style={{ color: MUTED }}>Seller's reason: {c.reason}</p>
              <div className="mt-2 max-w-xl"><Textarea label="Decision reason (required)" rows={2} value={reason[c.consent_id] ?? ''} onChange={e => setReason(r => ({ ...r, [c.consent_id]: e.target.value }))} /></div>
              <div className="mt-2 flex flex-wrap gap-2"><OperatorButton onClick={() => resolve(c.consent_id, 'REVOKE')}>Revoke partnership</OperatorButton><OperatorButton variant="secondary" onClick={() => resolve(c.consent_id, 'KEEP')}>Keep partnership</OperatorButton></div>
            </div>
          )
        })}
        <p className="mt-3 text-[11px]" style={{ color: MUTED }}>Revoking removes the Seller's approval: the Promotion leaves public view at once (Private, consent invalid) and its published revision and evidence are kept. The Creator's content is never edited.</p>
      </section>
      <section className="mt-5 rounded-2xl border p-5" style={{ borderColor: BORDER, background: SURFACE }} data-op-claims={disputed.length}>
        <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: MUTED }}>External business claims</h2>
        {disputed.length === 0 && <Line>None open.</Line>}
        {disputed.map(k => (
          <div key={k.claim_id} data-op-claim={k.claim_id} data-status={k.status} className="mt-3 border-t pt-3 text-xs leading-relaxed" style={{ borderColor: BORDER, color: TEXT }}>
            <p><span className="font-mono font-semibold" style={{ color: ACCENT }}>{k.claim_id}</span> · {k.case_id} · {k.claimant_seller_id} claims {k.promotion_id} "{title(k.promotion_id)}" · {k.status === 'DISPUTED' ? `disputed by the Creator: ${k.dispute_reason}` : 'waiting for the Creator'}</p>
            {/* CRE-OPS-01: Operator review of a disputed claim (RESOLVE_CLAIM; separation of duties and the reason are enforced in src/creator/moderation.ts). */}
            {k.status === 'DISPUTED' && <>
              <div className="mt-2 max-w-xl"><Textarea label="Review reason (required)" rows={2} value={reason[k.claim_id] ?? ''} onChange={e => setReason(r => ({ ...r, [k.claim_id]: e.target.value }))} /></div>
              <div className="mt-2 flex flex-wrap gap-2">
                <OperatorButton variant="secondary" onClick={() => claimReview(k.claim_id, 'REOPEN_CLAIM')}>Claim is valid: ask the Creator again</OperatorButton>
                <OperatorButton variant="secondary" onClick={() => claimReview(k.claim_id, 'REJECT_CLAIM')}>Reject claim</OperatorButton>
              </div>
            </>}
          </div>
        ))}
        <p className="mt-3 text-[11px]" style={{ color: MUTED }}>Undisputed claims complete when the Creator acknowledges and the Seller confirms. A disputed claim is rejected (the external reference stays) or reopened for the Creator's acknowledgement; Adulis never converts a Creator's Promotion without the Creator and the Seller.</p>
      </section>
    </div>
  )
}

/**
 * CRE-OPS-01 (29I): the report-driven Creator moderation queue (CREATOR_PROFILE and PROMOTION cases from Buyer reports and Seller complaints, plus the
 * fixtures' cases). No pre-approval queue of Promotions exists: publication is structural, review starts from a report (ADU-PROM-01 p.10). Restrict,
 * suspend, dismiss, appeal review, restoration after a current recheck and the audited contact correction all run through src/creator/moderation.ts.
 * The reporter is shown as a role only (BUYER / SELLER / BUSINESS / SYSTEM), never an identity.
 */
const CASE_TONE: Record<string, 'danger' | 'warning' | 'success' | 'neutral'> = { OPEN: 'warning', APPEALED: 'warning', ACTIONED: 'danger', DISMISSED: 'neutral' }
export function CreatorModerationPanel() {
  const store = useCreators()!
  const { state } = store
  const [actor, setActor] = useState(state.operators[0]?.operator_id ?? '')
  const [filter, setFilter] = useState<'Open' | 'All'>('Open')
  const [open, setOpen] = useState<string | null>(null)
  const all = state.cases.filter(isModerationCase)
  const rows = all.filter(k => filter === 'All' || k.status === 'OPEN' || k.status === 'APPEALED').sort((a, b) => Number(b.status === 'OPEN' || b.status === 'APPEALED') - Number(a.status === 'OPEN' || a.status === 'APPEALED') || Date.parse(b.opened_at) - Date.parse(a.opened_at))
  const waiting = all.filter(k => k.status === 'OPEN' || k.status === 'APPEALED').length
  const cols = 'grid-cols-[64px_1.3fr_1fr_90px_60px_100px_100px_84px]'
  return (
    <div className="mx-auto max-w-[1500px] p-8" data-op-panel="creator-moderation">
      <OperatorHeader title="Creator moderation" description={`${all.length} cases · ${waiting} waiting (open or appealed) · report-driven: Promotions are never pre-approved one by one · fictional demonstration data`} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <ActorSwitch store={store} actor={actor} setActor={setActor} />
        <div role="group" aria-label="Case filter" className="flex rounded-lg p-1" style={{ background: RAISED }}>{(['Open', 'All'] as const).map(v => <button key={v} type="button" aria-pressed={filter === v} onClick={() => setFilter(v)} className="rounded px-3 py-2 text-xs font-semibold" style={{ background: filter === v ? SURFACE : 'transparent', color: filter === v ? ACCENT : MUTED }}>{v === 'Open' ? 'Waiting' : 'All'}</button>)}</div>
      </div>
      <div className="rtable rtable-scroll overflow-hidden rounded-2xl border" style={{ borderColor: BORDER, background: SURFACE, '--rtable-min': '900px' } as CSSProperties}>
        <div className={`rtable-head grid ${cols} gap-3 px-4 py-3 ${th}`} style={{ background: RAISED, color: MUTED }}><span>Case</span><span>Target</span><span>Reason</span><span>Reported by</span><span>Reports</span><span>Status</span><span>Opened</span><span>Review</span></div>
        {rows.map(k => {
          const creator = caseCreator(state, k)
          return (
            <div key={k.case_id} data-cr-mod={k.case_id} data-status={k.status} data-outcome={k.outcome ?? ''} className={`rtable-row grid ${cols} items-center gap-3 border-t px-4 py-3 text-xs`} style={{ borderColor: BORDER, color: TEXT }}>
              <span className="rtable-primary font-mono font-semibold" style={{ color: ACCENT }}>{k.case_id}</span>
              <span data-label="Target" className="rtable-wide"><span className="block font-semibold">{k.target_type === 'PROMOTION' ? `${k.target_id} · ${titleOf(store, k.target_id)}` : creator?.display_name ?? k.target_id}</span><span style={{ color: MUTED }}>{k.target_type === 'PROMOTION' ? `Promotion by ${creator?.display_name ?? '—'}` : `Creator profile · ${creator?.handle ?? ''}`}</span></span>
              <span data-label="Reason">{REASON_TEXT[k.reason] ?? k.reason}</span>
              <span data-label="Reported by">{k.reporter_kind.toLowerCase()}</span>
              <span data-label="Reports" className="font-mono">{k.reports ?? 1}</span>
              <span data-label="Status"><OperatorState tone={CASE_TONE[k.status]}>{k.status.toLowerCase()}{k.outcome ? ` · ${k.outcome.toLowerCase().replace(/_/g, ' ')}` : ''}</OperatorState></span>
              <span data-label="Opened" className="font-mono">{when(k.opened_at)}</span>
              <span className="rtable-wide"><OperatorButton variant={k.status === 'OPEN' || k.status === 'APPEALED' ? 'primary' : 'secondary'} onClick={() => setOpen(k.case_id)}>{k.status === 'OPEN' || k.status === 'APPEALED' ? 'Review' : 'Open'}</OperatorButton></span>
            </div>
          )
        })}
      </div>
      {rows.length === 0 && <p data-op-empty className="mt-4 text-xs" style={{ color: MUTED }}>No cases waiting.</p>}
      <p className="mt-3 text-[11px]" style={{ color: MUTED }}>Restriction and suspension remove every public projection at once (Search, profile, Promotion detail, Following, Collections, For You, shared links). Restoration re-checks eligibility now and returns Promotions only through the Creator's revalidation. An Operator who holds an Account concerned cannot decide; an appeal goes to the other Founder Operator. Staff Operators are not active.</p>
      {open && <ModerationCase key={open} store={store} caseId={open} actor={actor} setActor={setActor} onClose={() => setOpen(null)} />}
    </div>
  )
}
const titleOf = (store: CreatorStore, pid: string) => { const p = store.state.promotions.find(x => x.promotion_id === pid); return p ? revisionOf(store.state, p)?.title ?? pid : pid }

function ModerationCase({ store, caseId, actor, setActor, onClose }: { store: CreatorStore; caseId: string; actor: string; setActor: (id: string) => void; onClose: () => void }) {
  const { state, world } = store
  const k = state.cases.find(x => x.case_id === caseId)!
  const creator = caseCreator(state, k)
  const promo = k.target_type === 'PROMOTION' ? state.promotions.find(p => p.promotion_id === k.target_id) : undefined
  const [reason, setReason] = useState('')
  const [msg, setMsg] = useState<Msg>(null)
  const run = (a: CreatorAction) => { const r = store.act(a); setMsg({ ok: r.ok, text: r.message }); if (r.ok) setReason('') }
  const ev = k.evidence
  const restorable = (k.status === 'ACTIONED' || k.status === 'APPEALED') && (k.outcome === 'RESTRICT_PROMOTION' || k.outcome === 'SUSPEND_CREATOR')
  return (
    <Drawer title={`${REASON_TEXT[k.reason] ?? k.reason} · ${k.target_type === 'PROMOTION' ? 'Promotion' : 'Creator profile'}`} id={k.case_id} onClose={onClose} width={680}>
      <div className="mb-4"><ActorSwitch store={store} actor={actor} setActor={setActor} /></div>
      {(creator || promo) && (
        <div className="mb-4 flex items-center gap-3" data-cr-identity>
          {promo && revisionOf(state, promo) && <PromotionThumb images={revisionOf(state, promo)!.images} title={revisionOf(state, promo)!.title} className="h-16 w-12 rounded-md text-sm" />}
          {creator && <Portrait creator={creator} size="xs" />}
          <div className="min-w-0 text-xs" style={{ color: TEXT }}><div className="break-words font-semibold">{promo ? revisionOf(state, promo)?.title ?? promo.promotion_id : creator?.display_name}</div><div style={{ color: MUTED }}>{creator ? `${creator.display_name} · ${creator.handle}` : ''}</div></div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-5" data-cr-mod-detail={k.case_id} data-status={k.status}>
        <DarkField label="Status" value={`${k.status.toLowerCase()}${k.outcome ? ` · ${k.outcome.toLowerCase().replace(/_/g, ' ')}` : ''}`} /><DarkField label="Reported by" value={`${k.reporter_kind.toLowerCase()} · ${k.reports ?? 1} report${(k.reports ?? 1) === 1 ? '' : 's'} (identities withheld)`} />
        <DarkField label="Creator" value={creator ? `${creator.display_name} · ${creator.creator_id} · ${STATE_LABEL[creator.state]}` : '—'} /><DarkField label="Promotion now" value={promo ? `${promo.promotion_id} · ${statusOf(state, world, promo).state.toLowerCase()}` : '—'} />
        <DarkField label="Opened" value={when(k.opened_at)} /><DarkField label="Decided" value={k.decided_at ? `${when(k.decided_at)} by ${k.operator_id}` : '—'} />
      </div>
      <Block title="Evidence snapshot (taken at intake, immutable)">
        {ev ? <div data-cr-evidence-snapshot={ev.content_hash ?? ev.creator_id} className="text-xs leading-relaxed" style={{ color: TEXT }}>
          <p>Creator {ev.display_name} ({ev.handle}) · {ev.creator_state.toLowerCase()} at {when(ev.captured_at)}</p>
          {ev.promotion_id && <p>{ev.promotion_id} revision {ev.revision_no} · hash <span className="font-mono">{ev.content_hash}</span> · {ev.promotion_state?.toLowerCase()} · "{ev.title}"</p>}
          {ev.promotion_id && <p>{ev.target_kind === 'EXTERNAL_BUSINESS' ? `External business: ${ev.business}` : `Seller ${ev.business} · targets ${ev.targets.join(', ') || '—'}`}</p>}
          <p style={{ color: MUTED }}>Reporter's words: {ev.details || '—'}</p>
        </div> : <Line>{k.note}</Line>}
      </Block>
      {k.appeal && <Block title="Creator's appeal"><p data-cr-appeal={k.appeal.outcome ?? 'pending'} className="text-xs leading-relaxed" style={{ color: TEXT }}>{when(k.appeal.at)} · {k.appeal.statement}{k.appeal.outcome ? ` · ${k.appeal.outcome.toLowerCase()} by ${k.appeal.operator_id}: ${k.appeal.reason}` : ' · waiting for review by the other Founder Operator'}</p></Block>}
      <Block title="History (append-only)">
        <ol data-cr-history={(k.history ?? []).length}>
          {(k.history ?? []).length === 0 && <Line>Recorded before this session: {k.note}</Line>}
          {(k.history ?? []).map((e, i) => <li key={i} data-cr-event={e.action} className="text-xs leading-relaxed" style={{ color: TEXT }}>{when(e.at)} · <span className="font-mono">{e.actor}</span> · {e.action.toLowerCase().replace(/_/g, ' ')} → {e.status.toLowerCase()}{e.outcome ? ` (${e.outcome.toLowerCase().replace(/_/g, ' ')})` : ''}{e.note ? ` · ${e.note}` : ''}</li>)}
        </ol>
      </Block>
      {(k.status === 'OPEN' || k.status === 'APPEALED' || restorable) && (
        <div className="mt-5" data-cr-mod-actions>
          <Textarea label="Decision reason (required; shown to the Creator without the reporter)" rows={3} value={reason} onChange={e => setReason(e.target.value)} />
          <div className="mt-3 flex flex-wrap gap-2">
            {k.status === 'OPEN' && promo && <OperatorButton onClick={() => run({ type: 'DECIDE_CASE', operator: actor, case_id: k.case_id, decision: 'RESTRICT_PROMOTION', reason })}>Restrict Promotion</OperatorButton>}
            {k.status === 'OPEN' && <OperatorButton variant={promo ? 'secondary' : 'primary'} onClick={() => run({ type: 'DECIDE_CASE', operator: actor, case_id: k.case_id, decision: 'SUSPEND_CREATOR', reason })}>Suspend Creator</OperatorButton>}
            {k.status === 'OPEN' && <OperatorButton variant="secondary" onClick={() => run({ type: 'DECIDE_CASE', operator: actor, case_id: k.case_id, decision: 'DISMISS', reason })}>Dismiss</OperatorButton>}
            {restorable && <OperatorButton variant={k.status === 'APPEALED' ? 'primary' : 'secondary'} onClick={() => run({ type: 'RESTORE', operator: actor, case_id: k.case_id, reason })}>{k.outcome === 'SUSPEND_CREATOR' ? 'Restore Creator (recheck now)' : 'Lift restriction (recheck now)'}</OperatorButton>}
            {k.status === 'APPEALED' && <OperatorButton variant="secondary" onClick={() => run({ type: 'UPHOLD', operator: actor, case_id: k.case_id, reason })}>Uphold decision</OperatorButton>}
          </div>
        </div>
      )}
      {promo && <ContactCorrection store={store} promotionId={promo.promotion_id} actor={actor} onResult={setMsg} />}
      <Result msg={msg} />
    </Drawer>
  )
}

/** The audited Founder Operator safety correction of external business contact data (CORRECT_CONTACT, 29F action; outside the Creator's monthly limit). */
function ContactCorrection({ store, promotionId, actor, onResult }: { store: CreatorStore; promotionId: string; actor: string; onResult: (m: Msg) => void }) {
  const promo = store.state.promotions.find(p => p.promotion_id === promotionId)!
  const ext = currentRevision(store.state, promo)?.external
  const [phones, setPhones] = useState(ext?.phones.join(', ') ?? '')
  const [website, setWebsite] = useState(ext?.website ?? '')
  const [address, setAddress] = useState(ext?.address ?? '')
  const [socials, setSocials] = useState(ext?.social_links.join(', ') ?? '')
  const [why, setWhy] = useState('')
  if (!ext) return null
  const list = (v: string) => v.split(',').map(x => x.trim()).filter(Boolean)
  const save = () => { const r = store.act({ type: 'CORRECT_CONTACT', operator: actor, promotion_id: promotionId, external: { business_name: ext.business_name, phones: list(phones), website: website.trim() || null, address: address.trim() || null, social_links: list(socials) }, reason: why }); onResult({ ok: r.ok, text: r.message }); if (r.ok) setWhy('') }
  const field = (label: string, value: string, set: (v: string) => void, hook: string) => (
    <label className="flex flex-col text-[9px] font-semibold uppercase tracking-wider" style={{ color: MUTED }}>{label}
      <input value={value} onChange={e => set(e.target.value)} data-cr-correct-field={hook} className="mt-1 h-10 rounded-lg border px-3 text-sm normal-case tracking-normal" style={{ borderColor: BORDER, background: BG, color: TEXT }} />
    </label>
  )
  return (
    <Block title={`Contact correction · ${ext.business_name}`}>
      <div className="grid gap-3" data-cr-correct={promotionId}>
        {field('Phones (comma separated)', phones, setPhones, 'phones')}{field('Website', website, setWebsite, 'website')}{field('Address', address, setAddress, 'address')}{field('Social links (comma separated)', socials, setSocials, 'social')}
        <Textarea label="Why (required, audited)" rows={2} value={why} onChange={e => setWhy(e.target.value)} />
        <div><OperatorButton variant="secondary" onClick={save}>Publish corrected contact data</OperatorButton></div>
      </div>
      <p className="mt-2 text-[11px]" style={{ color: MUTED }}>A safety correction publishes a new revision at once and is recorded as its own audited case; the previous revision stays as evidence and the Creator's monthly contact allowance is unchanged.</p>
    </Block>
  )
}

export function CreatorPolicyPanel() {
  const store = useCreators()!
  const [actor, setActor] = useState(store.state.operators[0]?.operator_id ?? '')
  const policy = currentPolicy(store.state)
  const [value, setValue] = useState(String(policy?.follower_threshold ?? ''))
  const [msg, setMsg] = useState<Msg>(null)
  const publish = () => { const r = store.act({ type: 'SET_POLICY', operator: actor, threshold: Number(value) }); setMsg({ ok: r.ok, text: r.message }) }
  return (
    <div className="mx-auto max-w-5xl p-8" data-op-panel="creator-policy">
      <OperatorHeader title="Creator admission policy" description="Versioned: a change publishes a new version; applications keep the version they were judged against" />
      <div className="mb-4"><ActorSwitch store={store} actor={actor} setActor={setActor} /></div>
      <section className="rounded-2xl border p-5" style={{ borderColor: BORDER, background: SURFACE }} data-cr-policy={policy?.policy_version}>
        <div className="grid grid-cols-2 gap-5">
          <DarkField label="In force" value={policy ? `${policy.policy_version} · since ${when(policy.effective_at)}` : '—'} /><DarkField label="Threshold" value={policy ? `${fmt(policy.follower_threshold)} followers on ONE verified account` : '—'} />
          <DarkField label="Providers" value={policy?.supported_providers.map(p => PROVIDER_LABEL[p]).join(', ') ?? '—'} /><DarkField label="Market" value={policy?.market ?? '—'} />
        </div>
        <div className="mt-5 flex flex-wrap items-end gap-2">
          <label className="flex flex-col text-[9px] font-semibold uppercase tracking-wider" style={{ color: MUTED }}>New follower threshold
            <input type="number" min={1} step={1} inputMode="numeric" value={value} onChange={e => setValue(e.target.value)} className="mt-1 h-10 w-44 rounded-lg border px-3 text-sm" style={{ borderColor: BORDER, background: BG, color: TEXT }} />
          </label>
          <OperatorButton onClick={publish}>Publish new version</OperatorButton>
        </div>
        <Result msg={msg} />
        <p className="mt-3 text-[11px]" style={{ color: MUTED }}>The 25,000 default is provisional (ADU-CRE-01 p.4). A pending revision submitted under an earlier version cannot be approved under a different threshold: request information so the applicant resubmits.</p>
      </section>
      <section className="mt-5 rounded-2xl border p-5" style={{ borderColor: BORDER, background: SURFACE }}>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider" style={{ color: MUTED }}>Version history</h2>
        {policyHistory(store.state).map(p => <p key={p.policy_version} data-cr-policy-version={p.policy_version} data-status={p.status} className="border-t py-2 text-xs first:border-t-0" style={{ borderColor: BORDER, color: TEXT }}><span className="font-mono font-semibold" style={{ color: ACCENT }}>{p.policy_version}</span> · {fmt(p.follower_threshold)} followers · {p.status.toLowerCase()} · effective {when(p.effective_at)} · <span style={{ color: MUTED }}>{p.provenance}</span></p>)}
      </section>
    </div>
  )
}
