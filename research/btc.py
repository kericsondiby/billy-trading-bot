"""Tout Billy sur BTCUSD ? (20 décembre 2026) — demande de l'utilisateur : « ajouter BTCUSD », toutes les règles.

Mêmes règles que le moteur v3.5, rejouées telles quelles (calibrées sur l'or, sans retouche) sur les ticks Exness
BTCUSD agrégés en M1 (fetch_ticks.py BTCUSD 2019), coûts actuels (spread 4,48 $ pour ~46 600 $) :
  - Asie (achat 19:00 NY, objectif 0,25 ATR), Londres (cassure, 1,5 R), New York (ouverture, 1 R), protection v3.2 ;
  - scalping (retour vers l'EMA20 M1, filtre de tendance 1 h et 4 h, v3.3) ;
  - scalping agressif : research/scalp_multi_tf.py, lancé à part (SYMBOL=BTCUSD ... scalp_multi_tf.py 0.10).
Contrôle : 2019-2021 (in-sample de l'or : rien n'est recalibré ici) / 2022-2026.

Usage : SYMBOL=BTCUSD PYTHONPATH=research:. .venv/bin/python research/btc.py
"""
import numpy as np

import backtest as bt
import objectifs as ob
import scalp_combine as sc

assert bt.SYMBOL == "BTCUSD", "lancer avec SYMBOL=BTCUSD"
V32 = (0.3, 3.0, 0.6, 0.3, 0.7)


def show(lab, tr, cmax=None):
    if tr is None or len(tr) < 5:
        print(f"  {lab:<28} | pas d'avantage brut : la poche ne trade pas (garde-fou)")
        return
    si, so = (bt.stats(x) for x in bt.split(tr))
    years = (tr.t_in.iloc[-1] - tr.t_in.iloc[0]).days / 365.25
    usd = tr.pnl.sum() * bt.LOT_UNITS / years  # à 0,01 lot par trade
    print(f"  {lab:<28} | {len(tr) / years:5.0f}/an | gagnants {100 * (tr.R > 0).mean():3.0f} % | "
          f"R {si.get('R_moy', np.nan):+.3f} / {so.get('R_moy', np.nan):+.3f} | "
          f"Sharpe {si.get('Sharpe', np.nan):5.2f} / {so.get('Sharpe', np.nan):5.2f} | "
          f"{usd:+8.0f} $/an à 0,01 lot" + (f" | garde-fou {cmax:.4f} R" if cmax else ""))


if __name__ == "__main__":
    print(f"BTCUSD {ob.MK.t[0]:%Y-%m} → {ob.MK.t[-1]:%Y-%m}, R moyen et Sharpe : 2019-2021 / 2022-2026")
    show("Asie (0,25 ATR)", *ob.evaluate(ob.asie(0.25), V32))
    show("Londres (1,5 R)", *ob.evaluate(ob.londres(1.5), V32))
    show("New York (1 R)", *ob.evaluate(ob.new_york(1.0), V32))
    c = sc.c
    trend = lambda j, d: all(d * (c[j] - c[j - m]) > 0 for m in (60, 240))  # noqa: E731
    show("Scalping (v3.3)", sc.scalps(allow=trend, trail=V32))
