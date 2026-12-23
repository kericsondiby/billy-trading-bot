import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { useTheme } from '@/lib/theme'
import { Txt } from './ui'

const OFF = 900

/**
 * Feuille du bas Material : monte sur un ressort, se ferme en la tirant vers le bas, au retour système ou en
 * touchant le voile. Les gestes qui engagent de l'argent passent tous par une feuille qui dit ce qui va arriver.
 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  // La feuille reste montée le temps de redescendre après la fermeture.
  const [prev, setPrev] = useState(open)
  const [leaving, setLeaving] = useState(false)
  if (open !== prev) {
    setPrev(open)
    setLeaving(!open)
  }
  const y = useSharedValue(OFF)

  useEffect(() => {
    if (open) y.set(withSpring(0, { damping: 28, stiffness: 280, mass: 0.9 }))
    else if (leaving)
      y.set(
        withTiming(OFF, { duration: 220, easing: Easing.in(Easing.cubic) }, (done) => {
          if (done) scheduleOnRN(setLeaving, false)
        }),
      )
  }, [open, leaving, y])

  const drag = useMemo(
    () =>
      Gesture.Pan()
        .onUpdate((e) => {
          y.set(Math.max(0, e.translationY))
        })
        .onEnd((e) => {
          if (e.translationY > 110 || e.velocityY > 900) scheduleOnRN(onClose)
          else y.set(withSpring(0, { damping: 28, stiffness: 280 }))
        }),
    [y, onClose],
  )

  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }))
  const scrim = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, y.get() / 500) }))

  return (
    <Modal visible={open || leaving} transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }, scrim]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Fermer" />
        </Animated.View>
        <Animated.View style={[styles.sheet, { backgroundColor: c.surfaceHi, paddingBottom: insets.bottom + 16 }, sheet]}>
          <GestureDetector gesture={drag}>
            <View style={styles.grip} accessible={false}>
              <View style={[styles.handle, { backgroundColor: c.ink3 }]} />
              {title && (
                <Txt v="headline" accessibilityRole="header" style={styles.title}>
                  {title}
                </Txt>
              )}
            </View>
          </GestureDetector>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '88%', borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  grip: { paddingTop: 10, paddingHorizontal: 24 },
  handle: { alignSelf: 'center', width: 32, height: 4, borderRadius: 2, opacity: 0.6, marginBottom: 14 },
  title: { marginBottom: 6 },
  body: { paddingHorizontal: 24, paddingBottom: 4, gap: 12 },
})
