"""Avisos al móvil (y al ordenador) aunque el panel esté cerrado: Web Push, sin dependencias.

El navegador de cada dispositivo se da de alta (su «suscripción» es una dirección del servicio de avisos de su fabricante:
Google, Apple, Mozilla, Microsoft). Cuando pasa algo que merece avisar, el panel deja el aviso en la cola de ese dispositivo
y manda a su dirección un toque SIN contenido; el dispositivo, al recibirlo, pide su cola al panel y enseña la notificación.
Así no hay que cifrar nada para el camino (el texto nunca sale del servidor hacia terceros) y basta la biblioteca de Python.

El toque va firmado (VAPID, RFC 8292): un JWT ES256 con una clave P-256 propia de esta instalación, que se crea sola la
primera vez. La curva y la firma están aquí a mano (ECDSA con el k determinista de la RFC 6979); se usan solo para firmar
ese permiso, unas pocas veces al día.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import threading
import time
import urllib.error
import urllib.request
from urllib.parse import urlparse

from nucleo import DATOS, MARCA, lee_json

FICHERO = DATOS / "empuje.json"
# a quién escribir si el toque da problemas (lo pide la norma): la página del producto, igual en todas las instalaciones
CONTACTO = "https://github.com/axellaban/fabrica-de-shorts-ia"
# los servicios de avisos de los navegadores: no se manda nada a ningún otro sitio
SERVICIOS = ("fcm.googleapis.com", "push.services.mozilla.com", "push.apple.com", "notify.windows.com")
COLA_MAX = 8
CADUCA_S = 12 * 3600
_cerrojo = threading.RLock()

# ------------------------------------------------------------------------------------------------ la curva P-256
_P = 0xFFFFFFFF00000001000000000000000000000000FFFFFFFFFFFFFFFFFFFFFFFF
_A = _P - 3
_N = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551
_G = (0x6B17D1F2E12C4247F8BCE6E563A440F277037D812DEB33A0F4A13945D898C296,
      0x4FE342E2FE1A7F9B8EE7EB4A7C0F9E162BCE33576B315ECECBB6406837BF51F5)


def _suma(p, q):
    if p is None:
        return q
    if q is None:
        return p
    (x1, y1), (x2, y2) = p, q
    if x1 == x2:
        if (y1 + y2) % _P == 0:
            return None
        m = (3 * x1 * x1 + _A) * pow(2 * y1, -1, _P) % _P
    else:
        m = (y2 - y1) * pow(x2 - x1, -1, _P) % _P
    x3 = (m * m - x1 - x2) % _P
    return x3, (m * (x1 - x3) - y1) % _P


def _por(k: int, p):
    r = None
    while k:
        if k & 1:
            r = _suma(r, p)
        p = _suma(p, p)
        k >>= 1
    return r


def _k_determinista(d: int, h: bytes) -> int:
    """El número de un solo uso de la firma, sacado de la clave y del mensaje (RFC 6979): nunca se repite ni depende del azar."""
    x = d.to_bytes(32, "big")
    h1 = (int.from_bytes(h, "big") % _N).to_bytes(32, "big")
    v, k = b"\x01" * 32, b"\x00" * 32
    k = hmac.new(k, v + b"\x00" + x + h1, hashlib.sha256).digest()
    v = hmac.new(k, v, hashlib.sha256).digest()
    k = hmac.new(k, v + b"\x01" + x + h1, hashlib.sha256).digest()
    v = hmac.new(k, v, hashlib.sha256).digest()
    while True:
        v = hmac.new(k, v, hashlib.sha256).digest()
        n = int.from_bytes(v, "big")
        if 1 <= n < _N:
            return n
        k = hmac.new(k, v + b"\x00", hashlib.sha256).digest()
        v = hmac.new(k, v, hashlib.sha256).digest()


def firma(d: int, mensaje: bytes) -> bytes:
    """ECDSA P-256 con SHA-256: r y s, 32 bytes cada uno (el formato que quiere un JWT)."""
    h = hashlib.sha256(mensaje).digest()
    z = int.from_bytes(h, "big")
    while True:
        k = _k_determinista(d, h)
        r = _por(k, _G)[0] % _N
        s = pow(k, -1, _N) * (z + r * d) % _N
        if r and s:
            return r.to_bytes(32, "big") + s.to_bytes(32, "big")
        h = hashlib.sha256(h).digest()            # no pasa en la práctica


def verifica(publica: tuple, mensaje: bytes, f: bytes) -> bool:
    r, s = int.from_bytes(f[:32], "big"), int.from_bytes(f[32:], "big")
    if not (1 <= r < _N and 1 <= s < _N):
        return False
    z = int.from_bytes(hashlib.sha256(mensaje).digest(), "big")
    w = pow(s, -1, _N)
    p = _suma(_por(z * w % _N, _G), _por(r * w % _N, publica))
    return p is not None and p[0] % _N == r


def _b64(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


# ------------------------------------------------------------------------------------------------ lo guardado
def _lee() -> dict:
    d = lee_json(FICHERO, {}) or {}
    if not d.get("privada"):
        n = secrets.randbelow(_N - 1) + 1
        x, y = _por(n, _G)
        d = {"privada": f"{n:064x}", "publica": _b64(b"\x04" + x.to_bytes(32, "big") + y.to_bytes(32, "big")), "subs": {}}
        _guarda(d)
    d.setdefault("subs", {})
    return d


def _guarda(d: dict) -> None:
    FICHERO.parent.mkdir(parents=True, exist_ok=True)
    tmp = FICHERO.with_suffix(".tmp")
    tmp.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
    try:
        tmp.chmod(0o600)                           # dentro va la clave con la que se firman los toques
    except OSError:
        pass
    tmp.replace(FICHERO)


def clave_publica() -> str:
    with _cerrojo:
        return _lee()["publica"]


def _id(endpoint: str) -> str:
    return hashlib.sha256(endpoint.encode()).hexdigest()


def _valida(endpoint: str) -> str:
    u = urlparse(endpoint or "")
    anfitrion = (u.hostname or "").lower()
    if u.scheme != "https" or not any(anfitrion == s or anfitrion.endswith("." + s) for s in SERVICIOS):
        raise ValueError("Ese navegador usa un servicio de avisos que no conozco")
    return endpoint


def alta(endpoint: str, aparato: str = "") -> str:
    """Da de alta (o refresca) un dispositivo. Devuelve su identificador: con él pide su cola de avisos."""
    _valida(endpoint)
    with _cerrojo:
        d = _lee()
        i = _id(endpoint)
        s = d["subs"].setdefault(i, {"endpoint": endpoint, "alta": time.time(), "cola": []})
        s["aparato"] = aparato[:160]
        s["visto"] = time.time()
        # los que llevan meses sin dar señales ya no existen (cada navegador se refresca al abrir el panel)
        for k in [k for k, v in d["subs"].items() if time.time() - v.get("visto", 0) > 120 * 86400]:
            del d["subs"][k]
        _guarda(d)
        return i


def baja(endpoint: str) -> None:
    with _cerrojo:
        d = _lee()
        if d["subs"].pop(_id(endpoint), None) is not None:
            _guarda(d)


def cuantos() -> int:
    with _cerrojo:
        return len(_lee()["subs"])


def cola(i: str) -> list[dict] | None:
    """Lo que tiene pendiente de enseñar un dispositivo (y se vacía). None si ese dispositivo no está dado de alta.

    Cada toque obliga al dispositivo a enseñar algo. Si dos toques llegan seguidos, el primero se lleva los dos avisos y el
    segundo encuentra la cola vacía: a ese se le devuelve el último ya enseñado, marcado `repetido`, para que lo ponga
    otra vez en el mismo sitio y sin sonar."""
    with _cerrojo:
        d = _lee()
        s = d["subs"].get(i)
        if s is None:
            return None
        pendientes = [a for a in s.get("cola") or [] if time.time() - a.get("ts", 0) < CADUCA_S]
        if pendientes:
            s["ultimo"] = pendientes[-1]
        elif s.get("ultimo") and time.time() - s["ultimo"].get("ts", 0) < 600:
            pendientes = [dict(s["ultimo"], repetido=True)]
        s["cola"] = []
        s["visto"] = time.time()
        _guarda(d)
        return pendientes


# ------------------------------------------------------------------------------------------------ el toque
_permisos: dict[str, tuple[float, str]] = {}


def _permiso(d: dict, endpoint: str) -> str:
    u = urlparse(endpoint)
    destino = f"{u.scheme}://{u.netloc}"
    hecho = _permisos.get(destino)
    if hecho and hecho[0] > time.time() + 600:
        return hecho[1]
    caduca = time.time() + CADUCA_S
    cab = _b64(json.dumps({"typ": "JWT", "alg": "ES256"}, separators=(",", ":")).encode())
    cuerpo = _b64(json.dumps({"aud": destino, "exp": int(caduca), "sub": CONTACTO}, separators=(",", ":")).encode())
    jwt = f"{cab}.{cuerpo}." + _b64(firma(int(d["privada"], 16), f"{cab}.{cuerpo}".encode()))
    _permisos[destino] = (caduca, jwt)
    return jwt


def _toca(d: dict, endpoint: str) -> int:
    """Manda el toque (sin contenido). Devuelve el código de la respuesta; 0 si no se pudo ni llegar."""
    pet = urllib.request.Request(endpoint, data=b"", method="POST", headers={
        "TTL": str(CADUCA_S), "Urgency": "high", "Content-Length": "0",
        "Authorization": f"vapid t={_permiso(d, endpoint)}, k={d['publica']}"})
    try:
        with urllib.request.urlopen(pet, timeout=15) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code
    except Exception:
        return 0


def avisa(titulo: str, texto: str, video: str = "", tono: str = "info", solo: str | None = None) -> int:
    """Deja el aviso en la cola de cada dispositivo (o solo en la de `solo`) y les manda el toque, sin esperar.
    Devuelve a cuántos se les ha dejado."""
    aviso = {"ts": time.time(), "titulo": (titulo or MARCA)[:90], "texto": texto[:180], "video": video, "tono": tono}
    with _cerrojo:
        d = _lee()
        destinos = [(i, s["endpoint"]) for i, s in d["subs"].items() if solo in (None, i)]
        for i, _ in destinos:
            c = d["subs"][i].setdefault("cola", [])
            c.append(aviso)
            del c[:-COLA_MAX]
        if destinos:
            _guarda(d)

    def manda():
        caidos = []
        for i, endpoint in destinos:
            codigo = _toca(d, endpoint)
            if codigo in (404, 410):               # ese dispositivo ya no existe (app desinstalada, permiso retirado)
                caidos.append(i)
            elif codigo in (401, 403):
                _permisos.clear()                  # un permiso que el servicio no acepta: el próximo se firma de nuevo
        if caidos:
            with _cerrojo:
                d2 = _lee()
                for i in caidos:
                    d2["subs"].pop(i, None)
                _guarda(d2)

    if destinos:
        threading.Thread(target=manda, daemon=True).start()
    return len(destinos)


if __name__ == "__main__":
    # la prueba de la firma: el vector de la RFC 6979 (A.2.5, P-256 con SHA-256, mensaje «sample»)
    x = 0xC9AFA9D845BA75166B5C215767B1D6934E50C3DB36E89B127B8A622B120F6721
    f = firma(x, b"sample")
    esperado = ("EFD48B2AACB6A8FD1140DD9CD45E81D69D2C877B56AAF991C34D0EA84EAF3716"
                "F7CB1C942D657C41D436C7A1B6E29F65F3E900DBB9AFF4064DC4AB2F843ACDA8")
    print("vector RFC 6979:", "bien" if f.hex().upper() == esperado else "MAL", "· se verifica:", verifica(_por(x, _G), b"sample", f),
          "· otro mensaje no:", not verifica(_por(x, _G), b"sampla", f))
