"""Télécharge l'historique de ticks XAUUSD publié par Exness et l'agrège en bougies M1.

Source : https://ticks.ex2archive.com (archives mensuelles officielles Exness, bid/ask réels).
Sortie : data/m1/XAUUSD_YYYY_MM.pkl — index UTC minute, colonnes bid o/h/l/c, ask o/h/l/c,
spread moyen/max, nombre de ticks. Relançable : les mois déjà agrégés sont sautés.

Usage : python fetch_ticks.py [SYMBOLE] [ANNEE_DEBUT]
"""
import io
import sys
import urllib.error
import urllib.request
import zipfile
from concurrent.futures import ProcessPoolExecutor
from datetime import date
from pathlib import Path

import pandas as pd

SYMBOL = sys.argv[1] if len(sys.argv) > 1 else "XAUUSD"
START_YEAR = int(sys.argv[2]) if len(sys.argv) > 2 else 2015
OUT = Path(__file__).parent / "data" / "m1"
URL = "https://ticks.ex2archive.com/ticks/{s}/{y}/{m:02d}/Exness_{s}_{y}_{m:02d}.zip"


def months():
    today = date.today()
    for y in range(START_YEAR, today.year + 1):
        for m in range(1, 13):
            if (y, m) < (today.year, today.month):  # mois en cours : archive pas encore publiée
                yield y, m


def aggregate(chunk: pd.DataFrame) -> pd.DataFrame:
    t = pd.to_datetime(chunk["Timestamp"], format="ISO8601", utc=True).dt.floor("min")
    df = pd.DataFrame({"bid": chunk["Bid"].values, "ask": chunk["Ask"].values}, index=t.values)
    df["sp"] = df["ask"] - df["bid"]
    g = df.groupby(level=0)
    return pd.DataFrame({
        "o": g["bid"].first(), "h": g["bid"].max(), "l": g["bid"].min(), "c": g["bid"].last(),
        "ao": g["ask"].first(), "ah": g["ask"].max(), "al": g["ask"].min(), "ac": g["ask"].last(),
        "sp_sum": g["sp"].sum(), "sp_max": g["sp"].max(), "n": g["sp"].count(),
    })


def process(ym):
    y, m = ym
    dest = OUT / f"{SYMBOL}_{y}_{m:02d}.pkl"
    if dest.exists():
        return f"{y}-{m:02d} déjà présent"
    try:
        raw = urllib.request.urlopen(URL.format(s=SYMBOL, y=y, m=m), timeout=120).read()
    except urllib.error.HTTPError as e:
        return f"{y}-{m:02d} absent ({e.code})"
    with zipfile.ZipFile(io.BytesIO(raw)) as z, z.open(z.infolist()[0]) as f:
        parts = [aggregate(c) for c in pd.read_csv(f, usecols=["Timestamp", "Bid", "Ask"], chunksize=500_000)]
    # une minute peut chevaucher deux chunks : on ré-agrège
    g = pd.concat(parts).groupby(level=0)
    bars = pd.DataFrame({
        "o": g["o"].first(), "h": g["h"].max(), "l": g["l"].min(), "c": g["c"].last(),
        "ao": g["ao"].first(), "ah": g["ah"].max(), "al": g["al"].min(), "ac": g["ac"].last(),
        "sp_sum": g["sp_sum"].sum(), "sp_max": g["sp_max"].max(), "n": g["n"].sum(),
    })
    bars["sp"] = bars.pop("sp_sum") / bars["n"]
    bars.index.name = "time"
    tmp = dest.with_suffix(".tmp")
    bars.to_pickle(tmp)
    tmp.rename(dest)
    return f"{y}-{m:02d} {len(bars)} bougies M1, spread moyen {bars['sp'].mean():.3f}"


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    # ponytail: 2 process seulement, pour tenir dans ~1 Go de RAM libre
    with ProcessPoolExecutor(max_workers=2) as pool:
        for msg in pool.map(process, months()):
            print(msg, flush=True)
