import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Svg, { G, Line, Path, Rect, Text as SvgText } from 'react-native-svg'
import { useCandles } from '@/lib/data'
import { num } from '@/lib/format'
import { NONE, useStatus } from '@/lib/status'
import { F, useTheme } from '@/lib/theme'
import type { Candle, Timeframe } from '@/lib/types'
import { Txt } from './ui'

const SPAN: Record<Timeframe, number> = { M1: 60, M5: 300, M15: 900, M30: 1800, H1: 3600, H4: 14400, D1: 86400 }
const AXIS_W = 58
const AXIS_H = 22
const MIN_COUNT = 20
const MAX_COUNT = 180

/** La minute en cours se fond dans la dernière bougie de l'unité affichée. */
function merge(candles: Candle[] | null, minute: Candle | null | undefined, span: number): Candle[] {
  if (!candles?.length) return []
  if (!minute) return candles
  const last = candles[candles.length - 1]
  const t = Math.floor(minute.time / span) * span
  if (t === last.time)
    return [...candles.slice(0, -1), { ...last, high: Math.max(last.high, minute.high), low: Math.min(last.low, minute.low), close: minute.close }]
  if (t > last.time) return [...candles, { ...minute, time: t }]
  return candles
}

function niceStep(raw: number) {
  const p = 10 ** Math.floor(Math.log10(raw))
  const n = raw / p
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * p
}

function timeLabel(t: number, tf: Timeframe) {
  const d = new Date(t * 1000)
  if (tf === 'D1') return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
  if (tf === 'H4') return `${d.toLocaleDateString('fr-FR', { day: 'numeric' })}/${d.getMonth() + 1} ${d.getHours()}h`
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

/**
 * Graphique de l'or dessiné par l'appli : bougies, cours en direct, entrée, stop et objectif des positions,
 * seuils de cassure. Glisser pour remonter le temps, pincer pour zoomer.
 */
export function PriceChart({ tf }: { tf: Timeframe }) {
  const { c } = useTheme()
  const { candles, error } = useCandles(tf, tf === 'M1' ? 20_000 : 60_000)
  const minute = useStatus((s) => s.snap?.minute_bar)
  const positions = useStatus((s) => s.snap?.open_positions ?? NONE)
  const levels = useStatus((s) => s.snap?.levels ?? NONE)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [zoom, setZoom] = useState(64)
  const [shift, setShift] = useState(0)

  const data = useMemo(() => merge(candles, minute, SPAN[tf]), [candles, minute, tf])
  const plotW = Math.max(1, size.w - AXIS_W)
  const plotH = Math.max(1, size.h - AXIS_H - 8)
  const count = Math.round(zoom)
  const cw = plotW / count
  const maxEnd = Math.max(0, data.length - MIN_COUNT)
  const end = Math.round(Math.min(maxEnd, shift))

  // Gestes en mises à jour relatives (changeX, scaleChange) : ni réf ni état lu au début du geste.
  const gestures = useMemo(() => {
    const pan = Gesture.Pan()
      .runOnJS(true)
      .minDistance(4)
      .onChange((e) => setShift((v) => Math.min(maxEnd, Math.max(0, v + e.changeX / cw))))
    const pinch = Gesture.Pinch()
      .runOnJS(true)
      .onChange((e) => setZoom((v) => Math.min(MAX_COUNT, Math.max(MIN_COUNT, v / e.scaleChange))))
    return Gesture.Simultaneous(pan, pinch)
  }, [cw, maxEnd])

  const view = useMemo(() => {
    const to = data.length - end
    const from = Math.max(0, to - count)
    const shown = data.slice(from, to)
    if (shown.length === 0) return null
    let lo = Math.min(...shown.map((k) => k.low))
    let hi = Math.max(...shown.map((k) => k.high))
    const pad = (hi - lo || 1) * 0.08
    lo -= pad
    hi += pad
    const y = (p: number) => 8 + ((hi - p) / (hi - lo)) * plotH
    const step = niceStep((hi - lo) / 4)
    const ticks: number[] = []
    for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(t)
    return { shown, lo, hi, y, ticks, offset: count - shown.length }
  }, [data, end, count, plotH])

  if (error && !candles) {
    return (
      <View style={styles.center}>
        <Txt v="body" color={c.ink2} center>
          {error}
        </Txt>
      </View>
    )
  }

  const last = data[data.length - 1]
  const stack = { top: 0, bottom: 0 }
  const lines: { price: number; color: string; label: string; dashed?: boolean }[] = []
  for (const p of positions) {
    const breakeven = p.sl !== null && Math.abs(p.sl - p.open_price) < 0.005
    lines.push({ price: p.open_price, color: c.ink2, label: breakeven ? `Entrée ${p.sleeve}, stop au point mort` : `Entrée ${p.sleeve}`, dashed: true })
    if (!breakeven && p.sl !== null) lines.push({ price: p.sl, color: c.loss, label: 'Stop' })
    if (p.tp) lines.push({ price: p.tp, color: c.gain, label: 'Objectif' })
  }
  for (const l of levels) lines.push({ price: l.price, color: c.card, label: `${l.side > 0 ? 'Achat' : 'Vente'} ${l.sleeve}`, dashed: true })

  return (
    <GestureDetector gesture={gestures}>
      <View
        style={styles.fill}
        onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        accessible
        accessibilityLabel={last ? `Graphique de l’or, dernier cours ${num(last.close)}` : 'Graphique de l’or'}
      >
        {view && size.w > 0 && (
          <Svg width={size.w} height={size.h}>
            {view.ticks.map((t) => (
              <G key={t}>
                <Line x1={0} x2={plotW} y1={view.y(t)} y2={view.y(t)} stroke={c.line} strokeWidth={StyleSheet.hairlineWidth} />
                <SvgText x={plotW + 6} y={view.y(t) + 4} fontSize={11} fill={c.ink2} fontFamily={F.regular}>
                  {num(t)}
                </SvgText>
              </G>
            ))}
            {view.shown.map((k, i) => {
              const x = (view.offset + i + 0.5) * cw
              const up = k.close >= k.open
              const color = up ? c.gain : c.loss
              const top = view.y(Math.max(k.open, k.close))
              const h = Math.max(1, Math.abs(view.y(k.open) - view.y(k.close)))
              const bw = Math.max(1, cw * 0.64)
              return (
                <G key={k.time}>
                  <Line x1={x} x2={x} y1={view.y(k.high)} y2={view.y(k.low)} stroke={color} strokeWidth={1} />
                  <Rect x={x - bw / 2} y={top} width={bw} height={h} fill={color} />
                </G>
              )
            })}
            {view.shown
              .map((k, i) => ({ k, x: (view.offset + i + 0.5) * cw, i }))
              .filter(({ i, x }) => i % Math.max(1, Math.round(view.shown.length / 4)) === 0 && x > 26 && x < plotW - 26)
              .map(({ k, x }) => (
                <SvgText
                  key={`t${k.time}`}
                  x={x}
                  y={size.h - 6}
                  fontSize={11}
                  fill={c.ink2}
                  textAnchor="middle"
                  fontFamily={F.regular}
                >
                  {timeLabel(k.time, tf)}
                </SvgText>
              ))}
            {lines.map((l) => {
              const inside = l.price >= view.lo && l.price <= view.hi
              // hors du cadre : flèche au bord, les libellés s'empilent au lieu de se chevaucher
              const k = inside ? 0 : l.price > view.hi ? stack.top++ : stack.bottom++
              const yy = inside ? view.y(l.price) : l.price > view.hi ? 14 + k * 18 : 8 + plotH - 6 - k * 18
              return (
                <G key={`${l.label}${l.price}`}>
                  {inside && (
                    <Line x1={0} x2={plotW} y1={yy} y2={yy} stroke={l.color} strokeWidth={1} strokeDasharray={l.dashed ? '5 4' : undefined} />
                  )}
                  {!inside && (
                    <Path
                      d={l.price > view.hi ? `M10 ${yy + 6} l5 -7 l5 7 Z` : `M10 ${yy - 6} l5 7 l5 -7 Z`}
                      fill={l.color}
                    />
                  )}
                  <SvgText x={inside ? 6 : 24} y={inside ? yy - 5 : yy + 4} fontSize={11} fill={l.color} fontFamily={F.medium}>
                    {`${l.label} ${num(l.price)}`}
                  </SvgText>
                </G>
              )
            })}
            {last && end === 0 && last.close >= view.lo && last.close <= view.hi && (
              <G>
                <Line x1={0} x2={plotW} y1={view.y(last.close)} y2={view.y(last.close)} stroke={c.ink} strokeWidth={1} strokeDasharray="2 3" />
                <Rect x={plotW + 2} y={view.y(last.close) - 10} width={AXIS_W - 4} height={20} rx={5} fill={c.live} />
                <SvgText x={plotW + AXIS_W / 2} y={view.y(last.close) + 4} fontSize={11} fill={c.onLive} textAnchor="middle" fontFamily={F.bold}>
                  {num(last.close)}
                </SvgText>
              </G>
            )}
          </Svg>
        )}
      </View>
    </GestureDetector>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
})
