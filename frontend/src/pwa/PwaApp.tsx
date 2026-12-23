import { useEffect, useMemo, useState, type ComponentType, type SVGProps } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/hooks/auth-context'
import { useTheme } from '@/hooks/theme-context'
import { useStatusStore } from '@/store/statusStore'
import { CandlesIcon, ChevronLeftIcon, DocIcon, LedgerIcon, MenuIcon, PulseIcon } from '@/components/ui/icons'
import { cn } from '@/lib/utils'
import { AccountsScreen } from './AccountsScreen'
import { ChartScreen } from './ChartScreen'
import { tokenColor } from './format'
import { HistoryScreen } from './HistoryScreen'
import { HomeScreen } from './HomeScreen'
import { JournalScreen } from './JournalScreen'
import { LoginScreen } from './LoginScreen'
import { MenuScreen } from './MenuScreen'
import { ModeSheet } from './ModeSheet'
import { PwaContext, usePwaStatus } from './usePwaStatus'
import './pwa.css'

const TABS: { to: string; label: string; Icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { to: '/app', label: 'Billy', Icon: PulseIcon },
  { to: '/app/graphique', label: 'Graphique', Icon: CandlesIcon },
  { to: '/app/historique', label: 'Historique', Icon: LedgerIcon },
  { to: '/app/journal', label: 'Journal', Icon: DocIcon },
  { to: '/app/menu', label: 'Menu', Icon: MenuIcon },
]

const TITLES: Record<string, string> = {
  '/app': 'Billy',
  '/app/graphique': 'XAUUSD',
  '/app/historique': 'Historique',
  '/app/journal': 'Journal',
  '/app/menu': 'Menu',
  '/app/comptes': 'Comptes MT5',
}

/** Pastille d'état, présente sur tous les écrans : armé (ambre) ou observation. Ouvre la feuille de mode. */
function StatusPill({ onClick, fresh }: { onClick: () => void; fresh: boolean }) {
  const active = useStatusStore((s) => s.active)
  const loaded = useStatusStore((s) => s.hasLoaded)
  if (!loaded) return null
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${active ? 'Armé : ordres réels' : 'Observation : trades papier'}${fresh ? '' : ', données anciennes'}. Changer de mode`}
      className={cn(
        'flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold',
        active ? 'bg-pwa-armed text-pwa-onarmed' : 'border border-pwa-line text-pwa-ink2',
      )}
    >
      <span
        className={cn('h-1.5 w-1.5 rounded-full', fresh ? (active ? 'bg-pwa-onarmed' : 'bg-pwa-up') : 'bg-pwa-ink3')}
        aria-hidden="true"
      />
      {active ? 'Armé' : 'Observation'}
    </button>
  )
}

function Shell() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { at, failing } = usePwaStatus()
  const [modeOpen, setModeOpen] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5_000)
    return () => clearInterval(id)
  }, [])
  const fresh = at !== null && now - at < 12_000
  const shell = useMemo(
    () => ({ openMode: () => setModeOpen(true), updatedAt: at, failing }),
    [at, failing],
  )
  const path = pathname.replace(/\/$/, '') || '/app'
  const sub = path === '/app/comptes'

  return (
    <PwaContext.Provider value={shell}>
      <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col border-pwa-line min-[561px]:border-x">
        <header className="sticky top-0 z-30 border-b border-pwa-line bg-pwa-bg pt-[env(safe-area-inset-top)]">
          <div className="flex h-[52px] items-center gap-2 px-4">
            {sub && (
              <button
                type="button"
                onClick={() => navigate('/app/menu')}
                aria-label="Retour au menu"
                className="-ml-2 grid h-10 w-10 place-items-center rounded-full text-pwa-link active:bg-pwa-bar"
              >
                <ChevronLeftIcon className="h-5 w-5" />
              </button>
            )}
            <h1 className="flex-1 truncate text-[20px] font-semibold tracking-[-0.015em]">{TITLES[path] ?? 'Billy'}</h1>
            <StatusPill onClick={() => setModeOpen(true)} fresh={fresh} />
          </div>
        </header>

        <main className="flex-1 pb-[calc(60px+env(safe-area-inset-bottom))]">
          <Routes>
            <Route index element={<HomeScreen />} />
            <Route path="graphique" element={<ChartScreen />} />
            <Route path="historique" element={<HistoryScreen />} />
            <Route path="journal" element={<JournalScreen />} />
            <Route path="menu" element={<MenuScreen />} />
            <Route path="comptes" element={<AccountsScreen />} />
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Routes>
        </main>

        <nav
          aria-label="Sections"
          className="fixed bottom-0 left-1/2 z-30 w-full max-w-[560px] -translate-x-1/2 border-t border-pwa-line bg-pwa-bg pb-[env(safe-area-inset-bottom)] min-[561px]:border-x"
        >
          <div className="grid h-[56px] grid-cols-5">
            {TABS.map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/app'}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium',
                    isActive || (to === '/app/menu' && sub) ? 'text-pwa-link' : 'text-pwa-ink2',
                  )
                }
              >
                <Icon className="h-[22px] w-[22px]" />
                {label}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
      <ModeSheet open={modeOpen} onClose={() => setModeOpen(false)} />
    </PwaContext.Provider>
  )
}

/**
 * Billy en PWA (routes /app) : l'appli de trading du téléphone, à côté de la console. Même API, même
 * session ; l'identité visuelle lui est propre (classe « pwa » sur <html>, jetons de src/pwa/pwa.css).
 */
export default function PwaApp() {
  const { status } = useAuth()
  const { theme } = useTheme()

  useEffect(() => {
    document.documentElement.classList.add('pwa')
    return () => document.documentElement.classList.remove('pwa')
  }, [])

  // Barre d'état du téléphone (appli installée) à la couleur du fond, dans les deux thèmes.
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tokenColor('--p-bg'))
  }, [theme])

  if (status === 'checking') {
    return <div className="min-h-dvh" aria-busy="true" />
  }

  return (
    <Routes>
      <Route path="login" element={status === 'authenticated' ? <Navigate to="/app" replace /> : <LoginScreen />} />
      <Route path="*" element={status === 'authenticated' ? <Shell /> : <Navigate to="/app/login" replace />} />
    </Routes>
  )
}
