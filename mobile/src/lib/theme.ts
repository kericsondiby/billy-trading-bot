import { useColorScheme } from 'react-native'
import { usePrefs } from './prefs'

// Nuit de stade (sombre) et pelouse en plein jour (clair) : mêmes rôles, contrastes vérifiés (≥ 4,5:1 pour
// le texte). Le rouge DIRECT est réservé à l'argent réellement en jeu ; vert et rouge vifs aux résultats.
const dark = {
  bg: '#0A111E',
  surface: '#121C31',
  surfaceHi: '#1A2742',
  /** Segment ou onglet choisi (secondary container de Material). */
  selected: '#24365A',
  line: '#24324F',
  ink: '#F4F7FB',
  ink2: '#9DAAC4',
  ink3: '#5F6D8A',
  pitch: '#17432E',
  onPitch: '#EAF7EF',
  live: '#FF3D3D',
  onLive: '#FFFFFF',
  friendly: '#33476B',
  onFriendly: '#DCE6F7',
  gain: '#22D27C',
  loss: '#FF5B4F',
  card: '#FFD23F',
  primary: '#E8EEF8',
  onPrimary: '#0A111E',
  ripple: 'rgba(255,255,255,0.10)',
  scrim: 'rgba(2,6,14,0.64)',
}

const light: typeof dark = {
  bg: '#EDF1F6',
  surface: '#FFFFFF',
  surfaceHi: '#FFFFFF',
  selected: '#DCE4F1',
  line: '#D5DDE8',
  ink: '#0B1424',
  ink2: '#4F5E79',
  ink3: '#8A96AB',
  pitch: '#1B7449',
  onPitch: '#FFFFFF',
  live: '#DC2329',
  onLive: '#FFFFFF',
  friendly: '#DCE4F1',
  onFriendly: '#26375A',
  gain: '#07804A',
  loss: '#C9302A',
  card: '#E9AE00',
  primary: '#0B1424',
  onPrimary: '#FFFFFF',
  ripple: 'rgba(11,20,36,0.08)',
  scrim: 'rgba(8,14,26,0.45)',
}

export type Palette = typeof dark

// Polices chargées au démarrage (src/app/_layout.tsx) : chiffres de tableau d'affichage en Barlow Condensed,
// texte en Roboto, la police d'Android.
export const F = {
  score: 'BarlowCondensed_800ExtraBold_Italic',
  board: 'BarlowCondensed_700Bold',
  boardSemi: 'BarlowCondensed_600SemiBold',
  regular: 'Roboto_400Regular',
  medium: 'Roboto_500Medium',
  bold: 'Roboto_700Bold',
} as const

export function useTheme(): { c: Palette; dark: boolean } {
  const system = useColorScheme()
  const choice = usePrefs((s) => s.theme)
  const isDark = choice === 'system' ? system !== 'light' : choice === 'dark'
  return { c: isDark ? dark : light, dark: isDark }
}

/** Couleur d'un résultat : vert, rouge, ou neutre à zéro. */
export const tone = (c: Palette, v: number) => (v > 0 ? c.gain : v < 0 ? c.loss : c.ink2)
