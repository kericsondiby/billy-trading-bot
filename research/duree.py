"""Durée de détention : que deviennent R et Sharpe si on sort au plus tard H heures après l'entrée ?
Plan du 8 octobre (sans objectif à Londres ni en Asie), coûts actuels (Pro), garde-fou et stop suiveur.
IS = 2015-2021, OOS = 2022-2026. Conclusion (plan §4.8) : la durée est le prix du gain, on ne la coupe pas.

Usage : PYTHONPATH=research:. .venv/bin/python research/duree.py
"""
import numpy as np
import pandas as pd

import backtest as bt

CMAX = {"Asie": 0.0084, "Londres": 0.0429, "New York": 0.0417}  # = billy/engine.py
TRAIL = {"Londres": (1.0, 1.0)}
SLEEVES = {  # = research/report.py
    "Asie": (bt.asian_drift, dict(entry=(19, 0), exit=(2, 0), ksl=1.0, trend=0, sunday=False)),
    "Londres": (bt.london_breakout, dict(tp=0.0, slf=1.0, until=13 * 60, trend=0)),
    "New York": (bt.ny_orb, dict(start=(9, 30), length=30, tp=1.0, slf=1.0, trend=1)),
}
mk = bt.modern_costs(bt.load())


def cap(sigs, hours):
    """Sortie forcée H heures après l'entrée (ou à la sortie du plan si elle vient avant)."""
    if hours is None:
        return sigs
    i = np.array([s[0] for s in sigs])
    lim = mk.t.searchsorted(mk.t[i] + pd.Timedelta(hours=hours))
    return [(*s[:5], min(s[5], j)) for s, j in zip(sigs, lim)]


for name, (fn, p) in SLEEVES.items():
    sigs = bt.cost_guard(fn(mk, **p), mk, CMAX[name])
    print(f"\n=== {name} ({len(sigs)} trades)")
    print("  sortie max | R moy IS / OOS   | Sharpe IS / OOS | durée moy | sorties (heure / stop / objectif / suiveur)")
    for h in (0.5, 1, 2, 3, 4, 5, 6, 8, 10, None):
        tr = bt.simulate(mk, cap(sigs, h), trail=TRAIL.get(name))
        si, so = (bt.stats(x) for x in bt.split(tr))
        dur = ((tr.t_out - tr.t_in).dt.total_seconds() / 3600).mean()
        why = tr.why.value_counts(normalize=True)
        mix = " / ".join(f"{100 * why.get(k, 0):.0f}" for k in ("TIME", "SL", "TP", "SUIVEUR"))
        lab = "plan" if h is None else f"{h:g} h"
        print(f"  {lab:>10} | {si['R_moy']:+.3f} / {so['R_moy']:+.3f} | {si['Sharpe']:5.2f} / {so['Sharpe']:5.2f} "
              f"| {dur:5.1f} h  | {mix}")



# Suite : objectif Londres et « couper les traînards » (à H heures, sortie si le trade vaut moins de θ R)
def line(tr, extra=""):
    si, so = (bt.stats(x) for x in bt.split(tr))
    dur = ((tr.t_out - tr.t_in).dt.total_seconds() / 3600).mean()
    return f"{si['R_moy']:+.3f} / {so['R_moy']:+.3f} | {si['Sharpe']:5.2f} / {so['Sharpe']:5.2f} | {dur:4.1f} h {extra}"

fn, p = SLEEVES["Londres"]
print("=== Londres : objectif à k × range (avec le stop suiveur)")
for tp in (0.0, 0.5, 1.0, 1.5, 2.0):
    sigs = bt.cost_guard(fn(mk, **{**p, "tp": tp}), mk, CMAX["Londres"])
    print(f"  {'plan' if tp == 0 else f'{tp:g} × range':>11} | " + line(bt.simulate(mk, sigs, trail=TRAIL["Londres"])))

for name, (fn, p) in SLEEVES.items():
    sigs = bt.cost_guard(fn(mk, **p), mk, CMAX[name])
    full = bt.simulate(mk, sigs, trail=TRAIL.get(name))
    print(f"\n=== {name} : couper à H heures si le trade vaut moins de θ R   (plan : {line(full)})")
    for h in (1, 2, 3, 4):
        cut = bt.simulate(mk, cap(sigs, h), trail=TRAIL.get(name))
        for th in (0.0, 0.25):
            lag = (cut.R < th).to_numpy() & (cut.t_out < full.t_out).to_numpy()  # encore ouvert à H et sous θ
            tr = full.copy()
            tr.loc[lag, ["t_out", "exit", "pnl", "R", "why"]] = cut.loc[lag, ["t_out", "exit", "pnl", "R", "why"]]
            print(f"  H={h} h θ={th:+.2f} R | " + line(tr, f"| {100 * lag.mean():.0f} % coupés"))
