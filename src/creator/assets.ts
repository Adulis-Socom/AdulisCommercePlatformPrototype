// CRE-DATA-01 (Batch 29C) + PROTO-PRESENTATION-001: the Creator asset manifest. Metadata only (never bytes): the founder's Creator photographs are local and
// gitignored (docs/references/creator/Adulis_Creator_Demo_Package/incoming-assets/, public/demo-assets/marketplace/creators/). `tools/creator/import-media.mjs`
// (`pnpm run creator:media`, also run by `creator:build`) validates every file and writes `src/creator/data/media-import.json`; this pure function merges
// that record into one entry per Creator portrait and Promotion image slot. Availability:
//   available   a validated founder file with a runtime derivative (path/thumb); a clean checkout has no file, so surfaces fall back to the labelled placeholder
//   missing     a file was expected (the founder manifest names it) but is absent or failed validation (`issues` says why)
//   placeholder no file was ever supplied for the slot (for example a photo slot authored in the app)
// Nothing here invents a picture, and a Seller photograph is never substituted for Creator-authored content. Pure, safe in Node.
import type { CreatorFixtures } from './types.ts'

/** What the media step recorded about one planned asset id (tools/creator/import-media.mjs). */
export interface CreatorMediaRecord {
  assetId: string; status: 'available' | 'invalid' | 'missing'
  sourceFile: string | null; format: string | null; bytes: number | null; sha256: string | null; sourceWidth: number | null; sourceHeight: number | null
  /** First 8 hex characters of the original's SHA-256: part of every derivative name. */
  revision: string | null
  path: string | null; thumb: string | null; width: number | null; height: number | null; thumbWidth: number | null; thumbHeight: number | null
  issues: string[]
  founderRights: string
}
export interface CreatorMediaImport { generator: string; input: string; output: string; derivatives: Record<string, unknown>; counts: Record<string, number>; assets: CreatorMediaRecord[] }

export interface CreatorAssetEntry {
  assetId: string; entityType: 'creator' | 'promotion'; entityId: string; role: 'creator-portrait' | 'promotion-image'
  revisionNo: number | null; ordinal: number; alt: string
  /** Runtime derivative URLs (full / small thumbnail), null unless `availability` is 'available'. */
  path: string | null; thumb: string | null
  availability: 'placeholder' | 'available' | 'missing'
  /** FOUNDER_SUPPLIED_LOCAL_ONLY = a founder file that stays local until redistribution rights and Git publication are authorised; NOT_SUPPLIED = no file. */
  rights: 'FOUNDER_SUPPLIED_LOCAL_ONLY' | 'NOT_SUPPLIED'
  /** The founder package's own rights word for the slot (UNVERIFIED_INTERNAL_ONLY), carried verbatim. */
  founderRights: string | null
  width: number | null; height: number | null; thumbWidth: number | null; thumbHeight: number | null
  sha256: string | null; bytes: number | null; revision: string | null; sourceFile: string | null; format: string | null; issues: string[]
}

/** One slot per Creator portrait and per Promotion revision image, in fixture order (deterministic). `media` = the media step's record by asset id. */
export function creatorAssetManifest(fx: CreatorFixtures, media?: ReadonlyMap<string, CreatorMediaRecord>): CreatorAssetEntry[] {
  const entry = (assetId: string, base: Pick<CreatorAssetEntry, 'entityType' | 'entityId' | 'role' | 'revisionNo' | 'ordinal' | 'alt'>): CreatorAssetEntry => {
    const m = media?.get(assetId)
    const ok = m?.status === 'available'
    return {
      assetId, ...base,
      path: ok ? m.path : null, thumb: ok ? m.thumb : null,
      availability: ok ? 'available' : m ? 'missing' : 'placeholder',
      rights: ok ? 'FOUNDER_SUPPLIED_LOCAL_ONLY' : 'NOT_SUPPLIED', founderRights: m?.founderRights ?? null,
      width: ok ? m.width : null, height: ok ? m.height : null, thumbWidth: ok ? m.thumbWidth : null, thumbHeight: ok ? m.thumbHeight : null,
      sha256: m?.sha256 ?? null, bytes: m?.bytes ?? null, revision: m?.revision ?? null, sourceFile: m?.sourceFile ?? null, format: m?.format ?? null, issues: m?.issues ?? [],
    }
  }
  return [
    ...fx.creators.map(c => entry(c.portrait_asset_id, { entityType: 'creator', entityId: c.creator_id, role: 'creator-portrait', revisionNo: null, ordinal: 1, alt: `Portrait of ${c.display_name}${c.niche ? `, ${c.niche}` : ''}: a fictional demo Creator` })),
    ...fx.promotion_revisions.flatMap(r => r.images.map(i => entry(i.asset_id, { entityType: 'promotion', entityId: r.promotion_id, role: 'promotion-image', revisionNo: r.revision_no, ordinal: i.ordinal, alt: i.alt }))),
  ]
}
