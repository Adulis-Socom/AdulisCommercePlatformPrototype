import { useEffect, useRef, useState, type RefObject } from 'react'
import PrototypeGuide from './sections/PrototypeGuide'
import Foundations from './sections/Foundations'
import Components from './sections/Components'
import CompanyWebsite from './sections/CompanyWebsite'
import SellerStorefront from './sections/SellerStorefront'
import MobileBuyer, { PublicBuyer } from './sections/MobileBuyer'
import MobileSellerCompanion from './sections/MobileSellerCompanion'
import MobileCourier from './sections/MobileCourier'
import MobileCreator from './sections/creator-mode'
import SellerConsole from './sections/SellerConsole'
import OperatorConsole from './sections/OperatorConsole'
import DemoFlows, { FLOW_DEFINITIONS, type FlowId } from './sections/DemoFlows'
import SystemStates from './sections/SystemStates'
import { stageFor } from './demo-data'
import { StoryProvider } from './StoryClock'
import { ThemeLab } from './theme/ThemeLab'
import { PrototypeModeProvider, SimulationBadge } from './prototype-mode'
import { SellerWorkspaceProvider } from './seller-workspace'
import { SimulationProvider } from './simulation/store'
import { CreatorProvider } from './creator/store'
import { ToastHost } from './ToastHost'
import { clearTransientToasts } from './toast'
import { parsePublicLink, parsePublicPath, publicUrl, type PublicLink } from './public-web'

export type SectionKey =
  | '00-guide'
  | '01-foundations'
  | '02-components'
  | '03-website'
  | '04-storefront'
  | '05-buyer'
  | '06-seller-companion'
  | '07-courier'
  | '08-seller-console'
  | '09-operator-console'
  | '10-demo-flows'
  | '11-system-states'
  /** WEB-PARITY-01: the public browser Buyer (the Mobile Buyer app without its phone). Not a sidebar entry: the Storefront's Adulis logo and its address open it. */
  | '12-web-app'
  /** CRE-MOBILE-01 / CRE-UX-02: Creator mode as any fixture Creator Account (sidebar entry 13; the Prototype Guide and the Master Demo open it too). */
  | '13-creator'

const SECTIONS: { key: SectionKey; label: string; short: string }[] = [
  { key: '00-guide',           label: '00 — Prototype Guide',           short: '00' },
  { key: '01-foundations',     label: '01 — Foundations',               short: '01' },
  { key: '02-components',      label: '02 — Components',                short: '02' },
  { key: '03-website',         label: '03 — Company Website',           short: '03' },
  { key: '04-storefront',      label: '04 — Seller Storefront',         short: '04' },
  { key: '05-buyer',           label: '05 — Mobile — Buyer',            short: '05' },
  { key: '06-seller-companion',label: '06 — Mobile — Seller Companion', short: '06' },
  { key: '07-courier',         label: '07 — Mobile — Courier',          short: '07' },
  { key: '08-seller-console',  label: '08 — Seller Console',            short: '08' },
  { key: '09-operator-console',label: '09 — Operator Console',          short: '09' },
  { key: '10-demo-flows',      label: '10 — ADULIS MASTER DEMO',        short: '10' },
  { key: '11-system-states',   label: '11 — System States',              short: '11' },
  // CRE-UX-02 (FR-047): Creator mode as a visible prototype section (the Guide and the Master Demo still open it too).
  { key: '13-creator',         label: '13 — Mobile — Creator',          short: '13' },
]

function SectionContent({ active, onNavigate, demoTarget, onStartFlow, link, onHome, onWebNavigate }: { active: SectionKey; onNavigate: (s: string) => void; demoTarget?: string; onStartFlow: (id: FlowId) => void; link?: PublicLink; onHome: () => void; onWebNavigate: (link: PublicLink, replace?: boolean) => void }) {
  switch (active) {
    case '00-guide':            return <PrototypeGuide onNavigate={onNavigate} />
    case '01-foundations':      return <Foundations />
    case '02-components':       return <Components />
    case '03-website':          return <CompanyWebsite demoTarget={demoTarget} />
    case '04-storefront':       return <SellerStorefront demoTarget={demoTarget} link={link} onHome={onHome} />
    case '05-buyer':            return <MobileBuyer demoTarget={demoTarget} onNavigate={onNavigate} />
    case '06-seller-companion': return <MobileSellerCompanion demoTarget={demoTarget} onNavigate={onNavigate} />
    case '07-courier':          return <MobileCourier demoTarget={demoTarget} />
    case '08-seller-console':   return <SellerConsole demoTarget={demoTarget} />
    case '09-operator-console': return <OperatorConsole demoTarget={demoTarget} />
    case '10-demo-flows':       return <DemoFlows onStart={onStartFlow} onNavigate={onNavigate} />
    case '11-system-states':    return <SystemStates />
    case '12-web-app':          return <PublicBuyer link={link} onNavigate={onWebNavigate} />
    case '13-creator':          return <MobileCreator onNavigate={onNavigate} />
  }
}

/** How far Theme Lab keeps from the Website header's controls, and how far below the header it sits when moved. */
const HEADER_CLEARANCE = 8
const BELOW_HEADER_GAP = 10

/**
 * Keeps Theme Lab reachable while the Company Website's sticky header holds the top line. Wherever the header's own
 * controls would reach Theme Lab's usual place (its navigation does at some desktop widths), Theme Lab moves to just
 * below the header, 8 px from main's right edge; elsewhere it stays where index.css puts it. The position is written to
 * the element itself, so scrolling never re-renders the shell. Phones keep Theme Lab in the section bar.
 */
function useThemeLabClearOfWebsiteHeader(slot: RefObject<HTMLDivElement | null>, main: RefObject<HTMLElement | null>, active: SectionKey) {
  useEffect(() => {
    const element = slot.current
    const scroller = main.current
    if (!element || !scroller || active !== '03-website') return
    const wide = window.matchMedia('(min-width: 641px)')
    let frame = 0
    const place = () => {
      frame = 0
      const header = scroller.querySelector<HTMLElement>('.website-header')
      // Theme Lab's usual place, from index.css, with room around it.
      const style = getComputedStyle(element)
      const top = parseFloat(style.getPropertyValue('--theme-lab-top')) || 6
      const right = parseFloat(style.getPropertyValue('--theme-lab-right')) || 8
      const viewport = document.documentElement.clientWidth
      const usual = { left: viewport - right - 44 - HEADER_CLEARANCE, right: viewport - right + HEADER_CLEARANCE, top: top - HEADER_CLEARANCE, bottom: top + 44 + HEADER_CLEARANCE }
      const reached = wide.matches && !!header && [...header.querySelectorAll('button, a[href], input')].some(control => {
        const box = control.getBoundingClientRect()
        return box.width > 0 && box.left < usual.right && box.right > usual.left && box.top < usual.bottom && box.bottom > usual.top
      })
      if (!reached || !header) {
        delete element.dataset.belowHeader
        return
      }
      const edge = scroller.getBoundingClientRect().left + scroller.clientWidth
      element.style.setProperty('--theme-lab-below-top', `${Math.round(header.getBoundingClientRect().bottom) + BELOW_HEADER_GAP}px`)
      element.style.setProperty('--theme-lab-below-right', `${Math.round(viewport - edge) + 8}px`)
      element.dataset.belowHeader = ''
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(place)
    }
    place()
    // Scrolling, a change of Website page or view, and any change to main's size (window, sidebar, flow card).
    const content = new MutationObserver(schedule)
    content.observe(scroller, { childList: true, subtree: true })
    const size = new ResizeObserver(schedule)
    size.observe(scroller)
    scroller.addEventListener('scroll', schedule, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      content.disconnect()
      size.disconnect()
      scroller.removeEventListener('scroll', schedule)
      delete element.dataset.belowHeader
    }
  }, [slot, main, active])
}

export default function App() {
  // WEB-002: a shared public link (`?surface=storefront&seller=…`) opens that public surface, once; choosing any section from the sidebar drops it.
  const [publicLink, setPublicLink] = useState(() => {
    const link = parsePublicLink(location.search)
    if (link) return link
    // CRE-DISCOVERY-01: a short Creator / Promotion path (`/c/<slug>[/p/<slug>]`, the Creator's Share link) opens the public Buyer on that view; the
    // address is rewritten to the app's own route so refresh and Back work like every other public page (idempotent, so StrictMode's double call is harmless).
    const short = parsePublicPath(location.pathname, import.meta.env.BASE_URL)
    if (short) history.replaceState(null, '', publicUrl(short, { origin: location.origin, pathname: import.meta.env.BASE_URL, search: location.search }))
    return short
  })
  const [active, setActive] = useState<SectionKey>(publicLink ? (publicLink.surface === 'home' ? '03-website' : publicLink.surface === 'web' ? '12-web-app' : '04-storefront') : '10-demo-flows')
  useEffect(clearTransientToasts, [active]) // a Seller Console confirmation must not reappear inside the Buyer phone (BUG-S4-03)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [journey, setJourney] = useState<{ id: FlowId; stage: number } | null>(null)
  // FE-001: the ordinary prototype is the current MVP; the historical paid-commerce design is an explicit, labelled simulation.
  const [simulation, setSimulation] = useState(false)
  const flow =journey ? FLOW_DEFINITIONS.find(item => item.id === journey.id)! : null
  const flowStage = flow && journey ? flow.stages[journey.stage] : null
  const themeLabSlot = useRef<HTMLDivElement>(null)
  const mainArea = useRef<HTMLElement>(null)
  useThemeLabClearOfWebsiteHeader(themeLabSlot, mainArea, active)

  // WEB-FIX-01 / WEB-PARITY-01: the public browser Buyer is the only surface with URL state (History API). Its address is its route (src/public-web.ts), so a
  // refresh reopens the same page and Back/Forward walk the pages. `webOrigin` is where the prototype was when it was entered, so Back out of it returns there.
  const activeNow = useRef(active)
  activeNow.current = active
  const webOrigin = useRef<SectionKey>('10-demo-flows')
  const [popped, setPopped] = useState(0)
  const webNavigate = (link: PublicLink, replace = false) => {
    history[replace ? 'replaceState' : 'pushState'](null, '', publicUrl(link, location))
    setPublicLink(link)
  }
  const enterWeb = (link: PublicLink = { surface: 'web', view: 'home' }) => {
    if (activeNow.current !== '12-web-app') webOrigin.current = activeNow.current
    setJourney(null)
    webNavigate(link, activeNow.current === '12-web-app')
    setActive('12-web-app')
  }
  useEffect(() => {
    const onPop = () => {
      const link = parsePublicLink(location.search)
      if (link?.surface === 'web') { setJourney(null); setPublicLink(link); setActive('12-web-app'); setPopped(count => count + 1) }
      // Back out of the Web App: to the page it was entered from (a shared Storefront or Website link is read again; otherwise the section it came from).
      else if (activeNow.current === '12-web-app') { setPublicLink(link); setActive(link ? (link.surface === 'home' ? '03-website' : '04-storefront') : webOrigin.current) }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  // Leaving the Web App drops its address, so the rest of the prototype keeps its no-URL-state behaviour (a refresh returns to the Master Demo).
  useEffect(() => {
    if (active === '12-web-app' || new URLSearchParams(location.search).get('surface') !== 'web') return
    const dataset = new URLSearchParams(location.search).get('dataset')
    history.replaceState(null, '', `${location.pathname}${dataset ? `?dataset=${encodeURIComponent(dataset)}` : ''}`)
  }, [active])

  const startFlow = (id: FlowId) => {
    const definition = FLOW_DEFINITIONS.find(item => item.id === id)!
    setJourney({ id, stage: 0 })
    setSimulation(!!definition.simulation)
    setActive(definition.stages[0].section as SectionKey)
  }

  const moveFlow = (direction: -1 | 1) => {
    if (!journey || !flow) return
    const stage = Math.max(0, Math.min(flow.stages.length - 1, journey.stage + direction))
    setJourney({ ...journey, stage })
    setActive(flow.stages[stage].section as SectionKey)
  }

  return (
    <PrototypeModeProvider value={{ simulation, setSimulation }}>
    <SellerWorkspaceProvider>
    <SimulationProvider>
    <CreatorProvider>
    <div className={`app-shell flex h-screen overflow-hidden${journey ? ' flow-active' : ''}`} style={{ background: 'var(--color-background)', fontFamily: 'var(--font-body)' }}>
      {/* Sidebar */}
      <aside
        className="app-sidebar flex flex-col flex-shrink-0 border-r transition-all duration-300"
        style={{
          width: sidebarOpen ? 264 : 48,
          background: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
        }}
      >
        {/* Sidebar header */}
        <div
          className="flex items-center gap-3 px-4 border-b flex-shrink-0"
          style={{ height: 56, borderColor: 'var(--color-border)' }}
        >
          {sidebarOpen && (
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <AdulisLogo size={24} />
              <span className="font-display font-semibold text-sm tracking-wide" style={{ color: 'var(--color-text-primary)' }}>
                Adulis Prototype
              </span>
            </div>
          )}
          <button
            onClick={() => setSidebarOpen(o => !o)}
            className="flex-shrink-0 flex items-center justify-center rounded transition-colors hover:opacity-70"
            style={{ width: 28, height: 28, color: 'var(--color-text-muted)' }}
            aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          >
            {sidebarOpen ? <IconChevronLeft /> : <IconChevronRight />}
          </button>
        </div>

        {/* Nav items */}
        <nav className="app-section-nav flex-1 overflow-y-auto py-2" aria-label="Prototype sections">
          {SECTIONS.map(s => {
            const isActive = active === s.key
            return (
              <button
                key={s.key}
                onClick={() => { setJourney(null); setPublicLink(undefined); setActive(s.key) }}
                aria-current={isActive ? 'page' : undefined}
                aria-label={`${s.short} ${s.label.replace(/^\d+ — /, '')}`}
                className="w-full flex items-center gap-3 px-3 py-2 text-left transition-colors rounded-lg mx-1 mb-0.5"
                style={{
                  width: 'calc(100% - 8px)',
                  background: isActive ? 'var(--color-brand-muted)' : 'transparent',
                  color: isActive ? 'var(--color-brand-dark)' : 'var(--color-text-secondary)',
                }}
              >
                <span
                  className="flex-shrink-0 flex items-center justify-center rounded font-mono text-xs font-medium"
                  style={{
                    width: 28,
                    height: 28,
                    background: isActive ? 'var(--color-brand)' : 'var(--color-surface-raised)',
                    color: isActive ? 'var(--color-on-brand)' : 'var(--color-text-muted)',
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  {s.short}
                </span>
                {' '}
                {sidebarOpen && (
                  <span className="text-xs font-medium leading-tight truncate">{s.label.replace(/^\d+ — /, '')}</span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Sidebar footer */}
        {sidebarOpen && (
          <div className="flex-shrink-0 p-3 border-t" style={{ borderColor: 'var(--color-border)' }}>
            <div role="group" aria-label="Prototype mode" className="mb-2 flex gap-1 rounded-lg p-1 text-[11px] font-semibold" style={{ background: 'var(--color-surface-raised)' }}>
              {([[false, 'Current MVP'], [true, 'Internal simulation']] as const).map(([on, label]) => (
                <button key={label} type="button" aria-pressed={simulation === on} onClick={() => setSimulation(on)} className="min-h-8 flex-1 rounded-md px-1 leading-tight" style={{ background: simulation === on ? (on ? 'var(--color-warning-bg)' : 'var(--color-brand)') : 'transparent', color: simulation === on && !on ? 'var(--color-on-brand)' : 'var(--color-text-secondary)' }}>{label}</button>
              ))}
            </div>
            <div
              className="rounded-lg p-3 text-xs leading-relaxed"
              style={{ background: 'var(--color-surface-raised)', color: 'var(--color-text-muted)' }}
            >
              <div className="font-semibold mb-1" style={{ color: 'var(--color-text-secondary)', fontFamily: 'var(--font-mono)', fontSize: 10 }}>
                PROTOTYPE v0.1
              </div>
              {simulation ? 'INTERNAL SIMULATION · DEMO' : 'ADULIS MASTER DEMO'}
            </div>
          </div>
        )}
      </aside>

      {/* Theme Lab, the prototype's colour-system comparison (design evaluation), mounted once for every section. It
          floats at the top right, outside every surface's layout; `data-section` lets index.css place it beside a
          section's own top-right controls rather than over them, and the hook above keeps it clear of the Website's
          sticky header. On a phone it sits at the end of the section bar. */}
      <div ref={themeLabSlot} className="app-topbar" data-section={active}>
        <ThemeLab />
      </div>

      {/* Main content. `data-section` lets index.css's responsive rules address a section without changing it. */}
      <main ref={mainArea} data-section={active} data-simulation={simulation ? 'on' : undefined} className={`app-main relative flex-1 overflow-y-auto ${active === '09-operator-console' ? 'operator-viewport' : ''}`}>
        <StoryProvider stage={stageFor(journey?.id, journey?.stage ?? 0)}>
          <SectionContent key={`${active}-${journey?.stage ?? 'standard'}${active === '12-web-app' ? `-${popped}` : ''}`} active={active} onNavigate={(s) => { setJourney(null); setActive(s as SectionKey) }} demoTarget={flowStage?.target} onStartFlow={startFlow} link={publicLink} onHome={() => enterWeb()} onWebNavigate={webNavigate} />
        </StoryProvider>
        {/* The public browser Buyer always shows the current MVP (PublicBuyer), so the simulation badge stays out of it. */}
        {active !== '12-web-app' && <SimulationBadge />}
      </main>

      {/* The guided-flow card. On desktop it floats over the bottom-right corner. Below desktop widths index.css docks it
          under main, in its own row of the shell, so it never covers the product (WO-007). */}
      {journey && flow && flowStage && (
        <div className="flow-guide fixed bottom-5 right-5 z-[500] w-96 rounded-2xl border border-border bg-surface p-4 shadow-xl" role="dialog" aria-label="Guided prototype flow">
          <div className="flow-guide-head flex items-start justify-between"><div className="flow-guide-heading"><div className="font-mono text-[10px] font-bold uppercase tracking-wider text-brand-text">Flow {flow.id} · Step {journey.stage + 1} of {flow.stages.length}</div><div className="flow-guide-title mt-1 font-display text-lg font-semibold">{flowStage.title}</div></div><button onClick={() => setJourney(null)} aria-label="Close guided flow" className="flow-guide-close flex h-7 w-7 items-center justify-center rounded-full bg-surface-raised text-text-muted">×</button></div>
          <p className="flow-guide-instruction mt-2 text-xs leading-relaxed text-text-secondary">{flowStage.instruction}</p>
          <div className="flow-guide-actions mt-4 flex items-center gap-2"><button disabled={journey.stage === 0} onClick={() => moveFlow(-1)} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-text-secondary disabled:opacity-40">Previous</button><span className="flex-1" />{journey.stage < flow.stages.length - 1 ? <button onClick={() => moveFlow(1)} className="rounded-lg bg-brand px-3 py-2 text-xs font-semibold text-on-brand">Next frame →</button> : <button onClick={() => { setJourney(null); setActive('10-demo-flows') }} className="rounded-lg bg-success px-3 py-2 text-xs font-semibold text-on-status">Finish demo</button>}</div>
        </div>
      )}
      {/* UX-FEEDBACK-01 / STAB-003: the one shared toast host and the persistent "Not saved" note, for every section. */}
      <ToastHost />
    </div>
    </CreatorProvider>
    </SimulationProvider>
    </SellerWorkspaceProvider>
    </PrototypeModeProvider>
  )
}

/* ─── Shared micro-components ─── */

export function AdulisLogo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-label="Adulis">
      <rect width="32" height="32" rx="8" fill="var(--color-brand)" />
      <path
        d="M9 23L16 9L23 23"
        stroke="var(--color-on-brand)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11.5 18.5H20.5"
        stroke="var(--color-on-brand)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

function IconChevronLeft() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M10 12L6 8L10 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function IconChevronRight() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M6 4L10 8L6 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
