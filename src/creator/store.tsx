// CRE-IDENTITY-01 (Batch 29D): the Creator session store, on the pattern of src/simulation/store.tsx. Marketplace dataset only (legacy: none). State is the
// Creator fixture folded over a log of actions that changed it; only the log is kept in sessionStorage under its own key, so a reset is clearing the log.
// Every rule lives in the action layer (admission.ts); controls only call `act`. Not commerce: shown in the current MVP and in the internal simulation (FDA-131).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { datasetKey } from '../marketplace/registry'
import { CATALOGUE, OPERATIONS } from '../marketplace/import'
import { LIVE_POSTS, LIVE_PRODUCTS, LIVE_SELLERS, isUnpublishedSeeded } from '../demo-data/live'
import type { SellerId } from '../demo-data/records/sellers'
import { isBuyerVisiblePostAt } from '../demo-data/derived'
import type { ProductId } from '../demo-data/records/products'
import type { ShoppablePostId } from '../demo-data/records/posts'
import { useWorkspace } from '../seller-workspace'
import { CREATOR_DATA } from './data'
import { seedAdmission, type AdmissionResult, type AdmissionState } from './admission'
import { suppressions } from './authoring'
import { applyCreator, replaySaved, type CreatorAction } from './promotions'
import { confirmWrite, quarantine, readStored, registerSnapshot, removeStored, reportRecovery, writeStored } from '../persistence'
import { notify } from '../toast'
import { worldFromMarketplace, type World } from './rules'
import { emptyAttribution, issueContext, record, type AttrInput, type AttrState } from './attribution'
import { onReferral, setReferralHandler, type ReferralHandler, type ReferralSeam, type ReferralStep } from './discovery'
import { isoAt } from '../simulation/clock'
import { initMediaCheck, mediaReady, mediaVersion, subscribeMedia } from './media-check'

// STAB-003: v2 = the founder Creator set (CRE-01..08). A v1 log (which may hold retired CRT/PRM actions) is migrated once: retired-id actions dropped
// and counted, the rest replayed, then the v1 key is removed (its original bytes are kept under the v2 quarantine key when anything was dropped).
export const CREATOR_STORAGE_KEY = `${datasetKey('adulis.creator.v2')}|creator`
export const CREATOR_V1_KEY = `${datasetKey('adulis.creator.v1')}|creator`
let seeded: AdmissionState | null = null
const seed = (): AdmissionState => (seeded ??= seedAdmission(CREATOR_DATA!))
/**
 * PROM-003 (29F): the CURRENT EFFECTIVE marketplace facts Promotions read, through the 29C World interface: Products and Scenes from live.ts (the
 * Seller's stock, publication and authored records) and Scene visibility from the same Buyer rule every surface uses (`isBuyerVisiblePostAt`), so a
 * Seller's stock-out or Private Scene suppresses a Promotion at once. Sellers, Markets and team members stay the supplied records (no session edits exist).
 */
let world: World | null = null
export const creatorWorld = (): World => (world ??= effectiveWorld())
function effectiveWorld(): World {
  const base = worldFromMarketplace(CATALOGUE, OPERATIONS.team_members)
  return {
    ...base,
    // STAB-001: the Seller's lifecycle from its EFFECTIVE record (live.ts), so a session change of standing reaches partnership authority and eligibility at once.
    seller: id => { const b = base.seller(id); return b && { ...b, lifecycle: LIVE_SELLERS[id as SellerId]?.lifecycle ?? b.lifecycle } },
    product: id => {
      if (!(id in LIVE_PRODUCTS)) return undefined
      const p = LIVE_PRODUCTS[id as ProductId]
      const why = isUnpublishedSeeded(id as ProductId) ? 'UNPUBLISHED' : p.availability === 'Out of Stock' || p.stock <= 0 ? 'OUT_OF_STOCK' : null
      return { seller_id: p.seller, available: why === null, why }
    },
    scene: id => (id in LIVE_POSTS ? { seller_id: LIVE_POSTS[id as ShoppablePostId].seller, public: isBuyerVisiblePostAt(id as ShoppablePostId) } : undefined),
    // STAB-005: in strict media mode an image counts only once its file was found (media-check.ts); demo placeholder mode = the metadata, as before.
    mediaReady,
  }
}
/** The World the suppression latch reads: strict media readiness is a read-time gate and is never latched into a Promotion record. */
const latchWorld = (): World => ({ ...creatorWorld(), mediaReady: undefined })

function load(): { log: CreatorAction[]; state: AdmissionState } {
  let read = readStored(CREATOR_STORAGE_KEY), migrating = false
  if (read.status === 'empty') { read = readStored(CREATOR_V1_KEY); migrating = read.status !== 'empty' }
  const key = migrating ? CREATOR_V1_KEY : CREATOR_STORAGE_KEY
  if (read.status === 'corrupt' || (read.status === 'ok' && !Array.isArray(read.value))) {
    quarantine(key, read.status === 'corrupt' ? read.raw : JSON.stringify(read.value)); reportRecovery('creator', { quarantined: true })
    return { log: [], state: seed() }
  }
  if (read.status !== 'ok') return { log: [], state: seed() }
  // BUG-29F-3: replayed as history (stock and Scene visibility are not re-checked); the suppression effect below latches what is ineligible NOW.
  // shortcut: the log stores commands, not events; a real service would store the accepted events.
  const r = replaySaved(seed(), read.value as unknown[], creatorWorld())
  if (r.retired || r.skipped) quarantine(CREATOR_STORAGE_KEY, JSON.stringify(read.value))
  if (migrating || r.retired || r.skipped) { writeStored('creator', CREATOR_STORAGE_KEY, r.log); removeStored([CREATOR_V1_KEY]) }
  if (r.retired || r.skipped) reportRecovery('creator', { retired: r.retired, skipped: r.skipped })
  return { log: r.log, state: r.state }
}

// ---------- CRE-ATTR-01 (29H): referral attribution, a second slice of the same store ----------
// The accepted EVENTS (not commands) are kept under their own key, so nothing is re-validated on reload; Reset clears them with the Creator log.
// Unchanged key (events, not commands; an unreadable log already shows measurement as unavailable until Reset).
export const ATTRIBUTION_STORAGE_KEY = `${CREATOR_V1_KEY}|attribution`
const COUNT_AUTOMATION_KEY = 'adulis.attribution.count-automation' // dev-only test seam (see __ADULIS_ATTR__ below)
/** `offset` = simulated minutes added to the Creator clock by the dev-only test hook (contexts expire, the baseline turns stale); `unavailable` = the
 *  stored log could not be read: measurement shows as unavailable and records nothing until Reset (browsing is never blocked, ADU-ATTR-01 p.9). */
interface AttrSlice { state: AttrState; offset: number; unavailable: boolean }
function loadAttr(): AttrSlice {
  try {
    const raw = sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY)
    if (raw === null) return { state: emptyAttribution(), offset: 0, unavailable: false }
    const saved = JSON.parse(raw) as Partial<AttrSlice>
    const s = saved.state
    if (!s || !Array.isArray(s.contexts) || !Array.isArray(s.events) || !Array.isArray(s.rejections) || typeof saved.offset !== 'number') throw new Error('unreadable attribution log')
    return { state: s, offset: saved.offset, unavailable: false }
  } catch { return { state: emptyAttribution(), offset: 0, unavailable: true } }
}
const randomHex = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('')
/** An opaque interaction id (view, action, visit, context). Random, never derived from the device or the person. */
export const newInteractionId = (prefix: string) => `${prefix}-${randomHex()}`
/** The browser harness and other automation: `navigator.webdriver`, or the flag the test harness sets. Their events never count as genuine. */
function automated(): boolean {
  if (typeof window === 'undefined') return false
  if (import.meta.env.DEV) { try { if (sessionStorage.getItem(COUNT_AUTOMATION_KEY) === '1') return false } catch { /* no storage */ } }
  return navigator.webdriver === true || (window as unknown as { __ADULIS_AUTOMATED_TEST__?: boolean }).__ADULIS_AUTOMATED_TEST__ === true
}

/**
 * UX-FEEDBACK seam (PROTO-STABILIZATION-001 S2): EVERY Creator action result passes here once, after it is applied and stored (never a success before
 * that). S2 routes it to the shared toast host with `setCreatorFeedbackHandler` (skip the automatic SUPPRESS action); screens keep their inline text.
 */
// S2: `saved` is false when the browser write failed (the change is in memory only). The default handler is the shared toast: refusals as a 3 s
// error (the inline Result stays the record), successes only once written, the automatic SUPPRESS and an unchanged handle (NO_CHANGE) silent.
export type CreatorFeedback = (result: AdmissionResult, action: CreatorAction, saved: boolean) => void
export const creatorToast: CreatorFeedback = (result, action, saved) => {
  if (action.type === 'SUPPRESS' || result.code === 'NO_CHANGE') return
  if (!result.ok) notify({ kind: 'error', sticky: false, message: result.message })
  else confirmWrite(saved, result.message)
}
let creatorFeedback: CreatorFeedback = creatorToast
export const setCreatorFeedbackHandler = (fn: CreatorFeedback) => { creatorFeedback = fn }

export interface CreatorStore {
  state: AdmissionState; world: World; act: (action: CreatorAction) => AdmissionResult; reset: () => void
  /** CRE-ATTR-01: the session's accepted referral events, issued contexts and rejections; the attribution clock (simulated) and whether the log is unreadable. */
  attribution: AttrState; attributionNow: string; attributionUnavailable: boolean
}
const Ctx = createContext<CreatorStore | null>(null)

export function CreatorProvider({ children }: { children: ReactNode }) {
  if (!CREATOR_DATA) return <>{children}</>
  return <CreatorStoreProvider>{children}</CreatorStoreProvider>
}
function CreatorStoreProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState(load)
  const live = useRef(store)
  live.current = store
  registerSnapshot('creator', () => live.current.log)
  const run = useCallback((action: CreatorAction, quiet: boolean): AdmissionResult => {
    const result = applyCreator(live.current.state, action, creatorWorld())
    let saved = true
    if (result.state !== live.current.state) { // accepted, or a refused link that recorded its conflict case
      const next = { log: [...live.current.log, action], state: result.state }
      live.current = next
      setStore(next)
      saved = writeStored('creator', CREATOR_STORAGE_KEY, next.log)
    }
    if (!quiet) creatorFeedback(result, action, saved)
    return result
  }, [])
  const act = useCallback((action: CreatorAction) => run(action, false), [run])
  // CRE-ATTR-01: the attribution slice. The handler reads refs, so it always sees the current Creator state and log.
  const [attr, setAttr] = useState(loadAttr)
  const attrLive = useRef(attr)
  attrLive.current = attr
  const saveAttr = useCallback((next: AttrSlice) => {
    attrLive.current = next
    setAttr(next)
    writeStored('attribution', ATTRIBUTION_STORAGE_KEY, { state: next.state, offset: next.offset })
  }, [])
  registerSnapshot('attribution', () => ({ state: attrLive.current.state, offset: attrLive.current.offset }))
  const attrNow = () => isoAt(live.current.state.now + attrLive.current.offset)
  const handler = useCallback<ReferralHandler>((context, step, viewer) => {
    const a = attrLive.current
    if (a.unavailable) return step.kind === 'PROMOTION_OPENED' ? null : context
    const cs = live.current.state, w = creatorWorld(), now = attrNow(), o = { viewer, automated: automated() }
    if (step.kind === 'PROMOTION_OPENED') {
      if (!context) return null
      const r = issueContext(a.state, cs, w, context, newInteractionId('RC'), now)
      if (r.state !== a.state) saveAttr({ ...a, state: r.state })
      return r.context
    }
    let input: AttrInput | null = null
    if (step.kind === 'TARGET_OPENED' && (step.target.type === 'PRODUCT' || step.target.type === 'SCENE')) input = { kind: 'DESTINATION', id: step.id ?? newInteractionId('A'), promotion_id: step.promotion_id, target: { type: step.target.type, id: step.target.id }, context }
    // A Seller tap is not a visit (the arrival is recorded where the Seller profile renders); a chatbot open and an original-post open are not metrics.
    if (step.kind === 'EXTERNAL_ACTION' && step.action !== 'ORIGINAL_POST') input = { kind: 'EXTERNAL', id: step.id ?? newInteractionId('A'), promotion_id: step.promotion_id, action: step.action, context }
    if (step.kind === 'SELLER_ARRIVED') input = { kind: 'SELLER_ARRIVAL', id: step.id, seller_id: step.seller_id, context }
    if (step.kind === 'PROMOTION_VIEWED') input = { kind: 'PROMOTION_VIEW', id: step.id, promotion_id: step.promotion_id, context }
    if (step.kind === 'PROFILE_VIEWED') input = { kind: 'PROFILE_VISIT', id: step.id, creator_id: step.creator_id }
    if (step.kind === 'PLACEMENT_SEEN') input = { kind: 'PLACEMENT_IMPRESSION', id: step.id, promotion_id: step.promotion_id, scene_id: step.scene_id, configured: step.configured }
    if (input) { const r = record(a.state, cs, w, input, now, o); if (r.state !== a.state) saveAttr({ ...a, state: r.state }) }
    return context
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveAttr])
  // Installed during render, not in an effect: children's mount effects (a shared-link open, a view) run before this provider's effects would.
  if (onReferral !== handler) setReferralHandler(handler)
  const reset = useCallback(() => {
    removeStored([CREATOR_STORAGE_KEY, CREATOR_V1_KEY, ATTRIBUTION_STORAGE_KEY])
    const next = { log: [] as CreatorAction[], state: seed() }
    live.current = next
    setStore(next)
    const clean = { state: emptyAttribution(), offset: 0, unavailable: false }
    attrLive.current = clean
    setAttr(clean)
  }, [])
  // PROM-003: the dependency-invalidation job. When a Seller edit (or a publication) makes a SCHEDULED/ACTIVE Promotion ineligible, latch it Private with
  // its reasons, so it never comes back on its own when the facts return (strict any-unavailable-target rule, explicit revalidation: CPD-013, CPD-014).
  const { state: workspace } = useWorkspace()
  useEffect(() => {
    const due = suppressions(live.current.state, latchWorld())
    if (due.length) act({ type: 'SUPPRESS', promotions: due })
  }, [workspace, store.state, act])
  // Development and tests only: a DIRECT call into the same action layer the controls use (as window.__ADULIS_SIM__), so a test can prove a refusal the UI never offers.
  if (import.meta.env.DEV && typeof window !== 'undefined') {
    // Quiet (no toast): test set-up and refusal probes are not user feedback.
    (window as unknown as { __ADULIS_CREATOR__?: unknown }).__ADULIS_CREATOR__ = { act: (a: CreatorAction) => run(a, true), state: () => live.current.state, reset }
    // CRE-ATTR-01 dev-only test seam: read the raw event log, move the attribution clock (expiry, staleness), present a context exactly as the Buyer app
    // would (forgery and stale checks through the real handler) and, for the scripted reconciliation journey only, count this automated session as genuine.
    ;(window as unknown as { __ADULIS_ATTR__?: unknown }).__ADULIS_ATTR__ = {
      state: () => attrLive.current.state,
      now: () => attrNow(),
      advance: (minutes: number) => saveAttr({ ...attrLive.current, offset: attrLive.current.offset + minutes }),
      step: (context: ReferralSeam | null, step: ReferralStep, viewer?: string) => onReferral(context, step, viewer),
      countAutomation: (on: boolean) => { try { if (on) sessionStorage.setItem(COUNT_AUTOMATION_KEY, '1'); else sessionStorage.removeItem(COUNT_AUTOMATION_KEY) } catch { /* no storage */ } },
    }
  }
  // STAB-005: a media-mode change or a finished file check re-renders every Creator / Promotion screen (eligibility is read again).
  const media = useSyncExternalStore(subscribeMedia, mediaVersion, mediaVersion)
  useEffect(initMediaCheck, [])
  // `workspace` in the deps: a Seller edit re-renders Creator screens, which read the same effective facts through `world`.
  const value = useMemo(() => ({ state: store.state, world: creatorWorld(), act, reset, attribution: attr.state, attributionNow: isoAt(store.state.now + attr.offset), attributionUnavailable: attr.unavailable }), [store, act, reset, workspace, attr, media]) // eslint-disable-line react-hooks/exhaustive-deps
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/** The Creator store, or null on the legacy dataset (no Creator anything). */
export const useCreators = (): CreatorStore | null => useContext(Ctx)
