"""Bouton Algo Trading depuis l'appli (PYTHONPATH=research:. .venv/bin/python tests/test_algo.py)."""
import os
import tempfile
from types import SimpleNamespace

os.environ.pop("TELEGRAM_BOT_TOKEN", None)

from billy import engine as eg  # noqa: E402

e = eg.Engine(os.path.join(tempfile.mkdtemp(), "t.db"))
term = {"trade_allowed": False}
e.mt5 = lambda name, *a, **k: term
sent = []


def algo_trading(enable):  # pont : bascule et renvoie l'état relu
    sent.append(enable)
    term["trade_allowed"] = enable
    return enable


e.conn = SimpleNamespace(root=SimpleNamespace(algo_trading=algo_trading))
assert e.set_algo(True) is True and e.algo is True and sent == [True]
assert "Algo Trading du terminal MT5 activé" in e.logs[-1]
e.conn.root.algo_trading = lambda enable: False  # le terminal ne suit pas
assert e.set_algo(True) is False and "n'a pas suivi" in e.logs[-1]
print("OK : Algo Trading")
