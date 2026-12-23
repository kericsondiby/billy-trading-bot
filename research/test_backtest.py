"""Auto-contrôle du simulateur sur une journée synthétique (python test_backtest.py)."""
import numpy as np
import pandas as pd

import backtest as bt

# Mardi 10/06/2025, 17:00 NY la veille -> 16:59 NY : une journée de trading complète, prix plat à 2000.
idx = pd.date_range("2025-06-09 21:00", "2025-06-10 20:59", freq="1min", tz="UTC")
bid = np.full(len(idx), 2000.0)
m1 = pd.DataFrame({"o": bid, "h": bid, "l": bid, "c": bid}, index=idx)
for k in ("o", "h", "l", "c"):
    m1["a" + k] = m1[k] + 0.2  # spread 0.20 $
m1["sp"] = 0.2
i_rally, i_drop = 600, 700
m1.iloc[i_rally, m1.columns.get_loc("h")] = 2003.0  # pic haussier à la minute 600
m1.iloc[i_drop, m1.columns.get_loc("l")] = 1997.0   # creux à la minute 700
m1.iloc[i_drop, m1.columns.get_loc("al")] = 1997.2
mk = bt.Market(m1)
assert len(mk.days) == 1
ix = mk.at(0, bt.CLOSE)
assert mk.t[ix].tz_convert("America/New_York").strftime("%H:%M") == "16:30"

s = bt.SLIP
tr = bt.simulate(mk, [
    (100, np.nan, 1, 5.0, 2.0, ix),   # achat, TP +2 touché à la minute 600
    (100, np.nan, 1, 2.0, 0.0, ix),   # achat, SL -2 touché à la minute 700
    (100, np.nan, -1, 5.0, 0.0, ix),  # vente, rien touché : sortie horaire 16:30
    (650, np.nan, -1, 5.0, 2.5, ix),  # vente, TP touché à la minute 700 (ask bas 1997.2)
])
entry_long, entry_short = 2000.2 + s, 2000.0 - s
assert tr.why.tolist() == ["TP", "SL", "TIME", "TP"], tr.why.tolist()
assert np.isclose(tr.pnl[0], 2.0)
assert np.isclose(tr.exit[1], entry_long - 2.0 - s) and np.isclose(tr.R[1], -(2.0 + s) / 2.0)
assert np.isclose(tr.pnl[2], entry_short - (2000.2 + s))  # coût = spread + 2 slippages
assert np.isclose(tr.pnl[3], 2.5)
assert tr.t_out[0] == idx[i_rally] and tr.t_out[1] == idx[i_drop] and tr.t_out[2] == idx[ix]
assert ((tr.t_out - tr.t_in) < pd.Timedelta(hours=24)).all()
print("OK", tr[["why", "pnl", "R"]].round(3).to_dict("records"))

# Stop suiveur : achat à la minute 100 (R = 2 $), plateau à +3,5 $ puis chute dans la minute 400 ;
# vente à la minute 450, creux à 1995 puis rebond dans la minute 600.
p = np.full(len(idx), 2000.0)
p[200:400], p[400:500], p[500:600], p[600:] = 2003.5, 1999.0, 1995.0, 1998.0
m1 = pd.DataFrame({"o": p, "h": p, "l": p, "c": p}, index=idx)
m1.iloc[400, :4] = (2003.5, 2003.5, 1999.0, 1999.0)
m1.iloc[600, :4] = (1995.0, 1998.0, 1995.0, 1998.0)
for k in ("o", "h", "l", "c"):
    m1["a" + k] = m1[k] + 0.2
m1["sp"] = 0.2
mk = bt.Market(m1)
sigs = [(100, np.nan, 1, 2.0, 0.0, ix), (450, np.nan, -1, 2.0, 0.0, ix)]
plain, trail, late = (bt.simulate(mk, sigs, trail=t) for t in (None, (1.0, 1.0), (3.0, 1.0)))
assert plain.why.tolist() == ["SL", "TIME"] and late.why.tolist() == plain.why.tolist(), late.why.tolist()
assert trail.why.tolist() == ["SUIVEUR", "SUIVEUR"], trail.why.tolist()
assert np.isclose(trail.exit[0], 2003.5 - 2.0 - s) and np.isclose(trail.exit[1], 1995.2 + 2.0 + s)
assert trail.t_out[0] == idx[400] and trail.t_out[1] == idx[600]
print("OK stop suiveur", trail[["why", "pnl", "R"]].round(3).to_dict("records"))

# Stop suiveur progressif (objectif à 6 $) : dès 25 % de l'objectif, il verrouille 30 % du meilleur gain, puis
# jusqu'à 70 % à l'objectif. Achat : meilleur gain 3,25 $ (54 % de l'objectif) ; vente : 3,75 $ (62,5 %).
prog = bt.simulate(mk, [(i, px, d, sl, 6.0, x) for i, px, d, sl, _, x in sigs], trail=(0.25, 0.3, 0.7))
e1, e2 = 2000.2 + s, 1999.0 - s
g1, g2 = 2003.5 - e1, e2 - 1995.2
f1, f2 = (0.3 + 0.4 * (g / 6.0 - 0.25) / 0.75 for g in (g1, g2))
assert prog.why.tolist() == ["SUIVEUR", "SUIVEUR"], prog.why.tolist()
assert np.isclose(prog.exit[0], e1 + f1 * g1 - s) and np.isclose(prog.exit[1], e2 - f2 * g2 + s), prog.exit.tolist()
assert bt.simulate(mk, sigs, trail=(0.25, 0.3, 0.7)).why.tolist() == plain.why.tolist()  # sans objectif : inactif
print("OK stop suiveur progressif", prog[["why", "pnl", "R"]].round(3).to_dict("records"))

# v3.2 : point mort dès 3 $ de gain ou 30 % de l'objectif (le premier atteint), puis le suiveur progressif dès 60 %.
# Achat : 3,25 $ = 54 % → stop au prix d'entrée, touché à la minute 400 ; vente : 3,75 $ = 62,5 % → verrou de 32,5 %.
V32 = (0.3, 3.0, 0.6, 0.3, 0.7)
v32 = bt.simulate(mk, [(i, px, d, sl, 6.0, x) for i, px, d, sl, _, x in sigs], trail=V32)
assert v32.why.tolist() == ["SUIVEUR", "SUIVEUR"], v32.why.tolist()
assert np.isclose(v32.exit[0], e1 - s) and np.isclose(v32.exit[1], e2 - 0.325 * g2 + s), v32.exit.tolist()
# Objectif à 60 $ (30 % = 18 $) : le point mort arrive dès 3 $ ; la vente, au point mort, n'est pas rattrapée (1998,2 < 1998,95)
v32 = bt.simulate(mk, [(i, px, d, sl, 60.0, x) for i, px, d, sl, _, x in sigs], trail=V32)
assert v32.why.tolist() == ["SUIVEUR", "TIME"] and np.isclose(v32.exit[0], e1 - s), (v32.why.tolist(), v32.exit.tolist())
print("OK point mort puis suiveur (v3.2)", v32[["why", "pnl", "R"]].round(3).to_dict("records"))
