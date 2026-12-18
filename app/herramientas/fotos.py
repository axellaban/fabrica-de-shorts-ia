"""Fotos de una escena sin renderizarla: fotogramas sueltos pintados aquí mismo (gratis), su hoja de contactos y la puerta
del motor. Es la forma de mirar lo que se está haciendo antes de alquilar una máquina.

    python fotos.py <vídeo o proyecto> --at 0.1,2.4,31        fotos en esos segundos
    python fotos.py <vídeo o proyecto> --planos 3,4,7         una foto a mitad de esos planos (por su número en la historia, desde 1)
    python fotos.py <vídeo o proyecto> --hoja [48]            N fotos repartidas por todo el vídeo, y su hoja (por defecto 48)
    python fotos.py <vídeo o proyecto> --de 0 --a 3 --fps 8   una ráfaga de un tramo, para ver el movimiento, y su hoja
    python fotos.py <vídeo o proyecto> --comprobar            la puerta de HyperFrames (`check`): tiene que pasar antes de un render
    … [--nombre gancho]   un nombre para la hoja y la tanda          … [--entero]   las fotos a 1080x1920 (por defecto, 540x960)
    … [--sin-tarjeta]     pintar por software aunque haya tarjeta (como saldrá en una VPS)

Sin tarjeta (una VPS) las fotos se pintan **en la máquina de guardia del vídeo**: una máquina alquilada con tarjeta que se
pide sola en la primera foto, tarda un par de minutos en estar y desde entonces pinta todas las tandas del vídeo, varias a
la vez, como en un ordenador con tarjeta (`manos.py`, «la guardia»; FOTOS_EN_GPU=0 lo apaga, y sin clave de vast.ai no se
intenta). Mientras llega, o si falla, se pintan aquí con el procesador: **a media resolución** (540x960, que es como se
guardan de todos modos; `--entero` las pinta enteras) y **por turnos** (una tanda a la vez por cada dos núcleos): las que
coinciden hacen cola en vez de pelearse por el procesador. Medido el 20-11-2026 en la VPS de la fábrica: cuatro montadores pidiendo fotos enteras a la
vez tardaban de 2 a 5 minutos por tanda, y la escena de un vídeo se fue de 10 minutos a 70. Y la puerta (`--comprobar`)
es allí la ligera: el lint y tres fotos de prueba (`_puerta_ligera` dice por qué).

`<vídeo o proyecto>` es la carpeta de un vídeo (se usa su `escena/`) o directamente una carpeta con su `index.html`. Las fotos
quedan en `<carpeta>/fotos/<nombre>/` con su segundo en el nombre (`t012.40.jpg`) y la hoja al lado (`hoja-<nombre>.jpg`,
8 por fila, por orden); cada tanda dice qué ficheros ha dejado.

Cada tanda trabaja sobre una copia de la escena tal como está en ese instante: **varias tandas pueden correr a la vez** (un
subagente por acto, cada uno con su `--nombre`) sin pisarse. Antes de pintar se comprueba la sintaxis de cada `.js` de la
escena: si uno no carga, la pantalla saldría negra, y aquí se dice cuál es y en qué línea.

`--planos` necesita `planos.json` en la escena (lo deja `python fotos.py <vídeo> --tiempos`, que saca de la historia dónde
empieza cada plano). La versión de HyperFrames, la de `version-hyperframes.txt`. Sin tarjeta (una VPS) pinta por software
y cada foto tarda un par de segundos. Lo que aquí no se pueda pintar se pide a una máquina alquilada: `manos.py fotos`.
"""
from __future__ import annotations

import json
import math
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

NO_VIAJA = {"snapshots", "fotos", "fotos-banco", "renders", "node_modules", "audio", "voz", "tmp"}


def _arg(nombre: str, defecto: str | None = None) -> str | None:
    if nombre not in sys.argv:
        return defecto
    i = sys.argv.index(nombre)
    return sys.argv[i + 1] if i + 1 < len(sys.argv) and not sys.argv[i + 1].startswith("--") else defecto


def _proyecto(ruta: Path) -> tuple[Path, Path]:
    """La carpeta del proyecto de HyperFrames y dónde se dejan sus fotos."""
    if (ruta / "escena" / "index.html").is_file():
        return ruta / "escena", ruta / "fotos"
    if (ruta / "index.html").is_file():
        return ruta, ruta / "fotos"
    sys.exit(f"{ruta} no es un vídeo (con su escena/) ni un proyecto (con su index.html)")


def _hf(proyecto: Path) -> str:
    f = proyecto / "version-hyperframes.txt"
    return "hyperframes@" + (f.read_text(encoding="utf-8").strip() if f.is_file() else "0.8.61")


def _npx(carpeta: Path, version: str, args: list[str], limite: int = 1800) -> subprocess.CompletedProcess:
    npx = shutil.which("npx") or "npx"
    return subprocess.run([npx, "--yes", version, *args], cwd=carpeta, capture_output=True, text=True, encoding="utf-8",
                          errors="replace", timeout=limite)


def sin_tarjeta() -> bool:
    """¿Se pinta por software? Lo pide la orden, lo dice FOTOS_SIN_TARJETA (1/0), o es un Linux sin tarjeta a la vista."""
    if "--sin-tarjeta" in sys.argv:
        return True
    forzado = os.environ.get("FOTOS_SIN_TARJETA", "").strip()
    if forzado in ("0", "1"):
        return forzado == "1"
    if not sys.platform.startswith("linux"):
        return False
    return not (shutil.which("nvidia-smi") or any(Path("/dev/dri").glob("renderD*")))


def _a_media(tmp: Path) -> bool:
    """La copia de la escena, a la mitad de ancho y de alto: el motor lo escala todo por la altura, así que la foto es la
    misma con la cuarta parte de píxeles que pintar."""
    f = tmp / "index.html"
    html = f.read_text(encoding="utf-8")
    m = re.search(r'data-width="(\d+)"\s+data-height="(\d+)"', html)
    if not m:
        return False
    w, h = int(m.group(1)) // 2, int(m.group(2)) // 2
    html = html.replace(m.group(0), f'data-width="{w}" data-height="{h}"')
    html = re.sub(r'(<meta name="viewport" content=")[^"]*(")', rf"\g<1>width={w}, height={h}\g<2>", html)
    f.write_text(html, encoding="utf-8")
    return True


def a_la_vez() -> int:
    """Cuántas tandas se pintan a la vez con el procesador: una por cada dos núcleos (FOTOS_A_LA_VEZ lo cambia)."""
    try:
        n = int(os.environ.get("FOTOS_A_LA_VEZ") or 0)
    except ValueError:
        n = 0
    return max(1, n or (os.cpu_count() or 2) // 2)


class _Turno:
    """Sin tarjeta, las tandas por turnos: tantos cerrojos como tandas caben a la vez (uno por cada dos núcleos); cada uno es
    un fichero que el sistema suelta solo si el proceso muere."""

    def __init__(self, hace_falta: bool):
        self.hace_falta, self.f = hace_falta, None

    def __enter__(self):
        if not self.hace_falta:
            return self
        try:
            import fcntl
        except ImportError:            # Windows: no hay VPS sin tarjeta que proteger
            return self
        base = os.environ.get("FOTOS_CERROJO", "/tmp/fabrica-fotos.cerrojo")
        rutas = [Path(base if i == 0 else f"{base}.{i}") for i in range(a_la_vez())]
        t0 = time.time()
        while self.f is None:
            for ruta in rutas:
                try:
                    f = open(ruta, "w")
                except OSError:
                    continue
                try:
                    fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    self.f = f
                    break
                except OSError:
                    f.close()
            if self.f is None:
                if time.time() - t0 > 1500:      # mejor pintar a la vez que no pintar
                    break
                time.sleep(1.5)
        if time.time() - t0 > 5:
            print(f"(esperé {time.time() - t0:.0f} s a que acabara otra tanda de fotos)")
        return self

    def __exit__(self, *_):
        if self.f:
            self.f.close()


def en_gpu() -> bool:
    """¿Se intenta pintar en la máquina de guardia? Solo donde no hay tarjeta (con tarjeta, aquí mismo es más rápido)."""
    return os.environ.get("FOTOS_EN_GPU", "1").strip() != "0" and sin_tarjeta()


def _en_guardia(video: str, proyecto: Path, at: str, salida: Path) -> bool:
    """Las fotos, en la máquina de guardia de ese vídeo. Si aún no hay, la pide (arranca sola por detrás) y devuelve False:
    esta tanda se pinta aquí. Nada de lo que falle en el camino se enseña: se pinta aquí y ya."""
    try:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import manos
        if not manos.clave("VAST_API_KEY", obligatoria=False):
            return False
        if not manos.guardia_lista(video):
            manos.guardia_pide(video)
            return False
        ok, por_que = manos.guardia_fotos(video, proyecto, ["--at", at, "--no-end", "--timeout", "90000"], salida)
        if not ok:
            # No se enseña, pero se apunta: una tanda que falla en la guardia se pinta aquí con el procesador y tarda diez
            # veces más (21-11-2026: en la tanda de diez vídeos pasó una o dos veces por vídeo, sin que nadie supiera por qué)
            try:
                with (manos.CASA / "fotos-fallos.log").open("a", encoding="utf-8") as f:
                    f.write(f"{time.strftime('%Y-%m-%d %H:%M:%S')} {video} · {at.count(',') + 1} fotos · "
                            + " ".join(str(por_que).split())[-400:] + "\n")
            except OSError:
                pass
        return ok
    except Exception:
        return False


def _partes(n: int, proyecto: Path) -> int:
    """En cuántos procesos a la vez se pinta una tanda de `n` fotos en la máquina de guardia. `hyperframes snapshot` va
    foto a foto (0,87 s cada una, medido el 21-11-2026 en 226 tandas) y la máquina tiene de sobra para varios navegadores:
    una hoja de 24 planos, en tres partes. Las pequeñas, de una vez: lo fijo de cada parte (conectar, arrancar el
    navegador, montar la escena) no compensa. FOTOS_PARTES=0 lo apaga, y si una vez falla, ese vídeo no lo vuelve a probar.

    Medido ese día en una máquina de verdad (RTX 4060 Ti, desde la VPS): la ráfaga de 55 fotos, de 56 s a 31-35 s; la hoja
    de 24 planos, de 29-37 s a 20-24 s; las fotos, idénticas byte a byte a las de una sola pasada. Cuatro tandas de 13 a
    la vez (cuatro montadores) no ganan nada: ahí manda el servidor, no la máquina."""
    if os.environ.get("FOTOS_PARTES", "1").strip() == "0" or (proyecto.parent / "tmp" / ".fotos-sin-partes").exists():
        return 1
    return 1 if n < 12 else 2 if n < 24 else 3 if n < 48 else 4


def _en_guardia_por_partes(video: str, proyecto: Path, copia: Path, instantes: list[float], salida: Path) -> bool:
    """Como `_en_guardia`, pero una tanda grande se reparte en varias a la vez (cada una es una tanda normal: su conexión, su
    carpeta en la máquina) y las fotos se juntan aquí por orden, con nombres que ordenan igual que los de una sola."""
    at = ",".join(f"{t:g}" for t in instantes)
    fichas = _sitios(proyecto, _partes(len(instantes), proyecto))
    try:
        return _reparte(video, proyecto, copia, instantes, salida, at, max(1, len(fichas)))
    finally:
        for f in fichas:
            f.close()


# Los navegadores que las tandas de un vídeo pueden tener abiertos a la vez en la máquina de guardia CONTANDO las partes.
# Repartir solo gana cuando la máquina no está ocupada: medido el 21-11-2026 en una de verdad, con cinco tandas a la vez
# (como cinco montadores) partir no ahorró nada y una parte falló. Así que cada tanda coge un sitio y, si quedan libres,
# los de sus partes; con cuatro tandas a la vez nadie reparte y todo va como antes. La tanda que no encuentra sitio se pinta
# igual, de una vez: el cupo no frena a nadie, solo decide quién puede abrir navegadores de más.
NAVEGADORES_A_LA_VEZ = 4


def _sitios(proyecto: Path, quiere: int) -> list:
    """Hasta `quiere` sitios del cupo de navegadores de ese vídeo (cerrojos de fichero: el sistema los suelta si el proceso
    muere). Ninguno: la tanda va de una vez. Los que devuelve hay que cerrarlos al acabar."""
    try:
        import fcntl
    except ImportError:                     # Windows no tiene estos cerrojos: sin cupo (allí las fotos van con su tarjeta)
        return [open(os.devnull) for _ in range(quiere)]
    try:
        tope = max(1, int(os.environ.get("FOTOS_NAVEGADORES") or NAVEGADORES_A_LA_VEZ))
    except ValueError:
        tope = NAVEGADORES_A_LA_VEZ
    cogidas = []
    base = proyecto.parent / "tmp"
    for i in range(tope):
        if len(cogidas) >= quiere:
            break
        try:
            base.mkdir(exist_ok=True)
            f = open(base / f".partes-{i}.cerrojo", "w")
        except OSError:
            continue
        try:
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
            cogidas.append(f)
        except OSError:
            f.close()
    return cogidas


def _reparte(video: str, proyecto: Path, copia: Path, instantes: list[float], salida: Path, at: str, k: int) -> bool:
    if k == 1:
        return _en_guardia(video, copia, at, salida)
    try:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import manos
        if not manos.clave("VAST_API_KEY", obligatoria=False) or not manos.guardia_lista(video):
            return _en_guardia(video, copia, at, salida)       # sin guardia todavía: la pide, como siempre
    except Exception:
        return False
    from concurrent.futures import ThreadPoolExecutor
    corte = [round(i * len(instantes) / k) for i in range(k + 1)]
    trozos = [instantes[corte[i]:corte[i + 1]] for i in range(k)]
    carpetas = [salida.parent / f"{salida.name}-parte{i}" for i in range(k)]
    with ThreadPoolExecutor(k) as ex:
        oks = list(ex.map(lambda x: _en_guardia(video, copia, ",".join(f"{t:g}" for t in x[0]), x[1]), zip(trozos, carpetas)))
    fotos_de = [sorted(c.glob("frame-*.png")) if c.is_dir() else [] for c in carpetas]
    if all(oks) and all(len(f) == len(t) for f, t in zip(fotos_de, trozos)):
        salida.mkdir(parents=True, exist_ok=True)
        n = 0
        for lista in fotos_de:
            for f in lista:
                f.replace(salida / f"frame-{n:04d}.png")
                n += 1
        for c in carpetas:
            shutil.rmtree(c, ignore_errors=True)
        return True
    # una parte no salió: esta tanda, de una vez como siempre, y este vídeo ya no lo vuelve a probar por partes
    for c in carpetas:
        shutil.rmtree(c, ignore_errors=True)
    try:
        (proyecto.parent / "tmp" / ".fotos-sin-partes").write_text(time.strftime("%Y-%m-%d %H:%M:%S"), encoding="utf-8")
    except OSError:
        pass
    return _en_guardia(video, copia, at, salida)


def _limpio(texto: str) -> str:
    return re.sub(r"\x1b\[[0-9;?]*[A-Za-z]", "", texto or "")


def _copia(proyecto: Path) -> Path:
    """La escena, copiada tal como está ahora a una carpeta de usar y tirar: cada tanda de fotos pinta la suya."""
    base = proyecto.parent / "tmp"
    base.mkdir(exist_ok=True)
    tmp = base / f"fotos-{os.getpid()}-{int(time.time() * 1000) % 10_000_000}"
    shutil.copytree(proyecto, tmp, ignore=lambda d, nombres: [n for n in nombres if n in NO_VIAJA or n.startswith(".")
                                                              or n.lower().endswith((".mp4", ".wav", ".mp3", ".m4a"))])
    return tmp


def _sintaxis(carpeta: Path, recuerdo: Path | None = None) -> list[str]:
    """Los `.js` de la escena (no los del motor) que no pasan `node --check`, con su error.

    Cada comprobación arranca un `node`, y una escena tiene unos cuarenta ficheros: 1,4 s por tanda en una VPS parada, y hay
    más de veinte tandas por vídeo (medido el 21-11-2026). Entre una tanda y la siguiente cambian uno o dos, así que los que
    ya pasaron y siguen igual (misma fecha y mismo tamaño) no se vuelven a comprobar: se apuntan en `recuerdo`."""
    node = shutil.which("node")
    if not node:
        return []
    vistos: dict = {}
    if recuerdo:
        try:
            vistos = json.loads(recuerdo.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            vistos = {}
        if not isinstance(vistos, dict):
            vistos = {}
    buenos: dict = {}
    malos = []
    for f in sorted(carpeta.rglob("*.js")):
        rel = f.relative_to(carpeta).as_posix()
        if rel.startswith("motor/") or "/node_modules/" in rel:
            continue
        st = f.stat()
        marca = [st.st_mtime_ns, st.st_size]
        if vistos.get(rel) == marca:
            buenos[rel] = marca
            continue
        # Como módulo y por la entrada: `node --check fichero.js` en Node 24 da por bueno un módulo roto (primero lo lee
        # como script, ve un `import` y no sigue), y los ficheros de una escena son todos módulos. Así vale en Node 22 y 24.
        try:
            texto = f.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        r = subprocess.run([node, "--input-type=module", "--check", "-"], input=texto, capture_output=True, text=True,
                           encoding="utf-8", errors="replace")
        if r.returncode != 0:
            lineas = [x for x in (r.stderr or "").splitlines() if x.strip()]
            donde = next((x for x in lineas if x.startswith("[stdin]:") or (rel.split("/")[-1] in x and ":" in x)), "")
            que = next((x for x in lineas if "Error" in x), lineas[-1] if lineas else "error de sintaxis")
            malos.append(f"{rel}: {que.strip()} {('(' + donde.strip().rsplit(':', 1)[-1] + ')') if donde else ''}".strip())
        else:
            buenos[rel] = marca
    if recuerdo and buenos != vistos:
        try:                                    # varias tandas a la vez: cada una escribe entero y cambia el fichero de golpe
            tmp = recuerdo.with_name(f"{recuerdo.name}.{os.getpid()}.tmp")
            tmp.write_text(json.dumps(buenos), encoding="utf-8")
            os.replace(tmp, recuerdo)
        except OSError:
            pass
    return malos


def _recuerdo(proyecto: Path) -> Path:
    """Dónde se apunta qué ficheros de esta escena ya pasaron la comprobación de sintaxis (en lo de usar y tirar del vídeo)."""
    return proyecto.parent / "tmp" / ".sintaxis.json"


def comprobar(proyecto: Path) -> int:
    tmp = _copia(proyecto)
    try:
        malos = _sintaxis(tmp, _recuerdo(proyecto))
        if malos:
            print("✗ estos ficheros no cargan (la pantalla saldría negra):\n  " + "\n  ".join(malos))
            return 1
        if sin_tarjeta():
            return _puerta_ligera(proyecto, tmp)
        r = _npx(tmp, _hf(proyecto), ["check", "."])
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    salida = _limpio(r.stdout + r.stderr)
    lineas = [x for x in salida.splitlines() if x.strip() and "npm notice" not in x and "telemetry" not in x.lower()]
    print("\n".join(lineas[-45:]))
    print("✓ la escena pasa la puerta" if r.returncode == 0 else "✗ la escena NO pasa la puerta: corrige lo de arriba")
    return 0 if r.returncode == 0 else 1


def _color(png: Path) -> tuple[float, float, float] | None:
    """El color medio de una foto (rojo, verde, azul), con ffmpeg: para saber si es negra o la pantalla de error del motor."""
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(png), "-vf", "scale=8:8", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                       capture_output=True)
    b = r.stdout
    if r.returncode != 0 or len(b) < 192:
        return None
    return tuple(sum(b[i::3][:64]) / 64 for i in range(3))


def _puerta_ligera(proyecto: Path, tmp: Path) -> int:
    """La puerta en una máquina sin tarjeta. La entera (`hyperframes check`) recorre el vídeo fotograma a fotograma buscando
    solapes de maquetación y contraste de textos, que una escena pintada en un lienzo no tiene: 18 s con tarjeta, más de
    media hora por software en una VPS de 2 núcleos (20-11-2026: la cortó su límite dos veces). Aquí se pasa lo que de
    verdad protege un render: el lint, y que la escena monta y pinta (tres fotos, al principio, a la mitad y al final: ni
    negras ni la pantalla roja de error del motor)."""
    hf = _hf(proyecto)
    r = _npx(tmp, hf, ["lint", "."], limite=300)
    lineas = [x for x in _limpio(r.stdout + r.stderr).splitlines() if x.strip() and "npm notice" not in x]
    print(chr(10).join(lineas[-25:]))
    if r.returncode != 0:
        print("✗ la escena NO pasa la puerta: corrige lo de arriba")
        return 1
    dur = _duracion(tmp)
    _a_media(tmp)
    instantes = [min(0.5, dur / 4), dur / 2, max(dur - 0.5, dur * 0.75)]
    extra = ["--no-browser-gpu"] if "--sin-tarjeta" in sys.argv else []
    with _Turno(True):
        r = _npx(tmp, hf, ["snapshot", ".", "--at", ",".join(f"{t:g}" for t in instantes), "--no-end", "--timeout", "90000", *extra], limite=900)
    crudas = sorted((tmp / "snapshots").glob("frame-*.png")) if (tmp / "snapshots").is_dir() else []
    if r.returncode != 0 or len(crudas) < len(instantes):
        print(_limpio(r.stdout + r.stderr)[-2000:])
        print("✗ la escena NO pasa la puerta: no se deja pintar")
        return 1
    colores = [_color(c) for c in crudas]
    rojo = (122, 13, 26)                                   # el fondo de «ERROR AL MONTAR EL CORTO» (motor.js)
    if any(c and sum((a - b) ** 2 for a, b in zip(c, rojo)) ** 0.5 < 45 for c in colores):
        print("✗ la escena NO pasa la puerta: el motor da error al montarla. Pide una foto (`--at 1`) y léelo en la pantalla roja")
        return 1
    if all(c and max(c) < 5 for c in colores):
        print("✗ la escena NO pasa la puerta: las tres fotos de prueba salen negras")
        return 1
    print(f"Lint y {len(crudas)} fotos de prueba ({', '.join(f'{t:g} s' for t in instantes)}): monta y pinta")
    print("✓ la escena pasa la puerta (sin tarjeta, la ligera: la comprobación de maquetación entera necesita tarjeta y aquí no hay nada que maquetar)")
    return 0


def fotos(proyecto: Path, destino: Path, instantes: list[float], nombre: str, entero: bool, hoja: bool, video: str = "") -> int:
    instantes = sorted({round(max(0.0, t), 3) for t in instantes})
    if not instantes:
        print("no hay ningún instante que fotografiar")
        return 2
    t0 = time.time()
    tmp = _copia(proyecto)
    try:
        malos = _sintaxis(tmp, _recuerdo(proyecto))
        if malos:
            print("✗ estos ficheros no cargan (la pantalla saldría negra):\n  " + "\n  ".join(malos)
                  + "\n  Si alguno no es tuyo, lo está arreglando su dueño: vuelve a pedir las fotos en un momento.")
            return 1
        extra = ["--no-browser-gpu"] if "--sin-tarjeta" in sys.argv else []
        software = sin_tarjeta()
        at = ",".join(f"{t:g}" for t in instantes)
        tomas = tmp / "snapshots"
        donde = ""
        if en_gpu() and _en_guardia_por_partes(video or proyecto.name, proyecto, tmp, instantes, tomas):
            donde = ", en la máquina de guardia"
        else:
            if software and not entero:
                _a_media(tmp)
            with _Turno(software):
                t0 = time.time()                  # la cola no cuenta: el tiempo que se dice es el de pintar
                r = _npx(tmp, _hf(proyecto), ["snapshot", ".", "--at", at, "--no-end", "--timeout", "90000", *extra])
            if r.returncode != 0 or not (tomas.is_dir() and any(tomas.glob("frame-*.png"))):
                print(_limpio(r.stdout + r.stderr)[-2500:])
                print("✗ las fotos no salieron")
                return 1
        crudas = sorted(tomas.glob("frame-*.png"))
        carpeta = destino / nombre
        carpeta.mkdir(parents=True, exist_ok=True)
        hechas = []
        for cruda, t in zip(crudas, instantes):       # snapshot nombra por orden: se emparejan con los instantes pedidos
            f = carpeta / f"t{t:06.2f}.jpg"
            escala = [] if entero else ["-vf", "scale=540:960"]
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(cruda), *escala, "-q:v", "3", str(f)], check=False)
            if f.is_file():
                hechas.append(f)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print(f"{len(hechas)} fotos en {carpeta} ({time.time() - t0:.0f} s{donde}): " + (", ".join(f.name for f in hechas) if len(hechas) <= 12
                                                                              else f"{hechas[0].name} … {hechas[-1].name}"))
    if hoja and len(hechas) > 1:
        col = 8 if len(hechas) > 8 else len(hechas)
        filas = math.ceil(len(hechas) / col)
        lista = carpeta / ".lista.txt"
        lista.write_text("".join(f"file '{f.as_posix()}'\nduration 1\n" for f in hechas), encoding="utf-8")
        sale = destino / f"hoja-{nombre}.jpg"
        r2 = subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lista), "-vf",
                             f"fps=1,scale=216:384,tile={col}x{filas}:padding=3:color=white", "-frames:v", "1", "-q:v", "4", str(sale)],
                            capture_output=True, text=True)
        lista.unlink(missing_ok=True)
        if r2.returncode == 0:
            print(f"hoja: {sale}  ({col} por fila, por orden: " + ", ".join(f"{t:g}" for t in instantes[:col]) + (" …" if len(instantes) > col else "") + " s)")
        else:
            print(f"⚠ la hoja no salió: {r2.stderr[-300:]}")
    return 0


def banco(proyecto: Path, at: str, salida: Path, video: str) -> int:
    """Las fotos del banco de pruebas de un plató (`banco.mjs` monta su proyecto de usar y tirar y las pide aquí): lo que deja
    `hyperframes snapshot` en `salida`, con sus nombres de siempre y a tamaño completo. En una máquina sin tarjeta, en la de
    guardia del vídeo; si no la hay todavía, aquí y por turnos, para que cinco constructores no se peleen por el procesador."""
    if not re.fullmatch(r"[0-9.,]+", at):
        print("--at lleva segundos separados por comas: 0.5,1.5,2.5")
        return 2
    salida.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    # el banco también ocupa un navegador de la máquina de guardia: cuenta en el cupo del vídeo (ver `_sitios`), para que
    # mientras los constructores fotografían sus platós nadie reparta una tanda grande encima
    sitio = _sitios(Path(__file__).resolve().parents[1] / "videos" / video / "escena", 1) if video and en_gpu() else []
    try:
        pintadas = en_gpu() and _en_guardia(video or proyecto.name, proyecto, at, salida)
    finally:
        for f in sitio:
            f.close()
    if pintadas:
        print(f"{len(list(salida.glob('frame-*.png')))} fotos en {salida} ({time.time() - t0:.0f} s, en la máquina de guardia)")
        return 0
    extra = ["--no-browser-gpu"] if "--sin-tarjeta" in sys.argv else []
    with _Turno(sin_tarjeta()):
        r = _npx(proyecto, _hf(proyecto), ["snapshot", ".", "--at", at, "--no-end", "--timeout", "90000", "-o", str(salida), *extra])
    if r.returncode != 0:
        print(_limpio(r.stdout + r.stderr)[-2500:])
    return 0 if r.returncode == 0 else 1


def _duracion(proyecto: Path) -> float:
    m = re.search(r'data-duration="([\d.]+)"', (proyecto / "index.html").read_text(encoding="utf-8"))
    if not m:
        sys.exit("index.html no dice su data-duration")
    return float(m.group(1))


def _palabra(ref: object, palabras: list[dict]) -> float | None:
    """'p12', 'p12f', 'p12+0.2' o un número, en segundos."""
    if isinstance(ref, (int, float)):
        return float(ref)
    m = re.fullmatch(r"p(\d+)(f?)([+-][\d.]+)?", str(ref).strip())
    if not m or int(m.group(1)) >= len(palabras):
        return None
    p = palabras[int(m.group(1))]
    return float(p["fin"] if m.group(2) else p["ini"]) + float(m.group(3) or 0)


def tiempos(proyecto: Path) -> int:
    """Dónde empieza cada plano, leído de los `de:` de la historia y de sus actos, por orden: deja `planos.json`."""
    palabras = json.loads((proyecto / "palabras.json").read_text(encoding="utf-8"))
    texto = (proyecto / "historia.js").read_text(encoding="utf-8")
    for acto in sorted((proyecto / "actos").glob("*.js")) if (proyecto / "actos").is_dir() else []:
        texto += "\n" + acto.read_text(encoding="utf-8")
    inicios = []
    for m in re.finditer(r"\bde\s*:\s*('p\d+f?(?:[+-][\d.]+)?'|\"p\d+f?(?:[+-][\d.]+)?\"|[\d.]+)\s*[,}]", texto):
        t = _palabra(m.group(1).strip("'\""), palabras) if m.group(1)[0] in "'\"" else float(m.group(1))
        if t is not None:
            inicios.append(round(t, 3))
    inicios = sorted(set(inicios))
    if not inicios:
        print("no encuentro ningún `de:` en la historia")
        return 1
    dur = _duracion(proyecto)
    planos = [{"n": i + 1, "de": a, "a": (inicios[i + 1] if i + 1 < len(inicios) else dur)} for i, a in enumerate(inicios)]
    (proyecto / "planos.json").write_text(json.dumps(planos, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    largos = [p for p in planos if p["a"] - p["de"] > 5]
    print(f"{len(planos)} planos en {dur:g} s; el más corto {min(p['a'] - p['de'] for p in planos):.2f} s, el más largo "
          f"{max(p['a'] - p['de'] for p in planos):.2f} s" + (f" · ⚠ {len(largos)} de más de 5 s: {[p['n'] for p in largos]}" if largos else ""))
    return 0


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) < 3:
        print(__doc__)
        return 2
    if "--banco" in sys.argv:
        return banco(Path(sys.argv[1]).resolve(), _arg("--at", "0.5,1.5,2.5") or "", Path(_arg("--salida") or "fotos-banco").resolve(),
                     _arg("--video", "") or "")
    ruta = Path(sys.argv[1]).resolve()
    proyecto, destino = _proyecto(ruta)
    video = ruta.name if proyecto != ruta else proyecto.name       # el nombre del vídeo: de quién es la máquina de guardia
    if "--comprobar" in sys.argv:
        return comprobar(proyecto)
    if "--tiempos" in sys.argv:
        return tiempos(proyecto)
    entero = "--entero" in sys.argv
    if "--at" in sys.argv:
        instantes = [float(x) for x in (_arg("--at") or "").split(",") if x.strip()]
        return fotos(proyecto, destino, instantes, _arg("--nombre", "sueltas") or "sueltas", entero, hoja=len(instantes) > 3, video=video)
    if "--planos" in sys.argv:
        if tiempos(proyecto) != 0:
            return 1
        planos = {p["n"]: p for p in json.loads((proyecto / "planos.json").read_text(encoding="utf-8"))}
        pedidos = [int(x) for x in (_arg("--planos") or "").split(",") if x.strip()] or sorted(planos)
        instantes = [(planos[n]["de"] + planos[n]["a"]) / 2 for n in pedidos if n in planos]
        return fotos(proyecto, destino, instantes, _arg("--nombre", "planos") or "planos", entero, hoja=True, video=video)
    if "--de" in sys.argv:
        de, a, fps = float(_arg("--de", "0") or 0), float(_arg("--a", "3") or 3), float(_arg("--fps", "8") or 8)
        n = max(2, round((a - de) * fps) + 1)
        instantes = [de + i / fps for i in range(n)]
        return fotos(proyecto, destino, instantes, _arg("--nombre", f"tramo-{de:g}-{a:g}") or "tramo", entero, hoja=True, video=video)
    if "--hoja" in sys.argv:
        n = int(_arg("--hoja", "48") or 48)
        dur = _duracion(proyecto)
        instantes = [dur * (i + 0.5) / n for i in range(n)]
        return fotos(proyecto, destino, instantes, _arg("--nombre", "todo") or "todo", entero, hoja=True, video=video)
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main())
