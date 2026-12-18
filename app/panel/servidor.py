"""Fábrica de Shorts IA: el panel web de la fábrica de shorts. Sin dependencias: solo la biblioteca de Python.

    python panel/servidor.py                       en este ordenador: http://127.0.0.1:8420
    python panel/servidor.py --host 0.0.0.0        para entrar desde otra máquina (detrás de HTTPS, en la VPS)
    python panel/servidor.py --puerto 8500

La primera vez pide crear una contraseña: mientras no la hay, entrar por la dirección de siempre lleva a crearla (el dueño,
21-11-2026: sin enlace especial; el instalador da la dirección normal). Hasta el 21-11-2026 un servidor abierto pedía además
un enlace de alta con una clave de un solo uso; esos enlaces siguen abriendo (la clave ya no se mira). Lo que se pierde:
entre instalar y crear la contraseña, quien llegue antes a esa dirección puede crearla él.

Las páginas viven en `panel/web/` (HTML, CSS y JS sin compilar). Los cambios de estado llegan al navegador por eventos del
servidor (/api/eventos), así la pantalla se mueve sola sin recargar.
"""
from __future__ import annotations

import argparse
import gzip
import json
import mimetypes
import os
import re
import subprocess
import sys
import threading
import time
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
# --datos <carpeta>: otra carpeta de datos (una prueba sin tocar la de verdad). Va antes de importar nada del panel.
if "--datos" in sys.argv:
    os.environ["FABRICA_DATOS"] = sys.argv[sys.argv.index("--datos") + 1]

import nucleo  # noqa: E402
from nucleo import (AJUSTES, DATOS, FUENTES, IDIOMAS, LEMA, MARCA, MODELOS, PC_DUENO, PLANES_CARTESIA, PLANES_CLAUDE,  # noqa: E402
                    RAIZ, VERSION, VIDEOS, WEB, lee_json, mtime)
from cuentas import (Cuentas, SERVICIOS, _claude_bin, _entorno_cli, estado_claves, guarda_clave, prueba_clave,  # noqa: E402
                     registra_llave_vast)
import ideas as generador  # noqa: E402
import empuje  # noqa: E402
from costes import Costes  # noqa: E402
from trabajos import ErrorTrabajo, Trabajos, maquina  # noqa: E402
from videos import Estados, foto_de, ultima_foto  # noqa: E402

CUENTAS = Cuentas()
COSTES = Costes(CUENTAS)
TRABAJOS = Trabajos(CUENTAS, COSTES)
ESTADOS = Estados(TRABAJOS, COSTES)
TRABAJOS.estados = ESTADOS
COSTES.estados = ESTADOS
GALLETA = "fabrica_shorts_ia"
_CACHE_LISTA = {"t": 0.0, "v": []}
_CERROJO_LISTA = threading.Lock()
_ESTATICOS: dict[str, tuple] = {}
ESCUCHA_FUERA = False
SIN_CLAVE = os.environ.get("FABRICA_SIN_CLAVE") == "1"


def sin_clave() -> bool:
    """Modo local sin contraseña: solo permitido cuando el panel escucha únicamente en localhost."""
    return SIN_CLAVE and not ESCUCHA_FUERA


def lista() -> list[dict]:
    with _CERROJO_LISTA:
        if time.time() - _CACHE_LISTA["t"] > 1.5:
            _CACHE_LISTA["v"] = ESTADOS.lista()
            _CACHE_LISTA["t"] = time.time()
        return _CACHE_LISTA["v"]


_VOCES: tuple[float, dict] = (0.0, {})


def voces() -> dict:
    """Los narradores de cada acento: Cartesia si hay clave, o Edge Neural TTS gratuito (todos los acentos)."""
    global _VOCES
    if time.time() - _VOCES[0] < 600:
        return _VOCES[1]
    try:
        import voz
        d = {idi: list(voz.voces_de_idioma(idi).keys()) for idi in IDIOMAS}
        _VOCES = (time.time(), d)
        return d
    except Exception:
        return {idi: [] for idi in IDIOMAS}


def sonidos() -> str | None:
    """Lo que trae la biblioteca de sonido (sonidos/VERSION: «1023 temas · 8442 efectos · fecha»), o None si no está."""
    v = RAIZ / "sonidos" / "VERSION"
    try:
        partes = v.read_text(encoding="utf-8").split("·") if (RAIZ / "sonidos" / "sonido.db").is_file() else []
    except OSError:
        partes = []
    texto = " · ".join(p.strip() for p in partes[:2])
    return re.sub(r"\d{4,}", lambda m: f"{int(m.group()):,}".replace(",", "."), texto) or None


def voces_etiquetas() -> dict:
    try:
        import idiomas
        return idiomas.etiquetas_voces()
    except Exception:
        return {}


def modos_gratis() -> dict:
    try:
        import idiomas
        import manos
        if idiomas.usa_elevenlabs():
            voz_m = "elevenlabs"
        elif idiomas.usa_cartesia():
            voz_m = "cartesia"
        else:
            voz_m = "edge"
        return {"voz": voz_m, "render": "local" if manos.modo_local() else "vast"}
    except Exception:
        return {"voz": "edge", "render": "local"}


def onboarding() -> dict:
    claves = estado_claves()
    ias = CUENTAS.estado_ias()
    modos = modos_gratis()
    ia_lista = CUENTAS.estado_claude().get("conectada") or any(x.get("listo") for x in ias.values())
    voz_lista = claves["CARTESIA_API_KEY"]["puesta"] or claves.get("ELEVENLABS_API_KEY", {}).get("puesta") or modos["voz"] in ("edge", "elevenlabs")
    render_listo = claves["VAST_API_KEY"]["puesta"] or modos["render"] == "local"
    return {"claude": bool(ia_lista), "cartesia": bool(voz_lista),
            "vast": bool(render_listo),
            "hecho": bool(AJUSTES.get("onboarding", "hecho"))}


def codigo() -> str:
    """Qué código sirve el panel: el VERSION del paquete instalado («bc17a86 · 21-11-2026») o, en una copia de trabajo,
    cuándo cambió la web por última vez. La pantalla lo compara con el que cargó y, si cambió, se recarga sola."""
    v = RAIZ / "VERSION"
    if v.is_file():
        return v.read_text(encoding="utf-8").strip()
    return "-".join(str(int(mtime(WEB / f))) for f in ("index.html", "app.js", "app.css"))


def inicio() -> dict:
    v = lista()
    return {"marca": MARCA, "lema": LEMA, "version": VERSION, "codigo": codigo(), "pc_dueno": PC_DUENO, "sin_clave": sin_clave(),
            "ias": CUENTAS.estado_ias(), "modos": modos_gratis(), "modelos": MODELOS, "idiomas": IDIOMAS,
            "planes_claude": PLANES_CLAUDE, "planes_cartesia": PLANES_CARTESIA, "ajustes": AJUSTES.d, "voces": voces(),
            "voces_etiquetas": voces_etiquetas(),
            "claves": estado_claves(), "claude": CUENTAS.estado_claude(), "videos": v, "costes": COSTES.resumen(v),
            "onboarding": onboarding(), "avisos": TRABAJOS.avisos[-10:], "ahora": time.time(), "nichos": generador.lista(), "sonidos": sonidos(),
            "a_la_vez": {m: TRABAJOS.a_la_vez(m) for m in MODELOS}, "maquina": maquina(), "tiempos": ESTADOS.tiempos(), "empuje": empuje.clave_publica()}


# ------------------------------------------------------------------------------------------------ HTTP

class Panel(BaseHTTPRequestHandler):
    server_version = "FabricaYouTube"
    sys_version = ""
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        if os.environ.get("FABRICA_REGISTRO"):
            sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))

    # -- respuestas --
    def _cabeceras_seguridad(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "same-origin")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Security-Policy", "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; "
                         "style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self'; "
                         "frame-ancestors 'none'; base-uri 'none'; form-action 'self'")

    def json(self, dato, codigo: int = 200, galleta: str | None = None):
        cuerpo = json.dumps(dato, ensure_ascii=False, default=str).encode("utf-8")
        gz = "gzip" in (self.headers.get("Accept-Encoding") or "") and len(cuerpo) > 1400
        if gz:
            cuerpo = gzip.compress(cuerpo, 5)
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        if gz:
            self.send_header("Content-Encoding", "gzip")
        if galleta is not None:
            seguro = "; Secure" if (self.headers.get("X-Forwarded-Proto") == "https") else ""
            edad = 0 if galleta == "" else 30 * 86400
            self.send_header("Set-Cookie", f"{GALLETA}={galleta}; Path=/; HttpOnly; SameSite=Lax; Max-Age={edad}{seguro}")
        self.send_header("Content-Length", str(len(cuerpo)))
        self._cabeceras_seguridad()
        self.end_headers()
        self.wfile.write(cuerpo)

    def error(self, texto: str, codigo: int = 400):
        self.json({"ok": False, "error": texto}, codigo)

    def _galleta(self) -> str | None:
        for trozo in (self.headers.get("Cookie") or "").split(";"):
            k, _, v = trozo.strip().partition("=")
            if k == GALLETA:
                return v
        return None

    def _dentro(self) -> bool:
        return sin_clave() or CUENTAS.acceso.valida(self._galleta())

    def _ip(self) -> str:
        return (self.headers.get("X-Forwarded-For") or self.client_address[0]).split(",")[0].strip()

    def _cuerpo(self) -> dict:
        n = int(self.headers.get("Content-Length") or 0)
        if n > 2_000_000:
            raise ValueError("demasiado grande")
        try:
            return json.loads(self.rfile.read(n).decode("utf-8") or "{}") if n else {}
        except ValueError:
            return {}

    # -- estáticos --
    def estatico(self, ruta: Path, cache: str = "no-cache"):
        if not ruta.is_file():
            return self.error("no existe", 404)
        tipo = mimetypes.guess_type(str(ruta))[0] or "application/octet-stream"
        if ruta.suffix == ".js":
            tipo = "text/javascript"
        if ruta.suffix == ".webmanifest":
            tipo = "application/manifest+json"
        clave = str(ruta)
        t = mtime(ruta)
        if clave not in _ESTATICOS or _ESTATICOS[clave][0] != t:
            datos = ruta.read_bytes()
            comprimido = gzip.compress(datos, 7) if tipo.startswith("text") or tipo in ("image/svg+xml", "application/json") else None
            _ESTATICOS[clave] = (t, datos, comprimido, f'"{int(t)}-{len(datos)}"')
        _, datos, comprimido, etiqueta = _ESTATICOS[clave]
        if self.headers.get("If-None-Match") == etiqueta:
            self.send_response(304)
            self.send_header("ETag", etiqueta)
            self.end_headers()
            return
        usa_gz = comprimido is not None and "gzip" in (self.headers.get("Accept-Encoding") or "")
        cuerpo = comprimido if usa_gz else datos
        self.send_response(200)
        self.send_header("Content-Type", tipo + ("; charset=utf-8" if tipo.startswith("text") else ""))
        self.send_header("Cache-Control", cache)
        self.send_header("ETag", etiqueta)
        if usa_gz:
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(cuerpo)))
        self._cabeceras_seguridad()
        self.end_headers()
        self.wfile.write(cuerpo)

    def fichero(self, ruta: Path, tipo: str | None = None, descarga: str | None = None):
        """Un fichero grande (vídeo, audio) con Range: los navegadores lo piden a trozos para poder saltar."""
        if not ruta or not ruta.is_file():
            return self.error("no existe", 404)
        tam = ruta.stat().st_size
        tipo = tipo or mimetypes.guess_type(str(ruta))[0] or "application/octet-stream"
        rango = self.headers.get("Range")
        ini, fin = 0, tam - 1
        codigo = 200
        if rango:
            m = re.match(r"bytes=(\d*)-(\d*)", rango)
            if m:
                if m.group(1):
                    ini = int(m.group(1))
                    fin = int(m.group(2)) if m.group(2) else tam - 1
                elif m.group(2):
                    ini = max(0, tam - int(m.group(2)))
                fin = min(fin, tam - 1)
                if ini > fin:
                    self.send_response(416)
                    self.send_header("Content-Range", f"bytes */{tam}")
                    self.end_headers()
                    return
                codigo = 206
        self.send_response(codigo)
        self.send_header("Content-Type", tipo)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-cache")
        if codigo == 206:
            self.send_header("Content-Range", f"bytes {ini}-{fin}/{tam}")
        if descarga:
            self.send_header("Content-Disposition", f'attachment; filename="{descarga}"')
        self.send_header("Content-Length", str(fin - ini + 1))
        self._cabeceras_seguridad()
        self.end_headers()
        if self.command == "HEAD":
            return
        with ruta.open("rb") as f:
            f.seek(ini)
            quedan = fin - ini + 1
            while quedan > 0:
                trozo = f.read(min(262144, quedan))
                if not trozo:
                    break
                try:
                    self.wfile.write(trozo)
                except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                    return
                quedan -= len(trozo)

    # -- rutas --
    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        try:
            self._get()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass
        except Exception:
            traceback.print_exc()
            try:
                self.error("Algo ha fallado en el servidor", 500)
            except Exception:
                pass

    def do_POST(self):
        try:
            if self.headers.get("X-Fabrica") != "1":
                return self.error("petición no permitida", 403)
            self._post()
        except ErrorTrabajo as e:
            self.error(str(e), 400)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass
        except Exception:
            traceback.print_exc()
            self.error("Algo ha fallado en el servidor", 500)

    def _get(self):
        u = urlparse(self.path)
        p = unquote(u.path)
        q = parse_qs(u.query)
        if p in ("/", "/index.html"):
            return self.estatico(WEB / "index.html", "no-cache")
        if re.fullmatch(r"/[a-z0-9_-]+\.(css|js|svg|png|webmanifest|ico)", p):
            return self.estatico(WEB / p.lstrip("/"), "no-cache")
        if re.fullmatch(r"/banderas/[a-z]{2}\.svg", p):
            return self.estatico(WEB / "banderas" / p.split("/")[-1], "public, max-age=604800")
        if re.fullmatch(r"/marcas/[a-z0-9-]+\.(svg|png)", p):
            return self.estatico(WEB / "marcas" / p.split("/")[-1], "public, max-age=86400")
        if re.fullmatch(r"/fuentes/[a-z0-9-]+\.woff2", p):
            return self.estatico(FUENTES / p.split("/")[-1], "public, max-age=31536000, immutable")
        if p == "/api/sesion":
            if sin_clave():
                return self.json({"marca": MARCA, "lema": LEMA, "configurado": True, "dentro": True, "sin_clave": True,
                                  "alta_libre": False, "alta_ok": False})
            # sin contraseña creada, quien entra la crea: no hace falta enlace de alta (`alta_libre` y `alta_ok` se quedan
            # por las páginas ya abiertas con la versión anterior)
            return self.json({"marca": MARCA, "lema": LEMA, "configurado": CUENTAS.acceso.configurado, "dentro": self._dentro(),
                              "alta_libre": True, "alta_ok": not CUENTAS.acceso.configurado})
        # la cola de avisos de un dispositivo: la pide su servicio en segundo plano al recibir un toque. Va sin sesión (el
        # móvil puede llevar días sin abrir el panel): el identificador, que solo conoce ese dispositivo, hace de llave
        m = re.fullmatch(r"/api/empuje/cola/([0-9a-f]{64})", p)
        if m:
            pendientes = empuje.cola(m.group(1))
            return self.json({"avisos": pendientes}) if pendientes is not None else self.error("no existe", 404)
        if not self._dentro():
            return self.error("Hace falta entrar", 401)
        if p == "/api/inicio":
            return self.json(inicio())
        if p == "/api/eventos":
            return self.eventos()
        if p == "/api/costes":
            v = lista()
            return self.json({"costes": COSTES.resumen(v), "videos": [{k: x.get(k) for k in (
                "nombre", "titulo", "modelo_txt", "modelos_usados", "voz_motor", "render_motor", "idioma_txt", "estado", "estado_txt", "tono", "coste", "minutos", "actividad", "creado")}
                for x in v]})
        if p == "/api/claude/cuentas":
            return self.json({"cuentas": CUENTAS.cuentas_locales(), "actual": CUENTAS.estado_claude()})
        m = re.fullmatch(r"/api/videos/([a-z0-9-]+)", p)
        if m:
            d = ESTADOS.detalle(m.group(1))
            return self.json(d) if d else self.error("Ese vídeo no existe", 404)
        m = re.fullmatch(r"/api/videos/([a-z0-9-]+)/archivo/([a-z0-9-]+)", p)
        if m:
            return self.archivo(m.group(1), m.group(2), "descargar" in q, q)
        return self.error("no existe", 404)

    def archivo(self, n: str, tipo: str, descargar: bool, q: dict | None = None):
        v = VIDEOS / n
        if not (v / "encargo.json").is_file():
            return self.error("no existe", 404)
        if tipo == "voz":
            return self.fichero(v / "voz" / "voz.wav", "audio/wav", f"{n}-voz.wav" if descargar else None)
        if tipo in ("master", "previa"):
            r = v / "renders" / f"{n}.mp4"
            if not r.is_file():
                r = v / "renders" / "previa.mp4"
            return self.fichero(r, "video/mp4", f"{n}.mp4" if descargar else None)
        if tipo == "descripcion":
            return self.fichero(v / "renders" / "descripcion.txt", "text/plain; charset=utf-8", f"{n}-descripcion.txt" if descargar else None)
        if tipo == "foto":
            return self.fichero(ultima_foto(v), "image/jpeg")
        if tipo == "fotov":                                   # una foto concreta de las últimas (videos.fotos_recientes)
            return self.fichero(foto_de(v, ((q or {}).get("f") or [""])[0]), "image/jpeg")
        m = re.fullmatch(r"hoja-(\d+)", tipo)
        if m:
            hojas = sorted((v / "renders" / "hojas").glob("*.jpg")) if (v / "renders" / "hojas").is_dir() else []
            i = int(m.group(1))
            return self.fichero(hojas[i] if i < len(hojas) else None, "image/jpeg")
        if tipo == "miniatura":
            return self.fichero(miniatura(v), "image/jpeg")
        return self.error("no existe", 404)

    def eventos(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Accel-Buffering", "no")
        self.send_header("Connection", "keep-alive")
        self.end_headers()
        self.close_connection = True
        enviado_v, enviado_c, ultimo_latido, n_avisos = "", "", time.time(), len(TRABAJOS.avisos)
        t_costes = 0.0

        def manda(evento: str, dato: str):
            self.wfile.write(f"event: {evento}\ndata: {dato}\n\n".encode("utf-8"))
            self.wfile.flush()

        try:
            self.wfile.write(b"retry: 3000\n\n")
            while True:
                v = lista()
                carga = json.dumps(v, ensure_ascii=False, default=str)
                if carga != enviado_v:
                    manda("videos", carga)
                    enviado_v = carga
                if time.time() - t_costes > 10:
                    c = json.dumps(COSTES.resumen(v), ensure_ascii=False, default=str)
                    if c != enviado_c:
                        manda("costes", c)
                        enviado_c = c
                    t_costes = time.time()
                if len(TRABAJOS.avisos) != n_avisos:
                    nuevos = TRABAJOS.avisos[n_avisos:] if len(TRABAJOS.avisos) > n_avisos else TRABAJOS.avisos[-1:]
                    n_avisos = len(TRABAJOS.avisos)
                    for a in nuevos:
                        manda("aviso", json.dumps(a, ensure_ascii=False))
                if time.time() - ultimo_latido > 15:
                    self.wfile.write(b": latido\n\n")
                    self.wfile.flush()
                    ultimo_latido = time.time()
                time.sleep(1.5)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            return

    def _post(self):
        p = urlparse(self.path).path
        d = self._cuerpo()
        if p == "/api/alta":
            if CUENTAS.acceso.configurado:
                return self.error("La contraseña ya está creada", 409)
            clave = str(d.get("clave") or "")
            if len(clave) < 8:
                return self.error("La contraseña tiene que tener 8 caracteres o más")
            CUENTAS.acceso.crea(clave)
            return self.json({"ok": True}, galleta=CUENTAS.acceso.galleta())
        if p == "/api/entrar":
            if CUENTAS.acceso.comprueba(str(d.get("clave") or ""), self._ip()):
                return self.json({"ok": True}, galleta=CUENTAS.acceso.galleta())
            return self.error("Contraseña incorrecta", 401)
        if p == "/api/salir":
            return self.json({"ok": True}, galleta="")
        if not self._dentro():
            return self.error("Hace falta entrar", 401)
        if p == "/api/videos":
            ideas = d.get("ideas") or []
            if not ideas or not isinstance(ideas, list) or len(ideas) > 30:
                return self.error("Escribe al menos una idea")
            nombres = TRABAJOS.crea(ideas)
            _CACHE_LISTA["t"] = 0
            return self.json({"ok": True, "nombres": nombres})
        m = re.fullmatch(r"/api/videos/([a-z0-9-]+)/accion", p)
        if m:
            r = TRABAJOS.accion(m.group(1), str(d.get("accion") or ""), str(d.get("modelo") or "") or None)
            _CACHE_LISTA["t"] = 0
            return self.json(r)
        m = re.fullmatch(r"/api/videos/([a-z0-9-]+)/feedback", p)
        if m:
            TRABAJOS.feedback(m.group(1), str(d.get("texto") or ""))
            _CACHE_LISTA["t"] = 0
            return self.json({"ok": True})
        m = re.fullmatch(r"/api/videos/([a-z0-9-]+)/guion", p)
        if m:
            TRABAJOS.guarda_guion(m.group(1), str(d.get("texto") or ""), d.get("voz") or None)
            _CACHE_LISTA["t"] = 0
            return self.json({"ok": True})
        if p == "/api/costes/actualizar":
            threading.Thread(target=COSTES.refresca, kwargs={"forzar": True}, daemon=True).start()
            return self.json({"ok": True})
        if p in ("/api/empuje/alta", "/api/empuje/baja", "/api/empuje/prueba"):
            destino = str(d.get("endpoint") or "")
            try:
                if p.endswith("baja"):
                    empuje.baja(destino)
                    return self.json({"ok": True})
                quien = empuje.alta(destino, str(d.get("aparato") or self.headers.get("User-Agent") or ""))
            except ValueError as e:
                return self.error(str(e))
            if p.endswith("prueba"):
                empuje.avisa(MARCA, "Así te avisaré cuando un vídeo esté listo", "", "done", solo=quien)
            return self.json({"ok": True})
        if p == "/api/ajustes":
            cambios = d.get("cambios") or {}
            permitidas = {"claude", "cartesia", "vast", "vps", "produccion", "onboarding"}
            cambios = {k: v for k, v in cambios.items() if k in permitidas and isinstance(v, dict)}
            AJUSTES.cambia(cambios)
            # el tope del cupo cambia cuántos caben a la vez: Ajustes rehace sus números con esto
            return self.json({"ok": True, "ajustes": AJUSTES.d, "a_la_vez": {m: TRABAJOS.a_la_vez(m) for m in MODELOS}})
        if p == "/api/claves":
            global _VOCES
            nombre, valor = str(d.get("nombre") or ""), str(d.get("valor") or "").strip()
            if nombre not in SERVICIOS:
                return self.error("Servicio desconocido")
            if not valor:
                guarda_clave(nombre, "")
                _VOCES = (0.0, {})
                return self.json({"ok": True, "claves": estado_claves(), "voces": voces(), "modos": modos_gratis()})
            ok, texto = prueba_clave(nombre, valor)
            if not ok:
                return self.error(texto)
            guarda_clave(nombre, valor)
            _VOCES = (0.0, {})
            if nombre == "VAST_API_KEY":
                threading.Thread(target=COSTES.refresca, kwargs={"forzar": True}, daemon=True).start()
                if not PC_DUENO:                  # en la VPS: la llave SSH de las máquinas, a la cuenta de vast.ai
                    ok_ssh, txt_ssh = registra_llave_vast()
                    texto += f". {txt_ssh}"
            return self.json({"ok": True, "mensaje": texto, "claves": estado_claves(), "voces": voces(), "modos": modos_gratis(), "onboarding": onboarding()})
        if p == "/api/claude/usar":
            r = CUENTAS.usa_carpeta(str(d.get("carpeta") or ""))
            threading.Thread(target=COSTES.refresca, kwargs={"forzar": True}, daemon=True).start()
            return self.json({**r, "claude": CUENTAS.estado_claude(), "onboarding": onboarding()})
        if p == "/api/claude/login":
            return self.json(CUENTAS.login_empieza())
        if p == "/api/idea":
            carpeta = CUENTAS.carpeta_claude()
            # lo que ya cuentan los vídeos de aquí (y los borrados) y las ideas a medio escribir en el navegador; las que
            # dio antes el generador las recuerda él solo (datos/ideas.jsonl)
            hechas = generador.de_videos() + [str(x) for x in (d.get("evitar") or [])][:20]
            try:
                r = generador.genera(carpeta, _claude_bin(), _entorno_cli(carpeta) if carpeta else {},
                                 str(d.get("nicho") or "sorpresa"), str(d.get("idioma") or "es-ES"),
                                 str(d.get("modelo") or ""), hechas)
            except RuntimeError as e:
                return self.error(str(e))
            return self.json({"ok": True, **r})
        if p == "/api/claude/codigo":
            r = CUENTAS.login_codigo(str(d.get("codigo") or ""))
            threading.Thread(target=COSTES.refresca, kwargs={"forzar": True}, daemon=True).start()
            return self.json({**r, "claude": CUENTAS.estado_claude(), "onboarding": onboarding()})
        if p == "/api/contrasena":
            if not CUENTAS.acceso.comprueba(str(d.get("actual") or ""), self._ip()):
                return self.error("La contraseña actual no es esa", 401)
            nueva = str(d.get("nueva") or "")
            if len(nueva) < 8:
                return self.error("La nueva tiene que tener 8 caracteres o más")
            CUENTAS.acceso.crea(nueva)
            return self.json({"ok": True}, galleta=CUENTAS.acceso.galleta())
        return self.error("no existe", 404)


# ------------------------------------------------------------------------------------------------ miniaturas

_CERROJO_MINI = threading.Lock()


def miniatura(v: Path) -> Path | None:
    origen = v / "renders" / f"{v.name}.mp4"
    if not origen.is_file():
        origen = v / "renders" / "previa.mp4"
    if not origen.is_file():
        return None
    destino = DATOS / "miniaturas" / f"{v.name}-{int(mtime(origen))}.jpg"
    if destino.is_file():
        return destino
    with _CERROJO_MINI:
        if not destino.is_file():
            for viejo in (DATOS / "miniaturas").glob(f"{v.name}-*.jpg"):
                viejo.unlink(missing_ok=True)
            try:
                subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "1.2", "-i", str(origen), "-frames:v", "1", "-vf", "scale=360:-2",
                                "-q:v", "4", str(destino)], capture_output=True, timeout=60, **nucleo.SIN_VENTANA)
            except (OSError, subprocess.TimeoutExpired):
                return None
    return destino if destino.is_file() else None


# ------------------------------------------------------------------------------------------------ arranque

def main() -> int:
    global ESCUCHA_FUERA
    a = argparse.ArgumentParser(description="Fábrica de Shorts IA, el panel de la fábrica de shorts")
    a.add_argument("--host", default=os.environ.get("FABRICA_HOST", "127.0.0.1"))
    a.add_argument("--puerto", type=int, default=int(os.environ.get("FABRICA_PUERTO", "8420")))
    a.add_argument("--datos", help="la carpeta de datos del panel (por defecto panel/datos)")
    args = a.parse_args()
    ESCUCHA_FUERA = args.host not in ("127.0.0.1", "localhost", "::1") or os.environ.get("FABRICA_DETRAS_DE_PROXY") == "1"
    sys.stdout.reconfigure(encoding="utf-8")
    COSTES.arranca()
    TRABAJOS.bucle()
    servidor = ThreadingHTTPServer((args.host, args.puerto), Panel)
    servidor.daemon_threads = True
    url = f"http://{'127.0.0.1' if args.host in ('0.0.0.0', '::') else args.host}:{args.puerto}"
    print(f"{MARCA} {VERSION} · {url}", flush=True)
    if not CUENTAS.acceso.configurado and ESCUCHA_FUERA:
        print(f"Para crear la contraseña, abre: {os.environ.get('FABRICA_URL_PUBLICA', url)}", flush=True)
    try:
        servidor.serve_forever(poll_interval=0.5)
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
