// STAB-005 (IR-083): committed media metadata is not media. `asset-manifest.json` / `media-import.json` record what the founder's files were when the build
// ran; a fresh checkout has none of the bytes (they are private and gitignored). Two prototype modes, chosen in Creator mode > Promotions (FDS):
//   DEMO_PLACEHOLDER (default) the committed READY metadata decides publication, exactly as before; a photo that does not load shows the labelled
//                    placeholder and says "demo placeholder: photo file not on this device". Nothing claims the bytes exist.
//   STRICT           publication readiness also needs every image file to be ACTUALLY served now: each validated derivative (full and thumbnail) is probed
//                    with a HEAD request (2xx + image content type; 404 or anything else = unavailable). Unchecked, checking, missing or never-supplied
//                    (an authored placeholder slot) all count as not ready.
// Strict readiness is a READ-TIME gate (eligibility at every read): it is never latched into the Promotion record, never used while replaying the saved log,
// so switching back to demo mode or restoring the files changes nothing permanently. Probes run only in strict mode or when the Creator asks for a check
// (no extra request on an ordinary visit). The pure rule is `strictReady`; the browser part is the small probe store below.
import { CREATOR_ASSETS } from './data.ts'

export type MediaMode = 'DEMO_PLACEHOLDER' | 'STRICT'
export type Probe = 'present' | 'absent' | 'checking'
export const MEDIA_MODE_KEY = 'adulis.creator-media-mode'

/** Pure: an image is strictly ready only when its metadata says READY AND its file was found by a probe. */
export const strictReady = (image: { asset_id: string; status: string }, probe: (assetId: string) => Probe | undefined) => image.status === 'READY' && probe(image.asset_id) === 'present'
/** Pure: what one HEAD answer means (only a 2xx image response counts as the file). */
export const probeVerdict = (r: { ok: boolean; contentType: string | null }): Probe => (r.ok && /^image\//i.test(r.contentType ?? '') ? 'present' : 'absent')

let mode: MediaMode = (() => { try { return localStorage.getItem(MEDIA_MODE_KEY) === 'STRICT' ? 'STRICT' : 'DEMO_PLACEHOLDER' } catch { return 'DEMO_PLACEHOLDER' } })()
const probes = new Map<string, Probe>()
let version = 0
const listeners = new Set<() => void>()
const changed = () => { version++; listeners.forEach(f => f()) }
export const subscribeMedia = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
export const mediaVersion = () => version
export const mediaMode = () => mode
export const probeOf = (assetId: string) => probes.get(assetId)
/** Whether Promotion publication may rely on this image now (DEMO: the metadata alone; STRICT: the file must have been found). */
export const mediaReady = (assetId: string) => mode === 'DEMO_PLACEHOLDER' || probes.get(assetId) === 'present'

async function head(url: string): Promise<Probe> {
  try { const r = await fetch(url, { method: 'HEAD', cache: 'no-store' }); return probeVerdict({ ok: r.ok, contentType: r.headers.get('content-type') }) } catch { return 'absent' }
}
/** Probe every Creator image the manifest lists as available (portraits and Promotion images); slots without a file are absent at once. */
export async function checkCreatorMedia(): Promise<void> {
  if (typeof fetch === 'undefined') return
  for (const a of CREATOR_ASSETS) probes.set(a.assetId, a.availability === 'available' && a.path ? 'checking' : 'absent')
  changed()
  await Promise.all(CREATOR_ASSETS.filter(a => a.availability === 'available' && a.path).map(async a => {
    const [full, thumb] = await Promise.all([head(a.path!), a.thumb ? head(a.thumb) : Promise.resolve<Probe>('present')])
    probes.set(a.assetId, full === 'present' && thumb === 'present' ? 'present' : 'absent')
  }))
  changed()
}
export function setMediaMode(next: MediaMode) {
  if (next === mode) return
  mode = next
  try { localStorage.setItem(MEDIA_MODE_KEY, next) } catch { /* the choice then lasts for this page only */ }
  changed()
  if (next === 'STRICT') void checkCreatorMedia()
}
/** Found / checked counts over the Creator images that have a planned file. */
export function mediaSummary() {
  const planned = CREATOR_ASSETS.filter(a => a.role === 'promotion-image')
  const of = (p: Probe) => planned.filter(a => probes.get(a.assetId) === p).length
  return { planned: planned.length, present: of('present'), absent: of('absent'), checking: of('checking'), checked: planned.some(a => probes.has(a.assetId)) }
}
/** Started once by the Creator store: a stored strict choice probes on load. */
export const initMediaCheck = () => { if (mode === 'STRICT' && !probes.size) void checkCreatorMedia() }
