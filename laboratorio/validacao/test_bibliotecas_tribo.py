"""Run with python3 -m unittest discover -s laboratorio/validacao -p test_bibliotecas_tribo.py"""
from pathlib import Path
import hashlib
import json
import tarfile
import unittest


class BundledLibraries(unittest.TestCase):
    def test_offline_archives(self):
        builder = Path(__file__).resolve().parents[2] / 'builder'
        cache = builder / 'cache/libs'
        lock = json.loads((builder / 'libs.lock.json').read_text())
        self.assertEqual(lock, json.loads((cache / 'manifest.json').read_text()))
        required = {
            'three.js': ['build/three.module.js', 'build/three.core.js', 'examples/jsm/loaders/GLTFLoader.js'],
            'litegraph.js': ['build/litegraph.js', 'css/litegraph.css']
        }
        self.assertEqual({row['name'] for row in lock}, set(required))
        for row in lock:
            name = row['name']
            archive = cache / (name + '.txz')
            self.assertEqual(hashlib.sha256(archive.read_bytes()).hexdigest(), row['sha256'])
            with tarfile.open(archive) as tar:
                for entry in tar:
                    self.assertTrue(entry.name.startswith(name + '/') or entry.name == name)
                    self.assertTrue(entry.isdir() or entry.isfile())
                    self.assertFalse({'.git','node_modules','..'} & set(Path(entry.name).parts))
                for file in ['LICENSE', *required[name]]:
                    self.assertGreater(tar.getmember(name + '/' + file).size, 0)
