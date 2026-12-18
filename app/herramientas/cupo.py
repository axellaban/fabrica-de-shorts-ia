"""Lo que cuesta de verdad el agente: el cupo de la suscripción que gasta, no el «precio de API equivalente» que da el CLI.

    python cupo.py [carpeta de la cuenta]        el cupo semanal y el de Fable de esa cuenta, ahora
    python cupo.py apunta [carpeta]              lo mismo, y lo deja apuntado en cupo.jsonl
    python cupo.py coste                         lo gastado por cuenta y por vídeo, en puntos de cupo y en dólares

Dos cupos (20-11-2026): **Fable tiene uno propio**, que es la mitad del semanal; **Opus y los demás modelos gastan del
semanal general**, que vale el doble por punto: cada 1 % del semanal son 0,50 $. Lo que gasta Fable cuenta en los dos (un
punto de Fable sube medio punto el semanal), así que lo que gastan los demás modelos es lo que subió el semanal menos la
mitad de lo que subió Fable. Una cuenta con el cupo de Fable agotado puede seguir con Opus hasta llenar el semanal.

La cuenta del dueño (19-11-2026): la suscripción Max cuesta 200 $ al mes y da cuatro cupos semanales, así que una semana
entera son 50 $. El cupo de Fable es la mitad del semanal (`cuota_del_semanal`: 50), así que el cupo de Fable de una semana,
entero, son 25 $, y **cada 1 % del cupo semanal de Fable son 0,25 $**. Un vídeo que gasta el 10 % del cupo de Fable ha
costado 2,50 $. (Con otro plan, FABRICA_PLAN_USD.)

De dónde sale el porcentaje: del mismo sitio que el `/usage` del CLI (`GET https://api.anthropic.com/api/oauth/usage`, con
la sesión de la cuenta). No gasta cupo,
no renueva el token (lo renueva el CLI) y el token no sale de `leer`.

Cómo se reparte entre vídeos: el cupo es de la cuenta, y varios vídeos pueden correr a la vez con la misma. `fabrica.py`
apunta el cupo de la cuenta al empezar y al acabar cada sesión (cupo.jsonl); lo que la cuenta gastó entre la primera y la
última marca se reparte entre las sesiones de esa cuenta en proporción a lo que el CLI dice que consumió cada una (su
«precio de API», que como medida relativa sí vale). Si la cuenta se usa además para otra cosa, eso también cae aquí.
"""
from __future__ import annotations

import json
import re
import os
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
LIBRO = RAIZ / "cupo.jsonl"
URL = "https://api.anthropic.com/api/oauth/usage"
PLAN_USD = float(os.environ.get("FABRICA_PLAN_USD", "200"))
SEMANAS = 4


def _carpeta(cuenta: str | Path | None) -> Path:
    if cuenta:
        return Path(cuenta)
    if os.environ.get("CLAUDE_CONFIG_DIR"):
        return Path(os.environ["CLAUDE_CONFIG_DIR"])
    return Path.home() / ".claude"


def _instante(x) -> float | None:
    """Una hora de la API (texto ISO, segundos o milisegundos), en segundos de reloj."""
    if isinstance(x, (int, float)) and x > 0:
        return float(x) / (1000.0 if x > 1e11 else 1.0)
    if isinstance(x, str) and x.strip():
        try:
            return datetime.fromisoformat(x.strip().replace("Z", "+00:00")).timestamp()
        except ValueError:
            return None
    return None


def leer(cuenta: str | Path | None = None) -> dict:
    """{disponible, semanal, fable, cuota_fable, usd_por_punto, ventanas, error}. Nunca lanza, y el token no sale de aquí.
    `ventanas`: cada límite de la cuenta con su hora de reinicio, [{tipo, modelo, pct, reinicio}]; `tipo` es `session` (la
    ventana de 5 horas), `weekly_all` (la semanal) o `weekly_scoped` (la semanal de un modelo, en `modelo`)."""
    carpeta = _carpeta(cuenta)
    try:
        o = json.loads((carpeta / ".credentials.json").read_text(encoding="utf-8-sig")).get("claudeAiOauth") or {}
    except (OSError, ValueError, AttributeError):
        return {"disponible": False, "error": "no puedo leer la sesión de esa cuenta"}
    tok, exp = o.get("accessToken"), o.get("expiresAt")
    if not tok:
        return {"disponible": False, "error": "la cuenta no tiene sesión"}
    if isinstance(exp, (int, float)) and exp / 1000.0 < time.time() + 90:
        return {"disponible": False, "error": "el token de acceso está caducado: lo renueva el CLI en su próxima llamada"}
    req = urllib.request.Request(URL, headers={"Authorization": "Bearer " + tok, "anthropic-beta": "oauth-2025-04-20",
                                               "Content-Type": "application/json", "User-Agent": "fabrica-shorts (cupo)"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            crudo = json.loads(r.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as e:
        return {"disponible": False, "error": f"el endpoint de uso contestó HTTP {e.code}"}
    except (urllib.error.URLError, OSError, ValueError) as e:
        return {"disponible": False, "error": f"no pude leer el uso: {str(getattr(e, 'reason', e))[:100]}"}
    cuotas = {c["limit_index"]: c.get("allowance_percent_of_weekly") for c in crudo.get("weekly_scoped_shares") or []
              if isinstance(c, dict) and isinstance(c.get("limit_index"), int)}
    fable = cuota = None
    propios: dict[str, dict] = {}           # los modelos con cupo propio: {nombre: {"pct", "cuota"}}
    ventanas: list[dict] = []
    for i, x in enumerate(x for x in crudo.get("limits") or [] if isinstance(x, dict)):
        nombre = (((x.get("scope") or {}).get("model") or {}).get("display_name") or "").strip().lower()
        ventanas.append({"tipo": x.get("kind"), "modelo": nombre, "pct": x.get("percent"), "reinicio": _instante(x.get("resets_at"))})
        if x.get("kind") == "weekly_scoped" and nombre:
            c = cuotas.get(i)
            propios[nombre] = {"pct": x.get("percent"), "cuota": c if isinstance(c, (int, float)) else 50}
        if x.get("kind") == "weekly_scoped" and nombre == "fable":
            fable, cuota = x.get("percent"), cuotas.get(i)
    semanal = (crudo.get("seven_day") or {}).get("utilization")
    for clave, tipo in (("five_hour", "session"), ("seven_day", "weekly_all")):       # el formato de antes, por si falta `limits`
        x = crudo.get(clave) or {}
        if x.get("utilization") is not None and not any(v["tipo"] == tipo for v in ventanas):
            ventanas.append({"tipo": tipo, "modelo": "", "pct": x.get("utilization"), "reinicio": _instante(x.get("resets_at"))})
    cuota = cuota if isinstance(cuota, (int, float)) else 50
    return {"disponible": True, "semanal": semanal, "fable": fable, "cuota_fable": cuota, "propios": propios,
            "ventanas": ventanas, "usd_por_punto": round(PLAN_USD / SEMANAS * cuota / 100 / 100, 4)}


def bloqueo(d: dict, modelo: str, tope: float = 0, lleno: float = 100) -> dict | None:
    """La ventana de uso que no deja trabajar a ese modelo ahora mismo, o None: la de 5 horas o la semanal llenas, la
    semanal de ese modelo llena, o el cupo que gasta ese modelo (el suyo si lo tiene; si no, el semanal) por encima del
    `tope` que puso el dueño. Si son varias, la que más tarda en reiniciarse: hasta entonces no se sigue.
    Devuelve {tipo, modelo, pct, reinicio, por}; `por` es «lleno» o «tope», y `reinicio`, la hora (o None si no se sabe)."""
    m = (modelo or "").lower()
    propio = next((n for n in (d.get("propios") or {}) if n and n in m), "")       # su cupo propio, si lo tiene
    paradas = []
    for v in d.get("ventanas") or []:
        pct = v.get("pct")
        if not isinstance(pct, (int, float)):
            continue
        suya = (v["tipo"] == "weekly_scoped" and v.get("modelo") == propio and propio) or (v["tipo"] == "weekly_all" and not propio)
        if v["tipo"] == "weekly_scoped" and not (v.get("modelo") and v["modelo"] in m):
            continue                                    # el cupo de otro modelo no le afecta
        if pct >= lleno:
            paradas.append({**v, "por": "lleno"})
        elif tope and suya and pct >= tope:
            paradas.append({**v, "por": "tope"})
    if not paradas:
        return None
    return max(paradas, key=lambda v: v.get("reinicio") or 0)


def del_modelo(d: dict, modelo: str) -> tuple[float | None, float, str]:
    """(el % gastado del cupo que usa ese modelo, cuántos $ vale cada punto, el nombre de ese cupo). El de su familia si la
    tiene propio (Fable), si no el semanal general."""
    m = (modelo or "").lower()
    for nombre, x in (d.get("propios") or {}).items():
        if nombre in m:
            return x.get("pct"), round(PLAN_USD / SEMANAS * x["cuota"] / 100 / 100, 4), nombre
    if "fable" in m:                        # sin lectura de sus cupos propios: el de Fable, por lo que sabemos de él
        return d.get("fable"), round(PLAN_USD / SEMANAS * 0.5 / 100, 4), "fable"
    return d.get("semanal"), round(PLAN_USD / SEMANAS / 100, 4), "semanal"


def apunta(cuenta: str | Path | None, nota: str = "") -> dict:
    d = leer(cuenta)
    fila = {"ts": datetime.now().isoformat(timespec="seconds"), "cuenta": _carpeta(cuenta).resolve().name, "nota": nota,
            **{k: d.get(k) for k in ("semanal", "fable", "usd_por_punto", "error") if d.get(k) is not None}}
    with LIBRO.open("a", encoding="utf-8") as f:
        f.write(json.dumps(fila, ensure_ascii=False) + "\n")
    return d


def _de_registro(registro: Path) -> tuple[str | None, float]:
    """El modelo de una sesión y lo que consumió, leídos de su registro crudo (`sesion-N.jsonl`, el stream del CLI), en
    «tokens de entrada equivalentes»: la entrada pesa 1, la salida 5, escribir en la caché 1,25 (5 min) o 2 (1 h) y leerla
    0,1. Cada mensaje cuenta una vez (el stream lo repite por bloque), y entran los de los subagentes."""
    modelo, usos = None, {}
    try:
        lineas = registro.read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return None, 0.0
    for linea in lineas:
        try:
            e = json.loads(linea)
        except ValueError:
            continue
        if e.get("type") == "system" and e.get("subtype") == "init" and not modelo:
            modelo = e.get("model")
        elif e.get("type") == "assistant":
            m = e.get("message") or {}
            if m.get("id") and m.get("usage"):
                usos[m["id"]] = m["usage"]
    peso = 0.0
    for u in usos.values():
        cc = u.get("cache_creation") or {}
        h1 = float(cc.get("ephemeral_1h_input_tokens") or 0)
        m5 = float(cc.get("ephemeral_5m_input_tokens") or 0) if cc else float(u.get("cache_creation_input_tokens") or 0)
        peso += (float(u.get("input_tokens") or 0) + 5 * float(u.get("output_tokens") or 0) + 1.25 * m5 + 2 * h1
                 + 0.1 * float(u.get("cache_read_input_tokens") or 0))
    return modelo, peso


def coste() -> dict:
    """Por cuenta y por cupo: los puntos gastados entre su primera y su última marca y cuántos dólares son; y por vídeo,
    su parte (en proporción a lo que el CLI dice que consumió cada sesión de ese cupo). Las sesiones de Fable se reparten
    los puntos de Fable; las de los demás modelos, lo que subió el semanal sin contar lo que puso Fable."""
    marcas: dict[str, list[dict]] = {}
    if LIBRO.exists():
        for linea in LIBRO.read_text(encoding="utf-8").splitlines():
            try:
                m = json.loads(linea)
            except ValueError:
                continue
            if isinstance(m.get("fable"), (int, float)) and isinstance(m.get("semanal"), (int, float)):
                marcas.setdefault(m["cuenta"], []).append(m)
    sesiones: dict[str, list[tuple[str, float, str]]] = {}
    # Una sesión cortada desde fuera (la app se cerró, el proceso murió) no deja fila en sesiones.jsonl, pero sí su registro
    # crudo y la marca de cupo de cuando empezó (con su cuenta). Lo que costó se estima de su registro, a la escala de las
    # sesiones acabadas del mismo modelo (su «precio de API» dividido por sus tokens equivalentes).
    empiezan = {}
    for linea in (LIBRO.read_text(encoding="utf-8").splitlines() if LIBRO.exists() else []):
        try:
            m = json.loads(linea)
        except ValueError:
            continue
        hallado = re.match(r"(.+?) · sesión (\d+) · empieza$", str(m.get("nota") or ""))
        if hallado:
            empiezan[(hallado.group(1), int(hallado.group(2)))] = m.get("cuenta")
    escala: dict[str, list[float]] = {}            # modelo → [precio de API, tokens equivalentes] de las sesiones acabadas
    cortadas: list[tuple[str, str | None, str | None, float, int]] = []
    for carpeta in sorted(p for p in (RAIZ / "videos").iterdir() if p.is_dir()):
        filas = {}
        libro = carpeta / "sesiones.jsonl"
        for linea in (libro.read_text(encoding="utf-8").splitlines() if libro.exists() else []):
            try:
                s = json.loads(linea)
            except ValueError:
                continue
            filas[s.get("sesion")] = s
            cupo = "fable" if "fable" in str(s.get("modelo") or "fable").lower() else "semanal"
            sesiones.setdefault(s.get("cuenta") or "", []).append((carpeta.name, float(s.get("coste_api_usd") or 0), cupo))
        for registro in carpeta.glob("sesion-*.jsonl"):
            try:
                n = int(registro.stem.split("-")[1])
            except (IndexError, ValueError):
                continue
            modelo, peso = _de_registro(registro)
            if n in filas:
                if filas[n].get("coste_api_usd") and peso:
                    e = escala.setdefault(str(filas[n].get("modelo") or modelo), [0.0, 0.0])
                    e[0] += float(filas[n]["coste_api_usd"]); e[1] += peso
            elif peso:
                cortadas.append((carpeta.name, empiezan.get((carpeta.name, n)), modelo, peso, n))
    salida: dict = {"cuentas": {}, "videos": {}, "estimadas": []}
    for video, cuenta, modelo, peso, n in cortadas:
        e = escala.get(str(modelo))
        if not cuenta or not e or not e[1]:
            salida["estimadas"].append(f"{video} · sesión {n}: cortada, sin " + ("su cuenta" if not cuenta else f"una sesión acabada de {modelo} con la que medirla"))
            continue
        api = peso * e[0] / e[1]
        cupo = "fable" if "fable" in str(modelo).lower() else "semanal"
        sesiones.setdefault(cuenta, []).append((video, api, cupo))
        salida["estimadas"].append(f"{video} · sesión {n}: cortada desde fuera; contada por su registro (unos {api:.2f} $ de API)")
    usd_fable, usd_semanal = PLAN_USD / SEMANAS * 0.5 / 100, PLAN_USD / SEMANAS / 100
    for cuenta, ms in marcas.items():
        # si el cupo se renovó a mitad (la marca baja), se suman los tramos que suben
        p_fable = sum(max(0.0, b["fable"] - a["fable"]) for a, b in zip(ms, ms[1:]))
        p_semanal = sum(max(0.0, b["semanal"] - a["semanal"]) for a, b in zip(ms, ms[1:]))
        # lo que no puso Fable: lo que subió el semanal en los tramos en que Fable no se movió. (Restar «la mitad de lo de
        # Fable» al total deja restos de redondeo, que son porcentajes enteros, y se los llevaba Opus. Si una cuenta corre
        # Fable y Opus a la vez, lo de Opus en esos tramos no se cuenta: no se puede separar.)
        p_otros = sum(max(0.0, b["semanal"] - a["semanal"]) for a, b in zip(ms, ms[1:]) if b["fable"] - a["fable"] <= 0)
        for cupo, puntos, usd_punto in (("fable", p_fable, usd_fable), ("semanal", p_otros, usd_semanal)):
            suyas = [(v, c) for v, c, k in sesiones.get(cuenta, []) if k == cupo]
            api = sum(c for _, c in suyas)
            if not suyas and not puntos:
                continue
            salida["cuentas"][f"{cuenta} · {cupo}"] = {"cupo": cupo, "puntos": round(puntos, 1), "usd": round(puntos * usd_punto, 2),
                                                       "api_equivalente": round(api, 2),
                                                       "usd_por_dolar_de_api": round(puntos * usd_punto / api, 4) if api else None}
            for video, c in suyas:
                v = salida["videos"].setdefault(video, {"puntos": {}, "usd": 0.0})
                if api:
                    v["puntos"][cupo] = round(v["puntos"].get(cupo, 0.0) + puntos * c / api, 2)
                    v["usd"] = round(v["usd"] + puntos * usd_punto * c / api, 2)
    return salida


def texto_puntos(v: dict) -> str:
    """«34,8 % de Fable» o «9,0 % del semanal», o los dos si el vídeo usó los dos cupos."""
    return " + ".join(f"{p:.1f} % {'de Fable' if k == 'fable' else 'del semanal'}" for k, p in (v.get("puntos") or {}).items()) or "0 %"


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    args = sys.argv[1:]
    if args and args[0] == "coste":
        d = coste()
        for c, x in d["cuentas"].items():
            print(f"cuenta {c}: {x['puntos']} % {'del cupo de Fable' if x['cupo'] == 'fable' else 'del semanal (Opus y los demás)'}"
                  f" = {x['usd']:.2f} $"
                  + (f"  (1 $ de «precio de API» del CLI ≈ {x['usd_por_dolar_de_api']:.3f} $ de suscripción)" if x["usd_por_dolar_de_api"] else ""))
        for v, x in sorted(d["videos"].items()):
            print(f"  {v:34} {texto_puntos(x):28} · {x['usd']:.2f} $")
        for nota in d.get("estimadas") or []:
            print(f"  · {nota}")
        return 0
    apuntar = bool(args and args[0] == "apunta")
    cuenta = (args[1] if len(args) > 1 else None) if apuntar else (args[0] if args else None)
    d = apunta(cuenta, "a mano") if apuntar else leer(cuenta)
    if not d.get("disponible"):
        print(f"✗ {d.get('error')}")
        return 1
    print(f"{_carpeta(cuenta).resolve().name}: semanal {d['semanal']} % · Fable {d['fable']} % (su cupo es el {d['cuota_fable']} % del semanal) · "
          f"cada 1 % de Fable = {d['usd_por_punto']:.2f} $")
    return 0


if __name__ == "__main__":
    sys.exit(main())
