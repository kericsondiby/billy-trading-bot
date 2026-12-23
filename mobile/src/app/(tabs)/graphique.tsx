import * as Haptics from 'expo-haptics'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { PriceChart } from '@/components/chart'
import { AppBar, Icon, Txt } from '@/components/ui'
import { num } from '@/lib/format'
import { useStatus } from '@/lib/status'
import { useTheme } from '@/lib/theme'
import type { Timeframe } from '@/lib/types'

const UNITS: readonly { value: Timeframe; label: string }[] = [
  { value: 'M1', label: '1 min' },
  { value: 'M5', label: '5 min' },
  { value: 'M15', label: '15 min' },
  { value: 'H1', label: '1 h' },
  { value: 'H4', label: '4 h' },
  { value: 'D1', label: '1 jour' },
]

export default function Graphique() {
  const { c } = useTheme()
  const [tf, setTf] = useState<Timeframe>('M5')
  const price = useStatus((s) => s.snap?.minute_bar?.close)
  const open = useStatus((s) => s.snap?.market_open)
  const symbol = useStatus((s) => s.snap?.symbol ?? 'XAUUSD')

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <AppBar
        title="GRAPHIQUE"
        right={
          <View style={{ alignItems: 'flex-end' }}>
            <Txt v="board" tabular>
              {price !== undefined ? num(price) : '—'}
            </Txt>
            <Txt v="bodySm" color={c.ink2}>
              {symbol}{open === false ? ' · marché fermé' : ''}
            </Txt>
          </View>
        }
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={{ flexGrow: 0 }}>
        {UNITS.map((u) => {
          const on = u.value === tf
          return (
            <Pressable
              key={u.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => {
                void Haptics.selectionAsync()
                setTf(u.value)
              }}
              android_ripple={{ color: c.ripple }}
              style={[styles.chip, { borderColor: on ? c.selected : c.line, backgroundColor: on ? c.selected : 'transparent' }]}
            >
              {on && <Icon name="check" size={16} color={c.ink} />}
              <Txt v="label" color={on ? c.ink : c.ink2}>
                {u.label}
              </Txt>
            </Pressable>
          )
        })}
      </ScrollView>
      <View style={styles.chart}>
        <PriceChart key={tf} tf={tf} />
      </View>
      <Txt v="bodySm" color={c.ink3} style={styles.hint}>
        Glisse pour remonter le temps, pince pour zoomer. Heures de ton téléphone.
      </Txt>
    </View>
  )
}

const styles = StyleSheet.create({
  chips: { paddingHorizontal: 16, gap: 8, paddingBottom: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 34, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1 },
  chart: { flex: 1, marginLeft: 8, marginRight: 4 },
  hint: { paddingHorizontal: 20, paddingVertical: 10 },
})
