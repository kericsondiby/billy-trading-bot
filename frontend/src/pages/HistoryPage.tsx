import { useEffect, useMemo, useState } from 'react'
import { api, ApiError } from '@/api/client'
import type { Deal } from '@/api/types'
import { PnlValue } from '@/components/ui/PnlValue'
import { formatPercent, formatPrice, formatTimestamp, formatVolume } from '@/lib/format'
import { cn } from '@/lib/utils'

interface HistoryStats {
  count: number
  wins: number
  losses: number
  winRate: number
  totalPnl: number
  grossProfit: number
  grossLoss: number
}

function computeStats(deals: Deal[]): HistoryStats {
  let wins = 0
  let losses = 0
  let totalPnl = 0
  let grossProfit = 0
  let grossLoss = 0

  for (const deal of deals) {
    totalPnl += deal.profit
    if (deal.profit > 0) {
      wins += 1
      grossProfit += deal.profit
    } else if (deal.profit < 0) {
      losses += 1
      grossLoss += deal.profit
    }
  }

  const decided = wins + losses
  return {
    count: deals.length,
    wins,
    losses,
    winRate: decided > 0 ? (wins / decided) * 100 : 0,
    totalPnl,
    grossProfit,
    grossLoss,
  }
}

// Four figures, so they read as one strip rather than four floating cards:
// one border, hairline dividers between the cells.
function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="bg-surface px-4 py-3">
      <span className="eyebrow">{label}</span>
      <div className={cn('tabular mt-1 text-2xl font-extrabold leading-none text-ink', tone)}>
        {value}
      </div>
    </div>
  )
}

const HEADERS = [
  { label: 'Ticket', align: 'left' },
  { label: 'Poche', align: 'left' },
  { label: 'Sens', align: 'left' },
  { label: 'Lots', align: 'right' },
  { label: 'Entrée', align: 'right' },
  { label: 'Sortie', align: 'right' },
  { label: 'Motif', align: 'left' },
  { label: 'Clôture', align: 'left' },
  { label: 'R', align: 'right' },
  { label: 'P&L', align: 'right' },
] as const

export function HistoryPage() {
  const [deals, setDeals] = useState<Deal[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    api
      .history()
      .then((data) => {
        if (!cancelled) setDeals(data)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(
          err instanceof ApiError ? err.message : 'Impossible de charger l’historique des trades.',
        )
      })
    return () => {
      cancelled = true
    }
  }, [])

  const stats = useMemo(() => computeStats(deals ?? []), [deals])
  const sortedDeals = useMemo(
    () =>
      deals ? [...deals].sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()) : [],
    [deals],
  )

  return (
    <main className="flex min-w-0 flex-col gap-3 px-3 pb-10 sm:gap-4 sm:px-4 lg:px-6 lg:pb-12">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line shadow-card sm:grid-cols-4">
        <Stat label="Trades clôturés" value={String(stats.count)} />
        <Stat
          label="Taux de réussite"
          value={formatPercent(stats.winRate)}
          tone={stats.count === 0 ? undefined : stats.winRate >= 50 ? 'text-bull' : 'text-bear'}
        />
        <Stat
          label="P&L total"
          value={
            (stats.totalPnl >= 0 ? '+' : '−') +
            Math.abs(stats.totalPnl).toFixed(2).replace('.', ',')
          }
          tone={stats.count === 0 ? undefined : stats.totalPnl >= 0 ? 'text-bull' : 'text-bear'}
        />
        <Stat label="Gains / pertes" value={`${stats.wins} / ${stats.losses}`} />
      </div>

      <section className="card min-h-[18rem]">
        <div className="card-header">
          <h2 className="card-title">Opérations clôturées</h2>
          <span className="chip">500 dernières</span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-surface">
              <tr>
                {HEADERS.map(({ label, align }) => (
                  <th
                    key={label}
                    className={cn(
                      'whitespace-nowrap border-b border-line px-4 py-2.5 text-[10px] font-semibold uppercase tracking-widest text-ink-dim',
                      align === 'right' && 'text-right',
                    )}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {error && (
                <tr>
                  <td colSpan={HEADERS.length} className="px-4 py-8 text-center text-2xs text-bear">
                    {error}
                  </td>
                </tr>
              )}
              {!error && deals === null && (
                <tr>
                  <td
                    colSpan={HEADERS.length}
                    className="px-4 py-8 text-center text-2xs text-ink-dim"
                  >
                    Chargement de l’historique…
                  </td>
                </tr>
              )}
              {!error && deals !== null && deals.length === 0 && (
                <tr>
                  <td
                    colSpan={HEADERS.length}
                    className="px-4 py-8 text-center text-2xs text-ink-dim"
                  >
                    Aucun trade clôturé pour l’instant
                  </td>
                </tr>
              )}
              {sortedDeals.map((deal) => (
                <tr key={`${deal.paper ? 'p' : 'm'}${deal.ticket}`} className="border-b border-line last:border-b-0">
                  <td className="whitespace-nowrap px-4 py-2.5 tabular text-xs text-ink-muted">
                    {deal.ticket}
                    {deal.paper && (
                      <span className="ml-2 rounded bg-surface-sunk px-1.5 py-px text-[10px] font-bold uppercase tracking-wider text-ink-dim">
                        papier
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-xs font-semibold text-ink">{deal.sleeve}</td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <span
                      className={cn(
                        'text-2xs font-bold',
                        deal.type === 'BUY' ? 'text-bull' : 'text-bear',
                      )}
                    >
                      {deal.type === 'BUY' ? '▲ ACHAT' : '▼ VENTE'}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right tabular text-xs text-ink">
                    {formatVolume(deal.volume)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right tabular text-xs text-ink">
                    {formatPrice(deal.entry_price)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right tabular text-xs text-ink">
                    {formatPrice(deal.price)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-2xs font-semibold text-ink-muted">{deal.reason}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 tabular text-xs text-ink-muted">
                    {formatTimestamp(deal.time)}
                  </td>
                  <td
                    className={cn(
                      'whitespace-nowrap px-4 py-2.5 text-right tabular text-xs',
                      deal.r > 0 ? 'text-bull' : deal.r < 0 ? 'text-bear' : 'text-ink-muted',
                    )}
                  >
                    {deal.r.toFixed(2).replace('.', ',')}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right">
                    <PnlValue value={deal.profit} className="text-xs" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  )
}
