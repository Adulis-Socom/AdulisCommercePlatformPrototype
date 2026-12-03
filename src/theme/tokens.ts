/**
 * Derives Theme Lab's --adulis-* tokens from a palette's seven base roles. Everything here is a mix of those roles
 * (sRGB, as CSS color-mix(in srgb) computes it) or a choice between two of them; nothing adds a colour of its own.
 * Foregrounds are chosen, and where needed pulled toward the text colour, until they read at WCAG AA (4.5:1) on the
 * surfaces they sit on. theme-tokens.css maps the prototype's existing colour tokens onto these.
 */

import type { CandidatePalette, CoreRole, ExactPalette, FixedPalette, PaletteRoles, ThemeMode } from './palettes'

type Rgb = [number, number, number]

const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const hex = ([r, g, b]: Rgb): string => `#${[r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()}`

/** `weight` of `a` mixed into `b`: color-mix(in srgb, a weight, b). */
export const mix = (a: string, b: string, weight: number): string => {
  const [x, y] = [rgb(a), rgb(b)]
  return hex([0, 1, 2].map(i => x[i] * weight + y[i] * (1 - weight)) as Rgb)
}

const alpha = (color: string, opacity: number): string => `rgba(${rgb(color).join(', ')}, ${opacity})`

const luminance = (color: string): number => {
  const [r, g, b] = rgb(color).map(v => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export const contrast = (a: string, b: string): number => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

const AA = 4.5

/** `color`, moved toward `toward` in 2% steps only as far as it takes to reach `ratio` against every background. */
const readableOn = (color: string, backgrounds: string[], toward: string, ratio = AA): string => {
  for (let step = 0; step <= 50; step++) {
    const candidate = mix(toward, color, step / 50)
    if (backgrounds.every(background => contrast(candidate, background) >= ratio)) return candidate
  }
  return toward
}

/** The lightest-touch mix of `color` toward `away` that still reads at AA on every background (muted text). */
const mutedOn = (color: string, backgrounds: string[], away: string): string => {
  for (let step = 20; step > 0; step--) {
    const candidate = mix(away, color, step / 50)
    if (backgrounds.every(background => contrast(candidate, background) >= AA)) return candidate
  }
  return color
}

/** The functional colours from index.css. Theme Lab never recolours them; Dark mode only lightens each within its own
 *  hue until it reads on the dark surfaces, and tints its soft background from it. */
export const STATUS = {
  success: '#2D7A4F',
  warning: '#936313',
  danger: '#C2372D',
  info: '#2D5CC2',
  courier: '#2D7A7A',
} as const

export interface Inks {
  /** The conventional foreground for the mode (light ink in Light, dark ink in Dark). */
  preferred: string
  other: string
}

const inks = (roles: PaletteRoles, mode: ThemeMode): Inks =>
  mode === 'light' ? { preferred: roles.surface, other: roles.text } : { preferred: roles.background, other: roles.text }

/** The conventional ink when it reads at AA on `fill`, otherwise whichever of the palette's two inks reads better. */
export const foregroundOn = (fill: string, { preferred, other }: Inks): string =>
  contrast(preferred, fill) >= AA || contrast(preferred, fill) >= contrast(other, fill) ? preferred : other

const raisedIn = ({ text, background, surface }: PaletteRoles, mode: ThemeMode): string => (mode === 'light' ? mix(text, background, 0.04) : mix(text, surface, 0.07))

/** The primary, readable on the surfaces and on its own 20% tint (the Operator sidebar's count badges), with the
 *  background readable on it as a fill (the Operator's primary buttons). */
const consoleAccent = (roles: PaletteRoles, raised: string): string => {
  for (let step = 0; step <= 50; step++) {
    const candidate = mix(roles.text, roles.primary, step / 50)
    if ([roles.surface, raised, roles.background, mix(candidate, roles.surface, 0.2)].every(background => contrast(candidate, background) >= AA)) return candidate
  }
  return roles.text
}

/** Every --adulis-* token for a candidate system in `mode`, as CSS custom properties. (Baseline writes none: it is
 *  index.css as approved.) */
export function themeTokens(palette: CandidatePalette, mode: ThemeMode): Record<string, string> {
  const roles = palette[mode]
  const { primary, secondary, accent, background, surface, text, border } = roles
  const ink = inks(roles, mode)
  const raised = raisedIn(roles, mode)
  const primarySoft = mix(primary, surface, 0.14)
  const accentSoft = mix(accent, surface, 0.18)
  // Text reads on the surfaces and on the soft tints (selected rows, hero bands).
  const textBackgrounds = [surface, raised, background, primarySoft, accentSoft]
  const onPrimary = foregroundOn(primary, ink)
  const secondaryText = readableOn(secondary, textBackgrounds, text)
  const mutedText = mutedOn(secondaryText, textBackgrounds, surface)
  const tokens: Record<string, string> = {
    '--adulis-primary': primary,
    '--adulis-secondary': secondary,
    '--adulis-accent': accent,
    '--adulis-background': background,
    '--adulis-surface': surface,
    '--adulis-text': text,
    '--adulis-border': border,
    '--adulis-primary-hover': mix(text, primary, 0.12),
    // Primary as text (links, active labels, prices): the primary itself wherever it already reads at AA.
    '--adulis-primary-text': readableOn(primary, textBackgrounds, text),
    '--adulis-primary-strong': readableOn(mix(text, primary, 0.12), textBackgrounds, text),
    '--adulis-primary-soft': primarySoft,
    '--adulis-accent-soft': accentSoft,
    '--adulis-surface-secondary': raised,
    '--adulis-secondary-text': secondaryText,
    '--adulis-muted-text': mutedText,
    '--adulis-border-strong': mix(text, border, 0.16),
    '--adulis-focus-ring': [background, surface].every(b => contrast(primary, b) >= 3) ? primary : readableOn(primary, [background, surface], text, 3),
    '--adulis-on-primary': onPrimary,
    // Secondary copy on a primary band: the Baseline's 82% on-primary, or full strength where 82% would read below AA.
    '--adulis-on-primary-muted': contrast(mix(onPrimary, primary, 0.82), primary) >= AA ? mix(onPrimary, primary, 0.82) : onPrimary,
    '--adulis-on-secondary': foregroundOn(secondary, ink),
    '--adulis-on-accent': foregroundOn(accent, ink),
    '--adulis-hover': mix(text, surface, 0.05),
    '--adulis-selected': primarySoft,
    // Dark immersive surfaces (Story viewer, camera, toasts, QR modules) stay dark in both modes; light text on them
    // and on photographs stays light.
    '--adulis-ink': mode === 'light' ? text : background,
    '--adulis-inverse-text': mode === 'light' ? background : text,
    '--adulis-overlay': mode === 'light' ? alpha(text, 0.48) : alpha(background, 0.72),
    // The Operator Console takes the mode's roles like every other surface: dense and restrained, its accent used sparingly.
    '--adulis-operator-bg': background,
    '--adulis-operator-surface': surface,
    '--adulis-operator-raised': raised,
    '--adulis-operator-border': border,
    '--adulis-operator-text': text,
    '--adulis-operator-muted': mutedText,
    '--adulis-operator-accent': consoleAccent(roles, raised),
    // Brand colour as text on the fixed dark bands (the Guide's header) in either mode: the Dark primary, made readable.
    '--adulis-accent-on-dark': consoleAccent(palette.dark, raisedIn(palette.dark, 'dark')),
    // The Buyer's Appearance setting previews Light and Dark with the system's two backgrounds, whichever mode is on.
    '--adulis-preview-light': palette.light.background,
    '--adulis-preview-dark': palette.dark.background,
  }
  if (mode === 'dark') {
    for (const [name, base] of Object.entries(STATUS)) {
      const soft = mix(base, surface, 0.2)
      tokens[`--adulis-${name}`] = readableOn(base, [soft, ...textBackgrounds], text)
      tokens[`--adulis-${name}-soft`] = soft
    }
    // Solid status fills are the lightened colours, so their text is the dark ink.
    tokens['--adulis-on-status'] = ink.preferred
  }
  return tokens
}

/** Where each ADU-DS-01 role lands: the --adulis-* token coreTokens writes, and the existing variable the surfaces read through it. */
export const CORE_ROLE_TOKEN: Record<CoreRole, readonly [string, string]> = {
  background: ['--adulis-background', '--color-background'], surface: ['--adulis-surface', '--color-surface'],
  surfaceRaised: ['--adulis-surface-secondary', '--color-surface-raised'], surfaceSelected: ['--adulis-selected', '--color-surface-selected, --color-brand-muted'],
  text: ['--adulis-text', '--color-text-primary'], textSecondary: ['--adulis-secondary-text', '--color-text-secondary'], textMuted: ['--adulis-muted-text', '--color-text-muted'],
  primary: ['--adulis-primary', '--color-brand, --color-brand-text, Button primary'], onPrimary: ['--adulis-on-primary', '--color-on-brand'],
  primaryHover: ['--adulis-primary-hover', '--color-brand-light, --color-brand-dark, Button primary hover'], accent: ['--adulis-accent', 'Button emphasis, story ring'],
  onAccent: ['--adulis-on-accent', 'Button emphasis label'], accentHover: ['--adulis-emphasis-hover', 'Button emphasis hover'], accentText: ['--adulis-accent-text', '--color-accent-text'],
  border: ['--adulis-border', '--color-border'], borderStrong: ['--adulis-border-strong', '--color-border-strong'], focus: ['--adulis-focus-ring', ':focus-visible outline'],
  like: ['--adulis-like', '--color-like'], success: ['--adulis-success', '--color-success'], successBg: ['--adulis-success-soft', '--color-success-bg'],
  warning: ['--adulis-warning', '--color-warning'], warningBg: ['--adulis-warning-soft', '--color-warning-bg'], danger: ['--adulis-danger', '--color-danger'],
  dangerBg: ['--adulis-danger-soft', '--color-danger-bg'], info: ['--adulis-info', '--color-info'], infoBg: ['--adulis-info-soft', '--color-info-bg'],
  courier: ['--adulis-courier', '--color-courier'], courierBg: ['--adulis-courier-soft', '--color-courier-muted'],
  disabledBg: ['--adulis-disabled-bg', '--color-disabled-bg'], disabledText: ['--adulis-disabled-text', '--color-disabled-text'],
  chart1: ['--adulis-chart-1', '--color-chart-1'], chart2: ['--adulis-chart-2', '--color-chart-2'], chart3: ['--adulis-chart-3', '--color-chart-3'],
  chart4: ['--adulis-chart-4', '--color-chart-4'], chart5: ['--adulis-chart-5', '--color-chart-5'], chart6: ['--adulis-chart-6', '--color-chart-6'],
}

/**
 * Every --adulis-* token for Adulis Core (DESIGN-003, ADU-DS-01) in `mode`. Each semantic role maps exactly onto the token that carries it; only
 * what the manual does not specify (overlay, ink, hover tint, previews) comes from themeTokens over the same base roles. Primary is neutral, so the
 * shared Button's primary is the ink/pale fill and the lime is the separate emphasis fill, with dark ink on it in both modes.
 */
export function coreTokens(palette: ExactPalette, mode: ThemeMode): Record<string, string> {
  const c = palette.exact[mode]
  const onPrimaryMuted = mix(c.onPrimary, c.primary, 0.82)
  const tokens: Record<string, string> = {
    ...themeTokens(palette, mode),
    '--adulis-primary': c.primary,
    '--adulis-secondary': c.textSecondary,
    '--adulis-accent': c.accent,
    '--adulis-background': c.background,
    '--adulis-surface': c.surface,
    '--adulis-text': c.text,
    '--adulis-border': c.border,
    '--adulis-primary-hover': c.primaryHover,
    '--adulis-primary-text': c.primary,
    '--adulis-primary-strong': c.primaryHover,
    '--adulis-primary-soft': c.surfaceSelected,
    '--adulis-selected': c.surfaceSelected,
    '--adulis-accent-soft': c.surfaceSelected,
    '--adulis-accent-text': c.accentText,
    '--adulis-surface-secondary': c.surfaceRaised,
    '--adulis-secondary-text': c.textSecondary,
    '--adulis-muted-text': c.textMuted,
    '--adulis-border-strong': c.borderStrong,
    '--adulis-focus-ring': c.focus,
    '--adulis-on-primary': c.onPrimary,
    '--adulis-on-primary-muted': contrast(onPrimaryMuted, c.primary) >= AA ? onPrimaryMuted : c.onPrimary,
    '--adulis-on-accent': c.onAccent,
    '--adulis-operator-bg': c.background,
    '--adulis-operator-surface': c.surface,
    '--adulis-operator-raised': c.surfaceRaised,
    '--adulis-operator-border': c.border,
    '--adulis-operator-text': c.text,
    '--adulis-operator-muted': c.textMuted,
    '--adulis-operator-accent': c.primary,
    // Lime on the fixed dark bands (Guide header, Courier camera) in either mode: 16:1 on the ink.
    '--adulis-accent-on-dark': c.accent,
    '--adulis-cta': c.primary,
    '--adulis-cta-label': c.onPrimary,
    '--adulis-cta-hover': c.primaryHover,
    '--adulis-cta-active': c.primary,
    '--adulis-emphasis': c.accent,
    '--adulis-on-emphasis': c.onAccent,
    '--adulis-emphasis-hover': c.accentHover,
    '--adulis-like': c.like,
    '--adulis-danger-fill': c.danger,
    '--adulis-on-danger-fill': c.onPrimary,
    '--adulis-danger-hover': mix(c.text, c.danger, 0.12),
    '--adulis-danger-active': mix(c.text, c.danger, 0.24),
    '--adulis-on-status': mode === 'light' ? c.surface : c.background,
    '--adulis-gray': c.borderStrong,
    '--adulis-disabled-bg': c.disabledBg,
    '--adulis-disabled-text': c.disabledText,
  }
  for (const name of ['success', 'warning', 'danger', 'info', 'courier'] as const) {
    tokens[`--adulis-${name}`] = c[name]
    tokens[`--adulis-${name}-soft`] = c[`${name}Bg`]
  }
  for (let i = 1; i <= 6; i++) tokens[`--adulis-chart-${i}`] = c[`chart${i}` as CoreRole]
  // The Guide's fixed categorical colours as text, lifted toward the text colour: 30% in Light (as under CTO: some read 3.5:1 on white), 60% in
  // Dark (the shared 50% leaves the gray ones at 4.4:1 on the Core Dark surface).
  tokens['--adulis-dark-lift'] = mode === 'light' ? '30%' : '60%'
  return tokens
}

/**
 * Every --adulis-* token for CTO (DESIGN-001), Light only. The specified hex values are used as given; what they cannot
 * carry is derived from them: the Gray text #7E8494 reads 3.7:1 on white, so it is kept for borders and non-essential
 * marks and small text takes the lightest gray of it that reaches AA; the Danger #EF4444 reads 3.8:1 as text, so text and
 * status fills take it pulled toward the ink until AA, while hearts and destructive fills keep #EF4444 with ink on it.
 * The Accent lime is the primary call to action's fill, with the ink on it, and nothing else large.
 */
export function ctoTokens(palette: FixedPalette): Record<string, string> {
  const { primary, secondary, accent, background, surface, text } = palette.light
  const { danger, gray } = palette.extras
  const raised = secondary
  const primarySoft = mix(primary, surface, 0.12)
  const textBackgrounds = [surface, raised, background, primarySoft]
  const mutedText = readableOn(gray, textBackgrounds, text)
  const tokens: Record<string, string> = {
    ...themeTokens({ ...palette, dark: palette.light } as CandidatePalette, 'light'),
    '--adulis-primary-hover': mix(surface, primary, 0.14),
    '--adulis-primary-soft': primarySoft,
    '--adulis-selected': primarySoft,
    '--adulis-accent-soft': raised,
    '--adulis-surface-secondary': raised,
    '--adulis-operator-raised': raised,
    '--adulis-muted-text': mutedText,
    '--adulis-operator-muted': mutedText,
    '--adulis-secondary-text': mix(text, mutedText, 0.3),
    '--adulis-border-strong': gray,
    '--adulis-gray': gray,
    // Lime on the fixed dark bands (the Guide's header, the Courier camera view): 16:1 on the ink.
    '--adulis-accent-on-dark': accent,
    '--adulis-preview-dark': primary,
    '--adulis-cta': accent,
    '--adulis-cta-label': text,
    '--adulis-cta-hover': mix(text, accent, 0.1),
    '--adulis-cta-active': mix(text, accent, 0.2),
    '--adulis-like': danger,
    '--adulis-danger-fill': danger,
    '--adulis-on-danger-fill': foregroundOn(danger, { preferred: surface, other: text }),
    '--adulis-on-status': surface,
    // The Guide's fixed categorical colours as text (some read 3.5:1 on white): darkened toward the ink, as Dark mode lightens them.
    '--adulis-dark-lift': '30%',
  }
  for (const [name, base] of Object.entries(STATUS)) {
    const soft = mix(name === 'danger' ? danger : base, surface, 0.12)
    tokens[`--adulis-${name}`] = readableOn(name === 'danger' ? danger : base, [soft, ...textBackgrounds], text)
    tokens[`--adulis-${name}-soft`] = soft
  }
  return tokens
}
