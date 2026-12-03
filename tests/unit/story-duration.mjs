// STORY-01 (FR-036): custom Story duration boundaries and expiry derivation (no browser). `node tests/unit/story-duration.mjs`
import { parseStoryDuration, checkMinutes, formatDuration, formatLeft, splitMinutes, expiryMinute, minutesLeft, changeLiveDuration, clockIso, marketTime, clockMinutes, DEFAULT_STORY_MINUTES } from '../../src/story-duration.ts'

let pass = 0, fail = 0
const ck = (label, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : ' — ' + JSON.stringify(detail)?.slice(0, 300)}`); ok ? pass++ : fail++ }
const ok = (h, m, minutes) => { const r = parseStoryDuration(h, m); ck(`accepts ${JSON.stringify([h, m])} = ${minutes} min`, r.ok && r.minutes === minutes, r) }
const no = (h, m, re) => { const r = parseStoryDuration(h, m); ck(`rejects ${JSON.stringify([h, m])}${re ? ` (${re})` : ''}`, !r.ok && (!re || re.test(r.error)), r) }

// Accepted boundaries: 1 minute, 1 hour, 10 hours, 6 h 30 min, 24 hours exactly.
ok('0', '1', 1); ok('', '1', 1); ok('1', '0', 60); ok('1', '', 60); ok('10', '0', 600); ok('6', '30', 390); ok('24', '0', 1440); ok('23', '59', 1439); ok(' 6 ', ' 30 ', 390)
// Rejected: zero, negative, above 24 h, non-integers, empty, minutes above 59.
no('0', '0', /at least 1 minute/); no('', '', /Enter how long/); no('24', '1', /at most 24 hours/); no('25', '0', /at most 24 hours/); no('0', '1441', /0 to 59/)
no('-1', '0', /whole numbers/); no('0', '-5', /whole numbers/); no('1.5', '0', /whole numbers/); no('0', '30.5', /whole numbers/); no('abc', '', /whole numbers/); no('1e1', '0', /whole numbers/); no('6', '60', /0 to 59/)
ck('checkMinutes: 1440 ok, 1441 / 0 / -1 / 1.5 / NaN rejected', checkMinutes(1440).ok && [1441, 0, -1, 1.5, NaN].every(n => !checkMinutes(n).ok))

// Formatting.
ck('formatDuration: 390 -> "6 h 30 min", 60 -> "1 h", 1440 -> "24 h", 45 -> "45 min", 1 -> "1 min", 0 -> "0 min"',
  formatDuration(390) === '6 h 30 min' && formatDuration(60) === '1 h' && formatDuration(1440) === '24 h' && formatDuration(45) === '45 min' && formatDuration(1) === '1 min' && formatDuration(0) === '0 min')
ck('formatLeft keeps the earlier whole-hour wording ("12 h left", "24 h left") and is exact below an hour', formatLeft(720) === '12 h left' && formatLeft(1440) === '24 h left' && formatLeft(30) === '30 min left' && formatLeft(-5) === '0 min left')
ck('splitMinutes(390) = 6 h 30 min', JSON.stringify(splitMinutes(390)) === '{"hours":6,"minutes":30}')

// Derivation: expiry = ACTUAL publication time + duration (clock hours, exact minutes).
const draft = { publishedAt: null, durationMinutes: 390 }
ck('a draft has no expiry and keeps its full duration (creation time never counts)', expiryMinute(draft) === null && minutesLeft(draft, 100) === 390)
const pub = { publishedAt: 5, durationMinutes: 390 } // published at clock hour 5
ck('published at hour 5 for 390 min: expires at minute 690 (hour 11:30)', expiryMinute(pub) === 690)
ck('...6 h later 30 min are left', minutesLeft(pub, 11) === 30)
ck('...1 minute before expiry 1 minute is left (minute steps are exact)', minutesLeft(pub, 5 + 389 / 60) === 1)
ck('...at expiry 0 is left (expired), and below after', minutesLeft(pub, 11.5) === 0 && minutesLeft(pub, 12) < 0)
ck('a Story saved before STORY-01 (no duration) keeps 24 hours', DEFAULT_STORY_MINUTES === 1440 && expiryMinute({ publishedAt: 0 }) === 1440)
const full = { publishedAt: 2, durationMinutes: 1440 }
ck('24 h exactly: live 1 minute before, expired at 24 h', minutesLeft(full, 2 + 1439 / 60) === 1 && minutesLeft(full, 26) === 0)
ck('clockMinutes rounds fractional clock hours to the minute (1/60 steps never drift)', clockMinutes(Array.from({ length: 60 }, () => 1 / 60).reduce((a, b) => a + b, 0)) === 60)

// Live duration changes: bound to the original publication, never past 24 h, never resurrecting.
ck('a live Story may be extended up to 24 h from its original publication', changeLiveDuration(pub, 1440, 8).ok)
ck('...never beyond 24 h (1441 rejected)', !changeLiveDuration(pub, 1441, 8).ok)
ck('...never to or below the time already elapsed (3 h elapsed, 180 min rejected, 181 ok)', !changeLiveDuration(pub, 180, 8).ok && changeLiveDuration(pub, 181, 8).ok)
const ex = changeLiveDuration(pub, 1440, 12)
ck('an expired Story cannot be extended (no resurrection)', !ex.ok && /expired/i.test(ex.error), ex)
ck('a draft has no running duration to change', !changeLiveDuration(draft, 60, 0).ok)

// Shared clock, Market time (+03:00), never the device time zone.
ck('clockIso: snapshot + 390 min = 16:30 +03:00', clockIso('2026-11-27T10:00:00+03:00', 390) === '2026-11-27T16:30:00+03:00')
ck('clockIso crosses midnight in Market time', clockIso('2026-11-27T10:00:00+03:00', 1440) === '2026-11-28T10:00:00+03:00' && clockIso('2026-11-27T22:00:00+03:00', 180) === '2026-11-28T01:00:00+03:00')
ck('marketTime formats "27 Nov 2026, 16:30 EAT"', marketTime('2026-11-27T16:30:00+03:00') === '27 Nov 2026, 16:30 EAT')

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
