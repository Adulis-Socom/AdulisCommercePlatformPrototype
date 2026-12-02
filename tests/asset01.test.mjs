// ASSET-IMPORT-01/02: the founder's photographs reach the places the existing effective media functions feed (livePhoto / livePhotos / liveScenePhoto,
// editorial coverUrl): the Mobile Buyer feed, Product gallery, Explore the Scene, editorial collection covers and Product tiles, in the ordinary Buyer and
// the public browser Buyer. REAL app, marketplace dataset, 1440x900 and 390x844, two modes per viewport:
//   photos  — the local derivatives are served: each slot shows the manifest's exact file, loaded, in its slot (skipped, and said so, when this machine has
//             no derivatives, e.g. a clean checkout).
//   missing — every /demo-assets/marketplace/ request 404s (a clean checkout): the existing labelled placeholders appear, no broken-image icon, and every
//             fixed slot keeps the same box as in the photos run (the shift stays inside the slot).
// Plus: the legacy dataset requests no marketplace photograph. Set EVIDENCE_DIR to keep screenshots (photos mode contains founder photographs: keep them
// outside Git, in the deliverables evidence folder).
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { suite } from './harness.mjs'

const read = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'))
const M = read('../src/marketplace/asset-manifest.json')
const cat = read('../src/marketplace/data/catalogue.json')
const entry = id => M.entries.find(e => e.assetId === id)
const HAVE = M.entries.filter(e => e.availability === 'available').every(e => existsSync(new URL(`../public${e.path}`, import.meta.url)))
const sceneByLabel = Object.fromEntries(cat.scenes.map(s => [`${s.title}, by ${s.seller}`, s.scene_id]))
const PRODUCT = M.entries.find(e => e.role === 'product-detail' && e.availability === 'available' && cat.products.find(p => p.product_id === e.entityId)?.publication === 'PUBLISHED').entityId
const PNAME = cat.products.find(p => p.product_id === PRODUCT).name
const SCENE = cat.scenes.find(s => s.scene_id === 'DS-02-S03')
const EVIDENCE = process.env.EVIDENCE_DIR
const boxes = {}

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  for (const mode of ['photos', 'missing']) {
    await suite(`asset01 ${mode}`, viewport, async (page, t) => {
      const on = mode === 'photos'
      t.founderPhotos(on)
      const live = on && HAVE
      if (on && !HAVE) t.ck('founder derivatives are absent on this machine (clean checkout): photo checks skipped, placeholder checks still run in "missing"', true)
      const requested = []
      page.on('request', r => { const u = new URL(r.url()); if (u.pathname.startsWith('/demo-assets/')) requested.push(u.pathname) })
      const settle = ms => t.settle(ms ?? 450)
      const key = name => `${viewport.width}:${name}`
      const same = (name, b) => {
        if (on) { boxes[key(name)] = b; return }
        const a = boxes[key(name)]
        if (a) t.ck(`${name}: the placeholder keeps the photo's slot (same box)`, ['x', 'y', 'width', 'height'].every(k => Math.abs(a[k] - b[k]) <= 1), { photo: a, placeholder: b })
      }
      const loaded = async loc => (await loc.count()) > 0 && loc.first().evaluate(i => (i.complete && i.naturalWidth > 0) || new Promise(res => { i.onload = () => res(i.naturalWidth > 0); i.onerror = () => res(false); setTimeout(() => res(false), 8000) }))
      // A broken-image icon = an <img> on screen that finished loading with no picture.
      const broken = () => page.evaluate(() => [...document.images].filter(i => { const r = i.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight && i.complete && i.naturalWidth === 0 }).map(i => i.getAttribute('src')))
      const noBroken = async label => t.eq(`${label}: no broken-image icon on screen`, (await broken()).join(), '')
      const overflow = async label => t.ck(`${label}: no horizontal page overflow`, await page.evaluate(() => { const m = document.querySelector('main.app-main'); return !m || m.scrollWidth <= m.clientWidth + 1 }))
      const shot = async name => { if (EVIDENCE) { mkdirSync(EVIDENCE, { recursive: true }); await page.screenshot({ path: `${EVIDENCE}/asset01-${mode}-${viewport.width}-${name}.png` }) } }
      const app = () => page.locator('.buyer-public > div')

      // ---- 1. Ordinary Mobile Buyer, Guest Home feed: a Scene's photograph in natural proportions, or the 4:5 "Photo pending" placeholder ----
      await t.open(); await t.section('Mobile — Buyer')
      await page.getByRole('button', { name: 'Explore as guest' }).click(); await settle(700)
      const article = page.locator('#home-channel-panel article').first()
      const sceneId = sceneByLabel[await article.getAttribute('aria-label')]
      const scenePath = entry(`${sceneId}-PHOTO`)?.path
      const media = article.locator(':scope > div').nth(1)
      const frame = await page.locator('.phone-frame').boundingBox()
      const mbox = await media.boundingBox()
      const actions = await article.locator(':scope > div').nth(2).boundingBox()
      t.ck('feed: the media slot spans the feed width and the actions start right under it (nothing overlaps)', Math.abs(mbox.width - frame.width) < 1.5 && actions.y >= mbox.y + mbox.height - 0.5, { mbox, frame, actions })
      if (live) {
        const img = article.locator('img[src*="/scenes/"]') // ASSET-IMPORT-03: the feed row's Seller avatar is now a logo <img> too
        t.eq('feed: the first Scene shows exactly its manifest photograph', await img.first().getAttribute('src'), scenePath)
        t.ck('feed: the photograph loaded', await loaded(img))
        const e = entry(`${sceneId}-PHOTO`), ib = await img.first().boundingBox()
        t.ck('feed: natural proportions (rendered aspect = original aspect)', Math.abs(ib.width / ib.height - e.width / e.height) < 0.01, { ib, w: e.width, h: e.height })
        t.ck('feed: no "Photo pending" on a Scene that has its photograph', !/photo pending/i.test(await article.innerText()))
      } else if (!on) {
        const ph = article.locator('[role="img"]').first()
        const b = await ph.boundingBox()
        t.ck('feed: the 404 photograph falls back to the 4:5 placeholder labelled "Photo pending"', Math.abs(b.width / b.height - 0.8) < 0.01 && /photo pending/i.test(await ph.innerText()), b)
        t.eq('feed: no <img> left for the missing photograph', await article.locator('img').count(), 0)
      }
      await noBroken('feed'); await overflow('feed'); await shot('feed')

      // ---- 2. Product page gallery (public browser Buyer = the same BuyerApp) ----
      await t.open(`?surface=web&view=product&seller=${PRODUCT.slice(0, 5)}&product=${PRODUCT}`); await settle(700)
      const gallery = live ? app().getByRole('button', { name: /^Zoom photo/ }).locator('img') : app().getByRole('img', { name: PNAME }).first()
      const gbox = await gallery.first().boundingBox()
      t.ck('Product gallery: the picture slot is the full-width 320 px band', gbox && Math.abs(gbox.height - 320) <= 1.5, gbox)
      same('Product gallery', gbox)
      if (live) {
        const main = gallery
        t.eq('Product gallery: the cover comes first', await main.getAttribute('src'), entry(`${PRODUCT}-COVER`).path)
        t.ck('Product gallery: loaded', await loaded(main))
        t.ck('Product gallery: "Photo 1 of 2" (cover + detail) with two thumbnails', /Photo 1 of 2/.test(await app().innerText()) && (await app().getByRole('list', { name: 'Photo thumbnails' }).locator('img').count()) === 2)
        await app().getByRole('button', { name: 'Next photo', exact: true }).click(); await settle(300)
        t.eq('Product gallery: the second photo is the detail', await main.getAttribute('src'), entry(`${PRODUCT}-DETAIL`).path)
      } else if (!on) {
        t.ck('Product gallery: every photo 404s, so the gallery is the placeholder (no navigation, no "Photo n of m")', !/Photo \d of \d/.test(await app().innerText()) && (await app().getByRole('button', { name: 'Next photo', exact: true }).count()) === 0)
      }
      await noBroken('Product page'); await overflow('Product page'); await shot('product')

      // ---- 3. Explore the Scene: the photograph fills the media area; no hotspot is invented; the note tells the truth ----
      await t.open(`?surface=web&view=scene&seller=${SCENE.seller_id}&scene=${SCENE.scene_id}`); await settle(700)
      const area = app().locator('[style*="linear-gradient"]').filter({ has: page.locator('[role="status"]') }).first()
      const abox = await area.boundingBox()
      same('Explore the Scene media', abox)
      const note = await area.getByRole('status').innerText()
      t.eq('Explore the Scene: no hotspot marker on an unpositioned Scene', await area.locator('button[aria-pressed]').count(), 0)
      if (live) {
        const img = area.locator('img')
        t.eq('Explore the Scene: the manifest photograph', await img.getAttribute('src'), entry(`${SCENE.scene_id}-PHOTO`).path)
        // ASSET-IMPORT-03 (intentional): the photograph is shown whole at its own aspect ratio (contain), so hotspot coordinates map to its frame exactly.
        const ib = await img.boundingBox(), e = entry(`${SCENE.scene_id}-PHOTO`)
        t.ck('Explore the Scene: loaded, whole inside the media area at its own aspect ratio, filling one axis', (await loaded(img)) && Math.abs(ib.width / ib.height - e.width / e.height) < 0.01 && ib.x >= abox.x - 1 && ib.x + ib.width <= abox.x + abox.width + 1 && ib.y >= abox.y - 1 && ib.y + ib.height <= abox.y + abox.height + 1 && (Math.abs(ib.height - abox.height) <= 1 || Math.abs(ib.width - abox.width) <= 1), { ib, abox })
        t.eq('Explore the Scene: the note no longer says "Photo pending" while the photograph shows', note, 'Tagged Products are listed below')
      } else if (!on) {
        t.eq('Explore the Scene: the 404 photograph leaves the labelled placeholder and the "Photo pending" note', note, 'Photo pending · tagged Products are listed below')
      }
      await noBroken('Explore the Scene'); await overflow('Explore the Scene'); await shot('scene')

      // ---- 4. Editorial covers on the Search landing ----
      await t.open('?surface=web&view=search'); await settle(700)
      const tile = app().locator('[data-collection]').first()
      await tile.scrollIntoViewIfNeeded(); await settle(300)
      const cid = await tile.getAttribute('data-collection')
      const cover = tile.locator(':scope > :first-child')
      const cbox = await cover.boundingBox()
      same(`Collection cover ${cid}`, cbox)
      if (live && entry(`${cid}-COVER`)?.availability === 'available') {
        t.eq(`Collection cover ${cid}: the supplied ADCOL cover`, await cover.getAttribute('src'), entry(`${cid}-COVER`).path)
        t.ck(`Collection cover ${cid}: loaded`, await loaded(cover))
      } else if (!on) {
        t.ck(`Collection cover ${cid}: every candidate 404s, so the "Cover pending" placeholder shows`, (await tile.locator('[data-cover-placeholder]').count()) === 1 && /cover pending/i.test(await tile.innerText()))
      }
      await noBroken('Search landing'); await overflow('Search landing'); await shot('search')

      // ---- 5. Product tiles in an editorial collection (480 px thumbs) ----
      await t.open('?surface=web&view=collection&collection=ADCOL-07'); await settle(700)
      const ptile = app().locator('[data-collection-product]').first()
      const pid = await ptile.getAttribute('data-collection-product')
      const pbox = await ptile.locator(':scope > :first-child').boundingBox()
      t.ck('collection Product tile: the picture slot is 4:5', Math.abs(pbox.width / pbox.height - 0.8) < 0.01, pbox)
      same('collection Product tile', pbox)
      if (live && entry(`${pid}-COVER`)?.availability === 'available') {
        t.eq('collection Product tile: the cover thumbnail', await ptile.locator('img').getAttribute('src'), entry(`${pid}-COVER`).thumb)
        t.ck('collection Product tile: loaded', await loaded(ptile.locator('img')))
      } else if (!on) {
        t.eq('collection Product tile: placeholder, no <img>', await ptile.locator('img').count(), 0)
      }
      await noBroken('collection page'); await overflow('collection page'); await shot('collection')

      if (live) t.ck('only derivative files (WebP under /demo-assets/marketplace/<group>/) are requested', requested.length > 0 && requested.every(p => /^\/demo-assets\/marketplace\/(sellers|products|scenes|buyers|couriers|collections)\/[A-Z0-9-]+-[0-9a-f]{16}-(full|thumb)\.webp$/.test(p)), requested.slice(0, 3))

      // ---- 6. Legacy dataset: unchanged, no marketplace photograph requested ----
      if (on) {
        const before = requested.length
        await t.open('?dataset=legacy'); await t.section('Mobile — Buyer'); await settle(600)
        await page.getByRole('button', { name: 'Explore as guest' }).click().catch(() => {}); await settle(600)
        t.eq('legacy dataset: no request for a marketplace photograph', requested.slice(before).filter(p => p.startsWith('/demo-assets/marketplace/')).length, 0)
      }
    })
  }
}
