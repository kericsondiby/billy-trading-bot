"""Protéger les gains d'un retournement brutal (14 octobre 2026) : stop au point mort (le stop passe au prix
d'entrée dès pa de l'objectif atteint) contre le suiveur progressif v2.1 et le plan v2. Portefeuille à 10 % de
volatilité, coûts actuels (Pro), garde-fou recalibré pour chaque variante.
« Gagnants devenus perdants » : trades passés à mi-chemin de l'objectif puis clos à −0,1 R ou pire.
« Gain rendu » : part moyenne du meilleur gain rendue au marché par ces trades passés à mi-chemin.

Usage : PYTHONPATH=research:. .venv/bin/python research/retournement.py
"""
import numpy as np

import backtest as bt
from objectifs import MK, asie, evaluate, londres, new_york
from report import TARGET_VOL, daily_returns, frame, perf

MAKE = {"Asie": asie(0.25), "Londres": londres(1.5), "New York": new_york(1)}
TGT_R = {"Asie": 0.25, "Londres": 1.5, "New York": 1.0}  # objectif en R (stop : 1 ATR, ou largeur du range)
LON = (0.25, 0.3, 0.7)  # suiveur progressif de Londres (v2.1)
V2 = {"Asie": None, "Londres": (1.0, 1.0), "New York": None}


def mfe_r(tr):
    """Meilleur gain atteint pendant chaque trade, en R."""
    i0, i1 = MK.t.searchsorted(tr.t_in), MK.t.searchsorted(tr.t_out)
    best = [MK.h[a:max(b, a + 1)].max() if d > 0 else MK.al[a:max(b, a + 1)].min() for a, b, d in zip(i0, i1, tr.d)]
    return tr.d.to_numpy() * (np.array(best) - tr.entry.to_numpy()) / tr.sl.to_numpy()


def portfolio(spec):
    tr = {n: evaluate(MAKE[n], t)[0] for n, t in spec.items()}
    risk = {n: 0.01 * (TARGET_VOL / np.sqrt(3)) / (frame({n: daily_returns(bt.split(t)[0], 0.01)})[n].std()
                                                    * np.sqrt(252)) for n, t in tr.items()}
    p = perf(frame({n: daily_returns(t, risk[n]) for n, t in tr.items()}).portefeuille)
    n = sum(len(t) for t in tr.values())
    win = sum((t.R > 0).sum() for t in tr.values())
    m = {k: mfe_r(t) for k, t in tr.items()}
    half = {k: m[k] >= 0.5 * TGT_R[k] for k in tr}
    flipped = sum((half[k] & (tr[k].R.to_numpy() <= -0.1)).sum() for k in tr)
    given = np.concatenate([((m[k] - tr[k].R.to_numpy()) / m[k])[half[k]] for k in tr])
    return (f"{p['CAGR%']:5.1f} %/an | Sharpe {p['Sharpe']:.2f} | DD {p['DDmax%']:6.1f} % | "
            f"gagnants {100 * win / n:3.0f} % | devenus perdants {100 * flipped / n:4.1f} % | gain rendu {100 * given.mean():3.0f} %")


if __name__ == "__main__":
    rows = [("plan v2.0", V2),
            ("suiveur Londres seul", {**V2, "Londres": LON}),
            ("v2.1 : suiveur partout", {"Asie": (0.6, 0.3, 0.7), "Londres": LON, "New York": (0.6, 0.5, 0.8)}),
            ("point mort partout à 50 %", {k: (0.5, 0.0, 0.0) for k in MAKE})]
    rows += [(f"point mort Asie+NY {pa:.0%}, suiveur Londres", {"Asie": (pa, 0.0, 0.0), "Londres": LON,
                                                                 "New York": (pa, 0.0, 0.0)}) for pa in (0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9)]
    rows += [("v3.0 : suiveur Londres partout", {k: LON for k in MAKE}),
             ("v3.2 : point mort 3 $/30 %, suiveur 60 %", {k: (0.3, 3.0, 0.6, 0.3, 0.7) for k in MAKE})]
    for lab, spec in rows:
        print(f"{lab:>38} | {portfolio(spec)}", flush=True)
