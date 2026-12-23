"""Protection des gains v3.2 : point mort, puis stop suiveur progressif (PYTHONPATH=research:. .venv/bin/python tests/test_suiveur.py).

Achat Londres à 2000,25 (stop 1998,25), objectif 2006,25 (6 $). Dès 3 $ de gain ou 30 % de l'objectif (1,80 $, le premier
atteint), le stop passe au prix d'entrée ; dès 60 % (3,60 $), il verrouille 30 % du meilleur gain, jusqu'à 70 % à
l'objectif. Plateau à 2003,5 : gain 3,25 $ (54 %) → point mort à 2000,25 ; plateau à 2004 : 3,75 $ (62,5 %) → verrou de
32,5 % du gain, soit 2001,469. Côté serveur, le stop monte en gardant l'objectif, ne redescend jamais, et Billy ferme au
marché si le prix est déjà sous ce niveau ; en papier, la sortie suit la même règle que le backtest. Barres en secondes
comme celles de MT5. Rien n'est envoyé à MT5.
"""
import os
import tempfile

import numpy as np
import pandas as pd

os.environ.pop("TELEGRAM_BOT_TOKEN", None)

import backtest as bt  # noqa: E402
from billy import engine as eg  # noqa: E402

idx = pd.date_range("2025-06-09 21:00", periods=251, freq="1min", tz="UTC").as_unit("s")  # 250 = en cours
ENTRY = 2000.25
assert all(eg.TRAIL[n] == (0.3, 3.0, 0.6, 0.3, 0.7) for n in ("Asie", "Londres", "New York", "Scalp")), eg.TRAIL
assert "3 $" in eg.RULES["Asie"] and "30 %" in eg.RULES["Londres"] and "60 %" in eg.RULES["New York"], eg.RULES
LOCK = ENTRY + (0.3 + 0.4 * (3.75 / 6.0 - 0.6) / 0.4) * 3.75  # 2001,46875


def engine(server_sl: float, bid: float, paper: int = 0, last_low: float | None = None, sleeve="Londres", top=2003.5,
           tp=2006.25):
    p = np.where(np.arange(len(idx)) < 200, 2000.0, top)
    m1 = pd.DataFrame({"o": p, "h": p, "l": p, "c": p}, index=idx)
    m1.iloc[-1, m1.columns.get_loc("l")] = top if last_low is None else last_low
    for k in ("o", "h", "l", "c"):
        m1["a" + k] = m1[k] + 0.2
    m1["sp"] = 0.2
    e = eg.Engine(os.path.join(tempfile.mkdtemp(), "t.db"))
    e.mk, e.point, e.digits = bt.Market(m1), 0.001, 3
    e.db.execute("INSERT INTO trades(sleeve, day, side, lots, t_in, px_in, sl, tp, exit_at, spread_in, risk_usd,"
                 " paper, ticket, px_req) VALUES (?, '2025-06-10', 1, 0.01, ?, 2000.25, 1998.25, ?, ?,"
                 " 0.2, 2.0, ?, ?, 2000.2)", (sleeve, idx[100].isoformat(), tp, "2025-06-10T20:30:00+00:00", paper,
                                              None if paper else 42))
    e.positions = {} if paper else {42: {"ticket": 42, "sl": server_sl, "tp": tp, "volume": 0.01}}
    e.tick = lambda: (bid, bid + 0.2)
    e.sent, e.msgs = [], []
    e.order = lambda req, check=False: e.sent.append(req) or {"retcode": 10009, "price": req.get("price")}
    e.tg.send = e.msgs.append
    e.manage(e.open_trades()[0], idx[-1].to_pydatetime())
    return e


def moved(e):
    return [(r["action"], r.get("sl"), r.get("tp")) for r in e.sent]


# 1. Point mort : plateau à 54 % de l'objectif, le stop passe au prix d'entrée en gardant l'objectif, une alerte Telegram
e = engine(server_sl=1998.25, bid=2003.4)
assert moved(e) == [(6, 2000.25, 2006.25)], e.sent
assert len(e.msgs) == 1 and "point mort" in e.msgs[0], e.msgs
assert engine(server_sl=2000.25, bid=2003.4).sent == []  # déjà au point mort : rien à faire
# Sous 3 $ et sous 30 % (gain 1,75 $ = 29 % de 6 $) : rien ne bouge
assert engine(server_sl=1998.25, bid=2002.0, top=2002.0).sent == []
# Objectif large (60 $, 30 % ferait 18 $) : le point mort arrive dès 3 $ de gain, pas avant
assert moved(engine(server_sl=1998.25, bid=2003.3, top=2003.25, tp=2060.25)) == [(6, 2000.25, 2060.25)]
assert engine(server_sl=1998.25, bid=2003.2, top=2003.2, tp=2060.25).sent == []
# 2. Suiveur progressif dès 60 % : plateau à 62,5 %, verrou de 32,5 % du gain → 2001,469 ; alerte « activé » au premier
# déplacement au-delà du point mort, ou depuis le stop initial si le prix a bondi
e = engine(server_sl=2000.25, bid=2003.9, top=2004.0)
assert moved(e) == [(6, round(LOCK, 3), 2006.25)], e.sent
assert len(e.msgs) == 1 and "stop suiveur activé" in e.msgs[0], e.msgs
e = engine(server_sl=1998.25, bid=2003.9, top=2004.0)
assert moved(e) == [(6, round(LOCK, 3), 2006.25)] and "stop suiveur activé" in e.msgs[0], (e.sent, e.msgs)
assert engine(server_sl=round(LOCK, 3), bid=2003.9, top=2004.0).sent == []  # déjà remonté
# Le serveur a déjà un stop plus haut : le stop suiveur ne le fait jamais redescendre
assert engine(server_sl=2002.0, bid=2003.9, top=2004.0).sent == []
# 3. Le prix est déjà sous le niveau (point mort 2000,25, bid 2000,0) : le serveur refuserait ce stop, Billy ferme au marché
e = engine(server_sl=1998.25, bid=2000.0)
assert [r["action"] for r in e.sent] == [1] and e.sent[0]["comment"] == "billy SUIVEUR", e.sent
assert e.db.execute("SELECT reason FROM trades").fetchone()["reason"] == "SUIVEUR"
# 4. Papier : le plus bas de la minute en cours franchit le verrou → sortie SUIVEUR au niveau du backtest
row = engine(server_sl=0, bid=2000.0, paper=1, last_low=2000.0).db.execute("SELECT reason, px_out FROM trades").fetchone()
assert row["reason"] == "SUIVEUR" and np.isclose(row["px_out"], ENTRY - eg.SLIP), dict(row)
row = engine(server_sl=0, bid=2001.0, paper=1, last_low=2001.0, top=2004.0).db.execute("SELECT reason, px_out FROM trades").fetchone()
assert row["reason"] == "SUIVEUR" and np.isclose(row["px_out"], LOCK - eg.SLIP), dict(row)
# 5. Scalping : même protection, sans message
e = engine(server_sl=1998.25, bid=2003.5, sleeve="Scalp")
assert moved(e) == [(6, 2000.25, 2006.25)] and e.msgs == [], (e.sent, e.msgs)
# 6. Réglage à trois valeurs (pa, f0, f1) des études : toujours accepté par le moteur (point mort v2.2 dès 60 %)
eg.TRAIL["New York"] = (0.6, 0.0, 0.0)
assert engine(server_sl=1998.25, bid=2003.4, sleeve="New York").sent == []
e = engine(server_sl=1998.25, bid=2003.9, sleeve="New York", top=2004.0)
assert moved(e) == [(6, 2000.25, 2006.25)] and "point mort" in e.msgs[0], (e.sent, e.msgs)
print("OK : point mort dès 3 $ ou 30 % (objectif conservé), suiveur progressif dès 60 %, jamais redescendu, clôture si "
      "déjà franchi, papier fidèle ; scalping silencieux ; réglage (pa, f0, f1) accepté")
