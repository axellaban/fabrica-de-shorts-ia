"""Rutas de esta instalación; nunca importa datos de otra fábrica."""
from pathlib import Path
import json
import os
import shutil
import subprocess
import sys
from functools import lru_cache

RAIZ = Path(__file__).resolve().parent


def opencode_local():
    return RAIZ / 'node_modules' / '.bin' / ('opencode.cmd' if os.name == 'nt' else 'opencode')


def entorno_opencode():
    from app.herramientas.entorno_opencode import aislar_opencode
    return aislar_opencode(entorno(), RAIZ)


def python_local():
    return RAIZ / '.venv' / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')


@lru_cache(maxsize=1)
def node_dir():
    candidates = [shutil.which('node'), '/opt/homebrew/bin/node', '/usr/local/bin/node']
    for candidate in candidates:
        if not candidate or not Path(candidate).is_file():
            continue
        try:
            r = subprocess.run([candidate, '--version'], capture_output=True, text=True, timeout=8)
            if r.returncode == 0 and int(r.stdout.strip().lstrip('v').split('.')[0]) >= 22:
                return str(Path(candidate).parent)
        except (OSError, ValueError, subprocess.TimeoutExpired):
            pass
    return None


def entorno():
    e = dict(os.environ)
    bins = [str(python_local().parent), str(RAIZ / 'node_modules' / '.bin')]
    if nd := node_dir():
        bins.append(nd)
    e['PATH'] = os.pathsep.join(bins + [e.get('PATH', '')])
    e['FABRICA_DATOS'] = str(RAIZ / 'datos/panel')
    e['FABRICA_RENDER'] = 'local'
    e['MANOS_CASA'] = str(RAIZ / 'datos/manos')
    e['MANOS_SSH_KEY'] = str(RAIZ / 'datos/ssh/vast_ed25519')
    e['FABRICA_SONIDOS'] = str(RAIZ / 'datos/sonidos')
    e['PYTHONUTF8'] = '1'
    if opencode_local().is_file():
        e.setdefault('FABRICA_OPENCODE_BIN', str(opencode_local()))
    e.pop('FABRICA_SIN_CLAVE', None)
    chrome = Path('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    if chrome.is_file():
        e.setdefault('HYPERFRAMES_BROWSER_PATH', str(chrome))
    # Se leen sólo claves explícitas de esta instalación. No se imprime su valor.
    keys = RAIZ / 'app/claves.env'
    if keys.is_file():
        for line in keys.read_text().splitlines():
            name, sep, value = line.partition('=')
            if sep and name.strip() in {'ELEVENLABS_API_KEY', 'CARTESIA_API_KEY', 'VAST_API_KEY', 'CARTESIA_ADMIN_KEY'}:
                if value.strip():
                    e.setdefault(name.strip(), value.strip().strip('\"\''))
    return e


def preparar_carpetas():
    for name in ('videos', 'sonidos', 'panel', 'manos', 'ssh'):
        (RAIZ / 'datos' / name).mkdir(parents=True, exist_ok=True)
    for name in ('videos', 'sonidos'):
        target, link = RAIZ / 'datos' / name, RAIZ / 'app' / name
        if link.is_symlink():
            if link.resolve() != target.resolve():
                raise RuntimeError(f'{name}: enlace a otra instalación; no se modifica')
        elif link.exists():
            raise RuntimeError(f'app/{name} ya existe y no es el enlace esperado; conservar y revisar')
        else:
            link.symlink_to(Path('..') / 'datos' / name, target_is_directory=True)
    settings = RAIZ / 'datos/panel/ajustes.json'
    if not settings.exists():
        settings.write_text(json.dumps({'produccion': {'modelo': 'opencode:opencode/deepseek-v4.1-flash-free', 'idioma': 'es-AR', 'paralelo': 1,
                                                       'revisar': True, 'voces': {'es-AR': 'tomas'}}}, indent=2) + '\n')
    keys = RAIZ / 'app/claves.env'
    if not keys.exists():
        keys.write_text((RAIZ / '.env.example').read_text())
        if os.name != 'nt':
            keys.chmod(0o600)
