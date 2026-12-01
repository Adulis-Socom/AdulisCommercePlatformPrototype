// COMP-FIX-01 (FR-029): the Seller Companion's stock entry. Pure (no React, no storage), so Node unit-tests it. A quantity is typed as text and only
// becomes a number here: nothing is clamped, rounded or guessed, so a wrong entry is refused with a sentence instead of silently becoming another number.
export type QuantityCheck = { ok: true; value: number } | { ok: false; message: string }

/** The absolute quantity a Seller typed: a whole number from 0 to `max` (digits only). Refuses with a message that names the problem and says nothing changed. */
export function checkQuantity(text: string, max: number): QuantityCheck {
  const t = text.trim()
  const no = (message: string): QuantityCheck => ({ ok: false, message: `${message} Nothing was changed.` })
  if (t === '') return no('Enter the quantity in stock.')
  if (/^-/.test(t)) return no('Quantity cannot be negative: enter 0 or more.')
  if (/^\d+[.,]\d*$/.test(t) || /^[.,]\d+$/.test(t)) return no('Enter a whole number, such as 12, with no decimals.')
  if (!/^\d+$/.test(t)) return no('Use digits only, such as 12.')
  const value = Number(t)
  if (!Number.isSafeInteger(value) || value > max) return no(`The most you can enter is ${max.toLocaleString('en-US')}.`)
  return { ok: true, value }
}

/** What the confirmation says: the exact row and both quantities. */
export const describeStockChange = (label: string, before: number, after: number): string =>
  before === after ? `${label} is already ${after}. Nothing to update.` : `Updated ${label}: ${before} → ${after} in stock.`
