import { create } from 'zustand'
import { api, ApiError, DEMO, setSiteCredentials, SiteAuthError } from './api'
import { load, remove, save } from './storage'

// Deux verrous : l'auth basique du reverse proxy, s'il y en a un (identifiants gardés chiffrés sur le téléphone), puis le mot de
// passe de la console, échangé contre un cookie de session de 7 jours. Le mot de passe de la console n'est
// jamais enregistré : quand la session expire, l'appli le redemande.
const KEY = 'billy.site'

type Phase = 'loading' | 'signedOut' | 'signedIn'

interface Auth {
  phase: Phase
  /** Identifiant du site déjà enregistré : la connexion ne redemande alors que le mot de passe de la console. */
  siteUser: string | null
  expired: boolean
  boot: () => Promise<void>
  signIn: (consolePassword: string, site?: { user: string; password: string }) => Promise<string | null>
  expire: () => void
  signOut: () => Promise<void>
}

export const useAuth = create<Auth>((set, get) => ({
  phase: 'loading',
  siteUser: null,
  expired: false,

  boot: async () => {
    if (DEMO) {
      const me = await api.me()
      return set({ phase: me.authenticated ? 'signedIn' : 'signedOut', siteUser: null })
    }
    let stored: { user: string; password: string } | null = null
    try {
      const raw = await load(KEY)
      stored = raw ? (JSON.parse(raw) as { user: string; password: string }) : null
    } catch {
      stored = null
    }
    if (!stored) return set({ phase: 'signedOut', siteUser: null })
    setSiteCredentials(stored.user, stored.password)
    try {
      const me = await api.me()
      set({ phase: me.authenticated ? 'signedIn' : 'signedOut', siteUser: stored.user })
    } catch (err) {
      // Hors ligne au démarrage : on ouvre l'appli, l'écran dira que Billy est injoignable.
      if (err instanceof SiteAuthError) return set({ phase: 'signedOut', siteUser: null })
      set({ phase: err instanceof ApiError && err.status === 0 ? 'signedIn' : 'signedOut', siteUser: stored.user })
    }
  },

  signIn: async (consolePassword, site) => {
    if (site) setSiteCredentials(site.user, site.password)
    try {
      await api.me()
      await api.login(consolePassword)
    } catch (err) {
      if (err instanceof SiteAuthError) return 'Identifiant ou mot de passe du site incorrect.'
      if (err instanceof ApiError && err.status === 401) return 'Mot de passe de la console incorrect.'
      if (err instanceof ApiError) return err.message
      return 'La connexion a échoué. Réessaie.'
    }
    if (site) await save(KEY, JSON.stringify(site))
    set({ phase: 'signedIn', siteUser: site?.user ?? get().siteUser, expired: false })
    return null
  },

  expire: () => set({ phase: 'signedOut', expired: true }),

  signOut: async () => {
    await api.logout().catch(() => {})
    await remove(KEY).catch(() => {})
    setSiteCredentials('', null)
    set({ phase: 'signedOut', siteUser: null, expired: false })
  },
}))
