import { useCallback, useState } from 'react'
import { useStatusStore } from '@/store/statusStore'
import { api } from '@/api/client'
import { cn } from '@/lib/utils'

// Plan §7 : une fraction du gain visé pendant une phase de prudence, puis la totalité ; au-delà, jusqu'à 10×
// (choix de l'utilisateur, 15/10) : les lots grossissent d'autant.
const LEVELS = [
  { value: 0.25, label: '¼' },
  { value: 0.5, label: '½' },
  ...Array.from({ length: 10 }, (_, i) => ({ value: i + 1, label: `${i + 1}×` })),
]

/**
 * Le gain visé par trade est fixé par le plan (BILLY_GAIN, 1 % du solde en phase 1) : on ne règle
 * ici qu'un multiplicateur commun, borné par le serveur.
 */
export function RiskControl() {
  const riskLevel = useStatusStore((s) => s.riskLevel)
  const setRiskLevel = useStatusStore((s) => s.setRiskLevel)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const commit = useCallback(
    async (value: number) => {
      if (saving || value === riskLevel) return
      setSaving(true)
      setError(null)
      const previous = riskLevel
      setRiskLevel(value)
      try {
        const res = await api.risk.set(value)
        setRiskLevel(typeof res.risk === 'number' ? res.risk : value)
      } catch {
        setRiskLevel(previous)
        setError('Impossible de changer le niveau de risque. Réessayez.')
      } finally {
        setSaving(false)
      }
    },
    [riskLevel, saving, setRiskLevel],
  )

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span id="risk-level-label" className="text-xs text-ink-muted">
          Multiplicateur du plan
        </span>
        <span className="tabular text-[13px] font-bold text-accent">
          {String(riskLevel).replace('.', ',')}×
        </span>
      </div>

      <div
        role="radiogroup"
        aria-labelledby="risk-level-label"
        className="mt-2 grid grid-cols-6 gap-1 rounded-md bg-surface-sunk p-1"
      >
        {LEVELS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={riskLevel === value}
            disabled={saving}
            onClick={() => void commit(value)}
            className={cn(
              'rounded py-1.5 text-[13px] font-bold transition-colors disabled:opacity-60',
              riskLevel === value
                ? 'bg-accent text-accent-fg shadow-glow'
                : 'text-ink-muted hover:bg-surface-raised hover:text-ink',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <p className="mt-1.5 text-2xs leading-snug text-ink-dim">
        Multiplie le gain visé par trade (1 % du solde à 1×, 10 % à 10×) : le lot est calculé pour
        que l’objectif rapporte cette part du solde, et la perte au stop grossit d’autant. Petit compte : au
        moins 0,01 lot par niveau (0,03 lot à 3×), quel que soit le solde.
      </p>
      {error && (
        <p className="mt-1.5 text-2xs text-bear" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
