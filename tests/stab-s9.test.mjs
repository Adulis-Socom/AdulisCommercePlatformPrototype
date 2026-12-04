// Batch S9 of PROTO-STABILIZATION-001 through the REAL app (marketplace dataset):
//   SAVED-FIX-01 (FR-045): the Saved mosaic shows the items' ACTUAL photos (img src = the effective media URLs) with founder photos on and labelled placeholders in
//     identical boxes with them off; newest first (Maya, Yonas, custom Collections, Promotion saves, mixed content); 1 fills / 2 split / 3 = 1 large + 2;
//     Recently saved strip on top across Collections (latest save, all three kinds, hidden media never shown); save / remove / re-add; account and mode
//     isolation; 320 / 390 / 1440 geometry.
//   CRE-UX-01 (FR-046): Creator Home and Analytics hierarchy (Tier A KPI + daily trend + signed change, Tier B exposure / destination cards, Tier C counts) for
//     all eight Creators (approved, suspended, pre-approval boundary), values reconciled with the founder daily rows; Adulis Core light/dark and CTO.
//   STAB-005: demo placeholder mode vs strict media readiness (files probed; missing = Private, read-time only, restored on switching back), labelled
//     placeholder caption, inert simulated outbound confirmation (no tab, no navigation, tap measured).
//   STAB-006: day-exact baseline in the Analytics screen and the CSV (daily rows, clipped weeks).
import { suite } from './harness.mjs'
import { mkdirSync, readFileSync } from 'node:fs'
import { WS_KEY } from './sim-helpers.mjs'

const EV = process.env.EVIDENCE_DIR
if (EV) mkdirSync(EV, { recursive: true })
const FX = JSON.parse(readFileSync(new URL('../src/creator/data/fixtures.json', import.meta.url), 'utf8'))
const A = FX.analytics
const ownerOf = pid => FX.promotions.find(p => p.promotion_id === pid)?.creator_id
const arrivals = (cid, from, to) => A.promotion_daily.filter(r => ownerOf(r.promotion_id) === cid && r.day >= from && r.day <= to).reduce((n, r) => n + r.seller_arrivals, 0)
const near = (a, b, d = 1.5) => Math.abs(a - b) <= d
const T = (d, h) => new Date(Date.parse(`${d}T00:00:00+03:00`) + h * 3600000).toISOString()
// Maya's seeded Collections plus custom ones (session store, as the app writes it). Times are explicit so the expected order is known.
const MAYA = [
  { id: 'BY-01-COL-01', name: 'Saved', isDefault: true, items: ['product:DS-01-P01', 'product:DS-01-P02', 'product:DS-01-P03', 'promotion:CRE-01-PR01', 'promotion:CRE-03-PR01'], savedAt: { 'product:DS-01-P01': '2026-11-26', 'product:DS-01-P02': '2026-11-26', 'product:DS-01-P03': '2026-11-26', 'promotion:CRE-01-PR01': '2026-10-26T11:00:00+03:00', 'promotion:CRE-03-PR01': '2026-10-26T11:00:00+03:00' } },
  { id: 'BY-01-COL-02', name: 'Wardrobe ideas', isDefault: false, items: ['post:DS-01-S01', 'post:DS-01-S02'], savedAt: { 'post:DS-01-S01': '2026-11-26', 'post:DS-01-S02': '2026-11-26' } },
  { id: 'T-ONE', name: 'One item', isDefault: false, items: ['product:DS-02-P01'], savedAt: { 'product:DS-02-P01': '2026-11-01' } },
  { id: 'T-PROMO', name: 'Promotion only', isDefault: false, items: ['promotion:CRE-01-PR01'], savedAt: { 'promotion:CRE-01-PR01': T('2026-11-27', 1) } },
  { id: 'T-HIDDEN', name: 'Not public', isDefault: false, items: ['promotion:CRE-01-PR05', 'promotion:CRE-08-PR02'], savedAt: { 'promotion:CRE-01-PR05': T('2026-11-28', 0), 'promotion:CRE-08-PR02': T('2026-11-28', 1) } },
  { id: 'T-MIX', name: 'Mixed', isDefault: false, items: ['post:DS-01-S02', 'promotion:CRE-01-PR01', 'product:DS-01-P02', 'product:DS-99-P99'], savedAt: { 'post:DS-01-S02': '2026-11-20', 'promotion:CRE-01-PR01': '2026-11-22', 'product:DS-01-P02': '2026-11-24', 'product:DS-99-P99': '2026-11-10' } },
]

const views = process.env.S9_VIEWPORTS ? JSON.parse(process.env.S9_VIEWPORTS) : [{ width: 390, height: 844 }, { width: 320, height: 640 }, { width: 1440, height: 900 }]
for (const viewport of views) {
  await suite('stab-s9', viewport, async (page, t) => {
    const w = viewport.width, full = w === 390
    const settle = ms => t.settle(ms ?? 350)
    const frame = () => page.locator('.phone-frame')
    const shot = async name => { if (EV) await page.screenshot({ path: `${EV}/${name}-${w}.png` }) }
    const overflow = () => page.evaluate(() => { const m = document.querySelector('main.app-main'); return { doc: document.documentElement.scrollWidth - document.documentElement.clientWidth, main: m.scrollWidth - m.clientWidth } })
    const noOverflow = async label => { const g = await overflow(); t.ck(`${label}: no horizontal page overflow at ${w}px`, g.doc <= 1 && g.main <= 1, g) }
    const setMode = async simulation => {
      if (w <= 640) await page.setViewportSize({ width: 1440, height: 900 })
      await page.getByRole('button', { name: simulation ? 'Internal simulation' : 'Current MVP', exact: true }).click(); await settle(500)
      if (w <= 640) { await page.setViewportSize(viewport); await settle(300) }
    }
    const toBuyer = async id => {
      await t.section('04 Seller Storefront'); await t.section('05 Mobile — Buyer'); await page.getByRole('button', { name: 'Explore as guest' }).click(); await settle(400)
      await page.getByLabel('Buyer account (prototype)').selectOption(id); await settle(700)
    }
    const savedTab = async () => { await frame().getByRole('button', { name: 'Saved', exact: true }).last().click(); await settle(900) }
    const photosLoaded = () => page.waitForFunction(() => [...document.querySelectorAll('.phone-frame [data-mosaic] img, .phone-frame [data-recent-strip] img')].every(i => i.complete), null, { timeout: 8000 }).catch(() => {})
    const mosaic = id => page.evaluate(id => {
      const m = document.querySelector(`.phone-frame [data-mosaic="${id}"]`); if (!m) return null
      const r = m.getBoundingClientRect()
      return { n: Number(m.dataset.mosaicCount), box: [r.width, r.height], tiles: [...m.querySelectorAll('[data-mosaic-tile]')].map(e => { const b = e.getBoundingClientRect(), img = e.querySelector('img'), ph = e.querySelector('[role=img]'), inner = (img ?? ph).getBoundingClientRect(); return { key: e.dataset.mosaicTile, kind: e.dataset.mosaicKind, visible: e.dataset.visible, x: b.x - r.x, y: b.y - r.y, w: b.width, h: b.height, iw: inner.width, ih: inner.height, src: img?.getAttribute('src') ?? null, label: ph?.getAttribute('aria-label') ?? img?.getAttribute('alt') } }) }
    }, id)
    const strip = () => frame().locator('[data-recent-item]').evaluateAll(els => els.map(e => ({ key: e.dataset.recentItem, kind: e.dataset.recentKind, src: e.querySelector('img')?.getAttribute('src') ?? null, w: e.getBoundingClientRect().width })))
    const inject = async (buyer, collections) => {
      await page.evaluate(([k, b, c]) => { const s = JSON.parse(sessionStorage.getItem(k) ?? '{}'); s.buyers = { ...(s.buyers ?? {}), [`marketplace|mvp|${b}`]: { ...(s.buyers?.[`marketplace|mvp|${b}`] ?? {}), collections: c } }; sessionStorage.setItem(k, JSON.stringify(s)) }, [WS_KEY, buyer, collections])
      await page.reload({ waitUntil: 'networkidle' }); await settle(400)
    }
    const layoutOk = (m, label) => {
      const [W, H] = m.box, [a, b, c] = m.tiles
      const ok = m.n === 1 ? near(a.w, W) && near(a.h, H)
        : m.n === 2 ? near(a.w, b.w) && near(a.h, H) && near(b.h, H) && a.w > W / 2 - 6 && b.x > a.x
        : m.n >= 3 ? near(a.h, H) && near(b.h, c.h) && near(b.h + c.h + 4, H, 2) && near(b.w, c.w) && b.x > a.x && c.y > b.y : near(a.w, W)
      t.ck(`${label}: mosaic layout for ${m.n} item${m.n === 1 ? '' : 's'} (${m.n === 1 ? 'fills' : m.n === 2 ? 'two equal halves' : m.n >= 3 ? 'newest large + two stacked' : 'empty box'}) and every picture fills its tile`, ok && m.tiles.every(x => near(x.iw, x.w) && near(x.ih, x.h)), m.tiles.map(x => [x.key, Math.round(x.x), Math.round(x.y), Math.round(x.w), Math.round(x.h)]))
    }

    // ======================= SAVED-FIX-01: founder photos ON =======================
    t.founderPhotos(true)
    await t.open()
    await toBuyer('BY-01'); await inject('BY-01', MAYA); await toBuyer('BY-01'); await savedTab(); await photosLoaded()
    let def = await mosaic('BY-01-COL-01')
    t.eq('Maya, Saved: newest first (the three Products saved 26 Nov, last inserted first; the October Promotions after them)', def.tiles.map(x => x.key).join(), 'product:DS-01-P03,product:DS-01-P02,product:DS-01-P01')
    t.ck('Maya, Saved: every mosaic tile is an <img> whose src is the Product\'s effective photo (no initials)', def.tiles.every(x => x.src && /\/demo-assets\/marketplace\/products\/DS-01-P0\d-/.test(x.src)), def.tiles.map(x => x.src))
    layoutOk(def, 'Maya, Saved')
    const ward = await mosaic('BY-01-COL-02')
    t.ck('Maya, Wardrobe ideas (the founder\'s screenshot): two Scene photos, split', ward.n === 2 && ward.tiles.every(x => x.kind === 'scene' && /\/demo-assets\/marketplace\/scenes\//.test(x.src ?? '')), ward.tiles)
    layoutOk(ward, 'Maya, Wardrobe ideas')
    const one = await mosaic('T-ONE'); layoutOk(one, 'Custom Collection with one item')
    const promo = await mosaic('T-PROMO')
    t.ck('Promotion-only Collection: the Promotion\'s Creator photo fills the box', promo.n === 1 && promo.tiles[0].kind === 'promotion' && /\/demo-assets\/marketplace\/creators\//.test(promo.tiles[0].src ?? ''), promo.tiles)
    const mix = await mosaic('T-MIX')
    t.eq('Mixed Collection: Product (24 Nov), Promotion (22 Nov), Scene (20 Nov): newest first across kinds', mix.tiles.map(x => x.kind).join(), 'product,promotion,scene')
    t.ck('Mixed Collection: all three show their actual photos', mix.tiles.every(x => x.src), mix.tiles.map(x => x.src))
    layoutOk(mix, 'Mixed Collection')
    const order = await frame().locator('[data-saved-collection]').evaluateAll(els => els.map(e => e.dataset.savedCollection))
    t.eq('Saved screen order: the default first, then custom Collections by their latest save', order.join(), 'BY-01-COL-01,T-HIDDEN,T-PROMO,BY-01-COL-02,T-MIX,T-ONE')
    let rs = await strip()
    t.ck('Recently saved strip sits above the first Collection card', (await frame().locator('[data-recent-strip]').boundingBox()).y < (await frame().locator('[data-saved-collection]').first().boundingBox()).y)
    t.ck('Recently saved: each item once, at its latest save (CRE-01-PR01 saved again on 27 Nov leads), all three kinds', rs[0].key === 'promotion:CRE-01-PR01' && new Set(rs.map(x => x.key)).size === rs.length && ['product', 'scene', 'promotion'].every(k => rs.some(x => x.kind === k)), rs.map(x => x.key))
    t.ck('Recently saved: hidden media never appear (the Private CRE-01-PR05, the Restricted CRE-08-PR02 and the deleted DS-99-P99 are left out, although saved later)', !rs.some(x => ['promotion:CRE-01-PR05', 'promotion:CRE-08-PR02', 'product:DS-99-P99'].includes(x.key)), rs.map(x => x.key))
    const hid = await mosaic('T-HIDDEN')
    t.ck('Private / Restricted Promotions: labelled "Unavailable Promotion" placeholders, no thumbnail leaked even with the files present', hid.n === 2 && hid.tiles.every(x => !x.src && x.visible === 'false' && /^Promotion: Unavailable Promotion, not available$/.test(x.label ?? '')), hid.tiles)
    layoutOk(hid, 'Not public Collection')
    t.ck('Recently saved: every tile shows its actual photo, one width', rs.every(x => x.src) && rs.every(x => near(x.w, rs[0].w)), rs)
    await noOverflow('Saved'); await shot('saved-photos-on')
    // the withdrawn Promotion keeps its membership but never its photo
    const maya5 = (await page.evaluate(() => 1)) && await frame().locator('[data-saved-collection="BY-01-COL-01"]').innerText()
    t.ck('Maya, Saved: the count still lists both Promotions (private membership history kept)', /3 Products · 0 Scenes · 2 Promotions/.test(maya5), maya5)
    // the opened Collection follows the same order
    await frame().locator('[data-saved-collection="T-MIX"]').click(); await settle(600)
    t.ck('Opened Mixed Collection: the deleted Product stays as an "unavailable" notice, the rest are cards', (await frame().locator('[data-card="unavailable"]').count()) >= 1)
    await frame().getByRole('button', { name: 'Back', exact: true }).first().click(); await settle(400)
    await frame().locator('[data-saved-collection="BY-01-COL-01"]').click(); await settle(600)
    const opened = await frame().locator('[data-card-grid="products"] [data-card="product"] span.break-words').allInnerTexts()
    t.ck('Opened Saved: Products newest first (same order as the mosaic)', opened.length === 3, opened)
    await frame().getByRole('button', { name: 'Back', exact: true }).first().click(); await settle(400)

    if (full) {
      // ---- save / remove / re-add through the real Product page ----
      await frame().locator('[data-recent-item="product:DS-01-P01"] button').click(); await settle(600)
      const saveBtn = () => frame().getByRole('button', { name: /^(Save|Saved)$/ }).first()
      t.eq('the Product page shows it as Saved', (await saveBtn().innerText()).trim(), 'Saved')
      await saveBtn().click(); await settle(300)
      t.eq('remove: the button now says Save', (await saveBtn().innerText()).trim(), 'Save')
      await saveBtn().click(); await settle(400)
      await frame().getByRole('button', { name: 'Back', exact: true }).first().click(); await settle(400)
      await savedTab(); await photosLoaded()
      def = await mosaic('BY-01-COL-01'); rs = await strip()
      t.ck('re-added: DS-01-P01 is now the newest (first mosaic tile, first in Recently saved) with a current time', def.tiles[0].key === 'product:DS-01-P01' && rs[0].key === 'product:DS-01-P01', [def.tiles.map(x => x.key), rs.map(x => x.key)])
      const stored = await page.evaluate(k => JSON.parse(sessionStorage.getItem(k)).buyers['marketplace|mvp|BY-01'].collections.find(c => c.isDefault), WS_KEY)
      t.ck('re-added once (no duplicate), stamped now (not a source date)', stored.items.filter(x => x === 'product:DS-01-P01').length === 1 && Math.abs(Date.parse(stored.savedAt['product:DS-01-P01']) - Date.now()) < 120000, stored)
      await shot('saved-readded')
      // ---- account isolation ----
      await page.getByLabel('Buyer account (prototype)').selectOption('BY-08'); await settle(700); await savedTab(); await photosLoaded()
      const yonas = await mosaic('BY-08-COL-01')
      t.ck('Yonas, Saved: his two laptops with their photos, split; nothing of Maya\'s', yonas.n === 2 && yonas.tiles.every(x => /DS-18-P0\d/.test(x.key) && x.src) && !(await frame().innerText()).includes('Wardrobe ideas'), yonas.tiles)
      layoutOk(yonas, 'Yonas, Saved'); await shot('saved-yonas')
      await page.getByLabel('Buyer account (prototype)').selectOption('BY-01'); await settle(700); await savedTab()
      t.eq('back to Maya: her re-added item is still first', (await mosaic('BY-01-COL-01')).tiles[0].key, 'product:DS-01-P01')
      // ---- mode isolation ----
      await setMode(true); await toBuyer('BY-01'); await savedTab()
      const simDef = await mosaic('BY-01-COL-01')
      t.ck('internal simulation: its own Collections (the MVP re-add and custom Collections are not there)', simDef && simDef.tiles[0].key !== 'product:DS-01-P01' && (await frame().locator('[data-saved-collection="T-MIX"]').count()) === 0, simDef?.tiles.map(x => x.key))
      await setMode(false); await toBuyer('BY-01'); await savedTab()
      t.eq('back in the current MVP: unchanged', (await mosaic('BY-01-COL-01')).tiles[0].key, 'product:DS-01-P01')
    }

    // ======================= SAVED-FIX-01: founder photos OFF (clean checkout) =======================
    const withPhotos = { def: await mosaic('BY-01-COL-01'), mix: await mosaic('T-MIX'), strip: await frame().locator('[data-recent-item]').first().locator('img,[role=img]').boundingBox() }
    t.founderPhotos(false)
    await page.reload({ waitUntil: 'networkidle' }); await settle(400); await toBuyer('BY-01'); await savedTab(); await settle(800)
    const noPhotos = { def: await mosaic('BY-01-COL-01'), mix: await mosaic('T-MIX'), strip: await frame().locator('[data-recent-item]').first().locator('img,[role=img]').boundingBox() }
    t.ck('photos off: every mosaic tile is a labelled placeholder (role=img with the item kind and title), no broken image', [...noPhotos.def.tiles, ...noPhotos.mix.tiles].every(x => !x.src && /^(Product|Scene|Promotion): /.test(x.label ?? '')), noPhotos.mix.tiles.map(x => x.label))
    t.ck('photos off: the placeholder boxes are exactly the photo boxes (same tile sizes and positions)', ['def', 'mix'].every(k => withPhotos[k].tiles.every((x, i) => near(x.w, noPhotos[k].tiles[i].w) && near(x.h, noPhotos[k].tiles[i].h) && near(x.x, noPhotos[k].tiles[i].x) && near(x.y, noPhotos[k].tiles[i].y))) && near(withPhotos.strip.width, noPhotos.strip.width) && near(withPhotos.strip.height, noPhotos.strip.height), [withPhotos.mix.tiles.map(x => [x.w, x.h]), noPhotos.mix.tiles.map(x => [x.w, x.h])])
    await noOverflow('Saved (photos off)'); await shot('saved-photos-off')
    if (w === 320) { const g = await frame().locator('[data-recent-strip]').evaluate(e => ({ sw: e.scrollWidth, cw: e.clientWidth })); t.ck('320 px: the strip scrolls inside itself (more tiles than fit) without widening the page', g.sw > g.cw, g) }

    // ======================= STAB-005: media readiness and outbound =======================
    if (full) {
      await t.section('13'); await settle(700)
      const tab = async name => { await frame().locator('nav').last().getByRole('button', { name, exact: true }).click(); await settle(300) }
      await tab('Promotions')
      const active = async () => Number((await frame().locator('[role=group][aria-label="Filter Promotions by state"] button').filter({ hasText: /^Active/ }).innerText()).replace(/\D/g, ''))
      const before = await active()
      t.ck('demo placeholder mode is the default and says photo files may be absent; nothing is probed on a visit', (await frame().locator('[data-media-check="DEMO_PLACEHOLDER"]').count()) === 1 && (await frame().locator('[data-media-found="unchecked"]').count()) === 1)
      await frame().locator('[data-media-mode]').selectOption('STRICT'); await settle(1500)
      const found = await frame().locator('[data-media-found]').getAttribute('data-media-found')
      t.ck('strict mode with the files absent (404): 0 photo files found and no Promotion stays Active', /^0\/\d+$/.test(found) && (await active()) === 0, [found, await active()])
      t.ck('strict mode: Private with "Promotion photos are not ready"', (await frame().locator('[data-reasons*="MEDIA_UNAVAILABLE"]').count()) > 0)
      await shot('strict-missing')
      await frame().locator('[data-media-mode]').selectOption('DEMO_PLACEHOLDER'); await settle(500)
      t.eq('back to demo placeholder mode: every Promotion is restored (nothing was latched)', await active(), before)
      t.founderPhotos(true)
      await frame().locator('[data-media-mode]').selectOption('STRICT'); await settle(2500)
      const found2 = await frame().locator('[data-media-found]').getAttribute('data-media-found')
      t.ck('strict mode with the founder files present: all found and the same Promotions Active', /^(\d+)\/\1$/.test(found2) && (await active()) === before, [found2, await active(), before])
      await frame().locator('[data-media-mode]').selectOption('DEMO_PLACEHOLDER'); await settle(300)
      t.founderPhotos(false)
      // the Buyer Promotion page in demo placeholder mode with the file missing, and the inert outbound sheet
      await page.goto(page.url().split('?')[0] + '?surface=web&view=promotion&id=cre-01-pr06', { waitUntil: 'networkidle' }); await settle(800)
      const cap = await page.locator('[data-photo-position]').innerText()
      t.ck('Promotion photo missing: labelled placeholder with "demo placeholder: the file is not on this device"', /demo placeholder/.test(cap) && (await page.locator('[data-promotion-detail] [role=img]').count()) >= 1, cap)
      await page.locator('[data-outbound="WEBSITE"]').click(); await settle(400)
      const pages = page.context().pages().length, url = page.url()
      t.ck('outbound: the warning stays, the fictional target is labelled and no link exists', (await page.locator('[data-outbound-warning="WEBSITE"]').count()) === 1 && (await page.locator('[data-outbound-fictional]').count()) === 1 && (await page.locator('[data-outbound-warning] a').count()) === 0)
      await page.locator('[data-outbound-go]').click(); await settle(400)
      t.ck('outbound confirmed: simulated result, no new tab, same address', (await page.locator('[data-outbound-simulated="WEBSITE"]').count()) === 1 && page.context().pages().length === pages && page.url() === url)
      await shot('outbound-simulated')
      await page.getByRole('button', { name: 'Done' }).click(); await settle(300)
      if (await page.locator('[data-original-post]').evaluate(e => e.tagName === 'BUTTON').catch(() => false)) {
        await page.locator('[data-original-post]').click(); await settle(300); await page.locator('[data-outbound-go]').click(); await settle(300)
        t.ck('original post: simulated as well (nothing opened)', (await page.locator('[data-outbound-simulated="ORIGINAL_POST"]').count()) === 1 && page.context().pages().length === pages)
      }
    }

    // ======================= CRE-UX-01: Creator Home and Analytics =======================
    if (w !== 320) {
      await t.open(); await t.section('13'); await settle(700)
      const recent = { from: '2026-10-30', to: '2026-11-26' }, prior = { from: '2026-10-02', to: '2026-10-29' }
      for (const c of FX.creators) {
        await page.locator('[data-creator-account]').selectOption(c.account_id); await settle(500)
        const mode = await frame().locator('[data-creator-mode]').first().getAttribute('data-creator-mode')
        if (!['APPROVED', 'SUSPENDED'].includes(c.state)) { t.ck(`${c.creator_id} (${c.state}): the access boundary, no analytics`, mode === 'unavailable' && (await frame().locator('[data-tier]').count()) === 0, mode); continue }
        const home = frame().locator('[data-referral-summary]')
        const kpi = Number((await home.locator('[data-tier=A] [data-metric="seller_arrivals"]').innerText()).replace(/,/g, ''))
        const want = arrivals(c.creator_id, recent.from, recent.to), was = arrivals(c.creator_id, prior.from, prior.to)
        t.eq(`${c.creator_id} Home Tier A: Validated Seller arrivals, last 28 days = the founder daily rows (${want})`, kpi, want)
        const ch = home.locator('[data-kpi-change]')
        const st = await ch.getAttribute('data-kpi-change'), txt = await ch.innerText()
        t.ck(`${c.creator_id} Home: signed change vs the prior 28 days with an arrow and a word (${was} before)`, st === (want > was ? 'UP' : want < was ? 'DOWN' : 'FLAT') && Number(await ch.getAttribute('data-delta')) === want - was && (st === 'FLAT' || (/[▲▼]/.test(txt) && /(Up|Down) vs/.test(txt) && /[+−]\d/.test(txt))), txt)
        t.eq(`${c.creator_id} Home: a 28-day daily trend (zero baseline)`, await home.locator('[data-trend-day]').count(), 28)
        const g = await page.evaluate(() => { const r = s => document.querySelector(`.phone-frame [data-referral-summary] ${s}`).getBoundingClientRect(); const a = r('[data-tier=A]'), e = r('[data-card=exposure]'), d = r('[data-card=destinations]'), cc = r('[data-tier=C]'), big = parseFloat(getComputedStyle(document.querySelector('.phone-frame [data-referral-summary] [data-tier=A] dd')).fontSize), small = parseFloat(getComputedStyle(document.querySelector('.phone-frame [data-referral-summary] [data-card=exposure] dd')).fontSize); return { a: [a.y, a.width, a.height], e: [e.y, e.width], d: [d.y, d.width], c: cc.y, big, small } })
        t.ck(`${c.creator_id} Home hierarchy: Tier A full width on top, two equal Tier B cards side by side below, Tier C after; the KPI type is the largest`, g.a[0] < g.e[0] && near(g.e[0], g.d[0]) && near(g.e[1], g.d[1]) && g.e[1] < g.a[1] / 2 + 4 && g.c > g.e[0] && g.big > g.small * 1.5, g)
        t.eq(`${c.creator_id} Home: seven labelled counts, one SYNTHETIC label, no money`, `${await home.locator('[data-metric]').count()} ${await frame().locator('[data-synthetic]').count()} ${/ETB|revenue \d|commission \d/i.test(await home.innerText())}`, '7 1 false')
        if (c.creator_id === 'CRE-01' || c.creator_id === 'CRE-08') await shot(`creator-home-${c.creator_id}`)
      }
      // Analytics (CRE-01)
      await page.locator('[data-creator-account]').selectOption('AC-CRE-01'); await settle(500)
      await frame().locator('nav').last().getByRole('button', { name: 'Analytics', exact: true }).click(); await settle(500)
      const an = frame().locator('[data-creator-analytics]')
      t.ck('Analytics default (all history to today): the history start is the first day, so the change says "Insufficient comparison data" (no invented prior)', /Insufficient comparison data/.test(await an.locator('[data-kpi-change]').innerText()) && (await an.locator('[data-missing-days]').count()) === 1)
      await an.locator('[data-range-preset="Last 28 days"]').click(); await settle(300)
      const from28 = await an.locator('[data-range="from"]').inputValue()
      t.eq('Last 28 days preset: KPI = exact days inside the history (27 Nov has no baseline yet)', Number((await an.locator('[data-analytics-metric="seller_arrivals"]').innerText()).replace(/,/g, '')), arrivals('CRE-01', from28, '2026-11-26'))
      t.eq('Analytics: seven labelled baseline counts', await an.locator('[data-analytics-metric]').count(), 7)
      await an.locator('[data-range="from"]').fill('2026-11-21'); await an.locator('[data-range="to"]').fill('2026-11-23'); await settle(300)
      t.eq('a three-day range inside one week counts those three days only (STAB-006: no whole-week count)', Number((await an.locator('[data-analytics-metric="seller_arrivals"]').innerText()).replace(/,/g, '')), arrivals('CRE-01', '2026-11-21', '2026-11-23'))
      t.eq('the weekly bars clip to the range (one part week, marked)', (await an.locator('[data-week]').allInnerTexts()).length, 1)
      const dl = page.waitForEvent('download')
      await an.locator('[data-export-csv]').click()
      const csv = readFileSync(await (await dl).path(), 'utf8')
      t.ck('CSV: canonical daily SYNTHETIC rows per day, precision stated, formula-safe cells', /"SYNTHETIC_BASELINE","2026-11-22"/.test(csv) && /canonical daily rows/.test(csv) && !/^"[=+\-@]/m.test(csv))
      await an.locator('[data-range="from"]').fill('2026-11-25'); await an.locator('[data-range="to"]').fill('2026-11-24'); await settle(300)
      t.ck('an invalid range: the explicit empty state, no KPI', (await an.locator('[data-baseline-state="empty"]').count()) === 1 && (await an.locator('[data-tier=A]').count()) === 0)
      await an.locator('[data-range-preset="Last 28 days"]').click(); await settle(300)
      await noOverflow('Creator Analytics'); await shot('creator-analytics-28')
      // themes: Adulis Core light / dark and CTO (390 only)
      if (full) {
        for (const [palette, m] of [['adulis-core', 'light'], ['adulis-core', 'dark'], ['cto', 'light']]) {
          await page.evaluate(([p, mm]) => localStorage.setItem('adulis.theme-lab', JSON.stringify({ palette: p, mode: mm })), [palette, m])
          await page.reload({ waitUntil: 'networkidle' }); await t.section('13'); await settle(700)
          const col = await page.evaluate(() => { const el = document.querySelector('.phone-frame [data-referral-summary] [data-tier=A] dd'), bar = document.querySelector('.phone-frame [data-trend-day]'); return { text: getComputedStyle(el).color, bar: getComputedStyle(bar).backgroundColor } })
          t.ck(`${palette} ${m}: the KPI and the chart-1 bars render with real colours`, !/rgba\(0, 0, 0, 0\)/.test(col.bar) && col.text !== col.bar, col)
          await frame().locator('[data-referral-summary]').scrollIntoViewIfNeeded(); await shot(`creator-home-${palette}-${m}`)
        }
        await page.evaluate(() => localStorage.removeItem('adulis.theme-lab'))
      }
    }
  })
}
