"""Read-only browser smoke test. Requires Playwright and a trusted Tribo certificate."""
import os
import unittest
from urllib.parse import urlsplit


@unittest.skipUnless(os.getenv('TRIBO_TEST_ORIGIN'), 'Configure a VM de validação HTTPS')
class OfflineDesktop(unittest.TestCase):
    def test_docs_and_libraries(self):
        from playwright.sync_api import sync_playwright
        base = os.environ['TRIBO_TEST_ORIGIN'].rstrip('/')
        target = urlsplit(base)
        self.assertEqual(target.scheme, 'https')
        self.assertEqual(target.path, '')
        external, errors = [], []

        def restrict(route):
            url = urlsplit(route.request.url)
            if (url.scheme, url.netloc) == (target.scheme, target.netloc):
                return route.continue_()
            external.append(url.hostname)
            route.abort()

        with sync_playwright() as playwright:
            browser = playwright.chromium.launch()
            page = browser.new_page()
            page.route('**/*', restrict)
            page.on('pageerror', lambda err: errors.append(str(err)))
            self.assertEqual(page.request.get(base + '/openapi.json').status, 401)
            page.goto(base + '/docs')
            page.fill('[name=username]', os.environ['TRIBO_TEST_USER'])
            page.fill('[name=password]', os.environ['TRIBO_TEST_PASSWORD'])
            page.click('button')
            page.wait_for_url(base + '/docs')
            page.locator('.opblock').first.wait_for()
            paths = page.request.get(base + '/openapi.json').json()['paths']
            for path in ('/api/loja/instalar', '/api/paje/tela', '/api/volumes'):
                self.assertIn(path, paths)
            page.goto(base + '/redoc')
            page.wait_for_selector('.redoc-wrap')
            page.add_script_tag(url='/libs/litegraph.js/build/litegraph.js')
            result = page.evaluate("""async () => {
                const t = await import('/libs/three.js/build/three.module.js');
                return [new t.Vector3(3,4,0).length(), new LGraph()._nodes.length];
            }""")
            self.assertEqual(result, [5, 0])
            self.assertEqual(external, [])
            self.assertEqual(errors, [])
            browser.close()
