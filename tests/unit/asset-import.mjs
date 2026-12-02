// ASSET-IMPORT-01/02: the pure inventory/validation rules (tools/media/asset-rules.mjs) on SYNTHETIC fixtures (no founder file is needed, so this passes on
// a clean checkout). `node tests/unit/asset-import.mjs`
import { buildManifest, classify, entityIdOf, galleryOf, idsIn, sniffFormat, formatOfExtension } from '../../tools/media/asset-rules.mjs'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 400)}`); ok ? pass++ : fail++ }

const ctx = {
  sellers: new Map([['DS-01', { name: 'Aster & Thread' }], ['DS-02', { name: 'Kora Menswear' }]]),
  products: new Map([['DS-01-P01', { seller_id: 'DS-01', name: 'Olive dress' }], ['DS-01-P02', { seller_id: 'DS-01', name: 'Ivory top' }], ['DS-02-P01', { seller_id: 'DS-02', name: 'Bomber' }]]),
  scenes: new Map([['DS-01-S01', { seller_id: 'DS-01', title: 'Monday capsule' }]]),
  buyers: new Map([['BY-01', { display_name: 'Maya' }], ['BY-04', { display_name: 'Abel' }]]),
  couriers: new Map([['CR-01', { name: 'Daniel' }], ['CR-02', { name: 'Samuel' }]]),
  collections: new Map([['ADCOL-01', { title: 'Hot Takes' }], ['ADCOL-02', { title: 'Shorts' }]]),
  references: [
    { asset_id: 'DS-01-LOGO', entity_id: 'DS-01', seller_id: 'DS-01', role: 'logo' },
    { asset_id: 'DS-01-COVER', entity_id: 'DS-01', seller_id: 'DS-01', role: 'cover' },
    { asset_id: 'DS-01-P01-COVER', entity_id: 'DS-01-P01', seller_id: 'DS-01', role: 'Product cover' },
    { asset_id: 'DS-01-P01-DETAIL', entity_id: 'DS-01-P01', seller_id: 'DS-01', role: 'Product detail' },
    { asset_id: 'DS-01-P02-COVER', entity_id: 'DS-01-P02', seller_id: 'DS-01', role: 'Product cover' },
    { asset_id: 'DS-01-S01-PHOTO', entity_id: 'DS-01-S01', seller_id: 'DS-01', role: 'Scene still' },
  ],
}

// ---------- ids ----------
ck('ids at the start or the end of a name, any case', entityIdOf('DS-01-P01 - Olive.jpg') === 'DS-01-P01' && entityIdOf('Olive dress - ds-01-p01.jpg') === 'DS-01-P01' && entityIdOf('By-04 - Abel.png') === 'BY-04')
ck('a Product id beats its own Seller prefix', entityIdOf('DS-01 - Aster - DS-01-P02.jpg') === 'DS-01-P02')
ck('two unrelated ids conflict', entityIdOf('DS-01-P01 and DS-02-P01.jpg') === 'conflict' && idsIn('DS-01-P01 and DS-02-P01.jpg').length === 2)
ck('no id', entityIdOf('holiday.png') === null)
ck('ADCOL inside a longer slug', entityIdOf('Warm Triptych - adcol-01-hot-takes.png') === 'ADCOL-01')
ck('Gallery-NN gives the gallery order; absent = 1', galleryOf('DS-01-P01 - x - Gallery-02.jpg') === 2 && galleryOf('DS-01-P01 - x.jpg') === 1 && galleryOf('x gallery_3.jpg') === 3)

// ---------- format ----------
ck('magic bytes', sniffFormat([0xff, 0xd8, 0xff, 0xe0]) === 'jpeg' && sniffFormat([0x89, 0x50, 0x4e, 0x47]) === 'png' && sniffFormat([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]) === 'webp' && sniffFormat([1, 2, 3]) === 'unknown')
ck('extension format', formatOfExtension('a.JPG') === 'jpeg' && formatOfExtension('a.jpeg') === 'jpeg' && formatOfExtension('a.png') === 'png' && formatOfExtension('a.tiff') === 'unknown')

// ---------- classify ----------
const C = rel => classify(rel, ctx)
const codes = r => r.issues.map(i => i.code)
let r = C('Sellers/DS-01 - Aster & Thread/Logo/DS-01 - Aster & Thread - Logo.png')
ck('Seller logo', r.entityType === 'seller' && r.entityId === 'DS-01' && r.role === 'logo' && r.issues.length === 0, r)
r = C('Sellers/DS-01 - Aster & Thread/Cover/DS-01 - Aster & Thread - Cover.png')
ck('Seller cover', r.role === 'cover' && r.entityId === 'DS-01', r)
r = C('Sellers/DS-01 - Aster & Thread/Logo/DS-01 - Aster & Thread - Cover.png')
ck('a cover filed as the logo is a role mismatch, not mapped', r.entityId === null && codes(r).includes('role-mismatch'), r)
r = C('Sellers/DS-01 - Aster & Thread/Logo/DS-02 - Kora - Logo.png')
ck('another Seller\'s logo in this folder is an ownership error', r.entityId === null && codes(r).includes('ownership'), r)
r = C('Sellers/DS-01 - Wrong Name/Cover/DS-01 - Cover.png')
ck('a folder name that differs from the source Seller name is reported but still mapped by id', r.entityId === 'DS-01' && codes(r).includes('seller-name-mismatch'), r)
r = C('Sellers/DS-01 - Aster & Thread/Products/DS-01-P01 - Olive - Gallery-02.jpg')
ck('Product detail = gallery 2', r.entityType === 'product' && r.role === 'product-detail' && r.gallery === 2, r)
r = C('Sellers/DS-01 - Aster & Thread/Products/DS-01-P01 - Olive - Gallery-03.jpg')
ck('a third photo is an extra gallery photo', r.role === 'product-gallery' && r.gallery === 3, r)
r = C('Sellers/DS-01 - Aster & Thread/Products/DS-02-P01 - Bomber.jpg')
ck('a Product of another Seller is an ownership error', r.entityId === null && codes(r).includes('ownership'), r)
r = C('Sellers/DS-01 - Aster & Thread/Products/DS-01-P99 - Ghost.jpg')
ck('a Product id missing from the source is unknown (never invented)', r.entityId === null && codes(r).includes('unknown-product'), r)
r = C('Sellers/DS-01 - Aster & Thread/Products/Olive dress.jpg')
ck('a Product file without an id is missing-id', r.entityId === null && codes(r).includes('missing-id'), r)
r = C('Sellers/DS-01 - Aster & Thread/Scenes/DS-01-S01 - Monday capsule.png')
ck('Scene', r.entityType === 'scene' && r.role === 'scene', r)
r = C('Sellers/DS-01 - Aster & Thread/Videos/x.png')
ck('an unknown Seller subfolder', codes(r).includes('unrecognised-location'), r)
r = C('Sellers/Aster/Logo/logo.png')
ck('a Seller folder without DS-##', codes(r).includes('missing-id'), r)
r = C('Buyers/By-04 - Abel.png')
ck('Buyer portrait, lower-case id', r.entityType === 'buyer' && r.entityId === 'BY-04' && r.role === 'portrait', r)
r = C('Buyers/BY-09 - Nobody.png')
ck('an unknown Buyer', codes(r).includes('unknown-buyer'), r)
r = C('Couriers/CR-01 - Daniel.png')
ck('Courier by id, name agrees', r.entityType === 'courier' && r.entityId === 'CR-01', r)
r = C('Couriers/Samuel.png')
ck('Courier resolved by its unique name', r.entityId === 'CR-02', r)
r = C('Couriers/CR-01 - Samuel.png')
ck('Courier id and name disagree: conflict, not mapped', r.entityId === null && codes(r).includes('conflicting-ids'), r)
r = C('Couriers/Someone.png')
ck('Courier with neither id nor known name', r.entityId === null && codes(r).includes('missing-id'), r)
r = C('Discovery/adcol-02-shorts-edit.png')
ck('ADCOL cover', r.entityType === 'collection' && r.entityId === 'ADCOL-02' && r.role === 'collection-cover', r)
r = C('Discovery/adcol-21-new.png')
ck('an ADCOL id that is not one of the collections', codes(r).includes('unknown-collection'), r)
r = C('Elsewhere/x.png')
ck('an unknown top-level folder', codes(r).includes('unrecognised-location'), r)

// ---------- manifest ----------
const ok = (w = 1200, h = 1500) => ({ ok: true, format: 'png', width: w, height: h, alpha: false })
const f = (rel, sha, decoded = ok(), sniffed = rel.endsWith('.jpg') ? 'jpeg' : 'png') => ({ rel, size: 10, sha256: sha.padEnd(64, '0'), sniffed, decoded })
const paths = (id, type, rev) => ({ full: `/x/${type}/${id}-${rev}-full.webp`, thumb: `/x/${type}/${id}-${rev}-thumb.webp` })
const files = [
  f('Sellers/DS-01 - Aster & Thread/Logo/DS-01 - Aster & Thread - Logo.png', 'a1'),
  f('Sellers/DS-01 - Aster & Thread/Products/DS-01-P01 - Olive.jpg', 'b1'),
  f('Sellers/DS-01 - Aster & Thread/Products/DS-01-P01 - Olive - Gallery-02.jpg', 'b2'),
  f('Sellers/DS-01 - Aster & Thread/Products/DS-01-P01 - Olive - Gallery-03.jpg', 'b3'),
  f('Sellers/DS-01 - Aster & Thread/Products/DS-01-P02 - Ivory.jpg', 'c1', { ok: false, error: 'truncated' }),
  f('Sellers/DS-01 - Aster & Thread/Scenes/DS-01-S01 - Monday.png', 'd1', ok(1122, 1402), 'jpeg'),
  f('Buyers/BY-01 - Maya.png', 'e1'),
  f('Buyers/copy/BY-01 - Maya.png', 'e9'),
  f('Buyers/BY-01 - Maya2.png', 'e1'),
  f('Couriers/CR-01 - Daniel.png', 'f1', ok(300, 300)),
  f('Discovery/Warm Triptych - adcol-01-hot-takes.png', 'g1'),
  f('Discovery/adcol-01-hot-takes.png', 'g2'),
  f('Discovery/Alt one - adcol-02.png', 'h1'),
  f('Discovery/Alt two - adcol-02.png', 'h2'),
]
const m = buildManifest(files, ctx, paths)
const E = id => m.entries.find(e => e.assetId === id)
const F = rel => m.files.find(x => x.rel === rel)
ck('a matched reference is available with its runtime paths, original dimensions, SHA-256 and revision', E('DS-01-LOGO')?.availability === 'available' && E('DS-01-LOGO').path === `/x/seller/DS-01-LOGO-${'a1'.padEnd(16, '0')}-full.webp` && E('DS-01-LOGO').width === 1200 && E('DS-01-LOGO').sha256.length === 64 && E('DS-01-LOGO').revision === 'a1'.padEnd(16, '0'), E('DS-01-LOGO'))
ck('Product gallery: cover (1), detail (2), extra (3) in order', ['DS-01-P01-COVER', 'DS-01-P01-DETAIL', 'DS-01-P01-GALLERY-03'].every((id, i) => E(id)?.galleryOrder === i + 1) && E('DS-01-P01-GALLERY-03').referenceId === null && E('DS-01-P01-COVER').referenceId === 'DS-01-P01-COVER')
ck('an unreadable file is invalid and its reference is marked invalid, not missing', F('Sellers/DS-01 - Aster & Thread/Products/DS-01-P02 - Ivory.jpg').status === 'invalid' && E('DS-01-P02-COVER')?.availability === 'invalid' && E('DS-01-P02-COVER').path === null)
ck('a reference with no file is missing', E('DS-01-COVER')?.availability === 'missing' && E('DS-01-COVER').path === null)
ck('a format mismatch is reported (bytes vs extension)', F('Sellers/DS-01 - Aster & Thread/Scenes/DS-01-S01 - Monday.png').issues.some(i => i.code === 'format-mismatch'))
ck('a Scene photo records its revision for hotspot binding', E('DS-01-S01-PHOTO')?.revision === 'd1'.padEnd(16, '0'))
ck('byte-identical copies: reported, the second adds nothing', F('Buyers/BY-01 - Maya2.png').status === 'duplicate' && F('Buyers/copy/BY-01 - Maya.png').status === 'unresolved' && F('Buyers/BY-01 - Maya.png').issues.some(i => i.code === 'duplicate-content') && F('Buyers/BY-01 - Maya.png').issues.some(i => i.code === 'duplicate-filename'))
ck('registry extensions: Buyer portrait available, the other Buyer\'s missing', E('BY-01-PORTRAIT')?.availability === 'available' && E('BY-04-PORTRAIT')?.availability === 'missing' && E('CR-02-PORTRAIT')?.availability === 'missing')
ck('a small picture is flagged low-resolution but still usable', F('Couriers/CR-01 - Daniel.png').issues.some(i => i.code === 'low-resolution') && E('CR-01-PORTRAIT')?.availability === 'available')
ck('two files for one slot: the one whose name starts with the id is bound, both reported ambiguous', E('ADCOL-01-COVER')?.originalFilename === 'Discovery/adcol-01-hot-takes.png' && ['Discovery/Warm Triptych - adcol-01-hot-takes.png', 'Discovery/adcol-01-hot-takes.png'].every(x => F(x).issues.some(i => i.code === 'ambiguous-slot')))
ck('two files for one slot with no naming winner: nothing bound, slot ambiguous', E('ADCOL-02-COVER')?.availability === 'ambiguous' && E('ADCOL-02-COVER').path === null)
ck('alt text comes from the record', E('DS-01-P01-DETAIL').alt === 'Olive dress, photo 2' && E('DS-01-S01-PHOTO').alt === 'Aster & Thread Scene: Monday capsule' && E('DS-01-LOGO').alt === 'Aster & Thread logo' && E('ADCOL-01-COVER').alt === '')
ck('counts', m.counts.references === 6 && m.counts.referencesMatched === 4 && m.counts.referencesMissing === 2 && m.counts.ambiguousFiles === 4, m.counts)
const shuffled = buildManifest([...files].reverse(), ctx, paths)
ck('deterministic: input order does not change the manifest', JSON.stringify(shuffled.entries) === JSON.stringify(m.entries))
ck('every slot appears once', new Set(m.entries.map(e => e.assetId)).size === m.entries.length)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
