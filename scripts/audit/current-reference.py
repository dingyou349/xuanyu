"""Bind an ordered HTTP corpus to the actual Windows checkout and isolate candidate runs."""
import argparse
import gzip
import importlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from urllib.request import ProxyHandler, build_opener

active = importlib.import_module("replay-active-techniques")
projection = importlib.import_module("project-technique-capture")
ROOT = active.ROOT
BASE = ROOT / "target/workspace-test-artifacts/backend-source-cases"
TOOL = Path(__file__).resolve().parent
DEFAULT = TOOL / "manifests/backend-current-reference.json"


def require(ok, message):
    if not ok:
        raise ValueError(message)


def classify(rows, roles, coverage):
    ids = {row["id"] for row in rows}
    require(len(rows) == len(ids) and ids == roles.keys(),
            f"Review added or removed sources before replay: {sorted(ids ^ roles.keys())}")
    inventory = [{**row, "implementation": roles[row["id"]]} for row in rows]
    expected = {r["id"]: r for r in inventory if active.audit.requires_technique_replay(r)}
    entries = coverage["entries"]
    require(len(entries) == len(expected) and {e["sourceId"] for e in entries} == expected.keys(),
            "Every stateless source requires one request group")
    for entry in entries:
        source = expected[entry["sourceId"]]
        ids = [item["id"] for item in entry["cases"]]
        require(ids and len(ids) == len(set(ids)) and all(ids), "Missing or duplicate case")
        require(entry["referenceKind"] == source["language"] + "-direct" and
                (not source["paths"] or entry["referenceEndpoint"] in source["paths"]),
                f"Reference endpoint changed: {entry['sourceId']}")
    return inventory


def bind_row(index, entry, request, row):
    """Bind a retained response to the ordered wire request before reading any file."""
    wanted = dict(index=index, fullIndex=index, sourceId=entry["sourceId"], caseId=request["id"],
                  kind=entry["referenceKind"], endpoint=entry["referenceEndpoint"],
                  requestSha256=request.get("formalRequestSha256") or request.get("requestSha256"),
                  evidence=f"responses/{index:05}.json.gz")
    require(wanted["requestSha256"] and all(row.get(k) == v for k, v in wanted.items()),
            f"Reference order, route or request changed at {index}")


def checkout():
    source = active.inventory_tool.reference_project()
    revision = subprocess.check_output(["git", "-C", source, "rev-parse", "HEAD"], encoding="ascii").strip()
    identity = active.inventory_tool.check_reference_revision(source, revision)
    require(identity["checkoutHead"] == revision, "Reference checkout changed during inspection")
    return source, revision


def prepare(args, folder):
    source, revision = checkout()
    if args.projection:
        seed_revision, pins, base, coverage = active.load_target_projection(args.projection, args.projection_sha256)
        roles = {row["id"]: row["implementation"] for row in base["entries"]}
        require(len(roles) == len(base["entries"]), "Repeated inventory identity")
        path = args.projection.resolve().parent / "coverage.json"
        seed_hash = pins["coverage"]
    else:
        recipe = json.loads(DEFAULT.read_bytes())
        roles = recipe["roles"]
        payload = active.audit.read_workspace_file(recipe["requests"])
        require(active.audit.sha256(payload) == recipe["requestsSha256"], "Reviewed requests changed")
        coverage = json.loads(gzip.decompress(payload))
        path, seed_hash = active.store_input(folder, "requests", coverage)
        seed_revision = recipe["seedRevision"]
    rows = classify(active.inventory_tool.extract(source), roles, coverage)
    inventory = {"schemaVersion": 1, "sourceRoot": str(source), "entries": rows,
                 "notice": "Reviewed source anchors for the target Windows release."}
    inventory_path, inventory_hash = active.store_input(folder, "inventory", inventory)
    plan = dict(schemaVersion=1, referenceRevision=revision, seedRevision=seed_revision,
                inventory=inventory_path.relative_to(ROOT).as_posix(), inventorySha256=inventory_hash,
                seedCoverage=path.relative_to(ROOT).as_posix(), seedCoverageSha256=seed_hash,
                sources=len(coverage["entries"]), cases=sum(len(e["cases"]) for e in coverage["entries"]))
    with (folder / "plan.json").open("xb") as file:
        file.write(active.encoded(plan))
    print(json.dumps(plan), flush=True)


def candidate(args, folder, plan):
    """Compute in request order, without using any reference answers."""
    server = active.server
    server.PORT = args.port
    server.ORIGIN = f"http://127.0.0.1:{args.port}"
    binary = args.candidate.resolve(strict=True)
    digest = projection.file_sha(binary)
    server.verify_candidate_binary(binary, digest)
    output = folder / args.run
    require(output.resolve().parent == folder, "Candidate run needs its own new directory")
    output.mkdir()
    opener = build_opener(ProxyHandler({}), server.NoRedirect())
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        with server.isolated_candidate(opener, binary, digest, Path(tmp)) as identity:
            command = [shutil.which("node") or "node", "--max-old-space-size=4096",
                       TOOL / "lib/current-reference.mjs", "capture", folder, args.run, server.ORIGIN]
            subprocess.run(command, cwd=ROOT, check=True)
    require(checkout()[1] == plan["referenceRevision"], "Reference checkout drifted")
    server.verify_candidate_binary(binary, digest)
    report = dict(identity=identity, candidateSha256=digest, complete=True,
                  referenceRevision=plan["referenceRevision"], planSha256=projection.file_sha(folder / "plan.json"),
                  observationsSha256=projection.file_sha(output / "observations.jsonl"))
    (output / "identity.json").write_bytes(active.encoded(report))


def verify(folder, plan, run):
    """Bind independently completed captures to the existing exact JSON gate."""
    projected = folder / "projected"
    report = projected / "comparison.json"
    report_sha = projection.file_sha(report)
    revision, pins, inventory, coverage = active.load_target_projection(report, report_sha)
    output = (folder / run).resolve(strict=True)
    require(output.parent == folder, "Candidate output is outside this run")
    identity = json.loads((output / "identity.json").read_bytes())
    require(revision == plan["referenceRevision"] == identity["referenceRevision"] == checkout()[1]
            and plan["inventorySha256"] == pins["inventory"]
            and identity["identity"]["sha256"] == identity["candidateSha256"]
            and identity["planSha256"] == projection.file_sha(folder / "plan.json"),
            "Candidate or projection belongs to a different plan")
    source = json.loads(report.read_bytes())
    require(source["seedCoverageSha256"] == plan["seedCoverageSha256"] and
            source["seedRevision"] == plan["seedRevision"], "Ordered requests changed")
    witnesses = [folder / f"captures/repetition-{n}" for n in (1, 2)]
    _, hashes = projection.load_witnesses(witnesses, revision, plan["seedRevision"],
                                           plan["seedCoverageSha256"], plan["cases"])
    require(hashes == source["sourceReportSha256"], "Changed source recordings")
    audited = active.audit.audit_coverage(inventory, coverage, reference_revision=revision)
    require(audited["ok"] and len(audited["expectedCases"]) == plan["cases"],
            f"Invalid coverage: {audited['issues'][:3]}")
    audited.update(coverageSha256=pins["coverage"])
    (output / "audit.json").write_bytes(active.encoded(audited))
    subprocess.run([shutil.which("node") or "node", "--max-old-space-size=4096",
                    TOOL / "lib/current-reference.mjs", "verify", folder, run], cwd=ROOT, check=True)
    result = json.loads((output / "comparison.json").read_bytes())
    require(checkout()[1] == revision and projection.file_sha(report) == report_sha
            and projection.file_sha(folder / "plan.json") == identity["planSha256"]
            and projection.file_sha(output / "observations.jsonl") == identity["observationsSha256"]
            and all(projection.file_sha(projected / (k + ".json")) == v for k, v in pins.items()),
            "Reference or candidate changed during verification")
    result.update(referenceRevision=revision, targetProjectionSha256=report_sha, sourceReportSha256=hashes,
                  candidateSha256=identity["candidateSha256"], candidateIdentity=dict(beforeVerified=True, afterVerified=True),
                  inputSnapshot=dict(unchanged=True, **pins), limitations=audited["limitations"])
    final = active.audit.audit_execution(audited, result)
    result["issues"] = final["issues"]
    if not final["ok"]:
        result["status"] = "failed"
    (output / "report.json").write_bytes(active.encoded(result))
    print(json.dumps({k: result[k] for k in ("status", "counts", "referenceRevision", "candidateSha256")}))
    require(final["ok"], f"See {output / 'report.json'} for differences")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("action", choices=["prepare", "candidate", "project", "verify"])
    p.add_argument("--directory", required=True, type=Path)
    p.add_argument("--projection", type=Path)
    p.add_argument("--projection-sha256")
    p.add_argument("--candidate", type=Path, default=ROOT / "target/debug/xuanyu-server.exe")
    p.add_argument("--port", type=int, default=19301)
    p.add_argument("--run", default="candidate")
    args = p.parse_args()
    folder = args.directory.resolve()
    require(BASE.resolve().is_relative_to(ROOT) and folder.is_relative_to(BASE.resolve()) and folder != BASE.resolve(),
            "Use a dedicated evidence directory below target/workspace-test-artifacts/backend-source-cases")
    require(1024 <= args.port <= 65535 and Path(args.run).name == args.run and args.run not in ("", ".", ".."),
            "Invalid port or run name")
    if args.action == "prepare":
        folder.mkdir(exist_ok=True, parents=True)
        return prepare(args, folder)
    plan = json.loads((folder / "plan.json").read_bytes())
    require(checkout()[1] == plan["referenceRevision"], "Prepare a new run for the current reference revision")
    for key in ["inventory", "seedCoverage"]:
        require(active.audit.sha256(active.audit.read_workspace_file(plan[key])) == plan[key + "Sha256"],
                f"Plan input changed: {key}")
    if args.action == "candidate":
        return candidate(args, folder, plan)
    if args.action == "project":
        projection.project(argparse.Namespace(
            seed_coverage=ROOT / plan["seedCoverage"], seed_sha256=plan["seedCoverageSha256"],
            seed_revision=plan["seedRevision"], inventory=ROOT / plan["inventory"],
            inventory_sha256=plan["inventorySha256"], revision=plan["referenceRevision"],
            witness_first=folder / "captures/repetition-1", witness_second=folder / "captures/repetition-2",
            output=folder / "projected", allow_provisional=False))
        require(json.loads((folder / "projected/comparison.json").read_bytes())["published"],
                "Independent reference runs disagree; no canonical answers published")
    else:
        verify(folder, plan, args.run)


if __name__ == "__main__":
    try:
        main()
    except (KeyError, OSError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
