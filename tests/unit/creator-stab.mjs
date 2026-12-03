// PROTO-STABILIZATION-001 Batch S1: STAB-001 (Creator partnership authority read from the CURRENT World: membership standing, Seller lifecycle, Owner
// scope; Seller and Creator authority independent for Nahom / DS-19) and STAB-002 (Creator handle integrity on create AND edit, retired aliases, stable ids,
// replay), plus the minimal Buyer identities of the fixture Creator Accounts. Pure: the action layer through applyCreator, no browser.
// `node tests/unit/creator-stab.mjs`
import { readFileSync } from 'node:fs'
import { buyerAccount, seedAdmission } from '../../src/creator/admission.ts'
import { applyCreator, replayLog, statusOf } from '../../src/creator/promotions.ts'
import { creatorCan, sellerAuthority, worldFromMarketplace } from '../../src/creator/rules.ts'
import { handleProblem, handleSlug, normalizeHandle, RESERVED_HANDLES } from '../../src/creator/handles.ts'
import { creatorBySlug, publicPromotion } from '../../src/creator/discovery.ts'
import { CREATOR_ACCOUNT_BUYERS, CREATOR_ACCOUNT_BUYER_IDS, accountBuyerId } from '../../src/creator/accounts.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 400)}`); ok ? pass++ : fail++ }
const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
const FX = json('../../src/creator/data/fixtures.json')
const CAT = json('../../src/marketplace/data/catalogue.json'), OPS = json('../../src/marketplace/data/operations.json')
const W = worldFromMarketplace(CAT, OPS.team_members)
/** A World where one Seller's lifecycle or one member's standing has changed (the effective state a session or an Operator decision would produce). */
const worldWith = ({ seller, lifecycle, member, status } = {}) => worldFromMarketplace(
  { ...CAT, sellers: CAT.sellers.map(s => (s.seller_id === seller ? { ...s, lifecycle } : s)) },
  OPS.team_members.map(m => (m.member_id === member ? { ...m, membership_status: status } : m)),
)
const fresh = () => seedAdmission(FX)
const REQ = 'CRE-01-PR04-CONSENT' // REQUESTED, DS-07 (Owner DS-07-TM01)
const decide = (s, w, member, extra = {}) => applyCreator(s, { type: 'DECIDE_CONSENT', member, context: 'SELLER', consent_id: REQ, decision: 'APPROVE', reason: '', ...extra }, w)

// ---------- STAB-001: who may decide, read from the current World ----------
let s = fresh()
ck('baseline: the DS-07 Owner may decide its request (sellerAuthority null)', sellerAuthority(W, 'DS-07-TM01', 'SELLER', 'DS-07') === null)
let r = decide(s, W, 'DS-01-TM01')
ck('wrong Seller scope: another Seller\'s Owner is refused (NOT_OWNER), nothing changes', !r.ok && r.code === 'NOT_OWNER' && r.state === s)
r = decide(s, W, 'DS-01-TM02')
ck('a non-Owner team member is refused (Owner-only, provisional)', !r.ok && r.code === 'NOT_OWNER')
r = applyCreator(s, { type: 'DECIDE_CONSENT', member: 'DS-07-TM01', context: 'CREATOR', consent_id: REQ, decision: 'APPROVE', reason: '' }, W)
ck('Creator context is refused (WRONG_CONTEXT)', !r.ok && r.code === 'WRONG_CONTEXT')
const ownerOff = worldWith({ member: 'DS-07-TM01', status: 'SUSPENDED' })
r = decide(s, ownerOff, 'DS-07-TM01')
ck('the Owner\'s membership suspended in the current World: refused (MEMBERSHIP_INACTIVE), nothing changes', !r.ok && r.code === 'MEMBERSHIP_INACTIVE' && r.state === s, r)
ck('revoked membership: refused too', sellerAuthority(worldWith({ member: 'DS-07-TM01', status: 'REVOKED' }), 'DS-07-TM01', 'SELLER', 'DS-07') === 'MEMBERSHIP_INACTIVE')
ck('revoked / suspended team members of the dataset never decide', ['DS-04-TM09', 'DS-23-TM02'].every(m => sellerAuthority(W, m, 'SELLER', m.slice(0, 5)) === 'NOT_OWNER'))
const sellerOff = worldWith({ seller: 'DS-07', lifecycle: 'SUSPENDED' })
r = decide(s, sellerOff, 'DS-07-TM01')
ck('Seller suspended in the current World: its Owner cannot decide (SELLER_NOT_ACTIVE)', !r.ok && r.code === 'SELLER_NOT_ACTIVE' && r.state === s, r)
ck('the suspended dataset Seller DS-23 is read-only for its Owner', sellerAuthority(W, 'DS-23-TM01', 'SELLER', 'DS-23') === 'SELLER_NOT_ACTIVE')
// the same request decided after the Seller is active again (cross-surface: the store reads the World at action time)
r = decide(s, W, 'DS-07-TM01')
ck('Seller active again: the Owner approves; the consent records actor and Seller context', r.ok && r.state.consents.find(c => c.consent_id === REQ).decision_actor === 'DS-07-TM01')
s = r.state
r = decide(s, W, 'DS-07-TM01', { decision: 'DECLINE' })
ck('stale action: deciding the same request again is refused (NOT_REQUESTED)', !r.ok && r.code === 'NOT_REQUESTED')
const promo = s.promotions.find(p => p.promotion_id === 'CRE-01-PR04')
ck('effective eligibility: the Promotion published under DS-07 goes Private when DS-07 is suspended (SELLER_INELIGIBLE)', statusOf(s, sellerOff, promo).reasons.includes('SELLER_INELIGIBLE') && !statusOf(s, sellerOff, promo).public)
r = applyCreator(s, { type: 'REQUEST_REVOCATION', member: 'DS-07-TM01', context: 'SELLER', consent_id: REQ, reason: 'Ended' }, sellerOff)
ck('revocation request by the Owner of a suspended Seller: refused', !r.ok && r.code === 'SELLER_NOT_ACTIVE')
r = applyCreator(s, { type: 'REQUEST_REVOCATION', member: 'DS-07-TM01', context: 'SELLER', consent_id: REQ, reason: 'Ended' }, ownerOff)
ck('revocation request by a suspended Owner membership: refused', !r.ok && r.code === 'MEMBERSHIP_INACTIVE')
const s0 = fresh()
r = applyCreator(s0, { type: 'REQUEST_REVOCATION', member: 'DS-17-TM01', context: 'SELLER', consent_id: 'CRE-02-PR06-CONSENT', reason: 'x' }, W)
ck('revoked consent: cannot be revoked again (NOT_APPROVED)', !r.ok && r.code === 'NOT_APPROVED')
r = applyCreator(s0, { type: 'DECIDE_CONSENT', member: 'DS-17-TM01', context: 'SELLER', consent_id: 'CRE-02-PR06-CONSENT', decision: 'APPROVE', reason: '' }, W)
ck('revoked consent: cannot be re-approved (NOT_REQUESTED)', !r.ok && r.code === 'NOT_REQUESTED')
r = applyCreator(s0, { type: 'WITHDRAW_REQUEST', account: 'AC-CRE-01', promotion_id: 'CRE-01-PR04' }, W)
ck('Creator withdrew the request; a Seller decision afterwards is stale (NOT_REQUESTED)', r.ok && decide(r.state, W, 'DS-07-TM01').code === 'NOT_REQUESTED')
r = applyCreator(s0, { type: 'REPORT', role: 'SELLER', actor: 'DS-01-TM01', context: 'SELLER', target_type: 'PROMOTION', target_id: 'CRE-01-PR06', reason: 'UNAUTHORIZED_BUSINESS_CONTACT' }, worldWith({ member: 'DS-01-TM01', status: 'SUSPENDED' }))
ck('a business complaint from a suspended Owner membership is refused', !r.ok && r.code === 'MEMBERSHIP_INACTIVE')
// Nahom: one Account, two independent authorities
const nahom = s0.creators.find(c => c.creator_id === 'CRE-02')
ck('Nahom (AC-DS-19-TM01) is the DS-19 Owner in Seller context', sellerAuthority(W, 'DS-19-TM01', 'SELLER', 'DS-19') === null)
ck('Nahom never decides a partnership from Creator mode', creatorCan('AC-DS-19-TM01', nahom, 'DECIDE_PARTNERSHIP').code === 'WRONG_CONTEXT')
ck('a suspended Creator profile does not touch his Seller authority', sellerAuthority(W, 'DS-19-TM01', 'SELLER', 'DS-19') === null && creatorCan('AC-DS-19-TM01', { ...nahom, state: 'SUSPENDED' }, 'PUBLISH_PROMOTION').code === 'CREATOR_SUSPENDED')
ck('a suspended Seller does not touch his Creator authority', creatorCan('AC-DS-19-TM01', nahom, 'PUBLISH_PROMOTION').allowed && sellerAuthority(worldWith({ seller: 'DS-19', lifecycle: 'SUSPENDED' }), 'DS-19-TM01', 'SELLER', 'DS-19') === 'SELLER_NOT_ACTIVE')

// ---------- STAB-002: handles ----------
ck('normalize: trim, one @, lower case', normalizeHandle('  @@Amira.Style ') === '@amira.style')
ck('canonical slug: separators collapse to -', handleSlug('@Amira_Creator.Demo') === 'amira-creator-demo')
s = fresh()
const P = (h, id) => handleProblem(s, h, id)?.code ?? null
ck('empty is refused', P('  @ ') === 'HANDLE_EMPTY')
ck('length 3..30', P('@ab') === 'HANDLE_LENGTH' && P(`@${'a'.repeat(31)}`) === 'HANDLE_LENGTH' && P('@abc') === null)
ck('format: no spaces, doubled, leading or trailing separators, no symbols', ['@a b c', '@ab..cd', '@.abc', '@abc-', '@ab$c', '@émile'].every(h => P(h) === 'HANDLE_FORMAT'))
ck('reserved route and platform words are refused', ['@Search', '@adulis', '@creator', '@seller', '@support'].every(h => P(h) === 'HANDLE_RESERVED') && RESERVED_HANDLES.has('promotion'))
ck('taken, case-insensitive', P('@AMIRA-CREATOR-DEMO') === 'HANDLE_TAKEN')
ck('taken by canonical slug (other separators)', P('@amira_creator.demo') === 'HANDLE_TAKEN')
ck('the Creator\'s own unchanged handle is allowed', P('@Amira-Creator-Demo', 'CRE-01') === null)
ck('a closed or suspended Creator\'s handle is never reusable', P('@elias-creator-demo') === 'HANDLE_TAKEN')
r = applyCreator(s, { type: 'START', account: 'AC-BY-05', display_name: 'Liya', handle: '@Selam_Creator_Demo' }, W)
ck('START (create) enforces uniqueness too: refused, no profile created', !r.ok && r.code === 'HANDLE_TAKEN' && r.state.creators.length === s.creators.length)
r = applyCreator(s, { type: 'START', account: 'AC-BY-05', display_name: 'Liya', handle: '@search' }, W)
ck('START refuses a reserved word', !r.ok && r.code === 'HANDLE_RESERVED')
r = applyCreator(s, { type: 'START', account: 'AC-BY-05', display_name: 'Liya', handle: '  @LiyaDemo ' }, W)
ck('START stores the normalized handle and canonical slug', r.ok && r.state.creators.at(-1).handle === '@liyademo' && r.state.creators.at(-1).public_slug === 'liyademo')

const log = []
const act = a => { const x = applyCreator(s, a, W); if (x.state !== s) log.push(a); s = x.state; return x }
const amiraBefore = { promos: s.promotions.filter(p => p.creator_id === 'CRE-01').map(p => p.public_slug).join(), consents: s.consents.filter(c => c.creator_id === 'CRE-01').length, account: s.creators[0].account_id }
r = act({ type: 'SET_HANDLE', account: 'AC-CRE-01', handle: '@amira-creator-demo' })
ck('unchanged handle: accepted as no change, state untouched, nothing logged', r.ok && r.code === 'NO_CHANGE' && log.length === 0)
r = act({ type: 'SET_HANDLE', account: 'AC-CRE-01', handle: '@Selam-Creator-Demo' })
ck('edit enforces uniqueness (another Creator\'s handle)', !r.ok && r.code === 'HANDLE_TAKEN')
r = act({ type: 'SET_HANDLE', account: 'AC-CRE-01', handle: '@Amira.Style' })
const amira = s.creators.find(c => c.creator_id === 'CRE-01')
ck('SET_HANDLE: approved Creator changes the handle; id and Account stay', r.ok && amira.handle === '@amira.style' && amira.public_slug === 'amira-style' && amira.account_id === amiraBefore.account)
ck('the old handle is kept as an alias of the same Creator', s.aliases.some(a => a.creator_id === 'CRE-01' && a.old_handle === '@amira-creator-demo'))
ck('old and new slugs both resolve to the same public Creator', creatorBySlug(s, 'amira-creator-demo')?.creator_id === 'CRE-01' && creatorBySlug(s, 'amira-style')?.creator_id === 'CRE-01')
ck('Promotion slugs, consents and ids are untouched', s.promotions.filter(p => p.creator_id === 'CRE-01').map(p => p.public_slug).join() === amiraBefore.promos && s.consents.filter(c => c.creator_id === 'CRE-01').length === amiraBefore.consents)
ck('a public Promotion still resolves with its Creator after the change', publicPromotion(s, W, 'CRE-01-PR01')?.creator.handle === '@amira.style')
r = act({ type: 'SET_HANDLE', account: 'AC-CRE-03', handle: '@amira-creator-demo' })
ck('a retired handle is never given to another Creator (HANDLE_RETIRED)', !r.ok && r.code === 'HANDLE_RETIRED')
r = applyCreator(s, { type: 'START', account: 'AC-BY-06', display_name: 'Dawit', handle: '@amira_creator_demo' }, W)
ck('nor to a new applicant, by any spelling of the slug', !r.ok && r.code === 'HANDLE_RETIRED')
r = act({ type: 'SET_HANDLE', account: 'AC-CRE-01', handle: '@x y' })
ck('invalid input on edit is refused in the action layer', !r.ok && r.code === 'HANDLE_FORMAT')
r = act({ type: 'SET_HANDLE', account: 'AC-CRE-06', handle: '@mikael.new' })
ck('a pending application cannot change while under review', !r.ok && r.code === 'UNDER_REVIEW')
r = act({ type: 'SET_HANDLE', account: 'AC-CRE-08', handle: '@elias.new' })
ck('a suspended Creator cannot change the handle', !r.ok)
r = act({ type: 'SET_HANDLE', account: 'AC-CRE-07', handle: '@ruth.notes' })
ck('needs-information applicant may change the handle', r.ok && s.creators.find(c => c.creator_id === 'CRE-07').public_slug === 'ruth-notes')
ck('a non-public Creator is not reachable by its old or new slug', !creatorBySlug(s, 'ruth-creator-demo') && !creatorBySlug(s, 'ruth-notes'))
r = act({ type: 'SET_HANDLE', account: 'AC-CRE-01', handle: '@amira-creator-demo' })
ck('a Creator may take back its own retired handle; that alias is dropped, the other kept', r.ok && s.creators[0].public_slug === 'amira-creator-demo' && !s.aliases.some(a => a.creator_id === 'CRE-01' && handleSlug(a.old_handle) === 'amira-creator-demo') && creatorBySlug(s, 'amira-style')?.creator_id === 'CRE-01')
const re = replayLog(fresh(), log, W)
ck('replay of the session log reproduces handles and aliases exactly', JSON.stringify(re.state.creators) === JSON.stringify(s.creators) && JSON.stringify(re.state.aliases) === JSON.stringify(s.aliases) && re.log.length === log.length)
const susp = { ...s, creators: s.creators.map(c => (c.creator_id === 'CRE-01' ? { ...c, state: 'SUSPENDED' } : c)) }
ck('aliases follow visibility: a suspended Creator resolves by neither slug', !creatorBySlug(susp, 'amira-style') && !creatorBySlug(susp, 'amira-creator-demo'))

// ---------- the fixture Creator Accounts' minimal Buyer identities ----------
ck('all 8 fixture Creator Accounts have a Buyer-app identity', CREATOR_ACCOUNT_BUYER_IDS.length === 8 && FX.creators.every(c => buyerAccount(accountBuyerId(c.account_id)) === c.account_id))
ck('only a name: no purchases, area, phone, follows or handle invented', Object.values(CREATOR_ACCOUNT_BUYERS).every(b => JSON.stringify(Object.keys(b).sort()) === '["name","primary"]' && b.primary === false))
ck('never merged with a marketplace Buyer (no id overlap)', CREATOR_ACCOUNT_BUYER_IDS.every(id => !OPS.buyers.some(b => b.buyer_id === id)))
ck('Mikael (pending) and Ruth (needs information) included; Nahom keeps his one Seller Owner Account', ['CRE-06', 'CRE-07', 'DS-19-TM01'].every(id => CREATOR_ACCOUNT_BUYER_IDS.includes(id)))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
