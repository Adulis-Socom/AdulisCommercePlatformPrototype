import { useId, useMemo, useRef, useState } from 'react'
import { COUNTRY_DATASET, UNKNOWN_ORIGIN, originLabel, searchCountries, type Origin } from '../../countries/origin'

/**
 * ORIGIN-01 (FR-034): the manufacturing country, chosen from the pinned ISO 3166-1 list (no network). An ARIA 1.2 combobox: type to filter by name
 * or code, ArrowUp/ArrowDown (Home/End) move, Enter chooses, Escape closes and restores the saved choice. Nothing is chosen implicitly: leaving the
 * field keeps the previous value. "Unknown origin" is an explicit first option. `value` '' = not chosen yet.
 */
export function CountryCombobox({ id, value, onChange, error, market }: { id: string; value: Origin | ''; onChange: (next: Origin) => void; error?: string; market: { country: string; countryCode: string } }) {
  const listId = useId(), hintId = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const list = useRef<HTMLUListElement>(null)
  const shown = value === '' ? '' : originLabel(value)
  const options = useMemo(() => {
    const q = query.trim().toLowerCase()
    const unknown = !q || UNKNOWN_ORIGIN.toLowerCase().includes(q) ? [{ code: null as Origin, name: UNKNOWN_ORIGIN }] : []
    return [...unknown, ...searchCountries(query)]
  }, [query])
  const move = (index: number) => {
    const next = Math.max(0, Math.min(options.length - 1, index))
    setActive(next)
    requestAnimationFrame(() => list.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView({ block: 'nearest' }))
  }
  const openList = () => { if (!open) { setOpen(true); setQuery(''); setActive(Math.max(0, options.findIndex(o => o.code === value))) } }
  const close = () => { setOpen(false); setQuery('') }
  const choose = (code: Origin) => { onChange(code); close() }
  const activeOption = open ? options[active] : undefined
  const status = value === '' ? null : value === null
    ? 'Unknown origin: never shown to Buyers as locally made or as imported.'
    : value === market.countryCode ? `Locally made: ${market.country} is this Market's country, so this Product appears in Locally Made.` : `Made in ${originLabel(value)}: not locally made in the ${market.country} Market.`
  return (
    <div data-origin-combobox data-origin-value={value === '' ? 'unset' : value ?? 'unknown'} className="relative">
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-text-secondary">Country of manufacture</label>
      <input
        id={id} type="text" role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" autoComplete="off"
        aria-activedescendant={activeOption ? `${listId}-${activeOption.code ?? 'unknown'}` : undefined}
        aria-invalid={!!error} aria-describedby={hintId}
        value={open ? query : shown} placeholder={open ? 'Type a country or code' : 'Choose a country'}
        onFocus={openList} onClick={openList}
        onChange={event => { setQuery(event.target.value); setOpen(true); setActive(0) }}
        onBlur={close}
        onKeyDown={event => {
          if (event.key === 'ArrowDown') { event.preventDefault(); if (!open) openList(); else move(active + 1) }
          else if (event.key === 'ArrowUp') { event.preventDefault(); if (!open) openList(); else move(active - 1) }
          else if (event.key === 'Home' && open) { event.preventDefault(); move(0) }
          else if (event.key === 'End' && open) { event.preventDefault(); move(options.length - 1) }
          else if (event.key === 'Enter' && open) { event.preventDefault(); if (activeOption) choose(activeOption.code) }
          else if (event.key === 'Escape' && open) { event.preventDefault(); close() }
        }}
        className={`block h-11 w-full rounded-lg border bg-surface px-3 text-sm text-text-primary ${error ? 'border-danger' : 'border-border'}`}
      />
      {open && (
        // tabIndex -1: Chromium makes a scrollable list without focusable children a Tab stop; tabbing to it blurred the input, closed the list and dropped focus to <body> (BUG-S5-07)
        <ul ref={list} id={listId} role="listbox" aria-label="Countries and territories" tabIndex={-1} className="absolute left-0 right-0 z-20 mt-1 max-h-64 overflow-y-auto rounded-lg border border-border bg-surface py-1 shadow-lg">
          {options.length === 0 && <li role="presentation" className="px-3 py-2 text-sm text-text-muted">No country matches “{query}”.</li>}
          {options.map((o, i) => (
            <li key={o.code ?? 'unknown'} id={`${listId}-${o.code ?? 'unknown'}`} role="option" aria-selected={o.code === value} data-index={i} data-country={o.code ?? 'unknown'}
              onMouseDown={event => event.preventDefault()} onClick={() => choose(o.code)} onMouseMove={() => setActive(i)}
              className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 text-sm ${i === active ? 'bg-surface-selected text-text-primary' : 'text-text-primary'} ${o.code === null ? 'border-b border-border font-semibold' : ''}`}>
              <span>{o.name}</span>
              <span className="font-mono text-[11px] text-text-muted">{o.code === value ? '✓ ' : ''}{o.code ?? ''}</span>
            </li>
          ))}
        </ul>
      )}
      <p id={hintId} className="mt-1 text-xs text-text-muted">Search {COUNTRY_DATASET.count} countries and territories by name or ISO code. Choose {UNKNOWN_ORIGIN} if you do not know.</p>
      {error && <p role="alert" className="mt-1 text-xs text-danger">{error}</p>}
      {status && <p role="status" data-origin-status className="mt-1 text-xs text-text-secondary">{status}</p>}
    </div>
  )
}
