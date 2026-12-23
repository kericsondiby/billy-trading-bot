"""Scalping agressif, sorties v3.21 (PYTHONPATH=research:. .venv/bin/python tests/test_courir.py).

Demandes de l'utilisateur du 21/12 : pas de sortie au bout de 5 min ; v3.21 : sortie dès que la position
devient positive ; v3.22 : stop à 2 $ sur l'or ; v3.23 : sortie dès 0,30 $ de gain ; v3.27 : dès 5 pips, stop à 20 pips, quel que soit le montant (en plus du TP). Achat à 2000,05, 0,01 lot (1 $ de prix = 1 $).
"""
import os
import tempfile
from datetime import datetime, timezone

import numpy as np
import pandas as pd

os.environ.pop("TELEGRAM_BOT_TOKEN", None)

import backtest as bt  # noqa: E402
from billy import engine as eg  # noqa: E402

assert eg.AGR_GAIN_PIPS * eg.PIP == 0.50  # v3.27 : 5 pips d'or, 0,50 $ à 0,01 lot


def marche(step, n=8, spread=0.1):
    """Or à 2000 à 10:00 puis `step` $ par minute."""
    idx = pd.date_range("2025-06-10 10:00", periods=1 + n, freq="1min", tz="UTC").as_unit("s")
    c = 2000 + step * np.arange(n + 1)
    m1 = pd.DataFrame({"o": c, "h": c + 0.05, "l": c - 0.05, "c": c}, index=idx)
    for k in ("o", "h", "l", "c"):
        m1["a" + k] = m1[k] + spread
    m1["sp"] = spread
    return m1


def engine(m1):
    e = eg.Engine(os.path.join(tempfile.mkdtemp(), "t.db"))
    e.mk, e.bars = bt.Market(m1), m1
    e.tick = lambda: (float(m1.c.iloc[-1]), float(m1.ac.iloc[-1]))
    return e


def ouvre(e, paper=1, ticket=None):
    t0 = pd.Timestamp("2025-06-10 09:59:30", tz="UTC")
    e.db.execute("INSERT INTO trades(sleeve, day, side, lots, t_in, px_in, sl, tp, exit_at, paper, ticket, agr) VALUES "
                 "('Scalp', '2025-06-10', 1, 0.01, ?, 2000.05, 1998.05, 2003.05, ?, ?, ?, 1)",
                 (t0.isoformat(), (t0 + pd.Timedelta(minutes=5)).isoformat(), paper, ticket))
    return e.db.execute("SELECT * FROM trades ORDER BY id DESC").fetchone()


late = datetime(2026, 12, 21, tzinfo=timezone.utc)  # bien après les 5 min de l'ancienne règle
one = lambda e: e.db.execute("SELECT * FROM trades").fetchone()  # noqa: E731

# 1. Papier : le prix monte de 0,50 $ par minute -> sortie GAIN dès la minute où +5 pips (0,50 $) est atteint
e = engine(marche(0.5))
e.manage(ouvre(e), late)
row = one(e)
assert row["reason"] == "GAIN" and pd.Timestamp(row["t_out"]) == pd.Timestamp("2025-06-10 10:01", tz="UTC"), dict(row)
assert abs(row["pnl"] - (0.50 - eg.SLIP)) < 1e-6, dict(row)  # 0,50 $ moins le glissement supposé de la sortie au marché

# 2. Papier : prix plat, bien après 5 min -> la position reste ouverte (plus de sortie à l'heure)
e = engine(marche(0.0))
e.manage(ouvre(e), late)
assert one(e)["t_out"] is None

# 3. Papier : l'or baisse de 1 $ par minute -> stop à 2 $
e = engine(marche(-1.0))
e.manage(ouvre(e), late)
row = one(e)
assert row["reason"] == "SL" and -2.2 < row["pnl"] <= -2.0, dict(row)
print("OK : sorties papier (dès 5 pips, stop 20 pips, pas d'heure)")

# 4. Réel : gain latent de 4,9 pips -> rien, même après 5 min ; dès 5 pips -> clôture au marché (action 1)
m1 = marche(0.0)
e = engine(m1)
e.refresh_account = lambda: None
sent = []
e.order = lambda req, check=False: sent.append(req) or {"retcode": 10009, "price": req["price"]}
tr = ouvre(e, paper=0, ticket=77)
e.positions = {77: {"ticket": 77, "sl": 1998.05, "tp": 2003.05, "volume": 0.01, "profit": 0.0}}
e.tick = lambda: (2000.54, 2000.64)  # +4,9 pips
e._manage_mt5(tr, late, None)
assert not sent and one(e)["t_out"] is None, sent
e.tick = lambda: (2000.55, 2000.65)  # +5 pips
e._manage_mt5(tr, late, None)
assert sent and sent[-1]["action"] == 1 and sent[-1]["position"] == 77 and sent[-1]["type"] == 1, sent
row = one(e)
assert row["reason"] == "GAIN" and abs(row["pnl"] - 0.50) < 1e-6, dict(row)
print("OK : sortie réelle dès 5 pips de gain")

# 5. Statut : pas d'heure de sortie pour une position agressive
assert eg.is_agr(tr) and "pas de limite de durée" in eg.AGR_RULE and "20 pips" in eg.AGR_RULE
