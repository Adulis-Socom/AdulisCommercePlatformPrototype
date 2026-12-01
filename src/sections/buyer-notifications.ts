// DISCOVERY-003 (FR-024): the Buyer app's notification feed. Reads the Buyer's own slice of the workspace store (per account: read ids, stamped generated
// events, the per-type choices), the effective follows and saves, what Sellers authored this session and, in the Internal Simulation only, the simulated
// Orders. The pure rules live in src/notifications/buyer.ts; this hook only gathers inputs, stamps NEW generated events once and exposes the actions.
import { useEffect, useMemo } from 'react'
import { isLegacy } from '../marketplace/registry'
import { storyPhase, useWorkspace, type BuyerSession } from '../seller-workspace'
import { useSimOrNull } from '../simulation/store'
import type { Moment } from '../demo-data'
import {
  buildNotifications, isRead, liveCandidates, reconcile, unreadCount, visibleNotifications, type BuyerNotification, type LiveFacts,
} from '../notifications/buyer'

const NONE: readonly never[] = []

export interface BuyerFeed {
  /** Everything the Buyer has, before the per-type choices (so "nothing yet" and "all switched off" can be told apart). */
  all: BuyerNotification[]
  /** What the list shows and the bell counts. */
  items: BuyerNotification[]
  unread: number
  isRead: (n: BuyerNotification) => boolean
  markRead: (id: string) => void
  markAllRead: () => void
}

export function useBuyerFeed(p: {
  buyer: string; signedIn: boolean; at: Moment; simulation: boolean; stored: BuyerSession
  patchStored: (update: (current: BuyerSession) => Partial<BuyerSession>) => void
  follows: readonly string[]; savedProducts: readonly string[]
  authoredScenes: readonly { id: string; seller: string }[]; authoredProducts: readonly { id: string; seller: string }[]
}): BuyerFeed {
  const { buyer, signedIn, at, simulation, stored, patchStored, follows, savedProducts } = p
  const { state } = useWorkspace()
  const sim = useSimOrNull()
  const active = signedIn && !isLegacy
  const generated = stored.notif?.gen ?? NONE
  const read: readonly string[] = stored.notif?.read ?? NONE

  // Recomputed only when the Buyer's inputs or the workspace (Seller edits, Chats) change: the rules walk every collection and Seller.
  const key = `${follows.join('|')}#${savedProducts.join('|')}`
  const candidates = useMemo(() => {
    if (!active) return []
    const facts: LiveFacts = {
      scenes: p.authoredScenes, products: p.authoredProducts,
      stories: Object.values(state.stories).filter(s => s.status === 'published' && s.image && storyPhase(s, state, at).phase === 'live').map(s => ({ id: s.id, seller: s.seller, text: s.text })),
      replies: Object.values(state.chats).filter(c => c.buyerId === buyer).flatMap(c => c.messages.filter(m => m.from === 'seller').map(m => ({ id: m.id, seller: c.sellerId, text: m.text }))),
    }
    return liveCandidates({ buyer, at, follows, savedProducts }, facts)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, buyer, at.at, key, state])
  const clockMinutes = Math.round(state.clockHours * 60)
  const fresh = reconcile(generated, candidates, clockMinutes)
  // Stamp each new event once: the update re-reconciles against the stored list, so a remount or a second effect run adds nothing.
  useEffect(() => {
    if (!fresh.length) return
    patchStored(current => {
      const have = current.notif?.gen ?? []
      const add = reconcile(have, candidates, clockMinutes)
      return add.length ? { notif: { ...current.notif, gen: [...have, ...add] } } : {}
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh.map(g => g.id).join('|')])

  const all = useMemo(() => (active ? buildNotifications({ buyer, at, simulation, follows, savedProducts, sim, generated }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [active, buyer, at.at, simulation, key, sim, generated, state])
  const items = visibleNotifications(all, stored.notifications ?? {}, simulation)
  const markRead = (id: string) => { if (!read.includes(id)) patchStored(current => ({ notif: { ...current.notif, read: [...new Set([...(current.notif?.read ?? []), id])] } })) }
  const markAllRead = () => patchStored(current => ({ notif: { ...current.notif, read: [...new Set([...(current.notif?.read ?? []), ...items.map(n => n.id)])] } }))
  return { all, items, unread: unreadCount(items, read), isRead: n => isRead(n, read), markRead, markAllRead }
}
