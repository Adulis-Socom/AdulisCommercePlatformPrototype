// PROTO-PRESENTATION-001 (replaces the CRE-DATA-01 synthetic build): the Creator fixture build. `pnpm run creator:build [--no-media]`
//   1. media: when the founder photographs are present (docs/references/creator/Adulis_Creator_Demo_Package/incoming-assets/, private) validate them and write
//      the derivatives plus src/creator/data/media-import.json (tools/creator/import-media.mjs); on a clean checkout the COMMITTED media-import.json is used.
//   2. convert the founder fixture (docs/references/creator/Adulis_Creator_Demo_Package/Adulis_Creator_Demo_Fixtures.json, never modified) to the runtime
//      schema (tools/creator/convert-founder.mjs, pure and deterministic).
//   3. run the shared validator (src/creator/validate.ts) against the generated marketplace data: errors stop the build, nothing is repaired.
//   4. write src/creator/data/fixtures.json and the media-aware src/creator/data/asset-manifest.json (reproducible: run twice, identical bytes).
// Commit the generated files (metadata only: no image bytes ever enter Git).
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateCreatorFixtures } from '../../src/creator/validate.ts'
import { creatorAssetManifest } from '../../src/creator/assets.ts'
import { convertFounder } from './convert-founder.mjs'
import { importMedia, INCOMING, MEDIA_JSON, toJson } from './import-media.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SRC = join(root, 'docs', 'references', 'creator', 'Adulis_Creator_Demo_Package', 'Adulis_Creator_Demo_Fixtures.json')
const OUT = join(root, 'src', 'creator', 'data')
const json = p => JSON.parse(readFileSync(p, 'utf8'))
const sha = t => createHash('sha256').update(t).digest('hex')
const die = m => { console.error(`creator:build FAILED: ${m}`); process.exit(1) }

const founder = json(SRC)
const catalogue = json(join(root, 'src', 'marketplace', 'data', 'catalogue.json')), operations = json(join(root, 'src', 'marketplace', 'data', 'operations.json'))

// ---- media ----
let mediaRecord
if (!process.argv.includes('--no-media') && existsSync(INCOMING)) {
  let fresh
  try { fresh = importMedia() } catch (e) { die(`media step: ${e.message} (use --no-media to build from the committed media-import.json)`) }
  mkdirSync(OUT, { recursive: true })
  writeFileSync(MEDIA_JSON, toJson(fresh))
  mediaRecord = JSON.parse(toJson(fresh))
  console.log(`  media: scanned ${fresh.counts.files} files, ${fresh.counts.valid} valid of ${fresh.counts.planned} planned`)
} else if (existsSync(MEDIA_JSON)) { mediaRecord = json(MEDIA_JSON); console.log(`  media: committed media-import.json (${mediaRecord.counts.valid} valid of ${mediaRecord.counts.planned} planned)`) }
else console.log('  media: none supplied and no committed media-import.json: every image slot is a placeholder')
const media = new Map((mediaRecord?.assets ?? []).map(a => [a.assetId, a]))

// ---- convert + validate ----
const sourceSha = sha(JSON.stringify(founder)) // hashed after parsing, so a CRLF checkout of the source gives the same value
let fx
try { fx = convertFounder(founder, { operations, media, sourceSha256: sourceSha }) } catch (e) { die(e.message) }
const issues = validateCreatorFixtures(fx, { catalogue, operations })
const errors = issues.filter(i => i.level === 'error')
for (const i of issues) if (i.level === 'gap' || process.argv.includes('--issues')) console.log(`  [${i.level}] ${i.code} ${i.entity}: ${i.message}`)
if (errors.length) { for (const e of errors.slice(0, 40)) console.error(`  error ${e.code} ${e.entity}: ${e.message}`); die(`${errors.length} validator errors`) }

// ---- write ----
mkdirSync(OUT, { recursive: true })
const text = JSON.stringify(fx)
writeFileSync(join(OUT, 'fixtures.json'), text)
const entries = creatorAssetManifest(fx, media)
writeFileSync(join(OUT, 'asset-manifest.json'), JSON.stringify({
  generated_by: 'tools/creator/build.mjs', source: 'docs/references/creator/Adulis_Creator_Demo_Package/Adulis_Creator_Demo_Fixtures.json', source_sha256: sourceSha, fixtures_sha256: sha(text),
  media_import: mediaRecord ? { counts: mediaRecord.counts, derivatives: mediaRecord.derivatives } : null, entries,
}, null, 2) + '\n')
const by = k => entries.filter(e => e.availability === k).length
const states = fx.promotions.reduce((o, p) => ((o[p.state] = (o[p.state] ?? 0) + 1), o), {})
console.log(`creator:build ok: ${fx.creators.length} Creators, ${fx.promotions.length} Promotions ${JSON.stringify(states)}, ${entries.length} asset slots (${by('available')} available, ${by('missing')} missing, ${by('placeholder')} placeholder), ${issues.length - errors.length} gaps`)
