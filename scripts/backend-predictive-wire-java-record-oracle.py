"""Supplement the compiled Java predictive controller request recordings.

This reuses the current-source Java projection and original Python handler
recorder, focusing on JSON-encoded aspects, case folding and exact coordinates.
It writes a separate fixture and never starts a service.
"""
import argparse
import gzip
import hashlib
import importlib.util
import io
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RECORDER = ROOT / "scripts/backend-predictive-protocol-java-record-oracle.py"
OUTPUT = ROOT / "rust/horosa-service/test-data/backend-predictive-wire-java-original.json.gz"


def requests():
    base = {"date": "1990/01/01", "time": "12:00:00", "zone": "+08:00",
            "lat": "39n54", "lon": "116e24", "hsys": 1, "pdYears": 15}
    cases = [
        ("pd-aspects-array", "pd", {**base, "pdaspects": [0, 90]}),
        ("pd-aspects-json-empty", "pd", {**base, "pdaspects": "[]"}),
        ("pd-aspects-json-null", "pd", {**base, "pdaspects": "null"}),
        ("pd-aspects-json-numeric", "pd", {**base, "pdaspects": "[0,90]"}),
        ("pd-aspects-json-nonnumeric", "pd", {**base, "pdaspects": "[\"bad\"]"}),
        ("pd-aspects-json-invalid", "pd", {**base, "pdaspects": "not-json"}),
        ("pd-aspects-json-object", "pd", {**base, "pdaspects": "{}"}),
        ("pd-exact-decimal-coordinates", "pd", {**base, "lat": 39.9013, "lon": -160.65445,
                                                  "pdaspects": [0]}),
        ("pd-quantized-coordinates", "pd", {**base, "lat": "39n54", "lon": "160w39",
                                               "pdaspects": [0]}),
        ("zr-exact-decimal-coordinates", "zr", {**base, "lat": 39.9013,
                                                  "lon": -160.65445, "stopLevelIdx": 0}),
        ("zr-quantized-coordinates", "zr", {**base, "lat": "39n54",
                                               "lon": "160w39", "stopLevelIdx": 0}),
        ("pd-uppercase", "pd", {"DATE": "1990/01/01", "TIME": "12:00:00",
                                   "ZONE": "+08:00", "LAT": "39n54", "LON": "116e24",
                                   "HSYS": "1.9", "PDYEARS": 15, "PDASPECTS": [0],
                                   "PDPROJECTION": "ptolemy"}),
        ("zr-uppercase", "zr", {"DATE": "1990/01/01", "TIME": "12:00:00",
                                   "ZONE": "+08:00", "LAT": "39n54", "LON": "116e24",
                                   "HSYS": "1.9", "STARTSIGN": "Taurus", "STOPLEVELIDX": 0}),
        ("zr-null-level-is-absent", "zr", {**base, "startSign": "Taurus", "stopLevelIdx": None}),
        ("pd-unforwarded-adjacent-values", "pd", {**base, "pdaspects": [0],
             "options": {"pdYears": 1}, "gpsLat": 91, "latitude": -89,
             "unknownSetting": 123, "pdGeometry": "classic", "termsVariant": 1,
             "triplicity": "Ptolemaic", "zodiacal": "1"}),
    ]
    return cases


def main():
    spec = importlib.util.spec_from_file_location("predictive_java_protocol_recorder", RECORDER)
    recorder = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(recorder)
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference", type=Path, default=recorder.REFERENCE)
    parser.add_argument("--swiss-path", type=Path, default=recorder.SWISS)
    parser.add_argument("--jars", type=Path, default=recorder.JARS)
    parser.add_argument("--jdk-bin", type=Path)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    if args.output.exists():
        raise FileExistsError(f"Refusing to overwrite source recording: {args.output}")
    recorder.requests = requests
    data = recorder.record(args.reference, args.swiss_path, args.jars, args.jdk_bin)
    data["source"] += "; supplemental wire values"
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
