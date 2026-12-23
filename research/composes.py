"""Plan objectif + lot calculé sur l'objectif + intérêts composés, compte Standard Cent.

lot (oz) = arrondi_inférieur(solde × g / distance_objectif_$, 0,01 oz)   -> objectif atteint = +g % du solde
Le solde est relu à chaque trade (intérêts composés). Spread Cent supposé = Standard (0,26 $). Trades en
dollars d'aujourd'hui (ATR ~80 $). Départs : chaque mois depuis 2016. Prudent = avantage divisé par 2.

Usage : PYTHONPATH=research:. .venv/bin/python research/composes.py
"""
import numpy as np
import pandas as pd

import backtest as bt
from objectifs import BRUT, asie, base, londres, new_york

CENT = bt.modern_costs(base, 0.26 / 4300, bt.MODERN_SLIP)
# v2.2 : point mort dès 60 % en Asie et à New York, suiveur progressif à Londres (plan §4.10)
SPEC = {"Asie": (asie(0.25), (0.6, 0.0, 0.0)), "Londres": (londres(1.5), (0.25, 0.3, 0.7)),
        "New York": (new_york(1), (0.6, 0.0, 0.0))}

parts = []
for n, (make, trail) in SPEC.items():
    cmax = 0.5 * bt.split(bt.simulate(BRUT, make(BRUT), trail=trail))[0].R.mean()
    sigs = bt.cost_guard(make(CENT), CENT, cmax)
    tp = {CENT.t[s[0]]: s[4] for s in sigs}
    tr = bt.simulate(CENT, sigs, trail=trail)
    i = CENT.t.searchsorted(tr.t_in)
    f = 80.0 / CENT.atr[np.searchsorted(CENT.start, i, side="right") - 1]
    parts.append(pd.DataFrame({"t": tr.t_in, "sleeve": n, "pnl": tr.pnl * f, "tp": tr.t_in.map(tp) * f,
                               "edge": tr.R.mean() * tr.sl * f}))
T = pd.concat(parts).sort_values("t").reset_index(drop=True)
END = T.t.max()


def run(b0, g, start, months, haircut):
    w = T[(T.t >= start) & (T.t < start + pd.DateOffset(months=months))]
    b, peak, dd, skip = b0, b0, 0.0, 0
    for pnl, tp, edge in zip(w.pnl, w.tp, w.edge):
        oz = np.floor(b * g / tp / 0.01 + 1e-9) * 0.01
        if oz <= 0:
            skip += 1
            continue
        b += oz * (pnl - haircut * edge)
        peak = max(peak, b)
        dd = min(dd, b / peak - 1)
    return b, dd, skip / max(len(w), 1)


def starts(months):
    return pd.date_range(pd.Timestamp("2016-01-01", tz="UTC"), END - pd.DateOffset(months=months), freq="MS")


if __name__ == "__main__":
    G = (0.005, 0.01, 0.015, 0.02)
    print("=== Choix du gain visé par trade g — départ 100 $, 12 mois")
    print("   g     | rendement médian (prudent) | 1 année sur 10 | en perte | DD médian | DD 1 fois/20 | pire DD | trades sautés")
    for g in G:
        b, dd, sk = np.array([run(100, g, s, 12, 0) for s in starts(12)]).T
        bp = np.array([run(100, g, s, 12, 0.5)[0] for s in starts(12)])
        print(f"  {100 * g:4.1f} % | {np.median(b) - 100:+5.0f} % ({np.median(bp) - 100:+4.0f} %) | {np.percentile(b, 10) - 100:+5.0f} % | "
              f"{100 * (b < 100).mean():3.0f} % | {100 * np.median(dd):4.0f} % | {100 * np.percentile(dd, 5):4.0f} % | "
              f"{100 * dd.min():4.0f} % | {100 * sk.mean():3.0f} %")

    print("\n=== Intérêts composés depuis 100 $ : solde après N mois — 1 fois sur 10 / médiane / 9 fois sur 10 [médiane prudente]")
    for g in G:
        cells = []
        for m in (3, 6, 12, 24, 36):
            b = np.array([run(100, g, s, m, 0)[0] for s in starts(m)])
            bp = np.median([run(100, g, s, m, 0.5)[0] for s in starts(m)])
            cells.append(f"{m} mois : {np.percentile(b, 10):.0f} / {np.median(b):.0f} / {np.percentile(b, 90):.0f} [{bp:.0f}]")
        print(f"  g = {100 * g:.1f} % | " + " | ".join(cells))
