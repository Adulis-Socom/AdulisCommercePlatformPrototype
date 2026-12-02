// CRE-MOBILE-01 (Batch 29E): the Creator mode action layer, no browser. Promotion management (src/creator/promotions.ts: pin, unpin, pin order, withdraw,
// revalidate, archive, eligibility reasons), ownership and acting-context independence (CRE-02 Nahom = the Signal Room DS-19 Owner), suspended read-only,
// and the approved profile edits added to src/creator/admission.ts (bio, link/unlink, last verified identity). Founder package ids (PROTO-PRESENTATION-001).
// `node tests/unit/creator-mode.mjs`
import { readFileSync } from 'node:fs'
import { creatorOf, linksOf, seedAdmission, simulatedIdentities } from '../../src/creator/admission.ts'
import { applyCreator, pinned, profileOrder, statusOf } from '../../src/creator/promotions.ts'
import { canDecideConsent, creatorCan, worldFromMarketplace } from '../../src/creator/rules.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 400)}`); ok ? pass++ : fail++ }
const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
const FX = json('../../src/creator/data/fixtures.json')
const CAT = json('../../src/marketplace/data/catalogue.json'), OPS = json('../../src/marketplace/data/operations.json')
const W = worldFromMarketplace(CAT, OPS.team_members)
let s = seedAdmission(FX)
const log = []
const act = a => { const r = applyCreator(s, a, W); if (r.state !== s) log.push(a); s = r.state; return r }
const P = id => s.promotions.find(p => p.promotion_id === id)
const st = id => statusOf(s, W, P(id))
const order = c => pinned(s, c).map(p => `${p.promotion_id}:${p.pin_rank}`).join()
const AMIRA = 'AC-CRE-01', NAHOM = 'AC-DS-19-TM01'

// ---- seed: the canonical state reproduces every recorded state ----
ck('seed: statusOf reproduces all 35 recorded Promotion states', s.promotions.every(p => statusOf(s, W, p).state === p.state), s.promotions.filter(p => statusOf(s, W, p).state !== p.state).map(p => p.promotion_id))
ck('seed: CRE-01 pins only CRE-01-PR01 (rank 1)', order('CRE-01') === 'CRE-01-PR01:1', order('CRE-01'))

// ---- pins: append, move up, unpin compacts; only published, live states ----
let r = act({ type: 'PIN', account: AMIRA, promotion_id: 'CRE-01-PR06' })
ck('PIN appends at the end of the profile order', r.ok && order('CRE-01') === 'CRE-01-PR01:1,CRE-01-PR06:2', [r, order('CRE-01')])
r = act({ type: 'PIN', account: AMIRA, promotion_id: 'CRE-01-PR06' })
ck('PIN twice: ALREADY_PINNED', !r.ok && r.code === 'ALREADY_PINNED', r)
r = act({ type: 'PIN', account: AMIRA, promotion_id: 'CRE-01-PR02' })
r = act({ type: 'PIN_UP', account: AMIRA, promotion_id: 'CRE-01-PR02' })
ck('PIN_UP swaps with the one before', r.ok && order('CRE-01') === 'CRE-01-PR01:1,CRE-01-PR02:2,CRE-01-PR06:3', order('CRE-01'))
r = act({ type: 'PIN_UP', account: AMIRA, promotion_id: 'CRE-01-PR01' })
ck('PIN_UP on the first: ALREADY_FIRST', !r.ok && r.code === 'ALREADY_FIRST', r)
r = act({ type: 'UNPIN', account: AMIRA, promotion_id: 'CRE-01-PR01' })
ck('UNPIN compacts the remaining ranks to 1..n', r.ok && order('CRE-01') === 'CRE-01-PR02:1,CRE-01-PR06:2', order('CRE-01'))
ck('profile order: pinned eligible first (PR02, PR06), then other ACTIVE ones (PR01)', profileOrder(s, W, 'CRE-01').map(p => p.promotion_id).slice(0, 3).join() === 'CRE-01-PR02,CRE-01-PR06,CRE-01-PR01', profileOrder(s, W, 'CRE-01').map(p => p.promotion_id))
for (const [id, why] of [['CRE-01-PR07', 'expired'], ['CRE-01-PR08', 'draft'], ['CRE-01-PR04', 'waiting-for-Seller']]) {
  r = act({ type: 'PIN', account: AMIRA, promotion_id: id })
  ck(`PIN a ${why} Promotion: NOT_PINNABLE`, !r.ok && r.code === 'NOT_PINNABLE', r)
}

// ---- withdraw and explicit revalidation ----
r = act({ type: 'WITHDRAW', account: AMIRA, promotion_id: 'CRE-01-PR02' })
ck('WITHDRAW: PRIVATE with OWNER_WITHDRAWN, not public, pin kept', r.ok && st('CRE-01-PR02').state === 'PRIVATE' && st('CRE-01-PR02').reasons.join() === 'OWNER_WITHDRAWN' && !st('CRE-01-PR02').public && P('CRE-01-PR02').pin_rank === 1, st('CRE-01-PR02'))
ck('a withdrawn Promotion leaves the public profile order', !profileOrder(s, W, 'CRE-01').some(p => p.promotion_id === 'CRE-01-PR02'))
r = act({ type: 'WITHDRAW', account: AMIRA, promotion_id: 'CRE-01-PR02' })
ck('WITHDRAW twice: ALREADY_WITHDRAWN', !r.ok && r.code === 'ALREADY_WITHDRAWN', r)
r = act({ type: 'WITHDRAW', account: AMIRA, promotion_id: 'CRE-01-PR08' })
ck('WITHDRAW a draft: NOT_WITHDRAWABLE', !r.ok && r.code === 'NOT_WITHDRAWABLE', r)
r = act({ type: 'REPUBLISH', account: AMIRA, promotion_id: 'CRE-01-PR02' })
ck('REPUBLISH after every check passes: ACTIVE and public again', r.ok && st('CRE-01-PR02').state === 'ACTIVE' && st('CRE-01-PR02').public, [r, st('CRE-01-PR02')])
const before = s
r = act({ type: 'REPUBLISH', account: AMIRA, promotion_id: 'CRE-01-PR05' })
ck('REPUBLISH while a tagged Product is out of stock (CRE-QA-05): NOT_ELIGIBLE with the reason, nothing changes', !r.ok && r.code === 'NOT_ELIGIBLE' && /out of stock/.test(r.message) && s === before && st('CRE-01-PR05').reasons.includes('TARGET_OUT_OF_STOCK'), r)
r = act({ type: 'REPUBLISH', account: 'AC-CRE-05', promotion_id: 'CRE-05-PR04' })
ck('REPUBLISH while the linked Scene is Private (CRE-QA-06): NOT_ELIGIBLE although the Product has stock', !r.ok && r.code === 'NOT_ELIGIBLE' && st('CRE-05-PR04').reasons.includes('SCENE_PRIVATE') && !st('CRE-05-PR04').reasons.includes('TARGET_OUT_OF_STOCK'), r)
r = act({ type: 'REPUBLISH', account: AMIRA, promotion_id: 'CRE-01-PR01' })
ck('REPUBLISH an active Promotion: NOT_PRIVATE', !r.ok && r.code === 'NOT_PRIVATE', r)

// ---- archive ----
r = act({ type: 'ARCHIVE', account: AMIRA, promotion_id: 'CRE-01-PR04' })
ck('ARCHIVE a Promotion waiting for its Seller: ARCHIVED and the open request WITHDRAWN', r.ok && st('CRE-01-PR04').state === 'ARCHIVED' && s.consents.find(c => c.consent_id === 'CRE-01-PR04-CONSENT').status === 'WITHDRAWN', [r, s.consents.find(c => c.consent_id === 'CRE-01-PR04-CONSENT')])
r = act({ type: 'ARCHIVE', account: AMIRA, promotion_id: 'CRE-01-PR04' })
ck('ARCHIVE twice: ALREADY_ARCHIVED', !r.ok && r.code === 'ALREADY_ARCHIVED', r)
r = act({ type: 'ARCHIVE', account: AMIRA, promotion_id: 'CRE-01-PR06' })
ck('ARCHIVE a pinned Promotion: pin removed, ranks compacted', r.ok && P('CRE-01-PR06').pin_rank === null && order('CRE-01') === 'CRE-01-PR02:1', order('CRE-01'))
r = act({ type: 'PIN', account: AMIRA, promotion_id: 'CRE-99-PR01' })
ck('unknown Promotion: UNKNOWN_PROMOTION', !r.ok && r.code === 'UNKNOWN_PROMOTION', r)

// ---- ownership and acting-context independence ----
r = act({ type: 'PIN', account: NAHOM, promotion_id: 'CRE-01-PR01' })
ck('another Creator cannot manage a Promotion: NOT_OWNER', !r.ok && r.code === 'NOT_OWNER', r)
r = act({ type: 'WITHDRAW', account: 'AC-DS-19-TM02', promotion_id: 'CRE-02-PR01' })
ck('a DS-19 team member (not the Creator) cannot withdraw CRE-02 Promotions: NOT_OWNER', !r.ok && r.code === 'NOT_OWNER', r)
const nahom = creatorOf(s, NAHOM), tm01 = OPS.team_members.find(m => m.member_id === 'DS-19-TM01')
const selfConsent = s.consents.find(c => c.consent_id === 'CRE-02-PR01-CONSENT')
ck('CRE-02 in Creator context never decides a partnership (WRONG_CONTEXT), even its own Seller', creatorCan(NAHOM, nahom, 'DECIDE_PARTNERSHIP').code === 'WRONG_CONTEXT' && selfConsent.type === 'SELF_PROMOTION')
ck('the same Account decides DS-19 consents only in Seller context as Owner', canDecideConsent(tm01, 'SELLER', selfConsent) && !canDecideConsent(tm01, 'CREATOR', selfConsent))
r = act({ type: 'PIN', account: NAHOM, promotion_id: 'CRE-02-PR02' })
ck('CRE-02 manages its own Promotions in Creator context (PIN CRE-02-PR02 at 2)', r.ok && P('CRE-02-PR02').pin_rank === 2, r)

// ---- suspended read-only, pre-approval, closed ----
const frozen = s
r = act({ type: 'WITHDRAW', account: 'AC-CRE-08', promotion_id: 'CRE-08-PR01' })
ck('suspended Creator (CRE-08): CREATOR_SUSPENDED, no change', !r.ok && r.code === 'CREATOR_SUSPENDED' && s === frozen, r)
r = act({ type: 'EDIT_PROFILE', account: 'AC-CRE-08', display_name: creatorOf(s, 'AC-CRE-08').display_name, bio: 'x' })
ck('suspended Creator: profile edit refused', !r.ok && s === frozen, r)
ck('suspended Creator Promotion stays PRIVATE with CREATOR_INELIGIBLE', st('CRE-08-PR01').state === 'PRIVATE' && st('CRE-08-PR01').reasons.includes('CREATOR_INELIGIBLE'))
r = act({ type: 'ARCHIVE', account: 'AC-CRE-06', promotion_id: 'CRE-06-PR01' })
ck('pending-review Creator (CRE-06, exactly 25,000): CREATOR_NOT_APPROVED, cannot publish or archive', !r.ok && r.code === 'CREATOR_NOT_APPROVED', r)

// ---- approved profile edits (CPD-041 extended, CPD-043) ----
r = act({ type: 'EDIT_PROFILE', account: AMIRA, display_name: creatorOf(s, AMIRA).display_name, bio: 'New bio for testing.' })
ck('approved Creator edits the bio', r.ok && creatorOf(s, AMIRA).bio === 'New bio for testing.', r)
r = act({ type: 'EDIT_PROFILE', account: AMIRA, display_name: 'Someone Else', bio: 'x' })
ck('approved Creator name change: NAME_CHANGE_REVIEW', !r.ok && r.code === 'NAME_CHANGE_REVIEW' && creatorOf(s, AMIRA).display_name !== 'Someone Else', r)
r = act({ type: 'SUBMIT', account: AMIRA })
ck('approved Creator still cannot resubmit: ALREADY_APPROVED', !r.ok && r.code === 'ALREADY_APPROVED', r)
r = act({ type: 'UNLINK', account: NAHOM, link_id: 'CRE-02-INSTAGRAM' })
ck('approved Creator with two verified identities may disconnect one', r.ok && linksOf(s, 'CRE-02').find(l => l.link_id === 'CRE-02-INSTAGRAM').status === 'REVOKED', r)
r = act({ type: 'UNLINK', account: NAHOM, link_id: 'CRE-02-TIKTOK' })
ck('approved Creator cannot disconnect the last verified identity: LAST_VERIFIED_IDENTITY', !r.ok && r.code === 'LAST_VERIFIED_IDENTITY', r)
const tt = simulatedIdentities(NAHOM, '@nahom-creator-demo', 'TIKTOK')
r = act({ type: 'LINK', account: NAHOM, provider: 'TIKTOK', subject: tt[2].subject, handle: tt[2].handle, followers: tt[2].followers })
ck('approved Creator LINK still refuses a cross-Account collision (the CRE-03 TikTok identity)', !r.ok && r.code === 'SOCIAL_IDENTITY_CONFLICT', r)
r = act({ type: 'LINK', account: NAHOM, provider: 'TIKTOK', subject: tt[0].subject, handle: tt[0].handle, followers: tt[0].followers })
ck('approved Creator connects another simulated identity', r.ok && linksOf(s, 'CRE-02').filter(l => l.status === 'VERIFIED').length === 2, r)
r = act({ type: 'UNLINK', account: NAHOM, link_id: 'CRE-02-TIKTOK' })
ck('with another verified identity, the old one disconnects', r.ok && linksOf(s, 'CRE-02').find(l => l.link_id === 'CRE-02-TIKTOK').status === 'REVOKED', r)
r = act({ type: 'CLOSE', account: AMIRA })
r = act({ type: 'PIN', account: AMIRA, promotion_id: 'CRE-01-PR01' })
ck('closed Creator: CREATOR_CLOSED', !r.ok && r.code === 'CREATOR_CLOSED', r)

// ---- replay determinism (the store keeps only this log) ----
let replay = seedAdmission(FX)
for (const a of log) replay = applyCreator(replay, a, W).state
ck(`replaying the ${log.length}-action log reproduces the state exactly`, JSON.stringify(replay) === JSON.stringify(s))

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
