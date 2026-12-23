import { useState, type FormEvent } from 'react'
import { useAuth } from '@/hooks/auth-context'
import { Action } from './ui'

/** Connexion à la PWA : le mot de passe de la console, rien d'autre. */
export function LoginScreen() {
  const { login } = useAuth()
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setPending(true)
    setError(null)
    const res = await login(password)
    setPending(false)
    if (!res.ok) setError(res.error)
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[420px] flex-col justify-center px-6 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
      <h1 className="text-[34px] font-semibold tracking-[-0.025em]">Billy</h1>
      <p className="mt-1 text-[15px] text-pwa-ink2">Robot de trading de l’or, XAUUSD</p>
      <form onSubmit={(e) => void submit(e)} className="mt-10">
        <label htmlFor="pwa-password" className="block text-[14px] text-pwa-ink2">
          Mot de passe de la console
        </label>
        <input
          id="pwa-password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={error !== null}
          aria-describedby={error ? 'pwa-login-error' : undefined}
          className="mt-1.5 h-12 w-full rounded-[10px] border border-pwa-line bg-pwa-bar px-3.5 text-[16px] outline-none focus:border-pwa-link"
        />
        {error && (
          <p id="pwa-login-error" role="alert" className="mt-2 text-[14px] text-pwa-down">
            {error}
          </p>
        )}
        <Action type="submit" disabled={pending || !password} className="mt-5">
          {pending ? 'Connexion…' : 'Se connecter'}
        </Action>
      </form>
    </main>
  )
}
