// CRE-IDENTITY-01 (Batch 29D): the Creator session store, on the pattern of src/simulation/store.tsx. Marketplace dataset only (legacy: none). State is the
// Creator fixture folded over a log of actions that changed it; only the log is kept in sessionStorage under its own key, so a reset is clearing the log.
// Every rule lives in the action layer (admission.ts); controls only call `act`. Not commerce: shown in the current MVP and in the internal simulation (FDA-131).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { datasetKey } from '../marketplace/registry'
import { CATALOGUE, OPERATIONS } from '../marketplace/import'
import { LIVE_POSTS, LIVE_PRODUCTS, isUnpublishedSeeded } from '../demo-data/live'
import { isBuyerVisiblePostAt } from '../demo-data/derived'
import type { ProductId } from '../demo-data/records/products'
import type { ShoppablePostId } from '../demo-data/records/posts'
import { useWorkspace } from '../seller-workspace'
import { CREATOR_DATA } from './data'
import { seedAdmission, type AdmissionResult, type AdmissionState } from './admission'
import { suppressions } from './authoring'
import { applyCreator, type CreatorAction } from './promotions'
import { worldFromMarketplace, type World } from './rules'

export const CREATOR_STORAGE_KEY = `${datasetKey('adulis.creator.v1')}|creator`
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
    product: id => {
      if (!(id in LIVE_PRODUCTS)) return undefined
      const p = LIVE_PRODUCTS[id as ProductId]
      const why = isUnpublishedSeeded(id as ProductId) ? 'UNPUBLISHED' : p.availability === 'Out of Stock' || p.stock <= 0 ? 'OUT_OF_STOCK' : null
      return { seller_id: p.seller, available: why === null, why }
    },
    scene: id => (id in LIVE_POSTS ? { seller_id: LIVE_POSTS[id as ShoppablePostId].seller, public: isBuyerVisiblePostAt(id as ShoppablePostId) } : undefined),
  }
}

function load(): { log: CreatorAction[]; state: AdmissionState } {
  try {
    const saved = JSON.parse(sessionStorage.getItem(CREATOR_STORAGE_KEY) ?? '[]') as CreatorAction[]
    let state = seed()
    const log: CreatorAction[] = []
    // shortcut: a few actions read the effective marketplace facts (publish, revalidate), which may have changed since they were accepted; one that no
    // longer replays is dropped instead of discarding the whole log. A real service would store events, not commands.
    for (const action of saved) { const next = applyCreator(state, action, creatorWorld()).state; if (next !== state) { log.push(action); state = next } }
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
  // PROM-003: the dependency-invalidation job. When a Seller edit (or a publication) makes a SCHEDULED/ACTIVE Promotion ineligible, latch it Private with
  // its reasons, so it never comes back on its own when the facts return (strict any-unavailable-target rule, explicit revalidation: CPD-013, CPD-014).
  const { state: workspace } = useWorkspace()
  useEffect(() => {
    const due = suppressions(live.current.state, creatorWorld())
    if (due.length) act({ type: 'SUPPRESS', promotions: due })
  }, [workspace, store.state, act])
  // Development and tests only: a DIRECT call into the same action layer the controls use (as window.__ADULIS_SIM__), so a test can prove a refusal the UI never offers.
  if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __ADULIS_CREATOR__?: unknown }).__ADULIS_CREATOR__ = { act, state: () => live.current.state, reset }
  // `workspace` in the deps: a Seller edit re-renders Creator screens, which read the same effective facts through `world`.
  const value = useMemo(() => ({ state: store.state, world: creatorWorld(), act, reset }), [store, act, reset, workspace])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/** The Creator store, or null on the legacy dataset (no Creator anything). */
export const useCreators = (): CreatorStore | null => useContext(Ctx)
