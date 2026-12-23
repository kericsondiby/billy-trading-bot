import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { MatchCard, PreMatchCard, SHORT_RULE } from '@/components/match'
import { ModeChip } from '@/components/mode-chip'
import { LiveDot } from '@/components/rolling'
import { ModeSheet, PositionSheet, SessionSheet } from '@/components/sheets'
import { AppBar, Banner, Section, Skeleton, Txt } from '@/components/ui'
import { useDeals, useNow } from '@/lib/data'
import { countdown, hhmm, signedMoney } from '@/lib/format'
import { useStatus } from '@/lib/status'
import { tone, useTheme } from '@/lib/theme'
import type { Position, Sleeve } from '@/lib/types'

function Fixture({ s, live, paper, onPress, now }: { s: Sleeve; live: boolean; paper: boolean; onPress: () => void; now: number }) {
  const { c } = useTheme()
  const tint = paper ? c.ink2 : c.live
  return (
    <Pressable onPress={onPress} android_ripple={{ color: c.ripple }} accessibilityRole="button" style={styles.fixture}>
      <View style={styles.fixtureTime}>
        {live ? (
          <View style={styles.liveTag}>
            <LiveDot color={tint} />
            <Txt v="caps" color={tint} style={{ fontSize: 11 }}>
              {paper ? 'Amical' : 'Direct'}
            </Txt>
          </View>
        ) : (
          <Txt v="board" tabular>
            {s.next ? hhmm(s.next) : '—'}
          </Txt>
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt v="title">{s.name}</Txt>
        <Txt v="bodySm" color={c.ink2} numberOfLines={2}>
          {s.today ? s.today.charAt(0).toUpperCase() + s.today.slice(1) : SHORT_RULE[s.name]}
        </Txt>
      </View>
      <Txt v="bodySm" color={live ? tint : c.ink2} tabular>
        {live ? 'En cours' : s.next ? countdown(s.next, now) : ''}
      </Txt>
    </Pressable>
  )
}

export default function Direct() {
  const { c } = useTheme()
  const snap = useStatus((s) => s.snap)
  const at = useStatus((s) => s.at)
  const failing = useStatus((s) => s.failing)
  const deals = useDeals((s) => s.deals)
  const now = useNow(5_000)
  const [mode, setMode] = useState(false)
  const [position, setPosition] = useState<Position | null>(null)
  const [session, setSession] = useState<Sleeve | null>(null)

  const alerts: string[] = []
  if (failing && at !== null && now - at > 12_000) alerts.push(`Billy ne répond pas : données de ${hhmm(at)}.`)
  if (snap && snap.mt5 !== 'ok' && snap.mt5 !== 'démarrage')
    alerts.push(`Terminal MT5 injoignable (${snap.mt5.replace(/^erreur : /, '')}). Billy réessaie toutes les 10 s.`)
  if (snap?.account && snap.active_account && snap.account.login !== snap.active_account)
    alerts.push(`Le terminal MT5 est sur le compte n° ${snap.account.login}, pas sur le compte actif n° ${snap.active_account}.`)
  if (snap?.risk_state.blocked) alerts.push(`Coupe-circuit : ${snap.risk_state.blocked}.`)

  const positions = snap?.open_positions ?? []
  const upcoming = (snap?.sleeves ?? [])
    .filter((s): s is Sleeve & { next: string } => !!s.next)
    .sort((a, b) => a.next.localeCompare(b.next))[0]
  const mine = (deals ?? []).filter((d) => d.paper === !snap?.active).slice(0, 4)

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <AppBar title="BILLY" right={<ModeChip onPress={() => setMode(true)} />} />
      <ScrollView contentContainerStyle={{ paddingBottom: 28 }}>
        <Banner items={alerts} />
        <View style={styles.cards}>
          {!snap ? (
            <Skeleton height={380} radius={24} />
          ) : positions.length > 0 ? (
            positions.map((p) => <MatchCard key={`${p.paper ? 'p' : 'r'}${p.ticket}`} p={p} onPress={() => setPosition(p)} />)
          ) : (
            <PreMatchCard
              sleeve={upcoming}
              levels={snap.levels ?? []}
              price={snap.minute_bar?.close}
              marketOpen={snap.market_open}
              idle={
                snap.scalp?.mode === 'pure'
                  ? 'Scalping pur : Billy guette les écarts à la moyenne, de 07:00 à 20:00 UTC'
                  : snap.scalp?.mode === 'agressif'
                    ? 'Scalping agressif : contre-pied de la bougie de 1 minute précédente, 24 h/24 (5 positions au plus, sortie dès 5 pips, stop à 20 pips sur l’or, 100 sur le BTC)'
                    : undefined
              }
              onPress={() => upcoming && setSession(upcoming)}
            />
          )}
        </View>

        <Section title="Programme du jour">
          <View style={[styles.group, { backgroundColor: c.surface }]}>
            {snap
              ? snap.sleeves.map((s, i) => (
                  <View key={s.name} style={i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }}>
                    <Fixture
                      s={s}
                      live={positions.some((p) => p.sleeve === s.name)}
                      paper={positions.some((p) => p.sleeve === s.name && p.paper)}
                      onPress={() => setSession(s)} now={now} />
                  </View>
                ))
              : <Skeleton height={200} radius={0} />}
          </View>
        </Section>

        {mine.length > 0 && (
          <Section
            title={snap?.active ? 'Derniers résultats' : 'Derniers résultats papier'}
            aside={
              <Pressable onPress={() => router.navigate('/resultats')} hitSlop={12} accessibilityRole="link">
                <Txt v="label" color={c.ink}>
                  Tout voir
                </Txt>
              </Pressable>
            }
          >
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.results}>
              {mine.map((d) => (
                <View key={`${d.paper ? 'p' : 'r'}${d.ticket}`} style={[styles.result, { backgroundColor: c.surface }]}>
                  <Txt v="label" color={c.ink2}>
                    {d.sleeve} · {hhmm(d.time)}
                  </Txt>
                  <Txt v="board" color={tone(c, d.profit)} tabular>
                    {signedMoney(d.profit)}
                  </Txt>
                </View>
              ))}
            </ScrollView>
          </Section>
        )}

        <Txt v="bodySm" color={c.ink3} style={styles.footer}>
          {at ? `Mis à jour à ${new Date(at).toLocaleTimeString('fr-FR')}` : 'Connexion à Billy…'} · heures de ton téléphone
        </Txt>
      </ScrollView>
      <ModeSheet open={mode} onClose={() => setMode(false)} />
      <PositionSheet p={position} onClose={() => setPosition(null)} />
      <SessionSheet s={session} onClose={() => setSession(null)} />
    </View>
  )
}

const styles = StyleSheet.create({
  cards: { paddingHorizontal: 16, gap: 12 },
  group: { marginHorizontal: 16, borderRadius: 20, overflow: 'hidden' },
  fixture: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 14, minHeight: 64 },
  fixtureTime: { width: 62 },
  liveTag: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  results: { paddingHorizontal: 16, gap: 10 },
  result: { borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, gap: 2, minWidth: 120 },
  footer: { paddingHorizontal: 20, paddingTop: 24 },
})
