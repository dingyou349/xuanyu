"""Verify the public model catalogue using one disposable account, without AI calls."""
from __future__ import annotations

import http.client
import json
import re
import secrets
import subprocess
import uuid
HOST = 'api.xuanyu.app'
run = uuid.uuid4().hex
email = f'horosa-catalog-smoke-{run}@example.invalid'
password = secrets.token_urlsafe(24)
account_id: str | None = None


def call(method: str, path: str, body=None, token: str | None = None, local: bool = False):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    data = None if body is None else json.dumps(body).encode()
    if local:
        headers['X-Forwarded-For'] = f'198.19.{secrets.randbelow(256)}.{secrets.randbelow(254) + 1}'
    conn = http.client.HTTPConnection('127.0.0.1', 18091, timeout=30) if local else http.client.HTTPSConnection(HOST, timeout=30)
    try:
        conn.request(method, '/api/v1' + path, data, headers)
        response = conn.getresponse()
        return response.status, response.read(524289)
    finally:
        conn.close()


def require(condition: bool, label: str):
    if not condition:
        raise RuntimeError(label)
    print(label + ': OK', flush=True)


try:
    code, _ = call('GET', '/ai/status?includeModels=1')
    require(code == 401, f'catalogue requires authentication (HTTP {code})')
    code, payload = call('POST', '/auth/register', {'email': email, 'password': password, 'displayName': '合成测试'}, local=True)
    require(code == 200, f'synthetic registration (HTTP {code})')
    result = json.loads(payload)
    account_id = result['user']['id']
    require(isinstance(account_id, str) and bool(re.fullmatch(r'[0-9a-f-]{36}', account_id)), 'synthetic account identity')
    token = result['accessToken']
    code, payload = call('GET', '/ai/status?includeModels=1', token=token)
    require(code == 200 and len(payload) <= 524288, f'catalogue response (HTTP {code})')
    result = json.loads(payload)
    models = result.get('models')
    require(result.get('configured') is True and isinstance(models, list) and bool(models), 'configured permitted models')
    require(result.get('model') in models and all(isinstance(model, str) for model in models), 'default model available')
    print(f'available model count: {len(models)}', flush=True)
    code, _ = call('POST', '/ai/chat/stream', {'model': 'not-permitted-synthetic-model', 'messages': [{'role': 'user', 'content': 'test'}]}, token)
    require(code == 400, f'unknown model rejected before inference (HTTP {code})')
finally:
    if account_id and re.fullmatch(r'[0-9a-f-]{36}', account_id):
        predicate = f"id = '{account_id}' AND email = '{email}'"
        targets = f'SELECT id FROM accounts WHERE {predicate}'
        sql = f'''BEGIN;
            DELETE FROM ai_chat_conversations WHERE owner_id IN ({targets});
            DELETE FROM ai_chat_daily_usage WHERE owner_id IN ({targets});
            DELETE FROM sessions WHERE user_id IN ({targets});
            DELETE FROM accounts WHERE {predicate};
            COMMIT;'''
        result = subprocess.run(['docker', 'exec', '-i', 'horosa-cloud-database-1', 'psql', '-U', 'horosa', '-d', 'horosa', '-p', '18093', '-v', 'ON_ERROR_STOP=1', '-q'],
                                input=sql, text=True, capture_output=True)
        require(result.returncode == 0, 'synthetic account cleanup')
