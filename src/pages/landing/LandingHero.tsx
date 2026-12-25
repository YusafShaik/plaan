import { ArrowRight, AppWindow } from 'lucide-react'
import { navigatePlaanPath } from '../../lib/navigate'
import { LandingWorkspacePreview } from './LandingProductPreview'
import { TidyMistWash, TidyPaintCluster } from './TidyAccentBlocks'

export function LandingHero({
  signedIn,
  workspaceHref,
}: {
  signedIn: boolean
  workspaceHref: string
}) {
  return (
    <section
      aria-labelledby="landing-hero-title"
      className="relative -mt-[78px] overflow-hidden bg-canvas pt-[148px] pb-16 sm:-mt-[80px] sm:pt-[168px] sm:pb-24"
    >
      {/* Calm monochrome mist horizon wash */}
      <TidyMistWash />

      {/* Exact tidydesign.co stepped pigment edge shapes (upper + lower pairs) */}
      <TidyPaintCluster
        shape="hero-left"
        className="-left-[26px] top-[120px] hidden h-[360px] w-[210px] sm:block lg:h-[400px] lg:w-[243px]"
      />
      <TidyPaintCluster
        shape="hero-right"
        className="-right-[26px] top-[64px] hidden h-[370px] w-[210px] sm:block lg:h-[410px] lg:w-[243px]"
      />
      <TidyPaintCluster
        shape="small-left"
        className="-left-[26px] top-[660px] hidden h-[200px] w-[132px] lg:block lg:h-[220px] lg:w-[150px]"
      />
      <TidyPaintCluster
        shape="small-right"
        className="-right-[14px] top-[740px] hidden h-[175px] w-[116px] lg:block lg:h-[190px] lg:w-[130px]"
      />

      {/* Centered Instrument Sans display hero copy */}
      <div className="relative z-10 mx-auto max-w-[1280px] px-5 text-center sm:px-8">
        <h1
          id="landing-hero-title"
          className="mx-auto max-w-[920px] text-[clamp(2.9rem,7.2vw,6.1rem)] leading-[0.97] font-normal tracking-[-0.06em] text-ink"
        >
          Operating system
          <br />
          for physical goods.
        </h1>

        <p className="mx-auto mt-6 max-w-[560px] text-[16px] leading-[1.52] text-ink-subtle sm:text-[18.5px]">
          A complete operations workspace in your browser.
          <br className="hidden sm:block" />{' '}
          Procurement, inventory, production, quality, and GST together.
        </p>

        {/* Crisp Tidy-style side-by-side button pair */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <a
            href="/contact-sales"
            onClick={(event) => {
              event.preventDefault()
              navigatePlaanPath('/contact-sales')
            }}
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
            onClick={(event) => {
              if (workspaceHref.startsWith('/')) {
                event.preventDefault()
                navigatePlaanPath(workspaceHref)
              }
            }}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-[4px] border border-hairline bg-surface-1 px-6 text-[14px] font-medium text-ink transition-colors duration-200 hover:border-hairline-strong hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <AppWindow className="size-4 stroke-[1.6] text-ink-subtle" aria-hidden="true" />
            <span>{signedIn ? 'Open workspace' : 'Sign in'}</span>
          </a>
        </div>

        <p className="mt-5 text-[12.5px] text-ink-tertiary">
          Built for manufacturing, distribution, and retail operations.
        </p>
      </div>

      <div className="relative z-10 mx-auto mt-12 max-w-[1160px] px-4 sm:mt-14 sm:px-8">
        <LandingWorkspacePreview />
      </div>
    </section>
  )
}
