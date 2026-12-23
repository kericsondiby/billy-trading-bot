"""Point de marché toutes les 2 h (PYTHONPATH=research:. .venv/bin/python tests/test_analyse.py).

Mardi 10/06/2025 (journée ouverte lundi 21:00 UTC) : range asiatique 1995-2005 entre 23:00 et 07:00 UTC,
prix à 2003 dès 09:00 UTC, range d'ouverture de New York 2002-2010 (13:30-14:00 UTC), tendance
haussière, trade Asie de la nuit clôturé. Rien n'est envoyé : seul le message est construit.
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
fr = eg.fr


def moteur(end: str, atr: float = 20.0, londres_ouvert: bool = False):
    idx = pd.date_range("2025-06-09 21:00", end, freq="1min", tz="UTC").as_unit("s")
    p = np.where(idx >= pd.Timestamp("2025-06-10 09:00", tz="UTC"), 2003.0, 2000.0)
    m1 = pd.DataFrame({"o": p, "h": p, "l": p, "c": p}, index=idx)
    for t, col, v in (("02:00", "h", 2005.0), ("03:00", "l", 1995.0), ("13:40", "h", 2010.0), ("13:50", "l", 2002.0)):
        if pd.Timestamp(f"2025-06-10 {t}", tz="UTC") in idx:
            m1.loc[pd.Timestamp(f"2025-06-10 {t}", tz="UTC"), col] = v
    for k in ("o", "h", "l", "c"):
        m1["a" + k] = m1[k] + 0.2
    m1["sp"] = 0.2
    e = eg.Engine(os.path.join(tempfile.mkdtemp(), "t.db"))
    e.mk = bt.Market(m1)
    e.mk.atr, e.mk.trend = np.full(len(e.mk.days), atr), np.ones(len(e.mk.days))
    trades = [("Asie", 1, 2000.0, 1990.0, "2025-06-10T06:00:00+00:00", 3.1, 0.31, "HEURE")]
    if londres_ouvert:
        trades.append(("Londres", 1, 2005.05, 1995.0, None, None, None, None))
    for sleeve, side, px_in, sl, t_out, pnl, r, why in trades:
        e.db.execute("INSERT INTO trades(sleeve, day, side, lots, t_in, px_in, sl, tp, exit_at, spread_in, risk_usd,"
                     " t_out, pnl, r, reason, paper) VALUES (?,?,?,0.01,?,?,?,NULL,'2025-06-10T20:30:00+00:00',0.2,"
                     " 10.05,?,?,?,?,1)", (sleeve, DAY.isoformat(), side, idx[0].isoformat(), px_in, sl, t_out, pnl, r, why))
    e.bars = m1
    return e, idx


def analyse(end: str, atr: float = 20.0, londres_ouvert: bool = False) -> dict[str, str]:
    e, idx = moteur(end, atr, londres_ouvert)
    msg = e.analysis(idx[-1].to_pydatetime(), DAY, 0, len(idx) - 1)
    print(msg, end="\n\n")
    return {line.split(" : ")[0]: line for line in msg.splitlines()[2:]} | {"titre": msg.splitlines()[0],
                                                                         "prix": msg.splitlines()[1]}


# 10:00 UTC (11:00 Londres) : fenêtre de Londres ouverte, New York pas encore commencé
m = analyse("2025-06-10 10:00")
assert m["titre"] == "🔎 Billy · point de marché de 10:00 UTC", m["titre"]
assert m["prix"] == (f"Or {fr(2003)} $ (+3,00 $ en 2 h) · séance {fr(1995)} – {fr(2005)}, amplitude 10,00 $, "
                     "soit 50 % de l'ATR (20,00 $)"), m["prix"]
assert m["• Asie"].endswith("trade clôturé +3,10 $ (+0,31 R), sortie HEURE"), m["• Asie"]
assert m["• Londres"].endswith(f"range asiatique {fr(1995)} – {fr(2005)} (10,00 $), achat au-dessus de {fr(2005)} "
                               f"(à 2,00 $), vente sous {fr(1995)} (à 8,00 $)"), m["• Londres"]
assert m["• New York"].endswith("fenêtre à 14:00 UTC"), m["• New York"]
assert m["Tendance haussière (moyenne 20 j)"].endswith("New York n'achète que")
# Range plus large que l'ATR : la poche ne tradera pas aujourd'hui
m = analyse("2025-06-10 10:00", atr=5.0)
assert m["• Londres"].endswith("plus large que l'ATR : pas de trade aujourd'hui"), m["• Londres"]
# Position Londres ouverte (papier) : latent au prix courant, en $ et en R
m = analyse("2025-06-10 10:00", londres_ouvert=True)
assert m["• Londres"].endswith(f"ACHAT 0,01 lot à {fr(2005.05, 3)}, latent −2,05 $ (−0,20 R) · stop {fr(1995, 3)}"
                               " · sortie à 20:30 UTC"), m["• Londres"]
# 14:30 UTC (10:30 NY) : Londres terminé sans cassure ; New York en tendance haussière, achat seulement
m = analyse("2025-06-10 14:30")
assert m["• Londres"].endswith("pas de cassure aujourd'hui"), m["• Londres"]
assert m["• New York"].endswith(f"range d'ouverture {fr(2002)} – {fr(2010)} (8,00 $), achat au-dessus de {fr(2010)} "
                                "(à 7,00 $)"), m["• New York"]


# Graphique de la console : seuils encore en jeu (fenêtre ouverte, pas de décision du jour, sens permis)
def niveaux(end: str, atr: float = 20.0, decision: str | None = None):
    e, idx = moteur(end, atr)
    if decision:
        e.db.execute("INSERT INTO decisions VALUES (?, ?, '', 'pris')", (decision, DAY.isoformat()))
    e.publish(idx[-1].to_pydatetime(), True, DAY, 0, len(idx) - 1)
    return [(lv["sleeve"], lv["side"], lv["price"]) for lv in e.status["levels"]], e.status["minute_bar"]


lv, bar = niveaux("2025-06-10 10:00")
assert lv == [("Londres", 1, 2005.0), ("Londres", -1, 1995.0)], lv
assert bar == {"time": int(pd.Timestamp("2025-06-10 10:00", tz="UTC").timestamp()),
               "open": 2003.0, "high": 2003.0, "low": 2003.0, "close": 2003.0}, bar
assert niveaux("2025-06-10 10:00", atr=5.0)[0] == []  # range plus large que l'ATR
assert niveaux("2025-06-10 10:00", decision="Londres")[0] == []  # Londres a déjà décidé
assert niveaux("2025-06-10 14:30")[0] == [("New York", 1, 2010.0)]  # Londres fini ; NY achète seulement
print("OK : point de marché (prix, ranges et seuils de cassure, positions, fenêtres à venir) et seuils du graphique")
