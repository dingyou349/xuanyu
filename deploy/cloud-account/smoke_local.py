"""Exercise the loopback deployment using disposable synthetic accounts.

This sends ONE real request to the configured upstream model. It never prints
tokens, passwords, conversation text, or upstream bodies. It removes only
accounts created by this invocation; the real global model reservation remains.
"""
from __future__ import annotations

import http.client
import json
import re
import secrets
import subprocess
import sys
import uuid

HOST = "127.0.0.1"
PORT = 18091
RUN = uuid.uuid4().hex
PASSWORD = secrets.token_urlsafe(24)
ACCOUNTS: list[tuple[str, str]] = []


def request(method: str, path: str, body: object | None = None, token: str | None = None):
    conn = http.client.HTTPConnection(HOST, PORT, timeout=70)
    headers = {"Content-Type": "application/json", "X-Forwarded-For": "198.18.0.10"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = None if body is None else json.dumps(body, ensure_ascii=False).encode()
    try:
        conn.request(method, path, body=data, headers=headers)
        response = conn.getresponse()
        payload = response.read(1_048_577)
        if len(payload) > 1_048_576:
            raise RuntimeError(f"{path}: response too large")
        return response.status, payload
    finally:
        conn.close()


def require(condition: bool, label: str) -> None:
    if not condition:
        raise RuntimeError(label)
    print(f"{label}: OK", flush=True)


def register(index: int) -> str:
    email = f"horosa-smoke-{RUN}-{index}@example.invalid"
    status, body = request("POST", "/api/v1/auth/register", {"email": email, "password": PASSWORD, "displayName": "合成测试"})
    require(status == 200, f"register-{index} (HTTP {status})")
    result = json.loads(body)
    identifier = result["user"]["id"]
    require(isinstance(identifier, str) and bool(re.fullmatch(r"[0-9a-f-]{36}", identifier)), f"synthetic-identity-{index}")
    ACCOUNTS.append((identifier, email))
    return result["accessToken"]


def cleanup() -> None:
    if not ACCOUNTS:
        return
    # Both the UUID and randomly generated address must match a row before it
    # is eligible for deletion. No other account or global quota is touched.
    predicate = " OR ".join(f"(id = '{identifier}' AND email = '{email}')" for identifier, email in ACCOUNTS)
    target = f"SELECT id FROM accounts WHERE {predicate}"
    sql = f"""BEGIN;
    DELETE FROM ai_chat_conversations WHERE owner_id IN ({target});
    DELETE FROM ai_chat_daily_usage WHERE owner_id IN ({target});
    DELETE FROM sessions WHERE user_id IN ({target});
    DELETE FROM accounts WHERE {predicate};
    COMMIT;"""
    result = subprocess.run(["docker", "exec", "-i", "horosa-cloud-database-1", "psql", "-U", "horosa", "-d", "horosa",
                             "-p", "18093", "-v", "ON_ERROR_STOP=1", "-q"], input=sql, text=True, capture_output=True)
    if result.returncode != 0:
        raise RuntimeError("synthetic cleanup failed; preserve the account IDs for investigation")
    print("synthetic account cleanup: OK", flush=True)


def main() -> None:
    try:
        alice, bob = register(1), register(2)
        status, body = request("GET", "/api/v1/ai/status", token=alice)
        configured = json.loads(body) if status == 200 else {}
        require(status == 200 and configured.get("configured") is True and configured.get("model") == "gemini-3.8-flash-high",
                f"model configuration (HTTP {status})")
        conversation = {"id": "smoke", "title": "合成测试", "createdAt": 1, "updatedAt": 1, "messages": []}
        status, _ = request("POST", "/api/v1/ai/conversations/smoke", {"expectedRevision": 0, "session": conversation}, alice)
        require(status == 200, f"conversation save (HTTP {status})")
        status, body = request("GET", "/api/v1/ai/conversations", token=bob)
        require(status == 200 and json.loads(body) == [], f"account isolation (HTTP {status})")
        status, _ = request("POST", "/api/v1/ai/analyses", {}, alice)
        require(status == 404, f"legacy analysis blocked (HTTP {status})")
        status, body = request("POST", "/api/v1/ai/chat/stream",
                               {"messages": [{"role": "user", "content": "Please reply with OK."}]}, alice)
        saw_content = False
        for line in body.decode("utf8", "replace").splitlines():
            if not line.startswith("data:") or line[5:].strip() == "[DONE]":
                continue
            try:
                event = json.loads(line[5:].strip())
                delta = event.get("choices", [{}])[0].get("delta", {})
                saw_content = saw_content or any(isinstance(delta.get(key), str) and delta[key] for key in ("content", "reasoning", "reasoning_content"))
            except (TypeError, ValueError, IndexError):
                pass
        require(status == 200 and b"data: [DONE]" in body and bool(saw_content), f"real model stream (HTTP {status})")
    finally:
        cleanup()


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        # Errors contain fixed labels only, never server responses or credentials.
        print(f"Smoke test failed: {type(exc).__name__}: {exc}", file=sys.stderr)
        sys.exit(1)
