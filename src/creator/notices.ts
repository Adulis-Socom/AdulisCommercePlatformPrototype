// CRE-OPS-01 (Batch 29I): scoped, action-focused in-app Creator notices (PROVISIONAL prototype behaviour; CRE-D02 is OPEN, ADU-CRE-01 p.8). Pure: no
// React, storage, clock or network. Like src/notifications/buyer.ts, notices are DERIVED from the Creator's own records at read time (application
// decisions, Seller decisions, Promotion eligibility, identity links, moderation cases) with deterministic ids, so a re-render never duplicates one and a
// resolved condition drops out. There is no push, SMS, e-mail, marketing or engagement notice: Likes, Saves and follows are never read here (they live
// in the Buyer's store), and nothing is emitted from analytics events. A notice NEVER confers authorization: its action only opens a screen or a form,
// and the action layer re-checks every rule (an APPEAL from a notice still goes through `applyModeration`).
import type { AdmissionState } from './admission.ts'
import { statusOf } from './authoring.ts'
import { appealable, caseCreator, isModerationCase } from './moderation.ts'
import type { World } from './rules.ts'

export const NOTICE_KINDS = ['APPLICATION_DECISION', 'SELLER_DECISION', 'PUBLICATION_FAILED', 'PROMOTION_PRIVATE', 'REAUTH_REQUIRED', 'MODERATION_DECISION', 'APPEAL_OUTCOME'] as const
export type NoticeKind = (typeof NOTICE_KINDS)[number]
export interface CreatorNotice {
  id: string; kind: NoticeKind; at: string; title: string; body: string
  /** Where the notice leads; APPEAL opens the appeal form for `case_id` (the action layer decides whether the appeal is allowed). */
  action: 'PROMOTIONS' | 'YOU' | 'APPEAL' | null
  promotion_id?: string; case_id?: string
}
const lower = (s: string) => s.toLowerCase().replace(/_/g, ' ')

/** The Creator's notices, newest first, each id once. `names` turns a Seller id into its public name; `reasons` an eligibility code into owner wording. */
export function creatorNotices(s: AdmissionState, w: World, creatorId: string, names: (sellerId: string) => string = id => id, reasons: (code: string) => string = lower): CreatorNotice[] {
  const creator = s.creators.find(c => c.creator_id === creatorId)
  if (!creator) return []
  const out: CreatorNotice[] = []
  const promos = s.promotions.filter(p => p.creator_id === creatorId)
  const title = (pid: string) => { const p = promos.find(x => x.promotion_id === pid); return s.revisions.find(r => r.promotion_id === pid && r.revision_no === (p?.current_revision ?? p?.draft_revision))?.title ?? pid }

  const app = s.applications.filter(a => a.creator_id === creatorId && a.decision).sort((a, b) => a.revision - b.revision).at(-1)
  if (app?.decision) {
    const code = app.status === 'SUPERSEDED' ? app.decision.code : app.status // fixture decision codes are finer-grained (e.g. NEEDS_ACTIVITY_EVIDENCE)
    out.push({ id: `APP:${app.application_id}:${app.revision}:${code}`, kind: 'APPLICATION_DECISION', at: app.decision.decided_at, action: null,
      title: code === 'APPROVED' ? 'Creator application approved' : code === 'REJECTED' ? 'Creator application not approved' : 'More information needed for your application', body: app.decision.reason })
  }

  for (const c of s.consents) {
    if (c.creator_id !== creatorId || c.carried_from || !c.decided_at || !(c.status === 'APPROVED' || c.status === 'DECLINED' || c.status === 'REVOKED')) continue
    out.push({ id: `CON:${c.consent_id}:${c.status}`, kind: 'SELLER_DECISION', at: c.decided_at, action: 'PROMOTIONS', promotion_id: c.promotion_id,
      title: `${names(c.seller_id)} ${c.status === 'APPROVED' ? 'approved' : c.status === 'DECLINED' ? 'declined' : 'revoked'} "${title(c.promotion_id)}"`,
      body: c.status === 'APPROVED' ? `Revision ${c.revision_no} can be public while every eligibility check passes.` : c.reason ?? (c.status === 'REVOKED' ? 'The Promotion is no longer covered and left public view.' : 'You may revise and send a new request.') })
  }

  for (const p of promos) {
    const st = statusOf(s, w, p)
    const why = st.reasons.map(reasons).join('; ')
    // A Scheduled Promotion that would fail at its start, or one latched Private before it ever started, is a publication failure (ADU-CRE-01 p.8).
    if (st.state === 'SCHEDULED' && st.reasons.length) out.push({ id: `PUB:${p.promotion_id}:${p.start_at}:${st.reasons.join('+')}`, kind: 'PUBLICATION_FAILED', at: p.state_changed_at, action: 'PROMOTIONS', promotion_id: p.promotion_id, title: `"${title(p.promotion_id)}" will not go live at its start`, body: `Fix this before the start: ${why}.` })
    else if (st.state === 'PRIVATE' && !p.withdrawn_at) {
      const failed = Date.parse(p.state_changed_at) < Date.parse(p.start_at)
      out.push({ id: `PRV:${p.promotion_id}:${p.state_changed_at}`, kind: failed ? 'PUBLICATION_FAILED' : 'PROMOTION_PRIVATE', at: p.state_changed_at, action: 'PROMOTIONS', promotion_id: p.promotion_id,
        title: failed ? `"${title(p.promotion_id)}" could not be published` : `"${title(p.promotion_id)}" is now Private`, body: `Hidden from Buyers: ${why}. It returns only when you revalidate it.` })
    }
  }

  for (const l of s.links) if (l.creator_id === creatorId && l.status === 'REAUTH_REQUIRED') out.push({ id: `LNK:${l.link_id}:${l.last_checked_at}`, kind: 'REAUTH_REQUIRED', at: l.last_checked_at, action: 'YOU', title: `Authorize ${l.handle} again`, body: 'The connection needs a fresh authorization to stay verified. A provider outage is never treated as impersonation.' })

  for (const k of s.cases) {
    if (!isModerationCase(k) || caseCreator(s, k)?.creator_id !== creatorId) continue
    const subject = k.target_type === 'PROMOTION' ? `"${title(k.target_id)}"` : 'Your Creator profile'
    const heading: Record<string, string> = {
      RESTRICT_PROMOTION: `${subject} is restricted by Adulis moderation`, SUSPEND_CREATOR: 'Your Creator profile is suspended', TEMPORARY_SUPPRESSION: `${subject} is hidden while Adulis investigates a report`,
      CONTACT_CORRECTED: `Adulis corrected the business contact details of ${subject}`, RESTORED: k.target_type === 'CREATOR_PROFILE' || k.history?.some(e => e.outcome === 'SUSPEND_CREATOR') ? 'Your Creator profile is restored: revalidate your Promotions to publish them again' : `${subject} is no longer restricted: revalidate it to publish again`,
    }
    // The decision is shown with its reason and the appeal path, never the reporter or the report text (ADU-CRE-01 p.8).
    if (k.outcome && heading[k.outcome] && (k.status !== 'OPEN' || k.outcome === 'TEMPORARY_SUPPRESSION')) {
      out.push({ id: `MOD:${k.case_id}:${k.outcome}`, kind: 'MODERATION_DECISION', at: k.decided_at ?? k.opened_at, case_id: k.case_id, promotion_id: k.target_type === 'PROMOTION' ? k.target_id : undefined,
        action: appealable(k) ? 'APPEAL' : k.outcome === 'RESTORED' ? 'PROMOTIONS' : null, title: heading[k.outcome], body: `${k.decision_reason ?? k.note}${k.status === 'APPEALED' ? ' · Appeal sent: another Founder Operator reviews it.' : ''}` })
    }
    if (k.appeal?.outcome) out.push({ id: `APL:${k.case_id}:${k.appeal.outcome}`, kind: 'APPEAL_OUTCOME', at: k.appeal.resolved_at ?? k.appeal.at, case_id: k.case_id, action: k.appeal.outcome === 'RESTORED' ? 'PROMOTIONS' : null,
      title: k.appeal.outcome === 'RESTORED' ? 'Appeal accepted' : 'Appeal reviewed: the decision stands', body: k.appeal.reason ?? '' })
  }
  return [...new Map(out.map(n => [n.id, n])).values()].sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || a.id.localeCompare(b.id))
}
