// ASSET-IMPORT-01/02: founder photographs -> validated inventory, runtime derivatives and the committed asset manifest.
//   node tools/media/import-assets.mjs [--report <register.md>] [--check]
// Reads docs/references/marketplace/incoming-assets/ (gitignored, private; originals are never modified), writes WebP derivatives under
// public/demo-assets/marketplace/<group>/ (gitignored) and src/marketplace/asset-manifest.json (metadata only, committed). Re-runnable and
// deterministic: no timestamps; derivative names carry the original's revision so existing ones are reused; stale ones are removed.
// `--check` validates and prints counts without writing anything. Needs Python with Pillow (see derive.py); no runtime dependency.
// Without the input folder (a clean checkout) it stops and leaves the committed manifest as it is.
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildManifest, sniffFormat, RIGHTS_LEGEND } from './asset-rules.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const IN = join(root, 'docs', 'references', 'marketplace', 'incoming-assets')
const OUT = join(root, 'public', 'demo-assets', 'marketplace')
const MANIFEST = join(root, 'src', 'marketplace', 'asset-manifest.json')
const URL_BASE = '/demo-assets/marketplace'
const GROUP = { seller: 'sellers', product: 'products', scene: 'scenes', buyer: 'buyers', courier: 'couriers', collection: 'collections' }
const args = process.argv.slice(2)
const check = args.includes('--check')
const report = args.includes('--report') ? args[args.indexOf('--report') + 1] : null
const die = msg => { console.error(`import-assets FAILED: ${msg}`); process.exit(1) }
if (!existsSync(IN)) die(`no input folder ${relative(root, IN)} (clean checkout?): nothing to import, the committed manifest is unchanged`)

// ---------- source records ----------
const catalogue = JSON.parse(readFileSync(join(root, 'src', 'marketplace', 'data', 'catalogue.json'), 'utf8'))
const operations = JSON.parse(readFileSync(join(root, 'src', 'marketplace', 'data', 'operations.json'), 'utf8'))
const collectionsSrc = readFileSync(join(root, 'src', 'editorial', 'collections.ts'), 'utf8')
const map = (rows, key) => new Map(rows.map(r => [r[key], r]))
const ctx = {
  sellers: map(catalogue.sellers, 'seller_id'), products: map(catalogue.products, 'product_id'), scenes: map(catalogue.scenes, 'scene_id'),
  buyers: map(operations.buyers, 'buyer_id'), couriers: map(operations.couriers, 'courier_id'),
  // The twenty editorial collections are defined in collections.ts (not in the source JSON); read by text so this tool never imports the app.
  collections: new Map([...collectionsSrc.matchAll(/\{ id: ADCOL\((\d+)\), title: '((?:[^'\\]|\\.)*)'/g)].map(m => [`ADCOL-${m[1].padStart(2, '0')}`, { title: m[2] }])),
  references: catalogue.assets,
}
if (ctx.collections.size !== 20) die(`expected 20 ADCOL collections in collections.ts, read ${ctx.collections.size}`)

// ---------- scan, hash, sniff ----------
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? walk(join(dir, d.name)) : d.isFile() ? [join(dir, d.name)] : []))
const absolute = walk(IN).filter(p => !/(^|[\\/])(\.|Thumbs\.db$|desktop\.ini$)/i.test(relative(IN, p)))
const files = absolute.map(abs => {
  const buf = readFileSync(abs)
  return { abs, rel: relative(IN, abs).split(/[\\/]/).join('/'), size: buf.length, sha256: createHash('sha256').update(buf).digest('hex'), sniffed: sniffFormat(buf.subarray(0, 12)) }
})

// ---------- decode (Python + Pillow) ----------
const work = mkdtempSync(join(tmpdir(), 'adulis-assets-'))
function python(mode, jobs) {
  const jobsPath = join(work, `${mode}-jobs.json`), outPath = join(work, `${mode}-out.json`)
  writeFileSync(jobsPath, JSON.stringify(jobs))
  const py = process.env.PYTHON || 'python'
  const r = spawnSync(py, [join(root, 'tools', 'media', 'derive.py'), mode, jobsPath, outPath], { encoding: 'utf8', maxBuffer: 1 << 24 })
  if (r.status !== 0) die(`${py} derive.py ${mode} exited ${r.status}: ${(r.stderr || r.error?.message || '').slice(-600)}`)
  return JSON.parse(readFileSync(outPath, 'utf8'))
}
const probed = new Map(python('probe', files.map(f => ({ src: f.abs }))).map(p => [p.src, p]))
for (const f of files) f.decoded = probed.get(f.abs)

// ---------- manifest ----------
const runtime = (assetId, entityType, revision) => ({
  full: `${URL_BASE}/${GROUP[entityType]}/${assetId}-${revision}-full.webp`, thumb: `${URL_BASE}/${GROUP[entityType]}/${assetId}-${revision}-thumb.webp`,
})
const result = buildManifest(files, ctx, runtime)
console.log(JSON.stringify(result.counts, null, 1))
const issues = result.files.flatMap(r => r.issues.map(i => ({ rel: r.rel, ...i })))
console.log(`issues by code: ${JSON.stringify(issues.reduce((o, i) => ((o[i.code] = (o[i.code] ?? 0) + 1), o), {}))}`)
if (check) { rmSync(work, { recursive: true, force: true }); process.exit(0) }

// ---------- derivatives ----------
const available = result.entries.filter(e => e.availability === 'available')
const byRel = new Map(files.map(f => [f.rel, f]))
const disk = p => join(root, 'public', ...p.split('/').filter(Boolean))
const made = python('make', available.map(e => ({ src: byRel.get(e.originalFilename).abs, full: disk(e.path), thumb: disk(e.thumb), alpha: e.alpha })))
const written = made.reduce((n, m) => n + m.written.length, 0)
// Remove derivatives no manifest entry names any more (an earlier revision); only this tool's own *-full/-thumb.webp files.
const keep = new Set(available.flatMap(e => [disk(e.path), disk(e.thumb)]))
let removed = 0
for (const group of Object.values(GROUP)) {
  const dir = join(OUT, group)
  if (!existsSync(dir)) continue
  for (const name of readdirSync(dir)) if (/-(full|thumb)\.webp$/.test(name) && !keep.has(join(dir, name))) { unlinkSync(join(dir, name)); removed++ }
}
const bytes = [...keep].reduce((n, p) => n + statSync(p).size, 0)
console.log(`derivatives: ${keep.size} files (${(bytes / 1048576).toFixed(1)} MB), ${written} written, ${removed} stale removed`)

const manifest = {
  generator: 'tools/media/import-assets.mjs (ASSET-IMPORT-01/02)',
  input: 'docs/references/marketplace/incoming-assets/ (private, gitignored)',
  output: 'public/demo-assets/marketplace/<group>/<assetId>-<revision>-<full|thumb>.webp (private, gitignored: absent on a clean checkout)',
  derivatives: { format: 'webp', quality: 80, fullLongEdge: 1600, thumbLongEdge: 480, upscale: false },
  revision: 'first 16 hex characters of the original file\'s SHA-256',
  rightsLegend: RIGHTS_LEGEND,
  counts: result.counts,
  entries: result.entries,
}
mkdirSync(dirname(MANIFEST), { recursive: true })
writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1) + '\n')
console.log(`manifest: ${relative(root, MANIFEST)} (${result.entries.length} entries)`)

// ---------- register (counts and per-entity tables; no image bytes) ----------
if (report) {
  const e = result.entries, c = result.counts
  const has = (id, role) => e.find(x => x.entityId === id && x.role === role)?.availability ?? '-'
  const lines = []
  const row = cells => lines.push(`| ${cells.join(' | ')} |`)
  const table = (head, rows) => { row(head); row(head.map(() => '---')); rows.forEach(row); lines.push('') }
  lines.push('## Inventory and reconciliation (generated by `node tools/media/import-assets.mjs --report`)', '')
  table(['Measure', 'Count'], [
    ['Files scanned', c.files], ['Files bound to a slot', c.filesByStatus.bound ?? 0], ['Files with at least one issue', c.filesWithIssues],
    ['Catalogue references', c.references], ['References matched', c.referencesMatched], ['References missing', c.referencesMissing],
    ['Available, not in the catalogue references (registry extensions / extra)', c.availableUnreferenced], ['Ambiguous files', c.ambiguousFiles],
    ['Available manifest entries', c.available], ['Derivative files', keep.size], ['Derivative size (MB)', (bytes / 1048576).toFixed(1)],
  ])
  table(['Status of files', 'Count'], Object.entries(c.filesByStatus))
  table(['Available by role', 'Count'], Object.entries(c.availableByRole))
  table(['Not available (role:availability)', 'Count'], Object.entries(c.notAvailable))
  lines.push('### File issues', '')
  table(['File', 'Issue', 'Detail'], issues.map(i => [`\`${i.rel}\``, i.code, i.detail]))
  lines.push('### Sellers', '')
  table(['Seller', 'Name', 'Logo', 'Cover', 'Products with photos / in source', 'Product photos', 'Details missing', 'Scenes with photo / in source'],
    [...ctx.sellers.keys()].map(id => {
      const prods = catalogue.products.filter(p => p.seller_id === id), scenes = catalogue.scenes.filter(s => s.seller_id === id)
      const ph = e.filter(x => x.entityType === 'product' && x.sellerId === id && x.availability === 'available')
      return [id, ctx.sellers.get(id).name, has(id, 'logo'), has(id, 'cover'), `${new Set(ph.map(x => x.entityId)).size} / ${prods.length}`, ph.length,
        e.filter(x => x.sellerId === id && x.role === 'product-detail' && x.availability !== 'available').map(x => x.entityId).join(', ') || '-',
        `${scenes.filter(s => has(s.scene_id, 'scene') === 'available').length} / ${scenes.length}`]
    }))
  lines.push('### Buyers, Couriers and editorial collections', '')
  table(['Entity', 'Name', 'Asset', 'Availability', 'Original file'], e.filter(x => ['buyer', 'courier', 'collection'].includes(x.entityType)).map(x => [
    x.entityId, x.entityType === 'buyer' ? ctx.buyers.get(x.entityId).display_name : x.entityType === 'courier' ? ctx.couriers.get(x.entityId).name : ctx.collections.get(x.entityId).title,
    x.assetId, x.availability, x.originalFilename ? `\`${x.originalFilename}\`` : '-']))
  lines.push('### Scene photograph revisions (for hotspot binding, ASSET-IMPORT-03)', '')
  table(['Scene', 'Revision', 'Width x height'], e.filter(x => x.role === 'scene').map(x => [x.entityId, x.revision ?? x.availability, x.width ? `${x.width}x${x.height}` : '-']))
  writeFileSync(report, lines.join('\n'))
  console.log(`report: ${report}`)
}
rmSync(work, { recursive: true, force: true })
