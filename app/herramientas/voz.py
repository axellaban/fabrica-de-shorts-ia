"""La voz de un short: del guion a `voz.wav` y `palabras.json`, con ElevenLabs, Cartesia o Edge.

    python voz.py <carpeta del vídeo> --idioma <acento> [--voz nombre|id] [--pps 3.7] [--pausa-max 0.18] [--rehacer]
                                     (los acentos: python idiomas.py; los de fuera de la casa usan su `locale` de Cartesia)
                                      [--duracion-max 59.5]   el tope del vídeo; por defecto, el de su encargo.json (0: sin tope)
    python voz.py <carpeta del vídeo> --pps 3.8              solo volver a apretar (no gasta crédito)
    python voz.py voces [--idioma es-ES]                    las voces de la casa para cada idioma
    python voz.py catalogo es-MX [palabra]                  buscar otra en el catálogo de Cartesia (masculinas de ese acento)
    python voz.py modelos-eleven                           modelos TTS disponibles (consulta, sin generar audio)
    python voz.py V --idioma es-AR --comprobar              validar texto y dirección sin claves ni llamadas de voz

ElevenLabs: `guion-voz.txt` opcional contiene el mismo guion con audio tags ([excited], [angry]...).
Se valida que al quitar las etiquetas coincida con guion.txt. Con dirección se usa eleven_v4; sin ella se conserva v2.
`--modelo-eleven eleven_v4|eleven_v3|eleven_multilingual_v2` elige el modelo; v2 rechaza audio tags.
`--sin-direccion` ignora guion-voz.txt explícitamente. Ver formato/VOZ-ELEVENLABS.md.

Lee `<carpeta>/guion.txt` (lo que se dice, tal cual; las cifras, mejor en letra) y escribe en `<carpeta>/voz/`:
  voz-cartesia.wav, palabras-cartesia.json   lo que devolvió Cartesia, sin tocar (apretar otra vez no la vuelve a llamar)
  voz.wav, palabras.json                     la voz final (44,1 kHz mono) y la marca de cada palabra: [{i, texto, ini, fin}]
  voz.json                                   qué voz, qué ritmo, cuánto dura
y, si el vídeo ya tiene su `escena/`, una copia de palabras.json dentro (el motor la lee de ahí).

El ritmo se aprieta con `atempo` de ffmpeg (conserva el tono), nunca con el `speed` de Cartesia, que sonic-3.6 casi ignora
(medido en la fábrica de Reels el 22-09-2026). Y las pausas largas se recortan por el centro hasta `--pausa-max`: en un short
cada pausa es un hueco por el que se va el pulgar. Las pausas se miden en el propio audio (no entre las marcas de las
palabras, que Cartesia alarga). El formato de referencia va a 3,7 palabras por segundo, sin pausas de más de un cuarto de
segundo, y ese es el objetivo en los tres idiomas: las voces de la casa dan de 3,1 a 3,5 al natural en un guion entero, y
con las pausas recortadas y un atempo de menos de x1,1 llegan.

**El tope de duración** (el dueño, 19-11-2026: un vídeo nunca llega a 60 s, para poder publicarse en todas partes). Si el
vídeo tiene tope (`duracion_max` en su encargo.json, o `--duracion-max`) y la voz, al ritmo de la casa, se pasa por poco, se
acelera lo justo para caber, hasta un 12 % más (de 3,7 a 4,1 palabras por segundo, lo más rápido de la referencia), con
el mismo `atempo`: estira el tiempo sin tocar el tono, y en una sola pasada desde la voz de Cartesia, no sobre la ya
apretada. Si ni así cabe, **no escribe voz.wav ni palabras.json** y sale con 3 diciendo cuántas palabras sobran: se recorta
el guion y se vuelve a lanzar. La duración del vídeo es la de la voz más 0,35 s de cola (lo mismo que cuenta mezcla.py).
"""
from __future__ import annotations

import array
import base64
import json
import re
import subprocess
import sys
import urllib.error
import urllib.request
import wave
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from claves import clave  # noqa: E402

API = "https://api.cartesia.ai"
API_ELEVEN = "https://api.elevenlabs.io/v1"
MODELO_ELEVEN = "eleven_multilingual_v2"
MODELO_ELEVEN_EXPRESIVO = "eleven_v4"
MODELOS_ELEVEN = {MODELO_ELEVEN, "eleven_v3", MODELO_ELEVEN_EXPRESIVO}
ETIQUETA_AUDIO = re.compile(r"\[[^\[\]\r\n]+\]")
VERSION = "2026-08-14"
MODELO = "sonic-3.6"
ATEMPO_MAX = 1.3        # hasta dónde se aprieta para llegar al ritmo de la casa
ACELERA_MAX = 1.12      # y cuánto más, encima, para que un vídeo que se pasa por poco quepa en su tope (un vídeo de 66 s)
ATEMPO_TOPE = 1.46      # ATEMPO_MAX x ACELERA_MAX: de ahí no pasa nunca
COLA = 0.35             # lo que dura el vídeo después de la última palabra (el mismo de mezcla.py)
import idiomas  # noqa: E402
# el ritmo de la casa, en los tres idiomas medidos; en los demás la voz va a su ritmo natural (con las pausas recortadas) y solo
# se acelera para caber en el tope
PPS = {k: i["pps"] for k, i in idiomas.IDIOMAS.items()}

# Las voces de la casa: narradores masculinos, de las que mejor ritmo dan sin apretar. La primera de cada idioma es la de por
# defecto. Se eligieron por su ficha y por lo medido (python voz.py medir); otra cualquiera vale con --voz <id>.
VOCES = {
    "es-ES": {"diego": "399002e9-7f7d-42d4-a6a8-9b91bd809b9d", "alvaro": "ca526927-b7c8-4a64-95d7-235d30b7771f",
              "octavio": "9aea78cb-ba89-4a82-aa15-31b55a89b75d", "manuel": "948196a7-fe02-417b-9b6d-c45ee0803565"},
    # santiago delante desde el 19-11-2026: en un guion entero matias lee a 2,6 pal/s y pedía un atempo de x1,3; santiago, 2,85
    "es-MX": {"santiago": "bef24f4f-adc9-4cef-acbf-cc1ceb98224b", "mateo": "2fc4f1ec-bfd0-46f1-8e6d-d4279eaaf838",
              "alonso": "4853bafa-52cc-48c8-86a1-1edf8c76e429", "matias": "60756a43-e015-4c84-927b-6a02ed32d0b4"},
    "en": {"daniel": "47c38ca4-5f35-497b-b1a3-415245fb35e1", "ronald": "5ee9feff-1265-424a-9d7f-8e4d431a12c7",
           "kiefer": "228fca29-3a0a-435c-8728-5cb483251068", "finn": "15070120-82ab-48e5-87e5-c4bf28fa4bf9"},
}


def _cabeceras() -> dict:
    return {"X-Api-Key": clave("CARTESIA_API_KEY"), "Cartesia-Version": VERSION, "Content-Type": "application/json",
            "User-Agent": "fabrica-shorts/0.1"}


def _usa_cartesia() -> bool:
    return idiomas.usa_cartesia()


def _usa_elevenlabs() -> bool:
    return idiomas.usa_elevenlabs()


def _es_elevenlabs_id(voz_id: str) -> bool:
    return str(voz_id or "").startswith("elevenlabs:")


def _es_edge_id(voz_id: str) -> bool:
    return bool(re.fullmatch(r"[a-z]{2}-[A-Z]{2}-\w+Neural", str(voz_id or "")))


def _texto_en_linea(texto: str) -> str:
    return " ".join(texto.split())


def _sin_etiquetas(texto: str) -> str:
    return ETIQUETA_AUDIO.sub("", texto)


def prepara_locucion(video: Path, texto: str, *, sin_direccion: bool = False) -> str:
    """La dirección es una segunda copia del guion: solo puede añadir etiquetas, nunca cambiar lo dicho."""
    if "[" in texto or "]" in texto or re.search(r"<[^>]+>", texto):
        raise ValueError("guion.txt debe contener solo lo hablado; pon las audio tags en guion-voz.txt")
    ruta = video / "guion-voz.txt"
    if sin_direccion or not ruta.is_file():
        return texto
    dirigido = ruta.read_text(encoding="utf-8").strip()
    limpio = _sin_etiquetas(dirigido)
    if "[" in limpio or "]" in limpio:
        raise ValueError("guion-voz.txt tiene una etiqueta vacía, anidada o sin cerrar")
    if _texto_en_linea(limpio) != _texto_en_linea(texto):
        raise ValueError("guion-voz.txt no coincide con guion.txt al quitar las etiquetas; actualiza la dirección "
                         "o usa --sin-direccion. No se ha pedido audio")
    if not ETIQUETA_AUDIO.search(dirigido):
        raise ValueError("guion-voz.txt no contiene audio tags; añade dirección vocal o usa --sin-direccion")
    if re.search(r"\]\s*$", dirigido):
        raise ValueError("la locución debe terminar en la última palabra, no en una reacción vocal")
    for tag in ETIQUETA_AUDIO.finditer(dirigido):
        if tag.start() and tag.end() < len(dirigido) and dirigido[tag.start() - 1].isalnum() and dirigido[tag.end()].isalnum():
            raise ValueError("no insertes audio tags dentro de una palabra")
    return _texto_en_linea(dirigido)


def peticion_elevenlabs(texto: str, modelo: str) -> dict:
    """Parámetros admitidos por cada generación. Puro: validar no lee claves ni consume créditos."""
    if modelo not in MODELOS_ELEVEN:
        raise ValueError(f"modelo ElevenLabs no admitido: {modelo}; usa {', '.join(sorted(MODELOS_ELEVEN))}")
    if modelo == MODELO_ELEVEN and ETIQUETA_AUDIO.search(texto):
        raise ValueError("Multilingual v2 no admite audio tags; usa eleven_v4 / eleven_v3 o --sin-direccion")
    if not _sin_etiquetas(texto).strip():
        raise ValueError("la locución no contiene palabras")
    limite = 5000 if modelo == "eleven_v3" else 10000
    if len(texto) > limite:
        raise ValueError(f"la locución excede el límite local de {limite} caracteres para {modelo}")
    ajustes = {"stability": 0.5, "similarity_boost": 0.78}
    if modelo == MODELO_ELEVEN:
        ajustes |= {"stability": 0.48, "style": 0.15, "use_speaker_boost": True}
    return {"text": texto, "model_id": modelo, "voice_settings": ajustes}


def voces_de_idioma(idioma: str) -> dict[str, str]:
    el = idiomas.voces_elevenlabs_de(idioma)
    if _usa_cartesia():
        base = VOCES.get(idioma) or idiomas.voces_de(idioma) or VOCES["en"]
        return {**el, **base} if el else base
    edge = idiomas.voces_edge_de(idioma)
    return {**el, **edge} if el else edge


def _alinea_puntuacion(texto: str, palabras: list[dict]) -> list[dict]:
    """Conserva la puntuación pegada a cada palabra (ej. «mil,») como hace Cartesia, manteniendo los tiempos exactos de Edge."""
    tokens = texto.split()
    if not palabras or not tokens:
        return palabras
    out = []
    j = 0
    for p in palabras:
        w = p["texto"]
        w_limpia = re.sub(r"\W+", "", w).lower()
        elegida = w
        for k in range(j, min(len(tokens), j + 4)):
            t_limpia = re.sub(r"\W+", "", tokens[k]).lower()
            if t_limpia and (t_limpia == w_limpia or w_limpia in t_limpia):
                elegida = tokens[k]
                j = k + 1
                break
        out.append({"texto": elegida, "ini": p["ini"], "fin": p["fin"]})
    return out


def locuta_edge(texto: str, voz_id: str, idioma: str) -> tuple[bytes, list[dict]]:
    """Voz neuronal gratuita vía Microsoft Edge TTS (44,1 kHz mono PCM) con marcas exactas por palabra (WordBoundary)."""
    import asyncio
    try:
        import edge_tts
    except ImportError:
        sys.exit("Falta edge-tts en el entorno Python (instala con `pip install edge-tts`) o pon CARTESIA_API_KEY.")

    async def _genera() -> tuple[bytes, list[dict], list[dict]]:
        com = edge_tts.Communicate(texto, voz_id, boundary="WordBoundary")
        mp3 = bytearray()
        pal: list[dict] = []
        frases: list[dict] = []
        async for ch in com.stream():
            tipo = ch.get("type")
            if tipo == "audio":
                mp3.extend(ch["data"])
            elif tipo == "WordBoundary":
                ini = ch["offset"] / 1e7
                fin = (ch["offset"] + ch["duration"]) / 1e7
                pal.append({"texto": ch["text"], "ini": ini, "fin": max(ini + 0.02, fin)})
            elif tipo == "SentenceBoundary":
                ini = ch["offset"] / 1e7
                fin = (ch["offset"] + ch["duration"]) / 1e7
                frases.append({"texto": ch["text"], "ini": ini, "fin": max(ini + 0.05, fin)})
        return bytes(mp3), pal, frases

    mp3, palabras, frases = asyncio.run(_genera())
    if not mp3:
        sys.exit(f"Edge TTS no devolvió audio para la voz {voz_id}")
    if not palabras and frases:
        # Algunas voces multilingües solo emiten SentenceBoundary: repartimos sus palabras proporcionalmente
        for f in frases:
            ws = f["texto"].split()
            if not ws:
                continue
            pesos = [len(re.sub(r"\W", "", w)) + 1.5 for w in ws]
            total = sum(pesos)
            t = f["ini"]
            dur = max(0.05, f["fin"] - f["ini"])
            for w, peso in zip(ws, pesos):
                dt = dur * peso / total
                palabras.append({"texto": w, "ini": t, "fin": t + dt})
                t += dt
    if not palabras:
        sys.exit(f"Edge TTS no devolvió marcas de palabras para {voz_id}")
    palabras = _alinea_puntuacion(texto, palabras)
    # Convertir MP3 de Edge TTS a PCM 16-bit 44,1 kHz mono (formato exacto esperado por aprieta() y mezcla.py)
    r = subprocess.run(
        ["ffmpeg", "-v", "error", "-f", "mp3", "-i", "pipe:0", "-ar", "44100", "-ac", "1", "-f", "s16le", "pipe:1"],
        input=mp3, capture_output=True,
    )
    if r.returncode != 0 or not r.stdout:
        sys.exit(f"ffmpeg (edge-tts → pcm): {r.stderr.decode('utf-8', 'replace')[-400:]}")
    return r.stdout, palabras


def _palabras_desde_caracteres(chars: list[str], inicios: list[float], fines: list[float]) -> list[dict]:
    """Agrupa los tiempos por carácter de ElevenLabs en palabras completas conservando su puntuación."""
    if not (len(chars) == len(inicios) == len(fines)):
        raise ValueError("ElevenLabs devolvió una alineación incompleta")
    # La alineación original puede incluir las etiquetas con duración cero (o la del gesto).
    # Se quitan por posición, conservando los tiempos reales de las letras habladas.
    texto = "".join(chars)
    ocultos = {i for tag in ETIQUETA_AUDIO.finditer(texto) for i in range(tag.start(), tag.end())}
    letras, desde, hasta = [], [], []
    pos = 0
    for ch, s, e in zip(chars, inicios, fines):
        for letra in ch:
            if pos not in ocultos:
                letras.append(letra)
                desde.append(s)
                hasta.append(e)
            pos += 1
    chars, inicios, fines = letras, desde, hasta
    palabras: list[dict] = []
    actual: list[str] = []
    ini: float | None = None
    fin: float = 0.0
    for ch, s, e in zip(chars, inicios, fines):
        if ch.isspace():
            if actual:
                t = "".join(actual).strip()
                if t:
                    a = float(ini or 0.0)
                    b = max(a + 0.02, float(fin))
                    palabras.append({"texto": t, "ini": a, "fin": b})
                actual, ini = [], None
        else:
            if ini is None:
                ini = float(s)
            fin = float(e)
            actual.append(ch)
    if actual:
        t = "".join(actual).strip()
        if t:
            a = float(ini or 0.0)
            b = max(a + 0.02, float(fin))
            palabras.append({"texto": t, "ini": a, "fin": b})
    return palabras


def locuta_elevenlabs(texto: str, voz_id: str, idioma: str, modelo: str = MODELO_ELEVEN) -> tuple[bytes, list[dict]]:
    """Voz de estudio vía ElevenLabs (/with-timestamps, MP3 44,1 kHz → PCM mono 44,1 kHz) con alineación exacta."""
    vid = voz_id.split(":", 1)[1] if voz_id.startswith("elevenlabs:") else voz_id
    cuerpo = peticion_elevenlabs(texto, modelo)
    api_key = clave("ELEVENLABS_API_KEY")
    url = f"{API_ELEVEN}/text-to-speech/{vid}/with-timestamps?output_format=mp3_44100_128"
    req = urllib.request.Request(
        url,
        data=json.dumps(cuerpo).encode("utf-8"),
        headers={
            "xi-api-key": api_key,
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "fabrica-shorts/0.1",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            d = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        sys.exit(f"ElevenLabs {e.code}: {e.read()[:350].decode('utf-8', 'replace')}")
    audio_b64 = d.get("audio_base64")
    if not audio_b64:
        sys.exit("ElevenLabs no devolvió audio")
    mp3 = base64.b64decode(audio_b64)
    al = d.get("alignment") or d.get("normalized_alignment") or {}
    chars = al.get("characters") or []
    starts = al.get("character_start_times_seconds") or []
    ends = al.get("character_end_times_seconds") or []
    palabras = _palabras_desde_caracteres(chars, starts, ends)
    if not palabras:
        sys.exit("ElevenLabs no devolvió marcas de alineación de palabras")
    r = subprocess.run(
        ["ffmpeg", "-v", "error", "-f", "mp3", "-i", "pipe:0", "-ar", "44100", "-ac", "1", "-f", "s16le", "pipe:1"],
        input=mp3, capture_output=True,
    )
    if r.returncode != 0 or not r.stdout:
        sys.exit(f"ffmpeg (elevenlabs → pcm): {r.stderr.decode('utf-8', 'replace')[-400:]}")
    return r.stdout, palabras


def locuta(texto: str, voz_id: str, idioma: str, *, modelo_eleven: str = MODELO_ELEVEN) -> tuple[bytes, list[dict]]:
    """El audio (PCM de 16 bits, 44,1 kHz, mono) y las palabras con su tiempo, de una sola llamada."""
    if _es_elevenlabs_id(voz_id):
        return locuta_elevenlabs(texto, voz_id, idioma, modelo_eleven)
    if _es_edge_id(voz_id) or not _usa_cartesia():
        return locuta_edge(texto, voz_id, idioma)
    # los tres idiomas de la casa, como siempre (el idioma y el acento de su voz); los demás, con su `locale` si Cartesia lo
    # admite (si no, el idioma base, y el acento lo pone la voz, que es nativa de él)
    loc = (idiomas.IDIOMAS.get(idioma) or {}).get("locale") if idioma not in VOCES else None
    cuerpo = {"model_id": MODELO, "transcript": texto, "voice": {"mode": "id", "id": voz_id},
              **({"locale": loc} if loc else {"language": idioma.split("-")[0]}), "add_timestamps": True,
              "output_format": {"container": "raw", "encoding": "pcm_s16le", "sample_rate": 44100}}
    req = urllib.request.Request(API + "/tts/sse", data=json.dumps(cuerpo).encode(), headers=_cabeceras())
    trozos, palabras = [], []
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            for cruda in r:
                linea = cruda.decode("utf-8", "replace").strip()
                if not linea.startswith("data:"):
                    continue
                dato = linea[5:].strip()
                if not dato or dato == "[DONE]":
                    continue
                try:
                    ev = json.loads(dato)
                except ValueError:
                    continue
                if ev.get("type") == "chunk" and ev.get("data"):
                    trozos.append(base64.b64decode(ev["data"]))
                elif ev.get("type") == "timestamps" and ev.get("word_timestamps"):
                    wt = ev["word_timestamps"]
                    palabras += [{"texto": w, "ini": a, "fin": b} for w, a, b in zip(wt["words"], wt["start"], wt["end"])]
                elif ev.get("type") == "error":
                    sys.exit(f"Cartesia: {ev.get('message') or ev.get('error') or dato[:300]}")
    except urllib.error.HTTPError as e:
        sys.exit(f"Cartesia {e.code}: {e.read()[:300].decode('utf-8', 'replace')}")
    if not trozos or not palabras:
        sys.exit("Cartesia no devolvió audio o no devolvió las marcas de las palabras")
    return b"".join(trozos), palabras


def _wav(ruta: Path, pcm: bytes, sr: int = 44100) -> None:
    with wave.open(str(ruta), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm)


def _ffmpeg(*args: object) -> None:
    r = subprocess.run(["ffmpeg", "-v", "error", "-y", *[str(a) for a in args]], capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"ffmpeg: {r.stderr[-600:]}")


def aprieta(cruda: Path, palabras: list[dict], salida: Path, factor: float, pausa_max: float | None) -> list[dict]:
    """La voz a `factor` de velocidad y con las pausas recortadas; devuelve las palabras con sus tiempos nuevos."""
    _ffmpeg("-i", cruda, "-af", f"atempo={factor:.4f}", "-ar", 44100, "-ac", 1, "-c:a", "pcm_s16le", salida)
    pal = [{**p, "ini": p["ini"] / factor, "fin": p["fin"] / factor} for p in palabras]
    if pausa_max is not None:
        with wave.open(str(salida), "rb") as w:
            sr = w.getframerate()
            muestras = array.array("h", w.readframes(w.getnframes()))
        # Los silencios se miden EN EL AUDIO, no entre las marcas de las palabras: el «fin» que da Cartesia se alarga más allá
        # del sonido, y con las marcas las pausas reales quedaban más largas que lo pedido (lo midió con silencedetect el
        # agente del primer vídeo en español, 19-11-2026). Silencio: por debajo de -34 dB del pico, en tramos de 10 ms.
        paso = max(1, sr // 100)
        niveles = []
        for k in range(0, len(muestras), paso):
            tramo = muestras[k:k + paso]
            niveles.append(max(max(tramo), -min(tramo)) if len(tramo) else 0)
        umbral = (max(niveles) or 1) * 0.025            # -32 dB bajo el pico: silencio y respiración floja
        cortes = []                                     # (desde_s, cuanto_s), en el tiempo de antes del recorte
        k, n = 0, len(niveles)
        while k < n:
            if niveles[k] >= umbral:
                k += 1
                continue
            j = k
            while j < n and niveles[j] < umbral:
                j += 1
            a, b = k * paso / sr, j * paso / sr
            if k == 0:                                  # antes de la primera palabra: la voz empieza en el fotograma 1
                if b > 0.05:
                    cortes.append((0.0, b - 0.03))
            elif j >= n:                                # después de la última: el vídeo acaba en su última palabra
                if b - a > 0.2:
                    cortes.append((a + 0.15, b - a - 0.15))
            elif b - a > pausa_max + 0.02:              # del centro: la respiración de los dos lados se queda
                cortes.append((a + pausa_max / 2, b - a - pausa_max))
            k = j
        fuera, previo = array.array("h"), 0
        rampa = int(sr * 0.004)                         # 4 ms de fundido a cada lado de un corte: sin chasquido
        for desde, quita in cortes:
            i0, i1 = int(desde * sr), int((desde + quita) * sr)
            trozo = muestras[previo:i0]
            for r in range(min(rampa, len(trozo))):
                trozo[-1 - r] = int(trozo[-1 - r] * r / rampa)
            fuera.extend(trozo)
            for r in range(min(rampa, len(muestras) - i1)):
                muestras[i1 + r] = int(muestras[i1 + r] * r / rampa)
            previo = i1
        fuera.extend(muestras[previo:])
        _wav(salida, fuera.tobytes(), sr)

        def nuevo(x: float) -> float:                   # un instante, sin lo cortado antes de él (y al borde, si cae dentro)
            t = x
            for d, q in cortes:
                if x >= d + q:
                    t -= q
                elif x > d:
                    t -= x - d
            return max(0.0, t)
        for p in pal:
            p["ini"], p["fin"] = nuevo(p["ini"]), nuevo(p["fin"])
            p["fin"] = max(p["fin"], p["ini"])
    _reparte(pal)
    return [{"i": i, "texto": p["texto"], "ini": round(p["ini"], 3), "fin": round(p["fin"], 3)} for i, p in enumerate(pal)]


def _reparte(pal: list[dict]) -> None:
    """Cartesia devuelve muchas palabras cortas («the», «a», «en») con duración cero, pegadas al arranque de la siguiente
    («the» 2,454-2,454; «whole» 2,454-2,680). Aquí cada grupo así se reparte su tramo según las letras de cada palabra, para
    que todas tengan su hueco: un subtítulo de duración cero no se vería nunca."""
    i = 0
    while i < len(pal):
        j = i
        while j + 1 < len(pal) and pal[j]["fin"] - pal[j]["ini"] < 0.005 and abs(pal[j + 1]["ini"] - pal[j]["ini"]) < 0.005:
            j += 1
        if j > i:
            ini, fin = pal[i]["ini"], pal[j]["fin"]
            pesos = [len(re.sub(r"\W", "", p["texto"])) + 1.5 for p in pal[i:j + 1]]
            t = ini
            for p, w in zip(pal[i:j + 1], pesos):
                p["ini"] = t
                t += (fin - ini) * w / sum(pesos)
                p["fin"] = t
        i = j + 1


def _pps(palabras: list[dict]) -> float:
    return len(palabras) / max(0.1, palabras[-1]["fin"] - palabras[0]["ini"])


def _arg(nombre: str, defecto: str | None = None) -> str | None:
    return sys.argv[sys.argv.index(nombre) + 1] if nombre in sys.argv else defecto


def _tope(video: Path) -> float | None:
    """El tope de duración del vídeo, en segundos: --duracion-max o el `duracion_max` de su encargo.json. Sin él (o con 0),
    no hay tope: los vídeos anteriores a la regla siguen saliendo como salían."""
    dado = _arg("--duracion-max")
    if dado is None and (video / "encargo.json").is_file():
        dado = json.loads((video / "encargo.json").read_text(encoding="utf-8")).get("duracion_max")
    return float(dado) if dado and float(dado) > 0 else None


def _voz_de(idioma: str, pedida: str | None) -> tuple[str, str]:
    casa = voces_de_idioma(idioma)
    if not pedida:
        nombre = next(iter(casa))
        return nombre, casa[nombre]
    if pedida.lower() in casa:
        return pedida.lower(), casa[pedida.lower()]
    for nombre, voz_id in casa.items():      # el id de una voz de la casa (lo que guarda voz.json): su nombre
        if voz_id == pedida:
            return nombre, voz_id
    if pedida.lower() in idiomas.VOCES_ELEVENLABS_LATAM:
        if not _usa_elevenlabs():
            sys.exit(f"La voz {pedida} requiere ElevenLabs disponible. No se sustituye por una voz Edge.")
        return pedida.lower(), idiomas.VOCES_ELEVENLABS_LATAM[pedida.lower()]
    if _es_elevenlabs_id(pedida):
        if not _usa_elevenlabs():
            sys.exit("La voz elegida requiere ElevenLabs disponible. No se sustituye por otra voz.")
        return pedida.split(":", 1)[1][:10], pedida
    if _es_edge_id(pedida):
        return pedida.split("-")[-1].replace("Neural", "").lower(), pedida
    if _usa_elevenlabs() and re.fullmatch(r"[A-Za-z0-9]{18,28}", pedida):
        return pedida[:10], f"elevenlabs:{pedida}"
    if _usa_cartesia() and re.fullmatch(r"[a-fA-F0-9-]{36}", pedida):
        return pedida, pedida
    sys.exit(f"No está disponible la voz elegida «{pedida}» para {idioma}. No se sustituye por otra voz.")


def voz_del_video(video: Path, idioma: str, pedida: str | None, anterior: str | None) -> tuple[str, str]:
    """La elección del dueño en el encargo manda sobre la caché y sobre cambios del agente."""
    ruta = video / "encargo.json"
    encargo = json.loads(ruta.read_text(encoding="utf-8")) if ruta.is_file() else {}
    fijada = (encargo.get("voz") or "").strip()
    if fijada:
        elegida = _voz_de(idioma, fijada)
        if pedida and _voz_de(idioma, pedida)[1] != elegida[1]:
            sys.exit(f"El encargo fija la voz {fijada}; no se puede sustituir por {pedida}. "
                     "Para cambiarla, guarda la nueva elección desde el panel.")
        return elegida
    return _voz_de(idioma, pedida or anterior)


def catalogo(idioma: str, palabra: str = "") -> None:
    cab = {k: v for k, v in _cabeceras().items() if k != "Content-Type"}
    todas, cursor = [], None
    for _ in range(30):
        url = f"{API}/voices?limit=100" + (f"&starting_after={cursor}" if cursor else "")
        with urllib.request.urlopen(urllib.request.Request(url, headers=cab), timeout=40) as r:
            d = json.loads(r.read())
        lote = d.get("data") if isinstance(d, dict) else d
        todas += lote or []
        if not isinstance(d, dict) or not d.get("has_more") or not lote:
            break
        cursor = lote[-1]["id"]
    for v in todas:
        acentos = [a.get("locale") for a in (v.get("accents") or [])]
        if v.get("gender") != "masculine" or v.get("language") != idioma.split("-")[0]:
            continue
        if idioma != "en" and idioma not in acentos:
            continue
        if idioma == "en" and (v.get("country") or "US").upper() != "US":
            continue
        texto = f"{v.get('name')} {v.get('description') or ''}"
        if palabra.lower() in texto.lower():
            print(f"{v['id']}  {v.get('name')}: {(v.get('description') or '')[:130]}")


def modelos_elevenlabs() -> None:
    """Consulta de solo lectura con el acceso de la fábrica; nunca imprime la clave ni la respuesta completa."""
    req = urllib.request.Request(f"{API_ELEVEN}/models", headers={"xi-api-key": clave("ELEVENLABS_API_KEY")})
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            modelos = json.loads(r.read())
    except urllib.error.HTTPError as e:
        sys.exit(f"no se pudo consultar el catálogo ElevenLabs (HTTP {e.code})")
    for m in modelos:
        if m.get("can_do_text_to_speech"):
            print(f"{m['model_id']} · {m.get('name', '')}")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    if "--help" in sys.argv or "-h" in sys.argv:      # pedir ayuda no graba (ni gasta) una voz
        print(__doc__)
        return
    if sys.argv[1] == "modelos-eleven":
        modelos_elevenlabs()
        return
    if sys.argv[1] == "voces":
        claves = [_arg("--idioma")] if _arg("--idioma") else list(idiomas.VOCES_EDGE_CURADAS)
        for idi in claves:
            if idi in idiomas.IDIOMAS:
                casa = voces_de_idioma(idi)
                et = []
                for i, (n, vid) in enumerate(casa.items()):
                    prov = "ElevenLabs" if _es_elevenlabs_id(vid) else ("Edge gratis" if _es_edge_id(vid) else "Cartesia")
                    et.append(f"{n} [{prov}]{' (por defecto)' if i == 0 else ''}")
                print(f"{idi}: " + ", ".join(et))
        return
    if sys.argv[1] == "catalogo":
        catalogo(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else "")
        return
    video = Path(sys.argv[1]).resolve()
    guion = video / "guion.txt"
    if not guion.is_file():
        sys.exit(f"no hay {guion}")
    dvoz = video / "voz"
    ficha_ruta = dvoz / "voz.json"
    ficha = json.loads(ficha_ruta.read_text(encoding="utf-8")) if ficha_ruta.exists() else {}
    idioma = _arg("--idioma", ficha.get("idioma"))
    if idioma not in idiomas.IDIOMAS:
        sys.exit("falta --idioma: uno de los de `python herramientas/idiomas.py`")
    texto = " ".join(linea.strip() for linea in guion.read_text(encoding="utf-8").splitlines() if linea.strip())
    if "--comprobar" in sys.argv:
        try:
            dirigido = prepara_locucion(video, texto, sin_direccion="--sin-direccion" in sys.argv)
            modelo = _arg("--modelo-eleven", MODELO_ELEVEN_EXPRESIVO if dirigido != texto else MODELO_ELEVEN)
            peticion_elevenlabs(dirigido, modelo)
        except ValueError as e:
            sys.exit(str(e))
        print(f"Locución válida · {len(texto.split())} palabras habladas · "
              f"{len(ETIQUETA_AUDIO.findall(dirigido))} etiquetas · {modelo} · sin pedir audio")
        return
    nombre, voz_id = voz_del_video(video, idioma, _arg("--voz"), ficha.get("voz_id"))
    texto_tts, modelo_eleven = texto, MODELO_ELEVEN
    try:
        # No se mandan etiquetas a Edge/Cartesia. El guion limpio sigue siendo su fuente.
        if _es_elevenlabs_id(voz_id):
            texto_tts = prepara_locucion(video, texto, sin_direccion="--sin-direccion" in sys.argv)
            modelo_eleven = _arg("--modelo-eleven", MODELO_ELEVEN_EXPRESIVO if texto_tts != texto else MODELO_ELEVEN)
            peticion_elevenlabs(texto_tts, modelo_eleven)
        elif _arg("--modelo-eleven"):
            raise ValueError("--modelo-eleven requiere una voz ElevenLabs (--voz el-fernando, por ejemplo)")
        else:
            prepara_locucion(video, texto, sin_direccion=True)
    except ValueError as e:
        sys.exit(str(e))
    dvoz.mkdir(exist_ok=True)
    if _es_elevenlabs_id(voz_id):
        modelo_voz = f"elevenlabs:{modelo_eleven}"
    elif _es_edge_id(voz_id) or not _usa_cartesia():
        modelo_voz = "edge-neural-gratis"
    else:
        modelo_voz = MODELO
    cruda, crudas = dvoz / "voz-cartesia.wav", dvoz / "palabras-cartesia.json"
    pedir = ("--rehacer" in sys.argv or not cruda.exists() or not crudas.exists() or ficha.get("voz_id") != voz_id
             or ficha.get("texto") != texto or ficha.get("texto_locucion", ficha.get("texto")) != texto_tts
             or ficha.get("modelo") != modelo_voz or ficha.get("idioma") != idioma)
    if _es_elevenlabs_id(voz_id) and ficha.get("ajustes_eleven") is not None:
        pedir = pedir or ficha["ajustes_eleven"] != peticion_elevenlabs(texto_tts, modelo_eleven)["voice_settings"]
    if pedir:
        pcm, palabras = locuta(texto_tts, voz_id, idioma, modelo_eleven=modelo_eleven)
        _wav(cruda, pcm)
        crudas.write_text(json.dumps(palabras, ensure_ascii=False, indent=1), encoding="utf-8")
    palabras = json.loads(crudas.read_text(encoding="utf-8"))
    natural = _pps(palabras)
    objetivo = float(_arg("--pps", str(ficha.get("pps_objetivo") or PPS.get(idioma) or 0)))
    pausa = float(_arg("--pausa-max", str(ficha.get("pausa_max") if ficha.get("pausa_max") is not None else 0.18)))
    # primero las pausas (suben solas el ritmo) y después el atempo que falte, hasta ATEMPO_MAX
    salida = dvoz / "voz.wav"
    sin_pausas = aprieta(cruda, palabras, salida, 1.0, pausa)
    factor = round(min(ATEMPO_MAX, max(1.0, objetivo / _pps(sin_pausas))), 3)
    final = aprieta(cruda, palabras, salida, factor, pausa)
    # El tope del vídeo. Las pausas ya recortadas no encogen con el atempo, así que la cuenta no es exacta a la primera: se
    # prueba, se mide y se corrige, apuntando 0,1 s por debajo.
    tope = _tope(video)
    casa, dura_casa, cabe = factor, final[-1]["fin"], True
    if tope and dura_casa + COLA > tope:
        for _ in range(6):
            factor = round(factor * final[-1]["fin"] / (tope - COLA - 0.1) + 0.0005, 3)
            if factor > casa * ACELERA_MAX + 0.0005 or factor > ATEMPO_TOPE:
                cabe = False
                break
            final = aprieta(cruda, palabras, salida, factor, pausa)
            if final[-1]["fin"] + COLA <= tope:
                break
        else:
            cabe = False
    ficha = {"idioma": idioma, "voz": nombre, "voz_id": voz_id, "modelo": modelo_voz, "texto": texto, "palabras": len(final),
             "pps_natural": round(natural, 2), "pps_objetivo": objetivo, "atempo": factor, "pausa_max": pausa,
             "pps": round(_pps(final), 2), "duracion": final[-1]["fin"], "caracteres": len(texto_tts)}
    if _es_elevenlabs_id(voz_id):
        ficha |= {"texto_locucion": texto_tts, "etiquetas_audio": ETIQUETA_AUDIO.findall(texto_tts),
                  "ajustes_eleven": peticion_elevenlabs(texto_tts, modelo_eleven)["voice_settings"]}
    if tope:
        ficha |= {"tope": tope, "atempo_casa": casa, "acelerada": round(factor / casa, 3), "cabe": cabe}
    if not cabe:
        # No cabe ni acelerada: la voz larga se queda para oírla, pero sin voz.wav ni palabras.json no se pasa la puerta 3.
        larga = aprieta(cruda, palabras, dvoz / "voz-larga.wav", casa, pausa)
        (dvoz / "palabras-larga.json").write_text(json.dumps(larga, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        salida.unlink(missing_ok=True)
        (dvoz / "palabras.json").unlink(missing_ok=True)
        ficha |= {"atempo": casa, "acelerada": 1.0, "pps": round(_pps(larga), 2), "duracion": larga[-1]["fin"]}
        ficha_ruta.write_text(json.dumps(ficha, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        quedan = int(len(larga) * (tope - COLA - 0.5) / dura_casa)
        print(f"✗ {video.name}: con {len(larga)} palabras el vídeo dura {dura_casa + COLA:.1f} s al ritmo de la casa y su tope es "
              f"{tope:g} s. Acelerar la voz más de un {round((ACELERA_MAX - 1) * 100)} % se nota, así que no se hace: quita unas "
              f"{len(larga) - quedan} palabras del guion (que quede en unas {quedan}) y vuelve a lanzar. No se han escrito "
              f"voz.wav ni palabras.json; la voz larga está en voz/voz-larga.wav.")
        sys.exit(3)
    (dvoz / "palabras.json").write_text(json.dumps(final, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    if (video / "escena").is_dir():         # la escena lleva su copia: el motor la lee de su propia carpeta
        (video / "escena" / "palabras.json").write_text(json.dumps(final, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    ficha_ruta.write_text(json.dumps(ficha, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    for resto in ("voz-larga.wav", "palabras-larga.json"):
        (dvoz / resto).unlink(missing_ok=True)
    aviso = "" if ficha["pps"] >= objetivo - 0.15 else f"  ⚠ no llega a {objetivo} ni a x{ATEMPO_MAX}: acorta frases o cambia de voz"
    if factor > casa:
        aviso += (f"\n  la voz se pasaba ({dura_casa + COLA:.1f} s de vídeo, tope {tope:g}): acelerada un "
                  f"{(factor / casa - 1) * 100:.1f} % más, sin cambiar el tono. Con unas "
                  f"{len(final) - int(len(final) * (tope - COLA - 0.5) / dura_casa)} palabras menos no haría falta.")
    en_video = f" (el vídeo, {ficha['duracion'] + COLA:.2f} s)" if tope else ""
    if not pedir:
        origen_txt = ""
    elif _es_elevenlabs_id(voz_id):
        origen_txt = f" (ElevenLabs · {modelo_eleven} · {len(ETIQUETA_AUDIO.findall(texto_tts))} etiquetas)"
    elif _es_edge_id(voz_id) or not _usa_cartesia():
        origen_txt = " (Edge Neural gratis)"
    else:
        origen_txt = " (pedida a Cartesia)"
    print(f"{video.name}: voz {nombre}{origen_txt} · {len(final)} palabras · "
          f"{natural:.2f} pal/s natural → x{factor} → {ficha['pps']} pal/s · dura {ficha['duracion']:.2f} s{en_video}{aviso}")


if __name__ == "__main__":
    main()
