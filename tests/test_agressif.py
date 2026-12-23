"""Scalping agressif (PYTHONPATH=research:. .venv/bin/python tests/test_agressif.py).

Mardi 10/06/2025 : l'or est plat (bougies de 0,10 $ d'amplitude) sauf dix grandes bougies rouges de 1 $ de 09:30 à
09:39 UTC et trois vertes de 09:50 à 09:52. Moteur en observation (papier), aucun ordre envoyé.
"""
import os
import tempfile
from datetime import date

import numpy as np
import pandas as pd

os.environ.pop("TELEGRAM_BOT_TOKEN", None)

import backtest as bt  # noqa: E402
from billy import engine as eg  # noqa: E402

DAY = date(2025, 6, 10)
# v3.27 : lot selon le capital (25 000 $ papier -> 25 lots) : coupe-circuits papier hors sujet ici (réel : désactivés en petit compte)
eg.DAILY_STOP = eg.DD_HALF = eg.DD_STOP = -1e9
BIG = {**{f"09:{m:02d}": -1.0 for m in range(30, 40)}, **{f"09:{m}": 1.0 for m in (50, 51, 52)}}


def marche(end, spread=0.2, big=None):
    idx = pd.date_range("2025-06-10 03:00", pd.Timestamp(end).tz_localize(None), freq="1min", tz="UTC").as_unit("s")
    moves = big or BIG
    delta = np.array([moves.get(f"{x:%H:%M}", 0.0) for x in idx])
    c = 1950 + np.cumsum(delta)
    o = c - delta
    m1 = pd.DataFrame({"o": o, "h": np.maximum(o, c) + 0.05, "l": np.minimum(o, c) - 0.05, "c": c}, index=idx)
    for k in ("o", "h", "l", "c"):
        m1["a" + k] = m1[k] + spread
    m1["sp"] = spread
    return m1


def first_signal(mk, frm, side):
    return next((j, d) for j in range(mk.t.searchsorted(pd.Timestamp(frm, tz="UTC")), len(mk.t))
                if (d := eg.decide_agressif(mk, j)) and d.side == side)


# 1. Contre-pied de la bougie M1 (v3.19 : quelle que soit sa taille) ; rien sur une bougie plate
mk = bt.Market(marche("2025-06-10 10:30"))
assert all(eg.decide_agressif(mk, k) is None for k in range(len(mk.t)) if mk.t[k] < pd.Timestamp("2025-06-10 09:30", tz="UTC"))
j, dec = first_signal(mk, "2025-06-10 09:00", 1)
assert mk.t[j] == pd.Timestamp("2025-06-10 09:30", tz="UTC"), mk.t[j]  # grande bougie rouge -> achat
assert dec.side == 1 and dec.sl_dist is None and dec.sl_level is None and abs(dec.gain_dist - 0.50) < 1e-9 and abs(dec.loss_dist - 2.0) < 1e-9, dec  # 5 et 20 pips d'or
assert dec.hold == eg.AGR_HOLD and "contre-pied" in dec.note, dec
again = eg.decide_agressif(mk, j + 1)  # la grande bougie suivante redonne un achat
assert again and again.side == 1, again
assert eg.decide_agressif(mk, mk.t.searchsorted(pd.Timestamp("2025-06-10 09:40", tz="UTC"))) is None  # bougie plate
jd, down = first_signal(mk, "2025-06-10 09:40", -1)
assert mk.t[jd] == pd.Timestamp("2025-06-10 09:50", tz="UTC") and down.side == -1, (mk.t[jd], down)  # verte -> vente
assert eg.decide_agressif(bt.Market(marche("2025-06-10 10:30", spread=0.5)), j) is None  # spread trop large
night = bt.Market(marche("2025-06-10 10:30", big={"03:30": 1.0}))  # 24 h/24 : une grande bougie à 03:30 UTC
assert eg.decide_agressif(night, night.t.searchsorted(pd.Timestamp("2025-06-10 03:30", tz="UTC"))).side == -1
assert eg.decide_agressif(night, 15) is None  # moins de 20 bougies d'historique

# 2. Moteur : achat papier au signal haussier, sans stop, une seule position
e = eg.Engine(os.path.join(tempfile.mkdtemp(), "t.db"))
e.tick = lambda: (1990.0, 1990.2)
e.scalp_mode = "agressif"
end = mk.t[j + 1]
e.mk, e.bars = bt.Market(marche(end)), marche(end)
n = len(e.mk.t) - 1
e.agr_step(DAY, n)
rows = e.db.execute("SELECT * FROM trades WHERE sleeve='Scalp'").fetchall()
assert len(rows) == 1, len(rows)
tr = rows[0]
# v3.22 : stop chez le broker à 2 $ de perte sur l'or, quel que soit le lot
assert tr["side"] == 1 and tr["agr"] == 1 and tr["paper"] == 1, dict(tr)
assert abs(tr["px_in"] - tr["sl"] - 20 * eg.PIP) < 1e-6, dict(tr)  # v3.27 : stop à 20 pips, quel que soit le lot
assert abs(tr["tp"] - tr["px_in"] - 30 * eg.PIP) < 1e-6, dict(tr)  # TP à 30 pips
held = (pd.Timestamp(tr["exit_at"]) - pd.Timestamp(tr["t_in"])).total_seconds() / 60
assert eg.AGR_HOLD - 1 <= held <= eg.AGR_HOLD, held  # v3.10 : sortie au plus tard 5 min après l'entrée

# 3. Positions contraires (v3.10) : l'achat encore ouvert reste ouvert, une vente s'ouvre à côté
end = mk.t[jd + 1]
e.mk, e.bars = bt.Market(marche(end)), marche(end)
e.agr_step(DAY, len(e.mk.t) - 1)
rows = e.db.execute("SELECT * FROM trades WHERE sleeve='Scalp' ORDER BY id").fetchall()
assert [(r["side"], r["reason"]) for r in rows] == [(1, None), (-1, None)], [dict(r) for r in rows]
assert rows[1]["sl"] > rows[1]["px_in"], dict(rows[1])  # vente : stop au-dessus

# 4. Les trois poches sont en pause, le statut porte la règle agressive
assert "agressif" in eg.PAUSES and "Scalping agressif" in eg.AGR_RULE
print("OK : scalping agressif")

# 5. En continu : la minute suivante, une vente de plus (3 positions ouvertes)
end = mk.t[jd + 2]
e.mk, e.bars = bt.Market(marche(end)), marche(end)
e.agr_step(DAY, len(e.mk.t) - 1)
rows = e.db.execute("SELECT side, t_out FROM trades WHERE sleeve='Scalp' ORDER BY id").fetchall()
assert len(rows) == 3 and rows[-1]["side"] == -1 and all(r["t_out"] is None for r in rows), [dict(r) for r in rows]
print("OK : en continu")
# v3.11 : objectif 0,50-3 $ selon la volatilité (ATR M1 à 0,01 lot), quel que soit le lot
assert (eg.AGR_GAIN_PIPS, eg.AGR_STOP_PIPS, eg.PIP) == (5, 20, 0.10) and "5 pips" in eg.AGR_RULE and "20 pips" in eg.AGR_RULE

# 6. Plusieurs positions : une de plus par minute de tendance, AGR_MAX au plus en tout, achats et ventes confondus
e = eg.Engine(os.path.join(tempfile.mkdtemp(), "t.db"))
e.tick = lambda: (1990.0, 1990.2)
e.scalp_mode = "agressif"
for k in range(eg.AGR_MAX + 3):
    end = mk.t[j + 1 + k]
    e.mk, e.bars = bt.Market(marche(end)), marche(end)
    e.agr_step(DAY, len(e.mk.t) - 1)
    e.agr_step(DAY, len(e.mk.t) - 1)  # v3.19 : même minute, une de plus (les unes à la suite des autres)
opened = e.db.execute("SELECT side FROM trades WHERE sleeve='Scalp' AND t_out IS NULL").fetchall()
assert len(opened) == eg.AGR_MAX and all(r["side"] == 1 for r in opened), len(opened)
end = mk.t[jd + 1]
e.mk, e.bars = bt.Market(marche(end)), marche(end)
e.agr_step(DAY, len(e.mk.t) - 1)  # plein : le signal de vente n'ouvre rien
assert e.db.execute("SELECT count(*) AS n FROM trades WHERE sleeve='Scalp'").fetchone()["n"] == eg.AGR_MAX
e.db.execute("UPDATE trades SET t_out=?, px_out=0, reason='HEURE', pnl=0, r=0 WHERE id=1", (end.isoformat(),))
end = mk.t[jd + 2]
e.mk, e.bars = bt.Market(marche(end)), marche(end)
e.agr_step(DAY, len(e.mk.t) - 1)  # une place libre : la vente s'ouvre à côté des 4 achats
rows = e.db.execute("SELECT side FROM trades WHERE sleeve='Scalp' AND t_out IS NULL ORDER BY id").fetchall()
assert [r["side"] for r in rows] == [1, 1, 1, 1, -1], [r["side"] for r in rows]
assert len(e.db.execute("SELECT 1 FROM trades").fetchall()) == eg.AGR_MAX + 1
# v3.19 : les unes à la suite des autres dans la même minute, jusqu'à AGR_MAX ; un ordre refusé n'est pas réessayé en boucle
e = eg.Engine(os.path.join(tempfile.mkdtemp(), "t.db"))
e.tick = lambda: (1990.0, 1990.2)
end = mk.t[j + 1]
e.mk, e.bars = bt.Market(marche(end)), marche(end)
for _ in range(eg.AGR_MAX + 3):
    e.agr_step(DAY, len(e.mk.t) - 1)
assert e.db.execute("SELECT count(*) AS n FROM trades").fetchone()["n"] == eg.AGR_MAX
e.db.execute("UPDATE trades SET t_out=?, px_out=0, reason='GAIN', pnl=0, r=0 WHERE id=2", (end.isoformat(),))
e.agr_step(DAY, len(e.mk.t) - 1)  # une place libérée dans la même minute : remplacée tout de suite
assert len(e.open_trades(True)) == eg.AGR_MAX and e.db.execute("SELECT count(*) AS n FROM trades").fetchone()["n"] == eg.AGR_MAX + 1
e2 = eg.Engine(os.path.join(tempfile.mkdtemp(), "t.db"))  # ordre refusé : un seul essai par minute
e2.tick = lambda: (1990.0, 1990.2)
e2.mk, e2.bars = e.mk, e.bars
calls = []
e2.on_decision = lambda dec, day, key: calls.append(key)
e2.agr_step(DAY, len(e2.mk.t) - 1)
e2.agr_step(DAY, len(e2.mk.t) - 1)
assert len(calls) == 2 and calls[0] == calls[1], calls  # même clé : on_decision l'écarte (décision déjà traitée)
print("OK : plusieurs positions")
# v3.25 : la bougie précédente décide, pas celle en cours : 09:40 (plate, en cours) après 09:39 (rouge) -> achat
e = eg.Engine(os.path.join(tempfile.mkdtemp(), "t.db"))
e.tick = lambda: (1990.0, 1990.2)
end = pd.Timestamp("2025-06-10 09:40", tz="UTC")
e.mk, e.bars = bt.Market(marche(end)), marche(end)
e.agr_step(DAY, len(e.mk.t) - 1)
assert [r["side"] for r in e.db.execute("SELECT side FROM trades").fetchall()] == [1]
end = pd.Timestamp("2025-06-10 09:50", tz="UTC")  # 09:50 verte en cours, 09:49 plate -> rien
e.mk, e.bars = bt.Market(marche(end)), marche(end)
e.agr_step(DAY, len(e.mk.t) - 1)
assert e.db.execute("SELECT count(*) AS n FROM trades").fetchone()["n"] == 1
print("OK : bougie précédente")

# 7. v3.27 : lot selon le capital (0,01 par tranche de 10 $, 0,01 au moins, 0,08 au plus en v3.28), pas selon le niveau de risque
for bal, lot in ((0, 0.01), (5, 0.01), (10, 0.01), (19.99, 0.01), (20, 0.02), (80, 0.08), (87, 0.08), (79.99, 0.07), (1000, 0.08)):  # v3.28 : 0,08 au plus
    assert abs(eg.agr_lot(bal) - lot) < 1e-12, (bal, eg.agr_lot(bal))
for level in (1.0, 3.0):
    e = eg.Engine(os.path.join(tempfile.mkdtemp(), "t.db"))
    e.tick = lambda: (1990.0, 1990.2)
    e.risk_level = level
    end = mk.t[j + 1]
    e.mk, e.bars = bt.Market(marche(end)), marche(end)
    e.agr_step(DAY, len(e.mk.t) - 1)
    tr3 = e.db.execute("SELECT * FROM trades").fetchone()
    assert tr3["lots"] == eg.agr_lot(e.ledger(True, 1990.0, 0.2)["solde"]), (level, dict(tr3))
    assert abs(tr3["tp"] - tr3["px_in"] - 30 * eg.PIP) < 1e-6, dict(tr3)  # mêmes distances quel que soit le lot
print("OK : lot selon le capital")
