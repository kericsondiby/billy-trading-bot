"""Analyse des 3 poches retenues après la grille (python report.py sleeves|portfolio|robust|final).

final = règles définitives de Billy : garde-fou de coût + budget de risque à volatilité égale,
tous deux calibrés sur la période IS (2015-2021) uniquement, puis évalués IS et OOS.
"""
import itertools
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

import backtest as bt

IMG = Path(__file__).parent.parent / "docs" / "img"
TARGET_VOL = 0.10  # volatilité annuelle visée pour le portefeuille

# Paramètres "centraux" de chaque famille robuste (pas le meilleur point de la grille). Objectifs du
# 12 octobre 2026 (plan §4.8) : Asie +0,25 ATR, Londres 1,5× le range ; New York inchangé (1× le range).
SLEEVES = {
    "Asie": (bt.asian_drift, dict(entry=(19, 0), exit=(2, 0), ksl=1.0, trend=0, sunday=False, tp=0.25)),
    "Londres": (bt.london_breakout, dict(tp=1.5, slf=1.0, until=13 * 60, trend=0)),
    "New York": (bt.ny_orb, dict(start=(9, 30), length=30, tp=1.0, slf=1.0, trend=1)),
}


def yearly(tr, risk=0.01):
    g = tr.groupby(tr.t_in.dt.year)
    return pd.DataFrame({
        "trades": g.size(), "gain%": g.R.apply(lambda r: 100 * (r > 0).mean()), "R_moy": g.R.mean(),
        "rend%": g.R.apply(lambda r: 100 * (np.prod(1 + risk * r) - 1)),
    }).round(2)


def neighbourhood(mk, fn, base, axes):
    rows = []
    for combo in itertools.product(*axes.values()):
        p = dict(base, **dict(zip(axes, combo)))
        ins, oos = bt.split(bt.simulate(mk, fn(mk, **p)))
        si, so = bt.stats(ins), bt.stats(oos)
        rows.append({**{k: str(v) for k, v in zip(axes, combo)}, "IS_R": si.get("R_moy"), "IS_Sharpe": si.get("Sharpe"),
                     "OOS_R": so.get("R_moy"), "OOS_Sharpe": so.get("Sharpe")})
    return pd.DataFrame(rows).round(3)


def daily_returns(tr, risk):
    """P&L quotidien (fraction du capital) d'une poche."""
    return (risk * tr.set_index("t_out")["R"]).groupby(lambda t: t.normalize()).sum()


def frame(cols):
    df = pd.DataFrame(cols).fillna(0.0)
    df = df.reindex(pd.bdate_range(df.index[0], df.index[-1], tz="UTC"), fill_value=0.0)
    df["portefeuille"] = df.sum(axis=1)
    return df


def perf(daily):
    eq = (1 + daily).cumprod()
    return {"CAGR%": 100 * (eq.iloc[-1] ** (252 / len(daily)) - 1),
            "vol%": 100 * daily.std() * np.sqrt(252),
            "Sharpe": daily.mean() / daily.std() * np.sqrt(252),
            "DDmax%": 100 * (eq / eq.cummax() - 1).min(),
            "annees+": f"{int((daily.groupby(daily.index.year).sum() > 0).sum())}/{daily.index.year.nunique()}"}


def fmt(d):
    return {k: (round(float(v), 2) if not isinstance(v, str) else v) for k, v in d.items()}


def calibrate(base):
    """Seuils du garde-fou (50 % de l'avantage brut IS) et risque par trade (volatilités égales, IS)."""
    brut, mk = bt.modern_costs(base, 0.0, 0.0), bt.modern_costs(base)
    cmax, risk = {}, {}
    for n, (fn, p) in SLEEVES.items():
        ins, _ = bt.split(bt.simulate(brut, fn(brut, **p)))
        cmax[n] = 0.5 * ins.R.mean()
        ins, _ = bt.split(bt.simulate(mk, bt.cost_guard(fn(mk, **p), mk, cmax[n])))
        d = frame({n: daily_returns(ins, 0.01)})[n]
        risk[n] = round(0.01 * (TARGET_VOL / np.sqrt(len(SLEEVES))) / (d.std() * np.sqrt(252)), 4)
    return cmax, risk


def run(mk, cmax, risk):
    trades = {n: bt.simulate(mk, bt.cost_guard(fn(mk, **p), mk, cmax[n])) for n, (fn, p) in SLEEVES.items()}
    return trades, frame({n: daily_returns(tr, risk[n]) for n, tr in trades.items()})


def trade_stats(tr):
    R = tr.R
    hold = (tr.t_out - tr.t_in).dt.total_seconds() / 3600
    years = (tr.t_out.iloc[-1] - tr.t_in.iloc[0]).days / 365.25
    return {"trades/an": len(tr) / years, "gagnants%": 100 * (R > 0).mean(), "gain moyen R": R[R > 0].mean(),
            "perte moyenne R": R[R < 0].mean(), "PF": R[R > 0].sum() / -R[R < 0].sum(),
            "durée moy h": hold.mean(), "durée max h": hold.max(),
            **{f"sortie {k}%": 100 * v for k, v in tr.why.value_counts(normalize=True).items()}}


def monte_carlo(x, years, n=4000, block=20, seed=11):
    """Tirages de blocs de 20 jours : distribution du rendement et du drawdown sur `years` ans."""
    rng = np.random.default_rng(seed)
    starts = rng.integers(0, len(x) - block, size=(n, int(252 * years / block)))
    paths = np.stack([np.concatenate([x[s:s + block] for s in row]) for row in starts])
    eq = np.cumprod(1 + paths, axis=1)
    dd = (eq / np.maximum.accumulate(eq, axis=1) - 1).min(axis=1)
    ret = eq[:, -1] - 1
    return {"rend médian%": 100 * np.median(ret), "P(perte)%": 100 * (ret < 0).mean(),
            "DD médian%": 100 * np.median(dd), "DD p95%": 100 * np.percentile(dd, 5),
            "DD p99%": 100 * np.percentile(dd, 1)}


def chart(df_now, df_real):
    IMG.mkdir(parents=True, exist_ok=True)
    eq = (1 + df_now).cumprod() * 100
    eq_real = (1 + df_real.portefeuille).cumprod() * 100
    fig, (a1, a2) = plt.subplots(2, 1, figsize=(11, 7.5), height_ratios=[3, 1.2], sharex=True)
    colors = {"Asie": "#c0392b", "Londres": "#2471a3", "New York": "#7d3c98"}
    for c, col in colors.items():
        a1.plot(eq.index, eq[c], lw=1, color=col, alpha=0.75, label=f"Poche {c}")
    a1.plot(eq.index, eq.portefeuille, lw=2.4, color="#b8860b", label="Billy — coûts actuels")
    a1.plot(eq_real.index, eq_real, lw=1.6, color="#555", ls="--", label="Billy — spreads Exness historiques")
    a1.axvline(bt.OOS, color="#555", ls=":", lw=1)
    a1.text(bt.OOS, a1.get_ylim()[1], "  hors échantillon (2022 →)", va="top", color="#555")
    a1.set_ylabel("Capital, base 100")
    a1.set_title("Billy — XAUUSD Exness, ticks réels 2015-2026, risque calibré pour 10 % de volatilité")
    a1.legend(loc="upper left")
    a1.grid(alpha=0.3)
    dd = 100 * (eq.portefeuille / eq.portefeuille.cummax() - 1)
    a2.fill_between(dd.index, dd, 0, color="#c0392b", alpha=0.5)
    a2.set_ylabel("Drawdown % (coûts actuels)")
    a2.grid(alpha=0.3)
    fig.tight_layout()
    fig.savefig(IMG / "portefeuille.png", dpi=110)
    plt.close(fig)


if __name__ == "__main__":
    pd.set_option("display.width", 250)
    base = bt.load()
    mods = {"actuels": bt.modern_costs(base), "reels": base}
    what = sys.argv[1] if len(sys.argv) > 1 else "final"

    if what == "sleeves":
        for cost, mk in mods.items():
            for name, (fn, p) in SLEEVES.items():
                tr = bt.simulate(mk, fn(mk, **p))
                print(f"\n=== {name} — coûts {cost} — {p}\n{yearly(tr).to_string()}")
                for lab, part in zip(("IS", "OOS"), bt.split(tr)):
                    print(f"  {lab}:", fmt(bt.stats(part)))
                for d, lab in ((1, "achats"), (-1, "ventes")):
                    sub = tr[tr.d == d]
                    if len(sub):
                        print(f"  {lab}: n={len(sub)} R IS {sub[sub.t_in < bt.OOS].R.mean():+.3f}"
                              f" / OOS {sub[sub.t_in >= bt.OOS].R.mean():+.3f}")

    if what == "portfolio":  # sans garde-fou, 1 % réparti également
        for cost, mk in mods.items():
            df = frame({n: daily_returns(bt.simulate(mk, fn(mk, **p)), 0.01 / 3) for n, (fn, p) in SLEEVES.items()})
            print(f"\n=== coûts {cost} — corrélations :\n{df.drop(columns='portefeuille').corr().round(2)}")
            for lab, part in (("IS", df[df.index < bt.OOS]), ("OOS", df[df.index >= bt.OOS])):
                print(f"  {lab}:", fmt(perf(part.portefeuille)))

    if what == "robust":
        mk = mods["actuels"]
        axes = {
            "Asie": {"entry": [(18, 30), (19, 0), (20, 0)], "exit": [(1, 0), (2, 0), (3, 0)], "ksl": [0.5, 1.0]},
            "Londres": {"until": [11 * 60, 12 * 60, 13 * 60, 14 * 60], "slf": [1.0, 0.75, 0.5]},
            "New York": {"length": [15, 30, 45, 60], "tp": [0.75, 1.0, 1.5], "trend": [0, 1]},
        }
        for name, ax in axes.items():
            fn, p = SLEEVES[name]
            nb = neighbourhood(mk, fn, p, ax)
            print(f"\n=== Voisinage {name} — {len(nb)} variantes, {(nb.IS_R > 0).mean():.0%} positives IS, "
                  f"{(nb.OOS_R > 0).mean():.0%} positives OOS\n{nb.to_string(index=False)}")

    if what == "suiveur":  # stop suiveur (activation +a R, distance t R) contre le plan, coûts actuels
        mk = mods["actuels"]
        cmax, _ = calibrate(base)

        def line(tr):
            si, so = (bt.stats(x) for x in bt.split(tr))
            return si["R_moy"], so["R_moy"], si["Sharpe"], so["Sharpe"], 100 * (tr.why == "SUIVEUR").mean()

        for name, (fn, p) in SLEEVES.items():
            b = line(bt.simulate(mk, bt.cost_guard(fn(mk, **p), mk, cmax[name])))
            print(f"\n=== {name} — plan : R {b[0]:+.3f} / {b[1]:+.3f}, Sharpe {b[2]:.2f} / {b[3]:.2f} (IS / OOS)")
            for q in ([p, {**p, "tp": 0.0}] if p.get("tp") else [p]):  # New York : avec et sans objectif
                sigs = bt.cost_guard(fn(mk, **q), mk, cmax[name])
                res = []
                for a, t in itertools.product((0.5, 1.0), (0.5, 1.0, 1.5)):
                    r = line(bt.simulate(mk, sigs, trail=(a, t)))
                    res.append(r)
                    print(f"  suiveur dès +{a} R à {t} R{'' if q is p else ' (sans objectif)'} : R {r[0]:+.3f} / "
                          f"{r[1]:+.3f}, Sharpe {r[2]:.2f} / {r[3]:.2f}, sorties suiveur {r[4]:.0f} %")
                print(f"  médiane R {np.median([r[0] for r in res]):+.3f} / {np.median([r[1] for r in res]):+.3f}, "
                      f"Sharpe {np.median([r[2] for r in res]):.2f} / {np.median([r[3] for r in res]):.2f} ; "
                      f"meilleures que le plan sur les 2 périodes : {sum(r[0] > b[0] and r[1] > b[1] for r in res)}/6")

    if what == "final":
        cmax, risk = calibrate(base)
        print("garde-fou : coût max par trade (R) :", {n: round(v, 4) for n, v in cmax.items()})
        print("risque par trade :", {n: f"{100 * r:.2f}%" for n, r in risk.items()})
        out = {}
        for cost, mk in mods.items():
            trades, df = run(mk, cmax, risk)
            out[cost] = df
            print(f"\n=== BILLY — coûts {cost}")
            for lab, part in (("IS", df[df.index < bt.OOS]), ("OOS", df[df.index >= bt.OOS]), ("TOTAL", df)):
                print(f"  {lab}:", fmt(perf(part.portefeuille)))
            print("  rendement annuel % :\n", (100 * df.groupby(df.index.year).sum()).round(1).T.to_string())
            print("  pire jour %:", round(100 * df.portefeuille.min(), 2), "| pire mois %:",
                  round(100 * df.portefeuille.groupby([df.index.year, df.index.month]).sum().min(), 2))
            print("  corrélations :", df.drop(columns="portefeuille").corr().round(2).values.tolist())
            for n, tr in trades.items():
                print(f"  {n}:", fmt(trade_stats(tr)))
        x = out["actuels"].portefeuille.to_numpy()
        for years in (1, 3):
            print(f"\nMonte-Carlo {years} an(s) (coûts actuels):", fmt(monte_carlo(x, years)))
        for slip in (0.10, 0.20):  # slippage par exécution, en $ à 4 300 $
            _, df = run(bt.modern_costs(base, bt.MODERN_SPREAD, slip / 4300), cmax, risk)
            print(f"sensibilité slippage {slip:.2f} $/exécution :", fmt(perf(df.portefeuille)))
        chart(out["actuels"], out["reels"])
        print("graphique :", IMG / "portefeuille.png")
