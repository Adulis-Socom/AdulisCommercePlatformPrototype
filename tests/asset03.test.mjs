// ASSET-IMPORT-03: the founder's photographs on every surface that shows Sellers, Products, Scenes, Buyers or Couriers, through the effective media functions
// (livePhoto / liveScenePhoto / liveSellerLogo / portraitUrl), and Scene hotspot pins bound to the exact photo revision. REAL app, marketplace dataset.
//   surfaces (photos / missing at 1440x900 and 390x844): Seller Console (Products, Scenes, Store setup logo + cover, top bar), Storefront (identity,
//     Product and Scene tiles), Companion (header, catalogue), Courier (portrait), Operator (Seller / Courier inspect), simulation Order lines, Buyer Seller
//     avatars. "photos": the exact manifest file, loaded (skipped, and said so, without local derivatives). "missing": every photograph 404s and each slot
//     keeps its labelled placeholder or initials, with no broken-image icon.
//   hotspots (1440x900, 390x844, 1280x720): the Seller places a tag on the Scene photo in the Seller Console (click, keyboard nudge, clear), the Buyer's
//     Explore the Scene draws it at the same normalized position of the photo's own frame (measured), a new photo revision marks it "needs review" and
//     hides it from Buyers, Confirm shows it again. Uses a Seller-uploaded photo, so it runs on a clean checkout too.
// Set EVIDENCE_DIR to keep screenshots (photos mode contains founder photographs: keep them outside Git, in the deliverables evidence folder).
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { suite } from './harness.mjs'
import { drivers, WS_KEY } from './sim-helpers.mjs'

const M = JSON.parse(readFileSync(new URL('../src/marketplace/asset-manifest.json', import.meta.url), 'utf8'))
const entry = id => M.entries.find(e => e.assetId === id)
const HAVE = M.entries.filter(e => e.availability === 'available').every(e => existsSync(new URL(`../public${e.path}`, import.meta.url)))
const EVIDENCE = process.env.EVIDENCE_DIR
const SCENE = 'DS-01-S01'

const helpers = (page, t, viewport) => {
  const d = drivers(page, t, viewport)
  const loaded = async loc => (await loc.count()) > 0 && loc.first().evaluate(i => (i.complete && i.naturalWidth > 0) || new Promise(res => { i.onload = () => res(i.naturalWidth > 0); i.onerror = () => res(false); setTimeout(() => res(false), 8000) }))
  const broken = () => page.evaluate(() => [...document.images].filter(i => { const r = i.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight && i.complete && i.naturalWidth === 0 }).map(i => i.getAttribute('src')))
  const consoleNav = async name => {
    if (d.phone) { await page.getByRole('button', { name: 'Open Seller Console navigation' }).click(); await d.settle(300) }
    await page.locator('.seller-console-sidebar').getByRole('button', { name: new RegExp('^' + name) }).first().click(); await d.settle(500)
  }
  const shot = async name => { if (EVIDENCE) { mkdirSync(EVIDENCE, { recursive: true }); await page.screenshot({ path: `${EVIDENCE}/asset03-${name}-${viewport.width}x${viewport.height}.png` }) } }
  return { d, loaded, broken, consoleNav, shot }
}

// ================= 1. Photographs across the surfaces =================
for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  for (const mode of ['photos', 'missing']) {
    await suite(`asset03 surfaces ${mode}`, viewport, async (page, t) => {
      const on = mode === 'photos', live = on && HAVE
      t.founderPhotos(on)
      if (on && !HAVE) t.ck('founder derivatives are absent on this machine: photo checks skipped, placeholder checks run in "missing"', true)
      const { d, loaded, broken, consoleNav, shot } = helpers(page, t, viewport)
      const noBroken = async label => t.eq(`${label}: no broken-image icon on screen`, (await broken()).join(), '')
      /** `loc` must show exactly `src` (photos) or no <img> at all (missing). */
      const photo = async (label, loc, src, fallback) => {
        if (live) { t.eq(`${label}: the manifest file`, await loc.locator('img').first().getAttribute('src'), src); t.ck(`${label}: loaded`, await loaded(loc.locator('img'))) }
        else if (!on) { t.eq(`${label}: no <img> when the file is missing`, await loc.locator('img').count(), 0); if (fallback) t.ck(`${label}: the labelled fallback stays`, await fallback()) }
      }

      // ---- Seller Console: top bar, Products, Scenes, Store setup ----
      await t.open(); await t.section('08 Seller Console'); await d.settle(500)
      if (!d.phone) await photo('Seller Console top bar: Seller logo', page.locator('.console-seller-menu'), entry('DS-01-LOGO').thumb, async () => (await page.locator('.console-seller-menu > span').first().innerText()).trim().length > 0)
      await consoleNav('Products')
      const firstRow = page.locator('.seller-console-content li').first()
      const pid = (await firstRow.innerText()).match(/DS-\d\d-P\d\d/)?.[0]
      const cover = entry(`${pid}-COVER`)
      await photo(`Seller Console Products: ${pid} thumbnail`, firstRow, cover?.availability === 'available' ? cover.thumb : null, async () => (await firstRow.locator('[role="img"][aria-label$=": no photo"]').count()) === 1)
      await noBroken('Seller Console Products'); await shot(`console-products-${mode}`)
      await firstRow.getByRole('button').click(); await d.settle(1200)
      if (live) t.ck('Product editor: the supplied gallery is the Seller’s editable gallery (cover first, removable)', (await page.getByRole('button', { name: /^Edit photo 1: Saved photo 1/ }).count()) === 1 && (await page.getByRole('button', { name: 'Remove photo 1' }).count()) === 1)
      else if (!on) t.ck('Product editor: a missing supplied photo stays listed, labelled, removable', (await page.getByRole('img', { name: /Saved photo 1 \(file missing\)/ }).count()) === 1 && (await page.getByRole('button', { name: 'Remove photo 1' }).count()) === 1)
      t.ck('Product editor: opening it changes nothing (no unsaved changes)', !/Unsaved changes/.test(await page.locator('.seller-console-content').innerText()))
      await noBroken('Product editor')
      await consoleNav('Content')
      const sceneRow = page.getByRole('button', { name: new RegExp(`\\(${SCENE}\\)`) })
      await photo(`Seller Console Scenes: ${SCENE} thumbnail`, sceneRow, entry(`${SCENE}-PHOTO`).thumb, async () => (await sceneRow.locator('[role="img"]').count()) === 1)
      await noBroken('Seller Console Scenes')
      await consoleNav('Store setup')
      await photo('Store setup: logo', page.locator('[data-store-media="logo"]'), entry('DS-01-LOGO').thumb, async () => (await page.locator('[data-store-media="logo"] [role="img"]').count()) === 1)
      await photo('Store setup: cover', page.locator('[data-store-media="cover"]'), entry('DS-01-COVER').path, async () => (await page.locator('[data-store-media="cover"] [role="img"]').count()) === 1)
      t.ck('Store setup: the supplied logo can be replaced or removed', (await page.getByLabel('Replace logo').count()) === 1 && (await page.locator('[data-store-media="logo"]').getByRole('button', { name: 'Remove' }).count()) === 1)
      await noBroken('Store setup'); await shot(`console-setup-${mode}`)

      // ---- Storefront: identity logo, Product and Scene tiles ----
      await t.section('04 Seller Storefront'); await d.settle(600)
      await photo('Storefront identity: logo', page.locator('.storefront-identity > div').first(), entry('DS-01-LOGO').thumb, async () => (await page.locator('.storefront-identity > div').first().innerText()).trim().length > 0)
      const sceneTile = page.getByRole('button', { name: /^Scene: / }).first()
      if (await sceneTile.count()) {
        if (live) t.ck('Storefront Scene tile: a manifest Scene thumbnail, loaded, and no "Photo pending" over it', /\/scenes\/DS-01-S\d\d-PHOTO-[0-9a-f]{16}-thumb\.webp$/.test(await sceneTile.locator('img').getAttribute('src')) && await loaded(sceneTile.locator('img')) && !/photo pending/i.test(await sceneTile.innerText()))
        else if (!on) t.ck('Storefront Scene tile: no <img>, "Photo pending" says so', (await sceneTile.locator('img').count()) === 0 && /photo pending/i.test(await sceneTile.innerText()))
      }
      await noBroken('Storefront'); await shot(`storefront-${mode}`)

      // ---- Companion: header avatar and catalogue thumbnails ----
      await d.companion('Catalogue'); await d.settle(400)
      const crow = page.locator('[data-product-row]').first()
      const cid = await crow.getAttribute('data-product-row')
      const ce = entry(`${cid}-COVER`)
      await photo(`Companion catalogue: ${cid} thumbnail`, crow, ce?.availability === 'available' ? ce.thumb : null, async () => (await crow.locator('[role="img"]').count()) === 1)
      await noBroken('Companion catalogue')

      // ---- Courier: the Courier's own portrait (Account, current MVP) ----
      await d.courier('CR-01', 'Account')
      await photo('Courier account: CR-01 portrait', page.locator('[data-courier-portrait]'), entry('CR-01-PORTRAIT').thumb, async () => (await page.locator('[data-courier-portrait]').innerText()).trim().length > 0)
      const pb = await page.locator('[data-courier-portrait]').boundingBox()
      t.ck('Courier portrait: a 64 px square slot either way', Math.abs(pb.width - 64) <= 1 && Math.abs(pb.height - 64) <= 1, pb)
      await noBroken('Courier account'); await shot(`courier-${mode}`)

      // ---- Operator: Seller and Courier inspect ----
      await t.section('09 Operator Console'); await d.settle(400)
      const goOp = async label => { if (d.phone) { await page.getByRole('button', { name: 'Open Operator navigation' }).click(); await d.settle(250) } await page.locator('.operator-console-sidebar nav').getByRole('button', { name: new RegExp('^' + label) }).first().click(); await d.settle(450) }
      await goOp('Sellers'); await page.locator('[data-op-seller="DS-01"]').getByRole('button').first().click(); await d.settle(400)
      const media = page.locator('[data-op-media]')
      if (live) t.eq('Operator Seller inspect: logo and cover are the supplied files', JSON.stringify(await media.locator('img').evaluateAll(a => a.map(i => i.getAttribute('src')))), JSON.stringify([entry('DS-01-LOGO').thumb, entry('DS-01-COVER').path]))
      else if (!on) t.eq('Operator Seller inspect: two labelled placeholders', await media.locator('[role="img"]').count(), 2)
      await noBroken('Operator Seller inspect')

      // ---- Buyer: Seller avatar on a public Seller profile ----
      await t.open('?surface=web&view=seller&seller=DS-01'); await d.settle(700)
      const avatars = page.locator('.buyer-public img[src*="/sellers/DS-01-LOGO-"]')
      if (live) t.ck('Buyer Seller profile: the Seller logo replaces the initials', (await avatars.count()) >= 1 && await loaded(avatars))
      else if (!on) t.eq('Buyer Seller profile: initials only (no logo request survives)', await avatars.count(), 0)
      await noBroken('Buyer Seller profile')

      // ---- Internal simulation Order lines (Seller Console Orders) ----
      await t.open(); await d.setMode(true); await d.consoleOrders(); await d.settle(400)
      const orow = page.locator('[data-order-row]').first()
      if (await orow.count()) {
        const thumbs = orow.locator('img')
        if (live) t.ck('simulation Order row: the first line’s supplied Product thumbnail', /\/products\/DS-\d\d-P\d\d-COVER-[0-9a-f]{16}-thumb\.webp$/.test((await thumbs.first().getAttribute('src')) ?? '') && await loaded(thumbs))
        else if (!on) t.ck('simulation Order row: a labelled placeholder, no <img>', (await thumbs.count()) === 0 && (await orow.locator('[role="img"]').count()) === 1)
      } else t.ck('simulation Order rows exist for the default Seller', false)
      await noBroken('simulation Orders'); await d.setMode(false)
    })
  }
}

// ================= 2. Hotspot pins bound to the photo revision =================
const pngOf = async (page, color) => Buffer.from((await page.evaluate(c => { const k = document.createElement('canvas'); k.width = 600; k.height = 900; const x = k.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 600, 900); x.fillStyle = '#fff'; x.fillRect(100, 300, 200, 200); return k.toDataURL('image/png') }, color)).split(',')[1], 'base64')

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 1280, height: 720 }]) {
  await suite('asset03 hotspots', viewport, async (page, t) => {
    const { d, consoleNav, shot } = helpers(page, t, viewport)
    const content = () => page.locator('.seller-console-content')
    const tags = async () => JSON.parse(await page.evaluate(k => sessionStorage.getItem(k), WS_KEY) ?? '{}').sceneTags?.[SCENE]?.tags ?? []
    const coverage = async () => (await page.locator('[data-pin-coverage]').innerText()).trim()
    const openEditor = async () => { await t.section('08 Seller Console'); await d.settle(500); await consoleNav('Content'); await page.getByRole('button', { name: new RegExp(`\\(${SCENE}\\)`) }).click(); await d.settle(500) }
    const upload = async color => { await page.locator('input[type="file"]').first().setInputFiles({ name: `scene-${color.slice(1)}.png`, mimeType: 'image/png', buffer: await pngOf(page, color) }); await d.settle(900) }
    await t.open(); await openEditor()

    // ---- the editor before anything is placed ----
    const n = (await page.locator('li[data-tag-id]').count())
    t.ck('the dataset Scene starts unpositioned: "0 of N tags positioned", every tag Unpositioned (nothing invented)', n > 0 && (await coverage()) === `0 of ${n} tag${n === 1 ? '' : 's'} positioned` && (await page.locator('li[data-pin-status="unpositioned"]').count()) === n, await coverage())
    await upload('#5a7d9a')
    const img = page.locator('[data-pin-editor] img')
    t.ck('the Seller’s own photo replaces the supplied one in the editor', /^data:image\/jpeg/.test((await img.getAttribute('src')) ?? ''))
    await img.scrollIntoViewIfNeeded()
    const b = await img.boundingBox()
    t.ck('the editor shows the photo at its own aspect ratio (600 x 900)', Math.abs(b.width / b.height - 600 / 900) < 0.01, b)

    // ---- place tag 1 by clicking the photo (the first unpositioned tag is selected) ----
    await page.mouse.click(b.x + b.width * 0.3, b.y + b.height * 0.6); await d.settle(300)
    let t1 = (await tags())[0]
    t.ck('click: tag 1 stores normalized coordinates of the click (0..1) and the photo revision', Math.abs(t1.x - 0.3) < 0.01 && Math.abs(t1.y - 0.6) < 0.01 && /^[0-9a-f]{16}$/.test(t1.rev), t1)
    t.eq('coverage reads 1 of N positioned', await coverage(), `1 of ${n} tag${n === 1 ? '' : 's'} positioned`)
    const pin = page.locator(`[data-pin="${t1.id}"]`)
    const pb = await pin.boundingBox()
    t.ck('the editor pin is centred on the click', Math.abs(pb.x + pb.width / 2 - (b.x + b.width * 0.3)) < 2 && Math.abs(pb.y + pb.height / 2 - (b.y + b.height * 0.6)) < 2, pb)
    t.ck('after placing, the next unpositioned tag is selected (fast placement)', n === 1 || (await page.locator('li[data-tag-id].border-brand').getAttribute('data-tag-id')) !== t1.id)
    // ---- keyboard: nudge and clear ----
    await pin.focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Shift+ArrowUp'); await d.settle(250)
    t1 = (await tags())[0]
    t.ck('keyboard: two ArrowRight (+0.01 each) and Shift+ArrowUp (-0.05) move the pin', Math.abs(t1.x - 0.32) < 0.011 && Math.abs(t1.y - 0.55) < 0.011, t1)
    await page.keyboard.press('Delete'); await d.settle(250)
    t.ck('keyboard: Delete clears the position; the tag stays listed', !('x' in (await tags())[0]) && (await page.locator('li[data-tag-id]').count()) === n && (await page.locator(`li[data-tag-id="${t1.id}"]`).getAttribute('data-pin-status')) === 'unpositioned')
    await page.getByRole('button', { name: 'Select tag 1 to place' }).click()
    await img.scrollIntoViewIfNeeded(); const b2 = await img.boundingBox()
    await page.mouse.click(b2.x + b2.width * 0.25, b2.y + b2.height * 0.4); await d.settle(300)
    t1 = (await tags())[0]
    t.ck('a selected tag is placed again where the photo is clicked', Math.abs(t1.x - 0.25) < 0.01 && Math.abs(t1.y - 0.4) < 0.01, t1)
    await shot('editor-placed')

    // ---- the Buyer sees it at the same place of the photo, at several widths ----
    const measure = async label => {
      const frame = page.locator('.buyer-public [data-scene-frame]')
      const fi = await frame.locator('img').boundingBox(), area = await frame.locator('xpath=../..').boundingBox()
      const dot = await page.locator('.buyer-public [data-hotspot="1"]').boundingBox()
      t.ck(`${label}: the photo is whole inside the media area (contain, never cropped)`, fi.x >= area.x - 1 && fi.y >= area.y - 1 && fi.x + fi.width <= area.x + area.width + 1 && fi.y + fi.height <= area.y + area.height + 1 && Math.abs(fi.width / fi.height - 600 / 900) < 0.01, { fi, area })
      t.ck(`${label}: hotspot 1 sits at the stored normalized position of the photo frame`, dot && Math.abs((dot.x + dot.width / 2 - fi.x) / fi.width - t1.x) < 0.01 && Math.abs((dot.y + dot.height / 2 - fi.y) / fi.height - t1.y) < 0.01, { dot, fi, t1 })
    }
    await t.open(`?surface=web&view=scene&seller=DS-01&scene=${SCENE}`); await d.settle(900)
    t.eq('Buyer: exactly one hotspot (only the positioned tag)', await page.locator('.buyer-public [data-hotspot]').count(), 1)
    t.eq('Buyer: every tagged Product is still listed', await page.getByRole('list', { name: 'Products in this Scene' }).getByRole('listitem').count(), n)
    t.ck('Buyer: no "listed below" note once a tag is placed', (await page.locator('.buyer-public [data-scene-frame]').locator('xpath=../..').getByRole('status').count()) === 0)
    await measure(`Buyer ${viewport.width}x${viewport.height}`)
    await shot('buyer-hotspot')
    for (const other of [{ width: 1100, height: 700 }, { width: 360, height: 640 }]) { await page.setViewportSize(other); await d.settle(400); await measure(`Buyer resized to ${other.width}x${other.height}`) }
    await page.setViewportSize(viewport); await d.settle(300)
    await page.locator('.buyer-public [data-hotspot="1"]').click(); await d.settle(300)
    t.ck('Buyer: the hotspot selects its Product (preview shows)', (await page.getByRole('region', { name: 'Product preview' }).count()) === 1)

    // ---- a new photo revision: kept, needs review, hidden from Buyers ----
    await t.open(); await openEditor()
    const rev1 = (await tags())[0].rev
    await upload('#9a5a5a')
    const after = (await tags())[0]
    t.ck('new photo: the old coordinates and revision are kept', after.x === t1.x && after.y === t1.y && after.rev === rev1)
    t.ck('new photo: tag 1 is "Needs review" and counted so', (await page.locator(`li[data-tag-id="${t1.id}"]`).getAttribute('data-pin-status')) === 'needs-review' && /0 of \d+ tags? positioned · 1 needs review/.test(await coverage()), await coverage())
    t.eq('new photo: the editor draws the pin as needs review', await page.locator(`[data-pin="${t1.id}"]`).getAttribute('data-pin-status'), 'needs-review')
    await shot('editor-review')
    await t.open(`?surface=web&view=scene&seller=DS-01&scene=${SCENE}`); await d.settle(900)
    t.eq('Buyer: a needs-review pin is not drawn', await page.locator('.buyer-public [data-hotspot]').count(), 0)
    t.eq('Buyer: its Product stays listed', await page.getByRole('list', { name: 'Products in this Scene' }).getByRole('listitem').count(), n)
    // ---- confirm: shown again on the new revision ----
    await t.open(); await openEditor()
    await page.getByRole('button', { name: 'Confirm position of tag 1' }).click(); await d.settle(300)
    const confirmed = (await tags())[0]
    t.ck('Confirm binds the kept position to the new revision', confirmed.rev !== rev1 && confirmed.x === t1.x && (await coverage()).startsWith('1 of'))
    await t.open(`?surface=web&view=scene&seller=DS-01&scene=${SCENE}`); await d.settle(900)
    t.eq('Buyer: the confirmed pin is drawn again', await page.locator('.buyer-public [data-hotspot]').count(), 1)
    await measure('Buyer after confirm')
    t.ck('no horizontal page overflow', await page.evaluate(() => { const m = document.querySelector('main.app-main'); return !m || m.scrollWidth <= m.clientWidth + 1 }))
    void content
  })
}
