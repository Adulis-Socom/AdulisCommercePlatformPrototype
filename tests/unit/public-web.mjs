// WEB-002: the pure public-link rules (no browser). `node tests/unit/public-web.mjs`
import { parsePublicLink, publicUrl, installMessage, resolveWebRoute } from '../../src/public-web.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 300)}`); ok ? pass++ : fail++ }
const here = { origin: 'https://demo.example', pathname: '/', search: '' }

ck('no surface, no link', parsePublicLink('') === undefined && parsePublicLink('?dataset=legacy') === undefined && parsePublicLink('?surface=buyer') === undefined)
ck('a Seller link', JSON.stringify(parsePublicLink('?surface=storefront&seller=DS-01')) === '{"surface":"storefront","seller":"DS-01"}')
ck('Seller, Scene and Product', JSON.stringify(parsePublicLink('?surface=storefront&seller=DS-02&scene=DS-02-S03&product=DS-02-P01')) === '{"surface":"storefront","seller":"DS-02","scene":"DS-02-S03","product":"DS-02-P01"}')
ck('the home surface', parsePublicLink('?surface=home')?.surface === 'home')
ck('?dataset= does not interfere', parsePublicLink('?dataset=legacy&surface=storefront&seller=SEL-1')?.seller === 'SEL-1')
for (const bad of ['../x', '<script>', 'a b', '', 'x'.repeat(41), '-lead']) ck(`an id shaped "${bad.slice(0, 12)}" is marked bad and never kept`, parsePublicLink(`?surface=storefront&seller=${encodeURIComponent(bad)}`)?.bad === true && parsePublicLink(`?surface=storefront&seller=${encodeURIComponent(bad)}`)?.seller === undefined, parsePublicLink(`?surface=storefront&seller=${encodeURIComponent(bad)}`))

const url = publicUrl({ surface: 'storefront', seller: 'DS-01', scene: 'DS-01-S01' }, here)
ck('a link is the origin, the path and the record names', url === 'https://demo.example/?surface=storefront&seller=DS-01&scene=DS-01-S01', url)
ck('it round-trips through the parser', JSON.stringify(parsePublicLink(new URL(url).search)) === '{"surface":"storefront","seller":"DS-01","scene":"DS-01-S01"}')
ck('the dataset query is kept', publicUrl({ surface: 'storefront', seller: 'DS-01' }, { ...here, search: '?dataset=legacy&x=1' }) === 'https://demo.example/?dataset=legacy&surface=storefront&seller=DS-01')
ck('nothing else in the page query leaks into a shared link', !publicUrl({ surface: 'storefront' }, { ...here, search: '?token=secret' }).includes('secret'))

ck('Install messages name the action', installMessage('save', 'this Product') === 'Install Adulis to save this Product' && installMessage('chat', 'Noor Edit') === 'Install Adulis to chat with Noor Edit' && installMessage('cart', 'this Product') === 'Install Adulis to add this Product to your Cart' && installMessage('follow', 'Noor Edit') === 'Install Adulis to follow Noor Edit' && installMessage('like', 'this Scene') === 'Install Adulis to like this Scene')

// WEB-FIX-01: the Web App's route set (?surface=web&view=...)
const web = q => parsePublicLink(q)
ck('surface=web with no view parses and resolves to Home', JSON.stringify(web('?surface=web')) === '{"surface":"web"}' && resolveWebRoute(web('?surface=web')).kind === 'home')
ck('no link at all resolves to Home', resolveWebRoute(undefined).kind === 'home')
ck('view=search carries the query (trimmed)', JSON.stringify(resolveWebRoute(web('?surface=web&view=search&q=%20dress%20'))) === '{"kind":"search","q":"dress"}')
ck('view=search without q is an empty Search', JSON.stringify(resolveWebRoute(web('?surface=web&view=search'))) === '{"kind":"search","q":""}')
ck('a query is capped at 80 characters', web(`?surface=web&view=search&q=${'x'.repeat(200)}`).q.length === 80)
ck('view=scene names Seller, Scene and Product', JSON.stringify(resolveWebRoute(web('?surface=web&view=scene&seller=DS-02&scene=DS-02-S03&product=DS-02-P02'))) === '{"kind":"scene","scene":"DS-02-S03","seller":"DS-02","product":"DS-02-P02"}')
ck('view=product, Seller optional', JSON.stringify(resolveWebRoute(web('?surface=web&view=product&product=DS-01-P01'))) === '{"kind":"product","product":"DS-01-P01"}')
ck('view=seller', JSON.stringify(resolveWebRoute(web('?surface=web&view=seller&seller=DS-12'))) === '{"kind":"seller","seller":"DS-12"}')
ck('without view the page is read from the records named (scene, product, seller, q)', resolveWebRoute(web('?surface=web&scene=DS-01-S01')).kind === 'scene' && resolveWebRoute(web('?surface=web&product=DS-01-P01')).kind === 'product' && resolveWebRoute(web('?surface=web&seller=DS-01')).kind === 'seller' && resolveWebRoute(web('?surface=web&q=dress')).kind === 'search')
ck('a view that needs a record it was not given is unavailable', ['scene', 'product', 'seller'].every(v => resolveWebRoute(web(`?surface=web&view=${v}`)).kind === 'unavailable'))
ck('an unknown view is unavailable, never guessed', resolveWebRoute(web('?surface=web&view=admin')).kind === 'unavailable' && web('?surface=web&view=admin').view === undefined)
ck('a malformed id is unavailable', resolveWebRoute(web('?surface=web&view=product&product=%3Cscript%3E')).kind === 'unavailable')
ck('view and q are ignored on the other surfaces', web('?surface=storefront&seller=DS-01&view=search&q=x').view === undefined && web('?surface=storefront&seller=DS-01&view=search&q=x').q === undefined)
// DISCOVERY-001: the editorial collection page route (?surface=web&view=collection&collection=ADCOL-07)
ck('view=collection carries the collection id', JSON.stringify(resolveWebRoute(web('?surface=web&view=collection&collection=ADCOL-07'))) === '{"kind":"collection","collection":"ADCOL-07"}')
ck('a collection id alone reads as the collection page', resolveWebRoute(web('?surface=web&collection=CAT-fashion')).kind === 'collection')
ck('view=collection without an id is unavailable; a malformed id is unavailable', resolveWebRoute(web('?surface=web&view=collection')).kind === 'unavailable' && resolveWebRoute(web('?surface=web&view=collection&collection=%3Cx%3E')).kind === 'unavailable')
ck('collection is ignored on the other surfaces', web('?surface=storefront&seller=DS-01&collection=ADCOL-01').collection === undefined)
ck('a collection link round-trips', JSON.stringify(parsePublicLink(new URL(publicUrl({ surface: 'web', view: 'collection', collection: 'ADCOL-07' }, here)).search)) === '{"surface":"web","view":"collection","collection":"ADCOL-07"}')
const webUrl = publicUrl({ surface: 'web', view: 'scene', seller: 'DS-02', scene: 'DS-02-S03', product: 'DS-02-P02' }, here)
ck('a Web App link is built in a fixed order', webUrl === 'https://demo.example/?surface=web&view=scene&seller=DS-02&scene=DS-02-S03&product=DS-02-P02', webUrl)
ck('Web App links round-trip (Home, Search, Scene, Product, Seller)', [{ surface: 'web', view: 'home' }, { surface: 'web', view: 'search', q: 'red dress & shoes' }, { surface: 'web', view: 'scene', seller: 'DS-02', scene: 'DS-02-S03' }, { surface: 'web', view: 'product', seller: 'DS-01', product: 'DS-01-P01' }, { surface: 'web', view: 'seller', seller: 'DS-12' }].every(l => JSON.stringify(Object.entries(parsePublicLink(new URL(publicUrl(l, here)).search)).sort()) === JSON.stringify(Object.entries(l).sort())))
ck('the dataset is kept on a Web App link', publicUrl({ surface: 'web', view: 'home' }, { ...here, search: '?dataset=legacy&surface=web' }) === 'https://demo.example/?dataset=legacy&surface=web&view=home')
ck('Install message for opening an account page', installMessage('open', 'your Cart') === 'Install Adulis to open your Cart' && installMessage('open', 'your notifications') === 'Install Adulis to open your notifications')

console.log(`public-web: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
