"""Moteur live de Billy.

Les décisions appliquent les règles de docs/PLAN_DE_TRADING.md §5 sur les mêmes structures que
research/backtest.py (classe Market) ; tests/test_fidelite.py vérifie, minute par minute sur
l'historique, qu'elles reproduisent les signaux du backtest.

Deux modes :
- observation (par défaut) : trades simulés sur un capital papier, aucun ordre envoyé ;
- armé : ordres réels sur le compte du terminal MT5 du conteneur mt5 (pont RPyC), stop et
  objectif posés côté serveur, chaque poche identifiée par son numéro magique (les positions
  ouvertes à la main ou par un autre robot ne sont jamais touchées). Comptes démo uniquement, sauf BILLY_ALLOW_REAL=1.
"""
from __future__ import annotations

import json
import logging
import math
import os
import queue
import sqlite3
import threading
import time
import urllib.request
from collections import deque
from dataclasses import dataclass
from datetime import date, datetime, time as dtime, timedelta, timezone
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd
import rpyc
from pandas.tseries.holiday import USFederalHolidayCalendar
from rpyc.utils.classic import obtain

import backtest as bt
from billy import db

log = logging.getLogger("billy")
NY = ZoneInfo("America/New_York")
LONDON = ZoneInfo("Europe/London")
UTC = timezone.utc

SYMBOL = os.getenv("SYMBOL", "XAUUSD")
MT5_HOST = os.getenv("MT5_HOST", "mt5")
MT5_PORT = int(os.getenv("MT5_PORT", "8001"))
CAPITAL = float(os.getenv("PAPER_CAPITAL", "25000"))
DB_PATH = os.getenv("BILLY_DATABASE_URL") or os.getenv("BILLY_DB", "var/billy.db")  # URL Postgres ou fichier SQLite
ALLOW_REAL = os.getenv("BILLY_ALLOW_REAL") == "1"  # verrou : comptes réels refusés par défaut
# Petit compte (démo, ou réel avec BILLY_ALLOW_REAL=1) : quand le plan donne moins, Billy prend 0,01 lot par
# niveau de risque (3× = 0,03 lot ; ¼ et ½ : 0,01), ramené sous une perte au stop de BILLY_MAX_RISK du solde
# (fraction). 1 (choix de l'utilisateur) = pas de plafond, à chaque signal des trois poches : le stop-out du
# courtier borne la perte au solde. Le plafond se substitue aux coupe-circuits en %, qu'un seul trade à
# 0,01 lot dépasserait ; sous 1, il freine de lui-même quand le solde baisse. 0 = plan strict.
MAX_RISK = float(os.getenv("BILLY_MAX_RISK", "0"))
# Plan §5.4 : la taille vise un gain fixe. Objectif atteint = +BILLY_GAIN du solde, quelle que soit la poche ;
# le solde est relu à chaque trade (intérêts composés). 1 % en phase 1, 1,5 % ensuite (plan §7).
GAIN = float(os.getenv("BILLY_GAIN", "0.01"))
PAPER_ONLY = os.getenv("BILLY_PAPER_ONLY") == "1"  # staging : l'armement est refusé
# Instance qui suit le terminal MT5 partagé (billy-btc, 21/12 : les deux instances se disputaient le terminal quand
# l'utilisateur passait l'or sur son compte réel) : elle n'en change jamais le compte, elle adopte celui du terminal
# et se met alors en observation. Le compte se choisit depuis l'instance de l'or.
FOLLOW = os.getenv("BILLY_FOLLOW_TERMINAL") == "1"
# Coffre des mots de passe des comptes MT5 (clé Fernet, seulement dans le .env du serveur) : sans clé, Billy
# refuse d'en garder et le terminal se sert de ceux enregistrés par VNC.
VAULT_KEY = os.getenv("BILLY_VAULT_KEY", "")
# Par symbole (BTCUSD : demande de l'utilisateur du 20/12, une instance de Billy par symbole, SYMBOL dans le compose) :
# unités par lot, glissement supposé par exécution ($ de prix, hypothèse du backtest : papier et garde-fou), spread
# maximal du scalping ($ de prix, ≈ 2× le spread actuel). BTC : glissement de l'or en fraction du prix (research/btc.py).
CONTRACT, SLIP, SCALP_SPREAD = {"XAUUSD": (100.0, 0.05, 0.30), "BTCUSD": (1.0, 0.55, 10.0)}[SYMBOL]
WINDOW = 60000  # minutes d'historique gardées (~43 jours : ATR14 et SMA20 en ont besoin)

# Plan §5 : objectif (× ATR pour l'Asie, × range pour les cassures) et coût maximal en R, calibrés sur 2015-2021
TARGET = {"Asie": 0.25, "Londres": 1.5, "New York": 1.0}
CMAX = {"Asie": 0.0079, "Londres": 0.0216, "New York": 0.0297}
MAGIC = {"Asie": 7101, "Londres": 7102, "New York": 7103, "Scalp": 7104}
# Protection des gains (plan §4.10), v3.2 (10/11, demande de l'utilisateur) : (be, usd, pa, f0, f1), voir bt.stop_path.
# 1. Point mort : dès `usd` $ de gain ou be du chemin vers l'objectif (le premier atteint), le stop passe au prix d'entrée.
# 2. Suiveur progressif de la v3.0 : dès pa du chemin, le stop verrouille f0 du meilleur gain, puis une part qui monte
#    jusqu'à f1 à l'objectif. (La v3.0 du 28/10 l'appliquait dès 25 % sur toutes les poches et le scalping, sans point
#    mort : (0.25, 0.3, 0.7) ; la v2.2 mettait le point mort dès 60 % en Asie et à New York. Chiffres : plan §4.10.)
SUIVEUR = (0.3, 3.0, 0.6, 0.3, 0.7)
TRAIL = {"Asie": SUIVEUR, "Londres": SUIVEUR, "New York": SUIVEUR, "Scalp": SUIVEUR}
TRAIL_RULE = (f"Dès {SUIVEUR[1]:g} $ de gain ou {100 * SUIVEUR[0]:g} % du chemin vers l'objectif, le stop passe au prix "
              f"d'entrée (point mort) ; dès {100 * SUIVEUR[2]:g} %, stop suiveur progressif : il verrouille "
              f"{100 * SUIVEUR[3]:g} % du meilleur gain, jusqu'à {100 * SUIVEUR[4]:g} % près de l'objectif.")
# ¼, ½, puis 1× à 10× le gain visé du plan (choix de l'utilisateur le 15/10 : jusqu'à 10×, à ses risques)
RISK_LEVELS = (0.25, 0.5) + tuple(float(n) for n in range(1, 11))
# Coupe-circuits proportionnels au gain visé (plan §5.6), juste au-delà des pires cas 2015-2026 (jour −5 g,
# drawdown −22 g) : à 1 %, perte du jour −6 %, gain visé ÷ 2 à −18 %, arrêt à −24 %
DAILY_STOP, DD_HALF, DD_STOP = -6 * GAIN, -18 * GAIN, -24 * GAIN
# Scalping (option de l'utilisateur du 28/10, bouton de la console, éteint par défaut) : retour vers l'EMA20 des
# bougies d'une minute après un écart de 2,5 ATR M1, stop à 3 ATR M1, objectif 2 R, sortie au plus tard 60 min,
# entrées de 07:00 à 20:00 UTC, une position à la fois. Le moins mauvais de 36 réglages, mais perdant : −0,13 à
# −0,17 R par trade après coûts sur 2015-2026 avec le simulateur du backtest (research/scalp_combine.py). D'où un lot fixe de 0,01 quel que soit le niveau de risque, et
# l'arrêt du scalping pour la journée après SCALP_MAX_DAY trades ou une perte de SCALP_STOP_R.
SCALP_K, SCALP_SL, SCALP_TP, SCALP_HOLD = 2.5, 3.0, 2.0, 60
SCALP_LOT, SCALP_MAX_DAY, SCALP_STOP_R = 0.01, 20, -4.0  # SCALP_LOT par niveau de risque (v3.9), voir scalp_lot
# v3.3 (10/11, demande de l'utilisateur) : seulement dans le sens de la tendance du moment, prix en hausse sur 1 h ET sur
# 4 h pour acheter un repli (en baisse pour vendre une pointe). À contre-tendance, l'écart est une impulsion qu'on ne prend
# pas à rebours, si forte soit-elle. Backtest 2015-2021 / 2022-2026 (research/scalp_tendance.py) : −0,081 / −0,087 R par
# trade, 2 trades par jour au lieu de 13 ; sans ce filtre −0,132 / −0,113. Toujours perdant, mais deux fois moins.
SCALP_TREND = (60, 240)  # minutes
SCALP_RULE = ("Scalping (option) : retour vers la moyenne EMA20 (bougies d'une minute) après un écart de 2,5 ATR M1, "
              "seulement dans le sens de la tendance du moment (prix en hausse sur 1 h et sur 4 h pour un achat, en baisse pour une vente), "
              "stop à 3 ATR M1, objectif 2× le stop, point mort puis stop suiveur progressif comme les poches, sortie au plus tard 60 min. Entrées 07:00-20:00 UTC, spread ≤ 0,30 $, "
              "une position à la fois, 0,01 lot par niveau de risque. Arrêt pour la journée après 20 trades ou −4 R. Backtest 2015-2026 : "
              "perdant (−0,08 à −0,09 R par trade après coûts ; −0,11 à −0,13 sans le filtre de tendance).")
# Deux modes (choix de l'utilisateur du 31/10) : combiné avec les trois poches, ou pur (uniquement le scalping : plus
# d'entrée sur les poches, leurs positions ouvertes vont à leur terme).
PAUSE = "en pause (scalping seul)"
# Scalping agressif (demande de l'utilisateur du 20/12, troisième mode du bouton) : les tendances 1, 2, 3, 5, 10 et 15 min
# (signe du prix sur les n dernières minutes) s'accordent -> entrée dans ce sens dès que Billy est à plat, en continu
# (v3.7 : la v3.5 attendait un changement de tendance pour entrer) ; objectif posé côté
# serveur à +AGR_GAIN $/oz (« dès qu'on passe au positif »), AUCUN stop ; au changement de tendance inverse, Billy ferme
# et prend l'autre sens (choix de l'utilisateur). Backtest 2015-2026 (research/scalp_multi_tf.py) : PERDANT, −1 716 $/an
# à 0,01 lot pour +0,01 $, −1 724 $/an pour +0,10 $, en perte les 12 années ; ~45 trades par jour, durée max 5 h.
AGR_HOLD = 5  # exit_at des positions agressives ; v3.18 : plus de sortie à l'heure (demande de l'utilisateur du 21/12)
# v3.19 (21/12, demandes de l'utilisateur : « les analyses doivent se baser uniquement sur les bougies de 1 minute »,
# « Billy doit prendre plus d'une position chaque minute », « les unes à la suite des autres en fonction de la direction
# de la bougie », entrer même sans grande bougie) : contre-pied de la dernière bougie M1 terminée, quelle que soit sa
# taille ; une position de plus à chaque relevé tant qu'il y en a moins de AGR_MAX. Backtest (research/entree_m1.py,
# « couleur ») : PERDANT, −0,25 $/trade, des centaines de trades par jour. (v3.17-3.18 : grandes bougies seulement.)
AGR_MAX = 5  # positions agressives ouvertes au plus, achats et ventes confondus (une de plus par minute ; choix du 21/12)
# v3.18 (21/12, demande de l'utilisateur : « les sorties doivent être automatiques dès que le gain franchit 0,5 $ ») :
# Billy ferme au marché dès que le gain latent atteint AGR_USD_MIN ; TP chez le broker à AGR_USD_MAX si le prix saute.
# Montants par position, quel que soit le lot. (v3.15 : stop qui verrouillait 70 % du meilleur gain.)
# v3.21 (21/12, demande de l'utilisateur : « prendre le gain dès que la position devient positive peu importe le montant ») :
# encaissement dès 0,01 $ de gain latent.
# v3.23 (22/12, demande de l'utilisateur : « prendre le gain à partir de 0,3 $ »).
# (v3.27 : remplacé par AGR_GAIN_PIPS et AGR_TP_PIPS)

# Perte maximale par position agressive, stop chez le broker (0 = aucun stop). v3.26 (22/12, demande de l'utilisateur :
# « ajoute les stops ») : retour aux stops de la v3.22. v3.24 : aucun stop.
# v3.22 (21/12, demande de l'utilisateur :
# « ajoute le stop 2 $ sur l'or et 1 $ sur BTC »). v3.14 : 3 $ ; v3.18 : 1 $ ; v3.21 : aucun stop.
# (2 $ sur l'or, 1 $ sur le BTC jusqu'à la v3.26 ; v3.27 : stop en pips, voir AGR_STOP_PIPS)
# v3.27 (22/12, demandes de l'utilisateur : « encaisser le gain dès 5 pips », « ne tient pas compte du niveau de risque,
# le lot doit varier en fonction du capital » : 0,01 lot par 10 $, « stop en pips ») : distances de prix, quel que soit le
# lot ; la perte et le gain en $ grossissent avec le lot. Stop et TP : ceux de la v3.26 à 0,01 lot (2 $ / 3 $ sur l'or).
# shortcut: pip du BTC supposé à 1 $ de prix, à vérifier dans les spécifications du symbole chez le broker
PIP = {"XAUUSD": 0.10, "BTCUSD": 1.0}[SYMBOL]
AGR_GAIN_PIPS = 5
AGR_STOP_PIPS = {"XAUUSD": 20, "BTCUSD": 100}[SYMBOL]
AGR_TP_PIPS = {"XAUUSD": 30, "BTCUSD": 300}[SYMBOL]
AGR_LOT_PER_USD = 10.0  # 0,01 lot par tranche de 10 $ de solde, 0,01 au moins
AGR_LOT_MAX = 0.08  # v3.28 (22/12, demande de l'utilisateur : « le top lot doit être 0,08 »)


def agr_lot(balance: float) -> float:
    return min(AGR_LOT_MAX, max(0.01, math.floor(balance / AGR_LOT_PER_USD + 1e-9) / 100))


def is_agr(tr) -> bool:
    """Position de scalping agressif : marquée (v3.14), ou sans stop avec un objectif (v3.5 à v3.13)."""
    return bool(tr["agr"]) or (tr["sl"] is None and bool(tr["tp"]))


AGR_RULE = ("Scalping agressif : Billy prend le sens inverse de la bougie de 1 minute précédente, la dernière terminée "
            "(contre-pied : achat si elle est rouge, vente si elle est verte) et ouvre les positions les unes à la suite des autres, achats et ventes pouvant être ouverts en même temps, "
            f"{AGR_MAX} positions au plus. Dès que le gain atteint {AGR_GAIN_PIPS} pips, Billy ferme la position au marché ; TP chez le broker "
            f"à {AGR_TP_PIPS} pips (si le prix saute) ; pas de limite de durée ; stop chez le broker à {AGR_STOP_PIPS} pips. "
            f"1 pip = {f'{PIP:.2f}'.replace('.', ',')} $ de prix. Lot : 0,01 par tranche de 10 $ de capital, 0,08 au plus, quel "
            f"que soit le niveau de risque. Entrées 24 h/24, spread ≤ {f'{SCALP_SPREAD:.2f}'.replace('.', ',')} $. Backtest : perdant "
            "(or 2025-2026 : −0,25 $ par trade, plusieurs milliers de $ par mois à 0,01 lot).")
PAUSES = ("pure", "agressif")  # modes où les trois poches ne prennent plus de position
TF_CODES = {"M1": 1, "M5": 5, "M15": 15, "M30": 30, "H1": 16385, "H4": 16388, "D1": 16408}
DEAL_REASONS = {4: "SL", 5: "TP", 6: "STOP-OUT"}
TG_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
TG_CHAT = os.getenv("TELEGRAM_CHAT_ID", "").strip()


# ─── Calendrier ──────────────────────────────────────────────────────────────

_HOLIDAYS = USFederalHolidayCalendar().holidays("2015-01-01", "2035-12-31", return_name=True)
_EARLY = {d.date() for d, n in _HOLIDAYS.items() if n not in ("Columbus Day", "Veterans Day")}
_EARLY |= {d.date() + timedelta(days=1) for d, n in _HOLIDAYS.items() if n.startswith("Thanksgiving")}


def early_close(day: date) -> bool:
    """Journées où l'or ferme avant 16:30 NY (fériés US, lendemain de Thanksgiving, 24/12) :
    le backtest n'y a jamais tradé Londres ni New York."""
    return SYMBOL == "XAUUSD" and (day in _EARLY or (day.month, day.day) == (12, 24))  # BTC cote tous les jours


def ny_dt(day: date, hh: int, mm: int = 0) -> datetime:
    """Instant UTC de l'heure NY hh:mm de la journée de trading `day` (qui commence la veille à 17:00)."""
    d = day - timedelta(days=1) if hh >= 17 else day
    return datetime.combine(d, dtime(hh, mm), NY).astimezone(UTC)


def trading_day(t: datetime) -> date:
    return (t.astimezone(NY) + timedelta(hours=7)).date()


# ─── Décisions (mêmes règles que research/backtest.py, sans regarder au-delà de la minute i) ──

@dataclass
class Decision:
    sleeve: str
    side: int  # +1 achat, -1 vente
    sl_level: float | None  # stop absolu (cassures) ; None : stop à sl_dist du prix d'entrée
    sl_dist: float | None
    tp_dist: float  # 0 = pas d'objectif
    exit_hm: tuple[int, int]  # heure NY de sortie
    note: str
    hold: int = 0  # > 0 : sortie hold minutes après l'entrée, au lieu de exit_hm (scalping)
    gain_dist: float = 0.0  # > 0 : scalping agressif, encaissement à cette distance de prix (v3.27 : en pips)
    loss_dist: float = 0.0  # > 0 : stop à cette distance de prix (agressif)


def decide_asie(mk: bt.Market, k: int, i: int) -> Decision | None:
    if mk.wd[k] == 0 or not mk.atr[k] > 0 or i != mk.at(k, bt.NYD(19)):
        return None
    return Decision("Asie", 1, None, mk.atr[k], TARGET["Asie"] * mk.atr[k], (2, 0),
                    "dérive haussière de l'or la nuit (achat de 19:00 NY)")


def _first_cross(mk, k, i, rng_idx, win_idx, sleeve, label, tp_mult, allow):
    """Cassure du range rng_idx (nommé `label`) dans la fenêtre win_idx (bornée à i) : décision seulement
    si la minute i est le PREMIER franchissement autorisé de la journée."""
    atr = mk.atr[k]
    if len(rng_idx) == 0 or not atr > 0:
        return None
    hi, lo = mk.h[rng_idx].max(), mk.l[rng_idx].min()
    rng = hi - lo
    if rng <= 0 or rng > atr:
        return None
    up = win_idx[mk.h[win_idx] >= hi] if allow >= 0 else win_idx[:0]
    dn = win_idx[mk.l[win_idx] <= lo] if allow <= 0 else win_idx[:0]
    iu = up[0] if len(up) else None
    idn = dn[0] if len(dn) else None
    if iu == i and (idn is None or idn > i):
        side = 1
    elif idn == i and (iu is None or iu > i):
        side = -1
    else:
        return None
    trend = f", dans le sens de la tendance {'haussière' if allow > 0 else 'baissière'}" if allow else ""
    return Decision(sleeve, side, lo if side > 0 else hi, None, tp_mult * rng, (16, 30),
                    f"cassure par le {'haut' if side > 0 else 'bas'} du range {label} {fr(lo)} – {fr(hi)}{trend}")


def decide_londres(mk: bt.Market, k: int, i: int) -> Decision | None:
    if not (480 <= mk.lon[i] < 13 * 60) or mk.nyd[i] >= bt.CLOSE:
        return None
    a = mk.start[k]
    lon = mk.lon[a:i + 1]
    r = a + np.flatnonzero(lon < 480)
    if len(r) < 240:
        return None
    w = a + np.flatnonzero((lon >= 480) & (lon < 13 * 60))
    return _first_cross(mk, k, i, r, w, "Londres", "asiatique (00:00-08:00 Londres)", TARGET["Londres"], 0)


def decide_ny(mk: bt.Market, k: int, i: int) -> Decision | None:
    s0, u = bt.NYD(9, 30), bt.NYD(12)
    if not (s0 + 30 <= mk.nyd[i] < u):
        return None
    a = mk.start[k]
    nyd = mk.nyd[a:i + 1]
    i0, i1 = a + np.searchsorted(nyd, s0), a + np.searchsorted(nyd, s0 + 30)
    if i1 - i0 < 18:
        return None
    return _first_cross(mk, k, i, np.arange(i0, i1), np.arange(i1, i + 1), "New York",
                        "d'ouverture (09:30-10:00 NY)", TARGET["New York"], mk.trend[k])


def decide_scalp(mk: bt.Market, i: int) -> Decision | None:
    """Scalping sur la minute i, terminée : écart du prix à l'EMA20 des bougies d'une minute, en ATR M1 (14
    minutes), dans le sens de la tendance du moment (SCALP_TREND). Entrées de 07:00 à 20:00 UTC, sur un historique
    sans trou (pas juste après le week-end)."""
    n = 300  # assez pour que l'EMA20 ne dépende plus du point de départ
    if i < n or not (7 <= mk.t[i].hour < 20) or mk.sp[i] > SCALP_SPREAD or \
            mk.t[i] - mk.t[i - n] != pd.Timedelta(minutes=n):
        return None
    c, h, l = mk.c[i - n:i + 1], mk.h[i - n + 1:i + 1], mk.l[i - n + 1:i + 1]
    atr = float(np.maximum(h - l, np.abs(h - c[:-1]))[-14:].mean())
    ema = float(pd.Series(c).ewm(span=20).mean().iloc[-1])
    if not atr > 0:
        return None
    d = (c[-1] - ema) / atr
    if abs(d) <= SCALP_K:
        return None
    side = 1 if d < 0 else -1
    if any(side * (c[-1] - c[-1 - m]) <= 0 for m in SCALP_TREND):  # v3.3 : jamais contre la tendance du moment
        return None
    horizons = " et ".join(f"{m // 60} h" for m in SCALP_TREND)
    return Decision("Scalp", side, None, SCALP_SL * atr, SCALP_TP * SCALP_SL * atr, (0, 0),
                    f"retour vers la moyenne : prix {abs(d):.1f} ATR M1 {'sous' if d < 0 else 'au-dessus de'} l'EMA20 "
                    f"({fr(ema)}), tendance {'haussière' if side > 0 else 'baissière'} sur {horizons}", SCALP_HOLD)


def agr_signal(mk: bt.Market, j: int) -> int:
    """Contre-pied de la bougie M1 j (dans le moteur : la dernière minute terminée, v3.25) : achat après une bougie rouge, vente après une verte, 0 si plate."""
    return -int(np.sign(mk.c[j] - mk.o[j]))


def decide_agressif(mk: bt.Market, j: int) -> Decision | None:
    """Scalping agressif sur la minute terminée j : contre-pied de la bougie M1 (v3.19). agr_step ouvre une
    position de plus tant qu'il y en a moins de AGR_MAX."""
    m = 1
    # 24 h/24 (choix de l'utilisateur du 20/12) : seuls le spread et un historique sans trou (pas juste après la
    # réouverture du marché) bornent les entrées
    if j < m or mk.sp[j] > SCALP_SPREAD or \
            mk.t[j] - mk.t[j - m] != pd.Timedelta(minutes=m) or not (d := agr_signal(mk, j)):
        return None
    return Decision("Scalp", d, None, None, 0.0, (0, 0),
                    f"agressif : bougie 1 min {'baissière' if d > 0 else 'haussière'}, contre-pied à "
                    f"{'l’achat' if d > 0 else 'la vente'}, encaissement dès {AGR_GAIN_PIPS} pips, stop à {AGR_STOP_PIPS} pips",
                    AGR_HOLD, AGR_GAIN_PIPS * PIP, AGR_STOP_PIPS * PIP)


DECIDERS = {"Asie": decide_asie, "Londres": decide_londres, "New York": decide_ny}


def decisions_at(mk: bt.Market, k: int, i: int) -> list[Decision]:
    day = pd.Timestamp(mk.days[k]).date()
    return [d for name, fn in DECIDERS.items()
            if (name == "Asie" or not early_close(day)) and (d := fn(mk, k, i))]



# ─── Moteur ──────────────────────────────────────────────────────────────────

SCHEMA = """
CREATE TABLE IF NOT EXISTS decisions(sleeve TEXT, day TEXT, t TEXT, outcome TEXT, PRIMARY KEY(sleeve, day));
CREATE TABLE IF NOT EXISTS trades(
  id INTEGER PRIMARY KEY, sleeve TEXT, day TEXT, side INTEGER, lots REAL, t_in TEXT, px_in REAL,
  sl REAL, tp REAL, exit_at TEXT, spread_in REAL, risk_usd REAL,
  t_out TEXT, px_out REAL, reason TEXT, pnl REAL, r REAL,
  paper INTEGER NOT NULL DEFAULT 1, ticket INTEGER, px_req REAL);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, t TEXT, msg TEXT);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS accounts(
  login INTEGER PRIMARY KEY, server TEXT NOT NULL, label TEXT NOT NULL DEFAULT '', added TEXT,
  trade_mode INTEGER, currency TEXT, balance REAL, seen TEXT);
"""

RULES = {
    "Asie": f"Achat à 19:00 NY. Objectif +0,25 ATR, stop à 1 ATR. {TRAIL_RULE} Sinon sortie à 02:00 NY. Pas d'entrée le dimanche soir.",
    "Londres": f"Cassure du range 00:00-08:00 Londres, entre 08:00 et 13:00 Londres. Objectif 1,5× le range, stop de l'autre côté. {TRAIL_RULE} Sinon sortie 16:30 NY.",
    "New York": f"Cassure du range 09:30-10:00 NY, entre 10:00 et 12:00 NY, dans le sens de la tendance. Objectif 1× le range, stop de l'autre côté. {TRAIL_RULE} Sinon sortie 16:30 NY.",
}
WINDOWS = {  # prochaine ouverture de fenêtre : (fuseau, heure, minute, jours de semaine autorisés)
    "Asie": (NY, 19, 0, lambda d: d.weekday() <= 3),
    "Londres": (LONDON, 8, 0, lambda d: d.weekday() < 5 and not early_close(d)),
    "New York": (NY, 10, 0, lambda d: d.weekday() < 5 and not early_close(d)),
}


def next_window(now: datetime, sleeve: str) -> str | None:
    tz, hh, mm, ok = WINDOWS[sleeve]
    for days in range(8):
        d = now.astimezone(tz).date() + timedelta(days=days)
        t = datetime.combine(d, dtime(hh, mm), tz)
        if t > now and ok(d):
            return t.astimezone(UTC).isoformat()
    return None


LABELS = {"Londres": "range asiatique", "New York": "range d'ouverture"}


def ranges(mk: bt.Market, k: int, i: int) -> dict[str, tuple[float, float]]:
    """Ranges de cassure complets à la minute i : asiatique (Londres) dès 08:00 Londres, d'ouverture
    (New York) dès 10:00 NY."""
    a, out = mk.start[k], {}
    r = a + np.flatnonzero(mk.lon[a:i + 1] < 480)
    if mk.lon[i] >= 480 and len(r) >= 240:
        out["Londres"] = (float(mk.l[r].min()), float(mk.h[r].max()))
    nyd = mk.nyd[a:i + 1]
    i0, i1 = a + np.searchsorted(nyd, bt.NYD(9, 30)), a + np.searchsorted(nyd, bt.NYD(10))
    if mk.nyd[i] >= bt.NYD(10) and i1 > i0:
        out["New York"] = (float(mk.l[i0:i1].min()), float(mk.h[i0:i1].max()))
    return out


def thresholds(mk: bt.Market, k: int, rg: dict[str, tuple[float, float]]) -> dict[str, list[tuple[int, float]]]:
    """Seuils de cassure de chaque range, [(sens, prix)] : achat au-dessus du haut, vente sous le bas, comme
    _first_cross. Aucun si le range dépasse l'ATR ; New York seulement dans le sens de la tendance."""
    out = {}
    for n, (lo, hi) in rg.items():
        allow = int(mk.trend[k]) if n == "New York" else 0
        out[n] = [(d, p) for d, p in ((1, hi), (-1, lo)) if d * allow >= 0] if 0 < hi - lo <= mk.atr[k] else []
    return out


def window_over(mk: bt.Market, i: int) -> dict[str, bool]:
    """Fenêtre d'entrée du jour passée, pour les poches à cassure."""
    return {"Londres": mk.lon[i] >= 13 * 60, "New York": mk.nyd[i] >= bt.NYD(12)}


def _local(res):
    """Déballe les namedtuple sérialisés par le pont RPyC ({'__type__': 'namedtuple', 'data': {...}})."""
    if isinstance(res, dict) and res.get("__type__") == "namedtuple":
        return res["data"]
    if isinstance(res, (list, tuple)):
        return [_local(x) for x in res]
    return res


def fr(x: float, d: int = 2) -> str:
    """Nombre à la française : 4 132,50."""
    return f"{x:,.{d}f}".replace(",", "\u202f").replace(".", ",")


class Telegram:
    """Notifications Telegram, en envoi seul (sendMessage) : Billy ne lit jamais les messages
    du bot (pas de getUpdates). File d'attente et thread dédié : un Telegram lent ou
    injoignable ne bloque jamais le moteur."""

    def __init__(self):
        self.q: queue.Queue[str] = queue.Queue(maxsize=200)
        self.enabled = bool(TG_TOKEN and TG_CHAT)
        if self.enabled:
            threading.Thread(target=self._run, name="telegram", daemon=True).start()

    def send(self, text: str):
        if SYMBOL != "XAUUSD":  # bot partagé : chaque message dit de quel Billy il vient
            text = text.replace("Billy", f"Billy {SYMBOL}", 1)
        if self.enabled:
            try:
                self.q.put_nowait(text)
            except queue.Full:
                log.warning("file Telegram pleine : message abandonné")

    def _run(self):
        while True:
            body = json.dumps({"chat_id": TG_CHAT, "text": self.q.get(), "disable_web_page_preview": True}).encode()
            for attempt in range(1, 4):
                try:
                    req = urllib.request.Request(f"https://api.telegram.org/bot{TG_TOKEN}/sendMessage", data=body,
                                                 headers={"Content-Type": "application/json"})
                    urllib.request.urlopen(req, timeout=15).read()
                    break
                except Exception as e:  # jamais l'URL dans le journal : elle contient le jeton
                    log.warning("Telegram : envoi échoué (%s %s), essai %d/3", type(e).__name__,
                                getattr(e, "code", ""), attempt)
                    time.sleep(5 * attempt)


class Engine:
    def __init__(self, db_path: str = DB_PATH):
        if "://" not in db_path:
            os.makedirs(os.path.dirname(db_path) or ".", exist_ok=True)
        self.db = db.connect(db_path)
        self.db.executescript(SCHEMA)
        # bases de la v1 papier ; account : compte MT5 d'un trade réel (un registre par compte)
        # agr (v3.14) : position de scalping agressif (avant la v3.14, elles se reconnaissaient à leur stop absent)
        for col in ("paper INTEGER NOT NULL DEFAULT 1", "ticket INTEGER", "px_req REAL", "account INTEGER",
                    "agr INTEGER NOT NULL DEFAULT 0"):
            try:
                self.db.execute(f"ALTER TABLE trades ADD COLUMN {col}")
            except sqlite3.OperationalError:
                pass
        try:  # v2.6 : mot de passe chiffré du compte MT5
            self.db.execute("ALTER TABLE accounts ADD COLUMN secret TEXT")
        except sqlite3.OperationalError:
            pass
        self.lock = threading.Lock()
        self.conn = None
        self.point, self.digits, self.filling = 0.001, 3, 0
        self.bars: pd.DataFrame | None = None
        self.mk: bt.Market | None = None
        self.account: dict | None = None
        self.positions: dict[int, dict] = {}  # positions MT5 de Billy, par ticket
        self.steps = 0
        self.mt5_state = "démarrage"
        self.algo: bool | None = None  # bouton « Algo Trading » du terminal (None : pas encore lu)
        rows = self.db.execute("SELECT t, msg FROM events ORDER BY id DESC LIMIT 300").fetchall()
        self.logs = deque((self._line(r["t"], r["msg"]) for r in reversed(rows)), maxlen=300)
        self.active = self.setting("active") == "1"
        self.login = int(self.setting("account") or 0) or None  # compte actif, choisi dans la page Comptes
        self.risk_level = float(self.setting("risk_level") or 1.0)
        self.scalp_mode = {"1": "combine", "pure": "pure", "agressif": "agressif"}.get(self.setting("scalp"), "off")  # éteint par défaut
        self.status: dict = {}
        self.tg = Telegram()
        self.last_block: dict[bool, str | None] = {True: None, False: None}
        self.trail_tried: dict[int, tuple] = {}  # stop suiveur : (niveau, minute) déjà tenté, par ticket
        self.last_recover = -1e9  # dernier retour du terminal sur le compte actif (time.monotonic)

    # --- journal et réglages ---
    @staticmethod
    def _line(t: str, msg: str) -> str:
        return f"{t[11:19]} · {msg}"

    def setting(self, key: str, value: str | None = None):
        if value is None:
            row = self.db.execute("SELECT value FROM settings WHERE key=?", (key,)).fetchone()
            return row["value"] if row else None
        self.db.execute("INSERT INTO settings(key, value) VALUES (?, ?) "
                        "ON CONFLICT(key) DO UPDATE SET value=excluded.value", (key, value))

    def event(self, msg: str):
        t = datetime.now(UTC).isoformat()
        log.info(msg)
        self.db.execute("INSERT INTO events(t, msg) VALUES (?, ?)", (t, msg))
        self.logs.append(self._line(t, msg))

    # --- terminal MT5 (conteneur wine, pont RPyC) ---
    def mt5(self, name, *args, **kwargs):
        if self.conn is None or self.conn.closed:
            self.conn = rpyc.connect(MT5_HOST, MT5_PORT, config={
                "sync_request_timeout": 60, "allow_pickle": True, "allow_public_attrs": True})
        res = obtain(self.conn.root.call(name, *args, **kwargs))
        if isinstance(res, dict) and "error" in res:
            raise RuntimeError(f"MT5 {name} : {res['error']}")
        return _local(res)

    def order(self, request: dict, check: bool = False) -> dict:
        """order_send, ou order_check qui valide sans rien passer. Les champs partent en arguments
        nommés : le module MetaTrader5 du terminal wine refuse un dict positionnel (« Unnamed
        arguments not allowed ») et lit request=... comme un champ inconnu (« Invalid request »).
        Les méthodes *_json du pont ne sont pas dans l'image déployée. Les scalaires numpy (stop et
        objectif viennent des tableaux de Market) passent le pont en netref : MT5 répond alors
        « Invalid "sl" argument ». On les convertit en types Python."""
        request = {k: v.item() if isinstance(v, np.generic) else v for k, v in request.items()}
        try:
            return self.mt5("order_check" if check else "order_send", **request) or {}
        except RuntimeError as e:  # MT5 a renvoyé None : requête refusée avant le serveur
            return {"retcode": None, "comment": str(e)}

    def tick(self):
        t = self.mt5("symbol_info_tick", SYMBOL)
        return t["bid"], t["ask"]

    def fetch(self, n: int, tf: int = 1) -> pd.DataFrame:
        res = self.mt5("copy_rates_from_pos", SYMBOL, tf, 0, n)
        df = pd.DataFrame(res["data"], columns=[d[0] for d in res["dtype"]])
        sp = df["spread"].to_numpy(float) * self.point
        out = pd.DataFrame({k: df[c].to_numpy(float) for k, c in
                            (("o", "open"), ("h", "high"), ("l", "low"), ("c", "close"))},
                           index=pd.to_datetime(df["time"], unit="s", utc=True))
        for k in ("o", "h", "l", "c"):
            out["a" + k] = out[k] + sp
        out["sp"] = sp
        return out

    def chart(self, tf: str, n: int = 500) -> list[dict]:
        with self.lock:
            df = self.fetch(n, TF_CODES[tf])
        return [{"time": int(t.timestamp()), "open": r.o, "high": r.h, "low": r.l, "close": r.c}
                for t, r in zip(df.index, df.itertuples())]

    def refresh(self):
        """Ajoute les dernières minutes ; reconstruit Market à chaque nouvelle minute, sinon met
        à jour la minute en cours (son plus haut / plus bas bougent à chaque tick)."""
        if self.bars is None:
            si = self.mt5("symbol_info", SYMBOL)
            self.point, self.digits = si["point"], si["digits"]
            self.filling = 0 if si["filling_mode"] & 1 else 1 if si["filling_mode"] & 2 else 2  # FOK, IOC, RETURN
            self.bars = self.fetch(WINDOW)
            self.mk = bt.Market(self.bars)
            return
        new = self.fetch(3)
        if new.index[-1] == self.bars.index[-1]:
            self.bars.iloc[-1] = new.iloc[-1]
            for col in ("o", "h", "l", "c", "ao", "ah", "al", "ac", "sp"):
                arr = getattr(self.mk, col)
                if not arr.flags.writeable:  # pandas 3 (copy-on-write) rend des vues en lecture seule
                    arr = arr.copy()
                    setattr(self.mk, col, arr)
                arr[-1] = new[col].iloc[-1]
            return
        self.bars = pd.concat([self.bars[self.bars.index < new.index[0]], new]).iloc[-WINDOW:]
        self.mk = bt.Market(self.bars)

    def refresh_account(self):
        a = self.mt5("account_info")
        self.algo = bool(self.mt5("terminal_info").get("trade_allowed"))
        if self.login is None and a.get("login"):  # première version à comptes : celui du terminal devient l'actif
            self.save_account(a["login"], a["server"], "")
            self.db.execute("UPDATE trades SET account=? WHERE paper=0 AND account IS NULL", (a["login"],))
            self.login = a["login"]
            self.setting("account", str(self.login))
            self.event(f"Compte actif : {self.login} ({a['server']}), le compte du terminal MT5.")
        if FOLLOW and a.get("login") and a.get("login") != self.login:
            if not self.db.execute("SELECT 1 FROM accounts WHERE login=?", (a["login"],)).fetchone():
                self.save_account(a["login"], a["server"], "")
            was_active, self.active = self.active, False
            self.setting("active", "0")
            self.login = a["login"]
            self.setting("account", str(self.login))
            self.positions, self.trail_tried = {}, {}
            kind = "démo" if a.get("trade_mode") == 0 else "RÉEL"
            self.event(f"Compte actif : {self.login} ({a['server']}, {kind}), celui du terminal MT5 partagé, choisi depuis "
                       f"l'instance de l'or. Billy est en observation{' (il était armé)' if was_active else ''} : "
                       "réarme-le pour trader sur ce compte.")
            if was_active:
                self.tg.send(f"🔁 Billy · le terminal MT5 est passé sur le compte {self.login} ({kind}) · en observation, "
                             "à réarmer depuis la console")
        if self.active and a.get("login") != self.login:
            # Armé, et le terminal a quitté le compte actif (conteneur wine redémarré sur le compte de son
            # .env, connexion par VNC) : Billy l'y ramène, ou se désarme s'il n'y arrive pas.
            row = self.db.execute("SELECT server FROM accounts WHERE login=?", (self.login,)).fetchone()
            error = self.connect_account(self.login, row["server"]) if row else "compte absent de la liste"
            if error:
                self.active = False
                self.setting("active", "0")
                self.event(f"Le terminal MT5 est sur le compte {a.get('login')} au lieu du compte actif {self.login}, "
                           f"et Billy n'a pas pu l'y ramener : {error}. Billy désarmé.")
                self.tg.send(f"⛔ Billy désarmé : le terminal MT5 est sur le compte {a.get('login')} au lieu du "
                             f"compte actif {self.login} ({error})")
            else:
                self.event(f"Le terminal MT5 était passé sur le compte {a.get('login')} : Billy l'a ramené "
                           f"sur le compte actif {self.login}.")
                a = self.mt5("account_info")
        self.account = {k: a.get(k) for k in ("login", "server", "trade_mode", "currency", "balance", "equity",
                                              "leverage", "trade_allowed", "trade_expert")}
        self.db.execute("UPDATE accounts SET trade_mode=?, currency=?, balance=?, seen=? WHERE login=?",
                        (a.get("trade_mode"), a.get("currency"), a.get("balance"), datetime.now(UTC).isoformat(),
                         a.get("login")))
        if self.active and a.get("trade_mode") != 0 and not ALLOW_REAL:  # le terminal a changé de compte, armé
            self.active = False
            self.setting("active", "0")
            self.event(f"Compte réel {a.get('login')} détecté sans BILLY_ALLOW_REAL=1 : Billy désarmé, aucun ordre envoyé.")
            self.tg.send(f"⛔ Billy désarmé : le terminal MT5 est sur le compte réel {a.get('login')} "
                         f"({a.get('server')}), non autorisé (BILLY_ALLOW_REAL)")
        self.positions = {p["ticket"]: p for p in self.mt5("positions_get", symbol=SYMBOL) or []
                          if p.get("magic") in MAGIC.values()}

    # --- capital et coupe-circuits (un registre papier, un registre compte MT5) ---
    def open_trades(self, paper: bool | None = None):
        if paper is None:
            return self.db.execute("SELECT * FROM trades WHERE t_out IS NULL ORDER BY t_in").fetchall()
        return self.db.execute("SELECT * FROM trades WHERE t_out IS NULL AND paper=? ORDER BY t_in",
                               (int(paper),)).fetchall()

    def min_lot(self) -> bool:
        """Mode petit compte effectif : plafond défini, sur un compte démo, ou réel si BILLY_ALLOW_REAL=1
        (choix de l'utilisateur du 14/10 : compte Pro réel de 100 $, 0,01 lot à chaque signal)."""
        return MAX_RISK > 0 and ((self.account or {}).get("trade_mode") == 0 or ALLOW_REAL)

    def lot_floor(self) -> float | None:
        """Petit compte : lot minimal par signal, 0,01 lot par niveau de risque (¼ et ½ : 0,01) quel que soit
        le solde (choix de l'utilisateur du 16/10) ; le plan reprend la main s'il donne plus."""
        return max(1, round(self.risk_level)) / 100 if self.min_lot() else None

    def scalp_lot(self) -> float:
        """Scalping et scalping agressif : 0,01 lot par niveau de risque, ¼ et ½ compris à 0,01 (même règle que
        lot_floor ; demande de l'utilisateur du 21/12 : « le scalping doit suivre le niveau de risque »)."""
        return SCALP_LOT * max(1, round(self.risk_level))

    def profit(self, tr, bid: float, spread: float) -> float:
        if not tr["paper"] and tr["ticket"] in self.positions:
            return self.positions[tr["ticket"]]["profit"]
        mark = bid if tr["side"] > 0 else bid + spread
        return tr["side"] * (mark - tr["px_in"]) * tr["lots"] * CONTRACT

    def ledger(self, paper: bool, bid: float, spread: float) -> dict:
        closed = self.db.execute("SELECT day, pnl FROM trades WHERE t_out IS NOT NULL AND paper=? "
                                 "AND (paper=1 OR account IS NOT DISTINCT FROM ?) ORDER BY t_out", (int(paper), self.login)).fetchall()
        pnls = np.array([r["pnl"] for r in closed], float)
        base = CAPITAL if paper else (self.account or {}).get("balance", 0.0) - pnls.sum()
        path = base + np.concatenate([[0.0], np.cumsum(pnls)])
        balance, peak = path[-1], path.max()
        today = trading_day(datetime.now(UTC)).isoformat()
        day_closed = sum(r["pnl"] for r in closed if r["day"] == today)
        latent = sum(self.profit(tr, bid, spread) for tr in self.open_trades(paper))
        start = balance - day_closed
        dd = balance / peak - 1 if peak > 0 else 0.0
        day_pnl = day_closed + latent
        block = None
        if start > 0 and day_pnl <= DAILY_STOP * start:
            block = f"perte du jour ≥ {-100 * DAILY_STOP:g} % : plus de trade aujourd'hui"
        elif dd <= DD_STOP:
            block = f"drawdown ≥ {-100 * DD_STOP:g} % : arrêt complet, revue nécessaire"
        if not paper and self.min_lot():
            block, dd_mult = None, 1.0  # coupe-circuits en % désactivés : le moindre trade à 0,01 lot les dépasse
        else:
            dd_mult = 0.5 if dd <= DD_HALF else 1.0
        return {"solde": balance, "latent": latent, "equity": balance + latent, "pic": peak, "dd": dd,
                "jour": day_pnl, "jour_pct": day_pnl / start if start > 0 else None,
                "multiplicateur": dd_mult, "blocage": block}

    # --- entrées ---
    def on_decision(self, dec: Decision, day: date, key: str | None = None):
        """key : clé de la décision (la journée ; la minute du signal pour le scalping, plusieurs par jour)."""
        key = key or day.isoformat()
        if self.db.execute("SELECT 1 FROM decisions WHERE sleeve=? AND day=?", (dec.sleeve, key)).fetchone():
            return  # déjà traitée (y compris avant un redémarrage)
        bid, ask = self.tick()  # avant l'enregistrement : une erreur réseau ne doit pas consommer la journée
        self.db.execute("INSERT INTO decisions(sleeve, day, t, outcome) VALUES (?,?,?,?)",
                        (dec.sleeve, key, datetime.now(UTC).isoformat(), "…"))
        paper = not self.active
        spread = ask - bid
        req = ask if dec.side > 0 else bid
        entry = req + dec.side * SLIP if paper else req  # papier : slippage supposé par le backtest
        agr = dec.gain_dist > 0  # scalping agressif : stop plus bas, selon loss_dist
        sl = None if agr else entry - dec.side * dec.sl_dist if dec.sl_level is None else \
            dec.sl_level + (spread if dec.side < 0 else 0.0)
        dist = math.inf if agr else dec.side * (entry - sl)
        acct = self.ledger(paper, bid, spread)
        gain = GAIN * self.risk_level * acct["multiplicateur"]  # part du solde visée à l'objectif
        lots, outcome = 0.0, ""
        if dist <= 0:
            outcome = "écartée : le prix a déjà dépassé le stop"
        elif (cost := (spread + 2 * SLIP) / dist) > CMAX.get(dec.sleeve, math.inf):
            outcome = f"écartée par le garde-fou : coût {cost:.4f} R > {CMAX[dec.sleeve]:.4f} R"
        elif acct["blocage"]:
            outcome = f"écartée : {acct['blocage']}"
        elif dec.sleeve == "Scalp":
            lots = agr_lot(acct["solde"]) if agr else self.scalp_lot()  # v3.27 : agressif selon le capital
            if agr and dec.loss_dist:
                dist = dec.loss_dist
                sl = entry - dec.side * dist
            # v3.4 : le plafond de perte par trade vaut aussi pour le scalping (un stop à 3 ATR M1 pèse 5 à 10 $ à
            # 0,01 lot, soit le solde entier d'un compte de 10 $ : cause des stop-out de novembre 2026)
            if not paper and 0 < MAX_RISK < 1 and (risk := dist * lots * CONTRACT) > MAX_RISK * acct["solde"]:
                outcome = (f"écartée : {fr(lots)} lot risquerait {fr(risk)} $, plus que "
                           f"{MAX_RISK:.0%} du solde ({fr(MAX_RISK * acct['solde'])} $)")
        else:
            raw = acct["solde"] * gain / (dec.tp_dist * CONTRACT)
            lots = math.floor(raw / 0.01 + 1e-9) * 0.01
            if not paper and (least := self.lot_floor()):
                if MAX_RISK < 1:  # ramené sous le plafond choisi (≥ 1 : pas de plafond)
                    least = min(least, math.floor(MAX_RISK * acct["solde"] / (dist * CONTRACT) * 100 + 1e-9) / 100)
                lots = max(lots, least)  # petit compte : risque au-delà du plan
                if lots < 0.01:
                    outcome = (f"écartée : 0,01 lot risquerait {fr(dist * 0.01 * CONTRACT)} $, plus que "
                               f"{MAX_RISK:.0%} du solde ({fr(MAX_RISK * acct['solde'])} $)")
            elif lots < 0.01:
                outcome = f"écartée : taille {raw:.4f} lot < 0,01 (capital {acct['solde']:,.0f} $)"
        # agressif : TP du broker à AGR_TP_PIPS ; l'encaissement dès gain_dist passe par Billy (agr_trail_mt5)
        tp_dist = AGR_TP_PIPS * PIP if agr else dec.tp_dist
        tp = entry + dec.side * tp_dist if tp_dist > 0 else None
        ticket = None
        if not outcome and not paper:
            res = self.order({"action": 1, "symbol": SYMBOL, "volume": round(lots, 2),
                              "type": 0 if dec.side > 0 else 1, "price": req,
                              "sl": round(sl, self.digits) if sl is not None else 0.0, "tp": round(tp, self.digits) if tp else 0.0,
                              "deviation": 30, "magic": MAGIC[dec.sleeve], "comment": f"billy {dec.sleeve}",
                              "type_time": 0, "type_filling": self.filling})
            if res.get("retcode") == 10009:
                ticket, entry = res.get("order"), res.get("price") or req
            else:
                outcome = f"Échec de l'ordre : code {res.get('retcode')} {res.get('comment', '')}".strip()
        if outcome:
            self.db.execute("UPDATE decisions SET outcome=? WHERE sleeve=? AND day=?", (outcome, dec.sleeve, key))
            self.event(outcome if outcome.startswith("Échec") else f"[Risque] {dec.sleeve} : {outcome} ({dec.note})")
            icon = "❌" if outcome.startswith("Échec") else "⚪"
            if dec.sleeve != "Scalp" or icon == "❌":  # scalping : pas de message par signal écarté
                self.tg.send(f"{icon} Billy · {dec.sleeve} — pas de position\n{outcome[0].upper() + outcome[1:]}\nSignal : {dec.note}")
            return
        # sortie à la minute exacte (les barres sont en secondes)
        exit_at = (datetime.now(UTC).replace(second=0, microsecond=0) + timedelta(minutes=dec.hold)
                   if dec.hold else ny_dt(day, *dec.exit_hm))
        cur = self.db.execute(
            "INSERT INTO trades(sleeve, day, side, lots, t_in, px_in, sl, tp, exit_at, spread_in, risk_usd, paper,"
            " ticket, px_req, account, agr) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (dec.sleeve, day.isoformat(), dec.side, lots, datetime.now(UTC).isoformat(), entry, sl, tp,
             exit_at.isoformat(), spread, None if sl is None else dec.side * (entry - sl) * lots * CONTRACT, int(paper), ticket, req,
             None if paper else self.login, int(agr)))
        self.db.execute("UPDATE decisions SET outcome=? WHERE sleeve=? AND day=?",
                        (f"trade #{cur.lastrowid}" + (" (papier)" if paper else f" — ticket MT5 {ticket}"),
                         dec.sleeve, key))
        self.event(f"Ordre exécuté{' (papier)' if paper else ''} : {dec.sleeve} {'ACHAT' if dec.side > 0 else 'VENTE'} "
                   f"{lots:.2f} lot à {entry:.3f}, " + ("sans stop" if sl is None else f"stop {sl:.3f}")
                   + (f", objectif {tp:.3f}" if tp else "")
                   + ("" if agr else f", sortie {exit_at.astimezone(NY):%H:%M} NY") + f" ({dec.note})")
        if dec.sleeve == "Scalp":
            return  # scalping : jusqu'à 20 trades par jour, résumés dans le bilan et le point de marché
        t = TRAIL.get(dec.sleeve)
        trail = f" (point mort dès {t[1]:g} $ ou {t[0]:.0%} de l'objectif, suiveur dès {t[2]:.0%})" if t and len(t) == 5 else ""
        self.tg.send(f"{'🟢' if dec.side > 0 else '🔴'} Billy · {dec.sleeve} — {'ACHAT' if dec.side > 0 else 'VENTE'} "
                     f"{fr(lots)} lot à {fr(entry, 3)}{' (papier)' if paper else f' · ticket {ticket}'}\n"
                     f"Raison : {dec.note}\n"
                     f"Stop {fr(sl, 3)}{trail}{f' · objectif {fr(tp, 3)}' if tp else ''} · sortie {exit_at:%H:%M} UTC\n"
                     f"Risque {fr(dec.side * (entry - sl) * lots * CONTRACT)} $ · gain visé {fr(dec.tp_dist * lots * CONTRACT)} $")

    # --- sorties ---
    def close_trade(self, tr, t_out: datetime, px: float, why: str, pnl: float):
        r = pnl / tr["risk_usd"] if tr["risk_usd"] else 0.0
        self.db.execute("UPDATE trades SET t_out=?, px_out=?, reason=?, pnl=?, r=? WHERE id=?",
                        (t_out.isoformat(), px, why, pnl, r, tr["id"]))
        verdict = "clôturé en gain" if pnl > 0 else "clôturé en perte" if pnl < 0 else "clôturé à l'équilibre"
        self.event(f"{tr['sleeve']} : trade {verdict}{' (papier)' if tr['paper'] else ''} — sortie {why} "
                   f"à {px:.3f}, {pnl:+.2f} $ ({r:+.2f} R)")
        if tr["sleeve"] == "Scalp":
            return
        self.tg.send(f"{'✅' if pnl > 0 else '🔻' if pnl < 0 else '➖'} Billy · {tr['sleeve']} — {verdict} : "
                     f"{'+' if pnl >= 0 else '−'}{fr(abs(pnl))} $ ({'+' if r >= 0 else '−'}{fr(abs(r))} R)\n"
                     f"Sortie {why} à {fr(px, 3)}{' · papier' if tr['paper'] else ''}")

    def manage(self, tr, now: datetime, force: str | None = None):
        (self._manage_paper if tr["paper"] else self._manage_mt5)(tr, now, force)

    def _manage_mt5(self, tr, now: datetime, force: str | None):
        """Position réelle : stop et objectif sont gérés par le serveur ; Billy constate la clôture,
        remonte le stop suiveur, ou ferme lui-même à l'heure de sortie (ou sur coupe-circuit / demande,
        ou quand le prix a déjà franchi le stop suiveur)."""
        ticket = tr["ticket"]
        if ticket not in self.positions:  # fermée côté serveur (stop, objectif, stop-out) ou à la main
            out = [d for d in self.mt5("history_deals_get", position=ticket) or [] if d.get("entry") == 1]
            if out:
                pnl = sum(d.get("profit", 0) + d.get("swap", 0) + d.get("commission", 0) for d in out)
                why = DEAL_REASONS.get(out[-1].get("reason"), "MT5")
                if why == "SL" and tr["sleeve"] in TRAIL and (tr["sl"] is None or  # agressif : seul stop = celui qui court
                                                              tr["side"] * (out[-1]["price"] - tr["sl"]) > 0.1 * abs(tr["px_in"] - tr["sl"])):
                    why = "SUIVEUR"  # sortie nettement au-delà du stop initial : c'était le stop suiveur
                self.close_trade(tr, datetime.fromtimestamp(out[-1]["time"], UTC), out[-1]["price"], why, pnl)
            return
        why = force or self.trail_mt5(tr)
        cur_sl = self.positions.get(ticket, {}).get("sl") or 0.0
        # agressif qui court : le stop du broker a dépassé le stop de perte initial (ou en a un alors qu'il n'en avait pas)
        running = is_agr(tr) and cur_sl > 0 and (tr["sl"] is None or tr["side"] * (cur_sl - tr["sl"]) > self.point)
        why = why or ("HEURE" if now >= pd.Timestamp(tr["exit_at"]) and not running and not is_agr(tr) else None)
        if not why:
            return
        pos = self.positions[ticket]
        bid, ask = self.tick()
        res = self.order({"action": 1, "symbol": SYMBOL, "volume": pos["volume"], "position": ticket,
                          "type": 1 if tr["side"] > 0 else 0, "price": bid if tr["side"] > 0 else ask,
                          "deviation": 30, "magic": MAGIC[tr["sleeve"]], "comment": f"billy {why}",
                          "type_time": 0, "type_filling": self.filling})
        if res.get("retcode") != 10009:
            self.event(f"Échec de l'ordre de clôture du ticket {ticket} : code {res.get('retcode')} "
                       f"{res.get('comment', '')} — nouvel essai au prochain relevé")
            return
        px = res.get("price") or (bid if tr["side"] > 0 else ask)
        self.positions.pop(ticket, None)
        self.close_trade(tr, now, px, why, tr["side"] * (px - tr["px_in"]) * tr["lots"] * CONTRACT)

    def trail_mt5(self, tr) -> str | None:
        """Stop suiveur d'une position réelle (TRAIL) : niveau calculé sur les minutes terminées, comme
        research/backtest.py, puis remonté côté serveur s'il améliore le stop (il ne recule jamais).
        Renvoie « SUIVEUR » si le prix a déjà franchi ce niveau : le serveur refuserait ce stop, Billy
        ferme alors au marché."""
        trail = TRAIL.get(tr["sleeve"])
        if is_agr(tr):  # agressif : le stop qui court n'apparaît qu'une fois l'objectif atteint
            return self.agr_trail_mt5(tr)
        if not trail:
            return None
        mk, d, ticket = self.mk, tr["side"], tr["ticket"]
        pos = self.positions[ticket]
        j0 = int(mk.t.searchsorted(pd.Timestamp(tr["t_in"]).floor("min"), side="right"))
        i = len(mk.t) - 1  # minute en cours, pas encore terminée
        if j0 > i:
            return None
        tgt = abs(tr["tp"] - tr["px_in"]) if tr["tp"] else 0.0  # le verrou progressif se mesure sur l'objectif
        level = round(float(bt.stop_path(mk, d, tr["px_in"], tr["sl"], j0, i + 1, trail, tgt)[-1]), self.digits)
        cur = pos.get("sl") or tr["sl"]
        if d * (level - cur) < self.point or self.trail_tried.get(ticket) == (level, i):
            return None
        bid, ask = self.tick()
        if d * ((bid if d > 0 else ask) - level) <= 0:
            return "SUIVEUR"
        self.trail_tried[ticket] = (level, i)  # un essai par niveau et par minute
        res = self.order({"action": 6, "symbol": SYMBOL, "position": ticket, "sl": level, "tp": pos.get("tp") or 0.0})
        if res.get("retcode") != 10009:
            self.event(f"Échec du stop suiveur du ticket {ticket} à {level:.3f} : code {res.get('retcode')} "
                       f"{res.get('comment', '')} — nouvel essai à la minute suivante")
            return None
        pos["sl"] = level
        if tr["sleeve"] == "Scalp":
            return None  # scalping : pas de ligne de journal ni de message à chaque déplacement (20 trades par jour)
        locked = d * (level - tr["px_in"]) * tr["lots"] * CONTRACT
        if abs(level - tr["px_in"]) < self.point:  # point mort : le stop passe une seule fois au prix d'entrée
            self.event(f"{tr['sleeve']} : stop au point mort à {level:.3f} (prix d'entrée)")
            self.tg.send(f"🔒 Billy · {tr['sleeve']} — stop au point mort\n"
                         f"Stop déplacé au prix d'entrée {fr(level, 3)} : plus de perte possible, au glissement près")
            return None
        self.event(f"{tr['sleeve']} : stop suiveur remonté à {level:.3f} (gain sécurisé {locked:+.2f} $)")
        if abs(cur - tr["sl"]) < self.point or abs(cur - tr["px_in"]) < self.point:  # premier déplacement au-delà du point mort
            self.tg.send(f"🔒 Billy · {tr['sleeve']} — stop suiveur activé\n"
                         f"Stop déplacé à {fr(level, 3)} · gain sécurisé {fr(locked)} $")
        return None

    def agr_trail_mt5(self, tr) -> str | None:
        """Position agressive réelle : « GAIN » dès que le prix a avancé de AGR_GAIN_PIPS (v3.27) : fermeture au marché."""
        bid, ask = self.tick()
        move = tr["side"] * ((bid if tr["side"] > 0 else ask) - tr["px_in"])
        return "GAIN" if move >= AGR_GAIN_PIPS * PIP - 1e-9 else None  # 1e-9 : arrondi flottant

    def _manage_paper_agr(self, tr, now: datetime, force: str | None):
        """Position agressive papier : stop de perte, gain de AGR_GAIN_PIPS (sortie à ce niveau, moins le glissement),
        TP ; sur les minutes terminées (stop d'abord dans une même minute), puis au prix courant ; pas de sortie à l'heure."""
        mk, d, px, tp = self.mk, tr["side"], tr["px_in"], tr["tp"]
        obj = AGR_GAIN_PIPS * PIP
        j0 = int(mk.t.searchsorted(pd.Timestamp(tr["t_in"]).floor("min"), side="right"))
        end = len(mk.t) - 1  # minutes terminées
        hit = None
        if j0 < end:
            fav = mk.h[j0:end] if d > 0 else mk.al[j0:end]
            adv = mk.l[j0:end] if d > 0 else mk.ah[j0:end]
            cands = []
            if tr["sl"] is not None and len(s := np.flatnonzero(d * (adv - tr["sl"]) <= 0)):
                cands.append((s[0], 0, "SL"))
            if len(g := np.flatnonzero(d * (fav - (px + d * obj)) >= -1e-9)):
                cands.append((g[0], 1, "GAIN"))
            if tp and len(t := np.flatnonzero(d * (fav - tp) >= 0)):
                cands.append((t[0], 2, "TP"))
            if cands:
                k, _, why = min(cands)
                j = j0 + k
                if why == "SL":
                    out = (min(tr["sl"], mk.o[j]) - SLIP) if d > 0 else (max(tr["sl"], mk.ao[j]) + SLIP)
                elif why == "GAIN":
                    out = px + d * obj - d * SLIP
                else:
                    out = tp
                hit = (j, why, out)
        if hit is None:
            bid, ask = self.tick()
            cur = bid if d > 0 else ask
            if force or d * (cur - px) >= obj - 1e-9:
                hit = (None, force or "GAIN", cur - d * SLIP)
        if hit is None:
            return
        j, why, out = hit
        self.close_trade(tr, now if j is None else mk.t[j].to_pydatetime(), out, why,
                         d * (out - px) * tr["lots"] * CONTRACT)

    def _manage_paper(self, tr, now: datetime, force: str | None):
        """Stop / objectif touchés depuis l'entrée (minutes suivantes, y compris pendant une
        coupure de Billy), sortie horaire, ou fermeture forcée."""
        if is_agr(tr):
            return self._manage_paper_agr(tr, now, force)
        mk, d = self.mk, tr["side"]
        exit_at = pd.Timestamp(tr["exit_at"])
        # searchsorted de l'index : les barres MT5 sont en secondes, Timestamp.value en nanosecondes
        j0 = int(mk.t.searchsorted(pd.Timestamp(tr["t_in"]).floor("min"), side="right"))
        jx = int(mk.t.searchsorted(exit_at))  # première minute ≥ heure de sortie
        hit = None
        if j0 < jx:
            seg = slice(j0, jx)
            if tr["sl"] is None:  # sans stop (agressif)
                lv, s = None, np.array([], int)
            else:
                lv = bt.stop_path(mk, d, tr["px_in"], tr["sl"], j0, jx, TRAIL.get(tr["sleeve"]),
                                  abs(tr["tp"] - tr["px_in"]) if tr["tp"] else 0.0)
                s = np.flatnonzero(mk.l[seg] <= lv) if d > 0 else np.flatnonzero(mk.ah[seg] >= lv)
            g = (np.flatnonzero(mk.h[seg] >= tr["tp"]) if d > 0 else np.flatnonzero(mk.al[seg] <= tr["tp"])) \
                if tr["tp"] else s[:0]
            if len(s) and (not len(g) or s[0] <= g[0]):
                j, stop = j0 + s[0], lv[s[0]]
                hit = (j, "SL" if stop == tr["sl"] else "SUIVEUR",
                       (min(stop, mk.o[j]) - SLIP) if d > 0 else (max(stop, mk.ao[j]) + SLIP))
            elif len(g):
                hit = (j0 + g[0], "TP", tr["tp"])
        if hit is None and (force or now >= exit_at):
            if force or jx >= len(mk.t) - 1:  # à l'heure : prix courant
                bid, ask = self.tick()
                hit = (None, force or "HEURE", (bid - SLIP) if d > 0 else (ask + SLIP))
            else:  # Billy était arrêté à l'heure de sortie : ouverture de la minute de sortie
                hit = (jx, "HEURE", (mk.o[jx] - SLIP) if d > 0 else (mk.ao[jx] + SLIP))
        if hit is None:
            return
        j, why, px = hit
        self.close_trade(tr, now if j is None else mk.t[j].to_pydatetime(), px, why,
                         d * (px - tr["px_in"]) * tr["lots"] * CONTRACT)

    # --- commandes de l'interface ---
    def set_active(self, flag: bool) -> str | None:
        """Arme ou désarme Billy. Renvoie un message d'erreur si l'armement est refusé."""
        with self.lock:
            if flag:
                if PAPER_ONLY:
                    return "Instance de staging : observation seulement, l'armement est désactivé (BILLY_PAPER_ONLY)."
                self.refresh_account()
                a = self.account or {}
                term = self.mt5("terminal_info")
                if a.get("login") != self.login:
                    return (f"Le terminal MT5 est sur le compte {a.get('login')}, pas sur le compte actif {self.login} : "
                            "active le compte voulu dans la page Comptes.")
                if a.get("trade_mode") != 0 and not ALLOW_REAL:
                    return "Compte réel refusé : Billy n'est autorisé que sur un compte démo (BILLY_ALLOW_REAL=1 lève ce verrou)."
                if not (a.get("trade_allowed") and a.get("trade_expert") and term.get("trade_allowed")):
                    return "Le terminal MT5 n'autorise pas le trading automatique (bouton « Algo Trading »)."
            self.active = flag
            self.setting("active", "1" if flag else "0")
            self.event(f"Billy armé par l'utilisateur : ordres réels sur le compte {self.account['login']} "
                       f"({self.account['server']})." if flag else "Billy mis en observation par l'utilisateur.")
            self.tg.send(f"🔶 Billy armé : ordres réels sur le compte {self.account['login']} ({self.account['server']})"
                         if flag else "⚪ Billy en observation : trades papier, aucun ordre envoyé")
            return None

    def set_algo(self, enable: bool) -> bool:
        """Allume ou éteint le bouton « Algo Trading » du terminal MT5, par le pont (demande de l'utilisateur du 23/12 :
        l'activer depuis l'appli). Renvoie l'état relu. Le pont d'avant le 23/12 n'a pas algo_trading : AttributeError."""
        with self.lock:
            self.mt5("terminal_info")  # ouvre la connexion au pont si besoin
            self.algo = bool(obtain(self.conn.root.algo_trading(bool(enable))))
            self.event(f"Algo Trading du terminal MT5 {'activé' if self.algo else 'désactivé'} par l'utilisateur"
                       + ("" if self.algo == bool(enable) else " : le terminal n'a pas suivi") + ".")
            return self.algo

    def set_risk_level(self, level: float) -> float:
        level = min(RISK_LEVELS, key=lambda x: abs(x - level))
        with self.lock:
            self.risk_level = level
            self.setting("risk_level", str(level))
            what = (f"petit compte, au moins {fr(least)} lot par signal" if (least := self.lot_floor()) else
                    f"gain visé {fr(100 * GAIN * level)} % du solde par objectif")
            self.event(f"Niveau de risque réglé à {level:g}× du plan par l'utilisateur ({what}).")
            self.tg.send(f"⚙️ Billy · niveau de risque {fr(level)}× : {what} ; gains et pertes au stop en proportion")
        return level

    def set_scalp(self, mode: str) -> str:
        """off : poches seules ; combine : poches et scalping ; pure : scalping seul. Une position déjà ouverte
        finit toujours normalement (stop, objectif, heure de sortie)."""
        limits = f"{fr(self.scalp_lot())} lot par trade (0,01 par niveau de risque), 20 trades et −4 R au plus par jour, un résumé par point de marché"
        stored, event, msg = {
            "off": ("0", "Scalping désactivé", "⏹ Billy · scalping désactivé : Asie, Londres et New York seulement"),
            "combine": ("1", "Scalping combiné activé", f"⚡ Billy · scalping combiné : Asie, Londres, New York et le scalping, {limits}"),
            "pure": ("pure", "Scalping pur activé", f"⚡ Billy · scalping pur : plus d'entrée sur Asie, Londres et New York, {limits}"),
            "agressif": ("agressif", "Scalping agressif activé",
                         f"🔥 Billy · scalping agressif : plus d'entrée sur Asie, Londres et New York ; contre-pied de la "
                         f"bougie 1 min précédente, en continu (achats et ventes en même temps possibles), sortie dès que le "
                         f"gain atteint {AGR_GAIN_PIPS} pips, stop à {AGR_STOP_PIPS} pips chez le broker, 0,01 lot par tranche de 10 $ de capital (0,08 au plus), {AGR_MAX} positions au plus. Backtest : perdant"),
        }[mode]
        with self.lock:
            self.scalp_mode = mode
            self.setting("scalp", stored)
            if "scalp" in self.status:  # à jour tout de suite : sinon le bouton revient en arrière jusqu'au relevé suivant
                self.status = {**self.status, "scalp": {**self.status["scalp"], "mode": mode, "enabled": mode != "off"}}
            self.event(f"{event} par l'utilisateur.")
            self.tg.send(msg)
        return mode

    def scalp_day(self, day: date, paper: bool) -> dict:
        """Trades de scalping de la journée, dans le registre courant (papier, ou compte actif)."""
        rows = self.db.execute("SELECT pnl, r, t_out FROM trades WHERE sleeve='Scalp' AND day=? AND paper=? "
                               "AND (paper=1 OR account IS NOT DISTINCT FROM ?)", (day.isoformat(), int(paper), self.login)).fetchall()
        done = [x for x in rows if x["t_out"]]
        return {"trades": len(rows), "wins": sum(x["pnl"] > 0 for x in done), "r": sum(x["r"] for x in done),
                "pnl": sum(x["pnl"] for x in done), "open": len(rows) - len(done)}

    def scalp_step(self, day: date, i: int):
        """Une entrée au plus par minute terminée, et une position de scalping à la fois."""
        paper = not self.active
        today = self.scalp_day(day, paper)
        if today["open"] or early_close(day):
            return
        if today["trades"] >= SCALP_MAX_DAY or today["r"] <= SCALP_STOP_R:
            if self.setting("scalp_stop") != day.isoformat():
                self.setting("scalp_stop", day.isoformat())
                why = f"{SCALP_MAX_DAY} trades" if today["trades"] >= SCALP_MAX_DAY else f"{fr(today['r'])} R"
                self.event(f"Scalping arrêté pour la journée ({why}).")
                self.tg.send(f"⏸ Billy · scalping arrêté pour la journée : {why}, {fr(today['pnl'])} $")
            return
        if self.ledger(paper, float(self.mk.c[i]), float(self.mk.sp[i]))["blocage"]:
            return
        j = i - 1  # dernière minute terminée, comme le backtest
        if dec := decide_scalp(self.mk, j):
            self.on_decision(dec, day, f"{day.isoformat()} {self.mk.t[j]:%H:%M}")

    def agr_step(self, day: date, i: int):
        """Scalping agressif : à chaque relevé, une position de plus dans le sens du contre-pied de la dernière bougie
        M1, même si des positions de sens contraire sont ouvertes (compte en couverture) ; AGR_MAX au plus en tout."""
        paper = not self.active
        # v3.25 (22/12, demande de l'utilisateur : « il doit se baser sur la bougie précédente ») : dernière minute terminée
        # (v3.20 : bougie en cours)
        j = i - 1
        if early_close(day) or self.ledger(paper, float(self.mk.c[i]), float(self.mk.sp[i]))["blocage"] or \
                not (dec := decide_agressif(self.mk, j)):
            return
        # v3.19 : en continu, les unes à la suite des autres : une place se libère -> une position de plus au relevé
        # suivant. Clé = minute + nombre de positions déjà ouvertes : un ordre refusé n'est réessayé qu'à la minute suivante
        if sum(tr["sleeve"] == "Scalp" for tr in self.open_trades(paper)) < AGR_MAX:
            total = self.db.execute("SELECT count(*) AS n FROM trades WHERE sleeve='Scalp' AND paper=?",
                                    (int(paper),)).fetchone()["n"]
            self.on_decision(dec, day, f"{day.isoformat()} {self.mk.t[j]:%H:%M} #{total}")

    def close_all(self) -> int:
        with self.lock:
            now = datetime.now(UTC)
            if any(not tr["paper"] for tr in self.open_trades()):
                self.refresh_account()
            for tr in self.open_trades():
                self.manage(tr, now, force="MANUEL")
            left = len(self.open_trades())
            self.event(f"[SYSTÈME] Clôture de toutes les positions demandée par l'utilisateur "
                       f"({left} encore ouverte(s)).")
            return left

    # --- comptes MT5 (page Comptes) ---
    @staticmethod
    def _vault():
        from cryptography.fernet import Fernet  # importé à l'usage : seul le coffre en a besoin

        return Fernet(VAULT_KEY.encode()) if VAULT_KEY else None

    def account_password(self, login: int) -> str | None:
        """Mot de passe du compte, déchiffré au moment de connecter le terminal ; jamais écrit ailleurs."""
        row = self.db.execute("SELECT secret FROM accounts WHERE login=?", (login,)).fetchone()
        vault = self._vault()
        if row is None or not row["secret"] or vault is None:
            return None
        return vault.decrypt(row["secret"].encode()).decode()

    def mt5_login(self, login: int, server: str) -> bool:
        """login du terminal, avec le mot de passe du coffre s'il y en a un (le pont MT5 le masque dans ses
        journaux), sinon celui que le terminal a lui-même enregistré."""
        password = self.account_password(login)
        extra = {"password": password} if password else {}
        return self.mt5("login", login, server=server, timeout=30000, **extra) is True

    def connect_account(self, login: int, server: str) -> str | None:
        """Connecte le terminal au compte : mot de passe du coffre de Billy (page Comptes), ou à défaut celui
        que le terminal a enregistré. Renvoie None, ou la raison de l'échec. Essais du 15/10 : sans mot de
        passe connu, MT5 répond -7 et reste sur son compte ; un refus du serveur (-6) le déconnecte, on le
        ramène alors sur le compte précédent."""
        prev = self.mt5("account_info") or {}
        if self.mt5_login(login, server):
            try:
                self.mt5("symbol_info", SYMBOL)
                return None
            except RuntimeError:  # autre courtier sans ce symbole (XM : GOLD) : le terminal partagé n'alimenterait plus Billy
                if prev.get("login") and prev["login"] != login:
                    self.mt5_login(prev["login"], prev["server"])
                return f"le serveur {server} n'a pas le symbole {SYMBOL} : Billy ne peut pas y trader"
        code, desc = self.mt5("last_error")
        if prev.get("login") and prev["login"] != login:
            self.mt5_login(prev["login"], prev["server"])
        if code == -7:
            return ("le terminal MT5 ne connaît pas le mot de passe de ce compte : enregistre-le dans la page "
                    "Comptes, ou connecte-toi une fois à ce compte dans MT5 (accès VNC) en cochant « Enregistrer "
                    "le mot de passe », puis réessaie")
        if code == -6 and self.account_password(login):
            return f"MT5 a refusé la connexion : mot de passe ou serveur incorrect ({desc})"
        return f"MT5 a refusé la connexion ({desc})"

    def switch_account(self, login: int) -> str | None:
        """Change le compte actif. Refusé tant qu'une position de Billy est ouverte ; Billy repasse en
        observation et se réarme depuis la console. Renvoie un message d'erreur si le changement échoue."""
        with self.lock:
            if PAPER_ONLY:
                return ("Instance de staging : le terminal MT5 est partagé avec la prod, le changement de compte "
                        "y est désactivé.")
            if FOLLOW:
                return ("Le terminal MT5 est partagé avec Billy de l'or : change de compte depuis sa console, "
                        "cette instance suit le même compte.")
            row = self.db.execute("SELECT server FROM accounts WHERE login=?", (login,)).fetchone()
            if row is None:
                return "Compte inconnu : ajoute-le d'abord."
            try:
                self.refresh_account()
            except RuntimeError as e:  # terminal sur un serveur sans le symbole : on tente quand même le changement
                log.warning("changement de compte : état du terminal illisible (%s)", e)
                self.positions = {}
            if login == self.login == (self.account or {}).get("login"):
                return None  # déjà le compte actif, et le terminal y est
            try:  # toutes les positions de Billy dans le terminal partagé, quel que soit le symbole (instance BTC comprise)
                others = [p for p in self.mt5("positions_get") or [] if p.get("magic") in MAGIC.values()]
            except RuntimeError:
                others = []
            if self.open_trades(paper=False) or self.positions or others:
                where = sorted({p.get("symbol") for p in others} - {SYMBOL})
                return ("Billy a une position ouverte sur le compte actuel"
                        + (f" (instance {', '.join(where)})" if where else "")
                        + " : attends sa clôture (ou clôture-la) avant de changer de compte.")
            if error := self.connect_account(login, row["server"]):  # sous le verrou : aucun ordre pendant ce temps
                self.event(f"Passage sur le compte {login} refusé : {error}.")
                return f"{error[0].upper()}{error[1:]}."
            self.active = False
            self.setting("active", "0")
            self.login = login
            self.setting("account", str(login))
            self.bars, self.positions = None, {}  # symbole, remplissage et historique relus sur ce serveur
            self.trail_tried.clear()
            self.refresh_account()
            kind = "démo" if self.account.get("trade_mode") == 0 else "RÉEL"
            self.event(f"Compte actif : {login} ({row['server']}, {kind}), choisi par l'utilisateur. "
                       "Billy est en observation : réarme-le pour trader sur ce compte.")
            self.tg.send(f"🔁 Billy · compte actif : {login} ({row['server']}, {kind}) · en observation, "
                         "à réarmer depuis la console")
            return None

    def save_account(self, login: int, server: str, label: str, password: str | None = None) -> str | None:
        """Ajoute ou met à jour un compte. Le mot de passe, s'il est donné, est chiffré dans le coffre ;
        sans mot de passe, celui déjà enregistré est gardé. Renvoie un message d'erreur, ou None."""
        secret = None
        if password:
            vault = self._vault()
            if vault is None:
                return ("Le coffre des mots de passe n'est pas configuré sur ce serveur (BILLY_VAULT_KEY) : "
                        "connecte-toi à ce compte par VNC à la place.")
            secret = vault.encrypt(password.encode()).decode()
        self.db.execute("INSERT INTO accounts(login, server, label, added, secret) VALUES (?,?,?,?,?) "
                        "ON CONFLICT(login) DO UPDATE SET server=excluded.server, label=excluded.label, "
                        "secret=COALESCE(excluded.secret, accounts.secret)",
                        (login, server, label, datetime.now(UTC).isoformat(), secret))
        return None

    def delete_account(self, login: int) -> str | None:
        if login == self.login:
            return "C'est le compte actif : active d'abord un autre compte."
        self.db.execute("DELETE FROM accounts WHERE login=?", (login,))
        self.event(f"Compte {login} retiré de la liste.")
        return None

    def accounts(self) -> dict:
        rows = self.db.execute("SELECT * FROM accounts ORDER BY added").fetchall()
        return {"active": self.login, "terminal": (self.account or {}).get("login"), "accounts": [
            {"login": r["login"], "server": r["server"], "label": r["label"],
             "demo": None if r["trade_mode"] is None else r["trade_mode"] == 0,
             "currency": r["currency"], "balance": r["balance"], "seen": r["seen"],
             "has_password": bool(r["secret"])} for r in rows]}

    # --- boucle ---
    def recover(self):
        """Après une erreur MT5, au plus une fois toutes les 2 minutes : reconnecte le terminal au compte actif. Il l'y
        ramène s'il est parti sur un autre serveur, ou rétablit la liaison et le symbole s'il y est encore (incident du
        10/11 : terminal figé sur XAUUSD après une connexion ratée à un serveur XM, console et appli figées jusqu'à une
        nouvelle connexion). Jamais depuis le staging, qui partage le terminal de la prod."""
        now = time.monotonic()
        if PAPER_ONLY or FOLLOW or not self.login or now - self.last_recover < 120:
            return
        self.last_recover = now
        try:
            row = self.db.execute("SELECT server FROM accounts WHERE login=?", (self.login,)).fetchone()
            error = self.connect_account(self.login, row["server"]) if row else "compte absent de la liste"
            if error:
                self.event(f"Reconnexion du terminal MT5 au compte actif {self.login} impossible : {error}.")
            else:
                self.event(f"Terminal MT5 reconnecté au compte actif {self.login}.")
                self.tg.send(f"🔁 Billy · terminal MT5 reconnecté au compte actif {self.login}")
        except Exception as e:
            log.warning("reconnexion du terminal MT5 impossible : %s", e)

    def step(self):
        now = datetime.now(UTC)
        self.refresh()
        self.steps += 1
        if self.steps % 5 == 1 or self.open_trades(paper=False):
            self.refresh_account()
        mk = self.mk
        i, k = len(mk.t) - 1, len(mk.days) - 1
        live = (now - mk.t[i].to_pydatetime()).total_seconds() < 180  # la minute en cours existe : marché ouvert
        day = pd.Timestamp(mk.days[k]).date()
        spread = float(mk.sp[i])
        for paper in (True, False):
            acct = self.ledger(paper, mk.c[i], spread)
            if acct["blocage"] != self.last_block[paper]:
                if acct["blocage"]:
                    self.tg.send(f"⛔ Billy · coupe-circuit{' (papier)' if paper else ''} : {acct['blocage']}")
                self.last_block[paper] = acct["blocage"]
            for tr in self.open_trades(paper):
                self.manage(tr, now, force="COUPE-CIRCUIT" if acct["blocage"] and live else None)
        if now >= ny_dt(day, 16, 45) and self.setting("bilan") != day.isoformat():
            self.setting("bilan", day.isoformat())
            self.tg.send(self.daily_report(day, mk.c[i], spread))
        if live:
            # la minute précédente aussi : une cassure dans ses dernières secondes est vue au
            # relevé suivant (la clé poche/jour empêche tout doublon)
            if self.scalp_mode not in PAUSES:
                for j in (i - 1, i):
                    if j >= mk.start[k]:
                        for dec in decisions_at(mk, k, j):
                            self.on_decision(dec, day)
            if self.scalp_mode == "agressif":
                self.agr_step(day, i)
            elif self.scalp_mode != "off":
                self.scalp_step(day, i)
            slot = now.replace(hour=now.hour // 2 * 2, minute=0, second=0, microsecond=0).isoformat()
            if self.setting("analyse") != slot:  # point de marché toutes les 2 h (heures paires UTC)
                self.setting("analyse", slot)
                self.tg.send(self.analysis(now, day, k, i))
        self.mt5_state = "ok"
        self.publish(now, live, day, k, i)

    def daily_report(self, day: date, bid: float, spread: float) -> str:
        """Bilan de la journée de trading, envoyé à 16:45 NY quand toutes les positions sont fermées."""
        paper = not self.active
        trades = self.db.execute("SELECT sleeve, pnl, r FROM trades WHERE day=? AND paper=? AND t_out IS NOT NULL "
                                 "AND (paper=1 OR account IS NOT DISTINCT FROM ?)", (day.isoformat(), int(paper), self.login)).fetchall()
        done = {r["sleeve"]: r["outcome"] for r in
                self.db.execute("SELECT sleeve, outcome FROM decisions WHERE day=?", (day.isoformat(),))}
        lines = []
        for n in DECIDERS:
            mine = [t for t in trades if t["sleeve"] == n]
            if mine:
                pnl, r = sum(t["pnl"] for t in mine), sum(t["r"] for t in mine)
                lines.append(f"{n} : {'+' if r >= 0 else '−'}{fr(abs(r))} R ({'+' if pnl >= 0 else '−'}{fr(abs(pnl))} $)")
            else:
                lines.append(f"{n} : {done.get(n) or (PAUSE if self.scalp_mode in PAUSES else 'pas de signal')}")
        if (sc := self.scalp_day(day, paper))["trades"]:
            lines.append(self._scalp_line(sc))
        acct = self.ledger(paper, bid, spread)
        pnl, r = sum(t["pnl"] for t in trades), sum(t["r"] for t in trades)
        return (f"📊 Billy · bilan du {day:%d/%m/%Y}{' (papier)' if paper else ''}\n" + "\n".join(lines) +
                f"\nTotal : {len(trades)} trade(s), {'+' if r >= 0 else '−'}{fr(abs(r))} R, "
                f"{'+' if pnl >= 0 else '−'}{fr(abs(pnl))} $\nCapital {fr(acct['solde'])} $ · drawdown {'−' if acct['dd'] < -5e-5 else ''}{fr(abs(100 * acct['dd']))} %")

    @staticmethod
    def _scalp_line(sc: dict) -> str:
        return (f"Scalp : {sc['trades']} trade(s), {sc['wins']} gagnant(s), {'+' if sc['r'] >= 0 else '−'}{fr(abs(sc['r']))} R "
                f"({'+' if sc['pnl'] >= 0 else '−'}{fr(abs(sc['pnl']))} $)")

    def analysis(self, now: datetime, day: date, k: int, i: int) -> str:
        """Point de marché envoyé toutes les 2 h, marché ouvert, en plus des notifications de trades :
        prix et volatilité, puis pour chaque poche sa position, son résultat du jour ou ce qu'elle attend."""
        mk, paper = self.mk, not self.active
        px, spread, atr, trend = float(mk.c[i]), float(mk.sp[i]), float(mk.atr[k]), int(mk.trend[k])
        a, j = mk.start[k], int(mk.t.searchsorted(mk.t[i] - pd.Timedelta(hours=2)))
        hi, lo = float(mk.h[a:i + 1].max()), float(mk.l[a:i + 1].min())

        def sg(x):
            return f"{'+' if x >= 0 else '−'}{fr(abs(x))}"

        def when(iso):
            t = datetime.fromisoformat(iso)
            return f"à {t:%H:%M} UTC" if t.date() == now.date() else f"le {t:%d/%m} à {t:%H:%M} UTC"

        def gap(level, d):  # distance du prix au niveau de cassure, dans le sens d
            return f"à {fr(d * (level - px))} $" if d * (level - px) > 0 else "atteint"

        lines = [f"🔎 Billy · point de marché de {now:%H:%M} UTC",
                 f"Or {fr(px)} $ ({sg(px - mk.o[j])} $ en 2 h) · séance {fr(lo)} – {fr(hi)}, amplitude {fr(hi - lo)} $"
                 + (f", soit {100 * (hi - lo) / atr:.0f} % de l'ATR ({fr(atr)} $)" if atr > 0 else ""),
                 f"Tendance {('baissière', 'neutre', 'haussière')[trend + 1]} (moyenne 20 j) : New York "
                 + ("ne vend que", "trade dans les deux sens", "n'achète que")[trend + 1]]
        trades = {t["sleeve"]: t for t in self.db.execute("SELECT * FROM trades WHERE day=? AND (paper=1 OR account IS NOT DISTINCT FROM ?)",
                                                          (day.isoformat(), self.login))}
        done = {r["sleeve"]: r["outcome"] for r in
                self.db.execute("SELECT sleeve, outcome FROM decisions WHERE day=?", (day.isoformat(),))}
        rg = ranges(mk, k, i)
        over, seuils = window_over(mk, i), thresholds(mk, k, rg)
        for n in DECIDERS:
            tr = trades.get(n)
            if tr and tr["t_out"]:
                s = f"trade clôturé {sg(tr['pnl'])} $ ({sg(tr['r'])} R), sortie {tr['reason']}"
            elif tr:
                pnl = self.profit(tr, px, spread)
                s = (f"{'ACHAT' if tr['side'] > 0 else 'VENTE'} {fr(tr['lots'])} lot à {fr(tr['px_in'], 3)}, "
                     f"latent {sg(pnl)} $ ({sg(pnl / tr['risk_usd'] if tr['risk_usd'] else 0.0)} R) · "
                     f"stop {fr(self.positions.get(tr['ticket'], {}).get('sl') or tr['sl'], 3)}"
                     + (f" · objectif {fr(tr['tp'], 3)}" if tr["tp"] else "")
                     + ("" if is_agr(tr) else f" · sortie à {pd.Timestamp(tr['exit_at']):%H:%M} UTC"))
            elif n in done:
                s = done[n]
            elif self.scalp_mode in PAUSES:
                s = PAUSE
            elif n != "Asie" and early_close(day):
                s = "pas de séance aujourd'hui (clôture anticipée)"
            elif n in rg and over[n]:
                s = "pas de cassure aujourd'hui"
            elif n in rg:
                rlo, rhi = rg[n]
                s = f"{LABELS[n]} {fr(rlo)} – {fr(rhi)} ({fr(rhi - rlo)} $), " + (", ".join(
                    f"{'achat au-dessus de' if d > 0 else 'vente sous'} {fr(p)} ({gap(p, d)})" for d, p in seuils[n])
                    or "plus large que l'ATR : pas de trade aujourd'hui")
            else:
                s = f"{'achat' if n == 'Asie' else 'fenêtre'} {when(next_window(now, n))}"
            lines.append(f"• {n} : {s}")
        sc = self.scalp_day(day, paper)
        if self.scalp_mode != "off" or sc["trades"]:
            lines.append(f"• {self._scalp_line(sc)}" + ("" if self.scalp_mode != "off" else " · option éteinte")
                         + (" · position ouverte" if sc["open"] else ""))
        acct = self.ledger(paper, px, spread)
        lines.append(f"{'Capital papier' if paper else 'Compte MT5'} : solde {fr(acct['solde'])} $ · "
                     f"équité {fr(acct['equity'])} $ · jour {sg(acct['jour'])} $")
        return "\n".join(lines)

    def publish(self, now: datetime, live: bool, day: date, k: int, i: int):
        mk = self.mk
        bid, spread = float(mk.c[i]), float(mk.sp[i])
        paper = not self.active
        acct = self.ledger(paper, bid, spread)
        done = {r["sleeve"]: r["outcome"] for r in
                self.db.execute("SELECT sleeve, outcome FROM decisions WHERE day=?", (day.isoformat(),))}
        rg, over = ranges(mk, k, i), window_over(mk, i)
        info = {n: f"{LABELS[n].capitalize()} {fr(lo)} – {fr(hi)}" for n, (lo, hi) in rg.items()}
        pure = self.scalp_mode in PAUSES
        # tracés sur le graphique tant que la poche peut encore entrer aujourd'hui
        levels = [{"sleeve": n, "side": d, "price": p} for n, lv in thresholds(mk, k, rg).items()
                  if not (pure or n in done or over[n] or early_close(day)) for d, p in lv]
        trend = int(mk.trend[k])
        info.setdefault("New York", "Tendance " + ("haussière : achats seulement" if trend > 0 else
                                                   "baissière : ventes seulement" if trend < 0 else "neutre"))
        closed = self.db.execute("SELECT sleeve, pnl, r FROM trades WHERE t_out IS NOT NULL AND paper=? "
                                 "AND (paper=1 OR account IS NOT DISTINCT FROM ?)", (int(paper), self.login)).fetchall()
        sleeves = []
        for n in DECIDERS:
            mine = [c for c in closed if c["sleeve"] == n]
            sleeves.append({
                "name": n, "rule": RULES[n], "gain_pct": 100 * GAIN * self.risk_level * acct["multiplicateur"],
                "today": done.get(n) or (PAUSE if pure else None), "info": info.get(n),
                "next": None if pure else next_window(now, n),
                "trades": len(mine), "wins": sum(c["pnl"] > 0 for c in mine),
                "r_total": sum(c["r"] for c in mine), "pnl": sum(c["pnl"] for c in mine)})
        positions = []
        for tr in self.open_trades():
            positions.append({
                "ticket": tr["ticket"] or tr["id"], "symbol": SYMBOL, "type": "BUY" if tr["side"] > 0 else "SELL",
                "volume": tr["lots"], "open_price": tr["px_in"],
                "sl": self.positions.get(tr["ticket"], {}).get("sl") or tr["sl"], "tp": tr["tp"] or 0.0,
                "profit": self.profit(tr, bid, spread), "sleeve": tr["sleeve"], "paper": bool(tr["paper"]),
                "exit_at": None if is_agr(tr) else tr["exit_at"], "open_time": tr["t_in"], "sl_initial": tr["sl"]})
        sc = [c for c in closed if c["sleeve"] == "Scalp"]
        b5 = self.bars[self.bars.index >= self.bars.index[-1].floor("5min")]
        a5 = self.account or {}
        self.status = {
            "active": self.active, "balance": acct["solde"], "equity": acct["equity"], "risk_level": self.risk_level,
            "lot_floor": self.lot_floor(), "capital_source": "papier" if paper else "mt5", "open_positions": positions,
            "recent_logs": list(self.logs),
            "latest_candle": {"time": int(b5.index[0].timestamp()), "open": float(b5.o.iloc[0]),
                              "high": float(b5.h.max()), "low": float(b5.l.min()), "close": float(b5.c.iloc[-1])},
            # minute en cours : le graphique la fond dans la bougie de l'unité affichée
            "minute_bar": {"time": int(mk.t[i].timestamp()), "open": float(mk.o[i]), "high": float(mk.h[i]),
                           "low": float(mk.l[i]), "close": float(mk.c[i])},
            "levels": levels,
            "risk_state": {
                "positions_open": sum(p["paper"] == paper for p in positions), "max_positions": 2,
                "daily_pnl_pct": None if acct["jour_pct"] is None else 100 * acct["jour_pct"],
                "daily_loss_limit_pct": round(-100 * DAILY_STOP, 2),
                "daily_limit_hit": bool(acct["blocage"] and "jour" in acct["blocage"]),
                "drawdown_pct": 100 * acct["dd"], "dd_half_pct": round(-100 * DD_HALF, 2),
                "dd_stop_pct": round(-100 * DD_STOP, 2),
                "blocked": acct["blocage"], "min_lot": self.min_lot(), "max_risk_pct": 100 * MAX_RISK},
            "account": {"login": a5.get("login"), "server": a5.get("server"), "demo": a5.get("trade_mode") == 0,
                        "currency": a5.get("currency"), "balance": a5.get("balance"), "equity": a5.get("equity"),
                        "leverage": a5.get("leverage")} if a5 else None,
            "active_account": self.login,
            "sleeves": sleeves,
            # enabled : pour les versions de l'appli d'avant les deux modes
            "scalp": {"mode": self.scalp_mode, "enabled": self.scalp_mode != "off", "rule": AGR_RULE if self.scalp_mode == "agressif" else SCALP_RULE, "lot": agr_lot(acct["solde"]) if self.scalp_mode == "agressif" else self.scalp_lot(), "max_day": SCALP_MAX_DAY,
                      "stop_r": SCALP_STOP_R, "today": self.scalp_day(day, paper),
                      "total": {"trades": len(sc), "wins": sum(c["pnl"] > 0 for c in sc),
                                "r": sum(c["r"] for c in sc), "pnl": sum(c["pnl"] for c in sc)}},
            "day": {"date": day.isoformat(), "atr": float(mk.atr[k]) if mk.atr[k] > 0 else None, "trend": trend,
                    "early_close": early_close(day)},
            "market_open": live, "spread": spread, "symbol": SYMBOL, "mt5": self.mt5_state, "algo_trading": self.algo, "updated": now.isoformat(),
        }

    def run(self):
        started = False
        while True:
            try:
                was_down = self.mt5_state.startswith("erreur")
                with self.lock:
                    self.step()
                if not started:
                    started = True
                    a = self.account or {}
                    self.tg.send(f"🤖 Billy démarré · {'armé, ordres réels' if self.active else 'observation, trades papier'}"
                                 f" · compte MT5 {a.get('login')} ({a.get('server')}) · gain visé {fr(100 * GAIN * self.risk_level)} % par objectif"
                                 + (f" · petit compte : {fr(self.lot_floor())} lot " + ("à chaque signal" if MAX_RISK >= 1 else
                                    f"si la perte au stop ≤ {MAX_RISK:.0%} du solde") if self.min_lot() else ""))
                elif was_down:
                    self.tg.send("✅ Billy · connexion au terminal MT5 rétablie")
            except Exception as e:  # le moteur ne doit jamais mourir : on journalise et on réessaie
                log.exception("erreur moteur")
                if not self.mt5_state.startswith("erreur"):
                    self.tg.send(f"⚠️ Billy · erreur moteur / MT5 : {e}\nNouvel essai toutes les 10 s.")
                self.mt5_state = f"erreur : {e}"
                self.status = {**self.status, "mt5": self.mt5_state}
                self.conn = None
                self.recover()
                time.sleep(10)
            time.sleep(2)
