"""La biblioteca de sonido de la fábrica (`sonidos/`): cómo se hace y cómo se lleva a una VPS.

    python herramientas/biblioteca.py preparar <biblioteca de origen> [sonidos]   la hace a partir de una ya bajada
    python herramientas/biblioteca.py empaquetar <carpeta de salida> [sonidos]    sonidos.tar y sonidos.version, para el
                                                                                  instalador (que los baja de su ORIGEN)
    python herramientas/biblioteca.py estado [sonidos]

`preparar` lee el `sonido.db` de una biblioteca ya bajada (sus tablas `musica` y `efectos`, con título, autor, licencia,
etiquetas y el fichero de cada cosa) y deja en `sonidos/` una copia limpia: solo lo que tiene fichero y licencia que deja
usarlo en un vídeo que gana dinero (CC0, BY, BY-SA), con claves propias (`musica_<n>`, `efecto_<n>`), sin los enlaces de
dónde se bajó (ni en las descripciones: fuera el HTML, los enlaces y el nombre de los sitios de origen, que se sacan de
los propios enlaces de la biblioteca), con su índice de búsqueda (FTS5) y su `INDICE.md`. Los ficheros se enlazan en vez de copiarse cuando están
en el mismo disco, así que no ocupan el doble; los que llevan el sitio de origen en sus etiquetas ID3 se copian sin ellas. Lo que la busca y la mete en un vídeo es `herramientas/sonido.py`.
"""
from __future__ import annotations

import hashlib
import html
import os
import re
import shutil
import sqlite3
import sys
import tarfile
import time
from pathlib import Path
from urllib.parse import urlparse

RAIZ = Path(__file__).resolve().parent.parent
LIBRES = ("publicdomain/zero", "licenses/by/", "licenses/by-sa/")

ESQUEMA = """
create table musica (clave text primary key, titulo text, autor text, album text, duracion real, licencia text,
                     licencia_url text, generos text, instrumentos text, caracter text, velocidad text, etiquetas text,
                     rango integer, archivo text, bytes integer);
create table efectos (clave text primary key, titulo text, autor text, duracion real, licencia text, licencia_url text,
                      etiquetas text, descripcion text, familia text, categorias text, usos integer, valoracion real,
                      archivo text, bytes integer);
create virtual table musica_fts using fts5(clave unindexed, titulo, etiquetas, generos, caracter, instrumentos, autor);
create virtual table efectos_fts using fts5(clave unindexed, titulo, etiquetas, categorias, familia, descripcion);
"""


def licencia_corta(url: str) -> str:
    u = (url or "").lower()
    version = (re.search(r"/(\d+\.\d+)", u) or [None, ""])[1]
    if "publicdomain/zero" in u:
        return "CC0"
    for corta in ("by-sa", "by"):
        if f"/licenses/{corta}/" in u:
            return f"CC {corta.upper()} {version}".strip()
    return url


def _sitios(o: sqlite3.Connection) -> list[str]:
    """Los nombres de los sitios de donde salió la biblioteca de origen, sacados de sus propios enlaces (pagina, descarga)."""
    nombres: set[str] = set()
    for tabla in ("musica", "efectos"):
        cols = {r[1] for r in o.execute(f"pragma table_info({tabla})")}
        for col in ("pagina", "descarga") if {"pagina", "descarga"} <= cols else ():
            for (u,) in o.execute(f"select {col} from {tabla} where {col} like 'http%' limit 2000"):
                partes = (urlparse(u).hostname or "").split(".")
                if len(partes) >= 2 and len(partes[-2]) > 3:
                    nombres.add(partes[-2].lower())
    return sorted(nombres)


def _limpiador(sitios: list[str]):
    """Quita del texto el HTML, los enlaces y el nombre de los sitios de origen."""
    # sin \b: el nombre también sale pegado a otras palabras («sonidosdeX», «X_community»)
    nombre = re.compile(r"\w*(" + "|".join(map(re.escape, sitios)) + r")\w*", re.I) if sitios else None
    enlace = re.compile(r"\bhttps?\S*|www\.\S+|\b[\w.-]+\.(org|com|net|edu|io)\b\S*", re.I)

    def limpia(texto: str | None) -> str:
        # las descripciones vienen cortadas: también una etiqueta que se queda abierta al final
        t = html.unescape(re.sub(r"<[^>]*>|<[^>]*$", " ", texto or ""))
        t = enlace.sub(" ", t)
        if nombre:
            t = nombre.sub(" ", t)
        t = re.sub(r"\(\s*\)|\[\s*\]", " ", t)
        return re.sub(r"\s+", " ", t).strip(" ,;:-")

    def nombra(texto: str | None) -> bool:
        return bool(nombre and nombre.search(texto or ""))

    return limpia, nombra


def _enlaza(origen: Path, destino: Path) -> None:
    if destino.exists() and destino.stat().st_size == origen.stat().st_size:
        return
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.unlink(missing_ok=True)
    try:
        os.link(origen, destino)
    except OSError:
        shutil.copyfile(origen, destino)


def _sin_etiquetas(datos: bytes) -> bytes:
    """El MP3 sin sus etiquetas ID3 (la v2 del principio, una o varias, y la v1 del final): solo el audio."""
    while datos[:3] == b"ID3" and len(datos) > 10:
        tam = ((datos[6] & 0x7F) << 21) | ((datos[7] & 0x7F) << 14) | ((datos[8] & 0x7F) << 7) | (datos[9] & 0x7F)
        datos = datos[10 + tam + (10 if datos[5] & 0x10 else 0):]
    if datos[-128:-125] == b"TAG":
        datos = datos[:-128]
    return datos


def _pon(origen: Path, destino: Path, marcas: list[bytes]) -> int:
    """Pone el fichero en la biblioteca: enlazado si está limpio; si sus etiquetas nombran el sitio de origen, una copia sin
    ellas (el audio, igual). Devuelve lo que ocupa."""
    with origen.open("rb") as fh:
        cabeza = fh.read(65536).lower()
        fh.seek(max(0, origen.stat().st_size - 128))
        cola = fh.read().lower()
    if not any(m in cabeza or m in cola for m in marcas):
        _enlaza(origen, destino)
        return destino.stat().st_size
    limpio = _sin_etiquetas(origen.read_bytes())
    if not (destino.exists() and destino.stat().st_size == len(limpio) and destino.stat().st_nlink == 1):
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.unlink(missing_ok=True)
        destino.write_bytes(limpio)
    return len(limpio)


def preparar(origen: Path, destino: Path) -> None:
    fuente = origen / "sonido.db"
    if not fuente.is_file():
        sys.exit(f"no hay {fuente}")
    o = sqlite3.connect(f"file:{fuente.as_posix()}?mode=ro", uri=True, timeout=30)
    o.row_factory = sqlite3.Row
    destino.mkdir(parents=True, exist_ok=True)
    nueva = destino / "sonido.db.nueva"
    nueva.unlink(missing_ok=True)
    d = sqlite3.connect(nueva)
    d.executescript(ESQUEMA)
    vivos: set[Path] = set()
    cuenta = {"musica": 0, "efectos": 0, "fuera": 0}
    sitios = _sitios(o)
    limpia, nombra = _limpiador(sitios)
    marcas = [x.encode() for x in sitios]

    for f in o.execute("select * from musica where bytes > 0"):
        archivo = origen / f["archivo"]
        if (not archivo.is_file() or not any(x in (f["licencia_url"] or "") for x in LIBRES)
                or nombra(f["titulo"]) or nombra(f["autor"])):
            cuenta["fuera"] += 1
            continue
        clave, rel = f"musica_{f['id']}", f"musica/{f['id']}{archivo.suffix}"
        tam = _pon(archivo, destino / rel, marcas)
        vivos.add(destino / rel)
        d.execute("insert into musica values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                  (clave, f["titulo"], f["autor"], limpia(f["album"]), float(f["duracion"] or 0),
                   licencia_corta(f["licencia_url"]), f["licencia_url"], limpia(f["generos"]), limpia(f["instrumentos"]),
                   limpia(f["caracter"]), f["velocidad"], limpia(f["etiquetas"]), int(f["rango"] or 500), rel, tam))
        d.execute("insert into musica_fts values (?,?,?,?,?,?,?)",
                  (clave, f["titulo"], limpia(f["etiquetas"]), limpia(f["generos"]), limpia(f["caracter"]),
                   limpia(f["instrumentos"]), f["autor"]))
        cuenta["musica"] += 1

    for f in o.execute("select * from efectos where bytes > 0"):
        archivo = origen / f["archivo"]
        if (not archivo.is_file() or not any(x in (f["licencia_url"] or "") for x in LIBRES)
                or nombra(f["titulo"]) or nombra(f["autor"])):
            cuenta["fuera"] += 1
            continue
        familia = f["familia"] or "otros"
        clave, rel = f"efecto_{f['id']}", f"efectos/{familia}/{f['id']}{archivo.suffix}"
        tam = _pon(archivo, destino / rel, marcas)
        vivos.add(destino / rel)
        d.execute("insert into efectos values (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                  (clave, f["titulo"], f["autor"], float(f["duracion"] or 0), licencia_corta(f["licencia_url"]),
                   f["licencia_url"], limpia(f["etiquetas"]), limpia(f["descripcion"]), familia, limpia(f["categorias"]),
                   int(f["descargas"] or 0), float(f["valoracion"] or 0), rel, tam))
        d.execute("insert into efectos_fts values (?,?,?,?,?,?)",
                  (clave, f["titulo"], limpia(f["etiquetas"]), limpia(f["categorias"]), familia, limpia(f["descripcion"])))
        cuenta["efectos"] += 1

    d.commit()
    d.close()
    os.replace(nueva, destino / "sonido.db")
    # lo que ya no está en el origen se quita
    for carpeta in ("musica", "efectos"):
        for p in (destino / carpeta).rglob("*") if (destino / carpeta).exists() else []:
            if p.is_file() and p not in vivos:
                p.unlink()
    huella = hashlib.sha1((destino / "sonido.db").read_bytes()).hexdigest()[:7]
    version = f"{cuenta['musica']} temas · {cuenta['efectos']} efectos · {time.strftime('%d-%m-%Y')} · {huella}"
    (destino / "VERSION").write_text(version + "\n", encoding="utf-8")
    escribe_indice(destino)
    print(f"{version} en {destino} ({cuenta['fuera']} fuera: sin fichero o con licencia que no vale)")


def escribe_indice(destino: Path) -> None:
    c = sqlite3.connect(destino / "sonido.db")
    nm, ne = c.execute("select count(*) from musica").fetchone()[0], c.execute("select count(*) from efectos").fetchone()[0]
    lic_m = c.execute("select licencia, count(*) from musica group by 1 order by 2 desc").fetchall()
    lic_e = c.execute("select licencia, count(*) from efectos group by 1 order by 2 desc").fetchall()
    familias = c.execute("select familia, count(*), min(duracion), max(duracion) from efectos group by 1 order by 2 desc").fetchall()
    etiquetas: dict[str, int] = {}
    for (e,) in c.execute("select etiquetas from musica"):
        for x in re.split(r"[|\s]+", e or ""):
            if x:
                etiquetas[x] = etiquetas.get(x, 0) + 1
    velocidades = c.execute("select velocidad, count(*) from musica group by 1 order by 2 desc").fetchall()
    lineas = [
        "# La biblioteca de sonido de la fábrica", "",
        f"{nm} temas instrumentales y {ne} efectos, todos con licencia que deja usarlos en un vídeo que gana dinero.",
        "Se busca con `python herramientas/sonido.py musica --animo <ánimo>` y `efectos \"<palabras en inglés>\" --familia <familia>`;",
        "`ver <clave>` da la ficha entera y `bajar <clave> videos/<v>` la mete en el vídeo con su crédito.", "",
        "## Música", "",
        "Licencias: " + ", ".join(f"{k} {v}" for k, v in lic_m) + ".",
        "Velocidad: " + ", ".join(f"{k or 'sin dato'} {v}" for k, v in velocidades) + " (`--rapida`, `--lenta`).", "",
        "Etiquetas (las más repetidas): " + ", ".join(f"{k} {v}" for k, v in sorted(etiquetas.items(), key=lambda x: -x[1])[:70]) + ".",
        "", "## Efectos", "",
        "Licencias: " + ", ".join(f"{k} {v}" for k, v in lic_e) + ".", "",
        "| Familia (`--familia`) | Cuántos | Duración |", "|---|---|---|",
        *[f"| {fam} | {n} | {dmin:.1f} a {dmax:.1f} s |" for fam, n, dmin, dmax in familias], "",
    ]
    (destino / "INDICE.md").write_text("\n".join(lineas), encoding="utf-8")


def empaquetar(salida: Path, sonidos: Path) -> None:
    if not (sonidos / "sonido.db").is_file():
        sys.exit(f"no hay biblioteca en {sonidos}: antes, preparar")
    salida.mkdir(parents=True, exist_ok=True)
    tar = salida / "sonidos.tar"

    def limpio(t: tarfile.TarInfo) -> tarfile.TarInfo:
        t.uid = t.gid = 0
        t.uname = t.gname = ""
        t.mode = 0o755 if t.isdir() else 0o644
        return t

    with tarfile.open(tar.with_suffix(".tar.nuevo"), "w", format=tarfile.PAX_FORMAT) as t:
        for nombre in ("VERSION", "INDICE.md", "sonido.db", "musica", "efectos"):
            t.add(sonidos / nombre, arcname=nombre, filter=limpio)
    os.replace(tar.with_suffix(".tar.nuevo"), tar)
    version = (sonidos / "VERSION").read_text(encoding="utf-8").strip()
    (salida / "sonidos.version").write_text(version + "\n", encoding="utf-8")
    print(f"{tar} ({tar.stat().st_size / 1e9:.2f} GB) · {version}")


def estado(sonidos: Path) -> None:
    if not (sonidos / "sonido.db").is_file():
        sys.exit(f"no hay biblioteca en {sonidos}")
    print((sonidos / "VERSION").read_text(encoding="utf-8").strip())
    tam = sum(p.stat().st_size for p in sonidos.rglob("*") if p.is_file())
    print(f"{tam / 1e9:.2f} GB en {sonidos}")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    a = sys.argv[1:]
    if a[:1] == ["preparar"] and len(a) >= 2:
        preparar(Path(a[1]).resolve(), Path(a[2] if len(a) > 2 else RAIZ / "sonidos").resolve())
    elif a[:1] == ["empaquetar"] and len(a) >= 2:
        empaquetar(Path(a[1]).resolve(), Path(a[2] if len(a) > 2 else RAIZ / "sonidos").resolve())
    elif a[:1] == ["estado"]:
        estado(Path(a[1] if len(a) > 1 else RAIZ / "sonidos").resolve())
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
