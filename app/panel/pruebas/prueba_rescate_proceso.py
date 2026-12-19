"""Cola y orquestador reales: rechazo del CLI → rescate → checkpoint → MP4 válido.

Los dos CLIs son simulados. FFmpeg produce un clip real de 0,3 s con audio.
No equivale a una producción con un proveedor de IA. No lee cuentas ni usa GPU.
"""
from pathlib import Path
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import types

APP = Path(__file__).resolve().parents[2]


def main():
    with tempfile.TemporaryDirectory(prefix='fabrica-rescate-proceso-') as tmp:
        base = Path(tmp)
        app = base / 'app'
        shutil.copytree(APP, app, ignore=shutil.ignore_patterns('videos', 'sonidos', 'datos', 'claves.env', '__pycache__'))
        (app / 'videos').mkdir()
        datos = base / 'datos/panel'
        datos.mkdir(parents=True)
        (datos / 'modelos-opencode.json').write_text(json.dumps({'modelos_gratis': ['opencode/primero-free', 'opencode/segundo-free']}))
        cli = base / 'opencode-prueba'
        cli.write_text(f'#!{sys.executable}\n' + (APP / 'panel/pruebas/cli_opencode_prueba.py').read_text())
        cli.chmod(0o700)
        os.environ.update(FABRICA_DATOS=str(datos), FABRICA_OPENCODE_BIN=str(cli),
                          FABRICA_SIN_MAQUINAS='1', FABRICA_CLI_SIMULADO='1', FABRICA_RENDER='local')
        sys.path.insert(0, str(app / 'panel'))
        sys.modules['empuje'] = types.SimpleNamespace(avisa=lambda *a, **k: None)
        import trabajos
        import videos
        cadena = ['opencode:opencode/primero-free', 'opencode:opencode/segundo-free']
        trabajos.AJUSTES.d['produccion'].update(reanudar_solo=False, max_min=1,
            rescate_gratis=dict(activo=True, modelos=cadena, max_rondas=1, pausa_ronda_min=60, ventana_h=12, arranque_min=5))
        assert trabajos.rescate_ajustes()['modelos'] == cadena, 'La cola descartó modelos nuevos'
        nombre = 'prueba-integracion'
        subprocess.run([sys.executable, str(app / 'fabrica.py'), 'nuevo', nombre, '--idioma', 'es-AR',
                        '--modelo', cadena[0], '--idea', 'Prueba sintética del supervisor'], check=True, capture_output=True)
        t = trabajos.Trabajos(None, None)
        t.estados = videos.Estados(t)
        t.encola(nombre, 8)
        v = app / 'videos' / nombre
        inicio = time.monotonic()
        try:
            while time.monotonic() - inicio < 30:
                t.paso()
                estado = t.estados.resumen(v)
                if estado['estado'] == 'terminado':
                    break
                time.sleep(0.2)
            else:
                raise AssertionError('No terminó la integración en 30 s: ' + json.dumps(t.d))
            encargo = json.loads((v / 'encargo.json').read_text())
            sesiones = trabajos.lineas_json(v / 'sesiones.jsonl')
            assert encargo['modelo'] == cadena[1]
            assert encargo['modelos_previos'][-1]['modelo'] == cadena[0]
            assert len(sesiones) == 2 and sesiones[0]['disponibilidad'] and not sesiones[1]['error']
            assert (v / 'trabajo-conservado.txt').read_text() == 'avance del primer modelo\n'
            probe = subprocess.run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json',
                                    str(v / 'renders' / f'{nombre}.mp4')], check=True, capture_output=True, text=True)
            media = json.loads(probe.stdout)
            assert float(media['format']['duration']) >= 0.3
            assert {'video', 'audio'} <= {s['codec_type'] for s in media['streams']}
            assert any(s.get('width') == 1080 and s.get('height') == 1920 for s in media['streams'])
            print('OK: rechazo por stderr, corte del CLI, rescate a modelo nuevo, archivos conservados y MP4 con audio válido.')
            subprocess.run([sys.executable, str(app / 'fabrica.py'), 'nuevo', 'prueba-silencio', '--idioma', 'es-AR',
                            '--modelo', cadena[0], '--idea', 'Prueba de timeout sin salida'], check=True, capture_output=True)
            quieto = subprocess.run([sys.executable, str(app / 'fabrica.py'), 'producir', 'prueba-silencio',
                                    '--max-min', '0.02', '--max-sesiones', '3'], capture_output=True, timeout=12,
                                   env={**os.environ, 'FABRICA_PRUEBA_SILENCIO': '1'})
            ultima = trabajos.lineas_json(app / 'videos/prueba-silencio/sesiones.jsonl')[-1]
            assert quieto.returncode == 1 and ultima['error'] and ultima['fin'] == 'cortado'
            assert len(trabajos.lineas_json(app / 'videos/prueba-silencio/sesiones.jsonl')) == 1
            print('OK: el límite de tiempo también corta un CLI que no escribe ninguna línea.')
            subprocess.run([sys.executable, str(app / 'fabrica.py'), 'nuevo', 'prueba-incompleto', '--idioma', 'es-AR',
                            '--modelo', cadena[0], '--idea', 'Prueba de salida sin entregable'], check=True, capture_output=True)
            parcial = subprocess.run([sys.executable, str(app / 'fabrica.py'), 'producir', 'prueba-incompleto',
                                     '--max-sesiones', '1'], capture_output=True, timeout=10,
                                    env={**os.environ,'FABRICA_PRUEBA_INCOMPLETO':'1'})
            ultima = trabajos.lineas_json(app / 'videos/prueba-incompleto/sesiones.jsonl')[-1]
            assert parcial.returncode == 1 and ultima['error'] and ultima['fin'] == 'incompleto'
            print('OK: una salida exitosa del CLI sin entregable queda fallida y permite el rescate.')
        finally:
            if t.de(nombre).get('pid_vivo'):
                t.detener(nombre, silencioso=True)


if __name__ == '__main__':
    main()
