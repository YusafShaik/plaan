import { useEffect, type ReactNode } from 'react'
import { LandingNavbar } from './LandingNavbar'
import { LegalLinks } from './LegalLinks'
import './landing-fonts.css'

const operator = import.meta.env.VITE_LEGAL_BUSINESS_NAME?.trim() || 'Mandren'
const privacyEmail = import.meta.env.VITE_PRIVACY_EMAIL?.trim()
const contactAddress = import.meta.env.VITE_LEGAL_ADDRESS?.trim()

function PolicySection({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-hairline pt-6">
      <h2 className="text-xl font-medium tracking-tight text-ink">{heading}</h2>
      {children}
    </section>
  )
}

const policyLink = 'font-medium text-primary underline underline-offset-4 hover:text-primary-hover'

function PrivacyPolicy() {
  return (
    <>
      <p>This policy explains how {operator} handles personal information when you visit Mandren, send an inquiry, or use a workspace.</p>

      <PolicySection heading="Information we collect and use">
        <ul className="list-disc space-y-2 pl-5">
          <li><strong>Sales inquiries.</strong> We use your name, work email, company and any message you provide to respond and follow up about your request.</li>
          <li><strong>Workspace accounts.</strong> We use profile, organization, role and sign-in information to manage access, provide account recovery and operate your workspace.</li>
          <li><strong>Workspace records.</strong> Your organization decides what business records, contacts and documents it enters into Mandren. We process those records to provide the workspace as directed by your organization.</li>
          <li><strong>Technical information.</strong> Service and infrastructure logs can include request details, timestamps and IP addresses. Where collected, we use them to keep the service available, troubleshoot problems and prevent abuse.</li>
        </ul>
      </PolicySection>

      <PolicySection heading="Who can access information">
        <p>Authorized Mandren staff can access records needed to respond to inquiries or operate the service. Workspace access depends on the roles your organization assigns. Hosting, storage and email delivery providers may handle the information needed to provide those services. We may also disclose information when required by law.</p>
      </PolicySection>

      <PolicySection heading="How long information is kept">
        <p>Retention depends on the purpose of the record, the length of your organization’s service relationship and applicable legal obligations. Contact us for details about a specific record or request.</p>
      </PolicySection>

      <PolicySection heading="Your choices and privacy requests">
        <p>You can ask to access, correct or delete personal information, or raise a privacy concern. Available rights depend on applicable law. For records your organization manages in Mandren, contact your workspace administrator as well.</p>
        <p>
          {privacyEmail ? (
            <>Email <a href={`mailto:${privacyEmail}`} className={policyLink}>{privacyEmail}</a> for privacy requests.</>
          ) : (
            <>Use the <a href="/contact-sales" className={policyLink}>contact form</a> and identify your message as a privacy request.</>
          )}
        </p>
        {contactAddress && <p>{contactAddress}</p>}
      </PolicySection>

      <PolicySection heading="Cookies and browser storage">
        <p>See <a href="/cookies" className={policyLink}>Cookies and browser storage</a> for what Mandren saves on your device and how to remove it.</p>
      </PolicySection>
    </>
  )
}

function CookiePolicy() {
  return (
    <>
      <p>Mandren uses first-party browser storage for sign-in, workspace navigation and offline features. Analytics and advertising tracking are disabled in Mandren.</p>

      <PolicySection heading="What is stored on your device">
        <dl className="space-y-4">
          <div>
            <dt className="font-medium text-ink">Sign-in and workspace details</dt>
            <dd>Local storage holds session tokens, an account summary and workspace settings. Signing out clears these values from the browser. Server-side session expiry can end access before the browser data is cleared.</dd>
          </div>
          <div>
            <dt className="font-medium text-ink">Navigation and active tabs</dt>
            <dd>Session storage holds workspace tab state and pending navigation for the current browser tab.</dd>
          </div>
          <div>
            <dt className="font-medium text-ink">Offline kiosk and application files</dt>
            <dd>The kiosk stores queued actions on the device until they sync. The browser may also retain application files in its cache. Clear Mandren’s site data in your browser settings to remove these files.</dd>
          </div>
        </dl>
      </PolicySection>

      <PolicySection heading="Manage storage">
        <p>You can block or clear site storage from your browser settings. Clearing site data signs you out and can remove unsynced kiosk actions.</p>
      </PolicySection>
    </>
  )
}

export function LegalPage({ path, signedIn }: { path: '/privacy' | '/cookies'; signedIn: boolean }) {
  const isPrivacy = path === '/privacy'
  const title = isPrivacy ? 'Privacy policy' : 'Cookies and browser storage'

  useEffect(() => {
    document.title = `${title} · Mandren`
  }, [title])

  return (
    <div className="landing-theme min-h-screen bg-canvas text-ink">
      <a href="#policy" className="sr-only z-50 rounded-md bg-surface-1 px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Skip to content
      </a>
      <LandingNavbar signedIn={signedIn} workspaceHref={signedIn ? '/' : '/login'} />
      <main id="policy" className="mx-auto max-w-[760px] px-5 pt-14 pb-16 sm:px-8 sm:pt-20 sm:pb-24">
        <h1 className="mb-6 text-[clamp(2.4rem,5vw,3.8rem)] leading-[1.05] tracking-[-0.045em]">{title}</h1>
        <div className="space-y-8 text-[15.5px] leading-[1.65] text-ink-subtle">
          {isPrivacy ? <PrivacyPolicy /> : <CookiePolicy />}
        </div>
      </main>
      <footer className="mx-auto max-w-[760px] border-t border-hairline px-5 py-5 text-sm text-ink-subtle sm:px-8">
        <LegalLinks />
      </footer>
    </div>
  )
}
