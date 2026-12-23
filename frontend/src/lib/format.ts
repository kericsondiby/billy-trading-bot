// Formatage des valeurs numériques, en conventions françaises : espace fine
// comme séparateur de milliers, virgule décimale, symbole monétaire après le
// nombre. Toutes ces fonctions sont pures et assez légères pour être appelées
// directement dans le rendu.

const LOCALE = 'fr-FR'

const usd = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const usdSigned = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: 'always',
})

const plainSigned = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: 'always',
})

export function formatCurrency(value: number): string {
  return usd.format(value)
}

/** Montant signé, pour un P&L qui ne doit jamais dépendre de la seule couleur. */
export function formatSignedCurrency(value: number): string {
  return usdSigned.format(value)
}

export function formatSignedNumber(value: number): string {
  return plainSigned.format(value)
}

export function formatPrice(value: number, decimals = 2): string {
  return value.toLocaleString(LOCALE, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

export function formatPercent(value: number, decimals = 1): string {
  return `${value.toFixed(decimals).replace('.', ',')} %`
}

export function formatVolume(value: number): string {
  return value.toFixed(2).replace('.', ',')
}

export function formatTimestamp(value: string | number): string {
  const date = typeof value === 'number' ? new Date(value * 1000) : new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString(LOCALE, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

export function formatClockTime(date: Date = new Date()): string {
  return date.toLocaleTimeString(LOCALE, { hour12: false })
}
