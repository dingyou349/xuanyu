"""Check the public anonymous boundary without making a model request."""
import json
import urllib.error
import urllib.request

body = json.dumps({
    "messages": [{"role": "user", "content": "synthetic boundary test"}],
    "trial": {"device": "A" * 43, "token": "invalid-synthetic-token"},
}).encode("utf-8")
request = urllib.request.Request(
    "https://api.xuanyu.app/api/v1/ai/chat/stream", data=body,
    headers={"Content-Type": "application/json", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"}, method="POST",
)
try:
    urllib.request.urlopen(request, timeout=15)
except urllib.error.HTTPError as error:
    raw = error.read(4096)
    try:
        payload = json.loads(raw)
    except (ValueError, UnicodeDecodeError):
        raise SystemExit(f"public edge returned non-JSON HTTP {error.code} ({error.headers.get('content-type', 'unknown')}): {raw[:300].decode('utf-8', 'replace')}")
    if error.code == 403 and payload.get("code") == "AI_TRIAL_VERIFICATION_FAILED":
        print("public endpoint rejected invalid verification")
    else:
        raise SystemExit("unexpected public response: " + str(error.code))
else:
    raise SystemExit("invalid verification was not rejected")
