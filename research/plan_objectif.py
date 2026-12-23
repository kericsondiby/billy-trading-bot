"""Plan actuel contre plan « objectif » : portefeuille à 10 % de volatilité (budgets recalibrés en IS comme
report.py calibrate) et petit compte à 0,01 lot (dollars d'aujourd'hui, ATR ~80 $).

Usage : PYTHONPATH=research:. .venv/bin/python research/plan_objectif.py
"""
import numpy as np
import pandas as pd

import backtest as bt
from objectifs import MK, asie, evaluate, londres, new_york
from report import TARGET_VOL, daily_returns, frame, perf

TRAIL = (1.0, 1.0)
PLANS = {
    "actuel": {"Asie": evaluate(asie(0))[0], "Londres": evaluate(londres(0), TRAIL)[0],
               "New York": evaluate(new_york(1))[0]},
    "objectif": {"Asie": evaluate(asie(0.25))[0], "Londres": evaluate(londres(1.5), TRAIL)[0],
                 "New York": evaluate(new_york(1))[0]},
}


def today(tr):
    """$ d'aujourd'hui pour 1 oz : chaque trade remis à l'échelle de l'ATR actuel ; perte latente max (MAE)."""
    i, j = MK.t.searchsorted(tr.t_in), MK.t.searchsorted(tr.t_out)
    f = 80.0 / MK.atr[np.searchsorted(MK.start, i, side="right") - 1]
    mae = [e - MK.l[a:b + 1].min() if d > 0 else MK.ah[a:b + 1].max() - e for a, b, d, e in zip(i, j, tr.d, tr.entry)]
    return pd.DataFrame({"t": tr.t_in, "pnl": tr.pnl * f, "mae": np.maximum(mae, 0) * f, "cut": tr.R.mean() * tr.sl * f})


def ruin(trades, b0, haircut):
    starts = pd.date_range("2016-01-01", "2025-09-01", freq="MS", tz="UTC")
    out = []
    for s in starts:
        w = trades[(trades.t >= s) & (trades.t < s + pd.DateOffset(months=12))]
        b = b0
        for pnl, mae, cut in zip(w.pnl, w.mae, w.cut):
            if b < 2 or mae >= b:
                b = 0.0
                break
            b += pnl - haircut * cut
        out.append(b)
    out = np.array(out)
    return 100 * (out == 0).mean(), np.median(out)


for name, trades in PLANS.items():
    risk = {}
    for n, tr in trades.items():
        d = frame({n: daily_returns(bt.split(tr)[0], 0.01)})[n]
        risk[n] = round(0.01 * (TARGET_VOL / np.sqrt(len(trades))) / (d.std() * np.sqrt(252)), 4)
    df = frame({n: daily_returns(tr, risk[n]) for n, tr in trades.items()})
    print(f"\n######## Plan {name} — risque par trade : { {n: f'{100 * r:.2f} %' for n, r in risk.items()} }")
    for lab, part in (("2015-2021", df[df.index < bt.OOS]), ("2022-2026", df[df.index >= bt.OOS]), ("total", df)):
        p = perf(part.portefeuille)
        print(f"  {lab}: rendement {p['CAGR%']:5.1f} %/an | Sharpe {p['Sharpe']:.2f} | DD max {p['DDmax%']:6.1f} % | années+ {p['annees+']}")
    allt = []
    for n, tr in trades.items():
        dur = ((tr.t_out - tr.t_in).dt.total_seconds() / 3600).mean()
        t = today(tr)
        allt.append(t)
        print(f"  {n:9s}: objectif atteint {100 * (tr.why == 'TP').mean():3.0f} % | gagnants {100 * (tr.R > 0).mean():3.0f} % | "
              f"gain moyen {tr.R[tr.R > 0].mean():+.2f} R, perte moyenne {tr.R[tr.R < 0].mean():+.2f} R | durée {dur:.1f} h | "
              f"à 0,01 lot aujourd'hui : {t.pnl.mean():+.2f} $/trade")
    allt = pd.concat(allt).sort_values("t")
    for cut, lab in ((0, "avantage du backtest"), (0.5, "avantage ÷ 2")):
        res = " | ".join(f"{b0} $ : ruine {r:.0f} %, médiane {m:.0f} $" for b0 in (100, 167, 500, 1000)
                         for r, m in [ruin(allt, b0, cut)])
        print(f"  0,01 lot sur 12 mois ({lab}) : {res}")
