"""La música y los efectos de un short, de la biblioteca de sonido de la fábrica: buscarlos, meterlos en el vídeo y apuntar
su crédito. Sin red y sin claves.

    python sonido.py musica --animo travieso [--dur 60] [--n 10] [--extra "pizzicato"] [--rapida|--lenta]
    python sonido.py efectos "whoosh fast" [--min 0.1] [--max 1.5] [--n 10] [--familia transiciones]
    python sonido.py bajar <musica_123|efecto_456> <carpeta del vídeo> [--como golpe]   lo copia a <carpeta>/audio/ y lo
                                                                                       apunta en <carpeta>/creditos.json
    python sonido.py ver <clave>                                                       la ficha entera
    python sonido.py animos | familias                                                 los ánimos, y lo que hay en la biblioteca

La biblioteca inicial se genera localmente al instalar. Se puede ampliar con material propio y licencias verificadas.

Las palabras de búsqueda, en inglés. Primero sale lo que lleva todas; si es poco, lo que lleva alguna. Se ordena por lo que
encaja (el título y las etiquetas pesan más que la descripción) y, entre parecidos, por lo más usado.

Casi todo pide atribución: `creditos.json` lleva título, autor y licencia de cada cosa que entra en el vídeo, y de ahí sale
el texto de la descripción (`mezcla.py`). En el vídeo no se pone ningún crédito.
"""
from __future__ import annotations

import json
import math
import os
import re
import shutil
import sqlite3
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SONIDOS = Path(os.environ.get("FABRICA_SONIDOS") or RAIZ / "sonidos")
DB = SONIDOS / "sonido.db"

# El fondo de este formato es ligero y juguetón, y va muy por debajo de la voz: acompaña, no protagoniza.
ANIMOS = {
    "travieso": "funny quirky playful", "sigiloso": "sneaky mysterious pizzicato", "aventura": "adventure cinematic upbeat",
    "epico": "epic orchestral cinematic", "tension": "tense suspense", "misterio": "mysterious ambient dark",
    "tecnologico": "electronic synth technology", "elegante": "jazz lounge classy", "antiguo": "medieval folk acoustic",
    "western": "western country guitar", "oriental": "asian oriental traditional", "alegre": "happy upbeat ukulele",
    "melancolico": "melancholic piano", "sobrio": "documentary ambient",
}


def _con() -> sqlite3.Connection:
    if not DB.is_file():
        sys.exit(f"No está la biblioteca de sonido ({DB}). Ejecutá de nuevo el "
                 "instalador o python herramientas/biblioteca.py preparar <origen> sonidos")
    c = sqlite3.connect(f"file:{DB.as_posix()}?mode=ro", uri=True, timeout=30)
    c.row_factory = sqlite3.Row
    return c


def _consulta(texto: str, une: str) -> str:
    palabras = [p for p in re.findall(r"\w+", texto.lower()) if len(p) > 1]
    return f" {une} ".join(f'"{p}"*' for p in palabras)


def _busca(c: sqlite3.Connection, tabla: str, texto: str, donde: str, params: list, pesos: str, n: int) -> list[tuple]:
    """[(¿solo con alguna palabra?, fila)]: primero lo que lleva todas; si no llega a n, lo que lleva alguna."""
    vistos, salida = set(), []
    for une in ("AND", "OR"):
        q = _consulta(texto, une)
        if not q:
            break
        filas = c.execute(f"""select t.*, bm25({tabla}_fts, {pesos}) as encaje from {tabla}_fts
                              join {tabla} t on t.clave = {tabla}_fts.clave
                              where {tabla}_fts match ? {donde} order by encaje limit 300""", [q, *params]).fetchall()
        for f in filas:
            if f["clave"] not in vistos:
                vistos.add(f["clave"])
                salida.append((une == "OR", f))
        if len(salida) >= n:
            break
    return salida


def _ficha(f: sqlite3.Row, tabla: str) -> dict:
    d = dict(f)
    d.pop("encaje", None)
    d["tipo"] = "musica" if tabla == "musica" else "efecto"
    for k in ("etiquetas", "generos", "caracter", "instrumentos", "categorias"):
        if k in d:
            d[k] = [x for x in re.split(r"[|\s]+", d[k] or "") if x]
    return d


def buscar_musica(animo: str = "travieso", duracion_s: float = 60, cuantas: int = 10, extra: str = "",
                  velocidad: str | None = None) -> list[dict]:
    etiquetas = f"{ANIMOS.get(animo, animo)} {extra}".strip()
    c = _con()
    donde, params = "and t.duracion >= ?", [min(45.0, duracion_s * 0.6)]
    if velocidad == "rapida":
        donde += " and t.velocidad in ('high', 'veryhigh')"
    elif velocidad == "lenta":
        donde += " and t.velocidad in ('verylow', 'low')"
    filas = _busca(c, "musica", etiquetas, donde, params, "0, 1.5, 4.0, 3.0, 2.0, 2.0, 0.5", max(cuantas, 30))
    filas.sort(key=lambda x: (x[0], x[1]["encaje"] + 0.002 * (x[1]["rango"] or 500)))
    return [_ficha(f, "musica") for _, f in filas[:cuantas]]


def buscar_efectos(consulta: str, dur_min: float = 0.1, dur_max: float = 4.0, cuantos: int = 10,
                   familia: str | None = None) -> list[dict]:
    c = _con()
    donde = "and t.duracion between ? and ?"
    params: list = [dur_min, dur_max]
    if familia:
        donde += " and t.familia = ?"
        params.append(familia)
    filas = _busca(c, "efectos", consulta, donde, params, "0, 4.0, 5.0, 2.0, 1.0, 0.6", cuantos)
    # lo que encaja manda; entre parecidos, lo más usado (lo que ya se sabe que suena bien)
    filas.sort(key=lambda x: (x[0], x[1]["encaje"] - 0.35 * math.log1p(x[1]["usos"] or 0)))
    return [_ficha(f, "efectos") for _, f in filas[:cuantos]]


def ficha(clave: str) -> dict | None:
    tabla = "musica" if clave.startswith("musica_") else "efectos"
    f = _con().execute(f"select * from {tabla} where clave = ?", (clave,)).fetchone()
    return _ficha(f, tabla) if f else None


def bajar(clave: str, video: Path, como: str | None = None) -> Path:
    f = ficha(clave)
    if not f:
        sys.exit(f"no está en la biblioteca: {clave} (búscalo con musica o efectos)")
    origen = SONIDOS / f["archivo"]
    if not origen.is_file():
        sys.exit(f"{clave}: falta su fichero en la biblioteca ({origen})")
    destino = video / "audio" / f"{como or ('musica' if f['tipo'] == 'musica' else clave)}{origen.suffix}"
    destino.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(origen, destino)
    ruta = video / "creditos.json"
    creditos = json.loads(ruta.read_text(encoding="utf-8")) if ruta.exists() else []
    creditos = [x for x in creditos if x.get("archivo") != destino.name]
    creditos.append({"archivo": destino.name, "tipo": f["tipo"], "clave": clave, "titulo": f["titulo"], "autor": f["autor"],
                     "licencia": f["licencia"], "licencia_url": f["licencia_url"]})
    ruta.write_text(json.dumps(creditos, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return destino


def _arg(nombre: str, defecto: str | None = None) -> str | None:
    return sys.argv[sys.argv.index(nombre) + 1] if nombre in sys.argv else defecto


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    orden = sys.argv[1]
    if orden == "animos":
        for k, v in ANIMOS.items():
            print(f"{k:13} {v}")
    elif orden == "musica":
        vel = "rapida" if "--rapida" in sys.argv else "lenta" if "--lenta" in sys.argv else None
        for f in buscar_musica(_arg("--animo", "travieso") or "travieso", float(_arg("--dur", "60") or 60),
                               int(_arg("--n", "10") or 10), _arg("--extra", "") or "", vel):
            print(f"{f['clave']:15} {f['duracion']:4.0f} s  {f['licencia']:13} {f['velocidad'] or '':8} {f['titulo'][:34]:34} · "
                  f"{f['autor'][:20]:20} {'/'.join(f['generos'][:2])} {'/'.join(list(dict.fromkeys(f['caracter'] + f['etiquetas']))[:4])}")
    elif orden == "efectos" and len(sys.argv) > 2:
        for f in buscar_efectos(sys.argv[2], float(_arg("--min", "0.1") or 0.1), float(_arg("--max", "4") or 4),
                                int(_arg("--n", "10") or 10), _arg("--familia")):
            print(f"{f['clave']:15} {f['duracion']:5.2f} s  {f['licencia']:11} {f['familia'] or '':12} {f['titulo'][:40]:40} "
                  f"{' '.join(f['etiquetas'][:5])}")
    elif orden == "bajar" and len(sys.argv) > 3:
        d = bajar(sys.argv[2], Path(sys.argv[3]).resolve(), _arg("--como"))
        print(f"{d} (apuntado en creditos.json)")
    elif orden == "ver" and len(sys.argv) > 2:
        f = ficha(sys.argv[2]) or sys.exit(f"no está: {sys.argv[2]}")
        for k, v in f.items():
            print(f"{k:13} {' '.join(v) if isinstance(v, list) else v}")
    elif orden == "familias":
        c = _con()
        for fam, n, dmin, dmax in c.execute("select familia, count(*), min(duracion), max(duracion) from efectos "
                                            "group by familia order by 2 desc"):
            print(f"efectos  {fam or '-':13} {n:5}  ({dmin:.1f}-{dmax:.1f} s)")
        cuenta: dict[str, int] = {}
        for (e,) in c.execute("select etiquetas from musica"):
            for x in re.split(r"[|\s]+", e or ""):
                if x:
                    cuenta[x] = cuenta.get(x, 0) + 1
        print("música   " + ", ".join(f"{k} {v}" for k, v in sorted(cuenta.items(), key=lambda x: -x[1])[:60]))
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
