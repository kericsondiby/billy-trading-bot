import { useStatusStore } from '@/store/statusStore'
import type { ConnectionState as Connection } from '@/store/statusStore'
import { cn } from '@/lib/utils'

const COPY: Record<Connection, { label: string; note: string; tone: string }> = {
  open: { label: 'Direct', note: 'Flux temps réel', tone: 'bg-bull' },
  polling: { label: 'Sondage', note: 'Actualisation toutes les 3 s', tone: 'bg-warn' },
  connecting: { label: 'Connexion', note: 'Recherche du moteur', tone: 'bg-warn' },
  closed: { label: 'Hors ligne', note: 'Aucune connexion', tone: 'bg-bear' },
}

/** The live-feed indicator, in the sidebar (with a note) or the topbar (bare). */
export function ConnectionState({ variant = 'row' }: { variant?: 'row' | 'pill' }) {
  const connection = useStatusStore((s) => s.connection)
  const { label, note, tone } = COPY[connection]

  const dot = (
    <span
      className={cn('h-1.5 w-1.5 shrink-0 rounded-full', tone, connection === 'open' && 'animate-breathe')}
      aria-hidden="true"
    />
  )

  if (variant === 'pill') {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-2xs font-bold',
          connection === 'open'
            ? 'border-bull/25 bg-bull/10 text-bull'
            : connection === 'closed'
              ? 'border-bear/25 bg-bear/10 text-bear'
              : 'border-warn/25 bg-warn/10 text-warn',
        )}
      >
        {dot}
        <span className="hidden sm:inline">{label}</span>
      </span>
    )
  }

  return (
    <p className="mt-2.5 flex items-center gap-2 text-2xs text-ink-muted">
      {dot}
      <span>
        {label} &middot; {note}
      </span>
    </p>
  )
}
