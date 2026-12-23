"""Scalping agressif multi-unités de temps (20 décembre 2026) — demande de l'utilisateur : « analyse dans les petits
time frames 1, 2, 3, 5, 10, 15 min ; dès qu'il y a un changement de tendance, utiliser la direction pour vendre ou
acheter », sortie dès +0,10 $ (0,01 lot).

Tendance d'une unité de n minutes à la minute terminée j : signe de c[j] - c[j-n] (la dernière bougie de n min).
Sens commun : les six unités d'accord (sinon aucun). Changement de tendance : le sens commun devient non nul et
différent du dernier sens commun. Entrée au marché à la minute suivante, 07:00-20:00 UTC, spread ≤ 0,30 $, historique
sans trou sur 15 min. Objectif côté serveur à +0,10 $/oz, une position à la fois. Sorties testées :
  - « sans stop » : on attend l'objectif, quoi qu'il arrive ;
  - « retournement » : au changement de tendance suivant (sens opposé), on ferme et on prend le nouveau sens ;
  - « stop 20 $ » : stop de secours, pour comparaison.

Usage : PYTHONPATH=research:. .venv/bin/python research/scalp_multi_tf.py
"""
import numpy as np
import pandas as pd

import backtest as bt

from scalp_agressif import GAIN, OZ, first, mk, ok, ruin, t

TFS = (1, 2, 3, 5, 10, 15)
STOP = 20 / OZ  # stop de secours : 20 $ de perte à 0,01 lot
c = mk.c
sg = np.array([np.sign(c - np.concatenate([np.full(n, np.nan), c[:-n]])) for n in TFS])
cons = np.where((sg == sg[0]).all(0) & (sg[0] != 0), sg[0], 0)
cont = np.zeros(len(t), bool)
cont[15:] = (t[15:] - t[:-15]).to_numpy() == np.timedelta64(15, "m")
nz = np.flatnonzero(cons)
prev = np.concatenate([[0], cons[nz][:-1]])
E = nz[cons[nz] != prev]  # minutes de changement de tendance
ED = cons[E]


def run(mode: str, gain: float = GAIN) -> pd.DataFrame:
    rows, e, N = [], 0, len(t) - 2
    while e < len(E) and E[e] < N:
        j, d = E[e], ED[e]
        if not (ok[j] and cont[j]):
            e += 1
            continue
        i = j + 1
        entry = mk.ao[i] + mk.slip[i] if d > 0 else mk.o[i] - mk.slip[i]
        x = first(mk.h, i, lambda a: a >= entry + gain) if d > 0 else first(mk.al, i, lambda a: a <= entry - gain)
        y, why = None, "TP"
        if mode == "retournement":  # prochain changement de tendance (forcément dans l'autre sens)
            nxt = e + 1 + np.searchsorted(E[e + 1:], i)
            y = E[nxt] + 1 if nxt < len(E) and E[nxt] + 1 < len(t) else None
        elif mode == "stop 20 $":
            y = first(mk.l, i, lambda a: a <= entry - STOP) if d > 0 else first(mk.ah, i, lambda a: a >= entry + STOP)
        if x is None and y is None:
            break  # jamais sortie avant la fin des données
        if y is not None and (x is None or y <= x):
            if mode == "retournement":
                out = mk.o[y] - mk.slip[y] if d > 0 else mk.ao[y] + mk.slip[y]
            else:
                out = entry - d * STOP - d * mk.slip[y]
            pnl, k, why = d * (out - entry) * OZ, y, "RET" if mode == "retournement" else "SL"
        else:
            pnl, k = gain * OZ, x
        lo = mk.l[i:k + 1].min() if d > 0 else mk.ah[i:k + 1].max()
        rows.append((t[i], t[k], d, pnl, max(d * (entry - lo), 0) * OZ, why))
        # suivant : un retournement s'enchaîne sur son propre signal (la minute E[nxt]) ; sinon premier signal après la sortie
        e = e + 1 + np.searchsorted(E[e + 1:], k - 1 if why == "RET" else k)
    tr = pd.DataFrame(rows, columns=["t_in", "t_out", "d", "pnl", "mae", "why"])
    tr["dur_h"] = (tr.t_out - tr.t_in).dt.total_seconds() / 3600
    return tr


if __name__ == "__main__":
    print(f"{len(E)} changements de tendance ({len(E) / (len(mk.days)):.0f} par jour de cotation)")
    import sys
    gains = [float(g) / OZ for g in sys.argv[1:]] or [GAIN]  # argument : gain en $ à 0,01 lot  # objectifs en $ (20/12 : 1, 2, 3 à la demande de l'utilisateur)
    for gain, mode in [(g, m) for g in gains for m in ("retournement", "stop 20 $", "sans stop")]:
        tr = run(mode, gain)
        mode = f"{bt.SYMBOL} objectif {gain * OZ:g} $, {mode}"
        years = (tr.t_in.iloc[-1] - tr.t_in.iloc[0]).days / 365.25
        print(f"\n== {mode} : {len(tr)} trades sur {years:.1f} ans ({len(tr) / years / 250:.0f} par jour), "
              f"gain total {tr.pnl.sum():.0f} $ ({tr.pnl.sum() / years:.0f} $/an à 0,01 lot), "
              f"{(tr.pnl > 0).mean():.1%} gagnants, gain moyen {tr.pnl[tr.pnl > 0].mean():.2f} $, "
              f"perte moyenne {tr.pnl[tr.pnl <= 0].mean():.2f} $")
        print(f"   pire perte latente {tr.mae.max():.0f} $ le {tr.loc[tr.mae.idxmax(), 't_in']:%Y-%m-%d}, "
              f"durée max {tr.dur_h.max():.0f} h ; ruine sur 12 mois : " + ", ".join(
                  f"{cap:g} $ → {b}/{n}" for cap in (100, 500, 1000, 5000) for b, n in [ruin(tr, cap)]))
        print(tr.groupby(tr.t_in.dt.year).agg(n=("pnl", "size"), gain=("pnl", "sum"),
                                              pire_mae=("mae", "max")).round(0).T.to_string())
