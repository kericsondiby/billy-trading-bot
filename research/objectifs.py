"""Plan « sortie sur objectif » : chaque position a un objectif ; atteint -> on sort. Entrées et stops du
plan inchangés ; sinon sortie horaire du plan. Garde-fou de coût recalibré pour chaque variante comme au
§5.5 (moitié du R brut moyen 2015-2021). IS = 2015-2021, OOS = 2022-2026, coûts actuels (Pro).

Usage : PYTHONPATH=research:. .venv/bin/python research/objectifs.py
"""
import numpy as np

import backtest as bt

base = bt.load()
BRUT, MK = bt.modern_costs(base, 0.0, 0.0), bt.modern_costs(base)


def asie(k):  # objectif = k x ATR (le stop est à 1 ATR : k = objectif en R)
    return lambda mk: [(i, px, d, sl, k * sl, ix) for i, px, d, sl, _, ix in
                       bt.asian_drift(mk, entry=(19, 0), exit=(2, 0), ksl=1.0, trend=0, sunday=False)]


def londres(k):  # objectif = k x range (= k R, le stop est de l'autre côté du range)
    return lambda mk: bt.london_breakout(mk, tp=k, slf=1.0, until=13 * 60, trend=0)


def new_york(k):
    return lambda mk: bt.ny_orb(mk, start=(9, 30), length=30, tp=k, slf=1.0, trend=1)


def evaluate(make, trail=None):
    """Trades aux coûts actuels, garde-fou recalibré sur le R brut IS de la variante."""
    gross, _ = bt.split(bt.simulate(BRUT, make(BRUT), trail=trail))
    cmax = 0.5 * gross.R.mean()
    if cmax <= 0:
        return None, cmax
    return bt.simulate(MK, bt.cost_guard(make(MK), MK, cmax), trail=trail), cmax


def line(lab, tr, cmax):
    if tr is None:
        return f"  {lab:>16} | pas d'avantage brut (garde-fou impossible)"
    si, so = (bt.stats(x) for x in bt.split(tr))
    dur = ((tr.t_out - tr.t_in).dt.total_seconds() / 3600).mean()
    return (f"  {lab:>16} | {len(tr) / 11.1:4.0f}/an | objectif {100 * (tr.why == 'TP').mean():3.0f} % | "
            f"gagnants {100 * (tr.R > 0).mean():3.0f} % | R {si['R_moy']:+.3f} / {so['R_moy']:+.3f} | "
            f"Sharpe {si['Sharpe']:5.2f} / {so['Sharpe']:5.2f} | {dur:4.1f} h | garde-fou {cmax:.4f}")


if __name__ == "__main__":
    print("=== Asie : objectif en fraction d'ATR (stop 1 ATR, sortie 02:00 NY sinon)")
    for k in (0, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5):
        print(line("plan" if k == 0 else f"{k:g} ATR", *evaluate(asie(k))))
    for trail in (None, (1.0, 1.0)):
        print(f"\n=== Londres : objectif en R (= x range), stop suiveur {'du plan' if trail else 'retiré'}")
        for k in (0, 0.5, 0.75, 1, 1.25, 1.5, 2, 3):
            print(line("sans objectif" if k == 0 else f"{k:g} R", *evaluate(londres(k), trail)))
    print("\n=== New York : objectif en R (= x range), plan = 1 R")
    for k in (0, 0.5, 0.75, 1, 1.25, 1.5, 2):
        print(line("sans objectif" if k == 0 else f"{k:g} R", *evaluate(new_york(k))))

    # Voisinage des objectifs retenus, garde-fou FIXE (valeurs de l'ancien plan) : mêmes trades, seules les sorties changent

    for name, make, ks, cmax, trail in (
        ("Asie (objectif en ATR)", asie, (0, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4), 0.0084, None),
        ("Londres (objectif en R, suiveur du plan)", londres, (0, 1.0, 1.25, 1.5, 1.75, 2.0, 2.5), 0.0429, (1.0, 1.0)),
    ):
        print(f"=== {name}, garde-fou fixe {cmax}")
        for k in ks:
            tr = bt.simulate(MK, bt.cost_guard(make(k)(MK), MK, cmax), trail=trail)
            print(line("plan" if k == 0 else f"{k:g}", tr, cmax))
