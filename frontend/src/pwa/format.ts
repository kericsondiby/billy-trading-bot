// Formats de la PWA : français, signe toujours écrit (le sens ne dépend jamais de la seule couleur).

const nf2 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const sign = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '')

export const num = (v: number) => nf2.format(v)
export const money = (v: number) => `${nf2.format(v)} $`
export const signedMoney = (v: number) => `${sign(v)}${nf2.format(Math.abs(v))} $`
export const signedNum = (v: number) => `${sign(v)}${nf2.format(Math.abs(v))}`
export const signedPct = (v: number) => `${sign(v)}${nf2.format(Math.abs(v))} %`
export const lots = (v: number) => v.toFixed(2).replace('.', ',')

/** Couleur d'un résultat : vert, rouge, ou neutre à zéro. */
export const tone = (v: number) => (v > 0 ? 'text-pwa-up' : v < 0 ? 'text-pwa-down' : 'text-pwa-ink2')

export const hhmm = (iso: string | null) =>
  iso === null ? '—' : new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

export const dayLabel = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

/**
 * Jeton OKLCH (« L C H » dans une propriété CSS) → couleur rgba que le canvas du graphique sait lire.
 * Passer par un pixel de canvas convertit n'importe quelle couleur CSS en sRGB, quelle que soit la
 * façon dont le navigateur la sérialise.
 */
let pixel: CanvasRenderingContext2D | null = null

export function tokenColor(name: string, alpha = 1): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  pixel ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!pixel || !value) return 'rgba(128, 128, 128, 1)'
  pixel.clearRect(0, 0, 1, 1)
  pixel.fillStyle = `oklch(${value} / ${alpha})`
  pixel.fillRect(0, 0, 1, 1)
  const d = pixel.getImageData(0, 0, 1, 1).data
  return `rgba(${d[0]}, ${d[1]}, ${d[2]}, ${((d[3] ?? 255) / 255).toFixed(3)})`
}
