// SELLER-INFO-01 (FR-033): which Seller information is public. Pure, so Node tests it.
//
//   Public (Buyers, Couriers, visitors): store name, handle, logo, cover, About (bio), area/city, Market, member since (already on every profile),
//     plus the business type and, ONLY when the Seller turns "Show the owner’s name on my public profile" on, the owner name.
//   Private (the Seller's team and Adulis): owner name while not shown, mobile number, the source's contact note and verification fixtures.
//     None of these is ever on the effective Seller record, so no public surface can show it by accident.
import type { SellerRecord } from './demo-data/records/sellers.ts'

export const BUSINESS_TYPE_LABEL = { COMPANY: 'Company', INDIVIDUAL: 'Individual seller' } as const

/** The public Seller-information rows of an effective Seller record, in display order; empty when the Seller provides none. */
export function sellerPublicFacts(s: Pick<SellerRecord, 'businessType' | 'publicOwner'>): [string, string][] {
  const rows: [string, string][] = []
  if (s.businessType) rows.push(['Business type', BUSINESS_TYPE_LABEL[s.businessType]])
  if (s.publicOwner) rows.push(['Owner', s.publicOwner])
  return rows
}
