"""Capa multi-IA para Fábrica de Shorts IA (solo CLIs por suscripción/créditos o locales, sin coste de API key).

Proveedores soportados:
  - codex    : OpenAI Codex CLI (`codex`, suscripción ChatGPT Plus/Pro)
  - claude   : Claude Code CLI (`claude`, suscripción Claude Pro/Max)
  - opencode : OpenCode CLI (`opencode`, modelos gratuitos, locales MLX o suscripciones OAuth)
  - agy      : Antigravity CLI (`agy`, créditos de Google Antigravity)
  - gemini   : Gemini CLI (`gemini`, cuenta de Google / AI Pro)

Todos los procesos hijos eliminan las variables `*_API_KEY` de LLM para garantizar que se usan
créditos/suscripción de la cuenta del CLI y nunca facturación por API key.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import tempfile
import time
from pathlib import Path

API_KEY_VARS = re.compile(
    r"^(ANTHROPIC_API_KEY|OPENAI_API_KEY|GEMINI_API_KEY|GOOGLE_API_KEY|GOOGLE_GENERATIVE_AI_API_KEY)$",
    re.I,
)
CLAUDE_ENV_STRIP = re.compile(r"^(ANTHROPIC_|CLAUDE_|CLAUDECODE$)")

# Catálogo de modelos visibles en el panel y aceptados en `fabrica.py`
# Solo modelos por suscripción/créditos, gratuitos o 100 % locales (ocultos los de API de pago).
MODELOS: dict[str, dict] = {
    "agy:gemini-4-neon-high": {
        "nombre": "Antigravity · Gemini 4 Neon (High)",
        "proveedor": "agy",
        "cupo": "externo",
        "lema": "Modelo `gemini-4-neon-high` · alta calidad con tus créditos de Antigravity",
        "detalle": "Sin API key: usa tu sesión de Antigravity CLI.",
    },
    "agy:gemini-4-carbon-medium": {
        "nombre": "Antigravity · Gemini 4 Carbon (Medium)",
        "proveedor": "agy",
        "cupo": "externo",
        "lema": "Modelo `gemini-4-carbon-medium` · más ligero, ahorra créditos de Antigravity",
        "detalle": "Sin API key: menor consumo de créditos en Antigravity.",
    },
    "agy:claude-opus-5-5-high": {
        "nombre": "Antigravity · Claude Opus 5.5 (High)",
        "proveedor": "agy",
        "cupo": "externo",
        "lema": "Modelo `claude-opus-5-5-high` · esfuerzo alto con tus créditos de Antigravity",
        "detalle": "Sin API key ni suscripción aparte: corre sobre tu cuenta de Antigravity.",
    },
    "agy:claude-sonnet-5-5-medium": {
        "nombre": "Antigravity · Claude Sonnet 5.5 (Medium)",
        "proveedor": "agy",
        "cupo": "externo",
        "lema": "Modelo `claude-sonnet-5-5-medium` · equilibrado con créditos de Antigravity",
        "detalle": "Sin API key: buen balance calidad/consumo en Antigravity.",
    },
    "codex:gpt-6.1-sol@high": {
        "nombre": "ChatGPT · GPT-6.1 (Alto)",
        "proveedor": "codex",
        "cupo": "externo",
        "lema": "GPT-6.1 Sol · razonamiento alto (`high`) con tu cuenta ChatGPT",
        "detalle": "Modelo explícito gpt-6.1-sol con razonamiento alto y tu suscripción de ChatGPT.",
    },
    "codex:auto@high": {
        "nombre": "OpenAI Codex · Automático (High)",
        "proveedor": "codex",
        "cupo": "externo",
        "lema": "Modelo predeterminado de Codex · esfuerzo `high` (cuenta ChatGPT, sin API)",
        "detalle": "Sin API key: usa tu suscripción de ChatGPT vía Codex CLI.",
    },
    "codex:auto@xhigh": {
        "nombre": "OpenAI Codex · Automático (XHigh)",
        "proveedor": "codex",
        "cupo": "externo",
        "lema": "Modelo predeterminado de Codex · esfuerzo `xhigh` (cuenta ChatGPT, sin API)",
        "detalle": "Sin API key: máxima capacidad de razonamiento en tu plan ChatGPT.",
    },
    "codex:auto@medium": {
        "nombre": "OpenAI Codex · Automático (Medium)",
        "proveedor": "codex",
        "cupo": "externo",
        "lema": "Modelo predeterminado de Codex · esfuerzo `medium` (cuenta ChatGPT, sin API)",
        "detalle": "Sin API key: razonamiento medio con tu suscripción de ChatGPT.",
    },
    "claude-opus-5-5": {
        "nombre": "Claude Code · Opus 5.5 (High)",
        "proveedor": "claude",
        "cupo": "semanal",
        "lema": "Modelo `claude-opus-5-5` · esfuerzo `high` en tu cuenta Claude Pro/Max",
        "detalle": "Gasta del cupo semanal general de tu suscripción de Claude.",
    },
    "claude-fable-5-2": {
        "nombre": "Claude Code · Fable 5.2 (High)",
        "proveedor": "claude",
        "cupo": "fable",
        "lema": "Modelo `claude-fable-5-2` · esfuerzo `high` (cupo propio de Fable)",
        "detalle": "Gasta su propio cupo (Fable), aparte del semanal.",
    },
    "opencode:mlx-local/mlx-community/Qwen3.5-9B-MLX-4bit": {
        "nombre": "Qwen 3.5 9B · Local M5 (MLX)",
        "proveedor": "mlx_local",
        "cupo": "externo",
        "lema": "100 % local en tu Mac M5 (http://127.0.0.1:8080/v1) · sin límites ni nube",
        "detalle": "Corre en local vía OpenCode + servidor MLX (:8080). Coste 0 y sin cupos.",
    },
    "opencode:mlx-local/mlx-community/Qwen3-14B-4bit": {
        "nombre": "Qwen 3 14B · Local M5 (MLX)",
        "proveedor": "mlx_local",
        "cupo": "externo",
        "lema": "100 % local en tu Mac M5 (http://127.0.0.1:8080/v1) · más capaz, sin límites",
        "detalle": "Corre en local vía OpenCode + servidor MLX (:8080). Coste 0 y sin cupos.",
    },
    "opencode:opencode/deepseek-v4.1-flash-free": {
        "nombre": "OpenCode · DeepSeek V4.1 Flash (Cloud gratis)",
        "proveedor": "opencode",
        "cupo": "externo",
        "lema": "Modelo en la nube gratuita de OpenCode · coste 0 (puede tener límites de tasa)",
        "detalle": "No es local: corre en los servidores gratuitos de OpenCode.",
    },
    "opencode:opencode/subq-savant-1.4-free": {
        "nombre": "OpenCode · SubQ Savant 1.4 (Cloud gratis)",
        "proveedor": "opencode",
        "cupo": "externo",
        "lema": "Contexto 4M + visión + razonamiento fuerte en código · gratis en OpenCode (con límites dinámicos)",
        "detalle": "Nube gratuita de OpenCode. Excelente en proyectos largos con muchos archivos y revisión visual.",
    },
    "opencode:opencode/nemotron-3.5-super-vl-free": {
        "nombre": "OpenCode · Nemotron 3.5 Super VL (Cloud gratis)",
        "proveedor": "opencode",
        "cupo": "externo",
        "lema": "NVIDIA 120B+ multimodal · 1M contexto + visión + velocidad · gratis en OpenCode",
        "detalle": "Nube gratuita de OpenCode. Muy rápido y sólido revisando capturas 3D.",
    },
    "opencode:opencode/mimo-v2.6-flash-free": {
        "nombre": "OpenCode · MiMo V2.6 Flash (Cloud gratis)",
        "proveedor": "opencode",
        "cupo": "externo",
        "lema": "Modelo `mimo-v2.6-flash-free` · gratis por tiempo limitado en OpenCode",
        "detalle": "Nube gratuita de OpenCode. Sin retención declarada ni entrenamiento con tus datos (sumado 2026-12-12, sin probar aún en un video).",
    },
    "opencode:opencode/hy4-flash-free": {
        "nombre": "OpenCode · Hy4 Flash (Cloud gratis)",
        "proveedor": "opencode",
        "cupo": "externo",
        "lema": "Modelo `hy4-flash-free` · gratis por tiempo limitado en OpenCode",
        "detalle": "Nube gratuita de OpenCode. Retención cero y sin entrenamiento con tus datos (sumado 2026-12-12, sin probar aún en un video).",
    },
}

def incorpora_gratis_opencode(ruta: Path | None = None) -> list[str]:
    """Incorpora el catálogo gratuito comprobado por el instalador, sin IDs pagos."""
    ruta = ruta or Path(__file__).resolve().parents[2] / 'datos/panel/modelos-opencode.json'
    try:
        modelos = json.loads(ruta.read_text()).get('modelos_gratis', [])
    except (OSError, ValueError, AttributeError):
        return []
    if not isinstance(modelos, list):
        return []
    incorporados = []
    for slug in modelos:
        if not isinstance(slug, str) or not re.fullmatch(r'opencode/[\w.-]+-free', slug):
            continue
        ident = 'opencode:' + slug
        MODELOS.setdefault(ident, {'nombre': 'OpenCode · ' + slug.split('/')[1], 'proveedor': 'opencode',
                                  'cupo': 'externo', 'lema': 'Gratuito según el catálogo consultado al instalar',
                                  'detalle': 'Disponibilidad sujeta al cupo del proveedor.'})
        incorporados.append(ident)
    return incorporados


incorpora_gratis_opencode()


PROVEEDORES_INFO: dict[str, dict] = {
    "agy": {
        "nombre": "Antigravity",
        "bin": "agy",
        "env_bin": "FABRICA_AGY_BIN",
        "como": "Instala el CLI `agy` y autentícate con tu cuenta de Google Antigravity.",
    },
    "codex": {
        "nombre": "OpenAI Codex",
        "bin": "codex",
        "env_bin": "FABRICA_CODEX_BIN",
        "como": "Ejecuta `codex login` en la terminal con tu cuenta de ChatGPT.",
    },
    "claude": {
        "nombre": "Claude Code",
        "bin": "claude",
        "env_bin": "FABRICA_CLAUDE_BIN",
        "como": "Conecta aquí o ejecuta `claude auth login` en la terminal.",
    },
    "mlx_local": {
        "nombre": "Qwen Local M5 (MLX)",
        "bin": "opencode",
        "env_bin": "FABRICA_OPENCODE_BIN",
        "como": "Enciende tu servidor MLX en http://127.0.0.1:8080/v1 (sin límites ni nube).",
    },
    "opencode": {
        "nombre": "OpenCode (Cloud gratis)",
        "bin": "opencode",
        "env_bin": "FABRICA_OPENCODE_BIN",
        "como": "Modelos gratuitos alojados en OpenCode (puede tener límites de uso).",
    },
}

_CACHE_DISP: tuple[float, str, dict[str, dict]] = (0.0, "", {})


def proveedor_de(modelo: str | None) -> str:
    m = (modelo or "").strip()
    if m.startswith("opencode:"):
        return "opencode"
    if m in MODELOS:
        p = MODELOS[m]["proveedor"]
        return "opencode" if p == "mlx_local" else p
    if ":" in m:
        p = m.split(":", 1)[0].lower()
        if p in PROVEEDORES_INFO or p == "gemini":
            return "opencode" if p == "mlx_local" else p
    return "claude"


def modelo_y_esfuerzo(modelo: str | None) -> tuple[str, str]:
    """Separa `prov:slug@effort` → (slug, effort). Para `auto`/`default` devuelve ('', '')."""
    m = (modelo or "").strip()
    if ":" in m:
        _, resto = m.split(":", 1)
    else:
        resto = m
    esf = ""
    if "@" in resto:
        resto, esf = resto.rsplit("@", 1)
    # Compatibilidad con encargos y selecciones guardadas del catálogo anterior.
    # Estos nombres del catálogo de la app no son accesibles en el CLI con ChatGPT.
    if m.startswith("codex:") and resto in ("gpt-6.2-sol", "gpt-5.6-luna"):
        resto = "auto"
    if resto in ("", "auto", "default"):
        return "", esf
    return resto, esf


def modelo_real(modelo: str | None) -> str:
    return modelo_y_esfuerzo(modelo)[0]


def es_modelo_valido(modelo: str | None) -> bool:
    m = (modelo or "").strip()
    if not m:
        return False
    if m in MODELOS:
        return True
    if ":" in m and m.split(":", 1)[0].lower() in PROVEEDORES_INFO:
        return True
    return m.startswith("claude-")


def nombre_modelo(modelo: str | None) -> str:
    m = (modelo or "").strip()
    if m in MODELOS:
        return MODELOS[m]["nombre"]
    alias = {
        "codex:auto": "OpenAI Codex · Automático",
        "codex:gpt-6.1-sol@high": "OpenAI Codex · GPT-6.1 Sol (High)",
        "codex:gpt-6.1-sol@xhigh": "OpenAI Codex · GPT-6.1 Sol (XHigh)",
        "agy:claude-sonnet-5-5-high": "Antigravity · Claude Sonnet 5.5 (High)",
    }
    return alias.get(m) or m or "IA"


def binario(prov: str) -> str | None:
    info = PROVEEDORES_INFO.get(prov)
    if not info:
        return None
    ruta = os.environ.get(info["env_bin"])
    if not ruta and prov in ("opencode", "mlx_local"):
        local = Path(__file__).resolve().parents[2] / "node_modules/.bin"
        local /= "opencode.cmd" if os.name == "nt" else "opencode"
        if local.is_file():
            ruta = str(local)
    if not ruta and prov == "codex":
        # Instalación aislada y versionada de la fábrica: el CLI global puede
        # tener un catálogo viejo que rechaza modelos disponibles para la cuenta.
        local = Path(__file__).resolve().parents[2] / "datos/herramientas/codex-cli/node_modules/.bin"
        local /= "codex.cmd" if os.name == "nt" else "codex"
        if local.is_file():
            ruta = str(local)
    ruta = ruta or shutil.which(info["bin"])
    if ruta and os.name == "nt" and prov == "claude" and ruta.lower().endswith((".cmd", ".ps1")):
        exe = Path(ruta).parent / "node_modules" / "@anthropic-ai" / "claude-code" / "bin" / "claude.exe"
        if exe.is_file():
            return str(exe)
    return ruta


_CACHE_MODELOS_CODEX: tuple[float, str, dict] = (0.0, "", {})


def verifica_modelo_codex(modelo: str) -> None:
    """Comprueba modelo y esfuerzo contra el catálogo del CLI efectivo, sin generar texto."""
    global _CACHE_MODELOS_CODEX
    if proveedor_de(modelo) != "codex":
        return
    slug, esfuerzo = modelo_y_esfuerzo(modelo)
    if not slug:
        return
    exe = binario("codex")
    if not exe:
        raise RuntimeError("No encuentro el CLI de Codex instalado.")
    ahora, previo, catalogo = _CACHE_MODELOS_CODEX
    if previo != exe or time.time() - ahora >= 60 or not catalogo:
        try:
            r = subprocess.run([exe, "debug", "models"], env=_entorno_base("codex"),
                               capture_output=True, text=True, timeout=30)
            if r.returncode:
                raise ValueError("catálogo no disponible")
            datos = json.loads(r.stdout)
            modelos = datos.get("models", []) if isinstance(datos, dict) else datos
            catalogo = {m["slug"]: m for m in modelos if m.get("slug")}
        except (OSError, ValueError, subprocess.TimeoutExpired):
            raise RuntimeError("No se pudo comprobar el catálogo de Codex. Revisa la conexión y la versión del CLI.") from None
        _CACHE_MODELOS_CODEX = (time.time(), exe, catalogo)
    if slug not in catalogo:
        raise RuntimeError(f"{nombre_modelo(modelo)} no aparece en el catálogo del CLI de Codex activo. "
                           "Actualiza ese CLI o revisa su acceso antes de producir. No se cambió de modelo.")
    niveles = {x.get("effort") for x in catalogo[slug].get("supported_reasoning_levels", [])}
    if esfuerzo and niveles and esfuerzo not in niveles:
        raise RuntimeError(f"El modelo {slug} no admite el razonamiento {esfuerzo} en este CLI.")


def error_codex(texto: str) -> str:
    """Convierte errores JSON anidados del proveedor en un mensaje que el panel pueda mostrar."""
    for _ in range(3):
        try:
            dato = json.loads(texto)
        except (ValueError, TypeError):
            break
        if not isinstance(dato, dict):
            break
        error = dato.get("error")
        nuevo = error.get("message") if isinstance(error, dict) else dato.get("message")
        if not isinstance(nuevo, str):
            break
        texto = nuevo
    if "not supported when using Codex with a ChatGPT account" in texto or "model_not_in_accessible_catalog" in texto:
        return "Codex rechazó el modelo elegido. Comprueba la versión del CLI y su catálogo; no se cambió de modelo."
    return texto


def _entorno_base(prov: str, cuenta_claude: Path | None = None, modelo: str = "", raiz: Path | None = None) -> dict:
    if prov == "claude":
        env = {k: v for k, v in os.environ.items() if not CLAUDE_ENV_STRIP.match(k)}
        if cuenta_claude is not None:
            env["CLAUDE_CONFIG_DIR"] = str(cuenta_claude)
        env["CLAUDE_CODE_DISABLE_BACKGROUND_TASKS"] = "1"
        if modelo:
            env["CLAUDE_CODE_SUBAGENT_MODEL"] = modelo
            env["ANTHROPIC_DEFAULT_HAIKU_MODEL"] = modelo
            env["ANTHROPIC_SMALL_FAST_MODEL"] = modelo
        env["BASH_DEFAULT_TIMEOUT_MS"] = "600000"
        env["BASH_MAX_TIMEOUT_MS"] = "3000000"
    else:
        # Eliminar cualquier *_API_KEY de LLM para forzar el uso de suscripción/créditos del CLI
        env = {k: v for k, v in os.environ.items() if not API_KEY_VARS.match(k)}
    env["PYTHONIOENCODING"] = "utf-8"
    env["PYTHONUTF8"] = "1"
    if raiz is not None:
        env["FABRICA_RAIZ"] = str(raiz)
    if prov == "opencode":
        from entorno_opencode import aislar_opencode
        env = aislar_opencode(env, Path(__file__).resolve().parents[2])
    return env


def _checa_codex(exe: str) -> tuple[bool, str]:
    try:
        r = subprocess.run([exe, "login", "status"], capture_output=True, text=True, timeout=8)
        txt = ((r.stdout or "") + " " + (r.stderr or "")).strip()
        if r.returncode == 0 and "logged in" in txt.lower():
            return True, txt.splitlines()[0][:80]
        return False, "Sin sesión (ejecuta `codex login`)"
    except Exception:
        return False, "No se pudo comprobar sesión"


def _checa_claude(exe: str, carpeta: Path | None = None) -> tuple[bool, str]:
    # Comprueba primero carpeta gestionada del panel y luego la sesión nativa del CLI (incluye Llavero macOS)
    candidatas: list[Path | None] = []
    if carpeta is not None:
        candidatas.append(carpeta)
    candidatas.append(None)
    for c in candidatas:
        try:
            env = {k: v for k, v in os.environ.items() if not CLAUDE_ENV_STRIP.match(k)}
            if c is not None:
                env["CLAUDE_CONFIG_DIR"] = str(c)
            r = subprocess.run([exe, "auth", "status", "--json"], capture_output=True, text=True, timeout=10, env=env)
            d = json.loads((r.stdout or "").strip() or "{}")
            if d.get("loggedIn"):
                correo = d.get("email") or d.get("subscriptionType") or "conectada"
                return True, f"Sesión activa ({correo})"
        except Exception:
            continue
    return False, "Sin sesión (`claude auth login`)"


def _checa_mlx() -> tuple[bool, str]:
    import urllib.request
    try:
        with urllib.request.urlopen("http://127.0.0.1:8080/v1/models", timeout=0.6) as r:
            if r.status == 200:
                return True, "Servidor MLX activo en :8080 (100 % local, sin límites)"
    except Exception:
        pass
    return False, "Servidor MLX apagado en :8080 (enciéndelo para usar Qwen local)"


def disponibles(carpeta_claude: Path | None = None, forzar: bool = False) -> dict[str, dict]:
    global _CACHE_DISP
    clave_c = str(carpeta_claude or "")
    if not forzar and _CACHE_DISP[1] == clave_c and time.time() - _CACHE_DISP[0] < 30 and _CACHE_DISP[2]:
        return _CACHE_DISP[2]
    res: dict[str, dict] = {}
    for prov, info in PROVEEDORES_INFO.items():
        exe = binario(prov)
        if not exe:
            res[prov] = {
                "clave": prov,
                "nombre": info["nombre"],
                "instalado": False,
                "listo": False,
                "detalle": "No instalado",
                "como": info["como"],
                "binario": None,
            }
            continue
        if prov == "codex":
            listo, detalle = _checa_codex(exe)
        elif prov == "claude":
            listo, detalle = _checa_claude(exe, carpeta_claude)
        elif prov == "mlx_local":
            listo, detalle = _checa_mlx()
        elif prov == "opencode":
            listo, detalle = True, "Cloud gratis de OpenCode (puede tener límites de tasa)"
        elif prov == "agy":
            listo, detalle = True, "Sesión compartida con Antigravity (créditos activos)"
        elif prov == "gemini":
            listo, detalle = True, "Gemini CLI detectado"
        else:
            listo, detalle = True, "Disponible"
        res[prov] = {
            "clave": prov,
            "nombre": info["nombre"],
            "instalado": True,
            "listo": listo,
            "detalle": detalle,
            "como": info["como"],
            "binario": exe,
        }
    _CACHE_DISP = (time.time(), clave_c, res)
    return res


def modelo_defecto(carpeta_claude: Path | None = None) -> str:
    d = disponibles(carpeta_claude)
    if d.get("agy", {}).get("listo"):
        return "agy:gemini-4-neon-high"
    if d.get("codex", {}).get("listo"):
        return "codex:auto@high"
    if d.get("claude", {}).get("listo"):
        return "claude-opus-5-5"
    if d.get("gemini", {}).get("listo"):
        return "gemini:auto"
    if d.get("opencode", {}).get("listo"):
        return "opencode:opencode/deepseek-v4.1-flash-free"
    return "agy:gemini-4-neon-high"


# ------------------------------------------------------------------------------------------------ producción (fabrica.py)

def _permisos(cmd):
    if os.environ.get("FABRICA_AUTONOMIA_AMPLIADA") == "1":
        return cmd
    excluidos = {"--dangerously-skip-permissions", "--dangerously-bypass-approvals-and-sandbox", "--yolo"}
    return [x for x in cmd if x not in excluidos]


def comando_producir(modelo: str, esfuerzo: str | None, retomar: str | None, raiz: Path, prompt: str) -> tuple[list[str], str | None]:
    """Devuelve (cmd, texto_para_stdin). Si texto_para_stdin es None, el prompt ya va en cmd."""
    prov = proveedor_de(modelo)
    exe = binario(prov)
    if not exe:
        raise RuntimeError(f"No encuentro el CLI `{PROVEEDORES_INFO.get(prov, {}).get('bin', prov)}` en el PATH")
    m, esf_modelo = modelo_y_esfuerzo(modelo)
    esf = esf_modelo or esfuerzo or "high"

    if prov == "claude":
        cmd = [exe, "-p", "--model", m or "claude-opus-5-5", "--dangerously-skip-permissions",
               "--output-format", "stream-json", "--verbose"]
        if esf:
            cmd += ["--effort", esf]
        if retomar:
            cmd += ["--resume", retomar]
        return _permisos(cmd), prompt

    if prov == "codex":
        if retomar:
            cmd = [exe, "exec", "resume", "--ignore-user-config", "--dangerously-bypass-approvals-and-sandbox",
                   "--skip-git-repo-check", "--json"]
            if m:
                cmd += ["-m", m]
            if esf:
                cmd += ["-c", f'model_reasoning_effort="{esf}"']
            cmd += [retomar, "-"]
        else:
            cmd = [exe, "exec", "--ignore-user-config", "--dangerously-bypass-approvals-and-sandbox",
                   "--skip-git-repo-check", "--json", "-C", str(raiz)]
            if m:
                cmd += ["-m", m]
            if esf:
                cmd += ["-c", f'model_reasoning_effort="{esf}"']
            cmd += ["-"]
        return _permisos(cmd), prompt

    if prov == "agy":
        cmd = [exe, "--dangerously-skip-permissions", "--output-format", "stream-json"]
        if m:
            cmd += ["--model", m]
        if retomar:
            cmd += ["--conversation", retomar]
        cmd += ["-p", prompt]
        return _permisos(cmd), None

    if prov == "gemini":
        cmd = [exe, "-p", "", "--yolo", "--output-format", "stream-json"]
        if m:
            cmd += ["-m", m]
        if retomar:
            cmd += ["--resume", retomar]
        return _permisos(cmd), prompt

    if prov == "opencode":
        cmd = [exe, "--print-logs", "--log-level", "ERROR", "run", "--format", "json", "--dir", str(raiz)]
        prompt += ('\n\nOpenCode: los ayudantes están en .opencode/agents/. Para delegar, usa task con '
                   'description, prompt y subagent_type (verificador, constructor-plato, montador-acto, sonidista o critico). '
                   'No uses la sintaxis de Claude ni run_in_background. El ayudante hereda el modelo elegido.')
        prompt += (f'\nDirectorio de trabajo de la fábrica: {Path(raiz).resolve()}. '
                   'Las rutas videos/, herramientas/, motor/ y .claude/ son relativas a ese directorio. '
                   f'En bash usa workdir="{Path(raiz).resolve()}". Resuelve todos los archivos del encargo desde allí.')
        prompt += ('\nSi un ayudante falla por parámetros o una ruta inválida, corrige la llamada una vez. '
                   'Si persiste, realiza esa parte directamente sobre los archivos del video y registra la limitación. '
                   'Conserva los permisos: resuelve las rutas dentro del proyecto sin ampliar el acceso.')
        if m:
            cmd += ["-m", m]
        if retomar:
            cmd += ["-s", retomar]
        cmd.append(prompt)
        return _permisos(cmd), None

    raise RuntimeError(f"Proveedor de IA desconocido: {prov}")


def error_opencode_log(linea: str) -> str | None:
    """Errores de disponibilidad emitidos por el CLI fuera del stream JSON."""
    if not (re.search(r'level=ERROR\b', linea) or re.match(r'^\s*Error:', linea)):
        return None
    if re.search(r'\bsmall=true\b|\bagent=(?:title|summary|summarize)\b', linea):
        return None  # Un título auxiliar fallido no invalida la producción principal.
    match = re.search(r'Free usage limit reached|rate.limit|quota|usage.limit|Model (?:unavailable|not found)|'
                      r'ProviderModelNotFoundError|Unauthorized|Forbidden|invalid.api.key|service.unavailable|overloaded',
                      linea, re.I)
    return linea[match.start():].strip()[:400] if match else None


def normaliza_evento(prov: str, ev: dict) -> dict | None:
    """Convierte eventos JSONL de cualquier CLI al formato estándar de `fabrica.py` (compatible con Claude stream-json)."""
    if prov == "claude":
        return ev

    t = ev.get("type")

    if prov == "codex":
        if t == "thread.started":
            return {"type": "system", "subtype": "init", "session_id": ev.get("thread_id")}
        if t == "item.completed":
            item = ev.get("item") or {}
            it = item.get("type")
            if it == "agent_message" and item.get("text"):
                return {"type": "assistant", "message": {"content": [{"type": "text", "text": item["text"]}]}}
            if it == "command_execution":
                cmd = item.get("command") or ""
                return {"type": "assistant", "message": {"content": [{"type": "tool_use", "name": "Bash", "input": {"command": cmd}}]}}
            if it in ("file_change", "mcp_tool_call", "web_search"):
                detalle = item.get("query") or item.get("tool") or str(item.get("changes") or "")[:160]
                return {"type": "assistant", "message": {"content": [{"type": "tool_use", "name": it, "input": {"description": detalle}}]}}
            if it == "error" and item.get("message"):
                return {"type": "assistant", "message": {"content": [{"type": "text", "text": f"⚠ {item['message']}"}]}}
        if t == "turn.completed":
            return {"type": "result", "subtype": "success", "is_error": False, "result": ""}
        if t == "turn.failed":
            msg = ((ev.get("error") or {}).get("message") or str(ev.get("error") or "error en Codex"))
            return {"type": "result", "subtype": "error", "is_error": True, "result": error_codex(msg)}
        if t == "error":
            return {"type": "result", "subtype": "error", "is_error": True, "result": error_codex(str(ev.get("message") or "error"))}
        return None

    if prov == "opencode":
        sid = ev.get("sessionID")
        part = ev.get("part") or {}
        if t == "step_start" and sid:
            return {"type": "system", "subtype": "init", "session_id": sid}
        if t == "text" and part.get("text"):
            return {"type": "assistant", "message": {"content": [{"type": "text", "text": part["text"]}]}}
        if t == "tool_use":
            name = part.get("tool") or part.get("name") or "tool"
            inp = part.get("state", {}).get("input") or part.get("input") or {}
            return {"type": "assistant", "message": {"content": [{"type": "tool_use", "name": name, "input": inp if isinstance(inp, dict) else {"description": str(inp)}}]}}
        if t == "step_finish":
            reason = part.get("reason")
            if reason == "stop":
                return {"type": "result", "subtype": "success", "is_error": False, "result": ""}
        if t == "error":
            return {"type": "result", "subtype": "error", "is_error": True, "result": str(ev.get("error") or part.get("text") or "error")}
        return None

    if prov == "agy":
        ev_tipo = ev.get("event")
        if ev_tipo == "init":
            return {"type": "system", "subtype": "init", "session_id": ev.get("conversation_id")}
        if ev_tipo == "step_update":
            su = ev.get("step_update") or {}
            st = su.get("step_type") or ""
            estado = su.get("state") or ""
            if st == "user_input":
                return None
            if st == "agent_response":
                txt = (su.get("text") or su.get("response") or "").strip()
                if txt and estado == "DONE":
                    return {"type": "assistant", "message": {"content": [{"type": "text", "text": txt}]}}
                return None
            if estado in ("ACTIVE", "DONE") and st:
                detalle = str(su.get("command") or su.get("path") or su.get("tool_name") or su.get("summary") or st)[:200]
                return {"type": "assistant", "message": {"content": [{"type": "tool_use", "name": st, "input": {"description": detalle}}]}}
            return None
        if ev_tipo == "result":
            res = ev.get("result") or {}
            ok = str(res.get("status") or "").upper() == "SUCCESS"
            return {
                "type": "result",
                "subtype": "success" if ok else "error",
                "is_error": not ok,
                "result": str(res.get("response") or res.get("error") or ""),
                "num_turns": res.get("num_turns"),
                "duration_ms": int(float(res.get("duration_seconds") or 0) * 1000),
            }
        return None

    # Gemini CLI: stream-json muy similar a Claude o con init/message/result
    if t in ("system", "assistant", "result", "rate_limit_event"):
        return ev
    if t == "init":
        return {"type": "system", "subtype": "init", "session_id": ev.get("session_id") or ev.get("conversation_id")}
    if t == "message" and ev.get("role") in ("assistant", "model") and ev.get("content"):
        return {"type": "assistant", "message": {"content": [{"type": "text", "text": str(ev["content"])}]}}
    if t == "tool_use":
        return {"type": "assistant", "message": {"content": [{"type": "tool_use", "name": ev.get("tool_name") or ev.get("name") or "tool",
                                                              "input": ev.get("parameters") or ev.get("input") or {}}]}}
    return None


# ------------------------------------------------------------------------------------------------ ideas (panel/ideas.py)

def llama_idea(modelo: str, prompt: str, sistema: str, entorno_claude: dict | None = None,
               limite: float = 180.0, sin_ventana: dict | None = None) -> tuple[str, dict]:
    """Llamada corta sin herramientas para generar una idea usando el CLI del modelo elegido."""
    prov = proveedor_de(modelo)
    verifica_modelo_codex(modelo)
    exe = binario(prov)
    if not exe:
        raise RuntimeError(f"No encuentro el CLI de {PROVEEDORES_INFO.get(prov, {}).get('nombre', prov)} en esta máquina")
    m, esf_modelo = modelo_y_esfuerzo(modelo)
    kw = sin_ventana or {}

    with tempfile.TemporaryDirectory(prefix="fabrica-idea-") as vacia:
        if prov == "claude":
            cmd = [exe, "-p", "--model", m or "claude-opus-5-5", "--effort", esf_modelo or "high",
                   "--tools", "", "--strict-mcp-config",
                   "--no-session-persistence", "--output-format", "json", "--system-prompt", sistema]
            env = entorno_claude if entorno_claude else _entorno_base("claude", modelo=m)
            try:
                r = subprocess.run(cmd, input=prompt, capture_output=True, text=True, encoding="utf-8", errors="replace",
                                   cwd=vacia, env=env, timeout=limite, **kw)
            except subprocess.TimeoutExpired:
                raise RuntimeError("Claude ha tardado demasiado: prueba otra vez") from None
            try:
                d = json.loads(r.stdout.strip().splitlines()[-1]) if r.stdout.strip() else {}
            except ValueError:
                d = {}
            texto = (d.get("result") or "").strip()
            if r.returncode != 0 or d.get("is_error") or not texto:
                motivo = texto or ((r.stderr or r.stdout or "").strip().splitlines()[-1:] or ["sin respuesta"])[0]
                if re.search(r"(?i)limit|quota|usage", motivo):
                    raise RuntimeError("Tu cupo de Claude está agotado ahora")
                raise RuntimeError(f"Claude no ha dado una idea: {motivo[:160]}")
            return texto, d

        prompt_completo = f"{sistema}\n\n{prompt}"
        env = _entorno_base(prov)

        if prov == "codex":
            salida = Path(vacia) / "respuesta.txt"
            cmd = [exe, "exec", "--ignore-user-config", "--ephemeral", "--skip-git-repo-check",
                   "--sandbox", "read-only", "-o", str(salida)]
            if m:
                cmd += ["-m", m]
            if esf_modelo:
                cmd += ["-c", f'model_reasoning_effort="{esf_modelo}"']
            cmd += ["-"]
            try:
                r = subprocess.run(cmd, input=prompt_completo, capture_output=True, text=True, encoding="utf-8", errors="replace",
                                   cwd=vacia, env=env, timeout=limite, **kw)
            except subprocess.TimeoutExpired:
                raise RuntimeError("Codex ha tardado demasiado: prueba otra vez") from None
            texto = salida.read_text(encoding="utf-8", errors="replace").strip() if salida.is_file() else ""
            if r.returncode != 0 or not texto:
                motivo = ((r.stderr or r.stdout or "").strip().splitlines()[-1:] or ["sin respuesta"])[0]
                raise RuntimeError(f"Codex no ha dado una idea: {motivo[:180]}")
            return texto, {"total_cost_usd": 0.0}

        if prov == "opencode":
            cmd = [exe, "run", "--format", "json"]
            if m:
                cmd += ["-m", m]
            cmd.append(prompt_completo)
            try:
                r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                                   cwd=vacia, env=env, timeout=limite, **kw)
            except subprocess.TimeoutExpired:
                raise RuntimeError("OpenCode ha tardado demasiado: prueba otra vez") from None
            trozos = []
            for linea in (r.stdout or "").splitlines():
                try:
                    ev = json.loads(linea)
                except ValueError:
                    continue
                if ev.get("type") == "text":
                    txt = (ev.get("part") or {}).get("text") or ""
                    if txt:
                        trozos.append(txt)
            texto = "".join(trozos).strip()
            if r.returncode != 0 or not texto:
                motivo = ((r.stderr or r.stdout or "").strip().splitlines()[-1:] or ["sin respuesta"])[0]
                raise RuntimeError(f"OpenCode no ha dado una idea: {motivo[:180]}")
            return texto, {"total_cost_usd": 0.0}

        if prov == "agy":
            cmd = [exe, "--output-format", "json", "--disable-slash-commands"]
            if m:
                cmd += ["--model", m]
            cmd += ["-p", prompt_completo]
            try:
                r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                                   cwd=vacia, env=env, timeout=limite, **kw)
            except subprocess.TimeoutExpired:
                raise RuntimeError("Antigravity ha tardado demasiado: prueba otra vez") from None
            texto = ""
            for linea in reversed((r.stdout or "").splitlines()):
                try:
                    d = json.loads(linea)
                    texto = (d.get("response") or d.get("result") or d.get("text") or "").strip()
                    if texto:
                        break
                except ValueError:
                    continue
            if not texto:
                texto = (r.stdout or "").strip()
            if r.returncode != 0 or not texto:
                motivo = ((r.stderr or r.stdout or "").strip().splitlines()[-1:] or ["sin respuesta"])[0]
                raise RuntimeError(f"Antigravity no ha dado una idea: {motivo[:180]}")
            return texto, {"total_cost_usd": 0.0}

        if prov == "gemini":
            cmd = [exe, "-p", "", "--output-format", "json"]
            if m:
                cmd += ["-m", m]
            try:
                r = subprocess.run(cmd, input=prompt_completo, capture_output=True, text=True, encoding="utf-8", errors="replace",
                                   cwd=vacia, env=env, timeout=limite, **kw)
            except subprocess.TimeoutExpired:
                raise RuntimeError("Gemini CLI ha tardado demasiado: prueba otra vez") from None
            try:
                d = json.loads((r.stdout or "").strip() or "{}")
                texto = (d.get("response") or d.get("result") or "").strip()
            except ValueError:
                texto = (r.stdout or "").strip()
            if r.returncode != 0 or not texto:
                motivo = ((r.stderr or r.stdout or "").strip().splitlines()[-1:] or ["sin respuesta"])[0]
                raise RuntimeError(f"Gemini CLI no ha dado una idea: {motivo[:180]}")
            return texto, {"total_cost_usd": 0.0}

    raise RuntimeError(f"Proveedor no soportado: {prov}")
