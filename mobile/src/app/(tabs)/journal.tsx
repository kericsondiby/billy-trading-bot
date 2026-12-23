import { useMemo } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { AppBar, Skeleton, Txt } from '@/components/ui'
import { useStatus } from '@/lib/status'
import { useTheme } from '@/lib/theme'

/** « 14:39:59 · [Risque] message » → heure, étiquette éventuelle, message, échec ou non. */
function parse(line: string) {
  const [time, ...rest] = line.split(' · ')
  let msg = rest.join(' · ')
  let tag: string | null = null
  const m = msg.match(/^\[(Risque|SYSTÈME)\]\s*/)
  if (m) {
    tag = m[1] === 'SYSTÈME' ? 'Système' : 'Risque'
    msg = msg.slice(m[0].length)
  }
  const failed = /^(Échec|Le terminal MT5 est sur|.*refusé)/.test(msg)
  return { time: time.slice(0, 5), tag, msg, failed }
}

/** Le fil du match : chaque décision de Billy et sa raison, la plus récente en haut. */
export default function Journal() {
  const { c } = useTheme()
  const logs = useStatus((s) => s.snap?.recent_logs)
  const lines = useMemo(() => (logs ? [...logs].reverse().map(parse) : null), [logs])

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <AppBar
        title="JOURNAL"
        right={
          <Txt v="bodySm" color={c.ink2}>
            Heures UTC
          </Txt>
        }
      />
      {!lines ? (
        <View style={{ padding: 16, gap: 10 }}>
          <Skeleton height={56} />
          <Skeleton height={56} />
        </View>
      ) : (
        <FlatList
          data={lines}
          keyExtractor={(l, i) => `${i}${l.time}`}
          contentContainerStyle={{ paddingBottom: 24 }}
          ListEmptyComponent={
            <Txt v="body" color={c.ink2} style={{ padding: 20 }}>
              Aucune activité pour l’instant.
            </Txt>
          }
          renderItem={({ item, index }) => (
            <View style={[styles.line, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
              <Txt v="clock" color={c.ink2} tabular style={styles.time}>
                {item.time}
              </Txt>
              <View style={{ flex: 1, gap: 4 }}>
                {item.tag && (
                  <View style={[styles.tag, { backgroundColor: item.tag === 'Risque' ? c.friendly : c.surfaceHi }]}>
                    <Txt v="caps" color={item.tag === 'Risque' ? c.onFriendly : c.ink2} style={{ fontSize: 10 }}>
                      {item.tag}
                    </Txt>
                  </View>
                )}
                <Txt v="bodySm" color={item.failed ? c.loss : c.ink}>
                  {item.msg}
                </Txt>
              </View>
            </View>
          )}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', gap: 14, paddingHorizontal: 20, paddingVertical: 12 },
  time: { width: 46 },
  tag: { alignSelf: 'flex-start', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
})
