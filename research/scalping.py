"""Billy peut-il scalper ? (14 octobre 2026) — question de l'utilisateur.

1. Coût d'un aller-retour (spread + 2 glissements, coûts Pro actuels) face au mouvement typique de l'or
   sur 1, 5, 15 et 60 minutes.
2. Accélérations brusques (bougie d'une minute ≥ 3 × la médiane des 60 minutes précédentes) : le prix
   continue-t-il (scalping de momentum) ou revient-il (retour à la moyenne) assez pour couvrir le coût ?
   Calibrage 2015-2021 / contrôle 2022-2026.

Usage : PYTHONPATH=research:. .venv/bin/python research/scalping.py
"""
import numpy as np
import pandas as pd

import backtest as bt
from objectifs import MK

c, t = MK.c, MK.t
cost = MK.sp + 2 * MK.slip  # aller-retour : spread payé une fois, glissement à l'entrée et à la sortie
recent = np.asarray(t >= pd.Timestamp("2025-01-01", tz="UTC"))


def gap_free(n):
    """Minutes i où les n minutes suivantes se suivent sans trou (pas de week-end ni de coupure)."""
    ok = np.zeros(len(t), bool)
    ok[:-n] = (t[n:] - t[:-n]).to_numpy() == np.timedelta64(n, "m")
    return ok


print("=== 1. Mouvement typique de l'or contre le coût d'un aller-retour (2025-2026)")
med_cost = np.median(cost[recent])
for n in (1, 5, 15, 60):
    ok = gap_free(n) & recent
    move = np.abs(c[n:] - c[:-n])[ok[:-n]]
    print(f"  {n:2d} min : mouvement médian {np.median(move):5.2f} $ | coût {med_cost:.2f} $ = {100 * med_cost / np.median(move):3.0f} % du mouvement")

print("\n=== 2. Après une accélération brusque : continuation moyenne (en $) contre le coût, calibrage / contrôle")
r1 = np.diff(c, prepend=c[0])
base = pd.Series(np.abs(r1)).rolling(60).median().shift(1).to_numpy()
burst = (np.abs(r1) >= 3 * base) & (base > 0) & gap_free(1)
oos = np.asarray(t >= bt.OOS)
years = {False: (bt.OOS - t[0]).days / 365.25, True: (t[-1] - bt.OOS).days / 365.25}
for n in (1, 5, 15):
    ok = burst & gap_free(n)
    ok[-n:] = False
    i = np.flatnonzero(ok)
    cont = np.sign(r1[i]) * (c[i + n] - c[i])  # > 0 : le prix continue dans le sens de l'accélération
    cells = []
    for per in (False, True):
        m = oos[i] == per
        net_mom, net_rev = cont[m].mean() - cost[i][m].mean(), -cont[m].mean() - cost[i][m].mean()
        cells.append(f"{m.sum() / years[per]:5.0f}/an, continuation {cont[m].mean():+.3f} $, coût {cost[i][m].mean():.3f} $ "
                     f"→ net momentum {net_mom:+.3f} $, retour {net_rev:+.3f} $")
    print(f"  sortie après {n:2d} min | " + " || ".join(cells))
