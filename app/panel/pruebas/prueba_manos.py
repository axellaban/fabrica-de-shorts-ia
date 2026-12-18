"""    python panel/pruebas/prueba_manos.py

LAS MANOS NO PIERDEN MÁQUINAS (herramientas/manos.py, 24-11-2026), probado sin vast.ai ni SSH: una cuenta de vast.ai de
mentira (alquila, lista por páginas y destruye, y puede tardar en quitar una, decir que no o no contestar), procesos vivos y
muertos de mentira y máquinas que «contestan». El 23-11-2026 la fábrica de otra instalación, de la que estas manos son copia, dejó siete
máquinas encendidas sin trabajo unas 30 horas (80 $): el tope del día dijo que no a un trabajo que ya había sacado de la lista
su máquina guardada. Cada caso es una forma de perder una máquina, y que no se pierde. No alquila nada, no toca la cuenta y no
lanza ningún proceso (ni vigías, ni el repaso del panel)."""
from __future__ import annotations

import importlib.util
import json
import os
import random
import subprocess
import sys
import tempfile
import threading
import time
import types
from pathlib import Path
from urllib.parse import parse_qs, urlparse

RAIZ = Path(__file__).resolve().parents[2]
sys.stdout.reconfigure(encoding="utf-8")
sys.stderr.reconfigure(encoding="utf-8")
TMP = Path(tempfile.mkdtemp(prefix="prueba-manos-"))
os.environ.update({"MANOS_CASA": str(TMP / "casa"), "MANOS_TOPE_DIA": "6", "MANOS_GUARDAR_S": "600", "MANOS_GRACIA_S": "600",
                   "VAST_API_KEY": "de-mentira", "FABRICA_DATOS": str(TMP / "panel-datos")})
os.environ.pop("FABRICA_SIN_MAQUINAS", None)
sys.path.insert(0, str(RAIZ / "herramientas"))
spec = importlib.util.spec_from_file_location("manos", RAIZ / "herramientas" / "manos.py")
manos = importlib.util.module_from_spec(spec)
sys.modules["manos"] = manos            # el panel la importa por su nombre: que encuentre esta, la de mentira
spec.loader.exec_module(manos)          # type: ignore[union-attr]

fallos: list[str] = []


def comprueba(que: str, ok: bool, detalle: object = "") -> None:
    print(("  ✓ " if ok else "  ✗ ") + que + (f"  → {detalle}" if detalle != "" and not ok else ""))
    if not ok:
        fallos.append(que)


class Vast:
    """La cuenta de vast.ai de mentira: lo justo de /v0/asks, /v0/instances/<id> y /v1/instances/ (por páginas)."""

    def __init__(self) -> None:
        self.inst: dict[int, dict] = {}
        self.sig = 7000
        self.creadas: list[str] = []            # la etiqueta con que se alquiló cada una
        self.borradas: list[int] = []           # las que de verdad dejaron de estar
        self.fallar_delete: set[int] = set()    # el DELETE contesta 500 y la máquina sigue
        self.miente: set[int] = set()           # el DELETE dice que sí y la máquina sigue
        self.dice_no: set[int] = set()          # el DELETE contesta 200 con «success: false» y la máquina sigue
        self.tarda: dict[int, int] = {}         # después del DELETE, cuántas lecturas más la sigue enseñando
        self.borrando: dict[int, int] = {}
        self.sin_lectura = False                # leer una máquina: vast.ai no contesta
        self.perder_respuesta = False           # el alquiler se hace, pero su respuesta no llega
        self.pagina = 25
        self.cerrojo = threading.Lock()

    def pon(self, iid: int, label: str, dph: float = 0.45, edad: float = 3600.0) -> None:
        self.inst[iid] = {"id": iid, "label": label, "dph_total": dph, "actual_status": "running", "start_date": time.time() - edad,
                          "machine_id": 11, "host_id": 111, "gpu_name": "RTX 4070", "cpu_name": "AMD Ryzen 9 7950X",
                          "geolocation": "France, FR"}

    def _quita(self, iid: int) -> None:
        if self.inst.pop(iid, None) is not None:
            self.borradas.append(iid)

    def api(self, metodo: str, ruta: str, cuerpo: dict | None = None, timeout: int = 40) -> dict:
        with self.cerrojo:
            iid = int(ruta.split("?")[0].strip("/").split("/")[-1]) if ruta.startswith("/v0/instances/") else None
            if metodo == "GET" and ruta.startswith("/v1/instances/"):
                q = parse_qs(urlparse(ruta).query)
                limite = min(int(q.get("limit", ["25"])[0]), self.pagina)
                tras = q.get("after_token", [None])[0]
                ids = sorted(i for i in self.inst if not tras or i > int(tras))
                pag = ids[:limite]
                return {"instances": [dict(self.inst[i]) for i in pag], "next_token": str(pag[-1]) if len(ids) > len(pag) else None}
            if metodo == "DELETE" and iid is not None:
                if iid in self.fallar_delete:
                    raise manos.Fallo(f"vast.ai DELETE /v0/instances/{iid}/: 500 de mentira")
                if iid not in self.inst:
                    raise manos.Fallo(f"vast.ai DELETE /v0/instances/{iid}/: 404 no_such_instance")
                if iid in self.dice_no:
                    return {"success": False, "msg": "de mentira"}
                if iid not in self.miente:
                    if self.tarda.get(iid):
                        self.borrando[iid] = self.tarda.pop(iid)
                    else:
                        self._quita(iid)
                return {"success": True}
            if metodo == "GET" and iid is not None:
                if self.sin_lectura:
                    raise manos.Fallo(f"vast.ai no contesta (GET /v0/instances/{iid}/): timed out")
                if iid in self.borrando:
                    self.borrando[iid] -= 1
                    if self.borrando[iid] < 0:
                        del self.borrando[iid]
                        self._quita(iid)
                m = self.inst.get(iid)
                return {"instances": dict(m) if m else None}
            if metodo == "PUT" and ruta.startswith("/v0/asks/"):
                self.sig += 1
                self.pon(self.sig, (cuerpo or {})["label"], 0.45, edad=0)
                self.creadas.append((cuerpo or {})["label"])
                if self.perder_respuesta:
                    raise manos.Fallo("vast.ai no contesta (PUT /v0/asks/1/): timed out")
                return {"success": True, "new_contract": self.sig}
        raise AssertionError(f"llamada no esperada a vast.ai: {metodo} {ruta}")


class Hecho:
    def __init__(self, rc: int) -> None:
        self.returncode, self.stdout, self.stderr = rc, b"", b""


VAST = Vast()
VIVOS: set[int] = set()                     # los procesos «vivos»; los demás están muertos
SSH = {"pkill": 0, "azar": False}
POPEN: dict = {"falla": False, "vigias": []}
OFERTAS = {"caida": False, "llamadas": 0, "n": 3}
PREPARA: dict = {"rc": 0, "lanza": None, "azar": False}
DICHO: list[str] = []
OFERTA = {"id": 100, "machine_id": 11, "host_id": 111, "gpu_name": "RTX 4070", "cpu_name": "AMD Ryzen 9 7950X",
          "cpu_cores_effective": 16, "cpu_ram": 64000, "geolocation": "France, FR", "dph_total": 0.45}
_dormir = time.sleep


def run_falso(args, *a, **k):              # el SSH: la limpieza de una guardada y la mirada a los gráficos
    orden = " ".join(map(str, args))
    if "pkill" in orden:
        return Hecho(random.choice([0, 0, 0, 255]) if SSH["azar"] else SSH["pkill"])
    return Hecho(0)


def popen_falso(args, *a, **k):            # el vigía de una guardada: se apunta, no se lanza
    if POPEN["falla"]:
        raise OSError("de mentira: no se puede lanzar el vigía")
    if "vigia" in args:
        POPEN["vigias"].append(int(args[args.index("vigia") + 1]))
    return types.SimpleNamespace(pid=0)


def ofertas_falsas(n: int = 10) -> list[dict]:
    OFERTAS["llamadas"] += 1
    if OFERTAS["caida"]:
        raise manos.Fallo("vast.ai no contesta (POST /v0/bundles/): timed out")
    return [dict(OFERTA, id=100 + i) for i in range(min(n, OFERTAS["n"]))]


def prepara_falso(destino, paquete, orden, salida, max_s, oferta, fila) -> int:
    if PREPARA["lanza"] is not None:
        e, PREPARA["lanza"] = PREPARA["lanza"], None
        raise e
    rc = random.choice([0, 0, 0, 1, 4]) if PREPARA["azar"] else PREPARA["rc"]
    fila.update(subir_s=1, orden_s=2, bajar_s=1, rc=rc)
    return rc


manos._api = lambda *a, **k: VAST.api(*a, **k)
manos.subprocess = types.SimpleNamespace(run=run_falso, Popen=popen_falso, DEVNULL=subprocess.DEVNULL, PIPE=subprocess.PIPE,
                                         STDOUT=subprocess.STDOUT, TimeoutExpired=subprocess.TimeoutExpired)
manos.time = types.SimpleNamespace(time=time.time, sleep=lambda s: _dormir(0.001) if s else None)   # sin esperar de verdad
manos._vivo = lambda pid: int(pid or 0) in VIVOS
manos.ofertas = ofertas_falsas
manos.esperar = lambda iid, limite=0: ["10.0.0.1", 22]
manos.prueba_red = lambda destino, mb=8: 50.0
manos._prepara_y_corre = prepara_falso
manos._di = lambda texto: DICHO.append(texto)
YO = manos.DE_AQUI
OTRA = manos.ETIQUETA + "-i" + ("000000" if not YO.endswith("000000") else "111111")      # otra instalación, misma cuenta


def lee(f: Path, defecto):
    return manos._lee(f, defecto)


def limpio(gastado_hoy: float = 0.0) -> None:
    VAST.__init__()
    for f in (manos.GUARDADAS, manos.EN_USO, manos.SIN_DUENO, manos.MALAS, manos.LIBRO):
        f.unlink(missing_ok=True)
    for gf in (manos.GUARDIAS.glob("*.json") if manos.GUARDIAS.is_dir() else []):
        gf.unlink()
    manos.CASA.mkdir(parents=True, exist_ok=True)
    if gastado_hoy:
        manos.LIBRO.write_text(json.dumps({"fecha": manos._ahora(), "trabajo": "antes", "estado": "hecho", "coste": gastado_hoy}) + "\n",
                               encoding="utf-8")
    VIVOS.clear()
    VIVOS.add(os.getpid())
    SSH.update(pkill=0, azar=False)
    POPEN.update(falla=False, vigias=[])
    OFERTAS.update(caida=False, llamadas=0, n=3)
    PREPARA.update(rc=0, lanza=None, azar=False)


def guardada(iid: int, trabajo: str = "render-v1", hace_s: float = 60.0, dph: float = 0.45) -> None:
    VAST.pon(iid, f"{YO}-{trabajo}", dph)
    g = {"iid": iid, "destino": ["10.0.0.1", 22], "oferta": dict(OFERTA, dph_total=dph), "maquina": {"gpu_name": "RTX 4070", "dph_total": dph},
         "dph": dph, "trabajo": trabajo, "libre": time.time() - hace_s}
    manos._escribe(manos.GUARDADAS, lee(manos.GUARDADAS, []) + [g])


def en_uso(iid: int, pid: int, trabajo: str, hace_s: float = 60.0) -> None:
    manos._escribe(manos.EN_USO, lee(manos.EN_USO, []) + [{"iid": iid, "pid": pid, "trabajo": trabajo, "desde": time.time() - hace_s}])


def guardia_de(video: str, estado: str, pid: int, iid: int | None = None, hace_s: float = 300.0) -> None:
    manos.GUARDIAS.mkdir(parents=True, exist_ok=True)
    g: dict = {"estado": estado, "pid": pid, "ts": time.time()}
    if iid:
        g.update(iid=iid, destino=["10.0.0.1", 22], oferta=dict(OFERTA), maquina={"gpu_name": "RTX 4070"}, dph=0.4,
                 desde=time.time() - hace_s, uso=time.time(), tandas=0)
    manos._escribe(manos._guardia_f(video), g)


def sin_dueno() -> dict:
    return lee(manos.SIN_DUENO, {}) or {}


def atrasa_sin_dueno(s: float = 601) -> None:
    """Que lo apuntado como sin dueño se viera así hace `s` segundos (la gracia, pasada)."""
    manos._escribe(manos.SIN_DUENO, {k: {**v, "visto": float(v["visto"]) - s} for k, v in sin_dueno().items()})


def filas() -> list[dict]:
    return manos.libro(7)


def fila_de(iid: int) -> dict:
    suyas = [f for f in filas() if f.get("instancia") == iid and f.get("estado") != "alquilada"]
    return suyas[-1] if suyas else {}


def correr(nombre: str, max_min: float = 30) -> dict:
    return manos.correr(TMP / "trabajo.tar", "true", TMP / "salida", nombre, max_min)


def sin_fantasmas(que: str) -> None:
    comprueba(f"{que}: nada se queda en en-uso.json", not lee(manos.EN_USO, []), lee(manos.EN_USO, []))


print("1. El tope dice que no con una máquina guardada (lo del 23-11-2026)")
limpio(gastado_hoy=3.6)          # 3,6 × 1,6 + lo peor de esta (0,36) pasa de 6
guardada(5001)
try:
    correr("render-v2")
    comprueba("el tope tenía que decir que no", False)
except manos.Fallo as e:
    comprueba("el trabajo falla por el tope", "tope" in str(e), e)
comprueba("la guardada se destruye en el momento, no se queda alquilada", 5001 in VAST.borradas and 5001 not in VAST.inst)
comprueba("y no queda en guardadas.json", not lee(manos.GUARDADAS, []))
comprueba("lo que esperó va al libro", str(fila_de(5001).get("estado")).startswith("guardada, sin usar: el tope"), fila_de(5001))
comprueba("y no se alquiló nada ni se buscaron ofertas", not VAST.creadas and OFERTAS["llamadas"] == 0)
sin_fantasmas("tope con guardada")

print("2. La búsqueda de vast.ai no contesta")
limpio()
guardada(5002)
OFERTAS["caida"] = True
fila = correr("render-v3")
comprueba("con una guardada, el trabajo sale igual en ella", fila.get("estado") == "hecho" and fila.get("instancia") == 5002, fila)
comprueba("sin buscar ofertas", OFERTAS["llamadas"] == 0, OFERTAS)
comprueba("y la guardada queda guardada otra vez, con su vigía", [g["iid"] for g in lee(manos.GUARDADAS, [])] == [5002]
          and POPEN["vigias"] == [5002] and 5002 in VAST.inst)
sin_fantasmas("búsqueda caída con guardada")
limpio()
guardada(5003)
OFERTAS["caida"] = True
SSH["pkill"] = 255                  # la guardada ya no contesta, y la búsqueda tampoco
try:
    correr("render-v3b")
    comprueba("sin máquina que sirva, el trabajo tenía que fallar", False)
except manos.Fallo as e:
    comprueba("el trabajo falla porque vast.ai no contesta", "no contesta" in str(e), e)
comprueba("la guardada que no contestaba, destruida", 5003 in VAST.borradas and not lee(manos.GUARDADAS, []))
sin_fantasmas("búsqueda caída sin guardada que sirva")

print("3. El camino de siempre: la guardada se usa y se guarda; la nueva que sale se guarda; la que falla se destruye")
limpio()
guardada(5004)
fila = correr("render-v4")
comprueba("en la guardada, hecho, y guardada otra vez", fila.get("estado") == "hecho" and fila.get("instancia") == 5004
          and [g["iid"] for g in lee(manos.GUARDADAS, [])] == [5004])
limpio()
fila = correr("render-v5")
iid = fila.get("instancia")
comprueba("una nueva, con la etiqueta de esta instalación, hecha y guardada",
          fila.get("estado") == "hecho" and VAST.creadas == [f"{YO}-render-v5"] and [g["iid"] for g in lee(manos.GUARDADAS, [])] == [iid])
sin_fantasmas("nueva bien")
limpio()
PREPARA["rc"] = 4                   # el fallo es del vídeo: la máquina está bien y se guarda
fila = correr("render-v5b")
comprueba("rc 4: la máquina se guarda", fila.get("estado") == "falló" and len(lee(manos.GUARDADAS, [])) == 1)
limpio()
PREPARA["rc"] = 1
fila = correr("render-v5c")
comprueba("rc 1: se destruye", fila.get("estado") == "falló" and fila.get("instancia") in VAST.borradas and not VAST.inst)
sin_fantasmas("nueva mal")

print("4. El tope con una nueva no alquila nada")
limpio(gastado_hoy=3.6)
try:
    correr("render-v6")
    comprueba("el tope tenía que decir que no", False)
except manos.Fallo:
    pass
comprueba("ninguna máquina alquilada", not VAST.inst and not VAST.creadas)
sin_fantasmas("tope con nueva")

print("5. Un kill (SIGTERM: sys.exit) en cualquier momento")
limpio()
PREPARA["lanza"] = SystemExit(143)
try:
    correr("render-v7")
except SystemExit:
    pass
comprueba("a media orden, en una nueva: destruida al salir", VAST.creadas and not VAST.inst and VAST.borradas)
sin_fantasmas("kill en una nueva")
limpio()
guardada(5005)
PREPARA["lanza"] = SystemExit(143)
try:
    correr("render-v7b")
except SystemExit:
    pass
comprueba("a media orden, en una guardada: destruida al salir", 5005 in VAST.borradas and not lee(manos.GUARDADAS, []))
sin_fantasmas("kill en una guardada")
limpio()
guardada(5006)
reservado = manos._reservado_hoy
manos._reservado_hoy = lambda: (_ for _ in ()).throw(SystemExit(143))     # antes de que la guardada llegue al trabajo
try:
    correr("render-v7c")
except SystemExit:
    pass
manos._reservado_hoy = reservado
comprueba("antes de llegar al trabajo: la guardada, destruida", 5006 in VAST.borradas and not VAST.inst)
comprueba("y al libro, con el porqué", fila_de(5006).get("estado") == "guardada, sin usar: pararon el proceso", fila_de(5006))
sin_fantasmas("kill antes del trabajo")

print("6. Si no se puede lanzar el vigía, la máquina no se queda guardada sin vigilar")
limpio()
POPEN["falla"] = True
fila = correr("render-v8")
comprueba("el trabajo sale", fila.get("estado") == "hecho")
comprueba("y la máquina se destruye en vez de guardarse", not lee(manos.GUARDADAS, []) and not VAST.inst and VAST.borradas)
sin_fantasmas("sin vigía")

print("7. Cada destrucción se comprueba releyendo la máquina")
limpio()
VAST.pon(8101, f"{YO}-render-a")
VAST.tarda[8101] = 2
comprueba("vast.ai tarda dos lecturas en quitarla: destruida, y comprobado", manos.destruir(8101) is True and 8101 not in VAST.inst)
VAST.pon(8102, f"{YO}-render-b")
VAST.miente.add(8102)
comprueba("dice que sí y sigue ahí: no se da por destruida", manos.destruir(8102) is False and 8102 in VAST.inst)
VAST.pon(8103, f"{YO}-render-c")
VAST.dice_no.add(8103)
comprueba("dice que no con un 200: tampoco", manos.destruir(8103) is False and 8103 in VAST.inst)
comprueba("contesta mal porque ya no estaba: destruida", manos.destruir(8199) is True)
VAST.pon(8104, f"{YO}-render-d")
VAST.sin_lectura = True
comprueba("no contesta al releerla: no se da por destruida", manos.destruir(8104) is False)
VAST.sin_lectura = False

print("8. Un destruir que no se confirma, al acabar un trabajo")
limpio()
PREPARA["rc"] = 1
VAST.fallar_delete = {7001}         # la que se va a alquilar
fila = correr("render-v9")
comprueba("vast.ai no la destruyó: sigue cobrando", 7001 in VAST.inst)
comprueba("queda apuntada para el repaso, sin esperar la gracia", (sin_dueno().get("7001") or {}).get("ya") is True, sin_dueno())
comprueba("y el trabajo lo dice", any("SIN DESTRUIR" in d for d in DICHO[-3:]), DICHO[-3:])
sin_fantasmas("destruir que falla")
comprueba("el repaso lo intenta, falla y la sigue teniendo apuntada", manos.repaso() == 0 and "7001" in sin_dueno())
VAST.fallar_delete.clear()
comprueba("en cuanto vast.ai deja, destruida (sin esperar la gracia)", manos.repaso() == 1 and not VAST.inst and not sin_dueno())

print("9. Un alquiler cuya respuesta no llega (vast.ai la creó igual)")
limpio()
VAST.perder_respuesta = True
OFERTAS["n"] = 2
try:
    correr("render-v10")
    comprueba("sin ninguna oferta que conteste, el trabajo tenía que fallar", False)
except manos.Fallo as e:
    comprueba("el trabajo falla", "ninguna" in str(e), e)
comprueba("en vast.ai quedan dos alquiladas que aquí nadie conoce", sorted(VAST.inst) == [7001, 7002], sorted(VAST.inst))
sin_fantasmas("respuesta perdida")
comprueba("la primera vez el repaso solo las apunta (puede ser un alquiler en curso)", manos.repaso() == 0
          and set(sin_dueno()) == {"7001", "7002"})
atrasa_sin_dueno()
comprueba("pasada la gracia, destruidas", manos.repaso() == 2 and not VAST.inst)
comprueba("y al libro, a nombre de su trabajo y con su coste", fila_de(7001).get("trabajo") == "render-v10"
          and fila_de(7001).get("estado") == "sin dueño, destruida en el repaso" and float(fila_de(7001).get("coste") or 0) > 0,
          fila_de(7001))

print("10. El vigía de una guardada")
limpio()
guardada(5101, "render-x", hace_s=0)
manos.vigia(5101, lee(manos.GUARDADAS, [])[0]["libre"])
comprueba("nadie la tomó: destruida, comprobado, y al libro", 5101 not in VAST.inst and not lee(manos.GUARDADAS, [])
          and fila_de(5101).get("estado") == "guardada, sin otro trabajo")
limpio()
guardada(5102, "render-y", hace_s=0)
libre = lee(manos.GUARDADAS, [])[0]["libre"]
tomada = manos._toma("render-z")
manos.vigia(5102, libre)
comprueba("la tomó un trabajo: el vigía no la toca", 5102 in VAST.inst and tomada and lee(manos.EN_USO, [])[0]["iid"] == 5102)
limpio()
guardada(5103, "render-w", hace_s=0)
VAST.fallar_delete.add(5103)
manos.vigia(5103, lee(manos.GUARDADAS, [])[0]["libre"])
comprueba("vast.ai no la destruye: queda para el repaso", (sin_dueno().get("5103") or {}).get("ya") is True
          and "sin destruir" in str(fila_de(5103).get("estado")))

print("11. El repaso: lo que no tiene dueño, fuera; lo que tiene uno, y lo ajeno, nunca")
limpio()
VIVOS.update({990003})
guardada(6001, "render-a", hace_s=60)                       # en su tiempo
guardada(6002, "render-b", hace_s=600 + 121 + 5)            # pasó su tiempo: su vigía murió
VAST.pon(6003, f"{YO}-render-c")
en_uso(6003, os.getpid(), "render-c")                       # la tiene un trabajo vivo
VAST.pon(6004, f"{YO}-render-d")
en_uso(6004, 990002, "render-d")                            # la tenía un trabajo que ya no vive
VAST.pon(6005, f"{YO}-fotos-v1")
guardia_de("v1", "lista", 990003, 6005)                     # guardia viva…
en_uso(6005, 990004, "render-v1")                           # …cuyo render, que la usaba, murió
VAST.pon(6006, f"{YO}-fotos-v2")
guardia_de("v2", "lista", 990005, 6006)                     # guardia cuyo vigía murió
en_uso(6006, 990005, "fotos-v2")
guardia_de("v3", "no", 0)                                   # la que no encontró máquina (sin proceso ni máquina)
VAST.pon(6007, f"{YO}-render-e")                            # sin dueño
VAST.pon(6008, f"{OTRA}-render-x")                          # de otra instalación con la misma cuenta
VAST.pon(6009, "fabrica-manos-render-y")                    # de la fábrica de otra instalación
VAST.pon(6010, "baldur-oyente", 0.07)                       # el oído de Baldur
n = manos.repaso()
comprueba("destruye la guardada sin vigía, la del trabajo muerto y la guardia sin vigía", n == 3
          and {6002, 6004, 6006} <= set(VAST.borradas), (n, VAST.borradas))
comprueba("y deja la guardada en su tiempo, la del trabajo vivo y la de la guardia viva",
          all(i in VAST.inst for i in (6001, 6003, 6005)))
comprueba("la sin dueño, la primera vez, solo apuntada", 6007 in VAST.inst and set(sin_dueno()) == {"6007"}, sin_dueno())
comprueba("lo de otra instalación, otra instalación y Baldur, intacto", all(i in VAST.inst for i in (6008, 6009, 6010)))
comprueba("la guardia sin vigía, fuera de guardias/; la viva y la de «no», en su sitio",
          not manos._guardia_f("v2").exists() and manos._guardia_f("v1").exists() and manos._guardia_f("v3").exists())
comprueba("cada una al libro, con su porqué", fila_de(6002).get("estado") == "guardada, su vigía no la destruyó"
          and fila_de(6004).get("estado") == "cogida por un proceso que ya no vive" and float(fila_de(6004).get("coste") or 0) > 0
          and fila_de(6006).get("estado") == "guardia (su vigía había muerto)", [fila_de(i).get("estado") for i in (6002, 6004, 6006)])
atrasa_sin_dueno()
comprueba("pasada la gracia, la sin dueño también", manos.repaso() == 1 and 6007 not in VAST.inst
          and all(i in VAST.inst for i in (6001, 6003, 6005, 6008, 6009, 6010)))
VAST.pon(6011, f"{YO}-render-f")
manos.repaso()
en_uso(6011, os.getpid(), "render-f")                       # la apunta su trabajo antes de que pase la gracia
atrasa_sin_dueno()
comprueba("la que encuentra dueño a tiempo no se toca, y deja de estar apuntada", manos.repaso() == 0 and 6011 in VAST.inst
          and "6011" not in sin_dueno())

print("12. La lista de vast.ai va por páginas")
limpio()
VAST.pagina = 2
for i in range(5):
    VAST.pon(8000 + i, f"{YO}-render-p{i}")
comprueba("se leen las cinco, de dos en dos", len(manos._instancias()) == 5)
manos.repaso()
atrasa_sin_dueno()
comprueba("y el repaso destruye también las de la tercera página", manos.repaso() == 5 and not VAST.inst)

print("13. `limpiar` (al acabar una sesión) y `limpiar --todas`")
limpio()
VIVOS.add(990010)
guardada(9001, "render-a", hace_s=30)                       # en su tiempo: al acabar no se deja nada caliente
VAST.pon(9002, f"{YO}-render-b")
en_uso(9002, os.getpid(), "render-b")                       # la usa un trabajo vivo de otro vídeo
VAST.pon(9003, f"{YO}-fotos-v")
guardia_de("v", "lista", 990010, 9003)                      # la guardia de otro vídeo vivo
VAST.pon(9004, f"{YO}-render-c")                            # sin dueño
VAST.pon(9005, f"{YO}-render-d", edad=30)                   # sin dueño y recién alquilada: puede ser el alquiler en curso de otro
VAST.pon(9006, "fabrica-shorts-render-viejo")               # de antes de las marcas de instalación
VAST.pon(9007, f"{OTRA}-render-e")
VAST.pon(9008, "fabrica-manos-render-f")
VAST.pon(9009, "baldur-oyente", 0.07)
n = manos.limpiar()
comprueba("destruye la guardada, la sin dueño y la de antes de las marcas", n == 3 and {9001, 9004, 9006} <= set(VAST.borradas),
          (n, VAST.borradas))
comprueba("deja lo de un trabajo vivo, la guardia viva y la recién alquilada", all(i in VAST.inst for i in (9002, 9003, 9005)))
comprueba("y lo ajeno", all(i in VAST.inst for i in (9007, 9008, 9009)))
comprueba("dice cuáles se quedan y por qué", any("9002" in d and "se queda" in d for d in DICHO)
          and any("9003" in d and "guardia" in d for d in DICHO))
n = manos.limpiar(todas=True)
comprueba("--todas: también lo de los vivos", n == 3 and not any(i in VAST.inst for i in (9002, 9003, 9005)), (n, sorted(VAST.inst)))
comprueba("--todas no toca lo ajeno", sorted(VAST.inst) == [9007, 9008, 9009])

print("14. La guardia de un vídeo")
ocio, prepara_guardia = manos.GUARDIA_OCIO_S, manos._prepara_guardia
manos.GUARDIA_OCIO_S = -1                                   # sin uso: que acabe a la primera vuelta
limpio()
manos._prepara_guardia = lambda d, hf: True
manos.guardia("video-g1")
comprueba("alquilada, preparada, y al quedarse sin uso destruida", VAST.creadas == [f"{YO}-fotos-video-g1"] and not VAST.inst
          and not manos._guardia_f("video-g1").exists() and str(fila_de(7001).get("estado")).startswith("guardia (sin uso)"))
sin_fantasmas("guardia normal")
for que, error in (("un kill a media preparación (SIGTERM: sys.exit)", SystemExit(0)),
                   ("un fallo de aquí a media preparación", ValueError("de mentira"))):
    limpio()

    def falla(d, hf, error=error):
        raise error
    manos._prepara_guardia = falla
    try:
        manos.guardia("video-g2")
    except (SystemExit, ValueError):
        pass
    comprueba(f"{que}: la máquina que se preparaba, destruida", VAST.creadas and not VAST.inst and VAST.borradas)
    sin_fantasmas(que)
manos.GUARDIA_OCIO_S, manos._prepara_guardia = ocio, prepara_guardia

print("15. Seis trabajos a la vez, con éxitos, fallos, guardadas que no contestan y el tope que se agota a media tanda")
limpio()
random.seed(7)
SSH["azar"], PREPARA["azar"], OFERTAS["n"] = True, True, 6


def uno(k: int) -> None:
    try:
        correr(f"render-c{k % 4}")
    except manos.Fallo:
        pass


tope = manos.TOPE_DIA
hilos = [threading.Thread(target=uno, args=(k,)) for k in range(30)]
for i, h in enumerate(hilos):
    if i == 12:          # a media tanda, el tope se agota: lo del 23-11-2026, con trabajos y guardadas en marcha
        with open(manos.LIBRO, "a", encoding="utf-8") as fl:
            fl.write(json.dumps({"fecha": manos._ahora(), "trabajo": "x", "estado": "hecho", "coste": 3.6}) + "\n")
    if i == 24:          # y luego se sube (MANOS_TOPE_DIA): los últimos vuelven a trabajar y a guardar
        manos.TOPE_DIA = 100.0
    h.start()
    if i % 6 == 5:
        for x in hilos[i - 5:i + 1]:
            x.join()
for h in hilos:
    h.join()
manos.TOPE_DIA = tope
sin_fantasmas("seis a la vez")
estados = [str(f.get("estado")) for f in filas()]
comprueba("pasó lo del 23-11-2026: el tope dijo que no con guardadas ya tomadas",
          any(e.startswith("guardada, sin usar: el tope") for e in estados), sorted(set(estados)))
comprueba("y hubo de todo: hechos, fallos y guardadas que no contestaban",
          {"hecho", "falló"} <= set(estados) and any("de antes ya no contesta" in e for e in estados))
vivas, guardadas = set(VAST.inst), {g["iid"] for g in lee(manos.GUARDADAS, [])}
comprueba(f"cada máquina viva en vast.ai (quedan {len(vivas)}) está guardada, con su vigía", vivas and vivas == guardadas
          and guardadas <= set(POPEN["vigias"]), (sorted(vivas), sorted(guardadas)))
manos._escribe(manos.GUARDADAS, [{**g, "libre": g["libre"] - 1000} for g in lee(manos.GUARDADAS, [])])
comprueba("y si sus vigías murieran, el repaso las destruye todas", manos.repaso() == len(vivas) and not VAST.inst)

print("16. El panel corre el repaso cada 5 minutos, también con vídeos en marcha")
sys.path.insert(0, str(RAIZ / "panel"))
import trabajos  # noqa: E402

llamadas: list[list[str]] = []
trabajos.corre = lambda args, timeout=120, **k: llamadas.append([str(a) for a in args]) or types.SimpleNamespace(
    returncode=0, stdout="", stderr="")
t = object.__new__(trabajos.Trabajos)
t.d, t.estados = {"un-video": {"estado": "corriendo", "pid": os.getpid()}}, None
t._barre_maquinas()
t._repaso.join(5)
comprueba("con un vídeo en marcha, corre `manos.py repaso`", len(llamadas) == 1 and llamadas[0][-1] == "repaso"
          and llamadas[0][-2].endswith("manos.py"), llamadas)
t._barre_maquinas()
comprueba("y no otra vez antes de 5 minutos", len(llamadas) == 1)
t._barrido = 0
os.environ["FABRICA_SIN_MAQUINAS"] = "1"
t._barre_maquinas()
os.environ.pop("FABRICA_SIN_MAQUINAS")
comprueba("en las pruebas (FABRICA_SIN_MAQUINAS=1), no", len(llamadas) == 1)
t._barrido, clave = 0, manos.clave
manos.clave = lambda *a, **k: None
t._barre_maquinas()
manos.clave = clave
comprueba("sin clave de vast.ai, no", len(llamadas) == 1)

print()
if fallos:
    print(f"✗ {len(fallos)} MAL:")
    for f in fallos:
        print("   -", f)
    sys.exit(1)
print("TODO BIEN")
