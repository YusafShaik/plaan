import { useEffect } from 'react'
import { ArrowRight, AppWindow } from 'lucide-react'
import './landing-fonts.css'
import { LandingNavbar } from './LandingNavbar'
import { LandingClosingCta } from './LandingClosingCta'
import { getPlatformModule } from './platformModules'
import { navigatePlaanPath } from '../../lib/navigate'

/**
 * Dedicated public detail screen for each Platform option (/platform/:moduleId),
 * styled strictly in the tidydesign.co light-mode + Instrument Sans design system.
 */
export function PlatformModulePage({
  signedIn,
  moduleId,
}: {
  signedIn: boolean
  moduleId?: string
}) {
  const workspaceHref = signedIn ? '/' : '/login'
  const mod = getPlatformModule(moduleId)
  const Icon = mod.icon

  useEffect(() => {
    document.title = `${mod.label} · Mandren`
  }, [mod.label])

  const handleRoute = (event: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    event.preventDefault()
    navigatePlaanPath(path)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  return (
    <div id="top" className="landing-theme min-h-screen bg-canvas text-ink">
      <a
        href="#platform-main"
        className="sr-only z-50 rounded-md bg-surface-1 px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>

      <LandingNavbar signedIn={signedIn} workspaceHref={workspaceHref} />

      <main id="platform-main">
        <section className="-mt-[78px] bg-canvas pt-[168px] pb-8 sm:-mt-[80px] sm:pt-[188px] sm:pb-12">
          <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-end lg:gap-12">
              <div>
                <p className="inline-flex items-center gap-2 text-[13px] font-medium text-ink-subtle">
                  <Icon className="size-4 stroke-[1.65] text-ink" aria-hidden="true" />
                  <span>{mod.group} · {mod.label}</span>
                </p>
                <h1 className="mt-4 text-[clamp(2.4rem,5.4vw,4.4rem)] leading-[1.01] font-normal tracking-[-0.055em] text-balance text-ink">
                  {mod.headline}
                </h1>
              </div>

              <div className="max-w-[490px] lg:justify-self-end">
                <p className="text-[16px] leading-[1.58] text-ink-subtle sm:text-[17.5px]">
                  {mod.summary}
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <a
                    href="/contact-sales"
                    onClick={(event) => handleRoute(event, '/contact-sales')}
                    className="group inline-flex h-11 items-center justify-center gap-2 rounded-[4px] bg-primary px-6 text-[14px] font-medium text-primary-foreground transition-colors duration-200 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <span>Contact sales</span>
                    <ArrowRight
                      className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </a>

                  <a
                    href={workspaceHref}
                    onClick={(event) => handleRoute(event, workspaceHref)}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-[4px] border border-hairline bg-surface-1 px-6 text-[14px] font-medium text-ink transition-colors duration-200 hover:border-hairline-strong hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <AppWindow className="size-4 stroke-[1.6] text-ink-subtle" aria-hidden="true" />
                    <span>{signedIn ? 'Open workspace' : 'Sign in'}</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Clean feature breakdown inside calm tinted Tidy slab */}
        <section
          aria-labelledby="module-features-heading"
          className="mx-auto max-w-[1280px] px-5 pt-6 pb-16 sm:px-8 sm:pt-10 sm:pb-24"
        >
          <div className="rounded-[14px] border border-hairline/80 bg-surface-2 px-7 py-12 sm:px-12 sm:py-16 lg:px-16">
            <div className="grid gap-10 lg:grid-cols-[minmax(0,0.45fr)_minmax(0,1fr)] lg:gap-12">
              <div>
                <h2
                  id="module-features-heading"
                  className="text-[clamp(1.85rem,3vw,2.6rem)] leading-[1.06] font-normal tracking-[-0.045em] text-ink"
                >
                  What’s included
                  <br />
                  in {mod.label}.
                </h2>
              </div>

              <div className="divide-y divide-hairline">
                {mod.features.map((feature) => (
                  <div key={feature.label} className="py-5 first:pt-0 last:pb-0">
                    <h3 className="text-[16px] font-medium tracking-[-0.015em] text-ink">
                      {feature.label}
                    </h3>
                    <p className="mt-1 max-w-[540px] text-[14.5px] leading-[1.58] text-ink-subtle">
                      {feature.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <LandingClosingCta signedIn={signedIn} workspaceHref={workspaceHref} />
      </main>
    </div>
  )
}
