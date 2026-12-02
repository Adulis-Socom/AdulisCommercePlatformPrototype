// PROM-001 / PROM-003 (Batch 29F, part 1): Creator Promotion authoring and the publication lifecycle, no browser (src/creator/authoring.ts through the
// store's single entry point applyCreator). Registered and external drafts, structural refusals (mixed Sellers, zero targets, registered keys in an
// external reference, unsafe links, wrong provider), permanent = null expiry, Seller consent (Owner in Seller context only), copy-only vs material
// revisions, strict suppression on stock-out / Private Scene with no automatic resurrection, expiry, the monthly external contact limit and the audited
// Operator correction. The marketplace facts are a mutable copy of the generated catalogue passed through the same World the store uses.
// `node tests/unit/creator-authoring.mjs`
import { readFileSync } from 'node:fs'
import { seedAdmission } from '../../src/creator/admission.ts'
import { applyCreator, statusOf } from '../../src/creator/promotions.ts'
import { draftOf, draftProblems, suppressions } from '../../src/creator/authoring.ts'
import { revisionHash, sourceUrlOk, worldFromMarketplace } from '../../src/creator/rules.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 500)}`); ok ? pass++ : fail++ }
const json = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
const FX = json('../../src/creator/data/fixtures.json')
const CAT = json('../../src/marketplace/data/catalogue.json'), OPS = json('../../src/marketplace/data/operations.json')
let cat = structuredClone(CAT)
let W = worldFromMarketplace(cat, OPS.team_members)
const edit = fn => { fn(cat); W = worldFromMarketplace(cat, OPS.team_members) } // a Seller edit of the effective facts
let s = seedAdmission(FX)
const act = a => { const r = applyCreator(s, a, W); s = r.state; return r }
const P = id => s.promotions.find(p => p.promotion_id === id)
const st = id => statusOf(s, W, P(id))
const revs = id => s.revisions.filter(r => r.promotion_id === id)
const MEKDES = 'AC-CRE-01', BINIAM = 'AC-DS-19-TM01'
const OWNER01 = 'DS-01-TM01', TEAM01 = 'DS-01-TM02'
const inStock = seller => CAT.products.find(p => p.seller_id === seller && p.publication === 'PUBLISHED' && p.stock > 3)?.product_id

const base = (business, extra = {}) => ({
  title: 'Weekend layers', description: 'Three ways to wear it.', images: [{ alt: 'Creator photo of the outfit, front' }, { alt: 'Detail of the fabric' }],
  source: { provider: 'TIKTOK', url: 'https://www.tiktok.com/@stylenotes.demo/video/7000001' }, business, disclosure: 'PAID',
  start_at: '2026-11-27T09:00:00+03:00', expires_at: '2027-01-31T23:59:00+03:00', ...extra,
})
const reg = (targets, seller = 'DS-01') => ({ kind: 'REGISTERED_SELLER', seller_id: seller, targets })
const ext = (o = {}) => ({ kind: 'EXTERNAL_BUSINESS', business_name: 'Bole Frame Studio (fictional)', phones: ['+251 000 555 101'], website: 'https://bole-frame.example', address: 'Bole Road, Addis Ababa (fictional)', social_links: ['https://social.example/@boleframe.demo'], ...o })
const contact = o => { const { kind: _k, ...e } = ext(o); return e }
const T1 = [{ type: 'PRODUCT', id: 'DS-01-P02' }, { type: 'SCENE', id: 'DS-01-S04' }]

// ---- provenance link rule ----
ck('sourceUrlOk: https TikTok and simulated hosts accepted', sourceUrlOk('TIKTOK', 'https://www.tiktok.com/@a/video/1') && sourceUrlOk('INSTAGRAM', 'https://sim-instagram.example/@a/post/1'))
ck('sourceUrlOk: wrong provider, http, javascript: and look-alike hosts refused', !sourceUrlOk('INSTAGRAM', 'https://www.tiktok.com/@a/video/1') && !sourceUrlOk('TIKTOK', 'http://www.tiktok.com/@a') && !sourceUrlOk('TIKTOK', 'javascript:alert(1)') && !sourceUrlOk('TIKTOK', 'https://tiktok.com.evil.example/x'))

// ---- structural refusals ----
let r = act({ type: 'CREATE_DRAFT', account: MEKDES, draft: base(reg([...T1, { type: 'PRODUCT', id: inStock('DS-02') }])) })
ck('mixed Sellers refused even for a draft (MIXED_SELLER)', !r.ok && r.code === 'MIXED_SELLER', r)
r = act({ type: 'CREATE_DRAFT', account: MEKDES, draft: base({ ...ext(), seller_id: 'DS-01' }) })
ck('external business carrying a Seller key refused (FOREIGN_KEY)', !r.ok && r.code === 'FOREIGN_KEY', r)
r = act({ type: 'CREATE_DRAFT', account: MEKDES, draft: base(ext({ address: 'Next to DS-01-P02 stall' })) })
ck('external business mentioning a registered id refused (FOREIGN_KEY)', !r.ok && r.code === 'FOREIGN_KEY', r)
r = act({ type: 'CREATE_DRAFT', account: MEKDES, draft: base(ext({ website: 'javascript:alert(1)' })) })
ck('unsafe outbound link refused (UNSAFE_URL)', !r.ok && r.code === 'UNSAFE_URL', r)
r = act({ type: 'CREATE_DRAFT', account: MEKDES, draft: base(ext({ social_links: ['http://social.example/x'] })) })
ck('plain http social link refused (UNSAFE_URL)', !r.ok && r.code === 'UNSAFE_URL', r)
r = act({ type: 'CREATE_DRAFT', account: MEKDES, draft: base(ext({ phones: ['+251 000 555 101', '+251 000 555 102', '+251 000 555 103'] })) })
ck('three phone numbers refused (TOO_MANY_PHONES)', !r.ok && r.code === 'TOO_MANY_PHONES', r)
r = act({ type: 'CREATE_DRAFT', account: MEKDES, draft: base(ext({ business_name: CAT.sellers[0].name })) })
ck('a registered Seller cannot be promoted as an external business (KNOWN_REGISTERED_SELLER)', !r.ok && r.code === 'KNOWN_REGISTERED_SELLER', r)
r = act({ type: 'CREATE_DRAFT', account: MEKDES, draft: base(reg(T1), { expires_at: '2026-11-27T08:00:00+03:00' }) })
ck('expiry before start refused (EXPIRY_BEFORE_START)', !r.ok && r.code === 'EXPIRY_BEFORE_START', r)

// ---- registered: draft, zero targets, request, consent ----
r = act({ type: 'CREATE_DRAFT', account: MEKDES, draft: base(reg([])) })
const A = s.promotions.at(-1).promotion_id
ck('a registered draft may be saved without targets yet (work in progress), DRAFT, revision 1, nothing public', r.ok && A === 'PRM-036' && st(A).state === 'DRAFT' && !st(A).public && revs(A).length === 1 && revs(A)[0].status === 'DRAFT', [r, st(A)])
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: A })
ck('publishing with zero targets refused (NO_TARGETS)', !r.ok && r.code === 'NO_TARGETS', r)
r = act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: A, draft: base(reg(T1), { images: [], source: { provider: 'INSTAGRAM', url: 'https://www.tiktok.com/@x/video/1' } }) })
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: A })
ck('publishing without photos and with a TikTok link marked Instagram refused (NO_IMAGES, SOURCE_URL_INVALID in the message)', !r.ok && r.code === 'NO_IMAGES' && /instagram\.com/.test(r.message), r)
r = act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: A, draft: base(reg(T1), { images: [{ alt: '' }] }) })
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: A })
ck('publishing a photo without alt text refused (ALT_REQUIRED)', !r.ok && r.code === 'ALT_REQUIRED', r)
r = act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: A, draft: base(reg(T1), { disclosure: 'SELF_PROMOTION' }) })
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: A })
ck('Self-promotion for a Seller the Creator does not own refused (SELF_PROMOTION_NOT_OWNER)', !r.ok && r.code === 'SELF_PROMOTION_NOT_OWNER', r)
r = act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: A, draft: base(reg(T1)) })
ck('draft images are ordered placeholder slots CRA-<promotion>-<revision>-<n>, READY, with alt text', revs(A)[0].images.map(i => `${i.asset_id}:${i.status}`).join() === `CRA-${A}-1-1:READY,CRA-${A}-1-2:READY`, revs(A)[0].images)
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: A })
const reqA = s.consents.at(-1)
ck('registered publish -> PENDING_SELLER with a scoped REQUESTED consent (Creator, Seller, revision, targets, dates)', r.ok && st(A).state === 'PENDING_SELLER' && reqA.status === 'REQUESTED' && reqA.creator_id === 'CRE-01' && reqA.seller_id === 'DS-01' && reqA.revision_no === 1 && reqA.targets.length === 2 && reqA.agreed_from === '2026-11-27T09:00:00+03:00' && reqA.agreed_until === '2027-01-31T23:59:00+03:00' && reqA.type === 'OFFICIAL_PARTNERSHIP' && reqA.requester_context === 'CREATOR', [r, reqA])
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: A })
ck('publishing again while waiting: ALREADY_REQUESTED', !r.ok && r.code === 'ALREADY_REQUESTED', r)
r = act({ type: 'DECIDE_CONSENT', member: OWNER01, context: 'CREATOR', consent_id: reqA.consent_id, decision: 'APPROVE' })
ck('a decision through Creator context is refused (WRONG_CONTEXT)', !r.ok && r.code === 'WRONG_CONTEXT', r)
r = act({ type: 'DECIDE_CONSENT', member: TEAM01, context: 'SELLER', consent_id: reqA.consent_id, decision: 'APPROVE' })
ck('a non-Owner team member cannot decide (NOT_OWNER, provisional Owner-only)', !r.ok && r.code === 'NOT_OWNER', r)
r = act({ type: 'DECIDE_CONSENT', member: OWNER01, context: 'SELLER', consent_id: reqA.consent_id, decision: 'APPROVE' })
ck('the Seller Owner approves in Seller context -> ACTIVE and public, revision 1 PUBLISHED', r.ok && st(A).state === 'ACTIVE' && st(A).public && P(A).current_revision === 1 && revs(A)[0].status === 'PUBLISHED' && s.consents.find(c => c.consent_id === reqA.consent_id).decision_actor === OWNER01, [r, st(A)])
const rev1 = revs(A)[0]
ck('the published revision hash matches its content (immutable payload)', rev1.content_hash === revisionHash(rev1))
r = act({ type: 'DECIDE_CONSENT', member: OWNER01, context: 'SELLER', consent_id: reqA.consent_id, decision: 'APPROVE' })
ck('deciding twice: NOT_REQUESTED', !r.ok && r.code === 'NOT_REQUESTED', r)

// ---- copy-only vs material revisions ----
r = act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: A, draft: base(reg(T1), { title: 'Weekend layers, revisited' }) })
ck('editing a published Promotion opens draft revision 2; revision 1 stays public', r.ok && P(A).draft_revision === 2 && P(A).current_revision === 1 && st(A).state === 'ACTIVE', P(A))
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: A })
const carried = s.consents.filter(c => c.promotion_id === A)
ck('a copy-only edit publishes revision 2 at once; the consent is carried (new record names the old, old SUPERSEDED)', r.ok && P(A).current_revision === 2 && st(A).public && carried.find(c => c.revision_no === 2)?.carried_from === reqA.consent_id && carried.find(c => c.consent_id === reqA.consent_id).status === 'SUPERSEDED', [r, carried])
ck('revision 1 is SUPERSEDED with its content and hash unchanged (provenance kept)', JSON.stringify({ ...revs(A).find(x => x.revision_no === 1), status: 'PUBLISHED' }) === JSON.stringify(rev1))
r = act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: A, draft: base(reg([...T1, { type: 'PRODUCT', id: 'DS-01-P03' }]), { title: 'Weekend layers, revisited' }) })
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: A })
const reqA3 = s.consents.at(-1)
ck('a material edit (one more tagged Product) needs a new Seller decision for revision 3; revision 2 stays public meanwhile', r.ok && reqA3.status === 'REQUESTED' && reqA3.revision_no === 3 && P(A).current_revision === 2 && st(A).state === 'ACTIVE', [r, reqA3])
r = act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: A, draft: base(reg([...T1, { type: 'PRODUCT', id: 'DS-01-P03' }]), { title: 'Weekend layers, revisited', expires_at: '2027-02-28T23:59:00+03:00' }) })
ck('editing while the Seller decides withdraws that request', r.ok && s.consents.find(c => c.consent_id === reqA3.consent_id).status === 'WITHDRAWN', s.consents.find(c => c.consent_id === reqA3.consent_id))
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: A })
const reqA3b = s.consents.at(-1)
ck('a changed end date is material too: a new request with the new agreed dates', r.ok && reqA3b.status === 'REQUESTED' && reqA3b.agreed_until === '2027-02-28T23:59:00+03:00', reqA3b)
r = act({ type: 'DECIDE_CONSENT', member: OWNER01, context: 'SELLER', consent_id: reqA3b.consent_id, decision: 'DECLINE', reason: 'Not this season' })
ck('a Seller decline: revision 2 stays public, the draft remains for the Creator to revise', r.ok && P(A).current_revision === 2 && P(A).draft_revision === 3 && st(A).state === 'ACTIVE', P(A))
r = act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: A, draft: base(ext()) })
ck('a published registered Promotion cannot switch to an external business (BUSINESS_KIND_LOCKED)', !r.ok && r.code === 'BUSINESS_KIND_LOCKED', r)
r = act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: A, draft: base(reg([...T1, { type: 'PRODUCT', id: 'DS-01-P03' }]), { title: 'Weekend layers, revisited', expires_at: '2027-02-28T23:59:00+03:00' }) })
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: A })
r = act({ type: 'DECIDE_CONSENT', member: OWNER01, context: 'SELLER', consent_id: s.consents.at(-1).consent_id, decision: 'APPROVE' })
ck('resubmitted and approved: revision 3 current with the new end date', r.ok && P(A).current_revision === 3 && P(A).expires_at === '2027-02-28T23:59:00+03:00' && st(A).public, P(A))

// ---- strict suppression and no automatic resurrection ----
edit(c => { c.products.find(p => p.product_id === 'DS-01-P03').stock = 0 })
ck('one tagged Product out of stock -> PRIVATE TARGET_OUT_OF_STOCK although the other targets are fine (strict rule)', st(A).state === 'PRIVATE' && st(A).reasons.join() === 'TARGET_OUT_OF_STOCK' && !st(A).public, st(A))
const due = suppressions(s, W)
ck('the invalidation job lists it for latching', due.some(x => x.promotion_id === A && x.reasons.includes('TARGET_OUT_OF_STOCK')), due)
r = act({ type: 'SUPPRESS', promotions: due })
ck('SUPPRESS latches the record PRIVATE with the reason', r.ok && P(A).state === 'PRIVATE' && P(A).private_reason === 'TARGET_OUT_OF_STOCK', P(A))
r = act({ type: 'SUPPRESS', promotions: due })
ck('SUPPRESS is idempotent (NO_CHANGE, state untouched)', !r.ok && r.code === 'NO_CHANGE', r)
edit(c => { c.products.find(p => p.product_id === 'DS-01-P03').stock = 9 })
ck('stock returns: still PRIVATE, REVALIDATION_REQUIRED (no automatic restoration)', st(A).state === 'PRIVATE' && st(A).reasons.join() === 'REVALIDATION_REQUIRED', st(A))
r = act({ type: 'REPUBLISH', account: MEKDES, promotion_id: A })
ck('explicit revalidation publishes a NEW revision 4 (same content), ACTIVE, consent carried', r.ok && P(A).current_revision === 4 && st(A).state === 'ACTIVE' && s.consents.some(c => c.promotion_id === A && c.revision_no === 4 && c.status === 'APPROVED' && c.carried_from), [r, P(A)])
ck('revision 3 kept as SUPERSEDED evidence', revs(A).find(x => x.revision_no === 3).status === 'SUPERSEDED')
edit(c => { const sc = c.scenes.find(x => x.scene_id === 'DS-01-S04'); sc.visibility = 'PRIVATE' })
ck('a linked Scene goes Private -> PRIVATE SCENE_PRIVATE', st(A).state === 'PRIVATE' && st(A).reasons.includes('SCENE_PRIVATE'), st(A))
act({ type: 'SUPPRESS', promotions: suppressions(s, W) })
r = act({ type: 'REPUBLISH', account: MEKDES, promotion_id: A })
ck('revalidation while the Scene is Private: NOT_ELIGIBLE, nothing changes', !r.ok && r.code === 'NOT_ELIGIBLE' && /Scene is Private/.test(r.message), r)
edit(c => { c.scenes.find(x => x.scene_id === 'DS-01-S04').visibility = 'PUBLIC' })
r = act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: A, draft: base(reg([...T1, { type: 'PRODUCT', id: 'DS-01-P03' }]), { title: 'Weekend layers, again', expires_at: '2027-02-28T23:59:00+03:00' }) })
r = act({ type: 'REPUBLISH', account: MEKDES, promotion_id: A })
ck('revalidation with unpublished changes open: DRAFT_OPEN (publish them instead)', !r.ok && r.code === 'DRAFT_OPEN', r)
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: A })
ck('publishing the copy edit revalidates: ACTIVE again on revision 5', r.ok && P(A).current_revision === 5 && st(A).state === 'ACTIVE', [r, st(A)])
edit(c => { c.products.find(p => p.product_id === 'DS-01-P02').stock = 0 })
r = act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: A, draft: base(reg([...T1, { type: 'PRODUCT', id: 'DS-01-P03' }]), { title: 'Weekend layers, once more', expires_at: '2027-02-28T23:59:00+03:00' }) })
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: A })
ck('publishing with an out-of-stock tagged Product refused (TARGET_NOT_ELIGIBLE)', !r.ok && r.code === 'TARGET_NOT_ELIGIBLE', r)
edit(c => { c.products.find(p => p.product_id === 'DS-01-P02').stock = 12 })

// ---- permanent, schedule, expiry (no resurrection) ----
r = act({ type: 'CREATE_DRAFT', account: MEKDES, draft: base(ext(), { expires_at: null }) })
const B = s.promotions.at(-1).promotion_id
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: B })
ck('external Promotion publishes at once without any Seller consent; permanent = expires_at null', r.ok && st(B).state === 'ACTIVE' && st(B).public && P(B).expires_at === null && P(B).permanent && !s.consents.some(c => c.promotion_id === B), [r, P(B)])
ck('external revision has no registered key and initial creation is not a contact edit', revs(B).at(-1).registered === null && revs(B).at(-1).external.last_contact_edit_at === null)
r = act({ type: 'CREATE_DRAFT', account: MEKDES, draft: base(ext({ business_name: 'Kazanchis Shoe Repair (fictional)' }), { start_at: '2026-12-10T09:00:00+03:00', expires_at: '2026-12-20T09:00:00+03:00' }) })
const C = s.promotions.at(-1).promotion_id
act({ type: 'PUBLISH', account: MEKDES, promotion_id: C })
ck('a future start publishes as SCHEDULED, not public', st(C).state === 'SCHEDULED' && !st(C).public, st(C))
const saveNow = s.now
s = { ...s, now: (Date.parse('2026-12-10T09:00:00+03:00') - Date.parse('2026-11-27T10:00:00+03:00')) / 60000 }
ck('at the exact start instant it is ACTIVE', st(C).state === 'ACTIVE' && st(C).public, st(C))
s = { ...s, now: (Date.parse('2026-12-20T09:00:00+03:00') - Date.parse('2026-11-27T10:00:00+03:00')) / 60000 }
ck('at the exact expiry instant it is EXPIRED and not public', st(C).state === 'EXPIRED' && !st(C).public, st(C))
r = act({ type: 'REPUBLISH', account: MEKDES, promotion_id: C })
ck('an expired Promotion is never revalidated back (NOT_PRIVATE)', !r.ok && r.code === 'NOT_PRIVATE', r)
ck('expiry is not suppression (nothing to latch)', !suppressions(s, W).some(x => x.promotion_id === C))
r = act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: C, draft: base(ext({ business_name: 'Kazanchis Shoe Repair (fictional)' }), { start_at: '2026-12-10T09:00:00+03:00', expires_at: '2026-12-20T09:00:00+03:00' }) })
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: C })
ck('republishing with the old, passed end date refused (ALREADY_EXPIRED)', !r.ok && r.code === 'ALREADY_EXPIRED', r)
r = act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: C, draft: base(ext({ business_name: 'Kazanchis Shoe Repair (fictional)' }), { start_at: '2026-12-20T09:00:00+03:00', expires_at: null }) })
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: C })
ck('an expired Promotion returns only through a new validated revision with new dates', r.ok && st(C).state === 'ACTIVE' && P(C).current_revision === 2, [r, st(C)])
s = { ...s, now: saveNow }

// ---- external contact edits: once per calendar month, copy free, audited Operator correction ----
r = act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: B, draft: base(ext({ phones: ['+251 000 555 199'] }), { expires_at: null }) })
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: B })
const firstEdit = revs(B).find(x => x.revision_no === P(B).current_revision).external.last_contact_edit_at
ck('the first contact change after creation is allowed and recorded', r.ok && P(B).current_revision === 2 && firstEdit !== null, [r, firstEdit])
r = act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: B, draft: base(ext({ phones: ['+251 000 555 177'] }), { expires_at: null }) })
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: B })
ck('a second contact change in the same month refused (CONTACT_EDIT_COOLDOWN) with the next allowed date', !r.ok && r.code === 'CONTACT_EDIT_COOLDOWN' && /2026-12-27/.test(r.message), r)
r = act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: B, draft: base(ext({ phones: ['+251 000 555 199'] }), { expires_at: null, title: 'Frames for every wall' }) })
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: B })
ck('a copy-only change publishes during the contact limit', r.ok && P(B).current_revision === 3, r)
r = act({ type: 'CORRECT_CONTACT', operator: 'OP-NOPE', promotion_id: B, external: contact({ phones: [] }), reason: 'x' })
ck('the safety correction is Founder Operator only (UNKNOWN_OPERATOR)', !r.ok && r.code === 'UNKNOWN_OPERATOR', r)
r = act({ type: 'CORRECT_CONTACT', operator: 'OP-FO-01', promotion_id: B, external: contact({ phones: [] }), reason: '' })
ck('the safety correction needs a reason (REASON_REQUIRED)', !r.ok && r.code === 'REASON_REQUIRED', r)
const casesBefore = s.cases.length
r = act({ type: 'CORRECT_CONTACT', operator: 'OP-FO-01', promotion_id: B, external: contact({ phones: [] }), reason: 'The number belongs to a private person' })
const kase = s.cases.at(-1)
ck('the Operator correction bypasses the monthly limit, publishes revision 4 and leaves an audit case', r.ok && P(B).current_revision === 4 && revs(B).find(x => x.revision_no === 4).external.phones.length === 0 && s.cases.length === casesBefore + 1 && kase.outcome === 'CONTACT_CORRECTED' && kase.operator_id === 'OP-FO-01' && /private person/.test(kase.note) && revs(B).find(x => x.revision_no === 3).status === 'SUPERSEDED', [r, kase])
ck('the correction does not consume or reset the Creator\'s monthly allowance', revs(B).find(x => x.revision_no === 4).external.last_contact_edit_at === firstEdit)
s = { ...s, now: (Date.parse('2026-12-27T11:00:00+03:00') - Date.parse('2026-11-27T10:00:00+03:00')) / 60000 }
r = act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: B, draft: base(ext({ phones: ['+251 000 555 177'] }), { expires_at: null, title: 'Frames for every wall' }) })
r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: B })
ck('one calendar month later the contact change is allowed again', r.ok && P(B).current_revision === 5, r)
s = { ...s, now: saveNow }

// ---- self-promotion, gates, unready Seller, wrong market ----
const ds19 = inStock('DS-19')
r = act({ type: 'CREATE_DRAFT', account: BINIAM, draft: base(reg([{ type: 'PRODUCT', id: ds19 }], 'DS-19')) })
const D = s.promotions.at(-1).promotion_id
r = act({ type: 'PUBLISH', account: BINIAM, promotion_id: D })
ck('a Creator who owns the Seller must disclose Self-promotion (SELF_PROMOTION_REQUIRED)', !r.ok && r.code === 'SELF_PROMOTION_REQUIRED', r)
act({ type: 'EDIT_DRAFT', account: BINIAM, promotion_id: D, draft: base(reg([{ type: 'PRODUCT', id: ds19 }], 'DS-19'), { disclosure: 'SELF_PROMOTION' }) })
r = act({ type: 'PUBLISH', account: BINIAM, promotion_id: D })
ck('self-promotion request is typed SELF_PROMOTION and waits for the Seller decision', r.ok && st(D).state === 'PENDING_SELLER' && s.consents.at(-1).type === 'SELF_PROMOTION', [r, s.consents.at(-1)])
r = act({ type: 'DECIDE_CONSENT', member: 'DS-19-TM01', context: 'CREATOR', consent_id: s.consents.at(-1).consent_id, decision: 'APPROVE' })
ck('the same human cannot approve through Creator context (WRONG_CONTEXT)', !r.ok && r.code === 'WRONG_CONTEXT', r)
r = act({ type: 'DECIDE_CONSENT', member: 'DS-19-TM01', context: 'SELLER', consent_id: s.consents.at(-1).consent_id, decision: 'APPROVE' })
ck('...only in Seller context as the Owner', r.ok && st(D).state === 'ACTIVE', r)
const draft11 = CAT.products.find(p => p.seller_id === 'DS-11')?.product_id
r = act({ type: 'CREATE_DRAFT', account: MEKDES, draft: base(reg(draft11 ? [{ type: 'PRODUCT', id: draft11 }] : [], 'DS-11')) })
if (r.ok) { r = act({ type: 'PUBLISH', account: MEKDES, promotion_id: s.promotions.at(-1).promotion_id }); ck('an unready (DRAFT) Seller is refused at publication (SELLER_INELIGIBLE)', !r.ok && /not active on Adulis/.test(r.message), r) }
const kenya = { ...W, seller: id => (id === 'DS-01' ? { lifecycle: 'ACTIVE', market: 'Kenya' } : W.seller(id)) }
ck('a Seller of another Market is refused (WRONG_MARKET)', draftProblems(kenya, s, MEKDES, base(reg(T1)), true).some(p => p.code === 'WRONG_MARKET'))
r = act({ type: 'CREATE_DRAFT', account: 'AC-CRE-06', draft: base(reg(T1)) })
const E = s.promotions.at(-1).promotion_id
ck('a pending-review applicant (CRE-06) may save a draft (CPD-005)', r.ok && P(E).creator_id === 'CRE-06', r)
r = act({ type: 'PUBLISH', account: 'AC-CRE-06', promotion_id: E })
ck('...but not publish it (CREATOR_NOT_APPROVED)', !r.ok && r.code === 'CREATOR_NOT_APPROVED', r)
r = act({ type: 'CREATE_DRAFT', account: 'AC-CRE-08', draft: base(reg(T1)) })
ck('a suspended Creator cannot author (CREATOR_SUSPENDED)', !r.ok && r.code === 'CREATOR_SUSPENDED', r)
r = act({ type: 'EDIT_DRAFT', account: BINIAM, promotion_id: A, draft: base(reg(T1)) })
ck('another Creator cannot edit the Promotion (NOT_OWNER)', !r.ok && r.code === 'NOT_OWNER', r)
s = { ...s, promotions: s.promotions.map(p => (p.promotion_id === 'CRE-03-PR02' ? { ...p, state: 'RESTRICTED' } : p)) }
r = act({ type: 'EDIT_DRAFT', account: 'AC-CRE-03', promotion_id: 'CRE-03-PR02', draft: base(reg(T1)) })
ck('a Restricted Promotion cannot be edited (RESTRICTED)', !r.ok && r.code === 'RESTRICTED', r)
act({ type: 'ARCHIVE', account: MEKDES, promotion_id: 'CRE-01-PR04' })
r = act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: 'CRE-01-PR04', draft: base(reg(T1)) })
ck('an archived Promotion cannot be edited (NOT_EDITABLE)', !r.ok && r.code === 'NOT_EDITABLE', r)
r = act({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: 'CRE-01-PR08', draft: base(reg(T1)) })
ck('the founder draft CRE-01-PR08 (Seller declined) is edited in place: still draft revision 1, no revision 2', r.ok && P('CRE-01-PR08').draft_revision === 1 && revs('CRE-01-PR08').length === 1, revs('CRE-01-PR08').map(x => x.revision_no))

// ---- founder photographs survive editing (PROTO-PRESENTATION-001): a copy edit keeps the Promotion's own images, never another record's ----
{ let t = seedAdmission(FX); const w0 = worldFromMarketplace(CAT, OPS.team_members); const go = a => { const r = applyCreator(t, a, w0); t = r.state; return r }
  const pr = id => t.promotions.find(p => p.promotion_id === id), cur = id => t.revisions.find(r => r.promotion_id === id && r.revision_no === pr(id).current_revision)
  const before = cur('CRE-01-PR02').images.map(i => `${i.asset_id}:${i.status}`).join()
  const d = draftOf(cur('CRE-01-PR02'), pr('CRE-01-PR02'))
  let r = go({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: 'CRE-01-PR02', draft: { ...d, title: 'Denim for a slower Saturday' } })
  r = go({ type: 'PUBLISH', account: MEKDES, promotion_id: 'CRE-01-PR02' })
  ck('a copy-only edit publishes revision 2 that keeps the founder image asset and its READY status (the picture does not vanish)', r.ok && pr('CRE-01-PR02').current_revision === 2 && cur('CRE-01-PR02').images.map(i => `${i.asset_id}:${i.status}`).join() === before && before === 'CRE-01-PR02-IMG01:READY' && statusOf(t, w0, pr('CRE-01-PR02')).public, [r, cur('CRE-01-PR02').images])
  const d2 = draftOf(cur('CRE-01-PR01'), pr('CRE-01-PR01'))
  go({ type: 'EDIT_DRAFT', account: MEKDES, promotion_id: 'CRE-01-PR01', draft: { ...d2, images: [{ alt: 'Foreign photo', asset_id: 'CRE-02-PR01-IMG01' }, d2.images[1], { alt: 'A new slot' }] } })
  go({ type: 'PUBLISH', account: MEKDES, promotion_id: 'CRE-01-PR01' })
  ck('an asset id from ANOTHER Promotion is not honoured (a placeholder slot instead), an own photo is kept, a new slot is a placeholder slot', cur('CRE-01-PR01').images.map(i => i.asset_id).join() === 'CRA-CRE-01-PR01-2-1,CRE-01-PR01-IMG02,CRA-CRE-01-PR01-2-3' && cur('CRE-01-PR01').images.every(i => i.status === 'READY'), cur('CRE-01-PR01').images)
  const ext = cur('CRE-01-PR06').external
  r = go({ type: 'CORRECT_CONTACT', operator: 'OP-FO-01', promotion_id: 'CRE-01-PR06', external: { business_name: ext.business_name, phones: [], website: ext.website, address: 'Corrected address (fictional)', social_links: ext.social_links }, reason: 'The address was not authorised' })
  ck('the Operator contact correction keeps the same photographs (new revision, same asset ids)', r.ok && pr('CRE-01-PR06').current_revision === 2 && cur('CRE-01-PR06').images.map(i => i.asset_id).join() === 'CRE-01-PR06-IMG01', cur('CRE-01-PR06').images)
  const w = draftOf(cur('CRE-01-PR05'), pr('CRE-01-PR05'))
  ck('a draft carries the image asset ids of the revision it starts from (draftOf)', draftOf(cur('CRE-01-PR01'), pr('CRE-01-PR01')).images.every(i => /^(CRE-01-PR01-IMG0|CRA-)/.test(i.asset_id)) && w.images.length === 1) }

// ---- seeds untouched, replay determinism ----
ck('the 35 fixture Promotions keep their recorded states (no latch on the seed)', seedAdmission(FX).promotions.every(p => statusOf(seedAdmission(FX), worldFromMarketplace(CAT, OPS.team_members), p).state === p.state) && suppressions(seedAdmission(FX), worldFromMarketplace(CAT, OPS.team_members)).length === 0)
console.log(`\ncreator-authoring: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
