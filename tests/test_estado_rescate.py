"""Un error después de generar la voz debe permitir el rescate del modelo."""
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'app/panel'))
from videos import Estados


class EstadoRescate(unittest.TestCase):
    def test_un_error_no_se_oculta_como_revision_de_guion(self):
        with tempfile.TemporaryDirectory() as tmp:
            args=(Path(tmp), {}, {'hasta':8}, {'abierta':None,'filas':[{'error':True}]}, {},
                  {3:True,4:False,8:False}, 0, False)
            self.assertEqual(Estados()._estado(*args),'error')
            args[3]['filas'][0]['error']=False
            self.assertEqual(Estados()._estado(*args),'revision')
