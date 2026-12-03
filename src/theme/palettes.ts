/**
 * Theme Lab's palette registry: the one place the candidate Adulis colour systems are defined (design evaluation only;
 * none of them is a brand decision). Each system gives seven base roles per mode; every other colour the prototype
 * shows under it is derived from these in tokens.ts.
 */

export type ThemeMode = 'light' | 'dark'

export interface PaletteRoles {
  primary: string
  secondary: string
  accent: string
  background: string
  surface: string
  text: string
  border: string
}

export interface Palette {
  id: string
  name: string
  personality?: string
  light: PaletteRoles
  /** Absent for Baseline, which has no approved dark design. */
  dark?: PaletteRoles
}

/** A candidate system: Light and Dark. */
export interface CandidatePalette extends Palette {
  personality: string
  dark: PaletteRoles
}

export const BASELINE_ID = 'baseline'

/**
 * Baseline is the current approved prototype, as it stands. Its roles are the existing index.css tokens (brand,
 * text-secondary, brand-light, background, surface, text-primary, border), and it renders from index.css itself,
 * unchanged. There is no approved dark design for it, so it has no Dark roles and Theme Lab's mode doesn't apply to it.
 */
export const BASELINE: Palette = {
  id: BASELINE_ID,
  name: 'Baseline — Current Adulis',
  light: { primary: '#A04720', secondary: '#5C4F45', accent: '#D97B45', background: '#FAF8F5', surface: '#FFFFFF', text: '#1A1512', border: '#E8E0D8' },
}

export const isCandidate = (palette: Palette): palette is CandidatePalette => palette.dark !== undefined

/** A system's roles in a mode; Baseline has Light only. */
export const rolesIn = (palette: Palette, mode: ThemeMode): PaletteRoles => (mode === 'dark' && palette.dark) || palette.light

export const CANDIDATES: readonly CandidatePalette[] = [
  {
    id: 'terracotta-ink',
    name: 'Terracotta & Ink',
    personality: 'Warm · established · sophisticated · culturally grounded',
    light: { primary: '#A4472B', secondary: '#253238', accent: '#BC914B', background: '#FAF8F4', surface: '#FFFFFF', text: '#241F1B', border: '#E5DDD5' },
    dark: { primary: '#E08B6D', secondary: '#AAB9B2', accent: '#D6AF70', background: '#171715', surface: '#252522', text: '#F5F1EA', border: '#414039' },
  },
  {
    id: 'midnight-teal-coral',
    name: 'Midnight Teal & Coral',
    personality: 'Contemporary · confident · approachable · energetic',
    light: { primary: '#075B60', secondary: '#22323F', accent: '#E96B55', background: '#F7F9F8', surface: '#FFFFFF', text: '#18272B', border: '#DFE8E6' },
    dark: { primary: '#67C9C1', secondary: '#A4B8C1', accent: '#FF937F', background: '#101B20', surface: '#1B2B30', text: '#F0F7F6', border: '#35494D' },
  },
  {
    id: 'oxblood-porcelain',
    name: 'Oxblood & Porcelain',
    personality: 'Fashion-forward · premium · editorial · memorable',
    light: { primary: '#752D3B', secondary: '#765D56', accent: '#C77C83', background: '#FBF8F7', surface: '#FFFFFF', text: '#251F22', border: '#E8DCDF' },
    dark: { primary: '#E5A0AA', secondary: '#BCA2A5', accent: '#F1BCC1', background: '#1B1418', surface: '#2A2025', text: '#F8F1F1', border: '#46353D' },
  },
  {
    id: 'cobalt-apricot',
    name: 'Cobalt & Apricot',
    personality: 'Youthful · energetic · confident · digital-native',
    light: { primary: '#244AC0', secondary: '#202B48', accent: '#F4A77B', background: '#F8FAFE', surface: '#FFFFFF', text: '#1A2440', border: '#DFE5F1' },
    dark: { primary: '#88A6FF', secondary: '#A9BBDD', accent: '#FFC09A', background: '#111522', surface: '#1C2335', text: '#F3F6FF', border: '#35415B' },
  },
  {
    id: 'forest-tangerine',
    name: 'Forest Green & Tangerine',
    personality: 'Confident · grounded · welcoming · lively',
    light: { primary: '#215A46', secondary: '#68745A', accent: '#E7793F', background: '#FAFAF5', surface: '#FFFFFF', text: '#1E2922', border: '#E0E6DD' },
    dark: { primary: '#78C8A1', secondary: '#ADC5AF', accent: '#FFAA72', background: '#131B17', surface: '#202B24', text: '#F2F7F0', border: '#3A4B40' },
  },
  {
    id: 'aubergine-copper',
    name: 'Aubergine & Copper',
    personality: 'Creative · sophisticated · distinctive · urban',
    light: { primary: '#52364F', secondary: '#75677A', accent: '#B96543', background: '#F9F7FA', surface: '#FFFFFF', text: '#27212B', border: '#E6DFE8' },
    dark: { primary: '#D2A5CC', secondary: '#B9A9C0', accent: '#F0A17E', background: '#19151C', surface: '#29222E', text: '#F6F1F7', border: '#463B4B' },
  },
  {
    id: 'ink-persimmon',
    name: 'Ink Black & Persimmon',
    personality: 'Bold · minimal · fashionable · direct',
    light: { primary: '#C84C32', secondary: '#242629', accent: '#CC9B55', background: '#FAFAF8', surface: '#FFFFFF', text: '#202124', border: '#E5E5E1' },
    dark: { primary: '#F48A70', secondary: '#B8B9BB', accent: '#E2BD82', background: '#121314', surface: '#202123', text: '#F7F6F3', border: '#393A3C' },
  },
  {
    id: 'indigo-lime',
    name: 'Deep Indigo & Lime',
    personality: 'Progressive · playful · energetic · unconventional',
    light: { primary: '#373B85', secondary: '#62658A', accent: '#B4D45B', background: '#F8F9FC', surface: '#FFFFFF', text: '#20233A', border: '#E1E3EF' },
    dark: { primary: '#A5ADFF', secondary: '#B6B8D7', accent: '#D1F078', background: '#111321', surface: '#20243A', text: '#F4F5FF', border: '#393F59' },
  },
  {
    id: 'petrol-saffron',
    name: 'Petrol Blue & Saffron',
    personality: 'International · dependable · distinctive · warm',
    light: { primary: '#176377', secondary: '#354952', accent: '#D99A24', background: '#F8FAF9', surface: '#FFFFFF', text: '#1D2A30', border: '#DEE7E8' },
    dark: { primary: '#73C5D6', secondary: '#A8BEC5', accent: '#F3C568', background: '#10191E', surface: '#1C2B32', text: '#F1F7F8', border: '#354B53' },
  },
  {
    id: 'espresso-poppy',
    name: 'Espresso & Poppy',
    personality: 'Human · vibrant · expressive · premium',
    light: { primary: '#C43E38', secondary: '#49342D', accent: '#D99B80', background: '#FBF8F3', surface: '#FFFFFF', text: '#29211E', border: '#E9E1D9' },
    dark: { primary: '#FF8980', secondary: '#C6ADA0', accent: '#F2BAA0', background: '#191613', surface: '#29221D', text: '#FAF4ED', border: '#483B34' },
  },
]

export const CTO_ID = 'cto'

/** A system whose colours are specified exactly and which has Light only (no approved Dark design): CTO (DESIGN-001). */
export interface FixedPalette extends Palette {
  personality: string
  /** The two specified colours that are not base roles: the Danger/Like red and the Gray text. */
  extras: { danger: string; gray: string }
}

export const isFixed = (palette: Palette): palette is FixedPalette => 'extras' in palette

/**
 * CTO: exactly the specified hex values (Primary #111111, Secondary #F4F5F7, Accent #C4FE29, Danger/Like #EF4444, Gray text
 * #7E8494, Border #E5E7EB, Background #F5F5F7) on white surfaces. The Accent lime is a standout colour (primary call to action,
 * story ring, key highlights), never body text or a large fill; its ink is the Primary. Surfaces and text colours that need
 * more contrast than the specified Gray or Danger give are derived in tokens.ts (ctoTokens), never by changing these values.
 */
export const CTO: FixedPalette = {
  id: CTO_ID,
  name: 'CTO',
  personality: 'Ink and white · one lime accent · crisp · confident',
  light: { primary: '#111111', secondary: '#F4F5F7', accent: '#C4FE29', background: '#F5F5F7', surface: '#FFFFFF', text: '#111111', border: '#E5E7EB' },
  extras: { danger: '#EF4444', gray: '#7E8494' },
}

export const CORE_ID = 'adulis-core'

/** The semantic roles of ADU-DS-01 (docs/references/design/Adulis_Design_Tokens_v1.0.json `modes.*`), one exact hex each. */
export type CoreRole =
  | 'background' | 'surface' | 'surfaceRaised' | 'surfaceSelected' | 'text' | 'textSecondary' | 'textMuted'
  | 'primary' | 'onPrimary' | 'primaryHover' | 'accent' | 'onAccent' | 'accentHover' | 'accentText' | 'border' | 'borderStrong' | 'focus' | 'like'
  | 'success' | 'successBg' | 'warning' | 'warningBg' | 'danger' | 'dangerBg' | 'info' | 'infoBg' | 'courier' | 'courierBg'
  | 'disabledBg' | 'disabledText' | 'chart1' | 'chart2' | 'chart3' | 'chart4' | 'chart5' | 'chart6'

/** A system whose every semantic role is specified exactly in both modes (Adulis Core, DESIGN-003). Its seven base roles exist only for the
 *  Theme Lab swatches and previews; tokens.ts (coreTokens) maps the exact roles, never derives over them. */
export interface ExactPalette extends CandidatePalette {
  exact: Record<ThemeMode, Record<CoreRole, string>>
}

export const isExact = (palette: Palette): palette is ExactPalette => 'exact' in palette

const CORE_EXACT: Record<ThemeMode, Record<CoreRole, string>> = {
  light: {
    background: '#F5F5F7', surface: '#FFFFFF', surfaceRaised: '#F4F5F7', surfaceSelected: '#EDF6D5', text: '#111111', textSecondary: '#414754',
    textMuted: '#596170', primary: '#111111', onPrimary: '#FFFFFF', primaryHover: '#30343B', accent: '#C4FE29', onAccent: '#111111',
    accentHover: '#AEE91E', accentText: '#456200', border: '#E5E7EB', borderStrong: '#7E8494', focus: '#2856C1', like: '#EF4444',
    success: '#17683C', successBg: '#E9F6EE', warning: '#805300', warningBg: '#FFF2D7', danger: '#B4232B', dangerBg: '#FDEBEC',
    info: '#2454B5', infoBg: '#EAF0FF', courier: '#146B72', courierBg: '#E3F4F4', disabledBg: '#E5E7EB', disabledText: '#596170',
    chart1: '#2856C1', chart2: '#146B72', chart3: '#805300', chart4: '#8447A5', chart5: '#B4232B', chart6: '#456200',
  },
  dark: {
    background: '#111418', surface: '#1B2028', surfaceRaised: '#252B35', surfaceSelected: '#303C21', text: '#F2F5F7', textSecondary: '#CBD2DB',
    textMuted: '#A9B3C2', primary: '#F2F5F7', onPrimary: '#111418', primaryHover: '#D5DCE5', accent: '#C4FE29', onAccent: '#111111',
    accentHover: '#D5FF66', accentText: '#C4FE29', border: '#353D49', borderStrong: '#788394', focus: '#9BB9FF', like: '#EF4444',
    success: '#8CE0AC', successBg: '#17382A', warning: '#FFD18A', warningBg: '#402E17', danger: '#FF9A9F', dangerBg: '#47252B',
    info: '#A8C2FF', infoBg: '#253657', courier: '#8ADCE0', courierBg: '#193A3E', disabledBg: '#353D49', disabledText: '#A9B3C2',
    chart1: '#9BB9FF', chart2: '#8ADCE0', chart3: '#FFD18A', chart4: '#D4A7F2', chart5: '#FF9A9F', chart6: '#C4FE29',
  },
}

const baseRoles = (c: Record<CoreRole, string>): PaletteRoles =>
  ({ primary: c.primary, secondary: c.textSecondary, accent: c.accent, background: c.background, surface: c.surface, text: c.text, border: c.border })

/**
 * Adulis Core (CTO refined; ADU-DS-01 v1.0 proposed): the CTO palette restated by semantic role, in Light and Dark. Primary is neutral (a dark
 * button in Light, a pale one in Dark); the lime is the emphasis action, always with dark ink, never small text on white.
 */
export const ADULIS_CORE: ExactPalette = {
  id: CORE_ID,
  name: 'Adulis Core',
  personality: 'CTO refined · neutral primary · lime emphasis · Light and Dark',
  light: baseRoles(CORE_EXACT.light),
  dark: baseRoles(CORE_EXACT.dark),
  exact: CORE_EXACT,
}

/** The 27 pairs of the ADU-DS-01 contrast audit (JSON `contrastAudit`, the same pairs in each mode): [foreground, background, minimum ratio]. The
 *  reference JSON is an uncommitted local file, so the pairs live here; tests/unit/design-core.mjs checks them against it when it is present. */
export const CORE_AUDIT: readonly (readonly [CoreRole, CoreRole, number])[] = [
  ['text', 'surface', 4.5], ['textSecondary', 'surface', 4.5], ['textMuted', 'surface', 4.5], ['textMuted', 'surfaceRaised', 4.5], ['textMuted', 'background', 4.5],
  ['onPrimary', 'primary', 4.5], ['onPrimary', 'primaryHover', 4.5], ['onAccent', 'accent', 4.5], ['onAccent', 'accentHover', 4.5], ['accentText', 'surface', 4.5],
  ['text', 'surfaceSelected', 4.5], ['borderStrong', 'surface', 3], ['borderStrong', 'surfaceRaised', 3], ['focus', 'surface', 3], ['focus', 'background', 3],
  ['success', 'successBg', 4.5], ['warning', 'warningBg', 4.5], ['danger', 'dangerBg', 4.5], ['info', 'infoBg', 4.5], ['courier', 'courierBg', 4.5],
  ['disabledText', 'disabledBg', 4.5], ['chart1', 'surface', 3], ['chart2', 'surface', 3], ['chart3', 'surface', 3], ['chart4', 'surface', 3], ['chart5', 'surface', 3],
  ['chart6', 'surface', 3],
]

/** Baseline first, then the ten candidates in their proposal order, then CTO, then Adulis Core. */
export const PALETTES: readonly Palette[] = [BASELINE, ...CANDIDATES, CTO, ADULIS_CORE]

export const paletteById = (id: string): Palette | undefined => PALETTES.find(palette => palette.id === id)
