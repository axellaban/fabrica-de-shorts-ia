"""Regresión de dirección vocal: sin claves, red ni caracteres de pago.

    .venv/bin/python -m unittest discover -s app/herramientas/pruebas -v
"""
import array
import ast
import base64
import contextlib
import io
import json
import math
import re
import shutil
import sys
import tempfile
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import voz


class Salida(io.StringIO):
    def reconfigure(self, **kwargs):
        pass


class DireccionTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.video = Path(self.tmp.name)
        self.texto = 'Mirá esto. ¿En serio?'

    def direccion(self, texto):
        (self.video / 'guion-voz.txt').write_text(texto, encoding='utf-8')

    def test_texto_intacto_y_sin_archivo(self):
        self.assertEqual(voz.prepara_locucion(self.video, self.texto), self.texto)
        self.direccion('[excited] Mirá esto.\n[curious] ¿En serio?')
        dirigido = voz.prepara_locucion(self.video, self.texto)
        self.assertEqual(voz._texto_en_linea(voz._sin_etiquetas(dirigido)), self.texto)

    def test_bloquea_direccion_desactualizada_y_puntuacion_distinta(self):
        for texto in ['[excited] Mirá otra cosa. ¿En serio?', '[excited] Mirá esto! ¿En serio?']:
            self.direccion(texto)
            with self.assertRaisesRegex(ValueError, 'no coincide'):
                voz.prepara_locucion(self.video, self.texto)

    def test_bloquea_etiquetas_rotas(self):
        for tag in ['[]', '[angry', '[[angry]]', '[angry\nvoice]']:
            self.direccion(tag + ' ' + self.texto)
            with self.assertRaises(ValueError):
                voz.prepara_locucion(self.video, self.texto)

    def test_no_permite_acotaciones_en_guion_limpio(self):
        for texto in ['[angry] Hola.', '<break time="1s"/> Hola.']:
            with self.assertRaisesRegex(ValueError, 'solo lo hablado'):
                voz.prepara_locucion(self.video, texto)

    def test_no_inserta_reacciones_despues_del_remate_o_dentro_de_palabras(self):
        for dirigido in [self.texto + ' [laughs]', 'Mi[happy]rá esto. ¿En serio?']:
            self.direccion(dirigido)
            with self.assertRaises(ValueError):
                voz.prepara_locucion(self.video, self.texto)

    def test_omision_explicita_ignora_copia_vieja(self):
        self.direccion('[angry] Texto anterior.')
        self.assertEqual(voz.prepara_locucion(self.video, self.texto, sin_direccion=True), self.texto)

    def test_parametros_segun_modelo(self):
        v4 = voz.peticion_elevenlabs('[angry] Hola.', 'eleven_v4')
        self.assertEqual(set(v4['voice_settings']), {'stability', 'similarity_boost'})
        self.assertEqual(voz.peticion_elevenlabs('[happy] Hola.', 'eleven_v3')['voice_settings']['stability'], 0.5)
        v2 = voz.peticion_elevenlabs('Hola.', 'eleven_multilingual_v2')
        self.assertEqual(v2['voice_settings']['style'], 0.15)
        with self.assertRaisesRegex(ValueError, 'no admite audio tags'):
            voz.peticion_elevenlabs('[angry] Hola.', 'eleven_multilingual_v2')
        with self.assertRaises(ValueError):
            voz.peticion_elevenlabs('Hola.', 'inexistente')

    def test_subtitulos_limpios_con_tiempos_originales(self):
        texto = '[angry]¿En [warm, smiling voice]serio?'
        starts = [i / 10 for i in range(len(texto))]
        ends = [t + 0.1 for t in starts]
        palabras = voz._palabras_desde_caracteres(list(texto), starts, ends)
        self.assertEqual([p['texto'] for p in palabras], ['¿En', 'serio?'])
        self.assertEqual(palabras[0]['ini'], texto.index('¿') / 10)
        self.assertEqual(palabras[1]['ini'], texto.index('serio') / 10)
        self.assertEqual(palabras[-1]['fin'], ends[-1])

    def test_alineacion_ya_normalizada_y_caracteres_incompletos(self):
        palabras = voz._palabras_desde_caracteres(list('Sí.'), [1, 1.1, 1.2], [1.1, 1.2, 1.3])
        self.assertEqual(palabras, [{'texto': 'Sí.', 'ini': 1, 'fin': 1.3}])
        with self.assertRaisesRegex(ValueError, 'incompleta'):
            voz._palabras_desde_caracteres(['a', 'b'], [0], [1])

    def test_peticion_http_y_decodificacion_sin_red(self):
        texto = '[excited] Hola.'
        respuesta = {'audio_base64': base64.b64encode(b'mp3-simulado').decode(),
                     'alignment': {'characters': list(texto),
                                   'character_start_times_seconds': [i / 10 for i in range(len(texto))],
                                   'character_end_times_seconds': [(i + 1) / 10 for i in range(len(texto))]}}
        with patch.object(voz, 'clave', return_value='acceso-simulado'), \
             patch.object(voz.urllib.request, 'urlopen') as http, \
             patch.object(voz.subprocess, 'run', return_value=SimpleNamespace(returncode=0, stdout=b'pcm', stderr=b'')):
            http.return_value.__enter__.return_value.read.return_value = json.dumps(respuesta).encode()
            pcm, palabras = voz.locuta_elevenlabs(texto, 'elevenlabs:voz-simulada', 'es-AR', 'eleven_v4')
            req = http.call_args.args[0]
            cuerpo = json.loads(req.data)
            self.assertEqual(cuerpo['text'], texto)
            self.assertEqual(cuerpo['model_id'], 'eleven_v4')
            self.assertIn('/with-timestamps?', req.full_url)
            self.assertEqual(pcm, b'pcm')
            self.assertEqual([p['texto'] for p in palabras], ['Hola.'])

    def test_comprobar_no_lee_claves_ni_crea_voz(self):
        (self.video / 'guion.txt').write_text(self.texto, encoding='utf-8')
        self.direccion('[excited] ' + self.texto)
        with patch.object(sys, 'argv', ['voz.py', str(self.video), '--idioma', 'es-AR', '--comprobar']), \
             patch.object(voz, '_voz_de', side_effect=AssertionError('no resolver voces')), \
             patch.object(voz, 'clave', side_effect=AssertionError('no leer claves')), \
             contextlib.redirect_stdout(Salida()) as salida:
            voz.main()
        self.assertIn('eleven_v4', salida.getvalue())
        self.assertFalse((self.video / 'voz').exists())


@unittest.skipUnless(shutil.which('ffmpeg'), 'requiere FFmpeg para verificar el audio final')
class FlujoTest(unittest.TestCase):
    setUp = DireccionTest.setUp
    direccion = DireccionTest.direccion
    def ejecutar(self, locuta, *extras, proveedor='elevenlabs:voz-simulada'):
        with patch.object(sys, 'argv', ['voz.py', str(self.video), '--idioma', 'es-AR', '--pps', '2', *extras]), \
             patch.object(voz, '_voz_de', return_value=('simulada', proveedor)), \
             patch.object(voz, 'locuta', locuta), \
             contextlib.redirect_stdout(Salida()):
            voz.main()

    def toma(self):
        from unittest.mock import Mock
        pcm = array.array('h', (int(8000 * math.sin(2 * math.pi * 220 * i / 44100)) for i in range(88200))).tobytes()
        palabras = [{'texto': 'Mirá', 'ini': 0, 'fin': 0.5}, {'texto': 'esto.', 'ini': 0.5, 'fin': 1},
                    {'texto': '¿En', 'ini': 1, 'fin': 1.5}, {'texto': 'serio?', 'ini': 1.5, 'fin': 2}]
        (self.video / 'guion.txt').write_text(self.texto, encoding='utf-8')
        (self.video / 'escena').mkdir()
        return Mock(return_value=(pcm, palabras))

    def test_flujo_real_ffmpeg_cache_etiquetas_modelo_y_metadatos(self):
        locuta = self.toma()
        self.direccion('[excited] ' + self.texto)
        self.ejecutar(locuta)
        ficha = json.loads((self.video / 'voz/voz.json').read_text())
        self.assertEqual(ficha['modelo'], 'elevenlabs:eleven_v4')
        self.assertEqual(ficha['texto'], self.texto)
        self.assertEqual(ficha['etiquetas_audio'], ['[excited]'])
        self.assertEqual(ficha['caracteres'], len('[excited] ' + self.texto))
        self.assertTrue((self.video / 'voz/voz.wav').is_file())
        self.assertEqual((self.video / 'voz/palabras.json').read_text(), (self.video / 'escena/palabras.json').read_text())
        self.ejecutar(locuta, '--pausa-max', '0.12')
        self.assertEqual(locuta.call_count, 1)
        self.direccion('[angry] ' + self.texto)
        self.ejecutar(locuta)
        self.assertEqual(locuta.call_count, 2)
        self.ejecutar(locuta, '--modelo-eleven', 'eleven_v3')
        self.assertEqual(locuta.call_count, 3)
        self.assertEqual(locuta.call_args.kwargs['modelo_eleven'], 'eleven_v3')
        self.ejecutar(locuta, '--sin-direccion')
        self.assertEqual(locuta.call_args.args[0], self.texto)
        self.assertEqual(locuta.call_args.kwargs['modelo_eleven'], 'eleven_multilingual_v2')

    def test_cache_v2_antigua_se_reutiliza_y_texto_nuevo_se_bloquea(self):
        locuta = self.toma()
        self.ejecutar(locuta)
        ficha_ruta = self.video / 'voz/voz.json'
        ficha = json.loads(ficha_ruta.read_text())
        for campo in ['texto_locucion', 'etiquetas_audio', 'ajustes_eleven']:
            ficha.pop(campo)
        ficha_ruta.write_text(json.dumps(ficha))
        self.ejecutar(locuta)
        self.assertEqual(locuta.call_count, 1)
        self.direccion('[excited] Texto viejo.')
        with self.assertRaisesRegex(SystemExit, 'no coincide'):
            self.ejecutar(locuta)
        self.assertEqual(locuta.call_count, 1)

    def test_edge_recibe_solo_texto_limpio(self):
        locuta = self.toma()
        self.direccion('[excited] Texto anterior.')
        self.ejecutar(locuta, proveedor='es-AR-TomasNeural')
        self.assertEqual(locuta.call_args.args[0], self.texto)
        ficha = json.loads((self.video / 'voz/voz.json').read_text())
        self.assertEqual(ficha['modelo'], 'edge-neural-gratis')
        self.assertNotIn('texto_locucion', ficha)


class PanelTest(unittest.TestCase):
    def test_edicion_archiva_direccion_solo_si_cambia_el_guion(self):
        # Ejecuta el método real aislado: importar el panel completo arrancaría
        # acceso a cuentas e hilos ajenos a esta comprobación.
        fuente = Path(__file__).resolve().parents[2] / 'panel/trabajos.py'
        arbol = ast.parse(fuente.read_text(encoding='utf-8'))
        metodo = next(n for n in ast.walk(arbol) if isinstance(n, ast.FunctionDef) and n.name == 'guarda_guion')
        with tempfile.TemporaryDirectory() as tmp:
            raiz = Path(tmp)
            video = raiz / 'prueba'
            video.mkdir()
            (video / 'encargo.json').write_text('{}')
            texto = ' '.join(['palabra'] * 50)
            (video / 'guion.txt').write_text(texto + '\n')
            (video / 'guion-voz.txt').write_text('[happy] ' + texto)
            falso_hilo = SimpleNamespace(Thread=lambda **kwargs: SimpleNamespace(start=lambda: None))
            espacio = {'VIDEOS': raiz, 'ErrorTrabajo': RuntimeError, 're': re, 'time': time, 'threading': falso_hilo}
            exec(compile(ast.Module(body=[metodo], type_ignores=[]), str(fuente), 'exec'), espacio)
            panel = SimpleNamespace(de=lambda n: {}, _pon=lambda *a, **kw: None, _graba_voz=lambda *a: None)
            espacio['guarda_guion'](panel, 'prueba', texto)
            self.assertTrue((video / 'guion-voz.txt').exists())
            espacio['guarda_guion'](panel, 'prueba', texto + ' nueva.')
            self.assertFalse((video / 'guion-voz.txt').exists())
            archivos = list(video.glob('guion-voz.antes-*.txt'))
            self.assertEqual(len(archivos), 1)
            self.assertEqual(archivos[0].read_text(), '[happy] ' + texto)
            self.assertEqual((video / 'guion.txt').read_text().strip(), texto + ' nueva.')


if __name__ == '__main__':
    unittest.main()
