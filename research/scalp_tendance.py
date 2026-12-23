"""Scalping dans le sens de la tendance du moment (10 novembre 2026) — demande de l'utilisateur : « éviter de trader
contre la tendance, éviter les retournements brusques ; même s'il y a une forte impulsion, vérifier la tendance ».

Signal du moteur (§5.7 : écart > 2,5 ATR M1 à l'EMA20 M1, stop 3 ATR M1, objectif 2 R, 60 min, plafonds du jour),
protection v3.2 (point mort dès 3 $ ou 30 %, suiveur dès 60 %). Tendance « du moment » à la minute du signal, calculable
en direct sur les 300 dernières minutes :
  - momentum h heures : signe de la variation du prix sur h heures ;
  - EMA200 M1 (≈ 3 h 20) : prix au-dessus / en dessous ; EMA50 contre EMA200 ; pente de l'EMA200 sur 30 min ;
  - stabilité : EMA50 et EMA200 du même côté depuis m minutes (pas de retournement récent) ;
  - force : efficacité du mouvement sur n minutes (|variation nette| / chemin parcouru) ≥ seuil ;
  - tendance 20 jours (celle de New York), pour mémoire.
« Avec » : retour vers la moyenne seulement dans le sens de la tendance (achat d'un repli en tendance haussière) ;
« contre » : l'inverse ; « impulsion » : entrée dans le sens de l'impulsion quand elle va avec la tendance (momentum).
Calibrage 2015-2021 / contrôle 2022-2026, coûts actuels.

Usage : PYTHONPATH=research:. .venv/bin/python research/scalp_tendance.py
"""
import time

import numpy as np
import pandas as pd

import backtest as bt
from scalp_combine import atr1, c, kday, mk, scalps

V32 = (0.3, 3.0, 0.6, 0.3, 0.7)


def lag(a, n):
    return np.concatenate([np.full(n, np.nan), a[:-n]])


s = pd.Series(c)
ema50, ema200 = s.ewm(span=50).mean().to_numpy(), s.ewm(span=200).mean().to_numpy()
mom = {h: np.sign(c - lag(c, 60 * h)) for h in (1, 2, 4)}
above200 = np.sign(c - ema200)
cross = np.sign(ema50 - ema200)
slope200 = np.sign(ema200 - lag(ema200, 30))
flips = (cross != lag(cross, 1)).astype(float)
stable = {m: pd.Series(flips).rolling(m).sum().to_numpy() == 0 for m in (30, 60, 120)}
dc = np.abs(np.diff(c, prepend=c[0]))
with np.errstate(invalid="ignore", divide="ignore"):
    er = {n: np.abs(c - lag(c, n)) / pd.Series(dc).rolling(n).sum().to_numpy() for n in (60, 240)}
    dist200 = (c - ema200) / atr1  # distance signée à l'EMA200, en ATR M1
day_trend = mk.trend[kday]


def line(lab, sc, n_all):
    if len(sc) < 20 or min(len(x) for x in bt.split(sc)) < 10:
        return f"  {lab:<46} | {len(sc) / 11.1:5.0f}/an ({100 * len(sc) / n_all:3.0f} %) | trop peu de trades"
    si, so = (bt.stats(x) for x in bt.split(sc))
    return (f"  {lab:<46} | {len(sc) / 11.1:5.0f}/an ({100 * len(sc) / n_all:3.0f} %) | gagnants {100 * (sc.R > 0).mean():3.0f} % "
            f"| R {si['R_moy']:+.3f} / {so['R_moy']:+.3f} | Sharpe {si['Sharpe']:6.2f} / {so['Sharpe']:6.2f}")


def by_hour(lab, sc):
    """R moyen par tranche de 2 h UTC (heure d'entrée), 2015-2021 / 2022-2026."""
    cells = []
    for h in range(7, 21, 2):
        part = sc[(sc.t_in.dt.hour >= h) & (sc.t_in.dt.hour < h + 2)]
        a, b = bt.split(part)
        cells.append(f"{h:02d}-{h + 2:02d} h {a.R.mean() if len(a) else float('nan'):+.2f}/{b.R.mean() if len(b) else float('nan'):+.2f}")
    return f"  {lab:<46} | " + " | ".join(cells)


if __name__ == "__main__":
    t0 = time.time()
    base = scalps(trail=V32)
    n_all = len(base)
    print("=== Retour vers la moyenne, filtré par la tendance du moment (R par trade, Sharpe : 2015-2021 / 2022-2026)")
    print(line("sans filtre (v3.2)", base, n_all), flush=True)
    rows = []
    for h in (1, 2, 4):
        rows += [(f"avec momentum {h} h", lambda j, d, h=h: d == mom[h][j]),
                 (f"contre momentum {h} h", lambda j, d, h=h: d == -mom[h][j])]
    rows += [("avec prix / EMA200", lambda j, d: d == above200[j]),
             ("contre prix / EMA200", lambda j, d: d == -above200[j]),
             ("avec EMA50 / EMA200", lambda j, d: d == cross[j]),
             ("avec pente EMA200 (30 min)", lambda j, d: d == slope200[j]),
             ("avec tendance 20 j", lambda j, d: d == day_trend[j])]
    rows += [(f"avec EMA50/200, stable depuis {m} min", lambda j, d, m=m: d == cross[j] and stable[m][j]) for m in (30, 60, 120)]
    rows += [(f"avec momentum {n // 60} h, efficacité ≥ {th}", lambda j, d, n=n, th=th: d == mom[n // 60][j] and er[n][j] >= th)
             for n, th in ((60, 0.3), (240, 0.3), (240, 0.5))]
    rows += [(f"avec EMA200, écart ≥ {k} ATR M1", lambda j, d, k=k: d * dist200[j] >= k) for k in (2, 4)]
    rows += [("avec EMA50/200 et momentum 1 h d'accord", lambda j, d: d == cross[j] == mom[1][j]),
             ("avec EMA50/200 stable 60 min et momentum 1 h", lambda j, d: d == cross[j] == mom[1][j] and stable[60][j]),
             ("avec momentum 1 h et 4 h d'accord", lambda j, d: d == mom[1][j] == mom[4][j]),
             ("avec momentum 1 h et prix / EMA200 d'accord", lambda j, d: d == mom[1][j] == above200[j]),
             ("avec momentum 1 h et 2 h d'accord", lambda j, d: d == mom[1][j] == mom[2][j])]
    kept = {}
    for lab, allow in rows:
        kept[lab] = sc = scalps(allow=allow, trail=V32)
        print(line(lab, sc, n_all) + f"  [{time.time() - t0:.0f} s]", flush=True)
    print("\n=== R moyen par tranche horaire d'entrée (UTC), 2015-2021 / 2022-2026")
    for lab in ("avec momentum 1 h", "avec prix / EMA200", "avec momentum 1 h et prix / EMA200 d'accord"):
        print(by_hour(lab, kept[lab]), flush=True)
    print(by_hour("sans filtre (v3.2)", base), flush=True)
    print("\n=== Impulsion (entrée dans le sens de l'écart, momentum) quand elle va avec la tendance")
    for lab, allow in [("impulsion seule", None), ("impulsion avec momentum 1 h", lambda j, d: d == mom[1][j]),
                       ("impulsion avec momentum 4 h", lambda j, d: d == mom[4][j]),
                       ("impulsion avec EMA50/200 stable 60 min", lambda j, d: d == cross[j] and stable[60][j])]:
        print(line(lab, scalps(allow=allow, trail=V32, flip=True), n_all) + f"  [{time.time() - t0:.0f} s]", flush=True)
    print("FIN")
