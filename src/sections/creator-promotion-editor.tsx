// PROM-001 / PROM-003 (Batch 29F): the Creator's Promotion editor inside Creator mode (a full-screen sheet within the phone, absolute like every phone
// sheet). It only collects input and calls the shared action layer (src/creator/authoring.ts) through the Creator store; every rule is enforced there.
// Registered targets come from the CURRENT EFFECTIVE Seller records (live.ts / derived.ts) and nothing is copied: no price, stock figure or fulfilment is
// stored with the Promotion. No video, embed, player or preview fetch: the original post is a link stored as text. A photo the Promotion already has shows its
// founder-supplied picture (kept through every edit); a NEW slot is a labelled placeholder (no upload exists); Seller photographs are never used as Creator images.
import { useState, type ReactNode } from 'react'
import { Button } from '../components/ui/Button'
import { TextInput, Textarea } from '../components/ui/Input'
import { creatorImageUrl } from '../creator/data'
import { usePhoto } from './ShellHelpers'
import { useCreators } from '../creator/store'
import { currentRevision, draftOf, draftRevision, needsSellerDecision, LIMITS, type DraftInput } from '../creator/authoring'
import { addCalendarMonth } from '../creator/rules'
import { DISCLOSURES, type CreatorProfile, type Disclosure, type Provider, type RegisteredTarget } from '../creator/types'
import { isoAt, reached } from '../simulation/clock'
import { CATALOGUE } from '../marketplace/import'
import { LIVE_POSTS, LIVE_PRODUCTS, LIVE_SELLERS } from '../demo-data/live'
import { liveSellerPostsAt, liveSellerProductsAt } from '../demo-data/derived'
import type { SellerId } from '../demo-data/records/sellers'
import { Result } from './creator-application'

export const DISCLOSURE_LABEL: Record<Disclosure, string> = { SELF_PROMOTION: 'Self-promotion (my own business)', PAID: 'Paid partnership', GIFTED: 'Gifted', AFFILIATE: 'Affiliate', INDEPENDENT: 'Independent recommendation (not paid)' }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** Market-local (EAT) presentation exactly as stored; the device clock and time zone are never read. */
export const dayTime = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}, ${iso.slice(11, 16)} EAT`
const toLocal = (iso: string | null) => (iso ? iso.slice(0, 16) : '')
const fromLocal = (v: string) => (v ? `${v}:00+03:00` : '')

interface Form {
  title: string; description: string; alts: string[]; assets: (string | undefined)[]; provider: Provider; url: string
  kind: 'REGISTERED_SELLER' | 'EXTERNAL_BUSINESS'; seller: string; targets: string[]
  name: string; phone1: string; phone2: string; website: string; address: string; socials: string
  disclosure: Disclosure | ''; start: string; permanent: boolean; expiry: string
}
function formOf(d: DraftInput): Form {
  const b = d.business, e = b.kind === 'EXTERNAL_BUSINESS' ? b : null
  return {
    title: d.title, description: d.description, alts: d.images.map(i => i.alt), assets: d.images.map(i => i.asset_id), provider: d.source.provider, url: d.source.url,
    kind: b.kind, seller: b.kind === 'REGISTERED_SELLER' ? b.seller_id : '', targets: b.kind === 'REGISTERED_SELLER' ? b.targets.map(t => `${t.type}:${t.id}`) : [],
    name: e?.business_name ?? '', phone1: e?.phones[0] ?? '', phone2: e?.phones[1] ?? '', website: e?.website ?? '', address: e?.address ?? '', socials: (e?.social_links ?? []).join('\n'),
    disclosure: d.disclosure, start: toLocal(d.start_at), permanent: d.expires_at === null, expiry: toLocal(d.expires_at),
  }
}
function draftFrom(f: Form): DraftInput {
  const lines = (v: string) => v.split('\n').map(x => x.trim()).filter(Boolean)
  return {
    title: f.title, description: f.description, images: f.alts.map((alt, i) => ({ alt, asset_id: f.assets[i] })), source: { provider: f.provider, url: f.url.trim() },
    business: f.kind === 'REGISTERED_SELLER'
      ? { kind: 'REGISTERED_SELLER', seller_id: f.seller, targets: f.targets.map(k => ({ type: k.split(':')[0] as RegisteredTarget['type'], id: k.slice(k.indexOf(':') + 1) })) }
      : { kind: 'EXTERNAL_BUSINESS', business_name: f.name, phones: [f.phone1, f.phone2].map(p => p.trim()).filter(Boolean), website: f.website.trim() || null, address: f.address.trim() || null, social_links: lines(f.socials) },
    disclosure: f.disclosure as Disclosure, start_at: fromLocal(f.start), expires_at: f.permanent ? null : fromLocal(f.expiry),
  }
}

/** One image slot: the Promotion's own founder-supplied photo (thumbnail) when it has one and the file loads, else the labelled placeholder. */
function SlotPicture({ assetId, alt, index }: { assetId: string | undefined; alt: string; index: number }) {
  const [shown, failed] = usePhoto(assetId ? creatorImageUrl(assetId, 'thumb') ?? undefined : undefined)
  return shown
    ? <img src={shown} alt={alt || `Photo ${index}`} decoding="async" onError={failed} data-photo className="h-16 w-16 flex-shrink-0 rounded-lg object-cover" />
    : <span role="img" aria-label={`Photo ${index}: placeholder, not available`} className="flex h-16 w-16 flex-shrink-0 flex-col items-center justify-center rounded-lg border border-dashed border-border text-center text-[10px] leading-tight text-text-muted">Photo {index}<br />placeholder</span>
}

function Section({ title, children, hook }: { title: string; children: ReactNode; hook: string }) {
  return <fieldset className="mt-5 min-w-0 first:mt-0" data-editor-section={hook}><legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-text-muted">{title}</legend>{children}</fieldset>
}
const note = 'mt-1.5 text-[11px] leading-snug text-text-muted'
const field = 'mt-1 block h-11 w-full min-w-0 rounded-lg border border-border bg-surface px-3 text-sm text-text-primary'
const small = 'min-h-9 rounded-lg border border-border px-2.5 text-xs font-semibold'

export function PromotionEditor({ account, creator, promotionId, onClose }: { account: string; creator: CreatorProfile; promotionId: string; onClose: (message?: string) => void }) {
  const store = useCreators()!
  const { state, world } = store
  const [id, setId] = useState(promotionId)
  const promo = state.promotions.find(p => p.promotion_id === id)
  const cur = promo && currentRevision(state, promo)
  const [form, setForm] = useState<Form>(() => {
    const rev = promo && (draftRevision(state, promo) ?? cur)
    if (promo && rev) return formOf(draftOf(rev, promo))
    const start = isoAt(state.now).slice(0, 16)
    return { title: '', description: '', alts: [''], assets: [undefined], provider: 'TIKTOK', url: '', kind: 'REGISTERED_SELLER', seller: '', targets: [], name: '', phone1: '', phone2: '', website: '', address: '', socials: '', disclosure: '', start, permanent: false, expiry: addCalendarMonth(`${start}:00+03:00`).slice(0, 16) }
  })
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const set = (patch: Partial<Form>) => setForm(f => ({ ...f, ...patch }))
  const draft = draftFrom(form)
  const owns = form.kind === 'REGISTERED_SELLER' && !!form.seller && world.ownerAccounts(form.seller).includes(account)
  const pending = promo && state.consents.some(c => c.promotion_id === promo.promotion_id && c.status === 'REQUESTED')
  const kindLocked = cur?.target_kind

  // Registered Sellers of the Creator's Market that Buyers can see, and their CURRENTLY eligible Products and Scenes (plus any already tagged, to remove).
  const sellers = CATALOGUE.sellers.filter(s => s.market === creator.market && s.lifecycle === 'ACTIVE')
  const products = form.seller ? liveSellerProductsAt(form.seller as SellerId).filter(p => world.product(p)?.available || form.targets.includes(`PRODUCT:${p}`)) : []
  const scenes = form.seller ? liveSellerPostsAt(form.seller as SellerId).filter(p => world.scene(p)?.public || form.targets.includes(`SCENE:${p}`)) : []
  const toggle = (key: string) => set({ targets: form.targets.includes(key) ? form.targets.filter(k => k !== key) : [...form.targets, key] })

  const needsSeller = form.kind === 'REGISTERED_SELLER' && needsSellerDecision(state, promo, draft)
  const future = !!draft.start_at && !reached(draft.start_at, state.now + 1)
  const primary = needsSeller ? 'Send to Seller for approval' : future ? 'Schedule' : 'Publish'
  const save = () => store.act(promo ? { type: 'EDIT_DRAFT', account, promotion_id: promo.promotion_id, draft } : { type: 'CREATE_DRAFT', account, draft })
  const onSave = () => {
    const r = save()
    setMsg({ ok: r.ok, text: r.message })
    if (r.ok && !promo) setId(r.state.promotions.at(-1)!.promotion_id)
  }
  const onPublish = () => {
    const r = save()
    if (!r.ok) return setMsg({ ok: false, text: r.message })
    const pid = promo?.promotion_id ?? r.state.promotions.at(-1)!.promotion_id
    if (!promo) setId(pid)
    const p = store.act({ type: 'PUBLISH', account, promotion_id: pid })
    if (p.ok) return onClose(p.message)
    setMsg({ ok: false, text: `Your draft is saved, but it was not published. ${p.message}` })
  }
  const lastEdit = cur?.external?.last_contact_edit_at ?? null

  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-surface" role="dialog" aria-modal="true" aria-label={promo ? 'Edit Promotion' : 'New Promotion'} data-promotion-editor={id}>
      <header className="flex h-14 flex-shrink-0 items-center justify-between gap-2 border-b border-border px-4">
        <h2 className="truncate font-display text-lg font-semibold">{promo ? `Edit ${promo.promotion_id}` : 'New Promotion'}</h2>
        <button type="button" onClick={() => onClose()} className="min-h-11 px-2 text-sm font-semibold text-text-secondary">Close</button>
      </header>
      <div className="flex-1 overflow-y-auto p-4" data-editor-body>
        {cur && <p className="mb-4 rounded-xl bg-surface-raised p-3 text-xs leading-relaxed text-text-secondary" data-editor-revision>Revision {cur.revision_no} is published and stays exactly as it is. Your changes become a new revision when you publish{form.kind === 'REGISTERED_SELLER' ? '; a change of Seller, tags, dates or disclosure needs the Seller\'s approval again' : ''}.</p>}
        {pending && <p className="mb-4 rounded-xl bg-info-bg p-3 text-xs leading-relaxed text-text-primary" data-editor-pending>A request is waiting for the Seller. Saving changes withdraws it; publish again to send a new one.</p>}

        <Section title="Promotion" hook="copy">
          <TextInput label="Title" value={form.title} maxLength={LIMITS.title} onChange={e => set({ title: e.target.value })} />
          <div className="mt-3"><Textarea label="Short description" rows={3} value={form.description} maxLength={LIMITS.description} onChange={e => set({ description: e.target.value })} /></div>
        </Section>

        <Section title={`Photos · ${form.alts.length}`} hook="images">
          <p className={note} style={{ marginTop: 0 }}>A photo this Promotion already has keeps its picture. A new slot stands for one uploaded photo (there is no upload in this prototype) and shows a labelled placeholder. Seller photos are never used.</p>
          <ol className="mt-2 flex flex-col gap-2">
            {form.alts.map((alt, i) => (
              <li key={i} className="flex gap-2 rounded-xl bg-surface-raised p-2" data-image-slot={i + 1}>
                <SlotPicture assetId={form.assets[i]} alt={alt} index={i + 1} />
                <div className="min-w-0 flex-1">
                  <TextInput label={`Photo ${i + 1} description (alt text)`} value={alt} maxLength={LIMITS.alt} onChange={e => set({ alts: form.alts.map((a, j) => (j === i ? e.target.value : a)) })} />
                  <div className="mt-1.5 flex gap-1.5">
                    {i > 0 && <button type="button" className={small} onClick={() => { const a = [...form.alts], b = [...form.assets]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; [b[i - 1], b[i]] = [b[i], b[i - 1]]; set({ alts: a, assets: b }) }} aria-label={`Move photo ${i + 1} up`}>Move up</button>}
                    <button type="button" className={small} onClick={() => set({ alts: form.alts.filter((_, j) => j !== i), assets: form.assets.filter((_, j) => j !== i) })} aria-label={`Remove photo ${i + 1}`}>Remove</button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
          {form.alts.length < LIMITS.images && <button type="button" className={`${small} mt-2`} onClick={() => set({ alts: [...form.alts, ''], assets: [...form.assets, undefined] })} data-add-image>Add photo</button>}
        </Section>

        <Section title="Original post" hook="source">
          <label className="block text-xs font-semibold text-text-secondary">Platform
            <select className={field} value={form.provider} onChange={e => set({ provider: e.target.value as Provider })} data-source-provider><option value="TIKTOK">TikTok</option><option value="INSTAGRAM">Instagram</option></select>
          </label>
          <div className="mt-3"><TextInput label="Link to the published post" type="url" value={form.url} onChange={e => set({ url: e.target.value })} placeholder={form.provider === 'TIKTOK' ? 'https://www.tiktok.com/@you/video/…' : 'https://www.instagram.com/p/…'} /></div>
          <p className={note}>It must already be published on {form.provider === 'TIKTOK' ? 'TikTok' : 'Instagram'}. Saved as a link only: no video, embed or preview is fetched or shown.</p>
        </Section>

        <Section title="Business" hook="business">
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Kind of business">
            {(['REGISTERED_SELLER', 'EXTERNAL_BUSINESS'] as const).map(k => (
              <button key={k} type="button" aria-pressed={form.kind === k} disabled={!!kindLocked && kindLocked !== k} data-business-kind={k} onClick={() => set({ kind: k })} className={`min-h-11 rounded-lg px-2 text-xs font-semibold disabled:opacity-40 ${form.kind === k ? 'bg-brand text-on-brand' : 'bg-surface-raised text-text-secondary'}`}>{k === 'REGISTERED_SELLER' ? 'Adulis Seller' : 'External business'}</button>
            ))}
          </div>
          {kindLocked && <p className={note}>A published Promotion keeps its kind of business.</p>}
          {form.kind === 'REGISTERED_SELLER' ? (
            <div className="mt-3" data-registered>
              <label className="block text-xs font-semibold text-text-secondary">Seller · {creator.market}
                <select className={field} value={form.seller} data-seller-select onChange={e => { const s = e.target.value; set({ seller: s, targets: [], disclosure: world.ownerAccounts(s).includes(account) ? 'SELF_PROMOTION' : form.disclosure === 'SELF_PROMOTION' ? '' : form.disclosure }) }}>
                  <option value="">Choose one Seller…</option>
                  {sellers.map(s => <option key={s.seller_id} value={s.seller_id}>{LIVE_SELLERS[s.seller_id as SellerId]?.name ?? s.name}</option>)}
                </select>
              </label>
              <p className={note}>One Seller per Promotion. Tag its Products or Scenes that Buyers can see now; prices, stock and delivery always come from the Seller's current listing.</p>
              {form.seller && (
                <div className="mt-2 flex flex-col gap-1" data-targets>
                  {products.length + scenes.length === 0 && <p className="text-sm text-text-muted">This Seller has nothing eligible to tag right now.</p>}
                  {[...products.map(p => ({ key: `PRODUCT:${p}`, name: LIVE_PRODUCTS[p].name, ok: !!world.product(p)?.available, info: LIVE_PRODUCTS[p].availability === 'Low Stock' ? 'Product · low stock' : 'Product' })),
                    ...scenes.map(p => ({ key: `SCENE:${p}`, name: LIVE_POSTS[p].title, ok: !!world.scene(p)?.public, info: 'Scene' }))].map(x => (
                    <label key={x.key} className="flex min-h-11 items-center gap-2.5 rounded-lg bg-surface-raised px-3 text-sm" data-target={x.key} data-eligible={x.ok}>
                      <input type="checkbox" className="h-4 w-4 flex-shrink-0" checked={form.targets.includes(x.key)} onChange={() => toggle(x.key)} />
                      <span className="min-w-0 flex-1 break-words">{x.name}<span className="block text-[11px] text-text-muted">{x.info}{x.ok ? '' : ' · not available now: remove it to publish'}</span></span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="mt-3" data-external>
              <p className="rounded-xl border border-warning bg-warning-bg p-3 text-xs leading-relaxed text-text-primary" data-external-label><strong>Seller doesn't have an account on Adulis.</strong> Buyers contact and deal with the business directly, at their own discretion: no Adulis Cart, chat, Orders or reviews. <span className="text-text-muted">(Draft disclaimer wording, pending legal review.)</span></p>
              <div className="mt-3 flex flex-col gap-3">
                <TextInput label="Business name" value={form.name} maxLength={LIMITS.name} onChange={e => set({ name: e.target.value })} />
                <TextInput label="Business mobile number 1" value={form.phone1} onChange={e => set({ phone1: e.target.value })} placeholder="+251 911 000 000" />
                <TextInput label="Business mobile number 2 (optional)" value={form.phone2} onChange={e => set({ phone2: e.target.value })} />
                <TextInput label="Website (optional)" type="url" value={form.website} onChange={e => set({ website: e.target.value })} placeholder="https://" />
                <TextInput label="Business address (optional)" value={form.address} maxLength={LIMITS.address} onChange={e => set({ address: e.target.value })} />
                <Textarea label="Social links, one per line (optional)" rows={2} value={form.socials} onChange={e => set({ socials: e.target.value })} />
              </div>
              <p className={note}>Public business contacts only: never a private person's number or home address.</p>
              {cur?.external && <p className={note} data-contact-limit>Contact details can change once per calendar month. {lastEdit ? `Last change ${dayTime(lastEdit)}; next change from ${dayTime(addCalendarMonth(lastEdit))}.` : 'No change yet: the first one is possible now.'} Copy and photos can change any time.</p>}
            </div>
          )}
        </Section>

        <Section title="Disclosure" hook="disclosure">
          <label className="block text-xs font-semibold text-text-secondary">What Buyers are told
            <select className={field} value={form.disclosure} disabled={owns} data-disclosure onChange={e => set({ disclosure: e.target.value as Disclosure })}>
              <option value="">Choose…</option>
              {DISCLOSURES.filter(x => form.kind === 'EXTERNAL_BUSINESS' || owns || x !== 'SELF_PROMOTION').map(x => <option key={x} value={x}>{DISCLOSURE_LABEL[x]}</option>)}
            </select>
          </label>
          <p className={note}>{owns ? 'Your Account owns this Seller, so it is shown as Self-promotion.' : 'Provisional labels: choose the one that is true. An official partnership is shown only after the Seller approves.'}</p>
        </Section>

        <Section title="Dates (Addis Ababa time, EAT)" hook="dates">
          <label className="block text-xs font-semibold text-text-secondary">Starts<input type="datetime-local" className={field} value={form.start} onChange={e => set({ start: e.target.value })} data-start /></label>
          <label className="mt-3 flex min-h-11 items-center gap-2.5 text-sm"><input type="checkbox" className="h-4 w-4" checked={form.permanent} onChange={e => set({ permanent: e.target.checked })} data-permanent />Permanent (no end date)</label>
          {!form.permanent && <label className="block text-xs font-semibold text-text-secondary">Ends<input type="datetime-local" className={field} value={form.expiry} onChange={e => set({ expiry: e.target.value })} data-expiry /></label>}
          <p className="mt-2 rounded-lg bg-surface-raised p-2.5 text-xs leading-relaxed" data-window-summary>
            {form.start ? `Starts ${dayTime(fromLocal(form.start))}. ` : ''}{form.permanent ? 'Permanent: no end date. You can still withdraw or archive it at any time.' : form.expiry ? `Ends exactly ${dayTime(fromLocal(form.expiry))}; after that Buyers can no longer see it and it does not come back by itself.` : 'Choose an end, or make it permanent.'}
          </p>
          <p className={note}>Pins on your profile are managed in the Promotions list; they only change your profile order.</p>
        </Section>
      </div>
      <footer className="flex-shrink-0 border-t border-border bg-surface p-3" data-editor-footer>
        <div className="max-h-28 overflow-y-auto"><Result msg={msg} /></div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={onSave} data-save-draft>Save draft</Button>
          <Button onClick={onPublish} data-publish>{primary}</Button>
        </div>
      </footer>
    </div>
  )
}
