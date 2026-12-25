import { navigatePlaanPath } from '../../lib/navigate'
import { TidyMistWash, TidyPaintCluster } from './TidyAccentBlocks'
import { LegalLinks } from './LegalLinks'

export function LandingClosingCta({
  signedIn,
  workspaceHref,
}: {
  signedIn: boolean
  workspaceHref: string
}) {
  const handleRoute = (event: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    event.preventDefault()
    navigatePlaanPath(path)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  return (
    <footer className="relative overflow-hidden bg-canvas">
      {/* Closing atmospheric mist band flanked by stepped color blocks + giant wordmark */}
      <div className="relative pt-24 pb-0 sm:pt-32">
        <TidyMistWash />

        <TidyPaintCluster
          shape="footer-left"
          className="-left-[40px] top-[80px] hidden h-[240px] w-[220px] sm:block lg:h-[280px] lg:w-[280px]"
        />
        <TidyPaintCluster
          shape="footer-right"
          className="-right-[40px] top-[135px] hidden h-[265px] w-[215px] sm:block lg:h-[307px] lg:w-[260px]"
        />

        <div className="relative z-10 mx-auto max-w-[1280px] px-5 text-center sm:px-8">
          <h2 className="text-[clamp(2.4rem,5vw,4.15rem)] leading-[1.02] font-normal tracking-[-0.055em] text-ink">
            Let’s move your
            <br />
            operations forward
          </h2>

          <div className="mt-7">
            <a
              href="/contact-sales"
              onClick={(event) => handleRoute(event, '/contact-sales')}
              className="inline-flex h-10 items-center justify-center rounded-[4px] bg-primary px-5 text-[13.5px] font-medium text-primary-foreground transition-colors duration-200 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Contact sales
            </a>
          </div>
        </div>

        {/* Giant architectural wordmark rising across the mist horizon (exact Tidy footer motif) */}
        <div
          aria-hidden="true"
          className="relative z-10 mx-auto mt-20 flex max-w-[1360px] items-end justify-center overflow-hidden px-4 select-none sm:mt-28 lg:mt-36"
        >
          <span className="translate-y-[8%] text-[clamp(4.6rem,20vw,18rem)] leading-[0.82] font-normal tracking-[-0.065em] text-ink-subtle/40">
            Mandren
          </span>
        </div>
      </div>

      {/* Ultra-minimal single-row bottom footer bar matching tidydesign.co */}
      <div className="relative z-20 border-t border-hairline/80 bg-canvas/92 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-5 py-5 text-[12.5px] text-ink-tertiary sm:px-8">
          <span>© 2026 Mandren</span>

          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <a href="/landing#faq" className="transition-colors hover:text-ink">
              FAQ
            </a>
            <a
              href="/contact-sales"
              onClick={(event) => handleRoute(event, '/contact-sales')}
              className="transition-colors hover:text-ink"
            >
              Contact sales
            </a>
            <a
              href={workspaceHref}
              onClick={(event) => handleRoute(event, workspaceHref)}
              className="transition-colors hover:text-ink"
            >
              {signedIn ? 'Open workspace' : 'Sign in'}
            </a>
          </nav>
          <LegalLinks />
        </div>
      </div>
    </footer>
  )
}
