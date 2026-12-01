// COMP-FIX-01 (FR-029): Companion stock entry validation (src/inventory.ts). `node tests/unit/inventory.mjs`
import { checkQuantity, describeStockChange } from '../../src/inventory.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 300)}`); ok ? pass++ : fail++ }
const MAX = 100000
const val = t => { const r = checkQuantity(t, MAX); return r.ok ? r.value : null }
const msg = t => { const r = checkQuantity(t, MAX); return r.ok ? null : r.message }

ck('whole numbers are accepted as typed: 0, 7, 100000, " 42 ", leading zeros', val('0') === 0 && val('7') === 7 && val('100000') === 100000 && val(' 42 ') === 42 && val('007') === 7)
ck('an absolute quantity is returned, never an increment: "5" is 5', val('5') === 5)
ck('blank is refused with a sentence', /Enter the quantity/.test(msg('') ?? '') && /Enter the quantity/.test(msg('   ') ?? ''))
ck('negative is refused, not clamped to 0', /cannot be negative/.test(msg('-1') ?? '') && msg('-0') !== null)
ck('decimals are refused, not rounded', ['1.5', '3.', '.5', '2,5'].every(t => /whole number/.test(msg(t) ?? '')), ['1.5', '3.', '.5', '2,5'].map(msg))
ck('non-digits, exponents, signs and words are refused', ['abc', '1e3', '+5', '12a', '1 2', '０'].every(t => /digits only/.test(msg(t) ?? '')), ['abc', '1e3', '+5', '12a', '1 2'].map(msg))
ck('above the maximum is refused with the maximum named, not clamped', /most you can enter is 100,000/.test(msg('100001') ?? '') && msg('99999999999999999999') !== null && val('100000') === 100000)
ck('every refusal says nothing was changed', ['', '-1', '1.5', 'abc', '100001'].every(t => /Nothing was changed\./.test(msg(t) ?? '')))
ck('a custom maximum is honoured', val('10') === 10 && checkQuantity('11', 10).ok === false)
ck('confirmation names the row and both quantities', describeStockChange('Linen Overshirt, M / Olive', 12, 20) === 'Updated Linen Overshirt, M / Olive: 12 → 20 in stock.' && /already 12/.test(describeStockChange('x', 12, 12)))

console.log(`\ninventory: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
