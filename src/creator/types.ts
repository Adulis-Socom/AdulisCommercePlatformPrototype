// CRE-DATA-01 (Batch 29C): the Creator domain record shapes. Plain types and string-literal lists (no enums, no React, no clock), shared by the
// fixture (docs/references/creator/Adulis_Creator_Demo_Fixtures.json), its validator, the build script and the later Creator batches (29D..29I).
// Sources: ADU-CRE-01, ADU-PROM-01, ADU-ATTR-01 v0.1 FOUNDER REVIEW drafts (25 Nov 2026), NOT approved implementation contracts: every name here
// mirrors a proposed logical schema (ADU-CRE-01 p.9, ADU-PROM-01 p.11, ADU-ATTR-01 p.8). Policy status of each rule: CREATOR_POLICY_DECISION_REGISTER.
//
// Identity (ADU-CRE-01 p.3): one human = one immutable ordinary Account. A Creator profile is a separate entity that points at that Account; Buyer,
// Seller (team_members in operations.json), Courier and Creator capabilities are independent, and a Founder Operator is a separate principal.
// Every timestamp is ISO 8601 with the Market offset (+03:00, Africa/Addis_Ababa); "now" is the simulated clock (src/simulation/clock.ts).

export const CREATOR_STATES = ['DRAFT', 'PENDING_REVIEW', 'NEEDS_INFORMATION', 'APPROVED', 'REJECTED', 'SUSPENDED', 'CLOSED'] as const
export type CreatorState = (typeof CREATOR_STATES)[number]
/** Provider link state is separate from admission (ADU-CRE-01 p.5, proposed). */
export const LINK_STATES = ['PENDING', 'VERIFIED', 'REAUTH_REQUIRED', 'REVOKED', 'RESTRICTED'] as const
export type LinkState = (typeof LINK_STATES)[number]
export const PROVIDERS = ['TIKTOK', 'INSTAGRAM'] as const
export type Provider = (typeof PROVIDERS)[number]
/** One record per application revision; an older revision becomes SUPERSEDED when the applicant resubmits. */
export const APPLICATION_STATES = ['DRAFT', 'PENDING_REVIEW', 'NEEDS_INFORMATION', 'APPROVED', 'REJECTED', 'SUPERSEDED'] as const
export type ApplicationState = (typeof APPLICATION_STATES)[number]
export const PROMOTION_STATES = ['DRAFT', 'PENDING_SELLER', 'SCHEDULED', 'ACTIVE', 'PRIVATE', 'EXPIRED', 'RESTRICTED', 'ARCHIVED'] as const
export type PromotionState = (typeof PROMOTION_STATES)[number]
/** ADU-PROM-01 p.7 proposed codes, plus TARGET_UNAVAILABLE (unpublished Product), OWNER_WITHDRAWN (p.6) and REVALIDATION_REQUIRED (no automatic restoration). */
export const PRIVATE_REASONS = ['TARGET_OUT_OF_STOCK', 'TARGET_UNAVAILABLE', 'SCENE_PRIVATE', 'SELLER_INELIGIBLE', 'CONSENT_INVALID', 'MEDIA_UNAVAILABLE', 'CREATOR_INELIGIBLE', 'MARKET_INACTIVE', 'OWNER_WITHDRAWN', 'REVALIDATION_REQUIRED'] as const
export type PrivateReason = (typeof PRIVATE_REASONS)[number]
export const CONSENT_STATES = ['REQUESTED', 'APPROVED', 'DECLINED', 'WITHDRAWN', 'REVOCATION_REQUESTED', 'REVOKED', 'SUPERSEDED'] as const
export type ConsentState = (typeof CONSENT_STATES)[number]
/** OFFICIAL_PARTNERSHIP and INDEPENDENT_RECOMMENDATION stay distinct labels; both need Seller confirmation in the prototype (PROM-D02). */
export const CONSENT_TYPES = ['OFFICIAL_PARTNERSHIP', 'INDEPENDENT_RECOMMENDATION', 'SELF_PROMOTION'] as const
export type ConsentType = (typeof CONSENT_TYPES)[number]
/** Truthful disclosure states, provisional (ADU-PROM-01 p.3, p.10; PROM-D07 OPEN). */
export const DISCLOSURES = ['SELF_PROMOTION', 'PAID', 'GIFTED', 'AFFILIATE', 'INDEPENDENT'] as const
export type Disclosure = (typeof DISCLOSURES)[number]
export const IMAGE_STATES = ['READY', 'PROCESSING', 'REJECTED'] as const
export type ImageState = (typeof IMAGE_STATES)[number]
export const CASE_TARGETS = ['CREATOR_PROFILE', 'PROMOTION', 'SOCIAL_IDENTITY', 'EXTERNAL_BUSINESS_CLAIM'] as const
export const CASE_REASONS = ['IMPERSONATION', 'FRAUDULENT_BUSINESS', 'MISLEADING_PROMOTION', 'PROHIBITED_CONTENT', 'UNAUTHORIZED_BUSINESS_CONTACT', 'INTELLECTUAL_PROPERTY', 'PROVIDER_IDENTITY_CONFLICT', 'CONSENT_REVOCATION', 'BUSINESS_CLAIM', 'OTHER'] as const
/** CONTACT_CORRECTED (29F): an audited Operator safety correction of external business contact data (ADU-PROM-01 p.5, PROM-D03). */
/** RESTORED (29I): an Operator lifted a restriction or suspension after a current eligibility recheck (the original decision stays in the case history). */
export const CASE_OUTCOMES = ['RESTRICT_PROMOTION', 'TEMPORARY_SUPPRESSION', 'SUSPEND_CREATOR', 'REVOKE_CONSENT', 'NO_ACTION', 'CONTACT_CORRECTED', 'CLAIM_CONVERTED', 'RESTORED'] as const
export const SOURCE_SURFACES = ['CREATOR_PROFILE', 'PROMOTION_DETAIL', 'PROMOTION_DISCOVERY', 'SEARCH', 'FOLLOWING', 'COLLECTION', 'SHARED_LINK', 'FYP'] as const
export type SourceSurface = (typeof SOURCE_SURFACES)[number]

/** An ordinary Account. `source` says whether it already exists in operations.json (a Seller team member's account) or is a new fictional human. */
export interface Account { account_id: string; source: 'operations.team_members' | 'creator-fixture'; label: string }
/** A Founder Operator principal (separately privileged). `account_id` is the same human's ordinary Account, used only to refuse self-approval. */
export interface Operator { operator_id: string; principal: 'FOUNDER_OPERATOR'; title: string; account_id: string }

export interface AdmissionPolicy {
  policy_version: string; market: string; follower_threshold: number
  /** CRE-D01 OPEN: one verified provider identity at or above the threshold (proposed; the founder package names it ONE_VERIFIED_PROVIDER) vs combined accounts. */
  qualifying_method: 'ONE_VERIFIED_PROVIDER'
  supported_providers: Provider[]; effective_at: string; status: 'ACTIVE' | 'RETIRED' | 'DRAFT'; provenance: string
}

export interface CreatorProfile {
  creator_id: string; account_id: string; handle: string; public_slug: string; display_name: string; bio: string; market: string
  state: CreatorState; revision: number; approved_at: string | null; policy_version: string | null; portrait_asset_id: string
  created_at: string; state_changed_at: string; fictional: true
  /** Founder package facts shown on the profile (PROTO-PRESENTATION-001): niche, Market-local place and the fictional age. Absent on Creators started in the app. */
  niche?: string; location?: string; age?: number
}
export interface HandleAlias { old_handle: string; creator_id: string; retired_at: string }

export interface SocialLink {
  link_id: string; creator_id: string; account_id: string; provider: Provider
  /** The provider-issued stable subject: the identity key. The handle is display-only and may change. */
  provider_subject_id: string; handle: string; canonical_url: string; status: LinkState
  follower_snapshot: { count: number; captured_at: string; source: 'SIMULATED_PROVIDER' }
  verified_at: string | null; last_checked_at: string; simulated: true
}

export interface ApplicationDecision { operator_id: string; code: string; reason: string; decided_at: string; reviewed_revision: number; policy_version: string }
export interface Application {
  application_id: string; creator_id: string; revision: number; status: ApplicationState; submitted_at: string | null
  policy_version: string; threshold_snapshot: number; link_ids: string[]
  follower_evidence: { link_id: string; count: number; captured_at: string }[]
  decision: ApplicationDecision | null
  /** CRE-IDENTITY-01: the applicant's reply to an information request, submitted with the new revision (absent in the fixtures). */
  response?: string
}

export interface RegisteredTarget { type: 'PRODUCT' | 'SCENE'; id: string }
export interface ExternalBusiness {
  business_name: string; phones: string[]; website: string | null; address: string | null; social_links: string[]
  contact_created_at: string; last_contact_edit_at: string | null
}
export interface PromotionImage { asset_id: string; ordinal: number; alt: string; status: ImageState }
export interface PromotionRevision {
  promotion_id: string; revision_no: number; status: 'DRAFT' | 'PUBLISHED' | 'SUPERSEDED'
  title: string; description: string
  source: { provider: Provider; url: string; post_ref: string; availability: 'AVAILABLE' | 'UNAVAILABLE' }
  target_kind: 'REGISTERED_SELLER' | 'EXTERNAL_BUSINESS'
  registered: { seller_id: string; targets: RegisteredTarget[] } | null
  external: ExternalBusiness | null
  images: PromotionImage[]; disclosure: Disclosure; authored_at: string
  /** PROM-001 (29F): the publication window this revision was authored / published with (absent on the 29C fixtures, whose window is the Promotion's). */
  window?: { start_at: string; expires_at: string | null }
  /** FNV-1a of the canonical content (`revisionHash`): a published payload is immutable, so the hash must keep matching. */
  content_hash: string
}
export interface Promotion {
  promotion_id: string; creator_id: string; market: string; public_slug: string
  /** The server-recorded lifecycle state at the snapshot; `promotionStatus` must reproduce it. */
  state: PromotionState; private_reason: PrivateReason | null; state_changed_at: string
  /** Pointer to the current published revision (null = never published); `draft_revision` is unpublished work. */
  current_revision: number | null; draft_revision: number | null
  start_at: string; expires_at: string | null; permanent: boolean
  pin_rank: number | null; withdrawn_at: string | null; archived_at: string | null; created_at: string
}

export interface Consent {
  consent_id: string; creator_id: string; seller_id: string; promotion_id: string; revision_no: number; targets: RegisteredTarget[]
  type: ConsentType; status: ConsentState; requested_at: string; requester_context: 'CREATOR'
  decided_at: string | null; decision_actor: string | null; decision_context: 'SELLER' | null
  agreed_from: string; agreed_until: string | null; reason: string | null; version: number
  /** 29F (CPD-048): a copy-only revision keeps the Seller's decision; the new record names the consent it was carried from. */
  carried_from?: string
}

export interface ModerationCase {
  case_id: string; target_type: (typeof CASE_TARGETS)[number]; target_id: string; reason: (typeof CASE_REASONS)[number]
  /** Who reported, never their identity (reports are confidential). */
  reporter_kind: 'BUYER' | 'SELLER' | 'BUSINESS' | 'SYSTEM'
  status: 'OPEN' | 'ACTIONED' | 'DISMISSED' | 'APPEALED'; outcome: (typeof CASE_OUTCOMES)[number] | null
  opened_at: string; decided_at: string | null; operator_id: string | null; note: string
  // ---- CRE-OPS-01 (29I); absent on the 29C fixtures ----
  /** Append-only audit trail: every accepted action that touches the case adds one entry; entries are never edited or removed. */
  history?: CaseEvent[]
  /** Immutable snapshot of what was reported, taken at intake (revision, hash, targets, states). Never the reporter's identity. */
  evidence?: CaseEvidence
  /** Deduplicated report count, and the reporters' ordinary Accounts in restricted storage (dedupe + no self-decision); never displayed. */
  reports?: number; reporter_accounts?: string[]
  /** The reason the Creator is shown for a decision (never the report text or the reporter). */
  decision_reason?: string | null
  appeal?: { at: string; statement: string; resolved_at: string | null; outcome: 'RESTORED' | 'UPHELD' | null; operator_id: string | null; reason: string | null }
}
export interface CaseEvent { at: string; actor: string; action: string; status: ModerationCase['status']; outcome: ModerationCase['outcome']; note?: string }
export interface CaseEvidence {
  captured_at: string; creator_id: string; creator_state: CreatorState; display_name: string; handle: string
  promotion_id: string | null; revision_no: number | null; content_hash: string | null; title: string | null; target_kind: string | null; targets: string[]; business: string | null
  promotion_state: PromotionState | null
  /** What the reporter wrote (Operator-only, trimmed). */
  details: string
}
/** PROM-003 (29F part 2): DISPUTED = the Creator did not acknowledge; the open case waits for Operator review (Batch 29I). APPROVED = converted. */
export interface BusinessClaim {
  claim_id: string; promotion_id: string; claimant_seller_id: string; case_id: string; status: 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'DISPUTED'; creator_acknowledged: boolean; resolved_at: string | null
  requested_at?: string; requested_by?: string; dispute_reason?: string
}

export interface Follow { buyer_id: string; creator_id: string; at: string }
export interface Like { buyer_id: string; promotion_id: string; at: string }
export interface Save { buyer_id: string; collection_id: string; promotion_id: string; at: string }

export interface ReferralContext {
  referral_context_id: string; creator_id: string; promotion_id: string; revision_no: number; market: string
  target_kind: 'REGISTERED_SELLER' | 'EXTERNAL_BUSINESS'; registered_seller_id: string | null; source_surface: SourceSurface
  issued_at: string; expires_at: string
  /** What `checkReferralContext` must answer at the snapshot: 'VALID' or the rejection code. */
  expected: string
}

export interface CreatorWeek { creator_id: string; week_start: string; week_end: string; profile_visits: number; synthetic: true }
export interface PromotionWeek {
  promotion_id: string; revision_no: number; week_start: string; week_end: string
  detail_views: number; qualified_placement_impressions: number | null
  product_clicks: number; scene_clicks: number; seller_arrivals: number
  phone_taps: number; website_taps: number; social_taps: number; address_taps: number; synthetic: true
}
/** STAB-006 (IR-089): the founder's ORIGINAL daily rows (Market-local days, rebased with the dataset), canonical; the weekly rows are derived from them. */
export interface CreatorDay { creator_id: string; day: string; profile_visits: number; synthetic: true }
export interface PromotionDay {
  promotion_id: string; revision_no: number; day: string
  detail_views: number; product_clicks: number; scene_clicks: number; seller_arrivals: number; phone_taps: number; website_taps: number; synthetic: true
}
export interface CreatorAnalytics {
  label: string; metric_version: string; generated_by: string; weeks: { start: string; end: string }[]; creator_weekly: CreatorWeek[]; promotion_weekly: PromotionWeek[]
  /** Absent on older fixtures: reports then fall back to whole weeks and say so (no daily precision is invented). */
  creator_daily?: CreatorDay[]; promotion_daily?: PromotionDay[]
}
export interface ExportRecord {
  export_id: string; creator_id: string; promotion_id: string | null; range_start: string; range_end: string; format: 'CSV' | 'PDF'
  status: 'PENDING' | 'READY' | 'EXPIRED'; watermark: string; requested_at: string; expires_at: string; metric_version: string; aggregate_only: true
}

/** A founder-package action notification seed (event + read flag). The app derives notices from records (notices.ts); these are kept as the founder's expected set. */
export interface FounderNotification { notification_id: string; creator_id: string; promotion_id: string | null; event: string; created_at: string; read: boolean }
export interface FounderScenario { id: string; scenario: string; expected: string }
export interface CreatorFixtures {
  metadata: {
    dataset_id: string; snapshot: string; market_timezone: string; fictional: true; notice: string; sources: string[]
    /** The founder package this dataset was converted from (tools/creator/convert-founder.mjs): version, anchor, the ONE common time delta, hash, policy verbatim. */
    founder?: { version: string; scope: string; anchor_utc: string; rebase_delta_minutes: number; source_sha256: string; production_status: string; media_status: string; policy: Record<string, unknown> }
  }
  accounts: Account[]; operators: Operator[]; admission_policies: AdmissionPolicy[]
  creators: CreatorProfile[]; handle_aliases: HandleAlias[]; social_links: SocialLink[]; applications: Application[]
  promotions: Promotion[]; promotion_revisions: PromotionRevision[]; consents: Consent[]
  moderation_cases: ModerationCase[]; business_claims: BusinessClaim[]
  follows: Follow[]; likes: Like[]; saves: Save[]; referral_contexts: ReferralContext[]
  analytics: CreatorAnalytics; exports: ExportRecord[]
  /** Founder package extras (absent on older fixtures). */
  notifications?: FounderNotification[]; scenarios?: FounderScenario[]
}
