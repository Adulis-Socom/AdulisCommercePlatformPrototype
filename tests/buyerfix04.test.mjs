// BUYER-FIX-04 (FR-022), Batch 25M of PROTO-AUTONOMOUS-008: Profile Settings navigation is a hierarchy
//   You -> General Settings -> a setting -> its nested screens, and Back restores the IMMEDIATE parent (never always You).
// REAL app, marketplace dataset, 1440x900 and 390x844. The Buyer's own Back button, the device/keyboard Back (Alt+Left, which the app handles) and tab selection are all driven.
import { suite } from './harness.mjs'
import { mkdirSync } from 'node:fs'
import { drivers } from './sim-helpers.mjs'

const OUT = process.env.TEST_EVIDENCE || 'tests/results/evidence/buyerfix04'
mkdirSync(OUT, { recursive: true })

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const w = viewport.width
  await suite('buyerfix04', viewport, async (page, t) => {
    const d = drivers(page, t, viewport)
    const settle = ms => t.settle(ms ?? 350)
    const frame = () => page.locator('.phone-frame')
    const account = async id => { await page.getByLabel('Buyer account (prototype)').selectOption(id); await settle(700) }
    const header = async () => (await frame().locator('.h-13').first().innerText().catch(() => '')).split(String.fromCharCode(10)).map(x => x.trim()).filter(x => x && !['‹', '•••', 'Mark all read'].includes(x))[0] ?? ''
    const nav = () => frame().locator('nav')
    const activeTab = async () => (await nav().locator('[aria-current="page"]').first().innerText().catch(() => '')).trim()
    const back = async () => { await frame().getByRole('button', { name: 'Back', exact: true }).first().click(); await settle(350) }
    const deviceBack = async () => { await page.keyboard.press('Alt+ArrowLeft'); await settle(350) }
    const you = async () => { await nav().getByRole('button', { name: /You/ }).last().click(); await settle(400) }
    const openSettings = async () => { await frame().getByRole('button', { name: 'Account and settings' }).click(); await settle(350) }
    const row = async label => { await frame().getByRole('button', { name: new RegExp(`^${label}`) }).first().click(); await settle(400) }
    const at = async (label, title, extra) => t.ck(`${label}: on ${title}`, (await header()) === title && (extra ? extra(await frame().innerText()) : true), { header: await header() })
    const dialogs = () => frame().getByRole('dialog').count()

    await t.open(); await t.section('Mobile — Buyer')
    await page.getByRole('button', { name: 'Explore as guest' }).click(); await settle(400)
    await account('BY-01'); await you()

    // ================= You -> General Settings =================
    await at('start', 'You')
    await openSettings()
    await at('the ••• button opens General Settings (a screen of its own)', 'General Settings')
    t.eq('General Settings is a screen, not a closing sheet (no dialog)', await dialogs(), 0)
    const groups = await frame().locator('[data-general-settings] [role=group]').evaluateAll(els => els.map(e => e.getAttribute('aria-label')))
    t.ck('it lists the settings groups the menu always had (Purchases, Profile, Preferences, Account)', JSON.stringify(groups) === JSON.stringify(['Purchases', 'Profile', 'Preferences', 'Account']), groups)
    t.ck('and Sign Out', (await frame().getByRole('button', { name: 'Sign Out' }).count()) === 1)
    await page.screenshot({ path: `${OUT}/general-settings-${w}.png` })
    await back(); await at('Back from General Settings returns to You', 'You')
    t.eq('the You tab is still the selected tab', await activeTab(), 'You')

    // ================= each setting: Back -> General Settings, Back -> You =================
    const settings = [
      ['Edit Profile', 'Edit Profile'], ['Appearance', 'Appearance'], ['Notifications', 'Notification settings'], ['Privacy', 'Privacy & Security'], ['Help', 'Help & Support'], ['Delete', 'Delete Account'],
    ]
    for (const [item, title] of settings) {
      await openSettings(); await row(item)
      await at(`${item}`, title)
      await back(); await at(`${item}: Back restores the immediate parent`, 'General Settings')
      await back(); await at(`${item}: a second Back returns to You`, 'You')
    }
    await page.screenshot({ path: `${OUT}/you-after-settings-${w}.png` })

    // ================= device / keyboard Back follows the same hierarchy =================
    await openSettings(); await row('Privacy')
    await deviceBack(); await at('device Back from Privacy & Security returns to General Settings', 'General Settings')
    await deviceBack(); await at('device Back from General Settings returns to You', 'You')
    await openSettings(); await row('Edit Profile'); await deviceBack(); await at('device Back from Edit Profile returns to General Settings', 'General Settings'); await back()

    // ================= nested: Notifications -> Your notifications =================
    await openSettings(); await row('Notifications')
    await row('Your notifications'); await at('Notification settings > Your notifications', 'Notifications')
    await back(); await at('Back from the notification list returns to Notification settings', 'Notification settings')
    await back(); await at('then to General Settings (not straight to You)', 'General Settings')
    await back(); await at('then to You', 'You')
    // the list reached from You's bell, then its settings: the immediate parent is the list
    await frame().getByRole('button', { name: /^Notifications/ }).first().click(); await settle(400)
    await at('You > Notifications list', 'Notifications')
    await frame().getByRole('button', { name: 'Notification settings' }).first().click(); await settle(350)
    await at('Notifications list > Notification settings', 'Notification settings')
    await back(); await at('Back from the settings opened from the list returns to the list (its immediate parent)', 'Notifications')
    await back(); await at('then You', 'You')

    // ================= nested: Privacy & Security -> Delete Account =================
    await page.getByLabel('Buyer account (prototype)').selectOption('BY-01'); await settle(400)
    await you(); await at('reset to You', 'You')
    await openSettings(); await row('Privacy'); await frame().getByRole('button', { name: /^Delete Account/ }).click(); await settle(400)
    await at('Privacy & Security > Delete Account', 'Delete Account', s => /Delete your Adulis account/.test(s))
    await back(); await at('Back from Delete Account (opened from Privacy) returns to Privacy & Security', 'Privacy & Security')
    await back(); await at('then General Settings', 'General Settings')
    // opened straight from General Settings: its parent is General Settings, not Privacy
    await row('Delete'); await back(); await at('Delete Account opened from General Settings returns to General Settings', 'General Settings')

    // ================= nested: Help & Support -> Message a Seller =================
    await row('Help'); await row('Message a Seller'); await at('Help & Support > Messages', 'Messages')
    await back(); await at('Back from Messages returns to Help & Support', 'Help & Support')
    await back(); await at('then General Settings', 'General Settings')

    // ================= the deletion journey's own steps are nested too =================
    await row('Delete'); await at('deletion: step 1', 'Delete Account', s => /Delete your Adulis account/.test(s))
    await frame().getByRole('button', { name: 'Verify your account' }).click(); await settle(300)
    t.ck('deletion: step 2 asks for the code', /Enter the 6-digit code/.test(await frame().innerText()))
    await back(); t.ck('deletion: Back from the code step returns to step 1, still in Delete Account', (await header()) === 'Delete Account' && /Delete your Adulis account/.test(await frame().innerText()))
    await frame().getByRole('button', { name: 'Verify your account' }).click(); await settle(300)
    await frame().getByLabel('6-digit verification code').fill('123456'); await frame().getByRole('button', { name: 'Verify', exact: true }).click(); await settle(350)
    t.ck('deletion: step 3 previews the consequences', /Review before you delete/.test(await frame().innerText()))
    await frame().getByRole('button', { name: 'Continue to confirmation' }).click(); await settle(300)
    t.ck('deletion: step 4 asks for DELETE', /Confirm deletion/.test(await frame().innerText()))
    await back(); t.ck('deletion: Back from the confirmation returns to the preview', /Review before you delete/.test(await frame().innerText()))
    await back(); t.ck('deletion: Back from the preview returns to step 1 (the short-lived capability is dropped, verification starts again)', /Delete your Adulis account/.test(await frame().innerText()))
    await back(); await at('deletion: Back from step 1 leaves to General Settings', 'General Settings')
    await row('Delete'); await frame().getByRole('button', { name: 'Verify your account' }).click(); await settle(300)
    await frame().getByLabel('6-digit verification code').fill('123456'); await frame().getByRole('button', { name: 'Verify', exact: true }).click(); await settle(350)
    await frame().getByRole('button', { name: 'Continue to confirmation' }).click(); await settle(300)
    await frame().getByLabel('Type DELETE to confirm account deletion').fill('DELETE'); await frame().getByRole('button', { name: 'Delete My Account' }).click(); await settle(400)
    t.ck('deletion: the result is shown', /Deletion requested/.test(await frame().innerText()))
    await page.screenshot({ path: `${OUT}/deletion-result-${w}.png` })
    await frame().getByRole('button', { name: 'Done' }).click(); await settle(400)
    await at('deletion: Done ends the journey on You', 'You')
    t.eq('and the You tab is the selected one', await activeTab(), 'You')

    // ================= saving a setting returns to its appropriate parent =================
    await openSettings(); await row('Edit Profile')
    await frame().getByLabel('Display name').fill('Maya Test'); await frame().getByRole('button', { name: 'Save changes' }).click(); await settle(400)
    await at('Save in Edit Profile returns to General Settings (its parent)', 'General Settings')
    t.ck('with the confirmation toast', /Profile updated/.test(await frame().innerText()) || (await page.getByText('Profile updated').count()) > 0)
    await back(); t.ck('You shows the saved name', /Maya Test/.test(await frame().innerText()))
    t.eq('tab selection preserved (You)', await activeTab(), 'You')

    // ================= Purchased Products via the Purchases group (MVP gate) =================
    await openSettings(); await row('Purchased Products'); t.ck('MVP: Purchased Products shows the gate', /NOT IN THE CURRENT MVP/i.test(await frame().innerText()))
    await back(); await at('Back from Purchased Products (opened from General Settings) returns to General Settings', 'General Settings')
    await back(); await at('and You', 'You')
    await row('Purchased Products'); await back(); await at('opened from You: Back returns to You', 'You')

    // ================= Internal Simulation: Help with an Order -> Orders -> Back =================
    await d.setMode(true); await account('BY-02'); await you()
    await openSettings(); await row('Help')
    await row('Help with an Order'); t.ck('Simulation: Orders opens from Help', (await page.locator('[data-sim-surface="buyer-orders"]').count()) === 1)
    await back(); await at('Simulation: Back from Orders (opened from Help) returns to Help & Support', 'Help & Support')
    await back(); await at('then General Settings', 'General Settings')
    await back(); await at('then You', 'You')
    await row('Purchased Products'); t.ck('Simulation: Purchased Products opens', /Purchased Products/.test(await header()))
    await back(); await at('Simulation: Back to You', 'You')
    await d.setMode(false)

    // ================= Guest and Sign Out =================
    await account('BY-01'); await you(); await openSettings()
    await page.getByLabel('Buyer account (prototype)').selectOption('guest'); await settle(500)
    t.ck('Guest: General Settings asks to sign in (no settings are shown)', /Sign in to see your profile/.test(await frame().innerText()) && (await frame().locator('[data-general-settings]').count()) === 0)
    await account('BY-01'); await at('Guest signing back in continues on the screen they were on (General Settings)', 'General Settings')
    await frame().getByRole('button', { name: 'Sign Out' }).click(); await settle(500)
    t.ck('Sign Out from General Settings returns to the guest Home', (await page.getByLabel('Buyer account (prototype)').inputValue()) === 'guest' && /Signed out/.test(await page.locator('body').innerText()))
    t.eq('and Home is the selected tab', await activeTab(), 'Home')
  })
}
