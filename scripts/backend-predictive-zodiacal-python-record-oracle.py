"""Supplement the PD/TD/ZR protocol fixture with PerChart zodiacal coercion.

Uses the exact same original-handler recorder and transport shims as the AD
fixture, but writes a separate non-overwriting file. No local service starts.
"""
import argparse
import gzip
import hashlib
import importlib.util
import io
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RECORDER = ROOT / "scripts/backend-predictive-protocol-python-record-oracle.py"
OUTPUT = ROOT / "rust/horosa-service/test-data/backend-predictive-zodiacal-python-original.json.gz"


def requests():
    base = {"date": "1990/01/01", "time": "12:00:00", "zone": "+08:00",
            "lat": "39n54", "lon": "116e24", "hsys": 1,
            "pdaspects": [0], "siderealAyanamsa": "lahiri"}
    cases = []
    variants = [("numeric-one", 1), ("float-one", 1.0), ("bool-true", True),
                ("string-one", "1"), ("lowercase-sidereal", "sidereal"),
                ("exact-sidereal", "Sidereal"), ("unknown", "bad"), ("null", None)]
    for method, extra in [("pd", {"pdYears": 3}), ("td", {}),
                          ("zr", {"stopLevelIdx": 0})]:
        cases.append((f"{method}-zodiacal-default", method, {**base, **extra}, False))
        for name, value in variants:
            cases.append((f"{method}-zodiacal-{name}", method,
                          {**base, **extra, "zodiacal": value}, False))
    return cases


def main():
    spec = importlib.util.spec_from_file_location("predictive_protocol_recorder", RECORDER)
    recorder = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(recorder)
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference", type=Path, default=recorder.REFERENCE)
    parser.add_argument("--swiss-path", type=Path, default=recorder.SWISS)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    if args.output.exists():
        raise FileExistsError(f"Refusing to overwrite source recording: {args.output}")
    recorder.requests = requests
    data = recorder.record(args.reference, args.swiss_path)
    data["source"] += "; supplemental zodiacal values"
    data["recorderSha256"] = {
        path.name: hashlib.sha256(path.read_bytes()).hexdigest()
        for path in [RECORDER, Path(__file__).resolve()]
    }
    with args.output.open("xb") as raw:
        with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as packed:
            with io.TextIOWrapper(packed, encoding="utf-8", newline="\n") as out:
                json.dump(data, out, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
                out.write("\n")
    print(f"Recorded {len(data['cases'])} cases to {args.output}")


if __name__ == "__main__":
    main()
