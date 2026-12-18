"""Regresiones del catálogo y los errores de Codex, sin red ni acceso a cuentas."""
import json
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import ia


class CatalogoCodexTest(unittest.TestCase):
    def setUp(self):
        self.cache = patch.object(ia, '_CACHE_MODELOS_CODEX', (0, '', {}))
        self.cache.start()
        self.addCleanup(self.cache.stop)

    def respuesta(self, modelo='gpt-6.1-sol', esfuerzos=('high', 'medium')):
        return SimpleNamespace(returncode=0, stdout=json.dumps({'models': [
            {'slug': modelo, 'supported_reasoning_levels': [{'effort': e} for e in esfuerzos]}]}))

    def test_modelo_y_esfuerzo_reales_y_consulta_reutilizada(self):
        with patch.object(ia, 'binario', return_value='/codex/nuevo'), \
             patch.object(ia, '_entorno_base', return_value={}), \
             patch.object(ia.subprocess, 'run', return_value=self.respuesta()) as run:
            ia.verifica_modelo_codex('codex:gpt-6.1-sol@high')
            ia.verifica_modelo_codex('codex:gpt-6.1-sol@high')
            self.assertEqual(run.call_count, 1)
            self.assertEqual(run.call_args.args[0], ['/codex/nuevo', 'debug', 'models'])

    def test_catalogo_viejo_bloquea_sin_cambiar_modelo(self):
        with patch.object(ia, 'binario', return_value='/codex/viejo'), \
             patch.object(ia, '_entorno_base', return_value={}), \
             patch.object(ia.subprocess, 'run', return_value=self.respuesta('gpt-6-astra')):
            with self.assertRaisesRegex(RuntimeError, 'No se cambió de modelo'):
                ia.verifica_modelo_codex('codex:gpt-6.1-sol@high')
        self.assertEqual(ia.modelo_y_esfuerzo('codex:gpt-6.1-sol@high'), ('gpt-6.1-sol', 'high'))

    def test_esfuerzo_no_admitido(self):
        with patch.object(ia, 'binario', return_value='/codex/nuevo'), \
             patch.object(ia, '_entorno_base', return_value={}), \
             patch.object(ia.subprocess, 'run', return_value=self.respuesta(esfuerzos=('medium',))):
            with self.assertRaisesRegex(RuntimeError, 'no admite el razonamiento high'):
                ia.verifica_modelo_codex('codex:gpt-6.1-sol@high')

    def test_error_json_del_proveedor_se_muestra_en_lenguaje_claro(self):
        error = json.dumps({'error': {'message': "The 'gpt-6.1-sol' model is not supported when using Codex with a ChatGPT account."}})
        for evento in [{'type': 'error', 'message': error}, {'type': 'turn.failed', 'error': {'message': error}}]:
            resultado = ia.normaliza_evento('codex', evento)
            self.assertTrue(resultado['is_error'])
            self.assertIn('versión del CLI', resultado['result'])
            self.assertNotIn('{', resultado['result'])

    def test_ruta_explicita_del_cli_tiene_prioridad(self):
        with patch.dict(ia.os.environ, {'FABRICA_CODEX_BIN': '/ruta/elegida/codex'}):
            self.assertEqual(ia.binario('codex'), '/ruta/elegida/codex')


if __name__ == '__main__':
    unittest.main()
