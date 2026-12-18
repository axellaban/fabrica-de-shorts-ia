"""Abre el panel sólo en localhost, con contraseña y datos propios."""
import argparse
import os
import subprocess
from entorno import RAIZ, entorno, preparar_carpetas, python_local


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--puerto', type=int, default=8420)
    args = p.parse_args()
    if not python_local().is_file():
        raise SystemExit('Primero ejecutá: python3 instalar.py')
    preparar_carpetas()
    env = entorno()
    subprocess.run([str(python_local()), str(RAIZ / 'app/panel/servidor.py'), '--host', '127.0.0.1', '--puerto', str(args.puerto)],
                   cwd=RAIZ / 'app', env=env, check=True)


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        pass
