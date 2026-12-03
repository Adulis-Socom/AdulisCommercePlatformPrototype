// ORIGIN-01 (FR-034): writes src/countries/iso3166-1-alpha2.json, the pinned country/territory list Product authoring offers as the
// manufacturing country. Offline and deterministic: the 249 officially assigned ISO 3166-1 alpha-2 code elements are written out below
// (code list unchanged since South Sudan, SS, 2011-08-09; later ISO changes renamed entries but added or removed no alpha-2 code), and the
// English names come from the Unicode CLDR data bundled with this Node (Intl.DisplayNames). No network. `pnpm run countries:build`
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'

const CODES = `
AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ
BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ
CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ
DE DJ DK DM DO DZ
EC EE EG EH ER ES ET
FI FJ FK FM FO FR
GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY
HK HM HN HR HT HU
ID IE IL IM IN IO IQ IR IS IT
JE JM JO JP
KE KG KH KI KM KN KP KR KW KY KZ
LA LB LC LI LK LR LS LT LU LV LY
MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ
NA NC NE NF NG NI NL NO NP NR NU NZ
OM
PA PE PF PG PH PK PL PM PN PR PS PT PW PY
QA
RE RO RS RU RW
SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ
TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ
UA UG UM US UY UZ
VA VC VE VG VI VN VU
WF WS
YE YT
ZA ZM ZW
`.trim().split(/\s+/)

const EXPECTED = 249
if (CODES.length !== EXPECTED) throw new Error(`expected ${EXPECTED} codes, got ${CODES.length}`)
if (new Set(CODES).size !== CODES.length) throw new Error('duplicate code')
if (CODES.some(c => !/^[A-Z]{2}$/.test(c))) throw new Error('malformed code')
if ([...CODES].sort().join() !== CODES.join()) throw new Error('codes must stay in alphabetical order')

const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' })
const countries = CODES.map(code => {
  const name = names.of(code)
  if (!name || name === code) throw new Error(`no English name for ${code}`)
  return { code, name }
})

const out = {
  source: 'ISO 3166-1 alpha-2, officially assigned code elements (ISO 3166 Maintenance Agency); code list as of 2011-08-09 (SS added), unchanged in later ISO 3166-1 editions',
  names: `Unicode CLDR ${process.versions.cldr} English territory names (Node ${process.versions.node}, ICU ${process.versions.icu}, Intl.DisplayNames)`,
  version: '2026-12-03',
  count: countries.length,
  codesSha256: createHash('sha256').update(CODES.join(',')).digest('hex'),
  countries,
}
const target = new URL('../../src/countries/iso3166-1-alpha2.json', import.meta.url)
writeFileSync(target, JSON.stringify(out, null, 1) + '\n')
console.log(`wrote ${countries.length} countries (${out.names})`)
