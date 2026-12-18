"""El generador de ideas: se elige un nicho y Claude propone una idea de short ya redactada, con la receta de la historia de
`formato/BIBLIA.md` (§ 3.1, la historia que vale, y § 3.2, el gancho). Se lee de ahí en cada llamada: si cambia la biblia,
cambia el generador.

Una llamada corta al CLI (`claude -p`), sin herramientas, sin MCP y sin guardar la sesión, en una carpeta vacía (que no cargue
ningún CLAUDE.md), con la cuenta y el modelo que usa el panel. Lo que cuesta se apunta en `datos/ideas.jsonl`.

**Que no se repitan** (el dueño, 21-11-2026: de unos veinte vídeos de prueba, dos contaban el mismo cohete, con el mismo
guion casi frase a frase). La receta no se toca (es el formato que funciona); lo que cambia es de dónde sale la historia:

- **Barajas, no dados.** El tema del nicho, el empujón y el nicho de «sorpresa» salen de barajas que se guardan en
  `datos/ideas-barajas.json`: pasan todas las cartas antes de que se repita ninguna. Con dados, en doce ideas de un nicho de
  ocho temas el mismo tema salía cinco veces.
- **Seis candidatas y un número.** Sin herramientas y con el mismo encargo, el modelo propone casi siempre la primera historia
  que le viene a la cabeza (medido ese día: doce ideas de «Espacio» pedidas por separado dieron ocho historias; una salió
  tres veces). Ahora apunta seis candidatas distintas y desarrolla la que le toca por número, que también sale de una baraja.
- **Memoria.** Cada idea se guarda con su ficha (protagonista, suceso y mecanismo) en `datos/ideas.jsonl`, y con los vídeos
  que hay (y los de la papelera) forma la lista de «ya hechas» que lee el modelo. Además se comprueba aquí, sin modelo: si
  la idea nueva lleva el mismo protagonista o el mismo suceso que una anterior, se pide otra (una vez).
"""
from __future__ import annotations

import json
import random
import re
import subprocess
import tempfile
import threading
import time
import unicodedata
from pathlib import Path

from nucleo import DATOS, IDIOMAS, MODELOS, RAIZ, SIN_VENTANA, VIDEOS, apunta_linea, escribe_json, lee_json, lineas_json

BIBLIA = RAIZ / "formato" / "BIBLIA.md"
REGISTRO = DATOS / "ideas.jsonl"
BARAJAS = DATOS / "ideas-barajas.json"
SEGUNDOS = 180                    # lo que se espera a una respuesta (lo normal son de 30 a 60 s; alguna se va a más de 2 min)
TOPE_TOTAL = 285                  # con el segundo intento incluido: el proxy del panel corta una petición a los 300 s
CANDIDATAS = 6                    # las que apunta el modelo antes de desarrollar una

# clave → (nombre, emoji, de qué va, lo que se lleva quien lo ve, temas entre los que se reparte)
# El formato es siempre el mismo (una historia real con un giro: es lo que funciona), pero cada nicho es un canal distinto: la
# historia es el vehículo y lo que cuenta es lo que el espectador se lleva. Sin eso, «Dinero» daba cualquier anécdota en la
# que hubiera dinero (un concurso, un atraco) y no una que enseñe finanzas (el dueño, 20-11-2026).
# Los temas son finos a propósito: con «los cohetes» a secas, la historia era siempre la misma; con unos veinte por nicho hay
# de dónde sacar antes de volver a pasar por el mismo sitio.
NICHOS = {
    "finanzas": ("Finanzas", "💰", "finanzas personales, ahorro, inversión, bolsa y economía",
                 "una idea de finanzas que pueda aplicar a su propio dinero, entendida gracias a la historia",
                 ["el interés compuesto y empezar pronto", "la inflación y lo que le hace al dinero parado",
                  "la deuda y el interés que trabaja en tu contra", "diversificar frente a jugárselo todo a una carta",
                  "los fondos indexados frente a intentar ganar al mercado", "las comisiones pequeñas que se comen una fortuna",
                  "las burbujas y la euforia", "el pánico vendedor y aguantar las caídas", "el riesgo y la rentabilidad",
                  "el coste de oportunidad", "ahorrar una parte del sueldo antes de gastarlo", "el gasto hormiga y el nivel de vida",
                  "el apalancamiento", "las estafas piramidales y lo que suena demasiado bien", "el valor del tiempo en la inversión",
                  "los sesgos del inversor (aversión a la pérdida, exceso de confianza)", "la liquidez y el colchón de emergencia",
                  "cómo se crea el dinero y qué hace un banco con el tuyo", "el tipo de cambio y ahorrar en otra moneda",
                  "los seguros y el riesgo que no se ve", "el coste hundido y saber retirarse a tiempo",
                  "los incentivos de quien te vende un producto financiero", "la oferta, la demanda y el precio de las cosas",
                  "avalar, prestar a un amigo y firmar sin leer"]),
    "ciencia": ("Ciencia", "🔬", "física, química, biología, matemáticas y experimentos",
                "un principio científico que ahora entiende y puede explicar a otro",
                ["física del día a día", "química", "biología y evolución", "matemáticas y probabilidad", "estadística que engaña",
                 "el método científico y los experimentos", "medicina experimental", "geología y clima", "óptica y sonido",
                 "energía y termodinámica", "la presión y el vacío", "la electricidad y el magnetismo",
                 "los materiales y por qué se rompen", "el calor, el frío y los cambios de estado", "la flotación y los fluidos",
                 "las medidas, las unidades y sus errores", "la genética y la herencia", "los microbios", "la radiactividad",
                 "las ondas y la resonancia", "los controles y los sesgos de un experimento", "la geometría y medir sin tocar"]),
    "historia": ("Historia", "🏛️", "episodios reales de cualquier época y lugar",
                 "un episodio que no conocía y la razón por la que salió así",
                 ["decisiones de gobernantes", "comercio y rutas", "la vida diaria de otra época", "errores que cambiaron un país",
                  "exploradores y viajes", "leyes e instituciones", "rebeliones y revoluciones", "diplomacia y engaños",
                  "impuestos y monedas", "epidemias y cómo se frenaron", "mapas, fronteras y medidas",
                  "obras públicas (acueductos, canales, murallas)", "el correo, los mensajes y la información",
                  "hambrunas, cosechas y precios", "ciudades, incendios y reconstrucciones", "calendarios y la hora",
                  "oficios que un invento cambió", "herencias y sucesiones", "piratas, corsarios y aduanas",
                  "censos, archivos y burocracia"]),
    "salud": ("Salud", "🩺", "medicina, cuerpo humano, nutrición, sueño y hábitos",
              "cómo funciona algo de su cuerpo o de su salud, contado sin dar consejos médicos dudosos",
              ["el sueño", "la nutrición y la digestión", "el corazón y el ejercicio", "el sistema inmune y las vacunas",
               "la higiene y las infecciones", "el cerebro y el dolor", "los medicamentos y el placebo", "la cirugía y la anestesia",
               "los sentidos", "las vitaminas y las carencias", "la sangre y las transfusiones", "los huesos y los músculos",
               "las hormonas", "la piel, el sol y las quemaduras", "los ensayos clínicos y cómo se sabe que algo cura",
               "el tabaco, el azúcar y otras adicciones", "el agua, la sal y la deshidratación", "los antibióticos y las resistencias",
               "la respiración y la altura", "los dientes", "la vista y las gafas", "el estrés"]),
    "tecnologia": ("Tecnología", "💻", "ingeniería, ordenadores, internet, hackers e inteligencia artificial",
                   "cómo funciona de verdad una tecnología que usa todos los días",
                   ["el cifrado y las contraseñas", "internet y las redes", "los chips y los ordenadores", "el GPS y los satélites",
                    "la seguridad informática", "la inteligencia artificial", "el software y sus fallos", "las telecomunicaciones",
                    "la ingeniería de grandes obras", "la compresión de imágenes, música y vídeo", "los buscadores y las bases de datos",
                    "los errores de redondeo y de unidades", "las baterías y la energía", "los sensores y los radares",
                    "los códigos que corrigen errores", "el engaño a las personas (ingeniería social)",
                    "los estándares (enchufes, teclados, formatos)", "las pantallas y las cámaras", "la automatización y los robots",
                    "los centros de datos y la nube", "los pagos y el dinero digital"]),
    "espacio": ("Espacio", "🚀", "astronomía, misiones espaciales y astronautas",
                "un hecho del espacio o de cómo se viaja a él que ahora entiende",
                ["las órbitas y la gravedad", "las misiones tripuladas", "las sondas y los robots", "los telescopios",
                 "vivir en el espacio", "los cohetes", "el Sol, los planetas y las lunas", "las estrellas y los agujeros negros",
                 "la reentrada y el calor", "acoplarse y maniobrar en órbita", "el impulso que da la gravedad de un planeta",
                 "hablar con una nave que está muy lejos", "los trajes y los paseos espaciales", "comer, dormir y asearse sin gravedad",
                 "los satélites y la basura espacial", "medir distancias en el cosmos", "los cometas, los asteroides y los meteoritos",
                 "la Luna: mareas, eclipses y cráteres", "los fallos de cálculo y de software en una misión",
                 "los animales y los experimentos en órbita", "buscar planetas y vida fuera", "despegar por etapas y el combustible",
                 "aterrizar en otro mundo"]),
    "crimen": ("Crimen y estafas", "🕵️", "atracos, estafadores, fugas, detectives y juicios",
               "cómo funcionaba el engaño por dentro, para reconocerlo si se lo intentan hacer",
               ["estafas y timos", "atracos", "falsificaciones", "fugas", "la investigación y las pruebas", "juicios y vacíos legales",
                "fraudes de empresa", "suplantaciones", "las pirámides y los esquemas Ponzi", "el fraude contable y cómo se descubre",
                "huellas, ADN y ciencia forense", "fraudes de arte y antigüedades", "el contrabando y las aduanas",
                "trampas en el juego, las loterías y los casinos", "el blanqueo de dinero", "los timos por correo, teléfono e internet",
                "identidades y documentos falsos", "robos sin violencia, a base de labia", "testigos, memoria y ruedas de reconocimiento",
                "seguros y siniestros fingidos"]),
    "deportes": ("Deportes", "⚽", "jugadas, reglas, récords, estrategia y entrenamiento",
                 "la estrategia, la regla o la física que hay detrás de algo que ha visto en el deporte",
                 ["tácticas", "reglas y sus huecos", "física del deporte", "entrenamiento y cuerpo", "psicología de competir",
                  "estadística y datos", "material y tecnología", "récords", "la aerodinámica y los efectos del balón",
                  "la altitud, el calor y el clima", "el arbitraje y la tecnología que lo ayuda", "el dopaje y los controles",
                  "técnicas nuevas que parecían absurdas (un salto, un saque, un estilo)", "la estrategia de carrera y el rebufo",
                  "el descanso, la comida y el peso", "los fichajes y el dinero del deporte", "los deportes de motor y su ingeniería",
                  "las rachas, la suerte y el azar", "los formatos de competición y sus incentivos", "deportes olímpicos y minoritarios"]),
    "naturaleza": ("Animales", "🦁", "animales, plantas y naturaleza",
                   "cómo resuelve un animal o una planta un problema que parece imposible",
                   ["depredadores y presas", "insectos", "el mar", "las aves y la migración", "las plantas y los hongos",
                    "animales que cooperan", "camuflaje y engaño", "sentidos que no tenemos", "animales que usan herramientas",
                    "aguantar el frío y el calor", "venenos y defensas químicas", "parásitos", "orientarse y navegar",
                    "construir (nidos, presas, termiteros)", "el cortejo y las señales", "especies invasoras y equilibrios rotos",
                    "la vida en las profundidades y a oscuras", "la vida en el desierto", "comunicarse (cantos, bailes, olores)",
                    "regenerarse, dormir e hibernar"]),
    "inventos": ("Inventos", "💡", "inventores, patentes y objetos con una historia detrás",
                 "por qué un objeto corriente es como es y el problema que resolvía",
                 ["objetos de casa", "transporte", "materiales", "inventos por accidente", "patentes y peleas por ellas",
                  "herramientas", "comida y conservación", "medición y relojes", "la ropa y sus cierres",
                  "la escritura, el papel y la imprenta", "la luz y la electricidad en casa", "el frío y el calor (neveras, estufas)",
                  "la seguridad (cerraduras, cinturones, cascos)", "los envases y el embalaje", "la música y el sonido grabado",
                  "la fotografía y las imágenes", "inventos que su inventor no supo vender", "formatos que ganaron sin ser el mejor",
                  "la limpieza y la higiene", "juguetes y juegos", "el dinero y sus máquinas (cajeros, códigos de barras)"]),
    "mente": ("Psicología", "🧠", "psicología, sesgos, persuasión y experimentos sociales",
              "un sesgo o un efecto de la mente que ahora reconoce en sí mismo",
              ["sesgos al decidir", "la memoria", "la persuasión y la publicidad", "la presión del grupo", "los hábitos",
               "la percepción", "la motivación", "la negociación", "la atención y lo que no vemos",
               "las recompensas que salen al revés", "la obediencia y la autoridad", "el ancla y los precios",
               "la aversión a la pérdida", "el exceso de confianza y los expertos", "las expectativas y el placebo",
               "las primeras impresiones y los estereotipos", "la fuerza de voluntad y la tentación", "decidir en grupo",
               "aprender y practicar", "el miedo y el riesgo mal medido", "los patrones que vemos donde solo hay azar"]),
    "guerra": ("Guerra", "⚔️", "estrategia militar, espías, engaños y batallas",
               "la idea de estrategia que decidió el resultado, y que vale fuera de la guerra",
               ["engaños y señuelos", "espionaje y códigos", "logística", "asedios y fortificaciones", "la guerra en el mar",
                "la guerra en el aire", "estrategia contra un enemigo mayor", "inventos militares", "el clima y el terreno",
                "los mapas, la información y el reconocimiento", "la propaganda y la guerra psicológica",
                "la medicina y la higiene en campaña", "los mensajes y las comunicaciones", "el camuflaje",
                "los bloqueos y la economía de guerra", "la estadística aplicada a la guerra", "la guerra de guerrillas",
                "los errores de mando", "los animales en la guerra", "la disuasión y los faroles"]),
}
# Un empujón para que dos ideas seguidas no salgan del mismo sitio ni con la misma clase de protagonista. Todos caben en
# cualquier nicho; va detrás de «que sea una historia …» y es solo una sugerencia («si te sirve»).
ANGULOS = ["de antes de 1900", "de la primera mitad del siglo XX", "de los años 50 a 80", "de los últimos treinta años",
           "de Asia", "de América Latina", "de África o de Oriente Medio", "de Europa del Este o de Rusia", "de Oceanía",
           "de un país pequeño", "de una ciudad pequeña o de un pueblo", "protagonizada por una mujer",
           "protagonizada por alguien que no era del oficio (un aficionado, un forastero)",
           "protagonizada por alguien muy joven o de poco rango", "con un grupo de protagonista (una tripulación, un pueblo, un equipo)",
           "con una gran empresa o una institución enfrente", "en la que quien se oponía era su jefe, su socio o su familia",
           "que se decidió en un juicio, un concurso o una apuesta", "que empezó con un error o un accidente",
           "que pasó en el mar, en una mina, en una fábrica o en el campo"]
# y, en los nichos donde cabe una historia antigua, las épocas de siempre
ANGULOS_ANTIGUOS = ["de la Antigüedad", "de la Edad Media", "de los siglos XVI a XVIII", "del siglo XIX"]
CON_PASADO = {"finanzas", "ciencia", "historia", "salud", "crimen", "inventos", "guerra"}

_cerrojo = threading.Semaphore(4)          # cuatro a la vez; las demás esperan su turno (cada una es un CLI de Claude)
_cerrojo_barajas = threading.Lock()
_cerrojo_registro = threading.Lock()


def lista() -> list[dict]:
    return [{"clave": k, "nombre": x[0], "emoji": x[1]} for k, x in NICHOS.items()]


def _receta() -> str:
    """§ 3.1 y § 3.2 de la biblia, sin lo que apunta al material de estudio privado."""
    texto = BIBLIA.read_text(encoding="utf-8") if BIBLIA.is_file() else ""
    m = re.search(r"### 3\.1.*?(?=### 3\.3)", texto, re.S)
    trozo = m.group(0) if m else ""
    return "\n".join(l for l in trozo.splitlines() if "referencias/" not in l).strip()


# ------------------------------------------------------------------------------------------------ las barajas

def _saca(baraja: str, cartas: list[str]) -> str:
    """La siguiente carta de una baraja guardada en disco: salen todas, en un orden al azar propio de esta instalación, antes
    de que se repita ninguna. Al acabarse se baraja de nuevo, sin empezar por la última que salió."""
    with _cerrojo_barajas:
        todas = lee_json(BARAJAS, {})
        if not isinstance(todas, dict):
            todas = {}
        b = todas.get(baraja)
        if not isinstance(b, dict):
            b = {}
        quedan = [c for c in (b.get("quedan") or []) if c in cartas]
        if not quedan:
            quedan = random.sample(cartas, len(cartas))
            if len(quedan) > 1 and quedan[0] == b.get("ultima"):
                quedan.append(quedan.pop(0))
        carta = quedan.pop(0)
        todas[baraja] = {"quedan": quedan, "ultima": carta}
        try:
            escribe_json(BARAJAS, todas)
        except OSError:
            pass                                   # sin disco, al menos esta carta ha salido al azar
        return carta


def _angulos(nicho: str) -> list[str]:
    return ANGULOS + (ANGULOS_ANTIGUOS if nicho in CON_PASADO else [])


# ------------------------------------------------------------------------------------------------ la memoria

_VACIAS = {"el", "la", "los", "las", "un", "una", "unos", "unas", "de", "del", "al", "y", "e", "o", "en", "con", "por", "para",
           "que", "su", "sus", "se", "the", "a", "an", "of", "and", "le", "les", "der", "die", "das", "des", "du", "il", "lo",
           "como", "cuando", "donde", "desde", "hasta", "entre", "sobre", "tras", "ante", "este", "esta", "esos", "esas", "mas"}
_PARTICULAS = {"de", "del", "la", "las", "los", "von", "van", "der", "den", "da", "di", "do", "dos", "du", "le", "al", "el",
               "bin", "ibn", "ben", "y", "e", "mac", "st", "san", "santa"}


def _norma(texto: str) -> str:
    t = unicodedata.normalize("NFKD", texto or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", t).strip()


def _palabras(texto: str) -> set[str]:
    return {p for p in _norma(texto).split() if len(p) >= 4 and p not in _VACIAS}


def _apellidos(protagonista: str) -> set[str]:
    """Los apellidos de quienes protagonizan, si son personas con nombre y apellido («el físico Robert H. Goddard» →
    goddard; «Lazzaro Spallanzani y Donald Griffin» → los dos). De un grupo o de alguien sin nombre («unos artilleros
    israelíes») no sale nada: ahí se compara el suceso."""
    salida: set[str] = set()
    racha: list[str] = []

    def cierra():
        if len(racha) >= 2:
            salida.add(_norma(racha[-1]))
        racha.clear()

    for trozo in re.split(r"([,;:()«»\"&/]|\s+)", protagonista or ""):
        p = trozo.strip()
        if not p:
            continue
        n = _norma(p)
        if p in ",;:()«»\"":                       # tras una coma o un paréntesis ya no hay nombre: es quién era
            break
        if p in "&/" or n in ("y", "e", "and"):
            cierra()
        elif p[:1].isupper() and n and n not in _VACIAS:
            racha.append(p)
        elif racha and n in _PARTICULAS:
            continue                               # «de», «von»: el nombre sigue
        else:
            cierra()
    cierra()
    return salida


def _historia(evitar: list[str]) -> list[dict]:
    """Lo ya propuesto o hecho en esta instalación, de lo más viejo a lo más nuevo: las ideas que ha dado el generador (con su
    ficha) y los textos que manda el panel (lo que cuentan los vídeos que hay y las ideas a medio escribir)."""
    hist = []
    for f in lineas_json(REGISTRO):
        ficha = f.get("ficha")
        if not isinstance(ficha, dict):
            ficha = {}
        if f.get("idea") or ficha:
            hist.append({"nicho": f.get("nicho") or "", "texto": str(f.get("idea") or ""),
                         "protagonista": str(ficha.get("protagonista") or ""), "suceso": str(ficha.get("suceso") or ""),
                         "mecanismo": str(ficha.get("mecanismo") or "")})
    vistos = {_norma(h["texto"])[:70] for h in hist if h["texto"]}
    for t in evitar or []:
        t = re.sub(r"\s+", " ", str(t or "")).strip()
        if t and _norma(t)[:70] not in vistos:
            vistos.add(_norma(t)[:70])
            hist.append({"nicho": "", "texto": t, "protagonista": "", "suceso": "", "mecanismo": ""})
    return hist


def _hechas(hist: list[dict], nicho: str, tope: int = 120) -> str:
    """La lista de «ya hechas» que lee el modelo: primero las del mismo nicho, de la más nueva a la más vieja."""
    orden = [h for h in reversed(hist) if h["nicho"] == nicho] + [h for h in reversed(hist) if h["nicho"] != nicho]
    lineas = []
    for h in orden[:tope]:
        if h["protagonista"] or h["suceso"]:
            lineas.append(f"- {h['protagonista'] or 'sin nombre'}: {h['suceso']}" + (f" ({h['mecanismo']})" if h["mecanismo"] else ""))
        else:
            lineas.append("- " + h["texto"][:240])
    return "\n".join(lineas) or "- (ninguna)"


def _repite(ficha: dict, hist: list[dict]) -> dict | None:
    """¿Cuenta lo mismo que una anterior? Sin modelo: el mismo apellido, o un suceso dicho casi con las mismas palabras."""
    apellidos = _apellidos(ficha.get("protagonista") or "")
    suceso = _palabras(ficha.get("suceso") or "")
    for h in hist:
        if h["protagonista"] or h["suceso"]:
            if apellidos & _apellidos(h["protagonista"]):
                return h
            otro = _palabras(h["suceso"])
            if suceso and otro and len(suceso & otro) / len(suceso | otro) >= 0.5:
                return h
        elif {a for a in apellidos if len(a) >= 5} & set(_norma(h["texto"]).split()):
            return h
    return None


def de_videos(carpetas: list[Path] | None = None) -> list[str]:
    """Lo que cuentan los vídeos de esta instalación, también los de la papelera (si se borró, no se quiere otra vez): la idea
    del encargo o, si se hizo con solo un nicho o un enlace, el principio de su guion."""
    if carpetas is None:
        carpetas = [d for raiz in (VIDEOS, DATOS / "papelera") if raiz.is_dir() for d in raiz.iterdir() if d.is_dir()]
    salida = []
    for v in carpetas:
        e = lee_json(v / "encargo.json", {}) or {}
        idea = str(e.get("idea") or "").strip()
        if len(idea) < 60:
            try:
                idea = (idea + " " + (v / "guion.txt").read_text(encoding="utf-8", errors="replace")[:400]).strip()
            except OSError:
                pass
        if idea:
            salida.append(re.sub(r"\s+", " ", idea)[:300])
    return salida


# ------------------------------------------------------------------------------------------------ el encargo

def _prompt(nicho: str, idioma: str, hist: list[dict], tema: str, angulo: str, numero: int, repetida: dict | None = None) -> str:
    nombre, _, deque, se_lleva, _temas = NICHOS[nicho]
    lengua = IDIOMAS.get(idioma, {}).get("guion") or "español de España"
    otra_vez = ""
    if repetida:
        otra_vez = (f"\nLa que acabas de proponer ({repetida.get('protagonista') or 'esa'}: {repetida.get('suceso') or ''}) "
                    "ya está hecha: tiene que ser otra historia, con otro protagonista.\n")
    return f"""Propón UNA idea para un short animado narrado de unos 55 segundos para un canal de «{nombre}» ({deque}).

Lo que manda es el canal: quien lo vea tiene que llevarse {se_lleva}. La historia es el vehículo, no el tema: si solo roza
el nicho (pasa por allí, pero al acabar no se ha aprendido nada de «{nombre}»), no vale; busca otra. El mecanismo que
explica la historia (el punto 3 de la receta) tiene que ser precisamente esa idea del canal.

Para repartir los temas, hoy toca «{tema}»: busca historias reales que lo enseñen. Si no encuentras buenas de ese tema,
otras del mismo canal. Si te sirve, que sea una historia {angulo}; si no, de donde encaje.

La historia tiene que ser REAL y comprobable en fuentes públicas (nada inventado ni dudoso: si no estás seguro de quién lo
hizo, dónde y cuándo, descártala), poco conocida para el gran público, y cumplir la receta del formato:

<receta>
{_receta()}
</receta>

Estas ya están hechas. No repitas ninguna, ni otra con el mismo protagonista, el mismo suceso o el mismo mecanismo:
{_hechas(hist, nicho)}
{otra_vez}
Cómo se elige, para que no salga siempre la primera que viene a la cabeza:
1. Apunta {CANDIDATAS} candidatas distintas entre sí (otro protagonista y, si puede ser, otro país u otra época; no variantes de
   la misma), una por línea y en menos de 15 palabras: quién, qué hizo, dónde y cuándo. Las {CANDIDATAS} tienen que cumplir las
   cuatro cosas de la receta.
2. Desarrolla la número {numero}. Si al escribirla ves que le falta alguna de las cuatro cosas, que solo roza el canal o que
   no estás seguro de que sea verdad, pasa a la siguiente de la lista.

Escribe en {lengua}. Devuelve exactamente estos tres bloques, con sus tres etiquetas tal cual, sin markdown y sin explicar
lo que haces:

CANDIDATAS
(las {CANDIDATAS}, numeradas)
IDEA
(sin título y sin comillas: primero el gancho, una frase con uno de los moldes buenos; luego, en un solo párrafo de 4 a 6
frases, quién hizo qué, quién se rió o se opuso, el mecanismo real explicado con una comparación de andar por casa (ahí va lo
que se aprende) y el remate. Como mucho 130 palabras)
FICHA
protagonista: (nombre y apellido de quien lo hizo; si fue un grupo, cuál)
suceso: (qué pasó, dónde y en qué año, en menos de 14 palabras)
mecanismo: (la idea que se aprende, en menos de 7 palabras)"""


def _trocea(texto: str) -> tuple[str, dict, list[str]]:
    """La respuesta, en sus tres bloques: la idea limpia (lo único que ve quien usa el panel), la ficha y las candidatas. Si
    el modelo no pone las etiquetas, la idea es todo lo que no sea lista ni ficha."""
    idea: list[str] = []
    cand: list[str] = []
    ficha: list[str] = []
    bloque, etiquetada = idea, False
    for linea in (texto or "").replace("\r", "").split("\n"):
        m = re.match(r"^\W*(CANDIDATAS|IDEA|FICHA)\b\W*(.*)$", linea.strip())
        if m and (not m.group(2) or m.group(1) == "IDEA"):
            bloque = {"CANDIDATAS": cand, "IDEA": idea, "FICHA": ficha}[m.group(1)]
            if m.group(1) == "IDEA":
                etiquetada = True
                idea.clear()                      # lo de antes de la etiqueta no era la idea
                if m.group(2).strip():
                    idea.append(m.group(2).strip())
            continue
        bloque.append(linea.rstrip())
    if not etiquetada:                            # sin etiqueta: fuera las líneas numeradas del principio
        while idea and (not idea[0].strip() or re.match(r"^\s*\d+[.)]\s", idea[0])):
            idea.pop(0)
    datos = {}
    for linea in ficha:
        m = re.match(r"^\W*(protagonista|suceso|mecanismo)\W*[:：]\s*(.+)$", linea.strip(), re.I)
        if m:
            valor = m.group(2).strip()
            if valor.startswith("(") and valor.endswith(")"):     # si el modelo deja los paréntesis de la plantilla
                valor = valor[1:-1].strip()
            datos[m.group(1).lower()] = valor[:160]
    limpia = re.sub(r"\n{3,}", "\n\n", "\n".join(idea)).strip()
    limpia = re.sub(r"^\s*[\"“«]|[\"”»]\s*$", "", limpia).strip()
    return limpia, datos, [c.strip() for c in cand if c.strip()]


def _llama(claude: str | None, modelo: str, entorno: dict, prompt: str, limite: float = SEGUNDOS) -> tuple[str, dict]:
    import ia
    sistema = ("Eres el guionista jefe de un canal de shorts animados que enseña con historias reales con "
               "un giro. Escribes ideas concretas, verdaderas, fáciles de dibujar y de las que se sale "
               "sabiendo algo del tema del canal.")
    return ia.llama_idea(modelo, prompt, sistema, entorno_claude=entorno or None, limite=limite, sin_ventana=SIN_VENTANA)


def genera(cuenta: Path | None, claude: str | None, entorno: dict, nicho: str, idioma: str, modelo: str,
           evitar: list[str]) -> dict:
    import ia
    if nicho == "sorpresa" or nicho not in NICHOS:
        nicho = _saca("nichos", list(NICHOS))
    if not ia.es_modelo_valido(modelo):
        modelo = ia.modelo_defecto(cuenta)
    prov = ia.proveedor_de(modelo)
    if prov == "claude":
        if not claude:
            raise RuntimeError("No encuentro el CLI de Claude en esta máquina")
        if cuenta is None and not ia.disponibles(None).get("claude", {}).get("listo"):
            raise RuntimeError("Conecta Claude primero o elige otro modelo (Codex, OpenCode, Antigravity, Gemini)")
    else:
        if not ia.binario(prov):
            raise RuntimeError(f"No encuentro el CLI de {ia.PROVEEDORES_INFO.get(prov, {}).get('nombre', prov)} en esta máquina")
    if not _cerrojo.acquire(timeout=120):
        raise RuntimeError("Hay muchas ideas pensándose a la vez: prueba otra vez en un momento")
    t0 = time.time()
    try:
        tema = _saca("temas:" + nicho, NICHOS[nicho][4])
        angulo = _saca("angulos:" + ("pasado" if nicho in CON_PASADO else "hoy"), _angulos(nicho))
        numero = int(_saca("candidata", [str(i) for i in range(1, CANDIDATAS + 1)]))
        coste, repetida, intentos = 0.0, None, 0
        while True:
            intentos += 1
            limite = SEGUNDOS if intentos == 1 else max(60.0, TOPE_TOTAL - (time.time() - t0))
            texto, d = _llama(claude, modelo, entorno, _prompt(nicho, idioma, _historia(evitar), tema, angulo, numero, repetida),
                              limite)
            coste += float(d.get("total_cost_usd") or 0)
            idea, ficha, _candidatas = _trocea(texto)
            if not idea:
                raise RuntimeError("Claude no ha dado una idea: prueba otra vez")
            with _cerrojo_registro:               # otra idea pedida a la vez puede haber acabado mientras tanto
                repetida = _repite(ficha, _historia(evitar)) if ficha else None
                if repetida is None or intentos >= 2:
                    apunta_linea(REGISTRO, {"ts": round(time.time()), "nicho": nicho, "modelo": modelo, "idioma": idioma,
                                            "segundos": round(time.time() - t0, 1), "coste_api_usd": round(coste, 6),
                                            "cuenta": str(cuenta), "tema": tema, "angulo": angulo, "candidata": numero,
                                            "intentos": intentos, "ficha": ficha, "idea": idea[:900]})
                    break
            repetida = ficha                      # se lo decimos, y que desarrolle la siguiente de su lista
            numero = numero % CANDIDATAS + 1
        return {"idea": idea, "nicho": nicho, "segundos": round(time.time() - t0, 1), "ficha": ficha}
    finally:
        _cerrojo.release()
