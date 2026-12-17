import { useState, type FormEvent } from 'react'
import { useAuth } from '../hooks/useAuth'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Alert } from '../components/ui/Alert'

export function LoginPage() {
  const { login, isLoading } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!email.trim() || !password) {
      setError('Please provide both email and password.')
      return
    }

    try {
      await login({ email: email.trim(), password })
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message)
      } else {
        setError('Authentication failed. Please verify your credentials.')
      }
    }
  }

  return (
    <div className="relative min-h-screen w-full bg-canvas text-ink flex flex-col justify-between px-6 py-8 md:px-10 md:py-10">
      <header className="flex items-center">
        <div className="flex items-center gap-2.5 select-none">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground text-xs font-semibold">
            <svg
              className="h-4 w-4 fill-current"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M8.59 16.59L13.17 12 8.59 7.41 10 6l6 6-6 6-1.41-1.41z" />
            </svg>
          </div>
          <span className="text-[15px] font-semibold tracking-[-0.2px] text-ink">
            plaan
          </span>
        </div>
      </header>

      <main className="flex-1 flex flex-col justify-center items-center py-12 md:py-16">
        <div className="w-full max-w-[420px] mx-auto rounded-xl border border-hairline bg-surface-1 p-8 sm:p-10 shadow-card">
          <div className="text-center mb-8">
            <p className="text-eyebrow mb-2">Workspace access</p>
            <h1 className="text-headline text-ink">Log in to Plaan</h1>
            <p className="text-sm text-ink-subtle mt-2.5">
              Sign in to continue to your workspace.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <Alert variant="destructive" className="mb-1">
                {error}
              </Alert>
            )}

            <Input
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isLoading}
            />

            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isLoading}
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

            <div className="pt-3">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="w-full"
                isLoading={isLoading}
              >
                Log in
              </Button>
            </div>
          </form>
        </div>
      </main>

      <footer className="flex items-center justify-center text-xs text-ink-subtle pb-1">
        <span>Plaan Manufacturing &amp; Operations</span>
      </footer>
    </div>
  )
}