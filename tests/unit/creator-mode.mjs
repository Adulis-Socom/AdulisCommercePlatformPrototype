// CRE-MOBILE-01 (Batch 29E): the Creator mode action layer, no browser. Promotion management (src/creator/promotions.ts: pin, unpin, pin order, withdraw,
// revalidate, archive, eligibility reasons), ownership and acting-context independence (CRT-02 = the DS-14 Owner), suspended read-only, and the approved
// profile edits added to src/creator/admission.ts (bio, link/unlink, last verified identity). `node tests/unit/creator-mode.mjs`
import { readFileSync } from 'node:fs'
import { creatorOf, linksOf, seedAdmission, simulatedIdentities } from '../../src/creator/admission.ts'
import { applyCreator, pinned, profileOrder, statusOf } from '../../src/creator/promotions.ts'
import { canDecideConsent, creatorCan, worldFromMarketplace } from '../../src/creator/rules.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 400)}`); ok ? pass++ : fail++ }
const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
const FX = json('../../docs/references/creator/Adulis_Creator_Demo_Fixtures.json')
const CAT = json('../../src/marketplace/data/catalogue.json'), OPS = json('../../src/marketplace/data/operations.json')
const W = worldFromMarketplace(CAT, OPS.team_members)
let s = seedAdmission(FX)
const log = []
const act = a => { const r = applyCreator(s, a, W); if (r.state !== s) log.push(a); s = r.state; return r }
const P = id => s.promotions.find(p => p.promotion_id === id)
const st = id => statusOf(s, W, P(id))
const order = c => pinned(s, c).map(p => `${p.promotion_id}:${p.pin_rank}`).join()
const MEKDES = 'AC-CRT-01', BINIAM = 'AC-DS-14-TM01'

// ---- seed: the canonical state reproduces every recorded state ----
ck('seed: statusOf reproduces all 35 recorded Promotion states', s.promotions.every(p => statusOf(s, W, p).state === p.state), s.promotions.filter(p => statusOf(s, W, p).state !== p.state).map(p => p.promotion_id))
ck('seed: CRT-01 pins PRM-001, PRM-002', order('CRT-01') === 'PRM-001:1,PRM-002:2', order('CRT-01'))

// ---- pins: append, move up, unpin compacts; only published, live states ----
let r = act({ type: 'PIN', account: MEKDES, promotion_id: 'PRM-009' })
ck('PIN appends at the end of the profile order', r.ok && order('CRT-01') === 'PRM-001:1,PRM-002:2,PRM-009:3', [r, order('CRT-01')])
r = act({ type: 'PIN', account: MEKDES, promotion_id: 'PRM-009' })
ck('PIN twice: ALREADY_PINNED', !r.ok && r.code === 'ALREADY_PINNED', r)
r = act({ type: 'PIN_UP', account: MEKDES, promotion_id: 'PRM-009' })
ck('PIN_UP swaps with the one before', r.ok && order('CRT-01') === 'PRM-001:1,PRM-009:2,PRM-002:3', order('CRT-01'))
r = act({ type: 'PIN_UP', account: MEKDES, promotion_id: 'PRM-001' })
ck('PIN_UP on the first: ALREADY_FIRST', !r.ok && r.code === 'ALREADY_FIRST', r)
r = act({ type: 'UNPIN', account: MEKDES, promotion_id: 'PRM-001' })
ck('UNPIN compacts the remaining ranks to 1..n', r.ok && order('CRT-01') === 'PRM-009:1,PRM-002:2', order('CRT-01'))
ck('profile order: pinned eligible first (PRM-009, PRM-002), then other ACTIVE ones', profileOrder(s, W, 'CRT-01').map(p => p.promotion_id).slice(0, 3).join() === 'PRM-009,PRM-002,PRM-001', profileOrder(s, W, 'CRT-01').map(p => p.promotion_id))
for (const [id, why] of [['PRM-005', 'expired'], ['PRM-010', 'archived'], ['PRM-007', 'draft'], ['PRM-021', 'restricted']]) {
  const acc = P(id).creator_id === 'CRT-01' ? MEKDES : 'AC-CRT-03'
  r = act({ type: 'PIN', account: acc, promotion_id: id })
  ck(`PIN a ${why} Promotion: NOT_PINNABLE`, !r.ok && r.code === 'NOT_PINNABLE', r)
}

// ---- withdraw and explicit revalidation ----
r = act({ type: 'WITHDRAW', account: MEKDES, promotion_id: 'PRM-002' })
ck('WITHDRAW: PRIVATE with OWNER_WITHDRAWN, not public, pin kept', r.ok && st('PRM-002').state === 'PRIVATE' && st('PRM-002').reasons.join() === 'OWNER_WITHDRAWN' && !st('PRM-002').public && P('PRM-002').pin_rank === 2, st('PRM-002'))
ck('a withdrawn Promotion leaves the public profile order', !profileOrder(s, W, 'CRT-01').some(p => p.promotion_id === 'PRM-002'))
r = act({ type: 'WITHDRAW', account: MEKDES, promotion_id: 'PRM-002' })
ck('WITHDRAW twice: ALREADY_WITHDRAWN', !r.ok && r.code === 'ALREADY_WITHDRAWN', r)
r = act({ type: 'WITHDRAW', account: MEKDES, promotion_id: 'PRM-007' })
ck('WITHDRAW a draft: NOT_WITHDRAWABLE', !r.ok && r.code === 'NOT_WITHDRAWABLE', r)
r = act({ type: 'REPUBLISH', account: MEKDES, promotion_id: 'PRM-002' })
ck('REPUBLISH after every check passes: ACTIVE and public again', r.ok && st('PRM-002').state === 'ACTIVE' && st('PRM-002').public, [r, st('PRM-002')])
const before = s
r = act({ type: 'REPUBLISH', account: MEKDES, promotion_id: 'PRM-004' })
ck('REPUBLISH while a tagged Product is out of stock: NOT_ELIGIBLE with the reason, nothing changes', !r.ok && r.code === 'NOT_ELIGIBLE' && /out of stock/.test(r.message) && s === before && st('PRM-004').reasons.includes('TARGET_OUT_OF_STOCK'), r)
r = act({ type: 'REPUBLISH', account: MEKDES, promotion_id: 'PRM-001' })
ck('REPUBLISH an active Promotion: NOT_PRIVATE', !r.ok && r.code === 'NOT_PRIVATE', r)
r = act({ type: 'REPUBLISH', account: 'AC-CRT-04', promotion_id: 'PRM-029' })
ck('REPUBLISH the fixture withdrawal PRM-029 (eligible): ACTIVE', r.ok && st('PRM-029').state === 'ACTIVE', [r, st('PRM-029')])

// ---- archive ----
r = act({ type: 'ARCHIVE', account: MEKDES, promotion_id: 'PRM-006' })
ck('ARCHIVE a Promotion waiting for its Seller: ARCHIVED and the open request WITHDRAWN', r.ok && st('PRM-006').state === 'ARCHIVED' && s.consents.find(c => c.consent_id === 'CON-PRM-006-1').status === 'WITHDRAWN', [r, s.consents.find(c => c.consent_id === 'CON-PRM-006-1')])
r = act({ type: 'ARCHIVE', account: MEKDES, promotion_id: 'PRM-006' })
ck('ARCHIVE twice: ALREADY_ARCHIVED', !r.ok && r.code === 'ALREADY_ARCHIVED', r)
r = act({ type: 'ARCHIVE', account: MEKDES, promotion_id: 'PRM-009' })
ck('ARCHIVE a pinned Promotion: pin removed, ranks compacted', r.ok && P('PRM-009').pin_rank === null && order('CRT-01') === 'PRM-002:1', order('CRT-01'))
r = act({ type: 'ARCHIVE', account: 'AC-CRT-03', promotion_id: 'PRM-021' })
ck('ARCHIVE a Restricted Promotion: refused (moderation cannot be self-hidden)', !r.ok && r.code === 'RESTRICTED' && st('PRM-021').state === 'RESTRICTED', r)
r = act({ type: 'PIN', account: MEKDES, promotion_id: 'PRM-999' })
ck('unknown Promotion: UNKNOWN_PROMOTION', !r.ok && r.code === 'UNKNOWN_PROMOTION', r)

// ---- ownership and acting-context independence ----
r = act({ type: 'PIN', account: BINIAM, promotion_id: 'PRM-001' })
ck('another Creator cannot manage a Promotion: NOT_OWNER', !r.ok && r.code === 'NOT_OWNER', r)
r = act({ type: 'WITHDRAW', account: 'AC-DS-14-TM02', promotion_id: 'PRM-011' })
ck('a DS-14 team member (not the Creator) cannot withdraw CRT-02 Promotions: NOT_OWNER', !r.ok && r.code === 'NOT_OWNER', r)
const crt02 = creatorOf(s, BINIAM), tm01 = OPS.team_members.find(m => m.member_id === 'DS-14-TM01')
const selfConsent = s.consents.find(c => c.consent_id === 'CON-PRM-011-1')
ck('CRT-02 in Creator context never decides a partnership (WRONG_CONTEXT), even its own Seller', creatorCan(BINIAM, crt02, 'DECIDE_PARTNERSHIP').code === 'WRONG_CONTEXT')
ck('the same Account decides DS-14 consents only in Seller context as Owner', canDecideConsent(tm01, 'SELLER', selfConsent) && !canDecideConsent(tm01, 'CREATOR', selfConsent))
r = act({ type: 'PIN', account: BINIAM, promotion_id: 'PRM-013' })
ck('CRT-02 manages its own Promotions in Creator context (PIN PRM-013 at 3)', r.ok && P('PRM-013').pin_rank === 3, r)

// ---- suspended read-only, pre-approval, closed ----
const frozen = s
r = act({ type: 'WITHDRAW', account: 'AC-CRT-08', promotion_id: 'PRM-035' })
ck('suspended Creator: CREATOR_SUSPENDED, no change', !r.ok && r.code === 'CREATOR_SUSPENDED' && s === frozen, r)
r = act({ type: 'EDIT_PROFILE', account: 'AC-CRT-08', display_name: creatorOf(s, 'AC-CRT-08').display_name, bio: 'x' })
ck('suspended Creator: profile edit refused', !r.ok && s === frozen, r)
ck('suspended Creator Promotion stays PRIVATE with CREATOR_INELIGIBLE', st('PRM-035').state === 'PRIVATE' && st('PRM-035').reasons.includes('CREATOR_INELIGIBLE'))
r = act({ type: 'ARCHIVE', account: 'AC-CRT-05', promotion_id: 'PRM-034' })
ck('pending-review Creator: CREATOR_NOT_APPROVED', !r.ok && r.code === 'CREATOR_NOT_APPROVED', r)

// ---- approved profile edits (CPD-041 extended, CPD-043) ----
r = act({ type: 'EDIT_PROFILE', account: MEKDES, display_name: creatorOf(s, MEKDES).display_name, bio: 'New bio for testing.' })
ck('approved Creator edits the bio', r.ok && creatorOf(s, MEKDES).bio === 'New bio for testing.', r)
r = act({ type: 'EDIT_PROFILE', account: MEKDES, display_name: 'Someone Else', bio: 'x' })
ck('approved Creator name change: NAME_CHANGE_REVIEW', !r.ok && r.code === 'NAME_CHANGE_REVIEW' && creatorOf(s, MEKDES).display_name !== 'Someone Else', r)
r = act({ type: 'SUBMIT', account: MEKDES })
ck('approved Creator still cannot resubmit: ALREADY_APPROVED', !r.ok && r.code === 'ALREADY_APPROVED', r)
const only = linksOf(s, 'CRT-02').find(l => l.status === 'VERIFIED')
r = act({ type: 'UNLINK', account: BINIAM, link_id: only.link_id })
ck('approved Creator cannot disconnect the last verified identity: LAST_VERIFIED_IDENTITY', !r.ok && r.code === 'LAST_VERIFIED_IDENTITY', r)
const tt = simulatedIdentities(BINIAM, '@curldiary.demo', 'TIKTOK')
r = act({ type: 'LINK', account: BINIAM, provider: 'TIKTOK', subject: tt[2].subject, handle: tt[2].handle, followers: tt[2].followers })
ck('approved Creator LINK still refuses a cross-Account collision', !r.ok && r.code === 'SOCIAL_IDENTITY_CONFLICT', r)
r = act({ type: 'LINK', account: BINIAM, provider: 'TIKTOK', subject: tt[0].subject, handle: tt[0].handle, followers: tt[0].followers })
ck('approved Creator connects another simulated identity', r.ok && linksOf(s, 'CRT-02').filter(l => l.status === 'VERIFIED').length === 2, r)
r = act({ type: 'UNLINK', account: BINIAM, link_id: only.link_id })
ck('with another verified identity, the old one disconnects', r.ok && linksOf(s, 'CRT-02').find(l => l.link_id === only.link_id).status === 'REVOKED', r)
r = act({ type: 'CLOSE', account: MEKDES })
r = act({ type: 'PIN', account: MEKDES, promotion_id: 'PRM-001' })
ck('closed Creator: CREATOR_CLOSED', !r.ok && r.code === 'CREATOR_CLOSED', r)

// ---- replay determinism (the store keeps only this log) ----
let replay = seedAdmission(FX)
for (const a of log) replay = applyCreator(replay, a, W).state
ck(`replaying the ${log.length}-action log reproduces the state exactly`, JSON.stringify(replay) === JSON.stringify(s))

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
