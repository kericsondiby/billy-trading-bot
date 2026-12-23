"""Comptes MT5 : compte actif, changement de compte et garde-fous
(PYTHONPATH=research:. .venv/bin/python tests/test_comptes.py).

Le terminal est simulé comme le vrai (essais du 15/10 sur un terminal de test) : sans mot de passe
enregistré, login répond -7 et le terminal reste sur son compte ; un refus du serveur (-6) le déconnecte.
"""
import os
import tempfile

os.environ.pop("BILLY_PAPER_ONLY", None)
os.environ.pop("TELEGRAM_BOT_TOKEN", None)

from billy import engine as eg  # noqa: E402

DEMO, REEL = 12345678, 52001234
eg.ALLOW_REAL = True  # le compte réel est autorisé : on teste les comptes, pas ce verrou


class Terminal:
    """Pont MT5 simulé. comptes : login -> (serveur, trade_mode, état du mot de passe : 'ok', 'absent' ou 'refusé')."""

    def __init__(self, login):
        self.login = login
        self.comptes = {DEMO: ("Exness-MT5Trial9", 0, "ok"), REEL: ("Exness-MT5Real8", 2, "absent")}
        self.err, self.positions = (1, "Success"), []
        self.vrais, self.sent = {}, []  # vrais mots de passe des comptes ; appels login reçus

    def exness(self):
        return self.comptes.get(self.login, ("Exness",))[0].startswith("Exness")

    def __call__(self, name, *args, **kw):
        if name == "account_info":
            server, mode, _ = self.comptes.get(self.login, ("?", 0, ""))
            return {"login": self.login, "server": server, "trade_mode": mode, "currency": "USD", "balance": 100.0,
                    "equity": 100.0, "leverage": 2000, "trade_allowed": True, "trade_expert": True}
        if name == "positions_get":
            if not self.exness():
                raise RuntimeError("MT5 positions_get : Terminal: Not found")
            return self.positions
        if name == "symbol_info":  # XM nomme l'or GOLD : pas de XAUUSD
            if not self.exness():
                raise RuntimeError("MT5 symbol_info : Terminal: Not found")
            return {"name": args[0]}
        if name == "terminal_info":
            return {"trade_allowed": True, "connected": True}
        if name == "last_error":
            return list(self.err)
        if name == "login":
            self.sent.append((args, kw))
            if "password" in kw:  # mot de passe du coffre de Billy : bon, ou refus du serveur (-6) qui déconnecte
                ok = kw["password"] == self.vrais.get(args[0])
                self.login = args[0]
                self.err = (1, "Success") if ok else (-6, "Terminal: Authorization failed")
                return ok
            mdp = self.comptes.get(args[0], ("", 0, "absent"))[2]
            if mdp == "absent":
                self.err = (-7, "Unsupported authorization mode, OTP or certificate password needed")
                return False
            self.login = args[0]
            self.err = (1, "Success") if mdp == "ok" else (-6, "Terminal: Authorization failed")
            return mdp == "ok"
        raise AssertionError(name)


def trade(e, account, pnl=None):
    e.db.execute("INSERT INTO trades(sleeve, day, side, lots, t_in, px_in, sl, risk_usd, paper, account, t_out, pnl, r)"
                 " VALUES ('New York', '2026-10-15', 1, 0.01, '2026-10-15T14:00:00+00:00', 4000, 3990, 10, 0, ?, ?, ?, ?)",
                 (account, None if pnl is None else "2026-10-15T15:00:00+00:00", pnl, 0 if pnl is None else pnl / 10))


e = eg.Engine(os.path.join(tempfile.mkdtemp(), "t.db"))
t = e.mt5 = Terminal(DEMO)

# Première version à comptes : le compte du terminal devient le compte actif, avec les trades réels passés
trade(e, None, pnl=-50.0)
e.refresh_account()
assert e.login == DEMO and e.setting("account") == str(DEMO)
assert e.db.execute("SELECT account FROM trades").fetchone()["account"] == DEMO
assert e.accounts()["accounts"][0]["demo"] is True

# Compte réel ajouté, mot de passe inconnu du terminal : refus, le terminal et le compte actif ne bougent pas
e.save_account(REEL, "Exness-MT5Real8", "Pro réel")
err = e.switch_account(REEL)
assert "Enregistrer le mot de passe" in err and t.login == DEMO and e.login == DEMO, err
assert e.switch_account(123) == "Compte inconnu : ajoute-le d'abord."

# Mot de passe enregistré (connexion VNC) : Billy, armé, passe sur le compte réel et repasse en observation
t.comptes[REEL] = ("Exness-MT5Real8", 2, "ok")
e.active, e.bars = True, "anciennes barres"
assert e.switch_account(REEL) is None
assert e.login == REEL and t.login == REEL and e.setting("account") == str(REEL)
assert e.active is False and e.setting("active") == "0" and e.bars is None
assert e.switch_account(REEL) is None and t.login == REEL  # déjà actif : rien à faire

# Registre réel par compte : la perte de −50 $ du démo ne compte pas dans le drawdown du compte réel
trade(e, REEL, pnl=5.0)
assert abs(e.ledger(False, 4000.0, 0.2)["dd"]) < 1e-12

# Position ouverte sur le compte actif : changement refusé
trade(e, REEL)
assert "position ouverte" in e.switch_account(DEMO)
e.db.execute("DELETE FROM trades WHERE t_out IS NULL")

# Refus du serveur (-6) : le terminal, déconnecté, est ramené sur le compte précédent
t.comptes[DEMO] = ("Exness-MT5Trial9", 0, "refusé")
assert "refusé la connexion" in e.switch_account(DEMO) and t.login == REEL and e.login == REEL
t.comptes[DEMO] = ("Exness-MT5Trial9", 0, "ok")

# Serveur d'un autre courtier, sans le symbole (incident du 10/11 : XM) : connexion réussie mais refusée, retour sur le
# compte précédent
XM = 341615423
t.comptes[XM] = ("XMGlobal-MT5 10", 0, "ok")
e.save_account(XM, "XMGlobal-MT5 10", "XM")
assert "n'a pas le symbole XAUUSD" in e.switch_account(XM) and t.login == REEL and e.login == REEL
# Terminal parti sur ce serveur malgré tout (VNC) : le moteur, en erreur, le ramène ; pas plus d'une fois par 2 minutes
t.login, e.active = XM, False
e.last_recover = -1e9
e.recover()
assert t.login == REEL and "reconnecté au compte actif" in e.logs[-1], e.logs[-1]
t.login = XM
e.recover()
assert t.login == XM
# Bon compte mais liaison figée (incident du 10/11) : la reprise reconnecte quand même le compte actif
t.login, e.last_recover = REEL, -1e9
n = len(t.sent)
e.recover()
assert t.login == REEL and len(t.sent) == n + 1 and t.sent[-1][0][0] == REEL and "reconnecté" in e.logs[-1], e.logs[-1]
# Depuis la page Comptes, le retour marche aussi, même si l'état du terminal est illisible
assert e.switch_account(REEL) is None and t.login == REEL and e.login == REEL
e.delete_account(XM)

# Terminal passé sur un autre compte (redémarrage du conteneur wine, VNC)
t.login = DEMO
assert "pas sur le compte actif" in e.set_active(True)  # observation : pas d'armement sur le mauvais compte
e.active = True
e.refresh_account()  # armé : Billy ramène le terminal sur le compte actif
assert t.login == REEL and e.active and e.account["login"] == REEL
t.login, t.comptes[REEL] = DEMO, ("Exness-MT5Real8", 2, "absent")
e.refresh_account()  # mot de passe oublié par le terminal : Billy se désarme
assert e.active is False and e.setting("active") == "0" and t.login == DEMO

# Coffre des mots de passe (v2.6) : saisi dans l'appli, chiffré en base, jamais renvoyé ni journalisé ;
# il sert au login du terminal (changement de compte, retour automatique sur le compte actif)
from cryptography.fernet import Fernet  # noqa: E402

MDP = "s3cret-Réel!"
t.vrais = {REEL: MDP}
eg.VAULT_KEY = ""
assert "coffre" in e.save_account(REEL, "Exness-MT5Real8", "Pro réel", MDP)  # sans clé : refusé, rien gardé
assert e.account_password(REEL) is None
eg.VAULT_KEY = Fernet.generate_key().decode()
assert e.save_account(REEL, "Exness-MT5Real8", "Pro réel", "faux") is None
secret = e.db.execute("SELECT secret FROM accounts WHERE login=?", (REEL,)).fetchone()["secret"]
assert secret and "faux" not in secret
listing = e.accounts()["accounts"]
assert all("secret" not in a and "faux" not in str(a) for a in listing)
assert [a["has_password"] for a in listing if a["login"] == REEL] == [True]
e.active = True
e.refresh_account()  # mauvais mot de passe : refus (-6), terminal ramené sur le démo, Billy désarmé
assert e.active is False and t.login == DEMO and "mot de passe ou serveur incorrect" in e.logs[-1]
assert e.save_account(REEL, "Exness-MT5Real8", "Pro réel", MDP) is None
assert e.save_account(REEL, "Exness-MT5Real8", "Pro réel") is None  # sans mot de passe : celui du coffre reste
assert e.account_password(REEL) == MDP
e.active = True
e.refresh_account()  # bon mot de passe : le terminal revient sur le compte actif, Billy reste armé
assert t.login == REEL and e.active and e.account["login"] == REEL
assert any(kw.get("password") == MDP for _, kw in t.sent)
assert all(MDP not in line for line in e.logs)
assert not e.db.execute("SELECT 1 FROM events WHERE msg LIKE ?", (f"%{MDP}%",)).fetchone()

# Liste : le compte actif ne se retire pas ; le staging, qui partage le terminal, ne change pas de compte
assert "compte actif" in e.delete_account(REEL)
assert e.delete_account(DEMO) is None and [a["login"] for a in e.accounts()["accounts"]] == [REEL]
# Niveau de risque : ¼ à 10× du gain visé, ramené au niveau autorisé le plus proche
assert e.set_risk_level(10) == 10.0 and e.risk_level == 10.0 and e.setting("risk_level") == "10.0"
assert e.set_risk_level(7.4) == 7.0 and e.set_risk_level(0.3) == 0.25 and e.set_risk_level(1) == 1.0

eg.PAPER_ONLY = True
assert "staging" in e.switch_account(REEL)
t.login, e.last_recover = DEMO, -1e9
e.recover()
assert t.login == DEMO  # le staging ne ramène jamais le terminal partagé
print("ok")

# 21/12 : position de l'instance BTC (même terminal, même magic) -> l'or refuse de changer de compte
eg.PAPER_ONLY = False
t.login, t.comptes[REEL] = REEL, ("Exness-MT5Real8", 2, "ok")
e.refresh_account()
if not e.db.execute("SELECT 1 FROM accounts WHERE login=?", (DEMO,)).fetchone():
    e.save_account(DEMO, "Exness-MT5Trial9", "démo")
t.positions = [{"ticket": 9, "symbol": "BTCUSD", "magic": eg.MAGIC["Scalp"], "volume": 0.03}]
err = e.switch_account(DEMO)
assert "instance BTCUSD" in err and t.login == REEL, err
t.positions = []

# 21/12 : instance qui suit le terminal (billy-btc) : elle adopte le compte choisi par l'or et se désarme, ne ramène
# jamais le terminal, et refuse de changer de compte elle-même
eg.FOLLOW = True
f = eg.Engine(os.path.join(tempfile.mkdtemp(), "f.db"))
tf = f.mt5 = Terminal(DEMO)
f.refresh_account()
assert f.login == DEMO
f.active = True
tf.login = REEL  # l'or passe le terminal sur le compte réel
f.refresh_account()
assert f.login == REEL and tf.login == REEL and f.active is False and f.setting("account") == str(REEL)
assert "celui du terminal MT5 partagé" in f.logs[-1], f.logs[-1]
f.last_recover = -1e9
f.recover()
assert tf.login == REEL  # aucune reconnexion forcée
assert "depuis sa console" in f.switch_account(DEMO) and tf.login == REEL
eg.FOLLOW = False
print("OK : terminal partagé")
