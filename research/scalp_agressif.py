"""Scalping agressif (20 décembre 2026) — demande de l'utilisateur : « le robot prend une position, dès qu'on passe au
positif on ferme », en continu, sortie dès +0,10 $ (0,01 lot), SANS stop.

Règle rejouée sur tout l'historique M1 (coûts actuels, objectifs.MK) :
  - à plat, entre 07:00 et 20:00 UTC, spread ≤ 0,30 $ : entrée au marché à la minute suivante, dans le sens choisi ;
  - objectif posé côté serveur à +0,10 $/oz (TP : pas de glissement à la sortie), aucun stop, aucune limite de durée ;
  - une position à la fois ; la suivante part dès la minute qui suit la sortie.
Sens testés : tendance 60 min, tendance 15 min, dernière bougie, toujours à l'achat.
Mesures : gain total, pire perte latente (MAE) d'une position, durée maximale, et ruine d'un compte de 100 / 500 /
1 000 / 5 000 $ démarré chaque mois pour 12 mois (ruine = perte latente ≥ solde : stop-out du broker).

Usage : PYTHONPATH=research:. .venv/bin/python research/scalp_agressif.py
"""
import numpy as np
import pandas as pd

from objectifs import MK as mk

import backtest as bt  # noqa: E402

OZ, SPREAD = bt.LOT_UNITS, bt.MAX_SPREAD  # unités par 0,01 lot (or : 1 oz, 1 $ de mouvement = 1 $)
GAIN = 0.10 / OZ  # mouvement de prix pour +0,10 $ à 0,01 lot
c, t = mk.c, mk.t
hour = t.hour.to_numpy()
ok = (hour >= 7) & (hour < 20) & (mk.sp <= SPREAD)
DIRS = {
    "tendance 60 min": lambda j: np.sign(c[j] - c[j - 60]),
    "tendance 15 min": lambda j: np.sign(c[j] - c[j - 15]),
    "dernière bougie": lambda j: np.sign(c[j] - mk.o[j]),
    "toujours achat": lambda j: 1.0,
}


def first(a, i, cond):
    """Premier index x ≥ i où cond(a[x]) est vrai, par blocs qui doublent (la plupart des trades durent peu)."""
    n = 32
    while i < len(a):
        hit = np.flatnonzero(cond(a[i:i + n]))
        if len(hit):
            return i + hit[0]
        i, n = i + n, n * 2
    return None


def run(direction, stop=None) -> pd.DataFrame:
    """stop : stop de secours en $/oz sous (sur) l'entrée, None = aucun."""
    rows, j, N = [], 60, len(t) - 1
    while j < N:
        if not ok[j] or (d := direction(j)) == 0:
            j += 1
            continue
        i = j + 1
        if d > 0:
            entry = mk.ao[i] + mk.slip[i]
            x = first(mk.h, i, lambda a: a >= entry + GAIN)
            if stop and (y := first(mk.l, i, lambda a: a <= entry - stop)) is not None and (x is None or y < x):
                rows.append((t[i], t[y], d, -(stop + mk.slip[y]) * OZ, stop * OZ))
                j = y + 1
                continue
            mae = entry - (mk.l[i:x + 1].min() if x is not None else mk.l[i:].min())
        else:
            entry = mk.o[i] - mk.slip[i]
            x = first(mk.al, i, lambda a: a <= entry - GAIN)
            if stop and (y := first(mk.ah, i, lambda a: a >= entry + stop)) is not None and (x is None or y < x):
                rows.append((t[i], t[y], d, -(stop + mk.slip[y]) * OZ, stop * OZ))
                j = y + 1
                continue
            mae = (mk.ah[i:x + 1].max() if x is not None else mk.ah[i:].max()) - entry
        if x is None:  # jamais revenue en positif avant la fin des données
            rows.append((t[i], t[-1], d, np.nan, mae * OZ))
            break
        rows.append((t[i], t[x], d, GAIN * OZ, max(mae, 0) * OZ))
        j = x + 1
    tr = pd.DataFrame(rows, columns=["t_in", "t_out", "d", "pnl", "mae"])
    tr["dur_h"] = (tr.t_out - tr.t_in).dt.total_seconds() / 3600
    return tr


def ruin(tr: pd.DataFrame, cap: float) -> tuple[int, int]:
    """Départs mensuels sur 12 mois : (ruinés, total). Ruine dès qu'une perte latente atteint le solde."""
    starts = pd.date_range(tr.t_in.min().normalize(), tr.t_in.max() - pd.DateOffset(months=12), freq="MS")
    bad = 0
    for s in starts:
        w = tr[(tr.t_in >= s) & (tr.t_in < s + pd.DateOffset(months=12))]
        bal = cap + np.concatenate([[0], w.pnl.fillna(0).cumsum().to_numpy()[:-1]])
        bad += bool((w.mae.to_numpy() >= bal).any())
    return bad, len(starts)


STOPS = [None, 5.0, 20.0, 50.0]  # $ par position de 0,01 lot

if __name__ == "__main__":
    for (name, fn), stop in [(d, s) for d in DIRS.items() for s in STOPS]:
        if stop is None and name != "toujours achat":
            continue  # sans stop, une vente bloque le compte des années (2016 : jamais revenue en positif)
        name = f"{name}, stop {stop:g} $" if stop else f"{name}, sans stop"
        tr = run(fn, stop)
        years = (tr.t_in.iloc[-1] - tr.t_in.iloc[0]).days / 365.25
        q = tr.mae.quantile([0.5, 0.99, 0.999]).round(2).tolist()
        print(f"\n== {name} : {len(tr)} trades sur {years:.1f} ans ({len(tr) / years / 250:.0f} par jour), "
              f"gain total {tr.pnl.sum():.0f} $ ({tr.pnl.sum() / years:.0f} $/an à 0,01 lot)")
        print(f"   perte latente (MAE) médiane / 99 % / 99,9 % : {q} $ ; pire : {tr.mae.max():.0f} $ "
              f"le {tr.loc[tr.mae.idxmax(), 't_in']:%Y-%m-%d} ; durée max {tr.dur_h.max():.0f} h, "
              f"{(tr.dur_h > 24).sum()} positions > 24 h, {(tr.pnl > 0).mean():.1%} gagnants")
        print("   ruine sur 12 mois (départs mensuels) : " + ", ".join(
            f"{cap:g} $ → {b}/{n}" for cap in (100, 500, 1000, 5000) for b, n in [ruin(tr, cap)]))
        by_year = tr.groupby(tr.t_in.dt.year).agg(n=("pnl", "size"), gain=("pnl", "sum"), pire_mae=("mae", "max"))
        print(by_year.round(0).to_string())
