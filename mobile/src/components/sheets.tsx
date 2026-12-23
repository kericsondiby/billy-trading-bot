import * as Haptics from 'expo-haptics'
import { useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { api, ApiError } from '@/lib/api'
import { confirmIdentity } from '@/lib/confirm'
import { useNow } from '@/lib/data'
import { countdown, hhmm, lots, num, SIDE, signedMoney, signedNum } from '@/lib/format'
import { NONE, useStatus } from '@/lib/status'
import { tone, useTheme } from '@/lib/theme'
import type { Position, Sleeve } from '@/lib/types'
import { Sheet } from './sheet'
import { Button, Txt } from './ui'

const failed = (err: unknown) => (err instanceof ApiError ? err.message : 'La demande n’a pas atteint Billy. Réessaie.')

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  const { c } = useTheme()
  return (
    <View style={[styles.fact, { borderBottomColor: c.line }]}>
      <Txt v="body" color={c.ink2}>
        {label}
      </Txt>
      {typeof children === 'string' ? (
        <Txt v="body" tabular style={styles.factValue}>
          {children}
        </Txt>
      ) : (
        children
      )}
    </View>
  )
}

function ErrorText({ children }: { children: string | null }) {
  const { c } = useTheme()
  if (!children) return null
  return (
    <Txt v="bodySm" color={c.loss} accessibilityRole="alert">
      {children}
    </Txt>
  )
}

/** Armer ou passer en observation. Armer engage de l'argent : la feuille nomme le compte, l'empreinte confirme. */
export function ModeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { c } = useTheme()
  const snap = useStatus((s) => s.snap)
  const patch = useStatus((s) => s.patch)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const active = snap?.active ?? false
  const account = snap?.account
  const gain = snap?.sleeves[0]?.gain_pct
  const floor = snap?.lot_floor
  const where = account ? `le compte ${account.demo ? 'démo' : 'RÉEL'} n° ${account.login} (${account.server})` : 'le compte du terminal MT5'

  const close = () => {
    setError(null)
    onClose()
  }
  const run = async () => {
    setError(null)
    if (!active && !(await confirmIdentity('Armer Billy'))) return
    setBusy(true)
    try {
      const res = await api.toggle()
      patch({ active: res.active })
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      onClose()
    } catch (err) {
      setError(failed(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet open={open} onClose={close} title={active ? 'Passer en observation ?' : 'Armer Billy ?'}>
      <Txt v="body" color={c.ink2}>
        {active
          ? 'Billy n’ouvrira plus de position réelle : il jouera ses matchs en amical, sur son capital papier. Les positions déjà ouvertes restent gérées jusqu’à leur sortie.'
          : `Billy passera de vrais ordres sur ${where}${floor ? `, à ${num(floor)} lot au moins par signal` : gain !== undefined ? `, avec un gain visé de ${num(gain)} % du solde par objectif` : ''}. Tu pourras repasser en observation à tout moment.`}
      </Txt>
      <ErrorText>{error}</ErrorText>
      <View style={styles.actions}>
        <Button tone={active ? 'primary' : 'live'} icon={active ? undefined : 'fingerprint'} busy={busy} onPress={() => void run()}>
          {active ? 'Passer en observation' : 'Armer'}
        </Button>
        <Button tone="quiet" onPress={close} disabled={busy}>
          Annuler
        </Button>
      </View>
    </Sheet>
  )
}

export function CloseAllSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { c } = useTheme()
  const positions = useStatus((s) => s.snap?.open_positions ?? NONE)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const total = positions.reduce((s, p) => s + p.profit, 0)
  const n = positions.length
  const close = () => {
    setError(null)
    onClose()
  }
  const run = async () => {
    setError(null)
    if (!(await confirmIdentity('Tout clôturer'))) return
    setBusy(true)
    try {
      const res = await api.closeAll()
      if (res.status === 'success') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        onClose()
      } else setError(res.message ?? 'Le courtier a refusé la clôture.')
    } catch (err) {
      setError(failed(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet open={open} onClose={close} title="Tout clôturer ?">
      <Txt v="body" color={c.ink2}>
        {n} position{n > 1 ? 's' : ''} fermée{n > 1 ? 's' : ''} au prix du marché, résultat latent{' '}
        <Txt v="body" color={tone(c, total)} tabular>
          {signedMoney(total)}
        </Txt>
        . Billy reste dans son mode actuel.
      </Txt>
      <ErrorText>{error}</ErrorText>
      <View style={styles.actions}>
        <Button tone="danger" icon="fingerprint" busy={busy} disabled={n === 0} onPress={() => void run()}>
          {`Clôturer ${n} position${n > 1 ? 's' : ''}`}
        </Button>
        <Button tone="quiet" onPress={close} disabled={busy}>
          Annuler
        </Button>
      </View>
    </Sheet>
  )
}

export function PositionSheet({ p, onClose }: { p: Position | null; onClose: () => void }) {
  const { c } = useTheme()
  return (
    <Sheet open={p !== null} onClose={onClose} title={p ? `${SIDE[p.type]} ${lots(p.volume)} lot · ${p.sleeve}` : ''}>
      {p && (
        <>
          <Txt v="scoreSm" color={tone(c, p.profit)} tabular>
            {signedMoney(p.profit)}
          </Txt>
          <View>
            {p.open_time && <Fact label="Entrée">{`${num(p.open_price)} à ${hhmm(p.open_time)}`}</Fact>}
            {!p.open_time && <Fact label="Entrée">{num(p.open_price)}</Fact>}
            <Fact label="Stop">{p.sl !== null ? num(p.sl) : 'aucun'}</Fact>
            {p.sl !== null && p.sl_initial != null && Math.abs(p.sl - p.sl_initial) > 0.005 && <Fact label="Stop initial">{num(p.sl_initial)}</Fact>}
            <Fact label="Objectif">{p.tp ? num(p.tp) : 'aucun, sortie à l’heure'}</Fact>
            <Fact label="Sortie prévue">{hhmm(p.exit_at)}</Fact>
            <Fact label={p.paper ? 'Trade papier' : 'Ticket MT5'}>{p.paper ? `n° ${p.ticket}` : String(p.ticket)}</Fact>
          </View>
          <Txt v="bodySm" color={c.ink2}>
            {p.paper
              ? 'Match amical : Billy le simule sur son capital papier, aucun ordre n’est passé.'
              : 'Stop et objectif sont posés chez le courtier ; Billy déplace le stop selon la règle de la session.'}
          </Txt>
          <Button tone="tonal" onPress={onClose}>
            Fermer
          </Button>
        </>
      )}
    </Sheet>
  )
}

export function SessionSheet({ s, onClose }: { s: Sleeve | null; onClose: () => void }) {
  const { c } = useTheme()
  const levels = useStatus((st) => st.snap?.levels ?? NONE)
  const floor = useStatus((st) => st.snap?.lot_floor)
  const now = useNow(30_000)
  const mine = s ? levels.filter((l) => l.sleeve === s.name) : []
  return (
    <Sheet open={s !== null} onClose={onClose} title={s ? `Session ${s.name}` : ''}>
      {s && (
        <>
          <Txt v="body" color={c.ink2}>
            {s.rule}
          </Txt>
          <View>
            <Fact label="Aujourd’hui">
              <Txt v="body" style={styles.factValue}>
                {s.today ? s.today.charAt(0).toUpperCase() + s.today.slice(1) : 'En attente du signal'}
              </Txt>
            </Fact>
            {s.info && (
              <Fact label="Marché">
                <Txt v="body" style={styles.factValue}>
                  {s.info}
                </Txt>
              </Fact>
            )}
            {mine.map((l) => (
              <Fact key={`${l.side}${l.price}`} label={l.side > 0 ? 'Achat au-dessus de' : 'Vente en dessous de'}>
                {num(l.price)}
              </Fact>
            ))}
            {s.next && <Fact label="Prochaine fenêtre">{`${hhmm(s.next)}, ${countdown(s.next, now)}`}</Fact>}
            {floor ? (
              <Fact label="Lot par signal">{`au moins ${num(floor)}`}</Fact>
            ) : (
              <Fact label="Gain visé par objectif">{`${num(s.gain_pct)} % du solde`}</Fact>
            )}
            <Fact label="Trades">{`${s.trades} (${s.wins} gagnant${s.wins > 1 ? 's' : ''})`}</Fact>
            <Fact label="Résultat">
              <Txt v="body" color={tone(c, s.pnl)} tabular style={styles.factValue}>
                {`${signedMoney(s.pnl)} · ${signedNum(s.r_total)} R`}
              </Txt>
            </Fact>
          </View>
          <Button tone="tonal" onPress={onClose}>
            Fermer
          </Button>
        </>
      )}
    </Sheet>
  )
}

const styles = StyleSheet.create({
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  factValue: { flexShrink: 1, textAlign: 'right' },
  actions: { gap: 8, marginTop: 6 },
})
