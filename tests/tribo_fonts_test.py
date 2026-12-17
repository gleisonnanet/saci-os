import sys
import unittest
from pathlib import Path
from xml.etree import ElementTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "instalador/api"))
import tribo_fonts as fonts


class FontsTest(unittest.TestCase):
    def test_gtk_and_xft(self):
        import tempfile
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as directory, patch.object(fonts, "CONFIG", Path(directory) / ".config"):
            root = fonts.CONFIG / "gtk-3.0"
            ini = root / "settings.ini"
            fonts.write(ini, "[Settings]\ngtk-theme-name=Adwaita\ngtk-font-name=Sans 10\n")
            files = fonts.gtk_files(fonts.DEFAULTS)
            for path, content in files.items():
                fonts.write(path, content)
            self.assertEqual(files, fonts.gtk_files(fonts.DEFAULTS))
            self.assertIn("gtk-theme-name=Tribo", files[ini])
            self.assertIn("gtk-font-name=Inter 10", files[ini])
            resources = fonts.xft_resources(fonts.DEFAULTS, "Xft.dpi: 96\nXft.hintstyle: hintmedium\n")
            self.assertIn("Xft.dpi: 96", resources)
            self.assertIn("Xft.hintstyle: hintslight", resources)
            self.assertEqual(resources, fonts.xft_resources(fonts.DEFAULTS, resources))

    def test_catalog(self):
        for slug, entry in fonts.CATALOG.items():
            root = fonts.ROOT / slug
            self.assertTrue((root / "OFL.txt").is_file())
            self.assertEqual(fonts.hashlib.sha256((root / "regular.ttf").read_bytes()).hexdigest(), entry["sha256"])

    def test_invalid_profile(self):
        for override in (dict(scale=True), dict(scale=131), dict(hint="raw"),
                         dict(mono="inter"), dict(sans="manrope"), dict(antialias=1),
                         dict(installed=["inter", "jetbrainsmono", "../etc"])):
            with self.assertRaises(ValueError):
                fonts.check(dict(fonts.DEFAULTS, **override))

    def test_selection(self):
        state = dict(fonts.DEFAULTS, installed=[*fonts.DEFAULTS["installed"], "manrope"], sans="manrope")
        xml = fonts.xml(fonts.check(state))
        ElementTree.fromstring(xml)
        self.assertIn("Manrope", xml)
        self.assertIn("Manrope", fonts.prefs(state))


if __name__ == "__main__":
    unittest.main()
