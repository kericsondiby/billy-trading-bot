# `research/` : recherche reproductible

Tout ce qui a servi à construire le plan de trading ([docs/PLAN_DE_TRADING.md](../docs/PLAN_DE_TRADING.md)) :
téléchargement des ticks, simulateur, grilles de paramètres et études. Le moteur réutilise `backtest.py` (classe
`Market`, `stop_path`) pour que backtest et production ne divergent pas.

## Installer et télécharger les données

```bash
# depuis la racine du dépôt
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt matplotlib
cd research
../.venv/bin/python fetch_ticks.py XAUUSD 2015   # ~30 min, ~3,4 Go téléchargés, ~360 Mo gardés dans data/m1/
```

`fetch_ticks.py` lit l'archive publique de ticks d'Exness (`ticks.ex2archive.com`, bid et ask réels) et agrège
chaque mois en bougies d'une minute (`data/m1/<SYMBOLE>_AAAA_MM.pkl`). Il est relançable : les mois déjà faits
sont sautés. `data/` n'est pas versionné.

## Scripts

| Script | Étude |
|---|---|
| `test_backtest.py` | Auto-contrôle du simulateur (à lancer en premier) |
| `backtest.py diag` / `grid` | Dérives par séance et par heure ; grille de 218 configurations × 3 régimes de coûts |
| `summary.py`, `report.py robust` / `final` / `suiveur` | Robustesse par famille, voisinage des paramètres, règles finales et Monte-Carlo, stop suiveur |
| `objectifs.py`, `plan_objectif.py`, `duree.py` | Sorties sur objectif, durée des positions (plan §4.8) |
| `composes.py`, `compte_pro.py`, `plus_de_risque.py` | Lot calculé sur l'objectif, intérêts composés, petit compte, plus de risque (§4.9, §4.11) |
| `suiveur_progressif.py`, `retournement.py` | Point mort et stop suiveur progressif (§4.10) |
| `scalping.py`, `scalp_*.py`, `entree_m1.py`, `prise_gain.py`, `tendance.py` | Variantes de scalping (toutes perdantes après coûts) |
| `btc.py` | Le plan appliqué au BTCUSD (`SYMBOL=BTCUSD`) |
| `modele_ia.py` | Essai d'un modèle d'apprentissage automatique sur les mêmes données (`pip install scikit-learn`) |

Chaque script décrit son usage dans sa docstring ; par exemple :

```bash
PYTHONPATH=research:. .venv/bin/python research/suiveur_progressif.py
```

`results/` garde les sorties texte de certaines études.

## Ce qu'il faut garder en tête

- 218 configurations ont été essayées et 2022-2026 a servi à juger la robustesse : ce n'est plus un
  hors-échantillon vierge (plan §9).
- Les ticks sont agrégés à la minute ; à l'intérieur d'une minute, l'ordre des événements est supposé défavorable.
- Les coûts sont ceux d'un compte Exness Pro : chez un autre courtier, mesurez le spread avant de conclure.
