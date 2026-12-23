// Formats français : espace fine, virgule, signe toujours écrit (le sens ne dépend jamais de la seule couleur).

const nf2 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const sign = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '')

export const num = (v: number) => nf2.format(v)
export const money = (v: number) => `${nf2.format(v)} $`
export const signedMoney = (v: number) => `${sign(v)}${nf2.format(Math.abs(v))} $`
export const signedNum = (v: number) => `${sign(v)}${nf2.format(Math.abs(v))}`
export const signedPct = (v: number) => `${sign(v)}${nf2.format(Math.abs(v))} %`
export const lots = (v: number) => v.toFixed(2).replace('.', ',')
export const pct = (v: number) => `${Math.round(v)} %`

export const SIDE = { BUY: 'Achat', SELL: 'Vente' } as const

/** Heure locale du téléphone. */
export const hhmm = (iso: string | number | null) =>
  iso === null ? '—' : new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

export const dayLabel = (iso: string) => {
  const s = new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** « dans 6 h 48 », « dans 12 min », « dans 2 j 3 h ». */
export function countdown(iso: string, now: number): string {
  const minutes = Math.max(0, Math.round((new Date(iso).getTime() - now) / 60_000))
  if (minutes < 60) return `dans ${minutes} min`
  const h = Math.floor(minutes / 60)
  if (h < 24) return `dans ${h} h ${String(minutes % 60).padStart(2, '0')}`
  return `dans ${Math.floor(h / 24)} j ${h % 24} h`
}

/** Chrono d'un match : « 12 min », « 1 h 12 ». */
export function elapsed(iso: string, now: number): string {
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000))
  if (minutes < 60) return `${minutes} min`
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`
}

// Motifs de sortie écrits par le moteur (billy/engine.py), en clair.
export const REASONS: Record<string, string> = {
  SL: 'Stop',
  TP: 'Objectif',
  SUIVEUR: 'Stop suiveur',
  HEURE: 'Heure de sortie',
  GAIN: 'Gain encaissé',
  MANUEL: 'Clôture manuelle',
  'COUPE-CIRCUIT': 'Coupe-circuit',
  'STOP-OUT': 'Stop-out du courtier',
  MT5: 'Clôturé dans MT5',
}
