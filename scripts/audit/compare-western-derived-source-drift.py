"""Compare archived source expectations with newly captured source values.

This read-only diagnostic cannot decide whether native code is correct; it
shows reference changes at the historical inputs and original assertion
tolerances. It does not rewrite either fixture. All mismatches are counted and
the first few per case are retained for review.
"""
import argparse
import gzip
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def load_recorder():
    path = Path(__file__).with_name("record-western-derived-current-source.py")
    spec = importlib.util.spec_from_file_location("western_derived_recorder", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


PROJECTION_KEYS = {
    "aux": ("objects", "houses"),
    "reinit": ("objects", "lots", "positions", "surround", "guoStarSect"),
    "su28": ("expected",), "guo74": ("expected",), "nakshatra": ("expected",),
    "status": ("chartDay", "objects"),
    "aspects": ("expected", "expectedSu", "expectedObjectHouses", "expectedHouses", "expectedAntiscias"),
    "degrees": ("objects",), "dignity": ("objects",), "polar": ("fields",),
    "relations": ("objects", "fields"), "su28-fields": ("fields",),
}
MISSING = object()


def compare(old, current, path, tolerance, samples, state, keyed=False, group=None):
    def mismatch(message):
        state["count"] += 1
        if len(samples) < 5:
            samples.append(message)

    if old is MISSING and current is MISSING:
        return
    if old is MISSING or current is MISSING:
        mismatch(f"{path}: {'missing from old' if old is MISSING else 'missing from current'}")
    elif isinstance(old, bool) or isinstance(current, bool):
        if type(old) is not type(current) or old != current:
            mismatch(f"{path}: old={old!r}, current={current!r}")
    elif isinstance(old, (int, float)) and isinstance(current, (int, float)):
        # The su28 suite asserts signsRA and signsRaDoubingSu28 exactly,
        # although its stars use 0.0003; Guo74 declinations are exact.
        exact = (tolerance == 0 or
                 group == "su28" and path.startswith(("expected.signsRA[", "expected.signsRaDoubingSu28[")) or
                 group == "guo74" and path.startswith("expected.signsRA[") and path.endswith(".decl"))
        if (old != current if exact else abs(old - current) >= tolerance):
            mismatch(f"{path}: old={old!r}, current={current!r}")
    elif isinstance(old, dict) and isinstance(current, dict):
        for key in sorted(old.keys() | current.keys()):
            compare(old.get(key, MISSING), current.get(key, MISSING), f"{path}.{key}", tolerance, samples, state, group=group)
    elif isinstance(old, list) and isinstance(current, list):
        if len(old) != len(current):
            mismatch(f"{path}: old length={len(old)}, current length={len(current)}")
        # The existing object/lots/position assertions locate IDs instead of
        # requiring their order. Arrays of complete stars and nested tables
        # preserve the original test's ordering requirement.
        if keyed and all(isinstance(x, dict) and isinstance(x.get("id"), str) for x in old + current):
            old_ids = [x["id"] for x in old]
            current_ids = [x["id"] for x in current]
            if len(set(old_ids)) != len(old_ids) or len(set(current_ids)) != len(current_ids):
                mismatch(f"{path}: duplicate object IDs prevent keyed comparison")
                return
            a, b = {x["id"]: x for x in old}, {x["id"]: x for x in current}
            for item_id in sorted(a.keys() | b.keys()):
                compare(a.get(item_id, MISSING), b.get(item_id, MISSING), f"{path}[{item_id}]", tolerance, samples, state, group=group)
        else:
            for index, (a, b) in enumerate(zip(old, current)):
                compare(a, b, f"{path}[{index}]", tolerance, samples, state, group=group)
    elif type(old) is not type(current) or old != current:
        mismatch(f"{path}: old={old!r}, current={current!r}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True, help="compact current-source fixture")
    parser.add_argument("--output", type=Path, required=True, help="new JSON diagnostics file")
    args = parser.parse_args()
    output = args.output.resolve()
    if not output.is_relative_to(ROOT.resolve()) or output.exists():
        raise SystemExit("diagnostic output must be new and inside this workspace")
    recorder = load_recorder()
    _, fixture_hashes = recorder.manifest(recorder.GROUPS)
    with gzip.open(args.input, "rt", encoding="utf-8") as stream:
        fixture = json.load(stream)
    if fixture["referenceHead"] != recorder.REFERENCE_HEAD or fixture["historicalFixtureSha256"] != fixture_hashes:
        raise SystemExit("source provenance or historical fixture hashes disagree")
    report = {"referenceHead": fixture["referenceHead"], "recordingSha256": fixture["recordingSha256"],
              "scope": "old source expectation versus current source, not a comparison to native",
              "groups": {}}
    for group, keys in PROJECTION_KEYS.items():
        filename, expected_count, _ = recorder.FIXTURES[group]
        old = json.loads((recorder.DATA / filename).read_text(encoding="utf-8"))["cases"]
        current = fixture["groups"][group]
        if len(old) != expected_count or len(current) != expected_count:
            raise SystemExit(f"{group}: case count differs")
        results = []
        for index, (before, after) in enumerate(zip(old, current)):
            old_request = before.get("request", before.get("params"))
            old_method = before.get("method", before.get("kind"))
            if after["index"] != index or after["id"] != before["id"] or after["method"] != old_method or after["request"] != old_request:
                raise SystemExit(f"{group}/{index}: original input identity differs")
            samples, state = [], {"count": 0}
            for key in keys:
                keyed = key in ("objects", "houses", "lots", "positions")
                compare(before.get(key, MISSING), after.get(key, MISSING), key,
                        0 if group == "nakshatra" else 0.0003, samples, state, keyed=keyed, group=group)
            if group == "su28" and before["id"] in ("mode-0-local-new-year", "mode-0-bce-new-year",
                                                       "mode-6-local-new-year-precession", "mode-6-bce-new-year-precession"):
                name = "鬼" if before["id"].startswith("mode-0") else "角"
                old_star = next(star for star in before["expected"]["stars"] if star["name"] == name)
                new_star = next(star for star in after["expected"]["stars"] if star["name"] == name)
                compare(old_star["ra"], new_star["ra"], f"correction[{name}].ra", 0.000001, samples, state)
            if state["count"]:
                results.append({"id": before["id"], "index": index,
                                "differences": state["count"], "firstDifferences": samples})
        report["groups"][group] = {"cases": expected_count, "changedCases": len(results), "changed": results}
    score = fixture["groups"]["score"][0]["expected"]
    inline = {case["method"]: case["expected"] for case in fixture["groups"]["inline"]}
    report["inline"] = {"relativeScore": score["score"],
                        "harmonicParallelCount": len(inline["harmonic"]["chart"]["declParallel"]["parallel"]),
                        "draconicParallelCount": len(inline["draconic"]["chart"]["declParallel"]["parallel"])}
    with output.open("x", encoding="utf-8", newline="\n") as stream:
        json.dump(report, stream, ensure_ascii=False, indent=2, allow_nan=False)
        stream.write("\n")
    for group, result in report["groups"].items():
        print(f"{group}: {result['changedCases']}/{result['cases']} old cases changed")
    print(json.dumps(report["inline"], ensure_ascii=False))
    print(f"diagnostics: {output}")


if __name__ == "__main__":
    main()
