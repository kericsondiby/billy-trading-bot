import { useEffect } from 'react'
import { StyleSheet, Text, View, type TextStyle } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']

function Digit({ d, h, style }: { d: number; h: number; style: TextStyle }) {
  const reduce = useReducedMotion()
  const y = useSharedValue(-d * h)
  useEffect(() => {
    y.set(reduce ? -d * h : withTiming(-d * h, { duration: 520, easing: Easing.out(Easing.exp) }))
  }, [d, h, reduce, y])
  const roll = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }))
  return (
    <View style={{ height: h, overflow: 'hidden' }}>
      <Animated.View style={roll}>
        {DIGITS.map((n) => (
          <Text key={n} style={[style, styles.digit, { height: h }]}>
            {n}
          </Text>
        ))}
      </Animated.View>
    </View>
  )
}

/** Le score roule chiffre par chiffre, comme un tableau d'affichage, à chaque nouveau cours. */
export function Rolling({ text, style }: { text: string; style: TextStyle }) {
  const h = style.lineHeight ?? 64
  const chars = [...text]
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end' }} accessible accessibilityLabel={text}>
      {chars.map((ch, i) => {
        const key = chars.length - i // clé comptée depuis la droite : les unités gardent leur colonne
        return /\d/.test(ch) ? (
          <Digit key={key} d={Number(ch)} h={h} style={style} />
        ) : (
          <Text key={`s${key}`} style={[style, { height: h }]}>
            {ch}
          </Text>
        )
      })}
    </View>
  )
}

/** Pastille qui respire tant que le match se joue. */
export function LiveDot({ color, size = 7 }: { color: string; size?: number }) {
  const reduce = useReducedMotion()
  const o = useSharedValue(1)
  useEffect(() => {
    if (reduce) return
    o.set(withRepeat(withSequence(withTiming(0.25, { duration: 700 }), withTiming(1, { duration: 700 })), -1))
  }, [o, reduce])
  const breathe = useAnimatedStyle(() => ({ opacity: o.get() }))
  return <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }, breathe]} />
}

const styles = StyleSheet.create({
  // chiffres tabulaires centrés dans leur colonne : le 1 ne laisse pas de trou
  digit: { fontVariant: ['tabular-nums'], textAlign: 'center' },
})
