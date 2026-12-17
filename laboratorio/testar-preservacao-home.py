"""Testes isolados da troca de configurações; não toca em nenhuma VM."""
from pathlib import Path
import os
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'instalador/api'))
import install_profile as profile


class TechnicalHomeTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.home = self.root/'home/teste'
        self.system = self.home/'system'
        self.workspace = self.home/'Workspace'
        self.system.mkdir(parents=True)
        self.workspace.mkdir()
        (self.system/'.old').write_text('settings')
        (self.workspace/'personal.txt').write_text('document')
        (self.system/'link-to-workspace').symlink_to(self.workspace)
        self.plan = {'account':{'home':'/home/teste'}}
        self.ids = {'uid':os.getuid()}
        self.meta = self.root/'meta.json'

    def stage(self):
        profile.stage_system(self.root,self.plan,self.ids,self.meta)
        self.assertFalse(self.system.exists())
        self.system.mkdir()
        (self.system/'.new').write_text('new settings')

    def test_commit_preserves_workspace(self):
        self.stage()
        profile.finish_system(self.root,self.ids,self.meta)
        self.assertFalse((self.system/'.old').exists())
        self.assertTrue((self.system/'.new').exists())
        self.assertEqual((self.workspace/'personal.txt').read_text(),'document')
        self.assertNotIn('reset',self.ids)

    def test_rollback_restores_system(self):
        self.stage()
        profile.finish_system(self.root,self.ids,self.meta,rollback=True)
        self.assertEqual((self.system/'.old').read_text(),'settings')
        self.assertFalse((self.system/'.new').exists())
        self.assertEqual((self.workspace/'personal.txt').read_text(),'document')

    def test_mountpoint_cannot_be_removed(self):
        with patch.object(profile.os.path,'ismount',return_value=True):
            with self.assertRaises(ValueError):
                profile.stage_system(self.root,self.plan,self.ids,self.meta)
        self.assertTrue((self.system/'.old').is_file())

    def test_wrong_owner_fails_closed(self):
        self.ids['uid'] += 1
        with self.assertRaises(ValueError):
            profile.stage_system(self.root,self.plan,self.ids,self.meta)
        self.assertTrue((self.system/'.old').is_file())

if __name__ == '__main__':
    unittest.main()
