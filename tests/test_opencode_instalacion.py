"""Evita elegir un modelo pago o sobrescribir la configuración de una instalación existente."""
from pathlib import Path
import json
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts.modelos_opencode import modelos_gratis, guardar
from app.herramientas.entorno_opencode import aislar_opencode


def ficha(nombre='deepseek-v4.1-flash-free', costo=0, **kw):
    d = {'id': nombre, 'providerID': 'opencode', 'cost': {'input': costo, 'output': costo},
         'status': 'active', 'capabilities': {'toolcall': True}}
    d.update(kw)
    return 'opencode/' + nombre + '\n' + json.dumps(d, indent=2) + '\n'


class InstalacionOpenCode(unittest.TestCase):
    def test_excluye_pagos_inactivos_sin_costo_y_sin_herramientas(self):
        text = ficha() + ficha('modelo-free', costo=1) + ficha('inactivo-free', status='deprecated')
        text += ficha('sin-costo-free', cost={}) + ficha('sin-tools-free', capabilities={'toolcall': False})
        self.assertEqual(modelos_gratis(text), ['opencode/deepseek-v4.1-flash-free'])

    def test_acepta_modelos_nuevos_y_omite_modelos_que_no_estan(self):
        result = modelos_gratis(ficha('nuevo-free') + ficha())
        self.assertEqual(result, ['opencode/deepseek-v4.1-flash-free', 'opencode/nuevo-free'])
        self.assertNotIn('opencode/subq-savant-1.4-free', result)

    def test_primera_instalacion_configura_modelo_y_rescate_de_la_misma_lista(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / 'datos/panel'
            p.mkdir(parents=True)
            (p / 'ajustes.json').write_text(json.dumps({'produccion': {'idioma': 'es-AR'}}))
            guardar(['opencode/nuevo-free'], True, Path(tmp))
            prod = json.loads((p / 'ajustes.json').read_text())['produccion']
            self.assertEqual(prod['modelo'], 'opencode:opencode/nuevo-free')
            self.assertEqual(prod['rescate_gratis']['modelos'], ['opencode:opencode/nuevo-free'])
            self.assertEqual(prod['idioma'], 'es-AR')

    def test_reinstalacion_conserva_modelo_y_cadena_del_usuario(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / 'datos/panel'
            p.mkdir(parents=True)
            original = '{"produccion":{"modelo":"codex:auto@high","rescate_gratis":{"activo":false}}}'
            (p / 'ajustes.json').write_text(original)
            guardar(['opencode/nuevo-free'], False, Path(tmp))
            self.assertEqual((p / 'ajustes.json').read_text(), original)

    def test_aisla_configuracion_y_claves_heredadas(self):
        inherited = {'OPENCODE_API_KEY': 'valor-ficticio', 'OPENAI_API_KEY': 'valor-ficticio',
                     'OPENCODE_CONFIG': '/otra/configuracion', 'OPENCODE_CONFIG_CONTENT': '{}', 'PATH': '/bin'}
        e = aislar_opencode(inherited, Path('/proyecto'))
        self.assertNotIn('OPENCODE_API_KEY', e)
        self.assertNotIn('OPENAI_API_KEY', e)
        self.assertNotIn('OPENCODE_CONFIG', e)
        self.assertEqual(e['XDG_DATA_HOME'], '/proyecto/datos/opencode/data')
        self.assertEqual(e['PATH'], '/bin')
        self.assertIn('OPENCODE_API_KEY', inherited)


if __name__ == '__main__':
    unittest.main()
