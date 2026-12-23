// Petit client typé de l'API de Billy.
//
// - Session-cookie auth: every request is sent with `credentials: 'include'`
//   so the backend's session cookie round-trips even when the API is on a
//   different origin during local dev (see vite.config.ts proxy, which
//   avoids that cross-origin case entirely for `npm run dev`).
// - Base path defaults to '' (same-origin, `/api/...`) in production, and
//   can be overridden with VITE_API_BASE_URL for split-origin setups.
import type {
  AccountsResponse,
  AuthLoginResponse,
  AuthMeResponse,
  BotToggleResponse,
  Candle,
  CloseAllResponse,
  Deal,
  RiskUpdateResponse,
  ScalpMode,
  SimpleSuccess,
  StatusSnapshot,
  Timeframe,
} from './types'

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
    ...init,
  })

  if (!res.ok) {
    let message = res.statusText || `Request failed with status ${res.status}`
    try {
      const body: unknown = await res.json()
      if (body && typeof body === 'object' && 'detail' in body && typeof (body as { detail?: unknown }).detail === 'string') {
        message = (body as { detail: string }).detail
      }
    } catch {
      // response body wasn't JSON; fall back to statusText
    }
    throw new ApiError(res.status, message)
  }

  if (res.status === 204) {
    return undefined as T
  }
  return (await res.json()) as T
}

const get = <T>(path: string) => request<T>(path, { method: 'GET' })
const post = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: 'POST', body: body !== undefined ? JSON.stringify(body) : undefined })
const del = <T>(path: string) => request<T>(path, { method: 'DELETE' })

export const api = {
  auth: {
    login: (password: string) => post<AuthLoginResponse>('/api/auth/login', { password }),
    logout: () => post<SimpleSuccess>('/api/auth/logout'),
    me: () => get<AuthMeResponse>('/api/auth/me'),
  },
  status: () => get<StatusSnapshot>('/api/status'),
  chartData: (tf: Timeframe) => get<Candle[]>(`/api/chart-data?tf=${tf}`),
  history: () => get<Deal[]>('/api/history/deals'),
  bot: {
    toggle: () => post<BotToggleResponse>('/api/bot/toggle'),
  },
  risk: {
    /** Multiplicateur du gain visé par trade : 0,25, 0,5 ou 1. */
    set: (level: number) => post<RiskUpdateResponse>('/api/risk', { risk: level }),
  },
  scalp: {
    set: (mode: ScalpMode) => post<{ success: boolean; mode: ScalpMode }>('/api/scalp', { mode }),
  },
  positions: {
    closeAll: () => post<CloseAllResponse>('/api/positions/close-all'),
  },
  /** Comptes MT5. Aucun mot de passe ne transite : le terminal garde ceux enregistrés par VNC. */
  accounts: {
    list: () => get<AccountsResponse>('/api/accounts'),
    save: (login: number, server: string, label: string) =>
      post<AccountsResponse>('/api/accounts', { login, server, label }),
    remove: (login: number) => del<AccountsResponse>(`/api/accounts/${login}`),
    activate: (login: number) => post<AccountsResponse>(`/api/accounts/${login}/activate`),
  },
}

export function wsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  if (BASE_URL) {
    // BASE_URL may be a full origin like http://localhost:8000
    try {
      const u = new URL(BASE_URL)
      const wsProto = u.protocol === 'https:' ? 'wss:' : 'ws:'
      return `${wsProto}//${u.host}/ws`
    } catch {
      // fall through to same-origin
    }
  }
  return `${proto}//${window.location.host}/ws`
}
