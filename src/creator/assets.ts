// CRE-DATA-01 (Batch 29C): the Creator asset manifest. The founder has supplied NO Creator portraits or Promotion images, so every slot is a
// placeholder (path null, availability 'placeholder'): surfaces must render their labelled placeholder (`Pic` / `Thumb` / `usePhoto` pattern) and must
// never substitute a Seller photograph as Creator-authored content. When photographs arrive, an import step fills `path`/`thumb` (as
// tools/media/import-assets.mjs does for the marketplace) and flips availability; nothing here invents a picture. Pure, safe in Node.
import type { CreatorFixtures } from './types.ts'

export interface CreatorAssetEntry {
  assetId: string; entityType: 'creator' | 'promotion'; entityId: string; role: 'creator-portrait' | 'promotion-image'
  revisionNo: number | null; ordinal: number; alt: string; path: string | null; thumb: string | null
  availability: 'placeholder' | 'available' | 'missing'; rights: 'NOT_SUPPLIED'
}

/** One slot per Creator portrait and per Promotion revision image, in fixture order (deterministic). */
export function creatorAssetManifest(fx: CreatorFixtures): CreatorAssetEntry[] {
  const slot = { path: null, thumb: null, availability: 'placeholder', rights: 'NOT_SUPPLIED' } as const
  return [
    ...fx.creators.map(c => ({ assetId: c.portrait_asset_id, entityType: 'creator' as const, entityId: c.creator_id, role: 'creator-portrait' as const, revisionNo: null, ordinal: 1, alt: `Portrait of ${c.display_name} (not yet supplied)`, ...slot })),
    ...fx.promotion_revisions.flatMap(r => r.images.map(i => ({ assetId: i.asset_id, entityType: 'promotion' as const, entityId: r.promotion_id, role: 'promotion-image' as const, revisionNo: r.revision_no, ordinal: i.ordinal, alt: i.alt, ...slot }))),
  ]
}
