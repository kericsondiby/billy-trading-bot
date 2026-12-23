import { useStatusStore } from '@/store/statusStore'
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/utils'

function Figure({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-md bg-surface-sunk px-2.5 py-2">
      <dt className="text-[10px] font-semibold uppercase tracking-widest text-ink-dim">{label}</dt>
      <dd className={cn('tabular mt-0.5 text-[13px] font-bold text-ink', tone)}>{value}</dd>
    </div>
  )
}

/**
 * Le compte du terminal MT5 (conteneur wine) auquel Billy est branché. En observation, Billy
 * trade sur un capital papier : on l'indique sous le compte pour ne jamais confondre les deux.
 */
export function AccountSummary() {
  const account = useStatusStore((s) => s.account)
  const capitalSource = useStatusStore((s) => s.capitalSource)
  const balance = useStatusStore((s) => s.balance)
  const activeAccount = useStatusStore((s) => s.activeAccount)

  if (!account) {
    return <p className="text-2xs text-ink-dim">En attente du terminal MT5…</p>
  }

  const floating = account.equity - account.balance

  return (
    <div>
      <span className="flex items-center gap-2 text-2xs font-semibold text-ink-dim">
        Équité
        <span
          className={cn(
            'rounded px-1.5 py-px text-[10px] font-bold uppercase tracking-wider',
            account.demo ? 'bg-accent/15 text-accent' : 'bg-bear/15 text-bear',
          )}
        >
          {account.demo ? 'Démo' : 'Réel'}
        </span>
      </span>
      <p className="tabular mt-0.5 text-[26px] font-extrabold leading-none tracking-[-0.02em] text-ink">
        {formatCurrency(account.equity)}
      </p>

      <dl className="mt-3 grid grid-cols-2 gap-1.5">
        <Figure label="Solde" value={formatCurrency(account.balance)} />
        <Figure
          label="Latent"
          value={`${floating > 0 ? '+' : floating < 0 ? '−' : ''}${formatCurrency(Math.abs(floating))}`}
          tone={floating > 0 ? 'text-bull' : floating < 0 ? 'text-bear' : undefined}
        />
      </dl>

      <p className="tabular mt-2 text-2xs text-ink-muted">
        n° {account.login} · {account.server} · 1:{account.leverage}
      </p>
      {activeAccount !== null && account.login !== activeAccount && (
        <p className="mt-1 text-2xs font-semibold leading-snug text-warn" role="alert">
          Pas le compte actif (n° {activeAccount}) : voir la page Comptes.
        </p>
      )}
      <p className="mt-1 text-2xs leading-snug text-ink-dim">
        {capitalSource === 'papier'
          ? `Billy trade sur un capital papier de ${formatCurrency(balance)} tant qu’il est en observation.`
          : 'Billy trade sur ce compte.'}
      </p>
    </div>
  )
}
