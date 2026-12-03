// STAB-004 (IR-090 / BLK-003): the canonical Scene hotspot mapping file `Adulis_Scene_Hotspot_Mappings.json`, pure (no React, no store, no
// browser) so Node can unit-test it (explicit .ts imports only).
//
// Pins live in the browser session only (no backend). This file is how a founder keeps them: Export writes every catalogue Scene's tag composition
// bound to the EXACT photo it was placed on (asset id + SHA-256 + revision from src/marketplace/asset-manifest.json, or the revision of a Seller's own
// photo); Import validates the whole file first, reports every reject, and only then applies the accepted Scenes (the caller backs up the current
// mapping first). Nothing here invents a position: a tag is either explicitly positioned (normalized 0..1 of the photo's own frame, origin top left)
// or explicitly "unpositioned". A Scene is accepted or rejected as a whole, so a half-valid composition never renumbers tags.
import { pinStatus, type PinTag, type TagState } from './scene-tags.ts'

export const MAPPING_FILE = 'Adulis_Scene_Hotspot_Mappings.json'
export const MAPPING_SCHEMA = 'adulis.scene-hotspot-mappings'
export const MAPPING_VERSION = 1

export interface PhotoIdentity {
  /** 'catalogue' = the supplied photograph (manifest), 'seller-photo' = the Seller's replacement, 'none' = the Scene has no photo revision. */
  source: 'catalogue' | 'seller-photo' | 'none'
  asset_id: string | null
  sha256: string | null
  revision: string | null
}
export type MappingPosition = { x: number; y: number } | 'unpositioned'
export interface MappingTag { tag_id: string; product_id: string; position: MappingPosition; needs_review?: true }
export interface MappingScene { scene_id: string; seller_id: string; photo: PhotoIdentity; next_tag: number; tags: MappingTag[] }
export interface MappingFile { schema: typeof MAPPING_SCHEMA; version: typeof MAPPING_VERSION; dataset: string; exported_at: string; scenes: MappingScene[] }

/** What the app knows now: the dataset, each catalogue Scene's Seller and CURRENT photo identity, and who owns a Product (undefined = no such Product). */
export interface MappingWorld {
  dataset: string
  scenes: Readonly<Record<string, { seller: string; photo: PhotoIdentity }>>
  productSeller: (productId: string) => string | undefined
}

/** The current mapping of every catalogue Scene. A pin that needs review (placed on another photo) is exported unpositioned and flagged: it is not valid on this photo. */
export function exportMappings(world: MappingWorld, tagsOf: (sceneId: string) => TagState<PinTag>, exportedAt: string): MappingFile {
  return {
    schema: MAPPING_SCHEMA, version: MAPPING_VERSION, dataset: world.dataset, exported_at: exportedAt,
    scenes: Object.entries(world.scenes).map(([id, scene]) => {
      const state = tagsOf(id)
      return {
        scene_id: id, seller_id: scene.seller, photo: scene.photo, next_tag: state.next,
        tags: state.tags.map(t => {
          const st = pinStatus(t, scene.photo.revision)
          return { tag_id: t.id, product_id: t.product, position: st === 'positioned' ? { x: t.x!, y: t.y! } : 'unpositioned', ...(st === 'needs-review' ? { needs_review: true as const } : {}) }
        }),
      }
    }),
  }
}

export type RejectCode =
  | 'FILE_FORMAT' | 'SCHEMA' | 'VERSION' | 'DATASET' | 'SCENE_FORMAT' | 'SCENE_UNKNOWN' | 'SCENE_DUPLICATE' | 'SELLER_MISMATCH' | 'PHOTO_STALE' | 'PHOTO_MISSING'
  | 'TAG_FORMAT' | 'TAG_DUPLICATE' | 'PRODUCT_DUPLICATE' | 'PRODUCT_UNKNOWN' | 'PRODUCT_OWNERSHIP' | 'POSITION_FORMAT' | 'COORD_BOUNDS'
export interface Reject { scene_id?: string; tag_id?: string; code: RejectCode; message: string }
export interface AcceptedScene { scene_id: string; tags: TagState<PinTag>; positioned: number }
export interface ValidationReport { accepted: AcceptedScene[]; rejects: Reject[]; rejectedScenes: number; unchangedScenes: number }

const TAG_ID = /^T[1-9]\d{0,5}$/
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const sameIdentity = (a: PhotoIdentity, b: unknown) => isObj(b) && b.source === a.source && b.asset_id === a.asset_id && b.sha256 === a.sha256 && b.revision === a.revision
const unit = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1

/** Validates a parsed file against the current world WITHOUT applying anything. Every problem is reported; a Scene with any problem is rejected whole. */
export function validateMappings(raw: unknown, world: MappingWorld): ValidationReport {
  const rejects: Reject[] = []
  const fileReject = (code: RejectCode, message: string): ValidationReport => ({ accepted: [], rejects: [{ code, message }], rejectedScenes: 0, unchangedScenes: Object.keys(world.scenes).length })
  if (!isObj(raw)) return fileReject('FILE_FORMAT', 'The file is not a JSON object.')
  if (raw.schema !== MAPPING_SCHEMA) return fileReject('SCHEMA', `This is not an Adulis hotspot mapping file (schema must be "${MAPPING_SCHEMA}").`)
  if (raw.version !== MAPPING_VERSION) return fileReject('VERSION', `Unsupported version ${JSON.stringify(raw.version)} (this prototype reads version ${MAPPING_VERSION}).`)
  if (raw.dataset !== world.dataset) return fileReject('DATASET', `The file is for the "${String(raw.dataset)}" dataset; this app runs "${world.dataset}".`)
  if (!Array.isArray(raw.scenes)) return fileReject('FILE_FORMAT', 'The file has no "scenes" list.')

  const accepted: AcceptedScene[] = []
  const seen = new Set<string>()
  let rejectedScenes = 0
  for (const [i, entry] of raw.scenes.entries()) {
    const sceneId = isObj(entry) && typeof entry.scene_id === 'string' ? entry.scene_id : undefined
    const problems: Reject[] = []
    const bad = (code: RejectCode, message: string, tag_id?: string) => problems.push({ scene_id: sceneId ?? `#${i + 1}`, ...(tag_id ? { tag_id } : {}), code, message })
    const current = sceneId ? world.scenes[sceneId] : undefined
    if (!isObj(entry) || !sceneId || !Array.isArray(entry.tags)) bad('SCENE_FORMAT', 'Each Scene needs a scene_id and a tags list.')
    else if (seen.has(sceneId)) bad('SCENE_DUPLICATE', 'This Scene appears more than once in the file.')
    else if (!current) bad('SCENE_UNKNOWN', 'No catalogue Scene has this id.')
    else {
      if (entry.seller_id !== current.seller) bad('SELLER_MISMATCH', `The Scene belongs to ${current.seller}, not ${String(entry.seller_id)}.`)
      const stale = !sameIdentity(current.photo, entry.photo)
      const ids = new Set<string>(), products = new Set<string>()
      let positioned = 0
      const tags: PinTag[] = []
      for (const t of entry.tags as unknown[]) {
        const tagId = isObj(t) && typeof t.tag_id === 'string' ? t.tag_id : undefined
        if (!isObj(t) || !tagId || !TAG_ID.test(tagId) || typeof t.product_id !== 'string') { bad('TAG_FORMAT', 'Each tag needs a tag_id like "T3" and a product_id.', tagId); continue }
        const pid = t.product_id
        if (ids.has(tagId)) bad('TAG_DUPLICATE', 'This tag id is used twice in the Scene.', tagId)
        if (products.has(pid)) bad('PRODUCT_DUPLICATE', `${pid} is tagged twice in the Scene (one tag per Product).`, tagId)
        ids.add(tagId); products.add(pid)
        const owner = world.productSeller(pid)
        if (owner === undefined) bad('PRODUCT_UNKNOWN', `${pid} is not a Product in this dataset.`, tagId)
        else if (owner !== current.seller) bad('PRODUCT_OWNERSHIP', `${pid} belongs to ${owner}, not to this Scene's Seller ${current.seller}.`, tagId)
        if (t.position === 'unpositioned') { tags.push({ id: tagId, product: pid }); continue }
        if (!isObj(t.position) || typeof t.position.x !== 'number' || typeof t.position.y !== 'number') { bad('POSITION_FORMAT', 'position must be {"x", "y"} or "unpositioned".', tagId); continue }
        if (!unit(t.position.x) || !unit(t.position.y)) { bad('COORD_BOUNDS', `x and y must be from 0 to 1 (got ${t.position.x}, ${t.position.y}).`, tagId); continue }
        positioned++
        tags.push({ id: tagId, product: pid, x: Math.round(t.position.x * 10000) / 10000, y: Math.round(t.position.y * 10000) / 10000, rev: current.photo.revision ?? undefined })
      }
      // Positions are only meaningful on the exact photograph they were placed on.
      if (positioned && !current.photo.revision) bad('PHOTO_MISSING', 'The Scene has no photo revision here, so positions cannot be bound to it.')
      else if (positioned && stale) bad('PHOTO_STALE', `The file's photo identity (${describe(entry.photo)}) is not the Scene's current photo (${describe(current.photo)}).`)
      if (!problems.length) {
        const top = tags.reduce((m, t) => Math.max(m, Number(t.id.slice(1))), 0)
        const next = Math.max(top + 1, Number.isInteger(entry.next_tag) ? (entry.next_tag as number) : 0)
        accepted.push({ scene_id: sceneId, tags: { tags, next }, positioned })
      }
    }
    if (sceneId) seen.add(sceneId)
    if (problems.length) { rejectedScenes++; rejects.push(...problems) }
  }
  const touched = new Set([...accepted.map(a => a.scene_id), ...rejects.map(r => r.scene_id)])
  return { accepted, rejects, rejectedScenes, unchangedScenes: Object.keys(world.scenes).filter(id => !touched.has(id)).length }
}

const describe = (p: unknown) => (isObj(p) ? `${String(p.source)} ${String(p.asset_id ?? '-')} rev ${String(p.revision ?? '-')}` : 'missing')

/** Coverage of a mapping (for the register and the tool): Scenes, tags, positioned tags. */
export const mappingCoverage = (file: Pick<MappingFile, 'scenes'>) => ({
  scenes: file.scenes.length,
  tags: file.scenes.reduce((n, s) => n + s.tags.length, 0),
  positioned: file.scenes.reduce((n, s) => n + s.tags.filter(t => t.position !== 'unpositioned').length, 0),
})
