"""Stop suiveur progressif (12 octobre 2026) : dès pa × l'objectif atteint, le stop verrouille f0 du meilleur gain,
puis une part croissante jusqu'à f1 à l'objectif. Contre le plan v2, poche par poche, coûts actuels (Pro),
garde-fou recalibré pour chaque variante (plan §5.5). IS = 2015-2021, OOS = 2022-2026.

Usage : PYTHONPATH=research:. .venv/bin/python research/suiveur_progressif.py
"""
import numpy as np

import backtest as bt
from objectifs import asie, evaluate, line, londres, new_york
from report import TARGET_VOL, daily_returns, frame, perf

GRID = [(pa, f0, f1) for pa in (0.25, 0.4, 0.6) for f0, f1 in ((0.3, 0.7), (0.5, 0.8))]

if __name__ == "__main__":
    for name, make, base in (("Asie (objectif +0,25 ATR)", asie(0.25), None),
                             ("Londres (objectif 1,5 × range)", londres(1.5), (1.0, 1.0)),
                             ("New York (objectif 1 × range)", new_york(1), None)):
        tr, cmax = evaluate(make, base)
        print(f"\n=== {name}\n" + line("plan v2", tr, cmax) + f" | suiveur {100 * (tr.why == 'SUIVEUR').mean():.0f} %")
        for g in GRID:
            tr, cmax = evaluate(make, g)
            print(line(f"{g[0]:.0%} {g[1]:.0%}→{g[2]:.0%}", tr, cmax) + f" | suiveur {100 * (tr.why == 'SUIVEUR').mean():.0f} %")

    # Portefeuille à 10 % de volatilité (budgets recalibrés sur 2015-2021) : v2, Londres seul, les trois poches
    make = {"Asie": asie(0.25), "Londres": londres(1.5), "New York": new_york(1)}

    def portfolio(spec):
        tr = {n: evaluate(make[n], t)[0] for n, t in spec.items()}
        risk = {n: 0.01 * (TARGET_VOL / np.sqrt(3)) / (frame({n: daily_returns(bt.split(t)[0], 0.01)})[n].std()
                                                        * np.sqrt(252)) for n, t in tr.items()}
        df = frame({n: daily_returns(t, risk[n]) for n, t in tr.items()})
        p = perf(df.portefeuille)
        win = np.concatenate([t.R.to_numpy() for t in tr.values()]) > 0
        return f"Sharpe {p['Sharpe']:.2f} | {p['CAGR%']:.1f} %/an | DD {p['DDmax%']:.1f} % | gagnants {100 * win.mean():.0f} %"

    v2 = {"Asie": None, "Londres": (1.0, 1.0), "New York": None}
    print("\n=== Portefeuille")
    print("plan v2                      |", portfolio(v2))
    print("progressif à Londres         |", portfolio({**v2, "Londres": (0.25, 0.3, 0.7)}))
    print("v2.1 : progressif partout    |", portfolio({"Asie": (0.6, 0.3, 0.7), "Londres": (0.25, 0.3, 0.7),
                                                      "New York": (0.6, 0.5, 0.8)}))
