// PROTO-STABILIZATION-001 Batch S5 through the REAL app on the marketplace dataset (Seller DS-01, clean checkout: founder photos 404).
// STORY-01 (FR-036): hours+minutes duration; 0 / 24 h 1 min / 1.5 rejected inline; 6 h 30 min (390) and 24 h (1440) published with an expiry preview;
//   countdown and expiry on the shared prototype clock; near-expiry minute steps; reload keeps it; expiry ends it for the Buyer; a draft's expiry counts
//   from its actual publication; a live duration change cannot pass 24 h from publication, cannot go below the elapsed time, and an expired Story has none.
// SCENE-FIX-01 (FR-037): create draft, photo, tags, save, leave, reopen, add (click + keyboard), select/move, remove, remove all, re-add; MEASURED pin
//   centres vs stored coordinates after reopen, reload, resize and photo replace; Product unpublish keeps numbers; no duplicate Scene on a double save;
//   zero tags cannot publish; the dataset Scene path (Seller photo, click + keyboard placement, reopen hint).
// SCENE-FIX-02 (FR-038): Create new Product from the Scene editor opens the SAME Product editor; Back returns to the exact unsaved Scene (caption, photo,
//   tags, chosen Product); a draft Product is reported as not taggable; a published in-stock one is preselected; nothing is published implicitly;
//   works from a dataset Scene too.
// STAB-004: export, Reset, import with a reject report first, backup download, positions restored.
import { suite, DATASET } from './harness.mjs'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const EV = process.env.EVIDENCE_DIR
const OUT = process.env.TEST_EVIDENCE || 'tests/results/evidence/stab-s5'
mkdirSync(OUT, { recursive: true })
const WS = 'adulis.seller-workspace.v1:marketplace'
function png(w, h, tint) {
  const T = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
  const crc = b => { let c = 0xffffffff; for (const x of b) c = T[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
  const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2
  const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = x % 256; raw[o + 1] = y % 256; raw[o + 2] = tint }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
const WIDE = `${OUT}/wide.png`, TALL = `${OUT}/tall.png`
writeFileSync(WIDE, png(600, 400, 120)); writeFileSync(TALL, png(400, 600, 30))

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const phone = viewport.width <= 640
  await suite('stab-s5', viewport, async (page, t) => {
    const settle = ms => t.settle(ms ?? 300)
    const shot = async name => { if (EV) await page.screenshot({ path: `${EV}/${name}-${viewport.width}x${viewport.height}.png` }) }
    const content = () => page.locator('.seller-console-content')
    const nav = async name => {
      if (phone) { await page.getByRole('button', { name: 'Open Seller Console navigation' }).click(); await settle() }
      await page.locator('.seller-console-sidebar').getByRole('button', { name: new RegExp('^' + name) }).first().click(); await settle(450)
    }
    const tab = async name => { await page.getByRole('tab', { name }).click(); await settle() }
    const toContent = async (which = 'Scenes') => { await t.section('08 Seller Console'); await settle(450); await nav('Content'); await tab(which) }
    const ws = () => page.evaluate(k => JSON.parse(sessionStorage.getItem(k) ?? '{}'), WS)
    const editor = () => page.locator('[data-scene-editor]:visible')
    const tagSelect = () => editor().getByLabel('Product to tag')
    const rows = () => editor().locator('li[data-tag-id]').evaluateAll(r => r.map(x => ({ id: x.getAttribute('data-tag-id'), n: x.querySelector('[data-tag-number]').textContent.trim(), text: x.innerText })))
    // Every pin's rendered centre minus where its stored coordinate says it should be, inside the rendered photo box (scale 100 = percent, 1 = normalized).
    const pinError = scale => page.evaluate(sc => {
      const box = document.querySelector('[data-scene-editor]:not([hidden]) [data-pin-editor] img').getBoundingClientRect()
      return [...document.querySelectorAll('[data-scene-editor]:not([hidden]) [data-pin-editor] [data-pin]')].map(p => {
        const r = p.getBoundingClientRect(), x = Number(p.getAttribute('data-x')) / sc, y = Number(p.getAttribute('data-y')) / sc
        return { id: p.getAttribute('data-pin'), dx: Math.abs(r.left + r.width / 2 - (box.left + box.width * x)), dy: Math.abs(r.top + r.height / 2 - (box.top + box.height * y)), w: box.width }
      })
    }, scale)
    const maxErr = list => Math.max(0, ...list.map(p => Math.max(p.dx, p.dy)))
    const clickPhoto = async (fx, fy) => { const img = editor().locator('[data-pin-editor] img'); await img.scrollIntoViewIfNeeded(); const b = await img.boundingBox(); await page.mouse.click(b.x + b.width * fx, b.y + b.height * fy); await settle(200); return b }
    const optionFor = async re => (await tagSelect().locator('option').allInnerTexts()).find(l => re.test(l))
    const choose = async re => tagSelect().selectOption({ label: await optionFor(re) })

    t.ck('this suite runs on the marketplace dataset', DATASET === 'marketplace', DATASET)
    await t.open(); await settle()

    // ======================= STORY-01 =======================
    await toContent('Stories')
    t.ck('the prototype clock shows Market time (27 Nov 2026, 10:00 EAT at the start)', /27 Nov 2026, 10:00 EAT/.test(await page.locator('[data-story-clock]').innerText()))
    const newStory = async (text, h, m) => {
      await content().getByRole('button', { name: 'Create Story' }).click(); await settle()
      await page.locator('input[type=file]').setInputFiles(WIDE); await settle(600)
      await page.getByLabel(/Photo description/).fill('Story photo'); await page.getByLabel('Text').fill(text)
      await page.getByLabel('Hours').fill(h); await page.getByLabel('Minutes').fill(m); await settle(150)
    }
    await newStory('Half-day story', '0', '0')
    const durError = async () => (await page.locator('#story-duration-hours-help').count()) ? page.locator('#story-duration-hours-help').innerText() : ''
    t.ck('0 h 0 min shows the inline error "at least 1 minute"', /at least 1 minute/.test(await durError()), await durError())
    await page.getByRole('button', { name: 'Publish Story' }).click(); await settle()
    t.ck('...and Publish is refused (error summary, nothing stored)', /at least 1 minute/.test(await page.locator('[role=alert]').first().innerText()) && Object.keys((await ws()).stories ?? {}).length === 0)
    await page.getByLabel('Hours').fill('24'); await page.getByLabel('Minutes').fill('1'); await settle(100)
    t.ck('24 h 1 min (1441) is rejected: "at most 24 hours"', /at most 24 hours/.test(await durError()))
    await page.getByLabel('Hours').fill('1.5'); await page.getByLabel('Minutes').fill(''); await settle(100)
    t.ck('1.5 hours (not whole) is rejected', /whole numbers/.test(await durError()))
    await page.getByLabel('Hours').fill('-2'); await settle(100)
    t.ck('a negative value is rejected', /whole numbers/.test(await durError()))
    await page.getByLabel('Hours').fill('6'); await page.getByLabel('Minutes').fill('30'); await settle(100)
    t.ck('6 h 30 min previews the expiry: 27 Nov 2026, 16:30 EAT', /Live for 6 h 30 min\. Published now \(27 Nov 2026, 10:00 EAT\), it would expire 27 Nov 2026, 16:30 EAT/.test(await page.locator('[data-expiry-preview]').innerText()), await page.locator('[data-expiry-preview]').innerText())
    const hrs = await page.getByLabel('Hours').boundingBox(), mins = await page.getByLabel('Minutes').boundingBox()
    t.ck(`hours and minutes fields are at least 40 px tall and inside the viewport (${hrs.height}, ${mins.height})`, hrs.height >= 40 && mins.height >= 40 && mins.x + mins.width <= viewport.width)
    await shot('01-story-duration')
    await page.getByRole('button', { name: 'Publish Story' }).click(); await settle(400)
    let stories = (await ws()).stories
    let s390 = Object.values(stories).find(s => s.text === 'Half-day story')
    t.ck('published: stores the exact duration (390) and the publication time on the clock (0)', s390?.durationMinutes === 390 && s390?.publishedAt === 0 && s390?.status === 'published', s390)
    const row = text => content().locator('li[data-story-id]').filter({ hasText: text })
    t.ck('the list shows "6 h 30 min left" and "expires 27 Nov 2026, 16:30 EAT"', /6 h 30 min left/.test(await row('Half-day story').innerText()) && /expires 27 Nov 2026, 16:30 EAT/.test(await row('Half-day story').innerText()), await row('Half-day story').innerText())
    await newStory('Full-day story', '24', '0')
    await page.getByRole('button', { name: 'Publish Story' }).click(); await settle(400)
    t.ck('24 h exactly (1440) publishes: "24 h left", expires 28 Nov 2026, 10:00 EAT', /24 h left/.test(await row('Full-day story').innerText()) && /28 Nov 2026, 10:00 EAT/.test(await row('Full-day story').innerText()))
    // a draft: its expiry counts from the ACTUAL publication, not from when it was saved
    await newStory('Draft story', '1', '0')
    await page.getByRole('button', { name: 'Save draft' }).click(); await settle(400)
    for (let i = 0; i < 6; i++) await page.getByRole('button', { name: '+1 h', exact: true }).click()
    await settle(200)
    t.ck('after +6 h the 390-minute Story has 30 min left', /30 min left/.test(await row('Half-day story').innerText()) && /^(?![\s\S]*6 h 30 min left)/.test(await row('Half-day story').innerText()), await row('Half-day story').innerText())
    await page.getByRole('button', { name: '+1 min' }).click(); await settle(200)
    t.ck('near expiry: +1 min leaves 29 min (exact minute steps)', /29 min left/.test(await row('Half-day story').innerText()))
    t.ck('the draft still shows its full 1 h duration, counted from publication', /Duration 1 h, counted from publication/.test(await row('Draft story').innerText()))
    await page.reload({ waitUntil: 'networkidle' }); await settle(400)
    await toContent('Stories')
    t.ck('after reload: the clock (16:01 EAT) and "29 min left" are kept', /27 Nov 2026, 16:01 EAT/.test(await page.locator('[data-story-clock]').innerText()) && /29 min left/.test(await row('Half-day story').innerText()))
    await row('Draft story').getByRole('button', { name: /Edit draft/ }).click(); await settle()
    t.ck('the draft reopens with 1 h 0 min and previews expiry from now (17:01 EAT)', (await page.getByLabel('Hours').inputValue()) === '1' && (await page.getByLabel('Minutes').inputValue()) === '0' && /17:01 EAT/.test(await page.locator('[data-expiry-preview]').innerText()))
    await page.getByRole('button', { name: 'Publish Story' }).click(); await settle(400)
    t.ck('the draft published now has the full 1 h left (not reduced by the 6 h since it was saved)', /1 h left/.test(await row('Draft story').innerText()) && /expires 27 Nov 2026, 17:01 EAT/.test(await row('Draft story').innerText()), await row('Draft story').innerText())
    // live duration changes
    await row('Full-day story').getByRole('button', { name: 'Change duration' }).click(); await settle()
    const dur = page.locator('[data-change-duration]')
    await dur.getByLabel('Hours').fill('3'); await dur.getByLabel('Minutes').fill('0'); await settle(100)
    t.ck('a live Story cannot be shortened below the time already elapsed (6 h 1 min)', /already been live for 6 h 1 min/.test(await dur.innerText()), await dur.innerText())
    await dur.getByLabel('Hours').fill('24'); await dur.getByLabel('Minutes').fill('1'); await settle(100)
    t.ck('...nor extended past 24 h from its original publication', /at most 24 hours/.test(await dur.innerText()))
    await dur.getByLabel('Hours').fill('20'); await dur.getByLabel('Minutes').fill('0'); await settle(100)
    t.ck('20 h previews the new expiry from the original publication (28 Nov 2026, 06:00 EAT)', /28 Nov 2026, 06:00 EAT/.test(await dur.innerText()))
    await dur.getByRole('button', { name: 'Save duration' }).click(); await settle(300)
    t.ck('saved: 13 h 59 min left, publication time unchanged', /13 h 59 min left/.test(await row('Full-day story').innerText()) && Object.values((await ws()).stories).find(s => s.text === 'Full-day story').publishedAt === 0)
    await page.getByRole('button', { name: '+30 min' }).click(); await settle(300)
    t.ck('at 6 h 31 min the 390-minute Story is Expired and offers no duration change (no resurrection)', (await row('Half-day story').getAttribute('data-story-phase')) === 'expired' && (await row('Half-day story').getByRole('button', { name: 'Change duration' }).count()) === 0)
    s390 = Object.values((await ws()).stories).find(s => s.text === 'Half-day story')
    t.ck('the store marks it expired for good', s390.status === 'expired')
    await page.getByRole('button', { name: 'Reset clock' }).click(); await settle(300)
    t.ck('rewinding the clock does not bring the expired Story back', (await row('Half-day story').getAttribute('data-story-phase')) === 'expired')
    await page.getByRole('button', { name: '+1 h', exact: true }).click(); await settle(200)
    await shot('02-story-list')
    const sellerLeft = await row('Full-day story').innerText()
    if (!phone) {
      await t.section('Mobile — Buyer'); await settle(400)
      const guest = page.getByRole('button', { name: 'Explore as guest' }); if (await guest.count()) { await guest.click(); await settle(500) }
      const buttons = page.getByRole('list', { name: 'Seller Stories' }).getByRole('button')
      let seen = '', expiredShown = false
      for (let i = 0; i < await buttons.count() && !seen; i++) {
        await buttons.nth(i).click(); await settle(250)
        for (let k = 0; k < 6; k++) {
          const txt = await page.locator('[role=dialog]').innerText()
          if (/Half-day story/.test(txt)) expiredShown = true
          if (/Full-day story/.test(txt)) { seen = txt; break }
          const nx = page.getByRole('button', { name: 'Next' }); if (await nx.count()) await nx.click(); else break
        }
        await page.getByRole('button', { name: 'Close story' }).click(); await settle(150)
      }
      t.ck('the Buyer viewer shows the live Story with the same countdown as the Seller (12 h 29 min left after the rewind and +1 h)', /12 h 29 min left/.test(seen) && /12 h 29 min left/.test(sellerLeft), seen.slice(0, 200))
      t.ck('...and never the expired one', !expiredShown)
    }

    // ======================= SCENE-FIX-01: authored draft =======================
    await toContent('Scenes')
    await content().getByRole('button', { name: 'Create Scene' }).click(); await settle()
    await page.locator('input[type=file]').setInputFiles(WIDE); await settle(700)
    await page.getByLabel(/Photo description/).fill('Wide test photo'); await page.getByLabel('Caption').fill('Founder repro scene')
    t.ck('zero tags: Publish is refused ("Tag at least one…")', await (async () => { await page.getByRole('button', { name: 'Publish Scene' }).click(); await settle(200); return /Tag at least one of your Products/.test(await content().innerText()) })())
    await choose(/^Olive linen midi dress/); await editor().getByRole('button', { name: 'Place at centre' }).click(); await settle(150)
    await choose(/^Ivory ribbed knit top/); await editor().getByRole('button', { name: 'Place at centre' }).click(); await settle(150)
    let pins = await pinError(100)
    const centres = await editor().locator('[data-pin-editor] [data-pin]').evaluateAll(b => b.map(x => { const r = x.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }))
    t.ck('a second "Place at centre" does not stack on the first pin (centres > 20 px apart)', centres.length === 2 && Math.hypot(centres[0][0] - centres[1][0], centres[0][1] - centres[1][1]) > 20, centres)
    t.ck('keyboard placement focuses the new pin so the arrow keys move it', (await page.evaluate(() => document.activeElement?.getAttribute('data-pin'))) === 'T2')
    await page.keyboard.press('ArrowDown'); await settle(100)
    t.ck('ArrowDown moves the focused pin 2 % down', Number(await editor().locator('[data-pin="T2"]').getAttribute('data-y')) === 52)
    const before = (await ws()).scenes ? Object.keys((await ws()).scenes).length : 0
    await editor().getByRole('button', { name: 'Save draft' }).dblclick(); await settle(400)
    const after = Object.keys((await ws()).scenes ?? {})
    t.ck('a double click on Save draft creates exactly one Scene (no duplicate)', after.length === before + 1, after)
    const sceneId = after.at(-1)
    await editor().getByRole('button', { name: /Back to Scenes/ }).click(); await settle()
    await nav('Products'); await nav('Content'); await tab('Scenes')
    await content().getByRole('button', { name: /Founder repro scene/ }).click(); await settle(400)
    t.eq('reopened draft keeps both tags in order', (await rows()).map(r => `${r.n}:${r.id}`).join(' '), '1:T1 2:T2')
    pins = await pinError(100)
    t.ck(`after reopen every pin is drawn at its stored coordinate (max error ${maxErr(pins).toFixed(2)} px)`, pins.length === 2 && maxErr(pins) <= 1.5, pins)
    await clickPhoto(0.4, 0.9)
    t.ck('clicking the photo with nothing chosen explains what to do (it used to do nothing)', /Choose a Product in “Product to tag”, or select a hotspot/.test(await editor().innerText()))
    await choose(/^Black wide-leg trousers/)
    const b = await clickPhoto(0.2, 0.8)
    let st = (await ws()).scenes // not saved yet: read the rendered pin
    const t3 = await editor().locator('[data-pin="T3"]').boundingBox()
    t.ck('reopened draft: a click adds tag 3 under the pointer (±1.5 px)', !!t3 && Math.abs(t3.x + t3.width / 2 - (b.x + b.width * 0.2)) <= 1.5 && Math.abs(t3.y + t3.height / 2 - (b.y + b.height * 0.8)) <= 1.5, { t3, b })
    const t3x = Number(await editor().locator('[data-pin="T3"]').getAttribute('data-x')), t3y = Number(await editor().locator('[data-pin="T3"]').getAttribute('data-y'))
    t.ck('...stored with sub-percent precision (20 %, 80 %)', Math.abs(t3x - 20) <= 0.5 && Math.abs(t3y - 80) <= 0.5 && (t3x % 1 !== 0 || t3y % 1 !== 0 || t3x === 20), { t3x, t3y })
    await editor().getByRole('button', { name: 'Select hotspot 1 to move' }).click(); await settle(150)
    t.ck('Select on a row selects the hotspot and focuses its pin', (await page.evaluate(() => document.activeElement?.getAttribute('data-pin'))) === 'T1' && (await editor().locator('[data-pin="T1"]').getAttribute('aria-pressed')) === 'true')
    await clickPhoto(0.7, 0.3)
    const m1 = [Number(await editor().locator('[data-pin="T1"]').getAttribute('data-x')), Number(await editor().locator('[data-pin="T1"]').getAttribute('data-y'))]
    t.ck('with a hotspot selected, a click moves it there (70 %, 30 %)', Math.abs(m1[0] - 70) <= 0.5 && Math.abs(m1[1] - 30) <= 0.5, m1)
    await editor().getByRole('button', { name: 'Remove tag 2' }).click(); await settle(150)
    t.eq('removing tag 2 compacts the numbers and keeps the ids', (await rows()).map(r => `${r.n}:${r.id}`).join(' '), '1:T1 2:T3')
    await editor().getByRole('button', { name: /Back to Scenes/ }).click(); await settle()
    t.ck('leaving with unsaved edits asks first (no silent loss)', await page.getByText('Leave without saving?').count() === 1)
    await page.getByRole('button', { name: 'Keep editing' }).click(); await settle()
    await editor().getByRole('button', { name: 'Save draft' }).click(); await settle(300)
    st = (await ws()).scenes[sceneId]
    t.ck('saved draft: tags T1, T3 with the moved coordinates; same Scene id', st.tags.map(x => x.id).join() === 'T1,T3' && Math.abs(st.tags[0].x - 70) <= 0.5 && st.status === 'draft', st.tags)
    await page.reload({ waitUntil: 'networkidle' }); await settle(400)
    await toContent('Scenes'); await content().getByRole('button', { name: /Founder repro scene/ }).click(); await settle(400)
    pins = await pinError(100)
    t.ck(`after reload the pins are drawn at their stored coordinates (max error ${maxErr(pins).toFixed(2)} px)`, pins.length === 2 && maxErr(pins) <= 1.5, pins)
    await page.setViewportSize({ width: phone ? 360 : 1100, height: viewport.height }); await settle(400)
    const pinsR = await pinError(100)
    t.ck(`after a resize the pins follow the photo (box ${pinsR[0]?.w.toFixed(0)} px, max error ${maxErr(pinsR).toFixed(2)} px)`, maxErr(pinsR) <= 1.5, pinsR)
    await page.setViewportSize(viewport); await settle(300)
    // remove all, re-add: numbering restarts at 1, ids never reused
    for (let i = 0; i < 2; i++) { await editor().getByRole('button', { name: /^Remove tag/ }).first().click(); await settle(100) }
    await choose(/^Sand tailored blazer/); await editor().getByRole('button', { name: 'Place at centre' }).click(); await settle(150)
    let r = await rows()
    t.ck('after removing every tag the next one is number 1 with a new id (T4)', r.length === 1 && r[0].n === '1' && r[0].id === 'T4', r)
    await choose(/^Olive linen midi dress/); await clickPhoto(0.25, 0.25)
    await choose(/^Ivory ribbed knit top/); await clickPhoto(0.75, 0.75)
    await editor().getByRole('button', { name: 'Save draft' }).click(); await settle(300)
    // photo replace: positions kept (normalized to the new box) and flagged for review
    await editor().locator('input[type=file]').setInputFiles(TALL); await settle(700)
    pins = await pinError(100)
    t.ck(`after the photo is replaced the pins keep their normalized place in the new box (max error ${maxErr(pins).toFixed(2)} px)`, pins.length === 3 && maxErr(pins) <= 1.5, pins)
    t.ck('...and each pin is marked needs review until confirmed or moved', (await editor().locator('[data-pin-editor] [data-pin][aria-label*="needs review"]').count()) === 3)
    await shot('03-scene-reopen-edit')
    await editor().getByRole('button', { name: 'Save draft' }).click(); await settle(300)
    await editor().getByRole('button', { name: /Back to Scenes/ }).click(); await settle()
    // Product unpublish: the tag keeps its number and is marked unavailable
    await nav('Products'); await content().getByRole('button', { name: /Olive linen midi dress/ }).first().click(); await settle(500)
    await content().getByRole('button', { name: 'Return to draft' }).click(); await settle(400)
    await nav('Content'); await tab('Scenes'); await content().getByRole('button', { name: /Founder repro scene/ }).click(); await settle(400)
    r = await rows()
    t.ck('a Product returned to draft keeps its tag number (2) and is shown "Unavailable now"', r[1]?.n === '2' && /Olive linen midi dress/.test(r[1].text) && /Unavailable now/.test(r[1].text) && r[2]?.n === '3', r)
    t.ck('...and the Buyer preview does not draw it', !/Olive linen midi dress/.test(await page.locator('aside[aria-label="Scene preview"]').innerText()))

    // ======================= SCENE-FIX-02 =======================
    await editor().getByLabel('Caption').fill('Founder repro scene, edited and unsaved')
    await choose(/^Black wide-leg trousers/)
    const trigger = editor().getByRole('button', { name: '+ Create new Product' })
    await trigger.click(); await settle(400)
    const pe = page.locator('[data-scene-create-product]')
    t.ck('Create new Product opens the shared Product editor ("Create Product", "Back to Scene") and hides the Scene', await pe.getByRole('heading', { name: 'Create Product' }).count() === 1 && await pe.getByRole('button', { name: '← Back to Scene' }).count() === 1 && (await page.locator('[data-scene-editor]:visible').count()) === 0)
    await pe.getByRole('button', { name: '← Back to Scene' }).click(); await settle(300)
    t.ck('Back (no changes) returns to the exact unsaved Scene: caption, chosen Product, tags', (await editor().getByLabel('Caption').inputValue()) === 'Founder repro scene, edited and unsaved' && /Black wide-leg trousers/.test(await tagSelect().locator('option:checked').innerText()) && (await rows()).length === 3)
    t.ck('...and focus returns to the Create new Product button', (await page.evaluate(() => document.activeElement?.hasAttribute('data-create-product'))) === true)
    await trigger.click(); await settle(400)
    await pe.getByLabel('Product name').fill('Scene draft product'); await pe.getByRole('button', { name: 'Save draft' }).click(); await settle(300)
    await pe.getByRole('button', { name: '← Back to Scene' }).click(); await settle(300)
    t.ck('a Product saved as a draft is reported as not taggable yet (nothing published for the Seller)', /“Scene draft product” is saved but cannot be tagged yet: it is a draft/.test(await editor().innerText()) && !(await tagSelect().locator('option').allInnerTexts()).some(o => /Scene draft product/.test(o)))
    const draftP = Object.values((await ws()).products).find(p => p.name === 'Scene draft product')
    t.ck('...it stays a draft in the store', draftP?.status === 'draft')
    await trigger.click(); await settle(400)
    await pe.getByLabel('Product name').fill('Scene new top'); await pe.getByLabel('Description').fill('A new top made for this Scene.')
    await pe.getByLabel('Category', { exact: true }).selectOption({ label: 'Fashion' }); await settle(150)
    await pe.getByLabel('Subcategory').selectOption({ label: 'Women’s Clothing' }); await settle(150)
    await pe.getByLabel('Type', { exact: true }).selectOption({ index: 1 }); await settle(500)
    await pe.locator('input[type=file]').first().setInputFiles(WIDE); await settle(700)
    await pe.getByLabel('Price (ETB)').fill('1500'); await pe.getByLabel('Available quantity').fill('4')
    await pe.locator('#pf-origin').click(); await pe.locator('#pf-origin').press('Enter'); await settle(150)
    await pe.getByRole('button', { name: 'Publish Product' }).click(); await settle(400)
    t.ck('the new Product publishes in the same editor', /· Published/.test(await pe.innerText()), (await pe.innerText()).slice(0, 300))
    await pe.getByRole('button', { name: '← Back to Scene' }).click(); await settle(300)
    t.ck('back in the Scene: the published in-stock Product is preselected in Product to tag', /Scene new top/.test(await tagSelect().locator('option:checked').innerText()) && /ready to tag/.test(await editor().innerText()))
    t.ck('...and the unsaved Scene edits are still there (caption, 3 tags, unsaved)', (await editor().getByLabel('Caption').inputValue()) === 'Founder repro scene, edited and unsaved' && (await rows()).length === 3 && /Unsaved changes/.test(await editor().innerText()))
    t.ck('...the Scene was not saved or published implicitly', (await ws()).scenes[sceneId].caption === 'Founder repro scene' && (await ws()).scenes[sceneId].status === 'draft')
    await shot('04-scene-create-product-return')
    await editor().getByRole('button', { name: /Back to Scenes/ }).click(); await settle(); await page.getByRole('button', { name: 'Discard changes' }).click(); await settle()

    // ======================= dataset Scene path (Seller photo) =======================
    await content().getByRole('button', { name: /\(DS-01-S01\)/ }).click(); await settle(500)
    t.ck('clean checkout: the supplied photo is missing and the tags stay listed', /Photo file missing on this computer/.test(await editor().innerText()))
    await editor().locator('input[type=file]').setInputFiles(WIDE); await settle(800)
    await clickPhoto(0.3, 0.3)
    t.ck('dataset Scene: the first unpositioned tag is placed where clicked', /1 of 3 tags positioned/.test(await editor().locator('[data-pin-coverage]').innerText()))
    await clickPhoto(0.6, 0.6); await clickPhoto(0.8, 0.2)
    await editor().getByRole('button', { name: /Back to Scenes/ }).click(); await settle()
    await content().getByRole('button', { name: /\(DS-01-S01\)/ }).click(); await settle(500)
    pins = await pinError(1)
    t.ck(`reopened dataset Scene: 3 pins drawn at their normalized coordinates (max error ${maxErr(pins).toFixed(2)} px)`, pins.length === 3 && maxErr(pins) <= 1.5, pins)
    await clickPhoto(0.5, 0.9)
    t.ck('reopened with every tag placed: a click explains that a tag must be selected first (it used to do nothing)', /Select a tag below \(Place or Move\), then click the photo/.test(await editor().innerText()))
    await editor().getByRole('button', { name: 'Clear position of tag 1' }).click(); await settle(150)
    await editor().getByRole('button', { name: /Place tag 1 at the centre/ }).click(); await settle(200)
    t.ck('keyboard path: Place at centre puts the pin at 0.5, 0.5 and focuses it', (await page.evaluate(() => document.activeElement?.getAttribute('data-pin'))) === 'T1' && (await editor().locator('[data-pin="T1"]').getAttribute('data-x')) === '0.5')
    await page.keyboard.press('ArrowLeft'); await settle(150)
    t.ck('...ArrowLeft moves it to 0.49', (await editor().locator('[data-pin="T1"]').getAttribute('data-x')) === '0.49')
    await editor().getByRole('button', { name: '+ Create new Product' }).click(); await settle(300)
    t.ck('Create new Product also works from a dataset Scene', await page.locator('[data-scene-create-product]').getByRole('heading', { name: 'Create Product' }).count() === 1)
    await page.locator('[data-scene-create-product]').getByRole('button', { name: '← Back to Scene' }).click(); await settle(300)
    t.ck('...and returns to the same dataset Scene', /3 of 3 tags positioned/.test(await editor().locator('[data-pin-coverage]').innerText()))
    await shot('05-dataset-scene')

    // ======================= STAB-004: export, reset, import =======================
    await editor().getByRole('button', { name: /Back to Scenes/ }).click(); await settle()
    const tool = page.locator('[data-hotspot-mapping]')
    t.ck('the mapping tool reports 3 of 144 tags positioned in 66 Scenes', /3 of 144 tags positioned in 66 Scenes/.test(await tool.locator('[data-mapping-coverage]').innerText()), await tool.locator('[data-mapping-coverage]').innerText())
    const [dl] = await Promise.all([page.waitForEvent('download'), tool.getByRole('button', { name: 'Export mappings' }).click()])
    const file = `${OUT}/export-${viewport.width}.json`; await dl.saveAs(file)
    const exported = JSON.parse(readFileSync(file, 'utf8'))
    const s01 = exported.scenes.find(s => s.scene_id === 'DS-01-S01')
    t.ck('the export is Adulis_Scene_Hotspot_Mappings.json with 66 Scenes; DS-01-S01 is bound to the Seller photo revision with 3 positions', dl.suggestedFilename() === 'Adulis_Scene_Hotspot_Mappings.json' && exported.scenes.length === 66 && s01.photo.source === 'seller-photo' && /^[0-9a-f]{16}$/.test(s01.photo.revision) && s01.tags.filter(x => x.position !== 'unpositioned').length === 3, s01)
    // a broken copy: one Scene with a foreign Product, out-of-range x and a duplicate tag id
    const broken = JSON.parse(JSON.stringify(exported))
    const s02 = broken.scenes.find(s => s.scene_id === 'DS-01-S02')
    s02.tags[0].product_id = 'DS-02-P01'
    broken.scenes.find(s => s.scene_id === 'DS-01-S01').tags[1].position = { x: 1.2, y: 0.5 }
    const brokenFile = `${OUT}/broken-${viewport.width}.json`; writeFileSync(brokenFile, JSON.stringify(broken))
    // Reset the session (the founder's pins are gone), then import
    await page.evaluate(k => sessionStorage.removeItem(k), WS); await page.reload({ waitUntil: 'networkidle' }); await settle(400)
    await toContent('Scenes')
    t.ck('after a reset the session has 0 positioned tags', /0 of 144 tags positioned/.test(await tool.locator('[data-mapping-coverage]').innerText()))
    await tool.locator('[data-mapping-import]').setInputFiles(brokenFile); await settle(300)
    const report = tool.locator('[data-mapping-report]')
    const codes = await report.locator('[data-reject-code]').evaluateAll(l => l.map(x => x.getAttribute('data-reject-code')))
    t.ck('a broken file shows a reject report BEFORE anything changes (ownership, bounds)', codes.includes('PRODUCT_OWNERSHIP') && codes.includes('COORD_BOUNDS') && /Nothing has changed yet/.test(await report.innerText()) && /0 of 144 tags positioned/.test(await tool.locator('[data-mapping-coverage]').innerText()), codes)
    t.ck('...the photo identity of DS-01-S01 is stale after the reset (Seller photo gone) and is rejected too', codes.includes('PHOTO_STALE'))
    await shot('06-mapping-reject-report')
    await report.getByRole('button', { name: 'Cancel' }).click(); await settle(200)
    // restore the Seller photo identity: re-import is bound to the exact photo, so the founder re-uploads the same photo first
    await content().getByRole('button', { name: /\(DS-01-S01\)/ }).click(); await settle(400)
    await editor().locator('input[type=file]').setInputFiles(WIDE); await settle(800)
    await editor().getByRole('button', { name: /Back to Scenes/ }).click(); await settle()
    await tool.locator('[data-mapping-import]').setInputFiles(file); await settle(300)
    t.ck('the clean export validates: 66 Scenes can be applied, 0 rejected', (await report.locator('[data-mapping-accepted]').getAttribute('data-mapping-accepted')) === '66' && (await report.locator('[data-mapping-rejected]').getAttribute('data-mapping-rejected')) === '0', await report.innerText())
    const [backup] = await Promise.all([page.waitForEvent('download'), report.getByRole('button', { name: /Back up current and apply 66 Scenes/ }).click()])
    t.ck('applying first downloads a backup of the current mapping', /^Adulis_Scene_Hotspot_Mappings\.backup-.*\.json$/.test(backup.suggestedFilename()), backup.suggestedFilename())
    await settle(300)
    t.ck('after import the 3 positions are back (3 of 144)', /3 of 144 tags positioned/.test(await tool.locator('[data-mapping-coverage]').innerText()))
    await content().getByRole('button', { name: /\(DS-01-S01\)/ }).click(); await settle(400)
    pins = await pinError(1)
    t.ck(`...drawn exactly where they were (max error ${maxErr(pins).toFixed(2)} px)`, pins.length === 3 && maxErr(pins) <= 1.5 && pins.some(p => p.id === 'T1'), pins)
    t.ck('no horizontal page overflow', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  })
}
