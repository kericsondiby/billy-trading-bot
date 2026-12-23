# `mt5/` : MetaTrader 5 sous Wine, bureau noVNC et pont RPyC

MetaTrader 5 n'existe que pour Windows, et son module Python (`MetaTrader5`) ne fonctionne qu'avec un Python
Windows sur la même machine que le terminal. Cette image fait tourner les deux sous Wine, dans un bureau
accessible depuis le navigateur, et expose le module à Billy par RPyC.

```
conteneur mt5
├── bureau KasmVNC / noVNC (port 3000)  ← vous, depuis le navigateur
├── Wine 10.0
│   ├── terminal64.exe (MetaTrader 5) + EA DataBridge
│   └── Python 3.9 Windows : MetaTrader5, rpyc, numpy…
│       └── fix/rpyc_server.py (port 8001)  ← Billy
└── /config (volume ./data/mt5) : préfixe Wine, terminal installé, identifiants enregistrés par MT5
```

L'image reprend [gmag11/MetaTrader5-Docker](https://github.com/gmag11/MetaTrader5-Docker) v2.3 (base
[linuxserver/baseimage-kasmvnc](https://github.com/linuxserver/docker-baseimage-kasmvnc)), avec la base et Wine
figés pour que deux constructions donnent la même image.

## Fichiers

| Fichier | Rôle |
|---|---|
| `Dockerfile` | Base KasmVNC Debian bookworm (figée par empreinte), WineHQ 10.0 (figé) |
| `Metatrader/start.sh` | Lancé par le bureau au démarrage : installe ce qui manque, lance MT5 puis le pont |
| `fix/rpyc_server.py` | Pont RPyC : expose le module MetaTrader5 et convertit l'heure du courtier en UTC |
| `fix/DataBridge.mq5` (+ `.ex5` compilé) | Expert Advisor : écrit le décalage horaire du courtier, le calendrier et les news dans `MQL5/Files` |
| `defaults/autostart`, `defaults/menu.xml` | Lancement de `start.sh` à l'ouverture du bureau, menu clic droit (xterm, MT5) |

## Premier démarrage

`start.sh` est idempotent : il saute chaque étape déjà faite dans le préfixe (`./data/mt5`).

1. Wine Mono.
2. MetaTrader 5 (installateur officiel `mt5setup.exe`). La mise à jour automatique du terminal est bloquée.
3. Copie de l'EA DataBridge dans `MQL5/Experts`.
4. `config.ini` : si `MT5_LOGIN`, `MT5_PASSWORD` et `MT5_SERVER` sont définis, le terminal s'y connecte ; sinon il
   démarre sans compte et vous vous connectez depuis le bureau. Un `servers.dat` ou un `config.ini` monté dans
   `/fix` est aussi pris en compte.
5. Python 3.9 32 bits pour Windows.
6. Paquets Python Windows, versions figées (`MetaTrader5==5.0.36`, `rpyc==6.0.2`, `numpy==1.26.4`…). PyPI
   n'est contacté que s'il en manque un.
7. Le pont RPyC, lancé avec le Python Windows.

Comptez une dizaine de minutes la première fois, quelques secondes ensuite. Suivi :
`docker compose logs -f mt5`, jusqu'à « The mt5linux server is running on port 8001 ».

## Le bureau VNC

http://localhost:3000, identifiant `VNC_USER` et mot de passe `VNC_PASSWORD` du `.env`.

- Se connecter à un compte : Fichier > Se connecter à un compte de trading. Cochez « Enregistrer le mot de passe »
  pour que Billy puisse ensuite y reconnecter le terminal sans connaître le mot de passe.
- Le bouton **Algo Trading** de la barre d'outils doit être vert : sinon le courtier refuse les ordres des robots.
- Si le terminal a été fermé : clic droit sur le bureau > Metatrader 5.

## Le pont RPyC

`rpyc_server.py` est un `ThreadedServer` RPyC sur le port 8001.

- `exposed_call(nom, *args, **kwargs)` appelle `MetaTrader5.<nom>` et renvoie le résultat sérialisé (dict, liste
  ou tableau numpy), ou `{"error", "code", "method"}` en cas d'échec.
- Les dates passées à `copy_rates_*`, `copy_ticks_*` et `history_*_get` sont converties d'UTC vers l'heure du
  courtier, et les champs `time*` des résultats dans l'autre sens. Le fuseau du serveur est déduit du décalage
  écrit par DataBridge (`broker_offset.txt`) parmi une liste de fuseaux courants (Chypre, Athènes, Londres,
  New York, UTC…).
- `exposed_broker_tz()` et `exposed_get_broker_time_as_utc()` donnent le fuseau et l'heure du courtier.
- `login` est journalisé avec le mot de passe masqué.
- `exposed_algo_trading(enable)` lit ou bascule le bouton Algo Trading du terminal (commande du menu envoyée à la
  fenêtre de MT5).

**Sécurité.** Le pont n'a pas d'authentification et accepte `pickle` et les attributs publics : quiconque le joint
pilote le compte et peut exécuter du code dans le conteneur. Le `docker-compose.yml` ne publie que le port 3000,
sur `127.0.0.1`. Ne publiez jamais le port 8001.

Essai depuis l'hôte, en publiant temporairement `127.0.0.1:8001:8001` :

```python
import rpyc
c = rpyc.connect("127.0.0.1", 8001, config={"allow_pickle": True, "allow_public_attrs": True})
print(c.root.call("terminal_info"))
print(c.root.call("symbol_info_tick", "XAUUSD"))
```

## Utiliser l'image seule

L'image ne dépend pas de Billy : n'importe quel programme Python peut piloter MT5 par le pont.

```bash
docker build -t billy-mt5:local mt5/
docker run -d --name mt5 --shm-size 1g -e CUSTOM_USER=moi -e PASSWORD=secret \
  -v "$PWD/data/mt5:/config" -p 127.0.0.1:3000:3000 billy-mt5:local
```

## Dépannage

| Symptôme | Piste |
|---|---|
| Écran noir ou bureau vide | Attendre la fin de l'installation (`docker compose logs -f mt5`) ; clic droit > Metatrader 5 |
| Billy affiche « MT5 : erreur » | Le pont n'est pas encore lancé, ou le terminal n'est connecté à aucun compte |
| `Invalid "sl" argument` | Un `numpy.float64` est passé par RPyC : Billy convertit déjà ses arguments, faites de même dans votre code |
| Ordres refusés, code 10027 | Le bouton Algo Trading est coupé |
| Réinstaller de zéro | `docker compose down`, supprimer `./data/mt5`, relancer |
