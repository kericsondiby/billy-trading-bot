import Constants from 'expo-constants'
import { Platform } from 'react-native'
import { demoApi } from './demo'
import type { AccountsResponse, Candle, Deal, Instance, ScalpMode, StatusSnapshot, Timeframe } from './types'

// Adresses des instances de Billy : extra.apiUrl et extra.btcApiUrl de app.json (10.0.2.2 = la machine hôte
// vue depuis l'émulateur Android). Si Billy est derrière un reverse proxy à auth basique, l'identifiant du site
// part avec chaque requête ; le cookie de session de la console (magasin de cookies d'Android) authentifie l'API.
// Un User-Agent à nous évite les listes noires d'agents inconnus de certains pare-feu applicatifs.
const extra = Constants.expoConfig?.extra ?? {}
const SITES: Record<Instance, string> = {
  XAUUSD: String(extra.apiUrl ?? 'http://10.0.2.2:8000').replace(/\/$/, ''),
  BTCUSD: String(extra.btcApiUrl ?? 'http://10.0.2.2:8001').replace(/\/$/, ''),
}
let BASE = SITES.XAUUSD

/** Instance de Billy interrogée (réglages) : chaque symbole a son site, sa session et ses positions. */
export function setInstance(i: Instance) {
  BASE = SITES[i]
}
const UA = `BillyAndroid/${Constants.expoConfig?.version ?? '1'}`
const TIMEOUT_MS = 15_000

/** Aperçu dans le navigateur (captures de conception) : données d'exemple, jamais l'API réelle. */
export const DEMO = Platform.OS === 'web'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/** L'identifiant ou le mot de passe du site (reverse proxy à auth basique) est refusé. */
export class SiteAuthError extends ApiError {}

let basic: string | null = null

export function setSiteCredentials(user: string, password: string | null) {
  basic = password === null ? null : `Basic ${btoa(String.fromCharCode(...new TextEncoder().encode(`${user}:${password}`)))}`
}

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      credentials: 'include',
      signal: abort.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': UA,
        ...(basic ? { Authorization: basic } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'Billy est injoignable. Vérifie la connexion du téléphone.')
  } finally {
    clearTimeout(timer)
  }
  if (res.ok) return (await res.json()) as T
  if (res.status === 401 && /^basic/i.test(res.headers.get('www-authenticate') ?? '')) {
    throw new SiteAuthError(401, 'Identifiant ou mot de passe du site refusé.')
  }
  let message = `Billy a répondu ${res.status}.`
  try {
    const data: unknown = await res.json()
    if (data && typeof data === 'object' && 'detail' in data && typeof data.detail === 'string') message = data.detail
  } catch {
    // réponse non JSON : le message par défaut suffit
  }
  throw new ApiError(res.status, message)
}

const real = {
  me: () => request<{ authenticated: boolean }>('/api/auth/me'),
  login: (password: string) => request<{ success: true }>('/api/auth/login', 'POST', { password }),
  logout: () => request<{ success: true }>('/api/auth/logout', 'POST'),
  status: () => request<StatusSnapshot>('/api/status'),
  chart: (tf: Timeframe) => request<Candle[]>(`/api/chart-data?tf=${tf}`),
  deals: () => request<Deal[]>('/api/history/deals'),
  toggle: () => request<{ success: true; active: boolean }>('/api/bot/toggle', 'POST'),
  risk: (level: number) => request<{ success: true; risk?: number }>('/api/risk', 'POST', { risk: level }),
  scalp: (mode: ScalpMode) => request<{ success: true; mode: ScalpMode }>('/api/scalp', 'POST', { mode }),
  algoTrading: (enable: boolean) => request<{ success: true; algo_trading: boolean }>('/api/mt5/algo-trading', 'POST', { enable }),
  closeAll: () => request<{ status: 'success' | 'error'; message?: string }>('/api/positions/close-all', 'POST'),
  accounts: () => request<AccountsResponse>('/api/accounts'),
  saveAccount: (login: number, server: string, label: string, password?: string) =>
    request<AccountsResponse>('/api/accounts', 'POST', { login, server, label, ...(password ? { password } : {}) }),
  removeAccount: (login: number) => request<AccountsResponse>(`/api/accounts/${login}`, 'DELETE'),
  activateAccount: (login: number) => request<AccountsResponse>(`/api/accounts/${login}/activate`, 'POST'),
}

export const api: typeof real = DEMO ? demoApi : real

export const site = () => BASE
