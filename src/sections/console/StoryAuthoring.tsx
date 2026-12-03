import { useMemo, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { TextInput } from '../../components/ui/Input'
import { DEFAULT_SNAPSHOT, type Moment, type SellerId } from '../../demo-data'
import { DEFAULT_STORY_MINUTES, changeLiveDuration, clockIso, clockMinutes, expiryMinute, formatDuration, formatLeft, marketTime, parseStoryDuration, splitMinutes, storyMinutes } from '../../story-duration'
import { STORY_LIFETIME_HOURS, linkableProducts, readiness, sceneVisibility, storyPhase, toThumbnail, useWorkspace, type StoryPhase, type WsStory } from '../../seller-workspace'
import { Card, Notice, SelectField, Thumb } from './kit'
import { isLegacy } from '../../marketplace/registry'
import { CATALOGUE } from '../../marketplace/import'

/** SC-005: Seller Stories (ADU-STORY-01). One still photo, optional short text, at most one same-Seller Product or Scene link. STORY-01: a custom duration
 *  of 1 minute to 24 hours (src/story-duration.ts), counted from the actual publication on the shared prototype clock. */

const ACCEPT = ['image/jpeg', 'image/png', 'image/webp']
const PHASE: Record<StoryPhase, { label: string; cls: string }> = {
  draft: { label: 'Draft', cls: 'bg-surface-raised text-text-muted' }, live: { label: 'Live', cls: 'bg-success-bg' }, expired: { label: 'Expired', cls: 'bg-surface-raised text-text-muted' },
  withdrawn: { label: 'Withdrawn', cls: 'bg-surface-raised text-text-muted' }, hidden: { label: 'Hidden', cls: 'bg-warning-bg' },
}
/** Market time of a minute on the prototype clock (snapshot + clock, +03:00). */
const marketAt = (minute: number) => marketTime(clockIso(DEFAULT_SNAPSHOT.at, minute))

/** STORY-01: hours + minutes, validated together (1 minute..24 hours, whole numbers). The message sits under Hours; Minutes points to it. */
function DurationFields({ id, hours, minutes, onChange, error }: { id: string; hours: string; minutes: string; onChange: (h: string, m: string) => void; error?: string }) {
  return (
    <div data-story-duration className="grid grid-cols-2 gap-4">
      <TextInput id={`${id}-hours`} label="Hours" inputMode="numeric" value={hours} onChange={e => onChange(e.target.value, minutes)} error={error} />
      <TextInput id={`${id}-minutes`} label="Minutes" inputMode="numeric" value={minutes} onChange={e => onChange(hours, e.target.value)} aria-describedby={error ? `${id}-hours-help` : undefined} />
    </div>
  )
}

export default function StoryAuthoring({ sellerId, at: atMoment }: { sellerId: SellerId; at: Moment }) {
  const { state, dispatch } = useWorkspace()
  const [editing, setEditing] = useState<{ id: string | null } | null>(null)
  const [changing, setChanging] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const stories = Object.values(state.stories).filter(s => s.seller === sellerId).sort((a, b) => Number(b.id.slice(-3)) - Number(a.id.slice(-3)))
  if (editing) return <StoryEditor key={editing.id ?? 'new'} sellerId={sellerId} at={atMoment} id={editing.id} onBack={m => { setEditing(null); if (m) setNotice(m) }} />
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><p className="max-w-2xl text-sm text-text-muted">A Story is one photo with optional short text and one link to your own Product or Scene. You choose how long it stays live, from 1 minute to 24 hours. Buyers cannot reply, react or comment.</p><Button onClick={() => { setNotice(''); setEditing({ id: null }) }}>Create Story</Button></div>
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3 text-xs" role="group" aria-label="Prototype clock">
        <span data-story-clock className="font-semibold">Prototype clock: {marketAt(clockMinutes(state.clockHours))}</span><span className="text-text-muted">Simulated Market time (+{formatDuration(clockMinutes(state.clockHours))} since the start), so expiry can be seen without waiting.</span>
        <span className="flex-1" />
        {[['+1 min', 1], ['+30 min', 30], ['+1 h', 60], ['+12 h', 720], ['+24 h', 1440]].map(([label, m]) => <Button key={label} size="sm" variant="secondary" onClick={() => dispatch({ type: 'clock', hours: Number(m) / 60 })}>{label}</Button>)}
        <Button size="sm" variant="tertiary" onClick={() => dispatch({ type: 'clock', hours: -state.clockHours })} disabled={state.clockHours === 0} title="Rewinds the clock. Stories that already expired stay expired; live ones keep their remaining time.">Reset clock</Button>
      </div>
      {notice && <div className="mb-4"><Notice tone="success" role="status">{notice}</Notice></div>}
      {!isLegacy && <CatalogueStories sellerId={sellerId} clockHours={state.clockHours} />}
      {stories.length === 0
        ? <div className="rounded-2xl border border-dashed border-border-strong bg-surface p-10 text-center"><div className="font-display text-lg font-semibold">No Stories yet</div><p className="mt-1 text-sm text-text-muted">Share a photo that links to a Product or Scene. It disappears when its duration (up to 24 hours) ends.</p></div>
        : <ul className="overflow-hidden rounded-2xl border border-border bg-surface">{stories.map(story => {
          const { phase, minutesLeft } = storyPhase(story, state, atMoment)
          const end = expiryMinute(story)
          const target = story.link ? (story.link.kind === 'product' ? linkableProducts(state, sellerId, atMoment, true).find(p => p.id === story.link!.id)?.name : state.scenes[story.link.id]?.caption) : null
          return (
            <li key={story.id} data-story-id={story.id} data-story-phase={phase} className="flex flex-wrap items-center gap-4 border-t border-border p-4 first:border-t-0">
              <Thumb src={story.image} label="Story" className="h-14 w-14" />
              <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">{story.text || 'Photo only'}</div><div className="font-mono text-[10px] text-text-muted">{story.id}{target ? ` · links to ${target}` : ''}{phase === 'live' || phase === 'hidden' ? ` · ${formatLeft(minutesLeft)}` : ''}</div><div data-story-expiry className="text-xs text-text-muted">{phase === 'draft' ? `Duration ${formatDuration(storyMinutes(story))}, counted from publication` : end !== null ? `${formatDuration(storyMinutes(story))} · ${phase === 'live' || phase === 'hidden' ? 'expires' : 'ended or ends'} ${marketAt(end)}` : ''}</div>{phase === 'hidden' && <div className="text-xs text-warning">Hidden from Buyers: the linked {story.link?.kind} is not available right now.</div>}</div>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${PHASE[phase].cls}`}>{PHASE[phase].label}</span>
              {(phase === 'live' || phase === 'hidden') && <><Button size="sm" variant="tertiary" aria-expanded={changing === story.id} onClick={() => setChanging(changing === story.id ? null : story.id)}>Change duration</Button><Button size="sm" variant="tertiary" onClick={() => dispatch({ type: 'story', item: { ...story, status: 'withdrawn' } }, 'Story withdrawn. Buyers no longer see it.')}>Withdraw</Button></>}
              {changing === story.id && (phase === 'live' || phase === 'hidden') && <ChangeDuration key={story.id} story={story} clockHours={state.clockHours} onDone={() => setChanging(null)} />}
              {phase === 'draft' && <><Button size="sm" variant="secondary" aria-label={`Edit draft ${story.id}`} onClick={() => { setNotice(''); setEditing({ id: story.id }) }}>Edit</Button><Button size="sm" variant="tertiary" aria-label={`Delete draft ${story.id}`} onClick={() => dispatch({ type: 'remove', collection: 'stories', id: story.id }, 'Story draft deleted.')}>Delete</Button></>}
            </li>
          )
        })}</ul>}
    </div>
  )
}

function StoryEditor({ sellerId, at, id, onBack }: { sellerId: SellerId; at: Moment; id: string | null; onBack: (message?: string) => void }) {
  const { state, dispatch, next } = useWorkspace()
  // Only a draft reopens for editing; a published, expired or withdrawn Story is never editable.
  const draft = id && state.stories[id]?.status === 'draft' ? state.stories[id] : null
  const [image, setImage] = useState<string | null>(draft?.image ?? null); const [alt, setAlt] = useState(draft?.alt ?? ''); const [text, setText] = useState(draft?.text ?? '')
  const [kind, setKind] = useState<'none' | 'product' | 'scene'>(draft?.link?.kind ?? 'none'); const [target, setTarget] = useState(draft?.link?.id ?? '')
  const [attempted, setAttempted] = useState(false); const [fileError, setFileError] = useState('')
  const initialDuration = splitMinutes(draft ? storyMinutes(draft) : DEFAULT_STORY_MINUTES)
  const [hours, setHours] = useState(String(initialDuration.hours)); const [mins, setMins] = useState(String(initialDuration.minutes))
  const duration = parseStoryDuration(hours, mins)
  const summary = useRef<HTMLDivElement>(null)
  const products = linkableProducts(state, sellerId, at)
  const scenes = useMemo(() => Object.values(state.scenes).filter(s => s.seller === sellerId && sceneVisibility(s, state, at) === 'public'), [state, sellerId, at])
  const setup = state.setup[sellerId]
  const published = linkableProducts(state, sellerId, at, true).length
  const notReady = setup && !readiness(setup, published).every(i => i.done)
  const linkName = kind === 'product' ? products.find(p => p.id === target)?.name : kind === 'scene' ? scenes.find(s => s.id === target)?.caption : undefined

  const onFile = async (file: File | undefined) => {
    if (!file) return
    if (!ACCEPT.includes(file.type)) { setFileError('Choose one JPEG, PNG or WebP photo. Video is not supported.'); return }
    if (file.size > 10 * 1024 * 1024) { setFileError('That photo is larger than 10 MB.'); return }
    setFileError(''); setImage(await toThumbnail(file, 720))
  }
  const problems = (): string[] => {
    const list: string[] = []
    if (notReady) list.push('Complete your Store setup before publishing a Story.')
    if (!duration.ok) list.push(duration.error)
    if (!image) list.push('Choose one photo.')
    if (image && alt.trim().length < 3) list.push('Describe the photo for people who cannot see it.')
    if (kind !== 'none' && !target) list.push(`Choose the ${kind} to link, or choose “No link”.`)
    else if (kind !== 'none' && !(kind === 'product' ? products : scenes).some(x => x.id === target)) list.push(`The ${kind} you linked is not available right now. Choose another or “No link”.`)
    return list
  }
  const errors = attempted ? problems() : []
  // STORY-01: the exact duration is stored; expiry = the ACTUAL publication time (the clock now) + duration, never the draft's creation time.
  const build = (status: WsStory['status']): WsStory => ({ id: draft?.id ?? next('story'), seller: sellerId, image, alt, text: text.trim(), link: kind === 'none' || !target ? null : { kind, id: target }, status, publishedAt: status === 'published' ? state.clockHours : null, durationMinutes: duration.ok ? duration.minutes : DEFAULT_STORY_MINUTES })
  const publish = () => {
    if (problems().length) { setAttempted(true); requestAnimationFrame(() => summary.current?.focus()); return }
    dispatch({ type: 'story', item: build('published') }, 'Story published (simulated).'); onBack(`Story published (simulated). It stays live for ${duration.ok ? formatDuration(duration.minutes) : ''}, until ${duration.ok ? marketAt(clockMinutes(state.clockHours) + duration.minutes) : ''}.`)
  }
  const saveDraft = () => {
    if (!image || !duration.ok) { setAttempted(true); requestAnimationFrame(() => summary.current?.focus()); return }
    dispatch({ type: 'story', item: build('draft') }, 'Story draft saved.'); onBack('Draft saved.')
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between"><h2 className="font-display text-2xl font-semibold">{draft ? 'Edit draft Story' : 'Create Story'}{draft && <span className="ml-2 font-mono text-xs font-normal text-text-muted">{draft.id}</span>}</h2><Button variant="tertiary" onClick={() => onBack()}>← Back to Stories</Button></div>
      {notReady && <div className="mb-4"><Notice tone="warning" role="status" title="Store setup is incomplete">Stories can be published once your Store setup is ready. You can still save a draft.</Notice></div>}
      {errors.length > 0 && <div ref={summary} tabIndex={-1} role="alert" className="mb-4 rounded-xl border border-danger bg-danger-bg p-4 text-sm outline-none"><ul className="list-disc pl-5">{errors.map(e => <li key={e}>{e}</li>)}</ul></div>}
      <div className="grid grid-cols-[1.2fr_.8fr] gap-5 max-lg:grid-cols-1">
        <div className="flex flex-col gap-5">
          <Card step="01" title="Photo" hint="One still photo. Backgrounds are not removed. Photos stay in this session only.">
            <label className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-border bg-surface px-4 text-sm font-semibold hover:bg-surface-raised">{image ? 'Replace photo' : 'Choose photo'}<input type="file" accept={ACCEPT.join(',')} className="sr-only" onChange={e => { void onFile(e.target.files?.[0]); e.target.value = '' }} /></label>
            {fileError && <p role="alert" className="mt-2 text-xs text-danger">{fileError}</p>}
            {image && <div className="mt-3"><TextInput label="Photo description (for people who cannot see it)" value={alt} onChange={e => setAlt(e.target.value)} maxLength={140} /></div>}
          </Card>
          <Card step="02" title="Short text (optional)"><TextInput label="Text" value={text} onChange={e => setText(e.target.value)} maxLength={120} hint={`${text.length} / 120. A Story cannot announce a discount that is not already active on the Product.`} /></Card>
          <Card step="03" title="Link (optional)" hint="At most one of your own Products or Scenes. Eligible items only.">
            <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
              <SelectField label="Link to" value={kind} onChange={v => { setKind(v as typeof kind); setTarget('') }} options={[{ value: 'none', label: 'No link' }, { value: 'product', label: 'A Product' }, { value: 'scene', label: 'A Scene' }]} />
              {kind === 'product' && <SelectField label="Product" value={target} onChange={setTarget} placeholder="Choose a Product" options={products.map(p => ({ value: p.id, label: p.name }))} />}
              {kind === 'scene' && <SelectField label="Scene" value={target} onChange={setTarget} placeholder={scenes.length ? 'Choose a Scene' : 'No public Scenes yet'} options={scenes.map(s => ({ value: s.id, label: s.caption || s.id }))} disabled={!scenes.length} />}
            </div>
            {kind === 'scene' && !scenes.length && <p className="mt-2 text-xs text-text-muted">Only published, public Scenes can be linked. A Private Scene cannot be exposed through a Story.</p>}
          </Card>
          <Card step="04" title="How long it stays live" hint="From 1 minute to 24 hours, in whole minutes. The time counts from when you publish, not from now.">
            <DurationFields id="story-duration" hours={hours} minutes={mins} onChange={(h, m) => { setHours(h); setMins(m) }} error={!duration.ok && (attempted || hours.trim() !== '' || mins.trim() !== '') ? duration.error : undefined} />
            {duration.ok && <p data-expiry-preview role="status" className="mt-2 text-sm">Live for <span className="font-semibold">{formatDuration(duration.minutes)}</span>. Published now ({marketAt(clockMinutes(state.clockHours))}), it would expire <span className="font-semibold">{marketAt(clockMinutes(state.clockHours) + duration.minutes)}</span>.</p>}
          </Card>
          <div className="sticky bottom-0 z-10 flex gap-2 border-t border-border bg-background/95 py-3 backdrop-blur"><Button variant="secondary" onClick={saveDraft}>Save draft</Button><Button onClick={publish}>Publish Story</Button>{draft && <Button variant="tertiary" onClick={() => { dispatch({ type: 'remove', collection: 'stories', id: draft.id }); onBack('Draft deleted.') }}>Delete draft</Button>}</div>
        </div>
        <aside aria-label="Story preview" className="h-fit lg:sticky lg:top-4">
          <div className="mx-auto w-64 overflow-hidden rounded-3xl border border-border bg-ink">
            <div className="relative aspect-[9/16]">
              {image ? <img src={image} alt={alt || 'Story photo'} className="absolute inset-0 h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-xs text-white/70">No photo yet</div>}
              <div className="absolute inset-x-0 top-0 h-1.5 bg-white/30"><div className="h-full w-full bg-white/80" /></div>
              {text && <p className="absolute inset-x-3 bottom-16 rounded-lg bg-black/55 p-2 text-sm text-white">{text}</p>}
              {linkName && <span className="absolute inset-x-3 bottom-4 rounded-full bg-white px-3 py-2 text-center text-xs font-semibold text-ink">View {kind === 'product' ? 'Product' : 'Scene'}: {linkName}</span>}
            </div>
          </div>
          <p className="mt-2 text-center text-[11px] text-text-muted">Buyer preview · simulated · {duration.ok ? `expires ${formatDuration(duration.minutes)} after publication` : 'choose a duration'}</p>
        </aside>
      </div>
    </div>
  )
}

/** DEMO-002: the Stories the dataset supplies for this Seller, each with the dataset's own state (Live, Expired, Withdrawn, Draft, or Hidden and why). Read-only; a Live Story ages with the prototype clock. */
function CatalogueStories({ sellerId, clockHours }: { sellerId: string; clockHours: number }) {
  const mine = CATALOGUE.stories.filter(s => s.seller_id === sellerId)
  if (mine.length === 0) return null
  const name = (id: string) => CATALOGUE.products.find(p => p.product_id === id)?.name ?? CATALOGUE.scenes.find(x => x.scene_id === id)?.title ?? id
  return (
    <section data-catalogue-stories className="mb-4 rounded-2xl border border-border bg-surface p-4">
      <h3 className="font-display text-lg font-semibold">Stories from your catalogue</h3>
      <p className="mt-1 text-xs text-text-muted">These Stories come with your catalogue and are read-only. Each shows the state the catalogue gives it; a Live Story expires 24 hours after it was posted.</p>
      <ul className="mt-2 divide-y divide-border">{mine.map(s => {
        const hours = s.age_hours === null ? null : s.age_hours + clockHours
        const state = s.expected_state === 'Live' && hours !== null && hours >= STORY_LIFETIME_HOURS ? 'Expired' : s.expected_state
        return (
          <li key={s.story_id} data-catalogue-story={s.story_id} data-story-state={state} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
            <span className="min-w-0 flex-1"><span className="block font-semibold">{s.text || 'No text'}</span><span className="text-xs text-text-muted"><span className="font-mono">{s.story_id}</span> · {s.link_id ? `links to ${name(s.link_id)} (${s.link_id})` : 'no link yet'}{hours === null ? ' · not posted' : ` · posted ${s.age_hours} h before the snapshot`}</span></span>
            <span data-story-pill className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${state === 'Live' ? 'bg-success-bg' : state.startsWith('Hidden') ? 'bg-warning-bg' : 'bg-surface-raised text-text-muted'}`}>{state}</span>
          </li>
        )
      })}</ul>
    </section>
  )
}

/** STORY-01: a LIVE Story's duration may change within 24 hours of its original publication and must stay longer than the time already elapsed. */
function ChangeDuration({ story, clockHours, onDone }: { story: WsStory; clockHours: number; onDone: () => void }) {
  const { dispatch } = useWorkspace()
  const start = splitMinutes(storyMinutes(story))
  const [hours, setHours] = useState(String(start.hours)); const [mins, setMins] = useState(String(start.minutes)); const [tried, setTried] = useState(false)
  const parsed = parseStoryDuration(hours, mins)
  const check = parsed.ok ? changeLiveDuration(story, parsed.minutes, clockHours) : parsed
  const save = () => {
    if (!check.ok) { setTried(true); return }
    dispatch({ type: 'story', item: { ...story, durationMinutes: check.minutes } }, `Story duration changed to ${formatDuration(check.minutes)}.`); onDone()
  }
  return (
    <div data-change-duration className="w-full rounded-xl border border-border bg-surface-raised p-3">
      <DurationFields id={`dur-${story.id}`} hours={hours} minutes={mins} onChange={(h, m) => { setHours(h); setMins(m) }} error={!check.ok && (tried || hours.trim() !== '' || mins.trim() !== '') ? check.error : undefined} />
      {check.ok && <p role="status" className="mt-2 text-xs">New expiry: <span className="font-semibold">{marketAt((expiryMinute(story) ?? 0) - storyMinutes(story) + check.minutes)}</span> (still counted from the original publication).</p>}
      <div className="mt-2 flex gap-2"><Button size="sm" onClick={save}>Save duration</Button><Button size="sm" variant="tertiary" onClick={onDone}>Cancel</Button></div>
    </div>
  )
}
