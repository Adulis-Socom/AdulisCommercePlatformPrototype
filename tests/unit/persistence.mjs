// PROTO-STABILIZATION-001 Batch S2: STAB-003 (persistence reliability) and UX-FEEDBACK-01 (the shared toast queue). Pure: a fake Storage, no browser.
// Corrupt JSON is quarantined (never silently wiped), a quota failure is reported as "in memory only" until a write succeeds, stale simulation and
// Creator logs keep every action that still applies, retired CRT/PRM actions never replay over the founder Creator data, and the toast queue
// keeps at most 3 visible, de-duplicates, queues the rest and keeps errors sticky.
// `node tests/unit/persistence.mjs`
import { readFileSync } from 'node:fs'
import { clearToasts, dismiss, notify, toastSnapshot, visibleToasts, MAX_VISIBLE, TOAST_EXIT_MS, TOAST_MS } from '../../src/toast.ts'
import { confirmWrite, failureOf, healthSnapshot, keepValidSections, quarantine, readStored, reportRecovery, sessionExport, registerSnapshot, writeStored } from '../../src/persistence.ts'
import { apply, buildWorld, replay, seedState } from '../../src/simulation/orders.ts'
import { seedAdmission } from '../../src/creator/admission.ts'
import { applyCreator, isRetiredAction, replayLog, replaySaved } from '../../src/creator/promotions.ts'
import { worldFromMarketplace } from '../../src/creator/rules.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 400)}`); ok ? pass++ : fail++ }
const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
const sleep = ms => new Promise(r => setTimeout(r, ms))

/** A Storage double; `quota` makes setItem throw the browser's QuotaExceededError, `off` makes every access throw (storage disabled). */
function fakeStorage() {
  const m = new Map()
  const s = { quota: false, off: false, map: m,
    getItem: k => { if (s.off) throw new Error('SecurityError'); return m.has(k) ? m.get(k) : null },
    setItem: (k, v) => { if (s.off) throw new Error('SecurityError'); if (s.quota) { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e } m.set(k, String(v)) },
    removeItem: k => { if (s.off) throw new Error('SecurityError'); m.delete(k) } }
  return s
}

// ---------- toast queue (UX-FEEDBACK-01) ----------
clearToasts()
ck('timings follow ADU-DS-01 p.14: 3,000 ms visible, 180 ms exit, max 3', TOAST_MS === 3000 && TOAST_EXIT_MS === 180 && MAX_VISIBLE === 3)
notify({ kind: 'success', message: 'One' }); notify({ kind: 'info', message: 'Two' }); notify({ kind: 'success', message: 'Three' }); notify({ kind: 'success', message: 'Four' })
ck('four toasts: three visible, the fourth queued in order', visibleToasts().map(t => t.message).join() === 'One,Two,Three' && toastSnapshot().length === 4)
const seqBefore = toastSnapshot()[0].seq
notify({ kind: 'success', message: 'One' })
ck('the same message again is de-duplicated (refreshed in place, timer restarts via a new seq)', toastSnapshot().length === 4 && toastSnapshot()[0].message === 'One' && toastSnapshot()[0].seq > seqBefore)
dismiss(toastSnapshot()[0].id)
ck('dismiss marks the toast leaving first (exit motion), the queue is unchanged until it is gone', toastSnapshot()[0].leaving && toastSnapshot().length === 4)
await sleep(TOAST_EXIT_MS + 30)
ck('after the exit motion the queued fourth toast becomes visible', visibleToasts().map(t => t.message).join() === 'Two,Three,Four')
clearToasts()
const err = notify({ kind: 'error', message: 'Could not save' })
ck('an error is sticky by default (stays until dismissed or addressed)', toastSnapshot()[0].sticky === true)
ck('success and info are not sticky; a refusal can opt out of sticky', !notify({ kind: 'success', message: 'ok' }).startsWith('error') && toastSnapshot()[1].sticky === false && (notify({ kind: 'error', message: 'Refused', sticky: false }), toastSnapshot()[2].sticky === false))
notify({ id: err, kind: 'error', message: 'Could not save (again)' })
ck('an explicit id replaces the toast it names (no duplicate)', toastSnapshot().filter(t => t.id === err).length === 1 && toastSnapshot()[0].message === 'Could not save (again)')
clearToasts()

// ---------- reading: empty, corrupt, unavailable (STAB-003) ----------
const st = fakeStorage(), S = () => st
ck('nothing saved -> empty', readStored('k', S).status === 'empty')
st.map.set('k', '{"a":1}')
ck('valid JSON -> ok with the value', readStored('k', S).status === 'ok' && readStored('k', S).value.a === 1)
st.map.set('k', '{not json')
const bad = readStored('k', S)
ck('corrupt JSON is detected, with its raw bytes kept for quarantine', bad.status === 'corrupt' && bad.raw === '{not json')
ck('quarantine keeps the bytes under <key>|quarantine and clears the key (never a silent wipe)', quarantine('k', bad.raw, S) && st.map.get('k|quarantine') === '{not json' && !st.map.has('k'))
st.off = true
ck('storage disabled -> unavailable, no throw', readStored('k', S).status === 'unavailable')
st.off = false

// ---------- writing: quota exceeded -> in memory only, then recovery ----------
ck('failureOf: QuotaExceededError / code 22 -> quota; anything else -> unavailable', failureOf({ name: 'QuotaExceededError' }) === 'quota' && failureOf({ code: 22 }) === 'quota' && failureOf(new Error('x')) === 'unavailable')
st.quota = true
ck('a write under a full quota returns false (the caller must not claim "saved")', writeStored('workspace', 'ws', { a: 1 }, S) === false && !st.map.has('ws'))
ck('the store is marked "in memory only" (indicator) with the reason', healthSnapshot().workspace === 'quota')
const sticky = toastSnapshot().find(t => t.id === 'persist:workspace')
ck('a sticky error toast says changes are kept in memory only', !!sticky && sticky.kind === 'error' && sticky.sticky && /kept in memory only/.test(sticky.message), sticky)
writeStored('workspace', 'ws', { a: 2 }, S)
ck('a repeated failure does not add a second toast', toastSnapshot().filter(t => t.id === 'persist:workspace').length === 1)
confirmWrite(false, 'Product draft saved.')
ck('confirmWrite(false) never says saved: it says in memory only', toastSnapshot().some(t => /Product draft saved \(in memory only/.test(t.message)))
st.quota = false
ck('the next successful write stores the CURRENT value', writeStored('workspace', 'ws', { a: 3 }, S) && JSON.parse(st.map.get('ws')).a === 3)
await sleep(TOAST_EXIT_MS + 30)
ck('...clears the indicator, removes the sticky toast and says saving works again', !healthSnapshot().workspace && !toastSnapshot().some(t => t.id === 'persist:workspace') && toastSnapshot().some(t => /saving works again/.test(t.message)))
confirmWrite(true, 'Stock updated.')
ck('confirmWrite(true) -> success toast with the message', toastSnapshot().some(t => t.kind === 'success' && t.message === 'Stock updated.'))
st.off = true
ck('storage disabled on write -> unavailable reason', writeStored('companion', 'c', {}, S) === false && healthSnapshot().companion === 'unavailable')
st.off = false; writeStored('companion', 'c', {}, S)
clearToasts()

// ---------- keepValidSections: keep valid newer data, skip only what is invalid ----------
const EMPTY = { products: {}, scenes: {}, botFeedback: [], buyerCart: null, clockHours: 0 }
let k = keepValidSections({ products: { 'PRD-NEW-001': { id: 'PRD-NEW-001' }, BAD: 7 }, scenes: 'oops', botFeedback: [{ id: 1 }], buyerCart: [{ product: 'x' }], clockHours: 5, future: { x: 1 } }, EMPTY)
ck('valid sections and records kept (products entry, feedback, cart, clock, unknown newer section)', k.value.products['PRD-NEW-001'].id === 'PRD-NEW-001' && k.value.botFeedback.length === 1 && k.value.buyerCart.length === 1 && k.value.clockHours === 5 && k.value.future.x === 1, k.value)
ck('only the malformed parts are dropped and named (scenes section, one product entry)', !('BAD' in k.value.products) && JSON.stringify(k.value.scenes) === '{}' && k.dropped.join() === 'products.BAD,scenes', k.dropped)
k = keepValidSections([1, 2], EMPTY)
ck('a non-object saved value -> the empty state, reported as everything dropped', JSON.stringify(k.value) === JSON.stringify(EMPTY) && k.dropped[0] === 'everything')
ck('missing sections are filled from the empty state (an older saved shape still loads)', keepValidSections({ clockHours: 2 }, EMPTY).value.scenes !== undefined && keepValidSections({ clockHours: 2 }, EMPTY).dropped.length === 0)
const rid = reportRecovery('simulation', { skipped: 2 })
ck('reportRecovery: one sticky notice that says what was skipped and that everything else was kept', !!rid && /2 saved actions no longer apply/.test(toastSnapshot().find(t => t.id === rid).message) && /Everything else was kept/.test(toastSnapshot().find(t => t.id === rid).message))
ck('reportRecovery with nothing to report shows nothing', reportRecovery('simulation', {}) === null)
clearToasts()

// ---------- export: the in-memory contents, scoped ----------
registerSnapshot('simulation', () => [{ type: 'ADVANCE_TIME', minutes: 5 }]); registerSnapshot('workspace', () => ({ products: {} }))
const ex = sessionExport(['simulation'])
ck('sessionExport(scope) holds only the scoped stores, read from memory, labelled synthetic', Object.keys(ex.stores).join() === 'simulation' && ex.stores.simulation[0].minutes === 5 && /synthetic/.test(ex.note))

// ---------- stale simulation log: keep what still replays ----------
const cat = json('../../src/marketplace/data/catalogue.json'), ops = json('../../src/marketplace/data/operations.json')
const W = buildWorld(ops, cat), seed = seedState(ops)
const good = { type: 'ADVANCE_TIME', minutes: 5 }
ck('baseline: ADVANCE_TIME applies', apply(W, seed, good).ok)
const r = replay(W, seed, [good, { type: 'NO_SUCH_ACTION' }, 'garbage', null, good])
ck('a stale log keeps the actions that still apply (2) and skips only the others (3), where it used to discard the whole session', r.log.length === 2 && r.skipped === 3 && r.state.now === seed.now + 10, { kept: r.log.length, skipped: r.skipped, now: r.state.now - seed.now })

// ---------- Creator log: retired CRT/PRM actions never contaminate CRE data ----------
const FX = json('../../src/creator/data/fixtures.json')
const CW = worldFromMarketplace(cat, ops.team_members)
const fresh = () => seedAdmission(FX)
const retiredStart = { type: 'START', account: 'AC-CRT-01', display_name: 'Mekdes', handle: '@style.notes' }
ck('the retired-id rule matches CRT-nn, AC-CRT-nn, APP-CRT-nn and seed PRM-001..035, not CRE ids or authored PRM-036+', isRetiredAction(retiredStart) && isRetiredAction({ type: 'PIN', account: 'AC-CRE-01', promotion_id: 'PRM-003' }) && isRetiredAction({ x: 'APP-CRT-04' }) && !isRetiredAction({ type: 'PIN', account: 'AC-CRE-01', promotion_id: 'CRE-01-PR01' }) && !isRetiredAction({ promotion_id: 'PRM-036' }))
const contaminated = replayLog(fresh(), [retiredStart], CW)
ck('without the filter a retired START would create a Creator over the founder set (the contamination being prevented)', contaminated.state.creators.length === fresh().creators.length + 1, contaminated.state.creators.length)
const valid = { type: 'EDIT_PROFILE', account: 'AC-CRE-01', display_name: FX.creators?.[0]?.display_name ?? 'Amira', bio: 'New bio from this session' }
const vr = applyCreator(fresh(), valid, CW)
const rs = replaySaved(fresh(), [retiredStart, valid, { type: 'PIN', account: 'AC-CRE-01', promotion_id: 'PRM-007' }, 'junk'], CW)
ck('replaySaved drops and counts the retired actions (2), skips the non-action (1), keeps the valid CRE edit', rs.retired === 2 && vr.ok && rs.skipped === 1 && rs.log.length === 1 && rs.state.creators.length === fresh().creators.length, { retired: rs.retired, skipped: rs.skipped, kept: rs.log.length })
ck('no retired id survives in the replayed state', !/\bCRT-\d+|\bPRM-0(0[1-9]|[12]\d|3[0-5])\b/.test(JSON.stringify(rs.state.creators)))
ck('a malformed saved action is skipped, never fatal', (() => { try { return replayLog(fresh(), [{ type: 'PIN' }, { type: 'START' }], CW).log.length >= 0 } catch { return false } })())

console.log(`\n${pass} passed, ${fail} failed`)
process.exitCode = fail ? 1 : 0
