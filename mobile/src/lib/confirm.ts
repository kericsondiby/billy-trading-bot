import * as Haptics from 'expo-haptics'
import * as LocalAuthentication from 'expo-local-authentication'
import { Platform } from 'react-native'
import { usePrefs } from './prefs'

/**
 * Dernier verrou avant un geste qui engage de l'argent (armer, tout clôturer, changer de compte) : l'empreinte,
 * ou le code du téléphone. Sans verrou configuré sur le téléphone, la feuille de confirmation reste le garde-fou.
 */
export async function confirmIdentity(reason: string): Promise<boolean> {
  if (Platform.OS === 'web' || !usePrefs.getState().biometric) return true
  const level = await LocalAuthentication.getEnrolledLevelAsync().catch(() => LocalAuthentication.SecurityLevel.NONE)
  if (level === LocalAuthentication.SecurityLevel.NONE) return true
  const res = await LocalAuthentication.authenticateAsync({ promptMessage: reason, cancelLabel: 'Annuler' })
  if (res.success) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
  return res.success
}
