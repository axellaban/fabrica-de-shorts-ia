"""Un CLI de Claude de mentira, para probar la entrada desde el panel sin tocar ninguna cuenta de verdad.

Imita lo que hace `claude auth login --claudeai` sin terminal (medido en el estudio de vídeo): escribe el enlace, espera el
código por stdin y sale con 0 si vale o con 1 y «Login failed: …» si no. El código bueno es PRUEBA-BUENA. Y
`claude auth status --json` dice si en CLAUDE_CONFIG_DIR hay sesión. No guarda ningún token: solo el plan y un correo de
prueba, para que el panel enseñe la cuenta.
"""
import json
import os
import sys
import time
from pathlib import Path

carpeta = Path(os.environ.get("CLAUDE_CONFIG_DIR") or ".")
args = sys.argv[1:]
if args[:2] == ["auth", "login"]:
    print("Opening browser to sign in…", flush=True)
    print("If the browser didn't open, visit: https://claude.com/cai/oauth/authorize?code=true&client_id=prueba-fabrica_shorts_ia&state=xyz", flush=True)
    sys.stdout.write("Paste code here if prompted > ")
    sys.stdout.flush()
    codigo = sys.stdin.readline().strip()
    time.sleep(0.5)
    if codigo == "PRUEBA-BUENA":
        carpeta.mkdir(parents=True, exist_ok=True)
        (carpeta / ".credentials.json").write_text(json.dumps({"claudeAiOauth": {"subscriptionType": "pro", "rateLimitTier": "default_claude_pro"}}))
        (carpeta / ".claude.json").write_text(json.dumps({"oauthAccount": {"emailAddress": "prueba@ejemplo.com"}}))
        print("Login successful.")
        sys.exit(0)
    print("Login failed: Invalid authorization code")
    sys.exit(1)
if args[:2] == ["auth", "status"]:
    dentro = (carpeta / ".credentials.json").is_file()
    print(json.dumps({"loggedIn": dentro, "email": "prueba@ejemplo.com" if dentro else None, "subscriptionType": "pro" if dentro else None}))
    sys.exit(0 if dentro else 1)
print("claude (de mentira) 0.0.0")
