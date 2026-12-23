// Données d'exemple pour l'aperçu dans le navigateur (captures de conception) : jamais utilisées par l'appli
// Android. Le paramètre ?etat=avant | ferme | amical | pur choisit la situation montrée.
import type { AccountsResponse, Candle, Deal, Position, ScalpMode, StatusSnapshot, Timeframe } from './types'

const scene = (globalThis.location?.search ?? '').match(/etat=(\w+)/)?.[1] ?? 'direct'
const now = Date.now()
const iso = (ms: number) => new Date(ms).toISOString()
/** Prochaine occurrence de h:00 UTC. */
const nextAt = (h: number) => {
  const d = new Date(now)
  d.setUTCHours(h, 0, 0, 0)
  return d.getTime() > now ? d.getTime() : d.getTime() + 86_400_000
}

const position: Position = {
  ticket: 3371990412,
  symbol: 'XAUUSD',
  type: 'BUY',
  volume: 0.01,
  open_price: 4158.2,
  sl: 4158.2,
  sl_initial: 4079.3,
  tp: 4177.85,
  profit: 12.4,
  sleeve: 'Asie',
  paper: scene === 'amical',
  exit_at: iso(nextAt(6)),
  open_time: iso(now - 72 * 60_000),
}

const live = scene === 'direct' || scene === 'amical'

const status: StatusSnapshot = {
  active: scene !== 'amical',
  balance: 213.3,
  equity: live ? 225.7 : 213.3,
  risk_level: 1,
  capital_source: scene === 'amical' ? 'papier' : 'mt5',
  open_positions: live ? [position] : [],
  recent_logs: [
    `${new Date(now - 25 * 60_000).toISOString().slice(11, 19)} · Asie : stop au point mort à 4158.200 (prix d'entrée)`,
    `${new Date(now - 72 * 60_000).toISOString().slice(11, 19)} · Ordre exécuté : Asie ACHAT 0,01 lot à 4 158,20, stop 4 079,30, objectif 4 177,85, sortie 02:00 NY (achat de session)`,
    `${new Date(now - 4 * 3_600_000).toISOString().slice(11, 19)} · [Risque] Londres : pas de cassure aujourd'hui (range 00:00-08:00 trop large)`,
    `${new Date(now - 6 * 3_600_000).toISOString().slice(11, 19)} · New York : trade perdant — sortie SL à 4 163,55, −14,01 $ (−1,00 R)`,
    `${new Date(now - 9 * 3_600_000).toISOString().slice(11, 19)} · Billy armé par l'utilisateur : ordres réels sur le compte 12345678`,
  ].reverse(),
  minute_bar: { time: Math.floor(now / 60_000) * 60, open: 4170.1, high: 4171.2, low: 4169.8, close: 4170.6 },
  levels: scene === 'avant' ? [
    { sleeve: 'Londres', side: 1, price: 4172.3 },
    { sleeve: 'Londres', side: -1, price: 4140.1 },
  ] : [],
  risk_state: { daily_pnl_pct: live ? 5.81 : 0 },
  account: { login: 12345678, server: 'Exness-MT5Trial9', demo: true, currency: 'USD', balance: 213.3, equity: live ? 225.7 : 213.3, leverage: 2000 },
  active_account: 12345678,
  sleeves: [
    { name: 'Asie', rule: "Achat à 19:00 NY. Objectif +0,25 ATR, stop à 1 ATR. Stop au point mort : dès 60 % du chemin vers l'objectif, le stop passe au prix d'entrée. Sinon sortie à 02:00 NY. Pas d'entrée le dimanche soir.", gain_pct: 9.2, today: live ? 'achat à 4 158,20, en cours' : 'objectif atteint, +19,65 $', info: 'ATR 78,9 · tendance haussière', next: iso(nextAt(23)), trades: 5, wins: 5, r_total: 1.21, pnl: 92.43 },
    { name: 'Londres', rule: 'Cassure du range 00:00-08:00 Londres, entre 08:00 et 13:00 Londres. Objectif 1,5× le range, stop de l’autre côté. Stop suiveur progressif : dès 25 % du chemin vers l’objectif, il verrouille 30 % du meilleur gain, jusqu’à 70 % près de l’objectif. Sinon sortie 16:30 NY.', gain_pct: 9.2, today: null, info: scene === 'avant' ? 'Range 4 140,10 – 4 172,30' : null, next: iso(nextAt(7)), trades: 3, wins: 2, r_total: 0.84, pnl: 36.86 },
    { name: 'New York', rule: 'Cassure du range 09:30-10:00 NY, entre 10:00 et 12:00 NY, dans le sens de la tendance. Objectif 1× le range, stop de l’autre côté. Stop au point mort : dès 60 % du chemin vers l’objectif, le stop passe au prix d’entrée. Sinon sortie 16:30 NY.', gain_pct: 9.2, today: null, info: null, next: iso(nextAt(14)), trades: 4, wins: 1, r_total: -0.62, pnl: -1.64 },
  ],
  scalp: { mode: scene === 'pur' ? 'pure' : 'combine', max_day: 20, today: { trades: 3, wins: 2, r: 1.2, pnl: 7.4, open: 0 } },
  market_open: scene !== 'ferme',
  spread: 0.17,
  mt5: 'ok',
  algo_trading: true,
  updated: iso(now),
}
if (scene === 'pur') status.sleeves = status.sleeves.map((s) => ({ ...s, today: 'en pause (scalping pur)', next: null }))

const deals: Deal[] = [
  { ticket: 3371052981, type: 'SELL', volume: 0.01, price: 4163.548, profit: -14.01, time: '2026-10-15T14:39:57+00:00', sleeve: 'New York', entry_price: 4149.544, entry_time: '2026-10-15T14:06:50+00:00', reason: 'SL', r: -1, paper: false },
  { ticket: 3367503005, type: 'BUY', volume: 0.01, price: 4125.792, profit: 19.65, time: '2026-10-15T00:13:48+00:00', sleeve: 'Asie', entry_price: 4106.142, entry_time: '2026-10-14T23:00:01+00:00', reason: 'TP', r: 0.25, paper: false },
  { ticket: 3365653525, type: 'SELL', volume: 0.01, price: 4086.589, profit: 0, time: '2026-10-14T17:24:55+00:00', sleeve: 'New York', entry_price: 4086.589, entry_time: '2026-10-14T14:00:03+00:00', reason: 'SUIVEUR', r: 0, paper: false },
  { ticket: 3363136611, type: 'SELL', volume: 0.01, price: 4129.22, profit: 14.52, time: '2026-10-14T12:31:28+00:00', sleeve: 'Londres', entry_price: 4143.742, entry_time: '2026-10-14T07:17:14+00:00', reason: 'SUIVEUR', r: 0.54, paper: false },
  { ticket: 3361020087, type: 'BUY', volume: 0.01, price: 4098.41, profit: 17.86, time: '2026-10-14T00:41:10+00:00', sleeve: 'Asie', entry_price: 4080.55, entry_time: '2026-10-13T23:00:02+00:00', reason: 'TP', r: 0.23, paper: false },
  { ticket: 3358810452, type: 'SELL', volume: 0.01, price: 4061.32, profit: 12.36, time: '2026-10-13T17:02:44+00:00', sleeve: 'New York', entry_price: 4073.68, entry_time: '2026-10-13T14:03:12+00:00', reason: 'SUIVEUR', r: 0.48, paper: false },
]

const SPAN: Record<Timeframe, number> = { M1: 60, M5: 300, M15: 900, M30: 1800, H1: 3600, H4: 14400, D1: 86400 }

function candles(tf: Timeframe): Candle[] {
  const span = SPAN[tf]
  const n = 240
  const end = Math.floor(now / 1000 / span) * span
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5
  const out: Candle[] = []
  let price = 4170.6 - Math.sqrt(span / 300) * 40
  for (let i = n - 1; i >= 0; i--) {
    const vol = Math.sqrt(span / 300) * 2.2
    const open = price
    const close = open + rnd() * vol * 2 + (4170.6 - open) / (i + 8)
    out.push({ time: end - i * span, open, close, high: Math.max(open, close) + Math.abs(rnd()) * vol, low: Math.min(open, close) - Math.abs(rnd()) * vol })
    price = close
  }
  return out
}

const accounts: AccountsResponse = {
  active: 12345678,
  terminal: 12345678,
  accounts: [
    { login: 12345678, server: 'Exness-MT5Trial9', label: 'Démo Pro', demo: true, currency: 'USD', balance: 213.3, seen: iso(now) },
    { login: 87654321, server: 'Exness-MT5Real8', label: 'Pro réel', demo: null, currency: null, balance: null, seen: null },
  ],
}

const ok = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 120))

export const demoApi = {
  me: () => ok({ authenticated: !(globalThis.location?.search ?? '').includes('connexion') }),
  login: (_password: string) => ok({ success: true as const }),
  logout: () => ok({ success: true as const }),
  status: () => ok({ ...status, updated: new Date().toISOString() }),
  chart: (tf: Timeframe) => ok(candles(tf)),
  deals: () => ok(deals),
  toggle: () => ok({ success: true as const, active: !status.active }),
  risk: (level: number) => ok({ success: true as const, risk: level }),
  scalp: (mode: ScalpMode) => {
    status.scalp!.mode = mode
    return ok({ success: true as const, mode })
  },
  algoTrading: (enable: boolean) => {
    status.algo_trading = enable
    return ok({ success: true as const, algo_trading: enable })
  },
  closeAll: () => ok({ status: 'success' as const }),
  accounts: () => ok(accounts),
  saveAccount: (_l: number, _s: string, _b: string, _p?: string) => ok(accounts),
  removeAccount: (_l: number) => ok(accounts),
  activateAccount: (_l: number) => ok(accounts),
}
