import { useStatusStore } from '@/store/statusStore'
import { MeterRow } from '@/components/ui/MeterRow'

const fr = (value: number, decimals = 2) => value.toFixed(decimals).replace('.', ',')

/**
 * Les coupe-circuits du plan (§5.6), chacun face à son seuil : chaque ligne est une valeur
 * vivante avec une limite que le moteur ne franchira pas.
 */
export function RiskLimits() {
  const risk = useStatusStore((s) => s.riskState)
  const riskLevel = useStatusStore((s) => s.riskLevel)
  const hasData = Object.keys(risk).length > 0

  const open = risk.positions_open ?? 0
  const maxPositions = risk.max_positions ?? 2
  const dailyPnl = risk.daily_pnl_pct
  const dailyLimit = risk.daily_loss_limit_pct ?? 2.5
  const dailyUsed = typeof dailyPnl === 'number' && dailyPnl < 0 ? Math.abs(dailyPnl) : 0
  const dd = Math.abs(Math.min(risk.drawdown_pct ?? 0, 0))
  const ddHalf = risk.dd_half_pct ?? 10
  const ddStop = risk.dd_stop_pct ?? 20
  const applied = riskLevel * (dd >= ddHalf ? 0.5 : 1)

  return (
    <section className="card" aria-label="Coupe-circuits">
      <div className="card-header">
        <h2 className="card-title">Coupe-circuits</h2>
        <span className="chip chip-hint">
          {risk.blocked ? 'Bloqué' : risk.min_lot ? 'Petit compte' : 'En direct'}
        </span>
      </div>
      <div className="card-body">
        {!hasData ? (
          <p className="py-8 text-center text-2xs text-ink-dim">En attente du premier relevé du moteur</p>
        ) : (
          <>
            {risk.min_lot && (
              <p className="mb-3 rounded-md border border-warn/40 bg-warn/10 px-3 py-2 text-2xs font-semibold leading-snug text-warn">
                Petit compte : quand le plan donne moins de 0,01 lot, Billy prend 0,01 lot{' '}
                {(risk.max_risk_pct ?? 0) >= 100
                  ? 'à chaque signal, même si la perte au stop dépasse le solde (le stop-out du courtier la borne).'
                  : `seulement si la perte au stop reste sous ${risk.max_risk_pct ?? 0} % du solde, sinon il s’abstient.`}{' '}
                Ce réglage remplace les coupe-circuits en %.
              </p>
            )}
            {risk.blocked && (
              <p className="mb-3 rounded-md border border-warn/40 bg-warn/10 px-3 py-2 text-2xs font-semibold text-warn">
                {risk.blocked}
              </p>
            )}
            <ul>
              <MeterRow
                label="Positions ouvertes"
                value={String(open)}
                max={`max ${maxPositions}`}
                fraction={open / maxPositions}
                from="var(--chart-violet)"
                to="var(--chart-violet-2)"
              />
              <MeterRow
                label="Perte du jour consommée"
                value={`${fr(dailyUsed)} %`}
                max={`limite ${fr(dailyLimit, 1)} %`}
                fraction={dailyUsed / dailyLimit}
                from="var(--chart-amber)"
                to="var(--chart-amber-2)"
                tone={risk.daily_limit_hit ? 'warn' : 'default'}
                note={risk.daily_limit_hit ? 'arrêté' : undefined}
              />
              <MeterRow
                label="Drawdown"
                value={`${fr(dd)} %`}
                max={`arrêt à ${ddStop} %`}
                fraction={dd / ddStop}
                from="var(--chart-rose)"
                to="var(--chart-rose-2)"
                tone={dd >= ddHalf ? 'warn' : 'default'}
                note={dd >= ddStop ? 'arrêt' : dd >= ddHalf ? 'risque ½' : undefined}
              />
              <MeterRow
                label="Risque appliqué"
                value={`${fr(applied)}×`}
                max="du plan"
                fraction={applied}
                from="var(--chart-sky)"
                to="var(--chart-sky-2)"
              />
            </ul>
          </>
        )}
      </div>
    </section>
  )
}
