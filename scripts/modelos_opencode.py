"""Descubre modelos gratuitos del CLI local; nunca realiza una generación."""
from pathlib import Path
import json
import re
import subprocess
import sys
from datetime import datetime, timezone

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from entorno import RAIZ, entorno_opencode, opencode_local

PREFERIDOS = ['opencode/deepseek-v4.1-flash-free', 'opencode/nemotron-3.5-super-vl-free',
              'opencode/mimo-v2.6-flash-free', 'opencode/hy4-flash-free', 'opencode/subq-savant-1.4-free']


def modelos_gratis(texto):
    decoder = json.JSONDecoder()
    found = {}
    for match in re.finditer(r'^opencode/([\w.-]+)\s*\n(?=\{)', texto, re.M):
        try:
            model, _ = decoder.raw_decode(texto, match.end())
        except ValueError:
            continue
        cost = model.get('cost') or {}
        key = 'opencode/' + match.group(1)
        if (key.endswith('-free') and model.get('providerID') == 'opencode'
                and model.get('status', 'active') == 'active'
                and model.get('capabilities', {}).get('toolcall') is True
                and all(cost.get(k) == 0 for k in ('input', 'output'))
                and all(v == 0 for v in (cost.get('cache') or {}).values())):
            found[key] = model
    order = [x for x in PREFERIDOS if x in found]
    order += sorted(x for x in found if x not in order)
    return order


def guardar(modelos, nuevo, raiz=RAIZ):
    base = Path(raiz) / 'datos/panel'
    base.mkdir(parents=True, exist_ok=True)
    data = {'consultado': datetime.now(timezone.utc).isoformat(), 'cli': '1.19.6',
            'modelos_gratis': modelos, 'generacion_probada': False}
    (base / 'modelos-opencode.json').write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    if nuevo and modelos:
        path = base / 'ajustes.json'
        settings = json.loads(path.read_text())
        production = settings.setdefault('produccion', {})
        production['modelo'] = 'opencode:' + modelos[0]
        production['rescate_gratis'] = {'activo': True, 'modelos': ['opencode:' + x for x in modelos],
                                       'pausa_ronda_min': 60, 'max_rondas': 3, 'ventana_h': 12, 'arranque_min': 5}
        path.write_text(json.dumps(settings, ensure_ascii=False, indent=2) + '\n')


def main():
    try:
        r = subprocess.run([str(opencode_local()), 'models', 'opencode', '--verbose'], env=entorno_opencode(),
                           cwd=RAIZ, capture_output=True, text=True, check=True, timeout=90)
        models = modelos_gratis(r.stdout)
        if not models:
            raise ValueError('El catálogo no informa modelos gratuitos activos con herramientas.')
        guardar(models, '--nueva-instalacion' in sys.argv)
        print(f'OpenCode: {len(models)} modelos gratuitos activos en el catálogo. No se generó contenido.')
        if '--nueva-instalacion' in sys.argv:
            print('Modelo inicial:', models[0], '· rescate configurado sólo con modelos de costo cero informados por el CLI.')
    except (OSError, ValueError, subprocess.SubprocessError):
        print('OpenCode quedó instalado. Falta comprobar el catálogo online; ejecutá python3 opencode.py models opencode --verbose y elegí un modelo accesible antes de producir.')
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
