import { useState } from 'react'
import { api, ApiError } from '@/api/client'
import { useStatusStore } from '@/store/statusStore'
import { num } from './format'
import { Action, Sheet } from './ui'

/**
 * Armer ou passer en observation. Armer engage de l'argent : la feuille dit sur quel compte et
 * avec quel gain visé, et le geste se confirme d'un second appui. Le moteur peut refuser (compte
 * réel non autorisé, trading algorithmique coupé, terminal hors du compte actif) : il dit pourquoi.
 */
export function ModeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const active = useStatusStore((s) => s.active)
  const setActive = useStatusStore((s) => s.setActive)
  const account = useStatusStore((s) => s.account)
  const gain = useStatusStore((s) => s.sleeves[0]?.gain_pct)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const close = () => {
    setError(null)
    onClose()
  }

  const toggle = async () => {
    setPending(true)
    setError(null)
    try {
      const res = await api.bot.toggle()
      setActive(res.active)
      onClose()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Le moteur ne répond pas. Réessaie dans un instant.')
    } finally {
      setPending(false)
    }
  }

  const where = account
    ? `le compte ${account.demo ? 'démo' : 'RÉEL'} n° ${account.login} (${account.server})`
    : 'le compte du terminal MT5'

  return (
    <Sheet open={open} onClose={close} title={active ? 'Passer en observation ?' : 'Armer Billy ?'}>
      <p className="mt-2 text-[15px] leading-relaxed text-pwa-ink2">
        {active
          ? 'Billy n’ouvrira plus de position réelle et tradera sur son capital papier. Les positions déjà ouvertes restent gérées jusqu’à leur sortie.'
          : `Billy passera de vrais ordres sur ${where}${
              gain !== undefined ? `, avec un gain visé de ${num(gain)} % du solde par objectif` : ''
            }. Tu pourras repasser en observation à tout moment.`}
      </p>
      {error && (
        <p className="mt-3 text-[14px] leading-snug text-pwa-down" role="alert">
          {error}
        </p>
      )}
      <div className="mt-5 grid gap-2">
        <Action tone={active ? 'accent' : 'armed'} onClick={() => void toggle()} disabled={pending}>
          {pending ? 'Un instant…' : active ? 'Passer en observation' : 'Armer'}
        </Action>
        <Action tone="quiet" onClick={close} disabled={pending}>
          Annuler
        </Action>
      </div>
    </Sheet>
  )
}
