"""CLI controlado para probar fallos; nunca se conecta a un proveedor."""
import json
import os
import re
from pathlib import Path
import subprocess
import sys
import time

if os.environ.get('FABRICA_CLI_SIMULADO') != '1':
    raise SystemExit('Sólo se ejecuta desde prueba_rescate_proceso.py')

raiz = Path(sys.argv[sys.argv.index('--dir') + 1])
modelo = sys.argv[sys.argv.index('-m') + 1]
nombre = re.search(r'videos/([^/`]+)', sys.argv[-1]).group(1)
video = raiz / 'videos' / nombre
checkpoint = video / 'trabajo-conservado.txt'
if os.environ.get('FABRICA_PRUEBA_INCOMPLETO') == '1':
    print(json.dumps({'type':'step_finish','part':{'reason':'stop'},'sessionID':'incompleto'}),flush=True)
    raise SystemExit(0)
if modelo == 'opencode/primero-free':
    checkpoint.write_text('avance del primer modelo\n')
    if os.environ.get('FABRICA_PRUEBA_SILENCIO') == '1':
        time.sleep(60)
        raise SystemExit(1)
    print('timestamp=2026-12-18 level=ERROR message="stream error" error="Free usage limit reached"',
          file=sys.stderr, flush=True)
    time.sleep(60)  # La fábrica tiene que cortar este proceso al detectar el rechazo.
else:
    assert modelo == 'opencode/segundo-free'
    assert checkpoint.read_text() == 'avance del primer modelo\n'
    assert 'La fábrica pasó el vídeo' in (video / 'ESTADO.md').read_text()
    output = video / 'renders' / f'{video.name}.mp4'
    output.parent.mkdir(exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=1080x1920:r=30:d=0.3',
                    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=0.3',
                    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
                    '-shortest', str(output)], check=True)
    (video / 'INFORME.md').write_text('Clip sintético de prueba: CLI simulado, render real de FFmpeg.\n')
    print(json.dumps({'type': 'step_finish', 'part': {'reason': 'stop'}, 'sessionID': 'prueba-segundo'}), flush=True)
