import { useStatusStore } from '@/store/statusStore'
import { cn } from '@/lib/utils'

function Row({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line py-2 last:border-b-0">
      <dt className="text-2xs text-ink-muted">{label}</dt>
      <dd className={cn('tabular text-[13px] font-bold text-ink', tone)}>{value}</dd>
    </div>
  )
}

/**
 * La journée de trading en cours (17:00 → 17:00 New York, la coupure quotidienne d'Exness) et ce
 * qui conditionne les poches : marché, volatilité, tendance, coût d'entrée.
 */
export function DayCard() {
  const day = useStatusStore((s) => s.day)
  const marketOpen = useStatusStore((s) => s.marketOpen)
  const spread = useStatusStore((s) => s.spread)
  const mt5 = useStatusStore((s) => s.mt5)
  const updated = useStatusStore((s) => s.updated)

  const trend = day?.trend ?? 0
  const date = day ? new Date(`${day.date}T12:00:00Z`) : null

  return (
    <section className="card" aria-label="Journée de trading">
      <div className="card-header">
        <h2 className="card-title">Journée de trading</h2>
        <span
          className={cn(
            'chip',
            mt5 === 'ok' ? (marketOpen ? 'text-bull' : 'text-warn') : 'text-bear',
          )}
        >
          {mt5 !== 'ok' ? 'MT5 hors ligne' : marketOpen ? 'Marché ouvert' : 'Marché fermé'}
        </span>
      </div>
      <div className="card-body">
        <p className="text-[22px] font-extrabold capitalize leading-tight tracking-[-0.02em] text-ink">
          {date ? date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : '—'}
        </p>
        {day?.early_close && (
          <p className="mt-1 text-2xs font-semibold text-warn">
            Clôture anticipée : pas de trade Londres ni New York.
          </p>
        )}
        <dl className="mt-3">
          <Row label="Volatilité (ATR14)" value={day?.atr ? `${day.atr.toFixed(2).replace('.', ',')} $` : '—'} />
          <Row
            label="Tendance (SMA20)"
            value={trend > 0 ? '↑ haussière' : trend < 0 ? '↓ baissière' : '→ neutre'}
            tone={trend > 0 ? 'text-bull' : trend < 0 ? 'text-bear' : undefined}
          />
          <Row label="Spread" value={`${spread.toFixed(3).replace('.', ',')} $`} />
          <Row
            label="Mise à jour"
            value={updated ? new Date(updated).toLocaleTimeString('fr-FR') : '—'}
          />
        </dl>
        {mt5 !== 'ok' && <p className="mt-2 text-2xs leading-snug text-bear">{mt5}</p>}
      </div>
    </section>
  )
}
