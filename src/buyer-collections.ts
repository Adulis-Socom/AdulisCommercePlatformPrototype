// BUYER-FIX-02: the Buyer's private Collections as plain data and pure rules. A Collection holds Save keys ("product:ID" / "post:ID", and since
// CRE-DISCOVERY-01 "promotion:ID", an independent target type: a Promotion is never a Product or Scene save); the default
// "Saved" Collection always exists and can be neither renamed nor deleted. Nothing here reads a Product or Scene: an item whose record is gone stays in
// its Collection (shown as unavailable by the screens) until the Buyer removes it.
// SAVED-FIX-01 (FR-045): `savedAt` = when each item joined THIS Collection (ISO time, or a source date YYYY-MM-DD read as the Market day). An item without one is
// a historic membership whose time is unknown: it ranks below every timed one and by its insertion order (items are appended), never by an invented date.
export interface BuyerCollection { id: string; name: string; isDefault: boolean; items: string[]; savedAt?: Record<string, string> }

export const MAX_COLLECTION_NAME = 40
export const MAX_COLLECTIONS = 50

/** The Buyer's Collections from a seed list, with a default one guaranteed. */
export function ensureDefault(list: readonly BuyerCollection[]): BuyerCollection[] {
  const copy = list.map(c => ({ ...c, items: [...new Set(c.items)], ...(c.savedAt ? { savedAt: { ...c.savedAt } } : {}) }))
  if (copy.some(c => c.isDefault)) return copy
  return [{ id: 'COL-SAVED', name: 'Saved', isDefault: true, items: [] }, ...copy]
}

/** A name problem, or null when the name is acceptable (trimmed, 1 to 40 characters, not already used by another Collection, ignoring case and spacing). */
export function nameProblem(name: string, list: readonly BuyerCollection[], exceptId?: string): string | null {
  const t = name.trim().replace(/\s+/g, ' ')
  if (!t) return 'Give the Collection a name.'
  if (t.length > MAX_COLLECTION_NAME) return `Use at most ${MAX_COLLECTION_NAME} characters.`
  if (list.some(c => c.id !== exceptId && c.name.trim().toLowerCase() === t.toLowerCase())) return 'You already have a Collection with this name.'
  return null
}

export const clean = (name: string) => name.trim().replace(/\s+/g, ' ')

/** Next id like COL-NEW-001, never reusing one. */
export function nextId(list: readonly BuyerCollection[]): string {
  const max = list.reduce((m, c) => { const n = /^COL-NEW-(\d+)$/.exec(c.id); return n ? Math.max(m, Number(n[1])) : m }, 0)
  return `COL-NEW-${String(max + 1).padStart(3, '0')}`
}

export function create(list: readonly BuyerCollection[], name: string, items: readonly string[] = [], at: string = new Date().toISOString()): { list: BuyerCollection[]; id: string } | { error: string } {
  const error = nameProblem(name, list) ?? (list.length >= MAX_COLLECTIONS ? `You can keep up to ${MAX_COLLECTIONS} Collections.` : null)
  if (error) return { error }
  const id = nextId(list), unique = [...new Set(items)]
  return { list: [...list, { id, name: clean(name), isDefault: false, items: unique, savedAt: Object.fromEntries(unique.map(k => [k, at])) }], id }
}

export function rename(list: readonly BuyerCollection[], id: string, name: string): { list: BuyerCollection[] } | { error: string } {
  const target = list.find(c => c.id === id)
  if (!target) return { error: 'This Collection no longer exists.' }
  if (target.isDefault) return { error: 'The Saved Collection keeps its name.' }
  const error = nameProblem(name, list, id)
  return error ? { error } : { list: list.map(c => (c.id === id ? { ...c, name: clean(name) } : c)) }
}

/** Deleting a Collection removes the Collection only; an item that was in no other Collection is no longer saved. */
export function remove(list: readonly BuyerCollection[], id: string): { list: BuyerCollection[] } | { error: string } {
  const target = list.find(c => c.id === id)
  if (!target) return { error: 'This Collection no longer exists.' }
  if (target.isDefault) return { error: 'The Saved Collection cannot be deleted.' }
  return { list: list.filter(c => c.id !== id) }
}

/** Adds an item to a Collection once, stamped `at` (now): false when it is already there (a duplicate is never added and keeps its time). */
export function add(list: readonly BuyerCollection[], id: string, key: string, at: string = new Date().toISOString()): { list: BuyerCollection[]; added: boolean } {
  const target = list.find(c => c.id === id)
  if (!target || target.items.includes(key)) return { list: [...list], added: false }
  return { list: list.map(c => (c.id === id ? { ...c, items: [...c.items, key], savedAt: { ...c.savedAt, [key]: at } } : c)), added: true }
}

const without = (c: BuyerCollection, key: string): BuyerCollection => {
  if (!c.items.includes(key)) return c
  const { [key]: _gone, ...rest } = c.savedAt ?? {} // eslint-disable-line @typescript-eslint/no-unused-vars
  return { ...c, items: c.items.filter(k => k !== key), ...(c.savedAt ? { savedAt: rest } : {}) }
}
/** Removing ends that membership: a later re-add is a NEW save with a new time. */
export const removeItem = (list: readonly BuyerCollection[], id: string, key: string): BuyerCollection[] => list.map(c => (c.id === id ? without(c, key) : c))
/** The Buyer unsaves an item: it leaves every Collection. */
export const unsave = (list: readonly BuyerCollection[], key: string): BuyerCollection[] => list.map(c => without(c, key))
export const isSaved = (list: readonly BuyerCollection[], key: string) => list.some(c => c.items.includes(key))
export const collectionsOf = (list: readonly BuyerCollection[], key: string) => list.filter(c => c.items.includes(key))

// ---------- SAVED-FIX-01: newest first ----------
/** Comparable time of a membership: ms, or -Infinity when unknown. A date-only source value is the start of that Market day (EAT, +03:00). */
export function savedTime(at: string | undefined): number {
  if (!at) return -Infinity
  const ms = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(at) ? `${at}T00:00:00+03:00` : at)
  return Number.isNaN(ms) ? -Infinity : ms
}
/** A Collection's items, most recently saved first; equal or unknown times fall back to insertion order (later = newer). Deterministic. */
export function newestFirst(c: BuyerCollection): string[] {
  return c.items.map((key, i) => ({ key, i, t: savedTime(c.savedAt?.[key]) })).sort((a, b) => b.t - a.t || b.i - a.i).map(x => x.key)
}
/** The time of a Collection's latest save (-Infinity when empty or unknown). */
export const lastSaved = (c: BuyerCollection) => Math.max(-Infinity, ...c.items.map(k => savedTime(c.savedAt?.[k])))
/**
 * The Saved screen order: the default Collection first, then custom ones by their latest save (newest first); a tie (unknown times, empty Collections)
 * keeps the Buyer's own order. Provisional (FDS): the founder asked for newest items first, not a Collection order.
 */
export function savedScreenOrder(list: readonly BuyerCollection[]): BuyerCollection[] {
  return list.map((c, i) => ({ c, i, t: lastSaved(c) })).sort((a, b) => Number(b.c.isDefault) - Number(a.c.isDefault) || b.t - a.t || a.i - b.i).map(x => x.c)
}
/**
 * "Recently saved" across every private Collection: each item once, at its LATEST save; newest first. Ties (equal or unknown times) keep a deterministic
 * order: Collections in the Buyer's order, each newest first. `limit` caps the strip.
 */
export function recentlySaved(list: readonly BuyerCollection[], limit = Infinity): { key: string; at: string | null; collectionId: string }[] {
  const seq = list.flatMap(c => newestFirst(c).map(key => ({ key, at: c.savedAt?.[key] ?? null, collectionId: c.id, t: savedTime(c.savedAt?.[key]) })))
  const best = new Map<string, (typeof seq)[number] & { order: number }>()
  seq.forEach((x, order) => { const b = best.get(x.key); if (!b || x.t > b.t) best.set(x.key, { ...x, order }) })
  return [...best.values()].sort((a, b) => b.t - a.t || a.order - b.order).slice(0, limit).map(({ key, at, collectionId }) => ({ key, at, collectionId }))
}

/** Items of a Collection split by kind, in the order saved. */
export function split(c: BuyerCollection): { products: string[]; posts: string[]; promotions: string[] } {
  const of = (prefix: string) => c.items.filter(k => k.startsWith(prefix)).map(k => k.slice(prefix.length))
  return { products: of('product:'), posts: of('post:'), promotions: of('promotion:') }
}

/** Sessions that stored the earlier "saved changes" map: apply it on top of the seed (true adds to the default Collection, false removes everywhere). */
export function applyLegacySaves(list: readonly BuyerCollection[], saved: Readonly<Record<string, boolean>> | null | undefined): BuyerCollection[] {
  let out = ensureDefault(list)
  const def = out.find(c => c.isDefault)!.id
  for (const [key, on] of Object.entries(saved ?? {})) out = on ? add(out, def, key).list : unsave(out, key)
  return out
}

/** A stored list read back from the session: shapes repaired, duplicates dropped, a default guaranteed. */
export function normalize(raw: unknown): BuyerCollection[] | null {
  if (!Array.isArray(raw)) return null
  const seen = new Set<string>()
  const list: BuyerCollection[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const c = item as Partial<BuyerCollection>
    if (typeof c.id !== 'string' || seen.has(c.id)) continue
    seen.add(c.id)
    const items = Array.isArray(c.items) ? [...new Set(c.items.filter((k): k is string => typeof k === 'string' && /^(product|post|promotion):.+/.test(k)))] : []
    // SAVED-FIX-01: keep only readable times of items that are still members (an older session without times stays untimed: insertion order).
    const raw = c.savedAt && typeof c.savedAt === 'object' ? (c.savedAt as Record<string, unknown>) : {}
    const savedAt = Object.fromEntries(items.flatMap(k => (typeof raw[k] === 'string' && savedTime(raw[k] as string) > -Infinity ? [[k, raw[k] as string]] : [])))
    list.push({ id: c.id, name: typeof c.name === 'string' && c.name.trim() ? clean(c.name).slice(0, MAX_COLLECTION_NAME) : 'Collection', isDefault: c.isDefault === true, items, ...(Object.keys(savedAt).length ? { savedAt } : {}) })
  }
  return ensureDefault(list.map((c, i, all) => (c.isDefault && all.findIndex(x => x.isDefault) !== i ? { ...c, isDefault: false } : c)))
}
