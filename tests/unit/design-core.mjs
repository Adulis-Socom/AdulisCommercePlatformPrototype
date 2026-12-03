// DESIGN-003 (FR-032) / AUTH-STYLE-02 (FR-048): Adulis Core token contract. Pure maths on the implemented token map (no browser): `node tests/unit/design-core.mjs`.
// 1. The implemented roles are exactly the ADU-DS-01 JSON values (docs/references/design/Adulis_Design_Tokens_v1.0.json, an uncommitted local reference: compared
//    when present, SKIP noted when absent), and every role reaches its token. 2. Every pair of the JSON contrastAudit, computed with the exact WCAG 2.x formula from
//    the values coreTokens writes, meets its minimum and matches the JSON's ratio to 2 dp. 3. Pairs the app composes: toast, focus ring, Button family, status badges,
//    the sign-in labels on the Maritime navy and on the light panel composited over the darkest picture tone (the navy fallback).
import { existsSync, readFileSync } from 'node:fs'
import { ADULIS_CORE, CORE_AUDIT, CTO, BASELINE, PALETTES, CORE_ID, isExact } from '../../src/theme/palettes.ts'
import { coreTokens, ctoTokens, contrast, CORE_ROLE_TOKEN } from '../../src/theme/tokens.ts'
import { AUTH_BACKGROUNDS, AUTH_FALLBACK, DEFAULT_AUTH_BACKGROUND, parseAuthBackground } from '../../src/theme/auth-background.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 300)}`); ok ? pass++ : fail++ }
const r2 = n => Math.round(n * 100) / 100
const hex = rgb => '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()
const rgbOf = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
/** `fg` at `alpha` over the opaque `bg` (source-over), as the browser composites a translucent panel or label. */
const over = (fg, alpha, bg) => hex(rgbOf(fg).map((v, i) => v * alpha + rgbOf(bg)[i] * (1 - alpha)))

// ---- 1. exact values ----
ck('Adulis Core is registered after CTO, Baseline and CTO still present and unchanged', PALETTES.at(-1) === ADULIS_CORE && ADULIS_CORE.id === CORE_ID && isExact(ADULIS_CORE) && PALETTES[0] === BASELINE && BASELINE.light.primary === '#A04720' && CTO.light.accent === '#C4FE29' && !CTO.dark)
const JSON_PATH = new URL('../../docs/references/design/Adulis_Design_Tokens_v1.0.json', import.meta.url)
const J = existsSync(JSON_PATH) ? JSON.parse(readFileSync(JSON_PATH, 'utf8')) : null
if (!J) console.log('SKIP the ADU-DS-01 JSON is not on this machine: exact-value and ratio comparison with it not run (the implemented values are still audited below)')
for (const mode of ['light', 'dark']) {
  const C = ADULIS_CORE.exact[mode], T = coreTokens(ADULIS_CORE, mode)
  if (J) {
    const diff = Object.keys(J.modes[mode]).filter(k => J.modes[mode][k] !== C[k]).concat(Object.keys(C).filter(k => !(k in J.modes[mode])))
    ck(`${mode}: all ${Object.keys(C).length} roles equal the JSON exactly`, diff.length === 0 && Object.keys(C).length === 36, diff)
  }
  const unmapped = Object.keys(C).filter(role => T[CORE_ROLE_TOKEN[role][0]] !== C[role])
  ck(`${mode}: every role reaches its token with its exact value`, unmapped.length === 0, unmapped.map(r => `${r}: ${T[CORE_ROLE_TOKEN[r][0]]} != ${C[r]}`))
  ck(`${mode}: primary is neutral (ink in Light, pale in Dark) and is the shared Button primary; lime is the emphasis fill with dark ink`,
    T['--adulis-cta'] === C.primary && T['--adulis-cta-label'] === C.onPrimary && T['--adulis-emphasis'] === '#C4FE29' && T['--adulis-on-emphasis'] === '#111111' && (mode === 'light' ? C.primary === '#111111' : C.primary === '#F2F5F7'))
}
if (J) ck('CORE_AUDIT is the JSON contrastAudit pair list (27 per mode)', JSON.stringify(CORE_AUDIT) === JSON.stringify(J.contrastAudit.filter(x => x.mode === 'light').map(x => [x.foreground, x.background, x.minimum])) && J.contrastAudit.length === 54)

// ---- 2. the audit, from the implemented tokens ----
let audited = 0
for (const mode of ['light', 'dark']) {
  const T = coreTokens(ADULIS_CORE, mode)
  for (const [fg, bg, min] of CORE_AUDIT) {
    const ratio = contrast(T[CORE_ROLE_TOKEN[fg][0]], T[CORE_ROLE_TOKEN[bg][0]])
    const ref = J?.contrastAudit.find(x => x.mode === mode && x.foreground === fg && x.background === bg)
    ck(`${mode} ${fg} / ${bg}: ${r2(ratio)}:1 >= ${min}${ref ? ` (JSON ${ref.ratio})` : ''}`, ratio >= min && (!ref || (r2(ratio) === ref.ratio && ref.pass === ratio >= ref.minimum)), { ratio, ref })
    audited++
  }
}
ck('54 audit pairs computed', audited === 54)

// ---- 3. composed pairs ----
for (const mode of ['light', 'dark']) {
  const T = coreTokens(ADULIS_CORE, mode)
  const pairs = [
    ['toast text on its card (text / surface)', T['--adulis-text'], T['--adulis-surface'], 4.5],
    ...['success', 'info', 'danger', 'warning'].map(k => [`toast ${k} bar on the card`, T[`--adulis-${k}`], T['--adulis-surface'], 3]),
    ['toast close / muted on the card', T['--adulis-muted-text'], T['--adulis-surface'], 4.5],
    ...['background', 'surface', 'surface-secondary', 'selected'].map(k => [`focus ring on ${k}`, T['--adulis-focus-ring'], T[`--adulis-${k}`], 3]),
    ['Button primary label', T['--adulis-cta-label'], T['--adulis-cta'], 4.5], ['Button primary label (hover)', T['--adulis-cta-label'], T['--adulis-cta-hover'], 4.5],
    ['Button primary label (pressed)', T['--adulis-cta-label'], T['--adulis-cta-active'], 4.5],
    ['Button emphasis label', T['--adulis-on-emphasis'], T['--adulis-emphasis'], 4.5], ['Button emphasis label (hover)', T['--adulis-on-emphasis'], T['--adulis-emphasis-hover'], 4.5],
    ['Button destructive label', T['--adulis-on-danger-fill'], T['--adulis-danger-fill'], 4.5], ['Button destructive (hover)', T['--adulis-on-danger-fill'], T['--adulis-danger-hover'], 4.5],
    ['Button destructive (pressed)', T['--adulis-on-danger-fill'], T['--adulis-danger-active'], 4.5],
    ['Button secondary / text label (brand text on surface)', T['--adulis-primary-text'], T['--adulis-surface'], 4.5], ['brand text on the selected tint', T['--adulis-primary-text'], T['--adulis-selected'], 4.5],
    ['Button disabled label', T['--adulis-disabled-text'], T['--adulis-disabled-bg'], 4.5],
    ...['success', 'warning', 'danger', 'info', 'courier'].map(k => [`solid ${k} badge label (on-status)`, T['--adulis-on-status'], T[`--adulis-${k}`], 4.5]),
    ...['success', 'warning', 'danger', 'info', 'courier'].map(k => [`${k} text on the surface`, T[`--adulis-${k}`], T['--adulis-surface'], 4.5]),
    ['like heart on the surface (UI graphic)', T['--adulis-like'], T['--adulis-surface'], 3],
    ['Operator accent on the Operator surface', T['--adulis-operator-accent'], T['--adulis-operator-surface'], 4.5], ['Operator muted on the Operator raised', T['--adulis-operator-muted'], T['--adulis-operator-raised'], 4.5],
    ['lime on the fixed ink bands (Guide header, Courier camera)', T['--adulis-accent-on-dark'], T['--adulis-ink'], 4.5],
    ['inverse text on the ink bands', T['--adulis-inverse-text'], T['--adulis-ink'], 4.5],
    ['secondary text on the background', T['--adulis-secondary-text'], T['--adulis-background'], 4.5],
  ]
  for (const [label, fg, bg, min] of pairs) ck(`${mode} ${label}: ${r2(contrast(fg, bg))}:1 >= ${min}`, contrast(fg, bg) >= min, { fg, bg })
}
console.log(`INFO lime on white ${r2(contrast('#C4FE29', '#FFFFFF'))}:1 (never text on white); raw CTO gray ${r2(contrast('#7E8494', '#FFFFFF'))}:1 and red ${r2(contrast('#EF4444', '#FFFFFF'))}:1 on white (borderStrong / like only, never small text)`)
const LT = coreTokens(ADULIS_CORE, 'light')
ck('the raw CTO gray is only the strong border (3:1 UI), never the muted text', LT['--adulis-border-strong'] === '#7E8494' && LT['--adulis-muted-text'] !== '#7E8494' && LT['--adulis-secondary-text'] !== '#7E8494')
ck('the raw CTO red is only the like fill, never the danger text', LT['--adulis-like'] === '#EF4444' && LT['--adulis-danger'] !== '#EF4444')
ck('CTO keeps its lime primary call to action (unchanged)', ctoTokens(CTO)['--adulis-cta'] === '#C4FE29')

// ---- AUTH-STYLE-02: the sign-in backgrounds ----
ck('three backgrounds, Maritime Wave default, fallback #193449 (ADU-DS-01 p.8)', AUTH_BACKGROUNDS.map(b => b.name).join('|') === 'Maritime Wave|Ship Icon Retail|Premium Lifestyle' && DEFAULT_AUTH_BACKGROUND === 'maritime' && AUTH_FALLBACK === '#193449')
ck('a stored value parses back to a known id; anything else is the default', parseAuthBackground('retail') === 'retail' && parseAuthBackground('lifestyle') === 'lifestyle' && parseAuthBackground('webp') === 'maritime' && parseAuthBackground(undefined) === 'maritime' && parseAuthBackground({}) === 'maritime')
// Maritime: light labels on the navy (index.css .auth-maritime restates the neutral tokens; label = text-secondary 86% white, muted 72%, danger #FFB4AC).
for (const [label, fg, alpha] of [['label (86% white)', '#FFFFFF', 0.86], ['hint (72% white)', '#FFFFFF', 0.72], ['title (white)', '#FFFFFF', 1], ['error #FFB4AC', '#FFB4AC', 1]]) {
  const c = over(fg, alpha, AUTH_FALLBACK)
  ck(`Maritime ${label} on the navy: ${r2(contrast(c, AUTH_FALLBACK))}:1 >= 4.5`, contrast(c, AUTH_FALLBACK) >= 4.5)
}
// Retail panel: rgba(255,255,255,0.92) over the darkest tone the pictures (or the fallback) put under it, the navy.
const panel = over('#FFFFFF', 0.92, AUTH_FALLBACK)
for (const [label, fg] of [['title #111111', '#111111'], ['label/secondary #414754', '#414754'], ['hint/muted #596170', '#596170'], ['error #B4232B', '#B4232B'], ['link/info #2454B5', '#2454B5']]) {
  ck(`light panel ${label} on the panel composited over navy (${panel}): ${r2(contrast(fg, panel))}:1 >= 4.5`, contrast(fg, panel) >= 4.5)
}
ck(`light panel input border #7E8494 on the input (white) >= 3 (${r2(contrast('#7E8494', '#FFFFFF'))})`, contrast('#7E8494', '#FFFFFF') >= 3)
ck(`light panel focus ring #2856C1 on the panel >= 3 (${r2(contrast('#2856C1', panel))})`, contrast('#2856C1', panel) >= 3)
ck(`Maritime focus ring #9BB9FF on the navy >= 3 (${r2(contrast('#9BB9FF', AUTH_FALLBACK))})`, contrast('#9BB9FF', AUTH_FALLBACK) >= 3)
ck(`light-tone top bar: navy #193449 on the light back button (86% white over navy, worst case ${over('#FFFFFF', 0.86, AUTH_FALLBACK)}) >= 4.5`, contrast('#193449', over('#FFFFFF', 0.86, AUTH_FALLBACK)) >= 4.5)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
