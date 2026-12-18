"""La mezcla de un short y su máster: voz + música + efectos, a -14 LUFS, unidos al render.

    python mezcla.py <carpeta del vídeo>                      mezcla (audio/mezcla.wav) y, si hay render, el máster
    python mezcla.py <carpeta del vídeo> --solo-audio         solo la mezcla
    python mezcla.py <carpeta del vídeo> --render <mp4>       otro render que no sea renders/render.mp4

Lee `<carpeta>/voz/voz.wav`, `<carpeta>/voz/palabras.json` y `<carpeta>/sonido.json`, el plan de sonido que escribe quien hace
el vídeo (todo es opcional; sin él, sale la voz sola):

    {"duracion": 58.4,                       // la del vídeo; si falta, la voz más 0,35 s de cola
     "voz": {"nivelar": true},               // por defecto; false la deja como sale de voz.py
     "musica": {"archivo": "audio/musica.mp3", "desde": 12.0, "db": 0, "entrada": 0.2, "salida": 0.6},
     "efectos": [{"archivo": "audio/whoosh.mp3", "t": 3.21, "db": -4},
                 {"archivo": "audio/golpe.mp3", "palabra": 37, "antes": 0.05, "db": 0, "recorta": 1.2}]}

`db` es un retoque sobre el nivel de la casa (la música va unos 11 dB por debajo de la voz y se agacha un poco más cuando la
voz habla). **Los efectos se igualan por lo fuerte que suenan**, no por su pico: su momento más fuerte (la sonoridad en
ventanas de 400 ms) queda a -23 LUFS con `db: 0`, unos 9 dB por debajo de la voz. Igualados por el pico, los cortos y secos
(un pop, una moneda, una palmada) quedaban hasta 12 dB más bajos que los largos, y los tonos puros (un silbido) muy altos:
cada vídeo los corregía a mano con `db` de -13 a +8. Ningún efecto pasa de -1 dBFS de pico antes de mezclarse (si para
sonar a su nivel tendría que pasar, se queda en -1 y lo dice un aviso). `palabra` pone el efecto en el arranque de esa
palabra de la voz (su índice en palabras.json), `antes` lo adelanta. La referencia del formato: -14 LUFS, muy comprimido, y
la música y los efectos se oyen pero nunca tapan una palabra.

**La voz se nivela hacia arriba** (`compand`): las voces de Cartesia dejan caer la última palabra de cada frase de 10 a 21 dB,
y en el altavoz de un móvil se pierde bajo la música. Es la curva que midió y probó el crítico técnico de jugada-de-loco
(los finales pasaron a quedarse de 4 a 12 dB por debajo; el suelo de ruido no se mueve), aplicada a la voz a -26 LUFS, como
estaba allí. **El máster lleva margen de pico verdadero**: el limitador trabaja a 192 kHz con techo de -1,5 dB, porque el
AAC del máster rebota hasta 2 dB por encima del pico de la mezcla en los golpes secos (opus-deportes dio +0,5 dBFS).

Deja `<carpeta>/renders/<nombre>.mp4` (el máster: H.264, AAC 192 kb/s, arranque rápido), su `descripcion.txt` (los créditos
de la música y los efectos que entraron, de creditos.json: van en la descripción, nunca en el vídeo) y lo medido en
`<carpeta>/renders/mezcla.json`.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

VOZ_LUFS, MUSICA_LUFS, EFECTO_M, FINAL_LUFS = -16.0, -27.0, -23.0, -14.0
COLA = 0.35
# la voz se nivela a -26 LUFS (donde se midió la curva), sube por abajo y luego va a su nivel. Sube unos 0,9 dB en total.
NIVELA = "compand=attacks=0.003:decays=0.06:points=-90/-90|-60/-60|-46/-32|-34/-25|-22/-20|0/-6:soft-knee=4:gain=0"
NIVELA_LUFS, NIVELA_SUBE = -26.0, 0.9


def _corre(cmd: list, texto: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run([str(c) for c in cmd], capture_output=True, text=texto, encoding="utf-8" if texto else None,
                          errors="replace" if texto else None)


def _lufs(ruta: Path) -> float:
    r = _corre(["ffmpeg", "-hide_banner", "-nostats", "-i", ruta, "-af", "ebur128", "-f", "null", "-"])
    m = re.findall(r"I:\s+(-?\d+(?:\.\d+)?) LUFS", r.stderr)
    return float(m[-1]) if m else -70.0


def _momento(ruta: Path) -> tuple[float, float]:
    """Lo fuerte que suena un sonido en su momento más fuerte (sonoridad momentánea, ventanas de 400 ms, en estéreo como
    entra en la mezcla) y su pico, en dB."""
    r = _corre(["ffmpeg", "-hide_banner", "-nostats", "-i", ruta, "-af", "aformat=channel_layouts=stereo,apad=pad_dur=0.5,ebur128,volumedetect",
                "-f", "null", "-"])
    ms = [float(x) for x in re.findall(r"\bM:\s*(-?\d+(?:\.\d+)?)", r.stderr)]
    pico = re.search(r"max_volume: (-?\d+(?:\.\d+)?) dB", r.stderr)
    return (max(ms) if ms else -70.0), (float(pico.group(1)) if pico else 0.0)


def _dur(ruta: Path) -> float:
    r = _corre(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", ruta])
    return float(r.stdout.strip() or 0)


def mezcla(video: Path) -> dict:
    voz = video / "voz" / "voz.wav"
    if not voz.is_file():
        sys.exit(f"no hay {voz}: antes, voz.py")
    palabras = json.loads((video / "voz" / "palabras.json").read_text(encoding="utf-8"))
    plan_ruta = video / "sonido.json"
    plan = json.loads(plan_ruta.read_text(encoding="utf-8")) if plan_ruta.exists() else {}
    dur = float(plan.get("duracion") or (palabras[-1]["fin"] + COLA))
    entradas, filtros, pistas = ["-i", str(voz)], [], []
    # la voz, a su nivel (cada voz de Cartesia sale a uno distinto: de -25 a -15 LUFS medidos)
    l_voz = _lufs(voz)
    g_voz = VOZ_LUFS - l_voz
    nivelar = (plan.get("voz") or {}).get("nivelar", True) is not False
    cadena = (f"volume={NIVELA_LUFS - l_voz:.2f}dB,{NIVELA},volume={VOZ_LUFS - NIVELA_LUFS - NIVELA_SUBE:.2f}dB" if nivelar
              else f"volume={g_voz:.2f}dB")
    filtros.append(f"[0:a]aresample=48000,{cadena},acompressor=threshold=-18dB:ratio=3:attack=5:release=80:makeup=2dB,"
                   f"apad=whole_dur={dur:.3f},asplit=2[voz][llave]")
    pistas.append("[voz]")
    n = 1
    mus = plan.get("musica") or {}
    informe = {"duracion": round(dur, 3), "voz_db": round(g_voz, 2), "voz_nivelada": nivelar, "efectos": 0, "musica": None, "avisos": []}
    medidos: dict = {}
    encargo = video / "encargo.json"
    tope = json.loads(encargo.read_text(encoding="utf-8")).get("duracion_max") if encargo.is_file() else None
    if tope and dur > float(tope):
        informe["avisos"].append(f"el vídeo dura {dur:.2f} s y su tope es {float(tope):g} s: no se puede publicar así "
                                 "(vuelve a pasar voz.py, que lo ajusta, y no alargues `duracion` en sonido.json)")
    if mus.get("archivo"):
        ruta = video / mus["archivo"]
        if not ruta.is_file():
            sys.exit(f"sonido.json nombra {mus['archivo']} y no está")
        desde = float(mus.get("desde") or 0)
        if _dur(ruta) - desde < dur:
            informe["avisos"].append(f"la música dura menos que el vídeo desde {desde} s: se repite")
        g = MUSICA_LUFS - _lufs(ruta) + float(mus.get("db") or 0)
        entradas += ["-stream_loop", "-1", "-ss", f"{desde:.3f}", "-i", str(ruta)]
        fi, fo = float(mus.get("entrada") or 0.15), float(mus.get("salida") or 0.5)
        filtros.append(f"[{n}:a]aresample=48000,atrim=0:{dur:.3f},volume={g:.2f}dB,afade=t=in:d={fi},"
                       f"afade=t=out:st={max(0, dur - fo):.3f}:d={fo}[musc]")
        # la música se agacha cuando la voz habla (poco: va ya baja)
        filtros.append("[musc][llave]sidechaincompress=threshold=0.03:ratio=3:attack=15:release=350[mus]")
        pistas.append("[mus]")
        informe["musica"] = {"archivo": mus["archivo"], "db": round(g, 2)}
        n += 1
    else:
        filtros.append("[llave]anullsink")
    for e in plan.get("efectos") or []:
        ruta = video / e["archivo"]
        if not ruta.is_file():
            sys.exit(f"sonido.json nombra {e['archivo']} y no está")
        if e.get("palabra") is not None:
            t = palabras[int(e["palabra"])]["ini"] - float(e.get("antes") or 0)
        else:
            t = float(e.get("t") or 0)
        t = max(0.0, t)
        if t >= dur:
            informe["avisos"].append(f"{e['archivo']} cae fuera del vídeo ({t:.2f} s)")
            continue
        # cada efecto a lo fuerte que suena (su momento más fuerte), y de ahí su retoque; su pico, nunca por encima de -1 dBFS
        if ruta not in medidos:
            medidos[ruta] = _momento(ruta)
        m, pico = medidos[ruta]
        g = EFECTO_M - m + float(e.get("db") or 0)
        if pico + g > -1.0:
            if pico + g > 2.0:
                informe["avisos"].append(f"{e['archivo']} ({t:.2f} s) se queda {pico + g + 1:.0f} dB por debajo de su nivel: "
                                         "con más se pasaría de pico (es un golpe muy corto o muy flojo; busca otro si no se oye)")
            g = -1.0 - pico
        entradas += ["-i", str(ruta)]
        recorta = f"atrim=0:{float(e['recorta']):.3f},afade=t=out:st={max(0, float(e['recorta']) - 0.08):.3f}:d=0.08," if e.get("recorta") else ""
        filtros.append(f"[{n}:a]aresample=48000,aformat=channel_layouts=stereo,{recorta}volume={g:.2f}dB,"
                       f"adelay={int(t * 1000)}:all=1[e{n}]")
        pistas.append(f"[e{n}]")
        informe["efectos"] += 1
        n += 1
    filtros.append(f"{''.join(pistas)}amix=inputs={len(pistas)}:normalize=0:dropout_transition=0,atrim=0:{dur:.3f},"
                   f"aformat=channel_layouts=stereo[out]")
    salida = video / "audio" / "mezcla.wav"
    salida.parent.mkdir(exist_ok=True)
    previa = salida.with_name("premezcla.wav")
    r = _corre(["ffmpeg", "-v", "error", "-y", *entradas, "-filter_complex", ";".join(filtros), "-map", "[out]", "-ar", 48000,
                "-c:a", "pcm_f32le", previa])
    if r.returncode:
        sys.exit(f"ffmpeg (mezcla): {r.stderr[-900:]}")
    # el nivel final, en dos pasadas: medir y subir lo que falte, con un limitador (el loudnorm de una pasada se pasaba 1 LU
    # en un vídeo corto)
    g = FINAL_LUFS - _lufs(previa)
    for _ in range(3):
        # el limitador a 192 kHz ve los picos entre muestras (el pico verdadero), con techo de -1,5 dB (0,84). Con su ataque
        # de siempre (5 ms): con 2 ms distorsionaba un golpe metálico y el AAC lo convertía en un pico de +8 dB
        r = _corre(["ffmpeg", "-v", "error", "-y", "-i", previa, "-af",
                    f"volume={g:.2f}dB,aresample=192000,alimiter=limit=0.84:level=false,aresample=48000",
                    "-ar", 48000, "-c:a", "pcm_s16le", salida])
        if r.returncode:
            sys.exit(f"ffmpeg (nivel): {r.stderr[-600:]}")
        informe["lufs"] = _lufs(salida)
        if abs(informe["lufs"] - FINAL_LUFS) <= 0.4:
            break
        g += FINAL_LUFS - informe["lufs"]          # el limitador se comió parte: se sube lo que falta
    previa.unlink(missing_ok=True)
    return informe


def descripcion(video: Path) -> str:
    plan_ruta, cred_ruta = video / "sonido.json", video / "creditos.json"
    if not cred_ruta.exists():
        return ""
    plan = json.loads(plan_ruta.read_text(encoding="utf-8")) if plan_ruta.exists() else {}
    usados = {Path((plan.get("musica") or {}).get("archivo") or "").name} | {Path(e["archivo"]).name for e in plan.get("efectos") or []}
    lineas = []
    for c in json.loads(cred_ruta.read_text(encoding="utf-8")):
        if c["archivo"] not in usados or c["licencia"] == "CC0":
            continue
        que = "Music" if c["tipo"] == "musica" else "Sound"
        linea = f"{que}: \"{c['titulo']}\" by {c['autor']}, {c['licencia']}"
        # los créditos de antes llevaban también de dónde salía y su página; los de la biblioteca, título, autor y licencia
        if c.get("fuente"):
            linea = linea.replace(f" by {c['autor']},", f" by {c['autor']} ({c['fuente']}),")
        lineas.append(linea + (f" - {c['pagina']}" if c.get("pagina") else ""))
    return "\n".join(lineas)


def _genera_cabecera_descripcion(video: Path) -> str:
    """Genera títulos y descripción base a partir de guion.txt y encargo.json cuando aún no existen."""
    guion_p = video / "guion.txt"
    encargo_p = video / "encargo.json"
    lineas_g = [x.strip() for x in guion_p.read_text(encoding="utf-8", errors="replace").splitlines() if x.strip()] if guion_p.is_file() else []
    enc = json.loads(encargo_p.read_text(encoding="utf-8")) if encargo_p.is_file() else {}
    gancho = lineas_g[0] if lineas_g else (enc.get("idea") or video.name).strip()
    t1 = re.sub(r"\s+", " ", gancho).strip().rstrip(".")[:72]
    remate = lineas_g[-1] if len(lineas_g) > 1 else ""
    t2 = re.sub(r"\s+", " ", remate or (enc.get("idea") or t1)).strip().rstrip(".")[:72]
    resumen = " ".join(lineas_g[:2]) if len(lineas_g) >= 2 else (enc.get("idea") or gancho)
    resumen = re.sub(r"\s+", " ", resumen).strip()[:240]
    titulos = [t for t in dict.fromkeys([t1, t2]) if t]
    bloque_t = "\n".join(f"{i}. {t}" for i, t in enumerate(titulos, 1))
    return f"Títulos posibles:\n{bloque_t}\n\nDescripción:\n{resumen}"


def escribe_descripcion(video: Path, creditos: str | None = None) -> Path:
    """Escribe renders/descripcion.txt preservando Títulos y Descripción si ya existían, y actualizando Créditos."""
    renders = video / "renders"
    renders.mkdir(exist_ok=True)
    ruta = renders / "descripcion.txt"
    if creditos is None:
        creditos = descripcion(video)
    actual = ruta.read_text(encoding="utf-8", errors="replace").strip() if ruta.is_file() else ""
    # Quitar sección de créditos previa (o si todo el archivo eran solo líneas Music:/Sound:)
    cabecera = ""
    if actual:
        sin_cred = re.split(r"(?im)^\s*Cr[eé]ditos\s*:", actual, maxsplit=1)[0].strip()
        lineas_no_cred = [l for l in sin_cred.splitlines() if not re.match(r"^\s*(Music|Sound)\s*:", l, re.I)]
        cabecera = "\n".join(lineas_no_cred).strip()
    if not cabecera:
        cabecera = _genera_cabecera_descripcion(video)
    partes = [cabecera]
    if creditos.strip():
        partes.append("Créditos:\n" + creditos.strip())
    ruta.write_text("\n\n".join(partes) + "\n", encoding="utf-8")
    return ruta


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    video = Path(sys.argv[1]).resolve()
    informe = mezcla(video)
    renders = video / "renders"
    renders.mkdir(exist_ok=True)
    creditos = descripcion(video)
    escribe_descripcion(video, creditos)
    render = Path(sys.argv[sys.argv.index("--render") + 1]).resolve() if "--render" in sys.argv else renders / "render.mp4"
    if "--solo-audio" not in sys.argv and render.is_file():
        master = renders / f"{video.name}.mp4"
        dv = _dur(render)
        if abs(dv - informe["duracion"]) > 0.25:
            informe["avisos"].append(f"el render dura {dv:.2f} s y la mezcla {informe['duracion']:.2f} s")
        r = _corre(["ffmpeg", "-v", "error", "-y", "-i", render, "-i", video / "audio" / "mezcla.wav", "-map", "0:v:0", "-map", "1:a:0",
                    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", master])
        if r.returncode:
            sys.exit(f"ffmpeg (máster): {r.stderr[-600:]}")
        informe["master"] = str(master)
        informe["master_mb"] = round(master.stat().st_size / 1e6, 1)
    (renders / "mezcla.json").write_text(json.dumps(informe, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{video.name}: mezcla de {informe['duracion']} s a {informe['lufs']} LUFS · música {'sí' if informe['musica'] else 'no'} · "
          f"{informe['efectos']} efectos" + (f" · máster {informe.get('master_mb')} MB" if informe.get("master") else " · sin render todavía"))
    for a in informe["avisos"]:
        print("  ⚠", a)


if __name__ == "__main__":
    main()
