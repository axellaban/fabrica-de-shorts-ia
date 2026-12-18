"""Claves explícitas del entorno o de esta instalación. Nunca se imprimen."""
from pathlib import Path
import os

RAIZ = Path(__file__).resolve().parents[1]
TODAS = ('ELEVENLABS_API_KEY', 'CARTESIA_API_KEY', 'VAST_API_KEY', 'CARTESIA_ADMIN_KEY')

class FaltaClave(RuntimeError):
    pass

def clave(nombre: str, obligatoria: bool = True) -> str | None:
    value = (os.environ.get(nombre) or '').strip()
    archivo = RAIZ / 'claves.env'
    if not value and archivo.is_file():
        for line in archivo.read_text(encoding='utf-8-sig').splitlines():
            key, sep, val = line.partition('=')
            if sep and key.strip() == nombre:
                value = val.strip().strip(chr(34) + chr(39))
                break
    if not value and obligatoria:
        raise FaltaClave(f'Falta {nombre}. Configurala en el panel o en app/claves.env; no la pegues en el chat.')
    return value or None

if __name__ == '__main__':
    for name in TODAS:
        print(name, ': configurada' if clave(name, False) else ': sin configurar')
