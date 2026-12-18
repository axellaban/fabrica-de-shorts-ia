"""Estado y configuración de OpenCode privados de esta instalación."""
from pathlib import Path


def aislar_opencode(env: dict, raiz: Path) -> dict:
    e = dict(env)
    base = Path(raiz) / 'datos/opencode'
    for name, folder in [('XDG_DATA_HOME', 'data'), ('XDG_CONFIG_HOME', 'config'),
                         ('XDG_CACHE_HOME', 'cache'), ('XDG_STATE_HOME', 'state')]:
        e[name] = str(base / folder)
    for name in ('OPENCODE_CONFIG', 'OPENCODE_CONFIG_CONTENT', 'OPENCODE_CONFIG_DIR',
                 'OPENCODE_SERVER_PASSWORD', 'OPENCODE_SERVER_USERNAME'):
        e.pop(name, None)
    for name in ('ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY',
                 'GOOGLE_GENERATIVE_AI_API_KEY', 'OPENCODE_API_KEY'):
        e.pop(name, None)
    e['OPENCODE_CONFIG_DIR'] = str(base / 'config/opencode')
    e['OPENCODE_DISABLE_AUTOUPDATE'] = 'true'
    return e
