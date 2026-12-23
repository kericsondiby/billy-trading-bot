import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks/auth-context'
import { Button } from '@/components/ui/Button'

export function LoginPage() {
  const { status, login } = useAuth()
  const location = useLocation()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (status === 'authenticated') {
    const from = (location.state as { from?: string } | null)?.from ?? '/'
    return <Navigate to={from} replace />
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!password) return
    setSubmitting(true)
    setError(null)
    const result = await login(password)
    if (!result.ok) {
      setError(result.error)
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <main className="w-full max-w-sm">
        <div className="mb-7 flex flex-col items-center gap-3 text-center">
          <span
            className="grid h-14 w-14 place-items-center rounded-xl text-lg font-extrabold text-white"
            style={{
              background:
                'linear-gradient(135deg, hsl(var(--chart-amber)), hsl(var(--chart-amber-2)))',
            }}
            aria-hidden="true"
          >
            Bi
          </span>
          <span className="text-2xl font-extrabold tracking-[-0.02em] text-ink">BILLY</span>
          <span className="text-2xs font-semibold uppercase tracking-widest text-ink-dim">
            Console XAU/USD
          </span>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-lg border border-line bg-surface p-6 shadow-card"
          aria-describedby={error ? 'login-error' : undefined}
        >
          <label htmlFor="password" className="eyebrow mb-2 block">
            Mot de passe administrateur
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            autoFocus
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-md border border-line bg-surface-sunk px-3 py-2.5 text-sm text-ink placeholder:text-ink-dim focus-visible:border-accent"
          />

          {error && (
            <p id="login-error" role="alert" className="mt-3 text-2xs font-semibold text-bear">
              {error}
            </p>
          )}

          <Button
            type="submit"
            variant="primary"
            size="block"
            className="mt-5"
            disabled={submitting || password.length === 0}
          >
            {submitting ? 'Connexion…' : 'Se connecter'}
          </Button>
        </form>

        <p className="mt-4 text-center text-2xs leading-relaxed text-ink-dim">
          Cette console peut passer des ordres réels sur le compte connecté.
        </p>
      </main>
    </div>
  )
}
