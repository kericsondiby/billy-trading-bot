import Constants from 'expo-constants'
import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { useState, type ReactNode } from 'react'
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native'
import { ModeChip } from '@/components/mode-chip'
import { Sheet } from '@/components/sheet'
import { CloseAllSheet, ModeSheet } from '@/components/sheets'
import { AppBar, Button, Icon, Row, Section, Segmented, Txt } from '@/components/ui'
import { api, site } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { confirmIdentity } from '@/lib/confirm'
import { money, num, signedMoney } from '@/lib/format'
import { usePrefs, type ThemeChoice } from '@/lib/prefs'
import { useStatus } from '@/lib/status'
import { useTheme } from '@/lib/theme'
import type { Instance, ScalpMode } from '@/lib/types'

// ¼ à 10× le gain visé du plan (choix de l'utilisateur, 15/10). Monter se confirme ; descendre est immédiat.
const LEVELS = [0.25, 0.5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
const levelLabel = (v: number) => `× ${String(v).replace('.', ',')}`
// Petit compte : 0,01 lot par niveau, ¼ et ½ compris à 0,01 (même règle que lot_floor du moteur)
const lotAt = (v: number) => Math.max(1, Math.round(v)) / 100

const SCALP_MODES: readonly { value: ScalpMode; label: string; detail: string }[] = [
  { value: 'off', label: 'Éteint', detail: 'Billy classique : Asie, Londres et New York' },
  { value: 'combine', label: 'Combiné', detail: 'Asie, Londres et New York, plus le scalping' },
  { value: 'pure', label: 'Pur', detail: 'Uniquement le scalping : plus d’entrée sur les trois sessions' },
  {
    value: 'agressif',
    label: 'Agressif',
    detail: 'Contre-pied de la bougie de 1 minute précédente (la dernière terminée), positions ouvertes les unes à la suite des autres, achats et ventes en même temps (5 au plus) ; fermeture dès 5 pips de gain, pas de limite de durée ; stop à 20 pips sur l’or, 100 pips sur le BTC ; 0,01 lot par tranche de 10 $ de capital, 0,08 au plus',
  },
]

const INSTANCES: readonly { value: Instance; label: string }[] = [
  { value: 'XAUUSD', label: 'Or' },
  { value: 'BTCUSD', label: 'Bitcoin' },
]

const SCALP_TITLE: Record<ScalpMode, string> = {
  off: '',
  combine: 'Activer le scalping combiné',
  pure: 'Activer le scalping pur',
  agressif: 'Activer le scalping agressif',
}

const THEMES: readonly { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'Système' },
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
]

function Group({ children }: { children: ReactNode }) {
  const { c } = useTheme()
  return <View style={[styles.group, { backgroundColor: c.surface }]}>{children}</View>
}

function StepButton({ icon, label, onPress, disabled }: { icon: 'remove' | 'add'; label: string; onPress: () => void; disabled: boolean }) {
  const { c } = useTheme()
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      android_ripple={{ color: c.ripple, borderless: true }}
      style={[styles.step, { borderColor: c.line, opacity: disabled ? 0.35 : 1 }]}
    >
      <Icon name={icon} size={22} color={c.ink} />
    </Pressable>
  )
}

/** Monter le niveau de risque engage de l'argent : la feuille chiffre l'effet, l'empreinte confirme. */
function RaiseSheet({ to, onClose, onConfirm }: { to: number | null; onClose: () => void; onConfirm: (v: number) => void }) {
  const { c } = useTheme()
  const snap = useStatus((s) => s.snap)
  const base = snap && snap.sleeves[0] ? snap.sleeves[0].gain_pct / (snap.risk_level || 1) : 1
  const target = to === null ? 0 : base * to
  const floor = snap?.lot_floor
  const atr = snap?.day?.atr
  return (
    <Sheet open={to !== null} onClose={onClose} title={to === null ? '' : `Passer à ${levelLabel(to)} ?`}>
      {to !== null && (
        <>
          <Txt v="body" color={c.ink2}>
            {!floor
              ? `Chaque objectif viserait ${num(target)} % du solde (environ ${money(((snap?.balance ?? 0) * target) / 100)}) : Billy calcule ses lots pour ça, et une perte au stop grossit dans la même proportion.`
              : lotAt(to) === floor
                ? `Sur ce petit compte, Billy reste à ${num(floor)} lot par signal : ce niveau ne change rien tant que le plan donne moins.`
                : `Billy prendrait au moins ${num(lotAt(to))} lot par signal au lieu de ${num(floor)} : chaque gain et chaque perte au stop grossit dans la même proportion.`}
          </Txt>
          {to > 1 && (
            <Txt v="bodySm" color={c.loss}>
              {!floor
                ? 'Backtest du plan : pire baisse du compte −42 % à × 2, −57 % à × 3. Au-delà, le risque de vider le compte devient réel.'
                : atr
                  ? `À ${num(lotAt(to))} lot, un stop Asie (1 ATR) coûterait environ ${money(lotAt(to) * 100 * atr)}, pour un solde de ${money(snap?.balance ?? 0)}.`
                  : 'Un seul stop peut alors vider le compte.'}
            </Txt>
          )}
          <View style={{ gap: 8 }}>
            <Button tone="live" icon="fingerprint" onPress={() => onConfirm(to)}>
              {`Passer à ${levelLabel(to)}`}
            </Button>
            <Button tone="quiet" onPress={onClose}>
              Annuler
            </Button>
          </View>
        </>
      )}
    </Sheet>
  )
}

function Divider() {
  const { c } = useTheme()
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line, marginLeft: 16 }} />
}

export default function Reglages() {
  const { c } = useTheme()
  const snap = useStatus((s) => s.snap)
  const patch = useStatus((s) => s.patch)
  const prefs = usePrefs()
  const signOut = useAuth((s) => s.signOut)
  const [mode, setMode] = useState(false)
  const [closing, setClosing] = useState(false)
  const [riskError, setRiskError] = useState<string | null>(null)
  const [raiseTo, setRaiseTo] = useState<number | null>(null)
  const positions = snap?.open_positions ?? []
  const account = snap?.account
  const latent = positions.reduce((s, p) => s + p.profit, 0)

  const changeRisk = async (level: number) => {
    const previous = snap?.risk_level ?? 1
    void Haptics.selectionAsync()
    patch({ risk_level: level })
    setRiskError(null)
    try {
      const res = await api.risk(level)
      if (typeof res.risk === 'number') patch({ risk_level: res.risk })
    } catch {
      patch({ risk_level: previous })
      setRiskError('Le niveau n’a pas changé : Billy ne répond pas.')
    }
  }

  // Bouton « Algo Trading » du terminal MT5 : sans lui, le terminal refuse les ordres de Billy (armement refusé)
  const changeAlgo = async (enable: boolean) => {
    if (enable && !(await confirmIdentity('Activer Algo Trading'))) return
    void Haptics.selectionAsync()
    const previous = snap?.algo_trading
    patch({ algo_trading: enable })
    setRiskError(null)
    try {
      const res = await api.algoTrading(enable)
      patch({ algo_trading: res.algo_trading })
    } catch (err) {
      patch({ algo_trading: previous })
      setRiskError(err instanceof Error && err.message ? err.message : 'Algo Trading n’a pas changé : Billy ne répond pas.')
    }
  }

  const changeScalp = async (next: ScalpMode) => {
    if (next !== 'off' && !(await confirmIdentity(SCALP_TITLE[next]))) return
    void Haptics.selectionAsync()
    const previous = snap?.scalp
    if (previous) patch({ scalp: { ...previous, mode: next } })
    setRiskError(null)
    try {
      await api.scalp(next)
    } catch {
      if (previous) patch({ scalp: previous })
      setRiskError('Le scalping n’a pas changé : Billy ne répond pas.')
    }
  }

  // Chaque instance a son site et sa session : on repart de zéro, la connexion est redemandée si besoin.
  const switchInstance = (instance: Instance) => {
    if (instance === prefs.instance) return
    void Haptics.selectionAsync()
    prefs.set({ instance })
    useStatus.setState({ snap: null })
    void useAuth.getState().boot()
  }

  const level = snap?.risk_level ?? 1
  const index = LEVELS.reduce((best, v, i) => (Math.abs(v - level) < Math.abs(LEVELS[best] - level) ? i : best), 0)
  const gain = snap?.sleeves[0]?.gain_pct

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <AppBar title="RÉGLAGES" />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <Section title="Pilotage">
          <Group>
            <View style={styles.block}>
              <Txt v="title" style={{ marginBottom: 10 }}>
                Billy
              </Txt>
              <Segmented label="Instance de Billy" options={INSTANCES} value={prefs.instance} onChange={(i) => switchInstance(i)} />
            </View>
            <Divider />
            <Row
              title="Mode"
              detail={snap?.active ? 'Ordres réels sur le compte MT5' : 'Matchs amicaux sur papier, aucun ordre'}
              value={<ModeChip onPress={() => setMode(true)} />}
              onPress={() => setMode(true)}
            />
            <Divider />
            <Row
              title="Algo Trading"
              detail={
                snap?.algo_trading == null
                  ? 'État du terminal MT5 pas encore lu'
                  : snap.algo_trading
                    ? 'Le terminal MT5 accepte les ordres de Billy'
                    : 'Éteint : le terminal MT5 refuse les ordres de Billy'
              }
              value={
                <Switch
                  value={snap?.algo_trading ?? false}
                  disabled={snap?.algo_trading == null}
                  onValueChange={(v) => void changeAlgo(v)}
                  trackColor={{ false: c.line, true: c.live }}
                  thumbColor={c.onLive}
                  accessibilityLabel="Algo Trading du terminal MT5"
                />
              }
            />
            <Divider />
            <View style={[styles.block, styles.riskRow]}>
              <View style={{ flex: 1 }}>
                <Txt v="title">Niveau de risque</Txt>
                <Txt v="bodySm" color={c.ink2}>
                  {snap?.lot_floor
                    ? `Au moins ${num(snap.lot_floor)} lot par signal (0,01 par niveau)`
                    : gain !== undefined
                      ? `Gain visé : ${num(gain)} % du solde par objectif`
                      : 'Multiplicateur du gain visé par le plan'}
                </Txt>
              </View>
              <View style={styles.stepper}>
                <StepButton icon="remove" label="Baisser le niveau de risque" disabled={index === 0} onPress={() => void changeRisk(LEVELS[index - 1])} />
                <Txt v="board" tabular style={styles.level} accessibilityLiveRegion="polite">
                  {levelLabel(level)}
                </Txt>
                <StepButton icon="add" label="Monter le niveau de risque" disabled={index === LEVELS.length - 1} onPress={() => setRaiseTo(LEVELS[index + 1])} />
              </View>
            </View>
            <View style={{ paddingHorizontal: 16 }}>
              {riskError && (
                <Txt v="bodySm" color={c.loss} accessibilityRole="alert" style={{ marginTop: 8 }}>
                  {riskError}
                </Txt>
              )}
            </View>
            {snap?.scalp && (
              <>
                <Divider />
                <View style={styles.block}>
                  <Txt v="title">Scalping</Txt>
                  <Txt v="bodySm" color={c.ink2} style={{ marginBottom: 10 }}>
                    {SCALP_MODES.find((m) => m.value === snap.scalp?.mode)?.detail}
                  </Txt>
                  <Segmented label="Mode de scalping" options={SCALP_MODES} value={snap.scalp.mode} onChange={(m) => void changeScalp(m)} />
                  <Txt v="bodySm" color={c.ink2} style={{ marginTop: 10 }}>
                    {`${num(snap.scalp.lot ?? 0.01)} lot par trade (${snap.scalp.mode === 'agressif' ? '0,01 par tranche de 10 $ de capital, 0,08 au plus' : '0,01 par niveau de risque'}), ${snap.scalp.mode === 'agressif' ? 'jusqu’à 5 positions' : `${snap.scalp.max_day} trades max par jour`} · aujourd’hui ${snap.scalp.today.trades} trade(s), ${signedMoney(snap.scalp.today.pnl)}`}
                  </Txt>
                  {snap.scalp.mode !== 'off' && (
                    <Txt v="bodySm" color={c.loss} style={{ marginTop: 4 }}>
                      {snap.scalp.mode === 'agressif'
                        ? 'Backtest perdant : environ −1 700 $ par an à 0,01 lot (or)'
                        : 'Backtest perdant : −0,13 à −0,17 R par trade'}
                    </Txt>
                  )}
                </View>
              </>
            )}
            <Divider />
            <Row
              title="Tout clôturer"
              titleColor={positions.length ? c.loss : c.ink3}
              detail={positions.length ? `Ferme au marché, résultat latent ${signedMoney(latent)}` : 'Aucune position ouverte'}
              onPress={positions.length ? () => setClosing(true) : undefined}
            />
          </Group>
        </Section>

        <Section title="Compte MT5">
          <Group>
            <Row
              title={account ? `${account.demo ? 'Démo' : 'Réel'} n° ${account.login}` : 'Compte du terminal'}
              detail={account ? `${account.server} · levier 1:${account.leverage}` : 'En attente du terminal MT5'}
              value={
                <Txt v="label" color={c.ink2}>
                  Gérer
                </Txt>
              }
              onPress={() => router.push('/comptes')}
              chevron
            />
          </Group>
        </Section>

        <Section title="Application">
          <Group>
            <View style={styles.block}>
              <Txt v="title" style={{ marginBottom: 10 }}>
                Thème
              </Txt>
              <Segmented label="Thème" options={THEMES} value={prefs.theme} onChange={(theme) => prefs.set({ theme })} />
            </View>
            <Divider />
            <Row
              title="Empreinte avant de jouer l’argent"
              detail="Armer, tout clôturer, changer de compte"
              value={
                <Switch
                  value={prefs.biometric}
                  onValueChange={(biometric) => prefs.set({ biometric })}
                  trackColor={{ false: c.line, true: c.live }}
                  thumbColor={c.onLive}
                  accessibilityLabel="Empreinte avant de jouer l’argent"
                />
              }
            />
            <Divider />
            <Row title="Plan de trading" detail="Les règles que Billy applique" onPress={() => void WebBrowser.openBrowserAsync(`${site()}/plan`)} chevron />
            <Divider />
            <Row title="Console complète" detail="L’interface ordinateur, dans le navigateur" onPress={() => void WebBrowser.openBrowserAsync(site())} chevron />
            <Divider />
            <Row title="Se déconnecter" titleColor={c.loss} detail="Efface les identifiants de ce téléphone" onPress={() => void signOut()} />
          </Group>
        </Section>

        <Txt v="bodySm" color={c.ink3} style={styles.footer}>
          Billy {Constants.expoConfig?.version} · état relu toutes les 3 s · les notifications restent sur Telegram
        </Txt>
      </ScrollView>
      <ModeSheet open={mode} onClose={() => setMode(false)} />
      <CloseAllSheet open={closing} onClose={() => setClosing(false)} />
      <RaiseSheet
        to={raiseTo}
        onClose={() => setRaiseTo(null)}
        onConfirm={(v) => {
          void confirmIdentity(`Passer à ${levelLabel(v)}`).then((ok) => {
            if (!ok) return
            setRaiseTo(null)
            void changeRisk(v)
          })
        }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  group: { marginHorizontal: 16, borderRadius: 20, overflow: 'hidden' },
  block: { paddingHorizontal: 16, paddingVertical: 14 },
  riskRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  step: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  level: { minWidth: 58, textAlign: 'center' },
  footer: { paddingHorizontal: 20, paddingTop: 24 },
})
