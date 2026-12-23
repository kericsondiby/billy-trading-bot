# `frontend/` : console web de Billy

Application React 18 + TypeScript + Vite + Tailwind CSS. Elle est compilée dans l'image `billy` (étape `front`
du `Dockerfile` racine) puis servie par le même processus que l'API, sur http://localhost:8000. Il n'y a donc ni
serveur web séparé, ni CORS à régler.

## Deux interfaces dans la même appli

| Routes | Pour | Code |
|---|---|---|
| `/`, `/history`, `/accounts`, `/login` | Ordinateur : console complète | `src/pages/`, `src/components/` |
| `/app/*` | Téléphone : PWA installable (accueil, graphique, historique, journal, comptes, menu) | `src/pwa/` |

La console de bureau montre :

- à gauche, l'interrupteur **Moteur** (observation / armé), le compte, le niveau de risque, le scalping et le
  bouton « tout clôturer » ;
- au centre, les **trois poches** (ce que chacune attend, ce qu'elle a fait aujourd'hui, pourquoi elle s'est
  abstenue), le graphique du prix avec les niveaux de cassure et les positions, la journée en cours et le journal ;
- la page **Historique** (trades, R, résultats par poche) et la page **Comptes** (comptes MT5, compte actif).

Dans la PWA, l'armement se confirme d'un second appui sur une feuille qui nomme le compte et le gain visé. La PWA suit les règles de
[`../DESIGN.md`](../DESIGN.md).

## Développer

```bash
docker compose up -d           # l'API sur :8000 (ou uvicorn billy.web:app --port 8000 depuis la racine)
cd frontend
npm ci
npm run dev                    # http://localhost:5173 ; /api et /ws sont proxifiés vers :8000 (vite.config.ts)
```

| Commande | Effet |
|---|---|
| `npm run build` | `tsc -b && vite build` vers `dist/` (servi par `billy/web.py` s'il existe) |
| `npm run lint` | ESLint |
| `npm run preview` | Sert le build |

`VITE_API_BASE_URL` (voir `.env.example`) ne sert que si l'API est sur une autre origine sans le proxy de Vite.
Vide, les requêtes partent vers la même origine.

## Organisation du code

- `src/api/` : client `fetch` typé (`credentials: 'include'` pour le cookie de session) et types du contrat de
  l'API (`types.ts`, à garder alignés sur `billy/web.py` et `engine.status()`).
- `src/store/statusStore.ts` : état en direct (Zustand). Les composants s'abonnent par sélecteur : un nouvel état
  ne redessine que ce qui a changé.
- `src/hooks/useWebSocket.ts` : connexion à `/ws` avec reconnexion progressive (30 s au plus), et repli sur
  `GET /api/status` toutes les 3 s si le WebSocket est indisponible.
- `src/hooks/useAuth.tsx` : session (`login`, `logout`, `me`) ; `ProtectedRoute` renvoie vers `/login`.
- `src/hooks/useXauChart.ts`, `src/components/PriceChart.tsx` : graphique [lightweight-charts](https://github.com/tradingview/lightweight-charts)
  4.2, alimenté par les bougies MT5 de `/api/chart-data`. Les couleurs viennent des jetons CSS du thème.
- `src/index.css`, `tailwind.config.js` : jetons de couleur (thèmes clair et sombre par la classe `.dark`).
  Le vert et le rouge ne servent qu'aux gains et aux pertes ; la couleur laiton ne marque que l'état armé.
- `public/sw.js`, `public/manifest.webmanifest` : service worker et manifeste de la PWA.
