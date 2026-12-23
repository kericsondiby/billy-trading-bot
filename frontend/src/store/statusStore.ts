import { create } from 'zustand'
import type {
  Account,
  Candle,
  Level,
  Position,
  RiskState,
  ScalpMode,
  ScalpState,
  Sleeve,
  StatusSnapshot,
  TradingDay,
} from '@/api/types'

export type ConnectionState = 'connecting' | 'open' | 'polling' | 'closed'

const MAX_LOG_LINES = 300

// L'API envoie un instantané, pas une série : les courbes des cartes de synthèse sont donc
// construites à partir de ce que la page a vu depuis son ouverture (≈ 1 min 30 à 1,5 s par push).
const MAX_TREND_POINTS = 60

export interface TrendPoint {
  equity: number
  dayPnl: number
  drawdown: number
}

interface StatusState {
  hasLoaded: boolean
  connection: ConnectionState
  active: boolean
  balance: number
  equity: number
  riskLevel: number
  capitalSource: 'papier' | 'mt5'
  openPositions: Position[]
  latestCandle: Candle | null
  minuteBar: Candle | null
  levels: Level[]
  riskState: RiskState
  account: Account | null
  /** Compte actif choisi dans la page Comptes. */
  activeAccount: number | null
  sleeves: Sleeve[]
  scalp: ScalpState | null
  day: TradingDay | null
  marketOpen: boolean
  spread: number
  symbol: string
  mt5: string
  updated: string | null
  trend: TrendPoint[]
  logs: string[]

  setConnection: (state: ConnectionState) => void
  applySnapshot: (snapshot: StatusSnapshot) => void
  appendLog: (line: string) => void
  setActive: (active: boolean) => void
  setRiskLevel: (level: number) => void
  setScalp: (mode: ScalpMode) => void
}

// État global poussé par le WebSocket (avec repli en interrogation, voir useWebSocket). Les
// composants s'abonnent par sélecteur : un push ne re-rend que la partie dont les données changent.
export const useStatusStore = create<StatusState>((set) => ({
  hasLoaded: false,
  connection: 'connecting',
  active: false,
  balance: 0,
  equity: 0,
  riskLevel: 1,
  capitalSource: 'papier',
  openPositions: [],
  latestCandle: null,
  minuteBar: null,
  levels: [],
  riskState: {},
  account: null,
  activeAccount: null,
  sleeves: [],
  scalp: null,
  day: null,
  marketOpen: false,
  spread: 0,
  symbol: 'XAUUSD',
  mt5: 'démarrage',
  updated: null,
  trend: [],
  logs: [],

  setConnection: (connection) => set({ connection }),

  applySnapshot: (snapshot) =>
    set((state) => {
      const riskState = snapshot.risk_state ?? {}
      const point: TrendPoint = {
        equity: snapshot.equity,
        dayPnl: typeof riskState.daily_pnl_pct === 'number' ? riskState.daily_pnl_pct : 0,
        drawdown: riskState.drawdown_pct ?? 0,
      }
      const previous = state.trend[state.trend.length - 1]
      // N'enregistre un point que si quelque chose a bougé : un flux immobile aplatirait les courbes.
      const changed =
        !previous ||
        previous.equity !== point.equity ||
        previous.dayPnl !== point.dayPnl ||
        previous.drawdown !== point.drawdown

      return {
        hasLoaded: true,
        active: snapshot.active,
        balance: snapshot.balance,
        equity: snapshot.equity,
        riskLevel: snapshot.risk_level,
        capitalSource: snapshot.capital_source,
        openPositions: snapshot.open_positions ?? [],
        latestCandle: snapshot.latest_candle,
        minuteBar: snapshot.minute_bar ?? null,
        levels: snapshot.levels ?? [],
        riskState,
        account: snapshot.account,
        activeAccount: snapshot.active_account ?? null,
        sleeves: snapshot.sleeves ?? [],
        scalp: snapshot.scalp ?? null,
        day: snapshot.day,
        marketOpen: snapshot.market_open,
        spread: snapshot.spread,
        symbol: snapshot.symbol ?? 'XAUUSD',
        mt5: snapshot.mt5,
        updated: snapshot.updated,
        trend: changed ? [...state.trend, point].slice(-MAX_TREND_POINTS) : state.trend,
        logs: (snapshot.recent_logs ?? []).slice(-MAX_LOG_LINES),
      }
    }),

  appendLog: (line) =>
    set((state) => ({
      logs: [...state.logs, line].slice(-MAX_LOG_LINES),
    })),

  setActive: (active) => set({ active }),
  setRiskLevel: (riskLevel) => set({ riskLevel }),
  setScalp: (mode) => set((s) => (s.scalp ? { scalp: { ...s.scalp, mode } } : {})),
}))
