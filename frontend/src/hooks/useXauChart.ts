import { useEffect, useRef, useState, type RefObject } from 'react'
import {
  createChart,
  CrosshairMode,
  LineStyle,
  TickMarkType,
  type CandlestickData,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts'
import { api } from '@/api/client'
import type { Candle, Timeframe } from '@/api/types'
import { useStatusStore } from '@/store/statusStore'
import { formatPrice, formatSignedNumber } from '@/lib/format'

/** Durée d'une bougie de chaque unité, en secondes (bougies MT5 alignées sur l'heure UTC). */
const TF_SECONDS: Record<Timeframe, number> = { M1: 60, M5: 300, M15: 900, M30: 1800, H1: 3600, H4: 14400, D1: 86400 }

const SHORT = { Asie: 'Asie', Londres: 'Londres', 'New York': 'NY', Scalp: 'Scalp' } as const

/** Couleurs du graphique, déjà résolues dans une forme que lightweight-charts sait lire. */
export interface ChartPalette {
  text: string
  grid: string
  border: string
  up: string
  down: string
  accent: string
}

function toCandlestickData(candle: Candle): CandlestickData<Time> {
  return {
    time: candle.time as UTCTimestamp,
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close,
  }
}

/**
 * Graphique XAUUSD partagé par la console et la PWA : bougies de l'unité choisie, minute en cours
 * fondue dans la dernière bougie, positions ouvertes et seuils de cassure en lignes de prix, trades
 * clôturés du mode courant en marqueurs. Chaque interface fournit ses couleurs ; `themeKey` change
 * quand elles changent (le canvas ne suit pas le CSS de lui-même).
 */
export function useXauChart(
  containerRef: RefObject<HTMLDivElement>,
  timeframe: Timeframe,
  readPalette: () => ChartPalette,
  themeKey: string,
  fontFamily: string,
  /** Heures à l'heure de l'appareil plutôt qu'en UTC (la PWA ; la console reste en UTC). */
  localTime = false,
) {
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const paletteRef = useRef(readPalette)
  paletteRef.current = readPalette

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [lastClose, setLastClose] = useState<number | null>(null)
  // Données affichées : unité et première bougie, pour placer les trades sur les bonnes bougies.
  const [loaded, setLoaded] = useState<{ tf: Timeframe; first: number } | null>(null)

  const minuteBar = useStatusStore((s) => s.minuteBar)
  const positions = useStatusStore((s) => s.openPositions)
  const levels = useStatusStore((s) => s.levels)
  const active = useStatusStore((s) => s.active)
  const lastBarRef = useRef<Candle | null>(null)
  const positionsKey = positions.map((p) => p.ticket).join()

  // Le graphique est créé une fois et détruit au démontage.
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const palette = paletteRef.current()
    const chart = createChart(container, {
      layout: { background: { color: 'transparent' }, textColor: palette.text, fontFamily, fontSize: 11 },
      localization: {
        locale: 'fr-FR',
        priceFormatter: (price: number) => formatPrice(price),
        ...(localTime && {
          timeFormatter: (t: Time) =>
            new Date((t as number) * 1000).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
        }),
      },
      grid: { vertLines: { color: palette.grid }, horzLines: { color: palette.grid } },
      rightPriceScale: { borderColor: palette.border },
      // Bougies lisibles plutôt que les 500 tassées : le reste se voit en reculant ou en dézoomant.
      timeScale: {
        borderColor: palette.border,
        timeVisible: true,
        secondsVisible: false,
        barSpacing: 8,
        rightOffset: 8,
        ...(localTime && {
          tickMarkFormatter: (t: Time, type: TickMarkType) => {
            const d = new Date((t as number) * 1000)
            if (type === TickMarkType.Year) return String(d.getFullYear())
            if (type === TickMarkType.Month) return d.toLocaleDateString('fr-FR', { month: 'short' })
            if (type === TickMarkType.DayOfMonth) return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
            return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
          },
        }),
      },
      crosshair: { mode: CrosshairMode.Normal },
      autoSize: true,
    })
    const series = chart.addCandlestickSeries({
      upColor: palette.up,
      downColor: palette.down,
      borderUpColor: palette.up,
      borderDownColor: palette.down,
      wickUpColor: palette.up,
      wickDownColor: palette.down,
    })
    chartRef.current = chart
    seriesRef.current = series
    return () => {
      chart.remove()
      chartRef.current = null
      seriesRef.current = null
    }
  }, [containerRef, fontFamily, localTime])

  // Changement de thème : le canvas reprend les couleurs du moment.
  useEffect(() => {
    const chart = chartRef.current
    const series = seriesRef.current
    if (!chart || !series) return
    const palette = paletteRef.current()
    chart.applyOptions({
      layout: { textColor: palette.text },
      grid: { vertLines: { color: palette.grid }, horzLines: { color: palette.grid } },
      rightPriceScale: { borderColor: palette.border },
      timeScale: { borderColor: palette.border },
    })
    series.applyOptions({
      upColor: palette.up,
      downColor: palette.down,
      borderUpColor: palette.up,
      borderDownColor: palette.down,
      wickUpColor: palette.up,
      wickDownColor: palette.down,
    })
  }, [themeKey])

  // Bougies de l'unité choisie, affichées au zoom par défaut sur les plus récentes.
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    lastBarRef.current = null
    seriesRef.current?.setMarkers([])
    api
      .chartData(timeframe)
      .then((candles) => {
        if (cancelled) return
        seriesRef.current?.setData(candles.map(toCandlestickData))
        chartRef.current?.timeScale().resetTimeScale()
        const last = candles.at(-1) ?? null
        lastBarRef.current = last
        setLastClose(last ? last.close : null)
        setLoaded({ tf: timeframe, first: candles[0]?.time ?? Infinity })
      })
      .catch(() => {
        if (!cancelled) setError('Impossible de charger les données du graphique.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [timeframe])

  // Le moteur publie la minute en cours à chaque relevé (≈ 2 s) : elle complète la dernière bougie
  // de l'unité affichée, ou en ouvre une nouvelle quand la période change.
  useEffect(() => {
    const last = lastBarRef.current
    if (!minuteBar || !last) return
    const span = TF_SECONDS[timeframe]
    const time = Math.floor(minuteBar.time / span) * span
    if (time < last.time) return
    const bar =
      time === last.time
        ? {
            time,
            open: last.open,
            high: Math.max(last.high, minuteBar.high),
            low: Math.min(last.low, minuteBar.low),
            close: minuteBar.close,
          }
        : { ...minuteBar, time }
    seriesRef.current?.update(toCandlestickData(bar))
    lastBarRef.current = bar
    setLastClose(bar.close)
  }, [minuteBar, timeframe])

  // Positions ouvertes (entrée, stop, objectif) et seuils de cassure encore en jeu, redessinés à
  // chaque relevé : un stop suiveur monte, un seuil disparaît dès que la poche a décidé.
  useEffect(() => {
    const series = seriesRef.current
    if (!series) return
    const palette = paletteRef.current()
    const lines: IPriceLine[] = []
    const line = (price: number, color: string, title: string, lineStyle = LineStyle.Dashed) =>
      lines.push(series.createPriceLine({ price, color, title, lineStyle, lineWidth: 1, axisLabelVisible: true }))
    for (const p of positions) {
      line(p.open_price, palette.accent, `${SHORT[p.sleeve]} ${p.type === 'BUY' ? 'achat' : 'vente'}`, LineStyle.Solid)
      if (p.sl != null) line(p.sl, palette.down, 'Stop')
      if (p.tp) line(p.tp, palette.up, 'Objectif')
    }
    for (const l of levels) {
      line(l.price, palette.accent, `Seuil ${SHORT[l.sleeve]} ${l.side > 0 ? '↑' : '↓'}`, LineStyle.Dotted)
    }
    return () => {
      // Au démontage, le graphique est déjà détruit (effet de création nettoyé en premier).
      if (seriesRef.current === series) lines.forEach((l) => series.removePriceLine(l))
    }
  }, [positions, levels, themeKey])

  // Trades clôturés du mode courant : flèche à l'entrée, résultat en R à la sortie. Relus quand une
  // position s'ouvre ou se ferme ; ceux d'avant la première bougie chargée sont laissés de côté.
  useEffect(() => {
    if (!loaded) return
    let cancelled = false
    const span = TF_SECONDS[loaded.tf]
    const at = (iso: string) => (Math.floor(Date.parse(iso) / 1000 / span) * span) as UTCTimestamp
    api
      .history()
      .then((deals) => {
        if (cancelled) return
        const palette = paletteRef.current()
        const markers = deals
          .filter((d) => d.paper === !active)
          .flatMap((d): SeriesMarker<Time>[] => {
            const buy = d.type === 'BUY'
            return [
              {
                time: at(d.entry_time),
                position: buy ? 'belowBar' : 'aboveBar',
                shape: buy ? 'arrowUp' : 'arrowDown',
                color: palette.accent,
                text: SHORT[d.sleeve],
              },
              {
                time: at(d.time),
                position: buy ? 'aboveBar' : 'belowBar',
                shape: 'circle',
                color: d.profit >= 0 ? palette.up : palette.down,
                text: `${formatSignedNumber(d.r)} R`,
              },
            ]
          })
          .filter((m) => (m.time as number) >= loaded.first)
          .sort((a, b) => (a.time as number) - (b.time as number))
        seriesRef.current?.setMarkers(markers)
      })
      // Sans l'historique, le graphique reste utile : pas de message d'erreur.
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [loaded, positionsKey, active, themeKey])

  return { loading, error, lastClose }
}
