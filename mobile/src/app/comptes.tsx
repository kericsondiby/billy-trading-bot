import * as Haptics from 'expo-haptics'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Sheet } from '@/components/sheet'
import { Fact } from '@/components/sheets'
import { Button, Icon, Row, Skeleton, Txt } from '@/components/ui'
import { api, ApiError } from '@/lib/api'
import { confirmIdentity } from '@/lib/confirm'
import { money } from '@/lib/format'
import { F, useTheme } from '@/lib/theme'
import type { AccountsResponse, MtAccount } from '@/lib/types'

const failed = (err: unknown) => (err instanceof ApiError ? err.message : 'La demande n’a pas atteint Billy. Réessaie.')
const kind = (a: MtAccount) => (a.demo === null ? 'jamais connecté' : a.demo ? 'démo' : 'réel')

function AccountSheet({
  a,
  isActive,
  onTerminal,
  onClose,
  onChange,
  onPassword,
}: {
  a: MtAccount | null
  isActive: boolean
  onTerminal: boolean
  onClose: () => void
  onChange: (d: AccountsResponse) => void
  onPassword: (a: MtAccount) => void
}) {
  const { c } = useTheme()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const real = a?.demo === false
  const resume = isActive && !onTerminal
  const close = () => {
    setError(null)
    onClose()
  }
  const run = async (action: () => Promise<AccountsResponse>, guard?: string) => {
    setError(null)
    if (guard && !(await confirmIdentity(guard))) return
    setBusy(true)
    try {
      onChange(await action())
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      onClose()
    } catch (err) {
      setError(failed(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet open={a !== null} onClose={close} title={a ? a.label || `Compte n° ${a.login}` : ''}>
      {a && (
        <>
          <View>
            <Fact label="Numéro">{String(a.login)}</Fact>
            <Fact label="Serveur">{a.server}</Fact>
            <Fact label="Type">{kind(a)}</Fact>
            <Fact label="Dernier solde vu">{a.balance === null ? '—' : money(a.balance)}</Fact>
            <Fact label="Mot de passe">{a.has_password ? 'enregistré, chiffré' : 'non enregistré'}</Fact>
          </View>
          {(!isActive || resume) && (
            <Txt v="body" color={c.ink2}>
              {resume
                ? 'Ramène le terminal MT5 sur ce compte, le compte actif de Billy.'
                : `Billy passera sur ce compte${real ? ' RÉEL' : ''} et repassera en observation : il faudra le réarmer pour y trader. Refusé tant qu’une position de Billy est ouverte.`}
            </Txt>
          )}
          {error && (
            <Txt v="bodySm" color={c.loss} accessibilityRole="alert">
              {error}
            </Txt>
          )}
          <View style={{ gap: 8 }}>
            {(!isActive || resume) && (
              <Button
                tone={real ? 'live' : 'primary'}
                icon="fingerprint"
                busy={busy}
                onPress={() => void run(() => api.activateAccount(a.login), 'Changer de compte')}
              >
                {resume ? 'Reprendre ce compte' : 'Activer ce compte'}
              </Button>
            )}
            <Button tone="tonal" icon="key" disabled={busy} onPress={() => onPassword(a)}>
              {a.has_password ? 'Changer le mot de passe' : 'Enregistrer le mot de passe'}
            </Button>
            {!isActive && (
              <Button tone="danger" disabled={busy} onPress={() => void run(() => api.removeAccount(a.login))}>
                Retirer de la liste
              </Button>
            )}
            <Button tone="quiet" disabled={busy} onPress={close}>
              Fermer
            </Button>
          </View>
        </>
      )}
    </Sheet>
  )
}

function Input(props: React.ComponentProps<typeof TextInput> & { label: string; id: string }) {
  const { c } = useTheme()
  const { label, id, style, ...rest } = props
  return (
    <View style={{ gap: 6 }}>
      <Txt v="label" color={c.ink2} nativeID={id}>
        {label}
      </Txt>
      <TextInput
        accessibilityLabelledBy={id}
        autoCapitalize="none"
        autoCorrect={false}
        selectionColor={c.live}
        placeholderTextColor={c.ink3}
        style={[styles.input, { color: c.ink, borderColor: c.line, backgroundColor: c.surface, fontFamily: F.regular }, style]}
        {...rest}
      />
    </View>
  )
}

/** Ajout d'un compte, ou mot de passe d'un compte déjà là (« prefill ») : numéro et serveur sont alors fixés. */
function AddSheet({
  open,
  prefill,
  onClose,
  onChange,
}: {
  open: boolean
  prefill: MtAccount | null
  onClose: () => void
  onChange: (d: AccountsResponse) => void
}) {
  const { c } = useTheme()
  const [login, setLogin] = useState('')
  const [server, setServer] = useState('')
  const [label, setLabel] = useState('')
  const [password, setPassword] = useState('')
  const [seen, setSeen] = useState<MtAccount | null>(null)
  if (prefill !== seen) {
    // la feuille s'ouvre sur un compte existant : ses champs sont repris
    setSeen(prefill)
    setLogin(prefill ? String(prefill.login) : '')
    setServer(prefill?.server ?? '')
    setLabel(prefill?.label ?? '')
    setPassword('')
  }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      onChange(await api.saveAccount(Number(login), server.trim(), label.trim(), password || undefined))
      setLogin('')
      setServer('')
      setLabel('')
      setPassword('')
      onClose()
    } catch (err) {
      setError(failed(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet open={open} onClose={onClose} title={prefill ? `Mot de passe du compte ${prefill.login}` : 'Ajouter un compte'}>
      {!prefill && (
        <>
          <Input id="login" label="Numéro du compte" keyboardType="number-pad" value={login} onChangeText={(v) => setLogin(v.replace(/\D/g, ''))} placeholder="52001234" />
          <Input id="server" label="Serveur, tel qu’il apparaît dans MT5" value={server} onChangeText={setServer} placeholder="Exness-MT5Real8" />
          <Input id="label" label="Nom (facultatif)" value={label} onChangeText={setLabel} placeholder="Pro réel" maxLength={40} />
        </>
      )}
      <Input
        id="password"
        label={prefill ? 'Mot de passe de trading' : 'Mot de passe de trading (facultatif)'}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="password"
        maxLength={128}
      />
      <Txt v="bodySm" color={c.ink2}>
        Le mot de passe du compte (celui de MT5, pas celui de l’espace Exness) part chiffré vers Billy, qui le garde chiffré et s’en sert seulement pour connecter le terminal MT5 à ce compte. Il ne s’affiche plus jamais. Sans mot de passe ici, connecte-toi une fois au compte dans MT5 par VNC en cochant « Enregistrer le mot de passe ».
      </Txt>
      {error && (
        <Txt v="bodySm" color={c.loss} accessibilityRole="alert">
          {error}
        </Txt>
      )}
      <Button busy={busy} disabled={!login || !server.trim() || (!!prefill && !password)} onPress={() => void submit()}>
        {prefill ? 'Enregistrer' : 'Ajouter'}
      </Button>
    </Sheet>
  )
}

/** Comptes MT5 : celui sur lequel Billy trade, celui où le terminal est connecté, les autres prêts à servir. */
export default function Comptes() {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  const [data, setData] = useState<AccountsResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<MtAccount | null>(null)
  const [adding, setAdding] = useState(false)
  const [passwordFor, setPasswordFor] = useState<MtAccount | null>(null)

  useEffect(() => {
    api.accounts().then(setData, (err: unknown) => setError(failed(err)))
  }, [])

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}>
        <Txt v="body" color={c.ink2} style={styles.intro}>
          Billy trade sur le compte actif. Le changer le remet en observation ; c’est refusé tant qu’une de ses positions est ouverte.
        </Txt>
        {error && (
          <Txt v="body" color={c.loss} style={styles.intro}>
            {error}
          </Txt>
        )}
        {!data && !error && (
          <View style={{ paddingHorizontal: 16, gap: 10 }}>
            <Skeleton height={72} />
            <Skeleton height={72} />
          </View>
        )}
        {data && (
          <View style={[styles.group, { backgroundColor: c.surface }]}>
            {data.accounts.map((a, i) => {
              const active = a.login === data.active
              const terminal = a.login === data.terminal
              return (
                <View key={a.login} style={i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }}>
                  <Row
                    leading={
                      <View style={[styles.mark, { backgroundColor: active ? c.live : c.surfaceHi }]}>
                        <Icon name={active ? 'check' : 'account_balance'} size={20} color={active ? c.onLive : c.ink2} />
                      </View>
                    }
                    title={a.label || `Compte n° ${a.login}`}
                    detail={`${a.login} · ${a.server} · ${kind(a)}`}
                    value={a.balance === null ? '—' : money(a.balance)}
                    valueDetail={active ? (terminal ? 'Actif' : 'Actif, terminal ailleurs') : terminal ? 'Terminal' : undefined}
                    onPress={() => setOpen(a)}
                  />
                </View>
              )
            })}
          </View>
        )}
      </ScrollView>
      <Pressable
        onPress={() => setAdding(true)}
        accessibilityRole="button"
        android_ripple={{ color: c.ripple }}
        style={[styles.fab, { backgroundColor: c.primary, bottom: insets.bottom + 20 }]}
      >
        <Icon name="add" size={24} color={c.onPrimary} />
        <Txt v="title" color={c.onPrimary}>
          Ajouter
        </Txt>
      </Pressable>
      <AccountSheet
        a={open}
        isActive={!!open && open.login === data?.active}
        onTerminal={!!open && open.login === data?.terminal}
        onClose={() => setOpen(null)}
        onChange={setData}
        onPassword={(a) => {
          setOpen(null)
          setPasswordFor(a)
          setAdding(true)
        }}
      />
      <AddSheet
        open={adding}
        prefill={passwordFor}
        onClose={() => {
          setAdding(false)
          setPasswordFor(null)
        }}
        onChange={setData}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  intro: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 },
  group: { marginHorizontal: 16, borderRadius: 20, overflow: 'hidden' },
  mark: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  input: { height: 52, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 16, fontSize: 16 },
  fab: { position: 'absolute', right: 16, height: 56, borderRadius: 16, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 10, elevation: 3, overflow: 'hidden' },
})
