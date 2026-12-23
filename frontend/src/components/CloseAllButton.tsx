import { useCallback, useState } from 'react'
import { api } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { useStatusStore } from '@/store/statusStore'

export function CloseAllButton() {
  const positionsCount = useStatusStore((s) => s.openPositions.length)
  const appendLog = useStatusStore((s) => s.appendLog)
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleClose = useCallback(async () => {
    setPending(true)
    setError(null)
    try {
      const res = await api.positions.closeAll()
      if (res.status === 'success') {
        appendLog(
          `[SYSTÈME] ${res.closed ?? ''} position(s) clôturée(s) à la demande.`.replace('  ', ' '),
        )
        setConfirming(false)
      } else {
        // The backend now reports *why* instead of returning an opaque 500,
        // so show it rather than silently doing nothing.
        setError(res.message ?? 'Le broker a refusé la clôture.')
      }
    } catch {
      setError('La demande n’a pas atteint le serveur.')
    } finally {
      setPending(false)
    }
  }, [appendLog])

  if (confirming) {
    return (
      <div role="alertdialog" aria-label="Confirmer la clôture de toutes les positions">
        <p className="text-2xs text-ink-muted">
          Clôturer {positionsCount} position{positionsCount === 1 ? '' : 's'} au marché ?
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button variant="danger" size="md" onClick={() => void handleClose()} disabled={pending}>
            {pending ? 'Clôture…' : 'Clôturer'}
          </Button>
          <Button
            variant="outline"
            size="md"
            onClick={() => {
              setConfirming(false)
              setError(null)
            }}
            disabled={pending}
          >
            Annuler
          </Button>
        </div>
        {error && (
          <p className="mt-2 text-2xs leading-snug text-bear" role="alert">
            {error}
          </p>
        )}
      </div>
    )
  }

  return (
    <>
      <Button
        variant="danger"
        size="block"
        onClick={() => setConfirming(true)}
        disabled={positionsCount === 0}
        // Without this, a permanently greyed-out button reads as broken rather
        // than as "there is nothing to close".
        title={
          positionsCount === 0
            ? 'Aucune position ouverte à clôturer'
            : `Clôturer ${positionsCount} position(s)`
        }
      >
        Tout clôturer
      </Button>
      {error && (
        <p className="mt-2 text-2xs leading-snug text-bear" role="alert">
          {error}
        </p>
      )}
    </>
  )
}
