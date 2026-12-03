/* ═══════════════════════════════════════════════
   01 — FOUNDATIONS
   Adulis Design System Reference Board
═══════════════════════════════════════════════ */

import { useEffect, useState } from 'react'
import { ORDERS, PRODUCTS, REFERENCE_SAMPLES, SELLERS, SURFACE_DEFAULTS, formatClock12, formatEtb, orderStateAt, orderTotals, stateTime } from '../demo-data'
import { isLegacy } from '../marketplace/registry'
import { OPERATIONS } from '../marketplace/import'
import { useThemeLab } from '../theme/ThemeProvider'
import { ADULIS_CORE, CORE_AUDIT, paletteById, type CoreRole } from '../theme/palettes'
import { CORE_ROLE_TOKEN, contrast } from '../theme/tokens'

export default function Foundations() {
  return (
    <div style={{ fontFamily: 'var(--font-body)', color: 'var(--color-text-primary)', background: 'var(--color-background)' }}>
      <FoundationsHeader />
      <div className="max-w-6xl mx-auto px-8 pb-24 space-y-20">
        <ColorTokens />
        <CoreSystem />
        <TypographyScale />
        <SpacingSystem />
        <RadiusTokens />
        <ElevationTokens />
        <LayoutGrid />
        <IconSystem />
        <AccessibilityChecks />
      </div>
    </div>
  )
}

/* ─── Section label ─── */
function FoundationsHeader() {
  return (
    <div
      className="border-b"
      style={{ borderColor: 'var(--color-border)', paddingTop: 48, paddingBottom: 40, marginBottom: 0 }}
    >
      <div className="max-w-6xl mx-auto px-8">
        <div
          style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.12em', color: 'var(--color-text-muted)', marginBottom: 12 }}
        >
          01 — ADULIS DESIGN FOUNDATIONS
        </div>
        <h1
          style={{ fontFamily: 'var(--font-display)', fontSize: 36, fontWeight: 600, margin: '0 0 12px', color: 'var(--color-text-primary)', lineHeight: 1.1 }}
        >
          Visual Foundation
        </h1>
        <p style={{ fontSize: 16, color: 'var(--color-text-secondary)', margin: 0, lineHeight: 1.65, maxWidth: 580 }}>
          Tokens, scales, and patterns that underpin every Adulis product surface —
          consumer mobile, public web, seller operations, and operator control plane.
        </p>
      </div>
    </div>
  )
}

function SectionHeading({ label, title, desc }: { label: string; title: string; desc?: string }) {
  return (
    <div className="mb-8">
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.14em', color: 'var(--color-text-muted)', marginBottom: 6 }}>
        {label}
      </div>
      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 600, margin: '0 0 8px', color: 'var(--color-text-primary)' }}>
        {title}
      </h2>
      {desc && <p style={{ fontSize: 14, color: 'var(--color-text-secondary)', margin: 0, lineHeight: 1.6 }}>{desc}</p>}
    </div>
  )
}

/* ═══════════════════════════════════════════════
   COLOR TOKENS
═══════════════════════════════════════════════ */

// DESIGN-003: every row shows the value in effect now (the Theme Lab system and mode), read from the document, never a stale copy.
const COLOR_GROUPS: { group: string; dark?: boolean; tokens: { var: string; label: string; usage: string }[] }[] = [
  {
    group: 'Brand / Primary',
    tokens: [
      { var: '--color-brand',        label: 'Brand / Primary',  usage: 'Primary actions, active states. Neutral ink (Light) / pale (Dark) under Adulis Core' },
      { var: '--color-brand-light',  label: 'Brand Light',      usage: 'Hover states, lighter accent contexts' },
      { var: '--color-brand-muted',  label: 'Brand Muted',      usage: 'Tinted backgrounds, active nav, soft chips' },
      { var: '--color-brand-dark',   label: 'Brand Dark',       usage: 'Pressed states, text on brand-muted surfaces' },
      { var: '--color-on-brand',     label: 'On Brand',         usage: 'Text and icons on a brand fill' },
    ],
  },
  {
    group: 'Background & Surface',
    tokens: [
      { var: '--color-background',       label: 'Background',       usage: 'Page canvas' },
      { var: '--color-surface',          label: 'Surface',          usage: 'Cards, panels, inputs' },
      { var: '--color-surface-raised',   label: 'Surface Raised',   usage: 'Sidebar fills, hover backgrounds, code blocks' },
      { var: '--color-surface-selected', label: 'Surface Selected', usage: 'Selected rows and options (ADU-DS-01 surfaceSelected)' },
    ],
  },
  {
    group: 'Text',
    tokens: [
      { var: '--color-text-primary',   label: 'Text Primary',   usage: 'Headlines, labels, primary content' },
      { var: '--color-text-secondary', label: 'Text Secondary', usage: 'Body copy, secondary labels' },
      { var: '--color-text-muted',     label: 'Text Muted',     usage: 'Placeholders, metadata, timestamps (AA on the surfaces)' },
      { var: '--color-text-inverse',   label: 'Text Inverse',   usage: 'Text on dark/colored surfaces' },
      { var: '--color-accent-text',    label: 'Accent Text',    usage: 'Lime-family text: olive on Light, lime on Dark (ADU-DS-01 accentText)' },
    ],
  },
  {
    group: 'Border & Focus',
    tokens: [
      { var: '--color-border',        label: 'Border',        usage: 'Decorative dividers, card outlines' },
      { var: '--color-border-strong', label: 'Border Strong', usage: 'Input and control boundaries (3:1)' },
      { var: '--adulis-focus-ring',   label: 'Focus Ring',    usage: 'Keyboard focus outline, 3 px + 2 px offset' },
    ],
  },
  {
    group: 'Actions',
    tokens: [
      { var: '--adulis-cta',         label: 'Button Primary',  usage: 'Shared Button primary fill' },
      { var: '--adulis-emphasis',    label: 'Button Emphasis', usage: 'Lime emphasis fill under Adulis Core (dark label); the primary elsewhere' },
      { var: '--adulis-danger-fill', label: 'Destructive',     usage: 'Shared Button destructive fill' },
      { var: '--color-like',         label: 'Like',            usage: 'Like heart fill' },
      { var: '--color-disabled-bg',  label: 'Disabled BG',     usage: 'Disabled control fill' },
      { var: '--color-disabled-text', label: 'Disabled Text',  usage: 'Disabled control label' },
    ],
  },
  {
    group: 'Semantic',
    tokens: [
      { var: '--color-success',    label: 'Success',    usage: 'Saved, Verified, Completed, Established' },
      { var: '--color-success-bg', label: 'Success BG', usage: 'Success badge backgrounds' },
      { var: '--color-warning',    label: 'Warning',    usage: 'Low stock, pending, New trust level' },
      { var: '--color-warning-bg', label: 'Warning BG', usage: 'Warning badge backgrounds' },
      { var: '--color-danger',     label: 'Danger',     usage: 'Refusal, error, restricted, destructive' },
      { var: '--color-danger-bg',  label: 'Danger BG',  usage: 'Error badge backgrounds' },
      { var: '--color-info',       label: 'Information', usage: 'Informational states, processing' },
      { var: '--color-info-bg',    label: 'Info BG',    usage: 'Info badge backgrounds' },
      { var: '--color-courier',    label: 'Courier',    usage: 'Logistics context, Courier availability' },
      { var: '--color-courier-muted', label: 'Courier BG', usage: 'Courier badge backgrounds' },
    ],
  },
  {
    group: 'Data Visualisation',
    tokens: [1, 2, 3, 4, 5, 6].map(i => ({ var: `--color-chart-${i}`, label: `Chart ${i}`, usage: 'Categorical series, in this order; label every series' })),
  },
  {
    group: 'Operator Console',
    dark: true,
    tokens: [
      { var: '--color-operator-bg',      label: 'Operator BG',      usage: 'Operator Console page canvas' },
      { var: '--color-operator-surface', label: 'Operator Surface', usage: 'Cards, panels in Operator Console' },
      { var: '--color-operator-raised',  label: 'Operator Raised',  usage: 'Hover, nested surfaces' },
      { var: '--color-operator-border',  label: 'Operator Border',  usage: 'Dividers in Operator surfaces' },
      { var: '--color-operator-text',    label: 'Operator Text',    usage: 'Primary text in Operator Console' },
      { var: '--color-operator-muted',   label: 'Operator Muted',   usage: 'Secondary text, labels' },
      { var: '--color-operator-accent',  label: 'Operator Accent',  usage: 'Active highlights' },
    ],
  },
]

/** The values in effect now: read after ThemeProvider has written the chosen system (its layout effect runs before this passive one). */
function useLiveTokens(names: string[]): Record<string, string> {
  const { choice, mode } = useThemeLab()
  const [values, setValues] = useState<Record<string, string>>({})
  const key = names.join()
  useEffect(() => {
    const cs = getComputedStyle(document.documentElement)
    setValues(Object.fromEntries(key.split(',').map(n => [n, cs.getPropertyValue(n).trim()])))
  }, [choice.palette, mode, key])
  return values
}

const shown = (value: string | undefined) => (value ? (/^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() : value) : '…')
const isHex = (value: string | undefined): value is string => !!value && /^#[0-9a-f]{6}$/i.test(value)
const level = (ratio: number) => (ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'AA Large' : 'Fail')

const TRUST_COLORS = [
  { level: 'NEW',         color: '#B87C20', bg: '#FDF3E1', desc: 'Recently admitted. Reduced fulfilment permissions.' },
  { level: 'REBUILDING',  color: '#C2372D', bg: '#FDECEA', desc: 'Recovering from negative signals. Restricted.' },
  { level: 'ESTABLISHED', color: '#2D5CC2', bg: '#EBF0FC', desc: 'Solid operational track record.' },
  { level: 'TRUSTED',     color: '#2D7A4F', bg: '#EAF5EE', desc: 'Highest trust tier. Expanded permissions.' },
]

function ColorTokens() {
  const [copied, setCopied] = useState<string | null>(null)
  const live = useLiveTokens(COLOR_GROUPS.flatMap(group => group.tokens.map(token => token.var)))

  function copy(text: string, key: string) {
    navigator.clipboard?.writeText(text).catch(() => {})
    setCopied(key)
    setTimeout(() => setCopied(null), 1200)
  }

  return (
    <section>
      <SectionHeading
        label="COLORS"
        title="Color Tokens"
        desc="Semantic tokens only. Never reference raw hex values in product screens — always use CSS custom properties. Values shown are the ones in effect for the Theme Lab system and mode now."
      />

      <div className="space-y-8">
        {COLOR_GROUPS.map(group => (
          <div key={group.group}>
            <div
              className="text-xs font-semibold uppercase tracking-widest mb-3"
              style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)' }}
            >
              {group.group}
            </div>
            <div
              className="rounded-xl border overflow-hidden"
              style={{ borderColor: 'var(--color-border)', background: group.dark ? 'var(--color-operator-bg)' : 'var(--color-surface)' }}
            >
              {group.tokens.map((token, i) => {
                const isDark = group.dark
                const isCopied = copied === token.var
                const value = shown(live[token.var])
                return (
                  <div
                    key={token.var}
                    className="flex items-center gap-4 px-5 py-3 border-b last:border-b-0 transition-colors"
                    style={{
                      borderColor: isDark ? 'var(--color-operator-border)' : 'var(--color-border)',
                      background: 'transparent',
                    }}
                  >
                    {/* Swatch */}
                    <button
                      className="flex-shrink-0 rounded-lg border cursor-pointer transition-transform hover:scale-105"
                      style={{
                        width: 40,
                        height: 40,
                        background: `var(${token.var})`,
                        borderColor: isDark ? 'var(--color-operator-border)' : 'var(--color-border)',
                      }}
                      onClick={() => copy(value, token.var)}
                      title="Copy value"
                      aria-label={`Copy ${token.label} value`}
                    />
                    {/* Token name */}
                    <div className="flex-shrink-0" style={{ minWidth: 220 }}>
                      <div
                        className="text-xs font-medium"
                        style={{ fontFamily: 'var(--font-mono)', color: isDark ? 'var(--color-operator-muted)' : 'var(--color-text-muted)' }}
                      >
                        var({token.var})
                      </div>
                      <div
                        className="text-sm font-semibold mt-0.5"
                        style={{ color: isDark ? 'var(--color-operator-text)' : 'var(--color-text-primary)' }}
                      >
                        {token.label}
                      </div>
                    </div>
                    {/* Hex */}
                    <button
                      className="flex-shrink-0 text-xs rounded px-2 py-1 transition-colors font-mono"
                      style={{
                        fontFamily: 'var(--font-mono)',
                        background: isCopied ? 'var(--color-success-bg)' : (isDark ? 'var(--color-operator-surface)' : 'var(--color-surface-raised)'),
                        color: isCopied ? 'var(--color-success)' : (isDark ? 'var(--color-operator-muted)' : 'var(--color-text-muted)'),
                        border: `1px solid ${isDark ? 'var(--color-operator-border)' : 'var(--color-border)'}`,
                        maxWidth: 220,
                        overflowWrap: 'anywhere',
                      }}
                      onClick={() => copy(value, token.var)}
                    >
                      {isCopied ? '✓ copied' : value}
                    </button>
                    {/* Usage */}
                    <div className="flex-1 text-sm" style={{ color: isDark ? 'var(--color-operator-muted)' : 'var(--color-text-muted)' }}>
                      {token.usage}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ))}

        {/* Trust levels */}
        <div>
          <div className="text-xs font-semibold uppercase tracking-widest mb-3" style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)' }}>
            Trust Level Colors
          </div>
          <div
            className="rounded-xl border p-5"
            style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}
          >
            <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
              {TRUST_COLORS.map(t => (
                <div
                  key={t.level}
                  className="rounded-xl p-4 border"
                  style={{ background: t.bg, borderColor: t.color + '40' }}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <span
                      className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold"
                      style={{ background: t.bg, color: t.color, border: `1.5px solid ${t.color}`, fontFamily: 'var(--font-mono)' }}
                    >
                      {t.level}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: t.color, margin: 0 }}>{t.desc}</p>
                  <div className="flex gap-2 mt-2">
                    <span className="text-xs font-mono" style={{ color: t.color + 'AA', fontFamily: 'var(--font-mono)' }}>{t.color}</span>
                    <span className="text-xs font-mono" style={{ color: t.color + 'AA', fontFamily: 'var(--font-mono)' }}>{t.bg}</span>
                  </div>
                </div>
              ))}
            </div>
            <div
              className="mt-4 pt-4 border-t text-xs"
              style={{ borderColor: 'var(--color-border)', color: 'var(--color-text-muted)' }}
            >
              Trust is <strong style={{ color: 'var(--color-text-secondary)' }}>read-only</strong>. It cannot be purchased, manually typed by Operators, or edited by Sellers.
              Valid levels: <code style={{ fontFamily: 'var(--font-mono)' }}>NEW · REBUILDING · ESTABLISHED · TRUSTED</code>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ═══════════════════════════════════════════════
   ADULIS CORE (DESIGN-003, ADU-DS-01 v1.0 proposed)
═══════════════════════════════════════════════ */

const CORE_CONTRACT = [
  ['Type', 'Fraunces 600 display 36/44, screen 28/36, section 22/28; Outfit card 18/24, body 16/24, button 14/20, caption 12/16, metric 700 32/40 tabular; DM Mono IDs 12/18 (families unchanged)'],
  ['Spacing', '4 px scale: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96; mobile padding 16, cards 12-16, desktop 24-32'],
  ['Radius', 'badge 4 (--radius-sm), field/button 8 (--radius-md), card 12 (--radius-lg), sheet 24 (--radius-2xl), pill (--radius-full)'],
  ['Motion', '120 ms micro, 180 ms toast/menu, 240 ms sheet; ease-out in, ease-in out; reduced motion removes transforms'],
  ['Targets', '44 x 44 px mobile, 40 px desktop; 2-3 px focus ring with offset, visible in both modes'],
  ['Toast', 'one shared host; 3 s success/info, errors persist; max 3 stacked (UX-FEEDBACK-01)'],
] as const

/** The Adulis Core roles, both modes, where each lands, and the ADU-DS-01 contrast audit computed from these exact values. */
function CoreSystem() {
  const { choice } = useThemeLab()
  const audit = (['light', 'dark'] as const).flatMap(mode => CORE_AUDIT.map(([fg, bg, min]) => ({ mode, fg, bg, min, ratio: contrast(ADULIS_CORE.exact[mode][fg], ADULIS_CORE.exact[mode][bg]) })))
  const passed = audit.filter(a => a.ratio >= a.min).length
  const swatch = (color: string) => <span aria-hidden="true" className="inline-block rounded align-middle" style={{ width: 16, height: 16, background: color, border: '1px solid var(--color-border-strong)', marginRight: 6 }} />
  return (
    <section data-core-system>
      <SectionHeading
        label="ADULIS CORE · ADU-DS-01 v1.0 PROPOSED"
        title="Adulis Core (CTO refined)"
        desc={`A selectable Theme Lab system in Light and Dark (System follows the device). Every semantic role below is the exact value of the design tokens JSON, mapped onto the existing variables; Baseline, CTO and the other systems are unchanged. ${choice.palette === ADULIS_CORE.id ? 'Adulis Core is the system in effect.' : `In effect now: ${paletteById(choice.palette)?.name ?? 'Baseline'}.`}`}
      />
      <div className="rounded-xl border overflow-x-auto" style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}>
        <table className="w-full text-sm" style={{ borderCollapse: 'collapse', minWidth: 560 }}>
          <thead>
            <tr style={{ background: 'var(--color-surface-raised)', color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
              <th className="px-4 py-2 text-left font-semibold">Role</th><th className="px-4 py-2 text-left font-semibold">Light</th><th className="px-4 py-2 text-left font-semibold">Dark</th><th className="px-4 py-2 text-left font-semibold">Implemented on</th>
            </tr>
          </thead>
          <tbody>
            {(Object.keys(ADULIS_CORE.exact.light) as CoreRole[]).map(role => (
              <tr key={role} style={{ borderTop: '1px solid var(--color-border)' }}>
                <td className="px-4 py-1.5 font-semibold" style={{ color: 'var(--color-text-primary)' }}>{role}</td>
                <td className="px-4 py-1.5 whitespace-nowrap" style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-text-secondary)' }}>{swatch(ADULIS_CORE.exact.light[role])}{ADULIS_CORE.exact.light[role]}</td>
                <td className="px-4 py-1.5 whitespace-nowrap" style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-text-secondary)' }}>{swatch(ADULIS_CORE.exact.dark[role])}{ADULIS_CORE.exact.dark[role]}</td>
                <td className="px-4 py-1.5" style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--color-text-muted)' }}>{CORE_ROLE_TOKEN[role][1]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-6 grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
        <div className="rounded-xl border p-5" style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }} data-core-audit>
          <div className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)' }}>Contrast audit</div>
          <p className="text-sm" style={{ color: 'var(--color-text-primary)', margin: 0 }}><strong>{passed}/{audit.length}</strong> specified pairs meet their minimum (WCAG 2.x relative luminance; 4.5:1 text, 3:1 graphics and large text).</p>
          <ul className="mt-3 space-y-1 text-xs" style={{ color: 'var(--color-text-secondary)', fontFamily: 'var(--font-mono)', margin: 0, paddingLeft: 0, listStyle: 'none' }}>
            {CORE_AUDIT.map(([fg, bg, min]) => {
              const [l, d] = (['light', 'dark'] as const).map(mode => contrast(ADULIS_CORE.exact[mode][fg], ADULIS_CORE.exact[mode][bg]))
              return <li key={`${fg}/${bg}`}>{fg} / {bg}: {l.toFixed(2)} · {d.toFixed(2)} (min {min})</li>
            })}
          </ul>
          <p className="mt-3 text-xs" style={{ color: 'var(--color-text-muted)', margin: '12px 0 0' }}>A passing token audit is not a claim of WCAG compliance of the running app: photo overlays, transparency and focus states are checked at runtime.</p>
        </div>
        <div className="rounded-xl border p-5" style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}>
          <div className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)' }}>Contract</div>
          <dl className="space-y-2 text-sm" style={{ margin: 0 }}>
            {CORE_CONTRACT.map(([term, text]) => (
              <div key={term}><dt className="font-semibold" style={{ color: 'var(--color-text-primary)' }}>{term}</dt><dd style={{ margin: 0, color: 'var(--color-text-secondary)' }}>{text}</dd></div>
            ))}
          </dl>
          <p className="mt-3 text-xs" style={{ color: 'var(--color-text-muted)', margin: '12px 0 0' }}>Rules: primary is neutral; lime is the emphasis action with dark ink, never small text on white; the raw CTO gray #7E8494 is only the strong border and the raw red #EF4444 only the Like fill; status uses a label as well as colour.</p>
        </div>
      </div>
    </section>
  )
}

/* ═══════════════════════════════════════════════
   TYPOGRAPHY SCALE
═══════════════════════════════════════════════ */

// Samples that name demo records read them from the canonical module (WO-001): the default Seller, Product and Order at
// the 10:25 snapshot, and the reference sample Products.
// DEMO-002: on the marketplace dataset the Order samples are the first completed Courier Delivery Order of the supplied dataset and the Product samples are the primary Seller's
// first two Products, so no historical identity reaches this board.
const MP_ORDER = isLegacy ? null : OPERATIONS.orders.find(o => o.fulfilment_mode === 'COURIER_DELIVERY' && o.status === 'COMPLETED' && o.delivery_etb > 0)!
const MP_PICKUP = MP_ORDER && OPERATIONS.order_events.find(e => e.order_id === MP_ORDER.order_id && e.state === 'PICKUP_VERIFIED')!.at
// shortcut: the marketplace order id is cast to the seeded id union here, once; the legacy-only branches below never read it on the marketplace dataset
const SAMPLE_ORDER = (isLegacy ? SURFACE_DEFAULTS.order : MP_ORDER!.order_id) as typeof SURFACE_DEFAULTS.order
const SAMPLE_TOTAL = MP_ORDER ? `ETB ${MP_ORDER.total_etb.toLocaleString('en-US')}` : formatEtb(orderTotals(SAMPLE_ORDER).total)
const MP_PRODUCTS = isLegacy ? [] : Object.values(PRODUCTS).filter(p => p.seller === SURFACE_DEFAULTS.seller).slice(0, 2)
const BODY_PRODUCT = isLegacy ? PRODUCTS[REFERENCE_SAMPLES.bodyProduct] : MP_PRODUCTS[1]
const BODY_SAMPLE = isLegacy ? `${BODY_PRODUCT.name} — ${BODY_PRODUCT.description}` : `${BODY_PRODUCT.name} — ${SELLERS[SURFACE_DEFAULTS.seller].name}, ${SELLERS[SURFACE_DEFAULTS.seller].area}`
const TITLE_SAMPLE = isLegacy ? PRODUCTS[REFERENCE_SAMPLES.titleProduct].name : MP_PRODUCTS[0].name
const PICKUP_SAMPLE = isLegacy ? `Pickup confirmed — ${formatClock12(stateTime(SAMPLE_ORDER, 'Pickup Verified')!)} · Courier is delivering your order` : `Pickup confirmed — ${MP_PICKUP!.slice(11, 16)} · Courier is delivering your order`
const FULFILMENT_SAMPLE = isLegacy ? `${ORDERS[SAMPLE_ORDER].fulfilment} · ${formatEtb(orderTotals(SAMPLE_ORDER).delivery)}` : `Courier Delivery · ETB ${MP_ORDER!.delivery_etb.toLocaleString('en-US')}`
const ORDER_STATE_SAMPLE = isLegacy ? orderStateAt(SAMPLE_ORDER)!.toUpperCase() : MP_ORDER!.status.replace(/_/g, ' ')

const TYPE_SCALE = [
  {
    label: 'Display',
    tag: 'display',
    fontFamily: 'var(--font-display)',
    fontSize: 48,
    fontWeight: 600,
    lineHeight: 1.05,
    letterSpacing: '-0.02em',
    sample: 'Discover products.',
    usage: 'Hero headings on Company Website. Fraunces — optical size opsz auto.',
  },
  {
    label: 'H1',
    tag: 'h1',
    fontFamily: 'var(--font-display)',
    fontSize: 36,
    fontWeight: 600,
    lineHeight: 1.1,
    letterSpacing: '-0.015em',
    sample: SELLERS[SURFACE_DEFAULTS.seller].name,
    usage: 'Page-level headings, Storefront name, major Console sections.',
  },
  {
    label: 'H2',
    tag: 'h2',
    fontFamily: 'var(--font-display)',
    fontSize: 26,
    fontWeight: 600,
    lineHeight: 1.2,
    letterSpacing: '-0.01em',
    sample: PRODUCTS[SURFACE_DEFAULTS.product].name,
    usage: 'Product names, section headings, card titles in Console.',
  },
  {
    label: 'H3',
    tag: 'h3',
    fontFamily: 'var(--font-body)',
    fontSize: 18,
    fontWeight: 600,
    lineHeight: 1.3,
    letterSpacing: '-0.005em',
    sample: `Order ${SAMPLE_ORDER}`,
    usage: 'Sub-section headings, group labels, sidebar section titles.',
  },
  {
    label: 'Title',
    tag: 'title',
    fontFamily: 'var(--font-body)',
    fontSize: 16,
    fontWeight: 600,
    lineHeight: 1.4,
    letterSpacing: '0',
    sample: TITLE_SAMPLE,
    usage: 'Card titles, list item primary text, modal headings.',
  },
  {
    label: 'Body Large',
    tag: 'body-lg',
    fontFamily: 'var(--font-body)',
    fontSize: 17,
    fontWeight: 400,
    lineHeight: 1.65,
    letterSpacing: '0',
    sample: 'Adulis combines structured Product Posts with creative Scene Posts so buyers can move from inspiration to accurate product information.',
    usage: 'Lead copy on Website, onboarding explanations, long-form content.',
  },
  {
    label: 'Body',
    tag: 'body',
    fontFamily: 'var(--font-body)',
    fontSize: 15,
    fontWeight: 400,
    lineHeight: 1.6,
    letterSpacing: '0',
    sample: BODY_SAMPLE,
    usage: 'Default body copy, product descriptions, order detail text.',
  },
  {
    label: 'Body Small',
    tag: 'body-sm',
    fontFamily: 'var(--font-body)',
    fontSize: 13,
    fontWeight: 400,
    lineHeight: 1.55,
    letterSpacing: '0',
    sample: PICKUP_SAMPLE,
    usage: 'Secondary copy, timestamps, compact list metadata.',
  },
  {
    label: 'Label',
    tag: 'label',
    fontFamily: 'var(--font-body)',
    fontSize: 12,
    fontWeight: 600,
    lineHeight: 1.4,
    letterSpacing: '0.01em',
    sample: FULFILMENT_SAMPLE,
    usage: 'Form labels, badge text, navigation items, action labels.',
  },
  {
    label: 'Caption',
    tag: 'caption',
    fontFamily: 'var(--font-body)',
    fontSize: 11,
    fontWeight: 400,
    lineHeight: 1.45,
    letterSpacing: '0.01em',
    sample: '4 items · Added 3 mins ago',
    usage: 'Metadata, helper text, minimal footnotes.',
  },
  {
    label: 'Mono Label',
    tag: 'mono-label',
    fontFamily: 'var(--font-mono)',
    fontSize: 11,
    fontWeight: 500,
    lineHeight: 1.4,
    letterSpacing: '0.08em',
    sample: `${SAMPLE_ORDER} · ${ORDER_STATE_SAMPLE} · ${SAMPLE_TOTAL}`,
    usage: 'Order references, status badges, data labels, tokens, timestamps in console.',
  },
  {
    label: 'Financial',
    tag: 'financial',
    fontFamily: 'var(--font-display)',
    fontSize: 22,
    fontWeight: 600,
    lineHeight: 1.2,
    letterSpacing: '-0.01em',
    sample: SAMPLE_TOTAL,
    usage: 'Price emphasis on product pages, checkout totals, order summaries.',
  },
]

function TypographyScale() {
  return (
    <section>
      <SectionHeading
        label="TYPOGRAPHY"
        title="Type Scale"
        desc="Fraunces (display/serif) pairs with Outfit (geometric sans) for warmth and clarity. DM Mono for data, statuses, and references."
      />

      {/* Font pairing overview */}
      <div className="grid gap-4 mb-8" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        {[
          { name: 'Fraunces', role: 'Display / Headings', tag: 'display', sample: 'Discover.', note: 'Optical-size variable serif. Warm, distinctive, premium.' },
          { name: 'Outfit', role: 'Body / UI', tag: 'body', sample: 'Adulis', note: 'Geometric sans. Clean, friendly, highly legible at small sizes.' },
          { name: 'DM Mono', role: 'Data / Labels', tag: 'mono', sample: SAMPLE_ORDER, note: 'Tabular mono. Orders, prices, statuses, references.' },
        ].map(f => (
          <div
            key={f.name}
            className="rounded-xl border p-5"
            style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
          >
            <div className="text-xs font-semibold uppercase tracking-widest mb-3" style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)' }}>
              {f.role}
            </div>
            <div
              style={{
                fontFamily: f.tag === 'display' ? 'var(--font-display)' : f.tag === 'mono' ? 'var(--font-mono)' : 'var(--font-body)',
                fontSize: f.tag === 'display' ? 40 : f.tag === 'mono' ? 28 : 34,
                fontWeight: 600,
                color: 'var(--color-text-primary)',
                lineHeight: 1.1,
                marginBottom: 12,
              }}
            >
              {f.sample}
            </div>
            <div className="font-semibold text-sm" style={{ color: 'var(--color-text-primary)', marginBottom: 4 }}>{f.name}</div>
            <div className="text-xs" style={{ color: 'var(--color-text-muted)' }}>{f.note}</div>
          </div>
        ))}
      </div>

      {/* Full scale */}
      <div
        className="rounded-xl border overflow-hidden"
        style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}
      >
        {TYPE_SCALE.map((style, i) => (
          <div
            key={style.tag}
            className="border-b last:border-b-0"
            style={{ borderColor: 'var(--color-border)' }}
          >
            <div className="flex items-start gap-0">
              {/* Spec column */}
              <div
                className="flex-shrink-0 px-5 py-4 border-r"
                style={{ width: 200, borderColor: 'var(--color-border)', background: 'var(--color-surface-raised)' }}
              >
                <div className="font-semibold text-sm" style={{ color: 'var(--color-text-primary)' }}>{style.label}</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--color-text-muted)', marginTop: 4 }}>
                  {style.fontSize}px · {style.fontWeight}w
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--color-text-muted)' }}>
                  lh {style.lineHeight} · ls {style.letterSpacing || '0'}
                </div>
              </div>
              {/* Sample + usage column */}
              <div className="flex-1 px-5 py-4">
                <div
                  style={{
                    fontFamily: style.fontFamily,
                    fontSize: Math.min(style.fontSize, style.fontSize > 20 ? style.fontSize : style.fontSize),
                    fontWeight: style.fontWeight,
                    lineHeight: style.lineHeight,
                    letterSpacing: style.letterSpacing,
                    color: 'var(--color-text-primary)',
                    marginBottom: 6,
                  }}
                >
                  {style.sample}
                </div>
                <div style={{ fontSize: 11, color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)' }}>
                  {style.usage}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

/* ═══════════════════════════════════════════════
   SPACING SYSTEM
═══════════════════════════════════════════════ */

const SPACING_STEPS = [
  { value: 4,  label: '4',  token: 'space-1',  tailwind: 'p-1',  usage: 'Icon padding, badge inset, micro gap' },
  { value: 8,  label: '8',  token: 'space-2',  tailwind: 'p-2',  usage: 'Input field padding (tight), compact row gap' },
  { value: 16, label: '16', token: 'space-4',  tailwind: 'p-4',  usage: 'Card padding (mobile), button padding, list item spacing' },
  { value: 24, label: '24', token: 'space-6',  tailwind: 'p-6',  usage: 'Card padding (desktop), modal body, section interior spacing' },
  { value: 32, label: '32', token: 'space-8',  tailwind: 'p-8',  usage: 'Section padding, sidebar groups, content block gap' },
  { value: 40, label: '40', token: 'space-10', tailwind: 'p-10', usage: 'Page-level horizontal padding (tablet), section gap' },
  { value: 48, label: '48', token: 'space-12', tailwind: 'p-12', usage: 'Page-level horizontal padding (desktop), major section gap' },
  { value: 64, label: '64', token: 'space-16', tailwind: 'p-16', usage: 'Hero padding, above-the-fold breathing room' },
  { value: 80, label: '80', token: 'space-20', tailwind: 'p-20', usage: 'Large feature sections, hero vertical padding' },
  { value: 96, label: '96', token: 'space-24', tailwind: 'p-24', usage: 'Maximum section spacing on desktop' },
]

function SpacingSystem() {
  return (
    <section>
      <SectionHeading
        label="SPACING"
        title="8-Point Spacing System"
        desc="All spacing uses multiples of 4px with primary increments at 8px. Touch targets minimum 44px."
      />
      <div
        className="rounded-xl border overflow-hidden"
        style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}
      >
        {SPACING_STEPS.map((step, i) => (
          <div
            key={step.value}
            className="flex items-center gap-4 px-5 py-3 border-b last:border-b-0"
            style={{ borderColor: 'var(--color-border)' }}
          >
            {/* Visual bar */}
            <div className="flex-shrink-0" style={{ width: 120 }}>
              <div
                className="rounded"
                style={{ width: step.value, height: 24, background: 'var(--color-brand)', opacity: 0.2 + (i * 0.075) }}
              />
            </div>
            {/* Spec */}
            <div className="flex-shrink-0" style={{ width: 100 }}>
              <span
                className="font-semibold text-lg"
                style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-text-primary)' }}
              >
                {step.label}px
              </span>
            </div>
            <div className="flex-shrink-0" style={{ width: 140 }}>
              <span
                className="text-xs px-2 py-0.5 rounded"
                style={{
                  fontFamily: 'var(--font-mono)',
                  background: 'var(--color-surface-raised)',
                  color: 'var(--color-text-muted)',
                  border: '1px solid var(--color-border)',
                }}
              >
                {step.tailwind}
              </span>
            </div>
            <div className="flex-1 text-sm" style={{ color: 'var(--color-text-secondary)' }}>
              {step.usage}
            </div>
          </div>
        ))}
      </div>
      {/* Touch target note */}
      <div
        className="mt-4 rounded-xl border p-4 flex items-start gap-3"
        style={{ background: 'var(--color-brand-muted)', borderColor: 'var(--color-brand)' + '40' }}
      >
        <span style={{ fontSize: 18 }}>👆</span>
        <div>
          <div className="font-semibold text-sm" style={{ color: 'var(--color-brand-dark)' }}>Minimum Mobile Touch Target: 44 × 44px</div>
          <div className="text-sm mt-1" style={{ color: 'var(--color-brand-dark)', opacity: 0.75 }}>
            All interactive elements on mobile surfaces must meet this minimum. Visually smaller elements (icons, badges) must have an invisible tap area padded to 44×44.
          </div>
        </div>
      </div>
    </section>
  )
}

/* ═══════════════════════════════════════════════
   RADIUS TOKENS
═══════════════════════════════════════════════ */

const RADIUS_TOKENS = [
  { label: 'None',    value: '0px',     var: '--radius-none', usage: 'Table cells, flat separator lines' },
  { label: 'Small',   value: '4px',     var: '--radius-sm',   usage: 'Badges, status chips, compact tags, code blocks' },
  { label: 'Medium',  value: '8px',     var: '--radius-md',   usage: 'Buttons, inputs, small cards, dropdowns' },
  { label: 'Large',   value: '12px',    var: '--radius-lg',   usage: 'Cards, modals, panels, bottom sheets' },
  { label: 'XL',      value: '16px',    var: '--radius-xl',   usage: 'Large cards, overlay containers, mobile sheets' },
  { label: '2XL',     value: '24px',    var: '--radius-2xl',  usage: 'Featured content blocks, hero elements' },
  { label: 'Full',    value: '9999px',  var: '--radius-full', usage: 'Pill buttons, avatar circles, toggle switches' },
]

function RadiusTokens() {
  return (
    <section>
      <SectionHeading
        label="RADIUS"
        title="Border Radius"
        desc="Restrained, consistent radius across all surfaces. Consumer mobile surfaces may use xl/2xl freely. Operator Console stays md/lg for a more precise feel."
      />
      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
        {RADIUS_TOKENS.map(r => (
          <div
            key={r.label}
            className="rounded-xl border p-5"
            style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
          >
            {/* Swatch */}
            <div className="mb-4" style={{ height: 56, display: 'flex', alignItems: 'center' }}>
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: r.value,
                  background: 'var(--color-brand-muted)',
                  border: '2px solid var(--color-brand)',
                  opacity: 0.85,
                }}
              />
            </div>
            <div className="font-semibold text-sm mb-1" style={{ color: 'var(--color-text-primary)' }}>{r.label}</div>
            <div
              className="text-xs mb-2"
              style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-brand)', background: 'var(--color-brand-muted)', display: 'inline-block', padding: '1px 6px', borderRadius: 4 }}
            >
              {r.value}
            </div>
            <div className="text-xs" style={{ color: 'var(--color-text-muted)', lineHeight: 1.5 }}>{r.usage}</div>
          </div>
        ))}
      </div>
    </section>
  )
}

/* ═══════════════════════════════════════════════
   ELEVATION / SHADOWS
═══════════════════════════════════════════════ */

const SHADOW_TOKENS = [
  {
    label: 'Flat',
    token: 'flat',
    shadow: 'none',
    usage: 'In-page sections, table rows, navigation items. No visual lift.',
    border: true,
  },
  {
    label: 'XS',
    token: 'shadow-xs',
    shadow: '0 1px 2px rgba(26, 21, 18, 0.06)',
    usage: 'Default card state, list items. Barely-there lift.',
    border: true,
  },
  {
    label: 'Small',
    token: 'shadow-sm',
    shadow: '0 1px 4px rgba(26, 21, 18, 0.08), 0 1px 2px rgba(26, 21, 18, 0.04)',
    usage: 'Hover card state, buttons on light surfaces, input fields.',
    border: false,
  },
  {
    label: 'Medium',
    token: 'shadow-md',
    shadow: '0 4px 12px rgba(26, 21, 18, 0.10), 0 2px 4px rgba(26, 21, 18, 0.06)',
    usage: 'Active/focused cards, popovers, floating labels.',
    border: false,
  },
  {
    label: 'Large',
    token: 'shadow-lg',
    shadow: '0 8px 24px rgba(26, 21, 18, 0.12), 0 4px 8px rgba(26, 21, 18, 0.06)',
    usage: 'Dropdown menus, context menus, tooltips, notification toasts.',
    border: false,
  },
  {
    label: 'XL / Modal',
    token: 'shadow-xl',
    shadow: '0 16px 48px rgba(26, 21, 18, 0.14), 0 8px 16px rgba(26, 21, 18, 0.08)',
    usage: 'Modals, dialogs, bottom sheets, full-screen overlays.',
    border: false,
  },
]

function ElevationTokens() {
  return (
    <section>
      <SectionHeading
        label="ELEVATION"
        title="Shadow & Elevation"
        desc="Subtle, warm-tinted shadows that respect the cream background. Never blue-grey box shadows. Elevation communicates interactivity — not decoration."
      />
      <div className="grid gap-5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
        {SHADOW_TOKENS.map(s => (
          <div
            key={s.label}
            className="rounded-xl p-6 border"
            style={{
              background: 'var(--color-surface)',
              borderColor: s.border ? 'var(--color-border)' : 'transparent',
              boxShadow: s.shadow === 'none' ? 'none' : s.shadow,
            }}
          >
            <div className="font-semibold text-sm mb-1" style={{ color: 'var(--color-text-primary)' }}>{s.label}</div>
            <div
              className="text-xs mb-3"
              style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-text-muted)' }}
            >
              var(--{s.token})
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--color-text-secondary)', margin: 0 }}>{s.usage}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

/* ═══════════════════════════════════════════════
   LAYOUT GRID
═══════════════════════════════════════════════ */

function LayoutGrid() {
  const breakpoints = [
    {
      label: 'Mobile Primary',
      width: '390px',
      cols: '4',
      gutter: '16px',
      margin: '16px',
      context: 'Buyer App, Seller Companion, Courier App',
      color: 'var(--color-brand)',
    },
    {
      label: 'Mobile Android',
      width: '360px',
      cols: '4',
      gutter: '16px',
      margin: '16px',
      context: 'Validation width — test all mobile screens here',
      color: 'var(--color-brand-light)',
    },
    {
      label: 'Tablet',
      width: '1024px',
      cols: '12',
      gutter: '24px',
      margin: '32px',
      context: 'Seller Console responsive / Operator dense view',
      color: 'var(--color-info)',
    },
    {
      label: 'Desktop',
      width: '1440px',
      cols: '12',
      gutter: '24px',
      margin: '80px',
      context: 'Company Website, Seller Console, Operator Console',
      color: 'var(--color-text-primary)',
    },
  ]

  const consoleLayouts = [
    { surface: 'Company Website', layout: '12 col · content max-width 1200px · 80px margin', nav: 'Fixed top header' },
    { surface: 'Seller Console', layout: '264px sidebar + fluid content area · min 768px', nav: 'Left sidebar + top bar' },
    { surface: 'Operator Console', layout: '220px sidebar + fluid content + optional detail panel', nav: 'Left sidebar + top bar (dark)' },
    { surface: 'Seller Storefront', layout: '4 col mobile / 12 col desktop · max-width 960px', nav: 'Sticky storefront header + tabs' },
    { surface: 'Mobile App', layout: '4 col · 16px margin · safe area insets', nav: 'Bottom tab bar + stack navigation' },
  ]

  return (
    <section>
      <SectionHeading
        label="LAYOUT"
        title="Responsive Grid & Layout"
        desc="Every surface uses a consistent grid derived from these breakpoints. Margins and gutters scale with viewport."
      />

      {/* Breakpoints */}
      <div className="grid gap-4 mb-8" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
        {breakpoints.map(bp => (
          <div
            key={bp.label}
            className="rounded-xl border overflow-hidden"
            style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
          >
            {/* Width bar */}
            <div style={{ background: bp.color + '12', padding: '16px 20px', borderBottom: '1px solid var(--color-border)' }}>
              <div
                style={{ fontFamily: 'var(--font-mono)', fontSize: 22, fontWeight: 600, color: bp.color, letterSpacing: '-0.02em' }}
              >
                {bp.width}
              </div>
              <div style={{ fontFamily: 'var(--font-body)', fontSize: 12, color: 'var(--color-text-muted)', marginTop: 2 }}>
                {bp.label}
              </div>
            </div>
            <div className="p-4 space-y-2 text-sm">
              {[
                ['Columns', bp.cols],
                ['Gutter', bp.gutter],
                ['Margin', bp.margin],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between">
                  <span style={{ color: 'var(--color-text-muted)' }}>{k}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-text-primary)', fontSize: 12 }}>{v}</span>
                </div>
              ))}
              <div
                className="pt-2 mt-2 border-t text-xs"
                style={{ borderColor: 'var(--color-border)', color: 'var(--color-text-muted)' }}
              >
                {bp.context}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Console layouts */}
      <div
        className="rounded-xl border overflow-hidden"
        style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}
      >
        <div
          className="px-5 py-3 border-b text-xs font-semibold uppercase tracking-widest"
          style={{ borderColor: 'var(--color-border)', color: 'var(--color-text-muted)', background: 'var(--color-surface-raised)', fontFamily: 'var(--font-mono)' }}
        >
          Surface Layout Patterns
        </div>
        {consoleLayouts.map((cl, i) => (
          <div
            key={cl.surface}
            className="flex items-start gap-4 px-5 py-4 border-b last:border-b-0"
            style={{ borderColor: 'var(--color-border)' }}
          >
            <div className="flex-shrink-0 font-semibold text-sm" style={{ width: 200, color: 'var(--color-text-primary)' }}>{cl.surface}</div>
            <div className="flex-1">
              <div className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>{cl.layout}</div>
              <div
                className="text-xs mt-1"
                style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-text-muted)' }}
              >
                {cl.nav}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

/* ═══════════════════════════════════════════════
   ICON SYSTEM
═══════════════════════════════════════════════ */

function IconSystem() {
  const sizes = [
    { px: 16, label: '16px', usage: 'Inline text icons, compact badge icons, table cell indicators' },
    { px: 20, label: '20px', usage: 'Default UI icons — navigation items, form field icons, button icons' },
    { px: 24, label: '24px', usage: 'Primary action icons, bottom nav icons, section header icons' },
    { px: 32, label: '32px', usage: 'Feature icons, empty state, large status icons' },
    { px: 48, label: '48px', usage: 'Illustration-level icons, large empty states, onboarding' },
  ]

  const guidelines = [
    'Use a single consistent icon family across all surfaces. Recommend Lucide or Phosphor (outline weight) for their geometry and licensing.',
    'Icons must not be the sole communicator of state — pair every status icon with a text label.',
    'Maintain 2px stroke weight at 20–24px. Scale stroke proportionally — never rasterize.',
    'All interactive icons on mobile must have a 44×44px minimum tap target regardless of visual size.',
    'Operator Console may use the same icon set with adjusted opacity/color for the dark theme.',
    'Product hotspots use custom commerce-specific dot indicators — not generic map pins.',
    'Trust level icons must always be accompanied by the Trust level label (NEW / REBUILDING / ESTABLISHED / TRUSTED).',
  ]

  const DEMO_ICONS = [
    { icon: '🏠', label: 'Home / For You' },
    { icon: '🛍️', label: 'Shop' },
    { icon: '🔖', label: 'Saved' },
    { icon: '📦', label: 'Orders' },
    { icon: '👤', label: 'Account' },
    { icon: '🔍', label: 'Search' },
    { icon: '🛒', label: 'Cart' },
    { icon: '💬', label: 'Chat' },
    { icon: '🔔', label: 'Notifications' },
    { icon: '⚙️', label: 'Settings' },
    { icon: '✨', label: 'Scene Post' },
    { icon: '📱', label: 'Product Post' },
    { icon: '🚴', label: 'Courier' },
    { icon: '📍', label: 'Location' },
    { icon: '📷', label: 'QR Scanner' },
    { icon: '🛡️', label: 'Trust' },
    { icon: '⭐', label: 'Review' },
    { icon: '⚠️', label: 'Claim / Alert' },
    { icon: '✅', label: 'Verified' },
    { icon: '🔒', label: 'Operator' },
  ]

  return (
    <section>
      <SectionHeading
        label="ICONOGRAPHY"
        title="Icon System"
        desc="One consistent icon family. Restrained usage — icons support text, never replace it. Accessibility-first: status is always text + icon, never icon alone."
      />

      {/* Size guide */}
      <div
        className="rounded-xl border p-6 mb-6"
        style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
      >
        <div className="text-xs font-semibold uppercase tracking-widest mb-4" style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)' }}>
          Icon Sizes
        </div>
        <div className="flex items-end gap-8 flex-wrap">
          {sizes.map(s => (
            <div key={s.px} className="flex flex-col items-center gap-2">
              <div
                className="flex items-center justify-center rounded"
                style={{
                  width: s.px + 16,
                  height: s.px + 16,
                  background: 'var(--color-brand-muted)',
                }}
              >
                <svg width={s.px} height={s.px} viewBox="0 0 24 24" fill="none" stroke="var(--color-brand)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
                  <polyline points="9 22 9 12 15 12 15 22"/>
                </svg>
              </div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--color-text-muted)', textAlign: 'center' }}>{s.label}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-1.5">
          {sizes.map(s => (
            <div key={s.px} className="flex gap-3 text-xs" style={{ color: 'var(--color-text-secondary)' }}>
              <span className="flex-shrink-0 font-mono" style={{ width: 36, fontFamily: 'var(--font-mono)', color: 'var(--color-text-muted)' }}>{s.label}</span>
              <span>{s.usage}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Demo icon set */}
      <div
        className="rounded-xl border p-6 mb-6"
        style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
      >
        <div className="text-xs font-semibold uppercase tracking-widest mb-4" style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)' }}>
          Core Adulis Icon Set (Semantic Map)
        </div>
        <div className="flex flex-wrap gap-4">
          {DEMO_ICONS.map(ico => (
            <div key={ico.label} className="flex flex-col items-center gap-1.5" style={{ minWidth: 64 }}>
              <div
                className="flex items-center justify-center rounded-xl"
                style={{ width: 48, height: 48, background: 'var(--color-surface-raised)', border: '1px solid var(--color-border)' }}
              >
                <span style={{ fontSize: 22 }}>{ico.icon}</span>
              </div>
              <span style={{ fontSize: 10, color: 'var(--color-text-muted)', textAlign: 'center', lineHeight: 1.3, maxWidth: 64 }}>{ico.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Guidelines */}
      <div
        className="rounded-xl border p-6"
        style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
      >
        <div className="text-xs font-semibold uppercase tracking-widest mb-4" style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)' }}>
          Usage Guidelines
        </div>
        <ul className="space-y-2">
          {guidelines.map((g, i) => (
            <li key={i} className="flex items-start gap-3 text-sm" style={{ color: 'var(--color-text-secondary)' }}>
              <span className="flex-shrink-0 mt-0.5" style={{ color: 'var(--color-brand)' }}>·</span>
              {g}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ═══════════════════════════════════════════════
   ACCESSIBILITY
═══════════════════════════════════════════════ */

function AccessibilityChecks() {
  // DESIGN-003: computed now from the values in effect (Theme Lab system and mode), not a stale table.
  const pairs: [string, string, string][] = [
    ['text-primary on background', '--color-text-primary', '--color-background'],
    ['text-secondary on surface', '--color-text-secondary', '--color-surface'],
    ['text-muted on surface', '--color-text-muted', '--color-surface'],
    ['text-muted on surface-raised', '--color-text-muted', '--color-surface-raised'],
    ['on-brand on brand', '--color-on-brand', '--color-brand'],
    ['success on success-bg', '--color-success', '--color-success-bg'],
    ['warning on warning-bg', '--color-warning', '--color-warning-bg'],
    ['danger on danger-bg', '--color-danger', '--color-danger-bg'],
    ['info on info-bg', '--color-info', '--color-info-bg'],
    ['operator-text on operator-bg', '--color-operator-text', '--color-operator-bg'],
  ]
  const live = useLiveTokens(pairs.flatMap(([, fg, bg]) => [fg, bg]))
  const contrastChecks = pairs.map(([pair, fg, bg]) => {
    const ratio = isHex(live[fg]) && isHex(live[bg]) ? contrast(live[fg], live[bg]) : null
    return { pair, fg: `var(${fg})`, bg: `var(${bg})`, ratio: ratio === null ? '—' : `${ratio.toFixed(1)}:1`, pass: ratio === null ? '—' : level(ratio) }
  })

  const principles = [
    { icon: '🎯', title: 'Touch Targets — 44×44px minimum', desc: 'Every interactive element on mobile surfaces must meet 44×44px minimum. Visually compact elements must have an invisible padding area to meet this requirement.' },
    { icon: '🔍', title: 'Text Size — 11px minimum', desc: 'Caption and Mono Label styles at 11px are used only for metadata and code. Primary content never drops below 13px (Body Small). Financial figures use display styles for clarity.' },
    { icon: '🎨', title: 'Status is never color-only', desc: 'Every status badge uses text + color. Trust levels, order states, payment states, and moderation states always include a text label. Color is always an additive signal.' },
    { icon: '⌨️', title: 'Keyboard navigation on desktop', desc: 'Seller Console and Operator Console must support full keyboard navigation. Focus indicators use the established accessible focus color for the surface, with sufficient contrast against the surrounding background: info blue by default, and light/inverse on dark or photo surfaces when necessary. Tab order follows logical reading flow.' },
    { icon: '🔎', title: 'Focus visible on all surfaces', desc: 'Focus rings are never hidden in the prototype. Mobile surfaces show focus for accessibility testing even if users typically rely on tap gestures.' },
    { icon: '📋', title: 'Product hotspots are not the only access method', desc: 'Scene Post tagged products are always accessible via a "Products in this post" list — never only via visual hotspot overlay. This serves keyboard users and screen reader users.' },
  ]

  return (
    <section>
      <SectionHeading
        label="ACCESSIBILITY"
        title="Accessibility Baseline"
        desc="WCAG 2.2 AA target across all surfaces (ADU-DS-01 p.14). AAA where possible. Every design decision includes an accessible mode."
      />

      {/* Contrast table */}
      <div
        className="rounded-xl border overflow-hidden mb-6"
        style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}
      >
        <div
          className="px-5 py-3 border-b text-xs font-semibold uppercase tracking-widest"
          style={{ borderColor: 'var(--color-border)', color: 'var(--color-text-muted)', background: 'var(--color-surface-raised)', fontFamily: 'var(--font-mono)' }}
        >
          Contrast Checks — Key Token Pairs
        </div>
        {contrastChecks.map((check, i) => (
          <div
            key={check.pair}
            className="flex items-center gap-4 px-5 py-3 border-b last:border-b-0"
            style={{ borderColor: 'var(--color-border)' }}
          >
            {/* Preview swatch */}
            <div
              className="flex-shrink-0 flex items-center justify-center rounded text-xs font-semibold"
              style={{
                width: 80,
                height: 32,
                background: check.bg,
                color: check.fg,
                border: '1px solid var(--color-border)',
                fontFamily: 'var(--font-mono)',
              }}
            >
              Aa
            </div>
            {/* Pair name */}
            <div className="flex-1 text-sm" style={{ color: 'var(--color-text-secondary)' }}>{check.pair}</div>
            {/* Ratio */}
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--color-text-primary)', minWidth: 60, textAlign: 'right' }}>
              {check.ratio}
            </div>
            {/* Pass level */}
            <span
              className="flex-shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold"
              style={{
                background: check.pass.startsWith('AAA') ? 'var(--color-success-bg)' : check.pass === 'Fail' ? 'var(--color-danger-bg)' : 'var(--color-info-bg)',
                color: check.pass.startsWith('AAA') ? 'var(--color-success)' : check.pass === 'Fail' ? 'var(--color-danger)' : 'var(--color-info)',
                fontFamily: 'var(--font-mono)',
                minWidth: 80,
                textAlign: 'center',
              }}
            >
              {check.pass}
            </span>
          </div>
        ))}
      </div>

      {/* Principles */}
      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))' }}>
        {principles.map(p => (
          <div
            key={p.title}
            className="rounded-xl border p-5"
            style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
          >
            <div className="flex items-start gap-3">
              <span className="text-xl flex-shrink-0">{p.icon}</span>
              <div>
                <div className="font-semibold text-sm mb-1.5" style={{ color: 'var(--color-text-primary)' }}>{p.title}</div>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--color-text-secondary)', margin: 0 }}>{p.desc}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

/* ─── Re-export PlaceholderSection for other sections ─── */
export function PlaceholderSection({ number, title, description, items }: {
  number: string
  title: string
  description: string
  items: string[]
}) {
  return (
    <div className="max-w-4xl mx-auto px-8 py-16">
      <div className="flex items-center gap-4 mb-8">
        <span
          className="flex-shrink-0 flex items-center justify-center rounded-xl font-mono text-sm font-semibold"
          style={{ width: 48, height: 48, background: 'var(--color-brand)', color: 'var(--color-on-brand)', fontFamily: 'var(--font-mono)' }}
        >
          {number}
        </span>
        <div>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 600, margin: 0, color: 'var(--color-text-primary)' }}>
            {title}
          </h1>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--color-text-muted)', marginTop: 4, letterSpacing: '0.08em' }}>
            ADULIS PROTOTYPE — PENDING WORK ORDER
          </div>
        </div>
      </div>
      <div
        className="rounded-2xl border-2 border-dashed p-10 text-center mb-8"
        style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}
      >
        <div style={{ fontSize: 40, marginBottom: 16 }}>🔜</div>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 500, color: 'var(--color-text-primary)', margin: '0 0 12px' }}>
          {title}
        </h2>
        <p style={{ color: 'var(--color-text-secondary)', fontSize: 15, lineHeight: 1.6, maxWidth: 500, margin: '0 auto' }}>
          {description}
        </p>
      </div>
      <div
        className="rounded-xl border p-6"
        style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
      >
        <div className="font-semibold text-xs uppercase tracking-widest mb-4" style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)' }}>
          Planned Content
        </div>
        <ul className="space-y-2">
          {items.map((item, i) => (
            <li key={i} className="flex items-start gap-3 text-sm" style={{ color: 'var(--color-text-secondary)' }}>
              <span className="flex-shrink-0 mt-0.5 text-xs font-mono" style={{ color: 'var(--color-text-muted)' }}>{String(i + 1).padStart(2, '0')}</span>
              {item}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
