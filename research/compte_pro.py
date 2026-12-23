"""Compte Exness Pro réel pour Billy ? (14 octobre 2026) — l'utilisateur a un compte Pro.

Pro : spreads plus bas que le Cent, mais plus petite position 0,01 lot = 1 oz (contre 0,01 oz en Cent).
Plan v2.2, intérêts composés, départs chaque mois depuis 2016, trades en dollars d'aujourd'hui (ATR ~80 $).
- « plan » : lot = solde × g ÷ distance de l'objectif, arrondi à l'once ; trade sauté si le lot tombe à 0.
- « 0,01 lot partout » : comme la démo actuelle, 0,01 lot à chaque signal, quel que soit le solde.

Usage : PYTHONPATH=research:. .venv/bin/python research/compte_pro.py
"""
import numpy as np
import pandas as pd

import backtest as bt
from objectifs import BRUT, MK, asie, londres, new_york

SPEC = {"Asie": (asie(0.25), (0.6, 0.0, 0.0)), "Londres": (londres(1.5), (0.25, 0.3, 0.7)),
        "New York": (new_york(1), (0.6, 0.0, 0.0))}  # v2.2


def trades(mk):
    parts = []
    for n, (make, trail) in SPEC.items():
        cmax = 0.5 * bt.split(bt.simulate(BRUT, make(BRUT), trail=trail))[0].R.mean()
        sigs = bt.cost_guard(make(mk), mk, cmax)
        tp = {mk.t[s[0]]: s[4] for s in sigs}
        tr = bt.simulate(mk, sigs, trail=trail)
        f = 80.0 / mk.atr[np.searchsorted(mk.start, mk.t.searchsorted(tr.t_in), side="right") - 1]
        parts.append(pd.DataFrame({"t": tr.t_in, "pnl": tr.pnl * f, "tp": tr.t_in.map(tp) * f,
                                   "edge": tr.R.mean() * tr.sl * f, "sl": tr.sl * f}))
    return pd.concat(parts).sort_values("t").reset_index(drop=True)


T = trades(MK)  # coûts Pro actuels


def run(b0, g, start, forced, haircut=0.0, cap=None):
    w = T[(T.t >= start) & (T.t < start + pd.DateOffset(months=12))]
    b, peak, dd, low, skip = b0, b0, 0.0, b0, 0
    for pnl, tp, edge, sl in zip(w.pnl, w.tp, w.edge, w.sl):
        oz = 1.0 if forced else np.floor(b * g / tp + 1e-9)  # 0,01 lot = 1 oz
        if oz <= 0 or b <= 0 or (cap and sl > cap * b):  # cap : stop de 0,01 lot ≤ cap × solde (ancien BILLY_MAX_RISK)
            skip += 1
            continue
        b += oz * (pnl - haircut * edge)  # prudent : avantage moyen de la poche divisé par 2
        peak, low = max(peak, b), min(low, b)
        dd = min(dd, b / peak - 1)
    return b, dd, low, skip / max(len(w), 1)


starts = pd.date_range(pd.Timestamp("2016-01-01", tz="UTC"), T.t.max() - pd.DateOffset(months=12), freq="MS")
if __name__ == "__main__":
    print("=== Compte Pro réel, plan v2.2, 12 mois — médiane (prudent) | années en perte | pire DD | moitié perdue | trades sautés")
    for b0 in (200, 500, 1000, 2000, 3000):
        for lab, g, forced in (("plan g = 1 %", 0.01, False), ("plan g = 2 %", 0.02, False), ("0,01 lot partout", 0, True)):
            b, dd, low, sk = np.array([run(b0, g, s, forced) for s in starts]).T
            bp = np.median([run(b0, g, s, forced, 0.5)[0] for s in starts])
            print(f"  {b0:5d} $ | {lab:<16} | {100 * (np.median(b) / b0 - 1):+5.0f} % ({100 * (bp / b0 - 1):+4.0f} %) | {100 * (b < b0).mean():3.0f} % | "
                  f"{100 * max(dd.min(), -1):5.0f} % | {100 * (low <= b0 / 2).mean():3.0f} % | {100 * sk.mean():3.0f} %", flush=True)
