"""Verify public Cloudflare routing with disposable accounts.

Run on the server. Consumes two registration attempts and one real AI request.
Never prints credentials, account contents, source IPs, or model output.
"""
from __future__ import annotations

import hashlib
import hmac
import http.client
import ipaddress
import json
import re
import secrets
import subprocess
import sys
import time
import uuid
from pathlib import Path

HOST = 'api.xuanyu.app'
RUN = uuid.uuid4().hex
PASSWORD = secrets.token_urlsafe(24)
ACCOUNTS: list[tuple[str, str]] = []
FAKE_IPS = ['198.18.201.117', '198.18.201.118', '198.18.202.117', '198.18.202.118']


def request(method: str, path: str, body=None, token=None, headers=None):
    conn = http.client.HTTPSConnection(HOST, timeout=70)
    request_headers = {'Content-Type': 'application/json', **(headers or {})}
    if token:
        request_headers['Authorization'] = 'Bearer ' + token
    try:
        conn.request(method, path, None if body is None else json.dumps(body).encode(), request_headers)
        response = conn.getresponse()
        data = response.read(1048577)
        if len(data) > 1048576:
            raise RuntimeError('Response exceeded test size limit')
        return response.status, {key.lower(): value for key, value in response.getheaders()}, data
    finally:
        conn.close()


def require(condition: bool, label: str):
    if not condition:
        raise RuntimeError(label)
    print(label + ': OK', flush=True)


def stream(token: str):
    conn = http.client.HTTPSConnection(HOST, timeout=70)
    first = None
    events = 0
    total = 0
    done = False
    try:
        body = json.dumps({'messages': [{'role': 'user', 'content': 'Count from 1 to 50, one number per line.'}]}).encode()
        conn.request('POST', '/api/v1/ai/chat/stream', body,
                     {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token})
        response = conn.getresponse()
        headers = {key.lower(): value for key, value in response.getheaders()}
        while True:
            line = response.readline(1048577)
            total += len(line)
            if total > 1048576:
                raise RuntimeError('Stream exceeded test size limit')
            if not line:
                break
            if not line.startswith(b'data:'):
                continue
            value = line[5:].strip()
            if value == b'[DONE]':
                done = True
                break
            try:
                event = json.loads(value)
                delta = event.get('choices', [{}])[0].get('delta', {})
                if any(isinstance(delta.get(key), str) and delta[key] for key in ('content', 'reasoning', 'reasoning_content')):
                    events += 1
                    if first is None:
                        first = time.monotonic()
            except (TypeError, ValueError, IndexError):
                pass
        elapsed = 0 if first is None else time.monotonic() - first
        require(response.status == 200 and done and events >= 2 and elapsed >= 0.1
                and 'no-store' in headers.get('cache-control', ''),
                f'progressive public model stream (HTTP {response.status}, {events} content events)')
    finally:
        conn.close()


def sql(command: str) -> str:
    result = subprocess.run(['docker', 'exec', '-i', 'horosa-cloud-database-1', 'psql', '-U', 'horosa',
                             '-d', 'horosa', '-p', '18093', '-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1'],
                            input=command, text=True, capture_output=True, check=True)
    return result.stdout.strip()


def bucket_counts(ips):
    key = Path('/opt/horosa/secrets/jwt').read_bytes().removesuffix(b'\n').removesuffix(b'\r')
    digests = [hmac.new(key, b'register-ip\0' + address.encode(), hashlib.sha256).hexdigest() for address in ips]
    query = 'SELECT COALESCE(sum(attempts),0) FROM auth_rate_usage WHERE scope=\'register-ip\' AND bucket=floor(extract(epoch from CURRENT_TIMESTAMP)/86400)::bigint AND subject IN (' + ','.join("'" + digest + "'" for digest in digests) + ');'
    return int(sql(query))


def register(index: int):
    email = f'horosa-public-smoke-{RUN}-{index}@example.invalid'
    status, _, data = request('POST', '/api/v1/auth/register',
                              {'email': email, 'password': PASSWORD, 'displayName': '合成测试'},
                              headers={'X-Forwarded-For': FAKE_IPS[index + 1]})
    require(status == 200, f'register-{index} (HTTP {status})')
    result = json.loads(data)
    identifier = result['user']['id']
    require(isinstance(identifier, str) and bool(re.fullmatch(r'[0-9a-f-]{36}', identifier)), 'synthetic identity')
    ACCOUNTS.append((identifier, email))
    return email, result['accessToken']


def cleanup():
    if not ACCOUNTS:
        return
    predicate = ' OR '.join(f"(id = '{identifier}' AND email = '{email}')" for identifier, email in ACCOUNTS)
    targets = f'SELECT id FROM accounts WHERE {predicate}'
    sql(f'''BEGIN;
        DELETE FROM ai_chat_conversations WHERE owner_id IN ({targets});
        DELETE FROM ai_chat_daily_usage WHERE owner_id IN ({targets});
        DELETE FROM sessions WHERE user_id IN ({targets});
        DELETE FROM accounts WHERE {predicate};
        COMMIT;''')
    print('synthetic account cleanup: OK', flush=True)


def main():
    try:
        status, headers, body = request('GET', '/cdn-cgi/trace')
        trace = dict(line.split('=', 1) for line in body.decode().splitlines() if '=' in line)
        source_ip = str(ipaddress.ip_address(trace.get('ip', '')))
        require(status == 200, 'Cloudflare trace')
        status, _, _ = request('GET', '/api/v1/health', headers={'CF-Connecting-IP': FAKE_IPS[0]})
        require(status == 403, 'forged Cloudflare client IP rejected at edge')
        real_before = bucket_counts([source_ip])
        fake_before = bucket_counts(FAKE_IPS)
        alice_email, alice = register(1)
        _, bob = register(2)
        require(bucket_counts([source_ip]) - real_before == 2 and bucket_counts(FAKE_IPS) == fake_before,
                'client IP preserved and forged forwarding headers ignored')
        status, _, data = request('POST', '/api/v1/auth/login', {'email': alice_email, 'password': PASSWORD})
        require(status == 200 and bool(json.loads(data).get('accessToken')), f'login (HTTP {status})')
        status, _, data = request('GET', '/api/v1/ai/status', token=alice)
        settings = json.loads(data) if status == 200 else {}
        require(status == 200 and settings.get('configured') is True and settings.get('model') == 'gemini-3.8-flash-high',
                f'model configuration (HTTP {status})')
        record = {'id': 'public-smoke', 'title': '合成测试', 'createdAt': 1, 'updatedAt': 1, 'messages': []}
        status, _, _ = request('POST', '/api/v1/ai/conversations/public-smoke', {'expectedRevision': 0, 'session': record}, alice)
        require(status == 200, f'conversation save (HTTP {status})')
        status, _, data = request('GET', '/api/v1/ai/conversations', token=bob)
        require(status == 200 and json.loads(data) == [], f'account isolation (HTTP {status})')
        status, _, _ = request('POST', '/api/v1/ai/analyses', {}, alice)
        require(status == 404, f'legacy analysis blocked (HTTP {status})')
        status, allowed, _ = request('OPTIONS', '/api/v1/ai/conversations', headers={'Origin': 'https://xuanyu.app', 'Access-Control-Request-Method': 'GET'})
        require(status in (200, 204) and allowed.get('access-control-allow-origin') == 'https://xuanyu.app', 'allowed CORS origin')
        _, denied, _ = request('OPTIONS', '/api/v1/ai/conversations', headers={'Origin': 'https://untrusted.example', 'Access-Control-Request-Method': 'GET'})
        require(not denied.get('access-control-allow-origin'), 'untrusted CORS origin denied')
        stream(alice)
    finally:
        cleanup()


if __name__ == '__main__':
    try:
        main()
    except Exception as exc:
        print(f'Public smoke test failed: {type(exc).__name__}: {exc}', file=sys.stderr)
        sys.exit(1)
