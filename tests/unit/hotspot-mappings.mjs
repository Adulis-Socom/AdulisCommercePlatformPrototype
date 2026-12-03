// STAB-004 (IR-090 / BLK-003): the Adulis_Scene_Hotspot_Mappings.json export and validator (no browser). `node tests/unit/hotspot-mappings.mjs`
import { readFileSync } from 'node:fs'
import { exportMappings, validateMappings, mappingCoverage, MAPPING_SCHEMA } from '../../src/scene-hotspot-mappings.ts'
import { tagsFromProducts, placePin, pinStatus } from '../../src/scene-tags.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 400)}`); ok ? pass++ : fail++ }
const codes = r => r.rejects.map(x => x.code)

// ---------- synthetic world: two Sellers, three Scenes ----------
const photo = rev => ({ source: 'catalogue', asset_id: `IMG-${rev}`, sha256: `${rev}`.padEnd(64, '0'), revision: rev })
const world = {
  dataset: 'marketplace',
  scenes: { S1: { seller: 'A', photo: photo('aaaa') }, S2: { seller: 'A', photo: photo('bbbb') }, S3: { seller: 'B', photo: { source: 'none', asset_id: null, sha256: null, revision: null } } },
  productSeller: id => ({ PA1: 'A', PA2: 'A', PA3: 'A', PB1: 'B' })[id],
}
let s1 = tagsFromProducts(['PA1', 'PA2'])
s1 = placePin(s1, 'T1', 0.25, 0.75, 'aaaa')
const tags = { S1: s1, S2: tagsFromProducts(['PA3']), S3: tagsFromProducts(['PB1']) }
const file = exportMappings(world, id => tags[id], '2026-11-27T10:00:00+03:00')
ck('export carries schema, version, dataset and every Scene', file.schema === MAPPING_SCHEMA && file.version === 1 && file.dataset === 'marketplace' && file.scenes.length === 3)
ck('a positioned tag exports its normalized x/y; an unpositioned one says so explicitly', JSON.stringify(file.scenes[0].tags) === JSON.stringify([{ tag_id: 'T1', product_id: 'PA1', position: { x: 0.25, y: 0.75 } }, { tag_id: 'T2', product_id: 'PA2', position: 'unpositioned' }]), file.scenes[0].tags)
ck('export binds each Scene to its exact photo identity (asset id + SHA-256 + revision)', JSON.stringify(file.scenes[0].photo) === JSON.stringify(photo('aaaa')))
ck('coverage: 3 Scenes, 4 tags, 1 positioned', JSON.stringify(mappingCoverage(file)) === '{"scenes":3,"tags":4,"positioned":1}')

const ok = validateMappings(JSON.parse(JSON.stringify(file)), world)
ck('a round trip validates with no rejects: 3 Scenes accepted', ok.accepted.length === 3 && ok.rejects.length === 0, ok)
const back = ok.accepted.find(a => a.scene_id === 'S1').tags
ck('...the positioned pin comes back bound to the current revision (positioned, same x/y, same id)', pinStatus(back.tags[0], 'aaaa') === 'positioned' && back.tags[0].x === 0.25 && back.tags[0].y === 0.75 && back.tags[0].id === 'T1')
ck('...the unpositioned tag stays unpositioned (nothing invented)', pinStatus(back.tags[1], 'aaaa') === 'unpositioned' && back.tags[1].x === undefined)
ck('...the id counter never goes below the highest id', back.next >= 3)

// A needs-review pin (placed on another photo) is exported unpositioned and flagged.
const review = exportMappings(world, id => (id === 'S1' ? placePin(tagsFromProducts(['PA1']), 'T1', 0.5, 0.5, 'old0') : tags[id]), 'x')
ck('a needs-review pin is exported unpositioned with needs_review (not valid on this photo)', review.scenes[0].tags[0].position === 'unpositioned' && review.scenes[0].tags[0].needs_review === true)

// ---------- rejects, reported before anything is applied ----------
const mutate = f => { const c = JSON.parse(JSON.stringify(file)); f(c); return validateMappings(c, world) }
ck('not JSON object / wrong schema / version / dataset are file-level rejects with nothing accepted',
  codes(validateMappings(null, world)).join() === 'FILE_FORMAT' && codes(mutate(c => { c.schema = 'x' })).join() === 'SCHEMA' && codes(mutate(c => { c.version = 2 })).join() === 'VERSION' && codes(mutate(c => { c.dataset = 'legacy' })).join() === 'DATASET' && mutate(c => { c.dataset = 'legacy' }).accepted.length === 0)
let r = mutate(c => { c.scenes[0].tags[1].tag_id = 'T1' })
ck('duplicate tag id rejects the whole Scene (the other Scenes still apply)', codes(r).includes('TAG_DUPLICATE') && !r.accepted.some(a => a.scene_id === 'S1') && r.accepted.length === 2 && r.rejectedScenes === 1, r)
r = mutate(c => { c.scenes[0].tags[1].product_id = 'PA1' })
ck('the same Product tagged twice is rejected', codes(r).includes('PRODUCT_DUPLICATE'))
r = mutate(c => { c.scenes.push(JSON.parse(JSON.stringify(c.scenes[1]))) })
ck('a Scene listed twice is rejected', codes(r).includes('SCENE_DUPLICATE'))
r = mutate(c => { c.scenes[0].tags[0].product_id = 'PB1' })
ck('ownership: a Product of another Seller is rejected', codes(r).includes('PRODUCT_OWNERSHIP'), r.rejects)
r = mutate(c => { c.scenes[0].tags[0].product_id = 'NOPE' })
ck('an unknown Product is rejected', codes(r).includes('PRODUCT_UNKNOWN'))
r = mutate(c => { c.scenes[0].seller_id = 'B' })
ck('a Scene claimed for another Seller is rejected', codes(r).includes('SELLER_MISMATCH'))
r = mutate(c => { c.scenes[0].scene_id = 'S9' })
ck('an unknown Scene is rejected', codes(r).includes('SCENE_UNKNOWN'))
for (const [x, y] of [[1.01, 0.5], [-0.01, 0.5], [0.5, 2], [0.5, NaN], [0.5, null]]) {
  r = mutate(c => { c.scenes[0].tags[0].position = { x, y } })
  ck(`bounds: (${x}, ${y}) is rejected`, codes(r).some(c => c === 'COORD_BOUNDS' || c === 'POSITION_FORMAT'), r.rejects)
}
r = mutate(c => { c.scenes[0].tags[0].position = { x: 0, y: 1 } })
ck('bounds: the edges 0 and 1 are accepted', r.rejects.length === 0)
r = mutate(c => { c.scenes[0].photo.revision = 'zzzz' })
ck('stale photo identity (another revision) rejects a Scene that has positions', codes(r).includes('PHOTO_STALE'))
r = mutate(c => { c.scenes[0].photo.sha256 = 'f'.repeat(64) })
ck('stale photo identity (another SHA-256) is rejected too', codes(r).includes('PHOTO_STALE'))
r = mutate(c => { c.scenes[1].photo.revision = 'zzzz' })
ck('...but a Scene with only unpositioned tags is accepted whatever the photo (composition only)', !codes(r).includes('PHOTO_STALE') && r.accepted.some(a => a.scene_id === 'S2'))
r = mutate(c => { c.scenes[2].tags[0].position = { x: 0.5, y: 0.5 }; c.scenes[2].photo = photo('cccc') })
ck('positions on a Scene with no photo revision are rejected (PHOTO_MISSING)', codes(r).includes('PHOTO_MISSING'))
r = mutate(c => { c.scenes[0].tags[0].tag_id = 'X1' })
ck('a malformed tag id is rejected', codes(r).includes('TAG_FORMAT'))
r = mutate(c => { c.scenes.splice(1, 1) })
ck('Scenes missing from the file are reported unchanged (never cleared)', r.unchangedScenes === 1 && r.accepted.length === 2)

// ---------- the committed dataset: 66 Scenes, 144 tags, 0 positioned (no invented coordinates) ----------
const read = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'))
const manifest = read('../../src/marketplace/asset-manifest.json').entries
const cat = read('../../src/marketplace/data/catalogue.json')
const productSeller = Object.fromEntries(cat.products.map(p => [p.product_id, p.seller_id]))
const real = {
  dataset: 'marketplace',
  scenes: Object.fromEntries(cat.scenes.map(s => { const a = manifest.find(e => e.entityId === s.scene_id && e.role === 'scene' && e.availability === 'available'); return [s.scene_id, { seller: s.seller_id, photo: a ? { source: 'catalogue', asset_id: a.assetId, sha256: a.sha256, revision: a.revision } : { source: 'none', asset_id: null, sha256: null, revision: null } }] })),
  productSeller: id => productSeller[id],
}
const base = exportMappings(real, id => tagsFromProducts(cat.scenes.find(s => s.scene_id === id).product_ids ?? []), 'x')
const cov = mappingCoverage(base)
ck(`committed dataset exports ${cov.scenes} Scenes, ${cov.tags} tags, ${cov.positioned} positioned (expected 66 / 144 / 0)`, cov.scenes === 66 && cov.tags === 144 && cov.positioned === 0, cov)
ck('every dataset Scene has a manifest photo identity with a 64-hex SHA-256', base.scenes.every(s => s.photo.source === 'catalogue' && /^[0-9a-f]{64}$/.test(s.photo.sha256) && s.photo.sha256.startsWith(s.photo.revision)))
const rr = validateMappings(base, real)
ck('the committed dataset mapping validates: 66 accepted, 0 rejects (every tag owned by its Scene\'s Seller)', rr.accepted.length === 66 && rr.rejects.length === 0, rr.rejects.slice(0, 3))

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
