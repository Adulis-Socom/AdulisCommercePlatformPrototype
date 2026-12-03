// UX-FEEDBACK-01 (FR-035, PROTO-STABILIZATION-001 S2): the ONE shared notification queue for every surface. Pure (no React, no DOM), so the action
// layers (Creator seam, simulation store, persistence helpers) and Node unit tests can call it; `ToastHost.tsx` renders it (ADU-DS-01 pp.7, 14).
// Rules: success/info stay 3,000 ms once visible (the host pauses that on hover/focus); a sticky toast (default for `error`) stays until dismissed
// or addressed (`dismiss(id)`); at most 3 are visible, the rest wait in order; the same id (default kind + message) is never shown twice: it is
// refreshed in place and its timer restarts. Callers notify only AFTER the shared action and its persistence succeeded (no false success).
export type ToastKind = 'success' | 'info' | 'error'
export interface Toast { id: string; kind: ToastKind; message: string; sticky: boolean; seq: number; leaving: boolean }
export interface ToastInput { kind: ToastKind; message: string; id?: string; sticky?: boolean }

export const TOAST_MS = 3000
export const TOAST_EXIT_MS = 180 // ADU-DS-01 p.14: 180 ms toast motion, ease-out in, ease-in out
export const MAX_VISIBLE = 3

let toasts: Toast[] = []
let seq = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())

/** Show (or refresh) a toast. Returns its id, for `dismiss` once the condition it reports is addressed. */
export function notify(input: ToastInput): string {
  const id = input.id ?? `${input.kind}:${input.message}`
  const toast: Toast = { id, kind: input.kind, message: input.message, sticky: input.sticky ?? input.kind === 'error', seq: ++seq, leaving: false }
  toasts = toasts.some(t => t.id === id) ? toasts.map(t => (t.id === id ? toast : t)) : [...toasts, toast]
  emit()
  return id
}

/** Remove a toast: it plays its exit motion, then leaves the queue (a queued one then moves up). Unknown ids are ignored. */
export function dismiss(id: string): void {
  const t = toasts.find(x => x.id === id)
  if (!t || t.leaving) return
  toasts = toasts.map(x => (x.id === id ? { ...x, leaving: true } : x))
  emit()
  setTimeout(() => { if (toasts.find(x => x.id === id)?.leaving) { toasts = toasts.filter(x => x.id !== id); emit() } }, TOAST_EXIT_MS)
}

export const subscribeToasts = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const toastSnapshot = (): readonly Toast[] => toasts
/** The toasts on screen (oldest first); the rest are queued behind them. */
export const visibleToasts = (list: readonly Toast[] = toasts): readonly Toast[] => list.slice(0, MAX_VISIBLE)
/** A confirmation belongs to the surface that caused it: switching surface drops transient toasts (sticky errors stay until addressed). */
export const clearTransientToasts = () => { if (toasts.some(t => !t.sticky)) { toasts = toasts.filter(t => t.sticky); emit() } }
/** Tests only: start from an empty queue. */
export const clearToasts = () => { toasts = []; emit() }
