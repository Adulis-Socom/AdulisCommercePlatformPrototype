// CRE-IDENTITY-01 (Batch 29D): the Creator application inside the ordinary Mobile App, for the signed-in Account (entry: Buyer You tab). Pre-approval it
// offers only the application: draft, simulated provider links, submit, reply to an information request, close. No badge, public profile or Promotion
// before approval. Every control calls the shared action layer (src/creator/admission.ts) through the session store; nothing is decided here.
// Batch 29E (CRE-MOBILE-01): Creator mode itself is creator-mode.tsx (reuses `CreatorBadge`, `STATE_LABEL`, `SimulatedAuthorization`, `Result`).
import { useState } from 'react'
import { Button } from '../components/ui/Button'
import { Textarea, TextInput } from '../components/ui/Input'
import { useCreators } from '../creator/store'
import { applicationsOf, creatorOf, currentPolicy, latestApplication, linksOf, qualifies, simulatedIdentities, PROVIDER_LABEL, type AdmissionAction } from '../creator/admission'
import { creatorCan } from '../creator/rules'
import { HANDLE_MAX, handleProblem, handleSlug, normalizeHandle } from '../creator/handles'
import type { CreatorProfile, CreatorState, Provider } from '../creator/types'

export const STATE_LABEL: Record<CreatorState, string> = { DRAFT: 'Draft', PENDING_REVIEW: 'Pending review', NEEDS_INFORMATION: 'Information requested', APPROVED: 'Approved', REJECTED: 'Not approved', SUSPENDED: 'Suspended', CLOSED: 'Closed' }
const fmt = (n: number) => n.toLocaleString('en-US')
const when = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)} ${iso.slice(11, 16)}` : '—')

/** The Creator badge and what it does NOT mean (ADU-CRE-01 p.2, p.10). Show it only where `creatorCan(..., 'SHOW_BADGE')` allows. */
export function CreatorBadge() {
  return (
    <div data-creator-badge className="rounded-xl border border-brand/20 bg-brand-muted p-3">
      <span className="inline-flex rounded-full bg-brand px-2.5 py-1 text-[11px] font-semibold text-on-brand">Adulis Creator</span>
      <p className="mt-2 text-xs leading-relaxed text-text-secondary">Adulis reviewed this Creator's social identity. The badge is not a Seller trust level, not an endorsement by TikTok or Instagram, and not an Adulis endorsement of any Product a Creator promotes.</p>
    </div>
  )
}

/** The You-tab row's detail for the signed-in Account: its application state, or null (no application yet). */
export function useCreatorEntry(account: string): string | null | undefined {
  const store = useCreators()
  if (!store) return undefined
  const c = creatorOf(store.state, account)
  return c ? STATE_LABEL[c.state] : null
}

export function CreatorApplication({ account, name, handle }: { account: string; name: string; handle: string }) {
  const store = useCreators()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [authorize, setAuthorize] = useState<Provider | null>(null)
  const [closing, setClosing] = useState(false)
  const [note, setNote] = useState('')
  const creator = store ? creatorOf(store.state, account) : undefined
  const [draft, setDraft] = useState({ name: creator?.display_name ?? name, bio: creator?.bio ?? '' })
  const [startHandle, setStartHandle] = useState(handle)
  if (!store) return null
  const { state } = store
  const run = (action: AdmissionAction) => { const r = store.act(action); setMsg({ ok: r.ok, text: r.message }); return r }
  const policy = currentPolicy(state)
  const threshold = policy ? fmt(policy.follower_threshold) : '—'

  if (!creator) return (
    <div className="flex-1 overflow-y-auto p-5" data-creator-apply="none">
      <h2 className="font-display text-2xl font-semibold">Become an Adulis Creator</h2>
      <p className="mt-2 text-sm leading-relaxed text-text-secondary">Creators recommend Sellers' Products and Scenes to their audience. Adulis reviews every application by hand.</p>
      <ul className="mt-4 flex flex-col gap-2 text-sm leading-relaxed text-text-secondary">
        <li>• At least one TikTok or Instagram account with {threshold} followers or more ({policy?.policy_version}). Followers of several accounts are not added together.</li>
        <li>• You connect each account through the provider's own authorization. Adulis never asks for your password.</li>
        <li>• You keep browsing and buying as a Buyer while Adulis reviews. Your Creator profile, badge and Promotions stay off until approval.</li>
      </ul>
      <div className="mt-5"><HandleField value={startHandle} onChange={v => { setStartHandle(v); setMsg(null) }} /></div>
      <Button size="lg" style={{ width: '100%', marginTop: 20 }} disabled={!!handleProblem(state, startHandle)} onClick={() => run({ type: 'START', account, display_name: name, handle: startHandle })} data-creator-start>Start application</Button>
      <Result msg={msg} />
    </div>
  )

  const app = latestApplication(state, creator.creator_id)
  const links = linksOf(state, creator.creator_id).filter(l => l.status !== 'REVOKED')
  const editable = creatorCan(account, creator, 'EDIT_APPLICATION').allowed && ['DRAFT', 'NEEDS_INFORMATION', 'REJECTED'].includes(creator.state)
  const resubmit = app && app.status !== 'DRAFT'
  const decision = app?.decision
  const explain: Record<CreatorState, string> = {
    DRAFT: 'Connect at least one social identity, check your Creator name and submit.',
    PENDING_REVIEW: `Revision ${creator.revision} is waiting for a Founder Operator. It cannot change while it is reviewed.`,
    NEEDS_INFORMATION: 'Adulis asked for more information. Reply below and submit a new revision.',
    APPROVED: 'Your Creator profile is approved. Switch to Creator mode from the You tab to manage your profile and Promotions.',
    REJECTED: 'This application was not approved. You can prepare and submit a new revision.',
    SUSPENDED: 'Your Creator profile is suspended. Your Buyer account is not affected.',
    CLOSED: 'Your Creator profile is closed. Your Buyer account is not affected.',
  }
  return (
    <>
      <div className="flex-1 overflow-y-auto p-5" data-creator-apply={creator.state}>
        <div className="rounded-xl bg-surface-raised p-4" data-creator-status={creator.state}>
          <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold uppercase tracking-wider text-text-muted">Application</span><span className="rounded-full bg-surface px-2.5 py-1 text-xs font-semibold text-text-primary">{STATE_LABEL[creator.state]}</span></div>
          <p className="mt-2 text-sm leading-relaxed text-text-secondary">{explain[creator.state]}</p>
          {decision && (creator.state === 'NEEDS_INFORMATION' || creator.state === 'REJECTED') && <p data-creator-reason className="mt-2 rounded-lg bg-surface p-3 text-sm text-text-primary">Adulis: {decision.reason}</p>}
          {app && <p className="mt-2 text-xs text-text-muted">Revision {app.revision}{app.submitted_at ? ` · submitted ${when(app.submitted_at)} · judged against ${app.policy_version} (${fmt(app.threshold_snapshot)} followers)` : ''}</p>}
        </div>
        {creatorCan(account, creator, 'SHOW_BADGE').allowed && <div className="mt-4"><CreatorBadge /></div>}

        <div className="mb-3 mt-6 text-xs font-semibold uppercase tracking-wider text-text-muted">Creator profile</div>
        {editable ? (
          <div className="flex flex-col gap-3">
            <TextInput label="Creator name" value={draft.name} maxLength={60} onChange={e => setDraft(d => ({ ...d, name: e.target.value }))} />
            <Textarea label="Short bio" rows={3} value={draft.bio} maxLength={280} onChange={e => setDraft(d => ({ ...d, bio: e.target.value }))} />
            <Button variant="secondary" onClick={() => run({ type: 'EDIT_PROFILE', account, display_name: draft.name, bio: draft.bio })}>Save draft</Button>
            <HandleEditor account={account} creator={creator} />
          </div>
        ) : (
          <div className="rounded-xl bg-surface-raised p-4 text-sm"><div className="font-semibold">{creator.display_name}</div><div className="text-text-muted">{creator.handle}</div>{creator.bio && <p className="mt-1 text-text-secondary">{creator.bio}</p>}</div>
        )}

        <div className="mb-3 mt-6 text-xs font-semibold uppercase tracking-wider text-text-muted">Connected social identities</div>
        {links.length === 0 && <p className="text-sm text-text-muted">None connected yet.</p>}
        <ul className="flex flex-col gap-2">
          {links.map(l => (
            <li key={l.link_id} data-creator-link={l.provider_subject_id} data-link-status={l.status} className="rounded-xl bg-surface-raised p-3">
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0"><span className="block text-sm font-semibold">{PROVIDER_LABEL[l.provider]} · {l.handle}</span><span className="block text-xs text-text-muted">{fmt(l.follower_snapshot.count)} followers · {l.status === 'VERIFIED' ? 'Verified (simulated)' : l.status.replace(/_/g, ' ').toLowerCase()}</span><span className="block break-all font-mono text-[10px] text-text-muted">Provider ID {l.provider_subject_id}</span></span>
                {editable && <button type="button" onClick={() => run({ type: 'UNLINK', account, link_id: l.link_id })} className="min-h-11 flex-shrink-0 px-2 text-xs font-semibold text-danger">Disconnect</button>}
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs leading-relaxed text-text-muted">Adulis identifies each account by its provider ID. The handle is shown for display and may change.</p>
        {editable && (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(policy?.supported_providers ?? []).map(p => <Button key={p} variant="secondary" onClick={() => { setMsg(null); setAuthorize(p) }}>Connect {PROVIDER_LABEL[p]}</Button>)}
            </div>
            <p data-creator-threshold className="mt-3 rounded-lg bg-surface-raised p-3 text-xs leading-relaxed text-text-secondary">{qualifies(state, creator.creator_id) ? `One connected identity meets the ${threshold}-follower threshold.` : `No single connected identity reaches ${threshold} followers yet. An application below the threshold cannot be approved.`}</p>
            {creator.state === 'NEEDS_INFORMATION' && <div className="mt-4"><Textarea label="Your reply to Adulis" rows={3} value={note} maxLength={500} onChange={e => setNote(e.target.value)} /></div>}
            <Button size="lg" style={{ width: '100%', marginTop: 16 }} onClick={() => { const r = run({ type: 'SUBMIT', account, note }); if (r.ok) setNote('') }}>{resubmit ? `Submit revision ${(app?.revision ?? 0) + 1}` : 'Submit application'}</Button>
          </>
        )}
        <Result msg={msg} />

        {applicationsOf(state, creator.creator_id).some(a => a.decision) && (
          <>
            <div className="mb-3 mt-6 text-xs font-semibold uppercase tracking-wider text-text-muted">History</div>
            <ul className="flex flex-col gap-1 text-xs text-text-secondary">{applicationsOf(state, creator.creator_id).filter(a => a.decision).map(a => <li key={a.revision}>Revision {a.revision}: {a.decision!.code.replace(/_/g, ' ').toLowerCase()} · {when(a.decision!.decided_at)}</li>)}</ul>
          </>
        )}
        {creator.state !== 'CLOSED' && (closing
          ? <div className="mt-6 rounded-xl bg-danger-bg p-3 text-sm"><p>Close your Creator profile? Your connected identities are disconnected; your Buyer account stays as it is.</p><div className="mt-2 flex gap-2"><Button size="sm" variant="destructive" onClick={() => { run({ type: 'CLOSE', account }); setClosing(false) }}>Close Creator profile</Button><Button size="sm" variant="tertiary" onClick={() => setClosing(false)}>Keep it</Button></div></div>
          : <button type="button" onClick={() => setClosing(true)} className="mt-6 min-h-11 text-xs font-semibold text-danger">Close Creator profile…</button>)}
      </div>
      {authorize && <SimulatedAuthorization provider={authorize} account={account} handle={handle} onClose={() => setAuthorize(null)} onPick={id => { const r = run({ type: 'LINK', account, provider: authorize, ...id }); if (r.ok) setAuthorize(null) }} msg={msg} />}
    </>
  )
}

/** The labelled stand-in for official provider authorization: no sign-in, no credential field, no network. It returns a fictional provider identity. */
export function SimulatedAuthorization({ provider, account, handle, onClose, onPick, msg }: { provider: Provider; account: string; handle: string; onClose: () => void; onPick: (id: { subject: string; handle: string; followers: number }) => void; msg: { ok: boolean; text: string } | null }) {
  const options = simulatedIdentities(account, handle, provider)
  const [pick, setPick] = useState(options[0].subject)
  const chosen = options.find(o => o.subject === pick)!
  const title = `Simulated ${PROVIDER_LABEL[provider]} authorization (prototype — no real sign-in)`
  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-end bg-black/40" role="dialog" aria-modal="true" aria-label={title} data-creator-authorize={provider} onClick={onClose}>
      <div className="max-h-[90%] overflow-y-auto rounded-t-2xl bg-surface p-5" onClick={e => e.stopPropagation()}>
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        <p className="mt-2 text-xs leading-relaxed text-text-secondary">Nothing is sent to {PROVIDER_LABEL[provider]} and no password is asked. Choose the fictional account this simulated authorization returns: its provider ID and follower count are demonstration values.</p>
        <fieldset className="mt-3 flex flex-col gap-2">
          <legend className="sr-only">Fictional {PROVIDER_LABEL[provider]} account</legend>
          {options.map(o => (
            <label key={o.subject} className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3 ${pick === o.subject ? 'border-brand bg-brand-muted' : 'border-border'}`}>
              <input type="radio" name="simulated-identity" value={o.subject} checked={pick === o.subject} onChange={() => setPick(o.subject)} className="mt-1" />
              <span className="min-w-0 text-sm"><span className="block font-semibold">{o.handle} · {fmt(o.followers)} followers</span><span className="block text-xs text-text-muted">{o.note}</span><span className="block break-all font-mono text-[10px] text-text-muted">{o.subject}</span></span>
            </label>
          ))}
        </fieldset>
        <Result msg={msg && !msg.ok ? msg : null} />
        <div className="mt-4 flex gap-2"><Button style={{ flex: 1 }} onClick={() => onPick(chosen)}>Authorize (simulated)</Button><Button variant="tertiary" onClick={onClose}>Cancel</Button></div>
      </div>
    </div>
  )
}

/**
 * STAB-002: the Adulis handle field with immediate format and availability feedback from the SAME rule the action layer applies again on Save
 * (src/creator/handles.ts). `creatorId` = the Creator whose own current and retired handles are allowed (undefined for a new applicant).
 */
function HandleField({ value, onChange, current, creatorId }: { value: string; onChange: (v: string) => void; current?: string; creatorId?: string }) {
  const store = useCreators()!
  const typed = normalizeHandle(value)
  const own = typed === current
  const problem = own ? null : handleProblem(store.state, value, creatorId)
  return (
    <div data-handle-feedback={own ? 'own' : problem?.code ?? 'ok'}>
      <TextInput label="Adulis handle" value={value} maxLength={HANDLE_MAX + 2} autoCapitalize="none" autoComplete="off" spellCheck={false} data-handle-input
        onChange={e => onChange(e.target.value)} error={problem?.message}
        hint={own ? 'This is your current handle.' : `${typed} is available. Your public link: /c/${handleSlug(typed)}. Your TikTok and Instagram handles stay separate.`} />
    </div>
  )
}
/** STAB-002 (FR-046): change the Creator's own handle with an explicit Save; the action layer validates again and keeps the old handle as an alias. */
export function HandleEditor({ account, creator }: { account: string; creator: CreatorProfile }) {
  const store = useCreators()!
  const [value, setValue] = useState(creator.handle)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const blocked = normalizeHandle(value) === creator.handle || !!handleProblem(store.state, value, creator.creator_id)
  const save = () => { const r = store.act({ type: 'SET_HANDLE', account, handle: value }); setMsg({ ok: r.ok, text: r.message }); if (r.ok) setValue(normalizeHandle(value)) }
  return (
    <div className="flex flex-col gap-2" data-handle-editor>
      <HandleField value={value} onChange={v => { setValue(v); setMsg(null) }} current={creator.handle} creatorId={creator.creator_id} />
      <Button variant="secondary" disabled={blocked} onClick={save} data-handle-save>Save handle</Button>
      <Result msg={msg} />
    </div>
  )
}

export function Result({ msg }: { msg: { ok: boolean; text: string } | null }) {
  if (!msg) return null
  return <p role={msg.ok ? 'status' : 'alert'} data-creator-result={msg.ok ? 'ok' : 'refused'} className={`mt-3 rounded-lg px-3 py-2 text-xs leading-snug text-text-primary ${msg.ok ? 'bg-success-bg' : 'bg-danger-bg'}`}>{msg.ok ? '' : 'Not done: '}{msg.text}</p>
}
