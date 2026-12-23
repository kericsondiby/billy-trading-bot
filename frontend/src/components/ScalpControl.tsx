import { useCallback, useState } from 'react'
import { useStatusStore } from '@/store/statusStore'
import { api } from '@/api/client'
import type { ScalpMode } from '@/api/types'
import { cn } from '@/lib/utils'

const fr = (x: number, d = 2) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d })
const signed = (x: number, d = 2) => `${x >= 0 ? '+' : '−'}${fr(Math.abs(x), d)}`

const BACKTEST = 'Le backtest 2015-2026 de cette règle est perdant (−0,13 à −0,17 R par trade après coûts).'

const MODES: { value: ScalpMode; label: string; hint: string; confirm?: string }[] = [
  { value: 'off', label: 'Éteint', hint: 'Billy classique : Asie, Londres et New York, sans scalping.' },
  {
    value: 'combine',
    label: 'Combiné',
    hint: 'Asie, Londres et New York, plus le scalping.',
    confirm: `Activer le scalping combiné ? Billy garde ses trois poches et ajoute jusqu’à 20 trades par jour, 0,01 lot par niveau de risque. ${BACKTEST}`,
  },
  {
    value: 'pure',
    label: 'Pur',
    hint: 'Uniquement le scalping : plus d’entrée sur Asie, Londres et New York, leurs positions ouvertes vont à leur terme.',
    confirm: `Activer le scalping pur ? Billy ne prend plus d’entrée sur Asie, Londres et New York : uniquement le scalping, jusqu’à 20 trades par jour, 0,01 lot par niveau de risque. ${BACKTEST}`,
  },
  {
    value: 'agressif',
    label: 'Agressif',
    hint: 'Billy prend le sens inverse de la bougie de 1 minute précédente, la dernière terminée (contre-pied) et ouvre les positions les unes à la suite des autres, achats et ventes en même temps possibles (5 au plus). Dès que le gain atteint 5 pips, Billy ferme la position ; pas de limite de durée ; stop à 20 pips sur l’or, 100 pips sur le BTC (chez le broker). Lot : 0,01 par tranche de 10 $ de capital, 0,08 au plus, quel que soit le niveau de risque. Plus d’entrée sur les trois poches.',
    confirm:
      'Activer le scalping agressif ? Billy prend le sens inverse de la bougie de 1 minute précédente, la dernière terminée (contre-pied) et ouvre les positions les unes à la suite des autres, achats et ventes en même temps possibles, 5 au plus. Dès que le gain atteint 5 pips, Billy ferme la position ; pas de limite de durée ; stop à 20 pips sur l’or, 100 pips sur le BTC (chez le broker). Lot : 0,01 par tranche de 10 $ de capital, 0,08 au plus, quel que soit le niveau de risque. Plus d’entrée sur Asie, Londres et New York. Le backtest 2025-2026 sur l’or est perdant : environ −0,25 $ par trade à 0,01 lot.',
  },
]

/**
 * Option scalping (demandes de l'utilisateur, 28/10 et 31/10) : éteinte par défaut, combinée aux trois poches
 * ou seule (pure), avec les mêmes armement et compte que le reste.
 */
export function ScalpControl() {
  const scalp = useStatusStore((s) => s.scalp)
  const setScalp = useStatusStore((s) => s.setScalp)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const mode = scalp?.mode ?? 'off'

  const choose = useCallback(
    async (next: ScalpMode) => {
      if (saving || !scalp || next === mode) return
      const confirm = MODES.find((m) => m.value === next)?.confirm
      if (confirm && !window.confirm(confirm)) return
      setSaving(true)
      setError(null)
      setScalp(next)
      try {
        const res = await api.scalp.set(next)
        setScalp(res.mode)
      } catch {
        setScalp(mode)
        setError('Impossible de changer le scalping. Réessayez.')
      } finally {
        setSaving(false)
      }
    },
    [mode, saving, scalp, setScalp],
  )

  if (!scalp) return <p className="text-2xs text-ink-dim">Indisponible sur cette version du moteur.</p>

  const { today } = scalp
  return (
    <div>
      <div role="radiogroup" aria-label="Mode de scalping" className="grid grid-cols-4 gap-1 rounded-md bg-surface-sunk p-1">
        {MODES.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={mode === value}
            disabled={saving}
            onClick={() => void choose(value)}
            className={cn(
              'rounded py-1.5 text-[13px] font-bold transition-colors disabled:opacity-60',
              mode === value
                ? 'bg-accent text-accent-fg shadow-glow'
                : 'text-ink-muted hover:bg-surface-raised hover:text-ink',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <p className="mt-2 text-2xs font-semibold leading-snug text-ink-muted">
        {MODES.find((m) => m.value === mode)?.hint}
      </p>
      <p className="tabular mt-1.5 text-2xs text-ink-muted">
        Aujourd’hui : {today.trades}{mode === 'agressif' ? '' : `/${scalp.max_day}`} trades, {signed(today.r)} R ({signed(today.pnl)} $)
        {today.open > 0 && ' · position ouverte'}
      </p>
      <p className="mt-1.5 text-2xs leading-snug text-ink-dim">{scalp.rule}</p>
      {error && (
        <p className="mt-1.5 text-2xs text-bear" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
