import { useEffect, useState, type FormEvent, type MouseEvent } from 'react'
import { ArrowLeft } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Alert } from '../components/ui/Alert'
import { MandrenLogo } from '../components/ui/MandrenLogo'
import { authService } from '../services/authService'
import { toast } from '../lib/feedback'
import { navigatePlaanPath } from '../lib/navigate'
import { LegalLinks } from './landing/LegalLinks'

type AuthMode = 'login' | 'forgot' | 'reset'

const AUTH_TITLES: Record<AuthMode, string> = {
  login: 'Log in',
  forgot: 'Reset password',
  reset: 'Set new password',
}

export function LoginPage() {
  const { login, isLoading } = useAuth()
  const [resetToken, setResetToken] = useState(() => {
    return window.location.pathname === '/login'
      ? new URLSearchParams(window.location.hash.slice(1)).get('reset') ?? ''
      : ''
  })
  const [mode, setMode] = useState<AuthMode>(resetToken ? 'reset' : 'login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [totpCode, setTotpCode] = useState('')
  const [mfaPrompt, setMfaPrompt] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const busy = isLoading || submitting

  useEffect(() => {
    document.title = `${AUTH_TITLES[mode]} · Mandren`
  }, [mode])

  useEffect(() => {
    if (window.location.pathname === '/login' && window.location.hash.startsWith('#reset=')) {
      window.history.replaceState(window.history.state, '', '/login')
    }
  }, [])

  const switchMode = (next: AuthMode) => {
    setMode(next)
    setError(null)
    setInfo(null)
    setMfaPrompt(false)
    setTotpCode('')
    setResetToken('')
    setNewPassword('')
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)

    if (mode === 'login') {
      if (!email.trim() || !password) {
        setError('Please provide both email and password.')
        return
      }
      if (mfaPrompt && !totpCode.trim()) {
        setError('Enter the 6-digit authenticator code.')
        return
      }
      try {
        const res = await login({
          email: email.trim(),
          password,
          totpCode: mfaPrompt ? totpCode.trim() : undefined,
        })
        if (res.mfaRequired) {
          setMfaPrompt(true)
          setInfo('Two-factor authentication is enabled. Enter your 6-digit TOTP code.')
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Authentication failed.')
      }
      return
    }

    if (mode === 'forgot') {
      if (!email.trim()) {
        setError('Enter your account email.')
        return
      }
      setSubmitting(true)
      try {
        const resp = await authService.forgotPassword(email.trim())
        setInfo(resp.message)
        if (resp.devResetToken) {
          setResetToken(resp.devResetToken)
          setMode('reset')
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to send reset link.')
      } finally {
        setSubmitting(false)
      }
      return
    }

    if (mode === 'reset') {
      if (!resetToken.trim() || newPassword.length < 8) {
        setError('Reset token and new 8+ character password are required.')
        return
      }
      setSubmitting(true)
      try {
        await authService.resetPassword(resetToken.trim(), newPassword)
        toast.success('Password updated. Sign in with your new password.')
        setPassword('')
        setNewPassword('')
        setResetToken('')
        switchMode('login')
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to reset password.')
      } finally {
        setSubmitting(false)
      }
    }
  }

  const goHome = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    navigatePlaanPath('/landing')
  }

  return (
    <div className="relative min-h-screen w-full bg-canvas text-ink flex flex-col justify-between px-6 py-8 md:px-10 md:py-10">
      <header className="flex items-center justify-between gap-4">
        <a
          href="/landing"
          onClick={goHome}
          aria-label="Mandren home"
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

      <main className="flex-1 flex flex-col justify-center items-center py-12 md:py-16">
        <div className="w-full max-w-[420px] mx-auto rounded-xl border border-hairline bg-surface-1 p-8 sm:p-10 shadow-card">
          <div className="text-center mb-7">
            <h1 className="text-headline text-ink">
              {mode === 'login' && 'Log in'}
              {mode === 'forgot' && 'Reset password'}
              {mode === 'reset' && 'Set new password'}
            </h1>
            {(mode === 'forgot' || mode === 'reset') && (
              <p className="text-sm text-ink-subtle mt-2">
                {mode === 'forgot' && 'Enter your account email to request a password reset link.'}
                {mode === 'reset' && 'Choose a new password for your account.'}
              </p>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <Alert variant="destructive">{error}</Alert>}
            {info && <Alert variant="info">{info}</Alert>}

            {(mode === 'login' || mode === 'forgot') && (
              <Input
                label="Email"
                type="email"
                autoComplete="email"
                placeholder="name@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={busy}
              />
            )}

            {mode === 'login' && (
              <Input
                label="Password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
                rightElement={
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPassword(!showPassword)}
                    className="text-xs font-medium text-ink-subtle hover:text-ink transition-colors cursor-pointer"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                }
              />
            )}

            {mode === 'login' && mfaPrompt && (
              <Input
                label="Authenticator code (2FA)"
                placeholder="123456"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                disabled={busy}
                className="[&_input]:tabular-nums"
              />
            )}

            {mode === 'reset' && (
              <>
                <Input
                  label="New password (min 8 chars)"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  disabled={busy}
                />
              </>
            )}

            <div className="pt-2">
              <Button type="submit" variant="primary" size="lg" className="w-full" isLoading={busy}>
                {mode === 'login' && (mfaPrompt ? 'Verify & Log in' : 'Log in')}
                {mode === 'forgot' && 'Send reset link'}
                {mode === 'reset' && 'Update password'}
              </Button>
            </div>
          </form>

          <div className="mt-5 pt-4 border-t border-hairline/60 flex items-center justify-center text-xs text-ink-subtle">
            {mode === 'login' ? (
              <button
                type="button"
                onClick={() => switchMode('forgot')}
                className="hover:text-ink cursor-pointer"
              >
                Forgot password?
              </button>
            ) : (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="font-medium text-primary hover:text-primary-hover cursor-pointer"
              >
                Back to log in
              </button>
            )}
          </div>
        </div>

        <p className="mt-5 text-center text-[13px] text-ink-subtle">
          New to Mandren?{' '}
          <a
            href="/contact-sales"
            onClick={(event) => {
              event.preventDefault()
              navigatePlaanPath('/contact-sales')
            }}
            className="font-medium text-primary transition-colors hover:text-primary-hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
          >
            Contact sales
          </a>
        </p>
      </main>

      <footer className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pb-1 text-xs text-ink-subtle">
        <span>Mandren Manufacturing &amp; Operations</span>
        <LegalLinks />
      </footer>
    </div>
  )
}
