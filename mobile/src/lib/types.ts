// Contrat de l'API de Billy (billy/web.py, billy/engine.py), repris de la console.

export type Timeframe = 'M1' | 'M5' | 'M15' | 'M30' | 'H1' | 'H4' | 'D1'

export type SleeveName = 'Asie' | 'Londres' | 'New York' | 'Scalp'

/** off : les trois sessions seules ; combine : sessions et scalping ; pure : uniquement le scalping ;
 * agressif : scalping agressif seul (v3.5 du moteur). */
export type ScalpMode = 'off' | 'combine' | 'pure' | 'agressif'

/** Une instance de Billy par symbole (v3.6) : l'or et le bitcoin, chacun sur son site. */
export type Instance = 'XAUUSD' | 'BTCUSD'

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
  type: 'BUY' | 'SELL'
  volume: number
  open_price: number
  /** null : scalping agressif, sans stop. */
  sl: number | null
  /** 0 : pas d'objectif, la poche sort à l'heure prévue. */
  tp: number
  profit: number
  sleeve: SleeveName
  paper: boolean
  /** Heure de sortie forcée (ISO, UTC). */
  exit_at: string | null  // null : scalping agressif, sans heure de sortie (v3.18)
  /** Heure d'entrée (ISO, UTC) ; absente avant la v2.5 du moteur. */
  open_time?: string
  /** Stop posé à l'entrée, avant tout déplacement. */
  sl_initial?: number | null
}

/** Seuil de cassure : la poche achète au-dessus (side 1) ou vend en dessous (side -1). */
export interface Level {
  sleeve: SleeveName
  side: 1 | -1
  price: number
}

export interface RiskState {
  daily_pnl_pct?: number | null
  blocked?: string | null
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

/** Compte MT5 de la page Comptes : dernières valeurs vues dans le terminal. */
export interface MtAccount {
  login: number
  server: string
  label: string
  demo: boolean | null
  currency: string | null
  balance: number | null
  seen: string | null
  /** Mot de passe enregistré (chiffré) dans le coffre de Billy ; absent avant la v2.6 du moteur. */
  has_password?: boolean
}

export interface AccountsResponse {
  active: number | null
  terminal: number | null
  accounts: MtAccount[]
}

export interface Deal {
  ticket: number
  type: 'BUY' | 'SELL'
  volume: number
  price: number
  profit: number
  time: string
  sleeve: SleeveName
  entry_price: number
  entry_time: string
  reason: string
  r: number
  paper: boolean
}

export interface StatusSnapshot {
  /** Armé : ordres réels sur le compte MT5. Sinon observation : trades papier. */
  active: boolean
  balance: number
  equity: number
  risk_level: number
  /** Petit compte : lot minimal par signal, 0,01 lot par niveau de risque quel que soit le solde ; sinon null. */
  lot_floor?: number | null
  day?: { atr: number | null }
  capital_source: 'papier' | 'mt5'
  open_positions: Position[]
  recent_logs: string[]
  minute_bar?: Candle | null
  levels?: Level[]
  risk_state: RiskState
  account: Account | null
  active_account?: number | null
  sleeves: Sleeve[]
  /** Option scalping : éteinte par défaut, 0,01 lot par niveau de risque (v3.9). */
  scalp?: {
    mode: ScalpMode
    /** Lot par trade de scalping. */
    lot?: number
    max_day: number
    today: { trades: number; wins: number; r: number; pnl: number; open: number }
  }
  market_open: boolean
  spread: number
  /** Symbole de l'instance (v3.6) ; absent avant : XAUUSD. */
  symbol?: string
  /** 'ok' ou le message d'erreur de la connexion au terminal MT5. */
  mt5: string
  /** Bouton « Algo Trading » du terminal MT5 (v3.29) ; null tant qu'il n'est pas lu, absent avant. */
  algo_trading?: boolean | null
  updated: string
}
