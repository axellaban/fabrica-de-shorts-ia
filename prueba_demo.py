"""Exporta la plantilla de cuatro segundos sin IA, voz ni servicios pagos."""
import json
import subprocess
from entorno import RAIZ, entorno, preparar_carpetas


def main():
    preparar_carpetas()
    env = entorno()
    path = RAIZ / 'datos/demo-motor'
    if path.exists():
        raise SystemExit('La demo ya existe en datos/demo-motor. Conservala; elegí otra carpeta si querés repetirla.')
    tool = RAIZ / 'app/motor/herramientas/corto.mjs'
    subprocess.run(['node', str(tool), 'nuevo', str(path)], env=env, check=True)
    hf = RAIZ / 'node_modules/.bin/hyperframes'
    for command in ([str(hf), 'check', '.'],
                    [str(hf), 'snapshot', '.', '--at', '1', '--no-end'],
                    [str(hf), 'render', '.', '--quality', 'draft', '--fps', '30', '--workers', '1', '-o', str(path / 'demo.mp4')]):
        subprocess.run(command, cwd=path, env=env, check=True)
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', str(path / 'demo.mp4')],
                       env=env, check=True, capture_output=True, text=True)
    result = json.loads(r.stdout)
    assert float(result['format']['duration']) >= 3.9
    assert any(s.get('width') == 1080 and s.get('height') == 1920 for s in result['streams'])
    print('Demo exportada:', path / 'demo.mp4')


if __name__ == '__main__':
    main()
