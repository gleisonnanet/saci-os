"""Testa o arquivo aplicado a novas sessões sem alterar a configuração da conta."""
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'instalador/grafico'))
import terminal_settings as prefs


class PreferencesTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = Path(folder.name)
        (self.home/'cuda/bin').mkdir(parents=True)
        self.shell = '/bin/sh'
        self.request = dict(settings=dict(exports={'CUDA_HOME': '$HOME/cuda'},
                                          aliases={'arquivos': 'ls -lah'}, paths=['$CUDA_HOME/bin']))
        self.saved = prefs.save(self.home, 'teste', self.shell, self.request)

    def test_new_shell(self):
        file = self.home/'.config/paje/terminal/preferences.sh'
        env = dict(os.environ, HOME=str(self.home))
        output = subprocess.check_output([self.shell, '-c', '. "$1"; echo "$CUDA_HOME" "${PATH%%:*}"; alias arquivos', 'teste', str(file)], env=env, text=True)
        self.assertIn(f'{self.home}/cuda {self.home}/cuda/bin', output)
        self.assertIn('ls -lah', output)
        self.assertEqual(file.stat().st_mode & 0o777, 0o600)

    def test_advanced_roundtrip(self):
        result = prefs.save(self.home, 'teste', self.shell, dict(advanced=self.saved['advanced'], aliases=self.saved['settings']['aliases']))
        self.assertEqual(result, self.saved)

    def test_invalid_change_preserves_previous_settings(self):
        for text in ['export INJETAR="$(touch /invalid)"', 'export PATH="/tmp"',
                     'export PATH="$FALTA/bin:$PATH"', 'export PATH="/paje-nao-existe:$PATH"',
                     'export X="ok"\nfalse']:
            with self.subTest(text=text), self.assertRaises(ValueError):
                prefs.save(self.home, 'teste', self.shell, dict(advanced=text))
        with self.assertRaises(ValueError):
            prefs.save(self.home, 'teste', self.shell, dict(advanced='', aliases={'a':'if then'}))
        self.assertEqual(prefs.snapshot(self.home)['settings'], self.saved['settings'])


if __name__ == '__main__':
    unittest.main()
