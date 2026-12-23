import { useMemo } from 'react'
import { useStatusStore } from '@/store/statusStore'
import { Sparkline, type SparkTone } from '@/components/ui/Sparkline'
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * Les trois cartes de synthèse en haut, reprises de la référence : un titre
 * avec sa pastille de période, un grand chiffre, une variation signée avec sa
 * flèche, et une courbe dégradée qui file jusqu'au bord de la carte.
 *
 * La teinte de chaque courbe est décorative — attribuée par carte pour la
 * variété, comme dans la référence. Le sens est donc toujours porté par la
 * flèche et par le signe explicite, jamais par la couleur seule.
 */

interface CardProps {
  title: string
  period: string
  value: string
  delta: number | null
  deltaSuffix?: string
  series: number[]
  tone: SparkTone
}

/** toFixed produit un point décimal ; en français c'est une virgule. */
function fr(value: number, decimals = 2): string {
  return value.toFixed(decimals).replace('.', ',')
}

function SummaryCard({ title, period, value, delta, deltaSuffix = ' %', series, tone }: CardProps) {
  const rising = delta !== null && delta > 0
  const falling = delta !== null && delta < 0

  return (
    <article className="card overflow-hidden">
      <div className="card-header">
        <h3 className="text-[13px] font-semibold text-ink-muted">{title}</h3>
        <span className="chip">{period}</span>
      </div>
      <div className="flex items-end justify-between gap-2 pl-4">
        <div className="pb-4">
          <p className="tabular text-[26px] font-extrabold leading-none tracking-[-0.02em] text-ink">
            {value}
          </p>
          {delta !== null && (
            <p
              className={cn(
                'tabular mt-2 flex items-center gap-1 text-2xs font-bold',
                rising ? 'text-bull' : falling ? 'text-bear' : 'text-ink-dim',
              )}
            >
              <span aria-hidden="true">{rising ? '↑' : falling ? '↓' : '→'}</span>
              {delta > 0 ? '+' : delta < 0 ? '−' : ''}
              {fr(Math.abs(delta))}
              {deltaSuffix}
            </p>
          )}
        </div>
        <Sparkline values={series} tone={tone} className="h-[58px] w-1/2 max-w-[190px]" />
      </div>
    </article>
  )
}

export function SummaryCards() {
  const equity = useStatusStore((s) => s.equity)
  const balance = useStatusStore((s) => s.balance)
  const capitalSource = useStatusStore((s) => s.capitalSource)
  const riskState = useStatusStore((s) => s.riskState)
  const trend = useStatusStore((s) => s.trend)

  const series = useMemo(
    () => ({
      equity: trend.map((p) => p.equity),
      dayPnl: trend.map((p) => p.dayPnl),
      drawdown: trend.map((p) => p.drawdown),
    }),
    [trend],
  )

  // L'équité s'écarte du solde arrêté du compte ; cet écart est le résultat
  // flottant de ce qui est ouvert en ce moment.
  const floatingPct = balance > 0 ? ((equity - balance) / balance) * 100 : null
  const dayPnl = typeof riskState.daily_pnl_pct === 'number' ? riskState.daily_pnl_pct : null
  const drawdown = riskState.drawdown_pct ?? 0

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <SummaryCard
        title="Équité de Billy"
        period={capitalSource === 'papier' ? 'Papier' : 'Compte MT5'}
        value={formatCurrency(equity)}
        delta={floatingPct}
        series={series.equity}
        tone="amber"
      />
      <SummaryCard
        title="P&L du jour"
        period="Aujourd’hui"
        value={dayPnl === null ? '—' : `${dayPnl >= 0 ? '+' : '−'}${fr(Math.abs(dayPnl))} %`}
        delta={dayPnl}
        series={series.dayPnl}
        tone="rose"
      />
      <SummaryCard
        title="Drawdown"
        period="Depuis le plus haut"
        value={`${drawdown < 0 ? '−' : ''}${fr(Math.abs(drawdown))} %`}
        delta={null}
        series={series.drawdown}
        tone="sky"
      />
    </div>
  )
}
