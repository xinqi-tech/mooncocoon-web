"""Preview routes and local JP mail flow. No real email, SMS or upstream writes."""
import http.client
import importlib.util
import io
import json
from concurrent.futures import ThreadPoolExecutor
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
        self.server.jp_mail = preview.JpMailPreview()
        self.origin = f'http://192.168.1.4:{self.port}'
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def request(self, method, path, origin=None, host=None, body=None, content_type='application/json', extra=None):
        conn = http.client.HTTPConnection('127.0.0.1', self.port)
        headers = {'Host': host or f'192.168.1.4:{self.port}'}
        if origin: headers['Origin'] = origin
        if body: headers['Content-Type'] = content_type
        if extra: headers.update(extra)
        conn.request(method, path, body=body, headers=headers)
        response = conn.getresponse()
        status, data = response.status, response.read()
        conn.close()
        if path.startswith(preview.JP_MAIL):
            self.assertEqual(response.getheader('Cache-Control'), 'no-store')
            self.assertEqual(response.headers.get_content_type(), 'application/json')
        return status, data

    def test_japanese_campaign_is_static_and_separate_from_product_registration(self):
        for test_mode in (True, False):
            self.server.real_test = test_mode
            with patch.object(preview, 'urlopen') as upstream:
                for path in ('/jp/', '/jp/index.html', '/jp/creator.css', '/jp/assets/brand-logo.png',
                             '/jp/registration.css', '/jp/registration.js',
                             '/jp/who-i-love/', '/jp/who-i-love/app.js', '/jp/who-i-love/model.js',
                             '/jp/who-i-love/poster.js', '/jp/who-i-love/style.css'):
                    self.assertEqual(self.request('GET', path)[0], 200, path)
                self.assertEqual(self.request('GET', '/jp?utm_source=x')[0], 301)
                for path in ('/jp/product/', '/jp/who-i-love/../product/', '/jp/%2e%2e/README.md'):
                    self.assertEqual(self.request('GET', path)[0], 404)
                upstream.assert_not_called()

    def use_local_mail(self):
        self.server.server_address = ('127.0.0.1', self.port)
        self.server.real_test = False
        self.host = f'127.0.0.1:{self.port}'
        self.origin = 'http://' + self.host
        self.address = {'email': 'Promo+JP@example.test', 'consent': True}
        # Keep the production proxy completely out of these tests.
        upstream = patch.object(preview, 'urlopen')
        self.addCleanup(upstream.stop)
        self.addCleanup(upstream.start().assert_not_called)

    def mail(self, action, data, expected=200):
        status, body = self.request('POST', preview.JP_MAIL + action, self.origin, self.host, json.dumps(data))
        self.assertEqual(status, expected)
        return json.loads(body)

    def test_japanese_mail_rejects_lan_test_proxy_untrusted_and_non_json(self):
        path = preview.JP_MAIL + 'send'
        self.server.real_test = False
        self.assertEqual(self.request('POST', path, self.origin, body='{}')[0], 403)
        self.use_local_mail()
        self.server.real_test = True
        self.mail('send', self.address, 403)
        self.server.real_test = False
        for origin, host in [(None, self.host), ('https://other.test', self.host),
                             (f'http://localhost:{self.port}', self.host), ('http://invalid', 'invalid')]:
            self.assertEqual(self.request('POST', path, origin, host, '{}')[0], 403)
        self.assertEqual(self.request('GET', path, self.origin, self.host)[0], 405)
        self.assertEqual(self.request('POST', path, self.origin, self.host, '{}', 'text/plain')[0], 415)
        self.assertEqual(self.request('POST', path, self.origin, self.host, '{')[0], 400)
        self.mail('send', [], 400)
        self.mail('send', 'a' * 2048, 413)
        self.mail('send?debug=1', self.address, 404)
        self.assertFalse(self.server.jp_mail.mailboxes)

    def test_japanese_mail_validation(self):
        self.use_local_mail()
        for value in ('', None, ['a@b.test'], 'bad', 'a@b', 'a..b@c.test', 'x@-b.test', 'a' * 65 + '@b.test'):
            self.assertEqual(self.mail('send', dict(self.address, email=value), 400)['error'], 'invalid_email')
        for consent in (False, 1, 'true'):
            self.assertEqual(self.mail('send', dict(self.address, consent=consent), 400)['error'], 'consent_required')
        self.assertFalse(self.server.jp_mail.mailboxes)

    def test_jp_test_injection_is_limited_to_app_documents(self):
        self.use_local_mail()
        for page in ('/jp/', '/jp/index.html', '/jp/who-i-love/', '/jp/who-i-love/index.html',
                     '/jp/app-unsubscribe/', '/jp/app-unsubscribe/index.html'):
            self.server.jp_test = False
            self.server.real_test = True
            status, body = self.request('GET', page, host=self.host)
            self.assertEqual(status, 200)
            self.assertIn(b'data-jp-mail="off"', body)
            self.server.real_test = False
            status, body = self.request('GET', page + '?jp_test=1', host=self.host)
            self.assertEqual(status, 200)
            self.assertNotIn(b'data-jp-mail', body)
            self.server.jp_test = True
            status, body = self.request('GET', page + '?jp_test=0', host=self.host)
            self.assertEqual(status, 200)
            self.assertIn(b'data-jp-mail="test"', body)
            self.assertNotIn(b'data-jp-mail="release"', body)
        self.assertEqual(self.request('GET', '/', host=self.host)[0], 302)
        for path in ('/index.html', '/jp/product/', '/jp/unsubscribe/', '/reservation.js',
                     '/api/reservation-gift/activity', '/api/product-waitlist'):
            self.assertIn(self.request('GET', path, host=self.host)[0], (403, 404))

    def test_jp_test_proxy_checks_environment_method_origin_and_path(self):
        self.use_local_mail()
        path = preview.JP_MAIL + 'send'
        flag = {'X-JP-App-Test': '1'}
        payload = json.dumps(dict(self.address, consentVersion='jp-app-v1', source='jp_website'))
        with patch.object(preview, 'HTTPSConnection') as upstream:
            self.assertEqual(self.request('POST', path, self.origin, self.host, payload, extra=flag)[0], 403)
            self.server.jp_test = True
            self.assertEqual(self.request('POST', path, self.origin, self.host, payload)[0], 403)
            for method, route, origin, text, expected in (
                ('POST', path, 'https://other.test', payload, 403),
                ('PATCH', path, self.origin, payload, 405),
                ('POST', path + '?url=invalid', self.origin, payload, 404),
                ('POST', preview.JP_MAIL + '../admin', self.origin, payload, 404),
                ('POST', path, self.origin, json.dumps(self.address), 400),
                ('POST', path, self.origin, payload.replace('jp-app-v1', 'other'), 400),
                ('POST', path, self.origin, payload.replace('jp_website', 'untrusted'), 400),
                ('POST', path, self.origin, payload.replace('true', 'false'), 400),
                ('POST', '/api/reservation-gift/sms', self.origin, payload, 403),
                ('POST', '/api/product-waitlist', self.origin, payload, 403),
            ):
                self.assertEqual(self.request(method, route, origin, self.host, text, extra=flag)[0], expected)
            self.server.real_test = True
            self.assertEqual(self.request('POST', path, self.origin, self.host, payload, extra=flag)[0], 403)
            upstream.assert_not_called()
        self.assertFalse(self.server.jp_mail.mailboxes)

    def test_jp_test_proxy_separates_live_responses_from_simulation(self):
        self.use_local_mail()
        self.server.jp_test = True
        send = dict(self.address, consentVersion='jp-app-v1', source='line')
        challenge = {'challengeId': 'mail-1', 'expiresIn': 600, 'retryAfter': 60}
        verify = {'challengeId': 'mail-1', 'code': '012345'}
        receipt = {'status': 'registered', 'maskedEmail': 'p***@example.test',
                   'manageToken': 'opaque'}
        failed = {'error': 'temporarily_unavailable'}
        for action, data, upstream_status, raw, expected, result in (
            ('send', send, 200, dict(challenge, previewCode='012345', email='raw'), 200, challenge),
            ('verify', verify, 200, dict(receipt, code='012345'), 200, receipt),
            ('verify', verify, 200, dict(receipt, confirmationSent=False), 200, receipt),
            ('verify', verify, 200, dict(receipt, confirmationSent=True), 200, receipt),
            ('cancel', {'manageToken': 'opaque'}, 200, {'status': 'cancelled'}, 200, {'status': 'cancelled'}),
            ('unsubscribe', {'token': 'a' * 64}, 200, {'status': 'unsubscribed'}, 200, {'status': 'unsubscribed'}),
            ('verify', verify, 400, {'error': 'invalid_code', 'code': '012345'}, 400, {'error': 'invalid_code'}),
            ('send', send, 429, {'error': 'rate_limited', 'retryAfter': 13}, 429,
                {'error': 'rate_limited', 'retryAfter': 13}),
            ('send', send, 200, {'result': 0, 'data': challenge}, 502, failed),
            ('send', send, 302, {'location': preview.PROD}, 502, failed),
            ('send', send, 500, {'error': 'raw server error'}, 502, failed),
        ):
            with patch.object(preview, 'HTTPSConnection') as connection:
                response = io.BytesIO(json.dumps(raw).encode())
                response.status = upstream_status
                response.headers = Message()
                response.headers['Content-Type'] = 'application/json; charset=utf-8'
                conn = connection.return_value
                conn.getresponse.return_value = response
                status, body = self.request('POST', preview.JP_MAIL + action, self.origin, self.host,
                                            json.dumps(data), extra={'X-JP-App-Test': '1', 'Cookie': 'ignored=1'})
                self.assertEqual((status, json.loads(body)), (expected, result))
                connection.assert_called_once_with(preview.urlsplit(preview.TEST).hostname, timeout=25)
                method, route, sent, headers = conn.request.call_args.args
                self.assertEqual((method, route, json.loads(sent)), ('POST', preview.JP_MAIL + action, data))
                self.assertEqual(headers['Origin'], 'https://www.lunakoru.com')
                self.assertNotIn('Cookie', headers)
                self.assertNotIn('X-JP-App-Test', headers)
                conn.close.assert_called_once()
        self.assertFalse(self.server.jp_mail.mailboxes)

    @patch.object(preview, 'monotonic')
    def test_japanese_mail_resend_lock_and_expiry(self, clock):
        self.use_local_mail()
        clock.return_value = 10
        with patch.object(preview.secrets, 'randbelow', return_value=7):
            first = self.mail('send', self.address)
        self.assertEqual(first['previewCode'], '000007')
        self.assertEqual((first['expiresIn'], first['retryAfter']), (600, 60))
        challenge = {'challengeId':first['challengeId'], 'code':'000008'}
        for _ in range(4):
            self.assertEqual(self.mail('verify', challenge, 400)['error'], 'invalid_code')
        self.assertEqual(self.mail('verify', challenge, 423)['error'], 'locked')
        challenge['code'] = first['previewCode']
        self.assertEqual(self.mail('verify', challenge, 423)['error'], 'locked')
        clock.return_value = 69.5
        same = dict(self.address, email='  promo+jp@EXAMPLE.test  ')
        self.assertEqual(self.mail('send', same, 429), {'error':'rate_limited', 'retryAfter':1})
        clock.return_value = 70
        second = self.mail('send', same)
        self.assertEqual(self.mail('verify', challenge, 410)['error'], 'expired')
        clock.return_value = 670
        self.assertEqual(self.mail('verify', {'challengeId':second['challengeId'],
                                               'code':second['previewCode']}, 410)['error'], 'expired')

    @patch.object(preview, 'monotonic')
    def test_japanese_mail_once_only_deduplication_and_cancellation(self, clock):
        self.use_local_mail()
        clock.return_value = 1
        def verify_request():
            sent = self.mail('send', self.address)
            self.assertNotIn('status', sent)
            return {'challengeId':sent['challengeId'], 'code':sent['previewCode']}
        payload = json.dumps(verify_request())
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda _: self.request('POST', preview.JP_MAIL+'verify',
                                                           self.origin, self.host, payload), range(2)))
        self.assertEqual(sorted(status for status, _ in results), [200, 410])
        first = next(json.loads(body) for status, body in results if status == 200)
        self.assertEqual(first['status'], 'registered')
        self.assertEqual(first['maskedEmail'], 'p***@example.test')
        self.assertNotIn(self.address['email'].lower(), repr(self.server.jp_mail.mailboxes))
        clock.return_value += 60
        second = self.mail('verify', verify_request())
        self.assertEqual(second['status'], 'already_registered')
        self.assertEqual(self.mail('cancel', {'manageToken':first['manageToken']}, 403)['error'], 'invalid_token')
        manage = {'manageToken':second['manageToken']}
        self.assertEqual(self.mail('cancel', manage)['status'], 'cancelled')
        self.assertEqual(self.mail('cancel', manage, 403)['error'], 'invalid_token')
        self.assertEqual(self.mail('verify', verify_request())['status'], 'registered')

    def test_review_does_not_replace_public_policy_by_default(self):
        status, html = self.request('GET', '/privacy-policy/en/')
        self.assertEqual(status, 200)
        self.assertNotIn(b'Draft', html)
        self.assertEqual(html, (Path(preview.__file__).parent / 'privacy-policy/en/index.html').read_bytes())
        for route in ('/user-agreement/en/', '/tests/policy-review/privacy-policy/en/', '/app-policy.css'):
            self.assertEqual(self.request('GET', route)[0], 404, route)

    def test_japanese_policy_routes_match_in_both_preview_modes(self):
        for policy_review in (False, True):
            self.server.policy_review = policy_review
            for document in ('user-agreement', 'privacy-policy'):
                route = f'/{document}/ja/'
                with self.subTest(route=route, policy_review=policy_review):
                    expected = (Path(preview.__file__).parent / document / 'ja/index.html').read_bytes()
                    for suffix in ('', 'index.html'):
                        self.assertEqual(self.request('GET', route + suffix), (200, expected))
                    self.assertIn(b'<html lang="ja">', expected)
                    self.assertIn(b'datetime="2026-12-31"', expected)
                    self.assertNotIn(b'noindex', expected)
                    self.assertEqual(self.request('GET', '/tests/policy-review' + route)[0], 404)
            self.assertEqual(self.request('GET', '/user-agreement/policy.css')[0], 200)

    def test_english_policy_review_routes_and_styles(self):
        self.server.policy_review = True
        self.assertEqual(self.request('GET', '/tests/policy-review/privacy-policy/en/')[0], 404)
        for document in ('user-agreement', 'privacy-policy'):
            route = f'/{document}/en/'
            with self.subTest(route=route):
                status, html = self.request('GET', route)
                self.assertEqual(status, 200)
                self.assertIn(b'noindex', html)
                self.assertEqual(self.request('GET', route + 'index.html')[1], html)
                self.assertIn(b'<html lang="en">', html)
                self.assertIn(f'href="https://www.lunakoru.com{route}"'.encode(), html)
        for stylesheet in ('/app-policy.css', '/account-deletion/style.css', '/user-agreement/policy.css'):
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
