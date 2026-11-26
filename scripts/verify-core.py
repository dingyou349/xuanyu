"""Compare the public adapter with signed requests to the pinned core.

Raw samples and short-lived test credentials stay in ignored .data/. Only
non-sensitive summaries are emitted to docs/verification/.
"""

import argparse
import hashlib
import json
import secrets
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path


OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))
PARAMS = {"date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
          "latitude": 39.9, "longitude": 116.4, "gender": "male", "hsys": 0, "zodiacal": 0}
LEGACY = {"date": PARAMS["date"], "time": PARAMS["time"], "zone": PARAMS["zone"],
          "lat": "39n54", "lon": "116e24", "gender": True, "hsys": 0, "zodiacal": 0, "ad": 1}
PATHS = {"astrology": "/chart", "bazi": "/bazi/direct", "ziwei": "/ziwei/birth"}


def request(url, payload=None, headers=None, timeout=90):
    data = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode() if payload is not None else None
    req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json", **(headers or {})})
    with OPENER.open(req, timeout=timeout) as response:
        return json.load(response)


def digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--workspace", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--api", help="Also compare the public API, e.g. http://127.0.0.1:8088")
    args = parser.parse_args()
    workspace = args.workspace.resolve()
    private = json.loads((workspace / ".data/core-private.json").read_text(encoding="utf-8-sig"))
    body = json.dumps(LEGACY, ensure_ascii=False, separators=(",", ":"))
    signature = hashlib.sha256((private["signatureKey"] + "1horosa1.0" + body).encode()).hexdigest()
    headers = {"ClientApp": "horosa", "ClientChannel": "1", "ClientVer": "1.0", "Signature": signature}
    auth = None
    if args.api:
        session = request(args.api + "/api/v1/auth/register", {
            "email": "verify-" + secrets.token_hex(5) + "@example.test",
            "password": secrets.token_urlsafe(20), "displayName": "接口验证"})
        auth = {"Authorization": "Bearer " + session["accessToken"]}
    report = {"checkedAt": datetime.now(timezone.utc).isoformat(), "coreFingerprint": private["fingerprint"],
              "sampleParams": PARAMS, "apiCompared": bool(args.api), "checks": []}
    samples = workspace / ".data/verification"
    samples.mkdir(parents=True, exist_ok=True)
    all_ok = True
    for kind, path in PATHS.items():
        item = {"kind": kind}
        started = time.monotonic()
        try:
            direct = request("http://127.0.0.1:19099" + path, LEGACY, headers)
            (samples / (kind + "-direct.json")).write_text(json.dumps(direct, ensure_ascii=False, indent=2), encoding="utf-8")
            result = direct.get("Result")
            item.update(resultCode=direct.get("ResultCode"), resultType=type(result).__name__,
                        keys=list(result)[:20] if isinstance(result, dict) else [], digest=digest(result))
            item["ok"] = str(direct.get("ResultCode")) == "0" and isinstance(result, dict) and bool(result)
            if auth and item["ok"]:
                calculated = request(args.api + "/api/v1/charts/calculate", {"kind": kind, "name": "固定样例", "params": PARAMS}, auth)
                (samples / (kind + "-api.json")).write_text(json.dumps(calculated, ensure_ascii=False, indent=2), encoding="utf-8")
                item["apiDigest"] = digest(calculated["result"])
                item["sameResult"] = item["digest"] == item["apiDigest"]
                item["sameVersion"] = calculated["coreVersion"] == private["fingerprint"]
                item["ok"] = item["sameResult"] and item["sameVersion"]
                saved = request(args.api + "/api/v1/charts", calculated, auth)
                item["saved"] = saved.get("id") is not None and saved["result"] == calculated["result"]
                item["ok"] = item["ok"] and item["saved"]
        except urllib.error.HTTPError as ex:
            item.update(ok=False, httpStatus=ex.code)
        except Exception as ex:
            item.update(ok=False, errorType=type(ex).__name__)
        item["seconds"] = round(time.monotonic() - started, 3)
        report["checks"].append(item)
        all_ok = all_ok and item["ok"]
        print(json.dumps(item, ensure_ascii=False))
    if auth:
        request(args.api + "/api/v1/auth/logout", {}, auth)
    output = workspace / "docs/verification"
    output.mkdir(parents=True, exist_ok=True)
    (output / "core-comparison.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    raise SystemExit(0 if all_ok else 1)


if __name__ == "__main__":
    main()
