/**
 * Theme Lab's state: the chosen colour system and mode, kept in this browser only (a prototype preference, never an
 * account setting). Applying a theme only rewrites custom properties and two attributes on <html>; no surface
 * re-renders or remounts, so every surface keeps its state.
 */

import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { BASELINE_ID, isCandidate, isExact, isFixed, paletteById, type ThemeMode } from './palettes'
import { coreTokens, ctoTokens, themeTokens } from './tokens'
import { readStored, writeStored } from '../persistence'
import { AUTH_BACKGROUND_KEY, DEFAULT_AUTH_BACKGROUND, parseAuthBackground, type AuthBackgroundId } from './auth-background'

export type ModeChoice = ThemeMode | 'system'

export interface ThemeChoice {
  palette: string
  mode: ModeChoice
}

/** Nothing chosen yet: the current prototype, as approved. */
export const DEFAULT_CHOICE: ThemeChoice = { palette: BASELINE_ID, mode: 'light' }

const STORAGE_KEY = 'adulis.theme-lab'
const DARK_QUERY = '(prefers-color-scheme: dark)'

export function readStoredChoice(): ThemeChoice {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<ThemeChoice> | null
    if (stored && typeof stored.palette === 'string' && paletteById(stored.palette) && (stored.mode === 'light' || stored.mode === 'dark' || stored.mode === 'system')) {
      return { palette: stored.palette, mode: stored.mode }
    }
  } catch {
    // Storage unavailable or unreadable: start from the Baseline.
  }
  return DEFAULT_CHOICE
}

// STAB-003: a failed write is reported through the shared persistence helper (the choice lasts for this page only).
const storeChoice = (choice: ThemeChoice) => writeStored('theme', STORAGE_KEY, choice, () => localStorage)

/** AUTH-STYLE-02: the sign-in background, stored on its own key (independent of the palette and of any Account). */
export function readAuthBackground(): AuthBackgroundId {
  const stored = readStored(AUTH_BACKGROUND_KEY, () => localStorage)
  return stored.status === 'ok' ? parseAuthBackground((stored.value as { id?: unknown } | null)?.id) : DEFAULT_AUTH_BACKGROUND
}

const systemMode = (): ThemeMode => (window.matchMedia?.(DARK_QUERY).matches ? 'dark' : 'light')

export const resolveMode = (mode: ModeChoice, system: ThemeMode = systemMode()): ThemeMode => (mode === 'system' ? system : mode)

/**
 * Marks <html> with the choice and writes its tokens. Baseline writes none, in any mode: it has no approved dark
 * design, so index.css applies unchanged and <html> is marked Light. CTO (a fixed, Light-only system) writes its own, and Adulis Core
 * (exact roles, Light and Dark) its exact mapping.
 */
export function applyTheme(paletteId: string, mode: ThemeMode) {
  const palette = paletteById(paletteId) ?? paletteById(BASELINE_ID)!
  const root = document.documentElement
  const previous: string[] = []
  for (let i = 0; i < root.style.length; i++) if (root.style[i].startsWith('--adulis-')) previous.push(root.style[i])
  for (const name of previous) root.style.removeProperty(name)
  const effective = isCandidate(palette) ? mode : 'light'
  const tokens = isExact(palette) ? coreTokens(palette, effective) : isCandidate(palette) ? themeTokens(palette, effective) : isFixed(palette) ? ctoTokens(palette) : {}
  for (const [name, value] of Object.entries(tokens)) root.style.setProperty(name, value)
  root.dataset.adulisTheme = palette.id
  root.dataset.adulisMode = effective
}

interface ThemeLabState {
  choice: ThemeChoice
  /** The mode in effect: the chosen one, or the device's for System; always Light for Baseline. */
  mode: ThemeMode
  choose: (change: Partial<ThemeChoice>) => void
  authBackground: AuthBackgroundId
  chooseAuthBackground: (id: AuthBackgroundId) => void
}

const ThemeLabContext = createContext<ThemeLabState | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState(readStoredChoice)
  const [system, setSystem] = useState(systemMode)
  const [authBackground, setAuthBackground] = useState(readAuthBackground)
  const candidate = isCandidate(paletteById(choice.palette) ?? paletteById(BASELINE_ID)!)
  // The chosen mode is kept while Baseline is showing, and applies again on moving to a candidate.
  const mode = candidate ? resolveMode(choice.mode, system) : 'light'

  useEffect(() => {
    if (!candidate || choice.mode !== 'system' || !window.matchMedia) return
    const query = window.matchMedia(DARK_QUERY)
    const follow = () => setSystem(query.matches ? 'dark' : 'light')
    follow()
    query.addEventListener('change', follow)
    return () => query.removeEventListener('change', follow)
  }, [candidate, choice.mode])

  useLayoutEffect(() => applyTheme(choice.palette, mode), [choice.palette, mode])

  const choose = (change: Partial<ThemeChoice>) => {
    const next = { ...choice, ...change }
    setChoice(next)
    storeChoice(next)
  }

  const chooseAuthBackground = (id: AuthBackgroundId) => {
    setAuthBackground(id)
    writeStored('auth-background', AUTH_BACKGROUND_KEY, { id }, () => localStorage)
  }

  // App is passed in as `children`, so a theme change re-renders only Theme Lab itself (and the sign-in screen, which reads the
  // background), never the surfaces.
  return <ThemeLabContext.Provider value={{ choice, mode, choose, authBackground, chooseAuthBackground }}>{children}</ThemeLabContext.Provider>
}

export function useThemeLab(): ThemeLabState {
  const state = useContext(ThemeLabContext)
  if (!state) throw new Error('useThemeLab needs ThemeProvider')
  return state
}
