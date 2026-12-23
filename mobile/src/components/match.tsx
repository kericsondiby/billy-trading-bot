import { useEffect, useMemo, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import { useCandles, useNow } from '@/lib/data'
import { countdown, elapsed, hhmm, lots, num, SIDE, signedMoney } from '@/lib/format'
import { NONE, useStatus } from '@/lib/status'
import { tone, useTheme } from '@/lib/theme'
import type { Level, Position, Sleeve } from '@/lib/types'
import { LiveDot, Rolling } from './rolling'
import { Card, Icon, textStyle, Txt } from './ui'

// Unités par lot : 100 onces d'or (1 $ de cours = 1 $ par 0,01 lot), 1 BTC (1 $ de cours = 0,01 $ par 0,01 lot)
const contract = (symbol: string) => (symbol === 'BTCUSD' ? 1 : 100)

export const SHORT_RULE: Record<string, string> = {
  Asie: 'Achat de session, objectif +0,25 ATR',
  Londres: 'Cassure du range de la nuit',
  'New York': 'Cassure du range d’ouverture, dans le sens de la tendance',
}

/** Heure (ISO) du dernier déplacement de stop d'une session, lue dans le journal du moteur (heures UTC). */
function stopMovedAt(logs: string[], sleeve: string, now: number): string | null {
  for (let i = logs.length - 1; i >= 0; i--) {
    const line = logs[i]
    if (!line.includes(`${sleeve} : stop au point mort`) && !line.includes(`${sleeve} : stop suiveur remonté`)) continue
    const m = line.match(/^(\d{2}):(\d{2}):(\d{2})/)
    if (!m) return null
    const d = new Date(now)
    d.setUTCHours(Number(m[1]), Number(m[2]), Number(m[3]), 0)
    if (d.getTime() > now) d.setUTCDate(d.getUTCDate() - 1)
    return d.toISOString()
  }
  return null
}

/** Barre du stop à l'objectif : le zéro est le prix d'entrée, le remplissage le gain latent. */
function ScoreBar({ lo, hi, value, color }: { lo: number; hi: number; value: number; color: string }) {
  const { c } = useTheme()
  const [w, setW] = useState(0)
  const span = hi - lo || 1
  const zero = ((0 - lo) / span) * w
  const cur = ((Math.min(hi, Math.max(lo, value)) - lo) / span) * w
  const left = useSharedValue(0)
  const width = useSharedValue(0)
  useEffect(() => {
    left.set(withSpring(Math.min(zero, cur), { damping: 22, stiffness: 160 }))
    width.set(withSpring(Math.abs(cur - zero), { damping: 22, stiffness: 160 }))
  }, [zero, cur, left, width])
  const fill = useAnimatedStyle(() => ({ left: left.get(), width: width.get() }))
  return (
    <View style={[styles.track, { backgroundColor: c.line }]} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Animated.View style={[styles.fill, { backgroundColor: color }, fill]} />
      <View style={[styles.zero, { left: zero - 1, backgroundColor: c.ink2 }]} />
    </View>
  )
}

/** Élan du match : le gain gagné ou perdu bougie de 5 min par bougie de 5 min depuis l'entrée. */
function Momentum({ p }: { p: Position }) {
  const { c } = useTheme()
  const { candles } = useCandles('M5')
  const minute = useStatus((s) => s.snap?.minute_bar)
  const bars = useMemo(() => {
    if (!candles || !p.open_time) return []
    const side = p.type === 'BUY' ? 1 : -1
    const since = Math.floor(new Date(p.open_time).getTime() / 300_000) * 300
    const list = candles.filter((k) => k.time >= since).map((k) => ({ t: k.time, v: side * (k.close - k.open) }))
    const last = list[list.length - 1]
    if (minute && last && Math.floor(minute.time / 300) * 300 === last.t) last.v = side * (minute.close - candles[candles.length - 1].open)
    return list.slice(-26)
  }, [candles, minute, p.open_time, p.type])
  if (bars.length === 0) return <View style={styles.momentum} />
  const max = Math.max(...bars.map((b) => Math.abs(b.v)), 0.5)
  return (
    <View style={styles.momentum} accessible accessibilityLabel="Élan du trade depuis l'entrée, par 5 minutes">
      <View style={[styles.axis, { backgroundColor: c.line }]} />
      {bars.map((b) => (
        <View key={b.t} style={styles.barSlot}>
          <View
            style={[
              styles.bar,
              { height: Math.max(2, (Math.abs(b.v) / max) * 19), backgroundColor: b.v >= 0 ? c.gain : c.loss },
              b.v >= 0 ? { bottom: 21 } : { top: 21 },
            ]}
          />
        </View>
      ))}
    </View>
  )
}

function Event({ time, mark, children }: { time: string | null; mark: 'goal' | 'card' | 'whistle'; children: string }) {
  const { c } = useTheme()
  return (
    <Animated.View entering={FadeInDown.duration(380)} style={styles.event}>
      <Txt v="label" color={c.ink2} tabular style={{ width: 44 }}>
        {time ? hhmm(time) : '—'}
      </Txt>
      <View style={styles.mark}>
        {mark === 'goal' && <View style={[styles.goal, { backgroundColor: c.gain }]} />}
        {mark === 'card' && <View style={[styles.yellow, { backgroundColor: c.card }]} />}
        {mark === 'whistle' && <Icon name="sports" size={18} color={c.ink2} />}
      </View>
      <Txt v="bodySm" style={{ flex: 1 }}>
        {children}
      </Txt>
    </Animated.View>
  )
}

/** Le match en cours : en direct (argent réel) ou amical (papier), score, barre, élan et chronologie. */
export function MatchCard({ p, onPress }: { p: Position; onPress: () => void }) {
  const { c } = useTheme()
  const now = useNow(15_000)
  const price = useStatus((s) => s.snap?.minute_bar?.close)
  const logs = useStatus((s) => s.snap?.recent_logs ?? NONE)
  const side = p.type === 'BUY' ? 1 : -1
  const k = p.volume * contract(p.symbol)
  const stopPnl = p.sl === null ? null : side * (p.sl - p.open_price) * k
  const targetPnl = p.tp ? side * (p.tp - p.open_price) * k : null
  const breakeven = p.sl !== null && Math.abs(p.sl - p.open_price) < 0.005
  const trailed = !breakeven && p.sl !== null && p.sl_initial != null && Math.abs(p.sl - p.sl_initial) > 0.005
  const lo = Math.min(stopPnl ?? 0, 0, p.profit)
  const hi = Math.max(targetPnl ?? Math.max(p.profit, 1) * 1.25, p.profit, 0)
  const stopLabel =
    stopPnl === null ? 'Sans stop' : breakeven ? 'Stop au point mort' : `${trailed ? 'Stop suiveur' : 'Stop'} ${signedMoney(stopPnl)}`
  const real = !p.paper

  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityHint="Détails de la position">
      <Card>
        <View style={[styles.strip, { backgroundColor: real ? c.pitch : c.friendly }]}>
          {real ? (
            <View style={[styles.pill, { backgroundColor: c.live }]}>
              <LiveDot color={c.onLive} size={6} />
              <Txt v="caps" color={c.onLive} style={{ fontSize: 11 }}>
                En direct
              </Txt>
            </View>
          ) : (
            <View style={[styles.pill, { borderColor: c.onFriendly, borderWidth: 1 }]}>
              <Txt v="caps" color={c.onFriendly} style={{ fontSize: 11 }}>
                Amical · papier
              </Txt>
            </View>
          )}
          <Txt v="caps" color={real ? c.onPitch : c.onFriendly}>
            {p.sleeve}
          </Txt>
          <Txt v="clock" color={real ? c.onPitch : c.onFriendly} tabular style={{ marginLeft: 'auto' }}>
            {p.open_time ? elapsed(p.open_time, now) : ''}
          </Txt>
        </View>
        <View style={styles.scoreHead}>
          <Txt v="bodySm" color={c.ink2}>
            {SIDE[p.type]} · {lots(p.volume)} lot
          </Txt>
          <Txt v="bodySm" color={c.ink2} tabular>
            {p.symbol} {price !== undefined ? num(price) : '—'}
          </Txt>
        </View>
        <View style={styles.score}>
          <Rolling text={signedMoney(p.profit)} style={{ ...textStyle('score'), color: tone(c, p.profit) }} />
        </View>
        <View style={styles.barWrap}>
          <ScoreBar lo={lo} hi={hi} value={p.profit} color={p.profit >= 0 ? c.gain : c.loss} />
          <View style={styles.barLabels}>
            <Txt v="bodySm" color={c.ink2} tabular>
              {stopLabel}
            </Txt>
            <Txt v="bodySm" color={c.ink2} tabular>
              {targetPnl !== null ? `Objectif ${signedMoney(targetPnl)}` : `Sortie ${hhmm(p.exit_at)}`}
            </Txt>
          </View>
        </View>
        <Momentum p={p} />
        <View style={[styles.timeline, { borderTopColor: c.line }]}>
          <Event time={p.open_time ?? null} mark="goal">{`Entrée à ${p.type === 'BUY' ? 'l’achat' : 'la vente'}, ${num(p.open_price)}`}</Event>
          {(breakeven || trailed) && (
            <Event time={stopMovedAt(logs, p.sleeve, now)} mark="card">
              {breakeven ? 'Stop au point mort : la perte n’est plus possible' : `Stop suiveur remonté à ${num(p.sl ?? 0)}`}
            </Event>
          )}
          {p.exit_at && (
            <Event time={p.exit_at} mark="whistle">
              Fin du match : sortie au plus tard
            </Event>
          )}
        </View>
      </Card>
    </Pressable>
  )
}

/** Hors match : la prochaine session, son heure, ses seuils de cassure s'ils sont connus. */
export function PreMatchCard({
  sleeve,
  levels,
  price,
  marketOpen,
  idle = 'Aucune session prévue',
  onPress,
}: {
  sleeve: Sleeve | undefined
  levels: Level[]
  price: number | undefined
  marketOpen: boolean
  idle?: string
  onPress: () => void
}) {
  const { c } = useTheme()
  const now = useNow(15_000)
  const mine = sleeve ? levels.filter((l) => l.sleeve === sleeve.name) : []
  const symbol = useStatus((s) => s.snap?.symbol ?? 'XAUUSD')
  return (
    <Pressable onPress={onPress} disabled={!sleeve} accessibilityRole="button" accessibilityHint="Détails de la session">
      <Card>
        <View style={[styles.strip, { backgroundColor: c.surfaceHi }]}>
          <View style={[styles.pill, { borderColor: c.ink2, borderWidth: 1 }]}>
            <Txt v="caps" color={c.ink2} style={{ fontSize: 11 }}>
              {marketOpen ? 'Avant-match' : 'Marché fermé'}
            </Txt>
          </View>
          <Txt v="caps" color={c.ink}>
            {sleeve?.name ?? ''}
          </Txt>
          <Txt v="clock" color={c.ink} tabular style={{ marginLeft: 'auto' }}>
            {sleeve?.next ? countdown(sleeve.next, now) : ''}
          </Txt>
        </View>
        <View style={styles.pre}>
          <Txt v="score" color={c.ink} tabular style={{ fontFamily: textStyle('board').fontFamily }}>
            {sleeve?.next ? hhmm(sleeve.next) : '—'}
          </Txt>
          <Txt v="body" color={c.ink2} center>
            {sleeve ? SHORT_RULE[sleeve.name] : idle}
          </Txt>
        </View>
        {mine.length > 0 && (
          <View style={[styles.levels, { borderTopColor: c.line }]}>
            {mine.map((l) => (
              <View key={`${l.side}${l.price}`} style={styles.level}>
                <Icon name={l.side > 0 ? 'north_east' : 'south_east'} size={18} color={l.side > 0 ? c.gain : c.loss} />
                <Txt v="bodySm" style={{ flex: 1 }}>
                  {l.side > 0 ? 'Achat au-dessus de' : 'Vente en dessous de'} <Txt v="label" tabular>{num(l.price)}</Txt>
                </Txt>
                {price !== undefined && (
                  <Txt v="bodySm" color={c.ink2} tabular>
                    à {num(Math.abs(l.price - price))}
                  </Txt>
                )}
              </View>
            ))}
          </View>
        )}
        <View style={[styles.quote, { borderTopColor: c.line }]}>
          <Txt v="label" color={c.ink2}>
            {symbol === 'BTCUSD' ? 'BTCUSD, bitcoin / dollar' : 'XAUUSD, or / dollar'}
          </Txt>
          <Txt v="title" tabular>
            {price !== undefined ? num(price) : '—'}
          </Txt>
        </View>
      </Card>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, height: 44 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 6, paddingHorizontal: 8, height: 22 },
  scoreHead: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 },
  score: { alignItems: 'center', paddingTop: 2 },
  barWrap: { paddingHorizontal: 16, paddingTop: 8, gap: 6 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, bottom: 0, borderRadius: 4 },
  zero: { position: 'absolute', top: 0, bottom: 0, width: 2 },
  barLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  momentum: { height: 42, marginHorizontal: 16, marginTop: 12, marginBottom: 6, flexDirection: 'row', gap: 3 },
  axis: { position: 'absolute', left: 0, right: 0, top: 20.5, height: 1 },
  barSlot: { flex: 1, maxWidth: 12 },
  bar: { position: 'absolute', left: 0, right: 0, borderRadius: 2 },
  timeline: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingVertical: 12, gap: 10 },
  event: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mark: { width: 20, alignItems: 'center' },
  goal: { width: 10, height: 10, borderRadius: 5 },
  yellow: { width: 9, height: 12, borderRadius: 2 },
  pre: { alignItems: 'center', paddingTop: 14, paddingBottom: 16, paddingHorizontal: 16, gap: 2 },
  levels: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  level: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  quote: { borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
})
