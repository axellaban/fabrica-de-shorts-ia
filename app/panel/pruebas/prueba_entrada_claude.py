"""    python panel/pruebas/prueba_entrada_claude.py

La entrada a Claude del panel contra el CLI DE VERDAD, sin entrar en ninguna cuenta (como as-video-studio/pasos/prueba_login.py).

En una carpeta temporal: que `claude auth login --claudeai` dé el enlace y se quede esperando el código, que el panel lo saque,
que no abra navegador, que `auth status` diga que esa carpeta no tiene sesión, y que ninguna carpeta de cuenta de verdad cambie.
Se corta antes de pegar ningún código; lo que pasa con un código malo o bueno se prueba con `claude-falso.py`. El enlace no se
imprime entero (lleva el reto de ese intento). Pasó el 20-11-2026 con el CLI 2.1.322 en el PC del dueño.
"""
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

tmp = Path(tempfile.mkdtemp(prefix="fabrica_shorts_ia-login-"))
os.environ["FABRICA_DATOS"] = str(tmp / "datos")
os.environ["FABRICA_PERMITIR_LOGIN"] = "1"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.stdout.reconfigure(encoding="utf-8")

# las sesiones de verdad que hay en esta máquina: no pueden cambiar
cuentas_de_verdad = [Path.home() / ".claude" / ".credentials.json"]
antes = {str(p): p.stat().st_mtime for p in cuentas_de_verdad if p.exists()}


def navegadores() -> int:
    if os.name != "nt":
        r = subprocess.run(["ps", "-eo", "comm"], capture_output=True, text=True)
        return sum(1 for l in r.stdout.splitlines() if any(n in l for n in ("chrome", "firefox", "msedge")))
    r = subprocess.run(["tasklist", "/FO", "CSV", "/NH"], capture_output=True, text=True)
    return sum(1 for l in r.stdout.splitlines() if l.lower().startswith(('"msedge.exe"', '"chrome.exe"', '"firefox.exe"')))


import cuentas  # noqa: E402

c = cuentas.Cuentas()
fallos = []
nav0 = navegadores()
t0 = time.time()
r = c.login_empieza()
ms = round((time.time() - t0) * 1000)
enlace = r.get("enlace") or ""
time.sleep(2)
nav1 = navegadores()
esperando = bool(c._login and c._login["proceso"].poll() is None)
situacion = cuentas.Cuentas.situacion_cli(cuentas.CARPETA_CLAUDE)
c._cierra_login()
time.sleep(1)
despues = {str(p): p.stat().st_mtime for p in cuentas_de_verdad if p.exists()}

for cond, texto in [(r.get("ok") and "oauth" in enlace, f"el CLI da el enlace ({enlace.split('?')[0]}, {ms} ms)"),
                    (esperando, "el CLI se queda esperando el código"),
                    (nav1 <= nav0, f"no abre navegador ({nav0} → {nav1})"),
                    (not situacion.get("conectada"), "auth status dice que la carpeta nueva no tiene sesión"),
                    (antes == despues, f"ninguna sesión de verdad ha cambiado ({len(antes)} comprobadas)"),
                    (not (cuentas.CARPETA_CLAUDE / ".credentials.json").exists(), "no se ha creado ninguna sesión")]:
    print(("✓ " if cond else "✗ ") + texto)
    if not cond:
        fallos.append(texto)
shutil.rmtree(tmp, ignore_errors=True)
sys.exit(1 if fallos else 0)
