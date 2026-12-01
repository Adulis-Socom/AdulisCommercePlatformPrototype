// FR-023 (BUYER-FIX-05): the Buyer's configurable phone number. Pure (no React, no clock, no storage): normalise, format, mask and conflict-check.
// Ethiopian mobile numbers only, the same market and +251 prefix the PhoneInput shows. Nothing here sends anything: verification is simulated by the screen.

export type PhoneResult = { ok: true; e164: string } | { ok: false; reason: string }

/** The 9-digit national number: a mobile starting 9 (Ethio Telecom) or 7 (Safaricom Ethiopia). */
const NATIONAL = /^[79]\d{8}$/

/**
 * Accepts 9XXXXXXXX, 09XXXXXXXX, 251 9XXXXXXXX, +251 9XXXXXXXX and 00251 9XXXXXXXX (also 7...), with spaces, dashes, dots or brackets.
 * Returns the canonical +251XXXXXXXXX form, or why it is not one.
 */
export function normalizePhone(input: string): PhoneResult {
  const raw = input.trim()
  if (!raw) return { ok: false, reason: 'Enter a phone number.' }
  if (/[^\d\s().+-]/.test(raw)) return { ok: false, reason: 'Use digits only, for example 9 12 34 56 78.' }
  if (raw.includes('+') && !raw.startsWith('+')) return { ok: false, reason: 'A + can only start the number.' }
  let digits = raw.replace(/\D/g, '')
  if (raw.startsWith('+') && !digits.startsWith('251')) return { ok: false, reason: 'Only Ethiopian numbers (+251) are supported.' }
  if (digits.startsWith('00251')) digits = digits.slice(2)
  if (digits.startsWith('251')) digits = digits.slice(3)
  else if (digits.startsWith('0')) digits = digits.slice(1)
  if (!NATIONAL.test(digits)) return { ok: false, reason: 'Enter a 9-digit Ethiopian mobile number starting with 9 or 7.' }
  return { ok: true, e164: `+251${digits}` }
}

/** '+251912345678' -> '+251 912 345 678'. Anything that is not canonical is returned as given. */
export const formatPhone = (e164: string) => (/^\+251\d{9}$/.test(e164) ? `+251 ${e164.slice(4, 7)} ${e164.slice(7, 10)} ${e164.slice(10)}` : e164)

/** '+251912345678' -> '+251 9•• ••• •78', the masked style the Sign-in details already use. */
export const maskPhone = (e164: string) => (/^\+251\d{9}$/.test(e164) ? `+251 ${e164[4]}•• ••• •${e164.slice(-2)}` : e164)

/** The Buyer whose number this is, among the OTHER accounts' numbers; null when it is free. `owners` maps Buyer id to canonical number. */
export function phoneOwner(e164: string, owners: Readonly<Record<string, string | undefined>>, self: string): string | null {
  for (const [buyer, number] of Object.entries(owners)) if (buyer !== self && number === e164) return buyer
  return null
}

/** Buyer id -> number for every account in a workspace's `buyers` map that has set one (keys are `dataset|mode|buyer`; only the MVP slice stores it). */
export function phonesOf(buyers: Readonly<Record<string, { phone?: string }>>, dataset: string): Record<string, string> {
  const prefix = `${dataset}|mvp|`
  const out: Record<string, string> = {}
  for (const [key, session] of Object.entries(buyers)) if (key.startsWith(prefix) && session.phone) out[key.slice(prefix.length)] = session.phone
  return out
}
