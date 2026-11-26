"""Re-record current source results for every existing real India kernel input.

This writes a new diagnostic capture, not the original fixtures. Run with the
bundled Python in the main agent's serial source schedule. The original 606
mutated strengths inputs and 19,330 pure helpers are deliberately not rewritten.
"""
from __future__ import annotations

import argparse
import contextlib
import copy
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
SITE = ROOT / ".runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/Lib/site-packages"
EPHE = ROOT / "web/src-tauri/resources/ephe"
KERNEL = ROOT / "rust/horosa-india/test-data/india-kernel-oracle.json"
STRENGTH = ROOT / "rust/horosa-india/test-data/india-strengths-oracle.json"
HEAD = "1f86099610876ae7a4ba6d8c36840a483d57c916"
INCOMPLETE = b"INCOMPLETE: reference recording did not finish successfully.\n"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def source_tree_hash(reference):
    """Fingerprint source and text data before and after reference execution."""
    files = []
    for directory in (reference / "astropy", reference / "flatlib-ctrad2", reference / "vendor"):
        for path in directory.rglob("*"):
            if (path.is_file() and "__pycache__" not in path.parts
                    and path.suffix.lower() in (".py", ".json", ".csv", ".txt")):
                files.append((str(path.relative_to(reference)).replace("\\", "/"), digest(path)))
    encoded = json.dumps(sorted(files), separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def ephemeris_hashes(ephe):
    return {p.name: digest(p) for p in sorted(ephe.iterdir())
            if p.is_file() and p.suffix.lower() in (".se1", ".txt", ".cat")}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, type=Path,
                        help="new capture file inside the workspace, outside .data and the reference")
    output = parser.parse_args().output.resolve()
    if (not output.is_relative_to(ROOT) or output.is_relative_to(ROOT / ".data")
            or output.is_relative_to(REFERENCE) or not output.parent.is_dir()):
        raise SystemExit(f"Output must be in an existing workspace directory outside .data and the reference: {output}")
    # Reserve the output before importing or calculating. A failed run leaves a
    # clearly marked, non-gzip file and will never overwrite it on a retry.
    with output.open("xb") as target:
        target.write(INCOMPLETE)
        target.flush()
        capture(target, output)


def capture(target, output):
    reference, site, ephe = (path.resolve(strict=True) for path in (REFERENCE, SITE, EPHE))
    head = subprocess.run(["git", "-C", str(reference), "rev-parse", "HEAD"],
                          capture_output=True, text=True, check=True).stdout.strip()
    if head != HEAD:
        raise SystemExit(f"Unexpected reference HEAD: {head}")
    tracked = subprocess.run(["git", "-C", str(reference), "status", "--porcelain", "--untracked-files=no", "--", "."],
                             capture_output=True, text=True, encoding="utf-8", check=True).stdout.strip()
    source_before = source_tree_hash(reference)
    ephemeris_before = ephemeris_hashes(ephe)
    old_hashes = {str(path.relative_to(ROOT)).replace("\\", "/"): digest(path) for path in (KERNEL, STRENGTH)}
    recorder_hash = digest(Path(__file__).resolve())
    kernel = json.loads(KERNEL.read_text(encoding="utf-8"))
    strength = json.loads(STRENGTH.read_text(encoding="utf-8"))
    old_k, old_s = kernel["cases"], [case for case in strength["cases"] if case.get("nativeKernel") is True]
    if len(old_k) != 151 or len(old_s) != 176 or len(strength["pureCases"]) != 19330:
        raise SystemExit("Original fixture count changed; review before re-recording")
    if len({case["id"] for case in old_k}) != len(old_k) or len({case["id"] for case in old_s}) != len(old_s):
        raise SystemExit("Duplicate original case IDs")

    os.environ.update(HOROSA_SWISSEPH_PATH=str(ephe), HOROSA_SWISSEPH_MODE="SWIEPH",
                      HOROSA_EPHE_PATH_FASTPATH="0")
    os.environ.pop("HOROSA_SWISSEPH_JPL_FILE", None)
    sys.path[:0] = [str(reference / "astropy"), str(reference / "flatlib-ctrad2"),
                    str(reference / "vendor"), str(site)]
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        import jsonpickle
        import swisseph
        import flatlib
        from flatlib.ephem import swe
        from astrostudy.india.india_chart_kernel import IndiaChartKernel
        from astrostudy.india.varga import apply_varga_chart
        from astrostudy.india import jyotish_engine as source
    if not Path(flatlib.__file__).resolve().is_relative_to(reference):
        raise SystemExit("flatlib was not imported from the requested reference")
    if not Path(swisseph.__file__).resolve().is_relative_to(site) or swisseph.version != "2.10.03":
        raise SystemExit("Unexpected Swiss module or version")
    swiss_hash = digest(Path(swisseph.__file__))
    swe.setPath(str(ephe))

    def encode(value):
        return json.loads(jsonpickle.encode(value, unpicklable=False, make_refs=False))

    captures = {"kernel": [], "strength": []}
    for index, case in enumerate(old_k):
        data = dict(case["params"].get("options") or {})
        data.update(case["params"])
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            chart = IndiaChartKernel(data)
            if case["chartnum"] != 1 or case["variant"] is not None:
                apply_varga_chart(chart, case["chartnum"], case["variant"])
            result = encode(chart.to_response(data))
        captures["kernel"].append({"id": case["id"], "params": case["params"],
                                   "chartnum": case["chartnum"], "variant": case["variant"], "expected": result})
        if (index + 1) % 25 == 0:
            print(f"kernel {index + 1}/{len(old_k)}", flush=True)

    for index, case in enumerate(old_s):
        data = copy.deepcopy(case["params"])
        chartnum = case["display"]["params"]["chartnum"]
        variant = case["display"]["params"]["varga"].get("variant")
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            display = IndiaChartKernel(data)
            d1 = copy.deepcopy(display) if chartnum != 1 else display
            if chartnum != 1:
                apply_varga_chart(display, chartnum, variant)
            engine = source.JyotishEngine(display, chartnum=chartnum, d1_perchart=d1 if chartnum != 1 else None,
                                         varga_variants=data.get("vargaVariant"), karaka_scheme=data.get("karakaScheme"),
                                         yuddha_criterion=data.get("yuddhaCriterion"), dasha_variants=data.get("dashaVariants"))
            result = {"shadbalaBphs": engine.shadbala_bphs(), "strengths": engine.strengths(),
                      "bhavaBala": engine.bhava_bala()}
            if hasattr(engine, "shadbala"):
                result["shadbala"] = engine.shadbala()
            result = encode(result)
        captures["strength"].append({"id": case["id"], "params": data, "chartnum": chartnum,
                                     "variant": variant, "expected": result})
        if (index + 1) % 25 == 0:
            print(f"strength {index + 1}/{len(old_s)}", flush=True)

    imported = {}
    for module in list(sys.modules.values()):
        filename = getattr(module, "__file__", None)
        if filename:
            path = Path(filename).resolve()
            if path.is_file() and path.is_relative_to(reference) and path.suffix in (".py", ".pyd"):
                imported[str(path.relative_to(reference)).replace("\\", "/")] = digest(path)
    final_head = subprocess.run(["git", "-C", str(reference), "rev-parse", "HEAD"],
                                capture_output=True, text=True, check=True).stdout.strip()
    final_tracked = subprocess.run(["git", "-C", str(reference), "status", "--porcelain", "--untracked-files=no", "--", "."],
                                   capture_output=True, text=True, encoding="utf-8", check=True).stdout.strip()
    if (final_head != head or final_tracked != tracked or source_tree_hash(reference) != source_before
            or ephemeris_hashes(ephe) != ephemeris_before
            or any(digest(ROOT / path) != value for path, value in old_hashes.items())
            or digest(Path(__file__).resolve()) != recorder_hash
            or digest(Path(swisseph.__file__)) != swiss_hash):
        raise SystemExit("Source, fixture, recorder or runtime changed during recording")
    document = {"schemaVersion": 1, "source": "Current Python IndiaChartKernel and JyotishEngine; full results for original real inputs",
              "git": {"head": head, "trackedChangesUnderReference": tracked},
              "recorderSha256": recorder_hash,
              "sourceTreeSha256BeforeAndAfter": source_before,
              "oldFixtureHashes": old_hashes,
              "importedReferenceModuleHashes": imported,
              "pythonExecutable": str(Path(sys.executable).resolve()), "swissephVersion": swisseph.version,
              "swissephModuleSha256": swiss_hash,
              "ephemerisFilesSha256": ephemeris_before,
              **captures}
    raw = (json.dumps(document, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode("utf-8")
    compressed_bytes = io.BytesIO()
    with gzip.GzipFile(filename="", mode="wb", fileobj=compressed_bytes, mtime=0) as compressed:
        compressed.write(raw)
    payload = compressed_bytes.getvalue()
    if len(payload) <= len(INCOMPLETE):
        raise RuntimeError("Unexpectedly short gzip payload")
    try:
        # Keep the marker intact while writing the gzip body. Only replace its
        # first bytes after the complete body is present, so a stopped process
        # normally leaves a visibly incomplete capture rather than a gzip prefix.
        target.seek(len(INCOMPLETE))
        target.write(payload[len(INCOMPLETE):])
        target.truncate()
        target.flush()
        target.seek(0)
        target.write(payload[:len(INCOMPLETE)])
        target.flush()
    except OSError:
        target.seek(0)
        target.write(INCOMPLETE)
        target.truncate()
        target.flush()
        raise
    print(f"Recorded {len(captures['kernel'])} kernel and {len(captures['strength'])} strength full outputs to {output}")


if __name__ == "__main__":
    main()
