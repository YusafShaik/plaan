import { useState, type FormEvent } from 'react'
import { useAuth } from '../hooks/useAuth'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Alert } from '../components/ui/Alert'
import { authService } from '../services/authService'
import { toast } from '../lib/feedback'

type AuthMode = 'login' | 'signup' | 'forgot' | 'reset'

export function LoginPage() {
  const { login, signup, isLoading } = useAuth()
  const [mode, setMode] = useState<AuthMode>('login')
  const [organizationName, setOrganizationName] = useState('')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [totpCode, setTotpCode] = useState('')
  const [mfaPrompt, setMfaPrompt] = useState(false)
  const [resetToken, setResetToken] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const busy = isLoading || submitting

  const switchMode = (next: AuthMode) => {
    setMode(next)
    setError(null)
    setInfo(null)
    setMfaPrompt(false)
    setTotpCode('')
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

    if (mode === 'signup') {
      if (!organizationName.trim() || !fullName.trim() || !email.trim() || password.length < 8) {
        setError('Workspace name, full name, valid email, and 8+ char password are required.')
        return
      }
      try {
        await signup({
          organizationName: organizationName.trim(),
          fullName: fullName.trim(),
          email: email.trim(),
          password,
        })
        toast.success('Workspace provisioned with 14-day trial plan')
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to create workspace.')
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
        }
        setMode('reset')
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

  return (
    <div className="relative min-h-screen w-full bg-canvas text-ink flex flex-col justify-between px-6 py-8 md:px-10 md:py-10">
      <header className="flex items-center">
        <div className="flex items-center gap-2.5 select-none">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground text-xs font-semibold">
            <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8.59 16.59L13.17 12 8.59 7.41 10 6l6 6-6 6-1.41-1.41z" />
            </svg>
          </div>
          <span className="text-[15px] font-semibold tracking-[-0.2px] text-ink">plaan</span>
        </div>
      </header>

      <main className="flex-1 flex flex-col justify-center items-center py-12 md:py-16">
        <div className="w-full max-w-[420px] mx-auto rounded-xl border border-hairline bg-surface-1 p-8 sm:p-10 shadow-card">
          <div className="text-center mb-7">
            <p className="text-eyebrow mb-2">
              {mode === 'signup' ? '14-day free trial' : 'Workspace access'}
            </p>
            <h1 className="text-headline text-ink">
              {mode === 'login' && 'Log in to Plaan'}
              {mode === 'signup' && 'Create workspace'}
              {mode === 'forgot' && 'Reset password'}
              {mode === 'reset' && 'Set new password'}
            </h1>
            <p className="text-sm text-ink-subtle mt-2">
              {mode === 'login' && 'Sign in to continue to your workspace.'}
              {mode === 'signup' && 'Provision an isolated manufacturing ERP tenant.'}
              {mode === 'forgot' && 'We will generate a single-use 30-minute reset token.'}
              {mode === 'reset' && 'Enter your reset token and choose a new password.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <Alert variant="destructive">{error}</Alert>}
            {info && <Alert variant="info">{info}</Alert>}

            {mode === 'signup' && (
              <>
                <Input
                  label="Workspace / Company name"
                  placeholder="Acme Precision Pvt Ltd"
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  disabled={busy}
                />
                <Input
                  label="Your full name"
                  placeholder="Aarav Sharma"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={busy}
                />
              </>
            )}

            {(mode === 'login' || mode === 'signup' || mode === 'forgot') && (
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

            {(mode === 'login' || mode === 'signup') && (
              <Input
                label="Password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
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
                  label="Reset token"
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Paste reset token"
                  disabled={busy}
                />
                <Input
                  label="New password (min 8 chars)"
                  type="password"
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
                {mode === 'signup' && 'Start trial workspace'}
                {mode === 'forgot' && 'Send reset link'}
                {mode === 'reset' && 'Update password'}
              </Button>
            </div>
          </form>

          <div className="mt-5 pt-4 border-t border-hairline/60 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-subtle">
            {mode === 'login' ? (
              <>
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="hover:text-ink cursor-pointer"
                >
                  Forgot password?
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="font-medium text-primary hover:text-primary-hover cursor-pointer"
                >
                  Create workspace
                </button>
              </>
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
      </main>

      <footer className="flex items-center justify-center text-xs text-ink-subtle pb-1">
        <span>Plaan Manufacturing &amp; Operations</span>
      </footer>
    </div>
  )
}
