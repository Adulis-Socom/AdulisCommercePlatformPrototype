// ASSET-IMPORT-03: hotspot pins bound to the exact Scene photo revision (no browser). `node tests/unit/hotspots.mjs`
import { addTag, removeTag, replaceTagProduct, tagsFromProducts, pinStatus, placePin, nudgePin, confirmPin, clearPin, visiblePins, pinCoverage, photoRevision } from '../../src/scene-tags.ts'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { ASSETS, scenePhotoRevision } from '../../src/marketplace/assets.ts'
import { SHOPPABLE_POSTS, SHOPPABLE_POST_IDS } from '../../src/demo-data/base.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 300)}`); ok ? pass++ : fail++ }
const R1 = 'aaaaaaaaaaaaaaaa', R2 = 'bbbbbbbbbbbbbbbb'

let s = tagsFromProducts(['A', 'B', 'C'])
ck('dataset tags start unpositioned', s.tags.every(t => pinStatus(t, R1) === 'unpositioned'), s.tags)
ck('coverage of an untouched Scene: 0 of 3 positioned', JSON.stringify(pinCoverage(s.tags, R1)) === JSON.stringify({ tags: 3, positioned: 0, review: 0 }))
ck('no pins are drawn for an unpositioned Scene', visiblePins(s.tags, R1).length === 0)

s = placePin(s, 'T2', 0.25, 0.75, R1)
ck('placing binds normalized coordinates and the revision', s.tags[1].x === 0.25 && s.tags[1].y === 0.75 && s.tags[1].rev === R1, s.tags[1])
ck('the placed tag is positioned on that revision', pinStatus(s.tags[1], R1) === 'positioned')
ck('only the placed tag is drawn, with its composition number 2', JSON.stringify(visiblePins(s.tags, R1)) === JSON.stringify([{ product: 'B', n: 2, x: 0.25, y: 0.75 }]), visiblePins(s.tags, R1))
s = placePin(s, 'T1', -3, 7, R1)
ck('coordinates are clamped to the frame (0..1)', s.tags[0].x === 0 && s.tags[0].y === 1, s.tags[0])
s = placePin(s, 'T1', 0.123456, 0.5, R1)
ck('coordinates are rounded to 4 decimals', s.tags[0].x === 0.1235, s.tags[0].x)

const n = nudgePin(s, 'T3', 0.02, -0.02, R1)
ck('nudging an unpositioned tag starts from the centre', n.tags[2].x === 0.52 && n.tags[2].y === 0.48, n.tags[2])
ck('nudging stays inside the frame', nudgePin(placePin(s, 'T3', 0.99, 0.01, R1), 'T3', 0.1, -0.1, R1).tags[2].x === 1)

// Photo revision changes
ck('a new photo revision marks old pins needs review', s.tags.slice(0, 2).every(t => pinStatus(t, R2) === 'needs-review'))
ck('needs-review pins are NOT drawn for Buyers', visiblePins(s.tags, R2).length === 0)
ck('coverage counts needs review separately', JSON.stringify(pinCoverage(s.tags, R2)) === JSON.stringify({ tags: 3, positioned: 0, review: 2 }), pinCoverage(s.tags, R2))
ck('the old coordinates are kept while in review', s.tags[1].x === 0.25 && s.tags[1].y === 0.75)
const c = confirmPin(s, 'T2', R2)
ck('confirming keeps the position and binds the new revision', c.tags[1].x === 0.25 && c.tags[1].rev === R2 && pinStatus(c.tags[1], R2) === 'positioned')
ck('confirming an unpositioned tag does nothing', confirmPin(s, 'T3', R2).tags[2].rev === undefined)
const m = placePin(s, 'T1', 0.6, 0.4, R2)
ck('moving a needs-review pin confirms it on the new revision', pinStatus(m.tags[0], R2) === 'positioned')
ck('no photo at all: a placed pin cannot be current', pinStatus(s.tags[1], null) === 'needs-review')

const cl = clearPin(s, 'T2')
ck('clearing makes the tag unpositioned but keeps it tagged and listed', pinStatus(cl.tags[1], R1) === 'unpositioned' && cl.tags.length === 3 && cl.tags[1].id === 'T2' && !('rev' in cl.tags[1]))

// Composition rules (FR-001) keep pins attached to identities
const r = replaceTagProduct(s, 'T2', 'D', ['D'])
ck('Replace Product keeps the tag id, pin and number', r.ok && r.state.tags[1].id === 'T2' && r.state.tags[1].x === 0.25 && visiblePins(r.state.tags, R1).find(p => p.product === 'D')?.n === 2)
const rm = removeTag(s, 'T1')
ck('deleting a tag renumbers the visible pins by composition order', visiblePins(rm.tags, R1)[0]?.n === 1 && visiblePins(rm.tags, R1)[0]?.product === 'B', visiblePins(rm.tags, R1))
ck('a new tag after a delete is unpositioned', pinStatus(addTag(rm, 'E', {}).tags.at(-1), R1) === 'unpositioned')

// Revisions
ck('photoRevision is 16 hex and deterministic', /^[0-9a-f]{16}$/.test(photoRevision('data:image/jpeg;base64,xyz')) && photoRevision('abc') === photoRevision('abc'))
ck('photoRevision differs for different photos', photoRevision('data:a') !== photoRevision('data:b'))
const scenes = ASSETS.filter(a => a.role === 'scene' && a.availability === 'available')
ck('every available manifest Scene photo has a 16-hex revision taken from its SHA-256', scenes.length > 0 && scenes.every(a => /^[0-9a-f]{16}$/.test(a.revision) && a.sha256.startsWith(a.revision)), scenes.length)
const first = scenes[0]
ck('scenePhotoRevision reads the manifest revision', scenePhotoRevision(first.entityId) === first.revision)
const positioned = SHOPPABLE_POST_IDS.map(id => SHOPPABLE_POSTS[id]).filter(p => p.positioned !== false || p.hotspots > 0)
ck('no marketplace Scene ships with invented coordinates (all 66 unpositioned, 0 hotspots)', positioned.length === 0, positioned.length)

// The generated coverage report (HOTSPOT_REVIEW_REGISTER.md) lists every dataset Scene, all unpositioned in the committed source.
const report = spawnSync(process.execPath, [fileURLToPath(new URL('../../tools/media/hotspot-report.mjs', import.meta.url))], { encoding: 'utf8' })
const reportRows = report.stdout.split('\n').filter(l => /^\| DS-\d\d-S\d\d \|/.test(l))
ck('hotspot-report: one row per marketplace Scene, each with 0 positioned and 0 in review', report.status === 0 && reportRows.length === SHOPPABLE_POST_IDS.length && reportRows.every(l => / \| 0 \| 0 \|$/.test(l)), { status: report.status, rows: reportRows.length, err: report.stderr.slice(0, 200) })

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
