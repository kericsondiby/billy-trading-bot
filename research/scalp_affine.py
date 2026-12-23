"""Scalping affiné (14 novembre 2026) — demande de l'utilisateur : « une stratégie de scalping plus affinée », avec la
méthode du skill day-trader (rejouer la règle sur tout l'historique, verdict contre le seuil de rentabilité, refus des
stops que le spread mange, perte maximale par trade).

Tous les signaux bruts du moteur (écart à l'EMA20 M1 > 2 ATR M1, toutes heures, spread ≤ 0,30 $, historique sans trou)
sont rejoués UN PAR UN (sans exclusion mutuelle) pour chaque réglage de sortie, dans les deux sens (retour vers la
moyenne et impulsion). On filtre ensuite, puis on applique « une position à la fois » et les plafonds du jour.
Les filtres sont choisis sur 2015-2021 seulement ; 2022-2026 sert de contrôle. Coûts actuels (objectifs.MK).

Usage : PYTHONPATH=research:. .venv/bin/python research/scalp_affine.py
"""
import pickle
import time
from pathlib import Path

import numpy as np
import pandas as pd

import backtest as bt
from scalp_combine import atr1, c, cont, dev, hour, kday, mk

CACHE = Path(__file__).parent / "results" / "scalp_affine.pkl"
V32 = (0.3, 3.0, 0.6, 0.3, 0.7)
K0, HOLD, MAX_DAY, STOP_R = 2.0, 60, 20, -4.0
EXITS = [(sl, tp, tr) for sl in (2.0, 3.0, 4.0) for tp in (1.0, 2.0) for tr in ("v32", "sans")]


def lag(a, n):
    return np.concatenate([np.full(n, np.nan), a[:-n]])


def build() -> pd.DataFrame:
    """Un signal par ligne : caractéristiques connues à la minute j, et R de chaque réglage de sortie."""
    sig = (np.abs(dev) > K0) & (mk.sp <= 0.30) & cont & (atr1 > 0)
    J = np.flatnonzero(sig[:-HOLD - 2])
    med = pd.Series(atr1).rolling(1440, min_periods=600).median().to_numpy()  # ATR M1 médian des dernières 24 h
    f = pd.DataFrame({
        "j": J, "t": mk.t[J], "k": kday[J], "h": hour[J], "wd": mk.t[J].weekday, "dev": dev[J], "atr": atr1[J],
        "cost": (mk.sp[J] + 2 * mk.slip[J]) / atr1[J],  # coût aller-retour en ATR M1 (÷ SL = en R)
        "vol": atr1[J] / med[J],
        "m1": np.sign(c[J] - lag(c, 60)[J]), "m4": np.sign(c[J] - lag(c, 240)[J]),
        "run": dev[J] - lag(dev, 1)[J],  # l'écart grandit encore (même signe que dev) ou se referme déjà
    })
    side = np.where(f.dev < 0, 1, -1)  # retour vers la moyenne
    f["d"] = side
    t0 = time.time()
    for sl, tp, tr in EXITS:
        for flip in (False, True):
            d = -side if flip else side
            sigs = [(j + 1, np.nan, dd, sl * atr1[j], tp * sl * atr1[j], j + 1 + HOLD) for j, dd in zip(J, d)]
            out = bt.simulate(mk, sigs, trail=V32 if tr == "v32" else None)
            assert len(out) == len(f)
            key = f"{'imp' if flip else 'rev'}_{sl:g}_{tp:g}_{tr}"
            f["R_" + key] = out.R.to_numpy()
            f["o_" + key] = mk.t.searchsorted(out.t_out)
            print(f"  simulé {key} [{time.time() - t0:.0f} s]", flush=True)
    return f


def take(f: pd.DataFrame, key: str, mask=None, caps=True) -> pd.DataFrame:
    """Une position à la fois + plafonds du jour, sur les signaux gardés par `mask`."""
    g = f if mask is None else f[mask]
    keep, busy, cur, n, r = [], -1, -1, 0, 0.0
    for j, k, R, o in zip(g.j.to_numpy(), g.k.to_numpy(), g["R_" + key].to_numpy(), g["o_" + key].to_numpy()):
        if k != cur:
            cur, n, r = k, 0, 0.0
        ok = j + 1 >= busy and (not caps or (n < MAX_DAY and r > STOP_R))
        keep.append(ok)
        if ok:
            busy, n, r = o, n + 1, r + R
    out = g[np.array(keep, bool)]
    return out.assign(R=out["R_" + key])


def cell(x):
    if len(x) < 30:
        return f"{'n=' + str(len(x)):>26}"
    R = x.R.to_numpy()
    return f"{len(x):6d} tr {100 * (R > 0).mean():3.0f} % R {R.mean():+.3f} t {R.mean() / R.std() * np.sqrt(len(R)):+5.1f}"


def line(lab, x):
    a, b = x[x.t < bt.OOS], x[x.t >= bt.OOS]
    return f"  {lab:<44} | {cell(a)} | {cell(b)}"


def cut(title, tr, col, bins=None, labels=None):
    print(f"\n--- {title}")
    g = tr[col] if bins is None else pd.cut(tr[col], bins)
    for v, x in tr.groupby(g, observed=True):
        print(line(str(v) if labels is None else labels.get(v, str(v)), x))


if __name__ == "__main__":
    if CACHE.exists():
        f = pickle.loads(CACHE.read_bytes())
    else:
        f = build()
        CACHE.write_bytes(pickle.dumps(f))
    f["adev"] = f.dev.abs()
    print(f"{len(f)} signaux bruts (écart > {K0} ATR M1), {f.t.min():%Y-%m} -> {f.t.max():%Y-%m}")
    print("Colonnes : 2015-2021 | 2022-2026 ; tr = trades, % gagnants, R moyen par trade après coûts, t de Student")

    day = (f.h >= 7) & (f.h < 20)
    k25 = f.adev > 2.5
    v33 = (f.d == f.m1) & (f.d == f.m4)
    B = "rev_3_2_v32"
    print("\n=== 1. Références (réglage du moteur : stop 3 ATR, objectif 2 R, protection v3.2)")
    print(line("v3.2 : 07-20 h, écart > 2,5", take(f, B, day & k25)))
    print(line("v3.3 : + tendance 1 h et 4 h (EN PROD)", take(f, B, day & k25 & v33)))
    base = take(f, B, day & k25 & v33)
    print(f"  coût moyen aller-retour v3.3 : {base.cost.mean() / 3:.3f} R par trade ; R brut ≈ {base.R.mean() + base.cost.mean() / 3:+.3f}")

    print("\n=== 2. Où la v3.3 gagne et perd (découpes d'un seul facteur ; choisir sur 2015-2021, contrôler sur 2022-2026)")
    allh = take(f, B, k25 & v33, caps=False)
    cut("heure d'entrée UTC (toutes heures)", allh, "h")
    cut("taille de l'écart (ATR M1)", base, "adev", [2.5, 3, 3.5, 4, 5, 99])
    cut("coût aller-retour / stop (en R)", base.assign(cr=base.cost / 3), "cr", [0, 0.04, 0.06, 0.08, 0.12, 9])
    cut("volatilité : ATR M1 / médiane 24 h", base, "vol", [0, 0.8, 1.2, 1.8, 2.5, 99])
    cut("jour de la semaine (0 = lundi)", base, "wd")
    cut("sens (1 = achat)", base, "d")
    cut("l'écart grandit encore (True) ou se referme", base.assign(g=np.sign(base.run) == np.sign(base.dev)), "g")

    print("\n=== 3. Réglages de sortie, retour vers la moyenne (07-20 h, tendance 1 h et 4 h)")
    for k in (2.5, 3.0, 3.5, 4.0):
        for sl, tp, tr in EXITS:
            print(line(f"écart > {k:g} | stop {sl:g} ATR, objectif {tp:g} R, {tr}",
                       take(f, f"rev_{sl:g}_{tp:g}_{tr}", day & (f.adev > k) & v33)))

    print("\n=== 4. Impulsion (entrée dans le sens de l'écart), 07-20 h")
    for lab, m in (("toutes", day), ("avec tendance 1 h et 4 h", day & (-f.d == f.m1) & (-f.d == f.m4)),
                   ("volatilité ≥ 1,8 × médiane", day & (f.vol >= 1.8))):
        for k in (2.5, 3.5):
            for sl, tp, tr in ((2.0, 2.0, "v32"), (3.0, 2.0, "v32"), (3.0, 1.0, "sans"), (4.0, 1.0, "sans")):
                print(line(f"{lab}, écart > {k:g} | {sl:g} ATR, {tp:g} R, {tr}",
                           take(f, f"imp_{sl:g}_{tp:g}_{tr}", m & (f.adev > k))))
    print("FIN")
