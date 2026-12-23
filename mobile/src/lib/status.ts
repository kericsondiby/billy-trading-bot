import * as Haptics from 'expo-haptics'
import { useEffect } from 'react'
import { AppState, Platform } from 'react-native'
import { create } from 'zustand'
import { api, ApiError } from './api'
import { useAuth } from './auth'
import type { StatusSnapshot } from './types'

const POLL_MS = 3_000

/** Liste vide stable : un sélecteur zustand qui rend un nouveau [] à chaque appel boucle sans fin. */
export const NONE: never[] = []

interface Status {
  snap: StatusSnapshot | null
  /** Heure (ms) de la dernière réponse du moteur. */
  at: number | null
  failing: boolean
  apply: (s: StatusSnapshot) => void
  patch: (p: Partial<StatusSnapshot>) => void
}

export const useStatus = create<Status>((set) => ({
  snap: null,
  at: null,
  failing: false,
  apply: (snap) => set({ snap, at: Date.now(), failing: false }),
  patch: (p) => set((s) => (s.snap ? { snap: { ...s.snap, ...p } } : s)),
}))

/** Ce qui vient de se passer entre deux relevés : une entrée, une sortie, un stop déplacé. */
function feel(prev: StatusSnapshot | null, next: StatusSnapshot) {
  if (!prev || Platform.OS === 'web') return
  const before = new Map(prev.open_positions.map((p) => [p.ticket, p]))
  const after = new Set(next.open_positions.map((p) => p.ticket))
  const opened = next.open_positions.some((p) => !before.has(p.ticket))
  const closed = prev.open_positions.some((p) => !after.has(p.ticket))
  const moved = next.open_positions.some((p) => before.has(p.ticket) && before.get(p.ticket)!.sl !== p.sl)
  if (opened || closed) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
  else if (moved) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
}

/**
 * Relève l'état du moteur toutes les 3 s tant que l'appli est à l'écran (le WebSocket n'existe pas dans
 * l'image de Billy), relit dès son retour, renvoie à la connexion si la session a expiré.
 */
export function useStatusPolling() {
  const expire = useAuth((s) => s.expire)
  useEffect(() => {
    let stopped = false
    let busy = false
    const poll = () => {
      if (stopped || busy || AppState.currentState !== 'active') return
      busy = true
      api
        .status()
        .then((snap) => {
          if (stopped) return
          feel(useStatus.getState().snap, snap)
          useStatus.getState().apply(snap)
        })
        .catch((err: unknown) => {
          if (stopped) return
          if (err instanceof ApiError && err.status === 401) {
            stopped = true
            expire()
            return
          }
          useStatus.setState({ failing: true })
        })
        .finally(() => {
          busy = false
        })
    }
    poll()
    const id = setInterval(poll, POLL_MS)
    const sub = AppState.addEventListener('change', (s) => s === 'active' && poll())
    return () => {
      stopped = true
      clearInterval(id)
      sub.remove()
    }
  }, [expire])
}
