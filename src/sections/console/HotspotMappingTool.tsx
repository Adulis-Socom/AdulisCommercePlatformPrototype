import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { DEFAULT_SNAPSHOT, PRODUCTS } from '../../demo-data'
import { CATALOGUE } from '../../marketplace/import'
import { mediaOf } from '../../marketplace/assets'
import { DATASET } from '../../marketplace/registry'
import { photoRevision } from '../../scene-tags'
import { MAPPING_FILE, exportMappings, mappingCoverage, validateMappings, type MappingWorld, type PhotoIdentity, type ValidationReport } from '../../scene-hotspot-mappings'
import { clockIso, clockMinutes } from '../../story-duration'
import { notify } from '../../toast'
import { seededSceneTags, useWorkspace, type WorkspaceState } from '../../seller-workspace'
import { Notice } from './kit'

/**
 * STAB-004 (IR-090 / BLK-003): export / import of `Adulis_Scene_Hotspot_Mappings.json` for EVERY catalogue Scene (a prototype founder tool: pins live
 * in this browser session only, so the file is how they survive Reset or another browser). Import validates the whole file and shows every reject
 * BEFORE anything changes; applying first downloads a backup of the current mapping. The rules are in src/scene-hotspot-mappings.ts.
 */
function photoIdentity(state: WorkspaceState, sceneId: string): PhotoIdentity {
  const own = state.scenePhotos[sceneId]
  if (own) return { source: 'seller-photo', asset_id: null, sha256: null, revision: photoRevision(own.image) }
  const a = mediaOf(sceneId, 'scene')[0]
  return a ? { source: 'catalogue', asset_id: a.assetId, sha256: a.sha256, revision: a.revision } : { source: 'none', asset_id: null, sha256: null, revision: null }
}
const worldOf = (state: WorkspaceState): MappingWorld => ({
  dataset: DATASET,
  scenes: Object.fromEntries(CATALOGUE.scenes.map(s => [s.scene_id, { seller: s.seller_id, photo: photoIdentity(state, s.scene_id) }])),
  productSeller: id => (id in PRODUCTS ? PRODUCTS[id as keyof typeof PRODUCTS].seller : state.products[id] && !state.products[id].seeded ? state.products[id].seller : undefined),
})
function download(name: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function HotspotMappingTool() {
  const { state, dispatch } = useWorkspace()
  const [report, setReport] = useState<{ name: string; result: ValidationReport } | null>(null)
  const current = () => exportMappings(worldOf(state), id => seededSceneTags(state, id), clockIso(DEFAULT_SNAPSHOT.at, clockMinutes(state.clockHours)))
  const cov = mappingCoverage(current())
  const onExport = () => { download(MAPPING_FILE, current()); notify({ kind: 'success', message: `Hotspot mappings exported (${cov.positioned} of ${cov.tags} tags positioned).` }) }
  const onFile = async (file: File | undefined) => {
    if (!file) return
    let raw: unknown
    try { raw = JSON.parse(await file.text()) } catch { raw = undefined }
    setReport({ name: file.name, result: raw === undefined ? { accepted: [], rejects: [{ code: 'FILE_FORMAT', message: 'The file is not valid JSON.' }], rejectedScenes: 0, unchangedScenes: CATALOGUE.scenes.length } : validateMappings(raw, worldOf(state)) })
  }
  const apply = () => {
    if (!report?.result.accepted.length) return
    // Safe backup first: the mapping as it is now, downloaded before anything is overwritten.
    download(MAPPING_FILE.replace('.json', `.backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`), current())
    const n = report.result.accepted.length
    dispatch({ type: 'scene-tags-many', tags: Object.fromEntries(report.result.accepted.map(a => [a.scene_id, a.tags])) }, `Hotspot mappings applied to ${n} Scene${n === 1 ? '' : 's'}. A backup of the previous mapping was downloaded.`)
    setReport(null)
  }
  const r = report?.result
  const positioned = r ? r.accepted.reduce((s, a) => s + a.positioned, 0) : 0
  return (
    <section data-hotspot-mapping aria-label="Hotspot mapping file" className="mt-4 rounded-2xl border border-border bg-surface p-4">
      <h3 className="font-display text-base font-semibold">Hotspot mapping file (prototype)</h3>
      <p className="mt-1 max-w-2xl text-xs text-text-muted">Positions live in this browser session only. Export them to <span className="font-mono">{MAPPING_FILE}</span> to keep them (all {CATALOGUE.scenes.length} catalogue Scenes, every Seller), and import the file after a Reset or in another browser. Positions are bound to the exact photo they were placed on; nothing is placed for you.</p>
      <p data-mapping-coverage className="mt-2 text-sm font-semibold">{cov.positioned} of {cov.tags} tags positioned in {cov.scenes} Scenes</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={onExport}>Export mappings</Button>
        <label className="inline-flex min-h-8 cursor-pointer items-center rounded-lg border border-border bg-surface px-3 text-xs font-semibold hover:bg-surface-raised">Import mappings…<input data-mapping-import type="file" accept="application/json,.json" className="sr-only" onChange={e => { void onFile(e.target.files?.[0]); e.target.value = '' }} /></label>
      </div>
      {r && (
        <div data-mapping-report className="mt-3">
          <Notice tone={r.rejects.length ? 'warning' : 'info'} role="status" title={`Check before applying: ${report!.name}`}>
            <p><span data-mapping-accepted={r.accepted.length}>{r.accepted.length}</span> Scene{r.accepted.length === 1 ? '' : 's'} can be applied ({positioned} positioned tag{positioned === 1 ? '' : 's'}); <span data-mapping-rejected={r.rejectedScenes}>{r.rejectedScenes}</span> rejected; {r.unchangedScenes} not in the file stay as they are. Nothing has changed yet.</p>
            {r.rejects.length > 0 && <ul data-mapping-rejects className="mt-2 max-h-48 list-disc overflow-y-auto pl-5 text-xs">{r.rejects.map((x, i) => <li key={i} data-reject-code={x.code}>{x.scene_id ? <span className="font-mono">{x.scene_id}{x.tag_id ? ` ${x.tag_id}` : ''}</span> : 'File'}: {x.message}</li>)}</ul>}
            <div className="mt-2 flex flex-wrap gap-2">
              {r.accepted.length > 0 && <Button size="sm" onClick={apply}>Back up current and apply {r.accepted.length} Scene{r.accepted.length === 1 ? '' : 's'}</Button>}
              <Button size="sm" variant="tertiary" onClick={() => setReport(null)}>Cancel</Button>
            </div>
          </Notice>
        </div>
      )}
    </section>
  )
}
