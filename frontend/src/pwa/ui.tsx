import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { ChevronRightIcon } from '@/components/ui/icons'
import { cn } from '@/lib/utils'

/**
 * Feuille du bas, en <dialog> modal : focus gardé, Échap et toucher hors de la feuille la ferment.
 * Réservée aux gestes qui engagent de l'argent ou modifient le compte.
 */
export function Sheet({
  open,
  onClose,
  title,
  dismiss,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  /** Feuille d'information (sans bouton Annuler) : un « Fermer » dans l'en-tête. */
  dismiss?: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const drag = useRef<{ y: number; dy: number } | null>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      className="pwa-sheet"
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div className="px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-3">
        {/* Poignée : glisser vers le bas ferme la feuille (toucher hors de la feuille et Échap aussi). */}
        <div
          className="-mx-5 -mt-3 mb-2 flex h-7 cursor-grab touch-none items-center justify-center"
          aria-hidden="true"
          onPointerDown={(e) => {
            drag.current = { y: e.clientY, dy: 0 }
            e.currentTarget.setPointerCapture(e.pointerId)
            if (ref.current) ref.current.style.transition = 'none'
          }}
          onPointerMove={(e) => {
            if (!drag.current || !ref.current) return
            drag.current.dy = Math.max(0, e.clientY - drag.current.y)
            ref.current.style.transform = `translateY(${drag.current.dy}px)`
          }}
          onPointerUp={() => {
            const d = drag.current
            const dialog = ref.current
            drag.current = null
            if (!d || !dialog) return
            dialog.style.transition = 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)'
            dialog.style.transform = ''
            if (d.dy > 90) onClose()
          }}
          onPointerCancel={() => {
            drag.current = null
            if (ref.current) ref.current.style.transform = ''
          }}
        >
          <span className="h-1 w-9 rounded-full bg-pwa-line" />
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-[19px] font-semibold tracking-[-0.01em]">{title}</h2>
          {dismiss && (
            <button type="button" onClick={onClose} className="-mr-2 shrink-0 rounded-md px-2 py-1 text-[15px] font-medium text-pwa-link">
              Fermer
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  )
}

type Tone = 'accent' | 'armed' | 'danger' | 'quiet'

const tones: Record<Tone, string> = {
  accent: 'bg-pwa-accent text-white active:bg-pwa-accent/85',
  armed: 'bg-pwa-armed text-pwa-onarmed active:bg-pwa-armed/85',
  danger: 'bg-pwa-down text-white active:bg-pwa-down/85',
  quiet: 'bg-pwa-bar text-pwa-ink active:bg-pwa-line',
}

export function Action({ tone = 'accent', className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone }) {
  return (
    <button
      type="button"
      className={cn(
        'h-12 w-full rounded-[10px] text-[16px] font-semibold transition-colors disabled:opacity-40',
        tones[tone],
        className,
      )}
      {...props}
    />
  )
}

/** Choix exclusif court (unités de temps, niveau de risque, filtre, thème). */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  disabled,
  className,
}: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  disabled?: boolean
  className?: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('flex rounded-[9px] bg-pwa-bar p-0.5', className)}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={cn(
            'tabular min-h-8 flex-1 whitespace-nowrap rounded-[7px] px-2.5 text-[13px] font-medium transition-colors disabled:opacity-40',
            o.value === value ? 'bg-pwa-bg text-pwa-ink shadow-[0_1px_2px_oklch(0_0_0/0.12)]' : 'text-pwa-ink2',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function SectionHeading({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between px-4 pb-1.5 pt-7">
      <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{children}</h2>
      {aside && <span className="text-[13px] text-pwa-ink2">{aside}</span>}
    </div>
  )
}

/** Ligne de liste : deux lignes à gauche, une valeur à droite, flèche quand elle mène ailleurs. */
export function Row({
  title,
  detail,
  value,
  valueDetail,
  onClick,
  chevron,
  className,
}: {
  title: ReactNode
  detail?: ReactNode
  value?: ReactNode
  valueDetail?: ReactNode
  onClick?: () => void
  chevron?: boolean
  className?: string
}) {
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{title}</span>
        {detail && <span className="mt-0.5 block truncate text-[13px] text-pwa-ink2">{detail}</span>}
      </span>
      {(value || valueDetail) && (
        <span className="shrink-0 text-right">
          {value && <span className="tabular block text-[15px] font-medium">{value}</span>}
          {valueDetail && <span className="tabular mt-0.5 block text-[13px] text-pwa-ink2">{valueDetail}</span>}
        </span>
      )}
      {chevron && <ChevronRightIcon className="h-4 w-4 shrink-0 text-pwa-ink3" />}
    </>
  )
  const cls = cn(
    'flex w-full items-center gap-3 border-b border-pwa-line px-4 py-3 text-left last:border-b-0',
    className,
  )
  return onClick ? (
    <button type="button" onClick={onClick} className={cn(cls, 'active:bg-pwa-bar')}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <span className={cn('block animate-pulse rounded-md bg-pwa-bar', className)} aria-hidden="true" />
}

/** Couple libellé / valeur des feuilles de détail. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-pwa-line py-2.5 last:border-b-0">
      <dt className="text-[14px] text-pwa-ink2">{label}</dt>
      <dd className="tabular text-right text-[15px] font-medium">{children}</dd>
    </div>
  )
}
