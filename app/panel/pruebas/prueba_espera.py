"""    python panel/pruebas/prueba_espera.py

Que un vídeo no se cae cuando Claude llega a un límite: se queda en espera y sigue solo. Sin gastar Claude ni alquilar nada:
el CLI es uno de mentira (`claude-limite.py`) que corta por la ventana de 5 horas, por la semanal, con solo el texto del
límite o muriéndose sin decir nada, y `fabrica.py producir` corre de verdad contra él con esperas de segundos.

Comprueba, en cada caso: que deja `espera.json` (por qué y hasta cuándo), que el panel lo enseña como «en espera» y no como
atascado ni fallado, que a su hora retoma la MISMA conversación con el aviso de qué pasó, que parar por un límite no gasta
intentos, que «Reintentar ahora» (borrar la espera) lo despierta, y que la cola del panel no lanza vídeos contra un límite.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parents[1]
os.environ["FABRICA_DATOS"] = tempfile.mkdtemp(prefix="fabrica-espera-")
# la cola de abajo da pasos (`paso`), y cada paso puede correr el repaso de las máquinas de vast.ai: aquí, nunca contra la cuenta
os.environ["FABRICA_SIN_MAQUINAS"] = "1"
sys.path.insert(0, str(AQUI.parent))
sys.stdout.reconfigure(encoding="utf-8")

import trabajos  # noqa: E402
import videos  # noqa: E402

FALSO = str(AQUI / ("claude-limite.cmd" if os.name == "nt" else "claude-limite"))
CUENTA = tempfile.mkdtemp(prefix="fabrica-espera-cuenta-")          # sin sesión: el uso no se puede leer, como si fallara
LIBRO_CUPO = RAIZ / "cupo.jsonl"
cupo_antes = LIBRO_CUPO.read_bytes() if LIBRO_CUPO.exists() else None
fallos = []


def comprueba(que: str, ok: bool, detalle: object = "") -> None:
    print(("  ✓ " if ok else "  ✗ ") + que + (f"  → {detalle}" if detalle != "" and not ok else ""))
    if not ok:
        fallos.append(que)


def video_nuevo(sufijo: str) -> Path:
    v = RAIZ / "videos" / f"prueba-espera-{os.getpid()}-{sufijo}"
    v.mkdir(parents=True)
    (v / "encargo.json").write_text(json.dumps({"nombre": v.name, "idioma": "es-ES", "idioma_nombre": "español de España",
                                                "nicho": "prueba", "idea": "una prueba", "fuente_url": "", "fuente_fichero": "",
                                                "duracion_objetivo": 58, "duracion_max": 59.5, "voz": "",
                                                "modelo": "claude-opus-5-5", "creado": "2026-11-21 12:00"}), encoding="utf-8")
    return v


def lanza(v: Path, guion: str, vuelve: float = 3, extra: list | None = None, sin_hora: float = 2) -> subprocess.Popen:
    env = {**os.environ, "FABRICA_CLAUDE_BIN": FALSO, "FABRICA_SIN_MAQUINAS": "1", "FABRICA_ESPERA_MARGEN": "1",
           "FABRICA_ESPERA_PASO": "0.3", "FABRICA_ESPERA_SIN_HORA": str(sin_hora), "FALSO_VIDEO": str(v), "FALSO_GUION": guion,
           "FALSO_VUELVE_S": str(vuelve), "FABRICA_SILENCIO_RECHAZO": "1.5", "PYTHONUTF8": "1"}
    return subprocess.Popen([sys.executable, str(RAIZ / "fabrica.py"), "producir", v.name, "--hasta", "1", "--cuenta", CUENTA,
                             "--tope-cupo", "92", *(extra or [])], cwd=RAIZ, env=env, stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")


def espera_fichero(v: Path, segundos: float = 30) -> dict | None:
    fin = time.time() + segundos
    while time.time() < fin:
        try:
            return json.loads((v / "espera.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            time.sleep(0.1)
    return None


def llamadas(v: Path) -> list[dict]:
    return [json.loads(x) for x in (v / "falso.jsonl").read_text(encoding="utf-8").splitlines()]


def filas(v: Path) -> list[dict]:
    return [json.loads(x) for x in (v / "sesiones.jsonl").read_text(encoding="utf-8").splitlines()]


estados = videos.Estados(None, None)
hechos: list[Path] = []
try:
    print("El límite de 5 horas a mitad de un vídeo")
    v = video_nuevo("a")
    hechos.append(v)
    t0 = time.time()
    p = lanza(v, "limite,ok", vuelve=3)
    e = espera_fichero(v)
    comprueba("deja espera.json con el límite, la hora y la conversación", bool(e) and e["tipo"] == "five_hour" and e["hora_sabida"]
              and e["conversacion"] == "conv-falsa-1" and 2 <= e["hasta"] - t0 <= 12 and "5 horas" in e["motivo"], e)
    r = estados.resumen(v)
    comprueba("el panel lo enseña en espera, con su hora y su porqué", r["estado"] == "sin_cupo" and (r.get("espera") or {}).get("hasta") == (e or {}).get("hasta")
              and "5 horas" in str(r.get("motivo")), {k: r.get(k) for k in ("estado", "espera", "motivo")})
    salida, _ = p.communicate(timeout=60)
    comprueba("acaba bien, sin que nadie lo toque", p.returncode == 0 and (v / "investigacion.md").is_file(), salida[-600:])
    ll = llamadas(v)
    comprueba("retoma la misma conversación", len(ll) == 2 and "--resume" in ll[1]["args"] and "conv-falsa-1" in ll[1]["args"], ll)
    comprueba("y le dice qué pasó", ll[1]["entrada"].startswith("Tu sesión se paró porque la cuenta llegó a un límite"), ll[1]["entrada"][:80])
    comprueba("no siguió antes de la hora que decía la espera", bool(e) and time.time() >= e["hasta"] - 0.4, round(time.time() - t0, 1))
    comprueba("la espera se borra al seguir", not (v / "espera.json").exists())
    f = filas(v)
    comprueba("las dos sesiones quedan apuntadas, y la retomada solo con lo suyo", len(f) == 2 and f[0]["error"] and f[1]["fin"] == "success"
              and abs(f[1]["coste_api_usd"] - 0.5) < 1e-9 and abs(f[1]["coste_api_acumulado"] - 1.0) < 1e-9, f)
    registro = (v / "progreso.log").read_text(encoding="utf-8")
    comprueba("y en el registro del vídeo se lee la espera y la vuelta", "⏸ en espera" in registro and "▶ vuelve de la espera" in registro)
    comprueba("el panel ya no lo da por parado", estados.resumen(v)["estado"] != "sin_cupo", estados.resumen(v)["estado"])
    prog = videos.lee_progreso(v)
    tr = prog["tramos"]
    comprueba("la espera no cuenta como tiempo trabajado: dos tramos, y nada entre uno y otro", len(tr) == 2
              and tr[1][0] - tr[0][1] >= 2.5 and videos.trabajado(tr, tr[0][1], tr[1][0]) == 0, tr)
    textos = [r["texto"] for r in prog["registro"]]
    comprueba("y en la actividad sale como un aviso de la fábrica, no como algo que dice Claude", any(t.startswith("En espera: La cuenta ha llegado al límite de 5 horas") for t in textos)
              and "Claude ha vuelto: sigue donde lo dejó" in textos, textos[-6:])

    print("El límite semanal, y dos veces seguidas: parar por un límite no gasta intentos")
    v = video_nuevo("b")
    hechos.append(v)
    p = lanza(v, "semanal,limite,ok", vuelve=2, extra=["--max-sesiones", "1"])
    e = espera_fichero(v)
    comprueba("la primera espera es por el semanal", bool(e) and e["tipo"] == "seven_day" and "semanal" in e["motivo"], e)
    salida, _ = p.communicate(timeout=90)
    ll = llamadas(v)
    comprueba("con un solo intento permitido, espera dos veces y acaba", p.returncode == 0 and len(ll) == 3
              and all("conv-falsa-1" in x["args"] for x in ll[1:]), (p.returncode, [x["args"][-2:] for x in ll], salida[-400:]))

    print("«Reintentar ahora»: borrar la espera lo despierta")
    v = video_nuevo("c")
    hechos.append(v)
    p = lanza(v, "limite,ok", vuelve=600)
    e = espera_fichero(v)
    comprueba("espera diez minutos", bool(e) and e["hasta"] - time.time() > 500, e)
    t1 = time.time()
    (v / "espera.json").unlink()
    salida, _ = p.communicate(timeout=60)
    comprueba("y al quitarle la espera sigue en segundos", p.returncode == 0 and time.time() - t1 < 20, (p.returncode, round(time.time() - t1, 1)))

    print("Sin hora: el texto de un límite sin avisos, y el CLI que se muere sin decir nada")
    v = video_nuevo("d")
    hechos.append(v)
    p = lanza(v, "texto,ok", sin_hora=2)
    e = espera_fichero(v)
    comprueba("reconoce el texto del límite y espera sin hora sabida", bool(e) and e["hora_sabida"] is False and e["conversacion"] == "conv-falsa-1", e)
    r = estados.resumen(v)
    comprueba("el panel lo enseña en espera", r["estado"] == "sin_cupo", r["estado"])
    salida, _ = p.communicate(timeout=60)
    comprueba("y lo vuelve a probar y acaba", p.returncode == 0 and len(llamadas(v)) == 2, salida[-400:])
    v = video_nuevo("e")
    hechos.append(v)
    p = lanza(v, "muere,ok", sin_hora=2)
    e = espera_fichero(v)
    salida, _ = p.communicate(timeout=60)
    ll = llamadas(v)
    comprueba("un CLI que se cae no tumba el vídeo: espera, prueba otra vez y acaba", bool(e) and p.returncode == 0 and len(ll) == 2
              and "--resume" not in ll[1]["args"], (e, p.returncode, salida[-400:]))

    print("El CLI que, rechazado, se queda esperando él solo; y el que sigue con uso extra de pago")
    v = video_nuevo("h")
    hechos.append(v)
    t1 = time.time()
    p = lanza(v, "callado,ok", vuelve=3)
    e = espera_fichero(v)
    comprueba("si se queda callado tras el rechazo, se corta y la espera la lleva la fábrica", bool(e) and e["tipo"] == "five_hour"
              and e["hora_sabida"] and time.time() - t1 < 30, (e, round(time.time() - t1, 1)))
    salida, _ = p.communicate(timeout=90)
    ll = llamadas(v)
    comprueba("y a su hora retoma y acaba", p.returncode == 0 and len(ll) == 2 and "--resume" in ll[1]["args"], (p.returncode, salida[-400:]))
    v = video_nuevo("i")
    hechos.append(v)
    p = lanza(v, "extra")
    salida, _ = p.communicate(timeout=60)
    comprueba("con uso extra de pago no hay espera: sigue trabajando", p.returncode == 0 and len(llamadas(v)) == 1
              and "en espera" not in salida, salida[-400:])

    print("Un trabajo que acaba sin pasar la puerta y nombra un límite en su resumen no es un corte")
    sys.path.insert(0, str(RAIZ))
    import fabrica  # noqa: E402
    lim = fabrica._Limites()
    largo = "He terminado la investigación. La API de vast.ai tiene un rate limit de una petición por segundo. " * 4
    comprueba("el resumen largo de un trabajo no se toma por un límite", fabrica._corte(largo, True, False, lim, Path(CUENTA), "claude-opus-5-5", 92) is None)
    c = fabrica._corte("Weekly limit reached ∙ resets Mon 9am", True, True, lim, Path(CUENTA), "claude-opus-5-5", 92)
    comprueba("la línea corta de un límite, sí", bool(c) and c["hasta"] is None, c)
    lim.mira({"status": "rejected", "rateLimitType": "seven_day_opus", "resetsAt": 1900000000})
    c = fabrica._corte("", True, True, lim, Path(CUENTA), "claude-opus-5-5", 92)
    comprueba("y el rechazo del CLI trae su hora y el nombre del modelo", bool(c) and c["hasta"] == 1900000000 and "Opus" in c["motivo"], c)

    print("La cola del panel no lanza vídeos contra un límite")

    class Costes:
        uso: dict = {}

    cola = trabajos.Trabajos(None, Costes())
    ahora = time.time()
    Costes.uso = {"ok": True, "limites": [{"tipo": "session", "pct": 100, "modelo": "", "reinicio": ahora + 1800},
                                          {"tipo": "weekly_all", "pct": 40, "modelo": "", "reinicio": ahora + 90000}]}
    lleno, por, cuando = cola._cupo_lleno("claude-opus-5-5")
    comprueba("con la ventana de 5 horas llena, espera a su reinicio", lleno and "5 horas" in por and abs(cuando - (ahora + 1800)) < 1, (lleno, por))
    comprueba("también para Fable, que tiene su propio cupo", cola._cupo_lleno("claude-fable-5-2")[0])
    Costes.uso["limites"][0]["reinicio"] = ahora - 60
    comprueba("una lectura vieja de una ventana ya reiniciada no para a nadie", not cola._cupo_lleno("claude-opus-5-5")[0])
    Costes.uso["limites"][1]["pct"] = 93
    comprueba("el tope del dueño sobre el semanal sigue valiendo", cola._cupo_lleno("claude-opus-5-5")[0] and not cola._cupo_lleno("claude-fable-5-2")[0])
    Costes.uso = {"ok": True, "limites": []}
    v = video_nuevo("f")
    hechos.append(v)
    (v / "espera.json").write_text(json.dumps({"hasta": ahora + 900, "tipo": "five_hour", "motivo": "La cuenta ha llegado al límite de 5 horas de Claude",
                                               "conversacion": "c1", "modelo": "claude-opus-5-5", "pid": os.getpid()}), encoding="utf-8")
    cola.d[v.name] = {"origen": "panel", "estado": "corriendo", "pid": os.getpid(), "lanzado": ahora}
    lleno, por, cuando = cola._cupo_lleno("claude-opus-5-5")
    comprueba("si un vídeo en marcha ya espera a Claude, los de la cola esperan con él", lleno and abs(cuando - (ahora + 900)) < 1, (lleno, por))
    estados.trabajos = cola
    r = estados.resumen(v)
    comprueba("y ese vídeo, vivo y esperando, sale «en espera» y no «atascado»", r["estado"] == "sin_cupo" and r["espera"]["hasta"] == ahora + 900, r["estado"])

    print("Si quien esperaba muere (se reinicia el servidor), el panel lo relanza a su hora y con su conversación")
    lanzados: list = []
    cola.estados = estados                               # como en el servidor: la cola mira el estado de cada vídeo

    def lanza_de_mentira(n, hasta, retomar=None):
        lanzados.append((n, hasta, retomar))
        cola._pon(n, estado="corriendo", pid=os.getpid())
        return os.getpid()

    cola.lanza = lanza_de_mentira
    v = video_nuevo("g")
    hechos.append(v)
    ficha = {"hasta": time.time() + 600, "tipo": "five_hour", "motivo": "La cuenta ha llegado al límite de 5 horas de Claude",
             "conversacion": "conv-de-antes", "modelo": "claude-opus-5-5", "pid": 999999}
    (v / "espera.json").write_text(json.dumps(ficha), encoding="utf-8")
    cola.d = {v.name: {"origen": "panel", "estado": "fin", "hasta": 8, "lanzado": time.time() - 100}}
    comprueba("sin nadie esperando por él, sigue saliendo «en espera»", estados.resumen(v)["estado"] == "sin_cupo", estados.resumen(v)["estado"])
    cola.paso()
    comprueba("antes de su hora no se relanza", cola.d[v.name]["estado"] == "fin" and not lanzados, (cola.d[v.name]["estado"], lanzados))
    (v / "espera.json").write_text(json.dumps({**ficha, "hasta": time.time() - 5}), encoding="utf-8")
    cola.paso()
    comprueba("a su hora entra en la cola con la conversación que dejó", cola.d[v.name]["estado"] == "en_cola"
              and cola.d[v.name]["retomar"] == "conv-de-antes", cola.d[v.name])
    cola.paso()
    comprueba("y se lanza retomándola", lanzados == [(v.name, 8, "conv-de-antes")], lanzados)
    cola.d[v.name].update(estado="fin", pid=None)
    cola.paso()
    comprueba("si vuelve a caer enseguida, no se relanza en bucle (diez minutos entre intentos)", len(lanzados) == 1
              and cola.d[v.name]["estado"] == "fin", (lanzados, cola.d[v.name]["estado"]))
finally:
    for v in hechos:
        shutil.rmtree(v, ignore_errors=True)
    if cupo_antes is not None:
        LIBRO_CUPO.write_bytes(cupo_antes)
    elif LIBRO_CUPO.exists():
        LIBRO_CUPO.unlink()

print("\n" + ("TODO BIEN" if not fallos else f"{len(fallos)} FALLOS: " + "; ".join(fallos)))
sys.exit(1 if fallos else 0)
