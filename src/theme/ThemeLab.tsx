/**
 * Theme Lab: the prototype's design-evaluation control, mounted once as a compact control floating at the shell's top
 * right. It switches the candidate colour systems and their mode for every surface at once. It is a prototype tool,
 * not a Buyer-facing feature, and none of the systems it offers is a brand decision.
 */

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { BASELINE_ID, PALETTES, isCandidate, isFixed, paletteById, rolesIn, type Palette, type ThemeMode } from './palettes'
import { DEFAULT_CHOICE, useThemeLab, type ModeChoice } from './ThemeProvider'
import { AUTH_BACKGROUNDS, DEFAULT_AUTH_BACKGROUND, authBackground } from './auth-background'

const MODES: { value: ModeChoice; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
]

const modeLabel = (choice: ModeChoice, mode: ThemeMode) => (choice === 'system' ? `System (${mode === 'dark' ? 'Dark' : 'Light'})` : choice === 'dark' ? 'Dark' : 'Light')

/** The system's Primary and Accent in the mode in effect (Baseline's own, in any mode). */
function Swatches({ palette, mode }: { palette: Palette; mode: ThemeMode }) {
  return (
    <span aria-hidden="true" className="flex flex-shrink-0 items-center">
      <span className="theme-lab-swatch" style={{ background: rolesIn(palette, mode).primary }} />
      <span className="theme-lab-swatch -ml-1" style={{ background: rolesIn(palette, mode).accent }} />
    </span>
  )
}

export function ThemeLab() {
  const { choice, mode, choose, authBackground: signIn, chooseAuthBackground } = useThemeLab()
  const [open, setOpen] = useState(false)
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const palette = paletteById(choice.palette) ?? PALETTES[0]
  const candidate = isCandidate(palette)
  const current = candidate ? `${palette.name}, ${modeLabel(choice.mode, mode)}` : palette.name
  const index = PALETTES.indexOf(palette)
  const step = (direction: -1 | 1) => choose({ palette: PALETTES[(index + direction + PALETTES.length) % PALETTES.length].id })
  const close = () => {
    setOpen(false)
    trigger.current?.focus()
  }

  // A click or tap anywhere else closes it; the surface underneath keeps its state.
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      const target = event.target as Node
      if (!panel.current?.contains(target) && !trigger.current?.contains(target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLInputElement>('input[type="radio"]:checked')?.focus()
  }, [open])

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && open) {
      event.stopPropagation()
      close()
    }
  }

  return (
    <div className="theme-lab" onKeyDown={onKeyDown}>
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen(value => !value)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        aria-label={`Theme Lab: ${current}`}
        title={`Theme Lab: ${current}`}
        className="theme-lab-trigger"
      >
        <Swatches palette={palette} mode={mode} />
      </button>

      {open && (
        <div ref={panel} id={`${id}-panel`} role="dialog" aria-label="Theme Lab" className="theme-lab-panel">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-text-primary">Theme Lab</h2>
              <p className="font-mono text-[10px] uppercase tracking-wider text-text-muted">Prototype · design evaluation</p>
            </div>
            <button type="button" onClick={close} aria-label="Close Theme Lab" className="theme-lab-close">×</button>
          </div>

          <div className="mt-3 rounded-xl border border-border bg-surface-raised p-3">
            <div className="flex items-center gap-2">
              <Swatches palette={palette} mode={mode} />
              <span className="min-w-0 flex-1 text-sm font-semibold text-text-primary">{palette.name}</span>
            </div>
            <p className="mt-1 text-xs text-text-muted">{palette.personality ?? 'The current prototype colours, for comparison.'}</p>
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => step(-1)} className="theme-lab-step">‹ Previous</button>
              <button type="button" onClick={() => step(1)} className="theme-lab-step">Next ›</button>
            </div>
          </div>

          <fieldset className="mt-4">
            <legend className="theme-lab-legend">Color system</legend>
            {PALETTES.map((option, position) => (
              <label key={option.id} className="theme-lab-option">
                <input type="radio" name={`${id}-palette`} value={option.id} checked={option.id === palette.id} onChange={() => choose({ palette: option.id })} />
                <Swatches palette={option} mode={mode} />
                <span className="min-w-0 flex-1">
                  {option.id !== BASELINE_ID && <span className="mr-1.5 font-mono text-[10px] text-text-muted">{position}</span>}
                  {option.name}
                </span>
              </label>
            ))}
          </fieldset>

          {/* Light, Dark and System are the candidates' modes; Baseline has no approved dark design, so the mode is off
              while it shows, and the choice applies again on moving to a candidate. */}
          <fieldset className="mt-4" disabled={!candidate} aria-describedby={candidate ? undefined : `${id}-mode-note`}>
            <legend className="theme-lab-legend">Mode</legend>
            <div className="theme-lab-modes">
              {MODES.map(option => (
                <label key={option.value} className="theme-lab-mode">
                  <input type="radio" name={`${id}-mode`} value={option.value} checked={candidate && choice.mode === option.value} onChange={() => choose({ mode: option.value })} />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
            {!candidate && <p id={`${id}-mode-note`} className="mt-2 text-xs text-text-muted">{isFixed(palette) ? `${palette.name} is a Light-only system.` : 'Baseline uses the current approved prototype styling.'}</p>}
          </fieldset>

          <button type="button" onClick={() => choose(DEFAULT_CHOICE)} disabled={palette.id === BASELINE_ID} className="theme-lab-reset">
            Reset to Baseline
          </button>

          {/* AUTH-STYLE-02: the shared sign-in's background, independent of the colour system and of any Account (usable while signed out). */}
          <fieldset className="mt-5" data-auth-background-setting>
            <legend className="theme-lab-legend">Sign-in background</legend>
            <div className="theme-lab-auth">
              {AUTH_BACKGROUNDS.map(option => (
                <label key={option.id} className="theme-lab-auth-option" data-auth-choice={option.id} data-selected={option.id === signIn ? '' : undefined}>
                  <span aria-hidden="true" className="theme-lab-auth-thumb" style={{ backgroundImage: `url('${option.url}')` }} />
                  <span className="flex items-start gap-1.5">
                    <input type="radio" name={`${id}-auth`} value={option.id} checked={option.id === signIn} onChange={() => chooseAuthBackground(option.id)} />
                    <span className="min-w-0">{option.name}</span>
                  </span>
                  {option.id === signIn && <span className="theme-lab-auth-selected">✓ Selected</span>}
                </label>
              ))}
            </div>
            <button type="button" onClick={() => chooseAuthBackground(DEFAULT_AUTH_BACKGROUND)} disabled={signIn === DEFAULT_AUTH_BACKGROUND} className="theme-lab-reset" style={{ marginTop: 8 }}>
              Reset to {authBackground(DEFAULT_AUTH_BACKGROUND).name}
            </button>
            <p className="mt-2 text-[11px] leading-relaxed text-text-muted">Shown on the shared Buyer, Companion, Courier and Creator sign-in. Kept in this browser; a missing file shows the brand navy.</p>
          </fieldset>
          <p className="mt-3 text-[11px] leading-relaxed text-text-muted">
            Candidates for comparison only. Status colours keep their meaning, and photography is never recoloured.
          </p>
        </div>
      )}
    </div>
  )
}
