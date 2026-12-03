// The DESIGN-001 sampler, shared by design001 (CTO) and design003 (Adulis Core). Runs in the page via page.evaluate(measure); see the SAMPLING and
// LIME rules at the top of design001.test.mjs. Returns { fingerprint, samples, skipped, lime }.
export const SECTIONS = ['00 Prototype Guide', '01 Foundations', '02 Components', '03 Company Website', '04 Seller Storefront', '05 Mobile — Buyer', '06 Mobile — Seller Companion', '07 Mobile — Courier', '08 Seller Console', '09 Operator Console', '10 ADULIS MASTER DEMO', '11 System States', '13 Mobile — Creator']
export const slug = s => s.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase()
export const measure = () => {
  const parse = value => {
    let m = value.match(/^rgba?\(([^)]+)\)$/)
    if (m) { const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] ?? 1] }
    m = value.match(/^color\(srgb ([^)]+)\)$/)
    if (m) { const p = m[1].split(/[\s/]+/).filter(Boolean).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] ?? 1] }
    return null
  }
  const over = (top, under) => { const a = top[3] + under[3] * (1 - top[3]); return a === 0 ? [0, 0, 0, 0] : [0, 1, 2].map(i => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a).concat(a) }
  const lum = c => { const [r, g, b] = c.slice(0, 3).map(v => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
  const main = document.querySelector('main.app-main')
  const all = [...main.querySelectorAll('*')].filter(el => !el.closest('.theme-lab') && el.checkVisibility?.({ visibilityProperty: true, opacityProperty: false }) !== false)
  const fingerprint = []
  const samples = []
  let skipped = 0
  const seen = {} // the n-th element with the same tag, text and class, so the same element can be found in another pass
  const LIME = 'rgb(196, 254, 41)'
  const limeBoxes = []
  const W = innerWidth, H = innerHeight
  for (const el of all) {
    const cs = getComputedStyle(el)
    fingerprint.push(`${cs.color}|${cs.backgroundColor}|${cs.borderTopColor}|${cs.backgroundImage.length > 4 ? cs.backgroundImage : ''}`)
    const rect = el.getBoundingClientRect()
    if ((cs.backgroundColor === LIME || cs.backgroundImage.includes(LIME)) && rect.width > 0 && rect.height > 0) limeBoxes.push([Math.max(0, rect.left), Math.max(0, rect.top), Math.min(W, rect.right), Math.min(H, rect.bottom)])
    if (!rect.width || !rect.height) continue
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())
    if (!own) continue
    // Effective background and exemptions.
    let bg = [0, 0, 0, 0], exempt = false
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const s = getComputedStyle(n)
      if (s.backgroundImage !== 'none') { exempt = true; break }
      if (Number(s.opacity) < 1) { exempt = true; break }
      const c = parse(s.backgroundColor)
      if (c && c[3] > 0) bg = over(bg, c) // the nearest ancestor is on top
      if (bg[3] >= 0.999) break
    }
    // Text over a photograph: the picture sits under the text as a sibling, so look at what is painted at the text's centre.
    const cx = Math.min(W - 1, Math.max(0, rect.left + rect.width / 2)), cy = Math.min(H - 1, Math.max(0, rect.top + rect.height / 2))
    // A photograph under the text: an image element, or a background picture painted beneath it by an element that is not its ancestor (the sign-in status bar).
    const overPhoto = document.elementsFromPoint(cx, cy).some(n => /^(IMG|VIDEO|CANVAS)$/.test(n.tagName) || (!n.contains(el) && getComputedStyle(n).backgroundImage.includes('url(')))
    if (exempt || overPhoto || el.closest('[disabled], [aria-disabled="true"]') || el.querySelector('img, video, canvas')) { skipped++; continue }
    if (bg[3] < 0.999) bg = over(bg, [255, 255, 255, 1])
    const fgRaw = parse(cs.color)
    if (!fgRaw) continue
    const fg = over(fgRaw, bg)
    const px = parseFloat(cs.fontSize), bold = Number(cs.fontWeight) >= 700
    // Glyph-only text (an arrow, a bullet, a separator) is decoration: it is held to the 3:1 of a UI mark, not the 4.5:1 of reading text.
    const large = px >= 24 || (px >= 18.66 && bold) || !/[\p{L}\p{N}]/u.test(el.textContent)
    const tag = el.tagName
    const role = tag === 'BUTTON' || el.getAttribute('role') === 'button' || el.closest('button') ? 'button' : tag === 'A' || el.closest('a') ? 'link'
      : (parse(cs.backgroundColor)?.[3] > 0 && parseFloat(cs.borderTopLeftRadius) >= 8 && rect.height <= 30 ? 'badge' : 'body')
    samples.push({ role, ratio: ratio(fg, bg), need: large ? 3 : 4.5, text: el.textContent.trim().slice(0, 40), cls: String(el.className).slice(0, 60), fg: cs.color, bg: `rgb(${bg.slice(0, 3).map(Math.round)})`, pair: (k => `${k}#${seen[k] = (seen[k] ?? 0) + 1}`)(`${el.tagName}|${el.textContent.trim().slice(0, 40)}|${String(el.className).slice(0, 60)}`) })
  }
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H
  const g = canvas.getContext('2d'); g.fillStyle = '#000'
  for (const [x1, y1, x2, y2] of limeBoxes) if (x2 > x1 && y2 > y1) g.fillRect(x1, y1, x2 - x1, y2 - y1)
  const data = g.getImageData(0, 0, W, H).data
  let painted = 0
  for (let i = 3; i < data.length; i += 4) if (data[i]) painted++
  return { fingerprint, samples, skipped, lime: { boxes: limeBoxes.length, share: painted / (W * H) } }
}
