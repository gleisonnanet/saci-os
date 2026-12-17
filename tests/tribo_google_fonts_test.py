import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'instalador/api'))
import tribo_google_fonts as google


class GoogleFontsTest(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        cache=patch.object(google,'CACHE',self.root/'index.json')
        cache.start()
        self.addCleanup(cache.stop)
        google.manifest.cache_clear()

    def test_catalog_and_install(self):
        catalog={'familyMetadataList':[dict(family='Sample',category='Monospace',isOpenSource=True)]}
        manifest={'manifest':dict(files=[dict(filename='OFL.txt',contents='License')],
            fileRefs=[dict(filename='Sample-Regular.ttf',url='https://fonts.gstatic.com/sample.ttf')])}
        with patch.object(google,'fetch',side_effect=[json.dumps(catalog).encode(),
            b")]}'\n"+json.dumps(manifest).encode(),b'\x00\x01\x00\x00data']) as fetch:
            items,stale=google.catalog()
            self.assertFalse(stale)
            key=next(iter(items))
            self.assertEqual(items[key]['role'],'mono')
            with self.assertRaises(KeyError):
                google.install('../unknown',self.root)
            self.assertEqual(fetch.call_count,1)
            first=google.install(key,self.root)
            self.assertEqual((self.root/key/'LICENSE.txt').read_text(),'License')
            self.assertEqual(first,google.install(key,self.root))
            self.assertEqual(fetch.call_count,3)
        with patch.object(google.time,'time',return_value=10**11),patch.object(google,'fetch',side_effect=OSError):
            self.assertEqual(google.catalog(),(items,True))

    def test_unapproved_source(self):
        with self.assertRaises(ValueError):
            google.fetch('https://example.org/file.ttf',100)


if __name__=='__main__':
    unittest.main()
