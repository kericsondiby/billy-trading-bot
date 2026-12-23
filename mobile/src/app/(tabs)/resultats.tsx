import { useMemo, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { AppBar, Segmented, Skeleton, Txt } from '@/components/ui'
import { useDeals } from '@/lib/data'
import { dayLabel, hhmm, lots, num, pct, REASONS, SIDE, signedMoney, signedNum } from '@/lib/format'
import { tone, useTheme } from '@/lib/theme'
import type { Deal } from '@/lib/types'

const FILTERS = [
  { value: 'reel', label: 'Compte MT5' },
  { value: 'papier', label: 'Papier' },
] as const

type Filter = (typeof FILTERS)[number]['value']

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  const { c } = useTheme()
  return (
    <View style={styles.stat}>
      <Txt v="board" color={color} tabular>
        {value}
      </Txt>
      <Txt v="bodySm" color={c.ink2}>
        {label}
      </Txt>
    </View>
  )
}

/** Les matchs joués : trades clôturés du compte actif (ou du papier), par jour, le plus récent en haut. */
export default function Resultats() {
  const { c } = useTheme()
  const deals = useDeals((s) => s.deals)
  const error = useDeals((s) => s.error)
  const refresh = useDeals((s) => s.refresh)
  const [filter, setFilter] = useState<Filter | null>(null)
  const [pulling, setPulling] = useState(false)
  const f: Filter = filter ?? (deals?.some((d) => !d.paper) ? 'reel' : 'papier')

  const shown = useMemo(
    () => (deals ?? []).filter((d) => d.paper === (f === 'papier')).sort((a, b) => b.time.localeCompare(a.time)),
    [deals, f],
  )
  const days = useMemo(() => {
    const out: { day: string; items: Deal[] }[] = []
    for (const d of shown) {
      const day = dayLabel(d.time)
      if (out[out.length - 1]?.day !== day) out.push({ day, items: [] })
      out[out.length - 1].items.push(d)
    }
    return out
  }, [shown])
  const total = shown.reduce((s, d) => s + d.profit, 0)
  const r = shown.reduce((s, d) => s + d.r, 0)
  const wins = shown.filter((d) => d.profit > 0).length

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <AppBar title="RÉSULTATS" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: 28 }}
        refreshControl={
          <RefreshControl
            refreshing={pulling}
            onRefresh={() => {
              setPulling(true)
              void refresh().finally(() => setPulling(false))
            }}
            colors={[c.live]}
            progressBackgroundColor={c.surface}
          />
        }
      >
        <View style={{ paddingHorizontal: 16 }}>
          <Segmented label="Trades" options={FILTERS} value={f} onChange={setFilter} />
        </View>
        <View style={[styles.board, { backgroundColor: c.surface }]}>
          <Stat label="Trades" value={deals ? String(shown.length) : '—'} />
          <Stat label="Gagnants" value={shown.length ? pct((wins / shown.length) * 100) : '—'} />
          <Stat label="Résultat" value={shown.length ? signedMoney(total) : '—'} color={tone(c, total)} />
          <Stat label="En R" value={shown.length ? signedNum(r) : '—'} color={tone(c, r)} />
        </View>

        {error && (
          <Txt v="body" color={c.loss} style={styles.note}>
            {error}
          </Txt>
        )}
        {!error && deals === null && (
          <View style={{ paddingHorizontal: 16, gap: 10, marginTop: 20 }}>
            <Skeleton height={64} />
            <Skeleton height={64} />
          </View>
        )}
        {deals !== null && shown.length === 0 && (
          <Txt v="body" color={c.ink2} style={styles.note}>
            {f === 'papier'
              ? 'Aucun match amical terminé : Billy en joue quand il est en observation.'
              : 'Aucun trade clôturé sur ce compte pour l’instant.'}
          </Txt>
        )}
        {days.map(({ day, items }) => (
          <View key={day} style={{ marginTop: 24 }}>
            <Txt v="caps" color={c.ink2} style={styles.day} accessibilityRole="header">
              {day}
            </Txt>
            <View style={[styles.group, { backgroundColor: c.surface }]}>
              {items.map((d, i) => (
                <View
                  key={`${d.paper ? 'p' : 'r'}${d.ticket}`}
                  style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}
                >
                  <View style={styles.when}>
                    <Txt v="clock" tabular>
                      {hhmm(d.time)}
                    </Txt>
                    <Txt v="caps" color={c.ink3} style={{ fontSize: 10 }}>
                      Fin
                    </Txt>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt v="title">
                      {d.sleeve} · {SIDE[d.type]} {lots(d.volume)}
                    </Txt>
                    <Txt v="bodySm" color={c.ink2} tabular numberOfLines={2}>
                      {REASONS[d.reason] ?? d.reason} · {hhmm(d.entry_time)} → {hhmm(d.time)} · {num(d.entry_price)} → {num(d.price)}
                    </Txt>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Txt v="title" color={tone(c, d.profit)} tabular>
                      {signedMoney(d.profit)}
                    </Txt>
                    <Txt v="bodySm" color={c.ink2} tabular>
                      {signedNum(d.r)} R
                    </Txt>
                  </View>
                </View>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  board: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: 16, marginTop: 16, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 8 },
  stat: { flexBasis: '50%', flexGrow: 1, paddingHorizontal: 12, paddingVertical: 6, gap: 2 },
  note: { paddingHorizontal: 20, marginTop: 24 },
  day: { paddingHorizontal: 20, marginBottom: 10 },
  group: { marginHorizontal: 16, borderRadius: 20, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12 },
  when: { width: 48 },
})
