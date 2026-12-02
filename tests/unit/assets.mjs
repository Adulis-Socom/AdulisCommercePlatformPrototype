// The shared asset manifest (src/marketplace/assets.ts over the generated src/marketplace/asset-manifest.json). INTENTIONALLY UPDATED by ASSET-IMPORT-01/02:
// DEMO-002 asserted 391 references all "pending founder supply"; the founder has now supplied the photographs, so this checks the committed manifest's
// structure and reconciliation instead. Needs no image file (the files are private). `node tests/unit/assets.mjs`
import { readFileSync } from 'node:fs'
import { ASSETS, ASSET_MANIFEST, assetCounts, assetFor, assetsOf, mediaOf, photoSize, placeholderFor, productPhotoUrls, scenePhotoRevision, scenePhotoUrl, collectionCoverUrl, portraitUrl, sellerLogoUrl } from '../../src/marketplace/assets.ts'
import { CATALOGUE, OPERATIONS } from '../../src/marketplace/import.ts'
import { MARKETPLACE } from '../../src/marketplace/adapt.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 300)}`); ok ? pass++ : fail++ }
const manifest = JSON.parse(readFileSync(new URL('../../src/marketplace/asset-manifest.json', import.meta.url), 'utf8'))
const c = assetCounts()
const available = ASSETS.filter(a => a.availability === 'available')

ck('asset ids are unique', new Set(ASSETS.map(a => a.assetId)).size === ASSETS.length && Object.keys(ASSET_MANIFEST).length === ASSETS.length)
ck('every one of the 391 catalogue references has exactly one slot', CATALOGUE.assets.length === 391 && CATALOGUE.assets.every(r => ASSETS.filter(a => a.referenceId === r.asset_id).length === 1) && c.references === 391, c)
ck('registry extensions: 11 Buyer and 5 Courier portraits, 20 ADCOL covers (one slot each)',
  OPERATIONS.buyers.every(b => assetFor(`${b.buyer_id}-PORTRAIT`)) && OPERATIONS.couriers.every(k => assetFor(`${k.courier_id}-PORTRAIT`)) && OPERATIONS.buyers.length === 11 && OPERATIONS.couriers.length === 5
  && ASSETS.filter(a => a.role === 'collection-cover').length === 20)
ck('availability is one of available / missing / invalid / ambiguous', ASSETS.every(a => ['available', 'missing', 'invalid', 'ambiguous'].includes(a.availability)), c.availability)
ck('available entries carry a runtime path and thumb under /demo-assets/marketplace/, dimensions, SHA-256 and revision = its prefix',
  available.every(a => /^\/demo-assets\/marketplace\/[a-z]+\/[A-Z0-9-]+-[0-9a-f]{16}-full\.webp$/.test(a.path) && a.thumb === a.path.replace(/-full\.webp$/, '-thumb.webp')
    && a.width > 0 && a.height > 0 && /^[0-9a-f]{64}$/.test(a.sha256) && a.revision === a.sha256.slice(0, 16) && a.rights === 'founder-private' && a.originalFilename))
ck('entries that are not available have no path, so nothing points at a file that does not exist', ASSETS.filter(a => a.availability !== 'available').every(a => a.path === null && a.thumb === null && a.sha256 === null))
ck('Seller ownership: every Product/Scene asset belongs to its record\'s Seller', ASSETS.filter(a => a.entityType === 'product' || a.entityType === 'scene').every(a => a.sellerId === (a.entityType === 'product' ? CATALOGUE.products.find(p => p.product_id === a.entityId) : CATALOGUE.scenes.find(s => s.scene_id === a.entityId))?.seller_id))
ck('the manifest counts equal a recount', manifest.counts.available === available.length && manifest.counts.references === 391 && manifest.counts.referencesMatched + manifest.counts.referencesMissing === 391, manifest.counts)
ck('lookup by id and by entity', assetFor('DS-01-LOGO')?.role === 'logo' && assetsOf('DS-01').some(a => a.role === 'cover'))
const p01 = productPhotoUrls('DS-01-P01')
ck('a Product\'s photos come cover first, in gallery order', p01.length === mediaOf('DS-01-P01').length && (p01.length === 0 || p01[0] === assetFor('DS-01-P01-COVER').path))
ck('thumb size for tiles', productPhotoUrls('DS-01-P01', 'thumb').every(u => u.endsWith('-thumb.webp')))
ck('Scene photo and revision come from the same entry', available.filter(a => a.role === 'scene').every(a => scenePhotoUrl(a.entityId) === a.path && scenePhotoRevision(a.entityId) === a.revision))
ck('every marketplace Scene stays unpositioned (no coordinates invented for a photograph)', Object.values(MARKETPLACE.posts).every(p => p.positioned === false && p.hotspots === 0))
ck('seams for ASSET-IMPORT-03 resolve to the manifest', available.filter(a => a.role === 'collection-cover').every(a => collectionCoverUrl(a.entityId) === a.path)
  && available.filter(a => a.role === 'portrait').every(a => portraitUrl(a.entityId) === a.thumb) && available.filter(a => a.role === 'logo').every(a => sellerLogoUrl(a.sellerId) === a.thumb))
ck('photoSize gives the original dimensions behind a URL', available.every(a => photoSize(a.path)?.width === a.width && photoSize(a.thumb)?.height === a.height) && photoSize(undefined) === undefined)
ck('the placeholder is labelled; an unknown id still gets one', placeholderFor('DS-01-LOGO').label === 'Photo pending' && placeholderFor('nope').role === null && placeholderFor('nope').availability === 'unknown')
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
