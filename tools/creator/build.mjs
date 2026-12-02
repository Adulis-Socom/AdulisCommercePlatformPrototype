// CRE-DATA-01 (Batch 29C): Creator fixture build. `pnpm run creator:build`
// Reads docs/references/creator/Adulis_Creator_Demo_Fixtures.json, runs the shared validator (src/creator/validate.ts) against the generated
// marketplace data, and writes the runtime copy src/creator/data/fixtures.json (verbatim, minified) plus src/creator/data/asset-manifest.json
// (placeholder slots). Validator errors stop the build; nothing is repaired. Commit the generated files.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateCreatorFixtures } from '../../src/creator/validate.ts'
import { creatorAssetManifest } from '../../src/creator/assets.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SRC = join(root, 'docs', 'references', 'creator', 'Adulis_Creator_Demo_Fixtures.json')
const OUT = join(root, 'src', 'creator', 'data')
const json = p => JSON.parse(readFileSync(p, 'utf8'))
const fx = json(SRC)
const catalogue = json(join(root, 'src', 'marketplace', 'data', 'catalogue.json')), operations = json(join(root, 'src', 'marketplace', 'data', 'operations.json'))

const issues = validateCreatorFixtures(fx, { catalogue, operations })
const errors = issues.filter(i => i.level === 'error')
for (const i of issues) if (i.level === 'gap' || process.argv.includes('--issues')) console.log(`  [${i.level}] ${i.code} ${i.entity}: ${i.message}`)
if (errors.length) { for (const e of errors.slice(0, 30)) console.error(`  error ${e.code} ${e.entity}: ${e.message}`); console.error(`creator:build FAILED: ${errors.length} validator errors`); process.exit(1) }

mkdirSync(OUT, { recursive: true })
const text = JSON.stringify(fx) // hashed after parsing, so the CRLF checkout of the source gives the same value
writeFileSync(join(OUT, 'fixtures.json'), text)
const entries = creatorAssetManifest(fx)
writeFileSync(join(OUT, 'asset-manifest.json'), JSON.stringify({ generated_by: 'tools/creator/build.mjs', fixtures_sha256: createHash('sha256').update(text).digest('hex'), entries }, null, 2) + '\n')
console.log(`creator:build ok: ${fx.creators.length} Creators, ${fx.promotions.length} Promotions, ${entries.length} placeholder asset slots, ${issues.length - errors.length} gaps`)
