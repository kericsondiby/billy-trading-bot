# `billy/` : moteur, API et base

Un seul processus Python sert tout : le moteur de trading tourne dans un thread (boucle d'une seconde) et
FastAPI sert l'API, le WebSocket et la console React compilée (`frontend/dist`). Lancez-le avec **un seul worker**.

| Fichier | Contenu |
|---|---|
| `engine.py` | Décisions des poches, taille des positions, ordres MT5, protection des gains, coupe-circuits, comptes, Telegram |
| `web.py` | API REST, WebSocket `/ws`, authentification, page `/plan`, service des fichiers de la console |
| `db.py` | Connexion SQLite (par défaut) ou Postgres, avec le même SQL |

Les règles de décision réutilisent les structures de [`research/backtest.py`](../research/backtest.py) (classe
`Market`, `stop_path`) : `tests/test_fidelite.py` vérifie, minute par minute, que le moteur reproduit les signaux
du backtest (5 942 trades identiques sur 5 945 depuis 2016).

## Fonctionnement

### Les deux modes

- **Observation** (par défaut) : Billy lit les prix du terminal MT5, prend ses décisions en direct et simule les
  trades sur un capital papier (`PAPER_CAPITAL`). Aucun ordre n'est envoyé.
- **Armé** (interrupteur « Moteur » de la console) : ordres réels sur le compte connecté au terminal, stop et
  objectif posés côté serveur. Chaque poche a son numéro magique (Asie 7101, Londres 7102, New York 7103,
  scalping 7104) : Billy ne touche jamais aux autres positions du compte.
  - Comptes **démo** seulement, sauf si `BILLY_ALLOW_REAL=1`.
  - L'armement est refusé si le bouton Algo Trading du terminal est coupé.
  - `active` et le niveau de risque sont gardés en base : un redémarrage ne désarme pas Billy.

### Les trois poches (plan §5)

| Poche | Entrée | Stop | Objectif | Sortie à l'heure |
|---|---|---|---|---|
| Asie | achat à 19:00 New York, du lundi au jeudi soir | 1 ATR14 | +0,25 ATR14 | 02:00 NY |
| Londres | 1re cassure du range 00:00-08:00 Londres, entre 08:00 et 13:00 Londres ; pas si le range dépasse 1 ATR14 | autre côté du range | 1,5 × le range | 16:30 NY |
| New York | 1re cassure du range 09:30-10:00 NY, entre 10:00 et 12:00, dans le sens de la tendance (clôture vs SMA20) | autre côté du range | 1 × le range | 16:30 NY |

- Un trade au plus par poche et par jour, pas de trading les jours fériés américains.
- **Garde-fou de coût** : pas d'entrée si `(spread + 0,10 $) / distance` dépasse le seuil de la poche (plan §5.5).
- **Protection des gains** (plan §4.10) : dès 3 $ de gain ou 30 % du chemin vers l'objectif, le stop passe au prix
  d'entrée ; dès 60 %, un stop suiveur progressif verrouille 30 % du meilleur gain, puis jusqu'à 70 % à l'objectif.
  Le stop ne recule jamais.
- Toute position encore ouverte est fermée à **16:30 New York**.

### Taille des positions

`lot = solde × g ÷ (distance de l'objectif × taille du contrat)`, arrondi vers le bas au pas du symbole.

- `g` = `BILLY_GAIN` (1 % par défaut) : un objectif atteint rapporte +g du solde, quelle que soit la poche. Le
  niveau de risque de la console applique ¼, ½ ou 1 à 10 × g.
- Le solde est relu à chaque trade : les gains sont réinvestis.
- Si le lot calculé tombe sous le minimum, Billy **ne prend pas** le trade, sauf avec `BILLY_MAX_RISK` :
  - `0` (défaut) : plan strict ;
  - une fraction, par exemple `0.30` : Billy prend 0,01 lot si la perte au stop reste sous 30 % du solde ;
  - `1` : 0,01 lot à chaque signal, même si le stop dépasse le solde (seul le stop-out du courtier borne la perte).
  Une simulation du plan (§4.9) ruine un compte de 100 $ dans plus d'un cas sur deux en un an avec ce réglage.

### Coupe-circuits (plan §5.6)

| Déclencheur | Action |
|---|---|
| Perte du jour ≤ −6 g | Tout fermer, plus de trade jusqu'au lendemain |
| Drawdown ≤ −18 g | Gain visé divisé par 2 jusqu'à un nouveau plus haut |
| Drawdown ≤ −24 g | Arrêt complet |

### Scalping (option, perdant en backtest)

Le bouton « Scalping » de la console propose quatre modes : **éteint** (défaut), **combiné** (les poches et le
scalping), **pur** (scalping seul) et **agressif** (contre-pied de la bougie d'une minute précédente, jusqu'à
5 positions). Tous sont **perdants après coûts** sur l'historique (`research/scalp_*.py`, plan §5.7) ; ils sont
gardés pour l'expérimentation sur compte démo.

### Comptes et terminal

- La page **Comptes** liste les comptes MT5 connus et choisit le compte actif. Billy connecte alors le terminal à
  ce compte (`login` du module MetaTrader5) et revient en observation.
- Mot de passe : saisi dans la page Comptes, il est chiffré dans la base avec `BILLY_VAULT_KEY` (Fernet). Sans clé,
  Billy n'en garde aucun et le terminal utilise les mots de passe qu'il a lui-même enregistrés (connexion faite
  une fois depuis le bureau VNC, case « Enregistrer le mot de passe » cochée).
- Après une erreur MT5, Billy reconnecte le terminal au compte actif, au plus une fois toutes les 2 minutes.
- `BILLY_FOLLOW_TERMINAL=1` (instance BTC) : l'instance suit le compte du terminal sans jamais le changer.
- `BILLY_PAPER_ONLY=1` : instance d'essai, l'armement et le changement de compte sont refusés.

### Notifications Telegram

Avec `TELEGRAM_BOT_TOKEN` et `TELEGRAM_CHAT_ID`, Billy envoie (sans jamais lire de message) : démarrage, armement,
pertes de connexion MT5, ouvertures et clôtures, positions écartées, coupe-circuits, bilan quotidien à 16:45 NY et,
marché ouvert, un point de marché toutes les 2 h. Les envois passent par une file et un thread dédiés : un Telegram
lent ne bloque jamais le moteur.

## Variables d'environnement

| Variable | Défaut | Effet |
|---|---|---|
| `ADMIN_PASSWORD` | *obligatoire* | Mot de passe de la console |
| `SECRET_KEY` | *obligatoire* | Clé de signature du cookie de session (7 jours) |
| `SESSION_HTTPS_ONLY` | `true` | Cookie `Secure` ; `false` pour servir en http hors localhost |
| `MT5_HOST`, `MT5_PORT` | `mt5`, `8001` | Adresse du pont RPyC |
| `SYMBOL` | `XAUUSD` | `XAUUSD` ou `BTCUSD` (taille de contrat, glissement et spread maximal du scalping en dépendent) |
| `PAPER_CAPITAL` | `25000` | Capital papier du mode observation |
| `BILLY_ALLOW_REAL` | `0` | `1` autorise l'armement sur un compte réel |
| `BILLY_GAIN` | `0.01` | Gain visé par objectif atteint |
| `BILLY_MAX_RISK` | `0` | Petit compte, voir plus haut |
| `BILLY_PAPER_ONLY` | `0` | `1` : instance d'essai, armement refusé |
| `BILLY_FOLLOW_TERMINAL` | `0` | `1` : suit le compte du terminal sans le changer |
| `BILLY_VAULT_KEY` | vide | Clé Fernet du coffre des mots de passe MT5 |
| `BILLY_DB` | `var/billy.db` | Fichier SQLite (dans l'image : `/app/var/billy.db`, volume `billy_data`) |
| `BILLY_DATABASE_URL` | vide | URL `postgresql://…` : remplace SQLite |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | vides | Notifications |

Générer une clé Fernet : `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`.

## API

Toutes les routes `/api/*` (sauf `auth` et `health`) demandent le cookie de session obtenu par `/api/auth/login`.

| Méthode et route | Rôle |
|---|---|
| `POST /api/auth/login` `{"password"}` | Ouvre la session. 8 échecs en 15 min depuis une IP la bloquent 5 min |
| `POST /api/auth/logout`, `GET /api/auth/me` | Ferme la session, état de la session |
| `GET /health` | Santé du processus (healthcheck Docker) |
| `GET /api/status` | Instantané complet : compte, MT5, poches, positions, niveaux, journal |
| `GET /api/chart-data?tf=M1…D1` | Bougies du graphique |
| `GET /api/history/deals` | Historique des trades |
| `POST /api/bot/toggle` | Arme ou désarme |
| `POST /api/risk` `{"risk"}` | Niveau de risque (0,25, 0,5 ou 1 à 10 × g) |
| `POST /api/scalp` `{"mode"}` | `off`, `combine`, `pure` ou `agressif` |
| `POST /api/mt5/algo-trading` `{"enable"}` | Bascule le bouton Algo Trading du terminal |
| `POST /api/positions/close-all` | Ferme toutes les positions de Billy |
| `GET/POST /api/accounts`, `DELETE /api/accounts/{login}`, `POST /api/accounts/{login}/activate` | Comptes MT5 |
| `WS /ws` | Pousse l'état toutes les 1,5 s. Sans la bibliothèque `websockets` dans l'image, la console se rabat sur `GET /api/status` toutes les 3 s |
| `GET /plan` | Le plan de trading rendu en HTML |

## Base de données

Tables : `trades` (trades réels et papier), `decisions` (une ligne par poche et par jour), `events` (journal),
`settings` (armement, risque, scalping, créneaux déjà notifiés) et `accounts` (comptes MT5, mot de passe chiffré).
Sauvegarde SQLite : `docker compose exec billy python -c "import sqlite3; sqlite3.connect('/app/var/billy.db').backup(sqlite3.connect('/app/var/sauvegarde.db'))"`.

## Tests

Les tests sont des scripts autonomes à base d'`assert`, sans MT5 (le terminal est simulé) :

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
for t in tests/test_*.py; do case $t in *fidelite*) continue;; esac; PYTHONPATH=research:. .venv/bin/python "$t" || break; done
```

`tests/test_fidelite.py 2024` compare moteur et backtest sur une année : il demande l'historique de ticks
(`research/fetch_ticks.py`, voir [research/README.md](../research/README.md)). Les autres tests n'en ont pas besoin.
