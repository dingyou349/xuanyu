"""Replay all historical Prashna service inputs against current Python source.

Run only in the root agent's serial reference schedule. The original fixtures
are never overwritten; the resulting complete responses are independent of Rust.
"""
from __future__ import annotations

import argparse
import contextlib
import copy
import datetime as clock_module
from datetime import datetime as RealDatetime
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import types

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
SITE = ROOT / ".runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/Lib/site-packages"
EPHE = ROOT / "web/src-tauri/resources/ephe"
ORACLE = ROOT / "rust/horosa-india/test-data/india-prashna-oracle.json"
HEAD = "1f86099610876ae7a4ba6d8c36840a483d57c916"
OLD_SHA = "4e8b166702430f024434581298ec819b2c5bd4029513b4f5d210053c86855670"
NOW = "2026-10-11 12:34:56.123456"
INCOMPLETE = b"INCOMPLETE: reference recording did not finish successfully.\n"
BASE = {"date": "1987/9/4", "time": "23:48:51", "zone": "+05:30",
        "lat": 19.076, "lon": 72.8777, "indiaHsys": 0, "indiaAyanamsa": "lahiri",
        "nodeType": "mean", "tradition": False, "predictive": False, "zodiacal": 1,
        "prashnaTime": "2026-10-11 12:34:56", "prashnaNumber": 127,
        "prashnaSchools": "kp,parashari,tajika"}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def source_tree_hash(reference):
    rows = []
    for directory in (reference / "astropy", reference / "flatlib-ctrad2", reference / "vendor"):
        for path in directory.rglob("*"):
            if (path.is_file() and "__pycache__" not in path.parts
                    and path.suffix.lower() in (".py", ".json", ".csv", ".txt")):
                rows.append((str(path.relative_to(reference)).replace("\\", "/"), digest(path)))
    return hashlib.sha256(json.dumps(sorted(rows), separators=(",", ":")).encode("utf-8")).hexdigest()


def ephemeris_hashes(ephe):
    return {p.name: digest(p) for p in sorted(ephe.iterdir())
            if p.is_file() and p.suffix.lower() in (".se1", ".txt", ".cat")}


def git_identity(reference):
    def git(*arguments):
        return subprocess.run(["git", "-C", str(reference), *arguments], capture_output=True,
                              text=True, encoding="utf-8", check=True).stdout.strip()
    return {"head": git("rev-parse", "HEAD"),
            "trackedChangesUnderReference": git("status", "--porcelain", "--untracked-files=no", "--", ".")}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, type=Path)
    output = parser.parse_args().output.resolve()
    if (not output.is_relative_to(ROOT) or output.is_relative_to(ROOT / ".data")
            or output.is_relative_to(REFERENCE) or not output.parent.is_dir()):
        raise SystemExit(f"Output must be in an existing workspace directory outside .data and reference: {output}")
    # Reserve the destination before invoking source, and keep the marker in
    # place until the compressed body is completely written.
    with output.open("xb") as target:
        target.write(INCOMPLETE)
        target.flush()
        record(target, output)


def record(target, output):
    reference, site, ephe = (p.resolve(strict=True) for p in (REFERENCE, SITE, EPHE))
    identity = git_identity(reference)
    if identity != {"head": HEAD, "trackedChangesUnderReference": ""}:
        raise SystemExit(f"Unexpected reference identity: {identity}")
    source_sha = source_tree_hash(reference)
    ephe_sha = ephemeris_hashes(ephe)
    fixture_sha = digest(ORACLE)
    script_sha = digest(Path(__file__).resolve())
    if fixture_sha != OLD_SHA:
        raise SystemExit("Historical Prashna fixture changed")
    old = json.loads(ORACLE.read_text(encoding="utf-8"))
    cases = old["cases"]
    if (len(cases) != 413 or len({c["id"] for c in cases}) != 413
            or sum(c["native"] is True for c in cases) != 412
            or [c["id"] for c in cases if not c["native"]] != ["missing-natal-moon"]
            or [c["id"] for c in cases if c["natal"] is None] != ["absent-natal"]
            or any(c["nowLocal"] != NOW for c in cases)):
        raise SystemExit("Historical Prashna cases or clock changed")

    os.environ.update(HOROSA_SWISSEPH_PATH=str(ephe), HOROSA_SWISSEPH_MODE="SWIEPH",
                      HOROSA_EPHE_PATH_FASTPATH="0", HOROSA_STARTUP_LEDGER="0",
                      HOROSA_PY_CHART_TIMING="0")
    os.environ.pop("HOROSA_SWISSEPH_JPL_FILE", None)
    sys.path[:0] = [str(reference / "astropy"), str(reference / "flatlib-ctrad2"),
                    str(reference / "vendor"), str(site)]
    cherry = types.ModuleType("cherrypy")
    cherry.request = types.SimpleNamespace(method="POST", json=None)
    cherry.response = types.SimpleNamespace(headers={})
    cherry.expose = lambda fn: fn
    cherry.config = lambda **_: (lambda fn: fn)
    cherry.tools = types.SimpleNamespace(json_in=lambda: (lambda fn: fn))
    sys.modules["cherrypy"] = cherry
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        import jsonpickle
        import swisseph
        import flatlib
        from flatlib.ephem import swe
        from astrostudy.india import jyotish_engine
        from astrostudy.india.india_chart_kernel import IndiaChartKernel
        from astrostudy.india.varga import apply_varga_chart
        from websrv.webindiasrv import IndiaAstroSrv
    if not Path(flatlib.__file__).resolve().is_relative_to(reference):
        raise SystemExit("flatlib was not imported from requested reference")
    if not Path(swisseph.__file__).resolve().is_relative_to(site) or swisseph.version != "2.10.03":
        raise SystemExit("Unexpected Swiss module or version")
    swiss_sha = digest(Path(swisseph.__file__))
    jsonpickle_sha = digest(Path(jsonpickle.__file__))
    swe.setPath(str(ephe))

    def encode(value):
        return json.loads(jsonpickle.encode(value, unpicklable=False, make_refs=False))

    class FrozenDatetime(RealDatetime):
        @classmethod
        def now(cls, tz=None):
            value = RealDatetime.fromisoformat(NOW)
            return value if tz is None else value.replace(tzinfo=tz)

    def run(case, engine):
        # The original service recorder creates natal from its fixed BASE, not
        # from each question's lat/lon or other overrides.
        natal = IndiaChartKernel(copy.deepcopy(BASE))
        if case["chartnum"] != 1:
            apply_varga_chart(natal, case["chartnum"])
        if not case["native"]:
            natal.chart.objects.content.pop("Moon", None)
        if case["natal"] is None:
            natal = None
        qtime = case["data"].get("prashnaTime")
        page_info = None
        if isinstance(qtime, str) and qtime:
            raw = qtime.replace("-", "/").strip()
            date_part, _, time_part = raw.partition(" ")
            page = engine._prashna_page_kernel(copy.deepcopy(case["data"]), date_part, time_part or "12:00:00")
            if page is not None:
                page_info = {"isDiurnal": page.isDiurnal, "questionDateJD": page.dateTime.jd,
                             "geo": {"lat": page.pos.lat, "lon": page.pos.lon}}
        result = encode(engine._compute_prashna(copy.deepcopy(case["data"]), natal))
        return result, page_info

    old_clock, old_jyotish = clock_module.datetime, jyotish_engine.datetime
    clock_module.datetime = FrozenDatetime
    jyotish_engine.datetime = FrozenDatetime
    responses = []
    try:
        for index, case in enumerate(cases):
            output_log = io.StringIO()
            with contextlib.redirect_stdout(output_log), contextlib.redirect_stderr(output_log):
                response, page_info = run(case, IndiaAstroSrv())
            responses.append({"id": case["id"], "data": case["data"], "chartnum": case["chartnum"],
                              "native": case["native"], "natalAbsent": case["natal"] is None,
                              "nowLocal": case["nowLocal"], "pageInfo": page_info,
                              "response": response, "sourceLog": output_log.getvalue()})
            if (index + 1) % 25 == 0:
                print(f"prashna {index + 1}/{len(cases)}", flush=True)
    finally:
        clock_module.datetime = old_clock
        jyotish_engine.datetime = old_jyotish

    modules = {}
    for module in list(sys.modules.values()):
        name = getattr(module, "__file__", None)
        if name:
            path = Path(name).resolve()
            if path.is_file() and path.is_relative_to(reference) and path.suffix in (".py", ".pyd"):
                modules[str(path.relative_to(reference)).replace("\\", "/")] = digest(path)
    if (git_identity(reference) != identity or source_tree_hash(reference) != source_sha
            or ephemeris_hashes(ephe) != ephe_sha or digest(ORACLE) != fixture_sha
            or digest(Path(__file__).resolve()) != script_sha
            or digest(Path(swisseph.__file__)) != swiss_sha
            or digest(Path(jsonpickle.__file__)) != jsonpickle_sha):
        raise SystemExit("Source, fixture, recorder, runtime or ephemeris changed during recording")
    document = {"schemaVersion": 1,
                "source": "Current Python IndiaAstroSrv._compute_prashna; complete response and original case inputs",
                "git": identity, "sourceTreeSha256BeforeAndAfter": source_sha,
                "recorderSha256": script_sha, "oldFixtureSha256": fixture_sha,
                "clockBasis": NOW + " datetime and jyotish_engine.datetime",
                "pythonExecutable": str(Path(sys.executable).resolve()),
                "swissephVersion": swisseph.version, "swissephModuleSha256": swiss_sha,
                "jsonpickleVersion": jsonpickle.__version__, "jsonpickleModuleSha256": jsonpickle_sha,
                "ephemerisFilesSha256": ephe_sha, "importedReferenceModuleHashes": modules,
                "natalBase": BASE, "cases": responses}
    raw = (json.dumps(document, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode("utf-8")
    buffer = io.BytesIO()
    with gzip.GzipFile(filename="", mode="wb", fileobj=buffer, mtime=0) as compressed:
        compressed.write(raw)
    payload = buffer.getvalue()
    if len(payload) <= len(INCOMPLETE):
        raise RuntimeError("Unexpectedly short gzip payload")
    try:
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
    print(f"Recorded {len(responses)} complete Prashna source responses to {output}")


if __name__ == "__main__":
    main()
