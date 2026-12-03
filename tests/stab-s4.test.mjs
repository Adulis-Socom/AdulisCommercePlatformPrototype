// PROTO-STABILIZATION-001 Batch S4 (SELLER-INFO-01 / FR-033, ORIGIN-01 / FR-034) through the REAL app on the marketplace dataset.
// ORIGIN-01: a dataset "No" Product shows the migrated Unknown origin; keyboard search ("ken", Enter) selects Kenya; Save; reload keeps it; the
// public Product page says "Made in Kenya" and NOT locally made; another Product set to Ethiopia (keyboard "eth") appears in Home Locally Made and
// under the Search "Locally made" filter; a new Product cannot be published without a country or explicit Unknown origin; the combobox geometry
// (44-48 px input, persistent label above, hint below, listbox inside the viewport, no page overflow).
// SELLER-INFO-01: Store setup starts from the canonical record (About = bio, registered fictional demo owner label, business type, contact on
// record); public pages show business type but never the owner name until the Seller shows it, and never the mobile number; the Companion
// profile shows the same public facts; a SUSPENDED Seller's Store setup is read-only.
import { suite, DATASET } from './harness.mjs'

const EV = process.env.EVIDENCE_DIR
const UNKNOWN_P = 'DS-01-P01', UNKNOWN_NAME = 'Olive linen midi dress' // source locally_made "No"
const LOCAL_P = 'DS-01-P02', LOCAL_NAME = 'Ivory ribbed knit top' // source "No", set to ET in this suite
const PHONE = '0911223344'

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  await suite('stab-s4', viewport, async (page, t) => {
    const phone = viewport.width <= 640
    const settle = ms => t.settle(ms ?? 350)
    const shot = async name => { if (EV) await page.screenshot({ path: `${EV}/${name}-${viewport.width}x${viewport.height}.png` }) }
    const box = loc => loc.evaluate(e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, h: r.height } })
    const content = () => page.locator('.seller-console-content')
    const consoleNav = async (label, seller) => {
      await t.section('08 Seller Console'); await settle(500)
      if (seller) { await page.getByRole('button', { name: /Switch Seller/ }).click(); await settle(300); await page.getByRole('menuitemradio', { name: new RegExp(seller) }).click(); await settle(500) }
      if (phone) { await page.getByRole('button', { name: 'Open Seller Console navigation' }).click(); await settle(300) }
      await page.locator('.seller-console-sidebar').getByRole('button', { name: new RegExp('^' + label) }).first().click(); await settle(500)
    }
    const toList = async () => { await consoleNav('Products'); const back = content().getByRole('button', { name: /Back to Products/ }); if (await back.count()) { await back.first().click(); await settle(400) } }
    const openProduct = async name => { await toList(); await content().getByRole('button', { name: new RegExp(name) }).first().click(); await settle(500) }
    const combo = () => page.locator('#pf-origin')
    const originValue = () => page.locator('[data-origin-combobox]').getAttribute('data-origin-value')
    const pick = async (query, expect) => {
      await combo().click(); await settle(150)
      await combo().pressSequentially(query, { delay: 30 }); await settle(200)
      const firstOpt = await page.locator('[role=listbox] [role=option]').first().getAttribute('data-country')
      const active = await combo().getAttribute('aria-activedescendant')
      await combo().press('Enter'); await settle(200)
      return { firstOpt, active, value: await originValue(), expect }
    }
    const saveChanges = async () => { await content().getByRole('button', { name: 'Save changes' }).click(); await settle(500) }
    const noOverflow = async label => t.ck(`${label}: no horizontal page overflow at ${viewport.width}px`, await page.evaluate(() => { const m = document.querySelector('main.app-main'); return m.scrollWidth <= m.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1 }))

    t.ck('this suite runs on the marketplace dataset', DATASET === 'marketplace', DATASET)
    await t.open(); await settle(300)

    // ---------- ORIGIN-01: migrated unknown, keyboard search, save, reload ----------
    await openProduct(UNKNOWN_NAME)
    t.ck('a dataset "No" Product shows the migrated Unknown origin (never a guessed country)', (await originValue()) === 'unknown' && (await combo().inputValue()) === 'Unknown origin')
    t.ck('the old "Locally made in Ethiopia" checkbox is gone', (await page.getByRole('checkbox', { name: /Locally made in Ethiopia/ }).count()) === 0)
    await combo().scrollIntoViewIfNeeded()
    const label = await box(page.locator('label[for="pf-origin"]')), input = await box(combo()), hint = await box(page.locator('[data-origin-combobox] p').first())
    t.ck(`input height 44..48 px (${input.h})`, input.h >= 44 && input.h <= 48, input)
    t.ck('persistent label above the input, hint below it', label.b <= input.t + 0.5 && hint.t >= input.b - 0.5, { label, input, hint })
    // keyboard only: open with ArrowDown, then type
    await combo().focus(); await combo().press('ArrowDown'); await settle(150)
    const listOpen = await page.locator('[role=listbox][aria-label="Countries and territories"]').count()
    const options = await page.locator('[role=listbox] [role=option]').count()
    t.ck(`ArrowDown opens the list: Unknown origin + 249 countries (${options})`, listOpen === 1 && options === 250 && (await combo().getAttribute('aria-expanded')) === 'true')
    const lb = await box(page.locator('[role=listbox]'))
    t.ck('the open list stays inside the viewport width', lb.l >= 0 && lb.r <= viewport.width + 0.5, lb)
    await shot('01-origin-list')
    await combo().press('Escape'); await settle(150)
    t.ck('Escape closes and keeps the saved choice', (await combo().getAttribute('aria-expanded')) === 'false' && (await originValue()) === 'unknown')
    const k = await pick('ken', 'KE')
    t.ck('typing "ken" ranks Kenya first and marks it active; Enter selects KE', k.firstOpt === 'KE' && /-KE$/.test(k.active ?? '') && k.value === 'KE', k)
    t.ck('the status line says Made in Kenya, not locally made', /Made in Kenya: not locally made/.test(await page.locator('[data-origin-status]').innerText()))
    await saveChanges()
    t.ck('saving shows the shared success toast', (await page.locator('[data-toast="success"]').count()) >= 1)
    await page.reload({ waitUntil: 'networkidle' }); await settle(400)
    await openProduct(UNKNOWN_NAME)
    t.ck('after reload the Product keeps Kenya (stored as the ISO code)', (await originValue()) === 'KE' && (await combo().inputValue()) === 'Kenya')
    const stored = await page.evaluate(() => { const s = JSON.parse(sessionStorage.getItem('adulis.seller-workspace.v1:marketplace') ?? '{}'); return s.products?.['DS-01-P01']?.manufacturingCountryCode })
    t.ck('the workspace stores manufacturingCountryCode "KE" (a code, not a display string)', stored === 'KE', stored)
    await noOverflow('Product editor')
    await shot('02-origin-kenya')

    // ---------- set another Product to Ethiopia ----------
    await openProduct(LOCAL_NAME)
    const e = await pick('eth', 'ET')
    t.ck('typing "eth" selects Ethiopia', e.value === 'ET', e)
    t.ck('the status line says Locally made (Ethiopia is this Market\'s country)', /Locally made: Ethiopia is this Market's country/.test(await page.locator('[data-origin-status]').innerText()))
    await saveChanges()

    // ---------- a new Product needs a country or an explicit Unknown origin ----------
    await toList()
    await content().getByRole('button', { name: 'Create Product' }).first().click(); await settle(400)
    t.ck('a new Product starts with no origin chosen', (await originValue()) === 'unset')
    await content().getByRole('button', { name: 'Publish Product' }).click(); await settle(300)
    t.ck('publishing without an origin lists "Choose the country of manufacture, or Unknown origin."', /Choose the country of manufacture, or Unknown origin\./.test(await content().innerText()))
    await combo().click(); await combo().press('Enter'); await settle(200) // the first option is Unknown origin
    t.ck('choosing Unknown origin explicitly clears that issue', (await originValue()) === 'unknown' && !/Choose the country of manufacture/.test(await content().innerText()))

    // ---------- public Buyer pages read the effective origin ----------
    await t.open('?surface=web&view=product&product=' + UNKNOWN_P); await settle(600)
    let main = await page.locator('main.app-main').innerText()
    t.ck('public Product page: "Made in Kenya", not locally made', /Made in\s*Kenya/.test(main) && (await page.locator(`[data-product-origin="KE"]`).count()) === 1 && !/Kenya · Locally made/.test(main))
    await shot('03-buyer-made-in')
    await t.open('?surface=web&view=product&product=DS-01-P03'); await settle(600)
    t.ck('an unknown-origin Product shows no "Made in" line (never local or imported)', (await page.locator('[data-product-origin]').count()) === 0)
    await t.open('?surface=web&view=product&product=' + LOCAL_P); await settle(600)
    t.ck('the Ethiopia Product says "Ethiopia · Locally made"', /Ethiopia · Locally made/.test(await page.locator('main.app-main').innerText()))
    await t.open('?surface=web'); await settle(600)
    await page.getByRole('tab', { name: 'Locally Made' }).first().click(); await settle(600)
    main = await page.locator('main.app-main').innerText()
    t.ck('Home Locally Made now lists the Ethiopia Product and not the Kenya one', main.includes(LOCAL_NAME) && !main.includes(UNKNOWN_NAME))
    await shot('04-locally-made')
    await t.open('?surface=web&view=search&q=ribbed'); await settle(600)
    await page.getByRole('tab', { name: /products/i }).first().click(); await settle(300)
    await page.getByRole('group', { name: 'Product filters' }).getByRole('button', { name: /Locally made/ }).click(); await settle(300)
    t.ck('Search "Locally made" filter keeps the Ethiopia Product', (await page.locator('main.app-main').innerText()).includes(LOCAL_NAME))
    await t.open('?surface=web&view=search&q=olive linen'); await settle(600)
    await page.getByRole('tab', { name: /products/i }).first().click(); await settle(300)
    await page.getByRole('group', { name: 'Product filters' }).getByRole('button', { name: /Locally made/ }).click(); await settle(300)
    t.ck('the same filter excludes the Kenya Product', !(await page.locator('main.app-main').innerText()).includes(UNKNOWN_NAME))

    // ---------- SELLER-INFO-01: Store setup from canonical records ----------
    await t.open(); await settle(300)
    await consoleNav('Store setup')
    const about = await page.getByLabel('About your store').inputValue()
    t.ck('About your store starts from the store bio (canonical record)', about.length >= 20 && /boutique/i.test(about), about)
    t.ck('Owner name is the registered fictional demo owner label, labelled as such', (await page.getByLabel('Owner name').inputValue()) === 'Demo owner 01' && /registered demo owner label/.test(await content().innerText()))
    t.ck('no mobile number is invented', (await page.getByLabel('Mobile number').inputValue()) === '')
    t.ck('business type from the source (Company) and the private contact on record', (await page.getByLabel('Business type', { exact: true }).inputValue()) === 'COMPANY' && /Contact on record \(private\): In-app chat \(demo\); no real number/.test(await content().innerText()))
    t.ck('the public preview does not include the owner name', !/Demo owner/.test(await page.locator('[data-public-preview]').innerText()))
    await page.getByLabel('Mobile number').fill(PHONE)
    await page.getByRole('button', { name: 'Save setup' }).click(); await settle(500)
    await shot('05-store-setup')
    await t.open('?surface=web&view=seller&seller=DS-01'); await settle(600)
    await page.getByRole('tab', { name: 'About' }).first().click(); await settle(400)
    main = await page.locator('main.app-main').innerText()
    t.ck('public Seller About: Business type Company, no owner name, no phone', /Business type\s*Company/.test(main) && !/Demo owner/.test(main) && !main.includes(PHONE) && !/0911 ?223/.test(main))
    // show the owner name
    await t.open(); await settle(300)
    await consoleNav('Store setup')
    await page.getByRole('checkbox', { name: /Show the owner’s name on my public profile/ }).check(); await settle(150)
    t.ck('the public preview now names the owner', /Owner: Demo owner 01/.test(await page.locator('[data-public-preview]').innerText()))
    await page.getByRole('button', { name: 'Save setup' }).click(); await settle(500)
    await t.open('?surface=web&view=seller&seller=DS-01'); await settle(600)
    await page.getByRole('tab', { name: 'About' }).first().click(); await settle(400)
    main = await page.locator('main.app-main').innerText()
    t.ck('after the Seller chose to show it: "Owner Demo owner 01" is public, the mobile number still is not', /Owner\s*Demo owner 01/.test(main) && !main.includes(PHONE))
    await shot('06-buyer-about')
    // Storefront About and Companion profile read the same effective record
    await t.open('?surface=storefront&seller=DS-01'); await settle(700)
    const sfAbout = page.getByRole('tab', { name: 'About' }).first()
    if (await sfAbout.count()) { await sfAbout.click(); await settle(400) }
    main = await page.locator('main.app-main').innerText()
    t.ck('Storefront About shows business type and the shown owner, never the phone', /Business type\s*Company/.test(main) && /Demo owner 01/.test(main) && !main.includes(PHONE))
    await t.open(); await settle(300)
    await t.section('06 Mobile — Seller Companion'); await settle(500)
    await page.locator('main.app-main nav').last().getByRole('button', { name: /(^|\s)Profile$/ }).click(); await settle(400)
    const pub = await page.locator('[data-profile-public]').innerText()
    t.ck('Companion profile shows the same public facts', /Business type\s*Company/.test(pub) && /Demo owner 01/.test(pub) && !pub.includes(PHONE))
    // a suspended Seller is read-only
    await consoleNav('Store setup', 'Echo Wardrobe')
    t.ck('a SUSPENDED Seller\'s Store setup is read-only (lifecycle) and Save is disabled', (await page.locator('[data-setup-read-only="lifecycle"]').count()) === 1 && await page.getByRole('button', { name: 'Save setup' }).isDisabled())
    await noOverflow('Store setup')
    await shot('07-suspended-read-only')
  })
}
