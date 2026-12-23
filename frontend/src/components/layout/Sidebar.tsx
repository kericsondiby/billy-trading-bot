import { NavLink } from 'react-router-dom'
import { useAuth } from '@/hooks/auth-context'
import { useTheme } from '@/hooks/theme-context'
import { AccountSummary } from '@/components/layout/AccountSummary'
import { ConnectionState } from '@/components/layout/ConnectionState'
import { EngineSwitch } from '@/components/layout/EngineSwitch'
import { RiskControl } from '@/components/RiskControl'
import { ScalpControl } from '@/components/ScalpControl'
import { CloseAllButton } from '@/components/CloseAllButton'
import { useStatusStore } from '@/store/statusStore'
import {
  CollapseIcon,
  DocIcon,
  ExpandIcon,
  KeyIcon,
  LedgerIcon,
  MoonIcon,
  PhoneIcon,
  PulseIcon,
  SignOutIcon,
  SunIcon,
} from '@/components/ui/icons'
import { cn } from '@/lib/utils'

interface SidebarProps {
  /** Icon-rail mode. Never applied on narrow screens, where the rail is a drawer. */
  collapsed: boolean
  onToggleCollapsed: () => void
  /** Closes the mobile drawer after a navigation. */
  onNavigate: () => void
}

const NAV = [
  { to: '/', label: 'Console', Icon: PulseIcon, end: true },
  { to: '/history', label: 'Historique', Icon: LedgerIcon, end: false },
  { to: '/accounts', label: 'Comptes', Icon: KeyIcon, end: false },
]

/** The moon/track/sun switch from the reference's sidebar footer. */
function ThemeSwitch({ compact }: { compact: boolean }) {
  const { theme, toggleTheme } = useTheme()
  const isDark = theme === 'dark'

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? 'Passer au thème clair' : 'Passer au thème sombre'}
        className="icon-btn"
      >
        {isDark ? <SunIcon className="h-4 w-4" /> : <MoonIcon className="h-4 w-4" />}
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? 'Passer au thème clair' : 'Passer au thème sombre'}
      className="flex items-center gap-2 rounded-full px-1 py-1 text-ink-dim transition-colors hover:text-ink-muted"
    >
      <MoonIcon className="h-3.5 w-3.5" />
      <span
        className={cn(
          'relative h-5 w-9 rounded-full transition-colors',
          isDark ? 'bg-surface-raised' : 'bg-surface-sunk',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 h-4 w-4 rounded-full transition-transform duration-200',
            isDark ? 'left-0.5 translate-x-0' : 'left-0.5 translate-x-4',
          )}
          style={{
            background: 'linear-gradient(135deg, hsl(var(--chart-amber)), hsl(var(--chart-amber-2)))',
          }}
        />
      </span>
      <SunIcon className="h-3.5 w-3.5" />
    </button>
  )
}

export function Sidebar({ collapsed, onToggleCollapsed, onNavigate }: SidebarProps) {
  const { logout } = useAuth()
  const positionsCount = useStatusStore((s) => s.openPositions.length)
  const symbol = useStatusStore((s) => s.symbol)

  return (
    <div
      className="flex h-full flex-col overflow-hidden border-r border-line bg-sidebar"
      lang="fr"
    >
      {/* wordmark */}
      <div
        className={cn(
          'flex shrink-0 items-center gap-2.5 px-4 pb-4 pt-5',
          collapsed && 'justify-center px-0',
        )}
      >
        <span
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-sm font-extrabold text-white"
          style={{
            background: 'linear-gradient(135deg, hsl(var(--chart-amber)), hsl(var(--chart-amber-2)))',
          }}
          aria-hidden="true"
        >
          Bi
        </span>
        {!collapsed && (
          <span className="min-w-0">
            <span className="block whitespace-nowrap text-[17px] font-extrabold leading-none tracking-[-0.02em] text-ink">
              BILLY
            </span>
            <span className="mt-1 block whitespace-nowrap text-2xs font-semibold uppercase tracking-widest text-ink-dim">
              {symbol === 'XAUUSD' ? 'Or · XAUUSD' : symbol}
            </span>
          </span>
        )}
      </div>

      <nav className={cn('flex flex-col gap-1', collapsed ? 'px-2' : 'px-3')} aria-label="Sections">
        {NAV.map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onNavigate}
            title={collapsed ? label : undefined}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-md py-2.5 text-[13px] font-semibold transition-colors',
                collapsed ? 'justify-center px-0' : 'px-3',
                isActive
                  ? 'bg-accent text-accent-fg shadow-glow'
                  : 'text-ink-muted hover:bg-surface-raised hover:text-ink',
              )
            }
          >
            <Icon className="h-[18px] w-[18px] shrink-0" />
            {!collapsed && <span className="flex-1">{label}</span>}
            {!collapsed && to === '/' && positionsCount > 0 && (
              <span
                className="tabular grid h-5 min-w-[20px] place-items-center rounded-full px-1.5 text-[10px] font-bold text-white"
                style={{
                  background:
                    'linear-gradient(135deg, hsl(var(--chart-rose)), hsl(var(--chart-rose-2)))',
                }}
              >
                {positionsCount}
              </span>
            )}
          </NavLink>
        ))}
        {/* La version téléphone (PWA), installable depuis /app. */}
        <a
          href="/app"
          title={collapsed ? 'Version mobile' : undefined}
          className={cn(
            'flex items-center gap-3 rounded-md py-2.5 text-[13px] font-semibold text-ink-muted transition-colors hover:bg-surface-raised hover:text-ink',
            collapsed ? 'justify-center px-0' : 'px-3',
          )}
        >
          <PhoneIcon className="h-[18px] w-[18px] shrink-0" />
          {!collapsed && <span className="flex-1">Version mobile</span>}
        </a>
        {/* Le plan est une page servie par le moteur, hors de l'application. */}
        <a
          href="/plan"
          title={collapsed ? 'Plan de trading' : undefined}
          className={cn(
            'flex items-center gap-3 rounded-md py-2.5 text-[13px] font-semibold text-ink-muted transition-colors hover:bg-surface-raised hover:text-ink',
            collapsed ? 'justify-center px-0' : 'px-3',
          )}
        >
          <DocIcon className="h-[18px] w-[18px] shrink-0" />
          {!collapsed && <span className="flex-1">Plan de trading</span>}
        </a>
      </nav>

      <div className="mt-4 min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {collapsed ? (
          <div className="flex flex-col items-center gap-3 pb-4">
            <EngineSwitch compact />
          </div>
        ) : (
          <div className="flex flex-col gap-4 px-3 pb-4">
            <section className="rounded-lg border border-line bg-surface p-3">
              <span className="eyebrow mb-2 block">Moteur</span>
              <EngineSwitch />
              <ConnectionState />
            </section>

            <section className="rounded-lg border border-line bg-surface p-3">
              <span className="eyebrow mb-2 block">Compte MT5</span>
              <AccountSummary />
            </section>

            <section className="rounded-lg border border-line bg-surface p-3">
              <span className="eyebrow mb-2 block">Niveau de risque</span>
              <RiskControl />
            </section>

            <section className="rounded-lg border border-line bg-surface p-3">
              <span className="eyebrow mb-2 block">Scalping</span>
              <ScalpControl />
            </section>

            <section className="rounded-lg border border-line bg-surface p-3">
              <span className="eyebrow mb-2 block">Urgence</span>
              <CloseAllButton />
            </section>
          </div>
        )}
      </div>

      <div
        className={cn(
          'flex shrink-0 items-center gap-1.5 border-t border-line px-3 py-3',
          collapsed && 'flex-col px-2',
        )}
      >
        <ThemeSwitch compact={collapsed} />

        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label={collapsed ? 'Déplier le panneau latéral' : 'Replier le panneau latéral'}
          className="icon-btn hidden lg:grid"
        >
          {collapsed ? <ExpandIcon className="h-4 w-4" /> : <CollapseIcon className="h-4 w-4" />}
        </button>

        {!collapsed && <span className="flex-1" />}

        <button
          type="button"
          onClick={() => void logout()}
          aria-label="Se déconnecter"
          className="icon-btn"
        >
          <SignOutIcon className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
