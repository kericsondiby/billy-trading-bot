import { useEffect, useMemo, useState } from 'react'
import { api, ApiError } from '@/api/client'
import type { Deal } from '@/api/types'
import { cn } from '@/lib/utils'
import { dayLabel, hhmm, lots, num, signedMoney, signedNum, tone } from './format'
import { Segmented, Skeleton } from './ui'

const SIDE = { BUY: 'Achat', SELL: 'Vente' } as const
// Motifs de sortie écrits par le moteur (billy/engine.py), en clair.
const REASONS: Record<string, string> = {
  SL: 'Stop',
  TP: 'Objectif',
  SUIVEUR: 'Stop suiveur',
  HEURE: 'Heure de sortie',
  GAIN: 'Gain encaissé',
  MANUEL: 'Clôture manuelle',
  'COUPE-CIRCUIT': 'Coupe-circuit',
  'STOP-OUT': 'Stop-out du courtier',
  MT5: 'Clôturé dans MT5',
}
const FILTERS = [
  { value: 'reel', label: 'Compte MT5' },
  { value: 'papier', label: 'Papier' },
] as const

type Filter = (typeof FILTERS)[number]['value']

function Figure({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="bg-pwa-bg px-4 py-3">
      <dd className={cn('tabular text-[17px] font-semibold', className)}>{value}</dd>
      <dt className="mt-0.5 text-[12px] text-pwa-ink2">{label}</dt>
    </div>
  )
}

/** Trades clôturés du compte actif (ou du capital papier), du plus récent au plus ancien, par jour. */
export function HistoryScreen() {
  const [deals, setDeals] = useState<Deal[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter | null>(null)

  useEffect(() => {
    let cancelled = false
    api
      .history()
      .then((d) => {
        if (cancelled) return
        setDeals(d)
        setFilter((f) => f ?? (d.some((x) => !x.paper) ? 'reel' : 'papier'))
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Impossible de charger l’historique.')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const shown = useMemo(
    () => (deals ?? []).filter((d) => d.paper === (filter === 'papier')).sort((a, b) => b.time.localeCompare(a.time)),
    [deals, filter],
  )
  const days = useMemo(() => {
    const out: { day: string; items: Deal[] }[] = []
    for (const d of shown) {
      const label = dayLabel(d.time)
      const day = label.charAt(0).toUpperCase() + label.slice(1)
      if (out.at(-1)?.day !== day) out.push({ day, items: [] })
      out.at(-1)!.items.push(d)
    }
    return out
  }, [shown])

  const pnl = shown.reduce((s, d) => s + d.profit, 0)
  const r = shown.reduce((s, d) => s + d.r, 0)
  const wins = shown.filter((d) => d.profit > 0).length

  return (
    <>
      <div className="px-4 pt-3">
        <Segmented label="Trades" options={FILTERS} value={filter ?? 'reel'} onChange={setFilter} />
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-px border-y border-pwa-line bg-pwa-line min-[480px]:grid-cols-4">
        <Figure label="Trades" value={deals ? String(shown.length) : '—'} />
        <Figure label="Gagnants" value={shown.length ? `${Math.round((wins / shown.length) * 100)} %` : '—'} />
        <Figure label="Résultat" value={shown.length ? signedMoney(pnl) : '—'} className={tone(pnl)} />
        <Figure label="En R" value={shown.length ? signedNum(r) : '—'} className={tone(r)} />
      </dl>

      {error && <p className="px-4 py-6 text-[15px] text-pwa-down">{error}</p>}
      {!error && deals === null && (
        <div className="space-y-3 px-4 py-4">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      )}
      {deals !== null && shown.length === 0 && (
        <p className="px-4 py-6 text-[15px] leading-snug text-pwa-ink2">
          {filter === 'papier'
            ? 'Aucun trade papier clôturé : Billy en fait quand il est en observation.'
            : 'Aucun trade clôturé sur ce compte pour l’instant.'}
        </p>
      )}
      {days.map(({ day, items }) => (
        <section key={day} aria-label={day}>
          <h2 className="bg-pwa-bar px-4 py-1.5 text-[13px] font-medium text-pwa-ink2">{day}</h2>
          {items.map((d) => (
            <div key={`${d.paper ? 'p' : 'r'}${d.ticket}`} className="flex items-center gap-3 border-b border-pwa-line px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium">
                  <span className={d.type === 'BUY' ? 'text-pwa-up' : 'text-pwa-down'}>{SIDE[d.type]}</span>{' '}
                  {lots(d.volume)} <span className="font-normal text-pwa-ink2">· {d.sleeve}</span>
                </span>
                <span className="tabular mt-0.5 block truncate text-[13px] text-pwa-ink2">
                  {REASONS[d.reason] ?? d.reason} · {hhmm(d.entry_time)}–{hhmm(d.time)} · {num(d.entry_price)} → {num(d.price)}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className={cn('tabular block text-[15px] font-medium', tone(d.profit))}>{signedMoney(d.profit)}</span>
                <span className="tabular mt-0.5 block text-[13px] text-pwa-ink2">{signedNum(d.r)} R</span>
              </span>
            </div>
          ))}
        </section>
      ))}
    </>
  )
}
