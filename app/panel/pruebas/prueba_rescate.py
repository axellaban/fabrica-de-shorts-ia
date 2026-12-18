"""    python panel/pruebas/prueba_rescate.py

El rescate entre modelos gratis (`trabajos.elige_rescate` y `Trabajos._rescata_gratis`): un vídeo que va con un modelo gratis de
OpenCode y se traba sigue solo con el siguiente gratis. Sin lanzar ningún CLI, sin avisos al móvil y sin tocar vast.ai: los
estados de los vídeos son de mentira y las carpetas se crean y se borran aquí.

Comprueba: el orden de la cadena, que salta los ya probados y los que usa otro vídeo (y que si todos están en uso coge uno
igual), que el cambio queda en encargo.json, modelos_previos y ESTADO.md y el vídeo vuelve a la cola, que no rescata dos veces
seguidas, que no toca vídeos de Claude ni fallos viejos, que probados todos espera la pausa y empieza otra ronda, que tras la
última ronda se rinde, y que un vídeo terminado limpia su rescate.
"""
import json
import os
import shutil
import sys
import tempfile
import time
import types
from pathlib import Path

AQUI = Path(__file__).resolve().parent
os.environ["FABRICA_DATOS"] = tempfile.mkdtemp(prefix="fabrica-rescate-")
os.environ["FABRICA_SIN_MAQUINAS"] = "1"
os.environ["FABRICA_OPENCODE_BIN"] = sys.executable                         # que «el CLI está instalado» no dependa de esta máquina
sys.path.insert(0, str(AQUI.parent))
sys.stdout.reconfigure(encoding="utf-8")
sys.modules["empuje"] = types.SimpleNamespace(avisa=lambda *a, **k: None)   # nada al móvil

import trabajos  # noqa: E402

SUBQ, NEMO, DEEP, MIMO, HY4 = (f"opencode:opencode/{x}" for x in (
    "subq-savant-1.4-free", "nemotron-3.5-super-vl-free", "deepseek-v4.1-flash-free", "mimo-v2.6-flash-free", "hy4-flash-free"))
CADENA = [SUBQ, NEMO, DEEP, MIMO, HY4]
fallos = []
creados = []


def comprueba(que: str, ok: bool, detalle: object = "") -> None:
    print(("  ✓ " if ok else "  ✗ ") + que + (f"  → {detalle}" if detalle != "" and not ok else ""))
    if not ok:
        fallos.append(que)


def video(sufijo: str, modelo: str) -> str:
    v = trabajos.VIDEOS / f"prueba-rescate-{os.getpid()}-{sufijo}"
    v.mkdir(parents=True)
    (v / "encargo.json").write_text(json.dumps({"nombre": v.name, "modelo": modelo}), encoding="utf-8")
    (v / "ESTADO.md").write_text("# Estado\n", encoding="utf-8")
    creados.append(v)
    return v.name


class Estados:
    def __init__(self):
        self.filas = {}

    def pon(self, n, estado, modelo=None):
        self.filas[n] = {"nombre": n, "estado": estado,
                         "modelo": modelo or json.loads((trabajos.VIDEOS / n / "encargo.json").read_text())["modelo"]}

    def lista(self):
        return list(self.filas.values())

    def resumen(self, v):
        return {"titulo": ""}


def traba(n: str) -> None:
    """La sesión que lanzó el rescate anterior también se traba: el vídeo sale de la cola y queda fallado."""
    T._pon(n, estado="fin")
    T.estados.pon(n, "error")


try:
    print("elige_rescate")
    e = trabajos.elige_rescate
    comprueba("sigue el orden a partir del actual", e(NEMO, CADENA, [NEMO], []) == DEEP, e(NEMO, CADENA, [NEMO], []))
    comprueba("da la vuelta a la cadena", e(HY4, CADENA, [HY4], []) == SUBQ)
    comprueba("salta los probados", e(SUBQ, CADENA, [SUBQ, NEMO], []) == DEEP)
    comprueba("salta el que usa otro vídeo", e(SUBQ, CADENA, [SUBQ], [NEMO]) == DEEP)
    comprueba("si todos están en uso, coge uno igual", e(SUBQ, CADENA, [SUBQ], CADENA) == NEMO)
    comprueba("probados todos: None", e(SUBQ, CADENA, CADENA, []) is None)
    comprueba("un modelo de fuera de la cadena empieza por el primero", e("claude-opus-5-5", CADENA, [], []) == SUBQ)

    trabajos.AJUSTES.d.setdefault("produccion", {})["rescate_gratis"] = {
        "activo": True, "modelos": CADENA, "pausa_ronda_min": 60, "max_rondas": 2, "ventana_h": 12}
    T = trabajos.Trabajos(None, None)
    T.estados = Estados()
    T.detener = lambda n, silencioso=False: None             # nada de matar procesos ni apagar máquinas
    ahora = time.time()

    print("rescate de un vídeo atascado")
    a, b = video("a", SUBQ), video("b", NEMO)
    T._pon(a, estado="corriendo", lanzado=ahora - 3600, hasta=8)
    T.estados.pon(a, "atascado")
    T.estados.pon(b, "trabajando")
    hechos = T._rescata_gratis(ahora)
    enc = json.loads((trabajos.VIDEOS / a / "encargo.json").read_text())
    comprueba("lo rescata", hechos == [a], [x["texto"] for x in T.avisos])
    comprueba("salta Nemotron (lo usa otro vídeo) y va a DeepSeek", enc["modelo"] == DEEP, enc["modelo"])
    comprueba("apunta el anterior en modelos_previos, con el porqué",
              enc.get("modelos_previos", [{}])[-1].get("modelo") == SUBQ and "rescate" in enc["modelos_previos"][-1].get("por", ""))
    comprueba("ESTADO.md dice que lo cambió la fábrica", "La fábrica pasó el vídeo" in (trabajos.VIDEOS / a / "ESTADO.md").read_text())
    comprueba("vuelve a la cola", T.d[a]["estado"] == "en_cola", T.d[a].get("estado"))
    comprueba("anota los probados", T.d[a]["rescate"]["probados"] == [SUBQ, DEEP], T.d[a]["rescate"])

    print("no rescata en bucle")
    T._pon(a, estado="fin")
    T.estados.pon(a, "error")
    comprueba("al momento no lo vuelve a tocar", T._rescata_gratis(ahora + 10) == [])
    T._rescata_gratis(ahora + 200)
    comprueba("pasados 2 min sigue con el siguiente libre (MiMo)", T.estados.filas and
              json.loads((trabajos.VIDEOS / a / "encargo.json").read_text())["modelo"] == MIMO)

    print("lo que no toca")
    c = video("c", "claude-opus-5-5")
    T._pon(c, estado="fin", lanzado=ahora - 600)
    T.estados.pon(c, "error")
    d = video("d", SUBQ)
    T._pon(d, estado="fin", lanzado=ahora - 2 * 86400, acabado=ahora - 2 * 86400)
    T.estados.pon(d, "error")
    f = video("f", SUBQ)
    T._pon(f, estado="detenido", lanzado=ahora - 600)
    T.estados.pon(f, "detenido")
    T._rescata_gratis(ahora + 400)
    comprueba("un vídeo de Claude sigue con Claude", json.loads((trabajos.VIDEOS / c / "encargo.json").read_text())["modelo"] == "claude-opus-5-5")
    comprueba("un fallo de hace dos días no se resucita", json.loads((trabajos.VIDEOS / d / "encargo.json").read_text())["modelo"] == SUBQ)
    comprueba("uno que paró el dueño no se toca", json.loads((trabajos.VIDEOS / f / "encargo.json").read_text())["modelo"] == SUBQ)
    for x in (c, d, f):
        T.estados.filas.pop(x)

    print("rondas")
    T._pon(a, estado="fin")
    T.estados.pon(a, "error")
    traba(a); T._rescata_gratis(ahora + 600)                  # MiMo → Hy4, después Nemotron (ocupado) y ya no queda
    traba(a); T._rescata_gratis(ahora + 800)
    traba(a); T._rescata_gratis(ahora + 1000)
    r = T.d[a]["rescate"]
    comprueba("ronda 1: probó los cinco", sorted(r["probados"]) == sorted(CADENA), r)
    traba(a); T._rescata_gratis(ahora + 1200)
    comprueba("probados todos: espera la pausa y lo dice", T.d[a]["rescate"].get("esperando") and "vuelve a intentar" in (T.d[a].get("motivo") or ""),
              T.d[a])
    antes = json.loads((trabajos.VIDEOS / a / "encargo.json").read_text())["modelo"]
    traba(a); T._rescata_gratis(ahora + 1000 + 3700)
    comprueba("pasada la hora, ronda 2 con otro modelo", T.d[a]["rescate"]["ronda"] == 2 and
              json.loads((trabajos.VIDEOS / a / "encargo.json").read_text())["modelo"] != antes, T.d[a]["rescate"])
    t = ahora + 1000 + 3700
    for _ in range(4):
        t += 200
        traba(a); T._rescata_gratis(t)
    traba(a); T._rescata_gratis(t + 4000)
    comprueba("tras la última ronda se rinde", T.d[a]["rescate"].get("rendido") is True, T.d[a]["rescate"])
    modelo_rendido = json.loads((trabajos.VIDEOS / a / "encargo.json").read_text())["modelo"]
    traba(a); T._rescata_gratis(t + 9000)
    comprueba("rendido, ya no lo mueve", json.loads((trabajos.VIDEOS / a / "encargo.json").read_text())["modelo"] == modelo_rendido)

    print("sesión que se cuelga al arrancar")
    m = video("m", HY4)
    log = trabajos.VIDEOS / m / "progreso.log"
    log.write_text("10:00:00 [bash] algo de antes\n\n===== sesión 2 · 2026-12-12 10:01:00 · hy4 =====\n", encoding="utf-8")
    hace = time.time() - 6 * 60
    os.utime(log, (hace, hace))
    comprueba("muda tras 6 min: se detecta", trabajos.sesion_muda(trabajos.VIDEOS / m, 5))
    comprueba("con 10 min de umbral todavía no", not trabajos.sesion_muda(trabajos.VIDEOS / m, 10))
    T._pon(m, estado="corriendo", lanzado=hace, hasta=8)
    T.estados.pon(m, "trabajando")
    T._rescata_gratis(time.time())
    comprueba("la rota sin esperar los 15 min", json.loads((trabajos.VIDEOS / m / "encargo.json").read_text())["modelo"] != HY4,
              [x["texto"] for x in T.avisos[-2:]])
    T.estados.filas.pop(m)
    w = video("w", HY4)
    log = trabajos.VIDEOS / w / "progreso.log"
    log.write_text("===== sesión 1 · 2026-12-12 10:01:00 · hy4 =====\n10:02:00 [read] skill\n", encoding="utf-8")
    os.utime(log, (hace, hace))
    T._pon(w, estado="corriendo", lanzado=hace, hasta=8)
    T.estados.pon(w, "trabajando")
    T._rescata_gratis(time.time())
    comprueba("una que ya escribió y sigue en plazo no se toca", json.loads((trabajos.VIDEOS / w / "encargo.json").read_text())["modelo"] == HY4)
    T.estados.filas.pop(w)

    print("al terminar")
    T.estados.pon(a, "terminado")
    T._rescata_gratis(t + 9500)
    comprueba("terminado: limpia el rescate", not T.d[a].get("rescate"))
finally:
    for v in creados:
        shutil.rmtree(v, ignore_errors=True)
    shutil.rmtree(os.environ["FABRICA_DATOS"], ignore_errors=True)

print("\n" + ("TODO BIEN" if not fallos else f"FALLAN {len(fallos)}: " + "; ".join(fallos)))
sys.exit(1 if fallos else 0)
