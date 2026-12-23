---
name: Billy PWA
description: L'application de trading du téléphone pour Billy (routes /app), au standard des applis de trading.
colors:
  ground: "oklch(1 0 0)"
  bar: "oklch(0.972 0.004 264)"
  line: "oklch(0.912 0.006 264)"
  ink: "oklch(0.215 0.022 266)"
  ink-2: "oklch(0.5 0.016 266)"
  ink-3: "oklch(0.68 0.012 266)"
  accent: "oklch(0.54 0.215 265)"
  link: "oklch(0.52 0.215 265)"
  up: "oklch(0.52 0.115 173)"
  down: "oklch(0.545 0.2 24)"
  armed: "oklch(0.78 0.155 70)"
  on-armed: "oklch(0.24 0.05 60)"
  ground-dark: "oklch(0.165 0.005 266)"
  bar-dark: "oklch(0.205 0.008 266)"
  line-dark: "oklch(0.285 0.012 266)"
  ink-dark: "oklch(0.93 0.006 266)"
  ink-2-dark: "oklch(0.72 0.012 266)"
  ink-3-dark: "oklch(0.52 0.012 266)"
  accent-dark: "oklch(0.53 0.2 265)"
  link-dark: "oklch(0.74 0.13 265)"
  up-dark: "oklch(0.7 0.13 172)"
  down-dark: "oklch(0.68 0.19 22)"
  armed-dark: "oklch(0.8 0.15 72)"
typography:
  figure-hero:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "34px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  figure-sheet:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "28px"
    fontWeight: 600
    letterSpacing: "-0.02em"
  screen-title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    letterSpacing: "-0.015em"
  sheet-title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "19px"
    fontWeight: 600
    letterSpacing: "-0.01em"
  section-title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    letterSpacing: "-0.01em"
  row:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 500
  detail:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 400
  tab-label:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "11px"
    fontWeight: 500
rounded:
  segment: "7px"
  segmented: "9px"
  control: "10px"
  sheet: "16px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  gutter: "16px"
  sheet: "20px"
  section: "28px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "#ffffff"
    typography: "{typography.row}"
    rounded: "{rounded.control}"
    height: "48px"
  button-armed:
    backgroundColor: "{colors.armed}"
    textColor: "{colors.on-armed}"
    rounded: "{rounded.control}"
    height: "48px"
  button-danger:
    backgroundColor: "{colors.down}"
    textColor: "#ffffff"
    rounded: "{rounded.control}"
    height: "48px"
  button-quiet:
    backgroundColor: "{colors.bar}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "48px"
  status-pill-armed:
    backgroundColor: "{colors.armed}"
    textColor: "{colors.on-armed}"
    rounded: "{rounded.pill}"
    height: "32px"
  status-pill-observation:
    textColor: "{colors.ink-2}"
    rounded: "{rounded.pill}"
    height: "32px"
  segmented:
    backgroundColor: "{colors.bar}"
    rounded: "{rounded.segmented}"
    padding: "2px"
  input:
    backgroundColor: "{colors.bar}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "48px"
  tab-bar:
    backgroundColor: "{colors.ground}"
    height: "56px"
---

# Design System: Billy PWA

Portée : la PWA de Billy, routes `/app/*` (code dans `frontend/src/pwa/`, jetons dans `frontend/src/pwa/pwa.css`, couleurs Tailwind `pwa-*`). La console de bureau (routes `/`, `/history`, `/accounts`) garde son propre monde, hérité du gabarit aurum, qui n'est pas décrit ici.

## Overview

Le standard des applications de trading, exécuté droit, au niveau de finition de TradingView mobile : c'est le choix de l'utilisateur au tour de direction. Rien n'est inventé pour faire « différent » : l'appli doit disparaître derrière l'état de Billy et l'argent en jeu. Fond neutre, filets d'un pixel, aucune carte ; une seule couleur d'action ; les chiffres en police système à chasse fixe.

L'état d'abord : la pastille Armé / Observation est sur tous les écrans, l'équité du compte MT5 ouvre l'accueil, et ce qui empêche de se fier à l'écran (MT5 injoignable, données anciennes, terminal hors du compte actif) s'affiche en tête. Les gestes qui engagent de l'argent passent par une feuille du bas qui dit ce qui va se passer.

Clair et sombre sont tous deux de premier rang (le téléphone choisit, le Menu permet de forcer) : l'appli se consulte en plein jour comme le soir pour l'entrée d'Asie.

## Colors

Stratégie restreinte : neutres plus une couleur d'action, deux couleurs de sens et une couleur d'état.

### Primary
- **Bleu d'action** (`accent`, `link`) : boutons principaux, onglet actif, liens et retours, sélection. Jamais en décor. En sombre, `accent-dark` reste assez profond pour un texte blanc, `link-dark` assez clair pour du texte sur fond sombre.

### Secondary
- **Hausse / baisse** (`up`, `down`) : résultats, variations, sens d'un trade (Achat en vert, Vente en rouge). Le rouge sert aussi au danger (Tout clôturer, activer un compte réel) et aux erreurs ; le vert au point « données fraîches » de la pastille. Le signe est toujours écrit (+, −) : le sens ne dépend jamais de la seule couleur.

### Tertiary
- **Ambre armé** (`armed`, texte `on-armed`) : uniquement l'état armé (pastille, bouton Armer, point de l'accueil). L'ambre n'est jamais du texte sur fond clair.

### Neutral
- `ground` (fond), `bar` (second niveau : segments, en-têtes de jour, champs, boutons discrets), `line` (filets), `ink` / `ink-2` / `ink-3` (texte principal, secondaire ≥ 4,5:1, tertiaire réservé aux éléments inactifs et aux chevrons).

### Named Rules
- **Une couleur pour agir.** Le bleu marque ce qu'on peut toucher et la sélection ; rien d'autre n'est bleu.
- **L'ambre, c'est l'argent réel.** Il apparaît si et seulement si Billy est armé.
- **Signe écrit.** Tout montant ou variation porte son signe, en plus de sa couleur.

## Typography

Une seule famille, la police système du téléphone (SF Pro sur iPhone, Roboto sur Android), chiffres à chasse fixe (`font-variant-numeric: tabular-nums`, classe `tabular`) partout où un nombre peut changer. Échelle fixe en px, pas de tailles fluides.

### Hierarchy
- 34 px semi-gras : l'équité (accueil). 28 px : le résultat d'une position (feuille).
- 20 px : titre d'écran (barre du haut). 19 px : titre de feuille. 17 px : titre de section, cotation.
- 15 px : lignes de liste, texte courant, boutons (16 px). 13 px : détails, légendes. 11 px : libellés d'onglets.

### Named Rules
- **Pas d'étiquette au-dessus d'un titre.** Les intitulés de groupe du Menu sont les titres de leurs groupes, pas des surtitres.

## Layout

Colonne unique de 560 px au plus, centrée ; au-delà de 561 px, la colonne et la barre d'onglets prennent un filet latéral. Gouttière de 16 px. Barre du haut collante de 52 px, barre d'onglets fixe de 56 px (Billy, Graphique, Historique, Journal, Menu), marges des zones sûres (`env(safe-area-inset-*)`). Le graphique occupe toute la hauteur entre les deux barres. Les chiffres de l'historique passent de 2×2 à 4 colonnes à partir de 480 px.

## Elevation & Depth

Plat : les zones se séparent par des filets, jamais par des ombres ou des cartes. Deux exceptions fonctionnelles : la feuille du bas (ombre portée vers le haut, voile du fond à 42 %) et le curseur du sélecteur segmenté (ombre d'un pixel).

## Shapes

Rayons de 7 px (segment), 9 px (sélecteur), 10 px (boutons, champs, alertes), 16 px (haut des feuilles), pastilles entièrement arrondies. Icônes au trait de 1,7 sur une grille de 24, une seule famille (`components/ui/icons.tsx`).

## Components

### Buttons
Pleine largeur, 48 px de haut, 16 px semi-gras. Principal bleu, Armer ambre (texte sombre), danger rouge, discret sur `bar`. Désactivé à 40 % d'opacité ; pressé, le fond s'assombrit.

### Chips
La pastille d'état (32 px) : ambre pleine quand Billy est armé, contour neutre en observation ; un point indique des données fraîches (moins de 12 s). Elle ouvre la feuille de mode.

### Cards / Containers
Aucune carte. Les listes sont des lignes séparées par des filets, sur toute la largeur.

### Inputs / Fields
48 px, fond `bar`, filet `line`, bordure bleue au focus ; libellé au-dessus, en 14 px secondaire.

### Navigation
Barre d'onglets à 5 entrées, icône 22 px et libellé ; l'onglet actif passe en bleu. Les écrans secondaires (Comptes) ont un chevron de retour dans la barre du haut.

### Feuille du bas
`<dialog>` modal (focus gardé, Échap, toucher hors de la feuille, glisser la poignée vers le bas au-delà de 90 px). Entrée en 260 ms, sortie de courbe exponentielle. Les feuilles de confirmation ont Annuler ; les feuilles d'information ont Fermer dans l'en-tête.

### Ligne de liste
Deux lignes à gauche (15 px puis 13 px secondaire), valeur et détail alignés à droite en chiffres fixes, chevron quand la ligne mène ailleurs ; pressée, fond `bar`.

## Do's and Don'ts

### Do:
- Montrer l'état (armé, compte, fraîcheur des données) avant toute autre chose.
- Faire passer chaque geste qui engage de l'argent par une feuille qui dit ce qui va se passer et sur quel compte.
- Écrire les nombres au format français, avec leur signe, en chiffres fixes.
- Afficher les heures à l'heure du téléphone (le Journal, en UTC, le dit).

### Don't:
- Pas de cartes ni de tableau de bord en mosaïque, pas de néon, pas de dégradés.
- Pas d'ambre hors de l'état armé, pas de bleu en décor.
- Pas de mise en cache des données de l'API : des chiffres de trading anciens ne doivent pas passer pour frais.
- Pas d'étiquette au-dessus d'un titre.
