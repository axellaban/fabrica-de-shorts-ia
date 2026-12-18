"""La voz del dueño se conserva desde el encargo y nunca cae en otra por defecto."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import voz


class VozElegidaTest(unittest.TestCase):
    def setUp(self):
        temporal = tempfile.TemporaryDirectory()
        self.addCleanup(temporal.cleanup)
        self.video = Path(temporal.name)
        (self.video / 'encargo.json').write_text(json.dumps({'voz': 'el-fernando'}))
        self.fernando = voz.idiomas.VOCES_ELEVENLABS_LATAM['el-fernando']
        parche = patch.object(voz, 'voces_de_idioma', return_value={
            'el-fernando': self.fernando, 'tomas': 'es-AR-TomasNeural'})
        parche.start()
        self.addCleanup(parche.stop)

    def test_encargo_prevalece_sobre_toma_anterior(self):
        self.assertEqual(voz.voz_del_video(self.video, 'es-AR', None, 'es-AR-TomasNeural'),
                         ('el-fernando', self.fernando))

    def test_agente_no_puede_sustituir_fernando_por_tomas(self):
        with self.assertRaisesRegex(SystemExit, 'no se puede sustituir'):
            voz.voz_del_video(self.video, 'es-AR', 'tomas', None)

    def test_id_y_nombre_de_la_misma_voz_no_son_cambio(self):
        self.assertEqual(voz.voz_del_video(self.video, 'es-AR', self.fernando, None),
                         ('el-fernando', self.fernando))

    def test_voz_desconocida_no_cae_en_predeterminada(self):
        with patch.object(voz, '_usa_cartesia', return_value=False), \
             patch.object(voz, '_usa_elevenlabs', return_value=False):
            with self.assertRaisesRegex(SystemExit, 'No se sustituye'):
                voz._voz_de('es-AR', 'nombre-inexistente')

    def test_elevenlabs_no_disponible_no_cae_en_edge(self):
        with patch.object(voz, 'voces_de_idioma', return_value={'tomas': 'es-AR-TomasNeural'}), \
             patch.object(voz, '_usa_elevenlabs', return_value=False):
            with self.assertRaisesRegex(SystemExit, 'requiere ElevenLabs'):
                voz._voz_de('es-AR', 'el-fernando')


if __name__ == '__main__':
    unittest.main()
