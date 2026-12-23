import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { create } from 'zustand'
import { api, ApiError } from './api'
import { useStatus } from './status'
import type { Candle, Deal, Timeframe } from './types'

/** Horloge partagée par les chronos et comptes à rebours. */
export function useNow(intervalMs = 15_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

interface Deals {
  deals: Deal[] | null
  error: string | null
  refresh: () => Promise<void>
}

/** Trades clôturés (papier, et réels du compte actif), relus à chaque clôture. */
export const useDeals = create<Deals>((set) => ({
  deals: null,
  error: null,
  refresh: async () => {
    try {
      set({ deals: await api.deals(), error: null })
    } catch (err) {
      set({ error: err instanceof ApiError ? err.message : 'Impossible de charger les résultats.' })
    }
  },
}))

/** Recharge les résultats au montage puis à chaque position qui se ferme. */
export function useDealsSync() {
  const open = useStatus((s) => s.snap?.open_positions.length ?? 0)
  const refresh = useDeals((s) => s.refresh)
  useEffect(() => {
    void refresh()
  }, [open, refresh])
}

/** Bougies d'une unité, rechargées chaque minute tant que l'appli est à l'écran. */
export function useCandles(tf: Timeframe, everyMs = 60_000) {
  const [candles, setCandles] = useState<Candle[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let stopped = false
    const load = () => {
      if (AppState.currentState !== 'active') return
      api
        .chart(tf)
        .then((c) => !stopped && (setCandles(c), setError(null)))
        .catch((err: unknown) => !stopped && setError(err instanceof ApiError ? err.message : 'Graphique indisponible.'))
    }
    load()
    const id = setInterval(load, everyMs)
    return () => {
      stopped = true
      clearInterval(id)
    }
  }, [tf, everyMs])
  return { candles, error }
}
