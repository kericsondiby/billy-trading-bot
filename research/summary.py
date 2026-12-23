"""Synthèse de results/grid.pkl : robustesse par famille et meilleures configurations.

Une famille n'est crédible que si la MÉDIANE de ses variantes est positive en brut sur les deux
périodes : le meilleur point d'une grille est presque toujours un coup de chance (Bailey et al.).
"""
import pandas as pd

pd.set_option("display.width", 250)
pd.set_option("display.max_colwidth", 90)
df = pd.read_pickle("results/grid.pkl")

rows = []
for fam, g in df.groupby("famille"):
    r = {"famille": fam, "variantes": len(g)}
    for reg in ("brut", "moderne", "reel"):
        for per in ("IS", "OOS"):
            r[f"{reg}_{per}_Rmed"] = g[f"{reg}_{per}_R_moy"].median()
        both = (g[f"{reg}_IS_R_moy"] > 0) & (g[f"{reg}_OOS_R_moy"] > 0)
        r[f"{reg}_%2pos"] = 100 * both.mean()
    rows.append(r)
print("MÉDIANE DES VARIANTES PAR FAMILLE (R moyen par trade) et % de variantes positives IS ET OOS")
print(pd.DataFrame(rows).set_index("famille").round(3).T.to_string())

df["score"] = df[["moderne_IS_Sharpe", "moderne_OOS_Sharpe"]].min(axis=1)
cols = ["famille", "params", "moderne_IS_n", "moderne_IS_R_moy", "moderne_IS_Sharpe", "moderne_OOS_n",
        "moderne_OOS_R_moy", "moderne_OOS_Sharpe", "moderne_OOS_DDmax%", "reel_IS_R_moy", "reel_OOS_R_moy"]
print("\nMEILLEURES CONFIGURATIONS (coûts actuels), classées par le pire des deux Sharpe IS/OOS")
print(df.sort_values("score", ascending=False)[cols].head(20).round(3).to_string(index=False))
