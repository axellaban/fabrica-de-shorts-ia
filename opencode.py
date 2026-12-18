"""Ejecuta el OpenCode local del proyecto con sus propios datos y configuración."""
import subprocess
import sys
from entorno import RAIZ, entorno_opencode, opencode_local


def main():
    exe = opencode_local()
    if not exe.is_file():
        raise SystemExit('Falta OpenCode local. Ejecutá primero: python3 instalar.py')
    result = subprocess.run([str(exe), *sys.argv[1:]], cwd=RAIZ, env=entorno_opencode())
    return result.returncode


if __name__ == '__main__':
    raise SystemExit(main())
