// STAB-003 (IR-085, PROTO-STABILIZATION-001 S2): the shared browser-storage helpers every session store uses. Prototype persistence only (no database,
// no network). Each store keeps its own key, versioned by dataset (datasetKey) and, inside, by mode and Account where it holds per-person data.
// - readStored tells "nothing saved", "unreadable" (corrupt JSON) and "storage unavailable" apart; an unreadable value is QUARANTINED under
//   `<key>|quarantine` (never silently wiped) and the store starts from what it can still trust.
// - writeStored reports every failed write (quota, storage disabled): the store keeps working in memory, a sticky toast and the persistent
//   "Not saved" indicator (ToastHost) say so until a later write succeeds. It never claims "saved" for a write that failed.
// - exportSession downloads the in-memory contents of the stores as JSON (no network), the way out when saving fails.
// Pure TypeScript (no React): unit-tested in tests/unit/persistence.mjs with a fake Storage.
import { dismiss, notify } from './toast.ts'

export type StoreId = 'workspace' | 'simulation' | 'creator' | 'attribution' | 'companion' | 'theme' | 'selected-seller' | 'auth-background'
export const STORE_LABEL: Record<StoreId, string> = {
  workspace: 'Seller and Buyer session', simulation: 'Internal simulation', creator: 'Creator session', attribution: 'Creator measurement',
  companion: 'Companion session', theme: 'Theme choice', 'selected-seller': 'Selected Seller', 'auth-background': 'Sign-in background',
}
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const session = (): Store => globalThis.sessionStorage

export type ReadResult = { status: 'empty' } | { status: 'ok'; value: unknown } | { status: 'corrupt'; raw: string } | { status: 'unavailable' }
/** Read and parse one key. Never throws. */
export function readStored(key: string, storage: () => Store = session): ReadResult {
  let raw: string | null
  try { raw = storage().getItem(key) } catch { return { status: 'unavailable' } }
  if (raw === null) return { status: 'empty' }
  try { return { status: 'ok', value: JSON.parse(raw) } } catch { return { status: 'corrupt', raw } }
}

/** Keep an unreadable value aside under `<key>|quarantine` (best effort) and clear the key, so the store can start again without losing the bytes. */
export function quarantine(key: string, raw: string, storage: () => Store = session): boolean {
  try { storage().setItem(`${key}|quarantine`, raw); storage().removeItem(key); return true } catch { return false }
}

export type Failure = 'quota' | 'unavailable'
export const failureOf = (e: unknown): Failure => {
  const x = e as { name?: string; code?: number } | null
  return x?.name === 'QuotaExceededError' || x?.name === 'NS_ERROR_DOM_QUOTA_REACHED' || x?.code === 22 || x?.code === 1014 ? 'quota' : 'unavailable'
}

// ---------- health: which stores are currently kept in memory only ----------
let failing: Partial<Record<StoreId, Failure>> = {}
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())
export const subscribeHealth = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const healthSnapshot = (): Readonly<Partial<Record<StoreId, Failure>>> => failing
export const persistToastId = (store: StoreId) => `persist:${store}`

function markFailed(store: StoreId, why: Failure) {
  if (failing[store] === why) return
  failing = { ...failing, [store]: why }
  emit()
  notify({ id: persistToastId(store), kind: 'error', sticky: true, message: `${STORE_LABEL[store]} could not be saved (${why === 'quota' ? 'browser storage is full' : 'browser storage is unavailable'}). Changes are kept in memory only and are lost on reload: use Export in the "Not saved" note to keep a copy.` })
}
function markSaved(store: StoreId) {
  if (!failing[store]) return
  const rest = { ...failing }
  delete rest[store]
  failing = rest
  emit()
  dismiss(persistToastId(store))
  notify({ kind: 'info', message: `${STORE_LABEL[store]}: saving works again.` })
}

/** Write one key as JSON. Returns true only when the browser stored it; a failure is reported (sticky toast + indicator) and returns false. */
export function writeStored(store: StoreId, key: string, value: unknown, storage: () => Store = session): boolean {
  try { storage().setItem(key, typeof value === 'string' ? value : JSON.stringify(value)) } catch (e) { markFailed(store, failureOf(e)); return false }
  markSaved(store)
  return true
}
/** The confirmation of a change that was just written: a success toast, or (write failed) an error saying it is in memory only. Never a false "saved". */
export const confirmWrite = (saved: boolean, message: string): string =>
  notify(saved ? { kind: 'success', message } : { kind: 'error', sticky: false, message: `${message.replace(/\.$/, '')} (in memory only: saving to this browser failed).` })

/** Remove keys (a scoped Reset). A storage that cannot be reached has nothing to remove. */
export function removeStored(keys: string[], storage: () => Store = session): void {
  for (const k of keys) { try { storage().removeItem(k) } catch { /* nothing stored */ } }
}

/** What a load had to set aside, reported once as a sticky toast (the user should know part of the session did not come back). */
export interface Recovery { quarantined?: boolean; skipped?: number; retired?: number; dropped?: string[] }
export function reportRecovery(store: StoreId, r: Recovery): string | null {
  const parts = [
    r.quarantined ? 'the saved copy could not be read and was set aside' : '',
    r.dropped?.length ? `${r.dropped.length} unreadable part${r.dropped.length === 1 ? '' : 's'} skipped (${r.dropped.slice(0, 3).join(', ')}${r.dropped.length > 3 ? ', …' : ''})` : '',
    r.skipped ? `${r.skipped} saved action${r.skipped === 1 ? '' : 's'} no longer appl${r.skipped === 1 ? 'ies' : 'y'} and ${r.skipped === 1 ? 'was' : 'were'} skipped` : '',
    r.retired ? `${r.retired} action${r.retired === 1 ? '' : 's'} from the retired demo data ignored` : '',
  ].filter(Boolean)
  if (!parts.length) return null
  return notify({ id: `recovered:${store}`, kind: 'error', sticky: true, message: `${STORE_LABEL[store]} restored with changes: ${parts.join('; ')}. Everything else was kept.` })
}

/**
 * Keep every top-level section of a saved object that still has the expected shape (`empty` gives it), drop the rest, and drop map entries that are
 * not objects. Unknown extra sections are kept (a newer build may have written them). shortcut: checks shape one level deep, not each record's
 * fields; a typed schema per record would be the upgrade if malformed records ever reach a screen.
 */
export function keepValidSections<T extends object>(parsed: unknown, empty: T): { value: T; dropped: string[] } {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { value: empty, dropped: ['everything'] }
  const out: Record<string, unknown> = { ...(parsed as Record<string, unknown>) }, dropped: string[] = []
  const kind = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v)
  for (const [k, def] of Object.entries(empty)) {
    if (!(k in out)) { out[k] = def; continue }
    const v = out[k], want = kind(def), got = kind(v)
    const ok = want === 'null' ? got === 'null' || got === 'array' || got === 'object' : got === want
    if (!ok) { out[k] = def; dropped.push(k); continue }
    if (want === 'object' && got === 'object') {
      const entries = Object.entries(v as Record<string, unknown>)
      const good = entries.filter(([, e]) => kind(e) === 'object')
      if (good.length !== entries.length) { out[k] = Object.fromEntries(good); dropped.push(...entries.filter(([, e]) => kind(e) !== 'object').map(([id]) => `${k}.${id}`)) }
    }
  }
  return { value: out as T, dropped }
}

// ---------- export ----------
const snapshots = new Map<StoreId, () => unknown>()
/** A store registers how to read its CURRENT in-memory contents (what Export downloads, even when the browser copy is stale). */
export const registerSnapshot = (store: StoreId, read: () => unknown) => { snapshots.set(store, read) }
export function sessionExport(only?: StoreId[]): { exported_at: string; note: string; stores: Partial<Record<StoreId, unknown>> } {
  const stores: Partial<Record<StoreId, unknown>> = {}
  for (const [id, read] of snapshots) if (!only || only.includes(id)) stores[id] = read()
  return { exported_at: new Date().toISOString(), note: 'Adulis prototype session export (synthetic demo data, this browser tab only). Not a backup of any real account.', stores }
}
/** Download the export as a JSON file. Browser only; nothing leaves the machine. */
export function exportSession(only?: StoreId[], name = 'adulis-session'): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(sessionExport(only), null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url; a.download = `${name}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  notify({ kind: 'success', message: 'Session exported as a JSON file.' })
}
