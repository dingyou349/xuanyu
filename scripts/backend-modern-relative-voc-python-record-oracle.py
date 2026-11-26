"""Record real Python Modern.relative responses for the six Moon VOC modes.

These are additional synthetic source cases; existing recordings are never
overwritten. Run only in the main agent's serial reference-computation queue.
"""
import argparse
import gzip
import hashlib
import importlib.util
import io
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "scripts/backend-modern-relative-record-oracle.py"
OUTPUT = ROOT / "rust/horosa-contract/test-data/backend-modern-relative-voc-python-original.json.gz"


def cases():
    # Source tests/test_voc_modes_geometry.py: lilly=False, by_orb=True,
    # by_sign_orb=True, while geometric by_sign_perfect/kenodromia are False.
    vec = {"date": "1990/01/22", "time": "01:00:00", "zone": "+08:00",
           "lat": "31n14", "lon": "121e28"}
    other = {"date": "2003/11/08", "time": "21:15:00", "zone": "+08:00",
             "lat": "31n13", "lon": "121e28"}
    pair = {"inner": vec, "outer": vec, "relative": 3, "hsys": 1}
    requests = [("geometry-default", pair, None)]
    for mode in ("lilly", "classic", "backend", "exempt4", "by_orb",
                 "by_sign_orb", "by_sign_perfect", "kenodromia", "invalid-mode"):
        requests.append((f"geometry-{mode}", {**pair, "vocMode": mode}, None))
    for mode in ("by_orb", "by_sign_orb", "by_sign_perfect", "kenodromia"):
        requests.append((f"geometry-{mode}-outer", {**pair, "vocMode": mode,
                                                        "vocIncludeOuter": True}, None))
    requests.extend([
        ("comparison-by-sign-orb", {"inner": vec, "outer": other, "relative": 0,
                                    "vocMode": "by_sign_orb"}, None),
        ("synastry-by-sign-orb", {"inner": vec, "outer": other, "relative": 2,
                                  "vocMode": "by_sign_orb"}, None),
        ("marks-kenodromia-outer", {"inner": vec, "outer": other, "relative": 4,
                                    "vocMode": "kenodromia", "vocIncludeOuter": 1}, None),
    ])
    return requests


def main():
    spec = importlib.util.spec_from_file_location("modern_relative_recorder", BASE)
    recorder = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(recorder)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference", type=Path, default=recorder.REFERENCE)
    parser.add_argument("--site", type=Path, default=recorder.SITE)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    reference, output = args.reference.resolve(), args.output.resolve()
    if not output.is_relative_to(ROOT.resolve()) or output.is_relative_to(reference):
        raise SystemExit("Output must be inside this workspace and outside the reference")
    if output.exists():
        raise SystemExit(f"Output already exists; choose a new output: {output}")
    recorder.cases = cases
    result = recorder.record(reference, args.site.resolve())
    paths = ["flatlib-ctrad2/flatlib/tools/chartdynamics.py",
             "flatlib-ctrad2/flatlib/aspects.py", "astropy/astrostudy/perchart_parts/planets.py"]
    result["sourceSha256"].update({path: recorder.digest(reference / path) for path in paths})
    result["recorderSha256"] = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
    result["baseRecorderSha256"] = hashlib.sha256(BASE.read_bytes()).hexdigest()
    with output.open("xb") as raw:
        with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as packed:
            with io.TextIOWrapper(packed, encoding="utf-8", newline="\n") as stream:
                json.dump(result, stream, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
                stream.write("\n")
    print(f"Recorded {len(result['cases'])} VOC Python cases to {output}")


if __name__ == "__main__":
    main()
