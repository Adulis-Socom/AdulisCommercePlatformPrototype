// CRE-DISCOVERY-01 (Batch 29G), For You: OPTIONAL Scene-led Creator attribution, an UNRESOLVED POLICY EXPERIMENT (ADU-PROM-01 p.8, OPEN PROM-D05; CPD-074),
// never approved ranking. Pure and deterministic (no React, clock or randomness); Node unit-tests it (tests/unit/creator-discovery.mjs).
//
// The canonical For You feed stays Scene-only: this function never adds, removes or reorders a unit. Applied AFTER ranking (hard cap after ranking), it only
// attaches an attribution to a served Seller Scene unit whose Scene is linked by an eligible registered Promotion (`sceneLeads` in src/creator/discovery.ts:
// Product-only and external-business Promotions are never candidates). Disabled (the default), the result is the feed itself, unit for unit.
// Illustrative limits from the source, not approved numbers: at most one placement per block of `per` (20) served units, never on adjacent units, each
// Scene unit and each Promotion revision at most once, and a different Creator than the previous placement when this Scene offers one (Creator diversity).
// Nearby, Discounts and Locally Made never call it.

export interface PlacementLead { scene: string; promotion_id: string; revision_no: number; creator_id: string }
export interface PlacementConfig { enabled: boolean; per: number }
/** Off by default (founder: "Creator Promotions in very limited amount", ADU-PROM-01 p.8); 20 = the source's illustrative 5 %. */
export const DEFAULT_PLACEMENT: PlacementConfig = { enabled: false, per: 20 }
export interface FeedUnit { scene: string; lead?: PlacementLead }

export function placeCreatorAttributions(feed: readonly string[], leads: readonly PlacementLead[], config: PlacementConfig = DEFAULT_PLACEMENT): FeedUnit[] {
  if (!config.enabled || !leads.length || config.per < 1) return feed.map(scene => ({ scene }))
  const servedScenes = new Set<string>(), usedRevisions = new Set<string>(), usedBlocks = new Set<number>()
  let lastIndex = -2, lastCreator: string | null = null
  return feed.map((scene, i) => {
    const unit: FeedUnit = { scene }
    // No duplicate Scene serving: a Scene that already appeared earlier in the served feed is never attributed again.
    const repeat = servedScenes.has(scene)
    servedScenes.add(scene)
    if (repeat || usedBlocks.has(Math.floor(i / config.per)) || i - lastIndex < 2) return unit
    const open = leads.filter(l => l.scene === scene && !usedRevisions.has(`${l.promotion_id}#${l.revision_no}`))
    const lead = open.find(l => l.creator_id !== lastCreator) ?? open[0]
    if (!lead) return unit
    usedRevisions.add(`${lead.promotion_id}#${lead.revision_no}`)
    usedBlocks.add(Math.floor(i / config.per))
    lastIndex = i
    lastCreator = lead.creator_id
    return { scene, lead }
  })
}
