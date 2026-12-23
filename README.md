# Billy

*Robot de trading intraday sur l'or (XAUUSD), avec MetaTrader 5 sous Docker, une console web et une appli Android.*
*Intraday gold (XAUUSD) trading bot: MetaTrader 5 in Docker, web console and Android app. Docs are in French.*

> **Avertissement.** Ce projet est publié à des fins d'étude. Ce n'est pas un conseil en investissement. Le trading
> de CFD avec effet de levier peut faire perdre tout le capital engagé, et plus encore en cas de glissement. Les
> backtests du dépôt décrivent le passé : ils ne promettent rien. Le scalping, par exemple, est **perdant** en
> backtest, et le code le dit. Commencez toujours sur un compte **démo**. Les comptes réels sont refusés par défaut.

Billy combine trois stratégies intraday, une par séance (Asie, Londres, New York). Chacune a été testée sur 11 ans
de ticks réels (2015-2026). Chaque position part avec un stop et un objectif posés chez le courtier, et tout est
fermé avant 16:30 New York. Le plan complet, avec les chiffres et les sources, est dans
[docs/PLAN_DE_TRADING.md](docs/PLAN_DE_TRADING.md). Pour débuter, lisez d'abord le
[guide débutant (PDF)](docs/Billy_strategie_debutant.pdf).

![Backtest 2015-2026](docs/img/portefeuille.png)

## Les parties du projet

```
┌──────────────────────────── docker compose (projet billy-local) ────────────────────────────┐
│                                                                                              │
│  mt5  (image billy-mt5:local)                     billy  (image billy:local)                 │
│  ┌──────────────────────────────┐   RPyC 8001     ┌────────────────────────────────────┐     │
│  │ MetaTrader 5 sous Wine       │◄────────────────┤ moteur (thread, boucle d'1 s)      │     │
│  │ pont Python RPyC (fix/)      │  réseau interne │ API FastAPI + console React        │     │
│  │ bureau noVNC (port 3000)     │                 │ SQLite (volume billy_data)         │     │
│  └──────────────┬───────────────┘                 └─────────────────┬──────────────────┘     │
└─────────────────┼───────────────────────────────────────────────────┼────────────────────────┘
                  │ 127.0.0.1:3000                                    │ 127.0.0.1:8000
             navigateur (VNC)                          navigateur (console) · appli Android
```

| Dossier | Rôle | Documentation |
|---|---|---|
| [`billy/`](billy/) | Moteur de trading, API REST + WebSocket, base de données | [billy/README.md](billy/README.md) |
| [`mt5/`](mt5/) | Image Docker : MetaTrader 5 sous Wine, bureau noVNC, pont RPyC vers le module Python MetaTrader5 | [mt5/README.md](mt5/README.md) |
| [`frontend/`](frontend/) | Console web (React, Vite, Tailwind), compilée dans l'image `billy` | [frontend/README.md](frontend/README.md) |
| [`mobile/`](mobile/) | Appli Android (React Native, Expo) qui parle à la même API | [mobile/README.md](mobile/README.md) |
| [`research/`](research/) | Recherche reproductible : téléchargement des ticks, backtests, études | [research/README.md](research/README.md) |
| [`tests/`](tests/) | Tests du moteur (taille, suiveur, comptes, fidélité au backtest…) | [billy/README.md#tests](billy/README.md#tests) |
| [`docs/`](docs/) | Plan de trading, guide débutant, graphique | |

## Démarrage rapide (local)

Prérequis : Docker avec le plugin Compose (v2.20 ou plus), `openssl`, environ 6 Go de disque et 3 Go de RAM libres.
Machine x86-64 (Wine et MetaTrader 5 ne tournent pas sur ARM, Mac M1 compris, sans émulation).

```bash
git clone <url-du-depot> billy && cd billy
./scripts/init-env.sh          # crée .env (chmod 600) et tire au sort les mots de passe ; il affiche celui de la console
docker compose up -d --build   # 1re fois : ~10 min (Wine, puis MT5 et Python Windows téléchargés au démarrage)
docker compose logs -f mt5     # attendre « The mt5linux server is running on port 8001 »
```

1. **Bureau MT5** : ouvrez http://localhost:3000. Identifiant `VNC_USER` (par défaut `billy`) et mot de passe
   `VNC_PASSWORD` du `.env`. Connectez MetaTrader 5 à un **compte démo** de votre courtier (Fichier > Se connecter
   à un compte de trading). Vous pouvez aussi renseigner `MT5_LOGIN`, `MT5_PASSWORD` et `MT5_SERVER` dans `.env`
   puis lancer `docker compose up -d mt5` : le terminal s'y connectera seul. Activez le bouton **Algo Trading**
   de la barre d'outils, sinon le courtier refusera les ordres de Billy (l'appli Android peut aussi le basculer).
2. **Console** : ouvrez http://localhost:8000 et entrez le mot de passe `ADMIN_PASSWORD`. Le voyant MT5 doit passer
   au vert. Billy démarre en **observation** : il décide en direct et simule ses trades sur un capital papier.
3. **Armer** (facultatif) : l'interrupteur « Moteur » envoie de vrais ordres sur le compte du terminal. Billy refuse
   un compte réel tant que `BILLY_ALLOW_REAL=1` n'est pas dans `.env`.

Arrêter : `docker compose down`. Les données restent dans `./data/mt5` (préfixe Wine, identifiants enregistrés par
MT5) et dans le volume `billy_data` (trades, réglages). `docker compose down -v` efface aussi la base de Billy.

Une 2e instance sur le bitcoin (BTCUSD), branchée sur le même terminal, se lance avec
`docker compose --profile btc up -d`. Elle répond sur http://localhost:8001.

### Le symbole chez votre courtier

Billy trade le symbole `XAUUSD`, tel que le nomment Exness et la plupart des courtiers. Si le vôtre l'appelle
autrement (`GOLD`, `XAUUSD.m`…), changez `SYMBOL` dans `docker-compose.yml`. Le plan a été calibré sur les
spreads d'Exness (compte Pro) : chez un courtier plus cher, le garde-fou de coût écartera plus de trades.

## Configuration (`.env`)

| Variable | Défaut | Effet |
|---|---|---|
| `ADMIN_PASSWORD` | *obligatoire* | Mot de passe de la console et de l'appli |
| `SECRET_KEY` | *obligatoire* | Signe le cookie de session ; le changer déconnecte tout le monde |
| `BILLY_VAULT_KEY` | vide | Clé [Fernet](https://cryptography.io/en/latest/fernet/) du coffre des mots de passe MT5 saisis dans la page Comptes. Vide : Billy n'en garde aucun |
| `VNC_USER`, `VNC_PASSWORD` | `billy`, *obligatoire* | Accès au bureau noVNC |
| `PUID`, `PGID` | 1000 | Propriétaire des fichiers de `./data/mt5` |
| `MT5_LOGIN`, `MT5_PASSWORD`, `MT5_SERVER` | vides | Connexion automatique du terminal au démarrage |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | vides | Notifications Telegram (ouvertures, clôtures, bilan, point de marché toutes les 2 h) |
| `PAPER_CAPITAL` | 25000 | Capital papier du mode observation |
| `BILLY_ALLOW_REAL` | 0 | `1` autorise l'armement sur un compte réel |
| `BILLY_GAIN` | 0.01 | Gain visé par objectif atteint, en part du solde (le lot en découle) |
| `BILLY_MAX_RISK` | 0 | Petit compte : voir [billy/README.md](billy/README.md#taille-des-positions) |

D'autres variables (`SYMBOL`, `BILLY_PAPER_ONLY`, `BILLY_FOLLOW_TERMINAL`, `BILLY_DATABASE_URL`…) sont décrites
dans [billy/README.md](billy/README.md#variables-denvironnement).

## Sécurité

- Les ports sont liés à `127.0.0.1` : ni la console, ni le bureau VNC ne sont joignables depuis le réseau.
- Le pont RPyC (port 8001) n'a **aucune authentification** et accepte `pickle` : qui le joint pilote le terminal,
  et peut exécuter du code dans le conteneur. Il n'est jamais publié, seul le conteneur `billy` le joint par le
  réseau interne du projet. Ne le publiez pas.
- Pour exposer la console sur Internet, placez un reverse proxy HTTPS devant le port 8000 (Caddy, Traefik, nginx),
  ajoutez-y une authentification, et mettez `SESSION_HTTPS_ONLY: "true"`. Pour le bureau VNC, préférez un tunnel
  SSH (`ssh -L 3000:localhost:3000 serveur`).
- La console verrouille une adresse IP après des échecs de connexion répétés. Le mot de passe est comparé à temps
  constant.
- `.env` et `./data/` ne doivent jamais être commités : ils sont dans `.gitignore`.

## Développement

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt matplotlib
PYTHONPATH=research:. .venv/bin/python tests/test_sizing.py   # un test ; voir billy/README.md#tests
cd frontend && npm ci && npm run dev                           # console sur http://localhost:5173, API proxifiée vers :8000
```

## Licence

[MIT](LICENSE).
