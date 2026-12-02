// ASSET-IMPORT-01/02: the pure rules that turn the founder's photograph files into the runtime asset manifest. No file system, no clock, no
// randomness: the same inputs always give the same manifest. `import-assets.mjs` does the I/O (scan, hash, decode, derivatives) and calls these.
// Unit-tested with synthetic fixtures by tests/unit/asset-import.mjs (no founder file needed).
//
// Identity comes ONLY from canonical ids written in the path (DS-##, DS-##-P##, DS-##-S##, BY-##, CR-##, ADCOL-##, any case, at the start or the end of
// a name) checked against the source records, and from Courier names that match exactly one Courier record. Nothing is inferred from picture content
// and no id is ever invented: a file that cannot be resolved, or that resolves to two places, is reported, never mapped.

export const ROOT_GROUPS = { sellers: 'Sellers', buyers: 'Buyers', couriers: 'Couriers', discovery: 'Discovery' }
export const SELLER_ROLE_FOLDERS = { logo: 'logo', cover: 'cover', products: 'product', scenes: 'scene' }
/** The role the source catalogue gives each reference (Adulis_Demo_Data_Fixtures.json `assets[].role`). */
export const REFERENCE_ROLE = { logo: 'logo', cover: 'cover', 'product-cover': 'Product cover', 'product-detail': 'Product detail', scene: 'Scene still' }
/** Rights status of every supplied file (the manifest's `rightsLegend` spells it out). */
export const RIGHTS = 'founder-private'
export const RIGHTS_LEGEND = { 'founder-private': 'founder-supplied; private, not for redistribution or Git publication until the founder authorises it' }
export const MIN_LONG_EDGE = 480
const ID_RE = /\b(DS-\d{2}-[PS]\d{2}|DS-\d{2}|BY-\d{2}|CR-\d{2}|ADCOL-\d{2})\b/gi
const ENTITY_ORDER = ['seller', 'product', 'scene', 'buyer', 'courier', 'collection']

const pad2 = n => String(n).padStart(2, '0')
const baseName = rel => rel.split('/').pop()
const stem = name => name.replace(/\.[^.]+$/, '')

/** Canonical ids written in a name, upper-cased, in order of appearance, without duplicates. */
export function idsIn(name) {
  return [...new Set([...stem(name).matchAll(ID_RE)].map(m => m[1].toUpperCase()))]
}
/** The most specific id of a name (a Product/Scene id beats its Seller prefix); null when none; 'conflict' when two unrelated ids appear. */
export function entityIdOf(name) {
  const ids = idsIn(name)
  if (ids.length === 0) return null
  const specific = ids.filter(id => !ids.some(other => other !== id && other.startsWith(`${id}-`)))
  return specific.length === 1 ? specific[0] : 'conflict'
}
/** "Gallery-02" (any case, space, dash or underscore) in a Product file name; 1 when absent (the first photo). */
export function galleryOf(name) {
  const m = /gallery[\s_-]*(\d+)/i.exec(stem(name))
  return m ? Number(m[1]) : 1
}
/** The detected container format from the first bytes ('jpeg' | 'png' | 'webp' | 'gif' | 'unknown'). */
export function sniffFormat(head) {
  const b = [...head.slice(0, 12)]
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg'
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png'
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'webp'
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'gif'
  return 'unknown'
}
const EXT_FORMAT = { jpg: 'jpeg', jpeg: 'jpeg', png: 'png', webp: 'webp', gif: 'gif' }
export const formatOfExtension = name => EXT_FORMAT[(/\.([^.]+)$/.exec(name)?.[1] ?? '').toLowerCase()] ?? 'unknown'

/**
 * Where a file belongs, from its path alone and the source records. `rel` uses forward slashes, relative to the input root.
 * Returns { entityType, entityId, sellerId, role, gallery, issues } (entityId null when it cannot be resolved).
 */
export function classify(rel, ctx) {
  const parts = rel.split('/')
  const name = parts[parts.length - 1]
  const group = parts[0].toLowerCase()
  const issues = []
  const out = (entityType, entityId, sellerId, role, gallery = 1) => ({ entityType, entityId, sellerId, role, gallery, issues })
  const fail = (code, detail) => { issues.push({ code, detail }); return out(null, null, null, null) }
  const id = entityIdOf(name)
  if (id === 'conflict') return fail('conflicting-ids', idsIn(name).join(' + '))

  if (group === 'sellers') {
    if (parts.length !== 4) return fail('unrecognised-location', 'expected Sellers/<DS-## - Name>/<Cover|Logo|Products|Scenes>/<file>')
    const folderSeller = entityIdOf(parts[1])
    if (!folderSeller || folderSeller === 'conflict' || !/^DS-\d{2}$/.test(folderSeller)) return fail('missing-id', `Seller folder "${parts[1]}" has no DS-## id`)
    const seller = ctx.sellers.get(folderSeller)
    if (!seller) return fail('unknown-seller', folderSeller)
    const folderName = parts[1].replace(/^\s*DS-\d{2}\s*-\s*/i, '').trim()
    if (folderName && folderName.toLowerCase() !== String(seller.name).toLowerCase()) issues.push({ code: 'seller-name-mismatch', detail: `folder "${folderName}", source "${seller.name}"` })
    const kind = SELLER_ROLE_FOLDERS[parts[2].toLowerCase()]
    if (!kind) return fail('unrecognised-location', `Seller subfolder "${parts[2]}"`)
    if (kind === 'logo' || kind === 'cover') {
      if (id && id !== folderSeller) return fail('ownership', `${id} file in ${folderSeller}'s ${parts[2]} folder`)
      const said = /\blogo\b/i.test(name) ? 'logo' : /\bcover\b/i.test(name) ? 'cover' : null
      if (said && said !== kind) return fail('role-mismatch', `named ${said}, in the ${parts[2]} folder`)
      return out('seller', folderSeller, folderSeller, kind)
    }
    const want = kind === 'product' ? /^DS-\d{2}-P\d{2}$/ : /^DS-\d{2}-S\d{2}$/
    if (!id || !want.test(id)) return fail('missing-id', `no ${kind === 'product' ? 'DS-##-P##' : 'DS-##-S##'} id in "${name}"`)
    const record = (kind === 'product' ? ctx.products : ctx.scenes).get(id)
    if (!record) return fail(kind === 'product' ? 'unknown-product' : 'unknown-scene', id)
    if (record.seller_id !== folderSeller) return fail('ownership', `${id} belongs to ${record.seller_id}, filed under ${folderSeller}`)
    if (kind === 'scene') return out('scene', id, folderSeller, 'scene')
    const gallery = galleryOf(name)
    return out('product', id, folderSeller, gallery === 1 ? 'product-cover' : gallery === 2 ? 'product-detail' : 'product-gallery', gallery)
  }
  if (parts.length !== 2) return fail('unrecognised-location', rel)
  if (group === 'buyers') {
    if (!id || !/^BY-\d{2}$/.test(id)) return fail('missing-id', `no BY-## id in "${name}"`)
    if (!ctx.buyers.has(id)) return fail('unknown-buyer', id)
    return out('buyer', id, null, 'portrait')
  }
  if (group === 'couriers') {
    // A Courier is named by its canonical id when the name carries one (checked against the name), else by a name that matches exactly one Courier.
    const words = stem(name).toLowerCase().split(/[^a-z]+/).filter(Boolean)
    const byName = [...ctx.couriers.entries()].filter(([, c]) => words.includes(String(c.name).toLowerCase())).map(([cid]) => cid)
    if (id) {
      if (!/^CR-\d{2}$/.test(id)) return fail('missing-id', `no CR-## id in "${name}"`)
      if (!ctx.couriers.has(id)) return fail('unknown-courier', id)
      if (byName.length && !byName.includes(id)) return fail('conflicting-ids', `${id} but the name matches ${byName.join(', ')}`)
      return out('courier', id, null, 'portrait')
    }
    if (byName.length === 1) return out('courier', byName[0], null, 'portrait')
    return fail(byName.length ? 'ambiguous-name' : 'missing-id', byName.length ? byName.join(', ') : `no Courier id or name in "${name}"`)
  }
  if (group === 'discovery') {
    if (!id || !/^ADCOL-\d{2}$/.test(id)) return fail('missing-id', `no ADCOL-## id in "${name}"`)
    if (!ctx.collections.has(id)) return fail('unknown-collection', id)
    return out('collection', id, null, 'collection-cover')
  }
  return fail('unrecognised-location', rel)
}

/** The asset id of a slot: the source catalogue's own id where it has one (DS-01-LOGO, DS-01-P01-COVER, DS-01-S01-PHOTO), the same pattern otherwise. */
export function assetIdOf(c) {
  switch (c.role) {
    case 'logo': return `${c.entityId}-LOGO`
    case 'cover': case 'collection-cover': return `${c.entityId}-COVER`
    case 'product-cover': return `${c.entityId}-COVER`
    case 'product-detail': return `${c.entityId}-DETAIL`
    case 'product-gallery': return `${c.entityId}-GALLERY-${pad2(c.gallery)}`
    case 'scene': return `${c.entityId}-PHOTO`
    case 'portrait': return `${c.entityId}-PORTRAIT`
    default: return null
  }
}
const ROLE_OF_REFERENCE = Object.fromEntries(Object.entries(REFERENCE_ROLE).map(([k, v]) => [v, k]))

/** Alt text from the record's own name (never from the picture). Collection covers are decorative next to their title: empty alt. */
export function altFor(entityType, entityId, role, gallery, ctx) {
  if (entityType === 'seller') return `${ctx.sellers.get(entityId)?.name ?? entityId} ${role === 'logo' ? 'logo' : 'cover photo'}`
  if (entityType === 'product') { const n = ctx.products.get(entityId)?.name ?? entityId; return gallery === 1 ? n : `${n}, photo ${gallery}` }
  if (entityType === 'scene') { const s = ctx.scenes.get(entityId); return s ? `${ctx.sellers.get(s.seller_id)?.name ?? s.seller_id} Scene: ${s.title}` : entityId }
  if (entityType === 'buyer') return `${ctx.buyers.get(entityId)?.display_name ?? entityId}, profile photo`
  if (entityType === 'courier') return `${ctx.couriers.get(entityId)?.name ?? entityId}, Courier profile photo`
  return ''
}
const entityTypeOfRef = id => (/^DS-\d{2}-P\d{2}$/.test(id) ? 'product' : /^DS-\d{2}-S\d{2}$/.test(id) ? 'scene' : /^DS-\d{2}$/.test(id) ? 'seller' : /^BY-/.test(id) ? 'buyer' : /^CR-/.test(id) ? 'courier' : 'collection')
const galleryOfRole = role => (role === 'product-detail' ? 2 : 1)

/**
 * Builds the manifest. `files`: [{ rel, size, sha256, sniffed, decoded: { ok, format, width, height, alpha, error? } }] sorted or not (sorted here).
 * `ctx`: Maps sellers/products/scenes/buyers/couriers/collections (id -> source row) and `references` (the catalogue's `assets` rows).
 * `paths(assetId, entityType, revision)` -> { full, thumb } runtime paths. Returns { entries, files: per-file results, counts }.
 */
export function buildManifest(filesIn, ctx, paths) {
  const files = [...filesIn].sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0))
  const results = files.map(f => {
    const c = classify(f.rel, ctx)
    const issues = [...c.issues]
    const extFormat = formatOfExtension(f.rel)
    if (f.sniffed !== extFormat) issues.push({ code: 'format-mismatch', detail: `extension says ${extFormat}, bytes say ${f.sniffed}` })
    if (!f.decoded?.ok) issues.push({ code: 'unreadable', detail: f.decoded?.error ?? 'could not be decoded' })
    else if (Math.max(f.decoded.width, f.decoded.height) < MIN_LONG_EDGE) issues.push({ code: 'low-resolution', detail: `${f.decoded.width}x${f.decoded.height}` })
    return { ...f, c, issues, assetId: c.entityId ? assetIdOf(c) : null, status: 'pending' }
  })
  // Duplicate names (case-insensitive) anywhere in the tree, and byte-identical files.
  const byName = new Map(), byHash = new Map()
  for (const r of results) {
    const n = baseName(r.rel).toLowerCase()
    byName.set(n, [...(byName.get(n) ?? []), r])
    byHash.set(r.sha256, [...(byHash.get(r.sha256) ?? []), r])
  }
  for (const list of byName.values()) if (list.length > 1) for (const r of list) r.issues.push({ code: 'duplicate-filename', detail: list.filter(o => o !== r).map(o => o.rel).join('; ') })
  for (const list of byHash.values()) if (list.length > 1) for (const r of list) r.issues.push({ code: 'duplicate-content', detail: list.filter(o => o !== r).map(o => o.rel).join('; ') })

  // Slots: one file per asset id. A valid file is usable when it resolved and decoded; a byte-identical copy of an earlier file adds nothing.
  const usable = r => r.assetId && r.decoded?.ok && !r.issues.some(i => ['unreadable', 'conflicting-ids', 'ownership', 'role-mismatch'].includes(i.code))
  const slots = new Map()
  for (const r of results) {
    if (!r.assetId) { r.status = 'unresolved'; continue }
    if (!usable(r)) { r.status = 'invalid'; continue }
    const first = byHash.get(r.sha256)[0]
    if (first !== r && first.assetId === r.assetId) { r.status = 'duplicate'; continue }
    slots.set(r.assetId, [...(slots.get(r.assetId) ?? []), r])
  }
  // Two different files for one slot: bind the one whose name STARTS with the canonical id (the founder's naming pattern) when exactly one does;
  // otherwise bind none. Either way every candidate is reported as ambiguous.
  const bound = new Map()
  for (const [assetId, list] of slots) {
    if (list.length === 1) { bound.set(assetId, list[0]); list[0].status = 'bound'; continue }
    const leading = list.filter(r => idsIn(baseName(r.rel))[0] === r.c.entityId && baseName(r.rel).toUpperCase().startsWith(r.c.entityId))
    for (const r of list) { r.status = 'ambiguous'; r.issues.push({ code: 'ambiguous-slot', detail: `${list.length} different files for ${assetId}` }) }
    if (leading.length === 1) { bound.set(assetId, leading[0]); leading[0].status = 'bound'; leading[0].issues.push({ code: 'bound-by-naming-rule', detail: 'the only candidate whose name starts with the id' }) }
  }

  const refs = new Map(ctx.references.map(r => [r.asset_id, r]))
  const entries = []
  for (const [assetId, r] of bound) {
    const ref = refs.get(assetId)
    if (ref && ROLE_OF_REFERENCE[ref.role] !== r.c.role) r.issues.push({ code: 'reference-role-mismatch', detail: `reference role ${ref.role}` })
    const revision = r.sha256.slice(0, 16)
    const p = paths(assetId, r.c.entityType, revision, r.decoded.alpha)
    entries.push({
      assetId, entityType: r.c.entityType, entityId: r.c.entityId, sellerId: r.c.sellerId, role: r.c.role, referenceId: ref ? assetId : null,
      originalFilename: r.rel, path: p.full, thumb: p.thumb, galleryOrder: r.c.gallery, width: r.decoded.width, height: r.decoded.height,
      alpha: !!r.decoded.alpha, sha256: r.sha256, revision, alt: altFor(r.c.entityType, r.c.entityId, r.c.role, r.c.gallery, ctx), rights: RIGHTS,
      availability: 'available',
    })
  }
  // Missing: every catalogue reference with no bound file, and every registry extension (Buyer and Courier portraits, ADCOL covers) with none.
  const missing = (assetId, entityType, entityId, sellerId, role, referenceId) => entries.push({
    assetId, entityType, entityId, sellerId, role, referenceId, originalFilename: null, path: null, thumb: null, galleryOrder: galleryOfRole(role),
    width: null, height: null, alpha: false, sha256: null, revision: null, alt: altFor(entityType, entityId, role, galleryOfRole(role), ctx), rights: null,
    availability: slots.has(assetId) ? 'ambiguous' : results.some(r => r.assetId === assetId && r.status === 'invalid') ? 'invalid' : 'missing',
  })
  for (const ref of ctx.references) {
    if (bound.has(ref.asset_id)) continue
    missing(ref.asset_id, entityTypeOfRef(ref.entity_id), ref.entity_id, ref.seller_id || null, ROLE_OF_REFERENCE[ref.role] ?? ref.role, ref.asset_id)
  }
  for (const [map, type] of [[ctx.buyers, 'buyer'], [ctx.couriers, 'courier'], [ctx.collections, 'collection']]) {
    for (const id of map.keys()) {
      const role = type === 'collection' ? 'collection-cover' : 'portrait'
      const assetId = assetIdOf({ entityId: id, role })
      if (!bound.has(assetId)) missing(assetId, type, id, null, role, null)
    }
  }
  entries.sort((a, b) => ENTITY_ORDER.indexOf(a.entityType) - ENTITY_ORDER.indexOf(b.entityType) || (a.entityId < b.entityId ? -1 : a.entityId > b.entityId ? 1 : 0)
    || a.galleryOrder - b.galleryOrder || (a.assetId < b.assetId ? -1 : a.assetId > b.assetId ? 1 : 0))
  return { entries, files: results, counts: countsOf(entries, results, ctx.references) }
}

/** The reconciliation the register reports. */
export function countsOf(entries, results, references) {
  const refIds = new Set(references.map(r => r.asset_id))
  const avail = entries.filter(e => e.availability === 'available')
  const tally = (list, key) => list.reduce((o, x) => ((o[key(x)] = (o[key(x)] ?? 0) + 1), o), {})
  return {
    files: results.length,
    filesByStatus: tally(results, r => r.status),
    filesWithIssues: results.filter(r => r.issues.some(i => i.code !== 'bound-by-naming-rule')).length,
    references: references.length,
    referencesMatched: avail.filter(e => refIds.has(e.assetId)).length,
    referencesMissing: entries.filter(e => e.referenceId && e.availability !== 'available').length,
    availableUnreferenced: avail.filter(e => !refIds.has(e.assetId)).length,
    ambiguousFiles: results.filter(r => r.issues.some(i => i.code === 'ambiguous-slot')).length,
    available: avail.length,
    availableByRole: tally(avail, e => e.role),
    notAvailable: tally(entries.filter(e => e.availability !== 'available'), e => `${e.role}:${e.availability}`),
  }
}
