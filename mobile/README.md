# `mobile/` : appli Android de Billy

Appli native React Native (Expo SDK 57, expo-router) qui pilote Billy par la même API que la console : état en
direct, graphique, résultats, journal, comptes, armement (confirmé par l'empreinte et une feuille qui nomme le
compte), niveau de risque, scalping et bouton Algo Trading du terminal. Design : [DESIGN.md](DESIGN.md).

## Configurer l'adresse de Billy

Dans `app.json`, `expo.extra` :

| Clé | Défaut | Pour |
|---|---|---|
| `apiUrl` | `http://10.0.2.2:8000` | Instance de l'or. `10.0.2.2` est la machine hôte vue depuis l'émulateur Android |
| `btcApiUrl` | `http://10.0.2.2:8001` | Instance BTC (profil `btc` du compose) |

Sur un vrai téléphone, mettez l'adresse de l'ordinateur sur le réseau local (par exemple `http://192.168.1.20:8000`)
et publiez le port de Billy sur cette interface dans `docker-compose.yml` (`"8000:8000"` au lieu de
`"127.0.0.1:8000:8000"`) : la console devient alors joignable par tout le réseau local. Pour un accès depuis
Internet, mettez Billy derrière un reverse proxy HTTPS. `usesCleartextTraffic` est activé pour que l'appli accepte
le http local ; retirez-le si vous passez en HTTPS.

**Connexion.** L'appli demande l'identifiant et le mot de passe « du site » (authentification basique d'un éventuel
reverse proxy, gardés chiffrés sur le téléphone), puis le mot de passe de la console (`ADMIN_PASSWORD`, jamais
gardé). Sans reverse proxy, Billy ignore le premier verrou : saisissez n'importe quel identifiant.

## Développer

```bash
cd mobile
npm ci
npx expo start                 # puis « a » pour l'émulateur Android (Expo Go ne suffit pas : modules natifs)
npx tsc --noEmit && npx expo lint
```

- Aperçu dans le navigateur avec des données d'exemple (jamais l'API réelle) : `npx expo export --platform web`,
  puis servir `dist/`. `?etat=avant`, `?etat=amical` ou `?connexion` changent la situation montrée.
- APK : compte [Expo](https://expo.dev) requis. `npx eas-cli init` relie le dossier à votre projet EAS, puis
  `npm run apk` compile dans le cloud Expo (profil `preview` de `eas.json`). Le script n'envoie que ce dossier
  (`EAS_NO_VCS=1`, `.easignore`). Compilation locale : `npx expo run:android` (SDK Android requis).
- Changez `android.package` (`com.example.billy`) avant de distribuer l'appli.
