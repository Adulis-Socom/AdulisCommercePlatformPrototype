// BUYER-FIX-05 (FR-023), Batch 25M of PROTO-AUTONOMOUS-008: the Buyer's phone number is configurable in Edit Profile.
//   Validated and normalised (Ethiopian formats), checked against the OTHER demo accounts' numbers, verified with a clearly SIMULATED code (no SMS),
//   Market read-only, stored only on the active Buyer's slice (no cross-account leakage), and a Guest can set nothing.
// REAL app, marketplace dataset, 1440x900 and 390x844. Pure rules are unit-tested in tests/unit/buyer-phone.mjs.
import { suite } from './harness.mjs'
import { mkdirSync } from 'node:fs'
import { WS_KEY } from './sim-helpers.mjs'

const OUT = process.env.TEST_EVIDENCE || 'tests/results/evidence/buyerfix05'
mkdirSync(OUT, { recursive: true })

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const w = viewport.width
  await suite('buyerfix05', viewport, async (page, t) => {
    const settle = ms => t.settle(ms ?? 350)
    const frame = () => page.locator('.phone-frame')
    const account = async id => { await page.getByLabel('Buyer account (prototype)').selectOption(id); await settle(700) }
    const header = async () => (await frame().locator('.h-13').first().innerText().catch(() => '')).split(String.fromCharCode(10)).map(x => x.trim()).filter(x => x && !['‹', '•••', 'Mark all read'].includes(x))[0] ?? ''
    const text = () => frame().innerText()
    const back = async () => { await frame().getByRole('button', { name: 'Back', exact: true }).first().click(); await settle(350) }
    const you = async () => { await frame().locator('nav').getByRole('button', { name: /You/ }).last().click(); await settle(400) }
    const editProfile = async () => { await you(); await frame().getByRole('button', { name: 'Account and settings' }).click(); await settle(300); await frame().getByRole('button', { name: /^Edit Profile/ }).click(); await settle(400) }
    const phoneRow = async () => (await frame().locator('[data-phone-row]').innerText()).replace(/\s+/g, ' ').trim()
    const store = () => page.evaluate(k => JSON.parse(sessionStorage.getItem(k) ?? '{}'), WS_KEY)
    const slice = async b => (await store()).buyers?.[`marketplace|mvp|${b}`] ?? {}
    const openNumber = async () => { await frame().getByRole('button', { name: /^(Add|Change) phone number$/ }).click(); await settle(300) }
    const number = () => frame().getByLabel('New phone number')
    const send = () => frame().getByRole('button', { name: 'Send verification code' })
    const sendNumber = async value => { await number().fill(value); await send().click(); await settle(300) }
    const err = async () => (await frame().locator('[role=alert], [id$="-help"]').allInnerTexts()).join(' | ')
    const enterCode = async code => { await frame().getByLabel('6-digit verification code').fill(code); await frame().getByRole('button', { name: 'Verify and save number' }).click(); await settle(350) }
    const fits = async label => t.ck(`${label}: nothing overflows the phone sideways`, await frame().evaluate(f => { const b = f.getBoundingClientRect(); return [...f.querySelectorAll('input, button, select, p, h2')].every(e => { const r = e.getBoundingClientRect(); return r.width === 0 || (r.left >= b.left - 1 && r.right <= b.right + 1) }) && f.scrollWidth <= f.clientWidth + 1 }))

    await t.open(); await t.section('Mobile — Buyer')
    await page.getByRole('button', { name: 'Explore as guest' }).click(); await settle(400)

    // =============== Guest: nothing to set ===============
    await page.getByLabel('Buyer account (prototype)').selectOption('guest'); await settle(500)
    t.eq('Guest: no Edit Profile or phone control exists (the You tab asks to sign in)', (await frame().getByRole('button', { name: /phone number/i }).count()) + (await frame().getByLabel('Display name').count()), 0)

    // =============== Maya: the form ===============
    await account('BY-01'); await editProfile()
    t.eq('Edit Profile opens', await header(), 'Edit Profile')
    t.ck('the marketplace Buyer has no number yet: shown as "Not set"', /Phone number Not set/.test(await phoneRow()), await phoneRow())
    t.ck('Market is read-only: shown as Ethiopia, with no input or select for it', /Market\s+Ethiopia/.test(await text()) && (await frame().getByLabel(/^Market/).count()) === 0 && /can't be changed here/.test(await text()))
    t.ck('name and discovery area stay editable', (await frame().getByLabel('Display name').isEditable()) && (await frame().getByLabel('Saved discovery area').isEnabled()))
    await page.screenshot({ path: `${OUT}/form-${w}.png` })
    await openNumber()
    t.eq('the phone step has its own header and the device Back returns to the form', await header(), 'Add phone number')
    t.ck('it says verification is simulated and no text message is sent', /simulated/i.test(await text()) && /no text message is sent/i.test(await text()))
    t.eq('Send is disabled while the field is empty', await send().isDisabled(), true)
    await fits('phone number step'); await page.screenshot({ path: `${OUT}/number-step-${w}.png` })
    await back(); t.eq('Back from the number step returns to Edit Profile', await header(), 'Edit Profile')
    await openNumber()

    // =============== validation ===============
    const bad = [['abc', /digits only/], ['12345', /9-digit/], ['+254712345678', /Ethiopian/], ['0812345678', /9-digit/], ['9123456789', /9-digit/]]
    for (const [value, why] of bad) { await sendNumber(value); t.ck(`rejects "${value}" with its reason, staying on the number step`, why.test(await err()) && (await header()) === 'Add phone number', await err()) }
    await page.screenshot({ path: `${OUT}/validation-error-${w}.png` })

    // =============== normalise + simulated verification ===============
    await sendNumber('09 12 34 56 78')
    t.ck('a local spelling (09 12 34 56 78) is accepted and shown normalised on the verification step', /Simulated verification for \+251 912 345 678/.test(await text()), (await text()).slice(0, 200))
    t.ck('no code is sent: the screen says so and any 6 digits verify', /No code is sent/.test(await text()))
    await enterCode('123'); t.ck('an incomplete code is refused', /Enter all 6 digits/.test(await err()) && (await slice('BY-01')).phone === undefined, await err())
    await fits('verification step'); await page.screenshot({ path: `${OUT}/code-step-${w}.png` })
    await frame().getByRole('button', { name: 'Use a different number' }).click(); await settle(300)
    t.eq('"Use a different number" returns to the number step', await header(), 'Add phone number')
    await sendNumber('+251912345678'); await enterCode('000000')
    t.eq('after a complete code: back on Edit Profile', await header(), 'Edit Profile')
    t.ck('the number is shown masked, the control now says Change', /Phone number \+251 9•• ••• •78/.test(await phoneRow()) && (await frame().getByRole('button', { name: 'Change phone number' }).count()) === 1, await phoneRow())
    t.ck('with the confirmation toast', (await page.getByText('Phone number updated').count()) > 0)
    t.eq('stored on Maya in canonical +251 form', (await slice('BY-01')).phone, '+251912345678')
    t.ck('and on no one else', (await store()).buyers && Object.entries((await store()).buyers).filter(([k, v]) => v.phone).map(([k]) => k).join() === 'marketplace|mvp|BY-01')
    await page.screenshot({ path: `${OUT}/saved-${w}.png` })
    await back(); await back()
    await frame().getByRole('button', { name: 'Account and settings' }).click(); await settle(300); await frame().getByRole('button', { name: /^Privacy/ }).click(); await settle(350)
    t.ck('Privacy & Security shows the same masked number', /\+251 9•• ••• •78/.test(await text()), (await text()).slice(0, 200))

    // =============== own number again; stable identity ===============
    await back(); await frame().getByRole('button', { name: /^Edit Profile/ }).click(); await settle(350)
    await openNumber(); await sendNumber('0912345678')
    t.ck('entering her own number is refused ("already your phone number")', /already your phone number/.test(await err()), await err())
    await back(); await back()
    t.eq('the Account is the same Buyer (the selector still shows Maya)', await page.getByLabel('Buyer account (prototype)').inputValue(), 'BY-01')

    // =============== persistence across a reload ===============
    await page.reload({ waitUntil: 'networkidle' }); await settle(500)
    await t.section('Mobile — Buyer'); await page.getByRole('button', { name: 'Explore as guest' }).click(); await settle(400)
    await account('BY-01'); await editProfile()
    t.ck('Maya\'s number persists for the session (reload)', /\+251 9•• ••• •78/.test(await phoneRow()), await phoneRow())
    await back(); await back()

    // =============== conflict with another demo account ===============
    await account('BY-02'); await editProfile()
    t.ck('Hana does not inherit Maya\'s number (no leakage)', /Phone number Not set/.test(await phoneRow()), await phoneRow())
    await openNumber()
    for (const spelling of ['+251 912 345 678', '0912345678', '912345678', '00251 91 234 5678']) {
      await sendNumber(spelling)
      t.ck(`Maya's number written as "${spelling}" is refused as already used by another demo account`, /already used by another demo account/.test(await err()) && (await header()) === 'Add phone number', await err())
    }
    t.ck('the message does not say whose number it is', !/Maya|BY-01/.test(await err()))
    t.eq('nothing was stored for Hana by the refused attempts', (await slice('BY-02')).phone, undefined)
    await page.screenshot({ path: `${OUT}/conflict-${w}.png` })
    await sendNumber('0922222222'); await enterCode('654321')
    t.eq('Hana can set a different number', (await slice('BY-02')).phone, '+251922222222')
    t.ck('shown masked on her form', /\+251 9•• ••• •22/.test(await phoneRow()), await phoneRow())
    t.eq('Maya\'s stored number is untouched', (await slice('BY-01')).phone, '+251912345678')
    await back(); await back()

    // =============== a changed number frees the old one ===============
    await account('BY-01'); await editProfile(); await openNumber()
    await sendNumber('0922222222'); t.ck('Maya cannot take Hana\'s number', /already used by another demo account/.test(await err()), await err())
    await sendNumber('0933333333'); await enterCode('111111')
    t.eq('Maya changes her number', (await slice('BY-01')).phone, '+251933333333')
    await back(); await back()
    await account('BY-02'); await editProfile(); await openNumber()
    await sendNumber('0912345678'); await enterCode('222222')
    t.eq('the number Maya released is now free for Hana', (await slice('BY-02')).phone, '+251912345678')

    // =============== name and area still saveable; nothing external ===============
    await frame().getByLabel('Display name').fill('Hana Test'); await frame().getByRole('button', { name: 'Save changes' }).click(); await settle(400)
    t.ck('the profile name saves independently of the number', (await slice('BY-02')).profile?.name === 'Hana Test' && (await slice('BY-02')).phone === '+251912345678', await slice('BY-02'))
    t.ck('no request left the app (verification sends nothing)', t.requests.every(h => /^(127\.0\.0\.1|localhost|fonts\.googleapis\.com|fonts\.gstatic\.com|images\.unsplash\.com)(:\d+)?$/.test(h)), [...new Set(t.requests)])
  })
}
