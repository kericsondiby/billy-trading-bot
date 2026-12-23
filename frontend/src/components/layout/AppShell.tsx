import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { Sidebar } from '@/components/layout/Sidebar'
import { Topbar } from '@/components/layout/Topbar'
import { cn } from '@/lib/utils'

const COLLAPSED_KEY = 'billy-rail-collapsed'

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Two-column shell: a rail that collapses to an icon strip from `lg` up, and
 * becomes an overlay drawer below it. The rail width is a CSS variable so the
 * grid can animate between the two desktop widths without a layout jump.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const location = useLocation()

  const toggleCollapsed = useCallback(() => {
    setCollapsed((current) => {
      const next = !current
      try {
        localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0')
      } catch {
        // Preference just won't survive the reload.
      }
      return next
    })
  }, [])

  // Close the drawer on route change and on Escape — a drawer left open over
  // a page the user already navigated away from is a trap.
  useEffect(() => {
    setDrawerOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!drawerOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [drawerOpen])

  return (
    // `100svh` rather than `100vh`: on mobile browsers the vh unit includes the
    // collapsible address bar, so a 100vh shell is taller than what you can
    // actually see and the page starts life scrolled short of its own footer.
    <div
      className="min-h-[100svh] bg-canvas lg:grid lg:grid-cols-shell"
      style={{ '--rail-w': collapsed ? '68px' : '268px' } as React.CSSProperties}
    >
      {/* rail: in-flow column from lg up, fixed overlay below it */}
      <aside
        aria-label="Contrôles de la console"
        className={cn(
          // Capped at 85vw so the drawer never covers the whole screen on a
          // narrow phone — the scrim behind it has to stay tappable.
          'fixed inset-y-0 left-0 z-50 w-[min(268px,85vw)] transition-transform duration-200 ease-out lg:sticky lg:top-0 lg:z-auto lg:h-[100svh] lg:w-auto lg:translate-x-0 lg:shadow-none',
          drawerOpen ? 'translate-x-0 shadow-drawer' : '-translate-x-full',
        )}
      >
        <Sidebar
          // The icon rail is a desktop affordance; the drawer always shows the
          // full sidebar, otherwise the controls would be unreachable on a phone.
          collapsed={collapsed && !drawerOpen}
          onToggleCollapsed={toggleCollapsed}
          onNavigate={() => setDrawerOpen(false)}
        />
      </aside>

      {drawerOpen && (
        <button
          type="button"
          aria-label="Fermer le panneau latéral"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 z-40 bg-ink/45 lg:hidden"
        />
      )}

      <div className="flex min-w-0 flex-col">
        <Topbar onOpenDrawer={() => setDrawerOpen(true)} />
        {children}
      </div>
    </div>
  )
}
