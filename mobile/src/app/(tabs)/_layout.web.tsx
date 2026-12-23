import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui'
import { forwardRef } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Icon, Txt } from '@/components/ui'
import { useDealsSync } from '@/lib/data'
import { useStatusPolling } from '@/lib/status'
import { useTheme } from '@/lib/theme'

// Aperçu web seulement (captures de conception) : la même barre Material que la barre native d'Android.
const TABS = [
  { name: 'index', href: '/', label: 'Direct', icon: 'scoreboard' },
  { name: 'graphique', href: '/graphique', label: 'Graphique', icon: 'candlestick_chart' },
  { name: 'resultats', href: '/resultats', label: 'Résultats', icon: 'sports_score' },
  { name: 'journal', href: '/journal', label: 'Journal', icon: 'feed' },
  { name: 'reglages', href: '/reglages', label: 'Réglages', icon: 'tune' },
] as const

type ItemProps = TabTriggerSlotProps & { label: string; icon: (typeof TABS)[number]['icon'] }

const Item = forwardRef<View, ItemProps>(function Item({ isFocused, label, icon, ...props }, ref) {
  const { c } = useTheme()
  return (
    <Pressable ref={ref} {...props} style={styles.item}>
      <View style={[styles.indicator, isFocused && { backgroundColor: c.selected }]}>
        <Icon name={icon} size={24} color={isFocused ? c.ink : c.ink2} />
      </View>
      <Txt v={isFocused ? 'label' : 'bodySm'} color={isFocused ? c.ink : c.ink2} style={{ fontSize: 12 }}>
        {label}
      </Txt>
    </Pressable>
  )
})

export default function TabsLayout() {
  useStatusPolling()
  useDealsSync()
  const { c } = useTheme()
  return (
    <Tabs style={{ flex: 1 }}>
      <TabSlot style={{ flex: 1 }} />
      <TabList style={[styles.bar, { backgroundColor: c.surface }]}>
        {TABS.map((t) => (
          <TabTrigger key={t.name} name={t.name} href={t.href} asChild>
            <Item label={t.label} icon={t.icon} />
          </TabTrigger>
        ))}
      </TabList>
    </Tabs>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', height: 80, paddingTop: 12, paddingBottom: 16 },
  item: { flex: 1, alignItems: 'center', gap: 4 },
  indicator: { width: 64, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
})
