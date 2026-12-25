import { useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  Menu,
  X,
} from 'lucide-react'
import { MandrenLogo } from '../../components/ui/MandrenLogo'
import { cn } from '../../lib/cn'
import { navigatePlaanPath } from '../../lib/navigate'
import {
  PLATFORM_GROUPS,
  PLATFORM_MODULES,
  type PlatformModule,
} from './platformModules'

const GROUPED_COLUMNS = PLATFORM_GROUPS.map((heading) => ({
  heading,
  items: PLATFORM_MODULES.filter((mod) => mod.group === heading),
}))

function PlatformMenuRow({
  item,
  onSelect,
}: {
  item: PlatformModule
  onSelect: (event: React.MouseEvent<HTMLAnchorElement>, path: string) => void
}) {
  const Icon = item.icon
  const href = `/platform/${item.id}`
  return (
    <a
      href={href}
      onClick={(event) => onSelect(event, href)}
      className="group -mx-2 flex items-center gap-x-3 rounded-[8px] px-2 py-2.5 no-underline outline-none transition-colors duration-150 hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-2 focus-visible:outline-primary motion-reduce:transition-none"
    >
      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-[6px] bg-surface-2 text-ink transition-colors duration-200 group-hover:bg-inverse-canvas group-hover:text-inverse-ink group-focus-visible:bg-inverse-canvas group-focus-visible:text-inverse-ink motion-reduce:transition-none">
        <Icon className="size-4 stroke-[1.6]" aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-y-0.5">
        <span className="text-[14px] leading-tight font-medium text-ink">{item.label}</span>
        <span className="truncate text-[12.5px] leading-[18px] text-ink-subtle">
          {item.navSubtitle}
        </span>
      </span>
    </a>
  )
}

/**
 * Floating rounded-[14px] navbar inspired by tidydesign.co,
 * keeping the exact same Platform menu items and interactive dropdown.
 */
export function LandingNavbar({
  signedIn,
  workspaceHref,
}: {
  signedIn: boolean
  workspaceHref: string
}) {
  const [platformOpen, setPlatformOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const closeTimerRef = useRef<number | null>(null)
  const openedByHoverAtRef = useRef<number>(0)
  const containerRef = useRef<HTMLDivElement>(null)

  const handleRouteClick = (event: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    event.preventDefault()
    setPlatformOpen(false)
    setMobileOpen(false)
    navigatePlaanPath(path)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  const cancelClose = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }

  const scheduleClose = () => {
    cancelClose()
    closeTimerRef.current = window.setTimeout(() => {
      setPlatformOpen(false)
    }, 150)
  }

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPlatformOpen(false)
        setMobileOpen(false)
      }
    }
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setPlatformOpen(false)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onPointerDown)
      cancelClose()
    }
  }, [])

  return (
    <div ref={containerRef} className="sticky top-0 z-40 px-3 pt-3 sm:px-6 sm:pt-4">
      <header
        aria-label="Mandren website"
        className={cn(
          'relative mx-auto grid min-h-[64px] max-w-[1280px] grid-cols-[1fr_auto] items-center rounded-[14px] border px-4 py-2 transition-[background-color,border-color,box-shadow] duration-200 sm:px-5',
          scrolled || platformOpen || mobileOpen
            ? 'border-hairline bg-surface-1/90 shadow-[0_10px_30px_-20px_rgba(23,23,33,0.22)] backdrop-blur-md'
            : 'border-hairline/75 bg-surface-1/72 backdrop-blur-md',
        )}
      >
        <div className="flex items-center gap-8 justify-self-start">
          <a
            href="/landing"
            aria-label="Mandren home"
            onClick={(event) => handleRouteClick(event, '/landing')}
            className="inline-flex shrink-0 items-center transition-opacity duration-200 hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary motion-reduce:transition-none"
          >
            <MandrenLogo className="text-[18px]" />
          </a>
          <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
            <div
              onMouseEnter={() => {
                cancelClose()
                if (!platformOpen) {
                  openedByHoverAtRef.current = performance.now()
                  setPlatformOpen(true)
                }
              }}
              onMouseLeave={scheduleClose}
            >
              <button
                type="button"
                aria-expanded={platformOpen}
                aria-controls="mega-platform"
                onClick={(event) => {
                  if (event.detail > 0 && platformOpen && performance.now() - openedByHoverAtRef.current < 300) return
                  setPlatformOpen((prev) => !prev)
                }}
                className={cn(
                  'inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[8px] px-3.5 text-[14px] font-normal transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none',
                  platformOpen ? 'bg-surface-2 text-ink' : 'text-ink-subtle hover:text-ink',
                )}
              >
                <span>Platform</span>
                <ChevronDown
                  className={cn(
                    'size-3.5 transition-transform duration-200 motion-reduce:transition-none',
                    platformOpen && 'rotate-180',
                  )}
                  aria-hidden="true"
                />
              </button>

              {platformOpen && (
                <div id="mega-platform" className="absolute left-0 top-full w-full max-w-[920px] pt-2.5">
                  <div className="animate-ramp-nav-panel grid grid-cols-3 gap-x-8 rounded-[14px] border border-hairline bg-surface-1 px-8 py-7 shadow-[0_24px_60px_-24px_rgba(23,23,33,0.28)]">
                    {GROUPED_COLUMNS.map((col) => (
                      <div key={col.heading}>
                        <p className="border-b border-hairline pb-2.5 text-[12px] font-medium text-ink-tertiary">
                          {col.heading}
                        </p>
                        <div className="mt-3 space-y-1">
                          {col.items.map((item) => (
                            <PlatformMenuRow key={item.id} item={item} onSelect={handleRouteClick} />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <a
              href="/landing#faq"
              onClick={() => setPlatformOpen(false)}
              className="inline-flex h-10 items-center rounded-[8px] px-3.5 text-[14px] text-ink-subtle transition-colors duration-200 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              FAQ
            </a>
          </nav>
        </div>

        {/* Right — Sign in + primary Contact sales */}
        <div className="hidden items-center gap-2 justify-self-end lg:flex">
          <a
            href={workspaceHref}
            onClick={(event) => handleRouteClick(event, workspaceHref)}
            className="inline-flex h-[38px] items-center justify-center rounded-[6px] px-3.5 text-[14px] font-normal text-ink-subtle transition-colors duration-200 hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {signedIn ? 'Open workspace' : 'Sign in'}
          </a>
          <a
            href="/contact-sales"
            onClick={(event) => handleRouteClick(event, '/contact-sales')}
            className="inline-flex h-[38px] items-center justify-center rounded-[6px] bg-primary px-4 text-[14px] font-medium text-primary-foreground transition-colors duration-200 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Contact sales
          </a>
        </div>

        {/* Mobile menu trigger */}
        <button
          type="button"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          aria-controls="mobile-navigation"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex size-10 cursor-pointer items-center justify-center rounded-[8px] border border-hairline bg-surface-1 text-ink justify-self-end lg:hidden"
        >
          {mobileOpen ? <X className="size-4.5" /> : <Menu className="size-4.5" />}
        </button>

        {/* Mobile navigation sheet */}
        {mobileOpen && (
          <nav id="mobile-navigation" aria-label="Main navigation" className="col-span-2 mt-3 max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain border-t border-hairline pt-4 pb-2 lg:hidden">
            <div className="space-y-4">
              <a
                href="/landing#faq"
                onClick={() => setMobileOpen(false)}
                className="block rounded-[6px] px-2 py-2 text-[14px] font-medium text-ink hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-primary"
              >
                FAQ
              </a>
              {GROUPED_COLUMNS.map((col) => (
                <div key={col.heading}>
                  <p className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-tertiary">
                    {col.heading}
                  </p>
                  <div className="space-y-0.5">
                    {col.items.map((item) => (
                      <PlatformMenuRow
                        key={item.label}
                        item={item}
                        onSelect={handleRouteClick}
                      />
                    ))}
                  </div>
                </div>
              ))}

              <div className="flex flex-col gap-2 border-t border-hairline pt-4">
                <a
                  href="/contact-sales"
                  onClick={(event) => handleRouteClick(event, '/contact-sales')}
                  className="inline-flex h-10 items-center justify-center rounded-[6px] bg-primary px-4 text-[14px] font-medium text-primary-foreground"
                >
                  Contact sales
                </a>
                <a
                  href={workspaceHref}
                  onClick={(event) => handleRouteClick(event, workspaceHref)}
                  className="inline-flex h-10 items-center justify-center rounded-[6px] border border-hairline bg-surface-1 px-4 text-[14px] font-medium text-ink"
                >
                  {signedIn ? 'Open workspace' : 'Sign in'}
                </a>
              </div>
            </div>
          </nav>
        )}
      </header>
    </div>
  )
}
