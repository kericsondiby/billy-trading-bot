import { NativeTabs } from 'expo-router/unstable-native-tabs'
import { useDealsSync } from '@/lib/data'
import { useStatusPolling } from '@/lib/status'
import { F, useTheme } from '@/lib/theme'

/** Barre de navigation Material native d'Android : cinq destinations, l'indicateur en pilule. */
export default function TabsLayout() {
  useStatusPolling()
  useDealsSync()
  const { c } = useTheme()
  return (
    <NativeTabs
      backgroundColor={c.surface}
      indicatorColor={c.selected}
      iconColor={{ default: c.ink2, selected: c.ink }}
      labelStyle={{ default: { color: c.ink2, fontFamily: F.medium, fontSize: 12 }, selected: { color: c.ink, fontFamily: F.bold, fontSize: 12 } }}
      rippleColor={c.ripple}
      labelVisibilityMode="labeled"
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Direct</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="scoreboard" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="graphique">
        <NativeTabs.Trigger.Label>Graphique</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="candlestick_chart" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="resultats">
        <NativeTabs.Trigger.Label>Résultats</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="sports_score" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="journal">
        <NativeTabs.Trigger.Label>Journal</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="feed" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="reglages">
        <NativeTabs.Trigger.Label>Réglages</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="tune" />
      </NativeTabs.Trigger>
    </NativeTabs>
  )
}
