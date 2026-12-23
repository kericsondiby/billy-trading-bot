import { cn } from '@/lib/utils'

/**
 * The "Real-time Data" row from the reference: a label on the left, a bold
 * value, a faint maximum on the right, and a thin gradient bar underneath
 * showing the value's share of that maximum.
 */
interface MeterRowProps {
  label: string
  value: string
  max?: string
  /** 0–1. Values outside are clamped rather than overflowing the track. */
  fraction: number
  from: string
  to: string
  /** Rendered instead of the max when a gate is holding, in the warn colour. */
  note?: string
  tone?: 'default' | 'warn'
}

export function MeterRow({
  label,
  value,
  max,
  fraction,
  from,
  to,
  note,
  tone = 'default',
}: MeterRowProps) {
  const pct = Math.max(0, Math.min(1, Number.isFinite(fraction) ? fraction : 0)) * 100

  return (
    <li className="py-2">
      <div className="flex items-baseline gap-2">
        <span className="min-w-0 flex-1 truncate text-2xs text-ink-muted">{label}</span>
        <span className="tabular text-sm font-bold text-ink">{value}</span>
        {(note ?? max) && (
          <span
            className={cn(
              'tabular shrink-0 text-2xs',
              tone === 'warn' ? 'font-semibold text-warn' : 'text-ink-dim',
            )}
          >
            {note ?? max}
          </span>
        )}
      </div>
      <div
        className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-surface-sunk"
        role="meter"
        aria-label={label}
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{
            width: `${pct}%`,
            background: `linear-gradient(to right, hsl(${from}), hsl(${to}))`,
          }}
        />
      </div>
    </li>
  )
}
