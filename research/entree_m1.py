"""Entrées du scalping sur les seules bougies de 1 minute (21 décembre 2026) — demande de l'utilisateur : « change les
règles d'entrée du scalping, les analyses doivent se baser uniquement sur les bougies de 1 minute ».

Sorties, coûts, 5 positions au plus, filtres de spread et d'historique : ceux de prise_gain.py. Bougie j = dernière
minute terminée, entrée au marché à l'ouverture de j + 1. Entrées testées :
  - couleur      : sens de la dernière bougie ;
  - 2 / 3 bougies: les 2 / 3 dernières de la même couleur ;
  - grande       : corps ≥ 1,5 × l'amplitude moyenne des 20 dernières bougies, dans son sens ;
  - englobante   : corps qui englobe celui de la bougie précédente, de couleur opposée, dans son sens ;
  - contre grande: l'inverse d'une grande bougie (retour).

Usage : [SYMBOL=BTCUSD] PYTHONPATH=research:. .venv/bin/python research/entree_m1.py [depuis]
"""
import numpy as np
import pandas as pd

import prise_gain as pg

mk = pg.mk
o, c = mk.o, mk.c
col = np.sign(c - o)
body = np.abs(c - o)
rng = pd.Series(mk.h - mk.l).rolling(20).mean().to_numpy()
prev = lambda a, n=1: np.concatenate([np.full(n, np.nan), a[:-n]])  # noqa: E731
big = body >= 1.5 * rng
engulf = (col != 0) & (prev(col) == -col) & (np.maximum(o, c) >= np.maximum(prev(o), prev(c))) & \
         (np.minimum(o, c) <= np.minimum(prev(o), prev(c)))
ENTRIES = {
    "couleur": col,
    "2 bougies": np.where(prev(col) == col, col, 0),
    "3 bougies": np.where((prev(col) == col) & (prev(col, 2) == col), col, 0),
    "grande": np.where(big, col, 0),
    "englobante": np.where(engulf, col, 0),
    "contre grande": np.where(big, -col, 0),
}
BASE_OK = pg.cont & (mk.sp <= pg.SPREAD) & ~np.isnan(rng)

if __name__ == "__main__":
    print(f"{pg.bt.SYMBOL} {pg.SINCE:%Y-%m-%d} → {pg.t[-1]:%Y-%m-%d}, $ par position à 0,01 lot, coûts actuels",
          flush=True)
    for name, side in ENTRIES.items():
        pg.SIDE, pg.OK = np.nan_to_num(side), BASE_OK & (np.nan_to_num(side) != 0)
        for rule in ("v3.15 (en prod)", "proposé"):
            tr = pg.run(pg.RULES[rule], pg.SINCE)
            days = (tr.t_in.iloc[-1] - tr.t_in.iloc[0]).days or 1
            w, ls = tr.pnl[tr.pnl > 0], tr.pnl[tr.pnl <= 0]
            by_y = tr.groupby(tr.t_in.dt.year).pnl.sum().round(0).to_dict()
            print(f"{name:<14} | sortie {rule:<16} | {len(tr) / days:4.0f}/jour | {(tr.pnl > 0).mean():5.1%} gagnants "
                  f"(il en faut {-ls.mean() / (w.mean() - ls.mean()):5.1%}) | {tr.pnl.mean():+.3f} $/trade | "
                  f"{tr.pnl.sum() / days * 30:+7.0f} $/mois | par an {by_y}", flush=True)
