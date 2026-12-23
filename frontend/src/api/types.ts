// Types reflétant exactement le contrat de l'API de Billy (billy/web.py, billy/engine.py).

export type Signal = -1 | 0 | 1

export type OrderSide = 'BUY' | 'SELL'

export type Timeframe = 'M1' | 'M5' | 'M15' | 'M30' | 'H1' | 'H4' | 'D1'

export const TIMEFRAMES: readonly Timeframe[] = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1']

export type SleeveName = 'Asie' | 'Londres' | 'New York' | 'Scalp'

export interface Candle {
  time: number
  open: number
  high: number
  low: number
  close: number
}

export interface Position {
  /** Ticket MT5 (position réelle) ou numéro du journal (position papier). */
  ticket: number
  symbol: string
  type: OrderSide
  volume: number
  open_price: number
  sl: number | null // null : scalping agressif, sans stop
  /** 0 : pas d'objectif, la poche sort à l'heure prévue. */
  tp: number
  profit: number
  sleeve: SleeveName
  paper: boolean
  /** Heure de sortie forcée (ISO, UTC). */
  exit_at: string | null  // null : scalping agressif, sans heure de sortie (v3.18)
}

/** Seuil de cassure : la poche achète au-dessus (side 1) ou vend en dessous (side -1). */
export interface Level {
  sleeve: SleeveName
  side: 1 | -1
  price: number
}

/** Coupe-circuits du plan (§5.6), calculés sur le capital de Billy. */
export interface RiskState {
  positions_open?: number
  max_positions?: number
  daily_pnl_pct?: number | null
  daily_loss_limit_pct?: number
  daily_limit_hit?: boolean
  /** Drawdown courant en %, négatif ou nul. */
  drawdown_pct?: number
  dd_half_pct?: number
  dd_stop_pct?: number
  blocked?: string | null
  /** Petit compte démo : 0,01 lot quand le plan donne moins, si la perte au stop reste sous le plafond. */
  min_lot?: boolean
  /** Plafond de perte par trade en % du solde (mode petit compte). */
  max_risk_pct?: number
}

export interface Sleeve {
  name: SleeveName
  rule: string
  /** Gain visé par trade (objectif atteint), en % du solde, multiplicateurs compris. */
  gain_pct: number
  /** Ce que la poche a fait sur la journée de trading en cours. */
  today: string | null
  info: string | null
  /** Prochaine ouverture de la fenêtre d'entrée (ISO, UTC). */
  next: string | null
  trades: number
  wins: number
  r_total: number
  pnl: number
}

export interface Account {
  login: number
  server: string
  demo: boolean
  currency: string
  balance: number
  equity: number
  leverage: number
}

/** Compte MT5 de la page Comptes. Type, devise et solde : dernières valeurs vues dans le terminal. */
export interface MtAccount {
  login: number
  server: string
  label: string
  /** null tant que le terminal ne s'est jamais connecté à ce compte. */
  demo: boolean | null
  currency: string | null
  balance: number | null
  seen: string | null
}

export interface AccountsResponse {
  /** Compte sur lequel Billy trade. */
  active: number | null
  /** Compte sur lequel le terminal MT5 est connecté en ce moment. */
  terminal: number | null
  accounts: MtAccount[]
}

export interface TradingDay {
  date: string
  atr: number | null
  trend: Signal
  early_close: boolean
}

export interface Deal {
  ticket: number
  type: OrderSide
  volume: number
  /** Prix de sortie. */
  price: number
  profit: number
  /** Heure de sortie. */
  time: string
  sleeve: SleeveName
  entry_price: number
  entry_time: string
  reason: string
  r: number
  paper: boolean
}

export interface ScalpTally {
  trades: number
  wins: number
  r: number
  pnl: number
}

/** off : les trois poches seules ; combine : poches et scalping ; pure : uniquement le scalping ; agressif : scalping agressif seul. */
export type ScalpMode = 'off' | 'combine' | 'pure' | 'agressif'

/** Option scalping : éteinte par défaut, 0,01 lot par trade, plafonds par jour. */
export interface ScalpState {
  mode: ScalpMode
  rule: string
  lot: number
  max_day: number
  stop_r: number
  today: ScalpTally & { open: number }
  total: ScalpTally
}

export interface StatusSnapshot {
  /** Armé : ordres réels sur le compte MT5. Sinon observation : trades papier. */
  active: boolean
  /** Capital de Billy : papier en observation, compte MT5 une fois armé. */
  balance: number
  equity: number
  /** Multiplicateur du gain visé par trade : 0,25, 0,5 ou 1. */
  risk_level: number
  capital_source: 'papier' | 'mt5'
  open_positions: Position[]
  recent_logs: string[]
  latest_candle: Candle | null
  /** Minute en cours, que le graphique fond dans la bougie de l'unité affichée. */
  minute_bar?: Candle | null
  /** Seuils de cassure encore en jeu aujourd'hui. */
  levels?: Level[]
  risk_state: RiskState
  account: Account | null
  /** Compte actif choisi dans la page Comptes ; le terminal peut momentanément être ailleurs. */
  active_account?: number | null
  sleeves: Sleeve[]
  scalp?: ScalpState
  day: TradingDay | null
  market_open: boolean
  spread: number
  /** Symbole de cette instance de Billy (une instance par symbole) ; absent avant la v3.6 : XAUUSD. */
  symbol?: string
  /** 'ok' ou le message d'erreur de la connexion au terminal MT5. */
  mt5: string
  updated: string
}

export interface AuthMeResponse {
  authenticated: boolean
}

export interface AuthLoginResponse {
  success: true
}

export interface SimpleSuccess {
  success: true
}

export interface BotToggleResponse {
  success: true
  active: boolean
}

export interface RiskUpdateResponse {
  success: true
  /** Niveau réellement appliqué par le serveur. */
  risk?: number
}

export interface CloseAllResponse {
  status: 'success' | 'error'
  message?: string
  closed?: number
}

export type WsMessage =
  | { type: 'status'; payload: StatusSnapshot }
  | { type: 'log'; payload: string }
