"""Preview; explicit --test --host RFC1918-address allows phone testing on the same LAN."""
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
    f'/{doc}/{lang}/{suffix}': f'{doc}/{lang}/index.html'
    for doc in ('user-agreement', 'privacy-policy')
    for lang in ('ja', 'en')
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
        return self.server.jp_mail.handle(self.path.removeprefix(JP_MAIL), data)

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
        # The Japanese app campaign is static. Do not expose product/waitlist pages here.
        campaign = '/'.join(parts) in {
            'jp', 'jp/index.html', 'jp/styles.css', 'jp/creator.css', 'jp/site.js',
            'jp/registration.js', 'jp/registration.css', 'jp/assets/brand-logo.png', 'jp/who-i-love'
        } or (len(parts) == 3 and parts[:2] == ['jp', 'who-i-love'] and
              parts[2] in {'index.html', 'app.js', 'model.js', 'poster.js', 'style.css'})
        if any(part.startswith('.') for part in parts) or (parts[0] and parts[0] not in PUBLIC_ROOTS and not campaign):
            self.send_error(404); return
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
    parser.add_argument('--test', action='store_true', help='Enable real SMS and reservation writes to fixed TEST API')
    parser.add_argument('--policy-review', action='store_true', help='Show draft overseas policies at the app URLs')
    args = parser.parse_args()
    try:
        host = preview_host(args.host, args.test)
    except ValueError as error:
        parser.error(str(error))
    server = ThreadingHTTPServer((host, args.port), PreviewHandler)
    server.real_test = args.test
    server.jp_mail = JpMailPreview()
    server.policy_review = args.policy_review
    print(f'Preview: http://{host}:{server.server_port}/ (test={args.test})', flush=True)
    server.serve_forever()
