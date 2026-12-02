// CRE-IDENTITY-01 (Batch 29D): Founder Operator review of Creator applications and the versioned admission policy (marketplace dataset only). Same queue,
// drawer and responsive table idiom as operator-marketplace.tsx (rtable rows become cards on a phone, the drawer goes full-screen). Every decision runs
// through the Creator action layer (src/creator/admission.ts): stale revisions, self-approval, policy mismatch and the threshold are refused THERE.
// Not commerce: shown in the current MVP (FDA-131). Batch 29I (CRE-OPS-01) adds suspension, appeals, reports and conflict resolution beside this queue.
import { useState, type CSSProperties } from 'react'
import { Textarea } from '../components/ui/Input'
import { useCreators, type CreatorStore } from '../creator/store'
import { applicationsOf, currentPolicy, latestApplication, openIdentityCases, policyHistory, PROVIDER_LABEL, type Decision } from '../creator/admission'
import { CREATOR_STATES, type CreatorState } from '../creator/types'
import { STATE_LABEL } from './creator-application'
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
