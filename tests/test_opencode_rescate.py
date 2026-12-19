"""Errores del CLI real y modelos nuevos que antes quedaban fuera del supervisor."""
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'app/herramientas'))
import ia


class RescateOpenCode(unittest.TestCase):
    def test_error_de_cupo_en_log_se_detecta(self):
        line = 'timestamp=2026-12-18 level=ERROR message="stream error" error="AI_APICallError: Free usage limit reached"'
        self.assertIn('Free usage limit reached', ia.error_opencode_log(line))

    def test_no_confunde_texto_del_modelo_con_un_error(self):
        self.assertIsNone(ia.error_opencode_log('Una historia sobre Free usage limit reached'))
        self.assertIsNone(ia.error_opencode_log('level=INFO message="Free usage limit reached"'))

    def test_modelo_retirado_se_detecta(self):
        self.assertIn('Model unavailable', ia.error_opencode_log('Error: Model unavailable'))

    def test_error_de_titulo_auxiliar_no_corta_el_trabajo_principal(self):
        self.assertIsNone(ia.error_opencode_log('level=ERROR small=true agent=title error="Free usage limit reached"'))

    def test_catalogo_descubierto_llega_al_adaptador(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'catalogo.json'
            path.write_text(json.dumps({'modelos_gratis': ['opencode/modelo-nuevo-free', 'opencode/modelo-pago', 'otro/nuevo-free']}))
            try:
                nuevos = ia.incorpora_gratis_opencode(path)
                self.assertEqual(nuevos, ['opencode:opencode/modelo-nuevo-free'])
                self.assertIn(nuevos[0], ia.MODELOS)
            finally:
                ia.MODELOS.pop('opencode:opencode/modelo-nuevo-free', None)

    def test_comando_hace_visibles_los_errores(self):
        cmd, _ = ia.comando_producir('opencode:opencode/modelo-nuevo-free', '', None, Path('.'), 'prueba')
        self.assertIn('--print-logs', cmd)
        self.assertIn('--log-level', cmd)
        self.assertIn(str(Path('.').resolve()), cmd[-1])


if __name__ == '__main__':
    unittest.main()
