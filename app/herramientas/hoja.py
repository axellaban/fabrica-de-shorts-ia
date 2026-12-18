"""Mirar un vídeo sin reproducirlo: sus hojas de contactos y su control de calidad.

    python hoja.py <mp4> [--fps 2] [--col 8] [--ancho 200] [--de 0] [--a 60] [-o carpeta]
        hojas de contactos (JPG) con un fotograma cada 1/fps s. Con --fps 2 y --col 8 cada fila son 4 s: el fotograma de la
        fila f y la columna c (desde 0) es el segundo (f*col + c)/fps de la hoja, más --de. Para mirar movimiento, un tramo
        corto a más fotogramas: --de 12 --a 15 --fps 10.
    python hoja.py qa <mp4> [--sin-audio]
        lo que se comprueba de un máster: tamaño, fotogramas por segundo, duración (y que no pase del tope del vídeo, el
        `duracion_max` de su encargo.json), fotogramas negros, tramos congelados de
        más de 0,4 s (una parada sin su empuje de cámara), fotogramas sueltos (el parpadeo del render repartido), el
        nivel de sonido y sus picos. Sale con 1 si algo no pasa.

Los fotogramas sueltos: uno que no se parece a sus dos vecinos mientras los vecinos sí se parecen entre sí, y también los
de dos fotogramas más allá (así no salta con el temblor de un personaje, que lo mueve al azar cada fotograma; una textura
que no llegó en uno de los procesos del render: un personaje que desaparece, un mapa en negro). Se compara el 2 % de los
píxeles que más cambian, porque el fallo es local. Un golpe de diseño (un destello, una sacudida) también da alguno; lo
que no da es una serie: **tres o más sueltos encadenados, cada uno a entre 3 fotogramas y 1 s del anterior, son un fallo**; los
demás salen como aviso, con su segundo, para mirarlos en una hoja (`--de <s-0.2> --a <s+0.2> --fps 30`). Necesita numpy.
"""
from __future__ import annotations

import json
import math
import re
import subprocess
import sys
from pathlib import Path


def _corre(cmd: list) -> subprocess.CompletedProcess:
    return subprocess.run([str(c) for c in cmd], capture_output=True, text=True, encoding="utf-8", errors="replace")


def _sonda(mp4: Path) -> dict:
    r = _corre(["ffprobe", "-v", "error", "-show_format", "-show_streams", "-of", "json", mp4])
    d = json.loads(r.stdout or "{}")
    v = next((s for s in d.get("streams", []) if s.get("codec_type") == "video"), {})
    a = next((s for s in d.get("streams", []) if s.get("codec_type") == "audio"), None)
    num, den = (v.get("r_frame_rate") or "0/1").split("/")
    return {"ancho": v.get("width"), "alto": v.get("height"), "fps": round(float(num) / float(den or 1), 3),
            "duracion": float((d.get("format") or {}).get("duration") or 0), "audio": a is not None,
            "mb": round(float((d.get("format") or {}).get("size") or 0) / 1e6, 1)}


def _arg(nombre: str, defecto: str | None = None) -> str | None:
    return sys.argv[sys.argv.index(nombre) + 1] if nombre in sys.argv else defecto


def hojas(mp4: Path) -> None:
    fps, col, ancho = float(_arg("--fps", "2") or 2), int(_arg("--col", "8") or 8), int(_arg("--ancho", "200") or 200)
    s = _sonda(mp4)
    de, a = float(_arg("--de", "0") or 0), float(_arg("--a", str(s["duracion"])) or s["duracion"])
    carpeta = Path(_arg("-o", str(mp4.parent)) or mp4.parent)
    carpeta.mkdir(parents=True, exist_ok=True)
    total = max(1, math.ceil((a - de) * fps))
    filas_por_hoja = 5
    por_hoja = col * filas_por_hoja
    n_hojas = math.ceil(total / por_hoja)
    alto = round(ancho * s["alto"] / s["ancho"] / 2) * 2
    for h in range(n_hojas):
        ini = de + h * por_hoja / fps
        fin = min(a, ini + por_hoja / fps)
        filas = math.ceil(min(por_hoja, total - h * por_hoja) / col)
        salida = carpeta / f"{mp4.stem}-hoja{h + 1 if n_hojas > 1 else ''}.jpg"
        r = _corre(["ffmpeg", "-v", "error", "-y", "-ss", f"{ini:.3f}", "-t", f"{fin - ini:.3f}", "-i", mp4, "-vf",
                    f"fps={fps},scale={ancho}:{alto},tile={col}x{filas}:padding=3:color=white", "-frames:v", 1, "-q:v", 4, salida])
        if r.returncode:
            sys.exit(f"ffmpeg: {r.stderr[-500:]}")
        print(f"{salida}  ·  de {ini:.1f} a {fin:.1f} s, {col} por fila ({col / fps:g} s por fila), un fotograma cada {1 / fps:g} s")


def sueltos(mp4: Path, umbral: float = 60, razon: float = 0.5) -> list[int] | None:
    """Los fotogramas sueltos de un vídeo (su número, desde 0), o None si no hay numpy. Calibrado con las previas y los
    másteres de los siete primeros vídeos: el parpadeo de todos-los-boletos da cinco seguidos en medio segundo; los
    másteres buenos, de cero a cuatro aislados (golpes y sacudidas de diseño); el temblor de risa de opus-espacio, que la
    primera versión daba por parpadeo, ninguno."""
    try:
        import numpy as np
    except ImportError:
        return None
    W, H = 108, 192
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(mp4), "-vf", f"scale={W}:{H}", "-pix_fmt", "gray", "-f", "rawvideo", "-"],
                       capture_output=True)
    f = np.frombuffer(r.stdout, dtype=np.uint8)
    n = len(f) // (W * H)
    if n < 3:
        return []
    f = f[: n * W * H].reshape(n, H * W).astype(np.int16)
    k = max(1, int(W * H * 0.02))

    def dif(a, b):   # la media del 2 % de píxeles que más cambian, fotograma a fotograma
        x = np.abs(a - b)
        return np.partition(x, x.shape[1] - k, axis=1)[:, -k:].mean(axis=1)

    def contra(paso):   # fotograma i contra el i+paso, por tandas de 500 (la memoria)
        return np.concatenate([dif(f[i:min(i + 500, n - paso)], f[i + paso:min(i + 500, n - paso) + paso]) for i in range(0, n - paso, 500)])

    junto, salto, lejos = contra(1), contra(2), contra(4)   # i con i+1 · i con i+2 · i con i+4
    # suelto: no se parece a sus vecinos, los vecinos sí se parecen entre sí, y también se parecen los de dos más allá
    # (i-2 con i+2): alrededor, el movimiento es liso. Un temblor de diseño (`tiembla`: cada fotograma, el personaje en un
    # sitio al azar) cumple lo primero por casualidad, pero no lo segundo: en opus-espacio daba de 0,8 a 1,6 veces la
    # diferencia con los vecinos; los parpadeos de verdad y el fingido, de 0,33 a 0,65.
    sosp = [i for i in range(2, n - 2)
            if min(junto[i - 1], junto[i]) > umbral and salto[i - 1] < razon * min(junto[i - 1], junto[i])
            and lejos[i - 2] < 0.7 * min(junto[i - 1], junto[i])]
    hay = set(sosp)
    return [i for i in sosp if i - 1 not in hay and i + 1 not in hay]   # una racha seguida es una sacudida, no un parpadeo


def _series(fotos: list[int], fps: float) -> list[list[int]]:
    """Cadenas de tres o más sueltos, cada uno a entre 3 fotogramas y 1 s del anterior (el parpadeo se repite cada tantos
    fotogramas como procesos tiene el render; una sacudida de diseño los da de dos en dos y no encadena)."""
    series, cadena = [], []
    for i in fotos:
        if cadena and not (3 <= i - cadena[-1] <= fps):
            if len(cadena) >= 3:
                series.append(cadena)
            cadena = []
        cadena.append(i)
    if len(cadena) >= 3:
        series.append(cadena)
    return series


def qa(mp4: Path) -> int:
    s = _sonda(mp4)
    fallos, avisos = [], []
    print(f"{mp4.name}: {s['ancho']}x{s['alto']} · {s['fps']} fps · {s['duracion']:.2f} s · {s['mb']} MB · audio {'sí' if s['audio'] else 'NO'}")
    if (s["ancho"], s["alto"]) != (1080, 1920):
        fallos.append(f"no es 1080x1920 ({s['ancho']}x{s['alto']})")
    if abs(s["fps"] - 30) > 0.01:
        fallos.append(f"no va a 30 fps ({s['fps']})")
    # el tope del vídeo (encargo.json, dos carpetas más arriba de renders/<máster>.mp4): pasarlo es un fallo, no un aviso
    encargo = mp4.resolve().parent.parent / "encargo.json"
    tope = json.loads(encargo.read_text(encoding="utf-8")).get("duracion_max") if encargo.is_file() else None
    if tope and s["duracion"] > float(tope) + 0.1:
        fallos.append(f"dura {s['duracion']:.2f} s y su tope es {float(tope):g} s")
    elif not 45 <= s["duracion"] <= 75:
        avisos.append(f"dura {s['duracion']:.1f} s: el formato va de 55 a " + (f"{float(tope):g}" if tope else "67"))
    # negro: el 99,5 % de los píxeles por debajo del 6 % de luz. Con el 98 % de siempre, un viaje por el espacio con sus
    # estrellas (opus-espacio, 20-11-2026) salía como fotograma negro y costó un render de repuesto; uno que no se pintó
    # sale negro entero y se sigue viendo
    r = _corre(["ffmpeg", "-hide_banner", "-nostats", "-i", mp4, "-vf", "blackdetect=d=0.08:pix_th=0.06:pic_th=0.995,freezedetect=n=-55dB:d=0.4",
                "-an", "-f", "null", "-"])
    negros = re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", r.stderr)
    for a, b in negros:
        fallos.append(f"fotogramas negros de {float(a):.2f} a {float(b):.2f} s")
    inicios = [float(x) for x in re.findall(r"freeze_start: ([\d.]+)", r.stderr)]
    duraciones = [float(x) for x in re.findall(r"freeze_duration: ([\d.]+)", r.stderr)]
    for a, d in zip(inicios, duraciones):
        (fallos if d >= 1.0 else avisos).append(f"imagen congelada {d:.2f} s desde el segundo {a:.2f}")
    fotos = sueltos(mp4)
    fps = s["fps"] or 30
    if fotos is None:
        avisos.append("sin numpy no se buscan fotogramas sueltos (pip install numpy)")
    elif fotos:
        series = _series(fotos, fps)
        en_serie = {i for g in series for i in g}
        for g in series:
            fallos.append(f"parpadeo: {len(g)} fotogramas sueltos de {g[0] / fps:.2f} a {g[-1] / fps:.2f} s (fotogramas "
                          f"{', '.join(map(str, g))}): un proceso del render no pintó algo; se vuelve a renderizar ese tramo")
        resto = [i for i in fotos if i not in en_serie]
        if resto:
            avisos.append(f"{len(resto)} fotograma(s) suelto(s) en " + ", ".join(f"{i / fps:.2f} s" for i in resto)
                          + ": si no es un golpe de diseño, es un parpadeo (míralo en una hoja a 30 fps)")
    if "--sin-audio" not in sys.argv:
        if not s["audio"]:
            fallos.append("no lleva sonido")
        else:
            r = _corre(["ffmpeg", "-hide_banner", "-nostats", "-i", mp4, "-af", "ebur128=peak=true", "-vn", "-f", "null", "-"])
            i = re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr)
            p = re.findall(r"Peak:\s+(-?[\d.]+) dBFS", r.stderr)
            lufs, pico = (float(i[-1]) if i else -70), (float(p[-1]) if p else 0)
            print(f"  sonido: {lufs} LUFS, pico {pico} dBFS")
            if abs(lufs + 14) > 1.0:
                fallos.append(f"el sonido va a {lufs} LUFS y tiene que ir a -14")
            if pico > -0.3:
                avisos.append(f"pico de {pico} dBFS: muy cerca del tope")
    for a in avisos:
        print("  ⚠", a)
    for f in fallos:
        print("  ✗", f)
    if not fallos:
        print("  ✓ pasa" + (" (con avisos)" if avisos else ""))
    return 1 if fallos else 0


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    if sys.argv[1] == "qa":
        return qa(Path(sys.argv[2]).resolve())
    hojas(Path(sys.argv[1]).resolve())
    return 0


if __name__ == "__main__":
    sys.exit(main())
