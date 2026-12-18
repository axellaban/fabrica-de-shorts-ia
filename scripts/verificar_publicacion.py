"""Audita sólo los archivos que Git compartiría. Nunca imprime valores detectados."""
from pathlib import Path
import json
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def main():
    r = subprocess.run(['git', 'ls-files', '-z', '--cached', '--others', '--exclude-standard'],
                       cwd=ROOT, check=True, capture_output=True)
    paths = sorted(set(p for p in r.stdout.decode().split('\0') if p))
    findings = []
    forbidden = {'datos', 'node_modules', '.venv', '__pycache__', '.git'}
    patterns = {
        'clave_privada': r'-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----',
        'token_github': r'\bgh[pousr]_[A-Za-z0-9]{25,}',
        'token_servicio': r'\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{28,}',
        'ruta_personal': r'/(?:Users|home)/[A-Za-z][A-Za-z0-9._-]+/',
    }
    for name in paths:
        path = ROOT / name
        if not path.exists() and not path.is_symlink():
            continue
        if path.is_symlink():
            findings.append({'archivo': name, 'tipo': 'enlace_simbolico'})
            continue
        if forbidden & set(Path(name).parts) or path.name in {
            'claves.env', '.env', 'cupo.jsonl', '.npmrc', 'auth.json', 'credentials.json',
            '.credentials.json', 'session.json', 'id_rsa', 'id_ed25519',
        }:
            findings.append({'archivo': name, 'tipo': 'archivo_privado'})
            continue
        if path.suffix.lower() in {'.mp4', '.wav', '.mp3', '.sqlite', '.db', '.pem', '.key', '.log'}:
            findings.append({'archivo': name, 'tipo': 'medio_o_dato_local'})
        raw = path.read_bytes()
        try:
            text = raw.decode('utf-8-sig')
        except UnicodeError:
            continue
        for label, pattern in patterns.items():
            for i, line in enumerate(text.splitlines(), 1):
                if re.search(pattern, line):
                    findings.append({'archivo': name, 'linea': i, 'tipo': label})
    print(json.dumps({'archivos_revisados': len(paths), 'hallazgos': findings}, ensure_ascii=False, indent=2))
    return 1 if findings else 0


if __name__ == '__main__':
    raise SystemExit(main())
