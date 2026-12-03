import { useNotSaved } from '../../ToastHost'
import { useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { ProductEditor } from './ProductAuthoring'
import { HotspotMappingTool } from './HotspotMappingTool'
import { Button } from '../../components/ui/Button'
import { Textarea, TextInput } from '../../components/ui/Input'
import { PRODUCTS, SHOPPABLE_POSTS, hasAvailableTagAt, isPubliclyEligibleAt, type Moment, type SellerId } from '../../demo-data'
import { isLegacy } from '../../marketplace/registry'
import { addTag, clearPin, confirmPin, nudgePin, pinCoverage, pinStatus, placePin, removeTag, replaceTagProduct, tagNumber, type PinStatus, type PinTag, type TagState } from '../../scene-tags'
import { hotspotNumber, linkableProducts, sceneIssues, sceneReasons, sceneVisibility, seededSceneRevision, seededSceneTags, toThumbnail, useWorkspace, type SceneVisibility, type WorkspaceState, type WsHotspot, type WsScene } from '../../seller-workspace'
import { liveScenePhoto } from '../../demo-data/live'
import { mediaOf, scenePhotoUrl, thumbOf } from '../../marketplace/assets'
import { usePhoto } from '../ShellHelpers'
import { Card, Notice, SelectField, Thumb } from './kit'

/** SC-004: Scene authoring. Real photo, caption, same-Seller Product tags with visual hotspots and an accessible list, publication rules, Private state. */

const ACCEPT = ['image/jpeg', 'image/png', 'image/webp']
const MAX_BYTES = 10 * 1024 * 1024
// SCENE-FIX-01: authored hotspots are percent of the rendered photo box, kept to 2 decimals (was whole percent: up to half a percent off).
const clamp = (n: number) => Math.round(Math.min(100, Math.max(0, Number.isFinite(n) ? n : 50)) * 100) / 100
/** "Place at centre" never stacks a pin exactly on another one (it looked as if nothing was added): the first spot with no pin within 6 %. */
const SPOTS = [[50, 50], [62, 50], [38, 50], [50, 62], [50, 38], [62, 62], [38, 38], [62, 38], [38, 62], [74, 50], [26, 50], [50, 74], [50, 26]]
const freeSpot = (tags: readonly { x: number; y: number }[]) => SPOTS.find(([x, y]) => !tags.some(t => Math.abs(t.x - x) < 6 && Math.abs(t.y - y) < 6)) ?? [50, 50]
const focusPin = (id: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-pin-editor] [data-pin="${id}"]`)?.focus())

/**
 * SCENE-FIX-02: "Create new Product" from a Scene editor. The Scene editor stays MOUNTED (hidden) while the SAME Product editor the Products page uses
 * is open, so its unsaved caption, photo, tags, selection and Product choice survive exactly; Back returns to it with focus on the button. A Product
 * saved there is offered for tagging only when the ordinary rules pass (same Seller, published, in stock, not already tagged); nothing is published for the Seller.
 */
function useCreateProduct(sellerId: SellerId, at: Moment, isFree: (id: string) => boolean, onEligible: (id: string) => void) {
  const { state } = useWorkspace()
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState<{ tone: 'success' | 'warning'; text: string } | null>(null)
  const created = useRef<string | null>(null)
  const close = () => {
    setOpen(false)
    const id = created.current, p = id ? state.products[id] : undefined
    created.current = null
    if (id && p) {
      const name = p.name.trim() || 'The new Product'
      const ok = linkableProducts(state, sellerId, at).some(x => x.id === id) && isFree(id)
      if (ok) onEligible(id)
      setNote(ok ? { tone: 'success', text: `“${name}” is published with stock and ready to tag: it is selected in “Product to tag”.` }
        : { tone: 'warning', text: `“${name}” is saved but cannot be tagged yet: ${p.status !== 'published' ? 'it is a draft. Publish it with stock on the Products page' : 'it is out of stock. Add stock'} to tag it. Nothing was published for you.` })
    } else setNote(null)
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-create-product]')?.focus())
  }
  const view: ReactNode = open && (
    <div data-scene-create-product className="-mx-8 max-sm:-mx-4">
      <div className="mx-auto max-w-7xl px-8 max-sm:px-4"><Notice tone="info" role="status">Creating a Product for your Scene. Your unsaved Scene is kept as it is: “← Back to Scene” returns to it.</Notice></div>
      <ProductEditor sellerId={sellerId} at={at} id={null} backLabel="Back to Scene" onSaved={p => { created.current = p.id }} onBack={close} />
    </div>
  )
  const trigger = <Button variant="tertiary" size="sm" data-create-product onClick={() => { setNote(null); setOpen(true); document.querySelector('.seller-console-content')?.scrollTo?.({ top: 0 }) }}>+ Create new Product</Button>
  const notice = note && <div className="mt-3"><Notice tone={note.tone} role="status">{note.text}</Notice></div>
  return { open, view, trigger, notice }
}
const VISIBILITY: Record<SceneVisibility, string> = { draft: 'Draft', public: 'Public', private: 'Private', archived: 'Archived', restricted: 'Restricted' }
const BADGE: Record<SceneVisibility, string> = { public: 'bg-success-bg', private: 'bg-warning-bg', restricted: 'bg-danger-bg text-danger', draft: 'bg-surface-raised text-text-muted', archived: 'bg-surface-raised text-text-muted' }

export default function SceneAuthoring({ sellerId, at }: { sellerId: SellerId; at: Moment }) {
  const { state } = useWorkspace()
  const [editing, setEditing] = useState<{ id: string | null } | null>(null)
  const [notice, setNotice] = useState('')
  const [editingSeeded, setEditingSeeded] = useState<string | null>(null)
  if (editingSeeded) return <SeededSceneEditor key={editingSeeded} sceneId={editingSeeded} sellerId={sellerId} at={at} onBack={() => setEditingSeeded(null)} />
  if (editing) return <SceneEditor key={editing.id ?? 'new'} sellerId={sellerId} at={at} id={editing.id} onBack={m => { setEditing(null); if (m) setNotice(m) }} />
  const scenes = Object.values(state.scenes).filter(s => s.seller === sellerId).sort((a, b) => b.updated - a.updated)
  // FR-001: the marketplace dataset's own Scenes (no photo, tags without coordinates); the Seller edits their tag composition here.
  const seeded = isLegacy ? [] : Object.entries(SHOPPABLE_POSTS).filter(([, p]) => p.seller === sellerId).map(([id]) => id)
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><p className="max-w-2xl text-sm text-text-muted">A Scene is a photo with a caption and tags for your own in-stock Products. Publishing is simulated.</p><Button onClick={() => { setNotice(''); setEditing({ id: null }) }}>Create Scene</Button></div>
      {notice && <div className="mb-4"><Notice tone="success" role="status">{notice}</Notice></div>}
      {scenes.length === 0 && seeded.length === 0
        ? <div className="rounded-2xl border border-dashed border-border-strong bg-surface p-10 text-center"><div className="font-display text-lg font-semibold">No Scenes yet</div><p className="mt-1 text-sm text-text-muted">Create a Scene from a photo and tag the Products in it. You need at least one published, in-stock Product first.</p></div>
        : <ul className="overflow-hidden rounded-2xl border border-border bg-surface">{scenes.map(scene => {
          const vis = sceneVisibility(scene, state, at)
          return <li key={scene.id} className="border-t border-border first:border-t-0"><button type="button" onClick={() => setEditing({ id: scene.id })} className="flex w-full items-center gap-4 p-4 text-left hover:bg-surface-raised"><Thumb src={scene.image} label={scene.caption || 'Scene'} className="h-14 w-14" /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{scene.caption || 'Untitled Scene'}</span><span className="block font-mono text-[10px] text-text-muted">{scene.id} · {scene.tags.length} tag{scene.tags.length === 1 ? '' : 's'}</span>{sceneReasons(scene, state, at)[0] && <span className="block text-xs text-warning">{sceneReasons(scene, state, at)[0]}</span>}</span><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${BADGE[vis]}`}>{VISIBILITY[vis]}</span></button></li>
        })}</ul>}
      {seeded.length > 0 && <section aria-label="Dataset Scenes" className={scenes.length ? 'mt-6' : ''}>
        <h2 className="font-display text-lg font-semibold">Scenes from your catalogue</h2>
        <p className="mb-2 mt-0.5 max-w-2xl text-xs text-text-muted">These Scenes come with your catalogue. The catalogue gives their tags no positions, so each tag is listed with its number until you place it on the photo. You can change which Products are tagged and where they sit.</p>
        <ul className="overflow-hidden rounded-2xl border border-border bg-surface">{seeded.map(id => {
          const label = seededStatus(id, at)
          const post = SHOPPABLE_POSTS[id as keyof typeof SHOPPABLE_POSTS]
          const tagList = seededSceneTags(state, id).tags, count = tagList.length
          const cov = pinCoverage(tagList, seededSceneRevision(state, id))
          return <li key={id} className="border-t border-border first:border-t-0"><button type="button" aria-label={`${post.title} (${id})`} onClick={() => { setNotice(''); setEditingSeeded(id) }} className="flex w-full items-center gap-4 p-4 text-left hover:bg-surface-raised"><Thumb src={thumbOf(liveScenePhoto(id as never))} label={post.title} className="h-14 w-14" /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{post.title}</span><span className="block font-mono text-[10px] text-text-muted">{id} · {count} tag{count === 1 ? '' : 's'} · {cov.positioned ? `${cov.positioned} of ${count} positioned` : 'unpositioned'}{cov.review ? ` · ${cov.review} need${cov.review === 1 ? 's' : ''} review` : ''}</span></span><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${BADGE[label]}`}>{VISIBILITY[label]}</span></button></li>
        })}</ul>
      </section>}
      {seeded.length > 0 && <HotspotMappingTool />}
    </div>
  )
}

/** A dataset Scene's state for the Seller: its own Draft / Archived / Restricted, else Public while a tagged Product is available and Private when none is. */
function seededStatus(id: string, at: Moment): SceneVisibility {
  const post = SHOPPABLE_POSTS[id as keyof typeof SHOPPABLE_POSTS]
  if (post.publication === 'Draft') return 'draft'
  if (post.publication === 'Archived') return 'archived'
  if (post.restricted) return 'restricted'
  return isPubliclyEligibleAt(id as never, at) && hasAvailableTagAt(id as never, at) ? 'public' : 'private'
}

/**
 * FR-001: one tag row's two actions, shared by both editors: Replace Product (a same-Seller, in-stock Product that is not already tagged in the
 * Scene; the tag keeps its id, position and number) and Remove. `n` is the displayed number.
 */
function TagActions({ n, options, onReplace, onRemove }: { n: number; options: { value: string; label: string }[]; onReplace: (product: string) => string | null; onRemove: () => void }) {
  const [open, setOpen] = useState(false); const [error, setError] = useState('')
  const choose = (value: string) => { if (!value) return; const reason = onReplace(value); setError(reason ?? ''); if (!reason) setOpen(false) }
  return (
    <>
      <Button variant="tertiary" size="sm" aria-expanded={open} aria-label={`Replace Product on tag ${n}`} disabled={!options.length && !open} onClick={() => { setOpen(!open); setError('') }}>Replace Product</Button>
      <Button variant="tertiary" size="sm" aria-label={`Remove tag ${n}`} onClick={onRemove}>Remove</Button>
      {open && <div className="flex w-full flex-wrap items-end gap-2 pl-9"><div className="min-w-56 flex-1"><SelectField label={`Replacement for tag ${n}`} value="" onChange={choose} placeholder="Choose a Product" options={options} error={error || undefined} /></div><Button variant="tertiary" size="sm" onClick={() => setOpen(false)}>Cancel</Button></div>}
    </>
  )
}

/**
 * Tag composition of a dataset Scene: edits apply at once (there is no caption to publish) and every surface reads them. ASSET-IMPORT-03: the Seller
 * places each tag's pin on the Scene photo (click or tap the photo with a tag selected; arrow keys nudge a pin, Delete clears it). Pins are normalized to
 * the photo's own frame and bound to its exact revision; replacing the photo keeps them but marks them "needs review" (hidden from Buyers) until each is
 * confirmed or moved. The catalogue gives no coordinates, so every tag starts unpositioned.
 */
const PIN_LABEL: Record<PinStatus, string> = { unpositioned: 'Unpositioned', positioned: 'Positioned', 'needs-review': 'Needs review' }
function SeededSceneEditor({ sceneId, sellerId, at, onBack }: { sceneId: string; sellerId: SellerId; at: Moment; onBack: () => void }) {
  const { state, dispatch } = useWorkspace()
  const post = SHOPPABLE_POSTS[sceneId as keyof typeof SHOPPABLE_POSTS]
  const tags = seededSceneTags(state, sceneId)
  const [pick, setPick] = useState(''); const [banner, setBanner] = useState(''); const [fileError, setFileError] = useState('')
  const own = state.scenePhotos[sceneId]
  const rev = seededSceneRevision(state, sceneId)
  const [selected, setSelected] = useState<string | null>(() => tags.tags.find(t => pinStatus(t, rev) !== 'positioned')?.id ?? null)
  const eligible = linkableProducts(state, sellerId, at)
  const free = eligible.filter(p => !tags.tags.some(t => t.product === p.id))
  const choices = free.map(p => ({ value: p.id, label: `${p.name} (${p.stock} in stock)` }))
  const nameOf = (pid: string) => state.products[pid]?.name || PRODUCTS[pid as keyof typeof PRODUCTS]?.name || pid
  const live = new Set(eligible.map(p => p.id))
  const create = useCreateProduct(sellerId, at, pid => !tags.tags.some(t => t.product === pid), setPick)
  const save = (next: TagState<PinTag>, message: string) => { dispatch({ type: 'scene-tags', scene: sceneId, tags: next }, message); setBanner(message) }
  const visibility = seededStatus(sceneId, at)
  const [photo, photoFailed] = usePhoto(own?.image ?? scenePhotoUrl(sceneId))
  const canPlace = !!photo && !!rev
  const cov = pinCoverage(tags.tags, rev)
  const alt = own?.alt || mediaOf(sceneId, 'scene')[0]?.alt || post.title
  const numberOf = (id: string) => tagNumber(tags.tags.findIndex(t => t.id === id))
  // After placing, the next tag that is not yet positioned is selected, so a Scene is placed in a few clicks.
  const nextUnplaced = (after: TagState<PinTag>, from: string) => after.tags.find(t => t.id !== from && pinStatus(t, rev) !== 'positioned')?.id ?? from
  const [hint, setHint] = useState('')
  const onPhotoClick = (event: MouseEvent<HTMLImageElement>) => {
    // SCENE-FIX-01: on a reopened Scene whose tags are all placed nothing is selected; a click used to do nothing and say nothing.
    if (!selected || !tags.tags.some(t => t.id === selected)) { setHint('Select a tag below (Place or Move), then click the photo.'); return }
    if (!rev) return
    setHint('')
    const r = event.currentTarget.getBoundingClientRect()
    const next = placePin(tags, selected, (event.clientX - r.left) / r.width, (event.clientY - r.top) / r.height, rev)
    save(next, `Tag ${numberOf(selected)} placed.`); setSelected(nextUnplaced(next, selected))
  }
  const onPinKey = (id: string, e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.05 : 0.01
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key as 'ArrowLeft']
    if (d && rev) { e.preventDefault(); setSelected(id); save(nudgePin(tags, id, d[0], d[1], rev), `Tag ${numberOf(id)} moved.`) }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); save(clearPin(tags, id), `Tag ${numberOf(id)} is unpositioned again.`) }
  }
  const onFile = async (file: File | undefined) => {
    if (!file) return
    if (!ACCEPT.includes(file.type) || file.size > MAX_BYTES) { setFileError('Choose a JPEG, PNG or WebP photo up to 10 MB.'); return }
    setFileError(''); dispatch({ type: 'scene-photo', scene: sceneId, photo: { image: await toThumbnail(file, 1200), alt: own?.alt ?? '' } }, 'Scene photo replaced.')
    setBanner(cov.positioned ? 'Photo replaced. Placed tags now need review: confirm or move each one before Buyers see it.' : 'Photo replaced.')
  }
  return (
    <>{create.view}
    <div hidden={create.open} data-scene-editor={sceneId}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-2xl font-semibold">{post.title} <span className="font-mono text-xs font-normal text-text-muted">{sceneId}</span></h2><Button variant="tertiary" onClick={onBack}>← Back to Scenes</Button></div>
      {banner && <div className="mb-4"><Notice tone="success" role="status">{banner}</Notice></div>}
      <div className="mb-4"><Notice tone="info">{post.caption} <span className={`ml-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${BADGE[visibility]}`}>{VISIBILITY[visibility]}</span><br />The catalogue gives this Scene's tags no positions, so none are invented: a tag shows on the photo only once you place it.</Notice></div>
      <div className="flex flex-col gap-5">
        <Card step="01" title="Photo and tag positions" hint="Select a tag below, then click or tap the photo where its Product is. Arrow keys move a selected pin (Shift for bigger steps); Delete clears it.">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <span data-pin-coverage role="status" className="text-sm font-semibold">{cov.positioned} of {cov.tags} tag{cov.tags === 1 ? '' : 's'} positioned{cov.review ? ` · ${cov.review} need${cov.review === 1 ? 's' : ''} review` : ''}</span>
            <span className="flex-1" />
            <label className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-border bg-surface px-4 text-sm font-semibold hover:bg-surface-raised">Replace photo<input type="file" accept={ACCEPT.join(',')} className="sr-only" onChange={e => { void onFile(e.target.files?.[0]); e.target.value = '' }} /></label>
            {own && scenePhotoUrl(sceneId) && <Button variant="tertiary" size="sm" onClick={() => { dispatch({ type: 'scene-photo', scene: sceneId, photo: null }, 'Supplied Scene photo restored.'); setBanner('The supplied photo is back. Pins placed on it show again; pins placed on your photo need review.') }}>Use supplied photo</Button>}
          </div>
          {fileError && <p role="alert" className="mb-2 text-xs text-danger">{fileError}</p>}
          {own && <div className="mb-3 max-w-md"><TextInput label="Photo description (for people who cannot see it)" value={own.alt} maxLength={140} onChange={e => dispatch({ type: 'scene-photo', scene: sceneId, photo: { ...own, alt: e.target.value } })} /></div>}
          {photo
            ? <div data-pin-editor className="relative inline-block max-w-full leading-[0]">
                <img src={photo} alt={alt} onError={photoFailed} onClick={onPhotoClick} data-scene-photo className={`block max-h-[480px] min-w-56 max-w-full rounded-xl ${selected ? 'cursor-crosshair' : ''}`} />
                {tags.tags.map((t, i) => {
                  const st = pinStatus(t, rev)
                  if (st === 'unpositioned') return null
                  return <button key={t.id} type="button" data-pin={t.id} data-pin-status={st} data-x={t.x} data-y={t.y} aria-pressed={selected === t.id} aria-label={`Tag ${tagNumber(i)}: ${nameOf(t.product)}, ${PIN_LABEL[st].toLowerCase()}. Arrow keys move it, Delete clears it.`}
                    onClick={() => setSelected(t.id)} onKeyDown={e => onPinKey(t.id, e)}
                    className={`absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-xs font-bold leading-none shadow-md ${st === 'needs-review' ? 'border-dashed border-warning bg-surface text-warning' : 'border-white bg-brand text-on-brand'} ${selected === t.id ? 'ring-4 ring-brand/40' : ''}`}
                    style={{ left: `${t.x! * 100}%`, top: `${t.y! * 100}%` }}>{tagNumber(i)}</button>
                })}
              </div>
            : <div role="img" aria-label="Scene photo missing" className="flex aspect-[4/5] max-h-[320px] items-center justify-center rounded-xl bg-surface-raised p-4 text-center text-xs leading-normal text-text-muted">Photo file missing on this computer: tags stay listed and positions cannot be placed.</div>}
          {selected && canPlace && tags.tags.some(t => t.id === selected) && <p className="mt-2 text-xs font-semibold text-brand-text" role="status">Click the photo to place tag {numberOf(selected)}: {nameOf(tags.tags.find(t => t.id === selected)?.product ?? '')}. Or use Place at centre, then the arrow keys.</p>}
          {(!selected || !tags.tags.some(t => t.id === selected)) && hint && <p className="mt-2 text-xs font-semibold text-warning" role="status">{hint}</p>}
        </Card>
        <Card step="02" title="Tagged Products" hint="Numbers follow the order below. Removing a tag renumbers the rest; a Product going out of stock never does.">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-56 flex-1"><SelectField label="Product to tag" value={pick} onChange={setPick} placeholder={free.length ? 'Choose a Product' : 'No more eligible Products'} options={choices} disabled={!free.length} /></div>
            <Button variant="secondary" disabled={!pick} onClick={() => { const next = addTag(tags, pick, {}); save(next, 'Tag added.'); setSelected(next.tags.at(-1)?.id ?? null); setPick(''); setHint('') }}>Add tag</Button>
            {create.trigger}
          </div>
          {create.notice}
          {tags.tags.length === 0 && <p className="mt-3 text-sm text-text-muted">No Products are tagged in this Scene.</p>}
          {tags.tags.length > 0 && <ul aria-label="Tags" className="mt-3 flex flex-col gap-2">{tags.tags.map((t, i) => {
            const st = pinStatus(t, rev)
            return (
              <li key={t.id} data-tag-id={t.id} data-pin-status={st} className={`flex flex-wrap items-center gap-2 rounded-xl border p-2 ${selected === t.id ? 'border-brand bg-brand-muted' : 'border-border'}`}>
                <span data-tag-number className="flex h-7 w-7 items-center justify-center rounded-full bg-brand text-xs font-bold text-on-brand">{tagNumber(i)}</span>
                <span className="min-w-32 flex-1 text-sm font-semibold">{nameOf(t.product)}{!live.has(t.product) && <span className="ml-2 text-xs font-semibold text-warning">Unavailable now</span>}<span className={`ml-2 text-xs ${st === 'needs-review' ? 'font-semibold text-warning' : 'font-normal text-text-muted'}`}>{PIN_LABEL[st]}</span></span>
                {canPlace && <Button variant="tertiary" size="sm" aria-pressed={selected === t.id} aria-label={`Select tag ${tagNumber(i)} to place`} onClick={() => { setSelected(t.id); setHint('') }}>{selected === t.id ? 'Selected' : st === 'unpositioned' ? 'Place' : 'Move'}</Button>}
                {canPlace && st === 'unpositioned' && rev && <Button variant="tertiary" size="sm" aria-label={`Place tag ${tagNumber(i)} at the centre (then move it with the arrow keys)`} onClick={() => { save(placePin(tags, t.id, 0.5, 0.5, rev), `Tag ${tagNumber(i)} placed at the centre: move it with the arrow keys.`); setSelected(t.id); focusPin(t.id) }}>Place at centre</Button>}
                {st === 'needs-review' && rev && <Button variant="tertiary" size="sm" aria-label={`Confirm position of tag ${tagNumber(i)}`} onClick={() => save(confirmPin(tags, t.id, rev), `Tag ${tagNumber(i)} confirmed on this photo.`)}>Confirm position</Button>}
                {st !== 'unpositioned' && <Button variant="tertiary" size="sm" aria-label={`Clear position of tag ${tagNumber(i)}`} onClick={() => save(clearPin(tags, t.id), `Tag ${tagNumber(i)} is unpositioned again.`)}>Clear position</Button>}
                <TagActions n={tagNumber(i)} options={choices}
                  onReplace={value => { const r = replaceTagProduct(tags, t.id, value, free.map(p => p.id)); if (!r.ok) return r.reason; save(r.state, `Tag ${tagNumber(i)} now shows ${nameOf(value)}.`); return null }}
                  onRemove={() => { save(removeTag(tags, t.id), `Tag ${tagNumber(i)} removed.`); if (selected === t.id) setSelected(null) }} />
              </li>
            )
          })}</ul>}
        </Card>
      </div>
    </div>
    </>
  )
}

function SceneEditor({ sellerId, at, id, onBack }: { sellerId: SellerId; at: Moment; id: string | null; onBack: (message?: string) => void }) {
  const { state, dispatch, next } = useWorkspace()
  const notSaved = useNotSaved('workspace') // STAB-003
  const initial: WsScene = useMemo(() => (id && state.scenes[id]) || { id: '', seller: sellerId, status: 'draft', caption: '', image: null, alt: '', tags: [], updated: 0 }, [])
  const [s, setS] = useState<WsScene>(initial)
  const baseline = useRef(JSON.stringify(initial))
  const [attempted, setAttempted] = useState(false)
  const [banner, setBanner] = useState(''); const [fileError, setFileError] = useState('')
  const [pick, setPick] = useState(''); const [leave, setLeave] = useState(false)
  // SCENE-FIX-01: a hotspot can be SELECTED (click its pin or its row's Select) and then moved by clicking the photo or with the arrow keys.
  const [selected, setSelected] = useState<string | null>(null); const [hint, setHint] = useState('')
  const summary = useRef<HTMLDivElement>(null)
  const set = (patch: Partial<WsScene>) => setS(prev => ({ ...prev, ...patch }))
  const eligible = linkableProducts(state, sellerId, at)
  // SCENE-FIX-01: an unpublished Product's tag showed its raw id (the lookup only knew published Products).
  const nameOf = (pid: string) => linkableProducts(state, sellerId, at, true).find(p => p.id === pid)?.name ?? (state.products[pid]?.name || PRODUCTS[pid as keyof typeof PRODUCTS]?.name || pid)
  const availableIds = new Set(eligible.map(p => p.id))
  const visibility = sceneVisibility({ ...s, status: s.status }, state, at)
  const reasons = s.id ? sceneReasons({ ...s }, state, at) : []
  const dirty = JSON.stringify(s) !== baseline.current
  const errors = attempted ? sceneIssues(s, state, at) : []
  const err = (f: string) => errors.find(e => e.field === f)?.message
  const untagged = eligible.filter(p => !s.tags.some(t => t.product === p.id))
  const create = useCreateProduct(sellerId, at, pid => !s.tags.some(t => t.product === pid), setPick)
  const selectedIndex = s.tags.findIndex(t => t.id === selected)

  const onFile = async (file: File | undefined) => {
    if (!file) return
    if (!ACCEPT.includes(file.type)) { setFileError('Choose a JPEG, PNG or WebP photo. Video is not supported.'); return }
    if (file.size > MAX_BYTES) { setFileError('That photo is larger than 10 MB.'); return }
    // ASSET-IMPORT-03: hotspots placed on the previous photo are kept but need review (hidden from Buyers) until moved or confirmed.
    const image = await toThumbnail(file, 900)
    setS(prev => ({ ...prev, image, tags: prev.image && prev.image !== image ? prev.tags.map(t => ({ ...t, review: true })) : prev.tags }))
    setFileError('')
  }
  // FR-001: tags carry an immutable id; the number shown is the tag's place in the list (src/scene-tags.ts).
  const tagState = (): TagState<WsHotspot> => ({ tags: s.tags, next: s.nextTag ?? 1 })
  const applyTags = (next: TagState<WsHotspot>) => set({ tags: next.tags, nextTag: next.next })
  /** Adds the chosen Product as a new tag at (x, y), or (keyboard path) at the first free spot near the centre and focuses its pin for the arrow keys. */
  const placeTag = (x?: number, y?: number) => {
    if (!pick) return
    const [px, py] = x === undefined || y === undefined ? freeSpot(s.tags) : [x, y]
    const after = addTag(tagState(), pick, { x: px, y: py })
    const added = after.tags.at(-1)
    applyTags(after); setPick(''); setHint('')
    if (added) { setSelected(added.id); if (x === undefined) focusPin(added.id) }
  }
  // Coordinates come from the RENDERED image box (the pins are positioned in the same box, so they land under the pointer at any size).
  const onImageClick = (event: MouseEvent<HTMLElement>) => {
    const r = (event.currentTarget.closest('[data-pin-editor]')?.querySelector('img') ?? event.currentTarget).getBoundingClientRect()
    const x = clamp(((event.clientX - r.left) / r.width) * 100), y = clamp(((event.clientY - r.top) / r.height) * 100)
    if (pick) placeTag(x, y)
    else if (selectedIndex >= 0) { moveTag(selectedIndex, { x, y }); setHint('') }
    else setHint('Choose a Product in “Product to tag”, or select a hotspot, then click the photo.')
  }
  const moveTag = (i: number, patch: Partial<WsHotspot>) => set({ tags: s.tags.map((t, j) => (j === i ? { ...t, ...patch, review: false } : t)) })
  const removeAt = (id: string) => { applyTags(removeTag(tagState(), id)); if (selected === id) setSelected(null) }
  const onTagKey = (i: number, e: KeyboardEvent) => {
    const t = s.tags[i]; const step = e.shiftKey ? 10 : 2
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key as 'ArrowLeft']
    if (d) { e.preventDefault(); moveTag(i, { x: clamp(t.x + d[0]), y: clamp(t.y + d[1]) }) }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeAt(t.id) }
  }

  const persist = (status: WsScene['status'], message: string) => {
    const saved = { ...s, id: s.id || next('scene'), status, updated: Date.now() }
    dispatch({ type: 'scene', item: saved }, message); setS(saved); baseline.current = JSON.stringify(saved); setAttempted(false); setBanner(message)
  }
  const saveDraft = () => persist('draft', 'Draft saved. Nothing is visible to Buyers.')
  const publish = () => {
    const issues = sceneIssues(s, state, at)
    if (issues.length) { setAttempted(true); setBanner(''); requestAnimationFrame(() => summary.current?.focus()); return }
    persist('published', s.status === 'published' ? 'Changes saved.' : 'Published (simulated). Buyers see this Scene while at least one tagged Product is in stock.')
  }

  return (
    <>{create.view}
    <div hidden={create.open} data-scene-editor={s.id || 'new'}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-2xl font-semibold">{id ? 'Edit Scene' : 'Create Scene'} <span className="font-mono text-xs font-normal text-text-muted">{s.id || 'New'}</span></h2><Button variant="tertiary" onClick={() => (dirty ? setLeave(true) : onBack())}>← Back to Scenes</Button></div>
      {leave && <div className="mb-4"><Notice tone="warning" role="alert" title="Leave without saving?"><div className="mt-2 flex gap-2"><Button size="sm" onClick={() => onBack()}>Discard changes</Button><Button size="sm" variant="tertiary" onClick={() => setLeave(false)}>Keep editing</Button></div></Notice></div>}
      {banner && <div className="mb-4"><Notice tone="success" role="status">{banner}</Notice></div>}
      {s.id && reasons.length > 0 && <div className="mb-4"><Notice tone="warning" role="status" title={`${VISIBILITY[visibility]} right now`}><ul className="list-disc pl-5">{reasons.map(r => <li key={r}>{r}</li>)}</ul>{visibility === 'private' && <p className="mt-1">It becomes public again on its own as soon as every gate passes.</p>}</Notice></div>}
      {errors.length > 0 && <div ref={summary} tabIndex={-1} role="alert" className="mb-4 rounded-xl border border-danger bg-danger-bg p-4 text-sm outline-none"><div className="font-semibold">{errors.length} thing{errors.length === 1 ? '' : 's'} to fix before publishing</div><ul className="mt-1 list-disc pl-5">{errors.map(e => <li key={e.field}>{e.message}</li>)}</ul></div>}
      <div className="grid grid-cols-[1.2fr_.8fr] gap-5 max-lg:grid-cols-1">
        <div className="flex flex-col gap-5">
          <Card step="01" title="Photo" hint="One photo, shown as you upload it. Backgrounds are never removed automatically, and video is not supported.">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-border bg-surface px-4 text-sm font-semibold hover:bg-surface-raised">{s.image ? 'Replace photo' : 'Choose photo'}<input type="file" accept={ACCEPT.join(',')} className="sr-only" onChange={e => { void onFile(e.target.files?.[0]); e.target.value = '' }} /></label>
              {s.image && <Button variant="tertiary" size="sm" onClick={() => set({ image: null })}>Remove photo</Button>}
            </div>
            {fileError && <p role="alert" className="mt-2 text-xs text-danger">{fileError}</p>}
            {err('image') && <p className="mt-2 text-xs text-danger">{err('image')}</p>}
            {s.image && <div className="mt-3"><TextInput label="Photo description (for people who cannot see it)" value={s.alt} error={err('alt')} onChange={e => set({ alt: e.target.value })} maxLength={140} placeholder="e.g. A woman in a white linen dress on a balcony" /></div>}
          </Card>
          <Card step="02" title="Caption">
            <Textarea label="Caption" value={s.caption} error={err('caption')} onChange={e => set({ caption: e.target.value })} rows={3} maxLength={300} hint={`${s.caption.length} / 300`} />
          </Card>
          <Card step="03" title="Tag your Products" hint="Choose a Product, then click the photo to place its hotspot, or use the buttons and position fields. Only your published, in-stock Products can be tagged.">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-56 flex-1"><SelectField label="Product to tag" value={pick} onChange={setPick} placeholder={untagged.length ? 'Choose a Product' : 'No more eligible Products'} options={untagged.map(p => ({ value: p.id, label: `${p.name} (${p.stock} in stock)` }))} disabled={!untagged.length} /></div>
              <Button variant="secondary" disabled={!pick || !s.image} onClick={() => placeTag()}>Place at centre</Button>
              {create.trigger}
            </div>
            {create.notice}
            {eligible.length === 0 && <div className="mt-3"><Notice tone="warning">You have no published, in-stock Products to tag. Publish a Product with stock first.</Notice></div>}
            {!s.image && eligible.length > 0 && <p className="mt-2 text-xs text-text-muted">Choose a photo first to place hotspots.</p>}
            {s.image && (
              <div className="mt-3">
                <div data-pin-editor className="relative inline-block max-w-full leading-[0]">
                  <img src={s.image} alt={s.alt || 'Scene photo'} onClick={onImageClick} data-scene-photo className={`block max-h-[420px] min-w-56 max-w-full rounded-xl ${pick || selectedIndex >= 0 ? 'cursor-crosshair' : ''} ${pick ? 'ring-2 ring-brand' : ''}`} />
                  {s.tags.map((t, i) => <button key={t.id} data-tag-id={t.id} data-pin={t.id} data-tag-number={hotspotNumber(s, i)} data-x={t.x} data-y={t.y} type="button" aria-pressed={selected === t.id} aria-label={`Hotspot ${hotspotNumber(s, i)}: ${nameOf(t.product)}${t.review ? ', needs review' : ''}. Select it, then click the photo or use the arrow keys to move it; Delete removes it.`} onClick={e => { if (pick) onImageClick(e); else { setSelected(t.id); setHint('') } }} onKeyDown={e => onTagKey(i, e)} className={`absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-xs font-bold leading-none shadow-md ${t.review ? 'border-dashed border-warning bg-surface text-warning' : availableIds.has(t.product) ? 'border-white bg-brand text-on-brand' : 'border-white bg-text-muted text-white'} ${selected === t.id ? 'ring-4 ring-brand/40' : ''}`} style={{ left: `${t.x}%`, top: `${t.y}%` }}>{hotspotNumber(s, i)}</button>)}
                </div>
                {pick && <p className="mt-1 text-xs font-semibold text-brand-text" role="status">Click the photo to place “{nameOf(pick)}”, or use Place at centre and the arrow keys.</p>}
                {!pick && selectedIndex >= 0 && <p className="mt-1 text-xs font-semibold text-brand-text" role="status">Hotspot {hotspotNumber(s, selectedIndex)} selected: click the photo to move it there, or use the arrow keys (Shift for bigger steps).</p>}
                {!pick && selectedIndex < 0 && hint && <p className="mt-1 text-xs font-semibold text-warning" role="status">{hint}</p>}
              </div>
            )}
            {err('tags') && <p className="mt-2 text-xs text-danger">{err('tags')}</p>}
            {s.tags.length > 0 && (
              <ul className="mt-3 flex flex-col gap-2">{s.tags.map((t, i) => (
                <li key={t.id} data-tag-id={t.id} className={`flex flex-wrap items-center gap-2 rounded-xl border p-2 ${selected === t.id ? 'border-brand bg-brand-muted' : 'border-border'}`}>
                  <span data-tag-number className="flex h-7 w-7 items-center justify-center rounded-full bg-brand text-xs font-bold text-on-brand">{hotspotNumber(s, i)}</span>
                  <span className="min-w-32 flex-1 text-sm font-semibold">{nameOf(t.product)}{!availableIds.has(t.product) && <span className="ml-2 text-xs font-semibold text-warning">Unavailable now</span>}{t.review && <span className="ml-2 text-xs font-semibold text-warning">Needs review</span>}</span>
                  <Button variant="tertiary" size="sm" aria-pressed={selected === t.id} aria-label={`Select hotspot ${hotspotNumber(s, i)} to move`} onClick={() => { setSelected(t.id); setPick(''); focusPin(t.id) }}>{selected === t.id ? 'Selected' : 'Select'}</Button>
                  {t.review && <Button variant="tertiary" size="sm" aria-label={`Confirm position of hotspot ${hotspotNumber(s, i)}`} onClick={() => moveTag(i, {})}>Confirm position</Button>}
                  <label className="text-xs">X % <input type="number" min={0} max={100} value={t.x} onChange={e => moveTag(i, { x: clamp(Number(e.target.value)) })} className="ml-1 h-9 w-16 rounded-lg border border-border px-2" aria-label={`Hotspot ${hotspotNumber(s, i)} horizontal position, percent`} /></label>
                  <label className="text-xs">Y % <input type="number" min={0} max={100} value={t.y} onChange={e => moveTag(i, { y: clamp(Number(e.target.value)) })} className="ml-1 h-9 w-16 rounded-lg border border-border px-2" aria-label={`Hotspot ${hotspotNumber(s, i)} vertical position, percent`} /></label>
                  <TagActions n={hotspotNumber(s, i)} options={untagged.map(p => ({ value: p.id, label: `${p.name} (${p.stock} in stock)` }))}
                    onReplace={value => { const r = replaceTagProduct(tagState(), t.id, value, untagged.map(p => p.id)); if (!r.ok) return r.reason; applyTags(r.state); return null }}
                    onRemove={() => removeAt(t.id)} />
                </li>
              ))}</ul>
            )}
          </Card>
          <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-2 border-t border-border bg-background/95 py-3 backdrop-blur">
            {s.status === 'draft' && <><Button variant="secondary" onClick={saveDraft}>Save draft</Button><Button onClick={publish}>Publish Scene</Button></>}
            {s.status === 'published' && <><Button onClick={publish} disabled={!dirty}>Save changes</Button><Button variant="tertiary" onClick={() => persist('draft', 'Returned to draft. Buyers no longer see this Scene.')}>Return to draft</Button><Button variant="tertiary" onClick={() => persist('archived', 'Archived. Buyers no longer see this Scene; return it to draft to publish it again.')}>Archive</Button></>}
            {s.status === 'archived' && <Button variant="secondary" onClick={() => persist('draft', 'Returned to draft. Edit it, then publish again.')}>Return to draft</Button>}
            {s.id && s.status === 'draft' && <Button variant="tertiary" onClick={() => { dispatch({ type: 'remove', collection: 'scenes', id: s.id }, 'Scene draft deleted.'); onBack('Draft deleted.') }}>Delete draft</Button>}
            <span role="status" className="text-xs text-text-muted">{dirty ? 'Unsaved changes' : s.id ? (notSaved ? 'Kept in memory only (not saved)' : 'All changes saved') : ''}</span>
          </div>
        </div>
        <ScenePreview s={s} state={state} at={at} visibility={visibility} nameOf={nameOf} />
      </div>
    </div>
    </>
  )
}

function ScenePreview({ s, state, at, visibility, nameOf }: { s: WsScene; state: WorkspaceState; at: Moment; visibility: SceneVisibility; nameOf: (id: string) => string }) {
  const ok = new Set(linkableProducts(state, s.seller, at).map(p => p.id))
  return (
    <aside aria-label="Scene preview" className="h-fit rounded-2xl border border-border bg-surface p-4 lg:sticky lg:top-4">
      <div className="mb-2 flex items-center justify-between"><span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-text-muted">Buyer preview · simulated</span><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${BADGE[visibility]}`}>{VISIBILITY[visibility]}</span></div>
      <div className="relative overflow-hidden rounded-xl bg-surface-raised leading-[0]">
        {s.image ? <img src={s.image} alt={s.alt || 'Scene photo'} className="block w-full" /> : <div className="flex aspect-[4/5] items-center justify-center text-xs leading-normal text-text-muted">No photo yet</div>}
        {s.image && s.tags.filter(t => ok.has(t.product) && !t.review).map(t => <span key={t.id} aria-hidden="true" className="absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-brand text-[10px] font-bold leading-none text-on-brand" style={{ left: `${t.x}%`, top: `${t.y}%` }}>{hotspotNumber(s, s.tags.indexOf(t))}</span>)}
      </div>
      <p className="mt-3 text-sm leading-relaxed">{s.caption || 'Your caption appears here.'}</p>
      {s.tags.some(t => ok.has(t.product)) && <ul className="mt-2 text-xs text-text-secondary">{s.tags.filter(t => ok.has(t.product)).map(t => <li key={t.product}>{hotspotNumber(s, s.tags.indexOf(t))} · {nameOf(t.product)}</li>)}</ul>}
      <p className="mt-3 text-[11px] text-text-muted">Products out of stock are not shown as tags. A Scene with no available tagged Product is Private.</p>
    </aside>
  )
}
