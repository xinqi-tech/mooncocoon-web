"""Default preview, --test for domestic SMS, or loopback-only --jp-test for app mail."""
from http.client import HTTPSConnection, HTTPException
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit, unquote
from http.cookies import SimpleCookie
from dataclasses import dataclass
from pathlib import Path
import argparse
import hmac
import ipaddress
import json
import math
import os
import re
import secrets
from threading import Lock
from time import monotonic

PROD = 'https://1259219143-fp8pc6xpyz.ap-guangzhou.tencentscf.com'
TEST = 'https://1259219143-3xft5qxme3.ap-guangzhou.tencentscf.com'
PREFIX = '/api/reservation-gift'
READS = {'/activity', '/mine'}
WRITES = {'POST': {'/sms', '/verify', '/reserve', '/reserve-with-code', '/lookup', '/lookup/subscribe', '/activation-code', '/bundle-code', '/subscribe', '/unsubscribe', '/logout'}, 'PATCH': {'/platform'}}
PUBLIC_ROOTS = {'index.html', 'reservation.js', 'reservation.css', 'app-ui.css', 'region.js',
                'title-plates.js', 'images', 'videos', 'audio', 'fonts', 'vendor',
                'privacy-policy', 'account-deletion', 'user-agreement', 'who-i-love'}

# The deployment staging script excludes tests/. Only these drafts may overlay public routes.
REVIEW_ROUTES = {
    f'/{doc}/en/{suffix}': f'{doc}/en/index.html'
    for doc in ('user-agreement', 'privacy-policy')
    for suffix in ('', 'index.html')
}
REVIEW_ROUTES['/app-policy.css'] = 'app-policy.css'

def preview_host(value, real_test):
    address = ipaddress.IPv4Address(value)
    if address.is_loopback:
        return str(address)
    private_networks = ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16')
    if not real_test or not any(address in ipaddress.IPv4Network(network) for network in private_networks):
        raise ValueError('LAN preview requires --test and an explicit RFC1918 IPv4 address')
    return str(address)

JP_MAIL = '/api/jp-preregistration/'
JP_CODE_TTL = 600
JP_RESEND = 60
JP_TEST_REQUESTS = {
    'send': {'email', 'consent', 'consentVersion', 'source'},
    'verify': {'challengeId', 'code'},
    'cancel': {'manageToken'},
    'unsubscribe': {'token'},
}
JP_TEST_RESPONSES = {
    'send': {'challengeId', 'expiresIn', 'retryAfter'},
    'verify': {'status', 'maskedEmail', 'manageToken'},
    'cancel': {'status'},
    'unsubscribe': {'status'},
}
JP_ERRORS = {'invalid_email', 'consent_required', 'invalid_code', 'expired', 'locked',
             'invalid_token', 'rate_limited', 'mail_unavailable', 'delivery_failed',
             'invalid_request', 'temporarily_unavailable'}


def jp_test_request(action, data):
    """One POST to the fixed test origin, without redirects, cookies or arbitrary headers."""
    if action not in JP_TEST_REQUESTS:
        return 404, {'error': 'invalid_request'}
    if set(data) != JP_TEST_REQUESTS[action] or any(
            not isinstance(v, str) for k, v in data.items() if k != 'consent'):
        return 400, {'error': 'invalid_request'}
    if action == 'send' and (data['consent'] is not True or data['consentVersion'] != 'jp-app-v1'
                             or data['source'] not in {'jp_website', 'quiz', 'x', 'line'}):
        return 400, {'error': 'invalid_request'}
    unavailable = (502, {'error': 'temporarily_unavailable'})
    conn = HTTPSConnection(urlsplit(TEST).hostname, timeout=25)
    try:
        conn.request('POST', JP_MAIL + action, json.dumps(data).encode('utf-8'), {
            'Origin': 'https://www.lunakoru.com', 'Content-Type': 'application/json',
            'Accept': 'application/json',
        })
        response = conn.getresponse()
        if 300 <= response.status < 400 or response.headers.get_content_type() != 'application/json':
            return unavailable
        payload = response.read(8193)
        if len(payload) > 8192:
            return unavailable
        result = json.loads(payload.decode('utf-8'))
        if not isinstance(result, dict):
            return unavailable
        if 'error' in result:
            error = result['error']
            if not isinstance(error, str) or error not in JP_ERRORS:
                return unavailable
            details = {'error': error}
            if isinstance(result.get('retryAfter'), int):
                details['retryAfter'] = result['retryAfter']
            return max(400, response.status), details
        # Never expose debug fields, codes, raw email or upstream exception details.
        if response.status != 200 or not JP_TEST_RESPONSES[action] <= result.keys():
            return unavailable
        return 200, {k: result[k] for k in JP_TEST_RESPONSES[action]}
    except (OSError, HTTPException, ValueError, RecursionError):
        return unavailable
    finally:
        conn.close()

@dataclass
class PreviewMailbox:
    masked: str
    sent_at: float
    challenge: str
    code: str
    failures: int = 0
    token: str = ''

class JpMailPreview:
    """Loopback simulation for jp/registration.js. Never deliver mail or persist addresses."""

    def __init__(self):
        self.lock = Lock()
        self.secret = secrets.token_bytes(32)
        self.mailboxes = {}

    def handle(self, action, data):
        # Only state transitions are serialized. HTTP reads and writes stay outside the lock.
        with self.lock:
            now = monotonic()
            if action == 'send':
                return self.send(data, now)
            if action == 'verify':
                return self.verify(data, now)
            if action == 'cancel':
                token = data.get('manageToken')
                if token:
                    for key, box in self.mailboxes.items():
                        if box.token == token:
                            del self.mailboxes[key]
                            return 200, {'status': 'cancelled'}
                return 403, {'error': 'invalid_token'}
            return 404, {'error': 'invalid_request'}

    def send(self, data, now):
        if data.get('consent') is not True:
            return 400, {'error': 'consent_required'}
        value = data.get('email')
        email = value.strip().lower() if isinstance(value, str) else ''
        local, _, domain = email.partition('@')
        if (len(email) > 254 or len(local) > 64 or not re.fullmatch(r"[a-z0-9.!#$%&'*+/=?^_`{|}~-]+", local)
                or local.startswith('.') or local.endswith('.') or '..' in local
                or not re.fullmatch(r'(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}', domain)):
            return 400, {'error': 'invalid_email'}

        # Keep only a per-process lookup key and display mask. Bound both memory and lookup work.
        key = hmac.digest(self.secret, email.encode(), 'sha256')
        for stale in [k for k, b in self.mailboxes.items() if not b.token and now >= b.sent_at + JP_CODE_TTL]:
            del self.mailboxes[stale]
        previous = self.mailboxes.get(key)
        if previous and now < previous.sent_at + JP_RESEND:
            return 429, {'error': 'rate_limited', 'retryAfter': math.ceil(previous.sent_at + JP_RESEND - now)}
        if not previous and len(self.mailboxes) >= 256:
            return 429, {'error': 'rate_limited', 'retryAfter': JP_RESEND}

        box = PreviewMailbox(local[0] + '***@' + domain, now, secrets.token_urlsafe(24),
                             f'{secrets.randbelow(1000000):06d}', token=previous.token if previous else '')
        self.mailboxes[key] = box
        return 200, {'challengeId': box.challenge, 'previewCode': box.code,
                     'expiresIn': JP_CODE_TTL, 'retryAfter': JP_RESEND}

    def verify(self, data, now):
        challenge = data.get('challengeId')
        box = next((b for b in self.mailboxes.values() if b.challenge and b.challenge == challenge), None)
        if not box or now >= box.sent_at + JP_CODE_TTL:
            return 410, {'error': 'expired'}
        if box.failures >= 5 or box.code != data.get('code'):
            box.failures = min(5, box.failures + 1)
            if box.failures == 5:
                return 423, {'error': 'locked', 'retryAfter': max(0, math.ceil(box.sent_at + JP_RESEND - now))}
            return 400, {'error': 'invalid_code'}
        status = 'already_registered' if box.token else 'registered'
        box.challenge = box.code = ''
        box.token = secrets.token_urlsafe(32)
        return 200, {'status': status, 'maskedEmail': box.masked, 'manageToken': box.token}

class PreviewHandler(SimpleHTTPRequestHandler):
    def origins(self):
        host, port = self.server.server_address
        if ipaddress.ip_address(host).is_loopback:
            return {f'http://{host}:{port}', f'http://localhost:{port}'}
        return {f'http://{host}:{port}'}

    def trusted_host(self):
        if 'http://' + self.headers.get('Host', '') not in self.origins():
            self.send_error(403, 'Preview host required'); return False
        return True

    def jp_mail_request(self):
        origin = 'http://' + self.headers.get('Host', '')
        if (self.server.real_test or not ipaddress.ip_address(self.server.server_address[0]).is_loopback
                or not ipaddress.ip_address(self.client_address[0]).is_loopback
                or len(self.headers.get_all('Host', [])) != 1
                or origin not in self.origins() or self.headers.get_all('Origin') != [origin]):
            return 403, {'error': 'invalid_request'}
        if self.command != 'POST':
            return 405, {'error': 'invalid_request'}
        if self.headers.get_content_type() != 'application/json':
            return 415, {'error': 'invalid_request'}
        sizes = self.headers.get_all('Content-Length', [])
        if 'Transfer-Encoding' in self.headers or len(sizes) != 1 or not re.fullmatch(r'[0-9]{1,9}', sizes[0]):
            return 400, {'error': 'invalid_request'}
        size = int(sizes[0])
        if size > 2048:
            return 413, {'error': 'invalid_request'}
        try:
            data = json.loads(self.rfile.read(size).decode('utf-8'))
        except (ValueError, RecursionError):
            return 400, {'error': 'invalid_request'}
        if not isinstance(data, dict):
            return 400, {'error': 'invalid_request'}
        action = self.path.removeprefix(JP_MAIL)
        # A stale page opened against the simulator must never trigger a real message.
        if getattr(self.server, 'jp_test', False):
            if self.headers.get_all('X-JP-App-Test') != ['1']:
                return 403, {'error': 'invalid_request'}
            return jp_test_request(action, data)
        if 'X-JP-App-Test' in self.headers:
            return 403, {'error': 'invalid_request'}
        return self.server.jp_mail.handle(action, data)

    def proxy(self):
        if self.path.startswith(JP_MAIL):
            status, result = self.jp_mail_request()
            payload = json.dumps(result).encode('utf-8')
            # No access log, even when a malformed request has query parameters.
            self.send_response_only(status)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        if getattr(self.server, 'jp_test', False):
            self.send_error(403, 'Only JP application mail is available'); return
        if not self.trusted_host(): return
        path = urlsplit(self.path).path
        suffix = path.removeprefix(PREFIX)
        is_read = self.command == 'GET' and suffix in READS
        allowed = (is_read or suffix in WRITES.get(self.command, set())) if self.server.real_test else self.command == 'GET' and suffix == '/activity'
        if not path.startswith(PREFIX + '/') or not allowed or self.path != path:
            self.send_error(403, 'Endpoint not permitted in this preview mode'); return
        if self.command != 'GET':
            if self.headers.get('Origin') not in self.origins():
                self.send_error(403, 'Preview origin required'); return
        length = int(self.headers.get('Content-Length', '0'))
        if length > 8192:
            self.send_error(413); return
        body = self.rfile.read(length) if length else None
        headers = {'Origin': 'https://www.lunakoru.com', 'Accept': 'application/json'}
        for name in ('Content-Type', 'Cookie', 'X-Reservation-CSRF', 'User-Agent'):
            if self.headers.get(name): headers[name] = self.headers[name]
        target = TEST if self.server.real_test else PROD
        request = Request(target + path, data=body, headers=headers, method=self.command)
        try:
            response = urlopen(request, timeout=20)
        except HTTPError as error:
            response = error
        except (URLError, TimeoutError):
            self.send_error(502, 'Test service unavailable'); return
        with response:
            payload = response.read()
            self.send_response(response.status)
            self.send_header('Content-Type', response.headers.get('Content-Type', 'application/json'))
            self.send_header('Cache-Control', 'no-store')
            if self.server.real_test:
                for value in response.headers.get_all('Set-Cookie', []):
                    cookies = SimpleCookie(); cookies.load(value)
                    for cookie in cookies.values():
                        # Only the local preview copy changes; the upstream secure cookie remains untouched.
                        cookie['domain'] = ''; cookie['secure'] = ''; cookie['samesite'] = 'Lax'
                        self.send_header('Set-Cookie', cookie.OutputString())
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers(); self.wfile.write(payload)

    def do_HEAD(self):
        if getattr(self.server, 'jp_test', False):
            self.send_error(405); return
        super().do_HEAD()

    def do_GET(self):
        if self.path.startswith('/api/'):
            return self.proxy()
        if not self.trusted_host(): return
        path = urlsplit(self.path).path
        if getattr(self.server, 'policy_review', False) and path in REVIEW_ROUTES:
            draft = Path(self.directory) / 'tests' / 'policy-review' / REVIEW_ROUTES[path]
            payload = draft.read_bytes()
            self.send_response(200)
            self.send_header('Content-Type', self.guess_type(str(draft)) + '; charset=utf-8')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        parts = unquote(path).strip('/').split('/')
        # Only campaign pages and their assets are needed for the Japanese test preview.
        campaign = '/'.join(parts) in {
            'jp', 'jp/index.html', 'jp/styles.css', 'jp/creator.css', 'jp/site.js',
            'jp/journey.css', 'jp/journey.js', 'jp/score.js',
            'jp/app-unsubscribe', 'jp/app-unsubscribe/index.html',
            'jp/registration.js', 'jp/registration.css', 'jp/assets/brand-logo.png', 'jp/who-i-love'
        } or (len(parts) == 3 and parts[:2] == ['jp', 'who-i-love'] and
              parts[2] in {'index.html', 'app.js', 'model.js', 'poster.js', 'style.css'}) or (
              len(parts) == 3 and parts[:2] == ['jp', 'attic'] and
              re.fullmatch(r'[a-zA-Z0-9_-]+\.(?:html|js|css|woff2|webp|jpg|png|mp3|mp4)', parts[2])) or (
              len(parts) == 4 and parts[:2] == ['jp', 'attic'] and
              ((parts[2] == 'frames' and re.fullmatch(r'(?:hd-)?[0-3]{3}[0-8]\.webp', parts[3])) or
               (parts[2] == 'day-frames' and re.fullmatch(r'(?:hd-|rh-)?[0-3]{3}[0-8]\.webp', parts[3]))))
        if any(part.startswith('.') for part in parts) or (parts[0] and parts[0] not in PUBLIC_ROOTS and not campaign):
            self.send_error(404); return
        jp_test = getattr(self.server, 'jp_test', False)
        if jp_test:
            if path == '/':
                self.send_response(302); self.send_header('Location', '/jp/'); self.end_headers()
                return
            if not campaign and parts[0] not in {'images', 'videos', 'fonts', 'audio', 'vendor',
                                                   'who-i-love', 'region.js', 'title-plates.js', 'app-ui.css'}:
                self.send_error(404); return
        if campaign and (path.endswith('/') or parts[-1] == 'index.html'):
            file = Path(self.directory).joinpath(*parts)
            if file.is_dir():
                file = file / 'index.html'
            if file.name != 'index.html' or not file.is_file():
                self.send_error(404); return
            # The deployed HTML opts into production. Never forward that mode to local pages.
            # The domestic SMS preview has no app mail service.
            marker = ' data-jp-mail="test"' if jp_test else ''
            if self.server.real_test:
                marker = ' data-jp-mail="off"'
            html = file.read_text(encoding='utf-8').replace(' data-jp-mail="release"', marker, 1)
            payload = html.encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Security-Policy', "connect-src 'self' blob: data:; "
                             "form-action 'none'; frame-ancestors 'self'; object-src 'none'")
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        if self.server.real_test and urlsplit(self.path).path in ('/', '/index.html'):
            html = Path('index.html').read_text(encoding='utf-8')
            host, port = self.server.server_address
            html = re.sub(r'<body\b', f'<body data-reservation-api="http://{host}:{port}" data-reservation-test="true" data-reservation-auto-open="true"', html, count=1)
            html = html.replace('</body>', '<aside style="position:fixed;bottom:0;left:0;right:0;z-index:200001;background:#fff4d0;color:#332700;text-align:center;padding:6px">测试环境：真实短信，预约仅保存到测试库</aside></body>')
            payload = html.encode('utf-8')
            self.send_response(200); self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Cache-Control', 'no-store'); self.send_header('Content-Length', str(len(payload)))
            self.end_headers(); self.wfile.write(payload); return
        super().do_GET()

    def do_POST(self): self.proxy()
    def do_PATCH(self): self.proxy()

if __name__ == '__main__':
    os.chdir(Path(__file__).resolve().parent)
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8769)
    parser.add_argument('--host', default='127.0.0.1', help='Loopback by default; --test also permits an explicit LAN IPv4 address')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--test', action='store_true', help='Enable real SMS and reservation writes to fixed TEST API')
    mode.add_argument('--jp-test', action='store_true', help='Send real app preregistration emails to fixed TEST API on loopback only')
    parser.add_argument('--policy-review', action='store_true', help='Show draft English overseas policies at the app URLs')
    args = parser.parse_args()
    if args.jp_test and (args.policy_review or args.host != '127.0.0.1'):
        parser.error('--jp-test requires 127.0.0.1 without --policy-review')
    try:
        host = preview_host(args.host, args.test)
    except ValueError as error:
        parser.error(str(error))
    server = ThreadingHTTPServer((host, args.port), PreviewHandler)
    server.real_test = args.test
    server.jp_test = args.jp_test
    if not args.jp_test:
        server.jp_mail = JpMailPreview()
    server.policy_review = args.policy_review
    if args.jp_test:
        print(f'JP TEST (real email): http://{host}:{server.server_port}/jp/#preregister', flush=True)
    else:
        print(f'Preview: http://{host}:{server.server_port}/ (test={args.test})', flush=True)
    server.serve_forever()
