---
name: Billy en direct
description: L'appli Android de Billy, robot de trading de l'or, pensée comme le centre de match d'une appli de scores en direct.
colors:
  night: "#0A111E"
  night-surface: "#121C31"
  night-surface-high: "#1A2742"
  night-selected: "#24365A"
  night-line: "#24324F"
  floodlight: "#F4F7FB"
  night-ink-2: "#9DAAC4"
  night-ink-3: "#5F6D8A"
  pitch: "#17432E"
  on-pitch: "#EAF7EF"
  live: "#FF3D3D"
  friendly: "#33476B"
  on-friendly: "#DCE6F7"
  gain: "#22D27C"
  loss: "#FF5B4F"
  yellow-card: "#FFD23F"
  day: "#EDF1F6"
  day-surface: "#FFFFFF"
  day-selected: "#DCE4F1"
  day-line: "#D5DDE8"
  day-ink: "#0B1424"
  day-ink-2: "#4F5E79"
  day-ink-3: "#8A96AB"
  day-pitch: "#1B7449"
  day-live: "#DC2329"
  day-friendly: "#DCE4F1"
  day-on-friendly: "#26375A"
  day-gain: "#07804A"
  day-loss: "#C9302A"
  day-yellow-card: "#E9AE00"
typography:
  score:
    fontFamily: "Barlow Condensed (BarlowCondensed_800ExtraBold_Italic)"
    fontSize: "64sp"
    fontWeight: 800
    lineHeight: "70sp"
    fontFeature: "tnum"
  score-small:
    fontFamily: "Barlow Condensed (BarlowCondensed_800ExtraBold_Italic)"
    fontSize: "40sp"
    fontWeight: 800
    lineHeight: "46sp"
  brand:
    fontFamily: "Barlow Condensed (BarlowCondensed_700Bold)"
    fontSize: "28sp"
    fontWeight: 700
    lineHeight: "32sp"
    letterSpacing: "0.6sp"
  board:
    fontFamily: "Barlow Condensed (BarlowCondensed_700Bold)"
    fontSize: "22sp"
    fontWeight: 700
    lineHeight: "26sp"
  clock:
    fontFamily: "Barlow Condensed (BarlowCondensed_600SemiBold)"
    fontSize: "18sp"
    fontWeight: 600
    lineHeight: "22sp"
  headline:
    fontFamily: "Roboto (Roboto_500Medium)"
    fontSize: "22sp"
    fontWeight: 500
    lineHeight: "28sp"
  title:
    fontFamily: "Roboto (Roboto_500Medium)"
    fontSize: "16sp"
    fontWeight: 500
    lineHeight: "22sp"
  body:
    fontFamily: "Roboto (Roboto_400Regular)"
    fontSize: "15sp"
    fontWeight: 400
    lineHeight: "22sp"
  body-small:
    fontFamily: "Roboto (Roboto_400Regular)"
    fontSize: "13sp"
    fontWeight: 400
    lineHeight: "18sp"
  label:
    fontFamily: "Roboto (Roboto_500Medium)"
    fontSize: "13sp"
    fontWeight: 500
    lineHeight: "18sp"
  caps:
    fontFamily: "Roboto (Roboto_700Bold)"
    fontSize: "12sp"
    fontWeight: 700
    lineHeight: "16sp"
    letterSpacing: "1.1sp"
rounded:
  tag: "6dp"
  chip: "10dp"
  input: "14dp"
  fab: "16dp"
  group: "20dp"
  card: "24dp"
  button: "24dp"
  sheet: "28dp"
spacing:
  xs: "4dp"
  sm: "8dp"
  md: "12dp"
  gutter: "16dp"
  inset: "20dp"
  section: "28dp"
components:
  button-primary:
    backgroundColor: "{colors.floodlight}"
    textColor: "{colors.night}"
    typography: "{typography.title}"
    rounded: "{rounded.button}"
    height: "48dp"
  button-live:
    backgroundColor: "{colors.live}"
    textColor: "{colors.floodlight}"
    typography: "{typography.title}"
    rounded: "{rounded.button}"
    height: "48dp"
  button-danger:
    textColor: "{colors.loss}"
    typography: "{typography.title}"
    rounded: "{rounded.button}"
    height: "48dp"
  segment-selected:
    backgroundColor: "{colors.night-selected}"
    textColor: "{colors.floodlight}"
    typography: "{typography.label}"
    height: "40dp"
  chip-selected:
    backgroundColor: "{colors.night-selected}"
    textColor: "{colors.floodlight}"
    typography: "{typography.label}"
    rounded: "{rounded.chip}"
    height: "34dp"
  match-strip:
    backgroundColor: "{colors.pitch}"
    textColor: "{colors.on-pitch}"
    typography: "{typography.caps}"
    height: "44dp"
  live-tag:
    backgroundColor: "{colors.live}"
    textColor: "{colors.floodlight}"
    typography: "{typography.caps}"
    rounded: "{rounded.tag}"
    height: "22dp"
  input:
    backgroundColor: "{colors.night-surface}"
    textColor: "{colors.floodlight}"
    typography: "{typography.body}"
    rounded: "{rounded.input}"
    height: "52dp"
---

# Design System: Billy en direct

## Overview

**Creative North Star: "Le centre de match"**

Billy joue trois matchs par jour, Asie, Londres et New York, et l'appli se lit comme l'écran d'une appli de scores en direct. Le match qui se joue occupe le haut de l'écran : bandeau de pelouse, pastille EN DIRECT, chrono, score géant en chiffres de tableau d'affichage, barre du stop à l'objectif, élan bougie par bougie, chronologie des événements. Le reste suit le programme du jour, les résultats, le fil du journal.

La structure est celle d'Android : barre de navigation Material native en bas, retour système, feuilles du bas, boutons de 48 dp, thèmes clair et sombre de même rang. Le monde du match vit dans les couleurs, les chiffres et le mouvement, jamais contre les conventions du téléphone. Sombre par défaut le soir (session Asie à 23:00), clair en plein jour ; le téléphone choisit.

Rejeté par le user : la PWA au standard des applis de trading, « trop fade » et « ça fait site web ».

**Key Characteristics:**
- Un match en direct en tête de l'écran, jamais un solde ou une liste de positions.
- Chiffres de tableau d'affichage (Barlow Condensed italique très gras) pour tout ce qui se compte.
- Rouge DIRECT réservé à l'argent réel en jeu ; le papier joue en « amical ».
- Mouvement qui se sent : score qui roule, pastille qui respire, vibration à chaque événement.

## Colors

Nuit de stade et pelouse en plein jour : un fond bleu nuit (ou gris-bleu clair), des surfaces un cran plus claires, et quatre couleurs qui ont chacune un sens.

### Primary
- **Rouge direct** (live, day-live) : l'état armé (puce du mode, pastille EN DIRECT, bouton Armer), le match en cours avec de l'argent réel, le cours actuel sur le graphique. Jamais pour une erreur ni pour décorer.
- **Pelouse** (pitch, day-pitch) : le bandeau du match en direct, rien d'autre.

### Secondary
- **Vert gain** (gain, day-gain) et **rouge perte** (loss, day-loss) : les résultats, le sens des bougies, l'élan, les flèches des seuils. Le signe est toujours écrit : la couleur ne porte jamais seule le sens.
- **Carton jaune** (yellow-card, day-yellow-card) : un stop déplacé dans la chronologie, les seuils de cassure sur le graphique.
- **Amical** (friendly, on-friendly et leurs versions claires) : le match papier, l'étiquette Risque du journal.

### Neutral
- **Nuit** (night) et **jour** (day) : le fond de l'appli.
- **Surface** (night-surface, day-surface) : cartes, groupes de lignes, barre de navigation ; **surface haute** (night-surface-high) : feuilles du bas et avant-match.
- **Choisi** (night-selected, day-selected) : segment, puce ou onglet actif, l'indicateur de la barre de navigation.
- **Projecteur** (floodlight, day-ink) : texte principal et bouton plein ; **encre 2** pour le texte secondaire (≥ 4,5:1 sur les surfaces) ; **encre 3** pour les détails et l'inactif seulement.

### Named Rules
**The Live Means Money Rule.** Le rouge direct ne s'allume que si de l'argent réel est en jeu : Billy armé, position réelle ouverte. En observation, la puce devient un contour et le match devient « amical ».

**The Signed Number Rule.** Tout résultat porte son signe (+, −) ; vert et rouge le doublent, jamais l'inverse.

## Typography

**Display Font:** Barlow Condensed (BarlowCondensed_800ExtraBold_Italic, 700Bold, 600SemiBold), chargée avec l'appli
**Body Font:** Roboto (Roboto_400Regular, 500Medium, 700Bold), la police d'Android

**Character:** les chiffres d'un tableau d'affichage de stade, condensés et penchés, face au texte neutre du téléphone.

### Hierarchy
- **Score** (800 italique, 64 sp, 70 sp) : le gain latent du match en cours, en chiffres tabulaires qui roulent.
- **Score small** (800 italique, 40 sp) : le résultat dans la feuille d'une position.
- **Brand** (700, 28 sp, +0,6) : le titre de chaque onglet en capitales (BILLY, GRAPHIQUE, RÉSULTATS).
- **Board** (700, 22 sp) : heures du programme, résultats, cours.
- **Clock** (600, 18 sp) : chrono du match, heures du journal et des résultats.
- **Headline** (Roboto 500, 22 sp) : titre des feuilles du bas.
- **Title** (Roboto 500, 16 sp) : titre des lignes, boutons.
- **Body** (Roboto 400, 15 sp) et **body small** (13 sp) : textes et détails.
- **Caps** (Roboto 700, 12 sp, +1,1, capitales) : titres de section (PROGRAMME DU JOUR), étiquettes EN DIRECT, AMICAL.

### Named Rules
**The Scoreboard Rule.** Tout ce qui se compte (gains, heures, cours, chrono) est en Barlow Condensed ; tout ce qui se lit est en Roboto.

## Layout

Une colonne au pas de 16 dp de marge (20 dp pour les titres de section), des sections espacées de 28 dp, des lignes de 64 dp minimum. Le match en cours vient d'abord, le programme du jour ensuite, les derniers résultats en bandeau horizontal à faire défiler. Le graphique prend toute la hauteur disponible entre les unités et la barre de navigation. Bords à bords : la barre du haut et le bas des feuilles suivent les marges système.

## Elevation & Depth

Profondeur par paliers de surface, pas par ombres : fond, surface, surface haute, voile sombre derrière les feuilles. Seul le bouton flottant « Ajouter » des comptes garde l'élévation Material (niveau 3).

### Named Rules
**The Tonal Step Rule.** Une carte se détache du fond par sa teinte, jamais par une ombre portée.

## Shapes

Coins généreux et réguliers : cartes 24 dp, groupes de lignes 20 dp, feuilles 28 dp en haut, champs 14 dp, puces 10 dp, étiquettes 6 dp, boutons en pilule. Les marqueurs de la chronologie sont des formes du football : pastille pleine pour l'entrée, carton jaune pour le stop déplacé, sifflet pour la fin.

## Components

### Buttons
- **Shape:** pilule de 48 dp (rayon 24 dp).
- **Primary:** fond projecteur, texte nuit : passer en observation, se connecter, ajouter.
- **Live:** fond rouge direct avec l'empreinte : Armer, activer un compte réel.
- **Danger:** contour et texte rouge perte : tout clôturer, retirer un compte.
- **Quiet:** texte seul, encre 2 : Annuler, Fermer.

### Chips
- **Style:** contour filet, 34 dp, rayon 10 dp ; choisie, fond « choisi » et coche.
- **State:** unités du graphique (1 min à 1 jour), une seule active.

### Cards / Containers
- **Corner Style:** 24 dp pour la carte du match, 20 dp pour les groupes de lignes.
- **Background:** surface sur le fond ; bandeau de 44 dp en tête de la carte du match (pelouse en direct, amical en papier, surface haute avant le match).
- **Internal Padding:** 16 dp.

### Inputs / Fields
- **Style:** 52 dp, fond surface, filet de 1,5 dp, rayon 14 dp, libellé au-dessus en label encre 2.
- **Focus:** le filet passe à l'encre principale ; le curseur est rouge direct.

### Navigation
- **Style:** barre de navigation Material native d'Android, cinq destinations (Direct, Graphique, Résultats, Journal, Réglages) en Material Symbols, indicateur en pilule « choisi », libellés 12 sp toujours visibles.

### Carte du match (signature)
Bandeau (étiquette EN DIRECT avec sa pastille qui respire, session en capitales, chrono à droite), sens et cours de part et d'autre, score qui roule chiffre par chiffre, barre du stop à l'objectif avec le zéro marqué, barres d'élan par 5 minutes, chronologie. Avant le match : heure de la session en très grand, règle en une ligne, seuils de cassure et distance au cours.

### Feuille du bas
Monte sur un ressort, se ferme en la tirant vers le bas, au retour système ou sur le voile. Tout geste qui engage de l'argent passe par elle, puis par l'empreinte.

## Do's and Don'ts

### Do:
- **Do** mettre le match en cours (ou l'avant-match) en tête de l'écran Direct.
- **Do** écrire les nombres au format français, signe compris, en chiffres tabulaires.
- **Do** faire vibrer chaque événement du match (entrée, sortie, stop déplacé) et confirmer chaque geste d'argent par une feuille puis l'empreinte.
- **Do** garder les deux thèmes au même niveau ; le téléphone choisit par défaut.

### Don't:
- **Don't** allumer le rouge direct sans argent réel en jeu (The Live Means Money Rule).
- **Don't** mettre un solde, une liste de positions ou un graphique en chandeliers en tête de l'accueil : c'est la PWA que le user a rejetée.
- **Don't** porter un sens par la couleur seule.
- **Don't** utiliser d'ombre portée pour détacher une carte.
