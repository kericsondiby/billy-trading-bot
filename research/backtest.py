"""Backtests des familles de stratégies candidates pour Billy (XAUUSD Exness, positions < 24 h).

Conventions (toutes vérifiables dans le code ci-dessous) :
- Données : ticks Exness réels agrégés en M1 (bid + ask), cf. fetch_ticks.py.
- Achat au ask, vente au bid (spread réel de la minute), + SLIP $/oz par exécution au marché ou stop.
  Variante modern_costs() : spread et slippage ramenés au niveau Exness Pro 2025-26, en % du prix,
  pour juger l'avantage d'une stratégie dans les conditions de coût où Billy tradera réellement.
  Les TP sont des ordres limites : pas de slippage.
- Journée de trading = 17:00 -> 17:00 New York (coupure quotidienne Exness). Heures DST-aware.
- Toutes les positions sont fermées au plus tard à 16:30 New York, 30 min avant la coupure :
  durée max ~21 h 30 (< 24 h), jamais de swap, jamais de gap de réouverture, pas de HMR de clôture.
- SL et TP touchés dans la même minute -> on compte le SL (hypothèse pessimiste).
- In-sample : 2015-08 -> 2021-12. Out-of-sample : 2022-01 -> fin des données.

Usage : python backtest.py grid | diag
"""
import itertools
import os
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).parent
SLIP = 0.05  # $/oz par exécution non limite
# Symbole étudié (SYMBOL=BTCUSD : étude du 20/12/2026, demande de l'utilisateur) ; 0,01 lot = 1 oz d'or ou 0,01 BTC
SYMBOL = os.getenv("SYMBOL", "XAUUSD")
LOT_UNITS = {"XAUUSD": 1.0, "BTCUSD": 0.01}[SYMBOL]
MAX_SPREAD = {"XAUUSD": 0.30, "BTCUSD": 10.0}[SYMBOL]  # filtre du scalping, en $ de prix (≈ 2× le spread actuel)
# spread Pro médian en fraction du prix : or 0,18 $ pour ~4 300 $ (juil.-sept. 2026), BTC 4,48 $ pour ~46 600 $ (20/12/2026)
MODERN_SPREAD = {"XAUUSD": 0.18 / 4300, "BTCUSD": 4.48 / 46600}[SYMBOL]
MODERN_SLIP = 0.05 / 4300  # shortcut: glissement de l'or supposé pour BTC aussi, à mesurer sur des ordres réels
OOS = pd.Timestamp("2022-01-01", tz="UTC")


def NYD(hh, mm=0):
    """Minutes écoulées depuis 17:00 New York (début de journée de trading)."""
    return ((hh * 60 + mm) - 17 * 60) % 1440


CLOSE = NYD(16, 30)


class Market:
    def __init__(self, m1: pd.DataFrame):
        self.t = m1.index
        for k in ("o", "h", "l", "c", "ao", "ah", "al", "ac", "sp"):
            setattr(self, k, m1[k].to_numpy(np.float64))
        self.slip = np.full(len(self.t), SLIP)
        ny = self.t.tz_convert("America/New_York")
        self.nyd = ((ny.hour * 60 + ny.minute - 17 * 60) % 1440).to_numpy()
        lon = self.t.tz_convert("Europe/London")
        self.lon = (lon.hour * 60 + lon.minute).to_numpy()
        tday = (ny.tz_localize(None) + pd.Timedelta(hours=7)).normalize()
        self.days, self.start = np.unique(tday.to_numpy(), return_index=True)
        self.end = np.append(self.start[1:], len(self.t))
        self.wd = pd.DatetimeIndex(self.days).weekday.to_numpy()  # 0 = lundi (commence dimanche 17:00 NY)
        dh = np.maximum.reduceat(self.h, self.start)
        dl = np.minimum.reduceat(self.l, self.start)
        self.dclose = self.c[self.end - 1]
        pc = np.concatenate([[np.nan], self.dclose[:-1]])
        tr = np.fmax(dh - dl, np.fmax(np.abs(dh - pc), np.abs(dl - pc)))
        # valeurs connues au DÉBUT du jour k (calculées sur les jours < k) : pas de look-ahead
        self.atr = pd.Series(tr).rolling(14).mean().shift(1).to_numpy()
        sma20 = pd.Series(self.dclose).rolling(20).mean()
        self.trend = np.sign(pd.Series(self.dclose) - sma20).shift(1).fillna(0).to_numpy()

    def at(self, k, nyd):
        """Index absolu de la première minute du jour k à partir de l'heure NY donnée (None si absente)."""
        a, b = self.start[k], self.end[k]
        i = a + np.searchsorted(self.nyd[a:b], nyd)
        return i if i < b else None


def modern_costs(mk: Market, spread=MODERN_SPREAD, slip=MODERN_SLIP) -> Market:
    """Copie de mk où ask = bid + spread x prix et slippage = slip x prix (0, 0 = résultat brut)."""
    m = object.__new__(Market)
    m.__dict__.update(mk.__dict__)
    for b, a in (("o", "ao"), ("h", "ah"), ("l", "al"), ("c", "ac")):
        setattr(m, a, getattr(mk, b) * (1 + spread))
    m.sp = mk.c * spread
    m.slip = mk.o * slip
    return m


def load(start=None) -> Market:
    files = sorted((ROOT / "data" / "m1").glob(f"{SYMBOL}_*.pkl"))
    m1 = pd.concat(pd.read_pickle(f) for f in files)
    m1 = m1[~m1.index.duplicated()].sort_index()
    m1.index = m1.index.tz_localize("UTC")
    if start:
        m1 = m1[m1.index >= start]
    return Market(m1)


# ─── Simulation ──────────────────────────────────────────────────────────────
# Un signal = (i, px, d, sl, tp, ix) :
#   i  index M1 d'entrée ; px prix d'entrée (NaN = au marché à l'ouverture de la minute i)
#   d  +1 achat / -1 vente ; sl distance du stop ($/oz) ; tp distance de l'objectif (0 = aucun)
#   ix index M1 de sortie forcée (sortie à l'ouverture de cette minute)

def stop_path(mk: Market, d, entry, init, j0, ix, trail=None, tgt=0.0):
    """Niveau du stop à chaque minute de [j0, ix). Sans `trail` : le stop initial.
    - trail=(a, t) : dès que le meilleur prix depuis l'entrée atteint +a R, le stop le suit à t R de distance
      (R = distance du stop initial).
    - trail=(pa, f0, f1), progressif : dès que le meilleur gain atteint pa × la distance de l'objectif `tgt`,
      le stop verrouille f0 de ce gain, puis une part qui croît linéairement jusqu'à f1 à l'objectif.
    - trail=(be, usd, pa, f0, f1), v3.2 : d'abord le point mort, dès `usd` $ de gain ou be × l'objectif (le premier
      atteint) le stop passe au prix d'entrée ; puis le progressif (pa, f0, f1) ci-dessus.
    Le stop ne recule jamais. Prudent : seules les minutes déjà terminées comptent, car on ne sait pas si
    le plus haut d'une minute précède son plus bas."""
    n = max(ix - j0, 0)
    if not trail:
        return np.full(n, init)
    if d > 0:
        best = np.maximum(np.concatenate([[entry], np.maximum.accumulate(mk.h[j0:ix])])[:n], entry)
    else:
        best = np.minimum(np.concatenate([[entry], np.minimum.accumulate(mk.al[j0:ix])])[:n], entry)
    gain = d * (best - entry)
    base = np.full(n, init)
    if len(trail) == 5:  # point mort d'abord, puis le progressif
        be, usd, trail = trail[0], trail[1], trail[2:]
        base = np.where(gain >= (min(usd, be * tgt) if tgt > 0 else usd), entry, init)
    if len(trail) == 3:
        pa, f0, f1 = trail
        p = gain / tgt if tgt > 0 else np.zeros(n)
        f = f0 + (f1 - f0) * np.clip((p - pa) / (1 - pa), 0.0, 1.0)
        lock = np.where(p >= pa, entry + d * f * gain, base)
    else:
        a, t = trail
        r = d * (entry - init)
        lock = np.where(gain >= a * r, best - d * t * r, init)
    return np.maximum(init, lock) if d > 0 else np.minimum(init, lock)


def simulate(mk: Market, sigs, no_overlap=False, trail=None) -> pd.DataFrame:
    """trail : stop suiveur, classique (a, t) ou progressif (pa, f0, f1), voir stop_path ; la sortie est alors
    notée SUIVEUR."""
    rows, busy_until = [], -1
    for i, px, d, sl, tp, ix in sigs:
        if ix <= i or sl <= 0 or (no_overlap and i < busy_until):
            continue
        if np.isnan(px):
            entry, j0 = (mk.ao[i] + mk.slip[i] if d > 0 else mk.o[i] - mk.slip[i]), i
        else:
            entry, j0 = px, i + 1  # ordre stop déclenché en cours de minute
        slp = entry - d * sl
        tpp = entry + d * tp
        lv = stop_path(mk, d, entry, slp, j0, ix, trail, tp)
        if d > 0:
            s = np.flatnonzero(mk.l[j0:ix] <= lv)
            g = np.flatnonzero(mk.h[j0:ix] >= tpp) if tp > 0 else s[:0]
        else:
            s = np.flatnonzero(mk.ah[j0:ix] >= lv)
            g = np.flatnonzero(mk.al[j0:ix] <= tpp) if tp > 0 else s[:0]
        if len(s) and (not len(g) or s[0] <= g[0]):
            j, stop = j0 + s[0], lv[s[0]]
            why = "SL" if stop == slp else "SUIVEUR"
            out = min(stop, mk.o[j]) - mk.slip[j] if d > 0 else max(stop, mk.ao[j]) + mk.slip[j]
        elif len(g):
            j, why, out = j0 + g[0], "TP", tpp
        else:
            j, why = ix, "TIME"
            out = mk.o[ix] - mk.slip[ix] if d > 0 else mk.ao[ix] + mk.slip[ix]
        pnl = d * (out - entry)
        rows.append((mk.t[i], mk.t[j], d, entry, out, sl, pnl, pnl / sl, why))
        busy_until = j
    return pd.DataFrame(rows, columns=["t_in", "t_out", "d", "entry", "exit", "sl", "pnl", "R", "why"])


def cost_guard(sigs, mk: Market, cmax: float):
    """Écarte les trades dont le coût (spread + 2 slippages) dépasse cmax en R : quand le spread
    mange l'avantage de la poche, Billy s'abstient."""
    return [s for s in sigs if (mk.sp[s[0]] + 2 * mk.slip[s[0]]) / s[3] <= cmax]


def stats(tr: pd.DataFrame, risk=0.01) -> dict:
    """Métriques à risque fixe `risk` du capital par trade (intérêts composés)."""
    if len(tr) < 5:
        return {"n": len(tr)}
    R = tr["R"].to_numpy()
    years = max((tr["t_out"].iloc[-1] - tr["t_in"].iloc[0]).days / 365.25, 0.25)
    eq = np.concatenate([[1.0], np.cumprod(1 + risk * R)])
    dd = (eq / np.maximum.accumulate(eq) - 1).min()
    daily = (risk * tr.set_index("t_out")["R"]).groupby(lambda t: t.normalize()).sum()
    daily = daily.reindex(pd.bdate_range(daily.index[0], daily.index[-1], tz="UTC"), fill_value=0.0)
    loss = -R[R < 0].sum()
    return {
        "n": len(R), "par_an": len(R) / years, "gain%": 100 * (R > 0).mean(), "R_moy": R.mean(),
        "t": R.mean() / R.std() * np.sqrt(len(R)), "PF": R[R > 0].sum() / loss if loss else np.inf,
        "CAGR%": 100 * (eq[-1] ** (1 / years) - 1), "DDmax%": 100 * dd,
        "Sharpe": daily.mean() / daily.std() * np.sqrt(252) if daily.std() else 0.0,
    }


def split(tr):
    return tr[tr["t_in"] < OOS], tr[tr["t_in"] >= OOS]


# ─── Familles de stratégies ──────────────────────────────────────────────────

def _breakout(mk, k, rng_idx, win_idx, ix, tp, slf, trend, maxr):
    """Cassure d'un range : 1er franchissement (dans le sens autorisé) -> ordre stop."""
    atr = mk.atr[k]
    if len(rng_idx) == 0 or not atr > 0:
        return None
    hi, lo = mk.h[rng_idx].max(), mk.l[rng_idx].min()
    rng = hi - lo
    if rng <= 0 or rng > maxr * atr:
        return None
    w = win_idx[win_idx < ix]
    up_hits = w[mk.h[w] >= hi]
    dn_hits = w[mk.l[w] <= lo]
    allow = mk.trend[k] if trend else 0
    iu = up_hits[0] if len(up_hits) and allow >= 0 else None
    idn = dn_hits[0] if len(dn_hits) and allow <= 0 else None
    if iu is not None and (idn is None or iu < idn):
        entry = max(hi, mk.o[iu]) + mk.sp[iu] + mk.slip[iu]
        return (iu, entry, 1, entry - (hi - slf * rng), tp * rng, ix)
    if idn is not None and (iu is None or idn < iu):
        entry = min(lo, mk.o[idn]) - mk.slip[idn]
        return (idn, entry, -1, (lo + slf * rng) + mk.sp[idn] - entry, tp * rng, ix)
    return None


def london_breakout(mk, tp=1.0, slf=1.0, until=12 * 60, trend=0, maxr=1.0):
    """Range asiatique 00:00-08:00 Londres, cassure entre 08:00 et `until` (heure de Londres)."""
    out = []
    for k in range(len(mk.days)):
        a, b = mk.start[k], mk.end[k]
        ix = mk.at(k, CLOSE)
        if ix is None:
            continue
        lon = mk.lon[a:b]
        r = a + np.flatnonzero(lon < 480)
        w = a + np.flatnonzero((lon >= 480) & (lon < until))
        if len(r) < 240:
            continue
        s = _breakout(mk, k, r, w, ix, tp, slf, trend, maxr)
        if s:
            out.append(s)
    return out


def ny_orb(mk, start=(9, 30), length=30, tp=0.0, slf=1.0, until=(12, 0), trend=0, maxr=1.0):
    """Opening range New York de `length` minutes à partir de `start`, cassure jusqu'à `until`."""
    out = []
    s0, u = NYD(*start), NYD(*until)
    for k in range(len(mk.days)):
        a, b = mk.start[k], mk.end[k]
        ix = mk.at(k, CLOSE)
        if ix is None:
            continue
        i0 = a + np.searchsorted(mk.nyd[a:b], s0)
        i1 = a + np.searchsorted(mk.nyd[a:b], s0 + length)
        iu = a + np.searchsorted(mk.nyd[a:b], u)
        if i1 - i0 < 0.6 * length:
            continue
        s = _breakout(mk, k, np.arange(i0, i1), np.arange(i1, iu), ix, tp, slf, trend, maxr)
        if s:
            out.append(s)
    return out


def intraday_momentum(mk, t1=(10, 0), ksl=0.5, theta=0.0, mode=1):
    """Signe du rendement clôture veille -> t1 ; position de t1 à 16:30 NY (mode=-1 : contrarian)."""
    out = []
    for k in range(1, len(mk.days)):
        i1, ix = mk.at(k, NYD(*t1)), mk.at(k, CLOSE)
        atr = mk.atr[k]
        if i1 is None or ix is None or not atr > 0:
            continue
        r1 = mk.o[i1] - mk.dclose[k - 1]
        if abs(r1) < theta * atr or r1 == 0:
            continue
        out.append((i1, np.nan, int(mode * np.sign(r1)), ksl * atr, 0.0, ix))
    return out


def tsmom(mk, n=20, ksl=1.0, long_only=False, entry=(19, 0)):
    """Momentum journalier (signe du rendement sur n jours) tenu une seule journée de trading."""
    out = []
    for k in range(n + 1, len(mk.days)):
        i, ix = mk.at(k, NYD(*entry)), mk.at(k, CLOSE)
        atr = mk.atr[k]
        if i is None or ix is None or not atr > 0:
            continue
        d = int(np.sign(mk.dclose[k - 1] - mk.dclose[k - 1 - n]))
        if d == 0 or (long_only and d < 0):
            continue
        out.append((i, np.nan, d, ksl * atr, 0.0, ix))
    return out


def asian_reversion(mk, kbb=2.5, ksl=2.0, ktp=1.0):
    """Bollinger M15 (20) en session asiatique 19:00-02:00 NY : achat sous la bande basse, vente
    au-dessus de la haute ; TP = ktp x distance à la moyenne, SL = ksl x écart-type, sortie 03:00 NY."""
    c = pd.Series(mk.c, index=mk.t).resample("15min").last().dropna()
    mid = c.rolling(20).mean()
    sd = c.rolling(20).std()
    z = (c - mid) / sd
    sig_t = z.index[(z.abs() > kbb).to_numpy()] + pd.Timedelta(minutes=15)  # clôture de la M15
    pos = np.searchsorted(mk.t.asi8, sig_t.asi8)
    out = []
    for i, zt, m, s, cl in zip(pos, z[z.abs() > kbb], mid[z.abs() > kbb], sd[z.abs() > kbb],
                              c[z.abs() > kbb]):
        if i >= len(mk.t) or not (NYD(19) <= mk.nyd[i] < NYD(2)):
            continue
        k = np.searchsorted(mk.start, i, side="right") - 1
        ix = mk.at(k, NYD(3))
        if ix is None or ix <= i:
            continue
        d = -int(np.sign(zt))
        out.append((i, np.nan, d, ksl * s, ktp * abs(cl - m), ix))
    return out


def asian_drift(mk, entry=(19, 0), exit=(3, 0), ksl=1.0, trend=0, sunday=True, tp=0.0):
    """Achat pendant la session asiatique (entry -> exit, heure NY). trend=1 : seulement si la
    clôture de la veille est au-dessus de sa SMA20 ; trend=2 : vente si en dessous.
    sunday=False : pas d'entrée le dimanche soir (réouverture hebdomadaire, liquidité la plus mince).
    tp : objectif en ATR (0 = aucun, sortie à l'heure)."""
    out = []
    for k in range(len(mk.days)):
        if not sunday and mk.wd[k] == 0:
            continue
        i, ix = mk.at(k, NYD(*entry)), mk.at(k, NYD(*exit))
        atr = mk.atr[k]
        if i is None or ix is None or not atr > 0:
            continue
        d = 1
        if trend and mk.trend[k] < 0:
            if trend == 1:
                continue
            d = -1
        out.append((i, np.nan, d, ksl * atr, tp * atr, ix))
    return out


# ─── Grille pré-enregistrée (petite, pour juger la robustesse d'une famille) ──

def grid():
    g = []
    for tp, slf, until, trend in itertools.product([1.0, 2.0, 0.0], [1.0, 0.5], [11 * 60, 13 * 60], [0, 1]):
        g.append(("S1 cassure Londres", dict(tp=tp, slf=slf, until=until, trend=trend), london_breakout))
    for st, ln, tp, slf, trend in itertools.product([(8, 30), (9, 30)], [15, 30, 60], [1.0, 2.0, 0.0],
                                                    [1.0, 0.5], [0, 1]):
        g.append(("S2 ORB New York", dict(start=st, length=ln, tp=tp, slf=slf, trend=trend), ny_orb))
    for t1, ksl, theta, mode in itertools.product([(3, 0), (8, 30), (10, 0), (12, 0)], [0.5, 1.0], [0.0, 0.25],
                                                  [1, -1]):
        g.append(("S3 momentum intraday", dict(t1=t1, ksl=ksl, theta=theta, mode=mode), intraday_momentum))
    for n, ksl, lo in itertools.product([5, 10, 20, 50, 100, 200], [0.75, 1.5], [False, True]):
        g.append(("S4 tendance journalière", dict(n=n, ksl=ksl, long_only=lo), tsmom))
    for kbb, ksl, ktp in itertools.product([2.0, 2.5, 3.0], [1.5, 3.0], [1.0, 0.5]):
        g.append(("S5 retour à la moyenne Asie", dict(kbb=kbb, ksl=ksl, ktp=ktp), asian_reversion))
    for en, ex, ksl, trend in itertools.product([(18, 30), (19, 0), (20, 0)], [(2, 0), (3, 0), (4, 0)],
                                                [0.5, 1.0], [0, 1, 2]):
        g.append(("S6 dérive asiatique", dict(entry=en, exit=ex, ksl=ksl, trend=trend), asian_drift))
    return g


def run_grid(mk):
    """Chaque configuration est évaluée sous 3 régimes de coûts : réels (historique Exness),
    modernes (niveau 2025-26 appliqué à tout l'historique) et bruts (zéro coût)."""
    regimes = {"reel": mk, "moderne": modern_costs(mk), "brut": modern_costs(mk, 0.0, 0.0)}
    res = []
    for fam, params, fn in grid():
        row = {"famille": fam, "params": params}
        for name, m in regimes.items():
            tr = simulate(m, fn(m, **params), no_overlap=(fn is asian_reversion))
            ins, oos = split(tr)
            row.update({f"{name}_IS_{k}": v for k, v in stats(ins).items()})
            row.update({f"{name}_OOS_{k}": v for k, v in stats(oos).items()})
        res.append(row)
        print(f"{fam:28s} {str(params):70s} " + " | ".join(
            f"{n} R IS {row.get(f'{n}_IS_R_moy', np.nan):+.3f} OOS {row.get(f'{n}_OOS_R_moy', np.nan):+.3f}"
            for n in regimes), flush=True)
    df = pd.DataFrame(res)
    (ROOT / "results").mkdir(exist_ok=True)
    df.to_pickle(ROOT / "results" / "grid.pkl")
    return df


def diag(mk):
    """Rendement moyen (en % du prix) par session et par année : y a-t-il une dérive récurrente ?
    Mesuré sur le prix médian (bid+ask)/2 : sur le bid seul, le resserrement du spread après la
    réouverture de 18:00 NY fabrique une fausse hausse."""
    mid = (mk.o + mk.ao) / 2
    sess = {"Asie 18-03": (NYD(18), NYD(3)), "Londres 03-08": (NYD(3), NYD(8)),
            "NY matin 08-12": (NYD(8), NYD(12)), "NY après-midi 12-16:30": (NYD(12), CLOSE)}
    rows = []
    for k in range(len(mk.days)):
        r = {"annee": pd.Timestamp(mk.days[k]).year}
        for name, (s, e) in sess.items():
            i, j = mk.at(k, s), mk.at(k, e)
            r[name] = 100 * (mid[j] / mid[i] - 1) if i is not None and j is not None and j > i else np.nan
        rows.append(r)
    df = pd.DataFrame(rows)
    print("Rendement moyen par session (% / jour)")
    print(df.groupby("annee").mean().round(3).to_string())
    print("\nSomme annuelle par session (%)")
    print(df.groupby("annee").sum().round(1).to_string())
    print("\nt-stat global :", (df.mean() / df.std() * np.sqrt(df.count())).drop("annee").round(2).to_dict())

    # rendement heure par heure (heure NY), en points de base, IS et OOS séparés
    hours = []
    for k in range(len(mk.days)):
        y = pd.Timestamp(mk.days[k]).year
        for hh in range(24):
            if hh == 17:
                continue  # coupure quotidienne
            i, j = mk.at(k, NYD(hh)), mk.at(k, NYD((hh + 1) % 24))
            if i is not None and j is not None and j > i:
                hours.append((y, hh, 1e4 * (mid[j] / mid[i] - 1)))
    h = pd.DataFrame(hours, columns=["annee", "heure_NY", "bp"])
    h["periode"] = np.where(h.annee < OOS.year, "IS", "OOS")
    t = h.groupby(["heure_NY", "periode"])["bp"].agg(["mean", "std", "count"])
    t["t"] = t["mean"] / t["std"] * np.sqrt(t["count"])
    print("\nRendement moyen par heure NY (bp) et t-stat")
    print(t[["mean", "t"]].unstack().round(2).to_string())


if __name__ == "__main__":
    mk = load()
    print(f"{len(mk.t):,} minutes, {len(mk.days)} jours, {mk.t[0]} -> {mk.t[-1]}")
    {"grid": run_grid, "diag": diag}[sys.argv[1] if len(sys.argv) > 1 else "grid"](mk)
