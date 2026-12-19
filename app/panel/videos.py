"""El estado de cada vídeo, leído de su carpeta: por dónde va, cuánto le falta, qué está haciendo ahora y qué ha fallado.

No pregunta a nadie: todo sale de los ficheros que deja la fábrica (`encargo.json`, lo que deja cada puerta, `progreso.log`,
`sesiones.jsonl`, `sesion-N.jsonl`, `orquestador.log`) y del registro de trabajos del panel. Así enseña igual un vídeo
lanzado desde aquí que uno lanzado a mano desde una consola.

**Los pasos y las partes.** La pantalla enseña cinco pasos, cada uno con su barra: Historia, Voz, Animación, Sonido y
Revisión. Por dentro cada paso son partes que se miden una a una (PARTES): cuándo acabó cada una sale de lo que hay en
disco y de los ayudantes de la sesión (cuándo se lanzó y cuándo volvió cada constructor de platós, cada montador, cada
crítico), no de la hora de un fichero que se puede volver a escribir. El sonido va a la vez que los platós, así que tiene
su barra y no suma tiempo.

**El porcentaje es de tiempo.** Lo trabajado entre lo trabajado más lo que falta: cada parte ya hecha pesa lo que tardó de
verdad, la que está en curso lo que lleva más lo que le queda, y las que faltan lo que suelen tardar con ese modelo en esta
máquina. Lo que suele tardar se aprende de los vídeos terminados aquí (y, dentro de un vídeo, de cómo le están yendo las
partes que piden fotos, que es lo que cambia de una máquina con tarjeta a una VPS sin ella). Y no baja: dentro de una
sesión se guarda el máximo.

Medido (BITACORA.md y la VPS de la fábrica, 20-11-2026): Opus en un PC con tarjeta, 59 min (historia y voz 11, planos 5,
platós 12, actos 10, repaso 2, previa y críticas 8, arreglos y final 12). El mismo vídeo en la VPS sin tarjeta, antes de
abaratar las fotos: platós 28, actos 69, repaso 30.
"""
from __future__ import annotations

import json
import math
import os
import re
import threading
import time
from pathlib import Path
from urllib.parse import urlparse

from nucleo import DATOS, IDIOMAS, MODELOS, VIDEOS, cola, escribe_json, lee_json, lineas_json, mtime

# los pasos que ve la pantalla: clave, nombre, qué hace
PASOS = [
    ("historia", "Historia", "Investiga la historia y escribe el guion"),
    ("voz", "Voz", "Graba la narración"),
    ("animacion", "Animación", "Planos, decorados 3D y personajes"),
    ("sonido", "Sonido", "Música y efectos"),
    ("revision", "Revisión", "Prueba, críticas, arreglos y vídeo final"),
]
# las partes que se miden: clave, paso, qué hace, minutos con Opus, minutos con Fable, de qué depende su ritmo, puerta
#   ia: lo que tarda Claude · fotos: Claude mirando fotos de la escena (lento sin tarjeta) · gpu: la máquina alquilada
PARTES = [
    ("investigacion", "historia", "Busca la historia y comprueba los datos", 4, 12, "ia", 1),
    ("guion", "historia", "Escribe el guion", 3, 6, "ia", 2),
    ("verificacion", "historia", "Un verificador repasa cada dato", 3, 4, "ia", 2),
    ("voz", "voz", "Graba la voz", 1, 4, "ia", 3),
    ("planos", "animacion", "Decide qué se ve en cada frase", 5, 9, "ia", 4),
    ("platos", "animacion", "Construye los decorados", 12, 25, "fotos", 5),
    ("actos", "animacion", "Anima cada acto", 10, 28, "fotos", 5),
    ("repaso", "animacion", "Repasa el vídeo entero", 3, 7, "fotos", 5),
    ("previa", "revision", "Renderiza una prueba", 3, 6, "gpu", 7),
    ("criticas", "revision", "Tres críticos miran la prueba", 5, 14, "ia", 7),
    ("arreglos", "revision", "Corrige lo que piden", 6, 20, "fotos", 8),
    ("final", "revision", "Renderiza el vídeo final", 6, 20, "gpu", 8),
]
MIN_SONIDO = {"opus": 8, "fable": 15}       # el sonidista, a la vez que los platós
RITMO_SIN_TARJETA = 2.0                     # las partes con fotos en una máquina sin tarjeta, hasta que haya vídeos medidos
RITMO_CON_GUARDIA = 1.2                     # lo mismo, con las fotos en la máquina de guardia (herramientas/manos.py)
PROGRESO = DATOS / "progreso"               # por vídeo: cuándo acabó cada parte, lo que tardó y el máximo enseñado
PROGRESO.mkdir(exist_ok=True)
AYUDANTES = {"verificador": "Verificador de datos", "constructor-plato": "Decorado", "montador-acto": "Animación",
             "sonidista": "Sonido", "critico": "Crítico"}
SIN_CUPO = re.compile(r"out of (extra )?usage|usage credit|usage limit|reached your .{0,24}limit|hit your .{0,24}limit|"
                      r"(hour|session|weekly|opus|sonnet|fable|haiku) limit reached|tope de cupo|no se lanza con ella", re.I)

TONOS = {  # estado -> (texto, tono) ; tono: run, done, review, warn, err, idle, queue
    "borrador": ("Sin empezar", "idle"),
    "en_cola": ("En cola", "queue"),
    "trabajando": ("Trabajando", "run"),
    "atascado": ("Sin avances", "warn"),
    "voz": ("Grabando la voz", "run"),
    "revision": ("Para revisar", "review"),
    "sin_cupo": ("Esperando cupo", "warn"),
    "detenido": ("Detenido", "idle"),
    "interrumpido": ("Se cortó", "err"),
    "error": ("Ha fallado", "err"),
    "en_pausa": ("En pausa", "idle"),
    "terminado": ("Terminado", "done"),
}
ACCIONES = {
    "borrador": ["generar_guion", "generar_todo", "borrar"],
    "en_cola": ["quitar_cola"],
    "trabajando": ["detener"],
    "atascado": ["detener", "reanudar"],
    "voz": [],
    "revision": ["generar_video", "borrar"],
    "sin_cupo": ["reanudar", "detener", "borrar"],
    "detenido": ["reanudar", "borrar"],
    "interrumpido": ["reanudar", "borrar"],
    "error": ["reanudar", "borrar"],
    "en_pausa": ["reanudar", "borrar"],
    "terminado": ["duplicar", "borrar"],
}


def _hito(v: Path, puerta: int) -> bool:
    n = v.name
    que = {1: ["investigacion.md"], 2: ["guion.txt", "guion.md"], 3: ["voz/voz.wav", "voz/palabras.json"], 4: ["planos.md"],
           5: ["escena/historia.js", "escena/reparto.js"], 6: ["sonido.json", "audio/mezcla.wav"], 7: ["renders/previa.mp4"],
           8: [f"renders/{n}.mp4", "INFORME.md"]}[puerta]
    if puerta == 5 and not any((v / "escena" / "actos").glob("*.js")):
        return False
    if puerta == 7 and not any(v.glob("critica*.json")):
        return False
    return all((v / f).is_file() for f in que)


def _hito_t(v: Path, puerta: int) -> float:
    """Cuándo se pasó una puerta: el fichero más nuevo de los que la marcan."""
    n = v.name
    que = {1: ["investigacion.md"], 2: ["guion.md", "guion.txt"], 3: ["voz/palabras.json"], 4: ["planos.md"],
           5: ["escena/reparto.js"], 6: ["audio/mezcla.wav"], 7: ["renders/previa.mp4"], 8: ["INFORME.md"]}[puerta]
    return max((mtime(v / f) for f in que), default=0.0)


# ------------------------------------------------------------------------------------------------ las sesiones del CLI

class LectorSesion:
    """Lee un `sesion-N.jsonl` (el stream-json del CLI) por trozos nuevos: tokens por modelo, ayudantes (subagentes) en
    marcha, las veces que se pidió voz a Cartesia y el resultado final. Los mensajes llegan repetidos (uno por bloque de
    contenido, con el mismo uso): se cuentan una vez por id."""

    def __init__(self, ruta: Path):
        self.ruta = ruta
        self.pos = 0
        self.resto = b""
        self.ids: set[str] = set()
        self.tokens: dict[str, dict] = {}
        self.agentes: dict[str, dict] = {}         # id -> {desc, tipo, ini, fin, ultimo}
        self.tomas_voz = 0
        self.sesion_id = None
        self.resultado: dict | None = None
        self.ultimo_ts = 0.0
        self.primer_ts = 0.0
        self.modelo = None

    @staticmethod
    def _ts(e: dict) -> float:
        t = e.get("timestamp")
        if not t:
            return 0.0
        try:
            from datetime import datetime
            return datetime.fromisoformat(str(t).replace("Z", "+00:00")).timestamp()
        except ValueError:
            return 0.0

    def actualiza(self) -> None:
        try:
            tam = self.ruta.stat().st_size
        except OSError:
            return
        if tam < self.pos:                         # el fichero se rehízo
            self.__init__(self.ruta)
        if tam == self.pos:
            return
        with self.ruta.open("rb") as f:
            f.seek(self.pos)
            datos = self.resto + f.read(tam - self.pos)
            self.pos = tam
        lineas = datos.split(b"\n")
        self.resto = lineas.pop()
        for crudo in lineas:
            if not crudo.strip():
                continue
            try:
                e = json.loads(crudo)
            except ValueError:
                continue
            self._evento(e)

    def _evento(self, e: dict) -> None:
        t = e.get("type")
        ts = self._ts(e)
        if ts:
            self.ultimo_ts = max(self.ultimo_ts, ts)
            self.primer_ts = self.primer_ts or ts
        if t == "system" and e.get("subtype") == "init":
            self.sesion_id = e.get("session_id")
            self.modelo = e.get("model")
        elif t == "assistant":
            m = e.get("message") or {}
            padre = e.get("parent_tool_use_id")
            if padre and padre in self.agentes:
                self.agentes[padre]["ultimo"] = ts or self.agentes[padre]["ultimo"]
            mid = m.get("id")
            if mid and mid not in self.ids:
                self.ids.add(mid)
                u = m.get("usage") or {}
                k = self.tokens.setdefault(m.get("model") or "?", {"in": 0, "out": 0, "cr": 0, "cw": 0})
                k["in"] += u.get("input_tokens") or 0
                k["out"] += u.get("output_tokens") or 0
                k["cr"] += u.get("cache_read_input_tokens") or 0
                k["cw"] += u.get("cache_creation_input_tokens") or 0
            for c in m.get("content") or []:
                if c.get("type") == "tool_use" and c.get("name") in ("Agent", "Task"):
                    i = c.get("input") or {}
                    self.agentes[c.get("id")] = {"desc": str(i.get("description") or i.get("subagent_type") or "ayudante")[:80],
                                                 "tipo": i.get("subagent_type") or "", "ini": ts, "fin": 0.0, "ultimo": ts}
        elif t == "user":
            for c in ((e.get("message") or {}).get("content") or []):
                if not isinstance(c, dict) or c.get("type") != "tool_result":
                    continue
                tid = c.get("tool_use_id")
                if tid in self.agentes and not self.agentes[tid]["fin"]:
                    self.agentes[tid]["fin"] = ts or time.time()
                contenido = c.get("content")
                texto = contenido if isinstance(contenido, str) else " ".join(
                    x.get("text", "") for x in (contenido or []) if isinstance(x, dict))
                self.tomas_voz += texto.count("pedida a Cartesia")
        elif t == "result":
            self.resultado = {k: e.get(k) for k in ("subtype", "is_error", "total_cost_usd", "num_turns", "result")}

    def coste_api(self, precios: dict) -> float:
        """Lo que valdría a precio de API (solo como medida relativa: el coste de verdad es el cupo)."""
        total = 0.0
        for modelo, k in self.tokens.items():
            p = precios.get(modelo) or precios.get("*")
            total += (k["in"] * p[0] + k["out"] * p[1] + k["cr"] * p[2] + k["cw"] * p[3]) / 1e6
        return total

    def ayudantes(self) -> list[dict]:
        ahora = time.time()
        vivos = [a for a in self.agentes.values() if not a["fin"] and ahora - (a["ultimo"] or a["ini"] or 0) < 900]
        return [{"desc": a["desc"], "tipo": a["tipo"], "rol": AYUDANTES.get(a["tipo"], ""), "desde": a["ini"]} for a in vivos][:12]


# ------------------------------------------------------------------------------------------------ lo que hace ahora

def _corto(ruta: str) -> str:
    return ruta.replace("\\", "/").rstrip("/").split("/")[-1]


_LEE = [("investigacion", "Repasa la investigación"), ("verificacion", "Repasa la verificación de los datos"),
        ("guion", "Repasa el guion"), ("planos", "Repasa el plan de planos"), ("estado", "Repasa por dónde va"),
        ("encargo", "Lee el encargo"), ("biblia", "Repasa las reglas del formato"), ("skill", "Repasa el procedimiento"),
        ("/motor/", "Repasa cómo funciona el motor de animación"), ("/agents/", "Repasa el procedimiento"),
        ("critica", "Lee una crítica"), ("sonido", "Repasa el sonido"), ("/tool-results/", "Lee lo que ha encontrado"),
        ("/actos/", "Repasa la animación de un acto"), ("/platos/", "Repasa un decorado"), ("/piezas/", "Repasa una pieza del decorado"),
        ("palabras", "Mira dónde cae cada palabra de la voz"), ("informe", "Repasa el informe")]


def traduce(herramienta: str, arg: str) -> str | None:
    """Una línea de progreso.log en palabras de persona: lo que está haciendo, sin nombres de fichero ni de órdenes."""
    a = arg.replace("\\", "/")
    bajo = a.lower()
    h = herramienta
    if h in ("Agent", "Task"):
        return f"Pone a trabajar a un ayudante: {arg.strip()[:70]}"
    if h == "Skill":
        return "Repasa el procedimiento"
    if h == "WebSearch":
        return f"Busca en internet: {arg.strip()[:60]}" if arg.strip() else "Busca en internet"
    if h == "WebFetch":
        d = urlparse(arg.strip()).netloc.replace("www.", "")
        return f"Lee {d}" if d else "Lee una página"
    if h in ("Bash", "PowerShell"):
        if "manos.py render" in a:
            return "Renderiza la prueba en una GPU alquilada" if "--previa" in a else "Renderiza el vídeo final en una GPU alquilada"
        if "fotos.py" in a and "--comprobar" in a:
            return "Comprueba que la escena está lista para renderizar"
        reglas = [("manos.py fotos", "Saca fotos de la escena en la GPU alquilada"), ("fotos.py", "Saca fotos de la escena para mirarla"),
                  ("voz.py", "Graba la voz"), ("sonido.py musica", "Busca música"), ("sonido.py efectos", "Busca efectos de sonido"),
                  ("sonido.py", "Prepara la música y los efectos"), ("mezcla.py", "Mezcla el sonido"),
                  ("hoja.py qa", "Pasa el control de calidad"), ("hoja.py", "Saca fotos del vídeo para mirarlo"),
                  ("manos.py limpiar", "Apaga las máquinas alquiladas"), ("manos.py", "Prepara la máquina alquilada"),
                  ("node --check", "Comprueba la escena"), ("banco.mjs", "Prueba un decorado"), ("ffmpeg", "Procesa vídeo o audio"),
                  ("ffprobe", "Mide el vídeo"), ("cupo.py", "Mira cuánto uso de Claude queda"),
                  ("biblioteca.py", "Busca en la biblioteca de sonido")]
        for clave, texto in reglas:
            if clave in a:
                return texto
        if "/escena" in a:
            return "Ajusta la escena"
        limpio = re.sub(r"^(\w+=\S+\s*(&&|;)?\s*)+", "", a.strip())
        primera = re.sub(r"^(cd [^&;]+(&&|;)\s*)+", "", limpio).split()[:1]
        orden = primera[0].rsplit("/", 1)[-1] if primera else ""
        otras = {"cat": "Repasa sus notas", "head": "Repasa sus notas", "tail": "Repasa sus notas", "sed": "Repasa sus notas",
                 "ls": "Mira lo que lleva hecho", "grep": "Busca en sus notas", "wc": "Cuenta las palabras del guion",
                 "curl": "Descarga una página", "mkdir": "Prepara su carpeta", "cp": "Ordena sus ficheros", "mv": "Ordena sus ficheros",
                 "node": "Comprueba la escena", "find": "Mira lo que lleva hecho"}
        return otras.get(orden, "Hace unas comprobaciones")
    if h == "Read":
        if bajo.endswith((".jpg", ".png", ".jpeg", ".webp")):
            return "Mira las fotos de la escena"
        for clave, texto in _LEE:
            if clave in bajo:
                return texto
        return "Repasa sus notas"
    if h in ("Write", "Edit", "MultiEdit"):
        nombre = _corto(a)
        if "/platos/" in a:
            return f"Construye el decorado «{nombre.rsplit('.', 1)[0]}»"
        if "/escena/actos/" in a:
            m = re.search(r"(\d+)", nombre)
            return f"Anima el acto {m.group(1)}" if m else "Anima un acto"
        if "/escena/piezas/" in a:
            return "Dibuja una pieza nueva del decorado"
        textos = {"guion.txt": "Escribe el guion", "guion.md": "Apunta las decisiones del guion",
                  "investigacion.md": "Escribe la investigación", "verificacion.md": "Verifica los datos del guion",
                  "planos.md": "Escribe el plan de planos", "sonido.json": "Coloca la música y los efectos",
                  "INFORME.md": "Escribe el informe", "ESTADO.md": "Apunta por dónde va",
                  "descripcion.txt": "Escribe el título y la descripción",
                  "reparto.js": "Prepara a los personajes", "historia.js": "Une los actos en la historia"}
        if nombre.startswith("critica"):
            return "Escribe una crítica"
        return textos.get(nombre, "Ajusta la escena" if "/escena/" in a else "Escribe sus notas")
    if h in ("Grep", "Glob"):
        return "Busca en sus notas"
    return None


_LINEA = re.compile(r"^(\d\d):(\d\d):(\d\d) (\s*└ )?(.*)$")
_HERR = re.compile(r"^\[(\w+)\]\s?(.*)$")
_CAB = re.compile(r"^===== sesión (\d+) · (\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)")


def _sin_marcas(texto: str, tope: int) -> str:
    """Lo que dice quien dirige, para leerlo en el panel: sin el markdown en crudo (**negrita**, `código`) y, si viene
    cortado (los registros viejos se cortaban a 260 letras sin avisar), con «…» al final."""
    corto = len(texto) == 260 and not texto.endswith(("…", ".", "!", "?", ")", "»"))
    t = re.sub(r"\s{2,}", " ", re.sub(r"\*\*|__|`", "", texto)).strip()
    if corto:
        t = t.rsplit(" ", 1)[0]  # la última palabra venía partida
    if len(t) > tope:
        t, corto = t[:tope].rsplit(" ", 1)[0], True
    return t.rstrip(" ,;:·-") + "…" if corto and not t.endswith("…") else t


_PROG: dict[str, tuple] = {}


def lee_progreso(v: Path) -> dict:
    """progreso.log entero: cuándo empezó y acabó cada sesión (los tramos trabajados), lo último que hizo, lo último que
    dijo quien dirige, cuándo se lanzó cada render y la actividad con su hora de verdad (en segundos desde 1970: la pantalla
    la enseña en la hora de quien mira, no en la del servidor). Se relee solo cuando el fichero cambia."""
    ruta = v / "progreso.log"
    try:
        st = ruta.stat()
        firma = (st.st_size, st.st_mtime_ns)
    except OSError:
        firma = None
    c = _PROG.get(str(ruta))
    if c and c[0] == firma:
        return c[1]
    salida = _lee_progreso(ruta) if firma else _progreso_vacio()
    _PROG[str(ruta)] = (firma, salida)
    return salida


def _progreso_vacio() -> dict:
    return {"sesion": None, "inicio": 0.0, "ahora": None, "dice": None, "herramienta": None, "registro": [], "tramos": [],
            "render_previa": 0.0, "render_final": 0.0}


def _lee_progreso(ruta: Path) -> dict:
    from datetime import datetime, timedelta
    salida = _progreso_vacio()
    try:
        texto = ruta.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return salida
    previo, tramo, registro = None, None, []
    for linea in texto.splitlines():
        m = _CAB.match(linea)
        if m:
            try:
                previo = datetime.fromisoformat(f"{m.group(2)} {m.group(3)}")
            except ValueError:
                previo = None
            if previo:
                salida["sesion"], salida["inicio"] = int(m.group(1)), previo.timestamp()
                tramo = [previo.timestamp(), previo.timestamp()]
                salida["tramos"].append(tramo)
                if registro:
                    registro.append({"ts": previo.timestamp(), "texto": "Sigue donde lo dejó", "ayudante": False, "tipo": "fin"})
            salida["ahora"] = salida["herramienta"] = None
            continue
        m = _LINEA.match(linea)
        if not m:
            continue
        ts = 0.0
        sub, resto = bool(m.group(4)), m.group(5).strip()
        # La espera por un límite de Claude (la apunta fabrica.py entre dos sesiones): el tramo trabajado acaba donde empieza
        # la espera, y la vuelta no lo alarga. Sin esto, la hora y media parada del primer vídeo que esperó de verdad
        # (21-11-2026) contó como trabajo de la parte en la que cayó, y con ella se estiman los vídeos siguientes.
        espera, vuelta = resto.startswith("⏸"), resto.startswith("▶")
        if previo:
            t = previo.replace(hour=int(m.group(1)), minute=int(m.group(2)), second=int(m.group(3)))
            if t < previo - timedelta(hours=1):              # pasó la medianoche
                t += timedelta(days=1)
            previo, ts = t, t.timestamp()
            if tramo and not vuelta:
                tramo[1] = ts
        if espera or vuelta:
            if espera:
                tramo = None
            registro.append({"ts": ts, "texto": ("En espera: " + _sin_marcas(resto.split(":", 1)[-1].split(". Sigue solo")[0].strip(), 200))
                             if espera else "Claude ha vuelto: sigue donde lo dejó", "ayudante": False, "tipo": "fin"})
            salida["ahora"] = salida["herramienta"] = None
            continue
        mh = _HERR.match(resto)
        if mh:
            if "manos.py render" in mh.group(2):
                k = "render_previa" if "--previa" in mh.group(2) else "render_final"
                salida[k] = salida[k] or ts
            frase = traduce(mh.group(1), mh.group(2))
            if frase:
                if not (registro and registro[-1]["texto"] == frase and registro[-1]["ayudante"] == sub):   # sin repetir la misma línea
                    registro.append({"ts": ts, "texto": frase, "ayudante": sub, "tipo": "accion"})
                salida["ahora"] = frase
                salida["herramienta"] = mh.group(1) + " " + mh.group(2)[:200]
        elif resto.startswith("== fin"):
            registro.append({"ts": ts, "texto": "Ha terminado su turno", "ayudante": False, "tipo": "fin"})
        elif resto.startswith("⚠"):
            continue
        elif resto and not sub:
            registro.append({"ts": ts, "texto": _sin_marcas(resto, 400), "ayudante": False, "tipo": "dice"})
            salida["dice"] = _sin_marcas(resto, 300)
    salida["registro"] = registro[-400:]
    return salida


def trabajado(tramos: list, a: float, b: float) -> float:
    """Los segundos trabajados entre dos momentos: lo que cae dentro de alguna sesión (lo parado no cuenta)."""
    return sum(max(0.0, min(b, fin) - max(a, ini)) for ini, fin in tramos)


def arbol_ocupado(pid) -> bool:
    """¿Tiene el vídeo una orden larga en marcha (fotos, una comprobación, un render)? En Linux se ve en sus procesos: algo
    más que el orquestador y el CLI. Sirve para no dar por parado a quien lleva un rato con una sola orden."""
    try:
        pid = int(pid)
        padres = {}
        for p in Path("/proc").iterdir():
            if p.name.isdigit():
                try:
                    padres[int(p.name)] = int((p / "stat").read_text().rsplit(") ", 1)[1].split()[1])
                except (OSError, ValueError, IndexError):
                    pass
    except (TypeError, ValueError, OSError):
        return False
    hijos = 0
    for q in padres:
        x, saltos = q, 0
        while x in padres and x != pid and saltos < 12:
            x, saltos = padres[x], saltos + 1
        if x == pid and q != pid:
            hijos += 1
    return hijos > 1


# ------------------------------------------------------------------------------------------------ el estado

# lo que dice el CLI al cerrar frente a la cuenta por tokens (20-11-2026; Opus: 0,72 en el PC y 0,92 en la VPS)
CALIB_DEFECTO = {"fable": 1.73, "opus": 0.85}


def _familia(modelo) -> str:
    return "fable" if "fable" in str(modelo or "").lower() else "opus"


def _calib(calib: dict, modelo) -> float:
    """Sin sesiones cerradas con que medirla (una máquina recién instalada), la de defecto: con 1,0 un vídeo de Opus a medias
    salía un 40 % más caro de lo que era (20-11-2026: decía 3,5 puntos del semanal cuando la cuenta entera había subido 3)."""
    return calib.get(modelo or "?") or CALIB_DEFECTO[_familia(modelo)]


def _mediana(x: list) -> float:
    x = sorted(x)
    return x[len(x) // 2] if x else 1.0


try:
    import fotos as _fotos
    _SIN_TARJETA = bool(_fotos.sin_tarjeta())
except Exception:
    _SIN_TARJETA = False


def _ritmo_fotos() -> float:
    """Cuánto más tardan aquí las partes con fotos, antes de tener vídeos medidos: nada con tarjeta; con las fotos en la
    máquina de guardia (sin tarjeta y con clave de vast.ai), un poco (la máquina tarda un par de minutos en estar);
    pintando con el procesador, el doble."""
    if not _SIN_TARJETA:
        return 1.0
    try:
        import claves
        if os.environ.get("FOTOS_EN_GPU", "1").strip() != "0" and claves.clave("VAST_API_KEY", obligatoria=False):
            return RITMO_CON_GUARDIA
    except Exception:
        pass
    return RITMO_SIN_TARJETA


def _precios() -> dict:
    # $/millón (entrada, salida, caché leída, caché escrita): solo para repartir; el cupo real lo da la cuenta
    return {"*": (5.0, 25.0, 0.5, 6.25)}


class Estados:
    def __init__(self, trabajos=None, costes=None):
        self.trabajos = trabajos                    # trabajos.Trabajos (inyectado)
        self.costes = costes                        # costes.Costes (inyectado)
        self._lectores: dict[str, LectorSesion] = {}
        self._cerrojo = threading.RLock()
        self._ritmo_cache = (0.0, {})
        self._calib = (0.0, {})
        self._marcas_c: dict[str, dict] = {}

    # -- sesiones --
    def lector(self, ruta: Path) -> LectorSesion:
        with self._cerrojo:
            k = str(ruta)
            if k not in self._lectores:
                self._lectores[k] = LectorSesion(ruta)
            lec = self._lectores[k]
            lec.actualiza()
            return lec

    def filas_de(self, v: Path) -> list[dict]:
        """Las filas de sesiones.jsonl con lo que gastó cada sesión de verdad. Una sesión que retoma la conversación de otra
        (`claude --resume`: al reanudar un vídeo, o cuando acaba su turno sin terminar) dice al cerrar lo acumulado en toda la
        conversación, no lo suyo: sumadas tal cual, un vídeo reanudado salía por el doble (20-11-2026: 3,63 $ en vez de 1,92).
        Aquí a cada una se le quita lo que ya llevaba la conversación (las cerradas antes, y las que se cortaron sin fila,
        por sus tokens). Las filas nuevas ya lo traen hecho (`coste_api_acumulado`, que escribe fabrica.py)."""
        filas = lineas_json(v / "sesiones.jsonl")
        if not any(f.get("coste_api_usd") for f in filas):
            return filas
        por_n = {int(f.get("sesion") or 0): i for i, f in enumerate(filas)}
        lectores = {int(re.sub(r"\D", "", p.stem) or 0): self.lector(p) for p in v.glob("sesion-*.jsonl")}
        llevaba: dict[str, float] = {}                 # conversación → lo que el CLI lleva contado de ella
        calib = None
        for n in sorted(set(por_n) | set(lectores)):
            lec = lectores.get(n)
            sid = lec.sesion_id if lec else None
            if n in por_n:
                fila = filas[por_n[n]]
                c = float(fila.get("coste_api_usd") or 0)
                if fila.get("coste_api_acumulado") is not None:                # fila nueva: lo suyo ya está aparte
                    if sid:
                        llevaba[sid] = max(llevaba.get(sid, 0.0), float(fila["coste_api_acumulado"] or 0))
                elif c and sid:
                    antes = llevaba.get(sid, 0.0)
                    if antes > 0 and c >= antes * 0.98:
                        filas[por_n[n]] = {**fila, "coste_api_usd": max(0.0, c - antes), "coste_api_acumulado": c}
                    llevaba[sid] = max(antes, c)
            elif lec and sid:                                                  # cortada sin fila: la conversación la lleva contada
                calib = self.calibracion() if calib is None else calib
                llevaba[sid] = llevaba.get(sid, 0.0) + lec.coste_api(_precios()) * _calib(calib, lec.modelo)
        return filas

    def calibracion(self) -> dict:
        """Por modelo, cuánto se queda corta o se pasa la cuenta por tokens frente a lo que dice el CLI al cerrar cada sesión
        (medido el 20-11-2026: Fable x1,73, Opus x0,72). Sirve para las sesiones que no llegaron a cerrar."""
        t, c = self._calib
        if c and time.time() - t < 600:
            return c
        sumas: dict[str, list[float]] = {}
        for v in VIDEOS.iterdir() if VIDEOS.is_dir() else []:
            filas = {int(x.get("sesion") or 0): x for x in lineas_json(v / "sesiones.jsonl")}
            vistas: set = set()
            for fch in sorted(v.glob("sesion-*.jsonl"), key=lambda p: int(re.sub(r"\D", "", p.stem) or 0)):
                fila = filas.get(int(re.sub(r"\D", "", fch.stem) or 0))
                lec = self.lector(fch)
                # solo las sesiones que empiezan su conversación: una que retoma otra dice lo acumulado, y no mide nada
                retoma = lec.sesion_id in vistas
                if lec.sesion_id:
                    vistas.add(lec.sesion_id)
                if not fila or not fila.get("coste_api_usd") or retoma:
                    continue
                par = sumas.setdefault(lec.modelo or "?", [0.0, 0.0])
                par[0] += float(fila["coste_api_usd"])
                par[1] += lec.coste_api(_precios())
        c = {m: cli / est for m, (cli, est) in sumas.items() if est > 1}
        self._calib = (time.time(), c)
        return c

    def api_por_cuenta(self) -> dict:
        """{(cuenta, cupo): dólares de API} de TODAS las sesiones, también las que no llegaron a cerrar (por sus tokens,
        calibrados), con la cuenta de su marca de cupo al empezar. Para medir cuánto vale cada dólar de API en el cupo."""
        t, c = getattr(self, "_api_cuenta", (0.0, {}))
        if c and time.time() - t < 600:
            return c
        inicios = {}
        try:
            import cupo
            for m in lineas_json(cupo.LIBRO):
                mm = re.match(r"^(.+) · sesión (\d+) · empieza$", str(m.get("nota") or ""))
                if mm:
                    inicios[(mm.group(1), int(mm.group(2)))] = m.get("cuenta")
        except Exception:
            pass
        calib = self.calibracion()
        c = {}
        for v in VIDEOS.iterdir() if VIDEOS.is_dir() else []:
            if not (v / "encargo.json").is_file():
                continue
            modelo = (lee_json(v / "encargo.json", {}) or {}).get("modelo") or "claude-fable-5-2"
            filas = {int(x.get("sesion") or 0): x for x in self.filas_de(v)}
            for n, fila in filas.items():
                k = ("fable" if "fable" in str(fila.get("modelo") or modelo).lower() else "semanal")
                c[(fila.get("cuenta"), k)] = c.get((fila.get("cuenta"), k), 0.0) + float(fila.get("coste_api_usd") or 0)
            for fch in v.glob("sesion-*.jsonl"):
                n = int(re.sub(r"\D", "", fch.stem) or 0)
                if n in filas or (v.name, n) not in inicios:
                    continue
                lec = self.lector(fch)
                k = "fable" if "fable" in str(lec.modelo or modelo).lower() else "semanal"
                clave = (inicios[(v.name, n)], k)
                c[clave] = c.get(clave, 0.0) + lec.coste_api(_precios()) * _calib(calib, lec.modelo)
        self._api_cuenta = (time.time(), c)
        return c

    def sesiones(self, v: Path) -> dict:
        """Todas las sesiones de un vídeo: filas cerradas de sesiones.jsonl y la abierta, si la hay."""
        filas = self.filas_de(v)
        ficheros = sorted(v.glob("sesion-*.jsonl"), key=lambda p: int(re.sub(r"\D", "", p.stem) or 0))
        lectores = [self.lector(f) for f in ficheros]
        cerradas = {int(f.get("sesion") or 0) for f in filas}
        abierta = None
        if ficheros:
            n = int(re.sub(r"\D", "", ficheros[-1].stem) or 0)
            if n not in cerradas:
                abierta = n
        # lo que consumieron las sesiones sin fila en sesiones.jsonl (la abierta y las que se cortaron o se pararon): el
        # reparto de cupo.py no las ve, así que se cuentan por sus tokens
        calib = self.calibracion() if any(int(re.sub(r"\D", "", f.stem) or 0) not in cerradas for f in ficheros) else {}
        sin_fila = sum(l.coste_api(_precios()) * _calib(calib, l.modelo) for f, l in zip(ficheros, lectores)
                       if int(re.sub(r"\D", "", f.stem) or 0) not in cerradas)
        # los ayudantes de todas las sesiones, con cuándo salieron y cuándo volvieron; los de una sesión que se cortó
        # no volvieron nunca: acabaron cuando acabó ella
        agentes = []
        for i, l in enumerate(lectores):
            viva = abierta is not None and i == len(lectores) - 1
            for a in l.agentes.values():
                fin = a["fin"] or (0.0 if viva else (l.ultimo_ts or a["ultimo"] or a["ini"]))
                agentes.append({"tipo": a["tipo"], "desc": a["desc"], "ini": a["ini"], "fin": fin})
        return {"filas": filas, "lectores": lectores, "abierta": abierta, "agentes": agentes,
                "tomas_voz": sum(l.tomas_voz for l in lectores),
                "api_viva": sin_fila,
                "ayudantes": lectores[-1].ayudantes() if abierta and lectores else [],
                "sesion_id": lectores[-1].sesion_id if lectores else None,
                "minutos": sum(float(f.get("minutos") or 0) for f in filas) + sum(
                    max(0.0, l.ultimo_ts - l.primer_ts) / 60 for f, l in zip(ficheros, lectores)
                    if int(re.sub(r"\D", "", f.stem) or 0) not in cerradas and int(re.sub(r"\D", "", f.stem) or 0) != abierta)}

    # -- el ritmo de esta máquina (lo que tardaron aquí los vídeos terminados, frente a lo medido) --
    def ritmos(self, modelo: str) -> dict:
        """{ia, fotos, gpu}: por cuánto hay que multiplicar aquí los minutos medidos de cada clase de parte. Sale de los
        vídeos terminados en esta máquina con ese modelo (la mediana de los cinco últimos); sin ninguno, 1, y en una
        máquina sin tarjeta las partes con fotos, RITMO_SIN_TARJETA."""
        t, cache = self._ritmo_cache
        if time.time() - t > 300:
            vistos: dict = {}
            for f in PROGRESO.glob("*.json"):
                d = lee_json(f, {}) or {}
                dur = d.get("duraciones") or {}
                if not dur or not d.get("modelo"):
                    continue
                fam = _familia(d["modelo"])
                sumas: dict = {}
                for clave, _, _, m_opus, m_fable, grupo, _ in PARTES:
                    real, base = dur.get(clave), (m_fable if fam == "fable" else m_opus)
                    if real and 0.2 * base < real < 8 * base:
                        par = sumas.setdefault(grupo, [0.0, 0.0])
                        par[0] += real
                        par[1] += base
                for grupo, (real, base) in sumas.items():
                    vistos.setdefault((fam, grupo), []).append((d.get("fin") or 0, real / base))
            cache = {k: _mediana([r for _, r in sorted(x)[-5:]]) for k, x in vistos.items()}
            self._ritmo_cache = (time.time(), cache)
        fam = _familia(modelo)
        base = {"ia": 1.0, "gpu": 1.0, "fotos": _ritmo_fotos()}
        return {g: min(6.0, max(0.5, cache.get((fam, g), x))) for g, x in base.items()}

    def tiempos(self) -> dict:
        """Lo que suele tardar aquí un vídeo entero y su guion con cada modelo, en minutos: para decirlo antes de lanzarlo."""
        salida = {}
        for modelo in MODELOS:
            r, fam = self.ritmos(modelo), _familia(modelo)
            m = lambda x: (x[4] if fam == "fable" else x[3]) * r[x[5]]
            salida[modelo] = {"video": round(sum(m(x) for x in PARTES)), "guion": round(sum(m(x) for x in PARTES if x[6] <= 3))}
        return salida

    def _marcas(self, n: str) -> dict:
        with self._cerrojo:
            if n not in self._marcas_c:
                self._marcas_c[n] = lee_json(PROGRESO / f"{n}.json", {}) or {}
            return self._marcas_c[n]

    # -- un vídeo --
    def lista(self) -> list[dict]:
        if not VIDEOS.is_dir():
            return []
        salida = []
        for v in VIDEOS.iterdir():
            if v.is_dir() and (v / "encargo.json").is_file():
                try:
                    salida.append(self.resumen(v))
                except Exception as e:                       # un vídeo roto no tumba el panel
                    salida.append({"nombre": v.name, "titulo": v.name, "estado": "error", "estado_txt": "No se puede leer",
                                   "tono": "err", "error": str(e)[:200], "creado": mtime(v), "acciones": ["borrar"]})
        salida.sort(key=lambda x: (x.get("orden", 9), -(x.get("actividad") or x.get("creado") or 0)))
        return salida

    def resumen(self, v: Path) -> dict:
        e = lee_json(v / "encargo.json", {}) or {}
        n = v.name
        trabajo = self.trabajos.de(n) if self.trabajos else {}
        ses = self.sesiones(v)
        prog = lee_progreso(v)
        hitos = {p: _hito(v, p) for p in range(1, 9)}
        ahora = time.time()
        modelo = e.get("modelo") or "claude-fable-5-2"
        t_log = max(mtime(v / "progreso.log"), mtime(v / "orquestador.log"))
        edad_log = ahora - t_log if t_log else 1e9
        pid_vivo = bool(trabajo.get("pid_vivo"))
        # una sola orden larga (fotos, una comprobación, un render) no escribe nada mientras dura: no está parado
        ocupado = pid_vivo and edad_log > 120 and arbol_ocupado(trabajo.get("pid"))
        # en espera de que vuelva el uso de Claude: lo deja apuntado `fabrica.py` (por qué y hasta cuándo) mientras espera
        espera = lee_json(v / "espera.json", None)
        espera = espera if isinstance(espera, dict) and espera.get("hasta") else None
        estado = self._estado(v, e, trabajo, ses, prog, hitos, edad_log, pid_vivo, ocupado, espera)
        if estado != "sin_cupo":
            espera = None
        corriendo = estado in ("trabajando", "atascado")

        # pasos y porcentaje
        pr = self._progreso(v, ses, prog, corriendo, modelo, trabajo, estado)
        texto, tono = TONOS.get(estado, (estado, "idle"))
        pedido = trabajo.get("feedback") if estado in ("trabajando", "atascado", "en_cola") else None
        if estado == "trabajando" and pedido:
            texto = "Aplicando tu cambio"
        elif estado == "trabajando" and pr["paso_txt"]:
            texto = pr["paso_txt"]
        guion = (v / "guion.txt")
        gancho = ""
        if guion.is_file():
            t = guion.read_text(encoding="utf-8", errors="replace").strip()
            m = re.match(r"(.+?[.!?])(\s|$)", t, re.S)
            gancho = (m.group(1) if m else t[:140]).strip()
        titulo = gancho or e.get("idea") or e.get("nicho") or n
        voz = lee_json(v / "voz" / "voz.json", {}) or {}
        import ia as _ia
        por_mod: dict[str, dict] = {}
        for f in ses.get("filas") or []:
            mf = str(f.get("modelo") or modelo)
            d_m = por_mod.setdefault(mf, {"modelo": mf, "nombre": _ia.nombre_modelo(mf), "sesiones": 0, "minutos": 0.0, "ok": 0, "errores": 0})
            d_m["sesiones"] += 1
            d_m["minutos"] = round(d_m["minutos"] + float(f.get("minutos") or 0), 1)
            if f.get("error"):
                d_m["errores"] += 1
            else:
                d_m["ok"] += 1
        for prev in (e.get("modelos_previos") or []):
            mp = str((prev or {}).get("modelo") or "")
            if mp and mp not in por_mod:
                por_mod[mp] = {"modelo": mp, "nombre": _ia.nombre_modelo(mp), "sesiones": 0, "minutos": 0.0, "ok": 0, "errores": 0}
        if modelo and modelo not in por_mod:
            por_mod[modelo] = {"modelo": modelo, "nombre": _ia.nombre_modelo(modelo), "sesiones": 1 if corriendo else 0,
                               "minutos": round(pr["minutos"] or ses["minutos"], 1) if corriendo else 0.0, "ok": 0, "errores": 0}
        elif modelo in por_mod and corriendo and ses.get("abierta"):
            # sumar minutos de la sesión abierta al modelo actual
            cerrados = sum(x["minutos"] for x in por_mod.values())
            abierta_min = max(0.0, round((pr["minutos"] or ses["minutos"]) - cerrados, 1))
            if abierta_min > 0:
                por_mod[modelo]["minutos"] = round(por_mod[modelo]["minutos"] + abierta_min, 1)
        modelos_usados = [{**x, "actual": x["modelo"] == modelo} for x in por_mod.values()]
        vm = str(voz.get("modelo") or "")
        voz_motor = (f"ElevenLabs · {voz.get('voz')}" if vm.startswith("elevenlabs")
                     else (("Edge Neural · " + str(voz.get("voz") or "")) if vm == "edge-neural-gratis"
                           else (f"Cartesia · {voz.get('voz')}" if voz.get("voz") else None)))
        t_ren = v / "renders" / "manos-render" / "tiempos.txt"
        t_pre = v / "renders" / "manos-previa" / "tiempos.txt"
        render_motor = None
        for tf in (t_ren, t_pre):
            if tf.is_file():
                txt_tf = tf.read_text(encoding="utf-8", errors="replace")
                render_motor = "GPU local Apple Silicon" if "GPU local" in txt_tf else "Vast.ai GPU"
                break
        if not render_motor and (v / "renders" / f"{n}.mp4").is_file():
            render_motor = "GPU local Apple Silicon"
        info = {
            "nombre": n, "titulo": titulo[:160], "idea": e.get("idea") or "", "fuente": e.get("fuente_url") or "",
            "nicho": e.get("nicho") or "", "idioma": e.get("idioma") or "", "idioma_txt": (IDIOMAS.get(e.get("idioma")) or {}).get("corto", ""),
            "bandera": (IDIOMAS.get(e.get("idioma")) or {}).get("bandera", ""),
            "modelo": modelo, "modelo_txt": _ia.nombre_modelo(modelo),
            "modelos_usados": modelos_usados, "voz_motor": voz_motor, "render_motor": render_motor,
            "creado": _creado(e, v), "estado": estado, "estado_txt": texto, "tono": tono, "acciones": ACCIONES.get(estado, []),
            "pct": pr["pct"], "eta_min": pr["eta"], "eta_total_min": pr["eta_total"],
            "tiempo_produccion_min": round(pr["minutos"], 1) if prog.get("tramos") or corriendo else (ses["minutos"] or (0 if estado == "borrador" else None)),
            "paso": pr["paso"], "paso_txt": pr["paso_txt"], "fase_desc": pr["parte_txt"],
            "pasos": pr["pasos"], "revisa": trabajo.get("modo") == "guion" or estado == "revision", "ocupado": bool(ocupado),
            "ahora": prog["ahora"] if corriendo or estado == "voz" else None, "dice": prog["dice"],
            "hace": round(edad_log) if t_log else None, "ayudantes": ses["ayudantes"] if corriendo else [],
            "minutos": round(pr["minutos"] or ses["minutos"], 1),
            "duracion": voz.get("duracion") and round(float(voz["duracion"]) + 0.35, 1), "palabras": voz.get("palabras"),
            "motivo": trabajo.get("motivo") or (espera or {}).get("motivo") or self._motivo(v, ses, estado),
            "espera": {k: espera.get(k) for k in ("hasta", "tipo", "motivo", "hora_sabida")} if espera else None,
            "hasta": trabajo.get("hasta"),
            "origen": trabajo.get("origen") or ("panel" if trabajo else "fuera"),
            "actividad": t_log or mtime(v / "encargo.json"),
            "orden": {"trabajando": 0, "atascado": 0, "voz": 0, "revision": 1, "en_cola": 2, "sin_cupo": 2, "error": 3,
                      "interrumpido": 3}.get(estado, 5),
            "miniatura": _miniatura(v, hitos),
            "hitos": [p for p, ok in hitos.items() if ok],
            "feedback": {"activo": bool(pedido), "texto": (pedido or {}).get("texto"), "historial": trabajo.get("feedbacks") or []},
        }
        if self.costes:
            info["coste"] = self.costes.de_video(n, e, ses, v)
            # con una máquina alquilada trabajando para este vídeo, eso es lo que está haciendo (la orden que la lanzó puede
            # venir detrás de otras en la misma línea del registro, y entonces no se sabe por el registro)
            viva = self.costes.vivas().get(n) if corriendo else None
            if viva:
                # (la de guardia, la que pinta las fotos, está alquilada todo el rato: esa no dice qué hace ahora)
                info["ahora"] = {"previa": "Renderiza la prueba en una GPU alquilada",
                                 "render": "Renderiza el vídeo final en una GPU alquilada"}.get(viva.get("tipo"), info["ahora"])
        return info

    @staticmethod
    def _motivo(v: Path, ses: dict, estado: str) -> str | None:
        if estado not in ("error", "sin_cupo", "interrumpido"):
            return None
        filas = ses["filas"]
        if estado == "interrumpido":
            return "Se cortó. Al reanudar sigue donde iba."
        if filas:
            r = str(filas[-1].get("resultado") or "")
            if SIN_CUPO.search(r):
                return "Sin cupo de Claude: sigue al reiniciarse." if "tope" not in r else "Paró en tu tope de cupo."
            return r[:300] or None
        t = cola(v / "orquestador.log", 4000)
        m = re.findall(r"(✗ .*|Error.*|Traceback.*)", t)
        return m[-1][:300] if m else None

    def _estado(self, v, e, trabajo, ses, prog, hitos, edad_log, pid_vivo, ocupado=False, espera=None) -> str:
        te = trabajo.get("estado")
        if te == "voz":
            return "voz"
        if te == "en_cola":
            return "en_cola"
        abierta = ses["abierta"] is not None
        # Si lo lanzó el panel, se sabe su proceso: trabaja si y solo si sigue vivo. Si se lanzó desde fuera (una consola),
        # no hay proceso que mirar y se deduce del registro: una sesión abierta que escribe hace poco está trabajando.
        conocido = bool(trabajo.get("lanzado"))
        herr = prog.get("herramienta") or ""
        umbral = 45 * 60 if (ocupado or "render" in herr or "manos.py" in herr) else 15 * 60
        if pid_vivo:
            if espera:
                return "sin_cupo"                  # sigue vivo, pero esperando a que vuelva el uso de Claude: no está atascado
            return "atascado" if edad_log >= umbral else "trabajando"
        if not conocido and abierta and edad_log < 45 * 60:
            return "atascado" if edad_log >= umbral else "trabajando"
        if hitos[8]:
            return "terminado"
        if te == "detenido":
            return "detenido"
        if espera and not hitos[3 if trabajo.get("hasta") == 3 else 8]:
            return "sin_cupo"                      # quien esperaba ya no está (se reinició el servidor): lo relanza el panel
        filas = ses["filas"]
        ultimo = filas[-1] if filas else {}
        if ultimo and (SIN_CUPO.search(str(ultimo.get("resultado") or "")) or
                       re.search(r"no se lanza con ella|tope de cupo", cola(v / "orquestador.log", 3000))):
            if not hitos[3 if trabajo.get("hasta") == 3 else 8]:
                return "sin_cupo"
        if abierta:
            return "interrumpido"
        if ultimo.get("error"):
            return "error"
        if hitos[3] and not hitos[4] and not (v / "planos.md").exists():
            return "revision"
        if not filas and not (v / "progreso.log").exists():
            return "borrador"
        return "en_pausa"

    def _cuando(self, v: Path, ses: dict, prog: dict) -> dict:
        """Cuándo acabó cada parte, visto ahora mismo en el disco y en los ayudantes (0 si aún no)."""
        n = v.name
        ag = ses.get("agentes") or []
        de = lambda tipo: [a for a in ag if a["tipo"] == tipo]
        f = lambda rel: mtime(v / rel) if (v / rel).is_file() else 0.0
        primero = lambda lista: min((a["ini"] for a in lista if a["ini"]), default=0.0)
        todos = lambda lista: max(a["fin"] for a in lista) if lista and all(a["fin"] for a in lista) else 0.0
        verif, cons, mont, crit = de("verificador"), de("constructor-plato"), de("montador-acto"), de("critico")
        t = {"investigacion": f("investigacion.md")}
        guion = f("guion.txt")
        t["guion"] = min(x for x in (guion, primero(verif)) if x) if guion else 0.0     # el guion se retoca después de verificarlo
        t["verificacion"] = (todos(verif) or f("verificacion.md")) if guion else 0.0
        t["voz"] = max(f("voz/palabras.json"), f("voz/voz.wav")) if f("voz/voz.wav") and f("voz/palabras.json") else 0.0
        planos = f("planos.md")
        t["planos"] = min(x for x in (planos, primero(cons)) if x) if planos else 0.0   # y el plan, al volver los platós
        previa, lanzada = f("renders/previa.mp4"), prog.get("render_previa") or 0.0
        t["platos"] = todos(cons) or primero(mont)
        corte = lanzada or previa or 9e18                    # los montadores de después de la prueba son arreglos
        t["actos"] = todos([a for a in mont if (a["ini"] or 0) < corte])
        t["repaso"] = lanzada or previa
        t["previa"] = previa
        cr = sorted(mtime(c) for c in v.glob("critica*.json"))
        t["criticas"] = cr[2] if len(cr) >= 3 else (todos(crit) if cr else 0.0)
        render = f("renders/render.mp4")
        t["arreglos"] = (prog.get("render_final") or 0.0) or (render if previa and render > previa else 0.0)
        master = f(f"renders/{n}.mp4")              # el informe puede existir desde antes (se va escribiendo): cuenta el último
        t["final"] = max(master, f("INFORME.md")) if master and f("INFORME.md") else 0.0
        return t

    @staticmethod
    def _fraccion(v: Path, clave: str, ses: dict) -> float | None:
        """Lo que se puede contar de la parte en curso, de 0 a 1: los ayudantes que ya han vuelto, las críticas escritas."""
        ag = ses.get("agentes") or []
        tipo = {"platos": "constructor-plato", "actos": "montador-acto"}.get(clave)
        if tipo:
            mios = [a for a in ag if a["tipo"] == tipo]
            return sum(1 for a in mios if a["fin"]) / len(mios) if mios else None
        if clave == "criticas":
            return min(1.0, len(list(v.glob("critica*.json"))) / 3)
        return None

    def _progreso(self, v: Path, ses: dict, prog: dict, corriendo: bool, modelo: str, trabajo: dict, estado: str = "") -> dict:
        ahora = time.time()
        n, fam = v.name, _familia(modelo)
        marcas = self._marcas(n)
        guardadas = dict(marcas.get("hecha") or {})
        primera = "hecha" not in marcas                          # la primera vez que el panel mira este vídeo
        cambio = False
        for clave, t in self._cuando(v, ses, prog).items():       # la primera vez que se ve hecha, se apunta y ya no se mueve
            if t and clave not in guardadas:
                guardadas[clave] = t
                cambio = True
        if primera:                                              # las que ya estaban hechas entonces: esas no las vio hacerse
            marcas["sembradas"] = len(guardadas)
            cambio = True
        if cambio:
            marcas["hecha"] = dict(guardadas)
        # aplicando un cambio pedido (Feedback), los arreglos y el vídeo final vuelven a estar por hacer hasta que haya render
        # y máster nuevos; lo apuntado del vídeo original no se toca
        pedido = float((trabajo.get("feedback") or {}).get("ts") or 0) if estado in ("trabajando", "atascado", "en_cola") else 0.0
        if pedido:
            guardadas = dict(guardadas)
            r, mst = mtime(v / "renders" / "render.mp4"), mtime(v / "renders" / f"{n}.mp4")
            guardadas["arreglos"] = r if r > pedido else 0.0
            guardadas["final"] = mst if mst > pedido else 0.0
        # lo de detrás hecho da por hecho lo de delante (con su hora), y ninguna parte acaba antes que la anterior: si un dato
        # sale raro (una hora demasiado temprana), se queda sin duración él, no se la quita a las de delante
        tiempos, sig = {}, 0.0
        for parte in reversed(PARTES):
            t = guardadas.get(parte[0]) or 0.0
            tiempos[parte[0]] = t or sig
            sig = t or sig
        ant = 0.0
        for parte in PARTES:
            if tiempos[parte[0]]:
                tiempos[parte[0]] = ant = max(tiempos[parte[0]], ant)
        tramos = [list(x) for x in prog.get("tramos") or []]
        if corriendo and tramos:
            tramos[-1][1] = ahora
        elif corriendo:
            tramos = [[trabajo.get("lanzado") or ahora, ahora]]
        t0 = tramos[0][0] if tramos else _creado(lee_json(v / "encargo.json", {}) or {}, v)

        base = lambda parte: float(parte[4] if fam == "fable" else parte[3])
        dur, previo, actual = {}, t0, None                       # minutos reales de cada parte hecha
        for parte in PARTES:
            t = tiempos[parte[0]]
            if t:
                dur[parte[0]] = trabajado(tramos, previo, t) / 60
                previo = max(previo, t)
            elif actual is None:
                actual = parte
        ritmo = self.ritmos(modelo)
        # cómo le están yendo a este vídeo las partes con fotos manda sobre la media de la máquina
        con_fotos = [(dur[x[0]], base(x)) for x in PARTES if x[5] == "fotos" and dur.get(x[0], 0) > 0.5]
        if sum(b for _, b in con_fotos) >= 8:
            propio = sum(d for d, _ in con_fotos) / sum(b for _, b in con_fotos)
            ritmo["fotos"] = min(6.0, max(0.5, 0.7 * propio + 0.3 * ritmo["fotos"]))
        esperado = {x[0]: base(x) * ritmo[x[5]] for x in PARTES}
        peso = {c: (d if tramos else esperado[c]) for c, d in dur.items()}

        hasta = 3 if estado == "revision" else int(trabajo.get("hasta") or 8)
        llevo = queda = 0.0
        en_objetivo = bool(actual) and actual[6] <= hasta        # lo siguiente es de este encargo (no está esperando a que revises)
        if actual and not en_objetivo:
            queda = esperado[actual[0]]
        elif actual:
            c, T = actual[0], esperado[actual[0]]
            llevo = trabajado(tramos, previo, ahora) / 60 if tramos else 0.0
            queda = max(T - llevo, 0.15 * max(T, llevo), 0.5)    # si se pasa de lo esperado, lo que queda crece con lo que lleva
            f = self._fraccion(v, c, ses)
            if f is not None and f >= 0.2 and llevo > 1:
                queda = 0.5 * queda + 0.5 * llevo * (1 - f) / f
        futuras = [x for x in PARTES if x[0] not in dur and x is not actual]
        hecho = sum(peso.values()) + llevo
        total = hecho + queda + sum(esperado[x[0]] for x in futuras)
        terminado = bool(tiempos["final"])
        pct = 100.0 if terminado else (min(99.0, 100 * hecho / total) if total > 0 else 0.0)
        # no baja: una estimación que se alarga frena el porcentaje, no lo echa atrás (salvo que se rehaga media película)
        g = marcas.get("pct") or {}
        if pedido:
            pass                                             # (un cambio sobre un vídeo terminado parte de menos del 100 %)
        elif not terminado and pct < g.get("v", 0) and g.get("v", 0) - pct < 15:
            pct = g["v"]
        elif abs(pct - g.get("v", -9)) >= 0.5:
            marcas["pct"] = {"v": round(pct, 1)}
            cambio = True
        eta = None
        if corriendo and en_objetivo:
            eta = max(1, round(queda + sum(esperado[x[0]] for x in futuras if x[6] <= hasta)))

        pasos = []
        for clave_p, nombre, desc in PASOS:
            if clave_p == "sonido":
                pasos.append(self._paso_sonido(v, ses, tramos, fam, ritmo, ahora, terminado, nombre, desc))
                continue
            mias = [x for x in PARTES if x[1] == clave_p]
            mia = actual is not None and actual[1] == clave_p and en_objetivo
            ancho = sum(peso[x[0]] if x[0] in peso else (llevo + queda if x is actual else esperado[x[0]]) for x in mias)
            lleno = sum(peso[x[0]] if x[0] in peso else (llevo if x is actual else 0.0) for x in mias)
            todas = all(x[0] in dur for x in mias)
            partes = [{"clave": x[0], "nombre": x[2], "estado": "hecha" if x[0] in dur else "en_curso" if (x is actual and mia) else "pendiente",
                       "min": round(dur[x[0]], 1) if x[0] in dur and tramos else None, "esperado": round(esperado[x[0]])} for x in mias]
            pasos.append({"clave": clave_p, "nombre": nombre, "desc": desc, "partes": partes,
                          "estado": "hecha" if todas else "en_curso" if mia else "pendiente",
                          "fraccion": 1.0 if todas else round(min(0.985, lleno / ancho), 3) if ancho > 0 else 0.0,
                          "real": round(sum(dur[x[0]] for x in mias), 1) if todas and tramos else None,
                          "falta": None if todas else max(1, round((queda if (actual in mias) else 0.0)
                                                                    + sum(esperado[x[0]] for x in mias if x[0] not in dur and x is not actual)))})
        if terminado and "duraciones" not in marcas and not pedido:
            # lo que tardó, para estimar los siguientes: solo si el panel lo vio hacerse (de un vídeo que ya estaba terminado
            # cuando se miró por primera vez no se sabe cuándo acabó cada parte, y medir con eso estropea las estimaciones)
            medido = bool(tramos) and len(PARTES) - int(marcas.get("sembradas", len(PARTES))) >= 8
            marcas.update(duraciones={c: round(d, 1) for c, d in dur.items()} if medido else {}, modelo=modelo, fin=tiempos["final"],
                          sin_tarjeta=_SIN_TARJETA)
            cambio = True
            self._ritmo_cache = (0.0, {})
        if cambio:
            escribe_json(PROGRESO / f"{n}.json", marcas)
        en_curso = next((x for x in pasos if x["estado"] == "en_curso" and x["clave"] != "sonido"), None)
        # La lista muestra lo pendiente hasta el máster incluso mientras espera revisión o reanudación.
        eta_total = 0 if terminado else max(1, round(queda + sum(esperado[x[0]] for x in futuras)))
        return {"pasos": pasos, "pct": round(pct, 1), "eta": eta, "eta_total": eta_total, "paso": en_curso["clave"] if en_curso else None,
                "paso_txt": en_curso["nombre"] if en_curso else None, "parte_txt": actual[2] if actual and en_curso else None,
                "minutos": sum(b - a for a, b in tramos) / 60}

    @staticmethod
    def _paso_sonido(v: Path, ses: dict, tramos: list, fam: str, ritmo: dict, ahora: float, terminado: bool, nombre: str, desc: str) -> dict:
        """El sonido va a la vez que los platós: su barra es suya y no suma tiempo al total."""
        son = [a for a in ses.get("agentes") or [] if a["tipo"] == "sonidista"]
        ini = min((a["ini"] for a in son if a["ini"]), default=0.0)
        fin = max(a["fin"] for a in son) if son and all(a["fin"] for a in son) else 0.0
        mezcla = v / "audio" / "mezcla.wav"
        hecho = terminado or ((v / "sonido.json").is_file() and mezcla.is_file() and (bool(fin) or not son))
        T = MIN_SONIDO[fam] * ritmo["ia"]
        p = {"clave": "sonido", "nombre": nombre, "desc": desc, "paralelo": True, "real": None, "falta": round(T),
             "estado": "pendiente", "fraccion": 0.0}
        if hecho:
            real = trabajado(tramos, ini, fin or mtime(mezcla)) / 60 if ini and tramos else None
            p.update(estado="hecha", fraccion=1.0, real=round(real, 1) if real else None, falta=None)
        elif ini or (v / "sonido.json").is_file():
            llevo = trabajado(tramos, ini, ahora) / 60 if ini and tramos else 0.0
            queda = max(T - llevo, 0.15 * max(T, llevo), 0.5)
            p.update(estado="en_curso", fraccion=round(min(0.985, llevo / (llevo + queda)), 3), falta=max(1, round(queda)))
        p["partes"] = [{"clave": "sonido", "nombre": "Elige la música y coloca los efectos", "estado": p["estado"],
                        "min": p["real"], "esperado": round(T)}]
        return p

    # -- el detalle de un vídeo --
    def detalle(self, nombre: str) -> dict | None:
        v = VIDEOS / nombre
        if not (v / "encargo.json").is_file():
            return None
        r = self.resumen(v)
        e = lee_json(v / "encargo.json", {}) or {}
        hitos = {p: _hito(v, p) for p in range(1, 9)}
        ses = self.sesiones(v)
        prog = lee_progreso(v)
        texto = lambda f, n=60000: (v / f).read_text(encoding="utf-8", errors="replace")[:n] if (v / f).is_file() else ""
        fuentes = []
        for u in re.findall(r"https?://[^\s)>\]\"'`]+", texto("investigacion.md")):
            u = u.rstrip(".,;:")
            if u not in [f["url"] for f in fuentes]:
                fuentes.append({"url": u, "sitio": urlparse(u).netloc.replace("www.", "")})
        criticas = []
        for c in sorted(v.glob("critica*.json")):
            d = lee_json(c, {}) or {}
            criticas.append({"enfoque": c.stem.replace("critica-", "").replace("critica", "general"), "veredicto": d.get("veredicto"),
                             "notas": d.get("notas") or {}, "resumen": d.get("resumen") or "", "cambios": len(d.get("cambios") or [])})
        verif = texto("verificacion.md", 3000)
        m = re.search(r"(?im)^.*(veredicto|se sostiene|no se sostiene).*$", verif)
        rutas_arch = {
            "voz": (v / "voz" / "voz.wav", (v / "voz" / "voz.wav").is_file()),
            "master": (v / "renders" / f"{nombre}.mp4", hitos[8]),
            "previa": (v / "renders" / f"{nombre}.mp4", (v / "renders" / f"{nombre}.mp4").is_file() and not hitos[8]),
            "descripcion": (v / "renders" / "descripcion.txt", (v / "renders" / "descripcion.txt").is_file()),
        }
        archivos = {k: f"/api/videos/{nombre}/archivo/{k}?t={int(mtime(ruta))}" for k, (ruta, ok) in rutas_arch.items() if ok}
        hojas = sorted((v / "renders" / "hojas").glob("*.jpg")) if (v / "renders" / "hojas").is_dir() else []
        r.update({
            "encargo": {k: e.get(k) for k in ("idea", "nicho", "fuente_url", "idioma", "modelo", "voz", "duracion_max", "creado")},
            "guion": texto("guion.txt", 8000), "fuentes": fuentes[:14],
            "verificacion": m.group(0).strip("#*- ")[:300] if m else "",
            "voz_info": lee_json(v / "voz" / "voz.json", {}) or {}, "criticas": criticas,
            "informe": texto("INFORME.md", 40000), "descripcion": texto("renders/descripcion.txt", 6000),
            "archivos": archivos, "hojas": [f"/api/videos/{nombre}/archivo/hoja-{i}" for i in range(len(hojas))],
            "registro": prog["registro"][-300:],
            "fotos": [f"/api/videos/{nombre}/archivo/fotov?f={k}&t={int(t)}" for k, t in fotos_recientes(v)],
            "sesiones": [{k: f.get(k) for k in ("sesion", "minutos", "fin", "error", "modelo", "turnos")} for f in ses["filas"]],
            "ultima_foto": f"/api/videos/{nombre}/archivo/foto" if _ultima_foto(v) else None,
            "editable": r["estado"] in ("revision", "borrador", "detenido", "en_pausa", "error") and hitos[2] and not hitos[4],
        })
        return r


def _creado(e: dict, v: Path) -> float:
    from datetime import datetime
    try:
        return datetime.strptime(e.get("creado") or "", "%Y-%m-%d %H:%M").timestamp()
    except ValueError:
        return mtime(v / "encargo.json")


def _platos_del_plan(v: Path) -> int:
    t = cola(v / "planos.md", 40000)
    m = re.findall(r"plat[oó]s?[^\n|]{0,6}[`«\"]?([a-z_]{3,})", t.lower())
    return len(set(m)) if m else 0


def _ultima_foto(v: Path) -> Path | None:
    fotos = v / "fotos"
    if not fotos.is_dir():
        return None
    try:
        dirs = sorted((d for d in fotos.iterdir() if d.is_dir()), key=lambda d: d.stat().st_mtime, reverse=True)[:2]
        mejores = []
        for d in dirs:
            mejores += [f for f in d.iterdir() if f.suffix.lower() == ".jpg"]
        return max(mejores, key=lambda f: f.stat().st_mtime) if mejores else None
    except OSError:
        return None


def fotos_recientes(v: Path, n: int = 8) -> list[tuple[str, float]]:
    """Las últimas fotos que se han sacado de la escena (las de los actos y las de los platós), de la más nueva a la más
    vieja: [(clave, cuándo)]. La clave es `fotos/<tanda>/<fichero>` o `banco/<plató>/<fichero>` (foto_de la resuelve)."""
    todas = []
    for marca, base in (("fotos", v / "fotos"), ("banco", v / "escena" / "fotos-banco")):
        try:
            for d in base.iterdir() if base.is_dir() else []:
                if not d.is_dir():
                    continue
                for f in d.iterdir():
                    if f.suffix.lower() == ".jpg" and not f.name.startswith(("hoja", ".")):
                        todas.append((f.stat().st_mtime, f"{marca}/{d.name}/{f.name}"))
        except OSError:
            pass
    todas.sort(reverse=True)
    return [(k, t) for t, k in todas[:n]]


def foto_de(v: Path, clave: str) -> Path | None:
    m = re.fullmatch(r"(fotos|banco)/([\w.\-]+)/([\w.\-]+\.jpg)", clave or "")
    if not m or ".." in clave:
        return None
    base = v / "fotos" if m.group(1) == "fotos" else v / "escena" / "fotos-banco"
    f = base / m.group(2) / m.group(3)
    return f if f.is_file() else None


def _miniatura(v: Path, hitos: dict) -> str | None:
    n = v.name
    if (v / "renders" / f"{n}.mp4").is_file() or (v / "renders" / "previa.mp4").is_file():
        return f"/api/videos/{n}/archivo/miniatura?t={int(max(mtime(v / 'renders' / f'{n}.mp4'), mtime(v / 'renders' / 'previa.mp4')))}"
    f = _ultima_foto(v)
    if f:
        return f"/api/videos/{n}/archivo/foto?t={int(f.stat().st_mtime)}"
    return None


ultima_foto = _ultima_foto
