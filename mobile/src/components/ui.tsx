import { SymbolView } from 'expo-symbols'
import type { ComponentProps, ReactNode } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { F, useTheme, type Palette } from '@/lib/theme'

// Échelle typographique : chiffres de tableau d'affichage (Barlow Condensed), texte Roboto.
const V = {
  score: { fontFamily: F.score, fontSize: 64, lineHeight: 70 },
  scoreSm: { fontFamily: F.score, fontSize: 40, lineHeight: 46 },
  brand: { fontFamily: F.board, fontSize: 28, lineHeight: 32, letterSpacing: 0.6 },
  board: { fontFamily: F.board, fontSize: 22, lineHeight: 26 },
  clock: { fontFamily: F.boardSemi, fontSize: 18, lineHeight: 22 },
  headline: { fontFamily: F.medium, fontSize: 22, lineHeight: 28 },
  title: { fontFamily: F.medium, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: F.regular, fontSize: 15, lineHeight: 22 },
  bodySm: { fontFamily: F.regular, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: F.medium, fontSize: 13, lineHeight: 18 },
  caps: { fontFamily: F.bold, fontSize: 12, lineHeight: 16, letterSpacing: 1.1, textTransform: 'uppercase' },
} satisfies Record<string, TextStyle>

export type Variant = keyof typeof V

export function Txt({
  v = 'body',
  color,
  tabular,
  center,
  style,
  ...rest
}: ComponentProps<typeof Text> & { v?: Variant; color?: string; tabular?: boolean; center?: boolean }) {
  const { c } = useTheme()
  return (
    <Text
      {...rest}
      style={[
        V[v],
        { color: color ?? c.ink },
        tabular && styles.tabular,
        center && { textAlign: 'center' },
        style,
      ]}
    />
  )
}

export const textStyle = (v: Variant) => V[v]

type SymbolName = NonNullable<Extract<ComponentProps<typeof SymbolView>['name'], { android?: unknown }>['android']>

/** Icônes Material Symbols : celles d'Android, dessinées aussi dans l'aperçu web. */
export function Icon({ name, size = 22, color }: { name: SymbolName; size?: number; color?: string }) {
  const { c } = useTheme()
  return <SymbolView name={{ android: name, web: name }} size={size} tintColor={color ?? c.ink2} />
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme()
  return <View style={[styles.card, { backgroundColor: c.surface }, style]}>{children}</View>
}

type Tone = 'primary' | 'live' | 'danger' | 'tonal' | 'quiet'

function buttonColors(c: Palette, tone: Tone) {
  switch (tone) {
    case 'primary':
      return { bg: c.primary, fg: c.onPrimary }
    case 'live':
      return { bg: c.live, fg: c.onLive }
    case 'danger':
      return { bg: 'transparent', fg: c.loss, border: c.loss }
    case 'tonal':
      return { bg: c.surfaceHi, fg: c.ink }
    case 'quiet':
      return { bg: 'transparent', fg: c.ink2 }
  }
}

/** Bouton Material de 48 dp : plein, rouge DIRECT, contour danger, tonal ou texte. */
export function Button({
  children,
  onPress,
  tone = 'primary',
  disabled,
  busy,
  icon,
  style,
}: {
  children: string
  onPress?: () => void
  tone?: Tone
  disabled?: boolean
  busy?: boolean
  icon?: SymbolName
  style?: StyleProp<ViewStyle>
}) {
  const { c } = useTheme()
  const k = buttonColors(c, tone)
  const off = disabled || busy
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      onPress={onPress}
      disabled={off}
      android_ripple={{ color: c.ripple }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: k.bg, borderColor: k.border ?? 'transparent', opacity: off ? 0.5 : pressed ? 0.88 : 1 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={k.fg} /> : icon ? <Icon name={icon} size={20} color={k.fg} /> : null}
      <Txt v="title" color={k.fg}>
        {children}
      </Txt>
    </Pressable>
  )
}

/** Boutons segmentés Material : un choix parmi deux à quatre, coché quand il est actif. */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
  label: string
}) {
  const { c } = useTheme()
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.segmented, { borderColor: c.line }]}>
      {options.map((o, i) => {
        const on = o.value === value
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => !on && onChange(o.value)}
            android_ripple={{ color: c.ripple }}
            style={[
              styles.segment,
              i > 0 && { borderLeftWidth: 1, borderLeftColor: c.line },
              on && { backgroundColor: c.selected },
            ]}
          >
            {on && <Icon name="check" size={16} color={c.ink} />}
            <Txt v="label" color={on ? c.ink : c.ink2}>
              {o.label}
            </Txt>
          </Pressable>
        )
      })}
    </View>
  )
}

/** Ligne de liste Material : titre, détail, valeur à droite ; touchable quand elle mène ailleurs. */
export function Row({
  title,
  detail,
  value,
  valueDetail,
  leading,
  onPress,
  chevron,
  titleColor,
}: {
  title: ReactNode
  detail?: ReactNode
  value?: ReactNode
  valueDetail?: ReactNode
  leading?: ReactNode
  onPress?: () => void
  chevron?: boolean
  titleColor?: string
}) {
  const { c } = useTheme()
  const body = (
    <>
      {leading}
      <View style={styles.rowMain}>
        {typeof title === 'string' ? <Txt v="title" color={titleColor}>{title}</Txt> : title}
        {detail !== undefined &&
          (typeof detail === 'string' ? (
            <Txt v="bodySm" color={c.ink2}>
              {detail}
            </Txt>
          ) : (
            detail
          ))}
      </View>
      {(value !== undefined || valueDetail !== undefined) && (
        <View style={styles.rowValue}>
          {typeof value === 'string' ? (
            <Txt v="title" tabular>
              {value}
            </Txt>
          ) : (
            value
          )}
          {typeof valueDetail === 'string' ? (
            <Txt v="bodySm" color={c.ink2} tabular>
              {valueDetail}
            </Txt>
          ) : (
            valueDetail
          )}
        </View>
      )}
      {chevron && <Icon name="chevron_right" size={22} color={c.ink3} />}
    </>
  )
  if (!onPress) return <View style={styles.row}>{body}</View>
  return (
    <Pressable onPress={onPress} android_ripple={{ color: c.ripple }} accessibilityRole="button" style={styles.row}>
      {body}
    </Pressable>
  )
}

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  const { c } = useTheme()
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Txt v="caps" color={c.ink2} accessibilityRole="header">
          {title}
        </Txt>
        {aside}
      </View>
      {children}
    </View>
  )
}

/** Ce qui empêche de se fier à l'écran : terminal en panne, données anciennes, mauvais compte. */
export function Banner({ items }: { items: string[] }) {
  const { c } = useTheme()
  if (items.length === 0) return null
  return (
    <View accessibilityRole="alert" style={[styles.banner, { backgroundColor: c.surface, borderColor: c.loss }]}>
      <Icon name="warning" size={20} color={c.loss} />
      <View style={{ flex: 1, gap: 4 }}>
        {items.map((t) => (
          <Txt key={t} v="bodySm">
            {t}
          </Txt>
        ))}
      </View>
    </View>
  )
}

export function Skeleton({ height, width = '100%', radius = 12 }: { height: number; width?: ViewStyle['width']; radius?: number }) {
  const { c } = useTheme()
  return <View style={{ height, width, borderRadius: radius, backgroundColor: c.surface }} />
}

/** Barre du haut des onglets : titre en lettres de tableau d'affichage, action à droite. */
export function AppBar({ title, right }: { title: string; right?: ReactNode }) {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.appBar, { paddingTop: insets.top, backgroundColor: c.bg }]}>
      <Txt v="brand" accessibilityRole="header" style={{ flexShrink: 1 }} numberOfLines={1}>
        {title}
      </Txt>
      {right}
    </View>
  )
}

const styles = StyleSheet.create({
  tabular: { fontVariant: ['tabular-nums'] },
  card: { borderRadius: 24, overflow: 'hidden' },
  button: {
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    overflow: 'hidden',
  },
  segmented: { flexDirection: 'row', borderWidth: 1, borderRadius: 20, overflow: 'hidden', height: 40 },
  segment: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingHorizontal: 16, paddingVertical: 10 },
  rowMain: { flex: 1, minWidth: 0, gap: 2 },
  rowValue: { alignItems: 'flex-end', gap: 2 },
  section: { marginTop: 28 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 10 },
  banner: { flexDirection: 'row', gap: 12, marginHorizontal: 16, marginBottom: 12, padding: 14, borderRadius: 16, borderWidth: 1 },
  appBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, minHeight: 64 },
})
