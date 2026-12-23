"""Fidélité moteur live ↔ backtest (plan §7, étape 1).

Rejoue l'historique Exness minute par minute dans les fonctions de décision de billy/engine.py
(chacune ne voit que les minutes déjà écoulées) et compare la première décision de chaque poche et
de chaque journée aux signaux de research/backtest.py.

Usage : PYTHONPATH=research:. .venv/bin/python tests/test_fidelite.py [année_début]
"""
import glob
import sys

import numpy as np
import pandas as pd

import backtest as bt
from billy import engine as eg

START = int(sys.argv[1]) if len(sys.argv) > 1 else 2024
files = [f for f in sorted(glob.glob("research/data/m1/XAUUSD_*.pkl")) if int(f[-11:-7]) >= START - 1]
m1 = pd.concat(pd.read_pickle(f) for f in files)
m1 = m1[~m1.index.duplicated()].sort_index()
m1.index = m1.index.tz_localize("UTC")
mk = bt.Market(m1)

# Signaux du backtest, paramètres du plan (research/report.py : SLEEVES)
ref = {}
for name, sigs in (
    ("Asie", bt.asian_drift(mk, entry=(19, 0), exit=(2, 0), ksl=1.0, trend=0, sunday=False, tp=0.25)),
    ("Londres", bt.london_breakout(mk, tp=1.5, slf=1.0, until=13 * 60, trend=0)),
    ("New York", bt.ny_orb(mk, start=(9, 30), length=30, tp=1.0, slf=1.0, trend=1)),
):
    for i, px, d, sl, tp, ix in sigs:
        k = int(np.searchsorted(mk.start, i, side="right") - 1)
        if name == "Asie":
            level = None
        elif d > 0:
            level = px - sl  # = bas du range
        else:
            level = px + sl - mk.sp[i]  # = haut du range (le backtest y ajoute le spread)
        ref[(name, k)] = (i, d, level, sl if name == "Asie" else None, tp)

# Décisions live, minute par minute, première décision par poche et par jour
live = {}
first_day = int(np.searchsorted(mk.days, np.datetime64(f"{START}-01-01")))
for k in range(first_day, len(mk.days)):
    for i in range(mk.start[k], mk.end[k]):
        for dec in eg.decisions_at(mk, k, i):
            live.setdefault((dec.sleeve, k), (i, dec.side, dec.sl_level, dec.sl_dist, dec.tp_dist))

# Comparaison sur les journées où le backtest pouvait trader (minute de sortie présente dans les
# données : les trous de l'archive Exness sont exclus et comptés à part)
ok, ko, gaps, prudent = 0, [], 0, []
for name in eg.DECIDERS:
    for k in range(first_day, len(mk.days)):
        exit_bar = mk.at(k, bt.NYD(2)) if name == "Asie" else mk.at(k, bt.CLOSE)
        a, b = ref.get((name, k)), live.get((name, k))
        if exit_bar is None:
            gaps += b is not None and not eg.early_close(pd.Timestamp(mk.days[k]).date())
            continue
        same = (a is None and b is None) or (
            a is not None and b is not None and a[0] == b[0] and a[1] == b[1]
            and (a[2] is None or np.isclose(a[2], b[2]))
            and (a[3] is None or np.isclose(a[3], b[3])) and np.isclose(a[4], b[4]))
        if same:
            ok += a is not None
        elif b is None and eg.early_close(pd.Timestamp(mk.days[k]).date()):
            prudent.append((name, str(pd.Timestamp(mk.days[k]).date())))  # férié : le live s'abstient
        else:
            ko.append((name, str(pd.Timestamp(mk.days[k]).date()), a, b))

n_ref = sum(1 for (name, k) in ref if k >= first_day)
print(f"{START}→fin : {ok} trades identiques, {len(ko)} écarts, {gaps} décisions live sur des journées à trou "
      f"de données (exclues), {n_ref} signaux backtest")
if prudent:
    print(f"  {len(prudent)} jour(s) férié(s) où le live s'abstient alors que le marché était ouvert "
          f"(calendrier prudent) : {prudent}")
for row in ko[:15]:
    print("  ÉCART", row)
# Aucun trade live un jour de clôture anticipée pour Londres / New York
assert not [key for key in live if key[0] != "Asie" and eg.early_close(pd.Timestamp(mk.days[key[1]]).date())]
assert not ko, f"{len(ko)} écarts entre le moteur live et le backtest"
print("OK : le moteur live reproduit exactement les signaux du backtest")
