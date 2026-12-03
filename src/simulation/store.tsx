// SIM-001: the one shared internal-simulation store. Marketplace dataset only. It is separate from the MVP Seller workspace store: it never reads or
// writes stock, the Cart, Collections, follows, Trust or any financial state. State is the seed (operations.json) folded over a log of accepted
// actions; only the log is kept in sessionStorage (namespaced by dataset and the simulation), so "Reset simulation" is clearing the log.
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { isLegacy, datasetKey } from '../marketplace/registry'
import { CATALOGUE, OPERATIONS } from '../marketplace/import'
import { usePrototypeMode } from '../prototype-mode'
import { REPUTATION } from '../demo-data/reputation'
import { buildFeed } from './feed'
import { courierConfigured, courierDelivery, type CourierDelivery } from './courier-delivery'
import { apply, buildWorld, replay, seedState, type Action, type Result, type SimState, type World } from './orders'
import { confirmWrite, quarantine, readStored, registerSnapshot, removeStored, reportRecovery, writeStored } from '../persistence'
import { notify } from '../toast'

export const STORAGE_KEY = `${datasetKey('adulis.simulation.v1')}|simulation`
export const WORLD: World = buildWorld(OPERATIONS, CATALOGUE as unknown as Parameters<typeof buildWorld>[1])
let seeded: SimState | null = null
export const seed = (): SimState => (seeded ??= seedState(OPERATIONS))

// STAB-003: a corrupt log is quarantined; a readable one keeps every action that still replays and skips only the rest (counted, sticky notice),
// where it used to discard the whole session when one action failed. The cleaned log is written back.
function load(): { log: Action[]; state: SimState } {
  const read = readStored(STORAGE_KEY)
  if (read.status === 'corrupt' || (read.status === 'ok' && !Array.isArray(read.value))) {
    quarantine(STORAGE_KEY, read.status === 'corrupt' ? read.raw : JSON.stringify(read.value)); reportRecovery('simulation', { quarantined: true })
    return { log: [], state: seed() }
  }
  if (read.status !== 'ok') return { log: [], state: seed() }
  const r = replay(WORLD, seed(), read.value as unknown[])
  if (r.skipped) { quarantine(STORAGE_KEY, JSON.stringify(read.value)); writeStored('simulation', STORAGE_KEY, r.log); reportRecovery('simulation', { skipped: r.skipped }) }
  return { log: r.log, state: r.state }
}

interface SimContext { sim: SimState; act: (action: Action) => Result; reset: () => void }
const Ctx = createContext<SimContext | null>(null)

export function SimulationProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState(() => (isLegacy ? { log: [] as Action[], state: null as unknown as SimState } : load()))
  const live = useRef(store)
  live.current = store
  registerSnapshot('simulation', () => live.current.log)
  // UX-FEEDBACK-01: a control's action reports its outcome once it is applied AND written (refusals as a 3 s error; the inline Msg stays the record).
  const apply_ = useCallback((action: Action, quiet: boolean): Result => {
    const result = apply(WORLD, live.current.state, action)
    let saved = true
    if (result.ok) {
      const next = { log: [...live.current.log, action], state: result.state }
      live.current = next
      setStore(next)
      saved = writeStored('simulation', STORAGE_KEY, next.log)
    }
    if (!quiet) { if (result.ok) confirmWrite(saved, result.note); else notify({ kind: 'error', sticky: false, message: `Refused: ${result.reason}` }) }
    return result
  }, [])
  const act = useCallback((action: Action) => apply_(action, false), [apply_])
  // Development and tests only: a DIRECT call into the shared action layer (the same rules every control uses), so a test can prove that an action is refused even when the UI hides its control. Quiet: test set-up is not user feedback.
  if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __ADULIS_SIM__?: unknown }).__ADULIS_SIM__ = { act: (a: Action) => apply_(a, true), state: () => live.current.state }
  const reset = useCallback(() => {
    removeStored([STORAGE_KEY])
    const next = { log: [] as Action[], state: seed() }
    live.current = next
    setStore(next)
  }, [])
  // SIM-003: publish the simulated reputation for the Buyer and Storefront pages, in the internal simulation only (the MVP shows no purchased reviews).
  const { simulation } = usePrototypeMode()
  REPUTATION.current = !isLegacy && simulation ? buildFeed(store.state) : null
  const value = useMemo(() => ({ sim: store.state, act, reset }), [store, act, reset])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSim(): SimContext {
  const c = useContext(Ctx)
  if (!c || !c.sim) throw new Error('useSim is only available on the marketplace dataset')
  return c
}

/** The simulation state, or null on the legacy dataset (which has no store). isLegacy is a module constant, so the hook order never changes. */
export function useSimOrNull(): SimState | null {
  if (isLegacy) return null
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return useSim().sim
}

/**
 * COURIER-FIX-01: the authoritative Courier Delivery eligibility of a Seller (courier-delivery.ts), or null on the legacy dataset (which keeps its own Courier
 * fixtures). `act` runs the Seller's own SET_COURIER_DELIVERY through the shared action layer. isLegacy is a module constant, so the hook order never changes.
 */
export function useCourierDelivery(sellerId: string): { verdict: CourierDelivery; configured: boolean; act: SimContext['act'] } | null {
  if (isLegacy) return null
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const { sim, act } = useSim()
  return { verdict: courierDelivery(WORLD.sellers[sellerId], sim), configured: courierConfigured(sim, sellerId), act }
}
/** The Seller's Owner (or first team member): the identity the Store setup acts as when it changes Courier Delivery. */
export const ownerOf = (sellerId: string): string => {
  const team = Object.values(WORLD.members).filter(m => m.sellerId === sellerId)
  return (team.find(m => m.status === 'OWNER_RELATIONSHIP') ?? team[0])?.id ?? ''
}
