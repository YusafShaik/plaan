import { useEffect } from 'react'
import './landing-fonts.css'
import { LandingNavbar } from './LandingNavbar'
import { LandingHero } from './LandingHero'
import { LandingShowcaseSections } from './LandingShowcaseSections'
import { LandingFaq } from './LandingFaq'
import { LandingClosingCta } from './LandingClosingCta'

/**
 * Mandren public landing page:
 *   Visual reference: tidydesign.co (light mode)
 *   Type:             Instrument Sans (scoped strictly to .landing-theme)
 *   Product previews: Responsive samples of Mandren workflows
 *   Navigation:       Floating Tidy-style header keeping the exact Platform menu items
 */
export function LandingPage({ signedIn }: { signedIn: boolean }) {
  const workspaceHref = signedIn ? '/' : '/login'

  useEffect(() => {
    document.title = 'Mandren · Operating system for physical goods'
  }, [])

  return (
    <div id="top" className="landing-theme min-h-screen bg-canvas text-ink">
      <a
        href="#landing-main"
        className="sr-only z-50 rounded-md bg-surface-1 px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>

      <LandingNavbar signedIn={signedIn} workspaceHref={workspaceHref} />

      <main id="landing-main">
        <LandingHero signedIn={signedIn} workspaceHref={workspaceHref} />
        <LandingShowcaseSections />
        <LandingFaq />
        <LandingClosingCta signedIn={signedIn} workspaceHref={workspaceHref} />
      </main>
    </div>
  )
}
