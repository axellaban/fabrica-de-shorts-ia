"""    python panel/pruebas/prueba_fotos_partes.py

Las tandas grandes de fotos, pintadas por partes en la máquina de guardia: que las fotos se juntan en su orden, que una
tanda pequeña va de una vez, y que si una parte falla la tanda sale de una vez y ese vídeo no lo vuelve a intentar. Con una
máquina de guardia de mentira: no alquila nada."""
import os
import shutil
import sys
import tempfile
import types
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "herramientas"))
sys.stdout.reconfigure(encoding="utf-8")
os.environ.pop("FOTOS_PARTES", None)

import fotos  # noqa: E402

fallos = []


def comprueba(que: str, ok: bool, detalle: object = "") -> None:
    print(("  ✓ " if ok else "  ✗ ") + que + (f"  → {detalle}" if detalle != "" and not ok else ""))
    if not ok:
        fallos.append(que)


# una máquina de guardia de mentira: hay clave, la guardia está lista
sys.modules["manos"] = types.SimpleNamespace(clave=lambda *a, **k: "clave", guardia_lista=lambda v: {"iid": 1}, guardia_pide=lambda v: True)
video = Path(tempfile.mkdtemp(prefix="fabrica-partes-"))
proyecto = video / "escena"
proyecto.mkdir()
(video / "tmp").mkdir()
pedidas: list[list[str]] = []
falla_la = {"parte": None}


def guardia_de_mentira(v, copia, at, salida):
    """Pinta como `hyperframes snapshot`: un fichero por instante, numerado por su orden dentro de ESA llamada."""
    instantes = at.split(",")
    pedidas.append(instantes)
    if falla_la["parte"] is not None and str(salida).endswith(f"-parte{falla_la['parte']}"):
        return False
    salida.mkdir(parents=True, exist_ok=True)
    for i, t in enumerate(instantes):
        (salida / f"frame-{i:02d}-at-{t}s.png").write_text(t, encoding="utf-8")
    return True


fotos._en_guardia = guardia_de_mentira


def tanda(n: int) -> tuple[bool, list[str], list[float]]:
    pedidas.clear()
    salida = video / "tmp" / "snapshots"
    shutil.rmtree(salida, ignore_errors=True)
    instantes = [round(0.5 + i * 0.9, 3) for i in range(n)]
    ok = fotos._en_guardia_por_partes("v", proyecto, video / "tmp" / "copia", instantes, salida)
    juntas = [f.read_text(encoding="utf-8") for f in sorted(salida.glob("frame-*.png"))] if salida.is_dir() else []
    return ok, [x for x in juntas], instantes


ok, juntas, inst = tanda(8)
comprueba("una tanda de 8 fotos va de una vez", ok and len(pedidas) == 1 and len(juntas) == 8, pedidas)
ok, juntas, inst = tanda(30)
comprueba("una de 30, en tres partes a la vez", ok and len(pedidas) == 3 and sorted(len(p) for p in pedidas) == [10, 10, 10], [len(p) for p in pedidas])
comprueba("y las fotos quedan juntas y en su orden", juntas == [f"{t:g}" for t in inst], juntas[:5])
comprueba("sin restos de las partes", not list((video / "tmp").glob("snapshots-parte*")))
ok, juntas, inst = tanda(55)
comprueba("una ráfaga de 55, en cuatro", ok and len(pedidas) == 4 and juntas == [f"{t:g}" for t in inst], [len(p) for p in pedidas])
ok, juntas, inst = tanda(13)
comprueba("una de 13, en dos (7 y 6, o 6 y 7)", ok and sorted(len(p) for p in pedidas) == [6, 7] and juntas == [f"{t:g}" for t in inst], [len(p) for p in pedidas])
os.environ["FOTOS_PARTES"] = "0"
ok, juntas, inst = tanda(30)
comprueba("con FOTOS_PARTES=0, de una vez", ok and len(pedidas) == 1 and len(juntas) == 30, len(pedidas))
os.environ.pop("FOTOS_PARTES")
falla_la["parte"] = 1
ok, juntas, inst = tanda(30)
comprueba("si una parte falla, la tanda sale entera de una vez", ok and len(pedidas) == 4 and len(pedidas[-1]) == 30
          and juntas == sorted(juntas, key=lambda x: inst.index(float(x))) and len(juntas) == 30, [len(p) for p in pedidas])
comprueba("y deja apuntado que ese vídeo no lo vuelva a intentar", (video / "tmp" / ".fotos-sin-partes").is_file())
falla_la["parte"] = None
ok, juntas, inst = tanda(30)
comprueba("la siguiente tanda de ese vídeo ya va de una vez", ok and len(pedidas) == 1, len(pedidas))
(video / "tmp" / ".fotos-sin-partes").unlink()
try:
    import fcntl
except ImportError:
    print("  (en Windows no hay tope de navegadores que probar: allí las fotos no van a la guardia)")
else:
    # otras tandas del mismo vídeo (sin partir, o del banco) ya ocupan dos de los cuatro navegadores del cupo
    ocupadas = []
    for i in range(2):
        f = open(video / "tmp" / f".partes-{i}.cerrojo", "w")
        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        ocupadas.append(f)
    ok, juntas, inst = tanda(55)
    comprueba("con dos navegadores ya ocupados por otras tandas, una ráfaga de 55 va solo en dos partes", ok and len(pedidas) == 2
              and juntas == [f"{t:g}" for t in inst], [len(p) for p in pedidas])
    for i in (2, 3):
        f = open(video / "tmp" / f".partes-{i}.cerrojo", "w")
        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        ocupadas.append(f)
    ok, juntas, inst = tanda(55)
    comprueba("con los cuatro ocupados nadie reparte: va de una vez, y sin esperar a nadie", ok and len(pedidas) == 1 and len(juntas) == 55,
              [len(p) for p in pedidas])
    for f in ocupadas:
        f.close()
    ok, juntas, inst = tanda(55)
    comprueba("al quedar libres, otra vez en cuatro", ok and len(pedidas) == 4, [len(p) for p in pedidas])
    ok, juntas, inst = tanda(8)
    libres = fotos._sitios(proyecto, 4)
    comprueba("y una tanda pequeña suelta su sitio al acabar", len(libres) == 4, len(libres))
    for f in libres:
        f.close()
sys.modules["manos"].guardia_lista = lambda v: None
ok, juntas, inst = tanda(30)
comprueba("sin guardia lista no se reparte: se pide, como siempre", len(pedidas) == 1 and len(pedidas[0]) == 30, [len(p) for p in pedidas])
shutil.rmtree(video, ignore_errors=True)

print("\n" + ("TODO BIEN" if not fallos else f"{len(fallos)} FALLOS: " + "; ".join(fallos)))
sys.exit(1 if fallos else 0)
