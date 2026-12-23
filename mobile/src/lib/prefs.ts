import { create } from 'zustand'
import { setInstance } from './api'
import { load, save } from './storage'
import type { Instance } from './types'

export type ThemeChoice = 'system' | 'light' | 'dark'

interface Prefs {
  theme: ThemeChoice
  /** Empreinte (ou code du téléphone) avant d'armer, de tout clôturer ou de changer de compte. */
  biometric: boolean
  /** Billy de l'or ou du bitcoin. */
  instance: Instance
  set: (p: Partial<Pick<Prefs, 'theme' | 'biometric' | 'instance'>>) => void
  hydrate: () => Promise<void>
}

const KEY = 'billy.prefs'

export const usePrefs = create<Prefs>((set, get) => ({
  theme: 'system',
  biometric: true,
  instance: 'XAUUSD',
  set: (p) => {
    set(p)
    const { theme, biometric, instance } = get()
    setInstance(instance)
    void save(KEY, JSON.stringify({ theme, biometric, instance })).catch(() => {})
  },
  hydrate: async () => {
    try {
      const raw = await load(KEY)
      if (raw) set(JSON.parse(raw) as Partial<Prefs>)
      setInstance(get().instance)
    } catch {
      // préférences illisibles : on garde les valeurs par défaut
    }
  },
}))
