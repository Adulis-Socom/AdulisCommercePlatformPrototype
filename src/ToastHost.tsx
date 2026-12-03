// UX-FEEDBACK-01 (FR-035): renders the shared toast queue (toast.ts) once for the whole prototype, plus the persistent "Not saved" note (STAB-003).
// Placement (ADU-DS-01 pp.7, 14): inside the active phone / public Buyer column when one is on screen (a <ToastSlot/> registers itself; the slot sits
// above the bottom navigation, see index.css), otherwise fixed bottom-right of the visible workspace (main.app-main), above a floating flow card.
// Announced through one polite live region that is always mounted; focus is never moved. Colours are existing tokens only (S3 adds Adulis Core).
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { TOAST_MS, dismiss, notify, subscribeToasts, toastSnapshot, visibleToasts, type Toast } from './toast'
import { STORE_LABEL, exportSession, healthSnapshot, subscribeHealth, type StoreId } from './persistence'

// ---------- slots: the phone frames and the public Buyer column ----------
let slots: HTMLElement[] = []
const slotListeners = new Set<() => void>()
const subscribeSlots = (l: () => void) => { slotListeners.add(l); return () => { slotListeners.delete(l) } }
const currentSlot = () => slots[slots.length - 1] ?? null
/** Mark the device viewport toasts belong to while it is mounted. Not a div, so `.phone-frame > div:first-child / :last-child` hooks are unchanged. */
export function ToastSlot() {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    slots = [...slots, el]; slotListeners.forEach(l => l())
    return () => { slots = slots.filter(s => s !== el); slotListeners.forEach(l => l()) }
  }, [])
  return <section ref={ref} className="toast-slot" data-toast-slot />
}

// The kind is also spoken (sr-only prefix) and written in the message itself, so colour is never the only signal.
const TONE: Record<Toast['kind'], { bar: string; label: string }> = {
  success: { bar: 'var(--color-success)', label: 'Done' },
  info: { bar: 'var(--color-info)', label: 'Note' },
  error: { bar: 'var(--color-danger)', label: 'Needs attention' },
}

function ToastItem({ toast, paused }: { toast: Toast; paused: boolean }) {
  // The 3,000 ms count only runs while the toast is visible and not paused (hover or focus inside the stack); a refresh (same id) restarts it.
  const remaining = useRef(TOAST_MS)
  useEffect(() => { remaining.current = TOAST_MS }, [toast.seq])
  useEffect(() => {
    if (toast.sticky || toast.leaving || paused) return
    const started = performance.now()
    const timer = setTimeout(() => dismiss(toast.id), remaining.current)
    return () => { clearTimeout(timer); remaining.current = Math.max(0, remaining.current - (performance.now() - started)) }
  }, [toast.seq, toast.sticky, toast.leaving, paused, toast.id])
  const tone = TONE[toast.kind]
  return (
    <div data-toast={toast.kind} data-toast-id={toast.id} data-leaving={toast.leaving ? '' : undefined} className="toast-card"
      style={{ borderLeftColor: tone.bar }}>
      <p className="toast-text"><span className="sr-only">{tone.label}: </span>{toast.message}</p>
      <button type="button" className="toast-close" aria-label="Dismiss notification" onClick={() => dismiss(toast.id)}>
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden><path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
      </button>
    </div>
  )
}

/** STAB-003: true while the given store's writes fail (its changes are kept in memory only), for inline "saved" labels that must stay honest. */
export const useNotSaved = (store: StoreId): boolean => !!useSyncExternalStore(subscribeHealth, healthSnapshot)[store]

/** The persistent note while any store keeps changes in memory only (it stays after its toast is dismissed), with Export. */
function NotSaved() {
  const failing = useSyncExternalStore(subscribeHealth, healthSnapshot)
  const stores = Object.keys(failing) as StoreId[]
  if (!stores.length) return null
  return (
    <div data-not-saved={stores.join(' ')} className="toast-card toast-not-saved" style={{ borderLeftColor: 'var(--color-warning)' }}>
      <p className="toast-text"><strong>Not saved.</strong> {stores.map(s => STORE_LABEL[s]).join(', ')}: changes are kept in memory only and are lost on reload.</p>
      <button type="button" className="toast-action" onClick={() => exportSession()}>Export</button>
    </div>
  )
}

/** Fixed position of the workspace stack: bottom-right of main.app-main, lifted above a sticky bottom action bar stuck at the bottom of the workspace
 *  (the editors' Save draft / Publish bar; the "nav" of a console) and above a floating guided-flow card. */
function workspacePlace(): CSSProperties {
  const vw = window.innerWidth, vh = window.innerHeight
  const main = document.querySelector('main.app-main')?.getBoundingClientRect()
  const floor = Math.min(vh, main?.bottom ?? vh)
  let bottom = vh - floor + 16
  for (const bar of document.querySelectorAll('main.app-main .sticky.bottom-0')) {
    const r = bar.getBoundingClientRect()
    if (r.width && r.height && r.bottom >= floor - 2) bottom = Math.max(bottom, vh - r.top + 12)
  }
  const guide = document.querySelector('.flow-guide')
  if (guide && getComputedStyle(guide).position === 'fixed') bottom = Math.max(bottom, vh - guide.getBoundingClientRect().top + 12)
  return { right: vw - Math.min(vw, main?.right ?? vw) + 16, bottom }
}

// Development and tests only: drive the same queue directly (stacking, queue and placement checks without staging four real mutations).
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __ADULIS_TOAST__?: unknown }).__ADULIS_TOAST__ = { notify, dismiss, list: toastSnapshot }

export function ToastHost() {
  const list = useSyncExternalStore(subscribeToasts, toastSnapshot)
  const slot = useSyncExternalStore(subscribeSlots, currentSlot)
  const failing = useSyncExternalStore(subscribeHealth, healthSnapshot)
  const shown = visibleToasts(list)
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const paused = hover || focus
  const [place, setPlace] = useState<CSSProperties>({ right: 16, bottom: 16 })
  const active = shown.length > 0 || Object.keys(failing).length > 0
  useLayoutEffect(() => {
    if (slot || !active) return
    const update = () => setPlace(workspacePlace())
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [slot, active, list])
  // Cards let clicks through (only their buttons take the pointer, index.css), so a toast never blocks the control under it; hover is therefore
  // tracked from pointer movement over the card boxes. A toast that appears under a still pointer does not pause (no movement), so it cannot stick.
  useEffect(() => {
    if (!shown.length) { setHover(false); setFocus(false); return }
    const onMove = (e: PointerEvent) => setHover([...document.querySelectorAll('[data-toast-stack] .toast-card')].some(el => {
      const r = el.getBoundingClientRect()
      return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
    }))
    document.addEventListener('pointermove', onMove)
    return () => document.removeEventListener('pointermove', onMove)
  }, [shown.length])
  const stack = (
    <div data-toast-stack data-toast-anchor={slot ? 'device' : 'workspace'} className={slot ? 'toast-stack' : 'toast-stack toast-stack-workspace'} style={slot ? undefined : place}
      onFocus={() => setFocus(true)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocus(false) }}>
      {shown.map(t => <ToastItem key={t.id} toast={t} paused={paused} />)}
      <NotSaved />
    </div>
  )
  return (
    <>
      {createPortal(stack, slot ?? document.body)}
      {/* Always mounted, so additions are announced; polite, never moves focus. */}
      {createPortal(<div className="sr-only" role="status" aria-live="polite" data-toast-live>{shown.filter(t => !t.leaving).map(t => <p key={`${t.id}-${t.seq}`}>{t.message}</p>)}</div>, document.body)}
    </>
  )
}
