import { useCallback, useRef, useState } from 'react'
import type { Timeframe } from '@/api/types'
import { useTheme } from '@/hooks/theme-context'
import { useXauChart, type ChartPalette } from '@/hooks/useXauChart'
import { num, tokenColor } from './format'
import { Segmented } from './ui'

const UNITS = [
  { value: 'M1', label: '1m' },
  { value: 'M5', label: '5m' },
  { value: 'M15', label: '15m' },
  { value: 'M30', label: '30m' },
  { value: 'H1', label: '1h' },
  { value: 'H4', label: '4h' },
  { value: 'D1', label: '1j' },
] as const satisfies readonly { value: Timeframe; label: string }[]

const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'

function readPalette(): ChartPalette {
  return {
    text: tokenColor('--p-ink-2'),
    grid: tokenColor('--p-line', 0.6),
    border: tokenColor('--p-line'),
    up: tokenColor('--p-up'),
    down: tokenColor('--p-down'),
    accent: tokenColor('--p-link'),
  }
}

/** Le graphique occupe tout l'écran entre les deux barres, comme dans les applis de trading. */
export function ChartScreen() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [tf, setTf] = useState<Timeframe>('M5')
  const { theme } = useTheme()
  const { loading, error, lastClose } = useXauChart(containerRef, tf, readPalette, theme, FONT, true)
  const onChange = useCallback((v: Timeframe) => setTf(v), [])

  return (
    <div className="flex h-[calc(100dvh-109px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] min-h-[420px] flex-col">
      <div className="flex items-baseline justify-between px-4 pb-2 pt-3">
        <span className="text-[13px] text-pwa-ink2">Or / dollar · bougies {UNITS.find((u) => u.value === tf)?.label}</span>
        <span className="tabular text-[17px] font-semibold">{lastClose !== null ? num(lastClose) : '—'}</span>
      </div>
      <Segmented label="Unité de temps" options={UNITS} value={tf} onChange={onChange} className="mx-4" />
      <div className="relative mt-2 min-h-0 flex-1">
        <div ref={containerRef} className="absolute inset-0" />
        {loading && <p className="absolute inset-0 grid place-items-center text-[14px] text-pwa-ink2">Chargement…</p>}
        {error && !loading && (
          <p className="absolute inset-0 grid place-items-center px-6 text-center text-[14px] text-pwa-down">{error}</p>
        )}
      </div>
      <p className="border-t border-pwa-line px-4 py-2 text-[12px] leading-snug text-pwa-ink2">
        Trait plein : entrée · tirets : stop (rouge) et objectif (vert) · pointillés : seuils de cassure encore en jeu.
      </p>
    </div>
  )
}
