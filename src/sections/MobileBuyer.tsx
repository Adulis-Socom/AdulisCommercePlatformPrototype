import { Fragment, createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Button } from '../components/ui/Button'
import { useThemeLab } from '../theme/ThemeProvider'
import { AUTH_BACKGROUNDS, DEFAULT_AUTH_BACKGROUND, authBackground } from '../theme/auth-background'
import { PhoneInput, SearchInput, Select, Textarea, TextInput } from '../components/ui/Input'
import { BuyerChat } from './buyer-chat'
import { ToastSlot } from '../ToastHost'
import { useBuyerFeed, type BuyerFeed } from './buyer-notifications'
import { TYPE_DETAIL, TYPE_LABEL, settingsFor, type BuyerNotification, type NotificationType } from '../notifications/buyer'
import { buyerKey, sessionOf, useWorkspace, type BuyerSession } from '../seller-workspace'
import { formatPhone, maskPhone, normalizePhone, phoneOwner, phonesOf } from '../buyer-phone'
import { BuyerCtx, useBuyer } from '../buyer-context'
import { DATASET, isLegacy } from '../marketplace/registry'
import { INDEX } from '../marketplace/import'
import { useSim, useSimOrNull } from '../simulation/store'
import { isOpen, ordersOfBuyer, sortNewest, type SimState } from '../simulation/orders'
import { buyAgain as resolveBuyAgain, purchasedProducts, reviewState, type CurrentOffer, type PurchaseGroup, type PurchaseRecord } from '../simulation/purchases'
import { OrderDetail as SimOrderDetail, OrderRows, SimBar } from '../simulation/ui'
import { cartFulfilment, describeMethods, sellerMethods, type CartFulfilment } from '../fulfilment'
import { MAX_COLLECTION_NAME, add as addToCollection, applyLegacySaves, clean as cleanName, create as createCollection, ensureDefault, isSaved as savedIn, newestFirst, normalize as normalizeCollections, recentlySaved, remove as removeCollection, removeItem, rename as renameCollection, savedScreenOrder, split as splitCollection, unsave, type BuyerCollection } from '../buyer-collections'
import { Skeleton } from '../components/ui/Overlay'
import { VerificationFailed } from '../components/ui/Handoff'
import {
  PhoneFrame, BottomNav, IconHome, IconShop, IconHeart, IconOrders, IconUser,
  IconSearch, IconChevronDown, IconChevronRight, usePhoto, Pic,
} from './ShellHelpers'
import { photoSize, portraitUrl } from '../marketplace/assets'
import { useStory, useStoryMoment } from '../StoryClock'
import { useAuthoredBuyer, type AuthoredView } from './buyer-authored'
import { NO_FILTERS, facets, searchProducts, searchScenes, searchSellers, type ProductDoc, type ProductFilters, type SceneDoc, type SellerDoc } from '../buyer-search'
import { findTaxonomy } from '../demo-data/taxonomy'
import { EditorialContents, EditorialLanding, resolveView } from './editorial-discovery'
import { InstallPrompt, PublicShareSheet, UnavailableView } from './storefront-public'
import { CreatorApplication, useCreatorEntry } from './creator-application'
import { CreatorPhone, sellerSwitch, useCreatorModeAvailable } from './creator-mode'
import { CREATOR_ACCOUNT_BUYER_IDS, clearBuyerAccountRequest, peekBuyerAccount } from '../creator/accounts'
import { buyerAccount } from '../creator/admission'
import { buyerLink, installFromSignIn, installMessage, publicUrl, refinesPage, resolveWebRoute, type PublicLink } from '../public-web'
import { MAX_OPENED, MAX_SEARCHES, orderedDiscounts, orderedFollowing, orderedLocallyMade, rankedForYou, searchTieBreak, type DiscoverySignals } from '../discovery/rank'
import { DEFAULT_PLACEMENT, placeCreatorAttributions, type PlacementLead } from '../discovery/creator-placement'
import { useCreators, type CreatorStore } from '../creator/store'
import { CREATOR_DATA } from '../creator/data'
import { creatorBySlug, followedPromotions, followingFeed, onReferral, promotionBySlug, promotionSaveKey, referralSeam, sceneLeads, searchCreators, searchPromotions, type PublicPromotion, type ReferralSeam } from '../creator/discovery'
import type { CreatorProfile, SourceSurface } from '../creator/types'
import { CreatorProfileView, CreatorReportSheet, CreatorRow, type CreatorReportTarget, FollowingPromotion, ForYouAttribution, ForYouExperimentSwitch, PromotionCard, PromotionDetailView, ReferralTrack, SavedPromotion, sellerName as creatorSellerName, usePromotionTitle, useSavedPromotion } from './buyer-creators'
import {
  BUYERS, BUYER_IDS, CHATBOTS, CHECKOUT_TESTS, CLAIMS, COLLECTIONS, COLLECTION_IDS, CONTEXT_GROUPS, CONVERSATIONS, CONVERSATION_IDS, COURIERS, DELETION_CONSEQUENCES, DELETION_REASONS, DEMO_CARTS, GENERAL_CONTEXT, GUEST_STATE,
  MARKET, MODERATION_CASES, ORDERS, ORDER_TIMELINES, REVIEWS, REVIEW_IDS, SURFACE_DEFAULTS,
  accountDeletionPreviewAt, activeDiscount, buyerGeo, setActiveGeo, buyerVisiblePostsAt, buyerVisibleProductsAt, buyerVisibleSellers, byMessageTime, checkoutTotalsAt, unitPriceFor, claimStateAt, claimSubmitted, claimsForOrder,
  contextChoicesAt, contextGroupOf, contextKey, contextSubject, conversationBetween, currentPrice, describeFulfilment, discountsAt, discoveryAreas, effectiveMessagesAt, finalHandoffAt, followingAt,
  forYouAt, formatAge, formatClock12, formatClockShort, formatCompactCount, formatDate, formatDayMonth, formatEtb, formatMonthYear, fulfilmentOptionsAt, happenedBefore, initials, isBuyerVisibleAt,
  isBuyerVisiblePostAt, isContextChoiceAt, isPurchasableAt, issueAccountDeletionCapability, lineOptions, locallyMadeAt, nearbyAt, notificationTime, notificationsAt, onAdulisSince, ordersAt, orderStateAt, orderTotals, paidAt, paymentAttempts,
  productQualityAt, productReviewsAt, productsSubtotal, purchasedProductsAt, requestAccountDeletionAt, reviewEligibilityAt, reviewEntitlementsAt, reviewsAt, sameContext, sceneReviewProducts, sellerCompletedOrdersAt, sellerPostsAt, liveSellerPostsAt, liveSellerProductsAt, sellerProductsAt, sellerReviewsAt,
  sellerServiceAt, shortName, stateTime, storyGroupsAt, testPaymentRef, trustAt, trustLabel,
  type AccountDeletionCapability, type BuyerId, type CalendarDate, type DeletionBlocker, type ProductPurchase, type PurchasedProduct, type ReviewEntitlement, type SellerStoryGroup, type StoryId,
  type CheckoutTest, type CheckoutTestId, type ClaimId, type CollectionId, type CollectionItem, type ConversationId, type FinalHandoff, type FulfilmentMode, type MessageContext,
  type MessageRecord, type ModerationId, type Moment, type NotificationRecord, type OrderId, type OrderLine, type OrderState, type OrderTotals, type ProductId,
  type Santim, type SellerId, type ShoppablePostId, type Timestamp,
} from '../demo-data'
import { originLabel } from '../countries/origin'
import { sellerPublicFacts } from '../seller-profile'
import { LIVE_POSTS as SHOPPABLE_POSTS, LIVE_PRODUCTS as PRODUCTS, LIVE_SELLERS as SELLERS, isLocalProduct, isUnpublishedSeeded, liveOrigin, livePhoto, livePhotos, liveProductDetails, liveSceneMedia, liveScenePhoto, liveScenePins, liveSellerLogo, liveVariantRow } from '../demo-data/live'

import { CHECKOUT_PREVIEW_NOTICE, PrototypeModeProvider, SimulationGate, usePrototypeMode } from '../prototype-mode'
import { formatLeft } from '../story-duration'

type TabKey = 'home' | 'shop' | 'saved' | 'orders' | 'you'
/** Buyer Home's discovery channels (rule 2.3, specification §7). For You is the FYP; the others aren't synonyms for it. */
type Channel = 'foryou' | 'following' | 'nearby' | 'discounts' | 'locally-made'
type SearchTab = 'top' | 'products' | 'posts' | 'sellers' | 'creators'
type Screen =
  | 'start' | 'feed' | 'post' | 'product' | 'seller' | 'seller-shop'
  | 'search' | 'saved' | 'collection' | 'seller-cart' | 'multi-cart'
  | 'checkout-coordinator' | 'seller-checkout' | 'payment-transition'
  | 'payment-processing' | 'payment-success' | 'payment-failed' | 'payment-checking'
  | 'orders' | 'order-detail' | 'delegated-recipient' | 'qr-scanner' | 'qr-camera'
  | 'qr-verifying' | 'qr-failed' | 'delivery-confirmed' | 'otp' | 'completed' | 'review'
  | 'claim-start' | 'claim-form' | 'claim-status' | 'chats' | 'conversation'
  | 'chatbot' | 'notifications' | 'you' | 'sign-in-phone' | 'sign-in-code' | 'cart-check' | 'authored' | 'settings'
  /** WEB-PARITY-01: the public browser Buyer's "This page is not available" (a public address that names nothing public). */
  | 'unavailable'
  /** CRE-IDENTITY-01: the signed-in Account's Creator application (from You). */
  | 'creator-application'
  /** CRE-DISCOVERY-01: a public Creator profile and a public Promotion detail (Buyer screens, so the public browser shows them too). */
  | 'creator' | 'promotion'
  | AccountScreen
/** The You tab's account screens (refinement PR-006), each reached from its account menu. */
type AccountScreen = 'following-list' | 'purchased-products' | 'edit-profile' | 'appearance' | 'notification-settings' | 'privacy-security' | 'help-support' | 'delete-account'
/** FR-022: the settings hierarchy is You -> General Settings ('settings') -> a setting -> its nested screens. */
type SettingsScreen = Exclude<AccountScreen, 'following-list'>
/** A guest browses public content; signing in shows Maya's signed-in state (rules 3.1–3.12, specification §12). */
type Auth = 'guest' | 'signed-in'
/** A Save target: a Product Post or a whole Scene Post (rule 2.5), never one standing in for the other. */
type SaveKey = `product:${ProductId}` | `post:${ShoppablePostId}` | `promotion:${string}`
/**
 * Where the Buyer was heading when sign-in was required: it resumes after sign-in (rule 3.10, specification §7, §12),
 * including the Home channel and the intended Save or Not Interested.
 */
type Intent = { screen: Screen; tab?: TabKey; channel?: Channel; then?: 'checkout' | 'report' | 'save' | 'hide'; save?: SaveKey; hide?: ShoppablePostId }
/**
 * A sheet over Home, a Scene or a Product: the selected Scene's Reviews (PR-005: opened on `product`'s tab when Explore
 * the Scene has it selected) or More; the selected Product's Reviews or More; or Share, about the selected Scene or a
 * Product when one is given. A Scene's Products are explored in Explore the Scene.
 */
type DiscoverySheet =
  | { kind: 'reviews'; product?: ProductId } | { kind: 'more'; channel?: Channel }
  | { kind: 'product-reviews'; compose?: ReviewEntitlement } | { kind: 'product-more' } | { kind: 'share'; product?: ProductId; seller?: SellerId; creator?: string; promotion?: string }
/**
 * A Review written or edited in this session (PR-005), for the entitlement it uses: transient, on top of DEMO_DATA's
 * Reviews, which never change. Editing replaces it; an entitlement never holds two.
 */
type SessionReview = { entitlement: ReviewEntitlement; rating: number; text: string; written: Moment }
/** A Reviews tab (PR-005): a Product's Product Reviews, or a Seller's Seller Reviews. */
type ReviewTab = { kind: 'product'; product: ProductId } | { kind: 'seller'; seller: SellerId }
/** A line of the temporary prototype Cart: transient session state, never a canonical record (rule 3.12). */
type CartLine = OrderLine & {
  /** The unit price (santim) the Buyer last saw for this line. A different price now is a material change that needs renewed review. */
  seen?: number
  /** What the Buyer saw when adding the line, so it can still be shown and removed after its Product is unpublished, restricted or removed (BUYER-FIX-01). */
  seller?: SellerId; name?: string
}
/**
 * The conversation Chat opens, by Seller (one per Buyer and Seller, rule 12.1); the context its composer starts on: the
 * entry point's own record, otherwise General / Seller; and where Back returns. The context is the composer's, never the
 * conversation's.
 */
type ChatEntry = { seller: SellerId; context: MessageContext; from: Screen }
/**
 * BUYER-010: one step of the Buyer's navigation history: the screen the Buyer left and the records it showed. Back pops it, so it returns to the actual
 * origin (Saved > Cart > Back is Saved, whatever else was opened in between). No router and no browser history: it is in-app state only.
 */
type NavSnap = { screen: Screen; postId: ShoppablePostId; productId: ProductId; sellerId: SellerId; sellerTab: SellerTab; collectionId: string; chat: ChatEntry; orderId: OrderId; orderStage: OrderState; sceneProduct: ProductId | null; creatorSlug: string; promotionSlug: string }
/** A payment attempt made in this session, by its PAY- or TESTPAY- reference. Processing until the outcome shows. */
type Attempt = { ref: string; status: 'Processing' | 'Paid' | 'Failed' }
/**
 * A Seller Order this session's Checkout created (WO-006): one of DEMO_DATA's two Flow D Orders in Flows C and D, or a
 * Checkout test run's TEST- Order. It is created with its first payment attempt, once its Seller cart passes
 * revalidation, and keeps the lines, fulfilment and totals it was created with. A retry is another attempt on the same
 * Seller Order (rule 5.9). It is transient session state: DEMO_DATA never changes, and a reset removes it (rule 3.12).
 */
type CheckoutOrder = { ref: string; test: boolean; seller: SellerId; lines: readonly CartLine[]; mode: FulfilmentMode; totals: OrderTotals; attempts: readonly Attempt[] }
/** A Seller Order's own state in a coordinated checkout (WO-006 requirement 20). */
type OrderStatus = 'PAID' | 'PAYMENT FAILED' | 'NOT YET PAID'
/** A Seller Order a coordinated checkout covers: numbered in payment order, with its Order once created. */
type ProgressEntry = { number: number; seller: SellerId; order?: CheckoutOrder }
/** What Reset test restores: the Buyer's carts and checkout as they were before the first test run loaded. */
type BeforeTest = { cart: CartLine[]; screen: Screen; cartSeller: SellerId; checkoutSeller: SellerId; modes: Partial<Record<SellerId, FulfilmentMode>>; paying: string | null }
/** A Checkout test run (WO-006 requirements 12–24) and whether its availability race has happened. */
type TestRun = { test: CheckoutTest; raced: boolean; before: BeforeTest }

// The start screen's photograph illustrates no demo record, so it stays. Products and posts show neutral placeholders:
// DEMO_DATA defines no imagery, and the inherited photographs showed other items.
const PHOTOS = {
  group: 'https://images.unsplash.com/photo-1691826280718-b365d22809e3?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=85&w=900',
}

// DEMO-003: the signed-in Buyer is the account the app was mounted with (BuyerApp's `BUYER`, and `useBuyer()` in the screens), never a constant.

// Claim issues: the categories the approved documents use (DEMO_DATA › Claims). Report reasons: the prototype report
// categories (specification §7).
const CLAIM_ISSUES = ['Item damaged', 'Item not as described']
const REPORT_CATEGORIES = [
  'Misleading or inaccurate product information',
  'Prohibited or unsafe product',
  'Spam or scam',
  'Inappropriate or abusive content',
  'Intellectual-property concern',
  'Other',
]

/** The bottom navigation's destinations: the screens that ARE a tab. Arriving on one ends any history (it is the base of the stack). */
const ROOT_SCREENS: readonly Screen[] = ['feed', 'search', 'saved', 'orders', 'you']
/** Screens that are not part of the Buyer's history: the start and sign-in steps. Leaving them pushes nothing. */
const UNTRACKED: readonly Screen[] = ['start', 'sign-in-phone', 'sign-in-code', 'cart-check', 'checkout-coordinator', 'seller-checkout', 'payment-transition', 'payment-processing', 'payment-success', 'payment-failed', 'payment-checking']
/** The tab a root screen belongs to: the bottom navigation highlights this, never a remembered value. */
const TAB_OF: Partial<Record<Screen, TabKey>> = { feed: 'home', search: 'shop', saved: 'saved', orders: 'orders', you: 'you' }

const TABS = [
  { key: 'home' as TabKey, label: 'Home', icon: <IconHome size={22} /> },
  { key: 'shop' as TabKey, label: 'Shop', icon: <IconShop size={22} /> },
  { key: 'saved' as TabKey, label: 'Saved', icon: <IconHeart size={22} /> },
  { key: 'orders' as TabKey, label: 'Orders', icon: <IconOrders size={22} /> },
  { key: 'you' as TabKey, label: 'You', icon: <IconUser size={22} /> },
]

const CHANNELS: { key: Channel; label: string }[] = [
  { key: 'foryou', label: 'For You' },
  { key: 'following', label: 'Following' },
  { key: 'nearby', label: 'Nearby' },
  { key: 'discounts', label: 'Discounts' },
  { key: 'locally-made', label: 'Locally Made' },
]

// Controls on a post's photo: the keyboard focus outline uses the light inverse colour so it shows on the image (§57).
const ON_PHOTO = { outlineColor: 'var(--color-text-inverse)' }

// Where whatever lies outside a control is clipped (the sideways-scrolling channel bar, a post filling its unit), the
// keyboard focus outline is drawn inside the control instead of 2 px outside it, so it isn't cut off. 2 px in from the
// edge it stays clear of the selected channel's underline.
const INSET_FOCUS = { outlineOffset: '-5px' }

// The surcharge row's label names its basis: 0.5% of the Products subtotal, never of a delivery charge (rules 5.6–5.8).
// Non-breaking spaces keep "0.5% of products" together when a narrow phone wraps the label.
const SURCHARGE_LABEL = 'Adulis surcharge — 0.5% of products'

// The screens that hold the signed-in Buyer's own data or actions (rules 3.2–3.4, 3.7). A guest sees the sign-in
// requirement on them instead; the cart screens stay public (rule 3.6).
const ORDER_SCREENS: readonly Screen[] = ['orders', 'order-detail', 'delegated-recipient', 'qr-scanner', 'qr-camera', 'qr-verifying', 'qr-failed', 'delivery-confirmed', 'otp', 'completed', 'review', 'claim-start', 'claim-form', 'claim-status']
const CHECKOUT_SCREENS: readonly Screen[] = ['cart-check', 'checkout-coordinator', 'seller-checkout', 'payment-transition', 'payment-processing', 'payment-success', 'payment-failed', 'payment-checking']
// A guided-flow step that opens on a cart or checkout screen starts with DEMO_DATA's Flow D carts.
const CART_SCREENS: readonly Screen[] = ['seller-cart', 'multi-cart', ...CHECKOUT_SCREENS]
// FE-001: paid-commerce screens belong to the internal simulation. In the current MVP they show a gate; the cart screens and
// the checkout review ('seller-checkout') stay available as a preview.
const SIMULATION_SCREENS: readonly Screen[] = [...ORDER_SCREENS, 'payment-transition', 'payment-processing', 'payment-success', 'payment-failed', 'payment-checking', 'purchased-products']
const SIMULATION_TITLE = (screen: Screen) => screen === 'orders' ? 'Orders' : screen === 'purchased-products' ? 'Purchased Products' : screen.startsWith('payment') ? 'Payment' : screen.startsWith('claim') ? 'Claims' : screen === 'review' ? 'Order reviews' : 'Order handoff'

// The You tab and its account screens hold the signed-in Buyer's profile, purchases and Account settings (rule 3.7).
const ACCOUNT_SCREENS: readonly Screen[] = ['you', 'creator-application', 'settings', 'following-list', 'purchased-products', 'edit-profile', 'appearance', 'notification-settings', 'privacy-security', 'help-support', 'delete-account']

/** The sign-in requirement a guest sees on an account-bound screen, with the approved Orders and You messages (rules 3.3–3.4). */
function signInGate(screen: Screen): { title: string; message: string; then?: 'checkout' } | null {
  if (screen === 'purchased-products') return { title: 'Purchased Products', message: 'Sign in to see the Products you bought.' }
  if (ACCOUNT_SCREENS.includes(screen)) return { title: 'You', message: 'Sign in to see your profile.' }
  if (ORDER_SCREENS.includes(screen)) return { title: 'Orders', message: 'Sign in to start ordering and track your orders.' }
  if (screen === 'saved' || screen === 'collection') return { title: 'Saved', message: 'Sign in to save.' }
  if (screen === 'chats' || screen === 'conversation' || screen === 'chatbot') return { title: 'Messages', message: 'Sign in to chat with sellers.' }
  if (screen === 'notifications') return { title: 'Notifications', message: 'Sign in to see notifications.' }
  if (CHECKOUT_SCREENS.includes(screen)) return { title: 'Checkout', message: 'Sign in to check out.', then: 'checkout' }
  return null
}

/** A Cart line's Seller: the live record while the Product exists, else what was seen when it was added; undefined when neither names a real Seller. */
function lineSeller(line: CartLine): SellerId | undefined {
  const seller = (line.product in PRODUCTS ? PRODUCTS[line.product].seller : undefined) ?? line.seller
  return seller && seller in SELLERS ? seller : undefined
}
const lineName = (line: CartLine) => (line.product in PRODUCTS ? PRODUCTS[line.product].name : undefined) ?? line.name ?? 'Unavailable item'
/** Lines no Seller can be found for (an invalid persisted reference): kept, never dropped silently, and removable. */
const orphanLines = (cart: readonly CartLine[]) => cart.filter(line => !lineSeller(line))
/** A Cart read back from the session store: shapes are repaired (never trusted), references to Products that no longer exist are kept. */
function normalizeCart(raw: unknown): CartLine[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((item): CartLine[] => {
    if (!item || typeof item !== 'object' || typeof (item as CartLine).product !== 'string') return []
    const line = item as Partial<CartLine>
    const quantity = Number.isInteger(line.quantity) && (line.quantity as number) >= 1 ? (line.quantity as number) : 1
    return [{ product: line.product as ProductId, options: Array.isArray(line.options) ? line.options.filter((o): o is string => typeof o === 'string') : [], quantity,
      seen: typeof line.seen === 'number' && Number.isFinite(line.seen) ? line.seen : undefined, seller: typeof line.seller === 'string' ? (line.seller as SellerId) : undefined, name: typeof line.name === 'string' ? line.name : undefined }]
  })
}

/**
 * DEMO-003: a Buyer's Cart as the dataset seeds it (operations.cart_lines, review-only). Each line is the exact Product and Variant with the unit price the Buyer
 * saw; nothing is repaired here, so the Cart review flags a Variant or Product that is no longer available or a price that has changed. The legacy dataset seeds none.
 */
function seedCartFor(buyer: string): CartLine[] {
  if (isLegacy) return []
  return (INDEX.cartByBuyer.get(buyer) ?? []).map(l => {
    const label = l.variant_id ? INDEX.variant.get(l.variant_id)?.variant_label : undefined
    return { product: l.product_id as ProductId, options: label ? [label] : [], quantity: l.quantity, seen: Math.round(l.seen_unit_etb * 100), seller: l.seller_id as SellerId, name: INDEX.product.get(l.product_id)?.name }
  })
}

/** The temporary Cart's Seller carts, in the order each Seller's first item was added: carts stay separated by Seller (rules 4.1–4.3). */
function sellerCarts(cart: readonly CartLine[]): { seller: SellerId; lines: CartLine[] }[] {
  const groups: { seller: SellerId; lines: CartLine[] }[] = []
  for (const line of cart) {
    const seller = lineSeller(line)
    if (!seller) continue // an unresolvable line is shown apart (orphanLines) so the Buyer can still remove it
    const group = groups.find(item => item.seller === seller)
    if (group) group.lines.push(line)
    else groups.push({ seller, lines: [line] })
  }
  return groups
}

const sameLine = (a: CartLine, b: CartLine) => a.product === b.product && a.options.join('\u0000') === b.options.join('\u0000')

/**
 * FIX-006: what changed under a Cart line since the Buyer built it, from the effective records. Each is a material change: checkout review
 * stays closed until the Buyer has reviewed it (accepted the new price, reduced the quantity or removed the line). Nothing is held or ordered.
 */
type CartProblem = { kind: 'gone' | 'out' | 'unlisted' | 'short' | 'price'; max?: number; was?: number; now?: number }
function cartProblem(line: CartLine, purchasable: (id: ProductId) => boolean, visible: (id: ProductId) => boolean): CartProblem | null {
  // Unpublished, restricted, removed or unknown Product: no record to read, so nothing below may dereference it.
  if (!(line.product in PRODUCTS) || !visible(line.product)) return { kind: 'gone' }
  const own = liveProductDetails(line.product)
  const row = liveVariantRow(line.product, line.options)
  if (own?.rows && !row) return { kind: 'unlisted' }
  const stock = row ? row.stock : PRODUCTS[line.product].stock
  if (!purchasable(line.product) || stock <= 0) return { kind: 'out' }
  if (line.quantity > stock) return { kind: 'short', max: stock }
  const now = unitPriceFor(line)
  if (line.seen !== undefined && line.seen !== now) return { kind: 'price', was: line.seen, now }
  return null
}

/** The cart without the given lines' quantities: a paid Seller Order's items leave the Cart (checked out). */
function withoutLines(cart: readonly CartLine[], lines: readonly CartLine[]): CartLine[] {
  return cart
    .map(item => ({ ...item, quantity: item.quantity - lines.filter(line => sameLine(line, item)).reduce((sum, line) => sum + line.quantity, 0) }))
    .filter(item => item.quantity > 0)
}

/**
 * The DEMO_DATA Order a Seller cart is, line for line, while that Order isn't paid yet at `at`: Flows C and D pay
 * DEMO_DATA's Flow D carts (DD › Seller Orders). Any other cart outside a Checkout test run creates no Seller Order.
 */
function canonicalOrderFor(seller: SellerId, lines: readonly CartLine[], at: Moment): OrderId | undefined {
  return DEMO_CARTS.find(id => {
    const order = ORDERS[id]
    return order.seller === seller && orderStateAt(id, at) === null && lines.length === order.lines.length && order.lines.every(line => lines.some(other => sameLine(line, other) && other.quantity === line.quantity))
  })
}

/** A Seller Order's state from its latest payment attempt (WO-006 requirement 20). */
function orderStatus(order?: CheckoutOrder): OrderStatus {
  const last = order?.attempts[order.attempts.length - 1]
  return last?.status === 'Paid' ? 'PAID' : last?.status === 'Failed' ? 'PAYMENT FAILED' : 'NOT YET PAID'
}

/**
 * The outcome of the Order's attempt `index` (from 0): DEMO_DATA's for an ADU- Order (Flow D's second Order fails its
 * first attempt, rule 5.9), the test run's for a TEST- Order. Outcomes are deterministic, so the prototype never invents or rewrites a payment.
 */
function scheduledOutcome(order: CheckoutOrder, test: CheckoutTest | undefined, index: number): 'Paid' | 'Failed' {
  if (!order.test) return paymentAttempts(order.ref as OrderId)[index]?.status ?? 'Paid'
  return test?.orders.find(item => item.ref === order.ref)?.attempts[index] === 'FAILED' ? 'Failed' : 'Paid'
}

/** The reference of the Order's attempt `index` (from 0): PAY-<order number>-<attempt> or TESTPAY-<scenario>-<order>-<attempt>. */
function attemptRef(order: CheckoutOrder, index: number): string {
  return order.test ? testPaymentRef(order.ref, index + 1) : paymentAttempts(order.ref as OrderId)[index].ref
}

/** DEMO_DATA's Order as this session's Checkout created it, with the given attempt outcomes so far. */
function demoOrder(id: OrderId, attempts: readonly Attempt['status'][]): CheckoutOrder {
  const order = ORDERS[id]
  return { ref: id, test: false, seller: order.seller, lines: order.lines, mode: order.fulfilment, totals: orderTotals(id), attempts: attempts.map((status, i) => ({ ref: paymentAttempts(id)[i].ref, status })) }
}

/**
 * Where a guided-flow step that opens on a cart, checkout or payment screen starts: DEMO_DATA's Flow D carts, and on a
 * payment screen that payment's Seller Order (Flow D's first, or the second one's failed attempt).
 */
function initialCheckout(screen: Screen): { cart: CartLine[]; orders: CheckoutOrder[]; paying: string | null } {
  const cart = CART_SCREENS.includes(screen) ? DEMO_CARTS.flatMap(id => ORDERS[id].lines) : []
  const [first, second] = DEMO_CARTS
  const start = (order: CheckoutOrder) => ({ cart: orderStatus(order) === 'PAID' ? withoutLines(cart, order.lines) : cart, orders: [order], paying: order.ref })
  if (screen === 'payment-success') return start(demoOrder(first, ['Paid']))
  if (screen === 'payment-processing' || screen === 'payment-checking') return start(demoOrder(first, ['Processing']))
  if (screen === 'payment-failed') return start(demoOrder(second, ['Failed']))
  return { cart, orders: [], paying: null }
}

/** The Order's DEMO_DATA Claim that hasn't been submitted at `at`: the Claim a claim step submits. Other claims are transient. */
function upcomingClaim(orderId: OrderId, at: Moment): ClaimId | undefined {
  return claimsForOrder(orderId).find(id => !happenedBefore(claimSubmitted(id), at))
}

/**
 * A Product or Scene picture, or a neutral stand-in showing the record's initials when there is none or it fails to load (ASSET-IMPORT-02: supplied
 * photographs are absent on a clean checkout). `imgClassName` replaces the image's classes (e.g. natural proportions); `onFail` tells the caller.
 */
export function Placeholder({ label, initialsOf, className, dark, photo, pending, imgClassName, onFail }: { label: string; initialsOf?: string; className: string; dark?: boolean; photo?: string; pending?: boolean; imgClassName?: string; onFail?: () => void }) {
  const [shown, failed] = usePhoto(photo)
  if (shown) return <img src={shown} alt={label} loading="lazy" decoding="async" {...photoSize(shown)} onError={() => { failed(); onFail?.() }} className={imgClassName ?? `object-cover ${className}`} />
  // BUYER-009: a feed placeholder takes the shape its photo will have (the caller sets an aspect ratio) and says so visibly.
  return (
    <div role="img" aria-label={label} className={`flex items-center justify-center font-display font-bold ${pending ? 'flex-col gap-1' : ''} ${dark ? 'text-white/20' : 'bg-surface-raised text-text-muted'} ${className}`}>
      {initials(initialsOf ?? label)}
      {pending && <span className={`font-sans text-[10px] font-semibold uppercase tracking-wider ${dark ? 'text-white/75' : 'text-text-muted'}`}>Photo pending</span>}
    </div>
  )
}

/** The Product's availability as Buyers see it: an out-of-stock Product is "Currently unavailable". */
function availabilityText(id: ProductId) {
  if (!(id in PRODUCTS) || isUnpublishedSeeded(id)) return 'No longer available'
  const availability = PRODUCTS[id].availability
  return availability === 'Out of Stock' ? 'Currently unavailable' : availability
}

/** A Collection item's Save key: a Product Post or a whole Scene Post. */
function saveKeyOf(item: CollectionItem): SaveKey {
  return 'product' in item ? `product:${item.product}` : `post:${item.post}`
}

/** The seeded Collections of the Buyer (DEMO_DATA) as plain data: the starting point of the ordinary MVP session and of the simulation. */
function seedCollections(BUYER: BuyerId): BuyerCollection[] {
  // SAVED-FIX-01: the source saved times travel with the memberships (legacy fixtures have none: insertion order, never an invented date).
  const timed = (items: readonly CollectionItem[]) => Object.fromEntries(items.flatMap(i => (i.at ? [[saveKeyOf(i), i.at]] : [])))
  const list = ensureDefault(COLLECTION_IDS.filter(id => COLLECTIONS[id].owner === BUYER).map(id => ({ id, name: COLLECTIONS[id].name, isDefault: !!COLLECTIONS[id].isDefault, items: COLLECTIONS[id].items.map(saveKeyOf), savedAt: timed(COLLECTIONS[id].items) })))
  // CRE-DISCOVERY-01: the Creator fixtures' Promotion saves of this Buyer, in their own seeded Collection (the default one when it is not seeded).
  for (const save of CREATOR_DATA?.saves ?? []) {
    if (save.buyer_id !== BUYER) continue
    const target = list.find(c => c.id === save.collection_id) ?? list.find(c => c.isDefault)!
    const key = promotionSaveKey(save.promotion_id)
    if (!target.items.includes(key)) { target.items.push(key); target.savedAt = { ...target.savedAt, [key]: save.at } }
  }
  return list
}

function itemOf(key: SaveKey): CollectionItem {
  return key.startsWith('product:') ? { product: key.slice('product:'.length) as ProductId } : { post: key.slice('post:'.length) as ShoppablePostId }
}

/**
 * The Buyer app signed in as one of the eleven demo Buyer accounts (DEMO-003). Changing account remounts the app on that Buyer, so no screen, sheet or
 * draft of one account can show on another; everything a Buyer keeps lives in the Seller-workspace store under dataset + mode + Buyer, so going back to
 * an account finds it exactly as it was left. Guest is a state of the same mount (it has no Buyer data).
 */
export default function MobileBuyer({ demoTarget, onNavigate }: { demoTarget?: string; onNavigate?: (section: string) => void }) {
  // CRE-UX-02: "Switch to Buyer mode" from the Creator section opens this Account signed in, on its You tab.
  const [account, setAccount] = useState<{ buyer: BuyerId; resume?: Screen }>(() => { const asked = peekBuyerAccount(); return asked ? { buyer: asked as BuyerId, resume: 'you' } : { buyer: SURFACE_DEFAULTS.buyer } })
  useEffect(clearBuyerAccountRequest, [])
  // CRE-MOBILE-01: the same signed-in Account in Creator mode, in the same phone; switching back returns to the Buyer's You tab.
  const [creatorMode, setCreatorMode] = useState(false)
  // CRE-DISCOVERY-01: the For You Creator placement experiment (prototype control, off by default, CPD-074); kept across account switches.
  const [fypExperiment, setFypExperiment] = useState(DEFAULT_PLACEMENT.enabled)
  if (creatorMode) return <CreatorPhone account={buyerAccount(account.buyer)} label={`05 — MOBILE APP · CREATOR MODE · ${shortName(BUYERS[account.buyer].name).toUpperCase()}`} switches={[{ key: 'buyer', label: 'Buyer mode', go: () => { setAccount(a => ({ ...a, resume: 'you' })); setCreatorMode(false) } }, ...sellerSwitch(buyerAccount(account.buyer), onNavigate)]} />
  return (
    <BuyerCtx.Provider value={account.buyer}>
      <BuyerApp key={account.buyer} demoTarget={demoTarget} buyerId={account.buyer} resume={account.resume} onSwitchAccount={(buyer, resume) => setAccount({ buyer, resume })} onCreatorMode={() => setCreatorMode(true)} fyp={{ on: fypExperiment, set: setFypExperiment }} />
    </BuyerCtx.Provider>
  )
}

/**
 * WEB-PARITY-01: the public browser presentation of THIS Buyer app (section `12-web-app`, entered from the Storefront's Adulis logo). One implementation,
 * two contexts: the ordinary Mobile Buyer (phone frame, prototype controls) and the Public Browser Visitor rendered here. The visitor is always a Guest
 * (Guest discovery, never a demo Buyer's state), sees the same screens in a centred column with no device frame, status bar or prototype control, always
 * in the current MVP, and every account action opens a contextual "Install Adulis" prompt that changes nothing. Its route is the address (`?surface=web`,
 * src/public-web.ts): the app opens on the link's screen and reports each move through `onNavigate`; App.tsx remounts it on browser Back/Forward.
 */
export function PublicBuyer({ link, onNavigate }: { link?: PublicLink; onNavigate: (link: PublicLink, replace?: boolean) => void }) {
  return (
    <PrototypeModeProvider value={PUBLIC_MODE}>
      <BuyerCtx.Provider value={SURFACE_DEFAULTS.buyer}>
        <BuyerApp buyerId={SURFACE_DEFAULTS.buyer} onSwitchAccount={() => {}} pub={{ link, navigate: onNavigate }} />
      </BuyerCtx.Provider>
    </PrototypeModeProvider>
  )
}
const PUBLIC_MODE = { simulation: false, setSimulation: () => {} }
/** True inside the public browser Buyer: screens word sign-in as Install Adulis and hide prototype-only affordances. */
const PublicView = createContext(false)
type PublicContext = { link?: PublicLink; navigate: (link: PublicLink, replace?: boolean) => void }

/** Where a public address opens the Buyer app, after the visibility checks; 'unavailable' for anything not public (never a hint of what it named). */
function publicStart(link: PublicLink | undefined, at: Moment, creators: CreatorStore | null): { screen: Screen; post?: ShoppablePostId; product?: ProductId; seller?: SellerId; pick?: ProductId; q?: string; collection?: string; creator?: string; promotion?: string } {
  const route = resolveWebRoute(link)
  const none = { screen: 'unavailable' as Screen }
  const publicSeller = (id?: string) => !!id && buyerVisibleSellers().includes(id as SellerId)
  switch (route.kind) {
    case 'home': return { screen: 'feed' }
    case 'search': return { screen: 'search', q: route.q }
    case 'collection': return resolveView(route.collection, at) ? { screen: 'search', collection: route.collection } : none
    case 'seller': return publicSeller(route.seller) ? { screen: 'seller', seller: route.seller as SellerId } : none
    // CRE-DISCOVERY-01: only an APPROVED Creator and a Promotion whose canonical status is public; anything else (pending, suspended, expired, Private,
    // restricted, unknown, malformed) is the same generic unavailable page, never a hint of what the link named (ADU-CRE-01 p.7, p.9).
    // STAB-002: an old (retired) handle's link opens the same Creator under its current slug.
    case 'creator': { const c = creators && creatorBySlug(creators.state, route.slug); return c ? { screen: 'creator', creator: c.public_slug } : none }
    case 'promotion': return creators && promotionBySlug(creators.state, creators.world, route.slug) ? { screen: 'promotion', promotion: route.slug } : none
    case 'product': {
      const id = route.product as ProductId
      if (!Object.hasOwn(PRODUCTS, id) || !isBuyerVisibleAt(id, at) || (route.seller && route.seller !== PRODUCTS[id].seller)) return none
      return { screen: 'product', product: id, seller: PRODUCTS[id].seller }
    }
    case 'scene': {
      const id = route.scene as ShoppablePostId
      if (!Object.hasOwn(SHOPPABLE_POSTS, id)) return none
      const post = SHOPPABLE_POSTS[id]
      if (!isBuyerVisiblePostAt(id, at) || !publicSeller(post.seller) || (route.seller && route.seller !== post.seller) || (route.product && !post.tags.includes(route.product as ProductId))) return none
      return { screen: 'post', post: id, seller: post.seller, pick: route.product as ProductId | undefined }
    }
    default: return none
  }
}

function BuyerApp({ demoTarget, buyerId, resume, onSwitchAccount, onCreatorMode, pub, fyp }: { demoTarget?: string; buyerId: BuyerId; resume?: Screen; onSwitchAccount: (buyer: BuyerId, resume: Screen) => void; onCreatorMode?: () => void; pub?: PublicContext; fyp?: { on: boolean; set: (on: boolean) => void } }) {
  const BUYER = buyerId
  const storyAt = useStory().moment
  // CRE-DISCOVERY-01: the Creator store (null on the legacy dataset): public Creator / Promotion reads go through src/creator/discovery.ts only.
  const creators = useCreators()
  const [start] = useState(() => (pub ? publicStart(pub.link, storyAt, creators) : null))
  const initialScreen = start ? start.screen : (demoTarget &&['start', 'feed', 'post', 'product', 'seller', 'seller-shop', 'search', 'saved', 'collection', 'seller-cart', 'multi-cart', 'checkout-coordinator', 'seller-checkout', 'payment-transition', 'payment-processing', 'payment-success', 'payment-failed', 'payment-checking', 'orders', 'order-detail', 'delegated-recipient', 'qr-scanner', 'qr-camera', 'qr-verifying', 'delivery-confirmed', 'otp', 'completed', 'review', 'claim-start', 'claim-form', 'claim-status', 'chats', 'conversation', 'chatbot', 'notifications'].includes(demoTarget) ? demoTarget : resume ?? 'start') as Screen
  const initialTab: TabKey = initialScreen === 'orders' ? 'orders' : initialScreen === 'saved' ? 'saved' : initialScreen === 'search' ? 'shop' : initialScreen === 'you' ? 'you' : 'home'
  const [screen, setScreenState] = useState<Screen>(initialScreen)
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab)
  // Home discovery state: transient session state, as is the rest of this app's; a reset remounts it at the baseline.
  const [channel, setChannel] = useState<Channel>('foryou')
  // DEMO-003: what the Buyer keeps is namespaced by dataset, mode and Buyer. Everything that is not simulation-isolated (follows, chosen area, likes, hidden
  // Scenes, notification choices, profile edits, recent searches, seen Stories) lives in the store under the MVP key of THIS Buyer; the Cart and Collections
  // use that key in the ordinary scope and a private copy in the simulation / guided-flow scope (BUYER-FIX-01), so neither reads nor overwrites the other.
  // A field that was never changed is read from the dataset's seed, so seeds are applied on first use and never overwrite a later change.
  const { state: workspace, dispatch: workspaceDispatch } = useWorkspace()
  const { simulation } = usePrototypeMode()
  const scope: 'mvp' | 'isolated' = simulation || demoTarget ? 'isolated' : 'mvp'
  // The public entry screen starts anonymous; every guided-flow step shows the signed-in Buyer (DEMO_DATA › Buyer).
  // WEB-PARITY-01: the public browser visitor is always a Guest (no sign-in exists there).
  const [auth, setAuth] = useState<Auth>(pub || initialScreen === 'start' ? 'guest' : 'signed-in')
  const signedIn = auth === 'signed-in'
  // Where this Buyer is: delivery, Nearby and the chatbot's answers read it. A guest has none, so nothing is promised on their behalf.
  setActiveGeo(signedIn ? buyerGeo(BUYER) : null)
  useEffect(() => () => setActiveGeo(null), [])
  const [initial] = useState(() => initialCheckout(initialScreen))
  const skey = buyerKey('mvp', BUYER)
  const stored = sessionOf(workspace, skey)
  const patchStored = (update: (current: BuyerSession) => Partial<BuyerSession>) => workspaceDispatch({ type: 'buyer', key: skey, update })
  const [isolated, setIsolated] = useState<BuyerSession>({})
  const patchCommerce = scope === 'mvp' ? patchStored : (update: (current: BuyerSession) => Partial<BuyerSession>) => setIsolated(current => ({ ...current, ...update(current) }))
  const commerce = scope === 'mvp' ? stored : isolated
  // A guest's own transient state: a temporary Cart (adopted by the account that signs in), a Nearby area and the Stories seen.
  const [guest, setGuest] = useState<{ cart: CartLine[]; area: string | null; seen: readonly StoryId[] }>({ cart: [], area: null, seen: [] })
  // The Nearby area the Buyer chose. Without one, the Buyer starts from their saved discovery area; a guest has none (rule 2.14).
  const chosenArea: string | null = signedIn ? stored.area ?? null : guest.area
  const setChosenArea = (next: string | null) => (signedIn ? patchStored(() => ({ area: next ?? undefined })) : setGuest(g => ({ ...g, area: next })))
  const collections = useMemo<BuyerCollection[]>(() => normalizeCollections(commerce.collections ?? null) ?? applyLegacySaves(seedCollections(BUYER), commerce.saved ?? null), [commerce.collections, commerce.saved, BUYER])
  const setCollections = (next: BuyerCollection[]) => patchCommerce(() => ({ collections: next.map(c => ({ ...c, items: [...c.items] })) }))
  // Which sheet is open on top of the Buyer app: choose Collections for an item, name a new one, or manage one.
  const [collectionSheet, setCollectionSheet] = useState<{ kind: 'save'; key: SaveKey } | { kind: 'create'; then?: SaveKey } | { kind: 'menu' | 'rename' | 'delete'; id: string } | null>(null)
  // Posts hidden from For You with Not Interested, for this session only (rule 3.9, specification §7). They're Maya's
  // personalization, so a guest's For You never applies them.
  const listOf = <T extends string>(key: 'liked' | 'hidden' | 'hiddenScenes' | 'seenStories'): [readonly T[], (update: (list: readonly T[]) => readonly T[]) => void] =>
    [(stored[key] ?? []) as T[], update => patchStored(current => ({ [key]: [...update((current[key] ?? []) as T[])] } as Partial<BuyerSession>))]
  const [hidden, setHidden] = listOf<ShoppablePostId>('hidden')
  const [discoverySheet, setDiscoverySheet] = useState<DiscoverySheet | null>(null)
  const [toast, setToastRaw] = useState<string | null>(null)
  const [toastAction, setToastAction] = useState<{ label: string; run: () => void } | null>(null)
  const setToast = (message: string | null) => { setToastAction(null); setToastRaw(message) }
  // Where an opened post or Product returns to, and each channel's scroll position, so discovery picks up where it was.
  const [postFrom, setPostFrom] = useState<Screen>('feed')
  // A public address that opens a Product directly has no Scene behind it: Back goes Home.
  const [productFrom, setProductFrom] = useState<Screen>(pub ? 'feed' : 'post')
  const feedScroll = useRef<Partial<Record<Channel, number>>>({})
  const [searchTab, setSearchTab] = useState<SearchTab>('top')
  const [query, setQuery] = useState(start?.q ?? '')
  // DISCOVERY-001: the editorial collection or category page open under Search (kept while a Product or Scene opened from it is open, so Back returns to it).
  const [editorialView, setEditorialView] = useState<string | null>(start?.collection ?? null)
  // WEB-PARITY-01: the public Install prompt (its sentence) and the public link Share sheet; neither exists in the ordinary Buyer.
  const [install, setInstall] = useState<string | null>(null)
  const [addedToCart, setAddedToCart] = useState<{ product: ProductId; options: readonly string[]; quantity: number } | null>(null)
  const [reportOpen, setReportOpen] = useState(false)
  // What Report reports: the selected Scene, or the selected Product (Product More, PR-005).
  const [reportKind, setReportKind] = useState<'scene' | 'product'>('scene')
  // CRE-OPS-01: a Creator or Promotion report (signed-in Buyers only; the moderation layer opens or joins the case).
  const [creatorReport, setCreatorReport] = useState<CreatorReportTarget | null>(null)
  // Reviews written or edited in this session (PR-005), by entitlement key.
  const [myReviews, setMyReviews] = useState<Partial<Record<string, SessionReview>>>({})
  // Seller Stories (PR-003): the Seller whose Stories are open, and the Stories seen in this session (transient).
  const [storySeller, setStorySeller] = useState<SellerId | null>(null)
  const [seenSigned, setSeenSigned] = listOf<StoryId>('seenStories')
  const seenStories: readonly StoryId[] = signedIn ? seenSigned : guest.seen
  const setSeenStories = (update: (list: readonly StoryId[]) => readonly StoryId[]) => (signedIn ? setSeenSigned(update) : setGuest(g => ({ ...g, seen: update(g.seen) })))
  // Scene engagement (PR-004), this session's own state on top of DEMO_DATA, which never changes: the Scenes Maya likes
  // (no counts are shown), Follow and Unfollow over her canonical follows, the Scenes she hides from Home, and the
  // Product selected in Explore the Scene.
  const [liked, setLiked] = listOf<ShoppablePostId>('liked')
  const followChanges: Partial<Record<SellerId, boolean>> = stored.follows ?? {}
  const [hiddenScenes, setHiddenScenes] = listOf<ShoppablePostId>('hiddenScenes')
  const [sceneProduct, setSceneProduct] = useState<ProductId | null>(start?.pick ?? null)
  // CRE-DISCOVERY-01: the Creator profile and Promotion on screen (public slugs), where the Promotion was opened from, and the referral seam (Batch 29H)
  // carried from an explicitly opened Promotion to the target the Buyer opens from it; arriving on a tab ends the journey.
  const [creatorSlug, setCreatorSlug] = useState<string>(start?.creator ?? '')
  const [promotionSlug, setPromotionSlug] = useState<string>(start?.promotion ?? '')
  const [referral, setReferral] = useState<ReferralSeam | null>(null)
  // Creator follows and Promotion likes: the Buyer's seeded ones (Creator fixtures) with this session's changes on top, in the Buyer's own store. A guest has none.
  const seededCreatorFollows = (CREATOR_DATA?.follows ?? []).filter(f => f.buyer_id === BUYER).map(f => f.creator_id)
  const seededPromotionLikes = (CREATOR_DATA?.likes ?? []).filter(l => l.buyer_id === BUYER).map(l => l.promotion_id)
  const overSeed = (seed: readonly string[], changes: Partial<Record<string, boolean>>) => [...seed.filter(id => changes[id] !== false), ...Object.keys(changes).filter(id => changes[id] && !seed.includes(id))]
  const creatorFollows: readonly string[] = signedIn ? overSeed(seededCreatorFollows, stored.creatorFollows ?? {}) : []
  const promotionLikes: readonly string[] = signedIn ? overSeed(seededPromotionLikes, stored.promotionLikes ?? {}) : []
  // The You tab's account controls (PR-006), all this session's own state: whether the account menu is open; Maya's
  // profile edits (DEMO_DATA's Buyer record never changes); her notification choices; the purchase a Buy Again started
  // from; and where Delete Account and Chats go back to.
  const profileEdits: ProfileEdits = stored.profile ?? {}
  const notificationChoices: Partial<Record<NotificationSetting, boolean>> = stored.notifications ?? {}
  const [buyingAgain, setBuyingAgain] = useState<ProductPurchase | null>(null)
  const [deleteFrom, setDeleteFrom] = useState<Screen>('settings')
  const [chatsFrom, setChatsFrom] = useState<Screen>('orders')
  // Where Back goes from a Seller opened out of the Following list or the Profile, from a Collection opened out of the Profile, and from the Orders and
  // Purchased Products screens (their MVP gate) when they were opened from the Profile or Help. Elsewhere they keep their earlier routes.
  const [sellerFrom, setSellerFrom] = useState<Screen>('feed')
  const [collectionFrom, setCollectionFrom] = useState<Screen>('saved')
  const [gateFrom, setGateFrom] = useState<Screen>('feed')
  // The records the screens show: a guided-flow step starts on its DEMO_DATA records, and opening an item selects it.
  const story = useStory()
  const focus = story.focus
  // The step's story moment; it moves on as the Buyer performs the step's documented events (payment, scan, review).
  const [at, advanceTo] = useStoryMoment()
  // MB-001/003: Scenes, Products and Stories a Seller authored in the Seller Console, read live from the shared workspace.
  const authoredContent = useAuthoredBuyer(at)
  const [authored, setAuthored] = useState<AuthoredView | null>(null)
  const [authoredFrom, setAuthoredFrom] = useState<Screen>('feed')
  // FIX-004: an authored Product or Scene opens the same screens as a seeded one.
  const openAuthored = (view: AuthoredView) => { setStorySeller(null); setDiscoverySheet(null); if (view.kind === 'product') openProduct(view.id as ProductId); else openPost(view.id as ShoppablePostId) }
  const [postId, setPostId] = useState<ShoppablePostId>(start?.post ?? focus?.post ?? SURFACE_DEFAULTS.post)
  const [productId, setProductId] = useState<ProductId>(start?.product ?? focus?.product ?? SURFACE_DEFAULTS.product)
  const [sellerId, setSellerId] = useState<SellerId>(start?.seller ?? SHOPPABLE_POSTS[focus?.post ?? SURFACE_DEFAULTS.post].seller)
  // The Seller profile's tab: Scenes when a Seller is opened (PR-002); kept while its Scenes, Products or chat are open.
  const [sellerTab, setSellerTab] = useState<SellerTab>(initialScreen === 'seller-shop' ? 'products' : 'scenes')
  const [orderId, setOrderId] = useState<OrderId>(focus?.order ?? SURFACE_DEFAULTS.order)
  const [collectionId, setCollectionId] = useState<string>(() => (collections.find(c => c.isDefault) ?? collections[0]).id)
  const [chat, setChat] = useState<ChatEntry>({ seller: CONVERSATIONS[focus?.conversation ?? SURFACE_DEFAULTS.conversation].seller, context: GENERAL_CONTEXT, from: 'chats' })
  // The messages Maya sends in this session, per conversation, each with the context it was sent with (rule 12.3). They
  // are transient: DEMO_DATA never changes, and a reset remounts the app without them.
  const [sentMessages, setSentMessages] = useState<Partial<Record<ConversationId, readonly MessageRecord[]>>>({})
  const [claimIssue, setClaimIssue] = useState('')
  const [claimId, setClaimId] = useState<ClaimId | undefined>(upcomingClaim(focus?.order ?? SURFACE_DEFAULTS.order, story.moment))
  const [orderStage, setOrderStage] = useState<OrderState>(orderStateAt(focus?.order ?? SURFACE_DEFAULTS.order, story.moment) ?? 'Paid')
  const [signInPrompt, setSignInPrompt] = useState<{ title: string; intent: Intent } | null>(null)
  const [intent, setIntent] = useState<Intent>({ screen: 'feed', tab: 'home' })
  const [signInFrom, setSignInFrom] = useState<Screen>('start')
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  // The temporary Cart: a signed-in Buyer's own (seeded from the dataset's cart_lines until the Buyer first changes it, then kept in the store so it
  // survives switching surfaces), a guest's private one (adopted by the account that signs in, rules 3.10, 3.12), or, in the simulation and guided-flow
  // scope, a private copy that starts on the flow's demonstration carts.
  const seededCart = useMemo(() => (scope === 'mvp' ? seedCartFor(BUYER) : initial.cart), [scope, BUYER, initial])
  const cartOf = (current: BuyerSession) => (current.cart ? normalizeCart(current.cart) : seededCart)
  const guestCart = scope === 'mvp' && !signedIn
  const cart: CartLine[] = guestCart ? guest.cart : cartOf(commerce)
  const setCart = (next: CartLine[] | ((lines: CartLine[]) => CartLine[])) => {
    if (guestCart) return setGuest(g => ({ ...g, cart: typeof next === 'function' ? next(g.cart) : next }))
    patchCommerce(current => ({ cart: (typeof next === 'function' ? next(cartOf(current)) : next).map(l => ({ product: l.product, options: [...l.options], quantity: l.quantity, seen: l.seen, seller: l.seller, name: l.name })) }))
  }
  // Signing in keeps the guest's temporary Cart: its lines join the account's own.
  const adoptGuestCart = () => {
    if (!guest.cart.length) return
    const lines = guest.cart
    setGuest(g => ({ ...g, cart: [] }))
    patchCommerce(current => ({ cart: lines.reduce<CartLine[]>((all, line) => (all.some(item => sameLine(item, line)) ? all.map(item => (sameLine(item, line) ? { ...item, quantity: item.quantity + line.quantity } : item)) : [...all, line]), cartOf(current)).map(l => ({ product: l.product, options: [...l.options], quantity: l.quantity, seen: l.seen, seller: l.seller, name: l.name })) }))
  }
  // Switching the prototype mode swaps between the two copies instead of carrying one into the other.
  const scopeRef = useRef(scope)
  useEffect(() => {
    if (scopeRef.current === scope) return
    scopeRef.current = scope
    setIsolated({})
  }, [scope])
  const [cartSeller, setCartSeller] = useState<SellerId>(SURFACE_DEFAULTS.seller) // = the first demo cart's Seller in the legacy dataset
  const [checkoutSeller, setCheckoutSeller] = useState<SellerId>(SURFACE_DEFAULTS.seller)
  // Checkout (WO-006), all transient session state that a reset removes (rule 3.12): each Seller cart's own fulfilment
  // choice (rule 4.3); the Seller Orders this session's Checkout created, with their payment attempts; the Order being
  // paid (none yet: the checkout Seller's cart, before its Order exists); and the Checkout test run, if one is loaded.
  const [modeChoice, setModeChoice] = useState<Partial<Record<SellerId, FulfilmentMode>>>({})
  const [orders, setOrders] = useState<CheckoutOrder[]>(initial.orders)
  const [payingRef, setPayingRef] = useState<string | null>(initial.paying)
  const [run, setRun] = useState<TestRun | null>(null)
  // Whether the Cart check followed sign-in (rule 3.11) or the start of a checkout (WO-006 requirement 24).
  const [checkAfterSignIn, setCheckAfterSignIn] = useState(false)
  const [notificationsFrom, setNotificationsFrom] = useState<Screen>('orders')
  // The final Handoff this session verified (WO-006A): by which method, and whether a later attempt found it already
  // verified. Transient: DEMO_DATA's record of the Handoff never changes.
  const [handoffMethod, setHandoffMethod] = useState<HandoffMethod>()
  const [repeatScan, setRepeatScan] = useState(false)
  const [codeFrom, setCodeFrom] = useState<Screen>('qr-scanner')
  // BUYER-010: navigation history. `setScreen` is a forward move: it pushes where the Buyer was (unless that is a start or sign-in step) and arriving on a
  // tab's root screen clears the history. `goBack` pops the last step and restores its screen and records; `fallback` is where Back goes with no history
  // (a guided-flow step that opened mid-app). The ref keeps several moves in one handler in order.
  const history = useRef<NavSnap[]>([])
  const screenRef = useRef<Screen>(initialScreen)
  const snapshot = (): NavSnap => ({ screen: screenRef.current, postId, productId, sellerId, sellerTab, collectionId, chat, orderId, orderStage, sceneProduct, creatorSlug, promotionSlug })
  const jump = (next: Screen) => { screenRef.current = next; setScreenState(next) }
  const setScreen = (next: Screen) => {
    const from = screenRef.current
    if (next !== from) {
      if (ROOT_SCREENS.includes(next)) history.current = []
      else if (!UNTRACKED.includes(from)) history.current.push(snapshot())
    }
    jump(next)
  }
  // Opening a record from the screen that already shows one of its kind (a Product from a Product) is also a forward move.
  const pushSame = (kind: Screen, differs: boolean) => { if (screenRef.current === kind && differs) history.current.push(snapshot()) }
  const sameStep = (a: NavSnap, b: NavSnap) => a.screen === b.screen && a.postId === b.postId && a.productId === b.productId && a.sellerId === b.sellerId && a.collectionId === b.collectionId && a.creatorSlug === b.creatorSlug && a.promotionSlug === b.promotionSlug
  const goBack = (fallback: Screen) => {
    // Steps equal to where the Buyer is now are leftovers of a flow that came back by its own control: skip them.
    const now = snapshot()
    let to = history.current.pop()
    while (to && sameStep(to, now)) to = history.current.pop()
    if (!to) return jump(fallback)
    setPostId(to.postId); setProductId(to.productId); setSellerId(to.sellerId); setSellerTab(to.sellerTab); setCollectionId(to.collectionId)
    setChat(to.chat); setOrderId(to.orderId); setOrderStage(to.orderStage); setSceneProduct(to.sceneProduct); setCreatorSlug(to.creatorSlug); setPromotionSlug(to.promotionSlug)
    jump(to.screen)
  }
  // Opening a Scene opens Explore the Scene (PR-004), with no Product selected: the Buyer chooses one there.
  // DISCOVERY-002: opening a Product, Scene or Seller is a discovery interaction of the signed-in Buyer (newest first, deduplicated, capped; reset with the Buyer's state).
  const trackOpen = (key: string) => { if (signedIn && !isLegacy) patchStored(current => ({ opened: [key, ...(current.opened ?? []).filter(k => k !== key)].slice(0, MAX_OPENED) })) }
  const openPost = (id: ShoppablePostId) => { trackOpen(`scene:${id}`); setDiscoverySheet(null); pushSame('post', id !== postId); setPostId(id); setSellerId(SHOPPABLE_POSTS[id].seller); setSceneProduct(null); if (screen !== 'post') setPostFrom(screen); setScreen('post') }
  const openProduct = (id: ProductId) => { trackOpen(`product:${id}`); setDiscoverySheet(null); setBuyingAgain(null); pushSame('product', id !== productId); setProductId(id); setSellerId(PRODUCTS[id].seller); if (screen !== 'product') setProductFrom(screen); setScreen('product') }
  const openSeller = (id: SellerId) => { trackOpen(`seller:${id}`); if (screen !== 'seller' && screen !== 'seller-shop') setSellerFrom(screen === 'following-list' || screen === 'you' ? screen : 'feed'); pushSame(screen === 'seller-shop' ? 'seller-shop' : 'seller', id !== sellerId); setSellerId(id); setSellerTab('scenes'); setScreen('seller') }
  // CRE-DISCOVERY-01: a Creator profile, and a Promotion opened EXPLICITLY from a surface (the referral seam for Batch 29H starts here; nothing is recorded in 29G).
  const openCreator = (slug: string) => { pushSame('creator', slug !== creatorSlug); setCreatorSlug(slug); setScreen('creator') }
  // CRE-ATTR-01: the signed-in Account (ordinary app only), passed to the referral handler solely to exclude a Creator's or Seller owner's own previews.
  const viewer = signedIn && !pub ? buyerAccount(BUYER) : undefined
  const openPromotion = (x: PublicPromotion, source: SourceSurface) => {
    setReferral(onReferral(referralSeam(x, source), { kind: 'PROMOTION_OPENED' }, viewer))
    pushSame('promotion', x.promotion.public_slug !== promotionSlug); setPromotionSlug(x.promotion.public_slug); setScreen('promotion')
  }
  /** A registered destination opened from a Promotion: the step presents the context the Buyer holds (the handler validates it, the target and the Promotion). */
  const viaPromotion = (x: PublicPromotion, target: { type: 'PRODUCT' | 'SCENE' | 'SELLER' | 'CHATBOT'; id: string }) => { onReferral(referral, { kind: 'TARGET_OPENED', promotion_id: x.promotion.promotion_id, target }, viewer) }
  // A Promotion opened directly by its public link is an explicit open from a SHARED_LINK (ADU-ATTR-01 p.4); Back/Forward remount the app and issue a new context.
  useEffect(() => {
    const x = start?.promotion && creators ? promotionBySlug(creators.state, creators.world, start.promotion) : undefined
    if (!x) return
    setReferral(onReferral(referralSeam(x, 'SHARED_LINK'), { kind: 'PROMOTION_OPENED' }, viewer))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const openOrder = (id: OrderId) => { setOrderId(id); setOrderStage(orderStateAt(id, at) ?? 'Paid'); setScreen('order-detail') }
  const openConversation = (entry: ChatEntry) => { setChat(entry); setScreen('conversation') }
  const openClaim = () => { setClaimId(upcomingClaim(orderId, at)); setScreen('claim-start') }
  // A verified scan or code completes the Order at DEMO_DATA's time for it, once: the open Handoff is accepted, an
  // already verified one is only confirmed again, and one that isn't open yet can't be verified (WO-006A).
  const handoffVerified = (method: HandoffMethod) => {
    const phase = finalHandoffAt(orderId, at).phase
    if (phase === 'open') { const done = stateTime(orderId, 'Completed'); if (done) advanceTo(done); setOrderStage('Completed'); setHandoffMethod(method); setRepeatScan(false); setScreen('delivery-confirmed') }
    else if (phase === 'verified') { setRepeatScan(true); setScreen('delivery-confirmed') }
    else setScreen('qr-scanner')
  }
  // Order Detail's prototype status: choosing a later state moves the story moment to DEMO_DATA's time for it, so the
  // Handoff it shows still follows story time; an earlier or untimed state is only previewed.
  const selectStage = (state: OrderState) => { const time = stateTime(orderId, state); if (time && !happenedBefore(time, at)) advanceTo(time); setOrderStage(state) }
  const openCode = (from: Screen) => { setCodeFrom(from); setScreen('otp') }

  // Account-bound actions ask a guest to sign in instead of acting (rules 3.5, 3.7, 3.9); a signed-in Buyer just acts.
  // WEB-PARITY-01: in the public browser there is no account to sign in to: the same request opens the Install prompt, worded from the same sentence, and nothing happens.
  const requireSignIn = (title: string, next: Intent, act: () => void) => (signedIn ? act() : pub ? setInstall(installFromSignIn(title)) : setSignInPrompt({ title, intent: next }))
  const startSignIn = (next: Intent, publicMessage = 'Install Adulis to use your account') => { if (pub) return setInstall(publicMessage); setSignInPrompt(null); setIntent(next); setSignInFrom(screen); setPhone(''); setCode(''); setScreen('sign-in-phone') }
  // Once a test run's availability race has happened (WO-006 requirement 24), its Product can't be bought in that run.
  // DEMO_DATA's Product, and every other run, keep their canonical availability.
  const raced = run?.raced ? run.test.race : undefined
  const purchasable = (id: ProductId) => id !== raced && isPurchasableAt(id, at)
  const availabilityOf = (id: ProductId) => (id === raced ? 'Currently unavailable' : availabilityText(id))
  const visible = (id: ProductId) => isBuyerVisibleAt(id, at)
  const carts = sellerCarts(cart)
  const orphans = orphanLines(cart)
  // DATA-FIX-02: what a Seller cart may choose now = the Seller's CURRENT configuration ∩ every Product's own methods.
  const fulfilmentOf = (seller: SellerId, lines: readonly CartLine[]): CartFulfilment => cartFulfilment(workspace, seller, lines.map(line => ({ id: line.product, name: lineName(line) })), at, simulation)
  const checkoutLines = carts.find(item => item.seller === checkoutSeller)?.lines ?? []
  // Checkout continues only once the Cart is revalidated against current availability (rule 3.11). `racedNow` is a race
  // that happened as this checkout started, before its state update.
  const unavailable = cart.filter(line => !purchasable(line.product))
  const continueCheckout = (racedNow?: ProductId, afterSignIn = false) => {
    setCheckAfterSignIn(afterSignIn)
    setScreen(cart.some(line => line.product === racedNow || !purchasable(line.product)) ? 'cart-check' : 'checkout-coordinator')
  }
  // The Seller Orders of this session's Checkout that count now: the test run's while one is loaded, otherwise DEMO_DATA's.
  const sessionOrders = orders.filter(order => order.test === !!run)
  const openOrderFor = (seller: SellerId) => sessionOrders.find(order => order.seller === seller && orderStatus(order) !== 'PAID')
  const payingOrder = payingRef ? orders.find(order => order.ref === payingRef) : undefined
  // The Seller Order the next payment attempt is for: the one being retried, or the checkout Seller's Order still waiting
  // for payment. Without one, opening secure payment creates the checkout Seller cart's Order.
  const retrying = (payingOrder && orderStatus(payingOrder) === 'PAYMENT FAILED' ? payingOrder : undefined) ?? openOrderFor(checkoutSeller)
  // Each Seller cart's own fulfilment choice (rule 4.3). Until the Buyer chooses, Checkout preselects the mode of the
  // Seller Order it creates (the test run's or DEMO_DATA's), otherwise Courier Delivery where the Seller offers it.
  const modeFor = (seller: SellerId, lines: readonly CartLine[]): FulfilmentMode => {
    const options = fulfilmentOf(seller, lines).methods
    const offered = (mode?: FulfilmentMode) => (mode && options.some(option => option.mode === mode) ? mode : undefined)
    const canonical = canonicalOrderFor(seller, lines, at)
    const planned = run ? run.test.orders.find(order => order.seller === seller)?.mode : canonical && ORDERS[canonical].fulfilment
    // With no common method the checkout review shows why instead of a choice (cartFulfilment.none); this fallback is never presented as chosen.
    return offered(modeChoice[seller]) ?? offered(planned) ?? offered(simulation ? 'Courier Delivery' : undefined) ?? options[0]?.mode ?? 'Buyer Collection'
  }
  // The Seller Order a Seller cart's Checkout creates: the test run's TEST- Order for that Seller, or DEMO_DATA's Order in
  // Flows C and D, with its own fulfilment mode. Otherwise why no Seller Order is created.
  const orderPlanFor = (seller: SellerId, lines: readonly CartLine[], mode: FulfilmentMode): { ref: string; test: boolean } | { note: string } => {
    const name = SELLERS[seller].name
    if (run) {
      if (run.test.race) return { note: 'The availability-race test stops before payment. No Seller Order is created.' }
      const planned = run.test.orders.find(order => order.seller === seller)
      if (!planned) return { note: `${run.test.label} has no Seller Order for ${name}. No Seller Order is created.` }
      const existing = orders.find(order => order.ref === planned.ref)
      if (existing && orderStatus(existing) === 'PAID') return { note: `${planned.ref} is already paid in this test run. No other Seller Order is created.` }
      return { ref: planned.ref, test: true }
    }
    const canonical = canonicalOrderFor(seller, lines, at)
    if (!canonical) return { note: "Payment runs only for the demo story's Seller Orders and the Checkout test runs. No Seller Order is created." }
    const required = ORDERS[canonical].fulfilment
    if (mode !== required) return { note: `In the demo story, ${canonical} is paid with ${required}. Choose ${required} to continue. No Seller Order is created.` }
    return { ref: canonical, test: false }
  }
  // Paying a Seller Order that is waiting for payment again: another attempt on the same Order (rule 5.9).
  const retryPayment = (order: CheckoutOrder) => {
    setPayingRef(order.ref)
    setCheckoutSeller(order.seller)
    requireSignIn('Sign in to check out', { screen: 'payment-transition' }, () => setScreen('payment-transition'))
  }
  const startCheckout = (seller: SellerId) => {
    const open = openOrderFor(seller)
    if (open) return retryPayment(open)
    // Renewed review: a price, option or stock change keeps checkout review closed until the Cart lines are reviewed.
    if (carts.find(item => item.seller === seller)?.lines.some(line => cartProblem(line, purchasable, visible)) || (!simulation && fulfilmentOf(seller, carts.find(item => item.seller === seller)?.lines ?? []).none)) { setCartSeller(seller); setScreen('seller-cart'); return }
    setCheckoutSeller(seller)
    // Requirement 24's race: the run makes its Product unavailable once it is in this Seller cart, as checkout starts.
    const race = run && !run.raced && run.test.race && PRODUCTS[run.test.race].seller === seller && cart.some(line => line.product === run.test.race) ? run.test.race : undefined
    if (race && run) setRun({ ...run, raced: true })
    requireSignIn('Sign in to check out', { screen: 'checkout-coordinator', then: 'checkout' }, () => continueCheckout(race))
  }
  // Open secure payment: the Seller cart is revalidated once more, then its Seller Order is created with its first
  // payment attempt, or a retry adds the next attempt to the same Order. No attempt is created for an invalid cart.
  const openPayment = () => {
    const seller = retrying?.seller ?? checkoutSeller
    const lines = retrying?.lines ?? checkoutLines
    if (lines.some(line => !purchasable(line.product))) return continueCheckout()
    let order = retrying
    if (!order) {
      const mode = modeFor(seller, lines)
      const plan = orderPlanFor(seller, lines, mode)
      if ('note' in plan) return setScreen('seller-checkout')
      order = { ref: plan.ref, test: plan.test, seller, lines, mode, totals: checkoutTotalsAt(seller, lines, mode, at), attempts: [] }
    }
    const next: CheckoutOrder = { ...order, attempts: [...order.attempts, { ref: attemptRef(order, order.attempts.length), status: 'Processing' }] }
    setOrders(all => (all.some(item => item.ref === next.ref) ? all.map(item => (item.ref === next.ref ? next : item)) : [...all, next]))
    setPayingRef(next.ref)
    setScreen('payment-processing')
  }
  // The Seller Orders this coordinated checkout covers, in payment order (WO-006 requirements 19–20): the test run's, or
  // DEMO_DATA's Flow D Orders. Each keeps its own state; the count is coordination only, never one cross-Seller Order.
  const progress: ProgressEntry[] = (run ? run.test.orders.map(order => ({ ref: order.ref, seller: order.seller })) : DEMO_CARTS.map(id => ({ ref: id as string, seller: ORDERS[id].seller })))
    .flatMap(({ ref, seller }, i) => {
      const order = sessionOrders.find(item => item.ref === ref)
      if (order) return [{ number: i + 1, seller, order }]
      const lines = carts.find(item => item.seller === seller)?.lines
      return lines && (run || canonicalOrderFor(seller, lines, at) === ref) ? [{ number: i + 1, seller }] : []
    })
  const nextUp = progress.find(entry => orderStatus(entry.order) !== 'PAID' && carts.some(item => item.seller === entry.seller))
  const checkoutMode = modeFor(checkoutSeller, checkoutLines)
  const checkoutPlan = orderPlanFor(checkoutSeller, checkoutLines, checkoutMode)
  const checkoutFulfilment = fulfilmentOf(checkoutSeller, checkoutLines)
  // Revalidate on every change while a checkout review is open: a Product that is gone, out, changed or repriced sends the Buyer back to the
  // Cart review instead of showing a stale summary.
  useEffect(() => {
    if (simulation || (screen !== 'checkout-coordinator' && screen !== 'seller-checkout')) return
    if (checkoutLines.length === 0 || checkoutLines.some(line => cartProblem(line, purchasable, visible))) { setCartSeller(checkoutSeller); setScreen('seller-cart'); setToast('Your cart changed. Review it before checkout.') }
  })
  // The outcome of the attempt in progress, as the provider and backend establish it (rules 5.1–5.5): DEMO_DATA's
  // attempts move the story to their times (10:05, 10:06, 10:07); a test run moves no story time. A paid Order's items
  // leave the Cart.
  const resolvePayment = () => {
    const order = payingOrder
    if (!order) return
    const index = order.attempts.length - 1
    const status = scheduledOutcome(order, run?.test, index)
    if (!order.test) advanceTo(paymentAttempts(order.ref as OrderId)[index].at)
    setOrders(all => all.map(item => (item.ref === order.ref ? { ...item, attempts: item.attempts.map((attempt, i) => (i === index ? { ...attempt, status } : attempt)) } : item)))
    if (status === 'Failed') return setScreen('payment-failed')
    const rest = withoutLines(cart, order.lines)
    const remaining = sellerCarts(rest).map(item => item.seller)
    const following = progress.find(entry => entry.order?.ref !== order.ref && orderStatus(entry.order) !== 'PAID' && remaining.includes(entry.seller))?.seller ?? remaining[0]
    setCart(rest)
    if (following) setCartSeller(following)
    setScreen('payment-success')
  }
  // The prototype-only Checkout test control (WO-006 requirement 23). Loading a run replaces the Buyer's carts with the
  // run's; Reset test removes its TEST- Orders, TESTPAY- attempts, race and progress and restores what it replaced.
  const loadTest = (id: CheckoutTestId) => {
    const test = CHECKOUT_TESTS.find(item => item.id === id)
    if (!test) return
    const first = PRODUCTS[test.cart[0].product].seller
    setRun({ test, raced: false, before: run?.before ?? { cart, screen, cartSeller, checkoutSeller, modes: modeChoice, paying: payingRef } })
    setOrders(all => all.filter(order => !order.test))
    setModeChoice({})
    setPayingRef(null)
    setCart([...test.cart])
    setCartSeller(first)
    setCheckoutSeller(first)
    setDiscoverySheet(null)
    setAddedToCart(null)
    setReportOpen(false)
    setSignInPrompt(null)
    if (!test.race) return setScreen(test.orders.length > 1 ? 'multi-cart' : 'seller-cart')
    // The race starts on its Product's Product Post, where it is still purchasable.
    setProductId(test.race)
    setSellerId(PRODUCTS[test.race].seller)
    setProductFrom('multi-cart')
    setScreen('product')
  }
  const resetTest = () => {
    if (!run) return
    const { before } = run
    setRun(null)
    setOrders(all => all.filter(order => !order.test))
    setModeChoice(before.modes)
    setPayingRef(before.paying)
    setCart(before.cart)
    setCartSeller(before.cartSeller)
    setCheckoutSeller(before.checkoutSeller)
    setDiscoverySheet(null)
    setAddedToCart(null)
    setScreen(before.screen)
  }
  // Save adds to Maya's default Saved Collection (WO-004 requirement 11): its canonical items plus this session's changes.
  const defaultCollection = collections.find(c => c.isDefault) ?? collections[0]
  const inSaved = (key: SaveKey) => savedIn(collections, key)
  const isSaved = (key: SaveKey) => signedIn && inSaved(key)
  // Save adds to the default Saved Collection at once and offers "Choose collection"; an item is never added twice to one Collection.
  const save = (key: SaveKey) => {
    if (inSaved(key)) return setToast('Already in Saved')
    setCollections(addToCollection(collections, defaultCollection.id, key).list)
    setToast('Added to Saved'); setToastAction({ label: 'Choose collection', run: () => setCollectionSheet({ kind: 'save', key }) })
  }
  const toggleIn = (id: string, key: SaveKey, on: boolean) => {
    const target = collections.find(c => c.id === id)
    if (on && target?.items.includes(key)) return setToast(`Already in ${target.name}`)
    setCollections(on ? addToCollection(collections, id, key).list : removeItem(collections, id, key))
  }
  const afterCollectionChange = (r: { list: BuyerCollection[] } | { error: string }): string | null => { if ('error' in r) return r.error; setCollections(r.list); return null }
  const toggleSave = (key: SaveKey, from: Intent) => requireSignIn('Sign in to save', { ...from, then: 'save', save: key }, () => {
    if (!inSaved(key)) return save(key)
    setCollections(unsave(collections, key))
    setToast('Removed from Saved')
  })
  // Not Interested hides the post from this session's For You only: no recommendation model, Seller or other channel changes.
  const hidePost = (post: ShoppablePostId) => { setHidden(posts => (posts.includes(post) ? posts : [...posts, post])); setToast('Hidden from For You for this session') }
  const notInterested = (post: ShoppablePostId) => requireSignIn("Sign in to hide content you're not interested in", { screen: 'feed', tab: 'home', channel: 'foryou', then: 'hide', hide: post }, () => hidePost(post))
  // Maya's follows: her canonical ones (DEMO_DATA › Buyer), with this session's Follow and Unfollow on top (PR-004). One
  // Seller-level state for every surface: Scene cards, the Seller profile, the Following channel and You. A guest has none.
  const canonicalFollows: readonly SellerId[] = BUYERS[BUYER].follows ?? []
  const follows: readonly SellerId[] = signedIn
    ? [...canonicalFollows.filter(id => followChanges[id] !== false), ...(Object.keys(followChanges) as SellerId[]).filter(id => followChanges[id] && !canonicalFollows.includes(id))]
    : []
  // Follow is account-level: a guest is asked to sign in.
  const follow = (seller: SellerId, from: Intent) => requireSignIn('Sign in to follow sellers', from, () => {
    const now = !follows.includes(seller)
    patchStored(current => ({ follows: { ...(current.follows ?? {}), [seller]: now } }))
    setToast(now ? `Following ${SELLERS[seller].name}` : `Unfollowed ${SELLERS[seller].name}`)
  })
  // CRE-DISCOVERY-01: Follow a Creator (by stable Creator id) and Like a Promotion: account actions in the Buyer's own store; a guest is asked to sign in
  // (public browser: the Install prompt) and nothing changes. No counts are shown, and nothing is sent to the Creator (no follower notifications).
  const followCreator = (creator: CreatorProfile, from: Intent) => requireSignIn('Sign in to follow Creators', from, () => {
    const now = !creatorFollows.includes(creator.creator_id)
    patchStored(current => ({ creatorFollows: { ...(current.creatorFollows ?? {}), [creator.creator_id]: now } }))
    setToast(now ? `Following ${creator.display_name}` : `Unfollowed ${creator.display_name}`)
  })
  const likePromotion = (x: PublicPromotion, from: Intent) => requireSignIn('Sign in to like Promotions', from, () => {
    const now = !promotionLikes.includes(x.promotion.promotion_id)
    patchStored(current => ({ promotionLikes: { ...(current.promotionLikes ?? {}), [x.promotion.promotion_id]: now } }))
  })
  // Like applies to the Scene, never to its tagged Products; it toggles, and no Like totals are shown (PR-004).
  const like = (post: ShoppablePostId, from: Intent) => requireSignIn('Sign in to like Scenes', from, () => setLiked(posts => (posts.includes(post) ? posts.filter(id => id !== post) : [...posts, post])))
  // Hide takes the Scene out of every Home channel for this session; Not Interested is For You only.
  const hideScene = (post: ShoppablePostId, from: Intent) => requireSignIn("Sign in to hide content you're not interested in", from, () => { setHiddenScenes(posts => (posts.includes(post) ? posts : [...posts, post])); setToast('Scene hidden for this session') })
  const report = (post: ShoppablePostId, from: Intent) => { setPostId(post); setReportKind('scene'); requireSignIn('Sign in to report this Scene', { ...from, then: 'report' }, () => setReportOpen(true)) }
  const reportCreator = (target: CreatorReportTarget, from: Intent) => requireSignIn(target.target_type === 'PROMOTION' ? 'Sign in to report this Promotion' : 'Sign in to report this Creator', from, () => setCreatorReport(target))
  const reportProduct = () => { setReportKind('product'); requireSignIn('Sign in to report this Product', { screen: 'product', then: 'report' }, () => setReportOpen(true)) }
  // The Reviews Maya may write now (PR-005): only from her Orders' Review Grants, never from signing in, viewing,
  // saving or an incomplete Order. A guest has none, and reads Reviews without any writing controls.
  const entitlements = signedIn ? reviewEntitlementsAt(BUYER, at) : []
  const writeReview = (entitlement: ReviewEntitlement, rating: number, text: string) => {
    const key = entitlementKey(entitlement)
    const edit = Boolean(entitlement.review || myReviews[key])
    // A Review DEMO_DATA records for this Order but not yet written (REV-1003, Flow I): writing it is that documented
    // event, so the story moves to it and the canonical Review becomes the one this edits.
    const canonical = REVIEW_IDS.find(id => REVIEWS[id].order === entitlement.order)
    const when = canonical && REVIEWS[canonical].written
    if (!entitlement.review && when && typeof when !== 'string') advanceTo(when)
    setMyReviews(reviews => ({ ...reviews, [key]: { entitlement, rating, text, written: reviews[key]?.written ?? at } }))
    setToast(edit ? 'Review updated' : 'Review posted')
  }
  // Reporting a Review needs an account, as reporting a Scene does; a guest is asked to sign in first.
  const signInToReportReview = () => { setDiscoverySheet(null); requireSignIn('Sign in to report a review', { screen }, () => {}) }
  // Maya's profile as You shows it (PR-006): DEMO_DATA's Buyer with this session's Edit Profile changes on top. Nearby
  // starts from her saved discovery area.
  const displayName = profileEdits.name ?? BUYERS[BUYER].name
  const savedArea = profileEdits.area ?? BUYERS[BUYER].discoveryArea ?? null
  const area = chosenArea ?? (signedIn ? savedArea : null)
  // DISCOVERY-002: what the ranking may know about THIS signed-in Buyer (never a guest; never the legacy dataset, which keeps its fixed order).
  const savedKeys = collections.flatMap(c => c.items)
  const recentSearches: readonly string[] = signedIn ? stored.recent ?? BUYERS[BUYER].recentSearches ?? [] : []
  const discoverySignals: DiscoverySignals | null = signedIn && !isLegacy ? {
    buyer: BUYER, follows,
    savedProducts: [...new Set(savedKeys.filter(k => k.startsWith('product:')).map(k => k.slice('product:'.length)))],
    savedScenes: [...new Set(savedKeys.filter(k => k.startsWith('post:')).map(k => k.slice('post:'.length)))],
    likedScenes: liked, searches: recentSearches, opened: stored.opened ?? [],
    geo: { city: BUYERS[BUYER].city ?? buyerGeo(BUYER).city, area: savedArea },
  } : null
  // DISCOVERY-003: this Buyer's notifications (marketplace dataset only; empty for a Guest and on the legacy dataset, which keeps its own list).
  const feed = useBuyerFeed({
    buyer: BUYER, signedIn, at, simulation, stored, patchStored, follows,
    savedProducts: [...new Set(savedKeys.filter(k => k.startsWith('product:')).map(k => k.slice('product:'.length)))],
    authoredScenes: authoredContent.scenes, authoredProducts: authoredContent.products,
  })
  // An Order opened from a notification: the simulation's Orders screen opens on it.
  const [notifiedOrder, setNotifiedOrder] = useState<string | null>(null)
  useEffect(() => { if (screen !== 'orders') setNotifiedOrder(null) }, [screen])
  const openNotification = (n: BuyerNotification) => {
    feed.markRead(n.id)
    const { kind, id } = n.target
    if (kind === 'product') openProduct(id as ProductId)
    else if (kind === 'scene') openPost(id as ShoppablePostId)
    else if (kind === 'seller') openSeller(id as SellerId)
    else if (kind === 'story') {
      // Stories open over Home, so the Buyer lands there with the viewer open (Back closes it).
      const group = authoredContent.mergeStoryGroups(storyGroupsAt(at)).find(g => g.seller === id)
      if (group) { setScreen('feed'); setActiveTab('home'); setStorySeller(group.seller); setSeenStories(seen => [...new Set([...seen, ...group.stories.map(story => story.id)])]) } else openSeller(id as SellerId)
    }
    else if (kind === 'chat') openConversation({ seller: id as SellerId, context: GENERAL_CONTEXT, from: 'notifications' })
    else if (kind === 'collection') { setEditorialView(id); setActiveTab('shop'); setScreen('search') }
    else if (kind === 'order') { setNotifiedOrder(id); setActiveTab('orders'); setGateFrom('feed'); setScreen('orders') }
  }
  // The Home feed ranks on a SNAPSHOT of those signals, taken when the Buyer arrives at Home from another tab (and on sign-in): a Like, Save or Follow made while
  // scrolling the feed reorders it the next time Home is opened, never under the Buyer's thumb. Search's landing and collections read the live signals.
  const [feedEpoch, setFeedEpoch] = useState(0)
  const feedSnapshot = useRef<{ key: string; signals: DiscoverySignals | null } | null>(null)
  if (!feedSnapshot.current || feedSnapshot.current.key !== `${feedEpoch}|${signedIn}`) feedSnapshot.current = { key: `${feedEpoch}|${signedIn}`, signals: discoverySignals }
  // Maya's Purchased Products (PR-006), derived from her completed Orders; a guest has none. FR-025: on the marketplace dataset they are derived from the
  // active Buyer's completed, received Order lines in the internal simulation (src/simulation/purchases.ts), so an Order that completes there appears here.
  const purchased = signedIn && isLegacy ? purchasedProductsAt(BUYER, at) : []
  const simState = useSimOrNull()
  const purchases = useMemo(() => (signedIn && simState ? purchasedProducts(simState, BUYER) : []), [signedIn, simState, BUYER])
  // What Buy Again finds today: the live records (Seller status, publication, stock, the exact Variant's price and stock, discounts), never the old Order's.
  const currentOffer = (g: PurchaseGroup): CurrentOffer | null => {
    const id = g.product as ProductId
    if (!(id in PRODUCTS)) return null
    const row = g.variantLabel ? liveVariantRow(id, [g.variantLabel]) : null
    return { listed: isBuyerVisibleAt(id, at), optionListed: !g.variantLabel || (PRODUCTS[id].variants.length > 0 && !!row), stock: row ? row.stock : PRODUCTS[id].stock, unit: (row?.price ?? currentPrice(id)) / 100 }
  }
  // Buy Again only opens the Product (as it is today, the bought Variant preselected where it is still offered): the Cart changes only through Add to Cart.
  const buyAgainGroup = (g: PurchaseGroup) => {
    const [last] = g.records
    openProduct(g.product as ProductId)
    setBuyingAgain({ order: last.orderId as OrderId, bought: last.completedAt as Timestamp, line: { product: g.product as ProductId, options: g.variantLabel ? [g.variantLabel] : [], quantity: last.quantity } as unknown as ProductPurchase['line'] })
  }
  // Write Review / View Order open the Order where the simulation lets the Buyer review it; Back returns to Purchased Products.
  const [purchasedFrom, setPurchasedFrom] = useState<Screen>('feed')
  const openPurchasedOrder = (order: string) => { setPurchasedFrom(gateFrom); setNotifiedOrder(order); setActiveTab('orders'); setGateFrom('purchased-products'); setScreen('orders') }
  // Buy Again opens the Product as it is now, at today's price and availability, on the variant bought last time where
  // the Product still offers it. The Buyer chooses the variant, quantity and fulfilment: nothing is ordered or paid.
  const buyAgain = (entry: PurchasedProduct) => { openProduct(entry.product); setBuyingAgain(entry.purchases[0]) }
  // A purchased Product's Review goes through PR-005's Reviews: Write Review opens the composer for its unused
  // entitlement, and View Review opens the Product's Reviews, where Maya edits her own.
  const productReviewsOf = (product: ProductId, compose?: ReviewEntitlement) => { setProductId(product); setDiscoverySheet({ kind: 'product-reviews', compose }) }
  // Sign Out (PR-006) returns to the guest state, as the prototype switch's Guest does, so account screens ask for
  // sign-in again.
  const toGuest = () => { setAuth('guest'); setSignInPrompt(null); setReportOpen(false); setDiscoverySheet(null); setGuest(g => ({ ...g, area: null })) }
  const signOut = () => { toGuest(); setActiveTab('home'); setScreen('feed'); setToast('Signed out') }
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => { setToastRaw(null); setToastAction(null) }, toastAction ? 8000 : 3500)
    return () => clearTimeout(timer)
  }, [toast, toastAction])
  const signIn = (next: Intent = intent) => {
    adoptGuestCart()
    setAuth('signed-in')
    if (next.tab) setActiveTab(next.tab)
    if (next.channel) setChannel(next.channel)
    if (next.then === 'checkout') return continueCheckout(undefined, true)
    setScreen(next.screen)
    if (next.then === 'report') setReportOpen(true)
    if (next.then === 'save' && next.save) save(next.save)
    if (next.then === 'hide' && next.hide) hidePost(next.hide)
  }
  // The prototype switch signs in at once. During a sign-in request it continues where the guest was heading, as sign-in does.
  const switchSignedIn = () => {
    if (signInPrompt) { setSignInPrompt(null); return signIn(signInPrompt.intent) }
    if (screen === 'sign-in-phone' || screen === 'sign-in-code') return signIn()
    adoptGuestCart()
    setAuth('signed-in')
  }
  // The prototype's account selector (DEMO-003): Guest, this account again, or another of the demo Buyers (the app remounts on it, on the same tab).
  const chooseAccount = (value: string) => {
    if (value === 'guest') return toGuest()
    if (value === BUYER) return signedIn ? undefined : switchSignedIn()
    onSwitchAccount(value as BuyerId, ['feed', 'search', 'saved', 'orders', 'you'].includes(screen) ? screen : 'feed')
  }
  const rememberSearch = () => {
    const q = query.trim()
    if (signedIn && q) patchStored(current => ({ recent: [q, ...(current.recent ?? BUYERS[BUYER].recentSearches ?? []).filter(x => x !== q)].slice(0, MAX_SEARCHES) }))
  }
  const removeRecent = (q: string) => patchStored(current => ({ recent: (current.recent ?? BUYERS[BUYER].recentSearches ?? []).filter(x => x !== q) }))
  const clearRecent = () => patchStored(() => ({ recent: [] }))
  // Orders and Purchased Products open from the You tab or from Help as well as from the tab bar; Back returns to where they were opened.
  const openGated = (to: Screen, from: Screen) => { setGateFrom(from); setActiveTab(to === 'orders' ? 'orders' : 'you'); setScreen(to) }
  // FR-022: Back pops to where the screen was opened (a settings parent keeps its place in the history), never a fresh forward move.
  const leaveGate = () => {
    if (gateFrom === 'purchased-products') { setGateFrom(purchasedFrom); setActiveTab('you'); return jump('purchased-products') } // no history entry: the Orders root cleared it, and Back from here goes to where Purchased Products was opened
    if (gateFrom === 'feed') return goTab('home')
    setActiveTab('you'); goBack(gateFrom)
  }
  const addToCart = (line: CartLine) => {
    const exact = liveVariantRow(line.product, line.options)
    const cap = Math.max(1, exact ? exact.stock : PRODUCTS[line.product].stock)
    const seen = unitPriceFor(line)
    // Quantity never exceeds what is available for the exact option; the Cart review shows anything that changes later.
    setCart(lines => (lines.some(item => sameLine(item, line)) ? lines.map(item => (sameLine(item, line) ? { ...item, quantity: Math.min(cap, item.quantity + line.quantity) } : item)) : [...lines, { ...line, quantity: Math.min(cap, line.quantity), seen, seller: PRODUCTS[line.product].seller, name: PRODUCTS[line.product].name }]))
    setCartSeller(PRODUCTS[line.product].seller)
  }

  const goTab = (key: TabKey) => {
    // Public browser: Saved, Orders and You hold an account's own data, so their tab asks to install Adulis (the guest gate's own sentence) and stays put.
    const gated = pub && signInGate(({ home: 'feed', shop: 'search', saved: 'saved', orders: 'orders', you: 'you' } as const)[key])
    if (gated) return setInstall(installFromSignIn(gated.message))
    setGateFrom('feed')
    setReferral(null)
    if (key === 'home' && activeTab !== 'home') setFeedEpoch(e => e + 1)
    setActiveTab(key)
    if (key === 'home') setScreen('feed')
    if (key === 'shop') setScreen('search')
    if (key === 'saved') setScreen('saved')
    if (key === 'orders') setScreen('orders')
    if (key === 'you') setScreen('you')
  }

  const showNav = ROOT_SCREENS.includes(screen)

  // BUYER-010: the device's Back (Android back, Alt+Left, or a keyboard's Back key) does what the screen's own Back does: it closes the topmost sheet first, then uses
  // the on-screen Back, and on a tab other than Home it returns to Home. There is no router and no browser history.
  const frame = useRef<HTMLDivElement>(null)
  const deviceBack = () => {
    if (install) return setInstall(null)
    if (storySeller) return setStorySeller(null)
    if (signInPrompt) return setSignInPrompt(null)
    if (collectionSheet) return setCollectionSheet(null)
    if (addedToCart) return setAddedToCart(null)
    if (reportOpen) return setReportOpen(false)
    if (creatorReport) return setCreatorReport(null)
    if (discoverySheet) return setDiscoverySheet(null)
    const back = frame.current?.querySelector<HTMLButtonElement>('button[aria-label="Back"]')
    if (back) return back.click()
    if (screen !== 'feed' && screen !== 'start') goTab('home')
  }
  const deviceBackRef = useRef(deviceBack)
  deviceBackRef.current = deviceBack
  useEffect(() => {
    if (pub) return // in a real browser these keys are the browser's own Back (the address history)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'GoBack' || event.key === 'BrowserBack' || (event.altKey && event.key === 'ArrowLeft')) { event.preventDefault(); deviceBackRef.current() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pub])
  // WEB-PARITY-01: the public address follows the Buyer app's own state. The first report rewrites the opening address (normalising it); a later move adds a
  // history entry, except a refinement of the same page (typing in Search, choosing a Product in the same Scene), which rewrites it.
  const reported = useRef<{ first: boolean; last: PublicLink | null }>({ first: true, last: null })
  const place = pub ? buyerLink({ screen, scene: postId, seller: screen === 'post' ? SHOPPABLE_POSTS[postId]?.seller : screen === 'product' ? PRODUCTS[productId]?.seller : sellerId, product: productId, pick: sceneProduct, q: query, collection: editorialView, creator: creatorSlug, promotion: promotionSlug }) : null
  const placeKey = place ? JSON.stringify(place) : ''
  useEffect(() => {
    if (!pub) return
    const was = reported.current
    const first = was.first
    was.first = false
    if (!place || (was.last && JSON.stringify(was.last) === placeKey)) return
    const prev = was.last
    was.last = place
    pub.navigate(place, first || (!!prev && refinesPage(prev, place)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeKey])
  const gate = signedIn ? null : signInGate(screen)
  const shown: Screen | 'gated' | 'simulation-only' = gate ? 'gated' : !simulation && SIMULATION_SCREENS.includes(screen) ? 'simulation-only' : screen

  const body = (
      <div ref={frame} className="relative flex flex-1 flex-col overflow-hidden" data-referral-promotion={referral?.promotion_id} data-referral-source={referral?.source_surface}>
        {run && <TestRunBanner label={run.test.label} />}
        {gate && <SignInRequired title={gate.title} message={gate.message} onSignIn={() => startSignIn({ screen, tab: activeTab, then: gate.then }, installFromSignIn(gate.message))} />}
        {shown === 'unavailable' && <UnavailableView onHome={() => goTab('home')} onSearch={() => goTab('shop')} />}
        {shown === 'start' && <AppStart onExplore={() => { setAuth('guest'); setActiveTab('home'); setScreen('feed') }} onSignIn={() => startSignIn({ screen: 'feed', tab: 'home' })} />}
        {shown === 'sign-in-phone' && <SignInPhone phone={phone} setPhone={setPhone} onBack={() => setScreen(signInFrom)} onContinue={() => setScreen('sign-in-code')} />}
        {shown === 'sign-in-code' && <SignInCode phone={phone} code={code} setCode={setCode} onBack={() => setScreen('sign-in-phone')} onVerify={signIn} />}
        {shown === 'feed' && (
          <Home
            at={at}
            guest={!signedIn}
            channel={channel}
            onChannel={setChannel}
            area={area}
            areaChosen={chosenArea !== null}
            onArea={setChosenArea}
            savedArea={signedIn ? savedArea : null}
            unread={signedIn ? feed.unread : 0}
            hidden={signedIn ? hidden : []}
            hiddenScenes={signedIn ? hiddenScenes : []}
            signals={feedSnapshot.current.signals}
            follows={follows}
            canonicalFollows={canonicalFollows}
            followingPromotions={creators && signedIn ? followedPromotions(creators.state, creators.world, creatorFollows).map(x => x.promotion.promotion_id) : []}
            forYouLeads={!pub && fyp?.on && creators ? sceneLeads(creators.state, creators.world) : null}
            onPromotion={openPromotion}
            onPlacementSeen={(promotionId, scene, id) => { onReferral(null, { kind: 'PLACEMENT_SEEN', promotion_id: promotionId, scene_id: scene, configured: true, id }, viewer) }}
            isSaved={isSaved}
            isLiked={post => signedIn && liked.includes(post)}
            scroll={feedScroll.current}
            onScrolled={(scrolled, top) => { feedScroll.current[scrolled] = top }}
            onSignIn={() => startSignIn({ screen: 'feed', tab: 'home', channel }, 'Install Adulis to save')}
            onSignInFollowing={() => startSignIn({ screen: 'feed', tab: 'home', channel: 'following' }, 'Install Adulis to see Scenes from Sellers you follow')}
            onNotifications={() => { setNotificationsFrom('feed'); requireSignIn('Sign in to see notifications', { screen: 'notifications' }, () => setScreen('notifications')) }}
            onSearch={() => { setScreen('search'); setActiveTab('shop') }}
            onPost={openPost}
            onProduct={openProduct}
            onSeller={openSeller}
            onFollow={seller => follow(seller, { screen: 'feed', tab: 'home', channel })}
            onLike={post => like(post, { screen: 'feed', tab: 'home', channel })}
            onSave={post => toggleSave(`post:${post}`, { screen: 'feed', tab: 'home', channel })}
            onShare={post => { setPostId(post); setDiscoverySheet({ kind: 'share' }) }}
            onReviews={post => { setPostId(post); setDiscoverySheet({ kind: 'reviews' }) }}
            onMore={post => { setPostId(post); setDiscoverySheet({ kind: 'more', channel }) }}
            stories={authoredContent.mergeStoryGroups(storyGroupsAt(at))}
            authoredScenes={authoredContent.scenes}
            onAuthoredScene={id => openAuthored({ kind: 'scene', id })}
            seenStories={seenStories}
            onStory={group => { setStorySeller(group.seller); setSeenStories(seen => [...new Set([...seen, ...group.stories.map(story => story.id)])]) }}
          />
        )}
        {shown === 'post' && (
          <SceneExplorer
            postId={postId}
            at={at}
            selected={sceneProduct}
            onSelect={setSceneProduct}
            onBack={() => goBack(postFrom)}
            onSeller={() => openSeller(SHOPPABLE_POSTS[postId].seller)}
            onMore={() => setDiscoverySheet({ kind: 'more' })}
            onReviews={() => setDiscoverySheet({ kind: 'reviews', product: sceneProduct ?? undefined })}
            // FR-027: Chat sits in Explore the Scene's action row; it keeps the Scene as its context and opens the Buyer's one conversation with the Scene's Seller.
            onChat={() => { setChat({ seller: SHOPPABLE_POSTS[postId].seller, context: { post: postId }, from: 'post' }); requireSignIn('Sign in to chat with sellers', { screen: 'conversation' }, () => setScreen('conversation')) }}
            onView={openProduct}
          />
        )}
        {shown === 'product' && (
          <ProductDetail
            productId={productId}
            at={at}
            withdrawn={productId === raced}
            buyingAgain={buyingAgain?.line.product === productId ? buyingAgain : undefined}
            saved={isSaved(`product:${productId}`)}
            onSave={() => toggleSave(`product:${productId}`, { screen: 'product' })}
            onShare={() => setDiscoverySheet({ kind: 'share', product: productId })}
            onBack={() => goBack(productFrom)}
            onSeller={() => openSeller(PRODUCTS[productId].seller)}
            onReviews={() => setDiscoverySheet({ kind: 'product-reviews' })}
            onMore={() => setDiscoverySheet({ kind: 'product-more' })}
            // Order enters the existing ordering flow: the chosen variant goes to the Seller's Cart, then Checkout (PR-005).
            // Public browser: no Cart and no checkout there; the Order button asks to install Adulis and adds nothing.
            onOrder={(options, quantity) => { if (pub) return setInstall(installMessage('cart', 'this Product')); addToCart({ product: productId, options, quantity }); setAddedToCart({ product: productId, options, quantity }) }}
            // Ask Seller opens the Buyer's one conversation with the Seller, its composer on this Product (WO-005, PR-005);
            // a Seller with a chatbot answers there first (Flow L). A guest signs in first and then arrives there.
            onAskSeller={() => {
              const seller = PRODUCTS[productId].seller
              const next: Screen = CHATBOTS[seller] ? 'chatbot' : 'conversation'
              setChat({ seller, context: { product: productId }, from: 'product' })
              requireSignIn('Sign in to chat with sellers', { screen: next }, () => setScreen(next))
            }}
          />
        )}
        {/* The Seller profile; 'seller-shop' is the same profile opened on its Products (PR-002). Message opens the general
            conversation with the Seller; a guest signs in first and then arrives there. */}
        {/* CRE-ATTR-01: a validated Seller ARRIVAL is recorded where the profile renders, once per visit, and only within a referral journey (direct visits: nothing). */}
        {(shown === 'seller' || shown === 'seller-shop') && referral && <ReferralTrack key={`arrival:${sellerId}`} context={referral} step={{ kind: 'SELLER_ARRIVED', seller_id: sellerId }} viewer={viewer} />}
        {(shown === 'seller' || shown === 'seller-shop') && (
          <SellerProfile
            sellerId={sellerId}
            at={at}
            tab={sellerTab}
            onTab={setSellerTab}
            following={follows.includes(sellerId)}
            sellerReviews={shownReviews({ kind: 'seller', seller: sellerId }, at, myReviews, entitlements)}
            onFollow={() => follow(sellerId, { screen: shown })}
            onMessage={() => {
              setChat({ seller: sellerId, context: GENERAL_CONTEXT, from: shown })
              requireSignIn('Sign in to chat with sellers', { screen: 'conversation' }, () => setScreen('conversation'))
            }}
            onShare={() => setDiscoverySheet({ kind: 'share', seller: sellerId })}
            onBack={() => goBack(sellerFrom)}
            onSearch={() => setScreen('search')}
            onPost={openPost}
            onProduct={openProduct}
          />
        )}
        {shown === 'search' && (
          <Search
            at={at}
            recent={recentSearches}
            viewer={discoverySignals}
            view={editorialView}
            onView={setEditorialView}
            onRemoveRecent={removeRecent}
            onClearRecent={clearRecent}
            onRemember={rememberSearch}
            query={query}
            setQuery={setQuery}
            tab={searchTab}
            setTab={setSearchTab}
            onProduct={id => { rememberSearch(); openProduct(id) }}
            onPost={id => { rememberSearch(); openPost(id) }}
            onSeller={id => { rememberSearch(); openSeller(id) }}
            onCreator={slug => { rememberSearch(); openCreator(slug) }}
            onPromotion={x => { rememberSearch(); openPromotion(x, 'SEARCH') }}
          />
        )}
        {shown === 'creator' && creators && (() => { const c = creatorBySlug(creators.state, creatorSlug); return c ? <ReferralTrack key={`profile:${creatorSlug}`} context={null} step={{ kind: 'PROFILE_VIEWED', creator_id: c.creator_id }} viewer={viewer} /> : null })()}
        {shown === 'promotion' && creators && (() => { const p = creators.state.promotions.find(x => x.public_slug === promotionSlug); return p ? <ReferralTrack key={`view:${promotionSlug}`} context={referral} step={{ kind: 'PROMOTION_VIEWED', promotion_id: p.promotion_id }} viewer={viewer} /> : null })()}
        {shown === 'creator' && (
          <CreatorProfileView
            slug={creatorSlug}
            following={creatorFollows.some(id => creators?.state.creators.find(c => c.creator_id === id)?.public_slug === creatorSlug)}
            onFollow={creator => followCreator(creator, { screen: 'creator' })}
            onBack={() => goBack('feed')}
            onShare={creator => setDiscoverySheet({ kind: 'share', creator: creator.public_slug })}
            onReport={t => reportCreator(t, { screen: 'creator' })}
            onPromotion={x => openPromotion(x, 'CREATOR_PROFILE')}
            onHome={() => goTab('home')}
            onSearch={() => goTab('shop')}
          />
        )}
        {shown === 'promotion' && (
          <PromotionDetailView
            key={promotionSlug}
            slug={promotionSlug}
            at={at}
            liked={promotionLikes.some(id => creators?.state.promotions.find(p => p.promotion_id === id)?.public_slug === promotionSlug)}
            saved={!!creators && isSaved(promotionSaveKey(creators.state.promotions.find(p => p.public_slug === promotionSlug)?.promotion_id ?? ''))}
            onLike={x => likePromotion(x, { screen: 'promotion' })}
            onSave={x => toggleSave(promotionSaveKey(x.promotion.promotion_id), { screen: 'promotion' })}
            onShare={x => setDiscoverySheet({ kind: 'share', promotion: x.promotion.public_slug })}
            onReport={t => reportCreator(t, { screen: 'promotion' })}
            onBack={() => goBack('feed')}
            onCreator={x => openCreator(x.creator.public_slug)}
            onProduct={(x, id) => { viaPromotion(x, { type: 'PRODUCT', id }); openProduct(id) }}
            onScene={(x, id) => { viaPromotion(x, { type: 'SCENE', id }); openPost(id) }}
            onSeller={(x, id) => { viaPromotion(x, { type: 'SELLER', id }); openSeller(id) }}
            onAskSeller={(x, seller) => {
              // The Seller's own chatbot (or conversation), exactly as from a Product: the Creator is never a chat party.
              const next: Screen = CHATBOTS[seller] ? 'chatbot' : 'conversation'
              setChat({ seller, context: GENERAL_CONTEXT, from: 'promotion' })
              requireSignIn('Sign in to chat with sellers', { screen: next }, () => { viaPromotion(x, { type: 'CHATBOT', id: seller }); setScreen(next) })
            }}
            onOutbound={(x, action) => { onReferral(referral, { kind: 'EXTERNAL_ACTION', promotion_id: x.promotion.promotion_id, action }, viewer) }}
            onHome={() => goTab('home')}
            onSearch={() => goTab('shop')}
          />
        )}
        {shown === 'saved' && <Saved collections={collections} at={at} onNew={() => setCollectionSheet({ kind: 'create' })} cartCount={cart.length} onCart={() => { if (carts[0]) setCartSeller(carts[0].seller); setScreen(carts.length > 1 || (carts.length === 0 && orphans.length > 0) ? 'multi-cart' : 'seller-cart') }} onCollection={id => { setCollectionId(id); setCollectionFrom('saved'); setScreen('collection') }} onProduct={openProduct} onPost={openPost} onPromotion={x => openPromotion(x, 'COLLECTION')} />}
        {shown === 'collection' && (() => { const current = collections.find(c => c.id === collectionId); return current ? <Collection key={current.id} collection={current} onBack={() => goBack(collectionFrom)} onMore={() => setCollectionSheet({ kind: 'menu', id: current.id })} onRemove={key => { setCollections(removeItem(collections, current.id, key)); setToast(`Removed from ${current.name}`) }} onProduct={openProduct} onPost={openPost} onPromotion={x => openPromotion(x, 'COLLECTION')} /> : <><Header title="Collection" onBack={() => goBack(collectionFrom)} /><p role="status" className="p-6 text-sm text-text-secondary">This Collection no longer exists.</p></> })()}
        {shown === 'seller-cart' && (
          <SellerCart
            seller={cartSeller}
            lines={carts.find(item => item.seller === cartSeller)?.lines ?? []}
            isAvailable={signedIn ? purchasable : null}
            availabilityOf={availabilityOf}
            held={openOrderFor(cartSeller)}
            onBack={() => goBack('product')}
            onAllCarts={() => setScreen('multi-cart')}
            onCheckout={() => startCheckout(cartSeller)}
            onQuantity={(line, quantity) => setCart(lines => lines.map(item => (sameLine(item, line) ? { ...item, quantity } : item)))}
            onAcceptPrice={line => setCart(lines => lines.map(item => (sameLine(item, line) ? { ...item, seen: unitPriceFor(item) } : item)))}
            problemOf={line => cartProblem(line, purchasable, visible)}
            onRemove={line => setCart(lines => lines.filter(item => !sameLine(item, line)))}
            orphans={orphans}
            fulfilmentNone={simulation ? null : fulfilmentOf(cartSeller, carts.find(item => item.seller === cartSeller)?.lines ?? []).none}
          />
        )}
        {shown === 'multi-cart' && <MultiCart orphans={orphans} onRemove={line => setCart(lines => lines.filter(item => !sameLine(item, line)))} carts={carts} first={cartSeller} isAvailable={signedIn ? purchasable : null} openOrderFor={openOrderFor} progress={progress} onBack={() => goBack('seller-cart')} onCheckout={startCheckout} />}
        {shown === 'cart-check' && <CartCheck unavailable={unavailable} availabilityOf={availabilityOf} afterSignIn={checkAfterSignIn} seller={checkoutSeller} sellerReady={checkoutLines.length > 0 && checkoutLines.every(line => purchasable(line.product))} onContinue={() => setScreen('checkout-coordinator')} onReview={seller => { setCartSeller(seller); setScreen('seller-cart') }} onAllCarts={() => setScreen('multi-cart')} />}
        {shown === 'checkout-coordinator' && <CheckoutCoordinator seller={checkoutSeller} lines={checkoutLines} others={carts.filter(item => item.seller !== checkoutSeller).map(item => item.seller)} onBack={() => setScreen('multi-cart')} onContinue={() => setScreen('seller-checkout')} />}
        {shown === 'seller-checkout' && <SellerCheckout at={at} seller={checkoutSeller} lines={checkoutLines} fulfilment={checkoutFulfilment} mode={checkoutMode} onMode={mode => setModeChoice(choices => ({ ...choices, [checkoutSeller]: mode }))} note={'note' in checkoutPlan ? checkoutPlan.note : undefined} onBack={() => setScreen('checkout-coordinator')} onPay={() => { setPayingRef(null); setScreen('payment-transition') }} />}
        {shown === 'payment-transition' && <PaymentTransition seller={retrying?.seller ?? checkoutSeller} amount={retrying?.totals.total ?? checkoutTotalsAt(checkoutSeller, checkoutLines, checkoutMode, at).total} retrying={retrying} onBack={() => { if (!retrying) return setScreen('seller-checkout'); setPayingRef(retrying.ref); setScreen('payment-failed') }} onContinue={openPayment} />}
        {shown === 'payment-processing' && payingOrder && <PaymentProcessing order={payingOrder} source={run ? run.test.label : 'Demo data'} outcome={scheduledOutcome(payingOrder, run?.test, payingOrder.attempts.length - 1)} onOutcome={resolvePayment} onChecking={() => setScreen('payment-checking')} />}
        {shown === 'payment-success' && payingOrder && <PaymentSuccess order={payingOrder} progress={progress} next={nextUp && SELLERS[nextUp.seller].name} onNext={() => nextUp && startCheckout(nextUp.seller)} onDone={() => { setActiveTab('orders'); setScreen('orders') }} />}
        {shown === 'payment-failed' && payingOrder && <PaymentFailed order={payingOrder} progress={progress} onRetry={() => retryPayment(payingOrder)} onCart={() => { setCartSeller(payingOrder.seller); setScreen('seller-cart') }} />}
        {shown === 'payment-checking' && <PaymentChecking onRefresh={() => setScreen('payment-processing')} onDone={resolvePayment} />}
        {/* FR-021: header, a growing scroll region and the non-shrinking bottom nav; the gate is centred in the region. */}
        {shown === 'simulation-only' && <><Header title={SIMULATION_TITLE(screen)} onBack={leaveGate} /><div data-gate-region className="flex min-h-0 flex-1 flex-col overflow-y-auto"><div className="my-auto"><SimulationGate title={SIMULATION_TITLE(screen)} compact>{screen === 'orders' || screen === 'purchased-products' ? 'Release 1 has no paid Orders: checkout is a preview, so nothing is purchased and there is nothing to track. Messages and notifications still work.' : undefined}</SimulationGate></div></div></>}
        {shown === 'orders' && <OrdersList at={at} onBack={gateFrom === 'feed' ? undefined : leaveGate} onOrder={openOrder} onChats={() => { setChatsFrom('orders'); setScreen('chats') }} onNotifications={() => { setNotificationsFrom('orders'); setScreen('notifications') }} initialOpen={notifiedOrder} />}
        {shown === 'order-detail' && <OrderDetail orderId={orderId} at={at} stage={orderStage} setStage={selectStage} onBack={() => setScreen('orders')} onDelegate={() => setScreen('delegated-recipient')} onScan={() => setScreen('qr-scanner')} onOtp={() => openCode('order-detail')} onCompleted={() => setScreen('completed')} onClaim={openClaim} onChat={() => openConversation({ seller: ORDERS[orderId].seller, context: { order: orderId }, from: 'order-detail' })} />}
        {shown === 'delegated-recipient' && <DelegatedRecipient handoff={finalHandoffAt(orderId, at)} onBack={() => setScreen('order-detail')} onSave={() => setScreen('order-detail')} />}
        {shown === 'qr-scanner' && <DeliveryScanner handoff={finalHandoffAt(orderId, at)} at={at} onBack={() => setScreen('order-detail')} onCamera={() => setScreen('qr-camera')} onOtp={() => openCode('qr-scanner')} onCompleted={() => setScreen('completed')} />}
        {shown === 'qr-camera' && <ScannerCamera handoff={finalHandoffAt(orderId, at)} onBack={() => setScreen('qr-scanner')} onScan={() => setScreen('qr-verifying')} onUnreadable={() => setScreen('qr-failed')} />}
        {shown === 'qr-verifying' && <QrVerifying handoff={finalHandoffAt(orderId, at)} onVerified={() => handoffVerified('QR')} />}
        {shown === 'qr-failed' && <ScanFailed handoff={finalHandoffAt(orderId, at)} at={at} onBack={() => setScreen('order-detail')} onRetry={() => setScreen('qr-camera')} onCode={() => openCode('qr-failed')} />}
        {shown === 'delivery-confirmed' && <DeliveryConfirmed handoff={finalHandoffAt(orderId, at)} at={at} method={handoffMethod} repeat={repeatScan} onContinue={() => setScreen('completed')} />}
        {shown === 'otp' && <OtpFallback handoff={finalHandoffAt(orderId, at)} at={at} onBack={() => setScreen(codeFrom)} onVerify={() => handoffVerified('OTP')} onCompleted={() => setScreen('completed')} />}
        {shown === 'completed' && <CompletedOrder orderId={orderId} at={at} onBack={() => setScreen('orders')} onReview={() => setScreen('review')} onClaim={openClaim} />}
        {/* Flow I: the Order's Review Grant gives its Product Reviews and Seller Review (PR-005); writing them is the
            documented review event, so the story moves to it. */}
        {shown === 'review' && <ReviewOrder orderId={orderId} onBack={() => setScreen('completed')} onSubmit={written => {
          const review = REVIEW_IDS.find(id => REVIEWS[id].order === orderId)
          if (review) advanceTo(REVIEWS[review].written)
          for (const { product, rating, text } of written) {
            const entitlement = entitlements.find(e => e.order === orderId && (product ? e.kind === 'product' && e.product === product : e.kind === 'seller'))
            if (entitlement) setMyReviews(reviews => ({ ...reviews, [entitlementKey(entitlement)]: { entitlement, rating, text, written: at } }))
          }
          setScreen('completed')
        }} />}
        {shown === 'claim-start' && <ClaimStart orderId={orderId} issue={claimIssue} setIssue={setClaimIssue} onBack={() => setScreen('order-detail')} onContinue={() => setScreen('claim-form')} />}
        {shown === 'claim-form' && <ClaimForm claimId={claimId} issue={claimIssue} onBack={() => setScreen('claim-start')} onSubmit={() => { if (claimId) advanceTo(claimSubmitted(claimId)); setScreen('claim-status') }} />}
        {shown === 'claim-status' && <ClaimStatus orderId={orderId} claimId={claimId} at={at} onDone={() => setScreen('order-detail')} />}
        {shown === 'chats' && <ChatList at={at} sent={sentMessages} onBack={() => goBack(chatsFrom)} onConversation={seller => openConversation({ seller, context: GENERAL_CONTEXT, from: 'chats' })} />}
        {(shown === 'conversation' || shown === 'chatbot') && <Conversation sellerId={chat.seller} startContext={chat.context} at={at} sent={sentMessages}
          onProduct={id => openProduct(id as ProductId)}
          onCart={() => { setCartSeller(chat.seller); setScreen('seller-cart') }}
          onBack={() => goBack(shown === 'chatbot' ? 'product' : chat.from)} />}
        {shown === 'notifications' && <Notifications at={at} onBack={() => goBack(notificationsFrom)} onOrder={openOrder} feed={feed} onOpen={openNotification} choices={notificationChoices} simulation={simulation} onSettings={() => setScreen('notification-settings')} />}
        {shown === 'you' && (
          <YouProfile
            at={at} name={displayName} area={savedArea} follows={follows} collections={collections} purchased={isLegacy ? purchased.length : simulation ? purchases.length : null}
            onSeller={openSeller} onMenu={() => setScreen('settings')} onAccount={chooseAccount}
            onPurchased={() => openGated('purchased-products', 'you')} onOrders={() => openGated('orders', 'you')}
            onFollowing={() => setScreen('following-list')}
            onCollection={id => { setCollectionId(id); setCollectionFrom('you'); setScreen('collection') }}
            onChats={() => { setChatsFrom('you'); setScreen('chats') }}
            onNotifications={() => { setNotificationsFrom('you'); setScreen('notifications') }}
            onCreator={() => setScreen('creator-application')}
            onCreatorMode={onCreatorMode}
          />
        )}
        {shown === 'creator-application' && <><Header title="Creator application" onBack={() => goBack('you')} /><CreatorApplication account={buyerAccount(BUYER)} name={displayName} handle={BUYERS[BUYER].handle ?? BUYER} /></>}
        {shown === 'settings' && <GeneralSettings onBack={() => goBack('you')} onOpen={next => { setDeleteFrom('settings'); setGateFrom('settings'); setScreen(next) }} onSignOut={signOut} />}
        {shown === 'following-list' && <FollowingList at={at} follows={follows} onBack={() => setScreen('you')} onSeller={openSeller} onUnfollow={seller => follow(seller, { screen: 'following-list' })} />}
        {shown === 'purchased-products' && !isLegacy && simState && (
          <DatasetPurchasedProducts
            sim={simState}
            groups={purchases}
            offerOf={currentOffer}
            onBack={() => goBack(gateFrom === 'feed' ? 'you' : gateFrom)}
            onProduct={id => openProduct(id as ProductId)}
            onBuyAgain={buyAgainGroup}
            onOrder={openPurchasedOrder}
          />
        )}
        {shown === 'purchased-products' && isLegacy && (
          <PurchasedProducts
            at={at}
            entries={purchased}
            purchasable={purchasable}
            availabilityOf={availabilityOf}
            entitlements={entitlements}
            mine={myReviews}
            onBack={() => goBack(gateFrom === 'feed' ? 'you' : gateFrom)}
            onProduct={openProduct}
            onBuyAgain={buyAgain}
            onReviews={productReviewsOf}
          />
        )}
        {shown === 'edit-profile' && <EditProfile name={displayName} area={savedArea} onPhone={e164 => { patchStored(() => ({ phone: e164 })); setToast('Phone number updated') }} onBack={() => goBack('settings')} onSave={edits => { patchStored(() => ({ profile: edits })); setToast('Profile updated'); goBack('settings') }} />}
        {shown === 'appearance' && <AppearanceSettings onBack={() => goBack('settings')} />}
        {shown === 'notification-settings' && (
          <NotificationSettings
            choices={notificationChoices}
            simulation={simulation}
            onChange={(setting, on) => patchStored(current => ({ notifications: { ...(current.notifications ?? {}), [setting]: on } }))}
            onInbox={() => { setNotificationsFrom('notification-settings'); setScreen('notifications') }}
            onBack={() => goBack('settings')}
          />
        )}
        {shown === 'privacy-security' && <PrivacySecurity onBack={() => goBack('settings')} onDelete={() => { setDeleteFrom('privacy-security'); setScreen('delete-account') }} />}
        {shown === 'help-support' && <HelpSupport onBack={() => goBack('settings')} onOrders={() => openGated('orders', 'help-support')} onChats={() => { setChatsFrom('help-support'); setScreen('chats') }} />}
        {shown === 'delete-account' && <DeleteAccount at={at} onBack={() => goBack(deleteFrom)} onDone={() => setScreen('you')} />}

        {showNav && (
          <BottomNav items={TABS} active={TAB_OF[screen] ?? activeTab} onSelect={k => goTab(k as TabKey)} />
        )}

        {/* Reviews (PR-005): a Product's are its Product Review and Seller Review; a Scene's are one Product Review tab per
            distinct tagged Product, in tag order, then the Seller Review. */}
        {(discoverySheet?.kind === 'reviews' || discoverySheet?.kind === 'product-reviews') && (() => {
          const scene = discoverySheet.kind === 'reviews'
          const post = SHOPPABLE_POSTS[postId]
          const product = PRODUCTS[productId]
          const tabs: ReviewTab[] = scene
            ? [...sceneReviewProducts(post.tags).map(id => ({ kind: 'product' as const, product: id })), { kind: 'seller', seller: post.seller }]
            : [{ kind: 'product', product: productId }, { kind: 'seller', seller: product.seller }]
          const selected = scene ? discoverySheet.product : undefined
          return (
            <ReviewsSheet
              label={`Reviews for ${scene ? post.title : product.name}`}
              subtitle={scene ? `${post.title} · ${SELLERS[post.seller].name}` : `${product.name} · ${SELLERS[product.seller].name}`}
              scene={scene}
              tabs={tabs}
              initial={Math.max(0, tabs.findIndex(tab => tab.kind === 'product' && tab.product === selected))}
              compose={discoverySheet.kind === 'product-reviews' ? discoverySheet.compose : undefined}
              at={at}
              signedIn={signedIn}
              entitlements={entitlements}
              mine={myReviews}
              onWrite={writeReview}
              onSignInToReport={signInToReportReview}
              onProduct={openProduct}
              onClose={() => setDiscoverySheet(null)}
            />
          )
        })()}
        {discoverySheet?.kind === 'product-more' && <ProductMoreSheet productId={productId} onClose={() => setDiscoverySheet(null)} onReport={() => { setDiscoverySheet(null); reportProduct() }} />}
        {discoverySheet?.kind === 'more' && (
          <MoreSheet
            postId={postId}
            notInterested={discoverySheet.channel === 'foryou'}
            onClose={() => setDiscoverySheet(null)}
            onNotInterested={() => { setDiscoverySheet(null); notInterested(postId) }}
            onHide={() => { setDiscoverySheet(null); hideScene(postId, { screen, tab: activeTab, channel: discoverySheet.channel }) }}
            onReport={() => { setDiscoverySheet(null); report(postId, { screen, tab: activeTab, channel: discoverySheet.channel }) }}
          />
        )}
        {/* Public browser: Share is the public link of the Scene or Product (copy, or the device's own share sheet). */}
        {discoverySheet?.kind === 'share' && (discoverySheet.creator || discoverySheet.promotion) && (() => {
          // CRE-DISCOVERY-01: a stable public link (public slug), in the ordinary Buyer as in the public browser (ADU-PROM-01 p.9).
          const promo = discoverySheet.promotion ? creators?.state.promotions.find(p => p.public_slug === discoverySheet.promotion) : undefined
          const title = discoverySheet.creator ? creators?.state.creators.find(c => c.public_slug === discoverySheet.creator)?.display_name : promo && creators ? creators.state.revisions.find(r => r.promotion_id === promo.promotion_id && r.revision_no === promo.current_revision)?.title : undefined
          return <PublicShareSheet title={title ?? 'this page'} url={publicUrl(discoverySheet.creator ? { surface: 'web', view: 'creator', id: discoverySheet.creator } : { surface: 'web', view: 'promotion', id: discoverySheet.promotion }, location)} onClose={() => setDiscoverySheet(null)} />
        })()}
        {pub && discoverySheet?.kind === 'share' && !discoverySheet.creator && !discoverySheet.promotion && (() => {
          const { product, seller } = discoverySheet
          const link: PublicLink = seller ? { surface: 'web', view: 'seller', seller } : product ? { surface: 'web', view: 'product', seller: PRODUCTS[product].seller, product } : { surface: 'web', view: 'scene', seller: SHOPPABLE_POSTS[postId].seller, scene: postId }
          return <PublicShareSheet title={seller ? SELLERS[seller].name : product ? PRODUCTS[product].name : SHOPPABLE_POSTS[postId].title} url={publicUrl(link, location)} onClose={() => setDiscoverySheet(null)} />
        })()}
        {!pub && discoverySheet?.kind === 'share' && !discoverySheet.creator && !discoverySheet.promotion && (discoverySheet.seller
          ? <ShareSheet title={SELLERS[discoverySheet.seller].name} sellerId={discoverySheet.seller} onClose={() => setDiscoverySheet(null)} />
          : discoverySheet.product
          ? <ShareSheet title={PRODUCTS[discoverySheet.product].name} sellerId={PRODUCTS[discoverySheet.product].seller} onClose={() => setDiscoverySheet(null)} />
          : <ShareSheet title={SHOPPABLE_POSTS[postId].title} sellerId={SHOPPABLE_POSTS[postId].seller} onClose={() => setDiscoverySheet(null)} />)}
        <Toast message={toast} action={toastAction?.label} onAction={() => { toastAction?.run(); setToastRaw(null); setToastAction(null) }} />
        {collectionSheet?.kind === 'save' && <SaveSheet itemKey={collectionSheet.key} collections={collections} onToggle={(id, on) => toggleIn(id, collectionSheet.key, on)} onNew={() => setCollectionSheet({ kind: 'create', then: collectionSheet.key })} onClose={() => setCollectionSheet(null)} />}
        {collectionSheet?.kind === 'create' && <CollectionNameSheet title="New collection" initial="" submitLabel="Create" onClose={() => setCollectionSheet(null)} onSubmit={name => { const r = createCollection(collections, name, collectionSheet.then ? [collectionSheet.then] : []); const problem = afterCollectionChange(r); if (!problem) setToast(`Created ${cleanName(name)}`); return problem }} />}
        {collectionSheet?.kind === 'menu' && collections.find(c => c.id === collectionSheet.id) && <CollectionMenuSheet collection={collections.find(c => c.id === collectionSheet.id)!} onClose={() => setCollectionSheet(null)} onRename={() => setCollectionSheet({ kind: 'rename', id: collectionSheet.id })} onDelete={() => setCollectionSheet({ kind: 'delete', id: collectionSheet.id })} />}
        {collectionSheet?.kind === 'rename' && collections.find(c => c.id === collectionSheet.id) && <CollectionNameSheet title="Rename collection" initial={collections.find(c => c.id === collectionSheet.id)!.name} submitLabel="Save name" onClose={() => setCollectionSheet(null)} onSubmit={name => afterCollectionChange(renameCollection(collections, collectionSheet.id, name))} />}
        {collectionSheet?.kind === 'delete' && collections.find(c => c.id === collectionSheet.id) && <CollectionDeleteSheet collection={collections.find(c => c.id === collectionSheet.id)!} onClose={() => setCollectionSheet(null)} onDelete={() => { const name = collections.find(c => c.id === collectionSheet.id)!.name; const problem = afterCollectionChange(removeCollection(collections, collectionSheet.id)); if (!problem) { setToast(`Deleted ${name}`); setScreen(collectionFrom === 'you' ? 'you' : 'saved') } }} />}
        {addedToCart && (
          <AddToCartConfirmation
            {...addedToCart}
            onClose={() => setAddedToCart(null)}
            onCart={() => { setAddedToCart(null); setScreen('seller-cart') }}
          />
        )}
        {creatorReport && signedIn && !pub && <CreatorReportSheet target={creatorReport} account={buyerAccount(BUYER)} onClose={() => setCreatorReport(null)} />}
        {reportOpen && (reportKind === 'product'
          ? <ReportSheet title="Report Product" subject={PRODUCTS[productId].name} onClose={() => setReportOpen(false)} />
          // The moderation case DEMO_DATA records for this Scene's report; a report on another Scene is transient.
          : <ReportSheet title="Report Scene" subject={SHOPPABLE_POSTS[postId].title} caseId={(Object.keys(MODERATION_CASES) as ModerationId[]).find(id => MODERATION_CASES[id].post === postId)} onClose={() => setReportOpen(false)} />)}
        {shown === 'feed' && storySeller && (() => {
          const group = authoredContent.mergeStoryGroups(storyGroupsAt(at)).find(g => g.seller === storySeller)
          return group && (
            <StoryViewer
              group={group}
              at={at}
              onClose={() => setStorySeller(null)}
              onProduct={id => { setStorySeller(null); openProduct(id) }}
              onPost={id => { setStorySeller(null); openPost(id) }}
              onAuthored={link => openAuthored(link)}
            />
          )
        })()}
        {signInPrompt && <SignInSheet title={signInPrompt.title} onSignIn={() => startSignIn(signInPrompt.intent)} onClose={() => setSignInPrompt(null)} />}
        {install !== null && <InstallPrompt message={install} onClose={() => setInstall(null)} />}
      </div>
  )

  // WEB-PARITY-01: the same app in a centred browser column (the phone's content width on a phone, up to 480 px on a wide screen), with no device frame,
  // status bar or prototype control. `buyer-public` shares the phone app's touch-size rules in index.css.
  if (pub) return (
    <PublicView.Provider value={true}>
      <div className="buyer-public-stage flex h-full justify-center bg-background" data-public-buyer data-public-screen={shown}>
        <div className="buyer-public relative flex h-full w-full max-w-[480px] flex-col overflow-hidden bg-surface shadow-[0_0_0_1px_var(--color-border)]">{body}<ToastSlot /></div>
      </div>
    </PublicView.Provider>
  )
  return (
    <PhoneFrame
      label={`05 — MOBILE BUYER · ${signedIn ? shortName(BUYERS[BUYER].name).toUpperCase() : 'GUEST'}`}
      clock={formatClockShort(at.at)}
      toolbar={
        <PrototypeSignInSwitch signedIn={signedIn} onGuest={toGuest} onSignedIn={switchSignedIn} account={signedIn ? BUYER : 'guest'} onAccount={chooseAccount}>
          <CheckoutTestControl active={run?.test ?? null} onLoad={loadTest} onReset={resetTest} />
          {creators && fyp && <ForYouExperimentSwitch on={fyp.on} onChange={fyp.set} />}
        </PrototypeSignInSwitch>
      }
    >
      {body}
    </PhoneFrame>
  )
}

/**
 * The initial welcome screen. AUTH-FIX-03 (FR-048): it shows the SAME background as the sign-in screens (the one preference chosen in Theme Lab or the
 * direct selector, src/theme/auth-background.ts), not a fixed photograph. The pictures already carry the ship or the wordmark, so no Adulis mark is drawn
 * over them. A dark picture keeps light text on a navy gradient; a light picture puts the text on the same local light panel as the sign-in form.
 */
function AppStart({ onExplore, onSignIn }: { onExplore: () => void; onSignIn: () => void }) {
  const { background, missing } = useAuthBackdrop()
  const light = background.tone === 'light'
  return (
    <div data-auth-screen data-welcome-screen data-auth-background={background.id} data-auth-tone={background.tone} data-auth-missing={missing ? '' : undefined} className="auth-maritime relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex h-13 flex-shrink-0 items-center justify-end px-4"><AuthBackgroundPicker /></div>
      <div className="min-h-0 flex-1" aria-hidden="true" />
      <div key={background.tone} className="flex-shrink-0 p-4 pb-6" style={light ? undefined : { paddingTop: 56, backgroundImage: 'linear-gradient(to top, rgba(10,25,48,.85) 60%, rgba(10,25,48,0))' }}>
        <div data-auth-panel className={light ? 'auth-panel' : undefined}>
          <MissingBackgroundNote missing={missing} />
          <h1 className="font-display text-4xl font-semibold leading-tight">Find what moves you.</h1>
          <p className="mt-3 text-sm leading-relaxed" style={{ color: 'var(--color-text-secondary)' }}>
            Discover products, explore inspiring scenes and connect with the businesses behind them.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <Button size="lg" onClick={onExplore} style={{ width: '100%' }}>Explore as guest</Button>
            <Button key={background.tone} size="lg" variant="tertiary" onClick={onSignIn} style={{ width: '100%', ...(light ? {} : { background: 'rgba(255,255,255,.14)', color: 'white', borderColor: 'rgba(255,255,255,.35)' }) }}>Sign in</Button>
          </div>
          <p className="mt-4 text-center text-xs" style={{ color: 'var(--color-text-muted)' }}>No account needed to browse</p>
        </div>
      </div>
    </div>
  )
}

/** The selected sign-in / welcome background and whether its file failed to load (shared by AppStart and AuthScreen). */
function useAuthBackdrop() {
  const background = authBackground(useThemeLab().authBackground)
  const [missing, setMissing] = useState<string>()
  useEffect(() => {
    const probe = new Image()
    probe.onerror = () => setMissing(background.url)
    probe.src = background.url
    return () => { probe.onerror = null }
  }, [background.url])
  return { background, missing: missing === background.url }
}

/** Prototype-only diagnostic: the file is missing, the brand navy is shown instead. */
function MissingBackgroundNote({ missing }: { missing: boolean }) {
  return missing ? <p role="status" data-auth-missing-note className="mb-3 rounded-md px-2 py-1 text-[11px] leading-snug" style={{ background: 'rgba(255,255,255,.9)', color: '#7a1f1f' }}>Prototype only: the selected background file could not be loaded, so the brand navy is shown.</p> : null
}

/**
 * AUTH-FIX-03: a small prototype testing control (top right of the welcome and sign-in screens) that opens the same three choices as Theme Lab.
 * It reads and writes the one preference through chooseAuthBackground; there is no second registry. Never shown in the public browser Buyer.
 */
function AuthBackgroundPicker() {
  const pub = useContext(PublicView)
  const { authBackground: selected, chooseAuthBackground } = useThemeLab()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const dismiss = () => { setOpen(false); trigger.current?.focus() }
  useEffect(() => {
    if (!open) return
    close.current?.focus()
    // Document level: the focused control (e.g. a Reset that just became disabled) may no longer be inside the sheet.
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); trigger.current?.focus() } }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])
  if (pub) return null
  return (
    <>
      <button ref={trigger} type="button" data-auth-picker-button aria-label="Sign-in background (prototype testing)" aria-expanded={open} onClick={() => setOpen(true)} className="auth-picker-button flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-base"><span aria-hidden="true">▣</span></button>
      {open && (
        <div className="absolute inset-0 z-30 flex flex-col justify-end" style={{ background: 'rgba(10,25,48,.45)', color: '#111111' }}>
          <div role="dialog" aria-label="Sign-in background" data-auth-picker className="rounded-t-3xl bg-white p-4 pb-6" style={{ ['--adulis-focus-ring' as string]: '#2856c1' }}>
            <div className="flex items-center justify-between gap-2">
              <div className="font-display text-base font-semibold">Sign-in background <span className="text-[11px] font-normal" style={{ color: '#596170' }}>· prototype testing</span></div>
              <button ref={close} type="button" onClick={dismiss} className="h-11 rounded-md px-3 text-sm font-semibold" style={{ border: '1px solid #7e8494' }}>Close</button>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {AUTH_BACKGROUNDS.map(option => (
                <label key={option.id} data-auth-picker-choice={option.id} data-selected={option.id === selected ? '' : undefined} className="flex cursor-pointer flex-col gap-1.5 rounded-lg p-1.5 text-xs leading-tight" style={{ border: option.id === selected ? '2px solid #111111' : '1px solid #7e8494' }}>
                  <img src={option.url} alt={option.name + ' preview'} className="block w-full rounded-md object-cover" style={{ aspectRatio: '941 / 1672', background: '#193449' }} />
                  <span className="flex items-start gap-1">
                    <input type="radio" name="auth-picker" value={option.id} checked={option.id === selected} onChange={() => chooseAuthBackground(option.id)} />
                    <span className="min-w-0">{option.name}</span>
                  </span>
                  {option.id === selected && <span className="font-semibold">✓ Selected</span>}
                </label>
              ))}
            </div>
            <button type="button" onClick={() => chooseAuthBackground(DEFAULT_AUTH_BACKGROUND)} disabled={selected === DEFAULT_AUTH_BACKGROUND} className="mt-3 h-11 w-full rounded-md text-sm font-semibold disabled:opacity-50" style={{ border: '1px solid #7e8494' }}>Reset to {authBackground(DEFAULT_AUTH_BACKGROUND).name}</button>
          </div>
        </div>
      )}
    </>
  )
}

/**
 * The prototype-only controls above the Buyer phone (specification §2, §61): the switch between the guest and signed-in
 * Buyer states (WO-003), and the controls after it under the same label (the Checkout test control, WO-006).
 */
function PrototypeSignInSwitch({ signedIn, onGuest, onSignedIn, account, onAccount, children }: { signedIn: boolean; onGuest: () => void; onSignedIn: () => void; account: string; onAccount: (value: string) => void; children?: ReactNode }) {
  const option = (active: boolean) => `rounded-md px-3 py-1.5 text-xs font-semibold ${active ? 'bg-brand text-on-brand' : 'text-text-secondary'}`
  return (
    <div className="prototype-switch mb-3 flex max-w-full flex-wrap items-center justify-center gap-2" role="group" aria-label="Prototype navigation, not production UI">
      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-text-muted">PROTOTYPE NAVIGATION — NOT PRODUCTION UI</span>
      <span className="inline-flex rounded-lg border border-border bg-surface p-0.5" role="group" aria-label="Buyer sign-in state">
        <button onClick={onGuest} aria-pressed={!signedIn} className={option(!signedIn)}>Guest</button>
        <button onClick={onSignedIn} aria-pressed={signedIn} className={option(signedIn)}>Signed in</button>
      </span>
      {!isLegacy && <AccountSelect value={account} onChange={onAccount} label="Buyer account (prototype)" />}
      {children}
    </div>
  )
}

/**
 * The prototype-only Checkout test control (WO-006 requirement 23): it loads a session-only Checkout test run or resets
 * it. It is never a Buyer feature. Loading waits for Load, so choosing a run never changes the screen by itself.
 */
function CheckoutTestControl({ active, onLoad, onReset }: { active: CheckoutTest | null; onLoad: (id: CheckoutTestId) => void; onReset: () => void }) {
  const [chosen, setChosen] = useState<CheckoutTestId | ''>('')
  // What a screen reader hears after Load or Reset: the phone's content changes without moving focus.
  const [announced, setAnnounced] = useState('')
  // Compact enough to share one row at phone widths: "B3 · Order 2 payment fails" for Scenario B3's failure run.
  const control = 'rounded-lg border border-border bg-surface px-2 py-1.5 text-xs font-semibold text-text-secondary disabled:opacity-50'
  const load = () => {
    const test = CHECKOUT_TESTS.find(item => item.id === chosen)
    if (!test) return
    onLoad(test.id)
    setAnnounced(`Checkout test run loaded: ${test.label}`)
  }
  return (
    <span className="inline-flex flex-wrap items-center justify-center gap-1" role="group" aria-label="Checkout test runs">
      <select aria-label="Checkout test run" value={chosen} onChange={e => setChosen(e.target.value as CheckoutTestId)} className={control}>
        <option value="" disabled>Checkout test…</option>
        {CHECKOUT_TESTS.map(test => <option key={test.id} value={test.id}>{test.label.replace(/^Scenario /, '')}</option>)}
      </select>
      <button onClick={load} disabled={!chosen} className={control}>Load</button>
      <button onClick={() => { onReset(); setAnnounced('Checkout test run reset') }} disabled={!active} aria-label="Reset test" className={control}>Reset</button>
      <span className="sr-only" aria-live="polite">{announced}</span>
    </span>
  )
}

/** Inside the phone while a Checkout test run is loaded: everything in it is session-only prototype test state. */
function TestRunBanner({ label }: { label: string }) {
  return <div className="flex-shrink-0 border-b border-border bg-surface-raised px-4 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-text-muted">Prototype test · {label}</div>
}

/** What a guest sees on an account-bound screen: the sign-in requirement, never the signed-in Buyer's data (rules 3.2–3.7). */
function SignInRequired({ title, message, onSignIn }: { title: string; message: string; onSignIn: () => void }) {
  return (
    <>
      <Header title={title} />
      {/* FR-021: a growing scroll region between the header and the bottom nav; the content is centred in it and never clipped. */}
      <div data-gate-region className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-8 text-center">
        <div className="my-auto flex flex-col items-center py-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-raised text-text-muted"><IconUser size={24} /></span>
          <div className="mt-4 font-display text-xl font-semibold">{message}</div>
          <Button onClick={onSignIn} style={{ marginTop: 20 }}>Sign in / Create account</Button>
        </div>
      </div>
    </>
  )
}

/** The sign-in requirement for an account-bound action: nothing happens until the guest signs in (rules 3.5, 3.7, 3.9). */
function SignInSheet({ title, onSignIn, onClose }: { title: string; onSignIn: () => void; onClose: () => void }) {
  // Keyboard use (§57): focus starts on the sheet's action and Escape closes it, as in the library overlays. Dismissing
  // the sheet returns focus to the control that asked for sign-in.
  const [trigger] = useState(() => document.activeElement)
  const dismiss = () => {
    onClose()
    if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
  }
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') dismiss() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  return (
    <div onClick={dismiss} className="absolute inset-0 z-50 flex flex-col justify-end bg-black/45" role="presentation">
      <div onClick={e => e.stopPropagation()} className="rounded-t-3xl bg-surface px-5 pb-7 pt-3 shadow-xl" role="dialog" aria-modal="true" aria-labelledby="sign-in-sheet-title">
        <div className="mx-auto mb-5 h-1 w-9 rounded-full bg-border-strong" />
        <div className="flex items-center justify-between"><div id="sign-in-sheet-title" className="font-display text-xl font-semibold">{title}</div><IconButton label="Close" onClick={dismiss}>×</IconButton></div>
        <p className="mt-1 text-sm text-text-muted">Use your phone number to sign in or create an account.</p>
        <Button size="lg" autoFocus onClick={onSignIn} style={{ width: '100%', marginTop: 20 }}>Sign in / Create account</Button>
        <Button size="lg" variant="tertiary" onClick={dismiss} style={{ width: '100%', marginTop: 8 }}>Not now</Button>
      </div>
    </div>
  )
}

const PHONE_DIGITS = 9

/**
 * The shared ordinary-Account sign-in surface (PRESENTATION-001): the selected sign-in background (AUTH-STYLE-02; Theme Lab, default Maritime
 * Wave), a transparent top bar and a pinned action. A light background puts the form on a local light panel (index.css `[data-auth-tone=light]`);
 * a file that fails to load marks the screen `data-auth-missing`, which keeps the navy fallback readable.
 */
function AuthScreen({ onBack, children, footer }: { onBack: () => void; children: ReactNode; footer: ReactNode }) {
  const { background, missing } = useAuthBackdrop()
  return (
    <div data-auth-screen data-auth-background={background.id} data-auth-tone={background.tone} data-auth-missing={missing ? '' : undefined} className="auth-maritime relative flex min-h-0 flex-1 flex-col">
      <div className="flex h-13 flex-shrink-0 items-center gap-3 px-4">
        <IconButton label="Back" onClick={onBack} dark>‹</IconButton>
        {/* The retail pictures carry the ship or the wordmark themselves: the Adulis name is spoken, not repeated on screen. */}
        <div className="flex-1 truncate font-display text-lg font-semibold"><span className="sr-only">Adulis: </span>Sign in</div>
        <AuthBackgroundPicker />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5"><div data-auth-panel className="auth-panel"><MissingBackgroundNote missing={missing} />{children}</div></div>
      <div className="flex-shrink-0 p-4 pb-6">{footer}</div>
    </div>
  )
}

/** Prototype sign-in, step 1: phone number, then Continue (specification §12). Sign in and Create account share it. */
function SignInPhone({ phone, setPhone, onBack, onContinue }: { phone: string; setPhone: (value: string) => void; onBack: () => void; onContinue: () => void }) {
  const [error, setError] = useState<string>()
  const digits = phone.replace(/\D/g, '')
  return (
    <AuthScreen onBack={onBack} footer={<Button size="lg" variant="emphasis" onClick={() => (digits.length === PHONE_DIGITS ? onContinue() : setError('Enter a complete phone number.'))} style={{ width: '100%' }}>Continue</Button>}>
      <div>
        <div className="font-display text-2xl font-semibold">Sign in / Create account</div>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">Enter your phone number. We’ll send a {GUEST_STATE.otpDigits}-digit code to continue.</p>
        <div className="mt-6">
          <PhoneInput
            label="Phone number"
            value={phone}
            onChange={value => { setPhone(value.replace(/[^\d ]/g, '').slice(0, PHONE_DIGITS + 4)); setError(undefined) }}
            error={error}
          />
        </div>
      </div>
    </AuthScreen>
  )
}

/** Prototype sign-in, step 2: the 6-digit account sign-in code. It isn't a handoff OTP (specification §12, §19). */
function SignInCode({ phone, code, setCode, onBack, onVerify }: { phone: string; code: string; setCode: (value: string) => void; onBack: () => void; onVerify: () => void }) {
  const [error, setError] = useState<string>()
  const digits = GUEST_STATE.otpDigits
  return (
    <AuthScreen onBack={onBack} footer={<Button size="lg" variant="emphasis" onClick={() => (code.length === digits ? onVerify() : setError(`Enter all ${digits} digits.`))} style={{ width: '100%' }}>Sign in</Button>}>
      <div>
        <div className="font-display text-2xl font-semibold">Enter the {digits}-digit code</div>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">We sent a sign-in code to {phone.trim()}.</p>
        <div className="mt-6">
          <TextInput
            label={`${digits}-digit sign-in code`}
            value={code}
            onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, digits)); setError(undefined) }}
            placeholder={'0'.repeat(digits)}
            inputMode="numeric"
            autoComplete="one-time-code"
            error={error}
          />
        </div>
        <div className="mt-5 rounded-xl bg-surface-raised p-3 text-xs leading-relaxed text-text-secondary"><span className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-text-muted">Prototype</span>No code is sent. Any {digits} digits sign in to the demo Buyer account.</div>
      </div>
    </AuthScreen>
  )
}

/**
 * Before Checkout continues (after sign-in, or as a checkout starts): what changed in the Cart, so nothing invalid is
 * ordered silently (rule 3.11; WO-006 requirement 24).
 */
function CartCheck({ unavailable, availabilityOf, afterSignIn, seller, sellerReady, onContinue, onReview, onAllCarts }: {
  unavailable: readonly CartLine[]; availabilityOf: (id: ProductId) => string; afterSignIn: boolean; seller: SellerId; sellerReady: boolean
  onContinue: () => void; onReview: (seller: SellerId) => void; onAllCarts: () => void
}) {
  return (
    <>
      <Header title="Cart check" />
      <div className="flex-1 overflow-y-auto p-5">
        <div role="alert">
          <div className="font-display text-2xl font-semibold">Some items are no longer available</div>
          <p className="mt-2 text-sm leading-relaxed text-text-secondary">We checked your cart {afterSignIn ? 'after you signed in' : 'before checkout'}. No Seller Order was created.</p>
        </div>
        <div className="mt-5 flex flex-col gap-3">
          {unavailable.map(line => (
            <div key={`${line.product}-${line.options.join('-')}`} className="flex gap-3 rounded-xl border border-danger/20 bg-danger-bg p-3">
              <Placeholder label={lineName(line)} photo={line.product in PRODUCTS ? livePhoto(line.product) : undefined} className="h-16 w-14 rounded-lg" />
              <span className="flex-1">
                <span className="block text-sm font-semibold">{lineName(line)}</span>
                <span className="mt-1 block text-xs text-text-muted">{(() => { const s = lineSeller(line); return s ? SELLERS[s].name : 'Seller unavailable' })()} · {[lineOptions(line), `Quantity ${line.quantity}`].filter(Boolean).join(' · ')}</span>
                <span className="mt-1 block text-xs font-semibold text-danger">{availabilityOf(line.product)}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2 border-t border-border p-4 pb-6">
        {sellerReady
          ? <><Button size="lg" onClick={onContinue}>Continue to {SELLERS[seller].name} checkout</Button><Button size="lg" variant="tertiary" onClick={onAllCarts}>Review your carts</Button></>
          : <Button size="lg" onClick={() => onReview(seller)}>Review {SELLERS[seller].name} cart</Button>}
      </div>
    </>
  )
}

/** A Buyer account's label in the prototype selector: the name and where they are. */
const accountLabel = (id: BuyerId) => { const b = BUYERS[id]; return `${b.name} · ${[b.deliveryArea, b.city].filter(Boolean).join(', ')}` }
// STAB-002: the fixture Creator Accounts' minimal Buyer identities (no purchases), listed apart from the eleven marketplace Buyers.
const CREATOR_ACCOUNT_OPTIONS = CREATOR_ACCOUNT_BUYER_IDS.map(id => ({ id, label: `${BUYERS[id as BuyerId].name} · Creator Account` }))

/** The prototype's Buyer account selector (DEMO-003): Guest and the eleven demo Buyers. Switching changes who is signed in and everything that is theirs. */
function AccountSelect({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-secondary">
      <span>Account</span>
      <select aria-label={label} value={value} onChange={event => onChange(event.target.value)} className="h-8 max-w-[11rem] rounded-md border border-border bg-surface px-2 text-xs font-semibold text-text-primary">
        <option value="guest">Guest</option>
        {BUYER_IDS.map(id => <option key={id} value={id}>{accountLabel(id)}</option>)}
        {CREATOR_ACCOUNT_OPTIONS.length > 0 && <optgroup label="Creator fixture Accounts (no purchases)">{CREATOR_ACCOUNT_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}</optgroup>}
      </select>
    </label>
  )
}

/**
 * The signed-in Buyer's profile (BUYER-011): who they are (name, handle, place, joined date, initials in place of a photo), how many Sellers they follow
 * (opens the Following list) and their private Collections, then shortcuts to Orders, Purchased Products, Messages and Notifications. Its ••• opens the
 * account menu (PR-006). The marketplace dataset adds the prototype's account selector.
 */
function YouProfile({ at, name, area, follows, collections, purchased, onSeller, onMenu, onAccount, onPurchased, onOrders, onFollowing, onCollection, onChats, onNotifications, onCreator, onCreatorMode }: {
  at: Moment; name: string; area: string | null; follows: readonly SellerId[]; collections: readonly BuyerCollection[]
  /** How many Products the Buyer bought, or null in the Current MVP, which has no purchases to count. */
  purchased: number | null
  onSeller: (id: SellerId) => void; onMenu: () => void; onAccount: (value: string) => void; onPurchased: () => void; onOrders: () => void
  onFollowing: () => void; onCollection: (id: string) => void; onChats: () => void; onNotifications: () => void; onCreator: () => void; onCreatorMode?: () => void
}) {
  const BUYER = useBuyer()
  const creatorState = useCreatorEntry(buyerAccount(BUYER)) // undefined on the legacy dataset: no Creator entry
  const creatorMode = useCreatorModeAvailable(buyerAccount(BUYER))
  const buyer = BUYERS[BUYER]
  const place = buyer.city ? [buyer.deliveryArea, buyer.city].filter(Boolean).join(', ') : ''
  const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`
  return (
    <>
      <Header title="You" trailing={<IconButton label="Account and settings" onClick={onMenu}>•••</IconButton>} />
      <div className="flex-1 overflow-y-auto p-5">
        <div className="flex items-center gap-4">
          <span className="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-2xl bg-brand-muted font-display text-xl font-bold text-brand-dark"><Pic src={portraitUrl(BUYER)} alt={`${name}, profile photo`}>{initials(name)}</Pic></span>
          <span className="min-w-0">
            <span className="block break-words font-display text-2xl font-semibold">{name}</span>
            <span className="block text-sm text-text-muted">{buyer.handle ?? buyer.phoneMasked ?? '—'}</span>
            {place && <span className="block text-xs text-text-muted">{place}</span>}
            {buyer.joined && <span className="block text-xs text-text-muted">Joined {formatDate(buyer.joined)}</span>}
          </span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button onClick={onFollowing} aria-label={`Following, ${count(follows.length, 'Seller')}`} className={`rounded-xl bg-surface-raised px-4 py-3 text-left ${ROW_TARGET}`}>
            <span className="block font-display text-xl font-semibold text-text-primary">{follows.length}</span><span className="block text-xs text-text-muted">Following ›</span>
          </button>
          <div className={`rounded-xl bg-surface-raised px-4 py-3 ${ROW_TARGET}`}><span className="block font-display text-xl font-semibold text-text-primary">{collections.length}</span><span className="block text-xs text-text-muted">Collections</span></div>
        </div>
        <SectionLabel>Profile</SectionLabel>
        <div className="rounded-xl bg-surface-raised p-4">
          <PriceRow label="Market" value={MARKET.country} />
          <PriceRow label="Saved discovery area" value={area ?? '—'} />
        </div>
        <SectionLabel>Collections</SectionLabel>
        <div className="flex flex-col gap-2">
          {collections.map(c => <MenuRow key={c.id} label={c.name} detail={`${count(c.items.length, 'item')} · Private`} onClick={() => onCollection(c.id)} />)}
        </div>
        <SectionLabel>Purchases</SectionLabel>
        <div className="flex flex-col gap-2">
          <MenuRow label="Orders" detail="Your Seller Orders" onClick={onOrders} />
          <MenuRow label="Purchased Products" detail={purchased === null ? 'Buy again' : `Buy again · ${count(purchased, 'Product')}`} onClick={onPurchased} />
        </div>
        <SectionLabel>Messages</SectionLabel>
        <div className="flex flex-col gap-2">
          <MenuRow label="Messages" detail="Your conversations with Sellers" onClick={onChats} />
          <MenuRow label="Notifications" onClick={onNotifications} />
        </div>
        <SectionLabel>Following</SectionLabel>
        <div className="flex flex-col gap-2">
          {follows.length === 0 && <p className="text-sm text-text-muted">You aren't following any Sellers yet.</p>}
          {follows.slice(0, 3).map(id => <SellerRow key={id} sellerId={id} at={at} onClick={() => onSeller(id)} />)}
          {follows.length > 3 && <button onClick={onFollowing} className={`rounded-xl px-4 py-2 text-left text-xs font-semibold text-brand-text ${ROW_TARGET}`}>View all {follows.length} Sellers you follow</button>}
        </div>
        {creatorState !== undefined && (
          <>
            <SectionLabel>Creator</SectionLabel>
            {/* CRE-MOBILE-01: the mode switch stays in the existing account experience (ADU-CRE-01 p.6); offered only to an approved or suspended Creator. */}
            {creatorMode && onCreatorMode && <div data-mode-switch="creator" className="mb-2"><MenuRow label="Switch to Creator mode" detail="Same Account · manage your Creator profile and Promotions" onClick={onCreatorMode} /></div>}
            <div data-creator-entry={creatorState ?? 'none'}><MenuRow label={creatorState === null ? 'Apply to become a Creator' : 'Creator application'} detail={creatorState ?? 'Recommend Sellers to your TikTok or Instagram audience'} onClick={onCreator} /></div>
          </>
        )}
        {!isLegacy && (
          <>
            <SectionLabel>Prototype account</SectionLabel>
            <div className="rounded-xl bg-surface-raised p-4">
              <AccountSelect value={BUYER} onChange={onAccount} label="Switch Buyer account" />
              <p className="mt-2 text-xs leading-relaxed text-text-muted">Each demo account keeps its own Cart, Saves, follows and messages. Choose Guest to see the app with no account.</p>
            </div>
          </>
        )}
      </div>
    </>
  )
}

/** The Sellers the Buyer follows (BUYER-011). Unfollow here is the same follow state Home, Scene cards and the Seller page use. */
function FollowingList({ at, follows, onBack, onSeller, onUnfollow }: { at: Moment; follows: readonly SellerId[]; onBack: () => void; onSeller: (id: SellerId) => void; onUnfollow: (id: SellerId) => void }) {
  return (
    <>
      <Header title="Following" onBack={onBack} />
      <div className="flex-1 overflow-y-auto p-4">
        <p className="text-sm leading-relaxed text-text-secondary">{follows.length} Seller{follows.length === 1 ? '' : 's'} you follow. Unfollowing here also changes Home and the Seller's page.</p>
        {follows.length === 0 ? (
          <div className="py-10 text-center">
            <div className="text-sm font-semibold text-text-primary">You aren't following any Sellers yet</div>
            <p className="mt-1 text-xs text-text-muted">Follow a Seller from a Scene or the Seller's page and it appears here.</p>
          </div>
        ) : (
          <ul aria-label="Followed Sellers" className="mt-4 flex flex-col gap-2">
            {follows.map(id => {
              const seller = SELLERS[id]
              return (
                <li key={id} className="flex items-center gap-2 rounded-xl bg-surface-raised p-2">
                  <button onClick={() => onSeller(id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-brand-muted font-bold text-brand-dark"><Pic src={liveSellerLogo(id)}>{initials(seller.name)}</Pic></span>
                    <span className="min-w-0"><span className="block truncate text-sm font-semibold">{seller.name}</span><span className="block truncate text-xs text-text-muted">{seller.category} · {trustLabel(trustAt(id, at))}</span></span>
                  </button>
                  <Button size="sm" variant="secondary" aria-label={`Unfollow ${seller.name}`} onClick={() => onUnfollow(id)}>Unfollow</Button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </>
  )
}

// The account screens' rows keep a 44 px touch height at every width, not only where the phone-width rule applies.
const ROW_TARGET = 'min-h-11'

/** One labelled row leading to an account screen or action: text first, never an icon alone. */
function MenuRow({ label, detail, danger, autoFocus, onClick }: { label: string; detail?: string; danger?: boolean; autoFocus?: boolean; onClick: () => void }) {
  return (
    <button autoFocus={autoFocus} onClick={onClick} className={`flex w-full items-center gap-3 rounded-xl bg-surface-raised px-4 py-3 text-left ${ROW_TARGET}`}>
      <span className="min-w-0 flex-1">
        <span className={`block text-sm font-semibold ${danger ? 'text-danger' : 'text-text-primary'}`}>{label}</span>
        {detail && <span className="block text-xs text-text-muted">{detail}</span>}
      </span>
      <IconChevronRight size={16} />
    </button>
  )
}

// The account menu (PR-006), grouped as the You tab's settings are: Purchases, Profile, Preferences and Account. Every
// item is a screen of its own; Sign Out follows the Account group.
const ACCOUNT_MENU: { group: string; items: { screen: SettingsScreen; label: string; detail?: string }[] }[] = [
  { group: 'Purchases', items: [{ screen: 'purchased-products', label: 'Purchased Products', detail: 'Buy again' }] },
  { group: 'Profile', items: [{ screen: 'edit-profile', label: 'Edit Profile' }] },
  { group: 'Preferences', items: [{ screen: 'appearance', label: 'Appearance', detail: 'Light' }, { screen: 'notification-settings', label: 'Notifications' }] },
  { group: 'Account', items: [{ screen: 'privacy-security', label: 'Privacy & Security' }, { screen: 'help-support', label: 'Help & Support' }, { screen: 'delete-account', label: 'Delete Account' }] },
]

/** General Settings (FR-022, was PR-006's ••• sheet): a screen of its own under You, so each setting's Back returns here, and Back from here returns to You. */
function GeneralSettings({ onBack, onOpen, onSignOut }: { onBack: () => void; onOpen: (screen: SettingsScreen) => void; onSignOut: () => void }) {
  return (
    <>
      <Header title="General Settings" onBack={onBack} />
      <div data-general-settings className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
        {ACCOUNT_MENU.map(({ group, items }) => (
          <div key={group} role="group" aria-label={group}>
            <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-text-muted">{group}</div>
            <div className="flex flex-col gap-1.5">
              {items.map(item => <MenuRow key={item.screen} label={item.label} detail={item.detail} danger={item.screen === 'delete-account'} onClick={() => onOpen(item.screen)} />)}
              {group === 'Account' && (
                <button onClick={onSignOut} className={`w-full rounded-xl bg-surface-raised px-4 py-3 text-left ${ROW_TARGET}`}><span className="block text-sm font-semibold text-text-primary">Sign Out</span></button>
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

/** A purchased Product's Review, through PR-005's entitlements: one still to write, or Maya's own to view and edit. */
function purchaseReview(product: ProductId, entitlements: readonly ReviewEntitlement[], mine: Partial<Record<string, SessionReview>>): { write?: ReviewEntitlement } | null {
  const held = entitlements.filter(e => e.kind === 'product' && e.product === product)
  const write = held.find(e => !e.review && !mine[entitlementKey(e)])
  return write ? { write } : held.length ? {} : null
}

/**
 * Purchased Products (PR-006): the Products Maya bought, derived from her completed Orders (purchasedProductsAt), one
 * entry per Product with its latest purchase. Orders stay the place for transactions and fulfilment, and Saved stays
 * separate: buying a Product doesn't save it. The price and availability shown are today's. Buy Again appears only
 * while the Product can be bought, and opens it to choose afresh; an unavailable Product keeps its entry and opens
 * without it. A Product no longer listed keeps its purchase, with nothing current claimed for it.
 */
function PurchasedProducts({ at, entries, purchasable, availabilityOf, entitlements, mine, onBack, onProduct, onBuyAgain, onReviews }: {
  at: Moment; entries: readonly PurchasedProduct[]
  purchasable: (id: ProductId) => boolean; availabilityOf: (id: ProductId) => string
  entitlements: readonly ReviewEntitlement[]; mine: Partial<Record<string, SessionReview>>
  onBack: () => void; onProduct: (id: ProductId) => void; onBuyAgain: (entry: PurchasedProduct) => void
  onReviews: (product: ProductId, compose?: ReviewEntitlement) => void
}) {
  return (
    <>
      <Header title="Purchased Products" onBack={onBack} />
      <div className="flex-1 overflow-y-auto p-4">
        <p className="text-sm leading-relaxed text-text-secondary">Products from your completed Orders. Buying again uses today's price and availability.</p>
        {entries.length === 0 ? (
          <div className="py-10 text-center">
            <div className="text-sm font-semibold text-text-primary">No purchased Products yet</div>
            <p className="mt-1 text-xs text-text-muted">Products appear here once an Order is completed.</p>
          </div>
        ) : (
          <ul aria-label="Purchased Products" className="mt-4 flex flex-col gap-3">
            {entries.map(entry => {
              const product = PRODUCTS[entry.product]
              const [last] = entry.purchases
              const variant = lineOptions(last.line)
              const listed = isBuyerVisibleAt(entry.product, at)
              const availability = availabilityOf(entry.product)
              const canBuy = listed && purchasable(entry.product)
              const review = purchaseReview(entry.product, entitlements, mine)
              const details = (
                <>
                  <Placeholder label={product.name} className="h-20 w-20 flex-shrink-0 rounded-lg" />
                  <span className="min-w-0 flex-1 py-0.5">
                    <span className="block text-sm font-semibold">{product.name}</span>
                    <span className="block text-xs text-text-muted">{SELLERS[entry.seller].name}</span>
                    <span className="mt-1 block text-xs text-text-secondary">
                      {entry.purchases.length > 1 ? `Bought ${entry.purchases.length} times, last on ${formatDate(last.bought)}` : `Bought ${formatDate(last.bought)}`}{variant && ` · ${variant}`}
                    </span>
                    {listed ? (
                      <span className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-sm font-bold text-brand-text"><InlinePrice productId={entry.product} /></span>
                        <span className={`text-xs font-semibold ${availability === 'Available' ? 'text-success' : availability === 'Low Stock' ? 'text-warning' : 'text-text-secondary'}`}>{availability}</span>
                      </span>
                    ) : <span className="mt-1.5 block text-xs font-semibold text-text-secondary">No longer listed on Adulis</span>}
                  </span>
                </>
              )
              return (
                <li key={entry.product} className="rounded-xl bg-surface-raised p-2">
                  {listed
                    ? <button onClick={() => onProduct(entry.product)} className="flex w-full gap-3 text-left">{details}</button>
                    : <div className="flex gap-3">{details}</div>}
                  {(canBuy || review) && (
                    <div className="mt-2 flex flex-wrap justify-end gap-2">
                      {review && <Button size="sm" variant="tertiary" aria-label={`${review.write ? 'Write Review' : 'View Review'}: ${product.name}`} onClick={() => onReviews(entry.product, review.write)}>{review.write ? 'Write Review' : 'View Review'}</Button>}
                      {canBuy && <Button size="sm" aria-label={`Buy Again: ${product.name}`} onClick={() => onBuyAgain(entry)}>Buy Again</Button>}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </>
  )
}

const REVIEW_NOTE: Record<ReturnType<typeof reviewState>, string | null> = {
  NONE: null, NOT_YET: 'Review opens soon (simulated time)', WRITE_NOW: 'Review open', RATED: 'You reviewed this Product', HELD: 'Your review is held by moderation', ORDER_REVIEWED: 'Order reviewed; this Product was not rated',
}

/**
 * Purchased Products on the marketplace dataset (FR-025, internal simulation only): the Products on the active Buyer's COMPLETED, RECEIVED Order lines, grouped by
 * Product and Variant with every purchase kept (expand a group to see each one: Order reference, date, Variant, quantity, price paid, Seller, review status).
 * Cancelled, returned, failed, open and unreceived lines are not here. Buy Again shows today's price and availability (and says when the price changed or the
 * Product is unavailable) and only opens the Product; it never touches the Cart.
 */
function DatasetPurchasedProducts({ sim, groups, offerOf, onBack, onProduct, onBuyAgain, onOrder }: {
  sim: SimState; groups: readonly PurchaseGroup[]; offerOf: (g: PurchaseGroup) => CurrentOffer | null
  onBack: () => void; onProduct: (id: string) => void; onBuyAgain: (g: PurchaseGroup) => void; onOrder: (orderId: string) => void
}) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <>
      <Header title="Purchased Products" onBack={onBack} />
      <SimBar />
      <div className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-4" data-sim-surface="buyer-purchased">
        <p className="text-sm leading-relaxed text-text-secondary">Products from your completed Orders, newest first. Buying again uses today's price and availability.</p>
        <p className="mt-1 text-xs text-text-muted">Cancelled, returned and still-open Orders, and anything not received, are not listed. Everything here is simulated: nothing was charged.</p>
        {groups.length === 0 ? (
          <div data-purchased-empty className="mt-6 rounded-2xl bg-surface-raised px-5 py-8 text-center">
            <div className="text-sm font-semibold text-text-primary">No purchased Products yet</div>
            <p className="mt-1 text-xs text-text-muted">A Product appears here once an Order for this account is completed in the simulation.</p>
          </div>
        ) : (
          <ul aria-label="Purchased Products" className="mt-4 flex flex-col gap-3">
            {groups.map(g => {
              const [last] = g.records, id = g.product as ProductId
              const now = resolveBuyAgain(g, offerOf(g))
              const listed = now.state !== 'NOT_LISTED'
              const shown = open === g.key
              const reviewOpen = g.records.some(r => reviewState(sim, r) === 'WRITE_NOW')
              const label = `${g.name}${g.variantLabel ? ` (${g.variantLabel})` : ''}`
              const details = (
                <>
                  <Placeholder label={g.name} photo={id in PRODUCTS ? livePhoto(id) : undefined} className="h-20 w-20 flex-shrink-0 rounded-lg" />
                  <span className="min-w-0 flex-1 py-0.5">
                    <span className="block break-words text-sm font-semibold">{g.name}</span>
                    <span className="block text-xs text-text-muted">{g.variantLabel ? `${g.variantLabel} · ` : ''}{SELLERS[g.seller as SellerId]?.name ?? g.seller}</span>
                    <span data-purchase-summary className="mt-1 block text-xs text-text-secondary">{g.records.length > 1 ? `Bought ${g.records.length} times, last on ${formatDate(last.completedAt)}` : `Bought ${formatDate(last.completedAt)}`} · {g.quantity} unit{g.quantity === 1 ? '' : 's'} · ETB {g.paid.toLocaleString('en-US')} paid</span>
                    {reviewOpen && <span data-review-chip="open" className="mt-1 inline-block rounded-full bg-brand-muted px-2 py-0.5 text-[10px] font-semibold text-brand-dark">Review open</span>}
                  </span>
                </>
              )
              return (
                <li key={g.key} data-purchase-group={g.key} data-buy-again={now.state} className="min-w-0 rounded-xl bg-surface-raised p-2">
                  {listed ? <button onClick={() => onProduct(g.product)} className="flex w-full min-w-0 gap-3 text-left">{details}</button> : <div className="flex min-w-0 gap-3">{details}</div>}
                  <p data-buy-again-note role="status" className={`mt-2 break-words text-xs ${now.state === 'AVAILABLE' ? 'text-text-secondary' : 'font-semibold text-warning'}`}>{now.note}</p>
                  <div className="mt-2 flex flex-wrap justify-end gap-2">
                    <Button size="sm" variant="tertiary" aria-expanded={shown} aria-label={`Purchases of ${label}`} onClick={() => setOpen(shown ? null : g.key)}>{shown ? 'Hide purchases' : `Purchases (${g.records.length})`}</Button>
                    {now.can && <Button size="sm" aria-label={`Buy Again: ${label}`} onClick={() => onBuyAgain(g)}>Buy Again</Button>}
                  </div>
                  {shown && (
                    <ul data-purchase-records className="mt-2 flex flex-col gap-2">
                      {g.records.map(r => <PurchaseRow key={r.lineId} record={r} state={reviewState(sim, r)} seller={SELLERS[r.seller as SellerId]?.name ?? r.seller} onOrder={onOrder} />)}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </>
  )
}

function PurchaseRow({ record: r, state, seller, onOrder }: { record: PurchaseRecord; state: ReturnType<typeof reviewState>; seller: string; onOrder: (orderId: string) => void }) {
  const note = REVIEW_NOTE[state]
  return (
    <li data-purchase-record={r.lineId} data-review-state={state} className="min-w-0 rounded-lg bg-surface p-2 text-xs">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2"><span className="font-mono font-semibold">{r.orderId}</span><span className="text-text-muted">{formatDate(r.completedAt)}</span></div>
      <div className="mt-1 break-words text-text-secondary">{r.variantLabel ? `${r.variantLabel} · ` : ''}Quantity {r.quantity} · ETB {r.unit.toLocaleString('en-US')} each</div>
      <div className="text-text-secondary">Paid ETB {r.line.toLocaleString('en-US')} · {seller}</div>
      {note && <div data-review-note className="mt-1 text-text-muted">{note}</div>}
      <div className="mt-1 flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="tertiary" aria-label={`View Order ${r.orderId}`} onClick={() => onOrder(r.orderId)}>View Order</Button>
        {state === 'WRITE_NOW' && <Button size="sm" aria-label={`Write Review: ${r.name} (${r.orderId})`} onClick={() => onOrder(r.orderId)}>Write Review</Button>}
      </div>
    </li>
  )
}

/** What Edit Profile changes: Maya's display name and saved discovery area, for this session. */
type ProfileEdits = { name?: string; area?: string }

/** The signed-in Buyer's phone number, masked: the one they set (FR-023), else the dataset's own (the marketplace Buyers have none). */
function useBuyerPhone() {
  const BUYER = useBuyer()
  const { state } = useWorkspace()
  const own = sessionOf(state, buyerKey('mvp', BUYER)).phone
  return { own, masked: own ? maskPhone(own) : BUYERS[BUYER].phoneMasked }
}

/**
 * Edit Profile (PR-006): the display name, the initials that stand in for a photo, and the saved discovery area, for
 * this session. FR-023: the phone number is configurable here (validated, normalised, checked against the other demo
 * accounts and verified with a SIMULATED code: nothing is sent), and the Market is read-only. Orders, Reviews and chats keep the
 * name DEMO_DATA records. The phone change is a nested step of this screen: Back from it returns to the form.
 */
function EditProfile({ name, area, onBack, onSave, onPhone }: { name: string; area: string | null; onBack: () => void; onSave: (edits: ProfileEdits) => void; onPhone: (e164: string) => void }) {
  const BUYER = useBuyer()
  const buyer = BUYERS[BUYER]
  const { state } = useWorkspace()
  const { own, masked } = useBuyerPhone()
  const [draft, setDraft] = useState(name)
  const [draftArea, setDraftArea] = useState(area ?? '')
  const [error, setError] = useState<string>()
  const trimmed = draft.trim()
  const changed = trimmed !== name || draftArea !== (area ?? '')
  const save = () => (trimmed ? onSave({ name: trimmed, area: draftArea || undefined }) : setError('Enter a display name.'))
  // The phone change: 'form' (this screen) > 'number' (enter it) > 'code' (simulated verification).
  const digits = GUEST_STATE.otpDigits
  const [step, setStep] = useState<'form' | 'number' | 'code'>('form')
  const [entry, setEntry] = useState('')
  const [candidate, setCandidate] = useState<string>()
  const [phoneError, setPhoneError] = useState<string>()
  const [code, setCode] = useState('')
  // The check is made against the other accounts' numbers as they are now, at both steps.
  const problemWith = (e164: string) => (e164 === own ? 'That is already your phone number.' : phoneOwner(e164, phonesOf(state.buyers, DATASET), BUYER) ? 'This number is already used by another demo account. Enter a different number.' : undefined)
  const sendCode = () => {
    const result = normalizePhone(entry)
    if (!result.ok) return setPhoneError(result.reason)
    const problem = problemWith(result.e164)
    if (problem) return setPhoneError(problem)
    setCandidate(result.e164); setCode(''); setPhoneError(undefined); setStep('code')
  }
  const verify = () => {
    if (code.length !== digits) return setPhoneError(`Enter all ${digits} digits.`)
    const problem = candidate ? problemWith(candidate) : 'Enter the number again.'
    if (problem || !candidate) { setPhoneError(problem); return setStep('number') }
    onPhone(candidate); setStep('form'); setEntry(''); setCandidate(undefined); setPhoneError(undefined)
  }
  const leave = () => {
    if (step === 'code') { setPhoneError(undefined); return setStep('number') }
    if (step === 'number') { setPhoneError(undefined); return setStep('form') }
    onBack()
  }
  if (step !== 'form') {
    return (
      <>
        <Header title={own ? 'Change phone number' : 'Add phone number'} onBack={leave} />
        <div data-phone-step={step} className="flex-1 overflow-y-auto p-5">
          {step === 'number' ? <>
            <p className="text-sm leading-relaxed text-text-secondary">Enter an Ethiopian mobile number. It can be written as 9 12 34 56 78, 0912345678 or +251 912 345 678.</p>
            <div className="mt-4"><PhoneInput label="New phone number" value={entry} error={phoneError} onChange={value => { setEntry(value); setPhoneError(undefined) }} /></div>
            <PrototypeNote>Verification is simulated: no text message is sent, and the number is not used to sign in.</PrototypeNote>
          </> : <>
            <h2 className="font-display text-2xl font-semibold leading-tight">Enter the {digits}-digit code</h2>
            <p className="mt-2 text-sm leading-relaxed text-text-secondary">Simulated verification for {candidate ? formatPhone(candidate) : 'the new number'}.</p>
            <div className="mt-6"><TextInput label={`${digits}-digit verification code`} value={code} inputMode="numeric" autoComplete="one-time-code" placeholder={'0'.repeat(digits)} error={phoneError} onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, digits)); setPhoneError(undefined) }} /></div>
            <PrototypeNote>No code is sent. Any {digits} digits verify the number in this demo.</PrototypeNote>
          </>}
        </div>
        <div className="flex flex-col gap-2 border-t border-border p-4 pb-6">
          {step === 'number' ? <Button size="lg" disabled={!entry.trim()} onClick={sendCode}>Send verification code</Button> : <Button size="lg" onClick={verify}>Verify and save number</Button>}
          <Button size="lg" variant="tertiary" onClick={leave}>{step === 'code' ? 'Use a different number' : 'Cancel'}</Button>
        </div>
      </>
    )
  }
  return (
    <>
      <Header title="Edit Profile" onBack={leave} />
      <div className="flex-1 overflow-y-auto p-5">
        <div className="flex items-center gap-4">
          <span aria-hidden="true" className="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-2xl bg-brand-muted font-display text-xl font-bold text-brand-dark"><Pic src={portraitUrl(BUYER)}>{initials(trimmed || name)}</Pic></span>
          <span className="min-w-0"><span className="block text-sm font-semibold">Profile photo</span><span className="block text-xs leading-relaxed text-text-muted">Your initials show in place of a photo.</span></span>
        </div>
        <div className="mt-6"><TextInput label="Display name" value={draft} maxLength={40} autoComplete="name" error={error} onChange={e => { setDraft(e.target.value); setError(undefined) }} /></div>
        <div className="mt-4"><Select label="Saved discovery area" hint="Nearby starts from this area." options={discoveryAreas(buyer.city).map(value => ({ value, label: value }))} value={draftArea} onChange={setDraftArea} /></div>
        <SectionLabel>Phone and Market</SectionLabel>
        <div className="rounded-xl bg-surface-raised p-4">
          <div data-phone-row><PriceRow label="Phone number" value={masked ?? 'Not set'} /></div>
          <PriceRow label="Market" value={MARKET.country} />
        </div>
        <div className="mt-2"><Button size="sm" variant="secondary" onClick={() => setStep('number')}>{own ? 'Change phone number' : 'Add phone number'}</Button></div>
        <p className="mt-2 text-xs leading-relaxed text-text-muted">Your Market is set by Adulis and can't be changed here. A new phone number is checked against the other demo accounts and verified with a simulated code.</p>
        <PrototypeNote>Changes last for this session. Orders, Reviews and Seller chats keep the name in the demo data.</PrototypeNote>
      </div>
      <div className="border-t border-border p-4 pb-6">
        <Button size="lg" disabled={!changed} onClick={save} style={{ width: '100%' }}>Save changes</Button>
      </div>
    </>
  )
}

/** A prototype-only note in a Buyer screen, labelled as such. */
function PrototypeNote({ children }: { children: ReactNode }) {
  return <div className="mt-5 rounded-xl bg-surface-raised p-3 text-xs leading-relaxed text-text-secondary"><span className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-text-muted">Prototype</span>{children}</div>
}

// Appearance (PR-006). The design system has a light appearance only, so Light is the one mode this prototype can
// apply; System and Dark are shown, unavailable, rather than rewriting the design tokens.
const APPEARANCES = [
  { label: 'System', detail: "Matches your device's setting", available: false, swatch: { background: 'linear-gradient(135deg, var(--adulis-preview-light) 50%, var(--adulis-preview-dark) 50%)' } },
  { label: 'Light', detail: 'Light backgrounds with dark text', available: true, swatch: { background: 'var(--adulis-preview-light)' } },
  { label: 'Dark', detail: 'Dark backgrounds with light text', available: false, swatch: { background: 'var(--adulis-preview-dark)' } },
]

function AppearanceSettings({ onBack }: { onBack: () => void }) {
  return (
    <>
      <Header title="Appearance" onBack={onBack} />
      <div className="flex-1 overflow-y-auto p-5">
        <div role="radiogroup" aria-label="Appearance" className="flex flex-col gap-2">
          {APPEARANCES.map(option => (
            <button
              key={option.label}
              role="radio"
              aria-checked={option.available}
              disabled={!option.available}
              className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left ${option.available ? 'border-brand bg-brand-muted' : 'border-border bg-surface'}`}
            >
              <span aria-hidden="true" className="h-10 w-10 flex-shrink-0 rounded-lg border border-border-strong" style={option.swatch} />
              <span className="min-w-0 flex-1">
                <span className={`block text-sm font-semibold ${option.available ? 'text-text-primary' : 'text-text-secondary'}`}>{option.label}</span>
                <span className="block text-xs text-text-muted">{option.available ? option.detail : `${option.detail} · Not available yet`}</span>
              </span>
              {option.available && <span className="flex items-center gap-1 text-xs font-semibold text-brand-dark"><CheckIconSmall /> Selected</span>}
            </button>
          ))}
        </div>
        <PrototypeNote>This design has a light appearance only, so the app stays Light. System and Dark aren't available yet.</PrototypeNote>
      </div>
    </>
  )
}

// Notification categories a Buyer gets in this prototype (DEMO_DATA › Notifications), plus Seller chats and the Stories
// of followed Sellers. Choices are this session's, and they don't change the demo's notifications.
type NotificationSetting = NotificationType
const NOTIFICATION_SETTINGS: { key: NotificationSetting; label: string; detail: string }[] = [
  { key: 'orders', label: 'Orders', detail: 'Payment, preparation, delivery and handoff updates' },
  { key: 'claims', label: 'Claims', detail: 'Status updates on Claims you open' },
  { key: 'reviews', label: 'Review reminders', detail: 'A reminder to review a completed Order' },
  { key: 'messages', label: 'Messages', detail: 'Replies from Sellers in Chat' },
  { key: 'sellers', label: 'Seller updates', detail: 'Stories from Sellers you follow' },
]

function NotificationSettings({ choices, onChange, onInbox, onBack, simulation: sim }: {
  choices: Partial<Record<NotificationSetting, boolean>>; onChange: (setting: NotificationSetting, on: boolean) => void; onInbox: () => void; onBack: () => void; simulation: boolean
}) {
  // DISCOVERY-003: on the marketplace dataset the choices filter the list and the bell, and the simulation-only types appear only in the Internal Simulation.
  const settings = isLegacy ? NOTIFICATION_SETTINGS : settingsFor(sim).map(key => ({ key, label: TYPE_LABEL[key], detail: TYPE_DETAIL[key] }))
  return (
    <>
      <Header title="Notification settings" onBack={onBack} />
      <div className="flex-1 overflow-y-auto p-5">
        <MenuRow label="Your notifications" detail={isLegacy ? 'Order, Claim and Review updates' : 'Open your notification list'} onClick={onInbox} />
        <SectionLabel>Notify me about</SectionLabel>
        <div className="flex flex-col gap-2">
          {settings.map(setting => {
            const on = choices[setting.key] ?? true
            return (
              <button key={setting.key} role="switch" aria-checked={on} data-setting={setting.key} onClick={() => onChange(setting.key, !on)} className={`flex w-full items-center gap-3 rounded-xl bg-surface-raised px-4 py-3 text-left ${ROW_TARGET}`}>
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-text-primary">{setting.label}</span><span className="block text-xs text-text-muted">{setting.detail}</span></span>
                <span className="text-xs font-semibold text-text-secondary">{on ? 'On' : 'Off'}</span>
                <span aria-hidden="true" className={`flex h-6 w-10 flex-shrink-0 items-center rounded-full p-0.5 transition-colors ${on ? 'justify-end bg-brand' : 'justify-start bg-border-strong'}`}><span className={`h-5 w-5 rounded-full shadow-sm ${on ? 'bg-on-brand' : 'bg-surface'}`} /></span>
              </button>
            )
          })}
        </div>
        <PrototypeNote>{isLegacy ? "Choices last for this session. They don't change which notifications the demo shows." : 'Choices last for this session and belong to this account only. A type switched off is left out of your list and the unread count.'}</PrototypeNote>
      </div>
    </>
  )
}

/**
 * Privacy & Security (PR-006): how Maya signs in, what's private and what's public, and Delete Account. Sign-in stays
 * the prototype's phone number and 6-digit code; no other authentication is added.
 */
function PrivacySecurity({ onBack, onDelete }: { onBack: () => void; onDelete: () => void }) {
  const BUYER = useBuyer()
  const buyer = BUYERS[BUYER]
  const { masked } = useBuyerPhone()
  return (
    <>
      <Header title="Privacy & Security" onBack={onBack} />
      <div className="flex-1 overflow-y-auto p-5">
        <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-text-muted">Sign-in</div>
        <div className="rounded-xl bg-surface-raised p-4">
          <PriceRow label="Phone number" value={masked ?? 'Not set'} />
          <PriceRow label="Sign-in method" value={`${GUEST_STATE.otpDigits}-digit code`} />
          <PriceRow label="Market" value={MARKET.country} />
        </div>
        <p className="mt-2 text-xs leading-relaxed text-text-muted">You sign in with your phone number and a {GUEST_STATE.otpDigits}-digit code sent to it.</p>
        <SectionLabel>Privacy</SectionLabel>
        <div className="rounded-xl bg-surface-raised p-4 text-sm">
          <div className="font-semibold text-text-primary">Saved and Collections</div>
          <div className="text-xs leading-relaxed text-text-muted">Private to you.</div>
          <div className="mt-3 font-semibold text-text-primary">Reviews</div>
          <div className="text-xs leading-relaxed text-text-muted">Public, shown as {shortName(buyer.name)} with Verified Purchase.</div>
        </div>
        <SectionLabel>Account management</SectionLabel>
        <MenuRow label="Delete Account" detail="Verify it's you, then request deletion" danger onClick={onDelete} />
      </div>
    </>
  )
}

/**
 * Help & Support (PR-006): help with an Order and Seller chats reuse the app's own screens, and the Help Centre is the
 * Company Website's, not a second one in the app.
 */
function HelpSupport({ onBack, onOrders, onChats }: { onBack: () => void; onOrders: () => void; onChats: () => void }) {
  const { simulation } = usePrototypeMode()
  return (
    <>
      <Header title="Help & Support" onBack={onBack} />
      <div className="flex-1 overflow-y-auto p-5">
        <div className="flex flex-col gap-2">
          {simulation && <MenuRow label="Help with an Order" detail="Track it, verify its handoff or start a Claim from the Order" onClick={onOrders} />}
          <MenuRow label="Message a Seller" detail={simulation ? 'Questions about a Product or an Order go to its Seller' : 'Questions about a Product or Scene go to its Seller'} onClick={onChats} />
        </div>
        <SectionLabel>Adulis Help Centre</SectionLabel>
        <div className="rounded-xl bg-surface-raised p-4 text-sm leading-relaxed text-text-secondary">{simulation ? 'Answers about orders and checkout, delivery and handoff, and Reviews and Claims are in the Help Centre on the Adulis website, with Contact us for anything else.' : 'Answers about discovery, messaging and Reviews are in the Help Centre on the Adulis website, with Contact us for anything else.'}</div>
        <PrototypeNote>The Help Centre and Contact pages are in this prototype's Company Website section.</PrototypeNote>
      </div>
    </>
  )
}

/**
 * Delete Account (PR-006): the Buyer app's way into the Company Website's Account Deletion journey (specification §12),
 * with the same steps, Platform rules and wording. A 6-digit code sent to the account's phone verifies it, and only that
 * gives the short-lived deletion capability; a preview of the consequences and the account's active Orders follows,
 * then the explicit confirmation (typed DELETE), then the Platform's result. While Orders are active, the request is
 * blocked; nothing is deleted in one tap. The capability ends with this screen.
 */
type DeletionStep =
  | { step: 'explain' | 'code' }
  | { step: 'preview' | 'confirm'; capability: AccountDeletionCapability }
  | { step: 'result'; request: NonNullable<ReturnType<typeof requestAccountDeletionAt>> }

function DeleteAccount({ at, onBack, onDone }: { at: Moment; onBack: () => void; onDone: () => void }) {
  const BUYER = useBuyer()
  const buyer = BUYERS[BUYER]
  const phoneShown = useBuyerPhone().masked
  const digits = GUEST_STATE.otpDigits
  const [flow, setFlow] = useState<DeletionStep>({ step: 'explain' })
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState<string>()
  const [reason, setReason] = useState('')
  const [typed, setTyped] = useState('')
  // Each transition checks the step it leaves, as on the Website: only a complete code gets the capability, and the
  // preview, the confirmation and the request each require it.
  const verify = () => (code.length === digits ? setFlow(f => (f.step === 'code' ? { step: 'preview', capability: issueAccountDeletionCapability() } : f)) : setCodeError(`Enter all ${digits} digits.`))
  const review = () => setFlow(f => (f.step === 'preview' ? { step: 'confirm', capability: f.capability } : f))
  const request = () => setFlow(f => {
    if (f.step !== 'confirm') return f
    const result = requestAccountDeletionAt(f.capability, at)
    return result ? { step: 'result', request: result } : { step: 'explain' }
  })
  // A new step moves keyboard focus to its heading.
  const page = useRef<HTMLDivElement>(null)
  const shownStep = useRef(flow.step)
  useEffect(() => {
    if (shownStep.current !== flow.step) page.current?.querySelector<HTMLElement>('h2')?.focus()
    shownStep.current = flow.step
  }, [flow.step])
  // FR-022: Back inside the deletion journey goes one step (the capability ends when its step is left); from the first step it leaves to the parent, and after the result it is Done.
  const stepBack = () => {
    if (flow.step === 'explain') return onBack()
    if (flow.step === 'result') return onDone()
    setFlow(flow.step === 'confirm' ? { step: 'preview', capability: flow.capability } : { step: 'explain' })
  }
  const preview = flow.step === 'preview' ? accountDeletionPreviewAt(flow.capability, at) : null
  const heading = 'font-display text-2xl font-semibold leading-tight'
  return (
    <>
      <Header title="Delete Account" onBack={stepBack} />
      <div ref={page} className="flex-1 overflow-y-auto p-5">
        {flow.step === 'explain' && <>
          <h2 tabIndex={-1} className={heading}>Delete your Adulis account</h2>
          <p className="mt-2 text-sm leading-relaxed text-text-secondary">Account deletion is permanent and cannot be undone. Before you delete:</p>
          <DeletionConsequenceList />
          <p className="mt-4 text-sm leading-relaxed text-text-secondary">To request deletion, first verify it's you with a {digits}-digit code sent to {phoneShown ?? 'your phone number'}. The verification is for this deletion only.</p>
        </>}
        {flow.step === 'code' && <>
          <h2 tabIndex={-1} className={heading}>Enter the {digits}-digit code</h2>
          <p className="mt-2 text-sm leading-relaxed text-text-secondary">We sent a verification code to {phoneShown ?? 'your phone number'}.</p>
          <div className="mt-6">
            <TextInput label={`${digits}-digit verification code`} value={code} inputMode="numeric" autoComplete="one-time-code" placeholder={'0'.repeat(digits)} error={codeError} onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, digits)); setCodeError(undefined) }} />
          </div>
          <PrototypeNote>No code is sent. Any {digits} digits verify the demo account.</PrototypeNote>
        </>}
        {flow.step === 'preview' && preview && <>
          <h2 tabIndex={-1} className={heading}>Review before you delete</h2>
          <div className="mt-4 rounded-xl bg-surface-raised p-4">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">Verified account</div>
            <div className="mt-1 font-semibold text-text-primary">{buyer.name}</div>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-text-secondary">If you delete this account:</p>
          <DeletionConsequenceList />
          <div className={`mt-5 rounded-xl p-4 ${preview.blockedBy.length ? 'bg-warning-bg' : 'bg-surface-raised'}`}>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">Current status from Adulis</div>
            {preview.blockedBy.length ? <>
              <div className="mt-1 text-sm font-semibold text-text-primary">Active Orders:</div>
              <BlockingOrderList orders={preview.blockedBy} />
              <p className="mt-1 text-sm text-text-secondary">Deletion can't complete while Orders are active.</p>
            </> : <p className="mt-1 text-sm text-text-secondary">No active Orders.</p>}
          </div>
        </>}
        {flow.step === 'confirm' && <>
          <h2 tabIndex={-1} className={`${heading} text-danger`}>Confirm deletion</h2>
          <div className="mt-5"><Select label="Why are you deleting your account? (optional)" placeholder="Select a reason…" options={DELETION_REASONS.map(value => ({ value, label: value }))} value={reason} onChange={setReason} /></div>
          <p className="mt-5 text-sm leading-relaxed text-text-secondary">This action is permanent. Type <strong>DELETE</strong> to confirm.</p>
          <div className="mt-3"><TextInput aria-label="Type DELETE to confirm account deletion" placeholder="Type DELETE" value={typed} onChange={e => setTyped(e.target.value)} /></div>
        </>}
        {flow.step === 'result' && (
          <div role="status">
            <h2 tabIndex={-1} className={heading}>{flow.request.result === 'blocked' ? 'Deletion requested, but currently blocked by active Orders.' : 'Deletion requested.'}</h2>
            <p className="mt-3 text-sm leading-relaxed text-text-secondary">Adulis has received the deletion request for {buyer.name}'s account.{flow.request.result === 'blocked' && " It can't complete while these Orders are active:"}</p>
            {flow.request.result === 'blocked' && <BlockingOrderList orders={flow.request.blockedBy} />}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2 border-t border-border p-4 pb-6">
        {flow.step === 'explain' && <Button size="lg" variant="destructive" onClick={() => setFlow({ step: 'code' })}>Verify your account</Button>}
        {flow.step === 'code' && <Button size="lg" onClick={verify}>Verify</Button>}
        {flow.step === 'preview' && <Button size="lg" variant="destructive" onClick={review}>Continue to confirmation</Button>}
        {flow.step === 'confirm' && <Button size="lg" variant="destructive" disabled={typed !== 'DELETE'} onClick={request}>Delete My Account</Button>}
        {flow.step === 'result'
          ? <Button size="lg" onClick={onDone}>Done</Button>
          : <Button size="lg" variant="tertiary" onClick={onBack}>{flow.step === 'confirm' ? 'Cancel — keep my account' : 'Cancel'}</Button>}
      </div>
    </>
  )
}

/** The deletion journey's consequences, as the Company Website states them. */
function DeletionConsequenceList() {
  return <ul className="mt-3 flex flex-col gap-2.5 border-l-[3px] border-danger pl-4">{DELETION_CONSEQUENCES.map(item => <li key={item} className="text-sm leading-relaxed text-text-secondary">{item}</li>)}</ul>
}

/** The active Orders that block deletion, with their states, as the Platform gives them. */
function BlockingOrderList({ orders }: { orders: readonly DeletionBlocker[] }) {
  return <ul className="mt-2 flex flex-col gap-1">{orders.map(o => <li key={o.order} className="text-sm text-text-primary"><span className="font-mono">{o.order}</span> · {o.state}</li>)}</ul>
}

export function Header({ title, onBack, onSearch, trailing }: {
  title: string; onBack?: () => void; onSearch?: () => void; trailing?: ReactNode
}) {
  return (
    <div className="flex h-13 flex-shrink-0 items-center gap-3 border-b border-border bg-surface px-4">
      {onBack && <IconButton label="Back" onClick={onBack}>‹</IconButton>}
      <div className="flex-1 truncate font-display text-lg font-semibold text-text-primary">{title}</div>
      {onSearch && <IconButton label="Search" onClick={onSearch}><IconSearch size={17} /></IconButton>}
      {trailing}
    </div>
  )
}

function GuestStrip({ onSignIn }: { onSignIn: () => void }) {
  const pub = useContext(PublicView)
  return (
    <div className="flex items-center justify-between bg-brand-muted px-4 py-2 text-xs text-brand-dark">
      <span>Browsing as guest</span>
      <button onClick={onSignIn} className="font-semibold">{pub ? 'Install Adulis to save' : 'Sign in to save'}</button>
    </div>
  )
}

function Home({ at, guest, signals, channel, onChannel, area, areaChosen, onArea, savedArea, unread, hidden, hiddenScenes, follows, canonicalFollows, followingPromotions, forYouLeads, onPromotion, onPlacementSeen, isSaved, isLiked, scroll, onScrolled, onSignIn, onSignInFollowing, onNotifications, onSearch, onPost, onProduct, onSeller, onFollow, onLike, onSave, onShare, onReviews, onMore, stories, seenStories, onStory, authoredScenes, onAuthoredScene }: {
  at: Moment; guest: boolean; channel: Channel; onChannel: (channel: Channel) => void
  /** DISCOVERY-002: the signed-in Buyer's discovery signals; null (Guest, legacy dataset) = the fixed order. */
  signals: DiscoverySignals | null
  area: string | null; areaChosen: boolean; onArea: (area: string | null) => void
  /** DISCOVERY-004: the signed-in Buyer's saved discovery area (Nearby's default); null for a Guest. */
  savedArea: string | null
  /** DISCOVERY-003: unread notifications the bell counts (0 for a Guest). */
  unread: number
  hidden: readonly ShoppablePostId[]; hiddenScenes: readonly ShoppablePostId[]
  follows: readonly SellerId[]; canonicalFollows: readonly SellerId[]
  /** CRE-DISCOVERY-01: public Promotions of the followed Creators (typed Following items), the For You experiment's Scene-led leads (null = off) and where they open. */
  followingPromotions: readonly string[]; forYouLeads: PlacementLead[] | null; onPromotion: (x: PublicPromotion, source: SourceSurface) => void
  /** CRE-ATTR-01: a qualified placement impression (only rendered while the experiment is on, so always "configured"). */
  onPlacementSeen: (promotionId: string, scene: string, id: string) => void
  isSaved: (key: SaveKey) => boolean; isLiked: (post: ShoppablePostId) => boolean
  scroll: Partial<Record<Channel, number>>; onScrolled: (channel: Channel, top: number) => void
  onSignIn: () => void; onSignInFollowing: () => void; onNotifications: () => void; onSearch: () => void
  onPost: (id: ShoppablePostId) => void; onProduct: (id: ProductId) => void
  onSeller: (id: SellerId) => void; onFollow: (seller: SellerId) => void; onLike: (post: ShoppablePostId) => void
  onSave: (post: ShoppablePostId) => void; onShare: (post: ShoppablePostId) => void
  onReviews: (post: ShoppablePostId) => void; onMore: (post: ShoppablePostId) => void
  stories: readonly SellerStoryGroup[]; seenStories: readonly StoryId[]; onStory: (group: SellerStoryGroup) => void
  authoredScenes: ReturnType<typeof useAuthoredBuyer>['scenes']; onAuthoredScene: (id: string) => void
}) {
  const BUYER = useBuyer()
  const pub = useContext(PublicView)
  // Each channel shows its own canonical list (DEMO_DATA › Buyer Home channels); no screen computes its own. A guest sees
  // the Guest/default discovery ranking: the same records, in the same order, never described as Maya's personal feed.
  // Following is the canonical list for the Sellers Maya still follows, then the public Scenes of any Seller she
  // followed in this session (PR-004). A Scene hidden with More › Hide leaves every channel.
  const following = () => orderedFollowing([
    ...followingAt(BUYER, at).filter(id => follows.includes(SHOPPABLE_POSTS[id].seller)),
    ...follows.filter(id => !canonicalFollows.includes(id)).flatMap(id => liveSellerPostsAt(id, at).filter(post => isBuyerVisiblePostAt(post, at))),
  ], at, signals)
  const posts = (channel === 'foryou' ? rankedForYou(at, signals).filter(id => !hidden.includes(id))
    : channel === 'following' ? (guest ? null : following())
    : channel === 'nearby' ? (area ? nearbyAt(area, at) : null)
    : null)?.filter(id => !hiddenScenes.includes(id)) ?? null
  const products = channel === 'discounts' ? orderedDiscounts(discountsAt(at), at, signals) : channel === 'locally-made' ? orderedLocallyMade(locallyMadeAt(at), at, signals) : null
  // Coming back to Home, or to a channel, picks up where the Buyer left it.
  const panel = useRef<HTMLDivElement>(null)
  // DISCOVERY-004: Nearby's on-demand configuration; leaving Nearby closes it.
  const [nearbyConfig, setNearbyConfig] = useState(false)
  useEffect(() => { if (channel !== 'nearby') setNearbyConfig(false) }, [channel])
  useLayoutEffect(() => {
    if (panel.current) panel.current.scrollTop = scroll[channel] ?? 0
  }, [channel, scroll])
  const unit = (id: ShoppablePostId) => (
    <ShoppablePostUnit
      key={id}
      postId={id}
      at={at}
      following={follows.includes(SHOPPABLE_POSTS[id].seller)}
      liked={isLiked(id)}
      saved={isSaved(`post:${id}`)}
      onExplore={() => onPost(id)}
      onSeller={() => onSeller(SHOPPABLE_POSTS[id].seller)}
      onFollow={() => onFollow(SHOPPABLE_POSTS[id].seller)}
      onLike={() => onLike(id)}
      onSave={() => onSave(id)}
      onShare={() => onShare(id)}
      onReviews={() => onReviews(id)}
      onMore={() => onMore(id)}
    />
  )
  // CRE-DISCOVERY-01: Following = followed Sellers' Scenes with followed Creators' public Promotions as separate typed items (Scene order unchanged); For You
  // stays Scene-only, and the OFF-by-default experiment only attaches a Creator attribution to served Scene units (src/discovery/creator-placement.ts).
  const typed = channel === 'following' && posts && followingPromotions.length ? followingFeed(posts, followingPromotions) : null
  const placed = channel === 'foryou' && posts && forYouLeads ? placeCreatorAttributions(posts, forYouLeads, { ...DEFAULT_PLACEMENT, enabled: true }) : null
  // BUYER-009: a continuous photo-first feed. A compact top area: the five channels in one row, then the Stories strip (it scrolls) beside Search and
  // Notifications (they stay put). Scenes follow one another in natural proportions, with no snapping, cards, borders or shadows.
  return (
    <>
      <h1 className="sr-only">Home</h1>
      <div className="flex-shrink-0 border-b border-border bg-surface">
        <ChannelBar channel={channel} onSelect={onChannel} />
        <div className="flex items-center">
          <div className="min-w-0 flex-1">{stories.length > 0 && <StoriesRow groups={stories} seen={seenStories} onOpen={onStory} />}</div>
          <div data-home-actions role="group" aria-label="Search and notifications" className="flex flex-shrink-0 items-center gap-1 px-2">
            <IconButton label="Search" onClick={onSearch}><IconSearch size={17} /></IconButton>
            <IconButton label="Notifications" onClick={onNotifications} badge={unread}><BellIcon /></IconButton>
          </div>
        </div>
      </div>
      {guest && <GuestStrip onSignIn={onSignIn} />}
      <div id="home-channel-panel" role="tabpanel" aria-labelledby={`home-channel-${channel}`} className="relative flex min-h-0 flex-1 flex-col">
        {channel === 'nearby' && <NearbyHeader area={area} chosen={areaChosen} saved={savedArea} city={guest ? undefined : BUYERS[BUYER].city} onArea={onArea} open={nearbyConfig} onOpen={setNearbyConfig} />}
        <div ref={panel} onScroll={event => onScrolled(channel, event.currentTarget.scrollTop)} className="min-h-0 flex-1 overflow-y-auto bg-background">
          {channel === 'nearby' && area === null && <ChannelMessage message="Choose an area to see Scenes from Sellers near it." action="Choose area" onAction={() => setNearbyConfig(true)} />}
          {channel === 'nearby' && area !== null && posts?.length === 0 && <p className="px-8 py-16 text-center text-sm text-text-muted">No Scenes from Sellers near {area} yet.</p>}
          {typed ? typed.map(item => (item.kind === 'promotion' ? <FollowingPromotion key={`promotion:${item.id}`} id={item.id} onOpen={x => onPromotion(x, 'FOLLOWING')} /> : unit(item.id as ShoppablePostId)))
            : placed ? placed.map(u => (u.lead ? <Fragment key={u.scene}><ForYouAttribution promotionId={u.lead.promotion_id} onOpen={x => onPromotion(x, 'FYP')} onSeen={id => onPlacementSeen(u.lead!.promotion_id, u.scene, id)} />{unit(u.scene as ShoppablePostId)}</Fragment> : unit(u.scene as ShoppablePostId)))
            : posts?.map(id => unit(id))}
          {channel === 'foryou' && (
            <div className="p-5">
              <div className="mb-3 text-xs font-semibold text-text-muted">Finding more Scenes for you</div>
              <Skeleton height={112} radius="var(--radius-xl)" />
            </div>
          )}
          {channel === 'following' && guest && (pub
            ? <ChannelMessage message="Install Adulis to see Scenes from Sellers you follow." action="Install Adulis" onAction={onSignInFollowing} />
            : <ChannelMessage message="Sign in to see Scenes from Sellers you follow." action="Sign in / Create account" onAction={onSignInFollowing} />)}
          {products && (
            <div className="px-3 py-4">
              <p className="mb-3 text-xs text-text-muted">{channel === 'discounts' ? 'Active discounts, the largest first.' : `Products made in ${MARKET.country}, as their Sellers state it.`}</p>
              <div role="list" className="flex flex-col gap-5">
                {products.map(id => <div key={id} role="listitem"><ProductPostCard productId={id} at={at} ends={channel === 'discounts'} onOpen={() => onProduct(id)} /></div>)}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  )
}

/** Home's channel tabs: For You first and selected by default (rule 2.3). Arrow keys move between them (WAI-ARIA tabs). All five fit one row (BUYER-009). */
function ChannelBar({ channel, onSelect }: { channel: Channel; onSelect: (channel: Channel) => void }) {
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const selected = CHANNELS.findIndex(c => c.key === channel)
  const move = (index: number) => {
    const next = (index + CHANNELS.length) % CHANNELS.length
    onSelect(CHANNELS[next].key)
    tabs.current[next]?.focus()
  }
  return (
    <div role="tablist" aria-label="Home channels" className="flex bg-surface px-1 text-[13px]">
      {CHANNELS.map((c, i) => (
        <button
          key={c.key}
          ref={el => { tabs.current[i] = el }}
          id={`home-channel-${c.key}`}
          role="tab"
          aria-selected={i === selected}
          aria-controls="home-channel-panel"
          tabIndex={i === selected ? 0 : -1}
          style={INSET_FOCUS}
          onClick={() => onSelect(c.key)}
          onKeyDown={event => {
            const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: CHANNELS.length - 1 }[event.key]
            if (to === undefined) return
            event.preventDefault()
            move(to)
          }}
          className={`flex-auto whitespace-nowrap border-b-2 px-1 py-2.5 ${i === selected ? 'border-brand font-semibold text-text-primary' : 'border-transparent text-text-muted'}`}
        >
          {c.label}
        </button>
      ))}
    </div>
  )
}

/**
 * DISCOVERY-004 (FR-028): Nearby's header. A compact row that never scrolls away (it sits above the scroll area, so it overlaps no content) shows the
 * area Nearby uses and a slightly transparent three-dot control that opens the configuration on demand: an area select, Apply (closes the panel and
 * refreshes the results at once) and Reset to the saved discovery area. Nearby defaults to the Buyer's saved area; a Guest has none and chooses one for
 * the session only. No device or simulated location is used (rules 2.10, 2.14).
 */
function NearbyHeader({ area, chosen, saved, city, onArea, open, onOpen }: {
  area: string | null; chosen: boolean; saved: string | null; city?: string; onArea: (area: string | null) => void; open: boolean; onOpen: (open: boolean) => void
}) {
  const id = useId()
  const [draft, setDraft] = useState('')
  const opener = useRef<HTMLButtonElement>(null)
  const areaSelect = useRef<HTMLSelectElement>(null)
  const close = () => { onOpen(false); opener.current?.focus() }
  // The draft starts from what Nearby uses now each time the panel opens; focus moves into the panel and Escape closes it from anywhere.
  useEffect(() => { if (open) setDraft(area ?? '') }, [open, area])
  useEffect(() => {
    if (!open) return
    areaSelect.current?.focus()
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const apply = () => { onArea(draft === saved ? null : draft); onOpen(false); opener.current?.focus() }
  const canReset = saved !== null ? chosen : area !== null
  const summary = area === null ? 'Choose an area to see Scenes from Sellers near it.' : chosen || saved === null ? `Sellers near ${area}.` : `Sellers near ${area}, your saved discovery area.`
  return (
    <div data-nearby-header className="flex min-h-11 flex-shrink-0 items-center gap-1 border-b border-border bg-surface pl-4 pr-1">
      <p className="min-w-0 flex-1 truncate text-xs text-text-secondary">{summary}</p>
      <button
        ref={opener} type="button" aria-label="Nearby settings" aria-haspopup="dialog" aria-expanded={open} aria-controls={`${id}-config`} onClick={() => onOpen(!open)}
        className="flex h-11 w-11 flex-shrink-0 items-center justify-center"
      >
        <span aria-hidden="true" className="flex h-7 w-9 items-center justify-center gap-[3px] rounded-full bg-surface-raised/80 opacity-90">
          {[0, 1, 2].map(i => <span key={i} className="h-1 w-1 rounded-full bg-text-secondary" />)}
        </span>
      </button>
      {open && (
        <div id={`${id}-config`} role="dialog" aria-label="Nearby settings" data-nearby-config className="absolute inset-x-3 top-12 z-20 rounded-2xl border border-border bg-surface p-4 shadow-xl">
          <label htmlFor={`${id}-area`} className="text-xs font-semibold text-text-secondary">Discovery area</label>
          <select ref={areaSelect} id={`${id}-area`} value={draft} onChange={event => setDraft(event.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-text-primary">
            {saved === null && <option value="" disabled>Choose an area</option>}
            {discoveryAreas(city).map(name => <option key={name} value={name}>{name}{name === saved ? ' (saved)' : ''}</option>)}
          </select>
          <p className="mt-2 text-xs text-text-muted">{saved === null ? 'This choice lasts for this visit only.' : `Your saved discovery area is ${saved}.`} Your device location isn't used.</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={apply} disabled={!draft} className="min-h-11 flex-1 rounded-xl bg-brand px-4 text-sm font-semibold text-on-brand disabled:opacity-50">Apply</button>
            <button type="button" onClick={() => { onArea(null); onOpen(false); opener.current?.focus() }} disabled={!canReset} className="min-h-11 flex-1 rounded-xl border border-border px-4 text-sm font-semibold text-text-secondary disabled:opacity-50">{saved === null ? 'Clear area' : 'Reset to saved area'}</button>
            <button type="button" onClick={close} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-text-muted">Close</button>
          </div>
        </div>
      )}
    </div>
  )
}

function ChannelMessage({ message, action, onAction }: { message: string; action: string; onAction: () => void }) {
  return (
    <div className="flex flex-col items-center px-8 py-16 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-raised text-text-muted"><IconUser size={24} /></span>
      <div className="mt-4 font-display text-xl font-semibold">{message}</div>
      <Button onClick={onAction} style={{ marginTop: 20 }}>{action}</Button>
    </div>
  )
}

/** Home's Seller Stories row (PR-003): one avatar per Seller with live Stories, ringed until its Stories are seen. */
function StoriesRow({ groups, seen, onOpen }: { groups: readonly SellerStoryGroup[]; seen: readonly StoryId[]; onOpen: (group: SellerStoryGroup) => void }) {
  return (
    <div role="list" aria-label="Seller Stories" className="flex gap-1 overflow-x-auto px-3 pb-1.5">
      {groups.map(group => {
        const seller = SELLERS[group.seller]
        const unseen = group.stories.some(story => !seen.includes(story.id))
        return (
          <div key={group.seller} role="listitem" className="flex-shrink-0">
            <button onClick={() => onOpen(group)} aria-label={`${seller.name} story${unseen ? ', new' : ''}`} className="flex w-16 flex-col items-center gap-0.5">
              <span className={`rounded-full p-[2px] ${unseen ? 'bg-gradient-to-tr from-brand to-[var(--adulis-story-ring)]' : 'bg-border-strong'}`}>
                <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-surface bg-brand-muted text-[11px] font-bold text-brand-dark"><Pic src={liveSellerLogo(group.seller)}>{initials(seller.name)}</Pic></span>
              </span>
              <span className="w-full truncate text-center text-[10px] text-text-secondary">{seller.name}</span>
            </button>
          </div>
        )
      })}
    </div>
  )
}

/**
 * A Seller's Stories (PR-003): lightweight and view-only. The Seller, the Story's media, its text, the Product's active
 * discount where it is a discount Story, and its linked Product or Scene. No replies, reactions or comments.
 */
function StoryViewer({ group, at, onClose, onProduct, onPost, onAuthored }: {
  group: SellerStoryGroup; at: Moment; onClose: () => void; onProduct: (id: ProductId) => void; onPost: (id: ShoppablePostId) => void; onAuthored: (view: AuthoredView) => void
}) {
  const [index, setIndex] = useState(0)
  const story = group.stories[Math.min(index, group.stories.length - 1)]
  const seller = SELLERS[group.seller]
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => { close.current?.focus() }, [])
  const kind = { discount: 'Discount', update: 'Update', promotion: 'Promotion' }[story.kind]
  return (
    <div role="dialog" aria-modal="true" aria-label={`${seller.name} story`} onKeyDown={event => { if (event.key === 'Escape') onClose() }} className="absolute inset-0 z-40 flex flex-col bg-ink text-white">
      {group.stories.length > 1 && (
        <div aria-hidden="true" className="flex gap-1 px-4 pt-3">{group.stories.map((s, i) => <span key={s.id} className={`h-0.5 flex-1 rounded-full ${i <= index ? 'bg-white' : 'bg-white/30'}`} />)}</div>
      )}
      <div className="flex flex-shrink-0 items-center gap-3 px-4 py-3">
        <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-brand-muted text-xs font-bold text-brand-dark"><Pic src={liveSellerLogo(group.seller)}>{initials(seller.name)}</Pic></span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{seller.name}</div>
          <div className="text-xs text-white/70">{trustLabel(trustAt(group.seller, at))} seller · {story.hoursLeft !== undefined ? formatLeft(Math.round(story.hoursLeft * 60)) : formatAge(story.posted, at.at)}</div>
        </div>
        <button ref={close} onClick={onClose} aria-label="Close story" style={ON_PHOTO} className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-white/15 text-lg">×</button>
      </div>
      <div className="relative mx-4 min-h-0 flex-1 overflow-hidden rounded-2xl" style={{ background: 'linear-gradient(160deg, #6B5444 0%, #2E2520 100%)' }}>
        {story.image ? <img src={story.image} alt={story.alt || `${seller.name} story`} className="h-full w-full object-cover" /> : <Placeholder label={`${seller.name} story media`} initialsOf={seller.name} dark className="h-full w-full text-5xl" />}
        <span className="absolute left-3 top-3 rounded-full bg-black/45 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider">{kind}</span>
      </div>
      <div className="flex-shrink-0 px-4 pb-5 pt-4">
        <p className="text-base leading-snug">{story.text}</p>
        {story.product && (
          <div className="mt-3 rounded-xl bg-surface p-3 text-text-primary">
            <div className="text-sm font-semibold">{PRODUCTS[story.product].name}</div>
            <PriceTag productId={story.product} ends={story.kind === 'discount'} className="mt-1" />
          </div>
        )}
        {story.authoredLink && <div className="mt-3 rounded-xl bg-surface p-3 text-sm font-semibold text-text-primary">{story.authoredLink.label}</div>}
        <div className="mt-3 flex gap-2">
          {story.authoredLink && <Button style={{ flex: 1 }} onClick={() => onAuthored({ kind: story.authoredLink!.kind, id: story.authoredLink!.id })}>{story.authoredLink.kind === 'product' ? 'View Product' : 'View Scene'}</Button>}
          {story.product && <Button style={{ flex: 1 }} onClick={() => onProduct(story.product!)}>View Product</Button>}
          {!story.product && story.post && <Button style={{ flex: 1 }} onClick={() => onPost(story.post!)}>View Scene</Button>}
          {index < group.stories.length - 1 && <Button variant="secondary" onClick={() => setIndex(i => i + 1)}>Next</Button>}
        </div>
      </div>
    </div>
  )
}

/**
 * A Scene as a feed item (specification §7; PR-003; BUYER-009): the Seller and actual public Trust level (rule 14.6) with Follow and More above the photo; the
 * photo itself in its natural proportions (a pending photo is a 4:5 placeholder labelled "Photo pending"), with no hotspots; under it the Scene's actions,
 * then a short caption. No card: no border, shadow or fixed height, so Scenes follow one another in a continuous feed. Prices, stock and variants stay with the
 * Products. Actions (PR-004, FR-027): Like, Save, Share and Reviews, and Explore the Scene (Chat lives inside Explore the Scene), the primary one; Follow (Seller-level) and More above.
 * No reposts or public Like counts.
 */
function ShoppablePostUnit({ postId, at, following, liked, saved, onExplore, onSeller, onFollow, onLike, onSave, onShare, onReviews, onMore }: {
  postId: ShoppablePostId; at: Moment; following: boolean; liked: boolean; saved: boolean
  onExplore: () => void; onSeller: () => void; onFollow: () => void
  onLike: () => void; onSave: () => void; onShare: () => void; onReviews: () => void; onMore: () => void
}) {
  const post = SHOPPABLE_POSTS[postId]
  const seller = SELLERS[post.seller]
  const photo = liveScenePhoto(postId)
  const label = `${seller.name} Scene: ${post.title}`
  return (
    <article aria-label={`${post.title}, by ${seller.name}`} data-feed-item className="pb-5">
      {/* Buttons take their text size from their row (index.css sets `font: inherit` on buttons). */}
      <div className="flex items-center gap-2 px-3 py-1.5 text-xs">
        <button onClick={onSeller} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-brand-muted text-xs font-bold text-brand-dark"><Pic src={liveSellerLogo(post.seller)}>{initials(seller.name)}</Pic></span>
          <span className="truncate text-sm font-semibold text-text-primary">{seller.name}</span>
          <span className="flex-shrink-0 rounded-full bg-success-bg px-2 py-0.5 text-[10px] font-semibold text-success">{trustLabel(trustAt(post.seller, at))}</span>
        </button>
        <button onClick={onFollow} className="flex-shrink-0 rounded-full border border-border-strong px-3 py-1 text-xs font-semibold text-text-primary">{following ? 'Following' : 'Follow'}</button>
        <button onClick={onMore} aria-label="More options" className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-sm font-semibold text-text-secondary">•••</button>
      </div>
      {/* The feed's media stays clean: no hotspots here. A Buyer enters Explore the Scene on purpose before choosing exact Product locations
          (Engagement System & Metrics Knowledge Base v1.0). The photo opens Explore the Scene; its focus outline is drawn inside the edge. */}
      <div className="relative w-full" style={{ background: SCENE_MEDIA }}>
        <Placeholder label={label} initialsOf={post.title} dark pending photo={photo} imgClassName="block h-auto w-full" className="aspect-[4/5] w-full text-6xl" />
        <button onClick={onExplore} aria-label={`Explore the Scene: ${post.title}, by ${seller.name}`} style={{ ...ON_PHOTO, ...INSET_FOCUS }} className="absolute inset-0 h-full w-full" />
      </div>
      {/* The Scene's actions. Like and Save are toggles (Like is the Scene's, never its Products'; Save keeps the Scene itself); no counts are shown.
          Explore the Scene is the primary action. */}
      <div className="flex items-center px-1.5 pt-1.5 text-xs font-semibold">
        <button onClick={onLike} aria-label="Like" aria-pressed={liked} className={`flex h-9 w-9 items-center justify-center rounded-full ${liked ? 'text-like' : 'text-text-secondary'}`}><HeartIcon filled={liked} /></button>
        <button onClick={onSave} aria-label="Save" aria-pressed={saved} className={`flex h-9 w-9 items-center justify-center rounded-full ${saved ? 'text-brand-text' : 'text-text-secondary'}`}><BookmarkIcon filled={saved} /></button>
        <button onClick={onShare} aria-label="Share" title="Share" data-share className="flex h-9 w-9 items-center justify-center rounded-full text-text-secondary"><ShareIcon /></button>
        <button onClick={onReviews} aria-label="Reviews" className="flex h-9 w-9 items-center justify-center rounded-full text-text-secondary"><StarIcon /></button>
        <span className="flex-1" />
        <button onClick={onExplore} className="mr-1.5 whitespace-nowrap rounded-full bg-brand px-3.5 py-2 text-on-brand">Explore the Scene</button>
      </div>
      {/* One line of caption: the whole caption is on the Scene itself. Margins, not padding, around it: a clamped line would show through padding. */}
      <p className="mx-3 mb-1 mt-1 line-clamp-1 text-[13px] leading-snug text-text-secondary">{post.caption}</p>
    </article>
  )
}

/** A Product Post as a Discounts or Locally Made unit (rules 2.11–2.13), with its Seller's actual public Trust level. */
function ProductPostCard({ productId, at, ends, onOpen }: { productId: ProductId; at: Moment; ends?: boolean; onOpen: () => void }) {
  const product = PRODUCTS[productId]
  const available = isPurchasableAt(productId, at)
  const body = (
    <>
      <Placeholder label={product.name} photo={livePhoto(productId)} pending className="aspect-[4/5] w-24 flex-shrink-0 rounded-xl text-lg" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-xs text-text-muted">{SELLERS[product.seller].name} · {trustLabel(trustAt(product.seller, at))}</span>
        <span className="mt-1 text-sm font-semibold leading-snug text-text-primary">{product.name}</span>
        {available ? <PriceTag productId={productId} ends={ends} className="mt-2" /> : <span className="mt-2 text-sm font-semibold text-text-muted">Currently unavailable</span>}
      </span>
    </>
  )
  // An unavailable Product stays visible and clearly marked, with no price (rules 1.8, 2.13). It still opens its Product
  // Post, which offers nothing for purchase: not purchasable doesn't mean not viewable. The scroll margin leaves room for
  // the keyboard focus outline when focus scrolls a card into view at the edge of the list.
  return (
    <button data-feed-item onClick={onOpen} className="flex w-full scroll-my-2 items-center gap-3 py-1 text-left">
      {body}<IconChevronRight size={16} />
    </button>
  )
}

/**
 * The Product's current price. With an active discount (DEMO_DATA › Discounts) it shows the discounted price, the
 * regular price struck through and the saving, and the end date where set. Cart and Checkout charge the same current
 * price (WO-006 requirement 10).
 */
/**
 * The Product's photographs as the Seller added them (BUYER-FIX-02): previous/next (buttons and arrow keys), a "Photo n of m" status, thumbnails, and a zoom
 * view inside the phone (zoom in/out, scroll to pan, Escape or Close to leave). One photo shows no navigation. The first photo keeps the Product's name as its alt text.
 */
function ProductGallery({ productId, name }: { productId: ProductId; name: string }) {
  // ASSET-IMPORT-02: a photo that fails to load (supplied photographs are absent on a clean checkout) leaves the gallery; none left = the placeholder.
  const [failed, setFailed] = useState<readonly string[]>([])
  const photos = livePhotos(productId).filter(src => !failed.includes(src))
  const drop = (src: string) => () => setFailed(f => [...f, src])
  const [index, setIndex] = useState(0)
  const [zoom, setZoom] = useState<number | null>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const n = photos.length
  const current = Math.min(index, Math.max(0, n - 1))
  const go = (step: number) => setIndex((current + step + n) % n)
  const alt = (i: number) => (i === 0 ? name : `${name}, photo ${i + 1} of ${n}`)
  const close = () => { setZoom(null); opener.current?.focus() }
  useEffect(() => {
    if (zoom === null) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [zoom === null])
  if (n === 0) return <Placeholder label={name} className="h-80 w-full text-5xl" />
  return (
    <>
      <div role="group" aria-roledescription="carousel" aria-label={`${name} photos`} onKeyDown={e => { if (n > 1 && e.key === 'ArrowLeft') go(-1); if (n > 1 && e.key === 'ArrowRight') go(1) }}>
        <div className="relative">
          <button ref={opener} type="button" onClick={() => setZoom(1)} aria-label={`Zoom photo ${current + 1} of ${n}`} className="block w-full"><img src={photos[current]} alt={alt(current)} onError={drop(photos[current])} className="h-80 w-full object-cover" /></button>
          {n > 1 && (
            <>
              <button type="button" onClick={() => go(-1)} aria-label="Previous photo" className="absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white">‹</button>
              <button type="button" onClick={() => go(1)} aria-label="Next photo" className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white">›</button>
              <span role="status" aria-live="polite" className="absolute bottom-2 right-3 rounded-full bg-black/55 px-2 py-0.5 text-xs font-semibold text-white">Photo {current + 1} of {n}</span>
            </>
          )}
        </div>
        {n > 1 && (
          <ul className="flex gap-2 overflow-x-auto px-5 pt-3" aria-label="Photo thumbnails">
            {photos.map((src, i) => (
              <li key={i}><button type="button" onClick={() => setIndex(i)} aria-label={`Show photo ${i + 1} of ${n}`} aria-current={i === current} className={`block h-14 w-14 overflow-hidden rounded-lg border-2 ${i === current ? 'border-brand' : 'border-transparent'}`}><img src={src} alt="" loading="lazy" onError={drop(src)} className="h-full w-full object-cover" /></button></li>
            ))}
          </ul>
        )}
      </div>
      {zoom !== null && (
        <div role="dialog" aria-modal="true" aria-label={`${name}, photo zoom`} className="absolute inset-0 z-50 flex flex-col bg-black">
          <div className="flex items-center justify-between gap-2 p-3 text-white">
            <span role="status" aria-live="polite" className="text-sm font-semibold">Photo {current + 1} of {n} · {Math.round(zoom * 100)}%</span>
            <span className="flex gap-2">
              <button type="button" onClick={() => setZoom(z => Math.max(1, (z ?? 1) - 1))} disabled={zoom <= 1} aria-label="Zoom out" className="h-9 w-9 rounded-full bg-white/15 disabled:opacity-40">−</button>
              <button type="button" onClick={() => setZoom(z => Math.min(3, (z ?? 1) + 1))} disabled={zoom >= 3} aria-label="Zoom in" className="h-9 w-9 rounded-full bg-white/15 disabled:opacity-40">+</button>
              <button type="button" autoFocus onClick={close} aria-label="Close zoom" className="h-9 rounded-full bg-white/15 px-3 text-sm font-semibold">Close</button>
            </span>
          </div>
          <div className="relative flex-1 overflow-auto" tabIndex={0} aria-label="Zoomed photo, scroll to move around">
            <img src={photos[current]} alt={alt(current)} onError={drop(photos[current])} style={{ width: `${zoom * 100}%`, maxWidth: 'none', height: zoom === 1 ? '100%' : 'auto' }} className="object-contain" />
          </div>
          {n > 1 && (
            <div className="flex items-center justify-between p-3 text-white">
              <button type="button" onClick={() => go(-1)} aria-label="Previous photo in zoom" className="h-9 rounded-full bg-white/15 px-4 text-sm">‹ Previous</button>
              <button type="button" onClick={() => go(1)} aria-label="Next photo in zoom" className="h-9 rounded-full bg-white/15 px-4 text-sm">Next ›</button>
            </div>
          )}
        </div>
      )}
    </>
  )
}

function PriceTag({ productId, size = 'sm', ends, className = '' }: { productId: ProductId; size?: 'sm' | 'lg'; ends?: boolean; className?: string }) {
  const product = PRODUCTS[productId]
  const discount = activeDiscount(productId)
  const main = size === 'lg' ? 'text-xl' : 'text-sm'
  if (!discount) return <span className={`block ${main} font-bold text-brand-text ${className}`}>{formatEtb(product.price)}</span>
  return (
    <span className={`flex flex-wrap items-baseline gap-x-2 gap-y-0.5 ${className}`}>
      <span className={`${main} font-bold text-brand-text`}>{formatEtb(currentPrice(productId))}</span>
      <span className="text-xs text-text-muted line-through"><span className="sr-only">Regular price </span>{formatEtb(product.price)}</span>
      <span className="rounded-full bg-brand-muted px-1.5 py-0.5 text-[10px] font-bold text-brand-dark">−{discount.percent}%</span>
      {ends && discount.ends && <span className="text-xs text-text-muted">Ends {formatDayMonth(discount.ends)}</span>}
    </span>
  )
}

/** The Product's current price within a line of text: with an active discount, the regular price follows struck through. */
function InlinePrice({ productId }: { productId: ProductId }) {
  if (!activeDiscount(productId)) return <>{formatEtb(PRODUCTS[productId].price)}</>
  return <>{formatEtb(currentPrice(productId))} <span className="font-normal text-text-muted line-through"><span className="sr-only">Regular price </span>{formatEtb(PRODUCTS[productId].price)}</span></>
}

// Where Explore the Scene's hotspots sit, hotspot n on the nth tagged Product. DEMO_DATA gives each Scene a hotspot count
// and its tagged Products in order but no positions, so these places are illustrative only and never Product data.
const EXPANDED_SPOTS = [{ left: '55%', top: '39%' }, { right: '12%', top: '59%' }, { left: '16%', top: '64%' }]

// The neutral backdrop behind a Scene's image placeholder.
const SCENE_MEDIA = 'linear-gradient(160deg, #6B5444 0%, #2E2520 100%)'

/**
 * Explore the Scene (PR-004; Mobile App design §24, Scene Explorer): the Scene's media with its exact product hotspots,
 * and every tagged Product below it. The navigation bar gives way to it: about 5% header, 70% media, 25% Products.
 * Hotspots and the list share one selection: choosing either selects the Product in both and shows its preview. Each
 * Product shows its current price and availability; an unavailable one stays listed and clearly labelled, and can't be
 * bought. View Product opens its full Product and orders nothing. The action row under the photograph (FR-027) has Chat, which opens the Seller
 * conversation with this Scene as its context, and Reviews, which opens the Scene's Reviews on the selected Product's tab, or on the first tagged Product's
 * when none is selected (PR-005).
 */
export function SceneExplorer({ postId, at, selected, onSelect, onBack, onSeller, onMore, onReviews, onChat, onView, onShare, linkSeller }: {
  postId: ShoppablePostId; at: Moment; selected: ProductId | null; onSelect: (id: ProductId) => void
  onBack: () => void; onSeller: () => void; onView: (id: ProductId) => void
  /** The Buyer app gives More and Reviews; the public Storefront (WEB-003) gives Share, shows the Seller as a link, and has no Buyer-only controls. */
  onMore?: () => void; onReviews?: () => void; onChat?: () => void; onShare?: () => void; linkSeller?: boolean
}) {
  const post = SHOPPABLE_POSTS[postId]
  const seller = SELLERS[post.seller]
  // The canonical hotspot count, hotspot n tied to the nth tagged Product. DEMO_DATA gives no coordinates, so where they
  // sit on the placeholder is illustrative; the list numbers its Products to match.
  const media = liveSceneMedia(postId)
  const scenePhoto = liveScenePhoto(postId)
  const [photoFailed, setPhotoFailed] = useState<string | null>(null)
  const [loaded, setLoaded] = useState<{ src: string; ratio: number } | null>(null)
  const photoShown = !!scenePhoto && scenePhoto !== photoFailed
  // ASSET-IMPORT-03: hotspots sit on the photograph's own frame (rendered whole at its aspect ratio, never cropped), so normalized coordinates stay exact at
  // every width. A dataset Scene shows only the pins its Seller placed on the CURRENT photo revision (none are invented; needs-review pins stay hidden);
  // an authored Scene hides hotspots the Seller has not confirmed after replacing its photo.
  const size = photoSize(scenePhoto)
  const ratio = loaded && loaded.src === scenePhoto ? loaded.ratio : size ? size.width / size.height : 0.8
  const pins = media ? [] : liveScenePins(postId)
  const at100 = (x: number, y: number) => ({ left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)' }) as const
  const markers = media ? media.spots.filter(sp => !sp.review && post.tags.includes(sp.product as ProductId)).map(sp => ({ product: sp.product as ProductId, n: sp.n, style: at100(sp.x, sp.y) as CSSProperties }))
    : pins.length ? (photoShown ? pins.filter(p => post.tags.includes(p.product as ProductId)).map(p => ({ product: p.product as ProductId, n: p.n, style: at100(p.x * 100, p.y * 100) as CSSProperties })) : [])
    : post.tags.slice(0, post.hotspots).map((product, i) => ({ product, n: i + 1, style: EXPANDED_SPOTS[i] as CSSProperties }))
  const current = selected && post.tags.includes(selected) ? selected : null
  // FR-001: a Product's number is its place in the Scene's composition. A positioned Scene shows it on the hotspot; an unpositioned dataset Scene (no coordinates, none invented) shows it in the list only.
  const shown = (id: ProductId, i: number) => markers.find(m => m.product === id)?.n ?? (post.positioned === false ? i + 1 : undefined)
  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-surface">
      {/* One row: on a phone every button here is 44 px, so the Seller is an avatar button beside the title, not a line. */}
      <div className="flex flex-shrink-0 items-center gap-2 border-b border-border px-3 py-1 text-xs">
        <IconButton label="Back" onClick={onBack}>‹</IconButton>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-base font-semibold leading-tight text-text-primary">Explore the Scene</h1>
          {linkSeller
            ? <p className="flex min-w-0 items-center gap-1 text-text-muted"><span className="min-w-0 flex-shrink-[3] truncate">{post.title} ·</span><button onClick={onSeller} data-seller-link className="min-w-0 flex-shrink truncate text-left font-semibold text-brand-text underline">{seller.name} {seller.handle}</button></p>
            : <p className="truncate text-text-muted">{post.title} · {seller.name}</p>}
        </div>
        <button onClick={onSeller} aria-label={`Seller: ${seller.name}`} className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-brand-muted text-[11px] font-bold text-brand-dark"><Pic src={liveSellerLogo(post.seller)}>{initials(seller.name)}</Pic></button>
        {onShare && <IconButton label="Share" onClick={onShare}><ShareIcon /></IconButton>}
        {onMore && <IconButton label="More options" onClick={onMore}>•••</IconButton>}
      </div>
      <div className="relative min-h-0 flex-[70]" style={{ background: SCENE_MEDIA }}>
        {!photoShown && <Placeholder label={`${seller.name} Scene: ${post.title}`} initialsOf={post.title} dark className="absolute inset-0 h-full w-full text-6xl" />}
        {photoShown && (
          <div className="absolute inset-0 flex items-center justify-center" style={{ containerType: 'size' }}>
            <div data-scene-frame className="relative" style={{ aspectRatio: ratio, width: `min(100cqw, calc(100cqh * ${ratio}))` }}>
              <img src={scenePhoto} alt={`${seller.name} Scene: ${post.title}`} decoding="async" {...size} onLoad={e => { const i = e.currentTarget; if (i.naturalWidth && i.naturalHeight) setLoaded({ src: scenePhoto ?? '', ratio: i.naturalWidth / i.naturalHeight }) }} onError={() => setPhotoFailed(scenePhoto ?? null)} className="block h-full w-full" />
              {markers.map(marker => <SceneMarker key={marker.product} marker={marker} on={marker.product === current} name={PRODUCTS[marker.product].name} onSelect={onSelect} />)}
            </div>
          </div>
        )}
        {/* ASSET-IMPORT-02/03: a supplied photograph without placed pins (none are invented) says its tagged Products are listed below. */}
        {post.positioned === false && !markers.length && <span role="status" className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white">{photoShown ? 'Tagged Products are listed below' : 'Photo pending · tagged Products are listed below'}</span>}
        {!photoShown && markers.map(marker => <SceneMarker key={marker.product} marker={marker} on={marker.product === current} name={PRODUCTS[marker.product].name} onSelect={onSelect} />)}
      </div>
      {/* FR-027: Chat and Reviews together, one compact row on the photograph's lower edge, above the tagged Products. The Storefront (read-only) gives neither, so no row; the public browser Buyer is this app and keeps it (Chat asks to install). */}
      {(onChat || onReviews) && (
        <div data-explore-actions className="flex flex-shrink-0 items-center gap-2 border-t border-border bg-surface px-3 py-1.5 text-xs font-semibold">
          {onChat && <button onClick={onChat} style={ON_PHOTO} className="flex items-center gap-1.5 rounded-full border border-border-strong px-3 py-1.5 text-text-primary"><ChatBubbleIcon /> Chat</button>}
          {onReviews && <button onClick={onReviews} style={ON_PHOTO} className="flex items-center gap-1.5 rounded-full border border-border-strong px-3 py-1.5 text-text-primary"><StarIcon /> Reviews</button>}
        </div>
      )}
      <div className="flex min-h-[156px] flex-[25] flex-col gap-2 border-t border-border px-3 pb-3 pt-2.5">
        {post.tags.length === 0 ? <p className="text-sm text-text-muted">No products are tagged in this Scene.</p> : (
          <>
            <ScenePreview productId={current} at={at} onView={onView} spots={markers.length > 0} />
            <div role="list" aria-label="Products in this Scene" className="flex gap-2 overflow-x-auto pb-0.5 text-xs">
              {post.tags.map((id, i) => {
                const on = id === current
                const available = isPurchasableAt(id, at)
                return (
                  <div key={id} role="listitem" className="flex-shrink-0">
                    <button
                      onClick={() => onSelect(id)}
                      aria-pressed={on}
                      aria-label={`${PRODUCTS[id].name}, ${formatEtb(currentPrice(id))}${available ? '' : `, ${availabilityText(id)}`}`}
                      className={`flex w-44 items-center gap-2 rounded-xl border p-1.5 text-left ${on ? 'border-brand bg-brand-muted' : 'border-border bg-surface'}`}
                    >
                      <span className="relative flex-shrink-0">
                        <Placeholder label={PRODUCTS[id].name} photo={livePhoto(id)} className="h-10 w-10 rounded-lg text-[10px]" />
                        {shown(id, i) !== undefined && <span aria-hidden="true" data-scene-number={shown(id, i)} className="absolute -left-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-brand text-[9px] font-bold text-on-brand">{shown(id, i)}</span>}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-text-primary">{PRODUCTS[id].name}</span>
                        <span className={`block truncate ${available ? 'text-brand-text' : 'text-text-secondary'}`}>{formatEtb(currentPrice(id))}</span>
                        {!available && <span className="block truncate text-[10px] font-semibold text-text-muted">{availabilityText(id)}</span>}
                      </span>
                    </button>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/** A hotspot on Explore the Scene's photo (positioned by its caller), the same control with or without a photograph. */
function SceneMarker({ marker, on, name, onSelect }: { marker: { product: ProductId; n: number; style: CSSProperties }; on: boolean; name: string; onSelect: (id: ProductId) => void }) {
  return (
    <button onClick={() => onSelect(marker.product)} aria-label={name} aria-pressed={on} data-hotspot={marker.n} style={{ ...marker.style, ...ON_PHOTO }}
      className={`absolute flex items-center justify-center rounded-full border-2 text-xs font-bold shadow-lg ${on ? 'h-11 w-11 border-brand bg-surface text-brand-text ring-4 ring-white/40' : 'h-9 w-9 border-white bg-brand text-on-brand'}`}>
      {marker.n}
    </button>
  )
}

/**
 * The selected Product's preview in Explore the Scene: its image, name, current price and availability, and View Product.
 * An unavailable Product keeps its current price, labelled "Currently unavailable", with no purchase action here or on
 * its Product Post.
 */
function ScenePreview({ productId, at, onView, spots }: { productId: ProductId | null; at: Moment; onView: (id: ProductId) => void; spots: boolean }) {
  // BUG-29B-1: a Scene with no hotspot on its photo does not ask the Buyer to choose one.
  if (!productId) return <p className="flex min-h-14 items-center rounded-xl bg-surface-raised px-3 text-xs text-text-muted">{spots ? 'Choose a hotspot or a product to preview it.' : 'Choose a product to preview it.'}</p>
  const product = PRODUCTS[productId]
  const available = isPurchasableAt(productId, at)
  return (
    <div role="region" aria-label="Product preview" aria-live="polite" className="flex items-center gap-3 rounded-xl bg-surface-raised p-2">
      <Placeholder label={product.name} photo={productId ? livePhoto(productId) : undefined} className="h-14 w-14 flex-shrink-0 rounded-lg text-xs" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-text-primary">{product.name}</div>
        <PriceTag productId={productId} />
        <div className={`text-xs ${available ? 'text-success' : 'font-semibold text-text-muted'}`}>{availabilityText(productId)}</div>
      </div>
      <Button size="sm" disabled={!isBuyerVisibleAt(productId, at)} onClick={() => onView(productId)}>View Product</Button>
    </div>
  )
}

/**
 * A bottom sheet inside the phone. Escape closes it, as in the sign-in request, and closing returns focus to its opener.
 * A tall sheet keeps one height and lets its content scroll its own parts.
 */
export function BottomSheet({ title, label, tall, onClose, children }: { title: string; label?: string; tall?: boolean; onClose: () => void; children: (dismiss: () => void) => ReactNode }) {
  const titleId = useId()
  const [trigger] = useState(() => document.activeElement)
  const dismiss = () => {
    onClose()
    if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
  }
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') dismiss() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  return (
    <div onClick={dismiss} className="absolute inset-0 z-50 flex flex-col justify-end bg-black/45" role="presentation">
      <div onClick={e => e.stopPropagation()} className={`${tall ? 'flex h-[85%] flex-col' : 'max-h-[85%] overflow-y-auto'} rounded-t-3xl bg-surface px-5 pb-7 pt-3 shadow-xl`} role="dialog" aria-modal="true" aria-label={label} aria-labelledby={label ? undefined : titleId}>
        <div className="mx-auto mb-4 h-1 w-9 flex-shrink-0 rounded-full bg-border-strong" />
        <div className="mb-3 flex flex-shrink-0 items-center justify-between gap-3">
          <div id={titleId} className="font-display text-lg font-semibold">{title}</div>
          <IconButton label="Close" onClick={dismiss}>×</IconButton>
        </div>
        {children(dismiss)}
      </div>
    </div>
  )
}

/** An entitlement's key among this session's Reviews: one Review per type, qualifying Order and Product or Seller. */
const entitlementKey = (e: ReviewEntitlement) => `${e.kind}:${e.order}:${e.kind === 'product' ? e.product : e.seller}`
const tabTakes = (tab: ReviewTab, e: ReviewEntitlement) => (tab.kind === 'product' ? e.kind === 'product' && e.product === tab.product : e.kind === 'seller' && e.seller === tab.seller)

/** A Review as a Reviews tab shows it: DEMO_DATA's, with this session's edit on top, or one written in this session. */
type ShownReview = {
  key: string; buyer: BuyerId; rating: number; text: string; written: CalendarDate | Moment; variant?: string; products?: readonly ProductId[]
  edited: boolean
  /** SIM-003: written in this session of the internal simulation, so not a verified purchase. */
  simulated?: boolean
  /** The signed-in Buyer's entitlement behind it, when it's hers: she edits it, and doesn't report it. */
  own?: ReviewEntitlement
}

/** A tab's Reviews, newest first: this session's new ones, then DEMO_DATA's (with any edit). Everyone sees them all. */
function shownReviews(tab: ReviewTab, at: Moment, mine: Partial<Record<string, SessionReview>>, entitlements: readonly ReviewEntitlement[]): ShownReview[] {
  const canonical = tab.kind === 'product' ? productReviewsAt(tab.product, at) : sellerReviewsAt(tab.seller, at)
  const session = Object.values(mine).filter((r): r is SessionReview => r !== undefined && tabTakes(tab, r.entitlement))
  const own = (order: OrderId) => entitlements.find(e => e.order === order && tabTakes(tab, e))
  const fresh = session.filter(r => !canonical.some(entry => entry.order === r.entitlement.order)).map(r => {
    const e = r.entitlement
    const line = e.kind === 'product' ? ORDERS[e.order].lines.find(l => l.product === e.product) : undefined
    const products = e.kind === 'seller' ? [...new Set(ORDERS[e.order].lines.map(l => l.product))] : undefined
    return { key: entitlementKey(e), buyer: ORDERS[e.order].buyer, rating: r.rating, text: r.text, written: r.written, variant: line && lineOptions(line), products, edited: false, own: own(e.order) }
  })
  const written = canonical.map(entry => {
    const edit = session.find(r => r.entitlement.order === entry.order)
    return { key: entry.review, buyer: entry.buyer, rating: edit ? edit.rating : entry.rating, text: edit?.text || entry.text, written: entry.written, variant: entry.variant, products: entry.products, simulated: entry.simulated, edited: Boolean(edit), own: own(entry.order) }
  })
  return [...fresh, ...written]
}

/**
 * Reviews (PR-005; Engagement System & Metrics Knowledge Base v1.0). From a Product: exactly two tabs, Product Review
 * (the default) and Seller Review. From a Scene: one Product Review tab per distinct tagged Product, in tag order, then
 * Seller Review; it opens on the first Product, or on the one selected in Explore the Scene. The tabs scroll sideways on
 * a phone and never wrap. Everyone reads every Review, purchase or not. Only a Buyer whose Review Grant covers the
 * Product or Seller sees Write Review; nobody else sees any writing control. Product Quality and Seller Service stay
 * separate ratings, and Scene Likes touch neither. No comments or discussion.
 */
function ReviewsSheet({ label, subtitle, scene, tabs, initial, compose, at, signedIn, entitlements, mine, onWrite, onSignInToReport, onProduct, onClose }: {
  label: string; subtitle: string; scene: boolean; tabs: readonly ReviewTab[]; initial: number
  /** An entitlement to write its Review straight away, as Purchased Products' Write Review does (PR-006). */
  compose?: ReviewEntitlement
  at: Moment
  signedIn: boolean; entitlements: readonly ReviewEntitlement[]; mine: Partial<Record<string, SessionReview>>
  onWrite: (entitlement: ReviewEntitlement, rating: number, text: string) => void; onSignInToReport: () => void
  onProduct: (id: ProductId) => void; onClose: () => void
}) {
  const [index, setIndex] = useState(initial)
  // The form over the tabs, if any: writing or editing a Review, or reporting one.
  const [composer, setComposer] = useState<ReviewEntitlement | null>(compose ?? null)
  const [reporting, setReporting] = useState<string | null>(null)
  const [reported, setReported] = useState<readonly string[]>([])
  const list = useRef<HTMLDivElement>(null)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])
  const id = useId()
  const tab = tabs[index]
  // Keep the selected tab in view, as Home's channels do: from Explore the Scene it may be the third Product.
  useEffect(() => {
    const bar = list.current, el = tabRefs.current[index]
    if (!bar || !el) return
    const left = index === 0 ? 0 : el.offsetLeft - 16
    const right = index === tabs.length - 1 ? bar.scrollWidth : el.offsetLeft + el.offsetWidth + 16
    if (left < bar.scrollLeft) bar.scrollLeft = left
    else if (right > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = right - bar.clientWidth
  }, [index, composer, reporting, tabs.length])
  const move = (to: number) => { const next = (to + tabs.length) % tabs.length; setIndex(next); tabRefs.current[next]?.focus() }
  const reviews = shownReviews(tab, at, mine, entitlements)
  // The next entitlement still unused for this tab: one Review per Buyer, Product or Seller, and qualifying Order.
  const next = entitlements.find(e => tabTakes(tab, e) && !e.review && !mine[entitlementKey(e)])
  const report = (key: string) => (signedIn ? setReporting(key) : onSignInToReport())
  return (
    <BottomSheet title="Reviews" label={label} tall onClose={onClose}>
      {() => composer ? (
        <ReviewComposer
          entitlement={composer}
          existing={mine[entitlementKey(composer)] ?? (composer.review ? { rating: composer.kind === 'product' ? REVIEWS[composer.review].productQuality.find(q => q.product === composer.product)!.rating : REVIEWS[composer.review].sellerService, text: REVIEWS[composer.review].text } : undefined)}
          onCancel={() => setComposer(null)}
          onSubmit={(rating, text) => { onWrite(composer, rating, text); setComposer(null) }}
        />
      ) : reporting ? (
        <ReviewReport onCancel={() => setReporting(null)} onDone={() => { setReported(keys => [...keys, reporting]); setReporting(null) }} />
      ) : (
        <>
          <p className="-mt-2 mb-2 flex-shrink-0 truncate text-xs text-text-muted">{subtitle}</p>
          <div className="relative -mx-5 flex-shrink-0 border-b border-border">
            <div ref={list} role="tablist" aria-label="Review types" className="flex overflow-x-auto px-3">
              {tabs.map((t, i) => (
                <button
                  key={t.kind === 'product' ? t.product : 'seller'}
                  ref={el => { tabRefs.current[i] = el }}
                  id={`${id}-tab-${i}`}
                  role="tab"
                  aria-selected={i === index}
                  aria-controls={`${id}-panel`}
                  tabIndex={i === index ? 0 : -1}
                  style={INSET_FOCUS}
                  onClick={() => setIndex(i)}
                  onKeyDown={event => {
                    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[event.key]
                    if (to === undefined) return
                    event.preventDefault()
                    move(to)
                  }}
                  className={`flex-shrink-0 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm ${i === index ? 'border-brand font-semibold text-text-primary' : 'border-transparent text-text-muted'}`}
                >
                  {t.kind === 'seller' ? 'Seller Review' : scene ? PRODUCTS[t.product].name : 'Product Review'}
                </button>
              ))}
            </div>
          </div>
          <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${index}`} className="-mx-5 min-h-0 flex-1 overflow-y-auto px-5 pt-4">
            {tab.kind === 'product' ? <ProductQualitySummary productId={tab.product} at={at} onView={scene ? onProduct : undefined} /> : <SellerServiceSummary sellerId={tab.seller} at={at} />}
            {next && (
              <div className="mt-3">
                <Button size="lg" onClick={() => setComposer(next)} style={{ width: '100%' }}>Write Review</Button>
                <p className="mt-1.5 text-center text-xs text-text-muted">From your completed Order {next.order}</p>
              </div>
            )}
            <div role="list" aria-label={tab.kind === 'product' ? 'Product Reviews' : 'Seller Reviews'} className="mt-1">
              {reviews.map(review => (
                <ReviewCard
                  key={review.key}
                  review={review}
                  kind={tab.kind}
                  reported={reported.includes(review.key)}
                  onEdit={review.own ? () => setComposer(review.own!) : undefined}
                  onReport={() => report(review.key)}
                />
              ))}
            </div>
            {reviews.length === 0 && (
              <div className="py-6 text-center">
                <div className="text-sm font-semibold text-text-primary">{tab.kind === 'product' ? 'No reviews for this Product yet' : 'No Seller Reviews yet'}</div>
                <p className="mt-1 text-xs text-text-muted">Reviews come from Buyers with a verified completed purchase.</p>
              </div>
            )}
          </div>
        </>
      )}
    </BottomSheet>
  )
}

/** A Product Review tab's Product Quality: the Product's own rating, never blended with its Seller's. */
function ProductQualitySummary({ productId, at, onView }: { productId: ProductId; at: Moment; onView?: (id: ProductId) => void }) {
  const quality = productQualityAt(productId, at)
  return (
    <div className="flex items-center gap-3 rounded-xl bg-surface-raised p-3">
      <div className="min-w-0 flex-1">
        {onView && <div className="truncate text-sm font-semibold text-text-primary">{PRODUCTS[productId].name}</div>}
        <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">Product Quality</div>
        <div className="flex items-center gap-2">
          <span className="font-display text-2xl font-semibold">{quality ? quality.average : '—'}</span>
          {quality && <Stars rating={Math.round(quality.average)} label={`Product Quality ${quality.average} out of 5`} />}
        </div>
        <div className="text-xs text-text-muted">{quality ? `${quality.ratings} verified buyer ratings` : quality === null ? 'No ratings yet' : '—'}</div>
      </div>
      {onView && <Button size="sm" variant="tertiary" disabled={!isBuyerVisibleAt(productId, at)} onClick={() => onView(productId)}>View Product</Button>}
    </div>
  )
}

/** The Seller Review tab's Seller Service: the Seller's own rating, from all its Orders' Reviews. */
function SellerServiceSummary({ sellerId, at }: { sellerId: SellerId; at: Moment }) {
  const service = sellerServiceAt(sellerId, at)
  return (
    <div className="rounded-xl bg-surface-raised p-3">
      <div className="truncate text-sm font-semibold text-text-primary">{SELLERS[sellerId].name}</div>
      <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">Seller Service</div>
      <div className="flex items-center gap-2">
        <span className="font-display text-2xl font-semibold">{service ? service.average : '—'}</span>
        {service && <Stars rating={Math.round(service.average)} label={`Seller Service ${service.average} out of 5`} />}
      </div>
      <div className="text-xs text-text-muted">{service ? `${service.ratings} verified buyer ratings` : '—'}</div>
      <p className="mt-2 text-xs leading-relaxed text-text-secondary">About the Seller's service: communication, Order handling, the accuracy of the Seller's information, and fulfilment and Handoff.</p>
    </div>
  )
}

/**
 * One Review in a Reviews tab: the reviewer, the tab's rating, the date, Verified Purchase (every Review comes from a
 * verified completed Order), the purchased variant or Products, and the text. The Buyer edits her own; anyone else's
 * can be reported. Nobody edits or removes another Buyer's Review, the Seller included.
 */
function ReviewCard({ review, kind, reported, onEdit, onReport }: { review: ShownReview; kind: ReviewTab['kind']; reported?: boolean; onEdit?: () => void; onReport?: () => void }) {
  const when = typeof review.written === 'string' ? review.written : review.written.at
  const name = shortName(BUYERS[review.buyer].name)
  return (
    <div role="listitem" aria-label={`Review by ${name}`} className="border-b border-border py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold">{name}{review.own && <span className="font-normal text-text-muted"> · You</span>}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <Stars rating={review.rating} label={`${kind === 'product' ? 'Product Quality' : 'Seller Service'} ${review.rating} out of 5`} />
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-success"><CheckIconSmall /> {review.simulated ? 'Simulated review, not a verified purchase' : 'Verified Purchase'}</span>
          </div>
        </div>
        <span className="flex-shrink-0 text-xs text-text-muted">{formatDate(when)}{review.edited ? ' · Edited' : ''}</span>
      </div>
      {kind === 'product' && review.variant && <div className="mt-1 text-xs text-text-muted">Purchased: {review.variant}</div>}
      {kind === 'seller' && review.products && <div className="mt-1 text-xs text-text-muted">Bought {review.products.map(p => PRODUCTS[p].name).join(' · ')}</div>}
      {review.text && <p className="mt-2 text-sm leading-relaxed text-text-secondary">{review.text}</p>}
      {(onEdit || onReport) && (
        <div className="mt-1 flex justify-end text-xs">
          {onEdit ? <button onClick={onEdit} className="font-semibold text-brand-text">Edit your review</button>
            : reported ? <span className="py-1 text-text-muted">Reported</span>
            : <button onClick={onReport} aria-label={`Report review by ${name}`} className="font-semibold text-text-muted">Report</button>}
        </div>
      )}
    </div>
  )
}

/**
 * Writing or editing one Review (PR-005): a Product Review rates Product Quality, a Seller Review Seller Service, each with
 * its own text. Editing changes that Review; it never adds a second one for the same purchase.
 */
function ReviewComposer({ entitlement, existing, onCancel, onSubmit }: {
  entitlement: ReviewEntitlement; existing?: { rating: number; text: string }; onCancel: () => void; onSubmit: (rating: number, text: string) => void
}) {
  const [rating, setRating] = useState(existing?.rating ?? 0)
  const [text, setText] = useState(existing?.text ?? '')
  const product = entitlement.kind === 'product' ? entitlement.product : undefined
  const line = product && ORDERS[entitlement.order].lines.find(l => l.product === product)
  const type = product ? 'Product Review' : 'Seller Review'
  return (
    <div className="-mx-5 min-h-0 flex-1 overflow-y-auto px-5">
      <div className="font-display text-xl font-semibold">{existing ? `Edit your ${type}` : `Write a ${type}`}</div>
      <p className="mt-1 text-xs text-text-muted">{product ? PRODUCTS[product].name : SELLERS[entitlement.seller].name} · Order {entitlement.order}{line ? ` · ${lineOptions(line)}` : ''} · Verified Purchase</p>
      {product
        ? <RatingField label="Product Quality" description="Materials, workmanship and description accuracy" value={rating} onChange={setRating} />
        : <RatingField label="Seller Service" description="Communication, Order handling, information accuracy and fulfilment" value={rating} onChange={setRating} />}
      <div className="mt-6"><Textarea label={`Your ${type}`} value={text} onChange={e => setText(e.target.value)} rows={4} /></div>
      <div className="mt-5 flex gap-2">
        <Button variant="tertiary" onClick={onCancel}>Cancel</Button>
        <Button disabled={!rating} onClick={() => onSubmit(rating, text.trim())} style={{ flex: 1 }}>{existing ? 'Save changes' : 'Post review'}</Button>
      </div>
      <p className="mt-3 text-xs text-text-muted">{existing ? 'Saving updates this Review; it never adds a second one.' : 'One Review per purchase; you can edit it later.'} Prototype: kept for this session only.</p>
    </div>
  )
}

// Reasons to report a Review: the prototype report categories (specification §7) that fit a Review.
const REVIEW_REPORT_REASONS = REPORT_CATEGORIES.filter(reason => ['Spam or scam', 'Inappropriate or abusive content', 'Other'].includes(reason))

/** Report Review (PR-005): a utility, never a way for a Seller to edit or remove a Review. */
function ReviewReport({ onCancel, onDone }: { onCancel: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('')
  const [sent, setSent] = useState(false)
  if (sent) return (
    <div className="py-5 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success-bg text-success"><CheckIcon /></span>
      <div className="mt-4 font-display text-xl font-semibold">Report submitted</div>
      <p className="mt-1 text-sm text-text-muted">Adulis reviews reported Reviews. Sellers can't edit or remove Buyer Reviews.</p>
      <Button variant="tertiary" autoFocus onClick={onDone} style={{ marginTop: 16 }}>Back to Reviews</Button>
    </div>
  )
  return (
    <div className="-mx-5 min-h-0 flex-1 overflow-y-auto px-5">
      <div className="font-display text-xl font-semibold">Report Review</div>
      <p className="mt-1 text-xs text-text-muted">Select the reason that best describes the issue.</p>
      <div className="mt-4 flex flex-col gap-2">{REVIEW_REPORT_REASONS.map(value => <button key={value} onClick={() => setReason(value)} aria-pressed={reason === value} className={`rounded-xl border p-3 text-left text-sm font-semibold ${reason === value ? 'border-brand bg-brand-muted' : 'border-border'}`}>{value}</button>)}</div>
      <div className="mt-4 flex gap-2">
        <Button variant="tertiary" onClick={onCancel}>Cancel</Button>
        <Button disabled={!reason} onClick={() => setSent(true)} style={{ flex: 1 }}>Submit Report</Button>
      </div>
    </div>
  )
}

/** A Product's More (PR-005): its utility actions. Report Product; no social actions. */
function ProductMoreSheet({ productId, onClose, onReport }: { productId: ProductId; onClose: () => void; onReport: () => void }) {
  return (
    <BottomSheet title="More options" onClose={onClose}>
      {() => (
        <>
          <p className="-mt-1 mb-3 text-xs text-text-muted">{PRODUCTS[productId].name}</p>
          <Button size="lg" variant="tertiary" autoFocus onClick={onReport} style={{ width: '100%' }}>Report Product</Button>
        </>
      )}
    </BottomSheet>
  )
}

/** More (specification §7; PR-004): Not Interested where it applies, Hide and Report. No other actions. */
function MoreSheet({ postId, notInterested, onClose, onNotInterested, onHide, onReport }: { postId: ShoppablePostId; notInterested: boolean; onClose: () => void; onNotInterested: () => void; onHide: () => void; onReport: () => void }) {
  return (
    <BottomSheet title="More options" onClose={onClose}>
      {() => (
        <>
          <p className="-mt-1 mb-3 text-xs text-text-muted">{SHOPPABLE_POSTS[postId].title}</p>
          <div className="flex flex-col gap-2">
            {notInterested && <Button size="lg" variant="tertiary" autoFocus onClick={onNotInterested} style={{ width: '100%' }}>Not interested in this content</Button>}
            <Button size="lg" variant="tertiary" autoFocus={!notInterested} onClick={onHide} style={{ width: '100%' }}>Hide this Scene</Button>
            <Button size="lg" variant="tertiary" onClick={onReport} style={{ width: '100%' }}>Report</Button>
          </div>
        </>
      )}
    </BottomSheet>
  )
}

/**
 * Share names the Scene Post or Product Post, its Seller and the Seller's handle, never a URL: no Adulis web address
 * is approved (DEMO_DATA › Sellers). It's public, so no sign-in.
 */
function ShareSheet({ title, sellerId, onClose }: { title: string; sellerId: SellerId; onClose: () => void }) {
  const seller = SELLERS[sellerId]
  return (
    <BottomSheet title="Share" onClose={onClose}>
      {dismiss => (
        <>
          <div className="rounded-xl bg-surface-raised p-4">
            <div className="font-semibold">{title}</div>
            <div className="mt-1 text-sm text-text-secondary">{seller.name} · {seller.handle} on Adulis</div>
          </div>
          <div className="mt-3 rounded-xl bg-surface-raised p-3 text-xs leading-relaxed text-text-secondary">
            <span className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-text-muted">Prototype</span>
            No share link: Adulis has no approved web address yet, so sharing names the Seller's handle.
          </div>
          <Button size="lg" autoFocus onClick={dismiss} style={{ width: '100%', marginTop: 16 }}>Done</Button>
        </>
      )}
    </BottomSheet>
  )
}

/** A brief confirmation. The live region stays mounted so each new message is announced. */
function Toast({ message, action, onAction }: { message: string | null; action?: string; onAction?: () => void }) {
  return (
    <div role="status" aria-live="polite" className="pointer-events-none absolute bottom-20 left-4 right-4 z-[60] flex justify-center">
      {message && <div className="flex items-center gap-3 rounded-xl bg-ink px-4 py-3 text-center text-sm font-semibold text-white shadow-lg">{message}{action && <button type="button" onClick={onAction} className="pointer-events-auto min-h-8 rounded-lg bg-white/15 px-3 text-xs font-semibold underline">{action}</button>}</div>}
    </div>
  )
}

/**
 * A Product (PR-005): Save (this Product only), Share, Reviews, Ask Seller, Order and More. No Like, comments or reposts.
 * Order enters the existing ordering flow, so an unavailable Product can't be ordered.
 */
function ProductDetail({ productId, at, withdrawn, buyingAgain, onBack, onSeller, saved, onSave, onShare, onReviews, onMore, onOrder, onAskSeller }: {
  productId: ProductId; at: Moment
  /** The Checkout test run's availability race made it unavailable (WO-006 requirement 24): in that run only. */
  withdrawn?: boolean
  /** The purchase Buy Again started from (PR-006): it preselects that variant where the Product still offers it. */
  buyingAgain?: ProductPurchase
  onBack: () => void; onSeller: () => void; saved: boolean; onSave: () => void; onShare: () => void; onReviews: () => void; onMore: () => void
  onOrder: (options: readonly string[], quantity: number) => void; onAskSeller: () => void
}) {
  const product = PRODUCTS[productId]
  const workspaceState = useWorkspace().state
  const simulationOn = usePrototypeMode().simulation
  // A Product that is out of stock stays viewable, but nothing offers it for purchase (rule 1.8; DEMO_DATA › Scene Posts).
  const purchasable = !withdrawn && isPurchasableAt(productId, at)
  const availability = withdrawn ? 'Out of Stock' : product.availability
  const seller = SELLERS[product.seller]
  const service = sellerServiceAt(product.seller, at)
  const quality = productQualityAt(productId, at)
  const latestReview = reviewsAt({ product: productId }, at)[0]
  // One choice per variant group: the option bought last time when buying again and the group still has it; otherwise a
  // Size group starts on M, as before, and other groups on their first option.
  const [choices, setChoices] = useState<string[]>(product.variants.map(group => group.options.find(option => buyingAgain?.line.options.includes(option)) ?? (group.name === 'Size' && group.options.includes('M') ? 'M' : group.options[0])))
  const boughtVariant = buyingAgain && lineOptions(buyingAgain.line)
  const [quantity, setQuantity] = useState(1)
  // FIX-004/006: an exact Variant the Seller listed has its own price and stock; a combination that is not listed is NOT offered (never
  // silently dropped or defaulted). Seeded Products keep one stock figure, which caps the quantity.
  const rows = liveProductDetails(productId)?.rows ?? null
  const row = rows ? liveVariantRow(productId, choices) : null
  const unlisted = !!rows && !row
  const optionOut = !!row && row.stock <= 0
  const maxQuantity = Math.max(1, row ? row.stock : product.stock)
  const shownQuantity = Math.min(quantity, maxQuantity)
  return (
    <>
      <Header title="Product" onBack={onBack} trailing={<><IconButton label="Share" onClick={onShare}><ShareIcon /></IconButton><IconButton label="More options" onClick={onMore}>•••</IconButton></>} />
      <div className="flex-1 overflow-y-auto pb-24">
        <ProductGallery productId={productId} name={product.name} />
        <div className="p-5">
          <div className="mt-1 font-display text-2xl font-semibold leading-tight">{product.name}</div>
          <PriceTag productId={productId} size="lg" ends className="mt-2" />
          <div className="mt-2 flex items-center gap-2 text-xs"><span className={availability === 'Available' ? 'text-success' : availability === 'Low Stock' ? 'text-warning' : 'text-text-muted'}>● {withdrawn ? 'Currently unavailable' : availabilityText(productId)}</span></div>
          {buyingAgain && (
            <p className="mt-3 rounded-xl bg-surface-raised p-3 text-xs leading-relaxed text-text-secondary">
              You bought this on {formatDate(buyingAgain.bought)}{boughtVariant ? ` (${boughtVariant})` : ''}. Today's price and availability apply: choose your options and quantity here, and your fulfilment at checkout.
            </p>
          )}

          {product.variants.map((group, index) => (
            <div key={index}>
              <SectionLabel>Choose {(group.name ?? 'option').toLowerCase()}</SectionLabel>
              <div className="flex gap-2">{group.options.map(v => <Choice key={v} active={choices[index] === v} onClick={() => setChoices(values => values.map((value, i) => (i === index ? v : value)))}>{v}</Choice>)}</div>
            </div>
          ))}
          <SectionLabel>Quantity</SectionLabel>
          <div className="inline-flex items-center rounded-lg border border-border">
            <button onClick={() => setQuantity(Math.max(1, shownQuantity - 1))} className="h-9 w-10 text-lg">−</button>
            <span className="w-10 text-center text-sm font-semibold">{shownQuantity}</span>
            <button onClick={() => setQuantity(Math.min(maxQuantity, shownQuantity + 1))} disabled={shownQuantity >= maxQuantity} className="h-9 w-10 text-lg disabled:opacity-40">+</button>
          </div>
          {shownQuantity >= maxQuantity && !unlisted && !optionOut && maxQuantity < 50 && <p role="status" className="mt-1 text-xs text-text-muted">That is the most currently available{row ? ' for this option' : ''}.</p>}
          {unlisted && <p role="status" className="mt-2 text-xs font-semibold text-warning">This combination is not offered. Choose another option.</p>}
          {optionOut && <p role="status" className="mt-2 text-xs font-semibold text-warning">This option is out of stock. Choose another.</p>}
          {row && row.price !== null && row.price !== currentPrice(productId) && <p className="mt-2 text-xs text-text-secondary">Price for this option: <span className="font-semibold text-text-primary">{formatEtb(row.price as never)}</span></p>}

          <button onClick={onSeller} className="mt-6 flex w-full items-center gap-3 rounded-xl bg-surface-raised p-3 text-left">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-muted font-bold text-brand-dark"><Pic src={liveSellerLogo(PRODUCTS[productId].seller)}>{initials(seller.name)}</Pic></span>
            <span className="flex-1"><span className="block text-sm font-semibold">{seller.name}</span><span className="text-xs text-text-muted">{trustLabel(trustAt(product.seller, at))} seller · {service ? service.average : '—'} rating</span></span>
            <IconChevronRight size={16} />
          </button>

          <InfoBlock title="Trust">Purchase protection · Seller identity and business details reviewed by Adulis.</InfoBlock>
          <InfoBlock title="Description">{product.description ?? '—'}</InfoBlock>
          <InfoBlock title="Specifications">{product.attributes.join(' · ') || '—'}</InfoBlock>
          {liveProductDetails(productId)?.category && (() => { const tax = findTaxonomy(liveProductDetails(productId)!.category); return <InfoBlock title="Category">{tax?.label}{!tax?.sub?.attributes && <span role="status" className="mt-1 block text-xs text-text-muted">Details for this category are not defined yet. Ask the Seller for anything you need to know.</span>}</InfoBlock> })()}
          {/* ORIGIN-01: the Seller's stated manufacturing country, only when known (an unknown origin is never shown as local or imported). */}
          {liveOrigin(productId) && <InfoBlock title="Made in"><span data-product-origin={liveOrigin(productId)}>{originLabel(liveOrigin(productId))}{isLocalProduct(product) ? ' · Locally made' : ''}</span></InfoBlock>}
          <InfoBlock title="Fulfilment">{describeMethods(cartFulfilment(workspaceState, product.seller, [{ id: productId, name: product.name }], at, simulationOn).methods)}</InfoBlock>
          {/* Reviews: the Product's Product Quality and its Seller's Seller Service, kept apart; it opens both tabs. */}
          <button onClick={onReviews} className="flex w-full items-center gap-3 border-b border-border py-5 text-left">
            <span className="min-w-0 flex-1">
              <span className="mb-2 block font-display text-lg font-semibold">Reviews</span>
              <span className="block text-sm text-text-secondary">Product Quality {quality ? `${quality.average} (${quality.ratings})` : quality === null ? 'No ratings yet' : '—'} · Seller Service {service ? `${service.average} (${service.ratings})` : '—'}</span>
              {latestReview && <span className="mt-1 block text-sm leading-relaxed text-text-secondary">“{REVIEWS[latestReview].text}” — {shortName(BUYERS[ORDERS[REVIEWS[latestReview].order].buyer].name)}</span>}
            </span>
            <IconChevronRight size={16} />
          </button>
        </div>
      </div>
      <div className="absolute bottom-0 left-0 right-0 flex gap-2 border-t border-border bg-surface p-3 pb-5">
        <Button variant="tertiary" size="lg" aria-pressed={saved} onClick={onSave}>{saved ? 'Saved' : 'Save'}</Button>
        <Button variant="tertiary" size="lg" onClick={onAskSeller}>Ask Seller</Button>
        <Button size="lg" style={{ flex: 1 }} disabled={!purchasable || unlisted || optionOut} onClick={() => onOrder(choices, shownQuantity)}>Add to Cart</Button>
      </div>
    </>
  )
}

// The Seller profile's tabs, Scenes first and by default (PR-002): the same tabs, in the same order, as the public Storefront.
type SellerTab = 'scenes' | 'products' | 'reviews' | 'about'
const SELLER_TABS: { key: SellerTab; label: string }[] = [
  { key: 'scenes', label: 'Scenes' }, { key: 'products', label: 'Products' }, { key: 'reviews', label: 'Reviews' }, { key: 'about', label: 'About' },
]

/** The Seller profile (PR-002): the same Seller identity as its public Storefront, from the same records: its public
 * Scenes, its Products, its Seller Reviews and its About facts. */
function SellerProfile({ sellerId, at, following, sellerReviews, tab, onTab, onFollow, onMessage, onShare, onBack, onSearch, onPost, onProduct }: {
  sellerId: SellerId; at: Moment; tab: SellerTab; onTab: (tab: SellerTab) => void
  /** Whether Maya follows this Seller: the app's one follow state (PR-004). A guest follows no one. */
  following: boolean
  /** Its Seller Reviews as every Reviews view in the app shows them, this session's included (PR-005). */
  sellerReviews: readonly ShownReview[]
  onFollow: () => void; onMessage: () => void; onShare: () => void; onBack: () => void; onSearch: () => void
  onPost: (id: ShoppablePostId) => void; onProduct: (id: ProductId) => void
}) {
  const seller = SELLERS[sellerId]
  const service = sellerServiceAt(sellerId, at)
  // The Seller's Scenes that are public now: published, not restricted and not Private, as on the Storefront.
  const scenes = liveSellerPostsAt(sellerId, at).filter(id => isBuyerVisiblePostAt(id, at))
  const products = liveSellerProductsAt(sellerId, at)
  return (
    <>
      <Header title="Seller" onBack={onBack} onSearch={onSearch} trailing={<IconButton label="Share" onClick={onShare}><ShareIcon /></IconButton>} />
      <div className="flex-1 overflow-y-auto">
        <div className="px-5 pt-5">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-2xl bg-brand-muted font-display text-xl font-bold text-brand-dark"><Pic src={liveSellerLogo(sellerId)}>{initials(seller.name)}</Pic></div>
            <div className="min-w-0">
              <div className="font-display text-2xl font-semibold leading-tight">{seller.name}</div>
              <div className="text-sm text-text-muted">{seller.handle} · {seller.category}</div>
              <div className="mt-1.5 inline-flex rounded-full bg-success-bg px-2.5 py-1 text-xs font-semibold text-success">{trustLabel(trustAt(sellerId, at))} seller</div>
            </div>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-text-secondary">{seller.bio ?? '—'}</p>
          <div className="mt-4 flex gap-2">
            <Button size="sm" variant={following ? 'secondary' : undefined} style={{ flex: 1 }} onClick={onFollow}>{following ? 'Following' : 'Follow'}</Button>
            <Button size="sm" variant="secondary" style={{ flex: 1 }} onClick={onMessage}>Message</Button>
          </div>
          <div className="my-4 grid grid-cols-4 divide-x divide-border rounded-xl bg-surface-raised p-3 text-center">
            <Stat value={String(scenes.length)} label="Scenes" />
            <Stat value={String(products.length)} label="Products" />
            <Stat value={service ? `${service.average} ★` : '—'} label="Seller Service" />
            <Stat value={seller.followers === undefined ? '—' : formatCompactCount(seller.followers)} label="Followers" />
          </div>
        </div>
        <div role="tablist" aria-label={`${seller.name} profile`} className="sticky top-0 z-10 flex border-b border-border bg-surface">
          {SELLER_TABS.map(t => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => onTab(t.key)} className={`flex-1 py-3 text-xs font-semibold ${tab === t.key ? 'border-b-2 border-brand text-brand-text' : 'text-text-muted'}`}>{t.label}</button>
          ))}
        </div>
        <div role="tabpanel" aria-label={SELLER_TABS.find(t => t.key === tab)?.label} className="p-4">
          {tab === 'scenes' && <SellerScenes scenes={scenes} onPost={onPost} />}
          {tab === 'products' && <SellerProducts products={products} onProduct={onProduct} />}
          {tab === 'reviews' && <SellerReviews sellerId={sellerId} at={at} reviews={sellerReviews} />}
          {tab === 'about' && <SellerAbout sellerId={sellerId} at={at} />}
        </div>
      </div>
    </>
  )
}

// Scenes lead the profile: the first one featured, the rest in a grid. Only the Seller's own public Scenes, never repeated.
function SellerScenes({ scenes, onPost }: { scenes: readonly ShoppablePostId[]; onPost: (id: ShoppablePostId) => void }) {
  if (scenes.length === 0) return <p className="py-10 text-center text-sm text-text-muted">No Scenes published yet.</p>
  const [featured, ...rest] = scenes
  return (
    <div className="flex flex-col gap-2">
      <SceneTile postId={featured} featured onClick={() => onPost(featured)} />
      {rest.length > 0 && <div className="grid grid-cols-2 gap-2">{rest.map(id => <SceneTile key={id} postId={id} onClick={() => onPost(id)} />)}</div>}
    </div>
  )
}

function SceneTile({ postId, featured, onClick }: { postId: ShoppablePostId; featured?: boolean; onClick: () => void }) {
  const post = SHOPPABLE_POSTS[postId]
  const tagged = post.tags.length
  return (
    <button onClick={onClick} aria-label={`Scene: ${post.title}`} className="relative block w-full overflow-hidden rounded-xl text-left">
      <Placeholder label={`Scene: ${post.title}`} initialsOf={post.title} photo={liveScenePhoto(postId)} className={`${featured ? 'h-72 text-4xl' : 'h-56 text-2xl'} w-full`} />
      <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-1 text-[10px] font-semibold text-white">{tagged === 0 ? 'Scene' : `${tagged} product${tagged === 1 ? '' : 's'} tagged`}</span>
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-3 pb-2.5 pt-8">
        <span className="block text-sm font-semibold text-white">{post.title}</span>
        {featured && <span className="mt-1 line-clamp-2 block text-xs text-white/85">{post.caption}</span>}
      </span>
    </button>
  )
}

function SellerProducts({ products, onProduct }: { products: readonly ProductId[]; onProduct: (id: ProductId) => void }) {
  // Available first, as on the Storefront; DEMO_DATA gives Products no category, so there's no category filter.
  const sorted = [...products.filter(id => PRODUCTS[id].availability !== 'Out of Stock'), ...products.filter(id => PRODUCTS[id].availability === 'Out of Stock')]
  return (
    <>
      <div className="mb-3 flex items-end justify-between"><span className="text-xs text-text-muted">{products.length} product{products.length === 1 ? '' : 's'}</span><span className="text-xs font-semibold text-text-muted">Available first</span></div>
      <div data-card-grid="seller-products" className="grid grid-cols-2 gap-3">
        {sorted.map(id => PRODUCTS[id].availability === 'Out of Stock'
          ? <div key={id} className="opacity-60"><ProductCard id={id} name={PRODUCTS[id].name} price={availabilityText(id)} onClick={() => onProduct(id)} /></div>
          : <ProductCard id={id} key={id} name={PRODUCTS[id].name} price={<InlinePrice productId={id} />} onClick={() => onProduct(id)} />)}
      </div>
    </>
  )
}

// The Seller profile's Reviews are Seller Reviews: the Seller Service aggregate and the reviews of this Seller's Orders,
// whatever was bought. Product Quality belongs to each Product (PR-002; PR-005).
function SellerReviews({ sellerId, at, reviews }: { sellerId: SellerId; at: Moment; reviews: readonly ShownReview[] }) {
  const service = sellerServiceAt(sellerId, at)
  return (
    <>
      <div className="font-display text-lg font-semibold">Seller Reviews</div>
      <div className="mt-3 rounded-xl bg-surface-raised p-4 text-center">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">Seller Service</div>
        <div className="mt-1 font-display text-3xl font-semibold">{service ? service.average : '—'}</div>
        {service && <Stars rating={Math.round(service.average)} label={`Seller Service ${service.average} out of 5`} />}
        <div className="mt-1 text-xs text-text-muted">{service ? service.ratings : '—'} verified buyer ratings</div>
      </div>
      <div role="list" aria-label="Seller Reviews">{reviews.map(review => <ReviewCard key={review.key} review={review} kind="seller" />)}</div>
      <p className="mt-4 text-xs text-text-muted">Product Quality ratings are shown on each Product.</p>
    </>
  )
}

function Stars({ rating, label }: { rating: number; label: string }) {
  return <span role="img" aria-label={label} className="text-sm tracking-wide"><span className="text-[#E8874A]">{'★'.repeat(rating)}</span><span className="text-border-strong">{'★'.repeat(5 - rating)}</span></span>
}

// The Seller's public facts, as on the Storefront's About. A physical place shows only where the Seller gives Buyers one
// (Buyer Collection); a physical storefront isn't required, and no home address is ever shown.
function SellerAbout({ sellerId, at }: { sellerId: SellerId; at: Moment }) {
  const seller = SELLERS[sellerId]
  const workspaceState = useWorkspace().state
  const simulationOn = usePrototypeMode().simulation
  const offered = sellerMethods(workspaceState, sellerId, at, simulationOn)
  const offersCollection = offered.methods.some(m => m.mode === 'Buyer Collection')
  const service = sellerServiceAt(sellerId, at)
  const completed = sellerCompletedOrdersAt(sellerId, at)
  const rows: [string, string][] = [
    ['Category', seller.category],
    ...sellerPublicFacts(seller),
    ['Based in', `${seller.area}, ${seller.city ?? MARKET.city}`],
    ...(seller.buyerCollection && offersCollection ? [['Collection point', `${seller.buyerCollection.place} · ${seller.buyerCollection.hours}`] as [string, string]] : []),
    ['Fulfilment', describeMethods(offered.methods)],
    // DEMO-003: what the Seller cannot promise this Buyer (another city, "by arrangement", coverage not stated) is said, never left to look like a delivery.
    ...(offered.unavailable.length ? [['Delivery to you', offered.unavailable.map(u => u.reason).join(' ')] as [string, string]] : []),
    ['Member since', formatMonthYear(onAdulisSince(sellerId))],
  ]
  // DEMO_DATA defines no Seller-level Product Quality and no claim rate.
  const facts: [string, string][] = [
    ['Avg Product Quality', '—'],
    ['Avg Seller Service', service ? `${service.average} ★` : '—'],
    ['Orders Fulfilled', completed === undefined ? '—' : String(completed)],
    ['Claim Rate', '—'],
  ]
  return (
    <>
      <div className="font-display text-lg font-semibold">About {seller.name}</div>
      <p className="mt-1 text-sm leading-relaxed text-text-secondary">{seller.bio ?? '—'}</p>
      <div className="mt-4 rounded-xl bg-success-bg p-4">
        <div className="text-sm font-semibold text-success">{trustLabel(trustAt(sellerId, at))} Seller</div>
        <p className="mt-1 text-xs leading-relaxed text-text-secondary">Trust level based on fulfilment, verified buyer reviews and claims outcomes. Updated by Adulis based on seller performance.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {facts.map(([label, value]) => <div key={label} className="rounded-lg bg-surface/65 px-2.5 py-2"><div className="text-[9px] font-semibold uppercase text-text-muted">{label}</div><div className="text-sm font-bold text-success">{value}</div></div>)}
        </div>
      </div>
      <dl className="mt-4">
        {rows.map(([label, value]) => <div key={label} className="flex justify-between gap-3 border-b border-border py-2.5 text-sm"><dt className="flex-shrink-0 text-text-muted">{label}</dt><dd className="text-right text-text-secondary">{value}</dd></div>)}
      </dl>
      {(seller.socialAccounts ?? []).length > 0 && (
        <>
          <SectionLabel>Social</SectionLabel>
          {(seller.socialAccounts ?? []).map(label => <div key={label} className="border-b border-border py-2.5 text-sm"><div className="font-semibold">{label}</div><div className="text-brand-text">{seller.handle}</div></div>)}
        </>
      )}
    </>
  )
}

/** FIX-005: the documents Search ranks, built from the effective records: seeded and authored Products and Scenes, Sellers Buyers can see. */
export function searchIndex(at: Moment) {
  const products: ProductDoc[] = buyerVisibleProductsAt(at).map(id => {
    const rec = PRODUCTS[id], own = liveProductDetails(id), tax = own?.category ? findTaxonomy(own.category)?.label : ''
    return { id, name: rec.name, description: rec.description ?? '', sellerId: rec.seller, sellerName: SELLERS[rec.seller].name, category: tax || SELLERS[rec.seller].category || '',
      attributes: own ? [...own.details] : [], details: own ? [] : [...rec.attributes], available: isPurchasableAt(id, at), locallyMade: isLocalProduct(rec) }
  })
  const scenes: SceneDoc[] = buyerVisiblePostsAt(at).map(id => ({ id, title: SHOPPABLE_POSTS[id].title, caption: SHOPPABLE_POSTS[id].caption, sellerId: SHOPPABLE_POSTS[id].seller, sellerName: SELLERS[SHOPPABLE_POSTS[id].seller].name, productNames: SHOPPABLE_POSTS[id].tags.map(t => PRODUCTS[t].name) }))
  const sellers: SellerDoc[] = buyerVisibleSellers().map(id => ({ id, name: SELLERS[id].name, handle: SELLERS[id].handle, bio: SELLERS[id].bio ?? '', area: SELLERS[id].area ?? '', category: SELLERS[id].category ?? '' }))
  return { products, scenes, sellers }
}

function Search({ at, recent, viewer, view, onView, onRemoveRecent, onClearRecent, onRemember, query, setQuery, tab, setTab, onProduct, onPost, onSeller, onCreator, onPromotion }: {
  at: Moment; recent: readonly string[]; query: string; setQuery: (q: string) => void; tab: SearchTab; setTab: (t: SearchTab) => void
  /** DISCOVERY-001/002: the signed-in Buyer's signals (null for a Guest), the open editorial page, and the recent-search controls. */
  viewer: DiscoverySignals | null; view: string | null; onView: (id: string | null) => void
  onRemoveRecent: (q: string) => void; onClearRecent: () => void; onRemember: () => void
  onProduct: (id: ProductId) => void; onPost: (id: ShoppablePostId) => void; onSeller: (id: SellerId) => void
  onCreator: (slug: string) => void; onPromotion: (x: PublicPromotion) => void
}) {
  // CRE-DISCOVERY-01: Creators and Promotions are separate result types, public ones only (eligibility before ranking, ADU-PROM-01 p.8).
  const creatorStore = useCreators()
  const creatorResults = creatorStore ? searchCreators(creatorStore.state, query) : []
  const promotionResults = creatorStore ? searchPromotions(creatorStore.state, creatorStore.world, query, creatorSellerName) : []
  // Real search over the effective Products, Scenes and Sellers (published and not restricted only, seeded and authored alike).
  const [filters, setFilters] = useState<ProductFilters>(NO_FILTERS)
  const active = query.trim().length > 0
  const index = searchIndex(at)
  // The Buyer's points only break ties between equally relevant results; a typed query's relevance order is never overridden.
  // The zero-results preview is a prototype affordance: never in the public browser.
  const zeroQuery = useContext(PublicView) ? undefined : BUYERS[useBuyer()].zeroResultQuery
  const tie = searchTieBreak(at, viewer)
  const matched = searchProducts(index.products, query, NO_FILTERS, tie?.product)
  const products = searchProducts(index.products, query, filters, tie?.product)
  const scenes = searchScenes(index.scenes, query, tie?.scene)
  const sellers = searchSellers(index.sellers, query, tie?.seller)
  const none = !matched.length && !scenes.length && !sellers.length && !creatorResults.length && !promotionResults.length
  const facet = facets(matched)
  const filtering = filters.availableOnly || filters.locallyMade || !!filters.category || filters.attributes.length > 0
  const [moreDetails, setMoreDetails] = useState(false)
  const setAttribute = (label: string, value: string) => setFilters(f => ({ ...f, attributes: [...f.attributes.filter(a => a.label !== label), ...(value ? [{ label, value }] : [])] }))
  const shownGroups = moreDetails ? facet.attributeGroups : facet.attributeGroups.slice(0, 3)
  const counts: Record<SearchTab, number> = { top: matched.length + scenes.length + sellers.length + creatorResults.length + promotionResults.length, products: matched.length, posts: scenes.length, sellers: sellers.length, creators: creatorResults.length + promotionResults.length }
  const tabs: SearchTab[] = creatorStore ? ['top', 'products', 'posts', 'sellers', 'creators'] : ['top', 'products', 'posts', 'sellers']
  const creatorList = (limit?: number) => <>
    <ResultHeading title="Creators" count={String(creatorResults.length)} />
    {creatorResults.length ? <div data-result-type="creators" className="flex flex-col gap-2">{creatorResults.slice(0, limit).map(c => <CreatorRow key={c.creator_id} creator={c} onOpen={() => onCreator(c.public_slug)} />)}</div> : <p className="text-xs text-text-muted">No Creators match “{query}”.</p>}
    <ResultHeading title="Promotions" count={String(promotionResults.length)} />
    {promotionResults.length ? <div data-result-type="promotions" className="flex flex-col gap-2">{promotionResults.slice(0, limit).map(x => <PromotionCard key={x.promotion.promotion_id} x={x} onOpen={() => onPromotion(x)} />)}</div> : <p className="text-xs text-text-muted">No Promotions match “{query}”.</p>}
  </>
  return (
    <>
      <div className="border-b border-border bg-surface p-3" onKeyDown={e => { if (e.key === 'Enter') onRemember() }}>
        <SearchInput value={query} onChange={e => { setQuery(e.target.value); setFilters(NO_FILTERS); onView(null) }} onClear={() => { setQuery(''); setFilters(NO_FILTERS); onView(null) }} placeholder="Search Products, Scenes, Sellers" />
      </div>
      {!active ? (isLegacy ? <SearchLanding recent={recent} onQuery={setQuery} /> : view ? (
        <EditorialContents at={at} viewId={view} onBack={() => onView(null)} onProduct={onProduct} onScene={onPost} />
      ) : (
        <EditorialLanding at={at} viewer={viewer} recent={recent} onPickRecent={q => { setQuery(q); setFilters(NO_FILTERS) }} onRemoveRecent={onRemoveRecent} onClearRecent={onClearRecent}
          onView={onView} onProduct={onProduct} onScene={onPost}
          extra={zeroQuery ? <button onClick={() => setQuery(zeroQuery)} className="mt-8 text-xs font-semibold text-text-muted underline">Preview zero-results example</button> : null} />
      )) : none ? <ZeroSearch query={query} onClear={() => setQuery('')} /> : (
        <>
          {/* CRE-DISCOVERY-01: with the fifth (Creators) tab the row scrolls sideways inside itself on a narrow phone instead of clipping a tab. */}
          <div role="tablist" aria-label="Result types" data-result-tabs={tabs.length} className={`flex border-b border-border bg-surface ${tabs.length > 4 ? 'overflow-x-auto' : ''}`}>
            {tabs.map(t => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`flex-1 py-3 text-xs font-semibold capitalize ${tabs.length > 4 ? 'whitespace-nowrap px-2' : ''} ${tab === t ? 'border-b-2 border-brand text-brand-text' : 'text-text-muted'}`}>{t === 'posts' ? 'Scenes' : t} {counts[t]}</button>
            ))}
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            {tab === 'top' && (
              <div>
                <ResultHeading title="Products" count={String(matched.length)} />
                {matched.length ? matched.slice(0, 3).map(d => <div key={d.id} className="mb-2"><ProductRow productId={d.id as ProductId} onClick={() => onProduct(d.id as ProductId)} /></div>) : <p className="text-xs text-text-muted">No Products match “{query}”.</p>}
                {matched.length > 3 && <button onClick={() => setTab('products')} className="text-xs font-semibold text-brand-text">See all {matched.length} Products</button>}
                <ResultHeading title="Scenes" count={String(scenes.length)} />
                {scenes.length ? scenes.slice(0, 3).map(d => <div key={d.id} className="mb-2"><PostRow postId={d.id as ShoppablePostId} onClick={() => onPost(d.id as ShoppablePostId)} /></div>) : <p className="text-xs text-text-muted">No Scenes match “{query}”.</p>}
                {scenes.length > 3 && <button onClick={() => setTab('posts')} className="text-xs font-semibold text-brand-text">See all {scenes.length} Scenes</button>}
                <ResultHeading title="Sellers" count={String(sellers.length)} />
                {sellers.length ? sellers.slice(0, 3).map(d => <div key={d.id} className="mb-2"><SellerRow sellerId={d.id as SellerId} at={at} onClick={() => onSeller(d.id as SellerId)} /></div>) : <p className="text-xs text-text-muted">No Sellers match “{query}”.</p>}
                {creatorStore && creatorList(3)}
              </div>
            )}
            {tab === 'creators' && creatorStore && <div>{creatorList()}</div>}
            {tab === 'products' && (
              <div>
                <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Product filters">
                  <Choice active={filters.availableOnly} pressed={filters.availableOnly} onClick={() => setFilters(f => ({ ...f, availableOnly: !f.availableOnly }))}>{filters.availableOnly && <span aria-hidden="true">✓ </span>}Available</Choice>
                  <Choice active={filters.locallyMade} pressed={filters.locallyMade} onClick={() => setFilters(f => ({ ...f, locallyMade: !f.locallyMade }))}>{filters.locallyMade && <span aria-hidden="true">✓ </span>}Locally made</Choice>
                  {facet.categories.map(c => <Choice key={c.name} active={filters.category === c.name} pressed={filters.category === c.name} onClick={() => setFilters(f => ({ ...f, category: f.category === c.name ? '' : c.name }))}>{c.name} ({c.count})</Choice>)}
                </div>
                {facet.attributeGroups.length > 0 && (
                  <div role="group" aria-label="Product details" className="mb-3 grid grid-cols-2 gap-2">
                    {shownGroups.map(group => (
                      <label key={group.label} className="flex flex-col text-xs font-semibold text-text-muted">{group.label}
                        <select aria-label={group.label} value={filters.attributes.find(a => a.label === group.label)?.value ?? ''} onChange={e => setAttribute(group.label, e.target.value)} className="mt-1 h-10 rounded-lg border border-border bg-surface px-2 text-sm font-normal text-text-primary">
                          <option value="">Any</option>
                          {group.values.map(v => <option key={v.value} value={v.value}>{v.value} ({v.count})</option>)}
                        </select>
                      </label>
                    ))}
                    {facet.attributeGroups.length > 3 && <button type="button" aria-expanded={moreDetails} onClick={() => setMoreDetails(v => !v)} className="col-span-2 text-left text-xs font-semibold text-brand-text underline">{moreDetails ? 'Fewer details' : `More details (${facet.attributeGroups.length - 3})`}</button>}
                  </div>
                )}
                {products.length ? <div className="flex flex-col gap-2">{products.map(d => <ProductRow key={d.id} productId={d.id as ProductId} onClick={() => onProduct(d.id as ProductId)} />)}</div> : (
                  <div role="status" className="rounded-xl bg-surface-raised p-4 text-sm text-text-secondary">
                    {filtering ? <>No Products match “{query}” with these filters. <button onClick={() => setFilters(NO_FILTERS)} className="font-semibold text-brand-text underline">Clear filters</button></> : <>No Products match “{query}”. Scenes or Sellers might.</>}
                  </div>
                )}
              </div>
            )}
            {tab === 'posts' && (scenes.length ? <div className="grid grid-cols-2 gap-2">{scenes.map(d => <PostTile id={d.id as ShoppablePostId} key={d.id} title={d.title} label={`${SHOPPABLE_POSTS[d.id as ShoppablePostId].tags.length} product${SHOPPABLE_POSTS[d.id as ShoppablePostId].tags.length === 1 ? '' : 's'}`} onClick={() => onPost(d.id as ShoppablePostId)} />)}</div> : <div role="status" className="rounded-xl bg-surface-raised p-4 text-sm text-text-secondary">No Scenes match “{query}”.</div>)}
            {tab === 'sellers' && (sellers.length ? <div className="flex flex-col gap-2">{sellers.map(d => <SellerRow key={d.id} sellerId={d.id as SellerId} at={at} onClick={() => onSeller(d.id as SellerId)} />)}</div> : <div role="status" className="rounded-xl bg-surface-raised p-4 text-sm text-text-secondary">No Sellers match “{query}”.</div>)}
          </div>
        </>
      )}
    </>
  )
}

function SearchLanding({ recent, onQuery }: { recent: readonly string[]; onQuery: (q: string) => void }) {
  const BUYER = useBuyer()
  // DEMO_DATA defines no browse categories, so the category tiles aren't shown. Recent searches are the signed-in Buyer's own.
  const buyer = BUYERS[BUYER]
  const pub = useContext(PublicView) // the zero-results preview is a prototype affordance
  return (
    <div className="flex-1 overflow-y-auto p-5">
      <div className="font-display text-2xl font-semibold">What are you looking for?</div>
      <p className="mt-1 text-sm text-text-muted">Search intentionally across Products, Posts and Sellers.</p>
      {recent.length > 0 && <SectionLabel>Recent</SectionLabel>}
      {recent.map(q => <button key={q} onClick={() => onQuery(q)} className="flex w-full items-center justify-between border-b border-border py-3 text-sm"><span>↗ &nbsp;{q}</span><span className="text-text-muted">×</span></button>)}
      {!pub && <button onClick={() => onQuery(buyer.zeroResultQuery ?? '')} className="mt-6 text-xs font-semibold text-text-muted underline">Preview zero-results example</button>}
    </div>
  )
}

function ZeroSearch({ query, onClear }: { query: string; onClear: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-surface-raised text-2xl">⌕</div>
      <div className="mt-4 font-display text-xl font-semibold">No results for “{query}”</div>
      <p className="mt-2 text-sm leading-relaxed text-text-muted">Try a broader term, check the spelling, or browse a category instead.</p>
      <Button onClick={onClear} variant="secondary" style={{ marginTop: 20 }}>Clear search</Button>
    </div>
  )
}

/** A Collection's items. The default Saved Collection also shows this session's Saves and removals (WO-004 requirement 11). */
/** A saved item whose record no longer exists for Buyers (an authored Product or Scene was unpublished, a seeded Product returned to draft). It stays in the Collection, clearly marked. */
const productGone = (id: ProductId) => !(id in PRODUCTS) || isUnpublishedSeeded(id)
const postGone = (id: ShoppablePostId) => !(id in SHOPPABLE_POSTS)

/** SAVED-FIX-01: every list of a Collection is most recently saved first (saved time, then insertion order). */
function collectionContents(c: BuyerCollection) {
  const { products, posts, promotions } = splitCollection({ ...c, items: newestFirst(c) })
  const productIds = products as ProductId[]
  const postIds = posts as ShoppablePostId[]
  return { products: productIds, posts: postIds, promotions, unavailable: productIds.filter(p => productGone(p) || PRODUCTS[p].availability === 'Out of Stock').length + postIds.filter(postGone).length }
}

/** What a Save key is called on screen, even when its record is gone. */
function saveTitleOf(key: string): string {
  if (key.startsWith('product:')) { const id = key.slice('product:'.length) as ProductId; return productGone(id) ? 'Unavailable Product' : PRODUCTS[id].name }
  const id = key.slice('post:'.length) as ShoppablePostId
  return postGone(id) ? 'Unavailable Scene' : SHOPPABLE_POSTS[id].title
}

/** Choose which private Collections an item is in, or start a new one (BUYER-FIX-02). Changes apply at once; an item is never added twice to one Collection. */
function SaveSheet({ itemKey, collections, onToggle, onNew, onClose }: { itemKey: string; collections: readonly BuyerCollection[]; onToggle: (id: string, on: boolean) => void; onNew: () => void; onClose: () => void }) {
  const promotionTitle = usePromotionTitle()
  return (
    <BottomSheet title="Save to Collection" onClose={onClose}>
      {dismiss => (
        <>
          <p className="mb-3 text-sm text-text-secondary">{itemKey.startsWith('promotion:') ? promotionTitle(itemKey.slice('promotion:'.length)) : saveTitleOf(itemKey)}</p>
          <ul aria-label="Your Collections" className="divide-y divide-border">
            {collections.map(c => (
              <li key={c.id}>
                <label className="flex min-h-11 items-center gap-3 py-2 text-sm">
                  <input type="checkbox" checked={c.items.includes(itemKey)} onChange={e => onToggle(c.id, e.target.checked)} aria-label={`Save to ${c.name}`} className="h-5 w-5" />
                  <span className="flex-1 font-semibold">{c.name}</span>
                  <span className="text-xs text-text-muted">{c.items.length}</span>
                </label>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-col gap-2"><Button variant="secondary" onClick={onNew}>New collection</Button><Button onClick={dismiss}>Done</Button></div>
        </>
      )}
    </BottomSheet>
  )
}

/** Name a Collection: create (optionally with the item being saved) or rename. The rules (trimmed, 1 to 40 characters, unique) live in buyer-collections. */
function CollectionNameSheet({ title, initial, submitLabel, onSubmit, onClose }: { title: string; initial: string; submitLabel: string; onSubmit: (name: string) => string | null; onClose: () => void }) {
  const [name, setName] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  return (
    <BottomSheet title={title} onClose={onClose}>
      {dismiss => (
        <form onSubmit={e => { e.preventDefault(); const problem = onSubmit(name); if (problem) setError(problem); else dismiss() }}>
          <TextInput label="Collection name" value={name} onChange={e => { setName(e.target.value); setError(null) }} maxLength={MAX_COLLECTION_NAME} error={error ?? undefined} autoFocus />
          <div className="mt-4 flex gap-2"><Button type="submit">{submitLabel}</Button><Button type="button" variant="tertiary" onClick={dismiss}>Cancel</Button></div>
        </form>
      )}
    </BottomSheet>
  )
}

function CollectionMenuSheet({ collection, onRename, onDelete, onClose }: { collection: BuyerCollection; onRename: () => void; onDelete: () => void; onClose: () => void }) {
  return (
    <BottomSheet title={collection.name} onClose={onClose}>
      {() => collection.isDefault
        ? <p className="text-sm leading-relaxed text-text-secondary">Saved is your default Collection. It keeps its name and cannot be deleted. Remove items from it one by one.</p>
        : <div className="flex flex-col gap-2"><Button variant="secondary" onClick={onRename}>Rename collection</Button><Button variant="secondary" onClick={onDelete}>Delete collection</Button></div>}
    </BottomSheet>
  )
}

function CollectionDeleteSheet({ collection, onDelete, onClose }: { collection: BuyerCollection; onDelete: () => void; onClose: () => void }) {
  return (
    <BottomSheet title={`Delete ${collection.name}?`} onClose={onClose}>
      {dismiss => (
        <>
          <p className="text-sm leading-relaxed text-text-secondary">This deletes the Collection only. An item that is also in another Collection stays saved there; an item that is only here is no longer saved. Nothing else changes.</p>
          <div className="mt-4 flex gap-2"><Button onClick={() => { onDelete(); dismiss() }}>Delete collection</Button><Button variant="tertiary" onClick={dismiss}>Cancel</Button></div>
        </>
      )}
    </BottomSheet>
  )
}

// ---------- SAVED-FIX-01 (FR-045): typed saved items with their effective media ----------
/**
 * One saved item as a typed record: its kind, title and CURRENT photo from the shared effective media functions (livePhoto, liveScenePhoto, the Creator
 * resolver through useSavedPromotion). `visible` = Buyers may see it now; when it is not (record gone, a Scene that is not Buyer-visible, a Promotion that
 * is not public) the photo is withheld and the labelled placeholder takes its place, while the membership itself stays (private history). An out-of-stock
 * Product keeps its photo, as its Collection card does.
 */
interface SavedItem { key: string; kind: 'product' | 'scene' | 'promotion'; id: string; title: string; photo?: string; visible: boolean; soldOut: boolean; promotion?: PublicPromotion }
function useSavedItems(at: Moment) {
  const promotionOf = useSavedPromotion()
  return (key: string): SavedItem => {
    if (key.startsWith('product:')) {
      const id = key.slice('product:'.length) as ProductId, gone = productGone(id)
      return { key, kind: 'product', id, title: gone ? 'Unavailable Product' : PRODUCTS[id].name, photo: gone ? undefined : livePhoto(id), visible: !gone, soldOut: !gone && PRODUCTS[id].availability === 'Out of Stock' }
    }
    if (key.startsWith('post:')) {
      const id = key.slice('post:'.length) as ShoppablePostId, gone = postGone(id), visible = !gone && isBuyerVisiblePostAt(id, at)
      return { key, kind: 'scene', id, title: gone ? 'Unavailable Scene' : SHOPPABLE_POSTS[id].title, photo: visible ? liveScenePhoto(id) : undefined, visible, soldOut: false }
    }
    const id = key.slice('promotion:'.length), p = promotionOf(id)
    return { key, kind: 'promotion', id, title: p?.title ?? 'Unavailable Promotion', photo: p?.photo, visible: !!p, soldOut: false, promotion: p?.x }
  }
}
const KIND_LABEL: Record<SavedItem['kind'], string> = { product: 'Product', scene: 'Scene', promotion: 'Promotion' }
const savedLabel = (it: SavedItem) => `${KIND_LABEL[it.kind]}: ${it.title}${it.visible ? '' : ', not available'}`

/**
 * The Collection cover (design manual p.9): its newest items with their actual photos; 1 item fills the box, 2 split it, 3 or more show the newest large and
 * the next two stacked. A missing, failed or withheld photo is the labelled placeholder in exactly the same box.
 */
function SavedMosaic({ id, items }: { id: string; items: readonly SavedItem[] }) {
  const top = items.slice(0, 3)
  const tile = (it: SavedItem | undefined, cls: string, big: boolean) => (
    <div key={it?.key ?? 'empty'} data-mosaic-tile={it?.key ?? 'empty'} data-mosaic-kind={it?.kind ?? 'empty'} data-visible={it ? String(it.visible) : undefined} className={`min-h-0 min-w-0 overflow-hidden ${cls}`}>
      <Placeholder label={it ? savedLabel(it) : 'Empty Collection'} initialsOf={it?.title ?? 'Empty'} photo={it?.photo} className={`h-full w-full ${big ? 'text-2xl' : ''}`} />
    </div>
  )
  return (
    <div data-mosaic={id} data-mosaic-count={top.length} className={`grid h-44 gap-1 overflow-hidden rounded-xl ${top.length >= 2 ? 'grid-cols-2' : 'grid-cols-1'} ${top.length >= 3 ? 'grid-rows-2' : ''}`}>
      {top.length === 0 ? tile(undefined, '', true) : top.map((it, i) => tile(it, top.length >= 3 && i === 0 ? 'row-span-2' : '', i === 0))}
    </div>
  )
}

const RECENT_LIMIT = 8
function Saved({ collections, at, cartCount, onCart, onCollection, onNew, onProduct, onPost, onPromotion }: { collections: readonly BuyerCollection[]; at: Moment; cartCount: number; onCart: () => void; onCollection: (id: string) => void; onNew: () => void; onProduct: (id: ProductId) => void; onPost: (id: ShoppablePostId) => void; onPromotion: (x: PublicPromotion) => void }) {
  const itemOf = useSavedItems(at)
  // "Recently saved" (the choice recorded as FDS): a strip ABOVE the Collection cards, the newest saves across every private Collection, each item once at
  // its latest save, all three kinds; only items Buyers may see now (a hidden one stays in its Collection, never in this strip).
  const recent = recentlySaved(collections).map(r => itemOf(r.key)).filter(it => it.visible).slice(0, RECENT_LIMIT)
  const open = (it: SavedItem) => (it.kind === 'product' ? onProduct(it.id as ProductId) : it.kind === 'scene' ? onPost(it.id as ShoppablePostId) : it.promotion && onPromotion(it.promotion))
  return (
    <>
      <Header title="Saved" trailing={<button onClick={onCart} aria-label={`Cart, ${cartCount} item${cartCount === 1 ? '' : 's'}`} className="min-h-9 rounded-full border border-border px-3 text-xs font-semibold">Cart{cartCount ? ` · ${cartCount}` : ''}</button>} />
      <div className="flex-1 overflow-y-auto p-4">
        <div className="mb-4 flex items-end justify-between"><div><div className="font-display text-2xl font-semibold">Your finds</div><div className="text-xs text-text-muted">Private to you</div></div><Button size="sm" onClick={onNew}>New collection</Button></div>
        {recent.length > 0 && <>
          <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-text-muted">Recently saved</div>
          <ul data-recent-strip aria-label="Recently saved" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {recent.map(it => (
              <li key={it.key} data-recent-item={it.key} data-recent-kind={it.kind} className="w-28 flex-shrink-0">
                <button type="button" onClick={() => open(it)} className="block w-full min-w-0 text-left">
                  <Placeholder label={savedLabel(it)} initialsOf={it.title} photo={it.photo} className="aspect-[4/5] w-full rounded-xl text-xl" />
                  <span className="mt-1 block truncate text-xs font-semibold">{it.title}</span>
                  <span className="block text-[10px] text-text-muted">{KIND_LABEL[it.kind]}{it.soldOut ? ' · Currently unavailable' : ''}</span>
                </button>
              </li>
            ))}
          </ul>
        </>}
        {savedScreenOrder(collections).map(c => {
          const { products, posts, promotions } = collectionContents(c)
          return (
            <button key={c.id} onClick={() => onCollection(c.id)} data-saved-collection={c.id} className="mb-3 w-full rounded-2xl border border-border bg-surface p-3 text-left shadow-sm">
              <SavedMosaic id={c.id} items={newestFirst(c).map(itemOf)} />
              <div className="mt-3 flex items-center justify-between"><span><span className="block font-semibold">{c.name}</span><span className="text-xs text-text-muted">{products.length} Product{products.length === 1 ? '' : 's'} · {posts.length} Scene{posts.length === 1 ? '' : 's'}{promotions.length > 0 && ` · ${promotions.length} Promotion${promotions.length === 1 ? '' : 's'}`}</span></span><IconChevronRight size={16} /></div>
            </button>
          )
        })}
      </div>
    </>
  )
}

function Collection({ collection, onBack, onMore, onRemove, onProduct, onPost, onPromotion }: { collection: BuyerCollection; onBack: () => void; onMore: () => void; onRemove: (key: string) => void; onProduct: (id: ProductId) => void; onPost: (id: ShoppablePostId) => void; onPromotion: (x: PublicPromotion) => void }) {
  const [show, setShow] = useState<'all' | 'products' | 'posts' | 'promotions'>('all')
  const { products, posts, promotions, unavailable } = collectionContents(collection)
  const total = products.length + posts.length + promotions.length
  // FR-026: Remove is a block under its card, as wide as the card (it used to sit inline beside the shrunken tile).
  const remove = (key: string, name: string) => <button onClick={() => onRemove(key)} data-card-remove aria-label={`Remove ${name} from ${collection.name}`} className="mt-1 block min-h-9 w-full rounded-lg text-left text-xs text-danger">Remove</button>
  return (
    <>
      <Header title={collection.name} onBack={onBack} trailing={<IconButton label="Collection options" onClick={onMore}>•••</IconButton>} />
      <div className="flex-1 overflow-y-auto p-4">
        <div className="text-sm text-text-muted">A private collection · {total} saved item{total === 1 ? '' : 's'}</div>
        <div role="group" aria-label="Show" className="mt-4 flex gap-2">
          <Choice active={show === 'all'} pressed={show === 'all'} onClick={() => setShow('all')}>All {total}</Choice>
          <Choice active={show === 'products'} pressed={show === 'products'} onClick={() => setShow('products')}>Products {products.length}</Choice>
          <Choice active={show === 'posts'} pressed={show === 'posts'} onClick={() => setShow('posts')}>Scenes {posts.length}</Choice>
          {promotions.length > 0 && <Choice active={show === 'promotions'} pressed={show === 'promotions'} onClick={() => setShow('promotions')}>Promotions {promotions.length}</Choice>}
        </div>
        {total === 0 && <p role="status" className="mt-6 rounded-xl bg-surface-raised p-4 text-sm text-text-secondary">Nothing saved here yet. Save a Product or Scene, then choose this Collection.</p>}
        {(show === 'all' || show === 'products') && products.length > 0 && <>
          <SectionLabel>Products</SectionLabel>
          <div data-card-grid="products" className="grid grid-cols-2 gap-2">{products.map(id => productGone(id)
            ? <div key={id} data-card="unavailable" className="min-w-0 rounded-xl bg-surface-raised p-3"><div role="status" className="text-xs text-text-muted">Saved Product · no longer available</div>{remove(`product:${id}`, 'unavailable Product')}</div>
            : <div key={id} className="min-w-0"><ProductCard id={id} name={PRODUCTS[id].name} price={PRODUCTS[id].availability === 'Out of Stock' ? availabilityText(id) : <InlinePrice productId={id} />} onClick={() => onProduct(id)} />{remove(`product:${id}`, PRODUCTS[id].name)}</div>)}</div>
        </>}
        {(show === 'all' || show === 'posts') && posts.length > 0 && <>
          <SectionLabel>Scenes</SectionLabel>
          <div data-card-grid="scenes" className="grid grid-cols-2 gap-2">{posts.map(id => postGone(id)
            ? <div key={id} data-card="unavailable" className="min-w-0 rounded-xl bg-surface-raised p-3"><div role="status" className="text-xs text-text-muted">Saved Scene · no longer available</div>{remove(`post:${id}`, 'unavailable Scene')}</div>
            : <div key={id} className="min-w-0"><PostTile id={id} title={SHOPPABLE_POSTS[id].title} onClick={() => onPost(id)} label={`${SHOPPABLE_POSTS[id].tags.length} product${SHOPPABLE_POSTS[id].tags.length === 1 ? '' : 's'}`} />{remove(`post:${id}`, SHOPPABLE_POSTS[id].title)}</div>)}</div>
        </>}
        {(show === 'all' || show === 'promotions') && promotions.length > 0 && <>
          <SectionLabel>Promotions</SectionLabel>
          <div data-card-grid="promotions" className="flex flex-col gap-2">{promotions.map(id => <SavedPromotion key={id} id={id} onOpen={onPromotion} remove={name => remove(promotionSaveKey(id), name)} />)}</div>
        </>}
        {total > 0 && ((show === 'products' && products.length === 0) || (show === 'posts' && posts.length === 0)) && <p role="status" className="mt-6 text-sm text-text-muted">No {show === 'products' ? 'Products' : 'Scenes'} in this Collection.</p>}
        {unavailable > 0 && <div className="mt-5 rounded-xl border border-warning/30 bg-warning-bg p-3"><div className="text-sm font-semibold text-warning">{unavailable} saved Product{unavailable === 1 ? ' is' : 's are'} unavailable</div><div className="mt-1 text-xs text-text-secondary">It remains in this Collection so you can find it again if it returns.</div></div>}
      </div>
    </>
  )
}

/**
 * The explanatory line for each state, in the Order's own mode (rules 4.4–4.7): the Courier's states name the courier,
 * Seller Delivery's and Buyer Collection's name the Seller, and each final Handoff says who displays the QR and who
 * scans it (WO-006A requirements 1–3). A courier pickup is custody only; it completes nothing.
 */
function stageDetail(state: OrderState, orderId: OrderId): string {
  const order = ORDERS[orderId]
  const seller = SELLERS[order.seller]
  const scanner = order.recipient ? `${shortName(order.recipient.name)} scans it` : 'you scan it'
  switch (state) {
    case 'Paid': return 'Payment confirmed by provider'
    case 'Preparing': return `${seller.name} is preparing your item`
    case 'Ready for Courier': return 'Package is ready for collection'
    case 'Courier Assigned': return 'A seller-approved courier is assigned'
    case 'Pickup Verified': return 'Courier pickup was verified at the seller'
    case 'Out for Delivery': return 'Your package is on its way'
    case 'Ready for Seller Delivery': return `${seller.name} will deliver your Order`
    case 'Out for Seller Delivery': return `${seller.name} is on the way with your Order`
    case 'Ready for Collection': return `Collect from ${seller.name} in ${seller.area}`
    case 'Delivery Handoff': return `${order.fulfilment === 'Courier Delivery' ? 'The courier' : seller.name} displays the Delivery QR; ${scanner}`
    case 'Collection Handoff': return `${seller.name} displays the Collection QR; ${scanner}`
    case 'Completed': return order.fulfilment === 'Buyer Collection' ? 'Collection verified' : 'Delivery verified'
  }
}

/** An Order's stages, in its own fulfilment mode's timeline (rules 4.4–4.7). */
function orderStages(orderId: OrderId) {
  return ORDER_TIMELINES[ORDERS[orderId].fulfilment].map(state => ({ key: state, label: state, detail: stageDetail(state, orderId) }))
}

/**
 * The Buyer's Orders on the marketplace dataset (SIM-001, BUYER-010): the shared internal-simulation store, shown only in the simulation (the MVP shows the gate).
 * A clean list in status groups (Active, Completed, Cancelled, returned or failed), each row with its Seller, fulfilment mode, date and simulated total; an Order
 * opens its detail (lines, timeline, Handoffs, Review). The signed-in Buyer with no Orders sees why instead of an empty list.
 */
function DatasetOrders({ onBack, onChats, onNotifications, initialOpen }: { onBack?: () => void; onChats: () => void; onNotifications: () => void; initialOpen?: string | null }) {
  const BUYER = useBuyer()
  const { sim } = useSim()
  const [open, setOpen] = useState<string | null>(initialOpen ?? null)
  const orders = sortNewest(ordersOfBuyer(sim, BUYER))
  const groups = [{ title: 'Active', rows: orders.filter(isOpen) }, { title: 'Completed', rows: orders.filter(o => o.status === 'COMPLETED') }, { title: 'Cancelled, returned or failed', rows: orders.filter(o => o.status !== 'COMPLETED' && !isOpen(o)) }]
  return (
    <>
      <Header title="Orders" onBack={open ? () => setOpen(null) : onBack} trailing={<div className="flex gap-1"><IconButton label="Chats" onClick={onChats}><ChatIcon /></IconButton><IconButton label="Notifications" onClick={onNotifications}><BellIcon /></IconButton></div>} />
      <SimBar />
      <div className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden" data-sim-surface="buyer-orders">
        {open ? <SimOrderDetail orderId={open} actor={{ role: 'BUYER', id: BUYER }} onBack={() => setOpen(null)} /> : (
          <div className="p-4">
            <div className="font-display text-2xl font-semibold">Your Seller Orders</div>
            <p className="mt-1 text-sm text-text-muted">{orders.length === 0 ? 'No Orders for this account.' : `${orders.length} simulated Order${orders.length === 1 ? '' : 's'}, newest first. Totals are simulated: nothing was charged.`}</p>
            {orders.length === 0 && (
              <div data-orders-empty className="mt-6 flex flex-col items-center rounded-2xl bg-surface-raised px-5 py-8 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface text-text-muted"><IconOrders size={22} /></span>
                <div className="mt-3 font-display text-lg font-semibold">No Orders yet</div>
                <p className="mt-1 text-sm text-text-secondary">This account has no simulated Orders. Orders appear here once a Seller records one for this Buyer in the simulation.</p>
              </div>
            )}
            {(BUYER as string) !== 'BY-02' && !orders.some(isOpen) && <PrototypeNote>This account has no active Orders. Hana (BY-02) is the primary simulation Buyer: choose her in the account selector to follow an active Order.</PrototypeNote>}
            {groups.filter(g => g.rows.length).map(group => (
              <section key={group.title} aria-label={group.title}>
                <SectionLabel>{group.title} · {group.rows.length}</SectionLabel>
                <div className="overflow-hidden rounded-xl border border-border"><OrderRows orders={group.rows} who="buyer" onOpen={setOpen} /></div>
              </section>
            ))}
          </div>
        )}
      </div>
    </>
  )
}

function OrdersList({ at, onBack, onOrder, onChats, onNotifications, initialOpen }: { at: Moment; onBack?: () => void; onOrder: (id: OrderId) => void; onChats: () => void; onNotifications: () => void; initialOpen?: string | null }) {
  const BUYER = useBuyer()
  if (!isLegacy) return <DatasetOrders onBack={onBack} onChats={onChats} onNotifications={onNotifications} initialOpen={initialOpen} />
  // The Buyer's Orders at the story moment, most recently paid first.
  const orders = ordersAt({ buyer: BUYER }, at).sort((a, b) => paidAt(b).localeCompare(paidAt(a)))
  const active = orders.filter(id => orderStateAt(id, at) !== 'Completed')
  const completed = orders.filter(id => orderStateAt(id, at) === 'Completed')
  return (
    <>
      <Header title="Orders" onBack={onBack} trailing={<div className="flex gap-1"><IconButton label="Chats" onClick={onChats}><ChatIcon /></IconButton><IconButton label="Notifications" onClick={onNotifications}><BellIcon /></IconButton></div>} />
      <div className="flex-1 overflow-y-auto p-4">
        <div className="font-display text-2xl font-semibold">Your Seller Orders</div>
        <p className="mt-1 text-sm text-text-muted">Track preparation and verified handoff progress.</p>
        <SectionLabel>Active</SectionLabel>
        {active.length === 0 && <p className="text-sm text-text-muted">No active Seller Orders</p>}
        {active.map(id => {
          const order = ORDERS[id]
          const seller = SELLERS[order.seller].name
          const state = orderStateAt(id, at)
          return (
            <button key={id} onClick={() => onOrder(id)} className="mb-3 w-full rounded-2xl border border-border bg-surface p-4 text-left shadow-sm">
              <SellerIdentity initials={initials(seller)} name={seller} meta={`Order ${id} · ${state}`} />
              <div className="my-4 flex gap-3">
                <Placeholder label={PRODUCTS[order.lines[0].product].name} className="h-20 w-16 rounded-lg" />
                <span className="flex-1"><span className="block text-sm font-semibold">{order.lines.map(line => PRODUCTS[line.product].name).join(' · ')}</span><span className="mt-1 block text-xs text-text-muted">{order.lines.map(line => `${lineOptions(line)} · Quantity ${line.quantity}`).join(' · ')}</span><span className="mt-2 block text-sm font-bold">{formatEtb(orderTotals(id).total)}</span></span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-success-bg px-3 py-2 text-xs"><span className="font-semibold text-success">{state}</span><span className="text-text-secondary">View progress ›</span></div>
            </button>
          )
        })}
        <SectionLabel>Completed</SectionLabel>
        {completed.map(id => {
          const seller = SELLERS[ORDERS[id].seller].name
          return (
            <div key={id} className="mb-3 rounded-2xl border border-border p-4 opacity-80">
              <SellerIdentity initials={initials(seller)} name={seller} meta={`Order ${id} · Completed`} />
              <div className="mt-3 flex items-center justify-between text-xs"><span className="text-text-secondary">{ORDERS[id].lines.map(line => PRODUCTS[line.product].name).join(' · ')}</span><span className="font-semibold">{formatEtb(orderTotals(id).total)}</span></div>
            </div>
          )
        })}
      </div>
    </>
  )
}

function OrderDetail({ orderId, at, stage, setStage, onBack, onDelegate, onScan, onOtp, onCompleted, onClaim, onChat }: {
  orderId: OrderId; at: Moment; stage: OrderState; setStage: (stage: OrderState) => void; onBack: () => void; onDelegate: () => void
  onScan: () => void; onOtp: () => void; onCompleted: () => void; onClaim: () => void; onChat: () => void
}) {
  const order = ORDERS[orderId]
  const stages = orderStages(orderId)
  const totals = orderTotals(orderId)
  const currentIndex = Math.max(0, stages.findIndex(item => item.key === stage))
  const current = stages[currentIndex]
  const courierMode = order.fulfilment === 'Courier Delivery'
  // The final Handoff as it stands at the story moment; a previewed earlier state shows none.
  const previewing = stage !== orderStateAt(orderId, at)
  return (
    <>
      <Header title={`Order ${orderId}`} onBack={onBack} trailing={<IconButton label="Chat with seller" onClick={onChat}><ChatIcon /></IconButton>} />
      <div className="flex-1 overflow-y-auto p-4">
        <div className="rounded-2xl bg-brand-muted p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-brand-dark">Current status</div>
          <div className="mt-1 font-display text-2xl font-semibold">{current.label}</div>
          <div className="mt-1 text-sm text-text-secondary">{current.detail}</div>
        </div>

        <div className="mt-4">
          <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-text-muted">Prototype status</div>
          <div className="flex gap-1.5 overflow-x-auto pb-2">
            {stages.map(item => <Choice key={item.key} active={item.key === stage} onClick={() => setStage(item.key)}>{item.label}</Choice>)}
          </div>
        </div>

        <SectionLabel>Progress</SectionLabel>
        <div className="ml-2">
          {stages.map((item, index) => (
            <TimelineItem key={item.key} label={item.label} detail={item.detail} done={index <= currentIndex} current={index === currentIndex} last={index === stages.length - 1} />
          ))}
        </div>

        {!previewing && <FinalHandoffCard handoff={finalHandoffAt(orderId, at)} at={at} onDelegate={onDelegate} onScan={onScan} onOtp={onOtp} onCompleted={onCompleted} />}

        <SectionLabel>Order summary</SectionLabel>
        <div className="rounded-xl bg-surface-raised p-4">
          <PriceRow label="Buyer" value={shortName(BUYERS[order.buyer].name)} />
          <PriceRow label="Seller" value={SELLERS[order.seller].name} />
          {/* Courier details belong to Courier Delivery Orders only (rule 4.7). */}
          {courierMode && order.courier && <PriceRow label="Courier" value={currentIndex >= stages.findIndex(item => item.key === 'Courier Assigned') ? COURIERS[order.courier].name : 'Not assigned'} />}
          <PriceRow label="Product" value={formatEtb(totals.products)} />
          <PriceRow label={order.fulfilment} value={formatEtb(totals.delivery)} />
          <PriceRow label={SURCHARGE_LABEL} value={formatEtb(totals.surcharge)} />
          <div className="mt-2 border-t border-border pt-3"><PriceRow label="Paid total" value={formatEtb(totals.total)} strong /></div>
        </div>
        <div className="mt-4 flex gap-2">
          <Button variant="tertiary" size="sm" onClick={onChat} style={{ flex: 1 }}>Chat with seller</Button>
          <Button variant="tertiary" size="sm" onClick={onClaim} style={{ flex: 1 }}>Problem with this Order?</Button>
        </div>
      </div>
    </>
  )
}

function TimelineItem({ label, detail, done, current, last }: { label: string; detail: string; done: boolean; current: boolean; last: boolean }) {
  return (
    <div className="flex gap-3">
      <div className="flex flex-col items-center">
        <span className={`flex h-6 w-6 items-center justify-center rounded-full border ${done ? 'border-brand bg-brand text-on-brand' : 'border-border-strong bg-surface text-text-muted'}`}>{done ? <CheckIconSmall /> : ''}</span>
        {!last && <span className={`h-12 w-0.5 ${done && !current ? 'bg-brand' : 'bg-border'}`} />}
      </div>
      <div className="pb-5"><div className={`text-sm font-semibold ${current ? 'text-brand-text' : done ? 'text-text-primary' : 'text-text-muted'}`}>{label}</div><div className="text-xs text-text-muted">{detail}</div></div>
    </div>
  )
}

function DelegatedRecipient({ handoff, onBack, onSave }: { handoff: FinalHandoff; onBack: () => void; onSave: () => void }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  // What the recipient will scan, in the Order's own mode (WO-006A requirements 1–3): the courier's Delivery QR, or the
  // Seller's Delivery or Collection QR.
  const scans = handoff.mode === 'Courier Delivery'
    ? 'the courier’s Delivery QR or use the fallback OTP'
    : `${presenterName(handoff)}’s ${handoff.qr} or use the verification code`
  return (
    <>
      <Header title="Delegated recipient" onBack={onBack} />
      <div className="flex-1 overflow-y-auto p-5">
        <div className="font-display text-2xl font-semibold">Someone else will receive this</div>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">{`Add a trusted person who can scan ${scans} at handoff.`}</p>
        <div className="mt-6 flex flex-col gap-4">
          <TextInput label="Recipient name" value={name} onChange={e => setName(e.target.value)} placeholder="Full name" />
          <PhoneInput label="Recipient phone" value={phone} onChange={setPhone} />
        </div>
        <div className="mt-6 rounded-xl bg-warning-bg p-4">
          <div className="text-sm font-semibold text-warning">Receiving permission only</div>
          <p className="mt-1 text-xs leading-relaxed text-text-secondary">The delegated recipient can receive this package, but does not gain:</p>
          <ul className="mt-3 space-y-2 text-xs text-text-secondary">
            <li>• Review rights</li><li>• Claim ownership</li><li>• Refund rights</li><li>• Order ownership</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border p-4 pb-6"><Button size="lg" disabled={!name || !phone} onClick={onSave} style={{ width: '100%' }}>Save delegated recipient</Button></div>
    </>
  )
}

// ---------- The final Handoff (WO-006A; rules 8.2, 8.7–8.10, 10.1–10.2; specification §19, §56) ----------
// The giver displays the final QR and the receiver scans it: the assigned Courier gives a Courier Delivery, the Seller a
// Seller Delivery or a Buyer Collection. The Buyer, or the authorized recipient, never displays a QR. QR is primary, the
// verification code is the fallback, and Manual Verification stays Operator-only emergency recovery. Every screen reads
// the Handoff from DEMO_DATA at the story moment, so it's offered only while open and accepted only once.

type HandoffMethod = 'QR' | 'OTP'

/** The giver as the Buyer sees them: the assigned Courier, or the Seller (its team member shows on Seller surfaces). */
function presenterName(handoff: FinalHandoff): string {
  return 'courier' in handoff.presenter ? COURIERS[handoff.presenter.courier].name : SELLERS[handoff.presenter.seller].name
}

/** The authorized recipient who receives and scans instead of the Buyer, by short name, if there is one (rule 10.1). */
function recipientName(handoff: FinalHandoff): string | undefined {
  return handoff.recipient.delegate && shortName(handoff.recipient.delegate.name)
}

/** Collection for Buyer Collection, Delivery for the two delivery modes. */
function handoffKind(handoff: FinalHandoff): 'Collection' | 'Delivery' {
  return handoff.mode === 'Buyer Collection' ? 'Collection' : 'Delivery'
}

/** Where a Buyer Collection Order is collected, as precisely as DEMO_DATA records it: the Seller's place, else its area. */
function collectionPlace(handoff: FinalHandoff): string {
  const seller = SELLERS[ORDERS[handoff.order].seller]
  return seller.buyerCollection?.place ?? seller.area ?? '—'
}

/** '5:56 PM' on the story moment's day, '26 Sep, 11:20 AM' on another. */
function handoffTime(time: Timestamp | undefined, at: Moment): string {
  if (!time) return '—'
  return time.slice(0, 10) === at.at.slice(0, 10) ? formatClock12(time) : `${formatDayMonth(time)}, ${formatClock12(time)}`
}

/** The final Handoff on Order Detail as it stands at the story moment (WO-006A requirements 1–4). */
function FinalHandoffCard({ handoff, at, onDelegate, onScan, onOtp, onCompleted }: {
  handoff: FinalHandoff; at: Moment; onDelegate: () => void; onScan: () => void; onOtp: () => void; onCompleted: () => void
}) {
  const giver = presenterName(handoff)
  const delegate = recipientName(handoff)
  const seller = SELLERS[ORDERS[handoff.order].seller]
  if (handoff.phase === 'approaching') {
    // On the way, or waiting for collection: no final QR exists yet, so there is nothing to scan.
    const plan = handoff.mode === 'Buyer Collection'
      ? `Collect from ${giver} in ${seller.area}, at the ${collectionPlace(handoff)}${seller.buyerCollection ? ` (${seller.buyerCollection.hours})` : ''}. When you’re together, ${giver} displays the Collection QR and ${delegate ? `${delegate}, your authorized recipient, scans it.` : 'you scan it.'}`
      : `When ${giver}${handoff.mode === 'Courier Delivery' ? ', your courier,' : ''} arrives${handoff.mode === 'Seller Delivery' ? ' with your Order' : ''}, they display the Delivery QR. ${delegate ? `${delegate}, your authorized recipient, scans it.` : 'You or your delegate scans it.'}`
    return (
      <div className="mt-2 rounded-2xl border border-brand/20 p-4">
        <div className="font-display text-lg font-semibold">{handoff.mode === 'Buyer Collection' ? 'Ready for collection' : 'Prepare for handoff'}</div>
        <p className="mt-1 text-xs leading-relaxed text-text-muted">{plan}</p>
        {delegate
          ? <div className="mt-3 rounded-xl bg-surface-raised px-3 py-2 text-xs font-semibold text-text-secondary">Recipient authorized · {delegate}</div>
          : <Button variant="tertiary" onClick={onDelegate} style={{ width: '100%', marginTop: 14 }}>Someone else will receive this</Button>}
      </div>
    )
  }
  if (handoff.phase === 'open') {
    // The giver displays the final QR now. The recipient is fixed while the Handoff is open, so it can't be changed here.
    const title = handoff.mode === 'Courier Delivery' ? 'Courier is ready to complete delivery' : handoff.mode === 'Seller Delivery' ? `${giver} is ready to complete delivery` : `${giver} is ready to hand over your Order`
    return (
      <div className="mt-2 rounded-2xl border border-brand/20 p-4">
        <div className="font-display text-lg font-semibold">{title}</div>
        <p className="mt-1 text-xs leading-relaxed text-text-muted">{`${giver} displays the ${handoff.qr}${handoff.mode === 'Buyer Collection' ? ` at the ${collectionPlace(handoff)}` : ''}. ${delegate ? `${delegate}, your authorized recipient, scans it to confirm receipt.` : 'Scan it to confirm you received your Order.'}`}</p>
        <Button onClick={onScan} style={{ width: '100%', marginTop: 14 }}>{`Scan ${handoff.qr}`}</Button>
        <button onClick={onOtp} className="mt-3 w-full text-center text-xs font-semibold text-brand-text">Having trouble scanning? Use verification code</button>
      </div>
    )
  }
  if (handoff.phase === 'verified') {
    return (
      <div className="mt-2 rounded-2xl bg-success-bg p-4">
        <div className="font-display text-lg font-semibold">{handoffKind(handoff)} verified</div>
        <p className="mt-1 text-xs leading-relaxed text-text-secondary">{`Final handoff verified at ${handoffTime(handoff.verifiedAt, at)}${delegate ? ` by ${delegate}, your authorized recipient` : ''}. Order ${handoff.order} is Completed.`}</p>
        <Button variant="tertiary" onClick={onCompleted} style={{ width: '100%', marginTop: 14 }}>View completed Order</Button>
      </div>
    )
  }
  return null
}

/** The scanner or code screen while the Handoff isn't open: no final QR exists yet, so nothing can be verified. */
function HandoffNotOpen({ handoff, onBack }: { handoff: FinalHandoff; onBack: () => void }) {
  const giver = presenterName(handoff)
  return (
    <>
      <Header title="Final handoff" onBack={onBack} />
      <div className="flex flex-1 flex-col items-center justify-center px-7 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-surface-raised text-text-muted"><ScanIcon /></span>
        <div className="mt-5 font-display text-2xl font-semibold">{handoff.qr} not available yet</div>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">{handoff.mode === 'Buyer Collection' ? `${giver} displays the Collection QR only when you’re together at the ${collectionPlace(handoff)}.` : `${giver} displays the Delivery QR when they hand over your Order.`} There’s nothing to scan before then.</p>
      </div>
      <div className="p-4 pb-6"><Button size="lg" variant="tertiary" onClick={onBack} style={{ width: '100%' }}>Back to Order</Button></div>
    </>
  )
}

/** A scan or code after the Handoff was verified: it was accepted once, and nothing changes (WO-006A). */
function HandoffDone({ handoff, at, onBack, onCompleted }: { handoff: FinalHandoff; at: Moment; onBack: () => void; onCompleted: () => void }) {
  return (
    <>
      <Header title="Final handoff" onBack={onBack} />
      <div className="flex flex-1 flex-col items-center justify-center px-7 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-success-bg text-success"><CheckIcon /></span>
        <div role="status" className="mt-5">
          <div className="font-display text-2xl font-semibold">{handoffKind(handoff)} already verified</div>
          <p className="mt-2 text-sm leading-relaxed text-text-secondary">{`Order ${handoff.order} was completed at ${handoffTime(handoff.verifiedAt, at)}. Its final handoff is verified once, so there’s nothing more to scan.`}</p>
        </div>
      </div>
      <div className="p-4 pb-6"><Button size="lg" onClick={onCompleted} style={{ width: '100%' }}>View completed Order</Button></div>
    </>
  )
}

function DeliveryScanner({ handoff, at, onBack, onCamera, onOtp, onCompleted }: {
  handoff: FinalHandoff; at: Moment; onBack: () => void; onCamera: () => void; onOtp: () => void; onCompleted: () => void
}) {
  if (handoff.phase === 'verified') return <HandoffDone handoff={handoff} at={at} onBack={onBack} onCompleted={onCompleted} />
  if (handoff.phase !== 'open') return <HandoffNotOpen handoff={handoff} onBack={onBack} />
  const giver = presenterName(handoff)
  const delegate = recipientName(handoff)
  // Each mode's own instruction: the Courier for Courier Delivery, the Seller for Seller Delivery and Buyer Collection.
  const instruction = delegate
    ? `${delegate}, your authorized recipient, receives this Order and scans the ${handoff.qr} ${giver} displays.`
    : handoff.mode === 'Courier Delivery'
      ? `Ask ${giver}, your courier, to display the Delivery QR, then scan it with your camera to verify handoff.`
      : handoff.mode === 'Seller Delivery'
        ? `${giver} displays the Delivery QR when they hand over your Order. Scan it with your camera to verify handoff.`
        : `At the ${collectionPlace(handoff)}, ${giver} displays the Collection QR when they hand over your Order. Scan it with your camera to verify handoff.`
  return (
    <>
      <Header title="Final handoff" onBack={onBack} />
      <div className="flex flex-1 flex-col items-center justify-center px-7 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-muted text-brand-text"><ScanIcon /></span>
        <div className="mt-5 font-display text-2xl font-semibold">Scan {handoff.qr}</div>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">{instruction}</p>
        <div className="mt-5 w-full rounded-xl bg-info-bg p-3 text-xs leading-relaxed text-info">{delegate ? `${delegate} scans ${giver}’s QR. Nobody receiving an Order displays a QR.` : `You scan ${giver}’s QR. You never need to display a QR.`}</div>
      </div>
      <div className="p-4 pb-6">
        <Button size="lg" onClick={onCamera} style={{ width: '100%' }}>Open camera</Button>
        <button onClick={onOtp} className="mt-4 w-full text-center text-xs font-semibold text-brand-text">Having trouble scanning? Use verification code</button>
      </div>
    </>
  )
}

function ScannerCamera({ handoff, onBack, onScan, onUnreadable }: { handoff: FinalHandoff; onBack: () => void; onScan: () => void; onUnreadable: () => void }) {
  const giver = presenterName(handoff)
  return (
    <div className="relative flex flex-1 flex-col overflow-hidden bg-ink text-white">
      <div className="relative z-10 flex items-center gap-3 p-4"><IconButton label="Close camera" onClick={onBack} dark>×</IconButton><div className="font-display text-lg font-semibold">Scan {giver}’s {handoff.qr}</div></div>
      <div className="flex flex-1 flex-col items-center justify-center">
        <div role="img" aria-label={`Simulated camera frame for scanning ${giver}’s ${handoff.qr}`} className="relative h-60 w-60 rounded-3xl border-2 border-white/80">
          <span className="absolute left-3 right-3 top-1/2 h-0.5 bg-brand shadow-lg" />
          <span className="absolute inset-10 grid grid-cols-4 gap-2 opacity-30">{Array.from({ length: 16 }).map((_, i) => <span key={i} className={`${i % 3 === 0 ? 'bg-white' : 'border border-white'} rounded-sm`} />)}</span>
        </div>
        <p className="mt-6 px-8 text-center text-sm text-white/70">Position the {handoff.qr} shown on {giver}’s device inside the frame.</p>
      </div>
      <div className="p-5 pb-8">
        <Button onClick={onScan} size="lg" style={{ width: '100%' }}>Simulate QR detected</Button>
        {/* The §56 Failed state, deterministically: the scan doesn't verify and nothing changes. */}
        <button onClick={onUnreadable} className="mt-4 w-full text-center text-xs font-semibold text-white/80" style={{ outlineColor: 'var(--color-text-inverse)' }}>Simulate unreadable QR</button>
      </div>
    </div>
  )
}

function QrVerifying({ handoff, onVerified }: { handoff: FinalHandoff; onVerified: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-7 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-info-bg text-info"><ProcessingIcon /></span>
      <div role="status" className="mt-5">
        <div className="font-display text-2xl font-semibold">Verifying {handoffKind(handoff).toLowerCase()}</div>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">Adulis is verifying the {handoff.qr} against Order {handoff.order}.</p>
      </div>
      <Button onClick={onVerified} variant="tertiary" style={{ marginTop: 32 }}>Complete verification</Button>
    </div>
  )
}

/** The §56 Failed state: the QR didn't verify, so nothing changed; try again, or use the verification code (§19). */
function ScanFailed({ handoff, at, onBack, onRetry, onCode }: { handoff: FinalHandoff; at: Moment; onBack: () => void; onRetry: () => void; onCode: () => void }) {
  const message = `The ${handoff.qr} couldn’t be read, so nothing changed: Order ${handoff.order} is still at ${orderStateAt(handoff.order, at) ?? '—'}.`
  return (
    <>
      <Header title="Final handoff" onBack={onBack} />
      <div className="flex flex-1 flex-col items-center justify-center">
        <p role="alert" className="sr-only">{`${handoff.qr} not verified. ${message}`}</p>
        <VerificationFailed title={`${handoff.qr} not verified`} message={message} onRetry={onRetry} onFallback={onCode} />
      </div>
    </>
  )
}

function DeliveryConfirmed({ handoff, at, method, repeat, onContinue }: { handoff: FinalHandoff; at: Moment; method?: HandoffMethod; repeat: boolean; onContinue: () => void }) {
  // The verified final scan completes the Order, so its time is the Order's Completed time (DEMO_DATA).
  const time = handoffTime(handoff.verifiedAt, at)
  const giver = presenterName(handoff)
  const delegate = recipientName(handoff)
  // This session's method, or DEMO_DATA's when the Handoff was verified before this session.
  const used = method ?? (handoff.method === 'OTP fallback' ? 'OTP' : 'QR')
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-success-bg text-success"><CheckIcon /></span>
      <div role="status" className="mt-5">
        <div className="font-display text-2xl font-semibold">{handoffKind(handoff)} {repeat ? 'already verified' : 'confirmed'}</div>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">{repeat ? `This handoff was verified once, at ${time}. Nothing changed.` : used === 'QR' ? `Final handoff is verified. ${delegate ?? 'You'} scanned ${giver}’s ${handoff.qr} at ${time}.` : `Final handoff is verified with the verification code at ${time}.`}</p>
      </div>
      <div className="mt-6 w-full rounded-xl bg-success-bg p-4 text-left">
        <PriceRow label="Seller Order" value={handoff.order} />
        <PriceRow label="Handoff" value="Verified" strong />
        <PriceRow label="Method" value={used === 'QR' ? 'QR' : 'Verification code'} />
        <PriceRow label="Received by" value={delegate ? `${delegate} (authorized recipient)` : shortName(BUYERS[handoff.recipient.buyer].name)} />
      </div>
      {delegate && <p className="mt-3 text-xs leading-relaxed text-text-muted">Order ownership, Claim, refund and Review rights stay with you.</p>}
      <Button size="lg" onClick={onContinue} style={{ width: '100%', marginTop: 24 }}>Continue</Button>
    </div>
  )
}

function OtpFallback({ handoff, at, onBack, onVerify, onCompleted }: { handoff: FinalHandoff; at: Moment; onBack: () => void; onVerify: () => void; onCompleted: () => void }) {
  const [otp, setOtp] = useState('')
  if (handoff.phase === 'verified') return <HandoffDone handoff={handoff} at={at} onBack={onBack} onCompleted={onCompleted} />
  if (handoff.phase !== 'open') return <HandoffNotOpen handoff={handoff} onBack={onBack} />
  const delegate = handoff.recipient.delegate
  // The code goes to the recipient's phone as DEMO_DATA records it (WO-006A requirement 5), never via the Courier.
  const phone = delegate?.phoneMasked ?? BUYERS[handoff.recipient.buyer].phoneMasked
  return (
    <>
      <Header title="Verification code" onBack={onBack} />
      <div className="flex-1 p-5">
        <div className="font-display text-2xl font-semibold">Enter verification code</div>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">{delegate
          ? `If the QR can’t be scanned, Adulis sends a one-time verification code to ${shortName(delegate.name)}’s phone (${phone}). Enter the verification code sent to that phone once the Order is received.`
          : `If the QR can’t be scanned, Adulis sends a one-time verification code to your phone${phone ? ` (${phone})` : ''}. Enter the verification code sent to your phone once you’ve received your Order.`}</p>
        <div className="mt-7"><TextInput label="6-digit verification code" value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" inputMode="numeric" /></div>
        <div className="mt-5 rounded-xl bg-warning-bg p-3 text-xs leading-relaxed text-text-secondary">Only use it while the Order is handed over in person. The code works once, for this handoff only.</div>
      </div>
      <div className="border-t border-border p-4 pb-6"><Button size="lg" disabled={otp.length !== 6} onClick={onVerify} style={{ width: '100%' }}>Verify handoff</Button></div>
    </>
  )
}

function CompletedOrder({ orderId, at, onBack, onReview, onClaim }: { orderId: OrderId; at: Moment; onBack: () => void; onReview: () => void; onClaim: () => void }) {
  const order = ORDERS[orderId]
  const names = order.lines.map(line => PRODUCTS[line.product].name).join(' · ')
  const handoff = finalHandoffAt(orderId, at)
  const delegate = recipientName(handoff)
  // The review right is the Order Buyer's, from the verified final Handoff, never the recipient's (rules 10.2, 11.1).
  const eligibility = reviewEligibilityAt(orderId, at)
  return (
    <>
      <Header title="Completed Order" onBack={onBack} />
      <div className="flex-1 overflow-y-auto p-5">
        <div className="rounded-2xl bg-success-bg p-5 text-center"><span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success text-on-status"><CheckIcon /></span><div className="mt-3 font-display text-2xl font-semibold">Completed</div><div className="mt-1 text-sm text-text-secondary">{handoffKind(handoff)} verified · Order {orderId}</div>{delegate && <div className="mt-1 text-xs text-text-muted">Received by {delegate}, your authorized recipient</div>}</div>
        <SectionLabel>Your order</SectionLabel>
        <div className="flex gap-3"><Placeholder label={names} className="h-24 w-20 rounded-xl" /><div><div className="text-sm font-semibold">{names}</div><div className="mt-1 text-xs text-text-muted">{SELLERS[order.seller].name} · {order.lines.map(lineOptions).join(' · ')}</div><div className="mt-2 text-sm font-bold">{formatEtb(orderTotals(orderId).total)} paid</div></div></div>
        {eligibility.eligible && !eligibility.review && <div className="mt-6 rounded-xl border border-brand/20 p-4"><div className="font-display text-lg font-semibold">How was your order?</div><p className="mt-1 text-xs text-text-muted">Your verified handoff means this order now qualifies for a review.</p><p className="mt-1 text-xs font-semibold text-text-secondary">Eligible for review from {handoffTime(eligibility.from, at)} · Not reviewed yet</p><Button onClick={onReview} style={{ width: '100%', marginTop: 14 }}>Review Order</Button></div>}
        {eligibility.review && <div className="mt-6 rounded-xl bg-surface-raised p-4 text-sm text-text-secondary">You reviewed this Order.</div>}
        <button onClick={onClaim} className="mt-5 w-full text-center text-xs font-semibold text-brand-text">Problem with this Order?</button>
      </div>
    </>
  )
}

/**
 * Reviewing a completed Order (Flow I; PR-005). Its Review Grant gives a Product Review of each Product and a Seller
 * Review of the Seller: separate forms, each with its own rating and text, never one blended score.
 */
function ReviewOrder({ orderId, onBack, onSubmit }: { orderId: OrderId; onBack: () => void; onSubmit: (written: { product?: ProductId; rating: number; text: string }[]) => void }) {
  const order = ORDERS[orderId]
  const products = [...new Set(order.lines.map(line => line.product))]
  const [quality, setQuality] = useState<Partial<Record<ProductId, number>>>({})
  const [productText, setProductText] = useState<Partial<Record<ProductId, string>>>({})
  const [service, setService] = useState(0)
  const [sellerText, setSellerText] = useState('')
  const seller = SELLERS[order.seller].name
  const submit = () => onSubmit([
    ...products.map(product => ({ product, rating: quality[product] ?? 0, text: (productText[product] ?? '').trim() })),
    { rating: service, text: sellerText.trim() },
  ])
  return (
    <>
      <Header title="Review Order" onBack={onBack} />
      <div className="flex-1 overflow-y-auto p-5">
        <SellerIdentity initials={initials(seller)} name={seller} meta={`Order ${orderId} · Verified completion`} />
        {products.map(product => {
          const line = order.lines.find(l => l.product === product)
          return (
            <section key={product} aria-label={`Product Review: ${PRODUCTS[product].name}`} className="mt-6">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">Product Review</div>
              <div className="font-semibold">{PRODUCTS[product].name}</div>
              {line && <div className="text-xs text-text-muted">{lineOptions(line)}</div>}
              <RatingField label="Product Quality" description="Materials, workmanship and description accuracy" value={quality[product] ?? 0} onChange={rating => setQuality(values => ({ ...values, [product]: rating }))} />
              <div className="mt-4"><Textarea label="Your Product Review (optional)" value={productText[product] ?? ''} onChange={e => setProductText(values => ({ ...values, [product]: e.target.value }))} placeholder="What should other buyers know about it?" rows={3} /></div>
            </section>
          )
        })}
        <section aria-label="Seller Review" className="mt-8">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">Seller Review</div>
          <div className="font-semibold">{seller}</div>
          <RatingField label="Seller Service" description="Communication, preparation and seller support" value={service} onChange={setService} />
          <div className="mt-4"><Textarea label="Your Seller Review (optional)" value={sellerText} onChange={e => setSellerText(e.target.value)} placeholder="How was the Seller's service?" rows={3} /></div>
        </section>
        <div className="mt-4 rounded-xl bg-surface-raised p-3 text-xs text-text-muted">Product Reviews and the Seller Review are separate, each with its own rating.</div>
      </div>
      <div className="border-t border-border p-4 pb-6"><Button size="lg" disabled={!service || products.some(product => !quality[product])} onClick={submit} style={{ width: '100%' }}>Submit reviews</Button></div>
    </>
  )
}

function RatingField({ label, description, value, onChange }: { label: string; description: string; value: number; onChange: (value: number) => void }) {
  return (
    <div className="mt-7 border-b border-border pb-6">
      <div className="font-display text-lg font-semibold">{label}</div><div className="text-xs text-text-muted">{description}</div>
      {/* The star size is on the row: buttons inherit their font (index.css), so a size class on a button does nothing. */}
      <div className="mt-3 flex justify-between text-3xl">{[1, 2, 3, 4, 5].map(rating => <button key={rating} onClick={() => onChange(rating)} aria-label={`${rating} star${rating === 1 ? '' : 's'}`} aria-pressed={rating <= value} className={`min-w-11 ${rating <= value ? 'text-warning' : 'text-border-strong'}`}>★</button>)}</div>
    </div>
  )
}

function ClaimStart({ orderId, issue, setIssue, onBack, onContinue }: { orderId: OrderId; issue: string; setIssue: (issue: string) => void; onBack: () => void; onContinue: () => void }) {
  return (
    <>
      <Header title="Problem with this Order?" onBack={onBack} />
      <div className="flex-1 overflow-y-auto p-5">
        <div className="font-display text-2xl font-semibold">What happened?</div>
        <p className="mt-1 text-sm text-text-muted">Select the issue that best describes your problem with Order {orderId}.</p>
        <div className="mt-5 flex flex-col gap-2">
          {CLAIM_ISSUES.map(option => <button key={option} onClick={() => setIssue(option)} className={`flex items-center gap-3 rounded-xl border p-4 text-left text-sm font-semibold ${issue === option ? 'border-brand bg-brand-muted' : 'border-border'}`}><span className={`h-4 w-4 rounded-full border ${issue === option ? 'border-4 border-brand' : 'border-border-strong'}`} />{option}</button>)}
        </div>
      </div>
      <div className="border-t border-border p-4 pb-6"><Button size="lg" disabled={!issue} onClick={onContinue} style={{ width: '100%' }}>Continue</Button></div>
    </>
  )
}

function ClaimForm({ claimId, issue, onBack, onSubmit }: { claimId?: ClaimId; issue: string; onBack: () => void; onSubmit: () => void }) {
  const [details, setDetails] = useState('')
  const [evidence, setEvidence] = useState(false)
  // A DEMO_DATA Claim adds its recorded evidence photos; a transient claim adds the one simulated photo.
  const photos = claimId ? CLAIMS[claimId].evidencePhotos : 1
  return (
    <>
      <Header title="Claim details" onBack={onBack} />
      <div className="flex-1 overflow-y-auto p-5">
        <div className="rounded-xl bg-surface-raised p-3 text-sm"><span className="font-semibold">Issue:</span> {issue}</div>
        <div className="mt-5"><Textarea label="Describe the problem" value={details} onChange={e => setDetails(e.target.value)} placeholder="Tell us what happened and what part of the order is affected." rows={5} /></div>
        <SectionLabel>Evidence</SectionLabel>
        <button onClick={() => setEvidence(true)} className={`flex w-full items-center gap-3 rounded-xl border border-dashed p-4 text-left ${evidence ? 'border-success bg-success-bg' : 'border-border-strong'}`}>
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-raised text-lg">{evidence ? <CheckIconSmall /> : '+'}</span>
          <span><span className="block text-sm font-semibold">{evidence ? `${photos} photo${photos === 1 ? '' : 's'} added` : 'Add photos or video'}</span><span className="text-xs text-text-muted">Show the item, packaging and affected area</span></span>
        </button>
        <p className="mt-4 text-xs leading-relaxed text-text-muted">Your claim and evidence are evaluated against the order and verified handoff record.</p>
      </div>
      <div className="border-t border-border p-4 pb-6"><Button size="lg" disabled={!details || !evidence} onClick={onSubmit} style={{ width: '100%' }}>Submit claim</Button></div>
    </>
  )
}

function ClaimStatus({ orderId, claimId, at, onDone }: { orderId: OrderId; claimId?: ClaimId; at: Moment; onDone: () => void }) {
  // A submitted Claim is Open until an Operator takes it (Claims). A transient claim has no DEMO_DATA identifier.
  const state = (claimId && claimStateAt(claimId, at)) || 'Open'
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-info-bg text-info"><CheckIcon /></span>
      <div className="mt-5 font-display text-2xl font-semibold">Claim submitted</div>
      <p className="mt-2 text-sm leading-relaxed text-text-secondary">We received your issue and evidence. You’ll be notified when the review status changes.</p>
      <div className="mt-6 w-full rounded-xl bg-surface-raised p-4 text-left">{claimId && <PriceRow label="Claim" value={claimId} />}<PriceRow label="Status" value={state} strong /><PriceRow label="Seller Order" value={orderId} /></div>
      <Button size="lg" onClick={onDone} style={{ width: '100%', marginTop: 24 }}>Return to Order</Button>
    </div>
  )
}

function ChatList({ at, sent, onBack, onConversation }: { at: Moment; sent: Partial<Record<ConversationId, readonly MessageRecord[]>>; onBack: () => void; onConversation: (seller: SellerId) => void }) {
  const BUYER = useBuyer()
  // The Buyer's conversations with messages by the story moment, latest first. Each previews its newest message: one
  // Maya sent in this session, if she has, otherwise DEMO_DATA's last. DEMO_DATA records no read state.
  const { state: { chats } } = useWorkspace()
  const threads = CONVERSATION_IDS.filter(id => CONVERSATIONS[id].buyer === BUYER)
    .flatMap(id => { const last = effectiveMessagesAt(id, at, sent[id]).pop(); return last ? [{ id, last }] : [] })
    .sort((a, b) => byMessageTime(b.last, a.last))
  return (
    <>
      <Header title="Messages" onBack={onBack} />
      <div className="flex-1 overflow-y-auto p-4">
        <SectionLabel>Buyer–Seller threads</SectionLabel>
        {Object.values(chats).filter(c => c.buyerId === BUYER && !threads.some(t => CONVERSATIONS[t.id].seller === c.sellerId)).map(c => {
          const seller = SELLERS[c.sellerId as SellerId].name
          const last = c.messages[c.messages.length - 1]
          return <button key={c.key} onClick={() => onConversation(c.sellerId as SellerId)} className="flex w-full items-center gap-3 border-b border-border py-4 text-left"><span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-muted font-bold text-brand-dark"><Pic src={liveSellerLogo(c.sellerId)}>{initials(seller)}</Pic></span><span className="min-w-0 flex-1"><span className="flex justify-between"><span className="font-semibold">{seller}</span></span><span className="block truncate text-xs text-text-secondary">{last?.text}</span></span></button>
        })}
        {threads.map(({ id, last }) => {
          const seller = SELLERS[CONVERSATIONS[id].seller].name
          return <button key={id} onClick={() => onConversation(CONVERSATIONS[id].seller)} className="flex w-full items-center gap-3 border-b border-border py-4 text-left"><span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-muted font-bold text-brand-dark"><Pic src={liveSellerLogo(CONVERSATIONS[id].seller)}>{initials(seller)}</Pic></span><span className="min-w-0 flex-1"><span className="flex justify-between"><span className="font-semibold">{seller}</span><span className="text-[10px] text-text-muted">{formatAge(last.at, at.at)}</span></span><span className="block truncate text-xs text-text-muted">{last.text}</span></span></button>
        })}
      </div>
    </>
  )
}

/**
 * Maya's one conversation with the Seller per Market (rule 12.1), answered first by the Seller's scripted assistant and then, if she asks,
 * by a person (BOT-006). The seeded history comes first; this session's messages follow, each stamped with the subject it was sent with.
 */
function Conversation({ sellerId, startContext, at, sent, onProduct, onCart, onBack }: {
  sellerId: SellerId; startContext: MessageContext; at: Moment; sent: Partial<Record<ConversationId, readonly MessageRecord[]>>
  onProduct: (productId: string) => void; onCart: () => void; onBack: () => void
}) {
  const BUYER = useBuyer()
  const conversation = conversationBetween(BUYER, sellerId)
  const seller = SELLERS[sellerId].name
  const messages = conversation ? effectiveMessagesAt(conversation, at, sent[conversation]) : []
  const startProductId = 'product' in startContext ? startContext.product : undefined
  const startSceneId = 'post' in startContext ? startContext.post : undefined
  return (
    <>
      <Header title={seller} onBack={onBack} />
      <div className="border-b border-border bg-warning-bg px-4 py-2 text-[10px] leading-relaxed text-text-secondary">Chat helps coordination, but messages do not change payment, order, fulfilment or handoff truth.</div>
      <BuyerChat sellerId={sellerId} at={at} startProductId={startProductId} startSceneId={startSceneId} onOpenProduct={onProduct} onOpenCart={onCart}
        history={messages.length ? messages.map((m, index) => <ChatMessage key={index} message={m} spaced={index > 0} />) : null} />
    </>
  )
}

/** A message with the chip of the context it was sent with (specification §22). Maya sees the Seller, never the team member. */
function ChatMessage({ message, spaced }: { message: MessageRecord; spaced?: boolean }) {
  const mine = message.from === 'buyer'
  return (
    <div role="listitem" className={`${mine ? 'ml-auto items-end' : 'items-start'} ${spaced ? 'mt-3' : ''} flex max-w-[78%] flex-col`}>
      <span className="mb-1 rounded-full border border-border bg-surface px-2 py-0.5 text-[10px] font-semibold text-text-secondary">Talking about: {buyerContextSubject(message.context)}</span>
      <div className={`${mine ? 'rounded-tr-sm bg-brand text-on-brand' : 'rounded-tl-sm bg-surface shadow-sm'} rounded-2xl p-3 text-sm`}>{message.text}</div>
    </div>
  )
}

// The Buyer app names chat contexts publicly (PR-005): Products and Scenes, never Product Posts or Scene Posts. The
// shared wording, which the Seller surfaces use, is unchanged.
const BUYER_CONTEXT_LABEL: Partial<Record<(typeof CONTEXT_GROUPS)[number]['kind'], string>> = { product: 'Products', post: 'Scenes' }
const buyerContextSubject = (context: MessageContext) => ('post' in context ? `${SHOPPABLE_POSTS[context.post].title} Scene` : contextSubject(context))

/** "Talking about": the composer's context choices, exactly the conversation's at the story moment (rules 12.5–12.6). */
function ContextSheet({ choices, selected, onSelect, onClose }: { choices: readonly MessageContext[]; selected: MessageContext; onSelect: (context: MessageContext) => void; onClose: () => void }) {
  return (
    <BottomSheet title="Talking about" onClose={onClose}>
      {dismiss => CONTEXT_GROUPS.map(group => {
        const options = choices.filter(choice => contextGroupOf(choice) === group.kind).map(choice => {
          const current = sameContext(choice, selected)
          return (
            <button key={contextKey(choice)} autoFocus={current} aria-current={current ? 'true' : undefined} onClick={() => { onSelect(choice); dismiss() }} className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm ${current ? 'bg-brand-muted font-semibold text-brand-dark' : 'text-text-primary'}`}>
              {buyerContextSubject(choice)}
              {current && <CheckIconSmall />}
            </button>
          )
        })
        if (!options.length) return null
        return 'label' in group
          ? <div key={group.kind} role="group" aria-labelledby={`context-group-${group.kind}`} className="mt-4"><div id={`context-group-${group.kind}`} className="mb-1 px-3 text-xs font-semibold uppercase tracking-wider text-text-muted">{BUYER_CONTEXT_LABEL[group.kind] ?? group.label}</div>{options}</div>
          : <div key={group.kind}>{options}</div>
      })}
    </BottomSheet>
  )
}

/** A Buyer notification in the list's title and detail form, from its DEMO_DATA event, and the Order it opens. */
function notificationText(n: NotificationRecord): { title: string; detail: string; order?: OrderId } {
  const e = n.event
  const about = (order: OrderId) => `${SELLERS[ORDERS[order].seller].name} · Order ${order}`
  switch (e.kind) {
    case 'Order Paid': return { title: 'Payment confirmed', detail: `Order ${e.order} was created after provider confirmation.`, order: e.order }
    case 'Order status': return { title: e.state, detail: about(e.order), order: e.order }
    // DEMO_DATA's wording: the Courier, or for Seller Delivery the Seller, is ready to complete delivery.
    case 'Delivery action': return { title: `${ORDERS[e.order].fulfilment === 'Courier Delivery' ? 'Courier' : SELLERS[ORDERS[e.order].seller].name} is ready to complete delivery`, detail: about(e.order), order: e.order }
    case 'Claim status': return { title: `Claim ${e.state}`, detail: `Claim ${e.claim} · Order ${CLAIMS[e.claim].order}`, order: CLAIMS[e.claim].order }
    case 'Review reminder': return { title: 'Review reminder', detail: about(e.order), order: e.order }
    default: return { title: e.kind, detail: '' }
  }
}

function Notifications({ at, onBack, onOrder, feed, onOpen, choices, simulation: sim, onSettings }: {
  at: Moment; onBack: () => void; onOrder: (id: OrderId) => void
  feed: BuyerFeed; onOpen: (n: BuyerNotification) => void; choices: Partial<Record<NotificationSetting, boolean>>; simulation: boolean; onSettings: () => void
}) {
  const BUYER = useBuyer()
  // DISCOVERY-003: the marketplace dataset's own list (read state, per-type choices, targets, empty states); the legacy dataset keeps the one below.
  if (!isLegacy) {
    const hiddenByChoice = feed.all.length > 0 && feed.items.length === 0 && settingsFor(sim).every(t => choices[t] === false)
    return (
      <>
        <Header title="Notifications" onBack={onBack} trailing={feed.unread > 0 ? <button onClick={feed.markAllRead} className="min-h-11 px-2 text-xs font-semibold text-brand-dark">Mark all read</button> : undefined} />
        <div className="flex-1 overflow-y-auto" data-notification-list data-unread={feed.unread}>
          {feed.all.length === 0 && <p data-notifications-empty="none" className="p-8 text-center text-sm text-text-muted">No notifications yet. Updates from Sellers you follow, replies in Chat and changes to Products you saved appear here.</p>}
          {feed.all.length > 0 && feed.items.length === 0 && (
            <div data-notifications-empty="filtered" className="p-8 text-center">
              <p className="text-sm text-text-muted">{hiddenByChoice ? 'Every notification type is switched off.' : 'Nothing to show with your current notification choices.'}</p>
              <Button variant="tertiary" onClick={onSettings} style={{ marginTop: 12 }}>Notification settings</Button>
            </div>
          )}
          {feed.items.map(n => (
            <button key={n.id} data-notification-id={n.id} data-type={n.type} data-target={`${n.target.kind}:${n.target.id}`} data-read={feed.isRead(n)} data-at={n.at} data-generated={n.generated} onClick={() => onOpen(n)} className={`flex min-h-11 w-full gap-3 border-b border-border p-4 text-left ${feed.isRead(n) ? 'bg-surface' : 'bg-brand-muted/40'}`}>
              <span className={`mt-1.5 h-2 w-2 flex-shrink-0 rounded-full ${feed.isRead(n) ? 'bg-transparent' : 'bg-brand'}`} />
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{n.title}</span><span className="mt-1 block text-xs leading-relaxed text-text-muted">{n.detail}</span><span className="mt-1 block text-[10px] uppercase tracking-wide text-text-muted">{TYPE_LABEL[n.type]}</span></span>
              <span className="text-[10px] text-text-muted">{formatAge(n.at, at.at)}</span>
            </button>
          ))}
          {feed.items.length > 0 && <div className="p-4 text-center"><button onClick={onSettings} className="min-h-11 text-xs font-semibold text-brand-dark">Notification settings</button></div>}
        </div>
      </>
    )
  }
  // The Buyer's notifications at the story moment. DEMO_DATA records no read state, so none is marked unread.
  // The current MVP has no Orders, so notifications about Orders, payments, Claims and delivery belong to the simulation.
  const { simulation } = usePrototypeMode()
  const items = notificationsAt(BUYER, at).filter(n => simulation || !notificationText(n).order)
  return (
    <>
      <Header title="Notifications" onBack={onBack} />
      <div className="flex-1 overflow-y-auto">
        {items.length === 0 && <p className="p-8 text-center text-sm text-text-muted">No notifications yet.</p>}
        {items.map((n, index) => {
          const { title, detail, order } = notificationText(n)
          const time = notificationTime(n)
          return <NotificationItem key={index} title={title} detail={detail} time={time ? formatAge(time, at.at) : '—'} onClick={() => order && onOrder(order)} />
        })}
      </div>
    </>
  )
}

function NotificationItem({ unread, title, detail, time, onClick }: { unread?: boolean; title: string; detail: string; time: string; onClick: () => void }) {
  return <button onClick={onClick} className={`flex w-full gap-3 border-b border-border p-4 text-left ${unread ? 'bg-brand-muted/40' : 'bg-surface'}`}><span className={`mt-1.5 h-2 w-2 flex-shrink-0 rounded-full ${unread ? 'bg-brand' : 'bg-transparent'}`} /><span className="flex-1"><span className="block text-sm font-semibold">{title}</span><span className="mt-1 block text-xs leading-relaxed text-text-muted">{detail}</span></span><span className="text-[10px] text-text-muted">{time}</span></button>
}

/** Report a Scene or a Product (specification §7; PR-005), with the moderation case DEMO_DATA records for it, if any. */
function ReportSheet({ title, subject, caseId, onClose }: { title: string; subject: string; caseId?: ModerationId; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const [submitted, setSubmitted] = useState(false)
  return (
    <div onClick={onClose} className="absolute inset-0 z-50 flex flex-col justify-end bg-black/45">
      <div onClick={event => event.stopPropagation()} className="rounded-t-3xl bg-surface px-5 pb-7 pt-3 shadow-xl">
        <div className="mx-auto mb-5 h-1 w-9 rounded-full bg-border-strong" />
        {!submitted ? <>
          <div className="flex items-center justify-between"><div className="font-display text-xl font-semibold">{title}</div><IconButton label="Close" onClick={onClose}>×</IconButton></div>
          <p className="mt-1 text-xs text-text-muted">{subject} · Select the reason that best describes the issue.</p>
          <div className="mt-4 flex flex-col gap-2">{REPORT_CATEGORIES.map(value => <button key={value} onClick={() => setReason(value)} className={`rounded-xl border p-3 text-left text-sm font-semibold ${reason === value ? 'border-brand bg-brand-muted' : 'border-border'}`}>{value}</button>)}</div>
          <Button disabled={!reason} onClick={() => setSubmitted(true)} style={{ width: '100%', marginTop: 16 }}>Submit Report</Button>
        </> : <div className="py-5 text-center"><span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success-bg text-success"><CheckIcon /></span><div className="mt-4 font-display text-xl font-semibold">Report submitted</div>{caseId && <p className="mt-1 text-sm text-text-muted">Moderation case {caseId} is ready for review.</p>}<Button variant="tertiary" onClick={onClose} style={{ marginTop: 16 }}>Done</Button></div>}
      </div>
    </div>
  )
}

function AddToCartConfirmation({ product, options, quantity, onClose, onCart }: { product: ProductId; options: readonly string[]; quantity: number; onClose: () => void; onCart: () => void }) {
  return (
    <div onClick={onClose} className="absolute inset-0 z-50 flex flex-col justify-end bg-black/45">
      <div onClick={e => e.stopPropagation()} className="rounded-t-3xl bg-surface px-5 pb-7 pt-3 shadow-xl">
        <div className="mx-auto mb-5 h-1 w-9 rounded-full bg-border-strong" />
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-success-bg text-success"><CheckIcon /></span>
          <span className="flex-1">
            <span className="block font-display text-xl font-semibold">Added to {SELLERS[PRODUCTS[product].seller].name} cart</span>
            <span className="mt-1 block text-sm text-text-muted">{[options.join(', '), `Quantity ${quantity}`].filter(Boolean).join(' · ')}</span>
          </span>
          <IconButton label="Close" onClick={onClose}>×</IconButton>
        </div>
        <div className="mt-5 flex gap-2">
          <Button variant="tertiary" size="lg" onClick={onClose} style={{ flex: 1 }}>Keep browsing</Button>
          <Button size="lg" onClick={onCart} style={{ flex: 1 }}>View cart</Button>
        </div>
        <p className="mt-4 text-center text-xs text-text-muted">Items from each seller stay in a separate cart.</p>
      </div>
    </div>
  )
}

/** Cart lines no Seller can be found for (an invalid saved reference): shown apart so the Buyer can remove them. */
function OrphanLines({ lines, onRemove }: { lines: readonly CartLine[]; onRemove: (line: CartLine) => void }) {
  if (!lines.length) return null
  return (
    <div className="mt-4 rounded-xl border border-danger/20 bg-danger-bg p-3" role="alert">
      <div className="text-sm font-semibold text-danger">{lines.length} saved item{lines.length === 1 ? '' : 's'} no longer available</div>
      {lines.map(line => (
        <div key={`${line.product}-${line.options.join('-')}`} className="mt-2 flex items-center justify-between gap-2 text-xs">
          <span className="text-text-secondary">{lineName(line)}</span>
          <button onClick={() => onRemove(line)} aria-label={`Remove ${lineName(line)}`} className="text-danger">Remove</button>
        </div>
      ))}
    </div>
  )
}

function SellerCart({ seller: sellerId, lines, isAvailable, availabilityOf, held, onBack, onAllCarts, onCheckout, onQuantity, onRemove, onAcceptPrice, problemOf, orphans, fulfilmentNone }: {
  orphans: readonly CartLine[]
  /** Why this cart has no fulfilment method now (DATA-FIX-02), or null. */
  fulfilmentNone: string | null
  onAcceptPrice: (line: CartLine) => void; problemOf: (line: CartLine) => CartProblem | null
  seller: SellerId; lines: readonly CartLine[]
  /** Whether the signed-in Buyer can buy a Product now; a guest's Cart is checked after sign-in instead (rule 3.11). */
  isAvailable: ((id: ProductId) => boolean) | null
  availabilityOf: (id: ProductId) => string
  /** This Seller's Order waiting for payment again: it holds its items until a retry pays it (rule 5.9). */
  held?: CheckoutOrder
  onBack: () => void; onAllCarts: () => void; onCheckout: () => void; onQuantity: (line: CartLine, quantity: number) => void; onRemove: (line: CartLine) => void
}) {
  // A Seller's own cart, as the Buyer built it in this session (rules 3.10, 4.1–4.3), at the prices a new Order pays now.
  const seller = SELLERS[sellerId].name
  const subtotal = productsSubtotal(lines)
  const unavailable = isAvailable ? lines.filter(line => !isAvailable(line.product)) : []
  const problems = lines.map(line => ({ line, problem: problemOf(line) })).filter((p): p is { line: CartLine; problem: CartProblem } => !!p.problem)
  const problemFor = (line: CartLine) => problems.find(p => sameLine(p.line, line))?.problem
  const isHeld = (line: CartLine) => !!held && held.lines.some(item => sameLine(item, line))
  return (
    <>
      <Header title={`${seller} cart`} onBack={onBack} trailing={<button onClick={onAllCarts} className="text-xs font-semibold text-brand-text">All carts</button>} />
      {lines.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-raised text-text-muted"><IconShop size={24} /></span>
          <div className="mt-4 font-display text-xl font-semibold">{seller} cart is empty</div>
          <p className="mt-2 text-sm leading-relaxed text-text-muted">The Product was removed. Your other Seller carts are unchanged.</p>
          <Button variant="secondary" onClick={onBack} style={{ marginTop: 20 }}>Return to Product</Button>
          <div className="mt-4 w-full text-left"><OrphanLines lines={orphans} onRemove={onRemove} /></div>
        </div>
      ) : <div className="flex-1 overflow-y-auto p-4">
        <SellerIdentity initials={initials(seller)} name={seller} meta={`${lines.length} item${lines.length === 1 ? '' : 's'} · Seller-specific cart`} />
        {lines.map(line => {
          const product = { name: lineName(line) }
          const kind = problemFor(line)?.kind
          const gone = unavailable.includes(line) || kind === 'gone' || kind === 'out'
          // Items a Seller Order holds can't change while it waits for payment: its retry pays exactly what it holds.
          const locked = isHeld(line)
          return (
            <div key={`${line.product}-${line.options.join('-')}`} className="mt-4 flex gap-3 border-b border-border pb-5">
              <Placeholder label={product.name} photo={line.product in PRODUCTS ? livePhoto(line.product) : undefined} className="h-28 w-24 rounded-xl" />
              <div className="flex flex-1 flex-col">
                <div className="text-sm font-semibold leading-snug">{product.name}</div>
                <div className="mt-1 text-xs text-text-muted">{lineOptions(line)}</div>
                <div className={`mt-2 text-sm font-bold ${gone ? 'text-danger' : 'text-brand-text'}`}>{gone ? availabilityOf(line.product) : liveVariantRow(line.product, line.options) ? formatEtb(unitPriceFor(line)) : <InlinePrice productId={line.product} />}</div>
                {(() => {
                  const p = problemFor(line)
                  if (!p) return null
                  return (
                    <div role="alert" className="mt-2 rounded-lg bg-warning-bg p-2 text-xs leading-relaxed text-text-secondary">
                      {p.kind === 'price' && <><span className="font-semibold">Price changed</span> from {formatEtb(p.was as never)} to {formatEtb(p.now as never)}. <button onClick={() => onAcceptPrice(line)} className="font-semibold text-brand-text underline">Accept the new price</button></>}
                      {p.kind === 'short' && <><span className="font-semibold">Not enough stock</span> for {line.quantity}: only {p.max} available for this option. <button onClick={() => onQuantity(line, p.max!)} className="font-semibold text-brand-text underline">Reduce to {p.max}</button></>}
                      {p.kind === 'out' && <><span className="font-semibold">Out of stock.</span> Remove it to continue.</>}
                      {p.kind === 'gone' && <><span className="font-semibold">No longer available.</span> The Seller has withdrawn it. Remove it to continue.</>}
                      {p.kind === 'unlisted' && <><span className="font-semibold">This option is no longer offered.</span> Remove it and choose another.</>}
                    </div>
                  )
                })()}
                <div className="mt-auto flex items-center justify-between">
                  <div className="inline-flex items-center rounded-lg border border-border">
                    <button onClick={() => onQuantity(line, Math.max(1, line.quantity - 1))} disabled={locked} aria-label={`Decrease ${product.name} quantity`} className={`h-8 w-8${locked ? ' opacity-40' : ''}`}>−</button>
                    <span className="w-7 text-center text-xs font-semibold">{line.quantity}</span>
                    <button onClick={() => onQuantity(line, line.quantity + 1)} disabled={locked} aria-label={`Increase ${product.name} quantity`} className={`h-8 w-8${locked ? ' opacity-40' : ''}`}>+</button>
                  </div>
                  <button onClick={() => onRemove(line)} disabled={locked} aria-label={`Remove ${product.name}`} className={`text-xs text-danger${locked ? ' opacity-40' : ''}`}>Remove</button>
                </div>
              </div>
            </div>
          )
        })}
        <OrphanLines lines={orphans} onRemove={onRemove} />
        <div className="mt-5 rounded-xl bg-surface-raised p-4">
          <PriceRow label="Products" value={formatEtb(subtotal)} />
          <div className="mt-3 border-t border-border pt-3"><PriceRow label="Cart subtotal" value={formatEtb(subtotal)} strong /></div>
        </div>
        <CartNote seller={seller} />
      </div>}
      {lines.length > 0 && <div className="border-t border-border bg-surface p-4 pb-6">
        {held
          ? <>
              <p className="mb-3 text-xs leading-relaxed text-text-secondary">Seller Order {held.ref} holds {held.lines.length === 1 ? 'this item' : 'these items'} until its payment succeeds. A retry stays on the same Seller Order.</p>
              <Button size="lg" onClick={onCheckout} style={{ width: '100%' }}>Retry payment</Button>
            </>
          : <>
              {unavailable.length > 0 && <p role="alert" className="mb-3 text-xs leading-relaxed text-danger">Remove the unavailable item{unavailable.length === 1 ? '' : 's'} to check out this cart.</p>}
              {problems.length > 0 && <p role="status" className="mb-3 text-xs leading-relaxed text-text-secondary">Something in this cart changed. Review it above before you continue. Nothing has been ordered, held or charged.</p>}
              {fulfilmentNone && problems.length === 0 && <p role="alert" className="mb-3 text-xs leading-relaxed text-danger">{fulfilmentNone}</p>}
              <Button size="lg" onClick={onCheckout} disabled={unavailable.length > 0 || problems.length > 0 || !!fulfilmentNone} style={{ width: '100%' }}>Checkout this Seller cart</Button>
            </>}
      </div>}
    </>
  )
}

function MultiCart({ carts, first, isAvailable, openOrderFor, progress, onBack, onCheckout, orphans, onRemove }: {
  orphans: readonly CartLine[]; onRemove: (line: CartLine) => void
  carts: readonly { seller: SellerId; lines: readonly CartLine[] }[]; first: SellerId; isAvailable: ((id: ProductId) => boolean) | null
  /** A Seller's Order waiting for payment again, if any: that Seller cart is paid by a retry (rule 5.9). */
  openOrderFor: (seller: SellerId) => CheckoutOrder | undefined
  progress: readonly ProgressEntry[]; onBack: () => void; onCheckout: (seller: SellerId) => void
}) {
  // The current Seller cart goes first; every other Seller cart is reviewed separately.
  const ordered = [...carts.filter(item => item.seller === first), ...carts.filter(item => item.seller !== first)]
  const [notice, setNotice] = useState<SellerId | null>(null)
  const status = (seller: SellerId) => { const open = openOrderFor(seller); return open && `${open.ref} · ${orderStatus(open)}` }
  return (
    <>
      <Header title="Your carts" onBack={onBack} />
      <div className="flex-1 overflow-y-auto p-4">
        <div className="font-display text-2xl font-semibold">{ordered.length} Seller cart{ordered.length === 1 ? '' : 's'}</div>
        <p className="mt-1 text-sm text-text-muted">Each seller is checked out and confirmed separately.</p>
        {/* Partial completion (WO-006 requirement 20): each Seller Order's own state once a coordinated checkout is under way. */}
        {progress.length > 1 && progress.some(entry => entry.order) && <CheckoutProgress entries={progress} className="mt-4" />}
        {ordered.map((item, index) => (index === 0
          ? <CartSummary key={item.seller} seller={item.seller} lines={item.lines} status={status(item.seller)} blocked={!openOrderFor(item.seller) && !!isAvailable && item.lines.some(line => !isAvailable(line.product))} onCheckout={() => onCheckout(item.seller)} actionLabel={openOrderFor(item.seller) ? 'Retry payment' : undefined} />
          : <CartSummary key={item.seller} seller={item.seller} lines={item.lines} status={status(item.seller)} onCheckout={() => setNotice(item.seller)} actionLabel="Review separately" />))}
        {notice && ordered[0] && <div className="mt-3 rounded-xl bg-brand-muted p-3 text-xs leading-relaxed text-brand-dark">{SELLERS[notice].name} remains a separate Seller cart. Finish or leave the {SELLERS[ordered[0].seller].name} checkout before starting this one.</div>}
        <OrphanLines lines={orphans} onRemove={onRemove} />
        <MultiCartNote />
      </div>
    </>
  )
}

function CartSummary({ seller: sellerId, lines, status, blocked, onCheckout, actionLabel }: {
  seller: SellerId; lines: readonly CartLine[]
  /** The state of this Seller cart's Order waiting for payment again, if any. */
  status?: string
  blocked?: boolean; onCheckout: () => void; actionLabel?: string
}) {
  const seller = SELLERS[sellerId].name
  const item = lines.map(lineName).join(' · ')
  const quantity = lines.reduce((sum, line) => sum + line.quantity, 0)
  return (
    <div className="mt-4 rounded-2xl border border-border bg-surface p-4 shadow-sm">
      <SellerIdentity initials={initials(seller)} name={seller} meta={`${lines.length} item${lines.length === 1 ? '' : 's'}`} />
      <div className="my-4 flex items-center gap-3">
        <Placeholder label={item} className="h-16 w-16 rounded-lg" />
        <div className="flex-1"><div className="text-sm font-semibold">{item}</div><div className="mt-1 text-xs text-text-muted">Quantity {quantity}</div></div>
        <div className="text-sm font-bold">{formatEtb(productsSubtotal(lines))}</div>
      </div>
      {status && <p className="mb-3 text-xs font-semibold text-danger">Seller Order {status}</p>}
      {blocked && <p role="alert" className="mb-3 text-xs leading-relaxed text-danger">Remove the unavailable items in this cart before checkout.</p>}
      <Button size="sm" variant="secondary" onClick={onCheckout} disabled={blocked} style={{ width: '100%' }}>{actionLabel ?? `Checkout ${seller}`}</Button>
    </div>
  )
}

function CheckoutCoordinator({ seller: sellerId, lines, others, onBack, onContinue }: { seller: SellerId; lines: readonly CartLine[]; others: readonly SellerId[]; onBack: () => void; onContinue: () => void }) {
  // One checkout for one Seller cart; the Buyer's other Seller carts stay as they are (rules 4.1–4.3).
  const { simulation } = usePrototypeMode()
  const seller = SELLERS[sellerId].name
  return (
    <>
      <Header title="Checkout" onBack={onBack} />
      <div className="flex-1 overflow-y-auto p-5">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-muted font-display text-lg font-bold text-brand-dark">{initials(seller)}</div>
        <div className="mt-4 font-display text-2xl font-semibold">Checkout {seller}</div>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">You are starting one checkout for one Seller cart.{others.map(other => ` Your ${SELLERS[other].name} cart stays saved and unchanged.`)}</p>
        <div className="mt-6 rounded-2xl border border-brand/20 bg-brand-muted p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-brand-dark">{simulation ? 'Seller Order' : 'Seller cart'}</div>
          <div className="mt-2 flex items-center justify-between"><span className="font-semibold">{seller}</span><span className="font-bold">{formatEtb(productsSubtotal(lines))}</span></div>
          <div className="mt-1 text-xs text-text-secondary">{lines.length} product{lines.length === 1 ? '' : 's'} · Fulfilment selected next</div>
        </div>
        {others.map(other => (
          <div key={other} className="mt-4 rounded-2xl border border-border p-4 opacity-70">
            <div className="flex items-center justify-between"><span className="font-semibold">{SELLERS[other].name}</span><span className="text-xs text-text-muted">Stays in cart</span></div>
            <div className="mt-1 text-xs text-text-muted">Not part of this checkout</div>
          </div>
        ))}
        <div className="mt-6 flex gap-3 text-xs text-text-muted">
          <StepDot active label="Seller" /><StepLine /><StepDot label="Fulfilment" /><StepLine /><StepDot label={simulation ? 'Payment' : 'Review'} />
        </div>
      </div>
      <div className="border-t border-border bg-surface p-4 pb-6"><Button size="lg" onClick={onContinue} style={{ width: '100%' }}>Continue with {seller}</Button></div>
    </>
  )
}

function SellerCheckout({ at, seller: sellerId, lines, fulfilment, mode, onMode, note, onBack, onPay }: {
  at: Moment; seller: SellerId; lines: readonly CartLine[]
  /** DATA-FIX-02: the methods this Seller cart may choose now (Seller configuration ∩ every Product's methods), with what was ruled out and why. */
  fulfilment: CartFulfilment
  /** This Seller cart's own fulfilment choice, one the Seller offers at `at` (rule 4.3). */
  mode: FulfilmentMode; onMode: (mode: FulfilmentMode) => void
  /** Why payment doesn't continue from this cart, so no Seller Order is created; without one, payment continues. */
  note?: string
  onBack: () => void; onPay: () => void
}) {
  const BUYER = useBuyer()
  // The options the Seller offers at the story moment, with its own charges. DEMO_DATA quotes no delivery time.
  const seller = SELLERS[sellerId]
  const buyer = BUYERS[BUYER]
  const { simulation } = usePrototypeMode()
  const options = fulfilment.methods
  const method = options.find(option => option.mode === mode)
  const courier = simulation ? options.find(option => option.mode === 'Courier Delivery') : undefined
  // The Products at current prices, the Seller's charge for the mode, and the 0.5% surcharge on the Products alone (WO-006). The checkout REVIEW
  // (MVP) adds no surcharge and shows a delivery charge only where the Seller set one; the historical simulation keeps its paid-commerce totals.
  const totals = simulation
    ? checkoutTotalsAt(sellerId, lines, mode, at)
    : (() => { const products = productsSubtotal(lines); const delivery = (method?.charge ?? 0) as Santim; return { products, delivery, surcharge: 0 as Santim, total: (products + delivery) as Santim } })()
  const feeUnset = !simulation && method?.charge === null
  const feeText = (charge: number | null) => (charge === null ? 'Fee not set' : charge ? formatEtb(charge as Santim) : 'No delivery fee')
  const detail: Record<FulfilmentMode, string> = {
    'Buyer Collection': `Collect from ${seller.name} in ${seller.area}`,
    'Seller Delivery': 'Arranged and delivered by the seller',
    'Courier Delivery': 'Seller-approved courier',
  }
  return (
    <>
      <Header title={simulation ? `${seller.name} checkout` : `${seller.name} checkout review`} onBack={onBack} />
      <div className="flex-1 overflow-y-auto p-4">
        <div className="rounded-xl bg-surface-raised p-3"><SellerIdentity initials={initials(seller.name)} name={seller.name} meta={`${simulation ? 'Seller Order · ' : ''}${lines.length} product${lines.length === 1 ? '' : 's'}`} /></div>
        <SectionLabel>Fulfilment</SectionLabel>
        {options.map(option => <FulfilmentOption key={option.mode} active={mode === option.mode} onClick={() => onMode(option.mode)} title={option.mode} detail={detail[option.mode]} price={feeText(option.charge)} />)}
        {fulfilment.none && <div role="alert" className="mb-2 rounded-xl bg-danger-bg p-3 text-xs leading-relaxed text-danger">{fulfilment.none}</div>}
        {!fulfilment.none && fulfilment.excluded.length > 0 && <div role="note" className="mb-2 rounded-xl bg-surface-raised p-3 text-xs leading-relaxed text-text-secondary">Not available for this cart: {fulfilment.excluded.map(e => `${e.mode} (${e.reason})`).join(' ')}</div>}
        {mode === 'Courier Delivery' && courier && courier.charge !== null && (
          <div className="mt-2 rounded-xl bg-info-bg p-3 text-xs leading-relaxed text-info">
            The {formatEtb(courier.charge)} Courier Delivery fee is shown now and is separate from the Adulis surcharge.
          </div>
        )}
        {/* Buyer Collection isn't a delivery, so it shows no delivery address (WO-006 pre-commit correction 2). */}
        {!fulfilment.none && mode !== 'Buyer Collection' && (
          <>
            <SectionLabel>Delivery details</SectionLabel>
            <div className="rounded-xl border border-border p-3 text-sm">
              <div className="font-semibold">{buyer.name}</div>
              <div className="mt-1 text-text-secondary">{buyer.deliveryArea ?? '—'}, {buyer.city ?? MARKET.city} · {buyer.phoneMasked ?? '—'}</div>
              <div className="mt-2 text-xs font-semibold text-text-muted">Saved delivery details</div>
            </div>
          </>
        )}
        <SectionLabel>{simulation ? 'Payment breakdown' : 'Estimated costs'}</SectionLabel>
        <div className="rounded-xl bg-surface-raised p-4">
          <PriceRow label="Products" value={formatEtb(totals.products)} />
          {!fulfilment.none && <PriceRow label={mode} value={feeUnset ? 'Fee not set' : formatEtb(totals.delivery)} />}
          {simulation && <PriceRow label={SURCHARGE_LABEL} value={formatEtb(totals.surcharge)} />}
          <div className="mt-3 border-t border-border pt-3"><PriceRow label={simulation ? 'Total' : feeUnset ? 'Estimated total (excluding delivery)' : 'Estimated total'} value={formatEtb(simulation ? totals.total : totals.products + totals.delivery)} strong /></div>
        </div>
        {simulation
          ? <p className="mt-3 text-xs leading-relaxed text-text-muted">Payment status is established by the payment provider and Adulis backend. The seller does not confirm payment.</p>
          : <p role="note" className="mt-3 rounded-xl bg-info-bg p-3 text-xs font-semibold leading-relaxed text-info">{CHECKOUT_PREVIEW_NOTICE}</p>}
      </div>
      <div className="border-t border-border bg-surface p-4 pb-6">
        {!simulation
          ? <Button size="lg" disabled style={{ width: '100%' }}>Order submission unavailable</Button>
          : note
          ? <div className="rounded-xl bg-surface-raised p-3 text-xs leading-relaxed text-text-secondary"><span className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-text-muted">Prototype</span>{note}</div>
          : <Button size="lg" onClick={onPay} style={{ width: '100%' }}>Continue to payment · {formatEtb(totals.total)}</Button>}
      </div>
    </>
  )
}

function FulfilmentOption({ active, onClick, title, detail, price }: {
  active: boolean; onClick: () => void; title: string; detail: string; price: string
}) {
  return (
    <button onClick={onClick} aria-pressed={active} className={`mb-2 flex w-full items-center gap-3 rounded-xl border p-3 text-left ${active ? 'border-brand bg-brand-muted' : 'border-border bg-surface'}`}>
      <span className={`flex h-5 w-5 items-center justify-center rounded-full border ${active ? 'border-brand' : 'border-border-strong'}`}>{active && <span className="h-2.5 w-2.5 rounded-full bg-brand" />}</span>
      <span className="flex-1"><span className="block text-sm font-semibold">{title}</span><span className="text-xs text-text-muted">{detail}</span></span>
      <span className="text-xs font-semibold">{price}</span>
    </button>
  )
}

function PaymentTransition({ seller, amount, retrying, onBack, onContinue }: {
  seller: SellerId; amount: number
  /** The Seller Order whose payment failed: opening secure payment adds its next attempt (rule 5.9). */
  retrying?: CheckoutOrder
  onBack: () => void; onContinue: () => void
}) {
  return (
    <>
      <Header title="Secure payment" onBack={onBack} />
      <div className="flex flex-1 flex-col items-center justify-center px-7 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-info-bg text-info"><LockIcon /></span>
        <div className="mt-5 font-display text-2xl font-semibold">Continue with payment provider</div>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">You’ll complete payment on the provider’s secure page, then return to Adulis for confirmation.</p>
        <div className="mt-6 w-full rounded-xl bg-surface-raised p-4 text-left">
          <PriceRow label="Paying" value={SELLERS[seller].name} />
          {retrying && <PriceRow label="Seller Order" value={retrying.ref} />}
          <PriceRow label="Seller Order total" value={formatEtb(amount)} strong />
        </div>
        {retrying && <div className="mt-3 text-xs text-text-secondary">This retry is payment attempt {retrying.attempts.length + 1} for the same Seller Order.</div>}
        <div className="mt-4 text-xs text-text-muted">Adulis does not ask for payment screenshots. Payment truth comes from the provider and backend.</div>
      </div>
      <div className="p-4 pb-6"><Button size="lg" onClick={onContinue} style={{ width: '100%' }}>Open secure payment</Button></div>
    </>
  )
}

function PaymentProcessing({ order, source, outcome, onOutcome, onChecking }: {
  order: CheckoutOrder
  /** Where the attempt's deterministic outcome comes from: the demo data, or the test run. */
  source: string
  outcome: 'Paid' | 'Failed'; onOutcome: () => void; onChecking: () => void
}) {
  const attempt = order.attempts[order.attempts.length - 1]
  return (
    <PaymentStateShell
      tone="info"
      title="Processing payment"
      description="The payment provider is processing your payment. Keep this screen open and do not pay again."
    >
      <div className="w-full rounded-xl bg-surface-raised p-4 text-left"><PriceRow label="Seller" value={SELLERS[order.seller].name} /><PriceRow label="Seller Order" value={order.ref} /><PriceRow label="Payment attempt" value={attempt.ref} /><PriceRow label="Amount" value={formatEtb(order.totals.total)} strong /></div>
      <div className="mt-8 w-full border-t border-border pt-4">
        <div className="mb-2 text-xs font-semibold text-text-muted">Prototype payment outcome</div>
        <p className="mb-2 text-xs leading-relaxed text-text-muted">{source}: {attempt.ref} {outcome === 'Paid' ? 'succeeds' : 'fails'}.</p>
        <div className="grid grid-cols-2 gap-2">
          <Button size="sm" onClick={onOutcome}>{outcome}</Button>
          <Button size="sm" variant="tertiary" onClick={onChecking}>Checking</Button>
        </div>
      </div>
    </PaymentStateShell>
  )
}

function PaymentSuccess({ order, progress, next, onNext, onDone }: {
  order: CheckoutOrder
  /** The coordinated checkout's Seller Orders, when it covers more than one (WO-006 requirement 19). */
  progress: readonly ProgressEntry[]
  /** The next Seller cart to check out, if any. */
  next?: string
  onNext: () => void; onDone: () => void
}) {
  const paid = order.attempts[order.attempts.length - 1]
  return (
    <PaymentStateShell tone="success" title="Payment confirmed" description="The provider confirmed your payment. Your Seller Order is now Paid.">
      <div className="w-full rounded-2xl border border-success/20 bg-success-bg p-4 text-left">
        <div className="text-xs font-semibold uppercase tracking-wider text-success">Seller Order confirmed</div>
        <div className="mt-2 font-display text-xl font-semibold">{SELLERS[order.seller].name}</div>
        <div className="mt-1 text-sm text-text-secondary">Order {order.ref} · Paid</div>
        {order.test && <div className="mt-1 text-xs text-text-muted">Prototype test Order · not a production ID</div>}
        <div className="mt-4 border-t border-success/20 pt-3"><PriceRow label="Payment attempt" value={paid.ref} /><PriceRow label="Paid total" value={formatEtb(order.totals.total)} strong /></div>
      </div>
      {progress.length > 1 && <CheckoutProgress entries={progress} className="mt-4" />}
      {next
        ? <div className="mt-6 flex w-full flex-col gap-2">
            <Button size="lg" onClick={onNext}>Continue with {next}</Button>
            <Button size="lg" variant="tertiary" onClick={onDone}>Done</Button>
          </div>
        : <Button size="lg" onClick={onDone} style={{ width: '100%', marginTop: 24 }}>Done</Button>}
    </PaymentStateShell>
  )
}

function PaymentFailed({ order, progress, onRetry, onCart }: { order: CheckoutOrder; progress: readonly ProgressEntry[]; onRetry: () => void; onCart: () => void }) {
  // The failed attempt belongs to its Seller Order, which isn't paid yet: a retry is its next attempt (rule 5.9).
  const failed = order.attempts[order.attempts.length - 1]
  const entry = progress.length > 1 ? progress.find(item => item.order?.ref === order.ref) : undefined
  return (
    <PaymentStateShell tone="danger" title="Payment failed" description={`The provider could not complete this payment. Seller Order ${order.ref} is not paid yet, and a retry stays on the same Seller Order.`}>
      <div role="alert" className="w-full rounded-xl bg-danger-bg p-4 text-left text-sm text-danger">Payment attempt {failed.ref} failed. No charge was confirmed by the payment provider.</div>
      {entry && <CheckoutProgress entries={progress} className="mt-4" />}
      <div className="mt-6 flex w-full flex-col gap-2">
        <Button size="lg" onClick={onRetry}>{entry ? `Retry Order ${entry.number}` : 'Retry payment'}</Button>
        <Button size="lg" variant="tertiary" onClick={onCart}>Return to {SELLERS[order.seller].name} cart</Button>
      </div>
    </PaymentStateShell>
  )
}

/**
 * A coordinated checkout's progress (WO-006 requirements 19–20): each Seller Order with its own state, in words as well
 * as colour. The count is coordination only, never one cross-Seller Order's state.
 */
function CheckoutProgress({ entries, className = '' }: { entries: readonly ProgressEntry[]; className?: string }) {
  const paid = entries.filter(entry => orderStatus(entry.order) === 'PAID').length
  const tone: Record<OrderStatus, string> = { PAID: 'text-success', 'PAYMENT FAILED': 'text-danger', 'NOT YET PAID': 'text-text-muted' }
  const mark: Record<OrderStatus, string> = { PAID: '✓', 'PAYMENT FAILED': '×', 'NOT YET PAID': '○' }
  return (
    <div className={`w-full rounded-xl border border-border bg-surface p-3 text-left ${className}`}>
      <div role="status" className="text-sm font-semibold text-text-primary">{paid === entries.length ? 'Your orders are confirmed' : `${paid} of ${entries.length} orders paid`}</div>
      <ul className="mt-2 flex flex-col gap-2">
        {entries.map(entry => {
          const status = orderStatus(entry.order)
          return (
            <li key={entry.number} className="flex items-start justify-between gap-3 text-xs">
              <span className="min-w-0">
                <span className="block font-semibold text-text-primary">Order {entry.number} · {SELLERS[entry.seller].name}</span>
                {entry.order && <span className="block font-mono text-[10px] text-text-muted">{entry.order.ref}</span>}
              </span>
              <span className={`whitespace-nowrap text-right font-bold ${tone[status]}`}>
                <span aria-hidden="true">{mark[status]} </span>{status}
                {status === 'PAID' && entry.order && <span className="block font-normal text-text-muted">{formatEtb(entry.order.totals.total)}</span>}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function PaymentChecking({ onRefresh, onDone }: { onRefresh: () => void; onDone: () => void }) {
  return (
    <PaymentStateShell tone="warning" title="Checking payment" description="The provider response is delayed. Adulis is reconciling with the provider before your Seller Order's payment is confirmed.">
      <div className="w-full rounded-xl bg-warning-bg p-4 text-left">
        <div className="text-sm font-semibold text-warning">Do not pay again</div>
        <div className="mt-1 text-xs leading-relaxed text-text-secondary">We’ll use the provider and backend result as the source of truth. A seller cannot mark this payment as paid.</div>
      </div>
      <div className="mt-6 flex w-full flex-col gap-2">
        <Button size="lg" onClick={onRefresh}>Check again</Button>
        <Button size="lg" variant="tertiary" onClick={onDone}>Preview reconciled payment</Button>
      </div>
    </PaymentStateShell>
  )
}

function PaymentStateShell({ tone, title, description, children }: {
  tone: 'info' | 'success' | 'danger' | 'warning'; title: string; description: string; children: ReactNode
}) {
  const toneClass = {
    info: 'bg-info-bg text-info',
    success: 'bg-success-bg text-success',
    danger: 'bg-danger-bg text-danger',
    warning: 'bg-warning-bg text-warning',
  }[tone]
  // Centred while it fits; once a coordinated checkout's progress makes it taller than the phone, it starts at the top
  // and scrolls, so nothing above the fold is cut off.
  return (
    <div className="flex flex-1 flex-col items-center justify-center-safe overflow-y-auto px-6 py-8 text-center">
      <span className={`flex h-16 w-16 items-center justify-center rounded-full ${toneClass}`}>{tone === 'success' ? <CheckIcon /> : tone === 'danger' ? '×' : <ProcessingIcon />}</span>
      <div className="mt-5 font-display text-2xl font-semibold">{title}</div>
      <p className="mb-7 mt-2 text-sm leading-relaxed text-text-secondary">{description}</p>
      {children}
    </div>
  )
}

function SellerIdentity({ initials, name, meta }: { initials: string; name: string; meta: string }) {
  return <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-muted font-bold text-brand-dark">{initials}</span><span className="flex-1"><span className="block text-sm font-semibold">{name}</span><span className="text-xs text-text-muted">{meta}</span></span></div>
}

function PriceRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <div className={`mb-2 flex items-center justify-between gap-4 text-sm ${strong ? 'font-bold text-text-primary' : 'text-text-secondary'}`}><span>{label}</span><span className="whitespace-nowrap">{value}</span></div>
}

function StepDot({ active, label }: { active?: boolean; label: string }) {
  return <span className={`flex flex-col items-center gap-1 ${active ? 'text-brand-text' : 'text-text-muted'}`}><span className={`h-2.5 w-2.5 rounded-full ${active ? 'bg-brand' : 'bg-border-strong'}`} /><span>{label}</span></span>
}

function StepLine() {
  return <span className="mt-1 h-px flex-1 bg-border-strong" />
}

function CheckIcon() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
}

function LockIcon() {
  return <svg width="28" height="28" viewBox="0 0 24 24" fill="none"><rect x="4" y="10" width="16" height="11" rx="2" stroke="currentColor" strokeWidth="1.8"/><path d="M8 10V7a4 4 0 018 0v3" stroke="currentColor" strokeWidth="1.8"/><circle cx="12" cy="15" r="1.2" fill="currentColor"/></svg>
}

function ProcessingIcon() {
  return <svg className="animate-spin" width="26" height="26" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" opacity=".25"/><path d="M12 3a9 9 0 019 9" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
}

function ResultHeading({ title, count }: { title: string; count: string }) {
  return <div className="mb-2 mt-4 flex items-center justify-between"><span className="font-display text-lg font-semibold">{title}</span><span className="text-xs text-text-muted">{count} result{count === '1' ? '' : 's'}</span></div>
}

export function ProductRow({ productId, onClick }: { productId: ProductId; onClick: () => void }) {
  const product = PRODUCTS[productId]
  return <button onClick={onClick} className="flex w-full gap-3 rounded-xl bg-surface-raised p-2 text-left"><Placeholder label={product.name} photo={livePhoto(productId)} className="h-20 w-20 rounded-lg" /><span className="flex-1 py-1"><span className="block text-sm font-semibold">{product.name}</span><span className="block text-xs text-text-muted">{SELLERS[product.seller].name}</span>{liveProductDetails(productId)?.category && <span className="block text-[11px] text-text-muted">{findTaxonomy(liveProductDetails(productId)!.category)?.label}</span>}<span className="mt-2 block text-sm font-bold text-brand-text"><InlinePrice productId={productId} /></span></span></button>
}

export function PostRow({ postId, onClick }: { postId: ShoppablePostId; onClick: () => void }) {
  const post = SHOPPABLE_POSTS[postId]
  return <button onClick={onClick} className="flex w-full gap-3 rounded-xl bg-surface-raised p-2 text-left"><Placeholder label={post.title} photo={liveScenePhoto(postId)} className="h-20 w-20 rounded-lg" /><span className="py-1"><span className="text-[10px] font-semibold uppercase tracking-wider text-brand-text">Scene</span><span className="mt-1 block text-sm font-semibold">{post.title}</span><span className="text-xs text-text-muted">{SELLERS[post.seller].name} · {post.tags.length} product{post.tags.length === 1 ? '' : 's'}</span></span></button>
}

export function SellerRow({ sellerId, at, onClick }: { sellerId: SellerId; at: Moment; onClick: () => void }) {
  const seller = SELLERS[sellerId]
  return <button onClick={onClick} className="flex w-full items-center gap-3 rounded-xl bg-surface-raised p-3 text-left"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-muted font-bold text-brand-dark"><Pic src={liveSellerLogo(sellerId)}>{initials(seller.name)}</Pic></span><span className="flex-1"><span className="block text-sm font-semibold">{seller.name}</span><span className="text-xs text-text-muted">{seller.category} · {trustLabel(trustAt(sellerId, at))}</span></span><span className="text-xs font-semibold text-brand-text">View</span></button>
}

// FR-026: a card is a `button`, and a button as a grid item (or inside a grid item) shrinks to its content unless it is told to fill: the card fills its cell
// (`block w-full min-w-0`) and its tile keeps a 4:5 ratio, so cells, tiles and controls beneath them always share one width.
function ProductCard({ id, name, price, onClick }: { id?: ProductId; name: string; price: ReactNode; onClick: () => void }) {
  return <button onClick={onClick} data-card="product" className="block w-full min-w-0 overflow-hidden rounded-xl bg-surface text-left"><Placeholder label={name} photo={id ? livePhoto(id) : undefined} className="aspect-[4/5] w-full rounded-xl text-2xl" /><span className="mt-2 block break-words text-xs font-semibold leading-snug">{name}</span><span className="mt-1 block text-xs font-bold text-brand-text">{price}</span></button>
}

function PostTile({ id, title, label, onClick }: { id?: ShoppablePostId; title: string; label: string; onClick: () => void }) {
  return <button onClick={onClick} data-card="scene" className="relative block w-full min-w-0 overflow-hidden rounded-xl text-left"><Placeholder label={`Scene: ${title}`} initialsOf={title} photo={id ? liveScenePhoto(id) : undefined} className="aspect-[4/5] w-full text-2xl" /><span className="absolute bottom-2 left-2 max-w-[calc(100%-1rem)] truncate whitespace-nowrap rounded-full bg-black/60 px-2 py-1 text-[10px] font-semibold text-white"><TagIcon /> <span className="ml-1">{label}</span></span></button>
}

function InfoBlock({ title, children }: { title: string; children: ReactNode }) {
  return <div className="border-b border-border py-5"><div className="mb-2 font-display text-lg font-semibold">{title}</div><div className="text-sm leading-relaxed text-text-secondary">{children}</div></div>
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <div className="mb-3 mt-6 text-xs font-semibold uppercase tracking-wider text-text-muted">{children}</div>
}

function Choice({ children, active, pressed, onClick }: { children: ReactNode; active?: boolean; pressed?: boolean; onClick?: () => void }) {
  return <button onClick={onClick} aria-pressed={pressed} className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold ${active ? 'border-brand bg-brand-muted text-brand-dark' : 'border-border bg-surface text-text-secondary'}`}>{children}</button>
}

export function IconButton({ children, label, onClick, dark, badge }: { children: ReactNode; label: string; onClick?: () => void; dark?: boolean; badge?: number }) {
  return <button aria-label={label} onClick={onClick} data-unread={badge ? badge : undefined} className={`relative flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-lg ${dark ? 'bg-black/35 text-white' : 'bg-surface-raised text-text-secondary'}`}>{children}{!!badge && <span aria-hidden="true" data-notification-badge className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold leading-none text-on-brand">{badge > 9 ? '9+' : badge}</span>}</button>
}

function Stat({ value, label }: { value: string; label: string }) {
  return <div><div className="font-semibold">{value}</div><div className="text-[10px] text-text-muted">{label}</div></div>
}

function TagIcon() {
  return <svg className="inline" width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M1.5 2.5v3.2L6.8 11 11 6.8 5.7 1.5H2.5a1 1 0 00-1 1z" stroke="currentColor" strokeWidth="1.3"/><circle cx="4" cy="4" r=".8" fill="currentColor"/></svg>
}

// The Scene action icons (PR-004). Their buttons carry the names; the icons are decorative.
function HeartIcon({ filled }: { filled?: boolean }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill={filled ? 'currentColor' : 'none'}><path d="M10 16.8s-6.3-3.9-6.3-8.4A3.5 3.5 0 0 1 10 6.3a3.5 3.5 0 0 1 6.3 2.1c0 4.5-6.3 8.4-6.3 8.4z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/></svg>
}

function BookmarkIcon({ filled }: { filled?: boolean }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill={filled ? 'currentColor' : 'none'}><path d="M5.5 3.5h9v13.2L10 13.4l-4.5 3.3z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/></svg>
}

function ShareIcon() {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="15" cy="4.5" r="2.2" /><circle cx="5" cy="10" r="2.2" /><circle cx="15" cy="15.5" r="2.2" /><path d="m7 8.9 6-3.3M7 11.1l6 3.3" /></svg>
}

function ChatBubbleIcon() {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M3.5 4.5h13v9H9l-3.5 3v-3h-2z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/></svg>
}

function StarIcon() {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="m10 2.9 2.2 4.5 4.9.7-3.6 3.5.9 4.9L10 14.2l-4.4 2.3.9-4.9-3.6-3.5 4.9-.7z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/></svg>
}

function ChatIcon() {
  return <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M2 2.5h12v8H7l-3.5 3v-3H2v-8z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"/></svg>
}

function BellIcon() {
  return <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M8 2a4 4 0 00-4 4v3l-1.5 2h11L12 9V6a4 4 0 00-4-4z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"/><path d="M6.5 12.5a1.5 1.5 0 003 0" stroke="currentColor" strokeWidth="1.4"/></svg>
}

function ScanIcon() {
  return <svg width="28" height="28" viewBox="0 0 24 24" fill="none"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/><rect x="8" y="8" width="8" height="8" rx="1" stroke="currentColor" strokeWidth="1.6"/></svg>
}

function CheckIconSmall() {
  return <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M2.5 6.2l2.2 2.2 4.8-4.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
}

/** Cart footnote: current-MVP wording has no Seller Order or fees (FE-001). */
function CartNote({ seller }: { seller: string }) {
  const { simulation } = usePrototypeMode()
  return <p className="mt-3 text-xs leading-relaxed text-text-muted">{simulation ? `Fulfilment and applicable fees are selected during checkout. This checkout creates an order with ${seller} only.` : `Fulfilment is chosen in the checkout review, which covers ${seller} only. Checkout is a preview: no Order is placed.`}</p>
}

function MultiCartNote() {
  const { simulation } = usePrototypeMode()
  return <div className="mt-5 rounded-xl border border-info/20 bg-info-bg p-3 text-xs leading-relaxed text-info">{simulation ? 'Adulis coordinates your carts, but each checkout creates one distinct Seller Order. Amounts, fulfilment and payment status are never combined across sellers.' : 'Adulis keeps your carts separate by Seller. Amounts and fulfilment are never combined across Sellers. Checkout is a preview: no Order is placed and no money is collected.'}</div>
}
