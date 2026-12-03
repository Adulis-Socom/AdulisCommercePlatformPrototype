// STAB-002 / CRE-UX-02 (FR-047): the ordinary Account each fixture Creator acts from in the Mobile App. The founder package gives the Creators Accounts
// (AC-CRE-nn, and Nahom's existing Signal Room Owner Account AC-DS-19-TM01) but no Buyer identity, so a pending or needs-information applicant
// (CRE-06 Mikael, CRE-07 Ruth) could never reach its application from the Buyer You tab. Each gets the minimal Buyer-app identity: its name only.
// No purchases, Orders, follows, Collections, area, phone or handle are invented (the app treats it as a signed-in Buyer with an empty history),
// it is never merged with a marketplace Buyer (BY-nn), and it is not in BUYER_IDS, so no Seller, Courier or Operator surface lists it. Plain TS.
import { CREATOR_DATA } from './data.ts'
import type { BuyerRecord } from '../demo-data/records/buyers.ts'

/** The Buyer-app id of an ordinary Account; `buyerAccount` (admission.ts) maps it back (AC-CRE-06 <-> CRE-06, AC-DS-19-TM01 <-> DS-19-TM01). */
export const accountBuyerId = (account: string) => account.replace(/^AC-/, '')
export const CREATOR_ACCOUNT_BUYERS: Readonly<Record<string, BuyerRecord>> = Object.fromEntries(
  (CREATOR_DATA?.creators ?? []).map(c => [accountBuyerId(c.account_id), { name: c.display_name, primary: false }]),
)
export const CREATOR_ACCOUNT_BUYER_IDS: readonly string[] = Object.keys(CREATOR_ACCOUNT_BUYERS)

// "Switch to Buyer mode" from the Creator section (13): the Buyer section (05) opens signed in as this Account on its You tab. Read at mount, cleared
// after mount (an effect, so StrictMode's double initializer still sees it). Navigation only: it confers nothing.
let pendingBuyer: string | undefined
export const requestBuyerAccount = (buyerId: string) => { pendingBuyer = buyerId }
export const peekBuyerAccount = () => pendingBuyer
export const clearBuyerAccountRequest = () => { pendingBuyer = undefined }
