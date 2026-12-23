import { createContext, useContext } from 'react'

export type AuthStatus = 'checking' | 'authenticated' | 'unauthenticated'

export interface AuthContextValue {
  status: AuthStatus
  login: (password: string) => Promise<{ ok: true } | { ok: false; error: string }>
  logout: () => Promise<void>
  /**
   * Mark the session as gone without calling the API — for when a live request
   * comes back 401 (cookie expired, backend restarted with a new SECRET_KEY).
   * Without this the dashboard sits on stale numbers behind a dead session.
   */
  expire: () => void
}

// Split from useAuth.tsx so that file can export only the AuthProvider
// component (react-refresh/only-export-components requires component files
// to export components only; the hook + context live here instead).
export const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
