import { cn } from '@/lib/utils'
import { formatSignedCurrency } from '@/lib/format'

/** Profit/loss readout: colour-coded but always carrying an explicit sign too. */
export function PnlValue({ value, className }: { value: number; className?: string }) {
  const tone = value > 0 ? 'text-bull' : value < 0 ? 'text-bear' : 'text-ink-muted'
  return (
    <span className={cn('tabular font-semibold', tone, className)}>
      {formatSignedCurrency(value)}
    </span>
  )
}
