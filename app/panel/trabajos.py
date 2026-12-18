"""Los trabajos: crear vídeos, lanzarlos, ponerlos en cola, pararlos, reanudarlos y volver a grabar la voz.

Cada producción es `fabrica.py lanzar` (el orquestador suelto, que sobrevive aunque se reinicie el panel). El panel apunta
su proceso en `datos/trabajos.json` y un bucle cada pocos segundos: lanza lo que hay en cola si cabe, se entera de los que
acaban y, si así está en Ajustes, reanuda solo los que se pararon por falta de cupo cuando el cupo se reinicia.

Cuántos a la vez no se configura (`a_la_vez`): uno por núcleo de la máquina (una KVM 2 de Hostinger, 2; una KVM 4, 4; una KVM 8,
8; hasta 8 como mucho), siempre que quepan en su memoria, y nunca más de lo que cabe en lo que queda del cupo del modelo
hasta el tope, con margen.
"""
from __future__ import annotations

import os
import re
import secrets
import shutil
import subprocess
import threading
import time
from pathlib import Path

from nucleo import (AJUSTES, DATOS, HERRAMIENTAS, MODELOS, PYTHON, RAIZ, VIDEOS, WINDOWS, cola, corre, escribe_json, lee_json,
                    lineas_json, mata_arbol, slug, vivo)

YOUTUBE = re.compile(r"(youtube\.com|youtu\.be|tiktok\.com|instagram\.com)", re.I)
URL = re.compile(r"https?://\S+")


class ErrorTrabajo(RuntimeError):
    """Algo que la pantalla puede enseñar tal cual."""


GB_POR_VIDEO = 1.3          # el CLI de Claude con sus subagentes y el Chrome de las fotos, en su pico
GB_RESERVA = 1.5            # el sistema y el panel
MARGEN = 1.25               # cada vídeo, como si gastara un 25 % más de cupo de lo normal


def memoria_gb() -> float:
    try:
        if WINDOWS:
            import ctypes

            class Estado(ctypes.Structure):
                _fields_ = [("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong), ("ullTotalPhys", ctypes.c_ulonglong),
                            ("ullAvailPhys", ctypes.c_ulonglong), ("ullTotalPageFile", ctypes.c_ulonglong),
                            ("ullAvailPageFile", ctypes.c_ulonglong), ("ullTotalVirtual", ctypes.c_ulonglong),
                            ("ullAvailVirtual", ctypes.c_ulonglong), ("ullAvailExtendedVirtual", ctypes.c_ulonglong)]
            e = Estado()
            e.dwLength = ctypes.sizeof(Estado)
            ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(e))
            return e.ullTotalPhys / 1024 ** 3
        return os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 1024 ** 3
    except Exception:
        return 8.0


def nucleos() -> int:
    """Los núcleos que este proceso puede usar de verdad (en un contenedor pueden ser menos que los del anfitrión)."""
    try:
        return max(1, len(os.sched_getaffinity(0)))
    except (AttributeError, OSError):
        return max(1, os.cpu_count() or 2)


def maquina() -> dict:
    """Cuántos vídeos caben a la vez en esta máquina, y por qué: {n, nucleos, gb, por}.

    Uno por núcleo: así lo entiende cualquiera (una KVM 2 de Hostinger, 2; una KVM 4, 4; una KVM 8, 8) y se ajusta solo
    a cualquier otro servidor. Aunque las fotos vayan a la GPU alquilada, el servidor sigue mezclando la voz, comprobando
    y subiendo cada escena a la máquina de render, y con más vídeos que núcleos se pisan y todos tardan más. Además:
      · que quepan en la memoria (1,3 GB cada uno en su pico, y 1,5 GB para el sistema y el panel);
      · si las fotos se pintan aquí con el procesador (sin tarjeta y sin GPU alquilada), uno por cada dos núcleos;
      · 8 como mucho: más allá frenan el tope de 5 horas de Claude y la subida de escenas, no el servidor."""
    gb, cores = memoria_gb(), nucleos()
    por_memoria = int((gb - GB_RESERVA) // GB_POR_VIDEO)
    n, por = cores, "nucleos"
    try:
        import videos
        if videos._SIN_TARJETA and videos._ritmo_fotos() >= videos.RITMO_SIN_TARJETA:
            n, por = max(1, cores // 2), "fotos"
    except Exception:
        pass
    if por_memoria < n:
        n, por = por_memoria, "memoria"
    if n > 8:
        n, por = 8, "tope"
    return {"n": max(1, n), "nucleos": cores, "gb": round(gb), "por": por}


def capacidad_maquina() -> int:
    return maquina()["n"]


# -- rescate entre modelos gratis (rotación automática de modelos gratuitos) --
# Un vídeo que va con un modelo gratis de OpenCode y se traba (sin avances, falla, se corta o se queda sin cupo) sigue solo con
# el siguiente gratis de la cadena, en una sesión nueva que lee ESTADO.md. Se prefiere uno que no esté usando otro vídeo. Probados
# todos, espera `pausa_ronda_min` y empieza otra ronda; tras `max_rondas` se rinde y avisa. Los vídeos de Claude, Codex o
# Antigravity no entran: tienen su propia espera de cupo y bajar de modelo sin que lo pida el dueño cambiaría la calidad.
RESCATE_ESTADOS = ("atascado", "error", "interrumpido", "sin_cupo")
RESCATE_ENTRE_S = 120       # entre dos rescates del mismo vídeo, como poco (que una sesión que muere al lanzar no gire en bucle)


def rescate_ajustes() -> dict:
    r = AJUSTES.get("produccion", "rescate_gratis") or {}
    cadena = [m for m in (r.get("modelos") or []) if isinstance(m, str) and m in MODELOS]
    return {"activo": bool(r.get("activo", True)) and len(cadena) >= 2, "modelos": cadena,
            "pausa_ronda_min": float(r.get("pausa_ronda_min") or 60), "max_rondas": int(r.get("max_rondas") or 3),
            "ventana_h": float(r.get("ventana_h") or 12), "arranque_min": float(r.get("arranque_min") or 5)}


def sesion_muda(v: Path, minutos: float, ahora: float | None = None) -> bool:
    """¿La sesión que acaba de empezar lleva `minutos` sin escribir nada? `fabrica.py` abre cada sesión con su cabecera
    «===== sesión N» en progreso.log: si eso sigue siendo lo último y es de hace rato, el modelo se colgó al arrancar (pasó el
    12-12-2026 con Hy4, MiMo, Nemotron y DeepSeek: ni una línea en 15 min). No se espera a los 15 min de «Sin avances»."""
    ruta = v / "progreso.log"
    try:
        edad = (ahora or time.time()) - ruta.stat().st_mtime
    except OSError:
        return False
    if edad < minutos * 60:
        return False
    lineas = [x for x in cola(ruta, 4000).splitlines() if x.strip()]
    return bool(lineas) and lineas[-1].startswith("===== sesión")


def elige_rescate(actual: str, cadena: list[str], probados: list[str], ocupados: list[str]) -> str | None:
    """El siguiente modelo gratis para un vídeo trabado con `actual`: en el orden de la cadena a partir del actual, sin repetir
    los de esta ronda, y primero los que no usa ningún otro vídeo. None si ya se probaron todos."""
    if actual in cadena:
        i = cadena.index(actual)
        orden = cadena[i + 1:] + cadena[:i]
    else:
        orden = list(cadena)
    libres = [m for m in orden if m != actual and m not in probados]
    for m in libres:
        if m not in ocupados:
            return m
    return libres[0] if libres else None


class Trabajos:
    def __init__(self, cuentas, costes):
        self.cuentas = cuentas
        self.costes = costes
        self.estados = None                       # videos.Estados (inyectado)
        self.ruta = DATOS / "trabajos.json"
        self.d: dict = lee_json(self.ruta, {}) or {}
        self._cerrojo = threading.RLock()
        self.avisos: list[dict] = []              # lo que pasa solo (lanzado, terminado, sin cupo): la pantalla lo enseña
        self._tipico: tuple[float, dict] = (0.0, {})

    # -- registro --
    def _guarda(self) -> None:
        escribe_json(self.ruta, self.d)

    def de(self, n: str) -> dict:
        t = dict(self.d.get(n) or {})
        if t.get("pid"):
            t["pid_vivo"] = vivo(t["pid"])
        return t

    def _pon(self, n: str, **campos) -> None:
        with self._cerrojo:
            t = self.d.setdefault(n, {"origen": "panel"})
            t.update(campos)
            self._guarda()

    def _aviso(self, n: str, texto: str, tono: str = "info", movil: bool = False) -> None:
        self.avisos.append({"ts": time.time(), "video": n, "texto": texto, "tono": tono})
        self.avisos = self.avisos[-40:]
        if movil:                                   # lo que merece sacar el móvil del bolsillo: ha acabado, te espera o ha fallado
            try:
                import empuje
                titulo = ""
                if self.estados:
                    titulo = (self.estados.resumen(VIDEOS / n) or {}).get("titulo") or ""
                empuje.avisa(titulo, texto, n, tono)
            except Exception:
                pass

    # -- crear --
    def crea(self, ideas: list[dict]) -> list[str]:
        nombres = []
        for idea in ideas:
            texto = (idea.get("texto") or "").strip()
            if not texto:
                continue
            idioma = idea.get("idioma") or AJUSTES.get("produccion", "idioma")
            modelo = idea.get("modelo") or AJUSTES.get("produccion", "modelo")
            import ia
            if not ia.es_modelo_valido(modelo):
                raise ErrorTrabajo("Ese modelo no está disponible")
            url = URL.search(texto)
            fuente = url.group(0).rstrip(".,);") if url else ""
            if fuente and YOUTUBE.search(fuente):
                raise ErrorTrabajo("Los vídeos de YouTube, TikTok o Instagram no se pueden usar como fuente: los servidores no "
                                   "pueden descargarlos. Pega un artículo, la transcripción o la idea con tus palabras.")
            idea_txt = URL.sub("", texto).strip() if fuente else texto
            base = slug(idea_txt or fuente.split("//", 1)[-1])
            nombre = f"{base}-{secrets.token_hex(2)}"
            args = [PYTHON, RAIZ / "fabrica.py", "nuevo", nombre, "--idioma", idioma, "--modelo", modelo]
            if idea_txt:
                args += ["--idea", idea_txt[:1500]]
            if fuente:
                args += ["--fuente", fuente]
            if (idea.get("nicho") or "").strip():
                args += ["--nicho", idea["nicho"].strip()[:200]]
            from voz import voces_de_idioma
            voz_elegida = ((idea.get("voz") or "").strip()
                           or (AJUSTES.get("produccion", "voces", {}) or {}).get(idioma)
                           or next(iter(voces_de_idioma(idioma)), ""))
            if voz_elegida:
                args += ["--voz", voz_elegida]
            r = corre(args, timeout=180)
            if r.returncode != 0 or not (VIDEOS / nombre / "encargo.json").is_file():
                raise ErrorTrabajo("No se pudo crear el vídeo: " + (r.stderr or r.stdout)[-300:])
            modo = idea.get("modo") or "todo"
            self._pon(nombre, estado="nuevo", creado=time.time(), modo=modo)
            if modo in ("guion", "todo"):
                self.encola(nombre, 3 if modo == "guion" else 8)
            nombres.append(nombre)
        return nombres

    # -- la cola --
    def encola(self, n: str, hasta: int, retomar: str | None = None) -> None:
        import ia
        modelo = (lee_json(VIDEOS / n / "encargo.json", {}) or {}).get("modelo") or AJUSTES.get("produccion", "modelo")
        try:
            ia.verifica_modelo_codex(modelo)
        except RuntimeError as e:
            raise ErrorTrabajo(str(e)) from None
        self._pon(n, estado="en_cola", hasta=hasta, encolado=time.time(), retomar=retomar, motivo=None, pid=None)

    def _corriendo(self) -> int:
        n = sum(1 for k, t in self.d.items() if t.get("estado") == "corriendo" and vivo(t.get("pid")))
        if self.estados:                                   # los lanzados desde fuera también ocupan sitio y cupo
            try:
                n += sum(1 for v in self.estados.lista() if v.get("estado") in ("trabajando", "atascado") and
                         not (self.d.get(v["nombre"]) or {}).get("pid"))
            except Exception:
                pass
        return n

    def _cupo_lleno(self, modelo: str) -> tuple[bool, str, float | None]:
        """¿Hay un límite de Claude que no deja empezar ahora un vídeo de ese modelo? (lleno, por qué, cuándo vuelve).
        Solo aplica a modelos de Claude; Codex/Antigravity/Gemini/OpenCode usan sus propios créditos."""
        import ia
        if ia.proveedor_de(modelo) != "claude":
            return False, "", None
        cupo = (MODELOS.get(modelo) or {}).get("cupo", "semanal")
        tope = float(AJUSTES.get("produccion", "tope_cupo", 92) or 92)
        ahora = time.time()
        for x in (self.costes.uso or {}).get("limites") or []:
            pct, cuando = float(x.get("pct") or 0), x.get("reinicio")
            if cuando and cuando < ahora:
                continue                                 # una lectura de antes de que esa ventana se reiniciara
            if x.get("tipo") in ("session", "weekly_all") and pct >= 100:
                return True, ("Tope de 5 horas de Claude" if x.get("tipo") == "session" else "Cupo semanal de Claude") + " al 100 %.", cuando
            es = (x.get("tipo") == "weekly_scoped" and (x.get("modelo") or "").lower() == cupo) or \
                 (cupo == "semanal" and x.get("tipo") == "weekly_all")
            if es and pct >= tope:
                return True, (f"Cupo {'de ' + cupo.capitalize() if cupo != 'semanal' else 'semanal'} al "
                              f"{pct:.0f} % (tope {tope:.0f} %)."), cuando
        for n, t in self.d.items():
            if t.get("estado") == "corriendo" and vivo(t.get("pid")):
                e = lee_json(VIDEOS / n / "espera.json", None)
                if isinstance(e, dict) and float(e.get("hasta") or 0) > ahora and (
                        e.get("tipo") in ("five_hour", "session", "seven_day", "weekly_all", "") or e.get("modelo") == modelo):
                    return True, str(e.get("motivo") or "Claude está en espera") + ".", float(e["hasta"])
        return False, "", None

    @staticmethod
    def _conversacion_cortada(n: str) -> str | None:
        """La conversación de la última sesión de un vídeo, para seguirla en vez de empezar otra."""
        filas = lineas_json(VIDEOS / n / "sesiones.jsonl")
        return (filas[-1].get("conversacion") or None) if filas else None

    def _en_marcha(self) -> list[str]:
        """Los modelos de los vídeos que están trabajando (lanzados desde el panel o desde fuera)."""
        nombres = {k for k, t in self.d.items() if t.get("estado") == "corriendo" and vivo(t.get("pid"))}
        modelos = {}
        if self.estados:
            try:
                for v in self.estados.lista():
                    if v.get("estado") in ("trabajando", "atascado", "voz") or v["nombre"] in nombres:
                        modelos[v["nombre"]] = v.get("modelo")
            except Exception:
                pass
        for k in nombres - set(modelos):
            modelos[k] = (lee_json(VIDEOS / k / "encargo.json", {}) or {}).get("modelo")
        return [m or AJUSTES.get("produccion", "modelo") for m in modelos.values()]

    def a_la_vez(self, modelo: str, en_marcha: list[str] | None = None) -> dict:
        """Cuántos vídeos pueden ir a la vez si el siguiente es de este modelo: {n, maquina, cupo, por}."""
        maquina = capacidad_maquina()
        import ia
        if ia.proveedor_de(modelo) != "claude":
            return {"n": maquina, "maquina": maquina, "cupo": None, "por": "maquina"}
        cupo = (MODELOS.get(modelo) or {}).get("cupo", "semanal")
        tope = float(AJUSTES.get("produccion", "tope_cupo", 92) or 92)
        pct, parte = {}, 0.5
        for x in (self.costes.uso or {}).get("limites") or []:
            if x.get("tipo") == "weekly_all":
                pct["semanal"] = float(x.get("pct") or 0)
            elif x.get("tipo") == "weekly_scoped" and (x.get("modelo") or "").lower() == "fable":
                pct["fable"] = float(x.get("pct") or 0)
                parte = float(x.get("parte") or 50) / 100
        if time.time() - self._tipico[0] > 60 and self.estados:
            try:
                self._tipico = (time.time(), self.costes.gasto_tipico(self.estados.lista()))
            except Exception:
                pass
        por_video = ((self._tipico[1] or {}).get(modelo) or {}).get("video")
        en_marcha = self._en_marcha() if en_marcha is None else en_marcha
        mismos = sum(1 for m in en_marcha if (MODELOS.get(m) or {}).get("cupo", "semanal") == cupo)
        if not por_video or cupo not in pct:
            return {"n": maquina, "maquina": maquina, "cupo": None, "por": "maquina"}
        libre = tope - pct[cupo]
        if cupo == "fable" and "semanal" in pct:         # Fable también sube el semanal (a su parte)
            libre = min(libre, (tope - pct["semanal"]) / max(0.1, parte))
        libre -= mismos * por_video * 0.5                # lo que les queda, de media, a los que ya van
        por_cupo = mismos + int(max(0.0, libre) // (por_video * MARGEN))
        n = max(1, min(maquina, por_cupo))
        return {"n": n, "maquina": maquina, "cupo": por_cupo, "por": "cupo" if por_cupo < maquina else "maquina"}

    def lanza(self, n: str, hasta: int, retomar: str | None = None) -> int:
        import ia
        modelo = (lee_json(VIDEOS / n / "encargo.json", {}) or {}).get("modelo") or AJUSTES.get("produccion", "modelo")
        try:
            ia.verifica_modelo_codex(modelo)
        except RuntimeError as e:
            raise ErrorTrabajo(str(e)) from None
        prov = ia.proveedor_de(modelo)
        p = AJUSTES.get("produccion")
        args = [PYTHON, RAIZ / "fabrica.py", "lanzar", n, "--hasta", str(hasta),
                "--tope-cupo", str(p.get("tope_cupo") or 92), "--max-min", str(p.get("max_min") or 300)]
        if prov == "claude":
            cuenta = self.cuentas.carpeta_claude()
            if not cuenta and not self.cuentas.estado_claude().get("conectada"):
                raise ErrorTrabajo("Conecta una cuenta de Claude o elige otro modelo (Codex, OpenCode, Antigravity, Gemini).")
            if cuenta:
                args += ["--cuenta", str(cuenta)]
        else:
            if not ia.binario(prov):
                raise ErrorTrabajo(f"No encuentro el CLI de {ia.PROVEEDORES_INFO.get(prov, {}).get('nombre', prov)} instalado en esta máquina.")
        if retomar:
            args += ["--retomar", retomar]
        pedido = (self.d.get(n) or {}).get("feedback")
        if pedido and not retomar:                       # un cambio pedido sobre un vídeo terminado: su propia carta
            args += ["--cambio", str(VIDEOS / n / "feedback-actual.txt")]
        # las fotos de comprobación van siempre a la GPU alquilada en una máquina sin tarjeta (ya no se elige en Ajustes;
        # FOTOS_EN_GPU=0 en el entorno del panel lo sigue apagando, para pruebas)
        r = corre(args, timeout=90)
        m = re.search(r"proceso (\d+)", r.stdout or "")
        if r.returncode != 0 or not m:
            raise ErrorTrabajo("No se pudo lanzar: " + ((r.stderr or "") + (r.stdout or ""))[-300:])
        pid = int(m.group(1))
        self._pon(n, estado="corriendo", pid=pid, hasta=hasta, lanzado=time.time(), motivo=None, retomar=None)
        self._aviso(n, "Aplica tu cambio" if pedido else "Empieza " + ("el guion" if hasta == 3 else "el vídeo"), "run")
        return pid

    def bucle(self) -> None:
        def gira():
            while True:
                try:
                    self.paso()
                except Exception as e:
                    print("trabajos:", e)
                time.sleep(5)
        threading.Thread(target=gira, name="trabajos", daemon=True).start()

    def paso(self) -> None:
        with self._cerrojo:
            # los que han acabado
            for n, t in list(self.d.items()):
                if t.get("estado") == "corriendo" and t.get("pid") and not vivo(t["pid"]):
                    t.update(estado="fin", pid=None, acabado=time.time())
                    self._guarda()
                    self._al_acabar(n, t)
            # la cola: cada uno entra si cabe en la máquina y en lo que queda del cupo de su modelo
            cola = sorted((t.get("encolado", 0), n) for n, t in self.d.items() if t.get("estado") == "en_cola")
            en_marcha = self._en_marcha() if cola else []
            for _, n in cola:
                if not (VIDEOS / n / "encargo.json").is_file():
                    self.d.pop(n, None)
                    self._guarda()
                    continue
                modelo = (lee_json(VIDEOS / n / "encargo.json", {}) or {}).get("modelo") or AJUSTES.get("produccion", "modelo")
                lleno, motivo, cuando = self._cupo_lleno(modelo)
                if lleno:
                    self._pon(n, motivo=motivo + " Empieza al reiniciarse.", espera_hasta=cuando)
                    continue
                cabe = self.a_la_vez(modelo, en_marcha)
                cupo = (MODELOS.get(modelo) or {}).get("cupo", "semanal")
                mismos = sum(1 for m in en_marcha if (MODELOS.get(m) or {}).get("cupo", "semanal") == cupo)
                if len(en_marcha) >= cabe["maquina"] or (mismos and mismos >= cabe["n"]):
                    self._pon(n, motivo=f"Esperando turno ({cabe['n']} a la vez con {(MODELOS.get(modelo) or {}).get('nombre', modelo)})")
                    continue
                t = self.d[n]
                try:
                    self.lanza(n, int(t.get("hasta") or 8), t.get("retomar"))
                    en_marcha.append(modelo)
                except ErrorTrabajo as e:
                    self._pon(n, estado="fin", motivo=str(e))
                    self._aviso(n, str(e), "err")
            # los que trabajan se miran aunque nadie tenga la pantalla abierta: así queda apuntado cuándo acaba cada parte
            if self.estados and not AJUSTES.get("produccion", "reanudar_solo") and any(
                    t.get("estado") == "corriendo" for t in self.d.values()):
                try:
                    self.estados.lista()
                except Exception:
                    pass
            self._barre_maquinas()
            # los que se quedan en espera de Claude y los que vuelven: se dice una vez (el que espera sigue vivo: `fabrica.py`
            # duerme hasta la hora de reinicio y retoma él solo)
            for n, t in self.d.items():
                if t.get("estado") != "corriendo":
                    continue
                e = lee_json(VIDEOS / n / "espera.json", None)
                hasta = float(e.get("hasta") or 0) if isinstance(e, dict) else 0.0
                if hasta and t.get("espera_dicha") != hasta:
                    t["espera_dicha"] = hasta
                    self._guarda()
                    falta = max(0, int(hasta - time.time()))
                    en = f"{falta // 3600} h {falta % 3600 // 60} min" if falta >= 3600 else f"{max(1, falta // 60)} min"
                    self._aviso(n, f"En espera: {str(e.get('motivo') or 'Claude ha llegado a un límite')}. Sigue solo en {en}",
                                "warn", movil=True)
                elif not hasta and t.get("espera_dicha"):
                    t["espera_dicha"] = None
                    self._guarda()
                    self._aviso(n, "Claude ha vuelto: sigue donde lo dejó", "run")
            # Reanudar solos los que se quedaron sin cupo y ya no tienen quien espere por ellos (se reinició el servidor
            # mientras esperaban, o pararon antes de que la fábrica supiera esperar): a su hora, siguiendo la misma
            # conversación, y como mucho cada diez minutos (si no arranca, que no se relance en bucle)
            if AJUSTES.get("produccion", "reanudar_solo") and self.estados:
                for v in self.estados.lista():
                    t = self.d.get(v["nombre"]) or {}
                    if v.get("estado") == "sin_cupo" and t.get("origen") == "panel" and t.get("estado") == "fin":
                        esp = lee_json(VIDEOS / v["nombre"] / "espera.json", None)
                        esp = esp if isinstance(esp, dict) else {}
                        if float(esp.get("hasta") or 0) > time.time() or time.time() - float(t.get("reintento") or 0) < 600:
                            continue
                        lleno, _, _ = self._cupo_lleno(v.get("modelo"))
                        uso = self.costes.uso or {}
                        # (sin nadie trabajando, el acceso de la cuenta caduca y el uso no se puede leer: se prueba igual)
                        if not lleno and (uso.get("ok") or uso.get("caducado") or esp.get("hasta")):
                            self.encola(v["nombre"], int(t.get("hasta") or 8),
                                        retomar=esp.get("conversacion") or self._conversacion_cortada(v["nombre"]))
                            self._pon(v["nombre"], reintento=time.time())
                            self._aviso(v["nombre"], "El cupo se ha reiniciado: sigue donde lo dejó", "run")
            if self.estados:
                self._rescata_gratis()

    def _rescata_gratis(self, ahora: float | None = None) -> list[str]:
        """Pasa al siguiente modelo gratis los vídeos gratis que se trabaron (ver `elige_rescate`). Devuelve los rescatados."""
        import ia
        aj = rescate_ajustes()
        if not aj["activo"]:
            return []
        ahora = ahora or time.time()
        hechos = []
        try:
            lista = self.estados.lista()
        except Exception:
            return []
        for v in lista:
            n, estado = v.get("nombre"), v.get("estado")
            t = self.d.get(n) or {}
            r = dict(t.get("rescate") or {})
            if estado == "terminado" and r:
                self._pon(n, rescate=None)                 # acabó: la próxima vez, la cadena empieza de cero
                continue
            if estado == "trabajando" and sesion_muda(VIDEOS / n, aj["arranque_min"], ahora):
                estado = "mudo"                            # se colgó al arrancar: no se esperan los 15 min de «Sin avances»
            if estado not in RESCATE_ESTADOS + ("mudo",) or t.get("origen", "panel") != "panel" or t.get("estado") in ("en_cola", "voz"):
                continue
            actual = v.get("modelo") or (lee_json(VIDEOS / n / "encargo.json", {}) or {}).get("modelo") \
                or AJUSTES.get("produccion", "modelo")
            if actual not in aj["modelos"]:
                continue
            if estado == "sin_cupo" and t.get("pid") and vivo(t["pid"]) and (VIDEOS / n / "espera.json").is_file():
                continue                                   # vivo y esperando su hora: no está trabado
            reciente = max(float(t.get("lanzado") or 0), float(t.get("acabado") or 0), float(r.get("ultimo") or 0))
            if estado != "atascado" and ahora - reciente > aj["ventana_h"] * 3600:
                continue                                   # un fallo viejo (de antes de esta regla o abandonado): no se resucita
            sesiones = lineas_json(VIDEOS / n / 'sesiones.jsonl')
            ultima = sesiones[-1] if sesiones else {}
            rechazo = (estado in ('error', 'sin_cupo') and ultima.get('modelo') == actual
                       and ultima.get('disponibilidad') is True)
            intervalo = 5 if rechazo else RESCATE_ENTRE_S
            if r.get("rendido") or ahora - float(r.get("ultimo") or 0) < intervalo:
                continue
            if not r:
                r = {"ronda": 1, "inicio": ahora, "probados": []}
            probados = list(dict.fromkeys(list(r.get("probados") or []) + [actual]))
            ocupados = [x.get("modelo") for x in lista if x.get("nombre") != n and x.get("nombre") not in hechos
                        and x.get("estado") in ("trabajando", "atascado", "voz", "en_cola")]
            ocupados += [(lee_json(VIDEOS / m / "encargo.json", {}) or {}).get("modelo") for m in hechos]
            nuevo = elige_rescate(actual, aj["modelos"], probados, ocupados)
            if not nuevo:
                if int(r.get("ronda") or 1) >= aj["max_rondas"]:
                    self._pon(n, rescate={**r, "probados": probados, "rendido": True},
                              motivo=f"Probó todos los modelos gratis {aj['max_rondas']} veces y sigue trabado.")
                    self._aviso(n, "Probó todos los modelos gratis y sigue trabado: queda parado", "err", movil=True)
                    continue
                if ahora - float(r.get("ultimo") or r.get("inicio") or 0) < aj["pausa_ronda_min"] * 60:
                    if not r.get("esperando"):
                        vuelve = time.strftime("%H:%M", time.localtime(float(r.get("ultimo") or ahora) + aj["pausa_ronda_min"] * 60))
                        self._pon(n, rescate={**r, "probados": probados, "esperando": True},
                                  motivo=f"Probó todos los modelos gratis: vuelve a intentar a las {vuelve}.")
                        self._aviso(n, f"Probó todos los modelos gratis: reintenta a las {vuelve}", "warn")
                    continue
                r = {"ronda": int(r.get("ronda") or 1) + 1, "inicio": ahora, "probados": []}
                probados = [actual]
                nuevo = elige_rescate(actual, aj["modelos"], probados, ocupados)
                if not nuevo:
                    continue
            hasta = int(t.get("hasta") or 8)
            try:
                self._cambia_modelo(n, nuevo, estado, por=f"rescate automático: el vídeo quedó «{estado}» con `{actual}`")
                self.encola(n, hasta, retomar=None)
            except ErrorTrabajo as e:
                self._pon(n, rescate={**r, "probados": probados + [nuevo], "ultimo": ahora, "esperando": False})
                self._aviso(n, f"No pude pasarlo a {ia.nombre_modelo(nuevo)}: {e}", "warn")
                continue
            self._pon(n, rescate={**r, "probados": probados + [nuevo], "ultimo": ahora, "esperando": False})
            self._aviso(n, f"Trabado con {ia.nombre_modelo(actual)}: sigue con {ia.nombre_modelo(nuevo)}", "warn", movil=True)
            hechos.append(n)
        return hechos

    def _barre_maquinas(self) -> None:
        """La red de seguridad de las máquinas alquiladas, cada 5 minutos, haya vídeos trabajando o no: `manos.py repaso`
        destruye lo que se ha quedado sin dueño (la guardada cuyo vigía murió, la cogida por un proceso que ya no vive, la
        guardia sin vigía, y lo que vast.ai tiene con la etiqueta de esta instalación sin que la conozca ningún fichero desde
        hace 10 minutos) y nunca lo que tiene uno. Hasta el 24-11-2026 se barría solo sin ningún vídeo en marcha y si quedaba
        alguna de guardia o cogida: una guardada sin vigía (guardadas.json no se miraba) o una que solo conocía vast.ai
        esperaban al final de la sesión, y con vídeos seguidos, horas."""
        if time.time() - getattr(self, "_barrido", 0) < 300:
            return
        self._barrido = time.time()
        if os.environ.get("FABRICA_SIN_MAQUINAS") == "1":            # las pruebas: no se toca la cuenta de vast.ai
            return
        anterior = getattr(self, "_repaso", None)
        if anterior is not None and anterior.is_alive():             # (el de hace 5 minutos aún no ha acabado: vast.ai lento)
            return
        try:
            import manos
            if not manos.clave("VAST_API_KEY", obligatoria=False):  # sin vast.ai no hay máquinas que mirar
                return
        except Exception:
            return

        def repasa() -> None:
            try:
                r = corre([PYTHON, HERRAMIENTAS / "manos.py", "repaso"], timeout=300)
            except Exception as e:
                print(f"máquinas: el repaso no acabó: {e}", flush=True)
                return
            dicho = "\n".join(x for x in ((r.stdout or "").strip(), (r.stderr or "").strip()) if x)
            if dicho or r.returncode:                                # lo que destruyó (o por qué no pudo), al registro
                print(f"máquinas (repaso, rc {r.returncode}):\n{dicho[-3000:]}", flush=True)

        self._repaso = threading.Thread(target=repasa, daemon=True)
        self._repaso.start()

    def _cierra_feedback(self, n: str, t: dict, parado: bool = False) -> bool | None:
        """Cómo acabó el cambio pedido: aplicado si el máster es nuevo. Lo apunta en su historial y lo da por cerrado."""
        pedido = t.get("feedback")
        if not pedido:
            return None
        master = VIDEOS / n / "renders" / f"{n}.mp4"
        try:
            hecho = not parado and master.stat().st_mtime > float(pedido.get("ts") or 0)
        except OSError:
            hecho = False
        with self._cerrojo:
            reg = self.d.get(n) or {}
            hist = list(reg.get("feedbacks") or [])
            if hist:
                hist[-1] = {**hist[-1], "estado": "hecho" if hecho else "fallo"}
            reg.update(feedback=None, feedbacks=hist)
            self._guarda()
        return hecho

    def feedback(self, n: str, texto: str) -> None:
        """Un cambio que pide el dueño sobre un vídeo terminado: se guarda, se aparta el máster de antes y se pone en cola una
        sesión que lo aplica tocando lo mínimo (`fabrica.py producir --cambio`)."""
        v = VIDEOS / n
        master = v / "renders" / f"{n}.mp4"
        texto = re.sub(r"[ \t]+", " ", (texto or "").strip())[:1500]
        if len(texto) < 8:
            raise ErrorTrabajo("Cuenta un poco más qué quieres cambiar")
        if not (v / "encargo.json").is_file() or not master.is_file():
            raise ErrorTrabajo("Este vídeo todavía no está terminado")
        t = self.de(n)
        if t.get("estado") in ("en_cola", "voz") or (t.get("estado") == "corriendo" and t.get("pid_vivo")):
            raise ErrorTrabajo("Espera a que termine lo que está haciendo")
        try:                                               # el de antes se queda al lado, por si el cambio no convence
            shutil.copy2(master, v / "renders" / f"{n}.anterior.mp4")
        except OSError:
            pass
        ahora = time.time()
        with (v / "feedback.md").open("a", encoding="utf-8") as f:
            f.write(f"\n## {time.strftime('%d-%m-%Y %H:%M')}\n\n{texto}\n")
        (v / "feedback-actual.txt").write_text(texto + "\n", encoding="utf-8")
        hist = list((self.d.get(n) or {}).get("feedbacks") or []) + [{"ts": ahora, "texto": texto, "estado": "aplicando"}]
        self._pon(n, estado="en_cola", hasta=8, encolado=ahora, retomar=None, motivo=None, pid=None,
                  feedback={"ts": ahora, "texto": texto}, feedbacks=hist[-20:])

    def _al_acabar(self, n: str, t: dict) -> None:
        aplicado = self._cierra_feedback(n, t)
        if aplicado is not None:
            self._aviso(n, "Cambio aplicado: mira el vídeo nuevo" if aplicado else "No se pudo aplicar el cambio: el vídeo sigue como estaba",
                        "done" if aplicado else "err", movil=True)
            return
        if not self.estados:
            return
        try:
            v = self.estados.resumen(VIDEOS / n)
        except Exception:
            return
        e = v.get("estado")
        textos = {"revision": ("Guion listo para revisar", "review"), "terminado": ("¡Vídeo terminado!", "done"),
                  "sin_cupo": ("Parado: sin cupo de Claude", "warn"),
                  "error": ("Ha fallado", "err")}
        if e in textos:
            self._aviso(n, *textos[e], movil=True)

    # -- acciones --
    def _cambia_modelo(self, n: str, modelo: str, estado: str | None, por: str | None = None) -> None:
        """Seguir un vídeo a medias con otro modelo (p. ej. si el que venía trabajando se quedó sin créditos). La
        conversación del CLI anterior no se puede retomar desde otro (cada CLI guarda la suya), así que el vídeo sigue en
        una sesión nueva que lee `ESTADO.md` y lo que hay en la carpeta: lo mismo que cuando una sesión se corta."""
        import ia
        if not ia.es_modelo_valido(modelo):
            raise ErrorTrabajo("Ese modelo no está disponible")
        prov = ia.proveedor_de(modelo)
        if prov == "claude":
            if not self.cuentas.carpeta_claude() and not self.cuentas.estado_claude().get("conectada"):
                raise ErrorTrabajo("Conecta una cuenta de Claude o elige otro modelo.")
        elif not ia.binario(prov):
            raise ErrorTrabajo(f"No encuentro el CLI de {ia.PROVEEDORES_INFO.get(prov, {}).get('nombre', prov)} instalado en esta máquina.")
        t = self.de(n)
        # el que está trabajando, esperando cupo o colgado (lanzado desde el panel o desde fuera): se para primero, no puede
        # haber dos sesiones sobre la misma carpeta
        if t.get("pid_vivo") or estado in ("trabajando", "atascado", "sin_cupo") or _busca_pid(n):
            self.detener(n, silencioso=True)
        (VIDEOS / n / "espera.json").unlink(missing_ok=True)
        f = VIDEOS / n / "encargo.json"
        e = lee_json(f, {}) or {}
        viejo = e.get("modelo") or AJUSTES.get("produccion", "modelo")
        e.setdefault("modelos_previos", []).append({"modelo": viejo, "hasta": time.time(), **({"por": por} if por else {})})
        e["modelo"] = modelo
        escribe_json(f, e)
        quien = (f"La fábrica pasó el vídeo de `{viejo}` a `{modelo}` sola ({por})." if por else
                 f"El dueño pasó el vídeo de `{viejo}` a `{modelo}` desde el panel (el anterior se quedó sin créditos o falló).")
        with (VIDEOS / n / "ESTADO.md").open("a", encoding="utf-8") as g:
            g.write(f"\n\n## Cambio de modelo ({time.strftime('%d-%m-%Y %H:%M')})\n\n{quien} La conversación anterior no se "
                    "retoma: lo hecho está en esta carpeta. Lo que estuviera a medias al cortarse puede haber quedado sin "
                    "terminar: compruébalo antes de seguir. Si había una máquina alquilada, `python herramientas/manos.py limpiar`.\n")

    def accion(self, n: str, que: str, modelo: str | None = None) -> dict:
        if not (VIDEOS / n / "encargo.json").is_file():
            raise ErrorTrabajo("Ese vídeo no existe")
        t = self.de(n)
        v = self.estados.resumen(VIDEOS / n) if self.estados else {}
        estado = v.get("estado")
        actual = (lee_json(VIDEOS / n / "encargo.json", {}) or {}).get("modelo") or AJUSTES.get("produccion", "modelo")
        if que in ("reanudar", "detener") and t.get("rescate"):
            self._pon(n, rescate=None)                     # lo que decide el dueño a mano reinicia la cadena de gratis
        if que == "reanudar" and modelo and modelo != actual:
            hasta = int(t.get("hasta") or (3 if 4 not in (v.get("hitos") or []) and t.get("modo") == "guion" else 8))
            self._cambia_modelo(n, modelo, estado)
            self.encola(n, hasta, retomar=None)            # sesión nueva con el otro modelo: sigue desde ESTADO.md
            import ia
            self._aviso(n, f"Sigue con {ia.nombre_modelo(modelo)}", "run")
            return {"ok": True}
        if que == "generar_guion":
            self.encola(n, 3)
        elif que in ("generar_todo",):
            self.encola(n, 8)
        elif que == "generar_video":
            self.encola(n, 8)
        elif que == "reanudar":
            if estado == "sin_cupo" and t.get("pid_vivo") and (VIDEOS / n / "espera.json").is_file():
                # está vivo y esperando a Claude: «Reintentar ahora» es quitarle la espera; lo ve y prueba ya
                (VIDEOS / n / "espera.json").unlink(missing_ok=True)
                return {"ok": True}
            hasta = int(t.get("hasta") or (3 if 4 not in (v.get("hitos") or []) and t.get("modo") == "guion" else 8))
            sid = None
            if estado in ("interrumpido", "detenido", "atascado") and self.estados:
                sid = self.estados.sesiones(VIDEOS / n).get("sesion_id") or (t.get("guardado") or {}).get("sesion_id")
            if estado == "atascado":
                self.detener(n, silencioso=True)
            self.encola(n, hasta, retomar=sid)
        elif que == "detener":
            self.detener(n)
        elif que == "quitar_cola":
            self._pon(n, estado="detenido" if t.get("lanzado") else "nuevo", motivo=None)
        elif que == "borrar":
            if estado in ("trabajando", "atascado", "voz"):
                raise ErrorTrabajo("Detén el vídeo antes de borrarlo")
            if t.get("pid_vivo"):                        # vivo pero en espera de Claude: que no se despierte sin carpeta
                mata_arbol(t["pid"])
            destino = DATOS / "papelera" / f"{n}-{time.strftime('%Y%m%d-%H%M%S')}"
            shutil.move(str(VIDEOS / n), str(destino))
            with self._cerrojo:
                self.d.pop(n, None)
                self._guarda()
            return {"ok": True, "borrado": True}
        elif que == "duplicar":
            e = lee_json(VIDEOS / n / "encargo.json", {}) or {}
            texto = " ".join(x for x in (e.get("idea"), e.get("fuente_url")) if x) or e.get("nicho") or n
            nuevos = self.crea([{"texto": texto, "idioma": e.get("idioma"), "modelo": e.get("modelo"),
                                 "nicho": e.get("nicho"), "voz": e.get("voz"), "modo": "borrador"}])
            return {"ok": True, "nuevo": nuevos[0] if nuevos else None}
        else:
            raise ErrorTrabajo("Acción desconocida")
        return {"ok": True}

    def detener(self, n: str, silencioso: bool = False) -> None:
        """Para un vídeo al momento y deja apuntado por dónde retomarlo. No hay nada que guardar pensando: cada parte deja
        sus ficheros en la carpeta del vídeo según la hace y el CLI guarda la conversación solo, así que basta con apuntar
        qué conversación era (para seguirla, no empezar otra) y cortar. La pantalla no espera a que mueran los procesos:
        eso y apagar las máquinas alquiladas va por detrás (`silencioso`, al reanudar, sí espera: no puede haber dos)."""
        t = self.de(n)
        pid = t.get("pid") if t.get("pid_vivo") else None
        pid = pid or _busca_pid(n)
        sid = (t.get("guardado") or {}).get("sesion_id")
        try:
            sid = (self.estados.sesiones(VIDEOS / n).get("sesion_id") if self.estados else None) or sid
        except Exception:
            pass
        self._pon(n, estado="detenido", pid=None, detenido=time.time(), motivo=None, guardado={"sesion_id": sid, "ts": time.time()})
        if not silencioso:
            self._cierra_feedback(n, t, parado=True)       # un cambio a medias no se retoma: se vuelve a pedir

        def apaga():
            # las máquinas de ese vídeo: la de guardia (la que pinta sus fotos) y las que se quedaran cogidas; limpiar respeta
            # las que usa otro vídeo vivo
            if os.environ.get('FABRICA_SIN_MAQUINAS') == '1':
                return
            corre([PYTHON, HERRAMIENTAS / "manos.py", "guardia-fin", n], timeout=120)
            corre([PYTHON, HERRAMIENTAS / "manos.py", "limpiar"], timeout=300)

        def corta():
            if pid:
                mata_arbol(pid)
            apaga()

        if silencioso:                # al reanudar: la guardia se queda (el vídeo sigue ahora mismo y la vuelve a usar)
            if pid:
                mata_arbol(pid)
        else:
            threading.Thread(target=corta, daemon=True).start()
            self._aviso(n, "Detenido: lo hecho está guardado", "idle")

    # -- el guion y la voz --
    def guarda_guion(self, n: str, texto: str, voz: str | None = None) -> None:
        v = VIDEOS / n
        if not (v / "encargo.json").is_file():
            raise ErrorTrabajo("Ese vídeo no existe")
        t = self.de(n)
        if t.get("estado") in ("corriendo", "voz") and (t.get("pid_vivo") or t.get("estado") == "voz"):
            raise ErrorTrabajo("Espera a que termine lo que está haciendo")
        if (v / "planos.md").exists():
            raise ErrorTrabajo("El vídeo ya está en marcha con este guion: para cambiarlo, duplica la idea")
        texto = re.sub(r"[ \t]+", " ", (texto or "").strip())
        if len(texto.split()) < 40:
            raise ErrorTrabajo("El guion es demasiado corto")
        viejo = (v / "guion.txt").read_text(encoding="utf-8") if (v / "guion.txt").exists() else ""
        cambiado = viejo.strip() != texto
        if cambiado:
            if viejo:
                (v / f"guion.antes-{time.strftime('%Y%m%d-%H%M%S')}.txt").write_text(viejo, encoding="utf-8")
            # La dirección pertenece al texto exacto anterior. Conservarla como historial;
            # no enviarla con palabras nuevas ni bloquear la regrabación manual del panel.
            direccion = v / "guion-voz.txt"
            if direccion.is_file():
                direccion.rename(v / f"guion-voz.antes-{time.time_ns()}.txt")
            (v / "guion.txt").write_text(texto + "\n", encoding="utf-8")
            with (v / "ESTADO.md").open("a", encoding="utf-8") as f:
                f.write(f"\n\n## Cambio del dueño ({time.strftime('%d-%m-%Y %H:%M')})\n\nEl guion se cambió a mano desde el panel: "
                        "manda `guion.txt`. Antes de seguir, comprueba que lo nuevo que afirma tiene fuente en "
                        "`investigacion.md` (si no la tiene, búscala o quítalo) y que la voz está regrabada con él. "
                        "Si había guion-voz.txt, se archivó: preparar dirección nueva para este texto antes de la producción final.\n")
        if voz:
            encargo_ruta = v / "encargo.json"
            encargo = lee_json(encargo_ruta, {}) or {}
            encargo["voz"] = voz
            escribe_json(encargo_ruta, encargo)
        self._pon(n, estado="voz", voz_inicio=time.time(), voz_msg=None)
        threading.Thread(target=self._graba_voz, args=(n, voz), daemon=True).start()

    def _graba_voz(self, n: str, voz: str | None) -> None:
        v = VIDEOS / n
        e = lee_json(v / "encargo.json", {}) or {}
        args = [PYTHON, HERRAMIENTAS / "voz.py", v, "--idioma", e.get("idioma") or "es-ES"]
        voz = voz or e.get("voz")
        if voz:
            args += ["--voz", voz]
        try:
            r = corre(args, timeout=600)
            salida = (r.stdout or "") + (r.stderr or "")
            if "pedida a Cartesia" in salida:
                tomas = lee_json(DATOS / "voz-tomas.json", {}) or {}
                tomas[n] = int(tomas.get(n, 0)) + 1
                escribe_json(DATOS / "voz-tomas.json", tomas)
            if r.returncode == 0:
                msg, tono = salida.strip().splitlines()[0][:300] if salida.strip() else "Voz grabada", "done"
            elif r.returncode == 3:
                m = re.search(r"quita unas (\d+) palabras", salida)
                msg = (f"El guion es largo para menos de 60 s: quita unas {m.group(1)} palabras y vuelve a grabar." if m
                       else "El guion es demasiado largo para menos de 60 s: acórtalo.")
                tono = "warn"
            else:
                msg, tono = "No se pudo grabar la voz: " + salida.strip()[-240:], "err"
        except subprocess.TimeoutExpired:
            msg, tono = "Cartesia no contestó a tiempo. Prueba otra vez.", "err"
        self._pon(n, estado="fin", voz_msg=msg, voz_tono=tono, voz_fin=time.time())
        self._aviso(n, msg if tono != "done" else "Voz grabada de nuevo", tono)


def _busca_pid(n: str) -> int | None:
    """El orquestador de un vídeo lanzado desde fuera del panel (una consola), por su línea de órdenes."""
    patron = f"producir {n}"
    try:
        if WINDOWS:
            r = subprocess.run(["powershell", "-NoProfile", "-Command",
                                "Get-CimInstance Win32_Process -Filter \"Name='python.exe' or Name='cmd.exe'\" | "
                                "Select-Object ProcessId,CommandLine | ConvertTo-Json -Compress"],
                               capture_output=True, text=True, timeout=30, creationflags=0x08000000)
            import json
            filas = json.loads(r.stdout or "[]")
            filas = filas if isinstance(filas, list) else [filas]
            pids = [f["ProcessId"] for f in filas if patron in str(f.get("CommandLine") or "")]
        else:
            pids = []
            for p in Path("/proc").iterdir():
                if p.name.isdigit():
                    try:
                        if patron in (p / "cmdline").read_bytes().replace(b"\0", b" ").decode(errors="ignore"):
                            pids.append(int(p.name))
                    except OSError:
                        pass
        return min(pids) if pids else None
    except Exception:
        return None
