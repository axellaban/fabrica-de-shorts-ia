"""    python panel/pruebas/prueba_alta.py

La primera entrada a un panel recién instalado en un servidor abierto: sin contraseña creada, la dirección normal deja
crearla (sin enlace de alta), y una vez creada ya no se puede crear otra. Arranca el panel de verdad con datos vacíos, como
detrás del proxy de una VPS, y le habla por HTTP."""
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

PANEL = Path(__file__).resolve().parents[1]
sys.stdout.reconfigure(encoding="utf-8")
fallos = []


def comprueba(que: str, ok: bool, detalle: object = "") -> None:
    print(("  ✓ " if ok else "  ✗ ") + que + (f"  → {detalle}" if detalle != "" and not ok else ""))
    if not ok:
        fallos.append(que)


with socket.socket() as s:
    s.bind(("127.0.0.1", 0))
    puerto = s.getsockname()[1]
datos = tempfile.mkdtemp(prefix="fabrica-alta-")
env = {**os.environ, "FABRICA_DETRAS_DE_PROXY": "1", "FABRICA_COMO_VPS": "1", "FABRICA_URL_PUBLICA": "https://mi-servidor.ejemplo",
       "PYTHONUTF8": "1"}
p = subprocess.Popen([sys.executable, str(PANEL / "servidor.py"), "--puerto", str(puerto), "--datos", datos], env=env,
                     stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
base = f"http://127.0.0.1:{puerto}"


def pide(ruta: str, cuerpo: dict | None = None, galleta: str = "") -> tuple[int, dict, str]:
    cab = {"X-Fabrica": "1", "Content-Type": "application/json"}
    if galleta:
        cab["Cookie"] = galleta
    r = urllib.request.Request(base + ruta, data=json.dumps(cuerpo).encode() if cuerpo is not None else None, headers=cab,
                               method="POST" if cuerpo is not None else "GET")
    try:
        with urllib.request.urlopen(r, timeout=20) as x:
            return x.status, json.loads(x.read().decode() or "{}"), (x.headers.get("Set-Cookie") or "").split(";")[0]
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "{}"), ""


try:
    arranque = []
    for _ in range(100):                                  # hasta que contesta
        try:
            pide("/api/sesion")
            break
        except Exception:
            time.sleep(0.2)
    c, s, _ = pide("/api/sesion")
    comprueba("recién instalado: no hay contraseña y se puede crear sin enlace de alta", c == 200 and s["configurado"] is False and s["alta_ok"] is True, s)
    c, r, _ = pide("/api/alta", {"clave": "corta"})
    comprueba("una contraseña de menos de 8 caracteres no vale", c == 400 and "8" in r.get("error", ""), (c, r))
    c, r, galleta = pide("/api/alta", {"clave": "una-clave-de-prueba-" + os.urandom(4).hex()})
    comprueba("se crea entrando por la dirección normal, y deja dentro", c == 200 and r.get("ok") and galleta.startswith("fabrica_shorts_ia="), (c, r))
    c, s, _ = pide("/api/sesion", galleta=galleta)
    comprueba("con su sesión, ya está dentro", s.get("configurado") is True and s.get("dentro") is True, s)
    c, s, _ = pide("/api/sesion")
    comprueba("otro que llegue después ve la entrada, no el alta", s.get("configurado") is True and s.get("dentro") is False and s.get("alta_ok") is False, s)
    c, r, _ = pide("/api/alta", {"clave": "otra-clave-distinta-123"})
    comprueba("y no puede crear otra contraseña", c == 409, (c, r))
    c, r, _ = pide("/api/inicio")
    comprueba("ni ver nada sin entrar", c == 401, (c, r))
    c, s, _ = pide("/api/sesion?alta=un-enlace-de-los-de-antes", galleta=galleta)
    comprueba("un enlace de alta de los de antes sigue abriendo", c == 200 and s.get("dentro") is True, s)
finally:
    p.terminate()
    try:
        salida = p.communicate(timeout=10)[0]
    except Exception:
        p.kill()
        salida = ""
linea = next((x for x in salida.splitlines() if "Para crear la contraseña" in x), "")
comprueba("al arrancar dice la dirección normal, sin clave de alta", linea.strip().endswith("https://mi-servidor.ejemplo") and "alta=" not in linea, linea)
acceso = json.loads((Path(datos) / "acceso.json").read_text(encoding="utf-8"))
comprueba("la contraseña queda guardada como huella, no en claro", bool(acceso.get("hash")) and "clave" not in json.dumps(acceso), list(acceso))

print("La orden de consola «fabrica clave»: borrar la contraseña y volver a crearla")
r = subprocess.run([sys.executable, "-c", "import sys; sys.path.insert(0, sys.argv[1]); from cuentas import Acceso; Acceso().olvida()", str(PANEL)],
                   env={**env, "FABRICA_DATOS": datos}, capture_output=True, text=True)
comprueba("la orden borra la contraseña del fichero", r.returncode == 0 and not json.loads((Path(datos) / "acceso.json").read_text(encoding="utf-8")).get("hash"), r.stderr[-300:])
p = subprocess.Popen([sys.executable, str(PANEL / "servidor.py"), "--puerto", str(puerto), "--datos", datos], env=env,
                     stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
try:
    for _ in range(100):                                  # el panel, reiniciado (lo hace la propia orden)
        try:
            pide("/api/sesion")
            break
        except Exception:
            time.sleep(0.2)
    c, s, _ = pide("/api/sesion", galleta=galleta)
    comprueba("la sesión de antes ya no vale y el panel vuelve a pedir crear la contraseña", s.get("configurado") is False and s.get("dentro") is False, s)
    c, r2, _ = pide("/api/inicio", galleta=galleta)
    comprueba("con la sesión vieja no se ve nada", c == 401, (c, r2))
    c, r2, nueva = pide("/api/alta", {"clave": "otra-clave-de-prueba-" + os.urandom(4).hex()})
    comprueba("se crea una nueva y deja dentro", c == 200 and nueva.startswith("fabrica_shorts_ia=") and nueva != galleta, (c, r2))
    c, s, _ = pide("/api/sesion", galleta=nueva)
    comprueba("con la sesión nueva, dentro", s.get("dentro") is True, s)
finally:
    p.terminate()
    try:
        p.communicate(timeout=10)
    except Exception:
        p.kill()

print("\n" + ("TODO BIEN" if not fallos else f"{len(fallos)} FALLOS: " + "; ".join(fallos)))
sys.exit(1 if fallos else 0)
