// COURIER-FIX-01 (FR-030): the ONE decision whether a Seller may use Courier services now. Pure TypeScript (no React, storage or clock; type-only imports), so Node
// unit-tests it and every consumer (Seller Console, Companion, Courier pools, offers, Orders, notifications, the shared action layer in orders.ts) reads the same answer.
//
// A Seller is ELIGIBLE exactly when it is ACTIVE and its CURRENT fulfilment configuration includes Courier Delivery. The configuration is:
//   Buyer Collection and Seller Delivery: the Seller's source `fulfilment` text (catalogue, never edited);
//   Courier Delivery: `SimState.courierOn[seller]`, seeded from operations.simulation_courier_settings.courier_delivery_enabled (a Seller with no row is off) and
//   changed only by the Seller's own SET_COURIER_DELIVERY action (the Store setup toggle). The source `fulfilment` text never lists Courier Delivery.
// Courier approval status, a Courier's coverage or a Courier's availability are DIFFERENT questions (who may serve): they are checked after this one and never make a
// Seller eligible. A historical relationship, comment or completed Order is never evidence of current eligibility.
import type { SimState } from './orders.ts'

export type FulfilmentConfig = 'NONE' | 'COLLECTION_ONLY' | 'SELLER_DELIVERY_ONLY' | 'MIXED_NON_COURIER' | 'COURIER_ONLY' | 'MIXED_COURIER'
export const CONFIG_LABEL: Record<FulfilmentConfig, string> = {
  NONE: 'No fulfilment method', COLLECTION_ONLY: 'Buyer Collection only', SELLER_DELIVERY_ONLY: 'Seller Delivery only', MIXED_NON_COURIER: 'Collection + Seller Delivery (no Courier)',
  COURIER_ONLY: 'Courier Delivery only', MIXED_COURIER: 'Mixed including Courier Delivery',
}
export interface SellerMethods { collection: boolean; sellerDelivery: boolean; courier: boolean }
export type CourierCode = 'ELIGIBLE' | 'UNKNOWN_SELLER' | 'SELLER_NOT_ACTIVE' | 'COURIER_DELIVERY_OFF'
export interface CourierDelivery {
  eligible: boolean; code: CourierCode; reason: string; methods: SellerMethods; config: FulfilmentConfig
  /** Where the Courier Delivery flag came from: the dataset's scenario setting, or the Seller's own change this session. */
  source: 'SEED' | 'SELLER_SETTING'
}

/** Buyer Collection and Seller Delivery from the source text ("Collection; Seller Delivery", "Seller Delivery", "Not configured"). */
export const sourceMethods = (fulfilment: string | undefined): Pick<SellerMethods, 'collection' | 'sellerDelivery'> =>
  ({ collection: /collection/i.test(fulfilment ?? ''), sellerDelivery: /seller delivery/i.test(fulfilment ?? '') })

export function configOf(m: SellerMethods): FulfilmentConfig {
  if (m.courier) return m.collection || m.sellerDelivery ? 'MIXED_COURIER' : 'COURIER_ONLY'
  if (m.collection && m.sellerDelivery) return 'MIXED_NON_COURIER'
  return m.collection ? 'COLLECTION_ONLY' : m.sellerDelivery ? 'SELLER_DELIVERY_ONLY' : 'NONE'
}

/** The configured Courier Delivery flag, whatever the lifecycle (the Store setup shows this one). */
export const courierConfigured = (s: Pick<SimState, 'courierOn'>, sellerId: string): boolean => s.courierOn[sellerId] === true

/** THE authoritative eligibility. `seller` is the Seller's world record (id, name, lifecycle, source fulfilment text). */
export function courierDelivery(seller: { id: string; name?: string; lifecycle: string; fulfilment?: string } | undefined, s: Pick<SimState, 'courierOn' | 'courierSet'>): CourierDelivery {
  const methods: SellerMethods = { ...sourceMethods(seller?.fulfilment), courier: seller ? s.courierOn[seller.id] === true : false }
  const base = { methods, config: configOf(methods), source: seller && s.courierSet?.[seller.id] ? 'SELLER_SETTING' as const : 'SEED' as const }
  if (!seller) return { ...base, eligible: false, code: 'UNKNOWN_SELLER', reason: 'Unknown Seller' }
  const name = seller.name ?? seller.id
  if (seller.lifecycle !== 'ACTIVE') return { ...base, eligible: false, code: 'SELLER_NOT_ACTIVE', reason: `${name} is ${seller.lifecycle.toLowerCase()}, so it cannot use Courier services` }
  if (!methods.courier) return { ...base, eligible: false, code: 'COURIER_DELIVERY_OFF', reason: `${name} does not offer Courier Delivery now (turn it on in Store setup)` }
  return { ...base, eligible: true, code: 'ELIGIBLE', reason: `${name} offers Courier Delivery` }
}
