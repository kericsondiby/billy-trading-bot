# Billy — Plan de trading XAUUSD (Exness)

Version 3.2 du 10 novembre 2026 (v1.0 du 6 octobre). **Statut : v2 en cours de validation.** Nouveautés : chaque position a un objectif de gain (§4.8), le lot est calculé sur cet objectif et les gains sont réinvestis (§4.9, §5.4), le capital réel passe sur un compte Exness Standard Cent (§6, §7). v2.2 (14 octobre) : stop suiveur progressif à Londres, point mort dès 60 % de l'objectif en Asie et à New York, contre les retournements brutaux (§4.10).

Toutes les statistiques ci-dessous viennent de `research/`. On peut les recalculer avec les commandes de la section 11.

---

## 0. Résumé

Billy ne trade qu'un seul instrument, l'or, chez Exness : `XAUUSD` sur le compte démo Pro, `XAUUSDc` sur un compte réel Standard Cent (§6). Il combine **trois poches intraday indépendantes**, chacune liée à une session de marché. Chaque position vise un objectif : **dès qu'il est atteint, Billy sort.**

| Poche | Idée | Entrée | Objectif | Stop | Sinon |
|---|---|---|---|---|---|
| **Asie** | Dérive haussière de l'or la nuit (effet documenté) | Achat à 19:00 NY, sauf dimanche soir | **+0,25 ATR** | 1 ATR, puis point mort dès 3 $ ou 30 % de l'objectif, suiveur progressif dès 60 % (§4.10) | sortie à 02:00 NY |
| **Londres** | Cassure du range asiatique | 1er franchissement du range 00:00-08:00 Londres, entre 08:00 et 13:00 Londres | **+1,5 × le range** | de l'autre côté du range, puis point mort dès 3 $ ou 30 % de l'objectif, suiveur progressif dès 60 % (§4.10) | sortie à 16:30 NY |
| **New York** | Cassure du range d'ouverture 09:30-10:00, dans le sens de la tendance | Entre 10:00 et 12:00 NY | **+1 × le range** | de l'autre côté du range, puis point mort dès 3 $ ou 30 % de l'objectif, suiveur progressif dès 60 % (§4.10) | sortie à 16:30 NY |

**Taille (§5.4).** Le lot est calculé pour qu'un objectif atteint rapporte **+g du solde**, quelle que soit la poche : g = **1 %** en phase 1, puis **1,5 %**. Le solde est relu à chaque trade : les gains sont réinvestis (intérêts composés). Un stop touché coûte environ 4 g en Asie (son stop est 4 fois plus loin que son objectif, mais il n'est touché qu'environ une fois par an), 0,67 g à Londres et g à New York.

**Contrainte des 24 h.** Toutes les positions sont fermées au plus tard à **16:30 New York**, 30 minutes avant la coupure quotidienne d'Exness. La position la plus longue observée a duré **13 h 50**. Billy ne paie jamais de swap et ne porte aucune position pendant la coupure ou le week-end.

**Résultats sur 11 ans de ticks Exness réels** (386 millions de ticks, août 2015 à septembre 2026), aux coûts actuels du compte Pro et à risque égal (10 % de volatilité annuelle visée, budgets calibrés sur 2015-2021) :

| | 2015-2021 (calibrage) | 2022-2026 (contrôle) | Total |
|---|---|---|---|
| **Plan v2 (objectifs)** : rendement annuel | 14,1 % | 15,6 % | **14,8 %** |
| Plan v2 : Sharpe | 1,36 | 1,40 | **1,38** |
| Plan v2 : drawdown max | −9,4 % | −10,9 % | **−10,9 %** |
| **Plan v2.2** (point mort en Asie et à New York, suiveur à Londres, §4.10) : rendement / Sharpe / drawdown | Sharpe 1,12 | Sharpe 1,42 | **13,5 % / 1,25 / −11,6 %** |
| Plan v2.1 (suiveur progressif sur les trois poches, remplacé par la v2.2) : rendement / Sharpe / drawdown | Sharpe 1,15 | Sharpe 1,14 | 12,0 % / 1,14 / −13,6 % |
| Plan v1 (sans objectif, avec stop suiveur) : rendement / Sharpe / drawdown | 13,9 % / 1,33 / −11,6 % | 16,2 % / 1,52 / −7,8 % | 14,9 % / 1,41 / −11,6 % |

Le plan v2 n'est pas meilleur que le v1 : il est équivalent, un peu meilleur sur 2015-2021 et un peu moins bon sur 2022-2026. Il encaisse le gain plus souvent (30 % des trades Asie et 22 % des trades Londres sortent à l'objectif), et ses 12 années sont positives (10 sur 12 pour le v1). Les chiffres détaillés du v1 (pire année, corrélations entre poches) sont en §4.6.

![Courbe de capital (plan v1)](img/portefeuille.png)

**Attente réaliste en réel :** **6 à 10 % par an** pour 10 % de volatilité, avec des drawdowns de 15 à 20 % possibles. Ce chiffre est inférieur au backtest pour trois raisons : 218 configurations ont été testées, la période 2022-2026 a servi à juger la robustesse, et l'exécution réelle n'est jamais parfaite. Le premier risque est le **slippage** : au-delà de 0,20 $ par exécution, l'avantage disparaît (voir 4.5).

**Capital : un petit compte devient possible avec le compte Standard Cent**, dont la plus petite position vaut 0,01 oz (contre 1 oz, soit environ 4 300 $ de notionnel, sur un compte Pro). Son spread plus large coûte environ la moitié de l'avantage. Depuis 100 $ à g = 1 %, avec le plan v2.1, la médiane est de +9 % la première année, et seulement +3 % si l'avantage réel n'est que la moitié du backtest. Une année sur six environ finit en perte (§4.9). Sur un compte Pro, il faudrait plusieurs milliers de dollars pour que le lot calculé atteigne 0,01 lot (§7).

---

## 1. Mandat

- **Instrument** : XAUUSD uniquement, compte Exness MT5.
- **Durée** : aucune position ne dépasse 24 h. En pratique, Billy est à plat chaque jour à 16:30 NY.
- **Objectif** : une espérance positive, démontrée sur des données réelles et mesurable en direct. Il ne s'agit pas d'un « Graal » : chaque règle doit avoir survécu aux coûts réels.
- **Interdits** : martingale, grille, moyenne à la baisse, position sans stop, déplacement d'un stop dans le sens de la perte.

## 2. Ce que Billy reprend d'un robot précédent, et ce qu'il laisse

**Ce qui est repris (l'infrastructure, qui a fait ses preuves)**
- Terminal MT5 sous Wine avec le pont RPyC (`mt5/fix/rpyc_server.py`). Ce pont convertit déjà l'heure du broker en UTC ; nous avons vérifié que le serveur Exness est en `Etc/UTC`.
- Le client MT5 et les garde-fous d'exécution :
  - taille à 0 si l'equity est inconnue ;
  - lots arrondis au `volume_step` du symbole ;
  - choix du filling mode ;
  - reconnexion automatique.
- Un réseau Docker sans port public, et un bot Telegram en envoi seul.

**Ce qui n'est pas repris (la logique de décision)**
- Le robot précédent combinait 7 « experts » SMC (order blocks, FVG, BOS/CHoCH, patterns…) par vote pondéré. Résultat : **0 trade sur 42 788 cycles** du 14 au 28/09, dont 63 % bloqués par le consensus. Aucune de ces règles n'avait été validée par un backtest.
- Billy part du principe inverse : **peu de règles, chacune testée sur 11 ans de ticks réels** et dans les conditions de coût d'Exness.

## 3. Le marché tel qu'Exness le sert

Ces conditions ont été mesurées sur un terminal MT5 connecté à un compte démo Exness de type Pro, sur l'archive de ticks Exness et dans le centre d'aide.

| Élément | Valeur |
|---|---|
| Symbole | `XAUUSD` (Pro, sans suffixe). Le compte Standard utilise `XAUUSDm`. |
| Cotation | 3 décimales, point 0,001 |
| Contrat | 100 oz par lot. Volume min 0,01, pas 0,01. Max 200 lots le jour, 60 la nuit. |
| Valeur | 1 $ de variation = 100 $ par lot = 1 $ pour 0,01 lot |
| Spread médian Pro | 0,125 $ (2022-24), 0,112 $ (2025), **0,18 $ (juillet-septembre 2026)**. Quasi fixe sur la journée, avec des pics de quelques minutes à la réouverture. |
| Autres comptes (août 2026) | Standard : 0,26 $. Raw Spread : 0,09 $ + 3,5 $/lot/côté (≈ 0,16 $ au total). |
| Exécution | Market (`trade_exemode = 2`). `stops_level = 0`. Filling FOK (`filling_mode = 1`). |
| Swap | Achat : −532,4 points/lot/nuit (≈ −0,53 $/oz). Vente : 0. Triple le mercredi. Prélevé à 21:00 UTC (été) / 22:00 UTC (hiver). Le statut swap-free dépend de l'activité ; trader en journée aide à le conserver. |
| Heures | Du dimanche ~22:05 au vendredi ~20:58 UTC (été). Coupure quotidienne de 17:00 à 18:00 NY. |
| Marge renforcée (HMR) | De 15 min avant à 90 s après une annonce majeure : levier de l'or plafonné entre 1:200 et 1:1000. Aussi 30 min avant la coupure quotidienne et ~3 h avant le week-end. |
| Maintenance | Serveurs Trial/Cent vers 23:20 UTC |

À noter : les positions de Billy pèsent environ 3 à 5 fois l'equity au maximum. Même à 1:200, la marge renforcée ne bloque donc jamais Billy.

## 4. Recherche

### 4.1 Données

- **Source** : archive publique de ticks Exness (`ticks.ex2archive.com`), symbole `XAUUSD`, bid et ask réels.
- **Période** : 10/08/2015 au 30/09/2026, soit 386 094 800 ticks, 3 910 853 bougies M1 et 2 870 journées de trading.
- **Agrégation** : en M1 (bid OHLC, ask OHLC, spread moyen), dans `research/fetch_ticks.py`.

### 4.2 Méthode

- **Exécution réaliste**
  - Achat au ask, vente au bid, avec le spread réel de la minute.
  - Slippage de 0,05 $ par exécution au marché ou stop. Les objectifs (ordres limites) n'ont pas de slippage.
  - Si le stop et l'objectif sont touchés dans la même minute, on compte le stop.
- **Pas de regard vers l'avenir** : l'ATR, la tendance et les ranges sont calculés uniquement avec des données passées.
- **Heures** : les sessions sont définies en heure locale de Londres ou de New York, changements d'heure compris. La journée de trading va de 17:00 à 17:00 NY.
- **Trois régimes de coûts**
  - réels historiques ;
  - actuels, c'est-à-dire le spread et le slippage 2026 exprimés en % du prix et appliqués à tout l'historique ;
  - bruts, sans aucun coût.
- **Deux périodes**
  - 2015-08 à 2021 sert au calibrage ;
  - 2022 à 2026-09 sert au contrôle.
- **Critère** : on juge la **médiane d'une famille de variantes**, pas sa meilleure variante. Le meilleur point d'une grille est presque toujours un coup de chance ([Bailey et al.](https://escholarship.org/uc/item/4w1110bb), [Harvey & Liu](https://people.duke.edu/~charvey/backtesting/)).
- **Test automatique** du simulateur : `research/test_backtest.py`.

### 4.3 Ce que dit la littérature, et ce qu'en disent nos données

- **Rendements de nuit.** Ils sont positifs pour l'or, et ceux de jour sont négatifs, y compris en marché baissier ([Blose, Gondhalekar & Kort, 2018](https://link.springer.com/article/10.1007/s12197-017-9403-0)).
  - Nos données le confirment : sur prix médian, la session asiatique (18:00-03:00 NY) a un t-stat de 3,1 et est positive 10 années sur 12.
  - L'effet est concentré entre 18:00 et 20:00 NY : de +0,6 à +1,6 point de base par heure sur les deux périodes.
  - **Piège évité** : mesurée sur le seul bid, la première heure (18:00-19:00 NY) paraissait deux fois plus forte en 2015-2021. La raison est que le resserrement du spread après la réouverture fait monter le bid sans que le prix bouge.
- **Momentum intraday.** Le premier segment de séance prédit le dernier sur les actions ([Gao et al., 2018](https://www.sciencedirect.com/science/article/abs/pii/S0304405X18301351)), et cet effet a été étendu aux contrats à terme ([Li et al.](https://www.sciencedirect.com/science/article/abs/pii/S138641812100001X)). **Sur l'or Exness, il est inexistant** : famille S3 écartée.
- **Annonces macroéconomiques américaines.** Elles font monter la volatilité et le volume de l'or ([Elder, Miao & Ramchander, 2012](https://econpapers.repec.org/RePEc:eee:jbfina:v:36:y:2012:i:1:p:51-65)). Le trading informé se concentre dans la séance de New York ([Iwatsubo et al.](https://ideas.repec.org/p/eti/dpaper/17120.html)). Les cassures de New York exploitent cet effet.
- **Fixing de Londres.** Il provoque des mouvements exploitables dans les minutes qui suivent son ouverture ([Caminschi & Heaney, 2014](https://www.semanticscholar.org/paper/Fixing-a-Leaky-Fixing:-Short%E2%80%90Term-Market-Reactions-Caminschi-Heaney/96d5e23ab56e071ba3f646dedb60f4b08723c5cc)). Nous ne l'avons pas retenu : un horizon de quelques minutes est incompatible avec nos coûts et avec une exécution via Wine et RPyC.
- **Ciblage de volatilité.** Il réduit les pertes extrêmes, même quand il n'améliore pas le Sharpe ([Harvey et al., 2018](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=3175538)). Les stops ATR et le budget de risque par poche reposent sur ce principe.
- **Promesses en ligne.** Des stratégies de cassure annoncées avec « 82 % de réussite, PF 3,2 » se retrouvent à un PF de 1,1 à 1,2 une fois testées avec les coûts réels.

### 4.4 Les six familles testées

Le tableau donne 218 configurations, chacune évaluée sous 3 régimes de coûts. R est le gain moyen par trade, exprimé en multiple du risque.

| Famille | Variantes | R brut (calibrage / contrôle) | R aux coûts actuels (calibrage / contrôle) | Variantes positives sur les 2 périodes, coûts actuels | Verdict |
|---|---|---|---|---|---|
| S1 Cassure Londres | 24 | +0,088 / +0,070 | +0,072 / +0,050 | **100 %** | **Retenue** |
| S2 ORB New York | 72 | +0,056 / +0,087 | +0,016 / +0,053 | 64 % (94 % pour le départ 09:30) | **Retenue (09:30)** |
| S6 Dérive asiatique | 54 | +0,010 / +0,018 | +0,002 / +0,010 | 56 % (100 % en contrôle autour de 19:00) | **Retenue** : petite, mais décorrélée et régulière |
| S4 Tendance journalière | 24 | +0,013 / +0,031 | +0,007 / +0,028 | 79 % | Écartée : surtout un pari acheteur sur un marché haussier |
| S3 Momentum intraday | 32 | +0,001 / −0,001 | −0,007 / −0,005 | 13 % | Écartée |
| S5 Retour à la moyenne en Asie | 12 | −0,004 / +0,001 | −0,049 / −0,036 | 0 % | Écartée |

**Robustesse autour des paramètres retenus** (coûts actuels) : nous avons testé 54 variantes voisines.
- **New York** : 100 % positives sur les deux périodes, sur 24 variantes (durée du range de 15 à 60 min, objectif de 0,75 à 1,5×, avec ou sans tendance).
- **Londres** : 100 %, sur 12 variantes (fin de fenêtre de 11:00 à 14:00, stop à 50-100 % du range).
- **Asie** : 89 % en calibrage et 100 % en contrôle, sur 18 variantes (entrée de 18:30 à 20:00, sortie de 01:00 à 03:00, stop de 0,5 à 1 ATR).

Les paramètres retenus sont au **milieu de plateaux**, pas sur des pics.

### 4.5 Sensibilités

- **Coûts.** L'avantage n'existe que si les coûts restent petits devant la volatilité.
  - En 2016, le spread médian valait 0,46 $ pour un or autour de 1 260 $, soit 2,7 % de l'ATR journalier (17 $).
  - En 2026, il vaut 0,18 $ pour un or autour de 4 500 $, soit 0,17 % de l'ATR (106 $). Le coût relatif a donc été divisé par 16, ou par 12 en incluant le slippage.
  - C'est pourquoi Billy aurait été quasi plat entre 2015 et 2021 avec les spreads de l'époque. Le garde-fou de coût (section 5.5) l'aurait alors tenu à l'écart.
- **Slippage**, avec le garde-fou actif :

| Slippage par exécution | Rendement annuel | Sharpe | DD max |
|---|---|---|---|
| 0,05 $ (hypothèse) | 13,5 % | 1,30 | −13,7 % |
| 0,10 $ | 10,8 % | 1,12 | −10,5 % |
| 0,20 $ | 3,7 % | 0,55 | −15,7 % |

- **Monte-Carlo** (4 000 tirages par blocs de 20 jours, coûts actuels) :
  - **sur 1 an** : rendement médian +12,8 % ; probabilité de perte 10 % ; drawdown médian −6,4 % ; 95e centile −11,9 % ; 99e centile −14,8 % ;
  - **sur 3 ans** : rendement médian +45 % ; probabilité de perte 1,5 % ; drawdown 95e centile −15,9 % ; 99e centile −20,1 %.

### 4.6 Détail par poche (coûts actuels, 2015-2026)

| | Asie | Londres | New York |
|---|---|---|---|
| Trades par an | 201 | 198 | 135 |
| Gagnants | 51 % | 44 % | 54 % |
| Gain moyen / perte moyenne | +0,20 R / −0,18 R | +1,18 R / −0,80 R | +0,84 R / −0,83 R |
| Profit factor | 1,15 | 1,14 | 1,18 |
| Durée moyenne (max) | 7 h (9 h 26) | 9 h 26 (13 h 50) | 2 h 31 (6 h 30) |
| Sorties | horaire 99,5 %, stop 0,5 % | horaire 61 %, stop 39 % | objectif 42 %, stop 34 %, horaire 24 % |

Sur l'ensemble de la période, les achats et les ventes sont positifs pour Londres comme pour New York. Seule exception : les ventes New York, nulles en 2015-2021 (−0,007 R), nettement positives ensuite (+0,128 R). Ces poches ne sont donc pas un pari déguisé sur la hausse de l'or.

| Rendement annuel (%) | 2015* | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026* |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Asie | 6,4 | 17,4 | 2,6 | −5,3 | 2,0 | −10,8 | 7,0 | 3,7 | 6,3 | 10,5 | 4,1 | 1,4 |
| Londres | 5,7 | 7,8 | 3,5 | 7,3 | 3,0 | 7,2 | −5,8 | 8,1 | −1,6 | 5,1 | −1,8 | 5,7 |
| New York | 0,1 | 7,2 | 7,4 | −8,3 | 19,4 | 3,7 | 2,3 | 10,5 | 2,3 | 8,6 | 5,6 | 3,2 |
| **Billy** | **12,2** | **32,4** | **13,6** | **−6,3** | **24,4** | **0,1** | **3,4** | **22,3** | **6,9** | **24,3** | **7,8** | **10,3** |

\* Années partielles : 2015 commence en août, 2026 s'arrête fin septembre. Les rendements sont des sommes simples, à 10 % de volatilité cible.

**Transparence.** L'exclusion des entrées Asie du dimanche soir a été décidée pour une raison de risque (section 5.1). Elle profite pourtant aussi d'un lundi faible en 2022-2026 (−0,019 R). Sans cette exclusion, le Sharpe total serait de 1,22 au lieu de 1,30.


### 4.7 Stop suiveur (ajouté le 8 octobre 2026)

But : sécuriser une partie du gain quand la tendance se retourne brusquement. Six variantes ont été testées par poche, aux coûts actuels avec le garde-fou : activation à +0,5 R ou +1 R, puis distance de 0,5, 1 ou 1,5 R. Le stop ne suit que les minutes terminées, une hypothèse prudente.

| Poche | Effet | Décision |
|---|---|---|
| Asie | Il ne se déclenche presque jamais (0 à 1 % des trades) : en 7 h, le prix s'éloigne rarement de +0,5 R face à un stop de 1 ATR. | Pas de stop suiveur |
| New York | Avec l'objectif 1×, aucun effet : l'objectif est atteint avant. Sans objectif, c'est moins régulier : Sharpe médian 0,68 / 0,84 contre 0,84 / 0,98. | Garder l'objectif |
| **Londres** | À **+1 R puis 1 R** : R moyen +0,081 / +0,059 contre +0,071 / +0,052, et Sharpe 0,99 / 0,77 contre 0,76 / 0,59 (calibrage / contrôle). Médiane des 6 variantes : Sharpe 0,96 / 0,69. À 0,5 R de distance, c'est pire : il sort sur les replis normaux. | **Retenu** |

Le gain vient surtout de la régularité ; le R moyen change peu. Le tableau de la section 4.6 est antérieur à cet ajout. Commande : `report.py suiveur`.

### 4.8 Sorties sur objectif (ajoutées le 12 octobre 2026)

Demande de l'utilisateur : chaque position vise un niveau de gain, et Billy sort dès qu'il est atteint.

**D'abord, la durée.** Raccourcir les positions ne paie pas (`duree.py`) :
- Londres fait l'essentiel de son gain après 5 h. Une sortie forcée à 4 h donne un Sharpe de 0,19 / 0,67, contre 0,99 / 0,77 pour le plan (calibrage / contrôle).
- New York a besoin d'environ 5 h.
- Couper les trades qui stagnent (à 1, 2, 3 ou 4 h, sous 0 ou +0,25 R) n'améliore aucune poche sur les deux périodes à la fois.
- Seule l'Asie supporte une sortie à 23:00 NY (Sharpe 0,54 / 0,91 contre 0,52 / 0,93).

**Ensuite, les objectifs** (`objectifs.py`). Le garde-fou est recalibré pour chaque variante, comme en §5.5.

| Poche | Objectif retenu | Trades à l'objectif | Sharpe calibrage / contrôle | Sans objectif | Voisinage |
|---|---|---|---|---|---|
| Asie | +0,25 ATR | 30 % | 0,75 / 0,72 | 0,51 / 0,93 | Pic isolé : 0,2 ATR donne 0,58 / 0,63 et 0,3 ATR 0,31 / 0,92 (garde-fou fixe). Attendre un peu moins que 0,25. |
| Londres | +1,5 × le range, stop suiveur gardé | 22 % | 0,79 / 0,76 | 0,99 / 0,77 | De 1,25 à 2 × le range : 0,71-0,79 / 0,68-0,76. L'objectif coûte sur la période de calibrage. |
| New York | +1 × le range (inchangé) | 42 % | 0,84 / 0,98 | 0,69 / 1,03 | 1 × reste le meilleur réglage. |

- **Les petits objectifs perdent de l'argent.** À +0,1 ATR en Asie (environ 8 $), le Sharpe tombe à −0,11 / −0,64 ; à +0,5 × le range à New York, à 0,03 / 0,82. Un objectif doit donc suivre la volatilité (ATR, range), jamais un montant fixe en dollars.
- **Garde-fou recalibré** (moitié du R brut moyen 2015-2021) : Asie 0,0081, Londres 0,0278, New York 0,0417.
- **Portefeuille** (`plan_objectif.py`, à risque égal) : 14,8 % par an, Sharpe 1,38, drawdown −10,9 %, contre 14,9 %, 1,41 et −11,6 % pour le v1 (§0). Les durées moyennes passent de 7,0 h à 5,9 h en Asie et de 8,1 h à 7,6 h à Londres.

**Conclusion.** À risque égal, le plan à objectifs est équivalent au v1, pas meilleur. Il est retenu parce qu'il encaisse les gains plus souvent, comme l'utilisateur le souhaite.

### 4.9 Lot calculé sur l'objectif et intérêts composés (12 octobre 2026)

**Règle** (`composes.py`) : `lot = solde × g ÷ distance de l'objectif`. Un objectif atteint rapporte donc +g du solde. Le solde est relu à chaque trade.

**Hypothèses.** Compte Standard Cent, positions de 0,01 oz, spread supposé égal à celui du Standard (0,26 $, contre 0,18 $ en Pro). Trades remis à l'échelle de la volatilité actuelle (ATR d'environ 80 $). Départ à 100 $ chaque mois de 2016 à 2025. Le cas « prudent » retire la moitié de l'avantage moyen de chaque poche.

| g | Médiane sur 12 mois | Cas prudent | Années en perte | Drawdown une fois sur 20 | Pire drawdown |
|---|---|---|---|---|---|
| 0,5 % | +3 % | +1 % | 28 % | −7 % | −10 % (25 % des trades sautés : lot trop petit à 100 $) |
| **1 %** | **+10 %** | +4 % | 13 % | −14 % | −23 % |
| **1,5 %** | **+17 %** | +5 % | 13 % | −21 % | −32 % |
| 2 % | +24 % | +9 % | 11 % | −28 % | −42 % |

Chiffres du plan v2.2 (point mort en Asie et à New York, suiveur progressif à Londres). Avec la v2.1, la médiane était plus basse (+9 % et +14 %) et le pire drawdown plus profond (−25 % et −34 %). Avec le plan v2, la médiane était de +11 % et +18 %, mais 27 à 29 % des années finissaient en perte. On s'arrête à 1,5 % : passer à 2 % ajoute 7 points de médiane, mais coûte 10 points de pire drawdown.

**Projection depuis 100 $.** Pour chaque horizon : mauvais cas (1 fois sur 10), médiane, bon cas (1 fois sur 10), puis cas prudent.

| Après | g = 1 % | g = 1,5 % |
|---|---|---|
| 6 mois | 95 / 105 / 118 $ (prudent 102 $) | 93 / 108 / 129 $ (prudent 105 $) |
| 1 an | 99 / 110 / 128 $ (prudent 104 $) | 98 / 117 / 144 $ (prudent 105 $) |
| 2 ans | 100 / 122 / 154 $ (prudent 110 $) | 100 / 141 / 189 $ (prudent 116 $) |
| 3 ans | 102 / 131 / 176 $ (prudent 112 $) | 106 / 157 / 232 $ (prudent 124 $) |

- **Sur 100 $, les intérêts composés restent modestes.** Le spread du compte Cent coûte environ la moitié de l'avantage. Ce qui fait vraiment grossir le compte, ce sont les versements : 20 $ par mois rapportent plus que doubler g.
- **Pire journée 2015-2026 : −5 g** (un stop Asie de −4 g, plus une autre perte). C'est la base du coupe-circuit journalier (§5.6).
- **Comparaison avec 0,01 lot à chaque signal** (`BILLY_MAX_RISK=1`, démo de 167 $) : 37 % des départs finissent ruinés en 12 mois, et 54 % dans le cas prudent (`plan_objectif.py`). Sur l'historique testé, la taille calculée sur l'objectif ne ruine jamais le compte.


### 4.10 Stop suiveur progressif (v2.1, 12 octobre 2026) et point mort (v2.2, 14 octobre 2026)

Demande de l'utilisateur : un stop suiveur « dynamique et progressif » qui sécurise le gain. Le 12 octobre, la vente Londres a atteint +24,54 $ (+0,64 R) à 12:38 UTC, puis s'est fermée à +7,82 $ à 20:30.

**Règle.** Dès que le meilleur gain atteint pa × la distance de l'objectif, le stop verrouille f0 de ce gain. La part verrouillée monte ensuite linéairement jusqu'à f1 à l'objectif.
- Le stop ne recule jamais.
- Tout se mesure en part de l'objectif, qui suit la volatilité du jour (ATR, range).
- Le calcul passe par la même fonction (`bt.stop_path`) en direct, en papier et en backtest.

**Grille fixée à l'avance** (`suiveur_progressif.py`) : pa = 25, 40 ou 60 % ; f0 → f1 = 30 → 70 % ou 50 → 80 %. Le garde-fou est recalibré pour chaque variante.

| Poche | Plan v2 : Sharpe calibrage / contrôle | Meilleure variante progressive | Trades gagnants |
|---|---|---|---|
| Asie | 0,75 / 0,72 | 60 %, 30 → 70 % : 0,82 / 0,43. Les autres font pire. | 54 % → 62 à 79 % |
| **Londres** | 0,79 / 0,76 | **25 %, 30 → 70 % : 0,68 / 0,81** | 51 % → 72 % |
| New York | 0,84 / 0,98 | 60 %, 50 → 80 % : 0,48 / 0,77. Toutes font pire. | 54 % → 62 à 77 % |

| Portefeuille (10 % de volatilité) | Trades gagnants | Rendement annuel | Sharpe | Drawdown max |
|---|---|---|---|---|
| Plan v2 | 53 % | 14,8 % | 1,38 | −10,8 % |
| **v2.1 : progressif à Londres seulement** | 60 % | 14,4 % | 1,36 | −10,9 % |
| Progressif sur les trois poches (meilleur réglage par poche) | 65 % | 12,0 % | 1,14 | −13,6 % |
| Progressif sur les trois poches, réglage le plus serré | 75 % | 6,3 % | 0,61 | −20,6 % |

**Ce qu'il faut en retenir.**
- Plus le stop verrouille tôt, plus il y a de trades gagnants, mais moins le robot gagne au total : les gains sont coupés, alors que les pertes vont toujours jusqu'au stop.
- **Recommandation** : Londres seulement (déclenchement à 25 %, verrou de 30 à 70 %), quasi neutre pour le portefeuille.
- **Retenu par l'utilisateur (12 octobre 2026, v2.1) : les trois poches**, avec le meilleur réglage de chacune.
  - Asie : 60 %, 30 → 70 %. Londres : 25 %, 30 → 70 %. New York : 60 %, 50 → 80 %.
  - Garde-fous recalibrés : Asie 0,0079, Londres 0,0216, New York 0,0332.
  - Prix à payer : 12,0 % par an au lieu de 14,8 % en backtest, Sharpe 1,14, drawdown −13,6 %.
  - En échange, 65 % des trades sont gagnants, et la courbe est plus régulière sur un petit compte : environ 15 % d'années en perte au lieu de 27 % (§4.9).
- Le 12 octobre, cette règle aurait verrouillé environ 9,7 $ à Londres, au lieu de 7,82 $.

**v2.2 (14 octobre 2026) : point mort en Asie et à New York.** Objectif précisé par l'utilisateur : « sécuriser les gains en cas de retournement de tendance brutale ». En direct, le suiveur sur les trois poches sortait sur des replis ordinaires : New York le 13/10 est sorti à +12,36 $, puis son objectif (+21,09 $) a été touché 40 minutes plus tard.

**Règle.** Dès pa du chemin vers l'objectif, le stop passe au prix d'entrée (f0 = f1 = 0), une seule fois. Un trade qui a fait ce chemin ne peut plus finir en perte, au glissement près, et garde la place d'aller à l'objectif. Mesure du risque visé (`retournement.py`) : les « gagnants devenus perdants », trades passés à mi-chemin de l'objectif puis clos à −0,1 R ou pire.

| Portefeuille (10 % de volatilité), suiveur de Londres gardé | Rendement annuel | Sharpe (calibrage / contrôle) | Drawdown max | Gagnants devenus perdants |
|---|---|---|---|---|
| Sans point mort | 14,4 % | 1,36 (1,30 / 1,44) | −10,9 % | 4,8 % |
| Point mort à 30 % | 12,0 % | 1,10 (1,06 / 1,15) | −14,3 % | 0 % |
| Point mort à 40 % | 10,3 % | 0,94 (0,73 / 1,17) | −19,3 % | 0 % |
| Point mort à 50 % | 12,7 % | 1,17 (1,00 / 1,38) | −11,4 % | 0 % |
| **Point mort à 60 % (v2.2)** | **13,5 %** | **1,25 (1,12 / 1,42)** | **−11,6 %** | **1,5 %** |
| Point mort à 70 % | 14,2 % | 1,33 (1,24 / 1,44) | −10,6 % | 2,7 % |
| Point mort à 80 % | 13,8 % | 1,29 (1,21 / 1,40) | −11,1 % | 3,8 % |
| Point mort à 90 % | 14,3 % | 1,35 (1,32 / 1,39) | −10,6 % | 4,4 % |
| *v2.1 : suiveur progressif sur les trois poches* | *12,0 %* | *1,14 (1,15 / 1,14)* | *−13,6 %* | *1,5 %* |

**Ce qu'il faut en retenir.**
- Un point mort trop tôt (30 à 50 %) se fait toucher par les retours normaux d'une cassure vers son niveau : il coupe des trades gagnants. Plus loin, un retour au prix d'entrée est un vrai retournement.
- Entre 60 et 90 %, les écarts relèvent du bruit. La courbe n'est pas régulière : creux à 40 %, et garde-fou recalibré à chaque variante.
- **Retenu le 14 octobre 2026 (v2.2) : point mort à 60 % en Asie et à New York, suiveur progressif gardé à Londres.**

**v3.0 (28 octobre 2026), choix de l'utilisateur : suiveur progressif de Londres (0,25 / 0,3 / 0,7) sur toutes les poches et sur le scalping.** Le point mort de l'Asie et de New York est remplacé. Backtest avec les garde-fous du moteur, 2015-2021 / 2022-2026 :

| Réglage | Sharpe | Rendement annuel | Drawdown | Gagnants | R par trade Asie / Londres / New York (2022-2026) |
|---|---|---|---|---|---|
| v2.2 (point mort Asie et NY) | 0,99 / 1,40 | 12,0 / 19,9 % | −10,7 / −14,5 % | 55 % | +0,010 / +0,039 / +0,073 |
| v3.0 (suiveur partout) | 0,89 / 0,86 | 9,1 / 9,5 % | −13,0 / −16,8 % | 76 % | +0,007 / +0,039 / +0,009 |

Le rendement 2022-2026 est à peu près divisé par deux, surtout à New York, dont les cassures reviennent souvent vers leur niveau avant de partir. Le choix a été présenté avec ces chiffres et retenu par l'utilisateur. Scalping : −0,114 R par trade sur 2022-2026 avec ce suiveur, contre −0,134 sans (§5.7).
  - Même protection que la v2.1 (1,5 % de gagnants devenus perdants).
  - 13,5 % par an au lieu de 12,0 %, Sharpe 1,25 au lieu de 1,14, drawdown −11,6 % au lieu de −13,6 %.
  - Garde-fous : Asie 0,0079, Londres 0,0216, New York 0,0297.
- En compte Cent à g = 1 % (§4.9) : médiane +10 % sur 12 mois, 13 % d'années en perte, pire drawdown −23 g, sous le seuil d'arrêt de −24 g. La v2.1 le dépassait (−25 g).

**v3.2 (10 novembre 2026), demande de l'utilisateur : point mort tôt, puis le suiveur progressif, sur les trois poches et le scalping.** Dès 3 $ de gain ou 30 % du chemin vers l'objectif (le premier atteint), le stop passe au prix d'entrée ; dès 60 %, le suiveur progressif de la v3.0 prend le relais (verrou de 30 % du meilleur gain, montant jusqu'à 70 % à l'objectif). Même fonction `bt.stop_path` (réglage à cinq valeurs : 0,3 / 3 $ / 0,6 / 0,3 / 0,7) en direct, en papier et en backtest ; test `tests/test_suiveur.py`. Motivation : en direct, 47 des 54 sorties SUIVEUR de la v3.0 ont rendu entre 0 et 0,46 R ; le verrou de 30 % dès 25 % du chemin sécurise peu. L'utilisateur veut d'abord ne plus perdre (point mort tôt), puis laisser courir. Backtest `retournement.py` (portefeuille à 10 % de volatilité, coûts actuels, garde-fou recalibré pour chaque variante ; les trois lignes sortent du même calcul, d'où une v3.0 un peu différente du tableau précédent) :

| Réglage | Rendement annuel | Sharpe | Drawdown max | Gagnants | Gagnants devenus perdants |
|---|---|---|---|---|---|
| v2.2 (point mort 60 % en Asie et à New York, suiveur Londres) | 13,5 % | 1,25 | −11,6 % | 55 % | 1,5 % |
| v3.0 (suiveur dès 25 % partout) | 7,7 % | 0,74 | −18,0 % | 75 % | 0,1 % |
| **v3.2 (point mort 3 $ ou 30 %, suiveur dès 60 %)** | **10,5 %** | **1,03** | **−15,2 %** | **35 %** | **0,0 %** |

| Sharpe par poche, 2015-2021 / 2022-2026 | v2.2 | v3.0 | v3.2 |
|---|---|---|---|
| Asie | 0,78 / 0,63 | 0,32 / 0,31 | 0,82 / 0,53 |
| Londres | 0,68 / 0,81 | 0,68 / 0,81 | 1,01 / 0,38 |
| New York | 0,49 / 1,03 | 0,38 / 0,16 | 0,26 / 0,52 |
| Scalping, R par trade (sans protection : −0,166 / −0,134) | | −0,119 / −0,114 | −0,132 / −0,113 |

**Ce qu'il faut en retenir.**
- Plus aucun trade passé à mi-chemin ne finit en perte (0,0 %) : c'est l'objet de la demande. Le prix : beaucoup de sorties au point mort, comptées perdantes du glissement (35 % de gagnants), et un rendement entre la v3.0 et la v2.2.
- Garde-fous recalibrés pour la v3.2 : Asie 0,0080, Londres 0,0318, New York 0,0246. Le moteur garde ceux de la v2.2 (0,0079 / 0,0216 / 0,0297), comme la v3.0 l'avait fait.

### 4.11 Plus de risque pour plus de gains ? (étude du 14 octobre 2026)

Proposition de l'utilisateur : prendre plus de risque, par exemple plusieurs positions et plus de lots « si l'analyse est sûre ». Étude sur le plan v2.2 : `plus_de_risque.py`.

**1. Lots plus gros : le gain visé par trade g** (compte Cent, départ 100 $, intérêts composés, mêmes hypothèses qu'au §4.9).

| g | Médiane 12 mois (prudent) | Années en perte | Pire drawdown | Drawdown ≤ −50 % | Médiane à 36 mois | Un stop Asie | Arrêt à −24 g |
|---|---|---|---|---|---|---|---|
| 1 % | +10 % (+4 %) | 13 % | −23 % | 0 % | 131 $ | −4 % | −24 % |
| 1,5 % | +17 % (+5 %) | 13 % | −32 % | 0 % | 157 $ | −6 % | −36 % |
| **2 %** | **+24 % (+9 %)** | 11 % | **−42 %** | 0 % | 178 $ | −8 % | −48 % |
| 3 % | +35 % (+10 %) | 15 % | −57 % | 2 % | 236 $ | −12 % | −72 % |
| 4 % | +45 % (+12 %) | 16 % | −69 % | 11 % | 299 $ | −16 % | −96 % |
| 5 % | +52 % (+12 %) | 20 % | −78 % | 32 % | 357 $ | −20 % | −120 % |
| 7 % | +55 % (+6 %) | 23 % | −89 % | 45 % | 459 $ | −28 % | −168 % |
| 10 % | +56 % (−8 %) | 33 % | −97 % | 86 % | 391 $ | −40 % | −240 % |

- Le gain croît avec g jusqu'à environ 7 % (optimum de croissance, ou critère de Kelly), puis baisse. Avec l'avantage divisé par 2 (cas prudent), l'optimum tombe vers 4-5 %, et le cas prudent devient perdant à 10 %.
- Au-delà de 2 %, le risque grimpe beaucoup plus vite que le gain prudent (+9 % à 2 %, +10 % à 3 %) et les coupe-circuits n'ont plus de sens (arrêt à −72 % du compte à 3 %).
- **La démo actuelle** (0,01 lot sur environ 200 $) vise déjà l'équivalent de g ≈ 10 % en Asie et à New York et 19 % à Londres : au-delà de l'optimum. La forte hausse de la 1re semaine est surtout de la variance.

**2. Miser plus quand l'analyse est « sûre ».** R moyen par condition à l'entrée, calibrage 2015-2021 / contrôle 2022-2026 :
- Asie : dans le sens de la tendance −0,004 / +0,018, contre +0,031 / −0,002 ; volatilité haute +0,006 / +0,014, basse +0,017 / +0,005.
- Londres : dans le sens de la tendance +0,065 / +0,044, contre +0,005 / +0,033 ; range large +0,057 / +0,032, étroit +0,019 / +0,037.
- New York : range étroit +0,077 / +0,053, large +0,041 / +0,123 ; volatilité haute +0,028 / +0,108, basse +0,059 / +0,033.
- Les écarts s'inversent d'une période à l'autre, ou restent dans le bruit (erreur type d'environ 0,05 R par groupe). **Aucune condition ne repère des trades « sûrs ».** L'avantage de Billy est statistique, sur des centaines de trades.

**3. Plusieurs positions : une 2e position à 60 % du chemin vers l'objectif** (stop au prix d'entrée de la 1re, même objectif, même heure de sortie).
- Asie : ajout sur 52 % des trades, +0,016 g / +0,011 g par ajout. Londres : 18 %, +0,081 / −0,012 g. New York : 58 %, −0,013 / +0,047 g.
- Espérance proche de zéro, de signe instable, pour un risque de 0,6 g par ajout. Monter g de 20 % rapporte autant, avec un risque connu.

**Conclusion.**
- Le seul levier qui rapporte plus est g : de 1 % à 2 %, la médiane passe de +10 % à +24 % par an, pour un pire drawdown de −42 % au lieu de −23 %. 2 % est le plafond raisonnable.
- Pas de taille « selon la confiance », pas de positions ajoutées.
- Les versements restent le moteur le plus sûr d'un petit compte (§4.9).

---

## 5. Règles de Billy (spécification exécutable)

### 5.0 Conventions communes

- **Horloges.** On utilise `America/New_York` pour la journée et la poche New York, et `Europe/London` pour la poche Londres, via `zoneinfo`. Aucun décalage n'est codé en dur. Le serveur Exness est en UTC.
- **Journée de trading J** : de 17:00 NY la veille à 17:00 NY le jour même.
  - Billy calcule lui-même les données journalières (clôture, ATR, tendance) à partir de bougies M1 ou H1 coupées à 17:00 NY.
  - **Il n'utilise pas les bougies D1 de MT5**, qui coupent à minuit UTC.
- **Indicateurs**
  - **ATR14** : moyenne des 14 derniers True Range journaliers, sur des journées complètes antérieures à J.
  - **Tendance(J)** : signe de (clôture de J−1 − SMA20 des clôtures jusqu'à J−1).
- **Prix**
  - Les signaux se calculent sur le bid, le prix affiché.
  - Les achats s'exécutent au ask et les ventes au bid.
- **Limites de positions**
  - Un trade au maximum par poche et par journée.
  - Deux positions simultanées au maximum (Londres et New York). La poche Asie ne chevauche jamais les deux autres.
- **Clôture forcée** de toute position à **16:30 NY**, même si son stop ou son objectif n'a pas été touché.

| Heure | New York | UTC / serveur Exness, été | UTC / serveur Exness, hiver |
|---|---|---|---|
| Entrée Asie | 19:00 | 23:00 | 00:00 |
| Sortie Asie | 02:00 | 06:00 | 07:00 |
| Range Londres | 00:00-08:00 Londres | 23:00-07:00 | 00:00-08:00 |
| Entrées Londres | 08:00-13:00 Londres | 07:00-12:00 | 08:00-13:00 |
| Range New York | 09:30-10:00 | 13:30-14:00 | 14:30-15:00 |
| Entrées New York | 10:00-12:00 | 14:00-16:00 | 15:00-17:00 |
| Clôture forcée | 16:30 | 20:30 | 21:30 |

Pendant les 2 à 3 semaines où les États-Unis et l'Europe ne changent pas d'heure le même jour, les heures UTC se décalent. `zoneinfo` gère ce cas automatiquement.

### 5.1 Poche Asie : « dérive de nuit »

1. **Jours d'entrée** : du lundi soir au jeudi soir (heure NY). **Pas d'entrée le dimanche soir** : c'est la réouverture hebdomadaire, la liquidité y est la plus mince. Exemple : le 9 août 2021 à 19:09 NY, l'or a chuté de 4,3 % en 9 minutes.
2. **Entrée** : à 19:00 NY, **achat** au marché.
3. **Stop** : entrée − 1,0 × ATR14. **Objectif** : entrée + 0,25 × ATR14 (§4.8). Les deux sont posés côté serveur.
   - **Protection des gains** (v3.2, §4.10) : dès 3 $ de gain ou 30 % du chemin vers l'objectif, le stop passe au prix d'entrée, côté serveur (point mort) ; dès 60 %, stop suiveur progressif comme à Londres (30 % du meilleur gain, jusqu'à 70 % à l'objectif).
4. **Sortie** : à 02:00 NY au marché, si ni le stop ni l'objectif n'ont été touchés.
5. **Garde-fou** : pas d'entrée si (spread + 0,10 $) / ATR14 > **0,0079**.
6. **Taille** (§5.4) : objectif atteint = +g. Le stop est touché environ 0,5 % du temps et coûte alors −4 g.

### 5.2 Poche Londres : « cassure du range asiatique »

1. **Range** : H et L, plus haut et plus bas du bid entre 00:00 et 08:00 heure de Londres de la journée J.
2. **Filtre** : on ne trade pas si H − L > 1,0 × ATR14.
3. **Entrée**, entre 08:00 et 13:00 Londres, sur le **premier** franchissement : bid ≥ H → **achat** au marché ; bid ≤ L → **vente** au marché. Le côté opposé est abandonné pour la journée.
4. **Stop** : côté opposé du range (L pour un achat, H + spread pour une vente). **Objectif** : 1,5 × la hauteur du range (§4.8). Les deux sont posés côté serveur.
   - **Protection des gains** (v3.2, §4.10) : dès 3 $ de gain ou 30 % de la distance de l'objectif, le stop passe au prix d'entrée (point mort) ; dès 60 %, le stop verrouille 30 % du meilleur gain, part qui monte ensuite jusqu'à 70 % à l'objectif, sans que le stop recule jamais. Le niveau est calculé sur les minutes terminées, puis Billy le déplace côté serveur, en gardant l'objectif. Si le prix a déjà franchi ce niveau, Billy ferme au marché. Il remplace le suiveur du 8 octobre (§4.7).
5. **Sortie** : à 16:30 NY, si ni le stop, ni le stop suiveur, ni l'objectif n'ont été touchés.
6. **Garde-fou** : (spread + 0,10 $) / distance du stop ≤ **0,0216** (recalibré pour le suiveur progressif).
7. **Taille** (§5.4) : objectif atteint = +g ; stop touché ≈ −0,67 g.

### 5.3 Poche New York : « ORB 09:30 »

1. **Range d'ouverture** : plus haut et plus bas du bid entre 09:30 et 10:00 NY.
2. **Sens autorisé** : achat seulement si Tendance(J) > 0, vente seulement si Tendance(J) < 0.
3. **Entrée**, entre 10:00 et 12:00 NY, sur le premier franchissement dans le sens autorisé, au marché.
4. **Stop** : côté opposé du range. **Objectif** : 1,0 × la hauteur du range. Les deux ordres sont posés côté serveur.
   - **Protection des gains** (v3.2, §4.10) : dès 3 $ de gain ou 30 % du chemin vers l'objectif, le stop passe au prix d'entrée, côté serveur (point mort) ; dès 60 %, stop suiveur progressif comme à Londres (30 % du meilleur gain, jusqu'à 70 % à l'objectif).
5. **Sortie** : à 16:30 NY si ni le stop ni l'objectif n'ont été touchés.
6. **Garde-fou** : (spread + 0,10 $) / distance du stop ≤ **0,0297** (recalibré pour le point mort).
7. **Taille** (§5.4) : objectif atteint = +g ; stop touché ≈ −g.

### 5.4 Taille de position (12 octobre 2026 : calculée sur l'objectif)

Formule :

`lots = arrondi_inférieur(solde × g / (distance_objectif_$ × 100), 0,01)`

- **g = gain visé par trade**, en part du solde : un objectif atteint rapporte +g, quelle que soit la poche.
  - **1 % en phase 1, puis 1,5 %** (§7). Réglage `BILLY_GAIN`.
  - Depuis la console, on applique ¼, ½ ou la totalité de g.
- **Intérêts composés** : le solde est relu à chaque trade. Les gains augmentent le lot suivant, les pertes le réduisent.
- **Perte au stop** = g × distance du stop ÷ distance de l'objectif, soit environ 4 g en Asie, 0,67 g à Londres et g à New York.
- **Si le résultat est inférieur au lot minimum, Billy ne prend pas le trade.** Il n'arrondit jamais vers le haut.
  - Sur un compte Standard Cent, le lot minimum vaut 0,01 oz. Avec 100 $ et g = 1 %, environ 1 % des trades seulement sont sautés (§4.9).
- **Petit compte démo Pro** (`BILLY_MAX_RISK`) : quand le lot calculé tombe sous 0,01 lot, Billy prend quand même 0,01 lot si la perte au stop reste sous ce plafond du solde (avec 1, toujours). **v3.4 (14 novembre 2026)** : le plafond vaut aussi pour le scalping, qui prenait 0,01 lot quel que soit le solde. Sur le compte réel de 10 $, un stop à 3 ATR M1 pesait 5 à 10 $, d'où les stop-out et les « no money » de novembre ; au-delà du plafond, le signal est écarté (`tests/test_sizing.py`). Étude du même jour (`research/scalp_affine.py`) : aucune variante du scalping n'est gagnante après coûts sur 2015-2026.
  - Valable sur les comptes démo uniquement.
  - Les coupe-circuits en % sont alors désactivés.
- **Pas de plafond d'exposition** : la marge n'est jamais limitante. Le levier est de 1:2000 en démo et illimité en Cent ; même à 1:200 pendant la marge renforcée, une position de 10 fois l'equity n'immobilise que 5 % du solde.

### 5.5 Garde-fou de coût (la partie « dynamique »)

Pour chaque trade, on calcule le coût en multiple du risque :

`coût_R = (spread + 2 × 0,05 $) / distance_stop`

- Si `coût_R` dépasse la moitié de l'avantage brut mesuré de la poche en 2015-2021, Billy s'abstient.
- Quand la volatilité baisse ou que le spread s'élargit, Billy trade donc moins ; il ne force jamais.
- **Effet mesuré sur les spreads historiques** : il ramène le drawdown 2015-2021 de −30 % à −13 % (plan v1).
- **Seuils du plan v2.2**, recalibrés le 14 octobre 2026 pour les objectifs (§4.8), le suiveur progressif et le point mort (§4.10) : Asie 0,0079, Londres 0,0216, New York 0,0297.

### 5.6 Limites globales (coupe-circuits)

Les trois premiers seuils sont proportionnels au gain visé g (valeurs à g = 1 %, puis à g = 1,5 %). Ils sont placés juste au-delà des pires cas de 2015-2026 (§4.9).

| Déclencheur | Action |
|---|---|
| Perte du jour (réalisée + latente) ≤ −6 g (−6 % / −9 %) | Tout fermer, plus de trade jusqu'à la journée suivante. Le pire jour historique est −5 g. |
| Drawdown ≤ −18 g depuis le plus haut (−18 % / −27 %) | Gain visé divisé par 2 jusqu'à un nouveau plus haut. Arrive environ une année sur 20. |
| Drawdown ≤ −24 g (−24 % / −36 %) | **Arrêt complet** et revue. Le pire drawdown historique est d'environ −22 g (plan v2) et −23 g à g = 1 % avec le plan v2.2. La v2.1 atteignait −25 g : ce seuil s'y serait déclenché une fois. |
| Après au moins 100 trades réels d'une poche, R moyen < 0 avec t < −2 | Suspendre la poche |
| Slippage moyen mesuré > 0,15 $ par exécution | Suspendre la poche Asie (la plus sensible), puis revue |
| Ordre de clôture refusé | Nouvel essai toutes les 5 s, alerte Telegram immédiate |

### 5.7 Option scalping (28 octobre 2026, à la demande de l'utilisateur)

Éteinte par défaut, trois boutons (console : « Scalping » ; appli : Réglages). Mêmes armement et compte que les trois poches.

| Bouton | Effet |
|---|---|
| Éteint | Billy classique : Asie, Londres et New York, sans scalping |
| Combiné | les trois poches et le scalping |
| Pur (31 octobre 2026, à la demande de l'utilisateur) | uniquement le scalping : plus d'entrée sur les trois poches, leurs positions ouvertes vont à leur terme. Une cassure franchie pendant ce mode n'est pas rattrapée en revenant au mode combiné ou éteint |

Le mode pur revient à ne garder que la partie perdante au backtest ci-dessous, sans l'avantage des trois poches.

| Règle | Valeur |
|---|---|
| Signal (minute terminée) | clôture à plus de 2,5 ATR M1 (14 min) de l'EMA20 M1 : achat en dessous, vente au-dessus ; seulement dans le sens de la tendance du moment, prix en hausse sur 1 h et sur 4 h pour un achat, en baisse pour une vente (v3.3) |
| Stop / objectif | 3 ATR M1 / 2× le stop, posés côté serveur |
| Sortie | au plus tard 60 min après l'entrée |
| Entrées | 07:00-20:00 UTC, spread ≤ 0,30 $, historique sans trou sur 300 min, pas les jours de clôture anticipée |
| Taille | 0,01 lot fixe, quel que soit le niveau de risque |
| Limites | une position à la fois ; arrêt pour la journée après 20 trades ou −4 R ; coupe-circuits du §5.6 |
| Notifications | pas de message par trade : une ligne dans le point de marché et dans le bilan |

**Backtest (étude du 28/10) : perdant.** Sur 36 réglages testés sur oct. 2026, 35 perdent. Ce réglage, le moins mauvais, rejoué avec le simulateur du backtest (entrée au marché à la minute suivante, comme le moteur, plafonds du jour compris) : **−0,166 R par trade sur 2015-2021, −0,134 R sur 2022-2026**, environ 280 trades par mois ; 62 % des trades sortent au stop, 19 % à l'objectif ; −0,06 R avant coûts, et 0,09 R de coût par trade. Une 1re estimation (−0,06 R, entrée au prix de clôture du signal) était trop optimiste.

Combinaison avec les poches (`research/scalp_combine.py`) : aucune variante n'est positive. La moins mauvaise, scalper seulement pendant une position de Londres ou de New York et dans son sens, perd −0,131 / −0,112 R par trade. Les autres : dans le sens de la tendance 20 j −0,127 / −0,112 R, contre elle −0,167 / −0,157, même sens qu'une poche ouverte −0,155 / −0,136, rien pendant une poche −0,154 / −0,140, pause après une poche à −0,5 R −0,169 / −0,138. Le scalping dégrade toujours le portefeuille (Sharpe du plan seul : 0,99 / 1,40). Signal du moteur identique au backtest (vérifié sur 4 429 minutes d'octobre). Test : `tests/test_scalp.py`.

**v3.3 (10 novembre 2026), demande de l'utilisateur : « éviter de trader contre la tendance, éviter les retournements brusques ; même s'il y a une forte impulsion, vérifier la tendance du moment ».** Le retour vers la moyenne prend l'impulsion à rebours par construction. Règle ajoutée : un repli ne s'achète que si le prix est plus haut qu'il y a 1 h et qu'il y a 4 h (une pointe ne se vend que s'il est plus bas), les deux horizons d'accord ; sinon l'écart est une impulsion qu'on laisse passer. Grille (`research/scalp_tendance.py`, protection v3.2, plafonds du jour, R par trade et Sharpe 2015-2021 / 2022-2026) :

| Filtre de tendance du moment | Trades par an | R par trade | Sharpe |
|---|---|---|---|
| Aucun (v3.2) | 3 585 | −0,132 / −0,113 | −8,4 / −7,3 |
| Prix en hausse (achat) ou en baisse (vente) sur 1 h | 814 | −0,068 / −0,098 | −2,0 / −2,4 |
| Prix au-dessus (achat) ou sous (vente) l'EMA200 M1 | 807 | −0,093 / −0,092 | −2,7 / −2,1 |
| EMA50 et EMA200 M1 du même côté depuis 2 h | 1 388 | −0,130 / −0,093 | −4,8 / −3,1 |
| Tendance 20 jours (celle de New York) | 2 462 | −0,113 / −0,103 | −5,5 / −4,7 |
| **1 h et 4 h d'accord (v3.3)** | **474** | **−0,081 / −0,087** | **−1,9 / −1,6** |
| 1 h et EMA200 d'accord | 410 | −0,082 / −0,093 | −1,7 / −1,5 |
| Contre la tendance 1 h | 3 539 | −0,129 / −0,106 | −8,1 / −6,7 |
| Entrée dans le sens de l'impulsion (momentum), avec la tendance 4 h | 3 033 | −0,109 / −0,087 | −6,1 / −4,7 |

**Ce qu'il faut en retenir.**
- Aucun filtre ne rend le scalping gagnant : le coût d'un aller-retour (0,09 R) reste supérieur à l'avantage. Les filtres de tendance retirent surtout de mauvais trades : la perte par trade baisse d'un quart à un tiers, et le nombre de trades passe de 13 à 2 par jour.
- Retenu : 1 h et 4 h d'accord, le plus régulier entre calibrage et contrôle, et calculable en direct à l'identique (deux différences de prix, aucune moyenne à initialiser).
- Signal du moteur identique au backtest sur les 30 157 minutes de septembre 2026 : 32 signaux de part et d'autre, aucun écart (897 signaux sans le filtre ce mois-là).
- Par heure d'entrée (UTC), avec ce type de filtre, les tranches 09-11 h et 13-15 h sont proches de zéro (−0,02 à +0,04 R), 11-13 h et 19-21 h les pires (−0,16 à −0,28 R sur 2022-2026). Échantillons trop petits pour en faire une règle.

## 6. Exécution

- **Compte** :
  - **Démo Exness Pro** pour la validation technique (le compte actuel), sans commission, avec le spread mesuré de ce backtest.
  - **Réel : Exness Standard Cent** (`XAUUSDc`, MT5). C'est le seul compte où un petit capital peut suivre le plan.
    - Sa plus petite position vaut 0,01 oz, contre 1 oz ailleurs. Le solde y est affiché en cents (100 $ = 10 000 USC).
    - Son spread est supposé égal à celui du Standard (0,26 $, contre 0,18 $ en Pro), ce qui coûte environ la moitié de l'avantage (§4.9). Il faudra le mesurer.
    - **Exness ne propose pas de démo Standard Cent** : ce compte n'existe qu'en réel ([aide Exness](https://get.exness.help/hc/en-us/articles/360010683800-Are-demo-accounts-available-for-all-account-types)).
  - Au-delà de quelques dizaines de milliers de dollars, le compte Pro redevient le meilleur choix. Le Raw Spread est environ 12 % moins cher, mais facture une commission par lot. Le Standard est déconseillé : son spread est 1,4 fois plus large.
- **Déclenchement des entrées** : Billy surveille le prix toutes les secondes via RPyC et envoie un **ordre au marché** au moment du signal.
  - Le stop et l'objectif partent **dans la même requête**, côté serveur : l'objectif est atteint même si Billy est hors ligne.
  - **Si Billy est hors ligne, il n'y a pas d'entrée : l'échec est sans risque.** Les positions déjà ouvertes restent protégées par leur stop serveur.
  - Au redémarrage, Billy rapproche ses positions (par magic number) et rattrape toute sortie horaire dépassée.
- **Identification** : magic numbers 7101 (Asie), 7102 (Londres) et 7103 (New York), avec les commentaires `billy-asie`, `billy-londres` et `billy-ny`.
- **Erreurs d'envoi** :
  - requote ou prix changé : jusqu'à 3 nouveaux essais en 5 s, puis abandon et alerte ;
  - marché fermé ou symbole indisponible : abandon et alerte.
- **Journal** : pour chaque ordre, on enregistre le prix demandé et le prix obtenu (slippage), le spread, la latence, le code retour, ainsi que le R réalisé à la clôture.
- **Annonces** : pas de filtre en v1. Le backtest inclut tous les jours d'annonce. On mesure le slippage autour des annonces (10:00 NY, FOMC) et on ajoute un filtre seulement si ce coût le justifie.

## 7. Validation avant l'argent réel

1. **Fidélité du code.** Le moteur de signaux de Billy, rejoué sur 2024-2026, doit reproduire les trades du backtest de recherche (au moins 95 % identiques à la minute près). Plan v2 : 1 499 trades sur 1 499 identiques.
2. **Démo Exness Pro** (0,01 lot à chaque signal avec `BILLY_MAX_RISK=1`), et en parallèle une **instance d'essai** (observation, 10 000 $ papier, lot calculé sur l'objectif), pendant au moins **2 semaines** :
   - aucun incident technique ;
   - les objectifs sont posés et atteints côté serveur ;
   - 100 % des positions sont à plat à 16:30 NY ;
   - les signaux sont identiques à ceux du backtest du même jour.
3. **Réel sur un compte Standard Cent**, avec le capital de départ, **g = 1 %**, pendant au moins **3 mois (environ 130 trades)**.
   - **Critères clés : spread réel ≤ 0,30 $ et slippage moyen ≤ 0,10 $ par exécution.**
   - R moyen de chaque poche dans l'intervalle de confiance du backtest.
   - Branchement : `SYMBOL=XAUUSDc`, `BILLY_ALLOW_REAL=1`, identifiants du compte dans le terminal MT5. Il faudra aussi afficher les montants en dollars, car le compte Cent compte en cents (USC).
4. **g = 1,5 %** si ces critères sont tenus.

**Pourquoi le compte Cent.** Sur un compte Pro, le lot minimum vaut 1 oz. La taille calculée n'y atteint 0,01 lot que lorsque solde × g dépasse la distance de l'objectif × 1 oz. Avec g = 1 % et les objectifs d'octobre 2026, il faut environ 1 400 $ pour New York (objectif ≈ 14 $), 2 000 $ pour l'Asie (≈ 20 $) et 5 700 $ pour Londres (≈ 57 $). Prendre 0,01 lot malgré tout revient au mode `BILLY_MAX_RISK`, qui ruine un petit compte une fois sur trois à une fois sur deux en un an (§4.9).

## 8. Architecture de Billy

- **Un service Python unique**, une boucle d'une seconde, avec quelques modules :
  - horloge et sessions ;
  - signaux des 3 poches, en **réutilisant les fonctions testées de `research/backtest.py`** pour que backtest et production ne divergent pas ;
  - risque, taille et garde-fou ;
  - courtier (pont RPyC vers le terminal MT5) ;
  - journal SQLite ;
  - alertes Telegram.
- **Terminal MT5 dédié.** Un terminal ne connecte qu'un compte : Billy a son propre conteneur (`mt5/`) et son propre compte, sans mélange de positions.
- **Déploiement** : Docker Compose (`docker-compose.yml`), ports liés à `127.0.0.1` seulement, `restart: unless-stopped`, healthcheck, secrets dans `.env` en chmod 600.
- **Supervision** via Telegram (votre propre bot, en envoi seulement) :
  - chaque entrée et sortie, avec R et slippage ;
  - un rapport quotidien à 17:00 NY ;
  - un point de marché toutes les 2 h, marché ouvert (prix, ce que chaque poche attend pour entrer, positions, compte) ;
  - toutes les alertes de coupe-circuit.
- **Console web** sur `http://localhost:8000` (React, WebSocket, connexion par mot de passe). On y trouve l'interrupteur Observation / Armé, le niveau de risque (¼, ½, 1×), le bouton « tout clôturer », les trois poches, les coupe-circuits, le graphique, les positions, l'historique, le journal et ce plan.
- **Branchement MT5** sur le terminal du conteneur `mt5` (pont RPyC). Les positions de Billy sont identifiées par leurs numéros magiques (7101 à 7104), donc jamais confondues avec des positions manuelles ou d'un autre robot.
  - Les ordres passent par `call("order_send", **champs)`. Le module MetaTrader5 du terminal refuse un dict positionnel.
  - Le remplissage accepté par Exness est FOK.
- **Mode observation par défaut** : trades papier sur `PAPER_CAPITAL` (25 000 $ par défaut). Une fois armé, Billy trade sur le compte du terminal (comptes démo uniquement, sauf `BILLY_ALLOW_REAL=1`) et dimensionne sur son solde (§5.4).
- **Environnements** : une instance d'essai peut tourner à côté de la vraie avec `BILLY_PAPER_ONLY=1` (observation sur capital papier, armement refusé), branchée sur le même terminal MT5.

## 9. Limites et risques connus

- **Biais de sélection.** 218 configurations ont été testées, et 2022-2026 a servi à juger la robustesse : ce n'est plus un hors-échantillon vierge. **Le vrai test, c'est la démo puis le réel réduit.**
- **Dépendance aux coûts.** Rapporté à la volatilité, le coût d'un trade Exness a été divisé par 12 à 16 depuis 2016. Une remontée durable (ou une volatilité qui s'effondre) réduirait l'avantage. Le garde-fou limite alors les pertes, mais il ne crée pas d'avantage.
- **Liquidité de nuit.** Lors d'un krach éclair, le stop de la poche Asie peut être exécuté bien plus bas que prévu : la perte peut alors dépasser 4 g (4 % du solde à g = 1 %).
- **Régime de marché.** Les cassures profitent des marchés actifs. Un or durablement calme réduit l'activité et les gains (2020-2021 : +0,1 % et +3,4 %).
- **Infrastructure.** Wine, MT5 et RPyC forment le maillon fragile (déconnexions). La règle « hors ligne = pas d'entrée » et le stop serveur en limitent l'impact.
- **Granularité des données.** Les ticks sont agrégés en M1, et l'ordre des événements à l'intérieur d'une minute est supposé défavorable. L'exécution réelle peut différer.
- **Contexte.** Selon les données publiées par les brokers, 74 à 89 % des comptes CFD particuliers perdent de l'argent ([ESMA](https://www.esma.europa.eu/node/84933)). Ce plan est un outil de décision, pas une promesse de rendement.

## 10. Feuille de route

| Étape | Contenu | Livrable |
|---|---|---|
| 1. Fait | Recherche, backtests, plan | Ce document, `research/` |
| 2. Fait | Billy v1 en mode papier : moteur, journal SQLite, tableau de bord | `billy/`, `docker-compose.yml` |
| 3. Fait | Test de fidélité : 5 942 trades sur 5 945 identiques depuis 2016 ; les 3 restants sont des jours fériés où le live s'abstient | `tests/test_fidelite.py` |
| 3 bis. Fait | Exécution réelle sur le compte démo Pro (6 octobre), 0,01 lot à chaque signal | v1.0.0 |
| 3 ter. Fait | Plan v2 : objectifs, lot calculé sur l'objectif, intérêts composés ; versionnage et instance d'essai (12 octobre) | v2.0.0, §4.8, §4.9 |
| 4 | Démo Pro et instance d'essai, 2 semaines (§7.2) | Bilan hebdomadaire |
| 5 | Réel Standard Cent à g = 1 %, 3 mois | Mesure du spread et du slippage, décision go / no-go |
| 6 | g = 1,5 % | Revue trimestrielle |

## 11. Reproduire la recherche

```bash
# depuis la racine du dépôt
uv venv .venv && uv pip install --python .venv/bin/python pandas numpy matplotlib rpyc
cd research
../.venv/bin/python fetch_ticks.py XAUUSD 2015   # ~30 min, ~3,4 Go téléchargés, 360 Mo conservés
../.venv/bin/python test_backtest.py             # auto-contrôle du simulateur
../.venv/bin/python backtest.py diag             # dérives par session et par heure
../.venv/bin/python backtest.py grid             # 218 configurations × 3 régimes de coûts (~25 min)
../.venv/bin/python summary.py                   # robustesse par famille
../.venv/bin/python report.py robust             # voisinage des paramètres
../.venv/bin/python report.py final              # règles finales, Monte-Carlo, graphique
../.venv/bin/python report.py suiveur            # stop suiveur contre le plan (§4.7)
../.venv/bin/python duree.py                     # durée de détention (§4.8)
../.venv/bin/python objectifs.py                 # objectifs par poche et voisinage (§4.8)
../.venv/bin/python plan_objectif.py             # plan v2 contre v1, petit compte à 0,01 lot (§4.8, §4.9)
../.venv/bin/python composes.py                  # lot calculé sur l'objectif, intérêts composés (§4.9)
../.venv/bin/python suiveur_progressif.py        # stop suiveur progressif par poche (§4.10)
../.venv/bin/python retournement.py              # point mort contre suiveur : gagnants devenus perdants (§4.10)
../.venv/bin/python plus_de_risque.py            # plus gros lots, analyse « sûre », positions ajoutées (§4.11)
```

## Sources

- Exness, centre d'aide : [Swap](https://get.exness.help/hc/en-us/articles/360014709151-About-swap), [Statut swap-free](https://get.exness.help/hc/en-us/articles/4402341895570), [Marge renforcée (HMR)](https://get.exness.help/hc/en-us/articles/20618327917596-Higher-Margin-Requirements-HMR), [Horaires](https://get.exness.help/hc/en-us/articles/4405235684498-Instrument-trading-hours), [Types de comptes](https://get.exness.help/hc/en-us/articles/360013782240-Trading-account-types), [Compte Pro](https://get.exness.help/hc/en-us/articles/17537794560540), [Compte Standard Cent](https://get.exness.help/hc/en-us/articles/17537782786588-Standard-Cent-account), [Démos par type de compte](https://get.exness.help/hc/en-us/articles/360010683800-Are-demo-accounts-available-for-all-account-types)
- Exness, archive de ticks : `https://ticks.ex2archive.com/ticks/XAUUSD/AAAA/MM/Exness_XAUUSD_AAAA_MM.zip`
- Blose, Gondhalekar & Kort (2018), *Overnight versus day returns in gold and gold related assets*, Journal of Economics and Finance 42(3) : [lien](https://link.springer.com/article/10.1007/s12197-017-9403-0)
- Gao, Han, Li & Zhou (2018), *Market intraday momentum*, Journal of Financial Economics : [lien](https://www.sciencedirect.com/science/article/abs/pii/S0304405X18301351)
- Li, Sakkas & Urquhart, *Intraday time series momentum: Global evidence and links to market characteristics* : [lien](https://www.sciencedirect.com/science/article/abs/pii/S138641812100001X)
- Elder, Miao & Ramchander (2012), *Impact of macroeconomic news on metal futures*, Journal of Banking & Finance : [lien](https://econpapers.repec.org/RePEc:eee:jbfina:v:36:y:2012:i:1:p:51-65)
- Iwatsubo, Watkins & Xu (2018), *Intraday seasonality… platinum and gold futures in Tokyo and New York* : [lien](https://ideas.repec.org/p/eti/dpaper/17120.html)
- Caminschi & Heaney (2014), *Fixing a leaky fixing: short-term market reactions to the London PM gold price fixing*, Journal of Futures Markets : [lien](https://www.semanticscholar.org/paper/Fixing-a-Leaky-Fixing:-Short%E2%80%90Term-Market-Reactions-Caminschi-Heaney/96d5e23ab56e071ba3f646dedb60f4b08723c5cc)
- Bailey, Borwein, López de Prado & Zhu (2017), *The probability of backtest overfitting* : [lien](https://escholarship.org/uc/item/4w1110bb)
- Harvey & Liu, *Backtesting* : [lien](https://people.duke.edu/~charvey/backtesting/)
- Harvey, Hoyle, Korgaonkar, Rattray, Sargaison & Van Hemert (2018), *The impact of volatility targeting* : [lien](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=3175538)
- ESMA, restrictions sur les CFD pour les particuliers : [lien](https://www.esma.europa.eu/node/84933)
