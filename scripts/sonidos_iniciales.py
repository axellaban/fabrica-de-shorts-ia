"""Genera un kit CC0 de prueba sin descargar música ni grabaciones."""
from pathlib import Path
import sqlite3
import sys
import wave
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'app/herramientas'))
from biblioteca import ESQUEMA


def main():
    base = ROOT / 'datos/sonidos'
    base.mkdir(parents=True, exist_ok=True)
    if (base / 'sonido.db').exists():
        print('Se conserva la biblioteca existente.')
        return
    if any(base.iterdir()):
        raise SystemExit('La carpeta de sonidos no está vacía y falta su índice; revisala antes de generar el kit.')
    sr = 22050
    db = sqlite3.connect(base / 'sonido.db')
    db.executescript(ESQUEMA)

    def wav(name, x):
        path = base / name
        x = x / max(1.0, float(np.abs(x).max())) * .7
        with wave.open(str(path), 'wb') as f:
            f.setnchannels(1)
            f.setsampwidth(2)
            f.setframerate(sr)
            f.writeframes((x * 32767).astype('<i2').tobytes())
        return path.stat().st_size

    for i, mood in enumerate(('playful quirky funny', 'electronic synth technology', 'mysterious ambient tense'), 1):
        t = np.arange(sr * 64) / sr
        freq = (196, 220, 146.83)[i - 1]
        beat = np.exp(-6 * (t % .5))
        x = (.22 * np.sin(2 * np.pi * freq * t) + .12 * np.sin(2 * np.pi * freq * 1.5 * t)) * beat
        x *= np.minimum(1, t / .2) * np.minimum(1, (64 - t) / .5)
        name, key = f'musica_{i}.wav', f'musica_{i}'
        size = wav(name, x)
        db.execute('insert into musica values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                   (key, f'Base sintética {i}', 'Generador del proyecto', 'Kit inicial', 64, 'CC0',
                    'https://creativecommons.org/publicdomain/zero/1.0/', 'electronic', 'synth', mood, 'medium', mood, 1, name, size))
        db.execute('insert into musica_fts values (?,?,?,?,?,?,?)', (key, f'Base sintética {i}', mood, 'electronic', mood, 'synth', 'Generador del proyecto'))
    tags = ['whoosh fast transition', 'pop bubble ui', 'bell ding', 'impact boom', 'click keyboard', 'sweep rise',
            'beep alert', 'sparkle magic', 'coin bright', 'low hit', 'glitch electronic', 'success chime']
    for i, tag in enumerate(tags, 1):
        dur = .25 + (i % 4) * .15
        t = np.arange(int(sr * dur)) / sr
        freq = 180 + i * 90
        x = np.sin(2 * np.pi * (freq * t + 150 * t * t)) * np.exp(-6 * t / dur)
        x *= np.minimum(1, t / .008) * np.minimum(1, (dur - t) / .02)
        key, name = f'efecto_{i}', f'efecto_{i}.wav'
        size = wav(name, x)
        db.execute('insert into efectos values (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                   (key, tag, 'Generador del proyecto', dur, 'CC0', 'https://creativecommons.org/publicdomain/zero/1.0/',
                    tag, 'Efecto sintetizado de prueba', 'transiciones', tag, 1, 1, name, size))
        db.execute('insert into efectos_fts values (?,?,?,?,?,?)', (key, tag, tag, tag, 'transiciones', 'Efecto sintetizado de prueba'))
    db.commit()
    db.close()
    (base / 'VERSION').write_text('3 bases · 12 efectos · kit inicial sintetizado\n')
    (base / 'INDICE.md').write_text('# Kit inicial\n\nTres bases y doce efectos sintéticos CC0. Material de prueba; ampliá la biblioteca para producciones finales.\n')
    print('Kit inicial: tres bases y doce efectos CC0 generados localmente.')


if __name__ == '__main__':
    main()
