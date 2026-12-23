import { useLocation } from 'react-router-dom'
import { useStatusStore } from '@/store/statusStore'
import { useTheme } from '@/hooks/theme-context'
import { ConnectionState } from '@/components/layout/ConnectionState'
import { MenuIcon, MoonIcon, SunIcon } from '@/components/ui/icons'
import { formatPrice, formatSignedNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * Titre de page, cours en direct et état du moteur.
 *
 * La référence place ici un champ de recherche et un menu utilisateur. Ni l'un
 * ni l'autre n'ont été repris : l'application s'authentifie avec un mot de
 * passe unique et n'a aucune identité par utilisateur à afficher, et il n'y a
 * rien à rechercher — un champ qui ne cherche rien est pire qu'une ligne vide,
 * parce qu'il a l'air de fonctionner.
 *
 * Sur mobile la barre se dégarnit par ordre d'importance : le cours passe dans
 * le titre (il doit rester visible, mais pas dans son encadré), l'état de la
 * connexion se réduit à sa pastille, et l'état du moteur s'abrège. Le bouton
 * de thème reste : c'est une commande, pas un indicateur.
 */
export function Topbar({ onOpenDrawer }: { onOpenDrawer: () => void }) {
  const candle = useStatusStore((s) => s.latestCandle)
  const active = useStatusStore((s) => s.active)
  const symbol = useStatusStore((s) => s.symbol)
  const { theme, toggleTheme } = useTheme()
  const { pathname } = useLocation()

  const isDark = theme === 'dark'
  const isHistory = pathname.startsWith('/history')
  const isAccounts = pathname.startsWith('/accounts')
  const title = isHistory ? 'Historique des trades' : isAccounts ? 'Comptes MT5' : 'Tableau de bord'
  const change = candle ? candle.close - candle.open : 0
  const changePct = candle && candle.open ? (change / candle.open) * 100 : 0
  const tone = change > 0 ? 'text-bull' : change < 0 ? 'text-bear' : 'text-ink-muted'

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-2 bg-canvas/90 px-3 backdrop-blur sm:gap-3 sm:px-4 lg:h-[68px] lg:px-6">
      <button type="button" onClick={onOpenDrawer} aria-label="Ouvrir le panneau latéral" className="icon-btn lg:hidden">
        <MenuIcon className="h-[18px] w-[18px]" />
      </button>

      <div className="flex min-w-0 flex-col">
        <h1 className="truncate text-[17px] font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-[22px] lg:text-[26px]">
          {title}
        </h1>
        {/* Le cours, replié sous le titre tant que l'encadré ne tient pas. */}
        {candle && !isHistory && !isAccounts && (
          <span className="tabular truncate text-2xs font-semibold text-ink-muted md:hidden">
            {symbol} {formatPrice(candle.close)}{' '}
            <span className={tone}>{formatSignedNumber(changePct)} %</span>
          </span>
        )}
      </div>

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <div className="hidden min-w-0 items-baseline gap-2 rounded-md border border-line bg-surface px-3 py-1.5 shadow-card md:flex">
          <span className="shrink-0 text-2xs font-bold tracking-widest text-ink-dim">{symbol}</span>
          <span className="tabular text-base font-extrabold leading-none text-ink">
            {candle ? formatPrice(candle.close) : '—'}
          </span>
          {candle && (
            <span className={cn('tabular text-2xs font-bold', tone)}>
              {formatSignedNumber(changePct)} %
            </span>
          )}
        </div>

        <ConnectionState variant="pill" />

        <span
          className={cn(
            'shrink-0 rounded-md px-2 py-1.5 text-2xs font-bold sm:px-2.5',
            active ? 'text-white' : 'border border-line bg-surface text-ink-muted',
          )}
          style={
            active
              ? {
                  background:
                    'linear-gradient(135deg, hsl(var(--chart-amber)), hsl(var(--chart-amber-2)))',
                }
              : undefined
          }
        >
          {/* « Observation » ne tient pas à côté du reste sur un téléphone. */}
          <span className="sm:hidden">{active ? 'Armé' : 'Obs.'}</span>
          <span className="hidden sm:inline">{active ? 'Armé' : 'Observation'}</span>
        </span>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Passer au thème clair' : 'Passer au thème sombre'}
          title={isDark ? 'Thème clair' : 'Thème sombre'}
          className="icon-btn border border-line bg-surface shadow-card"
        >
          {isDark ? <SunIcon className="h-4 w-4" /> : <MoonIcon className="h-4 w-4" />}
        </button>
      </div>
    </header>
  )
}
