import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline'
type Size = 'sm' | 'md' | 'block'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
}

const base =
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-bold transition-colors disabled:pointer-events-none disabled:opacity-40'

const variants: Record<Variant, string> = {
  primary: 'bg-accent text-accent-fg shadow-glow hover:bg-accent/90',
  secondary: 'border border-line bg-surface-raised text-ink hover:border-line-strong',
  outline: 'border border-line text-ink-muted hover:border-line-strong hover:text-ink',
  ghost: 'text-ink-muted hover:bg-surface-raised hover:text-ink',
  // Outlined rather than filled: a destructive control shouldn't out-shout
  // everything around it until you're actually pointing at it.
  danger: 'border border-bear/50 text-bear hover:bg-bear hover:text-white',
}

const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-2xs',
  md: 'h-9 px-4 text-xs',
  block: 'h-9 w-full px-4 text-xs',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'secondary', size = 'md', ...props },
  ref,
) {
  return (
    <button ref={ref} className={cn(base, variants[variant], sizes[size], className)} {...props} />
  )
})
