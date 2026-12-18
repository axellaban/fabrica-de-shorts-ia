"""    python panel/pruebas/prueba_sintaxis.py

La comprobación de sintaxis de `fotos.py` con memoria: lo que ya pasó y no ha cambiado no se vuelve a comprobar, y lo que
cambia (o se rompe) se comprueba siempre. Sobre una escena de mentira, sin pintar nada."""
import shutil
import sys
import tempfile
import time
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "herramientas"))
sys.stdout.reconfigure(encoding="utf-8")

import fotos  # noqa: E402

fallos = []


def comprueba(que: str, ok: bool, detalle: object = "") -> None:
    print(("  ✓ " if ok else "  ✗ ") + que + (f"  → {detalle}" if detalle != "" and not ok else ""))
    if not ok:
        fallos.append(que)


if not shutil.which("node"):
    print("sin node no hay nada que comprobar")
    sys.exit(0)

video = Path(tempfile.mkdtemp(prefix="fabrica-sintaxis-"))
escena = video / "escena"
(escena / "actos").mkdir(parents=True)
(escena / "motor" / "src").mkdir(parents=True)
(video / "tmp").mkdir()
for i in range(30):
    (escena / "actos" / f"acto{i}.js").write_text(f"export default {{ n: {i} }};\n", encoding="utf-8")
(escena / "motor" / "src" / "motor.js").write_text("esto no es javascript (((", encoding="utf-8")      # el motor no se mira
recuerdo = fotos._recuerdo(escena)

llamadas = []
_run = fotos.subprocess.run


def cuenta(cmd, *a, **k):
    if "--check" in cmd:                             # una comprobación: se apunta de qué fichero por su contenido
        llamadas.append(next((n for n, t in contenidos().items() if t == k.get("input")), "?"))
    return _run(cmd, *a, **k)


def contenidos() -> dict:
    return {f.name: f.read_text(encoding="utf-8") for f in (escena / "actos").glob("*.js")}


fotos.subprocess.run = cuenta


def tanda() -> tuple[list[str], list[str], float]:
    """Como una tanda de fotos: copia la escena y comprueba la copia."""
    llamadas.clear()
    copia = fotos._copia(escena)
    t0 = time.time()
    malos = fotos._sintaxis(copia, recuerdo)
    dt = time.time() - t0
    shutil.rmtree(copia, ignore_errors=True)
    return malos, list(llamadas), dt


malos, vistos, t1 = tanda()
comprueba("la primera tanda comprueba los 30 ficheros de la escena, y no los del motor", not malos and len(vistos) == 30, (malos, len(vistos)))
malos, vistos, t2 = tanda()
comprueba("la segunda, ninguno: no ha cambiado nada", not malos and not vistos, vistos)
comprueba(f"y tarda mucho menos ({t1:.2f} s → {t2:.3f} s)", t2 < t1 / 5, (t1, t2))
time.sleep(0.05)
(escena / "actos" / "acto7.js").write_text("export default { n: 7, cambiado: true };\n", encoding="utf-8")
malos, vistos, _ = tanda()
comprueba("si cambia un fichero, se comprueba solo ese", not malos and vistos == ["acto7.js"], vistos)
time.sleep(0.05)
(escena / "actos" / "acto3.js").write_text("export default { n: 3, roto: ;\n", encoding="utf-8")
malos, vistos, _ = tanda()
comprueba("un módulo roto se dice, con su nombre y su línea", len(malos) == 1 and malos[0].startswith("actos/acto3.js") and "(1)" in malos[0]
          and vistos == ["acto3.js"], (malos, vistos))
malos, vistos, _ = tanda()
comprueba("y se sigue diciendo en la tanda siguiente: lo roto no se da nunca por bueno", len(malos) == 1 and vistos == ["acto3.js"], (malos, vistos))
time.sleep(0.05)
(escena / "actos" / "acto3.js").write_text("export default { n: 3 };\n", encoding="utf-8")
(escena / "actos" / "nuevo.js").write_text("export default 1;\n", encoding="utf-8")
malos, vistos, _ = tanda()
comprueba("arreglado y con un fichero nuevo: se comprueban los dos y pasa", not malos and sorted(vistos) == ["acto3.js", "nuevo.js"], (malos, vistos))
recuerdo.write_text("esto no es json", encoding="utf-8")
malos, vistos, _ = tanda()
comprueba("con la memoria estropeada, se comprueba todo otra vez", not malos and len(vistos) == 31, len(vistos))
shutil.rmtree(video, ignore_errors=True)

print("\n" + ("TODO BIEN" if not fallos else f"{len(fallos)} FALLOS: " + "; ".join(fallos)))
sys.exit(1 if fallos else 0)
