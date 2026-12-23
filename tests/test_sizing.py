"""Taille calculée sur l'objectif, intérêts composés et coupe-circuits
(PYTHONPATH=research:. .venv/bin/python tests/test_sizing.py).

Billy armé, ordres simulés (rien n'est envoyé à MT5) : lot = solde × BILLY_GAIN ÷ distance de l'objectif,
arrondi à 0,01 lot ; petit compte (démo) : au moins 0,01 lot par niveau de risque quel que soit le solde,
ramené sous une perte au stop de BILLY_MAX_RISK du solde, sinon abstention.
"""
import os
import tempfile
from datetime import date

import numpy as np

os.environ["BILLY_MAX_RISK"] = "0.30"
os.environ.pop("BILLY_GAIN", None)
os.environ.pop("BILLY_PAPER_ONLY", None)
os.environ.pop("TELEGRAM_BOT_TOKEN", None)

from billy import engine as eg  # noqa: E402

DAY = date(2026, 10, 7)
# (stop, objectif) du plan : New York 1× le range, Asie +0,25 ATR (stop 1 ATR), Londres 1,5× le range
NY, ASIE, LONDRES = (22.0, 22.0), (86.0, 21.5), (45.0, 67.5)


def engine(balance: float, mode: int = 0) -> eg.Engine:
    e = eg.Engine(os.path.join(tempfile.mkdtemp(), "t.db"))
    e.active = True
    e.account = {"trade_mode": mode, "balance": balance, "login": 1, "server": "test"}  # mode 0 : démo, 2 : réel
    e.tick = lambda: (4000.0, 4000.18)
    e.order = lambda req, check=False: {"retcode": 10009, "order": 42, "price": req["price"]}
    return e


def run(balance: float, sleeve: str, stop_tp: tuple[float, float], level: float = 1.0, mode: int = 0):
    e = engine(balance, mode)
    e.risk_level = level
    e.on_decision(eg.Decision(sleeve, 1, None, stop_tp[0], stop_tp[1], (2, 0), "test"), DAY)
    tr = e.db.execute("SELECT lots FROM trades").fetchone()
    out = e.db.execute("SELECT outcome FROM decisions").fetchone()["outcome"]
    return (tr["lots"] if tr else 0.0), out


assert eg.GAIN == 0.01
# 10 000 $ : objectif atteint ≈ +1 % (100 $), arrondi vers le bas — le lot dépend de la distance de l'objectif
assert run(10_000, "New York", NY)[0] == 0.04  # 100 / (22 × 100) = 0,045
assert run(10_000, "Asie", ASIE)[0] == 0.04  # 100 / (21,5 × 100) = 0,047
assert run(10_000, "Londres", LONDRES)[0] == 0.01  # 100 / (67,5 × 100) = 0,015
assert run(10_000, "New York", NY, level=0.5)[0] == 0.02  # ½ du gain visé
# Intérêts composés : le lot suit le solde
assert run(50_000, "New York", NY)[0] == 0.22
assert run(50_000, "Asie", ASIE)[0] == 0.23
# 99,98 $ : sous 0,01 lot. New York (stop 22 $ ≤ 30 % du solde) → 0,01 lot ; Asie (stop 86 $) → abstention
assert run(99.98, "New York", NY)[0] == 0.01
lots, out = run(99.98, "Asie", ASIE)
assert lots == 0 and "risquerait 86,00 $" in out, out
# 0,03 lot à 3× risquerait 66 $ > 30 % de 213 $ (63,90 $) : ramené à 0,02 lot
assert run(213.0, "New York", NY, level=3)[0] == 0.02
# BILLY_MAX_RISK=1 : 0,01 lot à chaque signal, même si le stop dépasse le solde
eg.MAX_RISK = 1.0
assert run(99.98, "Asie", ASIE)[0] == 0.01
assert run(99.98, "Londres", LONDRES)[0] == 0.01
# Petit compte : 0,01 lot par niveau de risque quel que soit le solde (16/10) ; ¼ et ½ restent à 0,01
assert run(213.0, "Asie", ASIE, level=3)[0] == 0.03
assert run(213.0, "Londres", LONDRES, level=10)[0] == 0.1
assert run(213.0, "New York", NY, level=0.5)[0] == 0.01
assert run(10_000, "New York", NY, level=3)[0] == 0.13  # le plan donne plus : 300 / (22 × 100) = 0,136
# Compte réel : le mode petit compte exige BILLY_ALLOW_REAL=1 (compte Pro réel de 100 $, choix du 14/10)
lots, out = run(100.0, "Asie", ASIE, mode=2)
assert lots == 0 and "< 0,01" in out, out
eg.ALLOW_REAL = True
assert run(100.0, "Asie", ASIE, mode=2)[0] == 0.01
eg.ALLOW_REAL = False
# v3.4 : le plafond vaut aussi pour le scalping. Stop à 7 $ : 0,01 lot risque 7 $
SCALP = (7.0, 14.0)
assert run(10.0, "Scalp", SCALP)[0] == 0.01  # BILLY_MAX_RISK=1 : pas de plafond (comportement d'avant)
eg.MAX_RISK = 0.30
lots, out = run(10.0, "Scalp", SCALP)  # 7 $ > 30 % de 10 $ : refusé
assert lots == 0 and "risquerait 7,00 $" in out and "3,00 $" in out, out
assert run(100.0, "Scalp", SCALP)[0] == 0.01  # 7 $ ≤ 30 % de 100 $
eg.MAX_RISK = 0.02
assert run(100.0, "Scalp", SCALP)[0] == 0  # 7 $ > 2 % de 100 $
assert run(400.0, "Scalp", SCALP)[0] == 0.01  # 7 $ ≤ 2 % de 400 $ (8 $)
eg.MAX_RISK = 0.30

# Le terminal passe sur un compte réel pendant que Billy est armé, sans BILLY_ALLOW_REAL : désarmé au relevé
e = engine(100.0)
e.tg.send = lambda msg: None
e.mt5 = lambda name, *a, **k: {"trade_mode": 2, "login": 7, "server": "Exness-MT5Real", "balance": 100.0} \
    if name == "account_info" else {"trade_allowed": True} if name == "terminal_info" else []
e.refresh_account()
assert not e.active and e.setting("active") == "0"
eg.ALLOW_REAL = True
e = engine(100.0)
e.mt5 = lambda name, *a, **k: {"trade_mode": 2, "login": 7, "server": "Exness-MT5Real", "balance": 100.0} \
    if name == "account_info" else {"trade_allowed": True} if name == "terminal_info" else []
e.refresh_account()
assert e.active  # réel autorisé : reste armé
eg.ALLOW_REAL = False

# Coupe-circuits proportionnels au gain visé (à 1 % : −6 % sur la journée, gain visé ÷ 2 à −18 %, arrêt à −24 %)
assert np.allclose((eg.DAILY_STOP, eg.DD_HALF, eg.DD_STOP), (-0.06, -0.18, -0.24))
eg.CAPITAL = 10_000.0
e = eg.Engine(os.path.join(tempfile.mkdtemp(), "t.db"))
for pnl in (-2000.0, -500.0):
    e.db.execute("INSERT INTO trades(sleeve, day, side, lots, t_in, px_in, sl, exit_at, spread_in, risk_usd, t_out,"
                 " px_out, reason, pnl, r, paper) VALUES ('Asie', '2026-01-02', 1, 1, '2026-01-01T23:00:00+00:00',"
                 " 4000, 3920, '2026-01-02T07:00:00+00:00', 0.2, 8000, '2026-01-02T07:00:00+00:00', 3980, 'HEURE',"
                 " ?, 0, 1)", (pnl,))
    acct = e.ledger(True, 4000.0, 0.2)
    if pnl == -2000.0:  # −20 % : risque divisé par 2, pas encore d'arrêt
        assert acct["multiplicateur"] == 0.5 and acct["blocage"] is None, acct
assert acct["blocage"] == "drawdown ≥ 24 % : arrêt complet, revue nécessaire", acct

# Staging (BILLY_PAPER_ONLY) : l'armement est refusé avant tout appel à MT5
eg.PAPER_ONLY = True
e = engine(10_000)
e.active = False
assert "staging" in e.set_active(True) and not e.active
eg.PAPER_ONLY = False

# Le vrai order() : stop et objectif viennent des tableaux de Market (np.float64). Ils doivent partir
# en float Python, sinon le pont RPyC les passe en netref et MT5 refuse (« Invalid "sl" argument », 06/10).
sent = {}
e = engine(99.98)
del e.order
e.mt5 = lambda name, **req: sent.update(req) or {"retcode": 10009, "order": 42, "price": req["price"]}
e.on_decision(eg.Decision("New York", -1, np.float64(4012.5), None, np.float64(12.5), (16, 30), "test"), DAY)
assert sent and all(type(v) in (int, float, str) for v in sent.values()), sent
assert sent["tp"] == round(4000.0 - 12.5, 3), sent
print("OK : lot calculé sur l'objectif, intérêts composés, petit compte (démo ou réel autorisé), verrou du compte réel, "
      "coupe-circuits et staging")
