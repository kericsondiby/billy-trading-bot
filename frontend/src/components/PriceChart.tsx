import { useCallback, useRef, useState } from 'react'
import { TIMEFRAMES, type Timeframe } from '@/api/types'
import { useTheme } from '@/hooks/theme-context'
import { useXauChart, type ChartPalette } from '@/hooks/useXauChart'
import { formatPrice } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * Resolve a design token to a colour lightweight-charts can parse.
 *
 * The tokens are bare HSL triplets, so the obvious `hsl(${triplet})` produces
 * the modern space-separated form — `hsl(256 12% 46%)` — which the chart's own
 * colour parser rejects outright ("Cannot parse color"), taking the component
 * down with it. Rather than hand-assembling a legacy comma form and hoping it
 * stays parseable, hand the value to the browser and read back what it
 * normalizes to (`rgb(r, g, b)`), which every parser understands. That also
 * means the tokens can change format later without breaking the chart.
 */
let probe: HTMLSpanElement | null = null

function resolveColor(value: string, fallback: string): string {
  if (!value) return fallback
  if (!probe) {
    probe = document.createElement('span')
    probe.style.display = 'none'
    document.body.appendChild(probe)
  }
  probe.style.color = ''
  probe.style.color = value
  // An unparseable value leaves the property empty, so this catches a token
  // that has gone missing instead of silently painting the chart black.
  if (!probe.style.color) return fallback
  return getComputedStyle(probe).color || fallback
}

/**
 * lightweight-charts paints to a canvas, so it can't inherit the theme from
 * CSS the way the rest of the console does — the colours have to be read out
 * of the custom properties and pushed into the chart whenever the theme flips.
 */
function readPalette(): ChartPalette {
  const styles = getComputedStyle(document.documentElement)
  const token = (name: string, fallback: string) =>
    resolveColor(`hsl(${styles.getPropertyValue(name).trim()})`, fallback)

  const line = token('--line', '#dcd8e6')
  return {
    text: token('--ink-dim', '#918aa1'),
    grid: line,
    border: line,
    up: token('--bull', '#0f7052'),
    down: token('--bear', '#ab3428'),
    accent: token('--accent', '#6d45e8'),
  }
}

export function PriceChart() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [timeframe, setTimeframe] = useState<Timeframe>('M5')
  const { theme } = useTheme()
  const { loading, error, lastClose } = useXauChart(containerRef, timeframe, readPalette, theme, '"DM Mono", ui-monospace, monospace')

  const handleTimeframe = useCallback((tf: Timeframe) => setTimeframe(tf), [])

  return (
    <section className="card card-fill" aria-label="Graphique du cours XAUUSD">
      <div className="card-header">
        <div className="flex items-baseline gap-2.5">
          <h2 className="card-title">Cours</h2>
          {lastClose !== null && (
            <span className="tabular text-2xs font-semibold text-ink-muted">
              {formatPrice(lastClose)}
            </span>
          )}
        </div>
        {/* Sept unités de temps ne tiennent pas en largeur sur un téléphone :
            le groupe défile plutôt que de comprimer chaque bouton sous la
            taille du doigt. */}
        <div
          className="-mr-1 flex min-w-0 shrink gap-0.5 overflow-x-auto rounded-md bg-surface-sunk p-1"
          role="group"
          aria-label="Unité de temps"
        >
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              type="button"
              aria-pressed={tf === timeframe}
              onClick={() => handleTimeframe(tf)}
              className={cn(
                'tabular shrink-0 rounded-sm px-2.5 py-1.5 text-2xs font-semibold transition-colors sm:px-2 sm:py-1',
                tf === timeframe
                  ? 'bg-accent text-accent-fg'
                  : 'text-ink-muted hover:text-ink',
              )}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>
      <div className="relative min-h-[15rem] flex-1 px-2 pb-2">
        <div ref={containerRef} className="absolute inset-x-2 bottom-2 top-0" />
        {loading && (
          <div className="absolute inset-0 grid place-items-center text-2xs text-ink-dim">
            Chargement du graphique…
          </div>
        )}
        {error && !loading && (
          <div className="absolute inset-0 grid place-items-center text-2xs text-bear">{error}</div>
        )}
      </div>
    </section>
  )
}
