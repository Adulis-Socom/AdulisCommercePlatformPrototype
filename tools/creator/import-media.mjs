// PROTO-PRESENTATION-001: founder Creator photographs -> validated record + runtime derivatives. `pnpm run creator:media` (also run by `creator:build`).
//   node tools/creator/import-media.mjs [--check] [--report <register.md>]
// Reads docs/references/creator/Adulis_Creator_Demo_Package/incoming-assets/ (gitignored, private; originals are NEVER modified) and the founder fixture's
// `asset_manifest` (the plan: asset id, entity, ordinal, aspect ratio, planned path). A file is bound to a slot ONLY by its path (extension ignored: the
// manifest says .webp, the founder supplied .png; the bytes are sniffed, never the extension trusted), cross-checked against the id written in the file name.
// Writes WebP derivatives under public/demo-assets/marketplace/creators/<CRE-nn>/<profile|promotions>/ (gitignored) and src/creator/data/media-import.json
// (metadata only, committed: no bytes). Deterministic: no timestamps; derivative names carry the first 8 hex of the original's SHA-256. Needs Python with
// Pillow (tools/media/derive.py, the same mechanism as tools/media/import-assets.mjs). Structural validation only: whether a picture matches its brief is a
// human judgement (CREATOR_ASSET_VALIDATION_REGISTER.md records the spot checks and the uncertain ones).
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const PACKAGE = join(root, 'docs', 'references', 'creator', 'Adulis_Creator_Demo_Package')
export const INCOMING = join(PACKAGE, 'incoming-assets')
export const MEDIA_JSON = join(root, 'src', 'creator', 'data', 'media-import.json')
const OUT = join(root, 'public', 'demo-assets', 'marketplace', 'creators')
const URL_BASE = '/demo-assets/marketplace/creators'
export const EDGES = { 'creator-portrait': { full: 640, thumb: 240 }, 'promotion-image': { full: 1280, thumb: 480 } }
const MIN_LONG_EDGE = 480, ASPECT_TOLERANCE = 0.02
const FORMAT_OF_EXT = { png: 'png', jpg: 'jpeg', jpeg: 'jpeg', webp: 'webp', gif: 'gif' }

/** The detected container format from the first bytes ('jpeg' | 'png' | 'webp' | 'gif' | 'unknown'). */
export function sniffFormat(head) {
  const b = [...head.subarray(0, 12)]
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg'
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png'
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'webp'
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'gif'
  return 'unknown'
}
const stem = p => p.replace(/\.[^./]+$/, '')
const ratioOf = text => { const [w, h] = text.split(':').map(Number); return w / h }
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? walk(join(dir, d.name)) : d.isFile() ? [join(dir, d.name)] : []))

/** The asset id a planned manifest path implies in its file NAME: CRE-01 (portrait) or CRE-01-PR01-02 (Promotion image `-02`). */
export function nameCheck(entry) {
  const base = entry.path.split('/').pop(), name = stem(base)
  const m = /^(CRE-\d{2})(?:-(PR\d{2})-(\d{2}))?$/i.exec(name)
  if (!m) return 'file name is not a Creator id'
  const creator = m[1].toUpperCase()
  if (creator !== entry.creator_id) return `file name ${creator} differs from creator ${entry.creator_id}`
  if (entry.role === 'CREATOR_AVATAR') return m[2] ? 'a portrait file name must not carry a Promotion' : null
  if (!m[2]) return 'a Promotion image file name must carry its Promotion and ordinal'
  if (`${creator}-${m[2].toUpperCase()}` !== entry.entity_id) return `file name Promotion ${creator}-${m[2]} differs from ${entry.entity_id}`
  if (Number(m[3]) !== entry.ordinal) return `file name ordinal ${m[3]} differs from the manifest ordinal ${entry.ordinal}`
  return null
}

/**
 * Pure binding + validation. `files` = [{ rel, size, sha256, sniffed, decoded: {ok, format, width, height, error?} }] relative to the input root, forward slashes.
 * `plan` = the founder asset_manifest. Returns { assets, extras, counts } in plan order; `assets[i].file` names the bound file (or null).
 */
export function bindMedia(plan, files) {
  const byKey = new Map()
  for (const f of files) byKey.set(stem(f.rel).toLowerCase(), [...(byKey.get(stem(f.rel).toLowerCase()) ?? []), f])
  const seenHash = new Map(), used = new Set()
  const assets = plan.map(e => {
    const issues = [], hits = byKey.get(stem(e.path).toLowerCase()) ?? []
    const rec = { assetId: e.asset_id, entityType: e.role === 'CREATOR_AVATAR' ? 'creator' : 'promotion', entityId: e.entity_id, creatorId: e.creator_id, role: e.role === 'CREATOR_AVATAR' ? 'creator-portrait' : 'promotion-image', ordinal: e.ordinal, plannedPath: e.path, aspect: e.aspect_ratio, file: null, f: null, issues, founderRights: e.rights }
    const nm = nameCheck(e)
    if (nm) issues.push(`association: ${nm}`)
    if (hits.length === 0) { issues.push('missing: no file for the planned path'); rec.status = 'missing'; return rec }
    if (hits.length > 1) { issues.push(`ambiguous: ${hits.map(h => h.rel).join(', ')}`); rec.status = 'invalid'; return rec }
    const f = hits[0]
    used.add(f.rel); rec.file = f.rel; rec.f = f
    const ext = (/\.([^.]+)$/.exec(f.rel)?.[1] ?? '').toLowerCase()
    if (f.sniffed === 'unknown') issues.push('format: unrecognised bytes')
    else if (FORMAT_OF_EXT[ext] !== f.sniffed) issues.push(`format: extension .${ext} but the bytes are ${f.sniffed}`)
    if (ext !== (/\.([^.]+)$/.exec(e.path)?.[1] ?? '').toLowerCase()) rec.note = `accepted .${ext} for the planned .${/\.([^.]+)$/.exec(e.path)?.[1]}: resolved by exact id, bytes validated`
    if (!f.decoded?.ok) issues.push(`unreadable: ${f.decoded?.error ?? 'not decoded'}`)
    else {
      const { width, height } = f.decoded
      if (Math.max(width, height) < MIN_LONG_EDGE) issues.push(`too small: ${width}x${height} (long edge under ${MIN_LONG_EDGE})`)
      if (Math.abs(width / height / ratioOf(e.aspect_ratio) - 1) > ASPECT_TOLERANCE) issues.push(`aspect: ${width}x${height} is not ${e.aspect_ratio}`)
    }
    const prior = seenHash.get(f.sha256)
    if (prior) issues.push(`duplicate: identical bytes to ${prior}`)
    else seenHash.set(f.sha256, f.rel)
    rec.status = issues.length ? 'invalid' : 'available'
    return rec
  })
  const extras = files.filter(f => !used.has(f.rel)).map(f => ({ file: f.rel, reason: 'no manifest slot at this path' }))
  const count = pred => assets.filter(pred).length
  const counts = {
    planned: plan.length, present: count(a => a.file), valid: count(a => a.status === 'available'), missing: count(a => a.status === 'missing'), invalid: count(a => a.status === 'invalid'),
    duplicates: count(a => a.issues.some(i => i.startsWith('duplicate:'))), extras: extras.length, files: files.length,
    portraits: count(a => a.role === 'creator-portrait'), promotionImages: count(a => a.role === 'promotion-image'),
  }
  return { assets, extras, counts }
}

/** Runtime derivative locations for a bound asset (names carry the original's revision, so a replaced photograph never serves a stale derivative). */
export function derivativeNames(a, sha256) {
  const rev = sha256.slice(0, 8), folder = a.role === 'creator-portrait' ? 'profile' : 'promotions', base = stem(a.plannedPath.split('/').pop())
  const dir = `${a.creatorId}/${folder}`
  return { revision: rev, path: `${URL_BASE}/${dir}/${base}-${rev}.webp`, thumb: `${URL_BASE}/${dir}/${base}-${rev}-thumb.webp` }
}

function python(work, mode, jobs) {
  const jobsPath = join(work, `${mode}-jobs.json`), outPath = join(work, `${mode}-out.json`)
  writeFileSync(jobsPath, JSON.stringify(jobs))
  const py = process.env.PYTHON || 'python'
  const r = spawnSync(py, [join(root, 'tools', 'media', 'derive.py'), mode, jobsPath, outPath], { encoding: 'utf8', maxBuffer: 1 << 24 })
  if (r.status !== 0) throw new Error(`${py} derive.py ${mode} exited ${r.status}: ${(r.stderr || r.error?.message || '').slice(-600)}`)
  return JSON.parse(readFileSync(outPath, 'utf8'))
}

/**
 * Scan the input folder, validate, write derivatives (unless `check`), and return the media-import record (null when the folder is absent: a clean checkout
 * keeps the committed record). Throws when Python/Pillow is unavailable.
 */
export function importMedia({ check = false } = {}) {
  if (!existsSync(INCOMING)) return null
  const founder = JSON.parse(readFileSync(join(PACKAGE, 'Adulis_Creator_Demo_Fixtures.json'), 'utf8'))
  const abs = walk(INCOMING).filter(p => !/(^|[\\/])(\.|Thumbs\.db$|desktop\.ini$)/i.test(relative(INCOMING, p)))
  const files = abs.map(p => { const buf = readFileSync(p); return { abs: p, rel: relative(INCOMING, p).split(/[\\/]/).join('/'), size: buf.length, sha256: createHash('sha256').update(buf).digest('hex'), sniffed: sniffFormat(buf) } })
  const work = mkdtempSync(join(tmpdir(), 'adulis-creator-media-'))
  try {
    const probed = new Map(python(work, 'probe', files.map(f => ({ src: f.abs }))).map(p => [p.src, p]))
    for (const f of files) f.decoded = probed.get(f.abs)
    const bound = bindMedia(founder.asset_manifest, files)
    const good = bound.assets.filter(a => a.status === 'available')
    const disk = p => join(root, 'public', ...p.split('/').filter(Boolean))
    const names = new Map(good.map(a => [a.assetId, derivativeNames(a, a.f.sha256)]))
    if (!check) {
      const made = python(work, 'make', good.map(a => ({ src: a.f.abs, full: disk(names.get(a.assetId).path), thumb: disk(names.get(a.assetId).thumb), alpha: false, full_edge: EDGES[a.role].full, thumb_edge: EDGES[a.role].thumb })))
      good.forEach((a, i) => { a.sizes = made[i].sizes })
      const keep = new Set(good.flatMap(a => [disk(names.get(a.assetId).path), disk(names.get(a.assetId).thumb)]))
      if (existsSync(OUT)) for (const f of walk(OUT)) if (/\.webp$/.test(f) && !keep.has(f)) unlinkSync(f)
    }
    const assets = bound.assets.map(a => {
      const ok = a.status === 'available', n = names.get(a.assetId), f = a.f, [full, thumb] = a.sizes ?? [[null, null], [null, null]]
      return {
        assetId: a.assetId, status: a.status, sourceFile: a.file && `incoming-assets/${a.file}`, format: f?.sniffed ?? null, bytes: f?.size ?? null, sha256: f?.sha256 ?? null,
        sourceWidth: f?.decoded?.ok ? f.decoded.width : null, sourceHeight: f?.decoded?.ok ? f.decoded.height : null, revision: f ? f.sha256.slice(0, 8) : null,
        path: ok ? n.path : null, thumb: ok ? n.thumb : null, width: ok ? full[0] : null, height: ok ? full[1] : null, thumbWidth: ok ? thumb[0] : null, thumbHeight: ok ? thumb[1] : null,
        issues: [...a.issues, ...(a.note ? [`note: ${a.note}`] : [])], founderRights: a.founderRights,
      }
    })
    return {
      generator: 'tools/creator/import-media.mjs (PROTO-PRESENTATION-001)',
      input: 'docs/references/creator/Adulis_Creator_Demo_Package/incoming-assets/ (private, gitignored)',
      output: 'public/demo-assets/marketplace/creators/<CRE-nn>/<profile|promotions>/<id>-<rev8>[-thumb].webp (private, gitignored: absent on a clean checkout)',
      derivatives: { format: 'webp', quality: 80, upscale: false, longEdge: { 'creator-portrait': EDGES['creator-portrait'], 'promotion-image': EDGES['promotion-image'] }, revision: 'first 8 hex characters of the original SHA-256', minimumLongEdge: MIN_LONG_EDGE, aspectTolerance: ASPECT_TOLERANCE },
      counts: bound.counts, extras: bound.extras, assets,
      _files: files, _bound: bound.assets,
    }
  } finally { rmSync(work, { recursive: true, force: true }) }
}
export const toJson = rec => { const { _files, _bound, ...out } = rec; return JSON.stringify(out, null, 1) + '\n' }

// ---------- CLI ----------
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), check = args.includes('--check'), report = args.includes('--report') ? args[args.indexOf('--report') + 1] : null
  let rec
  try { rec = importMedia({ check }) } catch (e) { console.error(`creator:media FAILED: ${e.message}`); process.exit(1) }
  if (!rec) { console.log('creator:media: no incoming-assets folder (clean checkout?): the committed media-import.json is unchanged'); process.exit(0) }
  console.log(JSON.stringify(rec.counts))
  for (const a of rec.assets) if (a.issues.some(i => !i.startsWith('note:')) ) console.log(`  ${a.assetId} ${a.status}: ${a.issues.join('; ')}`)
  if (!check) { mkdirSync(dirname(MEDIA_JSON), { recursive: true }); writeFileSync(MEDIA_JSON, toJson(rec)); console.log(`creator:media ok: ${relative(root, MEDIA_JSON)} (${rec.assets.length} assets, ${rec.counts.valid} valid)`) }
  if (report) {
    const f = JSON.parse(readFileSync(join(PACKAGE, 'Adulis_Creator_Demo_Fixtures.json'), 'utf8'))
    const plan = new Map(f.asset_manifest.map(a => [a.asset_id, a]))
    const lines = ['| File | Real format | W x H | Bytes | SHA-256 | Asset id | Creator | Promotion | # | Status | Issues |', '|---|---|---|---|---|---|---|---|---|---|---|']
    for (const a of rec.assets) lines.push(`| \`${a.sourceFile ?? '-'}\` | ${a.format ?? '-'} | ${a.sourceWidth ? `${a.sourceWidth}x${a.sourceHeight}` : '-'} | ${a.bytes ?? '-'} | ${a.sha256?.slice(0, 12) ?? '-'} | ${a.assetId} | ${plan.get(a.assetId).creator_id} | ${plan.get(a.assetId).role === 'CREATOR_AVATAR' ? '-' : plan.get(a.assetId).entity_id} | ${plan.get(a.assetId).ordinal} | ${a.status} | ${a.issues.join('; ') || '-'} |`)
    writeFileSync(report, lines.join('\n') + '\n'); console.log(`report: ${report}`)
  }
}
