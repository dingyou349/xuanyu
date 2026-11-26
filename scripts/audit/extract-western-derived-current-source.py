"""Build a compact, source-only fixture for existing Western derived suites.

The input is the complete gzip recording from
record-western-derived-current-source.py, never a Rust result. Every original
suite input and index is matched against the reviewed manifest, and a duplicate,
missing or changed case aborts extraction. The output retains every field used
by the existing assertions, including field presence, all selected rows and
their order. Full raw reference responses remain in the recording. The original
historical files are never overwritten.
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import importlib.util
import io
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RECORDER = Path(__file__).with_name("record-western-derived-current-source.py")


def load_recorder():
    spec = importlib.util.spec_from_file_location("western_derived_recorder", RECORDER)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def select(obj, keys):
    return {key: obj[key] for key in keys if key in obj}


STATUS = ("outOfBounds", "oobDelta", "oobMode", "meanSpeed", "movedir", "wholeSignHouse",
          "joy", "joyHouse", "ofSect", "phase", "phasisElong", "phasisEvent", "aboveHorizon",
          "hayyiz", "apogeeDir", "numberTrend", "lightTrend", "isViaCombust", "isViaRepression")
DEGREES = ("mansion", "degreeGender", "degreeQuality", "specialDegree", "monomoiria", "ninthPart", "darijan")
DIGNITY = ("ruleHouses", "exaltHouse", "score", "dignities", "selfDignity", "isPeregrining",
           "governSign", "governPlanets", "moonPhase")
STAR = ("id", "name", "ra", "decl", "lon", "lat", "sign", "signlon", "wuxing", "animal", "type")


def project(group, method, response):
    if group in ("score", "inline"):
        # These tests hard-code a variety of nested values. Keep the complete
        # source response, so no original assertion needs to be reduced.
        return {"expected": response}
    wrapped = response if method in ("chart12", "chart13") else response["chart"]
    chart = wrapped["chart"]
    objects = chart["objects"]
    if group == "aux":
        fields = ("id", "lon", "sign", "signlon", "house", "size", "hsysDerived")
        return {key: [select(item, fields) for item in chart[key]] for key in ("objects", "houses")}
    if group == "reinit":
        result = {"objects": [select(obj, ("id", "lon", "house", "_orbOverride", "_orbScale")) for obj in objects],
                  "lots": [select(obj, ("id", "lon", "house")) for obj in wrapped["lots"]]}
        if method in ("chart12", "chart13"):
            result.update(select(wrapped, ("surround", "guoStarSect")))
        else:
            result["positions"] = response["positions"]
        return result
    if group in ("su28", "guo74"):
        common = {"displayCoord": chart["displayCoord"],
                  "stars": [select(star, STAR) for star in chart["fixedStarSu28"]],
                  "signsRA": chart["signsRA"], "signsRaDoubingSu28": chart["signsRaDoubingSu28"],
                  "objects": [{"id": obj["id"], "su28": obj.get("su28")} for obj in objects]}
        if group == "su28":
            common["adjust"] = [select(star, STAR) for star in chart["su28Adjust"]]
            common["virtual"] = [select(star, STAR) for star in chart["su28Virtual"]]
        else:
            common["su28Virtual"] = [select(star, STAR) for star in chart["su28Virtual"]]
        return {"expected": common}
    if group == "nakshatra":
        return {"expected": select(chart, ("zodiacal", "displayCoord", "nakshatras"))}
    if group in ("status", "degrees", "dignity"):
        keys = {"status": STATUS, "degrees": DEGREES, "dignity": DIGNITY}[group]
        result = {"objects": [select(obj, ("id",) + keys) for obj in objects]}
        if group == "status":
            result["chartDay"] = chart["isDiurnal"]
        return result
    if group == "aspects":
        return {"expected": wrapped["aspects"],
                "expectedSu": {obj["id"]: obj.get("su") for obj in objects},
                "expectedObjectHouses": {obj["id"]: obj.get("house") for obj in objects},
                "expectedHouses": [{"id": house["id"], "lon": house["lon"],
                                    "planets": house.get("planets"), "ruler": house.get("ruler"),
                                    "exalt": house.get("exalt")} for house in chart["houses"]],
                "expectedAntiscias": chart["antiscias"]}
    if group == "relations":
        return {"objects": [select(obj, ("id", "sunPos", "isVOC")) for obj in objects],
                "fields": select(wrapped, ("receptions", "mutuals", "declParallel", "surround"))}
    if group == "polar":
        return {"fields": select(chart, ("siderealAyanamsa", "beidou", "beiji", "fixedStars"))}
    if group == "su28-fields":
        return {"fields": select(chart, ("fixedStarSu28", "su28Adjust", "su28Virtual"))}
    raise ValueError(f"unknown group: {group}")


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    output = args.output.resolve()
    if not output.is_relative_to(ROOT.resolve()) or output.exists():
        raise SystemExit("Output must be new and inside this workspace")
    recorder = load_recorder()
    tasks, fixture_hashes = recorder.manifest(recorder.GROUPS)
    recording_hash = digest(args.input)
    with gzip.open(args.input, "rt", encoding="utf-8") as stream:
        recording = json.load(stream)
    if digest(args.input) != recording_hash:
        raise SystemExit("recording changed while it was being read")
    metadata = recording["metadata"]
    if (metadata["referenceHead"] != recorder.REFERENCE_HEAD or
        metadata["recorderSha256"] != digest(RECORDER) or
        metadata["historicalFixtureSha256"] != fixture_hashes or
        metadata["selectedGroups"] != list(recorder.GROUPS) or
        metadata["sourceErrorCount"] != 0):
        raise SystemExit("recording provenance, groups, or source status differs from reviewed manifest")
    cases = recording["cases"]
    if len(cases) != len(tasks) or metadata["uniqueSourceCalls"] != len(tasks):
        raise SystemExit("recording did not retain every unique source request")
    groups = {group: [] for group in recorder.GROUPS}
    for observed, expected in zip(cases, tasks):
        for key in ("method", "sourceRequest", "origins"):
            if observed[key] != expected[key]:
                raise SystemExit(f"recording input identity/order mismatch: {expected['origins'][0]}")
        if observed["sourceError"]:
            raise SystemExit(f"reference failed: {expected['origins'][0]}")
        for origin in observed["origins"]:
            group = origin["group"]
            projected = {"id": origin["id"], "index": origin["index"], "method": observed["method"],
                         "request": origin["nativeRequest"], "sourceRequest": observed["sourceRequest"],
                         **project(group, observed["method"], observed["sourceResponse"])}
            groups[group].append(projected)
    for group in groups:
        groups[group].sort(key=lambda case: case["index"])
    if sum(map(len, groups.values())) != metadata["originCount"]:
        raise SystemExit("recording origin count mismatch")
    compact = {"schemaVersion": 1, "referenceHead": metadata["referenceHead"],
               "recordingSha256": recording_hash, "recorderSha256": metadata["recorderSha256"],
               "extractorSha256": digest(Path(__file__).resolve()), "historicalFixtureSha256": fixture_hashes,
               "sourceTreeSha256": metadata["sourceTreeSha256"],
               "importedReferenceModuleSha256": metadata["importedReferenceModuleSha256"],
               "ephemerisSha256": metadata["ephemerisSha256"],
               "swissephVersion": metadata["swissephVersion"],
               "swissephModuleSha256": metadata["swissephModuleSha256"],
               "jsonpickleVersion": metadata["jsonpickleVersion"],
               "jsonpickleModuleSha256": metadata["jsonpickleModuleSha256"],
               "recordingCreatedUtc": metadata["createdUtc"], "groups": groups}
    with output.open("xb") as raw:
        with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as packed:
            with io.TextIOWrapper(packed, encoding="utf-8", newline="\n") as stream:
                json.dump(compact, stream, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
                stream.write("\n")
    print(f"Extracted {sum(map(len, groups.values()))} original cases into {output}")


if __name__ == "__main__":
    main()
