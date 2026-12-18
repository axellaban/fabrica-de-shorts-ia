"""Los idiomas y acentos de la fábrica, en un solo sitio (los usan voz.py, fabrica.py y el panel).

Son los de Cartesia Sonic 3.6 que tienen narrador masculino nativo en su catálogo de voces (comprobado el 20-11-2026) y cuyos
subtítulos de una palabra funcionan: quedan fuera el chino, el japonés y el tailandés (se escriben sin espacios entre
palabras) y el coreano (pide una fuente de varios megas). Las letras de cada alfabeto están en `motor/fuentes/fuentes.css`.

Cada acento lleva:
  idioma, nativo   el nombre del idioma en español y en el suyo
  acento           el país o la variante
  bandera          el código ISO del país, para su dibujo (panel/web/banderas/)
  locale           el que se le pasa a Cartesia cuando lo admite; si no (es-AR, ar-SA…), solo el idioma base y el acento lo pone
                   la voz, que es nativa de ese acento
  voz_acento       el acento nativo de las voces que valen (el del catálogo de Cartesia)
  guion            cómo se le pide el guion al guionista
  pps              las palabras por segundo de la casa en ese idioma (solo los medidos); en los demás, la voz va a su ritmo
                   natural con las pausas recortadas, y solo se acelera para caber en el tope

    python idiomas.py                 la lista
    python idiomas.py voces de-DE     los narradores de ese acento en el catálogo de Cartesia
"""
from __future__ import annotations

import json
import os
import re
import sys
import time
import unicodedata
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

# clave: (idioma, nativo, acento, bandera, locale de Cartesia o None, acento de la voz, cómo se pide el guion)
_TABLA = [
    ("es-ES", "Español", "Español", "España", "es", "es-ES", "es-ES", "español de España"),
    ("es-MX", "Español", "Español", "México", "mx", "es-MX", "es-MX", "español de Latinoamérica (neutro, voz mexicana)"),
    ("es-AR", "Español", "Español", "Argentina", "ar", None, "es-AR", "español de Argentina (rioplatense, con voseo)"),
    ("es-CO", "Español", "Español", "Colombia", "co", None, "es-CO", "español de Colombia"),
    ("es-DO", "Español", "Español", "República Dominicana", "do", None, "es-DO", "español de la República Dominicana"),
    ("es-PA", "Español", "Español", "Panamá", "pa", None, "es-PA", "español de Panamá"),
    ("es-PR", "Español", "Español", "Puerto Rico", "pr", None, "es-PR", "español de Puerto Rico"),
    ("es-BO", "Español", "Español", "Bolivia", "bo", None, "es-BO", "español de Bolivia"),
    ("en", "Inglés", "English", "Estados Unidos", "us", None, "en-US", "inglés americano"),
    ("en-GB", "Inglés", "English", "Reino Unido", "gb", "en-GB", "en-GB", "inglés británico"),
    ("en-AU", "Inglés", "English", "Australia", "au", "en-AU", "en-AU", "inglés australiano"),
    ("en-CA", "Inglés", "English", "Canadá", "ca", "en-CA", "en-CA", "inglés de Canadá"),
    ("en-IE", "Inglés", "English", "Irlanda", "ie", "en-IE", "en-IE", "inglés de Irlanda"),
    ("en-IN", "Inglés", "English", "India", "in", "en-IN", "en-IN", "inglés de la India"),
    ("en-SG", "Inglés", "English", "Singapur", "sg", "en-SG", "en-SG", "inglés de Singapur"),
    ("en-ZA", "Inglés", "English", "Sudáfrica", "za", "en-ZA", "en-ZA", "inglés de Sudáfrica"),
    ("pt-BR", "Portugués", "Português", "Brasil", "br", "pt-BR", "pt-BR", "portugués de Brasil"),
    ("pt-PT", "Portugués", "Português", "Portugal", "pt", "pt-PT", "pt-PT", "portugués de Portugal"),
    ("fr-FR", "Francés", "Français", "Francia", "fr", "fr-FR", "fr-FR", "francés de Francia"),
    ("fr-CA", "Francés", "Français", "Canadá", "ca", "fr-CA", "fr-CA", "francés de Quebec"),
    ("fr-MA", "Francés", "Français", "Marruecos", "ma", None, "fr-MA", "francés de Marruecos"),
    ("de-DE", "Alemán", "Deutsch", "Alemania", "de", "de-DE", "de-DE", "alemán"),
    ("it-IT", "Italiano", "Italiano", "Italia", "it", "it-IT", "it-IT", "italiano"),
    ("nl-NL", "Neerlandés", "Nederlands", "Países Bajos", "nl", "nl-NL", "nl-NL", "neerlandés de los Países Bajos"),
    ("pl-PL", "Polaco", "Polski", "Polonia", "pl", "pl-PL", "pl-PL", "polaco"),
    ("sv-SE", "Sueco", "Svenska", "Suecia", "se", "sv-SE", "sv-SE", "sueco"),
    ("da-DK", "Danés", "Dansk", "Dinamarca", "dk", "da-DK", "da-DK", "danés"),
    ("no-NO", "Noruego", "Norsk", "Noruega", "no", "no-NO", "no-NO", "noruego (bokmål)"),
    ("fi-FI", "Finés", "Suomi", "Finlandia", "fi", "fi-FI", "fi-FI", "finés"),
    ("cs-CZ", "Checo", "Čeština", "Chequia", "cz", "cs-CZ", "cs-CZ", "checo"),
    ("sk-SK", "Eslovaco", "Slovenčina", "Eslovaquia", "sk", "sk-SK", "sk-SK", "eslovaco"),
    ("hu-HU", "Húngaro", "Magyar", "Hungría", "hu", "hu-HU", "hu-HU", "húngaro"),
    ("ro-RO", "Rumano", "Română", "Rumanía", "ro", "ro-RO", "ro-RO", "rumano"),
    ("hr-HR", "Croata", "Hrvatski", "Croacia", "hr", "hr-HR", "hr-HR", "croata"),
    ("bg-BG", "Búlgaro", "Български", "Bulgaria", "bg", "bg-BG", "bg-BG", "búlgaro"),
    ("ru-RU", "Ruso", "Русский", "Rusia", "ru", "ru-RU", "ru-RU", "ruso"),
    ("uk-UA", "Ucraniano", "Українська", "Ucrania", "ua", "uk-UA", "uk-UA", "ucraniano"),
    ("el-GR", "Griego", "Ελληνικά", "Grecia", "gr", "el-GR", "el-GR", "griego"),
    ("tr-TR", "Turco", "Türkçe", "Turquía", "tr", "tr-TR", "tr-TR", "turco"),
    ("ar-SA", "Árabe", "العربية", "Arabia Saudí", "sa", None, "ar-SA", "árabe estándar moderno"),
    ("he-IL", "Hebreo", "עברית", "Israel", "il", "he-IL", "he-IL", "hebreo"),
    ("ka-GE", "Georgiano", "ქართული", "Georgia", "ge", "ka-GE", "ka-GE", "georgiano"),
    ("hi-IN", "Hindi", "हिन्दी", "India", "in", "hi-IN", "hi-IN", "hindi"),
    ("mr-IN", "Maratí", "मराठी", "India", "in", "mr-IN", "mr-IN", "maratí"),
    ("bn-BD", "Bengalí", "বাংলা", "Bangladés", "bd", None, "bn-BD", "bengalí"),
    ("gu-IN", "Guyaratí", "ગુજરાતી", "India", "in", "gu-IN", "gu-IN", "guyaratí"),
    ("pa-IN", "Panyabí", "ਪੰਜਾਬੀ", "India", "in", "pa-IN", "pa-IN", "panyabí (gurmukhi)"),
    ("or-IN", "Oriya", "ଓଡ଼ିଆ", "India", "in", "or-IN", "or-IN", "oriya"),
    ("ta-IN", "Tamil", "தமிழ்", "India", "in", "ta-IN", "ta-IN", "tamil"),
    ("te-IN", "Telugu", "తెలుగు", "India", "in", "te-IN", "te-IN", "telugu"),
    ("kn-IN", "Canarés", "ಕನ್ನಡ", "India", "in", "kn-IN", "kn-IN", "canarés"),
    ("ml-IN", "Malayalam", "മലയാളം", "India", "in", "ml-IN", "ml-IN", "malayalam"),
    ("ur-IN", "Urdu", "اردو", "India", "in", "ur-IN", "ur-IN", "urdu"),
    ("id-ID", "Indonesio", "Bahasa Indonesia", "Indonesia", "id", "id-ID", "id-ID", "indonesio"),
    ("ms-MY", "Malayo", "Bahasa Melayu", "Malasia", "my", "ms-MY", "ms-MY", "malayo"),
    ("tl-PH", "Tagalo", "Tagalog", "Filipinas", "ph", "tl-PH", "tl-PH", "tagalo (filipino)"),
    ("vi-VN", "Vietnamita", "Tiếng Việt", "Vietnam", "vn", "vi-VN", "vi-VN", "vietnamita"),
]
PPS_CASA = {"es-ES": 3.7, "es-MX": 3.7, "en": 3.7}     # medidos con las voces de la casa (voz.py)

IDIOMAS = {k: {"idioma": i, "nativo": n, "acento": a, "bandera": b, "locale": loc, "voz_acento": va, "guion": g,
               "base": k.split("-")[0], "pps": PPS_CASA.get(k),
               "nombre": f"{i} ({a})", "corto": k.split("-")[-1].upper() if "-" in k else "EN"}
           for k, i, n, a, b, loc, va, g in _TABLA}
# es-MX se llama México, como su bandera y como el resto de la lista, que va por países (el dueño, 20-11-2026); el guion
# sigue siendo el español neutro de Latinoamérica con voz mexicana (formato/BIBLIA.md § 3.6)

CACHE = Path(os.environ.get("FABRICA_CACHE") or Path.home() / ".cache" / "fabrica-shorts")
CATALOGO = CACHE / "voces-cartesia.json"
CATALOGO_EDGE = CACHE / "voces-edge.json"
UNA_SEMANA = 7 * 86400
# lo que dice la ficha de un buen narrador de shorts
NARRADOR = re.compile(r"narrat|story|document|explain|confident|energetic|engag|warm|deep|clear|friendly|casual|conversational", re.I)

# Mejores voces neuronales gratuitas de Microsoft Edge TTS (calidad estudio + marcas por palabra WordBoundary)
VOCES_EDGE_CURADAS: dict[str, dict[str, str]] = {
    "es-ES": {"alvaro": "es-ES-AlvaroNeural", "elvira": "es-ES-ElviraNeural", "ximena": "es-ES-XimenaNeural",
              "andrew-multi": "en-US-AndrewMultilingualNeural", "brian-multi": "en-US-BrianMultilingualNeural"},
    "es-MX": {"jorge": "es-MX-JorgeNeural", "dalia": "es-MX-DaliaNeural", "alonso-us": "es-US-AlonsoNeural",
              "andrew-multi": "en-US-AndrewMultilingualNeural", "brian-multi": "en-US-BrianMultilingualNeural"},
    "es-AR": {"tomas": "es-AR-TomasNeural", "elena": "es-AR-ElenaNeural", "mateo-uy": "es-UY-MateoNeural",
              "andrew-multi": "en-US-AndrewMultilingualNeural", "brian-multi": "en-US-BrianMultilingualNeural",
              "alonso-us": "es-US-AlonsoNeural"},
    "es-CO": {"gonzalo": "es-CO-GonzaloNeural", "salome": "es-CO-SalomeNeural", "andrew-multi": "en-US-AndrewMultilingualNeural"},
    "es-DO": {"emilio": "es-DO-EmilioNeural", "ramona": "es-DO-RamonaNeural"},
    "es-PA": {"roberto": "es-PA-RobertoNeural", "margarita": "es-PA-MargaritaNeural"},
    "es-PR": {"victor": "es-PR-VictorNeural", "karina": "es-PR-KarinaNeural"},
    "es-BO": {"marcelo": "es-BO-MarceloNeural", "sofia": "es-BO-SofiaNeural"},
    "en": {"christopher": "en-US-ChristopherNeural", "guy": "en-US-GuyNeural", "eric": "en-US-EricNeural", "steffan": "en-US-SteffanNeural"},
    "en-GB": {"ryan": "en-GB-RyanNeural", "thomas": "en-GB-ThomasNeural"},
    "en-AU": {"william": "en-AU-WilliamNeural", "natasha": "en-AU-NatashaNeural"},
    "en-CA": {"liam": "en-CA-LiamNeural", "clara": "en-CA-ClaraNeural"},
    "en-IE": {"connor": "en-IE-ConnorNeural", "emily": "en-IE-EmilyNeural"},
    "en-IN": {"prabhat": "en-IN-PrabhatNeural", "neerja": "en-IN-NeerjaNeural"},
    "en-SG": {"wayne": "en-SG-WayneNeural", "luna": "en-SG-LunaNeural"},
    "en-ZA": {"luke": "en-ZA-LukeNeural", "leah": "en-ZA-LeahNeural"},
    "pt-BR": {"antonio": "pt-BR-AntonioNeural", "francisca": "pt-BR-FranciscaNeural"},
    "pt-PT": {"duarte": "pt-PT-DuarteNeural", "raquel": "pt-PT-RaquelNeural"},
    "fr-FR": {"henri": "fr-FR-HenriNeural", "denise": "fr-FR-DeniseNeural"},
    "fr-CA": {"antoine": "fr-CA-AntoineNeural", "jean": "fr-CA-JeanNeural"},
    "de-DE": {"conrad": "de-DE-ConradNeural", "killian": "de-DE-KillianNeural"},
    "it-IT": {"diego": "it-IT-DiegoNeural", "elsa": "it-IT-ElsaNeural"},
    "nl-NL": {"maarten": "nl-NL-MaartenNeural", "colette": "nl-NL-ColetteNeural"},
    "pl-PL": {"marek": "pl-PL-MarekNeural", "zofia": "pl-PL-ZofiaNeural"},
    "ru-RU": {"dmitry": "ru-RU-DmitryNeural", "svetlana": "ru-RU-SvetlanaNeural"},
    "tr-TR": {"ahmet": "tr-TR-AhmetNeural", "emel": "tr-TR-EmelNeural"},
    "ar-SA": {"hamed": "ar-SA-HamedNeural", "zariyah": "ar-SA-ZariyahNeural"},
    "hi-IN": {"madhur": "hi-IN-MadhurNeural", "swara": "hi-IN-SwaraNeural"},
    "id-ID": {"ardi": "id-ID-ArdiNeural", "gadis": "id-ID-GadisNeural"},
    "vi-VN": {"namminh": "vi-VN-NamMinhNeural", "hoaimy": "vi-VN-HoaiMyNeural"},
}


# Top 3 hombre + Top 3 mujer de narración en español de América Latina (ElevenLabs Shared Library, por uso real)
VOCES_ELEVENLABS_LATAM: dict[str, str] = {
    "el-fernando": "elevenlabs:dlGxemPxFMTY7iXagmOj",   # Fernando Martínez - Rapid, Persuasive (H)
    "el-alberto": "elevenlabs:l1zE9xgNpUTaQCZzpNJa",    # Alberto Rodríguez - Serious, Narrative (H)
    "el-alejandro": "elevenlabs:sKgg4MPUDBy69X7iv3fA",  # Alejandro Durán - Warm, Deep and Hoarse (H)
    "el-tatiana": "elevenlabs:2rigMbVWLdqtBSCahJFX",    # Tatiana Martín - Wise-speaking, calm (M)
    "el-samanta": "elevenlabs:qBvury71WUJfVeT1STkG",    # Samanta - Warm, Tender, Expressive (M)
    "el-jhenny": "elevenlabs:2Lb1en5ujrODDIqmp7F3",     # Jhenny - Soft, Calm, Sweet (M)
}

ETIQUETAS_VOZ: dict[str, str] = {
    "el-fernando": "Fernando Martínez · Hombre Narración (ElevenLabs)",
    "el-alberto": "Alberto Rodríguez · Hombre Narración seria (ElevenLabs)",
    "el-alejandro": "Alejandro Durán · Hombre Grave cálida (ElevenLabs)",
    "el-tatiana": "Tatiana Martín · Mujer Narración (ElevenLabs)",
    "el-samanta": "Samanta · Mujer Expresiva (ElevenLabs)",
    "el-jhenny": "Jhenny · Mujer Suave (ElevenLabs)",
    "tomas": "Tomás · AR (Edge gratis)",
    "elena": "Elena · AR (Edge gratis)",
    "mateo-uy": "Mateo · UY (Edge gratis)",
    "jorge": "Jorge · MX (Edge gratis)",
    "dalia": "Dalia · MX (Edge gratis)",
    "alvaro": "Álvaro · ES (Edge gratis)",
    "elvira": "Elvira · ES (Edge gratis)",
    "ximena": "Ximena · ES (Edge gratis)",
    "gonzalo": "Gonzalo · CO (Edge gratis)",
    "salome": "Salomé · CO (Edge gratis)",
    "andrew-multi": "Andrew Multi (Edge gratis)",
    "brian-multi": "Brian Multi (Edge gratis)",
    "alonso-us": "Alonso · US (Edge gratis)",
}


def usa_elevenlabs() -> bool:
    if os.environ.get("FABRICA_VOZ", "").strip().lower() == "edge":
        return False
    try:
        from claves import clave
        return bool(clave("ELEVENLABS_API_KEY", obligatoria=False))
    except Exception:
        return False


def usa_cartesia() -> bool:
    if os.environ.get("FABRICA_VOZ", "").strip().lower() == "edge":
        return False
    try:
        from claves import clave
        return bool(clave("CARTESIA_API_KEY", obligatoria=False))
    except Exception:
        return False


def etiquetas_voces() -> dict[str, str]:
    return dict(ETIQUETAS_VOZ)


def catalogo_edge(forzar: bool = False) -> list[dict]:
    """Catálogo de voces de Microsoft Edge Neural TTS, guardado una semana."""
    if not forzar and CATALOGO_EDGE.is_file() and time.time() - CATALOGO_EDGE.stat().st_mtime < UNA_SEMANA:
        try:
            return json.loads(CATALOGO_EDGE.read_text(encoding="utf-8"))
        except Exception:
            pass
    try:
        import asyncio
        import edge_tts
        voces = asyncio.run(edge_tts.list_voices())
        CATALOGO_EDGE.parent.mkdir(parents=True, exist_ok=True)
        CATALOGO_EDGE.write_text(json.dumps(voces, ensure_ascii=False), encoding="utf-8")
        return voces
    except Exception:
        return json.loads(CATALOGO_EDGE.read_text(encoding="utf-8")) if CATALOGO_EDGE.is_file() else []


def voces_edge_de(codigo: str, cuantas: int = 6) -> dict[str, str]:
    if codigo in VOCES_EDGE_CURADAS:
        return dict(list(VOCES_EDGE_CURADAS[codigo].items())[:cuantas])
    i = IDIOMAS.get(codigo)
    if not i:
        return dict(VOCES_EDGE_CURADAS["en"])
    loc = i["voz_acento"].lower()
    base = i["base"].lower() + "-"
    todas = catalogo_edge()
    candidatas = [v for v in todas if str(v.get("Locale") or "").lower() == loc]
    if not candidatas:
        candidatas = [v for v in todas if str(v.get("Locale") or "").lower().startswith(base)]
    candidatas.sort(key=lambda v: (0 if v.get("Gender") == "Male" else 1, 1 if "Multilingual" in str(v.get("ShortName")) else 0, str(v.get("ShortName"))))
    salida: dict[str, str] = {}
    for v in candidatas:
        sn = str(v.get("ShortName") or "")
        if not sn:
            continue
        nombre = re.sub(r"Neural$", "", sn.split("-")[-1]).lower()
        nombre = re.sub(r"[^a-z0-9]+", "-", nombre).strip("-") or sn.lower()
        if nombre not in salida:
            salida[nombre] = sn
        if len(salida) >= cuantas:
            break
    return salida or dict(VOCES_EDGE_CURADAS["en"])


def catalogo(forzar: bool = False) -> list[dict]:
    """El catálogo de voces de Cartesia (todas sus páginas), guardado una semana. Sin clave o sin red, el que haya."""
    if not forzar and CATALOGO.is_file() and time.time() - CATALOGO.stat().st_mtime < UNA_SEMANA:
        return json.loads(CATALOGO.read_text(encoding="utf-8"))
    try:
        from claves import clave
        cab = {"X-Api-Key": clave("CARTESIA_API_KEY"), "Cartesia-Version": "2026-08-14", "User-Agent": "fabrica-shorts/0.1"}
        todas, cursor = [], None
        for _ in range(60):
            url = "https://api.cartesia.ai/voices?limit=100" + (f"&starting_after={cursor}" if cursor else "")
            with urllib.request.urlopen(urllib.request.Request(url, headers=cab), timeout=40) as r:
                d = json.loads(r.read())
            lote = d.get("data") if isinstance(d, dict) else d
            todas += lote or []
            if not isinstance(d, dict) or not d.get("has_more") or not lote:
                break
            cursor = lote[-1]["id"]
        CATALOGO.parent.mkdir(parents=True, exist_ok=True)
        CATALOGO.write_text(json.dumps(todas, ensure_ascii=False), encoding="utf-8")
        return todas
    except Exception:
        return json.loads(CATALOGO.read_text(encoding="utf-8")) if CATALOGO.is_file() else []


def _nombre(v: dict) -> str:
    n = unicodedata.normalize("NFKD", (v.get("name") or "").split(" - ")[0].split("(")[0]).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", n.lower()).strip("-") or v["id"][:8]


def voces_elevenlabs_de(codigo: str) -> dict[str, str]:
    """Voces de ElevenLabs disponibles para un idioma (Top 3 H + Top 3 M LatAm para todos los acentos de español)."""
    if not usa_elevenlabs():
        return {}
    if codigo.startswith("es"):
        return dict(VOCES_ELEVENLABS_LATAM)
    return {}


def voces_de(codigo: str, cuantas: int = 12) -> dict[str, str]:
    """Los narradores de un acento: ElevenLabs (si hay clave y aplica) + Cartesia (si hay clave) o Edge Neural gratis."""
    el = voces_elevenlabs_de(codigo)
    if not usa_cartesia():
        edge = voces_edge_de(codigo, cuantas)
        return {**el, **edge} if el else edge
    i = IDIOMAS.get(codigo)
    if not i:
        return el
    buenas = []
    for v in catalogo():
        if v.get("gender") != "masculine":
            continue
        if not any(a.get("is_native") and a.get("locale") == i["voz_acento"] for a in v.get("accents") or []):
            continue
        ficha = f"{v.get('name') or ''} {v.get('tagline') or ''} {v.get('description') or ''}"
        buenas.append((0 if NARRADOR.search(ficha) else 1, v.get("name") or "", v))
    salida = dict(el)
    for _, _, v in sorted(buenas, key=lambda x: (x[0], x[1])):
        n = _nombre(v)
        if n not in salida:
            salida[n] = v["id"]
        if len(salida) >= cuantas:
            break
    return salida


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) > 2 and sys.argv[1] == "voces":
        for n, vid in voces_de(sys.argv[2], 10).items():
            print(f"{vid}  {n}")
    else:
        for k, i in IDIOMAS.items():
            print(f"{k:6} {i['nombre']:34} {i['nativo']:18} {'locale ' + i['locale'] if i['locale'] else 'idioma ' + i['base']}")
