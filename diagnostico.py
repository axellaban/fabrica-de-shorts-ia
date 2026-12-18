"""Comprueba dependencias sin imprimir claves ni conectarse a cuentas."""
from importlib.util import find_spec
from pathlib import Path
import json
import shutil
import sqlite3
import subprocess
import sys
from entorno import RAIZ, entorno, entorno_opencode, node_dir, opencode_local


def main():
    env = entorno()
    checks = {'Python >=3.12': sys.version_info >= (3, 12), 'Node >=22': bool(node_dir()),
              'FFmpeg': bool(shutil.which('ffmpeg', path=env['PATH'])),
              'ffprobe': bool(shutil.which('ffprobe', path=env['PATH'])),
              'NumPy': bool(find_spec('numpy')), 'Edge TTS': bool(find_spec('edge_tts')),
              'HyperFrames 0.8.61': (RAIZ / 'node_modules/hyperframes/package.json').is_file(),
              'Motor 3D': (RAIZ / 'app/motor/vendor/three.module.min.js').is_file()}
    try:
        cli = subprocess.run([str(opencode_local()), '--version'], capture_output=True, text=True,
                             env=entorno_opencode(), timeout=20)
        checks['OpenCode local 1.19.6'] = cli.returncode == 0 and cli.stdout.strip() == '1.19.6'
    except (OSError, subprocess.TimeoutExpired):
        checks['OpenCode local 1.19.6'] = False
    c = sqlite3.connect(':memory:')
    try:
        c.execute('create virtual table prueba using fts5(texto)')
        checks['SQLite FTS5'] = True
    except sqlite3.OperationalError:
        checks['SQLite FTS5'] = False
    c.close()
    for label, ok in checks.items():
        print(('OK' if ok else 'FALTA') + ' · ' + label)
    print('\nProveedores detectados (no se inicia sesión ni se comprueba el saldo):')
    for name in ('codex', 'claude', 'opencode', 'agy', 'gemini'):
        print(f'  {name}: ' + ('instalado' if shutil.which(name, path=env['PATH']) else 'opcional, no instalado'))
    print('Biblioteca de sonidos:', 'lista' if (RAIZ / 'datos/sonidos/sonido.db').is_file() else 'ejecutar instalador')
    return 0 if all(checks.values()) else 1


if __name__ == '__main__':
    raise SystemExit(main())
