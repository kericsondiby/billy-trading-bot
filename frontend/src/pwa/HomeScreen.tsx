import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '@/api/client'
import type { Position, Sleeve } from '@/api/types'
import { useStatusStore } from '@/store/statusStore'
import { countdown, useNow } from '@/lib/time'
import { cn } from '@/lib/utils'
import { hhmm, lots, money, num, signedMoney, signedNum, signedPct, tone } from './format'
import { usePwaShell } from './usePwaStatus'
import { Fact, Row, SectionHeading, Sheet, Skeleton } from './ui'

const SIDE = { BUY: 'Achat', SELL: 'Vente' } as const

/** Équité du compte MT5 : l'argent réellement en jeu, quel que soit le mode de Billy. */
function Hero() {
  const loaded = useStatusStore((s) => s.hasLoaded)
  const account = useStatusStore((s) => s.account)
  const active = useStatusStore((s) => s.active)
  const dayPct = useStatusStore((s) => s.riskState.daily_pnl_pct)
  const paperBalance = useStatusStore((s) => s.balance)

  if (!loaded || !account) {
    return (
      <section className="px-4 pb-5 pt-4" aria-busy="true">
        <Skeleton className="h-4 w-44" />
        <Skeleton className="mt-3 h-9 w-40" />
        <Skeleton className="mt-3 h-4 w-56" />
      </section>
    )
  }
  const latent = account.equity - account.balance
  return (
    <section className="px-4 pb-5 pt-4">
      <p className="text-[13px] text-pwa-ink2">
        Compte {account.demo ? 'démo' : 'réel'} n° {account.login}
      </p>
      <p className="tabular mt-1 text-[34px] font-semibold leading-tight tracking-[-0.02em]">{money(account.equity)}</p>
      <p className="tabular mt-1 text-[15px]">
        <span className={tone(latent)}>{signedMoney(latent)}</span> <span className="text-pwa-ink2">latent</span>
        {typeof dayPct === 'number' && (
          <>
            <span className="text-pwa-ink3"> · </span>
            <span className="text-pwa-ink2">aujourd’hui{active ? '' : ' (papier)'}</span>{' '}
            <span className={tone(dayPct)}>{signedPct(dayPct)}</span>
          </>
        )}
      </p>
      <p className="mt-3 flex items-start gap-2 text-[13px] leading-snug text-pwa-ink2">
        <span className={cn('mt-[5px] h-2 w-2 shrink-0 rounded-full', active ? 'bg-pwa-armed' : 'bg-pwa-ink3')} aria-hidden="true" />
        {active
          ? 'Armé : Billy passe ses ordres sur ce compte.'
          : `Observation : Billy trade sur papier (${money(paperBalance)}), aucun ordre.`}
      </p>
    </section>
  )
}

/** Ce qui empêche de se fier à l'écran : terminal MT5 en panne, données anciennes, mauvais compte. */
function Alerts() {
  const { updatedAt, failing } = usePwaShell()
  const mt5 = useStatusStore((s) => s.mt5)
  const loaded = useStatusStore((s) => s.hasLoaded)
  const account = useStatusStore((s) => s.account)
  const activeAccount = useStatusStore((s) => s.activeAccount)
  const now = useNow(5_000)
  const items: string[] = []
  if (failing && updatedAt !== null && now - updatedAt > 12_000) {
    items.push(
      `Billy ne répond pas : données de ${new Date(updatedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}.`,
    )
  }
  if (loaded && mt5 !== 'ok' && mt5 !== 'démarrage') items.push(`Terminal MT5 injoignable (${mt5.replace(/^erreur : /, '')}). Billy réessaie toutes les 10 s.`)
  if (account && activeAccount !== null && account.login !== activeAccount) {
    items.push(`Le terminal MT5 est sur le compte n° ${account.login}, pas sur le compte actif n° ${activeAccount}.`)
  }
  if (items.length === 0) return null
  return (
    <div className="mx-4 mb-4 rounded-[10px] bg-pwa-down/10 px-3.5 py-3" role="alert">
      {items.map((t) => (
        <p key={t} className="text-[14px] leading-snug text-pwa-ink">
          {t}
        </p>
      ))}
    </div>
  )
}

/** Cotation de l'or : dernier prix, variation depuis l'ouverture du jour (bougie D1), écart. */
function Quote() {
  const minuteBar = useStatusStore((s) => s.minuteBar)
  const spread = useStatusStore((s) => s.spread)
  const marketOpen = useStatusStore((s) => s.marketOpen)
  const loaded = useStatusStore((s) => s.hasLoaded)
  const [dayOpen, setDayOpen] = useState<number | null>(null)
  const [tick, setTick] = useState<{ n: number; dir: 'up' | 'down' } | null>(null)
  const last = useRef<number | null>(null)
  const price = minuteBar?.close ?? null

  useEffect(() => {
    const load = () =>
      api
        .chartData('D1')
        .then((c) => setDayOpen(c.at(-1)?.open ?? null))
        .catch(() => {})
    load()
    const id = setInterval(load, 300_000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (price === null) return
    if (last.current !== null && price !== last.current) {
      setTick((t) => ({ n: (t?.n ?? 0) + 1, dir: price > last.current! ? 'up' : 'down' }))
    }
    last.current = price
  }, [price])

  const change = price !== null && dayOpen ? price - dayOpen : null
  return (
    <Link
      to="/app/graphique"
      className="flex items-center justify-between gap-3 border-y border-pwa-line px-4 py-3 active:bg-pwa-bar"
    >
      <span>
        <span className="block text-[15px] font-semibold">XAUUSD</span>
        <span className="tabular mt-0.5 block text-[13px] text-pwa-ink2">
          Or / dollar{loaded && !marketOpen ? ' · marché fermé' : spread ? ` · écart ${num(spread)}` : ''}
        </span>
      </span>
      <span className="text-right">
        <span
          key={tick?.n ?? 0}
          className={cn(
            'tabular -mx-1 block rounded px-1 text-[17px] font-semibold',
            tick && (tick.dir === 'up' ? 'pwa-tick-up' : 'pwa-tick-down'),
          )}
        >
          {price !== null ? num(price) : '—'}
        </span>
        {change !== null && dayOpen && (
          <span className={cn('tabular mt-0.5 block text-[13px]', tone(change))}>
            {signedNum(change)} ({signedPct((change / dayOpen) * 100)})
          </span>
        )}
      </span>
    </Link>
  )
}

function PositionSheet({ position, onClose }: { position: Position | null; onClose: () => void }) {
  const p = position
  return (
    <Sheet open={p !== null} onClose={onClose} dismiss title={p ? `${SIDE[p.type]} ${lots(p.volume)} · ${p.sleeve}` : ''}>
      {p && (
        <>
          <p className={cn('tabular mt-1 text-[28px] font-semibold tracking-[-0.02em]', tone(p.profit))}>
            {signedMoney(p.profit)}
          </p>
          <dl className="mt-3">
            <Fact label="Entrée">{num(p.open_price)}</Fact>
            <Fact label="Stop">{p.sl != null ? num(p.sl) : 'aucun'}</Fact>
            <Fact label="Objectif">{p.tp ? num(p.tp) : 'aucun, sortie à l’heure'}</Fact>
            <Fact label="Sortie prévue">{hhmm(p.exit_at)}</Fact>
            <Fact label={p.paper ? 'Trade papier' : 'Ticket MT5'}>{p.paper ? `n° ${p.ticket}` : p.ticket}</Fact>
          </dl>
          <p className="mt-3 text-[13px] leading-snug text-pwa-ink2">
            {p.paper
              ? 'Trade papier : Billy le simule sur son capital fictif, aucun ordre n’est passé.'
              : 'Stop et objectif sont posés côté serveur ; Billy déplace le stop selon la règle de la session.'}
          </p>
        </>
      )}
    </Sheet>
  )
}

function Positions() {
  const loaded = useStatusStore((s) => s.hasLoaded)
  const positions = useStatusStore((s) => s.openPositions)
  const sleeves = useStatusStore((s) => s.sleeves)
  const [open, setOpen] = useState<Position | null>(null)
  const now = useNow()
  const next = sleeves
    .filter((s): s is Sleeve & { next: string } => !!s.next)
    .sort((a, b) => a.next.localeCompare(b.next))[0]

  return (
    <section aria-label="Positions ouvertes">
      <SectionHeading aside={positions.length ? `${positions.length} ouverte${positions.length > 1 ? 's' : ''}` : undefined}>
        Positions
      </SectionHeading>
      {!loaded ? (
        <div className="px-4 py-3">
          <Skeleton className="h-11 w-full" />
        </div>
      ) : positions.length === 0 ? (
        <p className="px-4 pb-1 pt-1 text-[15px] leading-snug text-pwa-ink2">
          Aucune position ouverte.
          {next && (
            <>
              {' '}
              Prochaine fenêtre : {next.name} à {hhmm(next.next)} ({countdown(next.next, now)}).
            </>
          )}
        </p>
      ) : (
        <div className="border-t border-pwa-line">
          {positions.map((p) => (
            <Row
              key={`${p.paper ? 'p' : 'r'}${p.ticket}`}
              onClick={() => setOpen(p)}
              title={
                <>
                  <span className={p.type === 'BUY' ? 'text-pwa-up' : 'text-pwa-down'}>{SIDE[p.type]}</span>{' '}
                  {lots(p.volume)} <span className="font-normal text-pwa-ink2">· {p.sleeve}</span>
                </>
              }
              detail={`Entrée ${num(p.open_price)} · stop ${p.sl != null ? num(p.sl) : 'aucun'}${p.tp ? ` · obj. ${num(p.tp)}` : ''}`}
              value={<span className={tone(p.profit)}>{signedMoney(p.profit)}</span>}
              valueDetail={p.paper ? 'papier' : `sortie ${hhmm(p.exit_at)}`}
            />
          ))}
        </div>
      )}
      <PositionSheet position={open} onClose={() => setOpen(null)} />
    </section>
  )
}

function todayText(s: Sleeve): string {
  if (s.today) return s.today.charAt(0).toUpperCase() + s.today.slice(1)
  return 'En attente du signal'
}

function SessionSheet({ sleeve, onClose }: { sleeve: Sleeve | null; onClose: () => void }) {
  const levels = useStatusStore((s) => s.levels)
  const now = useNow()
  const s = sleeve
  const mine = s ? levels.filter((l) => l.sleeve === s.name) : []
  return (
    <Sheet open={s !== null} onClose={onClose} dismiss title={s ? `Session ${s.name}` : ''}>
      {s && (
        <>
          <p className="mt-2 text-[15px] leading-relaxed text-pwa-ink2">{s.rule}</p>
          <dl className="mt-3">
            <Fact label="Aujourd’hui">
              <span className="block max-w-[15rem] whitespace-normal text-right">{todayText(s)}</span>
            </Fact>
            {s.info && (
              <Fact label="Marché">
                <span className="block max-w-[15rem] whitespace-normal text-right">{s.info}</span>
              </Fact>
            )}
            {mine.map((l) => (
              <Fact key={`${l.side}${l.price}`} label={l.side > 0 ? 'Achat au-dessus de' : 'Vente en dessous de'}>
                {num(l.price)}
              </Fact>
            ))}
            {s.next && (
              <Fact label="Prochaine fenêtre">
                {new Date(s.next).toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit' })} (
                {countdown(s.next, now)})
              </Fact>
            )}
            <Fact label="Gain visé par objectif">{num(s.gain_pct)} % du solde</Fact>
            <Fact label="Trades">
              {s.trades} ({s.wins} gagnant{s.wins > 1 ? 's' : ''})
            </Fact>
            <Fact label="Résultat">
              <span className={tone(s.pnl)}>
                {signedMoney(s.pnl)} · {signedNum(s.r_total)} R
              </span>
            </Fact>
          </dl>
        </>
      )}
    </Sheet>
  )
}

function Sessions() {
  const loaded = useStatusStore((s) => s.hasLoaded)
  const sleeves = useStatusStore((s) => s.sleeves)
  const [open, setOpen] = useState<Sleeve | null>(null)
  const now = useNow()
  return (
    <section aria-label="Sessions du jour">
      <SectionHeading>Sessions</SectionHeading>
      {!loaded ? (
        <div className="px-4 py-3">
          <Skeleton className="h-28 w-full" />
        </div>
      ) : (
        <div className="border-t border-pwa-line">
          {sleeves.map((s) => (
            <Row
              key={s.name}
              onClick={() => setOpen(s)}
              chevron
              title={s.name}
              detail={
                <span className={s.today?.startsWith('Échec') ? 'text-pwa-down' : undefined}>{todayText(s)}</span>
              }
              value={s.next ? hhmm(s.next) : '—'}
              valueDetail={s.next ? countdown(s.next, now) : 'fenêtre passée'}
            />
          ))}
        </div>
      )}
      <SessionSheet sleeve={open} onClose={() => setOpen(null)} />
    </section>
  )
}

export function HomeScreen() {
  return (
    <>
      <Hero />
      <Alerts />
      <Quote />
      <Positions />
      <Sessions />
      <p className="px-4 pb-6 pt-6 text-[13px] leading-snug text-pwa-ink2">
        Heures affichées à l’heure du téléphone. Billy suit le plan de trading : il n’entre qu’au signal de sa
        session.
      </p>
    </>
  )
}
