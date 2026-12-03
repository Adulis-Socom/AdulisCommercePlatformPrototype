// STORY-01 (FR-036): custom Story duration, pure (no React, no store) so Node can unit-test it (explicit .ts imports only).
//
// Provisional policy (FDS-023): a duration is a whole number of minutes from 1 through 1,440 (24 hours) inclusive, entered as hours + minutes.
// The Story stores the exact duration; it expires at its ACTUAL publication time + duration (never the draft's creation time). A live Story's
// duration may change only while it is live, never past 24 hours from its original publication and never to or below the time already elapsed
// (that would end it: withdraw it instead). An expired or withdrawn Story is never edited back to life.
//
// Time is the shared prototype clock: `clockHours` hours after the dataset snapshot (Market time, Africa/Addis_Ababa, +03:00); minutes are exact
// integers (clock hours are rounded to the minute before any comparison).

export const STORY_MIN_MINUTES = 1
export const STORY_MAX_MINUTES = 1440
/** Stories saved before STORY-01 have no duration: they keep the earlier fixed 24 hours. */
export const DEFAULT_STORY_MINUTES = STORY_MAX_MINUTES

export type DurationCheck = { ok: true; minutes: number } | { ok: false; error: string }
const WHOLE = /^\d+$/

/** Hours and minutes as typed (blank = 0 when the other field has a value). Rejects non-integers, negatives, 0 and anything above 24 hours. */
export function parseStoryDuration(hours: string, minutes: string): DurationCheck {
  const h = hours.trim(), m = minutes.trim()
  if (!h && !m) return { ok: false, error: 'Enter how long the Story stays live, from 1 minute to 24 hours.' }
  if ((h && !WHOLE.test(h)) || (m && !WHOLE.test(m))) return { ok: false, error: 'Use whole numbers only: hours from 0 to 24 and minutes from 0 to 59.' }
  const hh = Number(h || 0), mm = Number(m || 0)
  if (mm > 59) return { ok: false, error: 'Minutes must be from 0 to 59. Put whole hours in the hours field.' }
  return checkMinutes(hh * 60 + mm)
}
export function checkMinutes(total: number): DurationCheck {
  if (!Number.isInteger(total)) return { ok: false, error: 'The duration must be a whole number of minutes.' }
  if (total < STORY_MIN_MINUTES) return { ok: false, error: 'The duration must be at least 1 minute.' }
  if (total > STORY_MAX_MINUTES) return { ok: false, error: 'A Story can stay live for at most 24 hours.' }
  return { ok: true, minutes: total }
}
/** 390 -> { hours: 6, minutes: 30 } (for the two input fields). */
export const splitMinutes = (total: number) => ({ hours: Math.floor(total / 60), minutes: total % 60 })
/** 390 -> "6 h 30 min", 60 -> "1 h", 45 -> "45 min", 1440 -> "24 h". */
export function formatDuration(total: number): string {
  const { hours, minutes } = splitMinutes(Math.max(0, Math.round(total)))
  return [hours ? `${hours} h` : '', minutes || !hours ? `${minutes} min` : ''].filter(Boolean).join(' ')
}
/** Remaining time: "6 h 30 min left", "12 h left", "1 min left". */
export const formatLeft = (minutesLeft: number) => `${formatDuration(Math.max(0, minutesLeft))} left`

/** The clock as whole minutes (clock hours are kept in hours; a minute step adds 1/60). */
export const clockMinutes = (clockHours: number) => Math.round(clockHours * 60)
export interface TimedStory { publishedAt: number | null; durationMinutes?: number }
export const storyMinutes = (s: Pick<TimedStory, 'durationMinutes'>) => s.durationMinutes ?? DEFAULT_STORY_MINUTES
/** Minute on the prototype clock at which a published Story expires (null while it is unpublished). */
export const expiryMinute = (s: TimedStory): number | null => (s.publishedAt === null ? null : clockMinutes(s.publishedAt) + storyMinutes(s))
/** Whole minutes left at `clockHours` (<= 0 once expired; the full duration while unpublished). */
export const minutesLeft = (s: TimedStory, clockHours: number): number => {
  const end = expiryMinute(s)
  return end === null ? storyMinutes(s) : end - clockMinutes(clockHours)
}

/**
 * A new duration for a LIVE Story. It stays bound to the original publication time: at most 24 hours from it (the 1..1440 bound) and longer
 * than the time already elapsed (a shorter one would end the Story at once; withdrawing is the explicit way to end it).
 */
export function changeLiveDuration(s: TimedStory, next: number, clockHours: number): DurationCheck {
  if (s.publishedAt === null) return { ok: false, error: 'Only a published Story has a running duration.' }
  if (minutesLeft(s, clockHours) <= 0) return { ok: false, error: 'This Story has expired. An expired Story cannot be extended or brought back.' }
  const c = checkMinutes(next)
  if (!c.ok) return c
  const elapsed = clockMinutes(clockHours) - clockMinutes(s.publishedAt)
  if (c.minutes <= elapsed) return { ok: false, error: `This Story has already been live for ${formatDuration(elapsed)}. Choose a longer duration, or withdraw it to end it now.` }
  return c
}

/** Market-local ISO time `minutes` after a snapshot such as '2026-11-27T10:00:00+03:00' (the Market offset is fixed at +03:00, no daylight saving). */
export function clockIso(snapshot: string, minutes: number): string {
  const ms = Date.parse(snapshot) + minutes * 60000 + 3 * 3600000
  return `${new Date(ms).toISOString().slice(0, 16)}:00+03:00`
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** '2026-11-27T16:30:00+03:00' -> "27 Nov 2026, 16:30 EAT" (read from the string: the device time zone is never used). */
export const marketTime = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}, ${iso.slice(11, 16)} EAT`
