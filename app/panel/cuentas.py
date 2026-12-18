"""El acceso al panel (la contraseña) y las cuentas de los servicios: Claude, Cartesia y vast.ai.

Las claves no se enseñan nunca: el panel dice si están y sus cuatro últimos caracteres. Se guardan en `claves.env` de la
fábrica, que es de donde las coge cada herramienta (`herramientas/claves.py`); en la VPS, solo legible por su usuario.

La cuenta de Claude: en la VPS se entra desde la pantalla (el mismo flujo que en el estudio de vídeo: el CLI da un enlace, se
autoriza en el navegador y se pega el código), en una carpeta de configuración propia del panel. En el PC del dueño no se
entra con `claude auth login` (tocaría la cuenta rotada): se elige una de las carpetas de cuenta que ya hay.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import subprocess
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from nucleo import AJUSTES, DATOS, PC_DUENO, RAIZ, ROTACION, SIN_VENTANA, WINDOWS, escribe_json, lee_json

ACCESO = DATOS / "acceso.json"
CLAVES_ENV = RAIZ / "claves.env"
CARPETA_CLAUDE = DATOS / "claude"            # la cuenta que se conecta desde el panel (VPS)
DURACION_SESION = 30 * 86400

SERVICIOS = {
    "ELEVENLABS_API_KEY": {"nombre": "ElevenLabs", "para": "Voces de narración de estudio (Top LatAm H/M)", "obligatoria": False,
                           "donde": "https://elevenlabs.io/app/settings/api-keys"},
    "CARTESIA_API_KEY": {"nombre": "Cartesia", "para": "La voz", "obligatoria": False, "donde": "https://play.cartesia.ai/keys"},
    "VAST_API_KEY": {"nombre": "Vast.ai", "para": "El render en GPU", "obligatoria": False, "donde": "https://cloud.vast.ai/manage-keys/"},
    "CARTESIA_ADMIN_KEY": {"nombre": "Cartesia (admin)", "para": "El uso de toda la cuenta", "obligatoria": False,
                           "donde": "https://play.cartesia.ai/keys/admin"},
}


# ------------------------------------------------------------------------------------------------ la contraseña

class Acceso:
    def __init__(self):
        self.d = lee_json(ACCESO, {}) or {}
        if not self.d.get("secreto"):
            self.d["secreto"] = secrets.token_hex(32)
            escribe_json(ACCESO, self.d, privado=True)
        self._fallos: dict[str, list[float]] = {}
        self._cerrojo = threading.Lock()

    @property
    def configurado(self) -> bool:
        return bool(self.d.get("hash"))

    def token_alta(self) -> str:
        """El permiso para crear la contraseña la primera vez en un servidor abierto (lo imprime el instalador)."""
        self.d = lee_json(ACCESO, self.d) or self.d          # lo puede haber creado `fabrica enlace` desde la consola
        if not self.d.get("alta"):
            self.d["alta"] = secrets.token_urlsafe(18)
            escribe_json(ACCESO, self.d, privado=True)
        return self.d["alta"]

    @staticmethod
    def _hash(clave: str, sal: bytes, n: int = 310_000) -> str:
        return base64.b64encode(hashlib.pbkdf2_hmac("sha256", clave.encode("utf-8"), sal, n)).decode()

    def crea(self, clave: str) -> None:
        sal = secrets.token_bytes(16)
        self.d.update({"hash": self._hash(clave, sal), "sal": base64.b64encode(sal).decode(), "n": 310_000,
                       "creado": time.time(), "alta": None, "version": self.d.get("version", 0) + 1})
        escribe_json(ACCESO, self.d, privado=True)

    def olvida(self) -> None:
        """Borra la contraseña y deja sin valor las sesiones abiertas: quien entre después crea una nueva. Es la orden de
        consola `fabrica clave` (solo quien manda en el servidor): para una contraseña olvidada, o si otro llegó antes a un
        panel recién instalado. El panel en marcha tiene la vieja en memoria: la orden lo reinicia después."""
        self.d = lee_json(ACCESO, self.d) or self.d
        self.d.update({"hash": None, "sal": None, "alta": None, "version": self.d.get("version", 0) + 1})
        escribe_json(ACCESO, self.d, privado=True)

    def comprueba(self, clave: str, ip: str) -> bool:
        with self._cerrojo:
            ahora = time.time()
            f = [t for t in self._fallos.get(ip, []) if ahora - t < 300]
            if len(f) >= 8:
                time.sleep(1.5)
                return False
            ok = bool(self.d.get("hash")) and hmac.compare_digest(
                self._hash(clave, base64.b64decode(self.d["sal"]), int(self.d.get("n", 310_000))), self.d["hash"])
            if not ok:
                self._fallos[ip] = f + [ahora]
                time.sleep(0.6)
            return ok

    def galleta(self) -> str:
        datos = f"{int(time.time()) + DURACION_SESION}.{self.d.get('version', 0)}"
        firma = hmac.new(self.d["secreto"].encode(), datos.encode(), hashlib.sha256).hexdigest()[:40]
        return f"{datos}.{firma}"

    def valida(self, galleta: str | None) -> bool:
        if not galleta or not self.configurado:
            return False
        try:
            caduca, version, firma = galleta.split(".")
        except ValueError:
            return False
        bien = hmac.new(self.d["secreto"].encode(), f"{caduca}.{version}".encode(), hashlib.sha256).hexdigest()[:40]
        return hmac.compare_digest(bien, firma) and int(caduca) > time.time() and int(version) == self.d.get("version", 0)


# ------------------------------------------------------------------------------------------------ las claves

def _lee_env(ruta: Path) -> dict:
    salida = {}
    try:
        for linea in ruta.read_text(encoding="utf-8-sig").splitlines():
            m = re.match(r"^\s*([A-Z_0-9]+)\s*=\s*(.*)$", linea)
            if m:
                salida[m.group(1)] = m.group(2).strip().strip("\"'")
    except OSError:
        pass
    return salida


def valor_clave(nombre: str) -> tuple[str | None, str]:
    """(valor, de dónde sale). El valor no sale del servidor."""
    try:
        import claves
        v = claves.clave(nombre, obligatoria=False)
    except Exception:
        v = None
    if not v:
        v = os.environ.get(nombre) or _lee_env(CLAVES_ENV).get(nombre)
    if not v:
        return None, ""
    if os.environ.get(nombre):
        return v, "variable de entorno"
    if _lee_env(CLAVES_ENV).get(nombre):
        return v, "panel"
    return v, "este ordenador"


def estado_claves() -> dict:
    salida = {}
    for nombre, s in SERVICIOS.items():
        v, origen = valor_clave(nombre)
        salida[nombre] = {**s, "puesta": bool(v), "final": ("…" + v[-4:]) if v and len(v) > 8 else ("…" if v else ""),
                          "origen": origen}
    return salida


def guarda_clave(nombre: str, valor: str) -> None:
    if nombre not in SERVICIOS:
        raise ValueError("servicio desconocido")
    lineas, puesta = [], False
    if CLAVES_ENV.is_file():
        for linea in CLAVES_ENV.read_text(encoding="utf-8-sig").splitlines():
            if re.match(rf"^\s*{nombre}\s*=", linea):
                if valor:
                    lineas.append(f"{nombre}={valor}")
                puesta = True
            else:
                lineas.append(linea)
    if not puesta and valor:
        lineas.append(f"{nombre}={valor}")
    destino = CLAVES_ENV.resolve()                     # en la VPS es un enlace a datos/claves.env: se escribe en el destino
    tmp = destino.with_name(destino.name + ".tmp")
    tmp.write_text("\n".join(lineas) + "\n", encoding="utf-8")
    if not WINDOWS:
        os.chmod(tmp, 0o600)
    os.replace(tmp, destino)
    os.environ.pop(nombre, None) if not valor else None


def _pide(url: str, cabeceras: dict, timeout: int = 15) -> tuple[int, dict | list | None]:
    req = urllib.request.Request(url, headers={"User-Agent": "fabrica_shorts_ia-panel", **cabeceras})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode("utf-8") or "null")
    except urllib.error.HTTPError as e:
        return e.code, None
    except (urllib.error.URLError, OSError, ValueError):
        return 0, None


def prueba_clave(nombre: str, valor: str) -> tuple[bool, str]:
    """Si la clave funciona, con una llamada que no gasta nada."""
    valor = (valor or "").strip()
    if len(valor) < 8:
        return False, "Esa clave es demasiado corta"
    if nombre == "ELEVENLABS_API_KEY":
        c, d = _pide("https://api.elevenlabs.io/v1/user/subscription", {"xi-api-key": valor})
        if c == 200 and isinstance(d, dict):
            usados = int(d.get("character_count") or 0)
            limite = int(d.get("character_limit") or 0)
            libres = max(0, limite - usados)
            tier = str(d.get("tier") or "").capitalize()
            return True, f"Funciona ({tier or 'ElevenLabs'} · {libres:,} caracteres disponibles)".replace(",", ".")
        return False, "ElevenLabs no acepta esta clave" if c in (401, 403) else f"ElevenLabs no contesta ({c})"
    if nombre == "CARTESIA_API_KEY":
        c, _ = _pide("https://api.cartesia.ai/voices?limit=1", {"X-Api-Key": valor, "Cartesia-Version": "2026-08-14"})
        return (True, "Funciona") if c == 200 else (False, "Cartesia no acepta esta clave" if c in (401, 403) else f"Cartesia no contesta ({c})")
    if nombre == "VAST_API_KEY":
        c, d = _pide("https://console.vast.ai/api/v0/users/current/", {"Authorization": f"Bearer {valor}"})
        if c == 200 and isinstance(d, dict):
            return True, f"Funciona. Saldo: {float(d.get('credit') or 0):.2f} $"
        return False, "vast.ai no acepta esta clave" if c in (401, 403) else f"vast.ai no contesta ({c})"
    if nombre == "CARTESIA_ADMIN_KEY":
        if not valor.startswith("sk_car_admin"):
            return False, "Una clave de administración de Cartesia empieza por sk_car_admin (se crea en play.cartesia.ai/keys/admin)"
        c, d = _pide("https://api.cartesia.ai/usage/credits", {"Authorization": f"Bearer {valor}", "Cartesia-Version": "2026-08-14"})
        if c == 200 and isinstance(d, dict):
            total = sum(int(x.get("credits") or 0) for x in d.get("data") or [] if isinstance(x, dict))
            return True, f"Funciona: la cuenta lleva {total:,} créditos hoy".replace(",", ".")
        return False, ("Cartesia no acepta esta clave de administración" if c in (401, 403) else f"Cartesia no contesta ({c})")
    return False, "servicio desconocido"


def registra_llave_vast() -> tuple[bool, str]:
    """La llave SSH con la que manos.py entra en las máquinas alquiladas, dada de alta en la cuenta de vast.ai del usuario
    (vast.ai la pone en cada máquina nueva). En la VPS la crea el instalador; aquí solo se registra si no estaba ya.
    Probado contra la API el 20-11-2026 con una llave de usar y tirar (alta, no duplica, y se borró)."""
    llave = Path(os.environ.get("MANOS_SSH_KEY") or Path.home() / ".ssh" / "vast_ed25519")
    pub = llave.with_name(llave.name + ".pub")
    if not pub.is_file():
        return False, "No hay llave SSH para vast.ai en este servidor (la crea el instalador)"
    valor, _ = valor_clave("VAST_API_KEY")
    if not valor:
        return False, "Falta la clave de vast.ai"
    texto = pub.read_text(encoding="utf-8").strip()
    cab = {"Authorization": f"Bearer {valor}", "Content-Type": "application/json"}
    c, d = _pide("https://console.vast.ai/api/v0/ssh/", cab)
    if c == 200:
        lista = d if isinstance(d, list) else (d or {}).get("ssh_keys") or (d or {}).get("keys") or []
        if any(texto.split()[1] in str(x) for x in lista if isinstance(x, (dict, str))):
            return True, "La llave SSH ya estaba dada de alta en vast.ai"
    # vast.ai deja una petición por segundo (medido el 20-11-2026: el borrado seguido dio 429): pausa y, si hace falta, otra vez
    for intento in range(4):
        time.sleep(1.5 if intento == 0 else 3)
        req = urllib.request.Request("https://console.vast.ai/api/v0/ssh/", data=json.dumps({"ssh_key": texto}).encode(),
                                     headers={"User-Agent": "fabrica_shorts_ia-panel", **cab}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                return (200 <= r.status < 300), "Llave SSH dada de alta en vast.ai"
        except urllib.error.HTTPError as e:
            if e.code == 429:
                continue
            return False, f"vast.ai no aceptó la llave SSH (HTTP {e.code})"
        except (urllib.error.URLError, OSError) as e:
            return False, f"No se pudo dar de alta la llave SSH: {e}"
    return False, "vast.ai pide esperar: vuelve a guardar la clave en un minuto"


# ------------------------------------------------------------------------------------------------ la cuenta de Claude

def _claude_bin() -> str | None:
    ruta = os.environ.get("FABRICA_CLAUDE_BIN") or shutil.which("claude")
    if ruta and WINDOWS and ruta.lower().endswith((".cmd", ".ps1")):
        exe = Path(ruta).parent / "node_modules" / "@anthropic-ai" / "claude-code" / "bin" / "claude.exe"
        if exe.is_file():
            return str(exe)
    return ruta


def _entorno_cli(carpeta: Path) -> dict:
    env = {k: v for k, v in os.environ.items() if not re.match(r"^(ANTHROPIC_|CLAUDE_|CLAUDECODE$)", k)}
    env["CLAUDE_CONFIG_DIR"] = str(carpeta)
    env["BROWSER"] = "none"
    return env


class Cuentas:
    def __init__(self):
        self.acceso = Acceso()
        self._login: dict | None = None
        self._cerrojo = threading.Lock()

    # -- qué carpeta de Claude se usa --
    def carpeta_claude(self) -> Path | None:
        elegida = AJUSTES.get("claude", "cuenta")
        if elegida and ((Path(elegida) / ".credentials.json").is_file() or (Path(elegida) / ".claude.json").is_file()):
            return Path(elegida)
        if (CARPETA_CLAUDE / ".credentials.json").is_file() or (CARPETA_CLAUDE / ".claude.json").is_file():
            return CARPETA_CLAUDE
        return None

    def cuentas_locales(self) -> list[dict]:
        """Las carpetas de cuenta que ya hay en este ordenador (en el PC del dueño, las de la rotación)."""
        candidatas = []
        if ROTACION.is_dir():
            candidatas += sorted(p for p in (ROTACION / "cuentas").iterdir() if p.is_dir()) if (ROTACION / "cuentas").is_dir() else []
        candidatas += [CARPETA_CLAUDE, Path.home() / ".claude"]
        activa = (ROTACION / "activa").resolve() if (ROTACION / "activa").exists() else None
        salida, vistas = [], set()
        from costes import plan_detectado
        for c in candidatas:
            if not (c / ".credentials.json").is_file() or str(c.resolve()) in vistas:
                continue
            vistas.add(str(c.resolve()))
            ficha = lee_json(c / ".claude.json", {}) or {}
            correo = ((ficha.get("oauthAccount") or {}).get("emailAddress") or "")
            p = plan_detectado(c)
            salida.append({"carpeta": str(c), "nombre": c.name, "correo": correo, "plan": p["clave"],
                           "activa_escritorio": bool(activa and c.resolve() == activa)})
        return salida

    def estado_ias(self, forzar: bool = False) -> dict:
        import ia
        return ia.disponibles(self.carpeta_claude() or CARPETA_CLAUDE, forzar=forzar)

    def estado_claude(self) -> dict:
        c = self.carpeta_claude()
        if c and (c / ".credentials.json").is_file():
            ficha = lee_json(c / ".claude.json", {}) or {}
            from costes import plan_actual
            return {"conectada": True, "carpeta": str(c), "nombre": c.name,
                    "correo": (ficha.get("oauthAccount") or {}).get("emailAddress") or "", "plan": plan_actual(c),
                    "login_permitido": self.login_permitido(), "pc_dueno": PC_DUENO, "gestionada": c.resolve() == CARPETA_CLAUDE.resolve()}
        # En macOS, `claude auth login` guarda la sesión en el Llavero (Keychain) y solo escribe .claude.json
        for cand in ([c] if c else []) + [CARPETA_CLAUDE, Path.home() / ".claude"]:
            if not cand or not cand.exists():
                continue
            s = self.situacion_cli(cand)
            if s.get("conectada"):
                return {"conectada": True, "carpeta": str(cand), "nombre": cand.name,
                        "correo": s.get("correo") or "", "plan": {"clave": s.get("tipo") or "otro", "nombre": (s.get("tipo") or "CLI").capitalize()},
                        "login_permitido": self.login_permitido(), "pc_dueno": PC_DUENO, "gestionada": cand.resolve() == CARPETA_CLAUDE.resolve(), "llavero": True}
        return {"conectada": False, "login_permitido": self.login_permitido(), "pc_dueno": PC_DUENO}

    @staticmethod
    def login_permitido() -> bool:
        return not PC_DUENO or os.environ.get("FABRICA_PERMITIR_LOGIN") == "1"

    # -- entrar desde la pantalla (VPS) --
    def login_empieza(self) -> dict:
        if not self.login_permitido():
            return {"ok": False, "error": "En este ordenador se elige una cuenta ya conectada (las de la rotación)."}
        exe = _claude_bin()
        if not exe:
            return {"ok": False, "error": "No encuentro el CLI de Claude en este servidor."}
        with self._cerrojo:
            self._cierra_login()
            CARPETA_CLAUDE.mkdir(parents=True, exist_ok=True)
            p = subprocess.Popen([exe, "auth", "login", "--claudeai"], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                 stderr=subprocess.STDOUT, env=_entorno_cli(CARPETA_CLAUDE), **SIN_VENTANA)
            intento = {"proceso": p, "salida": "", "enlace": None, "inicio": time.time()}
            self._login = intento
            threading.Thread(target=self._lee_login, args=(intento,), daemon=True).start()
        limite = time.time() + 60
        while time.time() < limite and not intento["enlace"] and p.poll() is None:
            time.sleep(0.15)
        if not intento["enlace"]:
            return {"ok": False, "error": "El CLI no dio el enlace para entrar. " + intento["salida"][-200:]}
        return {"ok": True, "enlace": intento["enlace"]}

    def _lee_login(self, intento: dict) -> None:
        p = intento["proceso"]
        while True:
            trozo = p.stdout.read1(4096) if hasattr(p.stdout, "read1") else p.stdout.read(1)
            if not trozo:
                break
            intento["salida"] += trozo.decode("utf-8", errors="replace")
            m = re.search(r"https://\S*claude\.(?:com|ai)/\S*oauth\S*", intento["salida"], re.I)
            if m and not intento["enlace"]:
                intento["enlace"] = m.group(0)

    def login_codigo(self, codigo: str) -> dict:
        with self._cerrojo:
            intento = self._login
        if not intento or intento["proceso"].poll() is not None:
            return {"ok": False, "error": "El intento caducó: vuelve a pulsar «Conectar con Claude»."}
        p = intento["proceso"]
        try:
            p.stdin.write((codigo.strip() + "\n").encode())
            p.stdin.flush()
        except OSError:
            return {"ok": False, "error": "El CLI ya no esperaba el código. Vuelve a empezar."}
        try:
            p.wait(timeout=120)
        except subprocess.TimeoutExpired:
            pass
        situacion = self.situacion_cli(CARPETA_CLAUDE)
        with self._cerrojo:
            self._cierra_login()
        # Las dos cosas: que el CLI saliera con 0 (si no, el código no valió) y que la carpeta tenga sesión. Solo la sesión no
        # basta: al cambiar de cuenta, la anterior sigue ahí y un código malo parecería bueno.
        if p.returncode == 0 and situacion.get("conectada"):
            AJUSTES.cambia({"claude": {"cuenta": str(CARPETA_CLAUDE)}})
            return {"ok": True, **situacion}
        fallo = re.findall(r"(Login failed:.*|Error:.*)", intento["salida"])
        # el CLI ya ha terminado: cada intento lleva su propio enlace, así que se abre otro para volver a probar
        nuevo = self.login_empieza()
        return {"ok": False, "error": (fallo[-1].strip() if fallo else "El código no ha valido. Copia el código entero y prueba otra vez.")[:200],
                "enlace": nuevo.get("enlace")}

    def _cierra_login(self) -> None:
        if self._login and self._login["proceso"].poll() is None:
            try:
                self._login["proceso"].kill()
            except OSError:
                pass
        self._login = None

    @staticmethod
    def situacion_cli(carpeta: Path) -> dict:
        exe = _claude_bin()
        if not exe:
            return {"conectada": False}
        try:
            r = subprocess.run([exe, "auth", "status", "--json"], capture_output=True, timeout=60, env=_entorno_cli(carpeta), **SIN_VENTANA)
            d = json.loads((r.stdout or b"").decode("utf-8", errors="replace") or "{}")
        except (OSError, subprocess.TimeoutExpired, ValueError):
            return {"conectada": False}
        return {"conectada": bool(d.get("loggedIn")), "correo": d.get("email") or "", "tipo": d.get("subscriptionType") or ""}

    def usa_carpeta(self, carpeta: str) -> dict:
        c = Path(carpeta)
        if not (c / ".credentials.json").is_file():
            return {"ok": False, "error": "En esa carpeta no hay una sesión de Claude"}
        AJUSTES.cambia({"claude": {"cuenta": str(c)}})
        return {"ok": True}
