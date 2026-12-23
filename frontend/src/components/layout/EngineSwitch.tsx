import { useCallback, useState } from 'react'
import { api, ApiError } from '@/api/client'
import { useStatusStore } from '@/store/statusStore'
import { cn } from '@/lib/utils'

const ARMED_GRADIENT =
  'linear-gradient(135deg, hsl(var(--chart-amber)), hsl(var(--chart-amber-2)))'

/**
 * Arms or disarms the engine.
 *
 * This is the one control in the console that decides whether real orders are
 * sent, so it gets the only warm gradient in the rail — everything else there
 * is violet or neutral, and the amber appears exactly when money is at stake.
 * The state is optimistic and rolls back if the server disagrees.
 */
export function EngineSwitch({ compact = false }: { compact?: boolean }) {
  const active = useStatusStore((s) => s.active)
  const setActive = useStatusStore((s) => s.setActive)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleToggle = useCallback(async () => {
    if (pending) return
    setPending(true)
    setError(null)
    const previous = active
    setActive(!previous)
    try {
      const res = await api.bot.toggle()
      setActive(res.active)
    } catch (err) {
      setActive(previous)
      // L'armement peut être refusé (compte réel, trading algorithmique coupé) : on dit pourquoi.
      setError(err instanceof ApiError ? err.message : 'Le moteur ne répond pas.')
    } finally {
      setPending(false)
    }
  }, [active, pending, setActive])

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => void handleToggle()}
        disabled={pending}
        aria-pressed={active}
        title={active ? 'Armé — passe des ordres réels' : 'Observation — aucun ordre'}
        className={cn(
          'grid h-9 w-9 place-items-center rounded-md border transition-colors disabled:opacity-50',
          active ? 'border-transparent' : 'border-line text-ink-muted hover:text-ink',
        )}
        style={active ? { background: ARMED_GRADIENT } : undefined}
      >
        <span
          className={cn('h-2 w-2 rounded-full', active ? 'bg-white' : 'bg-ink-dim')}
          aria-hidden="true"
        />
        <span className="sr-only">{active ? 'Armé' : 'Observation'}</span>
      </button>
    )
  }

  return (
    <>
    <button
      type="button"
      onClick={() => void handleToggle()}
      disabled={pending}
      aria-pressed={active}
      className={cn(
        'flex w-full items-center gap-3 rounded-md border px-3 py-2.5 text-left transition-colors disabled:opacity-60',
        active ? 'border-transparent' : 'border-line bg-surface-raised hover:border-line-strong',
      )}
      style={active ? { background: ARMED_GRADIENT } : undefined}
    >
      <span
        className={cn(
          'relative h-5 w-9 shrink-0 rounded-full transition-colors',
          active ? 'bg-white/35' : 'bg-line-strong',
        )}
        aria-hidden="true"
      >
        <span
          className={cn(
            'absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition-transform duration-200',
            active && 'translate-x-4',
          )}
        />
      </span>
      <span className="min-w-0">
        <span className={cn('block text-[13px] font-bold', active ? 'text-white' : 'text-ink')}>
          {active ? 'Armé' : 'Observation'}
        </span>
        <span className={cn('block text-2xs', active ? 'text-white/80' : 'text-ink-muted')}>
          {active ? 'Ordres réels sur le compte MT5' : 'Trades papier, aucun ordre'}
        </span>
      </span>
    </button>
    {error && (
      <p className="mt-2 text-2xs leading-snug text-bear" role="alert">
        {error}
      </p>
    )}
    </>
  )
}
