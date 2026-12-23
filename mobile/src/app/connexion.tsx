import { useState } from 'react'
import { KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { LiveDot } from '@/components/rolling'
import { Button, Txt } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { F, useTheme } from '@/lib/theme'

function Field({
  id,
  label,
  value,
  onChange,
  secret,
  autoComplete,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  secret?: boolean
  autoComplete?: 'username' | 'password'
}) {
  const { c } = useTheme()
  const [focus, setFocus] = useState(false)
  return (
    <View style={{ gap: 6 }}>
      <Txt v="label" color={c.ink2} nativeID={id}>
        {label}
      </Txt>
      <TextInput
        accessibilityLabelledBy={id}
        value={value}
        onChangeText={onChange}
        secureTextEntry={secret}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={autoComplete}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        selectionColor={c.live}
        style={[
          styles.input,
          { color: c.ink, backgroundColor: c.surface, borderColor: focus ? c.ink : c.line, fontFamily: F.regular },
        ]}
      />
    </View>
  )
}

/**
 * Connexion : identifiant et mot de passe du site (gardés chiffrés sur le téléphone), puis mot de passe de la
 * console (jamais gardé). Quand seule la session a expiré, seul le mot de passe de la console est demandé.
 */
export default function Connexion() {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  const known = useAuth((s) => s.siteUser)
  const expired = useAuth((s) => s.expired)
  const signIn = useAuth((s) => s.signIn)
  const [user, setUser] = useState('')
  const [site, setSite] = useState('')
  const [consolePw, setConsolePw] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const needSite = known === null

  const submit = async () => {
    setBusy(true)
    setError(null)
    setError(await signIn(consolePw, needSite ? { user: user.trim(), password: site } : undefined))
    setBusy(false)
  }
  const complete = consolePw.length > 0 && (!needSite || (user.trim().length > 0 && site.length > 0))

  return (
    <KeyboardAvoidingView behavior="height" style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        contentContainerStyle={[styles.page, { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brand}>
          <Txt v="score" style={{ fontSize: 72, lineHeight: 78 }}>
            BILLY
          </Txt>
          <View style={styles.tag}>
            <LiveDot color={c.live} />
            <Txt v="caps" color={c.ink2}>
              Robot de trading de l’or
            </Txt>
          </View>
        </View>
        <Txt v="body" color={c.ink2}>
          {expired
            ? 'Ta session a expiré. Le mot de passe de la console suffit pour reprendre.'
            : needSite
              ? 'Deux verrous protègent Billy : celui du site, puis celui de la console.'
              : 'Entre le mot de passe de la console.'}
        </Txt>
        <View style={styles.form}>
          {needSite && (
            <>
              <Field id="user" label="Identifiant du site" value={user} onChange={setUser} autoComplete="username" />
              <Field id="site" label="Mot de passe du site" value={site} onChange={setSite} secret autoComplete="password" />
            </>
          )}
          <Field id="console" label="Mot de passe de la console" value={consolePw} onChange={setConsolePw} secret autoComplete="password" />
          {error && (
            <Txt v="bodySm" color={c.loss} accessibilityRole="alert">
              {error}
            </Txt>
          )}
          <Button busy={busy} disabled={!complete} onPress={() => void submit()} style={{ marginTop: 8 }}>
            Se connecter
          </Button>
        </View>
        <Txt v="bodySm" color={c.ink3}>
          Les identifiants du site restent chiffrés sur ce téléphone. Le mot de passe de la console n’est jamais enregistré.
        </Txt>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: 24, gap: 20 },
  brand: { gap: 6, marginBottom: 8 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  form: { gap: 16 },
  input: { height: 52, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 16, fontSize: 16 },
})
