import { useEffect, useState, type FormEvent } from 'react'
import { api, ApiError } from '@/api/client'
import type { AccountsResponse, MtAccount } from '@/api/types'
import { useStatusStore } from '@/store/statusStore'
import { CheckIcon, PlusIcon } from '@/components/ui/icons'
import { cn } from '@/lib/utils'
import { money } from './format'
import { Action, Fact, Sheet, Skeleton } from './ui'

const errorText = (err: unknown) =>
  err instanceof ApiError ? err.message : 'La demande n’a pas atteint Billy. Réessaie.'

const INPUT =
  'mt-1.5 h-12 w-full rounded-[10px] border border-pwa-line bg-pwa-bar px-3.5 text-[16px] text-pwa-ink outline-none focus:border-pwa-link'

function kind(a: MtAccount) {
  return a.demo === null ? 'jamais connecté' : a.demo ? 'démo' : 'réel'
}

function AccountSheet({
  account,
  isActive,
  onTerminal,
  onClose,
  onChange,
}: {
  account: MtAccount | null
  isActive: boolean
  onTerminal: boolean
  onClose: () => void
  onChange: (d: AccountsResponse) => void
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const a = account
  const close = () => {
    setError(null)
    onClose()
  }
  const run = async (action: () => Promise<AccountsResponse>) => {
    setPending(true)
    setError(null)
    try {
      onChange(await action())
      onClose()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setPending(false)
    }
  }
  const real = a?.demo === false
  const resume = isActive && !onTerminal
  return (
    <Sheet open={a !== null} onClose={close} title={a ? a.label || `Compte n° ${a.login}` : ''}>
      {a && (
        <>
          <dl className="mt-3">
            <Fact label="Numéro">{a.login}</Fact>
            <Fact label="Serveur">{a.server}</Fact>
            <Fact label="Type">{kind(a)}</Fact>
            <Fact label="Dernier solde vu">{a.balance === null ? '—' : money(a.balance)}</Fact>
          </dl>
          {(!isActive || resume) && (
            <p className="mt-3 text-[14px] leading-relaxed text-pwa-ink2">
              {resume
                ? 'Ramène le terminal MT5 sur ce compte, le compte actif de Billy.'
                : `Billy passera sur ce compte${real ? ' RÉEL' : ''} et repassera en observation : il faudra le réarmer pour y trader. Refusé tant qu’une position de Billy est ouverte.`}
            </p>
          )}
          {error && (
            <p className="mt-3 text-[14px] leading-snug text-pwa-down" role="alert">
              {error}
            </p>
          )}
          <div className="mt-5 grid gap-2">
            {(!isActive || resume) && (
              <Action tone={real ? 'danger' : 'accent'} disabled={pending} onClick={() => void run(() => api.accounts.activate(a.login))}>
                {pending ? 'Connexion du terminal…' : resume ? 'Reprendre ce compte' : 'Activer ce compte'}
              </Action>
            )}
            {!isActive && (
              <Action tone="quiet" disabled={pending} className="text-pwa-down" onClick={() => void run(() => api.accounts.remove(a.login))}>
                Retirer de la liste
              </Action>
            )}
            <Action tone="quiet" disabled={pending} onClick={close}>
              Fermer
            </Action>
          </div>
        </>
      )}
    </Sheet>
  )
}

function AddSheet({ open, onClose, onChange }: { open: boolean; onClose: () => void; onChange: (d: AccountsResponse) => void }) {
  const [login, setLogin] = useState('')
  const [server, setServer] = useState('')
  const [label, setLabel] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setPending(true)
    setError(null)
    try {
      onChange(await api.accounts.save(Number(login), server.trim(), label.trim()))
      setLogin('')
      setServer('')
      setLabel('')
      onClose()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setPending(false)
    }
  }
  return (
    <Sheet open={open} onClose={onClose} title="Ajouter un compte">
      <form onSubmit={(e) => void submit(e)} className="mt-3 space-y-3">
        <label className="block text-[14px] text-pwa-ink2">
          Numéro du compte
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
        <label className="block text-[14px] text-pwa-ink2">
          Serveur, tel qu’il apparaît dans MT5
          <input
            className={INPUT}
            required
            maxLength={64}
            value={server}
            onChange={(e) => setServer(e.target.value)}
            placeholder="Exness-MT5Real8"
            autoCapitalize="off"
            autoComplete="off"
          />
        </label>
        <label className="block text-[14px] text-pwa-ink2">
          Nom (facultatif)
          <input
            className={INPUT}
            maxLength={40}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Pro réel"
            autoComplete="off"
          />
        </label>
        {error && (
          <p className="text-[14px] leading-snug text-pwa-down" role="alert">
            {error}
          </p>
        )}
        <Action type="submit" disabled={pending}>
          {pending ? 'Ajout…' : 'Ajouter'}
        </Action>
      </form>
      <p className="mt-4 text-[13px] leading-relaxed text-pwa-ink2">
        Billy ne demande ni ne garde aucun mot de passe. Après l’ajout, connecte-toi une fois à ce compte dans le
        terminal MT5 (accès VNC) en cochant « Enregistrer le mot de passe », puis active-le ici.
      </p>
    </Sheet>
  )
}

/** Comptes MT5 : lequel est actif, sur lequel le terminal est connecté, et le changement de compte. */
export function AccountsScreen() {
  const [data, setData] = useState<AccountsResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<MtAccount | null>(null)
  const [adding, setAdding] = useState(false)
  const live = useStatusStore((s) => s.account)
  const liveActive = useStatusStore((s) => s.activeAccount)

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

  return (
    <>
      {active !== null && terminal !== null && terminal !== active && (
        <p className="mx-4 mt-4 rounded-[10px] bg-pwa-down/10 px-3.5 py-3 text-[14px] leading-snug" role="alert">
          Le terminal MT5 est sur le compte n° {terminal}, pas sur le compte actif n° {active}.
        </p>
      )}
      {error && <p className="px-4 py-6 text-[15px] text-pwa-down">{error}</p>}
      {!error && data === null && (
        <div className="space-y-3 px-4 py-4">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      )}
      {data && (
        <div className="mt-4 border-y border-pwa-line">
          {data.accounts.map((a) => {
            const isActive = a.login === active
            const balance = a.login === terminal && live ? live.balance : a.balance
            return (
              <button
                key={a.login}
                type="button"
                onClick={() => setOpen(a)}
                className="flex w-full items-center gap-3 border-b border-pwa-line px-4 py-3 text-left active:bg-pwa-bar"
              >
                <span className="grid h-6 w-6 shrink-0 place-items-center">
                  {isActive && <CheckIcon className="h-5 w-5 text-pwa-link" aria-label="Compte actif" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{a.label || `Compte n° ${a.login}`}</span>
                  <span className="mt-0.5 block truncate text-[13px] text-pwa-ink2">
                    {a.label ? `n° ${a.login} · ${a.server}` : a.server}
                    {a.login === terminal ? ' · terminal connecté' : ''}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="tabular block text-[15px] font-medium">{balance === null ? '—' : money(balance)}</span>
                  <span className={cn('mt-0.5 block text-[13px]', a.demo === false ? 'font-medium text-pwa-down' : 'text-pwa-ink2')}>
                    {kind(a)}
                  </span>
                </span>
              </button>
            )
          })}
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[15px] font-medium text-pwa-link active:bg-pwa-bar"
          >
            <PlusIcon className="h-5 w-5" />
            Ajouter un compte
          </button>
        </div>
      )}
      <p className="px-4 pt-4 text-[13px] leading-relaxed text-pwa-ink2">
        Le compte actif est celui sur lequel Billy trade. Le changement est refusé tant qu’une de ses positions est
        ouverte, et Billy repasse alors en observation.
      </p>
      <AccountSheet
        account={open}
        isActive={open?.login === active}
        onTerminal={open?.login === terminal}
        onClose={() => setOpen(null)}
        onChange={setData}
      />
      <AddSheet open={adding} onClose={() => setAdding(false)} onChange={setData} />
    </>
  )
}
