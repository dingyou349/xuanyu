"""Record flat /qimen/pan requests against an already running reference.

Every request is synthetic and read-only; responses preserve the raw JSON text.
This invokes the reference calculation many times, so coordinate scheduling
with other tasks using that shared service before running it.
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import os
from pathlib import Path
import time
import urllib.request

ROOT = Path(__file__).resolve().parent.parent
REFERENCE = Path(os.environ.get("HOROSA_REFERENCE_ROOT", ROOT.parent / "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c"))
BASE = os.environ.get("HOROSA_REFERENCE_PYTHON", "http://127.0.0.1:8899").rstrip("/")
OUTPUT = ROOT / "rust/horosa-contract/test-data/backend-qimen-reference-original.json.gz"
cases = []


def add(case_id, category, request):
    cases.append({"id": case_id, "category": category, "request": request})


base = {"year": 1990, "month": 1, "day": 1, "hour": 12, "minute": 0}
add("default-year-only", "defaults", {"year": 1990})
add("default-full", "defaults", dict(base))
for mode in ("year", "hour", "minute", "golden", "overall"):
    for school in ("转盘", "飞盘"):
        for method in (("chaibu", "zhirun") if mode == "hour" else ("zhirun",)):
            add(f"{mode}-{school}-{method}", "modes", {**base, "qimenMode": mode, "school": school, "qijuMethod": method})
for method in ("maoshan", "wurun"):
    for school in ("转盘", "飞盘"):
        add(f"hour-{school}-{method}", "methods", {**base, "qimenMode": "hour", "school": school, "qijuMethod": method})
for after in (0, 1):
    for late in (0, 1):
        add(f"late-zi-{after}-{late}", "switches", {**base, "hour": 23, "minute": 30, "after23NewDay": after, "lateZiHourUseNextDay": late})
add("late-zi-nonzero", "switches", {**base, "hour": 23, "minute": 30, "after23NewDay": -1, "lateZiHourUseNextDay": 2})
add("term-before", "dates", {"year": 2024, "month": 2, "day": 4, "hour": 16, "minute": 25})
add("term-on-minute", "dates", {"year": 2024, "month": 2, "day": 4, "hour": 16, "minute": 26})
add("historical-julian-leap", "dates", {"year": 1500, "month": 2, "day": 29, "hour": 10, "minute": 30})
add("historical-bce", "dates", {"year": -300, "month": 7, "day": 5, "hour": 10, "minute": 30})
add("option-numeric-maoshan", "arguments", {**base, "option": 3})
add("option-string-wurun", "arguments", {**base, "option": "4"})
add("option-invalid", "arguments", {**base, "option": 0})
add("method-precedes-option", "arguments", {**base, "option": 2, "qijuMethod": "chaibu"})
add("unknown-method-option", "arguments", {**base, "option": 3, "qijuMethod": "unknown"})
add("invalid-mode-default", "arguments", {**base, "qimenMode": "unknown", "school": "飛盤"})
add("string-numeric-and-trim", "arguments", {"year": " 1990 ", "month": "01", "day": "1", "hour": "12", "minute": "0", "qimenMode": " minute ", "school": " 飛盤 "})
add("unrelated-options-ignored", "arguments", {**base, "options": {"qimenMode": "year", "qijuMethod": "chaibu"}, "paiPanType": 0, "zone": "invalid", "lat": 91, "lon": 181})
add("display-values-preserved", "arguments", {**base, "date": "display date", "time": None, "realSunTime": 12, "jiedelta": {"x": 1}})
add("missing-year", "errors", {})
add("year-zero", "errors", {**base, "year": 0})
add("invalid-date", "errors", {**base, "year": 2024, "month": 2, "day": 30})
add("gregorian-gap", "errors", {**base, "year": 1582, "month": 10, "day": 10})
add("hour-below-range", "errors", {**base, "hour": -1})
add("hour-above-range", "errors", {**base, "hour": 24})
add("minute-above-range", "errors", {**base, "minute": 60})
add("missing-year-nonnumeric", "errors", {**base, "year": "bad"})

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--unicode", action="store_true", help="Record the Unicode integer cases separately")
if parser.parse_args().unicode:
    OUTPUT = OUTPUT.with_name("backend-qimen-reference-unicode.json.gz")
    late_zi = {**base, "hour": 23, "minute": 30}
    cases.clear()
    add("full-width-date", "unicode", {**late_zi, "year": "１９_９０", "month": "１", "day": "１"})
    add("full-width-clock", "unicode", {**late_zi, "hour": "２３", "minute": "３０"})
    add("mixed-scripts", "unicode", {**late_zi, "year": "١９𝟗0"})
    add("full-width-option", "unicode", {**late_zi, "option": "４"})
    add("full-width-boundary", "unicode", {**late_zi, "after23NewDay": "０", "lateZiHourUseNextDay": "０"})
    add("invalid-digit-category", "unicode", {**late_zi, "year": "¹⁹⁹⁰"})
    add("invalid-separator", "unicode", {**late_zi, "hour": "２__３"})

started = time.monotonic()
for item in cases:
    body = json.dumps(item["request"], ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    req = urllib.request.Request(f"{BASE}/qimen/pan", body, {"Content-Type": "application/json; charset=UTF-8"}, method="POST")
    with urllib.request.urlopen(req, timeout=120) as response:
        item["http"] = response.status
        item["responseJson"] = response.read().decode("utf-8")
    result = json.loads(item["responseJson"])
    if result.get("ResultCode") not in (0, -1) or "Result" not in result:
        raise RuntimeError(f"invalid reference response: {item['id']}")
    item["code"] = result["ResultCode"]
    print(f"{item['id']}: code={item['code']}, elapsed={time.monotonic() - started:.1f}s", flush=True)

sources = [
    "astropy/websrv/webqimensrv.py", "astropy/websrv/horosa_engine_common.py",
    "astropy/astrostudy/civil_calendar.py", "vendor/kinqimen/kinqimen.py",
    "vendor/kinqimen/jieqi.py", "vendor/kinqimen/config.py",
]
hashes = lambda root: {name: hashlib.sha256((root / name).read_bytes()).hexdigest() for name in sources}
runtime_root = os.environ.get("HOROSA_REFERENCE_RUNTIME_ROOT")
payload = {
    "source": "Running reference Python /qimen/pan, complete raw JSON responses",
    "reference": REFERENCE.name,
    "sourceHashes": hashes(REFERENCE),
    "runtimeSources": hashes(Path(runtime_root)) if runtime_root else {},
    "cases": cases,
}
encoded = (json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
with gzip.open(OUTPUT, "wb", compresslevel=9) as out:
    out.write(encoded)
print(f"Recorded {len(cases)} cases to {OUTPUT}", flush=True)
