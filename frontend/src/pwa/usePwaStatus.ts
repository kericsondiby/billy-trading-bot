import { createContext, useContext, useEffect, useState } from 'react'
import { api, ApiError } from '@/api/client'
import { useAuth } from '@/hooks/auth-context'
import { useStatusStore } from '@/store/statusStore'

const POLL_MS = 3_000

/**
 * État du moteur, relu toutes les 3 s dès l'ouverture (le WebSocket n'existe pas dans l'image : la
 * console l'attend d'abord, la PWA non). En pause quand l'appli n'est pas à l'écran, relu dès son
 * retour. Une session expirée renvoie à la connexion.
 */
export function usePwaStatus() {
  const applySnapshot = useStatusStore((s) => s.applySnapshot)
  const { expire } = useAuth()
  const [state, setState] = useState<{ at: number | null; failing: boolean }>({ at: null, failing: false })

  useEffect(() => {
    let stopped = false
    const poll = () => {
      if (stopped || document.hidden) return
      api
        .status()
        .then((snapshot) => {
          if (stopped) return
          applySnapshot(snapshot)
          setState({ at: Date.now(), failing: false })
        })
        .catch((err: unknown) => {
          if (stopped) return
          if (err instanceof ApiError && err.status === 401) {
            stopped = true
            expire()
            return
          }
          setState((s) => ({ ...s, failing: true }))
        })
    }
    poll()
    const id = setInterval(poll, POLL_MS)
    document.addEventListener('visibilitychange', poll)
    return () => {
      stopped = true
      clearInterval(id)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [applySnapshot, expire])

  return state
}

export interface PwaShell {
  /** Ouvre la feuille Armer / Observation (pastille d'état, menu). */
  openMode: () => void
  /** Dernière réponse du moteur (ms) ; null tant qu'aucune n'est arrivée. */
  updatedAt: number | null
  failing: boolean
}

export const PwaContext = createContext<PwaShell>({ openMode: () => {}, updatedAt: null, failing: false })

export const usePwaShell = () => useContext(PwaContext)
