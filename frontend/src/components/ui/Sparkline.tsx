import { useId } from 'react'

/**
 * The gradient area sparkline from the reference's summary cards.
 *
 * Drawn as a Catmull-Rom-ish smoothed path rather than straight segments, so
 * a handful of live points still reads as a curve instead of a zigzag. The
 * gradient runs vertically on the fill and horizontally on the stroke, which
 * is what gives the reference its amber→red and cyan→blue sweeps.
 */

export type SparkTone = 'amber' | 'rose' | 'sky' | 'violet'

const STOPS: Record<SparkTone, [string, string]> = {
  amber: ['var(--chart-amber)', 'var(--chart-amber-2)'],
  rose: ['var(--chart-rose)', 'var(--chart-rose-2)'],
  sky: ['var(--chart-sky)', 'var(--chart-sky-2)'],
  violet: ['var(--chart-violet)', 'var(--chart-violet-2)'],
}

interface SparklineProps {
  values: number[]
  tone?: SparkTone
  className?: string
}

const W = 160
const H = 52
const PAD = 4

function buildPath(values: number[]): { line: string; area: string } | null {
  if (values.length < 2) return null

  let lo = Math.min(...values)
  let hi = Math.max(...values)
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null
  if (hi === lo) {
    // A perfectly flat series would divide by zero; give it a little room so
    // it draws as a centred line rather than vanishing.
    hi = lo + 1
    lo -= 1
  }

  const stepX = (W - PAD * 2) / (values.length - 1)
  const points = values.map((v, i) => ({
    x: PAD + i * stepX,
    y: PAD + (1 - (v - lo) / (hi - lo)) * (H - PAD * 2),
  }))

  // Smooth with midpoint quadratics: cheap, stable, and never overshoots the
  // data the way a naive cubic through every point does.
  const first = points[0]!
  let line = `M ${first.x.toFixed(2)} ${first.y.toFixed(2)}`
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]!
    const cur = points[i]!
    const midX = (prev.x + cur.x) / 2
    line += ` Q ${prev.x.toFixed(2)} ${prev.y.toFixed(2)} ${midX.toFixed(2)} ${((prev.y + cur.y) / 2).toFixed(2)}`
  }
  const last = points[points.length - 1]!
  line += ` T ${last.x.toFixed(2)} ${last.y.toFixed(2)}`

  const area = `${line} L ${last.x.toFixed(2)} ${H} L ${first.x.toFixed(2)} ${H} Z`
  return { line, area }
}

export function Sparkline({ values, tone = 'violet', className }: SparklineProps) {
  // useId keeps the gradient ids unique — several sparklines share a page, and
  // duplicate ids make every one of them adopt the first card's colours.
  const id = useId().replace(/:/g, '')
  const path = buildPath(values)
  const [from, to] = STOPS[tone]

  if (!path) {
    return (
      <div
        className={className}
        aria-hidden="true"
        style={{ minHeight: 34 }}
      />
    )
  }

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`fill-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={`hsl(${to})`} stopOpacity="0.45" />
          <stop offset="100%" stopColor={`hsl(${to})`} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`line-${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={`hsl(${from})`} />
          <stop offset="100%" stopColor={`hsl(${to})`} />
        </linearGradient>
      </defs>
      <path d={path.area} fill={`url(#fill-${id})`} />
      <path
        d={path.line}
        fill="none"
        stroke={`url(#line-${id})`}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
