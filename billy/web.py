"""Billy — serveur web API JSON + console React compilée.

Authentification par mot de passe unique et cookie de session signé, WebSocket /ws
qui pousse l'état toutes les 1,5 s, commandes armer / niveau de risque / tout clôturer. Le moteur
tourne dans un thread unique : lancer avec un seul worker.
"""
import asyncio
import hmac
import json
import logging
import mimetypes
import os
import threading
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

import markdown
from fastapi import Depends, FastAPI, HTTPException, Query, Request, WebSocket, status
from fastapi.responses import FileResponse, HTMLResponse, RedirectResponse
from pydantic import BaseModel, Field
from starlette.middleware.sessions import SessionMiddleware
from starlette.websockets import WebSocketDisconnect

from billy.engine import TF_CODES, Engine

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("billy.web")
ROOT = Path(__file__).resolve().parent.parent
mimetypes.add_type("application/manifest+json", ".webmanifest")  # manifeste de la PWA
DIST = (ROOT / "frontend" / "dist").resolve()
ADMIN_PASSWORD = os.environ["ADMIN_PASSWORD"]  # obligatoires : pas de valeur par défaut pour un moteur qui passe des ordres
SECRET_KEY = os.environ["SECRET_KEY"]
SESSION_KEY = "logged_in"
engine = Engine()


@asynccontextmanager
async def lifespan(app):
    threading.Thread(target=engine.run, name="moteur", daemon=True).start()
    yield


app = FastAPI(title="Billy", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(SessionMiddleware, secret_key=SECRET_KEY, session_cookie="billy_session",
                   max_age=7 * 24 * 3600, same_site="lax",
                   https_only=os.getenv("SESSION_HTTPS_ONLY", "true") == "true")


def logged_in(request: Request) -> bool:
    return bool(request.session.get(SESSION_KEY))


async def login_required(request: Request):
    if not logged_in(request):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Unauthorized")


# --- authentification (comparaison à temps constant, verrouillage par IP) ---
MAX_ATTEMPTS, LOCKOUT_SECONDS, WINDOW_SECONDS = 8, 300, 900
_attempts: dict[str, list[float]] = {}
_attempts_lock = threading.Lock()


class LoginRequest(BaseModel):
    password: str = Field(max_length=512)


@app.post("/api/auth/login")
async def login(payload: LoginRequest, request: Request):
    ip = request.client.host if request.client else "inconnue"
    now = time.time()
    with _attempts_lock:
        recent = [t for t in _attempts.get(ip, []) if now - t < WINDOW_SECONDS]
        _attempts[ip] = recent
        if len(recent) >= MAX_ATTEMPTS and (wait := LOCKOUT_SECONDS - (now - recent[-1])) > 0:
            raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS,
                                f"Trop de tentatives échouées. Réessayez dans {int(wait) + 1} s.")
    if hmac.compare_digest(payload.password.encode(), ADMIN_PASSWORD.encode()):
        with _attempts_lock:
            _attempts.pop(ip, None)
        request.session.clear()  # nouvel identifiant de session à la connexion
        request.session[SESSION_KEY] = True
        engine.event("Accès accordé. Session ouverte.")
        return {"success": True}
    with _attempts_lock:
        _attempts.setdefault(ip, []).append(now)
    engine.event(f"[Risque] Tentative de connexion échouée depuis {ip}")
    raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Identifiants invalides")


@app.post("/api/auth/logout")
async def logout(request: Request):
    request.session.clear()
    return {"success": True}


@app.get("/api/auth/me")
async def me(request: Request):
    return {"authenticated": logged_in(request)}


# --- état et données ---
@app.get("/api/health")
@app.get("/health")
async def health():
    return {"status": "ok", "mt5": engine.status.get("mt5", engine.mt5_state)}


@app.get("/api/status", dependencies=[Depends(login_required)])
async def get_status():
    return engine.status


@app.get("/api/chart-data", dependencies=[Depends(login_required)])
def chart_data(tf: str = Query("M5")):
    if tf not in TF_CODES:
        raise HTTPException(400, f"Unité invalide. Valeurs : {', '.join(TF_CODES)}")
    return engine.chart(tf)


@app.get("/api/history/deals", dependencies=[Depends(login_required)])
def deals():
    # trades papier, et trades réels du compte actif
    rows = engine.db.execute("SELECT * FROM trades WHERE t_out IS NOT NULL AND (paper=1 OR account IS NOT DISTINCT FROM ?) "
                             "ORDER BY t_out DESC LIMIT 500", (engine.login,)).fetchall()
    return [{"ticket": r["ticket"] or r["id"], "type": "BUY" if r["side"] > 0 else "SELL", "volume": r["lots"],
             "price": r["px_out"], "profit": r["pnl"], "time": r["t_out"], "sleeve": r["sleeve"],
             "entry_price": r["px_in"], "entry_time": r["t_in"], "reason": r["reason"], "r": r["r"],
             "paper": bool(r["paper"])} for r in rows]


# --- commandes ---
@app.post("/api/bot/toggle", dependencies=[Depends(login_required)])
def toggle():
    try:
        error = engine.set_active(not engine.active)
    except Exception as e:  # pont RPyC coupé, terminal qui ne répond pas
        log.exception("armement")
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"Le terminal MT5 ne répond pas : {e}") from e
    if error:
        raise HTTPException(status.HTTP_409_CONFLICT, error)
    return {"success": True, "active": engine.active}


class RiskRequest(BaseModel):
    risk: float = Field(gt=0, le=10)  # multiplicateur du gain visé, ramené au niveau autorisé le plus proche


@app.post("/api/risk", dependencies=[Depends(login_required)])
def set_risk(payload: RiskRequest):
    return {"success": True, "risk": engine.set_risk_level(payload.risk)}


class AlgoRequest(BaseModel):
    enable: bool


@app.post("/api/mt5/algo-trading", dependencies=[Depends(login_required)])
def set_algo(payload: AlgoRequest):
    try:
        state = engine.set_algo(payload.enable)
    except Exception as e:  # pont RPyC coupé, ancien pont sans algo_trading, fenêtre introuvable
        log.exception("algo trading")
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"Le terminal MT5 n'a pas répondu : {e}") from e
    if state != payload.enable:
        raise HTTPException(status.HTTP_409_CONFLICT, "Le terminal MT5 n'a pas changé l'état d'Algo Trading.")
    return {"success": True, "algo_trading": state}


class ScalpRequest(BaseModel):
    mode: Literal["off", "combine", "pure", "agressif"] | None = None
    enabled: bool | None = None  # versions de l'appli d'avant les deux modes : allumé = combiné


@app.post("/api/scalp", dependencies=[Depends(login_required)])
def set_scalp(payload: ScalpRequest):
    if payload.mode is None and payload.enabled is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "mode manquant")
    mode = engine.set_scalp(payload.mode or ("combine" if payload.enabled else "off"))
    return {"success": True, "mode": mode, "enabled": mode != "off"}


@app.post("/api/positions/close-all", dependencies=[Depends(login_required)])
def close_all():
    before = len(engine.open_trades())
    left = engine.close_all()
    return {"status": "success" if left == 0 else "error", "closed": before - left,
            "message": None if left == 0 else f"{left} position(s) n'ont pas pu être clôturées : voir le journal."}


# --- comptes MT5 : aucun mot de passe ici, le terminal garde ceux enregistrés par une connexion VNC ---
class AccountRequest(BaseModel):
    login: int = Field(gt=0, lt=2**63)
    server: str = Field(min_length=1, max_length=64, pattern=r"^[\w.\- ]+$")
    label: str = Field(default="", max_length=40)
    # Mot de passe du compte de trading : chiffré dans le coffre de Billy, jamais renvoyé ni journalisé.
    password: str | None = Field(default=None, min_length=1, max_length=128)


@app.get("/api/accounts", dependencies=[Depends(login_required)])
def accounts():
    return engine.accounts()


@app.post("/api/accounts", dependencies=[Depends(login_required)])
def save_account(payload: AccountRequest):
    server, label = payload.server.strip(), payload.label.strip()
    with engine.lock:
        if error := engine.save_account(payload.login, server, label, payload.password):
            raise HTTPException(status.HTTP_409_CONFLICT, error)
        saved = " avec son mot de passe (chiffré)" if payload.password else ""
        engine.event(f"Compte {payload.login} ({server}) enregistré dans la page Comptes{saved}.")
    return engine.accounts()


@app.delete("/api/accounts/{login}", dependencies=[Depends(login_required)])
def delete_account(login: int):
    with engine.lock:
        error = engine.delete_account(login)
    if error:
        raise HTTPException(status.HTTP_409_CONFLICT, error)
    return engine.accounts()


@app.post("/api/accounts/{login}/activate", dependencies=[Depends(login_required)])
def activate_account(login: int):
    try:
        error = engine.switch_account(login)
    except Exception as e:  # pont RPyC coupé, terminal qui ne répond pas
        log.exception("changement de compte")
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"Le terminal MT5 ne répond pas : {e}") from e
    if error:
        raise HTTPException(status.HTTP_409_CONFLICT, error)
    return engine.accounts()


# --- temps réel ---
@app.websocket("/ws")
async def ws(websocket: WebSocket):
    if not websocket.session.get(SESSION_KEY):
        await websocket.close(code=4401)
        return
    await websocket.accept()

    async def push():
        while True:
            await websocket.send_text(json.dumps({"type": "status", "payload": engine.status}, default=str))
            await asyncio.sleep(1.5)

    sender = asyncio.create_task(push())
    try:
        while True:
            await websocket.receive_text()  # aucun message attendu : sert à détecter la déconnexion
    except WebSocketDisconnect:
        pass
    finally:
        sender.cancel()


# --- plan de trading et interface ---
@app.get("/plan", response_class=HTMLResponse)
def plan(request: Request):
    if not logged_in(request):
        return RedirectResponse("/login")
    body = markdown.markdown((ROOT / "docs" / "PLAN_DE_TRADING.md").read_text(encoding="utf-8"),
                             extensions=["tables", "fenced_code", "sane_lists"])
    return f"""<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Billy — Plan de trading</title>
<style>
body{{margin:0;background:#0f1020;color:#d9dbe8;font:16px/1.65 "Plus Jakarta Sans",system-ui,sans-serif}}
main{{max-width:880px;margin:0 auto;padding:24px 16px 64px}}
a{{color:#f5b544}} h1,h2,h3{{color:#fff;line-height:1.25}} h2{{margin-top:2.2em;border-top:1px solid #262844;padding-top:1.2em}}
table{{border-collapse:collapse;width:100%;font-size:.88rem;margin:1em 0;display:block;overflow-x:auto}}
th,td{{border:1px solid #2c2f4f;padding:6px 9px;text-align:left;vertical-align:top}} th{{background:#181a33;color:#fff}}
code{{background:#181a33;padding:1px 5px;border-radius:4px;font-size:.88em}} pre{{background:#181a33;padding:12px;border-radius:8px;overflow-x:auto}}
img{{max-width:100%;border-radius:8px;background:#fff}}
</style></head><body><main><a href="/">← Console</a>{body}</main></body></html>"""


@app.get("/img/{name}")
def plan_image(name: str, request: Request):
    path = (ROOT / "docs" / "img" / name).resolve()
    if not logged_in(request) or not path.is_file() or path.parent != (ROOT / "docs" / "img").resolve():
        raise HTTPException(404)
    return FileResponse(path)


@app.get("/{full_path:path}")
def spa(full_path: str):
    if full_path == "api" or full_path.startswith("api/"):
        raise HTTPException(404, "Not Found")
    if full_path:  # garde contre la traversée de répertoire (chemin déjà décodé par ASGI)
        candidate = (DIST / full_path).resolve()
        if candidate.is_file() and candidate.is_relative_to(DIST):
            return FileResponse(candidate)
    return FileResponse(DIST / "index.html")
