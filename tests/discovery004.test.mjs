// DISCOVERY-004 (FR-028), Batch 25L part 2 of PROTO-AUTONOMOUS-008: Nearby configuration.
//   The permanently expanded Nearby configuration is gone. Nearby starts from the signed-in Buyer's saved discovery area; a compact, slightly transparent three-dot
//   control in the Nearby header (never scrolled away, 44 px target) opens an on-demand panel: area select, Apply (closes the panel and refreshes the results at
//   once), Reset to the saved area, Close. A Guest has no saved area and gets a location-selection state; their choice is for the session and mutates no account state.
// REAL app, marketplace dataset (tests/suites.json), 1440x900 and 390x844. Expected values come from the data module (nearbyAt) and the generated JSON.
import { suite } from './harness.mjs'
import { mkdirSync } from 'node:fs'
import { cat, WS_KEY } from './sim-helpers.mjs'
import { DEFAULT_SNAPSHOT, discoveryAreas, nearbyAt } from '../src/demo-data/index.ts'

const OUT = process.env.TEST_EVIDENCE || 'tests/results/evidence/discovery004'
mkdirSync(OUT, { recursive: true })
const at = DEFAULT_SNAPSHOT
const sceneByLabel = Object.fromEntries(cat.scenes.map(s => [`${s.title}, by ${s.seller}`, s.scene_id]))
const savedAreaOf = { 'BY-01': 'Bole', 'BY-02': 'Kazanchis', 'BY-04': 'Central Hawassa', 'BY-10': 'Central Gondar' }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const w = viewport.width
  await suite('discovery004', viewport, async (page, t) => {
    const settle = ms => t.settle(ms ?? 350)
    const frame = () => page.locator('.phone-frame')
    const account = async id => { await page.getByLabel('Buyer account (prototype)').selectOption(id); await settle(700) }
    const tab = async name => { await page.getByRole('tab', { name, exact: true }).click(); await settle(400) }
    const home = async () => { await page.getByRole('button', { name: 'Home', exact: true }).last().click(); await settle(400) }
    const control = () => page.getByRole('button', { name: 'Nearby settings' })
    const config = () => page.locator('[data-nearby-config]')
    const header = () => page.locator('[data-nearby-header]')
    const scroller = () => page.locator('#home-channel-panel > div.overflow-y-auto')
    const articles = () => page.locator('#home-channel-panel article')
    const sceneIds = async () => (await articles().evaluateAll(els => els.map(e => e.getAttribute('aria-label')))).map(l => sceneByLabel[l])
    const select = () => config().locator('select')
    const open = async () => { await control().click(); await settle(250) }
    const apply = async area => { await open(); await select().selectOption({ value: area }); await config().getByRole('button', { name: 'Apply' }).click(); await settle(350) }
    const summary = () => header().locator('p').innerText()
    const store = () => page.evaluate(k => JSON.parse(sessionStorage.getItem(k) ?? '{}'), WS_KEY)
    const slice = async b => (await store()).buyers?.[`marketplace|mvp|${b}`] ?? {}
    const raw = () => page.evaluate(() => JSON.stringify([Object.entries(sessionStorage).sort(), Object.entries(localStorage).sort()]))
    const first = ids => ids.slice(0, 12)

    await t.open(); await t.section('Mobile — Buyer')
    await page.getByRole('button', { name: 'Explore as guest' }).click(); await settle(400)

    // =========================== GUEST: location-selection state ===========================
    await tab('Nearby')
    const before = await raw()
    t.eq('Guest: Nearby shows no Scenes until an area is chosen', await articles().count(), 0)
    t.ck('Guest: the header and the empty state ask for an area (no saved area is assumed)', /Choose an area to see Scenes from Sellers near it/.test(await summary()) && (await page.getByRole('button', { name: 'Choose area' }).count()) === 1)
    t.eq('Guest: nothing is permanently expanded (no area chips, no panel)', (await page.locator('#home-channel-panel [aria-pressed]').count()) + (await config().count()), 0)
    await page.screenshot({ path: `${OUT}/guest-select-${w}.png` })
    await page.getByRole('button', { name: 'Choose area' }).click(); await settle(250)
    t.ck('Guest: "Choose area" opens the configuration with an empty selection and Apply disabled', (await config().count()) === 1 && (await select().inputValue()) === '' && await config().getByRole('button', { name: 'Apply' }).isDisabled())
    t.eq('Guest: Reset is "Clear area" and disabled while nothing is chosen', await config().getByRole('button', { name: 'Clear area' }).isDisabled(), true)
    const options = await select().locator('option').allInnerTexts()
    t.ck('the area list is exactly the existing demo proximity areas (no invented place)', same(options.filter(o => o !== 'Choose an area').sort(), [...discoveryAreas()].sort()), options)
    await select().selectOption({ value: 'Bole' })
    await config().getByRole('button', { name: 'Apply' }).click(); await settle(350)
    t.eq('Guest: Apply closes the panel automatically', await config().count(), 0)
    t.ck('Guest: results refreshed at once to the Scenes near Bole, in the data\'s order', same(first(await sceneIds()), first(nearbyAt('Bole', at))) && (await articles().count()) > 0, { got: first(await sceneIds()), want: first(nearbyAt('Bole', at)) })
    t.eq('Guest: the header names the chosen area without claiming it is saved', await summary(), 'Sellers near Bole.')
    t.eq('Guest: choosing an area mutated no account or browser state (sessionStorage and localStorage byte-identical)', await raw(), before)
    await page.screenshot({ path: `${OUT}/guest-bole-${w}.png` })
    await open(); await config().getByRole('button', { name: 'Clear area' }).click(); await settle(300)
    t.ck('Guest: Clear area returns to the location-selection state and closes the panel', (await articles().count()) === 0 && (await config().count()) === 0 && /Choose an area/.test(await summary()))
    t.eq('Guest: still no state written', await raw(), before)

    // =========================== SIGNED IN: default = saved discovery area ===========================
    for (const [b, area] of Object.entries(savedAreaOf)) {
      await account(b); await home(); await tab('Nearby')
      t.eq(`${b}: Nearby starts from the saved discovery area (${area})`, await summary(), `Sellers near ${area}, your saved discovery area.`)
      t.ck(`${b}: the results are the Scenes near ${area} in the data's proximity order`, same(first(await sceneIds()), first(nearbyAt(area, at))), { got: first(await sceneIds()).slice(0, 3), want: first(nearbyAt(area, at)).slice(0, 3) })
      t.eq(`${b}: the configuration is closed by default`, await config().count(), 0)
    }
    t.ck('Eden (Gondar, no Seller there) gets an honest empty state, not another city\'s Sellers', await (async () => { await account('BY-10'); await home(); await tab('Nearby'); return (await articles().count()) === 0 && /No Scenes from Sellers near Central Gondar yet/.test(await frame().innerText()) })())
    await page.screenshot({ path: `${OUT}/empty-gondar-${w}.png` })

    // =========================== APPLY / RESET / CLOSE (Maya) ===========================
    await account('BY-01'); await home(); await tab('Nearby')
    const bole = first(await sceneIds())
    await open()
    t.eq('opening: the select starts from the area Nearby uses now (Bole)', await select().inputValue(), 'Bole')
    t.ck('the saved area is marked in the list', (await select().locator('option:checked').innerText()).includes('(saved)'))
    t.ck('Maya\'s own city\'s areas come first in the list', (await select().locator('option').first().getAttribute('value')) === discoveryAreas('Addis Ababa')[0])
    await page.screenshot({ path: `${OUT}/panel-open-${w}.png` })
    // Close: nothing applied
    await select().selectOption({ value: 'Central Hawassa' })
    await config().getByRole('button', { name: 'Close', exact: true }).click(); await settle(250)
    t.ck('Close discards the draft: panel closed, same area, same results', (await config().count()) === 0 && same(first(await sceneIds()), bole) && (await summary()).includes('Bole'))
    await open(); t.eq('reopening starts from the applied area again, not the abandoned draft', await select().inputValue(), 'Bole')
    await page.keyboard.press('Escape'); await settle(250)
    t.eq('Escape also closes the panel', await config().count(), 0)
    // Apply another area
    await apply('Central Hawassa')
    t.eq('Apply closes the panel automatically', await config().count(), 0)
    const hawassa = first(nearbyAt('Central Hawassa', at))
    t.ck('Apply refreshes the results immediately to the Scenes near Central Hawassa', same(first(await sceneIds()), hawassa) && !same(hawassa, bole), { got: first(await sceneIds()).slice(0, 3), want: hawassa.slice(0, 3) })
    t.eq('the header says it is a chosen area, not the saved one', await summary(), 'Sellers near Central Hawassa.')
    t.eq('the choice is stored for Maya only', (await slice('BY-01')).area, 'Central Hawassa')
    t.ck('no other account was touched', (await slice('BY-02')).area === undefined && (await slice('BY-04')).area === undefined)
    await account('BY-02'); await home(); await tab('Nearby')
    t.eq('another account starts from its own saved area (no leakage)', await summary(), 'Sellers near Kazanchis, your saved discovery area.')
    await account('BY-01'); await home(); await tab('Nearby')
    t.eq('back as Maya the applied area persists for the account', await summary(), 'Sellers near Central Hawassa.')
    // Reset
    await open()
    t.eq('Reset to saved area is enabled once a different area is applied', await config().getByRole('button', { name: 'Reset to saved area' }).isEnabled(), true)
    await config().getByRole('button', { name: 'Reset to saved area' }).click(); await settle(350)
    t.ck('Reset returns to the saved area, closes the panel and refreshes the results at once', (await config().count()) === 0 && same(first(await sceneIds()), bole) && /Bole, your saved discovery area/.test(await summary()))
    t.eq('Reset removes the stored choice (the saved area is the default again)', (await slice('BY-01')).area, undefined)
    await open()
    t.eq('with the saved area in use Reset is disabled', await config().getByRole('button', { name: 'Reset to saved area' }).isDisabled(), true)
    // Applying the saved area itself stores nothing
    await select().selectOption({ value: 'Bole' }); await config().getByRole('button', { name: 'Apply' }).click(); await settle(300)
    t.eq('applying the saved area stores no override', (await slice('BY-01')).area, undefined)
    await page.screenshot({ path: `${OUT}/maya-bole-${w}.png` })

    // =========================== GEOMETRY ===========================
    const f = await frame().boundingBox()
    const h = await header().boundingBox(), c = await control().boundingBox()
    t.ck('the three-dot control is a 44 px touch target', c.width >= 44 && c.height >= 44, c)
    t.ck('the control sits at the right of the Nearby header, inside the frame', c.x + c.width <= f.x + f.width + 0.5 && c.x >= f.x && c.y >= h.y - 0.5 && c.y + c.height <= h.y + h.height + 0.5 && c.x > f.x + f.width / 2, { c, h, f })
    const firstArticle = await articles().first().boundingBox()
    t.ck('the header and its control overlap no content: the first Scene starts below the header', firstArticle.y >= h.y + h.height - 0.5, { firstArticle, h })
    t.ck('no horizontal overflow in the Nearby panel or the header', await page.locator('#home-channel-panel').evaluate(e => [e, ...e.querySelectorAll('[data-nearby-header], div.overflow-y-auto')].every(x => x.scrollWidth <= x.clientWidth + 1)))
    t.ck('the control is slightly transparent (the visible pill is translucent, not opaque)', await control().locator('span').first().evaluate(e => { const s = getComputedStyle(e); return parseFloat(s.opacity) < 1 && s.backgroundColor !== 'rgba(0, 0, 0, 0)' }))
    // reachable while scrolling
    await scroller().evaluate(e => { e.scrollTop = e.scrollHeight })
    await settle(300)
    const top = await scroller().evaluate(e => e.scrollTop)
    const c2 = await control().boundingBox(), h2 = await header().boundingBox()
    t.ck('after scrolling the feed to the end the header and control have not moved (reachable while scrolling)', top > 300 && Math.abs(c2.y - c.y) < 1 && Math.abs(h2.y - h.y) < 1, { top, c, c2 })
    await open()
    t.eq('the control still opens the panel from the bottom of the feed', await config().count(), 1)
    const p = await config().boundingBox()
    t.ck('the open panel sits inside the phone frame, below the header', p.x >= f.x && p.x + p.width <= f.x + f.width && p.y >= h.y + h.height - 1 && p.y + p.height <= f.y + f.height, { p, f })
    t.ck('the panel\'s controls are 44 px targets', await config().evaluate(e => [...e.querySelectorAll('select, button')].every(x => x.getBoundingClientRect().height >= 44)))
    await page.screenshot({ path: `${OUT}/panel-scrolled-${w}.png` })
    await page.keyboard.press('Escape'); await settle(200)

    // =========================== other channels unchanged ===========================
    await tab('For You')
    t.eq('the Nearby header exists only on Nearby', await header().count(), 0)
    await tab('Following')
    t.eq('and not on Following', await header().count(), 0)
  })
}
