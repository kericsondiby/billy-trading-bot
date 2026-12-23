"""Faire travailler ensemble le scalping et les trois poches (28 octobre 2026) — demande de l'utilisateur.

Scalping du moteur (v2.9.0, plan §5.7) : retour vers l'EMA20 M1 au-delà de 2,5 ATR M1, entrée au marché à la
minute suivante, stop 3 ATR M1, objectif 2 R, sortie 60 min, 07:00-20:00 UTC, spread ≤ 0,30 $, historique sans
trou sur 300 min, une position à la fois, arrêt du jour après 20 trades ou −4 R.
Variantes où les deux parties s'influencent :
  1. scalping dans le sens de la tendance 20 jours (celle de New York) ;
  2. une poche ouverte : scalper seulement dans son sens / ne pas scalper pendant qu'elle est ouverte ;
  3. pause du scalping pour la journée après une poche clôturée à −0,5 R ou pire.
Mesures : R du scalping, et portefeuille complet (plan v2.2 + scalping) à risque égal par trade.
Calibrage 2015-2021 / contrôle 2022-2026, coûts actuels.

Usage : PYTHONPATH=research:. .venv/bin/python research/scalp_combine.py
"""
import numpy as np
import pandas as pd

import backtest as bt
from modele_ia import plan_trades
from objectifs import MK

mk = MK
c, h, l, t = mk.c, mk.h, mk.l, mk.t
K, SL, TP, HOLD, SPREAD, MAX_DAY, STOP_R = 2.5, 3.0, 2.0, 60, bt.MAX_SPREAD, 20, -4.0

tr_ = np.maximum(h - l, np.abs(h - np.roll(c, 1)))
atr1 = pd.Series(tr_).rolling(14).mean().to_numpy()
ema = pd.Series(c).ewm(span=20).mean().to_numpy()
dev = (c - ema) / atr1
hour = t.hour.to_numpy()
cont = np.zeros(len(t), bool)
cont[300:] = (t[300:] - t[:-300]).to_numpy() == np.timedelta64(300, "m")
kday = np.searchsorted(mk.start, np.arange(len(t)), side="right") - 1
sig = (np.abs(dev) > K) & (hour >= 7) & (hour < 20) & (mk.sp <= SPREAD) & cont & (atr1 > 0)
J = np.flatnonzero(sig[:-HOLD - 2])


def scalps(allow=None, trail=None, flip=False) -> pd.DataFrame:
    """Trades de scalping ; allow(j, d) -> bool filtre un signal (minute terminée j, sens d) ; trail : stop
    suiveur ou point mort du simulateur (voir bt.stop_path) ; flip : entrée dans le sens de l'impulsion (momentum)
    au lieu du retour vers la moyenne."""
    sigs = []
    for j in J:
        d = (1 if dev[j] < 0 else -1) * (-1 if flip else 1)
        if allow is not None and not allow(j, d):
            continue
        sigs.append((j + 1, np.nan, d, SL * atr1[j], TP * SL * atr1[j], j + 1 + HOLD))
    tr = bt.simulate(mk, sigs, no_overlap=True, trail=trail)
    tr["k"] = kday[mk.t.searchsorted(tr.t_in)]
    keep, n, r, cur = [], 0, 0.0, -1  # plafonds du jour, dans l'ordre des trades
    for k, R in zip(tr.k, tr.R):
        if k != cur:
            cur, n, r = k, 0, 0.0
        ok = n < MAX_DAY and r > STOP_R
        keep.append(ok)
        if ok:
            n, r = n + 1, r + R
    return tr[np.array(keep)].reset_index(drop=True)


def show(lab, sc, plan):
    si, so = (bt.stats(x) for x in bt.split(sc))
    both = pd.concat([plan, sc[plan.columns.intersection(sc.columns)]]).sort_values("t_in")
    pi, po = (bt.stats(x) for x in bt.split(both))
    print(f"  {lab:<34} | {len(sc) / 11.1:5.0f}/an | R {si['R_moy']:+.3f} / {so['R_moy']:+.3f} | "
          f"Sharpe scalp {si['Sharpe']:5.2f} / {so['Sharpe']:5.2f} | portefeuille Sharpe {pi['Sharpe']:.2f} / "
          f"{po['Sharpe']:.2f}, DD {pi['DDmax%']:.0f} / {po['DDmax%']:.0f} %")


import sys

if __name__ == "__main__" and sys.argv[1:] == ["suiveur"]:
    # Question de l'utilisateur : « pour le scalping, ne fait-on pas de stop suiveur ? » Mêmes réglages que les poches,
    # et d'autres plus serrés ; (pa, f0, f1) : dès pa du chemin vers l'objectif, le stop verrouille f0 du meilleur
    # gain, jusqu'à f1 à l'objectif ; (a, t) : dès +a R, le stop suit à t R.
    print("=== Scalping avec stop suiveur (R par trade, Sharpe : 2015-2021 / 2022-2026)")
    for lab, trail in (("sans (v2.9.0)", None), ("point mort dès 60 % (Asie, NY)", (0.6, 0.0, 0.0)),
                       ("point mort dès 30 %", (0.3, 0.0, 0.0)), ("progressif de Londres", (0.25, 0.3, 0.7)),
                       ("progressif 0,5 / 0,5 / 0,8", (0.5, 0.5, 0.8)), ("classique +1 R, suit à 1 R", (1.0, 1.0)),
                       ("classique +0,5 R, suit à 0,5 R", (0.5, 0.5))):
        sc = scalps(trail=trail)
        si, so = (bt.stats(x) for x in bt.split(sc))
        print(f"  {lab:<32} | {len(sc) / 11.1:5.0f}/an | gagnants {100 * (sc.R > 0).mean():3.0f} % | "
              f"R {si['R_moy']:+.3f} / {so['R_moy']:+.3f} | Sharpe {si['Sharpe']:5.2f} / {so['Sharpe']:5.2f}")
    sys.exit()

if __name__ == "__main__":
    plan = plan_trades()
    pi, po = (bt.stats(x) for x in bt.split(plan))
    print(f"Plan v2.2 seul : {len(plan) / 11.1:.0f} trades/an, Sharpe {pi['Sharpe']:.2f} / {po['Sharpe']:.2f}, "
          f"DD {pi['DDmax%']:.0f} / {po['DDmax%']:.0f} %  (2015-2021 / 2022-2026, risque 1 % par trade)")
    # positions des poches, minute par minute : sens (0 si aucune), et jours de grosse perte
    side = np.zeros(len(t), int)
    for _, x in plan.iterrows():
        a, b = mk.t.searchsorted(x.t_in), mk.t.searchsorted(x.t_out)
        side[a:b] = x.d if not side[a:b].any() else side[a:b]
    bad_after = np.full(len(mk.days), np.iinfo(np.int64).max)  # 1re minute après une poche à −0,5 R
    for _, x in plan[plan.R <= -0.5].iterrows():
        j = mk.t.searchsorted(x.t_out)
        bad_after[kday[j]] = min(bad_after[kday[j]], j)

    print("\n=== Scalping et poches (R / Sharpe : 2015-2021 / 2022-2026)")
    show("scalping seul (v2.9.0)", scalps(), plan)
    show("1. dans le sens de la tendance 20 j", scalps(lambda j, d: d == mk.trend[kday[j]]), plan)
    show("1b. contre la tendance 20 j", scalps(lambda j, d: d == -mk.trend[kday[j]]), plan)
    show("2a. poche ouverte : même sens seulement", scalps(lambda j, d: side[j] in (0, d)), plan)
    show("2b. pas de scalping si poche ouverte", scalps(lambda j, d: side[j] == 0), plan)
    show("2c. seulement si poche ouverte, même sens", scalps(lambda j, d: side[j] == d), plan)
    show("3. pause après une poche à −0,5 R", scalps(lambda j, d: j < bad_after[kday[j]]), plan)
