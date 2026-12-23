import { memo, useMemo } from 'react'
import { useStatusStore } from '@/store/statusStore'
import type { Position } from '@/api/types'
import { PnlValue } from '@/components/ui/PnlValue'
import { formatPrice, formatVolume } from '@/lib/format'
import { cn } from '@/lib/utils'

interface RowProps {
  position: Position
}

function PositionRowImpl({ position }: RowProps) {
  const isBuy = position.type === 'BUY'
  return (
    <tr className="border-b border-line last:border-b-0">
      <td className="whitespace-nowrap px-4 py-2.5 font-data text-xs tabular-nums text-ink-muted">
        {position.ticket}
        {position.paper && (
          <span className="ml-2 rounded bg-surface-sunk px-1.5 py-px text-[10px] font-bold uppercase tracking-wider text-ink-dim">
            papier
          </span>
        )}
      </td>
      <td className="whitespace-nowrap px-4 py-2.5 text-xs font-semibold text-ink">{position.sleeve}</td>
      <td className="whitespace-nowrap px-4 py-2.5">
        <span
          className={cn(
            'font-data text-2xs font-medium tracking-wider',
            isBuy ? 'text-bull' : 'text-bear',
          )}
        >
          {isBuy ? '▲ ACHAT' : '▼ VENTE'}
        </span>
      </td>
      <td className="whitespace-nowrap px-4 py-2.5 text-right font-data text-xs tabular-nums text-ink">
        {formatVolume(position.volume)}
      </td>
      <td className="whitespace-nowrap px-4 py-2.5 text-right font-data text-xs tabular-nums text-ink">
        {formatPrice(position.open_price)}
      </td>
      <td className="whitespace-nowrap px-4 py-2.5 text-right font-data text-xs tabular-nums text-ink-muted">
        {position.sl != null ? formatPrice(position.sl) : 'aucun'}
      </td>
      <td className="whitespace-nowrap px-4 py-2.5 text-right font-data text-xs tabular-nums text-ink-muted">
        {position.tp ? formatPrice(position.tp) : '—'}
      </td>
      <td className="whitespace-nowrap px-4 py-2.5 text-right font-data text-xs tabular-nums text-ink-muted">
        {position.exit_at ? new Date(position.exit_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—'}
      </td>
      <td className="whitespace-nowrap px-4 py-2.5 text-right">
        <PnlValue value={position.profit} className="text-xs" />
      </td>
    </tr>
  )
}

function rowPropsEqual(prev: RowProps, next: RowProps): boolean {
  const a = prev.position
  const b = next.position
  return (
    a.ticket === b.ticket &&
    a.type === b.type &&
    a.volume === b.volume &&
    a.open_price === b.open_price &&
    a.sl === b.sl &&
    a.tp === b.tp &&
    a.profit === b.profit &&
    a.sleeve === b.sleeve &&
    a.paper === b.paper &&
    a.exit_at === b.exit_at
  )
}

const PositionRow = memo(PositionRowImpl, rowPropsEqual)

const HEADERS = [
  { label: 'Ticket', align: 'left' },
  { label: 'Poche', align: 'left' },
  { label: 'Sens', align: 'left' },
  { label: 'Lots', align: 'right' },
  { label: 'Entrée', align: 'right' },
  { label: 'Stop', align: 'right' },
  { label: 'Objectif', align: 'right' },
  { label: 'Sortie', align: 'right' },
  { label: 'P&L', align: 'right' },
] as const

export function PositionsTable() {
  const positions = useStatusStore((s) => s.openPositions)
  const maxPositions = useStatusStore((s) => s.riskState.max_positions)
  const totalPnl = useMemo(() => positions.reduce((sum, p) => sum + p.profit, 0), [positions])

  return (
    <section className="card card-fill" aria-label="Positions ouvertes">
      <div className="card-header">
        <h2 className="card-title">Positions ouvertes</h2>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <span className="tabular text-2xs text-ink-dim">
            Total <PnlValue value={totalPnl} className="ml-1 text-2xs" />
          </span>
          <span className="chip chip-hint">
            {maxPositions ? `${positions.length} sur ${maxPositions}` : `${positions.length}`}
          </span>
        </div>
      </div>

      {/* Its own scroll container, so the page body never scrolls sideways. */}
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse text-left">
          <thead className="sticky top-0 z-10 bg-surface">
            <tr>
              {HEADERS.map(({ label, align }) => (
                <th
                  key={label}
                  className={cn(
                    'whitespace-nowrap border-b border-line px-4 py-2.5 text-[10px] font-semibold uppercase tracking-widest text-ink-dim',
                    align === 'right' && 'text-right',
                  )}
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {positions.length === 0 ? (
              <tr>
                <td
                  colSpan={HEADERS.length}
                  className="px-4 py-8 text-center text-2xs text-ink-dim"
                >
                  Aucune position ouverte
                </td>
              </tr>
            ) : (
              positions.map((position) => <PositionRow key={position.ticket} position={position} />)
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}
