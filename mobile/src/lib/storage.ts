import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'

// Stockage chiffré d'Android (Keystore). Le navigateur de l'aperçu n'en a pas : localStorage y suffit.
const web = Platform.OS === 'web'

export async function load(key: string): Promise<string | null> {
  if (web) return globalThis.localStorage?.getItem(key) ?? null
  return SecureStore.getItemAsync(key)
}

export async function save(key: string, value: string): Promise<void> {
  if (web) return globalThis.localStorage?.setItem(key, value)
  await SecureStore.setItemAsync(key, value)
}

export async function remove(key: string): Promise<void> {
  if (web) return globalThis.localStorage?.removeItem(key)
  await SecureStore.deleteItemAsync(key)
}
