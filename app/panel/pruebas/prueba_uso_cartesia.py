"""    python panel/pruebas/prueba_uso_cartesia.py

El camino bueno del uso de Cartesia con clave de administración, contra un servidor local que contesta lo que dice su
documentación (GET /usage/credits → {"data": [{start_ts, end_ts, credits}]}). Comprueba la petición (cabeceras, parámetros)
y lo que sale en el resumen del panel."""
import json
import os
import sys
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

SP = Path(__file__).resolve().parent
os.environ["FABRICA_DATOS"] = tempfile.mkdtemp(prefix="fabrica_shorts_ia-cartesia-")
os.environ["CARTESIA_ADMIN_KEY"] = "sk_car_admin_prueba_local"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.stdout.reconfigure(encoding="utf-8")

vista = {}


class Cartesia(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        u = urlparse(self.path)
        vista.update({"ruta": u.path, "q": parse_qs(u.query), "auth": self.headers.get("Authorization"),
                      "version": self.headers.get("Cartesia-Version")})
        if self.headers.get("Authorization") != "Bearer sk_car_admin_prueba_local":
            self.send_response(401); self.end_headers(); return
        cuerpo = json.dumps({"data": [{"start_ts": "2026-11-01T00:00:00.000Z", "end_ts": "2026-11-02T00:00:00.000Z", "credits": 4200},
                                      {"start_ts": "2026-11-02T00:00:00.000Z", "end_ts": "2026-11-20T00:00:00.000Z", "credits": 9800}]}).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(cuerpo)


srv = HTTPServer(("127.0.0.1", 0), Cartesia)
threading.Thread(target=srv.serve_forever, daemon=True).start()

import costes  # noqa: E402

costes.URL_CARTESIA_USO = f"http://127.0.0.1:{srv.server_port}/usage/credits"


class SinClaude:
    def carpeta_claude(self):
        return None


co = costes.Costes(SinClaude())
co._lee_cartesia()
print("lo leído:", co.cartesia_admin)
print("la petición:", {"ruta": vista["ruta"], "start_ts": vista["q"].get("start_ts"), "end_ts": vista["q"].get("end_ts"),
                       "auth_bearer": (vista["auth"] or "").startswith("Bearer sk_car_admin"), "version": vista["version"]})
videos = [{"nombre": "x", "coste": {"caracteres": 2600, "claude": 1.0, "vast": 0.1, "voz": 0.13}, "actividad": 0}]
costes.mtime = lambda p: 9e12                 # que las voces de prueba caigan dentro del ciclo
r = co.resumen(videos)["cartesia"]
print("en el resumen:", {k: r.get(k) for k in ("creditos", "usados", "total_cuenta", "otros", "pct", "pct_fabrica", "videos_restantes", "admin_error")})
os.environ["CARTESIA_ADMIN_KEY"] = "sk_car_admin_mala"
co._lee_cartesia()
print("con una clave que Cartesia no acepta:", co.cartesia_admin)
srv.shutdown()
