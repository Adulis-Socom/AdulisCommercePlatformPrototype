// STAB-002 (PROTO-STABILIZATION-001, FR-046): the Adulis Creator handle rules, shared by the action layer (admission.ts START / SET_HANDLE), the inline
// availability feedback in Creator mode You > Edit profile and the application, and public routing (discovery.ts creatorBySlug). Pure: no React, no storage.
// A handle is the Creator's Adulis name (`@amira-creator-demo`); its canonical slug is the public route (`/c/amira-creator-demo`). Provider handles
// (TikTok / Instagram) are separate and never checked here. Provisional rules: FDS register (handle format, aliases, immediate change after approval).
import { VIEWS } from '../public-web.ts'
import type { CreatorProfile, HandleAlias } from './types.ts'

export const HANDLE_MIN = 3
export const HANDLE_MAX = 30
/** Lower-case letters and digits, single `.`, `_` or `-` between them (never first, last or doubled). */
const FORMAT = /^[a-z0-9]+([._-][a-z0-9]+)*$/
/**
 * Words a Creator handle may never be: the public Web routes (src/public-web.ts views and surfaces, the `/c/` and `/p/` path segments) and platform roles,
 * so a profile can never pose as an Adulis page, role or support channel. Compared on the canonical slug.
 */
export const RESERVED_HANDLES: ReadonlySet<string> = new Set([
  ...VIEWS, 'storefront', 'web', 'c', 'p', 'api', 'app', 'www', 'admin', 'adulis', 'official', 'support', 'help', 'security', 'operator', 'staff', 'team',
  'buyer', 'courier', 'creators', 'sellers', 'promotions', 'scenes', 'products', 'collections', 'settings', 'account', 'login', 'signin', 'signup', 'you', 'me', 'null', 'undefined',
])

/** The stored form: trimmed, one leading `@`, lower case (handles are case-insensitive). */
export const normalizeHandle = (input: string) => `@${input.trim().replace(/^@+/, '').toLowerCase()}`
/** The canonical slug a handle routes as: separators collapse to `-`, so `@amira.demo`, `@Amira_Demo` and `@amira-demo` are one name. */
export const handleSlug = (handle: string) => normalizeHandle(handle).slice(1).replace(/[._-]+/g, '-')

export interface HandleProblem { code: 'HANDLE_EMPTY' | 'HANDLE_LENGTH' | 'HANDLE_FORMAT' | 'HANDLE_RESERVED' | 'HANDLE_TAKEN' | 'HANDLE_RETIRED'; message: string }
export interface HandleSpace { creators: readonly CreatorProfile[]; aliases: readonly HandleAlias[]; promotions?: readonly { public_slug: string }[] }

/**
 * Why `input` cannot be the handle of `creatorId` (undefined: a new applicant), or null when it can. The Creator's own current handle and its own retired
 * handles are allowed (an alias is never transferred: another Creator's current or retired slug is refused, closed profiles included).
 */
export function handleProblem(space: HandleSpace, input: string, creatorId?: string): HandleProblem | null {
  const bare = normalizeHandle(input).slice(1)
  if (!bare) return { code: 'HANDLE_EMPTY', message: 'Enter a handle.' }
  if (bare.length < HANDLE_MIN || bare.length > HANDLE_MAX) return { code: 'HANDLE_LENGTH', message: `A handle has ${HANDLE_MIN} to ${HANDLE_MAX} characters.` }
  if (!FORMAT.test(bare)) return { code: 'HANDLE_FORMAT', message: 'Use letters, numbers and single dots, dashes or underscores between them.' }
  const slug = handleSlug(bare)
  if (RESERVED_HANDLES.has(slug)) return { code: 'HANDLE_RESERVED', message: `@${bare} is reserved by Adulis.` }
  if (space.creators.some(c => c.creator_id !== creatorId && (c.public_slug === slug || handleSlug(c.handle) === slug)) || space.promotions?.some(p => p.public_slug === slug)) return { code: 'HANDLE_TAKEN', message: `@${bare} is already taken.` }
  if (space.aliases.some(a => a.creator_id !== creatorId && handleSlug(a.old_handle) === slug)) return { code: 'HANDLE_RETIRED', message: `@${bare} belonged to another Creator and stays retired.` }
  return null
}
/** The Creator a retired handle's slug still points to (never transferred), if any. */
export const aliasOwner = (aliases: readonly HandleAlias[], slug: string) => aliases.find(a => handleSlug(a.old_handle) === slug)?.creator_id
