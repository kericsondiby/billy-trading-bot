import { useEffect, useState, type FormEvent } from 'react'
import { api, ApiError } from '@/api/client'
import type { Account, AccountsResponse, MtAccount } from '@/api/types'
import { Button } from '@/components/ui/Button'
import { formatCurrency, formatTimestamp } from '@/lib/format'
import { useStatusStore } from '@/store/statusStore'
import { cn } from '@/lib/utils'

const errorText = (err: unknown) =>
  err instanceof ApiError ? err.message : 'La demande n’a pas atteint le serveur.'

const INPUT =
  'w-full rounded-md border border-line bg-surface-sunk px-3 py-2 text-sm text-ink placeholder:text-ink-dim focus-visible:border-accent'

function TypeBadge({ demo }: { demo: boolean | null }) {
  if (demo === null) {
    return <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-dim">jamais connecté</span>
  }
  return (
    <span
      className={cn(
        'rounded px-1.5 py-px text-[10px] font-bold uppercase tracking-wider',
        demo ? 'bg-accent/15 text-accent' : 'bg-bear/15 text-bear',
      )}
    >
      {demo ? 'Démo' : 'Réel'}
    </span>
  )
}

function balanceText(balance: number | null, currency: string | null) {
  if (balance === null) return '—'
  return currency && currency !== 'USD'
    ? `${balance.toFixed(2).replace('.', ',')} ${currency}`
    : formatCurrency(balance)
}

interface RowProps {
  account: MtAccount
  isActive: boolean
  onTerminal: boolean
  /** Compte du terminal, en direct : son solde remplace la dernière valeur enregistrée. */
  live: Account | null
  onChange: (data: AccountsResponse) => void
}

function AccountRow({ account, isActive, onTerminal, live, onChange }: RowProps) {
  const [confirm, setConfirm] = useState<'activate' | 'remove' | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const real = account.demo === false
  const balance = onTerminal && live ? live.balance : account.balance
  const resume = isActive && !onTerminal

  const run = async (action: () => Promise<AccountsResponse>) => {
    setPending(true)
    setError(null)
    try {
      onChange(await action())
      setConfirm(null)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
      <div className="min-w-0 flex-1 basis-56">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-bold text-ink">{account.label || `Compte ${account.login}`}</span>
          <TypeBadge demo={account.demo} />
          {isActive && (
            <span className="rounded bg-bull/15 px-1.5 py-px text-[10px] font-bold uppercase tracking-wider text-bull">
              Actif
            </span>
          )}
        </div>
        <p className="tabular mt-0.5 text-2xs text-ink-muted">
          n° {account.login} · {account.server}
          {onTerminal ? ' · terminal connecté' : account.seen ? ` · vu le ${formatTimestamp(account.seen)}` : ''}
        </p>
      </div>

      <div className="tabular text-right">
        <span className="eyebrow block">{onTerminal ? 'Solde' : 'Dernier solde'}</span>
        <span className="text-sm font-bold text-ink">{balanceText(balance, account.currency)}</span>
      </div>

      <div className="flex gap-2">
        {(!isActive || resume) && (
          <Button size="sm" variant="secondary" onClick={() => setConfirm('activate')} disabled={pending}>
            {resume ? 'Reprendre' : 'Activer'}
          </Button>
        )}
        {!isActive && (
          <Button size="sm" variant="ghost" onClick={() => setConfirm('remove')} disabled={pending}>
            Retirer
          </Button>
        )}
      </div>

      {confirm && (
        <div
          role="alertdialog"
          aria-label={confirm === 'activate' ? 'Confirmer le changement de compte' : 'Confirmer le retrait du compte'}
          className="well basis-full px-3 py-2.5"
        >
          <p className="text-2xs leading-snug text-ink-muted">
            {confirm === 'remove'
              ? 'Retirer ce compte de la liste ? Le terminal MT5 garde son mot de passe.'
              : resume
                ? 'Ramener le terminal MT5 sur ce compte ?'
                : real
                  ? `Passer sur le compte RÉEL n° ${account.login} ? Billy repasse en observation : il faudra le réarmer pour trader avec de l’argent réel.`
                  : 'Passer sur ce compte ? Billy repasse en observation : il faudra le réarmer pour trader dessus.'}
          </p>
          <div className="mt-2 flex gap-2">
            <Button
              size="sm"
              variant={confirm === 'remove' || real ? 'danger' : 'primary'}
              disabled={pending}
              onClick={() =>
                void run(() =>
                  confirm === 'remove' ? api.accounts.remove(account.login) : api.accounts.activate(account.login),
                )
              }
            >
              {pending ? 'Patience…' : confirm === 'remove' ? 'Retirer' : 'Confirmer'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => {
                setConfirm(null)
                setError(null)
              }}
            >
              Annuler
            </Button>
          </div>
        </div>
      )}
      {error && (
        <p className="basis-full text-2xs leading-snug text-bear" role="alert">
          {error}
        </p>
      )}
    </li>
  )
}

function AddAccountForm({ onChange }: { onChange: (data: AccountsResponse) => void }) {
  const [login, setLogin] = useState('')
  const [server, setServer] = useState('')
  const [label, setLabel] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      onChange(await api.accounts.save(Number(login), server.trim(), label.trim()))
      setLogin('')
      setServer('')
      setLabel('')
    } catch (err) {
      setError(errorText(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="card-body">
      <div className="grid gap-3 sm:grid-cols-[1fr_1.3fr_1.2fr_auto] sm:items-end">
        <label className="block">
          <span className="eyebrow mb-1.5 block">Numéro</span>
          <input
            className={INPUT}
            inputMode="numeric"
            pattern="[0-9]{1,19}"
            required
            value={login}
            onChange={(e) => setLogin(e.target.value.replace(/\D/g, ''))}
            placeholder="52001234"
            autoComplete="off"
          />
        </label>
        <label className="block">
          <span className="eyebrow mb-1.5 block">Serveur</span>
          <input
            className={INPUT}
            required
            maxLength={64}
            value={server}
            onChange={(e) => setServer(e.target.value)}
            placeholder="Exness-MT5Real8"
            autoComplete="off"
          />
        </label>
        <label className="block">
          <span className="eyebrow mb-1.5 block">Nom (facultatif)</span>
          <input
            className={INPUT}
            maxLength={40}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Pro réel"
            autoComplete="off"
          />
        </label>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? 'Ajout…' : 'Ajouter'}
        </Button>
      </div>
      {error && (
        <p className="mt-2 text-2xs leading-snug text-bear" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}

/**
 * Comptes MT5 sur lesquels Billy peut trader, et choix du compte actif. Billy ne voit jamais de
 * mot de passe : le terminal garde ceux enregistrés lors d'une connexion par VNC.
 */
export function AccountsPage() {
  const [data, setData] = useState<AccountsResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const live = useStatusStore((s) => s.account)
  const liveActive = useStatusStore((s) => s.activeAccount)
  const armed = useStatusStore((s) => s.active)

  useEffect(() => {
    let cancelled = false
    api.accounts
      .list()
      .then((d) => {
        if (!cancelled) setData(d)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorText(err))
      })
    return () => {
      cancelled = true
    }
  }, [])

  const active = data?.active ?? liveActive
  const terminal = live?.login ?? data?.terminal ?? null
  const accounts = data?.accounts ?? []

  return (
    <main className="flex min-w-0 flex-col gap-3 px-3 pb-10 sm:gap-4 sm:px-4 lg:px-6 lg:pb-12">
      {active !== null && terminal !== null && terminal !== active && (
        <p className="rounded-lg border border-warn/40 bg-warn/10 px-4 py-3 text-xs leading-snug text-ink" role="alert">
          Le terminal MT5 est sur le compte n° {terminal}, pas sur le compte actif n° {active}.{' '}
          {armed
            ? 'Billy, armé, l’y ramène.'
            : 'Billy refuse de s’armer tant que c’est le cas : « Reprendre » ou active un autre compte.'}
        </p>
      )}

      <section className="card">
        <div className="card-header">
          <h2 className="card-title">Comptes MT5</h2>
          <span className="chip">
            {accounts.length} compte{accounts.length === 1 ? '' : 's'}
          </span>
        </div>
        {error && <p className="px-4 pb-4 text-2xs text-bear">{error}</p>}
        {!error && data === null && <p className="px-4 pb-4 text-2xs text-ink-dim">Chargement des comptes…</p>}
        {data !== null && accounts.length === 0 && (
          <p className="px-4 pb-4 text-2xs text-ink-dim">
            Aucun compte : le compte du terminal MT5 apparaîtra ici dès que Billy s’y connectera.
          </p>
        )}
        {accounts.length > 0 && (
          <ul className="divide-y divide-line border-t border-line">
            {accounts.map((account) => (
              <AccountRow
                key={account.login}
                account={account}
                isActive={account.login === active}
                onTerminal={account.login === terminal}
                live={live}
                onChange={setData}
              />
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <div className="card-header">
          <h2 className="card-title">Ajouter un compte</h2>
        </div>
        <AddAccountForm onChange={setData} />
        <div className="card-body pt-0">
          <p className="text-2xs font-semibold text-ink">Billy ne demande ni ne garde aucun mot de passe.</p>
          <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-2xs leading-snug text-ink-muted">
            <li>Ajoute le compte ici : numéro et serveur, tels qu’ils apparaissent dans MT5.</li>
            <li>
              Connecte-toi une fois à ce compte dans le terminal MT5 (accès VNC), en cochant « Enregistrer le mot de
              passe ». Si Billy est armé, il ramène aussitôt le terminal sur le compte actif : le mot de passe reste
              enregistré.
            </li>
            <li>Clique « Activer » : Billy passe sur ce compte en observation. Réarme-le depuis la console.</li>
          </ol>
        </div>
      </section>
    </main>
  )
}
