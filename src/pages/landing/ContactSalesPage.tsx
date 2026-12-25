import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, CheckCircle2 } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Input, Textarea } from '../../components/ui/Input'
import { MandrenLogo } from '../../components/ui/MandrenLogo'
import { navigatePlaanPath } from '../../lib/navigate'
import { platformService } from '../../services/platformService'
import { LegalLinks } from './LegalLinks'

interface FormState {
  fullName: string
  workEmail: string
  company: string
  message: string
}

const INITIAL_FORM: FormState = {
  fullName: '',
  workEmail: '',
  company: '',
  message: '',
}

export function ContactSalesPage({ signedIn }: { signedIn: boolean }) {
  const workspaceHref = signedIn ? '/' : '/login'
  const [form, setForm] = useState<FormState>(INITIAL_FORM)
  const [error, setError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    document.title = 'Contact sales · Mandren'
  }, [])

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    if (error) setError(null)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    const name = form.fullName.trim()
    const email = form.workEmail.trim()
    const company = form.company.trim()

    if (!name || !email || !company) {
      setError('Please enter your name, work email, and company.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid email address.')
      return
    }

    setError(null)
    setSubmitting(true)
    try {
      await platformService.submitSalesInquiry({
        fullName: name,
        workEmail: email,
        company,
        notes: form.message.trim() || undefined,
      })
      setSubmitted(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your inquiry could not be sent. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const goHome = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    navigatePlaanPath('/landing')
  }

  return (
    <div className="flex min-h-screen w-full flex-col justify-between bg-canvas px-6 py-8 text-ink md:px-10 md:py-10">
      <header className="flex items-center justify-between gap-4">
        <a
          href="/landing"
          aria-label="Mandren home"
          onClick={goHome}
          className="inline-flex items-center rounded transition-opacity duration-150 hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
        >
          <MandrenLogo className="text-[20px]" />
        </a>

        <a
          href="/landing"
          onClick={goHome}
          className="group inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium text-ink-subtle transition-all duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)] hover:bg-surface-2 hover:text-ink active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none"
        >
          <ArrowLeft
            className="size-3.5 transition-transform duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)] group-hover:-translate-x-1 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
            aria-hidden="true"
          />
          <span>Back to home</span>
        </a>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center py-12 md:py-16">
        <div className="mx-auto w-full max-w-[440px] rounded-xl border border-hairline bg-surface-1 p-8 shadow-card sm:p-10">
          {submitted ? (
            <div className="text-center">
              <span className="mx-auto mb-4 flex size-10 items-center justify-center rounded-full bg-success-soft text-success">
                <CheckCircle2 className="size-5" aria-hidden="true" />
              </span>
              <h1 className="text-headline text-ink">Message received</h1>
              <p className="mt-2 text-sm text-ink-subtle">
                Thanks, {form.fullName.trim()}. We&apos;ll reach out to {form.workEmail.trim()} soon.
              </p>

              <div className="mt-7 space-y-2.5">
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  onClick={() => navigatePlaanPath('/landing')}
                >
                  Back to home
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="md"
                  className="w-full"
                  onClick={() => {
                    setSubmitted(false)
                    setForm(INITIAL_FORM)
                  }}
                >
                  Send another message
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-7 text-center">
                <h1 className="text-headline text-ink">Contact sales</h1>
                <p className="mt-2 text-sm text-ink-subtle">
                  Tell us about your team and we&apos;ll get back to you.
                </p>
              </div>

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {error && <Alert variant="destructive">{error}</Alert>}

                <Input
                  label="Full name"
                  type="text"
                  autoComplete="name"
                  placeholder="Rohan Mehta"
                  value={form.fullName}
                  maxLength={120}
                  required
                  disabled={submitting}
                  onChange={(e) => update('fullName', e.target.value)}
                />

                <Input
                  label="Work email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@company.com"
                  value={form.workEmail}
                  maxLength={160}
                  required
                  disabled={submitting}
                  onChange={(e) => update('workEmail', e.target.value)}
                />

                <Input
                  label="Company"
                  type="text"
                  autoComplete="organization"
                  placeholder="Company name"
                  value={form.company}
                  maxLength={160}
                  required
                  disabled={submitting}
                  onChange={(e) => update('company', e.target.value)}
                />

                <Textarea
                  label="Message (optional)"
                  rows={3}
                  placeholder="How can we help?"
                  value={form.message}
                  maxLength={4000}
                  disabled={submitting}
                  onChange={(e) => update('message', e.target.value)}
                />

                <div className="pt-2">
                  <Button type="submit" variant="primary" size="lg" className="w-full" isLoading={submitting}>
                    Submit
                  </Button>
                </div>
                <p className="text-xs leading-relaxed text-ink-subtle">
                  We use your details to respond to your inquiry. Read our{' '}
                  <a href="/privacy" target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-2">
                    privacy policy (opens in a new tab)
                  </a>.
                </p>
              </form>

              <div className="mt-5 flex items-center justify-center border-t border-hairline/60 pt-4 text-xs text-ink-subtle">
                <span>Already have an account?&nbsp;</span>
                <a
                  href={workspaceHref}
                  className="font-medium text-primary hover:text-primary-hover"
                >
                  {signedIn ? 'Open workspace' : 'Log in'}
                </a>
              </div>
            </>
          )}
        </div>
      </main>

      <footer className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pb-1 text-xs text-ink-subtle">
        <span>Mandren Manufacturing &amp; Operations</span>
        <LegalLinks />
      </footer>
    </div>
  )
}
