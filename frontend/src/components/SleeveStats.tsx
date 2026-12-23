import { useStatusStore } from '@/store/statusStore'
import { PnlValue } from '@/components/ui/PnlValue'
import { cn } from '@/lib/utils'

/**
 * Ce que chaque poche a produit sur le registre en cours (papier en observation, compte MT5 une
 * fois armé), à comparer au backtest : R moyen attendu ≈ +0,01 (Asie), +0,07 (Londres), +0,05 (New York).
 */
export function SleeveStats() {
  const sleeves = useStatusStore((s) => s.sleeves)
  const capitalSource = useStatusStore((s) => s.capitalSource)
  const total = sleeves.reduce(
    (acc, s) => ({ trades: acc.trades + s.trades, wins: acc.wins + s.wins, r: acc.r + s.r_total, pnl: acc.pnl + s.pnl }),
    { trades: 0, wins: 0, r: 0, pnl: 0 },
  )
  const rows = [
    ...sleeves.map((s) => ({ name: s.name, trades: s.trades, wins: s.wins, r: s.r_total, pnl: s.pnl })),
    { name: 'Total', ...total },
  ]

  return (
    <section className="card card-fill" aria-label="Bilan par poche">
      <div className="card-header">
        <h2 className="card-title">Bilan par poche</h2>
        <span className="chip">{capitalSource === 'papier' ? 'Papier' : 'Compte MT5'}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse text-left">
          <thead className="sticky top-0 z-10 bg-surface">
            <tr>
              {['Poche', 'Trades', 'Gagn.', 'R moy.', 'P&L'].map((h, i) => (
                <th
                  key={h}
                  className={cn(
                    'whitespace-nowrap border-b border-line py-2.5 text-[10px] font-semibold uppercase tracking-wider text-ink-dim',
                    i > 0 ? 'px-2 text-right' : 'pl-4 pr-2',
                  )}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className={cn('border-b border-line last:border-b-0', r.name === 'Total' && 'font-bold')}>
                <td className="whitespace-nowrap py-2.5 pl-4 pr-2 text-xs font-semibold text-ink">{r.name}</td>
                <td className="tabular whitespace-nowrap px-2 py-2.5 text-right text-xs text-ink">{r.trades}</td>
                <td className="tabular whitespace-nowrap px-2 py-2.5 text-right text-xs text-ink-muted">
                  {r.trades ? `${Math.round((100 * r.wins) / r.trades)} %` : '—'}
                </td>
                <td
                  className={cn(
                    'tabular whitespace-nowrap px-2 py-2.5 text-right text-xs',
                    r.r > 0 ? 'text-bull' : r.r < 0 ? 'text-bear' : 'text-ink-muted',
                  )}
                >
                  {r.trades ? (r.r / r.trades).toFixed(3).replace('.', ',') : '—'}
                </td>
                <td className="whitespace-nowrap py-2.5 pl-2 pr-4 text-right">
                  <PnlValue value={r.pnl} className="text-xs" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {total.trades === 0 && (
          <p className="px-4 py-4 text-center text-2xs text-ink-dim">Pas encore de trade clôturé.</p>
        )}
      </div>
    </section>
  )
}
