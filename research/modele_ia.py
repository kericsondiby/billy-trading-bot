"""Un modèle d'IA peut-il améliorer Billy ? (28 octobre 2026) — demande de l'utilisateur, « en faisant des
recherches avancées » et en s'inspirant des skills de day trading (dépôt dan-ai-lab/day-trader-fr, adaptation de
Jakeschincariol/day-trader-skill).

Partie A : meta-labeling (López de Prado). Les règles du plan v2.2 gardent la décision de direction ; un 2e modèle
apprend, à partir de ce qui est connu à l'entrée, s'il faut PRENDRE le trade. Caractéristiques sans regard vers
l'avenir (minutes < i), étiquette = trade gagnant (R > 0). Modèles : régression logistique et gradient boosting
(HistGradientBoosting, peu profond). Deux validations :
  1. séparation stricte : apprentissage 2015-2021, part des trades gardés choisie par validation croisée
     temporelle DANS 2015-2021, puis un seul test sur 2022-2026 ;
  2. walk-forward : chaque année de 2018 à 2026 prédite par un modèle appris sur les années précédentes.
  Témoin : filtre au hasard gardant la même part de trades (1 000 tirages) : l'amélioration n'est retenue que si
  elle dépasse 95 % des tirages.
Partie B : règles d'entrée et de sortie des skills (trader-entry, trader-exit), sur Londres et New York :
  - entrée à la CLÔTURE d'une bougie au-delà du range (M1 ou M5) au lieu du premier contact ;
  - clôture au-delà d'une marge de 0,05 ou 0,10 ATR (filtre des fausses cassures) ;
  - stop au milieu du range et objectif à 2 R (réglage par défaut de trader-exit).
  Garde-fou de coût recalibré pour chaque variante (plan §5.5), suiveur / point mort du plan v2.2.
Coûts actuels (Pro), calibrage 2015-2021 / contrôle 2022-2026.

Usage : PYTHONPATH=research:. .venv/bin/python research/modele_ia.py
"""
import sys
import warnings

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

import backtest as bt
from objectifs import MK, asie, evaluate, line, londres, new_york

warnings.filterwarnings("ignore")
TRAIL = {"Asie": (0.6, 0.0, 0.0), "Londres": (0.25, 0.3, 0.7), "New York": (0.6, 0.0, 0.0)}  # v2.2
CMAX = {"Asie": 0.0079, "Londres": 0.0216, "New York": 0.0297}  # garde-fous du moteur
PLAN = {"Asie": asie(0.25), "Londres": londres(1.5), "New York": new_york(1.0)}
RNG = np.random.default_rng(19)

# ─── Partie A : trades du plan et caractéristiques à l'entrée ─────────────────

mk = MK
c, h, l = mk.c, mk.h, mk.l
dclose = mk.dclose
sma20 = pd.Series(dclose).rolling(20).mean().to_numpy()
dh, dl = np.maximum.reduceat(h, mk.start), np.minimum.reduceat(l, mk.start)
d1 = np.abs(np.diff(c, prepend=c[0]))


def plan_trades() -> pd.DataFrame:
    out = []
    for name, make in PLAN.items():
        tr = bt.simulate(mk, bt.cost_guard(make(mk), mk, CMAX[name]), trail=TRAIL[name])
        tr["sleeve"] = name
        out.append(tr)
    tr = pd.concat(out).sort_values("t_in").reset_index(drop=True)
    tr["i"] = mk.t.searchsorted(tr.t_in)
    return tr


def features(tr: pd.DataFrame) -> pd.DataFrame:
    i = tr.i.to_numpy()
    p = i - 1  # dernière minute terminée avant l'entrée
    k = np.searchsorted(mk.start, i, side="right") - 1
    atr, d = mk.atr[k], tr.d.to_numpy()
    f = pd.DataFrame({
        "asie": (tr.sleeve == "Asie").astype(int), "londres": (tr.sleeve == "Londres").astype(int),
        "sens": d, "atr_rel": atr / c[p], "stop_atr": tr.sl.to_numpy() / atr, "lundi": (mk.wd[k] == 0) | (mk.wd[k] == 1),
        "jour": mk.wd[k], "cout_R": (mk.sp[i] + 2 * mk.slip[i]) / tr.sl.to_numpy(),
        "veille": d * (dclose[k - 1] - dclose[k - 2]) / atr,
        "sma20": d * (dclose[k - 1] - sma20[k - 1]) / atr,
        "pos_veille": (c[p] - dl[k - 1]) / np.maximum(dh[k - 1] - dl[k - 1], 1e-9),
        "seance": (c[p] - c[mk.start[k]]) * d / atr,
    })
    for m in (60, 240, 1440, 7200):
        f[f"ret_{m}"] = d * (c[p] - c[np.maximum(p - m, 0)]) / atr
    f["vol60"] = np.array([d1[x - 60:x].mean() for x in p]) / atr * 100
    # forme récente de la poche : R moyen de ses 5 derniers trades clos avant l'entrée
    rec = np.full(len(tr), 0.0)
    for name in PLAN:
        idx = np.flatnonzero(tr.sleeve.to_numpy() == name)
        sub = tr.iloc[idx]
        for t_in, j in zip(sub.t_in, idx):
            past = sub[sub.t_out < t_in].R.tail(5)
            rec[j] = past.mean() if len(past) else 0.0
    f["forme5"] = rec
    return f.astype(float).fillna(0.0)  # SMA20 absente sur les premiers jours de 2015


def models():
    return {
        "logistique": make_pipeline(StandardScaler(), LogisticRegression(C=0.1, max_iter=500)),
        "boosting": HistGradientBoostingClassifier(max_depth=3, learning_rate=0.04, max_iter=150,
                                                   min_samples_leaf=80, l2_regularization=1.0),
    }


def keep_mask(score: np.ndarray, q: float) -> np.ndarray:
    return score >= np.quantile(score, 1 - q)


def port(tr):
    s = bt.stats(tr)
    return s.get("R_moy", np.nan), s.get("Sharpe", np.nan), len(tr)


def random_rank(tr_test: pd.DataFrame, q: float, real_sharpe: float, n=1000) -> float:
    """Part des filtres au hasard (même part q gardée) qui font MOINS bien que le modèle, en Sharpe."""
    vals = []
    for _ in range(n):
        m = RNG.random(len(tr_test)) < q
        vals.append(bt.stats(tr_test[m]).get("Sharpe", np.nan))
    return float(np.mean(np.array(vals) < real_sharpe))


def cv_keep(model_fn, X, y, years, qs=(0.5, 0.6, 0.7, 0.8, 0.9, 1.0)):
    """Part gardée choisie par validation temporelle dans l'échantillon d'apprentissage (années 2018-2021,
    chacune prédite par les années précédentes) : celle qui maximise le R moyen des trades gardés."""
    best, scores = 1.0, {}
    R = y["R"].to_numpy()
    for q in qs:
        gained = []
        for yr in range(2018, 2022):
            a, b = years < yr, years == yr
            if b.sum() < 20:
                continue
            m = model_fn().fit(X[a], (R[a] > 0).astype(int))
            s = m.predict_proba(X[b])[:, 1]
            gained.append(R[b][keep_mask(s, q)].mean() if q < 1 else R[b].mean())
        scores[q] = np.mean(gained)
    best = max(scores, key=scores.get)
    return best, scores


PARTS = sys.argv[1:] or ["A", "A3", "A4", "B"]  # parties à lancer

if __name__ == "__main__" and ("A" in PARTS or "A3" in PARTS or "A4" in PARTS):
    tr = plan_trades()
    X = features(tr)
    years = tr.t_in.dt.year.to_numpy()
    y = (tr.R > 0).astype(int).to_numpy()
    ins, oos = years < 2022, years >= 2022

if __name__ == "__main__" and "A" in PARTS:
    print(f"=== A. Meta-labeling sur {len(tr)} trades du plan v2.2 ({ins.sum()} en 2015-2021, {oos.sum()} en 2022-2026)")
    print(f"  gagnants : {100 * y.mean():.0f} % ; plan sans filtre 2022-2026 : R {port(tr[oos])[0]:+.3f}, Sharpe {port(tr[oos])[1]:.2f}")
    for name in models():
        q, scores = cv_keep(lambda: models()[name], X.to_numpy(), tr, years)
        m = models()[name].fit(X.to_numpy()[ins], y[ins])
        s = m.predict_proba(X.to_numpy()[oos])[:, 1]
        auc = roc_auc_score(y[oos], s)
        test = tr[oos].reset_index(drop=True)
        kept = test[keep_mask(s, q)] if q < 1 else test
        r, sh, n = port(kept)
        rank = random_rank(test, q, sh) if q < 1 else float("nan")
        print(f"  {name:>10} | AUC 2022-2026 {auc:.3f} | part gardée (choisie en 2015-2021) {q:.0%} "
              f"[CV : {', '.join(f'{k:.0%} {v:+.3f}' for k, v in scores.items())}]")
        print(f"  {'':>10} | 2022-2026 filtré : {n} trades, R {r:+.3f}, Sharpe {sh:.2f} | meilleur que "
              f"{100 * rank:.0f} % des filtres au hasard")
        for sl in PLAN:
            ms = (test.sleeve == sl).to_numpy()
            sub_s, sub = s[ms], test[ms]
            if q < 1:
                kk = sub[keep_mask(sub_s, q)]
                print(f"  {'':>10} |   {sl:<9} sans filtre R {sub.R.mean():+.3f} ({len(sub)}) -> filtré R {kk.R.mean():+.3f} ({len(kk)})")

    print("\n=== A2. Walk-forward : chaque année prédite par les années précédentes (part gardée 70 %)")
    for name in models():
        rows = []
        for yr in range(2018, 2027):
            a, b = years < yr, years == yr
            if b.sum() < 20:
                continue
            m = models()[name].fit(X.to_numpy()[a], y[a])
            s = m.predict_proba(X.to_numpy()[b])[:, 1]
            t = tr[b].reset_index(drop=True)
            rows.append((yr, t.R.mean(), t[keep_mask(s, 0.7)].R.mean()))
        better = sum(r[2] > r[1] for r in rows)
        print(f"  {name:>10} | années où le filtre améliore le R moyen : {better}/{len(rows)} | "
              + " ".join(f"{yr}:{a:+.2f}→{b:+.2f}" for yr, a, b in rows))
    lr = models()["logistique"].fit(X.to_numpy()[ins], y[ins])
    coef = pd.Series(lr[-1].coef_[0], index=X.columns).sort_values()
    print("  coefficients de la logistique (2015-2021, normalisés) : "
          + ", ".join(f"{k} {v:+.2f}" for k, v in coef.items()))

if __name__ == "__main__" and "A3" in PARTS:
    # Un trade « gagnant » de l'Asie gagne souvent quelques centimes (sortie à l'heure) : la classe R > 0 ne dit pas
    # combien. Ici le modèle prédit le R lui-même, et on garde les 70 % de trades au R prédit le plus haut.
    print("\n=== A3. Boosting qui prédit le R (régression), part gardée 70 %")
    Xn, R = X.to_numpy(), tr.R.to_numpy()
    reg = lambda: HistGradientBoostingRegressor(max_depth=3, learning_rate=0.04, max_iter=150, min_samples_leaf=80,
                                                l2_regularization=1.0, loss="absolute_error")
    rows = []
    for yr in range(2018, 2027):
        a, b = years < yr, years == yr
        s = reg().fit(Xn[a], R[a]).predict(Xn[b])
        rows.append((yr, R[b].mean(), R[b][keep_mask(s, 0.7)].mean()))
    print(f"  walk-forward, années améliorées {sum(x[2] > x[1] for x in rows)}/{len(rows)} | "
          + " ".join(f"{yr}:{u:+.2f}→{v:+.2f}" for yr, u, v in rows))
    s = reg().fit(Xn[ins], R[ins]).predict(Xn[oos])
    test = tr[oos].reset_index(drop=True)
    kept = test[keep_mask(s, 0.7)]
    rr, sh, n = port(kept)
    print(f"  2015-2021 → 2022-2026 : {n} trades, R {rr:+.3f}, Sharpe {sh:.2f} (plan : R {port(test)[0]:+.3f}, "
          f"Sharpe {port(test)[1]:.2f}) | meilleur que {100 * random_rank(test, 0.7, sh):.0f} % des filtres au hasard")


if __name__ == "__main__" and "A4" in PARTS:
    # Question de l'utilisateur : « peut-on combiner les deux modèles + hasard ». Ensemble = moyenne des rangs
    # des trois modèles (logistique, boosting, régression du R) ; hasard = ce que donne en moyenne un filtre tiré
    # au sort (il ne prédit rien : sa seule action est de retirer des trades).
    print("\n=== A4. Ensemble des modèles, et filtre au hasard")
    Xn, R = X.to_numpy(), tr.R.to_numpy()

    def ens(a, b):
        ranks = []
        for m in models().values():
            ranks.append(pd.Series(m.fit(Xn[a], y[a]).predict_proba(Xn[b])[:, 1]).rank(pct=True).to_numpy())
        reg = HistGradientBoostingRegressor(max_depth=3, learning_rate=0.04, max_iter=150, min_samples_leaf=80,
                                            l2_regularization=1.0, loss="absolute_error")
        ranks.append(pd.Series(reg.fit(Xn[a], R[a]).predict(Xn[b])).rank(pct=True).to_numpy())
        return np.mean(ranks, axis=0)

    test = tr[oos].reset_index(drop=True)
    s = ens(ins, oos)
    print(f"  plan sans filtre 2022-2026 : {len(test)} trades, R {port(test)[0]:+.3f}, Sharpe {port(test)[1]:.2f}, "
          f"total {test.R.sum():+.0f} R")
    for q in (0.5, 0.7, 0.9):
        kept = test[keep_mask(s, q)]
        rr, sh, n = port(kept)
        rand = [bt.stats(test[RNG.random(len(test)) < q]) for _ in range(300)]
        print(f"  garde {q:.0%} | ensemble : {n} trades, R {rr:+.3f}, Sharpe {sh:.2f}, total {kept.R.sum():+.0f} R | "
              f"hasard (moyenne de 300 tirages) : R {np.mean([x['R_moy'] for x in rand]):+.3f}, "
              f"Sharpe {np.mean([x['Sharpe'] for x in rand]):.2f}, total {q * test.R.sum():+.0f} R | "
              f"ensemble meilleur que {100 * random_rank(test, q, sh, 300):.0f} % des tirages")
    rows = []
    for yr in range(2018, 2027):
        a, b = years < yr, years == yr
        sc = ens(a, b)
        rows.append((yr, R[b].mean(), R[b][keep_mask(sc, 0.7)].mean()))
    print(f"  walk-forward (garde 70 %), années améliorées {sum(x[2] > x[1] for x in rows)}/{len(rows)} | "
          + " ".join(f"{yr}:{u:+.2f}→{v:+.2f}" for yr, u, v in rows))


# ─── Partie B : règles des skills de day trading ──────────────────────────────

def breakout_close(name, mode="touch", tf=1, buf=0.0, stop="range", tgt=None):
    """Signaux de cassure de Londres ou de New York.
    mode="touch" : 1er contact (plan) ; "close" : 1re bougie de tf minutes terminée qui clôture au-delà du range
    (+ buf × ATR), entrée au marché à la minute suivante. stop="range" : de l'autre côté ; "mid" : milieu du range.
    tgt : objectif en R (None : celui du plan, 1,5 / 1 × le range)."""
    tp_mult = 1.5 if name == "Londres" else 1.0

    def make(m):
        if mode == "touch" and stop == "range" and tgt is None:
            return PLAN[name](m)
        out = []
        for k in range(len(m.days)):
            a, b = m.start[k], m.end[k]
            ix = m.at(k, bt.CLOSE)
            if ix is None or not m.atr[k] > 0:
                continue
            if name == "Londres":
                lon = m.lon[a:b]
                r = a + np.flatnonzero(lon < 480)
                w = a + np.flatnonzero((lon >= 480) & (lon < 13 * 60))
                allow = 0
                if len(r) < 240:
                    continue
            else:
                nyd = m.nyd[a:b]
                i0, i1 = a + np.searchsorted(nyd, bt.NYD(9, 30)), a + np.searchsorted(nyd, bt.NYD(10))
                iu = a + np.searchsorted(nyd, bt.NYD(12))
                if i1 - i0 < 18:
                    continue
                r, w, allow = np.arange(i0, i1), np.arange(i1, iu), m.trend[k]
            hi, lo = m.h[r].max(), m.l[r].min()
            rng = hi - lo
            if rng <= 0 or rng > m.atr[k]:
                continue
            w = w[w < ix - 1]
            if mode == "touch":
                up, dn = w[m.h[w] >= hi], w[m.l[w] <= lo]
            else:
                ends = w[(m.t[w].minute.to_numpy() % tf) == tf - 1] if tf > 1 else w
                b_ = buf * m.atr[k]
                up, dn = ends[m.c[ends] > hi + b_], ends[m.c[ends] < lo - b_]
            iu_ = up[0] if len(up) and allow >= 0 else None
            idn = dn[0] if len(dn) and allow <= 0 else None
            if iu_ is not None and (idn is None or iu_ < idn):
                j, d = iu_, 1
            elif idn is not None and (iu_ is None or idn < iu_):
                j, d = idn, -1
            else:
                continue
            if mode == "touch":
                entry = max(hi, m.o[j]) + m.sp[j] + m.slip[j] if d > 0 else min(lo, m.o[j]) - m.slip[j]
                i, px = j, entry
            else:
                i = j + 1
                entry = m.ao[i] + m.slip[i] if d > 0 else m.o[i] - m.slip[i]
                px = np.nan
            level = (lo if d > 0 else hi) if stop == "range" else (hi + lo) / 2
            sl = d * (entry - level) + (m.sp[i] if d < 0 else 0.0)
            if sl <= 0:
                continue
            tp = tgt * sl if tgt else tp_mult * rng
            out.append((i, px, d, sl, tp, ix))
        return out
    return make


def part_b():
    print("\n=== B. Règles des skills (trader-entry / trader-exit) sur les cassures, suiveur v2.2, garde-fou recalibré")
    variants = [
        ("plan (contact)", dict()),
        ("clôture M1", dict(mode="close", tf=1)),
        ("clôture M5", dict(mode="close", tf=5)),
        ("clôture M5 +0,05 ATR", dict(mode="close", tf=5, buf=0.05)),
        ("clôture M5 +0,10 ATR", dict(mode="close", tf=5, buf=0.10)),
        ("contact, stop milieu, 2 R", dict(stop="mid", tgt=2.0)),
        ("clôture M5, stop milieu, 2 R", dict(mode="close", tf=5, stop="mid", tgt=2.0)),
    ]
    for name in ("Londres", "New York"):
        print(f"  --- {name} (R moyen et Sharpe : 2015-2021 / 2022-2026)")
        for lab, kw in variants:
            tr, cmax = evaluate(breakout_close(name, **kw), TRAIL[name])
            if tr is not None and len(tr) < 20:
                print(f"  {lab:>16} | {len(tr)} trades en 11 ans : trop peu")
                continue
            print(line(lab, tr, cmax))


if __name__ == "__main__" and "B" in PARTS:
    part_b()
