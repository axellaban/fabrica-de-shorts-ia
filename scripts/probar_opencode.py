"""Comprueba el CLI local sin login, generación ni créditos."""
from pathlib import Path
import os
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from entorno import entorno_opencode, opencode_local
sys.path.insert(0, str(ROOT / 'app/herramientas'))
import ia


def main():
    exe = opencode_local()
    assert exe.is_file(), 'Falta instalar OpenCode local'
    env = entorno_opencode()
    for command, expected in [(['--version'], ['1.19.6']),
                              (['--help'], ['--print-logs', '--log-level']),
                              (['run', '--help'], ['--format', '--dir', '--model', '--session'])]:
        r = subprocess.run([str(exe), *command], env=env, cwd=ROOT, capture_output=True, text=True, timeout=30)
        assert r.returncode == 0
        output = r.stdout + '\n' + r.stderr
        assert all(s in output for s in expected), f'El CLI no expone los argumentos esperados para {command}'
    saved = os.environ.pop('FABRICA_OPENCODE_BIN', None)
    try:
        assert Path(ia.binario('opencode')).resolve() == exe.resolve(), 'La fábrica no detecta el CLI local'
    finally:
        if saved is not None:
            os.environ['FABRICA_OPENCODE_BIN'] = saved
    for variable in ('XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'XDG_CACHE_HOME', 'XDG_STATE_HOME'):
        assert Path(env[variable]).is_relative_to(ROOT / 'datos/opencode')
    child = ia._entorno_base('opencode')
    assert child['XDG_DATA_HOME'] == env['XDG_DATA_HOME']
    assert not any(k in child for k in ('OPENCODE_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY'))
    agents = subprocess.run([str(exe), 'agent', 'list'], env=env, cwd=ROOT / 'app', capture_output=True, text=True, timeout=30)
    assert agents.returncode == 0, agents.stderr[-500:]
    for name in ('verificador', 'constructor-plato', 'montador-acto', 'sonidista', 'critico'):
        assert name + ' (subagent)' in agents.stdout, f'OpenCode no registró al ayudante {name}'
    print('OK: OpenCode 1.19.6 local, argumentos compatibles, detección por la fábrica y datos propios.')


if __name__ == '__main__':
    main()
