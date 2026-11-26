"""Exercise an authenticated model-status request without model inference."""
import http.client
import json
import re
import secrets
import subprocess
import uuid

email = f"horosa-trial-check-{uuid.uuid4().hex}@example.invalid"
account_id = None


def request(method, path, payload=None, token=None):
    headers = {"Content-Type": "application/json", "X-Forwarded-For": f"198.19.{secrets.randbelow(256)}.{secrets.randbelow(254) + 1}"}
    if token:
        headers["Authorization"] = "Bearer " + token
    conn = http.client.HTTPConnection("127.0.0.1", 18091, timeout=30)
    try:
        conn.request(method, path, None if payload is None else json.dumps(payload), headers)
        response = conn.getresponse()
        return response.status, json.loads(response.read(524288))
    finally:
        conn.close()


try:
    status, registered = request("POST", "/api/v1/auth/register", {
        "email": email, "password": secrets.token_urlsafe(24), "displayName": "合成测试"})
    if status != 200:
        raise RuntimeError("synthetic registration failed")
    account_id = registered["user"]["id"]
    if not re.fullmatch(r"[0-9a-f-]{36}", account_id):
        raise RuntimeError("invalid synthetic account id")
    status, model = request("GET", "/api/v1/ai/status?includeModels=1", token=registered["accessToken"])
    if status != 200 or not model.get("configured") or model.get("model") not in model.get("models", []):
        raise RuntimeError("authenticated model status failed")
    status, denied = request("POST", "/api/v1/ai/chat/stream", {
        "messages": [{"role": "user", "content": "synthetic test"}], "model": "not-permitted-synthetic-model"}, registered["accessToken"])
    if status != 400 or denied.get("code") != "AI_MODEL_NOT_ALLOWED":
        raise RuntimeError("authenticated model boundary failed")
    print("authenticated registration, model catalogue and selection boundary passed")
finally:
    if account_id and re.fullmatch(r"[0-9a-f-]{36}", account_id):
        predicate = f"id = '{account_id}' AND email = '{email}'"
        targets = f"SELECT id FROM accounts WHERE {predicate}"
        sql = f"BEGIN; DELETE FROM ai_chat_conversations WHERE owner_id IN ({targets}); DELETE FROM ai_chat_daily_usage WHERE owner_id IN ({targets}); DELETE FROM sessions WHERE user_id IN ({targets}); DELETE FROM accounts WHERE {predicate}; COMMIT;"
        result = subprocess.run(["docker", "exec", "-i", "horosa-cloud-database-1", "psql", "-U", "horosa", "-d", "horosa", "-p", "18093", "-v", "ON_ERROR_STOP=1", "-q"], input=sql, text=True, capture_output=True)
        if result.returncode:
            raise RuntimeError("synthetic account cleanup failed")
        print("synthetic account removed")
