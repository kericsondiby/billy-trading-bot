"""Principe de prise de gain du scalping agressif (21 décembre 2026) — demande de l'utilisateur : « revoir le principe
de prise de gain » après le stop-out du compte réel (or : 74 % de gagnants, gain moyen 1,18 $, perte moyenne 3,65 $).

Entrées identiques au moteur v3.15 : chaque minute, sens = majorité des tendances 1, 2, 3, 5, 10, 15 min (égalité :
la 15 min), 24 h/24, spread ≤ filtre, historique sans trou sur 15 min, 5 positions ouvertes au plus. $ par position
à 0,01 lot. Barre par barre (M1) : stop d'abord (pessimiste), puis objectif, puis mise à jour du suiveur.

Règles comparées :
  - v3.15 (en prod)  : perte 3 $, encaissement dès 0,50 $ (stop à max(70 % du gain, 0,50 $)), plafond 3 $,
                       sortie à 5 min si 0,50 $ jamais atteint ;
  - proposé          : perte 1 $, à +1 $ stop à +0,10 $ puis suiveur à 70 % du gain, plafond 3 $,
                       sortie à 5 min si +1 $ jamais atteint ;
  - 1 pour 1         : perte 1 $, objectif 1 $, sortie à 5 min ;
  - perte 1 $ seule  : v3.15 avec perte 1 $.

Usage : [SYMBOL=BTCUSD] PYTHONPATH=research:. .venv/bin/python research/prise_gain.py [depuis]
"""
import sys

import numpy as np
import pandas as pd

import backtest as bt

SINCE = pd.Timestamp(sys.argv[1] if len(sys.argv) > 1 else "2025-01-01", tz="UTC")
mk = bt.modern_costs(bt.load(SINCE - pd.Timedelta("1D")))  # seulement la période testée : le BTC 24 h/24 ne tient pas en mémoire

OZ = bt.LOT_UNITS
SPREAD = bt.MAX_SPREAD
TFS, HOLD, MAXPOS = (1, 2, 3, 5, 10, 15), 5, 5
# nom : (perte, seuil d'armement du suiveur, stop plancher une fois armé, part du gain gardée, plafond), en $ à 0,01 lot
RULES = {
    "v3.15 (en prod)": (3.0, 0.50, 0.50, 0.7, 3.0),
    "proposé": (1.0, 1.00, 0.10, 0.7, 3.0),
    "1 pour 1": (1.0, None, None, None, 1.0),
    "perte 1 $ seule": (1.0, 0.50, 0.50, 0.7, 3.0),
}

t, c = mk.t, mk.c
sg = np.array([np.sign(c - np.concatenate([np.full(n, np.nan), c[:-n]])) for n in TFS])
s = np.nansum(sg, 0)
SIDE = np.where(s != 0, np.sign(s), sg[-1])
cont = np.zeros(len(t), bool)
cont[15:] = (t[15:] - t[:-15]).to_numpy() == np.timedelta64(15, "m")
OK = cont & (mk.sp <= SPREAD) & (SIDE != 0) & ~np.isnan(sg).any(0)


def exit_of(i, d, rule):
    """Sortie d'une position entrée à l'ouverture de la minute i. Renvoie (index de sortie, gain $, motif)."""
    loss, cap = rule[0] / OZ, rule[4] / OZ
    arm = rule[1] / OZ if rule[1] else None
    floor = rule[2] / OZ if rule[2] else None
    slip = mk.slip
    entry = mk.ao[i] + slip[i] if d > 0 else mk.o[i] - slip[i]
    stop, tp, best, armed = entry - d * loss, entry + d * cap, 0.0, False
    lo, hi, op = (mk.l, mk.h, mk.o) if d > 0 else (mk.ah, mk.al, mk.ao)  # sortie d'un achat au bid, d'une vente à l'ask
    for k in range(i, min(i + 2000, len(t))):
        if k > i and (t[k] - t[k - 1]) > pd.Timedelta("1h"):  # trou (week-end) : sortie au marché à la réouverture
            px = op[k] - d * slip[k]
            return k, d * (px - entry) * OZ, "TROU"
        if not armed and k - i >= HOLD:
            px = op[k] - d * slip[k]
            return k, d * (px - entry) * OZ, "HEURE"
        if d * (lo[k] - stop) <= 0:
            px = (min(stop, op[k]) if d > 0 else max(stop, op[k])) - d * slip[k]  # ouverture au-delà : glissement
            return k, d * (px - entry) * OZ, "SUIVEUR" if armed else "SL"
        if d * (hi[k] - tp) >= 0:
            return k, d * (tp - entry) * OZ, "TP"
        best = max(best, d * (hi[k] - entry))
        if arm is not None and best >= arm:
            armed = True
            stop = entry + d * min(max(rule[3] * best, floor), best)
    return None


def run(rule, since):
    rows, opened = [], []
    for j in np.flatnonzero(OK & (t >= since)):
        if j + 1 >= len(t) or t[j + 1] - t[j] > pd.Timedelta("1min"):
            continue
        opened = [x for x in opened if x > j]
        if len(opened) >= MAXPOS:
            continue
        r = exit_of(j + 1, SIDE[j], rule)
        if r is None:
            break
        opened.append(r[0])
        rows.append((t[j + 1], t[r[0]], SIDE[j], r[1], r[2]))
    return pd.DataFrame(rows, columns=["t_in", "t_out", "d", "pnl", "why"])


def dd(pnl):
    eq = pnl.cumsum()
    return (eq.cummax() - eq).max()


if __name__ == "__main__":
    since = SINCE
    print(f"{bt.SYMBOL} {since:%Y-%m-%d} → {t[-1]:%Y-%m-%d}, $ par position à 0,01 lot, coûts actuels")
    for name, rule in RULES.items():
        tr = run(rule, since)
        days = (tr.t_in.iloc[-1] - tr.t_in.iloc[0]).days or 1
        w, ls = tr.pnl[tr.pnl > 0], tr.pnl[tr.pnl <= 0]
        need = -ls.mean() / (w.mean() - ls.mean())
        by_y = tr.groupby(tr.t_in.dt.year).pnl.sum().round(0).to_dict()
        print(f"\n== {name} : {len(tr)} trades ({len(tr) / days:.0f}/jour), {(tr.pnl > 0).mean():.1%} gagnants "
              f"(il en faut {need:.1%}), gain moyen {w.mean():+.2f} $, perte moyenne {ls.mean():+.2f} $")
        print(f"   total {tr.pnl.sum():+.0f} $ ({tr.pnl.sum() / days * 30:+.0f} $/mois), pire baisse {dd(tr.pnl):.0f} $, "
              f"par an {by_y}")
        print("   sorties : " + ", ".join(f"{k} {n} ({v:+.0f} $)" for k, (n, v) in
                                         tr.groupby("why").pnl.agg(["size", "sum"]).iterrows()))
