"""LAN test preview routing; all upstream calls mocked, no real SMS or API writes."""
import http.client
import importlib.util
import io
from functools import partial
from pathlib import Path
import threading
import unittest
from unittest.mock import patch
from http.server import ThreadingHTTPServer
from email.message import Message

spec = importlib.util.spec_from_file_location('preview', Path(__file__).resolve().parents[1] / 'preview_server.py')
preview = importlib.util.module_from_spec(spec)
spec.loader.exec_module(preview)

class PreviewTest(unittest.TestCase):
    def setUp(self):
        handler = partial(preview.PreviewHandler, directory=str(Path(preview.__file__).resolve().parent))
        self.server = ThreadingHTTPServer(('127.0.0.1', 0), handler)
        self.port = self.server.server_port
        # Socket stays loopback; model the explicit LAN address without exposing the fixture.
        self.server.server_address = ('192.168.1.4', self.port)
        self.server.real_test = True
        self.origin = f'http://192.168.1.4:{self.port}'
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def request(self, method, path, origin=None, host=None, body=None):
        conn = http.client.HTTPConnection('127.0.0.1', self.port)
        headers = {'Host': host or f'192.168.1.4:{self.port}'}
        if origin: headers['Origin'] = origin
        if body: headers['Content-Type'] = 'application/json'
        conn.request(method, path, body=body, headers=headers)
        response = conn.getresponse()
        status, data = response.status, response.read()
        conn.close()
        return status, data

    def test_japanese_campaign_is_static_and_separate_from_product_registration(self):
        for test_mode in (True, False):
            self.server.real_test = test_mode
            with patch.object(preview, 'urlopen') as upstream:
                for path in ('/jp/', '/jp/index.html', '/jp/creator.css', '/jp/assets/brand-logo.png',
                             '/jp/who-i-love/', '/jp/who-i-love/app.js', '/jp/who-i-love/model.js',
                             '/jp/who-i-love/poster.js', '/jp/who-i-love/style.css'):
                    self.assertEqual(self.request('GET', path)[0], 200, path)
                self.assertEqual(self.request('GET', '/jp?utm_source=x')[0], 301)
                for path in ('/jp/product/', '/jp/who-i-love/../product/', '/jp/%2e%2e/README.md'):
                    self.assertEqual(self.request('GET', path)[0], 404)
                upstream.assert_not_called()

    def test_review_does_not_replace_public_policy_by_default(self):
        status, html = self.request('GET', '/privacy-policy/en/')
        self.assertEqual(status, 200)
        self.assertNotIn(b'Draft', html)
        self.assertEqual(html, (Path(preview.__file__).parent / 'privacy-policy/en/index.html').read_bytes())
        for route in ('/user-agreement/ja/', '/privacy-policy/ja/', '/user-agreement/en/',
                      '/tests/policy-review/privacy-policy/en/', '/app-policy.css'):
            self.assertEqual(self.request('GET', route)[0], 404, route)

    def test_mobile_policy_routes_and_styles(self):
        self.server.policy_review = True
        self.assertEqual(self.request('GET', '/tests/policy-review/privacy-policy/en/')[0], 404)
        for language in ('ja', 'en'):
            for document in ('user-agreement', 'privacy-policy'):
                route = f'/{document}/{language}/'
                with self.subTest(route=route):
                    status, html = self.request('GET', route)
                    self.assertEqual(status, 200)
                    self.assertIn(b'noindex', html)
                    self.assertEqual(self.request('GET', route + 'index.html')[1], html)
                    self.assertIn(f'<html lang="{language}">'.encode(), html)
                    self.assertIn(f'href="https://www.lunakoru.com{route}"'.encode(), html)
        for stylesheet in ('/app-policy.css', '/account-deletion/style.css'):
            status, css = self.request('GET', stylesheet)
            self.assertEqual(status, 200, stylesheet)
            self.assertIn(b'{', css)

    def test_lan_requires_explicit_test_and_private_address(self):
        self.assertEqual(preview.preview_host('127.0.0.1', False), '127.0.0.1')
        self.assertEqual(preview.preview_host('192.168.1.4', True), '192.168.1.4')
        for host, mode in [('192.168.1.4', False), ('0.0.0.0', True), ('8.8.8.8', True), ('example.com', True)]:
            with self.assertRaises(ValueError): preview.preview_host(host, mode)

    def test_mobile_page_pins_api_to_its_test_proxy(self):
        with patch.object(preview.Path, 'read_text', return_value='<html><body></body></html>'):
            status, data = self.request('GET', '/')
        self.assertEqual(status, 200)
        self.assertIn(f'data-reservation-api="{self.origin}"'.encode(), data)
        self.assertIn(b'data-reservation-test="true"', data)
        self.assertIn('测试环境'.encode(), data)

    def test_only_matching_origin_can_call_fixed_test_upstream(self):
        response = io.BytesIO(b'{"result":0,"data":{}}')
        response.status = 200
        response.headers = Message()
        response.headers['Content-Type'] = 'application/json'
        with patch.object(preview, 'urlopen', return_value=response) as upstream:
            status, _ = self.request('POST', preview.PREFIX + '/reserve-with-code', self.origin, body='{}')
            self.assertEqual(status, 200)
            request = upstream.call_args.args[0]
            self.assertEqual(request.full_url, preview.TEST + preview.PREFIX + '/reserve-with-code')
            self.assertEqual(request.get_header('Origin'), 'https://www.lunakoru.com')

    def test_wrong_origin_host_unknown_endpoint_and_nonpublic_files_are_denied(self):
        with patch.object(preview, 'urlopen') as upstream:
            self.assertEqual(self.request('POST', preview.PREFIX + '/reserve-with-code', 'https://untrusted.example', body='{}')[0], 403)
            self.assertEqual(self.request('GET', '/', host='untrusted.example')[0], 403)
            self.assertEqual(self.request('POST', '/api/admin/anything', self.origin, body='{}')[0], 403)
            for path in ('/.git/config', '/%2eenv', '/preview_server.py', '/tests/test_preview_server.py', '/images/../README.md'):
                self.assertEqual(self.request('GET', path)[0], 404)
            upstream.assert_not_called()

    def test_default_read_only_preview_cannot_send_sms_or_reserve(self):
        self.server.real_test = False
        with patch.object(preview, 'urlopen') as upstream:
            for path in ('/sms', '/reserve-with-code'):
                self.assertEqual(self.request('POST', preview.PREFIX + path, self.origin, body='{}')[0], 403)
            upstream.assert_not_called()

if __name__ == '__main__':
    unittest.main()
