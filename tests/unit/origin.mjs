// ORIGIN-01 (FR-034) and SELLER-INFO-01 (FR-033): the pinned country list, the locally-made migration and derivation (with a synthetic second
// Market), unknown origin, the chatbot origin answer, and which Seller information is public. Node strips the types; no browser.
// `node tests/unit/origin.mjs`
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { COUNTRIES, COUNTRY_DATASET, UNKNOWN_ORIGIN, countryName, isCountryCode, isLocallyMade, originFromLocallyMade, originLabel, searchCountries } from '../../src/countries/origin.ts'
import { MARKET } from '../../src/demo-data/records/market.ts'
import { MARKETPLACE, productOrigin as srcOrigin } from '../../src/marketplace/adapt.ts'
import { isLocalProduct, productOrigin } from '../../src/demo-data/live.ts'
import { locallyMadeAt } from '../../src/demo-data/derived.ts'
import { sellerPublicFacts } from '../../src/seller-profile.ts'
import { PERMISSION, decide } from '../../src/marketplace/permissions.ts'
import { respond } from '../../src/chatbot/engine.ts'
import { FIXTURE_SELLER, makeFixture, product } from '../../src/chatbot/coverage.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + String(JSON.stringify(detail)).slice(0, 300)}`); ok ? pass++ : fail++ }
const json = f => JSON.parse(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'))

// ---- the pinned ISO 3166-1 alpha-2 dataset ----
const data = json('src/countries/iso3166-1-alpha2.json')
const codes = COUNTRIES.map(c => c.code)
ck('249 officially assigned alpha-2 codes (completeness)', codes.length === 249 && data.count === 249 && COUNTRY_DATASET.count === 249, codes.length)
ck('codes are unique', new Set(codes).size === codes.length)
ck('every code is two capital letters, in alphabetical order', codes.every(c => /^[A-Z]{2}$/.test(c)) && [...codes].sort().join() === codes.join())
ck('every country has a non-empty English name that is not its code', COUNTRIES.every(c => c.name && c.name !== c.code))
ck('names are unique', new Set(COUNTRIES.map(c => c.name)).size === COUNTRIES.length)
ck('the codes hash recorded at build time matches the list', createHash('sha256').update(codes.join(',')).digest('hex') === data.codesSha256)
ck('recent assignments are present (SS 2011; BQ, CW, SX 2010) and territories too (AQ, BV, UM, AX)', ['SS', 'BQ', 'CW', 'SX', 'AQ', 'BV', 'UM', 'AX'].every(isCountryCode))
ck('withdrawn or user-assigned codes are absent (AN, CS, YU, XK, EU, UK)', ['AN', 'CS', 'YU', 'XK', 'EU', 'UK'].every(c => !isCountryCode(c)))
ck('source, names and version are recorded', /ISO 3166-1/.test(COUNTRY_DATASET.source) && /CLDR/.test(COUNTRY_DATASET.names) && /^\d{4}-\d{2}-\d{2}$/.test(COUNTRY_DATASET.version))
ck('isCountryCode rejects lower case, null, numbers and blanks', !isCountryCode('et') && !isCountryCode(null) && !isCountryCode(231) && !isCountryCode(''))
ck('countryName: pinned English names (Ethiopia, Kenya)', countryName('ET') === 'Ethiopia' && countryName('KE') === 'Kenya' && countryName('ZZ') === undefined)
ck('originLabel: null is the explicit unknown state, never a country', originLabel(null) === UNKNOWN_ORIGIN && originLabel('IT') === 'Italy')

// ---- keyboard search ----
ck('an empty query lists all 249', searchCountries('').length === 249)
ck('"eth" finds Ethiopia first', searchCountries('eth')[0]?.code === 'ET')
ck('an exact code ranks first ("KE" -> Kenya)', searchCountries('ke')[0]?.code === 'KE')
ck('accents are ignored ("cote" finds Côte d’Ivoire)', searchCountries('cote').some(c => c.code === 'CI'))
ck('a word inside the name matches ("kinshasa" -> CD; "congo" -> CD and CG)', searchCountries('kinshasa')[0]?.code === 'CD' && ['CD', 'CG'].every(c => searchCountries('congo').some(x => x.code === c)))
ck('nothing matches nonsense', searchCountries('qqqzz').length === 0)

// ---- migration of the yes/no flag ----
const ET = MARKET, KE = { countryCode: 'KE' }
ck('the active Market record carries its country code (ET)', MARKET.countryCode === 'ET' && isCountryCode(MARKET.countryCode))
ck('locally made = yes migrates to the Market\'s country', originFromLocallyMade(true, ET) === 'ET' && originFromLocallyMade(true, KE) === 'KE')
ck('no / absent migrates to unknown, never a guessed foreign country', originFromLocallyMade(false, ET) === null && originFromLocallyMade(undefined, ET) === null)
ck('no matching Market -> unknown even for yes', originFromLocallyMade(true, null) === null)
const cat = json('src/marketplace/data/catalogue.json')
const yes = cat.products.filter(p => p.locally_made === 'Yes'), no = cat.products.filter(p => p.locally_made !== 'Yes')
const rec = id => MARKETPLACE.products[id]
ck(`dataset: ${yes.length} "Yes" Products -> ET (and still locally made)`, yes.length === 10 && yes.every(p => rec(p.product_id).manufacturingCountryCode === 'ET' && rec(p.product_id).locallyMade === true))
ck(`dataset: ${no.length} "No" Products -> unknown origin (and not locally made)`, no.length === 130 && no.every(p => rec(p.product_id).manufacturingCountryCode === null && rec(p.product_id).locallyMade === false))
ck('dataset: the source rows themselves are unchanged (locally_made stays Yes/No)', cat.products.every(p => p.locally_made === 'Yes' || p.locally_made === 'No'))
ck('a source row of a Seller with no known Market stays unknown', srcOrigin({ seller_id: 'DS-NOPE', locally_made: 'Yes' }) === null)
ck('legacy-shaped record (no code): yes -> ET, no -> unknown', productOrigin({ locallyMade: true }) === 'ET' && productOrigin({ locallyMade: false }) === null)
ck('a stored code wins over the old flag (KE stays KE; explicit null stays unknown)', productOrigin({ locallyMade: true, manufacturingCountryCode: 'KE' }) === 'KE' && productOrigin({ locallyMade: true, manufacturingCountryCode: null }) === null)

// ---- derivation against the active Market, and a synthetic second Market ----
ck('ET is local in the Ethiopia Market', isLocallyMade('ET', ET))
ck('KE, IT, CN are not local in the Ethiopia Market', ['KE', 'IT', 'CN'].every(c => !isLocallyMade(c, ET)))
ck('synthetic Kenya Market: KE is local there, ET is not', isLocallyMade('KE', KE) && !isLocallyMade('ET', KE))
ck('unknown origin is never local in any Market', !isLocallyMade(null, ET) && !isLocallyMade(null, KE) && !isLocallyMade(undefined, ET))
ck('isLocalProduct follows the code, not the stale flag', isLocalProduct({ locallyMade: false, manufacturingCountryCode: 'ET' }) && !isLocalProduct({ locallyMade: true, manufacturingCountryCode: 'KE' }) && !isLocalProduct({ locallyMade: true, manufacturingCountryCode: null }))
const home = locallyMadeAt()
ck(`Home Locally Made lists only ET Products of the dataset (${home.length})`, home.length > 0 && home.every(id => rec(id)?.manufacturingCountryCode === 'ET'))

// ---- chatbot: origin is a canonical Product fact ----
const all = json('src/demo-data/taxonomy-attributes.json')
const labels = Object.fromEntries(Object.entries(all).map(([leaf, attrs]) => [leaf, attrs.map(a => a.name)]))
const ask = (fx, text, id) => respond({ messageId: 'm' + Math.random().toString(36).slice(2, 7), conversationSellerId: FIXTURE_SELLER, text, subject: { sellerId: FIXTURE_SELLER, productId: id } }, { mode: 'bot', pending: null }, fx.world)
const made = makeFixture(labels, [product({ id: 'ORIG', name: 'Basket', origin: 'Kenya' }), product({ id: 'UNK', name: 'Mug', origin: null })])
const r1 = ask(made, 'Where is it made?', 'ORIG')
ck('"Where is it made?" answers the recorded country (Kenya)', /Kenya/.test(r1.text) && r1.reason === 'ATTRIBUTE_LISTED', r1)
const r2 = ask(made, 'Which country was it manufactured in?', 'ORIG')
ck('"manufactured" also answers it', /Kenya/.test(r2.text), r2)
const r3 = ask(made, 'Where is it made?', 'UNK')
ck('an unknown origin is never guessed (no country, no local claim)', !/Kenya|Ethiopia|locally|imported/i.test(r3.text) && r3.reason !== 'ATTRIBUTE_LISTED', r3)

// ---- SELLER-INFO-01: public vs private Seller information ----
ck('public facts: business type label, no owner unless shown', JSON.stringify(sellerPublicFacts({ businessType: 'COMPANY' })) === JSON.stringify([['Business type', 'Company']]))
ck('public facts: the owner name appears only when the Seller shows it', sellerPublicFacts({ businessType: 'INDIVIDUAL', publicOwner: 'Demo owner 02' }).some(([k, v]) => k === 'Owner' && v === 'Demo owner 02'))
ck('public facts: nothing provided -> no rows (shown as nothing, never invented)', sellerPublicFacts({}).length === 0)
const sellers = Object.values(MARKETPLACE.sellers)
ck('every dataset Seller carries its source business type', sellers.length === 23 && cat.sellers.every(s => MARKETPLACE.sellers[s.seller_id].businessType === s.seller_type))
const leaked = sellers.filter(s => 'publicOwner' in s || 'contact' in s || 'owner_label' in s || 'contactPhone' in s || 'ownerName' in s || JSON.stringify(s).includes('Demo owner') || /no real number/.test(JSON.stringify(s)))
ck('no effective Seller record carries a private field (owner label, contact, phone) by default', leaked.length === 0, leaked.map(s => s.name))
const owner = { id: 'M', sellerId: 'DS-01', roles: ['OWNER'], status: 'OWNER_RELATIONSHIP' }
const ctx = lifecycle => ({ sellerId: 'DS-01', lifecycle, surface: 'CONSOLE', mode: 'MVP' })
ck('the Owner may update the store profile of an ACTIVE Seller', decide(owner, PERMISSION.updateProfile, ctx('ACTIVE')).allowed)
ck('a SUSPENDED or DRAFT Seller is read-only (lifecycle refusal)', ['SUSPENDED', 'DRAFT'].every(l => { const d = decide(owner, PERMISSION.updateProfile, ctx(l)); return !d.allowed && d.code === 'lifecycle' }))
ck('another Seller\'s member is refused (scope)', decide({ ...owner, sellerId: 'DS-02' }, PERMISSION.updateProfile, ctx('ACTIVE')).code === 'seller')

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
