"""Billy trade-t-il à contre-sens ? (19 octobre 2026) — remarque de l'utilisateur : « Billy trade à contre sens et
prend des positions à des heures précises même si la tendance a changé ».

Les heures fixes sont voulues (plan §0) : l'Asie achète à 19:00 NY sans regarder la tendance (dérive de nuit), Londres
et New York prennent la 1re cassure de leur range, New York seulement dans le sens de la tendance 20 jours.
1. Suivre la tendance « du moment » (signe de la variation du prix sur les h heures avant l'ouverture de la fenêtre de
   la poche : 19:00 NY, 08:00 Londres, 10:00 NY) aurait-il fait mieux ?
   - filtre : seulement les trades dans le sens de cette tendance ;
   - Asie retournée : achat si elle monte, vente sinon ;
   - New York : à la place de la tendance 20 jours, ou les deux d'accord.
2. Les cassures prises dans les 15 premières minutes de la fenêtre (les entrées « à heure fixe ») font-elles moins
   bien que les autres ?
Plan v2.2 (objectifs, point mort, suiveur de Londres), coûts actuels, garde-fou recalibré pour chaque variante,
calibrage 2015-2021 / contrôle 2022-2026.

Usage : PYTHONPATH=research:. .venv/bin/python research/tendance.py
"""
import numpy as np
import pandas as pd

import backtest as bt
from objectifs import MK, asie, evaluate, line, londres, new_york

TRAIL = {"Asie": (0.6, 0.0, 0.0), "Londres": (0.25, 0.3, 0.7), "New York": (0.6, 0.0, 0.0)}  # v2.2
HOURS = (1, 4, 8, 24, 72)


def opening(name):
    """Minute d'ouverture de la fenêtre de la poche pour chaque jour (-1 : absente)."""
    win = (MK.lon >= 480) & (MK.lon < 13 * 60)
    out = np.full(len(MK.days), -1)
    for k in range(len(MK.days)):
        if name == "Londres":
            w = np.flatnonzero(win[MK.start[k]:MK.end[k]])
            i = MK.start[k] + w[0] if len(w) else None
        else:
            i = MK.at(k, bt.NYD(19 if name == "Asie" else 10))
        out[k] = -1 if i is None else i
    return out


def momentum(name, h):
    """Tendance du moment par jour : signe de la variation du prix sur les h heures avant l'ouverture (NaN : aucune)."""
    i = opening(name)
    mv = MK.o[i] - MK.o[MK.t.searchsorted(MK.t[i] - pd.Timedelta(hours=h))]
    return np.where((i >= 0) & (mv != 0), np.sign(mv), np.nan)


def with_trend(mk, t):
    """Copie de mk dont la tendance journalière (sens permis des cassures, NaN : pas de trade) vaut t."""
    m = object.__new__(bt.Market)
    m.__dict__.update(mk.__dict__)
    m.trend = t
    return m


def asie_suit(mom, flip):
    def make(mk):
        out = []
        for i, px, d, sl, tp, ix in asie(0.25)(mk):
            s = mom[np.searchsorted(mk.start, i, side="right") - 1]
            if s > 0 or (flip and s < 0):
                out.append((i, px, int(s), sl, tp, ix))
        return out
    return make


def londres_suit(t):
    return lambda mk: bt.london_breakout(with_trend(mk, t), tp=1.5, slf=1.0, until=13 * 60, trend=1)


def ny_suit(t):
    return lambda mk: bt.ny_orb(with_trend(mk, t), start=(9, 30), length=30, tp=1, slf=1.0, trend=1)


def early(name, make, minutes=15):
    tr, _ = evaluate(make, TRAIL[name])
    i = MK.t.searchsorted(tr.t_in)
    k = np.searchsorted(MK.start, i, side="right") - 1
    first = np.asarray((MK.t[i] - MK.t[opening(name)[k]]).total_seconds()) < 60 * minutes
    oos = (tr.t_in >= bt.OOS).to_numpy()
    R = tr.R.to_numpy()
    print(f"  {name:<9} | {100 * first.mean():3.0f} % des entrées dans les {minutes} premières minutes | R moyen "
          f"{R[first & ~oos].mean():+.3f} / {R[first & oos].mean():+.3f} | après : {R[~first & ~oos].mean():+.3f} / "
          f"{R[~first & oos].mean():+.3f}")


if __name__ == "__main__":
    print("=== 1. Tendance du moment (variation sur h heures avant l'ouverture de la fenêtre), R et Sharpe calibrage / contrôle")
    print("Asie : achat à 19:00 NY")
    print(line("plan", *evaluate(asie(0.25), TRAIL["Asie"])))
    for h in HOURS:
        m = momentum("Asie", h)
        print(line(f"filtre {h} h", *evaluate(asie_suit(m, False), TRAIL["Asie"])))
        print(line(f"retournée {h} h", *evaluate(asie_suit(m, True), TRAIL["Asie"])), flush=True)
    print("Londres : 1re cassure du range asiatique")
    print(line("plan", *evaluate(londres(1.5), TRAIL["Londres"])))
    print(line("tendance 20 j", *evaluate(londres_suit(MK.trend), TRAIL["Londres"])))
    for h in sorted(HOURS + (48, 96, 120)):  # + voisinage de 72 h, meilleur point et bord de la grille
        print(line(f"filtre {h} h", *evaluate(londres_suit(momentum("Londres", h)), TRAIL["Londres"])), flush=True)
    print("New York : cassure du range 09:30-10:00")
    print(line("plan (20 j)", *evaluate(new_york(1), TRAIL["New York"])))
    print(line("sans filtre", *evaluate(ny_suit(np.zeros(len(MK.days))), TRAIL["New York"])))
    for h in HOURS:
        m = momentum("New York", h)
        print(line(f"au lieu {h} h", *evaluate(ny_suit(m), TRAIL["New York"])))
        print(line(f"20 j et {h} h", *evaluate(ny_suit(np.where(m == MK.trend, m, np.nan)), TRAIL["New York"])), flush=True)

    print("\n=== 2. Entrées à l'ouverture de la fenêtre contre les suivantes, R moyen calibrage / contrôle")
    early("Londres", londres(1.5))
    early("New York", new_york(1))
