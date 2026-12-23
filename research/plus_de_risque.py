"""Plus de risque pour plus de gains ? (14 octobre 2026) — étude de la proposition de l'utilisateur, plan v2.2.

1. Lots plus gros : gain visé par trade g plus haut (compte Cent, départ 100 $, intérêts composés).
2. Miser plus quand l'analyse est « sûre » : une condition mesurable à l'entrée annonce-t-elle de meilleurs
   trades, en calibrage (2015-2021) ET en contrôle (2022-2026) ?
3. Plusieurs positions : ajouter une 2e position quand le trade a fait 60 % du chemin vers l'objectif
   (stop de l'ajout au prix d'entrée de la 1re, même objectif, même heure de sortie).

Usage : PYTHONPATH=research:. .venv/bin/python research/plus_de_risque.py
"""
import numpy as np
import pandas as pd

import backtest as bt
from composes import run, starts
from objectifs import MK, asie, evaluate, londres, new_york

TRAIL = {"Asie": (0.6, 0.0, 0.0), "Londres": (0.25, 0.3, 0.7), "New York": (0.6, 0.0, 0.0)}  # v2.2
MAKE = {"Asie": asie(0.25), "Londres": londres(1.5), "New York": new_york(1)}
YEARS = (MK.t[-1] - MK.t[0]).days / 365.25


def lots():
    print("=== 1. Lots plus gros : gain visé par trade g (compte Cent, départ 100 $)")
    print("     g   | 12 mois : médiane (prudent) | en perte | pire DD | DD ≤ −50 % | 36 mois : médiane | 1 stop Asie | arrêt −24 g")
    for g in (0.01, 0.015, 0.02, 0.03, 0.04, 0.05, 0.07, 0.10):
        b, dd, _ = np.array([run(100, g, s, 12, 0) for s in starts(12)]).T
        bp = np.array([run(100, g, s, 12, 0.5)[0] for s in starts(12)])
        b36 = np.array([run(100, g, s, 36, 0)[0] for s in starts(36)])
        print(f"  {100 * g:4.1f} % | {np.median(b) - 100:+6.0f} % ({np.median(bp) - 100:+5.0f} %) | {100 * (b < 100).mean():6.0f} % | "
              f"{100 * max(dd.min(), -1):5.0f} % | {100 * (dd <= -0.5).mean():8.0f} % | {np.median(b36):10.0f} $ | "
              f"{-400 * g:8.0f} % | {-2400 * g:6.0f} %", flush=True)


def trades(name):
    tr, _ = evaluate(MAKE[name], TRAIL[name])
    k = np.searchsorted(MK.start, MK.t.searchsorted(tr.t_in), side="right") - 1
    med = pd.Series(MK.atr).rolling(100, min_periods=20).median().shift(1).to_numpy()
    return tr.assign(trend=tr.d.to_numpy() * MK.trend[k], width=tr.sl.to_numpy() / MK.atr[k],
                     vol=MK.atr[k] / med[k], oos=(tr.t_in >= bt.OOS).to_numpy())


def bucket(tr, mask, lab):
    a, b = tr.R[mask & ~tr.oos], tr.R[mask & tr.oos]
    return f"    {lab:<34} | {len(a):4d} / {len(b):4d} trades | R moyen {a.mean():+.3f} / {b.mean():+.3f}"


def conviction():
    print("\n=== 2. Analyse « sûre » ? R moyen par condition à l'entrée — calibrage 2015-2021 / contrôle 2022-2026")
    for name in MAKE:
        tr = trades(name)
        print(f"  {name}\n" + bucket(tr, np.ones(len(tr), bool), "tous les trades"))
        if name != "New York":  # New York ne trade déjà que dans le sens de la tendance
            print(bucket(tr, tr.trend > 0, "dans le sens de la tendance"))
            print(bucket(tr, tr.trend <= 0, "contre la tendance ou sans tendance"))
        if name != "Asie":
            q1, q2 = tr.width[~tr.oos].quantile([1 / 3, 2 / 3])
            print(bucket(tr, tr.width <= q1, "range étroit (tiers bas)"))
            print(bucket(tr, tr.width >= q2, "range large (tiers haut)"))
        print(bucket(tr, tr.vol >= 1, "volatilité au-dessus de sa médiane"))
        print(bucket(tr, tr.vol < 1, "volatilité sous sa médiane"), flush=True)


def pyramide(frac=0.6):
    print(f"\n=== 3. 2e position à {frac:.0%} du chemin vers l'objectif (stop au prix d'entrée de la 1re, même objectif)")
    for name in MAKE:
        make, trail = MAKE[name], TRAIL[name]
        _, cmax = evaluate(make, trail)
        sigs = bt.cost_guard(make(MK), MK, cmax)
        base = bt.simulate(MK, sigs, trail=trail)
        sig = {MK.t[s[0]]: s for s in sigs}
        adds, tgt = [], []
        for t_in, t_out, d, e in zip(base.t_in, base.t_out, base.d, base.entry):
            _, _, _, _, T, ix = sig[t_in]
            j0, j1 = MK.t.searchsorted(t_in) + 1, MK.t.searchsorted(t_out)
            lvl = e + d * frac * T
            hit = np.flatnonzero(MK.h[j0:j1 + 1] >= lvl) if d > 0 else np.flatnonzero(MK.al[j0:j1 + 1] <= lvl)
            if not len(hit):
                continue
            j = j0 + hit[0]
            px = lvl + d * (MK.sp[j] + MK.slip[j])  # achat au prix ask, vente au bid, plus le glissement
            sl, tp = d * (px - e), T - d * (px - e)
            if ix > j and sl > 0 and tp > 0:
                adds.append((j, px, d, sl, tp, ix))
                tgt.append(T)
        add = bt.simulate(MK, adds)
        g_add = add.pnl.to_numpy() / np.array(tgt)  # en g : la 1re position gagne +1 g à l'objectif, l'ajout a la même taille
        g_base = base.pnl.to_numpy() / np.array([sig[t][4] for t in base.t_in])
        oos = (add.t_in >= bt.OOS).to_numpy()
        print(f"  {name:<9} | ajout sur {100 * len(add) / len(base):3.0f} % des trades | objectif atteint {100 * (add.why == 'TP').mean():3.0f} % | "
              f"ajout moyen {g_add[~oos].mean():+.3f} g / {g_add[oos].mean():+.3f} g | "
              f"par an : poche {g_base.sum() / YEARS:+5.1f} g, ajouts {g_add.sum() / YEARS:+5.1f} g", flush=True)


if __name__ == "__main__":
    lots()
    conviction()
    pyramide()
