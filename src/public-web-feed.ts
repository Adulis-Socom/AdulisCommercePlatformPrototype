// WEB-FIX-01: the non-personalised public feed (once the independent Web App's Home; since WEB-PARITY-01 used by the editorial Search landing). ONE function, one seam: a later work order may hand it a Buyer to personalise for, but a public
// visitor never has one, so what is returned here is non-personalised and identical for every visitor: eligible published Scenes and Products of public
// (Active) Sellers only (the same visibility rules the Buyer reads), taken one per Seller in turn so no single Seller fills the page. Nothing here reads
// an account, a follow, a like, a save, a search or a clock beyond the story moment.
import { buyerVisiblePostsAt, buyerVisibleProductsAt, type Moment, type ProductId, type ShoppablePostId } from './demo-data/index.ts'
import { LIVE_POSTS, LIVE_PRODUCTS } from './demo-data/live.ts'

export const HOME_FEED_SIZE = 12

/** Round-robin by owner, keeping each owner's own order: the first of every Seller, then the second of every Seller, and so on. */
function interleave<T extends string>(ids: readonly T[], owner: (id: T) => string, limit: number): T[] {
  const lanes = new Map<string, T[]>()
  for (const id of ids) lanes.set(owner(id), [...(lanes.get(owner(id)) ?? []), id])
  const out: T[] = []
  for (let round = 0; out.length < limit; round++) {
    const row = [...lanes.values()].map(lane => lane[round]).filter((id): id is T => id !== undefined)
    if (row.length === 0) break
    out.push(...row.slice(0, limit - out.length))
  }
  return out
}

export interface PublicHomeFeed { scenes: ShoppablePostId[]; products: ProductId[] }

/**
 * The public Home feed at a story moment. `viewer` is deliberately not accepted yet: personalisation (DISCOVERY-002) will add it here and nowhere else,
 * and public visitors will keep calling this with none.
 */
export function publicHomeFeed(at: Moment, limit = HOME_FEED_SIZE): PublicHomeFeed {
  const scenes = interleave(buyerVisiblePostsAt(at), id => LIVE_POSTS[id].seller, limit)
  const products = interleave(buyerVisibleProductsAt(at), id => LIVE_PRODUCTS[id].seller, limit)
  return { scenes, products }
}
