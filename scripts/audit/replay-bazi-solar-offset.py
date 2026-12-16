"""Replay the cached signed solar-offset corpus, or replace it after a successful fresh comparison."""
import argparse
import importlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from types import SimpleNamespace
from urllib.request import ProxyHandler, build_opener

calendar = importlib.import_module("replay-upstream-calendar-junit")
upstream = importlib.import_module("import-reference-test-cases")
active, server = calendar.active, calendar.server
ROOT, EVIDENCE = active.ROOT, server.OUTPUT_ROOT
CACHE = EVIDENCE / "upstream-solar-offset.reference.json.gz"
REPORT = EVIDENCE / "upstream-solar-offset.replay.json"


def effective_inputs(release):
    digests = release["techniqueReplay"]["effectiveInputSha256"]
    paths = {key: active.EVIDENCE / f"{key}-{digests[key]}.json" for key in ("inventory", "coverage")}
    if not all(path.is_file() for path in paths.values()):
        for key, value in zip(paths, active.prepare_inputs(release), strict=True):
            path, sha = active.store_input(active.EVIDENCE, key, value)
            if path != paths[key] or sha != digests[key]:
                raise ValueError("Prepared release inputs differ from their approved digests")
    for key, path in paths.items():
        if calendar.file_digest(path) != digests[key]:
            raise ValueError(f"Changed release input: {key}")
    return paths


def replay(args, release, temp, recording):
    revision = release["referenceRevision"]
    if args.capture_sha256 and calendar.file_digest(recording) != args.capture_sha256:
        raise ValueError("Cached signed recording differs from the requested digest")
    paths = effective_inputs(release)
    binary = args.candidate.resolve(strict=True)
    server.verify_candidate_binary(binary, args.candidate_sha256)
    server.PORT = 18937
    server.ORIGIN = "http://127.0.0.1:18937"
    native = temp / "native"
    native.mkdir()
    opener = build_opener(ProxyHandler({}), server.NoRedirect())
    identity = temp / "identity.json"
    with server.isolated_candidate(opener, binary, args.candidate_sha256, native) as observed:
        identity.write_bytes(active.encoded(observed))
        replay_args = SimpleNamespace(capture=recording, coverage_out=temp / "coverage.json", **paths,
                                      record_plan=None, solar_revision=revision,
                                      candidate_identity=identity, candidate_origin=server.ORIGIN)
        plan = upstream.build_replay_plan(replay_args)
        plan_path = temp / "replay.json"
        plan_path.write_bytes(active.encoded(plan))
        output = temp / "output"
        run = subprocess.run([shutil.which("node") or "node", "scripts/audit/replay-technique-http.mjs",
                              "--plan", str(plan_path), "--output", str(output)], cwd=ROOT, timeout=600)
        report = json.loads((output / "report.json").read_bytes())
    counts = report.get("counts") or {}
    successes = {r["id"] for r in report.get("cases", []) if r.get("status") == "passed"
                 and r.get("differences") == [] and r.get("referenceAssertion", {}).get("status") == "passed"}
    projected = {r["id"] for r in upstream.solar_offset_http_rows()}
    ok = (run.returncode == 0 and report.get("status") == "passed" and counts.get("passed", 0) >= len(projected)
          and counts.get("collected") == counts["passed"] and projected.issubset(successes)
          and report.get("inputSnapshot", {}).get("unchanged") is True
          and report.get("candidateIdentity") == {"beforeVerified": True, "afterVerified": True})
    report.update(sourceCaptureSha256=calendar.file_digest(recording), sourceRevision=revision,
                  checkedSolarInputs=len(projected & successes), solarReplayPassed=ok)
    calendar.atomic_output(REPORT, active.encoded(report))
    return ok


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--candidate", type=Path, required=True)
    parser.add_argument("--candidate-sha256", required=True)
    parser.add_argument("--capture-sha256", help="optional additional digest pin for a daily cached replay")
    parser.add_argument("--refresh-record-plan", type=Path, help="fresh signed plan from import-reference-test-cases.py")
    parser.add_argument("--runtime-project", type=Path, help="paired reference runtime project, only for a refresh")
    args = parser.parse_args()
    if bool(args.refresh_record_plan) != bool(args.runtime_project) or args.capture_sha256 and args.refresh_record_plan:
        parser.error("Use --refresh-record-plan together with --runtime-project, or replay the existing cache")
    if not args.refresh_record_plan and not CACHE.is_file():
        parser.error("No signed source recording yet; supply a reviewed --refresh-record-plan")
    release = json.loads(active.RELEASE.read_bytes())
    tmp = ROOT / "target/tmp"
    if tmp.resolve() != tmp or EVIDENCE.resolve() != EVIDENCE:
        raise ValueError("Use the actual workspace evidence directories")
    tmp.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=tmp, prefix="solar-offset-") as folder:
        temp = Path(folder)
        recording = CACHE
        if args.refresh_record_plan:
            raw = args.refresh_record_plan.read_bytes()
            upstream.validated_solar_plan(json.loads(raw), release["referenceRevision"])
            reviewed = temp / "record.json"
            reviewed.write_bytes(raw)
            recording = temp / "fresh.json.gz"
            subprocess.run([shutil.which("node") or "node", "scripts/audit/record-technique-http.mjs",
                            "--plan", str(reviewed), "--output", str(recording),
                            "--runtime-project", str(args.runtime_project.resolve(strict=True))],
                           cwd=ROOT, check=True, timeout=600)
        ok = replay(args, release, temp, recording)
        if ok and args.refresh_record_plan:
            os.replace(recording, CACHE)
        return 0 if ok else 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (KeyError, OSError, ValueError, subprocess.SubprocessError) as error:
        sys.exit(str(error))
