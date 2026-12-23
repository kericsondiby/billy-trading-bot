"""Option scalping (PYTHONPATH=research:. .venv/bin/python tests/test_scalp.py).

Mardi 10/06/2025 : l'or monte de 9 $ par heure en oscillant de ±0,5 $, puis replie de 6 $ à 10:00 UTC (écart bien
au-delà de 2,5 ATR M1 sous l'EMA20, prix encore au-dessus d'il y a 1 h et 4 h) : signal d'achat. Moteur en observation
(papier), aucun ordre envoyé.
"""
import os
import tempfile
from datetime import date, datetime, timezone

import numpy as np
import pandas as pd

os.environ.pop("TELEGRAM_BOT_TOKEN", None)

import backtest as bt  # noqa: E402
from billy import engine as eg  # noqa: E402

DAY = date(2025, 6, 10)


def marche(end="2025-06-10 10:00", drop_at="2025-06-10 10:00", spread=0.2, start="2025-06-10 03:00", drift=0.15, dip=6.0):
    """Tendance de `drift` $ par minute avec une oscillation de ±0,5 $, puis repli brusque de `dip` $ dès drop_at."""
    idx = pd.date_range(start, end, freq="1min", tz="UTC").as_unit("s")
    k = np.arange(len(idx))
    c = 1950 + drift * k + 0.5 * np.where(k % 2, 1.0, -1.0)
    c[idx >= pd.Timestamp(drop_at, tz="UTC")] -= dip
    m1 = pd.DataFrame({"o": c, "h": c + 0.3, "l": c - 0.3, "c": c}, index=idx)
    for k in ("o", "h", "l", "c"):
        m1["a" + k] = m1[k] + spread
    m1["sp"] = spread
    return m1


# 1. Signal : achat sous l'EMA20, stop à 3 ATR M1, objectif à 2× le stop, sortie 60 min après
mk = bt.Market(marche())
i = len(mk.t) - 1
dec = eg.decide_scalp(mk, i)
assert dec and dec.sleeve == "Scalp" and dec.side == 1 and dec.hold == 60, dec
assert abs(dec.tp_dist - 2 * dec.sl_dist) < 1e-9 and dec.sl_dist > 0, dec
assert eg.decide_scalp(mk, i - 1) is None  # oscillation de ±0,5 $ : pas d'écart suffisant
assert "tendance haussière sur 1 h et 4 h" in dec.note, dec.note
# v3.3 : jamais contre la tendance du moment. Repli de 12 $ : le prix passe sous celui d'il y a 1 h, pas de signal malgré
# l'écart ; en tendance baissière, une pointe de 6 $ se vend
assert eg.decide_scalp(bt.Market(marche(dip=12.0)), i) is None
down = eg.decide_scalp(bt.Market(marche(drift=-0.15, dip=-6.0)), i)
assert down and down.side == -1 and "baissière" in down.note, down
# hors des heures (06:00 UTC), spread trop large, historique trop court : pas de signal
night = bt.Market(marche("2025-06-10 06:00", "2025-06-10 06:00", start="2025-06-09 22:00"))
assert eg.decide_scalp(night, len(night.t) - 1) is None
short = bt.Market(marche(start="2025-06-10 06:00"))
assert eg.decide_scalp(short, len(short.t) - 1) is None
assert eg.decide_scalp(bt.Market(marche(spread=0.5)), i) is None

# 2. Moteur : une seule position de scalping, 0,01 lot par niveau de risque (v3.9), sortie à la minute exacte
e = eg.Engine(os.path.join(tempfile.mkdtemp(), "t.db"))
e.mk, e.bars = bt.Market(marche("2025-06-10 10:01")), marche("2025-06-10 10:01")
e.tick = lambda: (1990.0, 1990.2)
e.risk_level = 5.0
n = len(e.mk.t) - 1  # minute en cours 10:01 : la minute terminée 10:00 porte le signal
e.scalp_step(DAY, n)
e.scalp_step(DAY, n)  # même minute, position ouverte : rien de plus
rows = e.db.execute("SELECT * FROM trades WHERE sleeve='Scalp'").fetchall()
assert len(rows) == 1, len(rows)
tr = rows[0]
assert tr["lots"] == 0.05 and tr["side"] == 1 and tr["paper"] == 1, dict(tr)  # v3.9 : 0,01 lot par niveau (5×)
t_in, exit_at = datetime.fromisoformat(tr["t_in"]), datetime.fromisoformat(tr["exit_at"])
assert exit_at.second == 0 and exit_at.microsecond == 0 and 59 <= (exit_at - t_in).total_seconds() / 60 <= 60, exit_at
# la clé de décision est la minute du signal : les poches du jour ne sont pas touchées
assert e.db.execute("SELECT day FROM decisions WHERE sleeve='Scalp'").fetchone()["day"] == "2025-06-10 10:00"
assert "Scalp" not in {r["sleeve"] for r in e.db.execute("SELECT sleeve FROM decisions WHERE day=?", (DAY.isoformat(),))}

# 3. Plafond : 20 trades dans la journée, puis plus rien jusqu'au lendemain
e.db.execute("UPDATE trades SET t_out=?, px_out=1990, reason='SL', pnl=-1, r=-0.1 WHERE sleeve='Scalp'",
             (datetime.now(timezone.utc).isoformat(),))
for _ in range(19):
    e.db.execute("INSERT INTO trades(sleeve, day, side, lots, t_in, px_in, sl, exit_at, risk_usd, t_out, pnl, r, paper)"
                 " VALUES ('Scalp', ?, 1, 0.01, '2025-06-10T09:00:00+00:00', 2000, 1999, '2025-06-10T10:00:00+00:00',"
                 " 1, '2025-06-10T09:10:00+00:00', 1, 1, 1)", (DAY.isoformat(),))
e.db.execute("DELETE FROM decisions")
e.scalp_step(DAY, n)
assert e.db.execute("SELECT count(*) n FROM trades WHERE sleeve='Scalp'").fetchone()["n"] == 20  # aucune entrée de plus
assert e.scalp_day(DAY, True)["trades"] == 20 and e.setting("scalp_stop") == DAY.isoformat()

# 4. Boutons : mode gardé en base (un redémarrage ne le change pas) ; "1", valeur d'avant les deux modes = combiné
path = os.path.join(tempfile.mkdtemp(), "modes.db")
e2 = eg.Engine(path)
assert e2.scalp_mode == "off"
for mode, stored in (("combine", "1"), ("pure", "pure"), ("off", "0")):
    assert e2.set_scalp(mode) == mode and e2.setting("scalp") == stored
    assert eg.Engine(path).scalp_mode == mode
try:
    e2.set_scalp("autre")
    raise SystemExit("mode inconnu accepté")
except KeyError:
    assert e2.scalp_mode == "off"


# 5. Un relevé de marché : les poches décident sauf en pur, le scalping tourne sauf éteint
class Fixe(datetime):
    @classmethod
    def now(cls, tz=None):
        return datetime(2025, 6, 10, 10, 1, 30, tzinfo=tz)


eg.datetime = Fixe
e.refresh = e.refresh_account = lambda: None
e.publish = lambda *a: None
e.analysis = e.daily_report = lambda *a: ""
appels = []
eg.decisions_at = lambda mk, k, j: appels.append("poches") or []
e.scalp_step = lambda day, i: appels.append("scalp")
for mode, attendu in (("off", {"poches"}), ("combine", {"poches", "scalp"}), ("pure", {"scalp"})):
    e.set_scalp(mode)
    appels.clear()
    e.step()
    assert set(appels) == attendu, (mode, appels)
del e.publish, e.analysis, e.daily_report

# 6. Pur : les poches s'affichent en pause, sans fenêtre ni seuil ; une position déjà ouverte reste affichée et suivie
k, bid = len(e.mk.days) - 1, float(e.mk.c[n])
now = Fixe.now(timezone.utc)
e.publish(now, True, DAY, k, n)
st = e.status
assert st["scalp"]["mode"] == "pure" and st["scalp"]["enabled"]
assert st["levels"] == [] and all(s["next"] is None and s["today"] == eg.PAUSE for s in st["sleeves"]), st["sleeves"]
assert "• Asie : en pause" in e.analysis(now, DAY, k, n)
assert "Asie : en pause" in e.daily_report(DAY, bid, 0.2)
e.db.execute("INSERT INTO trades(sleeve, day, side, lots, t_in, px_in, sl, exit_at, risk_usd, paper) VALUES "
             "('Londres', ?, 1, 0.01, '2025-06-10T08:30:00+00:00', 1995, 1980, '2025-06-10T20:30:00+00:00', 15, 1)",
             (DAY.isoformat(),))
assert "• Londres : ACHAT" in e.analysis(now, DAY, k, n)
vus = []
e.manage = lambda tr, t, force=None: vus.append(tr["sleeve"])
e.publish = lambda *a: None
e.step()
assert "Londres" in vus, vus
# Combiné : le suivi habituel des poches
e.set_scalp("combine")
del e.publish
e.publish(now, True, DAY, k, n)
assert all(s["next"] and s["today"] != eg.PAUSE for s in e.status["sleeves"]), e.status["sleeves"]
# Le statut publié suit le bouton sans attendre le relevé suivant
e.set_scalp("off")
assert e.status["scalp"]["mode"] == "off" and not e.status["scalp"]["enabled"]
print("scalping : OK")
