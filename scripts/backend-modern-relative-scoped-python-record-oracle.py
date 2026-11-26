"""Record source Python relative charts exercising request-scoped settings.

This supplements, and never replaces, the 34-case unmodified handler fixture.
The imported recorder invokes the actual Python handler and swaps only the
CherryPy transport. Run under the main agent's serial source-computation queue.
"""
import argparse
import gzip
import hashlib
import importlib.util
import io
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
BASE_RECORDER = ROOT / "scripts/backend-modern-relative-record-oracle.py"
OUTPUT = ROOT / "rust/horosa-contract/test-data/backend-modern-relative-scoped-python-original.json.gz"


def scoped_cases():
    inner = {"date": "1990/01/01", "time": "12:15:31", "zone": "+08:00",
             "lat": "39n54", "lon": "116e24", "name": "Person A"}
    outer = {"date": "2000/08/12", "time": "06:30:47", "zone": "-05:30",
             "lat": "40n42", "lon": "74w00", "name": "Person B"}
    pair = {"inner": inner, "outer": outer}
    row_day = [["saturn", 6], ["mars", 6], ["venus", 8], ["mercury", 5], ["jupiter", 5]]
    row_night = [["jupiter", 5], ["mercury", 5], ["venus", 8], ["mars", 6], ["saturn", 6]]
    return [
        ("time-space-default-before", {**pair, "relative": 3}, False),
        ("comparison-whole-sign", {**pair, "relative": 0, "orbSystem": "wholeSign"}, False),
        ("composite-whole-sign", {**pair, "relative": 1, "orbSystem": "wholeSign"}, False),
        ("synastry-whole-sign", {**pair, "relative": 2, "orbSystem": "wholeSign"}, False),
        ("time-space-whole-sign", {**pair, "relative": 3, "orbSystem": "wholeSign"}, False),
        ("marks-whole-sign", {**pair, "relative": 4, "orbSystem": "wholeSign"}, False),
        ("time-space-by-aspect-bonus", {**pair, "relative": 3, "orbSystem": "byAspect",
                                         "luminaryOrbBonus": 30}, False),
        ("time-space-custom-terms", {**pair, "relative": 3, "termsVariant": 4,
                                     "customTermsDay": [row_day] * 12,
                                     "customTermsNight": [row_night] * 12}, False),
        ("time-space-dignity-scores", {**pair, "relative": 3, "dignityDebilities": 0}, False),
        ("time-space-lots-reversal", {**pair, "relative": 3, "lotsDocReverse": 1}, False),
        ("time-space-node-exaltation", {**pair, "relative": 3, "nodeExaltation": 1}, False),
        ("time-space-trip-house", {**pair, "relative": 3, "triplicity": "Ptolemaic",
                                    "houseCuspAdvance": 0, "hsys": 3}, False),
        ("time-space-root-extra-aspects", {**pair, "relative": 3, "aspectIncludeCusps": 1,
                                           "aspectIncludeLots": 1, "aspectIncludeMidpoints": 1}, False),
        ("synastry-root-extra-aspects", {**pair, "relative": 2, "aspectIncludeCusps": 1,
                                        "aspectIncludeLots": 1, "aspectIncludeMidpoints": 1}, False),
        ("time-space-side-policy-no-root", {"inner": {**inner, "orbSystem": "byAspect"},
                                           "outer": {**outer, "orbSystem": "wholeSign"}, "relative": 3}, False),
        ("time-space-root-policy-overrides-side", {"inner": {**inner, "orbSystem": "byAspect"},
                                                   "outer": {**outer, "orbSystem": "perObject"},
                                                   "relative": 3, "orbSystem": "wholeSign"}, False),
        ("time-space-default-after", {**pair, "relative": 3}, False),
    ]


def main():
    spec = importlib.util.spec_from_file_location("modern_relative_recorder", BASE_RECORDER)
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
    recorder.cases = scoped_cases
    result = recorder.record(reference, args.site.resolve())
    paths = ["astropy/astrostudy/perchart_parts/timing.py", "flatlib-ctrad2/flatlib/aspects.py",
             "flatlib-ctrad2/flatlib/tools/arabicparts.py", "flatlib-ctrad2/flatlib/dignities/essential.py",
             "flatlib-ctrad2/flatlib/dignities/tables.py"]
    result["sourceSha256"].update({path: recorder.digest(reference / path) for path in paths})
    result["recorderSha256"] = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
    result["baseRecorderSha256"] = hashlib.sha256(BASE_RECORDER.read_bytes()).hexdigest()
    with output.open("xb") as raw:
        with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as packed:
            with io.TextIOWrapper(packed, encoding="utf-8", newline="\n") as stream:
                json.dump(result, stream, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
                stream.write("\n")
    print(f"Recorded {len(result['cases'])} complete scoped Python cases to {output}")


if __name__ == "__main__":
    main()
