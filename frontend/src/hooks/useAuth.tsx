import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, ApiError } from '@/api/client'
import { AuthContext, type AuthStatus } from './auth-context'

// The `useAuth()` hook itself lives in ./auth-context (import it from
// there) — keeping it out of this file is what satisfies
// react-refresh/only-export-components, since this module exports a
// component (AuthProvider) only.

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('checking')

  useEffect(() => {
    let cancelled = false
    api.auth
      .me()
      .then((res) => {
        if (!cancelled) setStatus(res.authenticated ? 'authenticated' : 'unauthenticated')
      })
      .catch(() => {
        if (!cancelled) setStatus('unauthenticated')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const login = useCallback(async (password: string) => {
    try {
      await api.auth.login(password)
      setStatus('authenticated')
      return { ok: true as const }
    } catch (err) {
      // 401 : mauvais mot de passe ; 429 et autres : le serveur dit lui-même pourquoi (verrouillage…).
      const message =
        err instanceof ApiError
          ? err.status === 401
            ? 'Mot de passe incorrect.'
            : err.message
          : 'Billy est injoignable. Réessaie.'
      return { ok: false as const, error: message }
    }
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.auth.logout()
    } finally {
      setStatus('unauthenticated')
    }
  }, [])

  const expire = useCallback(() => {
    setStatus((current) => (current === 'authenticated' ? 'unauthenticated' : current))
  }, [])

  const value = useMemo(() => ({ status, login, logout, expire }), [status, login, logout, expire])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
