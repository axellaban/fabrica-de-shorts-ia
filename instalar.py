"""Instala dependencias dentro del proyecto. No configura cuentas ni compra servicios."""
from pathlib import Path
import argparse
import os
import shutil
import subprocess
import sys
import venv
from entorno import RAIZ, entorno_opencode, node_dir, opencode_local, preparar_carpetas, python_local


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--sin-navegador', action='store_true', help='No descargar Chromium (si ya usás Chrome)')
    args = p.parse_args()
    if sys.version_info < (3, 12):
        raise SystemExit('Hace falta Python 3.12 o posterior.')
    if os.name == 'nt':
        raise SystemExit('Usá WSL2 con Ubuntu. La instalación pública se prueba en macOS y Linux.')
    if not node_dir():
        raise SystemExit('Falta Node.js 22 o posterior. Instalalo desde nodejs.org y volvé a ejecutar este archivo.')
    if not shutil.which('ffmpeg') or not shutil.which('ffprobe'):
        raise SystemExit('Falta FFmpeg. macOS: brew install ffmpeg. Ubuntu: sudo apt install ffmpeg.')
    nueva = not (RAIZ / 'datos/panel/ajustes.json').exists()
    if not python_local().is_file():
        venv.EnvBuilder(with_pip=True).create(RAIZ / '.venv')
    # El postinstall de npm ejecuta OpenCode para verificarlo. También necesita
    # el estado aislado; no debe abrir la configuración global de la persona.
    env = entorno_opencode()
    steps = [
        [str(python_local()), '-m', 'pip', 'install', '-r', str(RAIZ / 'requirements.txt')],
        ['npm', 'ci' if (RAIZ / 'package-lock.json').is_file() else 'install', '--no-audit', '--no-fund'],
        [str(python_local()), str(RAIZ / 'scripts/sonidos_iniciales.py')],
    ]
    if not args.sin_navegador and not env.get('HYPERFRAMES_BROWSER_PATH'):
        steps.append(['npx', '--no-install', 'hyperframes', 'browser', 'ensure'])
    for step in steps:
        print('Instalando:', ' '.join(Path(x).name if '/' in x else x for x in step), flush=True)
        subprocess.run(step, cwd=RAIZ, env=env, check=True)
    # No dejar ajustes de una instalación incompleta si fallaron dependencias.
    preparar_carpetas()
    subprocess.run([str(opencode_local()), '--version'], cwd=RAIZ, env=entorno_opencode(), check=True)
    modelo_cmd = [str(python_local()), str(RAIZ / 'scripts/modelos_opencode.py')]
    if nueva:
        modelo_cmd.append('--nueva-instalacion')
    catalogo = subprocess.run(modelo_cmd, cwd=RAIZ, env=env)
    subprocess.run([str(python_local()), str(RAIZ / 'diagnostico.py')], cwd=RAIZ, env=env, check=True)
    print('\nInstalado con OpenCode local. Ejecutá: python3 iniciar.py')
    if catalogo.returncode:
        print('Pendiente: comprobar un modelo accesible. No se validó la generación de IA.')
    else:
        print('Catálogo gratuito consultado. Podés cambiar de modelo o conectar otro proveedor en el panel.')


if __name__ == '__main__':
    main()
