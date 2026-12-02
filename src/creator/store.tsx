// CRE-IDENTITY-01 (Batch 29D): the Creator session store, on the pattern of src/simulation/store.tsx. Marketplace dataset only (legacy: none). State is the
// Creator fixture folded over a log of actions that changed it; only the log is kept in sessionStorage under its own key, so a reset is clearing the log.
// Every rule lives in the action layer (admission.ts); controls only call `act`. Not commerce: shown in the current MVP and in the internal simulation (FDA-131).
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { datasetKey } from '../marketplace/registry'
import { CATALOGUE, OPERATIONS } from '../marketplace/import'
import { CREATOR_DATA } from './data'
import { seedAdmission, type AdmissionResult, type AdmissionState } from './admission'
import { applyCreator, type CreatorAction } from './promotions'
import { worldFromMarketplace, type World } from './rules'

export const CREATOR_STORAGE_KEY = `${datasetKey('adulis.creator.v1')}|creator`
let seeded: AdmissionState | null = null
const seed = (): AdmissionState => (seeded ??= seedAdmission(CREATOR_DATA!))
/**
 * The marketplace facts Promotions read. shortcut: the supplied records, not the Seller's session edits (live.ts); 29F (PROM-003, "current effective
 * publication checks") swaps in an effective-records World through the same interface.
 */
let world: World | null = null
export const creatorWorld = (): World => (world ??= worldFromMarketplace(CATALOGUE, OPERATIONS.team_members))

function load(): { log: CreatorAction[]; state: AdmissionState } {
  try {
    const log = JSON.parse(sessionStorage.getItem(CREATOR_STORAGE_KEY) ?? '[]') as CreatorAction[]
    let state = seed()
    for (const action of log) { const next = applyCreator(state, action, creatorWorld()).state; if (next === state) throw new Error('log no longer replays'); state = next }
    return { log, state }
  } catch { try { sessionStorage.removeItem(CREATOR_STORAGE_KEY) } catch { /* storage unavailable: start from the seed */ } return { log: [], state: seed() } }
}

export interface CreatorStore { state: AdmissionState; world: World; act: (action: CreatorAction) => AdmissionResult; reset: () => void }
const Ctx = createContext<CreatorStore | null>(null)

export function CreatorProvider({ children }: { children: ReactNode }) {
  if (!CREATOR_DATA) return <>{children}</>
  return <CreatorStoreProvider>{children}</CreatorStoreProvider>
}
function CreatorStoreProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState(load)
  const live = useRef(store)
  live.current = store
  const act = useCallback((action: CreatorAction): AdmissionResult => {
    const result = applyCreator(live.current.state, action, creatorWorld())
    if (result.state !== live.current.state) { // accepted, or a refused link that recorded its conflict case
      const next = { log: [...live.current.log, action], state: result.state }
      live.current = next
      setStore(next)
      try { sessionStorage.setItem(CREATOR_STORAGE_KEY, JSON.stringify(next.log)) } catch { /* not persisted */ }
    }
    return result
  }, [])
  const reset = useCallback(() => {
    try { sessionStorage.removeItem(CREATOR_STORAGE_KEY) } catch { /* nothing stored */ }
    const next = { log: [] as CreatorAction[], state: seed() }
    live.current = next
    setStore(next)
  }, [])
  // Development and tests only: a DIRECT call into the same action layer the controls use (as window.__ADULIS_SIM__), so a test can prove a refusal the UI never offers.
  if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __ADULIS_CREATOR__?: unknown }).__ADULIS_CREATOR__ = { act, state: () => live.current.state, reset }
  const value = useMemo(() => ({ state: store.state, world: creatorWorld(), act, reset }), [store, act, reset])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/** The Creator store, or null on the legacy dataset (no Creator anything). */
export const useCreators = (): CreatorStore | null => useContext(Ctx)
