import {
  BarlowCondensed_600SemiBold,
  BarlowCondensed_700Bold,
  BarlowCondensed_800ExtraBold_Italic,
} from '@expo-google-fonts/barlow-condensed'
import { Roboto_400Regular, Roboto_500Medium, Roboto_700Bold } from '@expo-google-fonts/roboto'
import { useFonts } from 'expo-font'
import { NavigationBar } from 'expo-navigation-bar'
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { useAuth } from '@/lib/auth'
import { usePrefs } from '@/lib/prefs'
import { F, useTheme } from '@/lib/theme'

void SplashScreen.preventAutoHideAsync()

export default function RootLayout() {
  const [fontsReady] = useFonts({
    BarlowCondensed_600SemiBold,
    BarlowCondensed_700Bold,
    BarlowCondensed_800ExtraBold_Italic,
    Roboto_400Regular,
    Roboto_500Medium,
    Roboto_700Bold,
  })
  const phase = useAuth((s) => s.phase)
  const boot = useAuth((s) => s.boot)
  const hydrate = usePrefs((s) => s.hydrate)
  const { c, dark } = useTheme()

  useEffect(() => {
    void hydrate().then(boot)
  }, [hydrate, boot])

  const ready = fontsReady && phase !== 'loading'
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync()
  }, [ready])
  if (!ready) return null

  const base = dark ? DarkTheme : DefaultTheme
  const navTheme = {
    ...base,
    colors: { ...base.colors, background: c.bg, card: c.bg, text: c.ink, border: c.line, primary: c.ink },
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <ThemeProvider value={navTheme}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        <NavigationBar style={dark ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            headerShadowVisible: false,
            headerStyle: { backgroundColor: c.bg },
            headerTintColor: c.ink,
            headerTitleStyle: { fontFamily: F.medium, fontSize: 20 },
            contentStyle: { backgroundColor: c.bg },
            animation: 'fade_from_bottom',
          }}
        >
          <Stack.Protected guard={phase === 'signedIn'}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="comptes" options={{ title: 'Comptes MT5' }} />
          </Stack.Protected>
          <Stack.Protected guard={phase !== 'signedIn'}>
            <Stack.Screen name="connexion" options={{ headerShown: false }} />
          </Stack.Protected>
        </Stack>
      </ThemeProvider>
    </GestureHandlerRootView>
  )
}
