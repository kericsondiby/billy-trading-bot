"""Instance BTCUSD (PYTHONPATH=research:. .venv/bin/python tests/test_btc.py) : réglages propres au symbole."""
import os
from datetime import date

os.environ["SYMBOL"] = "BTCUSD"
os.environ.pop("TELEGRAM_BOT_TOKEN", None)

from billy import engine as eg  # noqa: E402

assert (eg.CONTRACT, eg.SLIP, eg.SCALP_SPREAD) == (1.0, 0.55, 10.0)
assert (eg.PIP, eg.AGR_GAIN_PIPS, eg.AGR_STOP_PIPS, eg.AGR_TP_PIPS) == (1.0, 5, 100, 300)  # v3.27 : en pips
assert not eg.early_close(date(2026, 12, 24)) and not eg.early_close(date(2026, 11, 27))  # BTC cote tous les jours
sent = []
tg = eg.Telegram()
tg.enabled, tg.q = True, type("Q", (), {"put_nowait": staticmethod(sent.append)})()
tg.send("⚡ Billy · scalping agressif")
assert sent == ["⚡ Billy BTCUSD · scalping agressif"], sent
print("OK : BTCUSD")
