import { createContext, useContext } from 'react'

export type Theme = 'light' | 'dark'

export interface ThemeContextValue {
  theme: Theme
  setTheme: (theme: Theme) => void
  toggleTheme: () => void
}

// Split from useTheme.tsx for the same reason as auth-context.ts: a module
// that exports a component must export only components
// (react-refresh/only-export-components), so the hook and context live here.
export const ThemeContext = createContext<ThemeContextValue | undefined>(undefined)

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider')
  return ctx
}

export const THEME_STORAGE_KEY = 'billy-theme'
