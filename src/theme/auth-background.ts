/**
 * AUTH-STYLE-02 (FR-048): the three sign-in backgrounds of ADU-DS-01 p.8. A prototype preference of this browser (an "app installation"
 * setting), kept apart from the palette and from any Account, because the screen that shows it is used before anyone signs in. The files are
 * local, gitignored founder branding under public/assets/branding/auth/ (PNG, BLK-S-002); a missing file falls back to the brand navy.
 */

export type AuthBackgroundId = 'maritime' | 'retail' | 'lifestyle'

export interface AuthBackground {
  id: AuthBackgroundId
  name: string
  url: string
  /** The picture's own tone: `dark` keeps light labels on the navy; `light` puts the form on a light local panel with dark text. */
  tone: 'dark' | 'light'
}

export const AUTH_BACKGROUNDS: readonly AuthBackground[] = [
  { id: 'maritime', name: 'Maritime Wave', url: '/assets/branding/auth/adulis-maritime-wave-background.png', tone: 'dark' },
  { id: 'retail', name: 'Ship Icon Retail', url: '/assets/branding/auth/adulis-ship-icon-retail.png', tone: 'light' },
  { id: 'lifestyle', name: 'Premium Lifestyle', url: '/assets/branding/auth/adulis-premium-lifestyle.png', tone: 'light' },
]

export const DEFAULT_AUTH_BACKGROUND: AuthBackgroundId = 'maritime'
export const AUTH_BACKGROUND_KEY = 'adulis.auth-background'
/** ADU-DS-01 p.8: the colour shown when the file fails. */
export const AUTH_FALLBACK = '#193449'

export const authBackground = (id: AuthBackgroundId): AuthBackground => AUTH_BACKGROUNDS.find(b => b.id === id) ?? AUTH_BACKGROUNDS[0]

/** A stored value back to a known id; anything else (absent, corrupt, retired) is the default. */
export const parseAuthBackground = (value: unknown): AuthBackgroundId =>
  AUTH_BACKGROUNDS.some(b => b.id === value) ? (value as AuthBackgroundId) : DEFAULT_AUTH_BACKGROUND
