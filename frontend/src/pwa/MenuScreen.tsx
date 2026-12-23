import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '@/api/client'
import { useAuth } from '@/hooks/auth-context'
import { useTheme, type Theme } from '@/hooks/theme-context'
import { useStatusStore } from '@/store/statusStore'
import { cn } from '@/lib/utils'
import { signedMoney, tone } from './format'
import { usePwaShell } from './usePwaStatus'
import { Action, Row, Segmented, Sheet } from './ui'

const RISKS: readonly { value: number; label: string }[] = [
  { value: 0.25, label: '¼' },
  { value: 0.5, label: '½' },
  { value: 1, label: '1×' },
]

const THEMES = [
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
] as const satisfies readonly { value: Theme; label: string }[]

interface InstallEvent extends Event {
  prompt: () => Promise<void>
}

/** Installation : invite native d'Android et de Chrome, explication pour l'iPhone, rien une fois installée. */
function useInstall() {
  const [event, setEvent] = useState<InstallEvent | null>(null)
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setEvent(e as InstallEvent)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
  return { event, clear: () => setEvent(null), standalone, ios }
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="mt-6">
      <h2 className="px-4 pb-1.5 text-[13px] font-medium text-pwa-ink2">{title}</h2>
      <div className="border-y border-pwa-line">{children}</div>
    </section>
  )
}

function CloseAllSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const positions = useStatusStore((s) => s.openPositions)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const total = positions.reduce((s, p) => s + p.profit, 0)
  const n = positions.length

  const close = () => {
    setError(null)
    onClose()
  }
  const run = async () => {
    setPending(true)
    setError(null)
    try {
      const res = await api.positions.closeAll()
      if (res.status === 'success') onClose()
      else setError(res.message ?? 'Le courtier a refusé la clôture.')
    } catch {
      setError('La demande n’a pas atteint Billy. Réessaie.')
    } finally {
      setPending(false)
    }
  }
  return (
    <Sheet open={open} onClose={close} title="Tout clôturer ?">
      <p className="mt-2 text-[15px] leading-relaxed text-pwa-ink2">
        {n} position{n > 1 ? 's' : ''} fermée{n > 1 ? 's' : ''} au prix du marché, résultat latent{' '}
        <span className={cn('tabular font-medium', tone(total))}>{signedMoney(total)}</span>. Billy reste dans son mode
        actuel.
      </p>
      {error && (
        <p className="mt-3 text-[14px] leading-snug text-pwa-down" role="alert">
          {error}
        </p>
      )}
      <div className="mt-5 grid gap-2">
        <Action tone="danger" onClick={() => void run()} disabled={pending || n === 0}>
          {pending ? 'Clôture…' : `Clôturer ${n} position${n > 1 ? 's' : ''}`}
        </Action>
        <Action tone="quiet" onClick={close} disabled={pending}>
          Annuler
        </Action>
      </div>
    </Sheet>
  )
}

export function MenuScreen() {
  const navigate = useNavigate()
  const { openMode } = usePwaShell()
  const { logout } = useAuth()
  const { theme, setTheme } = useTheme()
  const active = useStatusStore((s) => s.active)
  const risk = useStatusStore((s) => s.riskLevel)
  const setRiskLevel = useStatusStore((s) => s.setRiskLevel)
  const positions = useStatusStore((s) => s.openPositions)
  const account = useStatusStore((s) => s.account)
  const [closing, setClosing] = useState(false)
  const [riskError, setRiskError] = useState<string | null>(null)
  const install = useInstall()

  const changeRisk = async (level: number) => {
    const previous = risk
    setRiskLevel(level)
    setRiskError(null)
    try {
      const res = await api.risk.set(level)
      if (typeof res.risk === 'number') setRiskLevel(res.risk)
    } catch {
      setRiskLevel(previous)
      setRiskError('Le niveau n’a pas été changé : Billy ne répond pas.')
    }
  }

  return (
    <div className="pb-8">
      <Group title="Pilotage">
        <Row
          title="Mode"
          detail={active ? 'Ordres réels sur le compte MT5' : 'Trades papier, aucun ordre'}
          value={<span className={active ? 'font-semibold' : 'text-pwa-ink2'}>{active ? 'Armé' : 'Observation'}</span>}
          onClick={openMode}
          chevron
        />
        <div className="border-b border-pwa-line px-4 py-3">
          <div className="flex items-center justify-between gap-4">
            <span>
              <span className="block text-[15px] font-medium">Niveau de risque</span>
              <span className="mt-0.5 block text-[13px] text-pwa-ink2">Part du gain visé par le plan</span>
            </span>
            <Segmented label="Niveau de risque" options={RISKS} value={risk} onChange={(v) => void changeRisk(v)} className="w-36" />
          </div>
          {riskError && (
            <p className="mt-2 text-[13px] text-pwa-down" role="alert">
              {riskError}
            </p>
          )}
        </div>
        <Row
          title={<span className={positions.length ? 'text-pwa-down' : 'text-pwa-ink3'}>Tout clôturer</span>}
          detail={positions.length ? 'Ferme toutes les positions au marché' : 'Aucune position ouverte'}
          value={positions.length ? `${positions.length}` : undefined}
          onClick={positions.length ? () => setClosing(true) : undefined}
        />
      </Group>

      <Group title="Compte MT5">
        <Row
          title={account ? `${account.demo ? 'Démo' : 'Réel'} n° ${account.login}` : 'Compte du terminal'}
          detail={account ? `${account.server} · levier 1:${account.leverage}` : 'En attente du terminal MT5'}
          value={<span className="font-normal text-pwa-ink2">Gérer</span>}
          onClick={() => navigate('/app/comptes')}
          chevron
        />
      </Group>

      <Group title="Application">
        {!install.standalone && (install.event || install.ios) && (
          <Row
            title="Installer Billy"
            detail={
              install.event
                ? 'Sur l’écran d’accueil, en plein écran'
                : 'Safari : Partager, puis « Sur l’écran d’accueil »'
            }
            onClick={
              install.event
                ? () => {
                    void install.event!.prompt().finally(install.clear)
                  }
                : undefined
            }
          />
        )}
        <div className="flex items-center justify-between gap-4 border-b border-pwa-line px-4 py-3">
          <span className="text-[15px] font-medium">Thème</span>
          <Segmented label="Thème" options={THEMES} value={theme} onChange={setTheme} className="w-40" />
        </div>
        <Row title="Plan de trading" detail="Les règles que Billy applique" onClick={() => window.location.assign('/plan')} chevron />
        <Row title="Console complète" detail="L’interface ordinateur" onClick={() => window.location.assign('/')} chevron />
        <Row title={<span className="text-pwa-link">Se déconnecter</span>} onClick={() => void logout()} />
      </Group>

      <p className="px-4 pt-5 text-[13px] leading-snug text-pwa-ink2">
        Données rafraîchies toutes les 3 s. Les notifications restent sur Telegram.
      </p>
      <CloseAllSheet open={closing} onClose={() => setClosing(false)} />
    </div>
  )
}
