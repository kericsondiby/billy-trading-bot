import { useStatusStore } from '@/store/statusStore'
import type { Sleeve, SleeveName } from '@/api/types'
import { cn } from '@/lib/utils'
import { countdown, useNow } from '@/lib/time'

const stripe: Record<SleeveName, string> = {
  Asie: 'linear-gradient(to bottom, hsl(var(--chart-rose)), hsl(var(--chart-rose-2)))',
  Londres: 'linear-gradient(to bottom, hsl(var(--chart-sky)), hsl(var(--chart-sky-2)))',
  'New York': 'linear-gradient(to bottom, hsl(var(--chart-violet)), hsl(var(--chart-violet-2)))',
  Scalp: 'hsl(var(--accent))',
}

function todayTone(today: string | null): string {
  if (!today) return 'text-ink-dim'
  if (today.startsWith('trade')) return 'text-bull'
  if (today.startsWith('Échec')) return 'text-bear'
  return 'text-warn'
}

function SleeveCell({ sleeve, now }: { sleeve: Sleeve; now: number }) {
  const when = sleeve.next ? new Date(sleeve.next) : null
  return (
    <li className="relative min-w-[15rem] flex-1 overflow-hidden rounded-md border border-line bg-surface-raised py-3 pl-4 pr-3.5">
      <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: stripe[sleeve.name] }} aria-hidden="true" />
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[14px] font-extrabold text-ink">{sleeve.name}</p>
        <span className="tabular text-2xs font-bold text-ink-muted">
          objectif +{sleeve.gain_pct.toFixed(2).replace('.', ',')} %
        </span>
      </div>
      <p className="mt-1 text-2xs leading-snug text-ink-muted">{sleeve.rule}</p>

      <p className={cn('mt-2.5 text-[12.5px] font-semibold leading-snug', todayTone(sleeve.today))}>
        {sleeve.today ?? 'Aujourd’hui : en attente du signal'}
      </p>
      {sleeve.info && <p className="tabular mt-1 text-2xs text-ink-muted">{sleeve.info}</p>}

      {when && (
        <p className="tabular mt-2 border-t border-line pt-2 text-2xs text-ink-dim">
          Prochaine fenêtre :{' '}
          <span className="font-semibold text-ink-muted">
            {when.toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}
          </span>{' '}
          ({countdown(sleeve.next!, now)})
        </p>
      )}
    </li>
  )
}

/**
 * La place la plus large de la console : c'est ici qu'on lit
 * ce que Billy va faire, ce qu'il a fait aujourd'hui, et pourquoi il s'est abstenu.
 */
export function SleevesPanel() {
  const sleeves = useStatusStore((s) => s.sleeves)
  const active = useStatusStore((s) => s.active)
  const now = useNow()

  return (
    <section className="card" aria-label="Les trois poches">
      <div className="card-header">
        <h2 className="card-title">Les trois poches</h2>
        <span className="chip chip-hint">{active ? 'Ordres réels' : 'Observation : trades papier'}</span>
      </div>
      <div className="card-body">
        {sleeves.length === 0 ? (
          <p className="py-8 text-center text-2xs text-ink-dim">En attente du premier relevé du moteur</p>
        ) : (
          <ol className="flex flex-col gap-2.5 md:flex-row" aria-label="Poches">
            {sleeves.map((sleeve) => (
              <SleeveCell key={sleeve.name} sleeve={sleeve} now={now} />
            ))}
          </ol>
        )}
      </div>
    </section>
  )
}
