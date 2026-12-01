// BUYER-FIX-05 (FR-023): the Buyer phone number's pure rules (normalise, format, mask, conflict check). No browser.
import { formatPhone, maskPhone, normalizePhone, phoneOwner, phonesOf } from '../../src/buyer-phone.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 300)}`); ok ? pass++ : fail++ }

// Every accepted spelling of one number gives the same canonical +251 form.
const spellings = ['912345678', '9 12 34 56 78', '0912345678', '09 12 34 56 78', '+251912345678', '+251 912 345 678', '251912345678', '00251912345678', '(0)9-12-34-56-78'.replace('(0)', '0'), ' +251 (9) 12.34.56.78 ']
for (const input of spellings) { const r = normalizePhone(input); ck(`accepts "${input}"`, r.ok && r.e164 === '+251912345678', r) }
ck('a 7-prefixed mobile is accepted', normalizePhone('0712345678').ok && normalizePhone('712345678').e164 === '+251712345678')

// Rejections, each with its own reason.
const bad = { '': /Enter a phone number/, '   ': /Enter a phone number/, '91234567': /9-digit/, '9123456789': /9-digit/, '0812345678': /9-digit/, '0112345678': /9-digit/, '+254712345678': /Ethiopian/, '+1 555 123 4567': /Ethiopian/, 'abc': /digits only/, '09123x5678': /digits only/, '9+12345678': /\+ can only start/ }
for (const [input, why] of Object.entries(bad)) { const r = normalizePhone(input); ck(`rejects ${JSON.stringify(input)}`, !r.ok && why.test(r.reason), r) }

// Normalisation is idempotent and format/mask agree with the canonical form.
ck('canonical form normalises to itself', normalizePhone('+251912345678').e164 === '+251912345678')
ck('format groups the national number', formatPhone('+251912345678') === '+251 912 345 678' && formatPhone('not a number') === 'not a number')
ck('mask keeps the first national digit and the last two (the Sign-in details style)', maskPhone('+251912345678') === '+251 9•• ••• •78' && maskPhone('x') === 'x')
ck('formatted output round-trips', normalizePhone(formatPhone('+251712345678')).e164 === '+251712345678')

// Conflicts: only OTHER accounts count, the owner is named for the caller, a free number is null.
const owners = { 'BY-01': '+251911111111', 'BY-02': '+251922222222' }
ck('another account\'s number conflicts', phoneOwner('+251922222222', owners, 'BY-01') === 'BY-02')
ck('the account\'s own number is not a conflict with itself', phoneOwner('+251911111111', owners, 'BY-01') === null)
ck('a free number is free', phoneOwner('+251933333333', owners, 'BY-01') === null)
ck('conflict is decided on the canonical form (any spelling)', phoneOwner(normalizePhone('0922 222 222').e164, owners, 'BY-03') === 'BY-02')

// Reading the workspace: only this dataset's MVP slices with a phone; other datasets, modes and Buyers without one are ignored.
const buyers = { 'marketplace|mvp|BY-01': { phone: '+251911111111' }, 'marketplace|mvp|BY-02': {}, 'marketplace|isolated|BY-03': { phone: '+251933333333' }, 'legacy|mvp|BY-04': { phone: '+251944444444' } }
ck('phonesOf reads this dataset\'s MVP slices only', JSON.stringify(phonesOf(buyers, 'marketplace')) === JSON.stringify({ 'BY-01': '+251911111111' }), phonesOf(buyers, 'marketplace'))

console.log(`buyer-phone: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
