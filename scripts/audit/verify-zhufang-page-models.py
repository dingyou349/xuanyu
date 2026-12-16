"""Capture the same normal Zhufang page selections against owned Windows runtimes."""
import argparse
from contextlib import ExitStack
import importlib
import importlib.util
import json
from pathlib import Path
import subprocess
import tempfile
from urllib.request import ProxyHandler, build_opener
from uuid import uuid4


original = importlib.import_module("capture-technique-source-order")
ROOT = original.ROOT
# Reference process probes change the helper's module-level port. Keep the
# isolated candidate's own port and teardown checks in a separate instance.
archive_spec = importlib.util.spec_from_file_location("zhufang_candidate_runtime", Path(__file__).with_name("replay-reference-archive-storage.py"))
archive = importlib.util.module_from_spec(archive_spec)
archive_spec.loader.exec_module(archive)


def inspect_reference(identity):
    for attempt in range(3):
        try:
            return identity()
        except subprocess.TimeoutExpired:
            if attempt == 2:
                raise


def capture(args, report):
    catalogue = original.active.inventory_tool
    checkout = catalogue.REFERENCE_CHECKOUT.resolve(strict=True)
    if args.reference_root.resolve(strict=True) != checkout:
        raise ValueError("Wrong reference checkout")
    revision = json.loads(original.active.RELEASE.read_bytes())["referenceRevision"]
    if args.reference_revision != revision:
        raise ValueError("Zhufang reference revision does not match the active release")
    project = catalogue.reference_project()
    runtime = original.clock.runtime_root()
    ref = original.snapshot(project, runtime, revision)
    binary = args.candidate_exe.resolve(strict=True)
    archive.verify_candidate_binary(binary, args.candidate_sha256)
    archive.PORT = args.candidate_port
    archive.ORIGIN = f"http://127.0.0.1:{args.candidate_port}"
    ports = (args.candidate_port, args.java_port, args.python_port, args.database_port)
    if len(set(ports)) != 4 or any(not 1024 <= port <= 65535 for port in ports):
        raise ValueError("Zhufang needs four distinct dedicated loopback ports")
    original.verify_released(ports)
    scratch = ROOT / "target/tmp"
    scratch.mkdir(exist_ok=True)
    proof = {"project": str(project), "revision": revision, "referenceProof": ref,
             "referenceJavaOrigin": f"http://127.0.0.1:{args.java_port}",
             "referencePythonOrigin": f"http://127.0.0.1:{args.python_port}", "candidateOrigin": archive.ORIGIN}
    identities = []
    with tempfile.TemporaryDirectory(prefix="zhufang-page-", dir=scratch) as folder:
        state = Path(folder)
        try:
            with ExitStack() as stack:
                inspect = original.launch(stack, state, runtime, args.python_port, args.java_port, args.database_port)
                before = inspect_reference(inspect)
                identities.extend(before.values())
                original.warmup_evidence(state, before["java"]["pid"])
                (state / "candidate").mkdir()
                log = stack.enter_context((state / "candidate.log").open("wb"))
                opener = build_opener(ProxyHandler({}), archive.NoRedirect())
                core = stack.enter_context(archive.isolated_candidate(opener, binary, args.candidate_sha256,
                                           state / "candidate", nonce=uuid4().hex, log=log))
                identities.append(core)
                plan = {"state": str(state), "runId": args.run_id, "referenceProject": str(project),
                        **{key: proof[key] for key in ("referenceJavaOrigin", "referencePythonOrigin", "candidateOrigin")}}
                plan_path = state / "plan.json"
                plan_path.write_text(json.dumps(plan), encoding="utf8")
                subprocess.run(["node", "scripts/audit/record-zhufang-page-models.mjs", str(plan_path)],
                               cwd=ROOT, timeout=900, check=True)
                after = inspect_reference(inspect)
                if before != after:
                    raise ValueError("Original Zhufang process identity changed")
                proof.update(referenceIdentityBefore=before, referenceIdentityAfter=after, candidateIdentityBefore=core)
            # The isolated candidate scope independently compared its exit-time process identity.
            proof["candidateIdentityAfter"] = core
        finally:
            original.verify_released(ports, [row["pid"] for row in identities], identities=identities)
        proof["releasedPorts"] = list(ports)
        if original.snapshot(project, runtime, revision) != ref:
            raise ValueError("Original Zhufang release package changed")
        archive.verify_candidate_binary(binary, args.candidate_sha256)
        report.update(json.loads((state / "measurements.json").read_bytes()), proof=proof, status="passed")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--candidate-exe", type=Path, required=True)
    parser.add_argument("--candidate-sha256", required=True)
    parser.add_argument("--reference-root", type=Path, required=True)
    parser.add_argument("--reference-revision", required=True)
    parser.add_argument("--run-id", required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--candidate-port", type=int, default=18960)
    parser.add_argument("--java-port", type=int, default=18962)
    parser.add_argument("--python-port", type=int, default=18963)
    parser.add_argument("--database-port", type=int, default=18964)
    args = parser.parse_args()
    output = args.output.resolve()
    if not output.is_relative_to(ROOT / "target") or output.exists() or not args.run_id:
        parser.error("Supply a fresh report file under target and the current run ID")
    output.parent.mkdir(parents=True, exist_ok=True)
    report = {"schemaVersion": 1, "runId": args.run_id, "status": "blocked"}
    try:
        capture(args, report)
    except (OSError, KeyError, ValueError, RuntimeError, subprocess.SubprocessError) as error:
        report["error"] = str(error)
    with output.open("x", encoding="utf8") as stream:
        json.dump(report, stream, ensure_ascii=False)
    print(json.dumps({key: report[key] for key in ("runId", "status", "error") if key in report}))
    return int(report["status"] != "passed")


if __name__ == "__main__":
    raise SystemExit(main())
