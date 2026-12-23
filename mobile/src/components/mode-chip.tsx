import { Pressable, StyleSheet, View } from 'react-native'
import { useStatus } from '@/lib/status'
import { useTheme } from '@/lib/theme'
import { LiveDot } from './rolling'
import { Txt } from './ui'

/** L'état de Billy, impossible à manquer : rouge DIRECT quand il est armé, contour quand il observe. */
export function ModeChip({ onPress }: { onPress: () => void }) {
  const { c } = useTheme()
  const active = useStatus((s) => s.snap?.active)
  const account = useStatus((s) => s.snap?.account)
  if (active === undefined) return null
  const label = active ? `Armé · ${account ? (account.demo ? 'démo' : 'RÉEL') : 'compte'}` : 'Observation'
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`${label}. Changer de mode`}
      style={[styles.chip, active ? { backgroundColor: c.live } : { borderWidth: 1.5, borderColor: c.ink2 }]}
    >
      {active ? <LiveDot color={c.onLive} /> : <View style={[styles.hollow, { borderColor: c.ink2 }]} />}
      <Txt v="label" color={active ? c.onLive : c.ink}>
        {label}
      </Txt>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 36, paddingHorizontal: 14, borderRadius: 18 },
  hollow: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
})
