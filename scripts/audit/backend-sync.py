"""Plan upstream synchronization and run scoped local backend replays."""
import argparse
from collections import defaultdict
import hashlib
import importlib
import json
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
from urllib.request import ProxyHandler, build_opener
from uuid import uuid4

active = importlib.import_module("replay-active-techniques")
recording = importlib.import_module("backend-recording-plan")
catalogue = active.inventory_tool
ROOT = active.ROOT
ACTION_LABELS = {
    "capture-and-replay": "重录并对照受影响的计算入口",
    "replay-stateful": "运行隔离的有状态套件",
    "review-source-registry": "复核新增、移除或未归属的来源",
    "review-upstream-tests": "核对原版测试输入和断言",
    "verify-final-consumers": "核对原版客户端组合后的最终结果",
    "review-other-paths": "审查单独登记的入口或未知依赖",
    "review-working-tree": "核对参考目录未提交的改动",
    "reuse-recordings": "本次提交差异可沿用活动录制",
}


def split_scope(rows, selected):
    scope = {"technique": [], "stateful": [], "manual": []}
    for row in rows:
        if row["id"] not in selected:
            continue
        impl = row["implementation"]
        group = "manual" if impl["status"] == "out-of-scope" else (
            "stateful" if impl.get("replayMode") == "stateful-http" else "technique")
        scope[group].append(row["id"])
    return {key: sorted(ids) for key, ids in scope.items()}


def evidence_index(rows):
    owners = defaultdict(set)
    for row in rows:
        for role in ("engine", "entrypoints", "tests", "fixtures"):
            for ref in row["implementation"].get(role, []):
                if isinstance(ref, dict) and ref.get("path"):
                    owners[ref["path"]].add(row["id"])
    return owners


def with_reviewed_owners(inventory, review):
    known = {row["id"]: row for row in review["entries"]}
    rows = []
    for entry in inventory["entries"]:
        old = known.get(entry["id"])
        fields = {}
        if old and all(entry[key] == old[key] for key in ("language", "paths", "symbol", "mapping")):
            fields = {role: old["implementation"].get(role, []) for role in ("engine", "entrypoints", "tests", "fixtures")}
        rows.append({**entry, "implementation": {**fields, **entry["implementation"]}})
    return {**inventory, "entries": rows}


def local_plan(rows, paths):
    owners = evidence_index(rows)
    all_ids = {row["id"] for row in rows}
    reasons, first, selected, reviews = [], set(), set(), []
    shared = ("rust/xuanyu-ephe/", "rust/xuanyu-core/", "rust/xuanyu-core-abi/",
              "scripts/reference-test-workflow/", "scripts/audit/", "shared/techniques/")
    formula = "rust/xuanyu-contract/src/reference_techniques/formula"
    for name in sorted(set(paths)):
        direct = owners.get(name, set())
        first.update(direct)
        if (name.startswith(("docs/agents/", "docs/architecture/", "docs/superpowers/")) and name.endswith(".md")
                or name in {"AGENTS.md", "README.md"}):
            rule = "documentation"
        elif (name == formula + ".rs" or name.startswith(formula + "/") and name.endswith(".rs")) and owners.get(formula + ".rs"):
            selected.update(owners[formula + ".rs"])
            selected.update(direct)
            first.update(owners[formula + ".rs"])
            rule = "formula-module"
        elif name.startswith(shared) or name.endswith(("/Cargo.toml", "/build.rs")) or name in {
            "Cargo.toml", "Cargo.lock", "pnpm-lock.yaml", "pnpm-workspace.yaml",
            "rust/xuanyu-contract/src/lib.rs", "rust/xuanyu-contract/src/reference_techniques/mod.rs",
            "rust/xuanyu-service/src/lib.rs", "rust/xuanyu-service/src/reference_techniques.rs",
        }:
            selected.update(all_ids)
            rule = "shared-runtime"
        elif direct:
            selected.update(direct)
            rule = "registered-owners"
        else:
            selected.update(all_ids)
            reviews.append(name)
            rule = "unmapped"
        reasons.append({"path": name, "rule": rule})
    return {"mode": "dev", "selection": split_scope(rows, selected), "allSources": selected == all_ids,
            "firstSources": sorted(first),
            "reviewPaths": reviews, "reasons": reasons}


def upstream_plan(release, inventory, base, target):
    source = catalogue.reference_project()
    owner = subprocess.check_output(["git", "-C", str(source), "rev-parse", "--show-toplevel"],
                                    encoding="utf-8", timeout=30).strip()
    if Path(owner).resolve() != catalogue.REFERENCE_CHECKOUT.resolve(strict=True):
        raise ValueError("Reference project belongs to a different Git checkout")
    diff = catalogue.read_upgrade_impact(source, inventory, base or release["referenceRevision"], target,
                                         committed_only=True)
    anchors = diff["declarations"]
    return {"mode": "plan", "sourceRoot": str(source), "base": diff["fromRevision"], "target": diff["toRevision"],
            "selection": {"technique": diff["techniqueReplaySources"], "stateful": diff["statefulReplaySources"],
                          "manual": diff["manualReviewSources"]},
            "firstSources": diff["directSources"], "unclassifiedSources": diff["unclassifiedSources"],
            "addedSources": [row["id"] for row in anchors["added"]],
            "removedSources": [row["id"] for row in anchors["removed"]],
            "changedSources": [row["id"] for row in anchors["changed"]],
            "testChanges": diff["upstreamTestChanges"], "runtimePaths": diff["runtimePaths"],
            "consumerPaths": diff["clientPaths"], "documentationPaths": diff["documentationPaths"],
            "outerPaths": diff["outerRepositoryPaths"], "workingTreePaths": diff["workingTreePaths"],
            "reviewPaths": diff["unclassifiedPaths"]}


def upstream_actions(plan):
    scope = plan["selection"]
    criteria = {
        "capture-and-replay": scope["technique"],
        "replay-stateful": scope["stateful"],
        "review-source-registry": plan["addedSources"] or plan["removedSources"] or plan["unclassifiedSources"],
        "review-upstream-tests": plan["testChanges"],
        "verify-final-consumers": plan["consumerPaths"] or scope["technique"] or scope["stateful"],
        "review-other-paths": scope["manual"] or plan["reviewPaths"],
        "review-working-tree": plan["workingTreePaths"],
    }
    return [action for action, needed in criteria.items() if needed] or ["reuse-recordings"]


def local_paths(files, since):
    if files:
        return [(ROOT / name).resolve().relative_to(ROOT).as_posix() for name in files]
    def git(*args):
        return subprocess.check_output(["git", "-C", str(ROOT), *args], timeout=60)
    base = git("rev-parse", "--verify", "--end-of-options", (since or "HEAD") + "^{commit}").decode().strip()
    changed = git("diff", "--no-ext-diff", "--no-renames", "--name-only", "-z", base, "--")
    new = git("ls-files", "--others", "--exclude-standard", "-z")
    return sorted({name.decode("utf-8") for name in (changed + new).split(b"\0") if name})


def active_case_counts(release, selection, *, coverage=None):
    if not selection:
        return {"available": True, "count": 0, "bySource": {}, "unrecorded": []}
    if coverage is None:
        try:
            coverage = active.effective_coverage(release)
        except FileNotFoundError:
            return {"available": False, "count": None}
    selected = set(selection)
    counts = {entry["sourceId"]: len(entry["cases"]) for entry in coverage["entries"] if entry["sourceId"] in selected}
    return {"available": True, "count": sum(counts.values()), "bySource": counts,
            "unrecorded": sorted(selected - counts.keys())}


def run_stateful_dev(binary, digest):
    report = active.server.WORKFLOW_RUNS / str(uuid4()) / "stateful" / "report.json"
    if not report.resolve().is_relative_to(ROOT / "target"):
        raise ValueError("Stateful developer evidence must stay in workspace target")
    report.parent.mkdir(parents=True, exist_ok=False)
    result = subprocess.run(["node", "scripts/audit/verify-technique-workflow.mjs", "stateful-full", str(report),
                             str(binary), digest], cwd=ROOT)
    print(f"有状态结果记录 {report}", flush=True)
    return result.returncode


def run_local(plan, candidate, http_port=active.server.PORT, *, projection=None):
    scope = plan["selection"]
    stateful = scope["stateful"]
    manual = scope["manual"] or plan["reviewPaths"]
    if stateful and projection:
        print("目标投影只含无状态录制。所选有状态入口需使用同版状态场景单独复验。", flush=True)
        manual = True
        stateful = []
    if not scope["technique"] and not stateful:
        return int(bool(manual))
    binary = candidate.resolve(strict=True)
    with binary.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    active.server.verify_candidate_binary(binary, digest)
    failures = []
    if scope["technique"]:
        command = [sys.executable, "-B", "scripts/audit/replay-active-techniques.py",
                   "--candidate", str(binary), "--candidate-sha256", digest, "--direct"]
        if projection:
            file, sha = projection
            command.extend(["--target-projection", str(file), "--target-projection-sha256", sha])
        else:
            command.append("--recorded-reference")
        command.extend(["--port", str(http_port)])
        if not plan["allSources"]:
            for source_id in scope["technique"]:
                command.extend(["--source-id", source_id])
        failures.append(subprocess.run(command, cwd=ROOT).returncode)
    if stateful:
        failures.append(run_stateful_dev(binary, digest))
    return int(bool(any(failures) or manual))


def consumer_directory(path):
    resolved = path.resolve()
    target = (ROOT / "target").resolve()
    if resolved == target or not resolved.is_relative_to(target):
        raise ValueError("Consumer evidence must stay inside workspace target")
    return resolved


def run_paired_consumer(args):
    source = consumer_directory(args.source).resolve(strict=True)
    run_id = str(uuid4())
    output = consumer_directory(args.output or active.server.OUTPUT_ROOT / f"paired-{args.lane}-{run_id}")
    if (not all((source / file).is_file() for file in ("consumer-projection.json", "repetition-1/report.json",
                                                      "repetition-2/report.json")) or output.is_relative_to(source)):
        raise ValueError("Use the original recordings directory and a separate new output directory")
    selection = "--paired-scenarios" if args.paired_scenarios else "--all-recorded"
    command = ["node", "scripts/audit/replay-technique-consumers.mjs", "--lane", args.lane, selection,
               "--paired-source", str(source), "--run-id", run_id, "--output", str(output / "report.json.gz")]
    if args.through_case is not None:
        command.extend(["--through-case", args.through_case])
    if args.reference_revision or args.java_proof or args.paired_report_sha256:
        if not args.reference_revision or not args.java_proof or len(args.paired_report_sha256 or ()) != 2:
            raise ValueError("Supply --reference-revision, --java-proof and two --paired-report-sha256 values")
        command.extend(["--reference-revision", args.reference_revision,
                        "--java-proof", str(consumer_directory(args.java_proof).resolve(strict=True))])
        for digest in args.paired_report_sha256:
            command.extend(["--paired-report-sha256", digest])
    if args.lane == "wasm":
        if args.candidate is not None or args.port is not None or args.preview_port is not None:
            raise ValueError("The WASM lane uses the standard ABI artifact directly")
        output.mkdir(parents=True, exist_ok=False)
        return subprocess.run(command, cwd=ROOT).returncode

    binary = (args.candidate or ROOT / "target/debug/xuanyu-server.exe").resolve(strict=True)
    with binary.open("rb") as stream:
        candidate_sha = hashlib.file_digest(stream, "sha256").hexdigest()
    active.server.verify_candidate_binary(binary, candidate_sha)
    port = args.port if args.port is not None else 18952
    preview_port = args.preview_port if args.preview_port is not None else 18951
    if port == preview_port or not all(0 < value <= 65535 for value in (port, preview_port)):
        raise ValueError("Choose different valid loopback ports for the candidate and browser preview")

    def confirm_ports_released():
        for probe_port in (port, preview_port):
            with socket.socket() as connection:
                connection.settimeout(1)
                if connection.connect_ex(("127.0.0.1", probe_port)) == 0:
                    raise ValueError(f"Owned browser replay requires released loopback port {probe_port}")

    confirm_ports_released()
    output.mkdir(parents=True, exist_ok=False)
    temp = consumer_directory(ROOT / "target/tmp")
    temp.mkdir(exist_ok=True)
    active.server.PORT, active.server.ORIGIN = port, f"http://127.0.0.1:{port}"
    opener = build_opener(ProxyHandler({}), active.server.NoRedirect())
    try:
        with tempfile.TemporaryDirectory(prefix="paired-browser-", dir=temp) as folder, (output / "candidate.log").open("xb") as log:
            with active.server.isolated_candidate(opener, binary, candidate_sha, Path(folder).resolve(),
                                                  nonce=uuid4().hex, log=log) as identity:
                identity_file = output / "candidate.json"
                identity_file.write_bytes(active.encoded(identity))
                return subprocess.run([*command, "--candidate-origin", active.server.ORIGIN,
                                       "--candidate-identity", str(identity_file),
                                       "--preview-port", str(preview_port)], cwd=ROOT).returncode
    finally:
        confirm_ports_released()


def print_plan(plan):
    scope = plan["selection"]
    if plan["mode"] == "plan":
        print(f"原版 {plan['base'][:12]} → {plan['target'][:12]}")
        print(f"上游测试 {len(plan['testChanges'])}，客户端文件 {len(plan['consumerPaths'])}，"
              f"外层文件 {len(plan['outerPaths'])}，新增入口 {len(plan['addedSources'])}，"
              f"移除 {len(plan['removedSources'])}，声明变更 {len(plan['changedSources'])}，"
              f"待归属 {len(plan['unclassifiedSources'])}")
        if plan["workingTreePaths"]:
            print(f"参考目录另有 {len(plan['workingTreePaths'])} 个工作区变动未计入提交，详见 --json。")
        print(" · ".join(ACTION_LABELS[action] for action in plan["actions"]))
    else:
        for item in plan["reasons"][:10]:
            print(f"  {item['rule']}  {item['path']}")
    print(f"需检查的无状态入口 {len(scope['technique'])}，有状态入口 {len(scope['stateful'])}，"
          f"人工复核入口 {len(scope['manual'])}，待审文件 {len(plan['reviewPaths'])}")
    cases = plan["activeCases"]
    if cases["available"]:
        label = f"录制种子 {plan['targetRevision'][:12]}" if "targetRevision" in plan else "活动版"
        print(f"{label}已登记的无状态用例 {cases['count']} 组。")
    else:
        print("需恢复活动版覆盖文件后才能统计用例。")
    if (work := plan.get("recordingPlan")) and work["batches"]:
        print("定向重录范围已按 Java / Python 拆分。用 --write-recording-inputs --json 生成带固定请求种子的命令参数。")
    for source_id in plan["firstSources"][:8]:
        print(f"  {source_id}")
    print("完整清单可用 --json 查看。", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    command = parser.add_subparsers(dest="command", required=True)
    upstream = command.add_parser("plan", help="compare two commits in the designated reference")
    upstream.add_argument("--base", help="defaults to the active recording revision")
    upstream.add_argument("--to", default="HEAD")
    upstream.add_argument("--write-recording-inputs", action="store_true",
                          help="materialize pinned active request seeds and emit record-plan command arguments")
    dev = command.add_parser("dev", help="select or run local developer checks")
    inputs = dev.add_mutually_exclusive_group()
    inputs.add_argument("--file", action="append", help="workspace path to inspect; repeat for multiple files")
    inputs.add_argument("--since", help="compare this local commit to the working tree, including new files (default HEAD)")
    dev.add_argument("--run", action="store_true", help="execute selected HTTP gates; manual reviews keep a nonzero result")
    dev.add_argument("--candidate", type=Path, default=ROOT / "target/debug/xuanyu-server.exe")
    dev.add_argument("--http-port", type=int, default=active.server.PORT, help="loopback port for the stateless developer gate")
    trace = command.add_parser("trace", help="replay the formal request order up to one source case")
    trace.add_argument("source_id")
    trace.add_argument("case_id")
    trace.add_argument("--candidate", type=Path, default=ROOT / "target/debug/xuanyu-server.exe")
    trace.add_argument("--port", type=int, default=active.server.PORT, help="dedicated loopback port for the diagnostic")
    trace.add_argument("--plan", action="store_true", help="print the pinned plan without starting a candidate")
    trace.add_argument("--output", type=Path, help="write the diagnostic into a new directory in target")
    for action in (upstream, dev, trace):
        action.add_argument("--target-projection", type=Path, help="use a complete paired reference recording")
        action.add_argument("--target-projection-sha256", help="exact digest of the two-witness projection report")
    consumer = command.add_parser("consumer", help="replay the paired Browser or WASM request order")
    consumer.add_argument("lane", choices=("browser", "wasm"))
    consumer.add_argument("--source", type=Path, required=True, help="existing two-witness original capture directory")
    consumer.add_argument("--output", type=Path, help="new directory in target")
    consumer.add_argument("--candidate", type=Path, help="local HTTP executable for Chromium")
    consumer.add_argument("--port", type=int, help="dedicated candidate port, defaults to 18952")
    consumer.add_argument("--preview-port", type=int, help="dedicated Web preview port, defaults to 18951")
    consumer.add_argument("--through-case", help="stop after this case in the original order for diagnosis")
    consumer.add_argument("--paired-scenarios", action="store_true", help="replay only the projected per-source scenarios")
    consumer.add_argument("--reference-revision", help="exact pending revision in the designated original checkout")
    consumer.add_argument("--java-proof", type=Path, help="independently verified Java package report for the pending revision")
    consumer.add_argument("--paired-report-sha256", action="append", help="pinned original capture report digest in repetition order")
    verify = importlib.import_module("verify-techniques")
    verify.add_command(command)
    for action in (upstream, dev):
        action.add_argument("--json", action="store_true", help="print a machine-readable plan")
    args = parser.parse_args()
    if args.command == "verify-techniques":
        return verify.run(args)
    if args.command == "consumer":
        return run_paired_consumer(args)
    if bool(args.target_projection) != bool(args.target_projection_sha256):
        parser.error("Supply both target projection flags")
    if args.command == "trace":
        source = (["--target-projection", str(args.target_projection), "--target-projection-sha256", args.target_projection_sha256]
                  if args.target_projection else ["--recorded-reference"])
        return subprocess.run([sys.executable, "-B", "-X", "utf8", "scripts/audit/replay-active-techniques.py",
                               "--through-case", args.source_id, args.case_id, "--candidate", str(args.candidate), "--port", str(args.port),
                               *source,
                               *(["--prepare-only"] if args.plan else []),
                               *(["--trace-output", str(args.output)] if args.output else [])], cwd=ROOT).returncode
    if getattr(args, "run", False) and args.json:
        parser.error("--json prints the plan; use --run separately for execution logs")
    release = json.loads(active.RELEASE.read_bytes())
    projection, target_coverage = None, None
    target_options = {}
    raw = active.audit.read_workspace_file(release["techniqueReplay"]["reviewedInventory"])
    review = json.loads(raw)
    if args.target_projection:
        projection = (args.target_projection, args.target_projection_sha256)
        revision, pins, inventory, target_coverage = active.load_target_projection(*projection)
        inventory_sha = pins["inventory"]
        inventory = with_reviewed_owners(inventory, review)
        target_options = {"targetRevision": revision, "targetProjectionSha256": projection[1],
                          "reviewedOwnershipSha256": active.audit.sha256(raw)}
    else:
        inventory, inventory_sha = review, active.audit.sha256(raw)
    if args.command == "plan":
        base, seed_revision = args.base, release["referenceRevision"]
        if projection:
            catalogue.check_recorded_reference(inventory, revision)
            if base and base != revision:
                parser.error("The base of a paired seed plan must be its full recorded revision")
            base = seed_revision = revision
        result = upstream_plan(release, inventory, base, args.to)
        result["actions"] = upstream_actions(result)
        selection = result["selection"]["technique"]
        coverage, inputs = target_coverage, None
        if selection:
            if projection and args.write_recording_inputs:
                directory = projection[0].resolve().parent.relative_to(ROOT)
                inputs = {kind: (directory / (kind + ".json")).as_posix() for kind in pins}
            elif args.write_recording_inputs:
                coverage, inputs = recording.prepare_recording_inputs(active, release)
            elif not projection:
                try:
                    coverage = active.effective_coverage(release)
                except FileNotFoundError:
                    pass
        result["recordingPlan"] = recording.recording_work(result, coverage, seed_revision, inputs=inputs)
    else:
        result = local_plan(inventory["entries"], local_paths(args.file, args.since))
    result.update(version=1, activeRevision=release["referenceRevision"], inventorySha256=inventory_sha, **target_options)
    if args.command == "plan":
        cases = result["recordingPlan"]
        result["activeCases"] = ({"available": True, "count": cases["caseCount"],
                                  "bySource": {row["sourceId"]: len(row["caseIds"]) for batch in cases["batches"] for row in batch["sources"]},
                                  "unrecorded": cases["sourceReview"]["missingSeeds"]} if cases["available"] else
                                 {"available": False, "count": None})
    else:
        result["activeCases"] = active_case_counts(release, result["selection"]["technique"], coverage=target_coverage)
    if args.json:
        print(json.dumps(result, indent=2))
    else:
        print_plan(result)
    return run_local(result, args.candidate, args.http_port, projection=projection) if getattr(args, "run", False) else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (ValueError, KeyError, OSError, subprocess.SubprocessError) as error:
        sys.exit(f"Backend synchronization failed: {error}")
