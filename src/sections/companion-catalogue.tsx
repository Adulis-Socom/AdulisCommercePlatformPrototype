import { useEffect, useState } from 'react'
import { currentPrice, type Moment, type ProductId, type SellerId } from '../demo-data'
import { LIVE_PRODUCTS as PRODUCTS, LIVE_SELLERS as SELLERS } from '../demo-data/live'
import { MAX_STOCK, formatBirr, linkableProducts, parseCount, productStock, stockState, useWorkspace } from '../seller-workspace'
import { fromSeed } from './console/ProductAuthoring'
import { Thumb } from './console/kit'
import { liveOrigin, livePhoto } from '../demo-data/live'
import { originLabel } from '../countries/origin'
import { wsOrigin } from '../seller-workspace'
import { priceLabel, taxonomyOf } from './buyer-authored'
import { NotPermitted, useActing } from './companion-team'
import { PERMISSION, type Decision } from '../marketplace/permissions'
import { checkQuantity, describeStockChange } from '../inventory'
import { Button } from '../components/ui/Button'

/**
 * MC-001: the Seller Companion's lightweight catalogue (current MVP). Every Product the Seller can sell with its stock state and a stock editor, over the
 * same workspace the Seller Console, Scenes, Stories and the Buyer read. Options, photos and publishing stay in the Seller Console.
 * COMP-FIX-01 (FR-029): the Seller types the ABSOLUTE quantity and presses Update. Typing changes nothing; Update validates (whole number, 0 to MAX_STOCK,
 * no clamping) and writes the one workspace override, which every other surface reads. A Product with Variants has one editor per Variant row.
 */
function StockEditor({ label, current, disabled, onUpdate }: { label: string; current: number; disabled?: boolean; onUpdate: (next: number) => string | null }) {
  const [draft, setDraft] = useState(String(current))
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  // The stored quantity moved (this Update, or another surface): the draft restarts from it.
  useEffect(() => { setDraft(String(current)) }, [current])
  const pending = draft.trim() !== String(current)
  const submit = (event: { preventDefault: () => void }) => {
    event.preventDefault()
    setDone('')
    const check = checkQuantity(draft, MAX_STOCK)
    if (!check.ok) { setError(check.message); return }
    setError('')
    const refused = onUpdate(check.value)
    if (refused) { setError(refused); return }
    setDone(describeStockChange(label, current, check.value))
    setDraft(String(check.value))
  }
  return (
    <form onSubmit={submit} noValidate data-stock-editor className="mt-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs text-text-muted">{current} in stock</label>
        <span className="flex items-center gap-2">
          <input type="text" inputMode="numeric" autoComplete="off" aria-label={`${label} quantity in stock`} aria-invalid={!!error} data-stock-input value={draft} disabled={disabled}
            onChange={e => { setDraft(e.target.value); setError(''); setDone('') }}
            className="h-10 w-20 rounded-lg border border-border bg-surface px-2 text-center text-sm font-semibold" />
          <Button type="submit" variant="secondary" size="sm" disabled={disabled} aria-label={`Update ${label} stock`} data-stock-update>Update</Button>
        </span>
      </div>
      {pending && !error && <p data-stock-draft className="mt-1 text-right text-[11px] text-text-muted">Not saved until you press Update.</p>}
      {error && <p role="alert" data-stock-error className="mt-1 text-xs text-danger">{error}</p>}
      {done && !error && <p role="status" data-stock-updated className="mt-1 text-xs text-success">{done}</p>}
    </form>
  )
}

export function CatalogueTab({ sellerId, at, only }: { sellerId: SellerId; at: Moment; only?: string }) {
  const { state, dispatch } = useWorkspace()
  // COMP-002: what the acting team member may do. Viewing needs seller.products:read, a stock change seller.inventory:write; a refusal names the missing permission.
  const acting = useActing(sellerId)
  const [refused, setRefused] = useState<Decision | null>(null)
  const viewing = acting.can(PERMISSION.viewProducts)
  const rows = linkableProducts(state, sellerId, at, true).filter(row => !only || row.id === only)
  /** Writes the quantity of one Product (variantKey null) or of one Variant row; returns a refusal sentence, or null when it was applied. */
  const setStock = (id: string, variantKey: string | null, next: number): string | null => {
    const decision = acting.can(PERMISSION.writeStock)
    setRefused(decision.allowed ? null : decision)
    if (!decision.allowed) return 'You do not have permission to change stock. Nothing was changed.'
    const base = id in PRODUCTS ? fromSeed(id as ProductId, sellerId, state, at) : state.products[id]
    if (!base) return 'This Product is no longer in your catalogue. Nothing was changed.'
    if (variantKey === null) {
      if (base.variants.length) return 'This Product has Variants: update a Variant row. Nothing was changed.'
      dispatch({ type: 'product', item: { ...base, stock: String(next), updated: Date.now() } }, `Stock updated: ${base.name}, ${next} in stock.`)
    } else {
      if (!base.variants.some(v => v.key === variantKey)) return 'That Variant no longer exists. Nothing was changed.'
      dispatch({ type: 'product', item: { ...base, variants: base.variants.map(v => (v.key === variantKey ? { ...v, stock: String(next) } : v)), updated: Date.now() } }, `Stock updated: ${base.name}, ${next} in stock for this Variant.`)
    }
    return null
  }
  if (!viewing.allowed) return <div className="p-4"><NotPermitted decision={viewing} subject="Catalogue" /></div>
  return (
    <div className="p-4">
      <div className="mb-3 flex items-baseline justify-between"><h2 className="font-display text-xl font-semibold text-text-primary">Catalogue</h2><span className="text-xs text-text-muted">{rows.length} Products · {SELLERS[sellerId].name}</span></div>
      {refused && <div className="mb-3" data-stock-refused><NotPermitted decision={refused} subject="Stock change" /></div>}
      {rows.length === 0 && <p role="status" className="rounded-xl border border-border bg-surface p-4 text-sm text-text-secondary">No published Products yet. Create and publish a Product in the Seller Console.</p>}
      <ul aria-label="Products" className="flex flex-col gap-2">
        {rows.map(row => {
          const authored = state.products[row.id]
          const product = authored ?? (row.id in PRODUCTS ? fromSeed(row.id as ProductId, sellerId, state, at) : undefined)
          const variants = product?.variants ?? []
          const price = authored && !authored.seeded ? priceLabel(authored) : formatBirr(currentPrice(row.id as ProductId))
          const label = stockState(row.stock)
          const tone = label === 'Out of Stock' ? 'bg-danger-bg text-danger' : label === 'Low Stock' ? 'bg-warning-bg text-warning' : 'bg-success-bg text-success'
          return (
            <li key={row.id} data-product-row={row.id} data-stock={row.stock} className="rounded-xl border border-border bg-surface p-3">
              <div className="flex items-start justify-between gap-2"><Thumb src={livePhoto(row.id as ProductId)} label={row.name} className="h-11 w-11" /><div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold text-text-primary">{row.name}</div><div className="text-xs text-text-secondary">{price}{authored && taxonomyOf(authored) && ` · ${taxonomyOf(authored)!.label}`}</div><div className="text-[11px] text-text-muted" data-origin={(authored ? wsOrigin(authored) || null : liveOrigin(row.id as ProductId)) ?? 'unknown'}>{originLabel(authored ? wsOrigin(authored) || null : liveOrigin(row.id as ProductId))}</div></div><span className={`flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${tone}`}>{label}</span></div>
              {variants.length === 0
                ? <StockEditor label={row.name} current={row.stock} onUpdate={next => setStock(row.id, null, next)} />
                : <>
                    <p className="mt-2 text-xs text-text-muted">{productStock(product!)} in stock across {variants.length} Variants. Each Variant has its own quantity.</p>
                    <ul aria-label={`${row.name} Variants`} className="mt-1 flex flex-col divide-y divide-border">
                      {variants.map(v => (
                        <li key={v.key} data-variant-row={v.label} className="py-1.5">
                          <div className="text-sm font-semibold text-text-primary">Variant: {v.label}</div>
                          <StockEditor label={`${row.name}, ${v.label}`} current={parseCount(v.stock) ?? 0} onUpdate={next => setStock(row.id, v.key, next)} />
                        </li>
                      ))}
                    </ul>
                  </>}
            </li>
          )
        })}
      </ul>
      <p className="mt-4 text-center text-xs leading-relaxed text-text-muted">A stock change applies when you press Update, then reaches your Scenes, Stories and Buyers straight away. Photos, options and publishing stay in the Seller Console.</p>
    </div>
  )
}
